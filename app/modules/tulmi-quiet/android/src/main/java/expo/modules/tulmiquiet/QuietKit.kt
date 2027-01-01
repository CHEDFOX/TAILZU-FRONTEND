package expo.modules.tulmiquiet

import android.app.Activity
import android.app.Dialog
import android.content.Context
import android.content.res.ColorStateList
import android.content.res.Configuration
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Typeface
import android.graphics.drawable.ColorDrawable
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.os.SystemClock
import android.text.InputType
import android.text.TextUtils
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.Window
import android.view.WindowManager
import android.view.accessibility.AccessibilityNodeInfo
import android.view.inputmethod.EditorInfo
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.Switch
import android.widget.TextView
import androidx.core.content.res.ResourcesCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import kotlin.math.roundToInt

internal data class QuietInk(val ground: Int, val ink: Int, val meta: Int, val line: Int, val surface: Int, val dark: Boolean) {
  companion object {
    private fun c(hex: String) = Color.parseColor(hex)
    val DARK = QuietInk(c("#000000"), c("#ffffff"), c("#9a9a9a"), c("#2a2a2a"), c("#141414"), true)
    val LIGHT = QuietInk(c("#ffffff"), c("#0a0a0a"), c("#5c5c5c"), c("#e6e6e6"), c("#f5f5f5"), false)
  }
}

/**
 * THE LOOK OF THE QUIET SCREENS: words, one line weight, two colours (the app's own white and ink). Everything is made here, so the
 * person's theme, letters and size reach every screen at once. Sizes are in sp, so the phone's own text size adds to them, and
 * nothing that can be pressed is smaller than 48dp.
 */
internal class QuietKit(val ctx: Context, look: Look) {
  val ink: QuietInk = when (look.theme) {
    "dark" -> QuietInk.DARK
    "light" -> QuietInk.LIGHT
    else -> if (ctx.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK == Configuration.UI_MODE_NIGHT_NO) QuietInk.LIGHT else QuietInk.DARK
  }
  private val grow = listOf(0.88f, 1f, 1.14f, 1.3f)[look.size]
  val face: Typeface = face(ctx, look.font)
  private val d = ctx.resources.displayMetrics.density

  fun dp(v: Number): Int = (v.toFloat() * d).roundToInt()

  /** `big` text grows with the person's size; the rest follows the phone's own text size only. */
  fun text(s: CharSequence, sp: Float, color: Int = ink.ink, big: Boolean = false): TextView = TextView(ctx).apply { dress(this, sp, color, big); text = s }

  fun dress(t: TextView, sp: Float, color: Int = ink.ink, big: Boolean = false) {
    t.textSize = if (big) sp * grow else sp
    t.setTextColor(color)
    t.typeface = face
    t.includeFontPadding = false
    t.setLineSpacing(0f, 1.18f)
  }

  fun column(vararg views: View, gap: Int = 0): LinearLayout = LinearLayout(ctx).apply {
    orientation = LinearLayout.VERTICAL
    views.forEachIndexed { i, v -> addView(v, lp().apply { if (i > 0) topMargin = dp(gap) }) }
  }

  fun lp(w: Int = ViewGroup.LayoutParams.MATCH_PARENT, h: Int = ViewGroup.LayoutParams.WRAP_CONTENT, weight: Float = 0f) = LinearLayout.LayoutParams(w, h, weight)

  fun gap(h: Int): View = View(ctx).apply { layoutParams = lp(h = dp(h)) }
  fun rule(): View = View(ctx).apply { setBackgroundColor(ink.line); layoutParams = lp(h = maxOf(1, dp(0.5f))) }

  fun title(s: String): TextView = text(s, 28f).apply { ViewCompat.setAccessibilityHeading(this, true) }
  fun note(s: String): TextView = text(s, 15f, ink.meta)
  fun label(s: String): TextView = text(s, 13f, ink.meta).apply { setPadding(0, dp(26), 0, dp(6)); ViewCompat.setAccessibilityHeading(this, true) }

  fun press(v: View, role: Class<*> = Button::class.java, tap: () -> Unit) {
    v.setOnClickListener { tap() }
    val own = v.background
    // The touch is drawn inside the shape: a pill for a button, the whole line for a row.
    val mask = if (own is GradientDrawable) GradientDrawable().apply { cornerRadius = own.cornerRadius; setColor(Color.WHITE) } else ColorDrawable(Color.WHITE)
    v.background = RippleDrawable(ColorStateList.valueOf(ink.line), own, mask)
    v.accessibilityDelegate = object : View.AccessibilityDelegate() {
      override fun onInitializeAccessibilityNodeInfo(host: View, info: AccessibilityNodeInfo) {
        super.onInitializeAccessibilityNodeInfo(host, info)
        info.className = role.name
      }
    }
  }

