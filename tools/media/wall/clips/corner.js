/* CORNER. Everybody dances, and Wick stands in the corner. "I only came for the snacks." From the other corners: "Same." "Same." "Same." "Same."
 * "Is this the corner?" They come, one on top of another, and the room, which stands on a point, tips over. "There is no more corner." On the
 * floor there is one left. "Finally." It has room to dance, and it does. Everybody looks. "That looks fun." So they all go back, the room swings
 * the other way, and somebody has the corner to itself, and the snacks. "Finally."
 * A hundred and sixty beats a minute: a beat is 0.375 s and a bar 1.5 s, and everybody lands on one. Flat colours, one to a shot. */
window.FILMS.corner = (S) => {
  const K = WK, { E, pr, lerp, clamp } = K, PI = Math.PI, TAU = PI * 2, hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const { INK, HILL, PAPER, CLAY, SEA, hook, rows, write, bot, page, grain } = FLAT(S), GOLD = "#D9A441";
  // ---------------------------------------------------------------- when
  const B = 0.375, THINK = 0.75, SAME = [3.75, 4.5, 5.25, 6], ROOM = 6.75, IS = 7.5, PILE = 9, NOMORE = 11.25, ALONE = 13.5, FINE = 15, DANCE = 16.5, LOOK = 21, FUN = 21.75, BACK = 23.25, ALL = 24.75, AGAIN = 26.25, AH = 27, duration = 30;
  // ---------------------------------------------------------------- type, and how things give
  const say = (s, size, face = "chunk") => rows([s], size, 1, face)[0], put = (c, r, x, y, col, sx = 1, sy = 1, rot = 0) => { c.save(); c.translate(x, y); if (rot) c.rotate(rot); c.scale(sx, sy); write(c, [{ ...r, y: 0 }], -r.w / 2, 0, col); c.restore(); };
  const fit = (s, w, max = 900, face) => { const r = say(s, 100, face); return say(s, Math.min(max, 100 * w / r.w), face); };
  const give = (t, t0, a = 0.3) => (t < t0 ? 0 : a * Math.exp(-(t - t0) * 9) * Math.cos((t - t0) * 27)), pop = (t, t0, d = 0.16) => (t < t0 ? 0 : E.back(pr(t, t0, d), 2.2));
  /** A word comes at t0, a little too large, and goes at t1. */
  const word = (c, t, r, x, y, col, t0, t1 = 1e9, rot = 0) => { if (t < t0 || t > t1 + 0.14) return; const k = pop(t, t0) * (1 - E.i2(pr(t, t1, 0.14))); if (k > 0.01) put(c, r, x, y, col, k, k * (1 - give(t, t0 + 0.12, 0.2)), rot); };
  /** Up and down again in d seconds: how high, and how it looks doing it. */
  const jump = (t, t0, d, h) => { const p = (t - t0) / d; if (p <= 0 || p >= 1) { const a = p >= 1 ? Math.exp(-(t - t0 - d) * 16) * Math.cos((t - t0 - d) * 30) * 0.2 : p > -0.16 ? 0.16 * E.bump((p + 0.16) / 0.16) : 0; return { y: 0, sx: 1 + a * 0.7, sy: 1 - a }; } const v = Math.abs(1 - 2 * p); return { y: h * 4 * p * (1 - p), sx: 1 - 0.09 * v, sy: 1 + 0.13 * v }; };
  /** On and on, down on every beat (or every n of them). */
  const hops = (t, h, n = 1, at = 0) => { const per = B * n, p = (((t - at) / per) % 1 + 1) % 1, g = Math.max(0, 1 - Math.min(p, 1 - p) / 0.13), v = Math.abs(1 - 2 * p); return { y: h * 4 * p * (1 - p), sx: 1 + 0.17 * g - 0.05 * v * (1 - g), sy: 1 - 0.2 * g + 0.09 * v * (1 - g) }; };
  const poly = (c, P, col) => { c.fillStyle = col; c.beginPath(); P.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.fill(); }, box = (c, x, y, w, h, col) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
  // ---------------------------------------------------------------- who
  const act = (h, looks, seed = 3) => new K.Actor(h, looks.map((q) => (Array.isArray(q) ? q : [0, q])), seed);
  const who = { wick: act("wick", [[0, "side"], [4 + AH - duration - 0.05, "happy"], [3.65, "side"], [4.2, "you"]], 4), /* one clock, from the end of the film into its beginning: 4 is where they meet */ star: act("main.character", [[0, "you"], [1 + 0.75, "side"], [1 + 1.1, "there"], [1 + 1.5, "happy"]], 5), dance: act("main.character", ["happy"], 6) };
  const NAMES = ["tofu", "raven", "cipher", "nova", "peep", "otis", "bramble", "fern", "final.boss", "mochi", "hex", "static", "jugnu", "flint", "side.quest", "lyra", "noir", "kai"].filter((h) => K.CAST[h]);
  /** Somebody of the crowd, drawn once and used often: a shape in one flat colour, and the eyes. */
  const cut = (h, look, col, seed, open = 1) => { const cv = document.createElement("canvas"); cv.width = 420; cv.height = 420; const g = hook(cv.getContext("2d")), a = act(h, [look], seed), o = { x: 210, y: 404, size: 380 }; bot(g, a, 2.5, { ...o, col }); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = "source-in"; g.fillStyle = col; g.fillRect(0, 0, 420, 420); g.globalCompositeOperation = "source-over"; bot(g, a, 2.5, { ...o, col, eyes: true, open }); return cv; };
  const memo = new Map(), im = (i, look, col, open = 1) => { const h = NAMES[((i % NAMES.length) + NAMES.length) % NAMES.length], k = `${h}|${look}|${col}|${open}`; if (!memo.has(k)) memo.set(k, cut(h, look, col, i, open)); return memo.get(k); };
  const stamp = (c, pic, x, y, size, o = {}) => { const k = size / 380; c.save(); c.translate(x, y - (o.y ?? 0)); if (o.rot) { c.translate(0, -size * 0.45); c.rotate(o.rot); c.translate(0, size * 0.45); } c.scale((o.flip ? -1 : 1) * (o.sx ?? 1), o.sy ?? 1); c.drawImage(pic, -210 * k, -404 * k, 420 * k, 420 * k); c.restore(); };
  const live = (c, a, t, x, y, size, col, j = { y: 0, sx: 1, sy: 1 }, rot = 0, flip = false) => { c.save(); c.translate(x, y - j.y - size * 0.45); c.rotate(rot); bot(c, a, t, { x: 0, y: size * 0.45, size, col, sx: j.sx, sy: j.sy, flip }); c.restore(); };
  // ---------------------------------------------------------------- the dance floor: squares, and other ones of them are lit from every beat on (in 0.07 s, so that the loop closes)
  const tiles = (c, t, a, b, w = 180, y0 = 0, on = 0.3) => { page(c, a); const n = Math.floor(t / B + 1e-6), k = Math.ceil(1080 / w); const m = E.smooth(clamp((t / B - n) * B / 0.07, 0, 1)), lit = (x, y, i) => (hash(x * 7.3 + y * 31.7 + (((i % 80) + 80) % 80) * 3.1) < on ? 1 : 0); for (let y = 0; y0 + y * w < 1920; y++) for (let x = 0; x < k; x++) { const q = lerp(lit(x, y, n - 1), lit(x, y, n), m); if (q > 0.002) { c.globalAlpha = q; box(c, x * w, y0 + y * w, w + 0.5, w + 0.5, b); } } c.globalAlpha = 1; };
  /** The snacks. */
  function bowl(c, x, y, s, left = 1, col = PAPER) { for (let i = 0; i < 13; i++) { const a = hash(i + 3) * TAU, q = (i % 7) - 3; if (i / 13 > left) continue; c.save(); c.translate(x + q * 30 * s, y - (118 + 26 * hash(i + 9) - 5 * Math.abs(q)) * s); c.rotate(a); poly(c, [[-34 * s, 26 * s], [36 * s, 22 * s], [2 * s, -38 * s]], i % 3 ? GOLD : "#B98530"); c.restore(); } c.fillStyle = col; c.beginPath(); c.moveTo(x - 140 * s, y - 118 * s); c.lineTo(x + 140 * s, y - 118 * s); c.quadraticCurveTo(x + 128 * s, y, x + 56 * s, y); c.lineTo(x - 56 * s, y); c.quadraticCurveTo(x - 128 * s, y, x - 140 * s, y - 118 * s); c.closePath(); c.fill(); }
  /** One of them on its way from the bowl to somebody's mouth. */
  const crisp = (c, t, t0, x0, y0, x1, y1, s = 1) => { const p = pr(t, t0, B); if (t < t0 || p >= 1) return; c.save(); c.translate(lerp(x0, x1, p), lerp(y0, y1, p) - 90 * 4 * p * (1 - p)); c.rotate(p * 7); const k = s * (1 - 0.35 * E.i3(p)); poly(c, [[-34 * k, 26 * k], [36 * k, 22 * k], [2 * k, -38 * k]], GOLD); c.restore(); };
  // ---------------------------------------------------------------- one and last: the party, and the corner of it
  const DANCERS = Array.from({ length: 5 }, (_, r) => Array.from({ length: 5 }, (_, j) => ({ r, j, id: r * 5 + j, x: 540 + (j - 2) * 232 + (r % 2 ? 62 : -62), y: 1075 + r * 140, s: 262 + r * 14 }))).flat(), HUES = [INK, CLAY, PAPER, SEA, INK, PAPER, SEA];
  const T1 = [fit("I only", 900, 200), fit("came for", 900, 200), fit("the snacks.", 900, 200)], T9 = fit("Finally.", 880, 260), WX = 285, WY = 1850, CRUNCH = [1.5, 2.625, AH + 0.75 - duration, AH + 1.5 - duration];
  function party(c, t, a, looks) {
    const u = t < 15 ? t : t - duration, z = lerp(1, 1.06, E.io(pr(u, 0, SAME[0]))) * (u < 0 ? 1 : 1); tiles(c, t, GOLD, "#E0B15A", 180, 60); c.save(); c.translate(270, 1500); c.scale(z, z); c.translate(-270, -1500);
    for (const p of DANCERS) { const q = hops(t, 50 + 70 * hash(p.id), 1 + (p.id % 2)), turn = Math.floor(t / (B * 4) + hash(p.id + 40) * 4) % 4; stamp(c, im(p.id, "happy", HUES[(p.r * 3 + p.j * 2) % HUES.length]), p.x + 26 * Math.sin(t / (B * 4) * TAU + p.id), p.y, p.s, { ...q, flip: turn % 2 === 1, rot: 0.13 * Math.sin(t / (B * 2) * TAU + p.id * 2) }); }
    poly(c, [[-60, 1090], [1160, 1640], [1160, 2100], [-60, 2100]], INK); bowl(c, 760, WY + 8, 1.25); const chew = CRUNCH.reduce((s, x) => s + give(u, x + B, 0.09), 0); live(c, a, looks, WX, WY, 780, CLAY, { y: 0, sx: 1 + chew * 0.8, sy: 1 - chew }); for (const x of CRUNCH) crisp(c, u, x, 740, WY - 190, WX + 40, WY - 330, 1.5); c.restore();
  }
  const ready = [[THINK, 0], [THINK + B, 1], [THINK + 2 * B, 2]], first = (c, t) => { party(c, t, who.wick, 4 + t); for (const [t0, i] of ready) word(c, t, T1[i], 540, [276, 474, 648][i], INK, t0); };
  const last = (c, t) => { party(c, t, who.wick, 4 + t - duration); word(c, t, T9, 540, 520, INK, AH, 29.4); };
  // ---------------------------------------------------------------- two: every other corner has somebody in it
  const TS = fit("Same.", 860, 420), OTHER = [[CLAY, PAPER, 1, 1, 1], [SEA, PAPER, 5, -1, -1], [PAPER, INK, 2, 1, -1], [GOLD, INK, 8, -1, 1]]; // what colour, the word, who, which side, up or down
  function same(c, t) {
    const n = clamp(Math.floor((t - SAME[0]) / (2 * B) + 1e-6), 0, 3), t0 = SAME[n], [col, ink, id, sx, sy] = OTHER[n], e = E.back(pr(t, t0, 0.2), 1.7), x = sx > 0 ? 760 : 320; page(c, col);
    const cy = sy > 0 ? 1920 : 0; poly(c, [[540 + sx * 620, cy], [540 - sx * 620, cy], [540 + sx * 620, cy - sy * 900]], INK); c.save(); c.translate(x, cy + sy * (30 + 700 * (1 - e))); c.scale(1, sy); stamp(c, im(id, "you", [GOLD, CLAY, SEA, PAPER][n]), 0, 0, 880, { sx: 1 + give(t, t0 + 0.14, 0.05), sy: 1 - give(t, t0 + 0.14, 0.08), rot: -sx * 0.16 }); c.restore(); word(c, t, TS, 540, sy > 0 ? 760 : 1420, ink, t0, 1e9, [-0.05, 0.04, 0.05, -0.04][n]);
  }
  const STAR = cut("main.character", "happy", SEA, 5);
  // ---------------------------------------------------------------- three: the room, from the side. It stands on a point
  const FY = 1440, BIG = 226, DUST = "#A79C88", MANY = 19, SLOT = (() => { const q = []; for (let d = 0; q.length < MANY + 1; d++) for (let l = 0; l <= d && q.length <= MANY; l++) q.push([d - l, l]); return q; })().map(([k, l]) => ({ x: 132 + k * 112, y: FY - l * 132 })), COMES = Array.from({ length: MANY }, (_, i) => (i === 0 ? IS + B : PILE + (i - 1) * B / 3)), FLY = 0.42;
  const spot = (i) => 300 + 640 * ((i * 0.618 + 0.1) % 1), tipOf = (t) => { let a = 0, w = 0; for (const x of COMES) { const k = E.smooth(pr(t, x + FLY, 0.22)); a += k; w += give(t, x + FLY, 0.011); } let r = -0.18 * E.i2(a / MANY) - w; if (t > BACK) { const u = t - BACK - 0.2, k = u > 0 ? 1 - Math.exp(-u * 3.4) * Math.cos(u * 6.4) : 0; r = -0.18 * (1 - k); } return r; };
  const TI = [fit("Is this", 760, 190), fit("the corner?", 900, 190)], TN = [fit("There is", 860, 190), fit("no more", 860, 190), fit("corner.", 860, 220)], CROWD = [CLAY, INK, GOLD, INK, "#E8E2D6"];
  function room(c, t) {
    const out = t >= BACK, a = tipOf(t), z = out ? lerp(0.95, 1, E.io(pr(t, BACK + 0.2, 0.6))) : lerp(1.05, 1, E.o2(pr(t, ROOM, 0.7))) - 0.05 * E.io(pr(t, PILE, NOMORE - PILE)); page(c, PAPER); c.save(); c.translate(540, 1490); c.scale(z, z); poly(c, [[-150, 420], [0, 26], [150, 420]], INK); box(c, -700, 420, 1400, 400, INK); c.rotate(a); c.translate(-540, -1490);
    box(c, 24, 560, 36, 920, INK); box(c, 24, FY, 1032, 52, INK); const n = Math.floor(t / B + 1e-6); for (let k = 0; k < 9; k++) if (hash(k * 5.1 + (n % 80) * 2.7) < 0.42) box(c, 66 + k * 108, FY + 10, 96, 32, [CLAY, GOLD, SEA][(k + n) % 3]);
    const col = (i) => [GOLD, INK, DUST, INK][i % 4];
    stamp(c, im(4, out ? "happy" : t > COMES[0] ? "wide" : "side", CLAY), SLOT[0].x, FY + 3, BIG);
    const order = Array.from({ length: MANY }, (_, i) => i); for (const i of order) {
      const s = SLOT[i + 1], h = spot(i), t0 = COMES[i], q = hops(t, 50 + 50 * hash(i), 1 + (i % 2)); let x, y, rot = 0, sx = 1, sy = 1, look = "happy";
      if (out) { const b = BACK + 0.02 + (MANY - i) * 0.028, p = pr(t, b, 0.5); x = lerp(s.x, h, E.smooth(p)); y = lerp(s.y, FY, p) - 420 * 4 * p * (1 - p) * (0.7 + 0.5 * hash(i)); rot = TAU * E.io(p); if (p >= 1) { y = FY - q.y; sx = q.sx; sy = q.sy; } }
      else if (t < t0) { x = h; y = FY - q.y; sx = q.sx; sy = q.sy; if (i === 0 && t > IS) look = "wide"; }
      else { const p = pr(t, t0, FLY), g = give(t, t0 + FLY, 0.2), later = COMES.reduce((w, v, m) => w + (m > i && SLOT[m + 1].x <= s.x + 60 ? give(t, v + FLY, 0.05) : 0), 0); x = lerp(h, s.x, p); y = lerp(FY, s.y, p) - (260 + 120 * hash(i)) * 4 * p * (1 - p); rot = i === 0 ? 0 : -TAU * E.io(p); sx = 1 + 0.6 * (g + later); sy = 1 - g - later; look = p > 0.6 ? "wide" : "happy"; }
      stamp(c, im(i + 5, look, col(i)), x, y + 3, BIG, { rot, sx, sy, flip: hash(i + 60) < 0.5 });
    }
    // the first one to come lands in the snacks
    { const t0 = COMES[0] + FLY, g = give(t, t0, 0.25), p = pr(t, t0, 0.55); c.save(); c.translate(SLOT[1].x, FY); c.scale(1 + 0.4 * g, 1 - g); bowl(c, 0, 0, 0.5, 1, INK); c.restore(); if (p > 0 && p < 1) for (let i = 0; i < 7; i++) { c.save(); c.translate(SLOT[1].x + (i - 3) * 74 * p, FY - 70 - (190 + 110 * hash(i)) * 4 * p * (1 - p) + 60 * p); c.rotate(p * 8 + i); c.globalAlpha = 1 - E.i3(p); poly(c, [[-17, 13], [18, 11], [1, -19]], GOLD); c.restore(); } }
    // and one who has noticed nothing
    { const q = hops(t, 120, 2), slide = Math.min(0, a) * 260; stamp(c, STAR, 925 + slide * 0.4, FY + 3, BIG, { ...q, rot: 0.2 * Math.sin(t * 9) }); } c.restore();
    word(c, t, TI[0], 540, 330, INK, IS, PILE - 0.02); word(c, t, TI[1], 540, 515, INK, IS + B, PILE - 0.02); if (!out) TN.forEach((r, i) => word(c, t, r, 540, 330 + i * 196, i === 2 ? CLAY : INK, NOMORE + i * B));
  }
  // ---------------------------------------------------------------- four: the floor
  const TF = fit("Finally.", 900, 240);
  function alone(c, t) {
    const z = lerp(1, 1.75, E.io(pr(t, ALONE + 1.05, 1.7))); page(c, INK); c.save(); c.translate(540, 1240); c.scale(z, z); c.translate(-540, -1240); c.fillStyle = GOLD; c.beginPath(); c.ellipse(540, 1240, 330, 92, 0, 0, TAU); c.fill(); poly(c, [[470, -400], [610, -400], [866, 1222], [214, 1222]], "#2A2620"); c.beginPath(); c.fillStyle = GOLD; c.ellipse(540, 1240, 330, 92, 0, 0, TAU); c.fill(); live(c, who.star, 1 + t - ALONE, 540, 1262, 330, SEA, jump(t, FINE - 0.08, 0.34, 70)); c.restore(); word(c, t, TF, 540, 520, PAPER, FINE);
  }
  // it has room
  const TD = [fit("Room", 860, 400), fit("to", 500, 400), fit("dance.", 880, 400)], FLOOR = [[GOLD, "#E0B15A"], [CLAY, "#CC6A4E"], [PAPER, "#DDD3BF"], [SEA, "#4B7490"]];
  function dance(c, t) {
    const u = t - DANCE, n = Math.floor(u / B + 1e-6), f = u / B - n, half = Math.floor(u / (2 * B) + 1e-6), [a, b] = FLOOR[half % 4], me = half % 4 === 3 ? CLAY : SEA, dark = half % 4 === 3 ? PAPER : INK; tiles(c, t, a, b, 270, 30, 0.4);
    const q = hops(t, half < 3 ? 210 : 150), lean = 0.16 * Math.sin(u / (B * 2) * TAU); let x = 540, y = 1830, rot = lean, flip = n % 2 === 1, size = 1000;
    if (half < 3) { const r = TD[half], t0 = DANCE + half * 2 * B; word(c, t, r, 540, 640, dark, t0, 1e9, [-0.04, 0.05, -0.03][half]); }
    else { size = 860; if (half === 3) { rot = TAU * E.io(pr(t, DANCE + 6 * B, 2 * B)); y = 1500; } if (half === 4) { const d = E.io(pr(u, 8 * B, B * 1.0)) - E.io(pr(u, 9 * B, B * 0.9)); x = lerp(300, 780, d); y = 1500; rot = lerp(-0.35, 0.35, d); } if (half === 5) { y = 1560; } for (const [k, cl] of half === 5 ? [[2, "#B9B1A2"], [1, HILL]] : []) for (const s of [-1, 1]) live(c, who.dance, 2 + u - 0.05 * k, x + s * 230 * k * E.o3(pr(u, 10 * B, 0.3)), y - 40 * k, size * (1 - 0.16 * k), k === 1 ? "#23455B" : GOLD, hops(t - k * 0.05, 170), rot * 0.5, flip); }
    live(c, who.dance, 2 + u, x, y, size, me, q, rot, flip);
  }
  // ---------------------------------------------------------------- five: they look. It is what they came here not to do
  const strips = new Map();
  /** Said so that nobody misses it: a band right across, and it is there at once. */
  function strip(c, t, t0, t1, L, y, col = INK, ink = PAPER, w = 900, max = 270) { if (t < t0 || t > t1 + 0.12) return; const id = L.join(); if (!strips.has(id)) strips.set(id, L.map((s) => fit(s, w, max))); const R = strips.get(id), h = R.reduce((a, r) => a + r.size * 0.98, 0) + 90, k = pop(t, t0, 0.14) * (1 - E.i2(pr(t, t1, 0.12))), sq = 1 - give(t, t0 + 0.1, 0.16); c.save(); c.translate(540, y); c.scale(1, Math.max(0.001, k * sq)); box(c, -600, -h / 2, 1200, h, col); let b = -h / 2 + 45; for (const r of R) { put(c, r, 0, b + r.size * 0.85, ink); b += r.size * 0.98; } c.restore(); }
  function look(c, t) {
    const blink = (t > 21.38 && t < 21.48) || (t > 22.78 && t < 22.88), z = lerp(1.12, 1, E.o3(pr(t, LOOK, 0.5))), nod = t > 22.3 ? hops(t, 34, 1) : { y: 0 }; page(c, CLAY); c.save(); c.translate(540, 1000); c.scale(z, z); c.rotate(-0.1); c.translate(-540, -1000);
    for (let r = 0; r < 9; r++) for (let j = -1; j < 5; j++) { const id = r * 5 + j + 9; stamp(c, im(id, "wide", [INK, SEA, INK, GOLD, INK, PAPER][(r * 2 + j + 6) % 6], blink ? 0.02 : 1), 120 + j * 236 + (r % 2 ? 118 : 0), 360 + r * 236, 430, { y: nod.y * (hash(id) < 0.35 + 0.8 * pr(t, 22.3, 0.8) ? 1 : 0) }); } c.restore(); strip(c, t, FUN, BACK, ["That looks", "fun."], 940);
  }
  // ---------------------------------------------------------------- six: all of them
  function all(c, t) { page(c, INK); const z = lerp(1.15, 1, E.o2(pr(t, ALL, 1.3))); c.save(); c.translate(540, 960); c.scale(z, z); c.translate(-540, -960); for (let r = 0; r < 9; r++) for (let j = 0; j < 7; j++) { const id = r * 7 + j, h = Math.max(0, Math.sin(((t - ALL) / (B * 2) - Math.abs(j - 3) * 0.12 - r * 0.06) * TAU)), me = r === 4 && j === 3; if (me) live(c, who.dance, 9 + t - ALL, 540 - 44, 330 + r * 235, 320, SEA, { y: 150 * h, sx: 1 - 0.05 * h, sy: 1 + 0.08 * h }, 0.2 * Math.sin(t * 8)); else stamp(c, im(id, "happy", [CLAY, PAPER, GOLD, "#4B4740"][(r + j * 3) % 4]), 540 + (j - 3) * 178 + (r % 2 ? 44 : -44), 330 + r * 235, 300, { y: 130 * h, sx: 1 - 0.05 * h, sy: 1 + 0.08 * h, rot: 0.14 * Math.sin(t * 8 + id) }); } c.restore(); }
  // ---------------------------------------------------------------- the cut
  const SHOTS = [[0, first], [SAME[0], same], [ROOM, room], [ALONE, alone], [DANCE, dance], [LOOK, look], [BACK, room], [ALL, all], [AGAIN, last]];
  function frame(t, c) { t = ((t % duration) + duration) % duration; c.setTransform(S.u, 0, 0, S.u, 0, 0); c.globalAlpha = 1; let f = first; for (const [t0, g] of SHOTS) if (t >= t0 - 1e-6) f = g; c.save(); f(c, t); c.restore(); c.setTransform(S.u, 0, 0, S.u, 0, 0); c.globalAlpha = 1; c.drawImage(grain, 0, 0, 1080, 1920); }
  const said = [["wick", "I only came for the snacks."], ["raven", "Same."], ["otis", "Same."], ["cipher", "Same."], ["final.boss", "Same."], ["otis", "Is this the corner?"], ["bramble", "There is no more corner."], ["main.character", "Finally. Room to dance."], ["noir", "That looks fun."], ["wick", "Finally."]];
  /** What jumps, lands, tips over and is eaten. The notes are of the music's key, F minor. */
  function cues() {
    const P = [349.23, 415.3, 466.16, 523.25, 622.25], N = (i) => P[((i % 5) + 5) % 5] * 2 ** Math.floor(i / 5), q = [], add = (at, kind, o = {}) => q.push({ at, kind, ...o });
    ready.forEach(([t0, i]) => add(t0, "pip", { f: N(5 + [0, 2, 3][i]), gain: 0.8 })); for (const x of CRUNCH) { const at = x < 0 ? x + duration : x; add(at, "boing", { f: N(5), gain: 0.35, pan: 0.4 }); add(at + B, "crunch", { gain: 1, pan: -0.3 }); }
    SAME.forEach((t0, i) => { add(t0, "bonk", { gain: 0.9 }); add(t0, "coin", { f: N(3 + i), gain: 0.7, pan: [0.5, -0.5, 0.5, -0.5][i] }); });
    add(IS, "pip", { f: N(5) }); add(IS + B, "pip", { f: N(8) }); COMES.forEach((t0, i) => { add(t0, "boing", { f: N(i - 2), gain: i ? 0.55 : 0.9, pan: 0.5 - 0.04 * i }); add(t0 + FLY, "bonk", { gain: 0.35 + 0.02 * i, pan: -0.4 }); }); add(PILE + 0.75, "creak", { dur: NOMORE - PILE - 0.3, gain: 0.9 });
    [2, 1, 0].forEach((k, i) => add(NOMORE + i * B, "pip", { f: N([4, 3, 0][i]), gain: 1 })); add(NOMORE + 3 * B, "fall", { gain: 0.6, dur: 0.6 }); add(ALONE, "thud", { gain: 1 }); add(ALONE + 0.75, "tick", { gain: 1, pan: -0.6 }); add(ALONE + 1.1, "tick", { gain: 1, pan: 0.6 }); add(FINE, "win", { f: N(0), gain: 0.8 });
    [0, 1, 2].forEach((i) => { add(DANCE + i * 2 * B, "bonk", { gain: 1 }); add(DANCE + i * 2 * B, "coin", { f: N(5 + i), gain: 0.9 }); add(DANCE + (i * 2 + 1) * B, "boing", { f: N(i), gain: 0.6 }); }); add(DANCE + 6 * B, "zip", { f: 300, to: 1100, dur: 0.6, gain: 1.4 }); add(DANCE + 8 * B, "boing", { f: N(3), gain: 0.8, pan: -0.5 }); add(DANCE + 9 * B, "boing", { f: N(5), gain: 0.8, pan: 0.5 }); add(DANCE + 10 * B, "win", { f: N(2), gain: 0.9 });
    add(21.38, "tick", { gain: 0.9 }); add(FUN, "bonk", { gain: 1 }); add(FUN + 0.02, "pip", { f: N(2), gain: 0.9 }); add(22.78, "tick", { gain: 0.9 }); for (let i = 0; i < MANY; i++) { const b = BACK + 0.02 + (MANY - i) * 0.028; if (i % 2 === 0) add(b, "boing", { f: N(9 - Math.floor(i / 2)), gain: 0.4, pan: -0.6 + 0.06 * i }); if (i % 4 === 0) add(b + 0.5, "bonk", { gain: 0.4, pan: -0.4 + 0.05 * i }); }
    add(ALL, "win", { f: N(0), gain: 1 }); add(AH, "coin", { f: N(5), gain: 0.8 }); return q;
  }
  return { duration, loop: true, fps: 60, crf: 18, fx: 0.6, said, marks: {}, frame, cues };
};
FILMS.corner.fonts = FLAT.fonts("plain", "chunk");
