# Dynamic distance plans: implementation design

## Status on 6 December 2026

The draft generator now applies the 8% build, fourth-week 80% recovery, and 75% taper to all four distances. It uses a 20-minute prescribed long run/walk when history is absent and rejects fixed events that are too soon. The weekly workout structure is two sessions for a finish goal (easy and long) and three for a performance goal (easy, controlled quality, and long), including the starting stage; the runner must select two or three genuinely available days respectively. A later fixed event keeps the additional weeks near the baseline before the build. Historical pace and longest-run evidence from a returning runner are ignored unless current capacity was confirmed. The first-time examples project 16, 28, 40, and 52 weeks at the labeled 8:00 min/km fallback for 5K, 10K, 21K, and 42K respectively.

The earlier v4 packets are superseded by the corrected two- and three-session calendars. New v4.1 packets for all four distances have been uploaded for exact coach review; each has zero approvals as of the latest server check. Existing active plans are untouched. Saved v4.0 draft calendars are regenerated when safe so they do not keep showing the missing easy/quality sessions. A pure draft selector for pace evidence from two consistent, recent, completed GPS easy runs now exists, with correction and health-flag filtering. It is not yet connected to the planner or coach-approved as an adaptation rule. Atomic future-only plan revisions remain unfinished. Jest and ESLint are blocked by installed dependency resolution errors; relevant pure tests can run under Bun. Native-dependent integration and Android UI tests remain unverified.

## Goal

Every adult runner can choose 5K, 10K, 21K, or 42K without a minimum weekly-running, longest-run, comfortable-run, or training-day **entry threshold**. A missing history starts a foundation/run-walk stage; it never creates fictional running evidence. Health concerns still hold the plan for review. The plan length and long-run progression derive from current capacity, pace evidence, the selected event distance, and coach-reviewed distance-specific limits.

## Current system

- Onboarding requires weekly minutes, weekly distance, longest session, and comfortable-running duration for most event goals. The first-time pathway is special-cased only for 5K.
- `eventDistanceCandidate.ts` and `halfMarathonEventCandidate.ts` enforce entry thresholds. `workloadEngine.ts` chooses fixed programme lengths for 5K, 21K, and 42K; 10K has a separate draft duration projection.
- Existing 5K, 10K, 21K, and 42K review packets have one approval each. Their approvals are tied to exact packet digests and cover the prior outputs only. Candidate calendars remain research-only and are not publication-authorized.
- Recorded outcomes include duration, distance, source, effort, concern flags, and session resolution. GPS recordings are saved separately. The prepared calendar is intentionally reused until explicitly rebuilt, so outcome-driven revision needs a new atomic revision path.

## Proposed data flow

```mermaid
flowchart LR
  A[Onboarding goal, availability, current capacity] --> B[Evidence normalization]
  C[Saved GPS and workout check-ins] --> B
  B --> D[Pace confidence and starting long-run duration]
  D --> E[Distance-specific progression policy]
  E --> F[Week count, cutbacks, taper, session targets]
  F --> G[Calendar scheduling and validation]
  G --> H[Offline active plan and cloud backup]
  C --> I[Outcome review and future-week revision]
  I --> E
```

The race-duration estimate is `goal kilometres × current evidence-derived seconds per kilometre ÷ 60`. A fallback pace is explicitly labeled and used only for *duration projection*, never shown as a personalized training pace. The initial end week is provisional: after a completed run supplies reliable new pace evidence, recompute the remaining target and future weeks from that evidence. Do not assume a pace improvement before it is observed. The first training week uses a truthful longest recent session when one exists. A first-time runner begins with an authored foundation/run-walk session and establishes a measured baseline from completed work.

The runner confirmed the coach's proposed progression: each successive build peak grows by 8%, every fourth week is 80% of the previous peak for recovery, and one 75% taper week precedes the event. The runner wants the longest training run to reach the full event distance at the runner's *updated, observed* pace, including 42K. This can prescribe a very long marathon training run; the new exact calendars require explicit coach review before release. A fixed event too soon for the resulting progression returns an honest preparation status, not an accelerated calendar.

Pace updates use reviewed outcome evidence. A faster or slower observed pace can shorten or lengthen the provisional horizon; it must never rewrite completed workouts. Skips and GPS-poor recordings do not make pace faster. Corrections supersede earlier results. Only future unpublished/uncompleted sessions may change; completed workouts, past prescriptions, and the audit trail remain intact. A runner sees what changed and why.

## Implementation slices

1. **Policy specification and test matrix.** Record coach-reviewed growth, cutback, taper, long-run caps, starting-stage rules, outcome-quality rule, and version per distance. Build fixtures for zero history, 20-minute baseline at 8:00 min/km, faster/slower evidence, low availability, fixed events, skips, and health holds.
2. **Pure projection engine.** Produce deterministic week counts and duration targets with no UI, database, or clock. Keep distance-specific parameters separate; reject invalid inputs and non-converging calculations.
3. **Onboarding and assessment.** Collect goal, safety, availability, and truthful capacity. Make missing historical distance/time optional for first-time and returning runners. Preserve current draft fields and migration behavior.
4. **All-distance candidate generation.** Replace entry thresholds with foundation-to-event staging, connect pace evidence and projection to 5K/10K/21K/42K workouts, and validate the complete scheduled calendar. One genuinely available day still permits a suitable one-day foundation plan; additional session roles depend on available days.
5. **Outcome-driven revisions.** Read owned saved activities and outcomes, evaluate evidence quality, and atomically revise only future sessions. Support offline use, later Supabase sync, idempotency, and correction replay.
6. **Coach review and release.** Generate immutable packets from the new code for all four distances, include full calendars and edge-case examples, upload them as new versions, obtain approval of each exact digest, then test the separate publication gate. Remove the obsolete Entry thresholds card after the gates have actually gone.
7. **Verification.** Run TypeScript, focused unit/integration tests, full suite, lint, narrow Android UI checks, and a review of all four packet hashes. Verify old active plans remain stable and the new version is selected only through an explicit migration/rebuild decision.

## Parameters needed before workout targets can be implemented

- The coach's precise reliability criteria for pace changes after completed GPS runs, and the maximum change from one revision, still need explicit review. Until then, keep pace adaptation evidence-driven and conservative.
- A runner with no valid longest-run duration starts with a 20-minute **prescribed** run/walk session; this is not represented as historical evidence.

The screenshot and current approvals do not contain these new numbers. The new workouts will remain drafts until the coach reviews the generated outputs.
