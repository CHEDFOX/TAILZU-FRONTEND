#!/usr/bin/env node
/**
 * "Say it. It's handled": X0 Bot's four posters on the night-window artwork.
 *
 *   PW_ROOT=<dir with playwright> node tools/media/posters/say-it/build.mjs [--scale=2]
 *
 * plate/ holds the artwork with nothing set on it (the earlier posters' words and
 * mark taken out). This sets X0 Bot's on top, as type, so it stays sharp and can be
 * reworded here: the headline in heavy Geist with its last word by hand (Caveat)
 * over the brand's clay brush stroke, one line under it, and the lockup (the app's
 * icon, the name, "Your team of bots"). Faces and the brush stroke are the ones the
 * films use (../../trailer/fonts, ../../store/out/art); the icon is the app's own.
 * Writes out/x0-say-it-<name>.jpg at --scale times the plate's size.
 */
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(process.env.PW_ROOT || here, "/"));
const { chromium } = require("playwright");
const media = path.resolve(here, "..", ".."), url = (p) => "file://" + path.resolve(media, p);
const scale = Number((process.argv.find((a) => a.startsWith("--scale=")) || "--scale=2").slice(8));

const LINE = ["Say it", "It’s", "handled"];                       // the last is the word by hand
const SUB = ["Say what you need.", "The right bot picks it up."];
const TAG = "Your team of bots";

/** Each poster: its plate, its size, where the words start (x, the first baseline y), their sizes, the column they must fit, the lockup. */
const POSTERS = [
  { name: "square-talk", w: 1254, h: 1254, x: 100, y: 352, size: 98, hand: 132, col: 330, sub: { y: 648, size: 27 }, lockup: { kind: "row", cx: 627, y: 1108, icon: 64, name: 50, tagY: 1190 } },
  { name: "square-desk", w: 1254, h: 1254, x: 100, y: 318, size: 118, hand: 160, col: 390, sub: { y: 628, size: 27, lines: ["Say what you need.", "Ramble if you must.", "The right bot picks it up."] }, rule: { y: 752 }, lockup: { kind: "row", x: 100, y: 98, icon: 58, name: 46, tagX: 100, tagY: 790 },
    sticker: { x: 1166, y: 934, w: 64 } },
  { name: "wide-talk", w: 1728, h: 910, x: 200, y: 222, size: 92, hand: 124, col: 320, sub: { y: 492, size: 25 }, lockup: { kind: "row", cx: 864, y: 794, icon: 58, name: 46, tagY: 862 } },
  { name: "tall-talk", w: 941, h: 1672, x: 70, y: 592, size: 84, hand: 116, col: 285, sub: { y: 862, size: 25 }, lockup: { kind: "stack", cx: 470, y: 1496, icon: 62, name: 46, tagY: 1614 } },
];

const css = `
@font-face{font-family:Geist;font-weight:100 900;src:url(${url("trailer/fonts/Geist[wght].ttf")}) format("truetype")}
@font-face{font-family:Caveat;font-weight:700;src:url(${url("trailer/fonts/Caveat-Bold.woff2")}) format("woff2")}
*{margin:0;padding:0;box-sizing:border-box}
body{background:#000;overflow:hidden}
#p{position:relative;overflow:hidden;font-family:Geist,system-ui,sans-serif;color:#fff}
#p img.plate{position:absolute;inset:0;width:100%;height:100%}
.h{position:absolute;font-weight:900;letter-spacing:-.018em;line-height:1;white-space:nowrap;text-shadow:0 3px 26px rgba(0,0,0,.6),0 1px 2px rgba(0,0,0,.45)}
.hand{position:absolute;font-family:Caveat,cursive;font-weight:700;line-height:1;white-space:nowrap;color:#FFF6E6;transform-origin:0 100%;transform:rotate(-5deg);text-shadow:0 3px 26px rgba(0,0,0,.6),0 1px 2px rgba(0,0,0,.45)}
.ul{position:absolute;transform-origin:0 50%;transform:rotate(-6.5deg);filter:drop-shadow(0 2px 10px rgba(0,0,0,.45))}
.sub{position:absolute;font-weight:500;white-space:nowrap;color:rgba(255,255,255,.9);letter-spacing:.005em;text-shadow:0 2px 16px rgba(0,0,0,.7)}
.rule{position:absolute;height:2px;width:60px;background:rgba(255,255,255,.75)}
.lock{position:absolute;display:flex;align-items:center;white-space:nowrap}
.lock.stack{flex-direction:column}
.lock img{border-radius:22.5%;box-shadow:0 6px 24px rgba(0,0,0,.55),0 0 0 1px rgba(255,255,255,.14)}
.lock b{font-weight:800;letter-spacing:-.02em;text-shadow:0 2px 18px rgba(0,0,0,.6)}
.tag{position:absolute;font-weight:600;text-transform:uppercase;letter-spacing:.34em;white-space:nowrap;color:rgba(255,255,255,.82);text-shadow:0 2px 14px rgba(0,0,0,.7)}
.sticker{position:absolute;opacity:.8;transform:rotate(-7deg) skewX(-14deg);filter:invert(1) sepia(.25) brightness(.92)}
`;

