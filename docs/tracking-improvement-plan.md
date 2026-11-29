# Torto tracking improvement implementation plan

Prepared 29 November 2026 from Torto commit 80ecb5a, the acquired Strava 491.10 and Runna 8.63.0 APKs, current source, and the supplied tracking reference. This is a reviewed implementation plan, not a claim of feature parity or outdoor accuracy.

The next release slice is a trustworthy, map-free recorder: launch without hosted Google credentials in local development, record offline, show understandable live metrics, pause/resume safely, save exactly once, and inspect complete results. Local PostgreSQL belongs behind a local API; SQLite remains the device recording journal.

## 1. Scope and evidence

### In scope

- Standalone run/walk recording, active and elapsed clocks, distance, clearly named pace metrics and GPS/refresh health.
- Lifecycle reliability, background continuity, interruption recovery, saved-result consistency and diagnostic evidence.
- Complete distance splits, separate manual laps, metric/imperial presentation, standalone audio and useful notification controls.
- Home, recording, paused, saving/recovery, summary, activity detail, History and tracker settings.
- Local development identity, local API/Postgres, ownership-preserving offline synchronization.
- Dark charcoal surfaces, restrained lime accents, large readable numerals, a truthful progress ring, split chips and bars adapted to Torto's existing components.

### Excluded

No maps, route traces, mini-maps, navigation, route sharing or map SDK. GPS coordinates may still be required internally for distance calculation and opted-in diagnostics; excluding maps does not mean replacing GPS with fabricated distance.

No invented weather, calories, heart rate, readiness, shoe mileage or targets. No social feed, subscriptions, AI chat, new training prescriptions, copied competitor source or proprietary threshold values. No Google sign-in work is needed for this plan.

### Evidence status

| Evidence | Established | Not established |
| --- | --- | --- |
| Competitor APKs | Original installed base/split sets, exact hashes, Android signing-verifier output, focused REA native decompilation | Server training algorithms, complete Hermes UI logic, universal runtime behavior |
| Torto source | Existing contracts, metric pipeline, persistence, UI and auth coupling | Real outdoor error distribution, battery acceptance, OEM behavior |
| Supplied image | Visual reference only | A screenshot of Torto or proof any feature works |
| Native build/UI capture | Coordinator runtime status recorded in the capture manifest beside the screenshots | An absent or fixture screenshot must never be described as a full authenticated/GPS workflow |
| Local Postgres | Architecture and proposed contracts below | A deployed or already-operational backend |

Primary research files are under /Users/adityajadhav/projects/torto/competitor-research/. Keep APKs and proprietary decompiler output out of the app's Git history; cite retained Evidence IDs in review notes. The older comparison document contains historical web-documentation material; the competitor implementation conclusions used here come from APK evidence only.

## 2. APK-only findings that matter

| Finding | Evidence | Consequence for Torto |
| --- | --- | --- |
| Strava separately models RECORDING, PAUSED, AUTOPAUSED, SAVED and DISCARDED, and manual/automatic pause/resume causes | strava-recording-states.json, ev_b72457a436e96014d8a1682f84fbb1a3e2ae3c4648f863a3f9ac5449284888bc; strava-pause-types.json, ev_55e6e8ffeaf694bb56f5bbbc957545b0d4a6fbbdce5358fd06dbad66f0cc2be4 | Do not overload a generic paused flag if auto-pause is later introduced. Manual pause must not be automatically resumed. |
| Strava guards manual pause/resume and dispatches distinct record/recover/stop/toggle actions; recovery checks saved local state | ev_716c190e8fd3304ba797f01e89180a4c8678aff4ad2c2fe83c2016027f4316fb; ev_4857d6d2cf6f17b0b0c44d4f274dc4a1773a23d87415ed5a2840cd323ec2554c; ev_d499a9371449f0bc9740b757e7db463a76958ce743f64039bab9deb4fbc1313f | Serialize every UI/notification lifecycle entry point and keep recovery explicit. Do not assume source guards prove Android race safety. |
| Strava ActiveSplit computes average speed from split distance divided by split time | ev_df0f6e847880685eca1442e80351e4497cab5a65b1bfdd28c104015597a362d5 | Add current-split pace as a separately named calculation. This method does not establish how upstream pauses or quality guards update totals. |
| Runna classifies samples with explicit pause, accuracy, duplicate, acceleration and minimum-distance results | runna-sample-classification-v2.json, ev_91e52873311a31908ad61c0825946df184b9fb0c7b8c321ab6de9a6cd8e489b6 | Make acceptance/rejection reasons inspectable. Do not copy undisclosed configuration values or assume the classifier alone is its complete distance algorithm. |
| Runna retains separate timer/elapsed clocks, waypoint filtering metadata, pause events, laps, metric samples, sync state and recovery attempts | runna-room-schema-v2.json, ev_afc347f71ad96791f2f186c72f95b02ec2319cb0136523374e5d187b5fdb6541 | Keep those concepts distinct in Torto's contracts. Reuse existing active segments/metric edges; add only genuinely missing records. |
| Runna's native notification displays time, distance, step text and state-dependent Pause/Resume actions | runna-recording-notification.json, ev_5cd9ba428a16e8011bf4e186b952553f7ca8fbe0b1aa672897902bd0f7982873 | Add useful background controls through the same lifecycle service rather than a second recorder. |

