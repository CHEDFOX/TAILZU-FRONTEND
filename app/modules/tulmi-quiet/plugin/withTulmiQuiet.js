/**
 * Expo config plugin: the quiet phone, in the builds that have it (TAILZU-BACKEND docs/quiet-phone.md).
 *
 * One flag from app.config.ts, `androidQuiet` (TULMI_ANDROID_QUIET === "on"). On, this writes the parts the feature declares:
 *
 *  - the HOME activity, disabled until the person asks for it (QuietPhone.enable), with its settings, its question and its pin screen;
 *  - the notification listener and the alarm receiver behind "Hold notifications", disabled the same way;
 *  - <queries> for apps with a place in a list of apps (MAIN + LAUNCHER), which is all a home screen needs. Never QUERY_ALL_PACKAGES:
 *    Play refuses it when this is enough;
 *
 * Its four permissions are in app.config.ts (QUIET_PERMISSIONS), declared or blocked by the same switch.
 *
 * It asks for no accessibility service, no drawing over other apps and no foreground service, so none of Play's three forms is owed.
 *
 * Off, all of it is taken back out, for a machine that runs prebuild over yesterday's folders.
 *
 * ITS OWN PROCESS. Every part runs in ":quiet", so a fault in the app cannot take the phone's home screen with it, and the home
 * screen starts without loading React Native. Android still makes the app's Application in that process, so two lines go into
 * MainApplication.kt that stop it there (QuietPhone.isQuietProcess).
 */
const { withAndroidManifest, withMainApplication } = require("@expo/config-plugins");

const PKG = "expo.modules.tulmiquiet.";
const PROCESS = ":quiet";
const LISTENER = `${PKG}QuietListener`;
const RECEIVER = `${PKG}QuietSlotReceiver`;

const filter = (action, ...categories) => ({
  action: [{ $: { "android:name": action } }],
  ...(categories.length ? { category: categories.map((c) => ({ $: { "android:name": c } })) } : {}),
});

const screen = (name, more, filters) => ({
  $: {
    "android:name": `${PKG}${name}`,
    "android:process": PROCESS,
    "android:theme": "@style/QuietTheme",
    "android:label": "Quiet phone",
    "android:excludeFromRecents": "true",
    "android:exported": "false",
    "android:configChanges": "orientation|screenSize|smallestScreenSize|screenLayout|density|keyboard|keyboardHidden|navigation|uiMode|fontScale|locale|layoutDirection",
    ...more,
  },
  ...(filters ? { "intent-filter": filters } : {}),
});

const ACTIVITIES = [
  screen("QuietHomeActivity", {
    "android:enabled": "false",
    "android:exported": "true",
    "android:launchMode": "singleTask",
    "android:taskAffinity": "",
    "android:clearTaskOnLaunch": "true",
    "android:stateNotNeeded": "true",
    "android:resumeWhilePausing": "true",
    "android:windowSoftInputMode": "adjustResize|stateHidden",
  }, [filter("android.intent.action.MAIN", "android.intent.category.HOME", "android.intent.category.DEFAULT")]),
  screen("QuietGateActivity", { "android:launchMode": "singleInstance", "android:taskAffinity": "", "android:configChanges": "orientation|screenSize|smallestScreenSize|screenLayout|density|keyboard|keyboardHidden|navigation|uiMode" }),
  screen("QuietSettingsActivity", { "android:launchMode": "singleTask", "android:taskAffinity": "com.tulmi.quiet.settings", "android:windowSoftInputMode": "adjustResize", "android:configChanges": "keyboard|keyboardHidden|navigation" }),
  screen("QuietPinActivity", {
    "android:enabled": "false",
    "android:exported": "true",
    "android:theme": "@android:style/Theme.Translucent.NoTitleBar",
  }, [filter("android.content.pm.action.CONFIRM_PIN_SHORTCUT", "android.intent.category.DEFAULT")]),
];

const SERVICE = {
  $: {
    "android:name": LISTENER,
    "android:process": PROCESS,
    "android:enabled": "false",
    "android:exported": "true",
    "android:label": "Quiet phone",
    // Only Android itself may bind it.
    "android:permission": "android.permission.BIND_NOTIFICATION_LISTENER_SERVICE",
  },
  "intent-filter": [filter("android.service.notification.NotificationListenerService")],
};

const ALARM = { $: { "android:name": RECEIVER, "android:process": PROCESS, "android:enabled": "false", "android:exported": "false" } };

const ours = (e) => String(e.$?.["android:name"] ?? "").startsWith(PKG);
const LAUNCHER = "android.intent.category.LAUNCHER";
const launcherQuery = (i) => (i.category ?? []).some((c) => c.$?.["android:name"] === LAUNCHER);

/** The manifest with the quiet phone in it, or without. Written whole each time, so a second prebuild changes nothing. */
function manifestWith(manifest, on) {
  const application = manifest.application?.[0];
  if (!application) return manifest;
  const without = (list) => (list ?? []).filter((e) => !ours(e));
  application.activity = [...without(application.activity), ...(on ? ACTIVITIES : [])];
  application.service = [...without(application.service), ...(on ? [SERVICE] : [])];
  application.receiver = [...without(application.receiver), ...(on ? [ALARM] : [])];

  const queries = manifest.queries?.[0] ?? {};
  const intents = (queries.intent ?? []).filter((i) => !launcherQuery(i));
  if (on) intents.push(filter("android.intent.action.MAIN", LAUNCHER));
  if (intents.length) queries.intent = intents; else delete queries.intent;
  if (Object.keys(queries).length) manifest.queries = [queries]; else delete manifest.queries;
  return manifest;
}

const MARK = "// The quiet phone's process: nothing of the app runs in it (modules/tulmi-quiet).";
const GUARD = `    ${MARK}\n    if (expo.modules.tulmiquiet.QuietPhone.isQuietProcess(this)) return\n`;

/** MainApplication.kt with the guard at the top of both of its callbacks, or without it. */
function applicationWith(source, on) {
  const clean = source.split(GUARD).join("");
  if (!on) return clean;
  const points = [/^ *super\.onCreate\(\)\n/m, /^ *super\.onConfigurationChanged\(newConfig\)\n/m];
  return points.reduce((s, at) => {
    if (!at.test(s)) throw new Error(`withTulmiQuiet: MainApplication.kt has no ${at}. The quiet phone's process would load the whole app.`);
    return s.replace(at, (line) => line + GUARD);
  }, clean);
}

module.exports = function withTulmiQuiet(config, props) {
  const on = !!(props && props.androidQuiet);
  const out = withAndroidManifest(config, (cfg) => {
    cfg.modResults.manifest = manifestWith(cfg.modResults.manifest, on);
    return cfg;
  });
  return withMainApplication(out, (cfg) => {
    cfg.modResults.contents = applicationWith(cfg.modResults.contents, on);
    return cfg;
  });
};
module.exports.applicationWith = applicationWith;
module.exports.manifestWith = manifestWith;
