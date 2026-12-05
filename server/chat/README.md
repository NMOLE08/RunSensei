# Torto Chat — local Postgres test server

For production, use the [Supabase deployment handoff](../../docs/coach-chat-deployment.md). This folder is only the optional local developer harness.

Text-only coach chat with the existing Google/Supabase identity, local Postgres storage and server-side Vertex requests. No hosted Torto database changes were made.

## Local setup

Requires Node 22.18+ and PostgreSQL. From the repository root:

```sh
npm ci --prefix server/chat
createdb torto_chat_dev
psql -v ON_ERROR_STOP=1 -d torto_chat_dev -f server/chat/bootstrap-local.sql -f supabase/migrations/20261205104642_coach_chat.sql
psql -v ON_ERROR_STOP=1 -d torto_chat_dev -f server/chat/verify-postgres.sql
node --experimental-strip-types server/chat/index.mjs
```

Database creation/migration are one-time setup commands. The local bootstrap creates only a minimal Auth-ID mirror and scoped roles in a dedicated local database; never apply it to hosted Supabase. On this machine Postgres tools live under `/opt/homebrew/opt/postgresql@17/bin`.

The ignored, owner-readable `.env.chat.local` file at the repository root contains `CHAT_DATABASE_URL`, `CHAT_AUTH_URL`, `CHAT_AUTH_PUBLISHABLE_KEY`, `VERTEX_API_KEY`, `VERTEX_CHAT_MODEL` and optional `CHAT_PORT`. The configured model was verified as `gemini-3.8-flash`. No secret value belongs in an `EXPO_PUBLIC_*` variable or an APK.

The HTTP listener binds only to `127.0.0.1:8787`. The installed emulator test build connects using:

```sh
adb -s emulator-5554 reverse tcp:8787 tcp:8787
```

Keep the local server running while using Chat. Google sign-in and Vertex still require internet; the training database used by Chat is local. Runs and tracker history are never populated by the synthetic test harness.

## Synthetic analytics and real Gemini checks

```sh
node --experimental-strip-types server/chat/verify-seeded.mjs /tmp/torto-chat-seeded-verification.json
```

This sends actual Vertex requests through the shared request handler/Postgres store under an explicitly synthetic test-owner UUID. The harness substitutes that test identity only inside its process; it does not expose an authentication bypass or start an HTTP listener. Existing signed-in Google identity verification is tested separately in the APK.

Cases cover complete-week volume/pace comparisons, progressive kilometre splits, GPS gaps, timer-only missing data, a synthetic health hold, authored-workout explanation, and skipped versus unreported sessions. Each successful response is replayed to verify that idempotency does not call Gemini again. The output report contains synthetic inputs, expected numeric cards, actual replies and status.

For an in-app demo build, additionally set `EXPO_PUBLIC_CHAT_SEEDED_ANALYTICS=true`. It uses synthetic fixtures without inserting fake runs, changing the runner profile, or activating a plan. Per the user’s UI request, the screen has no extra synthetic/local-test banner; fixture provenance remains in model context and verification reports. Omit this flag for real-record analytics. Both variants use `EXPO_PUBLIC_COACH_CHAT_URL=http://127.0.0.1:8787/coach-chat` and Gradle `-PtortoLocalChat=true`; normal release builds leave cleartext off.

## Scope and data lifecycle

The first release supports evidence-based text, cards/charts, linked runs/workouts, local conversations/drafts, cloud opt-in/revoke, cancellation, replay/retry and deletion. Health Connect, weather integration and reviewed quantitative nutrition content remain later stages. Chat cannot mutate plans or clear health holds.

Conversation deletion scrubs message/evidence/answer content and keeps minimal quota/idempotency tombstones to prevent retry resurrection and quota bypass. Pending deletions survive local-data clear. The local-test account-deletion path scrubs server chat content before calling hosted account deletion; hosted-account deletion cannot otherwise cascade into an independent local Postgres database. Export files are removed after the share operation finishes.

The hosted `coach-chat` Edge adapter and additive migration are included for a future authorized deployment, but were not deployed in this session.
