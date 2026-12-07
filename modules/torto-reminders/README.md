# Android reminders

Local Expo module `TortoReminders`. It autolinks from `modules/` and renders a bundled, standalone Android Activity without React Native or a network connection. The other platforms return an unavailable capability result through the TypeScript wrapper.

Initialize the signed-in identity with `setOwner(ownerId)` before scheduling. Call `setOwner(null)` during signout and `setForeground(false)` when backgrounding. The module also clears its foreground hint from Expo lifecycle callbacks. `setForeground(true)` reconciles persisted alarms, but never re-delivers consumed records.

`getCapabilities()` reports Android notification/channel permission, exact-alarm special access, and full-screen special access. `fullScreen` reports permission rather than the app's alarm-style preference. `setAlarmStyle(true, ownerId)` is a separate user opt-in; default is false for each owner. Passing the owner rejects stale cross-account settings updates. Settings entry points never grant permission themselves. Locked reminders retain Android's permitted full-screen notification path. While unlocked, alarm-style reminders automatically create a real `TYPE_APPLICATION_OVERLAY` window when the user explicitly grants `SYSTEM_ALERT_WINDOW` through `openOverlaySettings()`. `getCapabilities().overlays` reports this access. No background Activity launch is used for this display. A direct Activity launch without overlay access remains limited to a foreground app.

The channel is `torto-workout-reminders`. Existing user channel preferences are preserved. Exact alarms use `SCHEDULE_EXACT_ALARM`; denied/revoked access uses `setAndAllowWhileIdle`, whose delivery may be delayed by Android. Force-stop suppresses alarms until the app is reopened; ordinary process death does not. Reboot, package update, clock/timezone changes and exact-alarm access changes re-arm pending records. `scheduledAtMs` is an absolute instant; `timezone` controls its displayed date/time, and timezone changes preserve the intended instant.

`schedule` returns `torto-reminder:<owner-scoped hash>`. Repeating the same id, revision and original instant is idempotent even after delivery/dismissal. Changing revision or original instant replaces the record and invalidates old PendingIntents. `getDeliveryState(nativeId)` returns `scheduled`, `snoozed`, `delivered`, `dismissed` or `unknown`; keep consumed records in JS reconciliation until their plan revision changes. `cancel` removes the record, while `cancelOwner` removes all records for that owner. Notifications and visible scheduled-reminder screens are invalidated along with records. The overlay service checks owner/token/alarm-style validity and keyguard state before displaying and before every action, observes invalidation and screen-off broadcasts, and polls keyguard/permission validity while displayed.

`updatePresentation(ownerId, coach, mossTimerVariant)` updates only pending/snoozed records for the current owner. It preserves alarm times, tokens, original schedule times and consumed records without re-arming alarms.

Notification Snooze and Dismiss actions are native BroadcastReceivers. Snooze rotates the token and schedules ten minutes from the action. Reminders more than six hours late expire silently, and a delivered reminder expires after one hour. Open workout requires an unlocked device, rechecks owner/token/state, and launches `aisensei://workout/<encoded sessionId>`. Supply the workout route's assignment ID in `sessionId`. No native action starts recording.

`preview(payload)` requires a focused foreground app and shows only a temporary screen. Its Snooze/Dismiss actions show feedback and schedule nothing. For an explicit diagnostic test, `schedule({...payload, preview:true})` uses the real alarm/notification engine, including Snooze; Open always routes to `aisensei://tracker`. Neither preview form writes a workout, plan or activity.

The Activity chooses its theme before creation from Android keyguard state: locked reminders stay opaque, and unlocked reminders show a rounded card over the actual underlying screen with native dim-behind. System bars and display cutouts pad the WebView viewport. The display mode is native-owned metadata, and an unlocked card recreates as opaque if it resumes while locked.

WebView requests are limited to an exact synthetic HTTPS host and an asset allowlist. Network/file/content access, extra windows and navigation are blocked. Metadata is served as JSON and rendered with `textContent`, never injected into HTML or JavaScript. Moss defaults to Redrawn Hands, with `mossTimerVariant:'wrist'` available. Timer signals play once and hold the last frame; reduced motion displays a still pose. Assets and Inter font were extracted from the approved local reminder preview.

Validation:

```sh
ANDROID_HOME=/Users/adityajadhav/Library/Android/sdk bash android/gradlew -p android :torto-reminders:testDebugUnitTest
ANDROID_HOME=/Users/adityajadhav/Library/Android/sdk bash android/gradlew -p android :torto-reminders:connectedDebugAndroidTest
```

Unit tests cover delivery/action expiry and owner-scoped IDs. Android instrumentation tests run inside the library test APK, separate from app data, and cover persisted dismissal, idempotence, snooze token rotation, revision replacement, signout cancellation and opt-in defaults.

Automatic unlocked display uses the non-exported `ReminderOverlayService`, with a foreground `shortService` type on Android 14+. Its separate low-importance, silent foreground notification is removed when the overlay closes; the actionable workout notification is retained on timeout or display failure. The service removes its window and WebView on screen lock, owner/token invalidation, permission revocation, replacement, shutdown, or a two-minute timeout (below Android's three-minute short-service limit). Snooze and Dismiss use the existing native engine; Open verifies an unlocked device and launches the existing workout or preview Tracker route without starting recording. Only the latest overlay is shown, and queued actions from a replaced overlay cannot act on its replacement. Exact alarm delivery supplies the user-requested alarm entry point; rejected foreground service/window starts fall back to the already-posted ordinary notification. No dummy window, hidden overlay, or background Activity launch bypass is used.
