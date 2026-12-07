import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// This publishable key is intended for browser use. Never put MTN credentials
// or a Supabase service-role/secret key in this file.
const SUPABASE_URL = "https://xcldgitlntqrczbmqzjp.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_UtB_kI7AubYxqMAsa3RPsA_y0XmlzJa";
const SUPPLIER_FUNCTION_URL = SUPABASE_URL + "/functions/v1/mtn-supplier";

const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
});

document.addEventListener("DOMContentLoaded", async function () {
  const loginForm = document.getElementById("login-form");
  const loginButton = document.getElementById("login-button");
  const signOutButton = document.getElementById("sign-out-button");
  const emailInput = document.getElementById("operator-email");
  const passwordInput = document.getElementById("operator-password");
  const authTitle = document.getElementById("auth-status-title");
  const authText = document.getElementById("auth-status-text");
  const authFeedback = document.getElementById("auth-feedback");
  const dashboardStatus = document.getElementById("dashboard-status-text");
  const testMtnButton = document.getElementById("test-mtn-button");
  const mtnStatus = document.getElementById("mtn-connection-status");
  const mtnFeedback = document.getElementById("mtn-connection-feedback");
  if (!loginForm) return;

  function setSignedOut(message) {
    setTransferEntryEnabled(false);
    authTitle.textContent = "Not signed in";
    authText.textContent = "Sign in with the Supabase administrator account. Student accounts cannot use this dashboard.";
    authFeedback.textContent = message || "";
    loginForm.hidden = false;
    signOutButton.hidden = true;
    testMtnButton.disabled = true;
    dashboardStatus.textContent = "Sign-in required";
    mtnStatus.textContent = "Not tested";
    mtnFeedback.textContent = "Sign in as the administrator to check the backend connection.";
  }

  async function verifySupplierAccess() {
    setTransferEntryEnabled(false);
    authTitle.textContent = "Checking administrator access…";
    authText.textContent = "Verifying your account with the secured Supabase function.";
    authFeedback.textContent = "";
    dashboardStatus.textContent = "Checking access";
    testMtnButton.disabled = true;

    const result = await supabase.functions.invoke("mtn-supplier", { method: "GET" });
    if (result.error) {
      authTitle.textContent = "Access not verified";
      authText.textContent = "The supplier backend could not confirm administrator access.";
      authFeedback.textContent = result.error.message || "Please sign in again or contact the project administrator.";
      dashboardStatus.textContent = "Access check failed";
      loginForm.hidden = false;
      signOutButton.hidden = false;
      return;
    }

    if (!result.data || result.data.authorized !== true) {
      authTitle.textContent = "Not authorized";
      authText.textContent = "This account does not have the administrator role required for supplier operations.";
      authFeedback.textContent = "Use the existing administrator account.";
      dashboardStatus.textContent = "Not authorized";
      loginForm.hidden = false;
      signOutButton.hidden = false;
      return;
    }

    authTitle.textContent = "Administrator verified";
    authText.textContent = "Your operator account is authorized. MTN transfers are still disabled.";
    authFeedback.textContent = result.data.message || "Backend authentication succeeded.";
    dashboardStatus.textContent = "Operator verified · transfers off";
    loginForm.hidden = true;
    signOutButton.hidden = false;
    testMtnButton.disabled = false;
    setTransferEntryEnabled(true);

    if (result.data.mtnCredentialsConfigured) {
      mtnStatus.textContent = "Credentials configured";
      mtnFeedback.textContent = "MTN credentials are present in Supabase. Run the authentication test when ready.";
    } else {
      mtnStatus.textContent = "Credentials needed";
      mtnFeedback.textContent = "Add MTN_CONSUMER_KEY and MTN_CONSUMER_SECRET to Supabase Function Secrets. Do not enter them on this page.";
    }
  }

  const transferForm = document.getElementById("transfer-form");
  const requestPreview = document.getElementById("request-preview");
  function setTransferEntryEnabled(enabled) {
    if (!transferForm) return;
    transferForm.querySelectorAll("input, button[type='submit']").forEach(function (control) {
      control.disabled = !enabled;
    });
  }
  if (transferForm && requestPreview) {
    transferForm.addEventListener("submit", function (event) {
      event.preventDefault();
      if (!transferForm.reportValidity()) return;

      const form = new FormData(transferForm);
      const sender = String(form.get("senderMsisdn") || "").trim();
      const body = {
        receiverMsisdn: String(form.get("receiverMsisdn") || "").trim(),
        targetSystem: String(form.get("targetSystem") || "").trim(),
        type: String(form.get("type") || "").trim(),
        transferAmount: String(form.get("transferAmount") || "").trim()
      };

      const productCode = String(form.get("productCode") || "").trim();
      const productIdText = String(form.get("productId") || "").trim();
      if (productCode) body.productCode = productCode;
      if (productIdText) {
        const productId = Number(productIdText);
        if (!Number.isInteger(productId)) {
          document.getElementById("product-id").setCustomValidity("Product ID must be a whole number.");
          document.getElementById("product-id").reportValidity();
          document.getElementById("product-id").setCustomValidity("");
          return;
        }
        body.productId = productId;
      }

      const headers = ["Content-Type: application/json", "Authorization: Bearer [only supplied by the secured backend after OAuth succeeds]"];
      const countryCode = String(form.get("countryCode") || "").trim();
      const originChannelId = String(form.get("originChannelId") || "").trim();
      const transactionId = String(form.get("transactionId") || "").trim();
      if (countryCode) headers.push("x-country-code: " + countryCode);
      if (originChannelId) headers.push("x-origin-channelid: " + originChannelId);
      if (transactionId) headers.push("transactionId: " + transactionId);

      const preview = {
        method: "POST",
        url: "https://api.mtn.com/v1/customers/" + encodeURIComponent(sender),
        headers,
        body
      };
      requestPreview.textContent = JSON.stringify(preview, null, 2) +
        "\n\nPREVIEW ONLY — this request has not been sent. Live sending is disabled.";
      requestPreview.hidden = false;
    });
  }

  testMtnButton.addEventListener("click", async function () {
    testMtnButton.disabled = true;
    testMtnButton.textContent = "Testing MTN…";
    mtnStatus.textContent = "Testing";
    mtnFeedback.textContent = "Requesting an OAuth token securely from Supabase…";

    try {
      const { data } = await supabase.auth.getSession();
      if (!data.session || !data.session.access_token) {
        throw new Error("Your administrator session has expired. Sign in again.");
      }

      const response = await fetch(SUPPLIER_FUNCTION_URL + "?action=oauth-test", {
        method: "GET",
        headers: {
          "apikey": SUPABASE_PUBLISHABLE_KEY,
          "Authorization": "Bearer " + data.session.access_token
        },
        cache: "no-store"
      });

      let payload = {};
      try { payload = await response.json(); } catch (_) {}
      if (!response.ok || payload.ok !== true) {
        mtnStatus.textContent = payload.mtnHttpStatus
          ? "MTN HTTP " + payload.mtnHttpStatus
          : "Not connected";
        const details = [];
        if (payload.providerCode) details.push("MTN code: " + payload.providerCode);
        if (payload.providerMessage) details.push(payload.providerMessage);
        if (payload.providerBodyPreview) details.push("MTN response: " + payload.providerBodyPreview);
        mtnFeedback.textContent = (payload.message || "MTN authentication test failed.") +
          (details.length ? " — " + details.join(" | ") : "") +
          " No data transfer was made.";
        return;
      }

      mtnStatus.textContent = "MTN connected";
      const expiry = payload.expiresInSeconds
        ? " Token lifetime reported: " + payload.expiresInSeconds + " seconds."
        : "";
      mtnFeedback.textContent = (payload.message || "MTN authentication succeeded.") + expiry;
    } catch (error) {
      mtnStatus.textContent = "Test failed";
      mtnFeedback.textContent = error.message || "Unable to test MTN authentication.";
    } finally {
      testMtnButton.disabled = false;
      testMtnButton.textContent = "Test MTN connection";
    }
  });

  loginForm.addEventListener("submit", async function (event) {
    event.preventDefault();
    loginButton.disabled = true;
    loginButton.textContent = "Signing in…";
    authFeedback.textContent = "";

    const email = String(emailInput.value || "").trim();
    const password = String(passwordInput.value || "");
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    passwordInput.value = "";
    loginButton.disabled = false;
    loginButton.innerHTML = 'Sign in securely <span>→</span>';

    if (error) {
      setSignedOut(error.message || "Sign-in failed. Check your email and password.");
      return;
    }
    await verifySupplierAccess();
  });

  signOutButton.addEventListener("click", async function () {
    signOutButton.disabled = true;
    const { error } = await supabase.auth.signOut();
    signOutButton.disabled = false;
    if (error) {
      authFeedback.textContent = "Could not sign out. Please try again.";
      return;
    }
    setSignedOut("You have signed out.");
  });

  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session) {
    setSignedOut("");
    return;
  }
  loginForm.hidden = true;
  signOutButton.hidden = false;
  await verifySupplierAccess();
});
