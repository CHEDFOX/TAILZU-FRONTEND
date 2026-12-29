package com.tulmi.app.keyboard

import android.content.Context
import android.content.Intent
import android.media.AudioFormat
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.ParcelFileDescriptor
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import java.io.ByteArrayOutputStream
import java.io.File
import java.util.Locale

/**
 * DICTATION WITH NO INTERNET, written by the phone's own speech recognition.
 *
 * X0's server writes far better, so it is used whenever it can be reached.
 * Two moments are this file's:
 *
 *   LISTENING   the mic is tapped and the phone has no network ([away]): the
 *               recognizer listens itself, and each thing said lands as a
 *               sentence when the person pauses.
 *   READING     they spoke, and the recording could not be sent: it is read
 *               here instead of being thrown away (Android 13 and up, and only
 *               by the recognizer that runs on the phone itself, since there
 *               may be a network after all).
 *
 * The words are plain: no tone, no repair. The languages are the ones the
 * phone has downloaded for its own voice typing. Everything here runs on the
 * main thread, as SpeechRecognizer asks, except decoding a recording.
 *
 * What to do with each answer is [OfflineSteps]'s, which knows nothing of
 * Android and is tested on its own (tools/android-compile/test.sh).
 */
class TulmiOffline private constructor(
    private val context: Context,
    private val language: String,
    /** A recording to read (16-bit mono samples and their rate), or null to listen. */
    private val sound: Sound?,
    private val onLevel: (Float) -> Unit,
    /** One thing said, as the recognizer wrote it. */
    private val onText: (String) -> Unit,
    /** Over, once: how it ended. Nothing comes after it. */
    private val onEnd: (OfflineSteps.End) -> Unit,
) : RecognitionListener {
    class Sound(val pcm: ByteArray, val rate: Int)

    private val main = Handler(Looper.getMainLooper())
    private var recognizer: SpeechRecognizer? = null
    private var pipe: ParcelFileDescriptor? = null
    private var finishing = false
    /** Between two sessions: there is nothing listening to stop. */
    private var resting = false
    private var over = false
    private var wrote = false
    private var quiet = 0
    private var busy = 0
    private val giveUp = Runnable {
        end(if (wrote) OfflineSteps.End.DONE else if (finishing) OfflineSteps.End.NO_WORDS else OfflineSteps.End.FAILED)
    }

    private fun start(): Boolean = try {
        val r = create(context, onDeviceOnly = sound != null)
        recognizer = r
        r.setRecognitionListener(this)
        listen()
        if (sound != null) {
            val seconds = sound.pcm.size / 2 / sound.rate.coerceAtLeast(1)
            main.postDelayed(giveUp, knobLong("kb.offline.readTimeoutMs", 15000L) + seconds * 1000L)
        }
        true
    } catch (_: Exception) {
        close()
        false
    }

    private fun listen() {
        val i = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE, language)
            .putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, context.packageName)
            .putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true)
        if (Build.VERSION.SDK_INT >= 33) {
            // Its own full stops and capitals, where it can.
            i.putExtra(RecognizerIntent.EXTRA_ENABLE_FORMATTING, RecognizerIntent.FORMATTING_OPTIMIZE_QUALITY)
            if (sound != null) {
                i.putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE, feed(sound))
                    .putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_CHANNEL_COUNT, 1)
                    .putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_ENCODING, AudioFormat.ENCODING_PCM_16BIT)
                    .putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_SAMPLING_RATE, sound.rate)
                    // To the end of the recording, past its pauses.
                    .putExtra(RecognizerIntent.EXTRA_SEGMENTED_SESSION, RecognizerIntent.EXTRA_AUDIO_SOURCE)
            }
        }
        recognizer?.startListening(i)
    }

    /** The recording down a pipe, which the recognizer reads as it goes. */
    private fun feed(s: Sound): ParcelFileDescriptor {
        val (read, write) = ParcelFileDescriptor.createPipe()
        pipe = read
        Thread {
            // A recognizer that stops reading early closes its end: nothing is left to do.
            try { ParcelFileDescriptor.AutoCloseOutputStream(write).use { it.write(s.pcm) } } catch (_: Exception) {}
        }.start()
        return read
    }

    /** The person tapped the mic again: what was said last still comes. */
    fun finish() {
        if (over || finishing) return
        finishing = true
        if (resting) { giveUp.run(); return }
        try { recognizer?.stopListening() } catch (_: Exception) {}
        main.postDelayed(giveUp, knobLong("kb.offline.finishMs", 3000L))
    }

    /** Thrown away: the keyboard is going. Nothing more is said. */
    fun cancel() {
        over = true
        close()
    }

    private fun end(how: OfflineSteps.End) {
        if (over) return
        over = true
        close()
        onEnd(how)
    }

    private fun close() {
        main.removeCallbacksAndMessages(null)
        val r = recognizer
        recognizer = null
        try { r?.cancel() } catch (_: Exception) {}
        try { r?.destroy() } catch (_: Exception) {}
        try { pipe?.close() } catch (_: Exception) {}
        pipe = null
    }

    private fun take(results: Bundle?) {
        val said = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()?.trim().orEmpty()
        if (said.isEmpty()) return
        wrote = true
        quiet = 0
        busy = 0
        onText(said)
    }

    private fun act(step: OfflineSteps.Step) {
        when (step) {
            is OfflineSteps.Step.Stop -> end(step.how)
            // Its last session has to be let go first: asked again at once, it answers that it is busy.
            is OfflineSteps.Step.Again -> {
                resting = true
                main.postDelayed({
                    resting = false
                    if (!over) try { listen() } catch (_: Exception) { end(OfflineSteps.End.FAILED) }
                }, step.afterMs)
            }
        }
    }

    // --- RecognitionListener --------------------------------------------------

    override fun onResults(results: Bundle?) {
        if (over) return
        take(results)
        act(OfflineSteps.afterWords(finishing || sound != null, wrote))
    }

    override fun onSegmentResults(segmentResults: Bundle) { if (!over) take(segmentResults) }
    override fun onEndOfSegmentedSession() { if (!over) act(OfflineSteps.afterWords(true, wrote)) }

    override fun onError(error: Int) {
        if (over) return
        if (error == SpeechRecognizer.ERROR_NO_MATCH || error == SpeechRecognizer.ERROR_SPEECH_TIMEOUT) quiet++
        if (error == SpeechRecognizer.ERROR_RECOGNIZER_BUSY) busy++
        act(OfflineSteps.afterError(error, finishing || sound != null, wrote, quiet, busy))
    }

    /** The recognizer's level is in decibels, about -2 for a quiet room to 10 for a voice. */
    override fun onRmsChanged(rmsdB: Float) { if (!over) onLevel(((rmsdB + 2f) / 12f).coerceIn(0f, 1f)) }
    override fun onReadyForSpeech(params: Bundle?) {}
    override fun onBeginningOfSpeech() {}
    override fun onBufferReceived(buffer: ByteArray?) {}
    override fun onEndOfSpeech() {}
    override fun onPartialResults(partialResults: Bundle?) {}
    override fun onEvent(eventType: Int, params: Bundle?) {}

    companion object {
        /** This phone has no network at all. One that has, and cannot reach the server, is only found out by trying. */
        fun away(context: Context): Boolean = try {
            val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
            val caps = cm.activeNetwork?.let { cm.getNetworkCapabilities(it) }
            caps == null || !caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
        } catch (_: Exception) { false }

        private fun onDevice(context: Context): Boolean =
            Build.VERSION.SDK_INT >= 31 && SpeechRecognizer.isOnDeviceRecognitionAvailable(context)

        private fun create(context: Context, onDeviceOnly: Boolean): SpeechRecognizer =
            if (onDevice(context) && Build.VERSION.SDK_INT >= 31) SpeechRecognizer.createOnDeviceSpeechRecognizer(context)
            else if (onDeviceOnly) throw IllegalStateException("no recognizer on this phone")
            else SpeechRecognizer.createSpeechRecognizer(context)

        fun canListen(context: Context): Boolean =
            knobBool("kb.offline.enabled", true) && try {
                onDevice(context) || SpeechRecognizer.isRecognitionAvailable(context)
            } catch (_: Exception) { false }

        fun canRead(context: Context): Boolean =
            knobBool("kb.offline.enabled", true) && Build.VERSION.SDK_INT >= 33 && try { onDevice(context) } catch (_: Exception) { false }

        /** The language to listen for, from the one picked for dictation, the keys on screen and the phone's own. */
        fun language(picked: String, layout: String?): String =
            OfflineSteps.language(picked, layout, Locale.getDefault().toLanguageTag())

        /** Listen now. Null when the recognizer would not start. */
        fun listen(
            context: Context, language: String,
            onLevel: (Float) -> Unit, onText: (String) -> Unit, onEnd: (OfflineSteps.End) -> Unit,
        ): TulmiOffline? = TulmiOffline(context, language, null, onLevel, onText, onEnd).takeIf { it.start() }

        /** Read a recording that could not be sent: what was said in it, a sentence a pause, or null when it could not be read. */
        fun read(context: Context, sound: Sound, language: String, onDone: (List<String>?) -> Unit) {
            val said = mutableListOf<String>()
            val r = TulmiOffline(context, language, sound, {}, { said.add(it) }, { onDone(said.takeIf { s -> s.isNotEmpty() }) })
            if (!r.start()) onDone(null)
        }

        /** The recorder's file as samples. Off the main thread. */
        fun samples(file: File): Sound? {
            val ex = MediaExtractor()
            var codec: MediaCodec? = null
            try {
                ex.setDataSource(file.absolutePath)
                val track = (0 until ex.trackCount).firstOrNull {
                    ex.getTrackFormat(it).getString(MediaFormat.KEY_MIME)?.startsWith("audio/") == true
                } ?: return null
                ex.selectTrack(track)
                val format = ex.getTrackFormat(track)
                val c = MediaCodec.createDecoderByType(format.getString(MediaFormat.KEY_MIME) ?: return null)
                codec = c
                c.configure(format, null, null, 0)
                c.start()
                val out = ByteArrayOutputStream()
                var rate = format.getInteger(MediaFormat.KEY_SAMPLE_RATE)
                var channels = format.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
                val info = MediaCodec.BufferInfo()
                var fed = false
                // A decoder that stops answering is given up on, not waited for.
                val until = System.currentTimeMillis() + knobLong("kb.offline.decodeMs", 20000L)
                while (System.currentTimeMillis() < until) {
                    if (!fed) {
                        val at = c.dequeueInputBuffer(10000)
                        if (at >= 0) {
                            val n = c.getInputBuffer(at)?.let { ex.readSampleData(it, 0) } ?: -1
                            fed = n < 0
                            c.queueInputBuffer(at, 0, n.coerceAtLeast(0), if (fed) 0 else ex.sampleTime, if (fed) MediaCodec.BUFFER_FLAG_END_OF_STREAM else 0)
                            if (!fed) ex.advance()
                        }
                    }
                    val at = c.dequeueOutputBuffer(info, 10000)
                    if (at == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
                        rate = c.outputFormat.getInteger(MediaFormat.KEY_SAMPLE_RATE)
                        channels = c.outputFormat.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
                    } else if (at >= 0) {
                        val bytes = ByteArray(info.size)
                        c.getOutputBuffer(at)?.apply { position(info.offset); get(bytes) }
                        c.releaseOutputBuffer(at, false)
                        out.write(bytes)
                        if (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) {
                            return Sound(OfflineSteps.mono(out.toByteArray(), channels), rate)
                        }
                    }
                }
                return null
            } catch (_: Exception) {
                return null
            } finally {
                try { codec?.stop() } catch (_: Exception) {}
                try { codec?.release() } catch (_: Exception) {}
                ex.release()
            }
        }
    }
}
