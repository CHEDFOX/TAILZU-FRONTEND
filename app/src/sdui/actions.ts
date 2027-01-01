/**
 * The action interpreter — turns declarative ActionSpecs from the server into
 * real behavior. This is the "kitchen-sink" build: every action the app might
 * want to trigger from a backend JSON push is wired here. Missing SDK keys
 * (Sentry / PostHog / RevenueCat) no-op silently instead of throwing, so the
 * same binary works whether or not you fill env variables.
 */
import { setWakeOn, wakeYield } from "../media/wake";
import { tabTapped } from "./bots/tabTap";
import { list, num, str, txt } from "./knobs";
import { Alert, Linking, Platform, Share, Vibration } from "react-native";
import { manageElsewhere } from "../billing/elsewhere";
import * as Haptics from "expo-haptics";
import * as Clipboard from "expo-clipboard";
import * as WebBrowser from "expo-web-browser";
import * as ImagePicker from "expo-image-picker";
import * as DocumentPicker from "expo-document-picker";
import * as Sharing from "expo-sharing";
// expo-file-system 18+ (SDK 56) moved the classic constants/functions
// (cacheDirectory, downloadAsync, etc.) under /legacy. The new File-based API
// at the top level covers new code; for the existing downloadAsync flow the
// legacy import is the drop-in.
import * as FileSystem from "expo-file-system/legacy";
import * as MediaLibrary from "expo-media-library";
import * as LocalAuthentication from "expo-local-authentication";
import * as Notifications from "expo-notifications";
// NO expo-calendar, NO expo-contacts. The app keeps its own calendar on the
// server (calendar.addEvent below) and reads no one's contacts, so neither
// module is in the binary: Apple rejects purpose strings for permissions an
// app never asks for, and a linked EventKit or Contacts API without its
// purpose string fails the upload (ITMS-90683). See app.config.ts.
import * as Camera from "expo-camera";
import * as StoreReview from "expo-store-review";
import type { ActionRef, ActionSpec, Condition, ScreenResponse } from "./types";
import { Store } from "./state";
import { callEndpoint, invalidateScreens, settleAfterWrite, QuotaExceededError, expireBootstrap } from "./client";
import { HttpError } from "./client/errors";
import { signOutHere } from "../auth/supabaseClient";
import { trackEvent, identifyUser, resetAnalytics } from "../telemetry/analytics";
import { buyPackage, subscribeToProduct, restorePurchases, hasEntitlement } from "../billing/purchases";
import { registerForPushToken, unregisterPushToken } from "../notifications/push";
import { signingOut } from "../widgets/quickAccess";
import { completeKeyboardHandoff, cancelKeyboardHandoff, endFlowSession, speechAsk, speechStatus } from "../../modules/tulmi-bridge";
import { setLanguage } from "../storage";
import { armFlow } from "../widgets/flow";
import { isHandoffUrl, isOpenableUrl, isWebUrl, safeFileName } from "../security";
import { fillText, navParams, resolveValue } from "./fill";
import { playAudio, recordVoice, sendFile, stopAudio, uploadFile, type MediaIO } from "../media/media";
import { runOutboxAction } from "./offline/offline";
import { setSoundsOn } from "../media/sounds";
import { listenStream, makeStreamId, StreamTap } from "./live/askStream";
import { voiceLive, voiceStop } from "./voice/voiceLive";
import { voiceCall, voiceCallSet } from "./voice/callRealtime";
import { speakLine, stopSpeech } from "./voice/speech";
import { hasGone } from "./goneScreens";
import { locationGranted, locationRequest, runLocateArea } from "../device/locate";
// The phone's own things, build 8.9.1 (docs: perms2): each one action, each reaching the native module only through
// device/natives.ts, so an older binary finds nothing and says "unavailable".
import { runCalendarEditor, runCalendarSync } from "../device/calendar";
import { runRemindersSync } from "../device/reminders";
import { runFocusSync } from "../device/focus";
import { arrivalBackgroundGranted, arrivalBackgroundRequest, hasArrival, runArrivalSync } from "../device/arrival";
import { hasBinaryFeature } from "../device/binary";
import { hasMotion, motionGranted, motionRequest, watchDriving } from "../device/motion";
// Vocab 2 (pure/SPEC.md 2.2, 2.9, 2.10): the kernel's condition shape, the phone's own values, and the options
// `callEndpoint` gained. Each is reached only by an action that asks for it, so a screen that does not pays nothing.
import { LIMITS, compileProp, isEvaluable, networkPathOk, runProp, tryCompileExpr } from "./kernel/index.ts";
import type { CompiledProp } from "./kernel/index.ts";
import { scopeOf } from "./blocks/scope";
import { permCaps } from "../device/permCaps";
import { openQuietPhone } from "../device/quiet";
import { ARRIVAL_CAPABILITY, LOCATION_CAPABILITY, MOTION_CAPABILITY } from "./types";
import { clearLocal, removeLocal, setLocal } from "./local";
import { applyOptimistic, progressSink } from "./client/endpointCore";
import { runCallJoin, runCallLeave, runCallSet } from "./call";
import type { CallOptions } from "./client/endpointCore";
import { normalizePresentation } from "./shell/blocks/presentation";
import { noteBadNode } from "./safety";
import { subscribeHub } from "./live/subscribe";
import { runContactPick } from "../device/contact";
import { openHealthConnectSettings, runHealthSync } from "../device/health";

/**
 * HOW A SCREEN COMES UP (pure/SPEC.md 2.10): pushed, as a sheet, a modal, an overlay or a cross-fade. `push` is
 * the default and what every screen written before this gets, so nothing changes for them. The shell draws the
 * other four (shell/blocks/trees.tsx) for a client that has the `shell` block.
 */
export type { PresentSpec } from "./shell/blocks/presentation";

export interface NavApi {
  push: (screenId: string, params?: Record<string, any>, present?: import("./shell/blocks/presentation").PresentSpec) => void;
  /** Swap the top of the stack, leaving nothing behind to go back to. */
  replace: (screenId: string, params?: Record<string, any>, present?: import("./shell/blocks/presentation").PresentSpec) => void;
  back: () => void;
  switchTab: (tabId: string) => void;
  /** Whether the screen on show is that tab's own root (nothing opened over it): a tap on its icon is then a tap again. */
  onTabRoot?: (tabId: string) => boolean;
  reloadCurrent: () => void;
  refreshLocale: () => void;
  /**
   * Fetch the screen on show again and swap it in quietly, as a live update does (live.ts): no spinner, its Store
   * kept. Applied once `until` settles too (so a pill can say "Checking" for a moment). The new screen, or null when
   * another came up meanwhile; rejects when the fetch fails. Pull-a-bot's refresh (PullBot.tsx).
   */
  refreshQuietly?: (until?: Promise<unknown>) => Promise<ScreenResponse | null>;
}

export interface Ctx {
  store: Store;
  actions: Record<string, ActionSpec>;
  flags: Record<string, any>;
  labels: Record<string, string>;
  nav: NavApi;
  toast: (message: string, tone?: string) => void;
  event?: any;
  /**
   * A NODE THREW AND HAD NOTHING OF ITS OWN TO DRAW INSTEAD (Renderer.tsx, NodeBoundary).
   *
   * Nothing is the right answer almost everywhere: one row of one card goes missing and the screen carries on. The
   * sign-in screen is the exception — a tree with no way in is worse than no tree — so the gate passes a handler
   * that drops the whole thing and draws the app's own screen. Optional, and not called when the node has a
   * `fallback`: the server already said what to put there.
   */
  onNodeError?: (type: string, err: unknown) => void;
  /**
   * THE BLOCKS LIVE ON THIS SCREEN (pure/SPEC.md 2.0, principle 2): what the screen said it needs, kept to what
   * this client really has. Absent or empty on every screen written before vocab 2, which is what makes them
   * behave exactly as they did — no expressions, no rules, no new node types.
   */
  blocks?: readonly string[];
  /** The screen being drawn, for the reports the device sends back. */
  screenId?: string;
  /**
   * THE SHELL'S OWN IDENTITY FOR THIS SCREEN (`screenId:{params}`, SduiApp `shownKey`) — the same string it keys the
   * mount by. A screen that wants to remember something across leaving and coming back keys it by this, because two
   * bots share a screenId and are not the same page (components/scrollMemory.ts).
   */
  screenKey?: string;
  /**
   * What the motion and gesture blocks were given to talk to the renderer with (blocks/hosts.ts). Typed loosely
   * here so this file does not have to import a block it only passes through.
   */
  hosts?: { motion?: unknown; gesture?: unknown };
  /**
   * WHAT THIS SCREEN MAY SPEND (pure/SPEC.md 5.1): the expression and ops budget `ScreenBudget` keeps. Made once
   * per screen by ScreenTree; typed loosely here so this file does not import the renderer's glue.
   */
  budget?: unknown;
  /**
   * HOW DEEP ONE ACTION HAS CHAINED INTO ANOTHER (SPEC 5.1: at most 16). `runAction` puts the next number here
   * before it runs anything, so every `onSuccess`, `sequence` and `condition` under it carries the count and a
   * chain that points at itself stops instead of running out of stack.
   */
  depth?: number;
  /** The kernel, for `{ $ }` and `{ $t }` inside an action's own values (fill.ts). Set by `runAction`. */
  expr?: (value: unknown, opts?: { encode?: boolean }) => unknown;
}

/**
 * ONE EXPRESSION INSIDE AN ACTION (pure/SPEC.md 2.2), compiled once per source string.
 *
 * A rule's `value: { "$": "now()" }` and a call's `path: { "$t": "/v1/notes/{{ state.note.id }}" }` are the
 * SPEC's own examples, and neither worked: `resolveValue` only ever rewrote the `$state.` references, so the
 * object itself was stored, and a path that was not a string threw before the call was made.
 *
 * Small and bounded: a screen has a handful of action expressions, not one per row.
 */
const actionExprs = new Map<string, CompiledProp | null>();

