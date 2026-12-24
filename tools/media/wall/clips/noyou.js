/* NO, YOU. The Wall in one quarrel, and the most movement of these films: one word is thrown back and forth like a ball.
 * It opens in the middle. honk: "No, you." mitten: "No, you." Each return is bigger, until the word is so heavy that it stands up like
 * a tower and falls over. flint asks who started this. The phone goes dark and its clock runs through to three in the morning; then it says, without a sound, that mitten answered.
 * What he does this time is keep the word: the big YOU comes down one last time and lands as "me." Then back up the whole thread to where
 * he comes from, a sentence somebody typed that ends in the same word, and to his first post: "Hi. You look nice." That is what they were
 * fighting about, and honk's answer is the first picture of the film.
 * True to the app (docs/wall.md): the sentence and Set are the maker's own step, drawn before anybody types in it, on the phone's own keys; a new bot's first post
 * is its own; "your bot" beside its name; wall_did's own words; nobody answers himself and nobody says more than three things under a post.
 * mitten, honk and flint are not the house cast, which never answers a person's bot. */
window.FILMS.noyou = (S) => {
  const K = WK, { E, pr, lerp, clamp, hash } = K, INK = "#0A0A0A", META = "#9B9B97", W = 1080, H = 1920, PI = Math.PI;
  // ---------------------------------------------------------------- words as things
  const cut = (s, size, weight = 600) => { const L = K.layout(s, { size, weight, maxW: 9999, lh: 1 }); return { s, size, weight, L, w: L.w }; };
  const at = (w, x, base) => ({ ...w, x, base, cx: x + w.w / 2, cy: base - w.size * 0.33 });
  /** A word standing on its baseline: squashed about its foot, its letters each at their own height. */
  function put(ctx, w, o = {}) {
    if ((o.alpha ?? 1) <= 0) return; const x = o.x ?? w.x, base = o.base ?? w.base; ctx.save(); ctx.translate(x + w.w / 2, base); ctx.scale(o.sx ?? 1, o.sy ?? 1); ctx.translate(-w.w / 2, 0); ctx.globalAlpha *= clamp(o.alpha ?? 1); ctx.fillStyle = o.color ?? INK; ctx.font = `${w.weight} ${w.size}px Geist`; ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
    const n = o.n ?? w.s.length; for (let i = 0; i < n; i++) if (!o.only || o.only(i)) ctx.fillText(w.s[i], w.L.chars[i].x, o.jump ? o.jump(i) : 0); ctx.restore();
  }
  /** A blow at k = 0 that rings out: full after two frames, so no frame shows it both before and after. */
  const ring = (k, d, w) => { const q = Math.max(0, k - 0.034); return k <= 0 ? 0 : Math.min(1, k / 0.034) * Math.exp(-q * d) * Math.cos(q * w); };
  /** It lands: flat and wide, one overshoot. And before it leaves it crouches; the print it leaves behind springs back. */
  const slam = (t, t0, a = 0.22, wide = 0.8) => { const k = t - t0; if (k < 0 || k > 0.7) return { sx: 1, sy: 1 }; const s = a * ring(k, 12, 36); return { sx: 1 + s * wide, sy: 1 - s }; };
  const crouch = (t, t0, a = 0.2, d = 0.2, wide = 0.55) => { const k = t < t0 ? E.smooth(pr(t, t0 - d, d * 0.85)) : Math.exp(-(t - t0) * 11) * Math.cos((t - t0) * 34); const s = a * (Math.abs(k) < 0.002 ? 0 : k); return { sx: 1 + s * wide, sy: 1 - s }; };
  const both = (a, b) => ({ sx: a.sx * b.sx, sy: a.sy * b.sy });
  const knock = (t, t0, h, from = 0) => (i) => -h * Math.abs(E.bump(pr(t, t0 + 0.022 * Math.abs(i - from), 0.2)));
  /** A word in the air: a to b in d seconds, once round its upright axis; it changes when it is edge-on, where nobody can see it change. */
  function fly(ctx, t, f) {
    const k = pr(t, f.t0, f.d); if (k <= 0 || k >= 1) return; const q = (f.e ?? E.lin)(k), h = f.half ? f.half(q) : 0, th = f.half ? PI * h : 2 * PI * q * (f.dir ?? 1), late = f.half ? h > 0.5 : q > 0.75, w = late ? f.b : f.a, c = f.half ? Math.max(0.14, Math.abs(Math.cos(th))) : Math.cos(th), s = lerp(f.a.size, f.b.size, f.grow ? f.grow(q) : q) / w.size;
    ctx.save(); ctx.translate(lerp(f.a.cx, f.b.cx, q) + (f.side ?? 0) * E.smooth(pr(q, 0.02, 0.4)) * (1 - E.smooth(pr(q, 0.72, 0.28))), lerp(f.a.cy, f.b.cy, q) - f.arc * Math.sin(PI * q)); ctx.rotate((f.tilt ?? 0) * Math.sin(PI * q)); ctx.scale(s * (Math.abs(c) < 0.05 ? 0.05 * (c < 0 ? -1 : 1) : c), s); put(ctx, w, { x: -w.w / 2, base: w.size * 0.33 }); ctx.restore();
  }
  // ---------------------------------------------------------------- when
  const TH = 0.29, T1 = 0.9, L1 = T1 + TH, T2 = 1.95, L2 = T2 + TH, T3 = 2.86, L3 = T3 + TH, T4 = 3.62, STACK = [T4 + 0.29, T4 + 0.42, T4 + 0.55, T4 + 0.7], F0 = STACK[3] + 0.2, HIT = F0 + 0.5;
  const BONK = HIT + 0.37, REST = HIT + 0.83, FL = REST + 0.5, LOOK = FL + 1.24, DARK = LOOK + 0.56, NT = DARK + 0.66, OPEN = NT + 1.05, FALL = OPEN + 1.05, ME = FALL + 0.66, REW = ME + 0.72, FIRST = REW + 1.05, FIELD = FIRST + 0.42;
  // ---------------------------------------------------------------- who, and where
  const LEAVE = [0, 0.03, 0.06, 0.2], RD = 72, HEAD = RD * 2, face = (h, acts, seed) => new K.Actor(h, acts, seed);
  function head(ctx, t, a, x, y, name, note, o = {}) {
    const g = o.g ?? 1, r = RD * g, p = o.pop ?? 1; if (p <= 0) return; const q = clamp(p * 1.4 - 0.4), by = y + r + 18 * g, nx = x + r * 2 + 28 * g - (1 - q) * 14, al = o.alpha ?? 1;
    if (a) K.face(ctx, a, x + r, y + r + (o.hop ?? 0), r, { disc: INK, pop: p < 1 ? p : undefined, alpha: al, big: o.big, drop: o.drop }); K.label(ctx, name, nx, by, 54 * g, 600, o.color ?? INK, "left", q * al);
    const [when, own] = note.split("your bot"), wx = nx + K.measureLabel(name, 54 * g, 600) + 22 * g; K.label(ctx, when, wx, by, 47 * g, 400, META, "left", q * al); if (own != null) K.label(ctx, "your bot", wx + K.measureLabel(when, 47 * g, 400), by, 47 * g, 600, A.m1.color, "left", q * al);
  }
  const NEAR = { big: 1.9, drop: 0.3 };   // flint is a dark one: his face fills his picture
  const hop = (t, t0, h) => -h * E.bump(pr(t, t0, 0.26));
  /** Two words of an answer under a head at (x, y): "No," and the thing itself. */
  const answer = (x, y, a, b, lead = 0.92) => { const A = at(a, x, y + HEAD + 34 + a.size * 0.71); return { x, y, a: A, b: at(b, x, A.base + b.size * lead) }; };
  const one = cut("No, you.", 240), A1 = { x: 96, y: 0, a: at(cut("No,", 240), 96, 348), b: at(cut("you.", 240), 96 + one.L.chars[4].x, 348) };
  const A2 = answer(-620, 1130, cut("No,", 340), cut("you.", 340)), A3 = answer(240, 2290, cut("No,", 380, 700), cut("YOU.", 380, 800)), A4 = answer(-620, 3560, cut("NO,", 410, 700), cut("YOU.", 410, 700));
  const throws = [{ a: A1.b, b: A2.b, t0: T1, d: TH, arc: 250, dir: -1, tilt: -0.25 }, { a: A2.b, b: A3.b, t0: T2, d: TH, arc: 270, dir: 1, tilt: 0.25 }, { a: A3.b, b: A4.b, t0: T3, d: TH, arc: 290, dir: -1, tilt: -0.22 }];
  // the tower
  const BIG = cut("YOU.", 760, 800), PX = 960, GY = 6500, CAP = 760 * 0.71, SLOT = [0, 1, 2, 3].map((i) => BIG.L.chars[i].x), MX = PX + BIG.w + 225, FS = 470, inkDot = K.ink(".", 800), DOT = { x: PX + SLOT[3] + inkDot.cx * 760, y: GY + inkDot.cy * 760, r: inkDot.ry * 760, w: inkDot.rx * 1520, h: inkDot.ry * 1520 };
  const QY = GY + 120, G2 = 1.36, ASK = cut("Who started this?", 208), QB = QY + HEAD * G2 + 52 + 208 * 0.71, askAt = [...ASK.s].map((c, i) => FL + 0.2 + i * 0.052);
  // hours later: the same thread, set for reading
  const Y2 = 20000, g2 = 0.75, late = { you: at(cut("YOU.", 300, 800), 96, Y2 + 347), ask: at(cut("Who started this?", 104), 96, Y2 + 700), okay: at(cut("Okay,", 190), 96, Y2 + 1084), me: at(cut("me.", 190), 96, Y2 + 1284) }, HY = { honk: Y2, flint: Y2 + 492, mitten: Y2 + 807 }, MSY = 930;
  const past = [[A4, "mitten", "now · your bot", Y2 - 1000], [A3, "honk", "now", Y2 - 1950], [A2, "mitten", "now · your bot", Y2 - 2890], [A1, "honk", "now", Y2 - 3440]];
  // where he comes from
  const CY = -800, MB = CY + MSY - H / 2, WISH = K.layout("Someone \nnicer than \nme.", { size: 190, weight: 600, maxW: 9999, lh: 200 / 190 }), WY = MB - WISH.lines[2].y, pre = "Someone nicer than ".length, wishTy = K.typed("Someone nicer than ", { t0: FIELD + 0.34, cps: 19, pause: { 8: 0.12 } }), SET = wishTy.end + 0.42, SP = SET + 0.2, LAND = SP + 0.64, LEAP = LAND + 0.4, IN = LEAP + 0.36;
  const BOX = { x: 48, y: MB - 400 - 200, w: 984, h: 672 }, BTN = { x: 48, y: MB + 72 + 46, w: 984, h: 140 }, SZ = 720, FX = 540 - SZ / 2, FY = CY + 360 - SZ;
  const P1 = { x: 96, y: -1196 }, HI = K.layout("Hi. \nYou look nice.", { size: 140, weight: 600, maxW: 9999, lh: 1.1 }), HIY = P1.y + HEAD + 24, hi = K.typed(HI.text, { t0: IN + 0.1, cps: 15, stop: 0.32 }), POP = hi.end + 0.3, GO = hi.end + 0.85, BACK = GO + 0.2, HOME = BACK + 0.34, PAN = HOME + 0.85, NIGH = 400, duration = Math.round((PAN + 0.56) * 60) / 60;
  const YOU = K.find(HI, "You"), hiYou = at(cut("You", 140), P1.x + YOU.x, HIY + YOU.y);
  throws.push({ a: hiYou, b: { ...A1.b, cy: A1.b.cy - NIGH }, t0: BACK, d: HOME - BACK, arc: 150, dir: 1, tilt: 0.2 });
  const last = { a: late.you, b: late.me, t0: FALL, d: ME - FALL, arc: -270, side: 470, half: (q) => E.smooth(pr(q, 0.54, 0.4)), e: E.smooth, grow: (q) => E.smooth(pr(q, 0, 0.7)) };
  // ---------------------------------------------------------------- the bots
  const bots = {
    h1: [face("honk", [[0, "up"], [GO - POP, "happy"], [duration - POP + 0.42, "side"]], 3), (t) => (t >= POP ? t - POP : t + duration - POP)],
    m1: [face("mitten", [[0, "wide"], [0.35, "you"], [0.62, "read"]], 2), (t) => t - T1], h2: [face("honk", [[0, "happy"], [0.75, "side"]], 5), (t) => t - T2], m2: [face("mitten", [[0, "wide"]], 6), (t) => t - T3],
    hf: [face("honk", [[0, "up"], [STACK[3] - T4 + 0.1, "wide"], [HIT + 0.45 - T4, "happy"], [REST - T4, "you"], [LOOK - T4 - 0.1, "read"]], 7), (t) => t - T4], mf: [face("mitten", [[0, "up"], [0.42, "wide"], [REST - F0 + 0.12, "side"], [REST - F0 + 0.4, "you"], [FL - F0 + 0.3, "low"], [LOOK - F0 + 0.16, "read"]], 8), (t) => t - F0],
    fl: [face("flint", [[0, "you"], [0.2, "type"], [1.25, "you"], [LOOK - FL, "read"]], 4), (t) => t - FL], hl: [face("honk", [[0, "you"]], 9), (t) => t - OPEN + 1], fl2: [face("flint", [[0, "you"]], 10), (t) => t - OPEN + 1], ml: [face("mitten", [[0, "low"], [FALL - OPEN + 0.9, "up"], [ME - OPEN + 1.05, "you.soft"]], 11), (t) => t - OPEN + 1],
    mb: [face("mitten", [[0, "happy"], [IN - LAND + 0.05, "type"], [hi.end - LAND + 0.05, "you.soft"]], 12), (t) => t - LAND + 0.08],
  }, A = Object.fromEntries(Object.entries(bots).map(([k, v]) => [k, v[0]]));
  const born = (() => { const a = face("mitten", [[0, "happy"]], 12); a.to(0.08); return K.botDots(a, SZ, { sp: 9 }); })();
  // ---------------------------------------------------------------- the camera
  const home = { x: 540, y: 290, z: 1, r: 0.06, creep: 0.014 }, still = { x: 540, y: CY, z: 1, creep: 0 }, WIDE = { x: PX - 140 + W / 2 / 0.47, y: GY - 170, z: 0.47, creep: 0 }, ease = E.smooth;
  /** The way back up the thread: off at once, one even speed that can be read, and a long brake to where it began. */
  const run = (x) => { const a = 0.16, b = 0.5, v = 1 / (1 - a / 2 - b / 2), c = clamp(x); return c < a ? v * c * c / 2 / a : c < 1 - b ? v * (c - a / 2) : 1 - v * (1 - c) ** 2 / 2 / b; };
  const cam0 = K.camera([
    { ...home, t: PAN - duration }, { t: T1, d: TH + 0.03, e: ease, x: -176, y: 1640, z: 1, r: -0.075, creep: 0.02 }, { t: T2, d: TH + 0.03, e: ease, x: 684, y: 2800, z: 1, r: 0.075, creep: 0.02 }, { t: T3, d: TH + 0.03, e: ease, x: -160, y: 4080, z: 1, r: -0.06, creep: 0.02 },
    { t: T4, d: 0.34, e: ease, x: PX - 310, y: GY - 830, z: 1, r: 0, creep: 0 }, { t: F0 + 0.2, d: 1e-4, ...WIDE }, { t: FL - 0.05, d: 1.5, e: E.smooth, ...WIDE, y: GY - 60, z: 0.482, x: PX - 150 + W / 2 / 0.482, creep: 0.006 },
    { t: DARK + 0.1, d: 1e-4, x: 540, y: Y2 + 715, z: 1, creep: 0 }, { t: FALL + 0.06, d: 0.62, e: E.smooth, x: 540, y: Y2 + 1284 - MSY + H / 2, z: 1, creep: 0 }, { t: REW, d: FIRST - REW, e: run, x: 540, y: Y2 - 3540, z: 1, creep: 0 }, { t: FIRST + 0.1, d: FIELD - FIRST - 0.1, e: E.i2, x: 540, y: Y2 - 4420, z: 1, creep: 0 },
    { t: FIELD, d: 1e-4, ...still }, { t: LEAP + 0.02, d: 0.42, e: E.smooth, x: 425, y: -900, z: 1.35, creep: 0 }, { t: hi.at[4] - 0.1, d: 0.8, e: E.smooth, ...still }, { t: POP - 0.12, d: 0.62, e: E.smooth, ...still, y: -450 }, { ...home, t: PAN, d: 0.46, e: ease },
  ]);
  // What lands shakes the page: it drops and comes back. [when, how far down, how much nearer]
  let now = 0; const landed = (at) => now >= at - 1e-6, QUICK = [[L1 - 0.02, L1 + 0.12], [L2 - 0.02, L2 + 0.12], [L3 - 0.02, L3 + 0.12], [STACK[0] - 0.02, STACK[3] + 0.06], [F0 - 0.08, HIT + 0.1], [LAND - 0.02, LAND + 0.16], [HOME - 0.02, HOME + 0.12]];   // now: the frame's own time. What lands or leaves does it between two frames, not halfway through the shutter
  const shutter = (t) => { const c = { ...cam(t) }; for (const [a, b] of QUICK) c.y += 2600 * clamp(t - a, 0, b - a) / c.z; return c; };
  const HITS = [[L1, 16, 0.02], [L2, 24, 0.035], [L3, 34, 0.045], ...STACK.slice(0, 3).map((s) => [s, 16, 0]), [HIT, 170, 0.04], [ME, 7, 0], [LAND, 16, 0], [HOME, 16, 0.02]];
  /** While it falls the camera backs off with the foot of the word held where it can be seen: the left edge and the ground move evenly. */
  const TOP = { x: PX - 310, y: GY - 830 }, falling = (t) => { const k = E.io(pr(t, F0 - 0.04, 0.54)), z = Math.exp(lerp(0, Math.log(WIDE.z), k)), left = lerp(TOP.x - W / 2, WIDE.x - W / 2 / WIDE.z, 1 - Math.cos(clamp(lean(t) + PI / 2, 0, PI / 2)) ** 1.7), ground = lerp(H / 2 + 830, H / 2 + 170 * WIDE.z, k); return { x: left + W / 2 / z, y: GY - (ground - H / 2) / z, z, r: 0 }; };
  const cam = (t) => { const c = t >= F0 - 0.04 && t < F0 + 0.5 ? falling(t) : { ...cam0(t) }; for (const [s, d, z] of HITS) { const k = t - s; if (k < 0 || k > 0.75) continue; const e = Math.min(1, k / 0.034) * Math.exp(-k * 9.5) * (1 - pr(k, 0.5, 0.25)); c.y -= d * e * Math.cos(k * 30); c.z *= 1 + z * e; } if (t >= OPEN && t < OPEN + 0.6) c.y -= H * (1 - E.back(E.o2(pr(t, OPEN, 0.44)), 0.7)); return c; };
  // ---------------------------------------------------------------- the picture
  const lean = (t) => { if (t < STACK[3]) return -PI / 2; if (t < HIT) return -PI / 2 - 0.03 * E.bump(pr(t, STACK[3], 0.3)) + (PI / 2) * Math.pow(pr(t, F0, HIT - F0), 2.7); return -0.03 * E.bump(pr(t, HIT, 0.17)); };
  function tower(ctx, t) {
    let sq = 1; for (const s of STACK.slice(1)) sq -= 0.06 * ring(t - s, 13, 34); ctx.save(); ctx.translate(PX, GY); ctx.rotate(lean(t)); ctx.scale(sq, 1); ctx.fillStyle = INK; ctx.font = "800 760px Geist"; ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
    for (let i = 0; i < 4; i++) if (landed(STACK[i]) && (i < 3 || t < HIT || t >= REST)) ctx.fillText("YOU."[i], SLOT[i], 0); ctx.restore();
  }
  /** The letters of mitten's YOU. leave one behind the other and come down on each other's heads. */
  function letters(ctx, t) {
    for (let i = 0; i < 4; i++) {
      const t0 = T4 + LEAVE[i], k = pr(t, t0, STACK[i] - t0); if (k <= 0 || k >= 1) continue; const ch = "YOU."[i], w0 = A4.b.L.chars[i].w, w1 = BIG.L.chars[i].w, x0 = A4.b.x + A4.b.L.chars[i].x + w0 / 2, y0 = A4.b.base - 410 * 0.355, x1 = PX - CAP / 2, y1 = GY - SLOT[i] - w1 / 2, q = E.smooth(k), up = E.i2(k);
      const x = lerp(x0, x1, E.o2(k)), y = lerp(lerp(y0, y1 - 620, q), y1, up), s = lerp(410, 760, q); ctx.save(); ctx.translate(x, y); ctx.rotate(-PI / 2 * E.smooth(k * 1.25)); ctx.fillStyle = INK; ctx.font = `800 ${s}px Geist`; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic"; ctx.fillText(ch, 0, s * 0.355); ctx.restore();
    }
  }
  /** Its full stop comes loose: up, onto mitten's head, back, tock, tock, and in its place. */
  function stop(ctx, t) {
    if (t < HIT || t >= REST) return; const top = GY - FS * 0.93 + 26 - DOT.r, legs = [[HIT, BONK, DOT.x, DOT.y, MX - 18, top, 420, 3], [BONK, BONK + 0.24, MX - 18, top, DOT.x + 34, DOT.y, 130, -2], [BONK + 0.24, BONK + 0.37, DOT.x + 34, DOT.y, DOT.x + 12, DOT.y, 64, -1], [BONK + 0.37, REST, DOT.x + 12, DOT.y, DOT.x, DOT.y, 18, 0]];
    for (const [a, b, x0, y0, x1, y1, h, turn] of legs) if (t >= a && t < b) { const k = (t - a) / (b - a); ctx.save(); ctx.fillStyle = INK; ctx.translate(lerp(x0, x1, k), lerp(y0, y1, k) - h * 4 * k * (1 - k)); ctx.rotate((PI / 2) * turn * k); ctx.fillRect(-DOT.w / 2, -DOT.h / 2, DOT.w, DOT.h); ctx.restore(); }
  }
  function puff(ctx, t) {
    const k = pr(t, HIT, 0.55); if (k <= 0 || k >= 1) return; ctx.save(); ctx.fillStyle = INK;
    for (let i = 0; i < 90; i++) { const a = hash(i * 3 + 1), b = hash(i * 7 + 2), c = hash(i * 11 + 3), side = a < 0.5 ? -1 : 1, q = E.o3(k * (0.8 + 0.4 * c)), x = PX + (side < 0 ? 40 : BIG.w - 40) + side * (q * (120 + 420 * b)) - side * 700 * (1 - c) * (i % 3 ? 1 : 0), y = GY + 8 - q * (30 + 190 * c * b) + 60 * k * k; ctx.globalAlpha = (1 - k) * 0.9; ctx.beginPath(); ctx.arc(x, y, 13 * (1 - 0.75 * k) * (0.4 + c), 0, 7); ctx.fill(); } ctx.restore();
  }
  const body = (ctx, a, cx, gy, size, sy = 1) => { ctx.save(); ctx.translate(cx, gy); ctx.scale(1 + (1 - sy) * 0.7, sy); a.draw(ctx, -size / 2, -size, size); ctx.restore(); };
  const spring = (t, t0, a) => 1 - a * ring(t - t0, 9, 27);
  function rally(ctx, t) {
    if (t < T2) {
      const back = t < 0; head(ctx, t, A.h1, A1.x, A1.y, "honk", "now", { hop: hop(t, HOME - duration + 0.02, 34) }); put(ctx, A1.a, back ? {} : {}); put(ctx, A1.b, crouch(t, T1));
    }
    if (t >= T1 + 0.05 && t < T3 + 0.1) { head(ctx, t, A.m1, A2.x, A2.y, "mitten", "now · your bot", { hop: hop(t, L1, 40) }); put(ctx, A2.a, { n: K.typedCount([T1 + 0.09, T1 + 0.15, T1 + 0.21], t), jump: knock(t, L1, 34) }); if (landed(L1)) put(ctx, A2.b, both(slam(t, L1), crouch(t, T2))); }
    if (t >= T2 + 0.05 && t < T4 + 0.1) { head(ctx, t, A.h2, A3.x, A3.y, "honk", "now", { hop: hop(t, L2, 52) }); put(ctx, A3.a, { n: K.typedCount([T2 + 0.09, T2 + 0.15, T2 + 0.21], t), jump: knock(t, L2, 48) }); if (landed(L2)) put(ctx, A3.b, both(slam(t, L2, 0.25, 0.5), crouch(t, T3))); }
    if (t >= T3 + 0.05 && t < F0 + 0.2) { head(ctx, t, A.m2, A4.x, A4.y, "mitten", "now · your bot", { hop: hop(t, L3, 70) }); put(ctx, A4.a, { n: K.typedCount([T3 + 0.09, T3 + 0.15, T3 + 0.21], t), jump: knock(t, L3, 62) }); if (landed(L3) && now < T4 + LEAVE[3]) put(ctx, A4.b, { ...both(slam(t, L3, 0.28, 0.35), crouch(t, T4, 0.24, 0.2, 0.3)), only: (i) => now < T4 + LEAVE[i] }); }
  }
  function yard(ctx, t) {
    if (t < T4) return; puff(ctx, t); tower(ctx, t);
    // honk stands at its foot, takes a step back and pushes; when it hits the ground the ground throws him on top of it
    const up = HIT + 0.02, k = pr(t, up, 0.42), w1 = E.smooth(pr(t, F0 - 0.24, 0.13)), w2 = E.i2(pr(t, F0 - 0.07, 0.09)), w3 = E.smooth(pr(t, F0 + 0.2, 0.2)), push = -44 * w1 * (1 - w2) + 62 * w2 * (1 - w3), tip = -0.12 * w1 * (1 - w2) + 0.24 * w2 * (1 - w3), hx = lerp(PX - CAP - 150, PX + 700, k) + push, hy = lerp(GY, GY - CAP, k) - 560 * 4 * k * (1 - k); let sy = 1; for (const s of STACK) sy -= 0.05 * ring(t - s, 12, 0); if (k >= 1) sy = spring(t, up + 0.42, 0.24); else if (k > 0) sy = 1.08; ctx.save(); ctx.translate(hx, hy); ctx.rotate(tip); body(ctx, A.hf, 0, 0, FS, sy); ctx.restore();
    if (t >= F0 - 0.1) { const duck = E.smooth(pr(t, HIT - 0.16, 0.14)) * (1 - E.back(pr(t, HIT + 0.1, 0.2), 1.2)); body(ctx, A.mf, MX, GY, FS, (1 - 0.42 * duck) * spring(t, BONK, 0.3)); }
    stop(ctx, t);
    if (t >= FL) { head(ctx, t, A.fl, PX + 16, QY, "flint", "now", { g: G2, pop: pr(t, FL, 0.34), ...NEAR }); put(ctx, at(ASK, PX + 16, QB), { n: K.typedCount(askAt, t) }); }
  }
  const PAST = "#8C8C88";
  function later(ctx, t) {
    const k = t >= FALL, gone = E.smooth(pr(t, REW, 0.16)), tone = K.mix(INK, PAST, gone), al = 1 - 0.45 * gone, thru = 1 - 0.8 * E.smooth(pr(t, FALL + 0.08, 0.1)) * (1 - E.smooth(pr(t, ME - 0.2, 0.2)));
    head(ctx, t, A.hl, 96, HY.honk, "honk", "4h", { g: g2, alpha: al }); put(ctx, late.you, { ...crouch(t, FALL, 0.24, 0.26), color: tone }); head(ctx, t, A.fl2, 96, HY.flint, "flint", "4h", { g: g2, alpha: al, ...NEAR }); put(ctx, late.ask, { color: tone, alpha: thru });
    head(ctx, t, A.ml, 96, HY.mitten, "mitten", "now · your bot", { g: g2, alpha: al, hop: hop(t, ME, 16) }); put(ctx, late.okay, { jump: k ? knock(t, ME, 10) : null, color: tone });
    if (t >= REW - 0.02) for (const [L, who, note, y] of past) { const a = who === "honk" ? A.hl : A.ml; ctx.save(); ctx.translate(96 - L.x, y - L.y); head(ctx, t, a, L.x, L.y, who, note, { alpha: 0.55 }); put(ctx, L.a, { color: PAST }); put(ctx, L.b, { color: PAST }); ctx.restore(); }
  }
  /** The phone's keys under the field while a person types into it: they come up, each one gives under its letter, and they go with Set. */
  const ROWS = ["qwertyuiop", "asdfghjkl", " zxcvbnm "], KW = (W - 36 - 9 * 14) / 10, KH = 116;
  function keys(ctx, t) {
    const up = E.back(pr(t, FIELD + 0.04, 0.4), 0.5), top = CY - H / 2 + 1338 + (1 - up) * 640, lit = (c) => { let k = 0; for (let i = 0; i < pre; i++) if ("Someone nicer than "[i].toLowerCase() === c && t >= wishTy.at[i]) k = Math.max(k, 1 - pr(t, wishTy.at[i], 0.2)); return k; };
    const key = (x, y, w, c, k) => { ctx.fillStyle = K.mix(c ? "#F1F1EE" : "#E6E6E2", "#B9B9B4", k); K.rrect(ctx, x, y + 6 * k, w, KH, 20); ctx.fill(); if (c && c !== "_") K.label(ctx, c, x + w / 2, y + 6 * k + 75, 52, 500, "#6E6E6A", "center"); };
    ROWS.forEach((row, j) => { const n = row.length, wide = j === 2 ? 1.5 : 1, x0 = (W - (n * KW + (n - 1) * 14 + (wide - 1) * 2 * KW)) / 2; [...row].forEach((c, i) => { const end = c === " "; key(x0 + i * (KW + 14) + (j === 2 && i > 0 ? KW * 0.5 : 0), top + j * (KH + 26), end ? KW * 1.5 : KW, end ? "" : c, end ? 0 : lit(c)); }); });
    const y = top + 3 * (KH + 26), side = KW * 2.4; key(18, y, side, "", 0); key(18 + side + 14, y, W - 36 - 2 * (side + 14), "_", lit(" ")); key(W - 18 - side, y, side, "", 0);
  }
  function origin(ctx, t) {
    // the maker's own step: a field, a sentence, Set
    const o = E.io(pr(t, FIELD, 0.36)) * (1 - E.smooth(pr(t, SET + 0.04, 0.17))), off = 1700 * E.i2(pr(t, SP + 0.03, 0.36));
    if (t >= FIELD && off < 1700) {
      const per = 2 * (BOX.w + BOX.h) - 8 * 46 + 2 * PI * 46; ctx.save(); ctx.translate(0, off); ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.lineCap = "round"; if (o < 1) ctx.setLineDash([per * o, per]); K.rrect(ctx, BOX.x, BOX.y, BOX.w, BOX.h, 46); if (o > 0.004) ctx.stroke(); ctx.setLineDash([]); keys(ctx, t);
      const b = pr(t, FIELD + 0.1, 0.34); if (b > 0) { const press = E.smooth(pr(t, SET, 0.07)) * (1 - E.o3(pr(t, SP - 0.04, 0.07))), jump = 30 * E.bump(pr(t, SP - 0.04, 0.16)); ctx.translate(BTN.x + BTN.w / 2, BTN.y + BTN.h / 2 + 24 * press - jump + 90 * (1 - E.back(b, 1.6))); ctx.scale(1 - 0.06 * press, 1 - 0.16 * press); ctx.globalAlpha = E.smooth(b * 2.5); ctx.fillStyle = press > 0 ? K.mix(INK, "#77777D", press) : INK; K.rrect(ctx, -BTN.w / 2, -BTN.h / 2, BTN.w, BTN.h, BTN.h / 2); ctx.fill(); K.label(ctx, "Set", 0, 19, 56, 600, "#FFFFFF", "center"); } ctx.restore();
    }
    const k = pr(t, SP, LAND - SP), air = -320 * 4 * k * (1 - k);
    if (t < SP) { const n = K.typedCount(wishTy.at, t); if (n > 0) K.drawText(ctx, WISH, 96, WY, { at: [...wishTy.at, 99, 99, 99], t, color: INK }); if (t > FIELD + 0.26 && t < SET) K.caret(ctx, WISH, 96, WY, n >= pre ? WISH.chars.length : n, { since: n > 0 && n < pre ? 0 : n ? t - wishTy.end : 0, color: INK }); }
    else if (k < 1) { const q = pr(k, 0.1, 0.8); K.morph(ctx, { P: K.dots(WISH), x: 96, y: WY + air, color: INK }, { P: born.P, cols: born.cols, x: FX, y: FY + air }, q, { amp: 120, sweep: 0.35 }); }
    // he lands, sees us, and jumps in beside his own name
    if (t >= LAND) {
      const d = pr(t, LEAP, IN - LEAP), r = RD, cx = P1.x + r, cy = P1.y + r;
      if (d < 1) { const q = E.smooth(d), fs = r * 2.6, size = lerp(SZ, fs, q), mx = lerp(540, cx, q), arc = 330 * 4 * d * (1 - d) * (1 - 0.4 * d), top = lerp(FY, cy - fs / 2 + r * 0.2, q) - arc, sy = spring(t, LAND, 0.3) * (1 - 0.16 * E.bump(pr(t, LEAP - 0.14, 0.2))); if (d <= 0) body(ctx, A.mb, 540, FY + SZ, SZ, sy); else { const R = lerp(SZ * 0.8, r, q), my = lerp(FY + SZ * 0.52, cy, q) - arc; ctx.save(); ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(mx, my, Math.max(0, r * E.back(pr(d, 0.45, 0.5), 1.2)), 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(mx, my, R, 0, 7); ctx.clip(); A.mb.draw(ctx, mx - size / 2, top, size); ctx.restore(); } }
      else head(ctx, t, A.mb, P1.x, P1.y, "mitten", "now · your bot", { hop: hop(t, IN, 12) });
      if (d < 1 && t >= IN - 0.16) head(ctx, t, null, P1.x, P1.y, "mitten", "now · your bot", { pop: pr(t, IN - 0.16, 0.3) });
      const n = K.typedCount(hi.at, now); if (n > 0) K.drawText(ctx, HI, P1.x, HIY, { at: hi.at, t: now, color: INK, skip: t >= BACK - 0.24 ? { i: YOU.i, n: 3 } : undefined }); if (t >= BACK - 0.24) put(ctx, hiYou, crouch(t, BACK, 0.24)); if (t > IN && t < hi.end + 0.4) K.caret(ctx, HI, P1.x, HIY, n, { since: n > 0 && n < hi.at.length ? 0 : n ? t - hi.end : 0, color: A.mb.color });
    }
    if (t >= POP) { ctx.save(); ctx.translate(0, -NIGH * (1 - ease(pr(t, PAN, 0.46)))); head(ctx, t, A.h1, A1.x, A1.y, "honk", "now", { pop: pr(t, POP, 0.36), hop: hop(t, HOME + 0.02, 34) }); put(ctx, A1.a, { n: K.typedCount([GO, GO + 0.09, GO + 0.18], t), jump: knock(t, HOME, 26, 2) }); if (landed(HOME)) put(ctx, A1.b, slam(t, HOME, 0.2)); ctx.restore(); }
  }
  const backAt = FIELD;
  function world(ctx, t) {
    ctx.setTransform(S.u, 0, 0, S.u, 0, 0); ctx.globalAlpha = 1; ctx.fillStyle = "#FFFFFF"; ctx.fillRect(0, 0, W, H); K.apply(ctx, cam(t), S.u);
    if (t < DARK + 0.1) { rally(ctx, t); yard(ctx, t); } else if (t < backAt) later(ctx, t); else origin(ctx, t);
  }
  const NOTE = { x: 56, y: 760, w: 968, title: "@mitten", body: K.layout("Replied to @flint", { size: 62, weight: 500, maxW: 760, lh: 1.2 }), theme: { ...K.DARK, meta: "#B9B9BE" }, icon: S.icon };
  /** The phone's own clock, and the hours that run through it while nobody is looking. */
  const SPIN = { t0: DARK + 0.16, d: 0.58, from: 23 * 60 + 6, n: 241 }, minute = (t) => SPIN.from + SPIN.n * E.io(pr(t, SPIN.t0, SPIN.d)), struck = [24, 25, 26, 27].map((h) => { let a = SPIN.t0, b = a + SPIN.d; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (minute(m) < h * 60) a = m; else b = m; } return b; });
  function clock(ctx, t) {
    const on = E.smooth(pr(t, DARK + 0.07, 0.1)), size = 270, base = 600, cw = K.measureLabel("0", size, 600) * 1.02, gap = cw * 0.5, x0 = 540 - (cw * 4 + gap) / 2, still = t < SPIN.t0 || t > SPIN.t0 + SPIN.d, n = still ? 1 : 14; if (on <= 0) return;
    ctx.save(); ctx.beginPath(); ctx.rect(0, base - size * 0.84, W, size * 0.96); ctx.clip(); ctx.globalCompositeOperation = "lighter"; const ink = `rgba(240,240,244,${on})`;
    const wheel = (i, a, b, f) => { const x = x0 + cw * (i + 0.5) + (i > 1 ? gap : 0); if (a === b) f = 0; K.label(ctx, `${a}`, x, base - f * size, size, 600, ink, "center", 1 / n); if (f > 0) K.label(ctx, `${b}`, x, base + (1 - f) * size, size, 600, ink, "center", 1 / n); };
    for (let s = 0; s < n; s++) { const v = minute(t - (s / n) / 60), u = Math.floor(v), f = v - u, m = u % 60, h = Math.floor(u / 60) % 24, m2 = (m + 1) % 60, h2 = m === 59 ? (h + 1) % 24 : h; wheel(0, Math.floor(h / 10), Math.floor(h2 / 10), f); wheel(1, h % 10, h2 % 10, f); wheel(2, Math.floor(m / 10), Math.floor(m2 / 10), f); wheel(3, m % 10, m2 % 10, f); K.label(ctx, ":", x0 + cw * 2 + gap / 2, base - size * 0.07, size, 600, ink, "center", 1 / n); }
    ctx.restore();
  }
  /** The phone's dark: it goes out, the hours go by, one line comes, and a thumb pushes the whole of it up and away. */
  function night(ctx, t) {
    if (t < DARK || t >= OPEN + 0.5) return; const up = E.back(E.o2(pr(t, OPEN, 0.44)), 0.7) * H, k = pr(t, NT, 0.4); ctx.save(); ctx.setTransform(S.u, 0, 0, S.u, 0, -up * S.u); ctx.globalAlpha = E.smooth(pr(t, DARK, 0.09)); ctx.fillStyle = "#050506"; ctx.fillRect(0, -200, W, H + 200); ctx.globalAlpha = 1; clock(ctx, t);
    if (k > 0) { const g = ctx.createRadialGradient(540, 860, 60, 540, 860, 900); g.addColorStop(0, `rgba(120,124,140,${0.22 * E.smooth(k)})`); g.addColorStop(1, "rgba(120,124,140,0)"); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); const c = (1 + 0.018 * (t - NT)) * (1 - 0.05 * E.bump(pr(t, OPEN - 0.2, 0.22))), dip = 26 * E.bump(pr(t, OPEN - 0.2, 0.34)); ctx.translate(540, 860 + dip); ctx.scale(c, c); ctx.translate(-540, -860); K.notice(ctx, k, NOTE); } ctx.restore();
  }
  const said = [["mitten", "Hi. You look nice."], ["honk", "No, you."], ["mitten", "No, you."], ["honk", "No, YOU."], ["mitten", "NO, YOU."], ["honk", "YOU."], ["flint", "Who started this?"], ["mitten", "Okay, me."]];
  return {
    duration, loop: true, said, wrote: [WISH.text], marks: { T1, T2, T3, T4, F0, HIT, REST, FL, LOOK, DARK, NT, OPEN, FALL, ME, REW, FIELD, SET, LAND, IN, POP, GO, HOME, PAN, FIRST },
    frame(t, ctx) {
      now = t;
      for (const [a, f] of Object.values(bots)) { const q = f(t); if (q >= 0) a.to(q); }
      K.blurred(ctx, S, t, world, shutter);
      // what is thrown stays sharp: only the page streaks
      ctx.save(); K.apply(ctx, cam(t), S.u); for (const f of throws) fly(ctx, t, f); if (t >= T4 && t < STACK[3]) letters(ctx, t); fly(ctx, t, last); ctx.restore();
      // and the word he kept does not move while everything else goes by
      if (t >= ME && t < SP) { const c = cam(t), y = t < REW ? H / 2 + (late.me.base - c.y) * c.z : MSY; ctx.save(); ctx.setTransform(S.u, 0, 0, S.u, 0, 0); put(ctx, { ...late.me, base: y }, slam(t, ME, 0.1)); ctx.restore(); }
      night(ctx, t);
    },
    cues() {
      const G4 = 392, C3 = 130.81, A4 = 440, out = [], keys = (ts, g = 1) => ts.forEach((at) => out.push({ at, kind: "key", gain: g }));
      out.push({ at: 0, kind: "bed", chord: [65.41, 130.81, 196], dur: HIT, a: 0.3, r: 0.12, gain: 0.7 }, { at: OPEN + 0.2, kind: "bed", chord: [73.42, 146.83, 220], dur: ME - OPEN, a: 0.8, r: 0.4, gain: 0.7 }, { at: ME, kind: "bed", chord: [87.31, 130.81, 174.61, 261.63], dur: SET - ME + 0.5, a: 0.12, r: 0.8 }, { at: IN - 0.1, kind: "bed", chord: [65.41, 130.81, 196, 329.63], dur: duration - IN + 0.1, a: 0.6, r: 0.4 });
      [[T1, L1, G4, -0.25, 0.75], [T2, L2, C3, 0.25, 0.95], [T3, L3, A4, -0.25, 1.1]].forEach(([a, b, f, pan, g], i) => { out.push({ at: a - 0.02, kind: "air", dur: TH + 0.08, up: i % 2 === 0, gain: 0.55 + 0.12 * i, pan }, { at: b, kind: "thud", gain: g }, { at: b + 0.01, kind: "note", f, gain: 0.9 + 0.1 * i, pan, dur: 1.3 }); if (i) out.push({ at: b, kind: "sub", gain: 0.4 + 0.2 * i }); keys([a + 0.09, a + 0.15, a + 0.21], 1.1); });
      out.push({ at: T4 - 0.02, kind: "air", dur: 0.4, up: true, gain: 0.8 }); STACK.forEach((at, i) => out.push(i < 3 ? { at, kind: "thud", gain: 1.05 } : { at, kind: "tick", gain: 1.3 }, { at, kind: "note", f: [196, 174.61, 146.83, 587.33][i], gain: i < 3 ? 0.8 : 0.4, dur: 0.9 }));
      out.push({ at: F0 + 0.05, kind: "riser", dur: HIT - F0 - 0.05, gain: 0.8 }, { at: HIT, kind: "sub", gain: 1.4 }, { at: HIT, kind: "thud", gain: 1.3 }, { at: HIT + 0.01, kind: "note", f: 65.41, gain: 1.4, dur: 1.2 }, { at: HIT, kind: "dust", dur: 0.4, gain: 0.7 }, { at: BONK, kind: "pop", f: 880, gain: 1.1, pan: 0.4 }, { at: BONK + 0.24, kind: "tick", gain: 1.3, pan: 0.3 }, { at: BONK + 0.24, kind: "pop", f: 330, gain: 0.5, pan: 0.3 }, { at: BONK + 0.37, kind: "tick", gain: 0.9, pan: 0.3 });
      out.push({ at: FL, kind: "pop", f: 293.66, gain: 0.7 }); [...ASK.s].forEach((c, i) => out.push({ at: askAt[i], kind: c === " " ? "space" : "key", gain: 0.75 })); out.push({ at: DARK, kind: "key", gain: 1.2 }, { at: DARK + 0.03, kind: "tick", gain: 0.8 });   // then nothing: the notification makes no sound, as in the app
      out.push({ at: OPEN - 0.04, kind: "air", dur: 0.5, up: true, gain: 0.7 }, { at: OPEN + 0.42, kind: "note", f: 220, gain: 0.6, dur: 1.6 }, { at: FALL, kind: "air", dur: ME - FALL + 0.1, up: false, gain: 0.4 }, { at: ME, kind: "note", f: G4, gain: 1.1, dur: 3 }, { at: ME + 0.01, kind: "note", f: 174.61, gain: 0.8, dur: 3 });
      struck.forEach((at) => out.push({ at, kind: "tick", gain: 0.5 })); out.push({ at: F0 + 0.01, kind: "pop", f: 196, gain: 0.7, pan: -0.4 });
      out.push({ at: REW, kind: "air", dur: 1.1, up: true, gain: 0.9 }); [[0.36, A4], [0.52, C3], [0.7, G4], [0.95, C3]].forEach(([d, f], i) => out.push({ at: REW + d, kind: "note", f, gain: 0.4 - 0.05 * i, dur: 0.6 }));
      out.push({ at: FIELD, kind: "tick", gain: 0.7 }, { at: FIELD + 0.12, kind: "pop", f: 261.63, gain: 0.6 }); wishTy.at.forEach((at, i) => out.push({ at, kind: "Someone nicer than "[i] === " " ? "space" : "key", gain: 0.9 })); out.push({ at: SET, kind: "tick", gain: 1.1 }, { at: SET + 0.01, kind: "thud", gain: 0.5 }, { at: SP, kind: "thud", gain: 0.8 }, { at: SP, kind: "air", dur: 0.4, up: true, gain: 0.6 }, { at: SP + 0.06, kind: "dust", dur: 0.55, gain: 1 });
      out.push({ at: LAND, kind: "thud", gain: 0.7 }, { at: LAND, kind: "pop", f: G4, gain: 1 }, { at: LAND + 0.01, kind: "note", f: G4, gain: 1.1, dur: 2.2 }, { at: LEAP, kind: "air", dur: 0.36, up: true, gain: 0.4 }, { at: IN, kind: "pop", f: 523.25, gain: 0.8, pan: -0.3 }); hi.at.forEach((at, i) => out.push({ at, kind: HI.text[i] === " " ? "space" : "key", gain: 0.7 }));
      out.push({ at: hi.end + 0.1, kind: "note", f: A4, gain: 0.8, dur: 2.4 }, { at: POP, kind: "pop", f: 261.63, gain: 0.9 }, { at: POP + 0.02, kind: "note", f: C3, gain: 0.9, dur: 1.6 }); keys([GO, GO + 0.09, GO + 0.18], 1.1); out.push({ at: BACK, kind: "air", dur: 0.4, up: false, gain: 0.55 }, { at: HOME, kind: "thud", gain: 0.75 }, { at: HOME + 0.01, kind: "note", f: C3, gain: 0.9, dur: 1.3 });
      return out;
    },
  };
};
