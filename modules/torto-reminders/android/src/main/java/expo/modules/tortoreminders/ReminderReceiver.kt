package expo.modules.tortoreminders

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class ReminderReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val id = intent.getStringExtra("id") ?: return
    val token = intent.getStringExtra("token") ?: return
    val engine = ReminderEngine(context)
    when(intent.action) {
      "expo.modules.tortoreminders.fire" -> engine.fire(id, token)
      "expo.modules.tortoreminders.expire" -> engine.expire(id, token)
      "expo.modules.tortoreminders.snooze" -> engine.act(id, token, "snooze")
      "expo.modules.tortoreminders.dismiss" -> engine.act(id, token, "dismiss")
    }
  }
}

class ReminderBootReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action in setOf(Intent.ACTION_BOOT_COMPLETED, Intent.ACTION_MY_PACKAGE_REPLACED, Intent.ACTION_TIME_CHANGED, Intent.ACTION_TIMEZONE_CHANGED, "android.app.action.SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED")) {
      ReminderEngine(context).reschedule()
    }
  }
}
