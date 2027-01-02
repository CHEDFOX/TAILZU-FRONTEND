/** What each store shot shows and says. A photograph is `width` wide; its point (fx, fy) lands at (tx, ty) in the design. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { device, deskWindow, keyboard, screenImg, homeBar } from "./layout.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));

export const TARGETS = {
  "ios-69": { w: 1320, h: 2868, platform: "ios" },
  "ios-65": { w: 1284, h: 2778, platform: "ios" },
  "play": { w: 1080, h: 1920, platform: "android", phone: { sw: 660, top: 740 }, headline: { top: 226, size: 116 }, dark: [450, 800] },
  "play-feature": { w: 1024, h: 500, design: 2048, platform: "android", dark: [0, 0] },
  "windows": { w: 3840, h: 2160, design: 1920, platform: "desktop", os: "win", win: { w: 1180, top: 268 }, headline: { top: 96, size: 88 }, dark: [180, 420] },
  "mac": { w: 2880, h: 1800, design: 1440, platform: "desktop", os: "mac", win: { w: 930, top: 228 }, headline: { top: 78, size: 72 }, dark: [150, 360] },
  "ms-box": { w: 2160, h: 2160, design: 1080, platform: "art", dark: [260, 640] },
  "ms-poster": { w: 1440, h: 2160, design: 720, platform: "art", dark: [230, 640] },
  "ms-hero": { w: 3840, h: 2160, design: 1920, platform: "art", dark: [0, 360] },
};

const PHONE = { sw: 752, top: 900 };

/** One captured screen on a phone, whole, with air around it. */
const phone = (screen, extra) => (T) => {
  const p = T.phone ?? PHONE, w = T.platform === "ios" ? 402 : 412;
  return device({ platform: T.platform, sw: p.sw, top: p.top, dw: T.dw, inner: screenImg(`/screens/${T.platform}/${screen}.png`) + (extra ? extra(w, T.platform) : homeBar(T.platform)) });
};

// The chat with the app's own keyboard up: it is listening.
const typing = phone("chat", (w, platform) => keyboard({ w, bar: homeBar(platform) }));

// `playAlt`: a spare on Google Play, which takes 8.
export const SHOTS = [
  { key: "all", head: "Everything,<br>Handled.", body: phone("activity"),
    photo: { file: "40492941", width: 2900, fx: 0.637, fy: 0.365, tx: 1127, ty: 1346, b: 0.82 } },
  { key: "ask", head: "Just Say<br>The Word.", body: phone("ask"),
    photo: { file: "19807727", width: 2100, fx: 0.47, fy: 0.32, tx: 660, ty: 760, b: 0.78 } },
  { key: "voice", head: "Your Voice,<br>Typed.", body: typing,
    photo: { file: "6415573", width: 2500, fx: 0.58, fy: 0.58, tx: 1180, ty: 1300, b: 0.8 } },
  { key: "code", head: "Code,<br>Shipped.", body: phone("job"),
    photo: { file: "5496463", width: 2000, fx: 0.7, fy: 0.4, tx: 1070, ty: 1760, b: 0.98 } },
  { key: "day", head: "Your Day,<br>Arranged.", body: phone("plan"),
    photo: { file: "3217366", width: 2500, fx: 0.49, fy: 0.75, tx: 140, ty: 1600, b: 0.86 } },
  { key: "trips", head: "Your Trips,<br>Planned.", body: phone("travel"), playAlt: true,
    photo: { file: "6466385", width: 2300, fx: 0.47, fy: 0.25, tx: 150, ty: 800, b: 0.84 } },
  { key: "anything", head: "A Bot For<br>Anything.", body: phone("make"), dark: [430, 760],
    photo: { file: "8283485", width: 1600, fx: 0.57, fy: 0.48, tx: 660, ty: 770, b: 0.95 } },
  { key: "sourdough", head: "Your Sourdough,<br>Babysat.", body: phone("sourdough"), dark: [470, 800],
    photo: { file: "30862315", width: 1400, fx: 0.5, fy: 0.19, tx: 660, ty: 640, b: 0.92 } },
  { key: "rehearsed", head: "Awkward Talks,<br>Rehearsed.", body: phone("rehearsal"), dark: [470, 820],
    photo: { file: "11783256", width: 1700, fx: 0.6, fy: 0.45, tx: 660, ty: 1000, b: 0.92 } },
  { key: "dreams", head: "Your Dreams,<br>Filed.", body: phone("dreams"), playAlt: true, dark: [400, 700],
    photo: { file: "6071653", width: 2400, fx: 0.62, fy: 0.36, tx: 660, ty: 800, b: 1.15 } },
  // Alternates: swap any of these in.
  { key: "plants", head: "Your Plants,<br>Policed.", body: phone("plants"), alt: true, dark: [470, 820],
    photo: { file: "4894418", width: 1900, fx: 0.53, fy: 0.4, tx: 660, ty: 800, b: 1.35 } },
  { key: "meetings", head: "Your Meetings,<br>Noted.", body: phone("note"), alt: true,
    photo: { file: "8037008", width: 3000, fx: 0.57, fy: 0.6, tx: 1190, ty: 1300, b: 1 } },
  { key: "family", head: "Your Family,<br>In Sync.", body: phone("spaces"), alt: true,
    photo: { file: "40059814", width: 1900, fx: 0.515, fy: 0.56, tx: 660, ty: 1000, b: 0.82 } },
  { key: "your-call", head: "Always<br>Your Call.", body: phone("approve"), alt: true, dark: [470, 820],
    photo: { file: "35626454", width: 1700, fx: 0.56, fy: 0.5, tx: 660, ty: 850, b: 0.95 } },
];

