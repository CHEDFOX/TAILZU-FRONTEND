package expo.modules.tulmiquiet

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.LinearLayout
import android.widget.TextView
import java.util.TimeZone
import java.util.concurrent.Executors

/**
 * THE QUESTION BEFORE AN APP, over whatever is open: how long, time's up, or shut. Leaving is always the first and largest choice, and
 * it is there from the first moment; going in comes after the wait the person chose. That order is what works: in the one large study of
 * this, the button to turn back did more than the wait, and a message did nothing (TAILZU-BACKEND docs/quiet-phone.md).
 */
class QuietGateActivity : Activity() {
  private lateinit var kit: QuietKit
  private var pkg = ""
  private var entry: String? = null
  private var line: QuietLine? = null
  private val io = Executors.newSingleThreadExecutor()
  private val main = Handler(Looper.getMainLooper())

  override fun onCreate(state: Bundle?) { super.onCreate(state); read(intent) }
  override fun onNewIntent(i: Intent?) { super.onNewIntent(i); setIntent(i); read(i) }

  /** Left, or the screen went dark: the question is over. The app underneath is asked about again when it is back in front. */
  override fun onStop() { super.onStop(); if (!isChangingConfigurations) finish() }
  override fun onDestroy() { line?.stop(); io.shutdownNow(); super.onDestroy() }

  @Deprecated("Back is leaving")
  @Suppress("OVERRIDE_DEPRECATION", "MissingSuperCall")
  override fun onBackPressed() = leave()

  private fun read(i: Intent?) {
    pkg = i?.getStringExtra(PKG).orEmpty()
    entry = i?.getStringExtra(ENTRY)
    if (pkg.isEmpty()) { finish(); return }
    kit = QuietKit(this, QuietStore.doc(this).look)
    kit.dress(this)
    when (val v = QuietGuard.verdict(this, pkg)) {
      is Verdict.Open -> enter()
      is Verdict.Ask -> ask()
      is Verdict.TimeUp -> timeUp(v.session)
      is Verdict.Shut -> shut(v)
    }
  }

  private val name: String get() = QuietApps.nameOf(this, QuietStore.doc(this), pkg)

  // ------------------------------------------------------------------ the three screens

  private fun ask() {
    val sub = kit.note("")
    val rest = column()
    page("Open $name?", sub, kit.button("Not now") { leave() }, rest)
    numbers { today, _ -> if (today.first > 0) sub.text = "${QuietWords.span(today.first)} today, opened ${QuietWords.plural(today.second, "time")}" }
    wait(rest, QuietStore.doc(this).waits.open) { times(rest, "How long?", listOf(1, 5, 10, 15, 30, 60)) }
  }

  private fun timeUp(s: Session) {
    val sub = kit.note("${QuietWords.minutes(s.minutes)} on $name.")
    val rest = column()
    page("Time's up.", sub, kit.button("Leave $name") { leave() }, rest)
    numbers { today, week -> if (today.first > 0) sub.text = "${QuietWords.minutes(s.minutes)} on $name. ${QuietWords.span(today.first)} today, ${QuietWords.span(week)} in 7 days." }
    wait(rest, QuietStore.doc(this).waits.more) {
      times(rest, "More time", listOf(1, 5, 15))
      rest.addView(kit.link("Shut it instead") { QuietAppSheet.block(this, kit, name, listOf(pkg)) { leave() } }, kit.lp().apply { topMargin = kit.dp(8) })
    }
  }

