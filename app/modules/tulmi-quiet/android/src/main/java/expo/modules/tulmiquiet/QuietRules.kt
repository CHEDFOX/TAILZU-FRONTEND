package expo.modules.tulmiquiet

import org.json.JSONObject
import java.util.Calendar
import java.util.TimeZone

/** Time the person took for one app. It is spent only while the app is in front, so a call in the middle costs them nothing. */
data class Session(val pkg: String, val minutes: Int, val usedMs: Long, val seenAt: Long) {
  val leftMs: Long get() = minutes * 60_000L - usedMs
}

/** What is happening now: the time taken per app, and the day's one emergency opening. */
data class QuietState(
  val sessions: Map<String, Session> = emptyMap(),
  val passDay: String = "",
  val passPkg: String = "",
  val passUntil: Long = 0,
) {
  fun toJson(): JSONObject = JSONObject()
    .put("sessions", JSONObject().also { o ->
      sessions.values.forEach { o.put(it.pkg, JSONObject().put("min", it.minutes).put("used", it.usedMs).put("seen", it.seenAt)) }
    })
    .put("passDay", passDay).put("passPkg", passPkg).put("passUntil", passUntil)

  companion object {
    fun parse(text: String?): QuietState {
      val o = try { JSONObject(text ?: return QuietState()) } catch (_: Exception) { return QuietState() }
      val s = o.optJSONObject("sessions") ?: JSONObject()
      return QuietState(
        s.keys().asSequence().mapNotNull { pkg ->
          s.optJSONObject(pkg)?.let { pkg to Session(pkg, it.optInt("min").coerceIn(0, 24 * 60), it.optLong("used"), it.optLong("seen")) }
        }.toMap(),
        o.optString("passDay"), o.optString("passPkg"), o.optLong("passUntil"),
      )
    }
  }
}

enum class Why { BLOCK, HOURS, LIMIT }

/** What to do about an app that is, or is about to be, in front. */
sealed class Verdict {
  object Open : Verdict()
  object Ask : Verdict()
  data class TimeUp(val session: Session) : Verdict()
  /** `name` is the hours' own name; `until` is when it opens again. */
  data class Shut(val why: Why, val until: Long, val name: String = "") : Verdict()
}

/**
 * THE RULES, each tested on the JVM (QuietRulesTest.kt). Times are the phone's own clock and zone, and every end is worked out on
 * the calendar, so a day that is 23 or 25 hours long still ends at midnight.
 *
 * In order: an emergency opening; a block; shut hours; the day's limit; then the question. What shuts an app always comes before
 * time already taken, so a limit reached in the middle of a session ends it.
 */
object QuietRules {
  /** Time taken and then left alone this long is over: coming back later is a new choice. */
  const val SESSION_REST_MS = 30 * 60_000L
  /** A block can be taken back this long, for a slip of the thumb. */
  const val UNDO_MS = 60_000L
  const val PASS_MIN = 5
  const val PASS_WAIT_SEC = 60
  /** How long a block can be, in hours. */
  val BLOCK_HOURS = listOf(1, 2, 4, 8, 24, 72, 168, 336, 720)

  fun decide(pkg: String, doc: QuietDoc, state: QuietState, usedTodayMs: Long, now: Long, zone: TimeZone): Verdict {
    if (state.passPkg == pkg && state.passUntil > now) return Verdict.Open
    val rule = doc.rule(pkg)
    if (rule.blockedUntil > now) return Verdict.Shut(Why.BLOCK, rule.blockedUntil)
    shutHours(pkg, doc.hours, now, zone)?.let { (h, until) -> return Verdict.Shut(Why.HOURS, until, h.name) }
    if (rule.limitMin > 0 && usedTodayMs >= rule.limitMin * 60_000L) return Verdict.Shut(Why.LIMIT, startOfDay(now, zone, 1))
    if (!rule.ask) return Verdict.Open
    val s = state.sessions[pkg] ?: return Verdict.Ask
    if (now - s.seenAt > SESSION_REST_MS) return Verdict.Ask
    return if (s.leftMs > 0) Verdict.Open else Verdict.TimeUp(s)
  }

