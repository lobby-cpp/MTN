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

async function testMtnOAuth() {
  const consumerKey = Deno.env.get("MTN_CONSUMER_KEY");
  const consumerSecret = Deno.env.get("MTN_CONSUMER_SECRET");
  if (!consumerKey || !consumerSecret) {
    return jsonResponse({
      ok: false,
      code: "MTN_CREDENTIALS_NOT_CONFIGURED",
      message: "MTN Consumer Key and Consumer Secret have not been added to Supabase Function Secrets yet.",
    }, 503);
  }

  const form = new URLSearchParams();
  form.set("client_id", consumerKey);
  form.set("client_secret", consumerSecret);

  let response: Response;
  try {
    response = await fetch(MTN_TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: form.toString(),
    });
  } catch (_) {
    return jsonResponse({
      ok: false,
      code: "MTN_OAUTH_UNREACHABLE",
      message: "Supabase could not reach the MTN OAuth service. No transfer was attempted.",
    }, 502);
  }

  let payload: any = null;
  try { payload = await response.json(); } catch (_) { payload = null; }
  const accessToken = payload && typeof payload.access_token === "string" ? payload.access_token : "";

  if (!response.ok || !accessToken) {
    return jsonResponse({
      ok: false,
      code: "MTN_OAUTH_REJECTED",
      httpStatus: response.status,
      message: "MTN did not issue an access token. Check the credentials, app approval and MTN OAuth settings in the developer portal.",
    }, 502);
  }

  const expiresIn = Number(payload.expires_in);
  return jsonResponse({
    ok: true,
    oauthAuthenticated: true,
    tokenType: typeof payload.token_type === "string" ? payload.token_type : "Bearer",
    expiresInSeconds: Number.isFinite(expiresIn) && expiresIn > 0 ? expiresIn : null,
    message: "MTN authentication succeeded. No data transfer was submitted.",
  });
}

Deno.serve(async (req: Request) => {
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

    const configured = Boolean(Deno.env.get("MTN_CONSUMER_KEY") && Deno.env.get("MTN_CONSUMER_SECRET"));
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
        : "Operator verified. Add MTN Consumer Key and Consumer Secret to Supabase Function Secrets to test MTN authentication.",
    });
  }

  return jsonResponse({
    ok: false,
    code: "MTN_TRANSFER_NOT_ENABLED",
    message: "No transfer was sent. The MTN transfer contract and consent requirements still need confirmation.",
  }, 409);
});