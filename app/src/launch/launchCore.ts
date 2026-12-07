/**
 * THE LAUNCH: the glasses. The bot's red visor alone, on black, with the light on its glass swaying a little; then the
 * glass opens onto the app.
 *
 * The art is made by tools/media/brand/visor-icon/gen.mjs: assets/launch/splash.png, a square with the glasses across
 * it, which iOS's native splash draws in the middle of the screen on GROUND (app.config.ts, expo-splash-screen);
 * Android's native splash can only be a small icon in a circle, so there it is GROUND alone and the glasses come in
 * with the curtain. The curtain (LaunchCurtain.tsx) draws the same glasses in two parts, the glass and its light
 * (launchRig.ts), the same size in the same place on the same black, lifts the native splash from under it, and plays:
 * the light sways inside the glass, across and back, for as long as the app needs.
 *
 * THE OPENING is the plainest one: the glasses dissolve into the black, smoothly; the black stands alone for a beat
 * (BLACK_MS); and then the curtain is gone at once and the app is there. No colour is opened onto and nothing grows.
 * (The app still says what its first screen's ground is when it lifts the launch, liftLaunch(ground), groundOf,
 * opensOnto: earlier openings went through that colour, and a later one may again; this one does not read it.)
 *
 * The curtain comes up again for a later wait (raiseLaunch: the boot view after signing in) and opens the same way
 * when that wait is over (releaseLaunch).
 *
 * How long each beat lasts is the server's to tune (app.splash.holdMs, moveMs, openMs; beatTimes), inside bounds, so
 * no value can hold the app; app.splash.maxHoldMs still opens it whatever happens.
 *
 * Builds before this one played other launches (a head on white with swinging antennas; before that a motion the
 * server sent, "app.launch"). The server still sends what they read; this build does not read it.
 *
 * Nothing here imports React Native, so it is tested on its own (launchCore.test.ts).
 */

/** The ground: black. The NATIVE splash's colour (app.config.ts), so it is a constant: a server value could only break the join. */
export const GROUND = "#000000";

/** How long the black stands alone, the glasses gone, before the app is there, ms. */
export const BLACK_MS = 120;

/**
 * The beats, ms: the glasses still, as the splash had them (hold); the light's pass across the glass, and each pass
 * back and across again while the app is not ready (move); the glasses dissolving into the black (open).
 */
export const BEATS = { holdMs: 200, moveMs: 1400, openMs: 700 } as const;
export type Beats = { holdMs: number; moveMs: number; openMs: number };

/** The longest any one beat may be, ms: a server value past it is cut to it. */
export const BEAT_MAX_MS = 2000;

/**
 * The beats as the curtain read them from the server's knobs (app.splash.holdMs, moveMs, openMs, each with BEATS's
 * value as its fallback), held to 0..BEAT_MAX_MS; a value that is no number is the build's own.
 */
export function beatTimes(read: Partial<Record<keyof Beats, number>>): Beats {
  const beat = (key: keyof Beats) => {
    const v = read[key];
    return typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(BEAT_MAX_MS, Math.round(v))) : BEATS[key];
  };
  return { holdMs: beat("holdMs"), moveMs: beat("moveMs"), openMs: beat("openMs") };
}

/** The least a cold start shows of the launch before it opens, ms: the hold and the light's first pass across. */
export const firstMs = (b: Beats): number => b.holdMs + b.moveMs;

/** A pass of the light shorter than this, ms, is no sway at all: the light stays where the splash had it. */
export const SWAY_MIN_MS = 120;

/** Keys for Animated.interpolate: inputs only ever going up, always two at least. */
export type Keys = { inputRange: number[]; outputRange: number[] };

/**
 * The light's sway, on u from 0 to 1 (one whole sway: across in the first half, back in the second): how far across
 * it is, 0 where the splash had it, 1 at the far side. A cosine, so it eases out of each end and into the other, and
 * its last key is its first: the curtain plays it as a loop on the native driver, and the loop has no step in it.
 */
export function swayKeys(steps = 48): Keys {
  const n = Math.max(4, Math.round(steps)), inputRange: number[] = [], outputRange: number[] = [];
  for (let k = 0; k <= n; k++) {
    inputRange.push(k / n);
    outputRange.push(k === n ? 0 : (1 - Math.cos((2 * Math.PI * k) / n)) / 2);
  }
  return { inputRange, outputRange };
}

/** Smootherstep: from 0 to 1 with no speed and no push at either end. Every curve of the opening is made of it. */
export const ease = (x: number): number => { const u = Math.max(0, Math.min(1, x)); return u >= 1 ? 1 : u * u * u * (u * (u * 6 - 15) + 10); };

/** How much bigger the glasses are at the far side of each sway: the picture breathes toward you, barely. */
export const BREATH = 1.022;

/**
 * THE OPENING, on u from 0 to 1: `out`, how much of the glasses is left (their opacity), from all to none, with no
 * speed at either end. After it the black stands for BLACK_MS and the curtain is gone at once.
 */
export function openKeys(steps = 40): Record<"out", Keys> {
  const n = Math.max(4, Math.round(steps)), out: Keys = { inputRange: [], outputRange: [] };
  for (let i = 0; i <= n; i++) { out.inputRange.push(i / n); out.outputRange.push(1 - ease(i / n)); }
  return { out };
}

// --- the look: the server's ------------------------------------------------------------------------------------

