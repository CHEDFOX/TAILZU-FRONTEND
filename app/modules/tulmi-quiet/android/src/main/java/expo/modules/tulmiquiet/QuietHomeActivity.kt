package expo.modules.tulmiquiet

import android.annotation.SuppressLint
import android.app.Activity
import android.app.AlarmManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.net.Uri
import android.os.BatteryManager
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.text.Editable
import android.text.InputType
import android.text.TextUtils
import android.text.TextWatcher
import android.view.GestureDetector
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.InputMethodManager
import android.widget.BaseAdapter
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ListView
import android.widget.TextClock
import android.widget.TextView
import java.util.TimeZone
import java.util.concurrent.Executors
import kotlin.math.abs

/**
 * THE HOME SCREEN: the time, the battery as a line under it, the few apps the person picked, by name, and nothing that asks to be
 * looked at. A swipe up or to the left is every app, a swipe down the phone's notifications, a long press the settings.
 *
 * Two pages of one activity, so going from one to the other is at once and Home always comes back to the front. It does no work while
 * it is not showing, except what QuietGuard does for the person's own rules.
 */
class QuietHomeActivity : Activity() {
  private lateinit var kit: QuietKit
  private lateinit var root: FrameLayout
  private lateinit var front: View
  private var list: QuietList? = null
  private var battery: QuietLine? = null
  private var today: TextView? = null
  /** What the two lines last said, for the page that is drawn next. */
  private var level = 0f
  private var spent: String? = null
  private var drawnWith: Any? = null
  private val io = Executors.newSingleThreadExecutor()
  private val main = Handler(Looper.getMainLooper())
  private val changed: () -> Unit = { draw() }
  private val apps: () -> Unit = { ready() }
  private lateinit var fling: GestureDetector

