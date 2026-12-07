# Jett and Moss animation placement review

Reviewed 7 December 2026 against nmole's latest main, `dc402d5` (Center coach animation during account restoration). All 11 supplied animated WebPs are preserved byte-for-byte in `artifacts/jet/animation/` and `artifacts/moss/animation/`, beside matching Rive exports already added in `7baf20f`. Every WebP was decoded across its complete duration and visually inspected using timeline sheets sampled every half-second, including its final frame. Durations below come from frame timing, not filenames.

This is a placement proposal. No additional product screens or animation triggers were changed in this pass.

## Recommended placements

| Animation | Motion observed | Page and exact position | Playback/trigger |
|---|---|---|---|
| Jett App Opening · 3.0s | Front-facing greeting; hand lifts into an open wave, returns to hips. | Account restoration only: centered stage already present in AuthBoundary. No opening animation in coach selection or Home. | Once while restoring; never delay navigation to finish it. Coach selection retains its image/audio/mouth-timing presentation. |
| Moss App Opening · 4.7s | Front-facing, raises the stopwatch, then returns to neutral. | Same account-restoration-only stage as Jett. Coach selection and Home do not use this opening animation. | Once; use selected coach. It is a greeting, not a signal that a workout timer has started. |
| Jett Waiting Loop · 10.0s | Hands on hips, sideways glance, blink and ear movement. | Chat: 64–80dp mascot beside the pending-response indicator, above the composer. Alternative Tracker setup: right side of the status row, facing left toward the copy. | Only while a real request is pending. Stop immediately on reply, error, cancel or departure. Never insert it into every assistant message. |
| Moss Waiting 45 Right · 15.2s | Three-quarter pose facing right, clipboard/stopwatch held still, blinking and small posture motion. | Chat: left of the pending-response text so Moss faces into it. Alternative Tracker setup: left of the status row, 72–96dp high. | Loop while pending, subject to visibility and reduced-motion settings. This clip is longer than the other waiting loop; do not impose its duration as a loading delay. |
| Jett Wait Signal to Thumbs-Up · 10.0s | Looks toward watch, raises an open wait hand around 3s, changes to thumbs-up around 8s. | Tracker setup: a dedicated 120–144dp stage beside/below GPS readiness copy, above the Start area; never cover the circular button. Also an optional pre-workout ready panel. | Transition animation, not a generic loading loop. Gate its thumbs-up on actual readiness. Requires a verified hold/segment or Rive input; until that exists, use the waiting clip during GPS acquisition and show this only after readiness is confirmed. Do not delay start for the clip. |
| Moss Timer Signal — Redrawn Hands · 6.0s | Holds stopwatch; open palm becomes a thumbs-up near the end. | Tracker setup/pre-workout ready panel: right of the readiness copy, 120–144dp high. | Prefer this hand-drawn variant after visual/native comparison. Same readiness gating as Jett; the timer gesture must not promise a GPS fix or success. |
| Moss Timer Signal — Wrist Turn · 6.0s | Same wait-to-approval sequence with a different palm/wrist treatment. | Same location as Redrawn Hands; keep as an alternate asset, not a second simultaneous mascot. | A/B art option. Pick one Moss timer variant for production. Wrist/hand clarity should be checked at the final small size before choosing. |
| Jett Milestone Celebration · 6.0s | Grins, raises both hands into a quick celebratory clap/gesture, then returns to hips. | Saved activity detail/summary: centered 140–180dp stage after the save-success header and before the distance hero, when a real milestone was earned. Plan: 96–120dp at the right of an earned week-completion card. | Play once per persisted milestone ID; ordinary screen revisits should not re-award it. Only after durable save/completion, not on pressing Finish or on failed save. |
| Moss Milestone Completion · 6.0s | Restrained expression/blink and subtle clipboard/hand acknowledgement; much quieter than Jett. | Same summary/earned Plan milestone stage, using Moss when selected. | Once per earned event. Fits Moss's reserved personality; do not manufacture a larger celebration or extra achievement text. |
| Jett Sleepy Wall Loop · 6.6s | Leans with crossed arms against a vertical line at the image's right; yawns, nods off, brief dream bubble, wakes. | Plan's actual rest/recovery day card, right-aligned against its right edge; 120–144dp high, with day details/CTA at left. Optional Home recovery card when backed by today's plan. | Visible rest card only. Preserve full bounds for ears/dream bubble and align the authored wall with the card edge. Avoid this on active-run pause, loading, health-error or GPS-error screens. |
| Moss Recovery Sleep Loop · 6.8s | Hands in pockets, nodding between awake and asleep, Z marks at left and wall line at right. | Same right-aligned Plan/Home recovery card, 120–144dp high. | Selected coach only; rest-day context rather than a health diagnosis. Preserve space for Z marks and wall. |

