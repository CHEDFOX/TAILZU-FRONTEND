package com.tulmi.app.keyboard

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.inputmethodservice.InputMethodService
import android.inputmethodservice.Keyboard
import android.inputmethodservice.KeyboardView
import android.media.MediaRecorder
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.text.InputType
import android.view.View
import android.view.ViewGroup
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.ExtractedTextRequest
import android.view.inputmethod.InputConnection
import android.view.inputmethod.InputMethodManager
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.PopupMenu
import android.widget.TextView
import androidx.core.content.ContextCompat
import java.io.File

/**
 * Tulmi keyboard (IME). A standard-ish QWERTY with two special keys:
 *   🎙️ mic    → record → POST /v1/transcribe-clean → insert cleaned text
 *   ✨ refine  → take the whole field → POST /v1/refine → replace with polished text
 *
 * Talks to the Tulmi backend (see Net.kt). Uses the deprecated Keyboard/
 * KeyboardView for a minimal, working keyboard surface in v1.
 */
class TulmiKeyboardService : InputMethodService(), KeyboardView.OnKeyboardActionListener, KBHost {

    private var keyboardView: KeyboardView? = null
    private var keyboard: Keyboard? = null
    private var statusView: TextView? = null
    private var rootView: View? = null
    private var tonePill: Button? = null

    /** Server-driven config (theme/labels/flags); null until fetched/cached. */
    private var kbConfig: Net.KbConfig? = null

    // -- SDUI wiring ---------------------------------------------------------
    // When the backend flips features.sdui=true AND ships a root tree, we hand
    // the whole keyboard surface to SDUIRenderer instead of inflating
    // res/layout/keyboard.xml. The hand-built path stays intact as a fallback
    // so old configs (and offline first-run before the cache lands) still work.
    private var sduiConfig: KBConfig? = null
    private var sduiRenderer: SDUIRenderer? = null
    private var sduiContainer: FrameLayout? = null
    private val kbState = KBState()
    private var sduiActive = false

    // The emoji preference persists in SharedPreferences under the same file
    // the config cache uses ("tulmi_kb"). The tone itself lives in TulmiTone —
    // the server's voices and tones, shared with the SDUI pill.
    private var emojiOn = true

    // One-shot command from the tone menu (Shorter / Longer / Bullet points).
    // Consumed by the next successful transcription: we append it to the field
    // as a trailing "…make it shorter" so the backend's command-mode detector
    // picks it up on refine. Reset once consumed.
    private var pendingCommand: String? = null

    private var caps = false
    private var recorder: MediaRecorder? = null
    private var audioFile: File? = null
    private var recording = false
    private var audioFx: TulmiAudioFx? = null

    // Voice-reactive UI wants the recorder's amplitude every ~33ms. We can't
    // read MediaRecorder.maxAmplitude directly on a background thread, so we
    // schedule a Handler tick on the main queue and push the smoothed level
    // into kbState.micLevel for whatever SDUI nodes bind to it.
    private var micLevelTimer: Runnable? = null
    private var smoothedLevel: Float = 0f

    // Live (streaming) dictation state. Used when the server enables
    // features.liveVoice; otherwise we fall back to the file-based path.
    private var stream: Stream? = null
    private var streaming = false

    /** Dictation with no internet, while the phone's own recognizer is listening (TulmiOffline). */
    private var offline: TulmiOffline? = null
    // True from stopStreaming() (the "Finishing…" flush window) until
    // endStreaming() tears down. Guards against a second mic tap double-finishing
    // the stream (extra stop frame + a watchdog that could close a fresh session).
    private var finishing = false
    private var pendingPartial = "" // interim text currently shown in the field
    private var dictatedSomething = false // a final landed this session → auto-refine on close

    private val main = Handler(Looper.getMainLooper())

    companion object {
        const val CODE_DELETE = -5
        const val CODE_SHIFT = -1
        const val CODE_ENTER = -4
        const val CODE_SPACE = 32
        const val CODE_MIC = -100
        const val CODE_REFINE = -101
        /** Hand-built keyboard: letters ↔ numbers, and numbers ↔ symbols. */
        const val CODE_PAGE = -2
        const val CODE_SYMBOLS = -3
        private const val PAGE_LETTERS = 0
        private const val PAGE_NUMBERS = 1
        private const val PAGE_SYMBOLS = 2
    }

    /** Fills the suggestion bar. Null when the device has no spell checker. */
    private var corrections: TulmiCorrections? = null

    /** kb.suggestions.enabled. Off means the bar stays empty rather than the
     *  node disappearing — the layout is the backend's to change, not ours. */
    private var suggestionsEnabled: Boolean = true

    /** kb.autocorrect.enabled. */
    private var autocorrectEnabled: Boolean = true

    /** The correction just applied, so an immediate backspace can take it back.
     *  Reverting is also the sharpest quality signal the product has: a user
     *  undoing a correction is them saying it was wrong, in the clearest terms
     *  available, and it is counted. */
    private var lastCorrection: Pair<String, String>? = null

    /** Exactly what the CURRENT dictation has put into the field, and what was
     *  already there before it started. Refine works on the first and is given
     *  the second as context — without these it rewrites the whole draft. */
    private var dictatedText = ""
    private var priorText = ""

    /** The focused field as the server's writing calls are told it: its kind
     *  (fieldKind) and its own hint or label (fieldLabel). Read from the
     *  EditorInfo in onStartInputView; null when unknown, and always null in
     *  a password box. See refreshFieldInfo. */
    private var fieldKind: String? = null
    private var fieldLabel: String? = null

    /**
     * The word the caret is in, as far as this keyboard typed it, or null when
     * that is not known.
     *
     * Asking the editor for it is a blocking call into the app being typed
     * in, and it came after every letter, right when that app is busiest
     * drawing the letter just sent; auto-cap made a second one. Two stalls a
     * letter on the thread that also takes the next touch was the Android lag.
     * So a letter now extends the word here, and the editor is asked only when
     * this is null: after a caret move, a paste, a delete, a field change, or
     * any text this keyboard did not type (see onUpdateSelection, which
     * accounts for every caret move and nulls this on any it did not cause).
     */
    private var caretWord: String? = null

    /** Characters committed at the caret whose onUpdateSelection has not
     *  arrived yet. A forward move within this many is ours. */
    private var unseenInserted = 0

    /** The last text committed by a key was one letter or digit: the next
     *  character is not a sentence start, and the editor need not be asked. */
    private var lastInsertWasLetter = false

    /**
     * Ask for suggestions on the word the caret is sitting in: the tracked
     * word when there is one, else the editor's, which is then tracked.
     */
    private fun suggestForCaretWord() {
        // The spell-check reply feeds TWO things: the bar's suggestions and
        // the candidate autocorrect applies at the next boundary. Gating the
        // request on the bar alone meant that hiding the bar silently turned
        // autocorrect off too. Ask whenever either consumer is on; what the
        // bar SHOWS is decided where the reply lands.
        if (!suggestionsEnabled && !autocorrectEnabled) return
        // A password is never read for suggestions: the bar would show it in
        // the clear and the system spell checker would be sent it.
        if (kbState.secured) { corrections?.clear(); return }
        val ic = currentInputConnection ?: return
        val word = caretWord ?: run {
            val before = ic.getTextBeforeCursor(48, 0)?.toString() ?: return
            before.takeLastWhile { !it.isWhitespace() }
        }
        caretWord = word
        suggestedLength = word.length
        corrections?.suggest(word)
    }

    /** How long the word the bar was last asked about is: under
     *  kb.suggestions.minChars it shows nothing (autocorrect still hears). */
    private var suggestedLength = 0

    /**
     * Turn a traced path into a word.
     *
     * The path gives the letters the finger crossed, which is a skeleton of the
     * word and not the word: it has every letter the user passed over, and none
     * of the ones they glided through without stopping. Android's spell checker
     * is asked to resolve that skeleton — the same dictionary that already
     * backs the suggestion bar, in the languages the device actually has, so a
     * swipe works in Hindi or Marathi for anyone who installed them. Words the
     * server lists (kb.swipe.extraWords) and the user's own vocabulary are
     * weighed too: no device dictionary knows the product's name or a
     * colleague's.
     *
     * A word is only taken if it starts and ends on (or beside) the keys the
     * finger started and ended on, and accounts for every key it turned on —
     * those are the ones the user was deliberate about; everything between
     * was travel. See TulmiSwipe. The runners-up (up to kb.swipe.maxAlternates)
     * stay in the bar, so a wrong guess is one tap from the right word.
     */
    override fun onSwipe(letters: String) = onSwipe(letters, "")

    /**
     * The same, with the letters the finger turned on. The ranking is iOS's
     * (TulmiSwipe): the core list, the server's words and the user's own, then
     * the device dictionary's guesses for the trace's letters and for its
     * turns — kb.swipe.dictGuesses of each — all weighed on one dial.
     */
    override fun onSwipe(letters: String, pivots: String) {
        if (letters.length < 2) return
        val corr = corrections
        val guesses = knobInt("kb.swipe.dictGuesses", 12).coerceIn(0, 256)
        val skeletons = if (pivots.length >= 2) listOf(letters, pivots) else listOf(letters)
        // A password's letters are never sent to the spell checker.
        if (corr == null || guesses == 0 || kbState.secured) commitSwipe(letters, pivots, emptyList())
        else corr.resolve(skeletons, guesses) { commitSwipe(letters, pivots, it) }
    }

    private fun commitSwipe(letters: String, pivots: String, guesses: List<String>) {
        val corr = corrections
        val ranked = TulmiSwipe.decode(
            letters, pivots,
            extra = knobStrings("kb.swipe.extraWords", listOf()),
            dictionary = (corr?.vocabulary ?: emptyList()) + guesses,
            near = TulmiAutocorrect::near,
        )
        var word = ranked.firstOrNull() ?: return
        // "i" and its contractions capitalise themselves; otherwise the shift
        // the trace began under decides, as for a typed letter.
        if (word == "i" || word.startsWith("i'")) word = "I" + word.drop(1)
        if (kbState.capsLock) word = word.uppercase()
        else if (kbState.shift) word = word.replaceFirstChar { it.uppercaseChar() }
        val ic = currentInputConnection ?: return
        // Replace whatever partial word the trace started on, then leave a
        // space — a swiped word is a finished word.
        val before = ic.getTextBeforeCursor(48, 0)?.toString() ?: ""
        val partial = before.takeLastWhile { !it.isWhitespace() }
        if (partial.isNotEmpty()) ic.deleteSurroundingText(partial.length, 0)
        ic.commitText("$word ", 1)
        if (kbState.shift && !kbState.capsLock) kbState.shift = false
        // Punctuation typed next goes before that space (kb.autoSpace.pullBackChars).
        pendingAutoSpace = true
        TulmiTelemetry.bump(TulmiTelemetry.SWIPE_COMMITTED)
        corr?.clear()
        val lead = word
        val alternates = ranked.drop(1).take(knobInt("kb.swipe.maxAlternates", 0).coerceAtLeast(0))
            .map { if (lead.first().isUpperCase()) it.replaceFirstChar { c -> c.uppercaseChar() } else it }
        if (alternates.isNotEmpty() && suggestionsEnabled && !kbState.secured) {
            // The committed word leads, its runners-up follow; tapping one
            // swaps it in for the word just swiped.
            lastSwipe = word
            kbState.suggestionKind = "candidates"
            kbState.suggestions = listOf(word) + alternates
        } else {
            kbState.suggestions = emptyList()
        }
        sduiRenderer?.stateChanged()
    }

    /** The word the last swipe committed, while its alternates are on offer. */
    private var lastSwipe: String? = null

    /** A suggestion or a swipe just typed "word ": the next punctuation key
     *  pulls that space back behind it. Taken once (see takeAutoSpace). */
    private var pendingAutoSpace = false

    override fun takeAutoSpace(): Boolean {
        val p = pendingAutoSpace
        pendingAutoSpace = false
        return p
    }

    /**
     * The next insert is a word boundary the host itself asked for (see
     * beforeWordBoundary), so it must not cancel the correction it just made —
     * a backspace straight after it still has to be able to take it back.
     */
    private var boundaryPending = false

    override fun onTextInserted(text: String) {
        // What the editor now holds before the caret is what it held plus
        // [text], so the word there follows from both: whatever comes after
        // the last space in [text], or the old word with [text] on the end.
        val cut = text.indexOfLast { it.isWhitespace() }
        caretWord = (if (cut >= 0) text.substring(cut + 1) else caretWord?.plus(text))?.takeLast(48)
        unseenInserted += text.length
        lastInsertWasLetter = text.length == 1 && text[0].isLetterOrDigit()
        pendingAutoSpace = false
        // A new word starts: swipe alternates no longer apply to anything.
        if (lastSwipe != null) { lastSwipe = null; kbState.suggestionKind = "" }
        if (boundaryPending) {
            boundaryPending = false
            // The word just ended; the bar has nothing left to offer.
            corrections?.clear()
            return
        }
        // Any inserted character invalidates a pending revert — the user moved
        // on, and backspace now means backspace again.
        lastCorrection = null
        suggestForCaretWord()
    }

    override fun onTextDeleted() {
        // How much went is not said (a letter, a selection, a word): ask.
        caretWord = null
        lastInsertWasLetter = false
        pendingAutoSpace = false
        if (lastSwipe != null) { lastSwipe = null; kbState.suggestionKind = "" }
        lastCorrection = null
        // The word just changed under the bar. Re-ask, or it keeps offering
        // corrections for a word that is no longer there.
        suggestForCaretWord()
    }

    /**
     * A word is ending. Expand it if it is one of the user's dictionary
     * triggers; otherwise, correct it if there is a correction worth making.
     * The boundary itself is committed by the caller right after this.
     */
    override fun beforeWordBoundary(boundary: String) {
        boundaryPending = true
        if (expandAtBoundary()) return
        autocorrectAtBoundary()
    }

    /** Backspace straight after an autocorrection takes it back
     *  (kb.autocorrect.backspaceRevert) instead of deleting a character. */
    override fun onBackspace(): Boolean {
        if (!knobBool("kb.autocorrect.backspaceRevert", true)) return false
        return revertCorrection()
    }

    // --- text expansion (the user's dictionary, written by the app) ---------

