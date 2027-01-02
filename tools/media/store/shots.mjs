/** What each store shot shows. Photo focus (fx, fy) lands at (tx, ty) in the 1320-wide design. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { device, deskWindow, keyboard, screenImg, homeBar } from "./layout.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));

export const TARGETS = {
  "ios-69": { w: 1320, h: 2868, platform: "ios" },
  "ios-65": { w: 1284, h: 2778, platform: "ios" },
  "play-feature": { w: 1024, h: 500, design: 2048, platform: "android" },
  "windows": { w: 3840, h: 2160, design: 1920, platform: "desktop", os: "win", win: { w: 1180, top: 250 }, headline: { top: 56, size: 80, kick: 24, gap: 24 } },
  "mac": { w: 2880, h: 1800, design: 1440, platform: "desktop", os: "mac", win: { w: 1040, top: 184 }, headline: { top: 40, size: 60, kick: 19, gap: 18 } },
  "ms-box": { w: 2160, h: 2160, design: 1080, platform: "art" },
  "ms-poster": { w: 1440, h: 2160, design: 720, platform: "art" },
  "ms-hero": { w: 3840, h: 2160, design: 1920, platform: "art" },
  "play": { w: 1080, h: 1920, platform: "android", phone: { sw: 820, top: 765 }, headline: { top: 118, size: 136 } },
};

const C = { brand: "#FF6B5B", clay: "#FF9466", moss: "#A6DB72", ochre: "#F7C04A", sea: "#69C6F5", sand: "#E9D3A6", peach: "#FFAE8A", violet: "#C3ACFF", rose: "#FF93A8" };
const json = (f) => JSON.parse(fs.readFileSync(path.join(HERE, f), "utf8"));

/** A phone shot of one captured screen. */
const phone = (screen, o = {}) => (T) => {
  const p = { sw: 944, top: 950, ...(T.phone ?? {}), ...(o[T.platform] ?? {}) };
  return device({ platform: T.platform, sw: p.sw, top: p.top, accent: o.accent, dw: T.dw, glow: o.glow ?? 0.42,
    inner: screenImg(`/screens/${T.platform}/${screen}.png`) + homeBar(T.platform) });
};

/** The chat with the app's own keyboard up. */
const typing = (o) => (T) => {
  const p = { sw: 944, top: o.top ?? 950, ...(T.phone ?? {}), ...(o[T.platform] ?? {}) };
  const w = T.platform === "ios" ? 402 : 412;
  return device({ platform: T.platform, sw: p.sw, top: p.top, accent: o.accent, dw: T.dw, glow: 0.42,
    inner: screenImg(`/screens/${T.platform}/chat.png`) + keyboard({ w, bar: homeBar(T.platform) }) });
};

/** A piece of the app lifted off its screen, as a floating card. */
const card = (src, { x, y, w, r, shadow = true }) => `<img src="${src}" style="position:absolute;left:${x}px;top:${y}px;width:${w}px;border-radius:${r}px;${shadow ? "box-shadow:0 60px 130px rgba(0,0,0,.7),0 20px 50px rgba(0,0,0,.5)" : ""}">`;

const BOTS = [["head-code", "Xode"], ["head-keybot", "Keylessbord"], ["head-tailzu", "X0"], ["head-plan", "Nudj"], ["head-travel", "Nomaz"]];
const team = (y) => `<div style="position:absolute;left:70px;right:70px;top:${y}px;display:flex;justify-content:space-between">${BOTS.map(([img, name]) => `
  <div style="width:200px;display:flex;flex-direction:column;align-items:center;gap:26px">
    <div style="width:158px;height:158px;border-radius:50%;background:#F6F5F2;box-shadow:0 30px 70px rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;overflow:hidden"><img src="/assets/${img}.png" style="width:128px;height:128px"></div>
    <div style="font:500 25px/1 GeistMono;letter-spacing:.14em;text-transform:uppercase;color:#FCFBF8;text-shadow:0 0 14px rgba(0,0,0,.95),0 2px 6px rgba(0,0,0,.9)">${name}</div>
  </div>`).join("")}</div>`;

const hero = (T) => {
  const b = (f) => json(`screens/${T.platform}/${f}.json`);
  const needs = b("home.needs"), ask = b("home.ask");
  const w = 1120, kn = w / needs.width;
  const y = T.dh - 1170;
  return team(y) +
    card(`/screens/${T.platform}/home.needs.png`, { x: 100, y: y + 330, w, r: needs.radius * kn }) +
    card(`/screens/${T.platform}/home.ask.png`, { x: 100, y: y + 330 + needs.height * kn + 44, w, r: (ask.height / 2) * (w / ask.width) });
};

