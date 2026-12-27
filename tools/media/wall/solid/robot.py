"""ROBOT. A box to tick, as big as a house, and in front of it a sentence that everybody has agreed to a hundred times. A finger agrees to it. The box says no.
It says no again. Then the lights go out and somebody looks out of the box; they touch, the finger is gone, and the small one goes down to the sentence and
takes one word out of it. Now it is true, the box says yes, and from there on there is no cut: over the letters, through the box, along everything that is
said in there, up to a window somebody is looking in at, into their eye, and in the eye there is a box to tick.
120 beats a minute, 24 pictures a second: a beat is twelve pictures, and thirty-two of them go round. The light of the box is the light of the film: look().
    python robot.py <out dir> <first> <last> [--pct 100] [--spp 10] [--threads 4] [--step 1]"""
import sys, os, time, json; sys.dont_write_bytecode = True; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import bpy
from brick import *; import flesh; from flesh import smin, egg, marching_cubes; from skimage.draw import polygon; from scipy.ndimage import distance_transform_edt, gaussian_filter, map_coordinates, binary_closing
PER, BEATS = 12, 32
SHOTS = [(0, 48), (48, 60), (60, 66), (66, 72), (72, 84), (84, 144), (144, 210), (210, 384)]
A, ZB, ZL, YL, YF, EX = 2.5, 7.4, 2.3, -3.0, -6.6, 4.35  # the box: half as wide, how high; the ledge; where the two lines of the sentence stand; where the ledge ends
YE = 74.0  # the window at the other end
WARM, HOT, SKY, NIGHT = (1, 0.93, 0.84), (1, 0.030, 0.012), (0.035, 0.17, 1), (0.50, 0.70, 1)
mul = lambda c, k: (c[0] * k, c[1] * k, c[2] * k, 1.0); NOS = (4, 5, 5.5, 6); HERO = GOLD

# ------------------------------------------------------------------ what the box thinks
def mood(b):
    """-> what it shines in, how much, and the air"""
    if b < 2.0: return WARM, 1.0
    if b < 2.5: return WARM, 0.45 + 0.35 * math.cos((b - 2) * TAU * 2)
    if b < 7.0: last = max([2.5] + [t for t in NOS if t <= b]); return HOT, 0.62 + 0.55 * math.exp(-(b - last) * 3.2)
    if b < 12: return NIGHT, 0.16 * smooth(pr(b, 7.6, 1.2)) + 0.004
    if b < 18: return WARM, 0.62
    return SKY, 1.15 + 1.1 * math.exp(-(b - 18.3) * 2.2) if b > 18.3 else 0.62 + 1.6 * pr(b, 18, 0.3)
def glow():
    def make():
        m = bpy.data.materials.new("glow"); m.use_nodes = True; n, l = m.node_tree.nodes, m.node_tree.links; n.clear(); o = n.new("ShaderNodeObjectInfo"); e = n.new("ShaderNodeEmission"); u = n.new("ShaderNodeOutputMaterial"); l.new(o.outputs["Color"], e.inputs[0]); l.new(e.outputs[0], u.inputs[0]); m.cycles.emission_sampling = "NONE"; return m
    if "glow" not in MAT: MAT["glow"] = make()
    return MAT["glow"]
def lightbox():  # the same, weaker towards the rim
    if "lightbox" not in MAT:
        m = bpy.data.materials.new("lightbox"); m.use_nodes = True; n, l = m.node_tree.nodes, m.node_tree.links; n.clear(); o = n.new("ShaderNodeObjectInfo"); e = n.new("ShaderNodeEmission"); u = n.new("ShaderNodeOutputMaterial"); c = n.new("ShaderNodeTexCoord"); d = n.new("ShaderNodeVectorMath"); d.operation = "LENGTH"; r = n.new("ShaderNodeMapRange"); r.interpolation_type = "SMOOTHSTEP"
        for i, v in enumerate((0.0, 3.6, 1.35, 0.32)): r.inputs[1 + i].default_value = v
        l.new(c.outputs["Object"], d.inputs[0]); l.new(d.outputs["Value"], r.inputs[0]); l.new(r.outputs[0], e.inputs[1]); l.new(o.outputs["Color"], e.inputs[0]); l.new(e.outputs[0], u.inputs[0]); m.cycles.emission_sampling = "NONE"; MAT["lightbox"] = m
    return MAT["lightbox"]
chalk = lambda: mat("chalk", lin("#E6DECD"), 0.88, 0.25, 9, 0.12, 0.05); concrete = lambda: mat("concrete", lin("#43464E"), 0.9, 0.55, 1.1, 0.15, 0.22)

# ------------------------------------------------------------------ the place
def loop4(a, r, n=9): return [(sx * (a - r) + r * math.cos(t), sz * (a - r) + r * math.sin(t)) for q, (sx, sz) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))) for t in ((q + i / (n - 1)) * PI / 2 for i in range(n))]
def band(a0, a1, r0, r1, y0, y1):  # a frame, with round corners: from a0 to a1 wide, from y0 to y1 deep
    P, Q = loop4(a0, r0), loop4(a1, r1); N = len(P); V = [(x, y0, z) for x, z in P] + [(x, y0, z) for x, z in Q] + [(x, y1, z) for x, z in Q] + [(x, y1, z) for x, z in P]; return V, [(j * N + i, j * N + (i + 1) % N, ((j + 1) % 4) * N + (i + 1) % N, ((j + 1) % 4) * N + i) for j in range(4) for i in range(N)]
def lamp2(S, at, to, size, fn, spread=None, kind=None):
    """fn(b) -> (watts, colour)"""
    o = lamp(S, at, to, size, 100, (1, 1, 1)); o.visible_camera = o.visible_glossy = False
    if spread: o.data.spread = spread
    def f(b): w, c = fn(b); o.data.energy = w; o.data.color = c[:3]
    S.each.append(f); return o
