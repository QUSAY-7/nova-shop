import { getSupabaseAdmin } from "./_auth.js";

const PAYMENT_METHOD_NORMALIZE = {
  cash: "cash",
  "كاش": "cash",
  bank: "bank",
  "تحويل بنكي": "bank",
  ezone: "ezone",
  "Ezone Pay (دفع إلكتروني)": "ezone",
};

function mapRpcErrorToHttp(message) {
  const msg = String(message || "");
  if (msg.startsWith("INVALID_INPUT:") || msg.startsWith("INVALID_ITEM:") || msg.startsWith("INVALID_CITY:")) {
    return { status: 400, error: msg };
  }
  if (msg.startsWith("STORE_NOT_FOUND:") || msg.startsWith("PRODUCT_NOT_FOUND:") || msg.startsWith("VARIANT_NOT_FOUND:")) {
    return { status: 404, error: msg };
  }
  if (
    msg.startsWith("INSUFFICIENT_STOCK:") ||
    msg.startsWith("IDEMPOTENCY_KEY_REUSED:") ||
    msg.startsWith("INVALID_COUPON:") ||
    msg.startsWith("EXPIRED_COUPON:") ||
    msg.startsWith("COUPON_LIMIT_REACHED:") ||
    msg.startsWith("COUPON_MIN_AMOUNT:") ||
    msg.startsWith("COUPON_ALREADY_USED:")
  ) {
    return { status: 409, error: msg };
  }
  return { status: 500, error: "تعذر إتمام الطلب في قاعدة البيانات: " + msg };
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Idempotency-Key");

  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method Not Allowed" });
  }

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {});
    const {
      store_id,
      items,
      customer_name,
      customer_phone,
      customer_address,
      payment_method,
      delivery_city,
      delivery_area,
      coupon_code,
      device_fingerprint,
      idempotency_key,
    } = body;

    if (!store_id) {
      return res.status(400).json({ error: "معرّف المتجر (store_id) مطلوب" });
    }
    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: "السلة فارغة، يرجى إضافة منتجات" });
    }
    if (!customer_name || !customer_phone || !delivery_city) {
      return res.status(400).json({ error: "يرجى إكمال جميع بيانات الطلب (الاسم، الهاتف، المدينة)" });
    }

    const normalizedPayment = PAYMENT_METHOD_NORMALIZE[String(payment_method || "cash").trim()];
    if (!normalizedPayment) {
      return res.status(400).json({ error: "طريقة الدفع غير مدعومة" });
    }

    // Strip any client-supplied prices, shipping_cost, or discount_amount — never trust client totals
    const sanitizedItems = items.map((item) => ({
      product_id: item.product_id,
      variant_id: item.variant_id || null,
      quantity: Number(item.quantity ?? item.qty ?? 0),
      size: item.size || null,
      color: item.color || null,
    }));

    const headerIdemKey = req.headers?.["idempotency-key"] || req.headers?.["Idempotency-Key"];
    const effectiveIdemKey = String(idempotency_key || headerIdemKey || "").trim();
    if (!effectiveIdemKey || effectiveIdemKey.length < 8) {
      return res.status(400).json({ error: "مفتاح منع التكرار (idempotency_key) مطلوب ولا يقل عن 8 أحرف" });
    }

    const supabaseAdmin = getSupabaseAdmin();

    const { data, error } = await supabaseAdmin.rpc("create_order_atomic", {
      p_store_id: store_id,
      p_items: sanitizedItems,
      p_customer_name: String(customer_name).trim(),
      p_customer_phone: String(customer_phone).trim(),
      p_delivery_city: String(delivery_city).trim(),
      p_delivery_area: delivery_area ? String(delivery_area).trim() : null,
      p_customer_address: customer_address ? String(customer_address).trim() : "",
      p_payment_method: normalizedPayment,
      p_coupon_code: coupon_code ? String(coupon_code).trim() : null,
      p_device_fingerprint: device_fingerprint ? String(device_fingerprint).trim() : null,
      p_idempotency_key: effectiveIdemKey,
    });

    if (error) {
      const mapped = mapRpcErrorToHttp(error.message);
      return res.status(mapped.status).json({ error: mapped.error });
    }

    return res.status(200).json({
      order: data.order,
      verified_total: Number(data.verified_total),
      is_duplicate: Boolean(data.is_duplicate),
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || "حدث خطأ غير متوقع في الخادم" });
  }
}
