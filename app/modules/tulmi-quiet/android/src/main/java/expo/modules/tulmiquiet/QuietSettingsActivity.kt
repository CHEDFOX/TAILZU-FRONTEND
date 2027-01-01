package expo.modules.tulmiquiet

import android.app.Activity
import android.app.TimePickerDialog
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.text.format.DateFormat
import android.view.View
import android.view.ViewGroup
import android.widget.LinearLayout
import android.widget.ScrollView
import java.util.TimeZone
import java.util.UUID
import java.util.concurrent.Executors

/**
 * ITS SETTINGS, AND THE WAY IN AND OUT. Off, this is one page: what it is, and one button. On, it is a page of rows, each to a page of
 * its own. Every page is drawn again from the document when it changes, so nothing here remembers anything. Going back to the old
 * home screen is on the first page, asks once, and never makes anyone wait.
 */
class QuietSettingsActivity : Activity() {
  private val stack = ArrayDeque<String>()
  private lateinit var kit: QuietKit
  private var scroll: ScrollView? = null
  private var askedAt = 0L
  private val io = Executors.newSingleThreadExecutor()
  private val main = Handler(Looper.getMainLooper())
  private val changed: () -> Unit = { draw(keep = true) }

  override fun onCreate(state: Bundle?) {
    super.onCreate(state)
    stack.addAll(state?.getStringArray(PAGES)?.toList() ?: pagesFor(intent))
    askedAt = state?.getLong(ASKED) ?: 0
    QuietStore.watch(changed)
    QuietApps.start(this, changed)
  }

  override fun onSaveInstanceState(o: Bundle) { super.onSaveInstanceState(o); o.putStringArray(PAGES, stack.toTypedArray()); o.putLong(ASKED, askedAt) }
  override fun onNewIntent(i: Intent?) { super.onNewIntent(i); stack.clear(); stack.addAll(pagesFor(i)); draw() }
  override fun onDestroy() { QuietStore.unwatch(changed); QuietApps.stop(changed); io.shutdownNow(); super.onDestroy() }

  private fun pagesFor(i: Intent?) = listOf("") + listOfNotNull(i?.getStringExtra(PAGE)?.takeIf { it.isNotEmpty() })

  override fun onResume() {
    super.onResume()
    if (askedAt > 0) answered()
    QuietGrey.apply(this)
    QuietSlots.plan(this)
    draw(keep = true)
  }

  @Deprecated("Android's own back: one page back, then out")
  @Suppress("OVERRIDE_DEPRECATION", "MissingSuperCall")
  override fun onBackPressed() { if (stack.size > 1) { stack.removeLast(); draw() } else finish() }

  private fun go(page: String) { stack.addLast(page); draw() }

  private fun draw(keep: Boolean = false) {
    if (isDestroyed) return
    val doc = QuietStore.doc(this)
    kit = QuietKit(this, doc.look)
    kit.dress(this)
    val at = if (keep) scroll?.scrollY ?: 0 else 0
    val page = stack.last()
    val body = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
    when {
      !QuietPhone.on(this) -> intro(body)
      page == "apps" -> apps(body, doc)
      page == "hours" -> hours(body, doc)
      page.startsWith("hours/") -> doc.hours.firstOrNull { it.id == page.removePrefix("hours/") }?.let { oneHours(body, it) } ?: run { stack.removeLast(); draw(); return }
      page == "waits" -> waits(body, doc)
      page == "notices" -> notices(body, doc)
      page == "inbox" -> inbox(body, doc)
      page == "time" -> time(body, doc)
      page == "look" -> look(body, doc)
      page == "hidden" -> hidden(body, doc)
      else -> first(body, doc)
    }
    val s = kit.screen(body)
    scroll = s
    setContentView(s, ViewGroup.LayoutParams(-1, -1))
    if (at > 0) s.post { s.scrollTo(0, at) }
  }

