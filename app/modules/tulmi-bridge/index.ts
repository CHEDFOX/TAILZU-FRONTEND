import { requireNativeModule } from "expo-modules-core";

export interface KeyboardStatus {
  /** The keyboard has run at least once (iOS) / the IME is enabled (Android). */
  enabled: boolean;
  /** iOS: "Allow Full Access" granted. Android: same as enabled. */
  fullAccess: boolean;
  /** iOS: epoch-ms the keyboard last ran (0 if never). */
  lastActiveMs: number;
}

/**
 * The Flow Session's numbers and switches, from the server's flags. Every
 * field is optional; an absent one keeps the value the native side always
 * used (shown after each). See FlowTuning in FlowSessionManager.swift.
 */
export interface FlowArmOptions {
  /** How often the liveness heartbeat is stamped. 1000. */
  heartbeatMs?: number;
  /** How recent the last audio buffer must be for a heartbeat. 2000. */
  bufferFreshMs?: number;
  /** Audio kept until the socket opens, in bytes. 96000 (3 s). */
  prerollCapBytes?: number;
  /** Ceiling on one buffered one-shot utterance, in bytes. 3840000 (~2 min). */
  oneShotCapBytes?: number;
  /** After stop, how long to wait for the server's terminal message. 9000. */
  closeTimeoutMs?: number;
  /** Shorter than this is a mis-tap, not speech, in bytes. 3200 (0.1 s). */
  minUtteranceBytes?: number;
  /** Retries of a failed one-shot upload. 1. */
  oneShotRetries?: number;
  /** Wait before each retry. 800. */
  oneShotRetryDelayMs?: number;
  /** The one-shot upload's request timeout. 90000. */
  oneShotTimeoutMs?: number;
  /** Duck other apps' audio while armed. true. */
  duckOthers?: boolean;
  /** The OS voice-processing IO (echo cancel, noise suppression). true. */
  voiceProcessing?: boolean;
  /** Frames per audio tap callback. 2048. */
  tapFrames?: number;
  /** Send the voice level to the keyboard's mic mark while dictating. true. */
  level?: boolean;
  /** How often the level is sent. 50. */
  levelMs?: number;
  /** The level's silence, in dBFS (level 0). -50. */
  levelFloorDb?: number;
  /** The level's loud end, in dBFS (level 1). -12. */
  levelCeilDb?: number;
  /** Streaming endpoint path. "/v1/transcribe-stream". */
  streamPath?: string;
  /** One-shot upload endpoint path. "/v1/transcribe-clean". */
  uploadPath?: string;
  /** Read what the server never answered on the phone itself, once the person has allowed it. true. */
  offline?: boolean;
  /** After stop, with not a word back yet: how long the server still gets. 4000. */
  offlineAfterMs?: number;
  /** How long the phone gets to read it, on top of the sound's own length. 10000. */
  offlineReadMs?: number;
}

/**
 * The Flow Live Activity's words and symbols. `{n}` in wordsSoFar / words is
 * the count. Each absent key keeps the word the widget was built with.
 *
 * `showWords` / `showEnd` (absent = shown) hide the running word count and the
 * End button; `accent*` are optional per-phase hex overrides for the accent
 * colour, applied by the view only when present — see FlowActivity.swift.
 */
export type FlowActivityCopy = Partial<Record<
  | "listening" | "writing" | "ready" | "readyHint" | "wordsSoFar" | "words"
  | "stop" | "end" | "compact"
  | "iconListening" | "iconIdle" | "iconMinimal" | "iconStop" | "iconEnd"
  | "accentListening" | "accentWriting" | "accentReady",
  string
>> & Partial<Record<"showWords" | "showEnd", boolean>>;

