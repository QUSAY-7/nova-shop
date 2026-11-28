// src/services/orderService.ts
import { supabase, CURRENT_STORE_ID } from "../supabaseClient";
import type { EzonePayload } from "../types";

// ─── أنواع المدخلات ───
interface SubmitOrderParams {
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  deliveryCity: string;
  deliveryArea: string;
  formattedFullAddress: string;
  items: Array<{
    product_id: string;
    name: string;
    price: number;
    quantity: number;
    size?: string;
    color?: string;
    image_url?: string;
  }>;
  paymentMethod: string;
  shippingCost: number;
  couponCode?: string | null;
  discountAmount?: number;
  couponId?: string | null;
  deviceFingerprint?: string | null;
  idempotencyKey?: string | null;
}

interface SubmitOrderResult {
  order: { id: string; [key: string]: unknown };
  verifiedTotal: number;
}

interface DispatchParams {
  orderId: string;
  customerName: string;
  customerPhone: string;
  deliveryCity: string;
  deliveryArea: string;
  formattedFullAddress: string;
  items: SubmitOrderParams["items"];
  totalPrice: number;
  shippingCost: number;
}

interface EzonePaymentParams {
  orderId: string;
  customerName: string;
  customerPhone: string;
  totalPrice: number;
}

// ─── إرسال وحفظ الطلب ───
export async function submitOrder({
  customerName,
  customerPhone,
  customerAddress,
  deliveryCity,
  deliveryArea,
  formattedFullAddress,
  items,
  paymentMethod,
  shippingCost,
  couponCode,
  discountAmount,
  couponId,
  deviceFingerprint,
  idempotencyKey,
}: SubmitOrderParams): Promise<SubmitOrderResult> {
  const effectiveIdemKey =
    idempotencyKey ||
    (typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : `ord-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`);

  const requestBody = {
    store_id: CURRENT_STORE_ID,
    items,
    customer_name: customerName.trim(),
    customer_phone: customerPhone.trim(),
    customer_address: formattedFullAddress,
    payment_method: paymentMethod,
    delivery_city: deliveryCity,
    delivery_area: deliveryArea || deliveryCity,
    shipping_cost: shippingCost,
    coupon_code: couponCode || null,
    discount_amount: discountAmount || 0,
    coupon_id: couponId || null,
    device_fingerprint: deviceFingerprint || null,
    idempotency_key: effectiveIdemKey,
  };

  const res = await fetch("/api/create-order", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(requestBody),
  });

  const text = await res.text();
  if (!res.ok) {
    let errMsg = text;
    try {
      const err = JSON.parse(text);
      errMsg = err.error || err.message || text;
    } catch (_) {}
    throw new Error(errMsg);
  }

  const apiResponse = JSON.parse(text);
  const { order: insertedOrder, verified_total } = apiResponse;

  if (!insertedOrder) {
    throw new Error("لم يتم إرجاع بيانات الطلب من الخادم.");
  }

  await dispatchDarbAssabil({
    orderId: insertedOrder.id,
    customerName,
    customerPhone,
    deliveryCity,
    deliveryArea,
    formattedFullAddress,
    items,
    totalPrice: verified_total,
    shippingCost,
  });

  return {
    order: insertedOrder,
    verifiedTotal: verified_total,
  };
}

// ─── إرسال الشحنة لدرب السبيل ───
async function dispatchDarbAssabil({
  orderId,
  customerName,
  customerPhone,
  deliveryCity,
  deliveryArea,
  formattedFullAddress,
  items,
  totalPrice,
  shippingCost,
}: DispatchParams): Promise<void> {
  try {
    const storedConfigs = JSON.parse(
      localStorage.getItem("nova_integration_providers_config") || "{}"
    );
    const darbCfg = storedConfigs["darb_assabil"];
    if (darbCfg && darbCfg.isActive !== false && orderId) {
      await supabase
        .from("orders")
        .update({
          tracking_number: `DS-${orderId}`,
          delivery_provider: "darb_assabil",
        })
        .eq("id", orderId);

      await fetch("/api/dispatch-shipment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          order: {
            id: orderId,
            customer_name: customerName.trim(),
            customer_phone: customerPhone.trim(),
            delivery_city: deliveryCity,
            delivery_area: deliveryArea || deliveryCity,
            customer_address: formattedFullAddress,
            items,
            total_price: totalPrice,
            shipping_cost: shippingCost,
          },
        }),
      });
    }
  } catch (e) {
    console.warn("Darb Assabil dispatch error:", e);
  }
}

// ─── الدفع الإلكتروني عبر Ezone ───
export async function initiateEzonePayment({
  orderId,
  customerName,
  customerPhone,
  totalPrice,
}: EzonePaymentParams): Promise<string> {
  const nameParts = (customerName || "زبون المتجر").trim().split(" ");
  let firstName = nameParts[0] || "زبون";
  let lastName = nameParts.slice(1).join(" ") || "المتجر";
  if (firstName.length < 3)
    firstName = firstName + "...".slice(0, 3 - firstName.length);
  if (lastName.length < 3)
    lastName = lastName + "...".slice(0, 3 - lastName.length);

  const ezonePayload: EzonePayload = {
    Title: `طلب متجر #${orderId}`,
    OrderReference: `ORD-${orderId}`,
    IsUniqueOrderReference: true,
    InternalReference: `NOVA-${orderId}`,
    Amount: Number(totalPrice),
    Currency: 1,
    Note: "طلب شراء عبر المتجر الإلكتروني",
    Customer: {
      FirstName: firstName,
      LastName: lastName,
      PhoneNumber: customerPhone || "0910000000",
    },
    RedirectUrl: `${window.location.origin}/?payment_success=true&order_id=${orderId}`,
  };

  const ezRes = await fetch("/api/ezone-pay", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ payload: ezonePayload }),
  });

  const ezText = await ezRes.text();
  if (!ezRes.ok) {
    throw new Error(`خطأ Ezone Pay (${ezRes.status})`);
  }

  const result = JSON.parse(ezText);
  if (result.success && result.data?.Link) {
    return result.data.Link;
  } else {
    throw new Error(result.error || "لم يتم إرجاع رابط الدفع من Ezone Pay.");
  }
}