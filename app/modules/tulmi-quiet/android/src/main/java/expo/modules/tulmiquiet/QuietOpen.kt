package expo.modules.tulmiquiet

import android.app.Activity
import android.graphics.Rect
import android.view.View

/** OPENING AN APP FROM X0'S OWN LIST: the person's rules first, then the app. No permission is needed for any of this. */
internal object QuietOpen {
  /** The last app opened here that time was taken for, and when: how time is counted without usage access. */
  private var last: Pair<String, Long>? = null

  fun open(a: Activity, id: String, from: View?) {
    val pkg = QuietApps.pkg(id) ?: return
    if (QuietGuard.verdict(a, pkg) is Verdict.Open) launch(a, id, from) else QuietGateActivity.show(a, pkg, id)
  }

  fun launch(a: Activity, id: String, from: View?): Boolean {
    val at = from?.let { v -> IntArray(2).let { v.getLocationOnScreen(it); Rect(it[0], it[1], it[0] + v.width, it[1] + v.height) } }
    QuietApps.pkg(id)?.let { last = it to System.currentTimeMillis() }
    return QuietApps.open(a, id, at)
  }

  /** Home again. With usage access the guard has counted already; without it, the whole time away is the app's. */
  fun back(a: Activity) {
    val (pkg, at) = last ?: return
    last = null
    if (QuietPhone.seesUse(a) || QuietStore.state(a).sessions[pkg] == null) return
    val now = System.currentTimeMillis()
    QuietStore.editState(a) { QuietRules.spend(it, pkg, now - at, now) }
  }
}
