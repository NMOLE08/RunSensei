# Data-aware Chat Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans to implement task-by-task; one independent whole-branch review at the end.

**Goal:** Ship the approved text-only Chat tab with evidence-based running analytics and authenticated server-side Vertex replies.
**Architecture:** Share a pure evidence/response contract between Android and the Edge Function. Account-scoped SQLite retains conversations and drafts; an authenticated Supabase function validates evidence, reserves bounded requests, calls Vertex, and stores responses with RLS-protected ownership.
**Tech Stack:** Expo Router, React Native, SQLite, TypeScript, Supabase Edge Functions/Postgres, Vertex REST API.
**Spec:** `docs/research/2026-12-05-data-aware-chat-design.md` (approved 2026-12-05).

**User steering:** Hosted Torto Supabase management access is unavailable. Test against local Postgres instead. Add a local Node HTTP adapter using the same shared contracts and SQL request lifecycle; verify existing Google/Supabase bearer tokens against the existing Auth endpoint. Build an explicitly local-test APK pointing to the host server through emulator loopback/ADB reverse. Hosted deployment is deferred, not an acceptance claim for this run.

## Global Constraints

- Chat immediately after History; current coral/ivory/moss theme. No voice, microphone, map, or Qwen dependency.
- Vertex credential only in server secrets. No raw GPS coordinates or account email in model context.
- Numeric analytics and chart points computed by app/shared pure code, not invented by Gemini.
- Verified account owns all reads/writes. Late responses must not cross account, consent, cancellation or conversation deletion boundaries.
- No automatic plan mutation, fabricated health data or unreviewed prescriptions. Health/weather/quantified nutrition integrations are the approved later stage.
- User authorized manual ADB exploration plus new unit/backend tests for this feature because ARTEMIS's configured runtime is missing.
- Work in current dedicated feature branch, preserving existing caches and unrelated `.DS_Store`; do not create another native build tree on this nearly-full disk.

## Review Focus

- Old/pending/corrected activity facts must not inflate run counts or cross owners.
- Missing distance/GPS gaps are not valid pace evidence; empty history is not proof of no exercise.
- Cancellation, sign-out, deletion and cloud-consent revocation reject late model results.
- Provider failure/retries must not duplicate charged requests or turn failed output into a successful answer.
- Model-generated source IDs/chart values must not masquerade as measured facts.

### Task 1: Shared evidence analytics and validated response contract

**Files:** create `supabase/functions/_shared/coachChat.ts`, `tests/domain/coachChat.test.ts`.
**Interfaces:** `ChatActivity`, `ChatContext`, `ChatEvidence`, `ChatAnswer`; `buildChatEvidence(activities, context, nowMs)`, `validateChatEvidence(value)`, `validateChatAnswer(value,evidence)`, `chatSystemPrompt(coach)`.

- [ ] Write failing tests for weighted pace with mixed run/walk and timer-only records, unique IDs, completed calendar windows/timezones, missing data, GPS gap splits, and invalid source IDs.
- [ ] Implement bounded validated activity/context input and deterministic 7/previous-7-day summaries, daily chart, latest-run splits and stable fact/source IDs.
- [ ] Accept only bounded paragraphs and references to known facts/sources; charts are built directly from evidence. Include persona and no-mutation/data-limit instructions.
- [ ] Run targeted Jest and TypeScript; commit the deliverable.

### Task 2: Local owner-scoped conversations and snapshot assembly

**Files:** create `src/features/chat/chatRepository.ts`, `src/features/chat/chatEvidence.ts`, `tests/features/chatRepository.test.ts`; modify `src/data/migrations.ts`, `src/data/repositories.ts`, account export integration if present.
**Interfaces:** repository for explicit `ownerId`: `list`, `load`, `create`, `saveDraft`, `saveMessages`, `remove`, `readConsent`, `setConsent`; `loadChatEvidence(ownerId)` returns `ChatEvidence`.

