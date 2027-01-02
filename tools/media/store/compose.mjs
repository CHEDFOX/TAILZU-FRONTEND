/**
 * Builds the store art: graded photo + real app screens in a drawn device + serif headline, at each store's exact size.
 *   node compose.mjs [--target ios-69,play,...] [--only 01,plants]  -> build/<target>/*.png (export.py makes out/)
 * Design space is 1320 wide; other targets scale it and take their own height.
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { TARGETS, shotsFor } from "./shots.mjs";
import { page } from "./layout.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const playwright = () => {
  for (const r of [...(process.env.NODE_PATH ?? "").split(":").filter(Boolean), "/opt/node-tools/node_modules", path.join(process.cwd(), "node_modules")]) {
    try { return createRequire(path.join(r, "x.js"))("playwright"); } catch { /* next */ }
  }
  throw new Error("Playwright not found: set NODE_PATH to a node_modules that has it");
};
const { chromium } = playwright();
const argv = process.argv.slice(2);
const flag = (n) => { const i = argv.indexOf(`--${n}`); return i >= 0 ? argv[i + 1] : undefined; };
const targets = (flag("target") ?? Object.keys(TARGETS).join(",")).split(",");
const only = flag("only")?.split(",");
const OUT = path.resolve(flag("out") ?? path.join(HERE, "build"));
const TYPES = { ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".ttf": "font/ttf", ".woff2": "font/woff2", ".html": "text/html" };

const browser = await chromium.launch();
for (const name of targets) {
  const T = TARGETS[name];
  if (!T) throw new Error(`no target ${name}`);
  const zoom = T.w / (T.design ?? 1320);
  const dir = path.join(OUT, name);
  if (!only) fs.rmSync(dir, { recursive: true, force: true }); // so a renamed shot leaves no old file behind
  const ctx = await browser.newContext({ viewport: { width: T.w, height: T.h }, deviceScaleFactor: 1 });
  for (const shot of shotsFor(name)) {
    if (only && !only.some((o) => shot.key.includes(o))) continue;
    const html = page(shot, { ...T, zoom, dw: T.design ?? 1320, dh: Math.round(T.h / zoom) });
    const p = await ctx.newPage();
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("requestfailed", (r) => errors.push("failed " + r.url()));
    await p.route("https://shots.local/**", (r) => {
      const u = decodeURIComponent(new URL(r.request().url()).pathname);
      if (u === "/page.html") return r.fulfill({ contentType: "text/html", body: html });
      const f = path.join(HERE, u);
      if (!f.startsWith(HERE) || !fs.existsSync(f)) { errors.push("missing " + u); return r.fulfill({ status: 404, body: "" }); }
      return r.fulfill({ body: fs.readFileSync(f), contentType: TYPES[path.extname(f)] ?? "application/octet-stream" });
    });
    await p.goto("https://shots.local/page.html");
    await p.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].map((i) => i.decode().catch(() => {})));
    });
    const file = path.join(dir, `${shot.key}.png`);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    await p.screenshot({ path: file });
    await p.close();
    console.log(errors.length ? `CHECK ${name}/${shot.key}: ${errors.slice(0, 4).join("; ")}` : `ok ${name}/${shot.key}`);
  }
  await ctx.close();
}
await browser.close();
