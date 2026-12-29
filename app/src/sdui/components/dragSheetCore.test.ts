// node --test --experimental-strip-types src/sdui/components/dragSheetCore.test.ts
//
// The sheet the finger moves: how tall it rests, whose a finger's move is (the sheet's or the list's), where it lands when let go.
import test from "node:test";
import assert from "node:assert";
import { dimAt, landsAt, movedTo, restHeights, sheetTakes } from "./dragSheetCore.ts";

test("it rests at the shares of the screen it was asked for, never taller than what is in it", () => {
  assert.deepEqual(restHeights([0.55, 0.92], 800, 5000), [440, 736]);
  assert.deepEqual(restHeights([0.55, 0.92], 800, 600), [440, 600], "a middling list opens to its end and no further");
  assert.deepEqual(restHeights([0.55, 0.92], 800, 220.4), [221], "three likes are a short sheet, with one rest");
  assert.deepEqual(restHeights([0.55, 0.92], 800, 450), [450], "rests a few points apart are one, the taller");
  assert.deepEqual(restHeights(undefined, 800, NaN), [720]);
  assert.deepEqual(restHeights([0.5], 0, 300), []);
});

test("not fully open, every move is the sheet's; fully open, the list's, but for a pull down from the list's top", () => {
  assert.equal(sheetTakes(296, -8, 0, false), true, "up from half way opens it further, the list held");
  assert.equal(sheetTakes(296, 8, 0, false), true);
  assert.equal(sheetTakes(0, -8, 0, false), false, "open: up scrolls the list");
  assert.equal(sheetTakes(0, 8, 120, false), false, "open and scrolled: down scrolls it back");
  assert.equal(sheetTakes(0, 8, 0, false), true, "open, the list at its top: down moves the sheet");
  assert.equal(sheetTakes(0, 8, 120, true), true, "from the head it is always the sheet's, however far the list is");
});

test("one finger, never lifted: up to fully open, on into the list, back down through it, and the sheet comes down with it", () => {
  const top = 736;
  let y = 296, scroll = 0;
  const go = (dy: number) => { if (sheetTakes(y, dy, scroll, false)) y = movedTo(y, dy, top); else scroll = Math.max(0, scroll - dy); };
  for (let i = 0; i < 30; i++) go(-10);
  assert.equal(y, 0);
  assert.equal(scroll, 0, "the list held until the sheet was all the way up");
  for (let i = 0; i < 12; i++) go(-10);
  assert.deepEqual([y, scroll], [0, 120]);
  for (let i = 0; i < 12; i++) go(10);
  assert.deepEqual([y, scroll], [0, 0]);
  for (let i = 0; i < 9; i++) go(10);
  assert.deepEqual([y, scroll], [90, 0]);
});

test("it is never dragged past fully open, nor past gone", () => {
  assert.equal(movedTo(5, -50, 736), 0);
  assert.equal(movedTo(700, 90, 736), 736);
});

test("let go, it lands on the nearest rest to where it was heading; low, or flicked down from its lowest, it goes away", () => {
  const rests = [440, 736], top = 736, low = top - 440;
  assert.equal(landsAt(rests, low, 0), low, "a tap moves nothing");
  assert.equal(landsAt(rests, low - 60, 0), low, "a small pull up, let go still, springs back");
  assert.equal(landsAt(rests, low - 60, -900), 0, "the same pull, thrown up, opens it");
  assert.equal(landsAt(rests, low + 60, 0), low, "a small pull down springs back");
  assert.equal(landsAt(rests, low + 60, 900), top, "thrown down, it is put away");
  assert.equal(landsAt(rests, low + 200, 0), top, "pulled well down and let go, too");
  assert.equal(landsAt(rests, 90, 1300), low, "thrown down from fully open it stops at its lower rest first");
  assert.equal(landsAt(rests, 30, 4000), top, "thrown hard, it is gone");
  assert.equal(landsAt([221], 0, 0), 0);
  assert.equal(landsAt([221], 100, 0), 221);
  assert.equal(landsAt([], 50, 0), 0);
  assert.equal(landsAt(rests, low, NaN), low);
});

test("the page behind is dimmed in full at its lowest rest, and lightens as it is pulled away", () => {
  const rests = [440, 736];
  assert.equal(dimAt(rests, 0), 1);
  assert.equal(dimAt(rests, 296), 1);
  assert.equal(dimAt(rests, 296 + 220), 0.5);
  assert.equal(dimAt(rests, 736), 0);
  assert.equal(dimAt([], 0), 0);
});
