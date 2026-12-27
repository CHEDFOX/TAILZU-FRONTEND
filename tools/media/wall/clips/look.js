/* LOOK. Somebody asks you to follow a heart, and forty-five of them do it with you: wherever it goes, every eye goes. An eye cannot help going where
 * others look, so yours is on the heart, and nothing that changes slowly anywhere else is seen. Then it is gone, and they look at you. And then the wall is shown
 * as it was and as it is, turn about: another colour, other heads, an egg, a cactus, a cat, and somebody who sits among them with two eyes.
 * A hundred and twenty beats a minute. Five to a row, nine rows; the heart is only ever where there is nothing to miss. */
window.FILMS.look = (S) => {
  const { K, E, pr, lerp, clamp, PI, TAU, hash, INK, PAPER, disc, oval, rr, path, pen, track, give, step, heart, paper, note } = MIND(S), B = 0.5, BEATS = 28, duration = BEATS * B;
  const COLS = 5, ROWS = 9, CW = 216, CH = 1920 / ROWS, HR = 70, RED = "#F2432A", OUT = 1, FIRST = 2, FAST = 13, UP = 17, YOU = 19.5, SHOW = 21, DOWN = 25.2;
  const at = (i, j) => [CW * (i + 0.5), CH * (j + 0.5) + 26];
  // ---------------------------------------------------------------- colour: a slow walk round the wheel, with the light left as it is
  const ok = (L, C, h) => { const a = C * Math.cos(h * PI / 180), b = C * Math.sin(h * PI / 180), l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3, g = (v) => Math.round(255 * clamp(v <= 0.0031308 ? 12.92 * v : 1.055 * Math.max(0, v) ** (1 / 2.4) - 0.055)); return `rgb(${g(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s)},${g(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s)},${g(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)})`; };
  const GROUND = (k) => ok(lerp(0.44, 0.5, k), lerp(0.19, 0.115, k), lerp(264, 162, k)), HEADS = (k) => ok(lerp(0.81, 0.86, k), lerp(0.105, 0.155, k), lerp(2, 90, k));
  // ---------------------------------------------------------------- where the heart comes down, beat by beat, and when
  const STOPS = [[2, 2.5], [1, 2], [3, 1], [2, 5], [0, 6], [3, 7], [4, 4], [2, 2], [0, 1], [1, 5], [3, 6], [2, 3], [3, 3], [2, 5], [1, 6], [2, 7], [3, 5], [1, 3], [2, 4], [2, 4]], WHEN = [OUT]; for (let t = FIRST; WHEN.length < STOPS.length; t += t < FAST ? 1 : 0.5) WHEN.push(t);
  const top = (i, j) => { const [x, y] = at(i, j); return [x, y - HR - 40]; }, HOME = [806, 978];
  function where(b) { // { x, y, sq, big }
    if (b < OUT) { const k = pr(b, 0.55, 0.45); return { x: HOME[0], y: HOME[1], s: 1.55, sq: -0.24 * Math.sin(k * PI) + 0.05 * Math.sin(b * TAU) }; }
    if (b >= UP) { if (b < DOWN) { const [x, y] = top(...STOPS[STOPS.length - 1]), k = pr(b, UP, 1.1); return { x: lerp(x, 540, k), y: lerp(y, -420, 1 - (1 - k) ** 2), s: 1.15, sq: 0.16 }; } const k = pr(b, DOWN, 1.3), g = give(b, DOWN + 1.3, 0.36); return { x: HOME[0], y: k < 1 ? lerp(-420, HOME[1], k * k) : HOME[1], s: lerp(1.15, 1.55, k), sq: k < 1 ? 0.14 : -g }; }
    let n = 0; while (n + 1 < WHEN.length && WHEN[n + 1] <= b) n++; const t0 = WHEN[n], t1 = WHEN[n + 1] ?? UP, k = pr(b, t0, t1 - t0), [x0, y0] = n ? top(...STOPS[n]) : HOME, [x1, y1] = n + 1 < STOPS.length ? top(...STOPS[n + 1]) : [x0, y0], wait = t1 - t0 > 0.7 ? 0.24 : 0.16, q = clamp((k - wait) / (1 - wait)), far = Math.hypot(x1 - x0, y1 - y0), up = 150 + 0.22 * far;
    return { x: lerp(x0, x1, q), y: lerp(y0, y1, q) - up * 4 * q * (1 - q), s: n ? 1.15 : lerp(1.55, 1.15, q), sq: k < wait ? -0.3 * Math.sin(k / wait * PI) : 0.14 * Math.abs(1 - 2 * q), n, land: k < wait ? Math.sin(k / wait * PI) : 0 };
  }
  // ---------------------------------------------------------------- what somebody can turn into. Each is a body for one eye at (0, 0), and all are about as wide
  const horns = (c, col, s = 1) => { for (const q of [-1, 1]) { pen(c, `M${q * 28} ${-58 * s}Q${q * 32} ${-98 * s} ${q * 58} ${-100 * s}`, 11, col); disc(c, q * 60, -101 * s, 12, col); } };
  const petal = (c, n, r, a, b2, col) => { for (let i = 0; i < n; i++) { c.save(); c.rotate(i / n * TAU); oval(c, 0, -r, a, b2, 0, col); c.restore(); } };
  const BODY = {
    bot: (c, col) => { horns(c, col); disc(c, 0, 0, HR, col); },
    egg: (c) => { path(c, "M-84 -6C-96 -60 -44 -92 -4 -80C40 -98 96 -62 86 -10C104 34 62 84 14 74C-34 96 -92 56 -84 -6Z", "#FBF7EC"); disc(c, 0, 0, 52, "#F6A81C"); },
    cactus: (c) => { rr(c, -44, -96, 88, 172, 44, "#1E5B3F"); rr(c, -96, -36, 34, 74, 17, "#1E5B3F"); rr(c, -96, 8, 70, 32, 16, "#1E5B3F"); rr(c, 62, -62, 34, 84, 17, "#1E5B3F"); rr(c, 28, -8, 68, 32, 16, "#1E5B3F"); petal(c, 0, 0, 0, 0, ""); for (const [x, y] of [[-22, -70], [18, -78], [-20, 56], [22, 52]]) pen(c, `M${x} ${y}v12`, 6, "#DDE9C8"); },
    cat: (c) => { path(c, "M-70 -10L-66 -98L-22 -62H22L66 -98L70 -10Z", INK); disc(c, 0, 4, 71, INK); for (const q of [-1, 1]) for (const k of [-1, 1]) pen(c, `M${q * 60} ${30 + k * 7}L${q * 100} ${26 + k * 15}`, 5, INK); },
    flower: (c) => { petal(c, 8, 60, 27, 36, "#FBF7EC"); disc(c, 0, 0, 54, "#E9742B"); },
    donut: (c) => { disc(c, 0, 0, 80, "#C98647"); path(c, "M-70 0C-76 -46 -36 -76 4 -72C46 -74 76 -34 70 4C74 28 52 30 44 50C30 72 8 56 -8 66C-34 76 -66 40 -70 0Z", "#6B3524"); for (const [x, y, a, col] of [[-50, -26, 1, "#FBF7EC"], [-14, -58, 0.2, "#F6A81C"], [34, -52, 2, "#FBF7EC"], [58, -8, 0.8, "#F6A81C"], [-46, 26, 2.3, "#F6A81C"], [-6, 56, 0.4, "#FBF7EC"], [40, 38, 1.3, "#FBF7EC"]]) { c.save(); c.translate(x, y); c.rotate(a); rr(c, -9, -3.5, 18, 7, 4, col); c.restore(); } },
    moon: (c) => { disc(c, 0, 0, 78, "#DAD6E6"); for (const [x, y, r] of [[-54, -30, 11], [46, -50, 14], [58, 22, 9], [-40, 46, 13], [8, 64, 8]]) disc(c, x, y, r, "#B9B2CC"); },
    mushroom: (c) => { rr(c, -34, 6, 68, 78, 26, "#FBF7EC"); path(c, "M-92 22C-96 -58 -46 -94 0 -94C46 -94 96 -58 92 22C60 36 -60 36 -92 22Z", "#7A2B57"); for (const [x, y, r] of [[-62, -22, 12], [-26, -70, 11], [34, -66, 14], [66, -14, 11]]) disc(c, x, y, r, "#FBF7EC"); },
    fish: (c) => { path(c, "M56 0L104 -50V50Z", "#17364F"); oval(c, -4, 0, 82, 62, 0, "#17364F"); pen(c, "M58 -16Q44 0 58 16", 5, "#6FA8C9"); path(c, "M-14 -58L16 -92L36 -50Z", "#17364F"); },
    cloud: (c) => { for (const [x, y, r] of [[-46, 18, 42], [0, -14, 58], [48, 14, 44], [4, 28, 44]]) disc(c, x, y, r, "#FBF7EC"); },
    bulb: (c) => { disc(c, 0, -10, 70, "#FFF0A6"); path(c, "M-40 40H40L28 66H-28Z", "#FFF0A6"); rr(c, -28, 64, 56, 12, 6, "#4A4650"); rr(c, -22, 80, 44, 12, 6, "#4A4650"); },
  };
  const eye = (c, r, lx, ly, o) => { disc(c, 0, 0, r, "#FFFDF8"); if (o > 0.03) { disc(c, lx * r * 0.46, ly * r * 0.46, r * 0.5, INK); disc(c, lx * r * 0.46 - r * 0.14, ly * r * 0.46 - r * 0.16, r * 0.12, "#FFFDF8"); } };
  // somebody with two eyes, who came to look as well
  const person = (c, lx, ly, o) => { disc(c, 0, -84, 27, "#2A1B18"); path(c, "M-76 30C-88 -52 -44 -90 0 -90C44 -90 88 -52 76 30C78 66 60 74 56 40V-10H-56V40C-60 74 -78 66 -76 30Z", "#2A1B18"); rr(c, -22, 44, 44, 44, 16, "#9A5F42"); path(c, "M-84 106C-80 76 -44 70 -22 70H22C44 70 80 76 84 106Z", "#E9E3D6"); rr(c, -58, -58, 116, 124, 56, "#B87552"); path(c, "M-58 -8C-56 -44 -30 -52 -4 -52C26 -52 56 -44 58 -8C40 -14 26 -26 20 -38C2 -20 -30 -12 -58 -8Z", "#2A1B18"); for (const q of [-1, 1]) { oval(c, q * 25, 6, 17, 15 * Math.max(0.1, o), 0, "#FFFDF8"); if (o > 0.3) disc(c, q * 25 + lx * 8, 6 + ly * 6, 8.5, INK); } pen(c, "M-9 38Q0 44 9 38", 5, "#6E3A2A"); };
  // who becomes what, from when on: never where the heart is
  const TURN = {}; [["egg", 0, 0, 3], ["cactus", 4, 7, 3.5], ["moon", 4, 0, 5], ["cat", 1, 8, 5.5], ["flower", 0, 3, 7], ["donut", 4, 2, 8], ["person", 1, 4, 8.5], ["mushroom", 3, 8, 9], ["fish", 1, 0, 10], ["bulb", 4, 5, 10.5], ["cloud", 0, 7, 11.5], ["egg", 2, 6, 6], ["flower", 3, 4, 12.5], ["cat", 3, 2, 12], ["donut", 0, 5, 4.5], ["cactus", 2, 0, 12.8]].forEach(([w, i, j, b0]) => (TURN[`${i},${j}`] = [w, b0]));
  const SLOW = 4; // and each of them waits, or hurries, until the heart is as far away as it gets
  for (const [k, w] of Object.entries(TURN)) { const [i, j] = k.split(",").map(Number), [x, y] = at(i, j); let best = -1, when = w[1]; for (let t = Math.max(2.2, w[1] - 2.6); t <= Math.min(13, w[1] + 2.6); t += 0.1) { let d = 1e9; for (let u = 0.4; u < SLOW - 0.3; u += 0.1) { const h = where(t + u); d = Math.min(d, Math.hypot(h.x - x, h.y - y)); } d -= 14 * Math.abs(t - w[1]); if (d > best) { best = d; when = t; } } w[1] = when; w[2] = best; }
  const showing = (b) => (b < SHOW || b >= SHOW + 3 ? -1 : Math.floor((b - SHOW) * 2) % 2); // 0: as it was, 1: as it is
  function frame(t, c) {
    const b = (t / B) % BEATS, h = where(b), sh = showing(b), was = sh === 0 || b >= SHOW + 3, drift = was ? 0 : sh === 1 ? 1 : E.smooth(pr(b, 2.5, 13.5)), cut = b >= SHOW && b < SHOW + 3 ? give((b - SHOW) % 0.5, 0, 0.07) : 0; c.setTransform(S.u, 0, 0, S.u, 0, 0); c.globalAlpha = 1; c.fillStyle = GROUND(drift); c.fillRect(0, 0, 1080, 1920);
    const you = b >= YOU && b < SHOW + 3.6, col = HEADS(drift);
    for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
      const [x, y] = at(i, j), n = i + j * COLS, line = j === 4; let s = 1; if (line) s = b < 1.2 ? 0 : b < 6 ? E.back(pr(b, 1.35 + Math.abs(i - 2) * 0.13, 0.5), 1.8) : b < SHOW + 3 ? 1 : 1 - E.i2(pr(b, SHOW + 3.1 + 0.1 * Math.abs(i - 2), 0.3)); if (s <= 0.01) continue;
      const late = 0.02 + 0.05 * hash(n * 3.1), hb = where(Math.max(0, b - late)), ex = x, ey = y; let lx, ly; { const dx = hb.x - ex, dy = hb.y - ey, d = Math.hypot(dx, dy) || 1, m = Math.min(1, d / 120); lx = dx / d * m; ly = dy / d * m; }
      const y0 = E.o3(pr(b, YOU + 0.02 * n % 0.18, 0.2)) * (b < SHOW + 3 ? 1 : 1 - E.io(pr(b, DOWN - 0.4 + 0.1 * hash(n), 0.25))); if (b >= YOU) { lx = lerp(lx, 0, y0); ly = lerp(ly, 0.06, y0); }
      const bl = (b + hash(n * 5.7) * 5) % 5, o = b > YOU - 0.3 && b < SHOW + 3 || b < 0.4 || b > 27.6 ? 1 : bl < 0.2 ? Math.abs(1 - bl * 10) : 1, land = STOPS[h.n]?.[0] === i && STOPS[h.n]?.[1] === j ? h.land ?? 0 : 0;
      const tw = TURN[`${i},${j}`], k = !tw || was ? 0 : sh === 1 || b > 17 ? 1 : pr(b, tw[1], SLOW), bob = 5 * Math.sin(b * PI + n * 1.7) * (b > UP + 1 && b < SHOW + 3 ? 0 : 1);
      c.save(); c.translate(x, y + bob + 26 * land); c.scale(s * (1 + 0.1 * land + cut), s * (1 - 0.16 * land + cut));
      const person1 = tw?.[0] === "person"; if (k < 1) { c.save(); c.globalAlpha = 1; BODY.bot(c, col); c.restore(); } if (k > 0) { c.globalAlpha = k; if (person1) person(c, lx, ly, o); else BODY[tw[0]](c, col); c.globalAlpha = 1; }
      if (!person1 || k < 1) { if (person1) c.globalAlpha = 1 - k; const r = 37; c.save(); if (o < 1) c.scale(1, Math.max(0.08, o)); eye(c, r, lx, ly, o); c.restore(); }
      c.restore();
    }
    // the rule of the game. The heart in it is the heart
    const w = b < 3 ? 1 - pr(b, 1.05, 0.3) : b > 24 ? E.o2(pr(b, 26.5, 0.35)) : 0; if (w > 0) { c.globalAlpha = w; c.fillStyle = "#FFFDF8"; c.font = "600 142px Geist"; c.letterSpacing = "-5px"; c.textAlign = "left"; c.textBaseline = "alphabetic"; c.fillText("Follow", 246, 1026 + (1 - w) * 24); c.globalAlpha = 1; }
    const [hx, hy] = [h.x, h.y]; if (hy > -200) heart(c, hx, hy, h.s, RED, { rim: 15, rimc: "#FFFDF8", sx: 1 - h.sq * 0.7, sy: 1 + h.sq, eyes: false });
    paper(c);
  }
  function cues() {
    const q = [], a = (b, kind, o = {}) => q.push({ at: (b % BEATS) * B, kind, ...o }); a(OUT, "whoosh", { dur: 0.3, gain: 0.6 }); WHEN.slice(1).forEach((t, i) => { a(t, "pop", { f: note([5, 7, 8, 6, 9, 7, 5, 8, 10, 9, 7, 8, 6, 9, 11, 10, 12, 13, 14][i % 19]), gain: 1.1, pan: (STOPS[i + 1][0] - 2) * 0.35 }); });
    a(UP, "whoosh", { dur: 0.6, gain: 0.45 }); a(YOU, "tick", { gain: 1.2 }); a(YOU + 0.04, "tick", { gain: 1, pan: 0.5 }); a(YOU + 0.09, "tick", { gain: 0.8, pan: -0.5 }); for (let i = 0; i < 6; i++) a(SHOW + i / 2, "thud", { gain: 1.1 }); a(DOWN + 1.3, "thud", { gain: 0.9 }); a(26.6, "tick", { gain: 0.7 }); return q;
  }
  return { duration, loop: true, fps: 60, crf: 17, fx: 0.6, said: [], marks: {}, frame, cues };
};
FILMS.look.fonts = [];
