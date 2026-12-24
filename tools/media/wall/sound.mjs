/**
 * The Wall films' sound, made here (no samples, no licensed music): soft keys under the typing, a felt note for each bot that
 * speaks (so a thread plays a small tune), dust for the dissolves, air for the zooms, a warm bed. Stereo, 48 kHz, one seeded
 * generator, so the same cues give the same track. render.mjs muxes it in.
 *
 *   render(cues, seconds) -> WAV Buffer     cues: [{ at, kind, gain?, f?, dur?, pan?, ... }]
 *
 * kinds: key space back | note pop tick | bed (chord: [f...], dur) | air (dur, up) | dust (dur) | riser (dur) | sub | thud | heart
 */
const SR = 48000, TAU = Math.PI * 2;
let seed = 11; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 * 2 - 1; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

class Mix {
  constructor(s) { this.n = Math.ceil(s * SR); this.dry = [new Float32Array(this.n), new Float32Array(this.n)]; this.wet = [new Float32Array(this.n), new Float32Array(this.n)]; }
  add(at, mono, gain, pan = 0, send = 0) { const i0 = Math.round(at * SR), l = Math.cos((pan + 1) * Math.PI / 4) * gain, r = Math.sin((pan + 1) * Math.PI / 4) * gain; for (let i = 0; i < mono.length; i++) { const j = i0 + i; if (j < 0 || j >= this.n) continue; const v = mono[i]; this.dry[0][j] += v * l; this.dry[1][j] += v * r; if (send) { this.wet[0][j] += v * l * send; this.wet[1][j] += v * r * send; } } }
}
const buf = (s) => new Float32Array(Math.max(1, Math.ceil(s * SR)));

/** Noise through a band: two one-pole filters (hi, lo in 0..1), under a fast attack and an exponential fall. */
function click(s, lo, hi, tau) { const o = buf(s); let a = 0, b = 0; for (let i = 0; i < o.length; i++) { const r = rnd(), t = i / SR; a += hi * (r - a); b += lo * (a - b); o[i] = (a - b) * Math.min(1, t / .0006) * Math.exp(-t / tau); } return o; }
function sine(f, s, a, tau, glide = 1) { const o = buf(s); let p = 0; for (let i = 0; i < o.length; i++) { const t = i / SR; p += TAU * f * (1 + (glide - 1) * Math.min(1, t / s)) / SR; o[i] = Math.sin(p) * Math.min(1, t / a) * Math.exp(-t / tau); } return o; }
/** A felt piano: a soft hammer and partials that fall faster the higher they are. */
function felt(f, s = 2.4) {
  const o = buf(s), P = [[1, 1, 1], [2.001, .42, .62], [3.004, .16, .42], [4.01, .07, .3], [5.02, .03, .22]]; let y = 0;
  for (const [m, g, d] of P) { let p = rnd() * .4; const tau = (s / 3.1) * d * Math.pow(330 / f, .35); for (let i = 0; i < o.length; i++) { const t = i / SR; p += TAU * f * m / SR; o[i] += Math.sin(p) * g * Math.min(1, t / .006) * Math.exp(-t / tau); } }
  for (let i = 0; i < SR * .03; i++) { y += .09 * (rnd() - y); o[i] += y * 1.1 * Math.exp(-i / SR / .008); }
  const tail = Math.min(o.length, SR * .1 | 0); for (let i = 0; i < tail; i++) o[o.length - 1 - i] *= i / tail; return o;
}
function pad(f, s, a, r, ph) { const o = buf(s), H = 6, p = Array.from({ length: H }, (_, h) => ph + h * 1.7); for (let i = 0; i < o.length; i++) { const t = i / SR, T = s - t, e = Math.min(1, t / a, T / r), env = e * e * (3 - 2 * e); let v = 0; for (let h = 0; h < H; h++) { p[h] += TAU * f * (h + 1) * (1 + .0013 * Math.sin(TAU * (.11 + h * .03) * t + ph)) / SR; v += Math.sin(p[h]) / Math.pow(h + 1, 1.9); } o[i] = v * env * (.85 + .15 * Math.sin(TAU * t / 5.3 + ph)); } return o; }
function air(s, up) { const o = buf(s); let a = 0, b = 0; for (let i = 0; i < o.length; i++) { const k = i / o.length, c = up ? .02 + .22 * k * k : .24 - .22 * Math.sqrt(k); a += c * (rnd() - a); b += .012 * (a - b); o[i] = (a - b) * Math.sin(Math.PI * Math.pow(k, up ? 1.7 : .55)) ** 2; } return o; }
function riser(s) { const o = buf(s); let a = 0, b = 0, p = 0; for (let i = 0; i < o.length; i++) { const k = i / o.length; a += (.015 + .3 * k * k) * (rnd() - a); b += .01 * (a - b); p += TAU * (98 * (1 + k)) / SR; o[i] = ((a - b) * .9 + Math.sin(p) * .14 * k) * k * k * (1 - Math.max(0, (k - .985) / .015)); } return o; }