// Google Play's feature graphic: words left, the night street right.
const banner = () => `<div style="position:absolute;inset:0;background:linear-gradient(90deg,rgb(6,6,7) 0,rgba(6,6,7,.93) 40%,rgba(6,6,7,0) 74%)"></div>
  <div style="position:absolute;left:160px;top:196px;color:#F3F1EC">
    <div style="display:flex;align-items:center;gap:26px;font:500 54px/1 Headline"><img src="/assets/app-icon.png" style="width:84px;height:84px;border-radius:21px;box-shadow:0 0 0 2px rgba(255,255,255,.16)">X0 Bot</div>
    <h1 style="margin:84px 0 0;font:500 172px/1.04 Headline;font-variation-settings:'opsz' 72;letter-spacing:-.018em">Everything,<br>Handled.</h1>
  </div>`;
const FEATURE = { key: "feature-graphic", body: banner, floor: 0.4, photo: { file: "40492941", width: 2300, fx: 0.637, fy: 0.365, tx: 1500, ty: 450, b: 0.95 } };

// Windows and Mac: one line of serif over the app's window. Photo numbers are for the 1920 design.
const desk = (screen) => (T) => deskWindow({ src: `/screens/desktop/${screen}.png`, w: T.win.w, top: T.win.top, os: T.os, dw: T.dw });
const DESK = [
  { key: "all", head: "Everything, Handled.", body: desk("activity"),
    photo: { file: "40492941", width: 2900, fx: 0.637, fy: 0.365, tx: 1742, ty: 560, b: 0.8 } },
  { key: "ask", head: "Just Say The Word.", body: desk("ask"),
    photo: { file: "19807727", width: 3000, fx: 0.47, fy: 0.42, tx: 200, ty: 600, b: 0.75 } },
  { key: "voice", head: "Your Voice, Typed.", body: desk("keylessbord"),
    photo: { file: "6415573", width: 2800, fx: 0.585, fy: 0.59, tx: 1742, ty: 760, b: 0.8 } },
  { key: "code", head: "Code, Shipped.", body: desk("xode"),
    photo: { file: "5496463", width: 1920, fx: 0.86, fy: 0.42, tx: 1740, ty: 560, b: 0.78 } },
  { key: "meetings", head: "Your Meetings, Noted.", body: desk("notes"),
    photo: { file: "8037008", width: 3200, fx: 0.575, fy: 0.62, tx: 1736, ty: 660, b: 1 } },
  { key: "anything", head: "A Bot For Anything.", body: desk("make"),
    photo: { file: "8283485", width: 1920, fx: 0.57, fy: 0.48, tx: 200, ty: 560, b: 0.9 } },
  { key: "sourdough", head: "Your Sourdough, Babysat.", body: desk("sourdough"),
    photo: { file: "30862315", width: 1500, fx: 0.5, fy: 0.42, tx: 1700, ty: 640, b: 0.95, free: true } },
  { key: "rehearsed", head: "Awkward Talks, Rehearsed.", body: desk("rehearsal"),
    photo: { file: "11783256", width: 1500, fx: 0.6, fy: 0.4, tx: 1660, ty: 560, b: 0.9, free: true } },
  { key: "dreams", head: "Your Dreams, Filed.", body: desk("dreams"),
    photo: { file: "6071653", width: 2300, fx: 0.62, fy: 0.36, tx: 1710, ty: 520, b: 1.05, free: true } },
  { key: "plants", head: "Your Plants, Policed.", body: desk("plants"),
    photo: { file: "4894418", width: 1920, fx: 0.5, fy: 0.5, tx: 960, ty: 620, b: 1.1 } },
];