interface TulmiBridgeNative {
  setKeyboardCredentials(baseUrl: string, token: string): void;
  setKeyboardLanguage?(code: string): void;
  getKeyboardStatus?(): KeyboardStatus | undefined;
  setDictionary?(json: string): void;
  consumeKeyboardDeepLink?(maxAgeMs?: number): string;
  // Mic handoff — see TulmiBridgeModule.swift for the flow.
  writeAppWarmHeartbeat?(): void;
  consumeKeyboardRecordRequest?(): {
    sessionId?: string;
    requestedAtMs?: number;
    hostApp?: string;
  } | undefined;
  completeKeyboardHandoff?(sessionId: string, text: string): void;
  cancelKeyboardHandoff?(sessionId: string): void;
  // Flow Session (background-audio mic) — iOS only.
  armFlowSession?(
    baseUrl: string,
    token: string,
    language: string,
    idleTimeoutMs: number,
    oneShot: boolean,
    options?: FlowArmOptions,
  ): void;
  endFlowSession?(): void;
  isFlowActive?(): boolean;
  setWidgetMonth?(json: string): void;
  setWidgetTheme?(json: string): void;
  setFlowActivityCopy?(json: string): void;
  setSetupActivity?(json: string): void;
  setWidgetDictatePath?(path: string): void;
  setWidgetDictate?(json: string): void;
  // Quick access (src/widgets/now.ts, src/quickActions): the two widgets'
  // rows, their narrow token, and the app icon's long-press list.
  setWidgetNow?(json: string): void;
  setWidgetToken?(json: string): void;
  setQuickActions?(json: string): void;
  consumeQuickAction?(): string;
  // The X0 widget (src/widgets/glance.ts): the glance, and on iOS the
  // "Bots at work" Live Activity and its push token.
  setWidgetGlance?(json: string): void;
  startBotsActivity?(json: string): void;
  updateBotsActivity?(json: string): void;
  endBotsActivity?(json: string): void;
  botsActivityPushToken?(): string | null | undefined;
  addListener?(event: string, listener: (e: unknown) => void): { remove(): void };
  beginBackgroundWork?(): number;
  endBackgroundWork?(id: number): void;
  // What this binary can do that an update cannot add (src/device/binaryCore.ts).
  binaryFeatures?(): unknown;
  // Dictation with no internet (OfflineSpeech.swift): the person's yes to the iPhone's own speech recognition.
  speechStatus?(): string;
  speechAsk?(): Promise<string>;
  // The Apple Watch (WatchLink.swift; src/watch/watchLink.ts).
  setWatchLink?(json: string): void;
  watchState?(): WatchState | undefined;
  clearWatchKeyGone?(): void;
}

/** Is there a paired Apple Watch with X0 on it, and did it say the key it was given is gone. */
export interface WatchState {
  supported: boolean;
  paired: boolean;
  installed: boolean;
  /** The key the watch says the server no longer knows, or "". */
  keyGone: string;
}

export interface KeyboardRecordRequest {
  sessionId: string;
  requestedAtMs: number;
  hostApp: string;
}

// The native module exists only in dev/prod builds (not in Expo Go). Resolve it
// lazily and fall back to a no-op so the JS app still runs everywhere.
let native: TulmiBridgeNative | null = null;
try {
  native = requireNativeModule("TulmiBridge") as unknown as TulmiBridgeNative;
} catch {
  native = null;
}

/**
 * Share the app's backend URL + the signed-in user's token with the native
 * keyboard extension so the keyboard reaches the same backend as the app and
 * authenticates as the user.
 *
 *  - iOS: written to the shared App Group `group.com.tulmi.app` (UserDefaults).
 *  - Android: written to the app's `tulmi` SharedPreferences (the IME, same
 *    package, reads them directly).
 *
 * No-op in Expo Go (native module absent). Never throws.
 */
export function setKeyboardCredentials(baseUrl: string, token: string): void {
  try {
    native?.setKeyboardCredentials(baseUrl, token);
  } catch {
    // Bridging is best-effort; never let it break the app.
  }
}

/**
 * The keyboard's current state (enabled + Full Access), read from the shared
 * container. Returns null when the bridge isn't available (Expo Go) so callers
 * can fall back gracefully instead of trapping the user.
 */
export function getKeyboardStatus(): KeyboardStatus | null {
  try {
    const s = native?.getKeyboardStatus?.();
    if (!s) return null;
    return { enabled: !!s.enabled, fullAccess: !!s.fullAccess, lastActiveMs: Number(s.lastActiveMs) || 0 };
  } catch {
    return null;
  }
}

/**
 * Push the user's text-expansion dictionary to the keyboard via the shared
 * container (App Group on iOS / SharedPreferences on Android). The keyboard
 * reads this and expands a typed trigger word into its replacement.
 * `entries` is a list of { word, replacement }.
 */