Runna's acceleration expression is a speed-change/time calculation, not jerk. Threshold units, comparator interpretation and downstream effects need independent review before any experiment. Torto's V4 prototype remains isolated: earlier stationary false-motion findings are a reason to withhold it, not wire it in for feature parity.

## 3. Torto baseline and improvement inventory

| Area | Existing foundation | Required improvement | Priority |
| --- | --- | --- | --- |
| Build and launch | Native Android project and Expo dependencies; dependency installation now succeeds | Resolve fresh-clone assets, reproducible signing/build, and local development launch without hosted auth | P0 |
| Identity | Account-scoped repositories and ownership checks | Inject an explicit local development identity through the existing boundary; retain production auth and old ownership | P0 |
| Recording lifecycle | Start/pause/resume/finish/discard, cutoffs, binding generations, exclusive SQLite transactions and recovery | Verify all native/storage failure boundaries and notification entry points; preserve inspectable interrupted work | P0/P1 |
| GPS measurements | V3 acceptance rules, persisted edges/splits, quality states and diagnostics | Establish measured evidence; improve reason/provenance diagnostics before changing numerical filters | P1 |
| Live metrics | Overall/rolling pace, partial km facts and active time | Add current-split pace; name recent/average/split pace distinctly; separate elapsed time and unknown states | P1 |
| History/results | Local receipts and persisted completed splits | Dedicated saved detail/summary, average pace, full split table/chart, elapsed/paused breakdown and coverage warnings | P1 |
| Units | Conversion helpers exist | Propagate preferences through tracker, splits, History, voice and notifications; preserve metres/time internally | P1 |
| Manual laps | Fixed-distance splits and guided-phase results exist | Separate persisted lap events/results, idempotent lap action and clear naming | P2 |
| Audio | Guided cue event IDs, suppression and delivery receipts | Extend to standalone lifecycle/distance events; handle mute, interruption, stale cues and available offline voice | P2 |
| Notification | Expo foreground-service status text | Live status and guarded Pause/Resume; reconcile UI/background state after actions | P2 |
| Local backend | No Postgres server/API in this checkout | Add local API, least-privilege Postgres and an optional durable synchronization outbox | P1 development; P3 sync |
| Auto-pause | Manual pause supported | Defer until motion evidence and clock semantics are reviewed; keep guided recovery independent | Later gated experiment |

Key source boundaries:

- src/application/workoutTracker.ts:125 — location startup and notification configuration; :248 recovery; :266 start; :319 pause; :332 resume; :380 finish.
- src/application/backgroundGpsTask.ts:103 — serialized observation persistence and lifecycle binding checks.
- src/domain/tracking/metrics.ts — acceptance rules; liveRunMetrics.ts:131 rolling pace and :183 partial-split facts; session.ts — recording segments/state.
- src/features/execution/LiveWorkoutDashboard.tsx:31 — current recording presentation; :51 controls; :61 recent split chart.
- src/application/trackerHistory.ts:55 — saved history and attached splits; src/app/(tabs)/history.tsx:23 — current metric-only receipts; src/features/execution/components.tsx:29 — receipt fields.
- src/application/backgroundGuidedCues.ts:15 — guided-research-only background cue scope.
- src/features/auth/AuthProvider.tsx, AuthBoundary.tsx, src/application/localAccount.ts and trackerIdentity.ts — local identity integration boundaries.