  private val power = object : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) {
      val now = i.getIntExtra(BatteryManager.EXTRA_LEVEL, -1)
      val of = i.getIntExtra(BatteryManager.EXTRA_SCALE, 100)
      if (now < 0 || of <= 0) return
      level = now / of.toFloat()
      lines()
    }
  }

  private fun lines() {
    battery?.set(level)
    battery?.contentDescription = "Battery ${(level * 100).toInt()} percent"
    today?.text = spent.orEmpty()
    today?.visibility = if (spent == null) View.GONE else View.VISIBLE
  }

  override fun onCreate(state: Bundle?) {
    super.onCreate(state)
    root = object : FrameLayout(this) {
      override fun dispatchTouchEvent(e: MotionEvent): Boolean {
        if (list == null) fling.onTouchEvent(e)
        return super.dispatchTouchEvent(e)
      }
    }
    setContentView(root)
    fling = GestureDetector(this, object : GestureDetector.SimpleOnGestureListener() {
      override fun onFling(a: MotionEvent?, b: MotionEvent, vx: Float, vy: Float): Boolean {
        val far = kit.dp(56)
        val dx = b.x - (a?.x ?: b.x)
        val dy = b.y - (a?.y ?: b.y)
        when {
          // A front too long for the phone is scrolled to its end first.
          abs(dy) > abs(dx) && dy < -far -> if (!front.canScrollVertically(1)) openList()
          abs(dy) > abs(dx) && dy > far -> if (!front.canScrollVertically(-1)) shade()
          dx < -far -> openList()
        }
        return false
      }
    })
    draw()
    QuietStore.watch(changed)
    QuietApps.start(this, apps)
  }

  /** The apps are known. The first time, a front is made from what the phone already uses. */
  private fun ready() {
    val doc = QuietStore.doc(this)
    if (!doc.started && QuietApps.all.isNotEmpty() && QuietPhone.on(this)) {
      val (front, left, right) = QuietApps.first(this)
      QuietStore.edit(this) { it.copy(started = true, favs = front, left = left, right = right) }
    } else draw()
  }

  override fun onResume() {
    super.onResume()
    QuietOpen.back(this)
    QuietGuard.stop(this)
    if (!QuietStore.doc(this).started) ready()
    registerReceiver(power, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
    said?.let { name -> said = null; QuietSheet(kit).title("Time's up for $name.").button("OK") { }.show() }
    draw()
    count()
  }

  override fun onPause() {
    super.onPause()
    try { unregisterReceiver(power) } catch (_: Exception) { }
    QuietGuard.start(this)
  }

  override fun onDestroy() {
    QuietStore.unwatch(changed)
    QuietApps.stop(apps)
    io.shutdown()
    super.onDestroy()
  }

  /** Home was pressed while home: the front page. */
  override fun onNewIntent(i: Intent?) { super.onNewIntent(i); closeList() }

  @Deprecated("Android's own back, for a home screen: never leaves it")
  @Suppress("OVERRIDE_DEPRECATION", "MissingSuperCall")
  override fun onBackPressed() = closeList()

  override fun onConfigurationChanged(c: android.content.res.Configuration) { super.onConfigurationChanged(c); drawnWith = null; draw() }

  // ------------------------------------------------------------------ the front page

  private fun draw() {
    if (isDestroyed) return
    val doc = QuietStore.doc(this)
    val held = QuietStore.held(this).size
    val names = doc.favs.map { nameOf(doc, it) }
    val now = listOf(doc.favs, doc.left, doc.right, doc.look, doc.folders, names, held, QuietApps.all.size, doc.hidden, doc.names, doc.rules, alarm())
    if (now == drawnWith) return
    drawnWith = now
    kit = QuietKit(this, doc.look)
    kit.dress(this)
    val open = list != null
    val typed = list?.typed().orEmpty()
    root.removeAllViews()
    root.setBackgroundColor(kit.ink.ground)
    front = frontPage(doc, held)
    root.addView(front, FrameLayout.LayoutParams(-1, -1))
    lines()
    if (open) { list = null; openList(typed, keyboard = false) }
  }

  private fun nameOf(doc: QuietDoc, f: Fav): String =
    if (f.id.startsWith(QuietApps.FOLDER)) doc.folders.firstOrNull { QuietApps.FOLDER + it.id == f.id }?.name ?: f.label
    else doc.names[f.id] ?: QuietApps.find(f.id)?.label ?: f.label

  private fun frontPage(doc: QuietDoc, held: Int): View {
    val page = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
    val body = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(kit.dp(30), kit.dp(34), kit.dp(30), kit.dp(10)) }

    body.addView(TextClock(this).apply {
      kit.dress(this, 66f, big = false)
      format12Hour = "h:mm"; format24Hour = "HH:mm"
      kit.press(this) { QuietApps.alarms(this@QuietHomeActivity) }
    }, kit.lp(ViewGroup.LayoutParams.WRAP_CONTENT))
    battery = if (doc.look.battery) QuietLine(kit).also { body.addView(it, kit.lp(kit.dp(132)).apply { topMargin = kit.dp(12); bottomMargin = kit.dp(12) }) } else null
    body.addView(LinearLayout(this).apply {
      addView(TextClock(this@QuietHomeActivity).apply { kit.dress(this, 15f, kit.ink.meta); format12Hour = "EEEE d MMMM"; format24Hour = "EEEE d MMMM" })
      alarm()?.let { addView(kit.text("  ·  alarm $it", 15f, kit.ink.meta)) }
    })

    body.addView(View(this), kit.lp(h = 0, weight = 1f).apply { topMargin = kit.dp(20) })
    if (doc.favs.isEmpty()) body.addView(kit.note(if (doc.started) "Swipe up for all your apps. Hold one to put it here." else ""))
    for (f in doc.favs) body.addView(word(nameOf(doc, f), 27f).apply {
      // Gone from the phone, or a folder with nothing in it: still said, and quiet.
      if (QuietApps.all.isNotEmpty() && missing(doc, f)) setTextColor(kit.ink.meta)
      kit.press(this) { tap(f, this) }
      setOnLongClickListener { QuietAppSheet.show(this@QuietHomeActivity, kit, f); true }
    }, kit.lp())
    body.addView(View(this), kit.lp(h = 0, weight = 1f))

    val lines = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
    if (held > 0) lines.addView(small("$held waiting") { startActivity(QuietSettingsActivity.intent(this, "inbox")) })
    today = if (doc.look.today) small("") { startActivity(QuietSettingsActivity.intent(this, "time")) }.also { lines.addView(it) } else null
    body.addView(lines)

    page.addView(body, kit.lp(h = 0, weight = 1f))
    page.addView(LinearLayout(this).apply {
      setPadding(kit.dp(18), 0, kit.dp(18), kit.dp(8))
      addView(corner(doc, doc.left, Gravity.START), kit.lp(0, weight = 1f))
      addView(small("Ask X0") { packageManager.getLaunchIntentForPackage(packageName)?.let { startActivity(it) } }.apply { gravity = Gravity.CENTER }, kit.lp(0, weight = 1f))
      addView(corner(doc, doc.right, Gravity.END), kit.lp(0, weight = 1f))
    })
    page.setOnLongClickListener { startActivity(QuietSettingsActivity.intent(this, "")); true }
    page.contentDescription = null
    // A small phone with ten apps in large letters scrolls instead of cutting any off.
    val scroll = object : android.widget.ScrollView(this) {
      override fun onInterceptTouchEvent(e: MotionEvent): Boolean = canScroll() && super.onInterceptTouchEvent(e)
      override fun onTouchEvent(e: MotionEvent): Boolean = canScroll() && super.onTouchEvent(e)
      private fun canScroll() = (getChildAt(0)?.height ?: 0) > height - paddingTop - paddingBottom
    }.apply { isFillViewport = true; isVerticalScrollBarEnabled = false; addView(page, FrameLayout.LayoutParams(-1, -1)) }
    kit.clear(scroll)
    return scroll
  }

  private fun word(s: String, sp: Float) = kit.text(s, sp, big = true).apply {
    minimumHeight = kit.dp(54); gravity = Gravity.CENTER_VERTICAL; maxLines = 1; ellipsize = TextUtils.TruncateAt.END
  }

  private fun small(s: String, tap: () -> Unit) = kit.text(s, 15f, kit.ink.meta).apply {
    minimumHeight = kit.dp(48); gravity = Gravity.CENTER_VERTICAL; maxLines = 1; ellipsize = TextUtils.TruncateAt.END
    kit.press(this, tap = tap)
  }

  private fun corner(doc: QuietDoc, f: Fav?, side: Int): View =
    if (f == null) View(this) else small(nameOf(doc, f)) { tap(f, null) }.apply { gravity = side or Gravity.CENTER_VERTICAL; setPadding(kit.dp(12), 0, kit.dp(12), 0) }

  private fun missing(doc: QuietDoc, f: Fav): Boolean = when {
    f.id.startsWith(QuietApps.SHORTCUT) -> false
    f.id.startsWith(QuietApps.FOLDER) -> doc.folders.none { QuietApps.FOLDER + it.id == f.id }
    else -> QuietApps.find(f.id) == null
  }

  internal fun tap(f: Fav, from: View?) {
    val doc = QuietStore.doc(this)
    if (f.id.startsWith(QuietApps.FOLDER)) {
      val folder = doc.folders.firstOrNull { QuietApps.FOLDER + it.id == f.id } ?: return
      val sheet = QuietSheet(kit).title(folder.name)
      val apps = QuietWords.sorted(folder.apps.mapNotNull(QuietApps::find)) { QuietApps.name(doc, it) }
      if (apps.isEmpty()) sheet.note("Empty. Hold an app in the list and choose Folder.")
      apps.forEach { a -> sheet.item(QuietApps.name(doc, a), QuietAppSheet.state(this, a.pkg)) { QuietOpen.open(this, a.id, null) } }
      sheet.show()
    } else QuietOpen.open(this, f.id, from)
  }

  private fun alarm(): String? = try {
    getSystemService(AlarmManager::class.java)?.nextAlarmClock?.triggerTime?.takeIf { it - System.currentTimeMillis() < 24 * 3_600_000L }?.let {
      QuietWords.until(it, System.currentTimeMillis(), TimeZone.getDefault(), android.text.format.DateFormat.is24HourFormat(this)).removePrefix("tomorrow ")
    }
  } catch (_: Exception) { null }

  /** Today's time, counted off the main thread each time home is shown. */
  private fun count() {
    if (!QuietStore.doc(this).look.today || !QuietPhone.seesUse(this)) { spent = null; lines(); return }
    if (io.isShutdown) return
    io.execute {
      val ms = QuietGuard.use(applicationContext).totalMs
      main.post { if (!isDestroyed) { spent = "${QuietWords.span(ms)} today"; lines() } }
    }
  }

  @SuppressLint("WrongConstant", "PrivateApi")
  private fun shade() {
    // What every home screen uses for this. Android has no public name for it, so a phone without it does nothing.
    try { Class.forName("android.app.StatusBarManager").getMethod("expandNotificationsPanel").invoke(getSystemService("statusbar")) } catch (_: Exception) { }
  }

  // ------------------------------------------------------------------ every app

  private fun openList(typed: String = "", keyboard: Boolean = QuietStore.doc(this).look.keyboard) {
    if (list != null) return
    val l = QuietList(this, kit, typed)
    list = l
    front.visibility = View.GONE
    root.addView(l.view, FrameLayout.LayoutParams(-1, -1))
    if (keyboard) l.type()
  }

  internal fun closeList() {
    val l = list ?: return
    list = null
    getSystemService(InputMethodManager::class.java)?.hideSoftInputFromWindow(root.windowToken, 0)
    root.removeView(l.view)
    front.visibility = View.VISIBLE
  }

  companion object {
    /** An app whose time ran out was left for the person: said once on the home screen. */
    @Volatile internal var said: String? = null
  }
}

