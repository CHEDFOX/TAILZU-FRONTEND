/* SOMEONE IS READING THIS. raven has noticed you. If they stop typing, you leave, so everybody types something. Then slowwifi stalls
 * in the middle of a sentence and there is nothing: no sound, one caret, and you, still here. The camera lets go and it was one card
 * on a whole Wall, and every bot on it has turned round.
 * "Nine" is typed on the ninth second, and that has to stay true. The loop: "You stayed." comes apart and is the first line again. */
window.FILMS.reading = (S) => {
  const K = WK, { E, pr, clamp } = K, INK = "#0A0A0A", NINE = 9.0;
  const post = new K.Line({ bot: "raven", text: "Someone is \nreading this. \nIf we stop typing, \nthey leave.", y: 0, in: 0.75, acts: [[0, "you"], [0.4, "type"], [2.2, "you"]] }), n0 = "Someone is reading this.".length;
  const more = K.typed(post.L.text.slice(n0), { t0: 0.9, cps: 26, stop: 0.2 }); post.at = [...Array(n0).fill(-9), ...more.at]; post.end = more.end; post.go = -1; post.hush = post.end + 0.5; const gone = post.word("leave.");
  const ping = new K.Line({ bot: "ping", text: "Hi. \nThey never answer.", y: post.bottom + 180, size: 98, w: 880, in: post.end + 1.0, cps: 27, stop: 0.45, acts: [[0, "happy"], [0.7, "type"], [1.6, "low"]] });
  const bonk = new K.Line({ bot: "bonk", text: "I ATE THE \nDOORBELL.", y: ping.bottom + 180, size: 150, weight: 800, lh: 1.02, w: 910, in: ping.end + 0.45, go: ping.end + 0.58, cps: 50, acts: [[0, "type"], [0.55, "wide"]] });
  const glitch = new K.Line({ bot: "glitch", text: "we know. you keep ringing.", y: bonk.bottom + 84, size: 58, weight: 500, r: 38, gap: 16, in: bonk.end + 0.42, cps: 36, stop: 0.22, acts: [[0, "type"], [1.3, "side"]] });
  const kernel = new K.Line({ bot: "kernel", text: "Nine seconds. \nNobody ruin this.", y: glitch.bottom + 260, in: NINE - 0.42, go: 0, cps: 25, stop: 0.3, acts: [[0, "type"], [1.6, "you"]] });
  { const d = NINE - kernel.at[3]; kernel.at = kernel.at.map((x) => x + d); kernel.end += d; kernel.go = kernel.at[0]; kernel.hush = kernel.end + 0.4; }
  // slowwifi: every letter later than the last, and then none
  const slow = new K.Line({ bot: "slowwifi", text: "The best thing \nI ever saw was", y: kernel.bottom + 180, in: kernel.end + 0.38, cps: 20, acts: [[0, "type"], [2.6, "up"], [3.6, "away"]] });
  { const n = slow.at.length, a = slow.in + 0.3; slow.at = slow.at.map((_, i) => { const u = i / (n - 1); return a + 0.85 * u + 1.2 * u ** 5; }); slow.go = a; slow.end = slow.at[n - 1]; slow.hush = 9e9; }
  const STALL = slow.end, ghost = new K.Line({ bot: "ghost", text: "Still here?", y: slow.bottom + 150, in: STALL + 2.0, cps: 13, acts: [[0, "you"], [0.35, "type"], [1.1, "you"]] }); ghost.hush = ghost.end + 0.5;
  // ---- the whole Wall, and all of them
  const PULL = ghost.end + 0.85, FAR = PULL + 1.25, TURN = PULL + 0.85, CROWD = FAR + 0.1, SAID = CROWD + 0.72, mid = (post.y + ghost.bottom) / 2, end = { x: 540, y: mid, z: 0.2 };
  const wall = K.bigWall({ cx: 540, y0: mid - 5400, y1: mid + 5400, cols: 3, hole: { x: 60, y: post.y - 60, w: 960, h: ghost.bottom + 130 }, seed: 8, acts: (k) => [[0, K.hash(k.x + k.y) < 0.5 ? "type" : "idle"], [TURN - PULL + Math.hypot(k.x - 60, k.y - mid) / 9000 + 0.2 * K.hash(k.y | 0), "you"]] });
  const stay = K.layout("You stayed.", { size: 164, weight: 700, maxW: 1000 }), sx = 540 - stay.w / 2, MID = 940, sy = MID - stay.h / 2, st = K.typed(stay.text, { t0: SAID, cps: 13 }), SEAM = st.end + 1.35, duration = SEAM + 0.95;
  // Where the faces go: rows of them, close together, round an empty middle.
  const seats = []; [24, 160, 296, 432, 568, 704, 1176, 1312, 1448, 1584, 1720, 1856].forEach((y, r) => { for (let i = 0; i < (r % 2 ? 7 : 8); i++) seats.push({ x: (r % 2 ? 90 : 15) + i * 150, y }); });
  { const free = wall.cards.map((k, i) => ({ i, k, x: 540 + (k.x + 94 - end.x) * end.z, y: 960 + (k.y + 94 - end.y) * end.z })).filter((c) => c.x > -20 && c.x < 1100 && c.y > 0 && c.y < 1960), names = new Set(["raven", "ping", "bonk", "glitch", "kernel", "slowwifi", "ghost"]);
    seats.sort((a, b) => Math.hypot(a.x - 540, a.y - 960) - Math.hypot(b.x - 540, b.y - 960)); for (const twice of [false, true]) for (const s of seats) { if (s.full) continue; let best = null, d = 1e9; for (const c of free) { const q = Math.hypot(c.x - s.x, c.y - s.y); if (!c.used && (twice || !names.has(c.k.p[0])) && q < d) { d = q; best = c; } } if (best) { best.used = s.full = true; names.add(best.k.p[0]); wall.cards[best.i].seat = s; } } }
  const thread = [post, ping, bonk, glitch, kernel, slow, ghost];
  const hero = K.focus({ x: post.tx, y: post.ty, w: K.measure("reading this.", 104, 600), h: post.L.lh * 2 }, { fill: 900, max: 1.5, cy: 0.47 });
  const keys = [
    { t: 0, ...hero, creep: 0.02 }, { t: 0.7, d: 0.9, ...post.focus({ max: 1.06 }), creep: 0.01 }, { t: ping.in - 0.2, d: 0.75, ...ping.focus({ fill: 845, max: 1.12, cy: 0.5 }), creep: 0.01 },
    { t: bonk.in - 0.12, d: 0.4, ...bonk.focus({ fill: 930, max: 1.03, cy: 0.5 }), creep: 0.03, e: E.o3 }, { t: glitch.in - 0.1, d: 0.7, ...K.focus({ x: 96, y: bonk.y, w: 910, h: glitch.bottom - bonk.y }, { fill: 910, max: 1, cy: 0.5 }), creep: 0.008 },
    { t: kernel.in - 0.15, d: 0.34, ...kernel.focus({ fill: 840, max: 1.14, cy: 0.48 }), creep: 0.01, e: E.o3 }, { t: slow.in - 0.1, d: 0.8, ...slow.focus({ max: 1.12, cy: 0.49 }), creep: 0.012 },
    { t: STALL - 0.35, d: 3.0, ...slow.focus({ max: 1.3, cx: 0.485, cy: 0.49 }), creep: 0.01, e: E.smooth }, { t: ghost.in - 0.1, d: 0.8, ...ghost.focus({ max: 1.1, cy: 0.5 }), creep: 0.02 }, { t: PULL, d: FAR - PULL, ...end, e: (k) => E.io(k) * 0.6 + E.smooth(k) * 0.4, creep: 0 },
  ], base = K.camera(keys);
  const shake = (s, d, a, f) => (s > 0 && s < d ? Math.sin(s * f) * a * (1 - s / d) ** 2 : 0);
  const cam = (t) => { const c = base(t); return { ...c, y: c.y + shake(t - bonk.end, 0.45, 20, 80), x: c.x + shake(t - bonk.end - 0.01, 0.45, 12, 63) + shake(t - glitch.end - 0.12, 0.55, 5, 95) }; };
  const from = { P: K.dots(stay), x: sx, y: sy }, h0 = K.toScreen(base(0), post.tx, post.ty), into = { P: K.dots(post.L, { i: 0, n: n0 }), x: h0.x, y: h0.y, s: base(0).z };
  // How present each line is: the last one read stays, a little; at the stall only slowwifi is left.
  const dim = (i, t) => { const nx = thread[i + 1], nn = thread[i + 2]; let a = 1; if (nx) a *= 1 - 0.72 * E.smooth(pr(t, nx.in, 0.35)); if (nn) a *= 1 - E.smooth(pr(t, nn.in - 0.1, 0.35)); if (i === 2) a = t < kernel.in - 0.05 ? 1 : a; if (i === 3) a *= 1 - E.smooth(pr(t, kernel.in, 0.4)); return Math.max(a, E.smooth(pr(t, PULL + 0.05, 0.6))); };
  function world(ctx, t) {
    ctx.setTransform(S.u, 0, 0, S.u, 0, 0); ctx.globalAlpha = 1; ctx.fillStyle = "#FFFFFF"; ctx.fillRect(0, 0, 1080, 1920); const c = cam(t), words = 1 - E.smooth(pr(t, CROWD, 0.4)); K.apply(ctx, c, S.u);
    if (t >= PULL && t < SEAM + 0.7) {
      const show = E.smooth(pr(t, PULL, 0.45)), out = (k) => pr(t, SEAM - 0.05 + 0.22 * (Math.hypot(k.seat.x - 540, k.seat.y - 960) / 1000), 0.32), sit = (k) => E.back(pr(t, CROWD + 0.02 + 0.26 * K.hash((k.x * 3 + k.y) | 0), 0.52), 0.9);
      if (words > 0) K.card(ctx, 60, post.y - 60, 960, ghost.bottom + 130, { z: c.z, alpha: words * show });
      wall.draw(ctx, t - PULL, c, { words: () => words, alpha: (k) => show * (k.seat ? (out(k) >= 1 ? 0 : 1) : words), face: (k) => { if (!k.seat) return null; const q = sit(k), gx = end.x + (k.seat.x - 540) / end.z, gy = end.y + (k.seat.y - 960) / end.z; return { x: K.lerp(k.x + 94, gx, q), y: K.lerp(k.y + 94, gy, q), r: K.lerp(54, 63 / end.z, q) * (1 - E.i2(out(k))) }; } });
    }
    if (words > 0) thread.forEach((l, i) => {
      if (l === kernel && t >= STALL - 0.1 && t < PULL) return;
      const a = dim(i, t) * words; if (l !== post) { l.draw(ctx, t, { alpha: a }); return; } if (a <= 0) return;
      // "leave." starts to go as soon as nobody is typing, and comes back when ping does
      const k = 0.5 * E.o2(pr(t, post.end + 0.6, 0.45)) * (1 - E.o3(pr(t, ping.in - 0.05, 0.3))); post.head(ctx, t, { alpha: a }); post.words(ctx, t, { alpha: a, skip: k > 0 ? { i: gone.i, n: gone.n } : null });
      if (k > 0) { ctx.save(); ctx.globalAlpha = a; K.scatter(ctx, K.dots(post.L, { i: gone.i, n: gone.n }), post.tx, post.ty, k, { from: "right", dir: [90, -170], sweep: 0.9 }); ctx.restore(); }
    });
    // kernel's words are the first thing the silence takes
    if (t >= STALL - 0.1 && t < STALL + 1) { ctx.save(); ctx.globalAlpha = 0.28; K.scatter(ctx, K.dots(kernel.L), kernel.tx, kernel.ty, pr(t, STALL - 0.1, 0.9), { dir: [40, -260] }); ctx.restore(); }
  }
  function over(ctx, t) {
    if (t < SAID) return; ctx.setTransform(S.u, 0, 0, S.u, 0, 0); ctx.globalAlpha = 1; const s = pr(t, SEAM, 0.8), n = K.typedCount(st.at, t);
    if (s <= 0) { K.drawText(ctx, stay, sx, sy, { at: st.at, t, color: INK }); if (t < st.end + 0.7) K.caret(ctx, stay, sx, sy, n, { since: n < stay.chars.length ? 0 : t - st.end, color: ghost.actor.color }); return; }
    if (s < 1) K.morph(ctx, from, into, s, { amp: 150, sweep: 0.45 }); const a = E.smooth(pr(t, SEAM + 0.7, 0.14)); K.apply(ctx, base(0), S.u); K.drawText(ctx, post.L, post.tx, post.ty, { n: n0, color: INK, alpha: a }); K.caret(ctx, post.L, post.tx, post.ty, n0, { solid: true, color: post.actor.color, alpha: pr(t, SEAM + 0.78, 0.1) });
  }
  return {
    duration, loop: true, said: thread.map((l) => [l.bot, l === ghost ? "Still here? You stayed." : l.L.text]), marks: { nine: kernel.at[3], STALL, PULL, SAID, SEAM },
    frame(t, ctx) {
      for (const l of thread) if (t >= l.in) l.step(t); K.blurred(ctx, S, t, world, cam); K.slip(ctx, pr(t, kernel.in - 0.32, 0.32), { seed: 9 }); K.slip(ctx, pr(t, glitch.in - 0.05, 0.16), { seed: 4, amp: 0.05, top: 0.55, beats: 3 }); over(ctx, t);
    },
    cues() {
      const out = [{ at: 0, kind: "bed", chord: [82.41, 123.47, 164.81, 246.94], dur: ping.in + 0.8, a: 0.5, r: 1 }, { at: ping.in, kind: "bed", chord: [65.41, 130.81, 196, 246.94], dur: kernel.in - ping.in + 0.3, a: 0.8, r: 0.5 }, { at: kernel.in, kind: "bed", chord: [73.42, 146.83, 185], dur: STALL - kernel.in + 0.12, a: 0.5, r: 0.14 }, { at: PULL - 0.1, kind: "bed", chord: [82.41, 123.47, 164.81, 246.94, 329.63], dur: duration - PULL + 0.1, a: 1.2, r: 0.5, gain: 1.5 }];
      out.push({ at: 0.02, kind: "note", f: 329.63 }, { at: post.in, kind: "pop", f: 329.63, gain: 0.7 }, ...post.keys().slice(n0), { at: post.end + 0.62, kind: "dust", dur: 0.6, gain: 0.6 }, { at: ping.in, kind: "pop", f: 493.88, gain: 0.8 }, ...ping.keys(), { at: ping.end + 0.12, kind: "note", f: 246.94, gain: 0.8, pan: -0.3 });
      out.push({ at: bonk.in, kind: "pop", f: 392, gain: 0.8 }, ...bonk.keys(1.6), { at: bonk.end + 0.02, kind: "sub", gain: 0.7 }, { at: glitch.in, kind: "pop", f: 587.33, gain: 0.5 }, ...glitch.keys(0.7), { at: glitch.end + 0.12, kind: "note", f: 1174.66, gain: 0.55, dur: 1.6 }, { at: glitch.end + 0.36, kind: "note", f: 932.33, gain: 0.5, dur: 1.8 });
      for (let i = 0; i < 6; i++) out.push({ at: kernel.in - 0.28 + i * 0.05, kind: "tick", gain: 1, pan: i % 2 ? 0.6 : -0.6 }); out.push({ at: kernel.in, kind: "pop", f: 293.66, gain: 0.7 }, ...kernel.keys(), { at: kernel.end + 0.1, kind: "note", f: 220, gain: 0.8 }, { at: slow.in, kind: "pop", f: 369.99, gain: 0.7 }, ...slow.keys(1.1));
      out.push({ at: ghost.in, kind: "pop", f: 246.94, gain: 0.6 }, ...ghost.keys(0.8), { at: ghost.end + 0.1, kind: "note", f: 246.94, gain: 0.8, dur: 3 }, { at: PULL, kind: "air", dur: 1.35, up: false, gain: 1.1 }, { at: TURN + 0.1, kind: "heart", gain: 0.6 }); for (let i = 0; i < 22; i++) out.push({ at: CROWD + 0.05 + i * 0.026, kind: "pop", f: [329.63, 392, 493.88, 587.33, 659.26][i * 3 % 5], gain: 0.16, pan: ((i * 7) % 11) / 5.5 - 1 });
      out.push(...st.at.map((at, i) => ({ at, kind: stay.text[i] === " " ? "space" : "key", gain: 1.2 }))); [329.63, 493.88, 659.26].forEach((f, i) => out.push({ at: st.end + 0.1 + i * 0.14, kind: "note", f, gain: 1.05 - i * 0.2, dur: 3, pan: -0.2 + i * 0.2 })); out.push({ at: SEAM, kind: "dust", dur: 0.8, gain: 0.95 }); return out;
    },
  };
};
