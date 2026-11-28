const ALLOWED_EZONE_HOSTS = new Set([
  "test.ezonepay.ly",
  "api.ezonepay.ly",
  "ezonepay.ly",
]);

function resolveTrustedEzoneBaseUrl() {
  const rawBaseUrl = (process.env.EZONE_PAY_BASE_URL || "https://test.ezonepay.ly")
    .trim()
    .replace(/\/+$/, "");

  let parsed;
  try {
    parsed = new URL(rawBaseUrl);
  } catch {
    throw new Error("Invalid EZONE_PAY_BASE_URL configuration");
  }

  if (parsed.protocol !== "https:" || !ALLOWED_EZONE_HOSTS.has(parsed.hostname.toLowerCase())) {
    throw new Error("Untrusted payment gateway host blocked by SSRF protection");
  }

  return parsed.origin;
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Accept");

  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") return res.status(405).json({ message: "Method not allowed" });

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {});
    const { payload } = body;

    // Never accept apiKey or apiBaseUrl from client request body
    const apiKey = (process.env.EZONE_PAY_API_KEY || "").trim();
    if (!apiKey) {
      return res.status(500).json({ success: false, error: "مفتاح API لبوابة الدفع غير مضبوط على الخادم" });
    }

    const baseUrl = resolveTrustedEzoneBaseUrl();

    if (!payload || typeof payload !== "object") {
      return res.status(400).json({ success: false, error: "Missing or invalid payload" });
    }

    const resp = await fetch(`${baseUrl}/payment-link/new`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Accept": "application/json",
        "X-API-Key": apiKey,
        "User-Agent": "NovaShop/1.0",
      },
      body: JSON.stringify(payload),
    });

    const responseText = await resp.text();
    let data;
    try {
      data = JSON.parse(responseText);
    } catch {
      data = { raw: responseText };
    }

    if (resp.ok && (data.Link || data.link)) {
      return res.status(200).json({
        success: true,
        data: { Link: data.Link || data.link, Id: data.Id || data.id },
      });
    }

    const errMsg =
      data.message ||
      data.error ||
      (typeof data === "string" ? data : "تعذر إنشاء رابط الدفع من بوابة إيزون باي");
    return res.status(resp.status || 400).json({ success: false, error: errMsg, details: data });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
}
