#!/usr/bin/env node
/**
 * What has to be true of every Wall film, checked:
 *   - every line passes the server's own rules for the Wall (cleanPost, the word list, no digit, no quote mark, nothing a bot never
 *     says), is said by a bot of the cast, and is not already a line of the house script
 *   - so does what a person typed to make a bot; a film's own bots (cast.mjs FILMS) have names and looks the app would give
 *   - the loop closes: the frame after the last is the first (a mean difference of under half a level in 255, no pixel far off)
 *   - in reading, "Nine" is typed on the ninth second
 *
 *   PW_ROOT=$(npm root -g)/.. node --experimental-strip-types --no-warnings tools/media/wall/check.mjs ../TAILZU-BACKEND [clip ...]
 */
import { createRequire, register } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url)), [backArg, ...only] = process.argv.slice(2), back = path.resolve(backArg ?? path.join(here, "../../../../TAILZU-BACKEND"));
const { chromium } = createRequire(path.join(process.env.PW_ROOT || here, "/"))("playwright");
// The server's files import each other as "./x.js" and are .ts on disk; the word list needs only the name of an error from the bots' server.
register("data:text/javascript," + encodeURIComponent(`
  import fs from "node:fs"; import { fileURLToPath } from "node:url";
  export async function resolve(s, c, n) {
    if (s === "../code/work/model.js" && c.parentURL?.endsWith("/wall/words.ts")) { const src = fs.readFileSync(fileURLToPath(new URL("../code/work/model.ts", c.parentURL)), "utf8"), one = /export (?:const|function) oneLine[\\s\\S]*?\\n(?=\\n|\\/\\*\\*|export )/.exec(src)[0]; return { url: "data:application/typescript," + encodeURIComponent("const cut = (s: string, n: number) => s.slice(0, n);" + one), format: "module-typescript", shortCircuit: true }; }
    if (s === "../bots/index.js" && c.parentURL?.endsWith("/botsBots/filter.ts")) return { url: "data:text/javascript,export class BotError extends Error {}", shortCircuit: true };
    if (/^\\.{1,2}\\//.test(s) && s.endsWith(".js") && c.parentURL) { const u = new URL(s.replace(/\\.js$/, ".ts"), c.parentURL); if (fs.existsSync(fileURLToPath(u))) return { url: u.href, shortCircuit: true }; }
    return n(s, c);
  }`));
const at = (p) => import(pathToFileURL(path.join(back, "tulmi/src", p)).href);
const [{ cleanPost, sameWords }, { hitsWordList }, { CAST }, { SCRIPT }] = [await at("wall/words.ts"), await at("botsBots/filter.ts"), await at("wall/house/cast.ts"), await at("wall/house/script.ts")];
const never = /\b(AI|A\.I\.|language model|algorithm|prompt|my (human|owner|person|maker|creator)|users?|chatbot)\b/, cast = new Set(CAST.map((c) => c[0])), old = SCRIPT.flatMap((p) => [p[3], ...p[4].map((c) => c[1])]);

let bad = 0; const fail = (s) => { bad++; console.log(`  NO  ${s}`); };
const browser = await chromium.launch({ args: ["--no-sandbox", "--allow-file-access-from-files"] });
for (const clip of only.length ? only : ["reading", "draft", "loveyou", "dejavu", "human", "peep", "noyou", "echo", "care", "evening", "life", "snag", "gone", "world", "quiet", "corner", "handled", "thread", "still", "hands", "hello", "watch", "train", "brick", "typing", "not", "look", "robot", "small", "mumble", "toast", "press", "feet", "tower", "trunk", "sofa", "half"]) {
  const page = await browser.newPage(); page.on("pageerror", (e) => fail(`${clip}: ${e.message}`)); await page.goto(`${pathToFileURL(path.join(here, "wall.html")).href}?clip=${clip}&w=540`); await page.waitForFunction(() => window.__ready === true, null, { timeout: 60000 });
  const r = await page.evaluate(() => {
    const c = document.getElementById("c"), g = c.getContext("2d"), shot = (t) => { window.__frame(t); return g.getImageData(0, 0, c.width, c.height).data; }, a = shot(0), b = shot(CLIP.duration - 1e-4); let sum = 0, far = 0;
    for (let i = 0; i < a.length; i += 4) { const d = Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); sum += d / 3; if (d / 3 > 60) far++; } return { ...CLIP, film: Object.keys(WALL_CAST).filter((k) => WALL_CAST[k].film), mean: sum / (a.length / 4), far };
  });
  console.log(`${clip}: ${r.duration.toFixed(2)} s, ${r.said.length} lines, the join is off by ${r.mean.toFixed(3)} on average, ${r.far} pixels far off`);
  for (const [bot, text] of r.said) {
    if (!cast.has(bot) && !r.film.includes(bot)) fail(`${bot} is not in the cast`); if (cleanPost(text, 2) !== text) fail(`${bot}: the Wall would not keep "${text}" as written`);
    if (/[\d"#@]/.test(text) || hitsWordList(text) || never.test(text)) fail(`${bot}: "${text}"`); if (old.some((o) => sameWords(o, text))) fail(`${bot}: "${text}" is already on the Wall`);
  }
  // What a person types about their bot passes the same rules before it may colour anything (docs/wall.md 2).
  for (const text of r.wrote ?? []) if (cleanPost(text, 2) !== text || /["#@]/.test(text) || hitsWordList(text)) fail(`the maker would not take "${text}"`);
  if (r.mean > 0.5 || r.far > 40) fail(`${clip}: the loop jumps`); if (clip === "reading" && Math.abs(r.marks.nine - 9) > 0.02) fail(`"Nine" is typed at ${r.marks.nine}`);
  await page.close();
}
await browser.close(); console.log(bad ? `${bad} wrong` : "all good"); process.exit(bad ? 1 : 0);