  private fun shut(v: Verdict.Shut) {
    val now = System.currentTimeMillis()
    val until = QuietAppSheet.until(this, v.until, now)
    val why = when (v.why) {
      Why.BLOCK -> "You shut it until $until."
      Why.HOURS -> "${v.name.ifBlank { "Shut hours" }}: it opens again $until."
      Why.LIMIT -> "You've used your ${QuietWords.minutes(QuietStore.doc(this).rule(pkg).limitMin)} for today. It opens again $until."
    }
    val rest = column()
    page("$name is shut.", kit.note(why), kit.button("OK") { leave() }, rest)
    if (!QuietRules.passLeft(QuietStore.doc(this), QuietStore.state(this), now, TimeZone.getDefault())) return
    rest.addView(kit.link("I really need it") {
      rest.removeAllViews()
      rest.addView(kit.note("One emergency opening a day. Wait a minute, then it opens for ${QuietRules.PASS_MIN}."), kit.lp().apply { bottomMargin = kit.dp(18) })
      wait(rest, QuietRules.PASS_WAIT_SEC) {
        rest.addView(kit.button("Open for ${QuietRules.PASS_MIN} minutes", false) {
          QuietStore.editState(this) { QuietRules.usePass(it, pkg, System.currentTimeMillis(), TimeZone.getDefault()) }
          enter()
        }, kit.lp())
      }
    })
  }

  // ------------------------------------------------------------------ their parts

  private fun column() = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }

  private fun page(title: String, sub: TextView, first: View, rest: View) {
    line?.stop()
    val body = column().apply { gravity = Gravity.CENTER_VERTICAL }
    body.addView(kit.title(title).apply { kit.dress(this, 36f, big = true) }, kit.lp())
    body.addView(sub.apply { minimumHeight = kit.dp(24) }, kit.lp().apply { topMargin = kit.dp(12); bottomMargin = kit.dp(34) })
    body.addView(first, kit.lp())
    // What comes after the wait is said aloud too.
    body.addView(rest.apply { minimumHeight = kit.dp(220); accessibilityLiveRegion = View.ACCESSIBILITY_LIVE_REGION_POLITE }, kit.lp().apply { topMargin = kit.dp(26) })
    setContentView(kit.screen(body), ViewGroup.LayoutParams(-1, -1))
  }

  private fun wait(into: LinearLayout, seconds: Int, then: () -> Unit) {
    line?.stop()
    if (seconds <= 0) { then(); return }
    val l = QuietLine(kit).apply { contentDescription = "Wait ${QuietWords.plural(seconds, "second")}" }
    line = l
    into.addView(l, kit.lp())
    l.run(seconds) { if (!isDestroyed) { into.removeView(l); then() } }
  }

  private fun times(into: LinearLayout, label: String, minutes: List<Int>) {
    into.addView(kit.note(label), kit.lp().apply { bottomMargin = kit.dp(12) })
    into.addView(kit.choices(minutes.map(QuietWords::minutes)) { i ->
      val now = System.currentTimeMillis()
      QuietStore.editState(this) { QuietRules.take(it, pkg, minutes[i], now) }
      enter()
    }, kit.lp())
  }

  /** Today (time and openings) and the week, for this app, counted off the main thread. */
  private fun numbers(done: (Pair<Long, Int>, Long) -> Unit) {
    if (!QuietPhone.seesUse(this)) return
    val c = applicationContext
    io.execute {
      val days = (0..6).map { QuietGuard.use(c, it) }
      val today = (days[0].apps[pkg] ?: 0L) to (days[0].opens[pkg] ?: 0)
      main.post { if (!isDestroyed) done(today, days.sumOf { it.apps[pkg] ?: 0L }) }
    }
  }

  /** In: the app that was tapped, or the one already open under this. */
  private fun enter() {
    entry?.let { QuietOpen.launch(this, it, null) }
    finish()
  }

  private fun leave() {
    QuietStore.editState(this) { QuietRules.end(it, pkg) }
    try { startActivity(QuietPhone.homeIntent()) } catch (_: Exception) { }
    finish()
  }

  companion object {
    private const val PKG = "pkg"
    private const val ENTRY = "entry"

    fun show(c: Context, pkg: String, entry: String?) {
      try {
        c.startActivity(Intent(c, QuietGateActivity::class.java).putExtra(PKG, pkg).putExtra(ENTRY, entry).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      } catch (_: Exception) {
        // A phone that will not let the home screen come forward: the app stays open, and is held the next time it is opened from here.
      }
    }
  }
}
