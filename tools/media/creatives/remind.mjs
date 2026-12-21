#!/usr/bin/env node
/**
 * CREATIVE 02 · "SAY IT ONCE. IT'S HANDLED." A film of the app's own things on a white page, laid out as an ad.
 *
 *   the idea     one sentence, typed the way you would say it, is on your day. The headline says the first half at the
 *                start ("Say it once.") and the second when the to-do lands ("It's handled.", the last word by hand,
 *                underlined in Nudj's ochre): the film is the proof between the two.
 *   the grid     one left margin for everything: the headline, the round tick, the box, the mark at the foot.
 *   Blip         rests behind the right edge, his antenna out; peeks, reads with his long neck, does a double take at
 *                the sentence, is gone when it is sent; hops over onto the box beside the new to-do, says it is done
 *                with his body (his own "done"), hops home.
 *   the end      the scene goes, and the X0 is painted large, with the line.
 *
 *   PW_ROOT=<dir with playwright> node tools/media/creatives/remind.mjs <outDir> [--desk ../TAILZU-DESKTOP]
 *     [--ratio 9x16,4x5,1x1] [--stills 1,3,5.5] [--poster 7.3] [--fps 30] [--silent] [--name x0-blip-remind]
 *
 * What is whose: the sentence, the to-do the app reads in it, its row and the box are the backend's own (plan.mjs wrote
 * them to planScreens.json; run it again for another sentence), drawn by the desktop app's own window page
 * (src/app/app.html, its renderer told to paint that screen). Blip is the desktop's (src/shared/blip.js): at the edge
 * as the rest window draws him, whole as the app's small Blip plays his catalog. The headline, the mark and the end are
 * the ad kit's (../ad/adkit.js). The film says where and when.
 */
import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { render as renderSound } from "../sound.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(process.env.PW_ROOT || here, "/"));
const { chromium } = require("playwright");
const argv = process.argv.slice(2);
const out = argv.find((a) => !a.startsWith("--"));
const opt = (k, d) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : d; };
const has = (k) => argv.includes(`--${k}`);
if (!out) { console.error("usage: remind.mjs <outDir> [--desk <TAILZU-DESKTOP>] [--ratio 9x16,4x5,1x1] [--stills a,b] [--poster t] [--fps n] [--silent] [--name n]"); process.exit(1); }
const DESK = path.resolve(opt("desk", path.join(here, "../../../../TAILZU-DESKTOP")));
if (!fs.existsSync(path.join(DESK, "src/app/app.html"))) { console.error(`remind: no desktop app at ${DESK} (give --desk <path to TAILZU-DESKTOP>)`); process.exit(1); }
const PLAN = JSON.parse(fs.readFileSync(path.join(here, "planScreens.json"), "utf8"));
const FPS = Number(opt("fps", "30")), NAME = opt("name", "x0-blip-remind");
const RATIOS = { "9x16": [540, 960], "4x5": [540, 675], "1x1": [540, 540] };      // CSS px, drawn at 2x
const stills = opt("stills", null)?.split(",").map(Number) ?? null;
fs.mkdirSync(out, { recursive: true });

// ---- the film ------------------------------------------------------------------------------------------------------
const QUESTION = PLAN.question;
const HEAD = ["Say it once.", "It's handled."], HAND = "handled.", LINE = "Your team of bots";
const REST_H = 92;                 // how tall he is at the edge (the app's knob desktop.rest.height, 64 there)
const WALK_H = 84;                 // and whole, standing on the box
const hash = (n) => { let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); x ^= x >>> 16; return (x >>> 0) / 4294967296; };
const K = (t, a, b) => Math.max(0, Math.min(1, (t - a) / (b - a)));
const io = (k) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);
const back = (k) => { const c = 1.9, x = k - 1; return 1 + (c + 1) * x * x * x + c * x * x; };
// the beats, in seconds
const T = { head: 0.2, out: 0.7, type: 1.5 };   // the headline's first line; his head comes out; the first letter
const letters = []; { let t = T.type; for (let i = 0; i < QUESTION.length; i++) { letters.push(t); t += 0.05 * (0.75 + hash(i * 7 + 3) * 0.6); } }
T.crane = T.type + 0.7;            // his long neck, to read
T.typed = letters[letters.length - 1];
T.take = T.typed + 0.12;           // he has read it: a double take
T.send = T.typed + 1.15;           // the send key; he is gone behind the edge
T.land = T.send + 0.38;            // the to-do comes up out of the box into the list
T.hop = T.land + 0.42;             // he hops over
T.on = T.hop + 0.5;                // onto the box: done. The headline's second line with him.
T.off = T.on + 2.15;               // and hops home
T.gone = T.off + 0.5;
T.back = T.gone + 0.15;            // his antenna at the edge again
T.end = T.back + 0.75;             // the scene goes; the mark
const DURATION = Math.ceil((T.end + 2.9) * 2) / 2;