export const SHOTS = [
  { key: "01-team", kicker: "X0 Bot", head: "Your team<br>of <em>bots.</em>", accent: C.brand, body: hero, fade: [1750, 2500], floor: 0.9, scrim: 0.8,
    photo: { file: "40492941", w: 4320, h: 2880, s: 0.94, fx: 0.637, fy: 0.365, tx: 690, ty: 1230 } },
  { key: "02-keylessbord", kicker: "Keylessbord", head: "Speak it.<br><em>It’s written.</em>", accent: C.clay, body: typing({ accent: C.clay, top: 848, android: { sw: 752, top: 690 } }), play: { photo: { ty: 590 } },
    photo: { file: "6415573", w: 4320, h: 2880, s: 0.62, fx: 0.585, fy: 0.59, tx: 760, ty: 690 } },
  { key: "03-ask", kicker: "Ask any bot", head: "Ask once.<br><em>The right bot</em> takes it.", accent: C.brand, body: phone("ask", { accent: C.brand }),
    photo: { file: "19807727", w: 4469, h: 2880, s: 0.56, fx: 0.47, fy: 0.42, tx: 700, ty: 690 } },
  { key: "04-xode", kicker: "Xode", head: "Code ships<br><em>when you say yes.</em>", accent: C.moss, body: phone("job", { accent: C.moss }),
    photo: { file: "5496463", w: 1920, h: 2880, s: 0.72, fx: 0.55, fy: 0.5, tx: 700, ty: 790 } },
  { key: "05-nudj", kicker: "Nudj", head: "Your day,<br><em>already in order.</em>", accent: C.ochre, body: phone("plan", { accent: C.ochre }), scrim: 0.9,
    photo: { file: "3217366", w: 4320, h: 2880, s: 0.47, fx: 0.51, fy: 0.75, tx: 520, ty: 850 } },
  { key: "06-nomaz", kicker: "Nomaz", head: "Every trip,<br><em>sorted.</em>", accent: C.sea, body: phone("travel", { accent: C.sea }), scrim: 0.9, play: { photo: { ty: 640 } },
    photo: { file: "6466385", w: 3603, h: 2402, s: 0.65, fx: 0.47, fy: 0.47, tx: 660, ty: 790 } },
  { key: "07-notes", kicker: "Notes", head: "Meetings,<br><em>written up.</em>", accent: C.sand, body: phone("note", { accent: C.sand }),
    photo: { file: "8037008", w: 4320, h: 2880, s: 0.62, fx: 0.57, fy: 0.6, tx: 700, ty: 760 } },
  { key: "08-spaces", kicker: "Spaces", head: "Your people,<br><em>in one place.</em>", accent: C.peach, body: phone("spaces", { accent: C.peach }), scrim: 0.72,
    photo: { file: "40059814", w: 2160, h: 2880, s: 0.64, fx: 0.5, fy: 0.72, tx: 660, ty: 800 } },
  { key: "09-make", kicker: "Make a bot", head: "One sentence.<br><em>A new bot.</em>", accent: C.violet, body: phone("make", { accent: C.violet }), scrim: 0.84,
    photo: { file: "8283485", w: 1920, h: 2880, s: 0.72, fx: 0.52, fy: 0.51, tx: 660, ty: 780 } },
  { key: "10-yes", kicker: "Your call", head: "It asks.<br><em>You decide.</em>", accent: C.brand, body: phone("approve", { accent: C.brand }), scrim: 0.7,
    photo: { file: "35626454", w: 1920, h: 2880, s: 0.8, fx: 0.5, fy: 0.5, tx: 660, ty: 820 } },
];

// Google Play's feature graphic: words left, the night street right.
const banner = () => `<div style="position:absolute;inset:0;background:linear-gradient(90deg,rgba(4,4,6,.94) 0,rgba(4,4,6,.82) 38%,rgba(4,4,6,0) 70%)"></div>
  <div style="position:absolute;left:150px;top:190px">
    <div style="display:flex;align-items:center;gap:18px;font:500 38px/1 GeistMono;letter-spacing:.3em;text-transform:uppercase;color:${C.brand}"><i style="width:17px;height:17px;border-radius:50%;background:${C.brand};box-shadow:0 0 22px ${C.brand}"></i>X0 Bot</div>
    <h1 style="margin:44px 0 0;font:400 196px/.98 Instr;letter-spacing:-.012em;color:#FCFBF8">Your team<br>of <em>bots.</em></h1>
    <div style="display:flex;gap:26px;margin-top:70px">${BOTS.map(([img]) => `<div style="width:112px;height:112px;border-radius:50%;background:#F6F5F2;display:flex;align-items:center;justify-content:center;overflow:hidden"><img src="/assets/${img}.png" style="width:90px;height:90px"></div>`).join("")}</div>
  </div>`;
const FEATURE = { key: "feature-graphic", noHead: true, accent: C.brand, body: banner, fade: [1200, 1300], floor: 0, photo: { file: "40492941", w: 4320, h: 2880, s: 0.56, fx: 0.637, fy: 0.365, tx: 1520, ty: 450 } };

