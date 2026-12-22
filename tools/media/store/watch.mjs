// THE APPLE WATCH SHOTS: the watch app's screens for App Store Connect, and one iPhone frame in the listing's look.
//
//   node tools/media/store/watch.mjs
//
// What it makes, in tools/media/store/out/ (RGB PNG, no alpha, sRGB):
//   watch-422x514/NN-<key>.png   Apple Watch Ultra 3 and 4 (the size App Store Connect lists first)
//   watch-416x496/NN-<key>.png   Apple Watch Series 10 to 12
//   watch-frame/ios-6.9.png      1320 x 2868, and ios-6.5.png 1284 x 2778: the iPhone frame for the watch, in build.mjs's look
//
// App Store Connect takes ONE watch size for every localisation: upload one folder, in its order. Each is the listing's look
// on a photograph (photos/watch/, from Pexels, credited there), blurred a little and tinted: a title (heavy Geist, one word by
// hand in Caveat over the clay brush) and one watch, its case alone, its display the app exactly as it is: black, the time,
// and Blip in a moment of his move, or Now, or the watch face with X0's complications. Nothing is laid over the app. The
// first is the hero: a person looking at their watch, tinted and softened, and the title alone.
//
// The app's parts are drawn as the watch app draws them (TAILZU-I-WATCH watch/: NowView, Theme, BlipView): its palette and
// point sizes at the watch's 2x; Blip by the desktop's own figure and dither and the app's moves (watch-blip.js). The watch
// app's text is the system font; Inter stands in for it.
// The iPhone frame is build.mjs's look: white paper, the heavy Geist headline with one word by hand over the brush in ink
// (it is no one bot's), and the Talk photograph, Blip on its watch, as a tall panel.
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
const SHOTS = [
  // The hero's watch shows the app: Talk's screen, set into the photograph's display (its corners in the photograph's pixels).
  { key: "wrist", photo: "wrist.jpg", hero: true, title: "X0, on\nyour *wrist*", screenOf: "hero",
    display: { size: [1600, 2400], quad: [[752, 1268], [974, 1237], [1001, 1494], [776, 1509]] } },
  // Worn: each a photograph of an Apple Watch on a wrist, cropped close (view: the photograph's point at the watch, and how many
  // of its pixels span the shot), the app's screen set onto its display.
  { key: "talk", photo: "wear-talk.jpg", title: "Just *talk*", sub: "It works it out, and answers out loud", time: "8:42", screenOf: "talkBig",
    display: { size: [1600, 2399], quad: [[702, 900], [942, 900], [941, 1174], [716, 1174]] }, view: { cx: 822, cy: 1037, w: 760, y: 0.63 },
    blip: { move: "listen", t: 0.62, v: 0.85 } },
  { key: "now", photo: "wear-tap.jpg", title: "Answer in *one tap*", time: "11:26", now: "question",
    display: { size: [1600, 2400], quad: [[627, 960], [907, 934], [922, 1292], [632, 1272]] }, view: { cx: 775, cy: 1110, w: 820, y: 0.62 } },
  { key: "bots", photo: "wear-run.jpg", title: "Your bots at a *glance*", time: "5:48", now: "bots",
    display: { size: [1600, 2400], quad: [[502, 775], [832, 837], [780, 1235], [417, 1155]] }, view: { cx: 625, cy: 1000, w: 900, y: 0.62 } },
  { key: "face", photo: "wear-palm.jpg", title: "On your watch *face*", time: "7:15", face: true,
    display: { size: [1600, 2844], quad: [[560, 1187], [910, 1360], [780, 1732], [415, 1565]] }, view: { cx: 660, cy: 1460, w: 1000, y: 0.62 } },
];

