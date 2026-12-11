// node --test --experimental-strip-types src/sdui/components/turnFaceCore.test.ts
//
// Turn-a-face: the head turns under a finger with no lag, any way and any number of times; let go and it swings home like a
// damped pendulum (one soft overshoot at most, still in about a second and a half), a hard flick settles on the nearest full
// turn and never unwinds, a long frame cannot throw it, and a head that was never turned never moves.

import test from "node:test";
import assert from "node:assert";
import {
  atRest, C_GAIN, drag, facing, grab, MAX_SPIN, newTurnState, pose, release, S_EV, S_HELD, S_RX, S_RY, S_WX, S_WY, step,
  takeSpin, TURN_DEFAULTS, turnConfig, wrap,
} from "./turnFaceCore.ts";

const C = () => turnConfig({});
const near = (a: number, b: number, e = 1e-9) => assert.ok(Math.abs(a - b) <= e, `${a} is not ${b}`);

/** Run frames of 1/60 s until it rests (or `max` seconds); returns the seconds it took, or -1. */
function settle(s: number[], c: number[], max = 6, each?: () => void): number {
  for (let t = 0; t < max; t += 1 / 60) {
    const moving = step(s, c, 1 / 60);
    each?.();
    if (!moving) return t + 1 / 60;
  }
  return -1;
}

test("the config holds nonsense to safe ranges and defaults", () => {
  assert.deepStrictEqual(turnConfig({}).slice(0, 3), [TURN_DEFAULTS.stiffness, TURN_DEFAULTS.damping, TURN_DEFAULTS.gain]);
  const bad = turnConfig({ stiffness: NaN, damping: "x", gain: 99 });
  assert.equal(bad[0], 28);
  assert.equal(bad[1], 7.5);
  assert.equal(bad[2], 0.1);
  assert.equal(turnConfig({ stiffness: -5 })[0], 1);
});

test("zero input stays exactly at rest", () => {
  const s = newTurnState();
  assert.equal(step(s, C(), 1 / 60), false);
  assert.deepStrictEqual(s, newTurnState());
  assert.ok(atRest(s));
  const p = [9, 9];
  pose(s, p);
  assert.deepStrictEqual(p, [0, 0]);
  assert.equal(facing(s), 1);
});

test("held: the rotation follows the finger with no lag, the right way round", () => {
  const s = newTurnState(), c = C();
  grab(s);
  drag(s, c, 10, 0, 0, 0);
  near(s[S_RY]!, 10 * 0.022);          // right turns it to the right
  drag(s, c, 0, -10, 0, 0);
  near(s[S_RX]!, 10 * 0.022);          // up tips it up
  drag(s, c, -10, 10, 0, 0);
  near(s[S_RY]!, 0);
  near(s[S_RX]!, 0);
  // unbounded: five full turns is allowed
  drag(s, c, (5 * 2 * Math.PI) / 0.022, 0, 0, 0);
  assert.ok(s[S_RY]! > 5 * 2 * Math.PI - 1e-6);
  assert.equal(step(s, c, 1 / 60), true);   // a held head does not swing
  near(s[S_RY]!, 5 * 2 * Math.PI, 0.2);
});

test("a held head's velocity is smoothed and capped", () => {
  const s = newTurnState(), c = C();
  grab(s);
  for (let i = 0; i < 30; i++) drag(s, c, 1, 0, 1e6, 0);
  release(s, c, NaN, NaN);
  assert.ok(s[S_WY]! <= MAX_SPIN && s[S_WY]! > 0);
  const t = newTurnState();
  grab(t);
  release(t, c, 1e9, -1e9);
  assert.equal(t[S_WY], MAX_SPIN);
  assert.equal(t[S_WX], MAX_SPIN);
});

test("a small release returns to rest: at most one overshoot, within 1.5 s", () => {
  const s = newTurnState(), c = C();
  grab(s);
  drag(s, c, 0.2 / 0.022, 0, 0, 0);    // 0.2 rad of yaw
  release(s, c, 0, 0);
  let flips = 0, last = Math.sign(s[S_RY]!);
  const secs = settle(s, c, 6, () => {
    const sg = Math.abs(s[S_RY]!) > 0.0015 ? Math.sign(s[S_RY]!) : 0;
    if (sg !== 0 && sg !== last) { flips++; last = sg; }
  });
  assert.ok(secs > 0 && secs <= 1.5, `settled in ${secs}`);
  assert.ok(flips <= 1, `${flips} overshoots`);
  assert.equal(s[S_RY], 0);
  assert.equal(s[S_WY], 0);
  assert.equal(takeSpin(s), false);   // a small swing is not a spin
});

