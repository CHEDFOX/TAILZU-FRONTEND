"""BRICK. The Wall is a wall, and its bricks are what somebody said. Whoever says something rides their brick down and stamps the lines out of it; somebody
answers, somebody throws a heart, two will not let each other have the last word, and the wall goes up. Then a hand comes, as big as a house, with a brick of
its own, and everybody stops. The wall does not take it. Not even the second time. But there was somebody behind the brick, very small, and grey; they stamp
on it three times, and it is red, and so are they, and that one fits. From further off somebody sits with their hands behind their head, and looks.
144 beats a minute, 24 pictures a second: a beat is ten pictures, and forty-four of them go round.
    python brick.py <out dir> <first> <last> [--pct 100] [--spp 10] [--threads 4] [--step 1]"""
import sys, os, time; sys.dont_write_bytecode = True; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)
from kit import *; import flesh
PER, BEATS = 10, 44; ONE = (1, 1, 1); NO = (0, 0, 0)
opt = dict(zip(sys.argv[4::2], sys.argv[5::2])); out, f0, f1 = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
SHOTS = [(0, 80), (80, 120), (120, 160), (160, 240), (240, 320), (320, 400), (400, 440)]
W3 = (1.7, 2.3, 2.9)

# ------------------------------------------------------------------ what happens to everything when something lands
class Hits:
    def __init__(s): s.L = []
    def add(s, b, x, z, a=1.0): s.L.append((b, x, z, a))
    def lift(s, x, z, b, reach=3.2):  # a brick next to it jumps a little, and later the further it is
        v = 0
        for t, u, w, a in s.L:
            if -0.01 <= b - t < 2.2: d = math.hypot(x - u, z - w); q = b - t - d * 0.045; v += 0.13 * a * math.exp(-d / reach) * math.exp(-q * 5) * math.sin(q * 11) if q > 0 else 0
        return v
    def shake(s, b, k=1.0):
        v = np.zeros(3)
        for t, _, _, a in s.L:
            if 0 <= b - t < 1.5: q = b - t; v += k * a * math.exp(-q * 5.5) * np.array((math.sin(q * 37 + t), 0.3 * math.sin(q * 29), math.cos(q * 31 + 2 * t)))
        return v
fall = lambda b, t, h=34.0, d=0.55: 0 if b >= t else h * min(t - b, d) ** 2 + (60 if t - b > d else 0)
def slam(S, H, t, x, z, w, col, lines=(), stamps=(), amp=1.0, dust=True, h=34.0, d=0.55, bare=None):
    """A brick that comes down at t. lines: how long; stamps: when each comes out."""
    H.add(t, x, z, amp); on = lambda b: ONE if b > t - d - 0.01 else NO; dz = lambda b: fall(b, t, h, d) if t - b <= d else h * d * d
    if stamps: S.put(brick(S, w), lambda b: ((x, 0, z + 0.5 + dz(b) + (H.lift(x, z, b) if b > t else 0)), (0, 0, 0), on(b)), col, flat=True)
    else: S.put(brick(S, w, lines), lambda b: ((x, 0, z + 0.5 + dz(b) + (H.lift(x, z, b) if b > t else 0)), (0, 0, 0), on(b)), col, flat=True)
    for i, (L, s) in enumerate(zip(lines, stamps)): S.put(line(S, max(0.2, (w - GAP - 0.95) * L)), lambda b, i=i, s=s: ((x - (w - GAP) / 2 + 0.68, lerp(-0.30, -0.42, back(pr(b, s, 0.22), 4)), z + 0.74 - i * 0.22 + H.lift(x, z, b)), (0, 0, 0), ONE if b > s else (0.001, 0.001, 0.001)), None, flat=True)
    if dust: puff(S, t, x, z, w, amp, col)
def puff(S, t, x, z, w, amp=1.0, col=CREAM, n=10, y=-0.45):
    me = S.once("puff", lambda: mesh("puff", *ball(1, 18), [mat("dust", lin("#8D867C"), 1.0, 0.5, 2.5, 0.0)])); chip = S.once("chip", lambda: mesh("chip", *box(1, 0.8, 0.6, 0.15, 2), [paint()]))
    for i in range(n):
        q = i * 3.7 + t * 11 + x; e = -1 if i % 2 else 1; u = hsh(q); r = (0.035 + 0.075 * hsh(q + 1)) * amp ** 0.6; vx, vy, vz = e * (0.5 + 1.5 * u) * amp, -(1.0 + 1.6 * hsh(q + 2)) * amp, (0.25 + 0.5 * hsh(q + 3)) * amp
        def f(b, e=e, u=u, r=r, vx=vx, vy=vy, vz=vz): k = pr(b, t, 0.7); g = eo(k); s = r * math.sin(PI * min(1, k * 1.0) ** 0.45) if 0 < k < 1 else 0; return (x + e * w * (0.15 + 0.35 * u) + vx * g, y + vy * g, z + 0.04 + vz * g), (0, 0, 0), (s, s, s * 0.9)
        S.put(me, f)
    for i in range(int(5 * amp) + 2):
        q = i * 5.3 + t * 7 + z; vx, vy, vz = (hsh(q) - 0.5) * 5 * amp, -1 - 2.6 * hsh(q + 1), 2.5 + 3 * hsh(q + 2); s0 = 0.05 + 0.06 * hsh(q + 3); x0 = x + (hsh(q + 4) - 0.5) * w
        def g(b, vx=vx, vy=vy, vz=vz, s0=s0, x0=x0, q=q): u = b - t; s = s0 if 0 < u < 1.8 else 0; u = clamp(u, 0, 1.8); return (x0 + vx * u, y + vy * u, z + vz * u - 5.2 * u * u), (9 * u * hsh(q), 8 * u, 5 * u), (s, s, s)
        S.put(chip, g, col)
