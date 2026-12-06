// node --test --experimental-strip-types src/launch/launchCore.test.ts
//
// The launch: the native splash and the curtain that takes over from it must be one picture; the head must be one
// flat black, the black the ground turns to, so only the visor is left; and nothing in it may hold the app.

import test from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import zlib from "node:zlib";
import { BEAT_MAX_MS, FACE, GROUND, TURN, isLifted, liftLaunch, onLift, turnKeys, turnMs, turnTimes } from "./launchCore.ts";

const read = (p: string) => fs.readFileSync(new URL(p, import.meta.url));
const config = () => read("../../app.config.ts").toString();
const generator = () => read("../../../tools/media/brand/visor-icon/gen.mjs").toString();
const curtain = () => read("./LaunchCurtain.tsx").toString();

/** An 8-bit, non-interlaced RGBA PNG's pixels (all the generator writes for the splash). */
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
  // The curtain (and the boot view) draw it as iOS does: over the whole screen, scaled to cover, centred (both defaults).
  const src = curtain();
  assert.match(src, /require\("\.\.\/\.\.\/assets\/launch\/splash\.png"\)/);
  assert.equal(src.match(/<Image source=\{SPLASH\} style=\{styles\.fill\} resizeMode="cover"/g)?.length, 2);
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

test("the turn's beats: the build's own, the server's where it set them, and never past their bounds", () => {
  assert.deepEqual(turnTimes({}), TURN);
  assert.deepEqual(turnTimes({ holdMs: 200, turnMs: 900.4, visorMs: 0 }), { holdMs: 200, turnMs: 900, visorMs: 0 });
  assert.deepEqual(turnTimes({ holdMs: -50, turnMs: 1e9, visorMs: NaN }), { holdMs: 0, turnMs: BEAT_MAX_MS, visorMs: TURN.visorMs });
  assert.ok(turnMs(turnTimes({ holdMs: 1e9, turnMs: 1e9, visorMs: 1e9 })) < 7000, "always inside the cap's default");
  // The curtain reads each knob with TURN's own value as its fallback, written out so the knob manifest lists it.
  for (const [k, v] of Object.entries(TURN)) assert.match(curtain(), new RegExp(`${k}: num\\("app\\.splash\\.${k}", ${v}\\)`), k);
});

test("the turn's keys: white through the hold, black by the end of the turn, rising only, inputs only going up", () => {
  for (const b of [TURN, { holdMs: 0, turnMs: 650, visorMs: 450 }, { holdMs: 350, turnMs: 0, visorMs: 0 }, { holdMs: 0, turnMs: 0, visorMs: 0 }, { holdMs: 10, turnMs: 1, visorMs: 1500 }]) {
    const k = turnKeys(b), at = JSON.stringify(b);
    assert.equal(k.inputRange.length, k.outputRange.length, at);
    assert.ok(k.inputRange.length >= 2, `${at}: Animated wants two keys at least`);
    assert.equal(k.inputRange[0], 0, at);
    for (let i = 1; i < k.inputRange.length; i++) {
      assert.ok(k.inputRange[i]! > k.inputRange[i - 1]!, `${at}: inputs go up`);
      assert.ok(k.outputRange[i]! >= k.outputRange[i - 1]!, `${at}: it only gets darker`);
    }
    assert.equal(k.outputRange[k.outputRange.length - 1], 1, `${at}: it ends black`);
    const v = (t: number) => { let i = 0; while (i < k.inputRange.length - 1 && k.inputRange[i + 1]! <= t) i++; return k.outputRange[i]!; };
    if (b.holdMs > 0) assert.equal(v(b.holdMs - 1), 0, `${at}: white through the hold`);
    assert.equal(v(b.holdMs + b.turnMs), 1, `${at}: black once the turn is over`);
  }
});

test("the curtain: the black comes in under the head, on the native driver, and its last frame is the boot view", () => {
  const src = curtain();
  const body = src.slice(src.indexOf("function Curtain()"), src.indexOf("export default class"));
  assert.ok(body.indexOf("backgroundColor: FACE") > 0 && body.indexOf("backgroundColor: FACE") < body.indexOf("<Image source={SPLASH}"), "the layer is under the art");
  assert.match(body, /useNativeDriver: true/);
  assert.doesNotMatch(body, /interpolate\(\{[^}]*easing/, "the native driver throws on an easing inside an interpolation");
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
