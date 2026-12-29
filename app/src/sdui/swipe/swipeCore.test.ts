import { test } from "node:test";
import assert from "node:assert";
import { SWIPE, claims, swipeOf } from "./swipeCore.ts";

test("a swipe is a finger that went sideways far enough, or flicked", () => {
  assert.strictEqual(swipeOf(-60, 5), "left");
  assert.strictEqual(swipeOf(70, -10), "right");
  assert.strictEqual(swipeOf(SWIPE.min - 1, 0), null, "not far enough, and slow");
  assert.strictEqual(swipeOf(-25, 4, -900), "left", "a short quick flick");
  assert.strictEqual(swipeOf(-25, 4, 900), null, "a flick the other way from the finger is no swipe");
  assert.strictEqual(swipeOf(40, 120), null, "up or down is a scroll");
});

test("the swipe takes the finger only once it is plainly sideways", () => {
  assert.strictEqual(claims(20, 3), true);
  assert.strictEqual(claims(8, 0), false);
  assert.strictEqual(claims(20, 18), false);
});
