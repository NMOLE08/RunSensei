# Approved coach motion and reminder implementation

The user approved the two standalone HTML reviews and requested native implementation and whole-app testing. Base main is dc402d5. Work continues in feat/coach-motion-reminders in the existing checkout to preserve Android caches and the supplied uncommitted assets.

## Required behavior

- Opening only during account restoration. Coach selection continues its existing image/audio/mouth-timing synchronization.
- Small selected-coach waiting animation in pending Chat and Tracker GPS preparation; no mascots over recording metrics or controls.
- Genuine saved-run / completed-week milestone acknowledgements, once per owner/event. Authored recovery-day animation only with valid plan evidence; never infer recovery from missing records.
- Alarm-style reminder design uses the selected coach timer signal, Open workout, Snooze 10 minutes, Dismiss. No action starts a run without the existing GPS/start flow.
- Android schedules persist across process death/reboot. Notification actions work without JS. Owner changes, disabled reminders, resolved sessions, review/health hold, plan revision changes cancel obsolete alerts.
- User clarification: alarm-style reminders must appear directly over another unlocked app without a notification tap. This uses an explicit SYSTEM_ALERT_WINDOW grant and a short-lived native application overlay; locked delivery keeps the checked full-screen alarm path. Without the applicable access, expose the missing permission in Settings and retain notification fallback. Do not use restricted USE_EXACT_ALARM. Optional SCHEDULE_EXACT_ALARM access has an inexact fallback.
- Reduced motion, foreground/visibility, one-shot completion, static fallback and error behavior are explicit.

## Parallel ownership and integration

1. coach_motion_runtime: coach renderers, six motion kinds, selected-coach hook and synced selection. Existing Rive files remain runtime assets for React screens.
2. native_reminder_engine: new modules/torto-reminders local Expo module, persisted AlarmManager/receivers/notification/native reminder activity. Hardened local WebView may use the three timer WebPs so it also renders without the JS runtime. API scoped to owner, session/revision, selected coach and scheduled timestamp.
3. motion_screen_placements: pending Chat/Tracker, saved summary and active Plan placements with deterministic eligibility and seen markers.
4. root: reminder date/time policy, scheduling reconciliation, settings and account/AppState lifecycle; integration/build/whole-app verification.

NativeReminderPayload contract: id, ownerId, sessionId (assignment.id for the workout route), revisionId, coach, scheduledAtMs, title, optional durationSeconds, timezone, optional preview and mossTimerVariant. Native getDeliveryState prevents replaying consumed alerts; cancel and setOwner revoke prior-account schedules.

## Verification

Use meaningful pure tests for timezones (including half-hour offsets/DST), permission denial/cancellation, resolution and revision reconciliation, owner switches and milestone eligibility. Existing device behavior was explored with ADB before test authoring. ARTEMIS remains disabled/missing; the user's prior explicit ADB plus unit/backend test authorization applies.

Build a release APK, install on the sole Pixel 8 emulator, inspect selected coach motion, reminders, settings and navigation, test process/background/lock-state behavior and notification actions where available. Exercise tracker start/pause/resume/finish with controlled emulator GPS and an isolated disposable local run if needed; preserve real records and disclose the emulator's limits. Report broad-suite baseline failures separately, do not claim entire app production certification.

Sources: https://developer.android.com/about/versions/14/behavior-changes-14#secure-fsi-notifications ; https://developer.android.com/about/versions/14/changes/schedule-exact-alarms ; https://support.google.com/googleplay/android-developer/answer/13392821