const PHOTOS = path.join(HERE, "photos/watch");
const CLAY_UL = url(path.join(OUT, "art/underline-c9683f.png"));
const fontsCss = `
  @font-face{font-family:"Geist";font-weight:100 900;src:url(${url(path.join(F, "Geist[wght].ttf"))}) format("truetype")}
  @font-face{font-family:"Caveat";font-weight:700;src:url(${url(path.join(F, "Caveat-Bold.woff2"))}) format("woff2")}
  h1 .hand{position:relative;display:inline-block;font-family:Caveat,cursive;font-weight:700;font-size:1.32em;line-height:.7;letter-spacing:-.005em;transform:rotate(-2.5deg) translateY(.02em);margin:0 .02em}
  h1 .ul{position:absolute;left:-6%;width:112%;bottom:-.2em;height:.28em;object-fit:fill}`;
const hand = (t, ul) => t.replace(/\n/g, "<br>").replace(/\*([^*]+)\*/g, (_, w) => `<span class="hand">${w}<img class="ul" src="${ul}"></span>`);

/** The app as the watch shows it: black, the time at the top right, and Talk (Blip), Now, or the watch face. */
function appPage(shot, w, h) {
  const pad = w * 0.06;
  let body = "";
  if (shot.blip) body = `<canvas id="c" style="position:absolute;left:0;top:0;width:${w}px;height:${h}px"></canvas>`;
  else if (shot.now === "question") body = `<div style="position:absolute;left:${pad}px;right:${pad}px;top:${h * 0.15}px;display:flex;flex-direction:column;gap:10px">${nowHtml(false, false, true)}</div>`;
  else if (shot.now === "bots") body = `<div style="position:absolute;left:${pad}px;right:${pad}px;top:${h * 0.34}px;display:flex;flex-direction:column;gap:22px">${nowHtml(true, true, true)}</div>`;
  else if (shot.face) body = faceHtml(w, h, shot.time);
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
function backdrop(shot, w, h, screen) {
  const photo = (sharp) => `<div style="position:absolute;inset:${sharp ? 0 : -12}px;background:url(${url(path.join(PHOTOS, shot.photo))}) center/cover;filter:brightness(.82) contrast(1.08) saturate(.92) sepia(.1)${sharp ? "" : " blur(.7px)"}"></div>
    <div style="position:absolute;inset:0;background:rgb(190,92,36);mix-blend-mode:soft-light;opacity:.45"></div>`;
  if (shot.display && screen) return `
    <div id="ph" style="position:absolute;inset:-12px;overflow:hidden;filter:brightness(.84) contrast(1.08) saturate(.92) sepia(.1)${shot.hero ? " blur(.7px)" : ""}">
      <img id="phimg" src="${url(path.join(PHOTOS, shot.photo))}" style="position:absolute;left:0;top:0;transform-origin:0 0">
      <div id="scr" style="position:absolute;left:0;top:0;width:422px;height:514px;transform-origin:0 0;border-radius:70px;overflow:hidden;background:#000;filter:brightness(1.35)">
        <img src="${screen}" style="width:100%;height:100%;display:block">
        <div style="position:absolute;inset:0;background:linear-gradient(155deg,rgba(255,255,255,.14) 0%,rgba(255,255,255,.03) 38%,transparent 60%)"></div>
      </div>
    </div>
    <div style="position:absolute;inset:0;background:rgb(190,92,36);mix-blend-mode:soft-light;opacity:.45"></div>
    <div style="position:absolute;inset:0;background:${shot.hero
      ? "linear-gradient(180deg,rgba(14,9,6,.8) 0%,rgba(14,9,6,.3) 45%,rgba(14,9,6,.1) 62%,rgba(14,9,6,.55) 100%)"
      : "linear-gradient(180deg,rgba(14,9,6,.82) 0%,rgba(14,9,6,.45) 24%,rgba(14,9,6,0) 42%),radial-gradient(120% 80% at 50% 62%,transparent 50%,rgba(10,6,3,.5) 100%)"}"></div>${GRAIN(0.1)}
    <script>
      // Cover the frame with the photograph, then warp the screen (422 x 514) onto the display's four corners.
      (function () {
        var D = ${JSON.stringify(shot.display)}, ph = document.getElementById("ph"), W = ph.clientWidth, H = ph.clientHeight;
        var V = ${JSON.stringify(shot.view ?? null)}, k, ox, oy;
        if (V) {
          // The watch where the shot wants it, the photograph never short of an edge.
          k = Math.max(W / V.w, W / D.size[0], H / D.size[1]);
          ox = Math.min(0, Math.max(W - D.size[0] * k, W / 2 - V.cx * k));
          oy = Math.min(0, Math.max(H - D.size[1] * k, H * V.y - V.cy * k));
        } else { k = Math.max(W / D.size[0], H / D.size[1]); ox = (W - D.size[0] * k) / 2; oy = (H - D.size[1] * k) / 2; }
        var im = document.getElementById("phimg"); im.style.width = D.size[0] * k + "px"; im.style.height = D.size[1] * k + "px";
        im.style.left = ox + "px"; im.style.top = oy + "px";
        var q = D.quad.map(function (p) { return [ox + p[0] * k, oy + p[1] * k]; });
        // The homography from the unit square to q, then scaled from 422 x 514.
        var x0 = q[0][0], y0 = q[0][1], x1 = q[1][0], y1 = q[1][1], x2 = q[2][0], y2 = q[2][1], x3 = q[3][0], y3 = q[3][1];
        var dx1 = x1 - x2, dx2 = x3 - x2, dy1 = y1 - y2, dy2 = y3 - y2, sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3;
        var den = dx1 * dy2 - dx2 * dy1, g = (sx * dy2 - dx2 * sy) / den, hh = (dx1 * sy - sx * dy1) / den;
        var a = x1 - x0 + g * x1, b = x3 - x0 + hh * x3, d = y1 - y0 + g * y1, e = y3 - y0 + hh * y3;
        var sw = 1 / 422, sh = 1 / 514;
        var m = [a * sw, d * sw, 0, g * sw, b * sh, e * sh, 0, hh * sh, 0, 0, 1, 0, x0, y0, 0, 1];
        document.getElementById("scr").style.transform = "matrix3d(" + m.join(",") + ")";
      })();
    </script>`;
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

/** A watch shot: the backdrop, the title, and the watch. The hero: the photograph and the title alone. */
function shotPage(shot, w, h, screen) {
  const pad = w * 0.075, ink = (LOOK === "paper" || LOOK === "card") && !shot.hero ? "#0A0A0A" : "#fff";
  const bg = backdrop(shot, w, h, screen);
  const worn = !!shot.display && !shot.hero;
  const size = shot.hero ? w * 0.15 : worn ? w * 0.1 : w * (shot.size ?? 0.088);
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
const screens = {};
for (const shot of [...SHOTS.filter((s) => !s.hero), { key: "talkBig", time: "8:42", blip: { move: "listen", t: 0.62, v: 0.85, size: 0.62, foot: 0.07 } }, { key: "hero", time: "6:30", blip: { move: "listen", t: 0.62, v: 0.85, size: 0.72, foot: 0.1 } }]) {
  const w = 211, h = 257;
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 4 });
  await open(page, appPage(shot, w, h));
  await page.evaluate((spec) => window.draw(spec), shot.blip ?? null);
  screens[shot.key] = path.join(tmp, `${shot.key}.png`);
  fs.writeFileSync(screens[shot.key], await page.screenshot({ type: "png" }));
  await page.close();
}
for (const [pw, ph] of [[422, 514], [416, 496]]) {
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
  const P = framePanel(W, H), talk = SHOTS.find((s) => s.key === "talk");
  const pp = await browser.newPage({ viewport: { width: Math.round(P.w / 2), height: Math.round(P.h / 2) }, deviceScaleFactor: 2 });
  await open(pp, shotPage({ ...talk, title: "", sub: "", view: { ...talk.view, w: 520, y: 0.52 } }, Math.round(P.w / 2), Math.round(P.h / 2), url(screens[talk.screenOf])));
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
