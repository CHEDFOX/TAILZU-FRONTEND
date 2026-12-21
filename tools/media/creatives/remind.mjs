#!/usr/bin/env node
/**
 * CREATIVE 02 · A REMINDER, FOR REAL. A film of the app's own things on a white page, not a drawing of them: Blip rests
 * behind the right edge, his antenna out; his head peeks, he looks at Nudj's box and cranes his long neck to read a
 * sentence as it is typed; it is sent; the to-do is there in Nudj's list, with "Added ... Undo" under the box; he walks
 * in, says it is done with his body (his own "done"), walks off, and his antenna is back at the edge.
 *
 *   PW_ROOT=<dir with playwright> node tools/media/creatives/remind.mjs <outDir> [--desk ../TAILZU-DESKTOP]
 *     [--ratio 9x16,4x5,1x1] [--stills 1,3,5.5] [--poster 8] [--fps 30] [--silent] [--name x0-blip-remind]
 *
 * What is whose: the sentence, the to-do the app reads in it, its row and the box are the backend's own (plan.mjs wrote
 * them to planScreens.json; run it again for another sentence). They are drawn by the desktop app's own window page
 * (src/app/app.html, its renderer told to paint that screen). Blip is the desktop's (src/shared/blip.js): at the edge
 * as the rest window draws him, whole as the app's small Blip plays his catalog. The film only says when.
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
const REST_H = 96;                 // how tall he is at the edge (the app's knob desktop.rest.height, 64 there)
const WALK_H = 118;                // and whole, on the floor
const hash = (n) => { let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); x ^= x >>> 16; return (x >>> 0) / 4294967296; };
const K = (t, a, b) => Math.max(0, Math.min(1, (t - a) / (b - a)));
const io = (k) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);
// when each letter lands: a typist's rhythm
const T = { out: 0.4, type: 1.25 };   // his head comes out; the first letter
const letters = []; { let t = T.type; for (let i = 0; i < QUESTION.length; i++) { letters.push(t); t += 0.05 * (0.75 + hash(i * 7 + 3) * 0.6); } }
T.crane = T.type + 0.8;            // his long neck, to read
T.typed = letters[letters.length - 1];
T.send = T.typed + 0.55;           // the send key; he is gone behind the edge
T.added = T.send + 0.4;            // the to-do is in the list
T.in = T.added + 0.55;             // he walks in
T.there = T.in + 1.45;             // he is by the box: done
T.leave = T.there + 2.0;           // and walks off
T.gone = T.leave + 1.55;
T.back = T.gone + 0.15;            // his antenna at the edge again
const DURATION = Math.ceil((T.back + 1.0) * 2) / 2;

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
  if (row) { row.style.opacity = String(rowK); row.style.transform = `translateY(${(1 - rowK) * 8}px)`; }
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
  await page.goto(`${pathToFileURL(path.join(here, "remind.html")).href}?desk=${encodeURIComponent(pathToFileURL(DESK).href + "/")}&rest=${REST_H}`);
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 60000 });
  const app = page.frames().find((f) => f.url().endsWith("src/app/app.html"));
  await app.waitForFunction(() => typeof repaint === "function" && typeof node === "function", null, { timeout: 60000 });
  const APP = await page.evaluate(() => window.STAGE.app);
  await app.evaluate(paint, [PLAN.before, {}]);
  await app.evaluate(() => document.fonts.ready);

  // where things are on the stage (CSS px): the app's page a step bigger than life, its box's middle near the picture's
  const first = await app.evaluate(hold, ["", 1]);
  const Z = 1.16, boxMid = first.box[1] + first.box[3] / 2;
  const appAt = { left: Math.round((W - APP.w * Z) / 2), top: Math.round(H * (H > 800 ? 0.45 : H > 600 ? 0.37 : 0.34) - boxMid * Z), z: Z };
  const restY = Math.round(H * 0.6);                                     // where he rests at the edge (restSpot.js REST_AT is 0.58)
  const floorY = Math.round(Math.min(H - 30, appAt.top + first.bottom * Z + 64 + WALK_H));   // the floor he walks on, under the box's answer
  const stand = W / 2 + 104, off = W + 90;                               // where he stops, and where he comes from and goes to

  let added = false, playing = "";
  const play = async (name, t, then) => { if (playing !== name) { playing = name; await page.evaluate(([n, now, th]) => window.STAGE.play(n, now, th), [name, t * 1000, then ?? null]); } };

  async function step(t, dt) {
    if (!added && t >= T.added) { added = true; await app.evaluate(paint, [PLAN.after, { say: "", boxed: { kind: "added", line: PLAN.line, undo: PLAN.undo } }]); }
    const n = letters.filter((at) => at <= t).length, sent = t >= T.send;
    const R = await app.evaluate(hold, [sent ? "" : QUESTION.slice(0, n), added ? io(K(t, T.added, T.added + 0.4)) : 1]);
    // the caret: after the last letter while it is being written, blinking when nothing is
    const idle = n === 0 ? t : n >= QUESTION.length ? t - T.typed : 0;
    const caretAt = { x: appAt.left + (R.field[0] + R.textW + 1) * Z, y: appAt.top + (R.field[1] + (R.field[3] - R.size * 1.25) / 2) * Z, h: R.size * 1.25 * Z };
    const caret = !sent && (idle <= 0 || (idle * 1000) % 1060 < 560) ? caretAt : null;
    // Blip at the edge. At rest only his antenna shows (0.35 of him below the edge is the knob's); out, he looks across
    // the screen as the rest window has him, then at the words; reading, his long neck; once it is sent he is gone
    // (1.2), and comes round whole.
    const out = t >= T.out && t < T.send - 0.04;
    const rest = { y: restY, t, sink: out ? 0 : t < T.send || t >= T.back ? 0.35 : 1.2, pose: out && t >= T.crane ? "crane" : "peek",
      look: !out ? null : t < T.type - 0.25 ? [-60, Math.sin(t * 1.3 * 2.2) * 40] : [caretAt.x - W, caretAt.y + caretAt.h / 2 - restY] };
    // The whole of him: strolling in from the right, "done" by the box, strolling off.
    let walk = null;
    if (t >= T.in && t < T.gone) {
      const x = t < T.there ? off + (stand - off) * io(K(t, T.in, T.there)) : t < T.leave ? stand : stand + (off - stand) * io(K(t, T.leave, T.gone));
      await play(t < T.there ? "stroll" : t < T.leave ? "done" : "stroll", t, t >= T.there && t < T.leave ? "rest" : undefined);
      walk = { x, y: floorY, H: WALK_H, face: t < T.leave ? -1 : 1, now: t * 1000 };
    }
    await page.evaluate((p) => window.STAGE.set(p), { app: appAt, caret, rest, walk, dt });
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
      const cues = [...keys, { at: T.send, kind: "send", gain: 0.8 }, { at: T.added, kind: "land", gain: 0.7 }, { at: T.there + 0.25, kind: "notify", gain: 0.8 }];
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
