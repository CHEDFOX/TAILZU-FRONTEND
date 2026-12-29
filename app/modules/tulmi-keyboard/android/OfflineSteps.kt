package com.tulmi.app.keyboard

/**
 * What to do with what the phone's own speech recognition says, for dictation
 * with no internet ([TulmiOffline]). Plain Kotlin, nothing of Android's, so
 * tools/android-compile/test.sh can run it.
 */
object OfflineSteps {
    /** How a dictation ended. */
    enum class End {
        /** Something was written, or the person stopped it. */
        DONE,
        /** Nothing was heard. */
        NO_WORDS,
        /** The phone has not downloaded this language for its voice typing. */
        NO_LANGUAGE,
        FAILED,
    }

    sealed class Step {
        data class Stop(val how: End) : Step()
        data class Again(val afterMs: Long) : Step()
    }

    // android.speech.SpeechRecognizer's own numbers.
    const val NO_MATCH = 7
    const val SPEECH_TIMEOUT = 6
    const val BUSY = 8
    const val LANGUAGE_NOT_SUPPORTED = 12
    const val LANGUAGE_UNAVAILABLE = 13

    /** The recognizer stops at every pause; the person stops when they tap. Until then it listens again. */
    fun afterWords(last: Boolean, wrote: Boolean): Step =
        if (last) Step.Stop(if (wrote) End.DONE else End.NO_WORDS) else Step.Again(50)

    fun afterError(code: Int, last: Boolean, wrote: Boolean, quiet: Int, busy: Int): Step = when (code) {
        LANGUAGE_NOT_SUPPORTED, LANGUAGE_UNAVAILABLE -> Step.Stop(End.NO_LANGUAGE)
        // Silence. Once is a person thinking; twice in a row, and they have put the phone down.
        NO_MATCH, SPEECH_TIMEOUT ->
            if (last || quiet >= 2) Step.Stop(if (wrote) End.DONE else End.NO_WORDS) else Step.Again(50)
        BUSY -> if (!last && busy <= 3) Step.Again(250) else Step.Stop(if (wrote) End.DONE else End.FAILED)
        else -> Step.Stop(if (wrote) End.DONE else End.FAILED)
    }

    /** Languages of India: said there, whatever the phone's own country. */
    private val INDIA = setOf("hi", "bn", "te", "mr", "ta", "gu", "kn", "ml", "pa", "or", "as", "ur", "ne", "sa", "sd", "ks", "kok", "mai", "mni", "brx", "doi", "sat")

    /**
     * The language to listen for: the one picked for dictation; on "auto", the
     * one whose keys are up when they are an Indian language's, else the
     * phone's own. With a country, as a recognizer needs one.
     */
    fun language(picked: String, layout: String?, phone: String): String {
        fun clean(s: String?) = s.orEmpty().trim().replace('_', '-')
        val mine = clean(phone).ifEmpty { "en-US" }
        // The numbers and symbols pages are layouts too: only one that is a language counts.
        val keys = clean(layout).takeIf { it.substringBefore('-').lowercase() in INDIA }
        val tag = clean(picked).takeIf { it.isNotEmpty() && !it.equals("auto", ignoreCase = true) } ?: keys ?: mine
        if (tag.contains('-')) return tag
        val lang = tag.lowercase()
        val country = Regex("-([A-Z]{2})(?:-|$)").find(mine)?.groupValues?.get(1)
        return when {
            lang == mine.substringBefore('-').lowercase() && country != null -> "$lang-$country"
            lang in INDIA -> "$lang-IN"
            lang == "en" -> if (country == "IN") "en-IN" else "en-US"
            else -> lang
        }
    }

    /**
     * What was said, ready to go in after [before]: a space where one is
     * needed, a capital where a sentence begins, and the stop its language
     * ends one with. A recognizer that writes its own is left as it is.
     */
    fun sentence(before: String, said: String, language: String): String {
        val t = said.trim()
        if (t.isEmpty()) return ""
        val ahead = before.trimEnd(' ')
        val opens = ahead.isEmpty() || ahead.last() in ".?!।…\n"
        val gap = if (before.isEmpty() || before.last().isWhitespace()) "" else " "
        val text = if (opens) t.replaceFirstChar { it.uppercaseChar() } else t
        val stop = if (t.last() in ".?!।…,;:") "" else if (language.lowercase().startsWith("hi")) "।" else "."
        return gap + text + stop
    }

    /** 16-bit samples of several channels as one. */
    fun mono(pcm: ByteArray, channels: Int): ByteArray {
        if (channels <= 1) return pcm
        val frame = channels * 2
        val out = ByteArray(pcm.size / frame * 2)
        for (f in 0 until pcm.size / frame) {
            var sum = 0
            for (c in 0 until channels) {
                val at = f * frame + c * 2
                sum += (pcm[at].toInt() and 0xff) or (pcm[at + 1].toInt() shl 8)
            }
            val v = sum / channels
            out[f * 2] = v.toByte()
            out[f * 2 + 1] = (v shr 8).toByte()
        }
        return out
    }
}