    /** trigger (lowercased) → replacement, from the "tulmi.dictionary" JSON the
     *  app writes through tulmi-bridge ([{ word, replacement }]). */
    private var expansions: Map<String, String> = emptyMap()
    private var expansionsRaw: String? = null

    /** Re-read the dictionary when the app has written a new one. Cheap when
     *  nothing changed: one in-memory preference read and a string compare. */
    private fun loadDictionary() {
        val raw = getSharedPreferences("tulmi", Context.MODE_PRIVATE).getString("tulmi.dictionary", null)
        if (raw == expansionsRaw) return
        expansionsRaw = raw
        expansions = try {
            val arr = org.json.JSONArray(raw ?: "[]")
            val map = HashMap<String, String>()
            for (i in 0 until arr.length()) {
                val e = arr.optJSONObject(i) ?: continue
                val w = e.optString("word", "").trim()
                val r = e.optString("replacement", "")
                if (w.isNotEmpty() && r.isNotEmpty()) map[w.lowercase()] = r
            }
            map
        } catch (_: Exception) { emptyMap() }
    }

    /** Swap a finished trigger word for its replacement. True when it did. */
    private fun expandAtBoundary(): Boolean {
        if (expansions.isEmpty() || kbState.secured) return false
        val ic = currentInputConnection ?: return false
        val before = ic.getTextBeforeCursor(64, 0)?.toString() ?: return false
        val typed = before.takeLastWhile { !it.isWhitespace() }
        if (typed.isEmpty()) return false
        val repl = expansions[typed.lowercase()] ?: return false
        if (repl == typed) return false
        ic.deleteSurroundingText(typed.length, 0)
        ic.commitText(repl, 1)
        return true
    }

    /**
     * Replace the word at the caret with its correction, if there is one worth
     * making. Called at a word boundary, before the boundary character lands.
     *
     * Uses the candidate cached from the last spell-check reply rather than
     * asking now: the checker is another process, and a round trip here would
     * put IPC on the keystroke path and land the correction after the space.
     */
    private fun autocorrectAtBoundary() {
        if (!autocorrectEnabled) return
        // Correcting a password is not a cosmetic mistake — it is a login that
        // fails for a reason the user cannot see.
        if (kbState.secured) return
        val ic = currentInputConnection ?: return
        val corr = corrections ?: return
        val before = ic.getTextBeforeCursor(48, 0)?.toString() ?: return
        val typed = before.takeLastWhile { !it.isWhitespace() }
        if (typed.isEmpty()) return
        // Only candidates computed for exactly this word.
        if (corr.topCandidateFor != typed.trim()) return
        val candidate = TulmiAutocorrect.pick(typed, corr.candidates) ?: return

        ic.deleteSurroundingText(typed.length, 0)
        ic.commitText(candidate, 1)
        lastCorrection = typed to candidate
        TulmiTelemetry.bump(TulmiTelemetry.AUTOCORRECT_APPLIED)
    }

    /**
     * Undo the correction just applied. Returns true when it handled the
     * backspace, so the caller does not also delete a character.
     */
    private fun revertCorrection(): Boolean {
        val (typed, applied) = lastCorrection ?: return false
        lastCorrection = null
        val ic = currentInputConnection ?: return false
        // The correction has to still be the tail — if the field moved, deleting
        // by its length would eat something else.
        val before = ic.getTextBeforeCursor(applied.length + 8, 0)?.toString() ?: return false
        val tail = before.trimEnd()
        if (!tail.endsWith(applied)) return false
        // Include any space typed after it, so the caret lands where the user
        // expects: at the end of the word they are taking back.
        val trailing = before.length - tail.length
        ic.deleteSurroundingText(applied.length + trailing, 0)
        ic.commitText(typed, 1)
        TulmiTelemetry.bump(TulmiTelemetry.AUTOCORRECT_REVERTED)
        suggestForCaretWord()
        return true
    }

    /** Accept a chip: swap the caret's word for the chosen one — or, for a
     *  swipe's alternate, the word the swipe just committed. */
    override fun applySuggestion(word: String) {
        val ic = currentInputConnection ?: return
        val swiped = lastSwipe
        val before = ic.getTextBeforeCursor(48, 0)?.toString() ?: ""
        if (swiped != null && before.endsWith("$swiped ")) {
            ic.deleteSurroundingText(swiped.length + 1, 0)
        } else {
            val typed = before.takeLastWhile { !it.isWhitespace() }
            if (typed.isNotEmpty()) ic.deleteSurroundingText(typed.length, 0)
        }
        ic.commitText("$word ", 1)
        lastSwipe = null
        kbState.suggestionKind = ""
        pendingAutoSpace = true
        TulmiTelemetry.bump(TulmiTelemetry.SUGGESTION_ACCEPTED)
        corrections?.clear()
        kbState.suggestions = emptyList()
        sduiRenderer?.stateChanged()
    }

    override fun onCreateInputView(): View {
        // FIRST, before anything is read or built: a trial still open from a
        // previous session is a keyboard that died with the config on screen.
        // That is the strike, and it has to be counted before the same config
        // is chosen again. [§3.7]
        KbGuard.openSession(this)
        // Pick up shared prefs + preload cached config synchronously so we can
        // decide SDUI vs fallback BEFORE inflating anything.
        Net.load(this)
        loadTonePrefs()
        loadDictionary()
        TulmiTelemetry.load(this)
        TulmiTelemetry.bump(TulmiTelemetry.COLD_STARTS)
        if (corrections == null) {
            corrections = TulmiCorrections(this) { words ->
                // The candidates are already set inside TulmiCorrections by
                // now; the bar is the only thing the flags hide — all of it, or
                // a word shorter than kb.suggestions.minChars.
                if (lastSwipe == null) kbState.suggestionKind = ""
                val long = suggestedLength >= knobInt("kb.suggestions.minChars", 2).coerceIn(0, 64)
                kbState.suggestions = if (suggestionsEnabled && long) words else emptyList()
                sduiRenderer?.stateChanged()
            }
        }
        refreshAppearance()

        // THE KEYBOARD ALWAYS OPENS AS ITSELF: the cached config, else the one
        // shipped in the app. A candidate that will not render gives way to the
        // next; the old hand-built layout only if none will, which with the
        // bundled config means never.
        for ((raw, cfg, fromCache) in startupConfigs()) {
            buildSduiInputView(raw, cfg, fromCache)?.let { return it }
        }
        return buildFallbackInputView()
    }

    /**
     * The config to open with: the last one fetched, else the server's own
     * config as shipped in the app (res/raw/tailzu_default_config.json,
     * exported by the backend), so the very first open draws the server's
     * keyboard.
     *
     * A config that does not PARSE is skipped for the next one — it used to
     * drop the whole keyboard to the legacy XML layout, a different keyboard
     * altogether, over one bad byte in a cache. Null only when a well-formed
     * config opts out of SDUI (the server's call) or nothing parses at all.
     */
    private fun startupConfigs(): Sequence<Triple<String, KBConfig, Boolean>> = sequence {
        val prefs = getSharedPreferences("tulmi_kb", Context.MODE_PRIVATE)
        prefs.getString("config_json", null)?.let { cached ->
            val cfg = parsedKeyboard(cached)
            // A cache that cannot draw the keyboard is no cache: it used to put
            // the old layout up until the next good fetch.
            if (cfg != null) yield(Triple(cached, cfg, true)) else prefs.edit().remove("config_json").apply()
        }
        // The third value says whether the guard may judge this config. The
        // bundled snapshot is never on trial and can never be dropped: it has
        // no faces, so it cannot be what is crashing, and dropping it lands on
        // the legacy XML keyboard — a different keyboard altogether. iOS does
        // the same: markConfigApplying takes only "cache" or "fetched".
        bundledConfig()?.let { b -> parsedKeyboard(b)?.let { yield(Triple(b, it, false)) } }
    }

    /** The config parsed, when it draws the keyboard (a tree, SDUI on). */
    private fun parsedKeyboard(raw: String): KBConfig? {
        if (!isUsableConfig(raw) || !SDUIRenderer.isSDUI(raw)) return null
        return try { SDUIRenderer.parseKBConfig(raw) } catch (_: Throwable) { null }
    }

    /** The cached config, then the bundled one — the bundle is only read from
     *  resources when the cache is missing or unusable. */
    private fun configCandidates(): Sequence<String> = sequence {
        getSharedPreferences("tulmi_kb", Context.MODE_PRIVATE).getString("config_json", null)?.let { yield(it) }
        bundledConfig()?.let { yield(it) }
    }

    /** Parses, and is a keyboard config at all (not an error page or `{}`).
     *  parseKBConfig reads everything with opt*, so well-formed JSON is the
     *  only thing it can fail on — one parse here is the whole check. */
    private fun isUsableConfig(raw: String): Boolean = try {
        val o = org.json.JSONObject(raw)
        o.has("root") || o.has("theme")
    } catch (_: Throwable) { false }

    /**
     * SDUI path: create a bare FrameLayout container and hand it to the renderer.
     * The renderer walks config.root and produces the entire view subtree. When
     * the background config refetch returns, `applyConfig` updates the renderer
     * via `updateConfig` so pushed changes take effect without a keyboard reopen.
     */
    /** The SDUI keyboard for this config, or null when it will not render
     *  (the caller then tries the next config). */
    private fun buildSduiInputView(rawJson: String, cfg: KBConfig, judged: Boolean = true): View? {
        // THE CRASH GUARD'S VERDICT, BEFORE ANYTHING IS BUILT. [§3.7]
        // DROP means this config has killed the keyboard four times (or twice
        // with no skin to blame): the caller tries the next candidate, which
        // ends at the bundled snapshot — today's keyboard, with no faces.
        val call = guardJudge(rawJson, judged)
        if (call.verdict == KbGuard.Verdict.DROP) {
            // Nothing is armed, marked or put on trial: this config is not
            // going on screen, so none of it is its to answer for.
            android.util.Log.w("SDUI", "config dropped by the crash guard, trying the next one")
            return null
        }
        val verdict = call.verdict
        armGuard(call)
        val container = FrameLayout(this)
        // A keyboard is left to right whatever the system language: on an
        // Arabic or Hebrew phone every row would otherwise lay out mirrored
        // (p o i u y t r e w q). The script a key TYPES is unaffected.
        container.layoutDirection = View.LAYOUT_DIRECTION_LTR
        sduiContainer = container
        rootView = container
        sduiActive = true
        // Knobs and the tone pick see this config before the first frame draws.
        KbKnobs.update(rawJson)
        appliedConfigJson = rawJson
        sduiConfig = cfg
        TulmiTone.sync(this, cfg.flags)
        try {
            val renderer = SDUIRenderer(this, cfg, container)
            sduiRenderer = renderer
            renderer.plainMode = verdict == KbGuard.Verdict.PLAIN
            cfg.root?.let { renderer.mount(it) }
        } catch (t: Throwable) {
            android.util.Log.w("SDUI", "render failed, trying the next config: ${t.message}")
            sduiActive = false
            sduiRenderer = null
            return null
        }
        // The config is on screen: open the trial and fetch the skin's files,
        // once, in one batch, off the main thread.
        openGuardTrial()

        // Kick off the background refresh — same policy as fallback.
        loadAndApplyConfig()
        setupTonePill() // no-op if pill isn't in the tree; harmless
        return container
    }

    // -----------------------------------------------------------------------
    // THE KEYBOARD CRASH GUARD. [native/SPEC.md §3.7, §4.1]
    //
    // iOS has had one; Android has had none, so a config that killed the
    // keyboard killed it again at every open, for ever. KbGuard keeps the
    // ledger; these three methods are where the keyboard's own lifecycle
    // touches it.
    //
    //   openSession   as the keyboard comes up: a trial still open belongs to
    //                 a session that never finished — that is the strike.
    //   openTrial     a config and its files are on screen.
    //   finishTrial   onFinishInputView: a CLEAN finish, not a 20-second
    //                 timer, which is the one change the spec asks for on
    //                 both platforms. The deaths skins will actually cause —
    //                 memory deaths once art and prints have built up — come
    //                 later than any timer would have caught.
    // -----------------------------------------------------------------------

    /** The sha and skin of whatever is on screen, for the trial and header. */
    private var guardSha = ""
    private var guardSkinId = ""
    private var guardSkinned = false

    /** Whether a trial is open for this show already, so restarting the same
     *  field does not write the marker again. */
    private var guardTrialOpen = false

    /** One config, judged and not yet acted on. [guardJudge] / [armGuard]. */
    private class GuardCall(
        val sha: String,
        val skin: KbSkin.Info?,
        val verdict: KbGuard.Verdict,
    )

    /**
     * What this config WOULD be allowed to draw. Reads the ledger and changes
     * nothing else — not the trial, not the armed skin, not the header, not
     * telemetry. [armGuard] does all of that, and only for a config that is
     * actually going on screen.
     *
     * THAT SPLIT IS THE WHOLE POINT. This used to arm the skin, mark the bad
     * skin and tag the telemetry window before it returned, and only then did
     * the caller see DROP and keep the config already drawing. So a dropped
     * config left KbSkin pointing at ITS manifest and budget while another
     * tree was on screen, the trial was opened against ITS sha, and the next
     * clean finish wiped ITS strikes — which let a config that crashes every
     * time cycle "crash twice, one clean session, crash twice" for ever
     * instead of staying down. [H12-Q6.7]
     *
     * [judged] is false for the bundled snapshot, which is never on trial and
     * can never be dropped.
     */
    private fun guardJudge(rawJson: String, judged: Boolean = true): GuardCall {
        val sha = KbGuard.shaOf(rawJson)
        val skin = KbSkin.parse(rawJson)
        val verdict = if (judged) KbGuard.verdict(this, sha, skin != null) else KbGuard.Verdict.FULL
        return GuardCall(if (judged) sha else "", skin, verdict)
    }

