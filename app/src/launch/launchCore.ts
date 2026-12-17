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
 * FORMAT 3 (builds that say LaunchFace, TAILZU-BACKEND phone/launchFace.ts, docs/launch.md "Format 3") ENDS ON THE BOT'S FACE.
 * `open` then also moves the glasses to where Xobe's header draws the face, as `fly` (0 to 1 of the way), shrinks glasses and
 * head together (`size`), lifts the black (`ground`) and grows the head round the glasses (`face`, `faceScale`), and its
 * formulas read `end`, the size they end at. `land` says where, in points from the left of the screen and the safe area's
 * top, so the same numbers are right under any notch (flightTo). `calm` is format 2's dissolve, played instead of the flight
 * when Reduce Motion is on or the screen under the launch has no face (hasLaunchFace says whether it has). A format 2 look
 * plays as it always did: no flight, and `calm` is its `open`.
 *
 * The art is the build's own (tools/media/brand/visor-icon/gen.mjs: assets/launch/glass.png, streaks.png,
 * frame.png, launchRig.ts), unless the launch names three PNGs of the server's (art, with their rig); the app keeps
 * those on the phone (launchArt.ts) and draws them from the launch after the one that fetched them. The native splash
 * (app.config.ts, expo-splash-screen) is the binary's, so it is plain black on both platforms and commits the launch to
 * nothing: `enterMs` is the picture fading in from that black; `off` is no launch.
 *
 * Nothing here imports React Native, so it is tested on its own (launchCore.test.ts).
 */
import { compileWith } from "../botTiles/core.ts";
import { cmpVersion } from "../sdui/shell/cmpVersion.ts";
import { RIG } from "./launchRig.ts";

/** The ground: black. The NATIVE splash's colour (app.config.ts), so it is a constant: a server value could only break the join. */
export const GROUND = "#000000";

/** Keys for Animated.interpolate: inputs only ever going up, always two at least. */
export type Keys = { inputRange: number[]; outputRange: number[] };

export type Box = { x: number; y: number; w: number; h: number };
export type Rig = {
  size: number; points: number; box: Box; light: Box;
  sway?: { from: number; by: number };
  glass: Box & { rTop: number; rBottom: number };
  /** The head's square in the same pixels (head.png): the build's own art only. */
  head?: Box;
};
export type Art = { glass: string; light: string; frame: string };

/** A phase, compiled: its timings, and each field sampled over it (input 0 to 1: the phase from start to end). */
export type WaitPhase = { length: number; hold: number; first: number; light: Keys; scale: Keys; shown: Keys };
/**
 * An opening: light (added px), scale (the glasses', times), shown (theirs, times), curtain (the whole launch's opacity), and
 * the flight's: fly (0 to 1 of the way to the landing), size (glasses and head together), ground (the black's opacity), face
 * and faceScale (the head's opacity and size). `handAt`: the ms at which the app's own face may show under the launch's.
 */
export type OpenPhase = {
  length: number; after: number; handAt: number;
  light: Keys; scale: Keys; shown: Keys; curtain: Keys; fly: Keys; size: Keys; ground: Keys; face: Keys; faceScale: Keys;
};
/** Where a flight ends: the glasses' middle, in points from the left of the screen and from the safe area's top, and the glass's width. */
export type Land = { x: number; y: number; width: number };
/** `calm` is the dissolve (format 2's whole opening); `land` is null for format 2, which has no flight; `end` is the size a flight ends at. */
export type Motion = { wait: WaitPhase; open: OpenPhase; calm: OpenPhase; land: Land | null; end: number };
export type Look = { art: Art | null; rig: Rig; enterMs: number; off: boolean; motion: Motion; theirs: boolean };

