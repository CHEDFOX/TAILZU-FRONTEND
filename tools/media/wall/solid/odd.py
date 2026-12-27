"""ODD JOBS. Eight short films, each about one thing the app does, each one take in a world of one colour, each a little strange, and each goes round.
    toast   a bot of your own: a sentence goes into the toaster. The first one is not quite done
    tower   Code bot: one block in the tower is alive, and has to come out without the rest coming down
    press   Notes: an hour of talk under a press, and what is left is one page
    feet    Plan: two very large feet that do not want to get up
    trunk   Travel: there is a sea in the suitcase
    sofa    Spaces: there is always room for one more
    half    phone and computer: half of somebody is in here and half of them is over there
    mumble  Keybot: what a mouth says is a tangle, and somebody runs it out into lines
120 beats a minute, 24 pictures a second: a beat is twelve pictures.
    python odd.py <film> <out dir> <first> <last> [--pct 100] [--spp 6] [--threads 4] [--step 1]"""
import sys, os
FILMS = {  # beats, the world, the sky over it, where the two meet, somebody
    "toast": (20, "#7CCDB4", "#E8F6DA", "#A9E3CC", "#F2502E"), "tower": (16, "#93BF6E", "#F3F2C4", "#C4DE9B", "#2458E6"), "press": (16, "#F2B632", "#FFF0C2", "#FFD878", "#2458E6"), "feet": (16, "#4059C9", "#C9D4FF", "#7E95EE", "#FFC22E"),
    "trunk": (16, "#F29A62", "#FFE3B8", "#FFC48F", "#2458E6"), "sofa": (20, "#4DB3B8", "#DDF5E6", "#8FD9D3", "#F2502E"), "half": (16, "#8E7BE8", "#E9E0FF", "#B9A9F7", "#FFC22E"), "mumble": (16, "#E8879F", "#FFE6D2", "#F7B3BE", "#2458E6")}
FILM = sys.argv.pop(1); BEATS_, W_, S_, H_, B_ = FILMS[FILM]; sys.argv += ["--world", W_, "--sky", S_, "--horizon", H_, "--hero", B_]
sys.dont_write_bytecode = True; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from small import *; import flesh; from kit import tube
BEATS, SHOTS = BEATS_, [(0, BEATS_ * PER)]; ALL8 = [lin(c) for c in ("#F2502E", "#FFC22E", "#2458E6", "#F58CB0", "#1E9A62", "#8558D6", "#FF8A3C", "#F6EBD3")]; WHITE = lin("#F8F1E2"); HIDE = (0.001,) * 3
clay = lambda: mat("clay", None, 0.86, 0.25, 9, 0.14, 0.04)

# ------------------------------------------------------------------ the stage
def studio(S, back=7.0, R=5.0):  # a floor that becomes a wall, all of one colour, and the sun over somebody's shoulder
    P = [(-90, 0)] + [(back + R * math.sin(a), R - R * math.cos(a)) for a in (i / 24 * PI / 2 for i in range(25))] + [(back + R, 90)]; X = (-120, 120); V = [(x, y, z) for x in X for y, z in P]; n = len(P); S.put(mesh("cyc", V, [(i, i + n, i + n + 1, i + 1) for i in range(n - 1)], [stone()]), None, WORLD)
    sun(S, 4.6, 0.55); bpy.data.objects["sun"].rotation_euler = Vector((0.62, 0.72, -1.0)).to_track_quat("-Z", "Y").to_euler(); bpy.data.objects["sun"].data.angle = 0.03; bpy.data.objects["sun"].data.color = (1, 0.95, 0.87)
def view(S, H, h, z, y=0.0, x=0.0, lens=58, up=0.10, shake=0.05, f=1.0, move=None):  # h of the world is seen from top to bottom, and z is in the middle
    d = h / 2 / (18 / lens); g = move or (lambda b: (0, 0, 0, 1)); camera(S, H, lambda b: (x + g(b)[0], y - d * g(b)[3], z + d * up * g(b)[3] + g(b)[1]), lambda b: (x + g(b)[0], y, z + g(b)[1]), lens, f, focus=lambda b: (x, y, z), shake=shake); finish(S, (60, 400))
def slab(w, h, t, r, bev=0.04, holes=()): r = min(r, (min(w, h) / 2 - bev) * 0.97); V, F = outline([rrect(-w / 2 + bev, w / 2 - bev, -h / 2 + bev, h / 2 - bev, r)] + [q for q in holes], "slab", t, bev); return V, F  # flat, in x and y, t thick
def stand(p): return [(x, z, y) for x, y, z in p[0]], [tuple(reversed(f)) for f in p[1]]  # and on its edge
def solid(S, k, parts, m=None): return S.once(("odd", k), lambda: (lambda j: mesh(str(k), j[0], j[1], [(m or clay)()]))(join([(*p, 0) for p in parts])))
def page(S, k, w, h, lines, t=0.16):  # something that somebody said, or wrote: a card and what is on it. In two colours: put() twice
    a = solid(S, ("page", k), [stand(slab(w, h, t, 0.16))]); b = solid(S, ("lines", k), [stand(tuple(([(u - w * 0.36 + w * 0.72 * L / 2, v + h * (0.22 - 0.24 * i), q) for u, v, q in P[0]], P[1]))) for i, L in enumerate(lines) for P in (slab(w * 0.72 * L, h * 0.10, t + 0.07, h * 0.049, 0.015),)]); return a, b
def decay(b, t, f=14, d=4.5): return math.exp(-(b - t) * d) * math.sin((b - t) * f) if b > t else 0.0
def bits(S, t, p, n, r, col, up_=2.4, out=1.6, g=5.0, life=1.6, seed=0):  # small round things that are thrown up and come down
    me = S.once("puff", lambda: mesh("puff", *ball(1, 24), [stone()]))
    for i in range(n):
        h = lambda k: hsh(i * 5.1 + k + seed); a = h(0) * TAU; v = out * (0.3 + 0.8 * h(1)); u = up_ * (0.5 + 0.7 * h(2)); q = r * (0.4 + 0.9 * h(3))
        S.put(me, lambda b, a=a, v=v, u=u, q=q: (lambda k: ((p[0] + v * math.cos(a) * k, p[1] + v * math.sin(a) * k, max(q * 0.5, p[2] + u * k - g * k * k)), NO, (max(1e-4, q * min(1, k * 9) * (1 - smooth(pr(k, life * 0.55, life * 0.45)))) if 0 < b - t < life else 1e-4,) * 3))(max(0, b - t)), col)
def smoke(S, t, p, n, r, col, rise=2.2, d=2.4, seed=0): puffs_(S, [(t + 0.10 * i, (p[0] + 0.5 * (hsh(i + seed) - 0.5), p[1], p[2]), ((hsh(i * 3 + seed) - 0.5) * 1.1, 0.2 * hsh(i), rise * (0.6 + 0.6 * hsh(i * 7 + seed))), r * (0.5 + 0.8 * hsh(i * 2 + seed)), d) for i in range(n)], col)
def puffs_(S, P, col):
    me = S.once("puff", lambda: mesh("puff", *ball(1, 24), [stone()]))
    for t, p, v, r, d in P: S.put(me, lambda b, t=t, p=p, v=v, r=r, d=d: (lambda k: (tuple(u + w * eo(k) for u, w in zip(p, v)), NO, (max(1e-4, r * eo(min(1, k * 5)) * (1 - smooth(pr(k, 0.3, 0.7)))) if 0 < k < 1 else 1e-4,) * 3))(pr(b, t, d)), col)
def glow(name, col, fn, S):  # something that shines, as much as fn(b) says
    m = bpy.data.materials.new(name); m.use_nodes = True; n, l = m.node_tree.nodes, m.node_tree.links; n.clear(); e, o = n.new("ShaderNodeEmission"), n.new("ShaderNodeOutputMaterial"); e.inputs[0].default_value = col; l.new(e.outputs[0], o.inputs[0]); S.each.append(lambda b: setattr(e.inputs[1], "default_value", fn(b))); return m
def leap(b, t0, t1, top, z0=0.0, z1=0.0): k = pr(b, t0, t1 - t0); return lerp(z0, z1, k) + 4 * top * k * (1 - k)
def land(b, *T): return sum(0.26 * math.exp(-((b - t - 0.06) / 0.10) ** 2) for t in T)

