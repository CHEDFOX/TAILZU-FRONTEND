// THE VISOR ICON AND THE SPLASH'S GLASSES.
// The icon is the bot's head in deep black with its red visor, the face bigger than the picture, on a lighter black. The
// head is lit from the upper left, so it reads as a round, glossy thing and not a cut-out: the body stays FACE (#000000)
// everywhere and the light is white layers over it (a soft rim along the top, one broad highlight and one thin one, an
// edge of light on each antenna and a glint on each knob). Nothing lightens the black itself.
// The splash is the glasses alone: the red visor, on black, with nothing of the head. The launch plays the light on the
// glass swaying a little, then opens through the glass into the app (app/src/launch/LaunchCurtain.tsx).
//   node gen.mjs [--app <app dir>] [--server <backend dir>]
// Writes here (all from outline.d, the head's outline traced from the design, in a 2000 frame; its top made round):
//   face.svg          the lit head and visor alone, on transparent, in the 2000 frame (the master)
//   icon.svg          1024, the face bigger than the icon on the lighter black: its sides, ears and chin off the edges
//                     and the right antenna off the right before its tip, the left antenna whole (iOS and the stores;
//                     the OS rounds the corners)
//   adaptive-fg.svg   1024, the same face alone on transparent, as big as Android's circle lets the left antenna be whole
//   adaptive-bg.svg   1024, the lighter black
//   mono.svg          1024, Android's themed icon: the whole head in white, the visor cut out of it, smaller
//   splash.svg        a square (SPLASH.size), the glasses across it, the light on the glass where its sway starts, on
//                     transparent but for the black round the glass's corners (the three parts below, one over the
//                     other): the launch draws them SPLASH.points wide in the middle of the screen, on black (the
//                     native splash itself is plain black: app.config.ts)
//   glass.svg         the glass's paint without its light, filling its box (not cut to the glass's shape)
//   streaks.svg       the light alone, in its own box: the launch sways it over the glass
//   frame.svg         the ground's black all over the glass's box with the glass's shape cut out of it: over the other
//                     two, it is what gives the glass its shape
//   blank.svg         64, nothing: Android's native splash, which can only be a small icon in a circle, is the black alone
//   head.svg          the icon's deep matt head without its glass, in the splash picture's pixels: under the glasses, their head
//   header-face.svg   the head and the glasses together, the light at rest, in head.svg's box: the bot's face as Xobe's header
//                     draws it in place of the dotted mark, and as the launch's last frame (glasses and head) draws it
//   header-face-<colour>.svg   the same face with the glasses in a bot's colour (BOTS below: moss, clay, ochre, sea, pine, plum,
//                     sand, stone, ash, slate, made); the red face above is Xobe's
// and, with --app, the PNGs the app ships: <app>/assets/{icon,adaptive-icon,adaptive-icon-background,
// adaptive-icon-monochrome}.png and <app>/assets/launch/{glass,streaks,frame,head,blank}.png and face.png (with @2x, @3x, @4x:
// the header's face) and faces/face-<colour>.png (the same, one per bot colour, also at 1x) (../blip-icon/kit/png.mjs; icon.png then flattened to RGB, as the App Store wants no alpha), and
// <app>/src/launch/launchRig.ts. With --server, the same geometry for the server, which draws the header's face to it:
// <backend>/shared/launch/face-rig.json.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
const here = path.dirname(new URL(import.meta.url).pathname);
const args = process.argv.slice(2);
const APP = args.includes("--app") ? path.resolve(args[args.indexOf("--app") + 1]) : null;
const SERVER = args.includes("--server") ? path.resolve(args[args.indexOf("--server") + 1]) : null;

export const FACE = "#000000";   // the head, and the splash's ground (launchCore.ts GROUND)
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
const SLANT = -22, STREAKS = [{ x: 700, w: 230, a: 0.32 }, { x: 1088, w: 86, a: 0.3 }];

