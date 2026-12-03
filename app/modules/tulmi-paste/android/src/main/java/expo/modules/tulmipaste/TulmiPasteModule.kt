package expo.modules.tulmipaste

import android.app.Activity
import android.content.Context
import android.net.Uri
import android.view.inputmethod.InputMethodManager
import android.webkit.MimeTypeMap
import android.widget.EditText
import androidx.core.view.ContentInfoCompat
import androidx.core.view.OnReceiveContentListener
import androidx.core.view.ViewCompat
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.lang.ref.WeakReference
import java.util.UUID
import java.util.concurrent.Executors

/**
 * A CHAT BOX'S OWN PASTE TAKES A PICTURE (TAILZU-BACKEND docs/copy-paste.md "The phone").
 *
 * React Native's text box pastes a copied picture as nothing (or as its content:// address). Here the box that has the
 * keyboard and takes pictures (JavaScript arms it on focus: src/sdui/components/pasteKey.tsx) is given a receiver for
 * pictures and videos (ViewCompat.setOnReceiveContentListener): the long press's Paste, and the keyboard's own picture,
 * GIF and clipboard keys, hand them over as content; each is copied into the app's cache and goes to JavaScript as a file
 * ("onPasted": { files: [{ uri, name, mime, size }] }), which puts it on the message as a picked photo goes. Words are
 * handed back untouched, so they paste as they always did.
 *
 * Nothing is read unasked: the receiver only ever sees what the person chose to paste into that box.
 */
class TulmiPasteModule : Module() {
  private var box: WeakReference<EditText>? = null
  private val io = Executors.newSingleThreadExecutor()

  override fun definition() = ModuleDefinition {
    Name("TulmiPaste")
    Events("onPasted")

    /** true: the box that has the keyboard now takes a pasted picture. false: it let go (kept if it still has focus). */
    Function("armPaste") { on: Boolean ->
      val activity = appContext.currentActivity
      activity?.runOnUiThread { arm(activity, on) }
      activity != null
    }

    OnDestroy { io.shutdown() }
  }

  private fun arm(activity: Activity, on: Boolean) {
    val was = box?.get()
    if (!on) {
      if (was != null && !was.hasFocus()) {
        ViewCompat.setOnReceiveContentListener(was, null, null)
        box = null
      }
      return
    }
    val v = activity.currentFocus as? EditText ?: return
    if (was === v) return
    if (was != null) ViewCompat.setOnReceiveContentListener(was, null, null)
    ViewCompat.setOnReceiveContentListener(v, MIME, receiver)
    box = WeakReference(v)
    // The keyboard reads what a box takes when it connects, which was before this: it is told again, so its own picture,
    // GIF and clipboard keys can put a picture in.
    (activity.getSystemService(Context.INPUT_METHOD_SERVICE) as? InputMethodManager)?.restartInput(v)
  }

  /**
   * Pictures and videos are taken; everything else goes back to the box. An item with words of its own (rich text with a
   * picture in it) stays words, as on iOS and in the window.
   */
  private val receiver = OnReceiveContentListener { view, payload ->
    val ctx = view.context.applicationContext
    val split = payload.partition { item -> item.text.isNullOrBlank() && item.uri?.let { isMedia(ctx, it) } == true }
    val media: ContentInfoCompat? = split.first
    if (media != null) take(ctx, media)
    split.second
  }

  private fun isMedia(ctx: Context, uri: Uri): Boolean {
    val mime = try { ctx.contentResolver.getType(uri) } catch (e: Exception) { null } ?: return false
    return mime.startsWith("image/") || mime.startsWith("video/")
  }

  private fun take(ctx: Context, media: ContentInfoCompat) {
    val clip = media.clip
    val uris = (0 until minOf(clip.itemCount, MOST)).mapNotNull { clip.getItemAt(it).uri }
    if (uris.isEmpty()) return
    io.execute {
      val dir = File(ctx.cacheDir, "tz-paste/" + UUID.randomUUID().toString()).apply { mkdirs() }
      val files = uris.mapIndexedNotNull { i, uri -> copy(ctx, dir, uri, i, uris.size) }
      // `media` is held until the copies are made: a keyboard's picture is readable only while what it handed over lives.
      if (files.isNotEmpty() && media.clip.itemCount > 0) sendEvent("onPasted", mapOf("files" to files))
    }
  }

  private fun copy(ctx: Context, dir: File, uri: Uri, i: Int, of: Int): Map<String, Any>? = try {
    val cr = ctx.contentResolver
    val mime = cr.getType(uri) ?: "image/jpeg"
    val video = mime.startsWith("video/")
    val ext = MimeTypeMap.getSingleton().getExtensionFromMimeType(mime) ?: if (video) "mp4" else "jpg"
    val stem = if (video) "Pasted video" else "Pasted picture"
    val name = if (of > 1) "$stem ${i + 1}.$ext" else "$stem.$ext"
    val out = File(dir, name)
    val copied = cr.openInputStream(uri)?.use { input -> out.outputStream().use { input.copyTo(it) } } ?: 0L
    if (copied <= 0L) null
    else mapOf("uri" to Uri.fromFile(out).toString(), "name" to name, "mime" to mime, "size" to out.length().toDouble())
  } catch (e: Exception) {
    null
  }

  companion object {
    /** What the box says it takes, for the keyboard. */
    private val MIME = arrayOf("image/*", "video/*")
    /** The most files one paste puts on a message (the ask door takes 8). */
    private const val MOST = 8
  }
}
