package expo.modules.tulmiquiet

import org.json.JSONArray
import org.json.JSONObject

/** One notification that is waiting. */
data class Held(val key: String, val pkg: String, val title: String, val text: String, val at: Long)

/** What is known of one that just came. */
data class Coming(val pkg: String, val ongoing: Boolean, val clearable: Boolean, val category: String?, val summary: Boolean)

enum class Take { LET, HOLD, DROP }

/**
 * WHICH NOTIFICATIONS WAIT, tested on the JVM (QuietHoldTest.kt). Calls, alarms, the way somewhere, music and anything that is still
 * going on always come through, and so do the phone's own. A shut app's wait even if it is on the person's list: a shut app that
 * can still call them back is not shut.
 */
object QuietHold {
  const val MAX = 200
  const val KEEP_MS = 3 * 24 * 3_600_000L
  private val URGENT = setOf("call", "alarm", "navigation", "transport", "reminder", "event", "stopwatch", "sys", "service", "missed_call", "location_sharing")

  fun take(c: Coming, notices: Notices, always: Set<String>, shut: Boolean): Take {
    if (c.ongoing || !c.clearable || c.pkg in always) return Take.LET
    if (c.category != null && c.category in URGENT) return Take.LET
    val waits = shut || (notices.on && c.pkg !in notices.through)
    return when {
      !waits -> Take.LET
      // The line that only groups the others says nothing by itself.
      c.summary -> Take.DROP
      else -> Take.HOLD
    }
  }

  /** The list with this one in it, newest first. The same notification again replaces what it said before. */
  fun add(list: List<Held>, h: Held): List<Held> =
    (listOf(h) + list.filter { it.key != h.key && h.at - it.at < KEEP_MS }).sortedByDescending { it.at }.take(MAX)

  fun fresh(list: List<Held>, now: Long): List<Held> = list.filter { now - it.at < KEEP_MS }

  /** By app, the app with the newest first. */
  fun groups(list: List<Held>): List<Pair<String, List<Held>>> = list.groupBy { it.pkg }.toList().sortedByDescending { it.second.maxOf(Held::at) }

  /** "WhatsApp 5, Gmail 2 and 3 more". */
  fun line(groups: List<Pair<String, Int>>): String {
    val said = groups.take(3).joinToString(", ") { "${it.first} ${it.second}" }
    val rest = groups.drop(3).sumOf { it.second }
    return if (rest == 0) said else "$said and $rest more"
  }

  fun toJson(list: List<Held>): JSONArray = JSONArray(list.map {
    JSONObject().put("key", it.key).put("pkg", it.pkg).put("title", it.title).put("text", it.text).put("at", it.at)
  })

  fun parse(text: String?): List<Held> {
    val a = try { JSONArray(text ?: return emptyList()) } catch (_: Exception) { return emptyList() }
    return (0 until a.length()).mapNotNull { a.optJSONObject(it) }.mapNotNull { o ->
      val key = o.optString("key")
      val pkg = o.optString("pkg")
      if (key.isEmpty() || pkg.isEmpty()) null else Held(key, pkg, o.optString("title"), o.optString("text"), o.optLong("at"))
    }
  }
}