    /**
     * This config IS going on screen: record it. Never called for a DROP.
     *
     * The skin is ARMED here. The budget the build is about to enforce and the
     * manifest a face's art is checked against both live on KbSkin, and the
     * build happens next: armed afterwards (which is where prefetch used to do
     * it) the first build of a new config would police the previous skin's
     * numbers.
     *
     * Also arms X-Tulmi-Keyboard-Bad when faces are refused, so the next
     * config request already carries it — and lifts it first when the skin of
     * that name has been republished with different bytes.
     */
    private fun armGuard(call: GuardCall) {
        val skin = call.skin
        guardSha = call.sha
        guardSkinId = skin?.id.orEmpty()
        guardSkinned = skin != null
        KbSkin.arm(skin)
        if (skin != null) KbGuard.noteSkinVersion(this, skin.id, skin.sha)
        if (call.verdict == KbGuard.Verdict.PLAIN) {
            TulmiTelemetry.bump(TulmiTelemetry.SKIN_PLAIN_SESSIONS)
            if (guardSkinId.isNotEmpty()) {
                KbGuard.markBadSkin(this, guardSkinId, skin?.sha.orEmpty())
            }
        }
        // The header follows the ledger either way: a mark lifted by
        // noteSkinVersion has to stop being sent too.
        Net.setBadSkin(KbGuard.badSkin(this))
        // A window of telemetry is tagged with the skin that drew ALL of it,
        // and plain mode is not that skin drawing.
        TulmiTelemetry.noteSkin(this, if (call.verdict == KbGuard.Verdict.PLAIN) null else guardSkinId)
    }

    /** The config is up. Mark the trial, then fetch the skin's files once. */
    private fun openGuardTrial() {
        KbGuard.beginTrial(this, guardSha)
        guardTrialOpen = guardSha.isNotEmpty()
        // ONE BATCH, right after the config, never on a key press. The
        // renderer reads only the cache, so no request this keyboard makes can
        // be lined up against a keystroke. The skin is the one armGuard
        // already parsed and armed — this used to parse the config a second
        // time to get back to the same object.
        KbSkin.prefetch(this, KbSkin.current)
    }

    /**
     * A clean finish. The trial closes, and a skin that drew a whole session
     * without dying stops being suspect — otherwise one bad night would mark
     * it for the life of the install.
     */
    override fun onFinishInputView(finishingInput: Boolean) {
        super.onFinishInputView(finishingInput)
        try {
            guardTrialOpen = false
            // A clean finish also walks the strikes toward DROPPING back down:
            // they have to come in a row, as they do on iOS.
            KbGuard.finishTrial(this, guardSha, guardSkinned)
            if (guardSkinId.isNotEmpty() && sduiRenderer?.plainMode != true) {
                KbGuard.clearBadSkin(this, guardSkinId)
                Net.setBadSkin("")
            }
        } catch (_: Throwable) { /* a guard that throws is worse than none */ }
    }

    /** Legacy hand-built keyboard — inflates keyboard.xml + Keyboard(qwerty). */
    private fun buildFallbackInputView(): View {
        val root = layoutInflater.inflate(
            resources.getIdentifier("keyboard", "layout", packageName),
            null,
        ) as LinearLayout
        val kv: KeyboardView = root.findViewById(resources.getIdentifier("keyboard_view", "id", packageName))
        keyboardView = kv
        statusView = root.findViewById(resources.getIdentifier("status", "id", packageName))
        val kb = Keyboard(this, resources.getIdentifier("qwerty", "xml", packageName))
        keyboard = kb
        legacyPage = PAGE_LETTERS
        labelLegacyKeys(kb)
        kv.keyboard = kb
        kv.setOnKeyboardActionListener(this)
        rootView = root
        sduiActive = false

        // Tone pill (top-bar). Mirrors the iOS tonePill: shows the current tone,
        // opens a PopupMenu with tones + emoji toggle + one-shot commands.
        val pillId = resources.getIdentifier("tone_pill", "id", packageName)
        if (pillId != 0) {
            tonePill = root.findViewById(pillId)
        }
        setupTonePill()

        loadAndApplyConfig()
        return root
    }

    // --- pages (legacy XML keyboard) -----------------------------------------
    //
    // Letters, numbers and symbols, as on the iOS hand-built keyboard. The page
    // keys and the space bar say what the server's labels say (legacy_*), so
    // they can be translated or renamed without a build.

    private var legacyPage = PAGE_LETTERS

    private fun showLegacyPage(page: Int) {
        val kv = keyboardView ?: return
        val name = when (page) {
            PAGE_NUMBERS -> "legacy_numbers"
            PAGE_SYMBOLS -> "legacy_symbols"
            else -> "qwerty"
        }
        val id = resources.getIdentifier(name, "xml", packageName)
        if (id == 0) return
        val kb = try { Keyboard(this, id) } catch (_: Throwable) { return }
        legacyPage = page
        kb.isShifted = caps && page == PAGE_LETTERS
        labelLegacyKeys(kb)
        keyboard = kb
        kv.keyboard = kb
    }

    /** The server's words on the page keys and the space bar; every other key
     *  without a label shows the character it types. */
    private fun labelLegacyKeys(kb: Keyboard) {
        for (k in kb.keys) {
            val code = k.codes?.firstOrNull() ?: continue
            when {
                code == CODE_PAGE -> k.label =
                    if (legacyPage == PAGE_LETTERS) label("legacy_numbers", "123") else label("legacy_letters", "ABC")
                code == CODE_SYMBOLS -> k.label =
                    if (legacyPage == PAGE_SYMBOLS) label("legacy_numbers", "123") else label("legacy_symbols", "#+=")
                code == CODE_SPACE -> k.label = label("legacy_space", "X0 Bot")
                code > 32 && k.label == null && k.icon == null -> k.label = String(Character.toChars(code))
            }
        }
    }

    // --- tone pill / command palette (legacy XML keyboard) ------------------

    private fun loadTonePrefs() {
        val prefs = getSharedPreferences("tulmi_kb", Context.MODE_PRIVATE)
        emojiOn = prefs.getBoolean("emoji", true)
    }

    private fun persistEmojiPref() {
        getSharedPreferences("tulmi_kb", Context.MODE_PRIVATE).edit()
            .putBoolean("emoji", emojiOn)
            .apply()
    }

    /** The flags of the last config applied, whichever keyboard is showing. */
    private fun flags(): Map<String, Any?> = sduiConfig?.flags ?: emptyMap()

    /**
     * The hand-built pill's own tones, for when the server sends no voices or
     * tones: kb.legacy.tones, starting on kb.legacy.defaultTone — what the iOS
     * hand-built keyboard's pill offers. As there, a pick here only changes
     * what the pill says; refine goes by the server's saved tone.
     */
    private var legacyTone: String? = null

    private fun legacyTones(): List<String> =
        knobStrings("kb.legacy.tones", listOf("Formal", "Casual", "Very Casual", "Excited"))

    /** What the hand-built pill says: the server's voice or tone, else the
     *  legacy tone, else the tone_pill label. */
    private fun legacyPillText(): String = TulmiTone.label(this, flags()).ifEmpty {
        (legacyTone ?: knobString("kb.legacy.defaultTone", "Formal")).ifEmpty { label("tone_pill", "Tone") }
    }

    private fun setupTonePill() {
        val pill = tonePill ?: return
        pill.text = legacyPillText()
        // Rounded background built at runtime so we don't need a new drawable
        // resource file. Corner radius = half the pill height for a full pill.
        val bg = GradientDrawable().apply {
            shape = GradientDrawable.RECTANGLE
            cornerRadius = knobFloat("kb.legacy.pillRadius", 18f) * resources.displayMetrics.density
            setColor(Color.WHITE)
        }
        pill.background = bg
        pill.setOnClickListener { anchor -> showToneMenu(anchor) }
    }

    /** Popup: the server's voices + tones, Emoji On/Off, and the one-shot
     *  Shorter / Longer / Bullet points commands. */
    private fun showToneMenu(anchor: View) {
        val popup = PopupMenu(this, anchor)
        val menu = popup.menu
        val items = TulmiTone.items(flags())
        val current = TulmiTone.current(this, flags())
        // Ids: 1..n = voices/tones in server order; then emoji and commands.
        items.forEachIndexed { i, t ->
            menu.add(0, i + 1, i, if (t == current) "${t.label} \u2713" else t.label)
        }
        // No voices or tones from the server: the legacy tones take their place.
        val legacy = if (items.isEmpty()) legacyTones() else emptyList()
        val shown = legacyPillText()
        legacy.forEachIndexed { i, t ->
            menu.add(0, i + 1, i, if (t == shown) "$t \u2713" else t)
        }
        val base = items.size + legacy.size
        val emojiLabel = if (emojiOn) label("tone_menu_emoji_on", "Emoji: On \u2713") else label("tone_menu_emoji_off", "Emoji: Off")
        menu.add(0, base + 1, base, emojiLabel)
        menu.add(0, base + 2, base + 1, label("tone_menu_shorter", "Shorter"))
        menu.add(0, base + 3, base + 2, label("tone_menu_longer", "Longer"))
        menu.add(0, base + 4, base + 3, label("tone_menu_bullets", "Bullet points"))
        popup.setOnMenuItemClickListener { item ->
            val id = item.itemId
            when {
                id in 1..base -> {
                    if (legacy.isNotEmpty()) {
                        legacyTone = legacy[id - 1]
                    } else {
                        TulmiTone.select(this, flags(), items[id - 1])
                    }
                    tonePill?.text = legacyPillText()
                }
                id == base + 1 -> {
                    emojiOn = !emojiOn
                    persistEmojiPref()
                }
                id == base + 2 -> pendingCommand = label("tone_cmd_shorter", "make it shorter")
                id == base + 3 -> pendingCommand = label("tone_cmd_longer", "make it longer")
                id == base + 4 -> pendingCommand = label("tone_cmd_bullets", "format as bullet points")
            }
            true
        }
        popup.show()
    }

    /**
     * If the user picked a one-shot command from the tone menu, append it to
     * the field as a trailing suffix like "…make it shorter" so the backend's
     * command-mode detector catches it on the next refine call. Consumed once.
     */
    private fun applyPendingCommandToField() {
        val cmd = pendingCommand ?: return
        val ic = currentInputConnection ?: return
        ic.commitText(" …$cmd", 1)
        pendingCommand = null
    }

    /** res/raw/tailzu_default_config.json — the backend's keyboard config for a
     *  signed-out phone, re-exported before each store build. Looked up by
     *  name so this file does not depend on the app's R class. */
    private fun bundledConfig(): String? = try {
        val id = resources.getIdentifier("tailzu_default_config", "raw", packageName)
        if (id == 0) null else resources.openRawResource(id).bufferedReader().use { it.readText() }
    } catch (_: Exception) { null }

    // --- server-driven config (theme/labels/flags), cached for offline -------

    private fun loadAndApplyConfig() {
        // Apply last-known config immediately so the keyboard never waits on
        // the network — the cached one when it is usable, else the bundled one.
        configCandidates().firstOrNull { parsedKeyboard(it) != null }?.let { applyRawJson(it) }
        refreshConfig()
    }

    /** The raw config last applied, so a refetch of the same bytes is a no-op
     *  rather than a rebuild of the whole keyboard on every open. */
    @Volatile private var appliedConfigJson: String? = null

    /** When the last refresh started (elapsedRealtime), and whether one is out. */
    private var lastConfigFetchAt = 0L
    private val configFetching = java.util.concurrent.atomic.AtomicBoolean(false)

    /**
     * Fetch the latest config in the background and apply it live.
     *
     * Runs when the view is built AND every time the keyboard is shown, as iOS
     * does on every appearance, so a backend change lands the next time the
     * keyboard comes up — not whenever the system happens to recreate the IME.
     * kb.config.minRefetchMs (3s) keeps an open that fires both paths to one
     * request; clamped to an hour, so a typo cannot stop the keyboard ever
     * fetching again. Never on the main thread, and never more than one at a
     * time: a slow network is a stale config, not a stuck keyboard.
     */
    private fun refreshConfig() {
        val now = android.os.SystemClock.elapsedRealtime()
        val minGap = knobLong("kb.config.minRefetchMs", 3000L).coerceIn(0L, 3_600_000L)
        if (lastConfigFetchAt != 0L && now - lastConfigFetchAt <= minGap) return
        if (!configFetching.compareAndSet(false, true)) return
        lastConfigFetchAt = now
        val prefs = getSharedPreferences("tulmi_kb", Context.MODE_PRIVATE)
        try {
            Thread {
                try {
                    try {
                        val json = Net.getKeyboardConfigJson()
                        // Only a config that draws the keyboard replaces the last
                        // good one. A truncated body or a proxy's error page used
                        // to be cached as is, and every open after that fell back
                        // to the legacy layout. The same bytes again change nothing.
                        if (json != appliedConfigJson && parsedKeyboard(json) != null) {
                            // A CONFIG THE GUARD HAS ALREADY DROPPED NEVER
                            // BECOMES THE CACHE. It used to be written first
                            // and judged second, so the next cold start read
                            // it back, judged it fresh and died again — the
                            // dropped config was the one on disk. The judging
                            // is a preference read and a sha, both fine on
                            // this thread, and neither arms nor marks
                            // anything. [H12-Q6.7]
                            val condemned = try {
                                KbGuard.verdict(this, KbGuard.shaOf(json), KbSkin.parse(json) != null) ==
                                    KbGuard.Verdict.DROP
                            } catch (_: Throwable) { false }
                            if (condemned) {
                                android.util.Log.w("SDUI", "fetched config is one the crash guard has dropped, not caching it")
                            } else {
                                prefs.edit().putString("config_json", json).apply()
                                main.post { applyRawJson(json) }
                            }
                        }
                    } catch (_: Exception) { /* offline → keep cached/defaults */ }
                    // Piggyback the batch on the trip we were already making.
                    // Counters are cleared only once the POST succeeded, so a
                    // failed upload costs a window's delay rather than the data.
                    try {
                        TulmiTelemetry.pendingUpload(this)?.let { batch ->
                            // The skin tag was worked out when the batch was
                            // taken, so nothing here reads the live skin off
                            // the main thread.
                            Net.postTelemetry(batch.counters, batch.windowMs, SDUIRenderer.BUILD_STAMP, batch.skin)
                            TulmiTelemetry.commitUpload(this, batch.counters)
                        }
                    } catch (_: Exception) { /* keep the counters for the next window */ }
                } finally {
                    configFetching.set(false)
                }
            }.start()
        } catch (_: Throwable) {
            // No thread to be had: the next show tries again.
            configFetching.set(false)
        }
    }

    override fun onWindowShown() {
        super.onWindowShown()
        refreshConfig()
    }

