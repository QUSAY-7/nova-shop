import createOrderHandler from "../api/create-order.js";
import confirmPaymentHandler from "../api/confirm-payment.js";
import cancelOrderHandler from "../api/cancel-order.js";
import confirmRefundHandler from "../api/confirm-refund.js";
import trackCartHandler from "../api/track-cart.js";
import { createClient } from "@supabase/supabase-js";

const VEXO_URL = process.env.VEXO_SUPABASE_URL || process.env.SUPABASE_URL || "https://zulbukvvmzrljqieepar.supabase.co";
const VEXO_ANON = process.env.VEXO_SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || "";
const VEXO_SERVICE = process.env.VEXO_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || "";

if (!VEXO_ANON || !VEXO_SERVICE) {
  console.error("Missing required env vars: VEXO_SUPABASE_ANON_KEY and VEXO_SERVICE_ROLE_KEY");
  process.exit(1);
}

process.env.SUPABASE_URL = VEXO_URL;
process.env.SUPABASE_SERVICE_ROLE_KEY = VEXO_SERVICE;

const STORE_A = "a0000000-0000-0000-0000-000000000001";
const STORE_B = "b0000000-0000-0000-0000-000000000002";
const PROD_A1 = "c0000000-0000-0000-0000-000000000001"; // price 148, cost 75
const PROD_A2 = "c0000000-0000-0000-0000-000000000002"; // price 165, cost 80
const PROD_B1 = "d0000000-0000-0000-0000-000000000001"; // Store B: price 320, cost 200

const sb = createClient(VEXO_URL, VEXO_SERVICE, { auth: { autoRefreshToken: false, persistSession: false } });
const anonClient = createClient(VEXO_URL, VEXO_ANON, { auth: { autoRefreshToken: false, persistSession: false } });

function makeRes() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(k, v) { this.headers[k] = v; },
    status(c) { this.statusCode = c; return this; },
    json(d) { this.body = d; return this; },
    end() { return this; },
  };
}

async function callHandler(handler, payload, token = null) {
  const res = makeRes();
  const headers = token ? { authorization: `Bearer ${token}` } : {};
  await handler({ method: "POST", headers, body: payload }, res);
  return res;
}

