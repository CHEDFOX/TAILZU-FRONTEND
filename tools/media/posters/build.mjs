#!/usr/bin/env node
/**
 * X0 Bot's posters on the night artwork: ten of them, each with its own line,
 * set the way the earlier posters were set.
 *
 *   PW_ROOT=<dir with playwright> node tools/media/posters/build.mjs [--only=name,name]
 *
 * plate/ holds each artwork with the earlier posters' words and mark taken out
 * (their cards are still in the picture, and X0 Bot's are drawn over them in the
 * same place and shape; their buttons are out, so X0 Bot's can be small). The type and the layout are the earlier posters'
 * own, measured from them: Newsreader for the headline, light, with its stressed
 * lines in italic (gold, or cream where they were cream); Caveat where the headline
 * was written by hand; Instrument Sans for the labels and the button; Poppins for
 * the name. No gold: the stressed lines are the same italic in a warm ivory. The
 * button is its words and an arrow; the mark is small, with the name beside it. Every line sits on the baseline its line sat on.
 * The headline says it all: there is no small line under it.
 * Only the words and the brand are X0 Bot's (the app's icon, and the clay bot face on the cards).
 *
 * Faces come from node_modules/@fontsource (package.json).
 * Writes out/x0-<name>.jpg at `k` times the plate's size (the small plates at 3).
 */
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(process.env.PW_ROOT || here, "/"));
const { chromium } = require("playwright");
const media = path.resolve(here, ".."), url = (p) => "file://" + path.resolve(media, p), ff = (p) => url("node_modules/@fontsource/" + p);
const only = (process.argv.find((a) => a.startsWith("--only=")) || "").slice(7).split(",").filter(Boolean);
const CAL = process.argv.includes("--cal");   // the earlier posters' own words, to check a layout against its original

const IVORY = "#F1DFC6", PAPER = "#F7F0E4", INK = "#16130F";
const TAG = ["Your team", "of bots"];

/**
 * A poster. Text is placed by baseline (x, y), in the plate's own pixels.
 *   serif  { x, y: [baselines], size, lines: [[text, "i" italic | "g" gold italic | "c" cream italic | ""] ...] }  a line may be parts: [["once, ", ""], ["done", "c"]]
 *   hand   { size, rot, lines: [{ x, y, t, gold }], stroke: [x0, y0, x1, y1] }
 *   tag    { right, y: [b1, b2], size, dim }        mark { x, y, s }   the app's icon where the old mark was
 *   word   { x | right | cx, y, size }  the name       line { cx | x, y, size, t }   a tracked line of capitals
 *   cta    { x, y, w, h }  a fifth of the poster wide      url  { x | right, y, size, rule }
 *   said / wrote  { x, y, w, h, bg, r, label, lab: { x, y, size }, body: { x, y, size, pitch, w }, t }
 */
