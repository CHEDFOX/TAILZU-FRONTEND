// node --test --experimental-strip-types src/launch/launchCore.test.ts
//
// The launch: the native splash and the curtain that takes over from it must be one picture (the curtain's three parts,
// at rest on the black, are the splash on the black, pixel for pixel, the same size in the same place); the light's sway must loop without a
// step; the opening must start as the glass and end over the whole screen; and nothing in it may hold the app.

import test from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import zlib from "node:zlib";
import {
  BEATS, BEAT_MAX_MS, BLACK_MS, DARK, GROUND, SWAY_MIN_MS, beatTimes, firstMs, groundOf, isUp, isUpAgain,
  launchOnto, liftLaunch, openKeys, opensOnto, raiseLaunch, releaseLaunch, swayKeys, watchLaunch, type Keys,
  ART_MAX_BYTES, BREATH, LOOK_KNOB, artFile, artUrl, isPng, placeIn, readLook, rigOf, type Rig,
} from "./launchCore.ts";
import { RIG } from "./launchRig.ts";

const read = (p: string) => fs.readFileSync(new URL(p, import.meta.url));
const config = () => read("../../app.config.ts").toString();
const generator = () => read("../../../tools/media/brand/visor-icon/gen.mjs").toString();
const curtain = () => read("./LaunchCurtain.tsx").toString();

/** An 8-bit, non-interlaced PNG's pixels as RGBA (RGB gets a full alpha): all the generator writes. */
function rgba(png: Buffer): { w: number; h: number; px: Uint8Array } {
  const w = png.readUInt32BE(16), h = png.readUInt32BE(20), n = png[25] === 6 ? 4 : 3;
  assert.deepEqual([png[24], png[28]], [8, 0], "8-bit, not interlaced");
  assert.ok(png[25] === 6 || png[25] === 2, "RGBA or RGB");
  const idat: Buffer[] = [];
  for (let o = 8; o < png.length;) {
    const len = png.readUInt32BE(o), type = png.toString("latin1", o + 4, o + 8);
    if (type === "IDAT") idat.push(png.subarray(o + 8, o + 8 + len));
    o += 12 + len;
  }
  const raw = zlib.inflateSync(Buffer.concat(idat)), row = w * n, line = new Uint8Array(row), prev = new Uint8Array(row), px = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (row + 1)]!, at = y * (row + 1) + 1;
    for (let x = 0; x < row; x++) {
      const a = x >= n ? line[x - n]! : 0, b = prev[x]!, c = x >= n ? prev[x - n]! : 0;
      const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
      const pred = f === 1 ? a : f === 2 ? b : f === 3 ? (a + b) >> 1 : f === 4 ? (pa <= pb && pa <= pc ? a : pb <= pc ? b : c) : 0;
      line[x] = (raw[at + x]! + pred) & 255;
    }
    for (let x = 0; x < w; x++) {
      for (let c = 0; c < 3; c++) px[(y * w + x) * 4 + c] = line[x * n + c]!;
      px[(y * w + x) * 4 + 3] = n === 4 ? line[x * n + 3]! : 255;
    }
    prev.set(line);
  }
  return { w, h, px };
}

