// node --test
//
// The bots' looks and moments (core.ts compileLooks, the interpreter; looksStore.ts; the starter pack): today's kinds,
// drawn from avatar data, are exactly what they were (frames and drawing, against hashes taken from the core before
// looks were data); the starter pack is the server's catalog and compiles clean; every moment plays on every look,
// on a tile's stage and a page's, once and as a loop, finite and inside, its end when delivered; the others answer;
// Home's surprises are rare and only for idle bots; what a build cannot play falls back; the store follows the server.
import test from "node:test";
import assert from "node:assert";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import {
  BLIP, BotTile, BotTilesWorld, LOOKS_FORMAT, MOMENT_FUNCS, checkExpression, compileAvatar, compileLooks, gridWorld, rng,
  type BotKind, type Looks, type TileCtx,
} from "./core.ts";
import { LooksStore, readFlag } from "./looksStore.ts";
import { STARTER } from "./starter.ts";
// @ts-expect-error a plain .mjs script, no types
import { DESKTOP_OUT, LOOKS_SOURCE, PHONE_OUT, hashesOf, sha } from "./genStarter.mjs";

const KINDS: BotKind[] = ["code", "keybot", "plan", "travel", "notes", "make", "custom"];
const L: Looks = compileLooks(STARTER);
const MOMENTS = [...L.moments.values()].filter((m) => !m.react).map((m) => m.id);
const AVATARS = [...L.avatars.keys()];

/** A context that records every call and every property it is given, rounded (the drawing, as a string). */
function recorder() {
  const out: string[] = [];
  const r = (v: unknown) => (typeof v === "number" ? (Math.round(v * 1e6) / 1e6).toString() : String(v));
  const ctx: Record<string, unknown> = {};
  for (const prop of ["globalAlpha", "fillStyle", "strokeStyle", "lineWidth", "lineCap", "lineJoin"]) {
    let val: unknown = 0;
    Object.defineProperty(ctx, prop, { get: () => val, set: (v) => { val = v; out.push(prop + "=" + r(v)); } });
  }
  for (const m of ["save", "restore", "translate", "beginPath", "closePath", "moveTo", "lineTo", "quadraticCurveTo", "arc", "fill", "stroke"]) {
    ctx[m] = (...a: unknown[]) => { out.push(m + "(" + a.map(r).join(",") + ")"); };
  }
  return { ctx: ctx as unknown as TileCtx, out };
}

/** A context that draws nothing and counts its calls. */
/** The phone's own context: Skia has every format-2 member, so a dot group is one call, as on a device. */
function counter(): TileCtx & { calls: number; drawnDots: number } {
  const c = { calls: 0, drawnDots: 0, globalAlpha: 1, fillStyle: "#000" as unknown, strokeStyle: "#000" as unknown, lineWidth: 1, lineCap: "butt" as const, lineJoin: "miter" as const } as TileCtx & { calls: number; drawnDots: number };
  for (const m of ["save", "restore", "translate", "beginPath", "closePath", "moveTo", "lineTo", "quadraticCurveTo", "bezierCurveTo", "arc", "fill", "stroke", "clip", "rotate", "scale"]) {
    (c as unknown as Record<string, () => void>)[m] = () => { c.calls++; };
  }
  c.dots = (_xy: Float32Array, n: number) => { c.calls++; c.drawnDots += n; };
  return c;
}

const h16 = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 16);
const nums = (a: ArrayLike<number>, n: number) => { let s = ""; for (let i = 0; i < n; i++) s += (Math.round(a[i]! * 1e6) / 1e6) + ","; return s; };

/**
 * Every kind in every mood on a tile, every kind in every act on a page, every kind's still pose, and a carry: frames
 * and drawing, hashed. `avatar(kind)` dresses each bot (null: none given, Blip as the core has him).
 */
