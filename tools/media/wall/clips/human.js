/* ONE OF US IS HUMAN. A lamp in a dark room, and noir has one question. Everybody answers it honestly, because bots do. One of them
 * writes the truth, takes it back letter by letter, and says what people say. That is how you find a person.
 * The lamp is the transition: it swings, overshoots, shuts, opens. The loop: "Found you." comes apart and is the first line again. */
window.FILMS.human = (S) => {
  const K = WK, { E, pr, clamp } = K, NOT_YET = "#9C9C98", ROOM = "#0A0A0A";
  const say = (bot, text, y, o) => new K.Line({ bot, text, y, ...o });
  const who = say("cipher", "One of us \nis human.", 0, { in: 9e9 });
  // ---- noir, in the dark
  const LAMP = 2.5, noir = say("noir", "Nobody move. \nHow are you.", who.bottom + 900, { in: LAMP + 0.02, go: LAMP + 0.38, cps: 19, stop: 0.72, acts: [[0, "side"], [1.5, "you"]] });
  let t = noir.end + 0.55; const sq = say("squonk", "Terrible. \nOne wet sock.", noir.bottom + 640, { in: t + 0.3, go: t + 0.62, cps: 17, stop: 0.5, acts: [[0, "you"], [0.35, "low"]] }); sq.swing = t; t = sq.end + 0.55;
  const bonk = say("bonk", "GREAT. \nSTUCK IN \nA BUCKET.", sq.bottom + 130, { size: 136, weight: 800, lh: 1.04, w: 900, in: t + 0.24, go: t + 0.5, cps: 40, stop: 0.2, acts: [[0, "type"], [0.7, "happy"]] }); bonk.swing = t; t = bonk.end + 1;
  const low = say("lowbattery", "Good, you?", bonk.bottom + 130, { in: t + 0.28, acts: [[0, "low"], [0.7, "type"], [3.3, "low"], [5.4, "type"], [6.3, "you.soft"]] }); low.swing = t;
  const ed = K.edits([{ type: "On the floor since Monday.", cps: 15, stop: 0 }, { hold: 0.9 }, { del: "all", gap: 0.06, min: 0.032 }, { hold: 0.5 }, { type: "Good, you?", cps: 24 }], { t0: t + 0.75 });
  const PH = ["On the floor \nsince Monday.", "Good, you?"].map((s) => K.layout(s, { size: 104, weight: 600, maxW: 856, lh: 1.12 })), SENT = ed.end + 0.3, WIDE = SENT + 0.6, BACK = WIDE + 1.95;
  const found = say("noir", "Found you.", low.bottom + 130, { in: BACK + 0.55, go: BACK + 0.95, cps: 13, acts: [[0, "you"], [1.4, "you.soft"]], seed: 4 }), SEAM = found.end + 1.35, duration = SEAM + 0.95;
  // ---- the camera, and the lamp (a place in the room; its radius in px of the frame)
  const box = (a, b, h) => ({ x: a.x, y: a.y, w: 856, h: (h ?? b.bottom) - a.y }), mid = (l, w) => ({ x: l.x + (w ?? Math.max(l.L.w, 420)) / 2, y: (l.y + l.bottom) / 2 });
  const home = K.focus(who.box, { fill: 900, max: 1.62, cy: 0.47 }), off = { x: found.tx - who.tx, y: found.ty - who.ty }, hum = who.word("human.");
  const one = (l, o) => { const m = mid(l), z = (o ?? {}).z ?? 1.08; return { x: m.x - (0.5 - 0.5) * 1080 / z, y: m.y + 0.5 / z * 60, z }; };
  const cam = K.camera([
    { t: 0, ...home, creep: 0.035 }, { t: LAMP - 0.12, d: 0.02, ...one(noir), creep: 0.02 }, { t: sq.swing, d: 0.95, ...one(sq), creep: 0.02 }, { t: bonk.swing, d: 0.8, ...one(bonk, { z: 1.02 }), creep: 0.01 },
    { t: low.swing, d: 0.95, ...one({ ...low, x: low.x, y: low.y, bottom: low.ty + PH[0].h, L: PH[0] }, { z: 1 }), creep: 0.014 }, { t: WIDE, d: 0.95, ...K.focus(box(sq, low), { fill: 860, max: 1, tall: 880, cx: 0.555, cy: 0.53 }), creep: 0.004 },
    { t: BACK, d: 0.8, ...K.focus(box(low, found), { fill: 860, max: 1.1, cx: 0.63, cy: 0.52 }), creep: 0.02 }, { t: SEAM, d: 0.9, ...home, x: home.x + off.x, y: home.y + off.y, creep: 0 },
  ]);
  const M = (l) => mid(l), lowM = { x: low.x + PH[0].w / 2, y: (low.y + low.ty + PH[0].h) / 2 }, R = [
    { t: 0, x: hum.CX - 60, y: hum.CY - 60, r: 1700 }, { t: 1.6, d: 0.4, x: hum.CX, y: hum.CY, r: 330, e: E.io }, { t: 2.18, d: 0.1, x: hum.CX, y: hum.CY, r: 0, e: E.i2 },
    { t: LAMP - 0.12, d: 0.001, ...M(noir), r: 0 }, { t: LAMP, d: 0.2, ...M(noir), r: 512, e: (k) => E.back(k, 2.2) },
    { t: sq.swing, d: 0.72, ...M(sq), r: 505, back: 1.5, sway: 210 }, { t: bonk.swing, d: 0.6, ...M(bonk), r: 522, back: 1.5, sway: -230 }, { t: low.swing, d: 0.72, ...lowM, r: 515, back: 1.3, sway: 190 },
    { t: WIDE, d: 0.85, x: 440, y: (sq.y + low.bottom) / 2, r: 525, e: E.io }, { t: BACK, d: 0.42, x: low.x + 300, y: (low.y + low.bottom) / 2, r: 330, e: E.io }, { t: found.in - 0.1, d: 0.6, x: low.x + 300, y: (low.y + found.bottom) / 2, r: 500, e: E.lean }, { t: SEAM, d: 0.8, x: found.tx + 300, y: found.ty + 60, r: 1700, e: E.i3 },
  ];
  const lamp = (tt) => { let p = R[0]; for (let i = 1; i < R.length && R[i].t <= tt; i++) { const q = R[i], x = pr(tt, q.t, q.d ?? 0.6), k = q.back ? E.back(E.smooth(x) * 0.35 + x * 0.65, q.back) : (q.e ?? E.io)(x); p = { x: K.lerp(p.x, q.x, k) + (q.sway ?? 0) * Math.sin(Math.PI * x) * (1 - x), y: K.lerp(p.y, q.y, k), r: Math.max(0, K.lerp(p.r, q.r, k)) }; } return p; };
  const see = (tt) => { const c = cam(tt), l = lamp(tt), p = K.toScreen(c, l.x, l.y); return { ...p, r: l.r * (1 + 0.006 * Math.sin(tt * 2.1)) }; };
  const jolt = (tt) => { const s = tt - bonk.end; return s > 0 && s < 0.4 ? Math.sin(s * 75) * 16 * (1 - s / 0.4) ** 2 : 0; };
  const probe = (tt) => { const c = cam(tt), l = see(tt), big = l.r > 1100 ? 0 : 1; return { x: c.x + big * l.x, y: c.y + big * l.y, z: c.z }; };
  const NEW = { P: K.dots(who.L), x: found.tx, y: found.ty, color: "#0A0A0A" };
  function world(ctx, tt) {
    const c = cam(tt), l = see(tt); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.fillStyle = l.r > 0 ? "#FFFFFF" : ROOM; ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height); if (l.r <= 0) return;
    K.apply(ctx, { ...c, x: c.x + jolt(tt) }, S.u); const out = 1 - E.smooth(pr(tt, SEAM - 0.05, 0.35));
    if (tt < LAMP - 0.15) { K.drawText(ctx, who.L, who.tx, who.ty, { color: "#0A0A0A" }); K.caret(ctx, who.L, who.tx, who.ty, who.L.chars.length, { solid: true, color: who.actor.color, alpha: 1 - pr(tt, 1.45, 0.12) }); }
    if (tt < sq.swing + 1.2) noir.draw(ctx, tt); // what the lamp has left is not seen again until it opens on all three
    const three = E.smooth(pr(tt, WIDE + 0.25, 0.3)) * (1 - E.smooth(pr(tt, BACK - 0.05, 0.3))); sq.draw(ctx, tt, { alpha: Math.max(three, 1 - pr(tt, bonk.swing + 0.1, 0.25)) }); bonk.draw(ctx, tt, { alpha: Math.max(three, 1 - pr(tt, low.swing + 0.1, 0.25)) });
    if (tt >= low.in) {
      ctx.save(); ctx.globalAlpha = out; const busy = 1 - pr(tt, SENT, 0.12), s = ed.state(tt), L = PH[Math.min(1, s.phrase)], sent = E.smooth(pr(tt, SENT, 0.12)), bump = 1 + 0.05 * E.bump(pr(tt, SENT, 0.22));
      low.head(ctx, tt, { note: (g, nx, ny, q) => { if (busy > 0) K.waiting(g, nx + 14, ny - 12, tt, { color: "#9B9B97", alpha: q * busy }); if (busy < 1) K.label(g, "now", nx, ny, 38, 400, "#9B9B97", "left", 1 - busy); } });
      ctx.save(); ctx.translate(low.tx, low.ty + 60); ctx.scale(bump, bump); if (s.n) K.drawText(ctx, L, 0, -60, { n: s.n, born: s.born, t: tt, color: sent > 0 ? K.mix(NOT_YET, "#0A0A0A", sent) : NOT_YET, fresh: "#D4D4D0" }); ctx.restore();
      if (tt < SENT) K.caret(ctx, L, low.tx, low.ty, s.n, { since: s.since, color: low.actor.color });
      const n = pr(tt, ed.ev[12].t, 0.4) * (1 - pr(tt, ed.ev.find((e) => !e.ins).t, 0.3)); if (n > 0) K.label(ctx, "only you can see this", low.tx, low.ty + PH[0].h + 66, 42, 400, "#7C7C78", "left", n); ctx.restore();
    }
    if (tt >= found.in) {
      const s = pr(tt, SEAM, 0.8); found.head(ctx, tt, { alpha: out });
      if (s <= 0) found.words(ctx, tt); else { if (s < 1) K.morph(ctx, { P: K.dots(found.L), x: found.tx, y: found.ty, color: "#0A0A0A" }, NEW, s, { amp: 130, sweep: 0.45 }); K.drawText(ctx, who.L, found.tx, found.ty, { color: "#0A0A0A", alpha: E.smooth(pr(tt, SEAM + 0.7, 0.14)) }); K.caret(ctx, who.L, found.tx, found.ty, who.L.chars.length, { solid: true, color: who.actor.color, alpha: pr(tt, SEAM + 0.78, 0.1) }); }
    }
    if (l.r < 1500) { const g = ctx.createRadialGradient(l.x, l.y, Math.max(0, l.r - 7), l.x, l.y, l.r + 7); g.addColorStop(0, "rgba(10,10,10,0)"); g.addColorStop(1, ROOM); ctx.setTransform(S.u, 0, 0, S.u, 0, 0); ctx.globalAlpha = 1; ctx.fillStyle = g; ctx.fillRect(0, 0, 1080, 1920); }
  }
  return {
    duration, loop: true, said: [who, noir, sq, bonk, low, found].map((l) => [l.bot, l.L.text]), marks: { LAMP, sq: sq.swing, bonk: bonk.swing, low: low.swing, SENT, BACK, SEAM },
    frame(tt, ctx) { for (const l of [noir, sq, bonk, low, found]) if (tt >= l.in) l.step(tt); K.blurred(ctx, S, tt, world, probe); },
    cues() {
      const out = [{ at: 0, kind: "bed", chord: [73.42, 110, 174.61], dur: 2.3, a: 0.3, r: 0.12 }, { at: LAMP, kind: "bed", chord: [73.42, 146.83, 220], dur: low.swing - LAMP + 0.8, a: 0.4, r: 1.2, gain: 0.8 }, { at: low.swing + 0.2, kind: "bed", chord: [58.27, 116.54, 174.61], dur: SENT - low.swing, a: 1.2, r: 0.8, gain: 0.8 }, { at: SENT, kind: "bed", chord: [65.41, 98, 155.56], dur: BACK - SENT + 0.5, a: 0.5, r: 0.8 }, { at: found.in, kind: "bed", chord: [58.27, 116.54, 174.61, 293.66], dur: duration - found.in, a: 0.8, r: 0.5, gain: 1.2 }];
      out.push({ at: 0.02, kind: "note", f: 293.66 }, { at: 1.6, kind: "air", dur: 0.5, up: false, gain: 0.7 }, { at: 2.2, kind: "thud", gain: 1 }, { at: 2.2, kind: "tick", gain: 1 }, { at: LAMP, kind: "thud", gain: 1.1 }, { at: LAMP, kind: "tick", gain: 1 }, ...noir.keys(), { at: noir.end + 0.12, kind: "note", f: 146.83, gain: 0.9 });
      [[sq, 220], [bonk, 349.23], [low, 174.61]].forEach(([l, f], i) => out.push({ at: l.swing, kind: "air", dur: 0.62, up: i % 2 === 0, gain: 0.75, pan: i % 2 ? -0.4 : 0.4 }, { at: l.in, kind: "pop", f, gain: 0.7 }, ...l.keys(l === bonk ? 1.5 : 1)));
      out.push({ at: sq.at[9] ?? sq.end, kind: "note", f: 220, gain: 0.5 }, { at: sq.end + 0.12, kind: "note", f: 207.65, gain: 0.8 }, { at: bonk.end + 0.02, kind: "sub", gain: 0.7 }, { at: bonk.end + 0.06, kind: "note", f: 349.23, gain: 0.9 });
      ed.ev.forEach((e) => out.push({ at: e.t, kind: e.ins ? (e.c === " " ? "space" : "key") : "back", gain: e.ins ? 0.95 : 0.8 })); const lastOne = ed.ev.filter((e) => e.phrase === 0 && e.ins).at(-1).t;
      out.push({ at: lastOne + 0.15, kind: "note", f: 174.61, gain: 1, dur: 3 }, { at: SENT, kind: "thud", gain: 0.8 }, { at: SENT + 0.02, kind: "note", f: 261.63, gain: 0.7 }, { at: WIDE, kind: "air", dur: 0.8, up: false, gain: 0.6 }, { at: BACK, kind: "air", dur: 0.45, gain: 0.7 }, { at: BACK + 0.4, kind: "tick", gain: 0.8 }, { at: found.in, kind: "pop", f: 146.83, gain: 0.7 }, ...found.keys(1.1));
      [293.66, 440, 587.33].forEach((f, i) => out.push({ at: found.end + 0.12 + i * 0.16, kind: "note", f, gain: 1 - i * 0.2, dur: 3, pan: -0.2 + i * 0.2 })); out.push({ at: SEAM, kind: "dust", dur: 0.8, gain: 0.9 }); return out;
    },
  };
};
