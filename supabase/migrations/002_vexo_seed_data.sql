-- ============================================================================
-- VEXO SEED DATA 002 (Sandbox Environment Only)
-- Prepares Store A (Fashion Boutique - VARDE & LEDGE Enabled)
-- Prepares Store B (Electronics Store - Feature Locked)
-- Target: Clean VEXO Sandbox Supabase Project
-- ============================================================================

-- 1. CLEANUP PREVIOUS SEED IF ANY
DELETE FROM public.stores WHERE id IN (
    'a0000000-0000-0000-0000-000000000001',
    'b0000000-0000-0000-0000-000000000002'
);

-- ============================================================================
-- 2. CREATE STORE A (VEXO ATELIER - LUXURY BOUTIQUE)
-- ============================================================================

INSERT INTO public.stores (id, slug, name, store_type, is_active)
VALUES (
    'a0000000-0000-0000-0000-000000000001',
    'vexo-atelier',
    'VEXO Atelier | أزياء فاخرة',
    'fashion',
    true
);

-- إعدادات المتجر A: تفعيل البوابات الثلاث (نوع أزياء + مرخص من الإدارة + مفعّل من المالك)
INSERT INTO public.store_settings (
    store_id,
    store_name,
    store_type,
    fashion_experience_unlocked,
    fashion_experience_enabled,
    fashion_config,
    currency,
    whatsapp_number,
    city_rates
) VALUES (
    'a0000000-0000-0000-0000-000000000001',
    'VEXO Atelier',
    'fashion',
    true,
    true,
    jsonb_build_object(
        'mannequin_style', 'matte_ceramic',
        'default_view', 'varde_stage',
        'backdrop_theme', 'sandstone_arch',
        'enable_shoe_pedestal', true
    ),
    'LYD',
    '218910000000',
    '{"طرابلس": 15, "بنغازي": 25, "مصراتة": 20, "الزاوية": 15}'::JSONB
);

-- ============================================================================
-- 3. CREATE STORE B (VEXO TECH - ELECTRONICS STORE)
-- ============================================================================

INSERT INTO public.stores (id, slug, name, store_type, is_active)
VALUES (
    'b0000000-0000-0000-0000-000000000002',
    'vexo-tech',
    'VEXO Tech | إلكترونيات',
    'electronics',
    true
);

-- إعدادات المتجر B: الميزة مغلقة ومحظورة لأن نوع النشاط إلكترونيات
INSERT INTO public.store_settings (
    store_id,
    store_name,
    store_type,
    fashion_experience_unlocked,
    fashion_experience_enabled,
    fashion_config,
    currency,
    whatsapp_number,
    city_rates
) VALUES (
    'b0000000-0000-0000-0000-000000000002',
    'VEXO Tech',
    'electronics',
    false,
    false,
    '{}'::JSONB,
    'LYD',
    '218920000000',
    '{"طرابلس": 10, "بنغازي": 20}'::JSONB
);

-- ============================================================================
-- 4. SEED PRODUCTS FOR STORE A (BOUTIQUE & SNEAKERS)
-- ============================================================================

-- منتج 1: جاكيت زيتي (Canvas Chore Jacket)
INSERT INTO public.products (id, store_id, title, description, price, cost_price, compare_at_price, category, stock, images)
VALUES (
    'c0000000-0000-0000-0000-000000000001',
    'a0000000-0000-0000-0000-000000000001',
    'Canvas Chore Jacket',
    'جاكيت كلاسيكي متين بقماش الكانفاس الطبيعي مع تفاصيل معمارية مستوحاة من التصميم الإيطالي.',
    148.00,
    75.00,
    195.00,
    'Outerwear',
    25,
    ARRAY['https://images.unsplash.com/photo-1544441893-675973e31985?auto=format&fit=crop&w=800&q=80']
);

-- منتج 2: بومبر جاكيت كحلي (Nylon Bomber Jacket)
INSERT INTO public.products (id, store_id, title, description, price, cost_price, compare_at_price, category, stock, images)
VALUES (
    'c0000000-0000-0000-0000-000000000002',
    'a0000000-0000-0000-0000-000000000001',
    'Nylon Bomber Jacket',
    'جاكيت بومبر بلمعة مطفية مقاوم للماء والرياح، قصة عصرية تناسب الإطلالات اليومية الفاخرة.',
    165.00,
    80.00,
    210.00,
    'Outerwear',
    18,
    ARRAY['https://images.unsplash.com/photo-1591047139829-d91aecb6caea?auto=format&fit=crop&w=800&q=80']
);

-- منتج 3: قميص كتان سماوي (Linen Classic Shirt)
INSERT INTO public.products (id, store_id, title, description, price, cost_price, compare_at_price, category, stock, images)
VALUES (
    'c0000000-0000-0000-0000-000000000003',
    'a0000000-0000-0000-0000-000000000001',
    'Linen Classic Shirt',
    'قميص كتان طبيعي خفيف ومريح للغاية، أكمام قابلة للطي وياقة كلاسيكية مشدودة.',
    78.00,
    35.00,
    110.00,
    'Tops',
    30,
    ARRAY['https://images.unsplash.com/photo-1602810318383-e386cc2a3ccf?auto=format&fit=crop&w=800&q=80']
);

