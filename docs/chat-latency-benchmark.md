# Chat latency investigation — 8 December 2026

## Baseline and findings

Checked out nmole's `main` at `8179b94` (Redis context/history cache, following `f9fac1d` Expo Preview and coach voices), built the unchanged release APK, installed it on `emulator-5554` preserving account data, and sent a new “Review my last run” request. Its default endpoint was Supabase, not Expo Preview. UI polling observed completion between 16.27 and 18.36 seconds; it cannot establish first-token time or Google/server spans.

The authenticated Expo CLI account `adityaaa0986` was denied READ access to the configured nmole project. No Expo or Supabase deployment was performed. Preview measurements and Redis warm-cache comparison therefore remain outstanding. These direct-Vertex results must not be described as Expo production or Preview timings.

| Experiment | Completed calls | Median full reply | Slowest full reply | Median first text |
| --- | ---: | ---: | ---: | ---: |
| Gemini 3.8 Flash, model default, existing prompt/JSON | 9 | 7.169 s | 43.358 s | Same as full reply |
| Same model with LOW thinking | 2 of 3 attempted | 23.740 s | 44.801 s | Same as full reply |
| Gemini 3.5 Flash-Lite, LOW, existing prompt/JSON | 9 | 1.484 s | 1.994 s | Same as full reply |
| Gemini 3.5 Flash-Lite, model default, updated prompt/streaming | 12 | 1.488 s | 1.933 s | 1.101 s |

Google returned 429 Resource exhausted on the third LOW request, after 36.54 seconds. It was retained as a failed sample; no automatic paid retry was made. LOW is not demonstrated to improve this model's latency. Small, sequential samples do not establish tail latency or isolate network/queue/generation contributions. The final row changes model configuration, prompt and transport together; it is not a controlled estimate of the streaming-only effect. The corresponding nonstreaming faster-model row helps distinguish the main model speedup from earlier display.

Google's current model table lists LOW as the lowest supported level for 3.8 Flash, with MEDIUM as default. Flash-Lite 3.5 supports MINIMAL and defaults to MINIMAL. The streaming experiment uses that model default. Full raw timings and synthetic replies are in `chat-latency-benchmark-2026-12-08.json`; no credentials are included.

## Delivered behavior

- Both server adapters use the same Vertex transport. `VERTEX_CHAT_THINKING_LEVEL=low` opts the reviewed 3.8 Flash model into LOW for an experiment. An absent setting preserves the model default, and unreviewed models receive no forced thinking configuration. Production environment values were not changed.
- The app requests SSE using `expo/fetch`, which supports native response-body streaming. Existing JSON deployments and saved-response replays remain compatible.
- Only provisional paragraph text streams. The complete JSON must finish with STOP, pass existing evidence/ID/numerical-prose validation, and be saved before final metric/source cards appear. Failures, cancellation and changed-account/conversation tickets discard provisional text; it is never saved as an assistant answer.
- Exact saved-workout lookups such as “What's my next workout?” bypass Gemini and history loading while retaining auth, evidence validation, reservation/replay/quota, persistence and deletion guards. The Next workout shortcut sends that question. Interpretation, extra context and questions about pain remain model requests. Saved health concerns/hold states suppress the direct workout answer. Redis history is invalidated after direct answers.
- Added a prompt instruction against inventing cadence, consistency, improvement, recovery or effort from distance/time alone. A preliminary Flash-Lite reply mentioned unsupported cadence; it was retained in the raw report. After the instruction, the twelve sampled replies had no cadence claim. This is a small manual quality review, not proof against hallucinations.
- Streamed Expo `expo-chat-headers` timing measures response preparation, not the eventual full stream. Use client first-text/full-reply timings for streamed requests; late Vertex/cache/save spans cannot be represented by initial HTTP headers.

## Android and automated verification

The local adapter verified the existing Supabase account token, used real Gemini and memory-only test reservations/history. It was bound to host loopback and reached through ADB reverse. It did not replace production storage or deploy a backend. A disposable local-HTTP APK was used, then the normal manifest and hosted endpoint were restored for the final APK.

- Same Last run question: local server first text 1.495 s, Gemini completion 1.930 s, whole adapter request 2.680 s; Android completion observed between 2.05 and 4.78 seconds. These are different-backend samples, not a controlled Supabase-versus-Expo comparison.
- Next workout: local adapter completed in 426 ms with no generation call. Android showed saved workout cards by its first 3.14-second UI poll.
- Expo API-only export passes after restoring missing already-declared web dependencies locally; no dependency manifest or lockfile change.
- Final hosted APK built and installed: `../builds/torto-chat-latency-main-arm64.apk`, SHA-256 `6a6e3cd98c2e2e90f6eaf7d9018ec62c62b4eb4cc60ad5b5c270047653f0cb7f`. The compiled bundle has no loopback test endpoint, and native Chat/saved cards render after restart.
- 44 focused tests pass, covering fragmented SSE/escapes, thought filtering, final validation/deletion failures, JSON compatibility, saved lookups, numerical prose, and existing auth/chat lifecycle/evidence/repository behavior. TypeScript and targeted lint pass.
- Full suite: 1211 pass / 34 fail. Failure names exactly match the recorded unchanged baseline; no new failure names. These unrelated failures remain unresolved.

## Preview handoff for nmole

1. Grant the testing account access or run deployment from an authorized Expo account. Do not share tokens in chat.
2. Export with no private dotenv loading:
   `TORTO_CHAT_API_EXPORT=true EXPO_NO_DOTENV=1 npx expo export --platform web --api-only --output-dir .expo/chat-latency-preview`
3. Deploy only Preview, following `coach-chat-deployment.md`; keep the existing production alias/function unchanged. Preserve server-only Supabase/Vertex/Redis secrets.
4. First benchmark `VERTEX_CHAT_MODEL=gemini-3.8-flash` with default thinking, then the same model with `VERTEX_CHAT_THINKING_LEVEL=low`. Compare first text, full reply, errors and coach/fact quality across repeated identical questions and warm/cold Redis states.
5. The faster candidate is `VERTEX_CHAT_MODEL=gemini-3.5-flash-lite`, with the thinking override unset. Recheck pain, gaps, missing data and both voices before any production rollout. The local speed result is promising; no production model switch was made.
6. Build with `EXPO_PUBLIC_COACH_CHAT_URL=<Preview alias>/api/coach-chat`. A normal empty override continues using Supabase and will receive JSON until its server is separately deployed.

Run direct synthetic checks with the existing server-only key in your local shell:

```sh
node scripts/benchmark-coach-chat.cjs gemini-3.8-flash default json /tmp/chat-default.json
node scripts/benchmark-coach-chat.cjs gemini-3.8-flash low json /tmp/chat-low.json
node scripts/benchmark-coach-chat.cjs gemini-3.5-flash-lite default stream /tmp/chat-stream.json
```

## Integration status after requested merge

The combined chat branch now merges coach/GPS commit `0907d93`, retaining nmole's latest main at `8179b94`. Both chat adapters default to `gemini-3.5-flash-lite`; explicit server model overrides still take precedence and must be updated by nmole. Streaming, coach animations, GPS v5, direct starts and on-device-AI removal are retained together. No backend deployment has been performed. See `combined-gps-chat-verification.md` for the repeated checks and deployment handoff.

## References

- [Google thinking levels and model support](https://docs.cloud.google.com/gemini/platform/models/capabilities/thinking)
- [Google generateContent and streamGenerateContent](https://docs.cloud.google.com/gemini-enterprise-agent-platform/reference/models/inference)
