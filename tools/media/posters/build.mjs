#!/usr/bin/env node
/**
 * X0 Bot's posters on the night artwork: ten of them, each with its own line.
 *
 *   PW_ROOT=<dir with playwright> node tools/media/posters/build.mjs [--only=name,name]
 *
 * plate/ holds each artwork with nothing set on it (the earlier keyboard posters'
 * words and mark taken out; their buttons and cards are still in the picture and
 * are covered here by X0 Bot's own, drawn a little larger in the same place).
 * Everything X0 Bot says is set here as type, so it stays sharp and can be reworded:
 *
 *   the headline   Instrument Serif, and under it the punchline by hand
 *                  (Caveat Brush) over the brand's clay brush stroke
 *   the small line Geist
 *   what was said  by hand, on a dark card; what Keylessbord wrote, in type, on a
 *                  paper card with its face (app/faces/face-clay.png)
 *   the lockup     the app's icon and its name; "Your team of bots"
 *
 * Faces come from node_modules/@fontsource (package.json) and ../trailer/fonts.
 * Writes out/x0-<name>.jpg at `k` times the plate's size (the small plates at 3).
 */
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(process.env.PW_ROOT || here, "/"));
const { chromium } = require("playwright");
const media = path.resolve(here, ".."), url = (p) => "file://" + path.resolve(media, p), fs_ = (p) => url("node_modules/@fontsource/" + p);
const only = (process.argv.find((a) => a.startsWith("--only=")) || "").slice(7).split(",").filter(Boolean);

const TAG = ["Your team", "of bots"];
const TRY = "Try X0 Bot free";

/**
 * A poster: its plate and size (w, h in the plate's own pixels; k the output scale), then what is set on it.
 *   head    { x, y (top), serif: [lines], size, hand, handSize, col (the width it must fit), dim (the serif lines said under the breath) }
 *   sub     { x, y, lines, size, caps }
 *   lock    { x | cx, y (centre), icon, name, stack }        tag { right, y, size }
 *   cta     { x, y, w, h }  covers the old button              url { x | right, y, size }
 *   said / wrote  { x, y, w, h, text, size }  cover the old cards
 */
