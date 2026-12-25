/* A beat for a film: patterns written as text, one letter to a sixteenth. const G = GROOVE(120); G.beat(at, steps, { kick: "x...x...", ... });
 * G.line(at, "bass", "D2 . . D2 ...", { ... }); G.add(at, kind, { ... }); a film's cues() returns G.q. The sounds are in sound.mjs, and the big ones, for a film that says `hall: true`, in cinema.mjs: G.hall(...) is a band made of those. */
(() => {
  const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }, VEL = { x: 1, X: 1.25, o: 0.5, "-": 0.28 };
  const hz = (n) => { const m = /^([A-G])(#|b)?(-?\d)$/.exec(n); if (!m) throw new Error(`no note ${n}`); return 440 * 2 ** ((SEMI[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0) + (m[3] - 4) * 12 - 9) / 12); };
  window.GROOVE = (bpm = 120, swing = 0.012) => {
    const q = [], B = 60 / bpm, step = B / 4, when = (at, i) => at + i * step + (i % 2 ? swing : 0), add = (at, kind, o = {}) => q.push({ at, kind, ...o });
    /** `steps` sixteenths from `at`; a pattern shorter than that comes round again. o.gain: how loud it all is; o.rise: from how loud. */
    const beat = (at, steps, parts, o = {}) => { for (const [kind, p] of Object.entries(parts)) for (let i = 0; i < steps; i++) { const v = VEL[p[i % p.length]]; if (!v) continue; const k = o.rise != null ? o.rise + (1 - o.rise) * (i / steps) : 1; if (kind === "open") add(when(at, i), "hat", { open: true, gain: v * k * (o.gain ?? 1) }); else add(when(at, i), kind, { gain: v * k * (o.gain ?? 1) * (i % 4 === 2 && kind === "hat" ? 0.85 : 1) }); } };
    /** Notes, a word to a sixteenth: "D4", "F#3+A3+D4" together, "." for none. */
    const line = (at, kind, text, o = {}) => text.trim().split(/\s+/).forEach((w, i) => { if (w === ".") return; const f = w.split("+").map(hz).map((x) => x * (o.up ?? 1)), v = o.vel ? VEL[o.vel[i % o.vel.length]] ?? 0 : 1, g = (o.gain ?? 1) * (o.vel ? v : i % 4 === 0 ? 1.08 : 0.94), pan = o.wide ? o.wide * Math.sin(i * 1.9) : o.pan ?? 0; if (kind === "stab") add(when(at, i), kind, { chord: f, gain: g, dur: o.dur ?? 0.16 }); else f.forEach((x) => add(when(at, i), kind, { f: x, gain: g, pan, ...(o.vel ? { v: Math.min(1, v) } : {}), ...(o.dur ? { dur: o.dur } : {}) })); });
    /** A melody: "E4:3 F#4:1 .:2", how long in eighths; "E4+B4:2" together. */
    const tune = (at, kind, text, o = {}) => { let t = at; for (const w of text.trim().split(/\s+/)) { const [s, n = "1"] = w.split(":"), d = +n * B / 2; if (s !== ".") for (const x of s.split("+")) add(t, kind, { ...o, f: hz(x) * (o.up ?? 1), dur: d * (o.legato ?? 1) + 0.04 }); t += d; } };
    /** The big band of cinema.mjs. CH: { name: [root, third, fifth, octave] }, from where the low strings play, or the sixteen notes themselves. D: how long the film is, so that what leads into the first beat can start before the end. */
    const hall = (CH, D) => {
      const OST = [0, 0, 3, 0, 1, 0, 3, 0, 0, 0, 3, 0, 2, 1, 2, 3], VEL_ = "X-oX-oX--oX-X-xo", at16 = (i) => i * step;
      /** The strings that never stop; the basses only where it counts; and a pulse under them. */
      const strings = (at, n, ch, g = 1, o = {}) => { const own = typeof CH[ch] === "string" ? CH[ch].split(" ") : null, root = own ? own[0] : CH[ch][0], notes = Array.from({ length: n }, (_, i) => (own ? own[(i + (o.from ?? 0)) % 16] : CH[ch][OST[(i + (o.from ?? 0)) % 16]])).join(" "); if (o.mid !== 0) line(at, "spic", notes, { vel: VEL_, gain: 0.95 * g, pan: -0.15 }); if (o.high) line(at, "spic", notes, { up: 2, vel: VEL_, gain: 0.6 * g * o.high, pan: 0.2 }); if (o.low !== 0) line(at, "spic", Array.from({ length: n }, (_, i) => (VEL_[i % 16] === "X" ? root : ".")).join(" "), { up: 0.5, gain: 1.05 * g }); if (o.pulse !== 0) for (let i = 0; i < n; i++) add(at + at16(i), "pulse", { f: hz(root) / 2, gain: (i % 4 ? 0.75 : 1) * g }); };
      const drums = (at, n, g = 1) => { beat(at, n, { bd: "x...x...x...x..o", hit: "....x.......x...", hat: "o-o-o-o-o-o-o-oo", shaker: "-o-o-o-o-o-o-o-o" }, { gain: g }); beat(at, n, { ka: "...-..-...-...oo" }, { gain: 0.8 * g }); beat(at, n, { taiko: "x.....x...x....." }, { gain: 0.75 * g }); };
      /** Everything at once, on one beat. */
      const strike = (at, chord, g = 1, dur = 1.5) => { add(at, "boom", { gain: g }); add(at, "taiko", { f: 66, gain: g }); add(at, "gong", { gain: 0.9 * g }); add(at, "hit", { gain: 0.7 * g }); add(at, "braam", { chord: chord.map(hz), dur, gain: 1.1 * g }); };
      /** Something goes by, and is loudest at `peak`. */
      const by = (peak, o = {}) => { const dur = o.dur ?? 0.42, a = peak - 0.6 * dur; add(a < 0 ? a + D : a, "whoosh", { gain: 0.8, ...o, dur }); };
      const roll = (at, n, a, b, f = 78) => { for (let i = 0; i < n; i++) { const k = i / Math.max(1, n - 1); add(at + at16(i), "taiko", { f: f * (1 + 0.25 * k), gain: a + (b - a) * k }); } };
      /** The other kind of drums: the kick is never where it was, and there is somebody running in it. */
      const chase = (at, n, g = 1) => { beat(at, n, { bd: "x..x..x...x..x..", hit: "....x..o....x..o", hat: "xoXoxoXoxoXoxoXo", shaker: "oooooooooooooooo" }, { gain: g }); beat(at, n, { ka: "..o...x...o..x.o" }, { gain: 0.85 * g }); beat(at, n, { taiko: "x.....x.....x.x." }, { gain: 0.8 * g }); };
      /** The synth, opening from a to b. */
      const arps = (at, notes, n, a, b, g = 1) => { const q = notes.split(" "); for (let i = 0; i < n; i++) add(at + at16(i), "arp", { f: hz(q[i % q.length]), cut: Math.round((a * (b / a) ** (i / Math.max(1, n - 1))) / 150) * 150, gain: g * (i % 4 === 0 ? 1.15 : i % 2 ? 0.75 : 0.95), pan: i % 2 ? 0.3 : -0.3 }); };
      return { chase, arps, strings, drums, strike, by, roll, at16 };
    };
    return { q, B, add, beat, line, tune, hz, hall };
  };
})();
