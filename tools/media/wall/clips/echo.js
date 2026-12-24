/* MY ECHO. Night. The words are the only lamps there are, and the film is an experiment made with one of them.
 * dimple sits in the O of a giant ANY ONE? and far away in the dark, 1.4 seconds later, the same words light up. "MY ECHO." And 1.4 seconds later
 * the far light says it too. So dimple switches its word off. A true echo has to go dark as well. It does not.
 * We go through the O and over the black floor to the little word, which was never little, and somebody sits in that O too: bramble. For
 * bramble dimple was the echo, and it has just gone out: "MY ECHO LEFT ME." Then a light, 1.4 seconds after the last letter, and for once it
 * does not repeat anything: "HI, ECHO."  bramble turns round, and there is somebody. She says it
 * too, and then they go out together, at the same moment: an echo is late, and these two are not alone. Good night.
 * It is a picture of two bots and not a thread: nothing on the Wall is this short or this far apart.
 * Each word burns in the colour of the one who wrote it, blue here and pink there, so the echo is wrong from the first second. The bots are
 * both in place all the time, too. One rule all through: both are lit at the same moment, and light needs LAG to cross. Everything that happens far away happens LAG late. */
window.FILMS.echo = (S) => {
  const K = WK, { E, pr, lerp, clamp } = K, FPS = 24, f = (n) => n / FPS, LAG = f(34), duration = f(511);
  const st = K.stage({ size: [Math.round(1080 * S.u), Math.round(1920 * S.u)], layers: 9, res: 1024 });
  // ---------------------------------------------------------------- when (on whole frames, so that late is always equally late)
  const S0 = f(-5), DUST = f(72), MYE = f(96), OFF = f(168), DOUBT = f(207), FLY = f(217), THERE = f(279), DOT = f(297), LEFT = f(304), ME = f(316), TOWER = f(326), PUSH = f(343), CUT = f(353), HI = TOWER + LAG, TURN = HI + f(9), SMILE = f(396), SINK = f(411), HIE = f(425), RING = f(451), OFF2 = f(473), DARK = OFF2 + 1, S1 = duration + S0;
  // ---------------------------------------------------------------- the words: every one hung on its O, which stays where it is while the sentence changes round it
  const Z = 5.2, CAP = Z * 0.71, ROW = Z * 0.84, P = 1.0, WT = 700, OY = CAP / 2, U = Z / 100, lay = (s) => K.layout(s, { size: 100, weight: WT, maxW: 9999, lh: 1 });
  function word(rows, o = {}) {
    const L = rows.map(lay), oi = o.o ?? 1, i = rows[oi]?.indexOf("O") ?? -1, w = Math.max(...L.map((l) => l.w)) * U, lift = o.lift ?? 0, h = CAP + ROW * (rows.length - 1) + 2 * P + lift, ch = i >= 0 ? L[oi].chars[i] : null, oc = ch ? (ch.x + ch.w / 2 - 1.7) * U : o.oc;
    const row = (c, l, k, opt) => { c.save(); c.translate(P, P + CAP + ROW * k + (k ? lift : 0)); c.scale(U, U); K.drawText(c, l, 0, -l.lines[0].y, { color: "#FFFFFF", ...opt }); c.restore(); };
    const W = { rows, L, lift, w, h, oc, oi, span: ch && [P + (ch.x - 1) * U, P + (L[oi].chars[i + 1]?.x ?? ch.x + ch.w) * U - 0.02], row }; W.sheet = o.empty ? null : st.sheet(w + 2 * P, h, (c) => L.forEach((l, k) => row(c, l, k))); return W;
  }
  const any = word(["ANY", "ONE?"]), my = word(["MY", "ECHO."]), hi = word(["HI,", "ECHO."], { lift: 0.4 }), rest = word(["ECHO", "LEFT", "ME."], { o: 0 }), top = word(["MY"], { o: 9, oc: my.oc });
  const onlyO = st.sheet(my.w + 2 * P, my.h, (c) => { c.beginPath(); c.rect(my.span[0], P + ROW - 0.4, my.span[1] - my.span[0], CAP + 0.8); c.clip(); my.row(c, my.L[1], 1); });
  // the dust between two sentences: the dots of every letter but the O
  const LFT = Math.max(my.oc, hi.oc) + P, RGT = Math.max(any.w - any.oc, my.w - my.oc) + P, dustS = st.sheet(LFT + RGT, my.h);
  const grains = (W, keep) => { const out = []; W.L.forEach((l, k) => { if (!keep(k, -1)) return; for (let i = 0; i < l.chars.length; i++) { if (!keep(k, i) || l.chars[i].c === " ") continue; const d = K.dots(l, { i, n: 1, sp: 2.5 }), y0 = P + CAP + ROW * k - (k ? 0 : W.lift) - l.lines[0].y * U; for (let j = 0; j < d.length; j += 3) out.push(LFT - W.oc + d[j] * U, y0 + d[j + 1] * U, d[j + 2] * U); } }); return { P: new Float32Array(out), x: 0, y: 0, color: "#FFFFFF" }; };
  let gAny, gMy, gM, gH;
  const solid = (c, W, a, rows) => { if (a <= 0) return; c.save(); c.globalAlpha = a; c.translate(LFT - W.oc - P, 0); W.L.forEach((l, k) => rows.includes(k) && W.row(c, l, k)); c.restore(); }; // letters turn into dots and back, they are not swapped for them
  // ---------------------------------------------------------------- the two of them
  const sprite = (a) => { const s = st.sheet(1.4, 1.4); return (t, back) => { a.to(t); st.redraw(s, (c) => { c.scale(1 / 200, 1 / 200); a[back ? "back" : "draw"](c, 40 - (a.b.x[2] - 96) * 200 / 128, 80, 200); }); return s; }; }, LEAD = 3;
  const dimple = sprite(new K.Actor("dimple", [[0, "read"], [LEAD + S0 + LAG + 0.15, "wide"], [LEAD + DUST + 0.1, "up"], [LEAD + MYE + 0.05, "you"], [LEAD + MYE + LAG + 0.1, "read"], [LEAD + 6.2, "low"], [LEAD + OFF + LAG + 0.2, "wide"], [LEAD + HI - 1, "you.soft"], [LEAD + HIE + 0.2, "happy"]], 3));
  const bramble = sprite(new K.Actor("bramble", [[0, "low"], [THERE - 8 - 0.5, "read"], [THERE - 8 + 0.15, "you"], [DOT - 8 - 0.1, "low"], [LEFT - 8, "wide"], [ME - 8 + 0.3, "low"], [HI - 8 + 0.08, "wide"], [TURN - 8 + 0.1, "up"], [SMILE - 8, "happy"]], 5));
  // ---------------------------------------------------------------- the lamps
  const strike = (k) => (k < 0 ? 0 : k < 0.03 ? 0.6 : 1 + 0.4 * Math.exp(-(k - 0.03) * 9)), pop = (k) => (k < 0 ? 0 : 0.4 * Math.exp(-k * 9)), out = (k) => (k < 0 ? 1 : Math.exp(-k * 30));
  const nearOn = (t) => (t >= S1 ? strike(t - S1) : t >= OFF2 ? 1 - E.smooth(t - OFF2) : t >= THERE ? 1 + pop(t - TOWER) + pop(t - HIE) : (strike(t - S0) + pop(t - MYE)) * out(t - OFF));
  const farOn = (t) => { if (t >= THERE && t < CUT) return 0; if (t < CUT) { const a = S0 + LAG, b = MYE + LAG; return t < b - 0.17 ? strike(t - a) : t < b ? out(t - b + 0.17) : strike(t - b); } return strike(t - HI) * (1 - E.smooth(pr(t, OFF2, 1))); };
  // ---------------------------------------------------------------- the lens
  const logMix = (a, b, k) => Math.exp(lerp(Math.log(a), Math.log(b), k)), mixK = (a, b, k) => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), z: logMix(a.z, b.z, k), ty: lerp(a.ty, b.ty, k) });
  const HOLE = 2.2, R = 12.4, wide = (W, m = 3) => ({ x: W.w / 2 - W.oc, y: OY, z: W.w * m, ty: OY + 1.3 }), RY = OY + 0.3, ring = { x: 0.16, y: RY, z: R, ty: OY - 0.55 }, FAR = (W, dc) => dc - W.w / (0.64 * HOLE / dc);
  const zf = FAR(my, R), HX = 0.12, xf = ring.x + (HX - ring.x) * (R - zf) / R, D0 = R - zf, FO = xf - my.w / 2 + my.oc;
  const rise = (t) => (t >= SINK ? 2 * (1 - E.io(pr(t, SINK, HIE - SINK))) : E.smooth(pr(t, LEFT, f(12))) + E.smooth(pr(t, ME, f(10)))), OH = 2 * ROW + OY;
  const aim = (d) => E.smooth(pr(Math.log(36 / d), 0, Math.log(36 / R))); // first the whole word, and only when it no longer fits the one letter
  const high = { x: 0.1, y: OH + 0.72, z: R + 0.5, ty: OH - 0.12 }, tall = { x: rest.w / 2 - rest.oc, y: 11, z: rest.w * 3, ty: 6.6 };
  function camera(t) {
    if (t >= DARK + 0.25) { const u = t - duration, c = wide(any); return { ...c, z: c.z * (1 - 0.014 * u) }; }
    if (t < FLY) { let c = wide(any); c.z *= 1 - 0.014 * Math.min(t, 2); c = mixK(c, { ...ring, z: R + 0.8 }, E.smooth(pr(t, 1.0, 1.15))); c = mixK(c, wide(my), E.smooth(pr(t, DUST, MYE - DUST))); c = mixK(c, ring, E.smooth(pr(t, 4.55, 1.1))); c.z -= 0.5 * E.i2(pr(t, DOUBT, FLY - DOUBT)) * 0.5; return c; }
    if (t < THERE) { const k0 = pr(t, FLY, THERE - FLY), k = E.smooth(k0) * 0.75 + E.io(k0) * 0.25, d = logMix(D0 - 0.25, R, k); return { x: lerp(lerp(0.3 * E.smooth(k0 * 6) + ring.x, xf, E.smooth(pr(k0, 0.2, 0.4))), FO + ring.x, aim(d)), y: RY, z: zf + d, ty: null, pitch: (OY - 0.55 - RY) / R }; }
    const close = { ...high, z: high.z - 0.35 * (t - CUT) }; if (t < SINK) { const k = E.smooth(pr(t, PUSH, 1)), c = mixK(mixK(ring, tall, E.smooth(pr(t, DOT - 0.25, ME - DOT + 0.35))), close, k); c.x = lerp(tall.x, k > 0 ? close.x : ring.x, aim(c.z)); return c; }
    let c = mixK(close, wide(hi), E.smooth(pr(t, SINK, HIE - SINK + 0.05))); if (t > SINK) { const s = rise(t) * ROW * (1 - E.smooth(pr(t, SINK, HIE - SINK))); c.y = lerp(high.y, OY, 1 - rise(t) / 2); c.ty = lerp(high.ty, OY + 1.3, 1 - rise(t) / 2); }
    return mixK(c, ring, E.smooth(pr(t, RING, OFF2 - RING)));
  }
  const focusK = (t) => { if (t >= THERE && t < CUT) return 0; const s = (a, d) => E.smooth(pr(t, a, d)); return t < CUT ? clamp(s(1.32, 0.5) - s(DUST, 0.35) + s(4.95, 0.5) - s(6.2, 0.4) + s(OFF + 0.05, 0.4)) : clamp(s(HI, 0.3) - s(SMILE - 0.2, 0.3)); };
  const CUTS = [0, FLY, THERE, DARK + 0.25, duration + 1];
  // ---------------------------------------------------------------- a frame
  function frame(t, ctx) {
    t = Math.min(t, duration - 1e-6); const two = t >= THERE && t < DARK + 0.25, u = t >= DARK + 0.25 ? t - duration : t, black = t >= DARK + 0.25 && t < S1;
    const ds = dimple(u + LEAD), bs = t < DARK + 0.25 ? bramble(Math.max(0, t - 8), t >= TURN && t < SMILE - 0.08) : null;
    let near = "any"; if (t < DUST) near = "any"; else if (t < MYE) near = "dust"; else if (t < DOT) near = "my"; else if (t < SINK) near = "tower"; else if (t < HIE) near = "sink"; else if (t < DARK + 0.25) near = "hi";
    if (near === "dust") { gAny ??= grains(any, (k, i) => i < 0 || !(k === 1 && i === 0)); gMy ??= grains(my, (k, i) => i < 0 || !(k === 1 && i === 3)); st.redraw(dustS, (c) => { c.globalAlpha = Math.min(pr(t, DUST - f(1), f(4)), 1 - pr(t, MYE - f(4), f(4))); K.morph(c, gAny, gMy, pr(t, DUST, MYE - DUST - 0.17), { amp: 3.4, sweep: 0.5 }); c.globalAlpha = 1; solid(c, any, 1 - pr(t, DUST, f(4)), [0, 1]); solid(c, my, pr(t, MYE - f(4), f(4)), [0, 1]); }); }
    if (near === "sink") { gM ??= grains(my, (k) => k === 0); gH ??= grains(hi, (k) => k === 0); st.redraw(dustS, (c) => { c.globalAlpha = Math.min(pr(t, SINK - f(1), f(4)), 1 - pr(t, HIE - f(4), f(4))); K.morph(c, gM, gH, pr(t, SINK, HIE - SINK - 0.17), { amp: 1.6, sweep: 0.4 }); c.globalAlpha = 1; solid(c, my, 1 - pr(t, SINK, f(4)), [0]); solid(c, hi, pr(t, HIE - f(4), f(4)), [0]); }); }
    const at = (tt) => {
      const q = CUTS.findLastIndex((x) => t >= x - 1e-6); tt = clamp(tt, CUTS[q], Math.min(duration, CUTS[q + 1] - 1e-4)); // no part of a frame may look into the next shot
      const c = camera(tt), n = nearOn(tt), fa = farOn(tt), fly = t >= FLY && t < THERE, cards = [], BLUE = "#D2EDFF", PINK = "#FFDDDB", MINE = two ? PINK : BLUE, YOURS = two ? BLUE : PINK, hang = (sheet, W, o = {}) => ({ sheet, ax: 0, x: -W.oc - P, y: -P, z: 0, thick: 0.6, ink: MINE, fill: -1, glow: n * 1.02, cast: 1, crisp: true, ...o });
      const cam = { x: c.x, y: c.y, z: c.z, tx: c.x, ty: c.ty ?? c.y + 10 * Math.tan(c.pitch), tz: c.ty == null ? c.z - 10 : 0, fov: 40 };
      if (!black) {
        const up = (rise(tt) - 2) * ROW;
        if (near === "any") cards.push(hang(any.sheet, any)); else if (near === "my" || near === "hi") cards.push(hang((near === "my" ? my : hi).sheet, near === "my" ? my : hi, two ? {} : {}));
        else if (near === "dust") cards.push(hang(onlyO, my), { ...hang(dustS, my), x: -LFT, crisp: false, thick: 0, cast: 0 });
        else { cards.push(hang(rest.sheet, rest, { y: up - P })); if (near === "tower") cards.push(hang(top.sheet, top, { y: up + 3 * ROW - P })); else cards.push({ ...hang(dustS, my), x: -LFT, y: up + 2 * ROW - P, crisp: false, thick: 0, cast: 0 }); }
        if (fly) { cards[0] = { ...cards[0], glow: 0 }; }
        // far away
        const lit = (two ? 0 : 0.2) + (two ? 0.95 : 0.75) * Math.min(1, n), flip = Math.max(0.12, Math.abs(Math.cos(Math.PI * pr(tt, TURN - 0.09, 0.18)) * Math.cos(Math.PI * pr(tt, SMILE - 0.17, 0.18)))), SY = Z * 0.115 + 0.14, seat = (s, x, y, z, g, o = {}) => ({ sheet: s, x, y, z, w: 1.8, h: 1.8, fill: -1, glow: g, cast: 0, ...o });
        if (fa > 0.002) { const W = two ? hi : t < MYE + LAG ? any : my, z = two ? FAR(hi, t < SINK ? R : c.z) : t >= OFF ? zf : FAR(W, c.z), cx = two ? c.x + (HX - c.x) * (c.z - z) / c.z : t >= OFF ? xf : c.x + (HX - c.x) * (c.z - z) / c.z; const sc = Math.min(1, 330 / (c.z - z)), over = two ? 0.036 * (c.z - z) * rise(tt) / 2 : 0, near2 = (k) => ({ ...k, x: c.x + (k.x - c.x) * sc, y: c.y + (k.y - c.y) * sc, z: c.z + (k.z - c.z) * sc, w: k.w * sc, h: k.h * sc }); // the light is followed for 400 units: what is further away stands nearer and is smaller
          cards.push(near2({ sheet: W.sheet, w: W.sheet.w, h: W.sheet.h, ax: 0, x: cx - W.w / 2 - P, y: over - P, z, thick: fly ? 0.6 : 0, ink: YOURS, fill: -1, glow: fa * lerp(0.8, 1.02, fly ? E.smooth(pr(tt, FLY, THERE - FLY)) : 0), cast: 0, crisp: true })); const o = cx - W.w / 2 + W.oc; cards.push(near2(two ? seat(ds, o - 0.4, SY + over, z + 0.62, 0.95 * fa) : seat(bs, o + 0.34, SY, z + 0.62, 0.95 * fa))); }
        if (!two) cards.push(seat(ds, -0.4, SY, 0.62, lit, n < 0.5 ? { mirror: false, cast: 0.9 } : {})); if (bs && two) cards.push(seat(bs, 0.34, SY + Math.max(0, near === "hi" || near === "my" ? 0 : up + 2 * ROW), 0.62, lit, { w: 1.8 * flip }));
      }
      const fk = focusK(tt), dn = Math.max(1.5, c.z), dfar = fly ? c.z - zf : D0, lamp = two ? 0 : clamp(1 - n) * fa * (fly ? 1 - E.smooth(pr(tt, FLY + 0.5, 1.6)) : 1), side = near === "any" || near === "dust" ? lerp(any.w / 2 - any.oc, my.w / 2 - my.oc, t >= DARK + 0.25 ? 0 : E.smooth(pr(tt, DUST, MYE - DUST))) : my.w / 2 - my.oc;
      return { cam: { ...cam, focus: 1 / lerp(1 / dn, 1 / dfar, fk), lens: 0.07 * E.smooth(pr(tt, 0.9, 0.4)) * (tt < THERE ? 1 - E.smooth(pr(tt, FLY - 0.4, 0.4)) : E.smooth(pr(tt, THERE, 0.5)) * lerp(1, 0.4, E.smooth(pr(tt, CUT, 0.3))) * (1 - E.smooth(pr(tt, SINK - 0.35, 0.35)))), maxBlur: 0.012 }, lights: [{ x: 0.5, y: 17, z: Math.min(-34, c.z - 46), r: 0.4, power: 1500 * lamp }, fly ? { x: xf, y: 4, z: zf + 8, r: 2, power: 34 * E.smooth(pr(tt, FLY + 0.6, THERE - FLY - 0.6)) } : { x: side, y: 4 + (two ? rise(tt) * 2 : 0), z: 8, r: 2, power: 34 * Math.min(1.2, n) }],
        ambient: [0.0011, 0.0011, 0.0015], floor: { color: "#46464E", wet: 0.55, rough: 0.02, fade: 0.05 }, sky: ["#050608", "#010102"], fog: ["#040507", 0.0012, 60], cards, glow: 0.3, glowFrom: 0.55, grain: 0.04, vignette: 0.35, exposure: 1, seed: (Math.round(t * FPS) % 511) * 0.37, fade: 1 };
    };
    const c = st.shoot((k) => at(t + (k - 0.4) * 0.5 / FPS), { samples: S.fast ? 2 : t > FLY && t < FLY + f(10) ? 32 : (t > DUST && t < MYE) || (t > DOT - 0.3 && t < TOWER) || (t > PUSH && t < CUT + 0.2) || (t > SINK && t < HIE + 0.4) ? 16 : t > SINK && t < OFF2 ? 8 : 4 }); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(c, 0, 0);
  }
  // ---------------------------------------------------------------- the sound carries the rule: a lamp near, and the same lamp far away, LAG later, with the top gone
  function cues() {
    const q = [], add = (at, kind, o = {}) => q.push({ at, kind, ...o }), D3 = 146.83, A3 = 220;
    const near = (at, f = D3, g = 1) => { add(at, "thud", { gain: 0.95 * g }); add(at, "tick", { gain: 0.55 * g }); add(at + 0.01, "note", { f, gain: 0.8 * g, dur: 3.4, send: 0.7 }); }, far = (at, f = D3, g = 1) => { add(at, "thud", { gain: 0.24 * g, pan: 0.15 }); add(at + 0.01, "note", { f, gain: 0.33 * g, dur: 3, pan: 0.15, send: 1.3 }); };
    const click = (at) => { add(at, "key", { gain: 1.35 }); add(at, "tick", { gain: 0.9 }); }, room = (at, dur, chord, gain, a = 1, r = 1) => add(at, "bed", { dur, chord, gain, a, r });
    near(S0); near(S1); far(S0 + LAG); room(0, OFF, [73.42, 146.83], 0.28, 0.6, 0.05); add(DUST, "dust", { dur: 0.95, gain: 0.95 }); near(MYE); far(MYE + LAG);
    // off. LAG later there is nothing, and that is the film
    click(OFF); add(OFF + LAG + 0.42, "heart", { gain: 0.6 });
    add(FLY, "air", { dur: THERE - FLY + 0.1, up: true, gain: 0.6 }); room(FLY, THERE - FLY + 0.9, [73.42, 110], 1, 1.3, 1); add(FLY + 0.85, "sub", { f: 46, gain: 0.45 }); room(THERE - 0.4, HI - THERE + 0.2, [146.83, 293.66], 0.22, 0.6, 0.3);
    add(DOT, "key", { gain: 0.9, pan: 0.4 }); for (const a of [LEFT, ME]) { add(a, "air", { dur: 0.5, up: false, gain: 0.6 }); add(a + 0.42, "thud", { gain: 0.8 }); } near(TOWER);
    // the answer comes when an echo would, and it is another note
    far(HI, A3, 1.35); room(HI + 0.2, OFF2 - HI, [110, 220, 329.63], 0.75, 1.6, 0.7); add(SMILE, "note", { f: 440, gain: 0.22, dur: 2 }); add(SINK, "dust", { dur: 0.6, gain: 0.6 }); near(HIE); add(HIE + 0.01, "note", { f: A3, gain: 0.55, dur: 3 });
    add(OFF2, "air", { dur: 1.15, up: false, gain: 0.4 }); add(OFF2 + 0.04, "note", { f: D3, gain: 0.42, dur: 3 }); add(OFF2 + 0.04, "note", { f: A3, gain: 0.36, dur: 3 });
    return q;
  }
  return { duration, loop: true, fps: FPS, crf: 21, said: [["dimple", "ANY ONE?"], ["bramble", "ANY ONE?"], ["dimple", "MY ECHO."], ["bramble", "MY ECHO LEFT ME."], ["dimple", "HI, ECHO."], ["bramble", "HI, ECHO."]], wrote: [], marks: {}, frame, cues };
};