const POSTERS = [
  // "Say it. It's handled": one scene, four shapes.
  { name: "say-it-square", plate: "square-talk", w: 1254, h: 1254, k: 2,
    head: { x: 100, y: 262, serif: ["Say it."], size: 128, hand: "It’s handled", handSize: 96, col: 335 },
    sub: { x: 102, gap: 40, lines: ["Trips, reminders, notes, replies.", "Say it once.", "The right bot picks it up."], size: 25 },
    lock: { cx: 627, y: 1108, icon: 62, name: 48 }, tag: { cx: 627, y: 1176, size: 16, one: true } },
  { name: "say-it-desk", plate: "square-desk", w: 1254, h: 1254, k: 2,
    head: { x: 100, y: 222, serif: ["Say it."], size: 156, hand: "It’s handled", handSize: 112, col: 390 },
    sub: { x: 102, gap: 46, lines: ["Think out loud. Ramble if you must.", "The right bot picks it up", "and gets it done."], size: 26 },
    lock: { x: 100, y: 100, icon: 56, name: 44 }, tag: { x: 104, y: 770, size: 15, one: true, rule: true }, sticker: { x: 1166, y: 934, w: 64 } },
  { name: "say-it-wide", plate: "wide-talk", w: 1728, h: 910, k: 2,
    head: { x: 200, y: 138, serif: ["Say it."], size: 132, hand: "It’s handled", handSize: 104, col: 370 },
    sub: { x: 202, gap: 38, lines: ["Trips, reminders, notes, replies.", "Say it once.", "The right bot picks it up."], size: 23 },
    lock: { cx: 864, y: 794, icon: 56, name: 44 }, tag: { cx: 864, y: 852, size: 15, one: true } },
  { name: "say-it-tall", plate: "tall-talk", w: 941, h: 1672, k: 2,
    head: { x: 70, y: 506, serif: ["Say it."], size: 112, hand: "It’s handled", handSize: 84, col: 290 },
    sub: { x: 72, gap: 34, lines: ["Trips, reminders, notes, replies.", "Say it once.", "The right bot picks it up."], size: 21 },
    lock: { cx: 470, y: 1500, icon: 60, name: 44, stack: true }, tag: { cx: 470, y: 1604, size: 15, one: true } },
  // Six scenes, six lines.
  { name: "ramble-on", plate: "moon-chair", w: 509, h: 1024, k: 3,
    head: { x: 38, y: 118, serif: ["Ramble on."], size: 66, hand: "We’re on it", handSize: 62, col: 250 },
    sub: { x: 39, gap: 24, lines: ["Say it the way it comes.", "Your bots keep only", "what you meant."], size: 15.5 },
    lock: { x: 38, y: 50, icon: 30, name: 22 }, tag: { right: 478, y: 36, size: 8.2 },
    cta: { x: 36, y: 930, w: 190, h: 54 }, url: { right: 474, y: 963, size: 15 } },
  { name: "messy-head", plate: "window-cat", w: 384, h: 510, k: 3,
    head: { x: 38, y: 306, serif: ["Messy head."], size: 52, hand: "Sorted day", handSize: 56, col: 250 },
    sub: { x: 39, y: 450, lines: ["Say all of it.", "Each bot takes its own."], size: 12.5 },
    lock: { x: 26, y: 36, icon: 26, name: 19 }, cta: { x: 209, y: 452, w: 142, h: 40, small: true } },
  { name: "talk-messy", plate: "lamp-desk", w: 386, h: 575, k: 3,
    head: { x: 38, y: 88, serif: ["Talk messy."], size: 58, hand: "Send it clean", handSize: 52, col: 236 },
    sub: { x: 39, gap: 20, lines: ["Um, uh, wait, no, actually…", "Keylessbord keeps only what you meant."], size: 12.2 },
    lock: { x: 38, y: 46, icon: 26, name: 19 }, tag: { right: 364, y: 30, size: 7 },
    said: { x: 37, y: 306, w: 188, h: 95, size: 13.6, text: "hey so um can you send me that file whenever you get a chance also can you check the other one thanks" },
    wrote: { x: 37, y: 405, w: 188, h: 96, size: 10.2, text: "Hey, could you send me that file when you get a chance? Also, could you check the other one? Thanks!" },
    cta: { x: 36, y: 511, w: 158, h: 45, small: true } },
  { name: "say-it-once", plate: "sunset-mug", w: 386, h: 445, k: 3,
    head: { x: 38, y: 68, serif: ["Say it once."], size: 54, hand: "It gets done", handSize: 50, col: 208 },
    sub: { x: 39, y: 200, lines: ["Speak anywhere.", "The right bot picks it up."], size: 13 },
    lock: { x: 38, y: 36, icon: 26, name: 19 }, tag: { right: 358, y: 28, size: 7 },
    cta: { x: 36, y: 376, w: 160, h: 45, small: true } },
  { name: "faster-than-fingers", plate: "night-typing", w: 1024, h: 1536, k: 2,
    head: { x: 106, y: 214, serif: ["Faster than", "your fingers."], size: 138, hand: "Just say it", handSize: 150, col: 760 },
    sub: { x: 108, gap: 44, lines: ["Hold the key. Say it.", "Keylessbord types it clean."], size: 17, caps: true },
    lock: { x: 94, y: 96, icon: 58, name: 42 }, tag: { right: 952, y: 68, size: 13 },
    said: { x: 213, y: 763, w: 354, h: 174, size: 25.5, text: "ok so the deck is like almost done um can we push the review to thursday and tell priya i’ll send it tonight" },
    wrote: { x: 213, y: 957, w: 354, h: 182, size: 20.5, text: "The deck is almost done. Can we push the review to Thursday? Priya, I’ll send it tonight." },
    cta: { x: 94, y: 1407, w: 270, h: 68 }, url: { right: 952, y: 1440, size: 14, caps: true } },
  { name: "um-uh-wait", plate: "window-shadow", w: 941, h: 1672, k: 2,
    head: { x: 86, y: 268, serif: ["Um, uh, wait,", "no, actually…"], size: 106, hand: "Got it", handSize: 170, col: 640, dim: true },
    sub: { x: 88, gap: 36, lines: ["Ramble all you like.", "X0 Bot keeps only what you meant."], size: 27 },
    lock: { x: 86, y: 80, icon: 46, name: 36 }, tag: { right: 872, y: 58, size: 12.5 },
    said: { x: 88, y: 786, w: 380, h: 170, size: 28, text: "um uh wait no actually tell them friday works not thursday and say sorry for the back and forth" },
    wrote: { x: 88, y: 988, w: 380, h: 162, size: 22, text: "Friday works for me, not Thursday. Sorry for the back and forth!", arrow: true },
    cta: { x: 76, y: 1458, w: 338, h: 79, hand: true }, url: { x: 90, y: 1598, size: 13, caps: true },
    chips: { x: 470, y: 1490, w: 418, items: [["Keylessbord", "writes"], ["Nudj", "plans"], ["Nomaz", "travels"], ["Xode", "codes"]] } },
];