/** EVERY APP, by name: what was typed, then folders, what came today, and A to Z. */
internal class QuietList(private val home: QuietHomeActivity, private val kit: QuietKit, typed: String) {
  private sealed class Line {
    data class One(val app: App, val letter: String?) : Line()
    data class Group(val folder: Folder) : Line()
    data class Do(val label: String, val run: () -> Unit) : Line()
    data class Head(val label: String) : Line()
  }

  private val box = EditText(home)
  private val rows = ListView(home)
  private val strip = QuietLetters(kit) { at -> lines.indexOfFirst { it is Line.One && it.letter == at }.takeIf { it >= 0 }?.let { rows.setSelection(it) } }
  private var lines: List<Line> = emptyList()
  val view: View

  private val adapter = object : BaseAdapter() {
    override fun getCount() = lines.size
    override fun getItem(i: Int): Any = lines[i]
    override fun getItemId(i: Int) = i.toLong()
    override fun isEnabled(i: Int) = false
    override fun areAllItemsEnabled() = false
    override fun getView(i: Int, old: View?, parent: ViewGroup): View {
      val v = old as? LinearLayout ?: LinearLayout(home).apply {
        gravity = Gravity.CENTER_VERTICAL
        minimumHeight = kit.dp(52)
        setPadding(kit.dp(24), 0, kit.dp(42), 0)
        addView(kit.text("", 13f, kit.ink.meta), kit.lp(kit.dp(34)))
        addView(kit.text("", 21f, big = true).apply { maxLines = 1; ellipsize = TextUtils.TruncateAt.END }, kit.lp(0, weight = 1f))
        addView(kit.text("", 14f, kit.ink.meta).apply { setPadding(kit.dp(12), 0, 0, 0) }, kit.lp(ViewGroup.LayoutParams.WRAP_CONTENT))
      }
      val (mark, name, end) = (0..2).map { v.getChildAt(it) as TextView }
      val l = lines[i]
      mark.text = (l as? Line.One)?.letter.orEmpty()
      mark.importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
      name.text = when (l) { is Line.One -> QuietApps.name(QuietStore.doc(home), l.app); is Line.Group -> l.folder.name; is Line.Do -> l.label; is Line.Head -> l.label }
      name.setTextColor(if (l is Line.Head || l is Line.Do) kit.ink.meta else kit.ink.ink)
      name.textSize = if (l is Line.Head) 13f else if (l is Line.Do) 17f else 21f * listOf(0.88f, 1f, 1.14f, 1.3f)[QuietStore.doc(home).look.size]
      end.text = when (l) {
        is Line.One -> QuietAppSheet.state(home, l.app.pkg) ?: if (l.app.work) "work" else ""
        is Line.Group -> "${l.folder.apps.count { QuietApps.find(it) != null }}"
        else -> ""
      }
      if (l is Line.Head) { v.setOnClickListener(null); v.isClickable = false; v.background = null } else kit.press(v) { run(l, v) }
      v.setOnLongClickListener {
        when (l) {
          is Line.One -> { QuietAppSheet.show(home, kit, Fav(l.app.id, l.app.label)); true }
          is Line.Group -> { QuietAppSheet.show(home, kit, Fav(QuietApps.FOLDER + l.folder.id, l.folder.name)); true }
          else -> false
        }
      }
      v.isLongClickable = l is Line.One || l is Line.Group
      return v
    }
  }

