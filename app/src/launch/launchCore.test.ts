// node --test --experimental-strip-types src/launch/launchCore.test.ts
//
// The launch: the native splash and the curtain that takes over from it must be one picture (the curtain's parts at
// rest are the splash, pixel for pixel); the head must be one flat black, the black the ground turns to, so only the
// visor is left; the swing must start still, stay inside itself and settle; and nothing in it may hold the app.

import test from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import zlib from "node:zlib";
import { BEATS, BEAT_MAX_MS, FACE, GROUND, PHYSICS, beatMs, beatTimes, cutKeys, isLifted, launchKeys, liftLaunch, onLift, swing, type Keys } from "./launchCore.ts";
import { RIG } from "./launchRig.ts";

const read = (p: string) => fs.readFileSync(new URL(p, import.meta.url));
const config = () => read("../../app.config.ts").toString();
const generator = () => read("../../../tools/media/brand/visor-icon/gen.mjs").toString();
const curtain = () => read("./LaunchCurtain.tsx").toString();

/** An 8-bit, non-interlaced RGBA PNG's pixels (all the generator writes for the launch). */
function rgba(png: Buffer): { w: number; h: number; px: Uint8Array } {
  const w = png.readUInt32BE(16), h = png.readUInt32BE(20);
  assert.deepEqual([png[24], png[25], png[28]], [8, 6, 0], "8-bit RGBA, not interlaced");
  const idat: Buffer[] = [];
  for (let o = 8; o < png.length;) {
    const len = png.readUInt32BE(o), type = png.toString("latin1", o + 4, o + 8);
    if (type === "IDAT") idat.push(png.subarray(o + 8, o + 8 + len));
    o += 12 + len;
  }
  const raw = zlib.inflateSync(Buffer.concat(idat)), px = new Uint8Array(w * h * 4), row = w * 4;
  for (let y = 0; y < h; y++) {
    const f = raw[y * (row + 1)]!, at = y * (row + 1) + 1;
    for (let x = 0; x < row; x++) {
      const a = x >= 4 ? px[y * row + x - 4]! : 0, b = y ? px[(y - 1) * row + x]! : 0, c = x >= 4 && y ? px[(y - 1) * row + x - 4]! : 0;
      const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
      const pred = f === 1 ? a : f === 2 ? b : f === 3 ? (a + b) >> 1 : f === 4 ? (pa <= pb && pa <= pc ? a : pb <= pc ? b : c) : 0;
      px[y * row + x] = (raw[at + x]! + pred) & 255;
    }
  }
  return { w, h, px };
}