/**
 * THE LOOK IS THE SERVER'S: the bootstrap flag app.splash.look, served on the launch's own path (TAILZU-BACKEND
 * phone/launch.ts: shared/launch/glasses.json or one pushed with PUT /v1/admin/launch/glasses; art at
 * /v1/launch/art/<name>.png; docs/launch.md). Everything the launch draws and how it moves, past the native
 * splash, which is in the binary and the one thing a server cannot change:
 *   art       three image URLs, the glass's paint, its light and the frame (gen.mjs's glass.png, streaks.png,
 *             frame.png, or anything drawn the same way). The app downloads them and keeps them on the phone, and the
 *             launch draws them from the start AFTER the one that fetched them (the launch plays before anything is
 *             fetched). None, or any one unusable: the build's own, which is the native splash exactly.
 *   rig       the art's geometry, in its picture's pixels (launchRig.ts's shape); read only with art.
 *   sway      where the light starts (`from`) and how far it moves (`by`), picture pixels.
 *   breath    how much bigger the glasses are at the far side of each sway.
 *   opening   "dissolve" (the glasses fade into the black, then the app at once), "fade" (the whole curtain fades
 *             onto the app) or "cut" (the app at once).
 *   blackMs   the black alone after a dissolve, before the app.
 *   enterMs   the glasses fading in where the native splash did not have them (Android; and any art of the server's,
 *             which the native splash cannot have).
 *   off       no launch at all: the native splash simply goes when the app is ready.
 * The beats (app.splash.holdMs, moveMs, openMs, maxHoldMs) stay knobs of their own.
 */
export type Box = { x: number; y: number; w: number; h: number };
export type Rig = {
  size: number; points: number; box: Box; light: Box;
  sway: { from: number; by: number };
  glass: Box & { rTop: number; rBottom: number };
};
export type Art = { glass: string; light: string; frame: string };
export type Opening = "dissolve" | "fade" | "cut";
export type Look = { art: Art | null; rig: Rig; breath: number; opening: Opening; blackMs: number; enterMs: number; off: boolean };

/** The knob's fallback: the build's own launch. The app's knob manifest lists it from here (an object knob). */
export const LOOK_KNOB = {
  art: { glass: "", light: "", frame: "" },
  rig: {},
  sway: {},
  breath: 1.022,
  opening: "dissolve",
  blackMs: 120,
  enterMs: 420,
  off: false,
};

/** The largest image of the server's the app will keep, bytes. */
export const ART_MAX_BYTES = 2 * 1024 * 1024;

/** An image URL the app will fetch: https, or a path on the app's own server; no spaces, not long. */
export function artUrl(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const u = v.trim();
  return u.length > 0 && u.length <= 512 && !/\s/.test(u) && (/^https:\/\/[^/]+\//i.test(u) || /^\/[^/]/.test(u)) ? u : null;
}

const finite = (v: unknown, lo: number, hi: number): number | null => (typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi ? v : null);
const within = (v: unknown, lo: number, hi: number, d: number): number => finite(v, lo, hi) ?? d;

/** A box of the picture, every number inside it; else null. */
function boxIn(v: unknown, size: number): Box | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>, x = finite(o.x, -size, size), y = finite(o.y, -size, size), w = finite(o.w, 1, 2 * size), h = finite(o.h, 1, 2 * size);
  return x === null || y === null || w === null || h === null ? null : { x, y, w, h };
}

/** The server's rig, whole and sane, or null (then the build's is used, and the build's art with it). */
export function rigOf(v: unknown): Rig | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>, size = finite(o.size, 16, 8192), points = finite(o.points, 16, 2000);
  if (size === null || points === null) return null;
  const box = boxIn(o.box, size), light = boxIn(o.light, size), g = boxIn(o.glass, size), sw = o.sway as Record<string, unknown> | undefined;
  if (!box || !light || !g || !sw || typeof sw !== "object") return null;
  const gr = o.glass as Record<string, unknown>, rTop = finite(gr.rTop, 0, size), rBottom = finite(gr.rBottom, 0, size);
  const from = finite(sw.from, -size, size), by = finite(sw.by, 0, size);
  if (rTop === null || rBottom === null || from === null || by === null) return null;
  return { size, points, box, light, sway: { from, by }, glass: { ...g, rTop, rBottom } };
}

/**
 * The look, from the knob's value (anything) and the build's own rig: every field held to its bounds, anything
 * unreadable the build's. Art is used only whole (three usable URLs) and only with a whole rig of its own.
 */
export function readLook(raw: unknown, build: Rig): Look {
  const o = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const a = o.art && typeof o.art === "object" ? (o.art as Record<string, unknown>) : {};
  const urls = { glass: artUrl(a.glass), light: artUrl(a.light), frame: artUrl(a.frame) };
  const theirs = rigOf(o.rig);
  const art = urls.glass && urls.light && urls.frame && theirs ? (urls as Art) : null;
  const base = art && theirs ? theirs : build;
  const sw = o.sway && typeof o.sway === "object" ? (o.sway as Record<string, unknown>) : {};
  const rig: Rig = {
    ...base, box: { ...base.box }, light: { ...base.light }, glass: { ...base.glass },
    sway: { from: within(sw.from, -base.size, base.size, base.sway.from), by: within(sw.by, 0, base.size, base.sway.by) },
  };
  const opening: Opening = o.opening === "fade" || o.opening === "cut" ? o.opening : "dissolve";
  return {
    art, rig, opening,
    breath: within(o.breath, 1, 1.1, LOOK_KNOB.breath),
    blackMs: Math.round(within(o.blackMs, 0, 1000, LOOK_KNOB.blackMs)),
    enterMs: Math.round(within(o.enterMs, 0, 2000, LOOK_KNOB.enterMs)),
    off: o.off === true,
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