def hearts(S, H, t, d, a, z, col, s=1.0, spin=1):  # thrown at t - d from a, sticks at t
    H.add(t, z[0], z[1], 0.25); rr = (hsh(t * 9.1 + z[0]) - 0.5) * 0.7
    def f(b):
        k = pr(b, t - d, d); j = k; p = (lerp(a[0], z[0], j), lerp(a[1], -0.50, j) - 1.1 * math.sin(PI * j), lerp(a[2], z[1], j) + 1.3 * math.sin(PI * j)); hit = 0.45 * math.exp(-(b - t) * 6) * math.cos((b - t) * 16) if b > t else 0; q = s * (min(1, k * 5) if k > 0 else 0); return (p[0], p[1], p[2] + (H.lift(z[0], z[1], b) if b > t else 0)), (0, rr, spin * TAU * (1 - j)), (q * (1 + hit), q * (1 - hit * 0.6), q * (1 + hit))
    S.put(heart(S), f, col)
def act(H, P, stamps=(), arms=None, look=None, yaw=None, more=None, idle=0.05, ride=None, hop=1.0):
    """P: [(beat, x, y, z)], where they are from then on; they jump, and land on the beat. ride = (t, h, d): they came down with their brick."""
    def f(b):
        i = max([k for k, p in enumerate(P) if p[0] <= b] or [0]); x, y, z = P[i][1:4]; air = 0; land = P[i][0] if i or ride else -9
        if i + 1 < len(P):
            n = P[i + 1]; d = min(0.48, n[0] - P[i][0]); k = pr(b, n[0] - d, d)
            if k > 0: x, y, z = lerp(x, n[1], k), lerp(y, n[2], k), lerp(z, n[3], k) + 4 * hop * k * (1 - k) + 0.0; air = math.sin(PI * k)
        for s in stamps:
            k = pr(b, s - 0.46, 0.46)
            if 0 < k < 1: z += 4 * 0.75 * k * (1 - k); air = max(air, math.sin(PI * k))
            if s <= b: land = max(land, s)
        sq = 0.34 * math.exp(-(b - land) * 6.5) * math.cos((b - land) * 9) if b >= land else 0; sq += idle * (0.5 + 0.5 * math.cos(b * TAU)) - 0.10 * air
        if ride and b < ride[0]: z += fall(b, *ride) if ride[0] - b <= ride[2] else ride[1] * ride[2] ** 2; air = 1
        if air < 0.01: z += H.lift(x, z - 1, b)
        A = arms(b) if arms else (0.3 + 1.7 * air, 0.3 + 1.7 * air); r = dict(x=x, y=y, z=z, sq=sq, arms=tuple(max(u, 1.9 * air) for u in A), look=look(b) if look else (0, 0.1), yaw=yaw(b) if yaw else 0, wag=0.9 * math.exp(-max(0, b - land) * 3) * math.sin((b - land) * 14) if b > land else 0.25 * math.sin(b * TAU), on=1)
        if ride and ride[0] - b > ride[2]: r["on"] = 0
        if more: r.update(more(b))
        return r
    return f

# ------------------------------------------------------------------ the wall, as far as it goes
def row(r, X, gap=None, niche=0.0):  # [(x, w, colour, seed, whether nobody has laid a brick there)]
    def run(x, end, e, base):
        R, i = [], 0
        while (end - x) * e > 0: s = r * 31.7 + i * 7.3 + base; hole = niche and i > (0 if gap else -1) and hsh(s + 9) < niche; w = 1.15 if hole else W3[int(hsh(s) * 3)]; R.append((x + e * w / 2, w, ALL[int(hsh(s + 3) * 6)], s, bool(hole))); x += e * w; i += 1
        return R
    return run(gap[0], -X, -1, 5.1) + run(gap[1], X, 1, 77.7) if gap else run(-X + (hsh(r * 3.3) - 0.5) * 1.6, X, 1, 0)
def wall(S, H, rows, X, y=0.0, gap=None, niche=0.0, k=1.0):
    for r in rows:
        for x, w, col, s, hole in row(r, X, gap if gap and gap[2] == r else None, niche):
            if y: col = mix(col, (0.012, 0.016, 0.03, 1), 0.74 if y < 9 else 0.86)
            if hole: S.put(tiny(S), lambda b, x=x, r=r, s=s: ((x, y + 0.05, r + 0.02 + 0.10 * abs(math.sin((b + hsh(s)) * PI))), (0, 0, 0.5 * math.sin(s)), (0.8, 0.8, 0.8)), col); continue
            S.put(brick(S, round(w, 1), LN[int(hsh(s + 5) * 4)], y >= 9, y > 0), (lambda b, x=x, r=r: ((x, y, r + 0.5 + H.lift(x, r, b)), (0, 0, 0), (k, k, k))) if H else None, col, loc=(x, y, r + 0.5), flat=True)
