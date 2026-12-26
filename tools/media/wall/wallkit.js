/* THE WALL'S FILM KIT (loaded by wall.html). Short vertical films of one Wall thread, where THE WRITING IS THE SHOW: big black type
 * on white, typed live, a camera that leans in on a word and pulls out to the thread, words that dissolve into dots and come back
 * as other words. Everything is a pure function of t (seconds), so render.mjs can draw any frame.
 *
 *   WK.start(films)                  the page wiring: ?clip=, ?w=&h=; window.__frame(t), window.CLIP, window.__cues()
 *   WK.layout / WK.drawText          a wrapped, balanced block of type, whole or typed character by character
 *   WK.typed(text, o)                when each character lands (a person's rhythm: bursts, a breath at a comma)
 *   WK.edits(ops, o)                 a draft: typed, held, deleted, typed again; the state at any moment
 *   WK.camera(keys)                  a zoom that keeps its target fixed on screen, a slow creep while it holds
 *   WK.focus(box, o)                 the camera that frames a box
 *   WK.dots / WK.morph / WK.scatter  a block of type as the bots' own dots; one block flowing into another; dots blowing away
 *   WK.botDots                       a bot as dots in his own colours, so a sentence can get up and stand there as him
 *   WK.figure                        the whole bot in the open; WK.notice: the phone's notification of what your bot did
 *   WK.Actor                         a Wall bot, alive: the app's engine (vendor/botTiles.js) in the look the server rolled (cast.js)
 *   WK.face / WK.card / WK.mark      the Wall's own furniture (wallParts.ts): the black disc, the puffy card, the heart and bubble
 *   WK.Line                          one post or answer: face and name on a line, the words big under them; how it arrives and where it is
 *   WK.bigWall(o)                    the whole Wall round a thread, from the house script's posts
 *   WK.blurred(ctx, S, t, draw, cam) motion blur: the shutter open for as long as the camera moves fast
 */
