// THE VISOR ICON: the bot's head in deep black with its red visor, the face bigger than the picture: on a lighter black
// for the app icon, on white for the splash. The launch turns the splash's white to the head's black, so the head goes
// and only the visor is left (app/src/launch/LaunchCurtain.tsx). So the head is ONE flat black (#000000, no shading, no
// rim round the visor): any other shade in it would show once the ground is black.
//   node gen.mjs [--app <app dir>]
// Writes here (all from outline.d, the head's outline traced from the design, in a 2000 frame; its top made round):
//   face.svg          the head and visor alone, on transparent, in the 2000 frame (the master)
//   icon.svg          1024, the face bigger than the icon on the lighter black: its sides, ears and chin off the edges
//                     and the right antenna off the right before its tip, the left antenna whole (iOS and the stores;
//                     the OS rounds the corners)
//   adaptive-fg.svg   1024, the same face alone on transparent, as big as Android's circle lets the left antenna be whole
//   adaptive-bg.svg   1024, the lighter black
//   mono.svg          1024, Android's themed icon: the whole head in white, the visor cut out of it, smaller
//   splash.svg        1290 x 2796, a phone's screen: the face as big across it as the icon has it and near the bottom, on
//                     transparent (the splash's white is the ground under it), its sides off both edges and the head
//                     going on down past the bottom
//   blank.svg         64, nothing: Android's native splash, which can only be a small centred icon, is its white alone
// and, with --app, the PNGs the app ships: <app>/assets/{icon,adaptive-icon,adaptive-icon-background,
// adaptive-icon-monochrome}.png and <app>/assets/launch/{splash,blank}.png (../blip-icon/kit/png.mjs; icon.png then
// flattened to RGB, as the App Store wants no alpha).
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
const here = path.dirname(new URL(import.meta.url).pathname);
const args = process.argv.slice(2);
const APP = args.includes("--app") ? path.resolve(args[args.indexOf("--app") + 1]) : null;

export const FACE = "#000000";   // the head: the colour the splash's ground turns to (launchCore.ts FACE)
export const GROUND = "#1F1F1F"; // the icon's lighter black (app.config.ts adaptiveIcon.backgroundColor)
const f1 = (v) => (Math.round(v * 10) / 10).toString();

// ---------------------------------------------------------------- the traced outline, and the circle round a shape
const OUTLINE = fs.readFileSync(path.join(here, "outline.d"), "utf8").trim();
/** Points along the outline (absolute M/L/C/Z, as potrace writes it), to find the circle the head fits in. */
function outlinePoints(d) {
  const tok = d.match(/[MLCZ]|-?\d+(?:\.\d+)?/g), pts = [];
  let i = 0, cur = [0, 0], cmd = "";
  const num = () => +tok[i++];
  while (i < tok.length) {
    if (/[MLCZ]/.test(tok[i])) cmd = tok[i++];
    if (cmd === "Z") continue;
    if (cmd === "M" || cmd === "L") { cur = [num(), num()]; pts.push(cur); }
    else if (cmd === "C") {
      const p1 = [num(), num()], p2 = [num(), num()], p3 = [num(), num()], p0 = cur;
      for (let k = 1; k <= 12; k++) {
        const t = k / 12, u = 1 - t;
        pts.push([0, 1].map((j) => u * u * u * p0[j] + 3 * u * u * t * p1[j] + 3 * u * t * t * p2[j] + t * t * t * p3[j]));
      }
      cur = p3;
    }
  }
  return pts;
}
/** The smallest circle round the points whose centre is on the line x = cx (the head's middle, so the head sits
 *  square in every canvas however its feelers reach): the centre walked up or down on the farthest distance. */
function enclose(pts, cx) {
  const far = (y) => Math.max(...pts.map(([px, py]) => Math.hypot(px - cx, py - y)));
  const ys = pts.map((p) => p[1]);
  let y = (Math.min(...ys) + Math.max(...ys)) / 2, r = far(y);
  for (let step = 64; step > 0.05; step /= 2) {
    for (let moved = true; moved;) {
      moved = false;
      for (const d of [step, -step]) { const rn = far(y + d); if (rn < r - 1e-6) { y += d; r = rn; moved = true; } }
    }
  }
  return { c: [cx, y], r };
}

