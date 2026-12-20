/* THE CREATIVES' KIT. Short films and stills for ads and posts, on plain white, with Blip himself in them.
 *
 * Blip is not redrawn here. blipHead.js is the refined icon's own dotted head (brand/blip-icon/refined/gen.mjs, the
 * paper design), written out in parts by head.mjs so that his eye, lid, brow, antennae and mouth can move; CR.head
 * paints those parts in the icon's order and colours. (The app's small walking figure, app/src/onboard/blipFigure.ts,
 * is the same character at 92 dots tall: right for the phone, too coarse for a face that fills a poster.)
 *
 * A creative is a page that loads ../trailer/engine.js, blipHead.js and this file, and calls
 * CR.start({ duration, init(S), frame(t, S), cues(S) }). It draws in a space 1080 wide (S.W x S.H, S.ctx is
 * pre-scaled), as a pure function of t, so ../trailer/render.mjs can draw any frame in any order. Opened with no
 * ?w=&h= the page plays itself in a loop, for review.
 */
window.CR = (() => {
  "use strict";
  const { clamp, K, lerp, E, hash } = X0;
  const TAU = Math.PI * 2;
  const C = { white: "#FFFFFF", ink: "#151311", dot: "#F3E2C6", neon: "#39FF14", muted: "#A39F98", off: "#DCD9D3" };
  const FPS = 30;

  // ---------------------------------------------------------------------------------------------- the page
  async function start(spec) {
    const q = new URLSearchParams(location.search);
    const live = !q.get("w");
    const W = +(q.get("w") || 1080), H = +(q.get("h") || 1920), u = Math.min(W, H) / 1080;
    const cv = document.getElementById("c"); cv.width = W; cv.height = H;
    if (live) { cv.style.height = "100vh"; cv.style.margin = "0 auto"; document.body.style.background = "#DDD"; }
    const ctx = cv.getContext("2d");
    await X0.fonts();
    const S = { ctx, W: W / u, H: H / u, u, q, FPS };
    ctx.setTransform(u, 0, 0, u, 0, 0);
    if (spec.init) spec.init(S);
    const duration = typeof spec.duration === "function" ? spec.duration(S) : spec.duration;
    window.TRAILER = { duration };
    window.__frame = (t) => {
      ctx.setTransform(u, 0, 0, u, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = C.white; ctx.fillRect(0, 0, S.W, S.H);
      S.t = t; spec.frame(t, S);
    };
    window.__cues = () => (spec.cues ? spec.cues(S) : []);
    window.__ready = true;
    if (live) { const t0 = performance.now(); const tick = () => { window.__frame(((performance.now() - t0) / 1000) % (duration + 0.8)); requestAnimationFrame(tick); }; tick(); }
    return S;
  }

  /** A value that moves through keys [[at, value, seconds?], ...]: from each key's time it eases to that value. */
  function track(t, keys, d = 0.24) {
    let v = keys[0][1];
    for (let i = 1; i < keys.length; i++) v = lerp(v, keys[i][1], E.io(K(t, keys[i][0], keys[i][0] + (keys[i][2] ?? d))));
    return v;
  }
  /** 0 -> 1 from t0, overshooting and settling like a spring (settled about 1.3 * dur later). */
  function spring(t, t0, dur) { const s = (t - t0) / dur; return s <= 0 ? 0 : 1 - Math.exp(-5 * s) * Math.cos(7.5 * s); }

  // ---------------------------------------------------------------------------------------------- Blip
  const HD = window.BLIP_HEAD;
  const P2 = (d) => new Path2D(d);
  const dotsPath = (list, r) => { const p = new Path2D(); for (const [x, y, rr] of list) { p.moveTo(x + (rr ?? r), y); p.arc(x, y, rr ?? r, 0, TAU); } return p; };
  const RIG = HD && {
    sticker: HD.sticker.map(P2), base: P2(HD.base), ears: dotsPath(HD.ears), brow: P2(HD.brow.d),
    stalkL: P2(HD.stalkL.d), stalkR: P2(HD.stalkR.d), beadsL: dotsPath(HD.stalkL.beads, HD.beadR), beadsR: dotsPath(HD.stalkR.beads, HD.beadR),
    faces: Object.fromEntries(Object.entries(HD.faces).map(([k, f]) => [k, { dots: dotsPath(f.dots), freckles: dotsPath(f.freckles), mouth: P2(f.mouth.d) }])),
  };
  /** The rows of his head (in its own 1000-unit square) a film may want on an edge he is peeking over. */
  const BLIP = { top: HD ? HD.ball.c[1] - HD.ball.r - HD.ball.casing : 0, antennae: 244, brow: 400, eye: 698, grin: 796, whole: 880, width: 730 };
  BLIP.hidden = BLIP.top - 30;

  /**
   * Blip's head (blipHead.js: the refined icon's dotted head on paper, in parts), peeking over an edge.
   *
   *   x, bottom   where the edge is in the frame: his middle sits at x, and nothing of him shows below `bottom`
   *   edge        which row of his head is on that edge (BLIP.antennae, BLIP.eye, BLIP.grin, or anything between)
   *   s           how big he is: frame units per unit of his 1000-unit square
   *   tilt        his head's lean, in radians, about his chin
   *   look        where his pupil is, [-1..1, -1..1]; lid 1 is wide open, 0.3 his sleepy self, -0.8 shut
   *   brow        how far his brow is lifted (0 at rest, 1 raised, -1 down)
   *   mouth       "smile" or "grin";  wobL, wobR swing the antennae (radians)
   *   lit         0..1 turns his antenna's ball on (neon, the ball alone);  glow 0..1 adds the halo round it
   *   ballS       the ball's size (1 at rest), for a pop as it comes on
   */
  function head(S, o) {
    const g = S.ctx, H = HD, F = H.faces[o.mouth ?? "smile"], R = RIG.faces[o.mouth ?? "smile"];
    const s = o.s ?? 1, bottom = o.bottom ?? S.H, glow = clamp(o.glow ?? 0), lit = clamp(o.lit ?? o.glow ?? 0), bs = o.ballS ?? 1, look = o.look ?? [0.04, 0.12], lid = o.lid ?? 0.3;
    const lightOf = (stops) => { const rg = g.createRadialGradient(H.light.c[0], H.light.c[1], 0, H.light.c[0], H.light.c[1], H.light.r); for (const [at, c] of stops) rg.addColorStop(at, c); return rg; };
    const about = ([x, y], a, draw) => { g.save(); g.translate(x, y); g.rotate(a); g.translate(-x, -y); draw(); g.restore(); };
    g.save();
    g.beginPath(); g.rect(0, 0, S.W, bottom); g.clip();
    g.translate(o.x, bottom); g.scale(s, s); g.translate(-H.HX, -(o.edge ?? BLIP.eye));
    g.translate(H.HX, H.HY + H.RY); g.rotate(o.tilt ?? 0); g.translate(-H.HX, -(H.HY + H.RY));
    const dt = lightOf(H.light.dots), kl = lightOf(H.light.key);

    // the sticker's soft shadow on the paper
    g.save(); g.translate(H.HX + 6, H.HY + 34); g.scale(H.RX + 92, H.RY + 84);
    const sh = g.createRadialGradient(0, 0, 0, 0, 0, 1); sh.addColorStop(0.7, "rgba(74,59,42,0.16)"); sh.addColorStop(0.86, "rgba(74,59,42,0.05)"); sh.addColorStop(1, "rgba(74,59,42,0)");
    g.fillStyle = sh; g.beginPath(); g.arc(0, 0, 1, 0, TAU); g.fill(); g.restore();

    // the antennae: ink casings behind the sticker, the left one with its ball and its glow
    const B = H.ball, casing = () => { g.strokeStyle = H.ink; g.lineWidth = H.casing; g.lineCap = "round"; g.lineJoin = "round"; };
    const left = (draw) => about(H.stalkL.root, o.wobL ?? 0, draw), right = (draw) => about(H.stalkR.root, o.wobR ?? 0, draw);
    left(() => {
      if (glow > 0) for (const [r, a] of [[165, 0.22], [86, 0.6]]) {
        const rg = g.createRadialGradient(B.c[0], B.c[1], 0, B.c[0], B.c[1], r);
        for (const [at, k] of [[0, 1], [0.2, 0.82], [0.42, 0.46], [0.66, 0.16], [0.85, 0.04], [1, 0]]) rg.addColorStop(at, `rgba(57,255,20,${(a * k * glow).toFixed(3)})`);
        g.fillStyle = rg; g.beginPath(); g.arc(B.c[0], B.c[1], r, 0, TAU); g.fill();
      }
      casing(); g.stroke(RIG.stalkL);
    });
    right(() => { casing(); g.stroke(RIG.stalkR); });
    g.fillStyle = H.ink; for (const p of RIG.sticker) g.fill(p);
    left(() => { g.fillStyle = H.ink; g.beginPath(); g.arc(B.c[0], B.c[1], (B.r + B.casing) * bs, 0, TAU); g.fill(); });

    // the head: a faint lit base, then the dots, the ears, the freckles, the beads on the stalks
    const hb = g.createRadialGradient(H.HX - 0.4 * H.RX, H.HY - 0.45 * H.RY, 0, H.HX - 0.4 * H.RX, H.HY - 0.45 * H.RY, 1.6 * H.RX);
    hb.addColorStop(0, "#6A5848"); hb.addColorStop(1, "#1E1914");
    g.fillStyle = hb; g.fill(RIG.base);
    g.fillStyle = dt; g.fill(R.dots);
    g.fillStyle = "#CDB18B"; g.fill(RIG.ears);
    g.fillStyle = "#C77A3A"; g.fill(R.freckles);
    left(() => { g.fillStyle = dt; g.fill(RIG.beadsL); });
    right(() => { g.fillStyle = dt; g.fill(RIG.beadsR); });

    // the keylines under the eye, the mouth and the tooth, in the dots' own light
    const E = H.eye, T = F.tooth, half = H.TO / 2;
    g.fillStyle = kl; g.strokeStyle = kl; g.lineJoin = "round";
    g.beginPath(); g.arc(E.c[0], E.c[1], E.ring + E.key, 0, TAU); g.fill();
    g.lineWidth = F.mouth.key; g.fill(R.mouth); g.stroke(R.mouth);
    if (T.edge) { g.beginPath(); g.roundRect(T.x - H.KM - half, T.y - H.KM - half, T.w + 2 * H.KM + H.TO, T.h + 2 * H.KM + H.TO, T.rx + H.KM); g.fill(); }

    // the eye: its ink ring, the eyeball, the pupil where he looks, the lid
    g.fillStyle = H.ink; g.beginPath(); g.arc(E.c[0], E.c[1], E.ring, 0, TAU); g.fill();
    g.save(); g.beginPath(); g.arc(E.c[0], E.c[1], E.r, 0, TAU); g.clip();
    const ey = g.createRadialGradient(E.c[0] - E.r * 0.3, E.c[1] - E.r * 0.3, 0, E.c[0] - E.r * 0.3, E.c[1] - E.r * 0.3, E.r * 1.5);
    ey.addColorStop(0.5, "#FCFBF8"); ey.addColorStop(1, "#E2DBD0");
    g.fillStyle = ey; g.fillRect(E.c[0] - E.r, E.c[1] - E.r, E.r * 2, E.r * 2);
    const px = E.c[0] + look[0] * E.r * 0.42, py = E.c[1] + look[1] * E.r * 0.42, pr = E.r * 0.46;
    g.fillStyle = "#151311"; g.beginPath(); g.arc(px, py, pr, 0, TAU); g.fill();
    g.fillStyle = "#FCFBF8"; g.beginPath(); g.arc(px - pr * 0.36, py - pr * 0.38, E.r * 0.13, 0, TAU); g.fill();
    if (lid < 0.985) {
      const yc = E.c[1] - lid * E.r;
      const ld = g.createLinearGradient(0, E.c[1] - E.r, 0, E.c[1] + E.r * clamp(-lid)); ld.addColorStop(0, "#CDBB9C"); ld.addColorStop(1, "#A48E70");
      g.fillStyle = ld; g.fillRect(E.c[0] - E.r, E.c[1] - E.r, E.r * 2, yc - (E.c[1] - E.r));
      const ls = g.createLinearGradient(0, yc, 0, yc + 26); ls.addColorStop(0, "rgba(58,46,34,0.22)"); ls.addColorStop(1, "rgba(58,46,34,0)");
      g.fillStyle = ls; g.fillRect(E.c[0] - E.r, yc, E.r * 2, 26);
      g.strokeStyle = "#151311"; g.lineWidth = 11; g.lineCap = "butt"; g.beginPath(); g.moveTo(E.c[0] - E.r, yc); g.lineTo(E.c[0] + E.r, yc); g.stroke();
    }
    g.restore();

    // the brow, lifted about its own middle; the tooth and the mouth
    g.save(); g.translate(0, H.brow.lift - (o.brow ?? 0) * 11); about(H.brow.pivot, o.browTilt ?? 0, () => { g.fillStyle = "#151311"; g.fill(RIG.brow); }); g.restore();
    const tooth = () => { g.fillStyle = "#FCFBF8"; g.beginPath(); g.roundRect(T.x, T.y, T.w, T.h, T.rx); g.fill(); if (T.edge) { g.strokeStyle = "#151311"; g.lineWidth = H.TO; g.stroke(); } };
    if (T.edge) tooth();
    g.fillStyle = "#151311"; g.fill(R.mouth);
    if (F.mouth.stroke) { g.strokeStyle = "#151311"; g.lineWidth = F.mouth.stroke; g.lineJoin = "round"; g.stroke(R.mouth); }
    if (!T.edge) tooth();

    // the ball: pale like his dots, neon when it is lit
    left(() => {
      g.translate(B.c[0], B.c[1]); g.scale(bs, bs); g.translate(-B.c[0], -B.c[1]);
      const ball = (stops, a) => {
        const rg = g.createRadialGradient(B.c[0] - B.r * 0.35, B.c[1] - B.r * 0.4, 0, B.c[0] - B.r * 0.35, B.c[1] - B.r * 0.4, B.r * 1.5);
        stops.forEach(([at, c]) => rg.addColorStop(at, c));
        g.globalAlpha = a; g.fillStyle = rg; g.beginPath(); g.arc(B.c[0], B.c[1], B.r, 0, TAU); g.fill(); g.globalAlpha = 1;
      };
      ball([[0, "#FFF8EA"], [0.4, "#F3E2C6"], [1, "#C9A67A"]], 1);
      if (lit > 0) ball([[0, "#D8FFC8"], [0.4, "#39FF14"], [1, "#1FA80A"]], lit);
      g.fillStyle = "#FFFFFF"; g.globalAlpha = 0.9; g.beginPath(); g.arc(B.c[0] - B.r * 0.36, B.c[1] - B.r * 0.38, B.r * 0.2, 0, TAU); g.fill(); g.globalAlpha = 1;
    });
    g.restore();
  }

  // ---------------------------------------------------------------------------------------------- the type box
  /**
   * A query to be typed: its lines (wrapped once, for the whole sentence, so no word changes line while it is being
   * written; a "\n" in it is a break where the writer wants one) and the moment every character lands. A full stop is
   * followed by a breath, a comma by a short one.
   */
  function typed(S, text, o = {}) {
    const g = S.ctx, size = o.size ?? 56, font = X0.font(o.weight ?? 500, size, "Geist"), maxW = o.maxW ?? 800;
    g.font = font;
    const lines = []; let at = 0;
    for (const para of text.split("\n")) {                                     // a "\n" in the query is a break of the writer's own
      let start = at, line = "";
      for (const w of para.split(" ")) {
        const next = line ? line + " " + w : w;
        if (line && g.measureText(next).width > maxW) { lines.push({ text: line, start }); start = at; line = w; } else line = next;
        at += w.length + 1;
      }
      lines.push({ text: line, start });
    }
    const times = []; let t = o.at ?? 0;
    for (let i = 0; i < text.length; i++) {
      times.push(t);
      const ch = text[i];
      t += (o.pace ?? 0.047) * (0.75 + hash(i * 7 + 3) * 0.6) + (/[.!?]/.test(ch) && /[ \n]/.test(text[i + 1] ?? "") ? (o.breath ?? 0.42) : ch === "," ? 0.16 : 0);
    }
    return { text, lines, times, font, size, lh: o.lh ?? Math.round(size * 1.36), start: o.at ?? 0, end: times[times.length - 1] };
  }
  /** How many characters of it are written at t. */
  const written = (L, t) => { let n = 0; while (n < L.times.length && L.times[n] <= t) n++; return n; };

  /** How tall the type box is with `rows` lines in it (all of the query's when not given). */
  const boxH = (L, rows = L.lines.length, pad = 46, btn = 42) => pad * 0.86 + rows * L.lh + 18 + btn * 2 + pad * 0.62;

  /**
   * The type box: a white field with an ink edge, the query being written in it, a caret, and the send button, which
   * turns to ink with the first letter. It grows upward a line at a time, so its foot stays where it is: `bottom` is
   * its lower edge. Returns its rect and where the caret is.
   */
  function typeBox(S, L, t, o) {
    const g = S.ctx, w = o.w, x = o.x, pad = o.pad ?? 46, btn = o.btn ?? 42, lh = L.lh;
    const n = written(L, t);
    let rows = 1;
    for (let i = 1; i < L.lines.length; i++) rows += E.o3(K(t, L.times[L.lines[i].start] - 0.1, L.times[L.lines[i].start] + 0.14));
    const h = boxH(L, rows, pad, btn), y = o.bottom - h, r = o.radius ?? 50;
    g.save();
    g.globalAlpha *= o.alpha ?? 1;
    g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = C.white; g.fill();
    g.lineWidth = o.edge ?? 6; g.strokeStyle = C.ink; g.stroke();
    // the words, clipped to the field so a line that is still on its way in does not show below the others
    g.save(); g.beginPath(); g.roundRect(x, y, w, h - btn * 2 - pad * 0.62, r); g.clip();
    g.font = L.font; g.textBaseline = "alphabetic"; g.textAlign = "left";
    const tx = x + pad, base = (i) => y + pad * 0.86 + i * lh + lh * 0.72;
    let caret = [tx, base(0)];
    if (n === 0 && o.placeholder) { g.fillStyle = C.muted; g.fillText(o.placeholder, tx + 16, base(0)); }
    g.fillStyle = C.ink;
    L.lines.forEach((ln, i) => {
      const k = clamp(n - ln.start, 0, ln.text.length);
      if (n < ln.start) return;
      const s = ln.text.slice(0, k);
      g.fillText(s, tx, base(i));
      caret = [tx + g.measureText(s).width, base(i)];
    });
    const idle = n === 0 || n >= L.text.length ? t - (n ? L.end : 0) : 0;
    if (idle <= 0 || ((idle * 1000) % 1060) < 560) { g.fillStyle = C.ink; g.fillRect(caret[0] + (n ? 5 : -1), caret[1] - L.size * 0.82, 5, L.size * 1.04); }
    g.restore();
    // the send button
    const bx = x + w - pad * 0.62 - btn, by = y + h - pad * 0.62 - btn, on = n ? E.o3(K(t, L.times[0], L.times[0] + 0.25)) : 0;
    g.fillStyle = C.off; g.beginPath(); g.arc(bx, by, btn, 0, TAU); g.fill();
    if (on > 0) { g.globalAlpha *= on; g.fillStyle = C.ink; g.beginPath(); g.arc(bx, by, btn, 0, TAU); g.fill(); g.globalAlpha /= on; }
    g.strokeStyle = C.white; g.lineWidth = 6.5; g.lineCap = "round"; g.lineJoin = "round";
    g.beginPath(); g.moveTo(bx, by + 17); g.lineTo(bx, by - 16); g.moveTo(bx - 15, by - 1); g.lineTo(bx, by - 16); g.lineTo(bx + 15, by - 1); g.stroke();
    g.restore();
    return { x, y, w, h, caret, n };
  }

  return { C, FPS, TAU, start, track, spring, head, BLIP, typed, written, boxH, typeBox };
})();
