/* SNAG. A feed goes by, all of it still loading, and one letter in it is not grey. "Nobody move. I have the letter e." And it is true: every e in the
 * post lets go and flies into the one snag is holding. The camera goes in through the hole of that letter, and from there on nobody has an e.
 * snag runs along the thread with it, and the answers load on either side: "Giv_ it back." "I n_v_r us_d it anyway." "My nam_ was p__p." Down the long
 * part of the thread, past everybody who has something to say. One bot says "Sorry.", which has no e in it. "With f__ling." And then they are all there,
 * and only their eyes can be seen. At the end the day is summed up on a card, with six holes in it; and the e comes back, one at a time.
 * Drawn as `life` is, and simpler: ink, paper and clay, one face of type for everybody and one for snag, colour for a friend. On the beat, two of them to a second. */
window.FILMS.snag = (S) => {
  const K = WK, { E, pr, lerp, clamp } = K, PI = Math.PI, TAU = PI * 2, log = (a, b, k) => Math.exp(lerp(Math.log(a), Math.log(b), k)), hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const { INK, PAPER, CLAY, SEA, hook, setFont, rows, bot, disc, page, grain, HEAD } = FLAT(S), GREY = "#D2CABA", DARK = "#38342F", DIM = "#6E685E";
  // ---------------------------------------------------------------- when
  const BIG = 2, BACK = 2.5, FOCUS = 3, SAY = [3, 3.5, 4], TAKE = 5, DIVE = 6.1, IN = 7, L = [7, 9, 11, 13], LAND = 15, SORRY = 15.1, FEEL = 16, ALL = 17, CARD = 19, GIVE = 20.75, OUT = 24.5, duration = 25;
  // ---------------------------------------------------------------- drawing: soft (out of focus), bars that are words before they are read, and the hole an e leaves
  const canvas = (h) => { const cv = document.createElement("canvas"); cv.width = Math.round(1080 * S.u); cv.height = Math.round(h * S.u); return hook(cv.getContext("2d")); }, PAD = 90, long = canvas(1920 + PAD * 2), pane = canvas(1920), shot = canvas(1920), two = [canvas(1920 + PAD * 2), canvas(1920 + PAD * 2)];
  /** A picture that moved by px while the shutter was open. It is laid over itself half as far apart each time, so the paper keeps its colour. Returns the canvas and how far up to draw it. */
  const smear = (cv, px) => { const far = px * S.u, n = far < 1 ? 0 : Math.min(6, Math.ceil(Math.log2(far / 1.2))); let src = cv, off = 0; for (let i = 0; i < n; i++) { const d = Math.max(1, Math.round(far / 2 ** (i + 1))), q = two[i % 2]; q.setTransform(1, 0, 0, 1, 0, 0); q.globalAlpha = 1; q.clearRect(0, 0, q.canvas.width, q.canvas.height); q.drawImage(src, 0, 0); q.globalAlpha = 0.5; q.globalCompositeOperation = "source-atop"; q.drawImage(src, 0, d); q.globalCompositeOperation = "source-over"; q.globalAlpha = 1; src = q.canvas; off += d; } return [src, off / 2 / S.u]; };
  const bar = (c, x, y, w, h, col) => { if (w <= 0.5) return; c.fillStyle = col; c.beginPath(); c.roundRect(x, y, w, h, Math.min(h, w) / 2); c.fill(); }, box = (c, x, y, w, h, r, col) => { c.fillStyle = col; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); };
  /** What draw(ctx) draws, out of focus by px, and as much of it there as alpha says. */
  const soft = (c, px, draw, alpha = 1) => { if (px < 0.4 && alpha > 0.995) return draw(c); pane.setTransform(S.u, 0, 0, S.u, 0, 0); pane.clearRect(0, 0, 1080, 1920); const m = c.getTransform(); draw(pane); c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = alpha; c.filter = px < 0.4 ? "none" : `blur(${(px * S.u).toFixed(2)}px)`; c.drawImage(pane.canvas, 0, 0); c.restore(); c.setTransform(m); };
  const isE = (ch) => ch === "e" || ch === "E", ends = (r, i) => (i + 1 < r.s.length ? r.x[i + 1] : r.w), slot = (c, x, y, w, size, col) => bar(c, x + w * 0.06, y + size * 0.03, w * 0.88, size * 0.075, col);
  /** Letters a to b of a line of type at (x, y). hole(n): the n-th e of the line is there (1) or it is not (0); left out, nothing is missing. */
  function glyphs(c, r, x, y, a, b, fg, o = {}) {
    setFont(c, r.size, r.face, r.weight); if (!o.hole) { c.fillStyle = fg; c.fillText(r.s.slice(a, b), x + r.x[a], y); return; }
    let n = [...r.s.slice(0, a)].filter(isE).length; for (let i = a; i < b; i++) { if (isE(r.s[i])) { const k = o.hole(n++); if (k < 1) slot(c, x + r.x[i], y, ends(r, i) - r.x[i], r.size, o.slot ?? CLAY); else { c.fillStyle = o.back ?? fg; c.fillText(r.s[i], x + r.x[i], y); } } else { c.fillStyle = fg; c.fillText(r.s[i], x + r.x[i], y); } }
  }
  const wordsOf = (r) => [...r.s.matchAll(/\S+/g)].map((m) => ({ a: m.index, b: m.index + m[0].length, x: r.x[m.index], w: ends(r, m.index + m[0].length - 1) - r.x[m.index] })), GONE = () => 0;
  /** Lines that are grey bars until t0, and then words: the bar runs out to the right and leaves the word behind it. */
  function load(c, R, x, y, fg, grey, t, t0, o = {}) {
    let j = 0; for (const r of R) { const X = o.right ? x - r.w : x, Y = y + r.y, h = r.size * 0.46; for (const w of wordsOf(r)) { const k = E.io(pr(t, t0 + 0.075 * j++, 0.3)), wx = X + w.x; if (k < 1) bar(c, wx + w.w * k, Y - r.size * 0.53, w.w * (1 - k), h, grey); if (k <= 0) continue; if (k < 1) { c.save(); c.beginPath(); c.rect(wx - 30, Y - r.size * 1.3, w.w * k + 30, r.size * 1.9); c.clip(); } glyphs(c, r, X, Y, w.a, w.b, fg, o); if (k < 1) c.restore(); } }
  }
  /** Lines typed while you watch: what is not there yet is a bar, and the caret is where they are. */
  function typedOver(c, R, x, y, fg, grey, t, t0, cps, o = {}) {
    let left = Math.floor((t - t0) * cps); const all = R.reduce((n, r) => n + r.s.length, 0), done = left >= all; for (const r of R) { const n = clamp(left, 0, r.s.length), X = o.right ? x - r.w : x, Y = y + r.y; for (const w of wordsOf(r)) if (w.a >= n) bar(c, X + w.x, Y - r.size * 0.53, w.w, r.size * 0.46, grey); if (n > 0) glyphs(c, r, X, Y, 0, n, fg, o); if (!done && left >= 0 && left < r.s.length) { c.fillStyle = CLAY; c.fillRect(X + (n ? ends(r, n - 1) : 0) + r.size * 0.03, Y - r.size * 0.74, r.size * 0.07, r.size * 0.88); } left -= r.s.length; }
  }
  // ---------------------------------------------------------------- the letter: fat, round, and with a hole in it the camera can go through
  const EW = 0.526, HOLE = { x: 0.2725, y: -0.329 }, bigE = (c, x, y, size, col = CLAY) => { c.font = `400 ${size}px Bagel`; c.letterSpacing = "0px"; c.textBaseline = "alphabetic"; c.textAlign = "left"; c.fillStyle = col; c.fillText("e", x, y); };
  /** Somebody's head in a disc, feelers over the edge. */
  const face = (c, a, t, x, y, r, col = INK, ground = PAPER, flip = false) => { disc(c, x, y, r, ground); a.to(t); const size = r * 0.6 / HEAD; c.save(); c.beginPath(); c.rect(x - r * 2, y - r * 2.4, r * 4, r * 2.4); c.arc(x, y, r, 0, PI); c.clip(); bot(c, a, t, { x, y: y + (128 - a.b.y[0]) / 128 * size + r * 0.12, size, col, flip }); c.restore(); };
  const act = (h, look, seed = 3) => new K.Actor(h, [[0, "idle"], [0.4, look]], seed);
  // ---------------------------------------------------------------- the feed. It is pushed on by a thumb, once a beat; and once too far
  const ease = (x) => (x <= 0 ? 0 : 1 - (1 + 11 * x) * Math.exp(-11 * x)), PUSH = [[-0.5, 2150], [0, 1080], [0.5, 1080], [1, 1080], [1.5, 1080], [BIG, 1560]], OVER = 660, gone = (t) => PUSH.reduce((s, [at, d]) => s + d * ease(t - at), 0) - OVER * E.io(pr(t, BACK, 0.5));
  const X0 = 108, HERO_Y = 560, heroAt = PUSH.reduce((s, p) => s + p[1], 0) - OVER - 1920 + HERO_Y, topOf = (p, t) => 1920 - gone(t) + p.y, posts = (() => {
    const say = { 2: ["noodle", ["Is it", "lunch yet?"]], 5: ["lonesock", ["My sock has", "opinions."]], 8: ["swampy", ["Do fish get", "thirsty?"]] }, P = [];
    for (let i = 0; i < 10; i++) { const s = say[i], n = 2 + (i % 2); P.push({ i, who: s && act(s[0], "you", i), R: s && rows(s[1], 128, 1.06, "serif"), n, h: s ? 470 : 190 + n * 74 }); }
    const sum = P.reduce((s, p) => s + p.h, 0), more = (heroAt - 60 - sum) / P.length; let y = 60; for (const p of P) { p.y = y; p.h += more; y += p.h; }
    for (const p of P) if (p.R) { p.t0 = -0.5; while (topOf(p, p.t0) > 1560 && p.t0 < 3) p.t0 += 1 / 60; p.t0 += 0.03; } const hero = { y: heroAt, h: 890, hero: true }; P.push(hero); y = heroAt + hero.h; for (let i = 11; i < 17; i++) { const n = 2 + (i % 2), h = 190 + n * 74 + Math.max(0, more); P.push({ i, n, h, y }); y += h; } return P;
  })(), hero = posts.find((p) => p.hero);
  function post(c, p, y, t) {
    if (p.who) face(c, p.who, 1 + t, X0 + 52, y + 74, 52, INK, GREY); else disc(c, X0 + 52, y + 74, 52, GREY); bar(c, X0 + 132, y + 58, 200 + 110 * hash(p.i + 9), 30, GREY);
    const b = y + 172; if (p.R) typedOver(c, p.R, X0, b + p.R[0].size * 0.78, INK, GREY, t, p.t0, 34); else for (let k = 0; k < p.n; k++) bar(c, X0, b + k * 74, k === p.n - 1 ? 380 + 260 * hash(p.i * 7 + k) : 864, 40, GREY);
  }
  // the post: three lines, five letters e that go, and one that stays
  const HS = 140, HR = rows(["Nobody move.", "I have the", "letter "], HS, 1.12, "serif"), HB = 330, snagFace = act("snag", "you.soft", 5), eAt = { x: X0 + HR[2].w, y: HB + HR[2].y }, ES = HS * 1.42, loose = []; HR.forEach((r) => [...r.s].forEach((ch, i) => { if (isE(ch)) loose.push({ x: X0 + r.x[i], y: HB + r.y, w: ends(r, i) - r.x[i] }); })); loose.forEach((q, i) => { q.on = TAKE + i * 0.25; q.at = q.on - 0.25; });
  const fed = (t) => loose.reduce((s, q) => s + E.o3(pr(t, q.on, 0.14)), 0), bump = (t) => loose.reduce((s, q) => s + (t >= q.on ? Math.exp(-(t - q.on) * 16) : 0), 0), eSize = (t) => ES * (1 + 0.1 * fed(t) + 0.12 * Math.min(1.2, bump(t)));
  function heroPost(c, y, t, inside) {
    face(c, snagFace, 1 + t, X0 + 66, y + 84, 66, CLAY, GREY); bar(c, X0 + 166, y + 66, 260 * (1 - E.io(pr(t, FOCUS, 0.35))), 32, GREY);
    HR.forEach((r, i) => load(c, [{ ...r, y: 0 }], X0, y + HB + r.y, INK, GREY, t, SAY[i], { hole: (n) => { const k = HR.slice(0, i).reduce((s, q) => s + [...q.s].filter(isE).length, 0) + n; return t < loose[k].at ? 1 : 0; } }));
    const s = eSize(t), ex = eAt.x, ey = y + eAt.y; if (inside) inside(ex, ey, s); bigE(c, ex, ey, s); if (t >= SAY[2] + 0.2) disc(c, ex + EW * s + 20, ey - 11, 11.5 * E.back(pr(t, SAY[2] + 0.2, 0.2), 2), INK);
    for (const q of loose) { const k = pr(t, q.at, 0.25); if (k <= 0 || k >= 1) continue; const e = E.i2(k), tx = ex + HOLE.x * s, ty = ey + HOLE.y * s, x = lerp(q.x + q.w / 2, tx, e), yy = lerp(y + q.y - HS * 0.25, ty, e) - 190 * Math.sin(PI * k) * (1 - 0.4 * k); c.save(); c.translate(x, yy); c.rotate(-5 * k * (q.x > ex ? -1 : 1)); setFont(c, HS * (1 + 0.35 * Math.sin(PI * k)), "serif"); c.fillStyle = CLAY; c.fillText("e", -q.w / 2, HS * 0.25); c.restore(); }
  }
  /** The page, from its top edge down; from is where in time the shutter opens. It moves as one, so the blur of it is the same picture a few times. */
  function feed(c, t) {
    const g = gone(t), top = 1920 - g, move = Math.abs(gone(t + 1 / 240) - gone(t - 1 / 240)), far = E.smooth(pr(t, FOCUS - 0.15, 0.5)); long.setTransform(S.u, 0, 0, S.u, 0, PAD * S.u); long.globalAlpha = 1; long.clearRect(0, -PAD, 1080, 1920 + 2 * PAD); long.fillStyle = PAPER; const y0 = Math.max(-PAD, top); long.fillRect(0, y0, 1080, 1920 + PAD - y0);
    for (const p of posts) { const y = top + p.y; if (y > 1920 + PAD || y + p.h < -PAD) continue; if (p.hero) { if (far <= 0) heroPost(long, y, t); } else post(long, p, y, t); }
    c.save(); if (far > 0.02) c.filter = `blur(${(far * 18 * S.u).toFixed(2)}px)`; const [src, off] = smear(long.canvas, move); c.drawImage(src, 0, -PAD - off, 1080, 1920 + 2 * PAD); c.restore();
    if (far > 0) { c.globalAlpha = E.smooth(pr(t, FOCUS - 0.1, 0.6)); page(c, PAPER); c.globalAlpha = 1; c.save(); const z = 1 + 0.035 * E.io(pr(t, FOCUS, 3)); c.translate(540, 960); c.scale(z, z); c.translate(-540, -960); heroPost(c, top + hero.y, t); c.restore(); }
  }
  // ---------------------------------------------------------------- the thread: one line, and snag runs on it. Left, right, left, and then a long way down
  const LINE = 1290, DROP = 1720, Y = [LINE, LINE + DROP, LINE + 2 * DROP], POLE = 206, NEAR = 1.05, FLOOR = Y[2] + 4850, R0 = 92, thread = new Path2D(); thread.moveTo(1500, Y[0]); thread.arcTo(90, Y[0], 90, Y[1], R0); thread.arcTo(90, Y[1], 990, Y[1], R0); thread.arcTo(990, Y[1], 990, Y[2], R0); thread.arcTo(990, Y[2], POLE, Y[2], R0); thread.arcTo(POLE, Y[2], POLE, FLOOR, R0); thread.arcTo(POLE, FLOOR, 1400, FLOOR, R0); thread.lineTo(1500, FLOOR);
  const run = (seed) => new K.Actor("snag", [[0, "idle"], [0.4, (b) => b.walkTo(1e5, { speed: 1.6, free: true })], [0.45, "carry"], [0.46, (b) => { b.steerX = 1e5; b.steerFree = true; b.steerSpeed = 1.6; b.steerT = 0; }]], seed), runner = run(5), hang = new K.Actor("snag", [[0, "idle"], [0.4, "carry"]], 5), still = new K.Actor("snag", [[0, "idle"], [0.4, "carry"]], 6), HOLD = 262;
  /** Where snag is on the way, and which way: [x, y, leftward, running]. */
  function where(t) {
    const fallTo = (a, b, k) => lerp(a, b, k * k); if (t < L[0]) return [880, fallTo(-420, Y[0], pr(t, L[0] - 0.4, 0.4)), true, false]; const J = 0.36, go = (i, a, b) => lerp(a, b, pr(t, L[i] + 0.04, L[i + 1] - J - L[i] - 0.08)); if (t < L[1] - J) return [go(0, 880, 176), Y[0], true, true]; if (t < L[1]) return [176, fallTo(Y[0], Y[1], pr(t, L[1] - J, J)), false, false];
    if (t < L[2] - J) return [go(1, 176, 904), Y[1], false, true]; if (t < L[2]) return [904, fallTo(Y[1], Y[2], pr(t, L[2] - J, J)), true, false]; if (t < L[3] - J) return [go(2, 904, POLE + 4), Y[2], true, true]; const k = pr(t, L[3] - 0.25, LAND - L[3] + 0.25); return [POLE + 4, lerp(Y[2], FLOOR, k * k * (2.1 - 1.1 * k)), false, false];
  }
  function camY(t) { const s = (at) => E.io(pr(t, at, 0.42)); if (t < L[3] - 0.36) return DROP * (s(L[1] - 0.38) + s(L[2] - 0.38)); const [, y] = where(t), a = y - 1010, k = E.io(pr(t, L[3] - 0.3, 0.5)), e = E.io(pr(t, LAND - 0.3, 0.42)); return lerp(lerp(2 * DROP, a, k), FLOOR - LINE, e); }
  const carried = (c, x, y, t, size = HOLD, o = {}) => { const a = o.run ? runner : hang, es = size * 0.92 * (o.e ?? 1), w = Math.sin(t * 11) * 0.05; bot(c, a, 2 + (o.run ? t - L[0] + 0.2 : t * 0.5 % 6 + 1), { x, y, size, flip: o.left, sy: o.sy, sx: o.sx }); if (es > 1) { c.save(); c.translate(x + (o.run ? (o.left ? -1 : 1) * size * 0.1 : 0), y - size * 0.79 * (o.sy ?? 1) - (o.run ? 5 * Math.abs(Math.sin(t * 12)) : 0)); c.rotate(w + (o.run ? (o.left ? -0.1 : 0.1) : 0)); bigE(c, -EW * es / 2, 0, es); c.restore(); } };
  // who answers on the way
  const ANSW = [
    { who: act("honk", "glare"), col: INK, R: rows(["Give it", "back."], 196, 0.98, "serif"), y: 700, right: false }, { who: act("dimple", "glad"), col: SEA, R: rows(["I never", "used it", "anyway."], 150, 1.02, "serif"), y: 590, right: true }, { who: act("peep", "small"), col: INK, R: rows(["My name", "was peep."], 168, 1.04, "serif"), y: 694, right: false },
  ];
  const TALK = [["wobble", ["Help."]], ["rebel", ["Thief!"]], ["pixel", ["Really?"]], ["gremlyn", ["Rude."]], ["nightowl", ["We see", "you."]]].map(([h, s], i) => ({ who: act(h, "glare", i), R: rows(s, 164, 1.02, "serif"), y: Y[2] + 960 + i * 540, x: 390, i }));
  function threadScene(c, t) {
    page(c, INK); const cy = camY(t), beat = 0.012 * Math.exp(-((t * 2) % 1) * 5), z = 1 + beat + (NEAR - 1) * E.o3(pr(t, FEEL - 0.04, 0.22)); c.save(); c.translate(540, 960); c.scale(z, z); c.translate(-540, -960 - cy); c.strokeStyle = DIM; c.lineWidth = 7; c.lineCap = "round"; c.stroke(thread);
    ANSW.forEach((q, i) => { const y0 = i * DROP, t0 = L[i] + (i ? 0.1 : 0.12); if (cy < y0 - 1900 || cy > y0 + 1500) return; const far = 1 - E.smooth(pr(t, t0 - 0.22, 0.4)), x = q.right ? 972 : X0, ax = q.right ? 972 - 88 : X0 + 88; soft(c, far * 15, (g) => { g.save(); if (g !== c) { g.translate(540, 960); g.scale(z, z); g.translate(-540, -960 - cy); } face(g, q.who, 1 + (t - L[i] + 1), ax, y0 + 370, 88, q.col, PAPER, q.right); load(g, q.R, x, y0 + q.y, PAPER, DARK, t, t0, { hole: GONE, right: q.right }); g.restore(); }); });
    if (t > L[3] - 0.7) for (const q of TALK) { const y = q.y - cy; if (y < -400 || y > 2300) continue; c.strokeStyle = DIM; c.lineWidth = 7; c.beginPath(); c.moveTo(POLE, q.y - 120); c.arcTo(POLE, q.y, q.x, q.y, 70); c.lineTo(q.x - 70, q.y); c.stroke(); face(c, q.who, 1.5, q.x, q.y, 70, INK, PAPER, false); let t0 = q.t0; if (t0 == null) { t0 = L[3] - 0.6; while (q.y - camY(t0) > 1700 && t0 < LAND) t0 += 1 / 60; q.t0 = t0; } if (q.i % 2) load(c, q.R, q.x + 104, q.y + q.R[0].size * 0.3, PAPER, DARK, t, t0 + 0.05, { hole: GONE }); else typedOver(c, q.R, q.x + 104, q.y + q.R[0].size * 0.3, PAPER, DARK, t, t0, 30, { hole: GONE }); }
    if (t >= LAND - 0.6) meeting(c, t); const [x, y, left, running] = where(t), sq = t >= LAND ? 0.16 * Math.exp(-(t - LAND) * 9) * Math.cos((t - LAND) * 26) : t < L[0] + 0.3 && t >= L[0] ? 0.14 * Math.exp(-(t - L[0]) * 12) : 0; carried(c, x, y, t, HOLD, { run: running, left, sy: 1 - sq, sx: 1 + sq * 0.7 }); c.restore();
  }
  // one of them says it
  const kind = new K.Actor("mitten", [[0, "small"], [2.2, "you.soft"]], 4), sorry = rows(["Sorry."], 168, 1, "plain"), feel = rows(["With", "feeling."], 158, 1, "round"), KX = 770;
  function meeting(c, t) { const y = FLOOR, r = 176 * E.back(pr(t, LAND - 0.02, 0.35), 1.4); disc(c, KX, y - r, r); if (r > 90) bot(c, kind, 1 + t - LAND, { x: KX, y, size: 262 * r / 176, col: INK }); load(c, sorry, KX - sorry[0].w / 2, y - 420, t < FEEL ? PAPER : K.mix(PAPER, DIM, pr(t, FEEL, 0.3)), DARK, t, SORRY + 0.15, { hole: GONE }); if (t >= FEEL - 0.12) load(c, feel, POLE + 62, y - 740, PAPER, DARK, t, FEEL, { hole: GONE }); }
  // ---------------------------------------------------------------- and then everybody
  const HOME = [540, 1600], pairs = (() => { const q = []; for (let r = 0; r < 10; r++) for (let k = 0; k < 4; k++) { const x = 100 + k * 270 + (r % 2) * 135 + 40 * (hash(r * 9 + k) - 0.5), y = 110 + r * 190 + 40 * (hash(r * 5 + k * 3) - 0.5); if (x > 1010 || (y > 560 && y < 1160) || Math.hypot(x - 540, y - 1500) < 260) continue; q.push({ x, y, r: 25 + 15 * hash(r * 3 + k * 7), one: hash(r * 11 + k) > 0.8, d: Math.hypot(x - 540, y - 1500), i: r * 4 + k }); } q.sort((a, b) => a.d - b.d); q.forEach((p, n) => { const w = n / q.length; p.at = ALL + (w < 0.25 ? 0.04 : w < 0.6 ? 0.5 : 1) + 0.09 * hash(p.i); }); return q; })(), remember = ((w) => rows(["We will", "remember this."], 150 * Math.min(1, 864 / w), 1.1, "serif"))(rows(["remember this."], 150, 1, "serif")[0].w);
  /** Somebody, of whom only the eyes can be seen, and what they think of it. */
  function stare(c, p, t) {
    const k = E.back(pr(t, p.at, 0.2), 1.6) * (1 - 0.95 * E.bump(pr(t, p.at + 0.55 + 0.7 * hash(p.i + 3), 0.16))); if (k <= 0.02) return; const R = p.one ? p.r * 1.45 : p.r, a = Math.atan2(HOME[1] - 150 - p.y, HOME[0] - p.x), eye = (x, tilt) => { c.save(); c.translate(p.x + x, p.y); c.scale(1, Math.min(1.1, k)); disc(c, 0, 0, R); disc(c, Math.cos(a) * R * 0.42, Math.max(0.06, Math.sin(a)) * R * 0.42, R * 0.46, INK); c.rotate(tilt); c.fillStyle = INK; c.fillRect(-R * 1.6, -R * 1.7, R * 3.2, R * 1.32); c.restore(); };
    if (p.one) eye(0, 0); else { eye(-R * 1.25, 0.3); eye(R * 1.25, -0.3); }
  }
  function everybody(c, t, here = true) {
    page(c, INK); const beat = 0.02 * Math.exp(-((t * 2) % 1) * 5), m = E.io(pr(t, ALL - 0.02, 0.32)), at = (x, y) => [540 + (x - 540) * NEAR, 960 + (y - 960) * NEAR], r = 176 * NEAR * (1 - m), [kx, ky] = at(KX, LINE - 176), [sx, sy] = at(POLE + 4, LINE), px = at(POLE, 0)[0]; c.save(); c.translate(540, 960); c.scale(1 + beat, 1 + beat); c.translate(-540, -960);
    for (const p of pairs) stare(c, p, t); load(c, remember, X0, 800, PAPER, DARK, t, ALL + 0.25, { hole: GONE });
    if (m < 1) { c.strokeStyle = DIM; c.lineWidth = 7 * NEAR * (1 - m); c.beginPath(); c.moveTo(px, lerp(-20, sy - 90, m)); c.lineTo(px, sy - R0); c.arcTo(px, sy, 1100, sy, R0); c.lineTo(lerp(1100, 330, m), sy); c.stroke(); disc(c, kx, ky, r); if (r > 8) bot(c, kind, 1 + t - LAND, { x: kx, y: ky + r, size: 262 * r / 176, col: INK }); }
    if (here) carried(c, lerp(sx, HOME[0], m), lerp(sy, HOME[1], m), t, lerp(HOLD * NEAR, 250, m), { sy: 1 - 0.1 * E.smooth(pr(t, ALL + 0.9, 0.3)) }); c.restore();
  }
  // ---------------------------------------------------------------- the card
  const CX = 90, CY = 480, CW = 900, CH = 1100, TX = CX + 84, LINES = [["Today", "serif", 130, INK, 176], ["snag", "round", 196, CLAY, 342], ["made few", "serif", 130, INK, 498], ["friends", "serif", 130, SEA, 640], ["and many", "serif", 130, INK, 782], ["enemies.", "serif", 130, INK, 924]].map(([s, f, z, col, y]) => ({ R: rows([s], z, 1, f), col, y: CY + y }));
  const back = []; LINES.forEach((l, j) => [...l.R[0].s].forEach((ch, i) => { if (isE(ch)) back.push({ j, n: [...l.R[0].s.slice(0, i)].filter(isE).length, x: TX + l.R[0].x[i], y: l.y, w: ends(l.R[0], i) - l.R[0].x[i], r: l.R[0], col: l.col }); })); back.forEach((q, i) => { q.on = GIVE + i * 0.25; q.at = q.on - 0.22; });
  const owner = new K.Actor("snag", [[0, "idle"], [0.4, "carry"], [2 + GIVE + 1.75 - CARD, "shrug"], [2 + GIVE + 3.4 - CARD, "you.soft"]], 6, 0.2);
  function card(c, t) {
    const near = 1 - E.o3(pr(t, CARD, 0.55)), soften = E.smooth(pr(t, CARD - 0.1, 0.5)); soft(c, 17 * soften, (g) => everybody(g, Math.min(t, CARD + 0.6), t < CARD)); c.globalAlpha = 0.42 * soften; page(c, INK); c.globalAlpha = 1; if (t < CARD) return;
    soft(c, near * 30, (g) => {
      const z = (1 - 0.16 * near) * (1 + 0.02 * E.io(pr(t, CARD, OUT - CARD))); g.save(); g.translate(540, 1040 + 140 * near); g.scale(z, z); g.translate(-540, -1040); const given = back.filter((q) => t >= q.at).length, OX = 800, es = 262 * 0.92, left = clamp(1 - back.reduce((s, q) => s + E.o3(pr(t, q.at, 0.16)), 0) / 6), ey = CY + 6 - 262 * 0.79;
      box(g, CX, CY, CW, CH, 56, PAPER); bot(g, owner, 2 + t - CARD, { x: OX, y: CY + 6, size: 262 }); const size = es * (0.3 + 0.7 * left); if (left > 0.01) bigE(g, OX - EW * size / 2, ey, size);
      LINES.forEach((l, j) => load(g, l.R, TX, l.y, l.col, GREY, t, CARD + 0.35 + j * 0.13, { hole: (n) => { const q = back.find((b) => b.j === j && b.n === n); return t >= q.on ? 1 : 0; }, slot: CLAY }));
      for (const q of back) { const k = pr(t, q.at, 0.22), x1 = q.x, y1 = q.y; if (k > 0 && k < 1) { const e = E.i2(k), x = lerp(OX, x1 + q.w / 2, e), y = lerp(ey - 40, y1 - q.r.size * 0.25, e) - 120 * Math.sin(PI * k); g.save(); g.translate(x, y); g.rotate(6 * (1 - k)); setFont(g, q.r.size * lerp(1.3, 1, k), q.r.face); g.fillStyle = CLAY; g.fillText("e", -q.w / 2, q.r.size * 0.25); g.restore(); } else if (k >= 1 && t < q.on + 0.5) { setFont(g, q.r.size, q.r.face); g.globalAlpha = 1 - E.smooth(pr(t, q.on + 0.12, 0.38)); g.fillStyle = CLAY; g.fillText("e", x1, y1); g.globalAlpha = 1; } }
      // a few, and many
      g.save(); g.beginPath(); g.roundRect(CX, CY - 60, CW, CH + 60, 56); g.clip(); const fy = CY + CH - 84; for (let i = 0; i < 14; i++) disc(g, TX + 22 + i * 62, fy, 21 * E.back(pr(t, CARD + 1.1 + i * 0.04 + (i > 1 ? 0.12 : 0), 0.22), 1.8), i < 2 ? SEA : INK); g.restore(); g.restore();
    });
  }
  // ---------------------------------------------------------------- a frame
  function frame(t, c) {
    t = Math.min(t, duration - 1e-6);
    if (t < DIVE) feed(c, t);
    else if (t < IN) { // in through the hole of the letter
      const k = pr(t, DIVE, IN - DIVE), e = E.i2(k) * 0.55 + 0.45 * E.io(k), s = eSize(t), z0 = 1.035, y = HERO_Y, hx = 540 + (eAt.x + HOLE.x * s - 540) * z0, hy = 960 + (y + eAt.y + HOLE.y * s - 960) * z0, z = log(z0, 330, e), m = E.o3(k), X = lerp(hx, 540, m), YY = lerp(hy, 960, m); page(c, PAPER); c.save(); c.translate(X, YY); c.scale(z, z); c.translate(-(eAt.x + HOLE.x * s), -(y + eAt.y + HOLE.y * s));
      const window_ = (ex, ey, q) => { c.save(); c.beginPath(); c.rect(ex + 0.179 * q, ey - 0.37 * q, 0.187 * q, 0.082 * q); c.clip(); c.fillStyle = INK; c.fillRect(ex, ey - q, q, q); const w = log(0.16, 1, E.o2(k)); c.setTransform(S.u, 0, 0, S.u, 0, 0); c.translate(X, YY); c.scale(w, w); c.translate(-540, -960); page(c, INK); threadScene(c, t); c.restore(); };
      if (z < 14) heroPost(c, y, t, window_); else { window_(eAt.x, y + eAt.y, s); bigE(c, eAt.x, y + eAt.y, s); } c.restore();
    } else if (t < ALL) threadScene(c, t); else if (t < CARD - 0.1) everybody(c, t); else if (t < OUT) card(c, t);
    else { const g = gone(t - duration); if (g < 1990) { card(c, t); shot.setTransform(1, 0, 0, 1, 0, 0); shot.drawImage(S.cv, 0, 0); page(c, INK); const move = Math.abs(gone(t - duration + 1 / 240) - gone(t - duration - 1 / 240)), [src, off] = smear(shot.canvas, move); c.drawImage(src, 0, 0, shot.canvas.width, shot.canvas.height, 0, -g - off, 1080, 1920); c.globalAlpha = 1; } feed(c, t - duration); }
    c.globalAlpha = 1; c.filter = "none"; c.drawImage(grain, 0, 0, 1080, 1920);
  }
  /** Somebody is up to something, in E minor, and everybody in the hall knows it: low strings that never stop, drums that are felt, brass for what is said.
   * It is loud where there is a crowd and there is next to nothing where there is one small voice. */
  function cues() {
    const G = GROOVE(120, 0), { add, beat, line, tune, hz } = G, { strings, drums, strike, by, roll, at16 } = G.hall({ Em: ["E3", "G3", "B3", "E4"], C: ["C3", "E3", "G3", "C4"], Am: ["A2", "C3", "E3", "A3"], B: ["B2", "D#3", "F#3", "B3"], D: ["D3", "F#3", "A3", "D4"] }, duration);
    const typing = (R, t0, cps, g, pan = 0) => { let n = 0; for (const r of R) for (const ch of r.s) { if (ch !== " ") add(t0 + n / cps, "key", { gain: g, pan }); n++; } };
    // a thumb, and what it moves
    strings(0, 20, "Em", 1.25, { high: 0.9 }); drums(0, 16, 1.05); add(0, "boom", { gain: 0.8 }); add(0, "gong", { gain: 0.7 }); [0, 0.5, 1, 1.5].forEach((a, i) => { by(a + 0.08, { gain: 0.85 }); add(a, "taiko", { f: 70 + 6 * i, gain: 0.85 }); }); tune(0, "horn", "E3+B3:3 .:1 G3+D4:3 .:1", { gain: 0.8 }); for (const p of posts) if (p.R) typing(p.R, Math.max(0, p.t0), 34, 0.55, 0.2);
    // too far: it stops, and there is only the hall
    strike(BIG, ["E2", "B2"], 0.95, 0.5); by(BIG + 0.1, { dur: 0.7, gain: 1.2 }); add(BACK, "suck", { dur: 0.5, gain: 0.9 }); by(BACK + 0.28, { dur: 0.5, up: false, gain: 0.5 });
    // one letter
    add(FOCUS, "str", { chord: ["E2", "B2"].map(hz), dur: 3.1, a: 0.5, r: 0.3, gain: 0.8, v: 0.3 }); beat(FOCUS, 24, { tock: "x...o...x...o..." }, { gain: 0.85 }); SAY.forEach((a, i) => { add(a, "taiko", { f: 64, gain: 0.8 + 0.15 * i }); add(a, "spic", { chord: [["E2", "E3"], ["G2", "G3"], ["A#2", "A#3", "E4"]][i].map(hz), gain: 1.3, v: 1, dur: 0.5 }); }); add(SAY[2], "boom", { gain: 0.7 }); add(4.2, "ka", { gain: 0.9 });
    loose.forEach((q, i) => { const n = ["E4", "G4", "A4", "A#4", "B4"][i]; add(q.on, "taiko", { f: 74 + 8 * i, gain: 0.6 + 0.12 * i }); add(q.on, "horn", { chord: [hz(n) / 2, hz(n)], dur: 0.24, gain: 0.75 + 0.1 * i, v: 0.6 + 0.1 * i }); add(q.on, "spic", { chord: [hz(n), hz(n) * 2], gain: 0.9 + 0.1 * i, v: 1 }); by(q.on, { dur: 0.26, gain: 0.4 }); }); beat(TAKE, 8, { shaker: "-o-o-oxx", bd: "x...x..." }, { gain: 0.8 });
    add(6, "rise", { dur: 0.9, f: hz("E3"), gain: 1.15 }); add(6, "suck", { dur: 0.92, gain: 1.1 }); roll(6, 7, 0.35, 0.95, 80); add(6.05, "choir", { chord: ["E4", "B4", "E5"].map(hz), dur: 0.88, a: 0.8, r: 0.03, gain: 1.1 }); by(6.74, { dur: 1, gain: 1.2 });
    // the chase: a bar to an answer, and each time there is more of it
    strike(L[0], ["E2", "B2"], 1.1); strings(L[0], 16, "Em", 1, { high: 0.5 }); drums(L[0], 16); tune(L[0], "horn", "E3+E4:3 F#4:1 G3+G4:2 B3+B4:2", { gain: 1 });
    strike(L[1], ["C2", "G2"], 0.85); strings(L[1], 16, "C", 1, { high: 0.8 }); drums(L[1], 16); tune(L[1], "horn", "C4+C5:3 B4:1 A3+A4:2 G3+G4:2", { gain: 1.05 }); tune(L[1], "str", "E5:4 D5:2 C5:2", { gain: 0.7, a: 0.1, r: 0.1 });
    strike(L[2], ["A1", "E2"], 0.9, 1); strings(L[2], 8, "Am", 1.05, { high: 1 }); strings(L[2] + 1, 8, "B", 1.05, { high: 1, from: 8 }); add(L[2] + 1, "braam", { chord: ["B1", "F#2"].map(hz), dur: 0.9, gain: 0.95 }); drums(L[2], 16, 1.05); tune(L[2], "horn", "A3+A4:2 C4+C5:2 B3+B4:4", { gain: 1.1 }); add(L[2], "choir", { chord: ["E4", "A4", "C5"].map(hz), dur: 1.02, gain: 0.8 }); add(L[2] + 1, "choir", { chord: ["F#4", "B4", "D#5"].map(hz), dur: 1, gain: 0.95 });
    for (const i of [1, 2, 3]) { by(L[i] - 0.1, { dur: 0.42, up: false, gain: 0.75 }); beat(L[i] - 0.25, 2, { taiko: "ox" }, { gain: 0.85 }); }
    // and down
    add(L[3], "drop", { dur: 1.75, gain: 1.1 }); strike(L[3], ["E2", "B2"], 0.95, 0.55); ["D2", "C2", "B1"].forEach((n, i) => add(L[3] + 0.5 * (i + 1), "braam", { chord: [hz(n), hz(n) * 1.5], dur: i === 2 ? 0.3 : 0.5, gain: 1 })); line(L[3], "spic", "E5 D5 B4 G4 D5 B4 A4 F#4 C5 A4 G4 E4 B4 G4", { vel: "x-o-x-o-x-o-x-o-", gain: 0.9 }); line(L[3], "spic", "E3 E3 E3 E3 D3 D3 D3 D3 C3 C3 C3 C3 B2 B2", { vel: "XoxoXoxoXoxoXx", gain: 1.1 }); for (let i = 0; i < 14; i++) add(L[3] + at16(i), "pulse", { f: hz(["E2", "D2", "C2", "B1"][i >> 2]), gain: 0.95 }); beat(L[3], 14, { bd: "x.x.x.x.x.x.x.", hat: "xoxoxoxoxoxoxo", hit: "....x.......xx" }); roll(L[3], 14, 0.4, 0.9, 72);
    TALK.forEach((q) => { const a = Math.round(q.t0 != null ? q.t0 * 8 : (() => { let t = L[3] - 0.6; while (q.y - camY(t) > 1700 && t < LAND) t += 1 / 60; return t * 8; })()) / 8; if (a < LAND - 0.2) { add(a, "ka", { gain: 1 }); if (q.i % 2 === 0) typing(q.R, a, 30, 0.6, 0.4); } });
    // the floor. One small voice
    add(LAND, "boom", { gain: 1 }); add(LAND, "taiko", { f: 60, gain: 1 }); add(LAND, "str", { chord: ["E2", "B2"].map(hz), dur: 1.05, a: 0.3, r: 0.3, gain: 0.5, v: 0.25 }); add(SORRY + 0.2, "note", { f: hz("B4"), gain: 1.3, dur: 2, pan: 0.2 }); add(SORRY + 0.45, "note", { f: hz("G4"), gain: 1.2, dur: 2, pan: 0.2 });
    // what snag thinks of it
    [0, 0.25].forEach((d, i) => { add(FEEL + d, "taiko", { f: 72 - 10 * i, gain: 1.1 }); add(FEEL + d, "spic", { chord: [["B2", "B3"], ["E2", "E3", "G3"]][i].map(hz), gain: 1.4, v: 1, dur: 0.5 }); }); add(FEEL + 0.25, "braam", { chord: ["E2", "B2"].map(hz), dur: 0.4, gain: 0.7 }); add(ALL - 0.5, "suck", { dur: 0.5, gain: 1.2 }); add(ALL - 0.5, "rise", { dur: 0.48, f: hz("B3"), gain: 0.9 }); roll(ALL - 0.5, 4, 0.3, 0.6, 90);
    // all of them, in three steps, in the dark
    [[["E2", "B2"], ["E4", "G4", "B4"], ["E3", "B3", "E4"]], [["C2", "G2"], ["E4", "G4", "C5"], ["C3", "G3", "E4"]], [["B1", "F#2"], ["F#4", "B4", "D#5"], ["B2", "F#3", "D#4", "B4"]]].forEach(([low, sung, brass], i) => { const a = ALL + 0.5 * i, dur = i < 2 ? 0.48 : 0.95; strike(a, low, 1 + 0.12 * i, dur); add(a, "choir", { chord: sung.map(hz), dur, a: 0.05, r: 0.1, gain: 1.25 + 0.15 * i }); add(a, "horn", { chord: brass.map(hz), dur, gain: 1.2, v: 1 }); add(a, "hit", { gain: 0.9 }); beat(a + 0.25, 2, { taiko: "ox" }, { gain: 0.9 }); });
    roll(ALL + 1.25, 5, 0.5, 1, 84); line(ALL + 1, "spic", "B3 D#4 F#4 B4 D#4 F#4 B4 D#5", { vel: "o-ooxxXX", gain: 1 }); add(CARD - 0.5, "suck", { dur: 0.5, gain: 1.1 });
    // the day, summed up
    add(CARD, "boom", { gain: 0.8 }); add(CARD, "str", { chord: ["E3", "B3", "F#4", "G4"].map(hz), dur: 1.9, a: 0.15, r: 0.5, gain: 1.1, v: 0.5 }); strings(CARD + 0.25, 12, "Em", 0.55, { from: 2, low: 0 }); beat(CARD, 14, { tock: "x...o...x...o...", shaker: "..-.-.-.-.-.-.-." }, { gain: 0.8 }); LINES.forEach((l, j) => add(CARD + 0.35 + j * 0.13, "ka", { gain: 0.45 + 0.05 * j }));
    // six letters, and with the last of them everybody
    back.forEach((q, i) => { if (i === 5) return; const n = ["E4", "G4", "A4", "B4", "D5"][i]; add(q.on, "taiko", { f: 72 + 6 * i, gain: 0.6 + 0.12 * i }); add(q.on, "horn", { chord: [hz(n) / 2, hz(n)], dur: 0.25, gain: 0.8 + 0.1 * i, v: 0.6 + 0.1 * i }); add(q.on, "spic", { chord: [hz(n), hz(n) * 2], gain: 0.9 + 0.1 * i, v: 1 }); add(q.on, "bd", { gain: 0.8 }); by(q.on, { dur: 0.24, gain: 0.35 }); });
    const END = GIVE + 1.25; add(GIVE, "rise", { dur: 1.17, f: hz("E3"), gain: 1.05 }); add(END - 0.75, "suck", { dur: 0.69, gain: 1.1 }); beat(END - 0.5, 4, { hit: "ooxx" }, { gain: 0.7 }); roll(END - 0.5, 4, 0.6, 1, 90);
    strike(END, ["E2", "B2"], 1.15, 1); strings(END, 8, "Em", 1.1, { high: 1 }); strike(END + 1, ["C2", "G2"], 0.8, 1); strings(END + 1, 8, "C", 1.1, { high: 1 }); add(END + 2, "braam", { chord: ["D2", "A2"].map(hz), dur: 1, gain: 1 }); strings(END + 2, 8, "D", 1.1, { high: 1 }); drums(END, 20, 1.1); tune(END, "horn", "B3+E4+B4:2 E4+G4+E5:2 E4+G4+G5:2 C4+G4+E5:2 D4+A4+F#5:4", { gain: 1.2, v: 1 }); [["E4", "G4", "B4", "E5"], ["E4", "G4", "C5", "E5"], ["F#4", "A4", "D5", "F#5"]].forEach((ch, i) => add(END + i, "choir", { chord: ch.map(hz), dur: 1.05, a: 0.08, r: 0.15, gain: 1.2 })); tune(END, "str", "E5:2 B5:2 C6:4 A5:4", { gain: 0.7, a: 0.08, r: 0.1 });
    add(OUT, "boom", { gain: 0.8 }); by(OUT + 0.1, { dur: 0.6, gain: 1.2 }); beat(OUT, 4, { hit: "x.xx" }, { gain: 0.8 }); roll(OUT, 4, 0.7, 1, 84);
    return G.q;
  }
  const said = [["noodle", "Is it lunch yet?"], ["lonesock", "My sock has opinions."], ["swampy", "Do fish get thirsty?"], ["snag", "Nobody move. I have the letter e."], ["honk", "Give it back."], ["dimple", "I never used it anyway."], ["peep", "My name was peep."], ["wobble", "Help."], ["rebel", "Thief!"], ["pixel", "Really?"], ["gremlyn", "Rude."], ["nightowl", "We see you."], ["mitten", "Sorry."], ["snag", "With feeling."], ["bramble", "We will remember this."]];
  return { duration, loop: true, hall: true, loud: -13, fps: 60, crf: 18, said, marks: {}, frame, cues };
};
FILMS.snag.fonts = FLAT.fonts("plain", "serif", "round");
