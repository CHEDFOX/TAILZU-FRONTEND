/* ROBOT. A box to tick, as big as a house, that will not have you until one word is pushed out of the way. The pictures are not drawn here: they are lit and
 * photographed by solid/robot.py and developed by solid/lens.py (see solid/README). Here is only what it sounds like, on the same beats; `render.mjs <out> robot
 * --remix <pictures>.mp4` puts that to them. A hundred and twenty beats a minute; a beat is twelve pictures. */
window.FILMS.robot = (S) => {
  const B = 0.5, BEATS = 32, duration = 16; function frame(t, c) { c.setTransform(S.u, 0, 0, S.u, 0, 0); c.fillStyle = "#0B0B0E"; c.fillRect(0, 0, 1080, 1920); }
  function cues() {
    const q = [], a = (b, kind, o = {}) => q.push({ at: ((b + BEATS) % BEATS) * B, kind, ...o });
    // a finger agrees
    a(1.35, "whoosh", { dur: 0.35, gain: 0.5 }); a(2, "thud", { gain: 0.9 }); a(2, "tick", { gain: 1.1 }); a(2.17, "tick", { gain: 0.4 }); a(2.33, "tick", { gain: 0.4 });
    // no
    a(2.5, "thud", { gain: 1.7 }); [4, 5, 5.5, 6].forEach((b, i) => { a(b, "thud", { gain: 1.3 + 0.12 * i }); a(b, "tick", { gain: 0.9 }); }); a(6.6, "whoosh", { dur: 0.3, gain: 0.45 }); a(6.98, "tick", { gain: 0.8 });
    // somebody looks out
    a(7.52, "pop", { f: 330, gain: 0.9 }); a(7.98, "tick", { gain: 0.6 }); a(8.2, "tick", { gain: 0.35 }); a(8.45, "tick", { gain: 0.5 }); a(8.7, "tick", { gain: 0.5 }); a(9.2, "whoosh", { dur: 0.6, gain: 0.3 }); a(9.35, "creak", { dur: 0.12, gain: 0.4 });
    a(10.5, "pop", { f: 988, gain: 1 }); a(10.53, "pop", { f: 1319, gain: 0.7 }); a(11, "whoosh", { dur: 0.35, gain: 0.7 }); a(11.55, "whoosh", { dur: 0.2, gain: 0.5 });
    // one word less
    a(12.02, "thud", { gain: 1 }); a(12.05, "dust", { gain: 0.5 }); a(12.45, "tick", { gain: 0.4 }); [13, 13.5].forEach((b) => { a(b, "thud", { gain: 0.8 }); a(b, "creak", { dur: 0.16, gain: 0.8 }); }); a(14, "thud", { gain: 1.0 }); a(14, "dust", { gain: 0.6 }); a(14.2, "tick", { gain: 0.9 });
    a(14.95, "creak", { dur: 0.9, gain: 0.6 }); [[15.25, 0.85], [15.62, 0.7], [16.65, 1.0]].forEach(([b, g]) => { a(b, "thud", { gain: g }); a(b + 0.02, "dust", { gain: 0.8 }); }); a(16.15, "creak", { dur: 0.25, gain: 0.5 }); [16.98, 17.1, 17.22, 17.34].forEach((b) => a(b, "dust", { gain: 0.35 }));
    // yes
    a(18, "thud", { gain: 1.5 }); a(18, "zip", { f: 300, to: 900, dur: 0.12, gain: 0.22 }); a(18.12, "zip", { f: 420, to: 1500, dur: 0.16, gain: 0.26 }); for (let i = 0; i < 14; i++) a(19.45 + i * 0.112, "whoosh", { dur: 0.13, gain: 0.28, pan: i % 2 ? -0.6 : 0.6 }); a(21.2, "whoosh", { dur: 0.8, gain: 0.8 });
    // one window after the other
    [21.95, 22.75, 23.6, 24.5, 25.6].forEach((b, i) => a(b, "whoosh", { dur: 0.2, gain: 0.55, pan: i % 2 ? 0.4 : -0.4 })); [25.6, 25.82, 26.04, 26.26, 26.48, 26.7, 26.92].forEach((b, i) => a(b, "pop", { f: [330, 392, 440, 494, 587, 659, 784][i], gain: 0.5 }));
    // an eye
    a(27.4, "thud", { gain: 0.8 }); a(27.36, "dust", { gain: 0.5 }); a(28.45, "pop", { f: 659, gain: 0.7 }); a(28.7, "thud", { gain: 0.8 }); a(30.4, "whoosh", { dur: 1.1, gain: 0.45 }); return q;
  }
  return { duration, loop: true, fps: 24, crf: 17, fx: 0.55, said: [], marks: {}, frame, cues };
};
FILMS.robot.fonts = [];
