#!/usr/bin/env node
/**
 * Nudj's own screen for creative 02, made by the app's own code (TAILZU-BACKEND), not written here:
 *
 *   the to-do     calendar/words.ts readLine reads the typed sentence, as the box does (its title, day and time)
 *   its row       botsBots/planRows.ts rowOf: the round tick, the title, the grey line
 *   the page      experience/bots/screens/bots/planPage.ts planTodayPhone: the day's list and the one box
 *   the answer    "Added: <title>, <day>, <time>" with Undo, in the words botsBots/planBox.ts puts under the box
 *
 *   node tools/media/creatives/plan.mjs [--back ../TAILZU-BACKEND] [--work <dir with node_modules>] [--q "<sentence>"]
 *
 * Writes planScreens.json: the sentence, what the app read in it, and the screen before and after it is added, each
 * the page's own list and box and nothing else of the page (no header, no "See the week"), for remind.mjs to have the
 * desktop app draw. The backend's code is bundled with esbuild (npx) and run where its packages are: its own folder
 * once `npm install` has been run there, or --work.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : d; };
const BACK = path.resolve(opt("back", path.join(here, "../../../../TAILZU-BACKEND")));
const SRC = path.join(BACK, "tulmi/src");
if (!fs.existsSync(SRC)) { console.error(`plan: no backend at ${BACK} (give --back <path to TAILZU-BACKEND>)`); process.exit(1); }
const WORK = path.resolve(opt("work", path.join(BACK, "tulmi")));
const QUESTION = opt("q", "Remind me to tell the cat he's not the boss at 8 am");

const entry = path.join(WORK, ".x0-plan-entry.ts"), bundle = path.join(WORK, ".x0-plan-bundle.mjs");
fs.writeFileSync(entry, `
export { planTodayPhone } from ${JSON.stringify(path.join(SRC, "experience/bots/screens/bots/planPage.ts"))};
export { rowOf } from ${JSON.stringify(path.join(SRC, "botsBots/planRows.ts"))};
export { clockOf } from ${JSON.stringify(path.join(SRC, "botsBots/planDay.ts"))};
export { readLine } from ${JSON.stringify(path.join(SRC, "calendar/words.ts"))};
`);
const built = spawnSync("npx", ["--yes", "esbuild", entry, "--bundle", "--platform=node", "--format=esm", "--packages=external", `--outfile=${bundle}`, "--log-level=error"], { cwd: WORK, encoding: "utf8" });
fs.rmSync(entry, { force: true });
if (built.status !== 0) { console.error(built.stderr); process.exit(1); }
let P;
try { P = await import(pathToFileURL(bundle).href); }
catch (e) { console.error(`plan: the backend's packages are not in ${WORK} (run npm install in TAILZU-BACKEND/tulmi, or give --work): ${e.message}`); process.exit(1); }
finally { fs.rmSync(bundle, { force: true }); }

// A Monday at noon in India: "at 8 am" is tomorrow's.
const tz = 330, now = Date.UTC(2026, 11, 21, 6, 30), DAY = 86400000;
const dayKey = (ms) => new Date(ms + tz * 60000).toISOString().slice(0, 10);
const today = dayKey(now), tomorrow = dayKey(now + DAY);
const read = P.readLine(QUESTION, now, tz);
if (!read.title || !read.task) { console.error(`plan: the app would not add that as a to-do: ${JSON.stringify(read)}`); process.exit(1); }
const day = read.day ?? (read.time != null && read.time * 60000 <= (now + tz * 60000) % DAY ? tomorrow : today);
if (day !== today && day !== tomorrow) { console.error(`plan: the page lists today and tomorrow, and this is for ${day}`); process.exit(1); }
const at = read.time != null ? Date.parse(`${day}T00:00:00Z`) - tz * 60000 + read.time * 60000 : null;
const label = day === today ? "Today" : "Tomorrow";

const item = { ref: "task", id: "1", kind: "todo", title: read.title, day, start: at, end: null, allDay: false, done: false, fixed: false, source: "box" };
const row = P.rowOf(item, { tz, now, clock: (ms) => P.clockOf(ms, tz), leaves: new Map(), clashes: new Map() });
// planBox.ts ITEM.run: "Added: <title>, <today | tomorrow>, <clock>", with Undo.
const line = `Added: ${read.title}, ${label.toLowerCase()}${at != null ? `, ${P.clockOf(at, tz)}` : ""}`;

const ctx = {
  screenId: "bots.plan", client: "mobile", params: {}, user: { id: "u1" }, can: new Set(["PersonBot"]), blocks: new Set(), desk: { pages: false, notes: false }, tzOffsetMinutes: tz,
  live: { bots: [], needs: [], working: [], week: { done: 0, minutesSaved: 0 }, spend: { monthPaise: 0, budgetPaise: 0 }, usage: {}, tab: {}, greeting: "", now },
};
/** The page with these rows, cut down to its list and its box: the list in a slot of a fixed height just over the box, so the box stays put. */
function screen(rows) {
  const page = P.planTodayPhone(ctx, { v: 2, today, tomorrow, next: { big: "", grey: "", rung: 0 }, needs: null, days: rows.length ? [{ key: day, label, rows, more: 0 }] : [], week: [] });
  const body = page.root.children[0].children, box = page.root.children[1].children[0];
  const list = body.filter((n) => n.type === "Stack" && n.children?.[0]?.props?.content === label);
  if (rows.length && list.length !== 1) throw new Error("plan: planPage.ts has changed shape");
  // As on the page, the list and the box share their left edge: the round tick stands over the box's own edge.
  return { ...page, root: { type: "Stack", style: { flexDirection: "column", backgroundColor: "#ffffff" }, children: [
    { type: "Stack", style: { flexDirection: "column", height: 112, justifyContent: "flex-end", paddingBottom: 22 }, children: list },
    box,
  ] } };
}
const out = { question: QUESTION, read, line, undo: { item: "pt:1", action: "undo" }, before: screen([]), after: screen([row]) };
fs.writeFileSync(path.join(here, "planScreens.json"), JSON.stringify(out) + "\n");
console.log(`planScreens.json  "${QUESTION}"  ->  ${label}: ${row.title}${row.line ? " · " + row.line : ""}  |  ${line}`);
