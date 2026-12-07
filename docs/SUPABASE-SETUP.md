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
- Uses the publishable key and user JWT, not the service-role key.

## MTN OAuth test
The backend supports `GET ?action=oauth-test`. It uses MTN's client-credentials request:
- URL: `https://api.mtn.com/v1/oauth/access_token?grant_type=client_credentials`
- Method: POST
- Content type: `application/x-www-form-urlencoded`
- Body: `client_id` and `client_secret`

MTN documentation: https://dev.developers.mtn.com/getting-started/understanding-oauth-20

Configure these two Supabase Edge Function secrets in the Supabase Dashboard:
- `MTN_CONSUMER_KEY`
- `MTN_CONSUMER_SECRET`

Never paste either value into ChatGPT, GitHub, Netlify browser variables, JavaScript, HTML, or SQL. The test function never returns the OAuth token to the browser or logs it.

Supabase secrets instructions: https://supabase.com/docs/guides/functions/secrets

## Transfer behavior
- POST still returns HTTP 409 and does not call the MTN transfer endpoint.
- The request format is recorded in `docs/mtn-customer-datatransfer-v3.yaml`.
- Live transfers remain blocked until MTN confirms the data amount unit/format; `type` and `targetSystem` values; data product code/ID rules; PIN meaning and handling; consent initiation and callback verification/retries; final transaction states; and the approved supplier commercial-use model.
- Do not store or collect a customer's SIM PIN in the dashboard.

## Frontend
- The dashboard uses only the public Supabase publishable key.
- Operator sign-in is through Supabase Auth.
- "Test MTN connection" only obtains an OAuth token through Supabase. It does not submit a data transfer.