  init {
    kit.dress(box, 20f)
    box.hint = "Search"
    box.setHintTextColor(kit.ink.meta)
    box.background = null
    box.setSingleLine()
    box.minimumHeight = kit.dp(54)
    box.inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS
    box.imeOptions = EditorInfo.IME_ACTION_GO or EditorInfo.IME_FLAG_NO_EXTRACT_UI
    box.setText(typed)
    box.setSelection(typed.length)
    box.addTextChangedListener(object : TextWatcher {
      override fun beforeTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {}
      override fun onTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) = fill()
      override fun afterTextChanged(s: Editable?) {}
    })
    box.setOnEditorActionListener { _, _, _ -> lines.firstOrNull { it !is Line.Head }?.let { run(it, null) }; true }

    rows.divider = null
    rows.isVerticalScrollBarEnabled = false
    rows.setSelector(android.R.color.transparent)
    rows.adapter = adapter
    rows.setOnScrollListener(object : android.widget.AbsListView.OnScrollListener {
      override fun onScrollStateChanged(l: android.widget.AbsListView, s: Int) {
        if (s != 0) home.getSystemService(InputMethodManager::class.java)?.hideSoftInputFromWindow(box.windowToken, 0)
      }
      override fun onScroll(l: android.widget.AbsListView, a: Int, b: Int, c: Int) {}
    })

