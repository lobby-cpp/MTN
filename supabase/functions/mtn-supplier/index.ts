import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const allowedOrigin = "https://mtn-supplier-dashboard.netlify.app";
const corsHeaders = {
  "Access-Control-Allow-Origin": allowedOrigin,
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

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "GET" && req.method !== "POST") return jsonResponse({ error: "GET or POST is required." }, 405);

  const origin = req.headers.get("Origin");
  if (origin && origin !== allowedOrigin) return jsonResponse({ error: "This dashboard origin is not allowed." }, 403);

  const authHeader = req.headers.get("Authorization") || "";
  if (!authHeader.startsWith("Bearer ")) return jsonResponse({ error: "Sign in is required." }, 401);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const publicKey = getPublicKey();
  if (!supabaseUrl || !publicKey) return jsonResponse({ error: "Supplier authentication is not configured." }, 503);

  const userClient = createClient(supabaseUrl, publicKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const token = authHeader.slice("Bearer ".length);
  const { data: userResult, error: userError } = await userClient.auth.getUser(token);
  if (userError || !userResult.user) return jsonResponse({ error: "Your session is invalid or has expired. Sign in again." }, 401);

  const { data: profile, error: profileError } = await userClient
    .from("profiles").select("role").eq("id", userResult.user.id).maybeSingle();

  if (profileError) return jsonResponse({ error: "Could not verify supplier permissions." }, 500);
  if (!profile || profile.role !== "admin") return jsonResponse({ error: "This account is not authorized for supplier operations." }, 403);

  if (req.method === "GET") {
    return jsonResponse({
      ok: true,
      authorized: true,
      supplier: "Fire Cloud",
      mtnProduct: "MTN Customer Data Transfer",
      integrationStatus: "pending",
      transfersEnabled: false,
      message: "Operator access verified. Transfers remain disabled until the official MTN API contract and consent requirements are reviewed.",
    });
  }

  return jsonResponse({
    ok: false,
    code: "MTN_TRANSFER_NOT_ENABLED",
    message: "Transfers are disabled until the official MTN request schema, consent flow, and final-status process are verified.",
  }, 409);
});