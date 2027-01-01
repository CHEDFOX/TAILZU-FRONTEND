package expo.modules.tulmiquiet

import java.text.Normalizer
import java.util.Calendar
import java.util.Locale
import java.util.TimeZone

/** Names, searching, and times said in words. Plain Kotlin, tested on the JVM (QuietWordsTest.kt). */
object QuietWords {
  private val MARKS = Regex("\\p{Mn}+")
  private val GAPS = Regex("[^\\p{L}\\p{N}]+")

  /** Small letters, no accents: how names are compared and searched. */
  fun fold(s: String): String = MARKS.replace(Normalizer.normalize(s, Normalizer.Form.NFD), "").lowercase(Locale.ROOT).trim()

  /** The letter a name is filed under; "#" for a number or a sign. */
  fun letter(name: String): String {
    val c = fold(name).firstOrNull() ?: return "#"
    return if (c.isLetter()) c.uppercaseChar().toString() else "#"
  }

  /** How well a name answers what was typed: 0 is best, null is not at all. "gm" finds Google Maps. */
  fun rank(name: String, typed: String): Int? {
    val q = fold(typed)
    if (q.isEmpty()) return 0
    val n = fold(name)
    val words = n.split(GAPS).filter { it.isNotEmpty() }
    return when {
      n.startsWith(q) -> 0
      words.any { it.startsWith(q) } -> 1
      words.joinToString("") { it.take(1) }.startsWith(q) -> 2
      n.contains(q) -> 3
      else -> null
    }
  }

  fun <T> sorted(all: List<T>, name: (T) -> String): List<T> =
    all.map { Triple(letter(name(it)) == "#", fold(name(it)), it) }.sortedWith(compareBy({ it.first }, { it.second })).map { it.third }

  fun <T> search(all: List<T>, typed: String, name: (T) -> String): List<T> =
    all.mapNotNull { a -> rank(name(a), typed)?.let { Triple(it, fold(name(a)), a) } }.sortedWith(compareBy({ it.first }, { it.second })).map { it.third }

  /** "2 h 14 min", "45 min", "under a minute". */
  fun span(ms: Long): String {
    val min = ms / 60_000
    return when {
      min < 1 -> "under a minute"
      min < 60 -> "$min min"
      min % 60 == 0L -> "${min / 60} h"
      else -> "${min / 60} h ${min % 60} min"
    }
  }

  /** A block's length: "1 hour", "3 days". */
  fun hours(h: Int): String = when {
    h % 24 != 0 -> plural(h, "hour")
    else -> plural(h / 24, "day")
  }

  fun minutes(m: Int): String = if (m % 60 == 0 && m > 0) plural(m / 60, "hour") else "$m min"

  fun plural(n: Int, one: String): String = if (n == 1) "1 $one" else "$n ${one}s"

  /** "18:00" or "6:00 pm". */
  fun clock(minute: Int, h24: Boolean): String {
    val h = minute / 60
    val m = "%02d".format(Locale.ROOT, minute % 60)
    return if (h24) "%02d".format(Locale.ROOT, h) + ":$m" else "${if (h % 12 == 0) 12 else h % 12}:$m ${if (h < 12) "am" else "pm"}"
  }

  /** "18:00", "tomorrow 07:00", "Mon 07:00", "3 Feb": when something ends, as short as it can be said. Midnight is "tomorrow". */
  fun until(t: Long, now: Long, zone: TimeZone, h24: Boolean): String {
    val c = QuietRules.calendar(t, zone)
    val minute = c.get(Calendar.HOUR_OF_DAY) * 60 + c.get(Calendar.MINUTE)
    val at = clock(minute, h24)
    return when {
      t < QuietRules.startOfDay(now, zone, 1) -> at
      t < QuietRules.startOfDay(now, zone, 2) -> if (minute == 0) "tomorrow" else "tomorrow $at"
      t < QuietRules.startOfDay(now, zone, 7) -> "${DAY[(c.get(Calendar.DAY_OF_WEEK) + 5) % 7]} $at"
      else -> "${c.get(Calendar.DAY_OF_MONTH)} ${MONTH[c.get(Calendar.MONTH)]}"
    }
  }

  /** "Every day", "Weekdays", "Weekends", "Mon, Wed". */
  fun days(bits: Int): String = when (bits and 127) {
    127 -> "Every day"
    31 -> "Weekdays"
    96 -> "Weekends"
    0 -> "No days"
    else -> DAY.filterIndexed { i, _ -> bits and (1 shl i) != 0 }.joinToString(", ")
  }

  val DAY = listOf("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun")
  val MONTH = listOf("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")
}
