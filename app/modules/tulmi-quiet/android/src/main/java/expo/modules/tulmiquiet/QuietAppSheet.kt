package expo.modules.tulmiquiet

import android.app.Activity
import java.util.TimeZone

/** WHAT CAN BE DONE WITH ONE APP: hold it on the home screen or in the list. */
internal object QuietAppSheet {
  private val LIMITS = listOf(15, 30, 45, 60, 90, 120)

  /** The app's rule in a word or two: "shut until 18:00", "asks", "30 min a day". Null when nothing holds it. */
  fun state(c: Activity, pkg: String): String? {
    val doc = QuietStore.doc(c)
    val r = doc.rule(pkg)
    val now = System.currentTimeMillis()
    val shut = if (doc.rules.containsKey(pkg) || doc.hours.any { it.on && pkg in it.apps }) QuietGuard.verdict(c, pkg, now) as? Verdict.Shut else null
    return when {
      shut != null -> "shut until ${until(c, shut.until, now)}"
      r.limitMin > 0 -> "${QuietWords.minutes(r.limitMin)} a day"
      r.ask -> "asks"
      else -> null
    }
  }

  fun until(c: Activity, t: Long, now: Long = System.currentTimeMillis()) =
    QuietWords.until(t, now, TimeZone.getDefault(), android.text.format.DateFormat.is24HourFormat(c))

  fun show(a: Activity, kit: QuietKit, f: Fav) {
    val doc = QuietStore.doc(a)
    val sheet = QuietSheet(kit)
    val at = doc.favs.indexOfFirst { it.id == f.id }
    val folder = doc.folders.firstOrNull { QuietApps.FOLDER + it.id == f.id }
    val app = QuietApps.find(f.id)
    sheet.title(folder?.name ?: app?.let { QuietApps.name(doc, it) } ?: doc.names[f.id] ?: f.label)

    if (at >= 0) sheet.item("Take off the front") { QuietStore.edit(a) { d -> d.copy(favs = d.favs.filter { it.id != f.id }) } }
    else if (doc.favs.size < QuietDoc.MAX_FAVS) sheet.item("Put on the front") { QuietStore.edit(a) { it.copy(favs = it.favs + f) } }
    if (at > 0) sheet.item("Move up") { move(a, at, -1) }
    if (at >= 0 && at < doc.favs.lastIndex) sheet.item("Move down") { move(a, at, 1) }

    if (folder != null) {
      sheet.item("Shut them all") { block(a, kit, folder.name, folder.apps.mapNotNull(QuietApps::pkg).distinct()) }
      sheet.item("Rename") { QuietSheet.ask(kit, "Folder name", folder.name, "Name") { n -> if (n.isNotEmpty()) QuietStore.edit(a) { d -> d.copy(folders = d.folders.map { if (it.id == folder.id) it.copy(name = n) else it }) } } }
      sheet.item("Delete the folder") { QuietStore.edit(a) { d -> d.copy(folders = d.folders - folder, favs = d.favs.filter { it.id != f.id }) } }
    } else if (app != null) {
      if (app.pkg !in QuietApps.never(a)) rules(a, kit, sheet, app.pkg, QuietApps.name(doc, app))
      sheet.item("Folder", doc.folders.firstOrNull { app.id in it.apps }?.name) { folder(a, kit, app) }
      sheet.item("Rename") {
        QuietSheet.ask(kit, "What you call it", QuietApps.name(doc, app), app.label) { n ->
          QuietStore.edit(a) { it.copy(names = if (n.isEmpty() || n == app.label) it.names - app.id else it.names + (app.id to n)) }
        }
      }
      if (app.id in doc.hidden) sheet.item("Show in the list") { QuietStore.edit(a) { it.copy(hidden = it.hidden - app.id) } }
      else sheet.item("Hide from the list") { QuietStore.edit(a) { it.copy(hidden = it.hidden + app.id) } }
      sheet.item("App info") { QuietApps.info(a, app) }
      sheet.item("Uninstall") { QuietApps.uninstall(a, app) }
    }
    sheet.show()
  }

