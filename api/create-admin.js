import { verifyStoreAccess } from "./_auth.js";

function generateTempPassword(length = 12) {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#";
  let pass = "";
  for (let i = 0; i < length; i++) {
    pass += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return pass;
}

const ROLE_MAP = {
  owner: "owner",
  admin: "manager",
  manager: "manager",
  moderator: "staff",
  staff: "staff",
};

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");

  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {});
    const { email, role, store_id } = body;
    const cleanEmail = (email || "").trim().toLowerCase();

    if (!cleanEmail) {
      return res.status(400).json({ error: "البريد الإلكتروني مطلوب" });
    }
    if (!store_id) {
      return res.status(400).json({ error: "معرّف المتجر (store_id) مطلوب" });
    }

    // 1. Verify caller JWT and store ownership (only store owner or platform_admin)
    const auth = await verifyStoreAccess(req, store_id, ["owner"]);
    if (!auth.ok) {
      return res.status(auth.status).json({ error: auth.error });
    }

    const { supabaseAdmin, isPlatformAdmin } = auth;

    // 2. Prevent privilege escalation
    const requestedRole = ROLE_MAP[String(role || "staff").toLowerCase()] || "staff";
    if (requestedRole === "owner" && !isPlatformAdmin) {
      return res.status(403).json({ error: "غير مسموح بترقية مستخدم إلى مالك (owner) إلا بواسطة مسؤول المنصة" });
    }

    const tempPassword = generateTempPassword(12);
    let userId = null;

    // 3. Create or locate user in Supabase Auth
    const { data: authUser, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email: cleanEmail,
      password: tempPassword,
      email_confirm: true,
    });

    if (authUser?.user?.id) {
      userId = authUser.user.id;
    } else if (authError && authError.message.toLowerCase().includes("already")) {
      const { data: usersData } = await supabaseAdmin.auth.admin.listUsers();
      const existing = (usersData?.users || []).find((u) => u.email?.toLowerCase() === cleanEmail);
      if (existing) {
        userId = existing.id;
        await supabaseAdmin.auth.admin.updateUserById(userId, {
          password: tempPassword,
          email_confirm: true,
        });
      }
    } else if (authError) {
      return res.status(400).json({ error: authError.message });
    }

    if (!userId) {
      return res.status(500).json({ error: "تعذر تحديد معرّف المستخدم" });
    }

    // 4. Bind user to the target store in store_members (VEXO schema)
    const { error: memberError } = await supabaseAdmin
      .from("store_members")
      .upsert(
        {
          store_id,
          user_id: userId,
          role: requestedRole,
        },
        { onConflict: "store_id,user_id" }
      );

    if (memberError) {
      return res.status(400).json({ error: memberError.message });
    }

    return res.status(200).json({
      success: true,
      email: cleanEmail,
      role: requestedRole,
      store_id,
      tempPassword,
      userId,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || "خطأ داخلي في الخادم" });
  }
}