const POSTERS = [
  { name: "go-on-ramble-square", plate: "square-talk", w: 1254, h: 1254, k: 2,
    hand: { size: 80, rot: -9, lines: [{ x: 102, y: 332, t: "Go on," }, { x: 104, y: 400, t: "ramble." }, { x: 108, y: 470, t: "Your bots", gold: true }, { x: 120, y: 540, t: "catch it all." }], stroke: [148, 578, 230, 552] },
    shade: [250, 420, 330, 300, .5], mark: { x: 548, y: 1090, s: 38 }, word: { x: 598, y: 1122, size: 36 }, line: { cx: 630, y: 1170, size: 12.5, t: "Your team of bots" } },
  { name: "stay-curious", plate: "square-desk", w: 1254, h: 1254, k: 2,
    serif: { x: 100, y: [291, 374, 457, 540], size: 86, lines: [["Stay", ""], ["curious,", ""], ["we’ll handle", "g"], ["the rest.", "g"]] },
    rule: { x: 102, y: 612, w: 58 }, line: { x: 102, y: 652, size: 13, t: "Your team of bots" },
    mark: { x: 100, y: 78, s: 38 }, word: { x: 150, y: 110, size: 34 }, sticker: { x: 1166, y: 934, w: 64 } },
  { name: "go-on-ramble-wide", plate: "wide-talk", w: 1728, h: 910, k: 2,
    hand: { size: 78, rot: -10, lines: [{ x: 200, y: 214, t: "Go on," }, { x: 202, y: 280, t: "ramble." }, { x: 216, y: 346, t: "Your bots", gold: true }, { x: 220, y: 404, t: "catch it all." }], stroke: [230, 452, 332, 424] },
    shade: [340, 300, 330, 280, .45], mark: { x: 784, y: 774, s: 36 }, word: { x: 832, y: 804, size: 34 }, line: { cx: 866, y: 850, size: 12.5, t: "Your team of bots" } },
  { name: "go-on-ramble-tall", plate: "tall-talk", w: 941, h: 1672, k: 2,
    serif: { x: 72, y: [573, 634.5, 696, 757.5], size: 65, lines: [["Go on,", ""], ["ramble.", ""], ["Your bots", "g"], ["catch it all.", "g"]] }, squiggle: { x: 76, y: 800, w: 150 },
    mark: { x: 393, y: 1526, s: 34 }, word: { x: 438, y: 1554, size: 32 }, line: { cx: 470, y: 1600, size: 11.5, t: "Your team of bots" } },

  { name: "lean-back", plate: "moon-chair", w: 509, h: 1024, k: 3,
    serif: { x: 40, y: [167, 211.5, 256, 300.5], size: 49, lines: [["Lean back", ""], ["and ramble.", "g"], ["Your bots", ""], ["handle it.", "g"]] },
    mark: { x: 40, y: 36, s: 20 }, word: { x: 67, y: 52.5, size: 17 }, tag: { right: 474, y: [44, 59.5], size: 9.2 },
    cta: { x: 40, y: 941, w: 104, h: 31 }, url: { right: 472, y: 962, size: 8.6 } },
  { name: "whole-list", plate: "window-cat", w: 384, h: 510, k: 3,
    serif: { x: 39, y: [341.5, 372.3, 403, 433.8], size: 34.5, lines: [["Dump the", ""], ["whole list.", "g"], ["Each bot", ""], ["takes its own.", "g"]] },
    mark: { x: 28, y: 24, s: 17 }, word: { x: 51, y: 38, size: 14.5 }, cta: { x: 269, y: 460, w: 80, h: 24 } },
  { name: "talk-messy", plate: "lamp-desk", w: 386, h: 575, k: 3,
    serif: { x: 39, y: [131, 167, 203.5, 239.5], size: 40, lines: [["Talk it", ""], ["messy.", "g"], ["X0 Bot", ""], ["sends it clean.", "g"]] },
    mark: { x: 39, y: 34, s: 18 }, word: { x: 63, y: 49, size: 15.5 }, tag: { right: 364, y: [38.5, 52], size: 7.5 },
    said: { x: 39, y: 309, w: 184, h: 89, bg: "#2E2D29", r: 9, label: "You speak", lab: { x: 70, y: 329, size: 7.2 }, body: { x: 52, y: 347, size: 8.7, pitch: 12.6, w: 164 }, t: "hey so um can you send me that file whenever you get a chance also can you check the other one and let me know if it looks fine thanks" },
    wrote: { x: 39, y: 408, w: 184, h: 90, bg: "#F4ECDF", r: 9, label: "X0 Bot writes", lab: { x: 70, y: 427, size: 7.2 }, body: { x: 52, y: 445, size: 9.3, pitch: 13.4, w: 164 }, t: "Hey, could you send me that file when you get a chance? Also, could you check the other one and let me know if it looks fine? Thanks!" },
    cta: { x: 39, y: 522, w: 80, h: 24 } },
  { name: "say-it-once", plate: "sunset-mug", w: 386, h: 445, k: 3,
    serif: { x: 39, y: [110, 146, 181], size: 42, lines: [["Say it", ""], [["once, ", ""], ["a bot", "c"]], ["handles it.", ""]] },
    mark: { x: 39, y: 30, s: 18 }, word: { x: 63, y: 45, size: 15.5 }, tag: { right: 356, y: [37.5, 51], size: 7.5 },
    cta: { x: 39, y: 386, w: 80, h: 24 } },
  { name: "curious-minds", plate: "night-typing", w: 1024, h: 1536, k: 2,
    serif: { x: 108, y: [304, 404, 504], size: 106, lines: [["A tool for", ""], ["curious", "g"], ["minds.", ""]] },
    mark: { x: 108, y: 70, s: 38 }, word: { x: 158, y: 102, size: 33 }, tag: { right: 951, y: [80, 100], size: 13, dim: true },
    said: { x: 258, y: 767, w: 276, h: 166, bg: "#252223", r: 17, wave: true, body: { x: 281, y: 841, size: 14.6, pitch: 21.6, w: 236 }, t: "ok so the deck is almost done um can we push the review to thursday and tell priya i’ll send it tonight" },
    wrote: { x: 289, y: 961, w: 274, h: 174, bg: "#F3EBE0", r: 19, label: "X0 Bot writes", lab: { x: 311, y: 1000, size: 9.6 }, body: { x: 311, y: 1040, size: 16.4, pitch: 23.4, w: 232 }, t: "The deck is almost done. Can we push the review to Thursday? Priya, I’ll send it tonight." },
    cta: { x: 96, y: 1410, w: 202, h: 62 }, url: { right: 951, y: 1446, size: 12.5, rule: true } },
  { name: "too-tired", plate: "window-shadow", w: 941, h: 1672, k: 2,
    serif: { x: 86, y: [352, 446, 540, 634], size: 96, lines: [["Too tired", ""], ["to type?", "c"], ["Say it,", ""], ["we’ll write it.", "c"]] },
    mark: { x: 86, y: 62, s: 38 }, word: { x: 136, y: 94, size: 33 }, tag: { right: 868, y: [71, 91], size: 13 },
    said: { x: 90, y: 788, w: 376, h: 166, bg: "#262320", r: 18, label: "You speak", lab: { x: 149, y: 818, size: 11.5 }, body: { x: 110, y: 853, size: 18.2, pitch: 26.3, w: 338 }, t: "um uh wait no actually tell them friday works not thursday and say sorry for the back and forth and i’ll bring the samples" },
    wrote: { x: 93, y: 990, w: 373, h: 158, bg: "#F3EADD", r: 16, label: "X0 Bot writes", lab: { x: 150, y: 1018, size: 11.5 }, body: { x: 114, y: 1052, size: 19.4, pitch: 27.5, w: 334 }, t: "Friday works for me, not Thursday. Sorry for the back and forth! I’ll bring the samples. See you then." },
    cta: { x: 88, y: 1468, w: 190, h: 58 }, url: { x: 90, y: 1612, size: 12.5 } },
];
// The earlier posters' own words, for --cal.
const ORIG = { serif4: [["Ramble like", ""], ["a maniac.", "g"], ["Send like", ""], ["a genius.", "g"]], your: [["Your", ""], ["thoughts,", ""], ["beautifully", "g"], ["written.", "g"]] };

