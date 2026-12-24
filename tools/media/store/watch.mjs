// THE APPLE WATCH SHOTS: the watch app's screens for App Store Connect, and one iPhone frame in the listing's look.
//
//   node tools/media/store/watch.mjs
//
// What it makes, in tools/media/store/out/ (RGB PNG, no alpha, sRGB):
//   watch-<w>x<h>/NN-<key>.png   one folder for each of the six sizes App Store Connect takes for an Apple Watch (listed
//                                where they are made, below); 422 x 514, Ultra 3 and 4, is the one it lists first
//   watch-frame/ios-6.9.png      1320 x 2868, and ios-6.5.png 1284 x 2778: the iPhone frame for the watch, in build.mjs's look
//
// App Store Connect takes ONE watch size for every localisation: upload one folder, in its order. The set is three shots
// drawn in Blip's dots (SHOTS_SEQ, dotsPage): the wide shot, the close-up, and the zoom on the wrist where the watch, the one
// thing not in dots, says the work is done and shipped. The photographs are from Pexels (photos/free/, credited there).
// SET=free and SET=worn make the two sets before it.
//
// The app's parts are drawn as the watch app draws them (TAILZU-I-WATCH watch/: NowView, Theme, BlipView): its palette and
// point sizes at the watch's 2x; Blip by the desktop's own figure and dither and the app's moves (watch-blip.js). The watch
// app's text is the system font; Inter stands in for it.
// The iPhone frame is build.mjs's look: white paper, the heavy Geist headline with one word by hand over the brush in ink
// (it is no one bot's), and the Talk shot's photograph as a tall panel, the watch upright on it.
//
// Needs Playwright's Chromium (as build.mjs).
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FRONT = path.resolve(HERE, "../../..");
const ASSETS = path.join(FRONT, "app/targets/watch/Assets.xcassets");
const OUT = path.join(HERE, "out");
const url = (p) => pathToFileURL(p).href;

function playwright() {
  const req = createRequire(import.meta.url);
  for (const p of ["playwright", "/opt/node-tools/node_modules/playwright"]) {
    try { return req(p); } catch { /* next */ }
  }
  throw new Error("Playwright not found");
}