/** The glass's paints, every id prefixed `p`, so several faces can sit in one page. */
// Two grades of the glass: `lit`, the launch's glasses, alone on black; `deep`, the icon's: a darker, deeper red.
// `red` is the body's four stops, top to bottom (the name is the gradient's, whatever the colour); `lip` and `tint` the lit
// lip's and the streaks' tints.
const GRADE = {
  lit: { red: ["#7A212B", "#701D27", "#5C151D", "#6A1A22"], glow: ["#B8323C", 0.62], lip: "#C46A70", tint: "#FFC8CC", streak: 1 },
  deep: { red: ["#5A161C", "#53141A", "#430E13", "#4C1215"], glow: ["#7A2226", 0.55], lip: "#C46A70", tint: "#FFC8CC", streak: 0.26 / 0.32 },
};

// THE BOTS' COLOURS (TAILZU-BACKEND palette.ts): each bot's face wears glasses in its own colour. A bot's `lit` grade is the
// red one's, built again in that colour's hue: the same four body stops, glow, lip and streaks, at the same relative
// brightness (luminance) as the red's, so no colour is louder or muddier than another. The palette's colours are muted and
// the glass must read at 30 pt, so the saturation is lifted: S = min(.26 + .7 s, .04 + 3 s) for the colour's own saturation
// s (capped at .62, the red's .57 and a little): the grays keep their slight hue (stone's blue-green, slate's blue, ash's
// warm) without turning to colour, and `made` is plain smoky gray. A low-saturation colour is also brightened, since a
// gray at the red's luminance is nearly black: x1.9 at no colour, falling to x1 at the red's saturation. Amber and gold (hue near 40) look dull at the red's luminance, so they are brightened too, by their own saturation (ochre x1.5, clay x1.2, sand x1.25), which also keeps ochre and sand apart.
const BOTS = { moss: "#4F7A3A", clay: "#A9573A", ochre: "#8F6A1F", sea: "#3E6E8E", pine: "#2F5D50", plum: "#6E4A6B",
  sand: "#7A6440", stone: "#5F6B6E", ash: "#6B6762", slate: "#4A535C", made: "#6E6E6E" };
const toRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const toHsl = (hex) => { const [r, g, b] = toRgb(hex), mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (!d) return [0, 0, l];
  const h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, d / (1 - Math.abs(2 * l - 1)), l]; };
const fromHsl = (h, s, l) => { const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2, k = Math.floor(h / 60) % 6;
  const [r, g, b] = [[c, x, 0], [x, c, 0], [0, c, x], [0, x, c], [x, 0, c], [c, 0, x]][k];
  return "#" + [r, g, b].map((v) => Math.round((v + m) * 255).toString(16).padStart(2, "0")).join("").toUpperCase(); };
