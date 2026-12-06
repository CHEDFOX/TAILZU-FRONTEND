// THE VISOR ICON: the bot's head in deep black with its red visor, on a lighter black for the app icon and on white for
// the splash. The launch turns the splash's white to the head's black, so the head goes and only the visor is left
// (app/src/launch/LaunchCurtain.tsx). So the head is ONE flat black (#000000, no shading, no rim round the visor): any
// other shade in it would show once the ground is black.
//   node gen.mjs [--app <app dir>]
// Writes here (all from outline.d, the head's outline traced from the design, in a 2000 frame):
//   face.svg          the head and visor alone, on transparent, in the 2000 frame (the master)
//   icon.svg          1024, the face bigger than the icon on the lighter black: sides, ears and chin off the edges, the
//                     antennas whole (iOS and the stores; the OS rounds the corners)
//   adaptive-fg.svg   1024, the same face alone on transparent, as big as Android's circle lets the antennas be whole
//   adaptive-bg.svg   1024, the lighter black
//   mono.svg          1024, Android's themed icon: the head in white, the visor cut out of it, smaller
//   splash.svg        544 (4x the splash's 136 pt), the head alone on transparent, inside the circle Android 12+ cuts
// and, with --app, the PNGs the app ships: <app>/assets/{icon,adaptive-icon,adaptive-icon-background,
// adaptive-icon-monochrome}.png and <app>/assets/launch/splash.png (../blip-icon/kit/png.mjs; icon.png then flattened
// to RGB, as the App Store wants no alpha).
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
const here = path.dirname(new URL(import.meta.url).pathname);
const args = process.argv.slice(2);
const APP = args.includes("--app") ? path.resolve(args[args.indexOf("--app") + 1]) : null;

export const FACE = "#000000";   // the head: the colour the splash's ground turns to (launchCore.ts FACE)
export const GROUND = "#1F1F1F"; // the icon's lighter black (app.config.ts adaptiveIcon.backgroundColor)
const f1 = (v) => (Math.round(v * 10) / 10).toString();

// ---------------------------------------------------------------- the head: the traced outline, and its frame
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

// ---------------------------------------------------------------- the head in parts: its body and its two antennas
// The icon draws the face bigger than the icon, its sides off both edges. The right antenna reaches further out than
// the face is wide, so there the antennas are moved in along the top of the head, closer together, each EXACTLY as
// drawn (no turn, no stretch), its foot sunk into the head where it now stands. The splash keeps the head as traced.
const SEG = (() => { const tok = OUTLINE.match(/[MLCZ]|-?\d+(?:\.\d+)?/g), seg = []; let i = 0, cmd = "";
  while (i < tok.length) { if (/[MLCZ]/.test(tok[i])) cmd = tok[i++]; if (cmd === "Z") continue;
    const n = cmd === "C" ? 6 : 2, v = tok.slice(i, i + n).map(Number); i += n; seg.push({ cmd, v, end: v.slice(-2) }); }
  return seg; })();
const nearest = (p) => SEG.reduce((b, s, k) => (Math.hypot(s.end[0] - p[0], s.end[1] - p[1]) < Math.hypot(SEG[b].end[0] - p[0], SEG[b].end[1] - p[1]) ? k : b), 0);
// Each antenna is the stretch of outline between two points on the top of the head, either side of its foot.
const ANT = { R: [nearest([1357, 584]), nearest([1289, 560])], L: [nearest([718, 558]), nearest([645, 584])] };
const segD = (s, f = (p) => p) => { const out = []; for (let j = 0; j < s.v.length; j += 2) out.push(...f([s.v[j], s.v[j + 1]])); return s.cmd + out.map(f1).join(" "); };
/** The head without its antennas: each one's stretch of outline replaced by the straight line across its foot. */
const bodyD = (() => { let d = "";
  SEG.forEach((s, k) => { for (const [a, b] of Object.values(ANT)) { if (k > a && k < b) return; if (k === b) { d += `L${s.end.map(f1).join(" ")}`; return; } } d += segD(s); });
  return d + "Z"; })();
