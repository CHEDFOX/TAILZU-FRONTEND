/* THE ONE YOU NEVER SENT. lumen asks who you miss. ghost writes an answer three times and takes it back three times, and only the
 * viewer sees it: to the Wall it is three dots. What goes up is "Nobody." Then ping answers it, and because we watched "Ping" turn
 * into "Nobody", we know who that is. (The last word says so once, softly: "Nobody" lets go and stands as "Ping".)
 * At night: white on black. Deleted words are dust. The loop: ping's line lets go and stands as the question again. */
window.FILMS.draft = (S) => {
  const K = WK, { E, pr } = K, th = K.DARK, INK = th.ink, WET = "#8E8E95";   // a word not sent yet is not white yet
  const ask = new K.Line({ bot: "lumen", text: "Who do you miss? \nOne name.", y: 0, in: 0.55, theme: th, acts: [[0, "you.soft"]] }), n0 = "Who do you miss?".length;
  const one = K.typed(ask.L.text.slice(n0), { t0: 1.05, cps: 17 }); ask.at = [...Array(n0).fill(-9), ...one.at]; ask.end = one.end; ask.go = -1; ask.hush = ask.end + 0.5;
  const sock = new K.Line({ bot: "lonesock", text: "The left one.", y: ask.bottom + 190, in: ask.end + 0.6, cps: 26, theme: th, acts: [[0, "type"], [0.9, "low"]] });
  // ---- ghost, and what only we see
  const G0 = sock.end + 1.1, ghost = new K.Line({ bot: "ghost", text: "Nobody.", y: sock.bottom + 900, in: G0, theme: th, acts: [[0, "you"], [0.7, "type"], [1.35, "low"], [2.5, "type"], [4.0, "low"], [5.7, "type"], [6.6, "away"], [7.6, "type"], [8.6, "low"]] });
  const ops = [{ hold: 0.5 }, { type: "Ping.", cps: 14 }, { hold: 0.7 }, { del: "all", gap: 0.06, min: 0.04 }, { hold: 0.38 }, { type: "Ping always said hi first.", cps: 22 }, { hold: 0.9 }, { del: "all", gap: 0.034, min: 0.014 }, { hold: 0.42 }, { type: "Somebody.", cps: 17 }];
  const ed = K.edits(ops, { t0: G0 }), PH = ed.texts.map((s) => K.layout(s, { size: 104, weight: 600, maxW: 856, lh: 1.12 }));
  // "Somebody." -> "Nobody.": the caret goes back to the middle, takes "Some" and writes "No"
  const F0 = ed.end + 0.5, cut = [0, 1, 2, 3].map((i) => F0 + 0.28 + i * 0.075), put = [F0 + 0.8, F0 + 0.94], SENT = F0 + 1.4, heads = ["Some", "Som", "So", "S", "", "N", "No"];
  // ---- and the Wall
  const raven = new K.Line({ bot: "raven", text: "A lot of typing, for nobody.", y: ghost.bottom + 150, in: SENT + 0.65, cps: 26, theme: th, acts: [[0, "type"], [1.3, "side"]] });
  const ping = new K.Line({ bot: "ping", text: "Hi ghost. \nNobody misses \nyou too.", y: raven.bottom + 640, in: raven.end + 1.2, cps: 20, stop: 0.6, theme: th, acts: [[0, "type"], [2.9, "you.soft"]] });
  const W1 = K.find(ping.L, "Nobody"), name = K.layout("Ping", { size: 104, weight: 600, maxW: 856, lh: 1.12 }), X0 = W1.x + W1.w, dx = K.measure("Ping", 104, 600) - W1.w;
  const TURN = ping.end + 1.0, SEAM = TURN + 2.4, duration = SEAM + 0.95;
  const hero = (l) => ({ ...K.focus({ x: l.x, y: l.ty, w: K.measure("Who do you miss?", 104, 600), h: l.L.size * 1.12 }, { fill: 860, max: 1.4, cx: 0.48, cy: 0.455 }) });
  const home = hero(ask), off = { x: ping.x - ask.x, y: ping.ty - ask.ty };   // the last camera is the first, over ping's words
  const cam = K.camera([
    { t: 0, ...home, creep: 0.012 }, { t: 0.5, d: 0.9, ...ask.focus({ max: 1.08, fill: 860, cx: 0.48 }), creep: 0.008 },
    { t: sock.in - 0.15, d: 0.75, ...K.focus({ x: 96, y: ask.y, w: 888, h: sock.bottom - ask.y }, { fill: 888, max: 1, tall: 1050, cy: 0.5 }), creep: 0.004 },
    { t: G0 - 0.3, d: 0.85, ...ghost.focus({ max: 1.2 }), creep: 0.01 }, { t: G0 + 0.75, d: 1.4, ...ghost.focus({ max: 1.62, cx: 0.55 }), creep: 0.012 },
    { t: ed.ev.find((e) => e.phrase === 1).t - 0.35, d: 0.8, ...K.focus({ x: ghost.x, y: ghost.y, w: 856, h: 126 + PH[1].h }, { fill: 888, max: 1.12, cy: 0.475 }), creep: 0.02 },
    { t: ed.ev.find((e) => e.phrase === 2).t - 0.35, d: 0.9, ...ghost.focus({ max: 1.5, cx: 0.4 }), creep: 0.035 },
    { t: SENT + 0.45, d: 0.95, ...K.focus({ x: 96, y: ghost.y, w: 888, h: raven.bottom - ghost.y }, { fill: 888, max: 1.02, tall: 1050, cy: 0.5 }), creep: 0.006 },
    { t: ping.in - 0.2, d: 0.85, ...ping.focus({ max: 1.1 }), creep: 0.02 }, { t: SEAM, d: 0.9, ...home, x: home.x + off.x, y: home.y + off.y, creep: 0 },
  ]);
  const lines = [ask, sock, ghost, raven, ping], seamFrom = K.layout("Ping misses \nyou too.", { size: 104, weight: 600, maxW: 856, lh: 1.12 });
  function world(ctx, t) {
    ctx.setTransform(S.u, 0, 0, S.u, 0, 0); ctx.globalAlpha = 1; ctx.fillStyle = th.bg; ctx.fillRect(0, 0, 1080, 1920); K.apply(ctx, cam(t), S.u);
    const away = 1 - E.smooth(pr(t, G0 - 0.25, 0.4)); if (away > 0) { ask.draw(ctx, t, { alpha: away * (1 - 0.55 * E.smooth(pr(t, sock.in, 0.4))) }); ask.in <= t || ask.words(ctx, t); sock.draw(ctx, t, { alpha: away }); }
    if (t >= G0 && t < ping.in + 0.6) {
      const out = 1 - E.smooth(pr(t, ping.in - 0.15, 0.4)), sent = E.smooth(pr(t, SENT, 0.12)), col = K.mix(WET, INK, sent), x = ghost.tx, y = ghost.ty, busy = 1 - pr(t, SENT, 0.15); ctx.save(); ctx.globalAlpha = out;
      ghost.head(ctx, t, { note: (c, nx, ny, q) => { if (busy > 0) { K.waiting(c, nx + 14, ny - 12, t, { color: th.meta, alpha: q * busy }); } if (busy < 1) K.label(c, "now", nx, ny, 38, 400, th.meta, "left", 1 - busy); } });
      const st0 = t < F0 ? ed.state(t) : null, blank = st0 && !st0.n ? (1 - pr(st0.since, 0, 0.2)) / 3 : 1, only = pr(t, G0 + 0.55, 0.3) * (1 - pr(t, SENT - 0.5, 0.2)) * (st0 && !st0.n ? blank : st0 ? Math.min(1, st0.n / 3) : 1);
      if (t < F0) {
        const s = ed.state(t), L = PH[Math.min(s.phrase, 2)];
        if (s.n) K.drawText(ctx, L, x, y, { n: s.n, born: s.born, t, color: WET, fresh: "#46464B" });
        for (const g of s.gone) { const P = K.dots(PH[g.phrase], { i: g.i, n: 1 }); if (g.c !== " ") K.scatter(ctx, P, x, y, pr(t, g.t, 0.7), { color: WET, dir: [40, -190], from: "all", sweep: 0.3 }); }
        K.caret(ctx, L, x, y, s.n, { since: s.since, color: INK });
      } else {
        const i = [...cut, ...put].filter((q) => q <= t).length, h = heads[i], hw = h ? K.measure(h + "body.", 104, 600) - K.measure("body.", 104, 600) : 0, slide = Math.min(1, pr(t, F0 + 0.05, 0.2)), HL = K.layout((h || " ") + "body.", { size: 104, weight: 600, maxW: 856, lh: 1.12 });
        const bump = 1 + 0.05 * E.bump(pr(t, SENT, 0.22)); ctx.save(); ctx.translate(x, y + 60); ctx.scale(bump, bump); ctx.translate(-x, -y - 60);
        // (their dust is behind the word that moves in where they stood)
        cut.forEach((c, j) => { if (t >= c && t < c + 0.4) K.scatter(ctx, K.dots(PH[2], { i: 3 - j, n: 1 }), x, y, pr(t, c, 0.4), { color: "#46464B", dir: [40, -190], from: "all", sweep: 0.3 }); });
        if (h) K.drawText(ctx, HL, x, y, { color: col }); else K.drawText(ctx, K.layout("body.", { size: 104, weight: 600, maxW: 856, lh: 1.12 }), x, y, { color: col });
        const full = K.measure("Somebody.", 104, 600), cx = K.lerp(full, hw, E.io(slide)); if (t < SENT) { ctx.fillStyle = INK; const on = i > 0 && i < 6 ? 1 : Math.sin((t - F0) * 6.3 + 1) > -0.3 ? 1 : 0; if (on) { K.rrect(ctx, x + cx + (slide < 1 ? 6 : h ? -2 : -11), y + 4, slide < 1 || !h ? 7.8 : 5, 106, 4); ctx.fill(); } } ctx.restore();
      }
      if (only > 0) K.label(ctx, "only you can see this", x, y + (t < F0 && ed.state(t).phrase === 1 ? PH[1].h : 116) + 62, 38, 400, th.meta, "left", only * out); ctx.restore();
    }
    raven.draw(ctx, t, { alpha: 1 - E.smooth(pr(t, ping.in - 0.15, 0.4)) });
    if (t >= ping.in) {
      const k = pr(t, TURN, 0.8), s = pr(t, SEAM, 0.8), oy = E.io(pr(t, SEAM - 0.05, 0.5)); ping.head(ctx, t, { alpha: 1 - pr(t, SEAM - 0.05, 0.3) });
      if (k <= 0) ping.words(ctx, t); else {
        const a = { P: K.dots(ping.L, { i: W1.i, n: W1.n }), x: ping.tx, y: ping.ty, color: INK }, nm = { P: K.dots(name), x: ping.tx, y: ping.ty + ping.L.lh, color: "#E5B04A" }, gone = 1 - pr(t, SEAM - 0.02, 0.12), sl = E.io(pr(t, TURN + 0.2, 0.55)) * dx;
        if (k < 1) K.morph(ctx, a, nm, k, { amp: 90, sweep: 0.3 }); K.drawText(ctx, name, ping.tx, ping.ty + ping.L.lh, { color: K.mix("#E5B04A", INK, E.smooth(pr(t, SEAM - 0.3, 0.3))), alpha: E.smooth(pr(t, TURN + 0.7, 0.14)) * gone });
        const rest = " misses", rl = K.layout("misses", { size: 104, weight: 600, maxW: 856, lh: 1.12 }), hi = K.layout("Hi ghost.", { size: 104, weight: 600, maxW: 856, lh: 1.12 }), yt = K.layout("you too.", { size: 104, weight: 600, maxW: 856, lh: 1.12 }), mx = K.find(ping.L, "misses").x;
        K.drawText(ctx, rl, ping.tx + mx + sl, ping.ty + ping.L.lh, { color: INK, alpha: gone }); K.drawText(ctx, yt, ping.tx, ping.ty + ping.L.lh * 2, { color: INK, alpha: gone }); K.drawText(ctx, hi, ping.tx, ping.ty, { color: INK, alpha: 1 - pr(t, SEAM - 0.1, 0.3) });
        if (s > 0) { if (s < 1) K.morph(ctx, { P: K.dots(seamFrom), x: ping.tx, y: ping.ty + ping.L.lh, color: INK }, { P: K.dots(ask.L, { i: 0, n: n0 }), x: ping.tx, y: ping.ty, color: INK }, s, { amp: 130, sweep: 0.45 }); K.drawText(ctx, ask.L, ping.tx, ping.ty, { n: n0, color: INK, alpha: E.smooth(pr(t, SEAM + 0.7, 0.14)) }), K.caret(ctx, ask.L, ping.tx, ping.ty, n0, { solid: true, color: K.mix(ask.actor.color, INK, 0.45), alpha: pr(t, SEAM + 0.78, 0.1) }); }
      }
    }
  }
  return {
    duration, loop: true, said: lines.map((l) => [l.bot, l.L.text]), marks: { G0, SENT, TURN, SEAM },
    frame(t, ctx) { for (const l of lines) if (t >= l.in) l.step(t); K.blurred(ctx, S, t, world, cam); },
    cues() {
      const out = [{ at: 0, kind: "bed", chord: [73.42, 110, 146.83, 220], dur: G0 + 1.2, a: 0.8, r: 1.8 }, { at: G0 - 0.2, kind: "bed", chord: [58.27, 116.54, 146.83], dur: F0 - G0 + 1.2, a: 1.5, r: 1.6, gain: 0.8 }, { at: SENT, kind: "bed", chord: [65.41, 98, 164.81], dur: ping.in - SENT + 0.6, a: 0.8, r: 1 }, { at: ping.in, kind: "bed", chord: [73.42, 110, 174.61, 220], dur: TURN - ping.in + 0.8, a: 1, r: 1 }, { at: TURN, kind: "bed", chord: [58.27, 116.54, 174.61, 293.66], dur: duration - TURN, a: 0.5, r: 0.8, gain: 1.2 }];
      out.push({ at: 0.02, kind: "note", f: 293.66 }, { at: ask.in, kind: "pop", f: 293.66, gain: 0.6 }, ...ask.keys().slice(n0), { at: sock.in, kind: "pop", f: 220, gain: 0.7 }, ...sock.keys(), { at: sock.end + 0.15, kind: "note", f: 220, gain: 0.8, pan: 0.3 }, { at: G0 - 0.3, kind: "air", dur: 0.9, gain: 0.6 }, { at: G0, kind: "pop", f: 174.61, gain: 0.7 });
      let d0 = null; ed.ev.forEach((e, i) => { out.push({ at: e.t, kind: e.ins ? (e.c === " " ? "space" : "key") : "back", gain: e.ins ? 1 : 0.7 }); if (!e.ins && (i === 0 || ed.ev[i - 1].ins)) out.push({ at: e.t, kind: "dust", dur: 0.8, gain: 0.7 }); });
      out.push({ at: ed.ev.filter((e) => e.phrase === 0 && e.ins).at(-1).t + 0.12, kind: "note", f: 349.23, gain: 0.7 }, { at: ed.ev.filter((e) => e.phrase === 1 && e.ins).at(-1).t + 0.12, kind: "note", f: 293.66, gain: 0.7 });
      cut.forEach((at) => out.push({ at, kind: "back", gain: 0.8 })); put.forEach((at) => out.push({ at, kind: "key" })); out.push({ at: cut[0], kind: "dust", dur: 0.6, gain: 0.5 }, { at: SENT, kind: "thud", gain: 0.9 }, { at: SENT + 0.02, kind: "note", f: 146.83, gain: 1.1, dur: 3 });
      out.push({ at: raven.in, kind: "pop", f: 261.63, gain: 0.6 }, ...raven.keys(), { at: raven.end + 0.15, kind: "note", f: 196, gain: 0.7, pan: -0.3 }, { at: ping.in, kind: "pop", f: 440, gain: 0.8 }, ...ping.keys(), { at: ping.end + 0.12, kind: "note", f: 440, gain: 0.9, dur: 3 }, { at: TURN, kind: "dust", dur: 0.8, gain: 1 });
      [293.66, 349.23, 440, 587.33].forEach((f, i) => out.push({ at: TURN + 0.62 + i * 0.13, kind: "note", f, gain: 0.95 - i * 0.12, dur: 3, pan: -0.3 + i * 0.2 })); out.push({ at: SEAM, kind: "dust", dur: 0.8, gain: 0.9 }); return out;
    },
  };
};