function actionExpr(value: unknown, ctx: Ctx, opts?: { encode?: boolean }): unknown {
  const src = JSON.stringify(value) + (opts?.encode ? "#e" : "");
  let compiled = actionExprs.get(src);
  if (compiled === undefined) {
    try { compiled = compileProp(value, { encode: opts?.encode === true }); } catch { compiled = null; }
    if (actionExprs.size > 128) actionExprs.clear();
    actionExprs.set(src, compiled);
  }
  if (!compiled) {
    try { noteBadNode("action:expr"); } catch { /* reporting is never the next error */ }
    return undefined;
  }
  try {
    return runProp(compiled, scopeOf(ctx));
  } catch {
    try { noteBadNode("action:expr"); } catch { /* ignore */ }
    return undefined;
  }
}

/**
 * Refuse a purchase that belongs to another store, and say where it lives.
 *
 * The rule itself is in billing/elsewhere.ts, free of react-native so it can
 * be tested on its own — it is a decision about somebody's money made from
 * three booleans, and the alert around it is the easy half.
 *
 * Returns true when it handled the tap.
 */
function elsewhere(ctx: Ctx): boolean {
  const e = manageElsewhere(ctx.flags, Platform.OS, txt);
  if (!e) return false;
  Alert.alert(
    txt("billing.elsewhere.title", "You already subscribe"),
    e.message,
    e.action
      ? [
          { text: txt("billing.elsewhere.dismiss", "Not now"), style: "cancel" },
          { text: e.action.label, onPress: () => openExternal(e.action!.url, ctx) },
        ]
      : undefined,
  );
  return true;
}

export function evalCondition(cond: Condition | { expr: string } | undefined, ctx: Ctx): boolean {
  if (!cond) return true;
  // A malformed condition from the backend (e.g. `{ in: ["x"] }` missing its
  // array operand → `undefined.includes`) is evaluated at RENDER time inside
  // RenderNode. An uncaught throw there unwinds to the root and blanks the
  // whole screen, so any parse failure resolves to `false` (node hides) instead.
  try {
    // THE KERNEL'S OWN CONDITION SHAPE (SPEC 2.2), wherever a Condition was expected — INSIDE the try, and only
    // for a screen that asked for `expr`.
    //
    // `"expr" in cond` sat outside it, so `visibleIf: true`, or a condition the server sent as a string, threw a
    // TypeError where the old code caught it and hid the node: in render that reached NodeBoundary, and in the
    // sign-in gate it dropped the whole tree to the native screen. And it ran the evaluator for a screen that
    // never asked for the block, which "every block is OFF unless needed" forbids (SPEC 2.0 principle 2).
    if (typeof cond === "object" && !Array.isArray(cond) && "expr" in cond) {
      return ctx.blocks?.includes("expr") ? evalAnyCondition(cond, ctx) : true;
    }
    if ("eq" in cond) return resolveValue(`$state.${cond.eq[0]}`, ctx) === cond.eq[1];
    if ("neq" in cond) return resolveValue(`$state.${cond.neq[0]}`, ctx) !== cond.neq[1];
    if ("gt" in cond) return Number(resolveValue(`$state.${cond.gt[0]}`, ctx)) > cond.gt[1];
    if ("gte" in cond) return Number(resolveValue(`$state.${cond.gte[0]}`, ctx)) >= cond.gte[1];
    if ("lt" in cond) return Number(resolveValue(`$state.${cond.lt[0]}`, ctx)) < cond.lt[1];
    if ("lte" in cond) return Number(resolveValue(`$state.${cond.lte[0]}`, ctx)) <= cond.lte[1];
    if ("in" in cond) return Array.isArray(cond.in[1]) && cond.in[1].includes(resolveValue(`$state.${cond.in[0]}`, ctx));
    if ("contains" in cond) {
      // An ARRAY is tested for membership, not for a substring of its joined
      // form. Stringifying ["hinglish"] gives "hinglish", whose substring "hi"
      // would light up Hindi in a multi-select — a wrong answer that looks
      // right. Strings keep substring semantics.
      const v = resolveValue(`$state.${cond.contains[0]}`, ctx);
      return Array.isArray(v) ? v.includes(cond.contains[1]) : String(v ?? "").includes(cond.contains[1]);
    }
    if ("startsWith" in cond) return String(resolveValue(`$state.${cond.startsWith[0]}`, ctx) ?? "").startsWith(cond.startsWith[1]);
    if ("endsWith" in cond) return String(resolveValue(`$state.${cond.endsWith[0]}`, ctx) ?? "").endsWith(cond.endsWith[1]);
    if ("truthy" in cond) return !!ctx.store.get(cond.truthy);
    if ("falsy" in cond) return !ctx.store.get(cond.falsy);
    if ("flag" in cond) return !!ctx.flags[cond.flag];
    if ("entitled" in cond) return hasEntitlement(cond.entitled);
    if ("platform" in cond) return Platform.OS === cond.platform;
    if ("not" in cond) return !evalCondition(cond.not, ctx);
    if ("all" in cond) return cond.all.every((c) => evalCondition(c, ctx));
    if ("any" in cond) return cond.any.some((c) => evalCondition(c, ctx));
  } catch {
    return false;
  }
  return true;
}

/**
 * A CONDITION IN EITHER LANGUAGE (pure/SPEC.md 2.2).
 *
 * `commitIf` on a gesture, and anything else a block has to ask the screen, can be written as today's `Condition`
 * or as the kernel's `{ expr }`. Both are answered here, with `ui.*` — where the gesture just ended — in scope.
 * A condition this cannot work out is FALSE, never a throw: a slide-to-confirm that cannot be asked must not fire.
 */
export function evalAnyCondition(cond: unknown, ctx: Ctx): boolean {
  if (cond === undefined || cond === null) return true;
  if (typeof cond !== "object" || Array.isArray(cond)) return false;
  const src = (cond as { expr?: unknown }).expr;
  if (typeof src === "string") {
    try {
      const made = tryCompileExpr(src);
      if (!made.ok) return false;
      return !!made.expr.run(scopeOf(ctx));
    } catch {
      return false;
    }
  }
  return evalCondition(cond as Condition, ctx);
}

const linkFailed = (ctx: Ctx) => ctx.toast(txt("toast.openLinkFailed", "Couldn't open link"), "error");

/**
 * Hand a URL to the OS — only a scheme security.isOpenableUrl allows, and for
 * an assistant's hand-off (`handoff`) only a link on its list (isHandoffUrl).
 */
function openExternal(url: unknown, ctx: Ctx, handoff = false): void {
  const allowed = handoff ? isHandoffUrl(url) : isOpenableUrl(url);
  if (!allowed || typeof url !== "string") { console.warn("[sdui] openUrl refused:", String(url).slice(0, 80)); linkFailed(ctx); return; }
  Linking.openURL(url).catch(() => linkFailed(ctx));
}

/** Only files this app put in its own cache (a download, a picked file) leave it. */
const inCache = (path: unknown): boolean =>
  typeof path === "string" && !!FileSystem.cacheDirectory && path.startsWith(FileSystem.cacheDirectory) && !path.includes("..");

function spec(ref: ActionRef, ctx: Ctx): ActionSpec | null {
  if (typeof ref === "string") return ctx.actions[ref] ?? null;
  return ref;
}

/**
 * Defensive Camera permission request across expo-camera API generations:
 * older versions exported the method on the `Camera` class; newer ones
 * (SDK 51+) also expose it as a top-level module function. Fall through
 * every plausible shape so we don't crash on a version bump.
 */
async function requestCameraPermission(): Promise<{ granted: boolean; status?: string }> {
  const mod = Camera as any;
  const req =
    mod.requestCameraPermissionsAsync ??
    mod.Camera?.requestCameraPermissionsAsync ??
    mod.CameraView?.requestCameraPermissionsAsync ??
    mod.default?.requestCameraPermissionsAsync;
  if (typeof req !== "function") return { granted: false };
  try {
    const r = await req();
    return { granted: !!r?.granted, status: r?.status };
  } catch {
    return { granted: false };
  }
}

/** The read-only twin of the above: what IS the answer, without asking. */
async function getCameraPermission(): Promise<{ granted: boolean }> {
  const mod = Camera as any;
  const get =
    mod.getCameraPermissionsAsync ??
    mod.Camera?.getCameraPermissionsAsync ??
    mod.CameraView?.getCameraPermissionsAsync ??
    mod.default?.getCameraPermissionsAsync;
  if (typeof get !== "function") return { granted: false };
  try {
    return { granted: !!(await get())?.granted };
  } catch {
    return { granted: false };
  }
}

/**
 * THE OPTIONS `callEndpoint` GAINED (pure/SPEC.md 2.10, the `data` block).
 *
 * Built from the action's own keys and nothing else, and only when it carries one of them: an action without
 * them is sent down exactly the path it took before any of this existed. Every value is checked by
 * `client/endpointCore.ts` (the retry's shape, the cache's ttl, the multipart's files, the state paths), so this
 * only maps names onto names and fills in the two pieces that need the screen: where progress is written, and
 * the optimistic write to put back if it fails.
 */
/**
 * THE PATH AN ACTION NAMES, FILLED IN AND CHECKED (pure/SPEC.md 2.2, 5.1).
 *
 * Three ways in, one way out: today's `"/v1/history/$state.item.id"` tokens, the kernel's `{ "$t": … }` with its
 * holes encoded, and a plain literal. Null means it may not be called — which is the honest answer for a path
 * that came out with a scheme, a host, `..` or no `/v1/` at all, however it was spelled.
 */
function callPath(raw: unknown, ctx: Ctx): string | null {
  let path: unknown = raw;
  if (isEvaluable(raw)) {
    if (!ctx.blocks?.includes("expr")) return null;
    path = actionExpr(raw, ctx, { encode: true });
  } else if (typeof raw === "string" && raw.includes("$state.")) {
    path = raw.replace(/\$state\.[A-Za-z0-9_.]+/g, (m) => {
      const v = ctx.store.get(m.slice("$state.".length));
      return v == null ? "" : encodeURIComponent(String(v));
    });
  }
  if (typeof path !== "string" || !path) return null;
  // A path the server wrote by hand and has always sent is left alone; only a path something was PUT INTO is
  // held to the full rule, so this cannot refuse a call that works today.
  if (path !== raw && !networkPathOk(path)) return null;
  return path;
}

