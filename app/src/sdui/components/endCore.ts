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