test("the native splash is the curtain's first frame: the same art filling the screen the same way, on the same white", () => {
  const c = config();
  const block = c.slice(c.indexOf('"expo-splash-screen",'), c.indexOf("],", c.indexOf('"expo-splash-screen",')));
  const grounds = block.match(/backgroundColor: "([^"]+)"/g)!;
  assert.equal(grounds.length, 2, "light and dark");
  for (const bg of grounds) assert.equal(bg, `backgroundColor: "${GROUND}"`);
  // iOS: the art over the whole screen, scaled to cover. Android's can be a small centred icon at most: the white alone.
  assert.match(block, /ios: \{ image: "\.\/assets\/launch\/splash\.png", enableFullScreenImage_legacy: true, resizeMode: "cover" \}/);
  assert.match(block, /android: \{ image: "\.\/assets\/launch\/blank\.png"/);
  assert.equal(block.match(/image: "/g)?.length, 2, "no other image: one at the top would reach both platforms");
  const { px } = rgba(read("../../assets/launch/blank.png"));
  assert.ok(px.every((v, i) => i % 4 !== 3 || v === 0), "Android's splash icon is nothing at all");
  // The curtain (and the boot view) place its parts as iOS places the whole: scaled to cover the screen, centred.
  const src = curtain();
  assert.match(src, /Math\.max\(w \/ RIG\.size\.w, h \/ RIG\.size\.h\)/, "scaled to cover");
  assert.match(src, /x: \(w - RIG\.size\.w \* k\) \/ 2, y: \(h - RIG\.size\.h \* k\) \/ 2/, "centred");
});

test("the splash art: a whole phone screen, the face as big across it as the icon has it, off both sides and the bottom", () => {
  const size = generator().match(/export const SPLASH = \{ w: (\d+), h: (\d+),/);
  assert.ok(size, "the generator's SPLASH");
  const { w, h, px } = rgba(read("../../assets/launch/splash.png"));
  assert.deepEqual([w, h], [+size[1]!, +size[2]!]);
  const alpha = (x: number, y: number) => px[(y * w + x) * 4 + 3]!;
  for (let x = 0; x < w; x++) {
    assert.equal(alpha(x, 0), 0, "the top is the ground");
    assert.equal(alpha(x, h - 1), 255, "the head goes on down past the bottom, right across");
  }
  // The visor (its red) is near the bottom, as the icon has it. The shortest iPhone (16:9, the SE), which the art covers
  // by losing a little of its top and bottom, loses no more than a sliver of its bottom edge.
  let top = h, bottom = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x += 4) {
    const i = (y * w + x) * 4;
    if (px[i + 3] === 255 && px[i]! > px[i + 1]! + 8) { top = Math.min(top, y); bottom = Math.max(bottom, y); }
  }
  for (const x of [0, w - 1]) assert.equal(alpha(x, Math.round((top + bottom) / 2)), 255, "the face runs off both sides");
  assert.ok(bottom < h / 2 + w * 8 / 9 + 40, `the visor is ${top}..${bottom}: a 16:9 screen cuts too much of it`);
  assert.ok((top + bottom) / 2 > h * 0.7, `the visor is ${top}..${bottom}: near the bottom`);
});

test("the head is one flat black, the very black the ground turns to: once it has turned, only the visor shows", () => {
  assert.equal(FACE, "#000000");
  assert.match(generator(), new RegExp(`export const FACE = "${FACE}"`), "the generator draws the head in FACE");
  const { w, h, px } = rgba(read("../../assets/launch/splash.png"));
  let head = 0, visor = 0, stray = 0;
  for (let i = 0; i < w * h * 4; i += 4) {
    const [r, g, b, a] = [px[i]!, px[i + 1]!, px[i + 2]!, px[i + 3]!];
    if (a < 255) { if (a > 0 && r > g + 8) stray++; continue; }   // the head's soft edge melts into black too; the visor has none
    if (r === 0 && g === 0 && b === 0) head++;
    else if (r > g && r >= b) visor++;   // the red, down to where its edge melts into the black (1, 0, 1)
    else if (Math.max(r, g, b) <= 2) continue;   // the glass's light melting into the black at its edge (1, 1, 1)
    else stray++;
  }
  assert.equal(stray, 0, "every pixel of the splash is the head's black or the visor's red, and the visor sits inside the head");
  assert.ok(head > visor * 2 && visor > 4000, `head ${head}, visor ${visor}`);
});

test("the icon: deep black head on a lighter black, opaque for the stores; Android's ground is that black too", () => {
  const icon = read("../../assets/icon.png");
  assert.deepEqual([icon.readUInt32BE(16), icon.readUInt32BE(20), icon[25]], [1024, 1024, 2], "1024 square RGB: the App Store refuses an alpha channel");
  const ground = generator().match(/export const GROUND = "(#[0-9A-F]{6})"/)?.[1];
  assert.ok(ground && ground !== FACE, "the icon's ground is a black lighter than the head");
  const c = config();
  const adaptive = c.slice(c.indexOf("adaptiveIcon:"), c.indexOf("}", c.indexOf("adaptiveIcon:")));
  assert.match(adaptive, new RegExp(`backgroundColor: "${ground}"`));
  for (const f of ["adaptive-icon.png", "adaptive-icon-background.png", "adaptive-icon-monochrome.png"]) {
    const png = read(`../../assets/${f}`);
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1024, 1024], f);
  }
});

test("the beats: the build's own, the server's where it set them, and never past their bounds", () => {
  assert.deepEqual(beatTimes({}), BEATS);
  assert.deepEqual(beatTimes({ holdMs: 200, moveMs: 900.4, visorMs: 0 }), { holdMs: 200, moveMs: 900, visorMs: 0 });
  assert.deepEqual(beatTimes({ holdMs: -50, moveMs: 1e9, visorMs: NaN }), { holdMs: 0, moveMs: BEAT_MAX_MS, visorMs: BEATS.visorMs });
  assert.ok(beatMs(beatTimes({ holdMs: 1e9, moveMs: 1e9, visorMs: 1e9 })) < 7000, "always inside the cap's default");
  // The curtain reads each knob with BEATS's own value as its fallback, written out so the knob manifest lists it.
  for (const [k, v] of Object.entries(BEATS)) assert.match(curtain(), new RegExp(`${k}: num\\("app\\.splash\\.${k}", ${v}\\)`), k);
});