function scenes(avatar: (kind: BotKind) => ReturnType<typeof compileAvatar> | null): Record<string, string> {
  const res: Record<string, string> = {};
  const run = (name: string, t: BotTile, frames: number, jitter: boolean, after?: (t: BotTile) => void) => {
    const r = rng(9);
    const rec = recorder();
    for (let f = 0; f < frames; f++) {
      t.step(jitter ? 1 / 60 + (r() - 0.5) / 200 : 1 / 60);
      if (f >= frames - 3 || f % 97 === 0) t.draw(rec.ctx);
    }
    if (after) after(t);
    t.draw(rec.ctx);
    // A bot with no cloth under him (a page's) has none drawn and none moved (core.ts skips its step): its threads are not his.
    res[name] = h16(nums(t.x, t.n) + "|" + nums(t.y, t.n) + "|" + (t.cloth > 0 ? nums(t.fabric.ux, t.fabric.n) : "") + "|" + rec.out.join(";"));
  };
  for (const kind of KINDS) for (const mood of ["idle", "working", "needs"] as const) {
    const t = new BotTile({ kind, color: "#4F7A3A", mood, seed: 5, avatar: avatar(kind) });
    t.resize(169, 132, 72);
    run(`tile/${kind}/${mood}`, t, 900, true);
  }
  for (const kind of KINDS) for (const act of ["play", "wave", "survey", "read", "settle", "think", "carry"] as const) {
    const t = new BotTile({ kind, color: "#A9573A", mood: "idle", seed: 3, size: 30, avatar: avatar(kind) });
    t.cloth = 0;
    t.resize(150, 56, 54);
    t.setAct(act);
    run(`buddy/${kind}/${act}`, t, 700, false);
  }
  for (const kind of KINDS) {
    const t = new BotTile({ kind, color: "#3E6E8E", mood: "needs", seed: 8, avatar: avatar(kind) });
    t.resize(169, 132, 72);
    for (let f = 0; f < 200; f++) t.step(1 / 60);
    t.settle(true);
    run(`settle/${kind}`, t, 10, false);
  }
  {
    const t = new BotTile({ kind: "code", color: "#4F7A3A", mood: "idle", seed: 9, size: 44, avatar: avatar("code") });
    t.cloth = 0;
    t.resize(358, 68, 66);
    t.setAct("carry");
    run("carry/lane", t, 60 * 30, false, (b) => { b.deliver(); for (let f = 0; f < 240; f++) b.step(1 / 60); });
  }
  return res;
}

/** Taken from core.ts as it was before looks were data (the same scenes, run on that file); taken again when the feelers became
 * tapered curves with egg tips and springier, with no halo at rest (1 Dec 2026), so this still holds every way of dressing a bot to one drawing. */
