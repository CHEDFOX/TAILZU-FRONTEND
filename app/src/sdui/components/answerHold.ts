/**
 * AN ANSWER ON ITS WAY DOES NOT DRAG THE PAGE — the decision, apart from the scroll view (Screen.tsx `holdEndWhile`).
 *
 * A page that opens at its end (startAtEnd) follows whatever grows near it. Talk writes its answer in above the box as it comes,
 * so every line made the scroll view a line shorter and the page followed each one, then followed the kept turn to ITS end once
 * the answer was whole: whoever was reading it from the top had it pulled out from under them and landed at the bottom.
 *
 * With a hold, while the screen's busy path is set (an answer is out) nothing moves the page. When it lets go and the page grows
 * past where it ended, the page shows the new turn from its START — what was sent at the top, the answer under it — and keeps it
 * there for a moment while the turn settles (pictures, measured text). An answer short enough to fit just sits at the end. If the
 * person took hold of the page while the answer came and is not down at the end, their place is kept.
 *
 * Pure: the clock and the sizes come in, and nothing here touches a view, so it is tested on its own (answerHold.test.ts).
 */

export interface AnswerHold {
  /** An answer is out: nothing moves the page. */
  on: boolean;
  /** How tall the page was when it went out: where the new turn starts. */
  from: number;
  /** After it let go: landing on the new turn is due until this time (0: nothing due). */
  until: number;
  /** They took hold of the page while it was on its way. */
  touched: boolean;
  /** Once landed: it keeps landing until this time, while the turn settles (0: not landed yet). */
  settle: number;
}

export const newHold = (): AnswerHold => ({ on: false, from: 0, until: 0, touched: false, settle: 0 });

/** The busy path changed. `content`: the page's height now. */
export function holdBusy(a: AnswerHold, busy: boolean, content: number, now: number, landMs = 8000): void {
  if (busy) {
    a.on = true; a.from = content; a.until = 0; a.touched = false; a.settle = 0;
  } else if (a.on) {
    a.on = false; a.until = now + landMs; a.settle = 0;
  }
}

/** A finger on the page: only noted while an answer is out or landing. */
export function holdTouched(a: AnswerHold): void {
  if (a.on || a.until) a.touched = true;
}

export interface HoldSizes {
  content: number;
  view: number;
  scrolled: number;
  now: number;
  /** How near the end still counts as at it (Screen's endSlop). */
  slop?: number;
  /** How much of what came before stays in view above the new turn. */
  above?: number;
  /** How long it keeps landing once it has. */
  settleMs?: number;
}

/**
 * What the page does with a change of size: "free" (the usual rules: follow the end if near it), "hold" (stay exactly where it is),
 * or "land" at `y` (the new turn from its start).
 */
export type HoldStep = { kind: "free" } | { kind: "hold" } | { kind: "land"; y: number };

export function holdStep(a: AnswerHold, s: HoldSizes): HoldStep {
  if (a.on) return { kind: "hold" };
  if (!a.until) return { kind: "free" };
  if (s.now > a.until || (a.settle && s.now > a.settle)) { a.until = 0; return { kind: "free" }; }
  // Nothing new in the page yet (the kept turn is still on its way, or the send failed): stay still meanwhile.
  if (s.content <= a.from + 1) return { kind: "hold" };
  // They took hold of it while it came, and are not down at the end: their place is kept.
  if (a.touched && s.scrolled + s.view < a.from - (s.slop ?? 80)) { a.until = 0; return { kind: "hold" }; }
  const y = Math.max(0, Math.min(a.from - (s.above ?? 56), s.content - s.view));
  if (!a.settle) a.settle = s.now + (s.settleMs ?? 900);
  return { kind: "land", y };
}