/** A key's value at t, as Animated has it with clamping (linear between keys). */
function at(k: Keys, t: number): number {
  const x = k.inputRange, y = k.outputRange;
  if (t <= x[0]!) return y[0]!;
  for (let i = 1; i < x.length; i++) if (t <= x[i]!) return y[i - 1]! + ((y[i]! - y[i - 1]!) * (t - x[i - 1]!)) / (x[i]! - x[i - 1]!);
  return y[y.length - 1]!;
}
function wellFormed(k: Keys, what: string) {
  assert.equal(k.inputRange.length, k.outputRange.length, what);
  assert.ok(k.inputRange.length >= 2, `${what}: Animated wants two keys at least`);
  assert.equal(k.inputRange[0], 0, what);
  for (let i = 1; i < k.inputRange.length; i++) assert.ok(k.inputRange[i]! > k.inputRange[i - 1]!, `${what}: inputs go up`);
  for (const v of k.outputRange) assert.ok(Number.isFinite(v), `${what}: ${v}`);
}

test("the cut: white through the hold and the move, then black at once, no fade between", () => {
  for (const b of [BEATS, { holdMs: 0, moveMs: 650, visorMs: 450 }, { holdMs: 350, moveMs: 0, visorMs: 0 }, { holdMs: 0, moveMs: 0, visorMs: 0 }, { holdMs: 10, moveMs: 1, visorMs: 1500 }]) {
    const k = cutKeys(b), what = JSON.stringify(b), cut = b.holdMs + b.moveMs;
    wellFormed(k, what);
    for (const v of k.outputRange) assert.ok(v === 0 || v === 1, `${what}: white or black, nothing between`);
    if (cut > 0) assert.equal(at(k, cut), 0, `${what}: white till the move is over`);
    assert.equal(at(k, cut + 1), 1, `${what}: black a millisecond on`);
    assert.equal(at(k, beatMs(b) + 1000), 1, `${what}: and black it stays`);
  }
});

const SW = swing(RIG.antennas, RIG.scale, BEATS.moveMs + BEATS.visorMs);
const DEG = 180 / Math.PI;
const peak = (xs: number[]) => Math.max(...xs.map(Math.abs));
const tip = (name: string) => SW.turns[name]!.map((r) => r[2]! * DEG);

test("the swing: still at first, one push, each antenna swinging its own way, the light sliding a little; all settling", () => {
  assert.deepEqual(Object.keys(SW.turns).sort(), ["L", "R"]);
  const n = SW.light.length;
  assert.ok(n >= Math.floor((BEATS.moveMs + BEATS.visorMs) / SW.stepMs), `${n} samples`);
  for (const [name, t] of Object.entries(SW.turns)) {
    assert.equal(t.length, n, name);
    assert.deepEqual(t[0], [0, 0, 0], `${name}: at rest, as drawn, when it starts`);
    for (const row of t) for (const v of row) assert.ok(Number.isFinite(v) && Math.abs(v * DEG) < 30, `${name}: ${v * DEG}°, a sway, never a fold`);
  }
  assert.equal(SW.light[0], 0, "the light starts where the picture has it");
  const L = peak(tip("L")), R = peak(tip("R")), light = peak(SW.light);
  assert.ok(L > 4 && R > 3, `the tips swing: L ${L.toFixed(1)}°, R ${R.toFixed(1)}°`);
  assert.ok(light > 8 && light < 60, `the light slides ${light.toFixed(1)} px: slightly`);
  // Each its own way: two stalks, two lengths, two swings, not one turn copied.
  const apart = peak(tip("L").map((v, k) => v - tip("R")[k]!));
  assert.ok(apart > 3, `the tips part by ${apart.toFixed(1)}° at most`);
  // Settling: the light is home by the cut (the antennas go into the black there and are not seen after), and the
  // antennas are dying away.
  const cut = Math.round(BEATS.moveMs / SW.stepMs);
  assert.ok(Math.abs(SW.light[cut]!) < 1, `the light at the cut: ${SW.light[cut]} px`);
  for (const name of ["L", "R"]) {
    const late = peak(tip(name).slice(cut - 12, cut)), early = peak(tip(name).slice(0, cut / 2));
    assert.ok(late < early / 1.5, `${name}: dying away by the cut (${late.toFixed(1)}° from ${early.toFixed(1)}°)`);
  }
  // The same push, the same swing: it is worked out, not random.
  assert.deepEqual(swing(RIG.antennas, RIG.scale, 200), swing(RIG.antennas, RIG.scale, 200));
});

