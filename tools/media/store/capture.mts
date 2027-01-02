/**
 * Draws real app screens for the store shots: the server's own screen builders + the phone app's own renderer.
 *   cd TAILZU-BACKEND/tulmi && npx tsx <here>/capture.mts [--only <regex>] [--platform ios|android] [--out <dir>]
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { SPECS, GLOBAL_SWAP, SCREEN_SWAP, FIT, swapDeep, USER } from "./screens.mjs";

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
const flag = (n: string) => { const i = argv.indexOf(`--${n}`); return i >= 0 ? argv[i + 1] : undefined; };
const OUT = path.resolve(flag("out") ?? path.join(HERE, "screens"));
const only = flag("only") ? new RegExp(flag("only")!) : undefined;
const platforms = (flag("platform") ? [flag("platform")!] : ["ios"]) as Array<"ios" | "android">;

const R = await imp("scripts/bots-render/render.ts");
const { sample, apiFor } = await imp("scripts/bots-render/samples/index.ts");
const { buildBotsScreen } = await imp("src/experience/bots/index.ts");
const { fakeDeps, IST } = await imp("src/experience/bots/fixtures.ts");
const { FACE, botsFonts } = await imp("src/experience/bots/kit.ts");

// Logical points; drawn at 3x. The status bar / island area is drawn later by the store composer.
const DEVICE = {
  ios: { w: 402, h: 874, top: 54, bottom: 26, scale: 3 },
  android: { w: 412, h: 892, top: 40, bottom: 18, scale: 3 },
};

async function build(spec: any, platform: "ios" | "android", misses: string[]) {
  let s: any;
  try { s = sample(spec.id, spec.variant); } catch { s = { id: spec.id, area: "shell" }; }
  const api: Record<string, unknown> = { ...(await apiFor(s)) };
  const extra = typeof spec.api === "function" ? spec.api(structuredClone(api)) : spec.api ?? {};
  for (const [k, v] of Object.entries(extra)) { if (v === null) delete api[k]; else api[k] = v; }
  const swap = spec.noSwap ? [] : GLOBAL_SWAP;
  const answers = swapDeep(api, swap) as Record<string, unknown>;
  const fake = swapDeep({ ...(s.fake ?? {}), ...(spec.fake ?? {}) }, swap);
  const deps = fakeDeps({ ...fake, api: answers });
  const inner = deps.api;
  deps.api = (async (m: string, route: string, body?: unknown) => {
    try { return await inner(m as "GET", route, body); } catch (e) { misses.push(`${m} ${route}`); throw e; }
  }) as typeof deps.api;
  const screen = swapDeep(await buildBotsScreen({
    screenId: spec.id, client: "phone", platform,
    params: swapDeep({ ...(s.params ?? {}), ...(spec.params ?? {}) }, swap) as Record<string, string>,
    tzOffsetMinutes: IST, user: spec.noSwap ? { ...USER, name: "Aanya Sharma" } : USER,
    can: new Set(["BotsKit", ...R.PHONE_COMPONENTS]), desk: { pages: false, notes: false },
  }, deps), SCREEN_SWAP) as any;
  // `drop`: rows (a node holding only a label or two) to leave out, by a text they carry.
  if (spec.drop) {
    const texts = (n: any): string[] => [...(typeof n?.props?.content === "string" ? [n.props.content] : []), ...(n?.children ?? []).flatMap(texts)];
    const prune = (n: any) => { if (!n?.children) return; n.children = n.children.filter((ch: any) => { const t = texts(ch); return !(t.length <= 3 && t.some((x) => spec.drop.some((d: string) => x.includes(d)))); }); n.children.forEach(prune); };
    prune(screen.root);
  }
  if (spec.state) screen.state = { ...(screen.state ?? {}), ...spec.state };
  return screen;
}

function serveAssets(route: any) {
  const u = new URL(route.request().url());
  const file = path.join(TULMI, u.pathname);
  if (/^\/(fonts|blip|icons|faces|photos)\//.test(u.pathname) && !u.pathname.includes("..") && fs.existsSync(file)) {
    return route.fulfill({ body: fs.readFileSync(file), contentType: file.endsWith(".png") ? "image/png" : file.endsWith(".webp") ? "image/webp" : file.endsWith(".jpg") ? "image/jpeg" : "font/ttf" });
  }
  return route.fulfill({ status: 404, body: "" });
}

async function open(browser: any, bundle: string, screen: unknown, V: any, errors: string[]) {
  const page = await browser.newPage({ viewport: { width: V.w, height: V.h }, deviceScaleFactor: V.scale, reducedMotion: "reduce" });
  page.on("pageerror", (e: Error) => errors.push(e.message));
  const fonts = botsFonts();
  const faces = Object.values(FACE as Record<string, string>).map((f) => `@font-face{font-family:"${f}";src:url(${fonts[f]})}`).join("");
  const insets = { top: V.top, bottom: V.bottom, left: 0, right: 0 };
  await page.route("https://phone.local/**", (r: any) => new URL(r.request().url()).pathname === "/bundle.js"
    ? r.fulfill({ body: bundle, contentType: "text/javascript" })
    : r.fulfill({ contentType: "text/html", body: `<!doctype html><html><head><meta charset="utf-8"><style>html,body,#root{margin:0;height:100%;overflow:hidden}*{caret-color:transparent;-webkit-font-smoothing:antialiased}${faces}</style></head><body><div id="root"></div><script>window.__SCREEN__=${JSON.stringify(screen).replace(/</g, "\\u003c")};window.__INSETS__=${JSON.stringify(insets)};</script><script src="/bundle.js"></script></body></html>` }));
  await page.route("https://api.local/**", serveAssets);
  await page.goto("https://phone.local/index.html");
  await page.waitForFunction("window.__RENDERED__ === true", null, { timeout: 20_000 });
  await page.evaluate(`(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map((i) => (i.complete ? null : new Promise((r) => { i.onload = r; i.onerror = r; }))));
  })()`);
  await page.waitForTimeout(900);
  return page;
}

const SCROLL = `((to) => {
  const scrollers = [...document.querySelectorAll("#root *")].filter((e) => { const o = getComputedStyle(e).overflowY; return (o === "auto" || o === "scroll") && e.scrollHeight > e.clientHeight + 4; });
  if (!scrollers.length) return "no scrolling part";
  const box = scrollers.sort((a, b) => b.clientHeight - a.clientHeight)[0];
  if (to.px !== undefined) { box.scrollTop = to.px; return "ok"; }
  const w = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) if (n.textContent.includes(to.text)) {
    const r = n.parentElement.getBoundingClientRect(), b = box.getBoundingClientRect();
    box.scrollTop += r.top - b.top - (to.offset ?? 12); return "ok";
  }
  return "text not found: " + to.text;
})`;

const browser = await R.launchBrowser();
const bundle = await R.buildPhoneBundle();
const report: Record<string, unknown> = {};
for (const platform of platforms) {
  const dir = path.join(OUT, platform);
  fs.mkdirSync(dir, { recursive: true });
  for (const spec of SPECS as any[]) {
    if (only && !only.test(spec.key)) continue;
    const misses: string[] = [], errors: string[] = [];
    try {
      const screen = await build(spec, platform, misses);
      fs.writeFileSync(path.join(dir, `${spec.key}.json`), JSON.stringify(screen, null, 1));
      const V = { ...DEVICE[platform], ...(spec.fit ? { h: FIT[platform] } : {}), ...(spec.viewport?.[platform] ?? spec.viewport ?? {}) };
      const page = await open(browser, bundle, screen, V, errors);
      if (spec.scroll !== undefined) {
        const to = typeof spec.scroll === "number" ? { px: spec.scroll } : { text: spec.scroll.to, offset: spec.scroll.offset };
        const done = await page.evaluate(`${SCROLL}(${JSON.stringify(to)})`);
        if (done !== "ok") errors.push(String(done));
        await page.waitForTimeout(300);
      }
      const text = await page.evaluate(`document.getElementById("root").innerText`);
      await page.screenshot({ path: path.join(dir, `${spec.key}.png`) });
      // Lifted parts: the card (or block) on the screen that holds every text in `has`, shot on its own.
      for (const L of spec.lifts ?? []) {
        const box = await page.evaluate(`((has) => {
          const root = document.getElementById("root");
          const holders = has.map((t) => { const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); for (let n = w.nextNode(); n; n = w.nextNode()) if (n.textContent.includes(t)) return n.parentElement; const i = [...root.querySelectorAll("input,textarea")].find((e) => (e.placeholder || e.value || "").includes(t)); return i || null; });
          if (holders.some((h) => !h)) return null;
          let el = holders[0]; while (el && !holders.every((h) => el.contains(h))) el = el.parentElement;
          const card = (e) => { const s = getComputedStyle(e); return parseFloat(s.borderTopLeftRadius) >= 12 && (parseFloat(s.borderTopWidth) >= 0.5 || (s.backgroundColor !== "rgba(0, 0, 0, 0)" && s.backgroundColor !== "rgb(255, 255, 255)")); };
          let c = el; while (c && c !== root && !card(c)) c = c.parentElement;
          if (c && c !== root) el = c;
          el.setAttribute("data-lift", "1");
          return { radius: parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0 };
        })(${JSON.stringify(L.has)})`) as { radius: number } | null;
        if (!box) { errors.push(`lift ${L.name}: not found`); continue; }
        const el = page.locator("[data-lift]");
        const bb = await el.boundingBox();
        await el.screenshot({ path: path.join(dir, `${spec.key}.${L.name}.png`) });
        await el.evaluate((e: any) => e.removeAttribute("data-lift"));
        fs.writeFileSync(path.join(dir, `${spec.key}.${L.name}.json`), JSON.stringify({ ...bb, radius: box.radius }));
      }
      await page.close();
      report[`${platform}/${spec.key}`] = { errors, misses: [...new Set(misses)], text };
      console.log(`${errors.length || misses.length ? "CHECK" : "ok   "} ${platform} ${spec.key}${errors.length ? "  errors: " + errors.join("; ").slice(0, 200) : ""}${misses.length ? "  misses: " + [...new Set(misses)].join(", ").slice(0, 300) : ""}`);
    } catch (e) {
      console.log(`FAIL ${platform} ${spec.key}: ${(e as Error).message.slice(0, 300)}`);
    }
  }
}
await browser.close();
fs.writeFileSync(path.join(OUT, "report.json"), JSON.stringify(report, null, 1));
