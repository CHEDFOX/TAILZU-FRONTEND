package expo.modules.tulmiquiet

/** One line of the phone's own record of what was in front (UsageEvents), with only what is needed from it. */
class Ev(val t: Long, val type: Int, val pkg: String, val cls: String = "")

/** A day in numbers. `opens` counts coming to an app from somewhere else, not moving about inside it. */
data class DayUse(val totalMs: Long, val apps: Map<String, Long>, val opens: Map<String, Int>, val unlocks: Int)

/**
 * COUNTING TIME, from the phone's record of which app was in front. One app is counted at a time: the last that came to the front.
 * Tested on the JVM (QuietUsageTest.kt).
 */
object QuietUsage {
  const val RESUMED = 1
  const val PAUSED = 2
  const val SCREEN_OFF = 16
  const val UNLOCKED = 18
  const val STOPPED = 23
  const val SHUTDOWN = 26

  /** Back in the same app within this long is still the same visit. */
  private const val SAME_VISIT_MS = 60_000L

  /** What is in front after these, starting from `front`. Null when nothing is known to be. */
  fun front(events: List<Ev>, front: String?): String? {
    var pkg = front
    var cls: String? = null
    for (e in events) when (e.type) {
      RESUMED -> { pkg = e.pkg; cls = e.cls }
      // A screen of the same app may have come forward first: only the one that is in front can leave the front.
      PAUSED, STOPPED -> if (e.pkg == pkg && (cls == null || cls == e.cls)) { pkg = null; cls = null }
      SCREEN_OFF, SHUTDOWN -> { pkg = null; cls = null }
    }
    return pkg
  }

  /** The time between `from` and `to`. `events` may start earlier, so an app already open at `from` is counted from there. */
  fun day(events: List<Ev>, from: Long, to: Long, skip: Set<String>): DayUse {
    val apps = HashMap<String, Long>()
    val opens = HashMap<String, Int>()
    var unlocks = 0
    var pkg: String? = null
    var cls = ""
    var since = 0L
    var last: String? = null
    var lastAt = 0L

    fun close(at: Long) {
      val p = pkg ?: return
      val ms = minOf(at, to) - maxOf(since, from)
      if (ms > 0 && p !in skip) apps[p] = (apps[p] ?: 0) + ms
      if (p !in skip) { last = p; lastAt = at }
      pkg = null
    }

    for (e in events) {
      if (e.t >= to) break
      when (e.type) {
        RESUMED -> {
          if (pkg != e.pkg) {
            close(e.t)
            val sameVisit = last == e.pkg && e.t - lastAt < SAME_VISIT_MS
            if (e.t >= from && e.pkg !in skip && !sameVisit) opens[e.pkg] = (opens[e.pkg] ?: 0) + 1
            pkg = e.pkg
            since = e.t
          }
          cls = e.cls
        }
        PAUSED, STOPPED -> if (e.pkg == pkg && e.cls == cls) close(e.t)
        SCREEN_OFF, SHUTDOWN -> close(e.t)
        UNLOCKED -> if (e.t >= from) unlocks++
      }
    }
    close(to)
    return DayUse(apps.values.sum(), apps, opens, unlocks)
  }
}
