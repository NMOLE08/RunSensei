# Flash-Lite first-text study — 9 December 2026

## Saved checkpoint and scope

Merged GPS/coach changes and the Flash-Lite default are saved and pushed in `0cd0a37` on `feat/chat-response-latency`. This follow-up keeps **standard billing only**, per the user. No Priority PayGo request, production deployment or secret update was made. The desired first visible text is 200–300 ms; **that target has not been achieved**.

## Measurements

The benchmark now separates response headers, first body bytes, first non-thought model text, first extractable paragraph text and full validated completion. It also records output/thinking tokens, chunk count and served traffic type where returned. No credentials or private account data are logged.

| Direct Vertex cohort | Calls | Median first visible text | Median full validated reply |
| --- | ---: | ---: | ---: |
| Instrumented checkpoint settings | 12 | 4.816 s | 5.252 s |
| Explicit MINIMAL + paragraph-first schema | 12 | 1.647 s | 2.053 s |

All twenty-four replies passed final contract validation. These sequential cohorts had large variation before Google's first body chunk; they do not prove a causal threefold speedup. The second cohort ranged from 1.054 to 10.135 seconds to first visible text. The previous merged-default cohort had a 1.156-second first-text median and a 1.513-second full-reply median, showing why slow and fast samples must both be retained.

Most observed delay occurred before the first Google text chunk; the trace cannot split network, provider waiting and prefill time. Once streaming started, the approximate structured-output rate was about 334 tokens/second in the second cohort. This estimate counts JSON output and uses total candidate tokens divided by first-to-last text-chunk span; the first chunk already contains tokens, so this is not a precise model-generation throughput benchmark or a comparison with a vendor SLA.

A six-pair interleaved trial shortened the core prompt by about twenty-seven percent while retaining both voice definitions. It produced a modest median difference but lost the earlier-GPS-gap focus in one reply and weakened another response. **The shortened prompt was rejected; the fuller checkpoint prompt is retained.**

Raw samples and replies are in `chat-first-text-study-2026-12-09.json`.

## Shipped improvements

- Flash-Lite explicitly uses its supported MINIMAL thinking level. Other model defaults and the reviewed 3.8 Flash LOW experiment remain scoped to their supported models.
- Structured output explicitly generates paragraphs first, then fact IDs, source IDs and suggested questions. Prose streams immediately as available; cards still wait for final validation and successful save.
- SSE responses set `Cache-Control: no-store, no-transform` and disable intermediary buffering where supported.
- After authentication/evidence validation, owner-scoped history reads overlap reservation work. Gemini generation still waits for successful reservation and history retrieval. Direct saved lookups skip history/model calls. Quota, replay, deletion, final validation and persistence gates remain.
- Android's bundle task now tracks `EXPO_PUBLIC_COACH_CHAT_URL` as an input. Changing the endpoint forces a fresh bundle. Verification caught an initial stale bundle calling Supabase; that sample is excluded from new-server performance claims. The corrected local build contains its test URL, while the final hosted bundle must not.
- The runnable benchmark supports bounded sample counts and offline dry runs, without automatic retries on quota/access errors.

## Native verification

The endpoint-verified combined APK reached the authenticated loopback adapter and real Flash-Lite. Google first text was 1.502 s and completion 2.068 s; the whole local request took 2.997 s. UI completion was observed between 2.07 and 5.53 seconds. The direct saved-workout query made no model call; its authenticated adapter request took 2.400 s in this sample. These are not hosted Preview timings; their auth/network variability is part of the measured experience.

The combined GPS build completed direct start, background/screen-off recording, Pause, Resume and Finish with background location denied. A 44 m emulator input displayed 0.03 km with a GPS-gap indicator. This verifies lifecycle/persistence, not field accuracy or Strava parity.

## Deployment for nmole

Use the pending combined-build section in `coach-chat-deployment.md`. Set/remove stale model overrides so `gemini-3.5-flash-lite` is selected in both Expo and Supabase; the code pins MINIMAL. Deploy Preview from this combined branch, verify real first-text/full-reply timings and warm/cold Redis behavior, then deploy the normal Supabase function when ready. Keep keys server-only and JWT checks enabled. The installed hosted APK continues using the existing server until deployment.

Expo project access remains denied to the current account, so hosted pipeline measurements and deployment cannot be claimed. Further first-text work should use the actual Preview region/network and measured server spans. Standard on-demand service does not establish a 200–300 ms end-to-end guarantee.

## References

- [Flash-Lite thinking levels](https://docs.cloud.google.com/gemini/platform/models/gemini/3-5-flash-lite)
- [Structured-output property ordering](https://docs.cloud.google.com/gemini/platform/models/capabilities/control-generated-output)
- [Google consumption options](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/deploy/consumption-options)


## Final validation

- 151 focused tests pass across sixteen suites. Full suite: 1,245 pass / 34 fail; failing names exactly match the recorded baseline.
- TypeScript, changed-file lint and Expo API-only export pass.
- Final combined hosted APK built and installed with no local test URL and no on-device-AI assets/libraries. SHA-256: `3a63f2e06faa43a0b260007e40a984ec309fcd0c3330284e0165b0e41c1a157c`.
- APK: `../builds/torto-coach-gps-streaming-arm64.apk` in the parent workspace.
- The benchmark baseline model change reduced the median full reply from 7.169 seconds (3.8 Flash) to about 1.5 seconds (3.5 Flash-Lite), roughly seventy-nine percent in those samples. Later configuration cohorts are variable and must not be used as an isolated causal estimate.
- The temporary GPS test walk triggered the pre-existing cloud cleanup error on deletion. After restart, local removal was confirmed and the original run remained; no forced cloud overwrite was performed.
