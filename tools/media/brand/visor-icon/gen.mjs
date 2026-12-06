// THE VISOR ICON: the bot's head in deep black with its red visor, on a lighter black for the app icon and on white for
// the splash. The launch turns the splash's white to the head's black, so the head goes and only the visor is left
// (app/src/launch/LaunchCurtain.tsx). So the head is ONE flat black (#000000, no shading, no rim round the visor): any
// other shade in it would show once the ground is black.
//   node gen.mjs [--app <app dir>]
// Writes here (all from outline.d, the head's outline traced from the design, in a 2000 frame):
//   face.svg          the head and visor alone, on transparent, in the 2000 frame (the master)
//   icon.svg          1024, the head on the lighter black, seated on the bottom edge (iOS and the stores; the OS rounds the corners)
//   adaptive-fg.svg   1024, the head alone on transparent, seated on the bottom of the middle 72 dp Android shows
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

/** The head and visor in the 2000 frame; `p` prefixes every id, so several can sit in one page. */
function face(p) {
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
    `<path d="${OUTLINE}" fill="${FACE}"/>` +
    `<g clip-path="url(#${p}glass)">` +
    `<path d="${visorD}" fill="url(#${p}red)"/>` +
    `<rect x="0" y="${V.top}" width="2000" height="${V.bottom - V.top}" fill="url(#${p}glow)"/>` +
    `<rect x="0" y="${V.top}" width="2000" height="${V.bottom - V.top}" fill="url(#${p}sides)"/>` +
    `<g transform="translate(0 1100) skewX(${SLANT}) translate(0 -1100)">${s}</g>` +
    // the glass's own lit lip along its top, fading down the sides (not a rim: inside the glass, and red)
    `<path d="${visorD}" fill="none" stroke="url(#${p}lip)" stroke-width="16"/>` +
    `</g>`;
}

/** The head's bounds in the 2000 frame (feelers and ears included). */
const BOX = (() => { const pts = outlinePoints(OUTLINE), xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }; })();
/** The head SEATED in an n-square: `width` of it wide, its middle on the square's, the bottom of the head on the line
 *  y = bottom (the icon's own bottom edge, so the head sits on it; a pixel past, so no hairline of ground shows). */
const seat = (n, width, bottom) => { const s = width * n / (BOX.x1 - BOX.x0); return `translate(${f1(n / 2)} ${f1(bottom)}) scale(${s.toFixed(5)}) translate(${f1(-V.cx)} ${f1(-BOX.y1)})`; };
/** The head placed in an n-square so its circle is `fill` of the half-width, centred. */
const place = (n, fill) => { const s = (fill * n / 2) / RING.r; return `translate(${f1(n / 2)} ${f1(n / 2)}) scale(${s.toFixed(5)}) translate(${f1(-RING.c[0])} ${f1(-RING.c[1])})`; };
const svg = (n, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}">${body}</svg>\n`;

// How much of each canvas the head's circle takes (of the half-width): the icon as full as the old one sat; the
// adaptive layers inside the 66 dp of 108 every launcher shows; the themed icon smaller; the splash inside its circle.
export const FILL = { adaptive: 0.6, mono: 0.5, splash: 0.92 };
// The icon's head is seated on the bottom edge, SEAT.width of the icon wide. Android shows only the middle 72 of its
// 108, so there the head sits on the bottom of that middle, as wide of it as on iOS.
export const SEAT = { width: 0.88 };
const SHOWN = 72 / 108, EDGE = (1 - SHOWN) / 2;
const out = {
  "face.svg": svg(2000, face("vf")),
  "icon.svg": svg(1024, `<rect width="1024" height="1024" fill="${GROUND}"/><g transform="${seat(1024, SEAT.width, 1025)}">${face("vi")}</g>`),
  "adaptive-fg.svg": svg(1024, `<g transform="${seat(1024, SEAT.width * SHOWN, 1024 * (1 - EDGE) + 1)}">${face("va")}</g>`),
  "adaptive-bg.svg": svg(1024, `<rect width="1024" height="1024" fill="${GROUND}"/>`),
  "mono.svg": svg(1024, `<defs><mask id="vm"><rect width="2000" height="2000" fill="#fff"/><path d="${visorD}" fill="#000"/></mask></defs>` +
    `<g transform="${place(1024, FILL.mono)}"><path d="${OUTLINE}" fill="#fff" mask="url(#vm)"/></g>`),
  "splash.svg": svg(544, `<g transform="${place(544, FILL.splash)}">${face("vs")}</g>`),
};
for (const [name, text] of Object.entries(out)) fs.writeFileSync(path.join(here, name), text);
console.log("head circle", RING.c.map(f1).join(","), "r", f1(RING.r), "wrote", Object.keys(out).join(" "));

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
