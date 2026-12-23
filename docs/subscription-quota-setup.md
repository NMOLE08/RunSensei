# Subscription quota setup

Server-authoritative quotas for coach text and live voice. The mobile client never sends a tier:
each request resolves the profile from the RevenueCat REST API using the authenticated Supabase UUID
as the RevenueCat app user id (the billing module already calls `Purchases.logIn(ownerId)`).

Limits live in `supabase/functions/_shared/subscriptionQuota.ts` and in
`supabase/migrations/20261223100000_subscription_quota.sql`; the migration test keeps the two in
sync.

## Limits (UTC calendar)

| Profile | Coach text per UTC day | Live voice sessions per UTC month |
| --- | --- | --- |
| Free | 3 | none |
| Plus | 20 | 3 sessions, up to 5 minutes each |
| Pro | 60 | 12 sessions, up to 5 minutes each |
| Legacy (rollout off) | 40 | allowed, not counted |

Entitlement ids are `plus` and `pro` (see `docs/paywall-setup.md`). Expired entitlements resolve to
free, an unknown subscriber resolves to free, and pro wins when both entitlements are active. Every
live session is hard-bounded at 5 minutes in the relay regardless of profile.

## Secrets

| Secret | Where | Purpose |
| --- | --- | --- |
| `REVENUECAT_SECRET_API_KEY` | Supabase Edge secrets for `coach-chat` and `coach-voice`, and the Expo API host that serves `src/server/chat` | server-side RevenueCat subscriber lookup |
| `SUBSCRIPTION_QUOTA_ENFORCEMENT` | same locations, value `on` to enforce | explicit rollout switch; any other value keeps the legacy profile |

The relay needs no new secret: it calls the `coach-voice` function with the runner's own token and
the existing publishable key. Never prefix either value with `EXPO_PUBLIC_`.

## Calendar and rollout behavior

- Text quotas reset at UTC midnight; voice quotas reset on the first day of the UTC month.
- Default (flag unset): chat keeps the previous 40/day cap, live sessions are allowed without
  counting, and RevenueCat is never called. The only always-on change is the 5-minute session bound.
- Enabling the flag starts counting from that moment, so enable it just after a UTC day or month
  boundary if the current period's allowances must be exact.
- While enabled, a transient RevenueCat failure answers `503 entitlement_unavailable` and a missing
  or rejected secret answers `503 entitlement_not_configured`. Neither is mistaken for the free tier:
  `429 request_quota` (text) and `429 voice_quota_reached` (voice) are the only quota answers, so a
  RevenueCat outage never grants paid usage and never silently downgrades a paying runner.
- Voice is reserved only after Google Cloud reports successful model setup and before the relay sends
  `ready`, so failed connects are never charged, excess sessions are rejected, and no client-triggered
  path starts an unreserved session. Reservations are idempotent per server-generated session id, so
  concurrent relay instances cannot double-count one session.
- Deploy order: migration → `coach-voice` → `coach-chat` → Expo API → relay.

## Account deletion

`coach_voice_quota` and `coach_voice_sessions` reference `auth.users(id) on delete cascade`, matching
the chat tables, so the existing account-deletion path (which deletes the auth user) removes usage
rows along with the account.

## Tests

`pnpm test` covers the entitlement resolution, both request handlers, the relay reservation client
and the migration grants. Run a focused subset with
`npx jest tests/services/subscriptionQuota.test.ts tests/services/coachVoiceRequest.test.ts tests/services/voiceReservation.test.ts tests/data/subscriptionQuotaMigration.test.ts`.