const BEFORE: Record<string, string> = {
  "tile/code/idle": "64cc403d97166ebe",
  "tile/code/working": "8866487020b92048",
  "tile/code/needs": "c11bfb7bb7a597bd",
  "tile/keybot/idle": "0f482514aa674a1f",
  "tile/keybot/working": "d007d35ced7c86ce",
  "tile/keybot/needs": "cf47c0ca72d8f7e6",
  "tile/plan/idle": "a2c61185485ef265",
  "tile/plan/working": "0bf1e3f155ac3e40",
  "tile/plan/needs": "4ddae36a1f0dee51",
  "tile/travel/idle": "4525eacd2bcaf516",
  "tile/travel/working": "4780281c01c92c23",
  "tile/travel/needs": "27059366f4891bd8",
  "tile/notes/idle": "fdb6f9d574f9d57e",
  "tile/notes/working": "54b8de54ccc2c6d6",
  "tile/notes/needs": "2687e344a1e0de70",
  "tile/make/idle": "83e65beadb0df139",
  "tile/make/working": "8042464cc164e03f",
  "tile/make/needs": "8042464cc164e03f",
  "tile/custom/idle": "19ac30f1ddab05d8",
  "tile/custom/working": "6c6dccb89d1635fb",
  "tile/custom/needs": "1833a7cbcd64af88",
  "buddy/code/play": "7ec1eee7289f81c0",
  "buddy/code/wave": "bc06e01207e0d7d0",
  "buddy/code/survey": "c8477ebab9f93c90",
  "buddy/code/read": "384a570ab3fb27d2",
  "buddy/code/settle": "c5822d2d66253246",
  "buddy/code/think": "a06c0fe106acb130",
  "buddy/code/carry": "cb6502b69a591a0c",
  "buddy/keybot/play": "2bf576a8345a628b",
  "buddy/keybot/wave": "0945032f096b8ddf",
  "buddy/keybot/survey": "23c065e378af2efe",
  "buddy/keybot/read": "b3b98242762f5c67",
  "buddy/keybot/settle": "77ff91b1c23a6989",
  "buddy/keybot/think": "5607e44ed98325b3",
  "buddy/keybot/carry": "be9f4364d2b552a8",
  "buddy/plan/play": "2733c1ba1d6c36e8",
  "buddy/plan/wave": "27940fafd7e8e8a4",
  "buddy/plan/survey": "5dddea8c2e4adaf8",
  "buddy/plan/read": "d75c7152be1eec42",
  "buddy/plan/settle": "c1eb3d6dc5222186",
  "buddy/plan/think": "cbeac761024b5a12",
  "buddy/plan/carry": "cb6502b69a591a0c",
  "buddy/travel/play": "92a99bfee017e251",
  "buddy/travel/wave": "1cc39b771145345a",
  "buddy/travel/survey": "540631c6ce9382db",
  "buddy/travel/read": "0c7b489592240a84",
  "buddy/travel/settle": "7882f8d0ed4e8a64",
  "buddy/travel/think": "4f0624e54310b973",
  "buddy/travel/carry": "be9f4364d2b552a8",
  "buddy/notes/play": "2b069a80b7cddb17",
  "buddy/notes/wave": "83b63f5f5fadfcae",
  "buddy/notes/survey": "9da2332e556f7f68",
  "buddy/notes/read": "6992275d766f9ab6",
  "buddy/notes/settle": "ea683bd3122570fe",
  "buddy/notes/think": "d2b754a87837fcdb",
  "buddy/notes/carry": "93ff558313412870",
  "buddy/make/play": "f1cfd9d8e47aa821",
  "buddy/make/wave": "caf498e221ac7dfd",
  "buddy/make/survey": "caf498e221ac7dfd",
  "buddy/make/read": "caf498e221ac7dfd",
  "buddy/make/settle": "caf498e221ac7dfd",
  "buddy/make/think": "caf498e221ac7dfd",
  "buddy/make/carry": "caf498e221ac7dfd",
  "buddy/custom/play": "877dbf820d5af316",
  "buddy/custom/wave": "9abe6ef2d7a1e13c",
  "buddy/custom/survey": "4682f0f4397719e2",
  "buddy/custom/read": "cdc6bfc69cb79616",
  "buddy/custom/settle": "1ec8bbf97c9e4cfd",
  "buddy/custom/think": "01fc5933e56704c8",
  "buddy/custom/carry": "be9f4364d2b552a8",
  "settle/code": "c0315d7459bbcb47",
  "settle/keybot": "ebe17d03c89734b0",
  "settle/plan": "7f71c8308febd23e",
  "settle/travel": "ed5f8d3205fe1909",
  "settle/notes": "be3026347088f482",
  "settle/make": "5616955e10da7848",
  "settle/custom": "af8b68c45f3d96ab",
  "carry/lane": "ebecd58c71577cce"
};

test("today's kinds look and move exactly as before: drawn from the catalog's avatars, and with none given", () => {
  for (const [name, dress] of [["no avatar", () => null], ["the catalog's", (k: BotKind) => L.avatar(k)], ["Blip", () => BLIP]] as const) {
    const now = scenes(dress);
    const diff = Object.keys(BEFORE).filter((k) => now[k] !== BEFORE[k]);
    assert.deepStrictEqual(diff, [], `${name}: frames or drawing changed in ${diff.join(", ")}`);
  }
  for (const k of KINDS) assert.strictEqual(L.kinds[k], k, `${k} wears its own avatar`);
});

