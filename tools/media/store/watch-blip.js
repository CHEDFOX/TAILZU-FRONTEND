// BLIP FOR THE WATCH SHOTS (watch.mjs): TAILZU-DESKTOP src/shared/blip.js walkerFigure and walkerDots as they are there, and the
// moves the watch app plays (TAILZU-I-WATCH watch/BlipView.swift BlipMoves: blip.json v4's numbers). Keep them in step with those.
var TAU = Math.PI * 2;
var BAYER = [0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22, 3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21];
function clamp(v, a, b) { a = a === undefined ? 0 : a; b = b === undefined ? 1 : b; return Math.max(a, Math.min(b, v)); }
function lerp(a, b, k) { return a + (b - a) * k; }
function grey(l) { var v = Math.round(clamp(l) * 255); return 'rgb(' + v + ',' + v + ',' + v + ')'; }
function scratch(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function rr(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

/** One noodle arm: shoulder, elbow, hand. Returns where the hand ended. */
function arm(g, H, sx, sy, s, a1, a2) {
  const L1 = .2 * H, L2 = .18 * H;
  const ex = sx + s * Math.sin(a1) * L1, ey = sy + Math.cos(a1) * L1;
  const a = a1 + a2, hx = ex + s * Math.sin(a) * L2, hy = ey + Math.cos(a) * L2;
  g.lineCap = "round"; g.lineJoin = "round";
  g.strokeStyle = grey(.5); g.lineWidth = .085 * H;
  g.beginPath(); g.moveTo(sx, sy); g.lineTo(ex, ey); g.lineTo(hx, hy); g.stroke();
  g.strokeStyle = grey(.68); g.lineWidth = .028 * H;
  g.beginPath(); g.moveTo(sx - s * .012 * H, sy - .02 * H); g.lineTo(ex - s * .012 * H, ey - .02 * H); g.stroke();
  const px = hx + s * Math.sin(a) * .035 * H, py = hy + Math.cos(a) * .035 * H;
  g.fillStyle = grey(.84); g.beginPath(); g.arc(px, py, .052 * H, 0, TAU); g.fill();
  return [px, py];
}

/**
 * The figure, in greys, in a box W wide and H tall with his feet on the
 * bottom edge. `st` is the pose he is in this frame (arms, brows, head tilt,
 * legs mid-step, how far he has dropped); `t` is seconds, for the blink and
 * the antenna. Returns where his hand and the antenna's ball ended up.
 */
function walkerFigure(g, W, H, st, t) {
  // SITTING (sit 0..1): down on his crossed legs, like a monk: the body lowered by a leg's length and the legs folded,
  // each thigh out to the side and its shin back across in front, the shoes flat under the other knee.
  const sit = clamp(st.sit || 0);
  const cx = W / 2, bob = st.bob, sway = Math.sin(t * TAU * .45) * .025 * st.swayK, drop = st.drop + sit * .19 * H;
  // THE BODY'S OWN TRICKS (the gestures, BLIP_GESTURES): squashed or stretched from the feet (sqx, sqy), turned
  // about his middle (spin: a flip), the head lifted on a neck that stretches (headLift, of H) or turned right
  // round (headSpin), the curled antenna spun (antSpin) or stretched (antLen), the heavy lid down (lid 0..1),
  // the eye wide, tiny, shut or spiralled (eye), the mouth an "o" or flat, the hands over the head (handsOver).
  // None of them set: the figure as it always was.
  const sqx = st.sqx == null ? 1 : st.sqx, sqy = st.sqy == null ? 1 : st.sqy, spin = st.spin || 0;
  const base = (sqx !== 1 || sqy !== 1 || spin) && typeof g.getTransform === "function" ? g.getTransform() : null;
  g.save();
  if (sqx !== 1 || sqy !== 1) { g.translate(cx, H); g.scale(sqx, sqy); g.translate(-cx, -H); }
  if (spin) { g.translate(cx, .5 * H); g.rotate(spin); g.translate(-cx, -.5 * H); }
  const placed = (p) => {
    if (!base) return p;
    const m = base.inverse().multiply(g.getTransform());
    return [m.a * p[0] + m.c * p[1] + m.e, m.b * p[0] + m.d * p[1] + m.f];
  };
  const headLift = (st.headLift || 0) * H;
  [-1, 1].forEach((s, i) => {
    const L = st.legs[i], hx = cx + s * .06 * H, hy = .72 * H + drop, len = .21 * H;
    if (sit > .02) {
      // Folded: the thigh out and a little down to the knee, the shin back across the middle to the shoe.
      const sx2 = hx + Math.sin(L.th) * len * (1 - sit), sy2 = hy + Math.cos(L.th) * len * (1 - sit);
      const kx = lerp(sx2, hx + s * .21 * H, sit), ky = lerp(sy2, hy + .06 * H, sit);
      const fx = lerp(hx + Math.sin(L.th) * len, cx - s * .05 * H, sit), fy = lerp(hy + Math.cos(L.th) * len - L.lift, hy + .07 * H, sit);
      g.strokeStyle = grey(.34); g.lineWidth = .038 * H; g.lineCap = "round"; g.lineJoin = "round";
      g.beginPath(); g.moveTo(hx, hy); g.lineTo(kx, ky); g.lineTo(fx, fy); g.stroke();
      g.lineCap = "butt"; g.lineWidth = .04 * H;
      for (let k = 0; k < 4; k++) {
        g.strokeStyle = grey(k % 2 ? .88 : .16);
        const f0 = .3 + k * .15, f1 = f0 + .15;
        g.beginPath(); g.moveTo(lerp(kx, fx, f0), lerp(ky, fy, f0)); g.lineTo(lerp(kx, fx, f1), lerp(ky, fy, f1)); g.stroke();
      }
      g.save(); g.translate(fx - s * .03 * H, fy + .012 * H); g.rotate(s * .25);
      g.fillStyle = grey(.14); g.beginPath(); g.ellipse(0, 0, .08 * H, .032 * H, 0, 0, TAU); g.fill();
      g.restore();
      return;
    }
    const ax = hx + Math.sin(L.th) * len + s * .012 * H, ay = hy + Math.cos(L.th) * len - L.lift;
    g.strokeStyle = grey(.34); g.lineWidth = .034 * H; g.lineCap = "round";
    g.beginPath(); g.moveTo(hx, hy); g.lineTo(ax, ay); g.stroke();
    // Striped stockings: four bands, dark and light.
    g.lineCap = "butt"; g.lineWidth = .038 * H;
    for (let k = 0; k < 4; k++) {
      const f0 = .5 + k * .105, f1 = f0 + .105;
      g.strokeStyle = grey(k % 2 ? .88 : .16);
      g.beginPath(); g.moveTo(lerp(hx, ax, f0), lerp(hy, ay, f0)); g.lineTo(lerp(hx, ax, f1), lerp(hy, ay, f1)); g.stroke();
    }
    const dir = lerp(s, 1, st.walkK);
    g.save(); g.translate(ax + dir * .038 * H, ay + .026 * H); g.rotate(-L.lift / H * 2.2 * Math.sign(dir || 1));
    g.fillStyle = grey(.14); g.beginPath(); g.ellipse(0, 0, .105 * H, .04 * H, 0, 0, TAU); g.fill();
    g.fillStyle = grey(.42); g.beginPath(); g.ellipse(dir * .005 * H, -.016 * H, .065 * H, .013 * H, 0, 0, TAU); g.fill();
    g.restore();
  });
  const top = .52 * H + bob + drop, bot = .75 * H + drop;
  g.save(); g.beginPath(); g.moveTo(cx - .085 * H, top); g.quadraticCurveTo(cx - .2 * H, bot, cx - .17 * H, bot);
  g.lineTo(cx + .17 * H, bot); g.quadraticCurveTo(cx + .2 * H, bot, cx + .085 * H, top); g.closePath(); g.clip();
  for (let i = 0; i < 7; i++) { g.fillStyle = grey(i % 2 ? .66 : .38); g.fillRect(cx - .22 * H, top + i * .035 * H, .44 * H, .035 * H); }
  g.restore();
  const hand = arm(g, H, cx + .1 * H, top + .035 * H, 1, st.ra[0], st.ra[1]);
  if (st.point > .02 || st.thumb > .02) {
    const a = st.ra[0] + st.ra[1];
    g.strokeStyle = grey(.84); g.lineCap = "round";
    if (st.point > .02) {
      g.lineWidth = .026 * H; g.beginPath(); g.moveTo(hand[0], hand[1]);
      g.lineTo(hand[0] + Math.sin(a) * .075 * H * st.point, hand[1] + Math.cos(a) * .075 * H * st.point); g.stroke();
    }
    if (st.thumb > .02) {
      g.lineWidth = .032 * H; g.beginPath(); g.moveTo(hand[0], hand[1] - .02 * H);
      g.lineTo(hand[0] - .006 * H, hand[1] - .02 * H - .055 * H * st.thumb); g.stroke();
    }
  }
  arm(g, H, cx - .1 * H, top + .035 * H, -1, st.la[0], st.la[1]);
  // The neck.
  g.strokeStyle = grey(.72); g.lineWidth = .028 * H; g.lineCap = "round";
  g.beginPath(); g.moveTo(cx, top + .01 * H); g.quadraticCurveTo(cx + .035 * H + headLift * .25, .49 * H + bob + drop - headLift * .5, cx, .44 * H + bob + drop - headLift); g.stroke();
  const hx = cx, hy = .3 * H + bob + drop - headLift, R = .16 * H, rot = st.tilt + sway + (st.headSpin || 0);
  g.save(); g.translate(hx, hy + R); g.rotate(rot); g.translate(-hx, -(hy + R));
  // The two antennae: one curled with a ball, one bent at a knee.
  const wob = Math.sin(t * TAU * 1.6) * .025 * H + st.antWob;
  g.strokeStyle = grey(.55); g.lineWidth = .012 * H;
  const aL = st.antLen == null ? 1 : st.antLen, aS = st.antSpin || 0, ac = Math.cos(aS), as = Math.sin(aS);
  const aT = (dx, dy) => [hx - .05 * H + (dx * ac - dy * as) * aL, hy - R * .9 + (dx * as + dy * ac) * aL];
  const [acx, acy] = aT(-.06 * H, -R * .45), [abx, aby] = aT(-.015 * H + wob, -R * .65);
  g.beginPath(); g.moveTo(hx - .05 * H, hy - R * .9); g.quadraticCurveTo(acx, acy, abx, aby); g.stroke();
  g.fillStyle = grey(.96); g.beginPath(); g.arc(abx, aby, .024 * H, 0, TAU); g.fill();
  g.beginPath(); g.moveTo(hx + .055 * H, hy - R * .88); g.lineTo(hx + .09 * H, hy - R * 1.22); g.lineTo(hx + .135 * H, hy - R * 1.16); g.stroke();
  const sg = g.createRadialGradient(hx - .06 * H, hy - .06 * H, 0, hx, hy, R * 1.3);
  sg.addColorStop(0, grey(.93)); sg.addColorStop(.6, grey(.75)); sg.addColorStop(1, grey(.46));
  g.fillStyle = sg; g.beginPath(); g.ellipse(hx, hy, R * 1.1, R * .94, 0, 0, TAU); g.fill();
  g.fillStyle = grey(.5);
  [-1, 1].forEach((s) => { rr(g, hx + s * R * 1.1 - .012 * H, hy - .015 * H, .024 * H, .03 * H, .006 * H); g.fill(); });
  // The one great eye, and its blink every 3.1 s.
  const shut = st.eye === "shut" || (st.lid != null && st.lid > .94);
  const blink = shut || (!st.noBlink && ((t * 1000 + 300) % 3100) < 130), ex = hx - .005 * H, ey = hy - .012 * H, er = .082 * H;
  g.fillStyle = grey(.1); g.beginPath(); g.arc(ex, ey, er + .011 * H, 0, TAU); g.fill();
  if (!blink) {
    g.fillStyle = grey(.99); g.beginPath(); g.arc(ex, ey, er, 0, TAU); g.fill();
    const lx = st.look[0] * .034 * H, ly = .004 * H + st.look[1] * .026 * H;
    if (st.eye === "spiral") {
      g.strokeStyle = grey(.05); g.lineWidth = .011 * H; g.beginPath();
      for (let a = 0; a < 15; a += .25) { const r = .0042 * H * a, q = a - t * 7; g.lineTo(ex + Math.cos(q) * r, ey + Math.sin(q) * r); }
      g.stroke();
    } else {
      const pr = st.eye === "wide" ? .05 * H : st.eye === "tiny" ? .02 * H : .036 * H;
      g.fillStyle = grey(.05); g.beginPath(); g.arc(ex + lx, ey + ly, pr, 0, TAU); g.fill();
      g.fillStyle = grey(.99); g.beginPath(); g.arc(ex + lx - .011 * H, ey + ly - .012 * H, .009 * H, 0, TAU); g.fill();
    }
    if (st.lid != null) {
      // The heavy lid, as far down as it is: 0 open (no lid at all), .18 its resting droop, 1 shut.
      if (st.lid > .01) { g.save(); g.beginPath(); g.arc(ex, ey, er + .002 * H, 0, TAU); g.clip(); g.fillStyle = grey(.62); g.fillRect(ex - er - 1, ey - er - 1, er * 2 + 2, er * 2 * st.lid + 1); g.restore(); }
    } else { g.fillStyle = grey(.62); g.beginPath(); g.arc(ex, ey, er + .002 * H, Math.PI * 1.1, Math.PI * 1.9); g.closePath(); g.fill(); }
  } else {
    g.fillStyle = grey(.62); g.beginPath(); g.arc(ex, ey, er, 0, TAU); g.fill();
    g.strokeStyle = grey(.1); g.lineWidth = .013 * H; g.beginPath(); g.moveTo(ex - er * .8, ey + .01 * H); g.lineTo(ex + er * .8, ey + .01 * H); g.stroke();
  }
  g.strokeStyle = grey(.1); g.lineWidth = .017 * H; g.lineCap = "round";
  g.beginPath(); g.arc(ex, ey - .016 * H - st.brows * .018 * H, er * 1.2, Math.PI * 1.22, Math.PI * 1.78); g.stroke();
  g.fillStyle = grey(.3);
  [[.075, .055], [.095, .07], [.07, .08]].forEach(([dx, dy]) => { g.beginPath(); g.arc(hx + dx * H, hy + dy * H, .006 * H, 0, TAU); g.fill(); });
  const mx = hx + .035 * H, my = hy + .105 * H;
  if (st.mouth === "o") {
    const k = st.mouthOpen == null ? 1 : st.mouthOpen;
    g.fillStyle = grey(.08); g.beginPath(); g.ellipse(mx - .005 * H, my - .004 * H, .022 * H + .008 * H * k, .012 * H + .03 * H * k, 0, 0, TAU); g.fill();
  } else if (st.mouth === "flat") {
    g.strokeStyle = grey(.1); g.lineWidth = .014 * H; g.beginPath(); g.moveTo(mx - .035 * H, my - .004 * H); g.lineTo(mx + .03 * H, my - .01 * H); g.stroke();
  } else if (st.mouth === "grin") {
    g.fillStyle = grey(.08); g.beginPath(); g.ellipse(mx, my, .05 * H, .03 * H, -.15, 0, Math.PI); g.fill();
    g.fillStyle = grey(.97); g.fillRect(mx - .012 * H, my - .002 * H, .02 * H, .014 * H);
  } else {
    g.strokeStyle = grey(.1); g.lineWidth = .014 * H; g.beginPath(); g.arc(mx, my - .022 * H, .04 * H, Math.PI * .2, Math.PI * .75); g.stroke();
    g.fillStyle = grey(.97); g.fillRect(mx - .004 * H, my + .012 * H, .014 * H, .012 * H);
  }
  g.restore();
  // Hands over his head (his eye covered): the arms again, in front of it.
  if (st.handsOver) {
    arm(g, H, cx + .1 * H, top + .035 * H, 1, st.ra[0], st.ra[1]);
    arm(g, H, cx - .1 * H, top + .035 * H, -1, st.la[0], st.la[1]);
  }
  // Where the antenna's ball is on the page, once the head's tilt has moved it.
  const bx = abx - hx, by = aby - (hy + R), c = Math.cos(rot), sn = Math.sin(rot);
  const ball = placed([hx + bx * c - by * sn, hy + R + bx * sn + by * c]), handAt = placed(hand);
  g.restore();
  return { hand: handAt, ball };
}

function walkerDots(look) {
  let buf = null, on = null;
  const [gr, gg, gb] = look.glowRgb;
  // The glow's heart is the colour lightened a third of the way to white.
  const heart = [gr, gg, gb].map((v) => Math.round(v + (255 - v) * .31));
  return function (g, o) {
    const H = o.H, W = H * .84, cell = o.cell, PX = o.padX || 0, PY = o.padY || 0, st = o.st, TOP = .14 * H + PY;
    const bw = Math.ceil((W + PX * 2) / cell), bh = Math.ceil((H + TOP + PY) / cell) + 1, lift = o.lift || 0;
    if (!buf || buf.width !== bw || buf.height !== bh) { buf = scratch(bw, bh); on = new Uint8Array(bw * bh); }
    const fg = buf.getContext("2d", { willReadFrequently: true });
    fg.setTransform(1, 0, 0, 1, 0, 0); fg.clearRect(0, 0, bw, bh);
    fg.setTransform(1 / cell, 0, 0, 1 / cell, 0, 0); fg.translate(PX, TOP);
    // Facing: 1 right, -1 left, and a squeeze through zero when he turns.
    const sx0 = o.sx === undefined ? 1 : o.sx, sx = Math.abs(sx0) < .06 ? (sx0 < 0 ? -.06 : .06) : sx0;
    if (sx !== 1) { fg.translate(W / 2, 0); fg.scale(sx, 1); fg.translate(-W / 2, 0); }
    const f = walkerFigure(fg, W, H, st, o.t), map = (fx, fy) => [o.x + (fx - W / 2) * sx, o.y - lift - H + fy];
    const src = fg.getImageData(0, 0, bw, bh).data, ox = o.x - W / 2 - PX, oy = o.y - lift - H - TOP, sk = 1 - clamp(lift / (H * .3)) * .5;
    // His shadow, smaller the higher he hops.
    g.fillStyle = "rgba(28,24,18," + (.1 * sk) + ")"; g.beginPath(); g.ellipse(o.x, o.y - .004 * H, H * .2 * sk, H * .022 * sk, 0, 0, TAU); g.fill();
    for (let i = 0; i < bw * bh; i++) on[i] = src[i * 4 + 3] > 60 ? 1 : 0;
    g.fillStyle = look.sticker; g.beginPath();
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
      let hit = on[y * bw + x];
      if (!hit) {
        for (let j = -1; j <= 1 && !hit; j++) for (let i = -1; i <= 1 && !hit; i++) {
          const xx = x + i, yy = y + j;
          if (xx >= 0 && yy >= 0 && xx < bw && yy < bh && on[yy * bw + xx]) hit = 1;
        }
      }
      if (hit) { const px = ox + x * cell + cell / 2, py = oy + y * cell + cell / 2; g.moveTo(px + cell * .64, py); g.arc(px, py, cell * .64, 0, TAU); }
    }
    g.fill();
    g.fillStyle = look.dot; g.beginPath();
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
      const i = (y * bw + x) * 4, a = src[i + 3];
      if (a < 90) continue;
      const lum = (src[i] * .3 + src[i + 1] * .59 + src[i + 2] * .11) / 255 * (a / 255);
      if (lum > (BAYER[(y & 7) * 8 + (x & 7)] + .5) / 64) {
        const px = ox + x * cell + cell / 2, py = oy + y * cell + cell / 2;
        g.moveTo(px + cell * .46, py); g.arc(px, py, cell * .46, 0, TAU);
      }
    }
    g.fill();
    const hand = map(f.hand[0], f.hand[1]), ball = map(f.ball[0], f.ball[1]);
    if (o.glow > .02) {
      const [x, y] = ball, r = H * .05, gd = g.createRadialGradient(x, y, 0, x, y, r * 2.4);
      gd.addColorStop(0, `rgba(${heart[0]},${heart[1]},${heart[2]},${.55 * o.glow})`);
      gd.addColorStop(.3, `rgba(${gr},${gg},${gb},${.22 * o.glow})`);
      gd.addColorStop(1, `rgba(${gr},${gg},${gb},0)`);
      g.fillStyle = gd; g.beginPath(); g.arc(x, y, r * 2.4, 0, TAU); g.fill();
    }
    return { hand, ball };
  };
}

