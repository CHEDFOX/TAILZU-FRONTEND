package expo.modules.tulmiquiet

import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.Handler
import android.os.HandlerThread
import android.os.PowerManager
import android.os.SystemClock
import java.util.TimeZone

/**
 * KEEPS THE PERSON'S OWN RULES WHEREVER AN APP IS OPENED FROM: the recent apps, a notification, a link.
 *
 * Android tells no app when another comes to the front, so with usage access given this looks once a second at the phone's own
 * record of what is in front. Only when it must: X0's home screen is the phone's, a rule is set, the screen is on, and the home
 * screen itself is not what is showing. Everything else of the time it is stopped.
 *
 * There is no service and no standing notification. This is the home screen's process, which Android keeps, and Android lets the
 * home screen bring a screen of its own forward (QuietGateActivity). On a phone that does not, opening an app from X0's own list is
 * still asked about, because that goes through QuietOpen.kt first.
 */
internal object QuietGuard {
  /** This home screen and its pages share a package with the X0 Bot app. They are told apart, so the app's own time is counted. */
  private const val HOME = "#home"
  private const val OWN = "expo.modules.tulmiquiet."
  private const val LOOK_MS = 1000L
  /** Today's time is counted again from the phone's record this often, and added up by hand in between. */
  private const val COUNT_MS = 60_000L
  private const val SAVE_MS = 15_000L
  /** A gap longer than this was the phone asleep, not time spent. */
  private const val GAP_MS = 5_000L

  private var thread: HandlerThread? = null
  private var hand: Handler? = null
  private var screen: BroadcastReceiver? = null

  private var front: String? = null
  private var readTo = 0L
  private var lookedAt = 0L
  private var countedAt = 0L
  private var savedAt = 0L
  private var greyOn: Boolean? = null
  /** The app the last question was put over, and when, so a slow phone is not asked twice. */
  private var askedPkg: String? = null
  private var askedAt = 0L

  @Volatile private var today: Map<String, Long> = emptyMap()
  @Volatile private var todayOf = ""

  /** The home screen was left: start looking. Called on the main thread. */
  fun start(context: Context) {
    val c = context.applicationContext
    if (screen == null) {
      screen = object : BroadcastReceiver() {
        override fun onReceive(x: Context, i: Intent) { if (i.action == Intent.ACTION_SCREEN_OFF) pause(c) else begin(c) }
      }.also { c.registerReceiver(it, IntentFilter().apply { addAction(Intent.ACTION_SCREEN_OFF); addAction(Intent.ACTION_USER_PRESENT) }) }
    }
    begin(c)
  }

  /** The home screen is showing, or it is no longer the phone's: nothing to look at. */
  fun stop(context: Context) = pause(context.applicationContext)

  private fun needed(c: Context): Boolean {
    val doc = QuietStore.doc(c)
    return doc.started && (doc.holdsAny(System.currentTimeMillis()) || doc.grey == "asked") && QuietPhone.seesUse(c) && QuietPhone.on(c) &&
      c.getSystemService(PowerManager::class.java)?.isInteractive == true
  }

  private fun begin(c: Context) {
    if (!needed(c)) return
    val h = hand ?: Handler(HandlerThread("quiet-guard").also { it.start(); thread = it }.looper).also { hand = it }
    h.removeCallbacksAndMessages(null)
    h.post {
      front = null
      readTo = System.currentTimeMillis() - 10_000
      lookedAt = 0
    }
    h.post(object : Runnable {
      override fun run() {
        try { look(c) } catch (_: Exception) { /* A phone that refuses the record: tried again next time. */ }
        h.postDelayed(this, LOOK_MS)
      }
    })
  }

  private fun pause(c: Context) {
    hand?.removeCallbacksAndMessages(null)
    hand?.post {
      QuietStore.editState(c) { it }
      grey(c, false)
    }
  }