export function setKeyboardDictionary(entries: { word: string; replacement: string }[]): void {
  try {
    native?.setDictionary?.(JSON.stringify(entries ?? []));
  } catch {
    // best-effort; never block the app
  }
}

/**
 * Push the user's chosen language code into the shared App Group so the
 * keyboard extension can use it for:
 *   - STT bias (transcribe hint → better recognition for non-English speech)
 *   - Refinement language (server prompts the LLM to output in this code)
 *
 * Call after the user selects a language on the onboarding screen or in
 * Settings. Accepts any ISO-639-1 code plus "auto" / "hinglish".
 */
export function setKeyboardLanguage(code: string): void {
  try {
    native?.setKeyboardLanguage?.(code || "auto");
  } catch {
    // best-effort; never block the app
  }
}

/**
 * Arm the background-audio "Flow Session" so the app holds the mic alive after
 * the user swipes back to their app, and the keyboard can drive dictation. iOS
 * only (the keyboard can't record itself); no-op elsewhere. `idleTimeoutMs` is
 * how long the session stays live with no dictation before it must be re-armed.
 * `oneShot` buffers each utterance and sends it in one request at stop instead
 * of streaming it (backend's choice — kb.flow.transport). `options` carries the
 * rest of the session's numbers from the server (see FlowArmOptions; the app's
 * flowArmOptions() in src/widgets/flow.ts builds it from the bootstrap).
 */
export function armFlowSession(
  baseUrl: string,
  token: string,
  language: string,
  idleTimeoutMs: number,
  oneShot = false,
  options?: FlowArmOptions,
): void {
  const arm = native?.armFlowSession;
  if (!arm || !native) return;
  const args = [baseUrl, token, language || "auto", idleTimeoutMs || 300000, oneShot === true] as const;
  const opts = cleanOptions(options);
  if (opts) {
    try {
      arm.call(native, ...args, opts);
      return;
    } catch {
      // A binary older than this JS takes five arguments and rejects a sixth
      // before running anything — arm it the old way below.
    }
  }
  try {
    arm.call(native, ...args);
  } catch {
    /* best-effort; never block the app */
  }
}

/** Drop the fields that are not set, so native sees only real values. */
function cleanOptions(options: FlowArmOptions | undefined): FlowArmOptions | null {
  if (!options) return null;
  const out: Record<string, number | boolean | string> = {};
  for (const [k, v] of Object.entries(options)) {
    if (typeof v === "number" ? Number.isFinite(v) : typeof v === "boolean" || typeof v === "string") {
      out[k] = v as number | boolean | string;
    }
  }
  return Object.keys(out).length > 0 ? (out as FlowArmOptions) : null;
}

/** End the Flow Session (mic released, keyboard returns to "open app to arm"). */
export function endFlowSession(): void {
  try {
    native?.endFlowSession?.();
  } catch {
    /* best-effort */
  }
}

/**
 * Is a Flow Session holding the mic right now? Asked before anything else in the app takes the microphone and the audio
 * session — the live call does (src/sdui/voice/callRealtime.ts) — so an unarmed session is not ended for nothing: ending one
 * deactivates the audio session and closes the keyboard's Live Activity.
 *
 * iOS only (there is no Flow Session on Android), and false on a build whose bridge does not have it.
 */
export function isFlowActive(): boolean {
  try {
    return native?.isFlowActive?.() === true;
  } catch {
    return false;
  }
}

/**
 * Read (and clear) any deep-link path the keyboard extension left for the app
 * — since keyboard extensions can't call openURL, they drop the target in the
 * shared App Group and the app picks it up here on foreground.
 *
 * Returns null when nothing is pending. Path shapes:
 *   "screen/<screenId>"  → navigate to that SDUI screen
 *   "openSettings"       → open the app's system settings page
 *
 * `maxAgeMs` is how fresh the tombstone must be to count (the server's number;
 * native keeps 45000 when it is absent or not positive).
 */
export function consumeKeyboardDeepLink(maxAgeMs?: number): string | null {
  const consume = native?.consumeKeyboardDeepLink;
  if (!consume || !native) return null;
  let s: string | undefined;
  if (typeof maxAgeMs === "number" && Number.isFinite(maxAgeMs) && maxAgeMs > 0) {
    try {
      s = consume.call(native, maxAgeMs);
      return s && s.length > 0 ? s : null;
    } catch {
      // An older binary takes no argument and rejects one before reading (or
      // clearing) anything — ask it the old way below.
    }
  }
  try {
    s = consume.call(native);
    return s && s.length > 0 ? s : null;
  } catch {
    return null;
  }
}