// ---------------------------------------------------------------- the head: its body, its round top, its two antennas
// The traced head was nearly flat across the top. Here the top is round: from the top of one ear over to the other, two
// quarter ellipses meeting at DOME_TOP, as wide as before and higher in the middle. The antennas are EXACTLY as drawn
// (no turn, no stretch, not moved across), each lifted with the top of the head so its foot is sunk into it again.
const CX = 1000.5;             // the head's middle (and the visor's): every picture is centred on it
export const DOME_TOP = 440;   // the top of the head in the 2000 frame (the traced top was at 533)
const SEG = (() => { const tok = OUTLINE.match(/[MLCZ]|-?\d+(?:\.\d+)?/g), seg = []; let i = 0, cmd = "";
  while (i < tok.length) { if (/[MLCZ]/.test(tok[i])) cmd = tok[i++]; if (cmd === "Z") continue;
    const n = cmd === "C" ? 6 : 2, v = tok.slice(i, i + n).map(Number); i += n; seg.push({ cmd, v, end: v.slice(-2) }); }
  return seg; })();
const nearest = (p) => SEG.reduce((b, s, k) => (Math.hypot(s.end[0] - p[0], s.end[1] - p[1]) < Math.hypot(SEG[b].end[0] - p[0], SEG[b].end[1] - p[1]) ? k : b), 0);
// Each antenna is the stretch of outline between two points on the top of the head, either side of its foot.
const ANT = { R: [nearest([1357, 584]), nearest([1289, 560])], L: [nearest([718, 558]), nearest([645, 584])] };
// Where the top of the head meets each ear.
const EAR = { R: nearest([1716.6, 1035.7]), L: nearest([284, 1048.5]) };
const segD = (s, f = (p) => p) => { const out = []; for (let j = 0; j < s.v.length; j += 2) out.push(...f([s.v[j], s.v[j + 1]])); return s.cmd + out.map(f1).join(" "); };
/** The head without its antennas: the traced chin, cheeks and ears, and the round top from one ear over to the other. */
const bodyD = (() => {
  const [rx, ry] = SEG[EAR.R].end, [lx, ly] = SEG[EAR.L].end, t = DOME_TOP, k = 0.5523;   // k: a quarter ellipse as one cubic
  const dome = `C${f1(rx)} ${f1(ry - (ry - t) * k)} ${f1(CX + (rx - CX) * k)} ${t} ${CX} ${t}` +
    `C${f1(CX - (CX - lx) * k)} ${t} ${f1(lx)} ${f1(ly - (ly - t) * k)} ${f1(lx)} ${f1(ly)}`;
  return SEG.slice(0, EAR.R + 1).map((s) => segD(s)).join("") + dome + SEG.slice(EAR.L + 1).map((s) => segD(s)).join("") + "Z";
})();
/** The top of the head at x (the ellipse it is drawn as). */
const domeAt = (x) => { const [ex, ey] = SEG[x >= CX ? EAR.R : EAR.L].end, u = Math.min(1, Math.abs(x - CX) / Math.abs(ex - CX));
  return ey - (ey - DOME_TOP) * Math.sqrt(1 - u * u); };
/** How far each antenna moves: straight up with the top of the head, so the higher end of its foot is 6 inside it. */
const LIFT = Object.fromEntries(Object.entries(ANT).map(([w, [a, b]]) => [w, [0, Math.max(...[SEG[a].end, SEG[b].end].map((p) => domeAt(p[0]) + 6 - p[1]))]]));
/** One antenna on its own, closed across its foot, where it stands. */
const antennaD = (w) => { const [a, b] = ANT[w], [dx, dy] = LIFT[w], f = ([x, y]) => [x + dx, y + dy];
  let d = `M${f(SEG[a].end).map(f1).join(" ")}`; for (let k = a + 1; k <= b; k++) d += segD(SEG[k], f); return d + "Z"; };
const sampled = (segs, start) => { const pts = []; let cur = start;
  for (const s of segs) { if (s.cmd === "C") { const v = s.v; for (let k = 1; k <= 16; k++) { const t = k / 16, u = 1 - t; pts.push([0, 1].map((j) => u * u * u * cur[j] + 3 * u * u * t * v[j] + 3 * u * t * t * v[2 + j] + t * t * t * v[4 + j])); } } else pts.push(s.end); cur = s.end; }
  return pts; };