    val head = LinearLayout(home).apply { setPadding(kit.dp(58), kit.dp(10), kit.dp(30), kit.dp(4)); addView(box, kit.lp()) }
    val body = FrameLayout(home).apply {
      addView(rows, FrameLayout.LayoutParams(-1, -1))
      addView(strip, FrameLayout.LayoutParams(kit.dp(34), -1, Gravity.END))
    }
    view = LinearLayout(home).apply {
      orientation = LinearLayout.VERTICAL
      setBackgroundColor(kit.ink.ground)
      addView(head, kit.lp())
      addView(body, kit.lp(h = 0, weight = 1f))
      kit.clear(this)
    }
    fill()
  }

  fun typed(): String = box.text.toString()
  fun type() {
    box.requestFocus()
    box.postDelayed({ home.getSystemService(InputMethodManager::class.java)?.showSoftInput(box, 0) }, 60)
  }

  private fun fill() {
    val doc = QuietStore.doc(home)
    val q = typed().trim()
    val name = { a: App -> QuietApps.name(doc, a) }
    val shown = QuietApps.all.filter { it.id !in doc.hidden }
    lines = if (q.isNotEmpty()) {
      // A hidden app is found by its whole name, so hiding never loses one.
      val hidden = QuietApps.all.filter { it.id in doc.hidden && QuietWords.fold(name(it)) == QuietWords.fold(q) }
      QuietWords.search(shown, q, name).plus(hidden).map { Line.One(it, null) } + Line.Do("Search the web for “$q”") { web(q) }
    } else {
      val now = System.currentTimeMillis()
      val fresh = shown.filter { now - it.installedAt < 24 * 3_600_000L }.take(5)
      var last = ""
      val all = QuietWords.sorted(shown, name).map { a ->
        val l = QuietWords.letter(name(a))
        Line.One(a, if (l != last) l else null).also { last = l }
      }
      buildList {
        doc.folders.sortedBy { QuietWords.fold(it.name) }.forEach { add(Line.Group(it)) }
        if (fresh.isNotEmpty() && fresh.size < shown.size) { add(Line.Head("New today")); fresh.forEach { add(Line.One(it, null)) } }
        if (isNotEmpty()) add(Line.Head("All apps"))
        addAll(all)
        add(Line.Head(""))
        add(Line.Do("Quiet phone settings") { home.startActivity(QuietSettingsActivity.intent(home, "")) })
      }
    }
    strip.letters = if (q.isEmpty()) lines.mapNotNull { (it as? Line.One)?.letter } else emptyList()
    adapter.notifyDataSetChanged()
  }

  private fun run(l: Line, from: View?) {
    when (l) {
      is Line.One -> { QuietOpen.open(home, l.app.id, from); box.setText("") }
      is Line.Group -> home.tap(Fav(QuietApps.FOLDER + l.folder.id, l.folder.name), from)
      is Line.Do -> l.run()
      is Line.Head -> Unit
    }
  }

  private fun web(q: String) {
    QuietPhone.start(home, listOf(
      Intent(Intent.ACTION_WEB_SEARCH).putExtra(android.app.SearchManager.QUERY, q),
      Intent(Intent.ACTION_VIEW, Uri.parse("https://www.google.com/search?q=" + Uri.encode(q))),
    ))
  }
}