/**
 * Bump the "app is warm" timestamp in the shared App Group. The keyboard
 * extension consults this on every mic tap to decide whether it can hand off
 * to a suspended main app (fast) or has to open the primer screen (cold).
 * Called on every foreground transition of the main app.
 */
export function writeAppWarmHeartbeat(): void {
  try {
    native?.writeAppWarmHeartbeat?.();
  } catch {
    /* best-effort */
  }
}

/**
 * Read (and clear) any pending record request the keyboard left behind. The
 * main app calls this on foreground; if a request exists, we navigate to the
 * keyboard_record SDUI screen so recording starts immediately.
 * Returns null when nothing is pending.
 */
export function consumeKeyboardRecordRequest(): KeyboardRecordRequest | null {
  try {
    const r = native?.consumeKeyboardRecordRequest?.();
    if (!r || !r.sessionId) return null;
    return {
      sessionId: String(r.sessionId),
      requestedAtMs: Number(r.requestedAtMs) || 0,
      hostApp: String(r.hostApp ?? ""),
    };
  } catch {
    return null;
  }
}

/**
 * Finish a mic handoff: write the cleaned text to the App Group and fire a
 * Darwin notification the keyboard extension is listening on. The keyboard
 * observes the notification, reads the text, and inserts it at the cursor.
 * Invoked by the SDUI `completeKeyboardHandoff` action.
 */
export function completeKeyboardHandoff(sessionId: string, text: string): void {
  try {
    native?.completeKeyboardHandoff?.(sessionId, text);
  } catch {
    /* best-effort */
  }
}

/**
 * Abort a handoff (user cancelled the record screen). Fires the same
 * completion notification with an empty result so the keyboard stops waiting.
 */
export function cancelKeyboardHandoff(sessionId: string): void {
  try {
    native?.cancelKeyboardHandoff?.(sessionId);
  } catch {
    /* best-effort */
  }
}

/**
 * The month's numbers for the Home and Lock Screen widget — and, optional so
 * an older writer still fits, what the widget draws them with. Each absent
 * field keeps the widget's own literal (see WidgetLook in TailzuWidgets.swift).
 * Android has no Month widget any more (the X0 widget took its place), so
 * there the native setter is gone and this is a no-op.
 */
export interface WidgetMonth {
  used: number;
  total: number;
  remaining: number;
  earned: number;
  base: number;
  streak: number;
  entitled: boolean;
  updatedAt: number;
  /** The big number: words left on the free plan, words this month paid. */
  headline?: number;
  /** How full the line is, 0–1. */
  fraction?: number;
  /** The widget's words; `{n}` is a count where a template has one. */
  labels?: Record<string, string>;
  /** "#RRGGBB" / "#RRGGBBAA": ground, pale, mark. */
  colors?: Record<string, string>;
  /** 0–1: dim, rule, track. */
  alpha?: Record<string, number>;
  /** Where a tap on the widget goes. */
  url?: string;
  /** Seconds before the widget asks for a new timeline on its own. */
  refreshSec?: number;
  /** A subscriber's line: the words that would fill it. */
  span?: number;
  /** Whether the month shows the streak. Absent: it does not. */
  showStreak?: boolean;
  /** Whether the month shows the progress line. Absent: it does. */
  showProgress?: boolean;
}

/**
 * Hand the widget the month. Written as JSON to the App Group (iOS) or the
 * app's SharedPreferences (Android) and the widget is redrawn; the widget
 * never fetches anything itself. `null` clears it (sign-out): both widgets
 * read an empty value as "nothing yet". A no-op in a build without the bridge,
 * or a binary older than its widget.
 */
export function setWidgetMonth(month: WidgetMonth | null): void {
  try {
    native?.setWidgetMonth?.(month ? JSON.stringify(month) : "");
  } catch {
    // never let a widget stop the app
  }
}