/** Every point along each antenna, where it stands. */
const ANT_PTS = Object.fromEntries(Object.entries(ANT).map(([w, [a, b]]) => [w, sampled(SEG.slice(a + 1, b + 1), SEG[a].end).map(([x, y]) => [x + LIFT[w][0], y + LIFT[w][1]])]));
const antTop = Math.min(...[...ANT_PTS.R, ...ANT_PTS.L].map((p) => p[1]));
/** The head, all one colour. */
const head = (fill) => `<g fill="${fill}"><path d="${bodyD}"/><path d="${antennaD("R")}"/><path d="${antennaD("L")}"/></g>`;
/** The smallest circle round the whole head, centred across (the themed icon is sized by it). */
const RING = enclose([...outlinePoints(bodyD), ...ANT_PTS.R, ...ANT_PTS.L], CX);

// ---------------------------------------------------------------- the visor: drawn, measured from the design
// Its glass, made symmetric about the head's middle: square-ish top corners, straight sides, deep round bottom corners.
const V = { cx: CX, hw: 520.5, top: 904, side: 1108, bottom: 1300, rTop: 34, rx: 180, ry: 192 };
const visorD = (() => {
  const l = V.cx - V.hw, r = V.cx + V.hw, k = 0.5523;   // k: a quarter ellipse as one cubic
  return `M${f1(l)} ${V.top + V.rTop}` +
    `C${f1(l)} ${f1(V.top + V.rTop * (1 - k))} ${f1(l + V.rTop * (1 - k))} ${V.top} ${f1(l + V.rTop)} ${V.top}` +
    `H${f1(r - V.rTop)}` +
    `C${f1(r - V.rTop * (1 - k))} ${V.top} ${f1(r)} ${f1(V.top + V.rTop * (1 - k))} ${f1(r)} ${V.top + V.rTop}` +
    `V${V.side}` +
    `C${f1(r)} ${f1(V.side + V.ry * k)} ${f1(r - V.rx * (1 - k))} ${V.bottom} ${f1(r - V.rx)} ${V.bottom}` +
    `H${f1(l + V.rx)}` +
    `C${f1(l + V.rx * (1 - k))} ${V.bottom} ${f1(l)} ${f1(V.side + V.ry * k)} ${f1(l)} ${V.side}Z`;
})();
// Two light streaks across the glass, slanting the same way (22 degrees off upright), the left one broad and soft,
// the right one narrow; centred where the design has them on the row y = 1100.
const SLANT = -22, STREAKS = [{ x: 700, w: 230, a: 0.26 }, { x: 1088, w: 86, a: 0.24 }];

/** The glass's paints, every id prefixed `p`, so several faces can sit in one page. */
const paints = (p) => `<defs>` +
  `<clipPath id="${p}glass"><path d="${visorD}"/></clipPath>` +
  `<linearGradient id="${p}red" x1="0" x2="0" y1="${V.top}" y2="${V.bottom}" gradientUnits="userSpaceOnUse">` +
  `<stop offset="0" stop-color="#5A161C"/><stop offset=".12" stop-color="#53141A"/><stop offset=".5" stop-color="#430E13"/><stop offset="1" stop-color="#4C1215"/></linearGradient>` +
  `<radialGradient id="${p}glow" cx="${V.cx}" cy="${V.bottom}" r="560" gradientTransform="translate(0 ${V.bottom}) scale(1 .55) translate(0 -${V.bottom})" gradientUnits="userSpaceOnUse">` +
  `<stop offset="0" stop-color="#7A2226" stop-opacity=".55"/><stop offset="1" stop-color="#7A2226" stop-opacity="0"/></radialGradient>` +
  `<linearGradient id="${p}sides" x1="${V.cx - V.hw}" x2="${V.cx + V.hw}" y1="0" y2="0" gradientUnits="userSpaceOnUse">` +
  `<stop offset="0" stop-color="#000" stop-opacity=".22"/><stop offset=".28" stop-color="#000" stop-opacity="0"/><stop offset=".72" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".22"/></linearGradient>` +
  `<linearGradient id="${p}lip" x1="0" x2="0" y1="${V.top}" y2="${V.side}" gradientUnits="userSpaceOnUse">` +
  `<stop offset="0" stop-color="#C46A70" stop-opacity=".75"/><stop offset=".12" stop-color="#C46A70" stop-opacity=".2"/><stop offset=".5" stop-color="#C46A70" stop-opacity="0"/></linearGradient>` +
  STREAKS.map((t, i) => `<linearGradient id="${p}st${i}" x1="0" x2="1" y1="0" y2="0">` +
    `<stop offset="0" stop-color="#FFC8CC" stop-opacity="0"/><stop offset=".48" stop-color="#FFC8CC" stop-opacity="${t.a}"/>` +
    `<stop offset=".56" stop-color="#FFC8CC" stop-opacity="${t.a * 0.85}"/><stop offset="1" stop-color="#FFC8CC" stop-opacity="0"/></linearGradient>`).join("") +
  `</defs>`;