const lum = (hex) => { const [r, g, b] = toRgb(hex).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
/** The colour of this hue and saturation whose luminance is `y` (lightness found by bisection: luminance rises with it). */
const atLum = (h, s, y) => { let lo = 0, hi = 1; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; (lum(fromHsl(h, s, m)) < y ? (lo = m) : (hi = m)); } return fromHsl(h, s, (lo + hi) / 2); };
const botGrade = (hex) => {
  const [h, s0] = toHsl(hex), plain = s0 < 0.005, red = GRADE.lit, redS = toHsl(red.red[0])[1];
  const s = plain ? 0 : Math.min(0.62, 0.26 + 0.7 * s0, 0.04 + 3 * s0), warm = Math.max(0, 1 - Math.abs(h - 40) / 45),
    boost = (1 + 0.9 * Math.max(0, 1 - s / redS)) * (1 + 0.9 * s0 * warm);
  const at = (hexRed) => atLum(h, s, Math.min(0.9, lum(hexRed) * boost));
  // the lip and the streaks are light tints of the red: the red's own saturation and lightness, here at this colour's.
  const tint = (hexRed) => { const [, rs, rl] = toHsl(hexRed); return fromHsl(h, plain ? 0 : rs * (s / redS), rl); };
  return { red: red.red.map(at), glow: [at(red.glow[0]), red.glow[1]], lip: tint(red.lip), tint: tint(red.tint), streak: red.streak };
};
Object.entries(BOTS).forEach(([name, hex]) => { GRADE[name] = botGrade(hex); });
const f3 = (v) => +v.toFixed(3);
const paints = (p, grade = "lit") => { const G = GRADE[grade]; return `<defs>` +
  `<clipPath id="${p}glass"><path d="${visorD}"/></clipPath>` +
  `<linearGradient id="${p}red" x1="0" x2="0" y1="${V.top}" y2="${V.bottom}" gradientUnits="userSpaceOnUse">` +
  `<stop offset="0" stop-color="${G.red[0]}"/><stop offset=".12" stop-color="${G.red[1]}"/><stop offset=".5" stop-color="${G.red[2]}"/><stop offset="1" stop-color="${G.red[3]}"/></linearGradient>` +
  `<radialGradient id="${p}glow" cx="${V.cx}" cy="${V.bottom}" r="560" gradientTransform="translate(0 ${V.bottom}) scale(1 .55) translate(0 -${V.bottom})" gradientUnits="userSpaceOnUse">` +
  `<stop offset="0" stop-color="${G.glow[0]}" stop-opacity="${G.glow[1]}"/><stop offset="1" stop-color="${G.glow[0]}" stop-opacity="0"/></radialGradient>` +
  `<linearGradient id="${p}sides" x1="${V.cx - V.hw}" x2="${V.cx + V.hw}" y1="0" y2="0" gradientUnits="userSpaceOnUse">` +
  `<stop offset="0" stop-color="#000" stop-opacity=".22"/><stop offset=".28" stop-color="#000" stop-opacity="0"/><stop offset=".72" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".22"/></linearGradient>` +
  `<linearGradient id="${p}lip" x1="0" x2="0" y1="${V.top}" y2="${V.side}" gradientUnits="userSpaceOnUse">` +
  `<stop offset="0" stop-color="${G.lip}" stop-opacity=".75"/><stop offset=".12" stop-color="${G.lip}" stop-opacity=".2"/><stop offset=".5" stop-color="${G.lip}" stop-opacity="0"/></linearGradient>` +
  STREAKS.map((t, i) => `<linearGradient id="${p}st${i}" x1="0" x2="1" y1="0" y2="0">` +
    `<stop offset="0" stop-color="${G.tint}" stop-opacity="0"/><stop offset=".48" stop-color="${G.tint}" stop-opacity="${f3(t.a * G.streak)}"/>` +
    `<stop offset=".56" stop-color="${G.tint}" stop-opacity="${f3(t.a * G.streak * 0.85)}"/><stop offset="1" stop-color="${G.tint}" stop-opacity="0"/></linearGradient>`).join("") +
  `</defs>`; };
/** The light across the glass alone, not clipped to it: two streaks slanting the same way. */
const STREAK_Y = [860, 1340];
const streaks = (p) => `<g transform="translate(0 1100) skewX(${SLANT}) translate(0 -1100)">` +
  STREAKS.map((t, i) => `<rect x="${t.x - t.w / 2}" y="${STREAK_Y[0]}" width="${t.w}" height="${STREAK_Y[1] - STREAK_Y[0]}" fill="url(#${p}st${i})"/>`).join("") + `</g>`;

/** The glass alone, in the 2000 frame: its red, its glow low in the middle, its darker sides and its lit lip, and (with
 *  `light`) the two streaks across it, moved `shift` across. With `cut` false it is not cut to the glass's shape: its
 *  paint fills the rectangle round it and a little over (the launch cuts it with frame.png). `p` prefixes every id
 *  (paints(p) must be in the page). */
const glass = (p, { light = true, shift = 0, cut = true } = {}) => `<g${cut ? ` clip-path="url(#${p}glass)"` : ""}>` +
  (cut ? `<path d="${visorD}" fill="url(#${p}red)"/>` : `<rect x="${V.cx - V.hw - 8}" y="${V.top - 8}" width="${2 * V.hw + 16}" height="${V.bottom - V.top + 16}" fill="url(#${p}red)"/>`) +
  `<rect x="0" y="${V.top}" width="2000" height="${V.bottom - V.top}" fill="url(#${p}glow)"/>` +
  `<rect x="0" y="${V.top}" width="2000" height="${V.bottom - V.top}" fill="url(#${p}sides)"/>` +
  // the glass's own lit lip along its top, fading down the sides (not a rim: inside the glass, and red)
  `<path d="${visorD}" fill="none" stroke="url(#${p}lip)" stroke-width="16"/>` +
  (light ? (shift ? `<g transform="translate(${f1(shift)} 0)">${streaks(p)}</g>` : streaks(p)) : "") +
  `</g>`;