# ================================================================== a bot of your own
def toast(S):
    H = Hits(); studio(S); top = 2.25; D1, D2, P1, P2 = 2.0, 8.0, 5.0, 12.0; [H.add(t, 0, 0, a) for t, a in ((1.0, 0.4), (D1, 0.5), (P1, 0.6), (D2, 0.5), (P2, 1.2), (14, 1.2))]
    hot = lambda b: pr(b, D1, 2.6) * 0.65 * (1 - pr(b, P1, 0.3)) + pr(b, D2, 3.2) * 1.15 * (1 - pr(b, P2, 0.3)); jig = lambda b: ((0.018 + 0.05 * pr(b, 10, 1.9)) * hot(b) * math.sin(b * 47), 0, 0.02 * hot(b) * abs(math.sin(b * TAU * 2)))
    sq = lambda b: 0.05 * decay(b, 1) + 0.06 * decay(b, D1) - 0.09 * decay(b, P1) + 0.06 * decay(b, D2) - (0.16 * ei(pr(b, 9.6, 2.4)) if b < P2 else 0.16 * math.exp(-(b - P2) * 9)) - 0.13 * decay(b, P2) + 0.03 * hot(b) * math.sin(b * TAU * 2); root = S.empty(lambda b: (jig(b), (0, 0, 0.012 * hot(b) * math.sin(b * 31)), (1 + 0.5 * sq(b), 1 + 0.5 * sq(b), 1 - sq(b))))
    V, F = outline([rrect(-1.62, 1.62, -0.82, 0.82, 0.62), rrect(-1.18, 1.18, -0.32, 0.32, 0.14)], "body", 2.0, 0.16, 6); S.put(solid(S, "body", [([(x, y, z + 1.25) for x, y, z in V], F)]), None, WHITE, root, flat=True)
    S.put(solid(S, "foot", [box(2.6, 1.1, 0.4, 0.12, 4, (0, 0, 0.2))]), None, lin("#2B2A33"), root, flat=True); tray = lambda b: track(b, [(D1 - 0.12, 1.32), (D1 + 0.1, 0.34, ei), (P1 - 0.02, 0.34), (P1 + 0.1, 1.32, back), (D2 - 0.12, 1.32), (D2 + 0.1, 0.34, ei), (P2 - 0.02, 0.34), (P2 + 0.1, 1.32, back)])
    S.put(solid(S, "groove", [box(0.1, 0.16, 1.3, 0.045, 3, (1.74, 0, 1.35))]), None, lin("#2B2A33"), root); S.put(solid(S, "lever", [box(0.5, 0.42, 0.24, 0.10, 4, (2.02, 0, 0))]), lambda b: ((0, 0, tray(b) + 0.45), NO, ONE), HERO, root, flat=True)
    S.put(solid(S, "dial", [ball(0.27, 32, 1, 0.45, 1), box(0.055, 0.1, 0.2, 0.02, 2, (0, -0.11, 0.13))]), lambda b: ((1.02, -0.99, 0.85), (0, track(b, [(D1, 0), (D1 + 0.1, -2.4), (P1, 0, lambda k: k), (D2, 0), (D2 + 0.1, -4.4), (P2, 0, lambda k: k)]), 0), ONE), HERO, root)
    S.put(mesh("heat", [(-1.17, -0.31, 0), (1.17, -0.31, 0), (1.17, 0.31, 0), (-1.17, 0.31, 0)], [(0, 1, 2, 3)], [glow("heat", (1, 0.30, 0.06, 1), lambda b: 0.02 + 9 * hot(b), S)]), None, None, root, loc=(0, 0, 0.30))
    a, l = page(S, "say", 2.0, 1.35, (1.0, 0.62)); f = lambda b: ((0, 0, (leap(b, 0.0, 1.0, 0, 9, 2.0) if b < 1 else tray(b) + 0.68 + 0.05 * decay(b, 1))), (0, track(b, [(0, -0.35), (1, 0)]), 0), ONE if b < D1 + 0.6 else HIDE); S.put(a, f, HERO, flat=True); S.put(l, f, WHITE, flat=True)
    pale = mix(HERO, WHITE, 0.72); done = lambda b: b >= D2 + 0.6
    def me(b):
        if b < D1 + 0.6: return dict(on=0.001)
        if not done(b):  # not quite: small, and hardly any colour
            z = tray(b) + (leap(b, P1, P1 + 1.0, 1.25) if P1 < b < P1 + 1 else 0) + 0.10 * decay(b, P1 + 1); lk = track(b, [(6.1, (0, 0)), (6.3, (-0.9, -0.8), eo), (6.75, (-0.9, -0.8)), (6.95, (0.9, -0.8), eo), (7.3, (0.9, -0.8)), (7.5, (0, 0), eo)])
            return dict(z=z + 0.42 * pr(b, P1, 0.3) * (1 - pr(b, D2 - 0.1, 0.2)) - 0.05, size=0.80, col=pale, look=lk, lid=0.62 if b < 7.6 else 1.15, arms=track(b, [(5, (1.9, 1.9)), (6, (0.9, 0.9)), (6.3, (1.2, 0.3)), (6.9, (0.3, 1.2)), (7.4, (0.9, 0.9)), (7.95, (1.0, 1.0)), (8.05, (1.95, 1.95), eo)]), tilt=track(b, [(6.1, 0), (6.3, -0.16, eo), (6.8, -0.16), (7.0, 0.16, eo), (7.4, 0)]))
        if b < 14: z = tray(b) - 0.45 * (1 - smooth(pr(b, 9.0, 1.6))) if b < P2 else leap(b, P2, 14, 2.9, 1.32, 0); y = 0 if b < P2 + 0.7 else lerp(0, -2.0, smooth(pr(b, P2 + 0.7, 1.3))); return dict(y=y, z=z, arms=(1.9, 1.9), yaw=TAU * smooth(pr(b, P2 + 0.15, 1.6)), look=(0, 0.6 * (1 - pr(b, 13, 0.7)) - 0.5 * pr(b, 13, 0.7)), lid=1.1, kick=0.35 * math.sin(b * 12), sq=-0.10 * (1 - pr(b, P2, 0.6)))
        x = track(b, [(17, 0), (18.7, 4.2, ei)]); lk = track(b, [(14.7, (0, 0)), (14.85, (-0.9, 0), eo), (15.2, (-0.9, 0)), (15.35, (0.9, 0), eo), (15.7, (0.9, 0)), (15.85, (0, 0), eo)]); return dict(x=x, y=-2.0, z=0.12 * abs(math.sin(PI * 2 * (b - 17))) if b > 17 else hop(b, [(16, 0.22)]), look=lk, lid=blink(b, (15.0, 16.6)), sq=land(b, 14, 16.55), arms=track(b, [(14, (1.6, 1.6)), (14.4, (0.3, 0.3)), (15.9, (0.3, 0.3)), (16.1, (0.3, 1.95), eo), (16.9, (0.3, 1.95)), (17.1, (0.5, 0.5))]) if b < 16.1 or b > 16.9 else (0.3, 1.75 + 0.25 * math.sin((b - 16.1) * TAU * 2.5)), yaw=track(b, [(16.7, 0), (17.05, PI / 2)]), run=(b - 17) * 1.0 if b > 17 else None, wag=0.5 * decay(b, 14))
    crowd(S, [(HERO, me, 1.9)]); smoke(S, P1, (0, 0, top), 5, 0.20, mix(WORLD, WHITE, 0.75)); smoke(S, 10.0, (-0.6, 0, top), 3, 0.16, mix(WORLD, WHITE, 0.6)); smoke(S, P2, (0, 0, top), 12, 0.34, mix(WORLD, WHITE, 0.75), 2.6, 2.8, 3); puffs(S, [(14, (0, -2, 0.05), (1.3 * math.cos(q), 0.8 * math.sin(q), 0.1), 0.16, 1.2) for q in (i / 12 * TAU for i in range(12))])
    view(S, H, 8.4, 2.75, up=0.12)
def crowd(S, L, light=1.0, tint=(0.98, 0.95, 0.90)):  # [(colour, fn, how big)], and a little light that is only for them
    have = set(bpy.data.objects); [bot(S, c, f, k) for c, f, k in L]; c = bpy.data.collections.new("them"); [c.objects.link(o) for o in bpy.data.objects if o not in have and o.type == "MESH"]; o = lamp(S, (-3.5, -10, 5), (0, 0, 1.5), 3.0, 260 * light, tint); o.light_linking.receiver_collection = c; o.visible_camera = False

# ================================================================== one of them is alive
def tower(S):
    H = Hits(); studio(S); N_, bh = 10, 0.62; BAD = 2; bw, bl = 0.98, 3.0; good, bad = mix(WHITE, lin("#F1D9A8"), 0.35), lin("#EE4B2E"); [H.add(t, 0, 0, a) for t, a in ((6.5, 0.3), (10.9, 0.6), (13, 0.4))]
    alive = lambda b: (math.sin(b * 41) * 0.6 + math.sin(b * 67) * 0.4) * max(math.exp(-((b - t) / 0.22) ** 2) for t in (0.5, 1.5, 2.2, 15.3, 16.5)) if b < 3 or b > 14.9 else 0
    pull = lambda b: track(b, [(2.6, 0), (3.2, 0.35), (3.6, 0.35), (4.2, 0.95), (4.7, 0.95), (5.3, 1.75), (5.7, 1.75), (6.5, 3.4, ei)])
    sway = lambda b: 0.012 * alive(b) + track(b, [(2.6, 0), (3.2, 0.018), (4.2, -0.026), (5.3, 0.038), (6.4, -0.03), (7.3, 0.075), (8.3, -0.105), (9.4, 0.15, smooth), (9.9, 0.158, smooth), (10.5, 0.158), (10.9, 0.0, back), (12, 0)]) + 0.012 * decay(b, 13)
    def at(b, x, y, z, k=1.0): s = sway(b); q = z / (N_ * bh); dx = s * z * (0.35 + 0.65 * q) * 1.0; an = s * (0.35 + 1.3 * q); return (x + dx, y, z - x * an), (0, an, 0)
    me, me2 = solid(S, "block", [box(bl - 0.02, bw - 0.03, bh - 0.02, 0.075, 4)]), solid(S, "blockx", [box(bw - 0.03, bl - 0.02, bh - 0.02, 0.075, 4)])  # two, and not one that is turned: turned by a right angle it shades itself
    for i in range(N_):
        for j in range(3):
            if i == BAD and j == 0: continue
            o = (hsh(i * 3 + j) - 0.5) * 0.10; z = (i + 0.5) * bh; lay_ = i % 2 == 0; x, y = (o, (j - 1) * 1.0) if lay_ else ((j - 1) * 1.0, o)
            S.put(me if lay_ else me2, lambda b, x=x, y=y, z=z: (*at(b, x, y, z), ONE), mix(good, WHITE, 0.5 * hsh(i * 5 + j)), flat=True)
    zb = (BAD + 0.5) * bh; run = lambda b: track(b, [(6.5, 0), (7.2, 0.0), (9.3, -9.5, ei)])
    def bug(b):  # it comes out, finds that it has legs, and is gone
        if b < 6.5: (x, y, z), r = at(b, pull(b), -1.0, zb + 0.03 * alive(b)); return (x + 0.03 * alive(b), y - 0.05 * abs(alive(b)), z), (0.05 * alive(b), r[1] * (1 - pr(b, 4.5, 1.5)), 0.03 * alive(b)), ONE, bad
        if 10.6 < b < 11.5: return (-6 if b < 11 else 5.2, -1.0, zb), NO, HIDE, bad
        if b < 11: k = pr(b, 6.5, 0.35); z = lerp(zb, 0.62, ei(k)); return (3.4 + run(b), -1.0 - 1.5 * smooth(pr(b, 6.5, 0.6)), z + (0.05 * abs(math.sin(b * 22)) if b > 7.2 else 0.10 * decay(b, 6.85))), (0.05 * math.sin(b * 25) if b > 7.2 else 0, 0.03 * math.sin(b * 31) if b > 7.2 else 0.08 * decay(b, 6.85), 0), (0.8, 1, 1), bad
        k = pr(b, 11.9, 1.1); return (lerp(5.2, 0, eio(k)), -1.0, zb + (0.03 * alive(b))), (0.05 * alive(b), 0.0, 0.03 * alive(b)), ONE, mix(good, bad, smooth(pr(b, 14.7, 0.5)))
    B = S.put(me, bug, bad, flat=True)
    for e in (-1, 1):
        for i in range(3): S.put(solid(S, "leg6", [tube([(0, 0, 0), (0, -0.22, 0.06), (0, -0.34, -0.38)], 0.055, 10), ball(0.075, 12, at=(0, -0.34, -0.38))]), lambda b, e=e, i=i: ((-0.9 + 0.9 * i, e * 0.40, -0.2), ((0.0), 0.75 * math.sin(b * 24 + i * 2 + (e > 0) * PI) if b > 7.2 else 0.3 * decay(b, 6.9), 0 if e < 0 else PI), (lambda s: (s, s, s))(max(0.001, back(pr(b, 6.85, 0.3), 3))) if 6.8 < b < 11 else HIDE), lin("#2B2A33"), B)
    eye = lambda b: max(0.001, back(pr(b, 6.95, 0.25), 3)) if 6.9 < b < 11 else 0.001
    for x in (-1.05, -0.65): S.put(solid(S, "bugeye", [ball(0.17, 20)], cream), lambda b, x=x: ((x, -0.35, 0.36), NO, (eye(b),) * 3), None, B); S.put(solid(S, "bugpupil", [ball(0.085, 16)], ink), lambda b, x=x: ((x - 0.05, -0.49, 0.37), NO, (eye(b),) * 3), None, B)
    px = lambda b: track(b, [(1.0, 2.75), (1.6, 2.15), (2.6, 2.15), (3.2, 2.5), (3.6, 2.45), (4.2, 3.1), (4.7, 3.05), (5.3, 3.75), (5.7, 3.7), (6.5, 3.55, ei), (8.5, 3.0), (9.3, 2.55), (10.5, 2.5), (10.9, 2.35, eo), (11.6, 2.6), (12.0, 3.1), (13, 2.35, eio), (13.6, 2.75)])
    def me_(b):
        lk = track(b, [(0.4, (0, 0)), (0.6, (-0.95, 0.4), eo), (6.4, (-0.95, 0.4)), (6.7, (0.3, -0.6), eo), (7.2, (0.0, -0.8)), (8.4, (-0.95, -0.4)), (8.8, (-0.95, 0.9), eo), (10.9, (-0.95, 0.9)), (11.2, (0, 0), eo), (11.7, (0, 0)), (11.9, (-0.95, 0.3), eo), (13.1, (-0.95, 0.3)), (13.4, (0, 0), eo), (15.1, (0, 0)), (15.3, (-0.95, 0.4), eo), (15.6, (-0.95, 0.4)), (15.85, (0, 0), eo)])
        strain = 1.0 if 2.6 < b < 6.5 else 0; tug = lambda t: math.exp(-((b - t) / 0.35) ** 2); lean = 0.34 * max(tug(3.0), tug(4.05), tug(5.15), 0.9 * tug(6.2)); L_ = track(b, [(1.6, 0.4), (2.1, 1.0, eo), (6.4, 1.0), (6.6, 1.8, eo), (7.4, 0.5), (8.8, 0.5), (9.3, 1.25, eo), (10.9, 1.1), (11.2, 1.9, eo), (11.8, 0.6), (12.0, 1.0), (13.0, 1.0), (13.3, 1.9, eo), (14.4, 1.7), (14.8, 0.3)]); R_ = track(b, [(1.6, 0.3), (6.4, 0.5), (6.6, 1.8, eo), (7.4, 0.4), (10.9, 0.5), (11.2, 1.9, eo), (11.8, 0.4), (13.0, 0.4), (13.3, 1.9, eo), (14.4, 1.7), (14.8, 0.3)])
        return dict(x=px(b), y=-1.35, z=hop(b, [(6.55, 0.16), (11.05, 0.22), (13.2, 0.30), (13.7, 0.2)]), look=lk, lean=lean - 0.12 * math.exp(-((b - 10.2) / 0.5) ** 2), arms=(L_, R_), long=(track(b, [(1.9, 1), (2.3, 1.5), (6.4, 1.5), (6.6, 1)]) if b < 8 else track(b, [(9.1, 1), (9.5, 1.3), (10.9, 1.3), (11.1, 1)]), 1), lid=blink(b, (2.0, 7.9, 11.5, 14.2)) * (0.72 if strain and lean > 0.2 else 1) * (1.12 if 8.7 < b < 10.5 else 1), sq=0.12 * max(tug(2.75), tug(3.75), tug(4.85)) + land(b, 7.1, 11.7, 13.9) * 0.7, wag=0.4 * decay(b, 10.9))
    crowd(S, [(HERO, me_, 1.9)], 1.0, (0.86, 0.94, 1.0)); bits(S, 13.0, (1.4, -1.5, zb), 7, 0.06, mix(good, WHITE, 0.5), 1.2, 0.9); view(S, H, 10.0, 3.3, x=0.55, up=0.10, move=lambda b: (track(b, [(2.6, 0), (6.4, 1.25, smooth), (7.0, 1.25), (8.8, 0, smooth)]), 0, 0, 1))

