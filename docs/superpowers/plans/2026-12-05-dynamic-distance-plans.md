# Dynamic Distance Plans Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give every adult runner a truthful, adaptive path toward 5K, 10K, 21K, or 42K without numeric entry thresholds.

**Architecture:** A pure distance projection computes a provisional week count from event distance, current pace evidence, and a truthful starting long-run duration (or prescribed 20-minute run/walk). The four candidate generators consume its week targets. Saved results may revise future weeks only after quality checks; past sessions stay immutable. New policy versions and coach packets gate release.

**Tech Stack:** TypeScript, Expo, SQLite, Supabase, Jest.

**Spec:** `docs/coaching-review/dynamic-distance-plan-design-2026-12-05.md`

## Global Constraints

- Build peak ×1.08; every fourth week recovery at 80%; one taper week at 75%; event week last.
- Event-duration target = distance in km × current evidence-derived pace in min/km. Missing pace uses 8:00 min/km for projection only.
- No minimum weekly minutes, longest-run minutes, or comfortable-run minutes. A finish week needs two genuinely available days for easy and long runs; a performance week needs three for easy, controlled quality, and long runs. Missing days should open the availability editor instead of silently dropping a workout.
- No-history first week is a **prescription** of 20-minute run/walk, not historical evidence.
- Full distance target applies to all four goals, including 42K. New outputs remain release-blocked until the coach approves their exact packets.
- Health concerns remain a hold; a skipped run never accelerates future workouts; completed plans are immutable.

## Review Focus

- Extremely slow or fast pace: no infinite or zero-week plan; return a bounded, explicit projection error.
- A fixed event too soon: report incompatible timing; never compress growth.
- Missing GPS, poor GPS, timer-only, or a single anomalous result: no automatic faster pace.
- Corrected/deleted activity: recompute future weeks idempotently without changing completed prescriptions.
- Offline/cloud disagreement: keep one account-owned active revision and never duplicate workouts.

---

### Task 1: Pure distance projection

**Files:** Create `src/domain/coaching/distanceLongRunProjection.ts`; test `tests/domain/distanceLongRunProjection.test.ts`.

**Interfaces:** `projectDistanceLongRuns(input)` accepts event meters, positive current baseline or null, evidence-derived pace or null, optional fixed horizon; returns a provisional week sequence, pace source, target minutes, and phase for every week.

- [ ] Write tests for 5K (20 min at 8:00 → 40-min target), 10K, 21K, 42K, missing pace, recovery, taper, fixed dates, and invalid values.
- [ ] Run tests and confirm failures.
- [ ] Implement the pure calculation with fractional internal peaks and whole-minute display targets.
- [ ] Run focused tests and TypeScript.

### Task 2: Onboarding and assessment without historical entry gates

**Files:** Modify `src/domain/assessment/onboardingRequirements.ts`, `src/domain/assessment/assessFitness.ts`, `src/features/onboarding/questionFlow.ts`; focused tests in `tests/domain` and `tests/features`.

**Interfaces:** A missing history is represented as unknown; it does not become a 20-minute observed run. Safety, objective, goal, start date, and at least one available weekday remain required.

- [ ] Add first-time, returning, and low-history tests for all four goals.
- [ ] Remove numeric history completion requirements and `needs_base_build` eligibility threshold.
- [ ] Keep health hold and honest evidence labels.
- [ ] Run focused tests and TypeScript.

### Task 3: Distance candidate generation

**Files:** Modify `src/domain/coaching/workloadEngine.ts`, `src/domain/coaching/eventDistanceSuccessorPolicy.ts`, `src/application/eventDistanceCandidate.ts`, `src/application/halfMarathonEventCandidate.ts`, `src/application/preparedPlanCandidate.ts`, `src/features/execution/planBlockerRouting.ts`; focused tests.

**Interfaces:** All four goals use Task 1's provisional week sequence. Finish schedules exactly easy and long sessions on two days; performance schedules exactly easy, controlled quality, and long sessions on three days. A true beginner starts the long session at a prescribed 20-minute run/walk and does not receive high-intensity 4x4 work. Each candidate remains `releaseAuthorized: false`.

- [ ] Add candidate matrices for goal × zero/low/established history × insufficient/2/3 days × fixed/flexible event.
- [ ] Wire the projector and remove entry threshold blockers and obsolete card content.
- [ ] Validate schedule, workout steps, final event, and deterministic payloads.
- [ ] Run focused tests and TypeScript.

### Task 4: Evidence-driven future revision

**Files:** Modify outcome/activity application services and plan revision repository; add focused tests.

**Interfaces:** Consume owned, completed GPS/outcome records; accept a pace change only with sufficient quality; create an atomic future-only plan revision with provenance.

- [ ] Test reliable completed, partial, skipped, poor GPS, corrected, deleted, offline, and repeated-sync outcomes.
- [ ] Implement quality screening and future-only recalculation.
- [ ] Refresh Plan after saved results and preserve past/completed sessions.
- [ ] Run focused tests and TypeScript.

### Task 5: Coach packets and release verification

**Files:** Add versioned packet builder and generated artifacts; update coach review presentation; release-gate tests.

- [ ] Generate complete synthetic calendars for all four distances and edge cases directly from current code.
- [ ] Upload immutable packets; verify digest and zero approval on each new version.
- [ ] After coach approval of exact digests, verify the separate publication gate before making any real-user plan active.
- [ ] Run full TypeScript, lint, Jest, Android UI, and `git diff --check`; report any unavailable checks.
