/**
 * MOTION ON ANDROID: THE PERMISSION FLOW AND THE STEP LEDGER (perms2/SPEC.md 5.1, 5.2, 5.3, 9.1;
 * Android half, build 8.9.1).
 *
 * Pure: no react-native, no native module, so every rule is tested in Node
 *. `src/device/motion.ts` calls `motionReady` below in its
 * `Platform.OS === "android"` branch, and reads `motionDays(fromMs, toMs, offsetMin)` and
 * `motionDriving(windowSec)` through the module — on Android
 * `modules/tulmi-perms/android/.../TulmiMotionSteps.kt` and `.../TulmiMotionDrive.kt`, which answer
 * the SAME shapes as the iPhone's CoreMotion reads, so the cleaning and the payload stay in the
 * shared `motionCore.ts` and nothing here duplicates them.
 *
 * ONE PERMISSION FOR BOTH HALVES: `ACTIVITY_RECOGNITION` (runtime from Android 10), behind the build
 * switch `TULMI_ANDROID_MOTION`. From Android 10 the system will not even register a step-counter
 * listener without it, so steps and the driving check share the one grant, exactly as they share
 * `NSMotionUsageDescription` on the iPhone. **Below Android 10 the permission does not exist**, and
 * `motionReady` answers "ready" there rather than asking for something that would come back
 * `never_ask_again` and read as refused for good.
 *
 * TWO THINGS ANDROID DOES DIFFERENTLY, AND BOTH ARE DECIDED WHERE THEY HAPPEN:
 *
 *  1. **No workouts. Ever.** The iPhone's walk/run/ride spans come from a queryable motion history.
 *     Android has none: Google Fit is shut down, and Play services' activity recognition reports
 *     transitions live and keeps nothing, so an Android "ride of 10 minutes or more" could only be
 *     guessed from events we happened to be awake for. A made-up workout on a fitness bot's streak
 *     is worse than no workout, so the Kotlin's reader writes `spans` as an empty list and there is
 *     no path that can fill it — the promise is kept at the only producer, not re-checked here.
 *  2. **A day never read is absent, not zero.** `TYPE_STEP_COUNTER` is a total since boot with no
 *     history, so the native side keeps the day ledger below and can only know days X0 Bot read on.
 *     A zero for a day nobody read would say "walked nothing" and quietly break a streak the person
 *     earned, so unknown days are left out of the payload and the server's day stays as it was.
 */
import {
  ACTIVITY_RECOGNITION, ACTIVITY_SINCE_API, answer, held, type AndroidAsk, type AndroidPerm,
} from "./androidPermCore.ts";

export { ACTIVITY_RECOGNITION, ACTIVITY_SINCE_API };









// ---------------------------------------------------------------------------------------------
// The permission flow
// ---------------------------------------------------------------------------------------------

export type MotionPerm = AndroidPerm;

/** What a motion read answers. The same names the iPhone's does. */
export type MotionOutcome = "synced" | "empty" | "denied" | "blocked" | "unavailable" | "error" | "skipped";

/** What `motion.ts`'s `prepareMotion()` answers, which is what `motionReady` has to produce. */
export type MotionHeld = "ready" | "denied" | "blocked";

/**
 * THE ANDROID PERMISSION FLOW. One grant, one sheet, and the same three-way answer the calendar
 * read has: hold it, offer Settings, or ask once. `ask: false` never prompts, so a page-appear sync
 * cannot put a system sheet in front of someone who tapped nothing.
 */
export function motionStep(status: MotionPerm, ask: boolean): { ask: boolean; outcome?: MotionOutcome } {
  if (status === "granted") return { ask: false };
  if (status === "blocked") return { ask: false, outcome: "blocked" };
  if (!ask) return { ask: false, outcome: "denied" };
  return { ask: true };
}

export function motionAsked(after: MotionPerm): { granted: boolean; outcome?: MotionOutcome } {
  if (after === "granted") return { granted: true };
  return { granted: false, outcome: after === "blocked" ? "blocked" : "denied" };
}

/**
 * The whole Android half of `motion.ts`'s `prepareMotion(ask)` and `motionRequest()`: check, ask
 * once if we may, and say which of the three words the action is to use.
 *
 * **`ask: true` really does prompt**, which the native `motionAsk` cannot do — without this the
 * card's Continue would lead to no sheet and a "can't count your steps" the person never refused.
 * **Below Android 10** there is no such permission, and this answers "ready".
 */
export async function motionReady(ask: boolean, deps: AndroidAsk): Promise<MotionHeld> {
  const now = await held(ACTIVITY_RECOGNITION, deps, ACTIVITY_SINCE_API);
  const step = motionStep(now, ask);
  if (!step.ask) {
    if (now === "granted") return "ready";
    return step.outcome === "blocked" ? "blocked" : "denied";
  }
  let after: MotionPerm = "denied";
  try {
    after = answer(await deps.request(ACTIVITY_RECOGNITION));
  } catch {
    after = "denied";
  }
  const done = motionAsked(after);
  return done.granted ? "ready" : done.outcome === "blocked" ? "blocked" : "denied";
}
