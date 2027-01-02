/** HTML for one store shot, in a 1320-wide design space. */

const FONTS = `
@font-face{font-family:Instr;src:url(/fonts/InstrumentSerif-Regular.ttf)}
@font-face{font-family:Instr;font-style:italic;src:url(/fonts/InstrumentSerif-Italic.ttf)}
@font-face{font-family:Geist;font-weight:100 900;src:url(/fonts/Geist.ttf)}
@font-face{font-family:GeistMono;font-weight:100 900;src:url(/fonts/GeistMono.ttf)}`;

const DEVICE = {
  ios: { w: 402, h: 874, screenR: 60, bezel: 17, rim: 5 },
  android: { w: 412, h: 892, screenR: 38, bezel: 17, rim: 5 },
};

// ---------------------------------------------------------------- status bar, cameras, keyboard

const iosBar = `
<div style="position:absolute;left:0;width:138px;top:19px;text-align:center;font:600 17px/22px Geist;color:#000;letter-spacing:-.2px">9:41</div>
<div style="position:absolute;left:138px;top:11px;width:126px;height:37px;border-radius:19px;background:#000"></div>
<svg style="position:absolute;left:296px;top:23px" width="80" height="14" viewBox="0 0 80 14">
  <g fill="#000"><rect x="0" y="8" width="3.2" height="4.4" rx="1"/><rect x="4.9" y="6" width="3.2" height="6.4" rx="1"/><rect x="9.8" y="3.6" width="3.2" height="8.8" rx="1"/><rect x="14.7" y="1.2" width="3.2" height="11.2" rx="1"/>
  <path d="M32.4 3.4c2.7 0 5.2 1 7.1 2.8l1.4-1.4C38.6 2.6 35.6 1.3 32.4 1.3s-6.2 1.3-8.5 3.5l1.4 1.4c1.9-1.8 4.4-2.8 7.1-2.8zm0 3.6c1.7 0 3.3.7 4.5 1.8l1.4-1.4c-1.6-1.5-3.6-2.4-5.9-2.4s-4.3.9-5.9 2.4l1.4 1.4c1.2-1.1 2.8-1.8 4.5-1.8zm0 3.5c-.8 0-1.5.3-2 .8l2 2.1 2-2.1c-.5-.5-1.2-.8-2-.8z"/></g>
  <rect x="48" y="1" width="25" height="12" rx="3.8" fill="none" stroke="#000" stroke-opacity=".4"/><rect x="50" y="3" width="21" height="8" rx="2.2" fill="#000"/><path d="M74.5 5v4c.8-.3 1.4-1.1 1.4-2s-.6-1.7-1.4-2z" fill="#000" fill-opacity=".45"/>
</svg>`;
const iosHome = `<div style="position:absolute;left:131.5px;bottom:8px;width:139px;height:5px;border-radius:3px;background:#000"></div>`;

const androidBar = `
<div style="position:absolute;left:26px;top:11px;font:600 14px/20px Geist;color:#111">9:41</div>
<div style="position:absolute;left:199px;top:13px;width:15px;height:15px;border-radius:50%;background:#000;box-shadow:0 0 0 2px #111"></div>
<svg style="position:absolute;left:334px;top:14px" width="56" height="14" viewBox="0 0 56 14">
  <g fill="#111"><path d="M7.5 12.6 0 4.2C2 2.5 4.6 1.5 7.5 1.5s5.5 1 7.5 2.7z"/><path d="M19 12.5 31 1.5v11z"/>
  <rect x="40" y="2" width="8" height="11" rx="1.4"/><rect x="42.2" y=".6" width="3.6" height="2" rx=".6"/></g>
</svg>`;
const androidHome = `<div style="position:absolute;left:152px;bottom:8px;width:108px;height:4px;border-radius:2px;background:#111"></div>`;