# ================================================================== an hour of talk
def press(S):
    H = Hits(); studio(S); iron = lin("#33406B"); talk = [lin(c) for c in ("#F2502E", "#F8F1E2", "#F58CB0", "#FFF6D8", "#FF7A48")]; base = 0.85
    spots = [(-0.62, -0.35, 0.42), (0.55, -0.45, 0.42), (0.0, 0.5, 0.42), (-0.05, -0.62, 0.95), (-0.72, 0.25, 1.05), (0.70, 0.2, 1.05), (0.05, -0.1, 1.55), (-0.52, -0.42, 1.75), (0.55, -0.4, 1.72), (0.0, 0.1, 2.25), (0.05, -0.45, 2.75)]; when = [0.5 + 0.5 * i for i in range(len(spots))]; [H.add(t, 0, 0, 0.18) for t in when]; H.add(10.5, 0, 0, 0.9)
    top = 3.2; plate = lambda b: track(b, [(6.0, 7.5), (7.0, top + 0.05, ei), (7.3, top + 0.05), (8.0, 2.35), (8.3, 2.42), (9.0, 1.45), (9.3, 1.52), (10.0, 0.55), (10.2, 0.60), (10.5, 0.10, ei), (11.2, 0.10), (12.0, 7.5, eio)]) + (0.02 * math.sin(b * 60) if 7.3 < b < 11 else 0)
    S.put(solid(S, "base", [lathe([(0.001, 0), (1.62, 0), (1.72, 0.06), (1.72, base - 0.12), (1.60, base), (0.001, base)], 72)]), lambda b: ((0, 0, -0.03 * decay(b, 10.5)), NO, ONE), iron, flat=True); S.put(solid(S, "plate", [lathe([(0.001, 0), (1.52, 0), (1.62, 0.10), (1.62, 0.62), (1.50, 0.74), (0.62, 0.78), (0.52, 0.9), (0.52, 1.4), (0.40, 1.5), (0.40, 14), (0.001, 14)], 72)]), lambda b: ((0, 0, base + plate(b)), NO, ONE), iron, flat=True)
    tail = [ball(0.62, 36, 1.12, 1.0, 0.80), ([(x + 0.0, y, z) for x, y, z in lathe([(0.001, -0.86), (0.07, -0.80), (0.24, -0.45), (0.30, -0.2)], 20)[0]], lathe([(0.001, -0.86), (0.07, -0.80), (0.24, -0.45), (0.30, -0.2)], 20)[1])]; dots = [ball(0.075, 14, 1, 0.6, 1, (x, -0.60, 0.03)) for x in (-0.25, 0, 0.25)]
    pop_ = [7.75, 8.15, 7.6, 8.6, 8.4, 8.0, 8.95, 9.35, 9.2, 9.6, 9.85]
    for i, ((x, y, z), t) in enumerate(zip(spots, when)):
        yaw, q = 0.7 * (hsh(i) - 0.5), pop_[i] + 0.35; big = 0.92 + 0.22 * hsh(i * 3)
        def f(b, i=i, x=x, y=y, z=z, t=t, q=q, yaw=yaw, big=big):
            if b < t - 0.9 or b > q: return (x, y, base + (z + 9 if b < t else z * 0.4)), NO, HIDE
            if b < t: return (x, y, base + z + 9 * (1 - ((b - t + 0.9) / 0.9) ** 2)), (0.2 * (hsh(i) - 0.5), 0.5 * (hsh(i * 2) - 0.5), yaw), (big * 0.94, big * 0.94, big * 1.12)
            j = decay(b, t, 15, 3.2) * 0.22 + sum(0.05 * decay(b, u, 15, 4) for u in when if u > t); k = min(1, plate(b) / top); zz = z * k; s = big * (1 - j); ws = big * (1 + 0.5 * j); kk = min(1, 0.35 + 0.9 * k) if k < 1 else 1; s *= kk; ws *= min(1.42, kk ** -0.6); sw = 1 + 0.35 * ei(pr(b, q - 0.25, 0.25)); rr = 1 + 0.25 * (1 - k)
            return (x * rr, y * rr, base + max(0.5 * s, zz)), (0.05 * j, 0.10 * math.sin(b * 5 + i) * (b < 7) * 0.5, yaw), (ws * sw, ws * sw, s * sw)
        c = talk[i % 5]; o = S.put(solid(S, "bubble", tail), f, c); S.put(solid(S, "dots", dots, ink), lambda b, t=t: (NO, NO, (1, 1, 0.6 + 0.5 * abs(math.sin((b - t) * PI))) if b > t else ONE), None, o); bits(S, q, (x * 1.2, y * 1.2 - 0.3, base + z * 0.6), 7, 0.10, c, 1.6, 2.4, 4.2, 1.2, i)
    a, l = page(S, "notes", 2.1, 2.5, (0.001, 0.001)); a = solid(S, "sheet", [stand(slab(2.1, 2.5, 0.10, 0.16))]); hold = lambda b: track(b, [(12.9, 0), (13.4, 1, eo)]); out_ = lambda b: 5.5 * ei(pr(b, 15.0, 0.95))
    def sheet(b):
        k = hold(b); return (lerp(0, 0.0, k) + out_(b), lerp(0, -0.12, k), base + lerp(0.06, 3.0, k) + 0.10 * decay(b, 13.4) + (0.12 * abs(math.sin((b - 15) * TAU)) if b > 15 else 0)), (lerp(-PI / 2, 0, k), 0.05 * decay(b, 13.4) + 0.10 * pr(b, 15, 0.3), 0), ONE if 10.45 < b < 15.98 else HIDE
    o = S.put(a, sheet, WHITE, flat=True); say = solid(S, "row", [stand((lambda p: ([(x + 0.18, y, z) for x, y, z in p[0]], p[1]))(slab(1.15, 0.17, 0.16, 0.08, 0.015)))]); tick = solid(S, "tick", [stand(outline([[(-0.17, 0.02), (-0.10, 0.09), (-0.03, 0.02), (0.15, 0.20), (0.22, 0.13), (-0.03, -0.12)]], "tick", 0.16, 0.012))])
    for i, L in enumerate((1.0, 0.8, 0.92)): S.put(say, None, iron, o, loc=(0.18 - 0.575 * (1 - L), -0.02, 0.72 - 0.70 * i), size=(L, 1, 1)); S.put(tick, lambda b, i=i: ((-0.66, -0.03, 0.70 - 0.70 * i), (0, 0, 0), (max(0.001, back(pr(b, 13.6 + 0.3 * i, 0.22), 3)),) * 3), lin("#1E9A62"), o)
    def me(b):
        if b < 4.6: return dict(on=0.001)
        x = track(b, [(4.6, 4.2), (5.4, 2.45, eo), (12.1, 2.45), (12.8, 0.0)]) + out_(b); z = base * pr(b, 12.25, 0.3) + (leap(b, 12.1, 12.8, 0.55) if b < 12.8 else 0) + hop(b, [(10.5, 0.3)]) + (0.12 * abs(math.sin((b - 15) * TAU)) if b > 15 else 0) - (base * smooth(clamp((x - 1.5) / 0.9)) if b > 15 else 0); y = track(b, [(12.1, -0.9), (12.8, 0.05)])
        lk = track(b, [(5.4, (-0.95, 0.3)), (5.9, (-0.95, 0.5)), (6.2, (-0.9, 1), eo), (10.4, (-0.95, 0.0)), (10.55, (0, 0), eo), (11.2, (0, 0)), (11.5, (-0.95, 0.2), eo), (12.6, (-0.9, -0.5)), (13.4, (0, 0.9)), (13.8, (0, 0.9)), (14.4, (0, 0))])
        return dict(x=x, y=y, z=z, look=lk, lid=blink(b, (5.8, 8.6, 11.0, 14.6)) * (0.55 if 9.3 < b < 10.5 else 1), arms=track(b, [(7.2, (0.4, 0.3)), (7.6, (1.4, 1.4)), (10.4, (1.75, 1.75)), (10.9, (0.4, 0.4)), (12.8, (0.6, 0.6)), (13.2, (1.95, 1.95), eo)]), sq=0.06 * (7.3 < b < 10.5) * abs(math.sin(b * 20)) + land(b, 12.8) * 0.8, yaw=track(b, [(4.6, -PI / 2), (5.3, -PI / 2), (5.6, 0)]) if b < 12 else 0, run=b * 1.0 if b < 5.4 or b > 15 else None, wag=0.4 * decay(b, 10.5))
    crowd(S, [(HERO, me, 1.7)], 1.0, (0.86, 0.94, 1.0)); puffs_(S, [(10.5, (1.5 * math.cos(q), 1.5 * math.sin(q), base + 0.1), (1.3 * math.cos(q), 0.9 * math.sin(q), 0.25), 0.24, 1.5) for q in (i / 18 * TAU for i in range(18))], mix(WORLD, WHITE, 0.6)); view(S, H, 9.6, 3.3, up=0.12, move=lambda b: (track(b, [(4.4, 0), (5.6, 0.75, smooth), (11.9, 0.75), (13.0, 0, smooth)]), 0, 0, 1))

