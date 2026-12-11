/**
 * TURN-A-FACE: THE PHYSICS (TurnFace.tsx draws it and wires it to a finger).
 *
 * The bot's face is a picture, but it is held like a small solid head: put a finger on it and drag, and it turns under the
 * finger, any way and any number of times (rotation about the horizontal axis, `rx`, pitch; and about the vertical one, `ry`,
 * yaw; radians, free and unbounded while held). Let go and it swings back to facing you the way a pendulum does:
 *
 *     angular acceleration = -k * sin(theta) - c * omega        (each axis alone)
 *
 * Why sin and not a plain spring (-k * theta): a spring pulls a head that was spun three times round back through all three
 * turns, a wind-up that looks like a bug. sin() is zero at every full turn, so a hard flick that spins the head over the top
 * just settles on the nearest full turn (which draws exactly like facing front) and never unwinds. For small angles
 * sin(theta) is theta, so a small tilt is an ordinary soft spring. k 28 /s^2 and c 7.5 /s are slightly underdamped (the
 * damping ratio is c / (2 sqrt(k)) = 0.71): one soft overshoot of about 4%, then still, in about a second and a half. Slow and
 * smooth, and never a wobble.
 *
 * Built for the UI thread, as pullBotCore.ts is:
 *   - the whole state is one flat number array (newTurnState(), indices S_*), changed in place, nothing allocated in a frame;
 *   - every function a frame or a finger calls is a worklet and plain TypeScript (node --test runs it as it is): no imports,
 *     no classes, nothing captured but numbers;
 *   - a fixed step of 1/240 s (semi-implicit Euler: the velocity first, then the angle with the new velocity, which is stable
 *     for a pendulum where plain Euler gains energy), a frame clamped to 1/20 s, so a long frame (a hitch, the app coming back)
 *     can never throw the head round.
 *
 * Tapping is not here: the finger's tap-or-turn decision is the gesture's (TurnFace.tsx), and a tap never reaches grab().
 */

// ===================================================================== numbers

/** The defaults: each a knob (ui.TurnFace.*) and each overridable by the node's own `turn`. */
export const TURN_DEFAULTS = {
  /** Pendulum stiffness k (1/s^2). */
  stiffness: 28,
  /** Damping c (1/s). */
  damping: 7.5,
  /** Radians of turn per point of finger travel (0.022 is about 1.25 degrees a point). */
  gain: 0.022,
} as const;

/** The fastest the head may be thrown (rad/s): about six turns a second. */
export const MAX_SPIN = 40;
/** The fixed step, the longest frame simulated, and the most steps in one frame. */
export const STEP = 1 / 240;
export const MAX_FRAME = 0.05;
export const MAX_STEPS = 13;
/** The head is at rest when it is this near a full turn (radians) and this slow (rad/s). */
export const REST_ANGLE = 0.0015;
export const REST_SPIN = 0.02;
/** How much of each new finger velocity goes into the smoothed one. */
export const SMOOTH = 0.4;

const TAU = Math.PI * 2;

// ===================================================================== the state array

export const S_RX = 0;   // pitch (rad): positive tips the face up
export const S_RY = 1;   // yaw (rad): positive turns the face to its right
export const S_WX = 2;   // pitch velocity (rad/s)
export const S_WY = 3;   // yaw velocity (rad/s)
export const S_HELD = 4; // 1 while a finger turns it
export const S_ACC = 5;  // time not stepped yet (s)
export const S_VX = 6;   // the finger's smoothed velocity, as yaw (rad/s)
export const S_VY = 7;   // the finger's smoothed velocity, as pitch (rad/s)
export const S_EV = 8;   // 1 when a release has spun it past a full turn and the phone has not been told yet
export const S_FIRED = 9;// 1 once that has been said for this release
export const STATE_LEN = 10;

/** The config array: stiffness, damping, gain, and the fastest throw. */
export const C_K = 0;
export const C_C = 1;
export const C_GAIN = 2;
export const C_MAX = 3;

