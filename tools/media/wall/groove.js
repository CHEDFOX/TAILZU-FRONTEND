/* A beat for a film: patterns written as text, one letter to a sixteenth. const G = GROOVE(120); G.beat(at, steps, { kick: "x...x...", ... });
 * G.line(at, "bass", "D2 . . D2 ...", { ... }); G.add(at, kind, { ... }); a film's cues() returns G.q. The sounds are in sound.mjs. */
(() => {
  const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }, VEL = { x: 1, X: 1.25, o: 0.5, "-": 0.28 };
  const hz = (n) => { const m = /^([A-G])(#|b)?(-?\d)$/.exec(n); if (!m) throw new Error(`no note ${n}`); return 440 * 2 ** ((SEMI[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0) + (m[3] - 4) * 12 - 9) / 12); };
  window.GROOVE = (bpm = 120, swing = 0.012) => {
    const q = [], B = 60 / bpm, step = B / 4, when = (at, i) => at + i * step + (i % 2 ? swing : 0), add = (at, kind, o = {}) => q.push({ at, kind, ...o });
    /** `steps` sixteenths from `at`; a pattern shorter than that comes round again. o.gain: how loud it all is; o.rise: from how loud. */
    const beat = (at, steps, parts, o = {}) => { for (const [kind, p] of Object.entries(parts)) for (let i = 0; i < steps; i++) { const v = VEL[p[i % p.length]]; if (!v) continue; const k = o.rise != null ? o.rise + (1 - o.rise) * (i / steps) : 1; if (kind === "open") add(when(at, i), "hat", { open: true, gain: v * k * (o.gain ?? 1) }); else add(when(at, i), kind, { gain: v * k * (o.gain ?? 1) * (i % 4 === 2 && kind === "hat" ? 0.85 : 1) }); } };
    /** Notes, a word to a sixteenth: "D4", "F#3+A3+D4" together, "." for none. */
    const line = (at, kind, text, o = {}) => text.trim().split(/\s+/).forEach((w, i) => { if (w === ".") return; const f = w.split("+").map(hz).map((x) => x * (o.up ?? 1)), g = (o.gain ?? 1) * (i % 4 === 0 ? 1.08 : 0.94), pan = o.wide ? o.wide * Math.sin(i * 1.9) : o.pan ?? 0; if (kind === "stab") add(when(at, i), kind, { chord: f, gain: g, dur: o.dur ?? 0.16 }); else f.forEach((x) => add(when(at, i), kind, { f: x, gain: g, pan, ...(o.dur ? { dur: o.dur } : {}) })); });
    return { q, B, add, beat, line, hz };
  };
})();