# ================================================================== five more minutes
def feet(S):
    H = Hits(); studio(S); [H.add(t, 0, 0, a) for t, a in ((9.0, 0.5), (14.0, 0.5))]; skin_ = lin("#F58F86"); bed, quilt = lin("#F4EBDD"), lin("#7F9BFF"); top = 1.5
    S.put(solid(S, "mattress", [box(6.4, 9, 1.0, 0.32, 8, (0, 5.4, 1.0))]), None, bed, flat=True); S.put(solid(S, "frame", [box(6.8, 9.4, 0.5, 0.14, 4, (0, 5.4, 0.35))] + [box(0.5, 0.5, 0.5, 0.1, 3, (e * 3.0, 1.1, 0.2)) for e in (-1, 1)]), None, lin("#26336F"), flat=True)
    away = lambda b: smooth(pr(b, 9.0, 0.45)) * (1 - back(pr(b, 14.0, 0.5), 1.2))  # under it, and out again
    twitch = lambda b, e: (0.16 * decay(b, 4.0, 16, 4) + 0.20 * decay(b, 5.5, 16, 4)) * (e < 0) + (0.05 * math.sin(b * 30) if 7.0 < b < 9.0 else 0)
    def sole(P):
        d = flesh.egg(P, (0, 0.10, 0.55), (0.56, 0.52, 0.60)); d = flesh.smin(d, flesh.egg(P, (0.03, 0.04, 1.95), (0.80, 0.42, 0.72)), 0.45); d = flesh.smin(d, flesh.cap(P, (0.10, 0.12, 0.6), (0.12, 0.10, 1.9), 0.42, 0.42), 0.3); d = flesh.smin(d, flesh.cap(P, (0, 0.35, 0.5), (0, 3.2, 0.35), 0.44, 0.52), 0.35); return d
    me = S.once("sole", lambda: flesh.skin("sole", sole, (-1.1, -0.8, -0.35), (1.1, 3.4, 2.9), 0.055, clay())); toes = [(-0.56, 2.56, 0.30, 0.40), (-0.12, 2.80, 0.21, 0.30), (0.20, 2.76, 0.19, 0.27), (0.47, 2.62, 0.175, 0.25), (0.70, 2.42, 0.16, 0.22)]
    for e in (-1, 1):  # the big toe is on the inside
        r = S.empty(lambda b, e=e: ((e * lerp(1.12, 0.95, away(b)), 0.55 + 5.0 * away(b), top - 0.12 - 0.75 * away(b)), (-0.12 - 1.25 * away(b) + twitch(b, e), e * (0.16 + 0.05 * math.sin(b * PI / 8 * 2)) + (0.22 * smooth(pr(b, 6.0, 0.3)) * (1 - smooth(pr(b, 6.9, 0.3))) if e > 0 else 0) * math.sin(b * TAU), 0), (e, 1, 1)))
        S.put(me, None, skin_, r)
        for i, (x, z, a, c) in enumerate(toes):
            curl = lambda b, i=i, e=e: 0.55 * max(0, decay(b, 4.0 + 0.03 * i, 13, 3)) * (e < 0) + 0.75 * max(0, decay(b, 5.5 + 0.03 * i, 13, 3)) * (e < 0) + (0.45 * math.sin(b * 22 - i * 1.1) if 7.0 < b < 9.2 else 0) + 0.10 * math.sin(b * PI / 4 + i * 0.5) + 0.5 * math.exp(-((b - 14.9 - 0.06 * i) / 0.25) ** 2) - 0.35 * math.exp(-((b - 15.4) / 0.25) ** 2)
            S.put(solid(S, ("toe", i), [ball(1, 28, a, a * 0.95, c, (0, 0, c * 0.55))]), lambda b, x=x, z=z, curl=curl: ((x, 0.02, z), (curl(b), 0.10 * x, 0), ONE), skin_, r)
    gone = lambda b: smooth(clamp(away(b)))
    N1, N2 = 66, 60; q = S.once("quilt", lambda: mesh("quilt", [(0, 0, 0)] * (N1 * N2), [(j * N1 + i, j * N1 + i + 1, (j + 1) * N1 + i + 1, (j + 1) * N1 + i) for j in range(N2 - 1) for i in range(N1 - 1)], [clay()])); o = S.put(q, None, quilt); w = o.modifiers.new("t", "SOLIDIFY"); w.thickness = 0.26; w.offset = -1
    U, V_ = np.meshgrid(np.linspace(-1, 1, N1), np.linspace(0, 1, N2)); X = U * 3.55; Y = 1.35 + V_ * 8.6
    def cover(b):  # two hills, that sink in as the feet go under, and come up again
        g = gone(b); br = 0.05 * math.sin(b * PI / 4); hill = sum(np.exp(-((X - e * 1.0) / (0.85 + 0.25 * g)) ** 2) for e in (-1, 1)); lump = 0.75 * g * sum(np.exp(-((X - e * 0.95) / 0.9) ** 2 - ((Y - 5.2) / 1.0) ** 2) for e in (-1, 1)); Z = top + 0.30 + (1.12 - 0.72 * g) * hill * (0.75 + 0.25 * np.cos((Y - 1.3) * 0.7)) + lump + br * (Y > 4) * np.minimum(1, Y - 4) * 0.8 + 0.05 * np.sin(X * 3.1 + Y * 1.7) * np.sin(Y * 2.3); s = np.clip((np.abs(X) - 2.75) / 0.8, 0, 1); Z = Z - 1.9 * s ** 1.8; XX = np.sign(X) * np.minimum(np.abs(X), 2.95 + 0.42 * np.minimum(1, s * 1.5)); lip = np.exp(-((Y - 1.35) / 0.22) ** 2); Z = Z + 0.16 * lip
        q.vertices.foreach_set("co", np.stack([XX, Y, Z], -1).astype(np.float32).ravel()); q.update()
    S.each.append(cover)
    disc = lambda b: track(b, [(0, 0.0), (9, 1.0, smooth), (12.5, 1.15), (14, 1.0), (16, 0.0, smooth)]); S.each.append(lambda b: setattr(bpy.data.objects["sun"].data, "energy", 4.6 * (0.72 + 0.36 * disc(b)))); o = S.put(mesh("morning", *lathe([(0.001, 0), (1.55, 0)], 96), [glow("dawn", (1.0, 0.50, 0.05, 1), lambda b: 1.0, S)]), lambda b: ((0.0, 11.0, 3.4 + 3.4 * disc(b)), (PI / 2, 0, 0), ONE), None); o.visible_shadow = False
    def me_(b):
        x = track(b, [(2.9, 0), (3.5, -0.55, eo), (6.0, -0.55), (6.8, 0, eio)]); lk = track(b, [(0.6, (0, 0)), (0.8, (-0.8, 0.9), eo), (1.4, (-0.8, 0.9)), (1.6, (0.8, 0.9), eo), (2.1, (0.8, 0.9)), (2.3, (0, 0), eo), (2.9, (0, 0)), (3.1, (-0.95, 0.7), eo), (6.2, (-0.95, 0.7)), (6.6, (0, 0)), (9.2, (0, 0)), (9.6, (0, 0)), (14.0, (0, 0)), (14.15, (0, 0.95), eo), (14.9, (0, 0.95)), (15.2, (0, 0), eo)]); tick_ = 7.0 < b < 9.0
        ar = track(b, [(3.4, (0.2, 0.2)), (3.7, (1.3, 0.2)), (3.95, (1.65, 0.3), ei), (4.4, (0.3, 0.3)), (5.2, (1.3, 0.3)), (5.45, (1.75, 0.3), ei), (5.9, (0.3, 0.3)), (6.8, (0.4, 0.4)), (7.0, (1.55, 1.55)), (9.0, (1.55, 1.55)), (9.3, (1.95, 1.95), eo), (10.4, (1.8, 1.8)), (10.8, (0.6, 0.6)), (14.0, (0.3, 0.3)), (14.2, (0.9, 0.9), eo), (15.0, (0.2, 0.2))]) if not tick_ else (1.55 + 0.3 * math.sin(b * 26), 1.55 - 0.3 * math.sin(b * 26))
        if 10.9 < b < 12.4: ar = (0.75 + 0.25 * math.sin(b * TAU * 2), 0.75 - 0.25 * math.sin(b * TAU * 2))
        return dict(x=x, y=-0.75, z=top - 1.5 + 0.62 + hop(b, [(9.05, 0.35), (14.0, 0.25)]), look=lk, lid=blink(b, (2.6, 12.6)) * track(b, [(14.9, 1), (15.2, 0.42, eo), (15.7, 0.42), (15.95, 1)]), arms=ar, long=(track(b, [(3.5, 1), (3.95, 1.7, ei), (4.3, 1), (5.2, 1), (5.45, 1.8, ei), (5.8, 1)]) if b < 6.5 else 2.5 if tick_ else 1, 2.5 if tick_ else 1), lean=track(b, [(3.6, 0), (3.95, -0.15), (4.4, 0), (5.2, 0), (5.45, -0.18), (5.9, 0)]), sq=0.05 * tick_ * math.sin(b * 26) + land(b, 9.6, 14.5) * 0.6 + track(b, [(14.9, 0), (15.2, 0.16, eo), (15.7, 0.16), (16, 0)]), wag=0.5 * decay(b, 9.05) + (0.15 * math.sin(b * 26) if tick_ else 0))
    S.put(solid(S, "stool", [lathe([(0.001, 0), (0.95, 0), (1.02, 0.08), (1.02, 0.5), (0.92, 0.62), (0.001, 0.62)], 64)]), lambda b: ((0, -0.75, 0), NO, (1.25, 1.0, 1.0)), lin("#26336F"), flat=True)
    crowd(S, [(HERO, me_, 1.7)]); view(S, H, 9.4, 3.35, up=0.13, y=0.4)

