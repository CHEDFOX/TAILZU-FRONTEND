// What the Android keyboard does with what the phone's own speech recognition says (OfflineSteps.kt), run by test.sh.
import com.tulmi.app.keyboard.OfflineSteps
import com.tulmi.app.keyboard.OfflineSteps.End
import com.tulmi.app.keyboard.OfflineSteps.Step
import kotlin.system.exitProcess

private var failed = 0

private fun same(what: String, got: Any?, want: Any?) {
    if (got == want) return
    failed++
    println("not ok: $what\n    got:  $got\n    want: $want")
}

private fun shorts(vararg v: Int) = ByteArray(v.size * 2) { i -> (v[i / 2] shr (if (i % 2 == 0) 0 else 8)).toByte() }.toList()

fun main() {
    // --- when to go on listening ---
    same("a pause is not the end", OfflineSteps.afterWords(last = false, wrote = true), Step.Again(50))
    same("the mic tapped again is", OfflineSteps.afterWords(last = true, wrote = true), Step.Stop(End.DONE))
    fun err(code: Int, last: Boolean = false, wrote: Boolean = true, quiet: Int = 0, busy: Int = 0) =
        OfflineSteps.afterError(code, last, wrote, quiet, busy)
    same("thinking, once", err(OfflineSteps.SPEECH_TIMEOUT, quiet = 1), Step.Again(50))
    same("silent twice in a row: over, and what was written stands", err(OfflineSteps.NO_MATCH, quiet = 2), Step.Stop(End.DONE))
    same("nothing said at all", err(OfflineSteps.NO_MATCH, wrote = false, quiet = 2), Step.Stop(End.NO_WORDS))
    same("stopped before a word", err(OfflineSteps.NO_MATCH, last = true, wrote = false, quiet = 1), Step.Stop(End.NO_WORDS))
    same("its language is not on the phone", err(OfflineSteps.LANGUAGE_UNAVAILABLE, wrote = false), Step.Stop(End.NO_LANGUAGE))
    same("busy: a moment, then again", err(OfflineSteps.BUSY, busy = 1), Step.Again(250))
    same("busy for good", err(OfflineSteps.BUSY, wrote = false, busy = 4), Step.Stop(End.FAILED))
    same("anything else ends it", err(5, wrote = false), Step.Stop(End.FAILED))

    // --- the language ---
    same("the one picked", OfflineSteps.language("ta", "hi", "en-US"), "ta-IN")
    same("picked whole", OfflineSteps.language("pt-BR", null, "en-US"), "pt-BR")
    same("Hindi keys up", OfflineSteps.language("auto", "hi", "en-US"), "hi-IN")
    same("English keys: the phone's own", OfflineSteps.language("auto", "en", "hi-IN"), "hi-IN")
    same("the numbers page is no language", OfflineSteps.language("auto", "sym", "en-IN"), "en-IN")
    same("nor is this one", OfflineSteps.language("", "123", "fr-FR"), "fr-FR")
    same("English picked in India", OfflineSteps.language("en", null, "hi-IN"), "en-IN")
    same("English picked elsewhere", OfflineSteps.language("en", null, "fr-FR"), "en-US")
    same("with a script in the phone's tag", OfflineSteps.language("sr", null, "sr-Latn-RS"), "sr-RS")
    same("no country known", OfflineSteps.language("sv", null, "en-US"), "sv")

    // --- the words ---
    same("an empty box", OfflineSteps.sentence("", "i am late", "en-IN"), "I am late.")
    same("after a sentence", OfflineSteps.sentence("s.", "call me", "en-IN"), " Call me.")
    same("in the middle of one", OfflineSteps.sentence("nd", "then we left", "en-IN"), " then we left.")
    same("a space already there", OfflineSteps.sentence("d ", "then", "en-IN"), "then.")
    same("a new line", OfflineSteps.sentence(".\n", "then", "en-IN"), "Then.")
    same("its own stops are kept", OfflineSteps.sentence("", "Are you there?", "en-IN"), "Are you there?")
    same("Hindi's stop", OfflineSteps.sentence("।", "मैं आ रहा हूँ", "hi-IN"), " मैं आ रहा हूँ।")
    same("nothing", OfflineSteps.sentence("a", "  ", "en-IN"), "")

    // --- the sound ---
    same("two channels as one", OfflineSteps.mono(shorts(100, 300, -100, -300, 32767, 32767, -32768, -32768).toByteArray(), 2).toList(), shorts(200, -200, 32767, -32768))
    same("one stays as it is", OfflineSteps.mono(shorts(5, -5).toByteArray(), 1).toList(), shorts(5, -5))

    println(if (failed == 0) "offline steps: ok" else "offline steps: $failed not ok")
    exitProcess(if (failed == 0) 0 else 1)
}
