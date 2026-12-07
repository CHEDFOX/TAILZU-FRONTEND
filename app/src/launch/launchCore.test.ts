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
  DARK, GROUND, LAUNCH_FORMAT, SAMPLES, groundOf, isUp, isUpAgain, launchOnto, liftLaunch, opensOnto, raiseLaunch, releaseLaunch, watchLaunch,
  ART_MAX_BYTES, artFile, artUrl, compileMotion, isPng, placeIn, readLook, rigOf, type Keys, type Rig,
} from "./launchCore.ts";
import { RIG } from "./launchRig.ts";
import { LAUNCH_STARTER } from "./launchStarter.ts";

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

// A field's value at u (0 to 1 through its phase), as Animated.interpolate reads its keys.
const keyAt = (k: Keys, u: number): number => {
  const x = k.inputRange, y = k.outputRange;
  if (u <= x[0]!) return y[0]!;
  for (let i = 1; i < x.length; i++) if (u <= x[i]!) return y[i - 1]! + ((y[i]! - y[i - 1]!) * (u - x[i - 1]!)) / (x[i]! - x[i - 1]!);
  return y[y.length - 1]!;
};
const build = RIG as unknown as Rig;
const starter = LAUNCH_STARTER as Record<string, any>;

test("the motion is the server's: the build carries the server's file, byte for byte, as its own copy", () => {
  let file: unknown;
  try { file = JSON.parse(read("../../../../TAILZU-BACKEND/shared/launch/glasses.json").toString()); } catch { return; }   // the backend's repo is not beside this one
  assert.deepEqual(LAUNCH_STARTER, file, "launchStarter.ts is shared/launch/glasses.json: copy it after changing the server's");
});

test("the build's copy plays the launch as designed: the light swaying from where the splash has it, the glasses dissolving", () => {
  const m = compileMotion(LAUNCH_STARTER);
  assert.equal(starter.format, LAUNCH_FORMAT);
  // The wait: at its start, the picture the native splash shows (the light RIG.sway.from px off, size 1, all there).
  assert.equal(keyAt(m.wait.light, 0), RIG.sway!.from, "the light starts where splash.png has it");
  assert.equal(keyAt(m.wait.scale, 0), 1);
  assert.equal(keyAt(m.wait.shown, 0), 1);
  // A loop with no step in it: every field ends where it starts.
  for (const k of [m.wait.light, m.wait.scale, m.wait.shown]) assert.ok(Math.abs(keyAt(k, 1) - keyAt(k, 0)) < 1e-9);
  assert.ok(Math.abs(keyAt(m.wait.light, 0.5) - (RIG.sway!.from + RIG.sway!.by)) < 1e-9, "across to the far side half-way");
  assert.ok(keyAt(m.wait.scale, 0.5) > 1 && keyAt(m.wait.scale, 0.5) < 1.05, "and breathing toward you, barely");
  assert.equal(m.wait.light.inputRange.length, SAMPLES + 1);
  // The opening: the glasses go, eased at both ends; the curtain itself stays until its black is over.
  assert.deepEqual([keyAt(m.open.shown, 0), keyAt(m.open.shown, 1), keyAt(m.open.curtain, 1), keyAt(m.open.scale, 0.5), keyAt(m.open.light, 0.5)], [1, 0, 1, 1, 0]);
  const o = m.open.shown.outputRange, d = o.slice(1).map((v, i) => o[i]! - v), top = Math.max(...d);
  assert.ok(d.every((v) => v >= -1e-12) && d[0]! < top / 8 && d[d.length - 1]! < top / 8, "only ever fainter, from rest to rest");
  assert.deepEqual([m.wait.length, m.wait.hold, m.wait.first, m.open.length, m.open.after], [2800, 200, 1600, 700, 120]);
});