  private fun edit(change: (QuietDoc) -> QuietDoc) = QuietStore.edit(this, change)
  private fun clock(m: Int) = QuietWords.clock(m, DateFormat.is24HourFormat(this))
  /** A view that brought its own height (a rule) keeps it: a bare View told to wrap takes the whole page. */
  private fun LinearLayout.put(v: View, top: Int = 0) =
    addView(v, ((v.layoutParams as? LinearLayout.LayoutParams) ?: kit.lp()).apply { topMargin = kit.dp(top) })

  // ------------------------------------------------------------------ in and out

  private fun intro(b: LinearLayout) {
    b.put(kit.title("Quiet phone").apply { kit.dress(this, 36f) }, 24)
    b.put(kit.text("A home screen made of words. No icons, no badges, nothing that asks to be looked at.", 18f), 14)
    listOf(
      "Your apps by name, with the few you pick on the front.",
      "A short wait and one question before the apps that pull at you: how long?",
      "Limits, hours and blocks you set yourself.",
      "Notifications that wait until you want them.",
    ).forEach { b.put(kit.note(it), 14) }
    b.put(kit.note("Everything stays on this phone. X0 Bot never sees your apps, your time or your notifications."), 26)
    b.put(kit.button("Make it my home screen") { askedAt = SystemClock.elapsedRealtime(); QuietPhone.ask(this, 1) }, 34)
    b.put(kit.link("Not now") { finish() }, 6)
    b.put(kit.note("You can go back to your old home screen whenever you like, in its settings."), 10)
  }

  /** Back from Android's own question. */
  private fun answered() {
    val took = SystemClock.elapsedRealtime() - askedAt
    if (QuietPhone.on(this)) {
      askedAt = 0
      startActivity(QuietPhone.homeIntent())
      finish()
    } else if (took < 700 && Build.VERSION.SDK_INT >= 29) {
      // Said no before, so Android answered by itself without showing anything: its own page for this is the way left.
      askedAt = 1
      if (!QuietPhone.start(this, listOf(Intent(android.provider.Settings.ACTION_HOME_SETTINGS)))) { askedAt = 0; QuietPhone.enable(this, false) }
    } else {
      askedAt = 0
      QuietPhone.enable(this, false)
    }
  }

  private fun goBack() {
    QuietSheet(kit).title("Go back to your old home screen?").note("Nothing here is held any more. Your choices stay on this phone in case you come back.")
      .button("Go back") {
        QuietGuard.stop(this)
        QuietGrey.remove(this)
        QuietStore.editHeld(this) { emptyList() }
        QuietPhone.enable(this, false)
        QuietSlots.plan(this)
        try { startActivity(QuietPhone.homeIntent()) } catch (_: Exception) { }
        finish()
      }.link("Stay").show()
  }

  // ------------------------------------------------------------------ the first page

  private fun first(b: LinearLayout, doc: QuietDoc) {
    val now = System.currentTimeMillis()
    b.put(kit.title("Quiet phone"))
    b.addView(kit.gap(12))
    val held = doc.rules.count { !it.value.isEmpty(now) }
    b.put(kit.row("Apps that wait", if (held > 0) "$held" else "None", "Ask how long, limit a day, or shut") { go("apps") })
    b.put(kit.row("Shut hours", doc.hours.count { it.on }.let { if (it > 0) "$it on" else "Off" }, "Times some apps stay shut") { go("hours") })
    b.put(kit.row("Waits", seconds(doc.waits.open), "How long before an app opens") { go("waits") })
    b.put(kit.row("Notifications", if (doc.notices.on) "${QuietStore.held(this).size} waiting" else "All come through") { go("notices") })
    b.put(kit.row("Screen time") { go("time") })
    if (Build.VERSION.SDK_INT >= 35) b.put(kit.row("Grey screen", GREY.getValue(doc.grey)) { grey(doc) })
    b.put(kit.row("Look") { go("look") })
    if (doc.hidden.isNotEmpty()) b.put(kit.row("Hidden apps", "${doc.hidden.size}") { go("hidden") })
    if (doc.holdsAny(now) && !QuietPhone.seesUse(this)) {
      b.put(kit.row("Hold apps wherever they open", "Allow", "Now only the ones opened from this home screen are held") { QuietAppSheet.access(this, kit, always = true) })
    }
    b.put(kit.rule(), 18)
    b.put(kit.row("Go back to my old home screen") { goBack() }, 6)
    b.put(kit.note("Everything here stays on this phone."), 10)
  }