async function run() {
  const results = [];
  const check = (name, pass, detail) => {
    results.push({ name, pass, detail });
    console.log(`${pass ? "PASS" : "FAIL"} | ${name} | ${detail}`);
  };

  const ownerEmail = `phase2_owner_${Date.now()}@vexo.local`;
  const staffEmail = `phase2_staff_${Date.now()}@vexo.local`;
  const pass = "Phase2Audit2026!";

  const { data: ownerAuth } = await sb.auth.admin.createUser({ email: ownerEmail, password: pass, email_confirm: true });
  const { data: staffAuth } = await sb.auth.admin.createUser({ email: staffEmail, password: pass, email_confirm: true });
  const ownerId = ownerAuth.user.id;
  const staffId = staffAuth.user.id;

  await sb.from("store_members").insert([
    { store_id: STORE_A, user_id: ownerId, role: "owner" },
    { store_id: STORE_A, user_id: staffId, role: "staff" },
  ]);

  const ownerToken = (await anonClient.auth.signInWithPassword({ email: ownerEmail, password: pass })).data.session.access_token;
  const staffToken = (await anonClient.auth.signInWithPassword({ email: staffEmail, password: pass })).data.session.access_token;

  try {
    const unauthPay = await callHandler(confirmPaymentHandler, { store_id: STORE_A, order_id: PROD_A1 });
    const unauthCancel = await callHandler(cancelOrderHandler, { store_id: STORE_A, order_id: PROD_A1, item_conditions: [{ product_id: PROD_A1, condition: "salable" }] });
    const unauthRefund = await callHandler(confirmRefundHandler, { store_id: STORE_A, order_id: PROD_A1, refund_reference: "REF-1" });
    check("Auth A1: Unauthenticated confirm/cancel/refund rejected (401)", unauthPay.statusCode === 401 && unauthCancel.statusCode === 401 && unauthRefund.statusCode === 401, `statuses=${unauthPay.statusCode},${unauthCancel.statusCode},${unauthRefund.statusCode}`);

    const staffRefund = await callHandler(confirmRefundHandler, { store_id: STORE_A, order_id: PROD_A1, refund_reference: "REF-1" }, staffToken);
    const crossRefund = await callHandler(confirmRefundHandler, { store_id: STORE_B, order_id: PROD_B1, refund_reference: "REF-1" }, ownerToken);
    check("Auth A2: Staff & cross-store owner blocked from refund confirmation (403)", staffRefund.statusCode === 403 && crossRefund.statusCode === 403, `staff=${staffRefund.statusCode}, cross=${crossRefund.statusCode}`);

    const { error: rpcProbe } = await sb.rpc("create_order_atomic", {
      p_store_id: STORE_A,
      p_items: [],
      p_customer_name: "",
      p_customer_phone: "",
      p_delivery_city: "",
      p_idempotency_key: "probe-key-123",
    });

    if (rpcProbe && rpcProbe.message.includes("Could not find the function")) {
      console.log("MIGRATION_REQUIRED: 003_vexo_atomic_order_rpc.sql not applied on VEXO yet (pre-migration API auth gates passed).");
      return;
    }

    const createdOrderIds = [];
    const createdCouponIds = [];

    const { data: tempProd } = await sb
      .from("products")
      .insert({ store_id: STORE_A, title: "Limited Audit Piece", price: 100.00, cost_price: 40.00, category: "Test", stock: 1, is_active: true })
      .select().single();

    const { data: ghostProd } = await sb
      .from("products")
      .insert({ store_id: STORE_A, title: "Ghost Restore Product", price: 50.00, cost_price: 20.00, category: "Test", stock: 5, is_active: true })
      .select().single();

    const { data: cExpired } = await sb
      .from("coupons")
      .insert({ store_id: STORE_A, code: "OLD10", percent: 10, max_uses: 5, expires_at: "2020-01-01T00:00:00Z", is_active: true })
      .select().single();
    const { data: cStoreB } = await sb
      .from("coupons")
      .insert({ store_id: STORE_B, code: "TECH50", percent: 50, max_uses: 5, is_active: true })
      .select().single();
    if (cExpired) createdCouponIds.push(cExpired.id);
    if (cStoreB) createdCouponIds.push(cStoreB.id);

    try {
      // 1. RLS Check: Public anon cannot insert directly into orders
      const { error: anonInsertErr } = await anonClient.from("orders").insert([{
        store_id: STORE_A, customer_name: "Hacker", customer_phone: "091", delivery_city: "طرابلس",
        items: [], subtotal: 0, total_price: 0, payment_method: "cash",
      }]);
      check("1. RLS blocks direct public anon INSERT on orders", Boolean(anonInsertErr), `err=${anonInsertErr?.message}`);

      // 2. Normal orders in Store A and Store B
      const idemA = `idem-a-${Date.now()}`;
      const rStoreA = await callHandler(createOrderHandler, {
        store_id: STORE_A, items: [{ product_id: PROD_A1, quantity: 1 }],
        customer_name: "Store A Buyer", customer_phone: "0910000001", delivery_city: "طرابلس",
        payment_method: "cash", idempotency_key: idemA,
      });
      if (rStoreA.body?.order?.id) createdOrderIds.push(rStoreA.body.order.id);

      const rStoreB = await callHandler(createOrderHandler, {
        store_id: STORE_B, items: [{ product_id: PROD_B1, quantity: 1 }],
        customer_name: "Store B Buyer", customer_phone: "0920000002", delivery_city: "بنغازي",
        payment_method: "cash", idempotency_key: `idem-b-${Date.now()}`,
      });
      if (rStoreB.body?.order?.id) createdOrderIds.push(rStoreB.body.order.id);
      check("2. Normal orders Store A (163) & Store B (340)", Number(rStoreA.body?.verified_total) === 163 && Number(rStoreB.body?.verified_total) === 340, `A=${rStoreA.body?.verified_total}, B=${rStoreB.body?.verified_total}`);

      // 2b. Direct Supabase UPDATE by staff on orders.payment_status MUST fail (SELECT-only RLS)
      const staffClient = createClient(VEXO_URL, VEXO_ANON, {
        global: { headers: { Authorization: `Bearer ${staffToken}` } },
        auth: { autoRefreshToken: false, persistSession: false },
      });
      await staffClient.from("orders").update({ payment_status: "paid" }).eq("id", rStoreA.body.order.id);
      const { data: orderAfterStaffUpdate } = await sb.from("orders").select("payment_status").eq("id", rStoreA.body.order.id).single();
      check("2b. RLS blocks Store A staff from directly updating orders.payment_status", orderAfterStaffUpdate?.payment_status === "pending", `payment_status=${orderAfterStaffUpdate?.payment_status}`);

      // 3. Price, shipping, unconfigured city, and duplicate line rejection
      const rManip = await callHandler(createOrderHandler, {
        store_id: STORE_A, items: [{ product_id: PROD_A1, quantity: 1, price: 0.01 }],
        customer_name: "Manip", customer_phone: "0911111111", delivery_city: "بنغازي",
        shipping_cost: 0, discount_amount: 999, payment_method: "cash", idempotency_key: `idem-m-${Date.now()}`,
      });
      if (rManip.body?.order?.id) createdOrderIds.push(rManip.body.order.id);
      const rBadCity = await callHandler(createOrderHandler, {
        store_id: STORE_A, items: [{ product_id: PROD_A1, quantity: 1 }],
        customer_name: "City", customer_phone: "0911111111", delivery_city: "مدينة_غير_موجودة",
        payment_method: "cash", idempotency_key: `idem-city-${Date.now()}`,
      });
      const rDupLine = await callHandler(createOrderHandler, {
        store_id: STORE_A, items: [{ product_id: PROD_A1, quantity: 1 }, { product_id: PROD_A1, quantity: 1 }],
        customer_name: "DupLine", customer_phone: "0911111111", delivery_city: "طرابلس",
        payment_method: "cash", idempotency_key: `idem-dupl-${Date.now()}`,
      });
      check("3. Price/shipping manipulation ignored; unconfigured city & duplicate lines rejected (400)", rManip.statusCode === 200 && Number(rManip.body?.verified_total) === 173 && rBadCity.statusCode === 400 && rDupLine.statusCode === 400, `total=${rManip.body?.verified_total}, badCity=${rBadCity.statusCode}, dupLine=${rDupLine.statusCode}`);

      // 4. Idempotency: same request returns duplicate=true; DIFFERENT request with SAME key -> 409 IDEMPOTENCY_KEY_REUSED
      const rSameIdem = await callHandler(createOrderHandler, {
        store_id: STORE_A, items: [{ product_id: PROD_A1, quantity: 1 }],
        customer_name: "Store A Buyer", customer_phone: "0910000001", delivery_city: "طرابلس",
        payment_method: "cash", idempotency_key: idemA,
      });
      const rDiffIdem = await callHandler(createOrderHandler, {
        store_id: STORE_A, items: [{ product_id: PROD_A2, quantity: 2 }],
        customer_name: "Store A Buyer", customer_phone: "0910000001", delivery_city: "طرابلس",
        payment_method: "cash", idempotency_key: idemA,
      });
      check("4. Idempotency: same payload deduplicated, different payload rejected (409 IDEMPOTENCY_KEY_REUSED)", rSameIdem.statusCode === 200 && rSameIdem.body?.is_duplicate === true && rDiffIdem.statusCode === 409 && String(rDiffIdem.body?.error).includes("IDEMPOTENCY_KEY_REUSED"), `same=${rSameIdem.body?.is_duplicate}, diff=${rDiffIdem.statusCode}`);

      // 5. Expired & cross-store coupons rejected
      const rExp = await callHandler(createOrderHandler, { store_id: STORE_A, items: [{ product_id: PROD_A1, quantity: 1 }], customer_name: "Exp", customer_phone: "0913", delivery_city: "طرابلس", coupon_code: "OLD10", payment_method: "cash", idempotency_key: `exp-${Date.now()}` });
      const rCrossCpn = await callHandler(createOrderHandler, { store_id: STORE_A, items: [{ product_id: PROD_A1, quantity: 1 }], customer_name: "Cr", customer_phone: "0914", delivery_city: "طرابلس", coupon_code: "TECH50", payment_method: "cash", idempotency_key: `cc-${Date.now()}` });
      check("5. Expired & cross-store coupons rejected (409)", rExp.statusCode === 409 && rCrossCpn.statusCode === 409, `exp=${rExp.statusCode}, cross=${rCrossCpn.statusCode}`);

      // 6. Concurrent purchase of final stock unit
      const [concA, concB] = await Promise.all([
        callHandler(createOrderHandler, { store_id: STORE_A, items: [{ product_id: tempProd.id, quantity: 1 }], customer_name: "A", customer_phone: "09151", delivery_city: "طرابلس", payment_method: "cash", idempotency_key: `ca-${Date.now()}` }),
        callHandler(createOrderHandler, { store_id: STORE_A, items: [{ product_id: tempProd.id, quantity: 1 }], customer_name: "B", customer_phone: "09152", delivery_city: "طرابلس", payment_method: "cash", idempotency_key: `cb-${Date.now()}` }),
      ]);
      if (concA.body?.order?.id) createdOrderIds.push(concA.body.order.id);
      if (concB.body?.order?.id) createdOrderIds.push(concB.body.order.id);
      const { data: tpAfter } = await sb.from("products").select("stock").eq("id", tempProd.id).single();
      check("6. Concurrent final stock: 1 succeeds, 1 rejected, stock=0", [concA, concB].filter((r) => r.statusCode === 200).length === 1 && [concA, concB].filter((r) => r.statusCode === 409).length === 1 && tpAfter.stock === 0, `stock=${tpAfter.stock}`);

      // 7. Mixed-condition paid order cancellation
      const rMixed = await callHandler(createOrderHandler, {
        store_id: STORE_A,
        items: [{ product_id: PROD_A1, quantity: 1 }, { product_id: PROD_A2, quantity: 1 }],
        customer_name: "Mixed Buyer", customer_phone: "0917000001", delivery_city: "طرابلس",
        payment_method: "bank", idempotency_key: `mix-${Date.now()}`,
      });
      if (rMixed.body?.order?.id) createdOrderIds.push(rMixed.body.order.id);
      await callHandler(confirmPaymentHandler, { store_id: STORE_A, order_id: rMixed.body.order.id, payment_reference: "BNK-1" }, ownerToken);

      const { data: a1BeforeMix } = await sb.from("products").select("stock").eq("id", PROD_A1).single();
      const { data: a2BeforeMix } = await sb.from("products").select("stock").eq("id", PROD_A2).single();

      const canMixed = await callHandler(cancelOrderHandler, {
        store_id: STORE_A,
        order_id: rMixed.body.order.id,
        reason: "one_damaged_one_ok",
        item_conditions: [
          { product_id: PROD_A1, condition: "salable" },
          { product_id: PROD_A2, condition: "damaged" },
        ],
      }, ownerToken);

      const { data: a1AfterMix } = await sb.from("products").select("stock").eq("id", PROD_A1).single();
      const { data: a2AfterMix } = await sb.from("products").select("stock").eq("id", PROD_A2).single();
      const { data: movMixed } = await sb.from("inventory_movements").select("product_id, movement_type, change_qty").eq("reference_id", rMixed.body.order.id);
      const { data: finMixed } = await sb.from("financial_transactions").select("transaction_type, amount").eq("order_id", rMixed.body.order.id);
      const cogsNetMixed = (finMixed || []).filter((f) => f.transaction_type === "cogs_expense").reduce((s, r) => s + Number(r.amount), 0);
      check(
        "7. Mixed order cancel: salable restocked (+75 COGS rev), damaged not restocked (no change_qty=0, -80 COGS kept)",
        a1AfterMix.stock === a1BeforeMix.stock + 1 &&
          a2AfterMix.stock === a2BeforeMix.stock &&
          (movMixed || []).filter((m) => m.change_qty === 0).length === 0 &&
          canMixed.body?.order?.payment_status === "refund_pending" &&
          cogsNetMixed === -80,
        `a1Delta=${a1AfterMix.stock - a1BeforeMix.stock}, a2Delta=${a2AfterMix.stock - a2BeforeMix.stock}, netCogs=${cogsNetMixed}`
      );

      // 8. Manual refund confirmation + staff audit + idempotency + Ezone blocked
      const ref1 = await callHandler(confirmRefundHandler, { store_id: STORE_A, order_id: rMixed.body.order.id, refund_reference: "BNK-REF-88" }, ownerToken);
      const ref2 = await callHandler(confirmRefundHandler, { store_id: STORE_A, order_id: rMixed.body.order.id, refund_reference: "BNK-REF-88" }, ownerToken);
      const { data: finAfterRef } = await sb.from("financial_transactions").select("transaction_type, amount").eq("order_id", rMixed.body.order.id);
      const netRevMixed = (finAfterRef || []).filter((f) => f.transaction_type === "sale_revenue").reduce((s, r) => s + Number(r.amount), 0);

      const rEz = await callHandler(createOrderHandler, { store_id: STORE_A, items: [{ product_id: PROD_A1, quantity: 1 }], customer_name: "Ez", customer_phone: "0918", delivery_city: "طرابلس", payment_method: "ezone", idempotency_key: `ez-${Date.now()}` });
      if (rEz.body?.order?.id) createdOrderIds.push(rEz.body.order.id);
      const ezPayBlock = await callHandler(confirmPaymentHandler, { store_id: STORE_A, order_id: rEz.body.order.id }, ownerToken);
      const ezRefBlock = await callHandler(confirmRefundHandler, { store_id: STORE_A, order_id: rEz.body.order.id, refund_reference: "FAKE" }, ownerToken);
      check(
        "8. Refund logs staff user_id, is idempotent, balances revenue to 0, & blocks Ezone manual confirm/refund",
        ref1.body?.order?.refund_confirmed_by === ownerId &&
          Boolean(ref1.body?.order?.refund_confirmed_at) &&
          ref2.body?.already_refunded === true &&
          netRevMixed === 0 &&
          ezPayBlock.statusCode === 501 &&
          ezRefBlock.statusCode === 501,
        `confirmedBy=${ref1.body?.order?.refund_confirmed_by === ownerId}, netRev=${netRevMixed}, ezPay=${ezPayBlock.statusCode}, ezRef=${ezRefBlock.statusCode}`
      );

      // 9. Inventory restore fails cleanly on missing product
      const rGhost = await callHandler(createOrderHandler, {
        store_id: STORE_A, items: [{ product_id: ghostProd.id, quantity: 1 }],
        customer_name: "Ghost", customer_phone: "0919", delivery_city: "طرابلس",
        payment_method: "cash", idempotency_key: `gh-${Date.now()}`,
      });
      if (rGhost.body?.order?.id) createdOrderIds.push(rGhost.body.order.id);
      await sb.from("inventory_movements").delete().eq("product_id", ghostProd.id);
      await sb.from("products").delete().eq("id", ghostProd.id);
      const canGhost = await callHandler(cancelOrderHandler, {
        store_id: STORE_A, order_id: rGhost.body.order.id,
        item_conditions: [{ product_id: ghostProd.id, condition: "salable" }],
      }, ownerToken);
      const { data: ghostInv } = await sb.from("inventory_movements").select("id").eq("reference_id", rGhost.body.order.id).eq("movement_type", "return_in");
      check("9. Inventory restore fails cleanly on missing product & records no return_in", canGhost.statusCode === 404 && String(canGhost.body?.error).includes("INVENTORY_RESTORE_FAILED") && (ghostInv || []).length === 0, `status=${canGhost.statusCode}`);

      // 10. Delivered order cannot be cancelled
      await sb.from("orders").update({ status: "delivered" }).eq("id", rStoreB.body.order.id);
      const { error: delErr } = await sb.rpc("cancel_order_atomic", {
        p_store_id: STORE_B, p_order_id: rStoreB.body.order.id, p_reason: "abuse",
        p_item_conditions: [{ product_id: PROD_B1, condition: "salable" }], p_cancelled_by: ownerId,
      });
      check("10. Delivered order cancellation blocked (INVALID_STATE)", Boolean(delErr && delErr.message.includes("INVALID_STATE")), `err=${delErr?.message}`);
    } finally {
      if (createdOrderIds.length > 0) {
        await sb.from("financial_transactions").delete().in("order_id", createdOrderIds);
        await sb.from("inventory_movements").delete().in("reference_id", createdOrderIds);
        await sb.from("coupon_uses").delete().in("order_id", createdOrderIds);
        await sb.from("orders").delete().in("id", createdOrderIds);
      }
      if (createdCouponIds.length > 0) await sb.from("coupons").delete().in("id", createdCouponIds);
      if (tempProd?.id) await sb.from("products").delete().eq("id", tempProd.id);
      if (ghostProd?.id) await sb.from("products").delete().eq("id", ghostProd.id);
      await sb.from("products").update({ stock: 25 }).eq("id", PROD_A1);
      await sb.from("products").update({ stock: 18 }).eq("id", PROD_A2);
      await sb.from("products").update({ stock: 12 }).eq("id", PROD_B1);
    }
  } finally {
    await sb.from("store_members").delete().in("user_id", [ownerId, staffId]);
    await sb.auth.admin.deleteUser(ownerId);
    await sb.auth.admin.deleteUser(staffId);
    const failed = results.filter((r) => !r.pass);
    console.log(`\nSUMMARY: ${results.length - failed.length}/${results.length} passed`);
    if (failed.length > 0) process.exit(1);
  }
}

run().catch((e) => {
  console.error("FATAL:", e);
  process.exit(1);
});
