# Strava Runna and Torto tracker comparison

Investigation started 28 November 2026 against Torto commit `80ecb5a`. The first pass compared official documentation and Torto source. The emulator continuation acquired **Strava 491.10** and **Runna 8.63.0** directly through Google Play, preserved their complete installed APK sets, and began focused REA decompilation. Recording behavior has not been exercised. On 29 November the user changed the research scope to APK-only: competitor sign-in is no longer pending or required. The reviewed next-step deliverable is [tracking-improvement-plan.md](tracking-improvement-plan.md).

The product target is [Torto's running and coaching vision](torto-product-vision.md). The immediate investigation concerns recorder quality and guided execution, rather than copying every social or commercial capability.

## Investigation checklist

| Question | Status | Evidence still needed |
| --- | --- | --- |
| What is Torto intended to become? | Recorded | User's three-product reference is captured in the vision document |
| Can REA perform Android static analysis here? | Verified for selected APKs | Package/class inspection and selected native method decompilation have returned retained evidence |
| Are the original competitor packages available locally? | Acquired | Google Play installer provenance, base/split hashes and Android signing-verifier output retained |
| What do the competitors document for recording? | Partially answered | Official support baseline below; verify applicability to the acquired version |
| What does Torto implement? | Source reviewed in recorder flows | Device exploration and current-build acceptance |
| What implementation decisions do the APKs contain? | Partially answered | Focused native recording evidence retained; full UI, GPS filtering and server logic are not reconstructed |
| Do the implementations behave equivalently on a phone? | Unresolved | Versioned device observations and measured outdoor trials |
| Which tracker features should be built next? | Provisional order below | Reconcile with APK/runtime evidence before finalizing implementation |

## APK acquisition and toolchain state

Expected package identities are `com.strava` and `com.runbuddy.prod`. These names alone do not prove an acquired file's identity or authenticity.

### Emulator continuation

The user subsequently requested use of the running emulator and its configured Google account. `emulator-5554` is a Google Play ARM64 emulator. Both apps were installed from their observed Play Store listings, and Android reports `installerPackageName=com.android.vending` for each. Installation is complete. Later APK-only instructions supersede the earlier sign-in task; no competitor account workflow is required.

| App | Installed version | Acquired files | Base APK SHA-256 |
| --- | --- | --- | --- |
| Strava | 491.10, code 12400722 | Base plus 3 splits | `778133b6ee5ba14dfe6aa3dd372dd4efdd914bf7e59d4478449fd17576f6ec10` |
| Runna | 8.63.0, code 2090 | Base plus 2 splits | `951a8dafeee29e5cc6f142b9443312b2b5caad0f13c5898bb77ec24da5a218b0` |

REA pull Evidence: Strava `ev_e21090be26fe9858bd16c0453812439f18aed26a47c6538b90f6f1a54966045b`; Runna `ev_55562b9b464a38e15d0d0873cefb49ee92ad0908bf72348a482fe82edf67681a`. Complete files and per-file hashes are in `competitor-research/apks/` and `evidence/acquired-apps.json` beside the repository.

Android SDK 37 `apksigner verify --verbose --print-certs` passed for both base APKs, including SourceStamp verification. Strava verified using v3; Runna using v3 and v3.1, with declared signing rotation. Their current Strava signing certificate SHA-256 is `fad6269b06c93a481d23b166a53648af5c204f1648af3c8b69f77bfb52a15ab9`. The verifier outputs are `evidence/strava-apksigner.txt` and `runna-apksigner.txt`. REA's separate structural signing evidence is retained in `evidence/apk-signing-evidence.json`; REA structural self-consistency alone is not cryptographic verification.

Strava's observed Log In screen states that continuing accepts its Terms of Service and Privacy Policy. Runna's observed Google sign-up screen similarly states acceptance of its Terms & Conditions and Privacy Policy. Explicit confirmations were requested before selecting those controls. No subscription, trial or payment was initiated.

### Initial mirror attempts

- `adb devices -l`, using the existing SDK executable, returned an empty connected-device list. The REA MCP ADB lane initially could not find `adb` on its PATH. The existing executable is `/Users/adityajadhav/Library/Android/sdk/platform-tools/adb`.
- Uptodown's requested download URLs were unavailable in direct fetches (404; the reader also reported 410). Search-engine cached listings are not successful downloads.
- APKPure's public package download endpoints returned HTTP 403 Cloudflare challenges. Its Runna page fetch timed out, and the in-app browser navigation also timed out.
- APK4Fun listed Runna 8.55.0, but its file endpoint returned HTTP 403. No APK was saved.
- APKCombo exposed an access/login barrier, and APKMirror pages were unavailable through the web tool.
- AppLoko explicitly describes its Strava build as re-signed with its catalogue key. That build was not selected as an authentic Strava reference. Its Runna listing also contains inconsistent version text.
- The final Strava mirror page tried at apkdown.green led to a landing page containing a Google Play link rather than an acquired APK.

The downloaded analysis dependency is **not** either competitor app. It is the pinned `jadx-headless-mcp-0.7.1-all.jar`, obtained from the upstream URL embedded in REA's installed `JadxRelease.js`. Its verified SHA-256 is `6e5eacf500b64292bfb73c49797c1958f6ee44646e43e868039ae7feb573ff75`.

Research artifacts are outside the app repository at `/Users/adityajadhav/projects/torto/competitor-research/`. `apks/` now contains both installed package sets. `tools/` contains the pinned JAR; `evidence/jadx-readiness.json` records passing Node/JADX scope checks. The CLI uses the existing compatible Node 22.23.4 at `/Users/adityajadhav/.codex/tools/rea-node/node_modules/node/bin/node` and the existing JDK at `/opt/homebrew/opt/openjdk@17`. No global Node upgrade or MCP registration rewrite was needed. These CLI environment settings do not imply the already-running MCP server inherited them.

The initial missing-artifact question `unk_999e4dcb694c838e9c0e8435f60e4a6a4cd809900710290b4b635ff99c8eebae` was checkpointed before acquisition. That historical acquisition blocker is now resolved; the remaining implementation and runtime questions stay open.

## Initial APK findings

**Strava:** REA package Evidence `ev_833e9b58aa7234a3e7fef9dda98bcd76c3fe033168c0f33a1e0c7e19ac76e1b8` inventories 56,822 classes, minSdk 32 and targetSdk 36. The manifest declares `StravaActivityService` with foreground-service type `location`, a recovery receiver, restart job service, recording screens and separate settings activities for auto-pause, audio, track laps, sensors and route alerts. Component projection is explicitly partial; nonliteral enabled flags and operation-specific provider permission overrides remain in the full manifest.

The focused class inventory (`ev_df544cfe85fb22ae4779622edf7aaa9a29b1ff16dc2bd39a46f2df2372f1d393`) identifies separate recording state, pause type, current lap, lap-end trigger, split, saved/unsynced activity, recording database and upload models. Their names are entry points, not proof that every feature is available to every account.

`ActiveSplit` member Evidence `ev_fcb1b5f4918bf143be0a9c98b85962cab7880da6a41fe4dbfba82ffaf1b3c1a1` directly shows start/end distance in metres, start/end time in milliseconds, split number, completion state and an average-speed method. Selected method Evidence `ev_df0f6e847880685eca1442e80351e4497cab5a65b1bfdd28c104015597a362d5` confirms that average speed divides total split distance by total split time converted from milliseconds to seconds. That method alone does not establish how pauses or quality guards update those totals. Torto already has partial-km distance/time facts; current-split pace can be added as a distinct metric without confusing it with rolling pace.

**Runna:** REA package Evidence `ev_7630b79761db7282bf8e85cb84930a3dd19644f4383cd8b9191156e628ff4944` inventories 29,493 classes, minSdk 29 and targetSdk 36. Its native manifest declares a nonexported location foreground `RecordingService`. The selected `onStartCommand` decompilation (`ev_c6c4bafefb895208b5d217ca4147aa8cd662567b61ed81ae3c583e938c7c4324`) contains start, notification pause/resume, stop, recover and discard actions; stop/discard reach service shutdown. JADX warns that restored switch structure/order can be imperfect, so this does not establish all callback ordering or runtime success.

Runna also packages a Hermes React Native bundle. Java-class analysis alone cannot recover the complete workout/UI behavior from that bytecode. No claim is made that native service inspection reveals its training algorithms or remote policy decisions.

Runna notification Evidence `ev_5cd9ba428a16e8011bf4e186b952553f7ca8fbe0b1aa672897902bd0f7982873` shows moving-time and distance formatting with locale/unit preferences, a current-step description, and state-dependent Pause/Resume notification actions. This establishes a concrete background-control comparison target for Torto, subject to device verification. A selected location callback delegates to another location handler (`ev_cf8e529a0582964ad8c50e689e26917fc9ebdcaf9fc26ee120a53d34c4afb077`); it does not expose the full GPS filtering or pace-smoothing algorithm.

## Officially documented recorder behavior

Each row is a documented product claim, not a decompilation finding or device observation. Runna Labs and watch-specific behavior must not be assumed to match every phone build.

| Area | Strava baseline | Runna baseline |
| --- | --- | --- |
| Run lifecycle | Select sport, start, pause, finish and save/upload; recording has map and expanded-stat views. [Recording guide](https://support.strava.com/en-us/articles/15402137-how-do-i-record-an-activity-on-strava) | Structured workout stages are explicit, with manual advancement for selected stage types. [Workout structure](https://support.runna.com/en/articles/15690947-understand-your-runna-workouts) |
| Pace | Running live stats use split-average pace. Manual laps and fixed-distance splits have distinct analysis. [Pace and speed](https://support.strava.com/en-us/articles/15401806-pace-speed) | Target-pace cues depend on workout/plan support; beginner or time-based plans do not receive the same pace alerts. [Audio settings](https://support.runna.com/en/articles/8159780-setting-up-and-managing-your-audio-cues) |
| Pause semantics | Running auto-pause is motion/accelerometer based; cycling uses GPS. A manual pause requires manual resume. [Auto-pause](https://support.strava.com/en-us/articles/15402141-auto-pause) | Watch auto-pause is discouraged during structured workouts because stationary/walking recovery still needs its countdown. [Watch configuration](https://support.runna.com/en/articles/14302433-using-your-smart-watch-with-runna) |
| Audio | Lifecycle and configurable half/full km or mile split announcements. [Audio announcements](https://support.strava.com/en-us/articles/15402180-how-do-i-enable-audio-announcements-on-strava) | Start, pace, lap, halfway, pause/resume and completion cues; free-run distance feedback is configurable. Android uses system TTS. [Audio settings](https://support.runna.com/en/articles/8159780-setting-up-and-managing-your-audio-cues) |
| Workout stages | Manual lap recording is distinct from automatic distance splits. [Pace and speed](https://support.strava.com/en-us/articles/15401806-pace-speed) | Open warm-up and hill-rep recovery use explicit advancement; track mode can change automatic interval advancement. [Workout structure](https://support.runna.com/en/articles/15690947-understand-your-runna-workouts) |
| Routes | Load a saved route and receive documented mobile off-route alerts. [Recording guide](https://support.strava.com/en-us/articles/15402137-how-do-i-record-an-activity-on-strava) | Route-navigation parity was not established in the selected official sources |
| GPS reliability | Background permissions and battery restrictions matter; missing GPS is not recoverable simply by drawing a plausible route. [Android GPS troubleshooting](https://support.strava.com/en-us/articles/15402062-troubleshooting-android-gps-issues) | Location settings and competing recordings can affect the evidence used by pace analysis. [Pace Insights](https://support.runna.com/en/articles/14656203-what-are-pace-insights-and-how-do-they-work) |
| Pace adjustment | Not evaluated in this focused recorder baseline | Pace Insights offers a proposed pace update for eligible sessions; acceptance changes targets, not workout structure. Proprietary thresholds remain unknown. [Pace Insights](https://support.runna.com/en/articles/14656203-what-are-pace-insights-and-how-do-they-work) |
| Temporary adjustment | Not evaluated | Not Feeling 100% offers an explicit temporary adjustment and return approach. These competitor options are not reviewed Torto training rules. [Adjustment guide](https://support.runna.com/en/articles/13531498-how-to-use-not-feeling-100) |

## Torto source comparison

| Capability | Current source evidence | Gap or acceptance needed |
| --- | --- | --- |
| Recording lifecycle | `workoutTracker.ts` owns start, pause, resume, finish, discard, checkpoints and account-exit handling; `controls.ts` derives visible controls | Verify native races, screen lock, failure recovery and saved-result consistency on Android |
| Distance/active time | Versioned GPS evidence, segment-aware time and persisted metric edges/splits | Measured-route distance error, stationary drift, pause leakage and battery/thermal evidence |
| Live pace | `liveRunMetrics.ts` computes overall and rolling pace; dashboard labels them separately | No current-split pace field in inspected dashboard; existing partial-km distance/time can inform a carefully validated addition |
| Distance splits | Completed km splits are persisted and the live dashboard charts recent splits | History reads splits but inspected History presentation does not expose the full split analysis |
| Units | `src/domain/units.ts` already supports km/mile conversions, but the current dashboard hardcodes km/min/km and tracker History passes `units="metric"` | Propagate account display preferences through tracker views without changing stored metres/time; this is not an app-wide absence of imperial support |
| Guided stages | `src/domain/tracking/guidedWorkout.ts` advances timed phases with tracker active time, persists phase completion and requires explicit completion for non-time phases | No automatic distance-target completion in this reconciler; manual-open warm-up and hill semantics need authored end conditions rather than guesses |
| Guided audio | `workoutCueEvents.ts` has start, phase, countdown, pause, resume and completion; application/data layers track cue delivery receipts | Standalone-run split/lap announcements, pace alerts and optional resume reminders are separate missing extensions |
| Maps and routes | Accepted location samples exist in local storage | No map/route presentation in inspected run/dashboard/history flows; route rendering, following, privacy and off-route detection are separate projects |
| Manual laps | No manual-lap control or persisted manual-lap model found in the inspected tracker flows | Keep manual laps separate from auto km splits and prescribed workout-stage results |
| Auto-pause | Inspected recorder exposes explicit manual pause/resume; no motion-based auto-pause implementation found | Define and verify free-run motion detection separately from guided recovery timing |
| Post-run analysis | Local receipts, activity history and persisted split evidence exist | Split table, full route, pace graph and workout-stage analysis need presentation/data contracts and device verification |
| Coaching | Deterministic evidence, proposal/review/acceptance and saved candidates already exist | Exact policy approval and authorization still control real prescriptions; competitor behavior cannot supply missing reviewer approval |

These are bounded source findings, not a whole-app absence proof. The repository assessment contains broader architecture and release context.

Important line anchors at this commit: `src/app/run.tsx:27`–34 (recording handlers and composition); `LiveWorkoutDashboard.tsx:40`–45 (pace/splits), `:51`–68 (controls and recent split chart); `src/domain/tracking/liveRunMetrics.ts:131`–140 (rolling pace), `:183`–187 (partial split facts); `src/application/trackerHistory.ts:58` (loaded stored splits); `src/app/(tabs)/history.tsx:23` (current tracker receipts); `src/features/execution/components.tsx:29` (receipt fields); `src/application/backgroundGuidedCues.ts:15`–24 (guided-research-only scope). Paths for unqualified dashboard names are under `src/features/execution/`.

## Proposed implementation sequence

1. **Reproducible baseline and measurement.** Restore the missing generated mascot artifacts identified in the repository assessment, complete dependency installation and rerun checks. Confirm real-device recording before adding more metrics or tuning filters.
2. **Recording and saved-result completeness.** Verify the existing lifecycle, show complete stored splits in History, define current-split versus rolling pace, and make finish/save/recovery outcomes clear.
3. **Route presentation and laps.** Add route display from stored evidence, explicit gap rendering and privacy choices; add idempotent manual laps with independent stage/split identities. Choose a map provider and offline requirements before adding a dependency.
4. **Structured execution.** Define reviewed stage-end semantics for duration, distance, manual/open and recovery work. Persist stage results; keep recovery time running when stationary unless the runner explicitly pauses.
5. **Audio and pause assistance.** Extend deterministic cue events to free runs, distance splits and optional pause reminders. Investigate motion-based auto-pause only with native/device evidence; never repurpose a GPS-speed threshold as a claimed Strava implementation.
6. **Coaching and habit experience.** Connect approved coaching decisions to Moss/Jett, progress and rewards. Preserve rest, uncertainty and explicit acceptance of changes. Watch delivery, social features and route navigation remain separate scopes.

This is an engineering proposal, not an assertion that copying these features alone establishes parity. No new distance filtering, training policy, native dependency or application code was introduced in this investigation.

## Resume the reverse engineering

The strongest acquisition path is an authorized phone with both apps installed from Google Play. Re-run `adb devices -l`; if more than one device is available, ask the user to select the serial before targeting it. Resolve package names, then use REA `pull_adb_package` or the corresponding explicitly targeted ADB commands to retain base and split APKs together.

For each acquired set, record source, acquisition time, version, package, ABI, every file SHA-256 and signing certificates. REA signature self-consistency is not publisher authenticity by itself; compare with an independent known publisher certificate/reference where available. Do not run a re-signed build as if it were the official app.

Then inspect APK declarations, locate recorder/workout classes, trace focused state transitions and persistence, and retain Evidence IDs for every implementation conclusion. Resource and symbol names are candidate entry points, not proof of runtime behavior. Obfuscation, native code, remotely delivered code and server-side policies must remain explicit unknowns.

The supported local invocation is:

```sh
REA_JADX_MCP_JAR=/Users/adityajadhav/projects/torto/competitor-research/tools/jadx-headless-mcp-0.7.1-all.jar \
JAVA_HOME=/opt/homebrew/opt/openjdk@17 \
/Users/adityajadhav/.codex/tools/rea-node/node_modules/node/bin/node \
/Users/adityajadhav/.codex/plugins/cache/rea/rea/6.10.1/scripts/rea.mjs \
inspect-android-package /absolute/path/to/acquired/base.apk --json
```

For compact output, the installed CLI also supports `--detail summary --evidence_output /absolute/new/evidence.json`. Preserve the full output before drawing conclusions. Use ARTEMIS exploration before authoring mobile tests, as required by the supplied project instructions; no new tests were authored here.
