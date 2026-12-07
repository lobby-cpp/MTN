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

  let currentTransferDraft = null;
  let lastTransactionId = null;
  let transferInProgress = false;

  function setSignedOut(message) {
    setTransferEntryEnabled(false);
    const sendButton = document.getElementById("send-transfer-button");
    const statusButton = document.getElementById("check-transfer-status-button");
    if (sendButton) sendButton.disabled = true;
    if (statusButton) statusButton.disabled = true;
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
    authText.textContent = "Your operator account is authorized. The dashboard can submit transfer requests through the secured backend.";
    authFeedback.textContent = result.data.message || "Backend authentication succeeded.";
    dashboardStatus.textContent = "Operator verified · live submit enabled";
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
  const transferFeedback = document.getElementById("transfer-feedback");
  const sendTransferButton = document.getElementById("send-transfer-button");
  const checkStatusButton = document.getElementById("check-transfer-status-button");

  function setTransferEntryEnabled(enabled) {
    if (!transferForm) return;
    transferForm.querySelectorAll("input, button[type='submit']").forEach(function (control) {
      control.disabled = !enabled;
    });
    sendTransferButton.disabled = !enabled || !currentTransferDraft || transferInProgress;
    checkStatusButton.disabled = !enabled || !lastTransactionId || transferInProgress;
  }

  async function getAdminAccessToken() {
    const { data, error } = await supabase.auth.getSession();
    if (error || !data.session || !data.session.access_token) {
      throw new Error("Your administrator session has expired. Sign in again.");
    }
    return data.session.access_token;
  }

  async function postSupplierAction(payload) {
    const accessToken = await getAdminAccessToken();
    const response = await fetch(SUPPLIER_FUNCTION_URL, {
      method: "POST",
      headers: {
        "apikey": SUPABASE_PUBLISHABLE_KEY,
        "Authorization": "Bearer " + accessToken,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload),
      cache: "no-store"
    });
    let result = {};
    try { result = await response.json(); } catch (_) {}
    return { response, result };
  }

  if (transferForm && requestPreview) {
    transferForm.addEventListener("submit", function (event) {
      event.preventDefault();
      if (!transferForm.reportValidity()) return;

      const form = new FormData(transferForm);
      const senderMsisdn = String(form.get("senderMsisdn") || "").trim();
      const receiverMsisdn = String(form.get("receiverMsisdn") || "").trim();
      const type = String(form.get("type") || "").trim();
      const targetSystem = String(form.get("targetSystem") || "").trim();
      const transferAmount = String(form.get("transferAmount") || "").trim();
      const productCode = String(form.get("productCode") || "").trim();
      const productIdText = String(form.get("productId") || "").trim();
      const countryCode = String(form.get("countryCode") || "").trim();
      const originChannelId = String(form.get("originChannelId") || "").trim();
      const transactionInput = document.getElementById("transaction-id");
      let transactionId = String(form.get("transactionId") || "").trim();

      if (productIdText && !Number.isInteger(Number(productIdText))) {
        document.getElementById("product-id").setCustomValidity("Product ID must be a whole number.");
        document.getElementById("product-id").reportValidity();
        document.getElementById("product-id").setCustomValidity("");
        return;
      }

      if (!transactionId) {
        transactionId = (typeof crypto !== "undefined" && crypto.randomUUID)
          ? crypto.randomUUID()
          : "fc-" + Date.now() + "-" + Math.random().toString(36).slice(2, 12);
        transactionInput.value = transactionId;
      }

      currentTransferDraft = { senderMsisdn, receiverMsisdn, type, targetSystem, transferAmount, transactionId };
      if (productCode) currentTransferDraft.productCode = productCode;
      if (productIdText) currentTransferDraft.productId = Number(productIdText);
      if (countryCode) currentTransferDraft.countryCode = countryCode;
      if (originChannelId) currentTransferDraft.originChannelId = originChannelId;

      lastTransactionId = null;
      checkStatusButton.disabled = true;
      checkStatusButton.dataset.targetSystem = targetSystem;
      checkStatusButton.dataset.countryCode = countryCode;

      const previewBody = { receiverMsisdn, type, targetSystem, transferAmount };
      if (productCode) previewBody.productCode = productCode;
      if (productIdText) previewBody.productId = Number(productIdText);
      const previewHeaders = [
        "Authorization: Bearer [added securely by Supabase after MTN OAuth succeeds]",
        "Content-Type: application/json",
        "transactionId: " + transactionId
      ];
      if (countryCode) previewHeaders.push("x-country-code: " + countryCode);
      if (originChannelId) previewHeaders.push("x-origin-channelid: " + originChannelId);

      requestPreview.textContent = JSON.stringify({
        method: "POST",
        url: "https://api.mtn.com/v1/customers/" + encodeURIComponent(senderMsisdn),
        headers: previewHeaders,
        body: previewBody
      }, null, 2);
      requestPreview.hidden = false;
      sendTransferButton.disabled = false;
      sendTransferButton.textContent = "Send real transfer to MTN";
      transferFeedback.textContent = "Review sender, recipient, amount, type and target system carefully. Send will make a real MTN API request.";
    });
  }

  sendTransferButton.addEventListener("click", async function () {
    if (!currentTransferDraft || transferInProgress) return;
    const draft = currentTransferDraft;
    const confirmed = window.confirm(
      "REAL MTN TRANSFER\n\nSender: " + draft.senderMsisdn +
      "\nRecipient: " + draft.receiverMsisdn +
      "\nAmount: " + draft.transferAmount +
      "\n\nMTN may transfer or debit this data if it accepts the request. Continue?"
    );
    if (!confirmed) return;

    transferInProgress = true;
    sendTransferButton.disabled = true;
    checkStatusButton.disabled = true;
    sendTransferButton.textContent = "Submitting to MTN…";
    transferFeedback.textContent = "Requesting MTN OAuth and submitting through Supabase…";

    try {
      const { response, result } = await postSupplierAction({ action: "transfer", ...draft });
      if (result.transferSubmitted === "unknown" || result.transferSubmitted === true) {
        lastTransactionId = result.transactionId || draft.transactionId;
        checkStatusButton.dataset.targetSystem = draft.targetSystem;
        checkStatusButton.dataset.countryCode = draft.countryCode || "";
        checkStatusButton.disabled = false;
      }
      if (result.transferSubmitted === true) {
        currentTransferDraft = null;
      } else if (result.transferSubmitted === false) {
        sendTransferButton.disabled = false;
      }

      const details = [];
      if (result.mtnHttpStatus) details.push("OAuth HTTP " + result.mtnHttpStatus);
      if (result.httpStatus) details.push("MTN HTTP " + result.httpStatus);
      if (result.providerCode) details.push("MTN code: " + result.providerCode);
      if (result.providerMessage) details.push(result.providerMessage);
      if (result.transactionId) details.push("transactionId: " + result.transactionId);
      if (result.transactionState) details.push("transactionState: " + result.transactionState);
      if (result.providerBodyPreview) details.push("MTN response: " + result.providerBodyPreview);

      transferFeedback.textContent = (result.message || (response.ok ? "MTN returned a response." : "Transfer request failed.")) +
        (details.length ? " — " + details.join(" | ") : "");
      if (result.transferSubmitted === false) transferFeedback.textContent += " No transfer was submitted.";
      if (result.transferSubmitted === "unknown") transferFeedback.textContent += " Do not resend until status has been checked.";
    } catch (error) {
      transferFeedback.textContent = (error.message || "Could not submit the transfer request.") +
        " Submission outcome is unknown; check MTN transaction status before trying again.";
      lastTransactionId = draft.transactionId;
      checkStatusButton.dataset.targetSystem = draft.targetSystem;
      checkStatusButton.dataset.countryCode = draft.countryCode || "";
      checkStatusButton.disabled = false;
      sendTransferButton.disabled = true;
    } finally {
      transferInProgress = false;
      sendTransferButton.textContent = currentTransferDraft
        ? "Send real transfer to MTN"
        : "Transfer submitted · do not resend";
      checkStatusButton.disabled = !lastTransactionId;
    }
  });

  checkStatusButton.addEventListener("click", async function () {
    if (!lastTransactionId) return;
    const targetSystem = checkStatusButton.dataset.targetSystem || "";
    const countryCode = checkStatusButton.dataset.countryCode || "";
    if (!targetSystem) {
      transferFeedback.textContent = "The targetSystem value used in the transfer is required for status lookup.";
      return;
    }
    transferInProgress = true;
    checkStatusButton.disabled = true;
    transferFeedback.textContent = "Checking transaction status with MTN…";
    try {
      const { response, result } = await postSupplierAction({
        action: "transaction-status", transactionId: lastTransactionId, targetSystem, countryCode
      });
      const details = [];
      if (result.httpStatus) details.push("MTN HTTP " + result.httpStatus);
      if (result.transactionState) details.push("transactionState: " + result.transactionState);
      if (result.providerMessage) details.push(result.providerMessage);
      if (result.providerBodyPreview) details.push("MTN response: " + result.providerBodyPreview);
      transferFeedback.textContent = (result.message || (response.ok ? "Status lookup completed." : "Status lookup failed.")) +
        (details.length ? " — " + details.join(" | ") : "");
    } catch (error) {
      transferFeedback.textContent = error.message || "Could not check transaction status.";
    } finally {
      transferInProgress = false;
      checkStatusButton.disabled = !lastTransactionId;
    }
  });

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
