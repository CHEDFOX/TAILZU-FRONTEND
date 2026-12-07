/**
 * THE LAUNCH: the glasses. The bot's red visor alone, on black; the light on its glass moving while the app gets
 * ready; then the opening, and the app.
 *
 * THE MOTION IS THE SERVER'S. The app draws and plays; the server says what moves and how. Every phone's bootstrap
 * carries the launch whole as the flag "app.splash.look" (TAILZU-BACKEND phone/launch.ts: shared/launch/glasses.json, or
 * one pushed with PUT /v1/admin/launch/glasses; docs/launch.md has the format). The launch plays before anything is
 * fetched, so it plays the one kept from the last bootstrap: a change shows from the start after the one that got it.
 * A launch that will not compile whole is not played: the copy this build carries (launchStarter.ts) is.
 *
 * A launch is two phases, each a set of fields that are numbers or formulas in the bots' motion language
 * (botTiles/core.ts compileWith: arithmetic only, nothing run as code) of t, the ms into the phase, and L, its length:
 *   wait   a loop, `length` ms, while the app gets ready, after `hold` ms still; the app opens no sooner than `first`.
 *          light: the light's offset across the glass, picture px; scale: the glasses' size; shown: their opacity.
 *   open   the opening, `length` ms, then `after` ms of black. On top of where the wait left them: light (added px),
 *          scale (times), shown (times); and curtain, the whole launch's opacity.
 * Each field is sampled into keys once, when the launch is compiled, and played on the native driver: a busy
 * JavaScript thread at start-up cannot stutter it.
 *
 * The art is the native splash's own (tools/media/brand/visor-icon/gen.mjs: assets/launch/glass.png, streaks.png,
 * frame.png, launchRig.ts), unless the launch names three PNGs of the server's (art, with their rig); the app keeps
 * those on the phone (launchArt.ts) and draws them from the launch after the one that fetched them. iOS's native splash
 * (app.config.ts, expo-splash-screen) is the binary's and the only part the server cannot change; Android's is the black
 * alone. `enterMs` is the glasses fading in where the native splash did not already have them; `off` is no launch.
 *
 * Nothing here imports React Native, so it is tested on its own (launchCore.test.ts).
 */
import { compileWith } from "../botTiles/core.ts";

/** The ground: black. The NATIVE splash's colour (app.config.ts), so it is a constant: a server value could only break the join. */
export const GROUND = "#000000";

/** Keys for Animated.interpolate: inputs only ever going up, always two at least. */
export type Keys = { inputRange: number[]; outputRange: number[] };

export type Box = { x: number; y: number; w: number; h: number };
export type Rig = {
  size: number; points: number; box: Box; light: Box;
  sway?: { from: number; by: number };
  glass: Box & { rTop: number; rBottom: number };
};
export type Art = { glass: string; light: string; frame: string };

/** A phase, compiled: its timings, and each field sampled over it (input 0 to 1: the phase from start to end). */
export type WaitPhase = { length: number; hold: number; first: number; light: Keys; scale: Keys; shown: Keys };
export type OpenPhase = { length: number; after: number; light: Keys; scale: Keys; shown: Keys; curtain: Keys };
export type Motion = { wait: WaitPhase; open: OpenPhase };
export type Look = { art: Art | null; rig: Rig; enterMs: number; off: boolean; motion: Motion; theirs: boolean };

/** The launch format this build plays. */
export const LAUNCH_FORMAT = 2;
/** How many keys a field is sampled into, per phase. */
export const SAMPLES = 96;
/** At most this many lets in a phase (the server's checkLets, MAX_LETS). */
const MAX_LETS = 16;
/** Bounds on what a field may say: anything past them is held to them, anything not a number is its rest. */
const FIELD: Record<string, { rest: number; lo: number; hi: number }> = {
  light: { rest: 0, lo: -4096, hi: 4096 }, scale: { rest: 1, lo: 0.05, hi: 20 }, shown: { rest: 1, lo: 0, hi: 1 }, curtain: { rest: 1, lo: 0, hi: 1 },
};
const NAME = /^[a-z][a-zA-Z0-9_]{0,23}$/;
/** Names the formulas already mean something by (pi, tau, and e = 2.718…): a let may not take them. */
const RESERVED = ["pi", "tau", "e"];

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const finite = (v: unknown, lo: number, hi: number): number | null => (typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi ? v : null);

