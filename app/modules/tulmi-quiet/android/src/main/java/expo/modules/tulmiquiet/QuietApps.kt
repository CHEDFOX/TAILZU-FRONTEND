package expo.modules.tulmiquiet

import android.app.Activity
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.LauncherActivityInfo
import android.content.pm.LauncherApps
import android.graphics.Rect
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.Process
import android.os.SystemClock
import android.os.UserHandle
import android.os.UserManager
import android.provider.AlarmClock
import android.provider.MediaStore
import android.provider.Settings
import android.provider.Telephony
import android.telecom.TelecomManager
import java.util.concurrent.CopyOnWriteArraySet
import java.util.concurrent.Executors

/** An app that can be opened. `name` is the person's own name for it, or the app's. */
internal data class App(
  val id: String, val pkg: String, val cls: String, val user: UserHandle, val work: Boolean, val label: String, val installedAt: Long,
  /** A game, a social or a video app, as its maker told Android: what the settings offer to start with. */
  val pulls: Boolean = false,
)

/**
 * THE APPS ON THE PHONE, as Android shows them to a home screen: the ones with a place in a list of apps, and no others
 * (<queries> MAIN + LAUNCHER; never QUERY_ALL_PACKAGES). The list stays in this process. It is read once, off the main thread, and
 * again when Android says an app came or went.
 */
internal object QuietApps {
  @Volatile var all: List<App> = emptyList()
    private set
  private val main = Handler(Looper.getMainLooper())
  private val io = Executors.newSingleThreadExecutor()
  private var watching = false
  private val watchers = CopyOnWriteArraySet<() -> Unit>()

  /** Reads the list and keeps it read. `changed` is called on the main thread, now and whenever it changes. */
  fun start(c: Context, changed: () -> Unit) {
    val app = c.applicationContext
    watchers.add(changed)
    if (!watching) {
      watching = true
      app.getSystemService(LauncherApps::class.java)?.registerCallback(object : LauncherApps.Callback() {
        override fun onPackageRemoved(p: String, u: UserHandle) = load(app)
        override fun onPackageAdded(p: String, u: UserHandle) = load(app)
        override fun onPackageChanged(p: String, u: UserHandle) = load(app)
        override fun onPackagesAvailable(p: Array<String>, u: UserHandle, r: Boolean) = load(app)
        override fun onPackagesUnavailable(p: Array<String>, u: UserHandle, r: Boolean) = load(app)
      }, main)
    }
    load(app)
  }

  fun stop(changed: () -> Unit) { watchers.remove(changed) }

  private fun load(c: Context) = io.execute {
    val la = c.getSystemService(LauncherApps::class.java) ?: return@execute
    val mine = Process.myUserHandle()
    val users = try { la.profiles } catch (_: Throwable) { listOf(mine) }
    val found = users.flatMap { u ->
      try { la.getActivityList(null, u).filter { it.componentName.packageName != c.packageName }.map { app(c, it, u, u != mine) } } catch (_: Exception) { emptyList() }
    }
    all = found
    main.post { watchers.forEach { it() } }
  }

  private fun app(c: Context, i: LauncherActivityInfo, u: UserHandle, work: Boolean) = App(
    id = id(c, i.componentName, u), pkg = i.componentName.packageName, cls = i.componentName.className, user = u, work = work,
    label = i.label?.toString()?.trim().orEmpty().ifEmpty { i.componentName.packageName }, installedAt = i.firstInstallTime,
    pulls = Build.VERSION.SDK_INT >= 26 && i.applicationInfo.category in
      listOf(ApplicationInfo.CATEGORY_GAME, ApplicationInfo.CATEGORY_SOCIAL, ApplicationInfo.CATEGORY_VIDEO),
  )

  private fun id(c: Context, name: ComponentName, u: UserHandle): String {
    val base = "${name.packageName}/${name.className}"
    if (u == Process.myUserHandle()) return base
    return "$base#${c.getSystemService(UserManager::class.java).getSerialNumberForUser(u)}"
  }

  fun name(doc: QuietDoc, a: App): String = doc.names[a.id] ?: a.label
  fun find(id: String): App? = all.firstOrNull { it.id == id }
  /** What an app is called, by package: for a notification, a limit or a day's numbers. */
  fun nameOf(c: Context, doc: QuietDoc, pkg: String): String = all.firstOrNull { it.pkg == pkg }?.let { name(doc, it) } ?: try {
    c.packageManager.getApplicationLabel(c.packageManager.getApplicationInfo(pkg, 0)).toString()
  } catch (_: Exception) { pkg.substringAfterLast('.').replaceFirstChar { it.uppercase() } }