  private fun grey(doc: QuietDoc) {
    val s = QuietSheet(kit).title("Grey screen").note("The whole phone without colour. It silences nothing.")
    QuietDoc.GREYS.forEach { g ->
      s.item(GREY.getValue(g), if (doc.grey == g) "Chosen" else null) {
        val put = { edit { it.copy(grey = g) }; QuietGrey.apply(this, chosen = true) }
        when {
          g == "off" -> put()
          QuietPhone.mayGrey(this) -> { put(); if (g == "asked") QuietAppSheet.access(this, kit) }
          else -> QuietSheet(kit).title("Let Quiet phone turn the screen grey")
            .note("Android keeps this with Do Not Disturb. Quiet phone adds one mode of its own, which only takes the colour away. It doesn't read or change your other modes.")
            .button("Continue") { put(); QuietPhone.start(this, QuietPhone.greySettings()) }.link("Not now").show()
        }
      }
    }
    s.show()
  }

  // ------------------------------------------------------------------ apps that wait

  private fun apps(b: LinearLayout, doc: QuietDoc) {
    val now = System.currentTimeMillis()
    b.put(kit.title("Apps that wait"))
    b.put(kit.note("Before one opens you wait a moment, then say how long. When the time is up it asks you to leave."), 10)
    b.addView(kit.gap(10))
    val set = doc.rules.filterValues { !it.isEmpty(now) }.keys.map { it to QuietApps.nameOf(this, doc, it) }
    QuietWords.sorted(set) { it.second }.forEach { (pkg, name) ->
      b.put(kit.row(name, QuietAppSheet.state(this, pkg)) { QuietSheet(kit).title(name).also { QuietAppSheet.rules(this, kit, it, pkg, name) }.show() })
    }
    val pulls = QuietApps.all.filter { it.pulls }.map { it.pkg }.distinct().filter { it !in QuietApps.never(this) && !doc.rule(it).ask }
    if (set.isEmpty() && pulls.isNotEmpty()) b.put(kit.button("Start with social, video and games (${pulls.size})") {
      edit { d -> pulls.fold(d) { x, p -> x.withRule(p, now) { it.copy(ask = true) } } }
      QuietAppSheet.access(this, kit)
    }, 12)
    b.put(kit.button("Add an app", set.isNotEmpty()) {
      pick("Which app?", null) { a ->
        val name = QuietApps.name(QuietStore.doc(this), a)
        QuietSheet(kit).title(name).also { QuietAppSheet.rules(this, kit, it, a.pkg, name) }.show()
      }
    }, 12)
  }

  /** One app to choose, or with `chosen` several to switch on and off. Calling for help and the way out are never in it. */
  private fun pick(title: String, chosen: Set<String>?, none: (() -> Unit)? = null, all: Boolean = false, tap: (App) -> Unit) {
    val doc = QuietStore.doc(this)
    val never = if (all) setOf(packageName) else QuietApps.never(this)
    val list = QuietWords.sorted(QuietApps.all.filter { it.pkg !in never }.let { if (all) it else it.distinctBy(App::pkg) }) { QuietApps.name(doc, it) }
    val now = chosen?.toMutableSet()
    val s = QuietSheet(kit).title(title)
    if (none != null) s.item("Nothing") { none() }
    list.forEach { a ->
      val name = QuietApps.name(doc, a)
      if (now == null) s.item(name, if (a.work) "work" else null) { tap(a) }
      else {
        val spot = android.widget.FrameLayout(this)
        fun line() {
          spot.removeAllViews()
          spot.addView(kit.toggle(name, a.pkg in now) { on -> if (on) now.add(a.pkg) else now.remove(a.pkg); line(); tap(a) })
        }
        line()
        s.add(spot)
      }
    }
    if (now != null) s.button("Done") { }
    s.show()
  }

  // ------------------------------------------------------------------ shut hours

