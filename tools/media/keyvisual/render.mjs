#!/usr/bin/env node
// Draws scene.html to PNG.  node render.mjs [outDir]
import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, "../../..");
const require = createRequire(path.join(process.env.PW_ROOT || here, "/"));
const { chromium } = require("playwright");
const out = path.resolve(process.argv[2] || path.join(here, "out")); fs.mkdirSync(out, { recursive: true });
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".png": "image/png", ".ttf": "font/ttf", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  const file = path.join(root, decodeURIComponent(new URL(req.url, "http://x").pathname));
  if (!file.startsWith(root) || !fs.existsSync(file)) { res.writeHead(404).end(); return; }
  res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream" }); fs.createReadStream(file).pipe(res);
}).listen(0);
const port = server.address().port;
const SIZES = [["x0-keyvisual-9x16", 1080, 1920, 1], ["x0-keyvisual-4x5", 1080, 1350, 1], ["x0-keyvisual-1x1", 1080, 1080, 1], ["x0-keyvisual-16x9", 1920, 1080, 1], ["x0-keyvisual-art-9x16", 1080, 1920, 0]];
const only = process.argv[3];
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
for (const [name, w, h, text] of SIZES) {
  if (only && !name.includes(only)) continue;
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  page.on("pageerror", (e) => console.error(String(e))); page.on("console", (m) => m.type() === "error" && console.error(m.text()));
  await page.goto(`http://localhost:${port}/tools/media/keyvisual/scene.html?w=${w}&h=${h}&text=${text}`);
  await page.waitForFunction("window.__ready", null, { timeout: 60000 });
  await page.screenshot({ path: path.join(out, name + ".png"), clip: { x: 0, y: 0, width: w, height: h } });
  console.log(name); await page.close();
}
await browser.close(); server.close();
