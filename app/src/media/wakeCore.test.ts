// node --test
//
// "Hey Xo", the pure part (wakeCore.ts): a burst of speech is found by its loudness over the room's own noise, and nothing else.
import test from "node:test";
import assert from "node:assert";
import { Bursts, MAX_MS } from "./wakeCore.ts";

function run(levels: Array<[number, number]>): string[] {
  const b = new Bursts();
  const out: string[] = [];
  let t = 0;
  for (const [db, ms] of levels) for (let k = 0; k < ms; k += 100) { t += 100; const e = b.feed(db, t); if (e !== "none") out.push(e); }
  return out;
}

test("a phrase over a quiet room is one burst: started, then ended once it is quiet again", () => {
  assert.deepEqual(run([[-55, 3000], [-25, 1200], [-55, 1500]]), ["started", "ended"]);
});

test("a steady noise is learned as the room, not taken for speech", () => {
  assert.deepEqual(run([[-40, 8000], [-38, 3000]]), []);
});

test("a knock is dropped; someone talking on and on is cut at the most a call takes", () => {
  assert.deepEqual(run([[-55, 3000], [-20, 200], [-55, 1500]]), ["started", "drop"]);
  const long = run([[-55, 3000], [-25, MAX_MS + 3000]]);
  assert.equal(long[0], "started");
  assert.equal(long[1], "ended");
});
