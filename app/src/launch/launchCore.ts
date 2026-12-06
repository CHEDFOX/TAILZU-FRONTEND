/**
 * THE LAUNCH: the bot's face in deep black with its red visor, as big as the app icon has it, on white: its sides off
 * both edges of the screen and the head going on down past the bottom. The head gets one short push: its antennas swing
 * with it, by physics (swing, below), and the light on its glass slides a little; then the white is black, at once, the
 * head is gone into it and only the visor is left; then the app is there.
 *
 * The art is a whole phone screen, made by tools/media/brand/visor-icon/gen.mjs: assets/launch/splash.png all in one,
 * for iOS's native splash (app.config.ts, expo-splash-screen), which fills the screen with it; Android's can only be a
 * small centred icon, so there the native splash is the white alone (assets/launch/blank.png) and the face comes in
 * with the curtain. The curtain draws the same picture in its parts (launchRig.ts: the face, the light, each antenna's
 * three links), placed the way iOS places the whole (scaled to cover, centred), on the same white; lifts the native
 * splash from under it; and plays: the links turn about their joints, the light slides inside the glass, and a layer of
 * FACE between the white and the face comes on. All of it is keys on one value on the native driver, so a busy
 * JavaScript thread during start-up cannot stutter it. The head is one flat FACE (the generator draws it so: no
 * shading, no rim round the visor), so once the layer is on nothing of the head shows and the visor is all there is.
 * The curtain lets go once the launch is over and the app has a screen (SduiApp calls liftLaunch()), whichever is
 * later, and fades into the app.
 *
 * How long each beat lasts is the server's to tune (app.splash.holdMs, moveMs, visorMs; beatTimes), inside bounds, so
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

/**
 * The beats, ms: the face on white as the splash had it (hold); the head's push and the antennas swinging, the light
 * sliding on the glass (move); then, at once, black: the head is gone into it and the visor is alone (visor).
 */
export const BEATS = { holdMs: 150, moveMs: 1100, visorMs: 450 } as const;
export type Beats = { holdMs: number; moveMs: number; visorMs: number };

/** The longest any one beat may be, ms: a server value past it is cut to it. */
export const BEAT_MAX_MS = 1500;

/**
 * The beats as the curtain read them from the server's knobs (app.splash.holdMs, moveMs, visorMs, each with BEATS's
 * value as its fallback), held to 0..BEAT_MAX_MS; a value that is no number is the build's own.
 */
export function beatTimes(read: Partial<Record<keyof Beats, number>>): Beats {
  const beat = (key: keyof Beats) => {
    const v = read[key];
    return typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(BEAT_MAX_MS, Math.round(v))) : BEATS[key];
  };
  return { holdMs: beat("holdMs"), moveMs: beat("moveMs"), visorMs: beat("visorMs") };
}

/** How long the whole launch is, ms: until then the curtain holds whatever the app is doing. */
export const beatMs = (b: Beats): number => b.holdMs + b.moveMs + b.visorMs;

/** Keys for Animated.interpolate on t (ms): inputs only ever going up, always two at least. */
export type Keys = { inputRange: number[]; outputRange: number[] };

/** The black: none through the hold and the move, then all of it, at once (no fade: the white is simply gone). */
export function cutKeys(b: Beats): Keys {
  const at = b.holdMs + b.moveMs;
  return at > 0 ? { inputRange: [0, at, at + 1], outputRange: [0, 0, 1] } : { inputRange: [0, 1], outputRange: [1, 1] };
}

/**
 * The swing as keys on t (ms from the launch's start): still through the hold, then the physics from the push, every
 * sample of it. `pick` reads one value from sample k. The last sample holds after it.
 */
export function swingKeys(b: Beats, sw: Swing, pick: (k: number) => number): Keys {
  const inputRange = [0], outputRange = [pick(0)];
  const n = sw.light.length;
  for (let k = 0; k < n; k++) {
    const at = b.holdMs + k * sw.stepMs;
    if (at > inputRange[inputRange.length - 1]!) { inputRange.push(at); outputRange.push(pick(k)); }
  }
  if (inputRange.length === 1) { inputRange.push(1); outputRange.push(outputRange[0]!); }
  return { inputRange, outputRange };
}

/**
 * Everything the curtain plays, as keys on t: the black (cut), the light's slide (picture px), and each antenna's links'
 * turns in degrees, each RELATIVE to the link under it (the curtain nests them: a link turns with the ones below it).
 */