# ================================================================== there is a sea in it
def trunk(S):
    H = Hits(); studio(S); [H.add(t, 0, 0, a) for t, a in ((7.0, 0.5), (12.6, 0.9))]; shell, inside = lin("#1F8A8C"), lin("#FFE9C9"); sea = lin("#1F6FE0"); w, d, h = 3.7, 2.3, 0.95
    go = lambda b: track(b, [(13.4, 0), (15.0, 6.2, ei)]) if b < 15 else track(b, [(15.0, -6.2), (15.62, 0, eo)]); leg = lambda b: track(b, [(12.9, 0), (13.3, 1.0, back), (15.6, 1.0), (15.82, 0, ei)]); wob = lambda b: 0.07 * math.sin((b - 13.4) * TAU * 1.5) if 13.4 < b < 15.62 else 0
    root = S.empty(lambda b: ((go(b), 0, leg(b) + (0.08 * abs(math.sin((b - 13.4) * TAU * 1.5)) if 13.4 < b < 15.62 else 0) + 0.10 * max(0, decay(b, 12.6))), (0, wob(b), 0), HIDE if 14.85 < b < 15.1 else ONE)); op = lambda b: track(b, [(1.6, 0), (2.4, 1.75, back), (12.2, 1.75), (12.6, 0, ei)]) - (0.10 * max(0, decay(b, 12.6, 16, 6)) if b > 12.6 else 0)
    def tub(k, deep): V, F = outline([rrect(-w / 2 + 0.05, w / 2 - 0.05, -d / 2 + 0.05, d / 2 - 0.05, 0.34), rrect(-w / 2 + 0.17, w / 2 - 0.17, -d / 2 + 0.17, d / 2 - 0.17, 0.24)], k, deep, 0.045, 4); return [(x, y, z + deep / 2) for x, y, z in V], F
    flat_ = lambda k, z, t=0.10: (lambda p: ([(x, y, q + z) for x, y, q in p[0]], p[1]))(slab(w, d, t, 0.38, 0.045)); trim = lin("#FFD35A")
    S.put(solid(S, "low", [tub("low", h), flat_("f", 0.035)]), None, shell, root, flat=True); lid = S.empty(lambda b: ((0, d / 2, h), (-op(b), 0, 0), ONE)); lid.parent = root
    S.put(solid(S, "up", [(lambda p: ([(x, y - d / 2, z) for x, y, z in p[0]], p[1]))(tub("up", 0.55)), (lambda p: ([(x, y - d / 2, z) for x, y, z in p[0]], p[1]))(flat_("g", 0.53))]), None, shell, lid, flat=True); S.put(solid(S, "line", [(lambda p: ([(x, y - d / 2, z) for x, y, z in p[0]], p[1]))((lambda s: ([(x, y, z + 0.435) for x, y, z in s[0]], s[1]))(slab(w - 0.36, d - 0.36, 0.05, 0.24, 0.02)))]), None, lin("#FFB98A"), lid)
    for e in (-1, 1): S.put(solid(S, "latch", [box(0.34, 0.10, 0.42, 0.045, 3, (0, 0, 0.12))]), lambda b, e=e: ((e * 1.05, -d / 2 - 0.05, h - 0.1), (track(b, [(0.9 + 0.35 * (e > 0), 0), (1.05 + 0.35 * (e > 0), 1.35, eo), (12.7, 1.35), (12.85, 0, ei)]), 0, 0), ONE), trim, root)
    S.put(solid(S, "handle", [tube([(-0.55, 0, 0), (-0.5, -0.22, 0), (-0.35, -0.30, 0), (0.35, -0.30, 0), (0.5, -0.22, 0), (0.55, 0, 0)], 0.075, 12)]), None, trim, root, loc=(0, -d / 2, h * 0.52))
    for e in (-1, 1): S.put(solid(S, "leg2", [rod(0.13, 0.12, 1.0), ball(0.23, 20, 1, 1.35, 0.7, (0, 0.10, 1.0))]), lambda b, e=e: ((e * 0.85, -0.62, 0.12), (PI, (0.55 * math.sin((b - 13.4) * TAU * 0.75 + (e > 0) * PI) if 13.4 < b < 15.62 else 0), 0), ONE if leg(b) > 0.02 else HIDE), HERO, root)
    n1, n2 = 70, 46; Wx, Wy = np.meshgrid(np.linspace(-w / 2 + 0.18, w / 2 - 0.18, n1), np.linspace(-d / 2 + 0.18, d / 2 - 0.18, n2)); m = mesh("sea", [(0, 0, 0)] * (n1 * n2), [(j * n1 + i, j * n1 + i + 1, (j + 1) * n1 + i + 1, (j + 1) * n1 + i) for j in range(n2 - 1) for i in range(n1 - 1)], [mat("sea", sea, 0.42, 0.15, 5, 0.35)]); S.put(m, None, None, root)
    swim = lambda b: (lambda a: (1.05 * math.sin(a), -0.30 + 0.42 * math.cos(a)))((b - 7.0) * 1.35 + 0.4)
    def waves(b): px, py = swim(b); r = np.hypot(Wx, Wy + 0.2); q = np.hypot(Wx - px, Wy - py); Z = h - 0.17 + 0.045 * np.sin(Wx * 3.2 + b * PI / 2 * 2) + 0.035 * np.sin(Wy * 4.1 - Wx * 1.3 + b * PI / 2 * 3) + (0.20 * math.exp(-(b - 7) * 1.1) * np.sin(r * 7 - (b - 7) * 9) * np.exp(-r * 0.5) if b > 7 else 0) + (0.05 * np.sin(q * 11 - b * 14) * np.exp(-q * 2.2) if 7.6 < b < 12.2 else 0); m.vertices.foreach_set("co", np.stack([Wx, Wy, Z], -1).astype(np.float32).ravel()); m.update()
    S.each.append(waves); show = lambda b, t: 0.001 if b < t or b > 12.35 else max(0.001, back(pr(b, t, 0.6), 2.2) * (1 - ei(pr(b, 11.9, 0.4))))
    S.put(solid(S, "isle", [ball(0.62, 32, 1.15, 0.72, 0.36)]), lambda b: ((-1.02, 0.42, h - 0.14), NO, (show(b, 2.5),) * 3), inside, root); palm = S.empty(lambda b: ((-1.05, 0.42, h + 0.02), (0, 0.05 * math.sin(b * PI / 2) + 0.12 * decay(b, 3.0, 9, 2), 0), (1.7 * show(b, 2.8),) * 3)); palm.parent = root
    S.put(solid(S, "stem", [tube([(0.32 * (k ** 2), 0, 2.05 * k) for k in (i / 14 for i in range(15))], 0.105, 14)]), None, lin("#C9713B"), palm)
    for i in range(7): a = i / 7 * TAU + 0.3; S.put(solid(S, "leaf", [([(x * (0.55 + 0.45 * math.cos((z - 0.55) * 1.7)), y - 0.42 * z * z, z) for x, y, z in ball(0.55, 24, 0.30, 0.10, 1, (0, 0, 0.55))[0]], ball(0.55, 24)[1])]), lambda b, a=a, i=i: ((0.32, 0, 2.03), (0.95 + 0.06 * math.sin(b * PI / 2 + i), 0, a), ONE), lin("#2FA866"), palm)
    o = S.put(mesh("sunny", *ball(0.95, 48), [glow("sunny", (1.0, 0.10, 0.035, 1), lambda b: 1.0, S)]), lambda b: ((0.62, 0.15, track(b, [(2.3, h - 1.15), (4.4, h + 3.1, back), (10.2, h + 3.1), (11.9, h - 1.15, ei)])), NO, ONE if 2.2 < b < 12.2 else HIDE), None, root); o.visible_shadow = False
    def me(b):
        if b < 7: x = track(b, [(0.2, -4.0), (0.8, -2.55, eo), (4.6, -2.55), (5.1, -3.0), (5.9, -2.5, ei)]); jump = b > 5.9; k = pr(b, 5.9, 1.1); z = leap(b, 5.9, 7.0, 2.3, 0, h - 1.4) if jump else hop(b, [(2.45, 0.35)]); lk = track(b, [(0.8, (0.95, -0.2)), (2.0, (0.95, 0.0)), (2.3, (0.95, 0.4)), (3.2, (0.95, 0.9)), (3.9, (0, 0), eo), (4.5, (0, 0)), (4.7, (0.95, 0.2), eo)]); return dict(x=lerp(-2.5, 0.35, k) if jump else x, y=lerp(-0.9, -0.2, k) if jump else -0.9, z=z, look=lk, lid=blink(b, (1.6, 4.2)), arms=track(b, [(0.8, (0.3, 0.9)), (2.3, (0.3, 0.9)), (2.5, (1.8, 1.8), eo), (3.8, (1.3, 1.3)), (4.5, (0.4, 0.4)), (5.7, (0.3, 0.3)), (6.1, (1.95, 1.95), eo)]), yaw=0.25, sq=0.24 * math.exp(-((b - 5.65) / 0.2) ** 2), pitch=lerp(0, 0.0, k), lean=lerp(0, 1.9, smooth(k)) if jump else 0, wag=0.3 * decay(b, 2.45), long=(1, 1.25 if 0.8 < b < 1.5 else 1))
        if b > 12.3: return dict(on=0.001)
        x, y = swim(b); u = smooth(pr(b, 7.45, 0.45)); s = math.cos((b - 7.0) * 1.35 + 0.4); return dict(x=x, y=y, z=h - 0.17 - 0.88 * 1.7 * 0.62 - 1.0 * (1 - u) + 0.05 * math.sin(b * TAU) - 1.0 * ei(pr(b, 11.8, 0.4)), look=track(b, [(8.2, (0, 0)), (8.6, (0, 0.6)), (9.6, (0, 0)), (11, (0, 0.3))]), lid=track(b, [(7.8, 0.3), (8.1, 1.1, eo), (10, 1), (10.2, 0.45), (11.4, 0.45), (11.6, 1)]), arms=(1.6 + 0.35 * math.sin(b * TAU), 1.6 - 0.35 * math.sin(b * TAU)), yaw=0.35 * s, tilt=0.12 * s, on=1 if b > 7.35 else 0.001)
    crowd(S, [(HERO, me, 1.7)], 1.0, (0.86, 0.94, 1.0)); bits(S, 7.0, (0.35, -0.2, h), 34, 0.13, sea, 5.2, 1.5, 3.4, 2.3); bits(S, 7.05, (0.35, -0.2, h), 16, 0.09, mix(sea, WHITE, 0.7), 4.4, 1.9, 3.4, 2.2, 5); puffs_(S, [(12.6, (1.9 * math.cos(q), -0.3 + 1.2 * math.sin(q), 0.15), (0.9 * math.cos(q), 0.6 * math.sin(q), 0.15), 0.17, 1.2) for q in (i / 14 * TAU for i in range(14))], mix(WORLD, WHITE, 0.5)); view(S, H, 9.9, 3.15, up=0.22, x=-0.35)

