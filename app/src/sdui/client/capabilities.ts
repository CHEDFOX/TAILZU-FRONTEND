/** What this build tells the server about itself and the device, on every bootstrap and screen request. */
import { Appearance, Dimensions, I18nManager, PixelRatio, Platform } from "react-native";
import * as Localization from "expo-localization";
import { SDUI_SCHEMA_VERSION } from "../types";
import { getDeviceSignals } from "../../device/signals";
import { keyboardEnabledOffDevice } from "../../device/signalsCore";
import { CORE_COMPONENTS, CORE_ACTIONS, CORE_TEMPLATES } from "../registry";
import { str } from "../knobs";
import { APP_VERSION } from "./version";
import { faceBuild } from "../../launch/launchCore";
import { isStreamAvailable } from "../../../modules/tulmi-stream";
import { binaryFeatures } from "../../device/binary";
import { siteSessionAvailable } from "../components/siteCookies";
import { featureCaps } from "../../device/binaryCore";
import { permCaps } from "../../device/permCaps";
import { looksReport } from "../../botTiles/looks";
import { deviceOff, safetyReport } from "../safety";
import { VOCAB } from "../kernel/index.ts";
import { kernelFingerprint } from "../blocks/blocksCore.ts";
import { appRuntime, clientBlocks } from "../blocks/declared";

/**
 * Which JS bundle is actually running.
 *
 * "embedded" means the binary's own bundle with no update applied; otherwise
 * the first eight characters of the update the device is running. It rides
 * along on every request, so the server log answers a question that previously
 * could only be guessed at by looking at the screen.
 */
/**
 * The previous launch's breadcrumb, read once at startup and held here so
 * buildCapabilities stays synchronous. Diagnostic only.
 */
export const LAST_BOOT_NOTE = { value: "unread" };

export function runningBundle(): string {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Updates = require("expo-updates");
    if (Updates.isEmbeddedLaunch) return "embedded";
    const id = String(Updates.updateId ?? "");
    return id ? id.slice(0, 8) : "embedded";
  } catch {
    return "unknown";
  }
}

/**
 * What this build draws and does, as the registry says, less what this binary cannot back: live words need the stream
 * module (a store build has it, Expo Go does not), so VoiceLive is said only when it is there. Plus what only the binary can
 * promise (device/binaryCore.ts: PushTimeSensitive, GlanceSteps), said only when the native bridge says so, because an update
 * also reaches binaries built before them. LaunchFace is said only by a binary whose native splash is plain black (8.9.3 on): the
 * launch that ends on the bot's face flies out of black, and an older binary's splash is not. BotFaces and TurnFace go with it (the same gate: it is the same launch, in the bot's colour). SiteViewSession and SiteViewSession2 are said the same way: only when the native cookie module is there. Location1, ContactPick1 and Health1 are said the VoiceLive way: only when the module's
 * function is there (device/permCaps.ts, through natives.ts), so an older binary running this bundle says none of them.
 * DraftKeep (a type box that remembers, drafts/draftKeep.ts) is JavaScript alone, so it is never filtered: every bundle that has it says it.
 */
function declared(): readonly string[] {
  const stream = isStreamAvailable();
  const cookies = siteSessionAvailable();
  const face = faceBuild(APP_VERSION);
  const js = CORE_COMPONENTS.filter((n) => (n !== "VoiceLive" || stream) && ((n !== "SiteViewSession" && n !== "SiteViewSession2") || cookies) && (n !== "LaunchFace" || face) && (n !== "BotFaces" || face) && (n !== "TurnFace" || face));
  return [...js, ...featureCaps(binaryFeatures()), ...permCaps()];
}

