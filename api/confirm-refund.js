import { verifyStoreAccess } from "./_auth.js";

/**
 * Staff-confirmed manual refund endpoint (owner/manager only).
 * NOTE: This records an authorized staff member's manual confirmation that an offline
 * (cash/bank) refund was completed outside the system; it is NOT automated gateway proof.
 * - Requires order to be in payment_status = 'refund_pending'.
 * - Blocks manual refund confirmation for online Ezone Pay orders (501) until provider verification exists.
 * - Records confirming staff user_id + timestamp in PostgreSQL.
 */
export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");

  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Method Not Allowed" });

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {});
    const { store_id, order_id, refund_reference } = body;

    if (!store_id || !order_id || !String(refund_reference || "").trim()) {
      return res.status(400).json({ error: "store_id, order_id, and refund_reference are required" });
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
          "تأكيد استرداد الدفع الإلكتروني (Ezone Pay) معطّل يدوياً؛ يتطلب التحقق الخادمي الموثوق من بوابة الدفع",
      });
    }

    const { data, error } = await auth.supabaseAdmin.rpc("confirm_order_refund", {
      p_store_id: store_id,
      p_order_id: order_id,
      p_refund_reference: String(refund_reference).trim(),
      p_confirmed_by: auth.user.id,
    });

    if (error) {
      const msg = String(error.message || "");
      const status = msg.startsWith("INVALID_STATE:") ? 409 : 400;
      return res.status(status).json({ error: msg });
    }

    return res.status(200).json({
      ...data,
      confirmation_mode: "manual_staff_confirmation",
      confirmed_by: auth.user.id,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || "خطأ داخلي في الخادم" });
  }
}