  private fun hours(b: LinearLayout, doc: QuietDoc) {
    b.put(kit.title("Shut hours"))
    b.put(kit.note("Times of the day when the apps you choose don't open."), 10)
    b.addView(kit.gap(10))
    doc.hours.forEach { h -> b.put(kit.row(h.name.ifBlank { "Shut hours" }, if (h.on) "On" else "Off", line(h)) { go("hours/${h.id}") }) }
    fun add(name: String, start: Int, end: Int, days: Int) {
      val h = Hours(UUID.randomUUID().toString().take(8), name, start, end, days, doc.rules.filterValues { it.ask }.keys.toList(), false)
      edit { it.copy(hours = it.hours + h) }
      go("hours/${h.id}")
    }
    if (doc.hours.isEmpty()) {
      b.put(kit.row("Mornings", null, "${clock(390)} to ${clock(540)}, every day") { add("Mornings", 390, 540, 127) })
      b.put(kit.row("Evenings", null, "${clock(1320)} to ${clock(420)}, every day") { add("Evenings", 1320, 420, 127) })
      b.put(kit.row("Work", null, "${clock(540)} to ${clock(1020)}, weekdays") { add("Work", 540, 1020, 31) })
    }
    b.put(kit.button("Add hours", doc.hours.isNotEmpty()) { add("", 540, 1020, 31) }, 14)
  }

  private fun line(h: Hours) = "${clock(h.start)} to ${clock(h.end)}, ${QuietWords.days(h.days).replaceFirstChar { if (h.days in setOf(127, 31, 96, 0)) it.lowercase() else it.toString() }}, ${QuietWords.plural(h.apps.size, "app")}"

  private fun oneHours(b: LinearLayout, h: Hours) {
    val loosen = QuietStore.doc(this).waits.loosen
    fun change(f: (Hours) -> Hours) = edit { d -> d.copy(hours = d.hours.map { if (it.id == h.id) f(it) else it }) }
    b.put(kit.title(h.name.ifBlank { "Shut hours" }))
    b.addView(kit.gap(10))
    b.put(kit.toggle("Use these hours", h.on, if (h.on) "Switch it off to change it" else null) { on ->
      if (!on) QuietSheet.wait(kit, loosen, "Switch off ${h.name.ifBlank { "these hours" }}?", "Switch it off") { change { it.copy(on = false) } }
      else if (h.apps.isEmpty()) QuietSheet(kit).title("Choose some apps first.").button("OK") { }.show()
      else { change { it.copy(on = true) }; QuietAppSheet.access(this, kit) }
    })
    if (h.on) { b.put(kit.note(line(h)), 12); return }
    b.put(kit.row("Name", h.name.ifBlank { "None" }) { QuietSheet.ask(kit, "Name", h.name, "Evenings") { n -> change { it.copy(name = n) } } })
    b.put(kit.row("From", clock(h.start)) { time(h.start) { m -> change { it.copy(start = m) } } })
    b.put(kit.row("To", clock(h.end), if (h.end <= h.start) "The next morning" else null) { time(h.end) { m -> change { it.copy(end = m) } } })
    b.put(kit.row("Apps", "${h.apps.size}") {
      pick("Which apps stay shut?", h.apps.toSet()) { a -> change { it.copy(apps = if (a.pkg in it.apps) it.apps - a.pkg else it.apps + a.pkg) } }
    })
    b.put(kit.label("Days"))
    QuietWords.DAY.forEachIndexed { i, _ ->
      val bit = 1 shl i
      b.put(kit.toggle(DAYS[i], h.days and bit != 0) { on -> change { it.copy(days = if (on) it.days or bit else it.days and bit.inv()) } })
    }
    b.put(kit.link("Delete these hours") { edit { d -> d.copy(hours = d.hours.filter { it.id != h.id }) } }, 18)
  }

  private fun time(now: Int, done: (Int) -> Unit) {
    TimePickerDialog(this, if (kit.ink.dark) android.R.style.Theme_DeviceDefault_Dialog_Alert else android.R.style.Theme_DeviceDefault_Light_Dialog_Alert,
      { _, h, m -> done(h * 60 + m) }, now / 60, now % 60, DateFormat.is24HourFormat(this)).show()
  }