/** The light across the glass alone, not clipped to it: two streaks slanting the same way. */
const STREAK_Y = [860, 1340];
const streaks = (p) => `<g transform="translate(0 1100) skewX(${SLANT}) translate(0 -1100)">` +
  STREAKS.map((t, i) => `<rect x="${t.x - t.w / 2}" y="${STREAK_Y[0]}" width="${t.w}" height="${STREAK_Y[1] - STREAK_Y[0]}" fill="url(#${p}st${i})"/>`).join("") + `</g>`;

/** The head and visor in the 2000 frame; `p` prefixes every id. Without `antennas` the head has none, and without
 *  `streaks` the glass has no light across it: the launch moves those on their own. */
function face(p, { antennas = true, streaks: lit = true } = {}) {
  return paints(p) +
    (antennas ? head(FACE) : `<path d="${bodyD}" fill="${FACE}"/>`) +
    `<g clip-path="url(#${p}glass)">` +
    `<path d="${visorD}" fill="url(#${p}red)"/>` +
    `<rect x="0" y="${V.top}" width="2000" height="${V.bottom - V.top}" fill="url(#${p}glow)"/>` +
    `<rect x="0" y="${V.top}" width="2000" height="${V.bottom - V.top}" fill="url(#${p}sides)"/>` +
    // the glass's own lit lip along its top, fading down the sides (not a rim: inside the glass, and red)
    `<path d="${visorD}" fill="none" stroke="url(#${p}lip)" stroke-width="16"/>` +
    (lit ? streaks(p) : "") +
    `</g>`;
}

/** The head placed in an n-square so its circle is `fill` of the half-width, centred. */
const place = (n, fill) => { const s = (fill * n / 2) / RING.r; return `translate(${f1(n / 2)} ${f1(n / 2)}) scale(${s.toFixed(5)}) translate(${f1(-RING.c[0])} ${f1(-RING.c[1])})`; };
const svg = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">${body}</svg>\n`;

// How much of the themed icon the head's circle takes (of the half-width): smaller than the rest.
export const FILL = { mono: 0.5 };

// THE ICON: the face bigger than the icon: its sides and ears off both edges and its chin off the bottom; the right
// antenna, which reaches further out than the face is wide, off the right edge before its tip; the left antenna whole.
// `scale` is the 2000 frame to the 1024 icon; the antennas' highest point is `top` from the top.
export const ICON = { scale: 0.74, top: 56 };
/** The face in a w-wide picture at `s` (of the 2000 frame), centred across, the antennas' highest point at `top`. */
const fillAt = (w, s, top) => `translate(${f1(w / 2)} ${f1(top - antTop * s)}) scale(${s.toFixed(5)}) translate(${f1(-CX)} 0)`;
// How far a point is inside the icon's rounded square (the OS's corner: 22.37% of the side), px; negative is cut.
const R_ICON = 0.2237 * 1024;
const inIcon = ([x, y]) => { const cx = Math.min(Math.max(x, R_ICON), 1024 - R_ICON), cy = Math.min(Math.max(y, R_ICON), 1024 - R_ICON);
  return (x < R_ICON || x > 1024 - R_ICON) && (y < R_ICON || y > 1024 - R_ICON) ? R_ICON - Math.hypot(x - cx, y - cy) : Math.min(x, 1024 - x, y, 1024 - y); };
