package expo.modules.tulmiquiet

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.util.AtomicFile
import java.io.File
import java.util.concurrent.CopyOnWriteArraySet
import java.util.concurrent.Executors

/**
 * WHERE IT IS KEPT: three small files on this phone, in the folder Android never backs up or copies to a new phone. Nothing here is
 * sent anywhere, and JavaScript never sees any of it. Only the quiet process reads and writes them (QuietPhone.PROCESS), so there
 * is one copy in memory and no two writers.
 */
internal object QuietStore {
  private val main = Handler(Looper.getMainLooper())
  private val disk = Executors.newSingleThreadExecutor()
  private val watchers = CopyOnWriteArraySet<() -> Unit>()

  private var docNow: QuietDoc? = null
  private var stateNow: QuietState? = null
  private var heldNow: List<Held>? = null

  @Synchronized fun doc(c: Context): QuietDoc = docNow ?: QuietDoc.parse(read(c, DOC)).also { docNow = it }
  @Synchronized fun state(c: Context): QuietState = stateNow ?: QuietState.parse(read(c, STATE)).also { stateNow = it }
  @Synchronized fun held(c: Context): List<Held> = heldNow ?: QuietHold.fresh(QuietHold.parse(read(c, HELD)), System.currentTimeMillis()).also { heldNow = it }

  fun edit(c: Context, change: (QuietDoc) -> QuietDoc) {
    val next = synchronized(this) {
      val was = doc(c)
      change(was).also { docNow = it }.takeIf { it != was }
    } ?: return
    write(c, DOC, next.toJson().toString())
    tell()
  }

  /** Not announced: it changes every second while an app is open, and nothing draws from it. */
  fun editState(c: Context, save: Boolean = true, change: (QuietState) -> QuietState) {
    val next = synchronized(this) { change(state(c)).also { stateNow = it } }
    if (save) write(c, STATE, next.toJson().toString())
  }

  fun editHeld(c: Context, change: (List<Held>) -> List<Held>) {
    val next = synchronized(this) {
      val was = held(c)
      change(was).also { heldNow = it }.takeIf { it != was }
    } ?: return
    write(c, HELD, QuietHold.toJson(next).toString())
    tell()
  }

  /** Called on the main thread after the document or the waiting notifications change. */
  fun watch(w: () -> Unit) { watchers.add(w) }
  fun unwatch(w: () -> Unit) { watchers.remove(w) }
  private fun tell() { main.post { watchers.forEach { it() } } }

  private fun file(c: Context, name: String) = AtomicFile(File(File(c.applicationContext.noBackupFilesDir, "quiet").apply { mkdirs() }, name))

  private fun read(c: Context, name: String): String? = try { String(file(c, name).readFully()) } catch (_: Exception) { null }

  private fun write(c: Context, name: String, text: String) {
    val f = file(c, name)
    disk.execute {
      var out: java.io.FileOutputStream? = null
      try {
        out = f.startWrite()
        out.write(text.toByteArray())
        f.finishWrite(out)
      } catch (_: Exception) {
        // A full disk: what is in memory still holds until the next write.
        out?.let { f.failWrite(it) }
      }
    }
  }

  private const val DOC = "doc.json"
  private const val STATE = "state.json"
  private const val HELD = "held.json"
}
