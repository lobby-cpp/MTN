import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// Public publishable key only. Never place MTN or Supabase secret keys here.
const SUPABASE_URL = "https://xcldgitlntqrczbmqzjp.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_UtB_kI7AubYxqMAsa3RPsA_y0XmlzJa";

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
  if (!loginForm) return;

  function setSignedOut(message) {
    authTitle.textContent = "Not signed in";
    authText.textContent = "Sign in with the Supabase administrator account. Student accounts cannot use this dashboard.";
    authFeedback.textContent = message || "";
    loginForm.hidden = false;
    signOutButton.hidden = true;
    dashboardStatus.textContent = "Sign-in required";
  }

  async function verifySupplierAccess() {
    authTitle.textContent = "Checking administrator access…";
    authText.textContent = "Verifying your account with the secured Supabase function.";
    authFeedback.textContent = "";
    dashboardStatus.textContent = "Checking access";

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
  }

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