test("the native splash is the curtain's first frame: the glasses in the middle, the same width, on the same black", () => {
  assert.equal(GROUND, "#000000");
  const c = config();
  const block = c.slice(c.indexOf('"expo-splash-screen",'), c.indexOf("],", c.indexOf('"expo-splash-screen",')));
  const grounds = block.match(/backgroundColor: "([^"]+)"/g)!;
  assert.equal(grounds.length, 2, "light and dark");
  for (const bg of grounds) assert.equal(bg, `backgroundColor: "${GROUND}"`);
  // iOS: the picture RIG.points wide in the middle of the screen. Not the full-screen image, which is scaled to
  // cover: the glasses would be a different size on every phone, and the curtain could not match them.
  assert.match(block, new RegExp(`ios: \\{ image: "\\./assets/launch/splash\\.png", imageWidth: ${RIG.points} \\}`));
  assert.doesNotMatch(block, /enableFullScreenImage_legacy|resizeMode/);
  // Android's can be a small icon in a circle at most: the black alone.
  assert.match(block, /android: \{ image: "\.\/assets\/launch\/blank\.png"/);
  assert.equal(block.match(/image: "/g)?.length, 2, "no other image: one at the top would reach both platforms");
  const { px } = rgba(read("../../assets/launch/blank.png"));
  assert.ok(px.every((v, i) => i % 4 !== 3 || v === 0), "Android's splash icon is nothing at all");
  // The curtain (and the boot view) put the picture the same way: RIG.points wide, in the middle.
  const src = curtain();
  assert.match(src, /placeIn\(view, rig, b\)/);
  for (const v of [{ w: 375, h: 812 }, { w: 430, h: 932 }, { w: 1024, h: 1366 }]) {
    const at = placeIn(v, RIG as unknown as Rig, { x: 0, y: 0, w: RIG.size, h: RIG.size });
    assert.deepEqual([at.left, at.top, at.width, at.height], [(v.w - RIG.points) / 2, (v.h - RIG.points) / 2, RIG.points, RIG.points], `${v.w}x${v.h}`);
  }
});

test("the splash art: a square, nothing in it but the glass and the black round its corners, across its middle", () => {
  const size = generator().match(/export const SPLASH = \{ size: (\d+), points: (\d+), glass: (\d+), from: (-?\d+), by: (\d+) \}/);
  assert.ok(size, "the generator's SPLASH");
  assert.deepEqual([RIG.size, RIG.points, RIG.sway.from, RIG.sway.by], [+size[1]!, +size[2]!, +size[4]!, +size[5]!], "the rig is the splash's");
  const { w, h, px } = rgba(read("../../assets/launch/splash.png"));
  assert.deepEqual([w, h], [RIG.size, RIG.size]);
  // Every pixel is nothing (the ground shows), or inside the box: there the visor's red, the light on it too, or the
  // ground's own black, which is the frame round the glass's corners.
  let x0 = w, x1 = 0, y0 = h, y1 = 0, red = 0, black = 0, other = 0, outside = 0;
  const b = RIG.box;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    if (px[i + 3] === 0) continue;
    if (x < b.x || x >= b.x + b.w || y < b.y || y >= b.y + b.h) { outside++; continue; }
    if (px[i]! > px[i + 1]! + 8 && px[i]! > px[i + 2]! + 8) {
      red++;
      if (px[i]! > 40) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    } else if (Math.max(px[i]!, px[i + 1]!, px[i + 2]!) <= 12) black++;
    else other++;
  }
  assert.equal(outside, 0, "nothing outside the glass's box");
  assert.ok(px[(b.y * w + b.x) * 4 + 3] === 255 && px[(b.y * w + b.x) * 4] === 0, "the box's corner is the ground's black: the same black, so it is not seen");
  const g = RIG.glass;
  for (const [got, want] of [[x0, g.x], [x1 + 1, g.x + g.w], [y0, g.y], [y1 + 1, g.y + g.h]]) assert.ok(Math.abs(got! - want!) <= 2.5, `the glass is where the rig says: ${got} for ${want}`);
  assert.ok(Math.abs((x0 + x1 + 1) / 2 - w / 2) <= 1 && Math.abs((y0 + y1 + 1) / 2 - h / 2) <= 1.5, "in the middle: it lands in the middle of the screen");
  assert.ok(Math.abs(g.w * RIG.points / RIG.size - +size[3]!) < 0.5, `the glass is ${size[3]} points across`);
  // (a few pixels of the soft edge, where the lit lip melts into the black, are neither quite)
  assert.ok(red > 300000 && black > 20000 && other < 40, `the visor's red and the ground's black, nothing else (${red} red, ${black} black, ${other} other)`);
});

test("the icon: a deep black head, matt, on a lighter black, opaque for the stores; Android's ground is that black too", () => {
  const icon = read("../../assets/icon.png");
  assert.deepEqual([icon.readUInt32BE(16), icon.readUInt32BE(20), icon[25]], [1024, 1024, 2], "1024 square RGB: the App Store refuses an alpha channel");
  const ground = generator().match(/export const GROUND = "(#[0-9A-F]{6})"/)?.[1];
  assert.ok(ground && ground !== "#000000", "the icon's ground is a black lighter than the head");
  const c = config();
  const adaptive = c.slice(c.indexOf("adaptiveIcon:"), c.indexOf("}", c.indexOf("adaptiveIcon:")));
  assert.match(adaptive, new RegExp(`backgroundColor: "${ground}"`));
  for (const f of ["adaptive-icon.png", "adaptive-icon-background.png", "adaptive-icon-monochrome.png"]) {
    const png = read(`../../assets/${f}`);
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1024, 1024], f);
  }
  // DEEP BLACK: the light on the head is highlights over the black, never a haze that lightens it. Of the head (every
  // pixel that is neither the ground nor the visor's red), nearly all is black itself, and the highlight is small.
  const { w, h, px } = rgba(icon);
  const gr = [1, 3, 5].map((i) => parseInt(ground.slice(i, i + 2), 16));
  let head = 0, black = 0, lit = 0;
  for (let i = 0; i < w * h * 4; i += 4) {
    const [r, g, b] = [px[i]!, px[i + 1]!, px[i + 2]!];
    if (r > g + 8) continue;                                                      // the visor
    if (Math.abs(r - gr[0]!) <= 3 && Math.abs(g - gr[1]!) <= 3 && Math.abs(b - gr[2]!) <= 3) continue;   // the ground
    head++;
    if (Math.max(r, g, b) <= 6) black++;
    // no reflection on the face: nothing on the head is even a mid grey
    if (Math.min(r, g, b) >= 45) lit++;
  }
  assert.ok(head > 300000, `the head is most of the icon (${head} px)`);
  assert.ok(black / head > 0.8, `${(100 * black / head).toFixed(1)}% of the head is black itself`);
  assert.ok(lit / head < 0.002, `no white reflection on the face: matt, deep black (${lit} px lit)`);
});