// Microsoft's art: box and poster carry the name; the 16:9 hero must carry no words.
const named = (top, big, small) => () => `<div style="position:absolute;left:0;right:0;top:${top}px;text-align:center;color:#F3F1EC;font-variation-settings:'opsz' 72">
    <h1 style="margin:0;font:500 ${big}px/1 Headline;letter-spacing:-.02em">X0 Bot</h1>
    <p style="margin:${Math.round(small * 0.6)}px 0 0;font:500 ${small}px/1.2 Headline;color:rgba(243,241,236,.86)">Everything, Handled.</p>
  </div>`;
const ART = {
  "ms-box": { key: "box-art-1x1", body: named(96, 188, 66), floor: 0.8, photo: { file: "40492941", width: 1990, fx: 0.637, fy: 0.365, tx: 590, ty: 660, b: 0.95 } },
  "ms-poster": { key: "poster-2x3", body: named(116, 162, 58), floor: 0.85, photo: { file: "40492941", width: 1990, fx: 0.637, fy: 0.365, tx: 420, ty: 620, b: 0.95 } },
  "ms-hero": { key: "hero-16x9", body: () => "", floor: 0.6, photo: { file: "40492941", width: 2160, fx: 0.637, fy: 0.365, tx: 1250, ty: 520, b: 0.95 } },
};

// grade.py writes the graded pictures' own sizes.
const sized = (shot) => {
  const size = JSON.parse(fs.readFileSync(path.join(HERE, "graded/sizes.json"), "utf8"))[shot.photo.file];
  return { ...shot, photo: { ...shot.photo, ...size, s: shot.photo.width / size.w } };
};
// Numbered in the order a store shows them; the spares go to alternates/.
const numbered = (list) => { let n = 0; return list.map((s) => ({ ...s, key: s.alt ? `alternates/${s.key}` : `${String(++n).padStart(2, "0")}-${s.key}` })); };

// Google Play's canvas is shorter and its phone sits higher, so the pictures move up with it.
const onPlay = (s) => ({ ...s, alt: s.alt || s.playAlt, dark: s.dark && [s.dark[0] - 20, s.dark[1] - 20], photo: { ...s.photo, ty: s.photo.ty - 170 } });
const phoneShots = (target) => numbered(target === "play" ? SHOTS.map(onPlay) : SHOTS);
// The Mac canvas is three quarters of the Windows one.
const onMac = (d) => ({ ...d, photo: { ...d.photo, width: d.photo.width * 0.78, tx: d.photo.tx * 0.75, ty: d.photo.ty * 0.82 } });
const deskShots = (target) => numbered(target === "mac" ? DESK.map(onMac) : DESK);

export const shotsFor = (target) => (target === "play-feature" ? [FEATURE] : ART[target] ? [ART[target]]
  : target === "windows" || target === "mac" ? deskShots(target) : phoneShots(target)).map(sized);