test("the swing is the face's, whatever its size: drawn twice as big, it swings the same, the light twice as far", () => {
  const twice = Object.fromEntries(Object.entries(RIG.antennas).map(([n, a]) => [n, {
    ...a, joints: a.joints.map(([x, y]) => [2 * x, 2 * y] as const), tip: [2 * a.tip[0], 2 * a.tip[1]] as const, halfWidth: 2 * a.halfWidth, knob: 2 * a.knob,
  }]));
  const big = swing(twice, 2 * RIG.scale, 400), small = swing(RIG.antennas, RIG.scale, 400);
  for (const n of ["L", "R"]) small.turns[n]!.forEach((row, k) => row.forEach((v, i) => assert.ok(Math.abs(big.turns[n]![k]![i]! - v) < 1e-9, n)));
  small.light.forEach((v, k) => assert.ok(Math.abs(big.light[k]! - 2 * v) < 1e-9));
  assert.ok(PHYSICS.push.ms < BEATS.moveMs, "the push is over well inside the move");
});

test("the launch's keys: from rest, on the beats, each link's turn on the one below it, inputs only going up", () => {
  const k = launchKeys(BEATS, SW);
  wellFormed(k.light, "light");
  assert.equal(at(k.light, BEATS.holdMs), 0, "nothing moves through the hold");
  for (const [name, links] of Object.entries(k.turns)) {
    assert.equal(links.length, 3, name);
    links.forEach((l, i) => {
      wellFormed(l, `${name}${i}`);
      assert.deepEqual(l.inputRange, k.light.inputRange, `${name}${i}: on the same clock as the light`);
      assert.equal(at(l, BEATS.holdMs), 0, `${name}${i}: as drawn through the hold`);
    });
    // nested views: each link turns with the ones under it, so a link's own key is its turn less the one below's
    for (const step of [10, 30, 60]) {
      const t = BEATS.holdMs + step * SW.stepMs, sum = links.reduce((s, l) => s + at(l, t), 0);
      assert.ok(Math.abs(sum - SW.turns[name]![step]![2]! * DEG) < 1e-6, `${name} at ${step}: the tip's turn is the sum`);
    }
  }
  // With no hold and no move it is still well formed.
  const k0 = launchKeys({ holdMs: 0, moveMs: 0, visorMs: 0 }, swing(RIG.antennas, RIG.scale, 0));
  for (const l of [k0.light, k0.cut, ...Object.values(k0.turns).flat()]) wellFormed(l, "no beats");
});