function callOptions(
  action: Extract<ActionSpec, { kind: "callEndpoint" }>,
  ctx: Ctx,
): { call: CallOptions; undo: (() => void) | null; sink: ReturnType<typeof progressSink> | null } | null {
  const a = action as unknown as Record<string, unknown>;
  const wants = ["multipart", "progressInto", "retry", "cache", "optimistic"].some((k) => a[k] !== undefined);
  if (!wants) return null;
  const call: CallOptions = {};
  if (a.retry !== undefined) call.retry = a.retry as CallOptions["retry"];
  if (a.cache !== undefined) call.cache = a.cache as CallOptions["cache"];
  if (a.multipart !== undefined) call.multipart = resolveValue(a.multipart, ctx) as CallOptions["multipart"];
  let sink: ReturnType<typeof progressSink> | null = null;
  if (a.progressInto !== undefined) {
    sink = progressSink((p, v) => ctx.store.set(p, v), a.progressInto);
    call.onProgress = sink.push;
  }
  const undo = a.optimistic !== undefined
    ? applyOptimistic(ctx.store, resolveValue(a.optimistic, ctx) as { path?: unknown; value?: unknown })
    : null;
  return { call, undo, sink };
}

/**
 * AN ACTION THIS SCREEN MAY NOT RUN (pure/SPEC.md 2.0 principle 2, 5.3).
 *
 * Running an action is this bundle's promise; whether a SCREEN may use one belongs to the block it came from.
 * A screen that did not name the block — or one whose block a kill switch turned off — gets the action's own
 * `onError`, which is where the server says what to do instead, and the server hears what it sent.
 */
/**
 * IS THERE LOCATION IN THIS BINARY AT ALL (perms/SPEC.md 5.2; pure/SPEC.md 3.4 point 5)?
 *
 * One JS check of the module's presence, the same one the server reads as `Location1`. Without it iOS has no
 * `locationAsk` to call and an older Android binary has no coarse permission in its manifest, so both answer
 * "denied" or "blocked" for something that was never built — and a screen then offers Settings for a switch that
 * does not exist.
 */
const hasLocation = (): boolean => permCaps().includes(LOCATION_CAPABILITY);
/** Motion & Fitness is in this binary only when the module's functions AND NSMotionUsageDescription are (perms2 9.2). */
const hasMotionCap = (): boolean => permCaps().includes(MOTION_CAPABILITY) && hasMotion();
/**
 * Arrival reminders are in this binary only when the module's functions AND the binary's own ability are (perms2 9.2). With
 * TULMI_ANDROID_ARRIVAL off there is no geofencing in the Android binary at all, so the capability is absent and
 * "backgroundLocation" answers `unsupported` — which is the truth, and which falls back to onDenied, so a screen written before
 * this behaves exactly as it does today.
 */
const hasArrivalCap = (): boolean => permCaps().includes(ARRIVAL_CAPABILITY) && hasArrival();

async function refuseBlock(block: string, action: unknown, ctx: Ctx): Promise<void> {
  try { noteBadNode(`block:${block}`); } catch { /* reporting is never the next error */ }
  ctx.store.set("lastError", { reason: `${block} is not on for this screen` });
  await runAction((action as { onError?: ActionRef }).onError, ctx);
}

/**
 * THE APP'S OWN CARD BEFORE EVERY SYSTEM PROMPT (pure/SPEC.md 3.4 point 4; Apple 5.1.1(iv), task #113).
 *
 * The server sets `primed: true` on a `requestPermission` that its own Continue button fired, and lint refuses
 * `primed: true` anywhere else. Everything else — a construction written in a hurry, a rule, a gesture — has to
 * be shown the app's card first, whatever tree the server sent. "Continue" and nothing else: an alert with a
 * "Not now" beside it is the exact shape the guideline forbids.
 */
function primedCard(permission: string): Promise<boolean> {
  return new Promise((resolve) => {
    let done = false;
    const once = (v: boolean) => { if (!done) { done = true; resolve(v); } };
    Alert.alert(
      txt(`perm.${permission}.title`, txt("perm.card.title", "One permission first")),
      txt(`perm.${permission}.body`, txt("perm.card.body", "The next screen is your phone asking. Nothing is used until you allow it.")),
      [{ text: txt("perm.card.continue", "Continue"), onPress: () => once(true) }],
      { cancelable: false, onDismiss: () => once(false) },
    );
  });
}

/**
 * What runs the follow-ups of a take, a sound, a listen, a spoken line or a live call: `event` is what $event means in one, and
 * `lasted` how long (ms) the thing it follows really went on, 0 for one that never started.
 *
 * WHAT REALLY WENT ON STARTS A NEW COUNT of how deep it is (LIMITS.actionDepth). A meeting is part after part and a talk turn after
 * turn, each started by the one before: counted as one chain, they went quiet by themselves after a few. What was over at once (an
 * empty line, a microphone that would not open) keeps the count, so an onError that starts again still ends; and none that starts
 * itself again for ever goes round faster than a screen's own timer may.
 */
const followUp = (ctx: Ctx) => (ref: ActionRef | undefined, event?: unknown, lasted = 0): Promise<void> => runAction(ref, {
  ...ctx,
  ...(event === undefined ? null : { event }),
  ...(lasted >= LIMITS.everyVisibleMs ? { depth: 0 } : null),
});

/** What a media action needs of the screen that ran it. */
function mediaIO(ctx: Ctx): MediaIO {
  return {
    // What the action was run with: a Paste key hands the picture it took ({ data }) to uploadFile's pick "clipboard".
    event: ctx.event,
    owner: ctx.store,
    get: (path) => ctx.store.get(path),
    set: (path, value) => ctx.store.set(path, value),
    run: followUp(ctx),
    yieldMic: wakeYield,
  };
}