const css = `
@font-face{font-family:News;font-weight:400;src:url(${ff("newsreader/files/newsreader-latin-400-normal.woff2")}) format("woff2")}
@font-face{font-family:News;font-weight:400;font-style:italic;src:url(${ff("newsreader/files/newsreader-latin-400-italic.woff2")}) format("woff2")}
@font-face{font-family:Hand;font-weight:600;src:url(${ff("caveat/files/caveat-latin-600-normal.woff2")}) format("woff2")}
@font-face{font-family:Hand;font-weight:400;src:url(${ff("caveat/files/caveat-latin-400-normal.woff2")}) format("woff2")}
@font-face{font-family:Sans;font-weight:400;src:url(${ff("instrument-sans/files/instrument-sans-latin-400-normal.woff2")}) format("woff2")}
@font-face{font-family:Sans;font-weight:500;src:url(${ff("instrument-sans/files/instrument-sans-latin-500-normal.woff2")}) format("woff2")}
@font-face{font-family:Sans;font-weight:600;src:url(${ff("instrument-sans/files/instrument-sans-latin-600-normal.woff2")}) format("woff2")}
@font-face{font-family:Name;font-weight:600;src:url(${ff("poppins/files/poppins-latin-600-normal.woff2")}) format("woff2")}
*{margin:0;padding:0;box-sizing:border-box}
body{background:#000;overflow:hidden}
#p{position:relative;overflow:hidden}
#p>*{position:absolute}
img.plate,svg.type{left:0;top:0;width:100%;height:100%}
svg.type text{white-space:pre}
.card p{font-family:Sans;font-weight:400}
.sticker{opacity:.8;transform:rotate(-7deg) skewX(-14deg);filter:invert(1) sepia(.25) brightness(.92)}
`;
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const ICON = url("../../app/assets/icon.png"), FACE = url("app/faces/face-clay.png");
const arrow = (x, y, s, color, w = 1.6) => `<g transform="translate(${x} ${y}) scale(${s / 24})" fill="none" stroke="${color}" stroke-width="${w * 24 / s}" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12h20M15 5l7 7-7 7"/></g>`;