test("the parts fit the picture: each image the size of its box, every joint and knob inside its antenna's box", () => {
  const size = (p: string) => { const b = read(`../../assets/launch/${p}`); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
  assert.deepEqual(size("base.png"), [RIG.size.w, RIG.size.h]);
  assert.deepEqual(size("streaks.png"), [RIG.streaks.w, RIG.streaks.h]);
  assert.equal(+generator().match(/export const SPLASH = \{ w: \d+, h: \d+, scale: ([\d.]+),/)![1]!, RIG.scale, "the rig is the splash's");
  const src = curtain();
  for (const [name, a] of Object.entries(RIG.antennas)) {
    const inside = ([x, y]: readonly [number, number]) => x > a.box.x && x < a.box.x + a.box.w && y > a.box.y && y < a.box.y + a.box.h;
    for (let i = 0; i < 3; i++) {
      assert.deepEqual(size(`antenna-${name}${i}.png`), [a.box.w, a.box.h], `${name}${i}`);
      assert.ok(src.includes(`require("../../assets/launch/antenna-${name}${i}.png")`), `the curtain draws ${name}${i}`);
    }
    for (const p of [...a.joints, a.tip]) assert.ok(inside(p), `${name}: ${p} inside its box`);
  }
  // the glass's clip inside the picture, the light's image over it from top to bottom
  const g = RIG.glass, l = RIG.streaks;
  assert.ok(g.x > 0 && g.x + g.w < RIG.size.w && g.rBottom <= g.h / 2 && g.rTop < g.rBottom);
  assert.ok(l.y <= g.y && l.y + l.h >= g.y + g.h, "the light covers the glass from its top to its bottom");
});

test("the curtain's parts, at rest, are the native splash: the face, the light clipped to the glass, the six links", () => {
  const out = rgba(read("../../assets/launch/base.png")), want = rgba(read("../../assets/launch/splash.png"));
  const W = out.w, o = out.px;
  // source over, straight alpha, at a whole-px offset, where the mask lets it (and inside the picture: the right
  // antenna's knob runs off its edge, as the screen's does)
  const over = (p: string, bx: number, by: number, mask?: (x: number, y: number) => boolean) => {
    const src = rgba(read(`../../assets/launch/${p}`));
    for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) {
      const X = bx + x, Y = by + y, s = (y * src.w + x) * 4, d = (Y * W + X) * 4;
      const sa = src.px[s + 3]! / 255;
      if (!sa || X < 0 || X >= W || Y < 0 || Y >= out.h || (mask && !mask(X + 0.5, Y + 0.5))) continue;
      const da = o[d + 3]! / 255, a = sa + da * (1 - sa);
      for (let c = 0; c < 3; c++) o[d + c] = Math.round((src.px[s + c]! * sa + o[d + c]! * da * (1 - sa)) / a);
      o[d + 3] = Math.round(a * 255);
    }
  };
  const g = RIG.glass;
  const inGlass = (x: number, y: number) => {   // as React Native clips: a rounded rectangle with circular corners
    if (x < g.x || x > g.x + g.w || y < g.y || y > g.y + g.h) return false;
    const upper = y < g.y + g.h / 2, r = upper ? g.rTop : g.rBottom, cy = upper ? g.y + r : g.y + g.h - r;
    if (upper ? y >= cy : y <= cy) return true;
    const cx = Math.min(Math.max(x, g.x + r), g.x + g.w - r);
    return Math.hypot(x - cx, y - cy) <= r;
  };
  over("streaks.png", RIG.streaks.x, RIG.streaks.y, inGlass);
  for (const [name, a] of Object.entries(RIG.antennas)) for (let i = 0; i < 3; i++) over(`antenna-${name}${i}.png`, a.box.x, a.box.y);
  let off = 0, worst = 0;
  for (let i = 0; i < o.length; i += 4) {
    const d = Math.max(Math.abs(o[i + 3]! - want.px[i + 3]!), ...[0, 1, 2].map((c) => Math.abs(o[i + c]! * o[i + 3]! - want.px[i + c]! * want.px[i + 3]!) / 255));
    worst = Math.max(worst, d);
    if (d > 24) off++;
  }
  // An edge pixel here and there, where a link's antialiased edge meets the next one's, and along the glass's bottom
  // edge (the light clipped there twice over): a few hundred of 3.6 million, none off by more than a third.
  assert.ok(off < 600 && worst < 100, `${off} pixels differ (worst by ${worst.toFixed(0)})`);
});

test("the curtain: the black comes in under the head, on the native driver, and its last frame is the boot view", () => {
  const src = curtain();
  const body = src.slice(src.indexOf("function Curtain()"), src.indexOf("export default class"));
  assert.ok(body.indexOf("backgroundColor: FACE") > 0 && body.indexOf("backgroundColor: FACE") < body.indexOf("<Scene"), "the layer is under the face");
  assert.match(body, /useNativeDriver: true/);
  assert.doesNotMatch(src, /interpolate(<\w+>)?\(\{[^}]*easing/, "the native driver throws on an easing inside an interpolation");
  assert.doesNotMatch(src, /transformOrigin/, "links turn about their joints by translate, turn, translate back: the native driver's own way");
  assert.match(src, /translateX: dx \}, \{ translateY: dy \}, \{ rotate: turns\[i\]! \}, \{ translateX: -dx \}, \{ translateY: -dy \}/);
  assert.match(body, /isReduceMotionEnabled\(\)[\s\S]{0,80}setStill\(true\)/, "Reduce Motion: nothing moves");
  assert.match(src, /const PARTS = 2 \+ Object\.values\(ART\.antennas\)\.flat\(\)\.length/, "the native splash goes once every part is in");
  assert.equal(src.match(/onLoad=\{onPart\}/g)?.length, 3, "the face, the light and each link say when they are in");
  const still = src.slice(src.indexOf("export function LaunchStill"), src.indexOf("function Curtain()"));
  assert.match(still, /backgroundColor: FACE/, "the boot view is the visor on black, where the curtain ends");
});

test("the lift is once, and reaches whoever is waiting, before or after", () => {
  let early = 0, late = 0;
  const off = onLift(() => { early++; });
  let never = 0;
  onLift(() => { never++; })();          // unsubscribed
  assert.equal(isLifted(), false);
  liftLaunch();
  liftLaunch();
  onLift(() => { late++; });
  off();
  assert.deepEqual([early, late, never, isLifted()], [1, 1, 0, true]);
});

test("the curtain draws behind a boundary of its own: a throw there costs the launch, not the app", () => {
  const src = curtain();
  assert.match(src, /export default class LaunchCurtain extends Component/);
  assert.match(src, /getDerivedStateFromError/);
  assert.match(src, /componentDidCatch[\s\S]{0,400}liftLaunch\(\)/);
});
