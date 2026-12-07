# MTN Supplier Dashboard

Private operator dashboard for the Fire Cloud MTN supplier workflow.

## Current status

This repository starts the supplier-side project. The dashboard is currently a **non-transactional prototype**. It does not call MTN, transfer data, request a MoMo payment, or store credentials.

The MTN Developer Portal shows the Fire Cloud app approved for **MTN Customer Data Transfer** in Ghana. The supplied Customer Transfer v3.0.0 OpenAPI document is now stored in `docs/mtn-customer-datatransfer-v3.yaml`; see `docs/MTN-API-SPEC-REVIEW.md` for confirmed fields and unresolved requirements. Live transfers remain disabled until MTN clarifies the missing values, data units, PIN/consent lifecycle and final transaction-state rules.

## Intended model

- One authorized supplier MTN number is controlled by the operator.
- The operator maintains an eligible, transferable data balance.
- The operator initiates data transfers to recipient MTN numbers.
- Customers will later use a separate purchase page. They must never receive supplier credentials or direct access to supplier controls.

## Repository layout

- `dashboard/`: responsive operator-dashboard prototype.
- `docs/`: API verification checklist and integration notes.
- `.env.example`: names of future environment settings only; no secrets.

## Security rules

1. Never commit MTN consumer secrets, OAuth tokens, SIM PINs, or customer PINs.
2. Never put MTN credentials in browser JavaScript or a public frontend.
3. All MTN calls must be made by a trusted backend.
4. The backend must authenticate the operator and authorize a specific administrator before allowing a transfer.
5. Do not mark a transfer successful merely because the request was accepted. Confirm the final transaction status using MTN's documented status/callback process.
6. Do not connect customer checkout to this supplier endpoint until payment verification, duplicate-order protection, limits, and reconciliation are implemented.

## Next step

Use `docs/mtn-customer-datatransfer-v3.yaml`, `docs/MTN-API-SPEC-REVIEW.md`, and `docs/MTN-API-CHECKLIST.md` as the source of truth for the current API review. Ask MTN to clarify all unresolved items before implementing a live transfer.

## Local preview

Open `dashboard/index.html` in a browser. The submit button is intentionally disabled until the MTN contract and secure backend are implemented.


## Hosting

- Dashboard site: https://mtn-supplier-dashboard.netlify.app
- Static publish directory: `dashboard/` (configured in the root `netlify.toml`).
- Supabase handles operator authentication and the backend status endpoint.
- To enable continuous deployment from GitHub, link this repository to the existing Netlify project and keep the production branch as `main`. Until that repository link is completed, GitHub commits do not automatically update the currently published Netlify snapshot.

## Supabase supplier backend

See [docs/SUPABASE-SETUP.md](docs/SUPABASE-SETUP.md). The `mtn-supplier` Edge Function requires a valid Supabase JWT and an administrator profile. It does not yet perform an MTN transfer.