- [ ] Write failing persistence tests for owner isolation, draft preservation, delete, consent revisions and account-local-data deletion.
- [ ] Add SQLite migration 30 with account-scoped chat conversation and preference rows; only owner-bound operations are exposed.
- [ ] Load owned tracker history/assessment and authored plan explanations without counting linked activities twice; distinguish unavailable profile/plan data.
- [ ] Integrate new local rows into existing account data deletion/export. No changes to runs/plans from chat.
- [ ] Run targeted tests/typecheck; commit.

### Task 3: Authenticated Vertex Edge Function and request storage

**Files:** create `supabase/functions/coach-chat/index.ts`, `supabase/functions/_shared/coachChatRequest.ts`, `supabase/migrations/20261205104642_coach_chat.sql`, `tests/services/coachChatRequest.test.ts`; modify `supabase/config.toml` only as needed.
**Interfaces:** POST chat command `{action:'send',conversationId,requestId,message,evidence}`; deletion command `{action:'delete',conversationId}`. Response `{answer,requestId}` or sanitized error `{code,message}`.

- [ ] Write failing tests for malformed bounds, invalid owner IDs, prompt injection handling, response fact validation, idempotent request fingerprint matching and denial errors.
- [ ] Add RLS-protected conversations/requests with cascade account deletion, indexed owner/date lookup, service-only atomic reservation RPC, bounded daily quota and unique owner/request IDs.
- [ ] Authenticate bearer via Supabase; enforce request size, version/evidence bounds, conversation ownership, idempotency fingerprint and quota before calling Vertex. Failed/running duplicates never trigger automatic provider retries.
- [ ] Call Vertex express endpoint with server secret/header, pinned configured model and bounded timeout; validate generated JSON. Save only validated responses and relevant evidence snapshots. No raw request logging.
- [ ] Conversation deletion tombstones/cancels pending writes; retain only minimal request/quota metadata where required to prevent bypass. Persisted content is removed.
- [ ] Run tests, SQL checks and deploy only after local review. Verify actual key/model; fail clearly if unavailable.

### Task 4: Chat tab, client lifecycle and evidence cards

**Files:** create `src/app/(tabs)/chat.tsx`, `src/features/chat/ChatScreen.tsx`, `src/features/chat/useCoachChat.ts`, `src/features/chat/ChatEvidenceCards.tsx`; modify `src/app/(tabs)/_layout.tsx`, optionally Settings for cloud-coaching control.
**Interfaces:** client uses shared evidence and repository; sends explicit active-account request with cancellation/consent epoch; no model key included.

- [ ] Write failing pure lifecycle tests for cancel/account switch/revoke/delete response rejection and error-state retry semantics.
- [ ] Add fifth text-only Chat tab and accessible speech-bubble icon. Match current accents, keyboard handling and typography.
- [ ] Implement explicit cloud-coaching opt-in/revoke, new/resume/delete conversation, persisted draft, evidence refresh, send/cancel/retry and actionable sanitized errors.
- [ ] Render deterministic metric cards, daily-volume chart, split table and source navigation; show date/window/data limitations. Use linked History/session pages and existing plan-review routes only.
- [ ] Keep offline history readable and distinguish provider unavailable from empty history; preserve unsent drafts.
- [ ] Run targeted tests/typecheck/lint and commit.

### Task 5: End-to-end review, server configuration and Android APK

**Files:** update implementation progress/deployment documentation and verification report.

- [ ] Independent whole-branch review; fix substantive findings and rerun affected checks.
- [ ] Apply additive Postgres migration and deploy authenticated function using available authorized Supabase credentials. Configure Vertex secret server-side; never commit secret contents.
- [ ] Verify unauthenticated denial, authenticated real answer, no-history behavior and idempotent replay against deployed function.
- [ ] Build ARM64 standalone APK, verify signature/assets/no secret, install on Pixel 8 and use real Google account.
- [ ] Exercise Chat beside History, opt-in, text response, evidence/source cards, cancel, reopen/history and offline UI; check tracker launch/regressions.
- [ ] Commit implementation and report exact tests, APK, backend status and later-stage integrations. Do not claim end-to-end success if the backend is not reachable/configured.
