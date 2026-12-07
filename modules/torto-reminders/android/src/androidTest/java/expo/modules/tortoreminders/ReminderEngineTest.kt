package expo.modules.tortoreminders

import android.content.Context
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.*
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith

/** Library instrumentation runs in its own test APK, separate from the user's app. */
@RunWith(AndroidJUnit4::class)
class ReminderEngineTest {
  private val context = InstrumentationRegistry.getInstrumentation().targetContext
  private val prefs = context.getSharedPreferences("torto_reminders_v1", Context.MODE_PRIVATE)
  private lateinit var engine: ReminderEngine
  @Before fun setup() { prefs.edit().clear().commit(); engine = ReminderEngine(context); engine.setOwner("test-owner") }
  @After fun cleanup() { engine.setOwner(null); prefs.edit().clear().commit() }
  private fun payload(id: String = "test", revision: String = "r1") = ReminderPayload.parse(JSONObject()
    .put("id", id).put("ownerId", "test-owner").put("sessionId", "assignment/id with spaces")
    .put("revisionId", revision).put("coach", "moss").put("title", "Easy run </script> 日本語")
    .put("timezone", "Asia/Kolkata").put("scheduledAtMs", System.currentTimeMillis() + 86_400_000L).put("preview", true))
  private fun record(id: String): JSONObject = JSONObject(prefs.getString("records", "{}")!!).getJSONObject(id)
  private fun deliver(id: String): String {
    val all = JSONObject(prefs.getString("records", "{}")!!)
    val item = all.getJSONObject(id)
    item.getJSONObject("payload").put("scheduledAtMs", System.currentTimeMillis() - 100)
    prefs.edit().putString("records", all.toString()).commit()
    engine.fire(id, item.getString("token"))
    return item.getString("token")
  }
  @Test fun dismissPersistsAndDuplicateScheduleDoesNotReviveIt() {
    val p = payload(); val id = engine.schedule(p); val token = deliver(id)
    assertEquals("delivered", engine.deliveryState(id))
    assertNotNull(engine.act(id, token, "dismiss"))
    assertEquals("dismissed", ReminderEngine(context).deliveryState(id))
    assertEquals(id, engine.schedule(p))
    assertEquals("dismissed", engine.deliveryState(id))
    assertNull(engine.act(id, token, "snooze"))
  }
  @Test fun snoozeRearmsAndOldActionsCannotAffectReplacement() {
    val id = engine.schedule(payload()); val token = deliver(id)
    val before = System.currentTimeMillis()
    assertNotNull(engine.act(id, token, "snooze"))
    val item = record(id)
    assertEquals("snoozed", engine.deliveryState(id))
    assertTrue(item.getJSONObject("payload").getLong("scheduledAtMs") in (before + ReminderPolicy.SNOOZE_MS)..(System.currentTimeMillis() + ReminderPolicy.SNOOZE_MS))
    assertNotEquals(token, item.getString("token"))
    engine.fire(id, token)
    assertEquals("snoozed", engine.deliveryState(id))
    assertNull(engine.act(id, token, "dismiss"))
  }
  @Test fun signOutAndOwnerSwitchInvalidatePersistedSchedulesAndActions() {
    val id = engine.schedule(payload()); val token = deliver(id)
    engine.setOwner("another-owner")
    assertEquals("unknown", engine.deliveryState(id))
    assertNull(engine.ringing(id, token))
    assertNull(engine.act(id, token, "open"))
    engine.setOwner(null)
    assertNull(engine.owner())
    assertEquals(0, JSONObject(prefs.getString("records", "{}")!!).length())
  }
  @Test fun cancellationAndRevisionReplacementInvalidateOldPendingIntents() {
    val p = payload(); val id = engine.schedule(p); val old = record(id).getString("token")
    engine.schedule(ReminderPayload.parse(JSONObject(p.json.toString()).put("revisionId", "r2")))
    assertNotEquals(old, record(id).getString("token"))
    engine.fire(id, old)
    assertEquals("scheduled", engine.deliveryState(id))
    engine.cancel(id)
    engine.fire(id, old)
    assertEquals("unknown", engine.deliveryState(id))
  }
  @Test fun presentationUpdatePreservesSnoozeTokensAndConsumedRecords() {
    val scheduled = engine.schedule(payload("scheduled"))
    val snoozed = engine.schedule(payload("snoozed"))
    val token = deliver(snoozed)
    engine.act(snoozed, token, "snooze")
    val dismissed = engine.schedule(payload("dismissed"))
    engine.act(dismissed, deliver(dismissed), "dismiss")
    val delivered = engine.schedule(payload("delivered"))
    deliver(delivered)
    val scheduledBefore = record(scheduled)
    val snoozedBefore = record(snoozed)
    val dismissedBefore = record(dismissed).toString()
    val deliveredBefore = record(delivered).toString()
    engine.updatePresentation("test-owner", "jett", "wrist")
    for ((id, before) in listOf(scheduled to scheduledBefore, snoozed to snoozedBefore)) {
      val after = record(id)
      assertEquals("jett", after.getJSONObject("payload").getString("coach"))
      assertEquals("wrist", after.getJSONObject("payload").getString("mossTimerVariant"))
      assertEquals(before.getString("token"), after.getString("token"))
      assertEquals(before.getLong("originalAt"), after.getLong("originalAt"))
      assertEquals(before.getString("state"), after.getString("state"))
      assertEquals(before.getJSONObject("payload").getLong("scheduledAtMs"), after.getJSONObject("payload").getLong("scheduledAtMs"))
    }
    assertEquals("scheduled", engine.deliveryState(scheduled))
    assertEquals("snoozed", engine.deliveryState(snoozed))
    assertEquals(dismissedBefore, record(dismissed).toString())
    assertEquals(deliveredBefore, record(delivered).toString())
    assertThrows(IllegalArgumentException::class.java) { engine.updatePresentation("old-owner", "moss", "redrawn") }
    assertEquals("jett", record(snoozed).getJSONObject("payload").getString("coach"))
    assertEquals("dismissed", engine.deliveryState(dismissed))
  }
  @Test fun alarmStyleIsOptInAndOwnerMismatchCannotSchedule() {
    assertFalse(engine.alarmStyle())
    engine.setAlarmStyle(true)
    assertTrue(ReminderEngine(context).alarmStyle())
    engine.setOwner("another-owner")
    assertFalse(engine.alarmStyle())
    assertThrows(IllegalArgumentException::class.java) { engine.setAlarmStyle(true, "test-owner") }
    assertFalse(engine.alarmStyle())
    engine.setOwner(null)
    assertThrows(IllegalArgumentException::class.java) { engine.schedule(payload()) }
  }
}