test("the starter pack is the server's catalog, unchanged, and compiles without an error", { skip: false }, () => {
  assert.deepStrictEqual(L.errors, []);
  assert.ok(L.v >= 1);
  const text = readFileSync(PHONE_OUT, "utf8");
  const h = hashesOf(text);
  assert.strictEqual(h.actualBody, h.body, "starter.ts was edited by hand: run `node src/botTiles/genStarter.mjs`");
  if (existsSync(LOOKS_SOURCE)) {
    const src = readFileSync(LOOKS_SOURCE, "utf8");
    assert.strictEqual(h.src, sha(src), "the server's shared/bots/looks.json changed: run `node src/botTiles/genStarter.mjs` (and commit TAILZU-DESKTOP/botLooks.js)");
    assert.deepStrictEqual(STARTER, JSON.parse(src));
    if (existsSync(DESKTOP_OUT)) assert.strictEqual(hashesOf(readFileSync(DESKTOP_OUT, "utf8")).src, sha(src), "TAILZU-DESKTOP/botLooks.js is behind: regenerate it");
  }
  // The first library, every one of them.
  for (const id of ["dance", "fart", "sneeze", "sleep", "juggle", "celebrate", "dizzy", "shrug", "facepalm", "highfive", "sweat", "hiccup"]) {
    assert.ok(L.moment(id), `${id} plays`);
  }
});

/** A bot on a stage: a tile's (with its fabric) or a page's. */
function staged(avatar: string, w: number, h: number, size?: number, seed = 4): BotTile {
  const t = new BotTile({ kind: "custom", color: "#6E4A6B", mood: "idle", seed, size, avatar: L.avatar("custom", avatar) });
  t.resize(w, h, h - (size ? 2 : 14));
  for (let f = 0; f < 30; f++) t.step(1 / 60);
  return t;
}

test("every moment on every look, on a tile and on a page's stage: finite, inside, in bounded drawing; once ends, a loop goes on, deliver ends it", () => {
  for (const [w, h, size] of [[169, 132, undefined], [104, 48, 30], [350, 128, 52]] as const) {
    for (const id of MOMENTS) for (const av of AVATARS) {
      const m = L.moment(id)!;
      for (const mode of ["once", "loop"] as const) {
        const t = staged(av, w, h, size);
        assert.ok(t.playMoment(m, mode), `${id} plays`);
        const frames = Math.ceil((m.dur + 0.5) * 60);
        let worst = 0;
        for (let f = 0; f < frames; f++) {
          t.step(1 / 60);
          if (f % 15 === 0) {
            assert.ok(t.finite(), `${id}/${av}/${mode} ${w}x${h}: not finite at ${f}`);
            assert.ok(t.inside(), `${id}/${av}/${mode} ${w}x${h}: left the stage at ${f}`);
            const c = counter();
            t.draw(c);
            worst = Math.max(worst, c.calls);
          }
        }
        assert.ok(worst < 900, `${id}/${av}: ${worst} calls in a frame`);
        // A format-2 recipe whose scene does not fit this surface stops and plays its fallback act instead (SPEC 3.5).
        const tooSmall = (t.looksReport().bad ?? []).some((b) => b.endsWith(":fit"));
        if (tooSmall) { assert.ok(t.momentDone(), `${id}/${w}x${h}: it did not fit, so the act took over`); continue; }
        if (mode === "once") assert.ok(t.momentDone() && t.momentId() === "", `${id} once: over, and back to his own play`);
        else {
          assert.strictEqual(t.momentId(), id, `${id} loop: still at it`);
          t.deliver();
          for (let f = 0; f < 60 * (m.endDur + 0.3); f++) t.step(1 / 60);
          assert.ok(t.momentDone(), `${id}: its end, then over`);
          assert.ok(t.finite() && t.inside());
        }
      }
    }
  }
});

test("a moment is the same everywhere: same seed, same frames", () => {
  for (const id of MOMENTS) {
    const a = staged("pip", 169, 132), b = staged("pip", 169, 132);
    a.playMoment(L.moment(id), "loop"); b.playMoment(L.moment(id), "loop");
    for (let f = 0; f < 240; f++) { a.step(1 / 60); b.step(1 / 60); }
    assert.deepStrictEqual(Array.from(a.x), Array.from(b.x), id);
    assert.deepStrictEqual(Array.from(a.qx), Array.from(b.qx), id);
  }
});

