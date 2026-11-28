import { verifyStoreAccess } from "./_auth.js";

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  if (req.method === "OPTIONS") return res.status(200).end();

  try {
    // GET — جلب قائمة الكوبونات (محمي بـ JWT وعضوية المتجر)
    if (req.method === "GET") {
      const store_id = req.query?.store_id;
      if (!store_id) return res.status(400).json({ error: "store_id required" });

      const auth = await verifyStoreAccess(req, store_id, ["owner", "manager", "staff"]);
      if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

      const { data, error } = await auth.supabaseAdmin
        .from("coupons")
        .select("*")
        .eq("store_id", store_id)
        .order("created_at", { ascending: false })
        .limit(100);

      if (error) return res.status(500).json({ error: error.message });
      return res.status(200).json({ coupons: data || [] });
    }

    // POST — إنشاء كوبون جديد (محمي بـ JWT ودور owner أو manager)
    if (req.method !== "POST") return res.status(405).json({ error: "Method Not Allowed" });

    const body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {});
    const { store_id, code, percent, max_uses, expires_at, created_for_phone } = body;

    if (!code || !percent || !store_id) {
      return res.status(400).json({ error: "الحقول المطلوبة: store_id, code, percent" });
    }

    const auth = await verifyStoreAccess(req, store_id, ["owner", "manager"]);
    if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

    const cleanCode = String(code).trim().toUpperCase();
    const numericPercent = Number(percent);
    if (!Number.isFinite(numericPercent) || numericPercent < 1 || numericPercent > 100) {
      return res.status(400).json({ error: "نسبة الخصم يجب أن تكون بين 1 و 100" });
    }

    // التحقق من عدم وجود كود مكرر داخل نفس المتجر فقط (متوافق مع UNIQUE(store_id, code))
    const { data: existing } = await auth.supabaseAdmin
      .from("coupons")
      .select("id")
      .eq("store_id", store_id)
      .eq("code", cleanCode)
      .maybeSingle();

    if (existing) {
      return res.status(409).json({ error: "هذا الكود موجود مسبقاً في هذا المتجر، جرب كوداً آخر" });
    }

    const { data, error } = await auth.supabaseAdmin
      .from("coupons")
      .insert([
        {
          store_id,
          code: cleanCode,
          percent: numericPercent,
          max_uses: Math.max(1, Number(max_uses) || 1),
          used_count: 0,
          is_active: true,
          created_for_phone: created_for_phone || null,
          expires_at: expires_at ? new Date(expires_at).toISOString() : null,
        },
      ])
      .select()
      .single();

    if (error) return res.status(400).json({ error: error.message });
    return res.status(200).json({ coupon: data });
  } catch (err) {
    return res.status(500).json({ error: err.message || "خطأ غير متوقع" });
  }
}