const leftRoom = Math.min(...ANT_PTS.L.map(([x, y]) => inIcon([512 + (x - CX) * ICON.scale, ICON.top + (y - antTop) * ICON.scale])));
if (leftRoom < 24) throw new Error(`the icon cuts the left antenna (${leftRoom.toFixed(1)} px of room): make the face smaller or lower (ICON)`);
// ANDROID shows only the middle 72 of its 108, and most launchers cut that to a circle, which takes far more off the top
// corners than iOS's square. So there the face is as big as it can be with the left antenna inside that circle (24 px
// in) and the visor's corners inside it too, the visor as near its middle as that allows; the right antenna runs off
// the circle as it runs off the icon's edge.
const ANDROID = (() => { const r = 1024 * 72 / 108 / 2, c = 512, glass = [[V.cx - V.hw, V.top], [V.cx + V.hw, V.top], [V.cx - V.hw + 60, V.bottom], [V.cx + V.hw - 60, V.bottom]];
  for (let s = ICON.scale * 72 / 108; s > 0.3; s -= 0.0025) {
    let best = null;
    for (let top = c - r; top < c; top += 2) {
      const sc = ([x, y]) => [c + (x - V.cx) * s, top + (y - antTop) * s];
      const room = Math.min(...ANT_PTS.L.map((p) => r - Math.hypot(...sc(p).map((v) => v - c))));
      const glassRoom = Math.min(...glass.map((p) => r - Math.hypot(...sc(p).map((v) => v - c))));
      if (room < 24 || glassRoom < 12) continue;
      const off = Math.abs(sc([V.cx, (V.top + V.bottom) / 2])[1] - c);
      if (!best || off < best.off) best = { s, top, off };
    }
    if (best) return best;
  }
  throw new Error("no size fits Android's circle"); })();

// THE SPLASH: a phone's whole screen (1290 x 2796, a 6.7-inch iPhone's) with the face across it as big as the icon has
// it, near the bottom as the icon has it: its sides and ears off both edges, and under its cheeks the head goes straight
// on down past the bottom, so the screen cuts through the head as the icon does. On transparent: the white under it is
// the splash's ground, the very one the launch turns to black. iOS's native splash and the curtain both fill the screen
// with it the same way (scaled to cover, centred), so a shorter screen loses a little of the top and bottom. `scale` is
// the face's size (on its 2000 frame), `domeAt` how far down the picture the top of the dome sits. On every phone from
// the iPhone X on (and Android's, taller still) the picture's whole width shows; the shortest iPhone (16:9, the SE)
// loses a sliver of the visor's bottom edge, no more than SE_CUT px, checked here.
export const SPLASH = { w: 1290, h: 2796, scale: 0.932, domeAt: 0.634 };
const SE_CUT = 40;
const sSplash = SPLASH.scale, vBottom = SPLASH.h * SPLASH.domeAt + (V.bottom - DOME_TOP) * sSplash;
const splashAt = `translate(${f1(SPLASH.w / 2)} ${f1(vBottom)}) scale(${sSplash.toFixed(5)}) translate(${f1(-CX)} ${f1(-V.bottom)})`;
const splashX = (x) => SPLASH.w / 2 + (x - CX) * sSplash, splashY = (y) => vBottom + (y - V.bottom) * sSplash;
const band = [SPLASH.h / 2 - SPLASH.w * 8 / 9, SPLASH.h / 2 + SPLASH.w * 8 / 9];   // what a 16:9 screen shows of it
if (splashY(antTop) < band[0] + 48 || splashY(V.bottom) > band[1] + SE_CUT) throw new Error("a 16:9 screen would cut the splash's antennas, or too much of its visor (SPLASH.domeAt)");
const [earL, earR] = [SEG[EAR.L].end[0], SEG[EAR.R].end[0]];
if (splashX(earL) > 0 || splashX(earR) < SPLASH.w) throw new Error("the splash's face must run off both sides");
// Under the cheeks, the head straight on down past the bottom: from the ears' line, as wide as the head.
const below = `<rect x="${f1(earL)}" y="1150" width="${f1(earR - earL)}" height="${f1(SPLASH.h / sSplash)}" fill="${FACE}"/>`;