// THE LIGHT ON THE HEAD: from the upper left, all of it white over the black and clipped to it, so the head's own colour
// is FACE wherever no light falls. `rim` is the soft edge along the top of the dome (the outline stroked, blurred, and
// faded out down to the ears); `band` the broad highlight on the dome's left shoulder, `bloom` its soft spread, `band2`
// the thin one on the right; `antenna` an edge of light along the upper left of each stalk and knob; `knob` the glint.
const LIT = { rim: 0.12, rimWidth: 50, rimBlur: 16, bloom: 0.04, band: 0.42, bandWidth: 50, band2: 0.22, antenna: 0.32, knob: 0.5 };
// The icon's light: no reflection on the face at all (no band, no spread of one): a matt, glassy, deep black. Only
// the faint rim along the top of the dome and a low edge on the antennas are left, so the head still reads as round.
const DEEP = { ...LIT, rim: 0.085, bloom: 0, band: 0, band2: 0, antenna: 0.16, knob: 0.22 };
const BAND = "M469.5 803.4A601 504 0 0 1 775 572.7", BAND2 = "M1302.7 563.2A644 540 0 0 1 1463.8 664.7";
// Each knob is the stretch of outline between two points where it meets the stalk: its middle and its radius.
const KNOB = { R: [nearest([1661, 274.7]), nearest([1705.1, 247])], L: [nearest([583.8, 300.3]), nearest([525, 311])] };
const KNOBS = Object.fromEntries(Object.entries(KNOB).map(([w, [ks, ke]]) => {
  const pts = sampled(SEG.slice(ks + 1, ke + 1), SEG[ks].end).map(([x, y]) => [x + LIFT[w][0], y + LIFT[w][1]]);
  const c = [0, 1].map((j) => pts.reduce((t, q) => t + q[j], 0) / pts.length);
  return [w, { c, r: pts.reduce((t, q) => t + Math.hypot(q[0] - c[0], q[1] - c[1]), 0) / pts.length }];
}));
const light = (p, LIT_ = LIT) => { const LIT = LIT_;
  const u = (id) => `url(#${p}${id})`, whole = `maskUnits="userSpaceOnUse" x="0" y="0" width="2000" height="2000"`;
  const blur = (id, sd, pad = 60) => `<filter id="${p}${id}" x="-${pad}%" y="-${pad}%" width="${100 + 2 * pad}%" height="${100 + 2 * pad}%"><feGaussianBlur stdDeviation="${sd}"/></filter>`;
  const arc = (d, w, a, f) => `<path d="${d}" fill="none" stroke="#fff" stroke-linecap="round" stroke-width="${w}" opacity="${a}" filter="${u(f)}"/>`;
  return `<defs><clipPath id="${p}body"><path d="${bodyD}"/></clipPath>` +
    ["R", "L"].map((w) => `<clipPath id="${p}ant${w}"><path d="${antennaD(w)}"/></clipPath>` +
      // the antenna less itself moved down and to the right: what is left is its upper left edge
      `<mask id="${p}edge${w}" ${whole}><rect width="2000" height="2000" fill="#fff"/><path d="${antennaD(w)}" transform="translate(6 5)" fill="#000"/></mask>`).join("") +
    blur("bRim", LIT.rimBlur, 20) + blur("b46", 46) + blur("b10", 10) + blur("b7", 7) + blur("b3", 2.5, 20) + blur("b5", 5) +
    `<linearGradient id="${p}topg" x1="0" x2="0" y1="${DOME_TOP}" y2="1150" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fff"/><stop offset=".55" stop-color="#fff" stop-opacity=".45"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>` +
    `<mask id="${p}top" ${whole}><rect width="2000" height="2000" fill="${u("topg")}"/></mask></defs>` +
    `<g clip-path="${u("body")}">` +
    `<path d="${bodyD}" fill="none" stroke="#fff" stroke-width="${LIT.rimWidth}" filter="${u("bRim")}" opacity="${LIT.rim}" mask="${u("top")}"/>` +
    arc(BAND, 150, LIT.bloom, "b46") + arc(BAND, LIT.bandWidth, LIT.band, "b10") + arc(BAND2, 18, LIT.band2, "b7") + `</g>` +
    ["R", "L"].map((w) => { const k = KNOBS[w], x = f1(k.c[0] - k.r * 0.34), y = f1(k.c[1] - k.r * 0.36);
      return `<g clip-path="${u("ant" + w)}"><g mask="${u("edge" + w)}"><path d="${antennaD(w)}" fill="#fff" opacity="${LIT.antenna}" filter="${u("b3")}"/></g>` +
        `<ellipse cx="${x}" cy="${y}" rx="${f1(k.r * 0.3)}" ry="${f1(k.r * 0.2)}" transform="rotate(-38 ${x} ${y})" fill="#fff" opacity="${LIT.knob}" filter="${u("b5")}"/></g>`; }).join("");
};