/** The newest launch format this build plays (3: ends on the bot's face); format 2 plays as it always did. */
export const LAUNCH_FORMAT = 3;
/** How many keys a field is sampled into, per phase. */
export const SAMPLES = 96;
/** At most this many lets in a phase (the server's checkLets, MAX_LETS). */
const MAX_LETS = 16;
/** Bounds on what a field may say: anything past them is held to them, anything not a number is its rest. */
const FIELD: Record<string, { rest: number; lo: number; hi: number }> = {
  light: { rest: 0, lo: -4096, hi: 4096 }, scale: { rest: 1, lo: 0.05, hi: 20 }, shown: { rest: 1, lo: 0, hi: 1 }, curtain: { rest: 1, lo: 0, hi: 1 },
  // The flight (format 3): not flown, the black all there, no head.
  fly: { rest: 0, lo: 0, hi: 1 }, size: { rest: 1, lo: 0.02, hi: 20 }, ground: { rest: 1, lo: 0, hi: 1 }, face: { rest: 0, lo: 0, hi: 1 }, faceScale: { rest: 1, lo: 0.05, hi: 20 },
};
const FLIGHT_FIELDS = ["fly", "size", "ground", "face", "faceScale"] as const;
const NAME = /^[a-z][a-zA-Z0-9_]{0,23}$/;
/** Names the formulas already mean something by (pi, tau, and e = 2.718…): a let may not take them. */
const RESERVED = ["pi", "tau", "e"];

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const finite = (v: unknown, lo: number, hi: number): number | null => (typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi ? v : null);

/**
 * One phase's fields as keys. Throws on anything it cannot compile (a name it does not know, a function, a let that
 * is not one): the caller then plays the build's own launch, never a half-compiled one.
 */
