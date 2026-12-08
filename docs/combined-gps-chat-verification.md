# Combined GPS and streamed-chat verification — 8 December 2026

## Combined changes

This merge combines coach/GPS branch commit `0907d93` with streamed-chat commit `a3c5ac0` and nmole's main `8179b94`. Merge conflicts preserve nmole's Moss/Jett voices, the animated waiting coach and early streamed text. Home direct starts, GPS v5, isolated SQLite writes, reminder overlays and on-device-AI removal remain included.

Both server adapters now default to `gemini-3.5-flash-lite` when no nonempty model override exists. An existing explicit `VERTEX_CHAT_MODEL=gemini-3.8-flash` still takes precedence; nmole must update/remove that override. The weekly planner is unchanged. Early text is transient; final metric/source cards still require validated JSON and successful persistence.

## Repeated checks

- 149 focused tests pass across 16 suites, including the shared model-default regression, streaming/JSON compatibility, chat security/lifecycle/evidence, GPS speed/distance cases, SQLite contention, direct starts and tracker presentation.
- TypeScript and changed-file lint pass.
- Full suite: 1,243 pass, 34 fail across 183 suites. All failing names match the recorded baseline; none were added by this merge.
- Expo API-only export succeeds for `/api/coach-chat`.
- Twelve real Vertex calls used the implicit new default, with no CLI/model environment override: median first text **1.156 s**, median full reply **1.513 s**, slowest **2.767 s**. All twelve passed answer validation, covering both coach voices, health concerns, missing distance and GPS gaps. Small samples do not establish production tail latency.
- Raw synthetic results are included under `combinedDefaultRetest` in `chat-latency-benchmark-2026-12-08.json`.
- Combined hosted Android APK builds successfully and contains no llama/ggml/gguf/Hexagon entries. Native verification results follow below.

## Deployment note for nmole

See the pending combined-build section of `coach-chat-deployment.md`. No backend deployment or production secret update was performed in this chat. Update/remove the old model override in both Expo Preview and Supabase, remove the stale LOW-thinking experiment, deploy the merged API/function, preserve JWT checks and existing Redis/auth/quota/deletion controls, and confirm streamed replies plus final cards on Preview before production promotion. The normal APK uses the existing Supabase function until it is deployed; installing the APK alone cannot change Google's deployed model setting.

Expo account `adityaaa0986` lacks access to the nmole project. The real-Gemini local adapter and native checks are not claimed as hosted Preview verification. Physical-phone GPS accuracy against Strava remains unverified.

## Checkpoint status

At this checkpoint, the merged hosted APK is built/installed and the controlled GPS replay reached recording with foreground-only permission, background/screen-off return and Pause. Native Resume/Finish and the combined streaming-client recheck are still in progress; no completion claim is made for those remaining steps. Further first-text optimization was requested after reviewing the initial results. The screenshot's third-party timing figures are targets to verify, not established benchmarks for this app.
