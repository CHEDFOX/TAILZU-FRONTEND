package expo.modules.tulmiquiet

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import java.util.Calendar
import java.util.TimeZone

class QuietWordsTest {
  private val z = TimeZone.getTimeZone("Asia/Kolkata")
  private fun t(d: Int, h: Int, m: Int = 0, mo: Int = 1) = Calendar.getInstance(z).apply { clear(); set(2027, mo - 1, d, h, m) }.timeInMillis
  private val apps = listOf("YouTube", "Google Maps", "Übersicht", "Gmail", "Maps.me", "1Password", "Éclair", "WhatsApp", "GMX")
  private fun find(q: String) = QuietWords.search(apps, q) { it }

  @Test fun `names sort by letter, accents aside, numbers last`() =
    assertEquals(listOf("Éclair", "Gmail", "GMX", "Google Maps", "Maps.me", "Übersicht", "WhatsApp", "YouTube", "1Password"), QuietWords.sorted(apps) { it })

  @Test fun `letters`() {
    assertEquals("E", QuietWords.letter("Éclair"))
    assertEquals("#", QuietWords.letter("1Password"))
    assertEquals("#", QuietWords.letter(""))
    assertEquals("क", QuietWords.letter("कैमरा"))
  }

  @Test fun `searching puts the start of a name first, then of a word, then first letters, then anywhere`() {
    assertEquals(listOf("Maps.me", "Google Maps"), find("map"))
    assertEquals(listOf("Gmail", "GMX", "Google Maps"), find("gm"))
    assertEquals(listOf("YouTube"), find("tube"))
    assertEquals(listOf("Übersicht"), find("uber"))
    assertEquals(emptyList<String>(), find("zzz"))
    assertNull(QuietWords.rank("Gmail", "x"))
  }

  @Test fun `times in words`() {
    assertEquals("under a minute", QuietWords.span(59_000))
    assertEquals("45 min", QuietWords.span(45 * 60_000L))
    assertEquals("2 h", QuietWords.span(120 * 60_000L))
    assertEquals("2 h 14 min", QuietWords.span(134 * 60_000L))
    assertEquals(listOf("1 hour", "8 hours", "1 day", "3 days", "30 days"), listOf(1, 8, 24, 72, 720).map(QuietWords::hours))
    assertEquals(listOf("30 min", "1 hour", "90 min", "2 hours"), listOf(30, 60, 90, 120).map(QuietWords::minutes))
    assertEquals(listOf("00:05", "12:00", "18:30"), listOf(5, 720, 1110).map { QuietWords.clock(it, true) })
    assertEquals(listOf("12:05 am", "12:00 pm", "6:30 pm"), listOf(5, 720, 1110).map { QuietWords.clock(it, false) })
  }

  @Test fun `when something ends`() {
    val now = t(4, 12) // a Monday
    assertEquals("18:00", QuietWords.until(t(4, 18), now, z, true))
    assertEquals("tomorrow", QuietWords.until(t(5, 0), now, z, true))
    assertEquals("tomorrow 07:00", QuietWords.until(t(5, 7), now, z, true))
    assertEquals("Thu 12:00", QuietWords.until(t(7, 12), now, z, true))
    assertEquals("3 Feb", QuietWords.until(t(3, 12, mo = 2), now, z, true))
  }

  @Test fun `days in words`() {
    assertEquals(listOf("Every day", "Weekdays", "Weekends", "No days", "Mon, Wed"), listOf(127, 31, 96, 0, 5).map(QuietWords::days))
  }
}