/** The mic in its listening state: the mark's bars at the centre, its ring of ticks around them. */
function mic() {
  const ticks = Array.from({ length: 42 }, (_, k) => {
    const a = (k / 42) * Math.PI * 2;
    const crest = (x) => Math.max(0, Math.cos(x)) ** 3;
    const len = 1.3 + 3.2 * (0.6 * crest(a * 2 - 1.1) + 0.4 * crest(a * 3 + 1.9));
    const r0 = 14.6 - len / 2, r1 = 14.6 + len / 2;
    return `<line x1="${21 + r0 * Math.cos(a)}" y1="${21 + r0 * Math.sin(a)}" x2="${21 + r1 * Math.cos(a)}" y2="${21 + r1 * Math.sin(a)}"/>`;
  }).join("");
  const bars = [28, 36, 41, 46, 43, 34, 28].map((v, i) => { const h = (v / 46) * 13; return `<rect x="${13.1 + i * 2.4}" y="${21 - h / 2}" width="1.5" height="${h}" rx=".75"/>`; }).join("");
  return `<svg width="42" height="42" viewBox="0 0 42 42"><circle cx="21" cy="21" r="21" fill="#1B1712"/><g stroke="#F4F1EA" stroke-width=".9" stroke-linecap="round">${ticks}</g><g fill="#E8A23C">${bars}</g></svg>`;
}

/** The app's own keyboard (targets/keyboard/default-config.json, light): status, tools row, QWERTY. */
export function keyboard({ w = 402, status = "Listening…", tone = "Casual", home = 34, bar = iosHome } = {}) {
  const K = (label, flex = 1, o = {}) => `<div style="${o.w ? `width:${o.w}px;flex:none` : `flex:${flex} 1 0`};height:44px;border-radius:5px;background:${o.fn ? "rgba(255,255,255,.42)" : "rgba(255,255,255,.93)"};box-shadow:0 1px 0 rgba(0,0,0,.3);display:flex;align-items:center;justify-content:center;font:400 ${o.size ?? 23}px/1 Geist;color:#000;padding-bottom:${o.lift ?? 0}px;box-sizing:border-box">${label}</div>`;
  const row = (inner) => `<div style="display:flex;gap:6px;height:44px">${inner}</div>`;
  const gap = (f) => `<div style="flex:${f} 1 0;margin:0 -3px"></div>`;
  const letters = (s) => [...s].map((c) => K(c, 1, { lift: 2 })).join("");
  const shift = `<svg width="20" height="20" viewBox="0 0 24 24"><path d="M12 3.5 3.5 12.5H8V19h8v-6.5h4.5z" fill="none" stroke="#000" stroke-width="1.8" stroke-linejoin="round"/></svg>`;
  const del = `<svg width="24" height="18" viewBox="0 0 26 18"><path d="M8 1.5h15a1.8 1.8 0 0 1 1.8 1.8v11.4a1.8 1.8 0 0 1-1.8 1.8H8L1 9z" fill="none" stroke="#000" stroke-width="1.7" stroke-linejoin="round"/><path d="m12.5 6 6 6m0-6-6 6" stroke="#000" stroke-width="1.7" stroke-linecap="round"/></svg>`;
  const globe = `<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="1.5"><circle cx="12" cy="12" r="9.5"/><path d="M2.5 12h19M12 2.5c3.2 3 3.2 16 0 19M12 2.5c-3.2 3-3.2 16 0 19"/></svg>`;
  return `<div style="position:relative;width:${w}px;background:#D1D4DA;padding:8px 3px 4px;box-sizing:border-box;display:flex;flex-direction:column;gap:10px">
    <div style="height:26px;display:flex;align-items:center;justify-content:center;font:500 12px/1 Geist;color:#6d6d72">${status}</div>
    <div style="display:flex;gap:8px;height:44px;padding:1px 4px;align-items:center">${mic()}<div style="flex:1"></div><div style="width:96px;height:36px;border-radius:18px;background:#fff;border:1px solid rgba(0,0,0,.16);display:flex;align-items:center;justify-content:center;font:500 13px/1 Geist;color:#000;box-sizing:border-box">${tone}</div></div>
    ${row(letters("qwertyuiop"))}
    ${row(gap(0.5) + letters("asdfghjkl") + gap(0.5))}
    ${row(K(shift, 1.35, { fn: true }) + gap(0.22) + letters("zxcvbnm") + gap(0.22) + K(del, 1.35, { fn: true }))}
    ${row(K("123", 2.4, { fn: true, size: 16 }) + K(globe, 0, { fn: true, w: 40 }) + K(".", 1.29, { fn: true, size: 20 }) + K("space", 5.2, { size: 15 }) + K("@", 1.29, { fn: true, size: 18 }) + K("return", 2.4, { fn: true, size: 15 }))}
    <div style="height:${home - 10}px"></div>${bar}
  </div>`;
}