LN = ([0.95, 0.6], [0.7, 0.95, 0.4], [0.9], [0.55, 0.85])
def room(S, y=40, col="#2B3242", key=(-7, -8, 11), to=(0, 0, 0), p=5200, rim=3600, front=190, size=2.6):
    S.put(mesh("back", [(-400, y, -300), (400, y, -300), (400, y, 400), (-400, y, 400)], [(0, 1, 2, 3)], [mat("back", lin(col), 0.95, var=0.25, bump=0.1, grain=0.2)]))
    lamp(S, key, to, size, p, (1, 0.84, 0.66)); lamp(S, (8.5, 3.6, 8.5), (to[0], to[1], to[2] + 0.5), 6, rim, (0.42, 0.60, 1)); lamp(S, (4, -16, -2), to, 9, front, (0.78, 0.84, 1))
def camera(S, H, at, to, lens=38, f=0.16, focus=None, roll=None, shake=0.05):
    sc = bpy.context.scene; c = bpy.data.cameras.new("c"); o = bpy.data.objects.new("cam", c); S.col.objects.link(o); sc.camera = o; c.lens = lens; c.sensor_fit = "VERTICAL"; c.sensor_height = 36; c.clip_end = 3000; c.clip_start = 0.05; memo = [None]
    def m(b): v = H.shake(b, shake); a = Vector(at(b)) + Vector(v); e = look(o, a, Vector(to(b)) + Vector(v * 0.4), roll(b) if roll else 0).to_euler("XYZ", memo[0]) if memo[0] else look(o, a, to(b), 0).to_euler(); memo[0] = e; return tuple(a), tuple(e), ONE
    S.things.append((o, m)); c.dof.use_dof = True; c.dof.aperture_fstop = f; e = bpy.data.objects.new("focus", None); S.col.objects.link(e); S.things.append((e, lambda b: (tuple((focus or to)(b)), (0, 0, 0), ONE))); c.dof.focus_object = e; return o

# ================================================================== 1. somebody says something, and somebody answers
def shot1(S):
    H = Hits(); wall(S, H, range(-7, 0), 6.5); wall(S, None, range(-9, 1), 9, 5.5); wall(S, None, range(-9, 15), 15, 13)
    slam(S, H, 0, -0.25, 0, 2.9, BLUE, [0.95, 0.75, 0.4], [0.5, 1.0, 1.5], 1.5); bot(S, BLUE, act(H, [(-1, -0.6, 0, 1), (0, -0.6, 0, 1), (3, -1.35, 0, 1), (6, -0.15, 0, 2)], [0.5, 1, 1.5, 4, 7.5], ride=(0, 34, 0.55), look=lambda b: (0.2 + 0.7 * pr(b, 2.4, 0.3), 0.1 + 0.6 * pr(b, 2.4, 0.3))))
    slam(S, H, 1, 2.35, 0, 2.3, GOLD, [0.8, 0.95], [2.0, 2.5]); bot(S, GOLD, act(H, [(-1, 2.2, 0, 1), (1, 2.2, 0, 1), (6.5, 2.75, 0, 1)], [2, 2.5, 5], ride=(1, 34, 0.55), look=lambda b: (-0.7, 0.2), yaw=lambda b: -0.4))
    slam(S, H, 2, -2.85, 0, 2.3, PINK, [0.9, 0.5], [3.5, 4.0]); bot(S, PINK, act(H, [(-1, -2.4, 0, 1), (2, -2.4, 0, 1)], [3.5, 4, 5.5, 6.5], ride=(2, 34, 0.55), look=lambda b: (0.8, 0.4), yaw=lambda b: 0.4))
    slam(S, H, 3, 0.55, 1, 2.3, GREEN, [0.6, 0.95, 0.75], [4.5, 5.0, 5.5], 1.3); bot(S, GREEN, act(H, [(-1, 0.6, 0, 2), (3, 0.6, 0, 2), (7, 1.1, 0, 2)], [4.5, 5, 5.5], ride=(3, 34, 0.55), look=lambda b: (-0.3, -0.3 + 0.6 * pr(b, 5.6, 0.4))))
    slam(S, H, 6, -1.75, 1, 1.7, LILAC, [0.95, 0.6], [6.5, 7.0], 1.2); bot(S, LILAC, act(H, [(-1, -1.75, 0, 2), (6, -1.75, 0, 2)], [6.5, 7], ride=(6, 34, 0.55), look=lambda b: (0.7, 0.1)))
    slam(S, H, 7, 0.35, 2, 2.9, TEAL, [0.9, 0.5], [7.5, 7.9], 1.4) if 0 else None
    for t, a, z, c, s in ((5.0, (2.6, -0.3, 1.6), (0.75, 0.22), GOLD, 0.85), (5.5, (-2.5, -0.3, 1.6), (-0.35, 0.20), PINK, 0.8), (6.5, (-2.5, -0.3, 1.6), (0.30, 0.30), PINK, 0.7), (7.0, (2.8, -0.3, 1.6), (1.35, 1.24), GOLD, 0.85), (7.5, (-0.1, -0.4, 2.7), (0.95, 1.20), BLUE, 0.7)): hearts(S, H, t, 0.55, a, z, c, s)
    room(S, p=7400, rim=4200, front=260); at = lambda b: track(b, [(0, (-1.9, -5.3, 0.3)), (3, (-0.9, -7.0, 0.9), eo), (5.6, (1.7, -6.6, 1.8), smooth), (8, (0.5, -5.0, 2.1), ei)]); to = lambda b: track(b, [(0, (-0.35, 0, 1.0)), (3, (0.0, 0, 1.15), eo), (5.6, (0.1, 0, 1.6), smooth), (8, (0.1, 0, 1.95), ei)])
    camera(S, H, at, to, 28, 0.20, lambda b: track(b, [(0, (-0.4, -0.5, 1.2)), (2.6, (-0.4, -0.5, 1.2)), (3.2, (0.5, -0.5, 1.8)), (8, (0.5, -0.5, 2.0))]), lambda b: track(b, [(0, -0.06), (3, 0.0), (8, 0.05)]), 0.07); setup(fog=(7, 40), air=AIR, **Q)