  /** The package an entry belongs to, or null for a folder. */
  fun pkg(id: String): String? = when {
    id.startsWith(FOLDER) -> null
    id.startsWith(SHORTCUT) -> id.removePrefix(SHORTCUT).substringBefore('/')
    else -> id.substringBefore('/')
  }

  /** Opens an entry, with no questions: QuietOpen.kt has asked them. */
  fun open(c: Context, id: String, from: Rect?): Boolean {
    val la = c.getSystemService(LauncherApps::class.java) ?: return false
    val user = user(c, id) ?: return false
    val body = id.substringBeforeLast('#')
    return try {
      if (id.startsWith(SHORTCUT)) {
        val (pkg, key) = body.removePrefix(SHORTCUT).split('/', limit = 2)
        if (Build.VERSION.SDK_INT < 25) return false
        la.startShortcut(pkg, key, from, null, user)
      } else {
        val (pkg, cls) = body.split('/', limit = 2)
        la.startMainActivity(ComponentName(pkg, cls), user, from, null)
      }
      true
    } catch (_: Exception) {
      false
    }
  }

  private fun user(c: Context, id: String): UserHandle? {
    val serial = id.substringAfterLast('#', "").toLongOrNull() ?: return Process.myUserHandle()
    return c.getSystemService(UserManager::class.java).getUserForSerialNumber(serial)
  }

  fun info(c: Context, a: App) { try { c.getSystemService(LauncherApps::class.java)?.startAppDetailsActivity(ComponentName(a.pkg, a.cls), a.user, null, null) } catch (_: Exception) { } }

  fun uninstall(act: Activity, a: App) {
    val i = Intent(Intent.ACTION_DELETE, Uri.fromParts("package", a.pkg, null)).putExtra(Intent.EXTRA_USER, a.user)
    try { act.startActivity(i) } catch (_: Exception) { info(act, a) }
  }

  // ------------------------------------------------------------------ the phone's own apps

  fun dialer(c: Context): String? = try { c.getSystemService(TelecomManager::class.java)?.defaultDialerPackage } catch (_: Exception) { null }
  fun messages(c: Context): String? = try { Telephony.Sms.getDefaultSmsPackage(c) } catch (_: Exception) { null }
  fun settings(c: Context): String? = resolve(c, Intent(Settings.ACTION_SETTINGS))

  /** Never asked about, shut or held: calling for help, and the way out. Looked up again only now and then: it is asked every second. */
  fun never(c: Context): Set<String> {
    val now = SystemClock.elapsedRealtime()
    neverNow?.let { (at, set) -> if (now - at < 10 * 60_000L) return set }
    return setOfNotNull(
      c.packageName, dialer(c), settings(c), "android", "com.android.systemui", "com.android.phone", "com.android.server.telecom",
      "com.google.android.permissioncontroller", "com.android.permissioncontroller", "com.google.android.packageinstaller", "com.android.packageinstaller",
      "com.android.emergency", "com.google.android.apps.safetyhub", "com.android.cellbroadcastreceiver", "com.google.android.cellbroadcastreceiver",
    ).also { neverNow = now to it }
  }
  @Volatile private var neverNow: Pair<Long, Set<String>>? = null

  /** A front to start from: what most people need in a hurry. */
  fun first(c: Context): Triple<List<Fav>, Fav?, Fav?> {
    fun fav(pkg: String?): Fav? = pkg?.let { p -> all.firstOrNull { it.pkg == p && !it.work }?.let { Fav(it.id, it.label) } }
    fun of(category: String) = fav(resolve(c, Intent.makeMainSelectorActivity(Intent.ACTION_MAIN, category)))
    val phone = fav(dialer(c))
    val camera = fav(resolve(c, Intent(MediaStore.INTENT_ACTION_STILL_IMAGE_CAMERA)))
    val front = listOfNotNull(
      fav(messages(c)), of(Intent.CATEGORY_APP_CALENDAR), of(Intent.CATEGORY_APP_MAPS), of(Intent.CATEGORY_APP_MUSIC), of(Intent.CATEGORY_APP_BROWSER),
    ).distinctBy { it.id }
    return Triple(front, phone, camera)
  }

  private fun resolve(c: Context, i: Intent): String? = try {
    i.resolveActivity(c.packageManager)?.packageName?.takeIf { it != "android" }
  } catch (_: Exception) { null }

  fun alarms(c: Context) { QuietPhone.start(c, listOf(Intent(AlarmClock.ACTION_SHOW_ALARMS))) }

  const val FOLDER = "f:"
  const val SHORTCUT = "s:"
}