  /** The three things that hold an app back, for its sheet here and its row in the settings. */
  fun rules(a: Activity, kit: QuietKit, sheet: QuietSheet, pkg: String, name: String) {
    val now = System.currentTimeMillis()
    val r = QuietStore.doc(a).rule(pkg)
    val loosen = QuietStore.doc(a).waits.loosen
    sheet.item("Ask how long first", if (r.ask) "On" else "Off") {
      if (r.ask) QuietSheet.wait(kit, loosen, "Stop asking about $name?", "Stop asking") { set(a, pkg) { it.copy(ask = false) } }
      else { set(a, pkg) { it.copy(ask = true) }; access(a, kit) }
    }
    sheet.item("Limit a day", if (r.limitMin > 0) QuietWords.minutes(r.limitMin) else "None") {
      val s = QuietSheet(kit).title("$name, each day").note("When the time is used up it shuts until midnight.")
      s.add(kit.choices(LIMITS.map(QuietWords::minutes) + "No limit", if (r.limitMin == 0) LIMITS.size else LIMITS.indexOf(r.limitMin).takeIf { it >= 0 }) { i ->
        s.close()
        val want = LIMITS.getOrElse(i) { 0 }
        val looser = r.limitMin > 0 && (want == 0 || want > r.limitMin)
        val put = { set(a, pkg) { it.copy(limitMin = want) }; if (want > 0) access(a, kit) }
        if (looser) QuietSheet.wait(kit, loosen, "More time for $name?", "Change it", put) else put()
      }, 12).show()
    }
    if (QuietRules.canUndo(r, now)) sheet.item("Undo the block") { set(a, pkg, QuietRules::undo) }
    else sheet.item(if (r.blockedUntil > now) "Shut for longer" else "Shut it", if (r.blockedUntil > now) "until ${until(a, r.blockedUntil, now)}" else null) { block(a, kit, name, listOf(pkg)) }
  }

  /** How long, then the one warning there is. */
  fun block(a: Activity, kit: QuietKit, name: String, pkgs: List<String>, then: () -> Unit = {}) {
    val can = pkgs.filter { it !in QuietApps.never(a) }
    if (can.isEmpty()) return
    val s = QuietSheet(kit).title("Shut $name for")
    s.add(kit.choices(QuietRules.BLOCK_HOURS.map(QuietWords::hours)) { i ->
      s.close()
      val h = QuietRules.BLOCK_HOURS[i]
      val pass = if (QuietStore.doc(a).waits.pass) "One emergency opening a day still works." else "There is no emergency opening."
      QuietSheet(kit).title("Shut $name for ${QuietWords.hours(h)}?").note("You can take it back in the first minute. After that it stays shut. $pass")
        .button("Shut it") {
          val now = System.currentTimeMillis()
          QuietStore.edit(a) { d -> can.fold(d) { x, p -> QuietRules.block(x, p, h, now) } }
          then()
          access(a, kit)
        }
        .link("Not now").show()
    }, 14).show()
  }

  private fun folder(a: Activity, kit: QuietKit, app: App) {
    val doc = QuietStore.doc(a)
    val s = QuietSheet(kit).title("Folder")
    fun put(id: String?) = QuietStore.edit(a) { d ->
      d.copy(folders = d.folders.map { f -> if (f.id == id) f.copy(apps = (f.apps + app.id).distinct()) else f.copy(apps = f.apps - app.id) })
    }
    doc.folders.forEach { f -> s.item(f.name, if (app.id in f.apps) "Here" else null) { put(f.id) } }
    s.item("New folder") {
      QuietSheet.ask(kit, "New folder", "", "Name") { n ->
        if (n.isNotEmpty()) {
          val id = java.util.UUID.randomUUID().toString().take(8)
          QuietStore.edit(a) { it.copy(folders = it.folders + Folder(id, n, emptyList())) }
          put(id)
        }
      }
    }
    if (doc.folders.any { app.id in it.apps }) s.item("No folder") { put(null) }
    s.show()
  }

  private fun move(a: Activity, at: Int, by: Int) = QuietStore.edit(a) { d ->
    d.copy(favs = d.favs.toMutableList().apply { if (at in indices && at + by in indices) add(at + by, removeAt(at)) })
  }

  fun set(a: Activity, pkg: String, change: (Rule) -> Rule) = QuietStore.edit(a) { it.withRule(pkg, System.currentTimeMillis(), change) }

  /**
   * The one card before Android's own page for usage access, said in full before anything is asked: what is read, what for, and where
   * it stays. Shown when a rule is set that needs it, and not again that day after "Not now".
   */
  fun access(a: Activity, kit: QuietKit, always: Boolean = false) {
    if (QuietPhone.seesUse(a)) return
    val now = System.currentTimeMillis()
    if (!always && now - saidNo < 12 * 3_600_000L) return
    QuietSheet(kit).title("Let Quiet phone see which app is open")
      .note("Android calls this usage access. Quiet phone reads which app is in front and for how long, to ask before it opens, count your time and keep it shut.\n\n" +
        "It stays on this phone. X0 Bot never gets it, and it is never used for ads.\n\nWithout it, only apps you open from this home screen are held, and time is not counted.")
      .button("Continue") { QuietPhone.start(a, QuietPhone.usageSettings()) }
      .link("Not now") { saidNo = now }.show()
  }
  private var saidNo = 0L
}
