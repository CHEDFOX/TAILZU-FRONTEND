package expo.modules.tulmiquiet

import android.app.AutomaticZenRule
import android.app.NotificationManager
import android.content.ComponentName
import android.content.Context
import android.net.Uri
import android.os.Build
import android.service.notification.Condition
import android.service.notification.ZenDeviceEffects
import androidx.annotation.RequiresApi

/**
 * THE WHOLE PHONE IN GREY. Android 15 lets an app do this with a mode of its own (an AutomaticZenRule whose only effect is the grey;
 * it silences nothing). The person sees it under Modes in Android's settings and can switch it off there too. Older phones have no
 * permitted way, so the row is not drawn on them.
 */
internal object QuietGrey {
  private val uri = Uri.parse("condition://com.tulmi.app/quiet-grey")
  private const val NAME = "Quiet phone grey"

  /**
   * What the person chose, put in place: on all the time, off, or left to QuietGuard while an app that asks is open. `chosen` is the
   * moment they chose it here. At any other time Android keeps to what they last did in its own settings.
   */
  fun apply(c: Context, chosen: Boolean = false) = set(c, QuietStore.doc(c).grey == "always", chosen)

  fun set(c: Context, on: Boolean, chosen: Boolean = false) {
    if (Build.VERSION.SDK_INT < 35 || !QuietPhone.mayGrey(c)) return
    try { put(c, on, chosen) } catch (_: Exception) { /* A phone that changed how modes work: the screen stays in colour. */ }
  }

  @RequiresApi(35)
  private fun put(c: Context, on: Boolean, chosen: Boolean) {
    val nm = c.getSystemService(NotificationManager::class.java) ?: return
    val had = nm.automaticZenRules.entries.firstOrNull { it.value.conditionId == uri }?.key
    if (had == null && !on) return
    val id = had ?: nm.addAutomaticZenRule(
      AutomaticZenRule.Builder(NAME, uri)
        .setType(AutomaticZenRule.TYPE_OTHER)
        .setConfigurationActivity(ComponentName(c, QuietSettingsActivity::class.java))
        .setInterruptionFilter(NotificationManager.INTERRUPTION_FILTER_ALL)
        .setDeviceEffects(ZenDeviceEffects.Builder().setShouldDisplayGrayscale(true).build())
        .build(),
    ) ?: return
    nm.setAutomaticZenRuleState(id, Condition(uri, NAME, if (on) Condition.STATE_TRUE else Condition.STATE_FALSE, if (chosen) Condition.SOURCE_USER_ACTION else Condition.SOURCE_CONTEXT))
  }

  /** Quiet phone was turned off: its mode goes with it. */
  fun remove(c: Context) {
    if (Build.VERSION.SDK_INT < 24 || c.getSystemService(NotificationManager::class.java)?.isNotificationPolicyAccessGranted != true) return
    try {
      val nm = c.getSystemService(NotificationManager::class.java)
      nm.automaticZenRules.filterValues { it.conditionId == uri }.keys.forEach { nm.removeAutomaticZenRule(it) }
    } catch (_: Exception) { }
  }
}