/** One antenna on its own, closed across its foot, moved by (dx, dy). */
const antennaD = (w, [dx, dy]) => { const [a, b] = ANT[w], f = ([x, y]) => [x + dx, y + dy];
  let d = `M${f(SEG[a].end).map(f1).join(" ")}`; for (let k = a + 1; k <= b; k++) d += segD(SEG[k], f); return d + "Z"; };
const sampled = (segs, start) => { const pts = []; let cur = start;
  for (const s of segs) { if (s.cmd === "C") { const v = s.v; for (let k = 1; k <= 16; k++) { const t = k / 16, u = 1 - t; pts.push([0, 1].map((j) => u * u * u * cur[j] + 3 * u * u * t * v[j] + 3 * u * t * t * v[2 + j] + t * t * t * v[4 + j])); } } else pts.push(s.end); cur = s.end; }
  return pts; };
const BODY_PTS = sampled(outlinePoints(bodyD).map((p) => ({ cmd: "L", end: p })), [0, 0]);
/** The top of the head (without its antennas) at x. */
const domeAt = (x) => Math.min(...BODY_PTS.filter((p) => Math.abs(p[0] - x) < 14 && p[1] < 900).map((p) => p[1]));
/** An antenna moved `dx` along the head: down or up with the head's top, so the higher end of its foot is sunk 6 in. */
const moved = (w, dx) => { const [a, b] = ANT[w]; return [dx, Math.max(...[SEG[a].end, SEG[b].end].map((p) => domeAt(p[0] + dx) + 6 - p[1]))]; };
/** The head with its antennas `shift` closer to its middle each: the markup, and every point of the two antennas. */
function headMoved(shift) {
  const at = { R: moved("R", -shift), L: moved("L", shift) };
  const pts = Object.entries(at).flatMap(([w, [dx, dy]]) => sampled(SEG.slice(ANT[w][0] + 1, ANT[w][1] + 1), SEG[ANT[w][0]].end).map(([x, y]) => [x + dx, y + dy]));
  return { svg: `<g fill="${FACE}"><path d="${bodyD}"/><path d="${antennaD("R", at.R)}"/><path d="${antennaD("L", at.L)}"/></g>`, pts };
}

// ---------------------------------------------------------------- the visor: drawn, measured from the design
// Its glass, made symmetric about the head's middle: square-ish top corners, straight sides, deep round bottom corners.
const V = { cx: 1000.5, hw: 520.5, top: 904, side: 1108, bottom: 1300, rTop: 34, rx: 180, ry: 192 };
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
const RING = enclose(outlinePoints(OUTLINE), V.cx);
const SLANT = -22, STREAKS = [{ x: 700, w: 230, a: 0.26 }, { x: 1088, w: 86, a: 0.24 }];

/** The head and visor in the 2000 frame; `p` prefixes every id, so several can sit in one page; `head` is the head's
 *  black (the traced outline, or the icon's with its antennas moved in). */