export function buildCapabilities() {
  const { width, height } = Dimensions.get("window");
  const colorScheme: "light" | "dark" = Appearance.getColorScheme() === "dark" ? "dark" : "light";
  const locale = Localization.getLocales?.()[0]?.languageTag ?? str("app.defaultLocale", "en-US");
  return {
    schemaVersion: SDUI_SCHEMA_VERSION,
    appVersion: APP_VERSION,
    bundle: runningBundle(),
    lastBoot: LAST_BOOT_NOTE.value,
    platform: (Platform.OS === "ios" ? "ios" : "android") as "ios" | "android",
    // THIS BUNDLE CAN COME BACK FROM GOOGLE. It carries the web path — Google
    // by way of Supabase's page, returning on tulmi:// — so the server may
    // draw the Google button for it. The store binary's own bundle does not
    // say this, and the server leaves the button out of the screen it is
    // handed, because on Android that bundle cannot come back at all. Not a
    // flag to flip: a constant, true of every bundle that has this line.
    googleWeb: true,
    components: declared(),
    /**
     * THE VOCABULARY, AND WHICH BLOCKS OF IT THIS CLIENT REALLY HAS (pure/SPEC.md 2.0 principle 2, 2.11).
     *
     * `vocab: 2` says the kernel is here — expressions, templates, rules, limits and paths. It does NOT say the
     * blocks are: they arrive over several updates, so one number could never say which a phone holds, and
     * `blocks` is the honest list. A name is in it only when its own code registered and no kill switch turned
     * it off, so the server may send a construction that needs it. `kernel` is a fingerprint of the vocabulary
     * number, the block names, every limit and every function an expression may call, so the two sides can tell
     * at a glance whether they agree about the language; `runtime` is this binary's, which is how the server
     * tells "open X0 again" from "update X0" for a screen this client cannot draw (SPEC 2.12).
     */
    vocab: VOCAB,
    kernel: kernelFingerprint(),
    blocks: clientBlocks(),
    runtime: appRuntime(),
    // The bots' catalog as this phone really has it (botTiles/looks.ts): its version and format, whether it
    // compiled, and any scene that went wrong or was slowed. No person data; a few hundred bytes at most.
    looks: looksReport(),
    /**
     * THE SAFETY FLOOR (SPEC 5.2, 5.3; sdui/safety.ts). `safe: 1` is the promise itself: this build boundaries every
     * node, honours `sdui.safe` / `sdui.off` / `sdui.motion`, and guards against a crash loop. A build that says
     * nothing here has none of it, so the server knows which players it can send a new construction to at all.
     *
     * The rest is what happened on THIS launch: whether anything threw (`bad: <type>:<screen>`), whether the device
     * put itself in safe mode, and why. Node types and screen ids only — nothing about the person, well under anim
     * §3.9's 512 bytes.
     */
    sdui: safetyReport(),
    /**
     * What the DEVICE switched off for itself, and only that (SPEC 2.11): the screens two crashed launches took
     * down. It never means "not built yet" — the components list above is what says that.
     */
    off: deviceOff(),
    /**
     * ONE APP CARD BEFORE EVERY SYSTEM PROMPT (pure/SPEC.md 3.4 point 4; Apple 5.1.1(iv)).
     *
     * The server sets `primed: true` on a `requestPermission` its own Continue button fired; anything else shows
     * the app's own card first, whatever tree was sent. Declared so the server's lint can rely on it rather than
     * hope for it: a player that says nothing here has no card of its own, and the server must send one.
     */
    primed: true,
    actions: CORE_ACTIONS,
    templates: CORE_TEMPLATES,
    device: {
      width: Math.round(width),
      height: Math.round(height),
      scale: PixelRatio.get(),
      colorScheme,
      locale,
      // The renderer disables non-essential motion when the OS asks (a11y).
      // We don't currently plumb AccessibilityInfo through this synchronous
      // capability builder; the server-side default is "assume off".
      reduceMotion: false,
      rtl: I18nManager.isRTL,
      // WHAT THIS PHONE ALREADY HAS. The server routes on these: a permission
      // belongs to the device, not the account, so someone signing in on a
      // phone that already granted both has no use for the steps that ask.
      //
      // A bridge that did not answer reads as NOT ready — the conservative
      // direction. Showing a setup step that turns out to be unnecessary
      // costs a tap; skipping one that was necessary leaves the keyboard
      // never enabled, which is the whole product.
      //
      // keyboardEnabled IS NOT the `enabled` the screens read. On the iPhone that one is partly the system's own
      // keyboard list, and the privacy manifest's reasons 54BD.1 and 3EC4.1 forbid sending that reading or anything
      // derived from it off the phone. This is the keyboard's own App Group heartbeat instead (signalsCore.ts),
      // under the same field name so the server's routing is unchanged. Android is unaffected.
      micGranted: getDeviceSignals().micGranted,
      keyboardReady: getDeviceSignals().keyboard?.fullAccess ?? false,
      keyboardEnabled: keyboardEnabledOffDevice(Platform.OS, getDeviceSignals().keyboard),
    },
  };
}
