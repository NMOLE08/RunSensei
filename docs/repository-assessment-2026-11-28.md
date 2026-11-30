# Torto repository context and completion assessment

Assessment date: 28 November 2026. Repository: https://github.com/NMOLE08/RunSensei. Branch: `main`. Assessed commit: `80ecb5af9d77829aa42bd976eab527e9aa68fa6a` (`fix: persist prepared plans and remove obsolete test tools`).

Torto is an Android-first running app with a substantial local tracker, account-owned SQLite storage, and extensive deterministic coaching research infrastructure. It is an internal alpha, not a completed public coaching product. The latest commit adds durable prepared calendars for several distance goals; those calendars remain distinct from authorized active plans.

## Product identity and current user flow

The app is **Torto**. **Sensei** names the coaching experience. **Moss** and **Jett** are presentation personas for the same coaching decisions. Legacy identifiers deliberately remain `aisensei`, `com.aisensei.app`, `aisensei://`, and `aisensei.db` for compatibility. Package/app version is `0.1.0`.

The current startup flow is Google/Supabase sign-in → account bootstrap → required onboarding → Run, Plan, and History. Completed users can edit onboarding. Cached completed onboarding supports an explicit offline continuation path when account refresh fails. The tracker-first configuration does **not** bypass authentication: `src/app/_layout.tsx` always wraps navigation in `AuthProvider` and `AuthBoundary`, and `trackerIdentity.ts` requires an authenticated account.

This supersedes the guest-first behavior described in the older `project-context.md`. Initial account setup and Google OAuth still depend on deployed services and their configuration; local workout storage is not a complete cloud-sync implementation.

## Architecture and important entry points

The checkout contains 640 tracked files, including 271 source TypeScript/TSX files, 150 Jest test files, and 67 files under `docs/` at the assessed commit.

| Layer | Responsibility | Read first |
| --- | --- | --- |
| Routes | Expo Router navigation and screen composition | `src/app/_layout.tsx`, `src/app/(tabs)/`, `src/app/onboarding/[step].tsx`, `src/app/run.tsx` |
| Feature UI | Onboarding, tracker, execution, research calendars, auth and coaches | `src/features/auth/`, `src/features/tracker/`, `src/features/execution/`, `src/features/onboarding/` |
| Application | Tracking lifecycle, evidence assembly, candidate resolution, publication and feedback transactions | `src/application/workoutTracker.ts`, `backgroundGpsTask.ts`, `planAvailability.ts`, `preparedPlanCandidate.ts`, `currentBeginner5kPublication.ts`, `recordSessionOutcome.ts` |
| Domain | Pure calendar, assessment, workload, scheduling, validation, research and tracking algorithms | `src/domain/assessment/`, `planning/`, `training/`, `tracking/`, `coaching/` |
| Data | Local SQLite adapter, repositories and ordered additive migrations | `src/data/expoSqliteDatabase.ts`, `migrations.ts`, `repositories.ts`, `preparedPlanCandidateRepository.ts` |
| Services | Supabase auth/accounts, reminders, speech, release authorization and gated Strava calls | `src/services/` |
| Local AI | Model provisioning, runtime, profile building, generation and independent validation | `src/ai/runtime/LocalModelManager.ts`, `ExpoQwenAdapters.ts`, `src/ai/services/`, `src/ai/modelManifest.ts` |
| Policy artifacts | Versioned draft training rules and independent Python validators | `PolicyPack/`, `docs/coaching-review/` |
| Native | Checked-in Android app and custom release-signature crypto module | `android/`, `modules/torto-release-crypto/` |
| Backend | Account/onboarding SQL, account deletion and retired cloud planner | `supabase/migrations/`, `supabase/functions/` |

The stack is Expo 58.0.17, React Native 0.88.0, React 19.3.0, Expo Router, strict TypeScript, pnpm, ESLint and Jest Expo. Native capabilities include SQLite, background location, TaskManager, SecureStore, notifications, speech/audio and `llama.rn` 0.13.0-rc.6. Only Android native sources are checked in; iOS requires generation/build and acceptance work.