/**
 * The widget theme: the colours and alphas every surface draws with (the month
 * widget AND the Live Activities), built from the server's widget.color.* /
 * widget.alpha.* flags. Unlike the month's own colours — which only exist once
 * month numbers have been published — this is written on EVERY bootstrap, so a
 * phone that has never seen month stats still gets the server's colours.
 *
 * "#RRGGBB" / "#RRGGBBAA" under `colors` (ground, pale, mark); 0–1 under
 * `alpha` (dim, rule, track). Every surface reads this key first, then the
 * month key, then its own literal — so a missing/old payload renders exactly as
 * before. `null` clears it (sign-out). No-op without the native function.
 */
export interface WidgetTheme {
  colors?: Record<string, string>;
  alpha?: Record<string, number>;
}

export function setWidgetTheme(theme: WidgetTheme | null): void {
  try {
    native?.setWidgetTheme?.(theme ? JSON.stringify(theme) : "");
  } catch {
    // never let a widget stop the app
  }
}

/**
 * Hand the Flow Live Activity its words (from the server's labels). Written to
 * the App Group; a running activity is redrawn. No-op without the native
 * function (Android, Expo Go, an older binary).
 */
export function setFlowActivityCopy(copy: FlowActivityCopy): void {
  try {
    native?.setFlowActivityCopy?.(JSON.stringify(copy ?? {}));
  } catch {
    // never let a widget stop the app
  }
}

/** One step of setup, as the server words it (the `liveActivity.setup` flag). */
export interface SetupActivityState {
  done: number;
  total: number;
  title: string;
  detail?: string;
  url?: string;
}

/**
 * Show setup's current step as a Live Activity, or end it with `null`. iOS
 * only; a no-op without the native function (Android, Expo Go, an older
 * binary).
 */
export function setSetupActivity(state: SetupActivityState | null): void {
  try {
    native?.setSetupActivity?.(state ? JSON.stringify(state) : "");
  } catch {
    // never let a Live Activity stop the app
  }
}

/**
 * Tell the Dictate control which screen arms the microphone ("screen/<id>").
 * No-op without the native function.
 */
export function setWidgetDictatePath(path: string): void {
  if (!path) return;
  try {
    native?.setWidgetDictatePath?.(path);
  } catch {
    // never let a widget stop the app
  }
}

/**
 * The Dictate control, as the server describes it: the screen that arms the
 * microphone plus the control's words (its label, SF Symbol and description).
 * Written to the App Group key `tulmi.widget.dictate`; the control reads the
 * words it can at render time (see DictateControl.swift), each falling back to
 * its own literal. The native setter also keeps the back-compat
 * `tulmi.widget.dictate.path` key current.
 *
 * Falls back to the older path-only setter when the binary predates this, so an
 * old native still learns the arming screen. No-op without either function.
 */
export interface WidgetDictate {
  path: string;
  label?: string;
  symbol?: string;
  description?: string;
}

export function setWidgetDictate(dictate: WidgetDictate): void {
  if (!dictate?.path) return;
  try {
    if (native?.setWidgetDictate) {
      native.setWidgetDictate(JSON.stringify(dictate));
    } else {
      // Older binary: only the arming screen crossed the bridge.
      native?.setWidgetDictatePath?.(dictate.path);
    }
  } catch {
    // never let a widget stop the app
  }
}

/**
 * THE QUICK-ACCESS WIDGET'S ROWS: "From your people", exactly as
 * GET /v1/widgets/now answered them (worded, linked, with their buttons
 * and the look). Written as JSON to the App Group key `tulmi.widget.now`
 * (iOS) or the app's `tulmi.widget` SharedPreferences (Android), and the
 * widget is redrawn. `null` clears it (sign-out): the widgets then show
 * their empty state. No-op without the native function (Expo Go, an older
 * binary).
 */
export function setWidgetNow(json: string | null): void {
  try {
    native?.setWidgetNow?.(json ?? "");
  } catch {
    // never let a widget stop the app
  }
}

/**
 * The widgets' own narrow token (POST /v1/widgets/token): it can only answer
 * this person's needs-you questions and tick their own tasks, and runs out in
 * a day. iOS keeps it in the shared Keychain (never UserDefaults) next to
 * where the session's is; Android in the app's private SharedPreferences.
 * `baseUrl` and `path` are where a widget's button posts. `null` deletes it
 * (sign-out, or the server switched answering in place off).
 */
export interface WidgetTokenInfo {
  token: string;
  expiresAt: number;
  baseUrl: string;
  path: string;
}

