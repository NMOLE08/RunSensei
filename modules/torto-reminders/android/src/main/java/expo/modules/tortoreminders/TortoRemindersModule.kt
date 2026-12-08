package expo.modules.tortoreminders

import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.json.JSONObject

class TortoRemindersModule : Module() {
  private fun engine() = ReminderEngine(appContext.reactContext ?: error("Android context unavailable"))
  private fun settings(action: String) {
    val context = appContext.reactContext ?: error("Android context unavailable")
    val intent = Intent(action, Uri.parse("package:${context.packageName}"))
      .putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    if (intent.resolveActivity(context.packageManager) != null) context.startActivity(intent)
  }
  override fun definition() = ModuleDefinition {
    Name("TortoReminders")
    AsyncFunction("getCapabilities") { engine().capabilities() }
    AsyncFunction("setOwner") { ownerId: String? -> engine().setOwner(ownerId) }
    AsyncFunction("setForeground") { active: Boolean ->
      ReminderEngine.foreground = active
      if (active) engine().reschedule()
    }
    AsyncFunction("schedule") { payload: Map<String, Any?> -> engine().schedule(ReminderPayload.parse(JSONObject(payload))) }
    AsyncFunction("updatePresentation") { ownerId: String, coach: String, mossTimerVariant: String -> engine().updatePresentation(ownerId, coach, mossTimerVariant) }
    AsyncFunction("getDeliveryState") { id: String -> engine().deliveryState(id) }
    AsyncFunction("cancel") { id: String -> engine().cancel(id) }
    AsyncFunction("cancelOwner") { ownerId: String -> engine().cancelOwner(ownerId) }
    AsyncFunction("setAlarmStyle") { enabled: Boolean, ownerId: String? -> engine().setAlarmStyle(enabled, ownerId) }
    AsyncFunction("openOverlaySettings") { settings(Settings.ACTION_MANAGE_OVERLAY_PERMISSION) }
    AsyncFunction("openFullScreenSettings") {
      if (Build.VERSION.SDK_INT >= 34) settings(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT)
      else settings(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
    }
    AsyncFunction("openExactAlarmSettings") {
      if (Build.VERSION.SDK_INT >= 31) settings(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM)
    }
    AsyncFunction("preview") { payload: Map<String, Any?> ->
      val value = ReminderPayload.parse(JSONObject(payload).put("preview", true))
      require(ReminderEngine.foreground && appContext.currentActivity?.hasWindowFocus() == true) { "Preview requires the app in the foreground" }
      require(engine().owner() == value.owner) { "Reminder owner is not current" }
      val activity = appContext.currentActivity ?: error("Activity unavailable")
      activity.runOnUiThread { activity.startActivity(Intent(activity, ReminderActivity::class.java).putExtra("preview", value.json.toString())) }
    }
    OnActivityEntersBackground { ReminderEngine.foreground = false }
    OnDestroy { ReminderEngine.foreground = false }
  }
}