SQLite is the durable plan/workout store. Migration **29** adds prepared plan candidates; earlier migrations cover tracking metrics, active GPS bindings, guided progress/cue receipts, research evidence and pathway selection. GPS/publication operations can use an isolated exclusive transaction connection. Preserve old assignment snapshots and metric versions rather than rewriting history after algorithm or policy changes.

## Completion by capability

| Capability | What exists | Remaining acceptance or blocker |
| --- | --- | --- |
| Outdoor run/walk tracking | Start, acquisition, pause/resume, finish/discard, recovery, persisted samples and active-time segments | Measured outdoor accuracy and Android lifecycle acceptance |
| Metrics and History | Distance, active time, pace/quality states, kilometre splits, persisted evidence, local results and diagnostics | Field reliability, interruption/process-death behavior, consistency across native delivery and History |
| Accounts | Google OAuth, callback handling, SecureStore tokens, account ownership, onboarding cache, export/delete paths | Live backend migration/deployment, two-account isolation, OAuth and deletion acceptance on current builds |
| Onboarding | Persisted progressive questions, goal-aware requirements, running/performance/evidence inputs, calendar availability and mentor selection | Device usability/accessibility and full supported-cohort acceptance |
| Beginner 5K | Pathway evaluation, deterministic previews, foundation blocks, evidence confirmation, reassessment, guarded initial publication | Exact-version cryptographic authorization and approved progression/adaptation policy |
| Half marathon | Explicit foundation/event intent, return-readiness checks, calendar-only draft simulation and durable prepared candidate | Draft research status; no authorized production pathway |
| 10K | New 12-week conservative event candidate and prepared calendar persistence | Policy is `under_review`, `releaseAuthorized: false`; no public activation |
| Marathon | New 18-week conservative event candidate and prepared calendar persistence | Same release gate; not a completed production marathon coach |
| Guided workouts | Persisted phases/progress, shared tracker, cue preferences and delivery receipts, generic device TTS | `productionEligible: false`; background/audio/device acceptance and offline TTS availability |
| Feedback and revision | Actuals separate from prescriptions, invalidation, stale proposal guards, immutable revisions, reminder refresh | One authorized coaching lifecycle verified end to end on Android |
| Mentors | Moss/Jett selection, assets, intro audio, lip-sync/playback and developer lab | Full conversational relationship/story system; reviewed transcripts and accessibility |
| Local AI | Resumable pinned ~1.28 GB model download, hash verification, CPU inference, strict JSON and independently validated weekly proposals | Reviewed runtime content; broader device memory, thermal/battery and iOS validation |
| Strava | Disabled/default UI, development mock, gateway contracts | Required server functions are absent from this checkout; viewing and personalization hard-disabled |
| Notifications | Local scheduling/reconciliation services | Complete device delivery, permission and navigation acceptance |
| Commercial launch | Engineering groundwork | Billing, support operations, approved legal/policy material, integrations and release validation |

### Latest commit behavior worth preserving

`preparedPlanCandidate.ts` resolves an authorized active plan first, then a matching saved account-owned candidate, then fresh generation/validation/persistence, otherwise an explicit blocker. Candidate identity includes goal family, objective and pathway.

- Saved calendars retain their original dates after time passes or the repository is reopened.
- Profile changes mark the stored candidate stale; they do not silently replace or hide it.
- A new health signal leaves the old calendar inspectable with hold metadata, while blocking fresh generation/regeneration and activation.
- Explicit regeneration supersedes the old candidate; account boundaries, concurrent-write conflicts and storage failures are handled explicitly.
- `publicationAuthorized` is always `false` for prepared candidates. Research calendar persistence is not production plan publication.
- The commit also removes obsolete diagnostic/test tools and updates tracked-outcome handling. Its tests named `OnDevice` are mocked Jest tests, not physical-device evidence.

The preceding November 21–22 commits improved goal-specific onboarding, normalized coaching evidence, half-marathon pathway selection, calendar-only scheduling, preview routing and validation recovery.

## Production gates and invariants

`src/config/policyAuthorization.ts` ships with no authorization endpoint or trust roots. `internalCoachingReview.ts` records a stated beginner-5K review, but its content hash and signature are null and `cryptographicallyVerified` is false. This metadata cannot authorize release. `verifyPolicyRelease.ts` checks signer trust, signature, exact artifact digest, scope, application/channel, expiry and revocation. The bundled multi-distance registry is empty; 10K/marathon candidates are explicitly under review.