-- منتج 4: سنيكرز كلاسيكي فاخر (Air Jordan 1 High OG)
INSERT INTO public.products (id, store_id, title, description, price, cost_price, compare_at_price, category, stock, images)
VALUES (
    'c0000000-0000-0000-0000-000000000004',
    'a0000000-0000-0000-0000-000000000001',
    'Air Jordan 1 High OG',
    'حذاء رياضي أيقوني بجلد ناعم عالي الجودة مع وسادة هوائية توفر أقصى درجات الراحة والثبات.',
    225.00,
    130.00,
    280.00,
    'Footwear',
    15,
    ARRAY['https://images.unsplash.com/photo-1552346154-21d32810aba3?auto=format&fit=crop&w=800&q=80']
);

-- منتجات للمتجر B (إلكترونيات) لإثبات العزل
INSERT INTO public.products (id, store_id, title, description, price, cost_price, category, stock, images)
VALUES (
    'd0000000-0000-0000-0000-000000000001',
    'b0000000-0000-0000-0000-000000000002',
    'Wireless Noise-Cancelling Headphones',
    'سماعات رأس لاسلكية احترافية مع عزل صوت نشط وبطارية تدوم 40 ساعة.',
    320.00,
    200.00,
    'Audio',
    12,
    ARRAY['https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=800&q=80']
);

-- ============================================================================
-- 5. SEED PRODUCT VARIANTS (SIZES & COLORS)
-- ============================================================================

-- مقاسات الجاكيت الزيتي
INSERT INTO public.product_variants (store_id, product_id, size, color, stock) VALUES
('a0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'S', 'Olive Green', 5),
('a0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'M', 'Olive Green', 8),
('a0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'L', 'Olive Green', 8),
('a0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'XL', 'Olive Green', 4);

-- مقاسات البومبر جاكيت
INSERT INTO public.product_variants (store_id, product_id, size, color, stock) VALUES
('a0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000002', 'S', 'Navy Blue', 4),
('a0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000002', 'M', 'Navy Blue', 6),
('a0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000002', 'L', 'Navy Blue', 5),
('a0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000002', 'XL', 'Navy Blue', 3);

-- مقاسات حذاء السنيكرز (EU Sizes 40-45)
INSERT INTO public.product_variants (store_id, product_id, size, color, stock) VALUES
('a0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000004', '40', 'Black / Red / White', 3),
('a0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000004', '41', 'Black / Red / White', 3),
('a0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000004', '42', 'Black / Red / White', 4),
('a0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000004', '43', 'Black / Red / White', 3),
('a0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000004', '44', 'Black / Red / White', 2);

-- ============================================================================
-- 6. SEED IMMERSIVE FASHION ASSETS (VARDE STAGE & LEDGE PEDESTAL)
-- ============================================================================

-- أصل 1: صورة الموديل بالجاكيت الزيتي
INSERT INTO public.fashion_assets (store_id, product_id, asset_type, image_url, wear_with_ids)
VALUES (
    'a0000000-0000-0000-0000-000000000001',
    'c0000000-0000-0000-0000-000000000001',
    'mannequin_garment',
    'https://images.unsplash.com/photo-1544441893-675973e31985?auto=format&fit=crop&w=1000&q=85',
    ARRAY['c0000000-0000-0000-0000-000000000003'::UUID, 'c0000000-0000-0000-0000-000000000004'::UUID]
);

-- أصل 2: صورة الموديل بالبومبر جاكيت الكحلي
INSERT INTO public.fashion_assets (store_id, product_id, asset_type, image_url, wear_with_ids)
VALUES (
    'a0000000-0000-0000-0000-000000000001',
    'c0000000-0000-0000-0000-000000000002',
    'mannequin_garment',
    'https://images.unsplash.com/photo-1591047139829-d91aecb6caea?auto=format&fit=crop&w=1000&q=85',
    ARRAY['c0000000-0000-0000-0000-000000000003'::UUID, 'c0000000-0000-0000-0000-000000000004'::UUID]
);

-- أصل 3: صورة الموديل بالقميص الكتان السماوي
INSERT INTO public.fashion_assets (store_id, product_id, asset_type, image_url, wear_with_ids)
VALUES (
    'a0000000-0000-0000-0000-000000000001',
    'c0000000-0000-0000-0000-000000000003',
    'mannequin_garment',
    'https://images.unsplash.com/photo-1602810318383-e386cc2a3ccf?auto=format&fit=crop&w=1000&q=85',
    ARRAY['c0000000-0000-0000-0000-000000000004'::UUID]
);

-- أصل 4: منصة السنيكرز ثلاثية الزوايا (LEDGE Sneaker Stage)
INSERT INTO public.fashion_assets (store_id, product_id, asset_type, image_url, stage_angles)
VALUES (
    'a0000000-0000-0000-0000-000000000001',
    'c0000000-0000-0000-0000-000000000004',
    'shoe_stage',
    'https://images.unsplash.com/photo-1552346154-21d32810aba3?auto=format&fit=crop&w=1000&q=85',
    jsonb_build_array(
        jsonb_build_object('angle', 'side', 'label', 'المنظور الجانبي', 'url', 'https://images.unsplash.com/photo-1552346154-21d32810aba3?auto=format&fit=crop&w=1000&q=85'),
        jsonb_build_object('angle', 'top_angle', 'label', 'المنظور العلوي 45°', 'url', 'https://images.unsplash.com/photo-1584735935682-2f2b69dff9d2?auto=format&fit=crop&w=1000&q=85'),
        jsonb_build_object('angle', 'pedestal', 'label', 'على المنصة المعمارية', 'url', 'https://images.unsplash.com/photo-1595950653106-6c9ebd614d3a?auto=format&fit=crop&w=1000&q=85')
    )
);

-- ============================================================================
-- END OF SEED DATA
-- ============================================================================
