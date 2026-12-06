/**
 * THE LAUNCH: the bot's face in deep black with its red visor, as big as the app icon has it, on white: its sides off
 * both edges of the screen and the head going on down past the bottom; then the white turns to the head's own black, so
 * the head is gone into it and only the visor is left; then the app is there.
 *
 * The art is assets/launch/splash.png, a whole phone screen, made by tools/media/brand/visor-icon/gen.mjs. iOS's native
 * splash (app.config.ts, expo-splash-screen) fills the screen with it; Android's can only be a small centred icon, so
 * there the native splash is the white alone (assets/launch/blank.png) and the face comes in with the curtain.
 * LaunchCurtain draws the art the way iOS does (scaled to cover, centred), on the same white, lifts the native splash
 * from under it, and turns the ground: a layer of FACE between the white and the art fades in, on the native driver.
 * The head is one flat FACE (the generator draws it so: no shading, no rim round the visor), so once the layer is whole
 * nothing of the head shows and the visor is all there is. The curtain lets go once the turn is over and the app has a
 * screen (SduiApp calls liftLaunch()), whichever is later, and fades into the app.
 *
 * How long each beat lasts is the server's to tune (app.splash.holdMs, turnMs, visorMs; turnTimes), inside bounds, so
 * no value can hold the app; app.splash.maxHoldMs still opens it whatever happens.
 *
 * Builds before this one played a motion the server sent ("app.launch": the old bot pulling himself up over a bar).
 * The server still sends it, for them; this build does not read it.
 *
 * Nothing here imports React Native, so it is tested on its own (launchCore.test.ts).
 */

/** The ground. The NATIVE splash's colour (app.config.ts), so it is a constant: a server value could only break the join. */
export const GROUND = "#FFFFFF";

/** The head's black, which the ground turns to (visor-icon/gen.mjs FACE: every opaque pixel of the head is this). */
export const FACE = "#000000";

/** How long the curtain takes to fade into the app, ms. */
export const FADE_MS = 240;

/** The turn, ms: the face on white as the splash had it (hold), the white turning black (turn), the visor alone (visor). */
export const TURN = { holdMs: 350, turnMs: 650, visorMs: 450 } as const;
export type TurnTimes = { holdMs: number; turnMs: number; visorMs: number };

/** The longest any one beat may be, ms: a server value past it is cut to it. */
export const BEAT_MAX_MS = 1500;

/**
 * The turn's beats as the curtain read them from the server's knobs (app.splash.holdMs, turnMs, visorMs, each with
 * TURN's value as its fallback), held to 0..BEAT_MAX_MS; a value that is no number is the build's own.
 */
export function turnTimes(read: Partial<Record<keyof TurnTimes, number>>): TurnTimes {
  const beat = (key: keyof TurnTimes) => {
    const v = read[key];
    return typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(BEAT_MAX_MS, Math.round(v))) : TURN[key];
  };
  return { holdMs: beat("holdMs"), turnMs: beat("turnMs"), visorMs: beat("visorMs") };
}

/** How long the whole turn is, ms: until then the curtain holds whatever the app is doing. */
export const turnMs = (b: TurnTimes): number => b.holdMs + b.turnMs + b.visorMs;

/**
 * How dark the curtain's FACE layer is over the turn, as keys for Animated.interpolate on t (ms): 0 through the hold,
 * eased up to 1 across the turn (smoothstep, sampled: the native driver takes no easing in an interpolation), 1
 * through the visor beat. The inputs only ever go up (a beat of 0 adds no key), and there are always two.
 */
export function turnKeys(b: TurnTimes, steps = 12): { inputRange: number[]; outputRange: number[] } {
  const inputRange = [0], outputRange = [0];
  const key = (at: number, v: number) => {
    if (at > inputRange[inputRange.length - 1]!) { inputRange.push(at); outputRange.push(v); }
    else outputRange[outputRange.length - 1] = v;
  };
  key(b.holdMs, 0);
  for (let i = 1; i <= steps; i++) { const x = i / steps; key(b.holdMs + b.turnMs * x, x * x * (3 - 2 * x)); }
  key(turnMs(b), 1);
  if (inputRange.length === 1) { inputRange.push(1); outputRange.push(outputRange[0]!); }
  return { inputRange, outputRange };
}

// --- the lift -----------------------------------------------------------------------------------------------------

let lifted = false;
const waiting = new Set<() => void>();

/** The app has something to show: the native splash goes (if it is still up) and the curtain lets go. Idempotent. */
export function liftLaunch(): void {
  hideNativeSplash();
  if (lifted) return;
  lifted = true;
  for (const f of Array.from(waiting)) f();
  waiting.clear();
}

/** Calls `f` once, when the launch is lifted (at once if it already has been). Returns the unsubscribe. */
export function onLift(f: () => void): () => void {
  if (lifted) { f(); return () => {}; }
  waiting.add(f);
  return () => { waiting.delete(f); };
}

export const isLifted = (): boolean => lifted;

/** Lift the native splash. index.ts holds it (preventAutoHideAsync); a runtime without the module has none to lift. */
export function hideNativeSplash(): void {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require("expo-splash-screen").hideAsync?.()?.catch?.(() => {});
  } catch { /* nothing was holding it */ }
}