// ------------------------------------------------------------------ PNG: Chromium's RGBA in, RGB with an sRGB chunk out
const CRC = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc32 = (b) => { let c = -1; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
const chunk = (type, data) => {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, c]);
};
function rgbPng(rgbaPng) {
  // Decode Chromium's PNG (RGBA, 8 bit, no interlace), drop alpha over black, write RGB with sRGB.
  let p = 8, w = 0, h = 0, bpp = 4; const idat = [];
  while (p < rgbaPng.length) {
    const len = rgbaPng.readUInt32BE(p), type = rgbaPng.toString("ascii", p + 4, p + 8), data = rgbaPng.subarray(p + 8, p + 8 + len);
    if (type === "IHDR") {
      w = data.readUInt32BE(0); h = data.readUInt32BE(4);
      if (data[8] !== 8 || (data[9] !== 6 && data[9] !== 2) || data[12] !== 0) throw new Error("expected 8-bit RGB or RGBA, not interlaced");
      bpp = data[9] === 6 ? 4 : 3;
    }
    if (type === "IDAT") idat.push(data);
    p += 12 + len;
  }
  const raw = zlib.inflateSync(Buffer.concat(idat)), stride = w * bpp, out = Buffer.alloc(h * (w * 3 + 1));
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], line = Buffer.from(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? line[x - bpp] : 0, b = prev[x], c = x >= bpp ? prev[x - bpp] : 0;
      const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c);
      line[x] = (line[x] + (f === 1 ? a : f === 2 ? b : f === 3 ? (a + b) >> 1 : f === 4 ? (pa <= pb && pa <= pc ? a : pb <= pc ? b : c) : 0)) & 255;
    }
    out[y * (w * 3 + 1)] = 0;
    for (let x = 0; x < w; x++) { const al = bpp === 4 ? line[x * 4 + 3] / 255 : 1; for (let k = 0; k < 3; k++) out[y * (w * 3 + 1) + 1 + x * 3 + k] = Math.round(line[x * bpp + k] * al); }
    prev = line;
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("sRGB", Buffer.from([0])), chunk("IDAT", zlib.deflateSync(out, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}

// ------------------------------------------------------------------ the watch's screens (points; the watch draws at 2x)
const FACE = (k) => url(path.join(ASSETS, `Face-${k}.imageset/face-${k}@3x.png`));
const BLIP = fs.readFileSync(path.join(HERE, "watch-blip.js"), "utf8");
const F = path.join(HERE, "fonts");
const X0 = { ground: "#000000", ink: "#FFFFFF", meta: "#B8B8B8", line: "#4B4B4B", surface: "#171717", outline: "#5A5A5A", code: "#809F71", plum: "#967D94" };

const watchCss = (w, h) => `
  @font-face{font-family:"Inter";font-weight:100 900;src:url(${url(path.join(F, "Inter-latin.woff2"))}) format("woff2")}
  *{box-sizing:border-box;margin:0;padding:0}
  html,body{width:${w}px;height:${h}px;overflow:hidden;background:#000}
  body{position:relative;font-family:Inter,sans-serif;color:${X0.ink};-webkit-font-smoothing:antialiased}
  .card{display:flex;flex-direction:column;gap:7px;padding:10px;border-radius:14px;background:${X0.surface}}
  .pill{height:40px;border-radius:20px;display:flex;align-items:center;justify-content:center;font-size:15px;font-weight:600;letter-spacing:-.1px}
  .face{width:26px;height:26px;flex:none}
  .dot{position:absolute;border-radius:50%}
`;
const check = (s) => `<span style="width:${s}px;height:${s}px;border-radius:50%;background:#fff;display:flex;align-items:center;justify-content:center;flex:none">
  <svg width="${s * 0.55}" height="${s * 0.55}" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg></span>`;
const stageBar = `<div style="flex:1;display:flex;gap:3px">${[1, 1, 2, 0, 0].map((k) => `<div style="flex:1;height:5px;border-radius:3px;background:${k === 1 ? X0.code : k === 2 ? `repeating-linear-gradient(135deg,${X0.code} 0 2px,rgba(128,159,113,.55) 2px 4px)` : X0.line}"></div>`).join("")}</div>`;
const mark = (inner, m, dim) => `<div style="position:relative;width:30px;height:30px;opacity:${dim ? 0.75 : 1}">${inner}${m}</div>`;
const needsDot = `<span class="dot" style="right:-1px;top:-1px;width:8px;height:8px;background:#fff"></span>`;
const workDot = `<span class="dot" style="right:1px;top:1px;width:6px;height:6px;background:${X0.code};box-shadow:0 0 0 3px rgba(128,159,113,.22)"></span>`;
const gym = `<div style="width:30px;height:30px;border-radius:50%;background:${X0.plum};color:#000;display:flex;align-items:center;justify-content:center;font-size:14px;font-weight:700">G</div>`;
const img = (src, s) => `<img src="${src}" style="width:${s}px;height:${s}px">`;

/** The Now page: a question (face, dot, words, pills), the job (face, stage bar), every bot as its face and mark. */
function nowHtml(answered, faces = true, job = true) {
  const question = answered ? "" : `
    <div class="card">
      <div style="display:flex;gap:8px;align-items:flex-start">
        <div style="position:relative;flex:none">${img(FACE("code"), 26)}<span class="dot" style="right:-1px;top:-1px;width:7px;height:7px;background:#fff"></span></div>
        <div style="font-size:15px;line-height:19px;font-weight:600;letter-spacing:-.25px">Round the cart total per item, or once at the end?</div>
      </div>
      <div class="pill" style="background:#fff;color:#000">Per item</div>
      <div class="pill" style="border:1px solid ${X0.outline}">At the end</div>
    </div>`;
  return `${question}
    ${job ? `<div style="display:flex;gap:8px;align-items:center">${img(FACE("code"), 26)}${stageBar}</div>` : ""}
    ${faces ? "" : "<!--"}<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;justify-items:center">
      ${mark(img(FACE("code"), 30), answered ? workDot : needsDot)}
      ${mark(img(FACE("plan"), 30), "", true)}
      ${mark(gym, "", true)}
      <div style="position:relative;width:30px;height:30px">${img(FACE("tailzu"), 30)}<span style="position:absolute;right:-3px;top:-3px">${check(13)}</span></div>
    </div>${faces ? "" : "-->"}`;
}

/** The watch face with X0's complications: the time, the rectangle with the question, two circles. */
function faceHtml(w, h, time) {
  return `
    <div style="position:absolute;left:0;right:0;top:${h * 0.07}px;text-align:center;font-size:13px;font-weight:600;color:${X0.code};letter-spacing:.3px">SUN 20</div>
    <div style="position:absolute;left:0;right:0;top:${h * 0.11}px;text-align:center;font-size:66px;font-weight:600;letter-spacing:-2px">${time}</div>
    <div style="position:absolute;left:${w * 0.07}px;right:${w * 0.07}px;top:${h * 0.47}px;display:flex;gap:8px;align-items:center;padding:8px 10px;border-radius:14px;background:#1c1c1e">
      <div style="position:relative;flex:none">${img(FACE("code"), 24)}<span class="dot" style="right:-1px;top:-1px;width:7px;height:7px;background:#fff"></span></div>
      <div style="min-width:0"><div style="font-size:13px;font-weight:700;letter-spacing:-.2px">Code bot needs you</div>
        <div style="font-size:12px;line-height:1.2;color:${X0.meta};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">Per item, or at the end?</div></div>
    </div>
    <div style="position:absolute;left:0;right:0;bottom:${h * 0.07}px;display:flex;justify-content:space-between;padding:0 ${w * 0.07}px">
      <div style="width:50px;height:50px;border-radius:50%;background:#1c1c1e;display:flex;align-items:center;justify-content:center;gap:3px">
        <span style="width:5px;height:5px;border-radius:50%;background:#fff"></span><span style="font-size:20px;font-weight:700">1</span></div>
      <div style="width:50px;height:50px;border-radius:50%;background:#1c1c1e;display:flex;align-items:center;justify-content:center;gap:3px">
        <span style="width:5px;height:5px;border-radius:50%;background:${X0.code};box-shadow:0 0 0 3px rgba(128,159,113,.3)"></span><span style="font-size:20px;font-weight:700">2</span></div>
    </div>`;
}

/**
 * The shots, in their order: the photograph behind, the title (the *word* by hand), and the app on the watch's display.
 * Blip's are a moment of a move: the move, seconds into it, the voice (0..1).
 */
const SHOTS_WORN = [
  // Each is a photograph of a watch on a wrist with the app set onto its display. display: where that display is in the
  // photograph, measured from the screen the photograph shows (c: its centre; ax, ay: the angles of its x and y axes, in
  // degrees, y down; a, b: its half width and half height along them; all in the photograph's pixels) and the tone of its
  // glass. view: how the shot looks at it (w: the display's width as a share of the shot's; y: its centre down the shot); the
  // photograph is turned so that the display is level.
  { key: "wrist", photo: "wrist.jpg", hero: true, title: "X0, on\nyour *wrist*", screenOf: "hero",
    display: { size: [1600, 2400], c: [872.5, 1373.5], ax: -10.6, ay: 77.75, a: 105.5, b: 121, glass: "#17100e" }, view: { w: 0.25, y: 0.64 } },
  { key: "talk", photo: "wear-talk.jpg", title: "Just *talk*", sub: "It works it out, and answers out loud", time: "8:42", screenOf: "talkBig",
    display: { size: [3200, 4798], c: [1648, 2076], ax: 0.65, ay: 89.76, a: 199.6, b: 243, glass: "#000000" }, view: { w: 0.44, y: 0.685 },
    blip: { move: "listen", t: 0.62, v: 0.85 } },
  { key: "now", photo: "wear-tap.jpg", title: "Answer in *one tap*", time: "11:26", now: "question",
    display: { size: [2400, 3600], c: [1151.7, 1664.7], ax: -5.9, ay: 87.03, a: 194.3, b: 238.5, glass: "#09090d" }, view: { w: 0.44, y: 0.685 } },
  { key: "bots", photo: "wear-glance.jpg", title: "Your bots at a *glance*", time: "5:48", now: "bots",
    display: { size: [2400, 1600], c: [816, 483], ax: 1.1, ay: 92, a: 118.2, b: 144, glass: "#050509" }, view: { w: 0.44, y: 0.685 } },
  { key: "face", photo: "wear-palm.jpg", title: "On your watch *face*", time: "7:15", face: true,
    display: { size: [2400, 4265], c: [960, 2201.25], ax: 30.6, ay: 120.6, a: 234, b: 285, glass: "#010409" }, view: { w: 0.44, y: 0.685 } },
];

/**
 * FREE TO DO GREAT THINGS: the set that is uploaded. Each is a photograph of someone out doing something (photos/free/,
 * Pexels, credited there; figures small, from behind or in silhouette, no face to be recognised), sharp and full bleed, a
 * headline about what the watch app is for (the bots do the work, you get on with living), and one watch, its case alone,
 * with the app on it exactly as it is.
 *   scene, pos, zoom   the photograph, where in it the shot looks (CSS background-position), and how far in (background-size)
 *   ink                "dark" on a bright photograph; light otherwise
 *   watch              the watch: its centre (cx, cy, shares of the shot), its case's width (a share of the shot's), its tilt
 */
const SHOTS_FREE = [
  { key: "free", scene: "leap.jpg", pos: "50% 52%", title: "Free to do\n*great things*", sub: "Your bots handle the rest.", time: "6:12",
    blip: { move: "listen", t: 0.62, v: 0.85, size: 0.62, foot: 0.07 }, watch: { cx: 0.77, cy: 0.79, w: 0.37, rot: 7 } },
  { key: "talk", scene: "cliff.jpg", pos: "30% 40%", title: "Say it.\nIt's *done.*", time: "8:42",
    blip: { move: "listen", t: 0.62, v: 0.85, size: 0.62, foot: 0.07 }, watch: { cx: 0.69, cy: 0.7, w: 0.5, rot: 6 } },
  { key: "now", scene: "surf.jpg", pos: "100% 50%", zoom: "130% auto", title: "One tap.\n*Decided.*", time: "11:26", now: "question", watch: { cx: 0.69, cy: 0.7, w: 0.5, rot: 6 } },
  { key: "bots", scene: "run.jpg", pos: "100% 100%", zoom: "140% auto", ink: "dark", title: "They work.\nYou *live.*", time: "5:48", now: "bots", watch: { cx: 0.71, cy: 0.71, w: 0.5, rot: 6 } },
  { key: "face", scene: "peak.jpg", pos: "100% 81%", zoom: "135% auto", title: "Great things,\non your *wrist.*", time: "7:15", face: true, watch: { cx: 0.69, cy: 0.7, w: 0.5, rot: 6 } },
];
const SCENES = path.join(HERE, "photos/free");
/**
 * THREE SHOTS IN BLIP'S DOTS: the set that is uploaded. A film's three (the wide shot, the close-up, the zoom on the wrist)
 * with the world drawn the way Blip is drawn: each photograph becomes dots, cream on black, amber where its light is warm
 * (dotsPage). The first two are silhouettes against a low sun, which is what a halftone this small can hold; the third is a
 * wrist with an Apple Watch, whose display is the one thing in the set not in dots: the app, sharp and in colour, saying
 * the work is done and shipped. The headline runs across the three as one sentence.
 *   scene | photo   the photograph (photos/free/); at: where in it the shot looks (shares, x then y)
 *   warm            how readily its warm light turns the dots amber; tone: its light before it becomes dots
 */
const SHOTS_SEQ = [
  { key: "wide", dots: true, scene: "cliff.jpg", at: [0.5, 0.2], warm: 2.6, tone: { lo: 0.1, hi: 0.82, gamma: 1.1 }, title: "Free to do\n*great things.*", live: { bot: "travel", text: "Booking the train home", done: 2 } },
  { key: "close", dots: true, scene: "peak.jpg", at: [0.5, 1], warm: 2.6, tone: { lo: 0.04, hi: 0.8, gamma: 0.95 }, title: "Your bots\n*do the work.*", live: { bot: "plan", text: "Planning tomorrow", done: 3 } },
  // The watch seen square on (photos/watch/wear-talk.jpg: a silver case and a white band), so its display is an upright
  // rectangle and its case a clean bright ring in the dots. One seen at an angle gave a skewed screen in a dark blob.
  { key: "done", dots: true, photo: "wear-talk.jpg", dir: path.join(HERE, "photos/watch"), title: "And it's\n*done.*", time: "9:41", done: true,
    warm: 3.2, tone: { lo: 0.1, hi: 0.8, gamma: 0.9 }, glow: { x: 0.5, y: 0.645, r: 0.3, haze: 0.14 },
    display: { size: [3200, 4798], c: [1648, 2076], ax: 0.65, ay: 89.76, a: 199.6, b: 243, glass: "#000000" }, view: { w: 0.44, y: 0.55 } },
];
// SET=free and SET=worn make the sets before it instead.
const SHOTS = { free: SHOTS_FREE, worn: SHOTS_WORN }[process.env.SET] ?? SHOTS_SEQ;

const PHOTOS = path.join(HERE, "photos/watch");
const CLAY_UL = url(path.join(OUT, "art/underline-c9683f.png"));
const fontsCss = `
  @font-face{font-family:"Geist";font-weight:100 900;src:url(${url(path.join(F, "Geist[wght].ttf"))}) format("truetype")}
  @font-face{font-family:"Caveat";font-weight:700;src:url(${url(path.join(F, "Caveat-Bold.woff2"))}) format("woff2")}
  h1 .hand{position:relative;display:inline-block;font-family:Caveat,cursive;font-weight:700;font-size:1.32em;line-height:.7;letter-spacing:-.005em;transform:rotate(-2.5deg) translateY(.02em);margin:0 .02em}
  h1 .ul{position:absolute;left:-6%;width:112%;bottom:-.2em;height:.28em;object-fit:fill}`;
const hand = (t, ul) => t.replace(/\n/g, "<br>").replace(/\*([^*]+)\*/g, (_, w) => `<span class="hand">${w}<img class="ul" src="${ul}"></span>`);

/** Now, when a job has just finished: the bot's face with its tick, what it says, and what was done. */
function doneHtml(w, h) {
  return `
    <div style="position:absolute;left:0;right:0;top:${h * 0.2}px;display:flex;flex-direction:column;align-items:center;text-align:center;padding:0 ${w * 0.07}px">
      <div style="position:relative;width:58px;height:58px">${img(FACE("code"), 58)}<span style="position:absolute;right:-7px;top:-7px">${check(24)}</span></div>
      <div style="margin-top:14px;font-size:27px;line-height:1.08;font-weight:700;letter-spacing:-.7px">Done and shipped</div>
      <div style="margin-top:9px;font-size:14px;line-height:1.25;color:${X0.meta}">Code bot · Cart fix is live</div>
    </div>`;
}

/** The app as the watch shows it: black, the time at the top right, and Talk (Blip), Now, or the watch face. */
function appPage(shot, w, h) {
  const pad = w * 0.06;
  let body = "";
  if (shot.blip) body = `<canvas id="c" style="position:absolute;left:0;top:0;width:${w}px;height:${h}px"></canvas>`;
  else if (shot.now === "question") body = `<div style="position:absolute;left:${pad}px;right:${pad}px;top:${h * 0.15}px;display:flex;flex-direction:column;gap:10px">${nowHtml(false, false, true)}</div>`;
  else if (shot.now === "bots") body = `<div style="position:absolute;left:${pad}px;right:${pad}px;top:${h * 0.38}px;display:flex;flex-direction:column;gap:22px">${nowHtml(true, true, true)}</div>`;
  else if (shot.face) body = faceHtml(w, h, shot.time);
  else if (shot.done) body = doneHtml(w, h);
  const clock = shot.face ? "" : `<div style="position:absolute;right:${w * 0.08}px;top:${h * 0.035}px;font-size:16px;font-weight:600">${shot.time}</div>`;
  return `<!doctype html><html><head><meta charset="utf-8"><style>${watchCss(w, h)}</style></head><body>
    ${body}${clock}
    <script>${BLIP}
      window.draw = function (spec) {
        var cv = document.getElementById("c"); if (!cv || !spec) return true;
        var dpr = window.devicePixelRatio || 1; cv.width = ${w} * dpr; cv.height = ${h} * dpr;
        var c = cv.getContext("2d"); c.setTransform(dpr, 0, 0, dpr, 0, 0);
        var p = movePose(spec.move, spec.t, spec.v), H = ${h} * (spec.size || 0.46);
        var st = Object.assign({}, p, { bob: p.bob * H, drop: 0, swayK: 0, walkK: 0, antWob: p.antWob * H, legs: p.legs.map(function (l) { return { th: l.th, lift: l.lift * H }; }) });
        BLIP_LOOK(c, { H: H, cell: Math.max(1.3, H / 60), x: ${w} / 2, y: ${h} - ${h} * (spec.foot || 0.05), st: st, t: spec.t, glow: p.glow || 0,
          padX: H * 0.22, padY: H * (0.2 + Math.max(0, p.headLift || 0)), lift: (p.hop || 0) * H, sx: 1 });
        return true;
      };
    </script></body></html>`;
}

/** One watch, its case alone (the crown and the side button, no band), its display the app's screen. sw: the display's width. */
function watchCase(x, y, sw, src, shadow) {
  const sh = sw * 514 / 422, bez = sw * 0.07, cw = sw + 2 * bez, ch = sh + 2 * bez;
  return `<div style="position:absolute;left:${x}px;top:${y}px;width:${cw}px;height:${ch}px">
    <div style="position:absolute;right:${-cw * 0.045}px;top:${ch * 0.22}px;width:${cw * 0.06}px;height:${ch * 0.16}px;border-radius:${cw * 0.02}px;background:repeating-linear-gradient(#55555a 0 ${cw * 0.006}px,#2e2e31 ${cw * 0.006}px ${cw * 0.012}px)"></div>
    <div style="position:absolute;right:${-cw * 0.022}px;top:${ch * 0.46}px;width:${cw * 0.03}px;height:${ch * 0.2}px;border-radius:${cw * 0.015}px;background:#2e2e31"></div>
    <div style="position:absolute;inset:0;border-radius:${cw * 0.24}px;background:linear-gradient(145deg,#4a4a4e,#161618 55%,#0c0c0d);box-shadow:inset 0 0 0 ${Math.max(1, cw * 0.004)}px rgba(255,255,255,.14),${shadow}"></div>
    <div style="position:absolute;left:${bez}px;top:${bez}px;width:${sw}px;height:${sh}px;border-radius:${sw * 0.2}px;overflow:hidden;background:#000">
      <img src="${src}" style="width:100%;height:100%;display:block"></div>
  </div>`;
}
const caseSize = (sw) => ({ cw: sw * 1.14, ch: sw * 514 / 422 + sw * 0.14 });

/** A watch shot: the photograph, tinted, the title, and the watch. The hero: the photograph and the title alone. */
// The look behind the watch (LOOK=arch|card|studio|paper|photo; arch unless set). arch: the photograph, graded as one
// shoot, in a tall arch on a warm charcoal, the watch standing in front of its foot. card: the photograph as a tilted print
// on warm paper, the watch over its corner. studio: a warm charcoal, lit from behind the
// watch in Blip's amber, with fine grain. paper: the iPhone set's white. photo: the photograph sharp, graded as one shoot
// (lifted blacks, a warm cast, a vignette, grain) and shaded only where the title sits. The hero is always its photograph.
const LOOK = process.env.LOOK || "frame";
// The watch case's height, as a share of the shot's, by look; and whether the title sits left (an editorial page) or centred.
const WATCH_H = { arch: 0.5, card: 0.5, bleed: 0.6, frame: 0.55 }[LOOK] ?? 0.56;
const LEFT = ["card", "bleed", "frame"].includes(LOOK);
const GRAIN = (o) => `<svg style="position:absolute;inset:0;width:100%;height:100%;opacity:${o};mix-blend-mode:overlay" xmlns="http://www.w3.org/2000/svg"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 .5  0 0 0 0 .5  0 0 0 0 .5  0 0 0 .7 0"/></filter><rect width="100%" height="100%" filter="url(#n)"/></svg>`;
/**
 * A photograph of a watch on a wrist, the app on its display. The photograph is turned, scaled and placed so that the display
 * is level, at view.w of the shot's width, its centre at view.y. Over the display goes a patch of the glass's own tone, a
 * little larger and soft at its edge, to take the photograph's screen away; the app's screen is screened over that, so its
 * black is the glass and nothing of it has an edge to line up.
 */
/** The 3D matrix that lays a W x H box onto four corners (top left, top right, bottom right, bottom left). */
function onto(q, W, H) {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q;
  const dx1 = x1 - x2, dx2 = x3 - x2, dy1 = y1 - y2, dy2 = y3 - y2, sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3;
  const den = dx1 * dy2 - dx2 * dy1, g = (sx * dy2 - dx2 * sy) / den, hh = (dx1 * sy - sx * dy1) / den;
  const a = x1 - x0 + g * x1, b = x3 - x0 + hh * x3, d = y1 - y0 + g * y1, e = y3 - y0 + hh * y3;
  return [a / W, d / W, 0, g / W, b / H, e / H, 0, hh / H, 0, 0, 1, 0, x0, y0, 0, 1];
}
/**
 * The display's four corners in its photograph. Given outright (display.quad) where the watch is seen at an angle and its
 * far side is smaller, or as a parallelogram from its centre, axes and half sizes where it is seen square on.
 */
function cornersOf(D) {
  if (D.quad) return D.quad;
  const r = (d) => d * Math.PI / 180, ex = [Math.cos(r(D.ax)), Math.sin(r(D.ax))], ey = [Math.cos(r(D.ay)), Math.sin(r(D.ay))];
  const pt = (u, v) => [D.c[0] + u * D.a * ex[0] + v * D.b * ey[0], D.c[1] + u * D.a * ex[1] + v * D.b * ey[1]];
  return [pt(-1, -1), pt(1, -1), pt(1, 1), pt(-1, 1)];
}
/** The photograph with the app on its watch, and nothing over it: turned, scaled and placed as view says. */
function wornLayer(shot, w, h, screen, filter, pad = 0, photoOnly = false) {
  const D = shot.display, V = shot.view, W = w + 2 * pad, H = h + 2 * pad, q = cornersOf(D);
  const len = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]), ang = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]);
  const c = [0, 1].map((n) => (q[0][n] + q[1][n] + q[2][n] + q[3][n]) / 4), width = (len(q[0], q[1]) + len(q[3], q[2])) / 2;
  // Level: the mean of how far its top edge and its left edge are from square.
  const turn = V.turn !== undefined ? V.turn * Math.PI / 180 : -(ang(q[0], q[1]) + ang(q[0], q[3]) - Math.PI / 2) / 2;
  const k = w * V.w / width, co = Math.cos(turn), si = Math.sin(turn);
  const tx = pad + w * (V.x ?? 0.5) - k * (co * c[0] - si * c[1]), ty = pad + h * V.y - k * (si * c[0] + co * c[1]);
  for (const [X, Y] of [[0, 0], [W, 0], [W, H], [0, H]]) {
    const dx = (X - tx) / k, dy = (Y - ty) / k, px = co * dx + si * dy, py = -si * dx + co * dy;
    if (px < 0 || py < 0 || px > D.size[0] || py > D.size[1]) throw new Error(`${shot.key}: the photograph does not cover the shot (${Math.round(px)}, ${Math.round(py)})`);
  }
  return `
    <div style="position:absolute;inset:${-pad}px;overflow:hidden;${photoOnly ? "" : `filter:${filter}`}">
      <div style="position:absolute;left:0;top:0;width:${D.size[0]}px;height:${D.size[1]}px;transform-origin:0 0;transform:matrix(${[k * co, k * si, -k * si, k * co, tx, ty].join(",")})">
        <img src="${url(path.join(shot.dir ?? PHOTOS, shot.photo))}" style="position:absolute;left:0;top:0;width:${D.size[0]}px;height:${D.size[1]}px;${photoOnly ? `filter:${filter}` : ""}">
        <div style="position:absolute;left:0;top:0;width:422px;height:514px;transform-origin:0 0;transform:matrix3d(${onto(q, 422, 514).join(",")})">
          <div style="position:absolute;inset:-12px;border-radius:86px;background:${D.glass};filter:blur(5px)"></div>
          <img src="${screen}" style="position:absolute;left:0;top:0;width:422px;height:514px;border-radius:74px;mix-blend-mode:screen;filter:brightness(1.12)">
        </div>
      </div>
    </div>`;
}
/**
 * A photograph of a watch on a wrist, the app on its display (the "worn" set). The photograph is turned, scaled and placed
 * so that the display is level, at view.w of the shot's width, its centre at view.y. Over the display goes a patch of the
 * glass's own tone, a little larger and soft at its edge, to take the photograph's screen away; the app's screen is
 * screened over that, so its black is the glass and nothing of it has an edge to line up.
 */
