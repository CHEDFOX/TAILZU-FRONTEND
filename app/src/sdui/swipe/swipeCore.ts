/**
 * A SWIPE ON A NODE (types.ts NodeEvent "onSwipeLeft" / "onSwipeRight"; capability "Swipe1"): what counts as one.
 *
 * Pure, so the rule is tested on its own. A finger counts as a swipe once it has gone SWIPE.min px sideways, more sideways
 * than up or down (so a scroll is still a scroll), or a short flick faster than SWIPE.flick px a second. Left is the finger
 * moving left (the next one comes in from the right).
 */
export const SWIPE = { min: 48, flick: 600, flickMin: 18, claim: 12 } as const;

/** Whether this move is sideways enough that the swipe should take the finger from a scroll. */
export function claims(dx: number, dy: number): boolean {
  return Math.abs(dx) > SWIPE.claim && Math.abs(dx) > Math.abs(dy) * 1.5;
}

/** What a finger lifted after moving dx, dy at vx px a second comes to. */
export function swipeOf(dx: number, dy: number, vx = 0): "left" | "right" | null {
  if (Math.abs(dx) <= Math.abs(dy)) return null;
  const far = Math.abs(dx) >= SWIPE.min;
  const flick = Math.abs(vx) >= SWIPE.flick && Math.abs(dx) >= SWIPE.flickMin && Math.sign(vx) === Math.sign(dx);
  if (!far && !flick) return null;
  return dx < 0 ? "left" : "right";
}
