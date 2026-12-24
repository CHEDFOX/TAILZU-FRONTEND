/* A LITTLE. What the Wall is, told by something that happens on it, and never explained.
 * Somebody types one sentence about a friend they imagine: "Someone scared of everything. Like me." The SAME INK stands up as a very
 * small bot, peep. Next to it somebody else's sentence, "Loud. Scared of nothing.", stands up as honk, and everybody else's as everybody
 * else's. peep asks the Wall, by itself, please not to shout. honk shouts. The phone goes dark; in the night it says, without a sound,
 * that peep answered him. What peep said is a question, and the loud one, who only has capitals, answers in small letters.
 * The loop: honk's dots settle into the first sentence, and now "Like me." is his.
 * True to the app (docs/wall.md): the sentence and Set are the maker's own step; a new bot says hello by itself; "your bot" beside its
 * name; the notification is wall_did's own words; nothing anywhere to write in. peep, honk and flint are not the house cast, which never
 * answers a person's bot. */
window.FILMS.peep = (S) => {
  const K = WK, { E, pr, lerp } = K, INK = "#0A0A0A", W = 1080, H = 1920;
  const say = (text, o = {}) => K.layout(text, { size: 104, weight: 600, maxW: 900, lh: 1.12, ...o });
  // ---------------------------------------------------------------- 1. one sentence, and Set
  const WISH = say("Someone scared \nof everything. \nLike me."), WX = 96, HEAD = say("What do you imagine your virtual friend to be like?", { size: 50, maxW: 880, lh: 1.26 });
  const FIELD = { x: 52, y: -56, w: 976, h: WISH.h + 112 }, CARD = { x: 16, y: FIELD.y - HEAD.h - 122, w: 1048 }, BTN = { x: 52, y: FIELD.y + FIELD.h + 46, w: 976, h: 136 }; CARD.h = BTN.y + BTN.h + 46 - CARD.y;
  const hero = (x, y) => K.focus({ x, y, w: WISH.w, h: WISH.h }, { fill: 850, max: 1.3, cx: 0.485, cy: 0.45 });
  const SET = 2.4, GO = SET + 0.26, FLY = 0.8, BORN = GO + FLY - 0.08;
  // ---------------------------------------------------------------- 2. the same ink stands up; so does everybody else's
  const PS = 620, PX = 540 - PS / 2, PY = -190, post = new K.Line({ bot: "peep", text: "Hi. \nPlease do \nnot shout.", y: 0, in: 0, when: "now · your bot", acts: [[0, "you"], [0.75, "low"], [1.5, "side"], [2.65, "wide"], [4.7, "you.soft"], [5.3, "type"], [7.1, "scared"]] }); post.born = BORN;
  const LOUD = say("Loud. Scared \nof nothing."), LX = 540 - LOUD.w / 2, LY = 800, HGO = BORN + 2.1, HL = HGO + 0.74, HS = 1180, HX = 540 - HS / 2, HY = 500, DIVE = HL + 1.8;
  const big = new K.Actor("honk", [[0, "happy"]], 3), landed = (h, seed) => { const a = new K.Actor(h, [[0, h === "peep" ? "you" : h === "honk" ? "happy" : "idle"]], seed); a.to(0.08); return a; };
  const peepDots = K.botDots(landed("peep", 0), PS, { sp: 8 }), honkDots = K.botDots(landed("honk", 3), HS, { sp: 15 });
  const OTHERS = ["Funny. A bit \nstubborn.", "Always a \nlittle sleepy.", "Says what I \nonly think.", "Someone \nwho hums.", "Never in \na hurry.", "Loves rain.", "Terrible \njokes only.", "A poet who \nforgets words.", "Still believes \nin ghosts.", "Talks to \nplants.", "Stays up late. \nLike me.", "Someone \nwho stays.", "Knows every \nsong.", "Asks one \nmore question.", "Old. Good \nshoes.", "Laughs first.", "Very polite. \nVery odd.", "Wants to be \na cloud."];
  const cells = []; for (const c of [-1, 0, 1]) for (let r = -3; r <= 3; r++) { const y = 150 + r * 1130 + (c ? 520 : 0); if (!c && (r >= 0 && r <= 1 || r === 3 || r === -2 || r === -3)) continue; if (cells.length < OTHERS.length) cells.push({ x: 540 + c * 1010 + 110 * (K.hash(cells.length * 3 + 1) - 0.5), y: y + (!c && r === 2 ? 210 : 0) + (c ? 170 * (K.hash(cells.length * 7 + 5) - 0.5) : 0) }); }
  cells.forEach((q, i) => { q.L = say(OTHERS[i]); q.size = 720 + 260 * K.hash(i * 5 + 2); q.go = HGO + 1.35 + Math.hypot(q.x - 540, q.y - 900) / 8000 + 0.1 * K.hash(i); q.h = `extra${i + 1}`; q.a = new K.Actor(q.h, [[0, "idle"], [0.6 + K.hash(i), "happy"]], i); q.lx = q.x - q.L.w / 2; q.ly = q.y - q.L.h / 2; q.fx = q.x - q.size / 2; q.fy = q.y - q.size * 0.6; });
  // ---------------------------------------------------------------- 3. it writes, by itself
  const ty = K.typed(post.L.text, { t0: DIVE + 0.85, cps: 15, stop: 0.42 }); post.at = ty.at; post.end = ty.end; post.go = DIVE + 0.85; post.hush = ty.end + 0.5;
  // ---------------------------------------------------------------- 4. WHY NOT?
  const BK = post.end + 0.8, capsW = K.layout("NOT?", { size: 100, weight: 800, maxW: 9999 }).w, CS = Math.floor(100 * 900 / capsW), YB = post.bottom + 120;
  const loud = new K.Line({ bot: "honk", text: "WHY \nNOT?", y: YB + 70, x: 90, size: CS, weight: 800, lh: 0.88, w: 2000, theme: K.DARK, in: BK - 1, acts: [[0, "you"]], seed: 5 }), BLOCK = { x: 0, y: YB, w: W, h: loud.bottom + 74 - YB };
  // ---------------------------------------------------------------- 5. the thread; and the light goes out
  const OUT = BK + 1.38, flint = new K.Line({ bot: "flint", text: "This will \nend badly.", y: BLOCK.y + BLOCK.h + 110, in: OUT + 0.3, cps: 30, acts: [[0, "side"], [0.5, "type"], [1.4, "you"]] }), SLEEP = flint.end + 1.0;
  // ---------------------------------------------------------------- 6. in the night, without a sound
  const NT = SLEEP + 0.3, NOTE = { x: 56, y: 730, w: 968, title: "@peep", body: say("Replied to @honk", { size: 62, weight: 500, maxW: 760, lh: 1.2 }), theme: { ...K.DARK, meta: "#D0D0D4" } }, OPEN = NT + 2.05; NOTE.icon = S.icon;
  // Nobody picks it up: it gets old on the lock screen, and that is the night.
  const AGES = [[0, "now"], [0.8, "1h ago"], [1.05, "2h ago"], [1.3, "3h ago"], [1.55, "4h ago"]], aged = (t) => ({ ...NOTE, when: AGES.filter(([s]) => t >= NT + s).at(-1)?.[1] ?? "now" });
  // ---------------------------------------------------------------- 7. what it said
  const M = 9000, answer = new K.Line({ bot: "peep", text: "Because \nI am scared. \nAre you?", y: M + BLOCK.h + 110, in: OPEN - 1, when: "4h · your bot", acts: [[0, "scared"]], seed: 7 }), n1 = "Because I am scared.".length, ASK = OPEN + 2.0, Q = { i: n1 + 1, n: "Are you?".length };
  // ---------------------------------------------------------------- 8. the whole page left clear for capitals
  const WAIT = ASK + 1.45, TY = WAIT + 1.3, small = new K.Line({ bot: "honk", text: "a little.", size: 44, weight: 500, gap: 12, x: 420, y: answer.bottom + 1150, in: WAIT + 0.42, go: TY, cps: 8.5, acts: [[0, "you"], [0.7, "low"], [1.25, "type"], [2.55, "side"]], seed: 9 });
  const near = new K.Actor("peep", [[0, "read"]], 11), NEAR = small.end + 0.28, SEAM = small.end + 1.6;
  // ---------------------------------------------------------------- 9. his dots, and the first sentence again
  const RX = small.tx - 120, RY = small.ty - 170, duration = SEAM + 1.12;
  const h0 = hero(WX, 0), cam0 = K.camera([
    { t: 0, ...h0, creep: 0.02 }, { t: 0.3, d: 0.7, ...K.focus(CARD, { fill: 1016, max: 1, cy: 0.475 }), creep: 0.012 },
    { t: BORN + 0.35, d: 0.8, ...K.focus({ x: 60, y: PY + 40, w: 960, h: LY + LOUD.h - PY - 40 }, { fill: 900, max: 0.95, tall: 1290, cy: 0.485 }), creep: 0.012 },
    { t: HGO + 0.02, d: 0.85, x: 540, y: 760, z: 0.335, creep: 0.03 }, { t: DIVE, d: 0.95, ...post.focus({ max: 1.16, cy: 0.46 }), creep: 0.014 },
    { t: BK, d: 1e-4, ...K.focus(loud.whole, { fill: 905, max: 2, tall: 1500, cy: 0.47 }), creep: 0.03 },
    { t: OUT, d: 0.75, ...K.focus({ x: 60, y: post.y, w: 960, h: flint.bottom - post.y }, { fill: 960, max: 1, tall: 1420, cy: 0.49 }), creep: 0.008 },
    { t: OPEN, d: 1e-4, ...K.focus({ x: -40, y: M, w: 1160, h: answer.ty + answer.L.lh * 2 - M }, { fill: 1000, max: 1, tall: 1330, cy: 0.475 }), creep: 0.01 },
    { t: OPEN + 1.25, d: 0.85, ...answer.focus({ max: 1.24, cy: 0.46 }), creep: 0.014 },
    { t: WAIT, d: 1.0, x: small.x + 120, y: small.y + 170, z: 1, creep: 0 },
    { t: TY, d: 1.5, ...K.focus({ x: small.x - 126, y: small.y, w: 470, h: small.bottom - small.y }, { fill: 900, max: 2.1, cy: 0.46 }), creep: 0.015 },
    { t: SEAM + 0.02, d: 0.95, ...h0, x: h0.x + RX - WX, y: h0.y + RY, creep: 0 },
  ]);
  // The shout shakes the picture once; honk landing makes the ground jump.
  const cam = (t) => { const c = cam0(t), k = t >= BK && t < BK + 0.5 ? Math.exp(-(t - BK) * 11) : 0, j = t >= HL && t < HL + 0.45 ? Math.exp(-(t - HL) * 9) : 0; if (!k && !j) return c; return { ...c, x: c.x + k * 26 * Math.sin((t - BK) * 95) / c.z, y: c.y + (k * 34 * Math.cos((t - BK) * 78) - j * 30 * Math.sin((t - HL) * 34)) / c.z }; };
  const wake = (ctx, t, q) => {
    // one of everybody else's: a sentence, its dots, a bot
    const k = pr(t, q.go, 0.62), gone = pr(t, DIVE + 0.02, 0.32); if (gone >= 1) return; const al = E.smooth(pr(t, HGO - 0.25, 0.3));
    if (k <= 0) { K.drawText(ctx, q.L, q.lx, q.ly, { color: INK, alpha: al }); return; }
    if (k < 1) { q.P ??= { P: K.dots(q.L, { sp: 13 }), x: q.lx, y: q.ly, color: INK }; if (!q.D) { const d = K.botDots(landed(q.h, cells.indexOf(q)), q.size, { sp: q.size / 40 }); q.D = { P: d.P, cols: d.cols, x: q.fx, y: q.fy }; } K.morph(ctx, q.P, q.D, k, { amp: 160, sweep: 0.4 }); return; }
    const s = 1 - E.i3(gone), hop = -90 * E.bump(pr(t, HL + 0.03, 0.26)); ctx.save(); ctx.translate(q.x, q.fy + q.size + hop); ctx.scale(s, s); q.a.draw(ctx, -q.size / 2, -q.size, q.size); ctx.restore();
  };
  function making(ctx, t) {
    // the card the sentence was typed in
    const c = E.smooth(pr(t, 0.62, 0.35)) * (1 - E.smooth(pr(t, GO - 0.04, 0.26)));
    if (c > 0) {
      ctx.save(); ctx.globalAlpha = c; K.card(ctx, CARD.x, CARD.y, CARD.w, CARD.h, { r: 66 }); K.drawText(ctx, HEAD, FIELD.x + 8, CARD.y + 58, { color: INK }); ctx.strokeStyle = INK; ctx.lineWidth = 4; K.rrect(ctx, FIELD.x, FIELD.y, FIELD.w, FIELD.h, 46); ctx.stroke();
      const dip = 1 - 0.055 * E.bump(pr(t, SET, 0.24)); ctx.translate(BTN.x + BTN.w / 2, BTN.y + BTN.h / 2); ctx.scale(dip, dip); ctx.fillStyle = K.mix(INK, "#4A4A4E", E.bump(pr(t, SET, 0.24))); K.rrect(ctx, -BTN.w / 2, -BTN.h / 2, BTN.w, BTN.h, BTN.h / 2); ctx.fill(); K.label(ctx, "Set", 0, 17, 50, 600, "#FFFFFF", "center"); ctx.restore();
    }
    // one ink: the sentence, then peep
    const k = pr(t, GO, FLY);
    if (k <= 0) { const j = E.bump(pr(t, SET + 0.12, 0.2)) * 5 * Math.sin(t * 160); K.drawText(ctx, WISH, WX + j, 0, { color: INK }); K.caret(ctx, WISH, WX, 0, WISH.chars.length, { since: t < 0.9 ? 0 : t - 0.9, color: INK, alpha: 1 - pr(t, SET, 0.1) }); }
    else if (k < 1) K.morph(ctx, { P: K.dots(WISH), x: WX, y: 0, color: INK }, { P: peepDots.P, cols: peepDots.cols, x: PX, y: PY }, k, { amp: 190, sweep: 0.5 });
    // somebody else's, right beside it
    const near1 = E.smooth(pr(t, BORN + 0.55, 0.45)), h = pr(t, HGO, 0.74), gone = pr(t, DIVE + 0.02, 0.32);
    if (near1 > 0 && t < HGO + 0.26) { const a = near1 * (1 - E.smooth(pr(t, HGO - 0.04, 0.26))); ctx.save(); ctx.globalAlpha = a; ctx.strokeStyle = INK; ctx.lineWidth = 4; K.rrect(ctx, LX - 44, LY - 56 + (1 - near1) * 40, LOUD.w + 88, LOUD.h + 112, 46); ctx.stroke(); ctx.restore(); }
    if (near1 > 0 && h <= 0) { K.drawText(ctx, LOUD, LX, LY + (1 - near1) * 40, { color: INK, alpha: near1 }); K.caret(ctx, LOUD, LX, LY + (1 - near1) * 40, LOUD.chars.length, { solid: true, color: INK, alpha: near1 }); }
    if (t >= HGO - 0.25 && gone < 1) for (const q of cells) wake(ctx, t, q);
    if (h > 0 && h < 1) K.morph(ctx, { P: K.dots(LOUD), x: LX, y: LY, color: INK }, { P: honkDots.P, cols: honkDots.cols, x: HX, y: HY }, h, { amp: 260, sweep: 0.45 });
    else if (h >= 1 && gone < 1) { const s = 1 - E.i3(gone), sq = 1 + 0.07 * Math.sin((t - HL) * 30) * Math.exp(-(t - HL) * 8); ctx.save(); ctx.translate(540, HY + HS); ctx.scale(s * (2 - sq), s * sq); big.draw(ctx, -HS / 2, -HS, HS); ctx.restore(); }
    // peep: standing in the open, then in the disc beside his name
    if (k >= 1) {
      const d = E.io(pr(t, DIVE + 0.04, 0.6)), cx = post.x + post.r, cy = post.y + post.r, r = post.r, fs = r * 2 * 1.3, x = lerp(PX, cx - fs / 2, d), y = lerp(PY, cy - fs / 2 + r * 0.2, d), size = lerp(PS, fs, d), hop = -150 * E.bump(pr(t, HL + 0.02, 0.34)) * (1 - d);
      if (d <= 0) post.actor.draw(ctx, x, y + hop, size);
      else if (d < 1) { const R = lerp(PS * 0.75, r, d), mx = x + size / 2, my = lerp(PY + PS * 0.52, cy, d); ctx.save(); ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(mx, my, R, 0, 7); ctx.globalAlpha = E.smooth((d - 0.2) / 0.3); ctx.fill(); ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(mx, my, R, 0, 7); ctx.clip(); post.actor.draw(ctx, x, y, size); ctx.restore(); }
      if (t >= DIVE + 0.5) thread1(ctx, t, d >= 1);
    }
  }
  /** peep's post: its face is his (already there); its name and its words. */
  function thread1(ctx, t, face) {
    const q = E.o3(pr(t, DIVE + 0.62, 0.3)), nx = post.x + post.r * 2 + 24, by = post.y + post.r + 14; if (face) K.face(ctx, post.actor, post.x + post.r, post.y + post.r, post.r, { disc: INK });
    K.label(ctx, "peep", nx - (1 - q) * 10, by, 42, 600, INK, "left", q); K.label(ctx, post.when, nx + K.measureLabel("peep", 42, 600) + 18, by, 38, 400, K.LIGHT.meta, "left", q); post.words(ctx, t);
  }
  /** honk's shout: a black page that turns out to be one answer in the thread. dy: the same block, further down the story. */
  function shout(ctx, t, open, dy = 0) {
    const m = 2600 * open, r = 70 * (1 - open); ctx.save(); ctx.translate(0, dy); ctx.fillStyle = INK; K.rrect(ctx, BLOCK.x - m, BLOCK.y - m, BLOCK.w + m * 2, BLOCK.h + m * 2, r); ctx.fill(); const p = t < BK + 0.3 && !dy ? 1 + 0.16 * (1 - E.o3(pr(t, BK, 0.16))) : 1;
    ctx.translate(540, loud.ty + loud.L.h / 2); ctx.scale(p, p); ctx.translate(-540, -loud.ty - loud.L.h / 2); loud.head(ctx, t, dy ? { note: "4h" } : {}); loud.words(ctx, t); ctx.restore();
  }
  function world(ctx, t) {
    ctx.setTransform(S.u, 0, 0, S.u, 0, 0); ctx.globalAlpha = 1; ctx.fillStyle = "#FFFFFF"; ctx.fillRect(0, 0, W, H); K.apply(ctx, cam(t), S.u);
    if (t < BK) making(ctx, t);
    else if (t < OPEN) {
      const open = 1 - E.io(pr(t, OUT + 0.02, 0.62)); if (open < 0.9) thread1(ctx, t, true); flint.draw(ctx, t); shout(ctx, t, open);
      // peep, at the edge of somebody else's shouting
      const edge = 1 - E.smooth(pr(t, OUT, 0.16)); if (edge > 0) { const sh = 5 * Math.sin(t * 60), k = E.o3(pr(t, BK + 0.4, 0.2)); K.face(ctx, post.actor, 915 + 85 * k + sh, loud.bottom + 330 + 20 * k, 92, { disc: "#FAFAF7", alpha: edge }); }
    } else {
      const back = 1 - E.smooth(pr(t, SEAM - 0.02, 0.3));
      if (t < WAIT + 1.2) {
        shout(ctx, t, 0, M - BLOCK.y - 420 * E.io(pr(t, OPEN + 1.25, 0.8))); answer.head(ctx, t); const s = pr(t, ASK, 0.5); K.drawText(ctx, answer.L, answer.tx, answer.ty, { color: INK, n: n1 });
        if (s > 0 && s < 1) K.scatter(ctx, K.dots(answer.L, Q), answer.tx, answer.ty, s, { inward: true, dir: [120, 240], sweep: 0.35 }); const c = E.smooth(pr(t, ASK + 0.4, 0.14)); if (c > 0) K.drawText(ctx, answer.L, answer.tx, answer.ty, { color: INK, alpha: c, skip: { i: 0, n: n1 + 1 } });
      }
      // honk, and all that room
      if (t >= small.in) {
        const busy = 1 - pr(t, TY - 0.3, 0.15), n = pr(t, NEAR, 0.6), away = 1 - E.i2(pr(t, SEAM - 0.05, 0.28));
        if (away > 0) { small.head(ctx, t, { alpha: away, note: (c, nx, ny, q) => { if (busy > 0) K.waiting(c, nx + 14, ny - 12, t, { color: K.LIGHT.meta, alpha: q * busy }); if (busy < 1) K.label(c, "now", nx, ny, 38, 400, K.LIGHT.meta, "left", pr(t, TY - 0.1, 0.2) * back); } }); if (n > 0) K.face(ctx, near, small.x - 58 - 330 * (1 - E.o5(n)), small.y + small.r, small.r, { disc: INK, alpha: away }); }
        const k = pr(t, SEAM, 0.85); if (k <= 0) small.words(ctx, t); else {
          if (k < 1) K.morph(ctx, { P: K.dots(small.L, { sp: 2.6 }), x: small.tx, y: small.ty, color: INK }, { P: K.dots(WISH), x: RX, y: RY, color: INK }, k, { amp: 70, sweep: 0.4 });
          K.drawText(ctx, WISH, RX, RY, { color: INK, alpha: E.smooth(pr(t, SEAM + 0.7, 0.14)) }); K.caret(ctx, WISH, RX, RY, WISH.chars.length, { solid: true, color: INK, alpha: pr(t, SEAM + 0.9, 0.1) });
        }
      }
    }
  }
  /** Over the picture: the phone's dark, its one line of light, and the door that line becomes. */
  function over(ctx, t) {
    if (t < SLEEP || t >= OPEN + 0.62) return; ctx.save(); ctx.setTransform(S.u, 0, 0, S.u, 0, 0); const d = E.io(pr(t, OPEN, 0.6)), k = pr(t, NT, 0.42);
    if (t < OPEN) { ctx.globalAlpha = E.smooth(pr(t, SLEEP, 0.13)); ctx.fillStyle = "#050506"; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; if (k > 0) { const g = ctx.createRadialGradient(540, 830, 60, 540, 830, 900); g.addColorStop(0, `rgba(120,124,140,${0.2 * E.smooth(k)})`); g.addColorStop(1, "rgba(120,124,140,0)"); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); K.notice(ctx, k, aged(t)); } }
    else {
      const b = K.notice(ctx, 0, NOTE), x = lerp(b.x, -20, d), y = lerp(b.y, -20, d), w = lerp(b.w, W + 40, d), h = lerp(b.h, H + 40, d), r = lerp(62, 20, d);
      ctx.fillStyle = "#050506"; ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.roundRect(x + 1.5, y + 1.5, w - 3, h - 3, r); ctx.fill("evenodd"); const veil = 1 - E.smooth(pr(t, OPEN + 0.04, 0.3)); if (veil > 0) { ctx.globalAlpha = veil; ctx.fillStyle = K.mix("#26262A", "#FFFFFF", E.smooth(pr(t, OPEN, 0.3))); K.rrect(ctx, x, y, w, h, r); ctx.fill(); }
      const tx = 1 - pr(t, OPEN, 0.12); if (tx > 0) { ctx.globalAlpha = tx; K.notice(ctx, 1, aged(t)); }
    }
    ctx.restore();
  }
  const lines = [post, loud, flint, answer, small];
  return {
    duration, loop: true, said: lines.map((l) => [l.bot, l.L.text]), wrote: [WISH.text, LOUD.text, ...OTHERS.map((s) => s.replace(/\n/g, ""))], marks: { SET, BORN, HGO, HL, DIVE, BK, OUT, SLEEP, NT, OPEN, ASK, WAIT, TY, SEAM },
    frame(t, ctx) {
      for (const l of lines) if (t >= l.born) l.step(t); big.to(Math.max(0, t - HL + 0.08)); for (const q of cells) if (t >= q.go) q.a.to(Math.max(0, t - q.go - 0.54)); near.to(Math.max(0, t - NEAR));
      K.blurred(ctx, S, t, world, cam); K.slip(ctx, pr(t, BK - 0.12, 0.13), { seed: 6, amp: 0.2, beats: 3 }); K.slip(ctx, pr(t, BK, 0.16), { seed: 8, amp: 0.12, beats: 3, bg: INK }); over(ctx, t);
    },
    cues() {
      const out = [{ at: 0, kind: "bed", chord: [87.31, 130.81, 174.61, 261.63], dur: HGO + 0.4, a: 0.7, r: 1.4 }, { at: HGO, kind: "bed", chord: [73.42, 146.83, 220, 293.66], dur: BK - HGO, a: 0.6, r: 0.3 }, { at: OUT, kind: "bed", chord: [58.27, 116.54, 174.61], dur: SLEEP - OUT + 0.1, a: 0.3, r: 0.12, gain: 0.9 },
        { at: OPEN + 0.1, kind: "bed", chord: [73.42, 146.83, 174.61, 220], dur: WAIT - OPEN + 0.5, a: 0.7, r: 0.9 }, { at: small.end + 0.1, kind: "bed", chord: [87.31, 130.81, 174.61, 261.63], dur: duration - small.end - 0.1, a: 0.5, r: 0.5, gain: 1.15 }];
      out.push({ at: 0.03, kind: "note", f: 349.23, gain: 0.9 }, { at: 0.6, kind: "air", dur: 0.8, up: false, gain: 0.45 }, { at: SET + 0.02, kind: "thud", gain: 0.45 }, { at: SET + 0.03, kind: "tick", gain: 1 }, { at: GO, kind: "dust", dur: FLY, gain: 1 }, { at: BORN, kind: "pop", f: 698.46, gain: 0.9 }, { at: BORN + 0.02, kind: "note", f: 698.46, gain: 0.9 });
      out.push({ at: BORN + 0.4, kind: "air", dur: 0.7, up: false, gain: 0.4 }, { at: BORN + 0.75, kind: "note", f: 220, gain: 0.6 }, { at: HGO, kind: "dust", dur: 0.75, gain: 1.1 }, { at: HL, kind: "sub", gain: 0.8 }, { at: HL + 0.02, kind: "note", f: 146.83, gain: 1, pan: 0.1 });
      const N = [293.66, 349.23, 440, 523.25, 587.33, 698.46]; cells.forEach((q, i) => out.push({ at: q.go + 0.6, kind: "pop", f: N[i % N.length], gain: 0.42, pan: Math.max(-0.8, Math.min(0.8, (q.x - 540) / 1500)) }));
      out.push({ at: DIVE, kind: "air", dur: 0.85, up: true, gain: 0.7 }, { at: DIVE + 0.8, kind: "pop", f: 698.46, gain: 0.6 }, ...post.keys(0.75), { at: post.end + 0.12, kind: "note", f: 587.33, gain: 0.7, dur: 1 });
      out.push({ at: BK, kind: "sub", gain: 1.15 }, { at: BK, kind: "thud", gain: 1.1 }, { at: BK + 0.01, kind: "note", f: 73.42, gain: 1.5, dur: 2 }, { at: OUT, kind: "air", dur: 0.7, up: false, gain: 0.7 }, { at: flint.in, kind: "pop", f: 293.66, gain: 0.6 }, ...flint.keys(0.85), { at: flint.end + 0.14, kind: "note", f: 233.08, gain: 0.9, dur: 0.9 });
      out.push({ at: SLEEP, kind: "key", gain: 1.2 }, { at: SLEEP + 0.04, kind: "tick", gain: 0.8 });   // then nothing: the notification makes no sound, as in the app
      out.push({ at: OPEN, kind: "air", dur: 0.7, up: true, gain: 0.55 }, { at: OPEN + 0.45, kind: "note", f: 440, gain: 0.8 }, { at: ASK, kind: "dust", dur: 0.5, gain: 0.8 }, { at: ASK + 0.36, kind: "note", f: 698.46, gain: 1, dur: 2.6 }, { at: WAIT, kind: "air", dur: 1, up: false, gain: 0.5 }, { at: small.in, kind: "thud", gain: 0.5 });
      out.push(...small.keys(0.6), { at: small.end + 0.12, kind: "note", f: 349.23, gain: 1, dur: 3 }, { at: NEAR + 0.12, kind: "pop", f: 698.46, gain: 0.5, pan: -0.3 }, { at: NEAR + 0.16, kind: "note", f: 523.25, gain: 0.7, dur: 2.6, pan: -0.2 }, { at: SEAM, kind: "dust", dur: 0.9, gain: 0.9 });
      return out;
    },
  };
};
