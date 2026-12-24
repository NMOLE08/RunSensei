# Paywall offering setup

Keep one RevenueCat offering marked current. Add the four custom packages below and link each to its store product and entitlement. The app displays the price provided by the purchasing store when the package loads.

## Current offering

| Package ID | Entitlement id | Price |
| --- | --- | --- |
| `plus_monthly` | `plus` | $4.99 / month |
| `plus_annual` | `plus` | $50 / year |
| `pro_monthly` | `pro` | $9.99 / month |
| `pro_annual` | `pro` | $100 / year |

Entitlement IDs are `plus` and `pro`. In RevenueCat restore settings, select **Keep with original App User ID** so accounts on a shared device cannot transfer each other’s subscriptions. The app uses the signed-in Supabase UUID as the RevenueCat App User ID.

## Sandbox QA

- Purchase each of the four packages with a sandbox tester and confirm the matching entitlement (`plus` or `pro`) unlocks and the paywall shows the matching `PLAN_DETAILS` tier.
- Verify price display: $4.99 / $50 for Plus, $9.99 / $100 for Pro, monthly vs annual.
- Confirm limits after purchase: Plus 100 coach messages per UTC day and 65 live minutes per UTC month. Pro has unlimited coach text and 150 live minutes per UTC month. Free has 3 text messages per UTC day. Live sessions last up to five minutes.
- Test restore purchases on a fresh install, upgrade monthly to annual, and entitlement expiry (sandbox fast-forward renewal) falling back to free.