const K = {
  key(m, c, g) { const v = 1 + rnd() * .12, p = (c.pan ?? 0) + rnd() * .22; m.add(c.at, click(.05, .22, .62, .0045 * v), .42 * g, p, .05); m.add(c.at, sine(235 * v, .07, .0008, .014, .8), .2 * g, p, .05); m.add(c.at + .052 + .012 * rnd(), click(.03, .3, .7, .0025), .07 * g, p); },
  space(m, c, g) { const v = 1 + rnd() * .06; m.add(c.at, click(.06, .1, .4, .007), .34 * g, 0, .05); m.add(c.at, sine(150 * v, .1, .001, .022, .75), .26 * g, 0, .05); },
  back(m, c, g) { const v = 1 + rnd() * .1; m.add(c.at, click(.04, .3, .8, .0035), .26 * g, .2 + rnd() * .1, .04); m.add(c.at, sine(330 * v, .05, .0008, .009, .7), .09 * g, .2, .04); },
  tick(m, c, g) { m.add(c.at, click(.02, .4, .9, .002), .3 * g, c.pan ?? 0, .1); m.add(c.at, sine(1900, .03, .0005, .006), .06 * g, c.pan ?? 0, .1); },
  /** A face arriving: a small round knock with a note in it. */
  pop(m, c, g) { const f = c.f ?? 440; m.add(c.at, sine(f * .5, .16, .002, .035, 1.5), .34 * g, c.pan ?? 0, .22); m.add(c.at, sine(f, .3, .002, .06), .12 * g, c.pan ?? 0, .4); m.add(c.at, click(.02, .2, .5, .003), .12 * g, c.pan ?? 0); },
  note(m, c, g) { m.add(c.at, felt(c.f ?? 440, c.dur ?? 2.6), .27 * g, c.pan ?? 0, c.send ?? .5); },
  bed(m, c, g) { const a = c.a ?? 1.4, r = c.r ?? 1.8; (c.chord ?? [110, 165, 220]).forEach((f, i) => { m.add(c.at, pad(f, c.dur ?? 6, a, r, i * 2.1), .028 * g, -.55, .35); m.add(c.at, pad(f * 1.0021, c.dur ?? 6, a, r, i * 2.1 + 1), .028 * g, .55, .35); }); },
  air(m, c, g) { m.add(c.at, air(c.dur ?? .7, c.up ?? true), .8 * g, c.pan ?? 0, .25); },
  /** Words coming apart: a hundred tiny grains, high and soft, and a breath under them. */
  dust(m, c, g) { const d = c.dur ?? .9, n = Math.round(95 * d); for (let i = 0; i < n; i++) { const k = (i + rnd() * .5 + .5) / n, w = Math.sin(Math.PI * clamp(k, 0, 1)); const up = c.up ?? 1, f = (1500 + 2600 * (up > 0 ? k : 1 - k)) * (1 + rnd() * .25); m.add(c.at + k * d, sine(f, .06, .002, .013), .02 * g * w, rnd() * .9, .7); } m.add(c.at, air(d * 1.1, up(c)), .34 * g, 0, .4); },
  riser(m, c, g) { m.add(c.at, riser(c.dur ?? 1.6), .8 * g, 0, .2); },
  sub(m, c, g) { m.add(c.at, sine(c.f ?? 52, 1.5, .004, .34, .72), .85 * g); m.add(c.at, sine(118, .4, .002, .09, .7), .4 * g, 0, .15); m.add(c.at, click(.03, .1, .4, .006), .25 * g, 0, .2); },
  thud(m, c, g) { m.add(c.at, sine(84, .3, .002, .06, .7), .6 * g, 0, .1); m.add(c.at, click(.05, .06, .25, .012), .4 * g, 0, .15); },
  heart(m, c, g) { for (const [d, k] of [[0, 1], [.21, .6]]) { m.add(c.at + d, sine(56, .34, .006, .08, .8), .8 * g * k); m.add(c.at + d, sine(128, .16, .004, .035, .85), .35 * g * k); } },
};
const up = (c) => (c.up ?? 1) > 0;

/** A small plate: four damped combs and two allpasses a side, the sides out of step. */
function reverb(x, side) {
  const D = side ? [1687, 1801, 2053, 2251] : [1613, 1867, 1999, 2203], out = new Float32Array(x.length);
  for (const d of D) { const b = new Float32Array(d); let p = 0, lp = 0; for (let i = 0; i < x.length; i++) { const y = b[p]; lp += .42 * (y - lp); b[p] = x[i] + lp * .83; out[i] += y * .25; p = (p + 1) % d; } }
  for (const [d, g] of side ? [[241, .6], [83, .6]] : [[227, .6], [89, .6]]) { const b = new Float32Array(d); let p = 0; for (let i = 0; i < x.length; i++) { const y = b[p], v = out[i] + y * g; b[p] = v; out[i] = y - v * g; p = (p + 1) % d; } }
  return out;
}

export function render(cues, seconds, o = {}) {
  seed = 11; const m = new Mix(seconds);
  for (const c of cues) { const k = K[c.kind]; if (!k) throw new Error(`sound: no kind "${c.kind}"`); k(m, c, c.gain ?? 1); }
  const n = m.n, L = m.dry[0], R = m.dry[1], rl = reverb(m.wet[0], 0), rr = reverb(m.wet[1], 1);
  // A loop's tail is folded back to its start, so the join is not heard.
  let hl = 0, hr = 0, peak = 0; const fade = Math.round((o.loop ? .012 : .3) * SR);
  for (let i = 0; i < n; i++) { let l = L[i] + rl[i] * .9, r = R[i] + rr[i] * .9; hl += .0022 * (l - hl); hr += .0022 * (r - hr); l -= hl; r -= hr; const e = i > n - fade ? (n - i) / fade : 1; L[i] = Math.tanh(l * 1.05) * e; R[i] = Math.tanh(r * 1.05) * e; peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i])); }
  const g = peak > 0 ? Math.min(3.2, .89 / peak) : 1, b = Buffer.alloc(44 + n * 4);
  b.write("RIFF", 0); b.writeUInt32LE(36 + n * 4, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) { b.writeInt16LE(Math.round(clamp(L[i] * g, -1, 1) * 32767), 44 + i * 4); b.writeInt16LE(Math.round(clamp(R[i] * g, -1, 1) * 32767), 46 + i * 4); }
  return b;
}