test("the beats: the build's own, the server's where it set them, and never past their bounds", () => {
  assert.deepEqual(beatTimes({}), BEATS);
  assert.deepEqual(beatTimes({ holdMs: 200, moveMs: 900.4, openMs: 0 }), { holdMs: 200, moveMs: 900, openMs: 0 });
  assert.deepEqual(beatTimes({ holdMs: -50, moveMs: 1e9, openMs: NaN }), { holdMs: 0, moveMs: BEAT_MAX_MS, openMs: BEATS.openMs });
  const most = beatTimes({ holdMs: 1e9, moveMs: 1e9, openMs: 1e9 });
  assert.ok(firstMs(most) + most.openMs + BLACK_MS < 7000, "always inside the cap's default");
  assert.equal(firstMs(BEATS), BEATS.holdMs + BEATS.moveMs, "a cold start shows the hold and one pass of the light");
  assert.ok(BEATS.moveMs >= SWAY_MIN_MS);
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
  assert.equal(k.inputRange[k.inputRange.length - 1], 1, what);
  for (let i = 1; i < k.inputRange.length; i++) assert.ok(k.inputRange[i]! > k.inputRange[i - 1]!, `${what}: inputs go up`);
  for (const v of k.outputRange) assert.ok(Number.isFinite(v), `${what}: ${v}`);
}

test("the sway: from where the splash has the light, across and back, eased at both ends, a loop with no step in it", () => {
  for (const n of [48, 4, 1, 200]) {
    const k = swayKeys(n);
    wellFormed(k, `sway ${n}`);
    assert.equal(k.outputRange[0], 0, "it starts where the splash has the light");
    assert.equal(k.outputRange[k.outputRange.length - 1], 0, "and ends there exactly: the loop's jump back is no jump");
  }
  const k = swayKeys();
  assert.ok(Math.abs(at(k, 0.5) - 1) < 1e-9, "the far side at the half");
  const steps = k.outputRange.slice(1).map((v, i) => v - k.outputRange[i]!);
  steps.forEach((d, i) => assert.ok(i < steps.length / 2 ? d > 0 : d < 0, "across, then back, never a wobble"));
  const top = Math.max(...steps.map(Math.abs));
  assert.ok(Math.abs(steps[0]!) < top / 5 && Math.abs(steps[steps.length / 2 - 1]!) < top / 5 && Math.abs(steps[steps.length - 1]!) < top / 5, "slow at each end, where it turns");
  // Linear between keys, it is the cosine to within a hair: no facet shows.
  for (let u = 0; u <= 1; u += 0.001) assert.ok(Math.abs(at(k, u) - (1 - Math.cos(2 * Math.PI * u)) / 2) < 0.0025);
  // A little: about a tenth of the glass, and the light's image still covers its own streaks' way.
  assert.ok(RIG.sway.by / RIG.glass.w > 0.05 && RIG.sway.by / RIG.glass.w < 0.2, "the light moves a little");
});

test("the opening: the glasses dissolve into the black, eased at both ends, and the black stands only a beat", () => {
  const k = openKeys();
  assert.deepEqual(Object.keys(k), ["out"], "nothing grows and no colour comes: the glasses go, that is all");
  wellFormed(k.out, "out");
  assert.deepEqual([at(k.out, 0), at(k.out, 1)], [1, 0]);
  const o = k.out.outputRange, d = o.slice(1).map((v, i) => o[i]! - v), top = Math.max(...d);
  d.forEach((v) => assert.ok(v >= -1e-12, "only ever fainter"));
  assert.ok(d[0]! < top / 8 && d[d.length - 1]! < top / 8, "it starts from rest and lands softly");
  assert.ok(Math.abs(at(k.out, 0.5) - 0.5) < 1e-9, "half gone half-way");
  assert.ok(BLACK_MS > 0 && BLACK_MS <= 250, "a beat of black, not a wait");
  // The frame is black well past the glass on every side: no line of the paint under it at its edge.
  for (const d of [RIG.glass.x - RIG.box.x, RIG.glass.y - RIG.box.y, RIG.box.x + RIG.box.w - RIG.glass.x - RIG.glass.w, RIG.box.y + RIG.box.h - RIG.glass.y - RIG.glass.h]) assert.ok(d >= 6, `${d} px of frame`);
});

test("the look is the server's: every field held to its bounds, the build's wherever it says nothing usable", () => {
  const build = RIG as unknown as Rig;
  const own = readLook(null, build);
  assert.deepEqual(own, { art: null, rig: { ...build, box: { ...build.box }, light: { ...build.light }, glass: { ...build.glass }, sway: { ...build.sway } },
    opening: "dissolve", breath: LOOK_KNOB.breath, blackMs: LOOK_KNOB.blackMs, enterMs: LOOK_KNOB.enterMs, off: false });
  assert.deepEqual(readLook(LOOK_KNOB, build), own, "the knob's own fallback is the build's launch");
  assert.equal(LOOK_KNOB.breath, BREATH);
  assert.equal(LOOK_KNOB.blackMs, BLACK_MS);
  const theirs = readLook({ opening: "fade", breath: 1.05, blackMs: 300, enterMs: 0, off: true, sway: { by: 40, from: 10 } }, build);
  assert.deepEqual([theirs.opening, theirs.breath, theirs.blackMs, theirs.enterMs, theirs.off, theirs.rig.sway.by, theirs.rig.sway.from], ["fade", 1.05, 300, 0, true, 40, 10]);
  const wild = readLook({ opening: "explode", breath: 9, blackMs: -5, enterMs: 1e9, off: "yes", sway: { by: NaN } }, build);
  assert.deepEqual([wild.opening, wild.breath, wild.blackMs, wild.enterMs, wild.off, wild.rig.sway.by], ["dissolve", LOOK_KNOB.breath, LOOK_KNOB.blackMs, LOOK_KNOB.enterMs, false, build.sway.by]);
  for (const junk of [undefined, 3, "x", [], { art: 5, rig: "no" }]) assert.deepEqual(readLook(junk, build), own, JSON.stringify(junk));
  // Art only whole, and only with a whole rig of its own: the build's geometry never draws the server's pictures.
  const art = { glass: "https://cdn.example.com/a/glass.png", light: "/v1/launch/art/streaks.png", frame: "https://cdn.example.com/a/frame.png" };
  const rig = { ...build, size: 600, points: 200 };
  assert.equal(readLook({ art }, build).art, null, "no rig: no art");
  assert.equal(readLook({ art: { ...art, frame: "" }, rig }, build).art, null, "two of three: no art");
  const drawn = readLook({ art, rig }, build);
  assert.deepEqual(drawn.art, art);
  assert.equal(drawn.rig.size, 600);
  assert.equal(rigOf({ ...rig, box: { x: 0, y: 0, w: 0, h: 10 } }), null, "a box with no width is no rig");
  assert.equal(rigOf({ ...rig, sway: undefined }), null);
  // URLs: https or our own path; nothing else is fetched.
  for (const ok of ["https://a.b/c.png", "/v1/x.png"]) assert.equal(artUrl(ok), ok);
  for (const bad of ["http://a.b/c.png", "file:///etc/passwd", "//evil.com/x.png", "https://a.b", "javascript:alert(1)", "/a b.png", "", "/" + "x".repeat(600), 7]) assert.equal(artUrl(bad), null, String(bad));
  // Kept by URL: the same URL the same file, another URL another; and only a PNG, not too big.
  assert.equal(artFile(art.glass), artFile(art.glass));
  assert.notEqual(artFile(art.glass), artFile(art.frame));
  assert.match(artFile(art.glass), /^launch-[0-9a-f]{13}\.png$/);
  assert.ok(isPng(new Uint8Array(read("../../assets/launch/frame.png"))));
  assert.ok(!isPng(new TextEncoder().encode("<html>not found</html>")));
  assert.ok(ART_MAX_BYTES >= 1024 * 1024 && ART_MAX_BYTES <= 8 * 1024 * 1024);
});

test("the curtain draws the server's look, from the phone, and falls back to the build's", () => {
  const src = curtain();
  assert.match(src, /readLook\(obj\("app\.splash\.look", LOOK_KNOB\), RIG as unknown as Rig\)/, "the look is the knob, read through readLook");
  assert.match(src, /const art = artNow\(look\);/, "the server's art only when every image is on the phone");
  assert.match(src, /onError=\{onFail\}/, "an image that will not draw puts the build's back");
  assert.match(src, /void fetchArt\(/, "the next launch's art is fetched after this one");
  assert.match(src, /Platform\.OS === "ios" && !drawn\.theirs \? 1 : 0/, "the server's art fades in: the native splash cannot have it");
  assert.match(src, /look\.opening === "cut"/);
  assert.match(src, /if \(drawnNow\.current\.look\.off\) \{ hideNativeSplash\(\);/, "off: the native splash goes when the app is ready, nothing more");
  const art = read("./launchArt.ts").toString();
  assert.match(art, /isPng\(await got\.bytes\(\)\)/, "only a PNG is kept");
  assert.match(art, /got\.size <= ART_MAX_BYTES/);
  assert.match(art, /Paths\.document/, "kept where the system does not clear it");
});

test("what it opens onto: a plain opaque colour that is not as dark as the launch itself; else a fade", () => {
  assert.equal(opensOnto("#FFFFFF"), "#FFFFFF");
  assert.equal(opensOnto(" #fff "), "#FFFFFF");
  assert.equal(opensOnto("#f3ede2ff"), "#F3EDE2");
  assert.equal(opensOnto("#abcf"), "#AABBCC");
  for (const dark of ["#000000", "#000", "#0B0B0B", "#1F1F1F"]) assert.equal(opensOnto(dark), null, `${dark}: as dark as the launch, nothing to open onto`);
  assert.equal(opensOnto(`#${DARK.toString(16).repeat(3)}`), `#${DARK.toString(16).repeat(3).toUpperCase()}`);
  for (const no of [undefined, null, 7, "", "white", "transparent", "rgba(255,255,255,1)", "#ffffff80", "#fffffff", "#ffff0", "$color.bg"]) assert.equal(opensOnto(no), null, String(no));
});

test("the first screen's ground: its own where it says one, through its theme's names, else its theme's", () => {
  const app = { color: { bg: "#000000", paper: "#F6F1E7" } };
  assert.equal(groundOf({ root: { type: "Screen", style: { backgroundColor: "#FFFFFF" } } }, app), "#FFFFFF");
  assert.equal(groundOf({ root: { type: "Screen", style: { background: "$color.paper" } } }, app), "#F6F1E7");
  assert.equal(groundOf({ root: { type: "Screen", style: { padding: 4 } } }, app), "#000000", "a Screen that names none has the theme's");
  assert.equal(groundOf({ root: { type: "Screen" }, theme: { color: { bg: "#FBF3EA" } } }, app), "#FBF3EA", "the screen's own theme over the app's");
  // the Screen inside a wrapper, found; a deeper node's colour is not the screen's
  assert.equal(groundOf({ root: { type: "Stack", children: [{ type: "Text", style: { backgroundColor: "#FF0000" } }, { type: "Screen", style: { backgroundColor: "#F3EDE2" } }] } }, app), "#F3EDE2");
  assert.equal(groundOf({ root: { type: "Stack", style: { backgroundColor: "#101010" }, children: [{ type: "Screen", style: { backgroundColor: "#F3EDE2" } }] } }, app), "#101010", "a painted wrapper is the ground");
  // not told: no screen, a ground decided by a condition, a name the theme does not have
  assert.equal(groundOf(null, app), undefined);
  assert.equal(groundOf({}, app), undefined);
  assert.equal(groundOf({ root: { type: "Screen", style: { backgroundColor: { truthy: "x", then: "#fff", else: "#000" } } } }, app), undefined);
  assert.equal(groundOf({ root: { type: "Screen", style: { backgroundColor: "$color.nope" } } }, app), undefined);
  assert.equal(groundOf({ root: { type: "Screen" } }, null), undefined);
  // and whatever it finds goes through opensOnto before anything is drawn in it
  assert.equal(opensOnto(groundOf({ root: { type: "Screen" } }, app)), null, "the app's black ground: a fade");
});

test("the parts fit the picture: the glass's paint and its frame one box, the light inside the picture's height", () => {
  const size = (p: string) => { const b = read(`../../assets/launch/${p}`); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
  assert.deepEqual(size("glass.png"), [RIG.box.w, RIG.box.h]);
  assert.deepEqual(size("frame.png"), [RIG.box.w, RIG.box.h]);
  assert.deepEqual(size("streaks.png"), [RIG.light.w, RIG.light.h]);
  const g = RIG.glass, b = RIG.box, l = RIG.light;
  assert.ok(b.x <= g.x && b.y <= g.y && b.x + b.w >= g.x + g.w && b.y + b.h >= g.y + g.h, "the box holds the glass");
  assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.w <= RIG.size && b.y + b.h <= RIG.size, "inside the picture");
  assert.ok(g.rBottom <= g.h / 2 && g.rTop < g.rBottom, "the shape it opens through: its corners fit it");
  assert.ok(l.y <= b.y && l.y + l.h >= b.y + b.h, "the light covers the box from its top to its bottom");
  for (const f of ["glass.png", "streaks.png", "frame.png"]) assert.ok(curtain().includes(`require("../../assets/launch/${f}")`), `the curtain draws ${f}`);
  assert.deepEqual(fs.readdirSync(new URL("../../assets/launch/", import.meta.url)).sort(), ["blank.png", "frame.png", "glass.png", "splash.png", "streaks.png"], "and nothing else ships");
  // The frame is the ground's black and nothing else: it is what is outside the glass.
  const frame = rgba(read("../../assets/launch/frame.png"));
  let solid = 0;
  for (let i = 0; i < frame.px.length; i += 4) {
    if (frame.px[i + 3]) assert.deepEqual([frame.px[i], frame.px[i + 1], frame.px[i + 2]], [0, 0, 0], "black");
    if (frame.px[i + 3] === 255) solid++;
  }
  assert.ok(solid > 20000 && solid < frame.w * frame.h * 0.2, `the corners, and the glass cut out (${solid} px solid)`);
});

test("the curtain's parts, at rest on the black, are the native splash on the black: paint, light, frame", () => {
  const want = rgba(read("../../assets/launch/splash.png")), W = want.w, H = want.h;
  const o = new Float64Array(W * H * 3);   // the ground: black
  // source over, at a whole-px offset, inside `clip`
  const over = (p: string, bx: number, by: number, clip: { x: number; y: number; w: number; h: number }) => {
    const src = rgba(read(`../../assets/launch/${p}`));
    for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) {
      const X = bx + x, Y = by + y, s = (y * src.w + x) * 4, a = src.px[s + 3]! / 255;
      if (!a || X < clip.x || X >= clip.x + clip.w || Y < clip.y || Y >= clip.y + clip.h) continue;
      for (let c = 0; c < 3; c++) o[(Y * W + X) * 3 + c] = src.px[s + c]! * a + o[(Y * W + X) * 3 + c]! * (1 - a);
    }
  };
  assert.ok(Number.isInteger(RIG.sway.from), "the light starts a whole number of px off: the two pictures can be the same");
  const b = RIG.box;
  over("glass.png", b.x, b.y, b);
  over("streaks.png", RIG.light.x + RIG.sway.from, RIG.light.y, b);
  over("frame.png", b.x, b.y, b);
  let off = 0, worst = 0;
  for (let i = 0; i < W * H; i++) {
    const a = want.px[i * 4 + 3]! / 255;
    const d = Math.max(...[0, 1, 2].map((c) => Math.abs(o[i * 3 + c]! - want.px[i * 4 + c]! * a)));
    worst = Math.max(worst, d);
    if (d > 8) off++;
  }
  // The same three layers, so the same picture, but for the soft edge of the glass's round corners: the picture and
  // the frame are two renderings of one curve, and they land up to a sixth of a pixel apart (of a picture four pixels
  // to the point). A few hundred edge pixels of 1.4 million, none by more than a tenth of the way to white.
  assert.ok(off < 500 && worst < 40, `${off} pixels differ (worst by ${worst.toFixed(1)})`);
});

test("the curtain: on the native driver, the light in a loop, the opening a dissolve and then gone at once, Reduce Motion still", () => {
  const src = curtain();
  const body = src.slice(src.indexOf("function Curtain()"), src.indexOf("export default class"));
  assert.equal(body.match(/useNativeDriver: true/g)?.length, 3, "the glasses coming in, the sway and the opening");
  assert.doesNotMatch(src, /useNativeDriver: false/);
  assert.doesNotMatch(src, /interpolate(<\w+>)?\(\{[^}]*easing/, "the native driver throws on an easing inside an interpolation");
  assert.match(body, /Animated\.loop\(Animated\.timing\(sway, \{ toValue: 1, duration: 2 \* beats\.moveMs, easing: Easing\.linear, useNativeDriver: true \}\)\)/, "one linear run, looped: a native loop cannot hold a sequence");
  assert.doesNotMatch(body, /Animated\.loop\(\s*Animated\.sequence/);
  assert.match(body, /isReduceMotionEnabled\(\)[\s\S]{0,120}setStill\(true\)/, "Reduce Motion: nothing sways");
  assert.match(src, /const PARTS = Object\.keys\(BUILD_ART\)\.length/, "the native splash goes once every part is in");
  assert.equal((src.match(/onLoad=\{onPart\}/g)?.length ?? 0) + (src.match(/onLoad=\{part\}/g)?.length ?? 0), 3, "the glass, the light and the frame say when they are in");
  assert.equal(src.match(/fadeDuration=\{0\}/g)?.length, 3, "and are there at once: Android would fade each in on its own");
  const glasses = src.slice(src.indexOf("function Glasses("), src.indexOf("export function LaunchWait"));
  assert.ok(glasses.indexOf("src.glass") < glasses.indexOf("src.light") && glasses.indexOf("src.light") < glasses.indexOf("src.frame"), "the paint, the light over it, the frame over both");
  // Every image has its own width and height: one placed only by its edges is drawn at its pixel size on a phone.
  assert.equal(glasses.match(/<(Animated\.)?Image\b/g)?.length, 3);
  assert.doesNotMatch(glasses, /<(Animated\.)?Image[^>]*styles\.fill/, "no image is sized by top/left/right/bottom alone");
  assert.equal(glasses.match(/resizeMode="stretch"/g)?.length, 3, "and each fills exactly the box it is given");
  assert.match(glasses, /const whole = \{ position: "absolute" as const, left: 0, top: 0, width: w, height: h \}/);
  assert.doesNotMatch(glasses, /[bB]order\w*Radius/, "the glass's shape is the frame's: no rounded clip, which Android would leave jagged");
  // The opening: the glasses' opacity and nothing else; then a beat of black and the curtain is gone at once, not faded.
  assert.match(body, /opacity: fades \? 1 : play\.out, transform: still \? \[\] : \[\{ scale: play\.breath \}\]/, "dissolve: the glasses go");
  assert.match(body, /styles\.ground, fades \? \{ opacity: play\.out \} : null/, "fade: the whole curtain goes");
  assert.match(body, /const after = look\.opening === "dissolve" \? look\.blackMs : 0;/, "the beat of black only after a dissolve");
  assert.match(body, /Animated\.timing\(open, \{ toValue: 1, duration: beats\.openMs, easing: Easing\.linear, useNativeDriver: true \}\)\.start\(\(\{ finished \}\) => \{ if \(finished\) later\(gone, after\); \}\)/);
  assert.doesNotMatch(src, /tintColor|bloom|play\.(grow|wash|spread|fill)|launchOnto/i);
  assert.doesNotMatch(body, /opacity: fade\b(?!s)/, "no fade of its own: the look says how it goes");
  // It can never stay up: the cap lifts it, and a going that never reports its end is ended.
  assert.match(body, /later\(\(\) => \{ life\.ready = true; liftLaunch\(\); go\(\); \}, capMs\)/);
  assert.match(body, /later\(gone, beats\.openMs \+ after \+ 600\)/);
});

test("the boot view is the launch standing still, and brings the curtain back for its wait", () => {
  const src = curtain();
  const wait = src.slice(src.indexOf("export function LaunchWait"), src.indexOf("function Curtain()"));
  assert.match(wait, /raiseLaunch\(\);\s*return \(\) => releaseLaunch\(onto\?\.current\);/);
  assert.match(wait, /styles\.ground[\s\S]*<Glasses view=\{view\} rig=\{drawn\.look\.rig\} src=\{drawn\.src\} light=\{restOf\(drawn\.look\.rig\)\}/, "the glasses on the launch's black, the light where the splash has it");
  assert.match(src, /ground: \{ \.\.\.fill, backgroundColor: GROUND \}/);
  const app = read("../sdui/SduiApp.tsx").toString();
  assert.match(app, /launchOnto\.current = groundOf\(shown \?\? screen, boot\?\.theme\);/);
  assert.match(app, /return <LaunchWait onto=\{launchOnto\} \/>;/);
  assert.match(read("../sdui/shell/hooks/useSplashGate.ts").toString(), /liftLaunch\(groundOf\(screen, boot\?\.theme\)\);/, "the cold start's lift says what it opens onto");
});

test("up and down: the lift is once and says what it opens onto; it comes up again only for a later wait", () => {
  let calls = 0;
  const off = watchLaunch(() => { calls++; });
  let never = 0;
  watchLaunch(() => { never++; })();          // unsubscribed
  assert.deepEqual([isUp(), isUpAgain(), launchOnto()], [true, false, null], "up from the first render");
  raiseLaunch();
  assert.equal(calls, 0, "raising what is up is nothing");
  // The boot view going at a cold start is not the lift: that is the splash gate's.
  releaseLaunch("#FFFFFF");
  assert.deepEqual([isUp(), calls], [true, 0]);
  liftLaunch("#ffffff");
  liftLaunch("#F3EDE2");
  assert.deepEqual([isUp(), calls, launchOnto()], [false, 1, "#FFFFFF"], "once, onto what the first lift said");
  releaseLaunch("#F3EDE2");
  assert.equal(calls, 1, "a release with the curtain down is nothing");
  // A later wait: up again, and the release opens it.
  raiseLaunch();
  assert.deepEqual([isUp(), isUpAgain(), calls], [true, true, 2]);
  releaseLaunch("#000000");
  assert.deepEqual([isUp(), isUpAgain(), calls, launchOnto()], [false, false, 3, null], "onto black: a fade");
  raiseLaunch();
  liftLaunch();
  assert.deepEqual([isUp(), calls, launchOnto()], [false, 5, null], "a lift with no colour (the cap, an error): a fade");
  off();
  raiseLaunch();
  liftLaunch("#FFFFFF");
  assert.deepEqual([calls, never], [5, 0]);
});

test("the curtain draws behind a boundary of its own: a throw there costs the launch, not the app", () => {
  const src = curtain();
  assert.match(src, /export default class LaunchCurtain extends Component/);
  assert.match(src, /getDerivedStateFromError/);
  assert.match(src, /componentDidCatch[\s\S]{0,400}liftLaunch\(\)/);
});