## Placement priorities and screen boundaries

1. Per the user's review correction, opening animations belong only in account restoration. Preserve coach selection's synced images, voice and mouth timings; do not substitute opening/waiting Rive clips into that flow. Restoration already centers the opening animation. Check loading text and mascot spacing on short screens. Native edits wait for review of the standalone HTML prototype.
2. Add a small waiting coach to `ChatScreen.tsx` while `chat.busy`. Reuse the existing pending state instead of adding a banner, explanation, or extra mascot panel. The user asked for minimal Chat copy.
3. Add completion variants to `ActivitySummary.tsx` / a persisted milestone presentation only after defining a genuine milestone signal. Keep distance/time/pace and splits readable. A generic successfully saved run can use a small acknowledgement, but should not be labelled a milestone without an earned criterion.
4. Add recovery variants to the selected-day area of `src/app/(tabs)/plan.tsx` and optional `RunHome.tsx` card only when that day is actually authored as rest/recovery. Do not infer rest from missing records.
5. Add timer variants to `TrackerSetup.tsx` after verifying Rive artboards/timeline controls and real readiness transitions. The current setup immediately starts recording after a reliable fix; cosmetic animation must not alter that state machine.

Keep `LiveWorkoutDashboard.tsx` focused on recent pace, distance, active time, average pace, live splits and Pause/Finish. No full-body animation over these values, behind the split bars, inside the start ring, or in the bottom navigation. The current TrackerHomeView start ring also keeps its full hit area.

## Layout and playback rules

- Use the persisted selected coach; never show both characters for the same event.
- Keep the current moss/charcoal background and gold/coral UI accents. Preserve the supplied character colors/transparency; do not recolor the artwork.
- All dimensions above describe stage height in React Native dp. Fit with contain, preserve each clip's aspect ratio, use a shared visual ground line, and avoid crop-to-fill. Width varies substantially (246–440px for a 540px source height); a single square portrait can make characters appear inconsistent in size.
- Animated stages are decorative, pointerEvents none, hidden from accessibility navigation. Actual loading/readiness/save status stays in the existing accessible UI, never communicated solely by the mascot.
- Respect Reduce Motion with a suitable still pose; pause when offscreen, unfocused or backgrounded. One animated mascot per visible screen; avoid continuous celebration or greeting loops.
- Keep actions available immediately. Loading visuals end when the operation ends; restoration must not wait 3–5 seconds for a greeting. Reduced-motion and failed-player fallbacks must still permit the operation.
- Preserve current no-voice Chat. These exports carry visual gestures, not verified lip-sync. Do not replace the audio-aligned onboarding mouth timeline with unrelated opening frames.
- Use native Rive for runtime playback, with explicit artboard/timeline checks for newly exposed kinds. Existing Rive files total far less than the 31.9MB of supplied WebPs. The added WebPs are not imported by app code and do not enlarge the current APK's asset bundle.

## Asset inventory

`artifacts/mascot-animation-catalog.json` records every file, counterpart Rive path, dimensions, frame count, measured duration, byte count, alpha and SHA-256. The files are preserved without conversion. Both Moss timer variants remain available; no source was silently replaced.

The existing Rive files were not assumed to be pixel-identical to these WebP renders. This review establishes the exported motion and intended placements. Newly wired Rive variants still need artboard/timeline and native device verification before claiming runtime parity.
