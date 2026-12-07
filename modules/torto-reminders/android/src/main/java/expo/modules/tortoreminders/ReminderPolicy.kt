package expo.modules.tortoreminders

import java.security.MessageDigest

internal object ReminderPolicy {
  const val DELIVERY_GRACE_MS = 6 * 60 * 60 * 1000L
  const val RINGING_LIFETIME_MS = 60 * 60 * 1000L
  const val SNOOZE_MS = 10 * 60 * 1000L
  fun nativeId(owner: String, id: String): String {
    val bytes = MessageDigest.getInstance("SHA-256").digest("${owner.length}:$owner$id".toByteArray(Charsets.UTF_8))
    return "torto-reminder:" + bytes.joinToString("") { "%02x".format(it.toInt() and 255) }
  }
  fun canDeliver(owner: String?, recordOwner: String, state: String, scheduled: Long, now: Long): Boolean =
    owner != null && owner == recordOwner && state == "pending" && now >= scheduled && now - scheduled <= DELIVERY_GRACE_MS
  fun canAct(owner: String?, recordOwner: String, state: String, shownAt: Long, now: Long): Boolean =
    owner != null && owner == recordOwner && state == "ringing" && shownAt > 0 && now >= shownAt && now - shownAt <= RINGING_LIFETIME_MS
}