# ================================================================== there is always room
def sofa(S):
    H = Hits(); studio(S); cloth, dark = lin("#F5B93A"), lin("#5B3A1E"); G_ = [(0, 0), (1, 0), (-1, 0), (0.5, 1), (-0.5, 1), (1.42, 1), (-1.42, 1), (0, 2), (0.95, 2), (-0.95, 2), (0.48, 3), (-0.48, 3), (0, 4)]; T_ = [0] + [1 + 0.5 * i for i in range(12)]; sit = 0.92; dz = 0.98; k0 = 1.42; BIG = 9.0
    [H.add(t, 0, 0, 0.12) for t in T_[1:]]; H.add(BIG, 0, 0, 1.4); H.add(16.0, 0, 0, 1.0); H.add(18.0, 0, 0, 0.3)
    SEAT = [(0, -0.95, 1.02), (1.95, 0.0, 1.62), (-1.95, 0.0, 1.62), (1.28, -0.35, 0.70), (-1.28, -0.35, 0.70), (1.36, 0.80, 2.08), (-1.36, 0.80, 2.08), (0, -0.3, 3.50), (1.95, 0.0, 2.72), (-1.95, 0.0, 2.72), (0.60, -0.3, 4.36), (-0.60, -0.3, 4.36), (0, -0.3, 4.70)]; BACK = [11 + 0.17 * i for i in range(13)]; [H.add(t, 0, 0, 0.10) for t in BACK]
    sag = lambda b: 0.16 * (track(b, [(1, 0.08), (7, 0.75), (8.9, 0.75), (9.0, 2.3, eo), (9.35, -1.3, eio), (9.8, 0.35), (10.2, 0.2), (11, 0.2), (13.2, 0.8), (15.9, 0.8), (16.1, -0.6, eo), (16.6, 0), (18, 0), (18.12, 0.5, eo), (18.5, 0.0), (19, 0.08)]) + sum(0.35 * decay(b, t, 14, 5) for t in T_[1:]) + sum(0.25 * decay(b, t, 14, 5) for t in BACK))
    S.put(solid(S, "arms", [box(0.62, 1.7, 1.35, 0.27, 8, (e * 1.98, 0.1, 0.95)) for e in (-1, 1)]), lambda b: ((0, 0, 0), (0, 0, 0), (1 + 0.10 * sag(b), 1, 1 - 0.25 * sag(b))), cloth, flat=True); S.put(solid(S, "back", [box(3.9, 0.62, 1.75, 0.27, 8, (0, 0.78, 1.25))]), lambda b: (NO, NO, (1, 1, 1 - 0.15 * sag(b))), cloth, flat=True); S.put(solid(S, "under", [box(3.7, 1.5, 0.45, 0.12, 4, (0, 0.1, 0.42))]), None, cloth, flat=True)
    for x in (-1, 1): S.put(solid(S, "cushion", [box(1.68, 1.45, 0.46, 0.18, 7)]), lambda b, x=x: ((x * 0.84, -0.03, 0.80 - 0.7 * sag(b)), (0, -x * 0.35 * sag(b), 0), (1, 1, 1 - 0.6 * sag(b))), mix(cloth, WHITE, 0.10), flat=True); [S.put(solid(S, "peg", [rod(0.09, 0.07, 0.28)]), None, dark, loc=(x * 1.8, y, 0.02)) for y in (-0.5, 0.7)]
    cols = [HERO, ALL8[1], ALL8[2], ALL8[3], ALL8[7], ALL8[5], ALL8[4], ALL8[2], ALL8[0], ALL8[3], ALL8[4], ALL8[5], ALL8[7]]; L = []
    for i, ((gx, gz), t) in enumerate(zip(G_, T_)):
        x0 = gx * 1.02; z0 = sit + gz * dz - 0.27; ph = hsh(i) * 6; up_ = 3.5 + 3.5 * hsh(i * 3 + 1); side = (gx + 0.3 * (hsh(i * 7) - 0.5)) * 1.2
        def f(b, i=i, x0=x0, z0=z0, t=t, ph=ph, up_=up_, side=side, gz=gz):
            sway = 0.05 * gz * math.sin(b * PI + 0.4 * gz) * pr(b, 4, 2) if b < BIG else 0; sg = 0.7 * sag(b) * 1.0 + (0.22 * gz * max(0, 1 - (b - BIG) / 0.35) if BIG <= b < BIG + 0.35 else 0); wait = track(b, [(6.9, (0, 0)), (7.4, (0, 0.95) if gz < 4 else (0, 0.9), eo), (8.9, (0, 0.95))])
            if i == 0 and b >= 17.0: return dict(x=0, y=-0.12, z=lerp(9, z0, ei(pr(b, 17.0, 1.0))) if b < 18 else z0 - 0.7 * sag(b), look=track(b, [(18.3, (0, 0.6)), (18.8, (0, 0), eo)]), lid=blink(b, (19.2,)) * (1.15 if b < 18.6 else 1), arms=track(b, [(18, (1.9, 1.9)), (18.3, (0.5, 0.5)), (20, (0.5, 0.7))]), kick=0.25 * decay(b, 18), sq=land(b, 18), wag=0.5 * decay(b, 18))
            if b < t - 0.8 or b > 17.2: return dict(on=0.001)
            if b > 10.2:  # and it rains them, and there is room after all
                sx, sy, sz = SEAT[i]; u = BACK[i]; zz = sz - (0.7 * sag(b) if sz < 1.5 else 0.30 * sag(b) if abs(sx) < 1 else 0)
                if b < u - 0.75: return dict(on=0.001)
                if b < u: return dict(x=sx, y=sy, z=zz + 10 * (1 - ((b - u + 0.75) / 0.75) ** 2), arms=(1.9, 1.9), look=(0, -0.7), kick=0.5 * math.sin(b * 22 + i), size=0.86, lean=0.25 * math.sin(b * 9 + i))
                if b < 16.0: return dict(x=sx, y=sy, z=zz, size=0.86, look=track(b, [(u + 0.2, (0, 0)), (u + 0.5, (0.9 * (1 if sx < 0 else -1) if sx else 0, -0.3 if sz > 2 else 0.6), eo), (13.7, (0.9 * (1 if sx < 0 else -1) if sx else 0, 0)), (13.95, (0, 0), eo), (15.0, (0, 0)), (15.2, (0.9 * (1 if sx < 0 else -1) if sx else 0, -0.8 if sz > 3 else 0.5), eo)]), lid=blink(b, (14.5,)) * (1.18 if b > 15.2 else 1), arms=track(b, [(u, (1.9, 1.9)), (u + 0.4, (0.6, 0.6)), (13.8, (0.6, 0.6)), (14.0, (0.3, 1.6) if i % 2 else (1.6, 0.3), eo), (14.9, (0.6, 0.6)), (15.3, (1.2, 1.2))]), sq=land(b, u) * 0.9 + 0.10 * land(b, *[w_ for w_ in BACK if w_ > u]), wag=0.3 * decay(b, u), lean=0.04 * math.sin(b * PI + i))
                q = b - 16.0; return dict(x=sx + sx * q * 1.5 + 0.8 * (hsh(i * 9) - 0.5) * q, y=sy - q * hsh(i), z=sz + (14 + 5 * hsh(i * 3)) * q, size=0.86, arms=(1.95, 1.95), look=(0, -0.5), lid=1.2, lean=3 * q * (hsh(i * 5) - 0.5), kick=0.5 * math.sin(b * 25))
            if b < t: return dict(x=x0, y=-0.12 - 0.1 * gz, z=z0 - 0.7 * sag(b) + 9 * (1 - ((b - t + 0.8) / 0.8) ** 2) - 0.0, arms=(1.8, 1.8), look=(0, -0.6), kick=0.4 * math.sin(b * 20))
            if b < BIG + 0.3: near = [u for u in T_[i + 1:] if 0 < b - u < 0.5]; lk = wait if b > 6.9 else ((0.7 * math.sin(ph + 2.2 * math.floor(b * 0.8 + hsh(i))), 0.3 * math.cos(ph + 1.7 * math.floor(b * 0.8 + hsh(i)))) if i else (track(b, [(0.3, (0, 0)), (0.6, (0.9, 0.7), eo), (1.0, (0.95, 0)), (1.5, (-0.95, 0.5), eo), (2.2, (-0.95, 0)), (2.6, (0, 0.9), eo), (3.5, (0, 0.9)), (4.0, (0, 0))]))); return dict(x=x0 + sway * 1.2, y=-0.12 - 0.1 * gz, z=z0 - sg, look=lk, lid=blink(b, (3 + ph * 0.6, 6 + ph * 0.25)) * (1.15 if b > 8 else 1), arms=(0.5 + 0.2 * math.sin(b + ph), 0.5 + 0.2 * math.cos(b + ph)) if b < BIG else (1.7, 1.7), lean=0.3 * sway + 0.10 * gx * (gz > 0) * 0.5, sq=land(b, t or -9) * 0.8 + (0.38 * math.exp(-((b - BIG - 0.1) / 0.14) ** 2)) + sum(0.05 * decay(b, u, 14, 5) for u in near), kick=0.10 * math.sin(b * 3 + ph) * (gz == 0) * min(1, b), wag=0.3 * decay(b, t or -9))
            q = b - BIG - 0.3; return dict(x=x0 + side * q * 1.6, y=-0.12 - 0.1 * gz - 0.9 * q * hsh(i), z=z0 + (11 + up_) * q - 3.2 * q * q, arms=(1.9, 1.9), look=(0, 0.3), lid=1.15, lean=2.6 * q * (1 if hsh(i * 5) > 0.5 else -1) * (0.4 + hsh(i)), kick=0.5 * math.sin(b * 25))
        L.append((cols[i], f, k0))
    def big(b):  # and then somebody sits down who is rather large
        if b < BIG - 0.7 or b > 16.9: return dict(on=0.001)
        if b < BIG: return dict(z=lerp(13, sit + 1.0, ei(pr(b, BIG - 0.7, 0.7))), y=-0.3, arms=(1.7, 1.7), look=(0, -0.7))
        if b < BIG + 0.35: return dict(z=lerp(sit + 1.0, sit - 0.55, eo(pr(b, BIG, 0.15))), y=-0.3, sq=0.2 * math.exp(-((b - BIG - 0.1) / 0.15) ** 2), arms=(1.3, 1.3))
        z = sit - 0.55 - 0.3 * sag(b); return dict(z=z + (15 * (b - 16) if b > 16 else 0), y=-0.3, look=track(b, [(9.9, (0, 0.95)), (11.0, (0, 0.95)), (11.3, (-0.9, 0.2), eo), (11.9, (-0.9, 0.2)), (12.1, (0.9, 0.2), eo), (12.6, (0.9, 0.2)), (12.8, (0, 0.95), eo), (13.6, (0, 0.95)), (13.95, (0, 0), eo), (15.0, (0, 0)), (15.4, (0, 0.5))]), lid=blink(b, (14.5,)) * track(b, [(15.0, 1), (15.5, 0.35), (15.8, 0.10), (16.0, 1.15, eo)]), arms=track(b, [(9.4, (1.0, 1.0)), (9.9, (0.45, 0.45)), (15.0, (0.45, 0.45)), (15.8, (0.9, 0.9)), (16.0, (1.9, 1.9), eo)]), sq=track(b, [(15.0, 0), (15.8, -0.10), (15.95, 0.22, ei), (16.1, -0.1, eo)]) + 0.02 * (15.3 < b < 15.9) * math.sin(b * 40) + sum(0.02 * decay(b, u, 14, 5) for u in BACK), wag=0.3 * decay(b, BIG))
    crowd(S, L + [(ALL8[5], big, 3.6)], 1.0); view(S, H, 9.8, 3.55, up=0.10)

# ================================================================== half of somebody
def clipped(S, P, n, col, fn, size):  # somebody of whom only that can be seen which is on this side of a plane
    keep, was = dict(MAT), S.cache; MAT.clear(); S.cache = {}; have = set(bpy.data.objects)
    for m in (paint(), cream(), ink()):
        N_, L = m.node_tree.nodes, m.node_tree.links; o = next(x for x in N_ if x.type == "OUTPUT_MATERIAL"); p = next(x for x in N_ if x.type == "BSDF_PRINCIPLED"); g, v, d, t, x = (N_.new(u) for u in ("ShaderNodeNewGeometry", "ShaderNodeVectorMath", "ShaderNodeMath", "ShaderNodeBsdfTransparent", "ShaderNodeMixShader")); v.operation = "DOT_PRODUCT"; v.inputs[1].default_value = n; d.operation = "GREATER_THAN"; d.inputs[1].default_value = Vector(P).dot(Vector(n)); L.new(g.outputs["Position"], v.inputs[0]); L.new(v.outputs["Value"], d.inputs[0]); L.new(d.outputs[0], x.inputs[0]); L.new(t.outputs[0], x.inputs[1]); L.new(p.outputs[0], x.inputs[2]); L.new(x.outputs[0], o.inputs[0])
    bot(S, col, fn, size); MAT.clear(); MAT.update(keep); S.cache = was; return [o for o in bpy.data.objects if o not in have and o.type == "MESH"]
