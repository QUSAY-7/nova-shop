-- ============================================================================
-- VEXO MIGRATION 003 (Sandbox Environment Only)
-- Atomic Order Creation, Idempotency Request Hash Verification,
-- Hardened Inventory Deduction & Per-Item Restoration,
-- Strict Order/Payment State Machine, and Staff-Audited Manual Refunds.
-- ============================================================================

-- 1. Extend orders for idempotency hash, payment/refund audit trails, and inspection log
ALTER TABLE public.orders
    ADD COLUMN IF NOT EXISTS idempotency_key TEXT,
    ADD COLUMN IF NOT EXISTS request_hash TEXT,
    ADD COLUMN IF NOT EXISTS payment_status TEXT NOT NULL DEFAULT 'pending',
    ADD COLUMN IF NOT EXISTS payment_reference TEXT,
    ADD COLUMN IF NOT EXISTS payment_confirmed_by UUID REFERENCES auth.users(id),
    ADD COLUMN IF NOT EXISTS payment_confirmed_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS refund_reference TEXT,
    ADD COLUMN IF NOT EXISTS refund_confirmed_by UUID REFERENCES auth.users(id),
    ADD COLUMN IF NOT EXISTS refund_confirmed_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS cogs_total NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (cogs_total >= 0),
    ADD COLUMN IF NOT EXISTS cancellation_inspection JSONB;

ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_payment_status_check;
ALTER TABLE public.orders
    ADD CONSTRAINT orders_payment_status_check
    CHECK (payment_status IN ('pending', 'paid', 'failed', 'refund_pending', 'refunded'));

CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_store_idempotency
    ON public.orders (store_id, idempotency_key)
    WHERE idempotency_key IS NOT NULL;

-- 2. Add coupon limits to coupons table
ALTER TABLE public.coupons
    ADD COLUMN IF NOT EXISTS min_order_amount NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (min_order_amount >= 0),
    ADD COLUMN IF NOT EXISTS max_discount_amount NUMERIC(12,2) CHECK (max_discount_amount IS NULL OR max_discount_amount >= 0);

-- 3. Lock down direct client writes on orders:
--    - Drop open public INSERT policy.
--    - Replace permissive FOR ALL member policy with SELECT-only so neither staff nor
--      compromised client sessions can mutate payment_status, totals, or order status directly.
DROP POLICY IF EXISTS "Public creates new orders" ON public.orders;
DROP POLICY IF EXISTS "Members manage their store orders" ON public.orders;
DROP POLICY IF EXISTS "Members view their store orders" ON public.orders;
CREATE POLICY "Members view their store orders" ON public.orders
    FOR SELECT USING (public.is_store_member(store_id));

