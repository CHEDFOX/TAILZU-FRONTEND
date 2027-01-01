package expo.modules.tulmiquiet

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Calendar
import java.util.TimeZone

class QuietRulesTest {
  private val india = TimeZone.getTimeZone("Asia/Kolkata")
  private val berlin = TimeZone.getTimeZone("Europe/Berlin")
  private val app = "com.example.feed"

  /** Month from 1. */
  private fun t(y: Int, mo: Int, d: Int, h: Int, mi: Int, z: TimeZone = india): Long =
    Calendar.getInstance(z).apply { clear(); set(y, mo - 1, d, h, mi) }.timeInMillis

  private fun decide(doc: QuietDoc, state: QuietState = QuietState(), used: Long = 0, now: Long = t(2027, 1, 4, 12, 0), z: TimeZone = india) =
    QuietRules.decide(app, doc, state, used, now, z)

  private fun rules(r: Rule) = QuietDoc(rules = mapOf(app to r))

  @Test fun `an app with no rule opens`() = assertEquals(Verdict.Open, decide(QuietDoc()))

  @Test fun `an app that asks is asked about, opens while there is time, and is up when it is spent`() {
    val now = t(2027, 1, 4, 12, 0)
    val doc = rules(Rule(ask = true))
    assertEquals(Verdict.Ask, decide(doc))
    val taken = QuietRules.take(QuietState(), app, 5, now)
    assertEquals(Verdict.Open, decide(doc, taken))
    val most = QuietRules.spend(taken, app, 4 * 60_000L, now + 4 * 60_000L)
    assertEquals(Verdict.Open, decide(doc, most, now = now + 4 * 60_000L))
    val all = QuietRules.spend(most, app, 60_000L, now + 5 * 60_000L)
    assertTrue(decide(doc, all, now = now + 5 * 60_000L) is Verdict.TimeUp)
  }

  @Test fun `time away from the app is not spent, and a long rest ends the session`() {
    val now = t(2027, 1, 4, 12, 0)
    val doc = rules(Rule(ask = true))
    val one = QuietRules.spend(QuietRules.take(QuietState(), app, 5, now), app, 60_000L, now + 60_000L)
    // Twenty minutes on a call: four minutes are still theirs.
    assertEquals(Verdict.Open, decide(doc, one, now = now + 21 * 60_000L))
    assertEquals(4 * 60_000L, one.sessions.getValue(app).leftMs)
    assertEquals(Verdict.Ask, decide(doc, one, now = now + 62 * 60_000L))
  }

  @Test fun `a block shuts the app until its hour, then opens it with no one doing anything`() {
    val now = t(2027, 1, 4, 12, 0)
    val doc = QuietRules.block(QuietDoc(), app, 4, now)
    assertEquals(Verdict.Shut(Why.BLOCK, now + 4 * 3_600_000L), decide(doc, now = now))
    assertEquals(Verdict.Open, decide(doc, now = now + 4 * 3_600_000L))
  }

  @Test fun `a block comes before time already taken`() {
    val now = t(2027, 1, 4, 12, 0)
    val doc = QuietRules.block(rules(Rule(ask = true)), app, 1, now)
    assertTrue(decide(doc, QuietRules.take(QuietState(), app, 30, now), now = now) is Verdict.Shut)
  }

  @Test fun `a block is never made shorter, and can be taken back only in its first minute`() {
    val now = t(2027, 1, 4, 12, 0)
    val day = QuietRules.block(QuietDoc(), app, 24, now)
    val later = QuietRules.block(day, app, 1, now + 3_600_000L)
    assertEquals(now + 24 * 3_600_000L, later.rule(app).blockedUntil)
    assertTrue(QuietRules.canUndo(day.rule(app), now + 59_000))
    assertFalse(QuietRules.canUndo(day.rule(app), now + 60_000))
  }

  @Test fun `taking back a longer block leaves the one it had`() {
    val now = t(2027, 1, 4, 12, 0)
    val longer = QuietRules.block(QuietRules.block(QuietDoc(), app, 24, now), app, 72, now + 3_600_000L)
    assertEquals(now + 24 * 3_600_000L, QuietRules.undo(longer.rule(app)).blockedUntil)
    assertTrue(QuietRules.undo(QuietRules.block(QuietDoc(), app, 24, now).rule(app)).isEmpty(now))
  }

  @Test fun `a limit shuts the app until midnight on the phone's own clock`() {
    val doc = rules(Rule(limitMin = 30))
    assertEquals(Verdict.Open, decide(doc, used = 29 * 60_000L))
    assertEquals(Verdict.Shut(Why.LIMIT, t(2027, 1, 5, 0, 0)), decide(doc, used = 30 * 60_000L))
  }

  // ------------------------------------------------------------------ hours

  private fun hours(start: Int, end: Int, days: Int = 127, on: Boolean = true) = Hours("a", "Work", start, end, days, listOf(app), on)

  @Test fun `hours inside one day, at their edges`() {
    val h = hours(9 * 60, 17 * 60)
    assertNull(QuietRules.endOf(h, t(2027, 1, 4, 8, 59), india))
    assertEquals(t(2027, 1, 4, 17, 0), QuietRules.endOf(h, t(2027, 1, 4, 9, 0), india))
    assertEquals(t(2027, 1, 4, 17, 0), QuietRules.endOf(h, t(2027, 1, 4, 16, 59), india))
    assertNull(QuietRules.endOf(h, t(2027, 1, 4, 17, 0), india))
  }

