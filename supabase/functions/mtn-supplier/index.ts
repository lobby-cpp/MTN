import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const ALLOWED_ORIGIN = "https://mtn-supplier-dashboard.netlify.app";
const MTN_API_BASE = "https://api.mtn.com/v1";
const MTN_TOKEN_URL = "https://api.mtn.com/v1/oauth/access_token?grant_type=client_credentials";
const corsHeaders = {
  "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Vary": "Origin",
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

function getPublicKey(): string | null {
  const direct = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  if (direct) return direct;
  try {
    const keys = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") || "{}");
    return keys.default || null;
  } catch (_) {
    return null;
  }
}

async function authenticateAdmin(req: Request) {
  const authorization = req.headers.get("Authorization") || "";
  if (!authorization.startsWith("Bearer ")) return { error: "Sign in is required.", status: 401 };

  const url = Deno.env.get("SUPABASE_URL");
  const publicKey = getPublicKey();
  if (!url || !publicKey) return { error: "Supplier authentication is not configured.", status: 503 };

  const userClient = createClient(url, publicKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const token = authorization.slice("Bearer ".length);
  const { data: userResult, error: userError } = await userClient.auth.getUser(token);
  if (userError || !userResult.user) return { error: "Your session is invalid or has expired. Sign in again.", status: 401 };

  const { data: profile, error: profileError } = await userClient
    .from("profiles").select("role").eq("id", userResult.user.id).maybeSingle();

  if (profileError) return { error: "Could not verify supplier permissions.", status: 500 };
  if (!profile || profile.role !== "admin") {
    return { error: "This account is not authorized for supplier operations.", status: 403 };
  }
  return { user: userResult.user };
}

function safeProviderText(value: unknown, secrets: string[]): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  let text = value.trim();
  for (const secret of secrets) {
    if (secret) text = text.split(secret).join("[redacted]");
  }
  text = text
    .replace(/(access_token|refresh_token|consumer_secret|consumer_key|client_secret|client_id)\s*[:=]\s*["']?[^"'\s,;&}]+/gi, "$1=[redacted]")
    .replace(/Bearer\s+[^\s,]+/gi, "Bearer [redacted]")
    .replace(/[A-Za-z0-9_-]{40,}/g, "[redacted]");
  return text.slice(0, 320);
}

async function testMtnOAuth() {
  const consumerKey = (Deno.env.get("MTN_CONSUMER_KEY") || "").trim();
  const consumerSecret = (Deno.env.get("MTN_CONSUMER_SECRET") || "").trim();

  if (!consumerKey || !consumerSecret) {
    return jsonResponse({
      ok: false,
      code: "MTN_CREDENTIALS_NOT_CONFIGURED",
      message: "MTN_CONSUMER_KEY or MTN_CONSUMER_SECRET is missing from Supabase Function Secrets. Check the exact secret names.",
    }, 503);
  }

  const form = new URLSearchParams();
  form.set("client_id", consumerKey);
  form.set("client_secret", consumerSecret);

  let response: Response;
  try {
    response = await fetch(MTN_TOKEN_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "Accept": "application/json",
      },
      body: form.toString(),
    });
  } catch (error) {
    console.error("MTN OAuth network failure", error instanceof Error ? error.name : "UnknownError");
    return jsonResponse({
      ok: false,
      code: "MTN_OAUTH_NETWORK_ERROR",
      message: "Supabase could not reach MTN's OAuth endpoint. No transfer was attempted.",
    }, 502);
  }

  const contentType = response.headers.get("content-type") || "not supplied";
  let raw = "";
  try {
    raw = await response.text();
  } catch (_) {
    raw = "";
  }

  let payload: any = null;
  try {
    payload = raw ? JSON.parse(raw) : null;
  } catch (_) {
    payload = null;
  }

  const accessToken = payload && typeof payload.access_token === "string"
    ? payload.access_token.trim()
    : "";

  if (!response.ok || !accessToken) {
    const providerCode = payload && typeof payload === "object"
      ? (payload.error || payload.errorCode || payload.statusCode || payload.code || payload.fault?.faultstring || null)
      : null;
    const providerMessage = payload && typeof payload === "object"
      ? (payload.error_description || payload.errorMessage || payload.statusMessage || payload.message || payload.fault?.detail?.errorcode || null)
      : null;

    const safeCode = safeProviderText(providerCode, [consumerKey, consumerSecret]);
    const safeMessage = safeProviderText(providerMessage, [consumerKey, consumerSecret]);
    const safeBodyPreview = safeProviderText(raw, [consumerKey, consumerSecret]);
    console.error("MTN OAuth rejected", JSON.stringify({
      httpStatus: response.status,
      providerCode: safeCode,
      contentType,
      jsonBody: Boolean(payload && typeof payload === "object"),
      bodyPreview: safeBodyPreview,
    }));

    return jsonResponse({
      ok: false,
      code: "MTN_OAUTH_REJECTED",
      mtnHttpStatus: response.status,
      providerCode: safeCode,
      providerMessage: safeMessage,
      providerBodyPreview: safeBodyPreview,
      responseContentType: contentType,
      responseWasJson: Boolean(payload && typeof payload === "object"),
      message: safeMessage || "MTN did not issue an access token. The upstream HTTP status and response type are shown for diagnosis.",
      checks: [
        "Use the MTN Production key and Production secret from the approved Fire Cloud app.",
        "Supabase secret names must be exactly MTN_CONSUMER_KEY and MTN_CONSUMER_SECRET.",
        "Remove spaces or quotation marks copied around the key values.",
        "Confirm that the Production credentials are not Sandbox credentials.",
      ],
    }, 502);
  }

  const expiresIn = Number(payload.expires_in);
  console.log("MTN OAuth succeeded", JSON.stringify({
    httpStatus: response.status,
    tokenType: typeof payload.token_type === "string" ? payload.token_type : "not supplied",
    expiresIn: Number.isFinite(expiresIn) ? expiresIn : null,
  }));

  return jsonResponse({
    ok: true,
    oauthAuthenticated: true,
    tokenType: typeof payload.token_type === "string" ? payload.token_type : "BearerToken",
    expiresInSeconds: Number.isFinite(expiresIn) && expiresIn > 0 ? expiresIn : null,
    message: "MTN authentication succeeded. No data transfer was submitted.",
  });
}

Deno.serve(async (req: Request) => {
  try {
    if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
    if (req.method !== "GET" && req.method !== "POST") return jsonResponse({ error: "GET or POST is required." }, 405);

    const origin = req.headers.get("Origin");
    if (origin && origin !== ALLOWED_ORIGIN) return jsonResponse({ error: "This dashboard origin is not allowed." }, 403);

    const auth = await authenticateAdmin(req);
    if (auth.error) return jsonResponse({ error: auth.error }, auth.status);

    if (req.method === "GET") {
      const url = new URL(req.url);
      const action = url.searchParams.get("action") || "status";
      if (action === "oauth-test") return await testMtnOAuth();
      if (action !== "status") return jsonResponse({ error: "Unsupported action." }, 400);

      const configured = Boolean(
        (Deno.env.get("MTN_CONSUMER_KEY") || "").trim() &&
        (Deno.env.get("MTN_CONSUMER_SECRET") || "").trim()
      );
      return jsonResponse({
        ok: true,
        authorized: true,
        supplier: "Fire Cloud",
        mtnProduct: "MTN Customer Data Transfer",
        integrationStatus: configured ? "oauth-test-ready" : "credentials-needed",
        mtnCredentialsConfigured: configured,
        transfersEnabled: false,
        apiBase: MTN_API_BASE,
        message: configured
          ? "Operator verified. You can test MTN OAuth authentication; transfers remain disabled."
          : "Add MTN_CONSUMER_KEY and MTN_CONSUMER_SECRET to Supabase Function Secrets to test MTN authentication.",
      });
    }

    return jsonResponse({
      ok: false,
      code: "MTN_TRANSFER_NOT_ENABLED",
      message: "No transfer was sent. MTN's transfer values, PIN/consent process and final-status rules must be verified first.",
    }, 409);
  } catch (error) {
    console.error("mtn-supplier unhandled error", error instanceof Error ? error.name : "UnknownError");
    return jsonResponse({
      ok: false,
      code: "SUPPLIER_FUNCTION_INTERNAL_ERROR",
      message: "The supplier function encountered an internal error. No transfer was submitted.",
    }, 500);
  }
});