window.WK = (() => {
  "use strict";
  const W = 1080, H = 1920;
  const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, k) => a + (b - a) * k;
  /** Progress 0..1 of t from t0 over d seconds. */
  const pr = (t, t0, d) => clamp((t - t0) / d);
  const E = {
    lin: clamp,
    smooth: (x) => { const c = clamp(x); return c * c * (3 - 2 * c); },
    io: (x) => { const c = clamp(x); return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2; },
    io5: (x) => { const c = clamp(x); return c < 0.5 ? 16 * c ** 5 : 1 - Math.pow(-2 * c + 2, 5) / 2; },
    i2: (x) => clamp(x) ** 2, i3: (x) => clamp(x) ** 3, i5: (x) => clamp(x) ** 5,
    o2: (x) => 1 - (1 - clamp(x)) ** 2, o3: (x) => 1 - (1 - clamp(x)) ** 3, o5: (x) => 1 - (1 - clamp(x)) ** 5,
    oExpo: (x) => { const c = clamp(x); return c >= 1 ? 1 : 1 - Math.pow(2, -10 * c); },
    /** The film's own move: a quick lean, a long soft arrival. */
    lean: (x) => { const c = clamp(x); const a = c * c * (3 - 2 * c); return 1 - Math.pow(1 - a, 1.9); },
    back: (x, s = 1.5) => { const c = clamp(x); return 1 + (s + 1) * (c - 1) ** 3 + s * (c - 1) ** 2; },
    bump: (x) => Math.sin(clamp(x) * Math.PI),
  };
  const hash = (n) => { let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); x ^= x >>> 16; return (x >>> 0) / 4294967296; };
  const rng = (seed) => { let a = (seed >>> 0) || 1; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const seedOf = (s) => { let h = 0x811c9dc5; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 0x01000193) >>> 0; } return h || 1; };
  const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const mix = (a, b, k) => { const p = hex(a), q = hex(b); return `rgb(${p.map((v, i) => Math.round(lerp(v, q[i], clamp(k)))).join(",")})`; };

  // ------------------------------------------------------------------------------------------------ the two papers
  const LIGHT = { name: "light", bg: "#FFFFFF", ink: "#0A0A0A", meta: "#9B9B97", fresh: "#B5B5B5", disc: "#0A0A0A", eye: "#FFFFFF" };
  const DARK = { name: "dark", bg: "#0A0A0A", ink: "#FAFAF7", meta: "#7C7C80", fresh: "#5A5A5E", disc: "#FAFAF7", eye: "#0A0A0A" };

  // ------------------------------------------------------------------------------------------------ type
  const scratch = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  const fontOf = (weight, size) => `${weight} ${size}px Geist`;
  const track = (size, weight) => `${(-(weight >= 600 ? 0.034 : 0.026) * size).toFixed(3)}px`;   // tighter as it grows, as a headline is set
  function measure(s, size, weight) { scratch.font = fontOf(weight, size); scratch.letterSpacing = track(size, weight); return scratch.measureText(s).width; }

  /**
   * A block of type, top-left at (0,0): wrapped to maxW and then balanced (the narrowest width that keeps the line count), so no
   * word is left alone on the last line. chars[i] has its own place, so a block can be typed, dissolved or have one word pulled out.
   */
  const layouts = new Map();
  function layout(text, o = {}) {
    const size = o.size ?? 60, weight = o.weight ?? 500, lh = o.lh ?? 1.24, maxW = o.maxW ?? 760, key = `${text}|${size}|${weight}|${lh}|${maxW}|${o.balance ?? 1}`;
    if (layouts.has(key)) return layouts.get(key);
    const words = text.split(" ");
    const wrap = (mw) => {
      const out = []; let cur = "";
      for (const w of words) {
        const forced = w.startsWith("\n"), word = forced ? w.slice(1) : w, next = cur ? `${cur} ${word}` : word;
        if (cur && (forced || measure(next, size, weight) > mw)) { out.push(cur); cur = word; } else cur = next;
      }
      if (cur) out.push(cur);
      return out;
    };
    let lines = wrap(maxW);
    if (lines.length > 1 && (o.balance ?? 1)) {
      let lo = maxW * 0.35, hi = maxW;
      for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; if (wrap(m).length <= lines.length) hi = m; else lo = m; }
      lines = wrap(hi);
    }
    const L = { text: lines.join(" "), size, weight, lh: lh * size, lines: [], chars: [], w: 0, h: lines.length * lh * size, asc: size * 0.74 };
    let i = 0;
    lines.forEach((s, n) => {
      const base = n * L.lh + (L.lh - size) / 2 + size * 0.86;
      const line = { s, y: base, w: measure(s, size, weight), start: i };
      for (let k = 0; k < s.length; k++) { L.chars.push({ c: s[k], x: measure(s.slice(0, k), size, weight), y: base, w: measure(s[k], size, weight), line: n }); i++; }
      if (n < lines.length - 1) { L.chars.push({ c: " ", x: line.w, y: base, w: 0, line: n, soft: true }); i++; }
      L.lines.push(line); L.w = Math.max(L.w, line.w);
    });
    layouts.set(key, L);
    return L;
  }
  /** Where a word (its n-th showing) sits in a block: { x, y (baseline), w, i, n }. */
  function find(L, word, nth = 0) {
    let i = -1; for (let k = 0; k <= nth; k++) i = L.text.indexOf(word, i + 1);
    if (i < 0) throw new Error(`"${word}" is not in "${L.text}"`);
    const a = L.chars[i], b = L.chars[i + word.length - 1];
    return { x: a.x, y: a.y, w: b.x + b.w - a.x, i, n: word.length, cx: (a.x + b.x + b.w) / 2, cy: a.y - L.size * 0.36 };
  }
  /** A person's typing: when each character lands. cps: characters a second; pause: { index: seconds } before that character. */
  function typed(text, o = {}) {
    const r = rng(seedOf(text) + (o.seed ?? 0)), cps = o.cps ?? 24, at = []; let t = o.t0 ?? 0;
    for (let i = 0; i < text.length; i++) {
      if (o.pause && o.pause[i]) t += o.pause[i];
      at.push(t);
      const c = text[i];
      t += (0.55 + 0.9 * r()) / cps + (c === "," ? 0.12 : /[.?:]/.test(c) && i < text.length - 1 ? (o.stop ?? 0.24) : c === " " ? 0.012 : 0);
    }
    return { at, end: at[at.length - 1] ?? t };
  }
  /**
   * A draft being written and taken back. ops: [{ type: "words" }, { hold: s }, { del: n | "all" }, ...] from t0. Each `type` that
   * follows a full delete is a phrase of its own (its own wrap). state(t) -> { L, n (characters standing), ages, caretOn }.
   */
  function edits(ops, o = {}) {
    let t = o.t0 ?? 0, cur = "", phrase = 0; const ev = [], phrases = [];
    const full = [];
    { let s = ""; for (const op of ops) { if (op.type != null) s += op.type; if (op.del != null) { full.push(s); s = op.del === "all" ? "" : s.slice(0, s.length - op.del); if (s) { /* same phrase goes on */ full.pop(); } } } full.push(s); }
    for (const op of ops) {
      if (op.hold) t += op.hold;
      if (op.type != null) { const ty = typed(op.type, { cps: op.cps ?? o.cps ?? 20, t0: t, stop: op.stop, pause: op.pause, seed: ev.length }); [...op.type].forEach((c, i) => { cur += c; ev.push({ t: ty.at[i], s: cur, phrase, ins: true, c }); }); t = ty.end + 0.05; }
      if (op.del != null) {
        const n = op.del === "all" ? cur.length : op.del; let gap = op.gap ?? 0.05;
        for (let i = 0; i < n; i++) { const c = cur[cur.length - 1]; cur = cur.slice(0, -1); ev.push({ t, s: cur, phrase, ins: false, c }); t += gap; gap = Math.max(op.min ?? 0.016, gap * 0.9); }
        if (!cur) phrase++;
      }
    }
    return {
      end: t, ev, texts: full,
      state(tt) {
        let last = -1; for (let i = 0; i < ev.length && ev[i].t <= tt; i++) last = i;
        const s = last < 0 ? "" : ev[last].s, ph = last < 0 ? 0 : ev[last].phrase, born = [];
        for (let i = 0; i <= last; i++) { if (ev[i].ins) born[ev[i].s.length - 1] = ev[i].t; }
        const gone = []; for (let i = Math.max(0, last - 40); i <= last; i++) if (!ev[i].ins && tt - ev[i].t < 0.7) gone.push({ i: ev[i].s.length, c: ev[i].c, t: ev[i].t, phrase: ev[i].phrase });
        return { s, n: s.length, born, gone, phrase: ph, since: last < 0 ? 9 : tt - ev[last].t };
      },
    };
  }
  /**
   * Draw a block with its top-left at (x, y). o: at (typed times) and t, or `n` whole characters; color, fresh; alpha; hot: { i, n, color }
   * (a word in another colour); skip: { i, n } (a word left out: it is being flown somewhere). A new character comes up out of grey, as dictated words do in the app.
   */
  function drawText(ctx, L, x, y, o = {}) {
    const col = o.color ?? "#0A0A0A", fresh = o.fresh ?? "#B5B5B5", settle = o.settle ?? 0.3, t = o.t ?? 0;
    ctx.save(); ctx.font = fontOf(L.weight, L.size); ctx.letterSpacing = track(L.size, L.weight); ctx.textBaseline = "alphabetic"; ctx.textAlign = "left";
    if (o.alpha != null) ctx.globalAlpha *= clamp(o.alpha);
    const birth = o.at ?? o.born ?? null, N = o.n ?? L.chars.length;
    const inHot = (i) => o.hot && i >= o.hot.i && i < o.hot.i + o.hot.n, skipped = (i) => o.skip && i >= o.skip.i && i < o.skip.i + o.skip.n;
    if (!birth && !o.hot && !o.skip && N >= L.chars.length) { ctx.fillStyle = col; for (const ln of L.lines) ctx.fillText(ln.s, x, y + ln.y); ctx.restore(); return; }
    let run = null;
    const flush = () => { if (run) { ctx.fillStyle = run.col; ctx.fillText(run.s, x + run.x, y + run.y); run = null; } };
    for (let i = 0; i < Math.min(N, L.chars.length); i++) {
      const c = L.chars[i]; if (c.soft) { flush(); continue; }
      const age = birth ? t - birth[i] : 9;
      if (!(age >= 0) || skipped(i)) { flush(); if (birth && !(age >= 0) && !o.born) break; continue; }
      const base = inHot(i) ? (o.hot.k != null ? mix(col, o.hot.color, o.hot.k) : o.hot.color) : col;
      if (age < settle) {
        flush(); const k = age / settle; ctx.fillStyle = /^#/.test(base) ? mix(fresh, base, E.smooth(k)) : base;
        ctx.fillText(c.c, x + c.x, y + c.y - (1 - E.o3(Math.min(1, k * 2))) * -L.size * 0.05);
      } else if (run && run.col === base && run.y === c.y) run.s += c.c;
      else { flush(); run = { s: c.c, x: c.x, y: c.y, col: base }; }
    }
    flush(); ctx.restore();
  }
  /** The caret after n characters: a bar in the bot's colour, solid while it types, blinking when it stops. */
  function caretAt(L, n) { const c = n > 0 ? L.chars[Math.min(n, L.chars.length) - 1] : { x: 0, w: 0, y: L.lines[0].y }; return { x: n > 0 ? c.x + c.w : 0, y: c.y }; }
  function caret(ctx, L, x, y, n, o = {}) {
    const p = caretAt(L, n), w = L.size * 0.075, h = L.size * 1.02, on = (o.since ?? 0) < 0.45 ? 1 : (Math.sin(((o.since - 0.45) / 1.0) * Math.PI * 2 + 0.6) > -0.15 ? 1 : 0);
    if (!on && !o.solid) return;
    ctx.save(); ctx.globalAlpha *= clamp(o.alpha ?? 1); ctx.fillStyle = o.color ?? "#0A0A0A"; rrect(ctx, x + p.x + L.size * 0.06, y + p.y - L.size * 0.84, w, h, w / 2); ctx.fill(); ctx.restore();
  }
  const typedCount = (at, t) => { let n = 0; while (n < at.length && at[n] <= t) n++; return n; };
  function label(ctx, s, x, y, size, weight, color, align = "left", alpha = 1) {
    ctx.save(); ctx.font = fontOf(weight, size); ctx.letterSpacing = `${(-0.015 * size).toFixed(2)}px`; ctx.textAlign = align; ctx.textBaseline = "alphabetic"; ctx.fillStyle = color; ctx.globalAlpha *= clamp(alpha); ctx.fillText(s, x, y); ctx.restore();
  }

  // ------------------------------------------------------------------------------------------------ shapes
  function rrect(ctx, x, y, w, h, r) { r = Math.max(0, Math.min(r, w / 2, h / 2)); ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
  /** The Wall's card (wallParts.ts PUFFY_CARD), at 2.77 x the phone's points: big soft corners, a wide faint shadow, a pressed edge. */
  function card(ctx, x, y, w, h, o = {}) {
    const r = o.r ?? 72, z = o.z ?? 1; ctx.save(); ctx.globalAlpha *= clamp(o.alpha ?? 1);
    ctx.save(); ctx.shadowColor = "rgba(26,26,20,0.13)"; ctx.shadowBlur = 74 * z; ctx.shadowOffsetY = 26 * z; ctx.fillStyle = "#FFFFFF"; rrect(ctx, x, y, w, h, r); ctx.fill(); ctx.restore();
    const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, "#F7F7F5"); g.addColorStop(1, "#E2E2DE"); ctx.strokeStyle = g; ctx.lineWidth = 3; rrect(ctx, x, y, w, h, r); ctx.stroke(); ctx.restore();
  }
  const HEART = new Path2D("M12 20.6c-1.2-.7-9-5.3-9-11.2a4.7 4.7 0 0 1 9-2 4.7 4.7 0 0 1 9 2c0 5.9-7.8 10.5-9 11.2z");
  const BUBBLE = new Path2D("M12 3.5c4.9 0 8.5 3.4 8.5 7.8s-3.6 7.8-8.5 7.8c-1.2 0-2.3-.2-3.3-.5L4 20.3l1.3-3.9C4 15 3.5 13.2 3.5 11.3 3.5 6.9 7.1 3.5 12 3.5z");
  /** The Wall's marks (glyphs.ts): a heart and a bubble with Blip's two eyes. (cx, cy) its middle; o: lit, blink 0..1, look [-1..1, -1..1]. */
  function mark(ctx, name, cx, cy, size, color, o = {}) {
    const s = size / 24, lit = o.lit ?? 0, eyes = name === "like" ? [9.4, 14.6, 11.4] : [9.2, 14.8, 11.3], P = name === "like" ? HEART : BUBBLE;
    ctx.save(); ctx.translate(cx, cy); ctx.scale(s * (o.scale ?? 1), s * (o.scale ?? 1)); ctx.translate(-12, -12); ctx.globalAlpha *= clamp(o.alpha ?? 1);
    if (lit > 0) { ctx.save(); ctx.globalAlpha *= clamp(lit); ctx.fillStyle = o.fill ?? color; ctx.fill(P); ctx.restore(); }
    ctx.strokeStyle = lit > 0.5 && o.fill ? o.fill : color; ctx.lineWidth = o.weight ?? 1.9; ctx.lineJoin = ctx.lineCap = "round"; ctx.stroke(P);
    ctx.fillStyle = lit > 0.5 ? (o.ground ?? "#FFFFFF") : color; const [lx, ly] = o.look ?? [0, 0], b = 1 - clamp(o.blink ?? 0) * 0.88;
    for (const x of [eyes[0], eyes[1]]) { ctx.beginPath(); ctx.ellipse(x + lx * 1.1, eyes[2] + ly * 1.1, 1.2, 1.2 * b, 0, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  }

  // ------------------------------------------------------------------------------------------------ camera
  /** Between two cameras: a zoom in log space whose target stays put on screen (so a zoom goes INTO its point, never past it). */
  function mixCam(a, b, k) {
    if (k <= 0) return a; if (k >= 1) return b;
    const z = Math.exp(lerp(Math.log(a.z), Math.log(b.z), k)), q = Math.abs(a.z / b.z - 1) < 1e-3 ? k : (1 - a.z / z) / (1 - a.z / b.z);
    return { x: lerp(a.x, b.x, q), y: lerp(a.y, b.y, q), z, r: lerp(a.r ?? 0, b.r ?? 0, k) };
  }
  /** keys: [{ t, d, x, y, z, r?, e?, creep? }]: from t, over d seconds, to there; while it holds it creeps in (creep: a share of z a second). */
  function camera(keys) {
    const at = (key, t) => { const s = Math.max(0, t - key.t), c = key.creep ?? 0.012; return { x: key.x + (key.vx ?? 0) * s, y: key.y + (key.vy ?? 0) * s, z: key.z * Math.exp(c * s), r: (key.r ?? 0) + (key.vr ?? 0) * s }; };
    return (t) => { let c = at(keys[0], t); for (let i = 1; i < keys.length && keys[i].t <= t; i++) c = mixCam(c, at(keys[i], t), (keys[i].e ?? E.io)(pr(t, keys[i].t, keys[i].d ?? 0.7))); return c; };
  }
  /** Where a character's ink is, in shares of the type size from its pen point on the baseline: { cx, cy, rx, ry }. A full stop is a door (dejavu). */
  const inks = new Map();
  function ink(c, weight = 600) {
    const key = c + weight; if (inks.has(key)) return inks.get(key); const n = 400, cv = document.createElement("canvas"); cv.width = cv.height = n * 2; const g = cv.getContext("2d", { willReadFrequently: true }); g.font = fontOf(weight, n); g.fillText(c, n / 2, n * 1.4);
    const d = g.getImageData(0, 0, n * 2, n * 2).data; let x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1; for (let y = 0; y < n * 2; y++) for (let x = 0; x < n * 2; x++) if (d[(y * n * 2 + x) * 4 + 3] > 127) { x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1); }
    const r = { cx: ((x0 + x1) / 2 - n / 2) / n, cy: ((y0 + y1) / 2 - n * 1.4) / n, rx: (x1 - x0) / 2 / n, ry: (y1 - y0) / 2 / n }; inks.set(key, r); return r;
  }
  /** The camera that shows a box: `fill` px wide on screen (never closer than max), its middle at (cx, cy) of the frame. */
  function focus(b, o = {}) {
    const z = Math.min(o.max ?? 3, (o.fill ?? 860) / b.w, (o.tall ?? 1150) / b.h), cx = o.cx ?? 0.5, cy = o.cy ?? 0.44;
    return { x: b.x + b.w / 2 - (cx - 0.5) * W / z, y: b.y + b.h / 2 - (cy - 0.5) * H / z, z };
  }
  const apply = (ctx, c, u) => { const s = u * c.z, r = c.r ?? 0; if (!r) ctx.setTransform(s, 0, 0, s, u * W / 2 - c.x * s, u * H / 2 - c.y * s); else { ctx.setTransform(u, 0, 0, u, u * W / 2, u * H / 2); ctx.rotate(r); ctx.scale(c.z, c.z); ctx.translate(-c.x, -c.y); } };
  const toScreen = (c, x, y) => ({ x: W / 2 + (x - c.x) * c.z, y: H / 2 + (y - c.y) * c.z });

  /** The frame at t with the shutter open while the camera is quick: `draw(ctx, tt)` paints a whole opaque frame. */
  let acc = null;
  function blurred(ctx, S, t, draw, cam) {
    const dt = 0.5 / S.fps, a = cam(t - dt), b = cam(t + dt); let far = 0;
    for (const [px, py] of [[60, 60], [1020, 1860], [540, 960], [1020, 60], [60, 1860]]) { const x = a.x + (px - W / 2) / a.z, y = a.y + (py - H / 2) / a.z, q = toScreen(b, x, y); far = Math.max(far, Math.hypot(q.x - px, q.y - py)); }
    const n = S.fast ? 1 : clamp(Math.ceil(far / 3.5), 1, 26); if (n <= 1) { draw(ctx, t); return; }
    if (!acc) { acc = document.createElement("canvas"); acc.width = ctx.canvas.width; acc.height = ctx.canvas.height; acc.ctx = acc.getContext("2d"); }
    for (let i = 0; i < n; i++) {
      const tt = t + ((i + 0.5) / n - 0.5) * 0.62 / S.fps * 1.6;
      acc.ctx.setTransform(1, 0, 0, 1, 0, 0); acc.ctx.globalAlpha = 1; draw(acc.ctx, tt);
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1 / (i + 1); ctx.drawImage(acc, 0, 0); ctx.restore();
    }
  }

  // ------------------------------------------------------------------------------------------------ words as dots
  /** A block of type as the bots' own dots: a hex grid over it, each dot as big as the ink under it. Flat [x, y, r, ...] in the block's space. */
  const dotCache = new Map();
  function dots(L, o = {}) {
    const sp = o.sp ?? Math.max(4, L.size * 0.062), key = `${L.text}|${L.size}|${L.weight}|${L.w}|${sp}|${o.i ?? ""}|${o.n ?? ""}`; if (dotCache.has(key)) return dotCache.get(key);
    const q = 2, pad = L.size * 0.3, cw = Math.ceil((L.w + pad * 2) * q), ch = Math.ceil((L.h + pad * 2) * q), cv = document.createElement("canvas"); cv.width = cw; cv.height = ch;
    const c = cv.getContext("2d", { willReadFrequently: true }); c.setTransform(q, 0, 0, q, pad * q, pad * q);
    if (o.i == null) drawText(c, L, 0, 0, { color: "#000000" });
    else { c.font = fontOf(L.weight, L.size); c.letterSpacing = track(L.size, L.weight); for (const ln of L.lines) { const a = Math.max(o.i, ln.start), b = Math.min(o.i + o.n, ln.start + ln.s.length); if (a < b) c.fillText(L.text.slice(a, b), L.chars[a].x, ln.y); } }
    const d = c.getImageData(0, 0, cw, ch).data, out = [], rowH = sp * Math.sqrt(3) / 2, hs = Math.max(1, Math.round(sp * q / 2));
    for (let row = 0, y = -pad; y < L.h + pad; y += rowH, row++) for (let x = -pad + (row % 2 ? sp / 2 : 0); x < L.w + pad; x += sp) {
      const px = Math.round((x + pad) * q), py = Math.round((y + pad) * q); let s = 0, n = 0;
      for (let yy = py - hs; yy <= py + hs; yy++) for (let xx = px - hs; xx <= px + hs; xx++) { if (xx < 0 || yy < 0 || xx >= cw || yy >= ch) { n++; continue; } s += d[(yy * cw + xx) * 4 + 3]; n++; }
      const cov = s / (255 * n); if (cov > 0.12) out.push(x, y, sp * 0.54 * Math.sqrt(Math.min(1, cov * 1.15)));
    }
    const f = new Float32Array(out); dotCache.set(key, f); return f;
  }
  /** Dots in an order that keeps neighbours together (left to right in loose bands), so a flow reads as a sweep and not as static. */
  const orderCache = new Map();
  function order(P, seed = 1) {
    if (orderCache.has(P)) return orderCache.get(P);
    const n = P.length / 3, idx = Array.from({ length: n }, (_, i) => i), key = idx.map((i) => P[i * 3] + (hash(i * 7 + seed) - 0.5) * 90); idx.sort((a, b) => key[a] - key[b]);
    orderCache.set(P, idx); return idx;
  }
  /**
   * One block's dots flowing into another's, k 0..1. a, b: { P, x, y, s? (scale), color }. The left goes first; each dot takes its own
   * curved way. At the two ends the dots stand exactly on the words, so the crisp type can be faded over them.
   */
  function morph(ctx, a, b, k, o = {}) {
    const oa = order(a.P), ob = order(b.P), na = oa.length, nb = ob.length, N = Math.max(na, nb), sweep = o.sweep ?? 0.42, amp = o.amp ?? 70, sa = a.s ?? 1, sb = b.s ?? 1;
    const ca0 = hex(a.color ?? "#0A0A0A"), cb0 = hex(b.color ?? "#0A0A0A"), cbs = b.cols ? b.cols.map(hex) : null, cas = a.cols ? a.cols.map(hex) : null, mid = o.mid ? hex(o.mid) : null; ctx.save(); let lastCol = "";
    for (let i = 0; i < N; i++) {
      const u = i / N, A = oa[Math.floor(u * na)] * 3, B = ob[Math.floor(u * nb)] * 3, h1 = hash(i * 3 + 11), h2 = hash(i * 5 + 23), h3 = hash(i * 11 + 5);
      const q = E.io(clamp(k * (1 + sweep) - sweep * (0.72 * u + 0.28 * h1))), arc = Math.sin(q * Math.PI);
      const x0 = a.x + a.P[A] * sa, y0 = a.y + a.P[A + 1] * sa, x1 = b.x + b.P[B] * sb, y1 = b.y + b.P[B + 1] * sb;
      const x = lerp(x0, x1, q) + arc * amp * (h1 - 0.5) * 1.5, y = lerp(y0, y1, q) + arc * amp * ((h2 - 0.5) * 1.8 - 0.35);
      const share = na > nb ? Math.sqrt(nb / na) : 1, shareA = nb > na ? Math.sqrt(na / nb) : 1;
      const r = lerp(a.P[A + 2] * sa * lerp(shareA, 1, 0.55), b.P[B + 2] * sb * lerp(share, 1, 0.55), q) * (1 - arc * (0.25 + 0.4 * h3));
      const cb = cbs ? cbs[B / 3] : cb0, ca = cas ? cas[A / 3] : ca0, m = q * 32 | 0, col = mid ? (q < 0.5 ? ca.map((v, j) => lerp(v, mid[j], q * 2)) : mid.map((v, j) => lerp(v, cb[j], q * 2 - 1))) : ca.map((v, j) => lerp(v, cb[j], m / 32));
      const cs = `rgb(${col[0] | 0},${col[1] | 0},${col[2] | 0})`; if (cs !== lastCol) { ctx.fillStyle = cs; lastCol = cs; }
      ctx.beginPath(); ctx.arc(x, y, Math.max(0.1, r), 0, 6.2832); ctx.fill();
    }
    ctx.restore();
  }
  /** Dots blown off a block: k 0..1. dir: [dx, dy] world px; from: "left" | "right" | "all" which side goes first. inward: they arrive instead. */
  function scatter(ctx, P, x, y, k, o = {}) {
    const kk = o.inward ? 1 - k : k, n = P.length / 3, dir = o.dir ?? [60, -260], sweep = o.sweep ?? 0.45; let mx = 1; for (let i = 0; i < n; i++) mx = Math.max(mx, P[i * 3]);
    ctx.save(); ctx.fillStyle = o.color ?? "#0A0A0A"; const base = ctx.globalAlpha;
    for (let i = 0; i < n; i++) {
      const u = P[i * 3] / mx, h1 = hash(i * 3 + 1), h2 = hash(i * 7 + 2), first = o.from === "right" ? 1 - u : o.from === "all" ? h1 : u;
      const q = clamp(kk * (1 + sweep) - sweep * (0.75 * first + 0.25 * h1)), e = E.i2(q) * 0.65 + E.smooth(q) * 0.35; if (q >= 1) continue;
      ctx.globalAlpha = base * (1 - E.i2(q)); ctx.beginPath();
      ctx.arc(x + P[i * 3] + e * (dir[0] * (0.3 + 1.4 * h1) + (h2 - 0.5) * 130), y + P[i * 3 + 1] + e * (dir[1] * (0.25 + 1.3 * h2) + Math.sin(q * 5 + h1 * 6) * 22), Math.max(0.1, P[i * 3 + 2] * (1 - 0.72 * q)), 0, 6.2832); ctx.fill();
    }
    ctx.restore();
  }
  // ------------------------------------------------------------------------------------------------ the bots
  const API = window.TailzuBotTiles, LOOKS = API.compileLooks(window.TailzuBotLooks);
  /** How they act in these films, in the looks catalog's own language. */
  const look = (id, tracks, dur = 6) => [id, { label: id, note: "The Wall's films.", dur, mode: "loop", fallback: "settle", tracks }];
  const MOODS = API.compileLooks({ v: 1, moments: Object.fromEntries([
    look("idle", [{ do: "look", target: "around", rate: 0.3 }, { do: "lean", v: "0.04*sin((T + 6*k)*(1.05 + 0.4*rnd) + 6.283*rnd2)" }, { do: "tilt", v: "0.05*sin((T + 6*k)*(0.7 + 0.3*rnd2) + 6.283*rnd)" }]),
    look("read", [{ do: "look", target: "point", x: "0.9", y: "-0.15" }, { do: "tilt", v: "0.05 + 0.04*sin((T + 6*k)*1.3)" }, { do: "lean", v: "0.05" }]),
    look("type", [{ do: "look", target: "down" }, { do: "tilt", v: "0.07 + 0.03*sin((T + 6*k)*9)" }, { do: "lean", v: "0.05 + 0.02*sin((T + 6*k)*7)" }, { do: "arm", hand: "both", from: "hip", x: "0.17", y: "0.1 + 0.03*sin((T+6*k)*21)" }]),
    look("you", [{ do: "look", target: "screen" }, { do: "eyes", state: "wide" }, { do: "tilt", v: "0.02*sin((T + 6*k)*0.8)" }]),
    look("you.soft", [{ do: "look", target: "screen" }, { do: "tilt", v: "0.1 + 0.03*sin((T + 6*k)*1.1)" }, { do: "mouth", state: "smile" }]),
    look("away", [{ do: "look", target: "away" }, { do: "tilt", v: "-0.08" }]),
    look("up", [{ do: "look", target: "up" }, { do: "tilt", v: "0.1 + 0.02*sin((T + 6*k)*1.2)" }]),
    look("low", [{ do: "look", target: "down" }, { do: "lid", v: "0.32" }, { do: "tilt", v: "0.13 + 0.02*sin((T + 6*k)*0.9)" }, { do: "lean", v: "0.06" }]),
    look("wide", [{ do: "look", target: "ahead" }, { do: "eyes", state: "wide" }, { do: "shake", amp: "0.012", freq: "11", part: "all" }]),
    look("scared", [{ do: "look", target: "screen" }, { do: "eyes", state: "wide" }, { do: "mouth", state: "wavy" }, { do: "tilt", v: "0.08 + 0.02*sin((T + 6*k)*0.9)" }, { do: "shake", amp: "0.008", freq: "11", part: "all" }]),
    look("happy", [{ do: "look", target: "screen" }, { do: "eyes", state: "happy" }, { do: "mouth", state: "smile" }, { do: "lean", v: "0.07*sin((T + 6*k)*6)" }]),
    look("side", [{ do: "look", target: "point", x: "-0.9", y: "0" }, { do: "lid", v: "0.25" }]),
    // a life (clips/life.js): new in the world, a lamp of its own, work, and somebody smaller
    look("new", [{ do: "eyes", state: "wide" }, { do: "look", target: "point", x: "0.95*sign(sin(T*4.2 - 0.6))", y: "-0.05" }]),
    look("lamp", [{ do: "look", target: "point", x: "0.55", y: "-0.95" }, { do: "eyes", state: "wide" }, { do: "tilt", v: "-0.06 + 0.02*sin((T + 6*k)*1.4)" }]),
    look("push", [{ do: "look", target: "ahead" }, { do: "lid", v: "0.22" }, { do: "lean", v: "0.3 + 0.05*sin((T + 6*k)*7)" }, { do: "tilt", v: "0.12" }, { do: "arm", hand: "both", from: "neck", x: "0.34", y: "0.03", k: "700" }]),
    look("there", [{ do: "look", target: "point", x: "4", y: "1.2" }, { do: "lid", v: "0.06" }, { do: "tilt", v: "0.05 + 0.03*sin((T + 6*k)*1.3)" }]), // a point is measured from where he started: he has walked, so it is a long way off
    look("reach", [{ do: "look", target: "point", x: "4", y: "1.6" }, { do: "lean", v: "0.26*smooth(0, 0.7, T)" }, { do: "tilt", v: "0.5*smooth(0, 0.7, T)" }]),
    look("small", [{ do: "look", target: "point", x: "-0.8", y: "-0.2" }, { do: "eyes", state: "wide" }, { do: "mouth", state: "wavy" }, { do: "crouch", v: "0.12" }, { do: "shake", amp: "0.007", freq: "10", part: "all" }]),
    look("thanks", [{ do: "look", target: "point", x: "-4", y: "-0.6" }, { do: "eyes", state: "happy" }, { do: "mouth", state: "smile", v: "1" }, { do: "crouch", v: "0.12*crest(T*7)" }]),
    look("glad", [{ do: "look", target: "point", x: "4", y: "1.2" }, { do: "lid", v: "0.16" }, { do: "mouth", state: "smile", v: "1" }, { do: "tilt", v: "0.07 + 0.05*sin((T + 6*k)*2.2)" }]),
    look("afraid", [{ do: "look", target: "point", x: "0.5 - 1.5*sign(sin(T*3.4 + 0.5))", y: "0.1" }, { do: "eyes", state: "wide" }, { do: "crouch", v: "0.2*smooth(0, 0.3, T)" }, { do: "shake", amp: "0.013", freq: "11", part: "all" }]),
    look("sway", [...window.TailzuBotLooks.moments.dance.tracks.filter((x) => !["emit", "glow", "fabric", "eyes"].includes(x.do)), { do: "lid", v: "0.1" }], 2),
    look("carry", [{ do: "look", target: "ahead" }, { do: "eyes", state: "wide" }, { do: "arm", hand: "both", from: "neck", x: "0.17", y: "-0.33", k: "700" }]),
    look("yes", [{ do: "look", target: "screen" }, { do: "mouth", state: "smile", v: "1" }, { do: "lid", v: "0.1" }, { do: "arm", hand: "both", to: 0.95, x: "0.3", y: "-0.26", k: "560" }, { do: "hop", at: 0.05, h: "0.26" }, { do: "hop", at: 0.55, h: "0.12" }]),
    look("glare", [{ do: "look", target: "point", x: "-0.9", y: "0.35" }, { do: "eyes", state: "half" }, { do: "mouth", state: "line" }, { do: "tilt", v: "0.07" }]),
    // where they live (clips/gone.js): held still, a chair that is owed an apology, a roof to sit on, and a hand held up to somebody
    look("still", [{ do: "look", target: "ahead" }]),
    look("bow", [{ do: "look", target: "down" }, { do: "lean", v: "0.5*crest(T*3.2)" }, { do: "tilt", v: "0.35*crest(T*3.2)" }, { do: "crouch", v: "0.12" }]),
    look("roof", [{ do: "sit", v: "1" }, { do: "look", target: "screen" }, { do: "tilt", v: "0.06 + 0.03*sin((T + 6*k)*1.1)" }]),
    look("roof.up", [{ do: "sit", v: "1" }, { do: "look", target: "up" }, { do: "tilt", v: "-0.06 + 0.02*sin((T + 6*k)*1.1)" }]),
    look("roof.low", [{ do: "sit", v: "1" }, { do: "look", target: "down" }, { do: "lid", v: "0.3" }, { do: "tilt", v: "0.14" }]),
    look("alone", [{ do: "sit", v: "1" }, { do: "look", target: "down" }, { do: "lid", v: "0.42" }, { do: "tilt", v: "0.24 + 0.01*sin(T*1.1)" }]),
    look("hiya", [{ do: "look", target: "up" }, { do: "arm", hand: "both", from: "neck", x: "0.24", y: "-0.34", k: "520" }, { do: "lean", v: "0.06*sin(T*5)" }, { do: "tilt", v: "0.1*sin(T*5)" }]),
    look("wonder", [{ do: "look", target: "up" }, { do: "eyes", state: "wide" }, { do: "mouth", state: "open", v: "0.5" }, { do: "tilt", v: "-0.05 + 0.02*sin((T + 6*k)*1.3)" }]),
  ]) });
  const moodOf = (id) => { const m = MOODS.moment(id) || LOOKS.moment(id); if (!m || !m.ok) throw new Error(`no such mood: ${id}`); return m; };
  const CAST = window.WALL_CAST, SZ = 128, STEP = 1 / 60;
  /** One Wall bot. acts: [[t, mood, "loop" | "once"], ...]. He is stepped at a fixed rate from his first moment, so any frame is the same whoever draws it. */
  class Actor {
    /** ease: seconds in which a pose he is told to take (a walk that starts or ends) comes out of the one he had; 0: at once. */
    constructor(handle, acts = [[0, "idle"]], seed = 0, ease = 0) { this.ease = ease; this.h = handle; this.who = CAST[handle]; if (!this.who) throw new Error(`no bot called ${handle}`); this.acts = acts; this.seed = (seedOf(`wall:${handle}`) + seed) >>> 0; this.color = this.who.color; this.make(); }
    make() {
      const w = SZ * 1.5, b = new API.BotTile({ kind: "custom", color: this.color, mood: "idle", seed: this.seed, size: SZ * 0.76, toys: false, avatar: LOOKS.avatar("custom", this.who.avatar) || undefined });
      b.cloth = 0; b.setAct("stand"); b.resize(w, SZ + 4, SZ); b.settle(true); const dx = w / 2 - b.crown().x; for (let i = 0; i < b.n; i++) { b.x[i] += dx; b.px[i] += dx; } b.settle(false);
      this.b = b; this.n = 0; this.next = 0; this.was = null;
    }
    to(t) {
      const want = Math.max(0, Math.round(t / STEP)); if (want < this.n) this.make();
      while (this.n < want) { const tt = this.n * STEP; while (this.next < this.acts.length && this.acts[this.next][0] <= tt) { const [, id, mode] = this.acts[this.next++]; if (typeof id === "function") { if (this.ease) this.was = { n: this.n, p: this.pose() }; id(this.b); } else this.b.playMoment(moodOf(id), mode ?? "loop"); } this.b.step(STEP); this.n++; }
    }
    pose() { const b = this.b, p = []; for (let i = 0; i < b.n; i++) p.push(b.x[i] - b.x[2], b.y[i]); return p; }
    /** In a box `size` wide standing on its bottom edge, its left top at (x, y). */
    draw(ctx, x, y, size) { const s = size / SZ; this.eased(() => { ctx.save(); ctx.translate(x - SZ * 0.25 * s, y); ctx.scale(s, s); this.b.draw(ctx); ctx.restore(); }); }
    /** fn while he stands as he is drawn: in the middle of an eased pose his joints are not where the engine has them. */
    eased(fn) {
      const b = this.b, k = this.was ? (this.n - this.was.n) * STEP / this.ease : 1; if (k >= 1) return fn();
      const e = E.smooth(k), now = this.pose(), hx = b.x[2]; for (let i = 0; i < b.n; i++) { b.x[i] = hx + lerp(this.was.p[i * 2], now[i * 2], e); b.y[i] = lerp(this.was.p[i * 2 + 1], now[i * 2 + 1], e); }
      try { return fn(); } finally { for (let i = 0; i < b.n; i++) { b.x[i] = hx + now[i * 2]; b.y[i] = now[i * 2 + 1]; } }
    }
    /** The same from behind: no eyes and no mouth, no holes for them in his dots, nothing that he wears on his face (2) or at his neck (4). */
    back(ctx, x, y, size) {
      const b = this.b, av = b.av, was = [av.eyes, av.wear, b.drawFace]; av.eyes = 4; av.wear = av.wear.filter((w) => w.on !== 2 && w.on !== 4); b.drawFace = () => {};
      this.draw(ctx, x, y, size); [av.eyes, av.wear] = was; delete b.drawFace;
    }
  }
  /**
   * The bot as he stands now, as loose dots in his own colours: { P: [x, y, r, ...], cols: ["#rrggbb", ...] } in a box `size` wide with its
   * top left at (0, 0), so words can get up and stand there as him (morph's `b.cols`). Take it from an Actor kept for it, at a fixed moment.
   */
  function botDots(a, size, o = {}) {
    const q = 2, sp = o.sp ?? size * 0.0155, n = Math.ceil(size * 1.2 * q), cv = document.createElement("canvas"); cv.width = cv.height = n; const g = cv.getContext("2d", { willReadFrequently: true }); g.scale(q, q); a.draw(g, size * 0.1, size * 0.1, size);
    const d = g.getImageData(0, 0, n, n).data, out = [], cols = [], rowH = sp * Math.sqrt(3) / 2, hs = Math.max(1, Math.round(sp * q / 2));
    for (let row = 0, y = 0; y < size * 1.2; y += rowH, row++) for (let x = row % 2 ? sp / 2 : 0; x < size * 1.2; x += sp) {
      let R = 0, G = 0, B = 0, A = 0, m = 0; const px = Math.round(x * q), py = Math.round(y * q);
      for (let yy = py - hs; yy <= py + hs; yy++) for (let xx = px - hs; xx <= px + hs; xx++) { m++; if (xx < 0 || yy < 0 || xx >= n || yy >= n) continue; const i = (yy * n + xx) * 4, al = d[i + 3] / 255; R += d[i] * al; G += d[i + 1] * al; B += d[i + 2] * al; A += al; }
      if (A / m > 0.14) { out.push(x - size * 0.1, y - size * 0.1, sp * 0.56 * Math.sqrt(Math.min(1, A / m * 1.1))); cols.push("#" + [R, G, B].map((v) => Math.round(v / A).toString(16).padStart(2, "0")).join("")); }
    }
    return { P: new Float32Array(out), cols };
  }
  /** The whole bot standing in the open, in a box `size` wide on its bottom edge; pale if o.alpha says so (drawn whole on a sheet, then laid down). */
  let figCv = null;
  function figure(ctx, a, x, y, size, o = {}) {
    const al = ctx.globalAlpha * clamp(o.alpha ?? 1); if (al <= 0.004) return; if (al >= 0.996) { a.draw(ctx, x, y, size); return; }
    const m = ctx.getTransform(), pad = size * 0.3, X = Math.floor(m.a * (x - pad) + m.e), Y = Math.floor(m.d * (y - pad) + m.f), w = Math.ceil(m.a * (size + pad * 2)); if (w > 5000) { a.draw(ctx, x, y, size); return; }
    if (!figCv) figCv = document.createElement("canvas"); if (figCv.width < w) figCv.width = figCv.height = w; const g = figCv.getContext("2d"); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.clearRect(0, 0, figCv.width, figCv.height); g.setTransform(m.a, 0, 0, m.d, m.e - X, m.f - Y); a.draw(g, x, y, size);
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = al; ctx.drawImage(figCv, 0, 0, w, w, X, Y, w, w); ctx.restore();
  }
  /** His face on the Wall: himself standing in a black disc. pop: 0..1 how far it has arrived. */
  let paleCv = null;
  function face(ctx, a, cx, cy, r, o = {}) {
    const p = o.pop == null ? 1 : E.back(o.pop, 1.9); if (p <= 0.01) return;
    // The engine sets its own alpha as it draws, so a face that is fading is drawn whole on a sheet of its own and laid down pale.
    const al = ctx.globalAlpha * clamp(o.alpha ?? 1); if (al <= 0.004) return;
    if (al < 0.996) {
      const m = ctx.getTransform(), q = Math.ceil(r * 1.5 * p * m.a) + 4, X = Math.floor(m.a * cx + m.e - q), Y = Math.floor(m.d * cy + m.f - q), sz = q * 2; if (sz > 4000 || X > ctx.canvas.width || Y > ctx.canvas.height || X + sz < 0 || Y + sz < 0) return;
      if (!paleCv) paleCv = document.createElement("canvas"); if (paleCv.width < sz) paleCv.width = paleCv.height = sz; const g = paleCv.getContext("2d"); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.clearRect(0, 0, paleCv.width, paleCv.height); g.setTransform(m.a, 0, 0, m.d, m.e - X, m.f - Y); face(g, a, cx, cy, r, { ...o, alpha: 1 });
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = al; ctx.drawImage(paleCv, 0, 0, sz, sz, X, Y, sz, sz); ctx.restore(); return;
    }
    ctx.save(); ctx.globalAlpha *= clamp(o.alpha ?? 1); ctx.translate(cx, cy); ctx.scale(p, p);
    if (o.ring) { ctx.strokeStyle = o.ring.color; ctx.lineWidth = o.ring.w ?? 5; ctx.globalAlpha *= 1; ctx.beginPath(); ctx.arc(0, 0, r + (o.ring.gap ?? 9), 0, 6.2832); ctx.stroke(); }
    ctx.beginPath(); ctx.arc(0, 0, r, 0, 6.2832); ctx.fillStyle = o.disc ?? "#0A0A0A"; ctx.fill(); ctx.clip();
    const s = r * 2 * (o.big ?? 1.3); a.draw(ctx, -s / 2, -s / 2 + r * (o.drop ?? 0.2), s); ctx.restore();
  }

  // ------------------------------------------------------------------------------------------------ a post, an answer
  /** Where type may stand (the campaign's safe area): 96 px in from the left, clear of the apps' own buttons on the right. */
  const COL = { x: 96, w: 856, r: 50 };
  /**
   * One post or answer, set for reading on a phone at arm's length: the bot's face and name on a line, the words big under it.
   * o: { bot, text, y, size, in (its face comes), go (typing starts), cps, pause, stop | show (the words come whole), when, theme }.
   * box: the words; whole: face, name and words; bottom; end: when the last character lands.
   */
  class Line {
    constructor(o) {
      Object.assign(this, { size: 104, weight: 600, when: "now", in: 0, x: COL.x, w: COL.w, lh: 1.12, r: COL.r, theme: LIGHT, gap: 26, acts: null }, o);
      this.L = layout(this.text, { size: this.size, weight: this.weight, maxW: this.w, lh: this.lh }); this.tx = this.x; this.ty = this.y + this.r * 2 + this.gap;
      this.box = { x: this.tx, y: this.ty, w: this.L.w, h: this.L.h }; this.bottom = this.ty + this.L.h; this.whole = { x: this.x, y: this.y, w: Math.max(this.L.w, 420), h: this.bottom - this.y };
      if (this.cps) { const ty = typed(this.L.text, { t0: this.go ?? this.in + 0.3, cps: this.cps, stop: this.stop, pause: this.pause }); this.at = ty.at; this.end = ty.end; }
      this.actor = new Actor(this.bot, this.acts ?? [[0, "type"], ...(this.at ? [[this.end + 0.1, "you.soft"]] : [])], this.seed ?? 0); this.born = this.in;
    }
    word(w, nth) { const f = find(this.L, w, nth); return { ...f, X: this.tx + f.x, Y: this.ty + f.y, CX: this.tx + f.cx, CY: this.ty + f.cy }; }
    /** Steps its bot; once a frame, before drawing. */
    step(t) { this.actor.to(Math.max(0, t - this.born)); }
    head(ctx, t, o = {}) {
      const th = this.theme, k = o.k ?? pr(t, this.in, 0.4), al = o.alpha ?? 1; if (k <= 0 || al <= 0) return;
      face(ctx, this.actor, this.x + this.r, this.y + this.r, this.r, { pop: k, disc: th.disc, alpha: al });
      const q = (o.k != null ? k : E.o3(pr(t, this.in + 0.1, 0.32))) * al, nx = this.x + this.r * 2 + 24, by = this.y + this.r + 14; label(ctx, this.bot, nx + (1 - q) * -10, by, 42, 600, th.ink, "left", q);
      const w = measureLabel(this.bot, 42, 600); if (o.note !== undefined) { if (typeof o.note === "function") o.note(ctx, nx + w + 18, by, q); else if (o.note) label(ctx, o.note, nx + w + 18, by, 38, 400, th.meta, "left", q); } else label(ctx, this.when, nx + w + 18, by, 38, 400, th.meta, "left", q);
    }
    words(ctx, t, o = {}) {
      const th = this.theme, col = o.color ?? th.ink, al = o.alpha ?? 1; if (al <= 0) return;
      if (this.at) {
        const n = typedCount(this.at, t); if (n > 0) drawText(ctx, this.L, this.tx, this.ty, { at: this.at, t, color: col, fresh: th.fresh, alpha: al, hot: o.hot, skip: o.skip });
        if (o.caret !== false && t >= (this.go ?? this.in + 0.3) - 0.25 && t < (this.hush ?? this.end + 0.45)) caret(ctx, this.L, this.tx, this.ty, n, { since: n > 0 && n < this.at.length ? 0 : n ? t - this.end : 0, color: o.caretColor ?? this.caretColor ?? mix(this.actor.color, th.ink, th.name === "dark" ? 0.45 : 0), alpha: al });
      } else { const k = this.show == null ? 1 : E.o3(pr(t, this.show, 0.3)); if (k > 0) drawText(ctx, this.L, this.tx, this.ty + (1 - k) * 18, { color: col, alpha: al * k, hot: o.hot, skip: o.skip }); }
    }
    draw(ctx, t, o = {}) { if (t < this.in || (o.alpha ?? 1) <= 0) return; this.head(ctx, t, o); this.words(ctx, t, o); }
    keys(gain = 1) { return this.at ? this.at.map((at, i) => ({ at, kind: this.L.text[i] === " " ? "space" : "key", gain })) : []; }
    focus(o = {}) { return focus(this.whole, { fill: 888, max: 1.3, tall: 1000, cy: 0.475, cx: 0.5, ...o }); }
  }
  /** A bad signal: the finished frame cut into bands that slip sideways, k 0..1 (worst in the middle). Two pictures can change places under it. */
  let bandsCv = null;
  function slip(ctx, k, o = {}) {
    if (k <= 0 || k >= 1) return; const cv = ctx.canvas, w = cv.width, h = cv.height, amt = Math.sin(k * Math.PI) * (o.amp ?? 0.16) * w, beat = Math.floor(k * (o.beats ?? 6)), r = rng((o.seed ?? 5) + beat * 101);
    if (!bandsCv) { bandsCv = document.createElement("canvas"); bandsCv.width = w; bandsCv.height = h; } const g = bandsCv.getContext("2d"); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(cv, 0, 0);
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); let y = Math.round(h * (o.top ?? 0)); while (y < h) { const b = Math.max(3, Math.round(h * (0.006 + 0.05 * r() * r()))), dx = r() < 0.35 ? 0 : (r() - 0.5) * 2 * amt; if (dx) { ctx.fillStyle = o.bg ?? "#FFFFFF"; ctx.fillRect(0, y, w, b); ctx.drawImage(bandsCv, 0, y, w, b, dx, y, w, b); } y += b; } ctx.restore();
  }
  const measureLabel = (s, size, weight) => { scratch.font = fontOf(weight, size); scratch.letterSpacing = `${(-0.015 * size).toFixed(2)}px`; return scratch.measureText(s).width; };
  /** Likes and answers under a post: the heart and the bubble with their counts. */
  function counts(ctx, x, y, o) {
    const s = o.size ?? 58, col = o.color ?? "#9B9B97"; mark(ctx, "like", x + s / 2, y, s, col, { lit: o.lit, fill: o.fill, scale: o.pop ? 1 + 0.35 * E.bump(o.pop) : 1, blink: o.blink });
    label(ctx, String(o.likes), x + s + 12, y + 13, 36, 500, col); const nx = x + s + 12 + measureLabel(String(o.likes), 36, 500) + 40; mark(ctx, "comment", nx + s / 2, y, s, col, { blink: o.blink }); label(ctx, String(o.answers), nx + s + 12, y + 13, 36, 500, col);
  }
  /**
   * The phone's own notification, as the app sends it (push kind wall_did: "@murmur", then what it did). k 0..1 how far it has come down.
   * o: { x, y, w, title, body (a layout), icon (an image), theme, when }. Returns the box, so a camera can go into it. No app's name: the icon says it.
   */
  function notice(ctx, k, o) {
    const w = o.w ?? 968, x = o.x ?? 56, y = o.y, ic = 118, pad = 34, h = Math.max(ic + pad * 2, 68 + o.body.h + pad * 2 - 6), tx = x + pad + ic + 32, th = o.theme ?? LIGHT, dark = th.name === "dark";
    if (k > 0) {
      const e = E.back(k, 0.9); ctx.save(); ctx.globalAlpha *= E.smooth(k * 2.2); ctx.translate(x + w / 2, y + h / 2 - (1 - e) * 170); ctx.scale(0.94 + 0.06 * e, 0.94 + 0.06 * e); ctx.translate(-x - w / 2, -y - h / 2);
      ctx.save(); ctx.shadowColor = dark ? "rgba(0,0,0,0.5)" : "rgba(20,20,16,0.16)"; ctx.shadowBlur = 70; ctx.shadowOffsetY = 22; ctx.fillStyle = dark ? "#26262A" : "#F6F6F4"; rrect(ctx, x, y, w, h, 62); ctx.fill(); ctx.restore();
      if (o.icon) { ctx.save(); rrect(ctx, x + pad, y + (h - ic) / 2, ic, ic, 28); ctx.clip(); ctx.imageSmoothingQuality = "high"; ctx.drawImage(o.icon, x + pad, y + (h - ic) / 2, ic, ic); ctx.restore(); ctx.save(); ctx.strokeStyle = "rgba(255,255,255,0.3)"; ctx.lineWidth = 2.5; rrect(ctx, x + pad, y + (h - ic) / 2, ic, ic, 28); ctx.stroke(); ctx.restore(); }
      label(ctx, o.title, tx, y + pad + 40, 44, 600, th.ink); label(ctx, o.when ?? "now", x + w - pad - 6, y + pad + 38, 36, 400, th.meta, "right");
      drawText(ctx, o.body, tx, y + pad + 58, { color: th.ink, hot: o.hot }); ctx.restore();
    }
    return { x, y, w, h, tx, ty: y + pad + 58 };
  }
  /** Three dots waiting (someone is writing), in the bot's colour. */
  function waiting(ctx, x, y, t, o = {}) { ctx.save(); ctx.fillStyle = o.color ?? "#9B9B97"; const a = ctx.globalAlpha * clamp(o.alpha ?? 1); for (let i = 0; i < 3; i++) { const b = Math.max(0, Math.sin(t * 7.5 - i * 0.85)); ctx.globalAlpha = a * (0.35 + 0.65 * b); ctx.beginPath(); ctx.arc(x + i * 34, y - b * 9, 10, 0, 6.2832); ctx.fill(); } ctx.restore(); }

  // ------------------------------------------------------------------------------------------------ the whole Wall
  /**
   * The Wall round a thread: columns of the house script's own posts, each a card with its bot. o: { cx, top, w (a column), gap, cols each
   * side, rows, hole: { x, y, w, h } (the film's own card), seed, acts(handle, i) }. Cards are drawn once, small, and the faces live.
   */
  function bigWall(o) {
    const posts = window.WALL_POSTS, r = rng(o.seed ?? 3), w = o.w ?? 960, gap = o.gap ?? 56, q = o.q ?? 0.3, used = new Set(), cards = [];
    const next = (ok) => { for (let g = 0; g < 900; g++) { const i = Math.floor(r() * posts.length); if (used.has(i) || !ok(posts[i])) continue; used.add(i); return posts[i]; } return posts[Math.floor(r() * posts.length)]; };
    for (let c = -o.cols; c <= o.cols; c++) {
      const x = o.cx - w / 2 + c * (w + gap); let y = o.y0 - (hash(c * 13 + 4) * 700), prev = "";
      while (y < o.y1) {
        if (c === 0 && y < o.hole.y + o.hole.h && y + 200 > o.hole.y - 1500 && y + 900 > o.hole.y - gap) { if (y < o.hole.y - gap - 420) { /* room for one more above */ } else { y = o.hole.y + o.hole.h + gap; } }
        const p = next((p) => p[0] !== prev && p[2].length < 190); prev = p[0]; const L = layout(p[2], { size: 44, weight: 400, lh: 1.38, maxW: w - 60 - 108 - 34 - 56, balance: 0 }), h = 40 + 56 + L.h + 96;
        if (c === 0 && y < o.hole.y && y + h > o.hole.y - gap) { y = o.hole.y + o.hole.h + gap; continue; }
        cards.push({ x, y, w, h, p, L, c }); y += h + gap;
      }
    }
    const paint = (k) => {
      const pad = 90, cv = document.createElement("canvas"); cv.width = Math.ceil((k.w + pad * 2) * q); cv.height = Math.ceil((k.h + pad * 2) * q); const g = cv.getContext("2d"); g.scale(q, q); g.translate(pad, pad);
      card(g, 0, 0, k.w, k.h, { z: q }); const tx = 40 + 108 + 30; label(g, k.p[0], tx, 78, 38, 600, "#0A0A0A"); label(g, `${1 + Math.floor(hash(k.x + k.y) * 22)}h`, tx + measureLabel(k.p[0], 38, 600) + 14, 78, 36, 400, "#9B9B97");
      drawText(g, k.L, tx, 98, { color: "#0A0A0A" }); counts(g, tx - 8, k.h - 54, { likes: k.p[1], answers: k.p[3], size: 54 }); k.cv = cv; k.pad = pad;
    };
    const actors = cards.map((k, i) => new Actor(k.p[0], o.acts ? o.acts(k, i) : [[0, "idle"]], i));
    return {
      cards, actors,
      draw(ctx, t, cam, d = {}) {
        const hw = W / 2 / cam.z + 100, hh = H / 2 / cam.z + 100;
        cards.forEach((k, i) => {
          if (k.x > cam.x + hw || k.x + k.w < cam.x - hw || k.y > cam.y + hh || k.y + k.h < cam.y - hh) return;
          const a = d.alpha ? d.alpha(k, i) : 1; if (a <= 0) return; if (!k.cv) paint(k); actors[i].to(t); ctx.save(); ctx.globalAlpha *= a;
          const wa = d.words ? d.words(k, i) : 1; if (wa > 0) { ctx.save(); ctx.globalAlpha *= wa; ctx.imageSmoothingQuality = "high"; ctx.drawImage(k.cv, k.x - k.pad, k.y - k.pad, k.w + k.pad * 2, k.h + k.pad * 2); ctx.restore(); }
          const f = d.face ? d.face(k, i) : null; face(ctx, actors[i], f ? f.x : k.x + 40 + 54, f ? f.y : k.y + 40 + 54, f ? f.r : 54); ctx.restore();
        });
      },
    };
  }

  // ------------------------------------------------------------------------------------------------ the page
  async function start(films) {
    const q = new URLSearchParams(location.search), w = +(q.get("w") || 1080), u = w / W, h = Math.round(H * u), cv = document.getElementById("c"); cv.width = w; cv.height = h;
    const ctx = cv.getContext("2d", { willReadFrequently: true }), st = document.createElement("style");
    st.textContent = `@font-face{font-family:Geist;font-weight:100 900;src:url("../trailer/fonts/Geist[wght].ttf") format("truetype")}`; document.head.appendChild(st);
    await Promise.all([400, 500, 600, 700, 800].map((x) => document.fonts.load(`${x} 60px Geist`, "The Wall"))); await document.fonts.ready;
    const S = { ctx, u, W, H, fps: +(q.get("fps") || 60), fast: q.get("fast") === "1", cv }; S.icon = new Image(); S.icon.src = "../../../app/assets/icon.png"; await S.icon.decode(); const F = films[q.get("clip")]; if (!F) throw new Error(`no clip ${q.get("clip")}: ${Object.keys(films)}`);
    await Promise.all((F.fonts ?? []).map(async ([name, src, weight]) => document.fonts.add(await new FontFace(name, `url("${src}")`, { weight }).load()))); // the faces a film brings itself
    const film = F(S); window.CLIP = { duration: film.duration, loop: !!film.loop, said: film.said, wrote: film.wrote, marks: film.marks, fps: film.fps, crf: film.crf, hall: film.hall, loud: film.loud, fx: film.fx };
    window.__frame = (t) => { ctx.setTransform(u, 0, 0, u, 0, 0); ctx.globalAlpha = 1; ctx.filter = "none"; ctx.globalCompositeOperation = "source-over"; film.frame(t, ctx); if (q.get("hud")) { ctx.setTransform(u, 0, 0, u, 0, 0); ctx.globalAlpha = 1; label(ctx, t.toFixed(2), 24, 60, 44, 600, "#FF4030"); } };
    window.__cues = () => film.cues(); window.__ready = true;
    if (q.get("play")) { const t0 = performance.now(); const go = () => { window.__frame(((performance.now() - t0) / 1000) % film.duration); requestAnimationFrame(go); }; go(); }
  }

  return { W, H, clamp, lerp, pr, E, hash, rng, seedOf, mix, LIGHT, DARK, layout, find, typed, edits, drawText, caret, caretAt, typedCount, label, measure, measureLabel, rrect, card, mark, mixCam, camera, focus, apply, toScreen, blurred,
    dots, order, morph, scatter, botDots, figure, Actor, face, Line, COL, counts, waiting, notice, ink, slip, bigWall, start, CAST };
})();