function html(P) {
  const o = [], t = (s, x, y, a) => `<text x="${x}" y="${y}" ${a}>${esc(s)}</text>`;
  const white = "#FFFFFF";
  if (P.shade) { const [cx, cy, rx, ry, a] = P.shade; o.push(`<defs><radialGradient id="sh"><stop offset="0" stop-color="#07060A" stop-opacity="${a}"/><stop offset=".55" stop-color="#07060A" stop-opacity="${a * .6}"/><stop offset="1" stop-color="#07060A" stop-opacity="0"/></radialGradient></defs><ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="url(#sh)"/>`); }
  if (P.serif) { const S = P.serif, lines = CAL ? (S.y.length === 4 ? (P.plate.endsWith("desk") || P.plate.startsWith("tall") ? ORIG.your : ORIG.serif4) : S.lines) : S.lines;
    lines.forEach((ln, i) => {
      const parts = Array.isArray(ln[0]) ? ln : [ln];
      o.push(`<text x="${S.x}" y="${S.y[i]}" font-size="${S.size}">${parts.map(([s, k]) => `<tspan font-family="News" ${k ? `font-style="italic" font-weight="400" fill="${IVORY}"` : `font-weight="400" fill="${white}"`}>${esc(s)}</tspan>`).join("")}</text>`);
    }); }
  if (P.hand) { const H = P.hand;
    for (const l of H.lines) { o.push(`<text x="${l.x}" y="${l.y}" transform="rotate(${H.rot} ${l.x} ${l.y})" font-family="Hand" font-weight="${l.gold ? 600 : 400}" font-size="${H.size}" letter-spacing="${H.size * .035}" fill="${l.gold ? IVORY : white}">${esc(l.t)}</text>`);
      // (the stressed line is told by its weight and its ivory: a pen line under it ran into the line below)
    }
    if (H.stroke) { const [x0, y0, x1, y1] = H.stroke; o.push(`<path d="M${x0} ${y0} Q ${(x0 + x1) / 2} ${(y0 + y1) / 2 - 12} ${x1} ${y1}" fill="none" stroke="${white}" stroke-width="3" stroke-linecap="round"/>`); }
    if (H.sub) for (const l of H.sub.lines) o.push(`<text x="${l.x}" y="${l.y}" transform="rotate(${H.sub.rot} ${l.x} ${l.y})" font-family="Hand" font-weight="400" font-size="${H.sub.size}" fill="${white}">${esc(l.t)}</text>`); }
  if (P.squiggle) { const q = P.squiggle; o.push(`<path d="M${q.x} ${q.y + 8} C ${q.x + q.w * .3} ${q.y - 6}, ${q.x + q.w * .45} ${q.y - 2}, ${q.x + q.w * .5} ${q.y + 4} S ${q.x + q.w * .62} ${q.y + 10}, ${q.x + q.w * .7} ${q.y + 2} S ${q.x + q.w * .9} ${q.y - 4}, ${q.x + q.w} ${q.y - 2}" fill="none" stroke="${IVORY}" stroke-width="2.2" stroke-linecap="round" opacity=".85"/>`); }
  if (P.sub) { const S = P.sub; S.lines.forEach((s, i) => o.push(t(S.caps ? s.toUpperCase() : s, S.x, S.y[i], `font-family="Sans" font-weight="400" font-size="${S.size}" letter-spacing="${(S.track || .01) * S.size}" fill="${S.color || "#F2EEE8"}"`))); }
  if (P.rule) o.push(`<rect x="${P.rule.x}" y="${P.rule.y}" width="${P.rule.w}" height="1.6" fill="rgba(255,255,255,.75)"/>`);
  if (P.line) { const L = P.line; o.push(t(L.t.toUpperCase(), L.cx ?? L.x, L.y, `font-family="Sans" font-weight="500" font-size="${L.size}" letter-spacing="${L.size * .3}" ${L.cx != null ? `text-anchor="middle" dx="${L.size * .15}"` : ""} fill="rgba(255,255,255,.86)"`)); }
  if (P.tag) { const T = P.tag; TAG.forEach((s, i) => o.push(t(s.toUpperCase(), T.right + T.size * .3, T.y[i], `font-family="Sans" font-weight="500" font-size="${T.size}" letter-spacing="${T.size * .3}" text-anchor="end" fill="rgba(255,255,255,${T.dim ? .5 : .84})"`))); }
  if (P.mark) { const M = P.mark, r = M.s * .235; o.push(`<clipPath id="mk"><rect x="${M.x}" y="${M.y}" width="${M.s}" height="${M.s}" rx="${r}"/></clipPath><image href="${ICON}" x="${M.x}" y="${M.y}" width="${M.s}" height="${M.s}" clip-path="url(#mk)"/><rect x="${M.x + .5}" y="${M.y + .5}" width="${M.s - 1}" height="${M.s - 1}" rx="${r}" fill="none" stroke="rgba(255,255,255,.2)" stroke-width="1"/>`); }
  if (P.word) { const N = P.word; o.push(t("X0 Bot", N.cx ?? N.right ?? N.x, N.y, `font-family="Name" font-weight="600" font-size="${N.size}" letter-spacing="${N.size * .005}" ${N.cx != null ? `text-anchor="middle"` : N.right != null ? `text-anchor="end"` : ""} fill="${white}"`)); }
  if (P.url) { const U = P.url, a = U.right != null; o.push(t("X0BOT.COM", a ? U.right + U.size * .3 : U.x, U.y, `font-family="Sans" font-weight="500" font-size="${U.size}" letter-spacing="${U.size * .3}" ${a ? `text-anchor="end"` : ""} fill="rgba(255,255,255,.8)"`));
    if (U.rule) o.push(`<rect x="${U.right - U.size * 10.4}" y="${U.y + 17}" width="${U.size * 10.4}" height="1" fill="rgba(255,255,255,.45)"/>`); }
  // The cards: what was said, and what X0 Bot wrote; drawn over the earlier ones, in their own place and shape.
  const cards = [];
  for (const [kind, C] of [["said", P.said], ["wrote", P.wrote]]) {
    if (!C) continue; const dark = kind === "said", fg = dark ? "#EFE9DF" : INK;
    o.push(`<rect x="${C.x}" y="${C.y}" width="${C.w}" height="${C.h}" rx="${C.r}" fill="${C.bg}"/>${dark ? `<rect x="${C.x + .5}" y="${C.y + .5}" width="${C.w - 1}" height="${C.h - 1}" rx="${C.r}" fill="none" stroke="rgba(255,255,255,.14)"/>` : ""}`);
    if (C.label) { const L = C.lab, s = L.size * 2.3;
      if (!dark) o.push(`<image href="${FACE}" x="${C.body.x - 1}" y="${L.y - s * .82}" width="${s * 1.2}" height="${s * 1.2}"/>`);
      o.push(t(C.label.toUpperCase(), dark ? C.body.x : C.body.x + s * 1.5, L.y, `font-family="Sans" font-weight="600" font-size="${L.size}" letter-spacing="${L.size * .2}" fill="${dark ? "rgba(255,255,255,.55)" : "#8A5A45"}"`)); }
    if (C.wave) { const bx = C.body.x, by = C.y + 33; for (let i = 0; i < 22; i++) { const hgt = 3 + 13 * Math.abs(Math.sin(i * 1.7 + .6)) * (i > 17 ? .4 : 1); o.push(`<rect x="${bx + i * 4}" y="${by - hgt / 2}" width="1.4" height="${hgt}" rx=".7" fill="rgba(255,255,255,.45)"/>`); } }
    if (C.face) o.push(`<image href="${FACE}" x="${C.face.x}" y="${C.face.y}" width="${C.face.s}" height="${C.face.s}"/>`);
    const B = C.body; cards.push(`<div class="card" style="left:${B.x}px;top:${B.y - B.pitch * .74}px;width:${B.w}px"><p style="font-size:${dark ? B.size * 1.1 : B.size}px;line-height:${B.pitch}px;color:${dark ? "rgba(244,236,224,.92)" : INK};${dark ? "font-family:News;font-style:italic;font-weight:400" : ""}">${esc(C.t)}</p></div>`);
  }
  if (P.cta) { const C = P.cta, cy = C.y + C.h / 2, fs0 = C.h * .34, as = C.h * .3, gap = C.h * .2, tw = fs0 * 5.35, x0 = C.x + (C.w - tw - gap - as) / 2;
    o.push(`<rect x="${C.x}" y="${C.y}" width="${C.w}" height="${C.h}" rx="${C.h / 2}" fill="${PAPER}"/>`);
    o.push(`<text id="ctat" x="${x0}" y="${cy + fs0 * .35}" font-family="Sans" font-weight="600" font-size="${fs0}" letter-spacing="${fs0 * .005}" fill="${INK}">Try X0 Bot</text>`);
    o.push(`<g id="ctaa">${arrow(x0 + tw + gap, cy - as / 2, as, INK, Math.max(.8, as * .1))}</g>`); }
  return `<!doctype html><meta charset="utf-8"><style>${css}</style><div id="p" style="width:${P.w}px;height:${P.h}px">
<img class="plate" src="${url(`posters/plate/${P.plate}.jpg`)}">
<svg class="type" viewBox="0 0 ${P.w} ${P.h}" xmlns="http://www.w3.org/2000/svg">${o.join("\n")}</svg>
${cards.join("\n")}
${P.sticker ? `<img class="sticker" src="${url("trailer/components/mark-x0-ink.png")}" style="left:${P.sticker.x}px;top:${P.sticker.y}px;width:${P.sticker.w}px">` : ""}
</div>`;
}