function face(p, head = `<path d="${OUTLINE}" fill="${FACE}"/>`) {
  const s = STREAKS.map((t, i) => `<rect x="${t.x - t.w / 2}" y="860" width="${t.w}" height="480" fill="url(#${p}st${i})"/>`).join("");
  const stops = STREAKS.map((t, i) => `<linearGradient id="${p}st${i}" x1="0" x2="1" y1="0" y2="0">` +
    `<stop offset="0" stop-color="#FFC8CC" stop-opacity="0"/><stop offset=".48" stop-color="#FFC8CC" stop-opacity="${t.a}"/>` +
    `<stop offset=".56" stop-color="#FFC8CC" stop-opacity="${t.a * 0.85}"/><stop offset="1" stop-color="#FFC8CC" stop-opacity="0"/></linearGradient>`).join("");
  return `<defs>` +
    `<clipPath id="${p}glass"><path d="${visorD}"/></clipPath>` +
    `<linearGradient id="${p}red" x1="0" x2="0" y1="${V.top}" y2="${V.bottom}" gradientUnits="userSpaceOnUse">` +
    `<stop offset="0" stop-color="#5A161C"/><stop offset=".12" stop-color="#53141A"/><stop offset=".5" stop-color="#430E13"/><stop offset="1" stop-color="#4C1215"/></linearGradient>` +
    `<radialGradient id="${p}glow" cx="${V.cx}" cy="${V.bottom}" r="560" gradientTransform="translate(0 ${V.bottom}) scale(1 .55) translate(0 -${V.bottom})" gradientUnits="userSpaceOnUse">` +
    `<stop offset="0" stop-color="#7A2226" stop-opacity=".55"/><stop offset="1" stop-color="#7A2226" stop-opacity="0"/></radialGradient>` +
    `<linearGradient id="${p}sides" x1="${V.cx - V.hw}" x2="${V.cx + V.hw}" y1="0" y2="0" gradientUnits="userSpaceOnUse">` +
    `<stop offset="0" stop-color="#000" stop-opacity=".22"/><stop offset=".28" stop-color="#000" stop-opacity="0"/><stop offset=".72" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".22"/></linearGradient>` +
    `<linearGradient id="${p}lip" x1="0" x2="0" y1="${V.top}" y2="${V.side}" gradientUnits="userSpaceOnUse">` +
    `<stop offset="0" stop-color="#C46A70" stop-opacity=".75"/><stop offset=".12" stop-color="#C46A70" stop-opacity=".2"/><stop offset=".5" stop-color="#C46A70" stop-opacity="0"/></linearGradient>` +
    stops + `</defs>` +
    head +
    `<g clip-path="url(#${p}glass)">` +
    `<path d="${visorD}" fill="url(#${p}red)"/>` +
    `<rect x="0" y="${V.top}" width="2000" height="${V.bottom - V.top}" fill="url(#${p}glow)"/>` +
    `<rect x="0" y="${V.top}" width="2000" height="${V.bottom - V.top}" fill="url(#${p}sides)"/>` +
    `<g transform="translate(0 1100) skewX(${SLANT}) translate(0 -1100)">${s}</g>` +
    // the glass's own lit lip along its top, fading down the sides (not a rim: inside the glass, and red)
    `<path d="${visorD}" fill="none" stroke="url(#${p}lip)" stroke-width="16"/>` +
    `</g>`;
}

/** The head placed in an n-square so its circle is `fill` of the half-width, centred. */
const place = (n, fill) => { const s = (fill * n / 2) / RING.r; return `translate(${f1(n / 2)} ${f1(n / 2)}) scale(${s.toFixed(5)}) translate(${f1(-RING.c[0])} ${f1(-RING.c[1])})`; };
const svg = (n, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}">${body}</svg>\n`;

// How much of each canvas the head's circle takes (of the half-width): the themed icon smaller than the rest; the splash
// inside the circle Android 12+ cuts it to.
export const FILL = { mono: 0.5, splash: 0.92 };

// THE ICON: the face bigger than the icon, its sides and ears off both edges and its chin off the bottom; the antennas
// whole, moved in `shift` each (above), their tips `top` from the top. `scale` is the 2000 frame to the 1024 icon.
export const ICON = { scale: 0.8, shift: 200, top: 56 };
const HEAD = headMoved(ICON.shift);
const antTop = Math.min(...HEAD.pts.map((p) => p[1]));
/** The face in an n-square at `s` (of the 2000 frame), centred across, the antennas' tips at `top`. */
const fillAt = (n, s, top) => `translate(${f1(n / 2)} ${f1(top - antTop * s)}) scale(${s.toFixed(5)}) translate(${f1(-V.cx)} 0)`;
const onIcon = (s, top) => HEAD.pts.map(([x, y]) => [512 + (x - V.cx) * s, top + (y - antTop) * s]);
// How far each point is inside the icon's rounded square (the OS's corner: 22.37% of the side), px; negative is cut.
const R_ICON = 0.2237 * 1024;
const inIcon = ([x, y]) => { const cx = Math.min(Math.max(x, R_ICON), 1024 - R_ICON), cy = Math.min(Math.max(y, R_ICON), 1024 - R_ICON);
  return (x < R_ICON || x > 1024 - R_ICON) && (y < R_ICON || y > 1024 - R_ICON) ? R_ICON - Math.hypot(x - cx, y - cy) : Math.min(x, 1024 - x, y, 1024 - y); };
