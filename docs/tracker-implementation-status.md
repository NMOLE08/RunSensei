# Tracker UI implementation and delivery record

30 November 2026. Base commit: `80ecb5a`. Branch: `feat/tracker-ui-live-splits`.

## Delivered behavior

- Map-free tracker Home and GPS setup using Torto coral/moss/butter/ivory accents.
- Recording hero with trusted recent pace or active-time fallback, three matching distance/time/average-pace cards, and fixed Pause/Resume/Finish controls. Elapsed time is not displayed while recording.
- Compact split comparison with completed average-pace bars and a distinct ongoing split. The ongoing fill comes from recorded partial distance; its pace comes from that split's active time/distance. Missing/gappy/stale evidence suppresses live pace. An unfinished bar is not persisted as a completed split.
- Recovery notice above secondary content, actionable Finish for interrupted sessions, and setup/live shell separation to avoid carrying setup scroll offset into a run.
- Owner-scoped saved activity detail, complete stored split chart/table, History links and confirmed deletion with failure feedback. Research check-in routing and legacy History are preserved.
- Owner-scoped metric/imperial display preference with shared write/read ordering across screen instances. Stored metres/time and native kilometre boundaries remain unchanged.
- Android autolinking command now runs from the Android directory expected by the existing helper.

[Recording](images/tracker-recording.png) and [paused](images/tracker-paused.png) images show actual Android rendering of source components with explicitly labeled synthetic props. They establish UI presentation, not recording accuracy, auth, persistence or backend behavior.

## Validation on this branch

| Check | Result |
| --- | --- |
| Frozen-lockfile dependency install | Completed during investigation |
| Existing full Jest suite | 147 passed / 3 failed-to-load suites; **895 runnable tests passed** |
| Targeted ESLint on changed source | Passed |
| `git diff --check` | Passed |
| TypeScript | Two baseline missing mascot timing JSON imports |
| Android ARM64 debug assemble | **Passed**, 13 seconds, 412 tasks |
| Debug APK signature verification | Passed Android SDK apksigner verification |
| Debug APK installation | Passed on emulator-5554, Android 17 ARM64 |
| Component runtime inspection | Recording, paused, stale and other labeled fixtures explored; compact bars and matching cards inspected |
| Full production JS export | Fails at missing generated Jett mascot frame assets |

The three failed suites are `jettLipSync`, `mascotLipSync` and `coachMascotAssets`; these already failed before UI changes. Missing timing imports are `artifacts/jett-lipsync/timing/jett-intro-mouth-cues.json` and `artifacts/moss-lipsync/timing/moss-intro-mouth-cues.json`. Production Expo Router also resolves missing frame assets via `src/features/developer/jettLipSyncAssets.ts` and coach screens. No fabricated cues, replacement tests or misleading asset stubs were added.

The two migration suites require a `python` command; validation exposed the existing installed Python 3 interpreter through a temporary PATH alias. No test source was authored or modified. ARTEMIS tools were unavailable; the supplied instruction requires ARTEMIS exploration before authoring new tests, so only existing tests and ADB exploration were used.

## Reproduction

From repository root:

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm test
pnpm typecheck
```

Use an environment with `python` mapped to Python 3 for the existing migration tests. From `android`, with Android SDK/JDK 17 configured:

```sh
bash ./gradlew :app:assembleDebug -PreactNativeArchitectures=arm64-v8a --console=plain
```

A local standard Android debug keystore is required at `android/app/debug.keystore`; it is deliberately ignored by Git. This is a debug certificate, not a production signing key.

APK output: `android/app/build/outputs/apk/debug/app-debug.apk` (105.5 MiB).

SHA-256: `3fb5ecdc8e28db86d381b0c8fc83680623ab32f9f9b2154fb8d69314b9a6c33d`.

The debug APK requires Metro; it does not contain a standalone release JS bundle. UI review used a separate, labeled component harness outside this repository, served through ADB reverse on port 8089. The review harness is not a production auth bypass and is not included in the commit. APKs, competitor artifacts, decompiled code, raw model outputs and generated native binaries are excluded from Git.

## Remaining implementation and release dependencies

The [implementation plan](tracking-improvement-plan.md) retains explicit work packages and acceptance gates. Restore mascot artifacts from their real source inputs (Jett raw frames are absent), or separately isolate the optional mascot feature with an intentional product decision. Then repeat full typecheck, standalone bundling and the actual app workflow.

Production Google authentication remains required. A local development identity, local API/Postgres and offline replication are still proposed work. Native notification actions, standalone cue expansion, manual laps and outdoor accuracy/background/battery acceptance are not delivered by this UI commit. Existing V3 tracking is preserved; experimental V4 is not activated.