function worn(shot, w, h, screen) {
  return `${wornLayer(shot, w, h, screen, `brightness(.86) contrast(1.08) saturate(.92) sepia(.08)${shot.hero ? " blur(.7px)" : ""}`, shot.hero ? 12 : 0)}
    <div style="position:absolute;inset:0;background:rgb(190,92,36);mix-blend-mode:soft-light;opacity:${shot.hero ? 0.45 : 0.24}"></div>
    <div style="position:absolute;inset:0;background:${shot.hero
      ? "linear-gradient(180deg,rgba(14,9,6,.8) 0%,rgba(14,9,6,.3) 45%,rgba(14,9,6,.1) 62%,rgba(14,9,6,.55) 100%)"
      : "linear-gradient(180deg,rgba(14,9,6,.9) 0%,rgba(14,9,6,.72) 20%,rgba(14,9,6,.25) 34%,rgba(14,9,6,0) 44%),radial-gradient(120% 80% at 50% 68%,transparent 52%,rgba(10,6,3,.5) 100%)"}"></div>${GRAIN(0.1)}`;
}

function backdrop(shot, w, h, screen) {
  const photo = (sharp) => `<div style="position:absolute;inset:${sharp ? 0 : -12}px;background:url(${url(path.join(PHOTOS, shot.photo))}) center/cover;filter:brightness(.82) contrast(1.08) saturate(.92) sepia(.1)${sharp ? "" : " blur(.7px)"}"></div>
    <div style="position:absolute;inset:0;background:rgb(190,92,36);mix-blend-mode:soft-light;opacity:.45"></div>`;
  if (shot.display && screen) return worn(shot, w, h, screen);
  if (shot.hero) return `${photo(false)}
    <div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(14,9,6,.8) 0%,rgba(14,9,6,.3) 45%,rgba(14,9,6,.1) 62%,rgba(14,9,6,.55) 100%)"></div>${GRAIN(0.1)}`;
  if (LOOK === "paper") return `<div style="position:absolute;inset:0;background:#fff"></div>`;
  if (LOOK === "arch" || LOOK === "card") {
    const dark = LOOK === "arch";
    const ground = dark
      ? `<div style="position:absolute;inset:0;background:linear-gradient(180deg,#1c1714,#0e0b09)"></div>`
      : `<div style="position:absolute;inset:0;background:#F2ECE4"></div>`;
    const frame = dark
      ? `border-radius:${w}px ${w}px ${w * 0.05}px ${w * 0.05}px`
      : `border-radius:${w * 0.05}px;border:${w * 0.022}px solid #fff;box-shadow:0 ${h * 0.02}px ${h * 0.05}px rgba(60,30,10,.22);transform:rotate(-5deg)`;
    return `${ground}
      <div id="win" style="position:absolute;overflow:hidden;${frame}">
        <div style="position:absolute;inset:0;background:url(${url(path.join(PHOTOS, shot.photo))}) ${shot.focus ?? "center"}/${shot.zoom ?? "cover"} no-repeat;filter:brightness(.86) contrast(1.1) saturate(.9) sepia(.12)"></div>
        <div style="position:absolute;inset:0;background:rgb(190,92,36);mix-blend-mode:soft-light;opacity:.4"></div>
        <div style="position:absolute;inset:0;background:linear-gradient(180deg,transparent 55%,rgba(14,9,6,.35))"></div>
      </div>${GRAIN(dark ? 0.12 : 0.07)}`;
  }
  const graded = `<div style="position:absolute;inset:0;background:url(${url(path.join(PHOTOS, shot.photo))}) ${shot.focus ?? "center"}/${shot.zoom ?? "cover"} no-repeat;filter:brightness(.88) contrast(1.1) saturate(.92) sepia(.12)"></div>
        <div style="position:absolute;inset:0;background:rgb(190,92,36);mix-blend-mode:soft-light;opacity:.4"></div>`;
  if (LOOK === "bleed") return `<div style="position:absolute;inset:0;background:#0e0b09"></div>
      <div id="win" style="position:absolute;left:0;right:0;top:0;overflow:hidden">${graded}
        <div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(14,11,9,.85) 0%,rgba(14,11,9,.3) 30%,rgba(14,11,9,0) 48%,rgba(14,11,9,0) 62%,#0e0b09 100%)"></div>
      </div>
      <div id="glow" style="position:absolute;left:50%;width:${w * 1.1}px;height:${h * 0.5}px;transform:translateX(-50%);background:radial-gradient(closest-side,rgba(232,162,60,.28),rgba(201,104,63,.1) 55%,transparent)"></div>${GRAIN(0.11)}`;
  if (LOOK === "frame") return `<div style="position:absolute;inset:0;background:linear-gradient(180deg,#1c1714,#0e0b09)"></div>
      <div id="win" style="position:absolute;overflow:hidden;border-radius:${w}px ${w}px ${w * 0.04}px ${w * 0.04}px">${graded}
        <div style="position:absolute;inset:0;background:linear-gradient(180deg,transparent 50%,rgba(14,9,6,.45))"></div>
      </div>${GRAIN(0.12)}`;
  if (LOOK === "photo") return `${photo(true)}
    <div style="position:absolute;inset:0;background:radial-gradient(130% 90% at 50% 60%,transparent 40%,rgba(10,6,3,.55) 100%),linear-gradient(180deg,rgba(14,9,6,.78) 0%,rgba(14,9,6,.25) 34%,rgba(14,9,6,0) 55%)"></div>${GRAIN(0.1)}`;
  return `<div style="position:absolute;inset:0;background:linear-gradient(180deg,#1b1714 0%,#100d0b 55%,#0a0807 100%)"></div>
    <div style="position:absolute;left:50%;top:62%;width:${w * 1.5}px;height:${w * 1.5}px;transform:translate(-50%,-50%);background:radial-gradient(circle,rgba(232,162,60,.42) 0%,rgba(201,104,63,.16) 32%,transparent 60%)"></div>
    <div style="position:absolute;left:0;right:0;bottom:0;height:${h * 0.18}px;background:linear-gradient(180deg,transparent,rgba(232,162,60,.05))"></div>${GRAIN(0.12)}`;
}

