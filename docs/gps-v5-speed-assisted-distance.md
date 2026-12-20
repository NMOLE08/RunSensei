# GPS v5 distance and SQLite corrections

## Observed comparison

The supplied screenshots show Strava at 6:27 / 0.41 km / 15:38 per km and Torto at 6:25 / 0.38 km / 16:47 per km, with a progress-save warning. Both apps ran in the background on the same physical phone. The screenshot arithmetic is consistent with Torto using approximately 382 metres; the principal discrepancy is distance. Without that session’s observations and a measured route, its exact cause and which app is closer to ground truth remain unproved.

The old v3 filter requires max(5, 2 × hypot(previous accuracy, current accuracy)) metres between distance anchors: 28.28 m at equal 10 m accuracy. Unfinished chunks and curved paths can therefore undercount. This is an engineering safeguard, not an Android requirement.

## Changes

- New recordings use metric v5. Existing v1–v3 records retain their version and stored distance; the rejected experimental v4 prototype remains disabled.
- With successive fixes no more than five seconds apart, accuracy at most 20 m, and finite native speeds between 0 and 12 m/s, v5 can count small movement. Both endpoint speeds must be at least 0.5 m/s. Its increment is capped by both the coordinate chord and trapezoidal native-speed distance. Low speeds advance the anchor without adding distance. Missing, invalid, sparse, or poor-accuracy speed evidence retains the conservative coordinate fallback.
- Native sampling requests one-second updates with no minimum displacement, so stationary fixes are not deliberately suppressed by a one-metre delivery cutoff. Distance filtering remains separate.
- Hard coordinate/jump/order/gap checks remain. After rejected continuity, a valid return reanchors at zero distance before short steps resume; no jump or missing interval is invented. Pause/Resume never connects separate segments.
- Migration 32 adds optional native speed to route points so separate background batches retain movement evidence. No historical distances are recalculated.
- Accepted interrupted pre-cutoff batches update both the evidence ledger and session distance atomically; failed checkpoint updates roll back.
- All normal SQLite connections have a five-second busy timeout. GPS, diagnostics, lifecycle saves, and heartbeat writes use isolated BEGIN IMMEDIATE connections, reserving the writer before reads. Read-only snapshots retain deferred transactions. Transactions roll back and connections close on failure. This addresses both a reproduced autocommit lock and a reproduced deferred read-to-write upgrade collision; the native merged baseline also displayed SQLite error 5.
- Transient save warnings clear after a successful checkpoint, and late errors cannot attach to a replacement or paused recording. Diagnostics record a sanitised checkpoint failure category.
- Snapshots load the rolling window plus the relevant partial-kilometre gap marker. Split calculation explicitly reads the full partial range. Zero-distance timing evidence is preserved across stops.
- Direct-start navigation uses the mounted screen’s router context. Native verification exposed an unavailable global imperative router after GPS start; successful persistence must still reach the recording screen.
- Tracker displays fixed average pace, distance, compact active time, short splits, and pinned controls. Recording shows Pause; paused recordings show Resume and Finish. Discard remains available after pausing.

## Deterministic checks

| Input | v3 distance | v5 distance |
|---|---:|---:|
| 20 m straight, 10 m accuracy, valid 1 m/s speed | 0 m | 20 m |
| 80 m out-and-back | 58 m | 80 m |
| 10 m radius circle | 0 m | 62.819 m |
| Six minutes of stationary scatter, native speed 0 or 0.49 m/s | — | 0 m |

These are controlled inputs, not a field accuracy claim. Native speed can itself be inaccurate; this filter still needs physical-phone calibration. Very slow movement, missing speed, and poor signals can still undercount. The full test suite retains the same 34 failing names as the baseline; the focused GPS and contention regressions pass.

## Builds and branch

The latest main commit 472d4df was first built and installed for baseline exploration. At the user’s request, main was then merged into feat/coach-motion-reminders as 6ea2699, preserving Home’s selected coach and adding direct Home/Tracker run/walk starts. The clean merged APK was built and installed before GPS work resumed. The GPS work was preserved in a named stash and restored onto this branch.

The diagnostic APK is built with TORTO_INTERNAL_GPS_DIAGNOSTIC_BUILD=true and EXPO_PUBLIC_INTERNAL_GPS_DIAGNOSTICS=true. Diagnostic collection remains opt-in under Settings → GPS diagnostics. Export excludes route coordinates. For the next physical comparison, enable collection before starting, keep both apps’ pause settings consistent, use a measured route, finish normally, and export the current GPS diagnostics. A screenshot alone cannot identify missed fixes versus rejected movement.

## References

- [Android Location speed and accuracy](https://developer.android.com/reference/android/location/Location): native speed may use GNSS Doppler information and can differ from coordinate-derived speed.
- [Strava distance calculation](https://support.strava.com/en-us/articles/15401893-how-distance-is-calculated).
- [Strava moving time and pace](https://support.strava.com/en-us/articles/15401804-moving-time-speed-and-pace-calculations): pace definitions and pause handling can differ.

## Android verification, 8 December 2026

- Home’s selected Moss animation and direct Start a walk entry were visually verified on the merged branch.
- The rebuilt app completed Start → recording → background/screen off → foreground → Pause → Resume → Finish → saved walk summary without the reproduced SQLite error 5 or unavailable-router error.
- A controlled 40 m emulator route advanced the displayed distance to 0.04 km. Delivery gaps remained visible; the rounded display is not a field-accuracy measurement. Active time includes idle time spent inspecting the app, so this test’s slow average pace is not a speed calibration result.
- Android precise foreground location was granted and background location was explicitly denied during the replay.
- The visible recording was inspected and is not black. Existing saved user activity was retained; the temporary test walk was deleted locally and the original saved run was confirmed after reopening History. Cloud-sync cleanup reported an error after local removal; no server deployment or forced backup overwrite was performed.
- Final focused tests: 104 passing; TypeScript and changed-file lint pass. Full suite: 1,231 passing and the same 34 failing test names as the unchanged baseline. No new failing names.
- Final package inspection contains no llama, ggml, gguf, or Hexagon assets/libraries. Cached generated Hexagon assets from the temporary main build were removed before repackaging.

The final diagnostic APK is `builds/torto-coach-motion-gps-v5-arm64.apk` in the parent workspace. Physical-phone GPS accuracy and parity with Strava remain unverified; use a measured route and diagnostic export for the next field comparison.

Saved-activity card navigation and Summary → History were verified on the final installed APK.
