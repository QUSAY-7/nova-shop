import { verifyStoreAccess } from "./_auth.js";

/**
 * Authorized order cancellation endpoint (owner/manager only).
 * - Requires explicit per-item condition ('salable' | 'damaged') in item_conditions
 *   so mixed-condition orders cannot be misprocessed with a single boolean flag.
 * - Delegates strictly to cancel_order_atomic (blocks shipped/delivered orders and checks ROW_COUNT).
 */
export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");

  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Method Not Allowed" });

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {});
    const { store_id, order_id, reason, item_conditions } = body;

    if (!store_id || !order_id) {
      return res.status(400).json({ error: "store_id and order_id are required" });
    }
    if (!Array.isArray(item_conditions) || item_conditions.length === 0) {
      return res.status(400).json({
        error: "item_conditions array specifying 'salable' or 'damaged' for each item is required",
      });
    }

    const auth = await verifyStoreAccess(req, store_id, ["owner", "manager"]);
    if (!auth.ok) {
      return res.status(auth.status).json({ error: auth.error });
    }

    const { data, error } = await auth.supabaseAdmin.rpc("cancel_order_atomic", {
      p_store_id: store_id,
      p_order_id: order_id,
      p_reason: reason ? String(reason).trim() : "cancelled",
      p_item_conditions: item_conditions,
      p_cancelled_by: auth.user.id,
    });

    if (error) {
      const msg = String(error.message || "");
      const status = msg.startsWith("INVALID_STATE:")
        ? 409
        : msg.startsWith("ORDER_NOT_FOUND:") || msg.startsWith("INVENTORY_RESTORE_FAILED:")
        ? 404
        : 400;
      return res.status(status).json({ error: msg });
    }

    return res.status(200).json(data);
  } catch (err) {
    return res.status(500).json({ error: err.message || "خطأ داخلي في الخادم" });
  }
}