/**
 * A shot of the "free" set: the photograph full bleed and sharp, shaded only under the headline and the watch, the
 * headline large at the top left, and the watch low and to the right, tilted a little, the app on its display.
 */
function scenePage(shot, w, h, screen) {
  const dark = shot.ink === "dark", ink = dark ? "#0A0A0A" : "#fff", W = shot.watch, pad = w * 0.075;
  const sw = W ? (w * W.w) / 1.14 : 0, { cw, ch } = caseSize(sw), grade = "contrast(1.06) saturate(1.08)";
  const shade = dark
    ? "linear-gradient(180deg,rgba(255,255,255,.55) 0%,rgba(255,255,255,.2) 30%,rgba(255,255,255,0) 46%)"
    : "linear-gradient(180deg,rgba(8,6,10,.62) 0%,rgba(8,6,10,.34) 26%,rgba(8,6,10,0) 46%,rgba(8,6,10,0) 62%,rgba(8,6,10,.38) 100%)";
  const head = shot.title ? `<div style="position:absolute;left:${pad}px;right:${pad}px;top:${h * 0.06}px">
    <h1 style="font-family:Geist,sans-serif;font-weight:800;font-size:${w * 0.132}px;line-height:1.03;letter-spacing:-.045em;color:${ink};${dark ? "" : "text-shadow:0 1px 10px rgba(0,0,0,.35)"}">${hand(shot.title, CLAY_UL)}</h1>${
    shot.sub ? `<div style="margin-top:${h * 0.022}px;font-family:Geist,sans-serif;font-weight:600;font-size:${w * 0.056}px;letter-spacing:-.01em;color:${dark ? "rgba(10,10,10,.75)" : "rgba(255,255,255,.9)"};${dark ? "" : "text-shadow:0 1px 8px rgba(0,0,0,.4)"}">${shot.sub}</div>` : ""}</div>` : "";
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    *{box-sizing:border-box;margin:0;padding:0} html,body{width:${w}px;height:${h}px;overflow:hidden;background:#000}
    body{position:relative;-webkit-font-smoothing:antialiased}${fontsCss}</style></head><body>
    ${shot.display
      ? wornLayer(shot, w, h, screen, grade)
      : shot.band
        ? `<div style="position:absolute;inset:-20px;background:url(${url(path.join(SCENES, shot.scene))}) ${shot.pos ?? "center"}/cover no-repeat;filter:${grade} blur(14px) brightness(.5)"></div>
    <div style="position:absolute;left:0;right:0;top:${h * (shot.band - 0.09)}px;bottom:0;background:url(${url(path.join(SCENES, shot.scene))}) ${shot.pos ?? "center"}/auto 100% no-repeat;filter:${grade};-webkit-mask-image:linear-gradient(180deg,transparent 0%,#000 16%);mask-image:linear-gradient(180deg,transparent 0%,#000 16%)"></div>`
        : `<div style="position:absolute;inset:0;background:url(${url(path.join(SCENES, shot.scene))}) ${shot.pos ?? "center"}/${shot.zoom ?? "cover"} no-repeat;filter:${grade}"></div>`}
    <div style="position:absolute;inset:0;background:${shade}"></div>${GRAIN(0.07)}
    ${head}
    ${W ? `<div style="position:absolute;left:${w * W.cx - cw / 2}px;top:${h * W.cy - ch / 2}px;width:${cw}px;height:${ch}px;transform:rotate(${W.rot ?? 0}deg)">
      ${watchCase(0, 0, sw, screen, `0 ${h * 0.03}px ${h * 0.09}px rgba(0,0,0,.6),0 0 ${h * 0.02}px rgba(0,0,0,.35)`)}
    </div>` : ""}
    <script>window.place = function () {};</script></body></html>`;
}

/**
 * DOTS: the three shots drawn the way Blip is drawn. Each photograph is turned into his dots (an 8 x 8 ordered dither of its
 * light, round dots on a grid, his cream on black), thinning out into the black under the headline. An amber glow, the
 * colour of his antenna, marks the watch in every shot: a spark on her wrist in the wide shot, larger in the close-up, and
 * in the third the watch itself, whose display is the one thing not in dots: the app, sharp and in colour.
 *   glow   where the watch is in the shot (x, y: shares of the shot) and how far its amber reaches (r, a share of the width)
 *   tone   the photograph's light before it becomes dots: lo and hi (what counts as black and as white), gamma
 */
function dotsPage(shot, w, h, screen) {
  const top = h * 0.26, ph = h - top, pad = w * 0.085;
  const tone = (t) => t.split("\n").map((l) => l.replace(/\*([^*]+)\*/g, `<span style="color:#fff">$1</span>`)).join("<br>");
  const file = path.join(shot.dir ?? SCENES, shot.scene ?? shot.photo);
  const data = `data:image/jpeg;base64,${fs.readFileSync(file).toString("base64")}`;
  // The third shot's photograph is placed by its watch (as wornLayer places it); the others cover the space below the headline.
  let place = null, overlay = "";
  if (shot.display) {
    const D = shot.display, V = shot.view, q = cornersOf(D);
    const len = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]), ang = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]);
    const c = [0, 1].map((n) => (q[0][n] + q[1][n] + q[2][n] + q[3][n]) / 4), width = (len(q[0], q[1]) + len(q[3], q[2])) / 2;
    const turn = V.turn !== undefined ? V.turn * Math.PI / 180 : -(ang(q[0], q[1]) + ang(q[0], q[3]) - Math.PI / 2) / 2;
    const k = w * V.w / width, co = Math.cos(turn), si = Math.sin(turn);
    const tx = w * (V.x ?? 0.5) - k * (co * c[0] - si * c[1]), ty = top + ph * V.y - k * (si * c[0] + co * c[1]);
    place = { k, co, si, tx, ty };
    overlay = `<div style="position:absolute;left:0;top:0;width:${D.size[0]}px;height:${D.size[1]}px;transform-origin:0 0;transform:matrix(${[k * co, k * si, -k * si, k * co, tx, ty].join(",")})">
      <div style="position:absolute;left:0;top:0;width:422px;height:514px;transform-origin:0 0;transform:matrix3d(${onto(q, 422, 514).join(",")})">
        <div style="position:absolute;inset:-5px;border-radius:79px;background:#000"></div>
        <img src="${screen}" style="position:absolute;left:0;top:0;width:422px;height:514px;border-radius:74px">
      </div></div>`;
  }
  const G = shot.glow, T = shot.tone ?? {};
  // live: a job as a Live Activity would show it, small and sharp at the foot of the shot: the bot's face with its working
  // dot, what it is doing, and the job's stage bar (the app's own, NowView's), in the bot's colour. done: how many of its five
  // stages are behind it. In the landscapes it is the bots for a day out (Travel bot, Plan Ease), not Xode: nobody on a cliff
  // is thinking about a cart's rounding.
  const L = shot.live, k = w / 211 * 0.7;
  // Each bot's own colour, as the watch app lifts it for a dark ground (Theme.swift, BotInk: 28% toward white).
  const tint = { code: [128, 159, 113], travel: [116, 151, 174], plan: [174, 148, 94], keybot: [193, 134, 113] }[L ? L.bot : "code"];
  const ink = `rgb(${tint.join(",")})`, soft = (a) => `rgba(${tint.join(",")},${a})`;
  const live = L ? `<div style="position:absolute;left:50%;bottom:${h * 0.05}px;transform:translateX(-50%);display:flex;align-items:center;gap:${7 * k}px;padding:${5 * k}px ${11 * k}px ${5 * k}px ${5 * k}px;border-radius:999px;background:rgba(8,8,8,.94);box-shadow:0 0 0 ${Math.max(0.5, 0.6 * k)}px rgba(255,255,255,.16),0 ${6 * k}px ${18 * k}px rgba(0,0,0,.55);font-family:Inter,sans-serif;color:#fff;white-space:nowrap">
      <div style="position:relative;flex:none;width:${20 * k}px;height:${20 * k}px"><img src="${FACE(L.bot)}" style="width:100%;height:100%;display:block"><span style="position:absolute;right:${-1 * k}px;top:${-1 * k}px;width:${5 * k}px;height:${5 * k}px;border-radius:50%;background:${ink};box-shadow:0 0 0 ${2 * k}px ${soft(0.25)}"></span></div>
      <div style="font-size:${10.5 * k}px;font-weight:600;letter-spacing:-.1px">${L.text}</div>
      <div style="display:flex;gap:${2 * k}px;margin-left:${2 * k}px">${[0, 1, 2, 3, 4].map((n) => `<div style="width:${9 * k}px;height:${3.5 * k}px;border-radius:${2 * k}px;background:${n < L.done ? ink : n === L.done ? `repeating-linear-gradient(135deg,${ink} 0 ${1.5 * k}px,${soft(0.5)} ${1.5 * k}px ${3 * k}px)` : X0.line}"></div>`).join("")}</div>
    </div>` : "";
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    @font-face{font-family:"Inter";font-weight:100 900;src:url(${url(path.join(F, "Inter-latin.woff2"))}) format("woff2")}
    *{box-sizing:border-box;margin:0;padding:0} html,body{width:${w}px;height:${h}px;overflow:hidden;background:#000}
    body{position:relative;-webkit-font-smoothing:antialiased}${fontsCss}</style></head><body>
    <canvas id="world" style="position:absolute;left:0;top:0;width:${w}px;height:${h}px"></canvas>
    ${G ? `<div style="position:absolute;left:${w * (G.x - G.r * 1.6)}px;top:${h * G.y - w * G.r * 1.6}px;width:${w * G.r * 3.2}px;height:${w * G.r * 3.2}px;border-radius:50%;background:radial-gradient(closest-side,rgba(232,162,60,${G.haze ?? 0.3}),rgba(232,162,60,.08) 55%,transparent);mix-blend-mode:screen"></div>` : ""}
    ${overlay}${live}
    <h1 style="position:absolute;left:${pad}px;right:${pad}px;top:${h * 0.068}px;font-family:Geist,sans-serif;font-weight:600;font-size:${w * 0.108}px;line-height:1.08;letter-spacing:-.035em;color:rgba(255,255,255,.5)">${tone(shot.title)}</h1>
    <script>
    window.place = async function () {
      var dpr = window.devicePixelRatio || 1, W = Math.round(${w} * dpr), H = Math.round(${h} * dpr), top = ${top} * dpr;
      var img = new Image(); img.src = ${JSON.stringify(data)}; await img.decode();
      var off = document.createElement("canvas"); off.width = W; off.height = H;
      var o = off.getContext("2d", { willReadFrequently: true }); o.fillStyle = "#000"; o.fillRect(0, 0, W, H);
      o.save(); o.beginPath(); o.rect(0, top, W, H - top); o.clip();
      var P = ${JSON.stringify(place)};
      if (P) { o.setTransform(dpr * P.k * P.co, dpr * P.k * P.si, -dpr * P.k * P.si, dpr * P.k * P.co, dpr * P.tx, dpr * P.ty); o.drawImage(img, 0, 0); }
      else {
        var pos = ${JSON.stringify(shot.at ?? [0.5, 0.5])}, z = ${shot.zoomBy ?? 1}, s = Math.max(W / img.width, (H - top) / img.height) * z;
        o.drawImage(img, (W - img.width * s) * pos[0], top + (H - top - img.height * s) * pos[1], img.width * s, img.height * s);
      }
      o.restore();
      var px = o.getImageData(0, 0, W, H).data;
      var cv = document.getElementById("world"); cv.width = W; cv.height = H;
      var c = cv.getContext("2d"); c.fillStyle = "#000"; c.fillRect(0, 0, W, H);
      // Blip's dither: the 8 x 8 Bayer matrix, a round dot where the light is over its threshold.
      var B = [0,32,8,40,2,34,10,42,48,16,56,24,50,18,58,26,12,44,4,36,14,46,6,38,60,28,52,20,62,30,54,22,3,35,11,43,1,33,9,41,51,19,59,27,49,17,57,25,15,47,7,39,13,45,5,37,63,31,55,23,61,29,53,21];
      // A whole number of pixels from dot to dot, at every size: a pitch between pixels beats against them and stripes the shot.
      var cell = ${Number(process.env.DOT_PITCH) || shot.pitch || 3}, lo = ${T.lo ?? 0.06}, hi = ${T.hi ?? 0.9}, gamma = ${T.gamma ?? 0.9}, fade = ${h * 0.17} * dpr;
      var sized = ${JSON.stringify((process.env.DOT_MODE || shot.mode || "sized") === "sized")};
      var G = ${JSON.stringify(G ?? null)}, gx = G ? G.x * W : 0, gy = G ? G.y * H : 0, gr = G ? G.r * W : 1;
      var cols = Math.ceil(W / cell), rows = Math.ceil(H / cell);
      for (var j = 0; j < rows; j++) for (var i = 0; i < cols; i++) {
        var x0 = Math.floor(i * cell), y0 = Math.floor(j * cell), x1 = Math.min(W, Math.floor((i + 1) * cell)), y1 = Math.min(H, Math.floor((j + 1) * cell));
        var sum = 0, n = 0, red = 0, blue = 0;
        for (var y = y0; y < y1; y++) for (var x = x0; x < x1; x++) { var q = (y * W + x) * 4; sum += 0.2126 * px[q] + 0.7152 * px[q + 1] + 0.0722 * px[q + 2]; red += px[q]; blue += px[q + 2]; n++; }
        if (!n) continue;
        var L = Math.pow(Math.min(1, Math.max(0, (sum / n / 255 - lo) / (hi - lo))), gamma);
        var cy = (j + 0.5) * cell, cx = (i + 0.5) * cell;
        // Out of the black under the headline: the dots thin out, they are not cut off.
        var f = Math.min(1, Math.max(0, (cy - top) / fade)); L *= f * f * (3 - 2 * f);
        // sized: every dot is drawn, as large as the light there (a halftone). Otherwise Blip's own: one size, there or not.
        var rad = cell * 0.4;
        if (sized) { rad = cell * 0.56 * Math.sqrt(L); if (rad < cell * 0.09) continue; }
        else if (L <= (B[(j % 8) * 8 + (i % 8)] + 0.5) / 64) continue;
        // Cream, and amber within the watch's glow.
        // And amber where the photograph's own light is warm (a low sun, a haze), by how warm (shot.warm).
        var a = 0; if (G) { var d = Math.hypot(cx - gx, cy - gy) / gr; a = Math.exp(-d * d); }
        a = Math.max(a, Math.min(1, Math.max(0, (red - blue) / n / 255 * ${shot.warm ?? 0})));
        c.fillStyle = "rgb(" + Math.round(236 + (240 - 236) * a) + "," + Math.round(229 + (168 - 229) * a) + "," + Math.round(214 + (60 - 214) * a) + ")";
        c.beginPath(); c.arc(cx, cy, rad, 0, Math.PI * 2); c.fill();
      }
      return true;
    };
    </script></body></html>`;
}

/** A watch shot: the backdrop, the title, and the watch. The hero: the photograph and the title alone. */
function shotPage(shot, w, h, screen) {
  if (shot.dots) return dotsPage(shot, w, h, screen);
  if (shot.scene || shot.cinema) return scenePage(shot, w, h, screen);
  const pad = w * 0.075, ink = (LOOK === "paper" || LOOK === "card") && !shot.hero ? "#0A0A0A" : "#fff";
  const bg = backdrop(shot, w, h, screen);
  const worn = !!shot.display && !shot.hero;
  const size = shot.hero ? w * 0.15 : worn ? w * 0.09 : w * (shot.size ?? 0.088);
  const head = `<div id="head" style="position:absolute;left:${pad}px;right:${pad}px;top:${shot.hero ? h * 0.07 : h * 0.055}px;${shot.hero || worn || LEFT ? "" : "text-align:center"}">
    <h1 style="font-family:Geist,sans-serif;font-weight:800;font-size:${size}px;line-height:${shot.line ?? 1.04};letter-spacing:-.04em;color:${ink};${ink === "#fff" ? "text-shadow:0 1px 8px rgba(0,0,0,.3)" : ""}">${hand(shot.title, CLAY_UL)}</h1>${
    shot.sub ? `<div style="margin-top:${h * 0.018}px;font-family:Geist,sans-serif;font-weight:500;font-size:${w * 0.054}px;line-height:1.3;letter-spacing:-.01em;text-wrap:balance;color:${ink === "#fff" ? "rgba(255,255,255,.72)" : "rgba(10,10,10,.65)"}">${shot.sub}</div>` : ""}</div>`;
  let dev = "";
  if (!shot.hero && !shot.display) {
    // Small, for room round it: the case a little over half the height, in the middle of what the title leaves (place()).
    const sw = (h * WATCH_H) / (514 / 422 + 0.14), { cw } = caseSize(sw);
    dev = `<div id="dev" style="position:absolute;left:0;top:0;width:${w}px">${watchCase((w - cw) / 2, 0, sw, screen, LOOK === "paper" || LOOK === "card" ? `0 ${h * 0.025}px ${h * 0.06}px rgba(0,0,0,.22)` : `0 ${h * 0.03}px ${h * 0.08}px rgba(0,0,0,.6)`)}</div>`;
  }
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    *{box-sizing:border-box;margin:0;padding:0} html,body{width:${w}px;height:${h}px;overflow:hidden;background:#000}
    body{position:relative;-webkit-font-smoothing:antialiased}${fontsCss}</style></head><body>${bg}${head}${dev}
    <script>window.place = function () {
      var d = document.getElementById("dev"); if (!d) return;
      var b = document.getElementById("head").getBoundingClientRect().bottom, ch = ${shot.hero ? 0 : h * WATCH_H};
      var win = document.getElementById("win");
      if (win && "${LOOK}" === "bleed") {
        // The photograph from the top down to the watch's middle, fading into the ground; the watch straddles it, lit from below.
        var top = ${h * 0.955} - ch;
        d.style.top = top + "px"; win.style.height = (top + ch * 0.62) + "px";
        var g = document.getElementById("glow"); g.style.top = (top + ch * 0.55) + "px";
      } else if (win && "${LOOK}" === "frame") {
        // A wide arch under the title; the watch smaller, low and to the right, over the arch's corner.
        var top = b + ${h * 0.04}, ww = ${w * 0.86}, cw = ch * 1.14 / (514 / 422 + 0.14);
        Object.assign(win.style, { left: ${w * 0.07} + "px", width: ww + "px", top: top + "px", height: (${h * 0.9} - top) + "px" });
        d.style.top = (${h * 0.975} - ch) + "px";
        d.style.left = (${w} - cw * 1.05 - ${w * 0.035} - (${w} - cw) / 2) + "px";
      } else if (win && "${LOOK}" === "arch") {
        // The arch: from under the title to near the foot; the watch stands in front of its lower half.
        var top = b + ${h * 0.04}, ww = ${w * 0.74};
        Object.assign(win.style, { left: (${w} - ww) / 2 + "px", width: ww + "px", top: top + "px", height: (${h * 0.9} - top) + "px" });
        d.style.top = (${h * 0.965} - ch) + "px";
      } else if (win) {
        // The card: a print, tilted, up and to the right; the watch over its lower left.
        var top = b + ${h * 0.05}, ww = ${w * 0.66};
        Object.assign(win.style, { left: ${w * 0.27} + "px", width: ww + "px", top: top + "px", height: (${h * 0.74} - top) + "px" });
        d.style.top = (${h * 0.965} - ch) + "px"; d.style.left = -${w * 0.13} + "px";
      } else d.style.top = (b + (${h} - b - ch) / 2 + ${h * 0.01}) + "px";
    };</script></body></html>`;
}

// ------------------------------------------------------------------ the iPhone frame, in build.mjs's look
function framePage(W, H, panel) {
  const u = W / 1320, tall = H / W > 2;
  const head = { top: (tall ? 150 : 92) * u, left: (tall ? 84 : 72) * u, size: (tall ? 104 : 96) * u };
  const ul = url(path.join(OUT, "art/underline-0a0a0a.png"));
  // The watch shots' Talk photograph on the iPhone set's white: a tall panel under the headline, Blip on the wrist's watch.
  const top = head.top + head.size * 2.55, left = head.left, pw = W - left * 2, ph = H - top - (tall ? 150 : 92) * u;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    *{box-sizing:border-box;margin:0;padding:0}
    html,body{width:${W}px;height:${H}px;overflow:hidden;background:#FFFFFF}
    body{position:relative;font-family:Geist,sans-serif;color:#0A0A0A;-webkit-font-smoothing:antialiased}${fontsCss}
  </style></head><body>
    <h1 style="position:absolute;left:${head.left}px;right:${120 * u}px;top:${head.top}px;font-weight:800;font-size:${head.size}px;line-height:1.02;letter-spacing:-.045em">${hand("Talk to it on\nyour *wrist*", ul)}</h1>
    <img src="${panel}" style="position:absolute;left:${left}px;top:${top}px;width:${pw}px;height:${ph}px;object-fit:cover;border-radius:${44 * u}px;box-shadow:0 ${30 * u}px ${80 * u}px rgba(0,0,0,.18)">
  </body></html>`;
}
const framePanel = (W, H) => { const u = W / 1320, tall = H / W > 2, hs = (tall ? 104 : 96) * u, ht = (tall ? 150 : 92) * u, l = (tall ? 84 : 72) * u;
  return { w: W - l * 2, h: H - (ht + hs * 2.55) - ht }; };

// ------------------------------------------------------------------ run
const { chromium } = playwright();
const browser = await chromium.launch();
// A page is written to a file and opened from there: a page set from a string has no origin, and may load no file beside it.
const pages = fs.mkdtempSync(path.join(OUT, ".watch-pages-"));
// The working folders go even when a shot fails (a photograph that cannot cover its shot stops the build).
const working = [pages];
process.on("exit", () => { for (const d of working) fs.rmSync(d, { recursive: true, force: true }); });
let n = 0;
async function open(page, html) {
  const file = path.join(pages, `p${n++}.html`);
  fs.writeFileSync(file, html);
  await page.goto(url(file), { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
}
// The app's screens first, at 4x (the 422 x 514 display, twice over): every watch shot and the iPhone frame show one. The
// hero's is Blip listening, bigger, as it reads on a watch seen across a photograph.
const tmp = fs.mkdtempSync(path.join(OUT, ".watch-"));
working.push(tmp);
const screens = {};
const FRAME_SHOT = SHOTS_FREE.find((s) => s.key === "talk");
for (const shot of [...new Set([...SHOTS, FRAME_SHOT])].filter((s) => !s.hero && (s.blip || s.now || s.face || s.done)).concat([{ key: "talkBig", time: "8:42", blip: { move: "listen", t: 0.62, v: 0.85, size: 0.62, foot: 0.07 } }, { key: "hero", time: "6:30", blip: { move: "listen", t: 0.62, v: 0.85, size: 0.72, foot: 0.1 } }])) {
  const w = 211, h = 257;
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 4 });
  await open(page, appPage(shot, w, h));
  await page.evaluate((spec) => window.draw(spec), shot.blip ?? null);
  screens[shot.key] = path.join(tmp, `${shot.key}.png`);
  fs.writeFileSync(screens[shot.key], await page.screenshot({ type: "png" }));
  await page.close();
}
// Every size App Store Connect takes for an Apple Watch (developer.apple.com, "Screenshot specifications"); ONE of them is
// uploaded, the same for every localisation:
//   422 x 514  Ultra 4, Ultra 3          410 x 502  Ultra 2, Ultra         416 x 496  Series 12, 11, 10
//   396 x 484  Series 9, 8, 7            368 x 448  Series 6, 5, 4, SE     312 x 390  Series 3, 2, 1
const ALL_SIZES = [[422, 514], [410, 502], [416, 496], [396, 484], [368, 448], [312, 390]];
// ONLY=422x514 makes one size (while a look is being worked on); every size otherwise.
const SIZES = process.env.ONLY ? ALL_SIZES.filter(([a, b]) => `${a}x${b}` === process.env.ONLY) : ALL_SIZES;
for (const [pw, ph] of SIZES) {
  const dir = path.join(OUT, `watch-${pw}x${ph}`);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const w = pw / 2, h = ph / 2;
  for (const [i, shot] of SHOTS.entries()) {
    const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
    const scr = screens[shot.screenOf ?? shot.key];
    await open(page, shotPage(shot, w, h, scr && url(scr)));
    await page.evaluate(() => window.place());
    const file = path.join(dir, `${String(i + 1).padStart(2, "0")}-${shot.key}.png`);
    fs.writeFileSync(file, rgbPng(await page.screenshot({ type: "png" })));
    console.log(`ok\t${path.relative(OUT, file)}\t${pw}x${ph}`);
    await page.close();
  }
}
const fdir = path.join(OUT, "watch-frame");
fs.mkdirSync(fdir, { recursive: true });
for (const [name, W, H] of [["ios-6.9", 1320, 2868], ["ios-6.5", 1284, 2778]]) {
  // The panel: the Talk shot, its title left out, drawn at the panel's size.
  const P = framePanel(W, H), talk = FRAME_SHOT;
  const pp = await browser.newPage({ viewport: { width: Math.round(P.w / 2), height: Math.round(P.h / 2) }, deviceScaleFactor: 2 });
  // The Talk shot without its words, the watch upright and in the middle of the panel.
  await open(pp, shotPage({ ...talk, title: "", sub: "", view: { w: 0.5, y: 0.5 }, watch: { cx: 0.5, cy: 0.66, w: 0.6, rot: 0 } }, Math.round(P.w / 2), Math.round(P.h / 2), url(screens[talk.screenOf ?? talk.key])));
  const panel = path.join(tmp, `panel-${name}.png`);
  fs.writeFileSync(panel, await pp.screenshot({ type: "png" }));
  await pp.close();
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  await open(page, framePage(W, H, url(panel)));
  const file = path.join(fdir, `${name}.png`);
  fs.writeFileSync(file, rgbPng(await page.screenshot({ type: "png" })));
  console.log(`ok\t${path.relative(OUT, file)}\t${W}x${H}`);
  await page.close();
}
fs.rmSync(tmp, { recursive: true, force: true });
fs.rmSync(pages, { recursive: true, force: true });
await browser.close();
