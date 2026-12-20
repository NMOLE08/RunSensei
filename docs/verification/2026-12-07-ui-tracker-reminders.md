# UI, Tracker, and reminder verification · 7 December 2026

- [x] Summary shows the selected coach for ordinary saved activities; storage badge and GPS metric-version explanation removed.
- [x] History cards retain padding, align their metrics, and link to the saved activity. Selected coach and activity speech bubble sit at the bottom.
- [x] Gemini prompt requests one or two sentences by default and preserves verified fact cards. Not deployed by user request; nmole handoff is in `docs/coach-chat-deployment.md`.
- [x] On-device AI removed: source/runtime/screens/downloads/dependency/plugin/native flags and accelerator assets. Existing `ai-models` downloads are removed on upgrade. APK contains no llama, ggml, gguf, or Hexagon assets/libraries.
- [x] Android Tracker: reproduced old navigation reset after Start with background permission denied. Fixed foreground-only location start/Resume/lifecycle handling and routine same-account auth refresh. Selected “While using the app” in the real permission dialog; recording and Pause/Resume work with `ACCESS_BACKGROUND_LOCATION=false`. Foreground location service remains running while the screen is locked. Temporary recording discarded, existing activity retained. Emulator GPS was not used to certify field accuracy.
- [x] One-minute lock-screen reminder: scheduled through Settings with screen/keyguard locked; on the final build, the rendered coach was captured after the one-minute trigger (65 seconds on the final follow-up build), ReminderActivity was foreground, keyguard still showing, and the animated full-screen alarm plus Open/Snooze/Dismiss controls were visible. Dismiss returned to the existing app screen.
- [x] Direct one-minute reminder over Clock without a notification tap. A recording starting before the trigger shows Clock, then the rendered selected-coach animation and actions. Clock remains the top resumed Activity while TYPE_APPLICATION_OVERLAY is displayed. The final follow-up repeats this test with the preview’s 146px card inset, matching typography/icons/actions, and no competing heads-up banner. Notification inspection confirms no ordinary workout notification during the direct display; only mandatory silent Android service/overlay entries remain. Open workout opens Tracker without starting recording. Display-over-apps access was explicitly enabled through Android Settings. Android Settings itself hides non-system overlays (HIDE_NON_SYSTEM_OVERLAY_WINDOWS), so that protected screen is not counted as a visual pass.

## Automated checks

TypeScript, changed-file ESLint, and whitespace checks pass. Final focused Tracker/auth/chat/motion/reminder suites: 116 tests pass. Existing native ReminderPolicy tests: 3 pass. Final full Jest run: 1,187 pass, 34 fail. A separate untouched HEAD archive produced the same 34 failing test names (1,200 passing before retired local-AI tests were removed); no new failing test names. Failures concern legacy planner expectations/migrations and older design-token expectations. Runtime UI import tests mock the native animation renderer rather than loading its ESM/native implementation.

## Environment

Sole connected Android emulator: emulator-5554 (arm64). ARTEMIS is disabled and its configured installation is missing. The user explicitly authorized ADB exploration and existing-test updates instead. iOS and physical GPS field accuracy were not verified.