  /** A line of words that does something, with a smaller word at its end. */
  fun row(label: String, value: String? = null, sub: String? = null, tap: (() -> Unit)? = null): LinearLayout = LinearLayout(ctx).apply {
    orientation = LinearLayout.HORIZONTAL
    gravity = Gravity.CENTER_VERTICAL
    minimumHeight = dp(54)
    setPadding(0, dp(10), 0, dp(10))
    val words = LinearLayout(ctx).apply {
      orientation = LinearLayout.VERTICAL
      addView(text(label, 18f))
      if (sub != null) addView(text(sub, 13f, ink.meta).apply { setPadding(0, dp(4), 0, 0) })
    }
    addView(words, lp(0, weight = 1f))
    if (value != null) addView(text(value, 15f, ink.meta).apply { setPadding(dp(14), 0, 0, 0); maxLines = 1; ellipsize = TextUtils.TruncateAt.END; maxWidth = dp(190) }, lp(ViewGroup.LayoutParams.WRAP_CONTENT))
    if (tap != null) press(this, tap = tap)
  }

  /** On or off, said in a word as well as shown. */
  fun toggle(label: String, on: Boolean, sub: String? = null, tap: (Boolean) -> Unit): LinearLayout = row(label, if (on) "On" else "Off", sub).apply {
    press(this, Switch::class.java) { tap(!on) }
    contentDescription = listOfNotNull(label, if (on) "on" else "off", sub).joinToString(", ")
  }

  fun button(label: String, primary: Boolean = true, tap: () -> Unit): TextView = text(label, 17f, if (primary) ink.ground else ink.ink).apply {
    gravity = Gravity.CENTER
    minimumHeight = dp(54)
    setPadding(dp(22), dp(14), dp(22), dp(14))
    background = GradientDrawable().apply {
      cornerRadius = dp(27).toFloat()
      if (primary) setColor(ink.ink) else setStroke(dp(1), ink.meta)
    }
    press(this, tap = tap)
  }

  /** Words only, for the choice that should not pull. */
  fun link(label: String, tap: () -> Unit): TextView = text(label, 15f, ink.meta).apply {
    gravity = Gravity.CENTER
    minimumHeight = dp(48)
    setPadding(dp(12), dp(12), dp(12), dp(12))
    press(this, tap = tap)
  }

  /** Small choices side by side, as many to a line as fit. */
  fun choices(labels: List<String>, chosen: Int? = null, perLine: Int = 3, tap: (Int) -> Unit): LinearLayout = LinearLayout(ctx).apply {
    orientation = LinearLayout.VERTICAL
    labels.withIndex().chunked(perLine).forEachIndexed { r, line ->
      val row = LinearLayout(ctx)
      line.forEachIndexed { i, (at, s) ->
        row.addView(text(s, 16f, if (at == chosen) ink.ground else ink.ink).apply {
          gravity = Gravity.CENTER
          minimumHeight = dp(48)
          setPadding(dp(6), dp(12), dp(6), dp(12))
          background = GradientDrawable().apply { cornerRadius = dp(14).toFloat(); if (at == chosen) setColor(ink.ink) else setStroke(dp(1), ink.line) }
          if (at == chosen) isSelected = true
          press(this) { tap(at) }
        }, lp(0, weight = 1f).apply { if (i > 0) marginStart = dp(8) })
      }
      repeat(perLine - line.size) { row.addView(View(ctx), lp(0, 1, 1f).apply { marginStart = dp(8) }) }
      addView(row, lp().apply { if (r > 0) topMargin = dp(8) })
    }
  }

  /** A whole screen that scrolls, kept clear of the phone's own bars and the keyboard. */
  fun screen(body: LinearLayout): ScrollView = ScrollView(ctx).apply {
    setBackgroundColor(ink.ground)
    isFillViewport = true
    clipToPadding = false
    body.setPadding(dp(26), dp(22), dp(26), dp(32))
    addView(body)
    clear(this)
  }