test("a launch the app will not play whole is not played: the build's copy is", () => {
  const bad = [
    null, [], { format: 1, wait: starter.wait, open: starter.open },
    { ...starter, wait: { ...starter.wait, light: "nope(t)" } },
    { ...starter, wait: { ...starter.wait, scale: "t +" } },
    { ...starter, wait: { ...starter.wait, length: 5 } },
    { ...starter, open: { ...starter.open, after: -1 } },
    { ...starter, open: { ...starter.open, let: [["t", "1"]] } },
    { ...starter, open: { ...starter.open, shown: "x" } },
  ];
  for (const b of bad) {
    assert.throws(() => compileMotion(b));
    const look = readLook(b, LAUNCH_STARTER, build);
    assert.equal(look.theirs, false, JSON.stringify(b)?.slice(0, 80));
    assert.deepEqual(look.motion, compileMotion(LAUNCH_STARTER));
  }
  // The server's, where it compiles: a cut, a quicker sway, held to its bounds.
  const theirs = readLook({ format: 2, wait: { length: 1000, light: "40*sin(tau*t/L)", scale: 99, shown: "2" }, open: { length: 0, after: 0 }, enterMs: 0 }, LAUNCH_STARTER, build);
  assert.equal(theirs.theirs, true);
  assert.deepEqual([theirs.motion.wait.length, theirs.motion.open.length, theirs.enterMs], [1000, 0, 0]);
  assert.equal(keyAt(theirs.motion.wait.scale, 0.3), 20, "a scale past its bound is held to it");
  assert.equal(keyAt(theirs.motion.wait.shown, 0.3), 1, "an opacity past 1 is 1");
  assert.equal(keyAt(theirs.motion.open.curtain, 0.5), 1, "a field left out is at rest");
  assert.ok(Math.abs(keyAt(theirs.motion.wait.light, 0.25) - 40) < 1e-9);
  // A sample that is not a number is the field's rest: Animated would throw on it.
  assert.equal(keyAt(compileMotion({ wait: { length: 500, light: "1/0 - 1/0" }, open: { length: 0 } }).wait.light, 0.5), 0);
});

test("art and its rig are the server's only whole; anything else is the build's own", () => {
  const art = { glass: "https://cdn.example.com/a/glass.png", light: "/v1/launch/art/streaks-v2.png", frame: "https://cdn.example.com/a/frame.png" };
  const rig = { ...build, size: 600, points: 200 };
  assert.equal(readLook({ ...starter, art }, LAUNCH_STARTER, build).art, null, "no rig: no art");
  assert.equal(readLook({ ...starter, art: { ...art, frame: "" }, rig }, LAUNCH_STARTER, build).art, null, "two of three: no art");
  const drawn = readLook({ ...starter, art, rig, off: true }, LAUNCH_STARTER, build);
  assert.deepEqual([drawn.art, drawn.rig.size, drawn.off], [art, 600, true]);
  assert.equal(readLook(null, LAUNCH_STARTER, build).rig.points, RIG.points);
  assert.equal(rigOf({ ...rig, box: { x: 0, y: 0, w: 0, h: 10 } }), null, "a box with no width is no rig");
  for (const ok of ["https://a.b/c.png", "/v1/x.png"]) assert.equal(artUrl(ok), ok);
  for (const bad of ["http://a.b/c.png", "file:///etc/passwd", "//evil.com/x.png", "https://a.b", "javascript:alert(1)", "/a b.png", "", "/" + "x".repeat(600), 7]) assert.equal(artUrl(bad), null, String(bad));
  assert.equal(artFile(art.glass), artFile(art.glass));
  assert.notEqual(artFile(art.glass), artFile(art.frame));
  assert.match(artFile(art.glass), /^launch-[0-9a-f]{13}\.png$/);
  assert.ok(isPng(new Uint8Array(read("../../assets/launch/frame.png"))));
  assert.ok(!isPng(new TextEncoder().encode("<html>not found</html>")));
  assert.ok(ART_MAX_BYTES >= 1024 * 1024 && ART_MAX_BYTES <= 8 * 1024 * 1024);
});