    /**
     * Apply raw config JSON to whichever renderer is active. For the fallback
     * path we parse into Net.KbConfig and repaint the hand-built keyboard. For
     * the SDUI path we parse into the full tree model and push it into the
     * renderer via `updateConfig` (which triggers a cheap re-render).
     *
     * A config that fails to parse changes nothing: the keyboard keeps the last
     * good one it has, on screen and in the knobs.
     */
    private fun applyRawJson(json: String) {
        // THE SAME BYTES ARE NOTHING TO DO. The keyboard is mounted from this
        // very config at startup, and loadAndApplyConfig applied it again —
        // three more parses and a full rebuild of every key, on the first
        // show, for nothing.
        if (json == appliedConfigJson && sduiConfig != null) return
        val parsed = try { SDUIRenderer.parseKBConfig(json) } catch (t: Throwable) {
            android.util.Log.w("SDUI", "config parse failed, keeping the last good one: ${t.message}")
            null
        } ?: return
        // A config the guard has condemned never goes live, even mid-session:
        // the keyboard keeps the one it is already drawing.
        val call = guardJudge(json)
        if (call.verdict == KbGuard.Verdict.DROP) {
            // Keep the skin, the trial and the header exactly as the config
            // ON SCREEN left them: this one is not drawing anything.
            android.util.Log.w("SDUI", "new config dropped by the crash guard, keeping the last good one")
            return
        }
        val verdict = call.verdict
        armGuard(call)
        // Every non-renderer file reads its server values through KbKnobs.
        KbKnobs.update(json)
        appliedConfigJson = json
        // Parsed first, so applyConfig below reads THIS config's flags rather
        // than the previous one's.
        sduiConfig = parsed
        // A Look picked in Keybot (kb.look.force) lands with the config, not
        // only at the next show; the rebuild below draws it.
        refreshAppearance()
        // Fallback theme/labels always parsed — used for label() lookups and
        // for the tone pill even when SDUI is driving the tree.
        try { applyConfig(Net.parseConfig(json)) } catch (_: Exception) {}
        // Keep a keyboard-side tone pick unless the app has made a new one.
        TulmiTone.sync(this, parsed.flags)
        if (sduiActive) {
            try {
                sduiRenderer?.plainMode = verdict == KbGuard.Verdict.PLAIN
                sduiRenderer?.updateConfig(parsed)
                // The new config is what is on screen now: its sha is what a
                // death from here counts against, and its files are fetched
                // once, here, and nowhere else.
                openGuardTrial()
            } catch (t: Throwable) {
                android.util.Log.w("SDUI", "config apply failed: ${t.message}")
            }
        } else {
            tonePill?.text = legacyPillText()
        }
    }

    private fun applyConfig(cfg: Net.KbConfig) {
        kbConfig = cfg
        // The user's own words, from the same flag iOS reads. Offered ahead of
        // the device dictionary so a name we were told about is never
        // "corrected" into a common word.
        corrections?.vocabulary = knobString("kb.personality.vocabulary", "")
            .split(Regex("[,\n]"))
            .map { it.trim() }
            .filter { it.isNotEmpty() }
        // Honour the same two knobs iOS reads. The backend has been shipping
        // them all along; Android simply never looked, so the bar could be
        // neither turned off nor resized from the server.
        corrections?.maxSuggestions = knobInt("kb.suggestions.max", 3)
        // The dictionary's language may have changed (kb.autocorrect.lang).
        corrections?.refreshLanguage()
        // The cost model's weights are read by TulmiAutocorrect itself, from
        // the knobs (kb.autocorrect.*), each time it decides.
        autocorrectEnabled = knobBool("kb.autocorrect.enabled", true)
        suggestionsEnabled = knobBool("kb.suggestions.enabled", true)
        if (!suggestionsEnabled) {
            corrections?.clear()
            kbState.suggestions = emptyList()
        }
        // If we're rendering via SDUI, the theme lives in the tree, not on the
        // fallback views — skip the legacy color-apply and let the SDUI path
        // pick up the fresh JSON (see applyRawJson below).
        if (sduiActive) return
        // The page keys and the space bar take this config's labels.
        keyboard?.let { labelLegacyKeys(it); keyboardView?.invalidateAllKeys() }
        try {
            val bg = Color.parseColor(cfg.background)
            rootView?.setBackgroundColor(bg)
            keyboardView?.setBackgroundColor(bg)
            statusView?.setTextColor(parseHexColor(cfg.keyText))
            // Theme the tone pill from cfg.accent so it inherits the same white
            // (or brand-tinted) affordance as the return key on iOS.
            try {
                val accent = parseHexColor(cfg.accent)
                (tonePill?.background as? GradientDrawable)?.setColor(accent)
                val lum = 0.299 * Color.red(accent) + 0.587 * Color.green(accent) + 0.114 * Color.blue(accent)
                tonePill?.setTextColor(if (lum > 153) Color.BLACK else Color.WHITE)
            } catch (_: Exception) { /* keep default */ }
        } catch (_: Exception) { /* malformed color → ignore */ }
    }

    /**
     * Color parser that extends `Color.parseColor` with 8-char `#RRGGBBAA`
     * support (Android's built-in expects `#AARRGGBB`). Used across both the
     * fallback and SDUI paths so themes can push whichever ordering.
     */
    private fun parseHexColor(hex: String): Int = SDUIRenderer.parseHex(hex)

    private fun label(key: String, default: String): String =
        kbConfig?.labels?.get(key) ?: default

    // --- key handling -------------------------------------------------------

    override fun onKey(primaryCode: Int, keyCodes: IntArray?) {
        val ic = currentInputConnection ?: return
        when (primaryCode) {
            CODE_DELETE -> {
                // A backspace straight after a correction means "no, I meant
                // what I typed" — put it back rather than deleting a character
                // of a word the user never chose.
                if (onBackspace()) return
                ic.deleteSurroundingText(1, 0)
                TulmiTelemetry.bump(TulmiTelemetry.KEYSTROKES)
                // The word just changed under the bar. Re-ask, or it keeps
                // offering corrections for a word that is no longer there.
                suggestForCaretWord()
            }
            CODE_SHIFT -> {
                caps = !caps
                keyboard?.let { it.isShifted = caps }
                keyboardView?.invalidateAllKeys()
                // The SDUI tree draws from kbState, not from the legacy
                // KeyboardView — without these two lines shift flipped the
                // internal flag and NOTHING on screen changed. refreshAutoCap
                // already did this, which is why auto-capitalisation appeared
                // to work while the shift key looked dead.
                kbState.shift = caps
                sduiRenderer?.stateChanged()
            }
            CODE_ENTER -> sendDefaultEditorAction(true)
            CODE_PAGE -> showLegacyPage(if (legacyPage == PAGE_LETTERS) PAGE_NUMBERS else PAGE_LETTERS)
            CODE_SYMBOLS -> showLegacyPage(if (legacyPage == PAGE_SYMBOLS) PAGE_NUMBERS else PAGE_SYMBOLS)
            CODE_SPACE -> {
                if (!expandAtBoundary()) autocorrectAtBoundary()
                ic.commitText(" ", 1)
                TulmiTelemetry.bump(TulmiTelemetry.KEYSTROKES)
                // A space ends the word, so the bar has nothing left to offer.
                corrections?.clear()
            }
            CODE_MIC -> {
                TulmiTelemetry.bump(TulmiTelemetry.MIC_TAPS)
                if (kbConfig?.voice != false) toggleVoice() else setStatus(label("voiceOff", "Voice is off."), actionable = true)
            }
            CODE_REFINE -> if (kbConfig?.refine != false) refineField() else setStatus(label("refineOff", "Refine is off."), actionable = true)
            else -> {
                var ch = primaryCode.toChar()
                if (caps) ch = Character.toUpperCase(ch)
                ic.commitText(ch.toString(), 1)
                TulmiTelemetry.bump(TulmiTelemetry.KEYSTROKES)
                suggestForCaretWord()
            }
        }
    }

    // --- mic / dictation ----------------------------------------------------

    /** Route to live streaming or the file-based path based on server config. */
    private fun toggleVoice() {
        if (offline != null || (!streaming && !recording && offlineNow())) {
            if (offline != null) offline?.finish() else startOffline()
        } else if (kbConfig?.liveVoice == true) {
            if (streaming) stopStreaming() else startStreaming()
        } else {
            toggleRecording()
        }
    }

    private fun toggleRecording() {
        if (recording) stopAndTranscribe() else startRecording()
    }

    // --- dictation with no internet (TulmiOffline) ----------------------------

    /** The phone has no network, and its own recognizer can listen. */
    private fun offlineNow(): Boolean = TulmiOffline.away(this) && TulmiOffline.canListen(this)

    private fun offlineLanguage(): String = TulmiOffline.language(Net.language(), kbState.layoutId)

    private fun startOffline() {
        if (offline != null || streaming || recording) return
        if (kbState.secured) return
        if (!micPermitted()) return
        val language = offlineLanguage()
        offline = TulmiOffline.listen(
            this, language,
            onLevel = { lvl ->
                kbState.micLevel = lvl
                sduiRenderer?.stateChanged()
            },
            onText = { t -> commitOffline(t, language) },
            onEnd = { how -> endOffline(how) },
        )
        if (offline == null) {
            setStatus(label("offline_failed", "No internet, and this phone can't write without it."), actionable = true, blocking = true)
            return
        }
        kbState.dictating = true
        sduiRenderer?.stateChanged()
        setStatus(label("listening_tap_stop", "Listening… tap mic to stop"))
        holdAudioFocus()
    }

    /** One thing said, into the field after what is already there. */
    private fun commitOffline(said: String, language: String) {
        if (kbState.secured || looksLikeFiller(said)) return
        val ic = currentInputConnection ?: return
        val text = OfflineSteps.sentence(ic.getTextBeforeCursor(2, 0)?.toString() ?: "", said, language)
        if (text.isEmpty()) return
        ic.commitText(text, 1)
        TulmiTelemetry.bump(TulmiTelemetry.DICTATION_COMMITTED)
        corrections?.clear()
        flashKeysForText(text)
    }

    private fun endOffline(how: OfflineSteps.End) {
        offline = null
        releaseAudioFocus()
        kbState.dictating = false
        kbState.micLevel = 0f
        sduiRenderer?.stateChanged()
        when (how) {
            OfflineSteps.End.DONE -> setStatus("")
            OfflineSteps.End.NO_WORDS -> setTransientStatus(label("dictation_failed", "Couldn't hear that — try again"))
            // Voice cannot work until they do something elsewhere, so it is said in words (setStatus blocking).
            OfflineSteps.End.NO_LANGUAGE -> setStatus(
                label("offline_language", "To talk without internet, download your language for voice typing in your phone's settings."),
                actionable = true, blocking = true,
            )
            OfflineSteps.End.FAILED -> setStatus(label("offline_failed", "No internet, and this phone can't write without it."), actionable = true, blocking = true)
        }
    }

    /**
     * The connection went during a live dictation, and this phone can read:
     * what the server had written, then what it had not heard, both plain.
     */
    private fun onLost(pcm: ByteArray, rate: Int) {
        val heard = if (liveText) "" else dictatedText.trim()
        val wrote = dictatedSomething
        clearPartial()
        dictatedSomething = false
        dictatedText = ""
        endStreaming()
        val language = offlineLanguage()
        if (heard.isNotEmpty()) commitOffline(heard, language)
        setStatus(label("refining", "Refining…"))
        TulmiOffline.read(this, TulmiOffline.Sound(pcm, rate), language) { said ->
            said?.forEach { commitOffline(it, language) }
            if (said != null || wrote) setStatus("")
            else setStatus(label("offline_failed", "No internet, and this phone can't write without it."), actionable = true, blocking = true)
        }
    }

    /** Whether a call to the server got no answer at all, or an answer from a server that is down. */
    private fun unreachable(e: Throwable): Boolean =
        e is java.io.IOException || Regex(" 5\\d\\d:").containsMatchIn(e.message ?: "")

    // --- live (streaming) dictation -----------------------------------------

