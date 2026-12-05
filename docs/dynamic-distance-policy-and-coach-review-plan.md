# Dynamic distance plans and coach review

## Objective

Offer a starting plan to runners with no prior running time. Derive a projected event window from current repeatable activity and adapt future weeks from logged outcomes. Implement 21K first, then reuse the engine and review workflow for 5K, 10K, and 42K. Existing active plans and completed assignments remain immutable.

## Planning model

1. Separate admission to a training journey from readiness for the goal event. Missing running history is a valid zero baseline. Health concerns retain the existing review hold.
2. Calculate pace only from a matching time/distance pair. `distanceKm = durationSeconds / paceSecondsPerKm`; a missing trustworthy pair produces effort guidance without a numerical estimate. Do not add time to pace or treat a target finish time as evidence.
3. Select a starting stage: walk, run/walk, repeatable easy running, or event preparation. A runner who needs an earlier stage still receives a plan.
4. Use versioned, explicitly draft progression rules for session count, duration change, recovery weeks, interruption/re-entry, and taper. The projected number of weeks is the result of simulating these rules until coach-reviewed readiness criteria are met. It is not a fixed 14/16-week input or a promise.
5. Save the complete current projected plan offline. Recompute only future weeks after a reviewed outcome; preserve prior revisions and completed sessions.
6. A fixed event date is a constraint and a warning when the projected readiness window misses it, never a reason to fabricate a faster progression.

## Coach review workflow

1. Settings opens a separate **Coach policy review** screen. Runner plan review remains separate.
2. A review packet has goal distance, version, source references, exact rule values, formulas, stage transitions, representative generated plans from zero and established baselines, edge cases, test results, and a content digest.
3. The coach may inspect a packet without approving it. Approval records the coach account, exact digest/version, date, scope, and optional notes. An updated rule or packet invalidates the previous approval.
4. The server verifies the coach role; a runner cannot grant themselves that role or approve with a client-side toggle. Until an account is assigned the coach role, the approval action remains unavailable.
5. A coach review record alone does not bypass existing signed release and publication checks. Release authorization must be linked to the approved digest and verified independently.

## Sequential implementation

1. Create the review screen shell and Settings route, with truthful draft/pending status for all distances and distinct 21K packet access.
2. Implement a pure 21K dynamic projection with no minimum prior running threshold and explicit draft policy constants. Unit-test zero, run/walk, established, missing pace, fixed date, and stalled progress.
3. Add 21K feedback/revision logic and offline persistence without changing completed workouts.
4. Add packet generation and a server-owned coach-role/approval record. Test cross-account and non-coach denial, exact digest binding, and reapproval after changes.
5. Integrate approved 21K rules with the existing publication gate; verify real device, offline, account restore, and logged-result return.
6. Extend the distance configuration and coach packets to 5K, 10K, and 42K one at a time. Beginner 5K retains its distinct run/walk content; all distances share evidence, review, revision, and authorization infrastructure.

OpenCode free models make each scoped code change. Codex reviews the diff and runs focused verification before giving the next subpart. Do not label a policy approved or release it to runners from a client-only action.

## Current implementation checkpoint

- Settings has a separate coach policy review route. The screen reads server-owned packets and approvals, shows pending status when no packet exists, and offers the exact-digest approval action only to an account with the server-assigned coach role.
- The Supabase migration is applied under version `20261205112957`; the designated coach account is assigned. Authenticated clients have read access but no direct write privilege on the review tables. A simulated non-coach approval was rejected by the RPC.
- A pure, draft 21K distance-coverage projection is isolated in `dynamicHalfMarathonProjection.ts`. It does not feed active plan generation. It is a prototype for review, not a complete coaching policy: session scheduling, safe stage transitions, outcome adaptation, taper, and publication integration remain open.
- No review packet has been published and no approval has been recorded. The coach screen correctly shows pending status. The current active generator and its entry thresholds remain unchanged.
- TypeScript passes. The local Jest installation currently fails to resolve `jest-expo`; focused projection examples were executed directly with Node. Device UI and signed release checks remain unverified.
