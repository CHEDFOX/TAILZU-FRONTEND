#!/usr/bin/env node
/**
 * CREATIVE 02 · ASK, FOR REAL. A film of the desktop app's own Blip and its own Ask page (TAILZU-DESKTOP), not a
 * drawing of them: Blip rests behind the right edge, his antenna out; his head peeks, he looks at the type box and
 * cranes his long neck to read a question as it is written; it is sent; he is called in (drops from the edge, a bounce),
 * grows, walks to his spot, and the answer's card comes up out of his antenna while he thinks (floating, cross-legged),
 * explains (both hands) and is done; the card folds away, he shrinks, walks off, and his antenna is back at the edge.
 *
 *   PW_ROOT=<dir with playwright> node tools/media/creatives/ask.mjs <outDir> [--desk ../TAILZU-DESKTOP]
 *     [--ratio 9x16,4x5,1x1] [--stills 1,3,5.5] [--poster 9] [--fps 30] [--silent] [--name x0-blip-ask] [--q "..."]
 *
 * How: ask.html is a white stage with the type box, Blip at rest (the rest window's own drawing) and a frame holding
 * guide.html as the app opens its card window (?layer=card), on the page's own review clock (?demo&capture:
 * window.__step). This script plays the app's part (src/agent/ask.js): it sends the page the messages the app sends
 * (where, show, heard, say, state, hide), moves the card's window when the page asks (companionGo, answered with
 * "moved"), and takes a picture of the stage every frame. Blip's moves for Ask are the page's own, picked from his
 * catalog by what is going on; the knobs set here only take the dice out of it, so the film is the same every time.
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
if (!out) { console.error("usage: ask.mjs <outDir> [--desk <TAILZU-DESKTOP>] [--ratio 9x16,4x5,1x1] [--stills a,b] [--fps n] [--silent] [--name n]"); process.exit(1); }
const DESK = path.resolve(opt("desk", path.join(here, "../../../../TAILZU-DESKTOP")));
const GUIDE = path.join(DESK, "src/agent/guide/guide.html");
if (!fs.existsSync(GUIDE)) { console.error(`ask: no desktop app at ${DESK} (give --desk <path to TAILZU-DESKTOP>)`); process.exit(1); }
const FPS = Number(opt("fps", "30")), NAME = opt("name", "x0-blip-ask");
const RATIOS = { "9x16": [540, 960], "4x5": [540, 675], "1x1": [540, 540] };      // CSS px, drawn at 2x
const stills = opt("stills", null)?.split(",").map(Number) ?? null;
fs.mkdirSync(out, { recursive: true });

// ---- the film ------------------------------------------------------------------------------------------------------
const QUESTION = opt("q", "Remind me to water Gerald every Tuesday. He's a fern. He gets dramatic.");
const ANSWER = ["Every Tuesday, 9 am: water Gerald.", "I'll nudge you before he gets dramatic."];
const HINT = "Ask your bots anything";
const REST_H = 84;                 // how tall he is at the edge (the app's knob desktop.rest.height, 64 there)
const hash = (n) => { let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); x ^= x >>> 16; return (x >>> 0) / 4294967296; };
const K = (t, a, b) => Math.max(0, Math.min(1, (t - a) / (b - a)));
// when each letter lands: a typist's rhythm, a breath after a full stop
const T = { out: 0.4, type: 1.25 };   // his head comes out; the first letter
const letters = []; { let t = T.type; for (let i = 0; i < QUESTION.length; i++) { letters.push(t); t += 0.034 * (0.75 + hash(i * 7 + 3) * 0.6) + (/[.!?]/.test(QUESTION[i]) && QUESTION[i + 1] === " " ? 0.26 : 0); } }
T.crane = T.type + 0.8;            // his long neck, to read
T.typed = letters[letters.length - 1];
T.send = T.typed + 0.5;            // the send key; he is gone behind the edge
T.show = T.send + 0.35;            // the question is Ask's: he drops in from the edge, and walks to his spot
T.card = T.show + 1.75;            // there, the card comes up out of his antenna
T.say = T.card + 1.5;              // the answer, a sentence at a time
T.say2 = T.say + 0.85;
T.done = T.say + 2.2;
T.hide = T.done + 1.3;
T.back = T.hide + 3.0;             // his antenna at the edge again
const DURATION = Math.ceil((T.back + 1.0) * 2) / 2;

// ---- inside the card's frame, before the page's own scripts: its clock is the film's, and the app's bridge is this script ----
const INIT = () => {
  if (!/guide\.html$/.test(location.pathname)) return;
  let a = 20261221;
  Math.random = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  // The page's timers (a walk's end, the wait before he goes to his spot) run on the film's clock, not the wall's.
  let vt = 0, id = 0; const timers = new Map();
  window.setTimeout = (fn, ms, ...args) => { timers.set(++id, { at: vt + (Number(ms) || 0), fn, args }); return id; };
  window.setInterval = (fn, ms, ...args) => { timers.set(++id, { at: vt + (Number(ms) || 0), fn, args, every: Math.max(1, Number(ms) || 0) }); return id; };
  window.clearTimeout = window.clearInterval = (i) => { timers.delete(i); };
  const calls = [];
  window.__film = {
    calls,
    advance(ms) {
      vt += ms;
      for (let guard = 0; guard < 2000; guard++) {
        let due = 0; for (const [i, t] of timers) if (t.at <= vt && (!due || t.at < timers.get(due).at)) due = i;
        if (!due) break;
        const t = timers.get(due); if (t.every) t.at += t.every; else timers.delete(due);
        try { t.fn(...t.args); } catch (e) { console.error(e); }
      }
    },
  };
  if (/layer=card/.test(location.search)) {
    let cb = () => {};
    const no = () => {};
    window.tailzuGuide = {
      onGuide: (f) => { cb = f; }, send: (m) => cb(m),
      confirm: no, permit: no, mouse: no, spoken: no, dismiss: no, offer: no, mute: no, note: no, openCard: no, toggleVoice: no, cardBox: no, companionShape: no,
      companionGo: (m) => { calls.push(["go", m]); }, companionBlip: (s) => { calls.push(["blip", s]); },
    };
  }
  document.addEventListener("DOMContentLoaded", () => {
    const st = document.createElement("style");
    st.textContent = ".mock,#mockpill{display:none!important}html,body{background:transparent!important}";
    document.head.appendChild(st);
  });
};

const browser = await chromium.launch({ args: ["--no-sandbox", "--allow-file-access-from-files"] });
for (const ratio of opt("ratio", "9x16").split(",")) {
  const [W, H] = RATIOS[ratio];
  const SCALE = H < 600 ? 0.95 : 1.2;   // Ask's words and Blip, times their usual size (less where there is less room)
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2 });
  await ctx.addInitScript(INIT);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => { console.error(`${ratio}: page error: ${e.message}`); process.exitCode = 1; });
  page.on("console", (m) => { if (m.type() === "error") console.error(`${ratio}: ${m.text()}`); });
  await page.goto(`${pathToFileURL(path.join(here, "ask.html")).href}?guide=${encodeURIComponent(pathToFileURL(GUIDE).href)}&rest=${REST_H}`);
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 60000 });
  const card = page.frames().find((f) => f.url().includes("layer=card"));
  await card.waitForFunction(() => window.__ready === true, null, { timeout: 60000 });
  const CARD = await page.evaluate(() => window.STAGE.card);
  // Which of his moves he makes for each part of a question (the page's own knobs): one each, no dice; nothing odd while
  // he waits, no long neck. And how fast he walks.
  await card.evaluate(() => window.TailzuKnobs.setKnobs({ labels: {}, flags: {
    "desktop.guide.bodyThinking": "monk", "desktop.guide.bodySpeaking": "explain", "desktop.guide.bodyWaiting": "look",
    "desktop.guide.bodyQuirkFirstS": 99, "desktop.guide.bodyNeckFirstS": 99, "desktop.guide.walkPxS": 300, "desktop.guide.bodyCallMs": 550, "desktop.guide.relayVoice": false,
  } }));
  // The film is watched on a phone: the words and Blip a step bigger, asked for the way the app asks (its text size, a look).
  await card.evaluate((s) => { window.__guide.send({ type: "ui", act: "text", data: { scale: s } }); window.__guide.send({ type: "ui", act: "look", data: { blip: { size: s } } }); }, SCALE);

  // where things are on the stage (CSS px)
  const floorY = H - 44, restY = Math.round(H * 0.58);          // the floor he stands on; where he rests at the edge (restSpot.js REST_AT)
  const boxBottom = Math.round(Math.min(H * 0.44, floorY - (130 + 46 + 190) * SCALE - 40));
  const spot = { cx: W / 2, bottom: floorY };                   // where he stands for the question
  const drop = { cx: W - 84, bottom: floorY };                  // where he comes down, called in from the edge
  const exit = { cx: W + 150, bottom: floorY };                 // and where he walks off to
  // The "screen" as the page is told of it: as wide as puts his drop where it is (the page keeps his window on the
  // screen), and wider once he is to walk off the picture.
  const half = CARD.w / 2, margin = 12;
  let work = { x: 0, y: 0, width: drop.cx + half + margin, height: floorY + margin };
  let floor = { ...drop }, go = null, blipAt = { x: W, y: restY, edge: true };
  const win = () => ({ x: floor.cx - half, y: floor.bottom - CARD.h, width: CARD.w, height: CARD.h });
  const where = () => ({ type: "where", win: win(), work, pillBlip: blipAt, spots: [{ ...spot, cost: 0 }], colW: CARD.w, margin, reduced: false });
  const tell = (m) => card.evaluate((m) => window.__guide.send(m), m);

  // what happens when: each fires once, on the first frame at or after its time
  const events = [
    // The question is up but its card is not drawn yet (the app's "bare"): he comes first, the card once he is on his spot.
    [T.show, async () => { await tell(where()); await tell({ type: "show", state: "thinking", label: "Thinking", app: "Plan", bare: true }); await tell({ type: "heard", text: QUESTION }); }],
    [T.card, () => card.evaluate(() => openCard())],
    [T.say, async () => { await tell({ type: "say", text: ANSWER[0] }); await card.evaluate(() => setSpeaking(true)); }],
    [T.say2, () => tell({ type: "say", text: ANSWER[1], append: true })],
    [T.done, async () => { await card.evaluate(() => setSpeaking(false)); await tell({ type: "state", state: "done" }); }],
    [T.hide, async () => { work = { x: 0, y: 0, width: W + 800, height: floorY + margin }; blipAt = { x: exit.cx, y: exit.bottom - 2, edge: false }; await tell(where()); await tell({ type: "hide" }); }],
  ].sort((a, b) => a[0] - b[0]);
  let fired = 0;
  const log = [];

  async function step(t, dt) {
    while (fired < events.length && events[fired][0] <= t + 1e-6) await events[fired++][1]();
    if (go) { const k = go.ms > 0 ? K(t, go.t0, go.t0 + go.ms / 1000) : 1; floor = { cx: go.from.cx + (go.to.cx - go.from.cx) * k, bottom: go.from.bottom + (go.to.bottom - go.from.bottom) * k }; }
    // the stage: the words so far, the send key, the card's window on its way, and Blip at the edge
    const n = letters.filter((at) => at <= t).length, sent = K(t, T.send, T.send + 0.22);
    const idle = n === 0 ? t : n >= QUESTION.length ? t - T.typed : 0;
    const out = t >= T.out && t < T.send - 0.04;
    await page.evaluate((p) => window.STAGE.set(p), {
      boxBottom, hint: HINT, text: sent >= 1 ? "" : QUESTION.slice(0, n), gone: sent, dt,
      caret: idle <= 0 || (idle * 1000) % 1060 < 560, on: sent >= 1 ? 1 - K(t, T.send + 0.22, T.send + 0.5) : K(t, T.type, T.type + 0.2), press: K(t, T.send - 0.06, T.send + 0.2),
      floor,
      // At rest only his antenna shows (0.35 of him below the edge is the knob's); out, he looks across the screen as
      // the rest window has him, then at the words; reading, his long neck; called, gone (1.2) until he is back.
      rest: { y: restY, t, sink: out ? 0 : t < T.send || t >= T.back ? 0.35 : 1.2, pose: out && t >= T.crane ? "crane" : "peek",
        look: !out ? null : t < T.type - 0.25 ? [-60, Math.sin(t * 1.3 * 2.2) * 40] : "caret" },
    });
    await card.evaluate((ms) => { window.__film.advance(ms); window.__step(ms); }, dt * 1000);
    // what the page asked of the app meanwhile: move its window (answered when it is there), let Blip go, take him back
    for (const [what, m] of await card.evaluate(() => window.__film.calls.splice(0))) {
      if (what === "go") { go = { from: { ...floor }, to: { cx: m.cx, bottom: m.bottom }, ms: Number(m.ms) || 0, t0: t, tok: m.tok, told: false }; if (!go.ms) floor = { ...go.to }; }
      log.push(`${t.toFixed(2)} ${what} ${JSON.stringify(m)}`);
    }
    if (go && !go.told && t >= go.t0 + go.ms / 1000) { go.told = true; floor = { ...go.to }; await tell({ ...where(), type: "moved", tok: go.tok }); }
  }

  const n = Math.round(DURATION * FPS), want = stills ? new Set(stills.map((s) => Math.round(s * FPS))) : null;
  const dir = stills ? path.join(out, `stills-${ratio}`) : fs.mkdtempSync(path.join(os.tmpdir(), "x0-ask-"));
  fs.mkdirSync(dir, { recursive: true });
  const last = want ? Math.max(...want) : n - 1;
  for (let i = 0; i <= last; i++) {
    await step(i / FPS, 1 / FPS);
    if (!want) await page.screenshot({ path: path.join(dir, `f${String(i).padStart(5, "0")}.png`) });
    else if (want.has(i)) await page.screenshot({ path: path.join(dir, `${(i / FPS).toFixed(2)}s.png`) });
  }
  if (has("log")) console.log(log.join("\n"));
  if (!stills) {
    const file = `${NAME}-${ratio}.mp4`, video = path.join(out, file);
    const r = spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", String(FPS), "-i", path.join(dir, "f%05d.png"), "-c:v", "libx264", "-profile:v", "high", "-level", "4.2",
      "-pix_fmt", "yuv420p", "-crf", "17", "-preset", "slow", "-movflags", "+faststart", "-an", video]);
    if (r.status !== 0) { console.error(r.stderr.toString()); process.exit(1); }
    if (opt("poster", null) != null) fs.copyFileSync(path.join(dir, `f${String(Math.round(Number(opt("poster")) * FPS)).padStart(5, "0")}.png`), path.join(out, `${NAME}-${ratio}.png`));
    fs.rmSync(dir, { recursive: true, force: true });
    if (!has("silent")) {
      const keys = letters.filter((_, i) => QUESTION[i] !== " ").map((at) => ({ at, kind: "key", gain: 0.4 }));
      const cues = [...keys, { at: T.send, kind: "send", gain: 0.8 }, { at: T.show + 0.6, kind: "land", gain: 0.7 }, { at: T.done + 0.1, kind: "notify", gain: 0.8 }];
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