/** The lit head and its visor in the 2000 frame; `p` prefixes every id. */
const face = (p) => paints(p) + head(FACE) + light(p) + glass(p);
/** The icon's face: the same lit head in its deep grade (DEEP: the light low and soft, so the black stays deep) with the glass a deep red. */
const deepFace = (p) => paints(p, "deep") + head(FACE) + light(p, DEEP) + glass(p);

/** The head placed in an n-square so its circle is `fill` of the half-width, centred. */
const place = (n, fill) => { const s = (fill * n / 2) / RING.r; return `translate(${f1(n / 2)} ${f1(n / 2)}) scale(${s.toFixed(5)}) translate(${f1(-RING.c[0])} ${f1(-RING.c[1])})`; };
const svg = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">${body}</svg>\n`;

// How much of the themed icon the head's circle takes (of the half-width): smaller than the rest.
export const FILL = { mono: 0.5 };

// THE ICON: the face bigger than the icon: its sides and ears off both edges and its chin off the bottom; the right
// antenna, which reaches further out than the face is wide, off the right edge before its tip; the left antenna whole.
// `scale` is the 2000 frame to the 1024 icon; the antennas' highest point is `top` from the top.
export const ICON = { scale: 0.74, top: 96 };
/** The face in a w-wide picture at `s` (of the 2000 frame), centred across, the antennas' highest point at `top`. */
const fillAt = (w, s, top) => `translate(${f1(w / 2)} ${f1(top - antTop * s)}) scale(${s.toFixed(5)}) translate(${f1(-CX)} 0)`;
// How far a point is inside the icon's rounded square (the OS's corner: 22.37% of the side), px; negative is cut.
const R_ICON = 0.2237 * 1024;
const inIcon = ([x, y]) => { const cx = Math.min(Math.max(x, R_ICON), 1024 - R_ICON), cy = Math.min(Math.max(y, R_ICON), 1024 - R_ICON);
  return (x < R_ICON || x > 1024 - R_ICON) && (y < R_ICON || y > 1024 - R_ICON) ? R_ICON - Math.hypot(x - cx, y - cy) : Math.min(x, 1024 - x, y, 1024 - y); };
const leftRoom = Math.min(...ANT_PTS.L.map(([x, y]) => inIcon([512 + (x - CX) * ICON.scale, ICON.top + (y - antTop) * ICON.scale])));
if (leftRoom < 24) throw new Error(`the icon cuts the left antenna (${leftRoom.toFixed(1)} px of room): make the face smaller or lower (ICON)`);
// ANDROID shows only the middle 72 of its 108. The face sits in that middle exactly as it sits in the icon: the same size
// against what is seen, its sides and ears off both edges and its chin off the bottom, so the Android icon is the one every
// other device shows (it was drawn smaller once, to keep the left antenna inside a launcher's circle, and the ears showed).
// A launcher that cuts a circle takes the top corners, and with them part of the left antenna; a rounded square keeps it.
const ANDROID = { s: ICON.scale * 72 / 108, top: 1024 * 18 / 108 + ICON.top * 72 / 108 };

// THE LAUNCH'S GLASSES: a square picture the launch draws `points` pt wide in the middle of the screen, with the glass
// across it, `glass` pt wide. The native splash is plain black on both platforms (app.config.ts), so these numbers are
// the launch's alone. The light on the glass is drawn where its sway starts (`from` picture px off its drawn place).
export const SPLASH = { size: 1200, points: 180, glass: 168, from: -44, by: 120 };
const sG = (SPLASH.glass / SPLASH.points) * SPLASH.size / (2 * V.hw), V_MID = (V.top + V.bottom) / 2;   // picture px for each unit of the 2000 frame
const splashAt = `translate(${SPLASH.size / 2} ${SPLASH.size / 2}) scale(${sG.toFixed(5)}) translate(${f1(-CX)} ${f1(-V_MID)})`;
const splashX = (x) => SPLASH.size / 2 + (x - CX) * sG, splashY = (y) => SPLASH.size / 2 + (y - V_MID) * sG;
const unX = (px) => CX + (px - SPLASH.size / 2) / sG, unY = (px) => V_MID + (px - SPLASH.size / 2) / sG;   // and back
if (SPLASH.glass > SPLASH.points || (V.bottom - V.top) * sG > SPLASH.size) throw new Error("the glass does not fit the splash's square (SPLASH)");