# ================================================================== 2. and neither of them will let the other have the last word
def shot2(S):
    H = Hits(); wall(S, H, range(-6, 0), 6.5); wall(S, None, range(-6, 16), 9, 6.5); wall(S, None, range(-6, 24), 14, 14); T = [8, 8.5, 9, 9.5, 10, 10.25, 10.5, 10.75, 11, 11.25, 11.5, 11.75]
    for i, t in enumerate(T): # each brick is shot in under four feet that are in the air
        e = -1 if i % 2 == 0 else 1; col = BLUE if e < 0 else GOLD; d = min(0.42, 0.25 if i > 4 else 0.42); H.add(t, 0, i, 1.0); tw = (hsh(i * 2.1) - 0.5) * 0.16; ox = (hsh(i * 5.7) - 0.5) * 0.35
        S.put(brick(S, 2.3, LN[(i * 3) % 4]), lambda b, e=e, t=t, i=i, d=d, tw=tw, ox=ox: ((e * 9 * (1 - ei(pr(b, t - d, d))) + ox, 0, i + 0.5 + H.lift(0, i, b)), (0, 0, tw + e * 0.5 * (1 - pr(b, t - d, d))), ONE if b > t - d else NO), col, flat=True); puff(S, t, e * -0.6, i, 1.2, 1.0, col, 10)
    P = lambda x: [(-1, x, 0, 0)] + [(t, x, 0, i + 1) for i, t in enumerate(T)]; shout = lambda e: (lambda b: (1.2 + 0.7 * math.sin(b * 13 + e), 1.2 + 0.7 * math.sin(b * 11 + 2 * e)))
    bot(S, BLUE, act(H, P(-0.55), arms=shout(0), look=lambda b: (0.9, 0), yaw=lambda b: 0.75, hop=0.35, more=lambda b: dict(lean=0.14 + 0.1 * math.sin(b * 14)))); bot(S, GOLD, act(H, P(0.55), arms=shout(1), look=lambda b: (-0.9, 0), yaw=lambda b: -0.75, hop=0.35, more=lambda b: dict(lean=-0.14 + 0.1 * math.sin(b * 14 + 2))))
    zt = lambda b: track(b, [(8, 1.0), (10, 5.2, lambda k: k), (12, 12.6, lambda k: k)]); room(S, to=(0, 0, 6), key=(-8, -9, 19), p=15000, rim=3800, front=600, size=3); an = lambda b: lerp(-0.75, 0.65, smooth(pr(b, 8, 4)))
    camera(S, H, lambda b: (7.2 * math.sin(an(b)), -7.2 * math.cos(an(b)), zt(b) - 0.9), lambda b: (0, 0, zt(b) + 0.55), 36, 0.30, lambda b: (0, -0.3, zt(b) + 0.8), lambda b: 0.10 * math.sin(b * 1.5), 0.05); setup(fog=(8, 42), air=AIR, **Q)

# ================================================================== 3. so it goes up
def shot3(S):
    H = Hits(); n = 24; top = lambda b: n * pr(b, 11.6, 4.4) ** 1.25; when = lambda r, k: 11.6 + 4.4 * ((r + k) / n) ** 0.8; wall(S, None, range(-6, 40), 12, 7.5); wall(S, None, range(-6, 50), 18, 16)
    for r in range(-8, n):
        for x, w, col, s, hole in row(r + 200, 5.6, None, 0.16):
            t = when(r, hsh(s + 1)) if r >= 0 else -9
            if hole: S.put(tiny(S), lambda b, x=x, r=r, s=s, t=t: ((x, 0.0, r + 0.02 + (fall(b, t, 26, 0.7) if t - b < 0.7 else 13) + 0.12 * abs(math.sin((b + hsh(s)) * PI))), (0, 0, 0.6 * math.sin(s)), (0.8,) * 3 if b > t - 0.7 else NO), col); continue
            e = 1 if x > 0 else -1; S.put(brick(S, round(w, 1), LN[int(hsh(s + 5) * 4)]), lambda b, x=x, r=r, t=t, e=e, s=s: ((x + e * 1.5 * (1 - pr(b, t - 0.7, 0.7)), -3.4 * (1 - eio(pr(b, t - 0.7, 0.7))), r + 0.5 + (fall(b, t, 14, 0.7) if t - b < 0.7 else 7)), (1.6 * (1 - pr(b, t - 0.7, 0.7)), 0.9 * e * (1 - pr(b, t - 0.7, 0.7)), 0), ONE if b > t - 0.7 else NO), col, flat=True)
            if r >= 0 and hsh(s + 7) < 0.22: puff(S, t, x, r, w, 1.1, col, 8)
            if r >= 0 and hsh(s + 11) < 0.18: hearts(S, H, t + 0.55, 0.5, (x + 1.5, -1.5, r - 1.0), (x + w * 0.22, r + 0.33), ALL[int(hsh(s + 13) * 6)], 0.85)
    for i in range(4): H.add(12 + i, 0, 0, 1.0)
    z = lambda b: top(b) + track(b, [(12, 0.4), (14, 0.2), (16, 0.6)]); an = lambda b: lerp(0.55, -0.35, smooth(pr(b, 12, 4))); S.things.append((lamp(S, (-7, -9, 13), (0, 0, 0), 3, 6400, (1, 0.84, 0.66)), lambda b: ((-7, -9, z(b) + 11), tuple((Vector((0, 0, z(b))) - Vector((-7, -9, z(b) + 11))).to_track_quat("-Z", "Y").to_euler()), ONE)))
    S.things.append((lamp(S, (8, 3.6, 9), (0, 0, 0), 6, 4200, (0.42, 0.60, 1)), lambda b: ((8, 3.6, z(b) + 7), tuple((Vector((0, 0, z(b))) - Vector((8, 3.6, z(b) + 7))).to_track_quat("-Z", "Y").to_euler()), ONE))); S.things.append((lamp(S, (4, -16, -2), (0, 0, 0), 9, 260, (0.78, 0.84, 1)), lambda b: ((4, -16, z(b) - 3), tuple((Vector((0, 0, z(b))) - Vector((4, -16, z(b) - 3))).to_track_quat("-Z", "Y").to_euler()), ONE)))
    S.put(mesh("back", [(-400, 40, -300), (400, 40, -300), (400, 40, 400), (-400, 40, 400)], [(0, 1, 2, 3)], [mat("back", lin("#2B3242"), 0.95, var=0.25, bump=0.1, grain=0.2)]))
    camera(S, H, lambda b: (9.5 * math.sin(an(b)), -9.5 * math.cos(an(b)), z(b) - 3.4), lambda b: (0, 0, z(b) + 0.8), 30, 0.45, lambda b: (0, -0.5, z(b)), lambda b: track(b, [(12, 0.16), (16, -0.04)]), 0.05); setup(fog=(9, 46), air=AIR, **Q)

