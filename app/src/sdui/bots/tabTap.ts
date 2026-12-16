/**
 * THE TAB YOU ARE ON, TAPPED AGAIN (TabBar.tsx): the screen on show plays its pull by itself (PullBot.tsx) — the dust at
 * its edge — and refreshes, as a pull would. A chat (its new things at the end: Xobe) plays it from the bottom and stays
 * where it is; any other screen goes to its top and plays it there.
 *
 * One listener at a time in practice (only the screen on show has a pull, ScreenHost's PullBotContext); `tabTapped` says
 * whether one took it, so the tab bar can refresh quietly by itself when nothing did (a screen with no pull).
 */
type Listener = () => boolean;
const listeners = new Set<Listener>();

/** Hear the tab you are on tapped again; returns the way to stop. The listener returns whether it played. */
export function onTabTap(fn: Listener): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

/** The tab you are on was tapped again: true when a screen played its pull (and so refreshes itself). */
export function tabTapped(): boolean {
  let played = false;
  for (const fn of [...listeners]) {
    try { played = fn() || played; } catch { /* the screen's own problem */ }
  }
  return played;
}