/**
 * One phase's fields as keys. Throws on anything it cannot compile (a name it does not know, a function, a let that
 * is not one): the caller then plays the build's own launch, never a half-compiled one.
 */
function phaseKeys(spec: Record<string, unknown>, length: number, fields: readonly string[], where: string): Record<string, Keys> {
  const names = ["t", "L"], lets: Array<(v: Float64Array) => number> = [];
  const letSpec = spec.let ?? [];
  if (!Array.isArray(letSpec) || letSpec.length > MAX_LETS) throw new Error(`${where}.let: at most ${MAX_LETS} [name, formula] pairs`);
  for (const pair of letSpec) {
    if (!Array.isArray(pair) || typeof pair[0] !== "string" || !NAME.test(pair[0]) || RESERVED.includes(pair[0]) || names.includes(pair[0])) throw new Error(`${where}.let: a new name and a formula`);
    lets.push(formula(pair[1], names.slice(), `${where}.let ${pair[0]}`));
    names.push(pair[0]);
  }
  const out: Record<string, Keys> = {};
  for (const f of fields) {
    const b = FIELD[f]!, x = spec[f];
    if (x === undefined) { out[f] = { inputRange: [0, 1], outputRange: [b.rest, b.rest] }; continue; }
    const fn = formula(x, names, `${where}.${f}`), vals = new Float64Array(names.length), k: Keys = { inputRange: [], outputRange: [] };
    const n = typeof x === "number" ? 1 : SAMPLES;
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      vals[0] = u * length; vals[1] = length;
      for (let j = 0; j < lets.length; j++) vals[2 + j] = lets[j]!(vals);
      const v = fn(vals);
      k.inputRange.push(u);
      // A sample that is not a finite number is the field's rest: Animated throws on a key it cannot read.
      k.outputRange.push(Number.isFinite(v) ? Math.min(b.hi, Math.max(b.lo, v)) : b.rest);
    }
    out[f] = k;
  }
  return out;
}

/** A number, or a formula of `names`, compiled. */
function formula(x: unknown, names: readonly string[], where: string): (v: Float64Array) => number {
  if (typeof x === "number") { if (!Number.isFinite(x)) throw new Error(`${where}: not a finite number`); return () => x; }
  if (typeof x !== "string" || !x.trim() || x.length > 600) throw new Error(`${where}: a number or a formula`);
  try { return compileWith(x, names); } catch (e) { throw new Error(`${where}: ${(e as Error).message}`); }
}

/** A launch's motion, compiled whole. Throws on anything it will not play. */
export function compileMotion(spec: unknown): Motion {
  if (!isObj(spec)) throw new Error("a launch is an object");
  if ((spec.format ?? LAUNCH_FORMAT) !== LAUNCH_FORMAT) throw new Error(`format: ${LAUNCH_FORMAT}`);
  const w = spec.wait, o = spec.open;
  if (!isObj(w) || !isObj(o)) throw new Error("wait and open: each an object");
  const wl = finite(w.length, 120, 20000), hold = finite(w.hold ?? 0, 0, 5000), first = finite(w.first ?? 0, 0, 10000);
  const ol = finite(o.length, 0, 5000), after = finite(o.after ?? 0, 0, 2000);
  if (wl === null || hold === null || first === null) throw new Error("wait: length 120..20000 ms, hold 0..5000, first 0..10000");
  if (ol === null || after === null) throw new Error("open: length 0..5000 ms, after 0..2000");
  const wk = phaseKeys(w, wl, ["light", "scale", "shown"], "wait"), ok = phaseKeys(o, Math.max(1, ol), ["light", "scale", "shown", "curtain"], "open");
  return {
    wait: { length: wl, hold: Math.round(hold), first: Math.round(first), light: wk.light!, scale: wk.scale!, shown: wk.shown! },
    open: { length: Math.round(ol), after: Math.round(after), light: ok.light!, scale: ok.scale!, shown: ok.shown!, curtain: ok.curtain! },
  };
}

/** The largest image of the server's the app will keep, bytes. */
export const ART_MAX_BYTES = 2 * 1024 * 1024;

