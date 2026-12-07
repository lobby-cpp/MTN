# Supabase supplier backend

## Project and function
- Project: `xcldgitlntqrczbmqzjp`
- Function: `mtn-supplier`
- Endpoint: `https://xcldgitlntqrczbmqzjp.supabase.co/functions/v1/mtn-supplier`
- JWT verification: enabled
- Dashboard origin allowed by CORS: `https://mtn-supplier-dashboard.netlify.app`

## Supplier authentication
- Requires a valid Supabase user JWT.
- Checks the user's own `public.profiles.role` under existing RLS rules.
- Only `admin` profiles are allowed.
- Uses the public publishable key and caller JWT only, not the service-role key.

## MTN OAuth
MTN's current published OAuth guide documents this exact request:
- URL: `https://api.mtn.com/v1/oauth/access_token?grant_type=client_credentials`
- Method: POST
- Header: `Content-Type: application/x-www-form-urlencoded`
- Body: `client_id=<Production key>&client_secret=<Production secret>`

MTN source: https://developers.mtn.com/getting-started/understanding-oauth-20

The backend reads these two Supabase Function Secrets:
- `MTN_CONSUMER_KEY`
- `MTN_CONSUMER_SECRET`

Values should be the current Fire Cloud app's **Production key** and **Production secret** shown under its approved app in the MTN Developer Portal. The values should be pasted without quotation marks or leading/trailing spaces. Do not paste credentials into chat, GitHub, Netlify browser variables, JavaScript or HTML.

The dashboard's **Test MTN connection** action calls `GET ?action=oauth-test`. It never submits a data transfer. A failed test now reports MTN's HTTP status and safe provider error code/message, but never returns an access token or credential values.

## Transfer behavior
- POST still returns HTTP 409 and does not call MTN's transfer endpoint.
- The request schema is recorded in `docs/mtn-customer-datatransfer-v3.yaml`.
- Transfers remain disabled until MTN confirms data units, transfer type/target values, product identifiers, PIN handling, consent/callback security, final transaction states, and supplier commercial-use permission.
- Never collect a customer's SIM PIN in the dashboard.

## Frontend
- Uses the public Supabase publishable key only.
- Operator sign-in is through Supabase Auth.
- MTN credentials remain server-side in Supabase Function Secrets.
