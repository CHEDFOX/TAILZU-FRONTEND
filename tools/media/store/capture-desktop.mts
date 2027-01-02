/**
 * The desktop app's own window (TAILZU-DESKTOP/src/app) with the server's screens, 2560x1600.
 *   cd TAILZU-BACKEND/tulmi && npx tsx <here>/capture-desktop.mts [--only <regex>]
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { DESK_SPECS, SPECS, GLOBAL_SWAP, SCREEN_SWAP, swapDeep, USER } from "./screens.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TULMI = path.resolve(process.env.X0_BACKEND ?? path.join(HERE, "../../../../TAILZU-BACKEND/tulmi"));
const imp = (rel: string) => import(pathToFileURL(path.join(TULMI, rel)).href);
process.env.PUBLIC_ORIGIN = "https://api.local";
process.env.SPACES_ENABLED ??= "true";
process.env.MEDIA_INGEST ??= "true";
// Dummy settings: some screens load the server's config. Every answer here is sample data; nothing is called.
process.env.NODE_ENV ??= "test";
for (const k of ["OPENROUTER_API_KEY", "GROQ_API_KEY", "SUPABASE_ANON_KEY"]) process.env[k] ??= "x";
process.env.SUPABASE_URL ??= "http://localhost:9";

const argv = process.argv.slice(2);
const only = argv.includes("--only") ? new RegExp(argv[argv.indexOf("--only") + 1]!) : undefined;
const OUT = path.join(HERE, "screens/desktop");

const R = await imp("scripts/bots-render/render.ts");
const { sample, apiFor } = await imp("scripts/bots-render/samples/index.ts");
const { buildBotsScreen } = await imp("src/experience/bots/index.ts");
const { fakeDeps, IST } = await imp("src/experience/bots/fixtures.ts");

// `scroll: { to, offset }`: put the row holding `to` that far under the top of its scrolling part, so no line is half hidden.
const SCROLL = `(({ to, offset }) => {
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    if (!n.textContent.includes(to) || !n.parentElement.getClientRects().length) continue;
    for (let box = n.parentElement; box; box = box.parentElement) {
      if (!/auto|scroll/.test(getComputedStyle(box).overflowY) || box.scrollHeight <= box.clientHeight + 4) continue;
      box.scrollTop += n.parentElement.getBoundingClientRect().top - box.getBoundingClientRect().top - offset;
      return "ok";
    }
  }
  return "nothing to scroll to: " + to;
})`;

const browser = await R.launchBrowser();
const report: Record<string, string> = {}; // each window's words, to check against the store rules
fs.mkdirSync(OUT, { recursive: true });
for (const d of DESK_SPECS as any[]) {
  if (only && !only.test(d.key)) continue;
  const spec: any = { ...(SPECS as any[]).find((x) => x.key === d.from), ...d, api: d.api ?? (SPECS as any[]).find((x) => x.key === d.from)?.api };
  let s: any;
  try { s = sample(spec.id, spec.variant); } catch { s = { id: spec.id, area: "shell" }; }
  const api: Record<string, unknown> = { ...(await apiFor(s)) };
  const extra = typeof spec.api === "function" ? spec.api(structuredClone(api)) : spec.api ?? {};
  for (const [k, v] of Object.entries(extra)) { if (v === null) delete api[k]; else api[k] = v; }
  const answers = swapDeep(api, GLOBAL_SWAP) as Record<string, unknown>;
  const fake = swapDeep({ ...(s.fake ?? {}), ...(spec.fake ?? {}) }, GLOBAL_SWAP);
  const params = swapDeep({ ...(s.params ?? {}), ...(spec.params ?? {}) }, GLOBAL_SWAP) as Record<string, string>;
  const screen = swapDeep(await buildBotsScreen({
    screenId: spec.id, client: "desktop", params, tzOffsetMinutes: IST, user: USER,
    can: new Set(["BotsKit", ...R.DESKTOP_COMPONENTS]), desk: { pages: true, notes: true },
  }, fakeDeps({ ...fake, api: answers })), SCREEN_SWAP) as any;
  if (spec.state) screen.state = { ...(screen.state ?? {}), ...spec.state };
  const act = async (page: any) => {
    if (spec.scroll) { const done = await page.evaluate(`${SCROLL}(${JSON.stringify(spec.scroll)})`); if (done !== "ok") console.log(`CHECK ${d.key}  ${done}`); }
    report[d.key] = await page.evaluate("document.body.innerText");
  };
  const r = await R.renderClient(browser, { screenId: spec.id, client: "desktop", params, api: answers, fake, served: screen, out: OUT, base: d.key, compare: false, shot: {
    width: 1440, height: 900, act,
  } });
  console.log(`${r.errors.length || r.misses.length ? "CHECK" : "ok   "} ${d.key}  ${r.errors.join("; ").slice(0, 200)} ${r.misses.join(", ").slice(0, 200)}`);
}
await browser.close();
fs.writeFileSync(path.join(OUT, "report.json"), JSON.stringify(report, null, 1));
