/**
 * NEAR ITS END (Screen.tsx `on.onEndReached`, the capability ScreenEnd): whether a page scrolled to `y` asks for more now.
 *
 * Within `ahead` px of its end it asks, ONCE FOR EACH HEIGHT: what it asked for makes it taller, and only then may it ask again. A page
 * with nothing more to give stays the height it was and is never asked twice; a page not yet measured never asks.
 */
export function asksForMore(o: { y: number; view: number; content: number; askedAt: number; ahead: number }): boolean {
  if (o.content <= 0 || o.view <= 0 || o.askedAt === o.content) return false;
  return o.y + o.view >= o.content - o.ahead;
}

/**
 * NEAR ITS TOP (Screen.tsx `on.onStartReached`, the capability ScreenStart): whether a page scrolled to `y` asks for what came before.
 * Only once the person has had their finger on it (a page that opens at its end passes its top on the way there, untouched), within
 * `ahead` px of the top, and once for each height.
 */
export function asksForEarlier(o: { y: number; content: number; askedAt: number; ahead: number; touched: boolean }): boolean {
  if (!o.touched || o.content <= 0 || o.askedAt === o.content) return false;
  return o.y <= o.ahead;
}

/**
 * WHERE THE READER STAYS when what they asked for lands above them: the same words under their eyes, so the offset grows by exactly
 * what was added. Null when nothing was added above (the page did not grow, or shrank).
 */
export function keptPlace(o: { y: number; before: number; after: number }): number | null {
  const added = o.after - o.before;
  return added > 0 ? o.y + added : null;
}
