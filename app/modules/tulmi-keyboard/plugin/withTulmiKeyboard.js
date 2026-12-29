/**
 * Expo config plugin: wires the native Tulmi keyboard (Android IME) into the
 * prebuilt Android project. This runs during `expo prebuild` / EAS build, so
 * managed builds keep working.
 *
 * It (1) adds RECORD_AUDIO/INTERNET permissions, (2) enables cleartext HTTP for
 * dev, (3) registers the IME <service> in the manifest, and (4) copies the
 * Kotlin + resources from ../android into the Android project.
 */
const {
  withAndroidManifest,
  withDangerousMod,
  AndroidConfig,
} = require("@expo/config-plugins");
const fs = require("fs");
const path = require("path");

const SERVICE = "com.tulmi.app.keyboard.TulmiKeyboardService";
const JAVA_PKG_PATH = path.join("com", "tulmi", "app", "keyboard");

function withManifest(config) {
  return withAndroidManifest(config, (cfg) => {
    const app = cfg.modResults.manifest.application[0];
    // Cleartext HTTP is a DEV convenience (local backend over http://). Play
    // pre-launch flags it and combined with the baseUrl override it let a
    // production IME talk plaintext — so only a development build (or a local
    // prebuild, which has no profile) gets it. A preview build is a release
    // build: its JS refuses an http:// backend anyway (storage.getBaseUrl).
    const profile = process.env.EAS_BUILD_PROFILE;
    if (!profile || profile === "development") {
      app["$"]["android:usesCleartextTraffic"] = "true";
    }
    // The token file stays on this phone: allowBackup="false" (app.config.ts)
    // does not cover a device-to-device transfer on Android 12+, these rules
    // do. The XML is copied in with the rest of ../android/res below.
    app["$"]["android:dataExtractionRules"] = "@xml/tailzu_data_extraction_rules";
    // Dictation with no internet asks for the phone's own speech recognition
    // (TulmiOffline.kt), which Android 11 and up hides from an app that does
    // not say it looks for one.
    const manifest = cfg.modResults.manifest;
    manifest.queries = manifest.queries || [];
    const RECOGNIZER = "android.speech.RecognitionService";
    const asked = JSON.stringify(manifest.queries).includes(RECOGNIZER);
    if (!asked) manifest.queries.push({ intent: [{ action: [{ $: { "android:name": RECOGNIZER } }] }] });
    app.service = app.service || [];
    const already = app.service.some(
      (s) => s["$"] && s["$"]["android:name"] === SERVICE,
    );
    if (!already) {
      app.service.push({
        $: {
          "android:name": SERVICE,
          "android:label": "X0 Bot",
          "android:permission": "android.permission.BIND_INPUT_METHOD",
          "android:exported": "true",
        },
        "intent-filter": [
          { action: [{ $: { "android:name": "android.view.InputMethod" } }] },
        ],
        "meta-data": [
          {
            $: {
              "android:name": "android.view.im",
              "android:resource": "@xml/method",
            },
          },
        ],
      });
    }
    return cfg;
  });
}

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDir(s, d);
    else fs.copyFileSync(s, d);
  }
}

function withNativeFiles(config) {
  return withDangerousMod(config, [
    "android",
    async (cfg) => {
      const moduleDir = path.join(
        cfg.modRequest.projectRoot,
        "modules",
        "tulmi-keyboard",
        "android",
      );
      const androidMain = path.join(
        cfg.modRequest.platformProjectRoot,
        "app",
        "src",
        "main",
      );

      const javaDest = path.join(androidMain, "java", JAVA_PKG_PATH);
      fs.mkdirSync(javaDest, { recursive: true });
      // Copy every .kt file that lives next to the module — a glob avoids the
      // "we added a new file and forgot to add it here, so the whole build
      // fails at Kotlin compile" landmine that just bit us with SDUIRenderer.kt.
      const ktFiles = fs.readdirSync(moduleDir).filter((f) => f.endsWith(".kt"));
      for (const f of ktFiles) {
        fs.copyFileSync(path.join(moduleDir, f), path.join(javaDest, f));
      }
      copyDir(path.join(moduleDir, "res"), path.join(androidMain, "res"));
      return cfg;
    },
  ]);
}

module.exports = function withTulmiKeyboard(config) {
  config = AndroidConfig.Permissions.withPermissions(config, [
    "android.permission.RECORD_AUDIO",
    "android.permission.INTERNET",
  ]);
  config = withManifest(config);
  config = withNativeFiles(config);
  return config;
};