Line anchors refer to the assessed source and may move during implementation.

## 4. Measurement and lifecycle contracts

1. Preserve metres, integer milliseconds, original observation timestamps, processing timestamps and metric version. Formatting cannot change evidence.
2. Active time excludes explicit pauses. Elapsed time spans the session. Moving time, automatic pause time and guided phase time must have explicit definitions before being added.
3. Average pace derives from total accepted distance and the chosen time denominator; never average individual pace readings. Current-split pace uses only the current split's time/distance and quality coverage. Rolling pace remains separately named.
4. Unknown distance/pace stays unknown. Stale GPS and stale database refresh are different conditions. Do not show a plausible pace while evidence is unavailable.
5. One active session and one authoritative collector/writer. UI timers display state; they do not add distance or persist a second clock.
6. Pause/finish install a cutoff before stopping collection, reconcile queued evidence and commit a recoverable state. Repeated finish produces one saved activity.
7. Resume obtains a new anchor; paused movement and gaps never become a connecting jump. Native-start failure and compensation failure must remain visibly recoverable.
8. A callback token must originate from its collection registration. Stamping an old callback with the current binding is not session provenance. Retain the existing quarantine/generation protections while evaluating whether a small native adapter is needed.
9. Process recovery preserves committed evidence and identifies unobserved gaps. No promise of recording through force-stop, reboot, or periods with no native callback. Never silently resume an interrupted session.
10. Fixed-distance splits, manual laps and authored workout stages are distinct identities. Stage recovery can intentionally include stationary time; free-run auto-pause must not silently stop it.

### Focused source risks to reproduce in Phase 1

- Start/resume accepts readiness fixes using metric-version 2 rules, whose generic stale-age guard is version-1-only. Recording segment boundaries use the fix timestamp while pause/finish use wall time. Verify cached-fix age, wall-clock changes and clock-domain consistency with device evidence before choosing a monotonic/native adapter or readiness-specific limit.
- Movement acceptance uses a confidence floor of `2 * hypot(previousAccuracy, currentAccuracy)` for V2/V3: approximately 56.6 m when both report 20 m accuracy. Measure slow movement, curves and stationary drift together; changing the constant can trade undercounting for false motion.
- A rejected speed jump advances the observation continuity timestamp. Reproduce future-dated jump/out-of-order sequences and decide whether continuity and accepted-distance clocks need separate treatment. Do not remove the update without checking gap semantics.
- Recovery UI already shows an interrupted notice, and refresh health already has stale/recovering copy. Improve the actionable recovery path and distinguish the subordinate “Waiting for movement” label rather than claiming all health feedback is absent.
- Audit local-versus-UTC History dates near midnight and account switches while module-global recorder state exists. Preserve existing ownership exit protections; do not infer that global state alone proves cross-account leakage.

These are source-derived investigation targets, not device-confirmed bugs or justification for unreviewed filter changes.

## 5. Map-free UI specification

Retain Torto's component/data separation. The reference informs hierarchy and finish quality, not a requirement to replace every warm surface across the whole app.

| Screen | Proposed composition | Real data and states |
| --- | --- | --- |
| Run home | Strong Start Run/Walk action, neutral weekly totals, compact weekly tiles and resumable-recording notice | No goal ring in the first slice because user-goal persistence is not implemented. Later add one only with explicit goal creation/settings. No invented five-kilometre target or weather. |
| Acquiring GPS | Ready/acquiring status, permission/location recovery and timer-only choice if supported | Explain when timing starts and whether distance is available. No green success merely because the screen opened. |
| Recording | Dark charcoal, dominant user-selected metric, lime status/progress accent, three secondary tiles, current split chip and recent split bars | Label hero Split pace, Recent pace or Active time accurately. Use the map area for current-split progress or signal/evidence status. Preserve an existing guided phase panel only when a real authored workout is present; adding guided prescriptions is outside this standalone slice. |
| Paused | Distinct PAUSED state; Resume prominent, Finish secondary, Discard separated | Freeze active metrics. Elapsed/paused duration may continue if explicitly labeled. Manual pause never auto-resumes. |
| Saving/recovery | Saving state disables conflicting controls, then a durable result or explicit retry/recovery action | Do not navigate away on a failed save or treat a stopped service as a saved activity. |
| Summary/detail | Hero distance, active and elapsed time, average pace, full split bars/table, lap results and coverage/version note | No route thumbnail. A low-quality recording remains inspectable with unknown/limited metrics. |
| History | Readable activity cards with date, run/walk, distance, active time, average pace and detail action | Empty/offline/sync-pending/deletion-pending states stay distinct. Destructive actions retain confirmation. |
| Tracker settings | Units, voice/distance announcements, permission status, diagnostics and local backend status | No unsupported HR zones, shoe mileage or weather controls. Auto-pause stays experimental/off until accepted. |

