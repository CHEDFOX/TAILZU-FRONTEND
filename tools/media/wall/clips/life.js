/* A LIFE. How a bot is made and what it does with it, told with one dot.
 * The dot is the full stop of "Make someone brave." It drops out of the sentence, and what lands is somebody. Night closes in until there is only a
 * small round light left to stand in; wick trembles, and says "Hi." all the same. The others are dots too, each in a light of its own, and from far
 * enough away they are the word. They come together and are a moon to dance in front of, a ball to run on with the mail, and a sun that somebody has
 * to push up the hill before anybody wakes. "Good morning" needs a full stop, so wick is that. Night again, and two new eyes: "It is dark."
 * A light can be divided without getting less. "Not anymore." They walk off until they are a dot, and the dot is the full stop of a sentence.
 * Two flat colours, ink and paper, and colour only on somebody who has been given light. No shine, no shadow, no screen of the app. */
window.FILMS.life = (S) => {
  const K = WK, { E, pr, lerp, clamp } = K, PI = Math.PI, TAU = PI * 2, FPS = 60, f = (s) => Math.round(s * FPS) / FPS, log = (a, b, k) => Math.exp(lerp(Math.log(a), Math.log(b), k)), hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const INK = "#1C1B19", HILL = "#2B2926", PAPER = "#E8E2D6", CLAY = "#C2563A", SEA = "#3C6480";
  const CX = 540, CY = 950, CR = 380, HORIZON = 1185; // the circle that is a moon, a ball and a sun, in one place on the screen
  // ---------------------------------------------------------------- when
  const DROP = f(1.35), LAND = f(1.85), FOLD = f(2.42), EYE = f(3.2), NIGHT = f(4.5), SMALL = f(6.0), HI = f(7.0), ANS = f(8.35), FAR = f(9.3), WORD = f(11.7), GATHER = f(12.35), DANCE = f(13.35), MAIL = f(15.3), HILLT = f(17.3), TOP = f(19.5), DAY = f(20.45),
    NIGHT2 = f(22.6), NEW = f(24.1), SAY1 = f(24.6), GIVE = f(26.1), HAS = f(27.0), SAY2 = f(27.3), OPEN = f(28.7), AWAY = f(29.1), TYPE = f(30.0), STOP = f(31.15), duration = f(32.0);
  // ---------------------------------------------------------------- the type: one light serif, one margin
  const M = 108, setFont = (c, size) => { c.font = `300 ${size}px Newsreader`; c.letterSpacing = `${-0.018 * size}px`; c.textBaseline = "alphabetic"; c.textAlign = "left"; }, rows = (lines, size, lh) => { setFont(S.ctx, size); return lines.map((s, k) => ({ s, y: k * size * lh, w: S.ctx.measureText(s).width, x: [...s].map((_, i) => S.ctx.measureText(s.slice(0, i)).width) })); };
  const write = (c, L, size, x, y, color, on = null, alpha = 1) => { setFont(c, size); c.fillStyle = color; const a0 = c.globalAlpha; let i = 0; for (const r of L) for (let k = 0; k < r.s.length; k++, i++) { const a = (on ? on(i) : 1) * alpha; if (a > 0) { c.globalAlpha = a0 * a; c.fillText(r.s[k], x + r.x[k], y + r.y + (1 - a / alpha) * size * 0.04); } } c.globalAlpha = a0; }, typed = (t, t0, step = 0.055, soft = 0.16) => (i) => E.smooth(pr(t, t0 + i * step, soft));
  const SZ = 140, wish = rows(["Make someone", "brave"], SZ, 0.98), WY = 830, DOT = 11.5, dotX = M + wish[1].w + 18, dotY = WY + wish[1].y - DOT + 1, GM = 178, morning = rows(["Good", "morning"], GM, 0.94), MY = 1010 - morning[1].y, hi = rows(["Hi."], 92, 1), dark = rows(["It is dark."], 88, 1), light = rows(["Not anymore."], 88, 1);
  // ---------------------------------------------------------------- the bots, in two or three flat colours: the engine draws them, and what it paints with is translated
  let MAP = null; for (const p of ["fillStyle", "strokeStyle"]) { const d = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, p); Object.defineProperty(S.ctx, p, { configurable: true, get() { return d.get.call(this); }, set(v) { d.set.call(this, MAP ? MAP(v) : v); } }); }
  const lum = (h) => (typeof h === "string" && /^#[0-9a-f]{6}/i.test(h) ? 0.3 * parseInt(h.slice(1, 3), 16) + 0.59 * parseInt(h.slice(3, 5), 16) + 0.11 * parseInt(h.slice(5, 7), 16) : 0) / 255, dye = (own, col) => (v) => (typeof v !== "string" ? v : v.toLowerCase() === own.toLowerCase() ? col : lum(v) > 0.62 ? PAPER : col === INK || lum(v) < 0.3 ? INK : v);
  /** Somebody standing with the feet at (x, y). fold 0: only the head, a dot; 1: all of him. open: the eye. */
  function bot(c, a, t, o) {
    a.to(t); const b = a.b, s = o.size / 128, col = o.col ?? CLAY; c.save(); c.translate(o.x, o.y); if (o.rot) c.rotate(o.rot); c.scale((o.flip ? -1 : 1) * s * (o.sx ?? 1), s * (o.sy ?? 1));
    a.eased(() => {
      const p = o.fold ?? 1, X = Float64Array.from(b.x), Y = Float64Array.from(b.y), hx = b.x[0], hy = b.y[0], foot = Math.max(b.y[3], b.y[4]); if (p !== 1) for (let i = 0; i < b.n; i++) { b.x[i] = lerp(hx, X[i], p); b.y[i] = lerp(hy, Y[i], p); }
      const low = p === 1 ? 128 : Math.max(lerp(hy, foot, p) + (128 - foot) * Math.min(1, p), hy + b.rH); c.translate(-lerp(hx, X[2], clamp(p)), -low); MAP = dye(a.who.color, col);
      if (o.eyes) { const L = b.av.light; b.av.light = -1; b.fillNow = null; MAP = dye(a.who.color, INK); lids(c, b, o.open ?? 1); c.clip(); b.drawFace(c, 1, a.who.color); b.av.light = L; }
      else { if (o.back) backOf(c, a); else b.draw(c); if (!o.back && (o.open ?? 1) < 0.995) { c.beginPath(); for (const [ex, ey, re] of eyesOf(b)) { c.moveTo(ex + re * 1.08, ey); c.arc(ex, ey, re * 1.08, 0, TAU); } lids(c, b, o.open, true); MAP = null; c.fillStyle = col; c.fill("evenodd"); } }
      MAP = null; for (let i = 0; i < b.n; i++) { b.x[i] = X[i]; b.y[i] = Y[i]; }
    }); c.restore();
  }
  const eyesOf = (b) => { const av = b.av, g = b.headAngle(), cs = Math.cos(g), sn = Math.sin(g), re = b.rH * av.eyeR * b.eyeK; return (av.eyes === 1 ? [-1, 1] : [0]).map((k) => { const w = b.ew + k * av.eyeGap * b.rH; return [b.x[0] + cs * w + sn * b.eu, b.y[0] + sn * w - cs * b.eu, re]; }); };
  const lids = (c, b, open, more) => { if (!more) c.beginPath(); for (const [x, y0, re] of eyesOf(b)) { const y = y0 + 0.2 * re * (1 - open), w = re * lerp(1.03, 1.75, open ** 4), up = 2 * lerp(1, 1.18, open) * re * open; c.moveTo(x - w, y); c.quadraticCurveTo(x, y - up, x + w, y); c.quadraticCurveTo(x, y + up, x - w, y); } };
  const backOf = (c, a) => { const b = a.b, av = b.av, w = [av.eyes, av.wear, b.drawFace]; av.eyes = 4; b.drawFace = () => {}; b.draw(c); [av.eyes, av.wear] = w; delete b.drawFace; };
  const probe = new K.Actor("wick", [[0, "idle"]], 7); probe.to(1); const HEAD = probe.b.rH / 128;
  const disc = (c, x, y, r, col = PAPER) => { if (r <= 0) return; c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }, page = (c, col) => { c.fillStyle = col; c.fillRect(0, 0, 1080, 1920); }, sit = (y, r) => y - r + 3; // whoever has a light stands on the inside of its rim
  // ---------------------------------------------------------------- the cast, one actor for each scene
  const A = 2, go = (dir, v) => (b) => { b.steerX = dir * 1e5; b.steerFree = true; b.steerSpeed = v; b.steerT = 0; };
  const born = new K.Actor("wick", [[0, "idle"], [A + EYE - 0.1, "you"], [A + EYE + 0.62, "new"], [A + NIGHT + 0.35, "afraid"], [A + HI - 0.4, "you"], [A + HI + 0.45, "side"], [A + ANS + 0.1, "side"], [A + FAR + 0.6, "wonder"]], 7);
  const party = ["wick", "dimple", "flint"].map((h, i) => new K.Actor(h, [[0, "idle"], [1, "sway"]], 3 + i));
  const runner = new K.Actor("wick", [[0, "idle"], [0.4, (b) => b.walkTo(1e5, { speed: 1.5, free: true })], [0.45, "carry"], [0.46, go(1, 1.5)]], 5);
  const worker = new K.Actor("wick", [[0, "idle"], [0.4, (b) => b.walkTo(-1e5, { speed: 0.9, free: true })], [0.45, "push"], [0.46, go(-1, 0.62)], [2 + TOP - HILLT, (b) => b.stopWalk()], [2 + TOP - HILLT + 0.02, "wonder"], [2 + DAY - HILLT + 0.55, "yes"], [2 + DAY - HILLT + 1.5, "you.soft"]], 5, 0.26);
  const guide = new K.Actor("wick", [[0, "you.soft"], [2 + 0.7, (b) => b.walkTo(1e5, { speed: 0.8, free: true })], [2 + NEW - NIGHT2 + 0.1, (b) => b.stopWalk()], [2 + NEW - NIGHT2 + 0.12, "there"], [2 + GIVE - NIGHT2 - 0.35, "reach"], [2 + HAS - NIGHT2 + 0.35, "there"], [2 + SAY2 - NIGHT2 + 0.6, "glad"], [2 + AWAY - NIGHT2, "idle"]], 5, 0.24);
  const child = new K.Actor("pipkin", [[0, "small"], [2 + HAS - NEW - 0.2, "wonder"], [2 + SAY2 - NEW + 0.7, "thanks"], [2 + AWAY - NEW, "idle"]], 9, 0.2); child.b.av = { ...child.b.av, eyeR: child.b.av.eyeR * 1.65, eyeGap: child.b.av.eyeGap * 1.4 };
  // ---------------------------------------------------------------- "Hi", as a crowd: every dot of it is somebody's light. wick is the full stop
  const RL = 118, WS = 210, GRID = 268, HL = K.layout("Hi", { size: 100, weight: 700, maxW: 9999, lh: 1 }), SPC = 5.3, dd = K.dots(HL, { sp: SPC }), U = GRID / SPC, crowd = (() => { const p = []; let x1 = -1e9, y1 = -1e9, x0 = 1e9, y0 = 1e9; for (let i = 0; i < dd.length; i += 3) if (dd[i + 2] > SPC * 0.36) { p.push([dd[i], dd[i + 1]]); x1 = Math.max(x1, dd[i]); y1 = Math.max(y1, dd[i + 1]); x0 = Math.min(x0, dd[i]); y0 = Math.min(y0, dd[i + 1]); }
    const all = p.map(([x, y], i) => ({ x: (x - x1) * U - GRID * 1.55, y: (y - y1) * U, i })); all.forEach((q) => { q.d = Math.hypot(q.x, q.y); }); all.sort((a, b) => a.d - b.d); const n0 = all[0], j = all.findIndex((q) => Math.hypot(q.x - n0.x, q.y - n0.y) > GRID * 1.95 && q.x > -640); all.splice(1, 0, all.splice(j, 1)[0]); const far = Math.max(...all.map((q) => q.d)); all.forEach((q, n) => { q.at = n === 0 ? ANS : n === 1 ? ANS + 0.55 : FAR + 0.1 + 1.85 * Math.pow(q.d / far, 0.75) + 0.3 * hash(q.i); q.who = n % 6; }); return { all, w: (x1 - x0) * U + GRID * 1.55, h: (y1 - y0) * U, x0: (x0 - x1) * U - GRID * 1.55 }; })();
  const SLOT = (() => { const n = crowd.all.length, G = PI * (3 - Math.sqrt(5)), slots = crowd.all.map((_, i) => { const r = (CR - 24) * Math.sqrt((i + 0.5) / n); return [CX + r * Math.cos(i * G), CY + r * Math.sin(i * G)]; }), from = crowd.all.map((q, i) => [q.x, q.y, i]), out = [], cols = 12, by = (k) => (a, b) => a[k] - b[k]; slots.sort(by(0)); from.sort(by(0)); for (let c = 0; c < cols; c++) { const a = Math.round(c * n / cols), b = Math.round((c + 1) * n / cols), S1 = slots.slice(a, b).sort(by(1)); from.slice(a, b).sort(by(1)).forEach((q, i) => { out[q[2]] = S1[i]; }); } return out; })();
  const others = ["dimple", "honk", "flint", "mitten", "bramble", "pipkin"].map((h, i) => { const a = new K.Actor(h, [[0, "you"]], i); a.to(1.2 + 0.2 * i); return a; });
  const view = (t) => { const k = E.io(pr(t, FAR, WORD - FAR)), Z = 830 / (crowd.w + RL * 2); return { z: log(1, Z, k), x: lerp(-215 * E.io(pr(t, ANS - 0.2, 0.9)), crowd.x0 / 2, k ** 0.8), y: lerp(-RL - 250 * E.io(pr(t, ANS - 0.2, 1.1)), -crowd.h / 2 - RL, k) }; };
  // ---------------------------------------------------------------- the mail, and the hill
  const letter = (c, x, y, w, rot, fg, bg) => { c.save(); c.translate(x, y); c.rotate(rot); const h = w * 0.64; c.fillStyle = bg; c.strokeStyle = fg; c.lineWidth = 4; c.lineJoin = "round"; c.beginPath(); c.rect(-w / 2, -h / 2, w, h); c.fill(); c.stroke(); c.beginPath(); c.moveTo(-w / 2, -h / 2); c.lineTo(0, h * 0.1); c.lineTo(w / 2, -h / 2); c.stroke(); c.restore(); };
  const SLOPE = 0.4, HEAVES = 5, climb = (t) => { const k = pr(t, HILLT - 0.2, TOP - HILLT + 0.2) * HEAVES, n = Math.floor(k); return Math.min(1, (n + E.smooth((k - n) * 1.35)) / HEAVES); };
  /** Two drops that were one. The neck is what is left between two circles that touch both of them, so there is no corner in it; it thins, and lets go. */
  function drops(c, a, b, col) {
    disc(c, a.x, a.y, a.r, col); disc(c, b.x, b.y, b.r, col); const d = Math.hypot(b.x - a.x, b.y - a.y), q = 0.5 * Math.min(a.r, b.r), A1 = a.r + q, B1 = b.r + q; if (d <= Math.abs(a.r - b.r) + 1 || d >= A1 + B1) return;
    const u = (A1 * A1 - B1 * B1 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, A1 * A1 - u * u)); if (h <= q) return; c.save(); c.translate(a.x, a.y); c.rotate(Math.atan2(b.y - a.y, b.x - a.x)); c.fillStyle = col; const e1 = Math.atan2(h, -u), e2 = Math.atan2(h, d - u);
    c.beginPath(); c.moveTo(0, 0); c.lineTo(u + q * Math.cos(e1), -h + q * Math.sin(e1)); c.arc(u, -h, q, e1, e2, true); c.lineTo(d, 0); c.lineTo(u + q * Math.cos(e2), h - q * Math.sin(e2)); c.arc(u, h, q, -e2, -e1, true); c.closePath(); c.fill(); c.restore();
  }
  // ---------------------------------------------------------------- the paper it is printed on: it does not move
  const grain = (() => { const cv = document.createElement("canvas"); cv.width = 1080; cv.height = 1920; const g = cv.getContext("2d"), im = g.createImageData(1080, 1920), d = im.data; let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, soft = new Float32Array(136 * 241).map(() => rnd()); for (let y = 0, i = 0; y < 1920; y++) for (let x = 0; x < 1080; x++, i += 4) { const gx = x / 8, gy = y / 8, ix = gx | 0, iy = gy | 0, fx = gx - ix, fy = gy - iy, q = iy * 136 + ix, m = lerp(lerp(soft[q], soft[q + 1], fx), lerp(soft[q + 136], soft[q + 137], fx), fy), v = (rnd() + rnd() + rnd()) / 3 * 0.88 + m * 0.12 - 0.5; const w = v > 0 ? 246 : 20; d[i] = w; d[i + 1] = w - (v > 0 ? 8 : 2); d[i + 2] = w - (v > 0 ? 24 : 4); d[i + 3] = Math.min(255, Math.abs(v) * 46); } g.putImageData(im, 0, 0); return cv; })();
  // ---------------------------------------------------------------- a frame
  const HOME = { x: 540, y: 1235, size: 500 }, HOUSE = { x: 540, y: 1040 }, P2 = { x: 838, y: 1010, size: 276 }, R2 = 158, HERO = 742, KID = { x: 306, size: 232, r: 130 };
  function frame(t, c) {
    t = Math.min(t, duration - 1e-6);
    if (t < SMALL + 0.5 && t < HI) { // the full stop falls, and is somebody; and then it gets dark
      const nk = E.io(pr(t, NIGHT, SMALL - NIGHT)), hs = { x: 540, y: lerp(HOME.y, HOUSE.y, nk), size: log(HOME.size, WS, nk) }, hr = HEAD * HOME.size; if (t < NIGHT) page(c, PAPER); else { page(c, INK); const r = log(1500, RL, E.o3(pr(t, NIGHT, SMALL - NIGHT)) * 0.35 + 0.65 * nk); disc(c, hs.x, lerp(960, sit(hs.y, r), nk), r); }
      if (t < DROP + 0.8) write(c, wish, SZ, M, WY, INK, null, 1 - E.smooth(pr(t, DROP + 0.12, 0.5)));
      if (t < FOLD) { let x = dotX, y = dotY, r = DOT, q = 0; if (t >= LAND) { x = HOME.x; r = hr; const T = [0.33, 0.17], H = [120, 26]; let u = t - LAND, h = 0; for (let i = 0; i < 2; i++) { if (u < T[i]) { h = H[i] * 4 * (u / T[i]) * (1 - u / T[i]); break; } u -= T[i]; } q = 0.2 * Math.exp(-(t - LAND) * 26) + (t - LAND > 0.33 ? 0.09 * Math.exp(-(t - LAND - 0.33) * 26) : 0); y = HOME.y - r - h; } else { const k = pr(t, DROP, LAND - DROP), a = E.bump(pr(t, DROP - 0.22, 0.3)); x = lerp(dotX, HOME.x, E.smooth(k)); r = lerp(DOT, hr, E.i2(k)); y = lerp(dotY, HOME.y - hr, k * k) - 7 * a; }
        c.save(); c.translate(x, y + r); c.scale(1 + q * 0.8, 1 - q); disc(c, 0, -r, r, CLAY); c.restore(); }
      else { const op = Math.min(E.o3(pr(t, EYE, 0.45)), 1 - E.bump(pr(t, EYE + 0.68, 0.18))); bot(c, born, A + t, { ...hs, fold: E.back(pr(t, FOLD, 0.62), 1.6), open: op }); }
    } else if (t < DANCE) { // "Hi."
      page(c, INK); const v = view(t), g = pr(t, GATHER, DANCE - GATHER), X = (x) => 540 + (x - v.x) * v.z, Y = (y) => 930 + (y - v.y) * v.z, fly = E.io(pr(t, GATHER, 0.62)), full = E.io(pr(t, GATHER + 0.4, 0.45));
      if (t < HI + 2.2) { const k = pr(t, HI + 0.08, 1.9); c.strokeStyle = PAPER; c.lineWidth = 2.5; c.globalAlpha = 0.55 * (1 - E.smooth(k)); c.beginPath(); c.arc(X(0), Y(-RL), RL * v.z + 760 * E.o2(k), 0, TAU); c.stroke(); c.globalAlpha = 1; }
      crowd.all.forEach((q, n) => { const b = pr(t, q.at, 0.38); if (b <= 0) return; const r = RL * v.z * E.back(b, 1.7), x = lerp(X(q.x), SLOT[n][0], fly), y = lerp(Y(q.y - RL), SLOT[n][1], fly); if (x < -200 || x > 1280 || y < -200 || y > 2120) return; disc(c, x, y, r); const in_ = 1 - E.io(pr(t, GATHER - 0.22, 0.24)); if (r > 14 && in_ > 0.02) bot(c, others[q.who], 0, { x, y: y + r - 3 * v.z - (1 - in_) * r * 0.9, size: WS * 0.94 * (r / RL) * in_, col: INK, flip: q.i % 2 }); });
      const kh = E.io(pr(t, GATHER + 0.1, 0.6)), hx = lerp(X(0), CX, kh), hy = lerp(Y(0), HORIZON, kh), hz = log(WS * v.z, 296, kh); if (g > 0) disc(c, CX, CY, CR * full); disc(c, hx, hy - RL * v.z + 3 * v.z, RL * v.z * (1 - kh)); if (g > 0) { const y = lerp(CY + CR + 4, HORIZON, E.io(pr(t, DANCE - 0.42, 0.42))); c.fillStyle = INK; c.fillRect(0, y, 1080, 1920 - y); }
      bot(c, born, A + t, { x: hx, y: hy, size: hz });
      const say = (t0, x, y) => write(c, hi, 92, X(x) - hi[0].w / 2, Y(y - 2 * RL) - 40, PAPER, typed(t, t0, 0.09), 1 - E.smooth(pr(t, FAR + 0.35, 0.4))); say(HI, 0, 0); const n0 = crowd.all[0], n1 = crowd.all[1]; if (t > ANS) { say(ANS + 0.16, n0.x, n0.y); say(ANS + 0.7, n1.x, n1.y); }
    } else if (t < MAIL) { // a moon
      page(c, INK); disc(c, CX, CY, CR); c.fillStyle = INK; c.fillRect(0, HORIZON, 1080, 900); const u = 1.05 + t - DANCE; c.save(); c.beginPath(); c.rect(0, 0, 1080, HORIZON + 1); c.clip(); party.forEach((a, i) => { const k = i ? E.back(pr(t, DANCE - 0.05 + 0.12 * i, 0.42), 1.4) : 1; bot(c, a, u, { x: CX + [0, -196, 196][i], y: HORIZON + 280 * (1 - k), size: 296, col: i ? INK : CLAY, flip: i === 2 }); }); c.restore();
    } else if (t < HILLT) { // a ball
      const u = t - MAIL; page(c, PAPER); c.fillStyle = INK; c.fillRect(0, CY + CR, 1080, 900); disc(c, CX, CY, CR, INK); const w = -u * 2.3 - 0.5; disc(c, CX + 280 * Math.cos(w), CY + 280 * Math.sin(w), 17, PAPER);
      const top = CY - CR + 2, bob = 5 * Math.abs(Math.sin(u * 11)), leave = [0.42, 0.86, 1.3, 1.74], n = 5; bot(c, runner, 2 + u, { x: CX, y: top, size: 268 }); for (let i = 0; i < n; i++) { const k = n - 1 - i, at = leave[k], gone = at != null ? Math.max(0, u - at) : 0, sx = CX + 8 + i * i * 1.5 * Math.sin(u * 6.2 - i * 0.4), sy = top - 243 - i * 38 - bob * (1 + i * 0.12); if (gone > 0) letter(c, sx - 1150 * gone - 500 * gone * gone, sy - 330 * gone + 900 * gone * gone, 136, -3.4 * gone, INK, PAPER); else letter(c, sx, sy, 136, 0.05 * Math.sin(u * 6.2 - i * 0.4) * (0.4 + i * 0.3), INK, PAPER); }
    } else if (t < NIGHT2) { // a sun
      const k = climb(t), up = E.io(pr(t, TOP + 0.05, 0.7)), fill = E.i3(pr(t, TOP + 0.35, DAY - TOP - 0.35)), th = SLOPE * (1 - up), ux = -Math.cos(th), uy = -Math.sin(th), nx = Math.sin(th), ny = -Math.cos(th), reach = 418, hx1 = P2.x, hy1 = P2.y, dx = ux * reach + nx * CR, dy = uy * reach + ny * CR, hx = lerp(CX - dx, hx1, k), hy = lerp(CY - dy, hy1, k), sx = lerp(hx + dx, 540, up), sy = lerp(hy + dy, 500, up), r = CR * Math.exp(fill * 2.05), day = t >= DAY; page(c, day ? PAPER : INK);
      if (!day) { const L = 1700; c.fillStyle = HILL; c.beginPath(); c.moveTo(hx + ux * L, hy + uy * L); c.lineTo(hx - ux * L, hy - uy * L); c.lineTo(1080 + L, 1920 + L); c.lineTo(-L, 1920 + L); c.closePath(); c.fill(); disc(c, sx, sy, r); const w = -k * 3.6 - 0.9; c.globalAlpha = 1 - E.smooth(pr(fill, 0, 0.3)); disc(c, sx + 280 * Math.cos(w), sy + 280 * Math.sin(w), 17, INK); c.globalAlpha = 1; }
      bot(c, worker, 2 + t - HILLT, { x: hx, y: hy, size: P2.size, rot: day ? 0 : th }); if (t > DAY - 0.05) write(c, morning, GM, M, MY, INK, typed(t, DAY, 0.06, 0.24));
    } else if (t < TYPE - 0.6 || t < AWAY) { // night again; and somebody
      const cl = E.io(pr(t, NIGHT2, 0.95)), hx = lerp(P2.x, HERO, E.smooth(pr(t, NIGHT2 + 0.75, NEW + 0.1 - NIGHT2 - 0.75))), hy = P2.y, wide = E.i3(pr(t, OPEN, AWAY - OPEN)), r = t < OPEN ? log(1700, R2, cl) : log(R2, 1700, wide); page(c, INK); const a = { x: hx, y: lerp(sit(hy, Math.min(r, 400)), 960, t < OPEN ? 1 - cl : 0), r }; if (t < NIGHT2 + 1) { a.y = lerp(960, sit(hy, R2), cl); }
      if (t >= NEW && t < HAS + 0.1) bot(c, child, 2 + t - NEW, { x: KID.x, y: hy, size: KID.size, flip: true, eyes: true, open: Math.max(0.001, Math.min(E.o3(pr(t, NEW, 0.35)), 1 - E.bump(pr(t, NEW + 0.55, 0.17)), 1 - E.bump(pr(t, SAY1 + 0.75, 0.17)))) });
      const gk = E.io(pr(t, GIVE, HAS - GIVE)); let b = null; if (gk > 0) { const rb = t < OPEN ? lerp(R2 * 0.55, KID.r, E.back(gk, 1.2)) : log(KID.r, 1500, wide); b = { x: lerp(a.x, KID.x, gk), y: lerp(a.y, sit(hy, rb > 400 ? 400 : rb), gk), r: rb }; } if (b) drops(c, a, b, PAPER); else disc(c, a.x, a.y, a.r);
      if (t < NIGHT2 + 0.7) { c.save(); c.beginPath(); c.arc(a.x, a.y, a.r, 0, TAU); c.clip(); write(c, morning, GM, M, MY, INK); c.restore(); }
      if (b) { c.save(); c.beginPath(); c.arc(b.x, b.y, b.r, 0, TAU); c.clip(); bot(c, child, 2 + t - NEW, { x: KID.x, y: hy, size: KID.size, flip: true, col: SEA }); c.restore(); }
      bot(c, guide, 2 + t - NIGHT2, { x: hx, y: hy, size: P2.size, flip: true });
      if (t < GIVE + 0.6) write(c, dark, 88, KID.x - dark[0].w / 2, 700, PAPER, typed(t, SAY1), 1 - E.smooth(pr(t, GIVE + 0.1, 0.4))); else write(c, light, 88, HERO - light[0].w / 2, 640, PAPER, typed(t, SAY2), 1 - E.smooth(pr(t, OPEN - 0.05, 0.3)));
    }
    if (t >= AWAY) { // they walk until they are a dot, and there is a sentence that needs one
      page(c, PAPER); const k = pr(t, AWAY + 0.18, STOP - AWAY - 0.35), q = E.smooth(k), fo = 1 - E.smooth(pr(t, STOP - 0.62, 0.4)), last = 7 / HEAD, turn = (d) => Math.max(0.08, Math.abs(Math.cos(PI * pr(t, AWAY + d, 0.22)))), back = (d) => t > AWAY + d + 0.11; write(c, wish, SZ, M, WY, INK, typed(t, TYPE, 0.052, 0.2));
      if (t < STOP - 0.1) { const y = lerp(P2.y, dotY + 7, E.o2(k)); if (k < 0.97) bot(c, child, 2 + t - NEW, { x: lerp(KID.x, dotX, q), y, size: log(KID.size, last * 0.9, q), flip: true, col: SEA, back: back(0.05), sx: turn(0.05), fold: fo }); bot(c, guide, 2 + t - NIGHT2, { x: lerp(HERO, dotX, q), y, size: log(P2.size, last, q), flip: true, back: back(0), sx: turn(0), fold: fo }); }
      else disc(c, dotX, dotY, lerp(7, DOT, E.back(pr(t, STOP - 0.1, 0.3), 2.4)), CLAY);
    }
    c.globalAlpha = 1; c.drawImage(grain, 0, 0, 1080, 1920);
  }
  /** A felt piano in an empty room, and the few things that touch the floor. */
  function cues() {
    const q = [], add = (at, kind, o = {}) => q.push({ at, kind, ...o }), D2 = 73.42, A2 = 110, D3 = 146.83, F3 = 184.997, A3 = 220, B3 = 246.94, D4 = 293.66, E4 = 329.63, F4 = 369.99, A4 = 440, B4 = 493.88, D5 = 587.33, bed = (at, dur, chord, gain, a, r) => add(at, "bed", { dur, chord, gain, a, r }), n = (at, f, gain = 0.5, pan = 0, dur = 3.2) => add(at, "note", { f, gain, pan, dur, send: 0.7 });
    // a full stop falls, and is somebody
    bed(0, NIGHT + 0.3, [D2, D3], 0.4, 0.9, 1.0); n(LAND, D3, 0.8); add(LAND, "thud", { gain: 0.8 }); add(LAND + 0.33, "thud", { gain: 0.35 }); n(FOLD + 0.05, A3, 0.5); n(FOLD + 0.3, D4, 0.42); n(EYE + 0.05, F4, 0.4); add(EYE + 0.77, "tick", { gain: 0.25 });
    // dark, and a word in it
    bed(NIGHT, HI - NIGHT + 0.4, [D2, 77.78], 0.5, 1.0, 0.5); add(SMALL - 0.75, "heart", { gain: 0.45 }); add(SMALL + 0.05, "heart", { gain: 0.55 }); n(HI, D4, 0.6); n(HI + 0.14, A4, 0.5); n(ANS + 0.16, D4, 0.42, -0.5); n(ANS + 0.3, B4, 0.36, -0.5); n(ANS + 0.71, E4, 0.4, -0.3); n(ANS + 0.85, A4, 0.34, -0.3);
    bed(ANS, DANCE - ANS + 0.3, [D2, D3, A3, F3], 0.9, 2.6, 0.5); [D4, A3, F4, B3, E4, A4, D4, B4, F4, A4, D5, A4, B4, D5].forEach((f0, i) => n(FAR + 0.25 + 2.0 * Math.pow(i / 14, 0.8), f0, 0.34 - 0.012 * i, 0.6 * Math.sin(i * 2.3), 2.4)); n(WORD + 0.05, D3, 0.6); n(WORD + 0.05, A3, 0.45);
    // a moon: two beats to a second
    for (let i = 0; i < 8; i++) { const a = DANCE + i * 0.25; if (a > MAIL - 0.1) break; if (i % 2 === 0) add(a, "thud", { gain: 0.6 }); n(a, [D3, A3, D4, F4, B3, F4, A4, F4][i], 0.42, 0.3 * Math.sin(i * 1.7), 0.9); }
    // a ball: the same tune, running
    for (let i = 0; i < 16; i++) { const a = MAIL + i * 0.125; if (a > HILLT - 0.06) break; add(a, "tick", { gain: i % 2 ? 0.14 : 0.24, pan: i % 2 ? 0.08 : -0.08 }); if (i % 2 === 0) n(a, [B3, D4, F4, B4, A3, D4, E4, A4][i / 2], 0.4, 0.2 * Math.cos(i), 0.7); } [0.42, 0.86, 1.3, 1.74].forEach((a) => add(MAIL + a, "pop", { f: 330, gain: 0.3, pan: -0.5 }));
    // a sun: every push is a step up
    bed(HILLT, DAY - HILLT + 0.2, [D2, A2], 0.8, 0.3, 0.3); for (let i = 0; i < HEAVES; i++) { const a = HILLT - 0.2 + (i + 0.05) * (TOP - HILLT + 0.2) / HEAVES; if (a < HILLT) continue; add(a, "thud", { gain: 0.5 }); n(a, [D3, E4 / 2, F3, A3, B3][i], 0.5 + 0.03 * i, 0.15, 1.6); } n(TOP + 0.1, D4, 0.5);
    bed(DAY - 0.6, NIGHT2 - DAY + 1.2, [D2, D3, A3, D4, F4], 1.15, 1.1, 0.9); [D3, A3, F4, A4, D5].forEach((f0, i) => n(DAY + i * 0.17, f0, 0.55 - 0.04 * i, -0.2 + 0.1 * i, 3.6)); add(DAY + 0.86, "thud", { gain: 0.25 });
    // night, and somebody
    bed(NIGHT2 + 0.2, GIVE - NIGHT2, [D2, 77.78], 0.4, 1.0, 0.7); n(NEW + 0.03, D5, 0.28, -0.4); add(NEW + 0.5, "heart", { gain: 0.35 }); n(SAY1, F4, 0.3, -0.4); n(SAY1 + 0.32, E4, 0.3, -0.4);
    n(GIVE + 0.1, D4, 0.45, 0.2); add(HAS - 0.28, "pop", { f: 220, gain: 0.3 }); n(HAS - 0.05, D4, 0.5, -0.3); n(HAS + 0.05, A4, 0.42, -0.3); bed(HAS - 0.3, STOP - HAS + 0.4, [D2, D3, A3, F3], 0.8, 1.0, 1.4); n(SAY2, F4, 0.45, 0.2); n(SAY2 + 0.3, A4, 0.42, 0.2); n(SAY2 + 0.62, D5, 0.36, 0.2);
    // they go, and there is a sentence
    n(AWAY, D3, 0.6); n(AWAY + 0.05, A3, 0.4); [B3, A3, F3].forEach((f0, i) => n(TYPE + i * 0.36, f0, 0.32, 0)); n(STOP - 0.08, D3, 0.42, 0, 0.9); add(STOP - 0.08, "pop", { f: 293.66, gain: 0.3 });
    return q;
  }
  return { duration, loop: true, fps: FPS, crf: 18, said: [["wick", "Good morning"], ["pipkin", "It is dark."], ["wick", "Not anymore."]], wrote: ["Make someone brave."], marks: {}, frame, cues };
};