// ---------------------------------------------------------------- THE LAUNCH'S PARTS
// The launch sways the light on the glass, so it draws the splash in three parts, one over the other in one box of the
// same picture's pixels: glass.png, the glass's paint without its light, filling the box; streaks.png, the light alone
// (it moves; the box cuts it off square); and frame.png, the ground's black all over the box with the glass's shape cut
// out of it. So the glass's shape is the frame's, exact and smooth at every corner, and the three on the black ground
// are splash.svg. launchRig.ts says where each goes. (The app's native splash is plain black: splash.svg is a picture of
// the glasses for this folder, not shipped.)
const r1 = (v) => Math.round(v * 10) / 10;
// BOX_PAD px of the frame's black all round the glass: the launch grows the glasses many times over, and a thinner
// edge would let a line of the paint under it show there.
const BOX_PAD = 8;
const box = (() => { const x0 = Math.floor(splashX(V.cx - V.hw)) - BOX_PAD, y0 = Math.floor(splashY(V.top)) - BOX_PAD;
  return { x: x0, y: y0, w: Math.ceil(splashX(V.cx + V.hw)) + BOX_PAD - x0, h: Math.ceil(splashY(V.bottom)) + BOX_PAD - y0 }; })();
// The light's own box: the two streaks once slanted.
const lightBox = (() => { const k = Math.tan(SLANT * Math.PI / 180), xs = STREAKS.flatMap((t) => STREAK_Y.flatMap((y) => [t.x - t.w / 2, t.x + t.w / 2].map((x) => x + k * (y - 1100))));
  const x0 = Math.floor(splashX(Math.min(...xs))), x1 = Math.ceil(splashX(Math.max(...xs))), y0 = Math.floor(splashY(STREAK_Y[0])), y1 = Math.ceil(splashY(STREAK_Y[1]));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }; })();