test("moments are physics: the body never jumps, and a recipe moves him through goals (a hop leaves the floor, a sit lowers him)", () => {
  for (const id of MOMENTS) {
    const t = staged("blip", 169, 132);
    t.playMoment(L.moment(id), "once");
    for (let f = 0; f < 240; f++) {
      const x0 = Array.from(t.x.slice(0, 13)), y0 = Array.from(t.y.slice(0, 13));
      t.step(1 / 60);
      for (let i = 0; i < 13; i++) assert.ok(Math.hypot(t.x[i]! - x0[i]!, t.y[i]! - y0[i]!) < t.S * 0.95, `${id}: part ${i} jumped`);
    }
  }
  const hop = staged("blip", 169, 132);
  hop.playMoment(L.moment("celebrate"), "once");
  let air = 0;
  for (let f = 0; f < 90; f++) { hop.step(1 / 60); if (!hop.grounded) air++; }
  assert.ok(air > 10, `celebrate leaves the floor (${air} frames)`);
  const nap = staged("blip", 169, 132);
  nap.playMoment(L.moment("sleep"), "loop");
  for (let f = 0; f < 60 * 4; f++) nap.step(1 / 60);
  assert.ok(nap.sit > 0.8, "asleep, sitting");
  assert.ok(nap.lid > 0.85, "eyes shut");
});

test("the props and particles a recipe asks for: notes when he dances, a party hat when he celebrates, 0s and 1s in the air, stars round a dizzy head", () => {
  const seen = (id: string, frames: number) => {
    const t = staged("blip", 169, 132);
    t.playMoment(L.moment(id), "loop");
    const parts = new Set<string>();
    for (let f = 0; f < frames; f++) {
      t.step(1 / 60);
      for (let q = 0; q < t.qlife.length; q++) if (t.qlife[q]! > 0 && t.qpart[q]) parts.add(t.qpart[q]!.id);
      for (let s = 0; s < t.wparts.length; s++) if (t.wparts[s]) parts.add("prop:" + t.wparts[s]!.id);
    }
    return parts;
  };
  assert.ok(seen("dance", 120).has("note"));
  assert.ok(seen("celebrate", 60).has("prop:partyhat"));
  const j = seen("juggle", 120);
  assert.ok(j.has("bit0") && j.has("bit1"));
  assert.ok(seen("dizzy", 130).has("star"));
  assert.ok(seen("sleep", 60 * 5).has("z"));
  assert.ok(seen("fart", 60).has("puff"));
});

test("juggling drops one now and then: it lands, and he looks at it", () => {
  const t = staged("blip", 169, 132, undefined, 11);
  t.playMoment(L.moment("juggle"), "loop");
  let dropped = false, looked = false;
  for (let f = 0; f < 60 * 30 && !looked; f++) {
    t.step(1 / 60);
    const q = t.qMiss;
    if (q >= 0 && t.qlife[q]! > 0 && t.qy[q]! > t.floor - t.S * 0.1) dropped = true;
    if (dropped && q >= 0 && t.lookY > t.y[0]! && Math.abs(t.lookX - t.qx[q]!) < 1e-6) looked = true;
  }
  assert.ok(dropped, "a 0 or a 1 on the floor");
  assert.ok(looked, "and his eyes on it");
});

/** Four of Home's tiles in one world. */
function home(seed = 1): BotTilesWorld {
  const bots = (["custom", "code", "keybot", "plan"] as BotKind[]).map((k, i) => new BotTile({ kind: k, color: "#4F7A3A", mood: "idle", seed: seed + i, avatar: L.avatar(k) }));
  const w = gridWorld(bots);
  bots.forEach((_b, i) => w.place(i, (i % 2) * 181, Math.floor(i / 2) * 144, 169, 132, 72));
  for (let f = 0; f < 60; f++) w.step(1 / 60);
  return w;
}

