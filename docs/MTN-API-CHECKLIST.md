# MTN Customer Data Transfer — verification checklist

Status: the supplied MTN Customer Transfer v3.0.0 OpenAPI document has been reviewed and committed. The Supabase backend supports an authenticated transfer request and transaction-status lookup, but production OAuth currently returns `invalid_client`. See `docs/MTN-API-SPEC-REVIEW.md` for the field-by-field review.

## Confirmed by the supplied YAML

- [x] OpenAPI 3.0.1; Customer Transfer API version 3.0.0; last-updated value 2026-10-22 19:15:56.
- [x] Production base URL: `https://api.mtn.com/v1`.
- [x] OAuth2 client-credentials scheme and token URL: `https://api.mtn.com/v1/oauth/access_token`.
- [x] Transfer operation: `POST /customers/{senderMsisdn}`.
- [x] Required transfer body properties: `receiverMsisdn`, `targetSystem`, `type`.
- [x] Transfer request also defines optional properties including `productCode`, `productId`, `transferAmount`, `callbackUrl`, `pin`, account-type fields and `paysrc`.
- [x] Transaction status operation: `GET /customers/transactionStatus`.
- [x] Threshold operation: `GET /customers/{senderMsisdn}/threshold`.
- [x] Consent notification operation: `POST /notification`.
- [x] Service description excludes special data plans.

## Still requires MTN confirmation

- [x] OAuth request uses the MTN client-credentials endpoint with form-encoded `client_id` and `client_secret`, kept server-side.
- [ ] MTN must resolve the production `invalid_client` rejection and confirm the Production client credentials are activated.
- [ ] Allowed values for `type`, `targetSystem`, `network`, `x-country-code`, `x-origin-channelid`, `paysrc`, source/destination account types, `productCode` and `productId`.
- [ ] `transferAmount` unit and format for data transfers, min/max and precision.
- [ ] Whether data transfers require `productCode`, `productId`, or both.
- [ ] Meaning and requirement of `pin`; approved secure entry and consent process. It is optional in the schema and has no description.
- [ ] How sender/recipient consent is initiated and how `callbackUrl` fits into the flow.
- [ ] Notification authentication/signature, retries, replay protection and consent result values.
- [ ] Exact `transactionState` values and authoritative final success/failure states.
- [ ] Whether the threshold endpoint applies to data. Its description specifically says airtime-transfer limits.
- [ ] Method to check the supplier SIM's transferable data balance; no such endpoint is present in this OpenAPI file.
- [ ] Ghana MSISDN format, supplier sender-line allowlisting, transfer limits, fees and commercial-resale approval.
- [ ] Sandbox availability and controlled test procedure.

## Required safeguards for live transfer testing

1. Require an authenticated Supabase user and explicit administrator authorization. The deployed transfer endpoint enforces this.
2. Keep MTN credentials and OAuth tokens on the Supabase backend. The deployed function does this.
3. Validate recipient, product, amount, configured limits and an idempotency key.
4. Follow MTN's confirmed consent and PIN process. Never collect a customer's SIM PIN in this dashboard.
5. Store the MTN correlation/reference identifiers for each attempt.
6. Confirm final status through the documented callback/status process before marking a transfer successful.
7. Record an audit entry without storing PINs, secrets or access tokens.
8. Test first with MTN's approved sandbox or a controlled low-value test on a second SIM after consent is understood.

## Explicit non-goals for this phase

- No public customer checkout.
- No customer access to the supplier dashboard or supplier credentials.
- No browser-to-MTN API calls.
- No automatic retries until idempotency and duplicate-transfer behavior are confirmed.
- No treating HTTP 200/accepted as proof of final success.