  // ------------------------------------------------------------------ waits

  private fun seconds(s: Int) = when { s == 0 -> "None"; s % 60 == 0 -> QuietWords.minutes(s / 60); else -> QuietWords.plural(s, "second") }

  private fun waits(b: LinearLayout, doc: QuietDoc) {
    val w = doc.waits
    fun set(f: (Waits) -> Waits) = edit { it.copy(waits = f(it.waits)) }
    /** Making any of this easier takes the wait that is set now. */
    fun guarded(looser: Boolean, what: String, run: () -> Unit) = if (looser) QuietSheet.wait(kit, w.loosen, what, "Change it", run) else run()
    fun choose(title: String, now: Int, of: List<Int>, put: (Int) -> Unit) {
      val s = QuietSheet(kit).title(title)
      s.add(kit.choices(of.map(::seconds), of.indexOf(now).takeIf { it >= 0 }) { i -> s.close(); guarded(of[i] < now, "Wait less?") { put(of[i]) } }, 14).show()
    }
    b.put(kit.title("Waits"))
    b.put(kit.note("A moment to change your mind. Turning back is always one tap."), 10)
    b.addView(kit.gap(10))
    b.put(kit.row("Before an app opens", seconds(w.open)) { choose("Before an app opens", w.open, OPEN) { v -> set { it.copy(open = v) } } })
    b.put(kit.row("Before more time", seconds(w.more)) { choose("Before more time", w.more, OPEN) { v -> set { it.copy(more = v) } } })
    b.put(kit.row("Before a rule gets easier", seconds(w.loosen)) { choose("Before a rule gets easier", w.loosen, LOOSEN) { v -> set { it.copy(loosen = v) } } })
    b.put(kit.toggle("Go home when time is up", w.leave, "No question, no more time") { on -> guarded(!on, "Be asked instead?") { set { it.copy(leave = on) } } })
    b.put(kit.toggle("One emergency opening a day", w.pass, "A minute's wait, then ${QuietRules.PASS_MIN} minutes in a shut app") { on ->
      guarded(on, "Allow an emergency opening?") { set { it.copy(pass = on) } }
    })
  }

  // ------------------------------------------------------------------ notifications

  private fun notices(b: LinearLayout, doc: QuietDoc) {
    val n = doc.notices
    fun set(f: (Notices) -> Notices) { edit { it.copy(notices = f(it.notices)) }; QuietSlots.plan(this) }
    b.put(kit.title("Notifications"))
    b.put(kit.note("Held ones wait in a list and go after three days. Calls, alarms, directions and music always come through."), 10)
    b.addView(kit.gap(10))
    b.put(kit.toggle("Hold notifications", n.on) { on ->
      // Messages come through from the start: a code or a person is usually in them.
      set { it.copy(on = on, through = if (on && it.through.isEmpty()) setOfNotNull(QuietApps.messages(this)) else it.through) }
      if (on) listen()
    })
    val sees = QuietPhone.seesNotices(this)
    if (n.on && !sees) b.put(kit.row("Android has to allow it", "Allow", "Nothing is held until then") { listen() })
    b.put(kit.row("Waiting", "${QuietStore.held(this).size}") { go("inbox") })
    if (!n.on) return
    b.put(kit.row("Come straight through", QuietWords.plural(n.through.size, "app")) {
      pick("Which come straight through?", n.through) { a -> set { it.copy(through = if (a.pkg in it.through) it.through - a.pkg else it.through + a.pkg) } }
    })
    b.put(kit.label("Tell me what's waiting at"))
    b.put(kit.note("One quiet line that says how many, and from which apps."))
    n.slots.forEach { m -> b.put(kit.row(clock(m), "Remove") { set { it.copy(slots = it.slots - m) } }) }
    if (n.slots.isEmpty()) b.put(kit.row("Three times a day", null, "${clock(540)}, ${clock(780)} and ${clock(1080)}") { set { it.copy(slots = listOf(540, 780, 1080)) } })
    if (n.slots.size < 6) b.put(kit.row("Add a time") { time(540) { m -> set { it.copy(slots = (it.slots + m).distinct().sorted()) } } })
  }

