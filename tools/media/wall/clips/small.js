/* SMALL TALK. Somebody small tips something small over, and it goes round. The pictures are not drawn here: they are lit and photographed by solid/small.py and
 * developed by solid/lens.py (see solid/README). Here is only what it sounds like, on the same beats; `render.mjs <out> small --remix <pictures>.mp4` puts that
 * to them. A hundred and twenty beats a minute; a beat is twelve pictures. Every card that falls has its own note, and they go down four octaves. */
window.FILMS.small = (S) => {
  const B = 0.5, BEATS = 36, duration = 18; function frame(t, c) { c.setTransform(S.u, 0, 0, S.u, 0, 0); c.fillStyle = "#EC8C99"; c.fillRect(0, 0, 1080, 1920); }
  const HIT = [[4.5, 1174.7], [5, 880], [5.5, 698.5], [6, 587.3], [6.5, 523.3], [7, 440], [7.5, 392], [8, 349.2], [8.5, 293.7], [9, 220], [10, 174.6], [11, 146.8], [12, 110], [14, 87.3], [16, 73.4]];
  function cues() {
    const q = [], a = (b, kind, o = {}) => q.push({ at: ((b + BEATS) % BEATS) * B, kind, ...o });
    // it should not
    a(1.0, "tick", { gain: 0.35 }); a(1.8, "tick", { gain: 0.3 }); a(2.35, "tick", { gain: 0.3 }); a(2.85, "tick", { gain: 0.35 }); a(3.02, "whoosh", { dur: 0.16, gain: 0.25 }); a(3.32, "tick", { gain: 0.3 }); a(3.95, "whoosh", { dur: 0.1, gain: 0.3 });
    a(4, "slab", { f: 1568, gain: 0.55, pan: 0.2 });
    // it goes round
    HIT.forEach(([b, f], i) => a(b, "slab", { f, gain: 0.62 + 0.05 * i, pan: i < 9 ? 0.25 - 0.03 * i : 0 })); for (let i = 5; i < 13; i++) a(HIT[i][0] - 0.34, "whoosh", { dur: 0.18, gain: 0.12 + 0.03 * i, pan: i % 2 ? 0.4 : -0.4 });
    // it can hear something
    a(15.1, "whoosh", { dur: 0.12, gain: 0.25 }); a(15.35, "whoosh", { dur: 0.32, gain: 0.45 }); a(16.12, "dust", { dur: 0.6, gain: 0.5 }); a(17.1, "tick", { gain: 0.3 }); a(17.1, "whoosh", { dur: 0.45, gain: 0.55 });
    a(18, "slab", { f: 55, gain: 1.5 }); a(18.1, "dust", { dur: 0.8, gain: 0.7 }); a(18.55, "tick", { gain: 0.3 }); a(18.95, "creak", { dur: 0.35, gain: 0.45 }); a(20.1, "creak", { dur: 0.7, gain: 0.6 }); a(21.7, "creak", { dur: 0.5, gain: 0.5 });
    // the window is where it stands
    a(21.4, "air", { dur: 1.25, gain: 1.15 }); a(24, "slab", { f: 49, gain: 1.8 }); a(24.02, "thud", { gain: 1.6 }); a(24.1, "air", { dur: 1.5, up: false, gain: 1.1 }); a(24.2, "dust", { dur: 1.4, gain: 0.8 }); a(25.4, "whoosh", { dur: 0.5, gain: 0.6 });
    // and it has learnt nothing
    [25.9, 26.25, 26.6, 26.85, 27.15, 27.5].forEach((b, i) => a(b, "pop", { f: [294, 349, 440, 523, 587, 698][i], gain: 0.28, pan: i % 2 ? 0.5 : -0.5 })); a(27.25, "tick", { gain: 0.4 }); a(27.9, "tick", { gain: 0.5 }); a(28.2, "tick", { gain: 0.3 }); a(29.05, "tick", { gain: 0.35 }); a(29.95, "tick", { gain: 0.3 }); a(30.6, "tick", { gain: 0.4 });
    a(30.85, "whoosh", { dur: 0.14, gain: 0.25 }); a(31.15, "creak", { dur: 0.3, gain: 0.35 }); a(32, "slab", { f: 1568, gain: 0.5, pan: 0.2 }); a(32.12, "slab", { f: 1568, gain: 0.18, pan: 0.2 }); a(33.25, "tick", { gain: 0.3 }); a(33.1, "whoosh", { dur: 0.42, gain: 0.85 });
    a(34, "slab", { f: 55, gain: 1.4 }); a(34.08, "dust", { dur: 0.8, gain: 0.6 }); [[35, 1174.7], [35.12, 880], [35.24, 698.5], [35.36, 587.3]].forEach(([b, f], i) => a(b, "slab", { f, gain: 0.42 - 0.05 * i, pan: 0.3 })); return q;
  }
  return { duration, loop: true, fps: 24, crf: 17, fx: 0.55, said: [], marks: {}, frame, cues };
};
FILMS.small.fonts = [];