  fun clear(v: View, sides: Boolean = true) {
    ViewCompat.setOnApplyWindowInsetsListener(v) { w, i ->
      val b = i.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout() or WindowInsetsCompat.Type.ime())
      w.setPadding(if (sides) b.left else 0, b.top, if (sides) b.right else 0, b.bottom)
      i
    }
  }

  /** The window in the person's colours: behind the bars, and the bars' own marks. */
  fun dress(a: Activity) {
    a.window.setBackgroundDrawable(ColorDrawable(ink.ground))
    WindowCompat.setDecorFitsSystemWindows(a.window, false)
    WindowCompat.getInsetsController(a.window, a.window.decorView).apply { isAppearanceLightStatusBars = !ink.dark; isAppearanceLightNavigationBars = !ink.dark }
  }

  companion object {
    private fun face(c: Context, font: String): Typeface {
      val file = when (font) { "geist" -> "geist_medium"; "bricolage" -> "bricolage_grotesque_semibold"; "doto" -> "doto_regular"; else -> null }
      if (file != null) try {
        // The app's own letters, already in the build for its widgets (tulmi-bridge res/font).
        @Suppress("DiscouragedApi")
        val id = c.resources.getIdentifier(file, "font", c.packageName)
        if (id != 0) ResourcesCompat.getFont(c, id)?.let { return it }
      } catch (_: Exception) { }
      return when (font) { "serif" -> Typeface.SERIF; "mono" -> Typeface.MONOSPACE; else -> Typeface.DEFAULT }
    }
  }
}

/** One thin line that is as full as it is told: the battery, or a wait. A wait goes by the clock, whatever the phone's animation setting. */
internal class QuietLine(private val kit: QuietKit) : View(kit.ctx) {
  private val p = Paint(Paint.ANTI_ALIAS_FLAG)
  private var full = 0f
  private var from = 0L
  private var ms = 0L
  private var done: (() -> Unit)? = null

  fun set(part: Float) { ms = 0; full = part.coerceIn(0f, 1f); invalidate() }

  fun run(seconds: Int, then: () -> Unit) {
    from = SystemClock.elapsedRealtime(); ms = seconds * 1000L; done = then
    if (ms <= 0) { set(1f); then(); return }
    invalidate()
  }

  fun stop() { done = null; ms = 0 }

  override fun onMeasure(w: Int, h: Int) = setMeasuredDimension(getDefaultSize(suggestedMinimumWidth, w), kit.dp(3))

  override fun onDraw(c: Canvas) {
    if (ms > 0) {
      full = ((SystemClock.elapsedRealtime() - from) / ms.toFloat()).coerceIn(0f, 1f)
      if (full >= 1f) { val d = done; ms = 0; done = null; post { d?.invoke() } } else postInvalidateOnAnimation()
    }
    val r = height / 2f
    p.color = kit.ink.line
    c.drawRoundRect(0f, 0f, width.toFloat(), height.toFloat(), r, r, p)
    p.color = kit.ink.ink
    if (full > 0) c.drawRoundRect(0f, 0f, maxOf(height.toFloat(), width * full), height.toFloat(), r, r, p)
  }
}

/** A week of days as plain bars, the number over each. */
internal class QuietBars(private val kit: QuietKit, private val days: List<Pair<String, Long>>) : View(kit.ctx) {
  private val bar = Paint(Paint.ANTI_ALIAS_FLAG)
  private val word = Paint(Paint.ANTI_ALIAS_FLAG).apply { textAlign = Paint.Align.CENTER; typeface = kit.face; textSize = 11 * resources.displayMetrics.scaledDensity }

  init { contentDescription = days.joinToString(". ") { "${it.first} ${QuietWords.span(it.second)}" } }

  override fun onMeasure(w: Int, h: Int) = setMeasuredDimension(getDefaultSize(suggestedMinimumWidth, w), kit.dp(150))

  override fun onDraw(c: Canvas) {
    if (days.isEmpty()) return
    val most = days.maxOf { it.second }.coerceAtLeast(1)
    val slot = width / days.size.toFloat()
    val line = word.textSize * 1.6f
    val room = height - line * 2
    days.forEachIndexed { i, (name, ms) ->
      val x = slot * (i + 0.5f)
      val h = maxOf(kit.dp(2).toFloat(), room * ms / most)
      val top = height - line - h
      bar.color = if (i == days.lastIndex) kit.ink.ink else kit.ink.meta
      val w = minOf(slot * 0.3f, kit.dp(14).toFloat())
      c.drawRoundRect(x - w, top, x + w, height - line, kit.dp(3).toFloat(), kit.dp(3).toFloat(), bar)
      word.color = kit.ink.meta
      c.drawText(name, x, height - word.textSize * 0.25f, word)
      word.color = if (i == days.lastIndex) kit.ink.ink else kit.ink.meta
      c.drawText(short(ms), x, top - word.textSize * 0.5f, word)
    }
  }

