// node png.mjs in.svg out.png [size=1024|WxH] [mask=0|1]   one icon as a PNG (mask=1 adds the squircle corners); a size of
// WxH draws a W by H picture instead of a square (the svg's viewBox should be that shape)
import { createRequire } from "node:module";
import fs from "node:fs";
const require = createRequire("/opt/node-tools/node_modules/");
const { chromium } = require("playwright");
const [inp, out, size = "1024", mask = "0"] = process.argv.slice(2);
const [w, h] = size.includes("x") ? size.split("x").map(Number) : [+size, +size], svg = fs.readFileSync(inp, "utf8");
const b = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium", args: ["--no-sandbox"] });
const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
await p.setContent(`<!doctype html><body style="margin:0;background:transparent"><div style="width:${w}px;height:${h}px;overflow:hidden;${+mask ? `border-radius:${w * .2237}px` : ""}">${svg.replace("<svg", '<svg width="100%" height="100%"')}</div></body>`);
await p.waitForTimeout(100);
await p.screenshot({ path: out, omitBackground: true, clip: { x: 0, y: 0, width: w, height: h } });
await b.close();
console.log("wrote", out);