# ================================================================== 4. a hand. 5. and who was in it
CROWD = [(-1.85, BLUE, 0.3), (-2.75, PINK, 0.6), (-3.7, TEAL, 0.5), (1.9, GOLD, -0.4), (2.8, GREEN, -0.5), (3.75, LILAC, -0.6)]
HANDY = [(15.4, (15, 13)), (16.9, (0.5, 2.9), eo), (17.3, (0, 2.6)), (17.62, (0, 2.9)), (18, (0, 0.5), ei), (18.5, (0, 0.5)), (18.62, (0.15, 1.9), eo), (18.9, (0.4, 2.5)), (19.2, (0, 2.5)), (19.6, (0, 0.5), ei), (20.0, (0, 0.5)), (20.12, (0.15, 2.0), eo), (20.5, (0.05, 2.55)), (22.6, (0, 2.55))]
LEAP = lambda b: track(b, [(22.6, 2.55), (22.8, 2.35), (23.35, 5.6, eo), (23.55, 5.65), (24, 0.5, ei)])
RISE = [[(25, -1.9, 2), (26.5, -1.8, 3), (28, -1.9, 4), (29, -1.3, 5), (30.5, -0.7, 6)], [(25, -2.75, 2), (26.5, -2.65, 3), (28, -3.1, 4), (30, -3.2, 5), (31, -2.4, 6)], [(26, -4.0, 2), (27.5, -4.2, 3)], [(25.5, 1.95, 2), (27, 1.9, 3), (28.5, 1.9, 4), (29.5, 1.4, 5), (30.5, 0.9, 6)], [(25.5, 2.8, 2), (27, 2.75, 3), (28.5, 3.1, 4), (30.25, 3.3, 5), (31.25, 2.6, 6)], [(26.25, 4.05, 2), (27.75, 4.3, 3)]]
def stage45(S, H, seen):
    wall(S, H, range(-9, 1), 8.5, 0, (-1.15, 1.15, 0)); wall(S, None, range(-9, 3), 11, 6); wall(S, None, range(-9, 18), 16, 14); H.add(18.45, 0, 0, 1.3); H.add(19.95, 0, 0, 1.6); H.add(18, 0, 0, 0.9); H.add(19.6, 0, 0, 1.0); H.add(24, 0, 0, 3.0)
    spin = lambda b: TAU * eio(pr(b, 22.9, 1.0)); red = lambda b: track(b, [(21.5, BLANK), (21.6, lin("#8A4638")), (22, lin("#8A4638")), (22.1, lin("#BC3F24")), (22.5, lin("#BC3F24")), (22.6, RED)])
    def bz(b): x, z = track(b, HANDY); jig = 0.05 * math.sin(b * 40) * (1 if 18 < b < 18.5 or 19.6 < b < 20 else 0); return (x + jig, z) if b < 22.6 else (0, LEAP(b) + (H.lift(0, 0, b) if b > 24 else 0))
    tilt = lambda b: 0.10 * math.sin((b - 18.6) * 9) * math.exp(-(b - 18.6) * 2) * (18.6 < b < 19.6) + 0.12 * math.sin((b - 20.1) * 9) * math.exp(-(b - 20.1) * 2) * (20.1 < b < 21.5) - sum(0.05 * math.exp(-(b - s) * 6) for s in (21.5, 22, 22.5) if b > s)
    S.put(brick(S, 2.3), lambda b: ((bz(b)[0], -0.0, bz(b)[1]), (0, tilt(b) + spin(b), 0), ONE, red(b)), BLANK, flat=True)
    for i, (L, s) in enumerate(zip([0.8, 0.95, 0.55], (21.5, 22, 22.5))):
        ln = line(S, 1.3 * L)
        def f(b, i=i, s=s): x, z = bz(b); a = tilt(b) + spin(b); u, v = -1.125 + 0.68, 0.24 - 0.22 * i; return (x + u * math.cos(a) + v * math.sin(a), lerp(-0.30, -0.42, back(pr(b, s, 0.22), 4)), z - u * math.sin(a) + v * math.cos(a)), (0, a, 0), ONE if b > s else (0.001,) * 3
        S.put(ln, f, None, flat=True)
    def me(b): # behind the brick, then on it
        x, z = bz(b); up = eio(pr(b, 20.55, 0.45)); over = eio(pr(b, 21.0, 0.3)); st = 0; air = 0; land = -9
        for s in (21.5, 22, 22.5):
            k = pr(b, s - 0.42, 0.42); st += 3.0 * k * (1 - k) if 0 < k < 1 else 0; air = max(air, math.sin(PI * k)); land = s if b >= s else land
        if b >= 24: land = 24
        if b > 24.05:
            for s in (25, 26, 27, 28, 29, 30, 31): k = pr(b, s - 0.5, 0.5); st += 3.6 * k * (1 - k) if 0 < k < 1 else 0; air = max(air, math.sin(PI * k)); land = s if b >= s else land
        a = spin(b); r = 0.5; fly = 22.7 < b < 24; return dict(x=x - 0.25 + 0.25 * pr(b, 22.6, 0.4) + (r + 0.02) * math.sin(a), y=lerp(0.62, 0.0, over), z=z + (r + 0.0) * math.cos(a) + lerp(-1.32, -0.62, up) * (1 - over) + st, lean=a + tilt(b) * 0.7, col=red(b), arms=(1.9, 1.9) if fly or air > 0.05 else ((1.2, 1.2) if b < 21.1 else (0.5, 0.5)), sq=0.36 * math.exp(-(b - land) * 6.5) * math.cos((b - land) * 9) - 0.1 * air if b >= land else -0.1 * air, look=track(b, [(20.9, (0, 0)), (21.0, (-0.9, 0.2)), (21.15, (-0.9, 0.2)), (21.25, (0.8, 0.5)), (21.35, (0, 0))]), lid=0.1 if any(0 < b - s < 0.12 for s in (20.95, 21.2)) else 1, on=1 if b > 20.4 or seen else 0, wag=0.8 * math.sin(b * 15) * math.exp(-max(0, b - max(land, 20.9)) * 3))
    bot(S, BLANK, me)
    for i, (x, col, yw) in enumerate(CROWD): # they stop, they look, and they say no with their feet
        st = [18.45 + 0.0 * i, 19.95]; cheer = [24.6 + 0.5 * k + 0.08 * (i % 3) for k in range(0, 15)]
        def lk(b, x=x, i=i): u = track(b, [(16.3 + 0.07 * i, (0, 0.1)), (16.5 + 0.07 * i, (0.75, 1.0)), (17.4, (0.9 if x < 0 else -0.3, 0.9)), (18, (0.8 if x < 0 else -0.8, 0)), (18.7, (0.8 if x < 0 else -0.8, 0)), (18.9, (0.8 if x < 0 else -0.8, 0.8)), (23.2, (0.8 if x < 0 else -0.8, 0.8)), (23.5, (0.6 if x < 0 else -0.6, 1.3)), (24, (0.8 if x < 0 else -0.8, 0))]); return u
        up = [(t, u, 0, z) for t, u, z in RISE[i]] if seen else []; cheer = [c for c in cheer if all(abs(c - p[0]) > 0.45 for p in up)]; a = act(H, [(-1, x, 0, 1), (16.2 + 0.05 * i, x, 0, 1)] + up, st + cheer, look=lk, yaw=lambda b, yw=yw: yw, idle=0.0, arms=lambda b, i=i: (0.25, 0.25) if b < 18.6 else ((1.0, 1.0) if 18.6 < b < 19.0 or 20.1 < b < 20.5 else (0.25, 0.25))); bot(S, col, a)
    return H
