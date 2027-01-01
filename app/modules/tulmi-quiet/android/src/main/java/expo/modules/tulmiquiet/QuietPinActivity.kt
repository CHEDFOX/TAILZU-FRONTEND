package expo.modules.tulmiquiet

import android.app.Activity
import android.content.pm.LauncherApps
import android.os.Build
import android.os.Bundle
import android.os.Process
import android.os.UserManager

/** Another app's "Add to home screen" (a website, a chat): its name, and yes or no. On yes it is a word on the front. */
class QuietPinActivity : Activity() {
  override fun onCreate(state: Bundle?) {
    super.onCreate(state)
    val ask = if (Build.VERSION.SDK_INT >= 26) getSystemService(LauncherApps::class.java)?.getPinItemRequest(intent) else null
    val s = if (Build.VERSION.SDK_INT >= 26 && ask?.requestType == LauncherApps.PinItemRequest.REQUEST_TYPE_SHORTCUT) ask.shortcutInfo else null
    if (Build.VERSION.SDK_INT < 26 || ask == null || s == null || !ask.isValid) { finish(); return }
    val kit = QuietKit(this, QuietStore.doc(this).look)
    val label = (s.shortLabel ?: s.longLabel ?: s.`package`).toString()
    val full = QuietStore.doc(this).favs.size >= QuietDoc.MAX_FAVS
    val sheet = QuietSheet(kit).title(label)
    if (full) sheet.note("The front is full. Take something off it first.").button("OK") { }
    else sheet.note("Put it on your home screen?").button("Put it there") {
      val user = s.userHandle
      val tail = if (user == Process.myUserHandle()) "" else "#${getSystemService(UserManager::class.java).getSerialNumberForUser(user)}"
      if (ask.accept()) QuietStore.edit(this) { d ->
        val fav = Fav("${QuietApps.SHORTCUT}${s.`package`}/${s.id}$tail", label)
        d.copy(favs = (d.favs.filter { it.id != fav.id } + fav).take(QuietDoc.MAX_FAVS))
      }
    }.link("Not now")
    sheet.onClose { finish() }.show()
  }
}
