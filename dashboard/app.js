// This prototype intentionally has no MTN API connection.
document.addEventListener("DOMContentLoaded", function () {
  var form = document.getElementById("transfer-form");
  if (!form) return;

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    window.alert("Transfers are not enabled yet. The MTN API request and consent requirements must be verified and secured first.");
  });
});