def shot4(S):
    H = Hits(); stage45(S, H, 0); hx = lambda b: track(b, HANDY) if b < 22.6 else (track(b, [(22.6, 0.0), (22.75, 0.5), (23.6, 17, ei)]), 2.55 + 5 * ei(pr(b, 22.75, 0.9)))
    grip = lambda b: 0.0 if b < 22.6 else -0.35 * eo(pr(b, 22.6, 0.15))
    for n, m in flesh.hand(): S.put(m, lambda b: ((hx(b)[0], grip(b), hx(b)[1]), (0, 0.03 * math.sin(b * 2.1) - 0.10 * math.exp(-(b - 18.5) * 3) * (b > 18.5) - 0.12 * math.exp(-(b - 20) * 3) * (b > 20), 0), ONE))
    room(S, key=(-6, -10, 13), p=8200, rim=5200, front=300, size=2.2); camera(S, H, lambda b: track(b, [(16, (-1.6, -10.5, 0.2)), (18, (-0.8, -11.0, 1.6), smooth), (20.3, (-0.7, -9.6, 2.1), smooth), (21.0, (-0.6, -7.6, 3.0), smooth), (22.6, (-0.5, -6.9, 3.2), lambda k: k), (24, (-0.4, -10.4, 1.5), smooth)]), lambda b: track(b, [(16, (0, 0, 2.6)), (18, (0.5, 0, 2.0), smooth), (20.3, (0.3, 0, 2.6), smooth), (21, (0.05, 0, 3.2), smooth), (22.6, (0, 0, 3.3), lambda k: k), (23.4, (0, 0, 4.0), smooth), (24, (0, 0, 1.6), ei)]), 34, 0.24, lambda b: track(b, [(16, (-1.5, -0.3, 1.6)), (17, (0, -0.4, 2.5)), (24, (0, -0.4, 2.5))]), lambda b: track(b, [(16, 0.05), (18, 0), (24, 0)]), 0.055); setup(fog=(12, 50), air=AIR, **Q)
