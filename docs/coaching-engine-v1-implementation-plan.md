# Torto coaching engines v1 — approved implementation plan

## Scope

This implementation introduces two independent, pure planning engines:

1. A workload engine selects programme duration, weekly session roles, required versus recommended sessions, recovery weeks, tapering, and calendar-compatible frequency.
2. A pace/intensity engine converts suitable runner evidence into explicit, confidence-labelled pace ranges and structured workout steps. It must return unavailable rather than inventing pace when evidence is insufficient.

The engines compose into prepared plan candidates. They do not authorize production publication, bypass health or interruption holds, alter GPS calculations, or rewrite an existing saved candidate.

## Programme matrix

### Finish objective

- Beginner 5K: preserve the existing true-beginner run/walk policy. A new two-day variant must be independently represented; hard quality work is prohibited for the true-beginner pathway.
- Established 5K: two required endurance-oriented sessions and one recommended quality session.
- 10K: two required sessions (`easy`, `long`) and one recommended quality session. Twelve weeks.
- Half marathon: two required sessions (`easy`, `long`) and one recommended quality session. Add independently authored 14- and 16-week variants; do not stretch the old ten-week multipliers.
- Marathon: three required sessions (`easy`, `quality`, `long`). Add 16- and 18-week variants.

### Improve-performance or target-time objective

- 5K, 10K, half marathon, and marathon require at least three available days.
- Weekly roles are `easy`, `quality`, and `long`.
- The quality role is selected by a versioned intensity policy. Norwegian-inspired 4 x 4 is an eligible quality workout, not a compulsory every-week workout.

## Quality rotation

- At most one demanding session per week in the initial v1 policies.
- Quality rotation may contain controlled steady/threshold work, hills/race-specific intervals, and Norwegian-inspired 4 x 4.
- Recovery and taper weeks reduce or remove demanding work.
- Norwegian-inspired 4 x 4 is four 4-minute work intervals with three 3-minute active recoveries, plus warm-up and cool-down.
- Health holds, unresolved interruption states, first-time true-beginner classification, and insufficient evidence prohibit high-intensity prescription.

## Pace evidence rules

- Numerical training pace requires a suitable recent performance record with valid distance, time, date, performance kind, effort, and evidence quality.
- A target finish time defines goal-event pace only. It does not independently calibrate training pace.
- Unreliable, stale, approximate, normal/easy, conflicting, or incomplete evidence must return a typed unavailable or effort-only result.
- Easy pace does not become faster merely because the week number increases. Pace changes only through a versioned phase policy or new calibration evidence.
- Walking recovery may remain effort-only; the engine must not fabricate walking pace.
- Every numerical pace range carries seconds-per-kilometre bounds, display-ready semantics, calibration provenance, confidence, and policy version.

## Persistence and compatibility

- Preserve assessment fingerprints and all onboarding field identifiers.
- Preserve existing prepared candidates and active plan snapshots.
- Required/recommended status belongs to the workout prescription and prepared-candidate payload; it must not require destructive migration of historical rows.
- Skipping a recommended session is not a missed required workout and must not trigger catch-up load.
- All new policy artifacts remain draft/review-candidate and release-blocked until exact-version coaching authorization exists.

## Verification

- Deterministic unit tests for pace units, evidence gating, target-time separation, structured repeats, recovery/taper behavior, required/recommended semantics, programme duration, and objective/frequency selection.
- Regression tests for onboarding payloads, assessment fingerprints, saved candidates, account isolation, health holds, GPS/history, and current 5K publication boundaries.
