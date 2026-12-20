// THE APPLE WATCH SHOTS: the watch app's screens for App Store Connect, and one iPhone frame in the listing's look.
//
//   node tools/media/store/watch.mjs
//
// What it makes, in tools/media/store/out/ (RGB PNG, no alpha, sRGB):
//   watch-422x514/NN-<key>.png   Apple Watch Ultra 3 and 4 (the size App Store Connect lists first)
//   watch-416x496/NN-<key>.png   Apple Watch Series 10 to 12
//   watch-frame/ios-6.9.png      1320 x 2868, and ios-6.5.png 1284 x 2778: the iPhone frame for the watch, in build.mjs's look
//
// App Store Connect takes ONE watch size for every localisation: upload one folder, in its order. The App Store draws its
// own watch round them, so they are the screen alone, edge to edge, as watchOS shows the app (its clock top right).
//
// The screens are drawn as the watch app draws them (TAILZU-I-WATCH watch/: TalkView, NowView, Theme, BlipView): its
// palette and sizes in points, at the watch's 2x; Blip by the desktop's own figure and dither and the app's moves
// (watch-blip.js), each shot a chosen moment of its move. The watch app's text is the system font; Inter stands in for it.
// The iPhone frame is build.mjs's look: white paper, the heavy Geist headline with one word by hand (Caveat) over the
// brush underline in ink (it is no one bot's), and the watch big.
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
  .clock{position:absolute;right:${w * 0.075}px;top:${h * 0.03}px;font-size:${h * 0.066}px;font-weight:600;letter-spacing:-.01em}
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
function nowHtml(answered, faces = true) {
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
    <div style="display:flex;gap:8px;align-items:center">${img(FACE("code"), 26)}${stageBar}</div>
    ${faces ? "" : "<!--"}<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;justify-items:center">
      ${mark(img(FACE("code"), 30), answered ? workDot : needsDot)}
      ${mark(img(FACE("plan"), 30), "", true)}
      ${mark(gym, "", true)}
      <div style="position:relative;width:30px;height:30px">${img(FACE("tailzu"), 30)}<span style="position:absolute;right:-3px;top:-3px">${check(13)}</span></div>
    </div>${faces ? "" : "-->"}`;
}

/** The watch face with X0's complications: inline, the rectangle, the circle. */
function faceHtml(w, h) {
  return `
    <div style="position:absolute;left:${w * 0.1}px;top:${h * 0.07}px;font-size:${h * 0.055}px;font-weight:700;white-space:nowrap">Code bot needs you</div>
    <div style="position:absolute;right:${w * 0.09}px;top:${h * 0.15}px;font-size:${h * 0.2}px;font-weight:500;letter-spacing:-.03em">10:09</div>
    <div style="position:absolute;left:${w * 0.09}px;right:${w * 0.08}px;top:${h * 0.43}px">
      <div style="font-size:${h * 0.066}px;font-weight:700;letter-spacing:-.3px">Code bot needs you</div>
      <div style="font-size:${h * 0.055}px;line-height:1.25;color:${X0.meta};margin-top:2px">Round the cart total per item, or once at the end?</div>
    </div>
    <div style="position:absolute;left:50%;bottom:${h * 0.07}px;transform:translateX(-50%);width:${h * 0.2}px;height:${h * 0.2}px;border-radius:50%;background:#262628;display:flex;align-items:center;justify-content:center;gap:4px">
      <span style="width:5px;height:5px;border-radius:50%;background:#fff"></span><span style="font-size:${h * 0.085}px;font-weight:700">1</span>
    </div>`;
}

/**
 * The shots, in their order. Blip's are a moment of a move: the move, seconds into it, the voice (0..1), and his size as
 * the watch sizes him (body.js: listening 130, speaking 122, thinking 116, waiting 112, of 46% of the screen's height).
 */
const SHOTS = [
  { key: "listen", blip: { move: "listen", t: 0.62, v: 0.85, size: 130 } },
  { key: "think", blip: { move: "monk", t: 2.35, v: 0, size: 116 } },
  { key: "answer", blip: { move: "explain", t: 1.25, v: 0.7, size: 122 } },
  { key: "now", now: false, faces: false },
  { key: "bots", now: true },
  { key: "periscope", blip: { move: "periscope", t: 1.55, v: 0, size: 112 } },
  { key: "face", face: true },
];

function screenPage(shot, w, h) {
  let body;
  if (shot.blip) {
    body = `<canvas id="c" style="position:absolute;left:0;top:0;width:${w}px;height:${h}px"></canvas>`;
  } else if (shot.face) {
    body = faceHtml(w, h);
  } else {
    body = `<div style="position:absolute;inset:0;padding:${h * 0.13}px ${w * 0.085}px 0;display:flex;flex-direction:column;gap:10px">${nowHtml(shot.now, shot.faces !== false)}</div>`;
  }
  return `<!doctype html><html><head><meta charset="utf-8"><style>${watchCss(w, h)}</style></head><body>
    ${body}${shot.face ? "" : `<div class="clock">10:09</div>`}
    <script>${BLIP}
      window.draw = function (spec) {
        var cv = document.getElementById("c"); if (!cv) return true;
        var dpr = window.devicePixelRatio || 1; cv.width = ${w} * dpr; cv.height = ${h} * dpr;
        var c = cv.getContext("2d"); c.setTransform(dpr, 0, 0, dpr, 0, 0);
        var p = movePose(spec.move, spec.t, spec.v), H = ${h} * 0.46 * spec.size / 130;
        var st = Object.assign({}, p, { bob: p.bob * H, drop: 0, swayK: 0, walkK: 0, antWob: p.antWob * H, legs: p.legs.map(function (l) { return { th: l.th, lift: l.lift * H }; }) });
        BLIP_LOOK(c, { H: H, cell: Math.max(1.3, H / 60), x: ${w} / 2, y: ${h} - ${h} * 0.05, st: st, t: spec.t, glow: p.glow || 0,
          padX: H * 0.22, padY: H * (0.2 + Math.max(0, p.headLift || 0)), lift: (p.hop || 0) * H, sx: 1 });
        return true;
      };
    </script></body></html>`;
}

// ------------------------------------------------------------------ the iPhone frame, in build.mjs's look
function framePage(W, H, shots) {
  const u = W / 1320, tall = H / W > 2;
  const head = { top: (tall ? 150 : 92) * u, left: (tall ? 84 : 72) * u, size: (tall ? 104 : 96) * u };
  const ul = url(path.join(OUT, "art/underline-0a0a0a.png"));
  // The big watch: its screen the listening Blip; a second, smaller, behind it with Now's question.
  const watch = (x, y, sw, src, z, rot) => {
    const sh = sw * 514 / 422, bez = sw * 0.07, cw = sw + 2 * bez, ch = sh + 2 * bez, band = cw * 0.78;
    return `<div style="position:absolute;left:${x}px;top:${y}px;width:${cw}px;height:${ch}px;z-index:${z};transform:rotate(${rot}deg)">
      <div style="position:absolute;left:${(cw - band) / 2}px;top:${-ch * 0.3}px;width:${band}px;height:${ch * 0.4}px;border-radius:${band * 0.1}px ${band * 0.1}px 0 0;background:linear-gradient(#1f1f22,#2c2c2f)"></div>
      <div style="position:absolute;left:${(cw - band) / 2}px;bottom:${-ch * 0.3}px;width:${band}px;height:${ch * 0.4}px;border-radius:0 0 ${band * 0.1}px ${band * 0.1}px;background:linear-gradient(#2c2c2f,#1f1f22)"></div>
      <div style="position:absolute;right:${-cw * 0.045}px;top:${ch * 0.22}px;width:${cw * 0.06}px;height:${ch * 0.16}px;border-radius:${cw * 0.02}px;background:repeating-linear-gradient(#4a4a4e 0 3px,#2e2e31 3px 6px)"></div>
      <div style="position:absolute;right:${-cw * 0.022}px;top:${ch * 0.46}px;width:${cw * 0.03}px;height:${ch * 0.2}px;border-radius:${cw * 0.015}px;background:#2e2e31"></div>
      <div style="position:absolute;inset:0;border-radius:${cw * 0.24}px;background:linear-gradient(145deg,#3a3a3d,#141416 60%);box-shadow:0 ${30 * u}px ${70 * u}px rgba(0,0,0,.28)"></div>
      <div style="position:absolute;left:${bez}px;top:${bez}px;width:${sw}px;height:${sh}px;border-radius:${sw * 0.2}px;overflow:hidden;background:#000">
        <img src="${src}" style="width:100%;height:100%;display:block"></div>
    </div>`;
  };
  const big = 700 * u, small = 490 * u;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    @font-face{font-family:"Geist";font-weight:100 900;src:url(${url(path.join(F, "Geist[wght].ttf"))}) format("truetype")}
    @font-face{font-family:"Caveat";font-weight:700;src:url(${url(path.join(F, "Caveat-Bold.woff2"))}) format("woff2")}
    *{box-sizing:border-box;margin:0;padding:0}
    html,body{width:${W}px;height:${H}px;overflow:hidden;background:#FFFFFF}
    body{position:relative;font-family:Geist,sans-serif;color:#0A0A0A;-webkit-font-smoothing:antialiased}
    h1 .hand{position:relative;display:inline-block;font-family:Caveat,cursive;font-weight:700;font-size:1.34em;line-height:.7;letter-spacing:-.005em;transform:rotate(-2.5deg) translateY(.02em);margin:0 .02em}
    h1 .ul{position:absolute;left:-6%;width:112%;bottom:-.2em;height:.28em;object-fit:fill}
  </style></head><body>
    <h1 style="position:absolute;left:${head.left}px;right:${120 * u}px;top:${head.top}px;font-weight:800;font-size:${head.size}px;line-height:1.02;letter-spacing:-.045em">Talk to it on<br>your <span class="hand">wrist<img class="ul" src="${ul}"></span></h1>
    ${watch(W - small * 1.14 - 40 * u, H * 0.625, small, shots.now, 1, 5)}
    ${watch(56 * u, H * 0.33, big, shots.listen, 2, -4)}
  </body></html>`;
}

