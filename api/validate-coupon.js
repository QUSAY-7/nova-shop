import { getSupabaseAdmin } from "./_auth.js";

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Method Not Allowed" });

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {});
    const { code, customer_phone, device_fingerprint, store_id, subtotal } = body;

    if (!store_id) {
      return res.status(400).json({ valid: false, message: "معرّف المتجر (store_id) مطلوب" });
    }
    if (!code) {
      return res.status(400).json({ valid: false, message: "يرجى إدخال كود الخصم" });
    }

    const supabase = getSupabaseAdmin();

    // Strict store isolation: never allow store_id.is.null or cross-store lookup
    const { data: coupon, error } = await supabase
      .from("coupons")
      .select("id, store_id, code, percent, max_uses, used_count, expires_at, is_active, min_order_amount, max_discount_amount")
      .eq("store_id", store_id)
      .eq("code", String(code).trim().toUpperCase())
      .maybeSingle();

    if (error) {
      return res.status(500).json({ valid: false, message: "خطأ في التحقق من الكوبون" });
    }

    if (!coupon) {
      return res.status(200).json({ valid: false, message: "كود الخصم غير موجود أو غير صالح لهذا المتجر" });
    }

    if (!coupon.is_active) {
      return res.status(200).json({ valid: false, message: "هذا الكود غير مفعّل حالياً" });
    }

    if (coupon.expires_at && new Date(coupon.expires_at) < new Date()) {
      return res.status(200).json({ valid: false, message: "انتهت صلاحية كود الخصم هذا" });
    }

    if (coupon.used_count >= coupon.max_uses) {
      return res.status(200).json({ valid: false, message: "تم استخدام هذا الكود بالحد الأقصى المسموح" });
    }

    if (subtotal !== undefined && subtotal !== null && Number(subtotal) < Number(coupon.min_order_amount || 0)) {
      return res.status(200).json({
        valid: false,
        message: `الحد الأدنى للطلب لاستخدام هذا الكوبون هو ${coupon.min_order_amount}`,
      });
    }

    const orFilters = [];
    if (customer_phone) orFilters.push(`customer_phone.eq.${String(customer_phone).trim()}`);
    if (device_fingerprint) orFilters.push(`device_fingerprint.eq.${String(device_fingerprint).trim()}`);

    if (orFilters.length > 0) {
      const { data: existingUse } = await supabase
        .from("coupon_uses")
        .select("id")
        .eq("coupon_id", coupon.id)
        .eq("store_id", store_id)
        .or(orFilters.join(","))
        .maybeSingle();

      if (existingUse) {
        return res.status(200).json({ valid: false, message: "لقد استخدمت هذا الكود من قبل، يُمنع الاستخدام مرتين" });
      }
    }

    return res.status(200).json({
      valid: true,
      percent: coupon.percent,
      coupon_id: coupon.id,
      min_order_amount: Number(coupon.min_order_amount || 0),
      max_discount_amount: coupon.max_discount_amount !== null ? Number(coupon.max_discount_amount) : null,
    });
  } catch (err) {
    return res.status(500).json({ valid: false, message: err.message || "خطأ غير متوقع" });
  }
}
