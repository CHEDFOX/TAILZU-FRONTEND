/**
 * THE SHEET THE FINGER MOVES, THE MATH (DragSheet.tsx). Free of react-native, tested on its own.
 *
 * The sheet is as tall as the most it opens to and is pushed down by `y`: 0 is fully open, its whole height is out of sight. A finger
 * on it moves the sheet or scrolls the list in it, and goes from one to the other without being lifted:
 *
 *   not fully open     the sheet moves, whichever way the finger goes; the list is held where it is
 *   fully open         the list scrolls; and from the list's top, a finger going down moves the sheet
 *   from the head      the sheet moves, always (the grab bar, the title)
 *
 * Every function a finger's event calls is a worklet: Reanimated runs it on the UI thread, node --test runs it as it is.
 */
import { detentHeights } from "../shell/blocks/sheetMath.ts";

/** How far ahead a let-go sheet is looked for: where it would coast to in this many seconds. */
export const COAST_S = 0.2;
/** Coasting to below this share of its lowest rest puts it away. */
export const AWAY_SHARE = 0.65;

/**
 * The heights the sheet rests at, lowest first, on a screen `screenH` tall: the asked shares of it, none taller than what is in the
 * sheet (`natural`), so a short list is a short sheet and not a tall one with nothing in it.
 */
export function restHeights(detents: unknown, screenH: number, natural: number): number[] {
  const cap = Number.isFinite(natural) && natural > 0 ? Math.ceil(natural) : Infinity;
  const out: number[] = [];
  for (const h of detentHeights(detents, screenH)) {
    const c = Math.min(h, cap);
    // Two rests a few points apart are one: nothing to pull between.
    if (c > 0 && (!out.length || c - out[out.length - 1] > 24)) out.push(c);
    else if (c > 0 && c > out[out.length - 1]) out[out.length - 1] = c;
  }
  return out;
}

/** Whether this move of the finger is the sheet's (else it is the list's). `dy` is down. */
export function sheetTakes(y: number, dy: number, scrollY: number, fromHead: boolean): boolean {
  "worklet";
  if (fromHead || y > 0.5) return true;
  return dy > 0 && scrollY <= 0.5;
}

/** The sheet after a move of `dy`, never higher than fully open nor lower than out of sight. */
export function movedTo(y: number, dy: number, top: number): number {
  "worklet";
  return Math.min(top, Math.max(0, y + dy));
}

/** Where a sheet let go at `y`, going `v` points a second (down), comes to rest: its `y`. `top` (its whole height) is put away. */
export function landsAt(rests: readonly number[], y: number, v: number): number {
  "worklet";
  const n = rests.length;
  if (!n) return 0;
  const top = rests[n - 1];
  const speed = Number.isFinite(v) ? v : 0;
  const at = top - y - speed * COAST_S;
  if (at < rests[0] * AWAY_SHARE) return top;
  let best = 0;
  for (let i = 1; i < n; i++) if (Math.abs(rests[i] - at) < Math.abs(rests[best] - at)) best = i;
  return top - rests[best];
}

/** How dark the page is behind it: full at its lowest rest and above, gone when it is. */
export function dimAt(rests: readonly number[], y: number): number {
  "worklet";
  const n = rests.length;
  if (!n) return 0;
  return Math.min(1, Math.max(0, (rests[n - 1] - y) / rests[0]));
}
