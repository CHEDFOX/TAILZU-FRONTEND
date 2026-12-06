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
 * THE OPENING is how black becomes the app without a cut. The app says what its first screen's ground is when it lifts
 * the launch (liftLaunch(ground); groundOf reads it from the screen). The glass itself turns that colour, as glass does when
 * light floods it: the light on it widens across it and its red pales, through rose, to the app's colour, while the
 * glasses grow, smoothly, until the glass is the whole screen; then the curtain fades, and under it is a screen of that
 * very colour. A white screen is reached through white, a cream one through cream. Where the first
 * screen is as dark as the launch (the sign-in), or says no colour, there is nothing to open onto and the curtain
 * simply fades (opensOnto).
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

/** How long the curtain takes to fade onto the app once it has opened (or, with nothing to open onto, at once), ms. */
export const FADE_MS = 320;

/**
 * The beats, ms: the glasses still, as the splash had them (hold); the light's pass across the glass, and each pass
 * back and across again while the app is not ready (move); the glass opening onto the app (open).
 */
export const BEATS = { holdMs: 200, moveMs: 1400, openMs: 1100 } as const;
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

/** How many times wider the light on the glass gets as the glass floods: its streaks spread until they are all of it. */
export const SPREAD = 5;

/** The glass is all the app's colour this far through the opening; the rest is the glass still growing. */
export const WASHED = 0.62;

/**
 * THE OPENING, on u from 0 to 1. One thing happens: the glass floods with light and grows. Nothing is laid over the
 * glasses and nothing starts or stops at speed:
 *   `spread`  the light on the glass widening, from its own width to SPREAD times it;
 *   `wash`    the app's colour coming up inside the glass, under that light (its opacity): red, rose, the colour;
 *   `grow`    the glasses growing, by a ratio, eased at both ends, from their own size to `cover`, where the glass is
 *             over the whole screen (coverScale);
 *   `fill`    the app's colour over everything at the very end, so the last frame is that colour exactly.
 */
export function openKeys(cover: number, steps = 40): Record<"spread" | "wash" | "grow" | "fill", Keys> {
  const to = Number.isFinite(cover) && cover > 1 ? cover : 1, n = Math.max(4, Math.round(steps));
  const make = (f: (u: number) => number): Keys => {
    const k: Keys = { inputRange: [], outputRange: [] };
    for (let i = 0; i <= n; i++) { k.inputRange.push(i / n); k.outputRange.push(f(i / n)); }
    return k;
  };
  return {
    spread: make((u) => 1 + (SPREAD - 1) * ease(u / WASHED)),
    wash: make((u) => ease(u / WASHED)),
    grow: make((u) => (u === 1 ? to : Math.pow(to, ease((u - 0.1) / 0.9)))),
    fill: make((u) => ease((u - 0.8) / 0.2)),
  };
}

/** The glass, in points: its width, its height, and how round its bottom corners are. */
export type Shape = { w: number; h: number; rBottom: number };

/**
 * How many times their drawn size the glasses must be, in the middle of a w x h screen, for the glass to be over all
 * of it, and a little over: its height past the screen's, and the part of its width between its round bottom corners
 * past the screen's width.
 */
export function coverScale(w: number, h: number, glass: Shape): number {
  return 1.06 * Math.max(1, w / Math.max(1, glass.w - 2 * glass.rBottom), h / Math.max(1, glass.h));
}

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