def shot5(S):
    H = Hits(); stage45(S, H, 1); puff(S, 24, 0, 0, 2.3, 2.6, RED, 44); puff(S, 24, 0, 1, 2.6, 1.6, CREAM, 20)
    for i, (t, x, z, w, c) in enumerate([(25.0, -1.95, 1, 2.3, BLUE), (25.5, 2.05, 1, 2.3, GOLD), (26, -4.0, 1, 1.7, TEAL), (26.25, 4.05, 1, 1.7, GREEN), (26.5, -1.9, 2, 2.3, PINK), (27, 1.95, 2, 2.3, LILAC), (27.5, -3.9, 2, 1.7, GOLD), (27.75, 3.9, 2, 1.7, BLUE), (28, -2.3, 3, 2.9, GREEN), (28.5, 2.2, 3, 2.9, TEAL), (29, -1.1, 4, 2.3, LILAC), (29.5, 1.25, 4, 2.3, PINK), (30, -3.2, 4, 1.7, BLUE), (30.25, 3.3, 4, 1.7, GOLD), (30.5, 0.1, 5, 2.9, GREEN), (31, -2.4, 5, 1.7, TEAL), (31.25, 2.6, 5, 1.7, BLUE)]):
        slam(S, H, t, x, z, w, c, LN[i % 4], (), 0.9, True); bot(S, c, act(H, [(-1, x + 0.2, 0, z + 1), (t, x + 0.2, 0, z + 1)], [t + 0.5 + 0.5 * k for k in range(6)], ride=(t, 34, 0.55), look=lambda b, x=x: (-0.8 if x > 0 else 0.8, -0.8), more=lambda b, x=x, z=z, i=i: dict(size=1 if z > 4 or not any(q[2] == z + 1 and abs(q[1] - x) < 1.6 and b > q[0] - 0.12 for q in []) else 1))) if i in (0, 1, 4, 5, 8, 9, 14) and 0 else None
    for i, t in enumerate((25.5, 25.75, 26.25, 26.75, 27, 27.5, 27.75, 28.25, 28.5, 29, 29.25, 29.75, 30.25, 30.75)): e = -1 if i % 2 else 1; hearts(S, H, t, 0.5, (e * 3.4, -2.2, 1.8 + i % 3), [(0.72, 0.26), (0.18, 0.22), (-0.3, 0.2), (0.98, 0.7), (-1.6, 0.25), (1.7, 0.3), (-1.2, 1.3), (1.3, 1.35), (-2.2, 1.25), (2.3, 1.2), (-1.4, 2.3), (1.5, 2.3), (0.45, 0.06), (-0.05, 0.05)][i], ALL[i % 6], [0.8, 0.75, 0.7, 0.75][i % 4])
    room(S, key=(-6, -10, 12), p=7600, rim=5200, front=300, size=2.6); an = lambda b: track(b, [(24, -0.35), (32, 0.55, smooth)]); d = lambda b: track(b, [(24, 5.2), (24.8, 6.4, eo), (32, 10.4, smooth)]); camera(S, H, lambda b: (d(b) * math.sin(an(b)), -d(b) * math.cos(an(b)), track(b, [(24, 0.5), (32, 1.4, smooth)])), lambda b: (0, 0, track(b, [(24, 1.0), (32, 3.3, smooth)])), 32, 0.2, lambda b: (0, -0.45, 1.0), lambda b: track(b, [(24, 0.10), (26, -0.03, eo), (32, 0.04)]), 0.06); setup(fog=(8, 44), air=AIR, **Q)

# ================================================================== 6. and somebody sits, and looks. 7. and back in
FL, G = -22, 0.5  # the floor; and how big a person is
def far(S, H, X=31, Z=(-22, 52)):
    ring = lambda x, z, b: sum(math.exp(-((math.hypot(x, z) - (b - t) * v) / 3.0) ** 2) * math.exp(-(b - t) * 0.16) for t, v in ((31.6, 9), (34, 10), (36, 10), (38, 10), (40, 10)) if b > t)
    for r in range(*Z):
        for x, w, col, s, hole in row(r, X, (-1.15, 1.15, 0) if r == 0 else (-0.7, 0.7, 1) if r in (1, 2) else None, 0.15):
            if hole: S.put(tiny(S), lambda b, x=x, r=r, s=s: ((x, -0.15, r + 0.02 + 0.25 * abs(math.sin((b + hsh(s)) * PI))), (0, 0, 0.5 * math.sin(s)), (0.86,) * 3), col); continue
            me = brick(S, round(w, 1), LN[int(hsh(s + 5) * 4)])
            if hsh(s + 21) < 0.6: S.put(me, lambda b, x=x, r=r, s=s: ((x, -(0.5 + 1.5 * hsh(s + 2)) * ring(x, r, b), r + 0.5), (0, 0, 0), ONE), col, flat=True)
            else: S.put(me, None, col, loc=(x, 0, r + 0.5), flat=True)
    S.put(brick(S, 2.3, [0.8, 0.95, 0.55]), None, RED, loc=(0, 0, 0.5), flat=True); bot(S, RED, lambda b: dict(x=0, y=-0.1, z=1 + 0.45 * abs(math.sin(b * PI)), arms=(1.9, 1.9), look=(0, 0), wag=0.4 * math.sin(b * 9)))
    for m in flesh.person():
        S.put(m, lambda b: ((-6.5, -31, FL), (0.012 * math.sin(b * 0.7), 0, -0.10), (G,) * 3)); S.put(m, None, loc=(18, -16, FL), rot=(0, 0, 0.35), size=(G,) * 3); S.put(m, None, loc=(-24, -13, FL), rot=(0, 0, -0.3), size=(G,) * 3)
    S.put(mesh("floor", [(-300, -300, FL), (300, -300, FL), (300, 30, FL), (-300, 30, FL)], [(0, 1, 2, 3)], [mat("floor", lin("#30343F"), 0.6, 0.3, 0.6, 0.3, 0.2)])); S.put(mesh("back", [(-450, 45, -150), (450, 45, -150), (450, 45, 450), (-450, 45, 450)], [(0, 1, 2, 3)], [mat("back", lin("#20242E"), 0.95)]))
    l = lamp(S, (-15, -25, 34), (0, 0, 2), 5, 1.8e4, (1, 0.84, 0.66)); l.data.spread = 1.55; lamp(S, (30, -15, 20), (-6, -31, -5), 10, 2.6e4, (0.42, 0.60, 1)); lamp(S, (0, -80, 45), (-6, -31, 0), 15, 2.4e4, (0.6, 0.7, 1)); lamp(S, (2, -6, 5), (0, 0, 1), 2, 150, (1, 0.9, 0.8))
