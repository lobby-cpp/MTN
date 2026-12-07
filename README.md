# MTN Supplier Dashboard

Operator dashboard for the Fire Cloud MTN supplier workflow. The static GitHub Pages site is public; supplier operations remain protected by Supabase administrator authentication.

## Current status

The dashboard includes an authenticated administrator sign-in, a transfer review form, live transfer submission through Supabase, and an MTN transaction-status lookup. MTN Consumer credentials and OAuth tokens stay server-side in Supabase.

The MTN Developer Portal shows the Fire Cloud app approved for **MTN Customer Data Transfer** in Ghana. The supplied Customer Transfer v3.0.0 OpenAPI document is stored in `docs/mtn-customer-datatransfer-v3.yaml`; see `docs/MTN-API-SPEC-REVIEW.md` for confirmed fields and unresolved requirements. **MTN production OAuth currently responds `invalid_client`**, so transfers stop at authentication and are not sent to the transfer endpoint until MTN accepts the Production credentials.

## Intended model

- One authorized supplier MTN number is controlled by the operator.
- The operator maintains an eligible, transferable data balance.
- The operator initiates data transfers to recipient MTN numbers.
- Customers will later use a separate purchase page. They must never receive supplier credentials or direct access to supplier controls.

## Repository layout

- `dashboard/`: responsive supplier dashboard published by GitHub Pages.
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

1. Resolve MTN's Production OAuth `invalid_client` rejection.
2. Obtain MTN-confirmed values for `type`, `targetSystem`, data amount units, and the consent lifecycle.
3. Test using a controlled second SIM and check the transaction status before treating a transfer as complete.


## Hosting

- GitHub repository: https://github.com/lobby-cpp/MTN
- Target dashboard URL: https://lobby-cpp.github.io/MTN/
- Workflow: `.github/workflows/deploy-pages.yml`
- Static publish directory: `dashboard/`
- Enable Pages once in **Settings → Pages → Source: GitHub Actions**.
- The repository and static dashboard are public. Supabase sign-in and the server-side `profiles.role = 'admin'` check protect supplier operations. GitHub Pages does not preserve Netlify team SSO.

## Supabase supplier backend

See [docs/SUPABASE-SETUP.md](docs/SUPABASE-SETUP.md). The `mtn-supplier` Edge Function requires a valid Supabase JWT and an administrator profile. It handles OAuth, transfer submission and transaction-status requests on the server. MTN currently rejects the Production client ID with `invalid_client`, so a real transfer request cannot get past authentication yet.