def rope(name, n, sides, m):  # a tube whose way is told anew for every picture
    me = mesh(name, [(0, 0, 0)] * (n * sides), [(i * sides + a, i * sides + (a + 1) % sides, (i + 1) * sides + (a + 1) % sides, (i + 1) * sides + a) for i in range(n - 1) for a in range(sides)], [m]); A = np.arange(sides) / sides * TAU
    def lay_(C, r):
        T = np.gradient(C, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-9; u = np.cross(T, (0.02, 1.0, 0.013)); u /= np.linalg.norm(u, axis=1, keepdims=True) + 1e-9; v = np.cross(T, u); r = np.broadcast_to(np.asarray(r, float), (n,))[:, None, None]; V = C[:, None] + r * (np.cos(A)[None, :, None] * u[:, None] + np.sin(A)[None, :, None] * v[:, None]); me.vertices.foreach_set("co", V.astype(np.float32).ravel()); me.update()
    return me, lay_
def half(S):
    H = Hits(); studio(S, 9.0); [H.add(t, 0, 0, a) for t, a in ((6.0, 0.35), (12.0, 0.6))]; case_, face = lin("#2A2350"), (1.0, 0.93, 0.78, 1); desk = 2.75
    a1 = math.radians(52); d1 = Vector((math.cos(a1), math.sin(a1), 0)); P1 = Vector((-0.85, 0.2, 0)); n2 = Vector((-0.24, -0.97, 0)).normalized(); P2 = Vector((0.75, 3.1, desk)); y1, y2 = math.atan2(d1.x, -d1.y), math.atan2(n2.x, -n2.y); k1, k2 = 1.65, 2.35
    S.put(solid(S, "desk", [box(5.6, 3.6, desk, 0.16, 5, (0, 0, desk / 2))]), None, mix(WORLD, lin("#4A35B8"), 0.55), loc=(0.75, 3.4, 0), flat=True); shine = glow("shine", face, lambda b: 1.25 + 0.5 * max(0, decay(b, 2.6, 9, 3)) + 0.4 * max(0, decay(b, 8.7, 9, 3)), S)
    def screen(k, P, n, w, h, foot):
        r = S.empty(lambda b: ((P.x, P.y, P.z), (0, 0, math.atan2(n.x, -n.y)), ONE)); S.put(solid(S, k, [([(x, y + 0.115, z + h / 2 + foot) for x, y, z in stand(slab(w + 0.24, h + 0.24, 0.2, 0.26))[0]], stand(slab(w + 0.24, h + 0.24, 0.2, 0.26))[1])] + ([box(1.3, 0.9, 0.14, 0.06, 3, (0, 0.35, 0.07)), box(0.36, 0.2, foot + 0.3, 0.06, 3, (0, 0.32, foot / 2))] if foot > 0.2 else [])), None, case_, r, flat=True)
        V, F = stand(slab(w, h, 0.02, 0.18, 0.004)); S.put(mesh(k + "s", [(x, y + 0.004, z + h / 2 + foot) for x, y, z in V], F, [shine]), None, None, r)
    screen("phone", P1, -d1, 1.75, 2.9, 0.13); screen("computer", P2, n2, 4.3, 2.85, 0.13)
    U = lambda b: track(b, [(0, -3.3), (2.3, -0.05, lambda k: k), (2.6, 0.10, eo), (5.98, 0.10), (6.1, 0.19, eo), (6.7, 0.12), (8.4, 0.12), (8.8, 0.02), (9.8, 1.15, eio)]); walk = lambda b: b * 1.25 if b < 2.35 else None; poke = lambda b: track(b, [(4.9, 0), (5.7, 0.86, smooth), (5.85, 0.80), (6.0, 1.0, ei), (6.25, 0.55, eo), (6.8, 0.0, smooth)])
    lk = lambda b: track(b, [(2.7, (0, 0)), (2.9, (0.9, 0), eo), (3.3, (0.9, 0)), (3.5, (-0.9, 0), eo), (3.8, (-0.9, 0)), (4.1, (-0.8, -0.95), eo), (6.0, (-0.8, -0.95)), (6.1, (0, 0.5), eo), (7.0, (-0.8, -0.95), eo), (7.7, (-0.8, -0.95)), (7.95, (0, 0), eo), (10.4, (0, 0))]); body = lambda b: dict(sq=0.10 * decay(b, 2.45) - 0.10 * decay(b, 6.0), wag=0.5 * decay(b, 6.0) + 0.2 * decay(b, 2.45), kick=0.45 * decay(b, 6.0, 22, 3) + (0.22 * math.sin(b * 9) if 3.0 < b < 5.8 else 0))
    def A(b): p = P1 + d1 * (U(b) - 0.20 * pr(b, 2.0, 0.6) * (1 - pr(b, 8.8, 0.3))) * k1 * 0.8; return dict(x=p.x, y=p.y, z=0.13 + hop(b, [(6.0, 0.25)]) if b > 1.9 else 0.13 * pr(b, 1.7, 0.2), yaw=y1, run=walk(b), arms=(0.4, 0.4), on=1 if b < 9.9 else 0.001, **body(b))
    def B(b): p = P2 + n2 * U(b) * k2 * 0.8; return dict(x=p.x, y=p.y, z=P2.z + 0.13 * (1 - pr(b, 9.0, 0.3)) + hop(b, [(6.0, 0.18), (9.95, 0.16)]), yaw=y2, look=lk(b), lid=blink(b, (3.65, 8.1, 10.3)) * (1.2 if 4.1 < b < 4.9 or 6.0 < b < 6.9 else 1), arms=track(b, [(2.6, (0.5, 0.5)), (4.7, (0.5, 0.5)), (4.95, (0.02, 0.6)), (6.75, (0.02, 0.6)), (7.0, (0.5, 0.5)), (7.9, (0.5, 0.5)), (8.1, (1.0, 1.0), eo), (8.5, (0.4, 0.4)), (9.9, (0.5, 0.5)), (10.1, (1.8, 1.8), eo), (10.7, (0.6, 0.6))]), long=(0.05 if 4.95 < b < 6.75 else 1, 1), run=(b - 8.8) * 1.4 if 8.8 < b < 9.75 else None, tilt=track(b, [(3.9, 0), (4.2, 0.20, eo), (5.9, 0.20), (6.1, 0, eo), (6.9, 0), (7.1, 0.15, eo), (7.7, 0.15), (7.95, 0)]), on=1 if b > 1.9 and b < 11.0 else 0.001, **body(b))
    E = P2 + n2 * 1.15 * k2 * 0.8; St = P1 + d1 * -3.3 * k1 * 0.8
    def C(b):  # jumps off the desk, is small again, and goes in once more
        if b < 11.0: return dict(on=0.001)
        k = pr(b, 11.0, 1.0); L_ = Vector((1.55, -2.6, 0)); s = lerp(k2 / k1, 1, smooth(k))
        if b < 12: p = E.lerp(L_, k); return dict(x=p.x, y=p.y, z=lerp(desk, 0, k) + 4 * 0.9 * k * (1 - k), size=s, yaw=lerp(y2, 0, k), arms=(1.9, 1.9), look=(0, -0.6), kick=0.3 * math.sin(b * 20))
        m = eio(pr(b, 13.0, 2.6)); p = L_.lerp(St, m); return dict(x=p.x, y=p.y, z=0.10 * abs(math.sin((b - 13) * TAU)) if 13 < b < 15.6 else 0, yaw=track(b, [(12.6, 0), (13.0, -PI / 2), (15.4, -PI / 2), (16.0, y1 - TAU)]) , run=(b - 13) * 1.0 if 13 < b < 15.6 else None, look=track(b, [(12, (0, 0)), (12.5, (0, 0))]), lid=blink(b, (12.5,)), sq=land(b, 12), arms=track(b, [(12, (1.6, 1.6)), (12.4, (0.4, 0.4))]), wag=0.5 * decay(b, 12))
    obs = clipped(S, P1, -d1, HERO, A, k1) + clipped(S, P2, n2, HERO, B, k2); c = bpy.data.collections.new("halves"); [c.objects.link(o) for o in obs]; o = lamp(S, (-3.5, -10, 7), (0, 0, 2), 3.0, 260, (0.98, 0.95, 0.90)); o.light_linking.receiver_collection = c; o.visible_camera = False; crowd(S, [(HERO, C, k1)])
    me, lay_ = rope("reach", 40, 12, paint()); arm = S.put(me, None, HERO); hand_ = S.put(solid(S, "fist", [ball(1, 24)], paint), None, HERO); q = np.linspace(0, 1, 40)[:, None]
    def reach(b):
        k = poke(b); arm.hide_render = hand_.hide_render = k < 0.02
        if k < 0.02: return
        o = P2 + n2 * (0.10 * k2 * 0.8 + 0.18) + Vector((-0.26, 0, 0.42 * k2 + 0.13)); T_ = P1 - d1 * 0.42 + Vector((0, 0, 0.13 + 0.27 * k1 + 0.05)); m1 = o + Vector((-1.35, -1.2, 0.5)); m2 = T_ + Vector((-0.6, -1.9, 1.3)); O, M1, M2, TT = (np.array(v) for v in (o, m1, m2, T_)); t = q * k; Cc = (1 - t) ** 3 * O + 3 * t * (1 - t) ** 2 * M1 + 3 * t * t * (1 - t) * M2 + t ** 3 * TT; lay_(Cc, 0.075); hand_.location = Cc[-1]; hand_.scale = (0.125,) * 3
    S.each.append(reach); puffs_(S, [(6.0 + 0.03 * i, tuple(P1 - d1 * 0.6 + Vector((0, 0, 0.65))), (0.9 * math.cos(i * 1.05), -0.5, 0.9 * math.sin(i * 1.05) + 0.2), 0.10, 0.9) for i in range(6)], WHITE); view(S, H, 10.4, 3.45, up=0.12, y=0.5, x=0.0)

# ================================================================== what was said, and what was meant
def mumble(S):
    H = Hits(); studio(S); red, dark = lin("#D92B3A"), lin("#3A0F2B"); ink_ = lin("#262F63"); mz = 7.35
    syl = [(0.4, 0.8), (0.9, 0.45), (1.4, 1.0), (1.9, 0.5), (2.4, 0.9), (2.65, 0.4), (3.15, 1.0), (3.65, 0.6), (4.1, 0.85), (4.6, 1.1)]; say = lambda b: 0.06 + sum(a * math.exp(-((b - t) / 0.17) ** 2) for t, a in syl) + 0.35 * math.exp(-((b - 13.9) / 0.2) ** 2); wide = lambda b: 1.62 - 0.38 * min(1, say(b)) + 0.10 * math.sin(b * 9) * min(1, say(b)) + 0.16 * smooth(pr(b, 12.0, 0.5)) * (1 - smooth(pr(b, 14.6, 0.6)))
    n1, n2 = 96, 20; th = np.arange(n1) / n1 * TAU; ph = np.arange(n2) / n2 * TAU; lips = mesh("lips", [(0, 0, 0)] * (n1 * n2), [(i * n2 + a, i * n2 + (a + 1) % n2, ((i + 1) % n1) * n2 + (a + 1) % n2, ((i + 1) % n1) * n2 + a) for i in range(n1) for a in range(n2)], [mat("lips", red, 0.8, 0.22, 9, 0.12)]); S.put(lips); bob = lambda b: 0.08 * math.sin(b * PI / 4) + 0.05 * math.sin(b * 14) * min(1, say(b))
    def talk(b):
        o, w = say(b), wide(b); c, s = np.cos(th), np.sin(th); up_ = s > 0; x = w * c; z = np.sign(s) * np.abs(s) ** 0.8 * np.where(up_, 0.24 + 0.52 * o, 0.27 + 0.72 * o); z = z + up_ * (-0.13 * np.exp(-(x / 0.24) ** 2) + 0.10 * np.exp(-((np.abs(x) - 0.45) / 0.32) ** 2)) * np.abs(s); smile = 0.20 * smooth(pr(b, 12.0, 0.5)) * (1 - smooth(pr(b, 14.6, 0.6))); z = z + smile * (np.abs(c) ** 2) - smile * 0.4; r = 0.09 + np.where(up_, 0.24, 0.31) * np.abs(s) ** 0.65; y = -0.32 * np.abs(s) ** 0.8; R = np.stack([c * 0.55, 0 * c, s], -1); R /= np.linalg.norm(R, axis=1, keepdims=True); C_ = np.stack([x, y, z + mz + bob(b)], -1)
        V = C_[:, None] + r[:, None, None] * (np.cos(ph)[None, :, None] * R[:, None] + np.sin(ph)[None, :, None] * np.array((0, 1.0, 0))[None, None]); lips.vertices.foreach_set("co", V.astype(np.float32).ravel()); lips.update()
    S.each.append(talk); S.put(solid(S, "in", [ball(1, 40, 1, 0.12, 1)]), lambda b: ((0, 0.12, mz + bob(b) - 0.06 * say(b)), NO, (wide(b) * 0.97, 1, 0.22 + 0.62 * say(b))), dark)
    S.put(solid(S, "teeth", [stand(slab(1.7, 0.42, 0.3, 0.18, 0.05))]), lambda b: ((0, -0.05, mz + bob(b) + 0.10 + 0.34 * say(b)), NO, (wide(b) / 1.5, 1, 1)), WHITE); S.put(solid(S, "tongue", [ball(1, 32, 0.72, 0.42, 0.30)]), lambda b: ((0, -0.02, mz + bob(b) - 0.16 - 0.50 * say(b)), NO, (wide(b) / 1.5, 1, 0.7 + 0.5 * say(b))), lin("#F27A8C"))
    Ls = [(5.35, 1), (4.15, -1), (2.95, 1)]; X_ = 1.95; yy = -0.45; W = [(0.05, yy, 1.1), (-1.2, yy, 1.5), (-2.25, yy, 2.9), (-2.45, yy, 4.4), (-2.05, yy, 5.25)]; pts = []
    for i in range(len(W) - 1):  # a soft way up at the side
        p0, p1, p2, p3 = (np.array(W[max(0, min(len(W) - 1, j))]) for j in (i - 1, i, i + 1, i + 2)); pts += [0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3) for t in np.linspace(0, 1, 40, endpoint=False)]
    for i, (z, e) in enumerate(Ls):
        x1 = X_ * e if i < 2 else 0.55; pts += [np.array((x, yy, z)) for x in np.linspace(-X_ * e, x1, 80)]
        if i < 2: zc = (z + Ls[i + 1][0]) / 2; ra = (z - Ls[i + 1][0]) / 2; pts += [np.array((X_ * e + e * ra * math.sin(a) * 0.75, yy, zc + ra * math.cos(a))) for a in np.linspace(0, PI, 40)[1:-1]]
    pts = np.array(pts); sl = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]); LEN = sl[-1]; way = lambda u: np.stack([np.interp(u, sl, pts[:, k]) for k in range(3)], -1); base_ = np.interp(0, [0, 1], [0, 0]); up0 = sl[4 * 40]; ROWS = [(sl[161], sl[239]), (sl[278], sl[357]), (sl[396], sl[475])]  # where the lines are
    N_ = 1500; s_ = np.linspace(0, 1, N_); rng = np.random.default_rng(4); knot = np.zeros((N_, 3))
    for k in range(3): knot[:, k] = sum(a * np.sin(TAU * f * s_ + p) for a, f, p in zip((0.62, 0.42, 0.30, 0.20), rng.uniform((7, 13, 21, 31), (10, 17, 26, 38)), rng.uniform(0, TAU, 4)))
    knot = knot / (0.35 + np.linalg.norm(knot, axis=1, keepdims=True)) * np.array((1.35, 0.95, 1.0)) + np.array((0.0, yy, 1.02)); knot[:, 2] = np.maximum(knot[:, 2], 0.10); born = 0.35 + (1 - s_) * 4.5  # the end that comes out first is the end that is found
    born = 0.35 + s_[::-1] * 4.5; U = lambda b: LEN * smooth(pr(b, 6.2, 5.8)) ** 1.0; me, lay_ = rope("yarn", N_, 8, mat("yarn", ink_, 0.8, 0.2, 30, 0.1)); S.put(me); away = lambda b: 7.5 * ei(pr(b, 14.0, 0.9))
    def yarn(b):
        a = np.clip((b - born) / 0.95, 0, 1)[:, None]; m = np.array((0, -0.35, mz - 0.1 + bob(b))); fall_ = m + (knot - m) * np.concatenate([a ** 1.3, a, a ** 2], 1); wig = 0.35 * np.sin(np.pi * a) * np.stack([np.sin(s_ * 260 + b * 3), 0 * s_, 0.4 * np.cos(s_ * 210)], -1); q = np.clip(a / 0.16, 0, 1); wig[:, 0:1] *= q; wig[:, 1:2] -= 0.72 * q * q * (3 - 2 * q) * (1 - a) ** 1.5; fall_[:, 2:3] += 0.16 * np.sin(np.pi * q); C_ = fall_ + wig; r = np.where(b > born, 0.055, 0.0)
        if b < 6.2:  # it lies on the lower lip, never in it
            o, w = say(b), wide(b); s = np.sqrt(np.clip(1 - (C_[:, 0] / w) ** 2, 0, 1)); zl = mz + bob(b) - s ** 0.8 * (0.27 + 0.72 * o); yl = -0.32 * s ** 0.8; rl = 0.09 + 0.31 * s ** 0.65 + 0.075; dy, dz = -np.abs(C_[:, 1] - yl) - 0.02, C_[:, 2] - zl; d = np.hypot(dy, dz); inn = (d < rl) & (s > 0.05); C_[inn, 1] = (yl + dy / d * rl)[inn]; C_[inn, 2] = (zl + dz / d * rl)[inn]
        pull = U(b); shrink = 1 - 0.35 * pr(b, 6.2, 5); C_ = (C_ - (0, yy, 0.1)) * (shrink, shrink, shrink) + (0, yy, 0.1) if b > 6.2 else C_; u = pull - (1 - s_) * LEN; k = np.clip(u / 1.1 + 1, 0, 1)[:, None]; k = k * k * (3 - 2 * k)
        if b > 6.2: C_ = C_ * (1 - k) + way(np.clip(u, 0, LEN)) * k
        if b > 12.0: C_[:, 2] += 0.13 * decay(b, 12.0, 30, 2.4) * np.sin(np.clip(u - up0, 0, None) / 3.9 * PI)
        C_[:, 0] += away(b) * (1 if b > 14 else 0); r = np.where((b > 11.8) & (u < up0 - 0.3), 0.055 * max(0.0, 1 - (b - 11.8) / 0.4), r)
        if b > 11.98: k = back(pr(b, 11.98, 0.25), 2.0); on = np.zeros(N_, bool); [np.logical_or(on, (u >= p - 0.01) & (u <= q + 0.01), out=on) for p, q in ROWS]; r = np.where(on, 0.055 + 0.055 * k, 0.055 * max(0.0, 1 - 1.6 * pr(b, 11.98, 0.25)))  # and then it is only the lines
        lay_(C_, r if b < 14.95 else 0.0)
    S.each.append(yarn)
    def me_(b):
        if b < 6.2: return dict(x=track(b, [(0, 0.0), (0.8, 0), (1.3, 1.65, eio), (6.0, 1.65), (6.2, 1.2)]), y=-1.0 if b > 1 else lerp(-0.45, -1.0, b), z=hop(b, [(0.85, 0.25), (5.9, 0.3)]), look=track(b, [(0.2, (0, 0.95)), (1.2, (-0.5, 0.95)), (4.9, (-0.6, 0.95)), (5.2, (-0.9, -0.4), eo), (5.6, (0, 0), eo), (6, (-0.9, 0))]), lid=blink(b, (2.2, 5.6)) * (1.12 if 0.5 < b < 5 else 1), arms=track(b, [(0.6, (0.3, 0.3)), (0.9, (1.7, 1.7), eo), (1.5, (1.7, 1.7)), (2.2, (0.6, 0.6)), (5.7, (0.5, 0.5)), (6.1, (1.4, 0.4))]), tilt=0.12 * math.sin(b * PI) * (1.5 < b < 5), wag=0.2 * sum(decay(b, t) for t, _ in syl))
        if b < 12.0:
            u = U(b); p = way(np.array([u]))[0]; q = way(np.array([min(LEN, u + 0.12)]))[0] - way(np.array([max(0, u - 0.12)]))[0]; e = 1 if q[0] >= 0 else -1; turn = PI / 2 * clamp(q[0] / 0.12, -1, 1); return dict(x=p[0], y=yy, z=p[2] + 0.02, yaw=turn, run=u * 0.42, size=0.82, lean=0, pitch=0.0, arms=(0.9, 0.9), look=(0, 0.1), wag=0.25 * math.sin(b * 12))
        p = pts[-1]; return dict(x=p[0] + away(b) if b < 15.0 else lerp(-4.2, 0.0, eo(pr(b, 15.0, 0.95))), y=yy, z=p[2] + 0.02 + hop(b, [(12.1, 0.45)]) + 0.10 * decay(b, 12.0, 30, 2.4) if b < 15 else 0, size=0.82 if b < 15 else 1, yaw=track(b, [(12.0, PI / 2), (12.35, 0), (13.9, 0), (14.1, PI / 2)]) if b < 15 else (PI / 2 * (1 - smooth(pr(b, 15.7, 0.25)))), run=b if 15 < b < 15.8 else None, on=0.001 if 14.85 < b < 15.1 else 1, look=track(b, [(12.4, (0, 0)), (13.2, (0, 0)), (13.4, (0, 0.95), eo), (13.9, (0, 0.95)), (14, (0, 0)), (15.7, (0, 0)), (15.95, (0, 0.95))]), lid=blink(b, (12.9,)), arms=track(b, [(12.1, (1.9, 1.9)), (12.6, (0.4, 0.4)), (13.8, (0.4, 0.4)), (14.0, (1.9, 1.9), eo), (15, (0.3, 0.3))]), sq=land(b, 12.7) * 0.7)
    crowd(S, [(HERO, me_, 1.6)], 1.0, (0.86, 0.94, 1.0)); view(S, H, 10.4, 4.35, up=0.05)
if __name__ == "__main__":
    t0 = time.time(); os.makedirs(out, exist_ok=True); f1 = min(f1, BEATS * PER - 1); S = Stage(); S.each = []; bpy.context.scene.render.use_persistent_data = False;  # what it remembers of the last picture is wrong as soon as something stops moving
    {k: v for k, v in globals().items() if k in FILMS}[FILM](S); S.bake(f0, f1, PER); sc = bpy.context.scene; I = sc.render.image_settings; I.file_format = "OPEN_EXR"; I.color_depth, I.exr_codec, I.color_mode = "16", "ZIP", "RGB"; print("BUILT", FILM, len(S.things), round(time.time() - t0, 1), flush=True)
    for f in range(f0, f1 + 1, int(opt.get("--step", 1))):
        p = os.path.join(out, f"{f:04d}.exr")
        if os.path.exists(p[:-4] + ".json") and "--again" not in opt: continue
        t = time.time(); sc.frame_set(f); [g(f / PER) for g in S.each]; sc.render.filepath = p; bpy.ops.render.render(write_still=True); json.dump({}, open(p[:-4] + ".json", "w")); print("FRAME", f, round(time.time() - t, 1), flush=True)
