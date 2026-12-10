package expo.modules.tortoreminders

import org.json.JSONObject
import java.util.TimeZone

internal data class ReminderPayload(val json: JSONObject) {
  val id: String get() = json.getString("id")
  val owner: String get() = json.getString("ownerId")
  val session: String get() = json.getString("sessionId")
  val revision: String get() = json.getString("revisionId")
  val at: Long get() = json.getLong("scheduledAtMs")
  val title: String get() = json.getString("title")
  val preview: Boolean get() = json.optBoolean("preview", false)
  val nativeId: String get() = ReminderPolicy.nativeId(owner, id)
  companion object {
    fun parse(json: JSONObject): ReminderPayload {
      for (key in listOf("id", "ownerId", "sessionId", "revisionId", "title", "timezone")) {
        val value = json.getString(key)
        require(value.isNotBlank() && value.length <= if (key == "title") 200 else 256) { "Invalid $key" }
      }
      require(json.getString("coach") in listOf("moss", "jett")) { "Invalid coach" }
      require(!json.has("mossTimerVariant") || json.getString("mossTimerVariant") in listOf("redrawn", "wrist")) { "Invalid timer variant" }
      require(json.getDouble("scheduledAtMs").isFinite() && json.getLong("scheduledAtMs") > 0) { "Invalid schedule time" }
      if (json.has("durationSeconds") && !json.isNull("durationSeconds")) require(json.getDouble("durationSeconds").isFinite() && json.getDouble("durationSeconds") in 1.0..604800.0) { "Invalid duration" }
      require(json.getString("timezone") in TimeZone.getAvailableIDs()) { "Invalid timezone" }
      return ReminderPayload(json)
    }
  }
}