const css = `
@font-face{font-family:Geist;font-weight:100 900;src:url(${url("trailer/fonts/Geist[wght].ttf")}) format("truetype")}
@font-face{font-family:Serif;font-weight:400;src:url(${fs_("instrument-serif/files/instrument-serif-latin-400-normal.woff2")}) format("woff2")}
@font-face{font-family:Brush;font-weight:400;src:url(${fs_("caveat-brush/files/caveat-brush-latin-400-normal.woff2")}) format("woff2")}
@font-face{font-family:Hand;font-weight:700;src:url(${url("trailer/fonts/Caveat-Bold.woff2")}) format("woff2")}
@font-face{font-family:Brico;font-weight:800;src:url(${fs_("bricolage-grotesque/files/bricolage-grotesque-latin-800-normal.woff2")}) format("woff2")}
*{margin:0;padding:0;box-sizing:border-box}
body{background:#000;overflow:hidden}
#p{position:relative;overflow:hidden;font-family:Geist,system-ui,sans-serif;color:#fff;--cream:#FBF2E2;--ink:#0A0A0A;--clay:#C9683F}
#p>*{position:absolute}
img.plate{inset:0;width:100%;height:100%}
.head{white-space:nowrap}
.serif{width:fit-content;font-family:Serif,Georgia,serif;font-weight:400;line-height:.95;letter-spacing:-.018em;text-shadow:0 .03em .26em rgba(0,0,0,.6),0 1px 2px rgba(0,0,0,.4)}
.dim .serif{color:rgba(255,255,255,.5)}
.handwrap{position:relative;display:inline-block;transform:rotate(-3.5deg);transform-origin:0 100%;margin-top:.02em}
.hand{position:relative;display:block;font-family:Brush,cursive;line-height:1.02;color:#FFEBCB;text-shadow:0 .03em .22em rgba(0,0,0,.65),0 1px 2px rgba(0,0,0,.45)}
.ul{position:absolute;left:-2%;width:106%;bottom:-.02em;height:.24em;filter:drop-shadow(0 2px 8px rgba(0,0,0,.45))}
.sub{font-weight:400;white-space:nowrap;line-height:1.42;color:rgba(255,255,255,.9);text-shadow:0 1px .8em rgba(0,0,0,.75),0 1px 2px rgba(0,0,0,.5)}
.sub.caps{text-transform:uppercase;letter-spacing:.3em;font-weight:500;line-height:1.65;color:rgba(255,255,255,.82)}
.lock{display:flex;align-items:center;white-space:nowrap}
.lock.stack{flex-direction:column}
.lock img{border-radius:22.5%;box-shadow:0 .1em .4em rgba(0,0,0,.55),0 0 0 1px rgba(255,255,255,.16)}
.lock b{font-family:Brico,Geist,sans-serif;font-weight:800;letter-spacing:-.02em;text-shadow:0 2px 18px rgba(0,0,0,.6)}
.tag{font-weight:500;text-transform:uppercase;letter-spacing:.32em;line-height:1.75;white-space:nowrap;color:rgba(255,255,255,.8);text-shadow:0 1px 12px rgba(0,0,0,.8)}
.tag.right{text-align:right}.tag.right span{margin-right:-.32em}
.rule{height:2px;width:56px;background:rgba(255,255,255,.7)}
.cta{display:flex;align-items:center;justify-content:center;background:var(--cream);color:var(--ink);border-radius:999px;font-weight:600;white-space:nowrap;box-shadow:0 .5em 1.6em rgba(0,0,0,.45)}
.cta img{border-radius:24%}
.cta .free{font-family:Brush;font-weight:400;color:var(--clay);font-size:1.45em;line-height:.8;margin-left:.22em;transform:rotate(-4deg)}
.cta svg{flex:none}
.url{font-weight:600;white-space:nowrap;color:rgba(255,255,255,.92);text-shadow:0 1px 12px rgba(0,0,0,.8)}
.url.caps{text-transform:uppercase;letter-spacing:.3em;font-weight:500;color:rgba(255,255,255,.8);padding-bottom:.9em;border-bottom:1px solid rgba(255,255,255,.4)}
.card{border-radius:var(--r);padding:var(--pad);overflow:hidden}
.card .lab{display:flex;align-items:center;gap:.6em;text-transform:uppercase;letter-spacing:.2em;font-weight:600;white-space:nowrap;margin-bottom:.9em}
.said{background:#1F1C19;box-shadow:inset 0 0 0 1px rgba(255,255,255,.12),0 .6em 2em rgba(0,0,0,.4)}
.said .lab{color:rgba(255,255,255,.6)}
.said .lab i{width:.72em;height:.72em;border-radius:50%;background:var(--clay);box-shadow:0 0 0 .28em rgba(201,104,63,.25)}
.said p{font-family:Hand,cursive;font-weight:700;line-height:1.08;color:#F4E7D2}
.wrote{background:var(--cream);color:var(--ink);box-shadow:0 .6em 2em rgba(0,0,0,.45)}
.wrote .lab{color:#A9573A}.wrote .lab span{color:#5C5C5C}
.wrote p{font-weight:500;line-height:1.36;letter-spacing:-.005em}
.arrow{color:rgba(255,255,255,.75)}
.chips{display:flex;justify-content:space-between}
.chips div{flex:1;text-align:center;text-transform:uppercase;letter-spacing:.2em;font-weight:600;line-height:1.5;border-left:1px solid rgba(255,255,255,.28);white-space:nowrap;color:rgba(255,255,255,.62)}
.chips div:first-child{border-left:0}.chips b{display:block;font-weight:600;color:rgba(255,255,255,.95)}
.sticker{opacity:.8;transform:rotate(-7deg) skewX(-14deg);filter:invert(1) sepia(.25) brightness(.92)}
`;
const ARROW = (s) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h15M13 6l6 6-6 6"/></svg>`;
const ICON = url("../../app/assets/icon.png"), FACE = url("app/faces/face-clay.png");
const px = (o) => Object.entries(o).filter(([, v]) => v != null).map(([k, v]) => `${k}:${typeof v === "number" ? v + "px" : v}`).join(";");

