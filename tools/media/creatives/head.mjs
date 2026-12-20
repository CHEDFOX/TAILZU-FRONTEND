#!/usr/bin/env node
/**
 * Blip's head as a rig: the refined icon's dotted head on paper (brand/blip-icon/refined/gen.mjs, the `alt` design:
 * whole dots sized by the light, a die-cut ink sticker with a scalloped edge), handed over in parts instead of as one
 * picture, so a film can move his eye, lid, brow, antennae and mouth. Two faces come out, the smile and the grin, each
 * with its own dots, because the dots keep clear of the mouth; the brow is given more room so it can lift, and the left
 * antenna is longer than the icon's.
 *
 *   node tools/media/creatives/head.mjs        writes blipHead.js (window.BLIP_HEAD), which kit.js draws
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build, variants, base } from "../brand/blip-icon/refined/gen.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const r1 = (v) => Math.round(v * 10) / 10;
const pts = (a) => a.map((p) => p.map(r1));
const dOf = (svg) => { const m = svg.match(/ d="([^"]+)"/); if (!m) throw new Error("head: gen.mjs's output has changed shape"); return m[1]; };
const line = (a) => a.map((p, i) => (i ? "L" : "M") + r1(p[0]) + " " + r1(p[1])).join("");

// The brow is drawn a little lifted, with room round it, so that it can rise and settle without cutting a dot.
// His left antenna is longer here than on the icon (an icon has to fit its square; a film has the room), and bows more.
const common = {
  ...variants.alt, pre: "cr-", eyeDraw: () => "", browClear: 15, brow: { ...base.brow, lift: 4 },
  ball: { ...base.ball, dx: base.ball.dx - 14, dy: base.ball.dy - 96 }, stalk: { ...base.stalk, bow: 58 },
};
const smile = build(common).parts;
const grin = build({ ...common, mouth: variants.done.mouth, tooth: null }).parts;

const face = (p, tooth) => ({
  dots: pts(p.dots), freckles: pts(p.freckles),
  mouth: { d: dOf(p.mouth.ink), stroke: p.mouth.kind === "grin" ? 8 : 0, key: (p.mouth.kind === "grin" ? 8 : 0) + 2 * p.KM },
  tooth,
});
const p = smile, stick = [...p.sticker.matchAll(/ d="([^"]+)"/g)].map((m) => m[1]);
if (stick.length !== 2) throw new Error("head: the sticker has changed shape");
const rig = {
  HX: p.G.HX, HY: p.G.HY, RX: p.G.RX, RY: p.G.RY,
  eye: { c: pts([p.E])[0], r: p.Ri, ring: p.Ro, key: p.KE },
  ball: { c: pts([p.ball])[0], r: p.br, casing: p.ballCase },
  stalkL: { d: line(p.stalkL), root: pts([p.stalkL[0]])[0], beads: pts(p.beadsL) },
  stalkR: { d: line(p.stalkR), root: pts([p.stalkR[0]])[0], beads: pts(p.beadsR) },
  casing: p.casing, beadR: p.beadR, ink: p.deep,
  sticker: stick, base: p.headBase, ears: pts(p.earDots),
  brow: { d: p.brow.d, pivot: pts([p.brow.pivot])[0], lift: 4 },
  light: { c: pts([p.dtC])[0], r: r1(p.dtR), dots: p.PAL.dt, key: p.PAL.kl },
  KM: p.KM, TO: p.TO,
  faces: {
    smile: face(smile, { ...Object.fromEntries(Object.entries(smile.tooth).filter(([, v]) => typeof v === "number").map(([k, v]) => [k, r1(v)])), edge: true }),
    grin: face(grin, { x: p.G.HX + 44, y: p.G.HY + 145, w: 24, h: 20, rx: 4, edge: false }),
  },
};
const out = path.join(here, "blipHead.js");
fs.writeFileSync(out, `// Written by head.mjs from brand/blip-icon/refined/gen.mjs. Do not edit by hand.\nwindow.BLIP_HEAD = ${JSON.stringify(rig)};\n`);
console.log(`blipHead.js  ${(fs.statSync(out).size / 1024).toFixed(1)} KB  smile ${rig.faces.smile.dots.length} dots, grin ${rig.faces.grin.dots.length} dots`);