export function setWidgetToken(info: WidgetTokenInfo | null): void {
  try {
    native?.setWidgetToken?.(info ? JSON.stringify(info) : "");
  } catch {
    // never let a widget stop the app
  }
}

/**
 * One entry of the app icon's long-press list (iOS Home Screen quick actions,
 * Android app shortcuts), as the server lists it (app.quickActions.*).
 * `icon` is an SF Symbol on iOS and a drawable's name on Android. `url` opens
 * a screen (tulmi://screen/<id>); `arm`, iOS only, names the screen the
 * keyboard's App Group tombstone opens instead (the microphone's arming
 * screen, which a link may never open).
 *
 * `iconFile` is Android's way out of shipping a drawable per glyph: the path
 * of a PNG the app has already downloaded into its own files, drawn as an
 * adaptive icon from Android 8 (TailzuShortcuts.kt). The server sends `icon`
 * as well and always should — a binary from before that line, and Android 7.1,
 * ignore the file and use the named drawable.
 */
export interface QuickActionItem {
  id: string;
  title: string;
  subtitle?: string;
  icon?: string;
  /** Android only: a local PNG path (file:// or plain) for the shortcut's icon. */
  iconFile?: string;
  url: string;
  arm?: string;
}

/** Replace the long-press list. An empty list clears it. No-op without the native function. */
export function setQuickActions(items: QuickActionItem[]): void {
  try {
    native?.setQuickActions?.(JSON.stringify(items ?? []));
  } catch {
    // never let a shortcut stop the app
  }
}

/**
 * Read (and clear) the link a long-press quick action left for the app, or
 * null. iOS only: the system hands the chosen item to the app delegate, which
 * keeps its link until the app asks. (Android's shortcuts open their link
 * straight through the app's own deep-link intent filter.)
 */
export function consumeQuickAction(): string | null {
  try {
    const s = native?.consumeQuickAction?.();
    return s && s.length > 0 ? s : null;
  } catch {
    return null;
  }
}

/**
 * Be told when a quick action arrives while the app is already running (iOS).
 * The listener should consumeQuickAction(). Returns an unsubscribe.
 */
export function addQuickActionListener(listener: () => void): () => void {
  try {
    const sub = native?.addListener?.("onQuickAction", () => listener());
    return () => { try { sub?.remove(); } catch { /* gone */ } };
  } catch {
    return () => {};
  }
}

/**
 * THE X0 WIDGET'S GLANCE: GET /v1/shell/glance?v=2 as the app checked it
 * (src/widgets/glanceCore.ts cleanGlance; the contract is the backend's
 * docs/widget-glance-v2.md). Written as JSON under `x0.glance` to the App
 * Group (iOS; the widget kind space.tailzu.x0 is reloaded) or the app's
 * `tulmi.widget` SharedPreferences (Android; TailzuX0Widget redraws). The
 * bots' faces go beside it as files (glance.ts). `null` clears it
 * (sign-out): the widget then shows its empty state. No-op without the
 * native function (Expo Go, an older binary).
 */
export function setWidgetGlance(json: string | null): void {
  try {
    native?.setWidgetGlance?.(json ?? "");
  } catch {
    // never let a widget stop the app
  }
}

/**
 * THE "BOTS AT WORK" LIVE ACTIVITY (iOS 16.1+; contract §6). Each takes one
 * JSON object, BotsActivityRequest in src/widgets/glanceCore.ts:
 *
 *   { jobId, state: { bot, botName, face, task, stage, of, stageName, stages,
 *     startedAt, phase: "working" | "needs" | "done", question?, choices?,
 *     itemId?, itemKind?, decideLink?, result?, pr?: { number, url },
 *     minutes?, link }, dismissAfterSec? }
 *
 * start: a new activity for the job (none is running for it); update: the
 * running one shows `state`; end: it shows `state` and is dismissed after
 * `dismissAfterSec` seconds (0: at once); end with "" ends every one
 * (sign-out). No-ops on Android, in Expo Go and on a binary older than the
 * activity.
 */
export function startBotsActivity(json: string): void {
  try {
    native?.startBotsActivity?.(json);
  } catch {
    // never let a Live Activity stop the app
  }
}

export function updateBotsActivity(json: string): void {
  try {
    native?.updateBotsActivity?.(json);
  } catch {
    // never let a Live Activity stop the app
  }
}