const iconRoom = Math.min(...onIcon(ICON.scale, ICON.top).map(inIcon));
if (iconRoom < 24) throw new Error(`the icon cuts an antenna (${iconRoom.toFixed(1)} px of room): move them in further (ICON.shift)`);
// ANDROID shows only the middle 72 of its 108, and most launchers cut that to a circle, which takes far more off the top
// corners than iOS's square. So there the face is as big as it can be with both antennas inside that circle (24 px in),
// the visor's corners inside it too, and the visor as near its middle as that allows.
const ANDROID = (() => { const r = 1024 * 72 / 108 / 2, c = 512, glass = [[V.cx - V.hw, V.top], [V.cx + V.hw, V.top], [V.cx - V.hw + 60, V.bottom], [V.cx + V.hw - 60, V.bottom]];
  for (let s = ICON.scale * 72 / 108; s > 0.3; s -= 0.0025) {
    let best = null;
    for (let top = c - r; top < c; top += 2) {
      const sc = ([x, y]) => [c + (x - V.cx) * s, top + (y - antTop) * s];
      const room = Math.min(...HEAD.pts.map((p) => r - Math.hypot(...sc(p).map((v) => v - c))));
      const glassRoom = Math.min(...glass.map((p) => r - Math.hypot(...sc(p).map((v) => v - c))));
      if (room < 24 || glassRoom < 12) continue;
      const off = Math.abs(sc([V.cx, (V.top + V.bottom) / 2])[1] - c);
      if (!best || off < best.off) best = { s, top, off };
    }
    if (best) return best;
  }
  throw new Error("no size fits Android's circle"); })();
const out = {
  "face.svg": svg(2000, face("vf")),
  "icon.svg": svg(1024, `<rect width="1024" height="1024" fill="${GROUND}"/><g transform="${fillAt(1024, ICON.scale, ICON.top)}">${face("vi", HEAD.svg)}</g>`),
  "adaptive-fg.svg": svg(1024, `<g transform="${fillAt(1024, ANDROID.s, ANDROID.top)}">${face("va", HEAD.svg)}</g>`),
  "adaptive-bg.svg": svg(1024, `<rect width="1024" height="1024" fill="${GROUND}"/>`),
  "mono.svg": svg(1024, `<defs><mask id="vm"><rect width="2000" height="2000" fill="#fff"/><path d="${visorD}" fill="#000"/></mask></defs>` +
    `<g transform="${place(1024, FILL.mono)}"><path d="${OUTLINE}" fill="#fff" mask="url(#vm)"/></g>`),
  "splash.svg": svg(544, `<g transform="${place(544, FILL.splash)}">${face("vs")}</g>`),
};
for (const [name, text] of Object.entries(out)) fs.writeFileSync(path.join(here, name), text);
console.log("icon: antennas", iconRoom.toFixed(1), "px inside; android: face at", ANDROID.s.toFixed(4), "tips at", f1(ANDROID.top), "; wrote", Object.keys(out).join(" "));

if (APP) {
  const png = path.join(here, "../blip-icon/kit/png.mjs"), A = path.join(APP, "assets");
  const jobs = [["icon.svg", "icon.png", 1024], ["adaptive-fg.svg", "adaptive-icon.png", 1024], ["adaptive-bg.svg", "adaptive-icon-background.png", 1024],
    ["mono.svg", "adaptive-icon-monochrome.png", 1024], ["splash.svg", "launch/splash.png", 544]];
  for (const [src, dst, n] of jobs) execFileSync("node", [png, path.join(here, src), path.join(A, dst), String(n)], { stdio: "inherit" });
  // The App Store refuses an icon with an alpha channel: icon.png and the ground go out as RGB.
  for (const f of ["icon.png", "adaptive-icon-background.png"]) {
    execFileSync("python3", ["-c", "import sys;from PIL import Image;p=sys.argv[1];Image.open(p).convert('RGB').save(p,optimize=True)", path.join(A, f)], { stdio: "inherit" });
  }
}
