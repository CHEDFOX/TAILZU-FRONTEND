package expo.modules.tulmiquiet

import android.app.Activity
import android.app.AppOpsManager
import android.app.Application
import android.app.NotificationManager
import android.app.role.RoleManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Process
import android.provider.Settings
import java.io.File

/**
 * IS IT ON, AND WHAT MAY IT SEE. The home screen is an activity that is off in every install (the manifest says enabled="false")
 * until the person asks for it here; then Android's own question decides. Turning it off switches the activity off again, so the
 * old home screen is back at once and X0 Bot is no longer in Android's list of home screens.
 *
 * It lives in a process of its own, ":quiet", with no JavaScript in it: it starts fast after a restart, and nothing that goes wrong
 * in the app can take the phone's home screen down with it (plugin/withTulmiQuiet.js keeps React Native out of that process).
 */
object QuietPhone {
  const val PROCESS = ":quiet"

  private fun home(c: Context) = ComponentName(c, QuietHomeActivity::class.java)
  private fun parts(c: Context) = listOf(
    home(c), ComponentName(c, QuietPinActivity::class.java), ComponentName(c, QuietListener::class.java), ComponentName(c, QuietSlotReceiver::class.java),
  )

  /** Called from the app's own Application, before anything else of it runs. */
  @JvmStatic
  fun isQuietProcess(app: Application): Boolean {
    val name = if (Build.VERSION.SDK_INT >= 28) Application.getProcessName()
    else try { File("/proc/self/cmdline").readText().trim { it <= ' ' } } catch (_: Exception) { "" }
    return name == app.packageName + PROCESS
  }

  /** Whether this build has the home screen in it at all: the manifest has it only when the build switch was on. */
  fun built(c: Context): Boolean = try {
    @Suppress("DEPRECATION")
    c.packageManager.getActivityInfo(home(c), PackageManager.MATCH_DISABLED_COMPONENTS)
    // A phone that cannot change its home screen (some managed ones) is not offered it.
    Build.VERSION.SDK_INT < 29 || c.getSystemService(RoleManager::class.java)?.isRoleAvailable(RoleManager.ROLE_HOME) == true
  } catch (_: Exception) {
    false
  }

  /** Whether X0's is the phone's home screen now. */
  fun on(c: Context): Boolean = try {
    if (Build.VERSION.SDK_INT >= 29) c.getSystemService(RoleManager::class.java)?.isRoleHeld(RoleManager.ROLE_HOME) == true
    else c.packageManager.resolveActivity(homeIntent(), PackageManager.MATCH_DEFAULT_ONLY)?.activityInfo?.packageName == c.packageName
  } catch (_: Exception) {
    false
  }

  /** Lets Android know the home screen is there, then asks Android's own question. */
  fun ask(a: Activity, code: Int) {
    enable(a, true)
    try {
      if (Build.VERSION.SDK_INT >= 29) {
        a.startActivityForResult(a.getSystemService(RoleManager::class.java).createRequestRoleIntent(RoleManager.ROLE_HOME), code)
      } else {
        a.startActivityForResult(Intent(Settings.ACTION_HOME_SETTINGS), code)
      }
    } catch (_: Exception) {
      try { a.startActivityForResult(Intent(Settings.ACTION_HOME_SETTINGS), code) } catch (_: Exception) { enable(a, false) }
    }
  }

  fun enable(c: Context, on: Boolean) {
    val want = if (on) PackageManager.COMPONENT_ENABLED_STATE_ENABLED else PackageManager.COMPONENT_ENABLED_STATE_DEFAULT
    for (part in parts(c)) try {
      c.packageManager.setComponentEnabledSetting(part, want, PackageManager.DONT_KILL_APP)
    } catch (_: Exception) {
      // Not in this build.
    }
  }

  fun homeIntent(): Intent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)

  // ------------------------------------------------------------------ what it may see

  /** Usage access: which app is in front, and for how long. Without it only openings from X0's own list are asked about. */
  fun seesUse(c: Context): Boolean = try {
    val ops = c.getSystemService(AppOpsManager::class.java)
    @Suppress("DEPRECATION")
    val mode = if (Build.VERSION.SDK_INT >= 29) ops.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), c.packageName)
    else ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), c.packageName)
    if (mode == AppOpsManager.MODE_DEFAULT) c.checkCallingOrSelfPermission(android.Manifest.permission.PACKAGE_USAGE_STATS) == PackageManager.PERMISSION_GRANTED
    else mode == AppOpsManager.MODE_ALLOWED
  } catch (_: Exception) {
    false
  }

  fun seesNotices(c: Context): Boolean {
    val list = Settings.Secure.getString(c.contentResolver, "enabled_notification_listeners") ?: return false
    return list.split(':').any { ComponentName.unflattenFromString(it)?.packageName == c.packageName }
  }

  fun mayGrey(c: Context): Boolean = Build.VERSION.SDK_INT >= 35 && c.getSystemService(NotificationManager::class.java)?.isNotificationPolicyAccessGranted == true

  fun usageSettings(): List<Intent> = listOf(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS))
  fun noticeSettings(c: Context): List<Intent> = listOfNotNull(
    if (Build.VERSION.SDK_INT >= 30) Intent(Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS)
      .putExtra(Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME, ComponentName(c, QuietListener::class.java).flattenToString()) else null,
    Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS),
  )
  fun greySettings(): List<Intent> = listOf(Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS))

  /** The first of these the phone has. */
  fun start(c: Context, intents: List<Intent>): Boolean = intents.any {
    try { c.startActivity(it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); true } catch (_: Exception) { false }
  }
}