// ------------------------------------------------------------------ run
const { chromium } = playwright();
const browser = await chromium.launch();
// A page is written to a file and opened from there: a page set from a string has no origin, and may load no file beside it.
const pages = fs.mkdtempSync(path.join(OUT, ".watch-pages-"));
let n = 0;
async function open(page, html) {
  const file = path.join(pages, `p${n++}.html`);
  fs.writeFileSync(file, html);
  await page.goto(url(file), { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
}
const shotFiles = {};
for (const [pw, ph] of [[422, 514], [416, 496]]) {
  const dir = path.join(OUT, `watch-${pw}x${ph}`);
  fs.mkdirSync(dir, { recursive: true });
  const w = pw / 2, h = ph / 2;
  for (const [i, shot] of SHOTS.entries()) {
    const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
    await open(page, screenPage(shot, w, h));
    await page.evaluate((spec) => window.draw(spec), shot.blip ?? null);
    const file = path.join(dir, `${String(i + 1).padStart(2, "0")}-${shot.key}.png`);
    fs.writeFileSync(file, rgbPng(await page.screenshot({ type: "png", omitBackground: false })));
    console.log(`ok\t${path.relative(OUT, file)}\t${pw}x${ph}`);
    await page.close();
  }
}
// The frame's two screens, drawn big enough for it (the 422 x 514 screen at 4x).
const tmp = fs.mkdtempSync(path.join(OUT, ".watch-"));
for (const key of ["listen", "now"]) {
  const shot = SHOTS.find((s) => s.key === key), w = 211, h = 257;
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 4 });
  await open(page, screenPage(shot, w, h));
  await page.evaluate((spec) => window.draw(spec), shot.blip ?? null);
  shotFiles[key] = path.join(tmp, `${key}.png`);
  fs.writeFileSync(shotFiles[key], await page.screenshot({ type: "png" }));
  await page.close();
}
const fdir = path.join(OUT, "watch-frame");
fs.mkdirSync(fdir, { recursive: true });
for (const [name, W, H] of [["ios-6.9", 1320, 2868], ["ios-6.5", 1284, 2778]]) {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  await open(page, framePage(W, H, { listen: url(shotFiles.listen), now: url(shotFiles.now) }));
  const file = path.join(fdir, `${name}.png`);
  fs.writeFileSync(file, rgbPng(await page.screenshot({ type: "png" })));
  console.log(`ok\t${path.relative(OUT, file)}\t${W}x${H}`);
  await page.close();
}
fs.rmSync(tmp, { recursive: true, force: true });
fs.rmSync(pages, { recursive: true, force: true });
await browser.close();
