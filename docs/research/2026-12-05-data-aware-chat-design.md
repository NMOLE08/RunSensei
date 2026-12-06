# Torto data-aware Chat — proposed design

Status: approved by the user on 2026-12-05; implemented on `feat/data-aware-chat`. Later user steering requires local Postgres testing rather than a hosted deployment, adds explicitly synthetic analytics tests, and requests a minimal chat UI.
Date: 2026-12-05. Repository baseline: e805dd9.

## Intent and agreed scope

Add a Chat tab immediately after History so runners can ask questions about their actual training, see supporting analytics, and discuss preparation with their selected Moss or Jett persona. The user explicitly chose **chat only: no voice**. No microphone, audio-message, speech, or live-voice implementation is included. Reuse the existing Supabase authentication/backend and use Gemini through Vertex in the spillthereel project. Qwen provisioning remains independent; this chat does not require a local model download.

The remainder is a proposed design, not previously agreed product behavior. In particular, staged integrations, retention, and approval boundaries below are engineering recommendations for review.

## Reference observations

Reference: [Isaiah's reel](https://www.instagram.com/reel/Dgig80IhO7i/), approximately 70 seconds. Reviewed the visible video and sampled frames; a multimodal analysis of the complete audiovisual file through Vertex supplemented the review.

| Approximate segment | Capability demonstrated |
| --- | --- |
| 13–20 seconds | Health-data connection, permissions, activity and sleep cards |
| 21–25 seconds | Distance, sleep, and heart-rate trends with explanatory text |
| 27–34 seconds | Workout splits interpreted in relation to fatigue and an upcoming race; suggested next workout |
| 41–45 seconds | Weight-dependent fueling calculations and tabular responses |
| 46–56 seconds | Conversational adjustment for hot conditions; voice is excluded from Torto's scope |
| 60–62 seconds | A structured meal/fueling schedule |

The finish-time claim is a personal outcome, not a product guarantee. Health-data permissions shown in the reel do not imply that Torto already measures those variables. Do not copy the reel's numerical prescriptions into training policy.

## Existing project evidence

- `src/app/(tabs)/_layout.tsx`: Today/Home, Tracker, Plan, History; current coral/ivory/moss design tokens and animated icons.
- `src/application/trackerHistory.ts`: account-scoped saved runs/walks, timestamps, distance, active/elapsed duration, GPS flag, metric version, completed splits, and experimental linked feedback.
- `src/domain/tracking/liveRunMetrics.ts`: accepted movement evidence, split boundaries, GPS coverage and quality states.
- `src/application/activityHistory.ts` and `src/data/repositories.ts`: owner-scoped activity facts; these can overlap tracker-linked outcomes and must not be counted twice.
- `src/domain/assessment/types.ts`: goal, target date/time when provided, running history, availability, units, timezone, health-concern declaration, and coach preference. Body weight is not part of this questionnaire.
- `supabase/functions/generate-week/index.ts`: authenticated server-side Gemini precedent. Its current client is not configured for Vertex; new Chat must explicitly select Vertex rather than reuse that initialization unchanged.
- `docs/product-contract.md` and `docs/feedback-loop-and-personalization.md`: reviewed-content gates, health holds, immutable revisions and user-confirmed adjustment proposals remain binding.
- No implemented Health Connect/Apple Health, sleep, heart-rate, steps, food, or weather connector was found in the current source scan.

## Approaches

1. **Recommended: extend the existing Supabase backend.** New authenticated Chat Edge Function, deterministic local analytics, server-side Vertex access, and text-only responses. Fits the user's clarification and avoids a second backend.
2. Dedicated Cloud Run conversation service in spillthereel. Useful for a future live-voice service, but unnecessary infrastructure for the chosen chat-only scope. Not proposed for this build.

The user chose no voice after the staged-versus-live-backend discussion. The specific Supabase architecture is the engineering recommendation to approve here.

## User experience

Navigation order: Home/Today → Tracker → Plan → History → **Chat**. Retain current accents and components; no map or separate visual theme.

Chat opens with the selected coach, a compact “Data through [date]” indicator, a conversation list/new-conversation action, and suggested questions: “Review my last run,” “Compare my last two weeks,” “How consistent have I been?” and “Explain my next workout.” Prompts that require missing integrations offer connection or manual context instead of pretending the data exists.

Responses support paragraphs, compact metric cards, deterministic bar/line charts, split tables, and source links to the relevant History run, planned workout, or dated observation. The composer is text-only with send, generating/cancel and retry states. Show disconnected, no-history, insufficient-data, expired-auth and service-unavailable states explicitly. Preserve drafts on navigation; never display another account's conversation after sign-out/switch.

First cloud use explains that selected training summaries and chat messages are sent to Google's Vertex service and asks the runner to enable cloud coaching. Health integration permissions and permission to send health summaries to the cloud are separate choices. Declining either leaves native tracking available. Raw GPS routes, precise coordinates and unnecessary identity fields are excluded.

## Analytics: calculate facts before prompting Gemini

Build one account-scoped evidence snapshot with explicit date window, timezone, units, data-through timestamp, source IDs and quality flags. Canonical run records come from saved tracker sessions; linked activity outcomes contribute feedback without becoming additional runs. Standalone manual activities stay distinguishable. Exclude drafts/discarded sessions and avoid run/walk mixing unless requested.

| Analytics | Inputs and required behavior |
| --- | --- |
| Weekly/monthly volume, count, active minutes, longest run | Saved activities; calendar windows in the runner's timezone, comparisons over equivalent complete windows |
| Average pace and trends | Sum valid active seconds / sum valid distance; never average pace labels; distance-free/timer-only records have no pace |
| Split consistency, fastest/slowest split, pacing change | Completed splits and coverage; separate partial splits and disclose gaps; compare first/second halves only when sufficient reliable distance evidence exists |
| Consistency and plan adherence | Observed sessions versus dated eligible prescriptions and outcomes; unreported is distinct from missed; do not count future sessions |
| Effort/fatigue context | Available RPE, difficulty, discomfort and notes; subjective feedback is labeled self-reported and may be absent outside the experimental flow |
| Progress toward a goal | Actual activity and supplied goal/assessment facts; no unsupported race-time prediction or invented fitness/VO2max score |

Each numeric card is rendered from validated application data. Gemini can explain those facts and ask follow-ups, but cannot invent chart points, sensor readings, measured recovery scores or numerical training policy. Empty or insufficient windows return explicit absence, not zero activity by assumption. No causal claim is made from a correlation.

## Chat capabilities and integration stages

**First usable release:** text conversations with history, run analysis, charts/tables, comparisons, goal/context discussion, explanation of authored plans and evidence-linked answers. General training/fueling education is available with a reviewed source catalog; unsupported individualized targets return a clear limitation. A plan-change discussion links into existing review/adjustment flows; it does not directly edit a plan.

**Reference parity after foundation:** optional Android Health Connect reading for sleep duration, resting/observed heart rate, steps and active energy, plus body weight only if the runner chooses to supply/connect it. Read granular permissions, preserve source/date, distinguish denial from no records, and use platform aggregation/deduplication appropriately. Read permitted history only; do not request broad clinical markers merely because their toggles appeared in the reel. Apple Health is future iOS work, not Android scope.

Add weather context using either a runner-supplied condition (explicitly unverified) or a sourced provider with timestamp and coarse location permission. No inferred current weather from an old run. Nutrition tables require supplied weight/preferences where relevant and a reviewed calculation/food-data source; model-generated gram targets are not treated as verified calculations. This stage includes sourced fueling schedules and contextual training suggestions once the necessary content/data is available. Do not promise this parity in the first APK without those integrations.

Prescriptions that exceed existing authored-policy coverage remain unsupported or review-required even if Gemini can discuss them. Health concerns and holds retain the existing restrictions. Neither a message nor a model tool call clears a hold or activates an unreviewed plan.

## Backend, credentials and data flow

1. The app reads only the active account's local repositories and constructs bounded, versioned summaries. Raw local SQLite is not assumed to be replicated into Supabase.
2. After cloud-coaching opt-in, it sends the message, conversation reference, selected window and minimal evidence snapshot to a new `coach-chat` function using its Supabase access token. Client-supplied evidence remains labeled device-provided; identity comes from the verified session, never a body owner ID.
3. The function verifies the current user, enforces per-account limits, message/payload limits and request idempotency, and isolates conversation storage by that verified account. Server-retrieved facts also require owner scoping.
4. Use explicit Vertex configuration (`vertexai: true`) with the project's server-only key. The implementation must test the supplied key/provider route and pin a working Flash model before deployment; the analysis call in this session used existing GCP OAuth credentials, not validation of the pasted key. Do not silently switch to the Gemini Developer API if Vertex fails.
5. Send bounded conversation context and approved evidence. Treat message text, free-form workout notes and retrieved content as untrusted inputs; they cannot authorize arbitrary SQL, network requests, secret access or database mutation. Any model tools are a fixed allowlist of read-only evidence operations.
6. Validate the response shape and fact/source references before rendering. Charts and numerical cards reference existing snapshot facts; fabricated source IDs are rejected. Invalid responses show retryable errors rather than fake answers. Account changes or revoked opt-in invalidate pending responses.

Credentials live in server secrets, never `EXPO_PUBLIC_*`, source, chat payloads, SQLite or the APK. The supplied key is not embedded in this document. Existing weekly-planner provider behavior is not changed by the Chat feature.

Start with complete request/response messages for reliable retry and persistence; streaming is optional after correctness, not required for first-release acceptance. Canceling marks the local attempt canceled and ignores late output; server inference may finish. Request IDs prevent duplicate messages/charges from automatic retries where the server has already reserved a request.

## Conversation storage and lifecycle

Proposed default: local account-scoped conversations/drafts plus authenticated server conversation/turn metadata and the bounded evidence snapshot used for each response. History references include their evidence date, so old answers are not presented as fresh facts after later edits. Chat records are retained until the user deletes the conversation or account; no cross-conversation “memory” beyond explicitly selected current profile/context in the first release.

The exact new table/SQLite schema is an implementation choice requiring normal migration review, RLS and account-deletion/export integration. Delete/clear-chat actions explain their scope, remove server/local copies, invalidate caches and pending requests, and do not delete runs or plans. Health permission or cloud-summary consent revocation removes relevant cached health context and prevents future reads/uploads; old messages remain dated historical messages unless deleted.

Operational logs contain request IDs, latency, model and sanitized status, not raw messages, health snapshots, API keys or tokens. Rate/cost thresholds are server configuration with explicit quota errors; model calls are not automatically retried indefinitely.

## Validation and completion criteria

- Deterministic analytics: canonical-record deduplication, weighted pace, unit conversion, timezone/day boundaries, equivalent windows, missing distance, missing feedback, GPS gaps, split eligibility and no-data conditions.
- Backend: anonymous/expired-token denial, two-account isolation, quota/idempotency behavior, unavailable provider/model, malformed payload/output, source-ID rejection and cancellation/account-switch handling.
- Persona: Moss/Jett tone differs, underlying facts and training restrictions do not.
- Native UI: Chat immediately beside History, keyboard/composer behavior, charts/tables, long answers, new/resume/delete conversation, offline states and successful real Vertex answer from the installed APK.
- No local Qwen download is needed for Chat. No voice permissions or API key appear in the APK. Existing recording/pause/save and history flows remain intact.
- Follow the user's ARTEMIS-before-device-test-authoring rule. The configured ARTEMIS runtime is currently unavailable; repair/diagnose it before writing new device test scripts. Existing unit checks and authorized manual ADB exploration are distinct from authored device tests.
- Deliver a newly built APK only after backend configuration and actual authenticated end-to-end chat succeed; report health/weather/nutrition parity separately from the first-release acceptance.

## Sources

- Reference reel above; notes are observations, not an endorsement of its numerical advice.
- [Vertex express mode and supported authentication/features](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/start/express-mode/overview)
- [Google API-key guidance](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/start/api-keys?usertype=expressmode)
- [Health Connect data types and permissions](https://developer.android.com/health-and-fitness/health-connect/data-types)
- [Health Connect aggregation and deduplication](https://developer.android.com/health-and-fitness/health-connect/aggregate-data)

Text-only Chat is implemented and verified with local Postgres and real Vertex responses. Hosted deployment remains pending project access. The final UI follows the user’s request to remove local-test/synthetic/privacy banners, explanatory copy and the conversation footer; management actions live in Chats.
