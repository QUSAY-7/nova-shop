import { getSupabaseAdmin } from "./_auth.js";

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Method Not Allowed" });

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {});
    const { store_id, customer_name, customer_phone, customer_city, cart_items, cart_total } = body;

    if (!customer_phone || !store_id) {
      return res.status(400).json({ ok: false });
    }

    const supabase = getSupabaseAdmin();

    // Verify target store exists and is active before writing
    const { data: store } = await supabase
      .from("stores")
      .select("id, is_active")
      .eq("id", store_id)
      .eq("is_active", true)
      .maybeSingle();

    if (!store) {
      return res.status(404).json({ ok: false });
    }

    const cleanPhone = String(customer_phone).trim();
    const safeTotal = Math.max(0, Number(cart_total) || 0);
    const safeItems = Array.isArray(cart_items) ? cart_items : [];
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

    const { data: existing } = await supabase
      .from("abandoned_carts")
      .select("id")
      .eq("store_id", store_id)
      .eq("customer_phone", cleanPhone)
      .eq("recovered", false)
      .gte("created_at", since)
      .maybeSingle();

    if (existing) {
      await supabase
        .from("abandoned_carts")
        .update({
          customer_name: customer_name ? String(customer_name).trim() : null,
          customer_city: customer_city ? String(customer_city).trim() : null,
          cart_items: safeItems,
          cart_total: safeTotal,
          updated_at: new Date().toISOString(),
        })
        .eq("id", existing.id)
        .eq("store_id", store_id);
    } else {
      await supabase.from("abandoned_carts").insert([
        {
          store_id,
          customer_name: customer_name ? String(customer_name).trim() : null,
          customer_phone: cleanPhone,
          customer_city: customer_city ? String(customer_city).trim() : null,
          cart_items: safeItems,
          cart_total: safeTotal,
          recovered: false,
        },
      ]);
    }

    // Never return private customer details in response
    return res.status(200).json({ ok: true });
  } catch (err) {
    return res.status(200).json({ ok: false });
  }
}