def shot6(S):
    H = Hits(); H.add(32, 0, 0, 2); far(S, H)
    for i in range(34): # and there is always somebody who likes it
        t = 33.5 + i * 0.19; x, z, s0 = (hsh(i * 3.1) - 0.45) * 34, -14 + 44 * hsh(i * 5.3 + 1), 3.2 + 2.4 * hsh(i * 7.7)
        def f(b, t=t, x=x, z=z, s0=s0, i=i): k = pr(b, t, 2.6); s = s0 * back(pr(b, t, 0.3), 2.5) * (1 - ei(pr(b, t + 1.7, 0.9))) if b > t else 0; return (x + 0.6 * math.sin(3 * k + i), -2.0 - 13 * k, z + 6 * k), (0, 0.25 * math.sin(4 * k + i), 0.5 * math.sin(5 * k + i)), (s, s, s)
        S.put(heart(S), f, (RED, PINK, GOLD)[i % 3])
    q = lambda b: track(b, [(32, 0), (36.2, 0.93, lambda k: 1 - (1 - k) ** 2.2), (40, 1, lambda k: k)])
    camera(S, H, lambda b: (track(q(b), [(0, 1.4), (0.5, 6.5, smooth), (1, 2.0, smooth)]), lerp(-6.4, -88, q(b) ** 1.4), lerp(1.7, -8, q(b) ** 1.2)), lambda b: (lerp(0, -1.8, q(b)), 0, lerp(1.6, 0.5, q(b))), 36, 1.0, lambda b: (0, -0.4, 1), lambda b: track(b, [(32, 0.05), (36, 0)]), 0.05); setup(fog=(30, 330), air=AIR, **Q)
def shot7(S):
    H = Hits(); far(S, H); col = BLUE; S.put(brick(S, 2.9), lambda b: ((0.0, -3.7, 1.6 + 3.2 * (1 - pr(b, 43.1, 0.8) ** 2)), (0.2 * (1 - pr(b, 43.1, 0.8)), 0, 0.1), ONE if b > 43.0 else NO), col, flat=True)
    go = lambda b: track(b, [(40, 0.0), (43, 0.985, lambda k: k ** 2.2), (44, 1.0, eo)]); camera(S, H, lambda b: (track(go(b), [(0, 2.0), (0.55, 6.5, smooth), (1, 0.15, smooth)]), lerp(-88, -5.2, go(b)), track(b, [(40, -8.0), (42.6, 1.4, smooth), (44, 1.6)])), lambda b: (lerp(-1.8, 0, pr(b, 40, 2)), 0, track(b, [(40, 0.5), (42.5, 1.5, smooth), (44, 1.6)])), 36, 0.6, lambda b: (0, -0.4, 1.2), lambda b: 0.35 * math.sin(PI * pr(b, 40, 3.2)), 0.05); setup(fog=(30, 330), air=AIR, **Q)

AIR = (0.030, 0.036, 0.055, 1); Q = dict(pct=int(opt.get("--pct", 100)), spp=int(opt.get("--spp", 10)), threads=int(opt.get("--threads", 0)))
if __name__ == "__main__":
    t0 = time.time(); os.makedirs(out, exist_ok=True); i = next(k for k, (a, z) in enumerate(SHOTS) if a <= f0 < z); f1 = min(f1, SHOTS[i][1] - 1); S = Stage(); (shot1, shot2, shot3, shot4, shot5, shot6, shot7)[i](S); S.bake(f0, f1, PER); sc = bpy.context.scene; print("BUILT", i + 1, len(S.things), round(time.time() - t0, 1), flush=True)
    for f in range(f0, f1 + 1, int(opt.get("--step", 1))):
        p = os.path.join(out, f"{f:04d}.png")
        if os.path.exists(p) and "--again" not in opt: continue
        t = time.time(); sc.frame_set(f); sc.render.filepath = p; bpy.ops.render.render(write_still=True); print("FRAME", f, round(time.time() - t, 1), flush=True)