def word(S, text, x0):  # -> [(letter, mesh, middle x, middle z, half as wide, half as high)]
    font = S.once("font", lambda: bpy.data.fonts.load(os.path.join(HERE, "InstrumentSans-Bold.ttf")))
    def lay(t):
        c = bpy.data.curves.new("t", "FONT"); c.font = font; c.body = t; c.size = 3.02; c.resolution_u = 10; c.space_character = 1.03; o = bpy.data.objects.new("t", c); S.col.objects.link(o); bpy.context.view_layer.update(); m = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); V = np.array([v.co[:] for v in m.vertices]); bpy.data.objects.remove(o); return m, V
    def carve(ch, px=0.005, st=0.024, deep=0.43, r=0.05, fat=0.028):  # the shape, how far everything is from it, and a skin where that is nothing: no seams, no blades
        m, V = lay(ch); lo = V.min(0)[:2] - 0.2; n = np.ceil((V.max(0)[:2] + 0.2 - lo) / px).astype(int) + 1; im = np.zeros(n, bool)
        for f in m.polygons: q = (V[list(f.vertices)][:, :2] - lo) / px; a, c = polygon(q[:, 0], q[:, 1], im.shape); im[a, c] = True
        im = binary_closing(im, iterations=1); d = gaussian_filter((distance_transform_edt(~im) - distance_transform_edt(im)).astype(np.float32), 1.6) * px - fat; xs, zs, ys = np.arange(0.12, (n[0] - 1) * px - 0.12, st), np.arange(0.12, (n[1] - 1) * px - 0.12, st), np.arange(-deep - 2 * st, deep + 2.5 * st, st); X, Z = np.meshgrid(xs, zs, indexing="ij"); d2 = map_coordinates(d, [X / px, Z / px], order=1)[..., None] + r; e = np.abs(ys)[None, None] - deep + r
        D = np.minimum(np.maximum(d2, e), 0) + np.hypot(np.maximum(d2, 0), np.maximum(e, 0)) - r; W, F, _, _ = marching_cubes(D, 0, spacing=(st,) * 3); gx, gz = np.gradient(d, px); at = [W[:, 0] / px + 0.12 / px, W[:, 1] / px + 0.12 / px]; a = map_coordinates(d, at, order=1) + r; c = np.abs(W[:, 2] + ys[0]) - deep + r; u, v = np.maximum(a, 0), np.maximum(c, 0); side = (u + v < 1e-6); u, v = np.where(side, a > c, u), np.where(side, a <= c, v)
        G = np.stack([map_coordinates(gx, at, order=1) * u, np.sign(W[:, 2] + ys[0]) * v, map_coordinates(gz, at, order=1) * u], 1); return np.stack([W[:, 0] + lo[0] + 0.12, W[:, 1] + lo[1] + 0.12, W[:, 2] + ys[0]], 1), F, G / np.maximum(1e-6, np.linalg.norm(G, axis=1))[:, None]
    R = []
    for i, ch in enumerate(text):
        if ch == " ": continue
        edge = lay(text[:i + 1])[1][:, 0].max(); V, F, G = S.once(("carved", ch), lambda: carve(ch)); lo, hi = V.min(0), V.max(0); cx, cz = (lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2; x = x0 + edge - (hi[0] - cx) + 0.035 + ((0.17 if i == 1 else 0.15 if i > 1 else 0) if "’" in text else 0)
        m = mesh("letter", np.stack([V[:, 0] - cx, V[:, 2], V[:, 1] - cz], 1).tolist(), [tuple(int(k) for k in f[::-1]) for f in F], [chalk()]); m.normals_split_custom_set_from_vertices(G.tolist()); R.append((ch, m, x, cz, (hi[0] - lo[0]) / 2, (hi[1] - lo[1]) / 2))
    return R
def place(S, gone=False, front=True):
    big = 90; P = loop4(A + 0.02, 0.62); N = len(P); O = [(lambda k: (x * k, z * k))(big / max(abs(x), abs(z))) for x, z in P]; V = [(x, 0, z) for x, z in P] + [(x, 0, z) for x, z in O] + [(x, 1.6, z) for x, z in P]; F = [(i, i + N, (i + 1) % N + N, (i + 1) % N) for i in range(N)] + [(i, (i + 1) % N, (i + 1) % N + 2 * N, i + 2 * N) for i in range(N)]
    S.only = bpy.data.collections.new("wall"); S.only.objects.link(S.put(mesh("face", V, F, [concrete()], soft=False), None, loc=(0, 0, ZB))); dark = mat("joint", lin("#0B0B0D"), 1, spec=0)
    for x in (-17.5, -12.5, -7.5, -2.5, 2.5, 7.5, 12.5, 17.5): [S.put(mesh("joint", *box(0.05, 0.02, z1 - z0, 0.004, 1), [dark]), None, loc=(x, 0, (z0 + z1) / 2)) for z0, z1 in ((-1, ZB - A - 0.3), (ZB + A + 0.3, 60))]
    for z in (ZB - A - 0.42, ZB + A + 0.42, ZB + A + 5.4, ZB + A + 10.4): S.put(mesh("joint", *box(80, 0.02, 0.05, 0.004, 1), [dark]), None, loc=(0, 0, z))
    S.only.objects.link(S.put(mesh("ledge", *box(24, 4.75, ZL, 0.05, 3), [concrete()], soft=False), None, loc=(EX - 12, -2.375, ZL / 2)))
    S.put(mesh("floor", [(-200, -400, 0), (200, -400, 0), (200, 1, 0), (-200, 1, 0)], [(0, 1, 2, 3)], [mat("wet", lin("#1B1C21"), 0.17, 0.08, 0.5, 0.6, 0.3)]))
    X0 = -4.12
    for ch, m, x, z, hw, hh in word(S, "a robot", X0): S.put(m, None, loc=(x, YF, z))
    L = word(S, "I’m not", X0 + 0.02); [S.put(m, None, loc=(x, YL, ZL + z)) for ch, m, x, z, hw, hh in L[:3]]
    if not gone: [S.put(m, None, loc=(x, YL, ZL + z)) for ch, m, x, z, hw, hh in L[3:]]
    return L[3:]
def sign(S, press=None, open_at=99, dark=(7, 12)):
    """The box itself: a frame of light, what is behind it, a cross, a tick."""
    fr = lambda b: mood(b)
    def ring(b): c, k = fr(b); return (0, 0, ZB), NO, ONE, mul((1, 0.075, 0.035) if c is HOT else mix(c, (1, 1, 1), 0.30) if c is SKY else c, (2.0 if b < 2.5 or 12 <= b < 18 else 3.0 if b < 7 else 3.0 if b < 12 else 1.9) * k)
    S.put(mesh("ring", *band(A - 0.02, A + 0.26, 0.60, 0.86, -0.10, 0.1), [glow()], soft=False), ring, (1, 1, 1, 1))
    def face(b):
        c, k = fr(b); hide = dark[0] <= b < dark[1] or b >= open_at; e = 0.13 * k if c is WARM else (0.50 if c is HOT else 0.80) * k; d = press(b) if press else 0
        return (0, 0.38 + 0.22 * d, ZB), NO, (0.001,) * 3 if hide else ONE, mul(c, e)
    P = loop4(A, 0.6); S.put(mesh("face2", [(x, 0, z) for x, z in P], [tuple(range(len(P)))[::-1]], [lightbox()], soft=False), face, (1, 1, 1, 1)); V, F = box(1, 0.16, 0.62, 0.07, 3)
    bar = S.once("bar", lambda: mesh("bar", V, F, [glow()], soft=False))
    for i, a in enumerate((PI / 4, -PI / 4)):
        def cross(b, i=i, a=a):
            on = 2.5 <= b < 7; last = max([2.5] + [t for t in NOS if t <= b]); k = back(pr(b, 2.5 + 0.12 * i, 0.22), 2.5) if b < 4 else 1; j = 0.13 * math.exp(-(b - last) * 5); w = 4.3 * (1 + j) * k; c = mul((1.75, 1.55, 1.45), 1.0 if b < 6.5 else (1 - pr(b, 6.5, 0.5)) ** 2 + 0.01); return (0.05 * j * math.sin(b * 90), 0.22, ZB), (0, a, 0), (w, 1, 1 + j) if on and k > 0.01 else (0.001,) * 3, c
        S.put(bar, cross, (1, 1, 1, 1))
    T = ((-1.45, -0.12), (-0.45, -1.15), (1.55, 1.25))
    for (x0, z0), (x1, z1), t, d in ((T[0], T[1], 18.0, 0.14), (T[1], T[2], 18.12, 0.24)):
        L, a = math.hypot(x1 - x0, z1 - z0), -math.atan2(z1 - z0, x1 - x0); ux, uz = (x1 - x0) / L, (z1 - z0) / L
        def tick(b, x0=x0, z0=z0, L=L, a=a, ux=ux, uz=uz, t=t, d=d): k = eo(pr(b, t, d)); w = (L + 0.5) * k; g = 1 - ei(pr(b, open_at - 0.35, 0.35)); return (x0 + ux * (w / 2 - 0.25), 0.22, ZB + z0 + uz * (w / 2 - 0.25)), (0, a, 0), (max(0.001, w), 1, max(0.001, g)) if k > 0.01 and g > 0.01 else (0.001,) * 3, (1.7, 1.85, 2.1, 1)
        S.put(bar, tick, (1, 1, 1, 1))
def light(S, fill=1.0, close=1.0):
    """The box lights the place; what comes back from the air has its colour; and there is a little of the evening left, from the left."""
    PW = {WARM: 900, HOT: 2300, NIGHT: 900, SKY: 2600}
    def big(b): c, k = mood(b); return PW[c] * k * close, c
    lamp2(S, (0, -0.5, ZB), (0, -10, ZB - 3.4), 4.4, big)
    def spill(b): c, k = mood(b); return PW[c] * k * (0.42 if c in (HOT, SKY) else 0.30) * (0.35 if 7 <= b < 12 else 1), c
    o = lamp2(S, (0, -2.0, ZB), (0, 0, ZB), 1, spill); o.data.type = "POINT"; o.data.shadow_soft_size = 1.4; o.light_linking.receiver_collection = S.only
    def bounce(b): c, k = mood(b); return PW[c] * k * (0.9 if c in (HOT, SKY) else 0.5), mix(c, (1, 1, 1), 0.12)
    lamp2(S, (0, -30, 15), (0, 0, 3), 16, bounce)
    lamp2(S, (-15, -24, 13), (0, -4, 3), 8, lambda b: (fill * (2300 if b < 7 or b >= 12 else 260 + 700 * pr(b, 7.6, 1.5)) * (0.55 if 2.5 <= b < 7 or b > 18.1 else 1), (0.86, 0.92, 1)))
def air(S, fog=(24, 120)):
    sc = bpy.context.scene; T = sc.compositing_node_group.nodes; M = next(n for n in T if n.bl_idname == "ShaderNodeMix"); bg = next(n for n in sc.world.node_tree.nodes if n.type == "BACKGROUND")
    def f(b):
        c, k = mood(b); g = {WARM: 0.012, HOT: 0.055, NIGHT: 0.02, SKY: 0.075}[c] * k; v = tuple(0.0035 * u + g * w for u, w in zip((0.8, 0.95, 1.3), c)); M.inputs[7].default_value = v + (1,); bg.inputs[0].default_value = tuple(q * 0.5 for q in v) + (1,)
        if callable(fog): a, z = fog(b); sc.world.mist_settings.start, sc.world.mist_settings.depth = a, z - a
    S.each.append(f)
SH = 0.90
def arm(S, tip, rot, on=lambda b: True):  # tip(b): where the finger ends
    r = S.empty(lambda b: (tip(b), rot(b) if callable(rot) else rot, (SH,) * 3 if on(b) else (0.001,) * 3))
    for m in flesh.pointing(): S.put(m, None, parent=r)
    return r
def finish(S, fog=(24, 120)): setup(fog=fog if not callable(fog) else (24, 120), air=(0.003, 0.0035, 0.005, 1), **Q); air(S, fog); t = bpy.context.scene.compositing_node_group; t.links.new(next(n for n in t.nodes if n.bl_idname == "ShaderNodeMix").outputs[2], next(n for n in t.nodes if n.bl_idname == "NodeGroupOutput").inputs[0])
FROM = (-0.36, 0.10, 0.90)  # the arm comes from the right, a little from above
def push(b, T): return max([0.0] + [math.exp(-((b - t - 0.02) / 0.10) ** 2) if b < t + 0.02 else math.exp(-(b - t - 0.02) * 7) for t in T])
WTO = (0, 0, 5.3)
def far(b): return track(b, [(0, 96), (1.7, 28.4, lambda k: (1 - (28.4 / 96) ** (1 - (1 - k) ** 1.35)) / (1 - 28.4 / 96)), (4, 26.2, lambda k: k)])  # as fast as it fell out of the eye, and then slower

# ================================================================== 1. a finger agrees
def shot1(S):
    H = Hits(); H.add(2.5, 0, 0, 2.2); place(S); sign(S, lambda b: push(b, (2.0,))); light(S)
    y = lambda b: track(b, [(0.9, -9), (1.75, -1.7, eo), (1.86, -1.9), (2.0, 0.42, ei), (2.12, 0.42), (2.45, -0.4), (2.62, -2.6, eo), (4, -3.2)])
    arm(S, lambda b: (track(b, [(0.9, 9), (1.75, 0.75, eo), (2.0, 0.35), (2.5, 0.35), (2.7, 1.1, eo)]) + 0.0, y(b), ZB - 0.35 + 0.05 * math.sin(b * 3)), lambda b: (FROM[0], FROM[1], FROM[2] + 0.02 * math.sin(b * 2)), lambda b: b > 0.85)
    camera(S, H, lambda b: (0, -far(b), track(b, [(0, 5.3), (1.7, 5.0)])), lambda b: WTO, 40, 0.5, lambda b: (0, YL, 4), None, 0.05); finish(S, lambda b: (far(b) - 6, far(b) + 95))
# ================================================================== 2-5. no, no, no, no
def taps(S, at, to, lens, f, T, focus=None, fill=1.0, back=None, close=1.0):
    H = Hits(); [H.add(t, 0, 0, 1.6) for t in T]; place(S); sign(S, lambda b: push(b, T)); light(S, fill, close)
    def y(b): v = -1.7; return max([-1.75] + [track(b, [(t - 0.28, -1.75), (t, 0.42, ei), (t + 0.08, 0.42), (t + 0.42, -1.75, eo)]) for t in T]) - (back(b) if back else 0)
    arm(S, lambda b: (0.35 + (0.7 * back(b) if back else 0), y(b), ZB - 0.35), FROM); camera(S, H, at, to, lens, f, focus or (lambda b: (0.2, -0.6, ZB - 0.3)), None, 0.10); finish(S)
def shot2(S): taps(S, lambda b: (-3.4 + 0.5 * (b - 4), -12.4 + 0.8 * (b - 4), 0.75), lambda b: (0.5, 0, 6.1), 27, 0.35, (4, 5), lambda b: (0, YL, 4))
def shot3(S): taps(S, lambda b: (-5.2 + 0.8 * (b - 5), -5.0, 8.7), lambda b: (0.5, -1.0, ZB - 0.3), 40, 0.30, (5, 5.5), None, 1.0, None, 0.30)
def shot4(S): taps(S, lambda b: (-2.7, -2.7 + 0.4 * (b - 5.5), 8.5), lambda b: (0.45, -0.75, ZB - 0.35), 46, 0.20, (5.5, 6), None, 1.0, None, 0.22)
def shot5(S): taps(S, lambda b: (0, -15.5 + 1.6 * pr(b, 6, 1), ZB - 0.6), lambda b: (0, 0, ZB - 0.3), 40, 0.5, (6,), None, 1.0, lambda b: 22 * ei(pr(b, 6.12, 0.75)))
# ================================================================== 6. somebody looks out
def shot6(S):
    H = Hits(); place(S); sign(S); light(S); fx = lambda b: track(b, [(8.0, 7), (9.6, 0.95, eo), (10.42, 0.76), (10.5, 0.70), (10.62, 1.3, eo), (11.5, 12, ei)])
    arm(S, lambda b: (fx(b), -0.95 - 0.22 * (fx(b) - 0.7), 5.74 + 0.16 * (fx(b) - 0.7) + 0.03 * math.sin(b * 5)), (-0.16, 0.05, 1.36), lambda b: b > 7.9)
    st = lambda b: dict(x=track(b, [(8.5, -0.75), (9, -0.45, eo), (9.9, -0.45), (10.4, -0.30)]), y=track(b, [(8.2, 1.0), (8.7, -0.75, smooth), (11.55, -0.80), (12, -2.2)]) , z=ZB - A + 0.03 + (0.22 * abs(math.sin(pr(b, 8.2, 0.5) * TAU)) if b < 8.7 else 0) + (0 if b < 11.5 else 1.6 * math.sin(PI * 0.9 * pr(b, 11.5, 0.5)) - 1.8 * pr(b, 11.5, 0.5) ** 2),
        yaw=track(b, [(8.6, -0.1), (9.0, 0.85, eo), (10.7, 0.85), (11.0, -0.2, eo)]), lid=track(b, [(7.45, 0.0), (7.55, 1), (7.9, 1), (7.96, 0.05), (8.04, 1), (10.5, 1), (10.55, 0.15), (10.8, 1)]), look=(track(b, [(7.6, 0), (7.75, 0.8), (8.15, 0.8), (8.25, -0.8), (8.5, 0.4), (10.7, 0.5), (11.0, -0.1)]), track(b, [(9, 0.1), (9.6, 0.35), (10.7, 0.35), (11.0, -0.9)])),
        tilt=track(b, [(9.1, 0), (9.45, 0.32, eo), (9.8, 0.32), (10.1, 0.0)]), reach=(0.0, track(b, [(9.75, 0), (10.4, 1.50, smooth), (10.6, 1.50), (10.85, 0.5)])), long=(1, track(b, [(9.75, 1), (10.4, 1.75, smooth), (10.6, 1.75), (10.85, 1)])), sq=-0.07 * smooth(pr(b, 9.8, 0.5)) * (b < 10.6) + (0.22 * math.exp(-(b - 10.55) * 5) if b > 10.55 else 0) + (0.2 * math.sin(PI * pr(b, 11.25, 0.3))), arms=(0.25, 0.25) if b < 11.5 else (1.6, 1.6), wag=0.5 * math.exp(-max(0, b - 10.5) * 2) * math.sin((b - 10.5) * 13) if b > 10.5 else 0.12 * math.sin(b * 4))
    bot(S, HERO, st, 1.5); sp = lambda b: math.exp(-max(0, b - 10.5) * 6) if b >= 10.46 else 0; at = (0.44, -1.05, 5.70)
    S.put(mesh("spark", *ball(0.10, 20), [glow()]), lambda b: (at, NO, (max(0.001, sp(b)) * 1.1,) * 3, (22, 15, 8, 1)), (1, 1, 1, 1)); p = lamp2(S, at, (0, 0, 6), 0.5, lambda b: (420 * sp(b), (1, 0.72, 0.42))); p.data.type = "POINT"; p.data.shadow_soft_size = 0.2
    lamp2(S, (-5.5, -7, 9.8), (0.3, -0.6, 5.9), 2.4, lambda b: (300 * (0.30 * pr(b, 7.45, 0.08) + 0.70 * smooth(pr(b, 8.0, 0.8))), (1, 0.90, 0.78))); lamp2(S, (0, 1.5, ZB + 1.6), (0, -1.5, ZB - 1.6), 2.6, lambda b: (420 * smooth(pr(b, 7.45, 0.8)), (0.35, 0.55, 1)))
    camera(S, H, lambda b: track(b, [(7, (-2.6, -12.8, 7.0)), (10.4, (-2.2, -9.8, 6.3), smooth), (12, (-2.1, -9.5, 6.2))]), lambda b: (track(b, [(7, 0.0), (10, 0.30)]), -0.8, track(b, [(7, 6.7), (10, 6.05), (11.5, 6.0), (12, 5.7)])), 64, 0.22, lambda b: (-0.2, -0.9, 6.0)); finish(S)
# ================================================================== 7. one word less
def topple(b, t0, c, piv, T=0.5, a0=1.15, g=15.0, floor=0.7):
    """Something tips over an edge at t0 and falls: (x, z, how far round)"""
    def tip(u): a = a0 * (u / T) ** 2.2; dx, dz = c[0] - piv[0], c[1] - piv[1]; return piv[0] + dx * math.cos(a) + dz * math.sin(a), piv[1] - dx * math.sin(a) + dz * math.cos(a), a
    u = b - t0
    if u <= 0: return c[0], c[1], 0.0
    if u < T: return tip(u)
    p, q = tip(T), tip(T - 0.01); v = [(m - n) / 0.01 for m, n in zip(p, q)]; w = u - T; z = p[1] + v[1] * w - g / 2 * w * w
    if z < floor: w = (v[1] + math.sqrt(v[1] ** 2 + 2 * g * (p[1] - floor))) / g; return p[0] + v[0] * w + 0.4 * eo(clamp((u - T - w) / 0.8)), floor + 0.5 * abs(math.sin(PI * clamp((u - T - w) / 0.5))) * (u - T - w < 0.5), PI / 2 + 0.05
    return p[0] + v[0] * w, z, p[2] + min(0.5, v[2] * w * 0.5)
def shot7(S):
    H = Hits(); N, O, T = place(S, True); sign(S); light(S, 0.42); (nx, nz, nw), (ox, oz, ow), (tx, tz, tw) = [(k[2], k[3], k[4]) for k in (N, O, T)]; [H.add(t, nx, ZL, a) for t, a in ((12.02, 0.5), (13, 1.0), (13.5, 1.2), (14, 1.5), (15.25, 1.6), (15.6, 1.4), (16.65, 1.8))]
    shove = lambda b: 0.36 * eo(pr(b, 13, 0.2)) + 0.36 * eo(pr(b, 13.5, 0.2)); go = lambda b: track(b, [(14, 0), (14.2, 0.45, eo), (14.5, 0.45), (15.95, EX - nx - 0.72 + 0.10, lambda k: k ** 1.25)])
    def put(L, f): S.put(L[1], f)
    def fn(b): x = nx + shove(b) + go(b); X, Z, a = topple(b, 15.95, (x, ZL + nz), (EX, ZL)); r = 0.10 * math.exp(-(b - 14) * 5) * math.sin((b - 14) * 14) if b > 14 else 0.05 * sum(math.exp(-(b - t) * 6) * math.sin((b - t) * 16) for t in (13, 13.5) if b > t); return (X, YL, Z + 0.12 * abs(r)), (0, a + r, 0), ONE
    def fo(b):  # it is round, so it rolls
        s = shove(b); x0 = ox + s; k = b - 14; R = N and O[5]; far = EX - x0; d = 0 if k <= 0 else min(far, 0.45 * k / 0.2 if k < 0.2 else 0.45 + (k - 0.2) * 2.5); x = x0 + d
        t1 = 14.2 + (far - 0.45) / 2.5
        if b <= t1: return (x, YL, ZL + oz + (0.06 * math.exp(-(k) * 4) * abs(math.sin(k * 12)) if k > 0 else 0)), (0, d / R, 0), ONE
        w = b - t1; z = ZL + oz - 7.5 * w * w; return (EX + 2.5 * w, YL, max(R, z) if w < 0.62 else R + 0.7 * abs(math.sin((w - 0.62) * 5)) * math.exp(-(w - 0.62) * 2)), (0, (far + 2.5 * w) / R, 0), ONE
    def ft(b): x = tx + shove(b) + 0.16 * eo(pr(b, 14.12, 0.2)); X, Z, a = topple(b, 14.22, (x, ZL + tz), (EX, ZL), 0.55); return (X, YL, Z), (0, a, 0), ONE
    put(N, fn); put(O, fo); put(T, ft); puff(S, 12.02, nx - nw - 0.75, ZL, 1.0, 0.7, CREAM, 8, YL - 0.3); [puff(S, t, x, z, 1.4, a, CREAM, 12, y) for t, x, z, a, y in ((14.0, nx, ZL, 0.8, YL - 0.4), (15.25, EX + 1.2, 0, 1.6, YL - 0.6), (15.62, EX + 1.8, 0, 1.4, YL - 0.6), (16.65, EX + 1.1, 0, 1.8, YL - 0.6))]
    hx = lambda b: nx + shove(b) + go(b) - nw - 0.42
    def me(b):
        hit = [t for t in (13, 13.5, 14)]; back_ = max([0] + [math.sin(PI * clamp((b - t + 0.38) / 0.38)) * (b < t) for t in hit]); push_ = 0.75 if 14.45 < b < 15.95 else 0; x = hx(b) - 0.45 * back_ if b < 15.95 else hx(15.95) + 0.10 * eo(pr(b, 15.95, 0.2)); z = ZL + (fall(b, 12.02, 26, 0.6) if b < 12.02 else 0) + 0.35 * back_ * (b > 13.6) * (b < 14)
        tee = math.sin((b - 15.95) * 15) * math.exp(-(b - 15.95) * 3.2) if b > 15.95 else 0; face = track(b, [(12.2, 0.0), (12.6, 0), (12.8, 1.0, eo), (15.95, 1.05), (16.7, 1.05), (17.0, 0.0, eo)]); dust = math.sin((b - 17) * 26) if 16.95 < b < 17.4 else 0
        return dict(x=x, y=YL - 0.1, z=z, yaw=face, pitch=0.42 * clamp((b - 12.75) / 0.2) * (b < 15.95) * (1 - 1.5 * back_) + 0.35 * tee, sq=(0.36 * math.exp(-(b - 12.02) * 5) * math.cos((b - 12.02) * 9) if b > 12.02 else -0.1) + 0.12 * math.exp(-max(0, b - max([13] + [t for t in hit if t <= b])) * 7) * (b >= 13) * (b < 15), run=(b * 2.2) % 1 if 14.45 < b < 15.95 else None, reach=(1.45, 1.45) if 12.8 < b < 15.95 else ((0.9 + 0.35 * dust, 0.9 - 0.35 * dust) if 16.95 < b < 17.4 else (0, 0)), arms=(1.6, 1.6) if b < 12.05 else (0.1, 0.1) if b < 15.95 else (1.2 + 0.5 * tee, 1.2 - 0.5 * tee) if b < 16.7 else (0.25, 0.25), look=(track(b, [(12.3, 0), (12.45, 0.9), (12.6, 0.9), (12.8, 0.3), (17, 0.1)]), track(b, [(12.7, 0.1), (15.95, 0.1), (16.1, -0.9), (16.7, -0.9), (16.95, 0.2)])), lid=0.12 if any(0 <= b - t < 0.14 for t in hit + [17.05]) else 1, wag=0.6 * tee + 0.2 * math.sin(b * 6))
    bot(S, HERO, me, 1.5); lamp2(S, (-5, -11, 8), (2.4, -3, 3.4), 1.6, lambda b: (760, (1, 0.90, 0.78))); lamp2(S, (9, -1.2, 9), (2, -3, 3), 2, lambda b: (900, (0.42, 0.62, 1)))
    camera(S, H, lambda b: track(b, [(12, (-0.9, -16.8, 6.0)), (14, (0.4, -15.6, 5.7)), (15.5, (2.4, -14.6, 5.4), smooth), (17.5, (2.6, -12.4, 5.2), smooth)]), lambda b: track(b, [(12, (1.15, -3, 3.75)), (14, (1.8, -3, 3.5)), (15.3, (3.2, -3, 2.9), smooth), (16.6, (3.4, -3, 3.0), smooth), (17.5, (3.2, -3, 3.4), smooth)]), 46, 0.25, lambda b: (2, YL, 3), None, 0.07); finish(S)
# ================================================================== 8. yes, and then there is no cut
RINGS = (9.0, 21.0, 33.0, 45.0, 57.0); TR = 4.6; OPEN = 19.6
def dive(b):  # always the same part of the way that is left, so that it never seems to stop
    x = pr(b, 28.8, 3.2); k = x * x / 0.4 / 0.9 if x < 0.2 else (x - 0.1) / 0.9; return YE + 0.55 - math.exp(lerp(math.log(10.15), math.log(0.90), k))
def fly(b): return dive(b) if b > 28.8 else track(b, [(17.5, -26.4), (19.0, -25.4, lambda k: k), (21.5, 0.5, lambda k: k ** 2.1), (26.0, 53.0, lambda k: 1 - (1 - k) ** 1.32), (28.8, YE - 9.6, lambda k: 1 - (1 - k) ** 2)])
def iris():  # painted here, in numbers: fibres, a crown, a dark rim
    n = 1400; g = np.linspace(-1, 1, n); X, Y = np.meshgrid(g, g); r = np.hypot(X, Y); a = np.arctan2(Y, X); rng = np.random.default_rng(4); f = np.zeros_like(r)
    for k, amp in ((23, .5), (41, .6), (67, .8), (113, .9), (181, .7)): p = rng.uniform(0, TAU, 3); f += amp * np.sin(a * k + p[0] + 2.2 * np.sin(r * (5 + k / 20) + p[1]) + 1.1 * np.sin(a * 7 + p[2])) / 3
    f = np.clip(0.5 + 0.5 * f, 0, 1) ** 1.5; q = np.clip((r - .34) / .58, 0, 1); ramp = lambda *C: np.stack([np.interp(q, np.linspace(0, 1, len(C)), [c[i] for c in C]) for i in range(3)], -1)
    lo = ramp((.10, .035, .010), (.24, .085, .020), (.17, .060, .020), (.05, .025, .018)); hi = ramp((.95, .50, .12), (1.0, .56, .16), (.72, .36, .12), (.16, .09, .06)); col = lo + (hi - lo) * f[..., None]; crown = np.exp(-((r - .47 - .03 * np.sin(a * 19 + 2 * np.sin(a * 5))) / .035) ** 2); col += crown[..., None] * np.array((.35, .17, .04)); e = np.clip((r - .90) / .10, 0, 1)[..., None]; e = e * e * (3 - 2 * e); white = np.array((.74, .70, .66)); col = col * (1 - e) + white * e; col *= (1 - .75 * np.exp(-((r - .905) / .05) ** 2))[..., None]
    v = np.zeros_like(r)
    for i in range(26): t = rng.uniform(0, TAU); w = a - t - .10 * np.sin(r * 7 + i) - .05 * np.sin(r * 19 + 2 * i); w = (w + PI) % TAU - PI; v += np.exp(-(w * r / .010) ** 2) * np.clip((r - 1.02) / .3, 0, 1) * .5
    return col, r
def eye(S, blink, dil, gaze):
    RB = 2.36; c = (0, YE + 0.55 + RB, ZB); k = 1.16; root = S.empty(lambda b: (c, (gaze(b)[1], 0, gaze(b)[0]), ONE)); col, _ = iris(); n = len(col); im = bpy.data.images.new("iris", n, n, float_buffer=True, is_data=True); px = np.ones((n, n, 4), np.float32); px[..., :3] = col; im.pixels.foreach_set(px.ravel()); im.update()
    m = bpy.data.materials.new("eyeball"); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; p = next(x for x in N if x.type == "BSDF_PRINCIPLED"); p.inputs["Roughness"].default_value = 0.16; p.inputs["Specular IOR Level"].default_value = 0.45; tc, sx, cb, tx = (N.new(t) for t in ("ShaderNodeTexCoord", "ShaderNodeSeparateXYZ", "ShaderNodeCombineXYZ", "ShaderNodeTexImage")); tx.image = im; tx.extension = "EXTEND"; L.new(tc.outputs["Object"], sx.inputs[0])
    for i, ax in enumerate(("X", "Z")): q = N.new("ShaderNodeMath"); q.operation = "MULTIPLY_ADD"; q.inputs[1].default_value = 0.5 / k; q.inputs[2].default_value = 0.5; L.new(sx.outputs[ax], q.inputs[0]); L.new(q.outputs[0], cb.inputs[i])
    L.new(cb.outputs[0], tx.inputs[0]); L.new(tx.outputs[0], p.inputs["Base Color"]); L.new(tx.outputs[0], p.inputs["Emission Color"]); p.inputs["Emission Strength"].default_value = 0.10; V, F = lathe([(max(1e-5, RB * math.sin(i / 48 * PI)), -RB * math.cos(i / 48 * PI)) for i in range(49)], 96); S.put(mesh("ball", [(x, z, y) for x, y, z in V], [f[::-1] for f in F], [m]), None, parent=root)
    hole = bpy.data.materials.new("hole"); hole.use_nodes = True; p = next(x for x in hole.node_tree.nodes if x.type == "BSDF_PRINCIPLED"); p.inputs["Base Color"].default_value = (0.0012, 0.0012, 0.0015, 1); p.inputs["Roughness"].default_value = 1; p.inputs["Specular IOR Level"].default_value = 0; Rk = RB + 0.012; V, F = lathe([(max(1e-5, Rk * math.sin(i / 14 * 0.26)), -Rk * math.cos(i / 14 * 0.26)) for i in range(15)], 64); S.put(mesh("pupil2", [(x, z, y) for x, y, z in V], [f[::-1] for f in F], [hole]), lambda b: (NO, NO, (dil(b), 1, dil(b))), parent=root)
    for e in (-1, 1): S.put(S.once("corner", lambda: mesh("corner", *ball(0.27, 20, 1, 1, 1.4), [mat("corner", lin("#8E5F55"), 0.5, spec=0.3)])), None, loc=(e * (RB - 0.02), c[1] - 0.10, ZB))
    def lid(r0, r1, a0, a1, name):  # a piece of shell between two halves of a circle that meet in the corners of the eye
        U, W = 64, 20; V, F = [], []
        for r in (r0, r1):
            for i in range(U + 1):
                t = -PI / 2 + i / U * PI
                for j in range(W + 1): q = lerp(a0, a1, j / W); V.append((r * math.sin(t), -r * math.cos(t) * math.cos(q), r * math.cos(t) * math.sin(q)))
        o = lambda s, i, j: s * (U + 1) * (W + 1) + i * (W + 1) + j
        for i in range(U):
            for j in range(W): F += [(o(1, i, j), o(1, i + 1, j), o(1, i + 1, j + 1), o(1, i, j + 1))]
            F += [(o(0, i, 0), o(0, i + 1, 0), o(1, i + 1, 0), o(1, i, 0))]
        return mesh(name, V, F, [flesh.clay()])
    up = S.empty(lambda b: (c, (-lerp(-0.27, 0.60, blink(b)), 0, 0), ONE)); S.put(lid(RB + 0.03, RB + 0.17, 0, 1.9, "lid"), None, parent=up); dn = S.empty(lambda b: (c, (-lerp(-0.16, -0.40, blink(b)), 0, 0), ONE)); S.put(lid(RB + 0.03, RB + 0.13, 0, -1.9, "lid2"), None, parent=dn)
    
    def head(P):  # the rest of the face, as much of it as fits in the window
        X, Y, Z = P[..., 0], P[..., 1], P[..., 2]; d = np.sqrt((X * 0.94) ** 2 + Y ** 2 + Z ** 2) - (RB + 0.26); d = smin(d, -(-Y + 0.0) - 1.02 - 0.05 * Z * (Z > 0) - 0.10 * X + 0 * X, 1.1) if 0 else smin(d, -(Y + 1.30 + 0.14 * np.maximum(0, Z - 0.8) ** 1.5 - 0.10 * np.abs(X)), 0.9)
        d = smin(d, egg(P, (0.1, -1.1, 3.45), (3.6, 1.2, 0.80)), 0.5); q = np.arctan2(Z, -Y); t = np.arcsin(np.clip(X / np.maximum(1e-6, np.sqrt(X ** 2 + Y ** 2 + Z ** 2)), -1, 1)); w = np.maximum(0, np.cos(t)); up, dn = 0.85 - 0.03 * X / RB, -0.60; rad = np.sqrt(X ** 2 + Y ** 2 + Z ** 2); cut = np.maximum(q - up * w ** 0.35, dn * w ** 0.35 - q) * rad * np.maximum(0.25, w) + 1.6 * np.maximum(0, np.abs(X) - RB - 0.10); cut = np.maximum(cut, rad - (RB + 0.75)); cut = np.where(Y < 0, cut, 1.0); d = d + 0.022 * np.exp(-((q - up - 0.13) / 0.022) ** 2) + 0.016 * np.exp(-((q + 0.72) / 0.03) ** 2) + 0.012 * np.exp(-((q + 0.84 - 0.05 * X) / 0.025) ** 2)
        d = np.maximum(d, (RB + 0.09) - rad); return -smin(-d, cut, 0.07)
    S.put(flesh.skin("head", head, (-3.8137, -2.7571, -3.8073), (3.8, -0.02, 3.8), 0.05, flesh.clay()), None, loc=c); dark = mat("lash", lin("#0E0D0E"), 0.7, spec=0.15); parts = []
    def lash(i, g):  # one lash, and how far it leans out
        t = -1.10 + 2.20 * i / 45 + 0.05 * hsh(i); l = (0.46 + 0.26 * hsh(i * 3)) * (0.75 + 0.25 * math.cos(t)); r = RB + 0.13; P = [(r + l * 0.85 * s + g * min(1, s * 2.5) ** 0.7, -0.05 + 0.02 * s + 0.36 * l * s * s) for s in (j / 6 for j in range(7))]; Q = [(q * math.sin(t + 0.10 * math.sin(t) * (q - r)), -q * math.cos(t) * math.cos(u), q * math.cos(t) * math.sin(u) + 0.0) for q, u in P]; return t, Q
    def sunk(i, g): Q = np.array(lash(i, g)[1]); return min(float(head(np.stack([Q[:, 0], Q[:, 1] * math.cos(a) + Q[:, 2] * math.sin(a), Q[:, 2] * math.cos(a) - Q[:, 1] * math.sin(a)], 1))[1:].min()) for a in (0.6, 0.76)) < 0.01
    G = np.array([next((g for g in np.arange(0, 0.3, 0.03) if not sunk(i, g)), 0.3) for i in range(46)]); G = gaussian_filter(np.maximum(np.maximum(G, np.roll(G, 1)), np.roll(G, -1)), 1.5); print("LASHES", G.round(2).tolist())
    for i in range(46):
        t, Q = lash(i, G[i]); V, F = tube(Q, 1.0, 6)
        V = [tuple(Vector(Q[j // 6]) + (Vector(v) - Vector(Q[j // 6])) * (0.026 * (1 - 0.90 * (j // 6) / 6))) for j, v in enumerate(V)]; parts.append((V, F, 0))
    V, F, I = join(parts); S.put(mesh("lashes", V, F, [dark]), None, parent=up)
def post(S, w, lines):  # a post at night: a black stone, and what it says is the light in it
    def make():
        a = brick(S, w, lines); m = a.copy(); k = bpy.data.materials.get("night")
        if not k:
            k = bpy.data.materials.new("night"); k.use_nodes = True; n, l = k.node_tree.nodes, k.node_tree.links; p = next(x for x in n if x.type == "BSDF_PRINCIPLED"); o = n.new("ShaderNodeObjectInfo"); x = n.new("ShaderNodeMix"); x.data_type = "RGBA"; x.inputs[0].default_value = 0.035; x.inputs[6].default_value = (0.012, 0.013, 0.018, 1); l.new(o.outputs["Color"], x.inputs[7]); l.new(x.outputs[2], p.inputs["Base Color"]); p.inputs["Roughness"].default_value = 0.42; p.inputs["Specular IOR Level"].default_value = 0.5
        
        for i, q in enumerate((k, glow(), k)): m.materials[i] = q
        return m
    return S.once(("post", round(w, 2), tuple(lines)), make)
def tunnel(S):
    rot = {"d": (-PI / 2, 0, 0), "u": (PI / 2, 0, 0), "r": (0, 0, -PI / 2), "l": (0, 0, PI / 2)}; Y1 = YE - 0.4
    def one(wall, s, x, w, h, col): # s: along the tunnel; h: across
        q = hsh(s * 3.1 + x * 7.7 + h * 1.3 + ord(wall)); d = 0.36 if q > 0.35 else 0.02; amp = 0.55 if q > 0.80 else 0; me = post(S, w, LN[int(q * 97) % 4]); lit = 0.25 + 1.6 * hsh(q * 991) ** 2.5; col = mul(mix(col, (1, 1, 1), 0.10), 2.0 * lit)
        def pos(e): r = TR + 0.4 - d - e; return {"d": (x, s, ZB - r), "u": (x, s, ZB + r), "r": (r, s, ZB + h), "l": (-r, s, ZB + h)}[wall]
        if amp: ph = int(q * 400) % 4; S.put(me, lambda b: (lambda k: (pos(amp * k), rot[wall], ONE, mul(col, 1 + 3.5 * k)))(math.exp(-((b - ph * 0.5) % 2) * 2.4)), col, flat=True)
        else: S.put(me, None, col, loc=pos(0), rot=rot[wall], flat=True)
    pick = lambda s: ALL[int(hsh(s) * 6)] if hsh(s + 4) > 0.07 else RED
    for wl in "du":
        for i in range(int((Y1 - 2.2) / 1.0)):
            x = -TR + 0.0; j = 0
            while x < TR - 0.6: s = i * 17.3 + j * 5.1 + ord(wl); w = min(W3[int(hsh(s) * 3)], round(TR - x, 1)); w = round(TR - x, 1) if TR - x - w < 1.3 else w; one(wl, 2.4 + i, x + w / 2, round(w, 1), 0, pick(s)) if w < 4.2 else [one(wl, 2.4 + i, x + w * (0.25 + 0.5 * u), round(w / 2, 1), 0, pick(s + u)) for u in (0, 1)]; x += w; j += 1
    for wl in "lr":
        for r in range(9):
            y = 1.9 + hsh(r * 3 + ord(wl)); j = 0
            while y < Y1 - 1: s = r * 19.7 + j * 3.3 + ord(wl); w = W3[int(hsh(s) * 3)]; one(wl, y + w / 2, 0, w, -4.0 + r, pick(s)); y += w; j += 1
    ring = S.once("ring2", lambda: mesh("ring2", *band(TR - 0.62, TR - 0.34, 0.75, 1.0, -0.14, 0.14), [glow()], soft=False)); rb = [next(b for b in (x / 48 for x in range(48 * 21, 48 * 30)) if fly(b) >= y) for y in RINGS]
    for y, t in zip(RINGS, rb): S.put(ring, lambda b, y=y, t=t: ((0, y, ZB), NO, ONE, mul((0.90, 0.95, 1), 1.0 + 1.6 * math.exp(-((b - t + 0.25) / 0.35) ** 2))), (1, 1, 1, 1))
    S.put(mesh("ring3", *band(A - 0.02, A + 0.26, 0.60, 0.86, -0.12, 0.12), [glow()], soft=False), lambda b: ((0, YE, ZB), NO, ONE, mul((1, 0.88, 0.70), 1.7)), (1, 1, 1, 1))
    P = loop4(A + 0.02, 0.62); N = len(P); O = [(lambda k: (x * k, z * k))(6 / max(abs(x), abs(z))) for x, z in P]; S.put(mesh("end", [(x, 0, z) for x, z in P] + [(x, 0, z) for x, z in O] + [(x, 0.7, z) for x, z in P], [(i, i + N, (i + 1) % N + N, (i + 1) % N) for i in range(N)] + [(i, (i + 1) % N, (i + 1) % N + 2 * N, i + 2 * N) for i in range(N)], [concrete()], soft=False), None, loc=(0, YE, ZB))
def shot8(S):
    b0, b1 = f0 / PER, f1 / PER; H = Hits(); H.add(18.05, 0, 0, 1.6); H.add(28.8, 0, 0, 0.5); inside = b0 > 22.2
    if not inside: L = place(S, True); sign(S, None, OPEN); light(S)
    else: S.each.append(lambda b: None)
    if b1 >= OPEN - 0.2:
        tunnel(S); eye(S, lambda b: track(b, [(27.2, 1), (27.36, 0.0), (27.42, 0.0), (27.75, 1), (28.4, 1), (28.7, 1.18, eo)]), lambda b: track(b, [(28.2, 0.92), (29.0, 1.45, eo), (32, 1.5)]), lambda b: track(b, [(24, (0.22, 0.05)), (26.6, (0.22, 0.05)), (26.72, (-0.20, 0.10)), (27.3, (-0.20, 0.10)), (27.7, (0.0, 0.16)), (28.3, (0.0, 0.16)), (28.45, (0, 0))]))
        cy = fly; on = lambda b: pr(b, OPEN - 0.1, 0.2)
        def pt(dy, w, c, r=0.7, z=0): o = lamp2(S, (0, 0, ZB + z), (0, 1, ZB), 1, lambda b: (w * on(b), c)); o.data.type = "POINT"; o.data.shadow_soft_size = r; S.things.append((o, lambda b: ((0, min(YE - 7, max(6, cy(b) + dy)), ZB + z), NO, ONE)))
        pt(13, 1500, (1, 0.88, 0.72), 0.9, 1.6); pt(27, 2600, (0.42, 0.58, 1), 1.2, -1.0); pt(5, 200, (0.8, 0.88, 1), 0.8, 3.2); lamp2(S, (-1.6, YE - 5.5, ZB + 3.0), (0, YE + 1, ZB), 2.4, lambda b: (430 * on(b), (1, 0.86, 0.70))); lamp2(S, (3.4, YE - 3.5, ZB - 1.5), (0, YE + 1, ZB), 1.5, lambda b: (170 * on(b), (0.4, 0.58, 1)))
    sees = lambda b: (0.0, 0.1)
    # the one it belongs to: says what it is, and is the first one in
    def me(b):
        gx = 1.0; k = pr(b, 19.2, 1.0); j = [18.1, 18.6]; up_ = sum(4 * 0.8 * q * (1 - q) for q in (pr(b, t, 0.45) for t in j) if 0 < q < 1); land = max([0] + [t + 0.45 for t in j if t + 0.45 <= b]); d = dict(x=lerp(gx, 0, k), y=lerp(YL, 1.0, k), z=ZL + up_ + (ZB - 1 - ZL) * k + 3.2 * k * (1 - k) * 1.6, yaw=PI * smooth(pr(b, 19.05, 0.2)), arms=(0.4, 0.4) if b < 17.95 else (1.9, 1.9), look=(track(b, [(17.7, 0), (17.85, -0.5), (18.0, -0.5), (18.15, 0)]), track(b, [(17.7, 0.1), (17.85, 1.1), (18.0, 1.1), (18.15, 0.2)])), sq=0.3 * math.exp(-(b - land) * 6) * math.cos((b - land) * 9) if land and k == 0 else 0, wag=0.3 * math.sin(b * 8), run=(b * 3) % 1 if k > 0 else None, on=1 if b < 20.2 else 0); return d
    if b0 < 20.3: bot(S, HERO, me, 1.5); l = lamp2(S, (0.2, -11, 8.5), (1.0, -3, 3.4), 0.5, lambda b: (62 * (1 - pr(b, 19.6, 0.5)), (1, 0.92, 0.82)), 0.5)
    who = [RED, TEAL, PINK, GREEN, LILAC, BLUE, RED, TEAL, PINK, GREEN, RED, BLUE, LILAC, PINK]
    if b1 > 19 and b0 < 22.5:
        for i, c in enumerate(who):
            t = 19.35 + i * 0.112; e = -1 if i % 2 else 1; a = (e * (4.6 + 3.5 * hsh(i)), -15 + 8 * hsh(i + 9), -0.6 + 1.0 * hsh(i + 4)); z = ((hsh(i + 2) - 0.5) * 3.0, 15.0, ZB + (hsh(i + 7) - 0.5) * 2.6)
            def f(b, t=t, a=a, z=z, i=i, e=e): k = pr(b, t, 1.15); s = 1 if 0 < k < 1 else 0; return dict(x=lerp(a[0], z[0], k), y=lerp(a[1], z[1], k ** 0.9), z=lerp(a[2], z[2], k) + 5.0 * k * (1 - k) * 2, yaw=PI - e * 0.5 + 0.4 * math.sin(5 * k + i), pitch=0.5 - 1.6 * k + (TAU * k if i % 3 == 0 else 0), lean=0.3 * math.sin(6 * k + i), arms=(1.8, 1.6), run=(b * 2 + i * 0.3) % 1, on=s)
            bot(S, c, f, 1.45)
    if b1 > 21:  # and along with us
        for i, c in enumerate((GOLD, PINK, BLUE, GREEN, RED, LILAC, TEAL)):
            an = i / 7 * TAU + 0.4; r = 1.7 + 0.9 * hsh(i * 3 + 1); dd = 7.5 + 1.9 * i; land = 25.6 + 0.22 * i; px = (-3.0, 3.1, -1.75, 1.9, -0.65, 0.75, 3.9)[i]; py = YE - (3.4, 3.0, 2.2, 2.5, 1.7, 1.9, 4.4)[i]
            def f(b, i=i, an=an, r=r, dd=dd, land=land, px=px, py=py):
                q = an + 0.55 * (b - 21); r = r + 0.8 * (1 - pr(b, 21.4, 1.5)); x, y, z = r * math.cos(q), fly(b) + dd + 0.6 * math.sin(b * 1.7 + i), ZB + r * math.sin(q); k = smooth(pr(b, land - 0.9, 0.9)); z1 = ZB - TR + 0.42 + 0.12; hop = 0.5 * abs(math.sin((b - 28.25) * PI)) if 28.25 < b < 29.25 and i in (2, 4) else 0; done = b >= land
                return dict(x=lerp(x, px, k), y=lerp(min(y, py + 1), py, k), z=lerp(z, z1, k) + 1.6 * math.sin(PI * k) * (not done) + hop, yaw=lerp(PI + 0.7 * math.sin(b * 1.3 + i), PI - 0.10 * px if b < 29.6 or i == 2 else 0.0, k), pitch=lerp(1.1 + 0.25 * math.sin(b * 2 + i), -0.18, k), lean=lerp(0.5 * math.sin(b * 1.9 + 2 * i), 0, k), arms=(1.3, 1.3) if not done else ((0.3, 1.75 + 0.3 * math.sin(b * 11)) if i == 4 and b > 27.9 else (0.3, 0.3)), run=(b * 1.6 + i / 7) % 1 if not done else None, sq=0.3 * math.exp(-(b - land) * 6) * math.cos((b - land) * 9) if done else 0, wag=0.25 * math.sin(b * 6 + i), on=1 if b > 20.6 + 0.1 * i else 0)
            bot(S, c, f, 1.25)
        for i in range(10):
            y = 14 + i * 5.3 + 2 * hsh(i); an = hsh(i * 7) * TAU; s = 0.7 + 0.5 * hsh(i + 3); S.put(heart(S), lambda b, y=y, an=an, s=s, i=i: ((2.9 * math.cos(an + 0.3 * b), y + 0.4 * math.sin(b + i), ZB + 2.6 * math.sin(an + 0.3 * b)), (0, 0.3 * math.sin(b * 2 + i), 0.5 * math.sin(b * 1.4 + i)), (s, s, s)), (RED, PINK, RED)[i % 3])
    roll = lambda b: track(b, [(21.3, 0), (26.2, TAU, lambda k: k * k * (3 - 2 * k))]) % TAU
    camera(S, H, lambda b: (0.0, fly(b), track(b, [(17.5, 5.0), (19.0, 5.0), (21.3, ZB, smooth), (26.5, ZB), (28.0, ZB - 0.7, smooth), (30.2, ZB, smooth)])), lambda b: track(b, [(17.5, WTO), (19, WTO), (20.6, (0, 0, ZB), smooth), (21.5, (0, 14, ZB)), (26, (0, YE, ZB)), (32, (0, YE + 4, ZB))]), 40, 0.9, lambda b: (0, min(max(fly(b) + 11, YL), YE + 0.5), ZB) if b > 19.6 else (0, YL, 4), roll, 0.05)
    cam = bpy.context.scene.camera.data; cam.lens = 40; S.each.append(lambda b: setattr(cam, "lens", track(b, [(19.2, 40), (21.8, 21, smooth), (25.8, 20), (28.0, 40, smooth)]))); S.each.append(lambda b: setattr(cam.dof, "aperture_fstop", track(b, [(27, 0.9), (28.5, 0.3), (32, 0.3)])))
    finish(S, lambda b: (20, 110) if b < 19 else (lambda k: (lerp(20, 12, k), lerp(110, 62, k)))(pr(b, 19, 2.5)) if b < 27 else (12 + 30 * pr(b, 27, 1.5), 62 + 60 * pr(b, 27, 1.5)))
if __name__ == "__main__":
    t0 = time.time(); os.makedirs(out, exist_ok=True); i = next(k for k, (a, z) in enumerate(SHOTS) if a <= f0 < z); f1 = min(f1, SHOTS[i][1] - 1); S = Stage(); S.each = []; (shot1, shot2, shot3, shot4, shot5, shot6, shot7, shot8)[i](S); S.bake(f0, f1, PER); sc = bpy.context.scene; sc.render.image_settings.file_format = "OPEN_EXR"; sc.render.image_settings.color_depth = "16"; sc.render.image_settings.exr_codec = "ZIP"; sc.render.image_settings.color_mode = "RGB"; print("BUILT", i + 1, len(S.things), round(time.time() - t0, 1), flush=True)
    from bpy_extras.object_utils import world_to_camera_view as uv
    for f in range(f0, f1 + 1, int(opt.get("--step", 1))):
        p = os.path.join(out, f"{f:04d}.exr")
        if os.path.exists(p) and "--again" not in opt: continue
        t = time.time(); sc.frame_set(f); b = f / PER; [g(b) for g in S.each]; sc.render.filepath = p; bpy.ops.render.render(write_still=True); at = (0, 0, ZB) if b < 21.3 else (0, YE, ZB); q = uv(sc, sc.camera, Vector(at)); json.dump(dict(u=q.x, v=1 - q.y, d=q.z, pupil=YE + 0.55 - sc.camera.matrix_world.translation.y, lens=sc.camera.data.lens, mood=[*mood(b)[0], mood(b)[1]]), open(p[:-4] + ".json", "w")); print("FRAME", f, round(time.time() - t, 1), flush=True)
