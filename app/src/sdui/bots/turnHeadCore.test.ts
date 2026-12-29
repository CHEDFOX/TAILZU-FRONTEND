// node --test --experimental-strip-types src/sdui/bots/turnHeadCore.test.ts
//
// TurnHead (the face that turns, as one component): the same angle at the same drag as the server's own drawing of the turn.
import test from "node:test";
import assert from "node:assert";
import { atRest, pitchRow, rubberBand, sheetAt, sheetRows, specOf, yawIndex } from "./turnHeadCore.ts";

const s = specOf({ yaws: 36, yawStep: 10, pitches: 7, pitchStep: 15, cols: 18, perHalf: 143, pitchPerQuarter: 143, reach: 150, rubber: 30, k: 28, damp: 0.71 });

test("facing you at rest; a half turn of drag is 180 degrees; past round it comes back", () => {
  assert.equal(yawIndex(0, s), 0);
  assert.equal(yawIndex(143, s), 18);
  assert.equal(yawIndex(-143 / 18, s), 35);
  assert.equal(yawIndex(286, s), 0);
});

test("level in the middle row, tipped to the ends and no further", () => {
  assert.equal(pitchRow(0, s), 3);
  assert.equal(pitchRow(-1000, s), 0);
  assert.equal(pitchRow(1000, s), 6);
});

test("the sheet slides so the angle is in the window: the second half's angles are the rows below", () => {
  assert.deepEqual(sheetAt(0, 0, 40, 40, s), { left: -0, top: -120 });
  assert.deepEqual(sheetAt(143, 0, 40, 40, s), { left: -0, top: -(7 + 3) * 40 });
  assert.equal(sheetRows(s), 14);
});

test("at rest under half an angle; a rubber band past the reach", () => {
  assert.equal(atRest(3, 3, s), true);
  assert.equal(atRest(10, 0, s), false);
  assert.equal(rubberBand(100, s), 100);
  assert.ok(rubberBand(400, s) < 180 && rubberBand(400, s) > 150);
  assert.equal(rubberBand(-400, s), -rubberBand(400, s));
});

test("an odd spec reads as the shipped head's numbers", () => {
  assert.deepEqual(specOf({ cols: "x", yaws: -1 }), specOf({}));
});