export function newTurnState(): number[] {
  return [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
}

/** A number the caller may have got wrong (NaN, a string, nothing) held to [lo, hi], else the fallback. */
function safe(v: unknown, fallback: number, lo: number, hi: number): number {
  const n = typeof v === "number" ? v : NaN;
  if (!(n === n) || n === Infinity || n === -Infinity) return fallback;
  return n < lo ? lo : n > hi ? hi : n;
}

/** The config from whatever the knobs and the node say, each held to a range in which the head still behaves. */
export function turnConfig(k: { stiffness?: unknown; damping?: unknown; gain?: unknown }): number[] {
  return [
    safe(k.stiffness, TURN_DEFAULTS.stiffness, 1, 400),
    safe(k.damping, TURN_DEFAULTS.damping, 0.5, 60),
    safe(k.gain, TURN_DEFAULTS.gain, 0.002, 0.1),
    MAX_SPIN,
  ];
}

// ===================================================================== the finger

/** A finger goes down and starts turning it: whatever it was doing stops where it is (no jump). */
export function grab(s: number[]): void {
  "worklet";
  s[S_HELD] = 1;
  s[S_WX] = 0;
  s[S_WY] = 0;
  s[S_ACC] = 0;
  s[S_VX] = 0;
  s[S_VY] = 0;
  s[S_EV] = 0;
  s[S_FIRED] = 0;
}

/** The finger moved by dx, dy points (vx, vy points per second): the head turns with it, with no lag. */
export function drag(s: number[], c: number[], dx: number, dy: number, vx: number, vy: number): void {
  "worklet";
  const g = c[C_GAIN]!;
  if (dx === dx && Math.abs(dx) < 1e6) s[S_RY] = s[S_RY]! + dx * g;
  if (dy === dy && Math.abs(dy) < 1e6) s[S_RX] = s[S_RX]! - dy * g;
  const m = c[C_MAX]!;
  const wy = vx === vx ? clamp(vx * g, m) : 0;
  const wx = vy === vy ? clamp(-vy * g, m) : 0;
  s[S_VX] = s[S_VX]! + (wy - s[S_VX]!) * SMOOTH;
  s[S_VY] = s[S_VY]! + (wx - s[S_VY]!) * SMOOTH;
}

function clamp(v: number, m: number): number {
  "worklet";
  return v > m ? m : v < -m ? -m : v;
}

/**
 * The finger lifts. The head leaves with the finger's own speed: vx, vy (points per second) as the gesture ends, or, when
 * they are not given (NaN), the smoothed speed that drag() kept. A release past a full turn is told once (S_EV).
 */
export function release(s: number[], c: number[], vx: number, vy: number): void {
  "worklet";
  if (s[S_HELD] !== 1) return;
  const g = c[C_GAIN]!;
  const m = c[C_MAX]!;
  s[S_HELD] = 0;
  s[S_WY] = vx === vx ? clamp(vx * g, m) : clamp(s[S_VX]!, m);
  s[S_WX] = vy === vy ? clamp(-vy * g, m) : clamp(s[S_VY]!, m);
  s[S_ACC] = 0;
  // Dragged round past half a turn: already beyond a full turn's halfway, so the swing home is a spin.
  if (Math.abs(s[S_RX]!) > Math.PI || Math.abs(s[S_RY]!) > Math.PI) fire(s);
  // Nothing to settle (never turned): at rest already.
  settleRest(s);
}

function fire(s: number[]): void {
  "worklet";
  if (s[S_FIRED] === 0) { s[S_FIRED] = 1; s[S_EV] = 1; }
}

// ===================================================================== the frame

/** An angle brought to [-PI, PI]: the head is drawn the same, and the numbers stay small. */
export function wrap(a: number): number {
  "worklet";
  return a - TAU * Math.round(a / TAU);
}

/** Snap an axis that is at rest to exactly 0; true when it was. */
function axisRest(s: number[], ia: number, iw: number): boolean {
  "worklet";
  const d = wrap(s[ia]!);
  if (Math.abs(d) < REST_ANGLE && Math.abs(s[iw]!) < REST_SPIN) { s[ia] = 0; s[iw] = 0; return true; }
  return false;
}

/** Snap whatever is at rest; true when the whole head is. */
function settleRest(s: number[]): boolean {
  "worklet";
  const x = axisRest(s, S_RX, S_WX);
  const y = axisRest(s, S_RY, S_WY);
  return x && y;
}

/**
 * Advance dt seconds. True while the head still moves (or a finger holds it), false once it is at rest: both axes on an exact
 * full turn, normalised to 0, and the caller can stop its frame callback.
 */
export function step(s: number[], c: number[], dt: number): boolean {
  "worklet";
  if (s[S_HELD] === 1) return true;
  const k = c[C_K]!;
  const damp = c[C_C]!;
  const d = dt === dt && dt > 0 ? (dt > MAX_FRAME ? MAX_FRAME : dt) : 0;
  let acc = s[S_ACC]! + d;
  let n = 0;
  while (acc >= STEP && n < MAX_STEPS) {
    acc -= STEP;
    n++;
    let wx = s[S_WX]!;
    let wy = s[S_WY]!;
    wx += (-k * Math.sin(s[S_RX]!) - damp * wx) * STEP;
    wy += (-k * Math.sin(s[S_RY]!) - damp * wy) * STEP;
    s[S_WX] = wx;
    s[S_WY] = wy;
    let rx = s[S_RX]! + wx * STEP;
    let ry = s[S_RY]! + wy * STEP;
    // Over the top (past half a turn): that is the spin the phone ticks for; and the angle comes back into [-PI, PI].
    if (rx > Math.PI || rx < -Math.PI) { fire(s); rx = wrap(rx); }
    if (ry > Math.PI || ry < -Math.PI) { fire(s); ry = wrap(ry); }
    s[S_RX] = rx;
    s[S_RY] = ry;
  }
  const rest = settleRest(s);
  s[S_ACC] = rest ? 0 : acc;
  return !rest;
}

// ===================================================================== what to draw

/** Where the face's normal points along the view: above 0 the front of the head faces you, below it the back (rotateX then rotateY). */
export function facing(s: number[]): number {
  "worklet";
  return Math.cos(s[S_RX]!) * Math.cos(s[S_RY]!);
}

/** Whether the picture is at its rest pose, so the view may draw no transform at all. */
export function atRest(s: number[]): boolean {
  "worklet";
  return wrap(s[S_RX]!) === 0 && wrap(s[S_RY]!) === 0;
}

/** The two angles to draw (rx, ry), brought into [-PI, PI]: a head on an exact full turn is drawn at exactly 0. */
export function pose(s: number[], out: number[]): void {
  "worklet";
  out[0] = wrap(s[S_RX]!);
  out[1] = wrap(s[S_RY]!);
}

/** True once per release that spun past a full turn, then false until the next: the phone's tick. */
export function takeSpin(s: number[]): boolean {
  "worklet";
  if (s[S_EV] === 1) { s[S_EV] = 0; return true; }
  return false;
}
