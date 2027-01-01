package expo.modules.tulmiquiet

import android.content.Context
import android.content.Intent
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * THE APP'S ONE DOOR TO THE QUIET PHONE. JavaScript can ask whether this build and this phone can have it, whether it is on, and
 * open its own screens. Nothing about the person's apps, rules, time or notifications crosses over: there is no function for it.
 */
class TulmiQuietModule : Module() {
  private val c: Context? get() = appContext.reactContext

  override fun definition() = ModuleDefinition {
    Name("TulmiQuiet")

    /** "unavailable": this build or this phone cannot. "on": it is the phone's home screen now. */
    Function("quietState") { c?.let { if (!QuietPhone.built(it)) "unavailable" else if (QuietPhone.on(it)) "on" else "off" } ?: "unavailable" }

    /** Its own screen: what it is and the one button, or the settings once it is on. */
    Function("quietOpen") {
      val ctx = c
      if (ctx == null || !QuietPhone.built(ctx)) false
      else try {
        (appContext.currentActivity ?: ctx).startActivity(QuietSettingsActivity.intent(ctx, "").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        true
      } catch (_: Exception) { false }
    }
  }
}
