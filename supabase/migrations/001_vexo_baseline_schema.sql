-- ============================================================================
-- VEXO BASELINE SCHEMA 001 (Sandbox Environment Only)
-- Architecture: Multi-Tenant Architecture with Strict RLS, Immutable Ledgers,
-- Server-Enforced Feature Gating & Atomic Inventory Deductions.
-- DO NOT RUN ON PRODUCTION. Target: Clean VEXO Sandbox Supabase Project.
-- ============================================================================

-- 0. EXTENSIONS
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. MULTI-TENANCY & IDENTITY INFRASTRUCTURE
-- ============================================================================

-- جدول المتاجر المستقلة
CREATE TABLE IF NOT EXISTS public.stores (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    store_type TEXT NOT NULL CHECK (store_type IN ('fashion', 'shoes', 'electronics', 'perfumes', 'general')),
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- جدول مسؤولي المنصة الأعلى (Super Admins)
CREATE TABLE IF NOT EXISTS public.platform_admins (
    user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- جدول عضوية المتجر وصلاحيات التجار (The Anchor for RLS Isolation)
CREATE TABLE IF NOT EXISTS public.store_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    store_id UUID NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK (role IN ('owner', 'manager', 'staff')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(store_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_store_members_user ON public.store_members(user_id);
CREATE INDEX IF NOT EXISTS idx_store_members_store ON public.store_members(store_id);

-- ============================================================================
-- 2. HELPER FUNCTIONS FOR SECURITY & RLS POLICIES (SECURITY DEFINER)
-- ============================================================================

-- هل المستخدم الحالي مسؤول منصة (Super Admin)؟
CREATE OR REPLACE FUNCTION public.is_platform_admin()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.platform_admins
        WHERE user_id = auth.uid()
    );
$$;

-- هل المستخدم الحالي عضو في هذا المتجر؟
CREATE OR REPLACE FUNCTION public.is_store_member(lookup_store_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.store_members
        WHERE store_id = lookup_store_id AND user_id = auth.uid()
    );
$$;

-- التحقق من دور محدد داخل المتجر (Owner / Manager)
CREATE OR REPLACE FUNCTION public.has_store_role(lookup_store_id UUID, required_roles TEXT[])
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.store_members
        WHERE store_id = lookup_store_id 
          AND user_id = auth.uid()
          AND role = ANY(required_roles)
    );
$$;

-- ============================================================================
-- 3. STORE SETTINGS & 3-GATE FEATURE ENFORCEMENT
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.store_settings (
    store_id UUID PRIMARY KEY REFERENCES public.stores(id) ON DELETE CASCADE,
    store_name TEXT NOT NULL,
    store_type TEXT NOT NULL CHECK (store_type IN ('fashion', 'shoes', 'electronics', 'perfumes', 'general')),
    
    -- البوابة 2: ترخيص الإدارة المركزية (لا يعدله إلا السوبر أدمن عبر Trigger)
    fashion_experience_unlocked BOOLEAN NOT NULL DEFAULT false,
    
    -- البوابة 3: مفتاح المالك للتشغيل أو الإيقاف
    fashion_experience_enabled BOOLEAN NOT NULL DEFAULT false,
    
    fashion_config JSONB NOT NULL DEFAULT '{"mannequin_style": "matte_ceramic", "default_view": "storefront"}'::JSONB,
    currency TEXT NOT NULL DEFAULT 'LYD',
    whatsapp_number TEXT,
    logo_url TEXT,
    city_rates JSONB DEFAULT '{}'::JSONB,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- دالة فرض البوابات الثلاث ومنع تجاوز الصلاحيات (Enforcement Trigger)
CREATE OR REPLACE FUNCTION public.enforce_fashion_gating_and_security()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    -- 1. حماية البوابة 2: منع مالك المتجر من ترخيص الميزة لنفسه
    IF (NEW.fashion_experience_unlocked IS DISTINCT FROM OLD.fashion_experience_unlocked) THEN
        IF NOT (public.is_platform_admin() OR current_setting('role', true) = 'service_role') THEN
            RAISE EXCEPTION 'Security Violation: Only VELTRIX Super Admin can license (unlock) the Fashion Experience.';
        END IF;
    END IF;

    -- 2. التحقق من البوابة 1 و 2 عند تفعيل المالك للميزة (البوابة 3)
    IF NEW.fashion_experience_enabled = true THEN
        -- شرط البوابة 1: نوع النشاط ملابس أو أحذية
        IF NEW.store_type NOT IN ('fashion', 'shoes') THEN
            RAISE EXCEPTION 'Logic Error: Fashion Experience cannot be enabled for non-fashion store types (%).', NEW.store_type;
        END IF;
        -- شرط البوابة 2: يجب أن تكون الميزة مرخصة أولاً من الإدارة
        IF NEW.fashion_experience_unlocked IS NOT TRUE THEN
            RAISE EXCEPTION 'Licensing Error: Fashion Experience must be unlocked by VELTRIX platform before it can be enabled.';
        END IF;
    END IF;

    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_fashion_gating ON public.store_settings;
CREATE TRIGGER trg_enforce_fashion_gating
    BEFORE UPDATE ON public.store_settings
    FOR EACH ROW
    EXECUTE FUNCTION public.enforce_fashion_gating_and_security();

-- ============================================================================
-- 4. PRODUCTS & PRODUCT VARIANTS (WITH STRICT DATA INTEGRITY)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.products (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    store_id UUID NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    description TEXT,
    price NUMERIC(12,2) NOT NULL CHECK (price >= 0),
    cost_price NUMERIC(12,2) NOT NULL CHECK (cost_price >= 0), -- إلزامي لضمان دقة الأرباح
    compare_at_price NUMERIC(12,2) CHECK (compare_at_price IS NULL OR compare_at_price >= price),
    category TEXT NOT NULL DEFAULT 'عام',
    sku TEXT,
    stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
    images TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_products_store ON public.products(store_id, is_active);

-- خيارات ومقاسات المنتجات
CREATE TABLE IF NOT EXISTS public.product_variants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    store_id UUID NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    size TEXT,
    color TEXT,
    price_override NUMERIC(12,2) CHECK (price_override IS NULL OR price_override >= 0),
    stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_variants_product ON public.product_variants(product_id);
CREATE INDEX IF NOT EXISTS idx_variants_store ON public.product_variants(store_id);

-- ============================================================================
-- 5. IMMERSIVE FASHION ASSETS (MANNEQUIN & SHOE STAGE)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.fashion_assets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    store_id UUID NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
    product_id UUID REFERENCES public.products(id) ON DELETE CASCADE,
    asset_type TEXT NOT NULL CHECK (asset_type IN ('mannequin_garment', 'shoe_stage', 'capsule_backdrop')),
    image_url TEXT NOT NULL,
    stage_angles JSONB DEFAULT '[]'::JSONB, -- زوايا الحذاء: front, side, perspective
    wear_with_ids UUID[] DEFAULT ARRAY[]::UUID[], -- معرّفات القطع المتناسقة (Complete Look)
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_fashion_assets_store ON public.fashion_assets(store_id);

-- ============================================================================
-- 6. ORDERS & TRANSACTIONS
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_number BIGSERIAL,
    store_id UUID NOT NULL REFERENCES public.stores(id) ON DELETE RESTRICT,
    customer_name TEXT NOT NULL,
    customer_phone TEXT NOT NULL,
    delivery_city TEXT NOT NULL,
    delivery_area TEXT,
    customer_address TEXT,
    items JSONB NOT NULL,
    subtotal NUMERIC(12,2) NOT NULL CHECK (subtotal >= 0),
    shipping_cost NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (shipping_cost >= 0),
    discount_amount NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
    total_price NUMERIC(12,2) NOT NULL CHECK (total_price >= 0),
    payment_method TEXT NOT NULL CHECK (payment_method IN ('cash', 'bank', 'ezone')),
    status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'preparing', 'shipped', 'delivered', 'cancelled')),
    coupon_code TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_orders_store_status ON public.orders(store_id, status);
CREATE INDEX IF NOT EXISTS idx_orders_customer_phone ON public.orders(customer_phone);

-- ============================================================================
-- 7. COUPONS & ABANDONED CARTS
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.coupons (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    store_id UUID NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
    code TEXT NOT NULL,
    percent INTEGER NOT NULL CHECK (percent BETWEEN 1 AND 100),
    max_uses INTEGER NOT NULL DEFAULT 1 CHECK (max_uses > 0),
    used_count INTEGER NOT NULL DEFAULT 0 CHECK (used_count >= 0),
    created_for_phone TEXT,
    device_fingerprint TEXT,
    expires_at TIMESTAMPTZ,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(store_id, code)
);

CREATE TABLE IF NOT EXISTS public.coupon_uses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    coupon_id UUID NOT NULL REFERENCES public.coupons(id) ON DELETE CASCADE,
    store_id UUID NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
    order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
    customer_phone TEXT,
    device_fingerprint TEXT,
    used_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.abandoned_carts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    store_id UUID NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
    customer_phone TEXT NOT NULL,
    customer_name TEXT,
    customer_city TEXT,
    cart_items JSONB NOT NULL,
    cart_total NUMERIC(12,2) NOT NULL CHECK (cart_total >= 0),
    recovered BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 8. IMMUTABLE FINANCIAL LEDGER & INVENTORY AUDIT (REPLACES LOCALSTORAGE)
-- ============================================================================

-- دفتر المعاملات المالية الدائم (Append-Only)
CREATE TABLE IF NOT EXISTS public.financial_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    store_id UUID NOT NULL REFERENCES public.stores(id) ON DELETE RESTRICT,
    order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
    transaction_type TEXT NOT NULL CHECK (transaction_type IN ('sale_revenue', 'cogs_expense', 'ad_spend', 'shipping_return_loss', 'operating_expense', 'payout')),
    amount NUMERIC(12,2) NOT NULL, -- موجب للإيراد، سالب للمصروف
    description TEXT NOT NULL,
    recorded_by UUID REFERENCES auth.users(id),
    transaction_date DATE NOT NULL DEFAULT CURRENT_DATE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_financial_store_date ON public.financial_transactions(store_id, transaction_date);

-- سجل حركات المخزون والتدقيق (Append-Only)
CREATE TABLE IF NOT EXISTS public.inventory_movements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    store_id UUID NOT NULL REFERENCES public.stores(id) ON DELETE RESTRICT,
    product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
    variant_id UUID REFERENCES public.product_variants(id) ON DELETE SET NULL,
    change_qty INTEGER NOT NULL, -- بالسالب عند البيع، بالموجب عند التوريد
    movement_type TEXT NOT NULL CHECK (movement_type IN ('purchase_in', 'sale_out', 'return_in', 'damage_out', 'audit_correction')),
    unit_cost NUMERIC(12,2),
    reference_id TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_inventory_movements ON public.inventory_movements(store_id, product_id);

-- دالة ذرية آمنة لخصم المخزون ومنع البيع المزدوج في نفس اللحظة (Race Conditions Safe)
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
    IF p_qty <= 0 THEN
        RAISE EXCEPTION 'Deduct quantity must be greater than zero.';
    END IF;

    IF p_variant_id IS NOT NULL THEN
        UPDATE public.product_variants
        SET stock = stock - p_qty
        WHERE id = p_variant_id AND store_id = p_store_id AND stock >= p_qty;
        GET DIAGNOSTICS v_updated_count = ROW_COUNT;
    ELSE
        UPDATE public.products
        SET stock = stock - p_qty
        WHERE id = p_product_id AND store_id = p_store_id AND stock >= p_qty;
        GET DIAGNOSTICS v_updated_count = ROW_COUNT;
    END IF;

    IF v_updated_count = 0 THEN
        RETURN false; -- نفد المخزون أو الكمية غير كافية
    END IF;

    -- توثيق الحركة فورياً في سجل المخزون
    INSERT INTO public.inventory_movements (
        store_id, product_id, variant_id, change_qty, movement_type, reference_id
    ) VALUES (
        p_store_id, p_product_id, p_variant_id, -p_qty, 'sale_out', p_order_id
    );

    RETURN true;
END;
$$;

-- ============================================================================
-- 9. ROW LEVEL SECURITY (RLS) POLICIES — THE MULTI-STORE VAULT
-- ============================================================================

-- تفعيل RLS على كافة الجداول بدون استثناء
ALTER TABLE public.stores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fashion_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupon_uses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.abandoned_carts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.financial_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_movements ENABLE ROW LEVEL SECURITY;

-- 1. stores
CREATE POLICY "Super Admins manage all stores" ON public.stores
    FOR ALL USING (public.is_platform_admin());

CREATE POLICY "Members view their own stores" ON public.stores
    FOR SELECT USING (public.is_store_member(id));

CREATE POLICY "Public views active stores by slug/id" ON public.stores
    FOR SELECT USING (is_active = true);

-- 2. store_settings
CREATE POLICY "Public reads store settings" ON public.store_settings
    FOR SELECT USING (true);

CREATE POLICY "Owners update their store settings" ON public.store_settings
    FOR UPDATE USING (public.has_store_role(store_id, ARRAY['owner', 'manager']));

CREATE POLICY "Super Admins manage all settings" ON public.store_settings
    FOR ALL USING (public.is_platform_admin());

-- 3. products & variants
CREATE POLICY "Public reads active products" ON public.products
    FOR SELECT USING (is_active = true);

CREATE POLICY "Members manage their products" ON public.products
    FOR ALL USING (public.is_store_member(store_id));

CREATE POLICY "Public reads variants" ON public.product_variants
    FOR SELECT USING (true);

CREATE POLICY "Members manage their variants" ON public.product_variants
    FOR ALL USING (public.is_store_member(store_id));

-- 4. fashion_assets
CREATE POLICY "Public reads fashion assets" ON public.fashion_assets
    FOR SELECT USING (true);

CREATE POLICY "Members manage their fashion assets" ON public.fashion_assets
    FOR ALL USING (public.is_store_member(store_id));

-- 5. orders
CREATE POLICY "Public creates new orders" ON public.orders
    FOR INSERT WITH CHECK (true);

CREATE POLICY "Members manage their store orders" ON public.orders
    FOR ALL USING (public.is_store_member(store_id));

-- 6. financial_transactions & inventory_movements (سري ومحمي بالكامل)
CREATE POLICY "Store owners view their financials" ON public.financial_transactions
    FOR SELECT USING (public.has_store_role(store_id, ARRAY['owner']));

CREATE POLICY "Store owners insert financials" ON public.financial_transactions
    FOR INSERT WITH CHECK (public.has_store_role(store_id, ARRAY['owner', 'manager']));

CREATE POLICY "Store members view their inventory logs" ON public.inventory_movements
    FOR SELECT USING (public.is_store_member(store_id));

CREATE POLICY "Super Admins full audit on all financials" ON public.financial_transactions
    FOR ALL USING (public.is_platform_admin());

CREATE POLICY "Super Admins full audit on all inventory logs" ON public.inventory_movements
    FOR ALL USING (public.is_platform_admin());

-- ============================================================================
-- END OF VEXO BASELINE SCHEMA 001
-- ============================================================================
