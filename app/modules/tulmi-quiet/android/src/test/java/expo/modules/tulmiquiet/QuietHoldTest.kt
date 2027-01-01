package expo.modules.tulmiquiet

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class QuietHoldTest {
  private val on = Notices(on = true, through = setOf("com.sms"))
  private val always = setOf("com.dial", "android")
  private fun c(pkg: String = "com.feed", ongoing: Boolean = false, clearable: Boolean = true, category: String? = null, summary: Boolean = false) =
    Coming(pkg, ongoing, clearable, category, summary)
  private fun take(c: Coming, n: Notices = on, shut: Boolean = false) = QuietHold.take(c, n, always, shut)

  @Test fun `nothing waits while it is off`() = assertEquals(Take.LET, take(c(), Notices()))
  @Test fun `an app that was not let through waits`() = assertEquals(Take.HOLD, take(c()))
  @Test fun `one that was comes through`() = assertEquals(Take.LET, take(c("com.sms")))

  @Test fun `calls, alarms and what is going on always come through`() {
    for (k in listOf("call", "alarm", "navigation", "transport", "missed_call")) assertEquals(k, Take.LET, take(c(category = k), shut = true))
    assertEquals(Take.LET, take(c(ongoing = true), shut = true))
    assertEquals(Take.LET, take(c(clearable = false), shut = true))
    assertEquals(Take.LET, take(c("com.dial"), shut = true))
  }

  @Test fun `a shut app's wait, even one let through, even with the filter off`() {
    assertEquals(Take.HOLD, take(c("com.sms"), shut = true))
    assertEquals(Take.HOLD, take(c(), Notices(), shut = true))
  }

  @Test fun `the line that only groups others is not kept`() = assertEquals(Take.DROP, take(c(summary = true)))

  @Test fun `the same one again replaces itself, and old ones go`() {
    val day = 24 * 3_600_000L
    val a = Held("k1", "com.feed", "Asha", "hi", 10 * day)
    val list = QuietHold.add(QuietHold.add(emptyList(), a.copy(key = "old", at = 6 * day)), a)
    assertEquals(listOf("k1"), list.map { it.key })
    assertEquals(listOf("hi again"), QuietHold.add(list, a.copy(text = "hi again", at = 10 * day + 1)).map { it.text })
    assertTrue(QuietHold.fresh(list, 14 * day).isEmpty())
    val many = (1..250).fold(emptyList<Held>()) { l, i -> QuietHold.add(l, a.copy(key = "$i", at = 10 * day + i)) }
    assertEquals(QuietHold.MAX, many.size)
    assertEquals("250", many.first().key)
  }

  @Test fun `by app, the newest first, and said in a line`() {
    val l = listOf(Held("1", "a", "", "x", 1), Held("2", "b", "", "x", 5), Held("3", "a", "", "x", 3))
    assertEquals(listOf("b", "a"), QuietHold.groups(l).map { it.first })
    assertEquals("WhatsApp 5, Gmail 2", QuietHold.line(listOf("WhatsApp" to 5, "Gmail" to 2)))
    assertEquals("A 1, B 1, C 1 and 5 more", QuietHold.line(listOf("A" to 1, "B" to 1, "C" to 1, "D" to 2, "E" to 3)))
  }

  @Test fun `the same after being written and read`() {
    val l = listOf(Held("0|com.feed|1", "com.feed", "Asha", "“hi”\nthere", 7))
    assertEquals(l, QuietHold.parse(QuietHold.toJson(l).toString()))
    assertTrue(QuietHold.parse("nope").isEmpty())
  }
}
