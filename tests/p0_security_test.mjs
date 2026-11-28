import createAdminHandler from "../api/create-admin.js";
import createCouponHandler from "../api/create-coupon.js";
import ezonePayHandler from "../api/ezone-pay.js";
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

function makeRes() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(k, v) { this.headers[k] = v; },
    status(code) { this.statusCode = code; return this; },
    json(data) { this.body = data; return this; },
    end() { return this; },
  };
}

async function run() {
  const results = [];
  const check = (name, pass, detail) => {
    results.push({ name, pass, detail });
    console.log(`${pass ? "PASS" : "FAIL"} | ${name} | ${detail}`);
  };

  {
    const res = makeRes();
    await createAdminHandler({ method: "POST", headers: {}, body: { email: "hacker@test.com", role: "owner", store_id: STORE_A } }, res);
    check("Unauthenticated create-admin rejected", res.statusCode === 401, `status=${res.statusCode}`);
  }

  {
    const res = makeRes();
    await createCouponHandler({ method: "POST", headers: {}, body: { store_id: STORE_A, code: "HACK99", percent: 99 } }, res);
    check("Unauthenticated create-coupon POST rejected", res.statusCode === 401, `status=${res.statusCode}`);
  }

  {
    const res = makeRes();
    await createCouponHandler({ method: "GET", headers: {}, query: { store_id: STORE_A } }, res);
    check("Unauthenticated create-coupon GET rejected", res.statusCode === 401, `status=${res.statusCode}`);
  }

  {
    const fakeJwt = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJmNTY3Y2FkOC1jYWNhLTRmMTAtOWNmMS02ZWE1MDViZmJkYzgiLCJyb2xlIjoiYXV0aGVudGljYXRlZCJ9.invalid_sig";
    const res = makeRes();
    await createCouponHandler({ method: "POST", headers: { authorization: `Bearer ${fakeJwt}` }, body: { store_id: STORE_A, code: "FAKEJWT", percent: 50 } }, res);
    check("Forged JWT rejected by Supabase Auth", res.statusCode === 401, `status=${res.statusCode}`);
  }

  const adminClient = createClient(VEXO_URL, VEXO_SERVICE, { auth: { autoRefreshToken: false, persistSession: false } });
  const testEmail = `audit_tester_${Date.now()}@vexo.local`;
  const testPass = "AuditTest2026!";
  const { data: createdUser, error: userErr } = await adminClient.auth.admin.createUser({
    email: testEmail,
    password: testPass,
    email_confirm: true,
  });
  if (userErr || !createdUser?.user) {
    throw new Error("Failed to create temp test user: " + userErr?.message);
  }
  const testUserId = createdUser.user.id;

  try {
    const anonClient = createClient(VEXO_URL, VEXO_ANON, { auth: { autoRefreshToken: false, persistSession: false } });
    const { data: signInData } = await anonClient.auth.signInWithPassword({ email: testEmail, password: testPass });
    const userToken = signInData.session.access_token;

    {
      const res = makeRes();
      await createAdminHandler({ method: "POST", headers: { authorization: `Bearer ${userToken}` }, body: { email: "x@y.com", role: "staff", store_id: STORE_A } }, res);
      check("Authenticated non-member create-admin rejected", res.statusCode === 403, `status=${res.statusCode}`);
    }

    {
      const res = makeRes();
      await createCouponHandler({ method: "POST", headers: { authorization: `Bearer ${userToken}` }, body: { store_id: STORE_A, code: "NOAUTH", percent: 20 } }, res);
      check("Authenticated non-member create-coupon rejected", res.statusCode === 403, `status=${res.statusCode}`);
    }

    await adminClient.from("store_members").insert({ store_id: STORE_A, user_id: testUserId, role: "owner" });

    {
      const res = makeRes();
      await createCouponHandler({ method: "POST", headers: { authorization: `Bearer ${userToken}` }, body: { store_id: STORE_B, code: "CROSSSTORE", percent: 30 } }, res);
      check("Store A owner cannot create coupon for Store B", res.statusCode === 403, `status=${res.statusCode}`);
    }

    {
      const res = makeRes();
      await createAdminHandler({ method: "POST", headers: { authorization: `Bearer ${userToken}` }, body: { email: "esc@vexo.local", role: "owner", store_id: STORE_A } }, res);
      check("Store A owner cannot escalate new user to owner", res.statusCode === 403, `status=${res.statusCode}`);
    }

    {
      const code = `AUDIT-${Date.now().toString().slice(-5)}`;
      const res = makeRes();
      await createCouponHandler({ method: "POST", headers: { authorization: `Bearer ${userToken}` }, body: { store_id: STORE_A, code, percent: 15 } }, res);
      const createdCouponId = res.body?.coupon?.id;
      check("Store A owner can create coupon on Store A", res.statusCode === 200 && Boolean(createdCouponId), `status=${res.statusCode}`);
      if (createdCouponId) {
        await adminClient.from("coupons").delete().eq("id", createdCouponId);
      }
    }

    {
      const storeAClient = createClient(VEXO_URL, VEXO_ANON, {
        global: { headers: { Authorization: `Bearer ${userToken}` } },
        auth: { autoRefreshToken: false, persistSession: false },
      });
      const { data: finB } = await storeAClient.from("financial_transactions").select("*").eq("store_id", STORE_B);
      const { data: ordB } = await storeAClient.from("orders").select("*").eq("store_id", STORE_B);
      check("RLS blocks Store A owner from Store B financials", (finB || []).length === 0, `rows=${(finB || []).length}`);
      check("RLS blocks Store A owner from Store B orders", (ordB || []).length === 0, `rows=${(ordB || []).length}`);
    }
  } finally {
    await adminClient.from("store_members").delete().eq("user_id", testUserId);
    await adminClient.auth.admin.deleteUser(testUserId);
  }

  {
    process.env.EZONE_PAY_API_KEY = "dummy_key";
    process.env.EZONE_PAY_BASE_URL = "http://169.254.169.254/latest/meta-data";
    const res = makeRes();
    await ezonePayHandler({ method: "POST", body: { payload: { amount: 10 }, apiKey: "injected", apiBaseUrl: "http://evil.local" } }, res);
    check("ezone-pay blocks untrusted SSRF host", res.statusCode === 500 && String(res.body?.error || "").includes("SSRF"), `status=${res.statusCode}, err=${res.body?.error}`);
    delete process.env.EZONE_PAY_API_KEY;
    delete process.env.EZONE_PAY_BASE_URL;
  }

  const failed = results.filter((r) => !r.pass);
  console.log(`\nSUMMARY: ${results.length - failed.length}/${results.length} passed`);
  if (failed.length > 0) process.exit(1);
}

run().catch((e) => {
  console.error("FATAL:", e);
  process.exit(1);
});