// ---- inside the app's page, before its own scripts: nothing answers for the app (it never signs in), we paint its view
const INIT = () => {
  if (!/src\/app\/app\.html$/.test(location.pathname)) return;
  const never = () => new Promise(() => {});
  window.tailzuApp = new Proxy({}, { get: (_t, k) => (k === "then" ? undefined : /^on[A-Z]/.test(String(k)) ? () => {} : never) });
  document.addEventListener("DOMContentLoaded", () => {
    const st = document.createElement("style");
    st.textContent = "html,body,#shell,#main,#view{background:transparent!important}#crumb,#toast{display:none!important}#view{overflow:hidden!important}input{caret-color:transparent}";
    document.head.appendChild(st);
  });
};
/** In the app's page: its renderer paints this screen, with this state on it. */
const paint = ([screen, state]) => {
  document.getElementById("gate").hidden = true;
  const shell = document.getElementById("shell"); shell.hidden = false; shell.dataset.chrome = "0";
  STATE = Object.assign({}, screen.state || {}, state);
  repaint(screen);
  const v = document.getElementById("view"); if (v.firstElementChild) v.firstElementChild.classList.remove("tz-swap");
};
/** In the app's page: the words in the box, how far in the new row is (0..1), and where things are. */
const hold = ([text, rowK]) => {
  const f = document.querySelector("#view input, #view textarea"), r = f.getBoundingClientRect();
  if (f.value !== text) f.value = text;
  const slot = document.getElementById("view").firstElementChild.firstElementChild, row = slot.firstElementChild;
  // The new to-do comes up out of the box under it (the box is painted over what is behind it).
  if (row) { row.style.opacity = String(Math.min(1, rowK * 3)); row.style.transform = `translateY(${(1 - rowK) * 46}px)`; }
  const cs = getComputedStyle(f), c = window.__measure || (window.__measure = document.createElement("canvas").getContext("2d"));
  c.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  const box = f.parentElement.getBoundingClientRect();
  return { field: [r.left, r.top, r.width, r.height], textW: c.measureText(text).width + parseFloat(cs.paddingLeft) + (parseFloat(cs.letterSpacing) || 0) * text.length, size: parseFloat(cs.fontSize), box: [box.left, box.top, box.width, box.height], bottom: document.getElementById("view").firstElementChild.getBoundingClientRect().bottom };
};