  @Test fun `hours over midnight belong to the day they began`() {
    // Friday night only. 2027-01-08 is a Friday.
    val h = hours(22 * 60, 7 * 60, days = 1 shl 4)
    assertEquals(t(2027, 1, 9, 7, 0), QuietRules.endOf(h, t(2027, 1, 8, 23, 0), india))
    assertEquals(t(2027, 1, 9, 7, 0), QuietRules.endOf(h, t(2027, 1, 9, 6, 59), india))
    assertNull("Saturday night is not theirs", QuietRules.endOf(h, t(2027, 1, 9, 23, 0), india))
    assertNull("nor the small hours of Friday", QuietRules.endOf(h, t(2027, 1, 8, 3, 0), india))
  }

  @Test fun `Sunday night runs into Monday morning`() {
    val h = hours(22 * 60, 7 * 60, days = 1 shl 6)
    assertEquals(t(2027, 1, 11, 7, 0), QuietRules.endOf(h, t(2027, 1, 11, 2, 0), india))
  }

  @Test fun `the same start and end is the whole day`() {
    val h = hours(0, 0)
    assertEquals(t(2027, 1, 5, 0, 0), QuietRules.endOf(h, t(2027, 1, 4, 13, 0), india))
  }

  @Test fun `hours that are off, or not for this app, do nothing`() {
    assertEquals(Verdict.Open, decide(QuietDoc(hours = listOf(hours(0, 0, on = false)))))
    assertEquals(Verdict.Open, decide(QuietDoc(hours = listOf(hours(0, 0).copy(apps = listOf("com.other"))))))
  }

  @Test fun `of two that overlap, the one that ends last is said`() {
    val doc = QuietDoc(hours = listOf(hours(9 * 60, 13 * 60), hours(11 * 60, 15 * 60).copy(id = "b", name = "Lunch")))
    assertEquals(Verdict.Shut(Why.HOURS, t(2027, 1, 4, 15, 0), "Lunch"), decide(doc))
  }

  @Test fun `a day the clocks change still ends when the clock says`() {
    // Berlin goes to summer time on 2027-03-28 at 02:00: that day is 23 hours long.
    val h = hours(22 * 60, 7 * 60)
    val end = QuietRules.endOf(h, t(2027, 3, 27, 23, 0, berlin), berlin)
    assertEquals(t(2027, 3, 28, 7, 0, berlin), end)
    assertEquals(7 * 3_600_000L, end!! - t(2027, 3, 27, 23, 0, berlin))
    assertEquals(23 * 3_600_000L, QuietRules.startOfDay(t(2027, 3, 28, 12, 0, berlin), berlin, 1) - QuietRules.startOfDay(t(2027, 3, 28, 12, 0, berlin), berlin))
  }

  // ------------------------------------------------------------------ the emergency opening

  @Test fun `one emergency opening a day, for five minutes, for one app`() {
    val now = t(2027, 1, 4, 12, 0)
    val doc = QuietRules.block(QuietDoc(), app, 24, now)
    assertTrue(QuietRules.passLeft(doc, QuietState(), now, india))
    val used = QuietRules.usePass(QuietState(), app, now, india)
    assertEquals(Verdict.Open, decide(doc, used, now = now + 4 * 60_000L))
    assertTrue(decide(doc, used, now = now + 5 * 60_000L) is Verdict.Shut)
    assertTrue(QuietRules.decide("com.other", QuietRules.block(doc, "com.other", 1, now), used, 0, now, india) is Verdict.Shut)
    assertFalse(QuietRules.passLeft(doc, used, now + 3_600_000L, india))
    assertTrue(QuietRules.passLeft(doc, used, t(2027, 1, 5, 0, 1), india))
    assertFalse(QuietRules.passLeft(doc.copy(waits = Waits(pass = false)), QuietState(), now, india))
  }

  @Test fun `the next time to say what is waiting`() {
    val slots = listOf(18 * 60, 9 * 60)
    assertEquals(t(2027, 1, 4, 18, 0), QuietRules.nextSlot(slots, t(2027, 1, 4, 9, 0), india))
    assertEquals(t(2027, 1, 5, 9, 0), QuietRules.nextSlot(slots, t(2027, 1, 4, 18, 0), india))
    assertNull(QuietRules.nextSlot(emptyList(), t(2027, 1, 4, 18, 0), india))
  }

  @Test fun `the state is the same after being written and read`() {
    val now = t(2027, 1, 4, 12, 0)
    val s = QuietRules.usePass(QuietRules.spend(QuietRules.take(QuietState(), app, 10, now), app, 90_000, now), app, now, india)
    assertEquals(s, QuietState.parse(s.toJson().toString()))
    assertEquals(QuietState(), QuietState.parse("not json"))
    assertNotNull(QuietState.parse(null))
  }

  @Test fun `what has to be watched`() {
    val now = t(2027, 1, 4, 12, 0)
    assertFalse(QuietDoc().holdsAny(now))
    assertTrue(rules(Rule(ask = true)).holdsAny(now))
    assertFalse("a block that is over", rules(Rule(blockedUntil = now - 1)).holdsAny(now))
    assertTrue(QuietDoc(hours = listOf(hours(0, 60))).holdsAny(now))
    assertFalse(QuietDoc(hours = listOf(hours(0, 60, on = false))).holdsAny(now))
  }
}
