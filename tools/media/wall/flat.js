/* The flat, matte look that `life` and `snag` are drawn in: ink, paper and clay, a face of type for every voice, and the app's own bots in two or
 * three flat colours. No light, no shine, no shadow. const { INK, PAPER, bot, rows, write, ... } = FLAT(S); FILMS.<film>.fonts = FLAT.fonts("plain", ...). */
(() => {
  // name of the face: [weight, family, how much larger than the plain one it is set, its spacing, the file]
  const F = "fonts/", FACES = {
    plain: ["300", "Newsreader", 1, -0.018, "../trailer/fonts/newsreader-latin-300-normal"], script: ["400", "Pinyon", 1.16, 0, F + "pinyon-script"], pixel: ["400", "Dot", 1, -0.02, F + "dotgothic16"], black: ["700", "Fraktur", 1.18, 0, F + "unifrakturcook"],
    neon: ["400", "Monoton", 0.94, 0, F + "monoton"], tall: ["400", "SixCaps", 1.12, 0.012, F + "six-caps"], fat: ["400", "Climate", 0.98, 0, F + "climate-crisis"], merry: ["400", "Shrikhand", 1, 0, F + "shrikhand"], deco: ["400", "Fascinate", 1, 0, F + "fascinate"],
    serif: ["400", "Gloock", 1, -0.015, F + "gloock"], grow: ["100", "Fraunces", 1, -0.01, F + "fraunces", "100 900"], round: ["400", "Bagel", 1, 0, F + "bagel-fat-one"], loud: ["400", "Anton", 1.04, 0.004, F + "anton"], sign: ["400", "Yesteryear", 1.16, 0, F + "yesteryear"],
    lime: ["400", "Limelight", 0.98, 0, F + "limelight"], soft: ["400", "Righteous", 1, 0, F + "righteous"], chunk: ["400", "Dela", 0.86, 0, F + "dela-gothic-one"], mono: ["400", "Major", 0.8, -0.02, F + "major-mono-display"],
  };
  window.FLAT = (S) => {
  const K = WK, { E, pr, lerp, clamp } = K, PI = Math.PI, TAU = PI * 2, INK = "#1C1B19", HILL = "#2B2926", PAPER = "#E8E2D6", CLAY = "#C2563A", SEA = "#3C6480";
  // ---------------------------------------------------------------- the type
  const setFont = (c, size, face = "plain", weight) => { const [w, name, k, sp] = FACES[face]; c.font = `${weight ?? w} ${size * k}px ${name}`; c.letterSpacing = `${(sp * size).toFixed(2)}px`; c.textBaseline = "alphabetic"; c.textAlign = "left"; };
  /** Lines of type. One is a string, or [string, face, size]. */
  const rows = (lines, size, lh, face, weight) => lines.map((l, k) => { const [s, fc = face, sz = size] = Array.isArray(l) ? l : [l]; setFont(S.ctx, sz, fc, weight); return { s, face: fc, size: sz, weight, y: k * size * lh, w: S.ctx.measureText(s).width, x: [...s].map((_, i) => S.ctx.measureText(s.slice(0, i + 1)).width - S.ctx.measureText(s[i]).width) }; });
  const write = (c, L, x, y, color, on = null, alpha = 1) => { c.fillStyle = color; const a0 = c.globalAlpha; let i = 0; for (const r of L) { setFont(c, r.size, r.face, r.weight); if (!on) { c.globalAlpha = a0 * alpha; if (alpha > 0) c.fillText(r.s, x + r.x[0], y + r.y); i += r.s.length; continue; } for (let k = 0; k < r.s.length; k++, i++) { const a = on(i) * alpha; if (a > 0) { c.globalAlpha = a0 * a; c.fillText(r.s[k], x + r.x[k], y + r.y + (1 - a / alpha) * r.size * 0.04); } } } c.globalAlpha = a0; }, typed = (t, t0, step = 0.055, soft = 0.16) => (i) => E.smooth(pr(t, t0 + i * step, soft));
  // ---------------------------------------------------------------- the bots, in two or three flat colours: the engine draws them, and what it paints with is translated
  let MAP = null; const hook = (ctx) => { for (const p of ["fillStyle", "strokeStyle"]) { const d = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, p); Object.defineProperty(ctx, p, { configurable: true, get() { return d.get.call(this); }, set(v) { d.set.call(this, MAP ? MAP(v) : v); } }); } return ctx; }; hook(S.ctx);
  const lum = (h) => (typeof h === "string" && /^#[0-9a-f]{6}/i.test(h) ? 0.3 * parseInt(h.slice(1, 3), 16) + 0.59 * parseInt(h.slice(3, 5), 16) + 0.11 * parseInt(h.slice(5, 7), 16) : 0) / 255, dye = (own, col) => (v) => (typeof v !== "string" ? v : v.toLowerCase() === own.toLowerCase() ? col : lum(v) > 0.62 ? PAPER : col === INK || lum(v) < 0.3 ? INK : K.mix(col, INK, 0.3));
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
  /** Two drops that were one. The neck is what is left between two circles that touch both of them, so there is no corner in it; it thins, and lets go. */
  function drops(c, a, b, col) {
    disc(c, a.x, a.y, a.r, col); disc(c, b.x, b.y, b.r, col); const d = Math.hypot(b.x - a.x, b.y - a.y), q = 0.5 * Math.min(a.r, b.r), A1 = a.r + q, B1 = b.r + q; if (d <= Math.abs(a.r - b.r) + 1 || d >= A1 + B1) return;
    const u = (A1 * A1 - B1 * B1 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, A1 * A1 - u * u)); if (h <= q) return; c.save(); c.translate(a.x, a.y); c.rotate(Math.atan2(b.y - a.y, b.x - a.x)); c.fillStyle = col; const e1 = Math.atan2(h, -u), e2 = Math.atan2(h, d - u);
    c.beginPath(); c.moveTo(0, 0); c.lineTo(u + q * Math.cos(e1), -h + q * Math.sin(e1)); c.arc(u, -h, q, e1, e2, true); c.lineTo(d, 0); c.lineTo(u + q * Math.cos(e2), h - q * Math.sin(e2)); c.arc(u, h, q, -e2, -e1, true); c.closePath(); c.fill(); c.restore();
  }
  // ---------------------------------------------------------------- the paper it is printed on: it does not move
  const grain = (() => { const cv = document.createElement("canvas"); cv.width = 1080; cv.height = 1920; const g = cv.getContext("2d"), im = g.createImageData(1080, 1920), d = im.data; let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, soft = new Float32Array(136 * 241).map(() => rnd()); for (let y = 0, i = 0; y < 1920; y++) for (let x = 0; x < 1080; x++, i += 4) { const gx = x / 8, gy = y / 8, ix = gx | 0, iy = gy | 0, fx = gx - ix, fy = gy - iy, q = iy * 136 + ix, m = lerp(lerp(soft[q], soft[q + 1], fx), lerp(soft[q + 136], soft[q + 137], fx), fy), v = (rnd() + rnd() + rnd()) / 3 * 0.88 + m * 0.12 - 0.5; const w = v > 0 ? 246 : 20; d[i] = w; d[i + 1] = w - (v > 0 ? 8 : 2); d[i + 2] = w - (v > 0 ? 24 : 4); d[i + 3] = Math.min(255, Math.abs(v) * 46); } g.putImageData(im, 0, 0); return cv; })();
  return { INK, HILL, PAPER, CLAY, SEA, hook, setFont, rows, write, typed, bot, eyesOf, disc, page, drops, sit, grain, HEAD };
  };
  FLAT.fonts = (...names) => names.map((n) => { const [w, family, , , file, range] = FACES[n]; return [family, `${file}.woff2`, range ?? w]; });
})();