test("the app holds no motion of its own: the curtain plays what the launch says", () => {
  const src = curtain(), core = read("./launchCore.ts").toString();
  assert.match(src, /readLook\(obj\("app\.splash\.look", \{\}\), LAUNCH_STARTER, RIG as unknown as Rig\)/, "the server's launch, else the build's copy of it");
  assert.doesNotMatch(src + core, /BREATH|BEATS|swayKeys|openKeys|1\.022|holdMs|moveMs|openMs|1 - Math\.cos/, "no number of the motion in the code");
  assert.match(src, /art = artNow\(look\)/, "the server's art only when every image is on the phone");
  assert.match(src, /onError=\{onFail\}/, "an image that will not draw puts the build's back");
  assert.match(src, /void fetchArt\(lookOf\(\)\)/, "the next launch's art is fetched after this one");
  assert.match(src, /Platform\.OS === "ios" && !drawn\.art \? 1 : 0/, "the server's art fades in: the native splash cannot have it");
  assert.match(src, /if \(now\.current\.look\.off\) \{ hideNativeSplash\(\);/, "off: the native splash goes when the app is ready, nothing more");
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

test("the curtain: on the native driver, the wait in a loop, the opening on top of it, Reduce Motion still", () => {
  const src = curtain();
  const body = src.slice(src.indexOf("function Curtain()"), src.indexOf("export default class"));
  assert.equal(body.match(/useNativeDriver: true/g)?.length, 3, "the glasses coming in, the wait and the opening");
  assert.doesNotMatch(src, /useNativeDriver: false/);
  assert.doesNotMatch(src, /interpolate(<\w+>)?\(\{[^}]*easing/, "the native driver throws on an easing inside an interpolation");
  assert.match(body, /Animated\.loop\(Animated\.timing\(wait, \{ toValue: 1, duration: m\.length, easing: Easing\.linear, useNativeDriver: true \}\)\)/, "one linear run, looped: a native loop cannot hold a sequence");
  assert.doesNotMatch(body, /Animated\.loop\(\s*Animated\.sequence/);
  assert.match(body, /isReduceMotionEnabled\(\)[\s\S]{0,120}setStill\(true\)/, "Reduce Motion: nothing moves while it waits");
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
  // Each field through its keys: the wait's on the loop, the opening's on top of it.
  assert.match(body, /styles\.ground, \{ opacity: play\.curtain \}/);
  assert.match(body, /opacity: play\.openShown, transform: \[\{ scale: play\.openScale \}\]/);
  assert.match(body, /opacity: still \? firstOf\(w0\.shown\) : play\.waitShown, transform: \[\{ scale: still \? firstOf\(w0\.scale\) : play\.waitScale \}\]/);
  assert.match(body, /light=\{\[still \? firstOf\(w0\.light\) \* K : play\.waitLight, play\.openLight\]\}/);
  assert.match(body, /Animated\.timing\(open, \{ toValue: 1, duration: o\.length, easing: Easing\.linear, useNativeDriver: true \}\)\.start\(\(\{ finished \}\) => \{ if \(finished\) later\(gone, o\.after\); \}\)/);
  // It can never stay up: the cap lifts it, and a going that never reports its end is ended.
  assert.match(body, /later\(\(\) => \{ life\.ready = true; liftLaunch\(\); go\(\); \}, capMs\)/);
  assert.match(body, /later\(gone, o\.length \+ o\.after \+ 600\)/);
});

test("the boot view is the launch standing still, and brings the curtain back for its wait", () => {
  const src = curtain();
  const wait = src.slice(src.indexOf("export function LaunchWait"), src.indexOf("function Curtain()"));
  assert.match(wait, /raiseLaunch\(\);\s*return \(\) => releaseLaunch\(onto\?\.current\);/);
  assert.match(wait, /styles\.ground[\s\S]*<Glasses view=\{view\} rig=\{drawn\.look\.rig\} src=\{drawn\.src\} light=\{\[firstOf\(w\.light\) \* K\]\}/, "the glasses on the launch's black, as the wait starts them");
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