export function launchKeys(b: Beats, sw: Swing): { cut: Keys; light: Keys; turns: Record<string, Keys[]> } {
  const deg = 180 / Math.PI;
  const turns = Object.fromEntries(Object.entries(sw.turns).map(([name, t]) => [name, [0, 1, 2].map((i) =>
    swingKeys(b, sw, (k) => (t[k]![i]! - (i ? t[k]![i - 1]! : 0)) * deg))]));
  return { cut: cutKeys(b), light: swingKeys(b, sw, (k) => sw.light[k]!), turns };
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

// --- the swing: the antennas, by physics --------------------------------------------------------------------------

/** An antenna as launchRig.ts has it, in the splash picture's px: its joints, foot first, and its knob's middle. */
export type AntennaRig = {
  readonly joints: readonly (readonly [number, number])[];
  readonly tip: readonly [number, number];
  readonly halfWidth: number;
  readonly knob: number;
};

/**
 * THE PHYSICS, in the head's own units (the 2000 frame: the rig's px over its scale, so the motion is the same however
 * big the splash draws the face). The head sits on a springy neck, and the launch gives it one short push, up and a
 * little to the side: it sways and settles. Each antenna rides on it: three rigid links, joint to joint and the last to
 * the knob's middle; the stalk's mass where the links meet (by its length and width) and the knob's at the tip; at each
 * joint a torsion spring holding the link at its drawn angle, stiffness EI over the stalk around it (one stalk, both
 * antennas: the longer, heavier one swings slower), and damping in proportion to the mass and to the stiffness
 * (Rayleigh: about the same share of each swing lost, slow or fast). The push is the only input: Lagrange's equations
 * for the three links, integrated (RK4, 1 ms), say the rest. Small angles are not assumed. The light on the glass slides
 * with the head's sway.
 */
export const PHYSICS = {
  neck: { hz: 2.4, damping: 0.32 },             // how fast the head sways on its neck, and how soon it settles (damping ratio)
  push: { ms: 110, x: 0.42, y: -1, peak: 20000 }, // the push: how long, which way (y up is negative), how hard (units/s²)
  stalk: { ei: 5e13, mass: 0.9, stiffness: 0.0059 },   // the stalk's stiffness (EI); its damping, by mass (1/s) and by stiffness (s)
  light: 1.5,                                    // how far the light slides on the glass for each unit the head sways
} as const;

/** The swing, sampled every stepMs from the push: each antenna's links' turns from their drawn angles (rad, clockwise
 *  on screen, foot link first), and the light's slide (picture px). */
export type Swing = { stepMs: number; turns: Record<string, number[][]>; light: number[] };

export function swing(antennas: Record<string, AntennaRig>, scale: number, ms: number, stepMs = 1000 / 60, P = PHYSICS): Swing {
  const chains = Object.entries(antennas).map(([name, r]) => {
    const pts = [...r.joints, r.tip].map(([x, y]) => [x / scale, y / scale] as const);
    const L: number[] = [], a0: number[] = [];
    for (let i = 0; i < 3; i++) {
      const dx = pts[i + 1]![0] - pts[i]![0], dy = pts[i + 1]![1] - pts[i]![1];
      L.push(Math.hypot(dx, dy)); a0.push(Math.atan2(dy, dx));
    }
    const lam = (2 * r.halfWidth) / scale, knob = r.knob / scale;   // the stalk's mass for each unit of its length: its width
    const m = [(lam * (L[0]! + L[1]!)) / 2, (lam * (L[1]! + L[2]!)) / 2, (lam * L[2]!) / 2 + Math.PI * knob * knob];
    const M = [m[0]! + m[1]! + m[2]!, m[1]! + m[2]!, m[2]!];        // all the mass at and beyond each link's far end
    const k = [P.stalk.ei / (L[0]! / 2), P.stalk.ei / ((L[0]! + L[1]!) / 2), P.stalk.ei / ((L[1]! + L[2]!) / 2)];
    return { name, L, a0, M, k, c: k.map((v) => v * P.stalk.stiffness) };
  });
  const wn = 2 * Math.PI * P.neck.hz, zn = P.neck.damping, push = Math.hypot(P.push.x, P.push.y);
  const T = P.push.ms / 1000, ux = P.push.x / push, uy = P.push.y / push;
  const force = (t: number) => (t < T ? P.push.peak * Math.sin((Math.PI * t) / T) ** 2 : 0);
  // The state: the head (x, y, vx, vy), then each chain's three angles and three angular speeds.
  const n = 4 + 6 * chains.length;
  const deriv = (t: number, s: Float64Array): Float64Array => {
    const d = new Float64Array(n), f = force(t);
    const ax = -wn * wn * s[0]! - 2 * zn * wn * s[2]! + f * ux, ay = -wn * wn * s[1]! - 2 * zn * wn * s[3]! + f * uy;
    d[0] = s[2]!; d[1] = s[3]!; d[2] = ax; d[3] = ay;
    chains.forEach((ch, ci) => {
      const o = 4 + 6 * ci, th = [s[o]!, s[o + 1]!, s[o + 2]!], w = [s[o + 3]!, s[o + 4]!, s[o + 5]!];
      const rel = [th[0]! - ch.a0[0]!, th[1]! - th[0]! - (ch.a0[1]! - ch.a0[0]!), th[2]! - th[1]! - (ch.a0[2]! - ch.a0[1]!)];
      const relw = [w[0]!, w[1]! - w[0]!, w[2]! - w[1]!];
      const A: number[][] = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], b = [0, 0, 0];
      for (let i = 0; i < 3; i++) {
        let rhs = 0;
        for (let j = 0; j < 3; j++) {
          const mm = ch.L[i]! * ch.L[j]! * ch.M[Math.max(i, j)]!;
          A[i]![j] = mm * Math.cos(th[i]! - th[j]!);
          rhs -= mm * Math.sin(th[i]! - th[j]!) * w[j]! * w[j]! + P.stalk.mass * A[i]![j]! * w[j]!;
        }
        // the springs and dampers: joint i pulls link i back, joint i+1 pulls it the other way
        rhs -= ch.k[i]! * rel[i]! + ch.c[i]! * relw[i]!;
        if (i < 2) rhs += ch.k[i + 1]! * rel[i + 1]! + ch.c[i + 1]! * relw[i + 1]!;
        // the head's acceleration, felt by every mass at and beyond link i
        rhs -= ch.L[i]! * ch.M[i]! * (-ax * Math.sin(th[i]!) + ay * Math.cos(th[i]!));
        b[i] = rhs;
      }
      const acc = solve3(A, b);
      for (let i = 0; i < 3; i++) { d[o + i] = w[i]!; d[o + 3 + i] = acc[i]!; }
    });
    return d;
  };
  let s = new Float64Array(n);
  chains.forEach((ch, ci) => { for (let i = 0; i < 3; i++) s[4 + 6 * ci + i] = ch.a0[i]!; });
  const turns: Record<string, number[][]> = Object.fromEntries(chains.map((ch) => [ch.name, [] as number[][]]));
  const light: number[] = [];
  const record = () => {
    chains.forEach((ch, ci) => turns[ch.name]!.push([0, 1, 2].map((i) => s[4 + 6 * ci + i]! - ch.a0[i]!)));
    light.push(P.light * s[0]! * scale);
  };
  const dt = 0.001, steps = Math.ceil(ms), every = stepMs;
  let next = 0;
  for (let k = 0; k <= steps; k++) {
    const t = k * dt;
    if (t * 1000 >= next - 1e-9) { record(); next += every; }
    const k1 = deriv(t, s), add = (q: Float64Array, h: number) => s.map((v, i) => v + q[i]! * h);
    const k2 = deriv(t + dt / 2, add(k1, dt / 2)), k3 = deriv(t + dt / 2, add(k2, dt / 2)), k4 = deriv(t + dt, add(k3, dt));
    s = s.map((v, i) => v + (dt / 6) * (k1[i]! + 2 * k2[i]! + 2 * k3[i]! + k4[i]!));
  }
  return { stepMs, turns, light };
}

/** A 3 x 3 linear system, by elimination with the largest pivot. */
function solve3(A: number[][], b: number[]): number[] {
  const m = A.map((row, i) => [...row, b[i]!]);
  for (let c = 0; c < 3; c++) {
    let p = c;
    for (let r = c + 1; r < 3; r++) if (Math.abs(m[r]![c]!) > Math.abs(m[p]![c]!)) p = r;
    [m[c], m[p]] = [m[p]!, m[c]!];
    for (let r = c + 1; r < 3; r++) {
      const f = m[r]![c]! / m[c]![c]!;
      for (let k = c; k < 4; k++) m[r]![k]! -= f * m[c]![k]!;
    }
  }
  const x = [0, 0, 0];
  for (let r = 2; r >= 0; r--) {
    let v = m[r]![3]!;
    for (let k = r + 1; k < 3; k++) v -= m[r]![k]! * x[k]!;
    x[r] = v / m[r]![r]!;
  }
  return x;
}
