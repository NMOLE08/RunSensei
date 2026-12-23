package expo.modules.tortoreminders

import android.Manifest
import android.app.AlarmManager
import android.app.Notification
import android.app.KeyguardManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.media.AudioAttributes
import android.media.RingtoneManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import org.json.JSONObject
import java.util.UUID

internal class ReminderEngine(context: Context) {
  private val context = context.applicationContext
  private val prefs = this.context.getSharedPreferences("torto_reminders_v1", Context.MODE_PRIVATE)
  private val alarms = this.context.getSystemService(AlarmManager::class.java)
  private val notifications = this.context.getSystemService(NotificationManager::class.java)
  private val notificationOnly = this.context.packageManager
    .getApplicationInfo(this.context.packageName, PackageManager.GET_META_DATA)
    .metaData?.getBoolean("expo.modules.tortoreminders.NOTIFICATION_ONLY") == true
  companion object {
    private const val CHANNEL = "torto-workout-reminders"
    const val CHANGED = "expo.modules.tortoreminders.CHANGED"
    private val lock = Any()
    @Volatile var foreground = false
  }
  fun owner(): String? = prefs.getString("owner", null)
  private fun records(): JSONObject = try { JSONObject(prefs.getString("records", "{}")!!) } catch (_: Exception) { JSONObject() }
  private fun save(records: JSONObject) { check(prefs.edit().putString("records", records.toString()).commit()) { "Cannot persist reminders" } }
  private fun changed() { context.sendBroadcast(Intent(CHANGED).setPackage(context.packageName)) }
  private fun channel() {
    if (Build.VERSION.SDK_INT < 26) return
    val value = NotificationChannel(CHANNEL, "Run reminders", NotificationManager.IMPORTANCE_HIGH).apply {
      description = "Your scheduled Torto workouts"
      lockscreenVisibility = Notification.VISIBILITY_PRIVATE
      enableVibration(true)
      setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION), AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_EVENT).build())
    }
    notifications.createNotificationChannel(value)
  }
  private fun builder() = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(context, CHANNEL) else Notification.Builder(context)
  fun capabilities(): Map<String, Boolean> {
    channel()
    val permitted = Build.VERSION.SDK_INT < 33 || context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
    return mapOf("available" to true, "notificationOnly" to notificationOnly,
      "overlays" to (!notificationOnly && Build.VERSION.SDK_INT >= 26 && Settings.canDrawOverlays(context)),
      "notifications" to (permitted && notifications.areNotificationsEnabled() && (Build.VERSION.SDK_INT < 26 || notifications.getNotificationChannel(CHANNEL)?.importance != NotificationManager.IMPORTANCE_NONE)),
      "exactAlarms" to (!notificationOnly && (Build.VERSION.SDK_INT < 31 || alarms.canScheduleExactAlarms())),
      "fullScreen" to (!notificationOnly && (Build.VERSION.SDK_INT < 34 || notifications.canUseFullScreenIntent())))
  }
  fun setAlarmStyle(enabled: Boolean, expectedOwner: String? = null) = synchronized(lock) {
    val currentOwner = owner() ?: error("No current reminder owner")
    require(expectedOwner == null || currentOwner == expectedOwner) { "Reminder owner is not current" }
    check(prefs.edit().putBoolean(ReminderPolicy.nativeId(currentOwner, "alarm-style"), enabled).commit())
    if (!enabled) changed()
  }
  fun alarmStyle(): Boolean {
    if (notificationOnly) return false
    val currentOwner = owner() ?: return false
    return prefs.getBoolean(ReminderPolicy.nativeId(currentOwner, "alarm-style"), false)
  }
  fun setOwner(value: String?) = synchronized(lock) {
    require(value == null || value.isNotBlank() && value.length <= 256)
    if (owner() != value || value == null) {
      // Invalidate the owner before cancelling: an already-dispatched action must fail closed.
      check(prefs.edit().putString("owner", value).commit())
      val all = records()
      for (id in all.keys().asSequence().toList()) {
        val record = all.optJSONObject(id) ?: continue
        if (value == null || record.optJSONObject("payload")?.optString("ownerId") != value) {
          cancelPlatform(id, record); all.remove(id)
        }
      }
      save(all); changed()
    }
  }
  private fun alarmIntent(id: String, record: JSONObject, action: String = "fire") = Intent(context, ReminderReceiver::class.java)
    .setAction("expo.modules.tortoreminders.$action")
    .setData(Uri.Builder().scheme("torto-reminder").authority(action).appendPath(id).appendPath(record.getString("token")).build())
    .putExtra("id", id).putExtra("token", record.getString("token"))
  private fun broadcast(id: String, record: JSONObject, action: String = "fire") = PendingIntent.getBroadcast(context, 0, alarmIntent(id, record, action), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  private fun activityIntent(id: String, record: JSONObject) = Intent(context, ReminderActivity::class.java)
    .setData(Uri.Builder().scheme("torto-reminder").authority("show").appendPath(id).appendPath(record.getString("token")).build())
    .putExtra("id", id).putExtra("token", record.getString("token"))
  private fun cancelPlatform(id: String, record: JSONObject) {
    for (action in listOf("fire", "snooze", "dismiss", "expire")) {
      val pending = PendingIntent.getBroadcast(context, 0, alarmIntent(id, record, action), PendingIntent.FLAG_NO_CREATE or PendingIntent.FLAG_IMMUTABLE)
      if (pending != null) { if (action == "fire" || action == "expire") alarms.cancel(pending); pending.cancel() }
    }
    PendingIntent.getActivity(context, 0, activityIntent(id, record), PendingIntent.FLAG_NO_CREATE or PendingIntent.FLAG_IMMUTABLE)?.cancel()
    notifications.cancel(id, 1)
  }
  private fun arm(id: String, record: JSONObject) {
    val at = record.getJSONObject("payload").getLong("scheduledAtMs")
    val pending = broadcast(id, record)
    try {
      if (!notificationOnly && (Build.VERSION.SDK_INT < 31 || alarms.canScheduleExactAlarms())) alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pending)
      else alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pending)
    } catch (_: SecurityException) { alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pending) }
  }
  fun schedule(payload: ReminderPayload): String = synchronized(lock) {
    require(owner() == payload.owner) { "Reminder owner is not current" }
    require(payload.at > System.currentTimeMillis()) { "Reminder must be in the future" }
    val id = payload.nativeId
    val all = records()
    val old = all.optJSONObject(id)
    val prior = old?.optJSONObject("payload")
    if (prior != null && prior.optString("revisionId") == payload.revision && old.optLong("originalAt") == payload.at) return@synchronized id
    if (old != null) cancelPlatform(id, old)
    val record = JSONObject().put("payload", payload.json).put("token", UUID.randomUUID().toString()).put("state", "pending").put("originalAt", payload.at)
    all.put(id, record); save(all)
    try { arm(id, record) } catch (error: Exception) { all.remove(id); save(all); throw error }
    changed(); id
  }
  fun updatePresentation(ownerId: String, coach: String, mossTimerVariant: String) = synchronized(lock) {
    require(ownerId == owner()) { "Reminder owner is not current" }
    require(coach in listOf("moss", "jett")) { "Invalid coach" }
    require(mossTimerVariant in listOf("redrawn", "wrist")) { "Invalid timer variant" }
    val all = records()
    for (id in all.keys()) {
      val record = all.optJSONObject(id) ?: continue
      val payload = record.optJSONObject("payload") ?: continue
      if (record.optString("state") == "pending" && payload.optString("ownerId") == ownerId) {
        payload.put("coach", coach).put("mossTimerVariant", mossTimerVariant)
      }
    }
    save(all)
  }
  fun cancel(id: String) = synchronized(lock) {
    val all = records(); val record = all.optJSONObject(id) ?: return@synchronized
    all.remove(id); save(all); cancelPlatform(id, record); changed()
  }
  fun cancelOwner(value: String) = synchronized(lock) {
    val all = records()
    for (id in all.keys().asSequence().toList()) {
      val record = all.optJSONObject(id) ?: continue
      if (record.optJSONObject("payload")?.optString("ownerId") == value) { all.remove(id); cancelPlatform(id, record) }
    }
    save(all); changed()
  }
  fun deliveryState(id: String): String = synchronized(lock) {
    val record = records().optJSONObject(id) ?: return@synchronized "unknown"
    if (record.getJSONObject("payload").optString("ownerId") != owner()) return@synchronized "unknown"
    when(record.optString("state")) {
      "pending" -> if(record.optBoolean("snoozed")) "snoozed" else "scheduled"
      "ringing", "opened" -> "delivered"
      "dismissed", "expired" -> "dismissed"
      else -> "unknown"
    }
  }
  fun remainingLifetime(id: String): Long = synchronized(lock) {
    (records().optJSONObject(id)?.optLong("shownAt", 0L) ?: 0L) + ReminderPolicy.RINGING_LIFETIME_MS - System.currentTimeMillis()
  }
  fun ringing(id: String, token: String): ReminderPayload? = synchronized(lock) {
    val r = records().optJSONObject(id) ?: return@synchronized null
    if (r.optString("token") != token) return@synchronized null
    val payload = runCatching { ReminderPayload.parse(r.getJSONObject("payload")) }.getOrNull() ?: return@synchronized null
    if (!ReminderPolicy.canAct(owner(), payload.owner, r.optString("state"), r.optLong("shownAt"), System.currentTimeMillis())) return@synchronized null
    payload
  }
  fun fire(id: String, token: String) = synchronized(lock) {
    val all = records(); val record = all.optJSONObject(id) ?: return@synchronized
    if (record.optString("token") != token) return@synchronized
    val payload = runCatching { ReminderPayload.parse(record.getJSONObject("payload")) }.getOrNull() ?: return@synchronized
    val now = System.currentTimeMillis()
    if (!ReminderPolicy.canDeliver(owner(), payload.owner, record.optString("state"), payload.at, now)) {
      if (record.optString("state") == "pending" && now - payload.at > ReminderPolicy.DELIVERY_GRACE_MS) { record.put("state", "expired"); save(all); cancelPlatform(id, record) }
      return@synchronized
    }
    record.put("state", "ringing").put("shownAt", now); save(all)
    armExpiry(id, record)
    val unlocked = !context.getSystemService(KeyguardManager::class.java).isKeyguardLocked
    val overlay = alarmStyle() && unlocked && Build.VERSION.SDK_INT >= 26 && Settings.canDrawOverlays(context)
    if (overlay) {
      // A successful direct overlay owns presentation; never post a competing heads-up banner.
      notifications.cancel(id, 1)
      runCatching { context.startForegroundService(Intent(context, ReminderOverlayService::class.java).putExtra("id", id).putExtra("token", token)) }
        .onFailure { showNotificationFallback(id, token) }
    } else showNotificationFallback(id, token)
  }
  /** A display failure may fall back only while this exact reminder is still actionable. */
  fun showNotificationFallback(id: String, token: String) = synchronized(lock) {
    val payload = ringing(id, token) ?: return@synchronized
    val record = records().optJSONObject(id) ?: return@synchronized
    channel()
    val show = PendingIntent.getActivity(context, 0, activityIntent(id, record), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    val public = builder().setSmallIcon(R.drawable.torto_reminder_icon).setContentTitle("Torto run reminder").setContentText("Your workout is ready").build()
    val notification = builder()
      .setSmallIcon(R.drawable.torto_reminder_icon).setContentTitle("Time for your run.").setContentText(payload.title)
      .setCategory(if(alarmStyle()) Notification.CATEGORY_ALARM else Notification.CATEGORY_REMINDER).setVisibility(Notification.VISIBILITY_PRIVATE).setPublicVersion(public)
      .setContentIntent(show).setDeleteIntent(broadcast(id, record, "dismiss"))
      .setAutoCancel(false).setPriority(Notification.PRIORITY_HIGH)
      .addAction(Notification.Action.Builder(null, "Snooze 10 min", broadcast(id, record, "snooze")).build())
      .addAction(Notification.Action.Builder(null, "Dismiss", broadcast(id, record, "dismiss")).build())
    if (Build.VERSION.SDK_INT >= 26) notification.setTimeoutAfter(remainingLifetime(id).coerceAtLeast(1))
    if (alarmStyle() && context.getSystemService(KeyguardManager::class.java).isKeyguardLocked && capabilities()["fullScreen"] == true) notification.setFullScreenIntent(show, true)
    if (capabilities()["notifications"] == true) runCatching { notifications.notify(id, 1, notification.build()) }
  }
  private fun armExpiry(id: String, record: JSONObject) {
    alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, record.getLong("shownAt") + ReminderPolicy.RINGING_LIFETIME_MS, broadcast(id, record, "expire"))
  }
  fun expire(id: String, token: String) = synchronized(lock) {
    val all = records(); val record = all.optJSONObject(id) ?: return@synchronized
    if (record.optString("token") == token && record.optString("state") == "ringing" && System.currentTimeMillis() - record.optLong("shownAt") >= ReminderPolicy.RINGING_LIFETIME_MS) {
      record.put("state", "expired"); save(all); cancelPlatform(id, record); changed()
    }
  }
  fun act(id: String, token: String, action: String): ReminderPayload? = synchronized(lock) {
    val payload = ringing(id, token) ?: return@synchronized null
    val all = records(); val record = all.getJSONObject(id)
    cancelPlatform(id, record)
    if (action == "snooze") {
      record.getJSONObject("payload").put("scheduledAtMs", System.currentTimeMillis() + ReminderPolicy.SNOOZE_MS)
      record.put("token", UUID.randomUUID().toString()).put("state", "pending").put("snoozed", true)
      save(all); arm(id, record)
    } else {
      require(action == "dismiss" || action == "open")
      record.put("state", if(action == "open") "opened" else "dismissed"); save(all)
    }
    changed(); payload
  }
  fun reschedule() = synchronized(lock) {
    val all = records(); val now = System.currentTimeMillis()
    for (id in all.keys().asSequence().toList()) {
      val record = all.optJSONObject(id) ?: continue
      val payload = runCatching { ReminderPayload.parse(record.getJSONObject("payload")) }.getOrNull()
      if (payload == null || payload.owner != owner()) { cancelPlatform(id, record); all.remove(id); continue }
      if (record.optString("state") == "pending") {
        if (now - payload.at > ReminderPolicy.DELIVERY_GRACE_MS) { record.put("state", "expired"); cancelPlatform(id, record) }
        else arm(id, record)
      } else if (record.optString("state") == "ringing" && now - record.optLong("shownAt") > ReminderPolicy.RINGING_LIFETIME_MS) {
        record.put("state", "expired"); cancelPlatform(id, record)
      } else if (record.optString("state") == "ringing") {
        armExpiry(id, record)
      }
    }
    save(all)
  }
}