function html(P) {
  const H = P.head, L = P.lock, T = P.tag, out = [];
  out.push(`<img class="plate" src="${url(`posters/plate/${P.plate}.jpg`)}">`);
  out.push(`<div class="head${H.dim ? " dim" : ""}" id="head" data-col="${H.col}" style="${px({ left: H.x, top: H.y })}">${H.serif.map((s) => `<div class="serif" style="font-size:${H.size}px">${s}</div>`).join("")}<div class="handwrap"><span class="hand" style="font-size:${H.handSize}px">${H.hand}</span><img class="ul" src="${url("store/out/art/underline-c9683f.png")}"></div></div>`);
  if (P.sub) out.push(`<div class="sub${P.sub.caps ? " caps" : ""}" id="sub" ${P.sub.gap != null ? `data-gap="${P.sub.gap}"` : ""} style="${px({ left: P.sub.x, top: P.sub.y ?? 0, "font-size": P.sub.size })}">${P.sub.lines.join("<br>")}</div>`);
  out.push(`<div class="lock${L.stack ? " stack" : ""}" ${L.cx != null ? `data-cx="${L.cx}"` : ""} style="${px({ left: L.x, top: L.stack ? L.y - L.icon / 2 : L.y - L.icon / 2, gap: Math.round(L.icon * (L.stack ? .2 : .3)) })}"><img src="${ICON}" width="${L.icon}" height="${L.icon}"><b style="font-size:${L.name}px">X0 Bot</b></div>`);
  if (T) {
    const lines = T.one ? [TAG.join(" ")] : TAG;
    if (T.rule) out.push(`<div class="rule" style="${px({ left: T.x - 2, top: T.y - 24 })}"></div>`);
    out.push(`<div class="tag${T.right != null ? " right" : ""}" ${T.cx != null ? `data-cx="${T.cx}"` : ""} style="${px({ left: T.x, right: T.right != null ? P.w - T.right : null, top: T.y, "font-size": T.size })}">${lines.map((s) => `<span>${s}</span>`).join("<br>")}</div>`);
  }
  for (const [kind, C] of [["said", P.said], ["wrote", P.wrote]]) {
    if (!C) continue; const r = Math.round(C.w * .055), pad = Math.round(C.w * .062), lab = Math.max(6.2, C.size * (kind === "said" ? .34 : .5));
    const head = kind === "said" ? `<div class="lab" style="font-size:${lab}px"><i></i>You say</div>` : `<div class="lab" style="font-size:${lab}px"><img src="${FACE}" style="width:2.1em;height:2.1em;margin:-.5em 0"><b>Keylessbord</b> <span>writes</span></div>`;
    out.push(`<div class="card ${kind}" style="${px({ left: C.x, top: C.y, width: C.w, height: C.h, "--r": r + "px", "--pad": pad + "px" })}">${head}<p style="font-size:${C.size}px">${C.text}</p></div>`);
    if (C.arrow) out.push(`<div class="arrow" style="${px({ left: C.x + C.w / 2 - 11, top: C.y - 31 })}"><svg width="22" height="28" viewBox="0 0 22 28" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M11 3v21M4 17l7 7 7-7"/></svg></div>`);
  }
  if (P.cta) { const C = P.cta, fs0 = C.h * .3, ic = Math.round(C.h * .46);
    out.push(`<div class="cta" style="${px({ left: C.x, top: C.y, width: C.w, height: C.h, "font-size": fs0, gap: Math.round(C.h * .16) })}"><img src="${ICON}" width="${ic}" height="${ic}"><span>${C.hand ? `Try X0 Bot<span class="free" style="display:inline-block">free</span>` : TRY}</span>${ARROW(Math.round(C.h * .34))}</div>`); }
  if (P.url) { const U = P.url; out.push(`<div class="url${U.caps ? " caps" : ""}" style="${px({ left: U.x, right: U.right != null ? P.w - U.right : null, top: U.y, "font-size": U.size })}">x0bot.com</div>`); }
  if (P.chips) out.push(`<div class="chips" style="${px({ left: P.chips.x, top: P.chips.y, width: P.chips.w, "font-size": 10 })}">${P.chips.items.map(([a, b]) => `<div><b>${a}</b>${b}</div>`).join("")}</div>`);
  if (P.sticker) out.push(`<img class="sticker" src="${url("trailer/components/mark-x0-ink.png")}" style="${px({ left: P.sticker.x, top: P.sticker.y, width: P.sticker.w })}">`);
  return `<!doctype html><meta charset="utf-8"><style>${css}</style><div id="p" style="width:${P.w}px;height:${P.h}px">${out.join("\n")}</div>`;
}