  private fun short(ms: Long): String { val m = ms / 60_000; return if (m < 60) "${m}m" else "${m / 60}h${if (m % 60 >= 1) " ${m % 60}" else ""}" }
}

/** Choices that come up from the bottom of the screen. */
internal class QuietSheet(val kit: QuietKit) {
  private val dialog = Dialog(kit.ctx)
  private val body = LinearLayout(kit.ctx).apply { orientation = LinearLayout.VERTICAL; setPadding(kit.dp(26), kit.dp(24), kit.dp(26), kit.dp(18)) }

  fun title(s: String) = apply { body.addView(kit.text(s, 22f).apply { ViewCompat.setAccessibilityHeading(this, true) }, kit.lp()) }
  fun note(s: String) = apply { body.addView(kit.note(s), kit.lp().apply { topMargin = kit.dp(8); bottomMargin = kit.dp(8) }) }
  fun add(v: View, top: Int = 0) = apply { body.addView(v, kit.lp().apply { topMargin = kit.dp(top) }) }
  fun item(label: String, value: String? = null, tap: () -> Unit) = add(kit.row(label, value) { close(); tap() })
  fun button(label: String, primary: Boolean = true, tap: () -> Unit) = add(kit.button(label, primary) { close(); tap() }, 12)
  /** The quiet way out of a sheet. */
  fun link(label: String, tap: () -> Unit = {}) = add(kit.link(label) { close(); tap() }, 4)
  fun close() { try { dialog.dismiss() } catch (_: Exception) { } }
  fun onClose(then: () -> Unit) = apply { dialog.setOnDismissListener { then() } }

  fun show(): QuietSheet = apply {
    dialog.requestWindowFeature(Window.FEATURE_NO_TITLE)
    val frame = ScrollView(kit.ctx).apply { addView(body) }
    val r = kit.dp(24).toFloat()
    val back = GradientDrawable().apply { setColor(kit.ink.surface); cornerRadii = floatArrayOf(r, r, r, r, 0f, 0f, 0f, 0f) }
    ViewCompat.setOnApplyWindowInsetsListener(frame) { v, i ->
      val b = i.getInsets(WindowInsetsCompat.Type.navigationBars() or WindowInsetsCompat.Type.ime())
      v.setPadding(0, 0, 0, b.bottom)
      i
    }
    dialog.setContentView(frame)
    dialog.window?.apply {
      WindowCompat.setDecorFitsSystemWindows(this, false)
      setBackgroundDrawable(back)
      setGravity(Gravity.BOTTOM)
      setLayout(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
      setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE)
      setDimAmount(0.5f)
      setWindowAnimations(android.R.style.Animation_InputMethod)
      decorView.setPadding(0, 0, 0, 0)
    }
    try { dialog.show() } catch (_: Exception) { /* The screen under it has just gone. */ }
  }

  companion object {
    /** A name typed by the person. */
    fun ask(kit: QuietKit, title: String, now: String, hint: String, done: (String) -> Unit) {
      val sheet = QuietSheet(kit).title(title)
      val box = EditText(kit.ctx).apply {
        kit.dress(this, 20f)
        setText(now); setSelection(text.length)
        this.hint = hint
        setHintTextColor(kit.ink.meta)
        inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_SENTENCES
        imeOptions = EditorInfo.IME_ACTION_DONE
        filters = arrayOf(android.text.InputFilter.LengthFilter(40))
        backgroundTintList = ColorStateList.valueOf(kit.ink.meta)
      }
      val save = { sheet.close(); done(box.text.toString().trim()) }
      box.setOnEditorActionListener { _, _, _ -> save(); true }
      sheet.add(box, 10).add(kit.button("Save") { save() }, 14).show()
      box.requestFocus()
    }

    /** A wait before something gets easier to open. With none chosen it happens at once. */
    fun wait(kit: QuietKit, seconds: Int, what: String, yes: String, then: () -> Unit) {
      if (seconds <= 0) { then(); return }
      val line = QuietLine(kit)
      val sheet = QuietSheet(kit).title(what).note("Wait ${QuietWords.plural(seconds, "second")}, then decide.")
      val go = kit.button(yes, false) { sheet.close(); then() }.apply { isEnabled = false; alpha = 0.35f }
      sheet.add(line, 14).add(kit.button("Keep it as it is") { sheet.close() }, 22).add(go, 10).onClose { line.stop() }.show()
      line.run(seconds) { go.isEnabled = true; go.alpha = 1f }
    }
  }
}
