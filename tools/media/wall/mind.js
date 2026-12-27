/* What `not`, `look` and `typing` have in common: a few plain shapes, the app's bots in one flat colour, and a person's finger. const { who, heart, finger, ... } = MIND(S). */
window.MIND = (S) => {
  const K = WK, { E, pr, lerp, clamp } = K, PI = Math.PI, TAU = PI * 2, { hook, bot, disc, grain } = FLAT(S), hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const INK = "#16151B", PAPER = "#F3EEE4", RED = "#E8472B", BLUE = "#2C57D2", GOLD = "#F0B02E", GREEN = "#2E9A6B", PINK = "#F08FB0", LILAC = "#8C6BD1", TEAL = "#35AEBE", ALL = [BLUE, GOLD, GREEN, PINK, LILAC, TEAL], SKIN = "#B98262", SKIND = "#8E5B43", NAIL = "#E6C6AF";
  const rr = (c, x, y, w, h, r, col) => { if (w <= 0 || h <= 0) return; c.fillStyle = col; c.beginPath(); c.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2)); c.fill(); }, path = (c, d, col) => { c.fillStyle = col; c.fill(new Path2D(d)); }, pen = (c, d, w, col) => { c.strokeStyle = col; c.lineWidth = w; c.lineCap = "round"; c.lineJoin = "round"; c.stroke(new Path2D(d)); }, oval = (c, x, y, a, b, r, col) => { c.fillStyle = col; c.beginPath(); c.ellipse(x, y, a, b, r, 0, TAU); c.fill(); };
  const sheet = (w, h, f) => { const cv = document.createElement("canvas"); cv.width = Math.ceil(w); cv.height = Math.ceil(h); f(cv.getContext("2d")); return cv; };
  /** Where something is at beat b: [[beat, value, how it gets there], ...]. */
  const track = (b, k) => { if (b <= k[0][0]) return k[0][1]; for (let i = 1; i < k.length; i++) if (b < k[i][0]) return lerp(k[i - 1][1], k[i][1], (k[i][2] ?? E.io)(pr(b, k[i - 1][0], k[i][0] - k[i - 1][0]))); return k[k.length - 1][1]; }, lin = (k) => k;
  const give = (b, b0, a = 0.3) => (b < b0 ? 0 : a * Math.exp(-(b - b0) * 4.5) * Math.cos((b - b0) * 13.5)), pop = (b, b0, d = 0.4) => (b < b0 ? 0 : E.back(pr(b, b0, d), 2)), step = (x, a, z) => { const k = clamp((x - a) / (z - a)); return k * k * (3 - 2 * k); };
  // the app's own bot in one flat colour, standing with the feet at (x, y); run: where in a stride it is, in turns; ex, ey: where it looks
  const pics = new Map(), im = (look, col, o = {}) => {
    const n = o.run === undefined ? -1 : ((Math.floor(o.run * 10) % 10) + 10) % 10, k = [look, col, n, o.ex ?? 0, o.ey ?? 0, o.open ?? 1].join("|"); if (!pics.has(k)) pics.set(k, sheet(460, 520, (g) => {
      hook(g); const a = new K.Actor("wick", [[0, look]], 5); a.to(2.5); const j = a.b, hx = j.x[2]; if (o.ex || o.ey) { j.ew = o.ex * j.rH * 0.42; j.eu = (o.ey ?? 0) * j.rH * 0.42; }
      if (n >= 0) { const q = n / 10 * TAU, up = 3.4 * Math.abs(Math.sin(q)); [3, 4].forEach((f, i) => { const w = q + i * PI; j.x[f] = hx + Math.cos(w) * 18; j.y[f] = Math.min(125.5, 122 - Math.max(0, Math.sin(w)) * 16); }); for (let i = 0; i < 13; i++) if (i !== 3 && i !== 4) j.y[i] -= up; }
      bot(g, a, 2.5, { x: 230, y: 504, size: 380, col, open: o.open ?? 1 }); })); return pics.get(k);
  };
  const who = (c, look, col, x, y, size, o = {}) => { const k = size / 380; c.save(); c.translate(x, y - (o.y ?? 0)); if (o.rot) { c.translate(0, -size * 0.45); c.rotate(o.rot); c.translate(0, size * 0.45); } c.scale((o.flip ? -1 : 1) * (o.sx ?? 1), o.sy ?? 1); c.drawImage(im(look, col, o), -230 * k, -504 * k, 460 * k, 520 * k); c.restore(); };
  const HEART = "M0 40C-30 20 -52 2 -48 -20C-45 -42 -16 -44 0 -22C16 -44 45 -42 48 -20C52 2 30 20 0 40Z", heart = (c, x, y, s, col, o = {}) => { c.save(); c.translate(x, y); if (o.rot) c.rotate(o.rot); c.scale(s * (o.sx ?? 1), s * (o.sy ?? 1)); if (o.rim) pen(c, HEART, o.rim, o.rimc ?? PAPER); path(c, HEART, col); if (o.eyes) for (const k of [-1, 1]) disc(c, k * 15, -5, 7, PAPER); c.restore(); };
  // a person's finger. Its tip is at (x, y), and the hand is a long way off along a
  const UP = "M0 0C0 -60 40 -98 122 -106C240 -118 330 -100 430 -110C540 -128 660 -118 2300 -176", FINGER = new Path2D(`${UP}V210C660 128 540 134 430 116C330 102 250 126 132 112C30 100 -4 52 0 0Z`), UNDER = new Path2D("M4 26C30 72 90 84 150 78C260 70 330 58 430 70C540 88 660 78 2300 120V260H-20Z"), NAILP = "M36 -66C92 -86 158 -74 172 -20C160 34 96 48 40 26C24 0 22 -42 36 -66Z";
  const finger = (c, x, y, o = {}) => {
    c.save(); c.translate(x, y); c.rotate(o.a ?? 0.42); const s = o.s ?? 1; c.scale(s, s); if (o.shade) { c.save(); c.globalAlpha *= 0.15; c.translate(30, 46); c.fillStyle = INK; c.fill(FINGER); c.restore(); }
    c.fillStyle = SKIN; c.fill(FINGER); c.save(); c.clip(FINGER); c.fillStyle = SKIND; c.fill(UNDER); c.restore(); path(c, NAILP, NAIL); c.save(); c.clip(new Path2D(NAILP)); oval(c, 172, -20, 34, 40, 0, "#F0DACA"); pen(c, "M36 -66C22 -42 24 0 40 26", 17, "#F6EADF"); c.restore(); for (const [q, l] of [[432, 44], [466, 64], [500, 44]]) pen(c, `M${q} ${-24 - l / 2}Q${q + 13} -24 ${q} ${-24 + l / 2}`, 7, SKIND); c.restore();
  };
  /** The outline of an open eye around (0, 0), a circle of radius r with lids; open from 0 to 1. */
  const lens = (c, r, open) => { const y = 0.2 * r * (1 - open), w = r * lerp(1.03, 1.75, open ** 4), up = 2 * lerp(1, 1.18, open) * r * open; c.moveTo(-w, y); c.quadraticCurveTo(0, y - up, w, y); c.quadraticCurveTo(0, y + up, -w, y); };
  const paper = (c) => { c.setTransform(S.u, 0, 0, S.u, 0, 0); c.globalAlpha = 1; c.drawImage(grain, 0, 0, 1080, 1920); };
  const N0 = [329.63, 392, 440, 493.88, 587.33], note = (i) => N0[((i % 5) + 5) % 5] * 2 ** Math.floor(i / 5); // E minor, five notes of it
  return { K, E, pr, lerp, clamp, PI, TAU, hash, INK, PAPER, RED, BLUE, GOLD, GREEN, PINK, LILAC, TEAL, ALL, SKIN, SKIND, rr, path, pen, oval, disc, sheet, track, lin, give, pop, step, who, heart, HEART, finger, lens, paper, note };
};