function io(k) { return k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; }
var cl = function (x) { return clamp(x, 0, 1); };
var MOVE_LEN = { done: 1.4, oops: 1.1, periscope: 3.2, jelly: 1.6, stretch: 2.2, dance: 2.4 };
var POSE_DEF = function () { return { ra: [0.28, 0.2], la: [0.22, 0.16], look: [0.6, -0.1], legs: [{ th: 0, lift: 0 }, { th: 0, lift: 0 }], tilt: -0.03, brows: 0.45, headLift: 0, headSpin: 0, antSpin: 0, antLen: 1, lid: 0.18, sqx: 1, sqy: 1, spin: 0, hop: 0, bob: 0, glow: 0, mouthOpen: 0, antWob: 0, thumb: 0, point: 0, sit: 0, mouth: 'smile' }; };
var POSE_NUM = ['tilt', 'brows', 'headLift', 'headSpin', 'antSpin', 'antLen', 'lid', 'sqx', 'sqy', 'spin', 'hop', 'bob', 'glow', 'mouthOpen', 'antWob', 'thumb', 'point', 'sit'];
// The moves (blip.json v4), as the watch's BlipMoves has them.
function movePose(name, t, v) {
  var p = POSE_DEF(), k, a, b, s, w, sw, f;
  switch (name) {
    case 'look': sw = Math.sin(t * 2.2); Object.assign(p, { headLift: 0.2, tilt: 0.14 + 0.05 * sw, spin: 0.1, eye: 'wide', lid: 0, brows: 1, look: [0.3 + 0.6 * sw, 0.5], antLen: 1.3, antSpin: 0.5, ra: [0.2, -0.3], la: [0.2, -0.3], glow: 0.6 }); break;
    case 'listen': Object.assign(p, { headLift: 0.1 + 0.02 * v, tilt: -0.18 + 0.05 * Math.sin(t * 3) - 0.04 * Math.max(0, v - 0.5), ra: [2.45, 1.15], la: [0.25, 0.18], brows: 0.85, eye: 'wide', lid: 0, look: [-0.5, -0.2], glow: 0.35 + 0.65 * v, antWob: 0.025 * v * Math.sin(t * 40), mouth: 'o', mouthOpen: 0.2 + 0.3 * v }); break;
    case 'listenLean': Object.assign(p, { headLift: 0.14 + 0.03 * v, tilt: -0.24 + 0.04 * Math.sin(t * 2.5), ra: [2.45, 1.15], la: [0.5, -0.2], brows: 0.9, eye: 'wide', lid: 0, look: [-0.7, -0.1], glow: 0.4 + 0.6 * v, antWob: 0.03 * v * Math.sin(t * 40), mouth: 'smile', sqy: 1 + 0.02 * v, legs: [{ th: 0.12, lift: 0 }, { th: -0.05, lift: 0.02 }] }); break;
    case 'monk': k = io(cl(t / 0.6)); f = cl((t - 0.6) / 0.8); Object.assign(p, { sit: k, ra: [lerp(0.28, 0.75, k), lerp(0.2, -1.18, k)], la: [lerp(0.22, 0.75, k), lerp(0.16, -1.18, k)], lid: lerp(0.18, 1, k), noBlink: true, brows: 0.2, mouth: 'smile', hop: f * (0.06 + 0.025 * Math.sin(t * 1.5)), glow: f * (0.35 + 0.3 * Math.sin(t * 1.5)), antSpin: 0.12 * Math.sin(t * 0.9), tilt: 0.03 * Math.sin(t * 0.7) }); break;
    case 'ponder': Object.assign(p, { ra: [1.9, 2.75], la: [1.2, -1.9], tilt: 0.2 + 0.05 * Math.sin(t), look: [0.3 * Math.sin(t * 0.8), -1], lid: 0.25, brows: 0.95, antSpin: t * 1.6, antLen: 1.15, glow: 0.3 + 0.3 * Math.abs(Math.sin(t * 2)) }); break;
    case 'pace': a = Math.sin(t * 6); Object.assign(p, { legs: [{ th: Math.sin(t * 6) * 0.4, lift: Math.max(0, Math.cos(t * 6)) * 0.04 }, { th: -Math.sin(t * 6) * 0.4, lift: Math.max(0, -Math.cos(t * 6)) * 0.04 }], ra: [1.9, 2.75], la: [0.3, 0.2], look: [0.7, -0.7], brows: 0.9, lid: 0.3, tilt: 0.12 + 0.04 * Math.sin(t * 1.3), antSpin: t * 1.8, antLen: 1.1, glow: 0.3 + 0.25 * Math.sin(t * 3), bob: 0.008 * Math.abs(a) }); break;
    case 'walkTalk': a = Math.sin(t * 9); Object.assign(p, { legs: [{ th: Math.sin(t * 9) * 0.5, lift: Math.max(0, Math.cos(t * 9)) * 0.05 }, { th: -Math.sin(t * 9) * 0.5, lift: Math.max(0, -Math.cos(t * 9)) * 0.05 }], ra: [1.3 + 0.35 * Math.sin(t * 3.1), -0.7 + 0.5 * Math.sin(t * 4.3)], la: [0.45 - 0.3 * a, 0.25], mouth: 'o', mouthOpen: 0.15 + 0.85 * v, brows: 0.55 + 0.2 * Math.sin(t * 2), look: [1, -0.1], tilt: -0.04 + 0.04 * Math.sin(t * 2.2), bob: 0.012 * Math.abs(a), glow: 0.2 + 0.3 * v }); break;
    case 'explain': a = Math.sin(t * 2.4); b = Math.sin(t * 3.3 + 1); Object.assign(p, { ra: [1.0 + 0.45 * a, -0.4 + 0.4 * b], la: [1.0 - 0.35 * b, -0.4 + 0.3 * a], mouth: 'o', mouthOpen: 0.15 + 0.85 * v, brows: 0.6 + 0.25 * a, tilt: 0.06 * Math.sin(t * 1.7), look: [0.3 * Math.sin(t * 0.9), -0.2], bob: 0.006 * Math.abs(b), glow: 0.2 + 0.3 * v }); break;
    case 'done': if (t < 0.45) { k = Math.sin(Math.PI * cl(t / 0.45)); Object.assign(p, { ra: [2.2, -0.3], la: [2.2, -0.3], hop: 0.14 * k, mouth: 'grin', eye: 'wide', lid: 0 }); } else Object.assign(p, { ra: [0.62, 1.92], thumb: 1, la: [0.2, 0.16], mouth: 'grin', lid: 0.3, brows: 0.7, tilt: -0.06 }); break;
    case 'oops': k = io(cl(t / 0.3)); Object.assign(p, { ra: [lerp(0.3, 1.6, k), lerp(0.2, -1.3, k)], la: [lerp(0.3, 1.6, k), lerp(0.2, -1.3, k)], tilt: 0.2 * k + (t > 0.3 && t < 1 ? Math.sin(t * 22) * 0.07 : 0), brows: -0.8, mouth: 'flat', lid: 0.34 }); break;
    case 'periscope': k = io(cl(t / 0.7)) * io(cl((3.2 - t) / 0.6)); s = Math.sin(t * 2.2); Object.assign(p, { headLift: 1.25 * k, look: [0.9 * s * k, -0.3 * k], eye: 'wide', lid: 0, brows: 0.4 + 0.5 * k, antLen: 1 + 0.3 * k, antSpin: 0.3 * s * k, tilt: 0.12 * s * k, ra: [0.35, 0.25], la: [0.3, 0.2], mouth: 'o', mouthOpen: 0.3 * k, sqy: 1 + 0.03 * k }); break;
    case 'jelly': w = Math.sin(t * 22) * Math.exp(-t * 1.5); Object.assign(p, { sqx: 1 + 0.14 * w, sqy: 1 - 0.14 * w, tilt: 0.1 * w, antSpin: 0.8 * w, ra: [0.5 + 0.5 * w, 0.2], la: [0.5 - 0.5 * w, 0.2], mouth: 'grin', lid: 0.2 }); break;
    case 'stretch': k = Math.sin(Math.PI * cl(t / 2.1)); Object.assign(p, { ra: [lerp(0.3, 2.9, k), lerp(0.2, -0.2, k)], la: [lerp(0.3, 2.9, k), lerp(0.2, -0.2, k)], sqy: 1 + 0.1 * k, sqx: 1 - 0.05 * k, mouth: 'o', mouthOpen: k, lid: 0.7 * k, headLift: 0.06 * k, tilt: -0.08 * k }); break;
    case 'dance': b = Math.sin(t * 12); s = Math.sin(t * 6); Object.assign(p, { legs: [{ th: 0.3 * s, lift: Math.max(0, b) * 0.06 }, { th: 0.3 * s, lift: Math.max(0, -b) * 0.06 }], ra: [2.2 + 0.5 * b, 0.3], la: [0.6 - 0.4 * b, -0.8], spin: 0.12 * s, tilt: 0.15 * s, hop: 0.04 * Math.abs(b), mouth: 'grin', lid: 0.25, antSpin: 0.8 * s, sqy: 1 - 0.03 * Math.abs(b) }); break;
    default: Object.assign(p, { ra: [0.28, 0.2], la: [0.22, 0.16], look: [0.7 * Math.sin(t * 0.5), -0.1], lid: 0.18, bob: 0.006 * Math.sin(t * 2), brows: 0.4 });
  }
  return p;
}
function blendMove(a, b, k) {
  if (k >= 1) return b;
  var o = Object.assign({}, k < 0.5 ? a : b);
  POSE_NUM.forEach(function (f) { o[f] = lerp(a[f], b[f], k); });
  ['ra', 'la', 'look'].forEach(function (f) { o[f] = [lerp(a[f][0], b[f][0], k), lerp(a[f][1], b[f][1], k)]; });
  o.legs = [0, 1].map(function (i) { return { th: lerp(a.legs[i].th, b.legs[i].th, k), lift: lerp(a.legs[i].lift, b.legs[i].lift, k) }; });
  return o;
}
// body.js's choreography, as the watch's BlipRig has it.
var RIG_MOVES = { listening: ['listen', 'listenLean'], thinking: ['monk', 'pace', 'ponder'], speaking: ['walkTalk', 'explain', 'walkTalk'], waiting: ['rest', 'look'], done: ['done'], oops: ['oops'] };
var RIG_QUIRKS = ['jelly', 'stretch', 'dance'];
var RIG_WALKS = { walkTalk: 0.75, pace: 0.45 };
var RIG_SIZE = { waiting: 112, done: 112, oops: 112, thinking: 116, speaking: 122, listening: 130 };
var BLIP_LOOK = walkerDots({ dot: '#F3E2C6', sticker: '#151311', glowRgb: [232, 162, 60] });
function pickMove(list, not) { var l = list.length > 1 && not ? list.filter(function (n) { return n !== not; }) : list; return l[Math.floor(Math.random() * l.length)] || 'rest'; }
function rigFrame(r, c, sw, sh, now, act, since, level, speaking) {
  var dt = r.last ? Math.min(0.1, Math.max(0, now - r.last)) : 0; r.last = now;
  if (!r.cur) { r.cur = { name: 'rest', at: -1e9, then: null }; r.kind = ''; r.base = 'rest'; r.baseUntil = 0; r.quirkAt = 0; r.neckAt = 0; r.H = 0; r.V = 0; r.x = 0; r.face = 1; r.faceK = 1; r.walkTo = null; }
  var play = function (name, then) { if (r.cur.name === name) { r.cur.then = then || null; return; } r.prev = { name: r.cur.name, frozen: Math.max(0, now - r.cur.at), switched: now }; r.cur = { name: name, at: now, then: then || null }; };
  var k = act === 'listening' ? 'listening' : act === 'thinking' ? 'thinking' : act === 'oops' ? (now - since < 2.5 ? 'oops' : 'waiting') : act === 'answering' ? (speaking ? 'speaking' : now - since < 1.6 ? 'done' : 'waiting') : 'waiting';
  var fresh = k !== r.kind;
  if (fresh || now > r.baseUntil) {
    var next = pickMove(RIG_MOVES[k] || ['rest'], fresh ? '' : r.base);
    if (fresh || next !== r.base) { r.base = next; r.walkTo = null; play(next); }
    r.baseUntil = now + 4.5 + Math.random() * 3;
    if (fresh) r.quirkAt = now + 2.5;
    r.kind = k;
  }
  if (k === 'waiting' && now > r.quirkAt && r.cur.name === r.base) { play(pickMove(RIG_QUIRKS), r.base); r.quirkAt = now + 4 + Math.random() * 4; }
  if (!r.neckAt) r.neckAt = now + 6 + Math.random() * 4;
  if (now > r.neckAt && r.cur.name === r.base && ['listening', 'thinking', 'speaking', 'waiting'].indexOf(k) >= 0) { play('periscope', r.base); r.quirkAt = Math.max(r.quirkAt, now + 4); r.neckAt = now + 10 + Math.random() * 8; }
  if (r.cur.then && MOVE_LEN[r.cur.name] && now - r.cur.at >= MOVE_LEN[r.cur.name]) play(r.cur.then);
  var to = sh * 0.4 * (RIG_SIZE[k] || 112) / 130;
  if (!r.H) { r.H = to; r.V = 0; } else { var gk = 60, gc = 2 * Math.sqrt(gk) * 0.75; for (var n = Math.max(1, Math.ceil(dt * 60)), i = 0; i < n; i++) { var h = dt / n; r.V += ((to - r.H) * gk - r.V * gc) * h; r.H += r.V * h; } }
  var room = Math.max(0, sw / 2 - r.H * 0.5 - 4), speed = RIG_WALKS[r.base];
  if (speed && room > 10) {
    if (r.walkTo === null || Math.abs(r.walkTo - r.x) < 2) { var nx = r.x; for (var j = 0; j < 6 && Math.abs(nx - r.x) < room * 0.6; j++) nx = (Math.random() * 2 - 1) * room; r.walkTo = nx; }
    var d = r.walkTo - r.x, st = Math.sign(d) * Math.min(Math.abs(d), speed * r.H * dt); r.x += st; if (st) r.face = Math.sign(st);
  } else { if (Math.abs(r.x) > room) r.x += (Math.sign(r.x) * room - r.x) * (1 - Math.exp(-dt * 3)); r.face = r.x > 6 ? -1 : 1; }
  r.faceK += (r.face - r.faceK) * (1 - Math.exp(-dt * 10));
  var p = movePose(r.cur.name, now - r.cur.at, level);
  if (r.prev && now - r.prev.switched < 0.22) p = blendMove(movePose(r.prev.name, r.prev.frozen, level), p, io((now - r.prev.switched) / 0.22));
  var H = r.H, st2 = Object.assign({}, p, { bob: p.bob * H, drop: 0, swayK: 0, walkK: 0, antWob: p.antWob * H, legs: p.legs.map(function (l) { return { th: l.th, lift: l.lift * H }; }) });
  BLIP_LOOK(c, { H: H, cell: Math.max(1.3, H / 60), x: sw / 2 + r.x, y: sh - 4, st: st2, t: now - r.cur.at, glow: p.glow || 0, padX: H * 0.22, padY: H * (0.2 + Math.max(0, p.headLift || 0)), lift: (p.hop || 0) * H, sx: r.faceK });
}
