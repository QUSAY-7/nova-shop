import { verifyStoreAccess } from "./_auth.js";

const STATUS_MAP = {
  "جديد": "new",
  new: "new",
  "قيد التجهيز": "preparing",
  preparing: "preparing",
  "تم الشحن": "shipped",
  shipped: "shipped",
  "تم التسليم": "delivered",
  delivered: "delivered",
};

/**
 * Authorized order fulfillment status endpoint (owner/manager/staff).
 * - Only transitions non-financial fulfillment statuses: new, preparing, shipped, delivered.
 * - Cancellation must go through /api/cancel-order (inventory + COGS + financial ledger).
 * - Never touches payment_status (must go through /api/confirm-payment or /api/confirm-refund).
 */
export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");

  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Method Not Allowed" });

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {});
    const { store_id, order_id, status } = body;

    if (!store_id || !order_id || !status) {
      return res.status(400).json({ error: "store_id, order_id, and status are required" });
    }

    const rawStatus = String(status).trim();
    if (rawStatus === "ملغي" || rawStatus === "cancelled") {
      return res.status(400).json({ error: "Order cancellation must use /api/cancel-order" });
    }

    const dbStatus = STATUS_MAP[rawStatus];
    if (!dbStatus) {
      return res.status(400).json({ error: `Unsupported order status: ${rawStatus}` });
    }

    const auth = await verifyStoreAccess(req, store_id, ["owner", "manager", "staff"]);
    if (!auth.ok) {
      return res.status(auth.status).json({ error: auth.error });
    }

    const { data: existing, error: fetchErr } = await auth.supabaseAdmin
      .from("orders")
      .select("id, status")
      .eq("id", order_id)
      .eq("store_id", store_id)
      .maybeSingle();

    if (fetchErr) {
      return res.status(500).json({ error: fetchErr.message });
    }
    if (!existing) {
      return res.status(404).json({ error: "Order not found" });
    }
    if (existing.status === "cancelled") {
      return res.status(409).json({ error: "Cannot change status of a cancelled order" });
    }

    const { data: updated, error: updateErr } = await auth.supabaseAdmin
      .from("orders")
      .update({ status: dbStatus, updated_at: new Date().toISOString() })
      .eq("id", order_id)
      .eq("store_id", store_id)
      .select("id, order_number, status, payment_status, updated_at")
      .single();

    if (updateErr) {
      return res.status(500).json({ error: updateErr.message });
    }

    return res.status(200).json({ ok: true, order: updated });
  } catch (err) {
    return res.status(500).json({ error: err.message || "Internal server error" });
  }
}
