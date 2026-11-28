import { createClient } from "@supabase/supabase-js";

export function getSupabaseAdmin() {
  const supabaseUrl =
    process.env.SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    "https://zulbukvvmzrljqieepar.supabase.co";
  const serviceRoleKey = (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SERVICE_KEY ||
    ""
  ).trim();

  if (!serviceRoleKey) {
    throw new Error("Server misconfiguration: missing SUPABASE_SERVICE_ROLE_KEY");
  }

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

/**
 * Verifies the caller's JWT via Supabase Auth (never trust client-decoded claims)
 * and confirms platform_admins or store_members authorization for the target store.
 */
export async function verifyStoreAccess(req, storeId, allowedRoles = ["owner", "manager"]) {
  const authHeader = req.headers?.authorization || req.headers?.Authorization || "";
  const match = String(authHeader).match(/^Bearer\s+(.+)$/i);
  if (!match || !match[1]) {
    return { ok: false, status: 401, error: "مطلوب تسجيل الدخول (Missing Bearer token)" };
  }

  const token = match[1].trim();
  const supabaseAdmin = getSupabaseAdmin();

  const { data: userData, error: userError } = await supabaseAdmin.auth.getUser(token);
  if (userError || !userData?.user) {
    return { ok: false, status: 401, error: "جلسة غير صالحة أو منتهية الصلاحية" };
  }

  const user = userData.user;

  const { data: platformAdmin } = await supabaseAdmin
    .from("platform_admins")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (platformAdmin) {
    return { ok: true, user, role: "platform_admin", isPlatformAdmin: true, supabaseAdmin };
  }

  if (!storeId) {
    return { ok: false, status: 400, error: "معرّف المتجر (store_id) مطلوب" };
  }

  const { data: member } = await supabaseAdmin
    .from("store_members")
    .select("role")
    .eq("store_id", storeId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!member || !allowedRoles.includes(member.role)) {
    return { ok: false, status: 403, error: "ليس لديك صلاحية تنفيذ هذا الإجراء على هذا المتجر" };
  }

  return { ok: true, user, role: member.role, isPlatformAdmin: false, supabaseAdmin };
}