// ---------------------------------------------------------------- THE LAUNCH'S PARTS
// The launch moves the antennas (pure physics: launchCore.ts swing) and slides the light across the glass, so the
// splash is drawn in parts too, in the same picture's pixels: base.png, the face with neither; streaks.png, the light
// alone, not clipped (the curtain clips it to the glass); and each antenna in three links, antenna-<L|R><0..2>.png,
// each the size of the antenna's own box, each link turning about its joint. A link's lower end is a disc as wide as
// the stalk there, so a bend never opens a gap. launchRig.ts says where it all goes and where the joints are.
// Each knob is the stretch of outline between two points where it meets the stalk.
const KNOB = { R: [nearest([1661, 274.7]), nearest([1705.1, 247])], L: [nearest([583.8, 300.3]), nearest([525, 311])] };
const JOINTS = [0.38, 0.7];   // the joints between the links, as parts of the stalk's length from the foot
const lengths = (pts) => pts.reduce((acc, p, i) => (acc.push(i ? acc[i - 1] + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), acc), []);
/** The point at arc length `at` along a polyline. */
const along = (pts, at) => { const L = lengths(pts); let i = 1; while (i < pts.length - 1 && L[i] < at) i++;
  const t = Math.max(0, Math.min(1, (at - L[i - 1]) / ((L[i] - L[i - 1]) || 1))); return [0, 1].map((j) => pts[i - 1][j] + (pts[i][j] - pts[i - 1][j]) * t); };
const resample = (pts, n) => { const L = lengths(pts), total = L[L.length - 1]; return Array.from({ length: n }, (_, k) => along(pts, total * k / (n - 1))); };
/** The polyline between arc lengths s0 and s1. */
const stretch = (pts, s0, s1) => { const L = lengths(pts); return [along(pts, s0), ...pts.filter((_, i) => L[i] > s0 && L[i] < s1), along(pts, s1)]; };
const lineD = (pts) => "M" + pts.map((p) => p.map(f1).join(" ")).join("L");
const PARTS = Object.fromEntries(Object.entries(ANT).map(([w, [a, b]]) => {
  const up = ([x, y]) => [x + LIFT[w][0], y + LIFT[w][1]], [ks, ke] = KNOB[w];
  // the stalk's middle: halfway across between its two sides, foot to knob
  const one = resample([SEG[a].end, ...sampled(SEG.slice(a + 1, ks + 1), SEG[a].end)].map(up), 120);
  const two = resample([SEG[ke].end, ...sampled(SEG.slice(ke + 1, b + 1), SEG[ke].end)].reverse().map(up), 120);
  const mid = one.map((p, i) => [(p[0] + two[i][0]) / 2, (p[1] + two[i][1]) / 2]), len = lengths(mid)[mid.length - 1];
  const knobPts = sampled(SEG.slice(ks + 1, ke + 1), SEG[ks].end).map(up);
  const knob = [0, 1].map((j) => knobPts.reduce((t, p) => t + p[j], 0) / knobPts.length);
  const outline = sampled(SEG.slice(a + 1, b + 1), SEG[a].end).map(up);
  const joints = [mid[0], ...JOINTS.map((f) => along(mid, f * len))];
  const half = (p) => Math.min(...outline.map((q) => Math.hypot(q[0] - p[0], q[1] - p[1])));
  const radii = joints.map(half);
  // the lowest link reaches on down past the foot, so all of the foot is in it
  const t0 = [mid[4][0] - mid[0][0], mid[4][1] - mid[0][1]], n0 = Math.hypot(...t0), below = [mid[0][0] - t0[0] / n0 * 90, mid[0][1] - t0[1] / n0 * 90];
  const D = 2.4 * Math.max(...radii.slice(1));
  const cut = (to) => lineD([below, ...stretch(mid, 0, to)]);
  const band = (from, to) => lineD(stretch(mid, from, to));
  const sJ = JOINTS.map((f) => f * len);
  const masks = [
    `<rect x="-9000" y="-9000" width="20000" height="20000" fill="#000"/><path d="${cut(sJ[0])}" fill="none" stroke="#fff" stroke-width="${f1(2 * D)}"/>`,
    `<rect x="-9000" y="-9000" width="20000" height="20000" fill="#000"/><path d="${band(sJ[0], sJ[1])}" fill="none" stroke="#fff" stroke-width="${f1(2 * D)}"/>`,
    `<rect x="-9000" y="-9000" width="20000" height="20000" fill="#fff"/><path d="${cut(sJ[1])}" fill="none" stroke="#000" stroke-width="${f1(2 * D)}"/>`,
  ];
  const links = masks.map((m, i) => `<defs><mask id="m${w}${i}">${m}</mask></defs><path d="${antennaD(w)}" fill="${FACE}" mask="url(#m${w}${i})"/>` +
    (i ? `<circle cx="${f1(joints[i][0])}" cy="${f1(joints[i][1])}" r="${f1(radii[i])}" fill="${FACE}"/>` : ""));
  const px = outline.map(([x, y]) => [splashX(x), splashY(y)]);
  const box = { x: Math.floor(Math.min(...px.map((p) => p[0]))) - 4, y: Math.floor(Math.min(...px.map((p) => p[1]))) - 4 };
  box.w = Math.ceil(Math.max(...px.map((p) => p[0]))) + 4 - box.x; box.h = Math.ceil(Math.max(...px.map((p) => p[1]))) + 4 - box.y;
  const knobR = knobPts.reduce((t, p) => t + Math.hypot(p[0] - knob[0], p[1] - knob[1]), 0) / knobPts.length;
  return [w, { box, links, joints: joints.map(([x, y]) => [splashX(x), splashY(y)]), tip: [splashX(knob[0]), splashY(knob[1])],
    halfWidth: radii[1] * sSplash, knob: knobR * sSplash }];
}));
// The light's own box: the two streaks once slanted.
const lightBox = (() => { const k = Math.tan(SLANT * Math.PI / 180), xs = STREAKS.flatMap((t) => STREAK_Y.flatMap((y) => [t.x - t.w / 2, t.x + t.w / 2].map((x) => x + k * (y - 1100))));
  const x0 = Math.floor(splashX(Math.min(...xs))), x1 = Math.ceil(splashX(Math.max(...xs))), y0 = Math.floor(splashY(STREAK_Y[0])), y1 = Math.ceil(splashY(STREAK_Y[1]));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }; })();