function html(P) {
  const L = P.lockup, pitch = Math.round(P.size * 1.04);
  const sub = (P.sub.lines || SUB).map((s, i) => `<div class="sub" style="left:${P.x + 2}px;top:${P.sub.y + i * Math.round(P.sub.size * 1.42)}px;font-size:${P.sub.size}px">${s}</div>`).join("");
  const lock = L.kind === "stack"
    ? `<div class="lock stack" id="lock" style="top:${L.y - L.icon / 2}px;gap:${Math.round(L.icon * .22)}px"><img src="${url("../../app/assets/icon.png")}" width="${L.icon}" height="${L.icon}"><b style="font-size:${L.name}px">X0 Bot</b></div>`
    : `<div class="lock" id="lock" style="top:${L.y - L.icon / 2}px;gap:${Math.round(L.icon * .3)}px;${L.x != null ? `left:${L.x}px` : ""}"><img src="${url("../../app/assets/icon.png")}" width="${L.icon}" height="${L.icon}"><b style="font-size:${L.name}px">X0 Bot</b></div>`;
  return `<!doctype html><meta charset="utf-8"><style>${css}</style><div id="p" style="width:${P.w}px;height:${P.h}px">
<img class="plate" src="${url(`posters/say-it/plate/${P.name}.jpg`)}">
<div class="h" style="left:${P.x}px;top:${P.y - P.size * .86}px;font-size:${P.size}px">${LINE[0]}</div>
<div class="h" style="left:${P.x}px;top:${P.y + pitch - P.size * .86}px;font-size:${P.size}px">${LINE[1]}</div>
<img class="ul" id="ul" src="${url("store/out/art/underline-c9683f.png")}">
<div class="hand" id="hand" style="left:${P.x - 2}px;font-size:${P.hand}px">${LINE[2]}</div>
${sub}${P.rule ? `<div class="rule" style="left:${P.x + 2}px;top:${P.rule.y}px"></div>` : ""}
${lock}<div class="tag" id="tag" style="top:${L.tagY - 14}px;font-size:${Math.round(L.name * .36)}px;${L.tagX != null ? `left:${L.tagX + 2}px` : ""}">${TAG}</div>
${P.sticker ? `<img class="sticker" src="${url("trailer/components/mark-x0-ink.png")}" style="left:${P.sticker.x}px;top:${P.sticker.y}px;width:${P.sticker.w}px">` : ""}
</div>`;
}

const out = path.join(here, "out"); fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || "/opt/pw-browsers/chromium", args: ["--headless=new", "--no-sandbox", "--allow-file-access-from-files"], ignoreDefaultArgs: ["--headless=old"] });
for (const P of POSTERS) {
  const page = await browser.newPage({ viewport: { width: P.w, height: P.h }, deviceScaleFactor: scale });
  const file = path.join(here, `.${P.name}.html`); fs.writeFileSync(file, html(P));
  await page.goto("file://" + file); await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth > 0));
  // The word by hand: fitted to the column, set under the second line; the brush stroke under it, a little wider than the word.
  await page.evaluate(({ P, pitch }) => {
    const hand = document.getElementById("hand"), ul = document.getElementById("ul");
    let size = P.hand; hand.style.fontSize = size + "px";
    const fit = () => hand.getBoundingClientRect().width;
    hand.style.transform = "none"; const w0 = hand.offsetWidth; if (w0 > P.col) { size = Math.floor(size * P.col / w0); hand.style.fontSize = size + "px"; }
    const w = hand.offsetWidth, base = P.y + pitch + Math.round(size * .92);
    hand.style.top = base - size * .78 + "px"; hand.style.transform = "";
    const uw = w * 1.06, uh = Math.max(20, uw * ul.naturalHeight / ul.naturalWidth * 1.1);
    ul.style.width = uw + "px"; ul.style.height = uh + "px"; ul.style.left = P.x - 6 + "px"; ul.style.top = base + size * .13 - uh / 2 + "px";
    // Centre what is centred, by its own width.
    const L = P.lockup, lock = document.getElementById("lock"), tag = document.getElementById("tag");
    if (L.cx != null) { lock.style.left = L.cx - lock.offsetWidth / 2 + "px"; tag.style.left = L.cx - (tag.offsetWidth - parseFloat(getComputedStyle(tag).letterSpacing)) / 2 + "px"; }
  }, { P, pitch: Math.round(P.size * 1.04) });
  await page.screenshot({ path: path.join(out, `x0-say-it-${P.name}.jpg`), type: "jpeg", quality: 93, clip: { x: 0, y: 0, width: P.w, height: P.h } });
  fs.unlinkSync(file); await page.close();
  console.log(`x0-say-it-${P.name}.jpg  ${P.w * scale}x${P.h * scale}`);
}
await browser.close();