// The head's square comes after the rig is made (it needs r1 and the splash's frame): `RIG.head` is set below.
const RIG = {
  size: SPLASH.size,       // the picture: a square, this many px
  points: SPLASH.points,   // and this many points wide on screen (iOS's native splash: app.config.ts imageWidth)
  box,                     // glass.png and frame.png, and where the light is cut off
  light: lightBox,         // streaks.png, where the design has the light
  sway: { from: SPLASH.from, by: SPLASH.by },   // the light starts `from` px off there and sways `by` px
  // The glass as a rounded rectangle (its bottom corners circles, a hair rounder than its own): the shape the launch
  // opens through. It only ever grows, so the hair never shows.
  glass: { x: r1(splashX(V.cx - V.hw)), y: r1(splashY(V.top)), w: r1(2 * V.hw * sG), h: r1((V.bottom - V.top) * sG),
    rTop: r1(V.rTop * sG), rBottom: r1(Math.max(V.rx, V.ry) * sG) },
};
/** A value as TypeScript: anything with no object inside on one line, the rest one key a line. */
const tsOf = (v, pad = "") => {
  const flat = (x) => typeof x !== "object" ? String(x) : Array.isArray(x) ? `[${x.map(flat).join(", ")}]` : `{ ${Object.entries(x).map(([k, y]) => `${k}: ${flat(y)}`).join(", ")} }`;
  if (typeof v !== "object" || Array.isArray(v) || Object.values(v).every((y) => typeof y !== "object" || Array.isArray(y) && y.every((z) => typeof z !== "object" || Array.isArray(z)))) return flat(v);
  return `{\n${Object.entries(v).map(([k, y]) => `${pad}  ${k}: ${tsOf(y, pad + "  ")},`).join("\n")}\n${pad}}`;
};
// The frame: one path, the box (and a little over: the picture's edge cuts it) with the glass in it, filled by the
// even-odd rule: the box less the glass, in the ground's black.
const frame = `<path fill="${FACE}" fill-rule="evenodd" d="M${f1(unX(box.x) - 4)} ${f1(unY(box.y) - 4)}H${f1(unX(box.x + box.w) + 4)}V${f1(unY(box.y + box.h) + 4)}H${f1(unX(box.x) - 4)}Z${visorD}"/>`;
// The head round the glasses (the icon's deep, matt head, without its glass), in the splash picture's pixels: its
// circle's square, so the glasses drawn over it (splash.svg's place) are its visor exactly.
const headBox = { x: r1(splashX(RING.c[0] - RING.r)), y: r1(splashY(RING.c[1] - RING.r)), w: r1(2 * RING.r * sG), h: r1(2 * RING.r * sG) };
RIG.head = headBox;   // head.png: the head's square in the same pixels; the glasses' middle is the picture's middle
const boxSvg = (b, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${b.x} ${b.y} ${b.w} ${b.h}"><g transform="${splashAt}">${body}</g></svg>\n`;

// THE FACE AS ONE PICTURE: the head with the glasses over it (the three parts as the splash has them, the light where
// its sway starts and ends), in the head's own square. Xobe's header draws this where the dotted mark was, and it is the
// launch's last frame, so the glasses flying in and the head growing round them land on exactly this.
const headerFaceOf = (grade) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${headBox.x} ${headBox.y} ${headBox.w} ${headBox.h}">` +
  `<defs><clipPath id="vfbox"><rect x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}"/></clipPath></defs>` +
  `<g transform="${splashAt}">${paints("vfh", "deep") + head(FACE) + light("vfh", DEEP)}</g>` +
  `<g clip-path="url(#vfbox)"><g transform="${splashAt}">${paints("vfs", grade)}${glass("vfs", { shift: SPLASH.from / sG, cut: false })}${frame}</g></g></svg>\n`;
const headerFace = headerFaceOf("lit");

const out = {
  "face.svg": svg(2000, 2000, face("vf")),
  "icon.svg": svg(1024, 1024, `<rect width="1024" height="1024" fill="${GROUND}"/><g transform="${fillAt(1024, ICON.scale, ICON.top)}">${deepFace("vi")}</g>`),
  "adaptive-fg.svg": svg(1024, 1024, `<g transform="${fillAt(1024, ANDROID.s, ANDROID.top)}">${deepFace("va")}</g>`),
  "adaptive-bg.svg": svg(1024, 1024, `<rect width="1024" height="1024" fill="${GROUND}"/>`),
  "mono.svg": svg(1024, 1024, `<defs><mask id="vm"><rect width="2000" height="2000" fill="#fff"/><path d="${visorD}" fill="#000"/></mask></defs>` +
    `<g transform="${place(1024, FILL.mono)}"><g mask="url(#vm)">${head("#fff")}</g></g>`),
  // The splash is the three parts themselves, one over the other, cut off at the box: so the launch's own drawing of
  // them is this picture exactly, not a second rendering of the same curve. The frame's black is the ground's.
  "splash.svg": svg(SPLASH.size, SPLASH.size, `<defs><clipPath id="vsbox"><rect x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}"/></clipPath></defs>` +
    `<g clip-path="url(#vsbox)"><g transform="${splashAt}">${paints("vs")}${glass("vs", { shift: SPLASH.from / sG, cut: false })}${frame}</g></g>`),
  "glass.svg": boxSvg(box, paints("vg") + glass("vg", { light: false, cut: false })),
  "streaks.svg": boxSvg(lightBox, paints("vl") + streaks("vl")),
  "frame.svg": boxSvg(box, frame),
  "blank.svg": svg(64, 64, ""),
  "head.svg": boxSvg(headBox, paints("vh", "deep") + head(FACE) + light("vh", DEEP)),
  "header-face.svg": headerFace,
  ...Object.fromEntries(Object.keys(BOTS).map((n) => [`header-face-${n}.svg`, headerFaceOf(n)])),
};
for (const [name, text] of Object.entries(out)) fs.writeFileSync(path.join(here, name), text);
console.log("icon: left antenna", leftRoom.toFixed(1), "px inside; android: face at", ANDROID.s.toFixed(4), "tips at", f1(ANDROID.top),
  "; splash: glass", f1(splashX(V.cx - V.hw)), "-", f1(splashX(V.cx + V.hw)), "across,", f1(splashY(V.top)), "-", f1(splashY(V.bottom)), "down; wrote", Object.keys(out).join(" "));

/** The face's picture: how many points square at 1x (the head's square, drawn where the launch lands it), and the head's px. */
const FACE_PT = 44, HEAD_PX = 512;
if (SERVER) {
  // What the server needs to draw the header's face where the launch lands: the picture's frame, the glass and the head's
  // square in it (the glass's middle is the picture's middle). TAILZU-BACKEND shared/launch/face-rig.json, tested against this.
  fs.writeFileSync(path.join(SERVER, "shared/launch/face-rig.json"), JSON.stringify({
    note: "GENERATED by TAILZU-FRONTEND tools/media/brand/visor-icon/gen.mjs --server: do not edit. The art's geometry in the splash picture's pixels (size, drawn `points` pt wide): the glass and the head's square round it (face.png is that square).",
    size: RIG.size, points: RIG.points, glass: RIG.glass, head: RIG.head,
  }, null, 2) + "\n");
}
if (APP) {
  const png = path.join(here, "../blip-icon/kit/png.mjs"), A = path.join(APP, "assets");
  const jobs = [["icon.svg", "icon.png", 1024], ["adaptive-fg.svg", "adaptive-icon.png", 1024], ["adaptive-bg.svg", "adaptive-icon-background.png", 1024],
    ["mono.svg", "adaptive-icon-monochrome.png", 1024], ["blank.svg", "launch/blank.png", 64],
    ["glass.svg", "launch/glass.png", `${box.w}x${box.h}`], ["streaks.svg", "launch/streaks.png", `${lightBox.w}x${lightBox.h}`],
    ["frame.svg", "launch/frame.png", `${box.w}x${box.h}`],
    // The head the launch grows round the glasses: 4 px for each point it ends up drawn at (the face lands about 43 pt
    // wide, 3x phones draw 130 px of it), so the launch's shrinking never takes more than a quarter of it away.
    ["head.svg", "launch/head.png", HEAD_PX],
    // The header's face, at the sizes a phone asks for (Metro picks face.png, face@2x.png ... by the screen's density):
    // FACE_PT points square at 1x.
    ...[1, 2, 3, 4].map((k) => ["header-face.svg", `launch/face${k === 1 ? "" : `@${k}x`}.png`, FACE_PT * k]),
    // The same face in each bot's colour, through the same path, (face-<colour>.png, @2x, @3x, @4x; Metro picks by name).
    ...Object.keys(BOTS).flatMap((n) => [1, 2, 3, 4].map((k) => [`header-face-${n}.svg`, `launch/faces/face-${n}${k === 1 ? "" : `@${k}x`}.png`, FACE_PT * k]))];
  fs.mkdirSync(path.join(A, "launch/faces"), { recursive: true });
  for (const [src, dst, n] of jobs) execFileSync("node", [png, path.join(here, src), path.join(A, dst), String(n)], { stdio: "inherit" });
  fs.writeFileSync(path.join(APP, "src/launch/launchRig.ts"),
    "// GENERATED by tools/media/brand/visor-icon/gen.mjs --app: do not edit. The splash's glasses in the splash picture's\n" +
    "// pixels (a square, `size` px, drawn `points` pt wide in the middle of the screen): the box the glass's three parts\n" +
    "// are drawn in, one over the other (box: the glass's paint, the light, and the black frame that cuts the glass's\n" +
    "// shape); the light's image where the design has it (light) and its sway (it starts `from` px off there and moves\n" +
    "// `by` px and back); and the glass as a rounded rectangle (glass: the shape the launch opens through).\n" +
    `export const RIG = ${tsOf(RIG)} as const;\n`);
  // The App Store refuses an icon with an alpha channel: icon.png and the ground go out as RGB.
  for (const f of ["icon.png", "adaptive-icon-background.png"]) {
    execFileSync("python3", ["-c", "import sys;from PIL import Image;p=sys.argv[1];Image.open(p).convert('RGB').save(p,optimize=True)", path.join(A, f)], { stdio: "inherit" });
  }
}
