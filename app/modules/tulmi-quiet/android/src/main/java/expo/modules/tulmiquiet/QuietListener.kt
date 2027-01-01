package expo.modules.tulmiquiet

import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import java.util.TimeZone
import java.util.concurrent.ConcurrentHashMap

/**
 * HOLDS NOTIFICATIONS UNTIL THEY ARE WANTED (the rules: QuietHold.kt). Bound by Android only while the person gives notification
 * access. What is held is written to this phone and to nowhere else, and is gone in three days.
 *
 * Android has no way to hold one before it sounds, so the first moment of a sound can still be heard.
 */
class QuietListener : NotificationListenerService() {
  override fun onListenerConnected() { QuietSlots.plan(this) }

  override fun onNotificationPosted(sbn: StatusBarNotification?) {
    val s = sbn ?: return
    val doc = QuietStore.doc(this)
    if (!doc.started || !QuietPhone.on(this)) return
    val n = s.notification ?: return
    val shut = QuietGuard.verdict(this, s.packageName) is Verdict.Shut
    val coming = Coming(s.packageName, s.isOngoing, s.isClearable, n.category, n.flags and Notification.FLAG_GROUP_SUMMARY != 0)
    when (QuietHold.take(coming, doc.notices, QuietApps.never(this), shut)) {
      Take.LET -> return
      Take.HOLD -> {
        val x = n.extras
        val title = x?.getCharSequence(Notification.EXTRA_TITLE)?.toString().orEmpty()
        val text = (x?.getCharSequence(Notification.EXTRA_BIG_TEXT) ?: x?.getCharSequence(Notification.EXTRA_TEXT))?.toString().orEmpty()
        if (title.isNotBlank() || text.isNotBlank()) {
          n.contentIntent?.let { taps[s.key] = it }
          QuietStore.editHeld(this) { QuietHold.add(it, Held(s.key, s.packageName, title.take(120), text.take(400), s.postTime)) }
        }
      }
      Take.DROP -> Unit
    }
    try { cancelNotification(s.key) } catch (_: Exception) { }
  }

  companion object {
    /** Where a held one leads, while this process lives. Without it a tap opens the app. */
    internal val taps = ConcurrentHashMap<String, PendingIntent>()
  }
}

/** One quiet line at the hours the person chose: what is waiting, and nothing of what it says. */
class QuietSlotReceiver : BroadcastReceiver() {
  override fun onReceive(c: Context, i: Intent) {
    QuietSlots.show(c)
    QuietSlots.plan(c)
  }
}

internal object QuietSlots {
  private const val CHANNEL = "x0_quiet_held"
  private const val NOTICE = 7710
  /** Android groups alarms to save the battery; ten minutes late is fine for this. */
  private const val WINDOW_MS = 10 * 60_000L

  fun plan(c: Context) {
    val alarms = c.getSystemService(AlarmManager::class.java) ?: return
    val fire = PendingIntent.getBroadcast(c, 0, Intent(c, QuietSlotReceiver::class.java), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    val doc = QuietStore.doc(c)
    val next = if (doc.started && doc.notices.on && QuietPhone.on(c)) QuietRules.nextSlot(doc.notices.slots, System.currentTimeMillis(), TimeZone.getDefault()) else null
    if (next == null) alarms.cancel(fire) else alarms.setWindow(AlarmManager.RTC_WAKEUP, next, WINDOW_MS, fire)
  }

  fun show(c: Context) {
    val doc = QuietStore.doc(c)
    val held = QuietHold.fresh(QuietStore.held(c), System.currentTimeMillis())
    if (!doc.notices.on || held.isEmpty()) return
    val nm = c.getSystemService(NotificationManager::class.java) ?: return
    if (Build.VERSION.SDK_INT >= 26) {
      nm.createNotificationChannel(NotificationChannel(CHANNEL, "Waiting notifications", NotificationManager.IMPORTANCE_LOW))
    }
    val open = PendingIntent.getActivity(c, 0, QuietSettingsActivity.intent(c, "inbox"), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    @Suppress("DEPRECATION")
    val b = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(c, CHANNEL) else Notification.Builder(c)
    val groups = QuietHold.groups(held).map { QuietApps.nameOf(c, doc, it.first) to it.second.size }
    try {
      nm.notify(NOTICE, b.setSmallIcon(R.drawable.quiet_notice).setContentTitle("${held.size} waiting").setContentText(QuietHold.line(groups))
        .setContentIntent(open).setAutoCancel(true).build())
    } catch (_: Exception) { }
  }
}
