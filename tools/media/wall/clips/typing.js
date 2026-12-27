/* TYPING. Three dots, and everybody waits. They stop. They are gone. They are back. And then one of them opens an eye.
 * There are only two things in it, a pale bubble with three dark dots and what is inside a dark dot: the dark, and in it pale bubbles with three dark dots.
 * So whoever goes into one of them is, after a while, where they began. From far enough away the bubbles are the eye that has been looking.
 * A hundred and twenty beats a minute. Everything is measured in the first bubble: its middle dot is (0, 0), and the camera only ever goes there. */
window.FILMS.typing = (S) => {
  const { E, pr, lerp, clamp, PI, TAU, hash, INK, PAPER, RED, GOLD, disc, pen, track, give, step, lens, paper, note, rr } = MIND(S), B = 0.5, BEATS = 28, duration = BEATS * B;
  const BW = 860, BH = 390, GAP = 212, R = 60, HEAD = 86, N = 39, CELL = 2 * HEAD / N, Q = CELL * 0.86 / BW, ROW = CELL * 0.53; // how big a bubble is; how many go across a dot; and how much smaller those are
  const GONE = 3, BACK = 4.6, PEEK = 6.5, YOU = PEEK + 2, CAUGHT = YOU + 1.25, AGAIN = CAUGHT + 1.35, DIVE = AGAIN + 0.4, FACE = 14, SHUT = FACE + 3.4, IN = SHUT + 1;
  // ---------------------------------------------------------------- one bubble, in its own size
  const hop = (p) => { p = ((p % 1) + 1) % 1; return p < 0.46 ? Math.sin(p / 0.46 * PI) ** 1.4 : 0; };
  const shape = (c, col) => { rr(c, -BW / 2, -BH / 2, BW, BH, BH / 2, col); c.fillStyle = col; c.beginPath(); c.moveTo(-BW / 2 + 40, 40); c.quadraticCurveTo(-BW / 2 + 60, BH / 2 + 30, -BW / 2 - 22, BH / 2 + 62); c.quadraticCurveTo(-BW / 2 + 130, BH / 2 + 74, -BW / 2 + 240, BH / 2 - 40); c.closePath(); c.fill(); };
  const small = (c, col, ph, lift = 1) => { shape(c, col); for (let i = -1; i < 2; i++) disc(c, i * GAP, 18 - 62 * lift * hop(ph - (i + 1) * 0.17), R, INK); };
  // ---------------------------------------------------------------- where an eye looks, and how far it is open. i is -1, 0, 1
  const LOOK = { "-1": [[PEEK, 0.9], [YOU - 0.1, 0.9], [YOU, 0, E.o3]], 1: [[PEEK, -0.9], [YOU - 0.1, -0.9], [YOU, 0, E.o3]], 0: [[PEEK + 1, -0.95], [PEEK + 1.4, -0.95], [PEEK + 1.5, 0.95, E.o3], [YOU - 0.1, 0.95], [YOU, 0, E.o3], [FACE + 0.4, 0], [FACE + 0.75, -0.72, E.io], [FACE + 1.5, -0.72], [FACE + 1.85, 0.72, E.io], [FACE + 2.6, 0.72], [FACE + 2.95, 0, E.io]] };
  const UPS = [[FACE + 0.4, 0], [FACE + 0.75, 0.3, E.io], [FACE + 1.5, 0.3], [FACE + 1.85, -0.25, E.io], [FACE + 2.6, -0.25], [FACE + 2.95, 0, E.io]];
  const lid = (b, i) => { const up = i === -1 ? PEEK : i === 1 ? PEEK + 0.5 : PEEK + 1, once = track(b, [[up, 0], [up + 0.22, 1, E.o3], [CAUGHT, 1], [CAUGHT + 0.1, 0]]); if (i || b < AGAIN) return once; return track(b, [[AGAIN, 0], [AGAIN + 0.25, 1, E.o3], [SHUT, 1], [SHUT + 0.12, 0, E.i2], [SHUT + 0.5, 0], [SHUT + 0.72, 1, E.o2]]); };
  // ---------------------------------------------------------------- a dot that is somebody
  const PIL = 0.25, IRIS = 0.5, WHITE = 0.8;
  function one(c, b, i, z, soft) {
    const o = lid(b, i), wake = i || b < AGAIN ? track(b, [[(i === -1 ? PEEK : i === 1 ? PEEK + 0.5 : PEEK + 1), 0], [(i === -1 ? PEEK : i === 1 ? PEEK + 0.5 : PEEK + 1) + 0.3, 1, (k) => E.back(k, 2.4)], [CAUGHT, 1], [CAUGHT + 0.16, 0, E.o2]]) : track(b, [[AGAIN, 0], [AGAIN + 0.3, 1, (k) => E.back(k, 2.4)]]);
    const ph = b < GONE ? b / 2 : b < PEEK ? (b - BACK) / 1 : b > CAUGHT + 0.2 && b < AGAIN ? (b - CAUGHT - 0.2) / 1 : -0.1, h = b >= PEEK && b < CAUGHT + 0.2 || b >= AGAIN ? 0 : b > GONE - 0.55 && b < GONE ? 0 : hop(ph - (i + 1) * 0.17), r = lerp(R, HEAD, wake), x = i * GAP * (1 + 0.05 * clamp(wake)), y = lerp(18 - 62 * h, 0, clamp(wake));
    c.save(); c.translate(x, y); const lx = track(b, LOOK[i]), ly = i ? 0 : track(b, UPS);
    if (wake > 0.02) for (const q of [-1, 1]) { const w = q * r * (0.42 + 0.04 * Math.sin(b * 9 + i)), tx = q * r * 0.86 + lx * 5, ty = -r * (0.8 + 0.72 * wake); pen(c, `M${w} ${-r * 0.8}Q${w * 1.15} ${ty} ${tx} ${ty}`, r * 0.13, INK); disc(c, tx, ty, r * 0.15, INK); }
    disc(c, 0, 0, r, INK); if (o > 0.01 && soft > 0) { c.globalAlpha = soft; c.beginPath(); lens(c, r * WHITE, o); c.save(); c.clip(); disc(c, 0, 0, r * WHITE, PAPER); disc(c, lx * r * 0.27, -ly * r * 0.27, r * IRIS, RED); disc(c, lx * r * 0.29, -ly * r * 0.29, r * PIL, INK); c.restore(); c.globalAlpha = 1; }
    c.restore();
  }
  // ---------------------------------------------------------------- the same eye, made of everybody who is typing
  const CELLS = []; for (let j = -46; j <= 46; j++) for (let i = -24; i <= 24; i++) { const x = (i + (j & 1 ? 0.5 : 0)) * CELL, y = j * ROW, d = Math.hypot(x, y) / HEAD; if (d < WHITE + 0.03) CELLS.push({ x, y, u: x / HEAD, v: y / HEAD, d, n: hash(i * 7.3 + j * 13.7), me: !i && !j }); }
  function many(c, b, z, a) {
    const o = lid(b, 0), lx = track(b, LOOK[0]) * 0.28, ly = -track(b, UPS) * 0.28, r = WHITE, w = r * lerp(1.03, 1.75, o ** 4), top = 2 * lerp(1, 1.18, o) * r * o, vx = 560 / z, vy = 990 / z;
    for (const q of CELLS) {
      if (q.me || Math.abs(q.x) > vx + CELL || Math.abs(q.y) > vy + CELL) continue; const k = q.u / w, half = top * 0.5 * (1 - k * k), y0 = 0.2 * r * (1 - o); let s = step(half - Math.abs(q.v - y0), -0.012, 0.035) * step(r - q.d, -0.01, 0.03); if (s <= 0) continue;
      const e = Math.hypot(q.u - lx, q.v - ly), wave = Math.sin(e * 17 - b * PI), hole = step(e, PIL - 0.01, PIL + 0.035), iris = 1 - step(e, IRIS - 0.012, IRIS + 0.012); let col = PAPER;
      if (iris > 0.5) { col = e < PIL + 0.085 + 0.04 * q.n ? GOLD : RED; s *= hole * (0.96 + 0.12 * wave); } else s *= (0.97 + 0.08 * wave) * (1 - 0.42 * step(q.v, -0.35, -0.8)) * step(e, IRIS + 0.005, IRIS + 0.05);
      if (s < 0.06) continue; const px = CELL * z; c.save(); c.translate(q.x, q.y); c.scale(Q * s, Q * s); c.globalAlpha = a; if (px < 13) { rr(c, -BW / 2, -BH / 2, BW, BH, BH / 2, col); } else small(c, col, b / 2 + 0.4 - e * 1.35, 1); c.restore();
    }
    c.globalAlpha = 1;
  }
  // ---------------------------------------------------------------- how near we are: the whole way is 1 / Q
  const ZZ = Math.log(1 / Q), Z = (b) => Math.exp(track(b, [[0, 0], [GONE, 0.05, (k) => k], [BACK, 0], [PEEK, 0.05, (k) => k], [CAUGHT, 0.16, E.io], [DIVE, 0.12], [FACE, Math.log(6), (k) => (k < 0.5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2)], [IN, Math.log(7.2), (k) => k], [IN + 3.9, Math.log(27), (k) => k * k * (1.5 - 0.5 * k)], [BEATS, ZZ, (k) => 1 - (1 - k) ** 2.6]]));
  function frame(t, c) {
    const b = (t / B) % BEATS, z = Z(b), soft = 1 - step(Math.log(z), Math.log(3.1), Math.log(4.9)), here = step(Math.log(z), Math.log(2.3), Math.log(3.5)); c.setTransform(S.u, 0, 0, S.u, 0, 0); c.fillStyle = INK; c.fillRect(0, 0, 1080, 1920); c.save(); c.translate(540, 930);
    const kick = b > PEEK && b < CAUGHT + 1 ? [PEEK, PEEK + 0.5, PEEK + 1, YOU].reduce((a, x) => a + give(b, x, 0.012), 0) : 0; c.scale(z * (1 + kick), z * (1 + kick)); 
    if (b < SHUT + 0.12) { // the first bubble. When the eye shuts, the light is out, and it does not come back
      const s = b < GONE ? track(b, [[GONE - 0.3, 1], [GONE - 0.14, 1.06, E.o2], [GONE, 0, E.i2]]) : b < BACK ? 0 : E.back(pr(b, BACK, 0.4), 2); if (s > 0.004) { c.save(); if (s < 1 || b < 7) { c.translate(-BW / 2 * (1 - s), BH / 2 * (1 - s)); c.scale(s, s); } shape(c, PAPER); for (const i of [-1, 1, 0]) one(c, b, i, z, soft); c.restore(); }
    }
    if (z > 2.3) many(c, b, z, here);
    if (z > 2.3) { c.save(); c.scale(Q, Q); c.globalAlpha = here; const far = b < IN ? step(lid(b, 0), 0.05, 0.4) : 1; if (far > 0) { c.scale(far, far); small(c, PAPER, b / 2); } c.restore(); }
    c.restore(); paper(c);
  }
  function cues() {
    const q = [], a = (b, kind, o = {}) => q.push({ at: (b % BEATS) * B, kind, ...o }), dots = (b0, per, n, g = 1) => { for (let k = 0; k < n; k++) for (let i = 0; i < 3; i++) a(b0 + (k + i * 0.17 + 0.2) * per, "pop", { f: note(5 + i), gain: 0.75 * g, pan: (i - 1) * 0.35 }); };
    dots(0, 2, 1); a(2.4, "pop", { f: note(5), gain: 0.75, pan: -0.35 }); a(GONE - 0.1, "zip", { f: 520, to: 180, dur: 0.12, gain: 0.8 }); a(BACK, "pop", { f: note(3), gain: 1.1 }); dots(BACK, 1, 2, 1.1);
    [PEEK, PEEK + 0.5, PEEK + 1].forEach((x, i) => a(x, "pop", { f: note([7, 9, 5][i]), gain: 1.2, pan: [-0.5, 0.5, 0][i] })); a(PEEK + 1.45, "tick", { gain: 0.8 }); a(YOU, "thud", { gain: 0.9 }); a(CAUGHT, "tick", { gain: 1 }); dots(CAUGHT + 0.2, 1, 1); a(AGAIN, "pop", { f: note(5), gain: 1.2 });
    a(DIVE + 0.2, "whoosh", { dur: 1.5, gain: 0.5 }); a(FACE + 0.4, "whoosh", { dur: 0.4, gain: 0.5 }); a(FACE + 1.5, "whoosh", { dur: 0.4, gain: 0.5 }); a(SHUT + 0.1, "thud", { gain: 1 }); a(SHUT + 0.5, "tick", { gain: 0.8 }); a(IN + 0.6, "whoosh", { dur: 1.8, gain: 0.45 }); dots(24, 2, 2, 0.7); return q;
  }
  return { duration, loop: true, fps: 60, crf: 17, fx: 0.6, said: [], marks: {}, frame, cues };
};
FILMS.typing.fonts = [];