test("the others answer: they lean away from a fart, look at a sneeze, laugh at hiccups, and the nearest comes for a high five", () => {
  for (const [id, react] of [["fart", "react.leanaway"], ["sneeze", "react.look"], ["hiccup", "react.laugh"], ["celebrate", "react.cheer"], ["highfive", "highfive.join"]]) {
    const w = home();
    w.tiles[0]!.playMoment(L.moment(id!), "once");
    const answered = new Set<number>();
    let leaned = false;
    for (let f = 0; f < 60 * 3; f++) {
      w.step(1 / 60);
      w.tiles.forEach((t, i) => {
        if (i > 0 && t.momentId() === react) {
          answered.add(i);
          assert.strictEqual(t.partner, 0, "with him as their partner");
          // Leaning away: his head further from the source than his hips.
          if (react === "react.leanaway" && Math.abs(t.peerX - t.x[0]!) > Math.abs(t.peerX - t.x[2]!) + t.S * 0.05) leaned = true;
        }
      });
      for (const t of w.tiles) assert.ok(t.finite() && t.inside());
    }
    assert.ok(answered.size >= 1, `${id}: someone answers with ${react}`);
    if (react === "react.leanaway") assert.ok(leaned, "and leans away from it");
    if (id === "highfive") assert.strictEqual(answered.size, 1, "one partner for a high five");
  }
  // Alone (a page's own stage): the high five is to the screen.
  const solo = staged("blip", 169, 132);
  solo.playMoment(L.moment("highfive"), "once");
  let palm = false;
  for (let f = 0; f < 120; f++) { solo.step(1 / 60); for (const p of solo.wparts) if (p?.id === "palm") palm = true; }
  assert.ok(palm, "alone: a hand on the glass");
});

test("Home's idle surprises: only bots at their own idle play, at the rate the server sets, and never while a tile is tapped", () => {
  const list = ["fart", "sneeze", "hiccup"].map((id) => L.moment(id)!);
  const w = home();
  w.tiles[1]!.setMood("working");
  w.surprise(list, 2, 1, 3);
  const played = new Set<number>();
  for (let f = 0; f < 60 * 20; f++) { w.step(1 / 60); w.tiles.forEach((t, i) => { if (t.mo && !t.mo.react) played.add(i); }); }
  assert.ok(played.size >= 2, `surprises happen (${[...played].join(",")})`);
  assert.ok(!played.has(1), "never for a working bot");
  const none = home();
  none.surprise(list, 2, 0, 3);
  for (let f = 0; f < 60 * 20; f++) { none.step(1 / 60); assert.ok(none.tiles.every((t) => !t.mo), "chance 0: none"); }
  const tapped = home();
  tapped.surprise(list, 1, 1, 3);
  tapped.focus(2, 50, 50);
  for (let f = 0; f < 60 * 4; f++) { tapped.step(1 / 60); assert.ok(tapped.tiles.every((t) => !t.mo), "not while tapped"); }
});

test("Reduce Motion in a moment: its still pose (asleep: sitting, eyes shut), and nothing moves", () => {
  const t = staged("blip", 169, 132);
  t.playMoment(L.moment("sleep"), "loop");
  t.settle(true);
  assert.ok(t.sit > 0.8 && t.lid > 0.85, "the sleep pose");
  const x = Array.from(t.x);
  for (let f = 0; f < 60; f++) t.step(1 / 60);
  assert.deepStrictEqual(Array.from(t.x), x);
  const c = recorder();
  t.draw(c.ctx);
  assert.ok(c.out.length > 20);
  t.settle(false);
  for (let f = 0; f < 60; f++) t.step(1 / 60);
  assert.ok(t.finite() && t.momentId() === "sleep", "and lives on in it after");
});

test("a recipe can call on today's acts: thinking inside a moment puts a hand to his chin, as the act does", () => {
  const C = compileLooks({ v: 1, moments: { ponder: { dur: 3, tracks: [{ do: "act", act: "think" }, { do: "eyes", at: 2, state: "happy" }] } } });
  assert.deepStrictEqual(C.errors, []);
  const t = staged("blip", 104, 48, 30);
  t.playMoment(C.moment("ponder"), "once");
  for (let f = 0; f < 120; f++) t.step(1 / 60);
  const hand = Math.min(Math.hypot(t.x[6]! - t.x[0]!, t.y[6]! - t.y[0]!), Math.hypot(t.x[8]! - t.x[0]!, t.y[8]! - t.y[0]!));
  assert.ok(hand < t.S * 0.45, "a hand at his chin");
  assert.ok(t.eu > 0, "eyes up");
  for (let f = 0; f < 120; f++) t.step(1 / 60);
  assert.ok(t.momentDone(), "and the moment ends");
});