  private fun listen() {
    if (QuietPhone.seesNotices(this)) return
    QuietSheet(kit).title("Let Quiet phone hold notifications")
      .note("Android calls this notification access. Quiet phone sees each notification as it comes, lets through the ones you chose and keeps the rest in a list.\n\n" +
        "They stay on this phone and go after three days. X0 Bot never gets them, and they are never used for ads.")
      .button("Continue") { QuietPhone.start(this, QuietPhone.noticeSettings(this)) }.link("Not now").show()
  }

  private fun inbox(b: LinearLayout, doc: QuietDoc) {
    val held = QuietHold.fresh(QuietStore.held(this), System.currentTimeMillis())
    b.put(kit.title(if (held.isEmpty()) "Nothing waiting" else "${held.size} waiting"))
    val h24 = DateFormat.is24HourFormat(this)
    val now = System.currentTimeMillis()
    QuietHold.groups(held).forEach { (pkg, list) ->
      b.put(kit.label(QuietApps.nameOf(this, doc, pkg)))
      list.forEach { h ->
        b.put(kit.row(h.title.ifBlank { h.text }, ago(h.at, now, h24), h.text.takeIf { h.title.isNotBlank() && it.isNotBlank() }) { openHeld(h) })
      }
    }
    if (held.isNotEmpty()) b.put(kit.button("Clear them all", false) { QuietStore.editHeld(this) { emptyList() }; QuietListener.taps.clear() }, 24)
  }

  private fun ago(t: Long, now: Long, h24: Boolean): String {
    val c = QuietRules.calendar(t, TimeZone.getDefault())
    val at = QuietWords.clock(c.get(java.util.Calendar.HOUR_OF_DAY) * 60 + c.get(java.util.Calendar.MINUTE), h24)
    return if (t >= QuietRules.startOfDay(now, TimeZone.getDefault())) at else "${QuietWords.DAY[(c.get(java.util.Calendar.DAY_OF_WEEK) + 5) % 7]} $at"
  }

  /** Where it leads, once the app's own rule has been asked; then it is gone from the list. */
  private fun openHeld(h: Held) {
    val tap = QuietListener.taps.remove(h.key)
    val app = QuietApps.all.firstOrNull { it.pkg == h.pkg }
    if (tap != null && QuietGuard.verdict(this, h.pkg) is Verdict.Open) {
      try {
        val o = if (Build.VERSION.SDK_INT >= 34) android.app.ActivityOptions.makeBasic()
          .setPendingIntentBackgroundActivityStartMode(android.app.ActivityOptions.MODE_BACKGROUND_ACTIVITY_START_ALLOWED).toBundle() else null
        startIntentSender(tap.intentSender, null, 0, 0, 0, o)
      } catch (_: Exception) { app?.let { QuietOpen.open(this, it.id, null) } }
    } else app?.let { QuietOpen.open(this, it.id, null) }
    QuietStore.editHeld(this) { l -> l.filter { it.key != h.key } }
  }

  // ------------------------------------------------------------------ screen time

