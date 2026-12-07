# Supabase supplier backend

## Project and function
- Supabase project: `xcldgitlntqrczbmqzjp`
- Edge Function: `mtn-supplier`
- Endpoint: `https://xcldgitlntqrczbmqzjp.supabase.co/functions/v1/mtn-supplier`
- JWT verification: enabled

## Current behavior
- Requires a valid Supabase user JWT.
- Reads the signed-in user's own `public.profiles.role` under the existing RLS policy and only accepts `admin`.
- Uses the public Supabase key and the user's JWT only. No service-role key is used.
- GET verifies supplier operator access and reports pending integration state.
- POST returns HTTP 409 and does not call MTN.
- The dashboard transfer inputs and transfer button remain disabled.

## Dashboard
- Hosted at `https://mtn-supplier-dashboard.netlify.app`.
- The publishable key in `dashboard/app.js` is intended to be public.
- Never commit MTN Consumer Secret, OAuth tokens, transfer PINs, Supabase service-role keys or Supabase secret keys.

## Before enabling MTN transfers
1. Review the official Ghana MTN Customer Data Transfer OpenAPI/Swagger specification.
2. Confirm sender SIM allowlisting, sender/recipient consent, eligible data plan, product identifiers, units, PIN semantics and limits with MTN.
3. Confirm the transaction-status endpoint/callback, including final success and failure/reversal handling.
4. Store MTN credentials as Supabase Edge Function secrets only.
5. Add idempotency, audit history, recipient validation, rate limits and an explicit confirmation step.
6. Test with a low amount on a second SIM only after the consent process is clear.

No MTN credentials are configured by this setup.
