// node --test --experimental-strip-types src/sdui/components/endCore.test.ts
//
// The Wall flows on (Screen.tsx `on.onEndReached`): near the end the page asks for more, once for each height it reaches.
import test from "node:test";
import assert from "node:assert";
import { asksForMore } from "./endCore.ts";

const base = { view: 800, content: 5000, askedAt: 0, ahead: 900 };

test("far from the end it does not ask; within a screenful or so of it, it does", () => {
  assert.equal(asksForMore({ ...base, y: 1000 }), false);
  assert.equal(asksForMore({ ...base, y: 3300 }), true);
});

test("it asks once for a height: the same height again is not asked, a taller page is", () => {
  assert.equal(asksForMore({ ...base, y: 4200, askedAt: 5000 }), false);
  assert.equal(asksForMore({ ...base, y: 7400, content: 8200, askedAt: 5000 }), true);
});

test("a page not yet measured never asks", () => {
  assert.equal(asksForMore({ ...base, y: 0, content: 0 }), false);
  assert.equal(asksForMore({ ...base, y: 0, view: 0 }), false);
});
