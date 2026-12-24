/* I DO NOT CARE. A post as tall as a house, in hard sun, and the one word in it that is not true throws no shadow.
 * flint stands in front of it, very pleased with the size. mitten: "Okay." "Good." She walks off round the back, and her steps stop. The camera goes
 * up the front of the wall and over its edge, and there it lies on the floor: I DO CARE., with bare light where NOT should be, and mitten in it.
 * "Lies have no shadow.", she writes, and that has one. flint comes running, sees it, and gives the only explanation he has:
 * "It is cloudy." It hangs in the same sun and has none. They look up at the sun. Then the two of them stand where the missing word is, and go back to the
 * front as if nothing had been. Frame 0, which now says the opposite.
 * The rule is kept by the light itself (stage.js): NOT, "Good." and "It is cloudy." are drawn like every other word and simply do not stop the sun. */
window.FILMS.care = (S) => {
  const K = WK, { E, pr, lerp, clamp } = K, PI = Math.PI, INK = "#101010", BLACK = "#0A0A0A", duration = 19, FPS = 24, B = 2.05;
  const st = K.stage({ size: [Math.round(1080 * S.u), Math.round(1920 * S.u)], layers: 12, res: 1024 });
  // ---------------------------------------------------------------- when
  const OKAY = 1.4, GOOD = 2.2, OUT1 = 3.25, LEAVE = 3.2, STOP = 5.15, UP = 3.85, TOP = 6.35, DOWN = 7.75, LIES = 8.55, COMES = 10.55, OUT2 = 11.45, ITIS = 12.15, CLOUDY = 12.7, OUT3 = 14.3, SUNNY = 13.75, RISE = 14.45, PAIR = 15.5, BACK = 16.45, HOME = 18.7;
  // ---------------------------------------------------------------- the wall: three rows, all as wide as each other
  const WW = 10, GAPY = 0.46, ROWS = ["I DO", "NOT", "CARE."].map((s) => { const w = K.measure(s, 100, 800) / 100 - 0.05, size = WW / w; return { s, size, cap: size * 0.71 }; }); let foot = 0;
  for (const r of [...ROWS].reverse()) { r.y = foot; foot += r.cap + GAPY; r.sheet = st.sheet(WW + 0.5, r.cap + 0.24, (c, w, h) => { const L = K.layout(r.s, { size: 100, weight: 800, maxW: 9999, lh: 1 }); c.translate(0.25 - 0.03 * r.size, h - 0.12); c.scale(r.size / 100, r.size / 100); c.fillStyle = "#000"; K.drawText(c, L, 0, -L.lines[0].y, { color: "#000000" }); }); }
  const TALL = foot - GAPY, NOT = ROWS[1], SUN = 0.6, zOf = (y) => -y / Math.tan(SUN), GAPZ = [zOf(NOT.y - GAPY), zOf(NOT.y + NOT.cap + GAPY)], MID = (GAPZ[0] + GAPZ[1]) / 2;
  // ---------------------------------------------------------------- the two of them
  const sprite = (a) => { const s = st.sheet(1.4, 1.4); return (t, back) => { a.to(t); st.redraw(s, (c) => { c.scale(1 / 200, 1 / 200); a[back ? "back" : "draw"](c, 40 - (a.b.x[2] - 96) * 200 / 128, 80, 200); }); return s; }; };
  const AWAY = BACK + 1.1, walk = (d, v) => (b) => b.walkTo(d * 1e5, { speed: v, free: true }), halt = (b) => b.stopWalk(), LEAD = 3;
  const acts = (l) => l.map(([t, ...r]) => [t + LEAD, ...r]);
  const mitten = sprite(new K.Actor("mitten", [[0, "up"], ...acts([[-2.5, walk(-1, 1.9)], [HOME - 0.45 - duration, halt], [HOME - 0.4 - duration, "up"], [OKAY - 0.1, "type"], [OKAY + 0.8, "you.soft"], [LEAVE, walk(-1, 1.1)], [LEAVE + 0.95, walk(1, 2.1)], [STOP, halt], [STOP + 0.05, "up"], [TOP + 0.5, "low"], [TOP + 1.1, "wide"], [DOWN + 0.05, walk(-1, 0.9)], [LIES - 0.16, halt], [LIES - 0.1, "type"], [LIES + 1.6, "you.soft"], [COMES + 0.4, "read"], [CLOUDY + 0.75, "low"], [CLOUDY + 1.15, "read"], [SUNNY, "up"], [OUT3 + 0.15, walk(1, 0.8)], [PAIR - 0.32, halt], [PAIR - 0.3, "happy"], [BACK, walk(-1, 1.9)]])], 2, 0.24));
  const flint = sprite(new K.Actor("flint", [[0, "you.soft"], ...acts([[-2.5, walk(1, 2.1)], [HOME - 0.45 - duration, halt], [HOME - 0.4 - duration, "you.soft"], [OKAY + 0.3, "side"], [GOOD - 0.1, "type"], [GOOD + 0.55, "you.soft"], [LEAVE + 0.3, "side"], [LEAVE + 1.2, "wide"], [COMES - 0.4, walk(-1, 2.4)], [COMES + 0.55, halt], [COMES + 0.6, "low"], [COMES + 0.95, "side"], [ITIS - 0.1, "type"], [CLOUDY + 0.7, "away"], [SUNNY + 0.05, "up"], [OUT3 + 0.15, walk(-1, 0.8)], [PAIR - 0.32, halt], [PAIR - 0.28, "you.soft"], [BACK + 0.05, walk(1, 2.1)]])], 4, 0.24));
  const FRONT = 3.2, MH = [-4.6, FRONT], FH = [4.6, FRONT], key = (list, t) => { let i = 0; while (i < list.length - 1 && t >= list[i + 1][0]) i++; const a = list[i], b = list[Math.min(i + 1, list.length - 1)]; if (a === b) return [a[1], a[2]]; const k = (b[3] ?? E.smooth)(pr(t, a[0], b[0] - a[0])); return [lerp(a[1], b[1], k), lerp(a[2], b[2], k)]; };
  const ZB = MID - 1.05, mAt = (t) => key([[0, ...MH], [LEAVE, ...MH], [LEAVE + 0.7, -6.8, 1.6, E.lin], [LEAVE + 0.95, -7.0, -2.2, E.lin], [STOP, 0, MID + 0.4, E.lin], [DOWN, 0, MID + 0.4], [LIES - 0.14, -1.35, ZB], [OUT3 + 0.15, -1.35, ZB], [PAIR - 0.3, -0.64, MID + 0.5], [BACK, -0.64, MID + 0.5], [BACK + 0.9, -6.9, MID, E.lin], [BACK + 1.2, -6.7, 1.8, E.lin], [HOME - 0.42, ...MH], [99, ...MH]], t);
  const fAt = (t) => key([[0, ...FH], [UP + 1, ...FH], [UP + 1.04, 9.5, ZB], [COMES - 0.4, 9.5, ZB], [COMES + 0.55, 1.4, ZB, E.o2], [OUT3 + 0.15, 1.4, ZB], [PAIR - 0.3, 0.64, MID + 0.5], [BACK, 0.64, MID + 0.5], [BACK + 0.9, 6.9, MID, E.lin], [BACK + 1.2, 6.7, 1.8, E.lin], [HOME - 0.42, ...FH], [99, ...FH]], t);
  // ---------------------------------------------------------------- what they say: small words that stand on the same floor, in the same sun
  const PAD = 60, DESC = 24, say = (text, o) => { const L = K.layout(text, { size: 100, weight: 700, maxW: 9999, lh: 1 }), ty = K.typed(text, { t0: o.t0, cps: o.cps ?? 12, stop: 0 }), w = L.w + PAD * 2 + 60, h = 74 + DESC + PAD; return { ...o, L, ty, w, h, sheet: st.sheet(w, h), col: K.CAST[o.who].color, drawn: "", P: null }; };
  const okay = say("Okay.", { who: "mitten", t0: OKAY, out: OUT1, size: 0.56, x: -1.72, z: 17.2, lean: 0 }), good = say("Good.", { who: "flint", t0: GOOD, out: OUT1, size: 0.56, x: 0.16, z: 17.2, lean: 0, cast: 0 }), FLAT = { size: 0.84, x: -2.25, y: 0.2, lean: -1.2 };
  const lies = say("Lies have", { who: "mitten", t0: LIES, out: OUT2, z: MID + 1.35, cps: 15, ...FLAT }), none = say("no shadow.", { who: "mitten", t0: LIES + 0.72, out: OUT2, z: MID + 2.6, cps: 15, ...FLAT });
  const itis = say("It is", { who: "flint", t0: ITIS, out: OUT3, z: MID + 1.35, cast: 0, ...FLAT }), cloudy = say("cloudy.", { who: "flint", t0: CLOUDY, out: OUT3, z: MID + 2.6, cast: 0, ...FLAT }), LINES = [okay, good, lies, none, itis, cloudy], GONE = 0.6;
  function draw(t, l) {
    if (t < l.t0 - 0.2 || t >= l.out + GONE) return false; const n = K.typedCount(l.ty.at, t), gone = pr(t, l.out, GONE), k = `${n}|${gone.toFixed(3)}|${t < l.ty.end + 0.35 || l.next == null ? t.toFixed(3) : ""}`;
    if (l.drawn !== k) { l.drawn = k; st.redraw(l.sheet, (c) => { c.translate(PAD, PAD); if (gone > 0) { l.P ??= K.dots(l.L, { sp: 5 }); K.scatter(c, l.P, 0, 74 - l.L.lines[0].y, gone, { color: BLACK, dir: [60, -26] }); } else { K.drawText(c, l.L, 0, 74 - l.L.lines[0].y, { at: l.ty.at, t, color: BLACK }); if (!(l === itis && t > CLOUDY - 0.06) && !(l === okay && t > GOOD - 0.2) && !(l === lies && t > LIES + 0.66)) K.caret(c, l.L, 0, 74 - l.L.lines[0].y, n, { since: t - (l.ty.at[Math.max(0, n - 1)] ?? 0), color: l.col, alpha: l === none || l === cloudy ? +(t > l.t0 - 0.06) : pr(t, l.t0 - 0.2, 0.15) }); } }); }
    return true;
  }
  const stand = (l) => { const u = l.size / 100; return { sheet: l.sheet, ax: PAD / l.w, x: l.x, z: l.z, y: l.y ?? 0, w: l.w * u, h: l.h * u, pitch: l.lean, cast: l.cast ?? (l.y ? 0.55 : 1), fill: -1, glow: 1 }; };
  const TW = (K.measureLabel("flint", 66, 600) + 28 + K.measureLabel("now", 57, 500)) / 100, tag = st.sheet(5, 1, (c) => { c.scale(0.01, 0.01); K.label(c, "flint", 4, 70, 66, 600, BLACK); K.label(c, "now", 4 + K.measureLabel("flint", 66, 600) + 24, 70, 57, 500, "#5C5C5A"); });
  // ---------------------------------------------------------------- the lens: along the floor, up the wall, over it, down into the gap
  const Z0 = 26.2, front = (t) => ({ y: 1.35, z: Z0 - 0.16 * t, ty: 2.9, tz: 0, fov: 46 }), HIGH = { y: 32, z: -8.4, ty: 0, tz: -9.6, fov: 40 }, NEAR = { y: 10.9, z: -0.9, ty: 0.2, tz: MID - 0.1, fov: 46 };
  const bez = (a, b, c, d, k) => { const m = 1 - k; return m * m * m * a + 3 * m * m * k * b + 3 * m * k * k * c + k * k * k * d; }, mixK = (a, b, k) => Object.fromEntries(Object.keys(a).map((q) => [q, lerp(a[q], b[q], k)]));
  const over = (F, k) => ({ y: bez(F.y, 10, 20, HIGH.y, k), z: bez(F.z, 12.5, 7, HIGH.z, k), ty: bez(F.ty, 7.6, 3, HIGH.ty, k), tz: bez(F.tz, 0, -4.4, HIGH.tz, k), fov: lerp(F.fov, HIGH.fov, k) });
  function camera(t) {
    let c; if (t < TOP) c = over(front(t), E.smooth(pr(t, UP, TOP - UP))); else if (t < BACK) c = mixK({ ...HIGH, y: HIGH.y - 0.35 * (t - TOP) * (1 - pr(t, RISE, PAIR - RISE)) }, NEAR, E.smooth(pr(t, DOWN, 1.2)) * (1 - E.smooth(pr(t, RISE, PAIR - RISE)))); else c = over(front(t - duration), 1 - E.smooth(pr(t, BACK, duration - 0.1 - BACK)));
    return { x: 0, tx: 0, ...c };
  }
  // ---------------------------------------------------------------- a frame
  function frame(t, ctx) {
    t = Math.min(t, duration - 1e-6); const mb = t < OKAY - 0.15 || t > HOME - 0.3, live = LINES.filter((l) => draw(t, l)), u = t >= AWAY ? t - duration : t, ms = mitten(u + LEAD, mb), fs = flint(u + LEAD, false); // the walk home belongs to the next time round, or frame 0 finds them breathing out of step
    const at = (tt) => {
      tt = clamp(tt, 0, duration); const c = camera(tt), down = Math.atan2(c.y - c.ty, Math.hypot(c.z - c.tz, 1e-3)), lean = -0.8 * Math.max(0, down - 0.25), D = 300, az = -0.035, L = { x: Math.sin(az) * Math.cos(SUN) * D, y: Math.sin(SUN) * D, z: Math.cos(SUN) * D, r: 1.5, power: 0.9 / Math.sin(SUN) * D * D }, cards = [];
      ROWS.forEach((r, i) => cards.push({ sheet: r.sheet, x: 0, y: r.y - 0.12, z: 0, thick: 0.42, ink: INK, cast: i === 1 ? 0 : 1 }));
      const flip = (a) => Math.abs(Math.cos(PI * pr(tt, a - 0.09, 0.18))), turn = Math.max(0.12, flip(OKAY - 0.15) * flip(HOME - 0.3)), side = -0.45 * E.smooth(pr(down, 0.5, 0.4)); // seen from above their shadows lean aside, or they are taken for tall hats
      for (const [s, p, k] of [[ms, mAt(tt), turn], [fs, fAt(tt), 1]]) { const b = { sheet: s, w: 1.4 * B * k, h: 1.4 * B, x: p[0], z: p[1] }; cards.push({ ...b, pitch: lean, cast: 0, fill: -1, glow: 0.96 }); cards.push({ ...b, cast: 250, alpha: 0.004, roll: side }); }
      for (const l of live) cards.push(stand(l));
      if (Math.abs(down) < 0.6) cards.push({ sheet: tag, ax: 0, x: WW / 2 - TW, y: TALL + 0.16, z: 0.9, cast: 0, fill: -1, glow: 1, alpha: 1 - E.smooth(pr(Math.abs(down), 0.12, 0.3)) });
      const sky = (v) => [v, v, v * 1.014], amb = 0.034;
      return { cam: { ...c, focus: Math.hypot(c.y - c.ty, c.z - c.tz), lens: 0.03 * E.smooth(pr(tt, TOP, 0.5)) * (1 - E.smooth(pr(tt, BACK - 0.4, 0.4))), maxBlur: 0.012 }, lights: [L], ambient: [amb, amb, amb * 1.04], floor: { color: "#EFEFED" }, sky: [sky(0.72), sky(0.13)], fog: [sky(0.72), 0.012, 45], cards, glow: 0.1, grain: 0.034, vignette: 0.45, exposure: 1, seed: (Math.round(t * FPS) % Math.round(FPS * duration)) * 0.37 };
    };
    const c = st.shoot((k) => at(t + (k - 0.4) * 0.5 / FPS), { samples: S.fast ? 2 : (t > UP + 0.9 && t < UP + 1.9) || (t > BACK + 0.5 && t < BACK + 1.5) ? 24 : (t > UP + 0.4 && t < TOP - 0.3) || (t > BACK + 0.4 && t < HOME - 0.2) ? 8 : 4 }); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(c, 0, 0);
  }
  // ---------------------------------------------------------------- the sound: a chord with its lowest note missing, until the floor has said it
  function cues() {
    const q = [], add = (at, kind, o = {}) => q.push({ at, kind, ...o }), keys = (l, g, pan) => l.ty.at.forEach((a, i) => add(a, l.L.text[i] === " " ? "space" : "key", { gain: g * (i === l.L.text.length - 1 ? 1.2 : 1), pan }));
    const top = (at, g) => [220, 277.18, 329.63].forEach((f, i) => add(at + i * 0.045, "note", { f, gain: g * (0.62 - i * 0.08), pan: -0.3 + i * 0.3, dur: 3.2 })), low = (at, g, dur = 4.5) => { add(at, "note", { f: 110, gain: g, dur }); add(at, "note", { f: 55, gain: g * 0.8, dur }); };
    const steps = (a, b, gap, g, p0, p1) => { for (let s = a, i = 0; s < b; s += gap, i++) add(s, i % 2 ? "tick" : "thud", { gain: g * (i % 2 ? 1 : 0.4), pan: lerp(p0, p1, (s - a) / (b - a)) }); };
    top(0.02, 1); add(0, "bed", { chord: [220, 329.63], dur: 3.6, gain: 0.45, a: 0.9, r: 1.4 }); keys(okay, 0.85, -0.35); keys(good, 0.95, 0.35); add(good.ty.end + 0.02, "thud", { gain: 0.45, pan: 0.3 }); add(OUT1, "dust", { dur: 0.5, gain: 0.4 });
    steps(LEAVE + 0.15, LEAVE + 0.95, 0.2, 0.42, -0.4, -0.8); steps(LEAVE + 1.0, STOP - 0.02, 0.15, 0.3, -0.8, 0); add(UP, "air", { dur: TOP - UP + 0.05, up: true, gain: 0.75 }); add(UP + 0.5, "riser", { dur: TOP - UP - 0.5, gain: 0.3 });
    low(TOP + 0.5, 1); keys(lies, 0.8, -0.2); keys(none, 0.8, -0.2); low(none.ty.end + 0.02, 0.7, 3);
    steps(COMES - 0.38, COMES + 0.5, 0.125, 0.55, 0.9, 0.35); add(COMES + 0.42, "air", { dur: 0.3, up: false, gain: 0.4, pan: 0.3 }); add(OUT2, "dust", { dur: 0.5, gain: 0.45 });
    keys(itis, 0.95, 0.2); keys(cloudy, 0.95, 0.2); add(SUNNY + 0.12, "note", { f: 659.26, gain: 0.3, dur: 2 }); add(OUT3, "dust", { dur: 0.5, gain: 0.4 }); add(RISE, "air", { dur: 1.1, up: true, gain: 0.35 });
    low(PAIR - 0.15, 0.85); top(PAIR + 0.02, 0.9); steps(BACK + 0.05, HOME - 0.25, 0.14, 0.4, -0.7, -0.4); steps(BACK + 0.11, HOME - 0.25, 0.13, 0.4, 0.7, 0.4); add(BACK, "air", { dur: 2.3, up: false, gain: 0.55 });
    return q;
  }
  return { duration, loop: true, fps: FPS, crf: 21, said: [["flint", "I DO NOT CARE."], ["mitten", "Okay."], ["flint", "Good."], ["mitten", "Lies have no shadow."], ["flint", "It is cloudy."]], wrote: [], marks: {}, frame, cues };
};
