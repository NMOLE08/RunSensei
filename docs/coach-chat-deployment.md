For the latest first-text investigation, rejected prompt experiment and standard-billing constraint, see [chat-first-text-study.md](chat-first-text-study.md).

For the measured thinking/model/streaming experiments and current Preview access limitation, see [chat-latency-benchmark.md](chat-latency-benchmark.md).

# Chat deployment handoff for nmole

## Pending deployment · combined GPS and streamed-chat build, 8 December 2026

The combined branch includes coach/GPS commit `0907d93`, nmole's Redis/Expo changes at `8179b94`, and streamed chat. Chat now defaults to **gemini-3.5-flash-lite** in both server adapters. **No backend deployment or production secret change was performed here.**

For nmole:

1. Merge this combined branch. It retains the coach animations/reminder overlay, direct Home run/walk starts, GPS v5 and SQLite lock fixes, and removes on-device AI.
2. In Expo Preview **and** Supabase chat secrets, set `VERTEX_CHAT_MODEL=gemini-3.5-flash-lite` or remove the old override so the new code default applies. An existing explicit `gemini-3.8-flash` value still overrides the default. Remove `VERTEX_CHAT_THINKING_LEVEL=low`; The code explicitly pins Flash-Lite to MINIMAL thinking. Keep all keys server-only. This changes Chat only, not weekly-plan generation.
3. Deploy the Preview API from this merged commit using the commands below. Confirm streamed text and final fact cards on a signed-in app pointed at that Preview alias. Check both coach voices, pain, missing GPS data, exact next-workout lookup and cancellation. Preserve Redis/auth/quota/deletion behavior.
4. Deploy `coach-chat` to Supabase only when ready. The normal APK's empty endpoint override uses this function; rebuilding the app alone does not update its backend. Keep JWT verification enabled. No database migration is introduced by this chat-default/streaming change.
5. Repeat warm/cold Preview timings and inspect slow/error samples before production promotion. Expo account `adityaaa0986` still lacks project access, so local real-Gemini/native checks are not a hosted Preview claim.

Early text is provisional and never saved as an assistant answer. Fact/source cards appear only after full JSON validation and successful save. Older JSON responses remain compatible. Simple saved-workout queries bypass Gemini; interpretation still uses the model.

## Coach prompt and Expo preview

The short reply prompt and the Moss and Jett voices in `supabase/functions/_shared/coachChat.ts` are live on the RunSensei `coach-chat` Edge Function as version 3. JWT verification remains enabled. New replies default to one or two sentences and retain the verified fact cards.

The Expo Hosting preview uses the same prompt and request validation. Set `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `VERTEX_API_KEY` and `VERTEX_CHAT_MODEL` in the Expo project's Preview environment. Set the two privileged keys as Sensitive. Run these commands from a checkout without local dotenv files so Hosting receives only the intended Preview variables:

```sh
TORTO_CHAT_API_EXPORT=true EXPO_NO_DOTENV=1 npx expo export --platform web --api-only --output-dir .expo/chat-preview
npx eas-cli deploy --export-dir .expo/chat-preview --environment preview --alias chat-preview --no-source-maps
```

Build a test app with `EXPO_PUBLIC_COACH_CHAT_URL` set to the preview alias URL plus `/api/coach-chat`. A signed-in message checks the full Gemini round trip. An empty override selects the Supabase Edge Function.

To redeploy only the chat function to the existing Torto project:

```sh
npx supabase functions deploy coach-chat --project-ref simzbjtoyxvdswasccid --use-api
```

Keep JWT verification enabled. This prompt-only update needs no schema migration or secret changes. Verify with a new “Review my last run” request: expect a brief paragraph plus the existing metric boxes. Previously saved chat replies keep their original text.


Deploy the migration and `coach-chat` Edge Function to Torto's Supabase project after integrating the chat feature. The production app uses Supabase Auth and Supabase Postgres for server chat records, quotas, request replay and deletion. Chat combines recent offline phone records with bounded owner-scoped Supabase archive summaries, deduplicates copies, and sends bounded analytics snapshots with each question. Existing archive summaries lack full GPS-edge quality, so their distance is marked as partial coverage and excluded from trustworthy pace/change comparisons; missing quality is never invented.

## 1. Mobile environment

Copy the root `.env.example` to `.env` and set the project's **public** URL and publishable key:

```dotenv
EXPO_PUBLIC_SUPABASE_URL=https://simzbjtoyxvdswasccid.supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<Torto project publishable key>
EXPO_PUBLIC_COACH_CHAT_URL=
EXPO_PUBLIC_CHAT_SEEDED_ANALYTICS=false
```

The empty chat override selects `${EXPO_PUBLIC_SUPABASE_URL}/functions/v1/coach-chat`. Auth and chat use the same project and public key. Remove any shell, EAS or CI overrides pointing at `127.0.0.1`, `localhost`, or setting seeded analytics to `true`. Expo embeds these values at bundle/build time, so rebuild after changing them. Do not use Gradle `-PtortoLocalChat=true` for the hosted build; no ADB reverse or local Postgres server is needed.

The ignored root `.env` may mirror `VERTEX_API_KEY` and `VERTEX_CHAT_MODEL` for local setup. The hosted function does not read the root file: upload the separate ignored `supabase/functions/.env.coach-chat` file as Supabase secrets. Never prefix the key with `EXPO_PUBLIC_`.

Never put Vertex keys, GCP private keys, Supabase secret/service-role keys, or database passwords in `EXPO_PUBLIC_*` variables.

## 2. Vertex credentials (server only)

Copy `supabase/functions/.env.coach-chat.example` to `supabase/functions/.env.coach-chat`:

```dotenv
VERTEX_API_KEY=<Vertex express-mode API key from spillthereel>
VERTEX_CHAT_MODEL=gemini-3.5-flash-lite
```

This implementation uses **Vertex express mode**, calling `https://aiplatform.googleapis.com/v1/publishers/google/models/<model>:generateContent` with `x-goog-api-key`. The key selects its GCP project. The configured key/model pair was tested with real Gemini responses locally; confirm model access under the deployment project's key before rollout.