  private fun look(c: Context) {
    val now = System.currentTimeMillis()
    val up = SystemClock.elapsedRealtime()
    val events = read(c, readTo, now + 1)
    if (events.isNotEmpty()) readTo = events.last().t + 1
    front = QuietUsage.front(events, front)
    val doc = QuietStore.doc(c)
    val pkg = front
    val spent = if (lookedAt == 0L) 0 else up - lookedAt
    lookedAt = up
    if (pkg == null || pkg == HOME || pkg in QuietApps.never(c)) { grey(c, false); return }

    val ms = if (spent in 1..GAP_MS) spent else 0
    val save = up - savedAt > SAVE_MS
    if (save) savedAt = up
    if (QuietStore.state(c).sessions.containsKey(pkg)) QuietStore.editState(c, save) { QuietRules.spend(it, pkg, ms, now) }
    if (doc.rule(pkg).limitMin > 0) {
      if (up - countedAt > COUNT_MS || todayOf != QuietRules.day(now, TimeZone.getDefault())) { count(c, now); countedAt = up }
      else today = today + (pkg to (today[pkg] ?: 0) + ms)
    }
    grey(c, doc.rule(pkg).ask)

    when (val v = verdict(c, pkg, now)) {
      is Verdict.Open -> askedPkg = null
      is Verdict.TimeUp -> if (doc.waits.leave) leave(c, pkg) else ask(c, pkg, up)
      else -> if (v is Verdict.Ask || v is Verdict.Shut) ask(c, pkg, up)
    }
  }

  private fun ask(c: Context, pkg: String, up: Long) {
    if (askedPkg == pkg && up - askedAt < 2_000) return
    askedPkg = pkg
    askedAt = up
    QuietGateActivity.show(c, pkg, null)
  }

  private fun leave(c: Context, pkg: String) {
    QuietStore.editState(c) { QuietRules.end(it, pkg) }
    QuietHomeActivity.said = QuietApps.nameOf(c, QuietStore.doc(c), pkg)
    try { c.startActivity(QuietPhone.homeIntent()) } catch (_: Exception) { }
  }

  // ------------------------------------------------------------------ for the screens

  /** What to do about an app now. The day's count is read fresh when a limit hangs on it. */
  fun verdict(c: Context, pkg: String, now: Long = System.currentTimeMillis()): Verdict {
    val doc = QuietStore.doc(c)
    if (pkg in QuietApps.never(c)) return Verdict.Open
    val zone = TimeZone.getDefault()
    if (doc.rule(pkg).limitMin > 0 && todayOf != QuietRules.day(now, zone)) count(c, now)
    return QuietRules.decide(pkg, doc, QuietStore.state(c), today[pkg] ?: 0, now, zone)
  }

  fun use(c: Context, daysAgo: Int = 0, now: Long = System.currentTimeMillis()): DayUse {
    val zone = TimeZone.getDefault()
    val from = QuietRules.startOfDay(now, zone, -daysAgo)
    val to = if (daysAgo == 0) now else QuietRules.startOfDay(now, zone, 1 - daysAgo)
    return QuietUsage.day(read(c, from - 3 * 3_600_000L, to), from, to, skip(c))
  }

  private fun count(c: Context, now: Long) {
    today = use(c, 0, now).apps
    todayOf = QuietRules.day(now, TimeZone.getDefault())
  }

  /** Not time spent on anything: home screens and the phone's own surfaces. */
  private fun skip(c: Context): Set<String> = homes ?: (setOf(HOME, "android", "com.android.systemui") + try {
    c.packageManager.queryIntentActivities(QuietPhone.homeIntent(), 0).map { it.activityInfo.packageName }.filter { it != QuietApps.settings(c) && it != c.packageName }
  } catch (_: Exception) { emptyList() }).also { homes = it }
  private var homes: Set<String>? = null

  private fun read(c: Context, from: Long, to: Long): List<Ev> {
    if (!QuietPhone.seesUse(c)) return emptyList()
    val got = try { c.getSystemService(UsageStatsManager::class.java)?.queryEvents(from, to) } catch (_: Exception) { null } ?: return emptyList()
    val out = ArrayList<Ev>()
    val e = UsageEvents.Event()
    while (got.hasNextEvent()) {
      got.getNextEvent(e)
      when (e.eventType) {
        QuietUsage.RESUMED, QuietUsage.PAUSED, QuietUsage.STOPPED, QuietUsage.SCREEN_OFF, QuietUsage.UNLOCKED, QuietUsage.SHUTDOWN ->
{
          val cls = e.className.orEmpty()
          val own = e.packageName == c.packageName && cls.startsWith(OWN)
          out.add(Ev(e.timeStamp, e.eventType, if (own) HOME else e.packageName.orEmpty(), cls))
        }
      }
    }
    return out
  }

  private fun grey(c: Context, on: Boolean) {
    if (QuietStore.doc(c).grey != "asked") { greyOn = null; return }
    if (greyOn == on) return
    greyOn = on
    QuietGrey.set(c, on)
  }
}
