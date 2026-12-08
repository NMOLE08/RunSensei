package expo.modules.tortoreminders

import org.junit.Assert.*
import org.junit.Test

class ReminderPolicyTest {
  @Test fun idsAreStableOwnerScopedAndUnambiguous() {
    assertEquals(ReminderPolicy.nativeId("a", "bc"), ReminderPolicy.nativeId("a", "bc"))
    assertNotEquals(ReminderPolicy.nativeId("a", "bc"), ReminderPolicy.nativeId("ab", "c"))
    assertNotEquals(ReminderPolicy.nativeId("a", "session"), ReminderPolicy.nativeId("b", "session"))
    assertTrue(ReminderPolicy.nativeId("owner", "id").startsWith("torto-reminder:"))
  }
  @Test fun deliveryRejectsSignedOutWrongOwnerEarlyExpiredAndConsumedAlarms() {
    val at = 1_000_000L
    assertTrue(ReminderPolicy.canDeliver("a", "a", "pending", at, at))
    assertFalse(ReminderPolicy.canDeliver(null, "a", "pending", at, at))
    assertFalse(ReminderPolicy.canDeliver("b", "a", "pending", at, at))
    assertFalse(ReminderPolicy.canDeliver("a", "a", "pending", at, at - 1))
    assertFalse(ReminderPolicy.canDeliver("a", "a", "pending", at, at + ReminderPolicy.DELIVERY_GRACE_MS + 1))
    for (state in listOf("ringing", "dismissed", "opened", "expired")) assertFalse(ReminderPolicy.canDeliver("a", "a", state, at, at))
  }
  @Test fun actionsRejectExpiredAndReplacedOwnerRecords() {
    val shown = 1_000_000L
    assertTrue(ReminderPolicy.canAct("a", "a", "ringing", shown, shown + 1))
    assertFalse(ReminderPolicy.canAct(null, "a", "ringing", shown, shown + 1))
    assertFalse(ReminderPolicy.canAct("b", "a", "ringing", shown, shown + 1))
    assertFalse(ReminderPolicy.canAct("a", "a", "dismissed", shown, shown + 1))
    assertFalse(ReminderPolicy.canAct("a", "a", "ringing", shown, shown + ReminderPolicy.RINGING_LIFETIME_MS + 1))
    assertFalse(ReminderPolicy.canAct("a", "a", "ringing", shown, shown - 1))
  }
}