-- 4. Harden deduct_inventory_atomic: verify variant belongs to product_id + store_id
CREATE OR REPLACE FUNCTION public.deduct_inventory_atomic(
    p_store_id UUID,
    p_product_id UUID,
    p_variant_id UUID,
    p_qty INTEGER,
    p_order_id TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_updated_count INTEGER;
BEGIN
    IF p_qty IS NULL OR p_qty <= 0 THEN
        RAISE EXCEPTION 'Deduct quantity must be greater than zero.';
    END IF;

    IF p_variant_id IS NOT NULL THEN
        UPDATE public.product_variants
        SET stock = stock - p_qty
        WHERE id = p_variant_id
          AND product_id = p_product_id
          AND store_id = p_store_id
          AND stock >= p_qty;
        GET DIAGNOSTICS v_updated_count = ROW_COUNT;
    ELSE
        UPDATE public.products
        SET stock = stock - p_qty
        WHERE id = p_product_id
          AND store_id = p_store_id
          AND stock >= p_qty;
        GET DIAGNOSTICS v_updated_count = ROW_COUNT;
    END IF;

    IF v_updated_count <> 1 THEN
        RETURN false;
    END IF;

    INSERT INTO public.inventory_movements (
        store_id, product_id, variant_id, change_qty, movement_type, reference_id
    ) VALUES (
        p_store_id, p_product_id, p_variant_id, -p_qty, 'sale_out', p_order_id
    );

    RETURN true;
END;
$$;

-- 5. Atomic Order Creation RPC (Single PostgreSQL Transaction)
CREATE OR REPLACE FUNCTION public.create_order_atomic(
    p_store_id UUID,
    p_items JSONB,
    p_customer_name TEXT,
    p_customer_phone TEXT,
    p_delivery_city TEXT,
    p_delivery_area TEXT DEFAULT NULL,
    p_customer_address TEXT DEFAULT '',
    p_payment_method TEXT DEFAULT 'cash',
    p_coupon_code TEXT DEFAULT NULL,
    p_device_fingerprint TEXT DEFAULT NULL,
    p_idempotency_key TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_order_id UUID := gen_random_uuid();
    v_existing_order public.orders%ROWTYPE;
    v_inserted_order public.orders%ROWTYPE;
    v_store_active BOOLEAN;
    v_city_rates JSONB;
    v_shipping_cost NUMERIC(12,2) := 15.00;
    v_subtotal NUMERIC(12,2) := 0;
    v_cogs_total NUMERIC(12,2) := 0;
    v_discount_amount NUMERIC(12,2) := 0;
    v_total_price NUMERIC(12,2) := 0;
    v_verified_items JSONB := '[]'::JSONB;
    v_item JSONB;
    v_product_id UUID;
    v_variant_id UUID;
    v_qty INTEGER;
    v_product RECORD;
    v_variant_price NUMERIC(12,2);
    v_variant_size TEXT;
    v_variant_color TEXT;
    v_unit_price NUMERIC(12,2);
    v_deducted BOOLEAN;
    v_coupon RECORD;
    v_coupon_used BOOLEAN;
    v_clean_coupon TEXT;
    v_clean_phone TEXT := TRIM(COALESCE(p_customer_phone, ''));
    v_clean_name TEXT := TRIM(COALESCE(p_customer_name, ''));
    v_clean_city TEXT := TRIM(COALESCE(p_delivery_city, ''));
    v_clean_idem TEXT := NULLIF(TRIM(COALESCE(p_idempotency_key, '')), '');
    v_canonical_items JSONB;
    v_request_hash TEXT;
    v_raw_rate TEXT;
    v_has_duplicate_line BOOLEAN;
BEGIN
    IF p_store_id IS NULL THEN
        RAISE EXCEPTION 'INVALID_INPUT: store_id is required';
    END IF;
    IF v_clean_idem IS NULL THEN
        RAISE EXCEPTION 'INVALID_INPUT: idempotency_key is required';
    END IF;
    IF v_clean_name = '' OR v_clean_phone = '' OR v_clean_city = '' THEN
        RAISE EXCEPTION 'INVALID_INPUT: customer_name, customer_phone, and delivery_city are required';
    END IF;
    IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
        RAISE EXCEPTION 'INVALID_INPUT: items array cannot be empty';
    END IF;
    IF p_payment_method IS NULL OR p_payment_method NOT IN ('cash', 'bank', 'ezone') THEN
        RAISE EXCEPTION 'INVALID_INPUT: unsupported payment_method (%)', p_payment_method;
    END IF;

    -- Explicitly reject duplicate (product_id, variant_id) lines in the same order
    SELECT EXISTS (
        SELECT 1
        FROM jsonb_array_elements(p_items) AS elem
        GROUP BY
            NULLIF(TRIM(COALESCE(elem ->> 'product_id', '')), ''),
            COALESCE(NULLIF(TRIM(COALESCE(elem ->> 'variant_id', '')), ''), '')
        HAVING COUNT(*) > 1
    ) INTO v_has_duplicate_line;

    IF v_has_duplicate_line THEN
        RAISE EXCEPTION 'INVALID_ITEM: Duplicate (product_id, variant_id) line in items; combine quantities into a single line';
    END IF;

    -- Compute deterministic SHA-256 request_hash using core PostgreSQL sha256()
    v_clean_coupon := NULLIF(UPPER(TRIM(COALESCE(p_coupon_code, ''))), '');
    SELECT COALESCE(
        jsonb_agg(
            jsonb_build_object(
                'product_id', NULLIF(TRIM(COALESCE(elem ->> 'product_id', '')), ''),
                'variant_id', NULLIF(TRIM(COALESCE(elem ->> 'variant_id', '')), ''),
                'qty', COALESCE((elem ->> 'quantity')::INTEGER, (elem ->> 'qty')::INTEGER, 0)
            )
            ORDER BY
                NULLIF(TRIM(COALESCE(elem ->> 'product_id', '')), ''),
                COALESCE(NULLIF(TRIM(COALESCE(elem ->> 'variant_id', '')), ''), '')
        ),
        '[]'::JSONB
    )
    INTO v_canonical_items
    FROM jsonb_array_elements(p_items) AS elem;

    v_request_hash := encode(
        sha256(
            convert_to(
                jsonb_build_object(
                    'store_id', p_store_id,
                    'items', v_canonical_items,
                    'customer_phone', v_clean_phone,
                    'delivery_city', v_clean_city,
                    'payment_method', p_payment_method,
                    'coupon_code', COALESCE(v_clean_coupon, '')
                )::TEXT,
                'UTF8'
            )
        ),
        'hex'
    );

    -- Concurrency-safe mandatory idempotency check + request_hash comparison
    PERFORM pg_advisory_xact_lock(hashtext(p_store_id::TEXT || ':' || v_clean_idem));
    SELECT * INTO v_existing_order
    FROM public.orders
    WHERE store_id = p_store_id AND idempotency_key = v_clean_idem;

    IF FOUND THEN
        IF v_existing_order.request_hash IS DISTINCT FROM v_request_hash THEN
            RAISE EXCEPTION 'IDEMPOTENCY_KEY_REUSED: idempotency_key (%) was already used for a different order payload', v_clean_idem;
        END IF;

        RETURN jsonb_build_object(
            'order', row_to_json(v_existing_order)::JSONB,
            'verified_total', v_existing_order.total_price,
            'is_duplicate', true
        );
    END IF;

    -- Verify store is active and fetch trusted city_rates
    SELECT s.is_active, ss.city_rates
    INTO v_store_active, v_city_rates
    FROM public.stores s
    JOIN public.store_settings ss ON ss.store_id = s.id
    WHERE s.id = p_store_id;

    IF NOT FOUND OR v_store_active IS NOT TRUE THEN
        RAISE EXCEPTION 'STORE_NOT_FOUND: Store is inactive or does not exist';
    END IF;

    -- Server-side shipping calculation from store_settings.city_rates (reject unconfigured cities)
    v_shipping_cost := NULL;
    IF v_city_rates IS NOT NULL AND v_city_rates ? v_clean_city THEN
        v_raw_rate := TRIM(COALESCE(v_city_rates ->> v_clean_city, ''));
        IF v_raw_rate ~ '^[0-9]+(\.[0-9]+)?$' THEN
            v_shipping_cost := v_raw_rate::NUMERIC(12,2);
        END IF;
    ELSIF v_city_rates IS NOT NULL AND v_city_rates ? '_default' THEN
        v_raw_rate := TRIM(COALESCE(v_city_rates ->> '_default', ''));
        IF v_raw_rate ~ '^[0-9]+(\.[0-9]+)?$' THEN
            v_shipping_cost := v_raw_rate::NUMERIC(12,2);
        END IF;
    END IF;

    IF v_shipping_cost IS NULL THEN
        RAISE EXCEPTION 'INVALID_CITY: Delivery city (%) is not configured in store shipping rates', v_clean_city;
    END IF;

    -- Process items: authoritative pricing + atomic stock reservation/deduction
    FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
    LOOP
        v_variant_price := NULL;
        v_variant_size := NULL;
        v_variant_color := NULL;

        v_product_id := NULLIF(TRIM(COALESCE(v_item ->> 'product_id', '')), '')::UUID;
        v_variant_id := NULLIF(TRIM(COALESCE(v_item ->> 'variant_id', '')), '')::UUID;
        v_qty := COALESCE((v_item ->> 'quantity')::INTEGER, (v_item ->> 'qty')::INTEGER, 0);

        IF v_product_id IS NULL OR v_qty <= 0 THEN
            RAISE EXCEPTION 'INVALID_ITEM: product_id and positive quantity are required';
        END IF;

        SELECT id, title, price, cost_price, is_active
        INTO v_product
        FROM public.products
        WHERE id = v_product_id AND store_id = p_store_id AND is_active = true;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'PRODUCT_NOT_FOUND: Product (%) not found or inactive in this store', v_product_id;
        END IF;

        v_unit_price := v_product.price;

        IF v_variant_id IS NOT NULL THEN
            SELECT price_override, size, color
            INTO v_variant_price, v_variant_size, v_variant_color
            FROM public.product_variants
            WHERE id = v_variant_id AND product_id = v_product_id AND store_id = p_store_id;

            IF NOT FOUND THEN
                RAISE EXCEPTION 'VARIANT_NOT_FOUND: Variant (%) does not belong to product (%) in store', v_variant_id, v_product_id;
            END IF;

            IF v_variant_price IS NOT NULL THEN
                v_unit_price := v_variant_price;
            END IF;
        END IF;

        v_deducted := public.deduct_inventory_atomic(
            p_store_id,
            v_product_id,
            v_variant_id,
            v_qty,
            v_order_id::TEXT
        );

        IF v_deducted IS NOT TRUE THEN
            RAISE EXCEPTION 'INSUFFICIENT_STOCK: Insufficient stock for (%)', v_product.title;
        END IF;

        v_subtotal := v_subtotal + (v_unit_price * v_qty);
        v_cogs_total := v_cogs_total + (COALESCE(v_product.cost_price, 0) * v_qty);

        -- Persist unit_cost snapshot inside verified_items for accurate per-item COGS reversal on cancel
        v_verified_items := v_verified_items || jsonb_build_array(
            jsonb_build_object(
                'product_id', v_product_id,
                'variant_id', v_variant_id,
                'title', v_product.title,
                'size', COALESCE(v_variant_size, v_item ->> 'size'),
                'color', COALESCE(v_variant_color, v_item ->> 'color'),
                'qty', v_qty,
                'price', v_unit_price,
                'unit_cost', COALESCE(v_product.cost_price, 0)
            )
        );
    END LOOP;

    -- Server-side coupon validation and locking
    IF v_clean_coupon IS NOT NULL THEN
        SELECT * INTO v_coupon
        FROM public.coupons
        WHERE store_id = p_store_id AND UPPER(code) = v_clean_coupon
        FOR UPDATE;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'INVALID_COUPON: Coupon (%) not found for this store', v_clean_coupon;
        END IF;
        IF v_coupon.is_active IS NOT TRUE THEN
            RAISE EXCEPTION 'INVALID_COUPON: Coupon (%) is inactive', v_clean_coupon;
        END IF;
        IF v_coupon.expires_at IS NOT NULL AND v_coupon.expires_at < NOW() THEN
            RAISE EXCEPTION 'EXPIRED_COUPON: Coupon (%) has expired', v_clean_coupon;
        END IF;
        IF v_coupon.max_uses IS NOT NULL AND v_coupon.used_count >= v_coupon.max_uses THEN
            RAISE EXCEPTION 'COUPON_LIMIT_REACHED: Coupon (%) usage limit reached', v_clean_coupon;
        END IF;
        IF v_subtotal < COALESCE(v_coupon.min_order_amount, 0) THEN
            RAISE EXCEPTION 'COUPON_MIN_AMOUNT: Order subtotal (%) is below coupon minimum (%)', v_subtotal, v_coupon.min_order_amount;
        END IF;

        SELECT EXISTS (
            SELECT 1 FROM public.coupon_uses
            WHERE coupon_id = v_coupon.id
              AND store_id = p_store_id
              AND (
                  (v_clean_phone <> '' AND customer_phone = v_clean_phone)
                  OR (NULLIF(TRIM(COALESCE(p_device_fingerprint, '')), '') IS NOT NULL
                      AND device_fingerprint = TRIM(p_device_fingerprint))
              )
        ) INTO v_coupon_used;

        IF v_coupon_used THEN
            RAISE EXCEPTION 'COUPON_ALREADY_USED: Customer has already used coupon (%)', v_clean_coupon;
        END IF;

        v_discount_amount := ROUND((v_subtotal * v_coupon.percent) / 100.0, 2);
        IF v_coupon.max_discount_amount IS NOT NULL AND v_discount_amount > v_coupon.max_discount_amount THEN
            v_discount_amount := v_coupon.max_discount_amount;
        END IF;
        IF v_discount_amount > v_subtotal THEN
            v_discount_amount := v_subtotal;
        END IF;
    END IF;

    v_total_price := GREATEST(0, v_subtotal - v_discount_amount) + v_shipping_cost;

    -- Insert order as payment_status='pending' (NO financial_transactions recorded yet)
    INSERT INTO public.orders (
        id, store_id, customer_name, customer_phone, delivery_city, delivery_area,
        customer_address, items, subtotal, shipping_cost, discount_amount, total_price,
        cogs_total, payment_method, payment_status, status, coupon_code, idempotency_key, request_hash
    ) VALUES (
        v_order_id, p_store_id, v_clean_name, v_clean_phone, v_clean_city,
        COALESCE(NULLIF(TRIM(COALESCE(p_delivery_area, '')), ''), v_clean_city),
        COALESCE(p_customer_address, ''), v_verified_items, v_subtotal, v_shipping_cost,
        v_discount_amount, v_total_price, v_cogs_total, p_payment_method, 'pending', 'new',
        v_clean_coupon, v_clean_idem, v_request_hash
    )
    RETURNING * INTO v_inserted_order;

    IF v_clean_coupon IS NOT NULL THEN
        INSERT INTO public.coupon_uses (
            coupon_id, store_id, order_id, customer_phone, device_fingerprint
        ) VALUES (
            v_coupon.id, p_store_id, v_order_id, v_clean_phone, NULLIF(TRIM(COALESCE(p_device_fingerprint, '')), '')
        );

        UPDATE public.coupons
        SET used_count = used_count + 1
        WHERE id = v_coupon.id;
    END IF;

    RETURN jsonb_build_object(
        'order', row_to_json(v_inserted_order)::JSONB,
        'verified_total', v_total_price,
        'is_duplicate', false
    );
END;
$$;

-- 6. Atomic Manual/Verified Payment Confirmation RPC
--    Records staff user_id + timestamp for auditability.
CREATE OR REPLACE FUNCTION public.confirm_order_payment(
    p_store_id UUID,
    p_order_id UUID,
    p_payment_reference TEXT DEFAULT NULL,
    p_confirmed_by UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_order public.orders%ROWTYPE;
BEGIN
    SELECT * INTO v_order
    FROM public.orders
    WHERE id = p_order_id AND store_id = p_store_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'ORDER_NOT_FOUND: Order not found in store';
    END IF;

    IF v_order.payment_status = 'paid' THEN
        RETURN jsonb_build_object('order', row_to_json(v_order)::JSONB, 'already_paid', true);
    END IF;

    IF v_order.status = 'cancelled' THEN
        RAISE EXCEPTION 'INVALID_STATE: Cannot confirm payment on cancelled order';
    END IF;

    IF v_order.payment_status NOT IN ('pending', 'failed') THEN
        RAISE EXCEPTION 'INVALID_STATE: Payment cannot be confirmed from state (%)', v_order.payment_status;
    END IF;

    UPDATE public.orders
    SET payment_status = 'paid',
        payment_reference = COALESCE(NULLIF(TRIM(COALESCE(p_payment_reference, '')), ''), payment_reference),
        payment_confirmed_by = COALESCE(p_confirmed_by, payment_confirmed_by),
        payment_confirmed_at = NOW(),
        updated_at = NOW()
    WHERE id = p_order_id AND store_id = p_store_id
    RETURNING * INTO v_order;

    INSERT INTO public.financial_transactions (
        store_id, order_id, transaction_type, amount, recorded_by, description
    ) VALUES (
        p_store_id, p_order_id, 'sale_revenue', v_order.total_price, p_confirmed_by,
        'Order #' || v_order.order_number || ' payment confirmed (' || v_order.payment_method || ')'
    );

    IF COALESCE(v_order.cogs_total, 0) > 0 THEN
        INSERT INTO public.financial_transactions (
            store_id, order_id, transaction_type, amount, recorded_by, description
        ) VALUES (
            p_store_id, p_order_id, 'cogs_expense', -v_order.cogs_total, p_confirmed_by,
            'Order #' || v_order.order_number || ' COGS'
        );
    END IF;

    RETURN jsonb_build_object('order', row_to_json(v_order)::JSONB, 'already_paid', false);
END;
$$;

-- 7. Atomic Order Cancellation RPC with Per-Item Condition Inspection
--    - Allowed only in ('new', 'preparing'); blocks 'shipped' and 'delivered'.
--    - Requires explicit per-item condition ('salable' | 'damaged') via p_item_conditions JSONB array.
--    - Checks ROW_COUNT = 1 on every stock UPDATE before recording return_in.
--    - Damaged items are NOT restocked and do NOT receive misleading change_qty=0 inventory_movements;
--      instead, per-item condition is logged in orders.cancellation_inspection and damaged COGS is NOT reversed.
CREATE OR REPLACE FUNCTION public.cancel_order_atomic(
    p_store_id UUID,
    p_order_id UUID,
    p_reason TEXT DEFAULT 'cancelled',
    p_item_conditions JSONB DEFAULT NULL,
    p_cancelled_by UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_order public.orders%ROWTYPE;
    v_item JSONB;
    v_cond RECORD;
    v_product_id UUID;
    v_variant_id UUID;
    v_qty INTEGER;
    v_unit_cost NUMERIC(12,2);
    v_item_condition TEXT;
    v_updated_rows INTEGER;
    v_was_paid BOOLEAN;
    v_next_payment_status TEXT;
    v_restocked_cogs NUMERIC(12,2) := 0;
    v_inspection_log JSONB := '[]'::JSONB;
BEGIN
    SELECT * INTO v_order
    FROM public.orders
    WHERE id = p_order_id AND store_id = p_store_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'ORDER_NOT_FOUND: Order not found in store';
    END IF;

    IF v_order.status = 'cancelled' THEN
        RETURN jsonb_build_object('order', row_to_json(v_order)::JSONB, 'already_cancelled', true);
    END IF;

    IF v_order.status NOT IN ('new', 'preparing') THEN
        RAISE EXCEPTION 'INVALID_STATE: Orders in status (%) cannot be cancelled via standard cancellation', v_order.status;
    END IF;

    IF p_item_conditions IS NULL OR jsonb_typeof(p_item_conditions) <> 'array' THEN
        RAISE EXCEPTION 'INVALID_INPUT: p_item_conditions array specifying salable/damaged per item is required';
    END IF;

    v_was_paid := (v_order.payment_status = 'paid');
    v_next_payment_status := CASE WHEN v_was_paid THEN 'refund_pending' ELSE v_order.payment_status END;

    FOR v_item IN SELECT * FROM jsonb_array_elements(v_order.items)
    LOOP
        v_product_id := NULLIF(TRIM(COALESCE(v_item ->> 'product_id', '')), '')::UUID;
        v_variant_id := NULLIF(TRIM(COALESCE(v_item ->> 'variant_id', '')), '')::UUID;
        v_qty := COALESCE((v_item ->> 'qty')::INTEGER, (v_item ->> 'quantity')::INTEGER, 0);
        v_unit_cost := COALESCE((v_item ->> 'unit_cost')::NUMERIC(12,2), 0);

        IF v_product_id IS NULL OR v_qty <= 0 THEN
            RAISE EXCEPTION 'INVALID_ITEM: Order item missing valid product_id or quantity';
        END IF;

        -- Find matching per-item condition in p_item_conditions
        v_item_condition := NULL;
        SELECT LOWER(TRIM(COALESCE(c ->> 'condition', '')))
        INTO v_item_condition
        FROM jsonb_array_elements(p_item_conditions) AS c
        WHERE NULLIF(TRIM(COALESCE(c ->> 'product_id', '')), '')::UUID = v_product_id
          AND (
              (v_variant_id IS NULL AND NULLIF(TRIM(COALESCE(c ->> 'variant_id', '')), '') IS NULL)
              OR NULLIF(TRIM(COALESCE(c ->> 'variant_id', '')), '')::UUID = v_variant_id
          )
        LIMIT 1;

        IF v_item_condition IS NULL OR v_item_condition NOT IN ('salable', 'damaged') THEN
            RAISE EXCEPTION 'INVALID_INPUT: Must specify condition (salable or damaged) for product (%) variant (%)', v_product_id, COALESCE(v_variant_id::TEXT, 'none');
        END IF;

        IF v_item_condition = 'salable' THEN
            IF v_variant_id IS NOT NULL THEN
                UPDATE public.product_variants
                SET stock = stock + v_qty
                WHERE id = v_variant_id
                  AND product_id = v_product_id
                  AND store_id = p_store_id;
            ELSE
                UPDATE public.products
                SET stock = stock + v_qty
                WHERE id = v_product_id
                  AND store_id = p_store_id;
            END IF;

            GET DIAGNOSTICS v_updated_rows = ROW_COUNT;
            IF v_updated_rows <> 1 THEN
                RAISE EXCEPTION 'INVENTORY_RESTORE_FAILED: Target product (%) / variant (%) not found in store', v_product_id, COALESCE(v_variant_id::TEXT, 'none');
            END IF;

            INSERT INTO public.inventory_movements (
                store_id, product_id, variant_id, change_qty, movement_type, unit_cost, reference_id
            ) VALUES (
                p_store_id, v_product_id, v_variant_id, v_qty, 'return_in', v_unit_cost, p_order_id::TEXT
            );

            v_restocked_cogs := v_restocked_cogs + (v_unit_cost * v_qty);
        END IF;

        v_inspection_log := v_inspection_log || jsonb_build_array(
            jsonb_build_object(
                'product_id', v_product_id,
                'variant_id', v_variant_id,
                'qty', v_qty,
                'condition', v_item_condition,
                'restocked_to_sellable', (v_item_condition = 'salable'),
                'unit_cost', v_unit_cost
            )
        );
    END LOOP;

    -- Reverse COGS ONLY for salable items actually restored to sellable inventory on paid orders
    IF v_was_paid AND v_restocked_cogs > 0 THEN
        INSERT INTO public.financial_transactions (
            store_id, order_id, transaction_type, amount, recorded_by, description
        ) VALUES (
            p_store_id, p_order_id, 'cogs_expense', v_restocked_cogs, p_cancelled_by,
            'Order #' || v_order.order_number || ' partial/full COGS reversal for salable restock (' || COALESCE(p_reason, 'cancelled') || ')'
        );
    END IF;

    UPDATE public.orders
    SET status = 'cancelled',
        payment_status = v_next_payment_status,
        cancellation_inspection = v_inspection_log,
        updated_at = NOW()
    WHERE id = p_order_id AND store_id = p_store_id
    RETURNING * INTO v_order;

    RETURN jsonb_build_object('order', row_to_json(v_order)::JSONB, 'already_cancelled', false);
END;
$$;

-- 8. Staff-Confirmed Manual Refund RPC (records staff user_id + timestamp; NOT automated gateway proof)
CREATE OR REPLACE FUNCTION public.confirm_order_refund(
    p_store_id UUID,
    p_order_id UUID,
    p_refund_reference TEXT,
    p_confirmed_by UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_order public.orders%ROWTYPE;
    v_clean_ref TEXT := NULLIF(TRIM(COALESCE(p_refund_reference, '')), '');
BEGIN
    IF v_clean_ref IS NULL THEN
        RAISE EXCEPTION 'INVALID_INPUT: refund_reference is required';
    END IF;
    IF p_confirmed_by IS NULL THEN
        RAISE EXCEPTION 'INVALID_INPUT: confirmed_by staff user_id is required';
    END IF;

    SELECT * INTO v_order
    FROM public.orders
    WHERE id = p_order_id AND store_id = p_store_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'ORDER_NOT_FOUND: Order not found in store';
    END IF;

    IF v_order.payment_status = 'refunded' THEN
        RETURN jsonb_build_object('order', row_to_json(v_order)::JSONB, 'already_refunded', true);
    END IF;

    IF v_order.payment_status <> 'refund_pending' THEN
        RAISE EXCEPTION 'INVALID_STATE: Refund confirmation requires payment_status = refund_pending (current: %)', v_order.payment_status;
    END IF;

    UPDATE public.orders
    SET payment_status = 'refunded',
        refund_reference = v_clean_ref,
        refund_confirmed_by = p_confirmed_by,
        refund_confirmed_at = NOW(),
        updated_at = NOW()
    WHERE id = p_order_id AND store_id = p_store_id
    RETURNING * INTO v_order;

    INSERT INTO public.financial_transactions (
        store_id, order_id, transaction_type, amount, recorded_by, description
    ) VALUES (
        p_store_id, p_order_id, 'sale_revenue', -v_order.total_price, p_confirmed_by,
        'Order #' || v_order.order_number || ' manual staff refund confirmation (ref: ' || v_clean_ref || ')'
    );

    RETURN jsonb_build_object('order', row_to_json(v_order)::JSONB, 'already_refunded', false);
END;
$$;

-- Restrict execution strictly to service_role (backend API only)
REVOKE ALL ON FUNCTION public.create_order_atomic(UUID, JSONB, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_order_atomic(UUID, JSONB, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.confirm_order_payment(UUID, UUID, TEXT, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_order_payment(UUID, UUID, TEXT, UUID) TO service_role;

REVOKE ALL ON FUNCTION public.cancel_order_atomic(UUID, UUID, TEXT, JSONB, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_order_atomic(UUID, UUID, TEXT, JSONB, UUID) TO service_role;

REVOKE ALL ON FUNCTION public.confirm_order_refund(UUID, UUID, TEXT, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_order_refund(UUID, UUID, TEXT, UUID) TO service_role;

REVOKE ALL ON FUNCTION public.deduct_inventory_atomic(UUID, UUID, UUID, INTEGER, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.deduct_inventory_atomic(UUID, UUID, UUID, INTEGER, TEXT) TO service_role;
