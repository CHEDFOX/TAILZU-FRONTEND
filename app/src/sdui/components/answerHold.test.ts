// node --test --experimental-strip-types src/sdui/components/answerHold.test.ts
//
// An answer on its way does not drag the page (Screen.tsx holdEndWhile): it stays put while the answer is written in, then shows
// the new turn from its start, and a finger on the page keeps its place.
import test from "node:test";
import assert from "node:assert";
import { holdBusy, holdStep, holdTouched, newHold } from "./answerHold.ts";

const VIEW = 600;

test("no hold asked for, or none out: the usual rules", () => {
  const a = newHold();
  assert.deepStrictEqual(holdStep(a, { content: 2000, view: VIEW, scrolled: 1400, now: 0 }), { kind: "free" });
});

test("while the answer is out, nothing that grows or shrinks moves the page", () => {
  const a = newHold();
  holdBusy(a, true, 2000, 0);
  // The answer written in above the box makes the scroll view shorter, line by line: held every time.
  for (const view of [560, 520, 480, 400]) assert.deepStrictEqual(holdStep(a, { content: 2000, view, scrolled: 1400, now: 100 }), { kind: "hold" });
});

test("once it is whole, the page shows the new turn from its START, not its end", () => {
  const a = newHold();
  holdBusy(a, true, 2000, 0);
  holdBusy(a, false, 2000, 5000);
  // The kept turn not in the page yet: still held (no jump to the old end in between).
  assert.deepStrictEqual(holdStep(a, { content: 2000, view: VIEW, scrolled: 1400, now: 5100 }), { kind: "hold" });
  // A long answer arrives: land where the page used to end, with a little of what came before above it.
  assert.deepStrictEqual(holdStep(a, { content: 3600, view: VIEW, scrolled: 1400, now: 5200 }), { kind: "land", y: 2000 - 56 });
  // And keeps landing there while the turn settles (a picture in it lands)...
  assert.deepStrictEqual(holdStep(a, { content: 3800, view: VIEW, scrolled: 1944, now: 5600 }), { kind: "land", y: 1944 });
  // ...then lets go: the page is theirs again.
  assert.deepStrictEqual(holdStep(a, { content: 3900, view: VIEW, scrolled: 1944, now: 6300 }), { kind: "free" });
});

test("an answer short enough to fit just sits at the end", () => {
  const a = newHold();
  holdBusy(a, true, 2000, 0);
  holdBusy(a, false, 2000, 1000);
  assert.deepStrictEqual(holdStep(a, { content: 2200, view: VIEW, scrolled: 1400, now: 1100 }), { kind: "land", y: 2200 - VIEW });
});

test("a finger on the page while it came keeps their place, unless they were back down at the end", () => {
  const a = newHold();
  holdBusy(a, true, 2000, 0);
  holdTouched(a);
  holdBusy(a, false, 2000, 1000);
  // Scrolled up to read something: left there.
  assert.deepStrictEqual(holdStep(a, { content: 3600, view: VIEW, scrolled: 600, now: 1100 }), { kind: "hold" });
  assert.deepStrictEqual(holdStep(a, { content: 3600, view: VIEW, scrolled: 600, now: 1200 }), { kind: "free" });

  const b = newHold();
  holdBusy(b, true, 2000, 0);
  holdTouched(b);
  holdBusy(b, false, 2000, 1000);
  // Touched, but at the end again when it landed: it shows the new turn.
  assert.deepStrictEqual(holdStep(b, { content: 3600, view: VIEW, scrolled: 1400, now: 1100 }), { kind: "land", y: 1944 });
});

test("a send that failed adds nothing: held until the window passes, then free", () => {
  const a = newHold();
  holdBusy(a, true, 2000, 0);
  holdBusy(a, false, 2000, 1000, 8000);
  assert.deepStrictEqual(holdStep(a, { content: 2000, view: VIEW, scrolled: 1400, now: 2000 }), { kind: "hold" });
  assert.deepStrictEqual(holdStep(a, { content: 2000, view: VIEW, scrolled: 1400, now: 9500 }), { kind: "free" });
});

test("a touch with nothing out is not remembered against the next answer", () => {
  const a = newHold();
  holdTouched(a);
  assert.strictEqual(a.touched, false);
  holdBusy(a, true, 2000, 0);
  assert.strictEqual(a.touched, false);
});
