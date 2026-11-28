import { verifyStoreAccess } from "./_auth.js";

/**
 * Server-side payment confirmation endpoint.
 * - Rejects unauthenticated callers and non-store members (401/403).
 * - Rejects client-only confirmation of online payments (ezone) because
 *   verified Ezone Pay webhook/status documentation & signing secrets are not yet configured.
 * - Allows authorized store owner/manager to confirm offline cash/bank receipt atomically.
 */
export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");

  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Method Not Allowed" });

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {});
    const { store_id, order_id, payment_reference } = body;

    if (!store_id || !order_id) {
      return res.status(400).json({ error: "store_id and order_id are required" });
    }

    const auth = await verifyStoreAccess(req, store_id, ["owner", "manager"]);
    if (!auth.ok) {
      return res.status(auth.status).json({ error: auth.error });
    }

    const { data: order, error: fetchErr } = await auth.supabaseAdmin
      .from("orders")
      .select("id, store_id, payment_method, payment_status")
      .eq("id", order_id)
      .eq("store_id", store_id)
      .maybeSingle();

    if (fetchErr || !order) {
      return res.status(404).json({ error: "الطلب غير موجود في هذا المتجر" });
    }

    if (order.payment_method === "ezone") {
      return res.status(501).json({
        error:
          "تأكيد الدفع الإلكتروني (Ezone Pay) معطّل يدوياً؛ يتطلب التحقق الخادمي الموثوق عبر Webhook/API مزود الدفع",
      });
    }

    const { data, error } = await auth.supabaseAdmin.rpc("confirm_order_payment", {
      p_store_id: store_id,
      p_order_id: order_id,
      p_payment_reference: payment_reference ? String(payment_reference).trim() : null,
      p_confirmed_by: auth.user.id,
    });

    if (error) {
      return res.status(400).json({ error: error.message });
    }

    return res.status(200).json(data);
  } catch (err) {
    return res.status(500).json({ error: err.message || "خطأ داخلي في الخادم" });
  }
}