export function endBotsActivity(json: string): void {
  try {
    native?.endBotsActivity?.(json);
  } catch {
    // never let a Live Activity stop the app
  }
}

/**
 * The running Bots at work activity's APNs push token (hex), once iOS has
 * handed it over; null when there is none (no activity, Android, server
 * pushes not set up, an older binary). The app registers it at
 * POST /v1/widgets/activity-token so the server can update the activity.
 */
export function botsActivityPushToken(): string | null {
  try {
    const t = native?.botsActivityPushToken?.();
    return typeof t === "string" && t.length > 0 ? t : null;
  } catch {
    return null;
  }
}

/**
 * Be told when the Bots at work activity's push token arrives or changes
 * (iOS: the native event "onBotsActivityPushToken", `{ token, jobId }`). The
 * listener gets the token (null when it went) and its job. Returns an
 * unsubscribe. glance.ts also reads botsActivityPushToken() after every
 * glance, so a token is registered even if an event is missed.
 */
export function addBotsActivityTokenListener(listener: (token: string | null, jobId: string | null) => void): () => void {
  try {
    const sub = native?.addListener?.("onBotsActivityPushToken", (e: unknown) => {
      const { token, jobId } = (e ?? {}) as { token?: unknown; jobId?: unknown };
      listener(
        typeof token === "string" && token.length > 0 ? token : null,
        typeof jobId === "string" && jobId.length > 0 ? jobId : null,
      );
    });
    return () => { try { sub?.remove(); } catch { /* gone */ } };
  } catch {
    return () => {};
  }
}

/**
 * A little time in the background while an answer goes out (iOS: the
 * system's background task, about half a minute). A notification's button
 * can run with the app away; without this the phone may put it to sleep
 * before the request is out. Returns a handle for endBackgroundWork, or -1
 * (Android, Expo Go, an older binary: nothing to ask for).
 */
export function beginBackgroundWork(): number {
  try {
    const id = native?.beginBackgroundWork?.();
    return typeof id === "number" ? id : -1;
  } catch {
    return -1;
  }
}

/** The time asked for is not needed any more. */
export function endBackgroundWork(id: number): void {
  if (id < 0) return;
  try {
    native?.endBackgroundWork?.(id);
  } catch {
    /* the system ends it on its own */
  }
}

/**
 * WHAT THIS BINARY CAN DO THAT A JAVASCRIPT UPDATE CANNOT ADD: native code or
 * an entitlement, named as TulmiBridgeModule.swift / .kt say them
 * ("timeSensitive", "glanceSteps"). An over-the-air update also reaches
 * binaries built before a feature, so the server is told only what this
 * returns (src/device/binaryCore.ts cleans it). [] in Expo Go and on an older
 * binary, which has no such function. Never throws.
 */
export function binaryFeatures(): unknown {
  try {
    return native?.binaryFeatures?.() ?? [];
  } catch {
    return [];
  }
}

/** May the iPhone's own speech recognition be used: "granted", "denied" (only Settings can change it) or "undetermined". Never prompts. */
export function speechStatus(): string {
  try {
    return native?.speechStatus?.() ?? "undetermined";
  } catch {
    return "undetermined";
  }
}

/** Ask for it. The same words; the system shows its box only the first time. */
export async function speechAsk(): Promise<string> {
  try {
    return (await native?.speechAsk?.()) ?? "undetermined";
  } catch {
    return "undetermined";
  }
}

/**
 * THE APPLE WATCH'S SIGN-IN (WatchLink.swift): the JSON the watch signs in with (src/watch/watchLink.ts), or null for signed
 * out. watchOS hands the latest one to the watch app, even while it is closed. iPhone only; a no-op elsewhere and on a binary
 * without the watch.
 */
export function setWatchLink(json: string | null): void {
  try {
    native?.setWatchLink?.(json ?? "");
  } catch {
    // never let the watch stop the app
  }
}

/** Null on Android, in Expo Go and on a binary without the watch. */
export function watchState(): WatchState | null {
  try {
    return native?.watchState?.() ?? null;
  } catch {
    return null;
  }
}

export function clearWatchKeyGone(): void {
  try {
    native?.clearWatchKeyGone?.();
  } catch {
    // nothing to do
  }
}