Use current tokens as a starting point; add tracker-specific semantic tokens for charcoal, lime, paused/warning and destructive actions. Large numerals must survive small phones and large text. Status cannot rely on color alone. Touch targets, screen-reader labels, contrast and reduced-motion behavior are acceptance conditions. Retain the existing split-bar rule: relative height is fastest valid split pace divided by that split pace, so faster splits are taller. Keep that explanation and the numeric pace labels; do not reverse their meaning while restyling.

## 6. Local Postgres and offline development

### Boundaries

Android → local HTTP API → PostgreSQL. Android → SQLite for recording, reads and a sync outbox. Never put a PostgreSQL password/service-role credential in the APK.

For the emulator, use host address 10.0.2.2 or a documented ADB reverse mapping. Keep the development API and database bound to local interfaces. A physical phone requires a separately configured development connection; do not silently expose the service publicly.

### Development identity

Introduce a provider interface for hosted identity versus dev-local identity. Select dev-local only with a development/internal-build gate; a public environment flag alone must not enable it in a production binary. Generate and persist a random UUID local profile ID, allow explicit profile selection, and preserve existing owner-scoped partitions. The API treats repeat registration of the same ID idempotently; a conflicting existing ownership mapping is an error requiring explicit resolution, never an automatic merge. Reinstallation creates a new local profile unless an explicit verified restoration exists. Do not relabel historical Google-owned runs as the new local profile.

Initial profile creation can be local and reconciled with the API later, so a stopped backend never prevents a run. Cached local identity is not authentication for a production service. Define the production auth replacement separately; this task does not weaken it.

### Proposed service/data contract

- Local API health, profile registration/selection, idempotent saved-session synchronization, cursor-based session reads and explicit deletion/tombstone handling.
- Postgres records: development profiles, versioned session summaries, segment/pause/lap/split records as required, sync receipts and deletion tombstones. Raw coordinate upload is optional and off by default for this no-map slice.
- Use explicit units: bigint milliseconds for durations, timestamptz for absolute dates, finite nonnegative distance values, stable client-generated identifiers and unique owner-scoped idempotency keys. Final key format is an implementation decision; changing existing IDs is not a prerequisite.
- Use foreign keys and corresponding indexes, state/uniqueness constraints, transactional writes, parameterized queries, a bounded pool and a least-privilege API login role. Schema-owner/migration credentials stay separate.
- If multiple development profiles exist, the API must enforce the selected identity; owner_id supplied in a payload is not production authorization.

### Synchronization and deletion

Persist the finished local snapshot and outbound operation atomically. A worker sends completed activity revisions, retries boundedly and records acknowledgements. Backend replay must return the existing receipt rather than duplicate a run. Keep a per-activity ordering/version contract; reject stale revisions. A network retry must never restart GPS or recalculate historical distance.

An outbox is for backend replication, not proof that an undelivered native GPS point was recovered. Existing SQLite commits already work offline; they do not require a network queue to become durable. A delete tombstone must supersede queued uploads and prevent resurrection. Keep recording success, local save success and backend acknowledgement as separate UI states.

## 7. Sequenced implementation work