const browser = await chromium.launch({ args: ["--no-sandbox", "--allow-file-access-from-files"] });
for (const ratio of opt("ratio", "9x16").split(",")) {
  const [W, H] = RATIOS[ratio];
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2 });
  await ctx.addInitScript(INIT);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => { console.error(`${ratio}: page error: ${e.message}`); process.exitCode = 1; });
  await page.goto(`${pathToFileURL(path.join(here, "remind.html")).href}?desk=${encodeURIComponent(pathToFileURL(DESK).href + "/")}&rest=${REST_H}&w=${W * 2}&h=${H * 2}`);
  await page.waitForFunction(() => window.__stage === true || document.title.startsWith("ERROR"), null, { timeout: 120000 });
  if ((await page.title()).startsWith("ERROR")) { console.error(await page.title()); process.exit(1); }
  const app = page.frames().find((f) => f.url().endsWith("src/app/app.html"));
  await app.waitForFunction(() => typeof repaint === "function" && typeof node === "function", null, { timeout: 60000 });
  const APP = await page.evaluate(() => window.STAGE.app);
  await app.evaluate(paint, [PLAN.before, {}]);
  await app.evaluate(() => document.fonts.ready);

  // ---- the layout (stage px; the brand's canvas counts two units to one). One margin, M, for everything.
  const tall = H > 800, mid = H > 600 && !tall;
  const M = 32, Z = (W - 2 * M) / APP.w;                                  // the app's page as wide as the margins leave
  const first = await app.evaluate(hold, ["", 1]);
  const head = tall ? { size: 124, base: [396, 540] } : mid ? { size: 100, base: [212, 328] } : { size: 84, base: [150, 248] };
  const boxMidY = tall ? 0.565 * H : mid ? 0.6 * H : 0.62 * H;
  const appAt = { left: M, top: Math.round(boxMidY - (first.box[1] + first.box[3] / 2) * Z), z: Z };
  const boxTop = appAt.top + first.box[1] * Z, boxRight = appAt.left + (first.box[0] + first.box[2]) * Z;
  const restY = Math.round(boxMidY + (tall ? 150 : 118));                // he rests at the edge a little under the box, looking up at it
  const perch = { x: boxRight - 62, y: boxTop + 1 }, home = { x: W + 46, y: restY + 30 };   // where he stands on the box; where he hops from and to
  const foot = { x: M * 2, y: H * 2 - (tall ? 150 : 84), h: 44, line: LINE };
  const end = { at: T.end, x: M * 2, y: Math.round(H * 2 * (tall ? 0.36 : 0.26)), w: tall ? 460 : mid ? 400 : 340, size: tall ? 60 : 50, line: LINE };
  const brand = (t) => ({ t, foot, end, head: { lines: HEAD, x: M * 2, ...head, at: [T.head, T.on + 0.05], hand: { line: 1, word: HAND, at: T.on + 0.3 }, ul: { name: "ul-plan", at: T.on + 0.52 }, out: T.end } });

  let added = false, playing = "", took = false;
  const play = async (name, t, then) => { if (playing !== name) { playing = name; await page.evaluate(([n, now, th]) => window.STAGE.play(n, now, th), [name, t * 1000, then ?? null]); } };
  /** His hop between two places, along an arc, as the app has him go between the pill and a text box (guide/peek.js drawTrip). */
  const arc = (a, b, k) => { const e = io(k), d = Math.hypot(b.x - a.x, b.y - a.y); return { x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e - Math.sin(Math.PI * k) * Math.max(50, d * 0.3) }; };

  async function step(t, dt) {
    if (!added && t >= T.land) { added = true; await app.evaluate(paint, [PLAN.after, { say: "", boxed: { kind: "added", line: PLAN.line, undo: PLAN.undo } }]); }
    if (!took && t >= T.take) { took = true; await page.evaluate(() => window.STAGE.act("doubletake")); }
    const n = letters.filter((at) => at <= t).length, sent = t >= T.send;
    const R = await app.evaluate(hold, [sent ? "" : QUESTION.slice(0, n), added ? back(K(t, T.land, T.land + 0.5)) : 1]);
    // the caret: after the last letter while it is being written, blinking when nothing is
    const idle = n === 0 ? t : n >= QUESTION.length ? t - T.typed : 0;
    const caretAt = { x: appAt.left + (R.field[0] + R.textW + 1) * Z, y: appAt.top + (R.field[1] + (R.field[3] - R.size * 1.25) / 2) * Z, h: R.size * 1.25 * Z };
    const caret = !sent && (idle <= 0 || (idle * 1000) % 1060 < 560) ? caretAt : null;
    // Blip at the edge. At rest only his antenna shows (0.35 of him below the edge is the knob's); out, he looks across
    // the screen as the rest window has him, then at the words; reading, his long neck (back in for his double take);
    // once it is sent he is gone (1.2) until he is home again.
    const out = t >= T.out && t < T.send - 0.04;
    const rest = { y: restY, t, sink: out ? 0 : t < T.send || t >= T.back ? 0.35 : 1.2, pose: out && t >= T.crane && t < T.take ? "crane" : "peek",
      look: !out ? null : t < T.type - 0.2 ? [-60, Math.sin(t * 1.3 * 2.2) * 40] : [caretAt.x - W, caretAt.y + caretAt.h / 2 - restY] };
    // The whole of him: over to the box in one hop, "done" beside the new to-do, and home in another.
    let walk = null;
    if (t >= T.hop && t < T.gone) {
      const at = t < T.on ? arc(home, perch, K(t, T.hop, T.on)) : t < T.off ? perch : arc(perch, home, K(t, T.off, T.gone));
      await play(t < T.on ? "travel" : t < T.off ? "done" : "travel", t, t >= T.on && t < T.off ? "rest" : undefined);
      walk = { ...at, H: WALK_H, face: t < T.off ? -1 : 1, now: t * 1000 };
    }
    await page.evaluate((p) => window.STAGE.set(p), { app: appAt, caret, rest, walk, dt, brand: brand(t), fade: io(K(t, T.end - 0.1, T.end + 0.3)) });
  }

  const n = Math.round(DURATION * FPS), want = stills ? new Set(stills.map((s) => Math.round(s * FPS))) : null;
  const dir = stills ? path.join(out, `stills-${ratio}`) : fs.mkdtempSync(path.join(os.tmpdir(), "x0-remind-"));
  fs.mkdirSync(dir, { recursive: true });
  const last = want ? Math.max(...want) : n - 1;
  for (let i = 0; i <= last; i++) {
    await step(i / FPS, 1 / FPS);
    if (!want) await page.screenshot({ path: path.join(dir, `f${String(i).padStart(5, "0")}.png`) });
    else if (want.has(i)) await page.screenshot({ path: path.join(dir, `${(i / FPS).toFixed(2)}s.png`) });
  }
  if (!stills) {
    const file = `${NAME}-${ratio}.mp4`, video = path.join(out, file);
    const r = spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", String(FPS), "-i", path.join(dir, "f%05d.png"), "-c:v", "libx264", "-profile:v", "high", "-level", "4.2",
      "-pix_fmt", "yuv420p", "-crf", "17", "-preset", "slow", "-movflags", "+faststart", "-an", video]);
    if (r.status !== 0) { console.error(r.stderr.toString()); process.exit(1); }
    if (opt("poster", null) != null) fs.copyFileSync(path.join(dir, `f${String(Math.round(Number(opt("poster")) * FPS)).padStart(5, "0")}.png`), path.join(out, `${NAME}-${ratio}.png`));
    fs.rmSync(dir, { recursive: true, force: true });
    if (!has("silent")) {
      const keys = letters.filter((_, i) => QUESTION[i] !== " ").map((at) => ({ at, kind: "key", gain: 0.4 }));
      const cues = [...keys, { at: T.send, kind: "send", gain: 0.8 }, { at: T.land + 0.12, kind: "land", gain: 0.7 }, { at: T.on, kind: "land", gain: 0.45 }, { at: T.on + 0.3, kind: "notify", gain: 0.8 },
        { at: T.on + 0.52, kind: "write", gain: 0.3 }, { at: T.end + 0.4, kind: "write", gain: 0.35 }, { at: T.end + 0.8, kind: "land", gain: 0.35 }, { at: T.end + 1.5, kind: "listen", gain: 0.3 }];
      const wav = path.join(out, "." + file + ".wav"), mute = path.join(out, "." + file);
      fs.writeFileSync(wav, renderSound(cues, DURATION, { base: here }));
      fs.renameSync(video, mute);
      const m = spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-i", mute, "-i", wav, "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ac", "2", "-shortest", "-movflags", "+faststart", video]);
      fs.rmSync(mute, { force: true }); fs.rmSync(wav, { force: true });
      if (m.status !== 0) { console.error(m.stderr.toString()); process.exit(1); }
    }
    console.log(`${file}  ${W * 2}x${H * 2}  ${n} frames  ${(fs.statSync(video).size / 1e6).toFixed(1)} MB`);
  } else console.log(`${ratio}: ${want.size} stills in ${dir}`);
  await ctx.close();
}
await browser.close();
console.log(`times: ${Object.entries(T).map(([k, v]) => `${k} ${v.toFixed(2)}`).join("  ")}  duration ${DURATION}`);
