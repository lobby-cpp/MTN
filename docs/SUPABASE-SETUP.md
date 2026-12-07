# Supabase supplier backend

## Project and function
- Project: `xcldgitlntqrczbmqzjp`
- Function: `mtn-supplier`
- Endpoint: `https://xcldgitlntqrczbmqzjp.supabase.co/functions/v1/mtn-supplier`
- JWT verification: enabled
- Dashboard origin allowed by CORS: `https://lobby-cpp.github.io` (GitHub Pages project URL: `https://lobby-cpp.github.io/MTN/`)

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
- POST action `transfer` obtains an MTN OAuth token server-side, then calls `POST /customers/{senderMsisdn}` with the supplied request fields.
- If OAuth fails, the function returns before calling the transfer endpoint and reports `transferSubmitted: false`.
- POST action `transaction-status` checks `GET /customers/transactionStatus` using the transaction ID query parameter and required `targetSystem` header.
- An accepted HTTP response is not final success. Check status and confirm the meaning of final states with MTN before recording completion.
- The request schema is recorded in `docs/mtn-customer-datatransfer-v3.yaml`. The allowed `type`, `targetSystem`, amount units, product identifiers, sender/recipient formatting, and consent/callback lifecycle still require MTN confirmation.
- Production OAuth currently returns `invalid_client`; consequently, live requests stop at OAuth and are not yet being sent to the transfer endpoint.
- Never collect a customer's SIM PIN in the dashboard.

## Frontend
- GitHub Pages URL: `https://lobby-cpp.github.io/MTN/`
- GitHub Pages publishes the `dashboard/` directory using `.github/workflows/deploy-pages.yml`.
- Uses the public Supabase publishable key only.
- Operator sign-in is through Supabase Auth and the Edge Function enforces `profiles.role = 'admin'`.
- The GitHub repository and static page are public; do not store any secrets in the repo or frontend.
- MTN credentials remain server-side in Supabase Function Secrets.