// Windows and Mac: the subject sits in a side strip, beside the window. Photo numbers are for the 1920 design.
const desk = (screen, accent) => (T) => deskWindow({ src: `/screens/desktop/${screen}.png`, w: T.win.w, top: T.win.top, os: T.os, accent, dw: T.dw });
const DESK = [
  { key: "01-home", kicker: "X0 Bot", head: "Your bots, <em>all in one place.</em>", accent: C.brand, screen: "home",
    photo: { file: "40492941", w: 4320, h: 2880, s: 0.66, fx: 0.637, fy: 0.365, tx: 1742, ty: 560 } },
  { key: "02-keylessbord", kicker: "Keylessbord", head: "Speak it. <em>It’s written.</em>", accent: C.clay, screen: "keylessbord",
    photo: { file: "6415573", w: 4320, h: 2880, s: 0.66, fx: 0.585, fy: 0.59, tx: 1742, ty: 760 } },
  { key: "03-ask", kicker: "Ask any bot", head: "Ask once. <em>The right bot takes it.</em>", accent: C.brand, screen: "ask",
    photo: { file: "19807727", w: 4469, h: 2880, s: 0.72, fx: 0.47, fy: 0.42, tx: 196, ty: 560 } },
  { key: "04-xode", kicker: "Xode", head: "Code ships <em>when you say yes.</em>", accent: C.moss, screen: "xode",
    photo: { file: "5496463", w: 1920, h: 2880, s: 1.0, fx: 0.86, fy: 0.42, tx: 1740, ty: 520 } },
  { key: "05-notes", kicker: "Notes", head: "Meetings, <em>written up.</em>", accent: C.sand, screen: "notes",
    photo: { file: "8037008", w: 4320, h: 2880, s: 0.74, fx: 0.575, fy: 0.62, tx: 1736, ty: 640 } },
  { key: "06-activity", kicker: "Activity", head: "Everything they did, <em>on record.</em>", accent: C.ochre, screen: "activity",
    photo: { file: "3217366", w: 4320, h: 2880, s: 0.9, fx: 0.51, fy: 0.72, tx: 196, ty: 700 } },
].map((d) => ({ ...d, body: desk(d.screen, d.accent), scrimH: 420, scrim: 0.82, floor: 0.6, fade: [820, 1080] }));
const deskFor = (target) => (target === "windows" ? DESK : DESK.map((d) => ({ ...d, scrimH: 320, fade: [640, 900], photo: { ...d.photo, s: d.photo.s * 0.75, tx: d.photo.tx * 0.75, ty: d.photo.ty * 0.8 } })));

// Microsoft's art: box and poster carry the name; the 16:9 hero must carry no words.
const faces = (size, gap) => `<div style="display:flex;gap:${gap}px;justify-content:center">${BOTS.map(([img]) => `<div style="width:${size}px;height:${size}px;border-radius:50%;background:#F6F5F2;box-shadow:0 20px 50px rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;overflow:hidden"><img src="/assets/${img}.png" style="width:${size * 0.8}px;height:${size * 0.8}px"></div>`).join("")}</div>`;
const named = (top, big, small, bottom) => (T) => `<div style="position:absolute;left:0;right:0;top:${top}px;text-align:center">
    <h1 style="margin:0;font:400 ${big}px/1 Instr;letter-spacing:-.015em;color:#FCFBF8;text-shadow:0 4px 40px rgba(0,0,0,.6)">X0 <em>Bot</em></h1>
    <div style="margin-top:${small * 0.75}px;font:500 ${small}px/1 GeistMono;letter-spacing:.3em;text-transform:uppercase;color:#FCFBF8;text-shadow:0 2px 16px rgba(0,0,0,.9)">Your team of bots</div>
  </div><div style="position:absolute;left:0;right:0;bottom:${bottom}px">${faces(T.dw * 0.11, T.dw * 0.032)}</div>`;
const ART = {
  "ms-box": { key: "box-art-1x1", body: named(76, 210, 26, 70), scrimH: 520, fade: [780, 1080], floor: 0.85,
    photo: { file: "40492941", w: 4320, h: 2880, s: 0.46, fx: 0.637, fy: 0.365, tx: 590, ty: 640 } },
  "ms-poster": { key: "poster-2x3", body: named(96, 180, 21, 74), scrimH: 460, fade: [800, 1080], floor: 0.88,
    photo: { file: "40492941", w: 4320, h: 2880, s: 0.46, fx: 0.637, fy: 0.365, tx: 420, ty: 610 } },
  "ms-hero": { key: "hero-16x9", body: () => `<div style="position:absolute;left:0;right:0;bottom:84px">${faces(104, 34)}</div>`, scrimH: 0, fade: [780, 1080], floor: 0.75,
    photo: { file: "40492941", w: 4320, h: 2880, s: 0.5, fx: 0.637, fy: 0.365, tx: 1250, ty: 520 } },
};

// Play takes 8; drop the two that say the least there.
export const shotsFor = (target) => (target === "play-feature" ? [FEATURE] : target === "windows" || target === "mac" ? deskFor(target) : ART[target] ? [{ ...ART[target], noHead: true, accent: C.brand }] : target === "play"
  ? SHOTS.filter((s) => !/^(07|09)/.test(s.key)).map((s) => (s.play ? { ...s, ...s.play, photo: { ...s.photo, ...s.play.photo } } : s))
  : SHOTS);
