# MTN Customer Transfer v3 — specification review

Reviewed source: `docs/mtn-customer-datatransfer-v3.yaml`

## Document facts

- OpenAPI: 3.0.1
- Title: Customer Transfer
- API version: 3.0.0
- Last-updated value in the document: 2026-10-22 19:15:56
- Production base URL: `https://api.mtn.com/v1`
- Service description: transfer part of an active airtime or data balance to another MTN customer.
- Eligibility exclusion: special data plans are excluded.

## Operations defined in the YAML

### Submit a transfer

`POST /customers/{senderMsisdn}`

Required path parameter:
- `senderMsisdn`

Optional query parameter:
- `network`

Optional headers:
- `transactionId`
- `x-country-code`
- `x-origin-channelid`

Required JSON body properties:
- `receiverMsisdn` (string)
- `targetSystem` (string)
- `type` (string)

Other body properties are optional in the schema:
- `productCode` (string)
- `productId` (integer, int32)
- `agentId` (string)
- `transferAmount` (string)
- `callbackUrl` (string)
- `pin` (string)
- `additionalInformation` (array of objects with `name` and `description`)
- `paysrc` (string)
- `srcAccountType` (integer, int32)
- `dstAccountType` (integer, int32)

The schema does not publish enum values, field descriptions, examples, numeric amount units, or PIN semantics for these fields.

### Check transaction status

`GET /customers/transactionStatus`

Optional query parameters:
- `network`
- `operation`
- `transactionId`

Optional headers:
- `targetSystem`
- `x-country-code`

The documented response includes top-level status and correlation fields, plus a `data.transactionState`, `localTransactionId`, `receiverMsisdn`, and optional account-balance information. The YAML does not define allowed `transactionState` values or which state is final success.

### Check threshold

`GET /customers/{senderMsisdn}/threshold`

The description specifically calls this an airtime-transfer-limits check. Optional query/header fields include `category`, `language`, `targetSystem`, `transactionId`, and `x-country-code`. Its response has a boolean `success` and a string `data`.

Do not assume this endpoint reports transferable data balance. The uploaded specification contains no separate supplier data-balance lookup operation.

### Consent notification

`POST /notification`

The body schema contains:
- `statusCode`
- `msisdn`
- `userResponse`
- `customData` (array of strings)
- `partnerName`
- `sequenceNo`
- `transactionId`

The YAML does not define required body fields, callback authentication/signature, retry semantics, accepted consent values, or the event that causes MTN to call this endpoint.

## OAuth

The document declares OAuth2 client credentials and this token URL:

`https://api.mtn.com/v1/oauth/access_token`

It does not define request encoding, required token-request headers/body fields, client authentication method, scopes, token lifetime, or renewal behavior. Do not infer these details from the token URL alone.

## Confirmed vs. unresolved

The endpoint paths and field names above are directly present in the supplied schema. The following must still be confirmed with MTN before a production transfer can be implemented:

1. Exact allowed values for `type`, `targetSystem`, `network`, `x-country-code`, `x-origin-channelid`, `paysrc`, account-type fields, `productCode`, and `productId`.
2. `transferAmount` units and format for data transfers (MB/GB or another representation), allowed precision, and minimum/maximum values.
3. Whether `productCode`, `productId`, or both are required for data transfers despite being optional in the generic schema.
4. Whether `pin` is actually required, what it represents, who enters it, and the approved secure consent/PIN process. The schema marks it optional and gives no semantics.
5. What prompts sender/recipient consent, how `callbackUrl` is used, and the precise notification lifecycle.
6. Callback authentication/signature verification, retries, replay protection, and the authoritative callback status values.
7. The authoritative final-success and final-failure states from transaction status. An HTTP 200 response must not by itself be treated as proof of completed transfer.
8. Whether the threshold endpoint applies to data as well as airtime; its description only states airtime limits.
9. How to check the supplier SIM's eligible transferable data balance; no balance inquiry endpoint appears in this YAML.
10. Ghana sender/recipient MSISDN formatting, production sender-line allowlisting, fees/limits, and whether this app's approval covers the intended supplier-to-customer commercial resale model.
11. Sandbox availability and a controlled test procedure.

## Current implementation status

The Supabase `mtn-supplier` Edge Function authenticates a Supabase JWT and checks the caller's own `public.profiles.role = 'admin'`. It supports server-side OAuth testing, transfer submission, and transaction-status lookup. MTN production OAuth currently returns `invalid_client`; the transfer action therefore stops before calling `POST /customers/{senderMsisdn}` until MTN issues a valid access token. The exact values for `type`, `targetSystem`, and the data amount unit still need confirmation from MTN.

Do not add MTN credentials to this public repository or browser code. Keep Consumer Key/Secret, OAuth tokens and any PIN material in Supabase Edge Function secrets only. Do not collect a SIM PIN in the dashboard.