// ---------------------------------------------------------------- the device

/** A phone holding `inner` (screen points), `sw` wide on the canvas, its top at `top`. */
export function device({ platform, inner, sw, top, accent, left, dw = 1320, glow = 0.5 }) {
  const D = DEVICE[platform], k = sw / D.w, sh = D.h * k;
  const pad = D.bezel + D.rim, W = sw + 2 * pad, H = sh + 2 * pad, R = D.screenR * k + pad;
  const x = left ?? (dw - W) / 2;
  const btn = (side, y, h) => `<div style="position:absolute;${side}:-5px;top:${y}px;width:8px;height:${h}px;border-radius:4px;background:linear-gradient(${side === "left" ? 90 : 270}deg,#8b8b90,#2c2c30)"></div>`;
  const buttons = platform === "ios" ? btn("left", 340, 70) + btn("left", 470, 140) + btn("left", 640, 140) + btn("right", 520, 220) : btn("right", 420, 130) + btn("right", 620, 230);
  return `<div style="position:absolute;left:${x}px;top:${top}px;width:${W}px;height:${H}px">
    <div style="position:absolute;inset:-2px;border-radius:${R + 2}px;box-shadow:0 70px 150px rgba(0,0,0,.72),0 24px 60px rgba(0,0,0,.55),0 -18px 180px -30px ${accent}${Math.round(glow * 255).toString(16).padStart(2, "0")}"></div>
    ${buttons}
    <div style="position:absolute;inset:0;border-radius:${R}px;background:linear-gradient(150deg,#a9a9ae 0%,#4a4a4f 9%,#1c1c1f 30%,#121214 70%,#3c3c41 91%,#8e8e93 100%)"></div>
    <div style="position:absolute;inset:${D.rim}px;border-radius:${R - D.rim}px;background:#000;box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.08)"></div>
    <div style="position:absolute;left:${pad}px;top:${pad}px;width:${sw}px;height:${sh}px;border-radius:${D.screenR * k}px;overflow:hidden;background:#fff">
      <div style="position:absolute;left:0;top:0;width:${D.w}px;height:${D.h}px;transform:scale(${k});transform-origin:0 0">${inner}${platform === "ios" ? iosBar : androidBar}</div>
    </div></div>`;
}

// ---------------------------------------------------------------- the desktop window

/** The app's window (`src` is 1440x900) with the system's own title bar, `w` wide on the canvas. */
export function deskWindow({ src, w, top, os, accent, dw }) {
  const k = w / 1440, bar = os === "mac" ? 46 : 52, h = (900 + bar) * k, x = (dw - w) / 2, r = (os === "mac" ? 18 : 14) * k;
  const title = os === "mac"
    ? `<div style="position:absolute;left:22px;top:16px;display:flex;gap:12px">${["#FF5F57", "#FEBC2E", "#28C840"].map((c) => `<i style="width:14px;height:14px;border-radius:50%;background:${c}"></i>`).join("")}</div>
       <div style="position:absolute;left:0;right:0;top:13px;text-align:center;font:600 16px/20px Geist;color:#3a3a3c">X0 Bot</div>`
    : `<img src="/assets/app-icon.png" style="position:absolute;left:18px;top:14px;width:24px;height:24px;border-radius:6px">
       <div style="position:absolute;left:52px;top:16px;font:500 15px/20px Geist;color:#1b1b1b">X0 Bot</div>
       <svg style="position:absolute;right:0;top:0" width="198" height="52" viewBox="0 0 198 52" stroke="#1b1b1b" stroke-width="1.3" fill="none"><path d="M28 26h12M94 20h12v12H94zM160 20l12 12m0-12-12 12"/></svg>`;
  return `<div style="position:absolute;left:${x}px;top:${top}px;width:${w}px;height:${h}px;border-radius:${r}px;box-shadow:0 50px 110px rgba(0,0,0,.72),0 16px 44px rgba(0,0,0,.5),0 -14px 150px -30px ${accent}66,0 0 0 1px rgba(255,255,255,.14)">
    <div style="position:absolute;left:0;top:0;width:1440px;height:${900 + bar}px;transform:scale(${k});transform-origin:0 0;border-radius:${r / k}px;overflow:hidden;background:#fff">
      <div style="position:relative;height:${bar}px;background:${os === "mac" ? "#F3F2F1" : "#F9F9F9"};border-bottom:1px solid #E7E6E4;box-sizing:border-box">${title}</div>
      <img src="${src}" style="display:block;width:1440px;height:900px">
    </div></div>`;
}