test("a big flick passes over the top, settles on a full turn (drawn at rest), never NaN, ticks once", () => {
  for (const [vx, vy] of [[3000, 0], [-3000, 500], [900, -2500], [1e5, 1e5]]) {
    const s = newTurnState(), c = C();
    grab(s);
    drag(s, c, 5, 5, vx, vy);
    release(s, c, vx, vy);
    let ticks = 0, spun = false;
    const secs = settle(s, c, 30, () => {
      for (const i of [S_RX, S_RY, S_WX, S_WY]) assert.ok(Number.isFinite(s[i]!));
      if (Math.abs(s[S_RY]!) > 1.5 || Math.abs(s[S_RX]!) > 1.5) spun = true;
      if (takeSpin(s)) ticks++;
    });
    assert.ok(secs > 0, `${vx},${vy} did not settle`);
    assert.ok(spun);
    assert.equal(ticks, 1, `${vx},${vy}`);
    const p = [1, 1];
    pose(s, p);
    assert.deepStrictEqual(p, [0, 0]);
    assert.ok(atRest(s));
  }
});

test("a head wound several turns round settles on the nearest turn without unwinding", () => {
  const s = newTurnState(), c = C();
  grab(s);
  drag(s, c, (3.4 * 2 * Math.PI) / 0.022, 0, 0, 0);   // 3.4 turns: nearest is 3
  release(s, c, 0, 0);
  let travelled = 0, prev = s[S_RY]!;
  settle(s, c, 10, () => { travelled += Math.abs(wrap(s[S_RY]!) - wrap(prev)); prev = s[S_RY]!; });
  assert.equal(s[S_RY], 0);
  assert.ok(travelled < 2 * Math.PI, "it unwound several turns");
});

test("long frames are stable", () => {
  const s = newTurnState(), c = C();
  grab(s);
  drag(s, c, 100, -80, 2000, 1500);
  release(s, c, 2000, 1500);
  let n = 0;
  while (step(s, c, 10) && n++ < 2000) for (const i of [S_RX, S_RY, S_WX, S_WY]) assert.ok(Number.isFinite(s[i]!) && Math.abs(s[i]!) < 1000);
  assert.ok(n < 2000);
  // bad frame times do nothing
  const t = newTurnState();
  grab(t);
  drag(t, c, 20, 0, 0, 0);
  release(t, c, 0, 0);
  const before = t[S_RY]!;
  step(t, c, NaN);
  step(t, c, -1);
  assert.equal(t[S_RY], before);
});

test("grabbing mid-flight stops it where it is", () => {
  const s = newTurnState(), c = C();
  grab(s);
  drag(s, c, 40, 20, 900, 400);
  release(s, c, 900, 400);
  for (let i = 0; i < 9; i++) step(s, c, 1 / 60);
  const rx = s[S_RX]!, ry = s[S_RY]!;
  assert.ok(Math.abs(rx) > 0.01 || Math.abs(ry) > 0.01);
  grab(s);
  assert.equal(s[S_HELD], 1);
  assert.equal(s[S_RX], rx);
  assert.equal(s[S_RY], ry);
  assert.equal(s[S_WX], 0);
  assert.equal(s[S_WY], 0);
  assert.equal(s[S_EV], 0);
  step(s, c, 1 / 60);
  assert.equal(s[S_RY], ry);
});

test("facing: the front shows near rest, the back when turned half round, either way", () => {
  const s = newTurnState();
  assert.ok(facing(s) > 0);
  s[S_RY] = Math.PI; assert.ok(facing(s) < 0);
  s[S_RY] = -2.5; assert.ok(facing(s) < 0);
  s[S_RY] = 0; s[S_RX] = Math.PI; assert.ok(facing(s) < 0);
  s[S_RY] = Math.PI; s[S_RX] = Math.PI; assert.ok(facing(s) > 0);   // over the top and round: the front again
});

test("gain is the config's", () => {
  const c = turnConfig({ gain: 0.05 });
  const s = newTurnState();
  grab(s);
  drag(s, c, 10, 0, 0, 0);
  near(s[S_RY]!, 0.5);
  assert.equal(c[C_GAIN], 0.05);
});

// ---- the wiring (read as text: the component needs the native runtime)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CORE_COMPONENTS } from "../registry.ts";
const here = path.dirname(fileURLToPath(import.meta.url));
const read = (rel: string) => fs.readFileSync(path.join(here, rel), "utf8");

test("TurnFace is declared once, gated with BotFaces, registered, and its back is bundled", () => {
  assert.equal((CORE_COMPONENTS as readonly string[]).filter((c) => c === "TurnFace").length, 1);
  assert.match(read("../client/capabilities.ts"), /\(n !== "TurnFace" \|\| face\)/);
  assert.match(read("./index.ts"), /Image: ImageC, TurnFace,/);
  assert.match(read("../../media/resolveMedia.ts"), /LaunchHead: require\("\.\.\/\.\.\/assets\/launch\/head\.png"\)/);
  assert.ok(fs.existsSync(path.join(here, "../../../assets/launch/head.png")));
  assert.match(read("./TurnFace.tsx"), /useFaceHeld\(isFaceSource\(props\.source\)\)/);
});