    /**
     * Can we record? If not, OPEN THE APP — do not just say so.
     *
     * An IME cannot request a runtime permission; only an Activity can. Both
     * mic paths used to answer a missing RECORD_AUDIO by calling setStatus(),
     * and setStatus deliberately renders nothing — the keyboard shows no status
     * text at all. So the whole handling of the one failure a new Android user
     * is most likely to hit was a line of text that is never drawn: they tapped
     * the mic and the keyboard did nothing, forever, with no way to find out
     * why.
     *
     * The app's voice-permission screen is the thing that can actually fix it,
     * and an IME is allowed to start an Activity. So open it.
     */
    private fun micPermitted(): Boolean {
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO)
            == PackageManager.PERMISSION_GRANTED
        ) return true
        setStatus(label("mic_permission", "Open the X0 Bot app once to allow microphone access."), actionable = true, blocking = true)
        // If nothing opens there is nothing else to try. The keyboard stays
        // usable for typing, which is the right failure: a keyboard that cannot
        // dictate is still a keyboard.
        TulmiLinks.openOwn(this, TulmiLinks.appUrl(knobString("kb.mic.permissionScreenId", "onboarding")))
        return false
    }

    private fun startStreaming() {
        // Idempotent: a second start (double-tap, or an SDUI StartDictation while
        // already live) would overwrite `stream`/`recorder` and leak the first
        // with the mic left hot. Bail if anything is already capturing.
        if (streaming || recording || offline != null) return
        if (kbState.secured) return
        if (!micPermitted()) return
        pendingPartial = ""
        dictatedSomething = false
        dictatedText = ""
        // A field that asked not to be learned from (an incognito tab) is not read for context either.
        priorText = if (kbState.unlearned) "" else
            (currentInputConnection?.getTextBeforeCursor(refineContextChars(), 0)?.toString() ?: "")
        streaming = true
        kbState.dictating = true
        sduiRenderer?.stateChanged()
        setStatus(label("listening", "Listening…"))
        holdAudioFocus()
        val target = targetAppName()
        stream = Stream(
            onReady = { main.post { setStatus(label("listening", "Listening…")) } },
            // kb.mic.liveText decides whether ANY raw transcript reaches the
            // field. Off — the shipped default — neither the interim words nor
            // the committed segments are painted: they accumulate, and the
            // refined sentence lands once. Silencing only the partials, which
            // is what this used to do, left the user watching raw finals arrive
            // and then be deleted and rewritten, which reads as the product
            // correcting its own mistakes.
            onPartial = { t -> if (liveText) main.post { replacePartial(t) } },
            onFinal = { t -> main.post { commitFinal(t) } },
            onError = { m -> main.post {
                val lower = m.lowercase()
                // A 401/unauthorized means the shared token expired — tell the
                // user to reopen the app (which re-shares a fresh one).
                if (lower.contains("unauthorized") || lower.contains("invalid or missing token"))
                    setStatus(label("auth_expired", "Open X0 Bot once to sign in again"), actionable = true, blocking = true)
                else if (dictatedSomething && !liveText)
                    // What was heard before it was lost has not been written anywhere yet.
                    { onDictationClosed(); return@post }
                else if (!dictatedSomething && pendingPartial.isEmpty())
                    // The stream was lost before a single word landed — iOS
                    // points at the app here. Opening it re-shares the backend
                    // URL and a fresh token, the usual reasons a stream will
                    // not come up at all.
                    setStatus(label("stream_lost_open_app", "Open X0 Bot once to use voice, then try again."), actionable = true)
                else
                    setStatus(label("voice_not_listening", "Not listening — tap the mic to try again."))
                endStreaming()
            } },
            onClosed = { main.post { onDictationClosed() } },
            // Publish the live mic level so a Waveform / level-bound SDUI node
            // reacts during streaming (the file path polls maxAmplitude; the
            // streaming path had no level source).
            onLevel = { lvl -> main.post {
                kbState.micLevel = lvl
                sduiRenderer?.stateChanged()
            } },
            keep = TulmiOffline.canRead(this),
            onLost = { pcm, rate -> main.post { onLost(pcm, rate) } },
        ).also { it.start(target, Net.language()) }
    }

    /** Swap the on-screen interim text for the latest hypothesis. */
    private fun replacePartial(text: String) {
        // Live words never go into a password box focus moved into mid-dictation.
        if (kbState.secured) return
        val ic = currentInputConnection ?: return
        if (pendingPartial.isNotEmpty()) ic.deleteSurroundingText(pendingPartial.length, 0)
        ic.commitText(text, 1)
        pendingPartial = text
    }

    // Conversational refusal/clarification the STT/refine can emit on silence
    // ("I didn't catch that", "say that again", "no speech detected"). The server
    // filters these, but this is the last line of defense: such a string must
    // NEVER land in the field. Precise + length-bounded (mirrors iOS
    // KeyboardViewController.looksLikeFiller / the backend looksLikeMeta guard)
    // so a real short dictation is never dropped.
    // The patterns and the length bound are the server's
    // (kb.dictation.fillerPatterns / kb.dictation.fillerMaxLen); the defaults
    // are the set this shipped with. Compiled once per distinct list.
    private var fillerSource: List<String>? = null
    private var fillerRegexes: List<Regex> = emptyList()

    private fun fillerPatterns(): List<Regex> {
        val src = knobStrings("kb.dictation.fillerPatterns", listOf(
            "\\bi (didn'?t|couldn'?t|can'?t|could not|did not) (catch|hear|understand|make out) (that|it|you|anything)\\b",
            "\\bi (don'?t|didn'?t) get anything\\b",
            "\\b(could|can) you (say (that|it) again|repeat that)\\b",
            "\\bsay (that|it) again\\b",
            "\\b(please )?repeat that\\b",
            "\\bno (speech|audio|input|sound) (was )?(detected|found|received|captured)\\b",
            "\\bnothing (was said|to transcribe|was detected|was captured)\\b",
        ))
        if (src != fillerSource) {
            fillerSource = src
            // A pattern that does not compile is skipped, never a crash.
            fillerRegexes = src.mapNotNull { runCatching { Regex(it, RegexOption.IGNORE_CASE) }.getOrNull() }
        }
        return fillerRegexes
    }

    private fun looksLikeFiller(text: String): Boolean {
        val t = text.trim()
        if (t.isEmpty() || t.length > knobInt("kb.dictation.fillerMaxLen", 140)) return false
        return fillerPatterns().any { it.containsMatchIn(t) }
    }

    /** How much of the draft before the caret refine is given as context. */
    private fun refineContextChars(): Int = knobInt("kb.refine.contextChars", 4000).coerceAtLeast(0)

    /**
     * Commit a finalized segment (keep it) and reset the interim tracker.
     *
     * WHEN kb.mic.liveText IS FALSE, NOTHING IS WRITTEN HERE. The flag already
     * silenced partials, but finals still landed — so the user watched raw
     * transcript segments arrive and then be deleted and replaced by the
     * refined sentence a moment later. That is the product correcting itself
     * in public, and it reads as a mistake even when the final text is right.
     * iOS has deferred since build 39 (kb.mic.deferUntilStop); this is Android
     * catching up to the same flag.
     *
     * The segments are still ACCUMULATED, because refine needs the whole
     * utterance. They just wait until there is one finished sentence to show.
     */
    private fun commitFinal(text: String) {
        // Never insert a bare space for an empty final — that dropped a stray
        // trailing space at the cursor. Empty finals carry no words.
        if (text.isBlank()) return
        TulmiTelemetry.bump(TulmiTelemetry.DICTATION_COMMITTED)
        // A refusal is dropped whether or not it would have been shown.
        if (looksLikeFiller(text)) {
            clearPartial()
            return
        }
        val inserted = if (text.endsWith(" ")) text else "$text "
        dictatedSomething = true
        // Accumulate the exact span this dictation owns, so refine can rewrite
        // that and nothing else. Several finals can arrive in one utterance.
        dictatedText += inserted
        if (!liveText) return          // deferred: it lands once, written properly
        if (kbState.secured) { pendingPartial = ""; return }
        val ic = currentInputConnection ?: return
        clearPartial()
        ic.commitText(inserted, 1)
    }

    /** True when the field should show the raw transcript as it arrives.
     *  Backend-controlled (kb.mic.liveText); false is the shipped default. */
    private val liveText: Boolean
        get() = kbConfig?.liveText != false

    /** Remove whatever interim text is on screen, if any. */
    private fun clearPartial() {
        if (pendingPartial.isEmpty()) return
        currentInputConnection?.deleteSurroundingText(pendingPartial.length, 0)
        pendingPartial = ""
    }

    private fun stopStreaming() {
        // Don't tear down yet. finish() stops the mic and asks the server to
        // flush the engine's final tail + send "done"; we keep the socket AND
        // the stream alive so those tail words still land. Teardown happens when
        // onDictationClosed() runs (the "done" event) or finish()'s watchdog
        // fires. Tearing down here cut the socket before the tail arrived.
        // Ignore a second stop tap during the flush window — otherwise we send a
        // second "stop" frame and arm a second watchdog that could later close a
        // freshly-restarted session, and the double-finish blocks restarting.
        if (finishing) return
        val s = stream ?: run { endStreaming(); return }
        finishing = true
        setStatus(label("finishing", "Finishing…"))
        s.finish()
        // The mic is closed now; other apps' audio need not wait for the tail.
        releaseAudioFocus()
    }

    private fun endStreaming() {
        finishing = false
        streaming = false
        releaseAudioFocus()
        // Terminal path: cancel the stream so the mic/socket/capture thread are
        // released here too (the error path used to just null the ref, leaving
        // the mic hot until the IME died). cancel() is idempotent + safe on an
        // already-closed stream, so the normal "done" close path is unaffected.
        stream?.cancel()
        stream = null
        kbState.dictating = false
        kbState.micLevel = 0f
        sduiRenderer?.stateChanged()
        if (statusView?.text == label("finishing", "Finishing…")) setStatus("")
    }

    /** Dictation closed -> auto-refine what was just spoken (replaces the old Refine key). */
    private fun onDictationClosed() {
        // A partial may still be in the field that never got its finalizing
        // "final" (socket closed right after the last partial). It's real
        // dictated text already at the cursor — treat it as committed so the
        // tail isn't dropped and refine still runs over it.
        //
        // In deferred mode no partial was ever painted, so there is nothing at
        // the cursor to rescue and nothing to add to the span refine rewrites.
        if (pendingPartial.isNotEmpty() && liveText) {
            dictatedSomething = true
            pendingPartial = ""
        } else {
            pendingPartial = ""
        }
        endStreaming()
        // Focus moved into a password box before the dictation closed: nothing
        // is added to it, and nothing from it is sent.
        if (kbState.secured) dictatedSomething = false
        if (dictatedSomething) {
            // If the user picked a one-shot command from the tone menu, drop it
            // in as a trailing suffix before refine — the backend command-mode
            // detector reads the field and rewrites accordingly.
            applyPendingCommandToField()
            // Refine what was DICTATED, not the whole field. refineField() would
            // hand the model the user's entire draft and let it rewrite
            // paragraphs nobody asked it to touch.
            if (kbConfig?.refine != false) refineDictated(dictatedText, priorText)
        }
        dictatedSomething = false
        dictatedText = ""
    }

    /**
     * What sat before the caret when this recording began: the last
     * kb.dictation.contextChars of it, trimmed. The upload carries it so the
     * written sentence fits the draft it joins — what iOS leaves for its app's
     * one-shot upload when a dictation starts.
     */
    private var uploadContext = ""

    private fun startRecording() {
        // Idempotent — see startStreaming. A second start would strand the first
        // MediaRecorder with the mic hot.
        if (recording || streaming || offline != null) return
        if (kbState.secured) return
        if (!micPermitted()) return
        val contextChars = knobInt("kb.dictation.contextChars", 600).coerceAtLeast(0)
        uploadContext = if (contextChars == 0 || kbState.unlearned) "" else
            (currentInputConnection?.getTextBeforeCursor(contextChars, 0)?.toString() ?: "").trim()
        try {
            // A file per recording: a quick restart records while the last one
            // is still being stopped and uploaded (stopAndTranscribe), and one
            // shared path let the two overwrite each other. Claimed at once so a
            // failed start's cleanupRecorder removes it.
            val file = File.createTempFile("tulmi_rec", ".m4a", cacheDir)
            audioFile = file
            val rec = if (Build.VERSION.SDK_INT >= 31) MediaRecorder(this) else @Suppress("DEPRECATION") MediaRecorder()
            // VOICE_COMMUNICATION activates the OS voice-processing pipeline
            // (AEC + NS + AGC where the vendor implements it) — matches the
            // iOS AVAudioSession .voiceChat mode, which is what makes the
            // background-voice + hiss rejection possible. kb.audio.voiceProcessing
            // off asks for the plain speech source instead, as iOS then drops
            // .voiceChat for the default mode.
            val processed = TulmiAudioFx.voiceProcessing()
            rec.setAudioSource(
                if (processed) MediaRecorder.AudioSource.VOICE_COMMUNICATION
                else MediaRecorder.AudioSource.VOICE_RECOGNITION,
            )
            rec.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
            rec.setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
            rec.setAudioSamplingRate(16000)
            rec.setOutputFile(file.absolutePath)
            rec.prepare()
            rec.start()
            // Layer TulmiAudioFx on top so devices that don't route
            // VOICE_COMMUNICATION through the shared pipeline still get
            // application-level AEC/NS/AGC. audioSessionId isn't exposed on
            // MediaRecorder, but the global session (id 0) accepts effects
            // that apply to any active input on this app.
            audioFx = if (processed) TulmiAudioFx.attach(audioSessionId = 0) else null
            holdAudioFocus()
            recorder = rec
            recording = true
            kbState.dictating = true
            sduiRenderer?.stateChanged()
            startMicLevelPolling()
            setStatus(label("listening_tap_stop", "Listening… tap mic to stop"))
        } catch (e: SecurityException) {
            // The system refused the microphone although the permission check
            // passed (revoked a moment ago, say). Voice stays off until it is
            // allowed again in Settings — the same words iOS uses for a denial.
            setStatus(label("mic_denied_settings", "Microphone denied. Open X0 Bot settings to allow it."), actionable = true, blocking = true)
            cleanupRecorder()
        } catch (e: Exception) {
            setStatus(label("voice_not_listening", "Not listening — tap the mic to try again."))
            cleanupRecorder()
        }
    }

    private fun stopAndTranscribe() {
        recording = false
        kbState.dictating = false
        sduiRenderer?.stateChanged()
        stopMicLevelPolling()
        releaseAudioFocus()
        // Detach the recorder/fx/file on the MAIN thread so a quick restart gets
        // fresh instances, then do the BLOCKING teardown off-thread.
        val file = audioFile
        val rec = recorder; recorder = null
        val fx = audioFx; audioFx = null
        audioFile = null
        setStatus(label("transcribing", "Transcribing…"))
        val target = targetAppName()
        val kind = fieldKind
        val hint = fieldLabel
        val tz = tzOffsetMinutes()
        val draftBefore = uploadContext
        uploadContext = ""
        Thread {
            // stop() finalizes the MP4 and reset()/release() free native
            // resources — each can block hundreds of ms on the main thread
            // (jank / ANR). Run them here, off the main thread. The file isn't a
            // valid MP4 until stop() returns, so the existence check comes after.
            try { rec?.stop() } catch (_: Exception) {}
            try { rec?.reset(); rec?.release() } catch (_: Exception) {}
            try { fx?.close() } catch (_: Throwable) {}
            if (file == null || !file.exists()) {
                main.post { setStatus(label("voice_not_listening", "Not listening — tap the mic to try again.")) }
                return@Thread
            }
            try {
                val cleaned = Net.transcribeClean(file, target, draftBefore, fieldKind = kind, fieldLabel = hint, tzOffsetMinutes = tz)
                main.post {
                    // No words came back: nothing to insert, count, or refine —
                    // and no one-shot command to strand in the field. iOS says
                    // the same when an utterance is lost, for a moment.
                    if (cleaned.isBlank()) {
                        setTransientStatus(label("dictation_failed", "Couldn't hear that — try again"))
                        return@post
                    }
                    // Drop a conversational refusal/clarification instead of
                    // committing it (mirrors the streaming commitFinal guard);
                    // there's nothing to refine in that case either.
                    if (looksLikeFiller(cleaned)) {
                        setStatus("")
                        return@post
                    }
                    // The words finished after focus moved into a password
                    // box: they were not spoken for it, and its contents must
                    // not go to the server as refine context.
                    if (kbState.secured) {
                        setStatus(label("micSecure", "Dictation is off in password fields."), actionable = true)
                        return@post
                    }
                    // /v1/transcribe-clean transcribes AND writes in one call, so
                    // this is already the finished sentence. It is not refined
                    // again, as on iOS: a second pass over written text is slower,
                    // and each pass drifts further from what was said.
                    currentInputConnection?.commitText(cleaned, 1)
                    TulmiTelemetry.bump(TulmiTelemetry.DICTATION_COMMITTED)
                    corrections?.clear()
                    setStatus("")
                    // A one-shot tone command (Shorter/Longer/Bullets) is only
                    // meaningful if a refine actually consumes it — same as the
                    // streaming path's onDictationClosed(). Appending it without a
                    // following refine (the old behaviour) left "…make it shorter"
                    // stranded in the field forever. Only drop it in + refine when
                    // refine is enabled; otherwise leave it pending for next time.
                    if (pendingCommand != null && kbConfig?.refine != false) {
                        applyPendingCommandToField()
                    }
                }
            } catch (e: Exception) {
                // It could not be sent: read here, by the phone's own recognizer, rather than thrown away.
                val sound = if (unreachable(e) && TulmiOffline.canRead(this)) TulmiOffline.samples(file) else null
                main.post {
                    val failed = { setStatus(statusForError(e), blocking = isAuthError(e)) }
                    if (sound == null) { failed(); return@post }
                    val language = offlineLanguage()
                    TulmiOffline.read(this, sound, language) { said ->
                        if (said == null) failed() else {
                            said.forEach { commitOffline(it, language) }
                            setStatus("")
                        }
                    }
                }
            } finally {
                // What was said stays on the phone no longer than it takes to send.
                file.delete()
            }
        }.start()
    }

    /**
     * Map a backend failure to a status line. Net wraps HTTP errors as
     * "<op> <code>: <body>"; a 401 means the token the app shared into
     * SharedPreferences has expired — the keyboard can't refresh a Supabase
     * session itself, so the fix is to open the app once (which re-shares a
     * fresh token). Everything else is the generic "backend unavailable" copy.
     */
    private fun statusForError(e: Throwable): String =
        if (isAuthError(e)) label("auth_expired", "Open X0 Bot once to sign in again")
        else label("voice_unavailable", "Voice is unavailable right now — try again soon.")

    /** Signed out: voice cannot work until the app signs in again. */
    private fun isAuthError(e: Throwable): Boolean {
        val msg = e.message ?: ""
        return msg.contains(" 401") || msg.contains("unauthorized", ignoreCase = true)
    }

    private fun cleanupRecorder() {
        try {
            recorder?.reset()
            recorder?.release()
        } catch (_: Exception) {
        }
        recorder = null
        // An abandoned recording is not kept (an uploading one was detached
        // from audioFile by stopAndTranscribe, which deletes it itself).
        audioFile?.delete()
        audioFile = null
        try { audioFx?.close() } catch (_: Throwable) {}
        audioFx = null
        releaseAudioFocus()
        stopMicLevelPolling()
    }

    /** Other apps' audio, lowered or paused while the mic is open
     *  (kb.audio.duckOthers, see TulmiAudioFocus). One hold at a time. */
    private var audioFocus: TulmiAudioFocus? = null

    private fun holdAudioFocus() {
        if (audioFocus == null) audioFocus = TulmiAudioFocus.request(this)
    }

    private fun releaseAudioFocus() {
        audioFocus?.close()
        audioFocus = null
    }

    // ---------------------------------------------------------------------
    // Voice-reactive mic-level polling. maxAmplitude is a 16-bit signed int
    // — we normalize to [0, 1] and IIR-smooth it so a single burst doesn't
    // jerk the animation. Publishes into kbState.micLevel so SDUI nodes that
    // bind to it (MediaPlayer speed, Waveform bars if a backend ever adds
    // them back) get live values.
    // ---------------------------------------------------------------------

    private fun startMicLevelPolling() {
        stopMicLevelPolling()
        smoothedLevel = 0f
        val fps = knobFloat("kb.mic.level.fps", 30f).coerceIn(1f, 120f)
        val periodMs = (1000f / fps).toLong()
        val alpha = knobFloat("kb.mic.level.smoothing", 0.35f).coerceIn(0.01f, 1f)  // one-pole IIR — higher = less smoothing
        val tick = object : Runnable {
            override fun run() {
                val rec = recorder ?: return
                val amp = try { rec.maxAmplitude } catch (_: Throwable) { 0 }
                val norm = (amp / 32767f).coerceIn(0f, 1f)
                smoothedLevel = smoothedLevel * (1 - alpha) + norm * alpha
                kbState.micLevel = smoothedLevel
                sduiRenderer?.stateChanged()
                main.postDelayed(this, periodMs)
            }
        }
        micLevelTimer = tick
        main.postDelayed(tick, periodMs)
    }

    private fun stopMicLevelPolling() {
        micLevelTimer?.let { main.removeCallbacks(it) }
        micLevelTimer = null
        kbState.micLevel = 0f
        sduiRenderer?.stateChanged()
    }

    // --- refine (smart autocorrect of the whole field) ----------------------

    /**
     * Refine ONLY what was just dictated, leaving the rest of the draft alone.
     *
     * The old behaviour ran refineField() after a dictation, which rewrites the
     * WHOLE field — so speaking one sentence into a long draft handed the model
     * the entire draft and let it rewrite paragraphs the user never asked it to
     * touch. iOS has always refined just the dictated span with the prior text
     * as context; this is that.
     *
     * `spoken` is the exact string that was committed, so the replacement is
     * anchored to it: if the tail no longer matches, the field moved under us
     * and we leave it alone rather than deleting by a stale length.
     */
    private fun refineDictated(spoken: String, prior: String) {
        val text = spoken.trim()
        if (text.isEmpty()) return
        kbState.refining = true
        sduiRenderer?.stateChanged()
        setStatus(label("refining", "Refining…"))
        TulmiTelemetry.bump(TulmiTelemetry.REFINE_REQUESTED)
        val target = targetAppName()
        val kind = fieldKind
        val hint = fieldLabel
        val tz = tzOffsetMinutes()
        // The tone the pill shows, as the id the server's routes know.
        val tone = TulmiTone.activeToneId(this, flags())
        Thread {
            try {
                val refined = Net.refine(text, target, tone, prior.trim(), fieldKind = kind, fieldLabel = hint, tzOffsetMinutes = tz)
                main.post {
                    kbState.refining = false
                    sduiRenderer?.stateChanged()
                    setStatus("")
                    // Focus moved into a password box while the refine ran.
                    if (kbState.secured) return@post
                    val conn = currentInputConnection ?: return@post
                    if (refined.isBlank() || looksLikeFiller(refined)) {
                        keepSpoken(text)
                        return@post
                    }
                    // DEFERRED: nothing of this utterance is at the cursor, so
                    // there is no tail to find and none to protect — the
                    // finished sentence is simply inserted. Guarding on the
                    // tail here would refuse to insert anything at all.
                    if (!liveText) {
                        conn.commitText(refined, 1)
                        flashKeysForText(refined)
                        return@post
                    }
                    // LIVE: the raw transcript is already in the field. Replace
                    // that exact span, and only if it is still the tail — the
                    // user may have typed or moved the cursor mid-refine.
                    val before = conn.getTextBeforeCursor(spoken.length + 8, 0)?.toString() ?: ""
                    if (!before.endsWith(spoken)) return@post
                    conn.deleteSurroundingText(spoken.length, 0)
                    conn.commitText(refined, 1)
                    flashKeysForText(refined)
                }
            } catch (e: Exception) {
                main.post {
                    kbState.refining = false
                    sduiRenderer?.stateChanged()
                    TulmiTelemetry.bump(TulmiTelemetry.REFINE_FAILED)
                    setStatus(statusForError(e), blocking = isAuthError(e))
                    keepSpoken(text)
                }
            }
        }.start()
    }

    /**
     * The words could not be written up. With kb.mic.liveText off they are
     * nowhere in the field yet, so they go in as they were heard: a dictation
     * lost to a failed call is the worst outcome there is (iOS's rule too).
     */
    private fun keepSpoken(text: String) {
        if (liveText || kbState.secured) return
        currentInputConnection?.commitText("$text ", 1) ?: return
        flashKeysForText(text)
    }

    private fun refineField() {
        // Refine reads the whole field and sends it to our server. In a
        // password box that is an exfiltration, however well-intentioned.
        if (kbState.secured) {
            setStatus(label("refineSecure", "Refine is off in password fields."), actionable = true)
            return
        }
        val ic = currentInputConnection ?: return
        val maxChars = knobInt("kb.refine.maxChars", 10000)
        val before = ic.getTextBeforeCursor(maxChars, 0)?.toString() ?: ""
        val after = ic.getTextAfterCursor(maxChars, 0)?.toString() ?: ""
        val full = (before + after).trim()
        if (full.isEmpty()) {
            setStatus(label("refineEmpty", "Type something first, then tap Refine"), actionable = true)
            return
        }
        kbState.refining = true
        sduiRenderer?.stateChanged()
        setStatus(label("refining", "Refining…"))
        TulmiTelemetry.bump(TulmiTelemetry.REFINE_REQUESTED)
        val target = targetAppName()
        val kind = fieldKind
        val hint = fieldLabel
        val tz = tzOffsetMinutes()
        // The active tone (TulmiTone: a keyboard pick, else the server's), as
        // the tone id the server's refine routes know.
        val tone = TulmiTone.activeToneId(this, flags())
        Thread {
            try {
                val refined = Net.refine(full, target, tone, fieldKind = kind, fieldLabel = hint, tzOffsetMinutes = tz)
                main.post {
                    val conn = currentInputConnection
                    kbState.refining = false
                    sduiRenderer?.stateChanged()
                    if (conn == null) return@post
                    // `before`/`after` were measured before a call that takes
                    // seconds. Deleting by those lengths now would eat whatever
                    // the user typed in the meantime, or — if they moved the
                    // caret — a span of text somewhere else entirely. Check the
                    // field still holds exactly what we sent before touching it.
                    val nowBefore = conn.getTextBeforeCursor(maxChars, 0)?.toString() ?: ""
                    val nowAfter = conn.getTextAfterCursor(maxChars, 0)?.toString() ?: ""
                    if (nowBefore != before || nowAfter != after) {
                        setStatus(label("refine_stale", "Text changed — refine cancelled"), actionable = true)
                        return@post
                    }
                    conn.deleteSurroundingText(before.length, after.length)
                    conn.commitText(refined, 1)
                    setStatus("")
                    flashKeysForText(refined)
                }
            } catch (e: Exception) {
                main.post {
                    kbState.refining = false
                    sduiRenderer?.stateChanged()
                    TulmiTelemetry.bump(TulmiTelemetry.REFINE_FAILED)
                    setStatus(statusForError(e), blocking = isAuthError(e))
                }
            }
        }.start()
    }

    // ---------------------------------------------------------------------
    // Orange word-flash across letter keys — mirrors the iOS
    // KeyboardViewController.flashKeysForText behaviour. Whenever refined
    // text lands, walk every key in the current view tree that represents
    // a letter that appears in the incoming string and animate its
    // background between authored key-fill and brand-accent for ~120ms,
    // staggered by index so it reads as a left-to-right wave rather than a
    // simultaneous pop.
    //
    // No hardcoded list of keys — we walk rootView recursively and pick out
    // anything that IS a Button/TextView with a single-char letter label.
    // Backend-driven layouts (new symbol pages, extra keys, non-Latin
    // scripts) all light up correctly because the discovery is purely by
    // shape, not by a static keymap.
    // ---------------------------------------------------------------------

    private fun flashKeysForText(text: String) {
        // kb.flash.*: on/off, colour, cadence. The colour used to be the
        // theme's accent, which the server sets to a grey. It is its own knob
        // now, and neutral grey by default as on iOS (its theme accent): amber
        // is only for what is live, and a finished refine is not.
        if (!knobBool("kb.flash.enabled", true)) return
        val root = rootView ?: return
        // Only the start of it (kb.flash.maxChars): the eye reads a typing wave
        // in the first few dozen keys, and a paragraph lit every key there is.
        val letters = text.lowercase().take(knobInt("kb.flash.maxChars", 40).coerceAtLeast(0)).toCharArray().toSet()
        if (letters.isEmpty()) return
        val hits = mutableListOf<TextView>()
        walkLetterKeys(root, letters, hits)
        if (hits.isEmpty()) return
        val accent = SDUIRenderer.parseHex(knobString("kb.flash.color", "#8E8E93").ifBlank { "#8E8E93" })
        val perStagger = knobLong("kb.flash.staggerMs", 25L)
        val flashMs = knobLong("kb.flash.durationMs", 260L)
        hits.sortBy { locationX(it) }
        hits.forEachIndexed { i, key ->
            main.postDelayed({ flashOneKey(key, accent, flashMs) }, i * perStagger)
        }
    }

    private fun walkLetterKeys(v: View, letters: Set<Char>, out: MutableList<TextView>) {
        // A one-letter suggestion chip ("I", "a") is not a key.
        if (v.tag == SDUIRenderer.CHIP_TAG) return
        if (v is TextView && v !is Button && v.text?.length == 1) {
            val ch = v.text[0].lowercaseChar()
            if (ch in letters) out.add(v)
            return
        }
        if (v is Button && v.text?.length == 1) {
            val ch = v.text[0].lowercaseChar()
            if (ch in letters) out.add(v)
            return
        }
        if (v is ViewGroup) {
            for (i in 0 until v.childCount) walkLetterKeys(v.getChildAt(i), letters, out)
        }
    }

    private fun locationX(v: View): Int {
        val out = IntArray(2)
        v.getLocationOnScreen(out)
        return out[0]
    }

    private fun flashOneKey(v: TextView, accent: Int, ms: Long) {
        val originalBg = v.background
        val originalTint = v.currentTextColor
        val flashBg = GradientDrawable().apply {
            shape = GradientDrawable.RECTANGLE
            cornerRadius = knobFloat("kb.flash.radius", 7f) * resources.displayMetrics.density
            setColor(accent)
        }
        v.background = flashBg
        v.setTextColor(SDUIRenderer.parseHex(knobString("kb.flash.textColor", "#14100c")))
        main.postDelayed({
            v.background = originalBg
            v.setTextColor(originalTint)
        }, ms)
    }

    // --- helpers ------------------------------------------------------------

    /**
     * The app the keyboard is typing into, by name. The few apps a saved
     * per-app style can name keep the names those styles use; every other
     * app is named as its launcher names it ("ChatGPT", "Gemini", "Outlook")
     * instead of "Generic", so the writer knows a prompt for an AI from a
     * chat, and Today says where each line went.
     */
    private fun targetAppName(): String {
        val pkg = currentInputEditorInfo?.packageName ?: return "Generic"
        // The names a saved per-app style can use, by package: the server's
        // list (kb.apps.names), these as the fallback, in order, first match
        // wins. "*part*=Name" is any package with that part in it;
        // "package=Name" is that package only. Gmail is its own package
        // only: matching "email" named every other mail app (Samsung Email,
        // AOSP Email…) Gmail; those take their launcher names like any other.
        val rules = knobStrings("kb.apps.names", listOf(
            "*whatsapp*=WhatsApp", "*telegram*=Telegram", "*slack*=Slack", "com.google.android.gm=Gmail",
            "*instagram*=Instagram", "*twitter*=Twitter", "*x.android*=Twitter", "*mms*=Messages", "*messaging*=Messages"))
        for (rule in rules) {
            val eq = rule.lastIndexOf('=')
            if (eq <= 0 || eq >= rule.length - 1) continue
            val match = rule.substring(0, eq).trim()
            val name = rule.substring(eq + 1).replace(Regex("[\\r\\n<>]+"), " ").trim()
            if (name.isEmpty()) continue
            val hit = if (match.length > 2 && match.startsWith("*") && match.endsWith("*")) {
                pkg.contains(match.substring(1, match.length - 1))
            } else {
                pkg == match
            }
            if (hit) return name.take(40)
        }
        return appLabel(pkg)
    }

    /** An app's own name. A keyboard can see the app it types into (Android's
     *  package visibility allows it for an IME), so this needs no permission;
     *  the package name stands in if the name cannot be read. */
    private fun appLabel(pkg: String): String = try {
        val pm = packageManager
        pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0)).toString()
            .replace(Regex("[\\r\\n<>]+"), " ").trim().take(40).ifBlank { pkg.take(40) }
    } catch (_: Exception) {
        pkg.take(40)
    }

    override fun setStatus(text: String, actionable: Boolean, blocking: Boolean) {
        // NO TEXT BY THE MIC unless voice cannot work at all. Chatter
        // ("Listening…", "Finishing…") never showed; now hints and one-off
        // refusals don't either — the mic, the pill and the keys are the
        // feedback. What still shows is what blocks voice until the user does
        // something elsewhere: the microphone permission, signing in again,
        // running out of words. kb.status.show is the server's switch:
        // "blocking" (default), "all" (every actionable message, as before),
        // or "none".
        val show = text.isNotEmpty() && when (knobString("kb.status.show", "blocking")) {
            "none" -> false
            "all" -> actionable || blocking
            else -> blocking
        }
        kbState.status = if (show) text else ""
        statusView?.let {
            it.text = kbState.status
            it.visibility = if (show) View.VISIBLE else View.GONE
        }
        if (sduiActive) sduiRenderer?.stateChanged()
    }

    /**
     * A one-off status that clears itself after kb.status.transientMs (2.5s),
     * unless something else has been said since. Whether it shows at all is
     * still setStatus's call.
     */
    private fun setTransientStatus(text: String) {
        setStatus(text)
        val ms = knobLong("kb.status.transientMs", 2500L).coerceAtLeast(0L)
        main.postDelayed({ if (kbState.status == text) setStatus("") }, ms)
    }

    override fun onTrimMemory(level: Int) {
        super.onTrimMemory(level)
        // The system asking for memory back is the one moment it is worth
        // giving up decoded images — they redraw from the disk cache.
        if (level >= android.content.ComponentCallbacks2.TRIM_MEMORY_RUNNING_LOW) {
            TulmiImageLoader.purgeMemory()
            // The parsed marks go with them; the next frame rebuilds the few
            // the key on screen actually draws.
            KbPathCache.clear()
        }
    }

    override fun onFinishInput() {
        super.onFinishInput()
        caretWord = null
        unseenInserted = 0
        lastInsertWasLetter = false
        // Leaving a field clears the secure flag. The next onStartInputView
        // sets it correctly anyway; this makes the SAFE value the resting one,
        // so no path can leave the keyboard believing a password box is still
        // focused and quietly refuse to work in the next ordinary field.
        kbState.secured = false
        kbState.unlearned = false
        // …and what that field was: nothing describes a field no longer focused.
        fieldKind = null
        fieldLabel = null
        // The chips belonged to the field being left. Carrying them into the
        // next one would offer corrections for a word the user never typed there.
        corrections?.clear()
        kbState.suggestions = emptyList()
        // onFinishInput fires far more often than onDestroy and the service
        // usually survives it — this is the realistic last chance to keep
        // whatever the throttle has not written yet.
        try { TulmiTelemetry.persist(this) } catch (_: Exception) {}
        if (recording) {
            recording = false
            cleanupRecorder()
        }
        if (streaming) {
            stream?.cancel()
            endStreaming()
        }
        offline?.let {
            it.cancel()
            endOffline(OfflineSteps.End.DONE)
        }
        setStatus("")
    }

    override fun onDestroy() {
        // The service can be destroyed WITHOUT a final onFinishInput — release
        // the mic + streaming socket and drop every pending main-thread callback
        // (mic-level poll, backspace repeat, key-flash restores, SDUI posts) so
        // nothing leaks or fires against a torn-down view. Idempotent.
        try { if (recording) cleanupRecorder() } catch (_: Exception) {}
        try { stream?.cancel() } catch (_: Exception) {}
        try { offline?.cancel() } catch (_: Exception) {}
        offline = null
        releaseAudioFocus()
        recording = false
        streaming = false
        // Last chance to keep the counters — the throttle means the most recent
        // ones have not been written yet.
        try { TulmiTelemetry.persist(this, force = true) } catch (_: Exception) {}
        try { corrections?.close() } catch (_: Exception) {}
        corrections = null
        main.removeCallbacksAndMessages(null)
        super.onDestroy()
    }

    override fun onWindowHidden() {
        super.onWindowHidden()
        // Confetti, the recording dots and the rows' fade end with the
        // keyboard, not seconds later behind it.
        try { sduiRenderer?.teardownEffects() } catch (_: Throwable) {}
        // THE ONE REBUILD THE SKIN BATCH GETS. [§3.5, H12-Q5]
        //
        // Art is read from the cache at build time, so the first open after a
        // skin is picked draws flat colours: the batch has not landed yet.
        // Rebuilding when it lands would cancel a gesture and re-measure the
        // grid at a moment nobody chose, so instead it happens here, with the
        // keyboard off screen and nothing visible to disturb — and the second
        // open is printed, every time.
        //
        // Here and not onFinishInputView, which also runs on a field switch
        // with the keyboard still on screen.
        try {
            if (sduiActive && KbSkin.takeNewFiles()) {
                // The same config, built again: updateConfig() is the ordinary
                // rebuild, and it resets the per-build budgets and the faced-key
                // count on the way through.
                sduiConfig?.let { sduiRenderer?.updateConfig(it) }
            }
        } catch (t: Throwable) {
            android.util.Log.w("SDUI", "skin rebuild while hidden failed: ${t.message}")
        }
    }

    // ---------------------------------------------------------------------
    // Text-field lifecycle. Runs every time a new input field takes focus.
    // Refreshes auto-capitalization + Return-key label so both react to the
    // field the keyboard is currently sitting on (email vs search vs
    // messenger vs multi-line note).
    // ---------------------------------------------------------------------

    override fun onStartInputView(info: android.view.inputmethod.EditorInfo?, restarting: Boolean) {
        super.onStartInputView(info, restarting)
        // EVERY SHOW IS GUARDED, not only the first. [§3.7, H12-Q6.2]
        //
        // The trial used to be opened at mount and when a new config arrived,
        // and closed at every onFinishInputView — so after the first hide,
        // every later show in the same process was outside a trial. Those are
        // exactly the late deaths the guard exists for: the memory death once
        // art and prints have built up. onStartInputView follows every
        // onFinishInputView that leaves the keyboard up, a field switch
        // included, which onWindowShown does not.
        if (sduiActive && !guardTrialOpen && guardSha.isNotEmpty()) {
            try { KbGuard.beginTrial(this, guardSha); guardTrialOpen = true } catch (_: Throwable) {}
        }
        caretAt = info?.initialSelStart ?: -1
        caretWord = null
        unseenInserted = 0
        lastInsertWasLetter = false
        // The app may have signed in / out, or edited the dictionary, since the
        // view was built: both are cheap in-memory preference reads.
        Net.load(this)
        loadDictionary()
        refreshAutoCap()
        refreshPrimaryLanguage()
        refreshReturnKeyLabel(info)
        // After refreshReturnKeyLabel: it decides kbState.secured, which this reads.
        refreshFieldInfo(info)
    }

    /**
     * The input language's code, upper-cased ("EN"), for the space bar and
     * state.primaryLanguage: this keyboard's subtype, else the device's own
     * language, else kb.space.languageFallback — as iOS reads its input mode.
     */
    private fun refreshPrimaryLanguage() {
        val tag = runCatching {
            val imm = getSystemService(INPUT_METHOD_SERVICE) as? InputMethodManager
            imm?.currentInputMethodSubtype?.languageTag
        }.getOrNull()?.takeIf { it.isNotBlank() }
            ?: runCatching { resources.configuration.locales.get(0)?.toLanguageTag() }.getOrNull()
        val head = tag?.split('-', '_')?.firstOrNull()?.takeIf { it.isNotBlank() && it != "und" }
        kbState.primaryLanguage = head?.uppercase() ?: knobString("kb.space.languageFallback", "EN")
    }

    override fun onConfigurationChanged(newConfig: android.content.res.Configuration) {
        super.onConfigurationChanged(newConfig)
        // Dark/light flipped with the keyboard open: redraw in the other theme.
        if (refreshAppearance()) sduiRenderer?.stateChanged()
    }

    /** Follow the system appearance (themeDark / themeLight, and the tree's
     *  appearance-gated rows) — or Keybot's Look (kb.look.force, sent only for
     *  someone who picked one), which holds it light or dark. True when it changed. */
    private fun refreshAppearance(): Boolean {
        val forced = (sduiConfig?.flags?.get("kb.look.force") as? String)?.takeIf { it == "light" || it == "dark" }
        val next = forced ?: if (
            (resources.configuration.uiMode and
                android.content.res.Configuration.UI_MODE_NIGHT_MASK) ==
                android.content.res.Configuration.UI_MODE_NIGHT_YES
        ) "dark" else "light"
        if (kbState.appearance == next) return false
        kbState.appearance = next
        return true
    }

    override fun onUpdateSelection(
        oldSelStart: Int, oldSelEnd: Int,
        newSelStart: Int, newSelEnd: Int,
        candidatesStart: Int, candidatesEnd: Int,
    ) {
        super.onUpdateSelection(oldSelStart, oldSelEnd, newSelStart, newSelEnd, candidatesStart, candidatesEnd)
        caretAt = newSelStart
        // A collapsed caret moving forward by no more than this keyboard just
        // typed is its own insert arriving. Anything else — a tap elsewhere, a
        // selection, a delete, the app clearing the field after a send — means
        // the tracked word may be wrong, so it is dropped and re-read once.
        val moved = newSelStart - oldSelStart
        val ours = newSelStart == newSelEnd && oldSelStart == oldSelEnd && moved in 1..unseenInserted
        if (ours) unseenInserted -= moved else { unseenInserted = 0; caretWord = null; lastInsertWasLetter = false }
        // After a letter or digit no editor reports a sentence start, so the
        // answer is known without asking it (as on iOS).
        if (ours && lastInsertWasLetter) applyAutoCap(false) else refreshAutoCap()
    }

    /** The caret as the editor last reported it; -1 until it has. */
    private var caretAt = -1

    override fun caretPosition(): Int = caretAt

    override fun onCaretMoved() {
        caretWord = null
        lastInsertWasLetter = false
        if (lastSwipe != null) { lastSwipe = null; kbState.suggestionKind = "" }
        lastCorrection = null
        suggestForCaretWord()
    }

    /**
     * Auto-capitalize by asking the InputConnection whether the next
     * character should be uppercased — Android's own text engine tells us
     * (based on TextView.CAP_MODE_SENTENCES + the surrounding punctuation).
     * The keyboard just observes; the field owner decides.
     */
    private fun refreshAutoCap() {
        // kb.autoCap.enabled: the server's kill switch for auto-capitalisation.
        if (!knobBool("kb.autoCap.enabled", true)) return
        // Caps lock is the user's explicit choice; auto-cap never touches it.
        if (kbState.capsLock) return
        val ic = currentInputConnection ?: return
        val info = currentInputEditorInfo ?: return
        val capMode = ic.getCursorCapsMode(info.inputType) and android.text.TextUtils.CAP_MODE_SENTENCES
        applyAutoCap(capMode != 0)
    }

    private fun applyAutoCap(shouldCap: Boolean) {
        if (!knobBool("kb.autoCap.enabled", true) || kbState.capsLock) return
        if (caps != shouldCap) {
            caps = shouldCap
            keyboard?.isShifted = caps
            keyboardView?.invalidateAllKeys()
            kbState.shift = caps
            sduiRenderer?.stateChanged()
        }
    }

    /**
     * Return-key label follows EditorInfo.imeOptions — same source iOS
     * reads via UITextInputTraits.returnKeyType. When the host requests a
     * specific action (search, send, done, next) we surface the localized
     * label from kbConfig.labels so translations flow through the backend.
     * Nothing hardcodes a language.
     */
    private fun refreshReturnKeyLabel(info: android.view.inputmethod.EditorInfo?) {
        val opts = info?.imeOptions ?: 0
        val action = opts and android.view.inputmethod.EditorInfo.IME_MASK_ACTION
        // What Return DOES here: the field's action, unless the field says
        // Enter must stay a newline (IME_FLAG_NO_ENTER_ACTION — every
        // multi-line editor sets it) or has no action at all.
        val noEnterAction = (opts and android.view.inputmethod.EditorInfo.IME_FLAG_NO_ENTER_ACTION) != 0
        kbState.returnAction = when (action) {
            android.view.inputmethod.EditorInfo.IME_ACTION_SEARCH,
            android.view.inputmethod.EditorInfo.IME_ACTION_SEND,
            android.view.inputmethod.EditorInfo.IME_ACTION_GO,
            android.view.inputmethod.EditorInfo.IME_ACTION_NEXT,
            android.view.inputmethod.EditorInfo.IME_ACTION_DONE,
            android.view.inputmethod.EditorInfo.IME_ACTION_PREVIOUS -> if (noEnterAction) 0 else action
            else -> 0
        }
        // …and what it SAYS: the server's label for that action.
        kbState.returnLabel = when (kbState.returnAction) {
            android.view.inputmethod.EditorInfo.IME_ACTION_SEARCH -> label("return.search", "Search")
            android.view.inputmethod.EditorInfo.IME_ACTION_SEND -> label("return.send", "Send")
            android.view.inputmethod.EditorInfo.IME_ACTION_GO -> label("return.go", "Go")
            android.view.inputmethod.EditorInfo.IME_ACTION_NEXT -> label("return.next", "Next")
            android.view.inputmethod.EditorInfo.IME_ACTION_DONE -> label("return.done", "Done")
            android.view.inputmethod.EditorInfo.IME_ACTION_PREVIOUS -> label("return.previous", "Previous")
            else -> label("return", "return")
        }

        // Does the globe key have anywhere to go?
        //
        // The SDUI tree gates GlobeKey on state.hasMultipleKeyboards, and
        // NOTHING on Android ever set it — so the condition read null, and the
        // globe never rendered at all. Its handler was fully written and simply
        // unreachable, which on a phone using gesture navigation (no nav bar,
        // so no system IME-switch button either) left a user with more than one
        // keyboard no way out of ours except the Settings app.
        kbState.hasMultipleKeyboards = runCatching {
            val imm = getSystemService(INPUT_METHOD_SERVICE)
                as? android.view.inputmethod.InputMethodManager
            (imm?.enabledInputMethodList?.size ?: 0) > 1
        }.getOrDefault(false)

        // Follow the system appearance. Read here rather than once at create:
        // the user can flip dark/light while the keyboard is open, and the IME
        // is not recreated for it.
        refreshAppearance()

        // A field that only takes numbers gets the number pad, not QWERTY.
        //
        // The field TELLS us this — inputType is how every other keyboard knows
        // to show a dialer for an OTP box or an amount. Making the user find
        // "123" for a field that cannot accept a letter is work we imposed.
        //
        // Leaving one restores letters, so the pad can never outlive the field
        // that asked for it.
        val inputType = info?.inputType ?: 0
        val cls = inputType and android.text.InputType.TYPE_MASK_CLASS
        val numericField = cls == android.text.InputType.TYPE_CLASS_NUMBER ||
            cls == android.text.InputType.TYPE_CLASS_PHONE

        // IS THIS A PASSWORD BOX?
        //
        // iOS hands secure fields to the system keyboard and a third-party one
        // never sees them. Android does not: an IME is given the password box
        // exactly like any other field. Everything this keyboard does to a
        // field is wrong there — autocorrect silently rewrites a password so
        // the login fails, and Refine and dictation read the field and POST it
        // to our server. The user typed it into a box with dots in it; they did
        // not mean to send it anywhere.
        //
        // All four password variations, across both classes that have one.
        val variation = inputType and android.text.InputType.TYPE_MASK_VARIATION
        kbState.secured = when (cls) {
            android.text.InputType.TYPE_CLASS_TEXT ->
                variation == android.text.InputType.TYPE_TEXT_VARIATION_PASSWORD ||
                variation == android.text.InputType.TYPE_TEXT_VARIATION_WEB_PASSWORD ||
                variation == android.text.InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD
            android.text.InputType.TYPE_CLASS_NUMBER ->
                variation == android.text.InputType.TYPE_NUMBER_VARIATION_PASSWORD
            else -> false
        }
        // DOES IT ASK NOT TO BE LEARNED FROM? An incognito browser tab (and any
        // field that sets IME_FLAG_NO_PERSONALIZED_LEARNING) is saying that what
        // is typed there is not to be kept or sent anywhere it need not go. So,
        // as for a password box, nothing around the caret goes with a dictation
        // or a Refine of one, and the field's kind and label are not sent. The
        // keys, dictation itself and Refine of the field (which the person asks
        // for) still work.
        kbState.unlearned = ((info?.imeOptions ?: 0) and
            android.view.inputmethod.EditorInfo.IME_FLAG_NO_PERSONALIZED_LEARNING) != 0
        if (numericField) {
            kbState.layoutId = "num"
        } else if (kbState.layoutId == "num") {
            // Back to the server's letter layer (kb.layer.lettersId).
            kbState.layoutId = knobString("kb.layer.lettersId", "en")
        }

        sduiRenderer?.stateChanged()
    }

    /**
     * What the focused field is, for the calls that write into it (refine and
     * transcribe-clean send it beside targetApp). targetApp says which app;
     * this says which box in it, so a dictated address lands as an address
     * and a search stays a query instead of becoming a sentence.
     *
     * A password box gets neither: the server is told nothing about it, as
     * nothing is sent from it (kbState.secured blocks that).
     */
    private fun refreshFieldInfo(info: EditorInfo?) {
        if (info == null || kbState.secured || kbState.unlearned) {
            fieldKind = null
            fieldLabel = null
            return
        }
        val kind = fieldKindOf(info)
        fieldKind = kind
        // What the field calls itself as the user sees it ("Search mail",
        // "Message", "Subject"): its hint, else its label. Capped here; the
        // server sanitises and caps it again. No kind, no label: fieldKindOf
        // is null for a password whatever kbState.secured says, and a field
        // that declares nothing (TYPE_NULL) seldom has a hint worth sending.
        val raw = if (kind == null) null else
            info.hintText?.toString()?.takeIf { it.isNotBlank() } ?: info.label?.toString()
        fieldLabel = raw?.replace(Regex("\\s+"), " ")?.trim()?.take(60)
            // take() must not leave half an emoji behind.
            ?.let { if (it.lastOrNull()?.isHighSurrogate() == true) it.dropLast(1) else it }
            ?.trimEnd()?.ifEmpty { null }
    }

    /**
     * EditorInfo → the server's fieldKind: search | url | email | number |
     * phone | name | address | message | text | longtext. Null for a password
     * and for a field that declares nothing (TYPE_NULL — terminals, games,
     * custom views), where a guess would be worse than no hint.
     */
    /** The device's UTC offset right now, in minutes (+ east of UTC), for the
     *  recent-dictations timing on the server. */
    private fun tzOffsetMinutes(): Int =
        java.util.TimeZone.getDefault().getOffset(System.currentTimeMillis()) / 60000

    private fun fieldKindOf(info: EditorInfo): String? {
        val type = info.inputType
        val variation = type and InputType.TYPE_MASK_VARIATION
        return when (type and InputType.TYPE_MASK_CLASS) {
            InputType.TYPE_CLASS_NUMBER ->
                if (variation == InputType.TYPE_NUMBER_VARIATION_PASSWORD) null else "number"
            InputType.TYPE_CLASS_PHONE -> "phone"
            // A date or a time goes in as digits.
            InputType.TYPE_CLASS_DATETIME -> "number"
            InputType.TYPE_CLASS_TEXT -> {
                val action = info.imeOptions and EditorInfo.IME_MASK_ACTION
                val multiLine = (type and (InputType.TYPE_TEXT_FLAG_MULTI_LINE or
                    InputType.TYPE_TEXT_FLAG_IME_MULTI_LINE)) != 0 ||
                    (info.imeOptions and EditorInfo.IME_FLAG_NO_ENTER_ACTION) != 0
                when {
                    variation == InputType.TYPE_TEXT_VARIATION_PASSWORD ||
                        variation == InputType.TYPE_TEXT_VARIATION_WEB_PASSWORD ||
                        variation == InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD -> null
                    // Return searches, so what goes in is a query, whatever the
                    // variation says — as iOS puts its web-search keyboard first.
                    action == EditorInfo.IME_ACTION_SEARCH -> "search"
                    variation == InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS ||
                        variation == InputType.TYPE_TEXT_VARIATION_WEB_EMAIL_ADDRESS -> "email"
                    // Includes the address bar, whose Return is Go.
                    variation == InputType.TYPE_TEXT_VARIATION_URI -> "url"
                    variation == InputType.TYPE_TEXT_VARIATION_PERSON_NAME -> "name"
                    variation == InputType.TYPE_TEXT_VARIATION_POSTAL_ADDRESS -> "address"
                    variation == InputType.TYPE_TEXT_VARIATION_SHORT_MESSAGE ||
                        variation == InputType.TYPE_TEXT_VARIATION_LONG_MESSAGE -> "message"
                    // A list filter is a search box by another name.
                    variation == InputType.TYPE_TEXT_VARIATION_FILTER -> "search"
                    // One line however the view is built; the label says Subject.
                    variation == InputType.TYPE_TEXT_VARIATION_EMAIL_SUBJECT -> "text"
                    multiLine -> "longtext"
                    else -> "text"
                }
            }
            else -> null
        }
    }

    // --- unused OnKeyboardActionListener members ----------------------------
    override fun onPress(primaryCode: Int) {}
    override fun onRelease(primaryCode: Int) {}
    override fun onText(text: CharSequence?) {}
    override fun swipeLeft() {}
    override fun swipeRight() {}
    override fun swipeDown() {}
    override fun swipeUp() {}

    // =======================================================================
    // KBHost — implementation the SDUIRenderer calls back into. Everything is
    // a thin adapter over existing methods so the fallback path continues to
    // reuse the same dictation/refine/status helpers.
    // =======================================================================
    override fun context(): Context = this

    override fun ic(): InputConnection? = currentInputConnection

    override fun startDictation() {
        if (kbConfig?.voice == false) {
            setStatus(label("voiceOff", "Voice is off."), actionable = true)
            return
        }
        // OUT OF WORDS — before the microphone opens, not after.
        //
        // Both paths below end in a request that would be refused, so the only
        // question is whether the user finds out before or after speaking. A
        // capture already running is left alone: stopping one mid-sentence to
        // sell something is worse than letting the words already said land.
        if (kbConfig?.wordsExhausted == true && !streaming && !recording && offline == null) {
            openAppForWords()
            return
        }
        if (offlineNow()) { startOffline(); return }
        // kb.mic.mode, as iOS reads it: "stream" is live dictation over the
        // socket, "local" is record → upload. iOS's default, "flow", and
        // "handoff" both exist because an iOS keyboard cannot open the
        // microphone and has the app record for it; this keyboard records
        // itself, so they — and anything unknown — keep the path the server's
        // features.liveVoice picks.
        when (knobString("kb.mic.mode", "flow").trim().lowercase()) {
            "stream" -> startStreaming()
            "local" -> startRecording()
            else -> if (kbConfig?.liveVoice == true) startStreaming() else startRecording()
        }
    }

    /**
     * Send them to the screen that explains it, instead of opening the mic.
     *
     * An IME is allowed to start an Activity, so unlike iOS this is a direct
     * hop rather than a tombstone the app picks up later. The destination is
     * named by the config, so it can move without a keyboard build.
     */
    private fun openAppForWords() {
        val screen = kbConfig?.quotaScreenId ?: "words_out"
        // kb.quota.status is the server's message for this moment; the label is
        // the fallback when it sends none.
        val message = knobString("kb.quota.status", "").ifBlank {
            label("words_out_status", "Out of free words — open X0 Bot to get more.")
        }
        setStatus(message, actionable = true, blocking = true)
        // If nothing opens there is nothing else to try, and the status line
        // above already says what happened. The keyboard stays usable for
        // typing, which is the right failure: a keyboard that cannot dictate is
        // still a keyboard.
        TulmiLinks.openOwn(this, TulmiLinks.appUrl(screen))
    }

    override fun stopDictation() {
        offline?.finish()
        if (streaming) stopStreaming()
        if (recording) stopAndTranscribe()
    }

    override fun runRefine() {
        if (kbConfig?.refine == false) {
            setStatus(label("refineOff", "Refine is off."), actionable = true)
            return
        }
        refineField()
    }

    override fun switchLayout(language: String?) {
        val target = language ?: return cycleLayout()
        kbState.layoutId = target
        sduiRenderer?.stateChanged()
    }

    override fun cycleLayout() {
        val layouts = sduiConfig?.layouts ?: return
        if (layouts.isEmpty()) return
        val idx = layouts.indexOfFirst { it.language == kbState.layoutId }
        val next = layouts[(idx + 1).coerceAtLeast(0) % layouts.size]
        kbState.layoutId = next.language
        sduiRenderer?.stateChanged()
    }

    /**
     * The tree's showLanguageMenu: the config's layouts to pick from, under the
     * server's "language" heading and ending in its "cancel" — the sheet iOS
     * shows for the same action. A config with no layouts has nothing to list,
     * so the system's keyboard picker stands in, as it always did here.
     */
    override fun showLanguageMenu() {
        val layouts = sduiConfig?.layouts.orEmpty()
        val anchor = rootView
        if (layouts.isEmpty() || anchor == null) {
            showInputMethodPickerSafely()
            return
        }
        try {
            val popup = PopupMenu(this, anchor)
            popup.menu.add(0, android.view.Menu.NONE, 0, label("language", "Language")).isEnabled = false
            layouts.forEachIndexed { i, l ->
                val title = l.displayName?.takeIf { it.isNotBlank() } ?: l.language
                popup.menu.add(0, i + 1, i + 1, if (l.language == kbState.layoutId) "$title \u2713" else title)
            }
            popup.menu.add(0, layouts.size + 1, layouts.size + 1, label("cancel", "Cancel"))
            popup.setOnMenuItemClickListener { item ->
                layouts.getOrNull(item.itemId - 1)?.let { switchLayout(it.language) }
                true
            }
            popup.show()
        } catch (t: Throwable) {
            showInputMethodPickerSafely()
        }
    }

    private fun showInputMethodPickerSafely() {
        try {
            (getSystemService(Context.INPUT_METHOD_SERVICE) as? InputMethodManager)?.showInputMethodPicker()
        } catch (_: Throwable) {}
    }

    override fun state(): KBState = kbState

    override fun config(): KBConfig =
        sduiConfig ?: throw IllegalStateException("SDUI config not loaded")

    override fun rootView(): View? = rootView

    override fun onStateChanged() {
        sduiRenderer?.stateChanged()
    }
}