const r1 = (v) => Math.round(v * 10) / 10;
const RIG = {
  size: { w: SPLASH.w, h: SPLASH.h },
  scale: SPLASH.scale,   // picture px for each unit of the head's own 2000 frame (the physics works in those units)
  glass: { x: r1(splashX(V.cx - V.hw)), y: r1(splashY(V.top)), w: r1(2 * V.hw * sSplash), h: r1((V.bottom - V.top) * sSplash),
    rTop: r1(V.rTop * sSplash), rBottom: r1(Math.max(V.rx, V.ry) * sSplash) },   // the bottom corners round a little more than the glass's: inside it
  streaks: lightBox,
  antennas: Object.fromEntries(Object.entries(PARTS).map(([w, P]) => [w, { box: P.box, joints: P.joints.map((p) => p.map(r1)), tip: P.tip.map(r1), halfWidth: r1(P.halfWidth), knob: r1(P.knob) }])),
};
/** A value as TypeScript: anything with no object inside on one line, the rest one key a line. */
const tsOf = (v, pad = "") => {
  const flat = (x) => typeof x !== "object" ? String(x) : Array.isArray(x) ? `[${x.map(flat).join(", ")}]` : `{ ${Object.entries(x).map(([k, y]) => `${k}: ${flat(y)}`).join(", ")} }`;
  if (typeof v !== "object" || Array.isArray(v) || Object.values(v).every((y) => typeof y !== "object" || Array.isArray(y) && y.every((z) => typeof z !== "object" || Array.isArray(z)))) return flat(v);
  return `{\n${Object.entries(v).map(([k, y]) => `${pad}  ${k}: ${tsOf(y, pad + "  ")},`).join("\n")}\n${pad}}`;
};
const boxSvg = (b, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${b.x} ${b.y} ${b.w} ${b.h}"><g transform="${splashAt}">${body}</g></svg>\n`;

const out = {
  "face.svg": svg(2000, 2000, face("vf")),
  "icon.svg": svg(1024, 1024, `<rect width="1024" height="1024" fill="${GROUND}"/><g transform="${fillAt(1024, ICON.scale, ICON.top)}">${face("vi")}</g>`),
  "adaptive-fg.svg": svg(1024, 1024, `<g transform="${fillAt(1024, ANDROID.s, ANDROID.top)}">${face("va")}</g>`),
  "adaptive-bg.svg": svg(1024, 1024, `<rect width="1024" height="1024" fill="${GROUND}"/>`),
  "mono.svg": svg(1024, 1024, `<defs><mask id="vm"><rect width="2000" height="2000" fill="#fff"/><path d="${visorD}" fill="#000"/></mask></defs>` +
    `<g transform="${place(1024, FILL.mono)}"><g mask="url(#vm)">${head("#fff")}</g></g>`),
  "splash.svg": svg(SPLASH.w, SPLASH.h, `<g transform="${splashAt}">${below}${face("vs")}</g>`),
  "blank.svg": svg(64, 64, ""),
  "base.svg": svg(SPLASH.w, SPLASH.h, `<g transform="${splashAt}">${below}${face("vb", { antennas: false, streaks: false })}</g>`),
  "streaks.svg": boxSvg(lightBox, paints("vl") + streaks("vl")),
  ...Object.fromEntries(Object.entries(PARTS).flatMap(([w, P]) => P.links.map((l, i) => [`antenna-${w}${i}.svg`, boxSvg(P.box, l)]))),
};
for (const [name, text] of Object.entries(out)) fs.writeFileSync(path.join(here, name), text);
console.log("icon: left antenna", leftRoom.toFixed(1), "px inside; android: face at", ANDROID.s.toFixed(4), "tips at", f1(ANDROID.top),
  "; splash: antennas at", f1(splashY(antTop)), "visor", f1(splashY(V.top)), "-", f1(splashY(V.bottom)), "; wrote", Object.keys(out).join(" "));

if (APP) {
  const png = path.join(here, "../blip-icon/kit/png.mjs"), A = path.join(APP, "assets");
  const jobs = [["icon.svg", "icon.png", 1024], ["adaptive-fg.svg", "adaptive-icon.png", 1024], ["adaptive-bg.svg", "adaptive-icon-background.png", 1024],
    ["mono.svg", "adaptive-icon-monochrome.png", 1024], ["splash.svg", "launch/splash.png", `${SPLASH.w}x${SPLASH.h}`], ["blank.svg", "launch/blank.png", 64],
    ["base.svg", "launch/base.png", `${SPLASH.w}x${SPLASH.h}`], ["streaks.svg", "launch/streaks.png", `${lightBox.w}x${lightBox.h}`],
    ...Object.entries(PARTS).flatMap(([w, P]) => P.links.map((_, i) => [`antenna-${w}${i}.svg`, `launch/antenna-${w}${i}.png`, `${P.box.w}x${P.box.h}`]))];
  for (const [src, dst, n] of jobs) execFileSync("node", [png, path.join(here, src), path.join(A, dst), String(n)], { stdio: "inherit" });
  fs.writeFileSync(path.join(APP, "src/launch/launchRig.ts"),
    "// GENERATED by tools/media/brand/visor-icon/gen.mjs --app: do not edit. The launch's parts in the splash picture's pixels\n" +
    "// (size): the visor's glass (the light's clip), the light's image, and each antenna's box (its three link images) with\n" +
    "// its joints, foot first, and its knob's middle (tip), for the physics (launchCore.ts swing).\n" +
    `export const RIG = ${tsOf(RIG)} as const;\n`);
  // The App Store refuses an icon with an alpha channel: icon.png and the ground go out as RGB.
  for (const f of ["icon.png", "adaptive-icon-background.png"]) {
    execFileSync("python3", ["-c", "import sys;from PIL import Image;p=sys.argv[1];Image.open(p).convert('RGB').save(p,optimize=True)", path.join(A, f)], { stdio: "inherit" });
  }
}