In Google Cloud, select `spillthereel`, confirm Vertex AI setup, billing/quota and the model's availability, and create/use a Vertex express-mode API key belonging to that project. Share the key privately with the deployer; keep it out of commits, issue bodies and mobile builds. Project owner access is needed to configure credentials; the app does not need those management credentials.

No `GOOGLE_CLOUD_PROJECT`, `GOOGLE_CLOUD_LOCATION`, `GOOGLE_APPLICATION_CREDENTIALS`, OAuth access token or service-account JSON is read by this adapter. A standard regional Vertex endpoint with service-account OAuth requires a separate transport change; adding those values to an env file alone will not enable it.

Supabase injects `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` into the hosted function. Do not copy development `CHAT_DATABASE_URL`, `CHAT_AUTH_URL`, `CHAT_PORT`, or any local database role into Edge secrets. The two `VERTEX_*` variables are the only new server secrets required.

## 3. Apply schema, secrets and function

Run from the repository root using an account with deployment access to the Torto Supabase project. Substitute another project ref consistently if deploying elsewhere.

```sh
pnpm install --frozen-lockfile
pnpm exec supabase login
pnpm exec supabase link --project-ref simzbjtoyxvdswasccid
pnpm exec supabase migration list
pnpm exec supabase db push --dry-run
```

Review the dry-run against the project's existing migration history. The new migration is `supabase/migrations/20261206110000_coach_chat.sql`; it creates chat tables, owner RLS policies and service-only quota/deletion RPCs. Resolve any existing migration-history discrepancy before pushing, rather than marking migrations applied blindly.

```sh
pnpm exec supabase db push
pnpm exec supabase secrets set --env-file supabase/functions/.env.coach-chat --project-ref simzbjtoyxvdswasccid
pnpm exec supabase functions deploy coach-chat --project-ref simzbjtoyxvdswasccid
```

The CLI may request the database password during linking/push; enter it privately or use the CLI's `SUPABASE_DB_PASSWORD` environment variable. CI can use a scoped `SUPABASE_ACCESS_TOKEN` with the required project deployment permissions. Neither credential belongs in the mobile env or the Edge secret file.

`[functions.coach-chat] verify_jwt = true` is committed. Keep it enabled. The handler additionally calls Auth `getUser()` before any database or Gemini access, and binds writes/deletes to that verified user. Do not deploy with `--no-verify-jwt`. Existing Google OAuth configuration and the separate `delete-account` function must remain configured; deleting an Auth user cascades the hosted chat records.

## 4. Build and smoke-check

Build with the production env above using the normal project Android build. From `android/`, a release build can use:

```sh
./gradlew :app:assembleRelease --console=plain
```

Use the project's signing setup and required JDK/Android SDK paths. The APK is `android/app/build/outputs/apk/release/app-release.apk`. Ensure CI/EAS uses the same public env and no local-test flags.

After deploying, sign in with Google and open Chat. Enable chat, ask about recent runs, and verify a real reply and evidence cards. With no runs, the reply should acknowledge missing records. Restart the app and reopen the conversation. Check deletion removes server message content, another account cannot read it, and unauthenticated calls return 401. Check Edge logs for sanitized status only; do not log messages or credentials.

Validation before handoff: 48 focused Chat/auth/backup/archive tests pass, TypeScript and targeted lint pass, and the hosted-config Android APK builds and opens with the matching gold/coral Chat icon; local Postgres lifecycle/RLS and seven real seeded Vertex scenarios were verified in the preceding implementation. Hosted deployment and a hosted authenticated device round trip still require nmole's project access and are **not claimed as tested**. The full suite has 167 passing suites and eight failing tests in five suites. Three stale rollout/token assertions were already present; five history/backup failures were reproduced on an isolated copy of upstream main (40ff65d). Migration tests require Python 3 available as python on PATH.

## References

- [Supabase Edge Function secrets](https://supabase.com/docs/guides/functions/secrets)
- [Supabase function authentication](https://supabase.com/docs/guides/functions/auth-headers)
- [Vertex express mode](https://docs.cloud.google.com/vertex-ai/generative-ai/docs/start/express-mode/overview)
