# Supabase supplier backend

## Project and function
- Supabase project: `xcldgitlntqrczbmqzjp`
- Edge Function: `mtn-supplier`
- Endpoint: `https://xcldgitlntqrczbmqzjp.supabase.co/functions/v1/mtn-supplier`
- JWT verification: enabled

## Current behavior
- Requires a valid Supabase user JWT.
- Reads the signed-in user's own `public.profiles.role` under the existing RLS policy and only accepts `admin`.
- Uses the public Supabase key and caller JWT only. No service-role key is used.
- GET verifies supplier operator access and reports pending integration state.
- POST returns HTTP 409 and does not call MTN.
- Dashboard transfer inputs and transfer button remain disabled.

## MTN Customer Transfer specification

The reviewed source is stored at `docs/mtn-customer-datatransfer-v3.yaml`. The field-by-field review is in `docs/MTN-API-SPEC-REVIEW.md`.

The OpenAPI document defines:
- Production base URL `https://api.mtn.com/v1`.
- OAuth2 client-credentials security with token URL `https://api.mtn.com/v1/oauth/access_token`.
- Transfer: `POST /customers/{senderMsisdn}`.
- Transaction status: `GET /customers/transactionStatus`.
- Threshold: `GET /customers/{senderMsisdn}/threshold`.
- Consent notification: `POST /notification`.

The generic transfer schema requires `receiverMsisdn`, `targetSystem`, and `type`. It lists product identifiers, transfer amount, callback URL and PIN as optional fields, but does not provide enum values, amount units, PIN semantics, the consent lifecycle, callback verification details or final transaction-state values. The threshold description specifically references airtime limits; the file does not define a supplier data-balance inquiry endpoint.

## Security rules

- The dashboard is hosted at `https://mtn-supplier-dashboard.netlify.app`.
- The publishable key in `dashboard/app.js` is public by design.
- Never commit MTN Consumer Key/Secret, OAuth tokens, transfer PINs, Supabase service-role keys or Supabase secret keys.
- Store MTN credentials as Supabase Edge Function secrets only.
- The GitHub repository is public. It must contain source code and documentation only, never credentials.

## Before enabling MTN transfers

1. Obtain MTN's written clarification for the unresolved items in `docs/MTN-API-SPEC-REVIEW.md`.
2. Configure OAuth credentials securely in Supabase Edge Function secrets, never in browser code.
3. Implement the documented consent/callback and transaction-status handling.
4. Add idempotency, immutable audit history, recipient validation, rate limits and explicit operator confirmation.
5. Perform an MTN-approved controlled test before production use.

No MTN credentials are configured by the current implementation.
