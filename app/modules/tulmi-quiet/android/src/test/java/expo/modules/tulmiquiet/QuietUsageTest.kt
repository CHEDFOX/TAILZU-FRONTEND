package expo.modules.tulmiquiet

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class QuietUsageTest {
  private val min = 60_000L
  private fun on(t: Long, pkg: String, cls: String = "Main") = Ev(t * min, QuietUsage.RESUMED, pkg, cls)
  private fun off(t: Long, pkg: String, cls: String = "Main") = Ev(t * min, QuietUsage.PAUSED, pkg, cls)
  private fun dark(t: Long) = Ev(t * min, QuietUsage.SCREEN_OFF, "android")
  private fun day(vararg e: Ev, from: Long = 0, to: Long = 1000, skip: Set<String> = setOf("home")) = QuietUsage.day(e.toList(), from * min, to * min, skip)

  @Test fun `time in an app is from coming forward to leaving`() {
    val d = day(on(10, "feed"), off(25, "feed"), on(25, "home"), off(30, "home"), on(30, "mail"), off(32, "mail"))
    assertEquals(mapOf("feed" to 15 * min, "mail" to 2 * min), d.apps)
    assertEquals(17 * min, d.totalMs)
    assertEquals(mapOf("feed" to 1, "mail" to 1), d.opens)
  }

  @Test fun `moving about inside one app is one visit`() {
    val d = day(on(0, "feed", "List"), off(5, "feed", "List"), on(5, "feed", "Video"), Ev(5 * min + 1, QuietUsage.STOPPED, "feed", "List"), off(9, "feed", "Video"))
    assertEquals(9 * min, d.apps["feed"])
    assertEquals(1, d.opens["feed"])
  }

  @Test fun `coming back later is another visit`() = assertEquals(2, day(on(0, "feed"), off(1, "feed"), on(5, "feed"), off(6, "feed")).opens["feed"])

  @Test fun `the screen going dark ends the time, whatever the app says`() = assertEquals(3 * min, day(on(0, "feed"), dark(3)).apps["feed"])

  @Test fun `an app open over midnight is cut there`() {
    val d = day(on(-20, "feed"), off(10, "feed"), from = 0, to = 100)
    assertEquals(10 * min, d.apps["feed"])
    assertNull("it was opened yesterday", d.opens["feed"])
  }

  @Test fun `an app still open counts to now, and no further`() = assertEquals(7 * min, day(on(3, "feed"), to = 10).apps["feed"])

  @Test fun `two at once count as the last that came forward`() {
    val d = day(on(0, "feed"), on(4, "chat"), off(6, "chat"), off(8, "feed"))
    assertEquals(4 * min, d.apps["feed"])
    assertEquals(2 * min, d.apps["chat"])
  }

  @Test fun `unlocks are counted from the start of the day`() {
    val u = { t: Long -> Ev(t * min, QuietUsage.UNLOCKED, "android") }
    assertEquals(2, day(u(-5), u(1), u(9)).unlocks)
  }

  @Test fun `what is in front`() {
    assertEquals("feed", QuietUsage.front(listOf(on(0, "home"), off(1, "home"), on(1, "feed")), null))
    assertEquals("the one before is kept when nothing happened", "feed", QuietUsage.front(emptyList(), "feed"))
    assertNull(QuietUsage.front(listOf(off(1, "feed")), "feed"))
    assertNull(QuietUsage.front(listOf(on(0, "feed"), dark(1)), null))
    // A new screen of the same app is forward before the old one says it left.
    assertEquals("feed", QuietUsage.front(listOf(on(0, "feed", "List"), on(1, "feed", "Video"), off(1, "feed", "List")), null))
  }
}