const out = path.join(here, "out"); fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || "/opt/pw-browsers/chromium", args: ["--headless=new", "--no-sandbox", "--allow-file-access-from-files"], ignoreDefaultArgs: ["--headless=old"] });
for (const P of POSTERS) {
  if (only.length && !only.includes(P.name)) continue;
  const page = await browser.newPage({ viewport: { width: P.w, height: P.h }, deviceScaleFactor: P.k });
  const file = path.join(here, `.${P.name}.html`); fs.writeFileSync(file, html(P));
  await page.goto("file://" + file); await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth > 0));
  const notes = await page.evaluate(() => {
    const notes = [];
    // Each line of the headline is fitted to its column; what is centred is centred by its own width.
    const head = document.getElementById("head"), col = +head.dataset.col;
    for (const el of head.querySelectorAll(".serif, .hand")) { const w = el.scrollWidth; if (w > col) { const fs0 = parseFloat(el.style.fontSize); el.style.fontSize = Math.floor(fs0 * col / w) + "px"; notes.push(`${el.className} ${fs0} -> ${el.style.fontSize}`); } }
    // The small line sits its gap under the headline (the brush stroke included), where it is not given a place of its own.
    const sub = document.getElementById("sub"); if (sub && sub.dataset.gap) sub.style.top = Math.round(head.querySelector(".ul").getBoundingClientRect().bottom + +sub.dataset.gap) + "px";
    // The button's words are fitted to the button.
    for (const el of document.querySelectorAll(".cta")) { let n = 0; const fits = () => { let w = 0; for (const c of el.children) w += c.getBoundingClientRect().width; return w + parseFloat(getComputedStyle(el).gap) * (el.children.length - 1) <= el.clientWidth - el.clientHeight * .5; }; while (!fits() && n++ < 40) el.style.fontSize = parseFloat(el.style.fontSize) * .97 + "px"; }
    for (const el of document.querySelectorAll("[data-cx]")) { const ls = parseFloat(getComputedStyle(el).letterSpacing) || 0; el.style.left = +el.dataset.cx - (el.offsetWidth - ls) / 2 + "px"; }
    // A card whose words do not fit is said, not hidden.
    for (const el of document.querySelectorAll(".card")) if (el.scrollHeight > el.clientHeight + 1) notes.push(`card overflows by ${el.scrollHeight - el.clientHeight}`);
    return notes;
  });
  await page.screenshot({ path: path.join(out, `x0-${P.name}.jpg`), type: "jpeg", quality: 93, clip: { x: 0, y: 0, width: P.w, height: P.h } });
  fs.unlinkSync(file); await page.close();
  console.log(`x0-${P.name}.jpg  ${P.w * P.k}x${P.h * P.k}${notes.length ? "  (" + notes.join("; ") + ")" : ""}`);
}
await browser.close();
