# MTN Customer Data Transfer — verification checklist

Status: production product appears approved in the MTN Developer Portal for the Fire Cloud app in Ghana. Live transfer implementation is intentionally blocked until the authenticated Swagger/OpenAPI contract and consent flow are verified.

## Confirm from the portal's exact Swagger file

- [ ] Exact production base URL and version.
- [ ] Required OAuth token URL, scopes/audience (if any), and token lifetime.
- [ ] Exact transfer request schema and required headers.
- [ ] Allowed values for transfer `type`.
- [ ] Allowed values and meaning for `targetSystem`.
- [ ] Units and constraints for the data `amount`.
- [ ] Required `productId` or product fields for data transfers.
- [ ] Whether the API PIN field is mandatory, and the approved secure PIN-entry/consent process.
- [ ] Whether sender consent or recipient consent is required.
- [ ] Callback registration, callback authentication/signature, and retry semantics.
- [ ] Transaction-status lookup parameters and final status values.
- [ ] Rate limits, daily limits, minimum/maximum transfer amounts, and fees.
- [ ] How to determine the supplier SIM's transferable balance.
- [ ] Which bundle/data balance types are eligible; special data plans are documented as excluded.
- [ ] Whether the production approval allows a single supplier MSISDN to transfer to arbitrary eligible recipient MSISDNs for commercial resale.
- [ ] Sandbox test number, test data, and safe test procedure.

## Required architecture before enabling a real transfer

1. Operator signs in using an authenticated identity.
2. Backend checks an explicit administrator allowlist; frontend visibility alone is not authorization.
3. Backend obtains an MTN OAuth token using server-side credentials.
4. Backend validates recipient format, amount, configured limits, and request idempotency.
5. Backend follows MTN's documented consent/PIN process. Never collect a customer's SIM PIN in this dashboard.
6. Backend submits the transfer and stores the MTN reference/request ID.
7. Backend waits for the authenticated callback or checks status until a final state is known.
8. Dashboard shows pending/success/failed only from the verified MTN result.
9. Backend records an immutable audit entry without storing PINs, secrets, access tokens, or unnecessary personal data.

## Explicit non-goals for this phase

- No public customer checkout.
- No customer access to supplier credentials or supplier controls.
- No browser-to-MTN API calls.
- No automatic transfer retries until MTN idempotency and duplicate-transfer behavior are confirmed.
- No treating HTTP 202/accepted as a successful transfer.