| Phase | Work package and file boundaries | Completion evidence |
| --- | --- | --- |
| 0 — Reproducible launch | Complete native build; preserve the working-directory correction in android/settings.gradle; restore real generated mascot artifacts or isolate optional mascot routes; add dev-local identity/config boundary independent of network availability; bootstrap a minimal local API health/profile service plus local Postgres configuration and document startup (full replication remains Phase 5) | Fresh checkout builds; baseline screens open without Google credentials; missing assets are resolved from real inputs, not invented lip timing; release defaults retain real auth |
| 1 — Trust baseline | Audit existing lifecycle and GPS diagnostics in workoutTracker/backgroundGpsTask/trackingMetricsRepository; define clocks and quality contracts; reproduce relevant failure paths | Recorded evidence for pause leakage, failed resume, finish retry, restart and ownership boundaries; unresolved native provenance issue remains explicit |
| 2 — Useful results and units | Add saved activity detail/summary route, consume already-loaded splits, add current-split pace and propagate unit preference | Same persisted snapshot produces consistent live/final/History totals; unknowns stay unknown; both unit systems are coherent |
| 3 — No-map UI | Apply tracker tokens and reference hierarchy to existing components; implement acquiring/paused/saving/error variants and truthful ring/chips/bars | Actual emulator captures of every state, small-screen/large-text review and no map dependency or fake metrics |
| 4 — Laps and background utility | Add separate lap records/actions; extend standalone cue receipts; add state-aware notification commands using the same serialized lifecycle service; budget an Android notification intent/action adapter if Expo cannot deliver verified headless actions | Duplicate commands create no duplicate lap/save; mute and delayed-cue behavior are explicit; background actions reconcile with UI |
| 5 — Postgres replication | Implement local API/schema, durable outbox/receipts, offline reconciliation and tombstones | Backend down does not block recording; replay creates no duplicates; stale updates and deletion resurrection are rejected; profiles remain isolated |
| 6 — Field acceptance | Measure V3 on known routes and devices, stationary/slow/turning/gap/pause/background cases; evaluate any candidate filter separately | Versioned measured results against pre-agreed error/drift/battery/recovery budgets; no promotion based solely on a screenshot, APK comparison or Jest pass |

Fastest reviewable slice: Phase 0, then existing split data in saved detail, current-split metric naming and units, then the map-free recording/summary polish. Do not make a speculative filter replacement the critical path. Backend synchronization and auto-pause must not delay the first trustworthy local recording slice.

## 8. Verification and release gates

Source/static checks establish invariants, not GPS accuracy. Existing Jest checks may be run; future executable mobile tests require ARTEMIS exploration first under the supplied project instructions. ARTEMIS tools are not currently available, so no new device tests were authored here.

- Synthetic/replay: deterministic clock/segment/split interpolation, gap/null handling, duplicate commands, rollback, version preservation and sync ordering.
- Emulator: permissions, screen states, pause/resume/finish, offline restart, local API unavailable/recovery, deletion ordering, profile isolation and layout. Label synthetic-location captures.
- Physical outdoors: measured routes across shapes/speeds and stationary controls, pause while moving, screen lock/app switch, weak signal, permission changes, OEM restrictions and battery/thermal impact.
- Choose acceptance budgets before tuning: distance error distributions, stationary drift, pause leakage, pace freshness, unexplained-gap rate, restart evidence loss and battery use. Record proposed numbers separately from approved targets.
- Persisted commit counts and before/after snapshots verify idempotency. No claim that software guarantees data for periods when the OS delivered nothing.

For audio, reuse `src/services/audio/systemSpeechCuePlayer.ts` (`expo-speech`) and `guidedVoiceProvider.ts` through a standalone cue adapter; verify installed/offline voice availability, audio focus, interruptions and muted receipts. Do not assume a speech engine is bundled or guaranteed offline. For notification actions, first prove the required Expo/native dispatch path, then add a small native adapter if needed; route every action through the same lifecycle guard. Notification discard is outside the first action set.

Public tracker release requires a reproducible build, device evidence for the selected supported matrix, consistent saved results, explicit recovery and no accidental development-auth exposure. Auto-pause and numerical filter successors remain independently gated.

## 9. Coordinator review decisions

Role reports are inputs, not authority. The following recommendations were rejected or corrected during synthesis:

1. Rejected mixing Torto's tracking_active_gps_binding/quarantine/epoch tables into Runna's Room schema. The actual Runna tables are activities, waypoints, pause_events, laps and metric_samples.
2. Rejected claims that Torto's SQLite recorder requires a live connection. Hosted auth gates startup, but committed recording persistence is already local.
3. Rejected automatically wiring movementEvidenceV4 or copying competitor acceleration thresholds. Existing V4 research has a known stationary false-motion concern.
4. Corrected acceleration versus jerk terminology; a selected expression alone does not recover the full speed/distance policy.
5. Rejected promises of recovering every point after process death, zero drift, or silent auto-resume as parity requirements.
6. Corrected the suggested phase order: establish identity/build/lifecycle evidence before visual polish can be accepted.
7. Rejected treating the reference image, fixture metrics or a model's report as an actual baseline app screenshot.
8. Rejected invented ARTEMIS expansions, repository/specification-lock requirements and unsupported sign-off roles in the validation delegate report. The actual supplied rule requires interactive ARTEMIS exploration before authoring test code; no new tests were authored here.
9. Rejected arbitrary zero-drift, zero-dropped-callback and battery/accuracy targets as established requirements. Budgets require measured baselines and explicit acceptance decisions.
10. Rejected automatically linking discovered legacy owner IDs to a new local profile, mock mascot timing as a production fix, and deleting tombstones after an arbitrary short period. Identity linkage needs proof/explicit migration; tombstone retention needs a bounded offline-device reconciliation policy.

See the model handoff ledger (local audit artifact) and runtime capture manifest (local audit artifact) for each role's actual outcome and the final capture status. No paid OpenCode model was substituted for a disabled free model.

## 10. Current verification snapshot

Dependencies install successfully. The autolinking working-directory fix is a one-line change in `android/settings.gradle`. Native Android debug build succeeded (15m 5s), the APK installed on emulator-5554, and five captures of four existing-component fixture states were inspected. The full auth/GPS/save workflow remains unverified. Build details and captures are tracked in the capture manifest (local audit artifact); it is authoritative for APK/capture status.

Existing Jest baseline: 145/150 suites passed; 889/895 tests passed. Three suite-load failures concern missing mascot artifacts. The two migration suites responsible for six failing assertions passed all 8 tests when re-run with the installed Python interpreter exposed as `python`. This was not a full green re-run. Typecheck still reports the two missing mascot timing JSON imports. No new tests were authored.

The local API/Postgres and local identity provider remain proposed work. Tracker UI/results/unit improvements are implemented in the later progress sections; broader native/field acceptance remains pending. Component-review screenshots use explicit synthetic props and cannot establish end-to-end tracking behavior.

### Inspected component UI findings

The recording (local audit artifact), paused (local audit artifact), stale-GPS (local audit artifact) and interrupted (local audit artifact) captures show the exact existing components under explicit synthetic props. They confirm that current recording already has the dark foundation, large active timer, three metrics and split bars; implementation should build on these components.

Replace “Waiting for movement” with state-specific paused/GPS/recovery text when rolling pace is unavailable. Prioritize the interrupted recovery notice/action above secondary charts; in the fixture the notice needs scrolling, partly due to the harness's label/state controls. Recheck the full app layout before filing a production overflow bug. Preserve readable split numbers because nearby paces produce very similar bar heights. These are UI presentation observations only, not GPS or persistence validation.


## 11. Active implementation slice — 29 November

The supplied follow-up reference is approved for implementation with **existing Torto coral, moss, butter and ivory accents**, replacing the earlier lime direction. Keep the ink-tinted tracker surfaces, large tabular typography, circular Start control, compact metric tiles and rounded split comparison bars. No maps, route shapes or fabricated goal/weather/shoe metrics.

Parallel file ownership: Home presentation; live dashboard/shell/presentation; saved detail/History. Coordinator owns tokens, formatting/preferences, route integration and verification. OpenCode and Gemini perform independent review; provider-disabled free models are not retried or replaced with paid models.

This slice implements the actual no-map Home, recording states, saved activity detail/summary and full split list; current-split versus recent pace, state-specific unavailable pace, active time and account-scoped unit display preferences. Elapsed time remains in saved results and is removed from recording at the user's request. Preserve existing GPS filtering, recording transactions, ownership, guided workout flow and research check-ins. A circular start border is decoration, not invented goal progress. Existing kilometre splits retain KM identity even when paces/distances display imperial units.

Validation: existing relevant Jest suites, typecheck with any pre-existing asset failures reported separately, targeted lint, actual Android rendering through the labeled review harness, and route/source review. No new test code without ARTEMIS exploration. Native/background reliability, local API/Postgres replication, manual laps and notification action adapters remain separate phases; this slice must not claim they were implemented by restyling.


