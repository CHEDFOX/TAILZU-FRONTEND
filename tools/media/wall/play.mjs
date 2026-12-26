/**
 * The playful sound of a film that has another one: render.mjs <out> quiet --play (with --remix, on the pictures as they are). The music is
 * music/<film>-play.ogg, typing is a small voice, and whatever jumps, lands, rolls or is switched on in the picture is heard doing it.
 * Notes are of D minor, which all of the music is in (score.py), so nothing that jumps is out of tune.
 */
const P = [293.66, 349.23, 392, 440, 523.25], N = (i) => P[((i % 5) + 5) % 5] * 2 ** Math.floor(i / 5);
const up = (at, n, step, from, kind = "pip", gain = 0.8) => Array.from({ length: n }, (_, i) => [at + i * step, kind, { f: N(from + i), gain }]);
/** [second, what, how]: what is seen at that second. */
const SEEN = {
  quiet: [[1.5, "fall", { dur: 0.35, gain: 0.8 }], [2.1, "boing", { f: N(0), gain: 0.6, pan: -0.5 }], ...[5.5, 7, 8.5, 10].map((t, i) => [t, "bonk", { gain: 0.7 + 0.1 * i }]), [11.5, "zip", { f: 260, to: 700, dur: 0.5, gain: 1 }], [18.25, "creak", { dur: 1.1, gain: 1 }], [20.2, "bonk", { gain: 0.8 }], [26.5, "bonk", { gain: 1.2 }], [26.52, "pip", { f: N(0), gain: 1 }],
    ...[28.4, 29.4, 30.4].map((t) => [t, "talk", { f: 140, gain: 1.6 }]), [31.5, "win", { f: N(0), gain: 0.9 }], [34.5, "coin", { f: N(5), gain: 0.7 }], [36.85, "bonk", { gain: 0.6 }], [38.25, "coin", { f: N(3), gain: 0.8 }]],
  life: [...up(0.5, 3, 0.5, 3), [2.0, "boing", { f: N(2), gain: 0.8 }], [2.5, "bonk", { gain: 1 }], [2.85, "win", { f: N(0), gain: 0.8 }], [3.9, "tick", { gain: 1 }], [4.4, "tick", { gain: 1 }], [5, "zip", { f: 900, to: 260, dur: 0.45, gain: 1.3 }], [7.5, "coin", { f: N(5), gain: 1 }], ...up(8.9, 4, 0.5, 1, "coin", 0.6), ...up(10.75, 10, 0.125, 0, "pip", 0.6), [12, "win", { f: N(0), gain: 1 }], [13.4, "zip", { f: 900, to: 300, dur: 0.35, gain: 1 }],
    [14, "bonk", { gain: 0.9 }], [14.25, "boing", { f: N(2), gain: 0.7, pan: -0.4 }], [14.75, "boing", { f: N(4), gain: 0.7, pan: 0.4 }], ...[16.42, 16.92, 17.42, 17.67].map((t, i) => [t, "boing", { f: N(2 + i), gain: 0.8 }]), ...[18, 18.5, 19, 19.5].map((t, i) => [t, "boing", { f: N(i), gain: 0.8 }]), [18, "creak", { dur: 2, gain: 0.8 }], [20.2, "zip", { f: 260, to: 1000, dur: 0.6, gain: 1.3 }], [21, "win", { f: N(2), gain: 1 }], [21.5, "coin", { f: N(5), gain: 0.7 }],
    [23.4, "fall", { dur: 0.4, gain: 0.7 }], [24.5, "tick", { gain: 1 }], [24.7, "tick", { gain: 1 }], [26.4, "coin", { f: N(4), gain: 1 }], [27.5, "pip", { f: N(5), gain: 0.8 }], [28.3, "pip", { f: N(7), gain: 0.8 }], [29, "bonk", { gain: 0.9 }], ...[29.5, 29.75, 30, 30.25].map((t, i) => [t, "boing", { f: N(5 - i), gain: 0.5 - 0.08 * i }]), [31.5, "coin", { f: N(5), gain: 0.6 }]],
  snag: [[2, "coin", { f: N(5), gain: 0.9 }], ...[4.84, 5.34, 5.84].map((t, i) => [t, "boing", { f: N(3 + i), gain: 0.9 }]), ...[5, 5.5, 6].map((t, i) => [t, "coin", { f: N(5 + i), gain: 0.6 }]), [6.4, "zip", { f: 900, to: 220, dur: 0.5, gain: 1.4 }], ...[7, 9, 11].map((t) => [t, "bonk", { gain: 0.9 }]), ...[8.65, 10.65, 12.65].map((t, i) => [t, "boing", { f: N(2 + i), gain: 0.9 }]), ...[13, 13.5, 14, 14.5].map((t, i) => [t, "pip", { f: N(5 - i), gain: 0.9 }]),
    [15, "bonk", { gain: 0.6 }], [15.4, "pip", { f: N(1), gain: 0.6 }], [17, "fall", { dur: 0.4, gain: 0.9 }], ...[17.5, 17.62, 17.8, 17.9, 18.05, 18.15].map((t, i) => [t, "tick", { gain: 1, pan: (i % 2 ? 0.7 : -0.7) }]), [19, "bonk", { gain: 1 }], ...up(19.95, 12, 0.07, 0, "talk", 0.8), [20.86, "boing", { f: N(5), gain: 0.8 }], [21.36, "boing", { f: N(7), gain: 0.8 }], ...up(21.1, 6, 0.125, 3, "coin", 0.5), [22, "win", { f: N(2), gain: 1 }], [24.24, "zip", { f: 260, to: 900, dur: 0.5, gain: 1.2 }]],
  world: [[2.2, "boing", { f: N(2), gain: 0.8 }], [3, "coin", { f: N(5), gain: 0.8 }], [4, "bonk", { gain: 1 }], [4.02, "win", { f: N(0), gain: 0.7 }], [6, "bonk", { gain: 0.6, pan: -0.4 }], [6.6, "bonk", { gain: 0.6, pan: 0.4 }], [8, "creak", { dur: 0.5, gain: 1 }], [8.5, "bonk", { gain: 1.2 }], [8.52, "fall", { dur: 0.45, gain: 0.8 }], [11, "bonk", { gain: 1.2 }], [11.02, "pip", { f: N(-3), gain: 1 }], [12.6, "coin", { f: N(5), gain: 0.8 }], [15, "win", { f: N(0), gain: 1 }],
    [17, "coin", { f: N(3), gain: 0.8 }], [18, "coin", { f: N(5), gain: 0.8 }], [18.5, "zip", { f: 300, to: 800, dur: 0.4, gain: 1 }], [19, "coin", { f: N(7), gain: 0.9 }], [20, "fall", { dur: 0.35, gain: 0.6 }], [22.3, "boing", { f: N(2), gain: 0.8 }], [22.5, "coin", { f: N(5), gain: 1 }], [24, "win", { f: N(0), gain: 1 }], [25, "bonk", { gain: 0.8 }], [32.4, "coin", { f: N(3), gain: 0.5 }]],
};
export const PLAYFUL = Object.keys(SEEN);
/** The film's own cues, said by a game, and what is seen in it. */
export function playful(clip, cues) {
  let i = 0; const q = (SEEN[clip] ?? []).map(([at, kind, o]) => ({ at, kind, ...o }));
  for (const c of cues) {
    if (c.kind === "key") q.push({ at: c.at, kind: "talk", f: N([5, 7, 6, 5, 8, 6, 7, 5, 6][i++ % 9]), gain: 1.1 * (c.gain ?? 1), pan: c.pan });
    else if (c.kind === "pop") q.push({ at: c.at, kind: "pip", f: N(3 + ((i++ * 7) % 8)), gain: 0.3 * (c.gain ?? 1), pan: c.pan }); else if (c.kind === "tick") q.push(c);
    else if (c.kind === "thud") q.push({ at: c.at, kind: "bonk", gain: 0.5 * (c.gain ?? 1) }); else if (c.kind === "air" || c.kind === "whoosh") q.push({ at: c.at, kind: "zip", f: 320, to: 760, dur: Math.min(0.4, c.dur ?? 0.4), gain: 0.5 * (c.gain ?? 1) });
  }
  return q.sort((a, b) => a.at - b.at);
}
