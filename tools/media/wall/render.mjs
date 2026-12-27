#!/usr/bin/env node
/**
 * The Wall's films to MP4, frame by frame from the page's own clock (wall.html, wallkit.js), several pages at once.
 *
 *   PW_ROOT=$(npm root -g)/.. node tools/media/wall/render.mjs <outDir> [clip ...] [options]
 *
 *   --scale 0.5        draw smaller (a quick look)            --fps 60, --crf 16 (or the film's own: grain is dear, so 21)
 *   --at 1,2.5,4       stills at these seconds, and a sheet   --every 0.5   stills on every half second, and a sheet
 *   --range 3,6        only these seconds                     --silent      no sound
 *   --jobs 4           pages drawing at once                  --fast        no motion blur
 *
 * --play is the other sound of a film (play.mjs, music/<film>-play.ogg): <film>-play.mp4.
 * --remix film.mp4 keeps the pictures of a finished film and only makes its sound again.
 * The music is music/<film>.ogg (score.py); over it, quietly, goes what is typed and dropped in the picture. H.264 High,
 * yuv420p, faststart, AAC stereo, brought to about -14 LUFS with a -1 dB ceiling. A film that has no music there gets the sound of sound.mjs alone.
 */
import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { render as sound } from "./sound.mjs";
import { render as cinema } from "./cinema.mjs";
import { playful } from "./play.mjs";

const here = path.dirname(fileURLToPath(import.meta.url)), REAL = new Set(["key", "space", "back", "pop", "air", "whoosh", "dust", "thud", "tick", "boing", "pip", "coin", "win", "bonk", "fall", "creak", "crunch", "zip", "talk", "slab", "wah", "string"]); // what is heard of the picture itself, when there is music
const { chromium } = createRequire(path.join(process.env.PW_ROOT || here, "/"))("playwright");
const argv = process.argv.slice(2), VAL = new Set(["scale", "fps", "crf", "at", "every", "range", "jobs", "cols", "remix"]), opt = {}, pos = [];
for (let i = 0; i < argv.length; i++) { if (argv[i].startsWith("--")) { const k = argv[i].slice(2); opt[k] = VAL.has(k) ? argv[++i] : true; } else pos.push(argv[i]); }
const [out, ...clips] = pos; if (!out || !clips.length) { console.error("usage: render.mjs <outDir> <clip ...> [--scale s] [--at a,b | --every s] [--range a,b] [--fps n] [--crf n] [--jobs n] [--silent] [--fast]"); process.exit(1); }
const SCALE = +(opt.scale ?? 1), JOBS = +(opt.jobs ?? Math.max(1, os.cpus().length)), w = Math.round(1080 * SCALE / 2) * 2;
fs.mkdirSync(out, { recursive: true });
const run = (cmd, a) => { const r = spawnSync(cmd, a, { maxBuffer: 1 << 28 }); if (r.status !== 0) { console.error(r.stderr?.toString().slice(-1500)); process.exit(1); } return r; };

async function open(clip) {
  const browser = await chromium.launch({ args: ["--no-sandbox", "--allow-file-access-from-files"] }), page = await browser.newPage({ viewport: { width: 400, height: 400 } });
  page.on("pageerror", (e) => { console.error(`${clip}: ${e.message}`); process.exitCode = 1; }); page.on("console", (m) => { if (m.type() === "error") console.error(`${clip}: ${m.text()}`); });
  await page.goto(`${pathToFileURL(path.join(here, "wall.html")).href}?clip=${clip}&w=${w}${opt.fps ? `&fps=${opt.fps}` : ""}${opt.fast ? "&fast=1" : ""}${opt.hud ? "&hud=1" : ""}`);
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 60000 });
  const grab = async (t, file) => { const d = await page.evaluate((t) => { window.__frame(t); return document.getElementById("c").toDataURL("image/png"); }, t); fs.writeFileSync(file, Buffer.from(d.slice(d.indexOf(",") + 1), "base64")); };
  return { browser, page, grab };
}