export const screenImg = (src, h) => `<img src="${src}" style="display:block;width:100%${h ? `;height:${h}px` : ""}">`;
export const homeBar = (platform) => (platform === "ios" ? iosHome : androidHome);

// ---------------------------------------------------------------- photo, type, page

function photo(p, dw, dh) {
  if (!p) return "";
  const w = p.w * p.s, h = p.h * p.s;
  const left = Math.min(0, Math.max(dw - w, p.tx - p.fx * w)), top = p.ty - p.fy * h;
  const masks = [];
  if (top > 0) masks.push(`linear-gradient(180deg,transparent 0,#000 ${Math.min(260, h * 0.2)}px)`);
  if (top + h < dh) masks.push(`linear-gradient(0deg,transparent 0,#000 ${Math.min(320, h * 0.22)}px)`);
  const mask = masks.length ? `-webkit-mask-image:${masks.join(",")};${masks.length > 1 ? "-webkit-mask-composite:source-in;" : ""}` : "";
  return `<img src="/graded/${p.file}.jpg" style="position:absolute;left:${left}px;top:${top}px;width:${w}px;height:${h}px;${p.bright ? `filter:brightness(${p.bright});` : ""}${mask}">`;
}

export function headline({ kicker, head, accent, top = 150, size = 138, kick = 30, gap = 34 }) {
  return `<div style="position:absolute;left:0;right:0;top:${top}px;text-align:center;z-index:5">
    <div style="display:inline-flex;align-items:center;gap:${kick * 0.53}px;font:500 ${kick}px/1 GeistMono;letter-spacing:.3em;text-transform:uppercase;color:${accent}"><i style="width:${kick * 0.43}px;height:${kick * 0.43}px;border-radius:50%;background:${accent};box-shadow:0 0 18px ${accent}"></i><span style="margin-right:-.3em">${kicker}</span></div>
    <h1 style="margin:${gap}px 0 0;font:400 ${size}px/1.0 Instr;letter-spacing:-.012em;color:#FCFBF8;text-shadow:0 3px 34px rgba(0,0,0,.45)">${head}</h1>
  </div>`;
}

export function page(shot, T) {
  const { dw, dh } = T;
  const a = shot.accent;
  const [f0, f1] = shot.fade ?? [dh * 0.4, dh * 0.62];
  const body = shot.body(T);
  return `<!doctype html><html><head><meta charset="utf-8"><style>${FONTS}
  html,body{margin:0;width:${T.w}px;height:${T.h}px;overflow:hidden;background:#050506}
  #c{position:absolute;left:0;top:0;width:${dw}px;height:${dh}px;overflow:hidden;transform:scale(${T.zoom});transform-origin:0 0;background:#050506;-webkit-font-smoothing:antialiased;text-rendering:geometricPrecision}
  h1 em{font-style:italic;color:${a}}
  </style></head><body><div id="c">
    ${photo(shot.photo, dw, dh)}
    <div style="position:absolute;left:0;right:0;top:0;height:${shot.scrimH ?? 860}px;${shot.noHead ? "display:none;" : ""}background:linear-gradient(180deg,rgba(3,3,5,${shot.scrim ?? 0.86}) 0%,rgba(3,3,5,${(shot.scrim ?? 0.86) * 0.68}) 50%,rgba(3,3,5,0) 100%)"></div>
    <div style="position:absolute;left:0;right:0;top:${f0}px;bottom:0;background:linear-gradient(180deg,rgba(5,5,6,0) 0,rgba(5,5,6,${shot.floor ?? 0.97}) ${f1 - f0}px)"></div>
    <div style="position:absolute;inset:0;background:radial-gradient(130% 75% at 50% 38%,rgba(0,0,0,0) 55%,rgba(0,0,0,.5) 100%)"></div>
    <div style="position:absolute;inset:0;background:url(/graded/grain.png);mix-blend-mode:overlay;opacity:.2"></div>
    ${shot.noHead ? "" : headline({ kicker: shot.kicker, head: shot.head, accent: a, ...(T.headline ?? {}) })}
    ${body}
  </div></body></html>`;
}