Keep these distinctions intact:

- Research preview, saved prepared calendar, demo plan and verified active plan are different states.
- Unknown running evidence is not a confirmed zero-running week. Historical capability is not current capability.
- Health holds prevent training actions; mentor personality and AI output cannot override them.
- Prescriptions and actual activity are separate records. Do not fabricate distance, pace, duration or evidence.
- Production weekly generation is limited to a seven-day window; multiweek research calendars do not authorize future production prescriptions.
- AI proposals require deterministic validation and exact reviewed policy; unavailable generation must not silently fall back to a demo.
- Strava provenance is excluded from current model/planning input.
- Preserve account ownership, immutable policy/version references, stored revisions and legacy metric evidence.

## Evidence conflicts and unresolved risks

**Fresh-clone build blocker.** No files under `artifacts/` are tracked, yet `src/domain/jettLipSync.ts` and `mossLipSync.ts` import timing JSON there. `src/features/coaches/mascotAssets.ts` and the Jett developer assets also statically require frames/audio under those directories. Both TypeScript and ESLint report the missing timing imports. Restore the original artifacts or establish a reproducible generation step before claiming a clean checkout can typecheck or bundle. Bundled raw images/recordings and processing scripts exist, but this assessment did not generate substitute timing data or alter application code.

**Documentation age matters.** `current-project-status.md` is dated November 20 and describes a Windows workspace that included uncommitted files. `project-context.md` and `next-version-progress.md` are older and include superseded guest/auth and dependency statements. Use current code and commit history for runtime behavior; use dated reports for their original evidence scope.

**Qwen has historical physical evidence.** `qwen-personalized-planner-progress.md` records successful model download/hash verification, initialization and schema-valid inference, including offline inference, on one arm64 Android phone on October 31. This is stronger than older summaries saying the model was never downloaded. It does not demonstrate authorized real workout generation or compatibility across devices. It was not repeated during this assessment.

**GPS still needs acceptance.** The November 14 lifecycle acceptance review records concurrency, compensation and auth recovery findings. Current code contains later fixes for several of those cases, including same-account cleanup retries; do not treat every historical finding as an open defect without reproducing it. However, the Expo callback has no immutable originating Torto session/generation token, and the documented delayed native-callback attribution limitation remains material. Real Android ordering and measured-route tests are still necessary. Metric V4 is an isolated research prototype; do not promote it based on its filename or passing tests.

**Known research issue.** `system-d-time-window-known-issue.md` documents the older v0.4 evaluator comparing a longest session and weekly total without proving matching observation windows. Comparability support exists separately. Resolve this through an explicitly versioned policy decision rather than silently changing historical rules.

**Release automation is absent in this snapshot.** GitHub returned no issues/PRs from the all-state issue listing, no Actions runs and no releases. Consequently there is no tracked backlog or remote CI/release result establishing overall completion. A percentage would be speculative. The November 20 document's blueprint percentages are historical estimates against a blueprint outside this checkout, not an audited completion metric.

## Verification for this checkout

The four existing Python validators passed on this machine:

```text
python3 PolicyPack/validate_policy_pack.py
python3 PolicyPack/foundation/validate_foundation.py
python3 PolicyPack/foundation/validate_reassessment.py
python3 PolicyPack/foundation/validate_starting_workload_comparison.py
```

These establish draft-contract consistency, arithmetic/scheduling and locked release restrictions, not coaching validity.

`pnpm install --frozen-lockfile --ignore-scripts` ended with a registry-download timeout after substantial progress. The lockfile was accepted; dependency installation was incomplete. Direct local CLI invocations avoided pnpm's automatic reinstall behavior and produced these results:

