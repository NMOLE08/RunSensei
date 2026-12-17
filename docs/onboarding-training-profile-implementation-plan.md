# Onboarding and Training Profile implementation plan

Status: implementation plan, 3 December 2026. This plan starts from the current uncommitted onboarding split. Do not overwrite or discard those edits.

## Product decision

Initial setup collects facts needed to evaluate the selected goal and to produce honest personalized guidance. Optional detail moves to a reusable Training Profile editor. Moss/Jett selection and introduction remain the final initial onboarding step. The coach changes presentation, not training decisions.

The initial flow must remain completable when a runner is ineligible for a plan. It must show the actual blocker or research status after assessment rather than imply that every completed account has an active plan. Existing completed accounts remain completed.

## Field ownership

| Initial setup | Conditional initial setup | Training Profile |
| --- | --- | --- |
| Goal family, finish/improve objective, start date, fixed-date choice, available weekdays, recent interruption, health concern, preferred frequency, assessment review, coach choice and intro | Event date when fixed; first 5K adult/walking/experience answers; current training context and repeatable capacity for established runners; weekly minutes and distance for established numerical pace; current-capacity confirmation only for currently training event runners | Target finish time, consistency, observed frequency, history lookback, running style, talk test, usual effort, longest-session distance, completed performance and context, preferred long-workout day, unavailable dates, display units and timezone, research foundation settings |

Preferred frequency is an initial planner input even when its default is technically usable. A true beginner 5K need not invent running history and receives effort or run/walk guidance unless reliable pace evidence exists. For established runners, weekly minutes and weekly distance form the required numerical pace pair. Target finish time provides goal pace only. Keep explicit health and interruption answers in setup.

## Invariants

- Preserve `FitnessAssessmentDraft` schema version 8 and field identifiers; use the same local draft and remote answer payload in both flows.
- Preserve existing SQLite migrations, account ownership, historical plans, GPS records and authorization gates.
- Editing optional answers may invalidate dependent assessment or plan evidence through existing fingerprint rules; it must not silently activate or rewrite a plan.
- A failed local save, remote save or assessment creation must not advance completion or navigate away as though the save succeeded.
- A focused Plan blocker must open the exact field in the correct flow and return to Plan after a successful save.
- Optional Training Profile answers must never become a new onboarding completion gate.
- No model-generated or draft plan becomes an authorized active plan as a side effect of this UI change.

## Ordered coding slices for OpenCode free mode

Each slice is a separate OpenCode coding task. Inspect the current diff before editing, keep the slice narrow, and report changed files and commands. The supervising agent reviews the diff and runs the focused checks before assigning the next slice.

### 1. Audit and stabilize the existing split

Inspect `questionFlow.ts`, `onboardingRequirements.ts`, `[step].tsx`, Profile, and the current tests. Reconcile screen order and pathway requirements with the table above. Keep coach as the last initial screen. Ensure all fields that are truly required are reachable for every supported goal, including habit, returning runners and first-time runners. Do not change persistence in this slice.

Verification: screen-order and requirement tests for beginner 5K, established 5K, 10K, half marathon, marathon and habit; no optional profile screen in initial setup.

### 2. Reusable question content and Training Profile navigation

Extract question bodies and controls from the route file into reusable feature components while preserving field labels, values, validation, accessibility and focus behavior. Use them from both flows. Make Profile entry, Back, Save, restart restoration and return navigation work. Do not introduce a second profile data model.

Verification: focused navigation/component tests for optional sections, Back, draft restoration and values; inspect the route diff for lost controls.

### 3. Pathway validation and numerical pace evidence

Make initial completion requirements explicit and pathway aware. Require a real time and distance pair for established numerical pace; keep true beginner 5K free of fabricated history. Keep objective separate from optional target time. Check the assessment and candidate consumers for contradictions, especially unknown/returning context, health hold, missing evidence and a plan blocker linking to a profile field.

Verification: domain tests covering all goals, missing data, no fabricated pace, goal pace isolation, and unchanged algorithm inputs for identical saved answers.

### 4. Persistence and completion boundary

Keep coach completion as the final step. Verify local draft save, assessment creation, remote answer save and final authenticated completion ordering. Fix any path that navigates or marks complete after a failed operation. Preserve completed accounts and remote answer serialization. Keep optional edits available after completion and avoid changing the completion RPC unless a proven contract issue requires it.

Verification: injected failure tests for each write boundary, local/remote restoration, completed-account edit access and exact serialized answers.

### 5. Plan blocker routing and polish

Route every missing required fact to its actual initial question, and optional plan-specific facts to Training Profile with correct return behavior. Add the post-completion Training Profile invitation and persistent Profile action. Check labels and messages for honest plan availability and accessibility.

Verification: blocker route tests, focused UI tests and source review of the success/failure paths.

### 6. Final integration verification and corrections

Run TypeScript, ESLint, focused and full Jest, and whitespace/diff checks in a working dependency installation. Resolve failures caused by this work through another narrow OpenCode slice, then rerun relevant checks. Review the final diff for schema changes, data loss, accidental line-ending churn, and release-gate changes. Device checks are separate: Android account creation, each goal path, save/restart, Profile editing, offline recovery, and plan blocker links.

## Acceptance

The work is done when setup asks only for the listed critical facts, all optional facts are reachable and saved in Training Profile, coach remains last, each supported goal completes or presents a truthful blocker, failed persistence never reports success, existing account and plan records remain intact, and automated checks pass. Physical Android behavior must be reported separately from automated verification.