  private fun time(b: LinearLayout, doc: QuietDoc) {
    b.put(kit.title("Screen time"))
    if (!QuietPhone.seesUse(this)) {
      b.put(kit.note("See how long you spend, by day and by app. Android has to allow it first."), 10)
      b.put(kit.button("Continue") { QuietAppSheet.access(this, kit, always = true) }, 24)
      return
    }
    val spot = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
    b.put(spot, 10)
    val c = applicationContext
    val now = System.currentTimeMillis()
    val fill = { days: List<DayUse> ->
      spot.removeAllViews()
      val today = days[0]
      spot.put(kit.text(QuietWords.span(today.totalMs), 40f))
      spot.put(kit.note("today, ${QuietWords.plural(today.unlocks, "unlock")}"), 6)
      spot.put(QuietBars(kit, days.indices.reversed().map { i ->
        QuietWords.DAY[(QuietRules.calendar(QuietRules.startOfDay(now, TimeZone.getDefault(), -i), TimeZone.getDefault()).get(java.util.Calendar.DAY_OF_WEEK) + 5) % 7] to days[i].totalMs
      }), 26)
      spot.put(kit.label("Today, by app"))
      today.apps.entries.sortedByDescending { it.value }.take(15).filter { it.value >= 60_000 }.forEach { (pkg, ms) ->
        val name = QuietApps.nameOf(this, doc, pkg)
        val held = pkg !in QuietApps.never(this)
        spot.put(kit.row(name, QuietWords.span(ms), today.opens[pkg]?.let { "opened ${QuietWords.plural(it, "time")}" },
          if (held) ({ QuietSheet(kit).title(name).also { QuietAppSheet.rules(this, kit, it, pkg, name) }.show(); Unit }) else null))
      }
      spot.put(kit.note("Counted from this phone's own record, and only the app in front. Android keeps about a week of it."), 18)
    }
    counted?.let { (at, days) -> if (now - at < 60_000) { fill(days); return } }
    if (!io.isShutdown) io.execute {
      val days = (0..6).map { QuietGuard.use(c, it) }
      main.post { if (!isDestroyed) { counted = now to days; fill(days) } }
    }
  }
  private var counted: Pair<Long, List<DayUse>>? = null

  // ------------------------------------------------------------------ look

  private fun look(b: LinearLayout, doc: QuietDoc) {
    val l = doc.look
    fun set(f: (Look) -> Look) = edit { it.copy(look = f(it.look)) }
    b.put(kit.title("Look"))
    b.put(kit.label("Colour"))
    b.put(kit.choices(listOf("As the phone", "Black", "White"), QuietDoc.THEMES.indexOf(l.theme)) { i -> set { it.copy(theme = QuietDoc.THEMES[i]) } })
    b.put(kit.label("Letters"))
    b.put(kit.choices(listOf("Geist", "Bricolage", "Dots", "Phone's own", "Serif", "Typewriter"), QuietDoc.FONTS.indexOf(l.font)) { i -> set { it.copy(font = QuietDoc.FONTS[i]) } })
    b.put(kit.label("Size"))
    b.put(kit.choices(listOf("Small", "Medium", "Large", "Largest"), l.size, perLine = 4) { i -> set { it.copy(size = i) } })
    b.put(kit.label("On the front"))
    b.put(kit.toggle("Battery line", l.battery) { on -> set { it.copy(battery = on) } })
    b.put(kit.toggle("Time spent today", l.today) { on -> set { it.copy(today = on) } })
    fun corner(label: String, now: Fav?, put: (Fav?) -> Unit) = b.put(kit.row(label, now?.let { doc.names[it.id] ?: it.label } ?: "Nothing") {
      pick(label, null, none = { put(null) }, all = true) { a -> put(Fav(a.id, a.label)) }
    })
    corner("Left corner", doc.left) { f -> edit { it.copy(left = f) } }
    corner("Right corner", doc.right) { f -> edit { it.copy(right = f) } }
    b.put(kit.label("In the list"))
    b.put(kit.toggle("Keyboard opens by itself", l.keyboard) { on -> set { it.copy(keyboard = on) } })
  }

  private fun hidden(b: LinearLayout, doc: QuietDoc) {
    b.put(kit.title("Hidden apps"))
    b.put(kit.note("Not in the list. Type a hidden app's whole name to open it."), 10)
    b.addView(kit.gap(10))
    doc.hidden.mapNotNull(QuietApps::find).forEach { a -> b.put(kit.row(QuietApps.name(doc, a), "Show") { edit { it.copy(hidden = it.hidden - a.id) } }) }
  }

  companion object {
    private const val PAGE = "page"
    private const val PAGES = "pages"
    private const val ASKED = "asked"
    private val OPEN = listOf(0, 5, 10, 15, 30, 60)
    private val LOOSEN = listOf(0, 10, 30, 60, 300, 600)
    private val DAYS = listOf("Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday")
    private val GREY = mapOf("off" to "Off", "asked" to "While an app that asks is open", "always" to "Always")

    fun intent(c: Context, page: String): Intent = Intent(c, QuietSettingsActivity::class.java).putExtra(PAGE, page)
  }
}