export async function runAction(ref: ActionRef | undefined, outer: Ctx): Promise<void> {
  if (!ref) return;
  const action = spec(ref, outer);
  if (!action) return;

  // HOW DEEP, AND WHAT THE KERNEL MAY DO HERE (pure/SPEC.md 5.1, 2.2).
  //
  // One object, made once, and every nested `runAction` below passes it on — so the depth counts itself and a
  // chain of sixteen is the end of it (an action that runs itself used to run until the stack gave out). The
  // kernel is put in the same place, and only for a screen that asked for `expr`: `fill.ts` then works out a
  // `{ $ }` or `{ $t }` wherever an action carries a value, which is every example in SPEC 2.2 and 2.4.
  const depth = typeof outer.depth === "number" ? outer.depth : 0;
  if (depth >= LIMITS.actionDepth) {
    try { noteBadNode(`action:${LIMITS.actionDepth} deep`); } catch { /* ignore */ }
    return;
  }
  const wantsExpr = !outer.expr && !!outer.blocks?.includes("expr");
  const ctx: Ctx = {
    ...outer,
    depth: depth + 1,
    ...(wantsExpr ? { expr: (v: unknown, o?: { encode?: boolean }) => actionExpr(v, outer, o) } : null),
  };

  switch (action.kind) {
    // ------------------------------------------------------------------- nav
    // Params can be references too ("$state.ask.res.taskId"): the screen to
    // open is sometimes one an answer named — the task an ask just left
    // waiting for approval. Filled in as callEndpoint's body is; a literal
    // param goes as written. The server sends a reference only to a bundle
    // that says it can (ActionParams in the registry).
    case "navigate": {
      const params = navParams(action.params, ctx);
      // How it comes up (SPEC 2.10). Normalised here — a presentation this build does not know becomes `push`,
      // which is the one that always works — and only passed on for a screen whose client has the shell block.
      const present = ctx.blocks?.includes("shell") ? normalizePresentation(action) : undefined;
      if (action.replace) ctx.nav.replace(action.screenId, params, present);
      else ctx.nav.push(action.screenId, params, present);
      break;
    }
    case "navigateBack":
    case "dismiss": ctx.nav.back(); break;
    case "switchTab": ctx.nav.switchTab(action.tabId); break;
    // The address can be a reference ("$state.link.authorizeUrl"): a sign-in
    // page the server only knows after a call (callEndpoint ... assignTo)
    // cannot be written into the screen. Resolved here, then held to the same
    // checks as a literal one (openExternal / isWebUrl), so a state value
    // opens nothing a typed address could not.
    case "openUrl": openExternal(fillText(action.url, ctx, { encode: true }), ctx, action.handoff === true); break;
    case "openInAppBrowser":
      try {
        const url = fillText(action.url, ctx, { encode: true });
        if (!isWebUrl(url)) throw new Error("not a web page");
        await WebBrowser.openBrowserAsync(url);
      } catch { linkFailed(ctx); }
      break;
    case "openSettings": {
      const failed = () => ctx.toast(txt("toast.openSettingsFailed", "Couldn't open Settings"), "error");
      if (Platform.OS === "android" && action.target === "keyboard") {
        Linking.sendIntent("android.settings.INPUT_METHOD_SETTINGS").catch(() => Linking.openSettings().catch(failed));
      } else if (Platform.OS === "android" && action.target === "healthConnect" && openHealthConnectSettings()) {
        // Health Connect's own page opened
      } else {
        Linking.openSettings().catch(failed);
      }
      break;
    }

    // ------------------------------------------------------------ data / net
    // The tab you are on, tapped again: the screen's pull plays by itself and refreshes (bots/tabTap.ts); a screen with no
    // pull is refreshed quietly, and a host with no quiet refresh the plain way.
    // A file the phone already has (a Camera node's picture), to one of our paths (media.ts sendFile).
    case "sendFile": {
      const a = action as { uri?: unknown; path?: unknown; field?: unknown; mime?: unknown; onSuccess?: ActionRef; onError?: ActionRef };
      const ok = await sendFile({ ...a, uri: resolveValue(a.uri, ctx) });
      await runAction(ok ? a.onSuccess : a.onError, ctx);
      break;
    }
    // "Hey Xo" on this phone, on or off (media/wake.ts): remembered here, and the listener follows at once.
    case "wakeSet": setWakeOn((action as { on?: unknown }).on !== false); break;
    case "tabAgain": {
      if (tabTapped()) break;
      if (ctx.nav.refreshQuietly) { await ctx.nav.refreshQuietly().catch(() => null); break; }
      await runAction({ kind: "refresh" }, ctx);
      break;
    }
    case "refresh":
      // A refresh means "the server knows something I don't" — so drop the
      // cache first, or reloadCurrent would happily re-serve the copy we are
      // trying to get past.
      invalidateScreens();
      ctx.nav.reloadCurrent();
      break;
    case "callEndpoint": {
      // `stream`: the answer's words, written into state as they come over the live socket (askStream.ts).
      let unlisten: (() => void) | null = null;
      // An optimistic write to put back if the call fails, and the progress sink to flush when it ends (SPEC 2.10).
      let undo: (() => void) | null = null;
      let sink: { push(p: { loaded: number; total: number; pct: number }): void; flush(): void } | null = null;
      try {
        let body = action.body != null ? resolveValue(action.body, ctx) : undefined;
        const streamPath = typeof action.stream === "string" && action.stream ? action.stream : "";
        if (streamPath && body && typeof body === "object" && !Array.isArray(body)) {
          const id = makeStreamId();
          ctx.store.set(streamPath, { id, text: "", step: "" });
          const tap = new StreamTap((patch) => { for (const k of Object.keys(patch)) ctx.store.set(`${streamPath}.${k}`, (patch as Record<string, unknown>)[k]); });
          unlisten = listenStream(id, (d) => tap.take(d));
          body = { ...(body as Record<string, unknown>), streamId: id };
        }
        // Paths can carry state too: "/v1/history/$state.item.id".
        //
        // resolveValue only rewrites a string that IS a reference; a path is a
        // string that CONTAINS one, so it was being sent literally — inside a
        // list row that meant deleting the row hit /v1/history/$state.item.id
        // and 404'd. Tokens run to the first character that cannot be part of a
        // path segment.
        //
        // AND A PATH CAN BE AN EXPRESSION (SPEC 2.2): `path: { "$t": "/v1/notes/{{ state.note.id }}" }`, with
        // every hole encoded. `action.path.includes` on an object threw, so the SPEC's own example never made a
        // call at all; and whichever way it was written the result is checked before it is sent, so a filled
        // value holding ".." or a host cannot climb out of our API (SPEC 5.1, network).
        const path = callPath(action.path, ctx);
        if (path === null) {
          try { noteBadNode("action:path"); } catch { /* ignore */ }
          await runAction(action.onError, ctx);
          break;
        }
        // THE OPTIONS THE DATA BLOCK ADDED (SPEC 2.10): multipart, progress, retry, cache and an optimistic
        // write. Built only when the action carries one of them and the screen has the block, so every call
        // written before this takes the same no-options path it always did.
        // KEPT UNTIL THE PHONE CAN SEND IT (SPEC 2.10: `queue: "outbox"`, "which subsumes Outbox").
        //
        // Nothing read `queue` at all, although the contract and the data block's own spec both promise it — so a
        // write made with no connection was sent into nothing and lost, which is the one thing the outbox exists
        // to stop. The outbox sends at once when there IS a connection and keeps the order when there is not.
        // `onSuccess` runs on the keeping, not on the answer: a queued write has no answer yet, and `assignTo`
        // therefore gets nothing.
        const dataOn = ctx.blocks?.includes("data");
        const queued = dataOn && (action as { queue?: unknown }).queue === "outbox"
          && (action.method ?? "GET").toUpperCase() !== "GET";
        if (queued) {
          const a = action as { queueLabel?: unknown; queueSub?: unknown };
          await runOutboxAction({
            op: "add",
            path,
            body: body ?? {},
            label: typeof a.queueLabel === "string" && a.queueLabel ? a.queueLabel : txt("outbox.queued", "Waiting to send"),
            sub: typeof a.queueSub === "string" ? a.queueSub : "",
          }, ctx);
          await runAction(action.onSuccess, ctx);
          break;
        }
        const opts = dataOn ? callOptions(action, ctx) : null;
        if (opts?.undo) undo = opts.undo;
        sink = opts?.sink ?? null;
        const res = await callEndpoint(action.method, path, body, opts?.call);
        // Any write can change what a screen renders. A screen kept for long is dropped (a settings toggle that sticks,
        // not one that appears to revert when you navigate back); one checked on every visit anyway is kept and checked
        // again on its next one, so the other tabs still open at once after a message is sent (client/screens.ts).
        if (action.method && action.method.toUpperCase() !== "GET") settleAfterWrite();
        if (action.assignTo) ctx.store.set(action.assignTo, res);
        await runAction(action.onSuccess, ctx);
        if (action.path === "/v1/profile" && body != null && typeof body === "object" && "language" in body) {
          // The keyboard reads its language from the App Group, and that was
          // only ever written by the first-launch pick. A change made here in
          // Settings updated the profile and the app's locale but left the
          // keyboard dictating and refining in the OLD language — a Hindi
          // speaker who picked English at first launch and switched later got
          // Hindi speech "refined" toward English. Mirror it every time.
          const code = (body as { language?: unknown }).language;
          if (typeof code === "string" && code) {
            try { await setLanguage(code); } catch { /* storage only; never block the save */ }
          }
          ctx.nav.refreshLocale();
        }
      } catch (err) {
        // The free-plan cap is not an error to apologise for. Every one of
        // these calls carries a generic "check your connection" toast, and
        // that is what a user who had simply run out of free words was told —
        // so the one thing that would have helped, the paywall, was the one
        // thing they never saw.
        // An optimistic write is put back the moment the call fails (SPEC 2.10), before anything else is decided.
        if (undo) { try { undo(); } catch { /* the store is already back or gone */ } undo = null; }
        if (err instanceof QuotaExceededError) {
          // The bootstrap still says there are words left; let the next
          // foreground ask again instead of waiting out its TTL.
          expireBootstrap();
          // Which screen answers "out of words" is the server's call.
          ctx.nav.push(str("quota.screenId", "paywall"));
          break;
        }
        // What the server said about it, for the failure's own toast ("$state.lastError.message"); nothing when it said nothing.
        ctx.store.set("lastError", err instanceof HttpError && err.server ? err.server : null);
        await runAction(action.onError, ctx);
      } finally {
        // A moment more: the last words can come over the socket just after the answer.
        if (unlisten) setTimeout(unlisten, 600);
        // The last progress reading is written even when it was held back by the every-100-ms rule.
        if (sink) { try { sink.flush(); } catch { /* the screen may already be gone */ } }
      }
      break;
    }

    // -------------------------------------------------------------- state
    case "setState": ctx.store.set(action.path, resolveValue(action.value, ctx)); break;
    case "toggleState": ctx.store.toggle(action.path); break;
    // Add or remove one value in an array at `path` — the primitive a
    // multi-select needs and the only one the store could not express. `min`
    // keeps a required choice from being emptied: with min 1, unchecking the
    // last item does nothing rather than leaving the user with no answer.
    case "toggleInArray": {
      const cur = ctx.store.get(action.path);
      const list = Array.isArray(cur) ? [...cur] : [];
      const value = resolveValue(action.value, ctx);
      const at = list.indexOf(value);
      if (at >= 0) {
        if (list.length <= Number(action.min ?? 0)) break;
        list.splice(at, 1);
      } else {
        list.push(value);
      }
      ctx.store.set(action.path, list);
      break;
    }
    // Push onto an array at `path`. The primitive a THREAD needs: a screen
    // whose content grows turn by turn cannot be expressed by setState, which
    // only ever replaces. `max` drops from the front, so a long conversation
    // bounds its own memory instead of growing until the screen stutters.
    case "appendState": {
      const cur = ctx.store.get(action.path);
      const list = Array.isArray(cur) ? [...cur] : [];
      list.push(resolveValue(action.value, ctx));
      const max = Number(action.max ?? 0);
      ctx.store.set(action.path, max > 0 && list.length > max ? list.slice(-max) : list);
      break;
    }
    case "incrementState": {
      const cur = Number(ctx.store.get(action.path) ?? 0);
      ctx.store.set(action.path, cur + (action.by ?? 1));
      break;
    }
    case "clearState": ctx.store.set(action.path, undefined); break;

    // ---------------------------------------------------------- feedback
    case "haptic":
      if (Platform.OS === "ios") {
        try {
          switch (action.style) {
            case "light": await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); break;
            case "medium": await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); break;
            case "heavy": await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy); break;
            case "selection": await Haptics.selectionAsync(); break;
            case "success": await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); break;
            case "warning": await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning); break;
            case "error": await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error); break;
          }
        } catch { /* haptics blocked in some contexts — ignore */ }
      } else {
        Vibration.vibrate(
          action.style === "heavy" ? num("haptics.android.heavyMs", 30)
          : action.style === "medium" ? num("haptics.android.mediumMs", 18)
          : action.style === "success" ? list<number>("haptics.android.successPattern", [0, 15, 40, 15])
          : action.style === "error" ? list<number>("haptics.android.errorPattern", [0, 15, 40, 15, 40, 15])
          : num("haptics.android.lightMs", 10),
        );
      }
      break;
    case "toast":
      // Resolve placeholders ($event / $state.x / …) so an action can echo the
      // real reason it was fired — e.g. onError toasts can show the actual mic
      // failure instead of a hardcoded generic string.
      // Nothing to say is said by no toast at all.
      { const m = fillText(action.message, ctx); if (m) ctx.toast(m, action.tone); }
      break;
    case "snackbar":
      // Reuse toast under the hood — the Snackbar UI treatment can be added
      // via an OTA once the SDUI screen using it is authored.
      { const m = fillText(action.message, ctx); if (m) ctx.toast(m, "info"); }
      break;
    // The phone's own voice (voice/speech.ts). "$state.x" in the words is filled in (a call's opening line is an answer's); loud
    // and onDone (BOT_CALL_CAPABILITY) set the speaker first and run what comes next once it has been said.
    case "speak":
      await speakLine({ ...action, text: fillText(action.text, ctx) }, { owner: ctx.store, run: followUp(ctx) });
      break;
    case "stopMedia":
      stopSpeech();
      break;
    case "confetti":
      // Confetti component is authored on-screen and triggered by toggling
      // state; the action is a convenience toggler for `_confetti`.
      ctx.store.set("_confetti", (ctx.store.get("_confetti") ?? 0) + 1);
      break;

    // ------------------------------------------------- system / share / clip
    case "share":
      try {
        await Share.share({ message: action.text ?? "", url: action.url, title: action.title });
      } catch { ctx.toast(txt("toast.shareFailed", "Couldn't open share sheet"), "error"); }
      break;
    case "shareFile":
      try {
        if (!inCache(action.path)) throw new Error("not a file this app made");
        if (await Sharing.isAvailableAsync()) {
          await Sharing.shareAsync(action.path, { mimeType: action.mimeType });
        }
      } catch { ctx.toast(txt("toast.shareFileFailed", "Couldn't share file"), "error"); }
      break;
    case "copyToClipboard":
      try {
        // A row copies its own text: "$state.item.output" is the line, not
        // the words to put on the clipboard.
        const text = fillText(action.text, ctx);
        if (!text) break;
        await Clipboard.setStringAsync(text);
        const said = fillText(action.toastMessage, ctx);
        if (said) ctx.toast(said, "success");
      } catch { ctx.toast(txt("toast.copyFailed", "Couldn't copy"), "error"); }
      break;
    // CopyImage: a chat's picture on the clipboard as a picture (a long press on it). Fetched to the cache, read, put on the
    // clipboard, and the cache copy removed. https only: it is always one of our own signed links.
    case "copyImage": {
      let tmp = "";
      try {
        const url = fillText(action.url, ctx);
        if (!isWebUrl(url) || !/^https:\/\//i.test(url)) throw new Error("not an https address");
        tmp = `${FileSystem.cacheDirectory}tz-copy-${Date.now().toString(36)}`;
        const res = await FileSystem.downloadAsync(url, tmp);
        if (res.status && (res.status < 200 || res.status >= 300)) throw new Error(`copyImage ${res.status}`);
        const b64 = await FileSystem.readAsStringAsync(res.uri, { encoding: FileSystem.EncodingType.Base64 });
        if (!b64) throw new Error("copyImage: nothing came");
        await Clipboard.setImageAsync(b64);
        const said = fillText(action.message, ctx) || txt("toast.pictureCopied", "Picture copied");
        if (said) ctx.toast(said, "success");
      } catch { ctx.toast(txt("toast.copyFailed", "Couldn't copy"), "error"); }
      finally { if (tmp) FileSystem.deleteAsync(tmp, { idempotent: true }).catch(() => {}); }
      break;
    }
    case "readClipboard":
      try {
        // Nothing on it (or the paste not allowed) leaves what was typed, as the window does.
        const s = await Clipboard.getStringAsync();
        if (s) ctx.store.set(action.assignTo, s);
      } catch { /* no clipboard access */ }
      break;
    case "sms":
      Linking.openURL(`sms:${action.number ?? ""}${action.body ? `?body=${encodeURIComponent(action.body)}` : ""}`).catch(() => ctx.toast(txt("toast.smsFailed", "Couldn't open Messages"), "error"));
      break;
    case "email":
      Linking.openURL(`mailto:${action.to ?? ""}?subject=${encodeURIComponent(action.subject ?? "")}&body=${encodeURIComponent(action.body ?? "")}`).catch(() => ctx.toast(txt("toast.emailFailed", "Couldn't open Mail"), "error"));
      break;
    case "phone":
      Linking.openURL(`tel:${action.number}`).catch(() => ctx.toast(txt("toast.phoneFailed", "Couldn't dial"), "error"));
      break;
    case "download": {
      try {
        if (!isWebUrl(action.url)) throw new Error("not a web address");
        // A name, never a path: "../" would write outside the cache directory.
        const fileName = safeFileName(action.filename, `${str("download.filePrefix", "tulmi-")}${Date.now()}`);
        const dest = `${FileSystem.cacheDirectory}${fileName}`;
        const res = await FileSystem.downloadAsync(action.url, dest);
        if (res.status && (res.status < 200 || res.status >= 300)) throw new Error(`download ${res.status}`);
        ctx.store.set("_lastDownload", res.uri);
        // MediaSave: the file the app just made, saved or handed on, in one tap (a later action could never name this path).
        if (action.then === "photos") {
          const perm = await MediaLibrary.requestPermissionsAsync();
          if (!perm.granted) { ctx.toast(txt("toast.photosDenied", "Photos permission denied"), "error"); break; }
          await MediaLibrary.saveToLibraryAsync(res.uri);
          ctx.toast(txt("toast.photosSaved", "Saved to Photos"), "success");
        } else if (action.then === "files") {
          if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(res.uri, action.mimeType ? { mimeType: action.mimeType } : undefined);
        }
        await runAction(action.onSuccess, ctx);
      } catch {
        await runAction(action.onError, ctx);
      }
      break;
    }
    case "saveToPhotos": {
      try {
        if (!inCache(action.path)) throw new Error("not a file this app made");
        const perm = await MediaLibrary.requestPermissionsAsync();
        if (!perm.granted) { ctx.toast(txt("toast.photosDenied", "Photos permission denied"), "error"); break; }
        await MediaLibrary.saveToLibraryAsync(action.path);
        ctx.toast(txt("toast.photosSaved", "Saved to Photos"), "success");
      } catch { ctx.toast(txt("toast.photosFailed", "Couldn't save"), "error"); }
      break;
    }

    // ------------------------------------------------------ media pickers
    case "pickImage": {
      try {
        const source = action.source ?? "library";
        const quality = num("media.pickImageQuality", 0.8);
        const pick = source === "camera"
          ? await ImagePicker.launchCameraAsync({ quality })
          : await ImagePicker.launchImageLibraryAsync({ quality });
        if (!pick.canceled && pick.assets && pick.assets[0]) {
          ctx.store.set(action.assignTo, pick.assets[0]);
          await runAction(action.onSuccess, ctx);
        }
      } catch { await runAction(action.onError, ctx); }
      break;
    }
    case "pickDocument": {
      try {
        const res = await DocumentPicker.getDocumentAsync({ type: action.types ?? ["*/*"] });
        if (!res.canceled && res.assets && res.assets[0]) {
          ctx.store.set(action.assignTo, res.assets[0]);
          await runAction(action.onSuccess, ctx);
        }
      } catch { await runAction(action.onError, ctx); }
      break;
    }
    // Send a picked file, play a sound, speak into a field (media.ts): each
    // belongs to this screen's store, and stops when the screen goes.
    case "uploadFile": await uploadFile(action, mediaIO(ctx)); break;
    case "playAudio": await playAudio(action, mediaIO(ctx)); break;
    case "stopAudio": stopAudio(); break;
    // The wake listener (media/wake.ts) lets go of the microphone first, each time something else is about to take it (yieldMic):
    // asked for by what takes it, so that a stop, or the screen going, meanwhile is seen.
    case "recordVoice": await recordVoice(action, mediaIO(ctx)); break;
    // Live words, turn by turn (voice/voiceLive.ts): it returns once listening has started, not when the session ends.
    case "voiceLive":
      await voiceLive(action, {
        owner: ctx.store,
        set: (path, value) => ctx.store.set(path, value),
        run: followUp(ctx),
        cond: (c) => evalCondition(c, ctx),
        yieldMic: wakeYield,
      });
      break;
    case "voiceStop": voiceStop(ctx.store); break;
    // A live voice call (voice/callRealtime.ts): it returns once the call is up or has fallen back, not when the call ends.
    // Only a binary that has the live client is ever sent it (VoiceRealtime); on any other it falls back to the turn call.
    case "voiceCall":
      await voiceCall(action, {
        owner: ctx.store,
        set: (path, value) => ctx.store.set(path, value),
        run: followUp(ctx),
        yieldMic: wakeYield,
      });
      break;
    // Warm or end: it returns at once, so the answer that follows a warm in a sequence is not held up by the microphone.
    case "voiceCallSet":
      voiceCallSet(action.op, {
        owner: ctx.store,
        set: (path, value) => ctx.store.set(path, value),
        run: followUp(ctx),
        yieldMic: wakeYield,
      });
      break;
    // Keep an ask to send once the phone is online, take one out, try one again (offline.tsx).
    case "outbox": await runOutboxAction(action, ctx); break;
    // A setting kept on this phone (sounds.ts): the Sounds switch, honoured at once.
    case "devicePref":
      if (action.key === "sounds") setSoundsOn(resolveValue(action.value, ctx) !== false);
      break;
    // WHAT THIS PHONE REMEMBERS (SPEC 2.9, the `local` block): a hint dismissed, a draft, a last choice. Its own
    // namespace, capped, never a secret, and cleared on sign-out — localCore.ts holds every one of those rules,
    // and says why when it refuses, which is what the action's own `onError` is told.
    //
    // AND ONLY FOR A SCREEN THAT NAMED THE BLOCK. The registry's own comment says "a screen that does not name
    // the block never gets them", and nothing checked — so `sdui.off: ["local"]` stopped nothing, and a screen
    // written before any of this could write to the phone's memory.
    case "local.set": {
      if (!ctx.blocks?.includes("local")) { await refuseBlock("local", action, ctx); break; }
      const r = setLocal((action as { path: string }).path, resolveValue((action as { value?: unknown }).value, ctx));
      if (!r.ok) { ctx.store.set("lastError", { reason: r.reason }); await runAction((action as { onError?: ActionRef }).onError, ctx); }
      break;
    }
    // LISTEN TO A TOPIC (SPEC 2.10, the `data` block): what arrives on the live socket is written into state,
    // replacing, appending or merging. The hub holds the screen's own rules (4 topics, 64 KB a message, 20
    // merges a second) and drops them all when the screen goes; a screen without the block subscribes to nothing.
    case "subscribe": {
      if (!ctx.blocks?.includes("data")) break;
      subscribeHub()?.add(ctx.screenId ?? "", action);
      break;
    }
    // ONE OF OUR OWN CALLS (the `call` block, TAILZU-BACKEND/docs/rooms.md). The block takes a seat, holds the connection, and writes
    // who is in the call into the screen's state; the screen's own words, tiles and buttons are expressions over that. The seat is a
    // bearer and never reaches the state. Leaving the screen hangs up (ScreenHost), so a microphone is never left open behind a screen.
    case "call.join": {
      if (!ctx.blocks?.includes("call")) { await refuseBlock("call", action, ctx); break; }
      if (hasGone(ctx.store)) break;
      const a = action as unknown as import("./call").JoinAction;
      await runCallJoin(a, {
        post: (path, body) => callEndpoint("POST", path, body),
        write: (path, value) => ctx.store.set(path, value),
        screenId: ctx.screenId ?? "",
        run: (ref) => runAction(ref as ActionRef, ctx),
      });
      break;
    }
    case "call.set": {
      if (!ctx.blocks?.includes("call")) { await refuseBlock("call", action, ctx); break; }
      const a = action as unknown as { op: "mic" | "cam" | "speaker" | "flip"; value?: boolean };
      await runCallSet(a.op, a.value);
      break;
    }
    case "call.leave": {
      if (!ctx.blocks?.includes("call")) { await refuseBlock("call", action, ctx); break; }
      await runCallLeave();
      break;
    }
    case "local.remove": {
      if (!ctx.blocks?.includes("local")) { await refuseBlock("local", action, ctx); break; }
      const r = removeLocal((action as { path: string }).path);
      if (!r.ok) { ctx.store.set("lastError", { reason: r.reason }); await runAction((action as { onError?: ActionRef }).onError, ctx); }
      break;
    }
    case "scanQR":
      // Full QR scanning requires the Camera component mounted in-screen with
      // a barcode callback. The action here requests the permission so the
      // on-screen component can start scanning immediately once mounted.
      try {
        const perm = await requestCameraPermission();
        ctx.store.set("_qrPermission", perm.granted);
      } catch { await runAction(action.onError, ctx); }
      break;

    // ------------------------------------------------------- permissions
    case "requestPermission": {
      try {
        let granted = false;
        // DENIED ONCE IS NOT THE SAME AS DENIED FOREVER, AND THE SCREEN HAS TO
        // KNOW WHICH.
        //
        // iOS shows a permission dialog once per install. After that — the
        // user tapped Don't Allow, or turned the switch off in Settings —
        // requesting returns denied instantly and draws nothing. The Allow
        // button on the onboarding screen then does visibly nothing, which
        // reads as a broken button rather than as a decision already on
        // record, and there is nowhere left to go except Settings.
        //
        // `canAskAgain` is the only thing that separates the two, and it was
        // being thrown away. When it is false the backend gets `onBlocked`, so
        // it can offer Settings instead of asking again for something the
        // system will not ask for.
        let blocked = false;
        // AND A THIRD ANSWER: NOT IN THIS BINARY (SPEC 2.9, V0's contract reconcile). Contacts, calendar and
        // tracking have no module here, and photos has none on Android, so "denied" was a lie: it reads as "the
        // person said no", and a screen then offers Settings for a switch that is not there. `unsupported` is
        // the truth, and `onUnsupported` falls back to `onDenied`, so a screen that has not been taught the
        // difference behaves exactly as it does today.
        let unsupported = false;
        // ONE APP CARD BEFORE THE SYSTEM PROMPT (SPEC 3.4 point 4). `primed: true` means the server's own card's
        // Continue button fired this, so the card has already been shown; without it, ours is.
        if (action.primed !== true) {
          const went = await primedCard(String(action.permission));
          if (!went) break;
        }
        switch (action.permission) {
          case "microphone": {
            const AudioMod = await import("expo-audio");
            const p = await (AudioMod as any).AudioModule?.requestRecordingPermissionsAsync?.();
            granted = !!p?.granted;
            blocked = !granted && p?.canAskAgain === false;
            break;
          }
          case "camera": granted = (await requestCameraPermission()).granted; break;
          case "notifications": granted = (await Notifications.requestPermissionsAsync()).granted; break;
          case "photoLibrary":
            // Android's system picker needs no permission and READ_MEDIA_* is blocked on purpose (app.config.ts),
            // so there is nothing here to grant.
            if (Platform.OS === "android") { unsupported = true; break; }
            granted = (await MediaLibrary.requestPermissionsAsync()).granted;
            break;
          case "contacts":
          case "calendar":
            // NOT IN THIS BUILD: neither module is linked (see the imports). Contacts has no permission at all: the
            // contact.pick action uses the system picker.
            // `unsupported`, so a screen can say "this build cannot" rather than offering Settings for a switch
            // that is not there; it falls back to onDenied, which is what fired here before.
            console.warn(`[sdui] requestPermission('${action.permission}'): not built in — unsupported`);
            unsupported = true;
            break;
          case "tracking":
            // NOT IN THIS BUILD, deliberately. Shipping the ATT prompt means
            // shipping NSUserTrackingUsageDescription, and App Store Connect
            // refuses to publish an App Privacy card for a binary that CAN ask
            // to track until you declare which data does the tracking. None
            // does. Nothing has ever sent permission:"tracking" either, so the
            // key bought a blocked submission and no feature.
            //
            // `unsupported` rather than silent, so a caller learns the answer instead of waiting. Restoring it is
            // the plugin, the usage string, and a new build — plus a truthful tracking declaration, which is the
            // part that should give anyone pause.
            console.warn('[sdui] requestPermission("tracking"): not built in — unsupported');
            unsupported = true;
            break;
          case "location": {
            // NOT IN EVERY BINARY (SPEC 3.4 point 5). Without TulmiPerms.locationArea there is no location in
            // this build at all: on iOS `ask()` answers "denied" because the module function is missing, and on
            // an older Android binary the coarse permission is not in the manifest, so the request comes back
            // never_ask_again — which reads as "blocked" and makes a screen offer Settings for a switch that
            // does not exist. The capability is the honest test, and `unsupported` the honest answer.
            if (!hasLocation()) { unsupported = true; break; }
            // While using the app only, approximate first (device/locate.ts). The coordinate never reaches JS.
            const r = await locationRequest();
            granted = r.granted;
            blocked = r.blocked;
            break;
          }
          case "motion": {
            // MOTION & FITNESS (perms2 5.2), in a binary that carries it: on the iPhone the usage string (calling CoreMotion
            // without it crashes), on Android the ACTIVITY_RECOGNITION permission behind TULMI_ANDROID_MOTION and a phone with
            // a step counter. So the capability — not a guess — is the test, and `unsupported` is the honest answer anywhere
            // else. Steps for a fitness bot go through health.sync; this is the grant on its own, for "Wait while I'm driving".
            if (!hasMotionCap()) { unsupported = true; break; }
            const m = await motionRequest();
            granted = m.granted;
            blocked = m.blocked;
            break;
          }
          case "speech": {
            // The iPhone's own speech recognition, for a dictation with no internet, in a binary that carries it (its usage
            // string is what the system shows). Android needs no yes of its own for it: the microphone's is enough.
            if (!hasBinaryFeature("offlineSpeech")) { unsupported = true; break; }
            const s = await speechAsk();
            granted = s === "granted";
            blocked = s === "denied";
            break;
          }
          case "backgroundLocation": {
            // ANDROID'S SECOND STEP ("Allow all the time"), and ANDROID ONLY: on the iPhone the system itself watches the
            // region, so there is nothing of the kind to ask for and the honest answer is `unsupported` rather than a denial.
            //
            // It is a REQUEST, not openSettings: on API 30+ the system opens the app's own location page and answers when the
            // person comes back, so the screen learns whether they granted it. Only `blocked` falls back to plain openSettings.
            if (Platform.OS !== "android" || !hasArrivalCap()) { unsupported = true; break; }
            const b = await arrivalBackgroundRequest();
            granted = b === "granted";
            blocked = b === "blocked";
            break;
          }
        }
        // onBlocked and onUnsupported both fall back to onDenied, so a screen that has not been taught the
        // difference behaves exactly as it does today.
        const a = action as { onBlocked?: unknown; onUnsupported?: unknown; statusTo?: unknown };
        const status = granted ? "granted" : unsupported ? "unsupported" : blocked ? "blocked" : "denied";
        if (typeof a.statusTo === "string" && a.statusTo) ctx.store.set(a.statusTo, status);
        const next = granted
          ? action.onGranted
          : unsupported ? (a.onUnsupported ?? action.onDenied)
            : blocked ? (a.onBlocked ?? action.onDenied)
              : action.onDenied;
        await runAction(next as any, ctx);
      } catch { await runAction(action.onDenied, ctx); }
      break;
    }

    // ASK NOTHING, JUST LOOK.
    //
    // requestPermission cannot answer "do we already have this?", because on an
    // undetermined permission the asking IS the prompt. A screen whose whole
    // job is to explain a permission before requesting it therefore cannot use
    // it to decide whether it is still needed — checking would fire the dialog
    // it was written to precede.
    //
    // This reads the current status and never prompts. An undetermined
    // permission reads as denied, which is the honest answer: we do not have it.
    case "checkPermission": {
      let granted = false;
      // The same third answer as requestPermission: a kind this binary cannot grant at all (SPEC 2.9).
      let unsupported = false;
      try {
        switch (action.permission) {
          case "microphone": {
            const AudioMod = await import("expo-audio");
            const p = await (AudioMod as any).AudioModule?.getRecordingPermissionsAsync?.();
            granted = !!p?.granted;
            break;
          }
          case "camera": granted = (await getCameraPermission()).granted; break;
          case "notifications": granted = (await Notifications.getPermissionsAsync()).granted; break;
          case "photoLibrary":
            if (Platform.OS === "android") { unsupported = true; break; }
            granted = (await MediaLibrary.getPermissionsAsync()).granted;
            break;
          // The same third answer as requestPermission (SPEC 3.4 point 5): reading never prompts, and a "no"
          // from a binary that has no location module at all is not a no — it is `unsupported`, so a screen says
          // "this build cannot" instead of offering Settings for a switch that is not there.
          case "location": granted = await locationGranted(); unsupported = !granted && !hasLocation(); break;
          // The same third answer: a binary without the motion string cannot grant it at all, and reading never prompts.
          case "speech": granted = speechStatus() === "granted"; unsupported = !granted && !hasBinaryFeature("offlineSpeech"); break;
          case "motion": granted = hasMotionCap() && motionGranted(); unsupported = !granted && !hasMotionCap(); break;
          // Reading never prompts. iPhone: nothing of the kind exists, so `unsupported`.
          case "backgroundLocation":
            if (Platform.OS !== "android" || !hasArrivalCap()) { unsupported = true; break; }
            granted = await arrivalBackgroundGranted();
            break;
          // None is built in — see requestPermission for why.
          case "contacts":
          case "calendar":
          case "tracking": unsupported = true; break;
        }
      } catch {
        // A module that will not load cannot tell us we have the permission.
        granted = false;
      }
      // `assignTo` keeps the boolean it has always been; `statusTo` is where the whole answer goes, so a screen
      // written for the old shape reads exactly what it read before.
      if (action.assignTo) ctx.store.set(action.assignTo, granted);
      const c = action as { statusTo?: unknown; onUnsupported?: unknown };
      if (typeof c.statusTo === "string" && c.statusTo) {
        ctx.store.set(c.statusTo, granted ? "granted" : unsupported ? "unsupported" : "denied");
      }
      await runAction(
        (granted ? action.onGranted : unsupported ? (c.onUnsupported ?? action.onDenied) : action.onDenied) as any,
        ctx,
      );
      break;
    }

    // LOCATION, CONTACTS, HEALTH (perms/SPEC.md). Each one action, so no raw value ever sits in state: location puts only the
    // area's WORDS in `assignTo`, the picker only the ONE email tapped, and health goes from the phone straight to the server.
    // The screen draws the buttons only when the binary said Location1 / ContactPick1 / Health1 (device/permCaps.ts).
    // Analytics carry the outcome name and nothing else; nothing here is logged with a value.
    case "location.area": {
      const r = await runLocateArea(action.ask);
      trackEvent("location_area", { outcome: r.outcome });
      if (r.outcome === "found" && r.label) {
        ctx.store.set(action.assignTo, r.label);
        await runAction(action.onFound, ctx);
      } else if (r.outcome === "none") await runAction(action.onNone, ctx);
      else if (r.outcome === "denied") await runAction(action.onDenied, ctx);
      else if (r.outcome === "blocked") await runAction(action.onBlocked ?? action.onDenied, ctx);
      else await runAction(action.onError, ctx);
      break;
    }
    case "contact.pick": {
      const r = await runContactPick();
      trackEvent("contact_pick", { outcome: r.outcome });
      if (r.outcome === "picked" && r.email) {
        ctx.store.set(action.assignTo, r.email);
        await runAction(action.onPicked, ctx);
      } else if (r.outcome === "cancel") await runAction(action.onCancel, ctx);
      else await runAction(action.onError, ctx);
      break;
    }
    case "health.sync": {
      // The path is pinned and the read is summed on the phone (device/health.ts, healthCore.ts). No health value comes back.
      const r = await runHealthSync(
        action,
        (path, body) => callEndpoint("POST", path, body),
        num("health.syncEveryMs", 3600000),
      );
      if (r.outcome !== "skipped") trackEvent("health_sync", { outcome: r.outcome });
      if (r.outcome === "synced") await runAction(action.onSynced, ctx);
      else if (r.outcome === "empty") await runAction(action.onEmpty ?? action.onSynced, ctx);
      else if (r.outcome === "denied") await runAction(action.onDenied, ctx);
      else if (r.outcome === "blocked") await runAction(action.onBlocked ?? action.onDenied, ctx);
      else if (r.outcome === "unavailable") await runAction(action.onUnavailable ?? action.onError, ctx);
      else if (r.outcome === "error") await runAction(action.onError, ctx);
      break;
    }

    // THE PHONE'S OWN THINGS, BUILD 8.9.1 (docs: perms2). The same shape as the three above: one action each, nothing raw in
    // state, each path pinned, and the screen draws the row only when the binary said CalendarAdd1 / CalendarRead1 /
    // Reminders1 / Focus1 / Arrival1 (device/permCaps.ts). Analytics carry the outcome name and nothing else.
    case "calendar.editor": {
      // No permission and no card: the phone's own editor opens, and the phone's calendar app makes the event (perms2 2.2).
      const r = await runCalendarEditor(action);
      trackEvent("calendar_editor", { outcome: r.outcome });
      if (r.outcome === "saved") await runAction(action.onSaved, ctx);
      else if (r.outcome === "cancel") await runAction(action.onCancel, ctx);
      // "opened" is all Android can honestly say (the insert screen's result code is unreliable), so it never falls back to
      // onSaved: a toast saying "Added to your calendar." after a tap the person then cancelled would be a false claim.
      else if (r.outcome === "opened") await runAction(action.onOpened, ctx);
      else if (r.outcome === "unavailable") await runAction(action.onUnavailable ?? action.onError, ctx);
      else await runAction(action.onError, ctx);
      break;
    }
    case "calendar.sync": {
      // Busy times only, built in Swift and POSTed to the pinned path (device/calendar.ts, calendarCore.ts).
      const r = await runCalendarSync(
        action,
        (path, body) => callEndpoint("POST", path, body),
        num("calendar.syncEveryMs", 3600000),
      );
      if (r.outcome !== "skipped") trackEvent("calendar_sync", { outcome: r.outcome });
      if (r.outcome === "synced") await runAction(action.onSynced, ctx);
      else if (r.outcome === "denied") await runAction(action.onDenied, ctx);
      else if (r.outcome === "blocked") await runAction(action.onBlocked ?? action.onDenied, ctx);
      else if (r.outcome === "unavailable") await runAction(action.onUnavailable ?? action.onError, ctx);
      else if (r.outcome === "error") await runAction(action.onError, ctx);
      break;
    }
    case "reminders.sync": {
      // The X0 Bot list only, in two requests (device/reminders.ts, remindersCore.ts). No item text reaches state.
      const r = await runRemindersSync(
        action,
        (path, body) => callEndpoint("POST", path, body),
        num("reminders.syncEveryMs", 900000),
      );
      if (r.outcome !== "skipped") trackEvent("reminders_sync", { outcome: r.outcome });
      if (r.outcome === "synced") await runAction(action.onSynced, ctx);
      else if (r.outcome === "denied") await runAction(action.onDenied, ctx);
      else if (r.outcome === "blocked") await runAction(action.onBlocked ?? action.onDenied, ctx);
      else if (r.outcome === "unavailable") await runAction(action.onUnavailable ?? action.onError, ctx);
      else if (r.outcome === "error") await runAction(action.onError, ctx);
      break;
    }
    case "focus.sync": {
      // On or off, and the filter's own choice. Never which Focus (device/focus.ts, focusCore.ts). No permission, no prompt.
      const r = await runFocusSync(action, (path, body) => callEndpoint("POST", path, body));
      trackEvent("focus_sync", { outcome: r.outcome });
      if (r.outcome === "synced" || r.outcome === "none") await runAction(action.onSynced, ctx);
      else await runAction(action.onError, ctx);
      break;
    }
    case "motion.watch": {
      // "WAIT WHILE I'M DRIVING", THE PERSON'S OWN SWITCH, BOTH WAYS (perms2 5.2). Nothing is read and nothing is sent: this
      // only tells the phone whether it may watch for getting into a car. ANDROID needs both ends of it — on registers the two
      // IN_VEHICLE transitions, which is the only way it can answer the pre-ring check at all, and OFF unregisters and deletes
      // the one line it kept, so with the switch off nothing about driving is on the phone. The iPhone reads its own motion
      // history at question time, so there the native side answers true and does nothing.
      const on = (action as { on?: unknown }).on === true;
      const a = action as { onDone?: unknown; onUnsupported?: unknown };
      const ok = hasMotionCap() ? await watchDriving(on) : false;
      // The outcome name and nothing else, like every other action here.
      const r = { outcome: ok ? (on ? "watching" : "stopped") : "unsupported" };
      trackEvent("motion_watch", { outcome: r.outcome });
      await runAction((ok ? a.onDone : (a.onUnsupported ?? a.onDone)) as any, ctx);
      break;
    }
    case "arrival.sync": {
      // The phone watches the places itself; nothing is posted and no arrival is ever reported (device/arrivalCore.ts).
      const r = await runArrivalSync(action);
      trackEvent("arrival_sync", { outcome: r.outcome });
      if (r.outcome === "armed" || r.outcome === "cleared") await runAction(action.onArmed, ctx);
      // ANDROID'S SECOND STEP, and not a refusal: precise location is held and "Allow all the time" is still owed, which the
      // server's own card explains before anything is asked. Falling back to onApproximate and then onDenied keeps a screen
      // that has not been taught the difference behaving as it does today; the iPhone never produces the word.
      else if (r.outcome === "background") await runAction(action.onBackground ?? action.onApproximate ?? action.onDenied, ctx);
      else if (r.outcome === "approximate") await runAction(action.onApproximate ?? action.onDenied, ctx);
      else if (r.outcome === "denied") await runAction(action.onDenied, ctx);
      else if (r.outcome === "blocked") await runAction(action.onBlocked ?? action.onDenied, ctx);
      else if (r.outcome === "unavailable") await runAction(action.onUnavailable ?? action.onError, ctx);
      else await runAction(action.onError, ctx);
      break;
    }

    // ---------------------------------------------------------------- auth
    case "biometricPrompt": {
      try {
        const has = await LocalAuthentication.hasHardwareAsync();
        // NOTHING TO CHECK AGAINST is not a failed check. A phone with no
        // screen lock at all (no Face ID, fingerprint or passcode) cannot
        // answer the prompt either way, and "you cancelled" and "this phone
        // can't" are different things for the screen to say. The screen names
        // what happens then (onUnavailable); without one this is what it
        // always was, an error. A passcode counts: the system prompt falls
        // back to it.
        const level = await LocalAuthentication.getEnrolledLevelAsync().catch(() => LocalAuthentication.SecurityLevel.NONE);
        if (action.onUnavailable && level === LocalAuthentication.SecurityLevel.NONE) { await runAction(action.onUnavailable, ctx); break; }
        if (!has) { await runAction(action.onError, ctx); break; }
        const res = await LocalAuthentication.authenticateAsync({ promptMessage: fillText(action.reason, ctx) || txt("auth.biometric.prompt", "Authenticate") });
        await runAction(res.success ? action.onSuccess : action.onError, ctx);
      } catch { await runAction(action.onError, ctx); }
      break;
    }
    case "signOut":
      // The phone stops receiving this account's pushes BEFORE the session
      // goes: afterwards nothing is left to prove whose row to drop. The
      // widgets' own token is revoked on the server the same way (both
      // bounded: signing out never waits on the network).
      await Promise.all([unregisterPushToken(), signingOut()]);
      // What this phone remembered for this person goes with them (SPEC 2.9: `local` is cleared on sign-out).
      // Done here as well as on the SIGNED_OUT event, because a sign-out that fails to reach Supabase must still
      // not leave the next person on this phone holding the last one's drafts.
      try { clearLocal(); } catch { /* nothing kept is worth failing a sign-out for */ }
      await signOutHere();
      break;

    // ----------------------------------------------------------------- IAP
    case "iap.showPaywall": {
      if (elsewhere(ctx)) break;
      try {
        // packageId is accepted alongside offeringId so backend can pick a
        // specific package (annual/monthly/etc.) without hardcoding an
        // "auto-first" pick in the app.
        const res = await buyPackage(action.offeringId, (action as any).packageId);
        // SAY WHY. The backend's onError is one fixed toast, and it cannot know
        // whether the store refused, the build shipped without a key, or the
        // user simply tapped Cancel. A cancel carries no reason and stays
        // quiet; everything else names itself, once, where it can be read.
        if (!res.ok && res.reason) {
          console.warn("[iap] purchase failed:", res.detail ?? res.reason);
          Alert.alert(txt("iap.error.title", "Couldn't start the purchase"), res.reason);
        }
        // A purchase changes quota and entitlement; the next foreground must
        // not keep showing the paywall from a bootstrap cached before it.
        if (res.ok) expireBootstrap();
        await runAction(res.ok ? action.onSuccess : action.onError, ctx);
      } catch { await runAction(action.onError, ctx); }
      break;
    }
    case "iap.subscribe": {
      if (elsewhere(ctx)) break;
      try {
        const ok = await subscribeToProduct(action.productId);
        if (ok) expireBootstrap();
        await runAction(ok ? action.onSuccess : action.onError, ctx);
      } catch { await runAction(action.onError, ctx); }
      break;
    }
    case "iap.restore": {
      try {
        await restorePurchases();
        expireBootstrap();
        await runAction(action.onSuccess, ctx);
      } catch { await runAction(action.onError, ctx); }
      break;
    }
    case "iap.checkEntitlement":
      ctx.store.set(action.assignTo, hasEntitlement(action.entitlement));
      break;

    // ------------------------------------------------ Quiet phone (Android)
    case "quiet.open": {
      const r = openQuietPhone();
      trackEvent("quiet_open", { outcome: r.outcome });
      if (r.outcome !== "opened") await runAction(action.onUnavailable, ctx);
      break;
    }

    // ------------------------------------------------------- notifications
    case "scheduleNotification": {
      try {
        const trigger: any = action.atIso
          ? { type: "date", date: new Date(action.atIso) }
          : action.afterSeconds != null
            ? { type: "timeInterval", seconds: action.afterSeconds }
            : null;
        await Notifications.scheduleNotificationAsync({
          content: { title: action.title, body: action.body ?? "", data: action.payload ?? {} },
          trigger,
          identifier: action.identifier,
        });
      } catch { /* silent — user can turn on permissions and retry */ }
      break;
    }
    case "cancelNotification":
      try { await Notifications.cancelScheduledNotificationAsync(action.identifier); } catch { /* no-op */ }
      break;
    case "requestPushPermission": {
      try {
        const p = await Notifications.requestPermissionsAsync();
        if (p.granted) {
          await registerForPushToken();
          await runAction(action.onGranted, ctx);
        } else {
          await runAction(action.onDenied, ctx);
        }
      } catch { await runAction(action.onDenied, ctx); }
      break;
    }

    // ------------------------------------------------------------- analytics
    case "analytics.track": trackEvent(action.event, resolveValue(action.props, ctx)); break;
    case "analytics.identify": identifyUser(action.userId, resolveValue(action.traits, ctx)); break;
    case "analytics.reset": resetAnalytics(); break;

    // ------------------------------------------------------------- calendar
    // The app's OWN calendar (the server's, POST /v1/botsapp/calendar/events),
    // never the phone's: no calendar permission is asked for or linked. The
    // event's day and time are this phone's clock, with its offset as `tz`.
    case "calendar.addEvent": {
      try {
        const start = new Date(action.startsAtIso);
        if (isNaN(start.getTime())) throw new Error("no start");
        const end = action.endsAtIso
          ? new Date(action.endsAtIso)
          : new Date(start.getTime() + num("calendar.defaultDurationMs", 3600000));
        const pad = (n: number) => String(n).padStart(2, "0");
        const minutes = Math.max(5, Math.min(24 * 60, Math.round((end.getTime() - start.getTime()) / 60000) || 60));
        await callEndpoint("POST", "/v1/botsapp/calendar/events", {
          title: action.title,
          day: `${start.getFullYear()}-${pad(start.getMonth() + 1)}-${pad(start.getDate())}`,
          time: `${pad(start.getHours())}:${pad(start.getMinutes())}`,
          minutes,
          ...(action.notes ? { notes: action.notes } : {}),
          ...(action.location ? { place: action.location } : {}),
          tz: -start.getTimezoneOffset(),
        });
        ctx.toast(txt("toast.calendarAdded", "Added to calendar"), "success");
      } catch { ctx.toast(txt("toast.calendarFailed", "Couldn't add event"), "error"); }
      break;
    }

    // ----------------------------------------------------- store review prompt
    case "requestReview":
      try { if (await StoreReview.hasAction()) await StoreReview.requestReview(); } catch { /* no-op */ }
      break;

    // --------------------------------------------------------- mic handoff
    // Finish the "keyboard tapped mic → main app records → text back to
    // keyboard" round-trip. The keyboard_record screen dispatches this with
    // the cleaned text once /v1/transcribe-clean returns.
    case "completeKeyboardHandoff": {
      const sessionId = action.sessionId
        ?? (ctx.store.get(str("kb.handoff.sessionPath", "handoffSessionId")) as string | undefined)
        ?? "";
      const text = action.text
        ?? (ctx.store.get(action.textPath ?? str("kb.handoff.textPath", "dictationSample")) as string | undefined)
        ?? "";
      if (sessionId && text) completeKeyboardHandoff(sessionId, text);
      await runAction(action.onSuccess, ctx);
      break;
    }
    case "cancelKeyboardHandoff": {
      const sessionId = action.sessionId
        ?? (ctx.store.get(str("kb.handoff.sessionPath", "handoffSessionId")) as string | undefined)
        ?? "";
      if (sessionId) cancelKeyboardHandoff(sessionId);
      await runAction(action.onSuccess, ctx);
      break;
    }

    // Arm the background-audio Flow Session. Dispatched by the SDUI arming
    // screen (kb.mic.mode="flow") when it loads: the app holds the mic alive in
    // the background so the keyboard can drive dictation after the user swipes
    // back. iOS only; a no-op on Android (records in-process). idleTimeoutMs is
    // backend-authored on the action; without one, the same kb.flow.idleTimeoutMs
    // the shell arms with (it used to fall back to 5 min here and 10 on the
    // server, so an action without the field armed a shorter session).
    case "armFlowSession":
      await armFlow(Number(action.idleTimeoutMs ?? num("kb.flow.idleTimeoutMs", 600000)), action.oneShot === true);
      await runAction(action.onSuccess, ctx);
      break;

    // End the background-audio Flow Session NOW — the user-facing off switch
    // for the background microphone (App Review requires the user to be able
    // to stop a background capture without force-quitting). Backend wires it
    // from Settings; safe no-op when no session is armed.
    case "endFlowSession": {
      endFlowSession();
      await runAction(action.onSuccess, ctx);
      break;
    }

    // --------------------------------------------------------- cache / dev
    case "clearCache": ctx.nav.reloadCurrent(); break;
    case "reloadApp":
      try {
        const Updates = await import("expo-updates");
        await (Updates as any).reloadAsync?.();
      } catch { /* not available in this build config */ }
      break;

    // ---------------------------------------------------------- composition
    case "sequence": for (const a of action.actions) await runAction(a, ctx); break;
    case "parallel": await Promise.all(action.actions.map((a) => runAction(a, ctx))); break;
    case "condition": await runAction(evalCondition(action.if, ctx) ? action.then : action.else, ctx); break;
    case "delay": await new Promise((r) => setTimeout(r, action.ms)); break;
    case "log":
      if (action.level === "error") console.error(action.message);
      else if (action.level === "warn") console.warn(action.message);
      else console.log(action.message);
      break;

    /**
     * AN ACTION THIS BUILD DOES NOT KNOW (pure/SPEC.md 2.0, principle 5).
     *
     * It used to be silence: a tap that did nothing, with nothing anywhere saying why. Now it runs the action's
     * own `onError` — which is where the server says what to do instead — and goes back with the handshake, so
     * the server learns it sent something this player never had.
     */
    default: {
      const unknown = action as { kind?: unknown; onError?: ActionRef };
      const kind = typeof unknown.kind === "string" ? unknown.kind : "?";
      try { noteBadNode(`action:${kind.slice(0, 32)}`); } catch { /* reporting is never the next error */ }
      console.warn(`[sdui] action "${kind}" is not in this build`);
      await runAction(unknown.onError, ctx);
      break;
    }
  }
}
