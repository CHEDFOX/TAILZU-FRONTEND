#!/usr/bin/env node
// One page to one PNG.  node shot.mjs <page.html> <out.png> [w] [h]
import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url"; import { createRequire } from "node:module";
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, "../../..");
const { chromium } = createRequire(path.join(process.env.PW_ROOT || here, "/"))("playwright");
const [page_, out, w = 1080, h = 1920] = process.argv.slice(2);
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".png": "image/png", ".svg": "image/svg+xml", ".ttf": "font/ttf", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  const file = path.join(root, decodeURIComponent(new URL(req.url, "http://x").pathname));
  if (!file.startsWith(root) || !fs.existsSync(file)) { res.writeHead(404).end(); return; }
  res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream" }); fs.createReadStream(file).pipe(res);
}).listen(0);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1 });
await page.goto(`http://localhost:${server.address().port}/tools/media/keyvisual/${page_}${page_.includes("?") ? "&" : "?"}w=${w}&h=${h}`);
await page.waitForFunction("window.__ready"); fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
await page.screenshot({ path: out, clip: { x: 0, y: 0, width: +w, height: +h } });
await browser.close(); server.close();
