/* BRICK. The Wall is a wall, and its bricks are what somebody said. The pictures of this one are not drawn here: they are lit and photographed, in clay and
 * plaster, by solid/brick.py (see solid/README). Here is only what it sounds like, on the same beats, and `render.mjs <out> brick --remix <pictures>.mp4`
 * puts that to them. A hundred and forty-four beats a minute; a beat is ten pictures. */
window.FILMS.brick = (S) => {
  const B = 60 / 144, BEATS = 44, duration = 440 / 24, hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  function frame(t, c) { c.setTransform(S.u, 0, 0, S.u, 0, 0); c.fillStyle = "#1B2130"; c.fillRect(0, 0, 1080, 1920); }
  function cues() {
    const N0 = [293.66, 349.23, 440, 523.25, 587.33], N = (i) => N0[((i % 5) + 5) % 5] * 2 ** Math.floor(i / 5), q = [], a = (b, kind, o = {}) => q.push({ at: (b % BEATS) * B, kind, ...o }), slam = (b, g = 1) => { a(b, "thud", { gain: 1.5 * g }); a(b + 0.03, "dust", { gain: 0.5 * g }); }, stamp = (b) => { a(b, "key", { gain: 1.2 }); a(b, "tick", { gain: 0.8 }); }, throws = (b, i) => a(b, "pop", { f: N(5 + (i % 4)), gain: 0.7 });
    // they say something, and somebody answers
    [0, 1, 2, 3, 6].forEach((b) => slam(b)); [0.5, 1.5, 2.5, 3.5, 4, 4.5, 5, 5.5, 6.5, 7].forEach(stamp); [5, 5.5, 6.5, 7, 7.5].forEach(throws);
    [8, 8.5, 9, 9.5, 10, 10.25, 10.5, 10.75, 11, 11.25, 11.5, 11.75].forEach((b, i) => { slam(b, 0.9); if (i < 5) a(b - 0.35, "whoosh", { dur: 0.14, gain: 0.7 }); });
    a(12, "whoosh", { dur: 1.6, gain: 1.4 }); for (let i = 0; i < 16; i++) slam(12 + i / 4, 0.45 + 0.35 * hash(i));
    // a hand
    a(16.1, "whoosh", { dur: 0.5, gain: 1.3 }); a(18, "thud", { gain: 0.9 }); a(18.45, "thud", { gain: 1.5 }); a(18.55, "zip", { gain: 0.8 }); a(19.6, "thud", { gain: 0.9 }); a(19.95, "thud", { gain: 1.7 }); a(20.05, "zip", { gain: 0.9 }); a(20.6, "tick", { gain: 0.8 }); a(21, "pop", { f: N(5), gain: 0.7 }); [21.5, 22, 22.5].forEach((b, i) => { a(b, "thud", { gain: 1.1 }); stamp(b); a(b + 0.02, "pop", { f: N(3 + i * 2), gain: 0.8 }); }); a(22.8, "whoosh", { dur: 0.45, gain: 1.4 });
    // and that one fits
    slam(24, 2); a(24, "bump", { gain: 1 }); [25, 25.5, 26, 26.5, 27, 27.5, 28, 28.5, 29, 29.5, 30, 30.5, 31].forEach((b) => slam(b, 0.75)); [25.5, 25.75, 26.25, 26.75, 27, 27.5, 27.75, 28.25, 28.5, 29, 29.25, 29.75, 30.25, 30.75].forEach(throws);
    a(32, "whoosh", { dur: 1.1, gain: 1.5 }); a(40, "whoosh", { dur: 1.2, gain: 1.7 }); a(43.4, "whoosh", { dur: 0.25, gain: 1.1 }); return q.filter((o) => o.kind !== "bump");
  }
  return { duration, loop: true, fps: 24, crf: 17, fx: 0.5, said: [], marks: {}, frame, cues };
};
FILMS.brick.fonts = [];