const out = path.join(here, CAL ? ".cal" : "out"); fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || "/opt/pw-browsers/chromium", args: ["--headless=new", "--no-sandbox", "--allow-file-access-from-files"], ignoreDefaultArgs: ["--headless=old"] });
for (const P of POSTERS) {
  if (only.length && !only.includes(P.name)) continue;
  const page = await browser.newPage({ viewport: { width: P.w, height: P.h }, deviceScaleFactor: CAL ? 1 : P.k });
  const file = path.join(here, `.${P.name}.html`); fs.writeFileSync(file, html(P));
  await page.goto("file://" + file);
  await page.evaluate(async () => { await Promise.all(["400 20px News", "italic 400 20px News", "600 20px Hand", "400 20px Hand", "400 20px Sans", "500 20px Sans", "600 20px Sans", "600 20px Name"].map((f) => document.fonts.load(f, "X0 Bot beautifully"))); await document.fonts.ready; });
  await page.waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth > 0));
  // The button's words and arrow, centred in it by their own widths.
  await page.evaluate(() => {
    const t = document.getElementById("ctat"), g = document.getElementById("ctaa"); if (!t) return;
    const pill = t.previousElementSibling.getBBox(), r = t.getBBox(), a = g.getBBox(), gap = pill.height * .2, x0 = pill.x + (pill.width - (r.width + gap + a.width)) / 2;
    t.setAttribute("x", +t.getAttribute("x") + x0 - r.x); g.setAttribute("transform", `translate(${x0 + r.width + gap - a.x} 0)`);
  });
  await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(out, `x0-${P.name}.jpg`), type: "jpeg", quality: 93, clip: { x: 0, y: 0, width: P.w, height: P.h } });
  fs.unlinkSync(file); await page.close();
  console.log(`x0-${P.name}.jpg  ${P.w * (CAL ? 1 : P.k)}x${P.h * (CAL ? 1 : P.k)}`);
}
await browser.close();