test("what a build cannot play is left out, never a crash: a newer format, an unknown track, a bad expression, a missing part", () => {
  const base = JSON.parse(JSON.stringify(STARTER)) as { v: number; moments: Record<string, unknown>; avatars: Record<string, unknown> };
  base.moments["future"] = { format: LOOKS_FORMAT + 1, dur: 1, tracks: [{ do: "teleport" }], fallback: "wave" };
  base.moments["odd"] = { dur: 1, tracks: [{ do: "teleport" }], fallback: "wave" };
  base.moments["typo"] = { dur: 1, tracks: [{ do: "crouch", v: "sin(t" }], fallback: "think" };
  base.moments["nopart"] = { dur: 1, tracks: [{ do: "prop", part: "nothing" }] };
  base.avatars["broken"] = { extends: "blip", eyes: { style: "three" } };
  const C = compileLooks(base);
  assert.strictEqual(C.moment("future"), null);
  assert.strictEqual(C.moment("odd"), null);
  assert.strictEqual(C.fallback("odd"), "wave");
  assert.strictEqual(C.moment("typo"), null);
  assert.strictEqual(C.fallback("typo"), "think");
  assert.strictEqual(C.moment("nopart"), null);
  assert.strictEqual(C.fallback("nothing at all"), "play");
  assert.ok(!C.avatars.has("broken"), "a broken look is left out");
  assert.strictEqual(C.avatar("custom", "broken"), C.avatar("custom"), "and his kind's is worn instead");
  assert.ok(C.moment("dance"), "the rest still plays");
  const t = new BotTile({ kind: "make", color: "#000000", seed: 1 });
  t.resize(169, 132, 72);
  assert.ok(!t.playMoment(L.moment("dance")), "Make a bot is dots: no moments");
  assert.ok(!t.playMoment(null));
});

test("the moment language: the mic program's grammar, its built-ins, numbers only; unknown names are errors", () => {
  for (const ok of ["0.3*sin(beat*pi) + crest(t)", "x > 2 ? -1 : 1", "clamp(u, 0, 1)^2", "ramp(t, 0.1, 0.4)", "min(1, 2, 3) + hash(k) + tri(T)", "-2^2"]) assert.strictEqual(checkExpression(ok), "", ok);
  for (const bad of ["sin(", "foo(1)", "y + 1", "1 +", "a.b", "random()"]) assert.notStrictEqual(checkExpression(bad), "", bad);
  for (const f of ["sin", "smooth", "crest", "ramp", "run", "noise", "sign", "tri", "hash"]) assert.ok(MOMENT_FUNCS.includes(f), f);
  // Non-finite is 0, and division by zero too.
  const C = compileLooks({ v: 1, moments: { m: { dur: 1, tracks: [{ do: "crouch", v: "1/0 + log(-1) + sqrt(-4)" }] } } });
  assert.deepStrictEqual(C.errors, []);
  const t = staged("blip", 169, 132);
  t.playMoment(C.moment("m"), "once");
  for (let f = 0; f < 30; f++) t.step(1 / 60);
  assert.ok(t.finite());
});

test("a look from data: shapes, eyes, ears, antennae, what he wears; an inline spec over Blip; a living bot re-skinned in place", () => {
  for (const id of AVATARS) {
    const t = staged(id, 169, 132);
    for (let f = 0; f < 120; f++) t.step(1 / 60);
    const c = counter();
    t.draw(c);
    assert.ok(c.calls > 30 && c.calls < 900, `${id}: ${c.calls} calls`);
    assert.ok(t.finite() && t.inside(), id);
  }
  const own = compileAvatar({ extends: "pip", eyes: { style: "visor" }, wear: [{ part: "tophat", on: "crown" }] } as never, L);
  assert.strictEqual(own.eyes, 3);
  assert.strictEqual(own.head, 2, "the rest is Pip's");
  assert.strictEqual(own.wear.length, 1);
  const t = staged("blip", 169, 132);
  const before = t.x[2];
  t.setAvatar(L.avatar("custom", "bolt"));
  assert.strictEqual(t.x[2], before, "where he stood");
  assert.strictEqual(t.rH, t.S * L.avatar("custom", "bolt").headR, "his new head");
  for (let f = 0; f < 240; f++) t.step(1 / 60);
  assert.ok(t.finite() && t.inside());
});

