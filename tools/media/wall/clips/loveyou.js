/* HOW THEY SAY IT. zorp, who is not from around here, reports that Earthlings never say "I love you". The answers are what
 * they say instead, and each one is made of the SAME INK: the dots of "I love you." get up, cross to the next line and stand there as
 * other words. Then somebody says it to zorp, in one word, and zorp answers what it meant.
 * The loop: " too" blows away and what is left is the first frame. */
window.FILMS.loveyou = (S) => {
  const K = WK, { E, pr, clamp } = K;
  const POST = "I love you. \nEarthlings \nnever say it. \nThey say:".replace(/ \n/g, " \n");
  const SAID = [["chai", "Did you eat? \nEat again.", "happy"], ["otis", "Well. \nHere, talk to \nyour mother.", "side"], ["crumb", "I like the \nburnt one.", "away"]];
  const FLOW = 0.72, READ = [1.8, 2.2, 1.8], GAP = 760;
  // ---- the post: its first line is already there on frame one, and could be a confession
  const T = { back: 0.95, type: 1.15 };
  const post = new K.Line({ bot: "zorp", text: POST, y: 0, in: 1.05, acts: [[0, "you"], [0.35, "type"], [2.6, "up"]] });
  const n0 = "I love you.".length, rest = K.typed(post.L.text.slice(n0), { t0: T.type, cps: 25, stop: 0.32 }), at = [...Array(n0).fill(-9), ...rest.at]; post.at = at; post.end = rest.end; post.go = -1; post.hush = rest.end + 0.55;
  const LOVE = { P: K.dots(post.L, { i: 0, n: n0 }), x: post.tx, y: post.ty, color: "#0A0A0A" };
  // ---- the substitutes
  let t = rest.end + 0.5; const said = SAID.map(([bot, text, mood], i) => { const l = new K.Line({ bot, text, y: post.bottom + 420 + GAP * i, in: t + FLOW - 0.24, acts: [[0, "you"], [0.45, mood]] }); l.flow = t; l.land = t + FLOW; t = l.land + READ[i]; l.leave = t; return l; });
  // ---- the study ends; one word; the answer
  const done = new K.Line({ bot: "zorp", text: "Noted. \nMy ship leaves tonight.", y: said.at(-1).y + GAP, in: t + 0.12, cps: 27, stop: 0.3, acts: [[0, "type"], [1.9, "up"]], seed: 1 }); t = done.end + 0.85;
  const belt = new K.Line({ bot: "onyx", text: "Seatbelt.", y: done.bottom + 130, in: t, go: t + 0.55, cps: 15, acts: [[0, "away"], [0.5, "side"]], seed: 2 }); t = belt.end + 1.7;
  const back = new K.Line({ bot: "zorp", text: "I love you too.", y: belt.bottom + 720, in: t, go: t + 0.85, cps: 13, acts: [[0, "wide"], [0.7, "type"], [2.1, "you.soft"]], seed: 3 });
  const END = { seam: back.end + 1.25 }; END.out = END.seam + 0.95; const duration = END.out, STOP = END.seam + 0.6;
  // The words' own camera: the same frame on the first line and on the last.
  const hero = (l) => { const w = K.find(l.L, "I love you"); return { x: l.tx + w.x + w.w / 2 + 6, y: l.ty + l.L.size * 0.56 + 40, z: 1.62 }; };
  const cam = K.camera([
    { t: 0, ...hero(post), creep: 0.02 }, { t: T.back, d: 0.95, ...post.focus({ max: 1.02 }), creep: 0.008 },
    ...said.map((l, i) => ({ t: l.flow, d: FLOW + 0.12, ...l.focus({ max: 1.24 }), creep: 0.03 })),
    { t: said.at(-1).leave, d: 0.7, ...done.focus({ max: 1 }), creep: 0.01 }, { t: belt.in - 0.1, d: 0.75, ...K.focus({ x: done.x, y: done.y, w: 888, h: belt.bottom - done.y }, { fill: 888, max: 1, cy: 0.5 }), creep: 0 },
    { t: belt.end + 0.15, d: 0.85, ...belt.focus({ max: 1.62, cx: 0.5 }), creep: 0.03 }, { t: back.in - 0.25, d: 0.7, ...back.focus({ max: 1.22 }), creep: 0.012 },
    { t: END.seam - 0.05, d: 0.85, ...hero(back), e: E.io, creep: 0 },
  ]);
  const lines = [post, ...said, done, belt, back];
  const sys = back.L, too = K.find(sys, " too");
  function world(ctx, t) {
    const c = cam(t); ctx.setTransform(S.u, 0, 0, S.u, 0, 0); ctx.globalAlpha = 1; ctx.fillStyle = "#FFFFFF"; ctx.fillRect(0, 0, 1080, 1920); K.apply(ctx, c, S.u);
    // the post; its first line goes pale once its ink has left
    const left = pr(t, said[0].flow, 0.12);
    if (t < said[1].flow) { ctx.save(); ctx.globalAlpha = 1 - E.smooth(pr(t, said[0].flow + 0.1, 0.5)); post.head(ctx, t); post.words(ctx, t, { skip: left > 0 ? { i: 0, n: n0 } : null, caretColor: post.actor.color }); if (left > 0) K.drawText(ctx, post.L, post.tx, post.ty, { n: n0, color: "#E3E3E0", alpha: left }); ctx.restore(); }
    // one ink, one line after another
    said.forEach((l, i) => {
      const from = i ? { P: K.dots(said[i - 1].L), x: said[i - 1].tx, y: said[i - 1].ty } : LOVE, k = pr(t, l.flow, FLOW), next = said[i + 1];
      if (k > 0 && k < 1) K.morph(ctx, from, { P: K.dots(l.L), x: l.tx, y: l.ty }, k, { amp: 120, sweep: 0.5 });
      const crisp = E.smooth(pr(t, l.land - 0.1, 0.14)), gone = next ? pr(t, next.flow - 0.02, 0.1) : pr(t, l.leave, 0.45);
      if (crisp > 0 && gone < 1) K.drawText(ctx, l.L, l.tx, l.ty, { color: "#0A0A0A", alpha: crisp * (1 - gone) });
      if (t >= l.in) l.head(ctx, t, { alpha: 1 - pr(t, l.leave + 0.05, 0.3) });
    });
    done.draw(ctx, t, { alpha: 1 - E.smooth(pr(t, belt.end + 0.15, 0.6)) }); belt.draw(ctx, t, { alpha: 1 - pr(t, back.in - 0.1, 0.3) });
    // the answer, and what is left of it
    if (t >= back.in) {
      const s = pr(t, END.seam, 0.7); back.head(ctx, t, { alpha: 1 - E.smooth(pr(t, END.seam - 0.1, 0.35)) });
      if (s <= 0) back.words(ctx, t); else {
        K.drawText(ctx, sys, back.tx, back.ty, { n: too.i, color: "#0A0A0A" }); K.scatter(ctx, K.dots(sys, { i: too.i + 1, n: 4 }), back.tx, back.ty, s, { dir: [150, -330], sweep: 0.35 });
        // the caret comes back to "you" and types the full stop again
        const dot = t >= STOP ? 1 : 0; if (dot) K.drawText(ctx, post.L, back.tx, back.ty, { n: n0, color: "#0A0A0A", skip: { i: 0, n: n0 - 1 } }); K.caret(ctx, post.L, back.tx, back.ty, n0 - 1 + dot, { solid: true, color: post.actor.color, alpha: pr(t, END.seam + 0.16, 0.1) });
      }
    }
  }
  return {
    duration, loop: true, said: lines.map((l) => [l.bot, l.L.text]),
    frame(t, ctx) { for (const l of lines) if (t >= l.in) l.step(t); K.blurred(ctx, S, t, world, cam); },
    cues() {
      // F major, slowly: F A C | D ... | home
      const N = [440, 523.25, 698.46], out = [{ at: 0, kind: "bed", chord: [87.31, 130.81, 174.61, 261.63], dur: said[1].flow + 1.4, a: 0.8, r: 2 }, { at: said[1].flow - 0.6, kind: "bed", chord: [73.42, 146.83, 220, 261.63], dur: done.in - said[1].flow + 1.8, a: 1.4, r: 1.6 }, { at: done.in - 0.4, kind: "bed", chord: [58.27, 116.54, 174.61, 293.66], dur: back.in - done.in + 0.9, a: 1, r: 1 }, { at: back.in + 0.5, kind: "bed", chord: [87.31, 130.81, 174.61, 261.63], dur: duration - back.in - 0.5, a: 1, r: 0.6 }];
      out.push({ at: 0.02, kind: "note", f: 349.23, gain: 0.9 }, { at: T.back, kind: "air", dur: 0.9, up: false, gain: 0.5 }, { at: post.in, kind: "pop", f: 349.23, gain: 0.8 }, ...post.keys().slice(n0));
      said.forEach((l, i) => out.push({ at: l.flow, kind: "dust", dur: FLOW, gain: 0.9 }, { at: l.land - 0.06, kind: "note", f: N[i], gain: 1, pan: (i % 2 ? 0.25 : -0.25) }, { at: l.in, kind: "pop", f: N[i], gain: 0.5 }));
      out.push({ at: done.in, kind: "pop", f: 349.23, gain: 0.6 }, ...done.keys(), { at: belt.in, kind: "pop", f: 293.66, gain: 0.7 }, ...belt.keys(0.9), { at: belt.end + 0.12, kind: "note", f: 233.08, gain: 1.1, dur: 3 }, { at: back.in, kind: "pop", f: 349.23, gain: 0.7 }, ...back.keys(1.05), { at: back.end + 0.1, kind: "note", f: 349.23, gain: 1.1, dur: 3 }, { at: back.end + 0.1, kind: "note", f: 523.25, gain: 0.7, dur: 3 }, { at: back.end + 0.32, kind: "note", f: 698.46, gain: 0.55, dur: 2.6 }, { at: END.seam, kind: "dust", dur: 0.7, gain: 0.8 }, { at: STOP, kind: "key" });
      return out;
    },
  };
};