  /** The hours that keep this app shut now, and when they end. Of several, the ones that end last. */
  fun shutHours(pkg: String, all: List<Hours>, now: Long, zone: TimeZone): Pair<Hours, Long>? =
    all.filter { it.on && pkg in it.apps }.mapNotNull { h -> endOf(h, now, zone)?.let { h to it } }.maxByOrNull { it.second }

  /** When these hours end, or null when they are not on now. The same start and end is the whole day. */
  fun endOf(h: Hours, now: Long, zone: TimeZone): Long? {
    val c = calendar(now, zone)
    val minute = c.get(Calendar.HOUR_OF_DAY) * 60 + c.get(Calendar.MINUTE)
    val today = dayBit(c)
    val yesterday = if (today == 1) 64 else today shr 1
    val overnight = h.end <= h.start
    return when {
      !overnight -> if (h.days and today != 0 && minute in h.start until h.end) at(now, zone, 0, h.end) else null
      h.days and today != 0 && minute >= h.start -> at(now, zone, 1, h.end)
      h.days and yesterday != 0 && minute < h.end -> at(now, zone, 0, h.end)
      else -> null
    }
  }

  /** The state once the app has been in front for `ms` more. */
  fun spend(state: QuietState, pkg: String, ms: Long, now: Long): QuietState {
    val s = state.sessions[pkg] ?: return state
    return state.copy(sessions = state.sessions + (pkg to s.copy(usedMs = s.usedMs + ms.coerceAtLeast(0), seenAt = now)))
  }

  /** Time taken for an app, now. Sessions long over are dropped on the way. */
  fun take(state: QuietState, pkg: String, minutes: Int, now: Long): QuietState =
    state.copy(sessions = state.sessions.filterValues { now - it.seenAt <= SESSION_REST_MS } + (pkg to Session(pkg, minutes, 0, now)))

  fun end(state: QuietState, pkg: String): QuietState = state.copy(sessions = state.sessions - pkg)

  fun passLeft(doc: QuietDoc, state: QuietState, now: Long, zone: TimeZone): Boolean = doc.waits.pass && state.passDay != day(now, zone)

  fun usePass(state: QuietState, pkg: String, now: Long, zone: TimeZone): QuietState =
    state.copy(passDay = day(now, zone), passPkg = pkg, passUntil = now + PASS_MIN * 60_000L)

  fun block(doc: QuietDoc, pkg: String, hours: Int, now: Long): QuietDoc =
    doc.withRule(pkg, now) { it.copy(blockedAt = now, blockedUntil = maxOf(it.blockedUntil, now + hours * 3_600_000L), blockedWas = it.blockedUntil) }

  fun undo(rule: Rule): Rule = rule.copy(blockedAt = 0, blockedUntil = rule.blockedWas, blockedWas = 0)

  fun canUndo(rule: Rule, now: Long): Boolean = rule.blockedUntil > now && now - rule.blockedAt in 0 until UNDO_MS

  // ------------------------------------------------------------------ the calendar

  fun calendar(now: Long, zone: TimeZone): Calendar = Calendar.getInstance(zone).apply { timeInMillis = now }

  /** Bit 0 is Monday. */
  fun dayBit(c: Calendar): Int = 1 shl ((c.get(Calendar.DAY_OF_WEEK) + 5) % 7)

  fun startOfDay(now: Long, zone: TimeZone, plusDays: Int = 0): Long = at(now, zone, plusDays, 0)

  fun day(now: Long, zone: TimeZone): String {
    val c = calendar(now, zone)
    return "%04d-%02d-%02d".format(java.util.Locale.ROOT, c.get(Calendar.YEAR), c.get(Calendar.MONTH) + 1, c.get(Calendar.DAY_OF_MONTH))
  }

  fun at(now: Long, zone: TimeZone, plusDays: Int, minute: Int): Long = calendar(now, zone).apply {
    add(Calendar.DAY_OF_MONTH, plusDays)
    set(Calendar.HOUR_OF_DAY, minute / 60); set(Calendar.MINUTE, minute % 60); set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0)
  }.timeInMillis

  /** The next of these minutes of the day, today or tomorrow. */
  fun nextSlot(slots: List<Int>, now: Long, zone: TimeZone): Long? =
    (0..1).flatMap { d -> slots.sorted().map { at(now, zone, d, it) } }.firstOrNull { it > now }
}