function phaseKeys(spec: Record<string, unknown>, length: number, fields: readonly string[], where: string, extra: ReadonlyArray<readonly [string, number]> = []): Record<string, Keys> {
  const names = ["t", "L", ...extra.map((e) => e[0])], lets: Array<(v: Float64Array) => number> = [];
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
      extra.forEach((e, j) => { vals[2 + j] = e[1]; });
      for (let j = 0; j < lets.length; j++) vals[2 + extra.length + j] = lets[j]!(vals);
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

/**
 * An opening, compiled: format 2's `open` and `calm` (no flight fields: they are at rest), or format 3's `open` with the flight's.
 * `end` is a name its formulas read (format 3's `open` only).
 */
function openPhase(o: Record<string, unknown>, where: string, flight: boolean, end: number): OpenPhase {
  const ol = finite(o.length, flight ? 200 : 0, flight ? 8000 : 5000), after = finite(o.after ?? 0, 0, 2000);
  if (ol === null || after === null) throw new Error(`${where}: length ${flight ? "200..8000" : "0..5000"} ms, after 0..2000`);
  const handAt = finite(o.handAt ?? ol, 0, ol);
  if (handAt === null) throw new Error(`${where}: handAt 0..length ms`);
  const fields = ["light", "scale", "shown", "curtain", ...(flight ? FLIGHT_FIELDS : [])];
  const k = phaseKeys(o, Math.max(1, ol), fields, where, flight ? [["end", end]] : []);
  const rest = (f: string): Keys => ({ inputRange: [0, 1], outputRange: [FIELD[f]!.rest, FIELD[f]!.rest] });
  return {
    length: Math.round(ol), after: Math.round(after), handAt: Math.round(handAt),
    light: k.light!, scale: k.scale!, shown: k.shown!, curtain: k.curtain!,
    fly: k.fly ?? rest("fly"), size: k.size ?? rest("size"), ground: k.ground ?? rest("ground"), face: k.face ?? rest("face"), faceScale: k.faceScale ?? rest("faceScale"),
  };
}

/** The size a flight ends at, as a multiple of the size the glasses are drawn at: the landing's glass width over the drawn glass's. */
export const endSize = (land: Land, rig: Rig): number => land.width / (rig.glass.w * (rig.points / rig.size));

/**
 * A launch's motion, compiled whole. Throws on anything it will not play. Format 3's landing is for the BUILD's art (`build`: the
 * head and the header's face are the build's own, drawn round the build's own glasses), so `end` is read off it.
 */
export function compileMotion(spec: unknown, build: Rig = RIG as unknown as Rig): Motion {
  if (!isObj(spec)) throw new Error("a launch is an object");
  const format = spec.format ?? 2;
  if (format !== 2 && format !== 3) throw new Error("format: 2 or 3");
  const w = spec.wait, o = spec.open;
  if (!isObj(w) || !isObj(o)) throw new Error("wait and open: each an object");
  const wl = finite(w.length, 120, 20000), hold = finite(w.hold ?? 0, 0, 5000), first = finite(w.first ?? 0, 0, 10000);
  if (wl === null || hold === null || first === null) throw new Error("wait: length 120..20000 ms, hold 0..5000, first 0..10000");
  const wk = phaseKeys(w, wl, ["light", "scale", "shown"], "wait");
  const wait: WaitPhase = { length: wl, hold: Math.round(hold), first: Math.round(first), light: wk.light!, scale: wk.scale!, shown: wk.shown! };
  if (format === 2) {
    const open = openPhase(o, "open", false, 1);
    return { wait, open, calm: open, land: null, end: 1 };
  }
  const l = spec.land, c = spec.calm;
  if (!isObj(l) || !isObj(c)) throw new Error("land and calm: each an object");
  const x = finite(l.x, 0, 400), y = finite(l.y, 0, 400), width = finite(l.width, 8, 120);
  if (x === null || y === null || width === null) throw new Error("land: x 0..400, y 0..400, width 8..120 pt");
  const land = { x, y, width }, end = endSize(land, build);
  return { wait, open: openPhase(o, "open", true, end), calm: openPhase(c, "calm", false, 1), land, end };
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
  try { motion = compileMotion(kept, build); spec = kept as Record<string, unknown>; theirs = true; } catch {
    motion = compileMotion(starter, build);
    spec = isObj(starter) ? starter : {};
  }
  const a = isObj(spec.art) ? spec.art : {};
  const urls = { glass: artUrl(a.glass), light: artUrl(a.light), frame: artUrl(a.frame) }, rig = rigOf(spec.rig);
  // A look that ends on the face (format 3) draws the build's own art: the head is drawn round the build's own glasses.
  const art = !motion.land && urls.glass && urls.light && urls.frame && rig ? (urls as Art) : null;
  return {
    art, motion, theirs,
    rig: art && rig ? rig : { ...build, box: { ...build.box }, light: { ...build.light }, glass: { ...build.glass }, ...(build.head ? { head: { ...build.head } } : {}) },
    enterMs: Math.round(finite(spec.enterMs, 0, 2000) ?? 420),
    off: spec.off === true,
  };
}

/** Where a picture's box lands in a view: the picture `rig.points` wide in the view's middle. */
export function placeIn(v: { w: number; h: number }, rig: Rig, b: Box): { left: number; top: number; width: number; height: number } {
  const k = rig.points / rig.size;
  return { left: (v.w - rig.points) / 2 + b.x * k, top: (v.h - rig.points) / 2 + b.y * k, width: b.w * k, height: b.h * k };
}

// --- the flight: where the glasses end, on any screen ------------------------------------------------------------------

/**
 * WHERE THE FLIGHT ENDS, as the translation (points) the glasses and head make by the end of it, for this view and this
 * safe-area top; `end` is the size they end at.
 *
 * The launch is drawn in the view that fills the app, the glasses' middle in the middle of it (placeIn). The header's face is
 * drawn in the same window by the app's own screen, at `land.x` from the screen's left and `land.y` under the safe area's top
 * (TAILZU-BACKEND modeHead.ts HEAD, faceMark): so the target is `land` with the safe-area top added, and nothing about the
 * phone (its width, its height, a notch, a Dynamic Island, an Android status bar) is in the look. The size is scaled about the
 * view's middle, so the glass's own small offset from the picture's middle (a hair) is taken off the translation: the glasses'
 * middle ends exactly on the target, not near it.
 */
export function flightTo(view: { w: number; h: number }, top: number, land: Land, rig: Rig): { dx: number; dy: number; end: number } {
  const K = rig.points / rig.size, end = endSize(land, rig);
  const mx = (rig.glass.x + rig.glass.w / 2 - rig.size / 2) * K, my = (rig.glass.y + rig.glass.h / 2 - rig.size / 2) * K;
  return { dx: land.x - view.w / 2 - end * mx, dy: top + land.y - view.h / 2 - end * my, end };
}

/**
 * Where the glasses' middle is, in the view, `fly` of the way along with the glasses and head at `size`: for the tests, and the
 * one place that says how the curtain's transform (translate, then scale about the view's middle) lands the glasses.
 */
export function glassesAt(view: { w: number; h: number }, top: number, land: Land, rig: Rig, fly: number, size: number): { x: number; y: number } {
  const K = rig.points / rig.size, f = flightTo(view, top, land, rig);
  const mx = (rig.glass.x + rig.glass.w / 2 - rig.size / 2) * K, my = (rig.glass.y + rig.glass.h / 2 - rig.size / 2) * K;
  return { x: view.w / 2 + size * mx + fly * f.dx, y: view.h / 2 + size * my + fly * f.dy };
}

/**
 * Where the head grows from, relative to the head's own middle (points): scaling a picture about ITS middle by `s` and then
 * moving it by `(1 - s)` times this is scaling it about the glasses' middle, which is what the head grows round.
 */
export function headPivot(rig: Rig): { x: number; y: number } {
  const K = rig.points / rig.size, h = rig.head ?? { x: 0, y: 0, w: rig.size, h: rig.size };
  return { x: (rig.glass.x + rig.glass.w / 2 - (h.x + h.w / 2)) * K, y: (rig.glass.y + rig.glass.h / 2 - (h.y + h.h / 2)) * K };
}

// --- the face: what is under the launch, and when the app's own may show ----------------------------------------------

/** The bundled picture of the bot's face (resolveMedia.ts BUNDLED_ASSETS), by the name the server's Image node gives it. */
export const FACE_ASSET = "LaunchFace";

/** Whether a node's picture source is the bot's face: `{ asset: "LaunchFace" }` or the string forms. */
export function isFaceSource(src: unknown): boolean {
  return typeof src === "string" ? src === `asset:${FACE_ASSET}` || src === FACE_ASSET : isObj(src) && src.asset === FACE_ASSET;
}

/**
 * Whether the first screen has the bot's face in it (an Image whose source is the bundled face): the one thing that makes the
 * launch fly to the header. Anything else under it (the sign-in, a language pick, a deep link's page, the welcome that fades
 * its head in, a screen the phone kept from before this build) has no face to land on, and the launch dissolves as it did.
 * Looked for through at most 600 nodes, breadth first; a node that is not an object is passed over.
 */
export function hasLaunchFace(root: unknown): boolean {
  const queue: unknown[] = [root];
  for (let seen = 0; queue.length > 0 && seen < 600; seen++) {
    const n = queue.shift();
    if (!isObj(n)) continue;
    if (n.type === "Image" && isObj(n.props) && isFaceSource(n.props.source)) return true;
    if (Array.isArray(n.children)) queue.push(...n.children);
  }
  return false;
}

/** The first store build whose native splash is plain black, so a launch can be anything: the face needs it (the glasses fly from black). */
export const FACE_FROM = "8.9.3";

/** Whether this binary can play the launch that ends on the face (declared as "LaunchFace"): its version is FACE_FROM or later. */
export const faceBuild = (version: string): boolean => cmpVersion(version, FACE_FROM) >= 0;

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

// --- opened by the keyboard's mic -----------------------------------------------------------------------------------

/**
 * Whether the app was opened for one of `screens` by the link that opened it: the keyboard's mic opens it at its own link to the
 * screen that turns the microphone on (kb.deepLink.urlTemplate, "tulmi://s/{screen}" by default, the screen kb.flow.armScreenId).
 * Read from the link's last path segment, so a template that moves the screen's name elsewhere in the path still reads; a query
 * or a fragment after it is not the name. No link, or one to any other screen: false.
 */
export function openedForScreen(url: string | null | undefined, screens: readonly string[]): boolean {
  if (typeof url !== "string" || !url) return false;
  const path = url.split(/[?#]/)[0] ?? "";
  if (!/^[a-z][a-z0-9+.-]*:\/\/[^/]*\/./i.test(path)) return false;
  let last = path.replace(/\/+$/, "").split("/").pop() ?? "";
  try { last = decodeURIComponent(last); } catch { /* the name as it is */ }
  return !!last && screens.includes(last);
}

// --- up and down --------------------------------------------------------------------------------------------------

let up = true;                    // the curtain is up from the app's first render
let faceUnder = false;            // the screen the last lift opens onto has the bot's face in it (hasLaunchFace)
let faceHeld = true;              // the app's own face (Xobe's header) is held back, while the launch is yet to fly to it
const faceWatching = new Set<() => void>();
let again = false;                // it has come up again since its first lift: a later wait
let onto: string | null = null;   // what it opens onto, said at the lift
const watching = new Set<() => void>();
const tell = () => { for (const f of Array.from(watching)) f(); };

/**
 * The app has something to show: the native splash goes (if it is still up) and the curtain opens onto `ground`, the
 * colour of what is under it (groundOf), or fades where there is none to open onto. Once: a lift while it is down
 * does nothing.
 */
export function liftLaunch(ground?: string | null, face?: boolean): void {
  hideNativeSplash();
  if (!up) return;
  up = false;
  onto = opensOnto(ground);
  faceUnder = face === true;
  // No face under it (the cap, an error, the sign-in): nothing is flying to one, so nothing holds the app's own back.
  if (!faceUnder) releaseFace();
  tell();
}

/** The app is waiting again with nothing to show (the boot view after signing in): the curtain comes back up. */
export function raiseLaunch(): void {
  if (up) return;
  up = true;
  again = true;
  faceUnder = false;
  holdFace();
  tell();
}

/**
 * That later wait is over. Only a curtain that came up AGAIN goes down by this: at a cold start the boot view leaving
 * is not yet a picture to look at, and the lift is the splash gate's (sdui/shell/hooks/useSplashGate).
 */
export function releaseLaunch(ground?: string | null): void {
  if (again) liftLaunch(ground);
}

/**
 * THE APP'S OWN FACE IS HELD BACK while the launch is up and until it is meant to show (`handAt`, under the launch's identical
 * one), so it is not seen under the lifting black before the glasses arrive: it comes from the head growing round them. Held
 * from the first render; let go at the lift when nothing flies to it, by the curtain at `handAt` or when it dissolves instead,
 * and by the curtain going. Image.tsx draws a bundled face at opacity 0 while this is held (useFaceHeld).
 */
export const isFaceHeld = (): boolean => faceHeld;
export function holdFace(): void { if (!faceHeld) { faceHeld = true; for (const f of Array.from(faceWatching)) f(); } }
export function releaseFace(): void { if (faceHeld) { faceHeld = false; for (const f of Array.from(faceWatching)) f(); } }
/** Calls `f` when the face is held or let go. Returns the unsubscribe. */
export function watchFace(f: () => void): () => void {
  faceWatching.add(f);
  return () => { faceWatching.delete(f); };
}

/** Whether the first screen had the face under the launch when it lifted: the opening is the flight to it, else the dissolve. */
export const launchFaceUnder = (): boolean => faceUnder;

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