/** The letters down the side: a thumb on one goes to it. A screen reader has the list itself, so it is not told of these. */
@SuppressLint("ViewConstructor")
internal class QuietLetters(private val kit: QuietKit, private val go: (String) -> Unit) : View(kit.ctx) {
  var letters: List<String> = emptyList()
    set(v) { field = v; visibility = if (v.size < 6) GONE else VISIBLE; invalidate() }
  private val p = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG).apply {
    textAlign = android.graphics.Paint.Align.CENTER; typeface = kit.face; color = kit.ink.meta; textSize = 11 * resources.displayMetrics.scaledDensity
  }
  private var on = -1

  init { importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_NO }

  private fun slot() = minOf(height / letters.size.coerceAtLeast(1).toFloat(), kit.dp(20).toFloat())
  private fun top() = (height - slot() * letters.size) / 2

  override fun onDraw(c: android.graphics.Canvas) {
    letters.forEachIndexed { i, s ->
      p.color = if (i == on) kit.ink.ink else kit.ink.meta
      c.drawText(s, width / 2f, top() + slot() * (i + 0.5f) + p.textSize * 0.35f, p)
    }
  }

  @SuppressLint("ClickableViewAccessibility")
  override fun onTouchEvent(e: MotionEvent): Boolean {
    if (letters.isEmpty()) return false
    parent?.requestDisallowInterceptTouchEvent(true)
    val at = ((e.y - top()) / slot()).toInt().coerceIn(0, letters.lastIndex)
    val up = e.actionMasked == MotionEvent.ACTION_UP || e.actionMasked == MotionEvent.ACTION_CANCEL
    if (!up && at != on) { on = at; go(letters[at]) }
    if (up) on = -1
    invalidate()
    return true
  }
}