| Check | Result | Interpretation |
| --- | --- | --- |
| TypeScript `tsc --noEmit` | Failed | Confirmed missing mascot timing JSON; also missing/unresolved installed modules and types. A clean full dependency install is required to classify the remaining diagnostics. |
| ESLint | 3 errors, 3 warnings | Errors: two absent mascot timing imports and unresolved `llama.rn`. Warnings: unused dashboard `controls` and two array-style warnings. |
| Jest `--runInBand` | 150 suites failed initialization, 0 tests executed | `jest-expo` could not resolve `expo-modules-core` in the incomplete install. This is not evidence that 150 sets of behavior assertions failed. |
| Four Python policy validators | Passed | Existing draft-policy consistency and release-lock checks only. |
| Native build and device acceptance | Not run | No Android/iOS or outdoor accuracy result established here. |

No new mobile tests were authored and no backend was deployed. Application source and the lockfile were unchanged; this assessment is the only added tracked-scope document. Historical successful check counts in older progress documents do not establish that this fresh clone is reproducibly green.

## Next completion milestones

1. Restore missing generated mascot assets and complete locked dependency installation; rerun TypeScript, lint and Jest to establish a reproducible checkout baseline. Then establish current Android acceptance: sign-in/onboarding, offline restart, measured outdoor route, pause with movement, resume, screen lock/app switch, finish/History and account-exit recovery. Use ARTEMIS exploration before authoring device tests, following the supplied project instructions.
2. Resolve failures from recorded device/diagnostic evidence. Preserve existing local data and sign with the intended upgrade certificate.
3. Complete exact-version content, rights and cryptographic release authorization for the beginner 5K pilot. Define approved next-week transitions rather than treating preview infrastructure as permission to adapt.
4. Verify one complete authorized onboarding → plan → workout → actual outcome → review → explicit revision → restart loop.
5. Broaden into 10K, half marathon, marathon, integrations and commercial features after their separate policy and acceptance requirements are met.

## Development and reading order

After installing locked dependencies, use `pnpm start`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, and `pnpm run doctor`. The existing native build helpers are Windows PowerShell scripts with short-path workarounds; adapt the environment deliberately on macOS. Native module/configuration changes require a native rebuild, not just Metro reload. A native development build is required for the full feature set.

Relevant switches are `EXPO_PUBLIC_PRODUCT_MODE` (defaults to `tracker`), `EXPO_PUBLIC_EXPERIMENTAL_5K_PREVIEW` plus development/internal-build eligibility, `TORTO_INTERNAL_RESEARCH_BUILD`, `EXPO_PUBLIC_INTERNAL_GPS_DIAGNOSTICS` plus its internal build gate, `EXPO_PUBLIC_TRAINING_LAB`, `EXPO_PUBLIC_LOCAL_AI_ENABLED`, and the Strava mock/enable flags. Cloud weekly AI, Strava activity viewing and Strava personalization are disabled in source.

Read in this order: this assessment → `product-direction.md` → current auth/layout/tracker code → prepared-candidate and publication code → `current-project-status.md` with its date caveat → `gps-lifecycle-acceptance-review.md` and the outdoor checklist → `beginner5k-publication-integration.md` → `qwen-personalized-planner-progress.md` → policy/reviewer documents for the specific feature being changed.


## 29 November continuation

The original assessment remains a historical snapshot. Dependencies now install successfully using the frozen lockfile. The Android autolinking failure was diagnosed: the custom configuration helper expects the Android working directory, while Gradle invoked it at repository root. `android/settings.gradle` now explicitly passes `rootDir` as the helper working directory. Native APK compilation and runtime capture outcomes are recorded in the capture manifest (local audit artifact).

Typecheck still fails on the two missing generated Jett/Moss timing JSON imports. Existing Jest baseline: 145/150 suites passed and 889/895 tests passed; the two Python-dependent migration suites pass all 8 tests when the installed Python interpreter is on PATH. Missing mascot assets remain unresolved, and no local Postgres API/identity replacement has been implemented.

The user now requests APK-only competitor research and a no-map tracking improvement plan. The consolidated [implementation plan](tracking-improvement-plan.md) supersedes older proposed priorities. All 11 OpenCode free model entries and seven Antigravity Gemini variants were attempted: 13 role reports completed, five provider-disabled entries were unavailable, and one further Gemini consistency follow-up completed. The coordinator reviewed/rejected unsupported recommendations; the ledger (local audit artifact) records outcomes.