for (const clip of clips) {
  const t0 = Date.now(), first = await open(clip), info = await first.page.evaluate(() => window.CLIP), D = info.duration, FPS = +(opt.fps ?? info.fps ?? 60), CRF = String(opt.crf ?? info.crf ?? 16);
  if (opt.at || opt.every) {
    const at = opt.at ? opt.at.split(",").map(Number) : Array.from({ length: Math.ceil(D / +opt.every) }, (_, i) => +(i * +opt.every).toFixed(3)), dir = path.join(out, `stills-${clip}`); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
    const files = at.map((t, i) => path.join(dir, `${String(i).padStart(3, "0")}-${t.toFixed(2)}s.png`)); for (let i = 0; i < at.length; i++) await first.grab(at[i], files[i]);
    const list = path.join(dir, "list.txt"), cols = +(opt.cols ?? Math.min(8, files.length)); fs.writeFileSync(list, files.map((f) => `file '${path.resolve(f)}'`).join("\n"));
    run("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", list, "-vf", `scale=270:-2,tile=${cols}x${Math.ceil(files.length / cols)}:padding=6:margin=6:color=0xBBBBBB`, "-frames:v", "1", path.join(out, `sheet-${clip}.png`)]);
    fs.rmSync(list); await first.browser.close(); console.log(`${clip}: ${files.length} stills of ${D.toFixed(2)} s, ${((Date.now() - t0) / 1000).toFixed(0)} s`); continue;
  }
  const [a, b] = opt.range ? opt.range.split(",").map(Number) : [0, D], n = Math.round((b - a) * FPS), dir = fs.mkdtempSync(path.join(os.tmpdir(), "wall-")), chunk = Math.ceil(n / JOBS), pages = [first];
  while (pages.length < JOBS && !opt.remix) pages.push(await open(clip));
  if (!opt.remix) await Promise.all(pages.map(async (p, j) => { for (let i = j * chunk; i < Math.min(n, (j + 1) * chunk); i++) await p.grab(a + i / FPS, path.join(dir, `f${String(i).padStart(5, "0")}.png`)); }));
  const seen = opt.remix ? ["-i", opt.remix] : ["-framerate", String(FPS), "-i", path.join(dir, "f%05d.png")], file = path.join(out, `${clip}${opt.play ? "-play" : ""}${SCALE !== 1 ? `-${w}w` : ""}${opt.range ? `-${a}-${b}s` : ""}.mp4`), wav = path.join(dir, "s.wav"), V = ["-c:v", "libx264", "-profile:v", "high", "-preset", "slow", "-crf", CRF, "-pix_fmt", "yuv420p", "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-movflags", "+faststart"];
  const vf = "scale=out_color_matrix=bt709:out_range=tv"; let lufs = "";
  if (opt.silent) run("ffmpeg", ["-y", "-loglevel", "error", "-framerate", String(FPS), "-i", path.join(dir, "f%05d.png"), "-vf", vf, ...V, file]);
  else {
    const own = await first.page.evaluate(() => window.__cues()), cues = (opt.play ? playful(clip, own) : own).filter((c) => c.at < b && c.at + (c.dur ?? 1) > a).map((c) => ({ ...c, at: c.at - a })); const bed = path.join(here, "music", `${clip}${opt.play ? "-play" : ""}.ogg`), played = fs.existsSync(bed); if (played) fs.writeFileSync(wav, over(bed, sound(cues.filter((c) => REAL.has(c.kind)).map((c) => (c.kind === "whoosh" ? { ...c, kind: "air" } : c)), n / FPS, { loop: info.loop }), n, FPS, a, opt.play ? 0.58 : info.fx ?? 0.17)); else fs.writeFileSync(wav, (info.hall ? cinema : sound)(cues, n / FPS, { loop: info.loop }));
    const m = run("ffmpeg", ["-hide_banner", "-i", wav, "-af", "ebur128=peak=true", "-f", "null", "-"]).stderr.toString(), I = +(/I:\s+(-?[\d.]+) LUFS/.exec(m.slice(m.lastIndexOf("Summary")))?.[1] ?? -20), gain = clampDb((played ? -14 : info.loud ?? -15) - I); lufs = `  ${I.toFixed(1)} LUFS ${gain >= 0 ? "+" : ""}${gain.toFixed(1)} dB`;
    run("ffmpeg", ["-y", "-loglevel", "error", ...seen, "-i", wav, "-map", "0:v", "-map", "1:a", ...(opt.remix ? [] : ["-vf", vf]), "-af", info.hall || played ? `volume=${gain}dB,aresample=192000,alimiter=limit=0.68:level=false:attack=2:release=50:latency=1,aresample=48000` : `volume=${gain}dB,alimiter=limit=0.8:level=false:attack=3:release=60:latency=1`, ...(opt.remix ? ["-c:v", "copy", "-movflags", "+faststart"] : V), "-c:a", "aac", ...(info.hall || played ? ["-aac_tns", "0", "-aac_pns", "0", "-aac_is", "0"] : []), "-b:a", info.hall || played ? "320k" : "192k", "-ar", "48000", "-shortest", file]);
  }
  fs.rmSync(dir, { recursive: true, force: true }); await Promise.all(pages.map((p) => p.browser.close()));
  console.log(`${path.basename(file)}  ${w}x${w * 16 / 9}  ${n} frames  ${(n / FPS).toFixed(2)} s${lufs}  ${(fs.statSync(file).size / 1e6).toFixed(1)} MB  (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
}
/** The music of music/<film>.ogg, and what is typed and dropped in the picture on top of it, quietly. */
function over(bed, fx, n, FPS, from, gain) {
  const N = Math.round(n / FPS * 48000), raw = path.join(os.tmpdir(), `bed-${process.pid}.f32`); run("ffmpeg", ["-y", "-loglevel", "error", "-ss", String(from), "-i", bed, "-f", "f32le", "-ac", "2", "-ar", "48000", raw]); const b = fs.readFileSync(raw), m = new Float32Array(b.buffer, b.byteOffset, b.length >> 2); fs.rmSync(raw);
  const out = Buffer.from(fx), v = Math.min(N * 2, (fx.length - 44) / 2); for (let i = 0; i < v; i++) out.writeInt16LE(Math.round(Math.max(-1, Math.min(1, 0.7 * (m[i] ?? 0) + gain * fx.readInt16LE(44 + i * 2) / 32768)) * 32767), 44 + i * 2); return out;
}
function clampDb(v) { return Math.max(-12, Math.min(14, v)); }