### Latest recording UI correction

The standalone Current Kilometre card is removed at the user's request. Recording uses a summary-style split comparison chart, including an unfinished final split. Completed columns retain the faster-pace/taller-height rule. The unfinished split is explicitly labeled; its average pace comes from the persisted partial-split active time and distance, and its completion fill comes from recorded distance within the kilometre. The live partial is presentation only and is not inserted as a completed split. Unknown/stale/gappy pace stays unavailable; paused progress does not keep growing.


## 12. Implementation progress and verification

Implemented in source: tracker Home and GPS setup, dark live shell and fixed controls, trusted recent-pace/active-time hero, state-specific unavailable/recovery copy, separate active/elapsed facts in saved results, three recording metric cards (distance, active time, average pace), saved Activity detail and linked History cards, all stored split rows and comparison chart, local-calendar dates, owner-scoped metric/imperial preference and shared save/read barrier. Research feedback routing and legacy History are preserved. Setup and live session shells have distinct keys so recording does not inherit a scrolled setup position.

Current visual direction is Torto coral/moss/butter/ivory on ink surfaces. Numeric filters, recording transactions and stored distance were not rewritten. No Google auth workaround, PostgreSQL service, cloud sync, manual laps, new speech scope or native notification actions are claimed in this slice.

Existing full Jest run: **147 suites passed, 3 suites failed to load; 895 runnable tests passed**. The three failures are pre-existing missing mascot artifacts. Typecheck still fails only on missing Jett/Moss timing JSON imports. Targeted ESLint passes. No new tests were authored because ARTEMIS tools are unavailable under the supplied project rule. Android component screenshots are explicitly labeled synthetic; the full Google-authenticated GPS → save → History flow is still unverified.

Implementation review: three coding agents, OpenCode Beam/Big Pickle read-only reviews, Gemini Hydrogen High/Flash Medium inline reviews, and coordinator integration/device review. Findings corrected include paused-state copy being overwritten by stale refresh status, cross-screen unit-save ordering, setup scroll retention, circular control sizing and split visibility. An extra Gemini Flash High final review timed out without a report; it is not counted as completed. Initial reviews used in-flight source snapshots; only the coordinator's verified dispositions are authoritative.


## 13. Final UI and delivery status — 30 November 2026

Latest approved UI: three matching recording cards for distance, active time and average pace; no recording elapsed-time field. The standalone Current Kilometre card and chips are replaced with closely grouped split bars. Completed bars compare average pace; the ongoing coral split retains a pace outline and distance-driven fill. Visible explanatory paragraphs and distance-progress text below the chart are removed. Numeric split labels, a compact LIVE/PAUSED/STALE marker and screen-reader explanations preserve meaning. Summary bars use the same tighter spacing; saved results retain elapsed time and full split rows.

[Recording screenshot](images/tracker-recording.png) · [Paused screenshot](images/tracker-paused.png). These are labeled component captures with synthetic props, not an outdoor activity or authenticated full-app session.

| Work package | Final state |
| --- | --- |
| Native Android autolinking | Corrected working directory; ARM64 debug APK builds and installs |
| Home/setup/recording/results/History UI | Implemented; selected component states inspected on emulator |
| Live split presentation and unavailable-state copy | Implemented using existing persisted facts; no numerical GPS filter replacement |
| Unit display and preference ordering | Implemented for Home/live/History/detail; native kilometre boundaries retained |
| Existing automated checks | 147 suites pass, 895 runnable tests pass; 3 mascot suites fail to load |
| Full TypeScript and standalone bundle | Blocked by pre-existing missing mascot timing JSON / generated frame assets |
| Full auth → GPS → save → History device flow | Not verified; production Google auth remains in place |
| Local API/Postgres, dev identity and replication | Planned, not implemented in this UI slice |
| Manual laps, standalone cues, native notification actions | Deferred work packages |
| Physical outdoor accuracy/background/battery acceptance | Pending field evidence |

See [build and validation record](tracker-implementation-status.md) for reproducible commands, APK limits and exact remaining dependencies. This delivery completes the requested UI slice and its implementation plan; it does not declare every roadmap phase or competitor parity complete.
