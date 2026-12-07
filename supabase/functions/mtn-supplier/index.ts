import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const ORIGIN = "https://mtn-supplier-dashboard.netlify.app";
const BASE = "https://api.mtn.com/v1";
const TOKEN_URL = BASE + "/oauth/access_token?grant_type=client_credentials";
const cors = {
  "Access-Control-Allow-Origin": ORIGIN,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Vary": "Origin",
};

function reply(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

function publicKey(): string | null {
  const direct = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  if (direct) return direct;
  try { return JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") || "{}").default || null; }
  catch (_) { return null; }
}

async function authorize(req: Request) {
  const authorization = req.headers.get("Authorization") || "";
  if (!authorization.startsWith("Bearer ")) return { error: "Sign in is required.", status: 401 };
  const url = Deno.env.get("SUPABASE_URL");
  const key = publicKey();
  if (!url || !key) return { error: "Supplier authentication is not configured.", status: 503 };
  const client = createClient(url, key, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const token = authorization.slice(7);
  const { data, error } = await client.auth.getUser(token);
  if (error || !data.user) return { error: "Your session is invalid or expired. Sign in again.", status: 401 };
  const { data: profile, error: profileError } = await client
    .from("profiles").select("role").eq("id", data.user.id).maybeSingle();
  if (profileError) return { error: "Could not verify supplier permissions.", status: 500 };
  if (!profile || profile.role !== "admin") return { error: "Administrator access is required.", status: 403 };
  return { user: data.user };
}

function safeText(value: unknown, secrets: string[]): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  let text = value.trim();
  for (const secret of secrets) if (secret) text = text.split(secret).join("[redacted]");
  return text
    .replace(/(access_token|refresh_token|consumer_secret|consumer_key|client_secret|client_id)\s*[:=]\s*["']?[^"'\s,;&}]+/gi, "$1=[redacted]")
    .replace(/Bearer\s+[^\s,]+/gi, "Bearer [redacted]")
    .replace(/[A-Za-z0-9_-]{40,}/g, "[redacted]")
    .slice(0, 500);
}

function credentials() {
  return {
    key: (Deno.env.get("MTN_CONSUMER_KEY") || "").trim(),
    secret: (Deno.env.get("MTN_CONSUMER_SECRET") || "").trim(),
  };
}

async function getToken() {
  const c = credentials();
  if (!c.key || !c.secret) {
    return { ok: false as const, status: 503, data: {
      ok: false, code: "MTN_CREDENTIALS_NOT_CONFIGURED",
      message: "MTN_CONSUMER_KEY or MTN_CONSUMER_SECRET is missing from Supabase Function Secrets.",
    } };
  }
  const form = new URLSearchParams();
  form.set("client_id", c.key);
  form.set("client_secret", c.secret);
  let response: Response;
  try {
    response = await fetch(TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", "Accept": "application/json" },
      body: form.toString(),
    });
  } catch (error) {
    console.error("MTN OAuth network failure", error instanceof Error ? error.name : "UnknownError");
    return { ok: false as const, status: 502, data: {
      ok: false, code: "MTN_OAUTH_NETWORK_ERROR",
      message: "Supabase could not reach MTN OAuth. No transfer was submitted.",
    } };
  }
  const raw = await response.text().catch(() => "");
  let payload: any = null;
  try { payload = raw ? JSON.parse(raw) : null; } catch (_) {}
  const accessToken = typeof payload?.access_token === "string" ? payload.access_token.trim() : "";
  if (!response.ok || !accessToken) {
    const secrets = [c.key, c.secret];
    const providerCode = safeText(String(payload?.error || payload?.errorCode || payload?.statusCode || ""), secrets);
    const providerMessage = safeText(String(payload?.error_description || payload?.errorMessage || payload?.statusMessage || payload?.message || ""), secrets);
    const preview = safeText(raw, secrets);
    console.error("MTN OAuth rejected", JSON.stringify({ httpStatus: response.status, providerCode }));
    return { ok: false as const, status: 502, data: {
      ok: false, code: "MTN_OAUTH_REJECTED", mtnHttpStatus: response.status,
      providerCode, providerMessage, providerBodyPreview: preview,
      message: providerMessage || "MTN did not issue an OAuth access token.",
    } };
  }
  return { ok: true as const, accessToken, expiresIn: Number(payload.expires_in) || null };
}

function parse(raw: string): any {
  try { return raw ? JSON.parse(raw) : null; } catch (_) { return null; }
}

async function oauthTest() {
  const auth = await getToken();
  if (!auth.ok) return reply(auth.data, auth.status);
  return reply({
    ok: true, oauthAuthenticated: true, tokenType: "BearerToken",
    expiresInSeconds: auth.expiresIn,
    message: "MTN OAuth succeeded. No transfer was submitted.",
  });
}

async function transfer(input: any) {
  const sender = typeof input.senderMsisdn === "string" ? input.senderMsisdn.trim() : "";
  const receiver = typeof input.receiverMsisdn === "string" ? input.receiverMsisdn.trim() : "";
  const type = typeof input.type === "string" ? input.type.trim() : "";
  const target = typeof input.targetSystem === "string" ? input.targetSystem.trim() : "";
  const amount = typeof input.transferAmount === "string" ? input.transferAmount.trim() : "";
  if (!sender || !receiver || !type || !target || !amount) {
    return reply({ ok: false, code: "TRANSFER_FIELDS_REQUIRED", transferSubmitted: false,
      message: "senderMsisdn, receiverMsisdn, type, targetSystem and transferAmount are required by this dashboard." }, 400);
  }
  if ([sender, receiver, type, target, amount].some((v) => v.length > 128)) {
    return reply({ ok: false, code: "TRANSFER_FIELD_TOO_LONG", transferSubmitted: false }, 400);
  }
  const transactionId = typeof input.transactionId === "string" && input.transactionId.trim()
    ? input.transactionId.trim() : crypto.randomUUID();
  if (transactionId.length > 128) return reply({ ok: false, code: "INVALID_TRANSACTION_ID", transferSubmitted: false }, 400);

  const auth = await getToken();
  if (!auth.ok) return reply({ ...auth.data, transferSubmitted: false, transactionId }, auth.status);

  const body: Record<string, unknown> = { receiverMsisdn: receiver, type, targetSystem: target, transferAmount: amount };
  if (typeof input.productCode === "string" && input.productCode.trim()) body.productCode = input.productCode.trim();
  if (input.productId !== undefined && input.productId !== null && input.productId !== "") {
    const id = Number(input.productId);
    if (!Number.isInteger(id)) return reply({ ok: false, code: "INVALID_PRODUCT_ID", transferSubmitted: false }, 400);
    body.productId = id;
  }
  if (typeof input.agentId === "string" && input.agentId.trim()) body.agentId = input.agentId.trim();
  if (typeof input.paysrc === "string" && input.paysrc.trim()) body.paysrc = input.paysrc.trim();
  if (Number.isInteger(input.srcAccountType)) body.srcAccountType = input.srcAccountType;
  if (Number.isInteger(input.dstAccountType)) body.dstAccountType = input.dstAccountType;
  if (typeof input.callbackUrl === "string" && input.callbackUrl.trim()) body.callbackUrl = input.callbackUrl.trim();

  const headers = new Headers({
    "Authorization": "Bearer " + auth.accessToken,
    "Content-Type": "application/json",
    "Accept": "application/json",
    "transactionId": transactionId,
  });
  if (typeof input.countryCode === "string" && input.countryCode.trim()) headers.set("x-country-code", input.countryCode.trim());
  if (typeof input.originChannelId === "string" && input.originChannelId.trim()) headers.set("x-origin-channelid", input.originChannelId.trim());

  let response: Response;
  try {
    response = await fetch(BASE + "/customers/" + encodeURIComponent(sender), {
      method: "POST", headers, body: JSON.stringify(body),
    });
  } catch (error) {
    console.error("MTN transfer network failure", error instanceof Error ? error.name : "UnknownError");
    return reply({
      ok: false, code: "MTN_TRANSFER_NETWORK_ERROR", transferSubmitted: "unknown",
      transactionId, message: "Connection failed during submission. Check MTN transaction status before trying again.",
    }, 502);
  }

  const raw = await response.text().catch(() => "");
  const payload = parse(raw);
  const c = credentials();
  const secrets = [c.key, c.secret, auth.accessToken];
  const state = typeof payload?.data?.transactionState === "string" ? payload.data.transactionState : null;
  const providerMessage = safeText(String(payload?.statusMessage || payload?.message || ""), secrets);

  if (!response.ok) {
    const uncertain = response.status >= 500;
    return reply({
      ok: false, code: "MTN_TRANSFER_REJECTED", transferSubmitted: uncertain ? "unknown" : false,
      httpStatus: response.status, transactionId, sequenceNo: payload?.sequenceNo ?? null,
      providerCode: safeText(String(payload?.statusCode || payload?.code || ""), secrets),
      providerMessage, providerBodyPreview: safeText(raw, secrets),
      message: uncertain
        ? "MTN returned a server error. The outcome may be uncertain; check transaction status before trying again."
        : (providerMessage || "MTN rejected the transfer request."),
    }, 502);
  }

  console.log("MTN transfer response received", JSON.stringify({ httpStatus: response.status, transactionId, hasState: Boolean(state) }));
  return reply({
    ok: true, transferSubmitted: true, finalStatusConfirmed: false,
    httpStatus: response.status, transactionId, sequenceNo: payload?.sequenceNo ?? null,
    localTransactionId: payload?.data?.localTransactionId ?? null, transactionState: state,
    receiverMsisdn: payload?.data?.receiverMsisdn ?? receiver, providerMessage,
    providerBodyPreview: safeText(raw, secrets),
    message: "MTN returned a successful HTTP response. This is not proof of final completion; check transaction status.",
  });
}

async function transactionStatus(input: any) {
  const transactionId = typeof input.transactionId === "string" ? input.transactionId.trim() : "";
  const target = typeof input.targetSystem === "string" ? input.targetSystem.trim() : "";
  if (!transactionId || !target) {
    return reply({ ok: false, code: "STATUS_FIELDS_REQUIRED", message: "transactionId and targetSystem are required." }, 400);
  }
  const auth = await getToken();
  if (!auth.ok) return reply(auth.data, auth.status);
  const url = new URL(BASE + "/customers/transactionStatus");
  url.searchParams.set("transactionId", transactionId);
  const headers = new Headers({
    "Authorization": "Bearer " + auth.accessToken,
    "Accept": "application/json",
    "Content-Type": "application/json",
    "targetSystem": target,
  });
  if (typeof input.countryCode === "string" && input.countryCode.trim()) headers.set("x-country-code", input.countryCode.trim());
  let response: Response;
  try {
    response = await fetch(url.toString(), { method: "GET", headers });
  } catch (error) {
    console.error("MTN status network failure", error instanceof Error ? error.name : "UnknownError");
    return reply({ ok: false, code: "MTN_STATUS_NETWORK_ERROR", transactionId,
      message: "Could not reach MTN transaction status. Retry the status lookup, not the transfer." }, 502);
  }
  const raw = await response.text().catch(() => "");
  const payload = parse(raw);
  const c = credentials();
  const secrets = [c.key, c.secret, auth.accessToken];
  if (!response.ok) {
    return reply({
      ok: false, code: "MTN_STATUS_LOOKUP_FAILED", httpStatus: response.status, transactionId,
      providerMessage: safeText(String(payload?.statusMessage || payload?.message || ""), secrets),
      providerBodyPreview: safeText(raw, secrets),
      message: "MTN did not return a successful transaction-status response.",
    }, 502);
  }
  const state = typeof payload?.data?.transactionState === "string" ? payload.data.transactionState : null;
  return reply({
    ok: true, transactionId, sequenceNo: payload?.sequenceNo ?? null, transactionState: state,
    localTransactionId: payload?.data?.localTransactionId ?? null,
    receiverMsisdn: payload?.data?.receiverMsisdn ?? null,
    providerMessage: safeText(String(payload?.statusMessage || payload?.message || ""), secrets),
    providerBodyPreview: safeText(raw, secrets),
    finalStatusConfirmed: false,
    message: state
      ? "MTN returned this transaction state. Confirm its final-state meaning with MTN before treating it as completed."
      : "MTN returned a status response without transactionState.",
  });
}

Deno.serve(async (req: Request) => {
  try {
    if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
    if (req.method !== "GET" && req.method !== "POST") return reply({ error: "GET or POST is required." }, 405);
    const origin = req.headers.get("Origin");
    if (origin && origin !== ORIGIN) return reply({ error: "This dashboard origin is not allowed." }, 403);
    const auth = await authorize(req);
    if (auth.error) return reply({ error: auth.error }, auth.status);

    if (req.method === "GET") {
      const action = new URL(req.url).searchParams.get("action") || "status";
      if (action === "oauth-test") return await oauthTest();
      if (action !== "status") return reply({ error: "Unsupported action." }, 400);
      const c = credentials();
      const configured = Boolean(c.key && c.secret);
      return reply({
        ok: true, authorized: true, supplier: "Fire Cloud", mtnProduct: "MTN Customer Data Transfer",
        integrationStatus: configured ? "oauth-test-ready" : "credentials-needed",
        mtnCredentialsConfigured: configured, transfersEnabled: true, apiBase: BASE,
        message: configured
          ? "Administrator verified. Live transfer submission is enabled; MTN must issue an OAuth token before the request can be sent."
          : "Add MTN_CONSUMER_KEY and MTN_CONSUMER_SECRET to Supabase Function Secrets before MTN requests can be authenticated.",
      });
    }

    let input: any;
    try { input = await req.json(); } catch (_) { return reply({ ok: false, error: "Valid JSON is required." }, 400); }
    if (!input || typeof input !== "object" || Array.isArray(input)) return reply({ ok: false, error: "A JSON object is required." }, 400);
    if (input.action === "transfer") return await transfer(input);
    if (input.action === "transaction-status") return await transactionStatus(input);
    return reply({ error: "Unsupported POST action." }, 400);
  } catch (error) {
    console.error("mtn-supplier unhandled error", error instanceof Error ? error.name : "UnknownError");
    return reply({
      ok: false, code: "SUPPLIER_FUNCTION_INTERNAL_ERROR",
      message: "Supplier function internal error. Check transaction status before attempting any repeat transfer.",
    }, 500);
  }
});
