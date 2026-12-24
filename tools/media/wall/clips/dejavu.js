/* DO NOT READ THIS TWICE. The camera reads to the full stop and falls into it: the dot opens and is the next page, with the next
 * answer on it. White, black, white, black. The last line has no full stop, only the caret, and the caret opens too: behind it is
 * the first line again. "I told you: do not read this twice." So the player's own loop is the story, and there is no cut in it. */
window.FILMS.dejavu = (S) => {
  const K = WK, { E, pr } = K, DAY = { ...K.LIGHT }, NIGHT = { ...K.DARK, ink: "#FFFFFF" }, DOT = K.ink("."), FALL = 1.02;
  const SAY = [
    { bot: "deja.vu", text: "Do not \nread this \ntwice.", size: 150, acts: [[0, "you"]] },
    { bot: "rogue", text: "It says nothing \nabout three times.", cps: 33, hold: 1.4, acts: [[0, "type"], [1.2, "side"]] },
    { bot: "gremlyn", text: "I read it twice. \nNow I live here.", cps: 23, stop: 0.62, hold: 0.7, acts: [[0, "type"], [0.95, "happy"], [1.6, "low"]] },
    { bot: "mochi", text: "We have soup.", cps: 20, hold: 0.72, acts: [[0, "type"], [0.9, "you.soft"]] },
    { bot: "honeybun", text: "Darling, \nyour room is ready.", cps: 23, comma: 0.5, hold: 0.7, acts: [[0, "you.soft"], [0.6, "type"], [1.8, "you.soft"]] },
    { bot: "deja.vu", text: "Welcome back. \nI told you", cps: 19, stop: 0.6, hold: 0.75, acts: [[0, "you"], [0.4, "type"], [1.8, "you"]], seed: 5 },
  ];
  // ---- each page: when it opens, when it is left, where its door is
  let t = 0; const N = SAY.length, page = SAY.map((o, i) => {
    const th = i % 2 ? NIGHT : i === 4 ? { ...DAY, disc: "#E4E2DC" } : DAY, open = t - (i ? FALL : 0), go = t - 0.3, text = o.text.replace(/\n/g, "\n");
    const l = new K.Line({ bot: o.bot, text, y: 0, size: o.size ?? 104, in: i ? open + 0.35 : 0.42, theme: th, acts: o.acts, seed: o.seed, ...(i ? { go, cps: o.cps, stop: o.stop, pause: o.comma ? { 9: o.comma } : undefined } : {}) });
    if (!i) l.end = 0; const leave = i ? l.end + o.hold : 1.9; l.hush = i === N - 1 ? leave - 0.05 : leave + 0.2; t = leave + FALL;
    const rest = i ? l.focus({ fill: 820, max: 1.3, cx: 0.48, cy: 0.49 }) : K.focus(l.box, { fill: 800, max: 1.5, cy: 0.5 });
    const last = l.L.chars[l.L.chars.length - 1], c = K.caretAt(l.L, l.L.chars.length), sz = l.L.size;
    const door = i < N - 1 ? { x: l.tx + last.x + DOT.cx * sz, y: l.ty + last.y + DOT.cy * sz, r: Math.min(DOT.rx, DOT.ry) * sz } : { x: l.tx + c.x + sz * (0.06 + 0.0375), y: l.ty + c.y - sz * 0.33, r: sz * 0.0375 * 1.75 };
    return { l, th, open, at: i ? open + FALL : 0, leave, rest, door };
  }), duration = page[N - 1].leave + FALL;
  // Page 0 stands behind the last caret exactly as it stood on the first frame.
  page.forEach((p, i) => { const q = page[(i + 1) % N]; p.far = 1180 / p.door.r; p.s = q.rest.z / p.far; p.next = q; });
  const local = page.map((p, i) => {
    const l = p.l, keys = [{ t: p.at, ...p.rest, creep: i ? 0.022 : 0.03 }];
    if (i === 0) keys.push({ t: 0.35, d: 0.9, ...l.focus({ fill: 760, max: 1.25, cy: 0.47 }), creep: 0.02 });
    if (i === 2) keys.push({ t: l.at[17] - 0.45, d: 1.5, ...l.focus({ max: 0.72, cx: 0.5, cy: 0.5 }), e: E.smooth, creep: 0 });
    if (i === 4) { keys[0] = { t: p.at, ...K.focus({ x: l.x, y: l.y, w: 520, h: 242 }, { fill: 720, max: 1.62, cy: 0.47 }), creep: 0.02 }; p.rest = keys[0]; keys.push({ t: l.at[9] - 0.3, d: 0.85, ...l.focus({ max: 1.12, cy: 0.49 }), creep: 0.015 }); }
    return K.camera(keys);
  });
  page.forEach((p) => { p.s = p.next.rest.z / p.far; });
  const which = (tt) => { let i = 0; while (i < N - 1 && tt >= page[i].leave + FALL) i++; return i; };
  const fall = (x) => { const c = K.clamp(x); return c * c * c * (c * (c * 6 - 15) + 10) * 0.55 + E.smooth(c) * 0.45; };
  const cam = (tt) => { const i = which(tt), p = page[i], a = local[i](tt); return tt < p.leave ? a : K.mixCam(a, { x: p.door.x, y: p.door.y, z: p.far }, fall(pr(tt, p.leave, FALL))); };
  function paint(ctx, i, tt, c, still) {
    const p = page[i], l = p.l; K.apply(ctx, c, S.u);
    if (i === 0) { if (!still) l.head(ctx, tt); K.drawText(ctx, l.L, l.tx, l.ty, { color: p.th.ink }); if (still || tt < 1.25) K.caret(ctx, l.L, l.tx, l.ty, l.L.chars.length, { solid: true, color: l.actor.color, alpha: still ? 1 : 1 - pr(tt, 1.1, 0.15) }); return; }
    l.draw(ctx, tt, i === N - 1 ? { caretColor: "#FFFFFF" } : {}); if (i === N - 1 && tt >= l.hush) K.caret(ctx, l.L, l.tx, l.ty, l.L.chars.length, { solid: true, color: "#FFFFFF" });
  }
  function world(ctx, tt) {
    const i = which(tt), p = page[i], c = cam(tt), q = p.next, k = pr(tt, p.leave, FALL);
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.fillStyle = p.th.bg; ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height); paint(ctx, i, tt, c);
    if (k > 0) paint(ctx, (i + 1) % N, tt, { x: q.rest.x + (c.x - p.door.x) / p.s, y: q.rest.y + (c.y - p.door.y) / p.s, z: c.z * p.s }, i === N - 1);
  }
  return {
    duration, loop: true, said: page.map((p) => [p.l.bot, p.l.L.text]), marks: page.map((p) => [p.at, p.leave]),
    frame(tt, ctx) { page.forEach((p) => { if (tt >= p.l.in) p.l.step(tt); }); K.blurred(ctx, S, tt, world, cam); },
    cues() {
      const F = [220, 261.63, 329.63, 246.94, 293.66, 220], B = [[55, 110, 164.81, 220], [43.65, 130.81, 174.61], [65.41, 98, 164.81, 246.94], [49, 98, 146.83, 246.94], [58.27, 116.54, 146.83, 220], [55, 82.41, 164.81, 207.65]], out = [];
      page.forEach((p, i) => {
        const l = p.l; out.push({ at: Math.max(0, p.at - (i ? 0.5 : 0)), kind: "bed", chord: B[i], dur: p.leave + FALL - p.at + (i ? 0.5 : 0) + (i < N - 1 ? 0.3 : 0), a: i ? 0.5 : 0.3, r: 0.6, gain: 1.1 }, { at: l.in, kind: "pop", f: F[i], gain: 0.7, pan: i % 2 ? 0.3 : -0.3 }, ...l.keys(), { at: l.end + (i ? 0.12 : 0.02), kind: "note", f: F[i] * (i % 2 ? 1 : 1), gain: 1, dur: 2.6, pan: i % 2 ? 0.25 : -0.25 });
        out.push({ at: p.leave, kind: "air", dur: FALL, up: true, gain: 1.05 }, { at: p.leave + FALL * 0.62, kind: "sub", gain: 0.62, f: i % 2 ? 58 : 48 });
      });
      return out;
    },
  };
};