test("the store: the build's starter, a kept copy when newer, the server's when the bootstrap names another version (up or down); a broken one is refused", async () => {
  let kept: string | null = null, fetched = 0;
  const server: Record<string, unknown> = {};
  const io = { read: async () => kept, write: async (s: string) => { kept = s; }, fetch: async (path: string) => { fetched++; return server[path]; } };
  // Versions counted from the starter's own (it moves on whenever genStarter copies a newer catalog in).
  const B = (STARTER as { v: number }).v, N = B + 1;
  const next = { ...(STARTER as object), v: N };
  const s = new LooksStore(STARTER, io);
  assert.strictEqual(s.current.v, B);
  let told = 0;
  s.subscribe(() => { told++; });
  assert.strictEqual(readFlag({ v: N, url: "https://elsewhere.example/x" }), null, "only the API's own paths");
  server[`/v1/bots/looks?v=${N}`] = next;
  assert.ok(await s.sync({ v: N, url: `/v1/bots/looks?v=${N}` }));
  assert.strictEqual(s.current.v, N);
  assert.strictEqual(told, 1);
  assert.ok(kept && JSON.parse(kept).spec.v === N && JSON.parse(kept).f === 1, "kept for the next start, with the format it was cut to");
  assert.ok(!(await s.sync({ v: N, url: `/v1/bots/looks?v=${N}` })), "the same version: nothing to do");
  assert.strictEqual(fetched, 1);
  // The next start: the kept copy wins over the starter.
  const again = new LooksStore(STARTER, io);
  await again.restore();
  assert.strictEqual(again.current.v, N);
  // Taken back on the server: down to the starter's.
  server[`/v1/bots/looks?v=${B}`] = STARTER;
  assert.ok(await again.sync({ v: B, url: `/v1/bots/looks?v=${B}` }));
  assert.strictEqual(again.current.v, B);
  // A broken one is refused; what is here stays.
  server[`/v1/bots/looks?v=${B + 2}`] = { ...(STARTER as object), v: B + 2, moments: { bad: { dur: -1, tracks: [] } } };
  assert.ok(!(await again.sync({ v: B + 2, url: `/v1/bots/looks?v=${B + 2}` })));
  assert.strictEqual(again.current.v, B);
  // A version that is not what the flag said is refused too.
  server[`/v1/bots/looks?v=${B + 3}`] = next;
  assert.ok(!(await again.sync({ v: B + 3, url: `/v1/bots/looks?v=${B + 3}` })));
});

test("the kept copy is compared on (v, f): the starter's own format counts, and an older copy never wins on f alone", async () => {
  // A phone updated from the store: its new starter is a format-2 catalog at v+1, and the copy it kept from before
  // the update is the format-2 cut of v. The older copy must not come back (SPEC 2.7, looksStore take()).
  const B = (STARTER as { v: number }).v;
  const older = { ...(STARTER as object), v: B };
  const starter = { ...(STARTER as object), v: B + 1 };
  const kept = JSON.stringify({ f: 2, spec: older });
  const io = { read: async () => kept, write: async () => {}, fetch: async () => null };
  const s = new LooksStore(starter, io);
  assert.strictEqual(s.currentF, (STARTER as { format?: number }).format ?? 1, "the starter's own format, not 1");
  await s.restore();
  assert.strictEqual(s.current.v, B + 1, "the newer starter stays");
  // The same version, cut less far down, IS taken: that is what the (v, f) key is for.
  const s2 = new LooksStore({ ...(STARTER as object), format: 1, scenes: undefined, v: B }, {
    read: async () => JSON.stringify({ f: 2, spec: older }), write: async () => {}, fetch: async () => null,
  });
  assert.strictEqual(s2.currentF, 1);
  await s2.restore();
  assert.strictEqual(s2.currentF, 2, "the richer cut of the same version wins");
  // And a newer copy still wins, whatever its format.
  const s3 = new LooksStore(starter, {
    read: async () => JSON.stringify({ f: 2, spec: { ...(STARTER as object), v: B + 2 } }), write: async () => {}, fetch: async () => null,
  });
  await s3.restore();
  assert.strictEqual(s3.current.v, B + 2);
});