/** An image URL the app will fetch: https, or a path on the app's own server; no spaces, not long. */
export function artUrl(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const u = v.trim();
  return u.length > 0 && u.length <= 512 && !/\s/.test(u) && (/^https:\/\/[^/]+\//i.test(u) || /^\/[^/]/.test(u)) ? u : null;
}

/** A box of the picture, every number inside it; else null. */
function boxIn(v: unknown, size: number): Box | null {
  if (!isObj(v)) return null;
  const x = finite(v.x, -size, size), y = finite(v.y, -size, size), w = finite(v.w, 1, 2 * size), h = finite(v.h, 1, 2 * size);
  return x === null || y === null || w === null || h === null ? null : { x, y, w, h };
}

/** The server's rig (its art's geometry, in its picture's pixels), whole and sane, or null. */
export function rigOf(v: unknown): Rig | null {
  if (!isObj(v)) return null;
  const size = finite(v.size, 16, 8192), points = finite(v.points, 16, 2000);
  if (size === null || points === null) return null;
  const box = boxIn(v.box, size), light = boxIn(v.light, size), g = boxIn(v.glass, size);
  if (!box || !light || !g || !isObj(v.glass)) return null;
  const rTop = finite(v.glass.rTop, 0, size), rBottom = finite(v.glass.rBottom, 0, size);
  if (rTop === null || rBottom === null) return null;
  return { size, points, box, light, glass: { ...g, rTop, rBottom } };
}

/**
 * The launch to play: the server's (`kept`, the flag as the last bootstrap had it) where it compiles whole, else the
 * copy this build carries (`starter`). Art is the server's only whole (three usable URLs, with a rig of their own).
 */
export function readLook(kept: unknown, starter: unknown, build: Rig): Look {
  let spec: Record<string, unknown> = {}, motion: Motion, theirs = false;
  try { motion = compileMotion(kept); spec = kept as Record<string, unknown>; theirs = true; } catch {
    motion = compileMotion(starter);
    spec = isObj(starter) ? starter : {};
  }
  const a = isObj(spec.art) ? spec.art : {};
  const urls = { glass: artUrl(a.glass), light: artUrl(a.light), frame: artUrl(a.frame) }, rig = rigOf(spec.rig);
  const art = urls.glass && urls.light && urls.frame && rig ? (urls as Art) : null;
  return {
    art, motion, theirs,
    rig: art && rig ? rig : { ...build, box: { ...build.box }, light: { ...build.light }, glass: { ...build.glass } },
    enterMs: Math.round(finite(spec.enterMs, 0, 2000) ?? 420),
    off: spec.off === true,
  };
}

/** Where a picture's box lands in a view: the picture `rig.points` wide in the view's middle, as iOS's native splash puts it. */
export function placeIn(v: { w: number; h: number }, rig: Rig, b: Box): { left: number; top: number; width: number; height: number } {
  const k = rig.points / rig.size;
  return { left: (v.w - rig.points) / 2 + b.x * k, top: (v.h - rig.points) / 2 + b.y * k, width: b.w * k, height: b.h * k };
}

/** The file name an image URL is kept under on the phone: the same URL, the same file (FNV-1a, 52 bits, hex). */
export function artFile(url: string): string {
  let h1 = 0x811c9dc5, h2 = 0x01000193;
  for (let i = 0; i < url.length; i++) { const c = url.charCodeAt(i); h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0; h2 = Math.imul(h2 ^ c, 0x5bd1e995) >>> 0; }
  return `launch-${h1.toString(16).padStart(8, "0")}${(h2 & 0xfffff).toString(16).padStart(5, "0")}.png`;
}

/** Whether bytes are a PNG (its eight-byte signature). */
export const isPng = (b: Uint8Array): boolean => b.length > 8 && [137, 80, 78, 71, 13, 10, 26, 10].every((v, i) => b[i] === v);

// --- what it opens onto -------------------------------------------------------------------------------------------

/**
 * The colour the launch opens onto, or null when it has none: no colour given, one this cannot read (it reads a plain
 * opaque #RGB or #RRGGBB, with or without a full alpha), or one as dark as the launch's own ground, where an opening
 * would show nothing (then the curtain simply fades).
 */
export function opensOnto(c: unknown): string | null {
  if (typeof c !== "string") return null;
  const m = /^#(?:([0-9a-f]{3})f?|([0-9a-f]{6})(?:ff)?)$/i.exec(c.trim());
  if (!m) return null;
  const hex = m[2] ?? m[1]!.replace(/./g, "$&$&");
  const rgb = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return Math.max(...rgb) < DARK ? null : `#${hex.toUpperCase()}`;
}

/** A ground whose every channel is under this (of 255) is as dark as the launch's own: nothing to open onto. */
export const DARK = 32;

type Named = { readonly color?: object | null } | null | undefined;

/**
 * The ground of the screen the app is about to show, as its tree says it: the background of its root, or of the
 * Screen node inside a wrapper (a style's `background` or `backgroundColor`, a "$color.name" read from the screen's
 * theme over the app's); a Screen that names none has its theme's own (color.bg). Undefined when it cannot be told
 * (no screen, or a ground decided by a condition): the launch then fades and does not open.
 */
export function groundOf(screen: { readonly root?: unknown; readonly theme?: Named } | null | undefined, appTheme: Named): string | undefined {
  const colors: Record<string, unknown> = { ...(appTheme?.color ?? {}), ...(screen?.theme?.color ?? {}) };
  const read = (v: unknown): string | undefined => {
    if (typeof v !== "string") return undefined;
    if (!v.startsWith("$")) return v;
    const name = /^\$color\.(\w+)$/.exec(v)?.[1], c = name ? colors[name] : undefined;
    return typeof c === "string" ? c : undefined;
  };
  if (!screen?.root) return undefined;
  const queue: unknown[] = [screen.root];
  for (let seen = 0; queue.length > 0 && seen < 32; seen++) {
    const n = queue.shift() as { type?: unknown; style?: Record<string, unknown> | null; children?: unknown } | null;
    if (!n || typeof n !== "object") continue;
    const said = n.style?.background ?? n.style?.backgroundColor;
    if (said != null && (seen === 0 || n.type === "Screen")) return read(said);
    if (n.type === "Screen") break;
    if (Array.isArray(n.children)) queue.push(...n.children);
  }
  return read(colors.bg);
}

// --- up and down --------------------------------------------------------------------------------------------------

let up = true;                    // the curtain is up from the app's first render
let again = false;                // it has come up again since its first lift: a later wait
let onto: string | null = null;   // what it opens onto, said at the lift
const watching = new Set<() => void>();
const tell = () => { for (const f of Array.from(watching)) f(); };

/**
 * The app has something to show: the native splash goes (if it is still up) and the curtain opens onto `ground`, the
 * colour of what is under it (groundOf), or fades where there is none to open onto. Once: a lift while it is down
 * does nothing.
 */
export function liftLaunch(ground?: string | null): void {
  hideNativeSplash();
  if (!up) return;
  up = false;
  onto = opensOnto(ground);
  tell();
}

/** The app is waiting again with nothing to show (the boot view after signing in): the curtain comes back up. */
export function raiseLaunch(): void {
  if (up) return;
  up = true;
  again = true;
  tell();
}

/**
 * That later wait is over. Only a curtain that came up AGAIN goes down by this: at a cold start the boot view leaving
 * is not yet a picture to look at, and the lift is the splash gate's (sdui/shell/hooks/useSplashGate).
 */
export function releaseLaunch(ground?: string | null): void {
  if (again) liftLaunch(ground);
}

/** Calls `f` each time the launch goes up or down. Returns the unsubscribe. */
export function watchLaunch(f: () => void): () => void {
  watching.add(f);
  return () => { watching.delete(f); };
}

export const isUp = (): boolean => up;

/** Whether it is up again after its first lift (a later wait), not for the cold start. */
export const isUpAgain = (): boolean => up && again;

/** What the last lift opens onto: a colour, or null for a plain fade. */
export const launchOnto = (): string | null => onto;

/** Lift the native splash. index.ts holds it (preventAutoHideAsync); a runtime without the module has none to lift. */
export function hideNativeSplash(): void {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require("expo-splash-screen").hideAsync?.()?.catch?.(() => {});
  } catch { /* nothing was holding it */ }
}
