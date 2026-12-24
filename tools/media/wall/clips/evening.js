/* EVERY EVENING. The Wall as a place with a sun in it: a post stands there in letters as tall as houses, and it throws a shadow.
 * honk has put up a giant ME. flint: "You again." honk: STILL (ME). A whole day goes by and nobody comes. When the sun gets low the shadow
 * of the word lies down towards the one who has been sitting there all day: "You cannot see it from here. Come." honk leaves his word and runs,
 * and from there, for as long as the sun is low, he can read what it says on the ground: WE. It is geometry and not a trick: an M turned over
 * is a W, an E stays an E, and stage.js traces the light. The sun goes, WE grows until it is the night. "Every evening." "Again tomorrow?"
 * Morning, ME, and the film begins again where flint sits: frame 0 is what he sees.
 * Only the word, the bots and the floor have a shadow; what they say is written in the air. 24 frames a second, the shutter open for half of each. */
window.FILMS.evening = (S) => {
  const K = WK, { E, pr, lerp, clamp } = K, PI = Math.PI, INK = "#0A0A0A", META = "#8C8C88", duration = 22, FPS = 24;
  const st = K.stage({ size: [Math.round(1080 * S.u), Math.round(1920 * S.u)], layers: 9, res: 1024 });
  // ---------------------------------------------------------------- when
  const YOU = 1.35, STILL = 3.0, BLOW = 4.35, DAY = 4.25, EVE = 7.2, HERE = 7.5, SEE = 8.9, RUN = 10.75, THERE = 12.75, TURN = 12.95, WE = 13.25, OH = 14.5, SINK = 15.8, NIGHT = 17, COME = 6.6, EVERY = 17.2, AGAIN = 18.4, DAWN = 20.75;
  // ---------------------------------------------------------------- the word: legs a little apart, so that it is an M standing and a W lying
  const HC = 5.2, MW = 6.8, GAP = 0.5, EW = 3.75, WW = MW + GAP + EW, B = 1.85, LEN = HC / Math.tan(0.225), FZ = LEN + 1.75;
  const word = st.sheet(WW + 0.2, HC, (c) => {
    const poly = (p, dx) => { c.beginPath(); p.forEach(([x, y], i) => c[i ? "lineTo" : "moveTo"](0.1 + dx + x, HC - y)); c.closePath(); c.fill(); };
    const d = 0.5, s = 1.04, t = 1.14, m = MW / 2, v = 0.47, k = 0.5, yi = (m - v - s) / (k + d / HC), hn = HC - (m - d - t) / k; c.fillStyle = "#000";
    poly([[0, 0], [d, HC], [d + t, HC], [m, hn], [MW - d - t, HC], [MW - d, HC], [MW, 0], [MW - s, 0], [MW - s - d / HC * yi, yi], [m + v, 0], [m - v, 0], [s + d / HC * yi, yi], [s, 0]], 0);
    const b = 1.02, h = (HC - b) / 2; poly([[0, 0], [0, HC], [EW, HC], [EW, HC - b], [1.24, HC - b], [1.24, h + b - 0.03], [EW - 0.3, h + b - 0.03], [EW - 0.3, h + 0.03], [1.24, h + 0.03], [1.24, b], [EW, b], [EW, 0]], MW + GAP);
  });
  // ---------------------------------------------------------------- the two of them
  const bot = (a) => { const s = st.sheet(1.4, 1.4); return (t, back) => { a.to(t); st.redraw(s, (c) => { c.scale(1 / 200, 1 / 200); a[back ? "back" : "draw"](c, 40 - (a.b.x[2] - 96) * 200 / 128, 80, 200); }); return s; }; };
  const HS = 3, honk = bot(new K.Actor("honk", [[0, "you"], [HS + YOU + 0.1, "low"], [HS + STILL, "react.cheer"], [HS + DAY + 0.5, "you"], [HS + 5.4, "side"], [HS + 6.0, "read"], [HS + 6.7, "low"], [HS + 7.6, "you"], [HS + 9.2, "wide"],
    [HS + RUN, (b) => b.walkTo(-1e5, { speed: 2.4, free: true })], [HS + THERE, (b) => b.stopWalk()], [HS + THERE + 0.02, "read"], [HS + TURN + 0.1, "up"], [HS + OH + 0.1, "low"]], 3, 0.24));
  const flint = bot(new K.Actor("flint", [[0, (b) => b.walkTo(1e5, { speed: 1.7, free: true })], [COME - 5, (b) => b.stopWalk()], [COME - 5 + 0.05, "idle"], [HERE - 5, "type"], [SEE - 5 + 1.1, "up"], [THERE - 5 - 0.3, "side"], [TURN - 5 + 0.2, "up"], [OH - 5 + 0.7, "away"]], 4, 0.24));
  const FX = -1.55, fxAt = (t) => FX - 5.4 * (1 - E.o2(pr(t, 5, COME - 5))) * (t < COME ? 1 : 0), HX = [3.5, 0.75], HZ = [1.5, FZ + 0.1];
  // ---------------------------------------------------------------- what is said: written in the air, in front of the lens
  const say = (text, o) => { const L = K.layout(text, { size: o.size, weight: 600, maxW: 9999, lh: 1.08 }), ty = K.typed(text, { t0: o.t0, cps: o.cps ?? 14, stop: 0.5, pause: o.pause }), w = Math.max(L.w, 420) + 90, h = L.h + 130 + 40; return { ...o, L, ty, w, h, col: K.CAST[o.who].color, P: null }; };
  const lines = [
    say("You again.", { who: "flint", x: 96, y: 1200, size: 130, t0: YOU, out: 2.95, d: 5 }),
    say("You cannot see \nit from here. \nCome.", { who: "flint", x: 96, y: 200, size: 118, cps: 19, t0: HERE, out: RUN + 0.2, d: 12, pause: { 29: 0.35 } }),
    say("Oh.", { who: "honk", x: 96, y: 1340, size: 118, t0: OH, out: SINK + 0.1, d: 20 }),
    say("Every evening.", { who: "flint", x: 96, y: 690, size: 118, t0: EVERY, out: DAWN - 0.5, d: 10, dark: true }),
    say("Again tomorrow?", { who: "honk", x: 96, y: 960, size: 118, t0: AGAIN, out: DAWN - 0.5, d: 10, dark: true }),
  ];
  const air = [st.sheet(1100, 560), st.sheet(1100, 520)], drawn = ["", ""], OUT = 0.75;
  function line(t, l, slot) {
    if (t < l.t0 - 0.3 || t >= l.out + OUT) return null; const n = K.typedCount(l.ty.at, t), gone = pr(t, l.out, OUT), key = `${l.L.text}|${t.toFixed(4)}`;
    if (drawn[slot] !== key) { drawn[slot] = key; st.redraw(air[slot], (c) => {
      const ink = l.dark ? "#FAFAF7" : INK, k = E.smooth(pr(t, l.t0 - 0.28, 0.25)), y = 92; c.translate(20, 0);
      K.label(c, l.who, 0, 50, 46, 600, ink, "left", k * (1 - E.smooth(gone * 2))); K.label(c, "now", K.measureLabel(l.who, 46, 600) + 18, 50, 40, 400, META, "left", k * (1 - E.smooth(gone * 2)));
      if (gone > 0) { l.P ??= K.dots(l.L, { sp: 6 }); K.scatter(c, l.P, 0, y, gone, { color: ink, dir: [170, -46] }); }
      else { K.drawText(c, l.L, 0, y, { at: l.ty.at, t, color: ink, fresh: l.dark ? "#5A5A5E" : "#A5A5A5" }); K.caret(c, l.L, 0, y, n, { since: t - (l.ty.at[Math.max(0, n - 1)] ?? 0), color: l.col, alpha: k }); }
    }); }
    return { sheet: air[slot], l };
  }
  // STILL, as wide as his word and right above it; and the small grey time beside his name
  const SM = 100, sw = K.measure("STILL", SM, 800), SS = WW / sw * 1.035, still = st.sheet(WW + 5, 5.2), SA = [0, 1, 2, 3, 4].map((i) => STILL + 0.12 + i * 0.105), SL = K.layout("STILL", { size: SM, weight: 800, maxW: 9999, lh: 1 }); let sKey = "", sDots = null;
  const drawStill = (t) => { const n = K.typedCount(SA, t), gone = pr(t, BLOW, 0.95), key = `${n}|${gone.toFixed(4)}|${t < SA[4] + 0.4 ? t.toFixed(3) : ""}`; if (key === sKey) return; sKey = key; st.redraw(still, (c) => { c.translate(0.1, 0.9 + 0); c.scale(SS, SS); if (gone > 0) { sDots ??= K.dots(SL, { sp: 4 }); K.scatter(c, sDots, 0, 0, gone, { color: INK, dir: [55, -9] }); } else { K.drawText(c, SL, 0, 0, { at: SA, t, color: INK }); K.caret(c, SL, 0, 0, n, { since: 0, solid: true, color: K.CAST.honk.color }); } }); };
  const whens = [[DAY + 0.35, "2h"], [DAY + 1.4, "5h"], [DAY + 2.45, "9h"]], tag = st.sheet(5, 1), tagAt = (t) => (t >= DAWN ? "now" : whens.reduce((a, [at, s]) => (t >= at ? s : a), "now")); let tKey = "";
  const drawTag = (s) => { if (s === tKey) return; tKey = s; st.redraw(tag, (c) => { c.scale(0.01, 0.01); K.label(c, "honk", 4, 70, 66, 600, INK); K.label(c, s, 4 + K.measureLabel("honk", 66, 600) + 24, 70, 57, s === "now" ? 400 : 600, s === "now" ? META : "#5A5A56"); }); };
  // ---------------------------------------------------------------- the sun, and the lens
  const dawn = (t) => t >= DAWN - 0.01, day = (t) => (dawn(t) ? t - duration : t), AZ = -2.52, EL = 0.33;
  function sun(t) {
    const u = day(t), k = E.smooth(pr(u, DAY - 0.2, EVE + 0.45 - DAY)), kk = pr(u, DAY - 0.2, EVE + 0.45 - DAY), az = lerp(AZ + 0.012 * Math.min(u, DAY), 0, k);
    let el = lerp(EL, 0.225, k) + 0.72 * Math.sin(PI * E.smooth(kk)); if (u < 0) el = lerp(-0.035, EL, E.smooth(pr(t, DAWN, duration - DAWN - 0.05)));
    const s = pr(t, SINK, NIGHT - SINK); if (!dawn(t) && s > 0) el = lerp(0.225, 0.004, E.o2(s)); return { az, el };
  }
  const bright = (t) => (dawn(t) ? E.smooth(pr(t, DAWN, 1.05)) : 1 - E.smooth(pr(t, SINK + 0.1, NIGHT - SINK - 0.15)));
  const mixK = (a, b, k) => Object.fromEntries(Object.keys(a).map((q) => [q, lerp(a[q], b[q], k)]));
  const first = (u) => ({ x: 0, y: 2.3, z: 24.4 + 0.3 * u, tx: 0, ty: 2.2, tz: 0, fov: 52 }), LOW = { x: 0.1, y: 1.7, z: 38.5, tx: 0, ty: 5.3, tz: 0, fov: 52 }, HIGH = { x: 0.2, y: 45.5, z: 68, tx: 0.1, ty: 0, tz: 16.6, fov: 27 }, SKY = { x: 0, y: 2.6, z: 27, tx: 0, ty: 9, tz: 0, fov: 52 };
  function camera(t) {
    if (t >= NIGHT) { const k = E.smooth(pr(t, NIGHT, DAWN - NIGHT + 0.1)); return mixK(SKY, first(t - duration), k); }
    let c = first(Math.min(t, EVE)); c = mixK(c, LOW, E.smooth(pr(t, DAY - 0.1, EVE + 0.2 - DAY))); c.z += 0.12 * Math.max(0, Math.min(t, WE) - EVE); c = mixK(c, HIGH, E.smooth(pr(t, RUN + 0.1, WE - RUN - 0.1))); const near = 0.07 * E.smooth(pr(t, WE, NIGHT - WE)); c.y *= 1 - near; c.z = lerp(c.z, c.tz, near); return c;
  }
  const focus = (t) => { const c = camera(t), far = Math.hypot(c.z, c.y - 2.6), near = (d, a, b) => E.smooth(pr(t, a, 0.45)) * (1 - E.smooth(pr(t, b, 0.4))); if (t >= NIGHT && t < DAWN) return 10; let k = near(5, YOU - 0.1, 2.85); return 1 / lerp(1 / far, 1 / 5, k); };
  // ---------------------------------------------------------------- a frame
  function frame(t, ctx) {
    t = Math.min(t, duration); const u = day(t), dark = t >= NIGHT && t < DAWN, hb = t >= TURN + 0.09 && t < DAWN, act = u + HS;
    const hs = honk(act, hb), fs = !dawn(t) && t > 5 ? flint(t - 5 + 0.02, true) : null, said = lines.map((l) => [l, t]).filter(([l]) => t >= l.t0 - 0.3 && t < l.out + OUT), cardsAir = said.slice(0, 2).map(([l], i) => line(t, l, l === lines[4] ? 1 : l === lines[3] ? 0 : i)).filter(Boolean);
    const showStill = t >= STILL && t < BLOW + 0.95; if (showStill) drawStill(t); drawTag(tagAt(t));
    const at = (tt) => {
      tt = clamp(tt, 0, duration); const { az, el } = sun(tt), D = 300, p = bright(tt), c = camera(tt), sn = Math.sin(el), E0 = 0.86, pw = p * E0 / Math.max(sn, 0.16) * D * D, L = { x: Math.sin(az) * Math.cos(el) * D, y: sn * D, z: -Math.cos(az) * Math.cos(el) * D, r: 3.2, power: pw };
      const eve = E.smooth(pr(day(tt), DAY + 1, EVE - DAY)), hk = E.smooth(pr(tt, RUN, THERE - RUN)), run = tt < DAWN ? hk : 0, turn = Math.abs(Math.cos(PI * pr(tt, TURN, 0.18))), amb = (0.13 - 0.095 * eve) * p, up = E.smooth(pr(tt, RUN + 0.2, WE - RUN - 0.2)) * (tt < DAWN ? 1 : 0), cards = [];
      if (!dark) {
        cards.push({ sheet: word, x: 0, z: 0, thick: 0.95, ink: "#060606" });
        cards.push({ sheet: hs, w: 1.4 * B * Math.max(0.12, turn), h: 1.4 * B, x: lerp(HX[0], HX[1], run), z: lerp(HZ[0], HZ[1], run), y: 0, fill: 0.6 + 5.4 * eve, thin: 0.24 * eve, pitch: -0.45 * up, gain: 1 - 0.38 * (1 - eve) });
        if (fs) cards.push({ sheet: fs, w: 1.4 * B, h: 1.4 * B, x: fxAt(tt), z: FZ, fill: 1 + 5 * eve, thin: 0.24 * eve, pitch: -0.45 * up, gain: 1 });
        const big = 1 + 1.3 * E.smooth(pr(tt, BLOW + 0.4, 0.3)) * (dawn(t) ? 0 : 1), tg = dawn(t) ? 1 : 1 - E.smooth(pr(tt, STILL - 0.1, 0.2)) + E.smooth(pr(tt, BLOW + 0.5, 0.3)) - E.smooth(pr(tt, SEE + 0.2, 0.5)); if ((tt < SEE + 0.7 || dawn(t)) && tg > 0) cards.push({ sheet: tag, w: 5 * big, h: big, x: -WW / 2 + 0.28, ax: 0, y: HC + 0.18, z: 0.2, cast: 0, fill: -1, glow: 1, alpha: tg * (dawn(t) ? p : 1) });
        if (showStill) cards.push({ sheet: still, ax: 0, x: -WW / 2 - 0.3, y: HC + 0.5, z: 0.1, cast: 0, fill: -1, glow: 1 });
      }
      for (const a of cardsAir) if (a) cards.push(st.air(c, a.sheet, a.l.x - 20, a.l.y, a.l.d));
      const gk = dark ? 0 : dawn(t) ? E.smooth(pr(t, DAWN, 0.45)) : 1, sky = (v) => [v, v, v * 1.012].map((x) => x * p), hi = lerp(0.62, 0.24, eve), lo = lerp(0.86, 0.6, eve);
      return { cam: { ...c, focus: focus(tt), lens: dark ? 0 : tt < DAY ? 0.03 : 0.055, maxBlur: 0.012 }, lights: [L], ambient: [amb, amb, amb * 1.02], floor: { color: "#F3F3F1" }, sky: [sky(lo), sky(hi)], fog: [sky(lo), 0.012 * (1 + 1.5 * eve), lerp(34, 80, up)], cards, sun: { dir: [L.x, L.y, L.z], size: 0.03, color: "#FFFFFF", power: 1.1 * p * eve },
        haze: dark ? 0 : 0.0016 * eve * (1 - up) * p, steps: 36, stars: dark ? 0.9 * E.smooth(pr(t, NIGHT, 0.5)) * (1 - E.smooth(pr(t, DAWN - 0.5, 0.45))) : 0, glow: lerp(0.22, 0.12, gk), glowFrom: lerp(0.5, 0.95, gk), grain: 0.034, vignette: 0.4, exposure: 1, seed: Math.round(t * FPS) % (FPS * duration) * 0.37 };
    };
    const c = st.shoot((k) => at(t + (k - 0.4) * 0.5 / FPS), { samples: S.fast ? 2 : (t > DAY && t < EVE) || (t > RUN && t < THERE + 0.3) || (t > SINK - 0.9 && t < SINK + 0.4) ? 12 : 4 }); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(c, 0, 0);
  }
  // ---------------------------------------------------------------- the sound
  function cues() {
    const q = [], add = (at, kind, o = {}) => q.push({ at, kind, ...o }), keys = (l, g = 1, pan = 0) => l.ty.at.forEach((a, i) => { const ch = l.L.text[i]; if (ch !== "\n") add(a, ch === " " ? "space" : "key", { gain: g * (i === l.L.text.length - 1 ? 1.25 : 1), pan }); });
    const D3 = 146.83, A4 = 440, hum = (at, dur, chord, gain, a, r) => add(at, "bed", { dur, chord, gain, a, r });
    // morning: the two notes that are his word, low and high
    add(0.02, "note", { f: D3, gain: 0.8 }); add(0.34, "note", { f: A4, gain: 0.62, pan: 0.2 }); hum(0, 5.2, [D3, 220], 0.5, 1.2, 1.6);
    keys(lines[0], 0.95, -0.1); SA.forEach((a, i) => add(a, "key", { gain: 1.5, pan: 0.05 * i })); add(SA[4] + 0.01, "sub", { f: 55, gain: 0.55 }); add(STILL + 0.52, "thud", { gain: 0.3, pan: 0.3 }); add(lines[0].out, "dust", { dur: 0.6, gain: 0.5 }); add(BLOW, "dust", { dur: 0.9, gain: 0.8 });
    // the day: one long breath, and a note for each time that is later
    add(DAY + 0.1, "air", { dur: 3.1, up: true, gain: 0.42 }); whens.forEach(([at], i) => add(at, "note", { f: [329.63, 293.66, 220][i], gain: 0.4 - 0.05 * i, pan: -0.3 }));
    hum(EVE - 1.1, WE - EVE + 1.1, [73.42, 110], 1.15, 2.6, 0.12); keys(lines[1], 0.95, 0.15);
    // he runs
    hum(RUN - 0.3, WE - RUN + 0.3, [146.83, 220, 293.66], 0.9, 1.9, 0.1); add(RUN + 0.25, "riser", { dur: WE - RUN - 0.25, gain: 0.34 }); for (let s = RUN + 0.12, i = 0; s < THERE; s += 0.152, i++) add(s, i % 2 ? "tick" : "thud", { gain: i % 2 ? 0.5 : 0.16, pan: 0.35 - 0.45 * (s - RUN) / 2 }); add(lines[1].out, "dust", { dur: 0.6, gain: 0.4 }); for (const s of [RUN + 0.5, RUN + 1.3]) add(s, "heart", { gain: 0.4 });
    // WE: nothing at all; then the same two notes the other way up, and the first one of the morning on top of them
    add(WE + 1.15, "note", { f: D3, gain: 0.85, dur: 4 }); add(WE + 1.15, "note", { f: 97.999, gain: 0.95, dur: 4.4 }); add(WE + 1.55, "note", { f: A4, gain: 0.5, dur: 4 }); keys(lines[2], 0.8, -0.2);
    add(SINK, "sub", { f: 41, gain: 0.5 }); add(SINK, "air", { dur: 1.5, up: false, gain: 0.4 }); hum(SINK, DAWN - SINK + 0.6, [73.42, 146.83], 0.5, 1.2, 1.4);
    // night
    keys(lines[3], 0.75, -0.25); keys(lines[4], 0.75, 0.25); add(lines[4].ty.end + 0.35, "note", { f: D3, gain: 0.5, dur: 3 }); add(DAWN - 0.1, "air", { dur: 1.25, up: true, gain: 0.4 });
    return q;
  }
  return { duration, loop: true, fps: FPS, crf: 21, said: [["honk", "ME"], ["flint", "You again."], ["honk", "STILL"], ["flint", "You cannot see it from here. Come."], ["honk", "Oh."], ["flint", "Every evening."], ["honk", "Again tomorrow?"]], wrote: [], marks: {}, frame, cues };
};
