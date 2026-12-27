"""What a solid film is made of: paint, plaster and light, one small bot with joints, bricks that are posts, hearts.
Everything is a function of the beat; `bake` writes it down as keys, so the shutter of the camera sees it move."""
import bpy, bmesh, math, numpy as np
from mathutils import Vector, Matrix, Euler
PI, TAU = math.pi, math.tau
clamp = lambda v, a=0.0, b=1.0: a if v < a else b if v > b else v
lerp = lambda a, b, k: a + (b - a) * k
pr = lambda b, b0, d: clamp((b - b0) / d) if d else float(b >= b0)
eo = lambda k: 1 - (1 - k) ** 3
ei = lambda k: k ** 3
eio = lambda k: 4 * k ** 3 if k < 0.5 else 1 - (2 - 2 * k) ** 3 / 2
smooth = lambda k: k * k * (3 - 2 * k)
back = lambda k, s=1.9: 1 + (s + 1) * (k - 1) ** 3 + s * (k - 1) ** 2
def hsh(n): x = math.sin(n * 127.1 + 311.7) * 43758.5453; return x - math.floor(x)
def track(b, keys):  # [(beat, value[, ease])]; a value may be a number or a tuple
    if b <= keys[0][0]: return keys[0][1]
    for p, q in zip(keys, keys[1:]):
        if b < q[0]:
            k = (q[2] if len(q) > 2 else eio)(pr(b, p[0], q[0] - p[0])); return tuple(lerp(u, v, k) for u, v in zip(p[1], q[1])) if isinstance(p[1], tuple) else lerp(p[1], q[1], k)
    return keys[-1][1]
def lin(h): return tuple((lambda c: c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)(int(h[i:i + 2], 16) / 255) for i in (1, 3, 5)) + (1.0,)
RED, BLUE, GOLD, GREEN, PINK, LILAC, TEAL = map(lin, ("#E63E1F", "#1F4FD8", "#F5A623", "#1E9A62", "#F07FA6", "#8558D6", "#1FA3B5")); ALL = (BLUE, GOLD, GREEN, PINK, LILAC, TEAL)
CREAM, INK, PLASTER, BLANK = lin("#F6EBD3"), lin("#141315"), lin("#A9A6A3"), lin("#8F8C89")
mix = lambda a, b, k: tuple(lerp(u, v, k) for u, v in zip(a, b))

# ------------------------------------------------------------------ paint
MAT = {}
def mat(name, col=None, rough=0.55, bump=0.0, grain=60.0, spec=0.3, var=0.0):
    if name in MAT: return MAT[name]
    m = bpy.data.materials.new(name); m.use_nodes = True; n, l = m.node_tree.nodes, m.node_tree.links; p = next(x for x in n if x.type == "BSDF_PRINCIPLED"); p.inputs["Roughness"].default_value = rough; p.inputs["Specular IOR Level"].default_value = spec
    if col is None: o = n.new("ShaderNodeObjectInfo"); src = o.outputs["Color"]
    else: o = n.new("ShaderNodeRGB"); o.outputs[0].default_value = col; src = o.outputs[0]
    if bump or var:
        c = n.new("ShaderNodeTexCoord"); t = n.new("ShaderNodeTexNoise"); t.inputs["Scale"].default_value = grain; t.inputs["Detail"].default_value = 1; l.new(c.outputs["Object"], t.inputs["Vector"])
        if var: h = n.new("ShaderNodeHueSaturation"); r = n.new("ShaderNodeMapRange"); r.inputs[3].default_value, r.inputs[4].default_value = 1 - var, 1 + var; t2 = n.new("ShaderNodeTexNoise"); t2.inputs["Scale"].default_value = 1.7; t2.inputs["Detail"].default_value = 1; l.new(c.outputs["Object"], t2.inputs["Vector"]); l.new(t2.outputs[0], r.inputs[0]); l.new(r.outputs[0], h.inputs["Value"]); l.new(src, h.inputs["Color"]); src = h.outputs[0]
        if bump: u = n.new("ShaderNodeBump"); u.inputs["Strength"].default_value = bump; u.inputs["Distance"].default_value = 0.02; l.new(t.outputs[0], u.inputs["Height"]); l.new(u.outputs[0], p.inputs["Normal"])
    l.new(src, p.inputs["Base Color"]); MAT[name] = m; return m
paint = lambda: mat("paint", None, 0.82, 0.3, 30, 0.12, 0.12)
cream, ink = lambda: mat("cream", CREAM, 0.8, 0.2, 40, 0.15), lambda: mat("ink", INK, 0.25, spec=0.6)

# ------------------------------------------------------------------ shapes
def mesh(name, V, F, mats, idx=None, soft=True):
    m = bpy.data.meshes.new(name); m.from_pydata([tuple(v) for v in V], [], F); [m.materials.append(x) for x in mats]
    if soft: m.polygons.foreach_set("use_smooth", [True] * len(m.polygons))
    if idx is not None: m.polygons.foreach_set("material_index", idx)
    m.update(); return m
def lathe(P, n=28, ax="z"):  # a profile [(r, z)] turned round
    V, F = [], []; k = len(P)
    for i in range(n):
        a = i / n * TAU; V += [(r * math.cos(a), r * math.sin(a), z) for r, z in P]
    for i in range(n):
        for j in range(k - 1): F.append((i * k + j, ((i + 1) % n) * k + j, ((i + 1) % n) * k + j + 1, i * k + j + 1))
    return V, F
def ball(r, n=28, sx=1, sy=1, sz=1, at=(0, 0, 0)): V, F = lathe([(max(1e-5, r * math.sin(i / 16 * PI)), -r * math.cos(i / 16 * PI)) for i in range(17)], n); return [(x * sx + at[0], y * sy + at[1], z * sz + at[2]) for x, y, z in V], F
def rod(r0, r1, L, n=14): return lathe([(max(1e-5, r0 * math.sin(i / 6 * PI / 2)), -r0 * math.cos(i / 6 * PI / 2)) for i in range(7)] + [(max(1e-5, r1 * math.cos(i / 6 * PI / 2)), L + r1 * math.sin(i / 6 * PI / 2)) for i in range(7)], n)
def tube(P, r, n=10):
    V, F = [], []; P = [Vector(p) for p in P]
    for i, p in enumerate(P):
        d = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized(); u = d.cross(Vector((0, 1, 0.01))).normalized(); v = d.cross(u); V += [tuple(p + r * (math.cos(a / n * TAU) * u + math.sin(a / n * TAU) * v)) for a in range(n)]
    for i in range(len(P) - 1): F += [(i * n + a, i * n + (a + 1) % n, (i + 1) * n + (a + 1) % n, (i + 1) * n + a) for a in range(n)]
    return V, F
def join(parts): V, F, I = [], [], []; [(F.extend(tuple(q + len(V) for q in f) for f in p[1]), I.extend([p[2]] * len(p[1])), V.extend(p[0])) for p in parts]; return V, F, I
def box(w, d, h, r=0.09, seg=4, at=(0, 0, 0), cut=None):  # a box nobody can hurt themselves on
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=(w, d, h), verts=bm.verts)
    if cut: cut(bm)
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=r, segments=seg, profile=0.5, affect="EDGES", clamp_overlap=True); bm.verts.index_update(); out = [tuple(v.co + Vector(at)) for v in bm.verts], [tuple(v.index for v in f.verts) for f in bm.faces]; bm.free(); return out
def heart_shape(s=1.0, depth=0.16):
    N = 48; P = [(s * 0.030 * 16 * math.sin(t) ** 3, s * 0.030 * (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t))) for t in (i / N * TAU for i in range(N))]; rings = [(0.86, -depth / 2), (0.96, -depth / 2 + 0.02), (1.0, -depth / 2 + 0.055), (1.0, depth / 2)]; V = [(x * k, y, z * k) for k, y in rings for x, z in P]; F = [(j * N + i, j * N + (i + 1) % N, (j + 1) * N + (i + 1) % N, (j + 1) * N + i) for j in range(len(rings) - 1) for i in range(N)]; F.append(tuple(range(N - 1, -1, -1))); return V, F

# ------------------------------------------------------------------ things, and how they move
class Stage:
    def __init__(s): s.things = []; s.col = bpy.context.scene.collection; s.cache = {}
    def once(s, k, f):
        if k not in s.cache: s.cache[k] = f()
        return s.cache[k]
    def put(s, me, fn=None, col=None, parent=None, loc=(0, 0, 0), rot=(0, 0, 0), size=(1, 1, 1), flat=False):
        """fn(b) gives (loc, rot, size) or (loc, rot, size, colour)."""
        o = bpy.data.objects.new(me.name, me); s.col.objects.link(o); o.location, o.rotation_euler, o.scale = loc, rot, size
        if col: o.color = col
        if parent: o.parent = parent
        if flat: w = o.modifiers.new("w", "WEIGHTED_NORMAL"); w.keep_sharp = False
        if fn: s.things.append((o, fn))
        return o
    def empty(s, fn): o = bpy.data.objects.new("root", None); s.col.objects.link(o); s.things.append((o, fn)); return o
    def bake(s, f0, f1, per):
        fs = list(range(f0 - 1, f1 + 2)); X = np.array(fs, float)
        for o, fn in s.things:
            R = [fn(f / per) for f in fs]; ch = [("location", 0, 3), ("rotation_euler", 1, 3), ("scale", 2, 3)] + ([("color", 3, 4)] if len(R[0]) > 3 else [])
            a = bpy.data.actions.new("a"); slot = a.slots.new(id_type="OBJECT", name="o"); bag = a.layers.new("l").strips.new(type="KEYFRAME").channelbag(slot, ensure=True); used = False
            for path, k, n in ch:
                A = np.array([r[k] for r in R], float)
                if np.ptp(A, axis=0).max() < 1e-6: setattr(o, path, A[0]); continue
                used = True
                for i in range(n): c = bag.fcurves.new(path, index=i); c.keyframe_points.add(len(fs)); c.keyframe_points.foreach_set("co", np.stack([X, A[:, i]], 1).ravel()); c.keyframe_points.foreach_set("interpolation", [1] * len(fs)); c.update()
            if used: d = o.animation_data_create(); d.action = a; d.action_slot = slot
            else: bpy.data.actions.remove(a)

# ------------------------------------------------------------------ somebody small, one high
def bot(S, col, fn, size=1.25):
    """fn(b) gives a dict: x y z, yaw, lean, sq (how flat), arms (l, r; 0 down, 1 out, 2 up), run (a phase or None), tilt, look (x, z), lid (1 open), col, on."""
    q = {}; last = [None, None]
    def st(b):
        if last[0] != b: d = dict(x=0, y=0, z=0, yaw=0, lean=0, sq=0, arms=(0.25, 0.25), run=None, tilt=0, look=(0, 0), lid=1, col=col, on=1, wag=0, size=1); d.update(fn(b)); last[0], last[1] = b, d
        return last[1]
    def root(b): d = st(b); k = size * d["on"] * d["size"]; return (d["x"], d["y"], d["z"]), (d.get("pitch", 0), d["lean"], d["yaw"]), (k * (1 + 0.55 * d["sq"]), k * (1 + 0.55 * d["sq"]), k * (1 - d["sq"]))
    r = S.empty(root); P = lambda b: st(b)["col"]; o = S.once
    body = o("body", lambda: mesh("body", *lathe([(0.001, 0.16), (0.10, 0.155), (0.155, 0.17), (0.165, 0.195), (0.15, 0.25), (0.115, 0.33), (0.08, 0.40), (0.06, 0.45), (0.05, 0.5)]), [paint()]))
    S.put(body, lambda b: ((0, 0, 0), (0, 0, 0), (1, 1, 1), P(b)), col, r)
    limb = o("arm", lambda: mesh("arm", *(lambda a, h: (a[0] + h[0], a[1] + [tuple(q + len(a[0]) for q in f) for f in h[1]]))(rod(0.03, 0.03, 0.15), ball(0.048, 16, at=(0, 0, 0.175))), [paint()])); leg = o("leg", lambda: mesh("leg", *(lambda a, h: (a[0] + h[0], a[1] + [tuple(q + len(a[0]) for q in f) for f in h[1]]))(rod(0.036, 0.034, 0.13), ball(0.062, 16, 1, 1.35, 0.8, (0, -0.02, 0.15))), [paint()]))
    for e in (-1, 1):
        def arm(b, e=e): d = st(b); a = d["arms"][0 if e < 0 else 1]; sw = 0.7 * math.sin(d["run"] * TAU + (0 if e < 0 else PI)) if d["run"] is not None else 0; sw += d.get("reach", (0, 0))[0 if e < 0 else 1]; return (e * 0.075, 0, 0.405), (sw, e * (PI - 0.5 - a * 1.15), 0), (1, 1, d.get("long", (1, 1))[0 if e < 0 else 1]), P(b)
        def lg(b, e=e): d = st(b); sw = 0.85 * math.sin(d["run"] * TAU + (PI if e < 0 else 0)) if d["run"] is not None else d.get("kick", 0) * e; return (e * 0.07, 0, 0.19), (PI + sw, 0, 0), (1, 1, 1), P(b)
        S.put(limb, arm, col, r); S.put(leg, lg, col, r)
    h = S.empty(lambda b: ((0, 0, 0.62), (0, st(b)["tilt"], 0), (1, 1, 1))); h.parent = r; S.put(o("head", lambda: mesh("head", *ball(0.225, 36), [paint()])), lambda b: ((0, 0, 0.06), (0, 0, 0), (1, 1, 1), P(b)), col, h)
    S.put(o("eye", lambda: mesh("eye", *ball(0.135, 32, 1, 0.42, 1), [cream()])), lambda b: (lambda d: ((0.045 * d["look"][0], -0.185 + 0.012 * abs(d["look"][0]), 0.065 + 0.03 * d["look"][1]), (0, 0, 0.28 * d["look"][0]), (1, 1, max(0.08, d["lid"]))))(st(b)), None, h)
    S.put(o("pupil", lambda: mesh("pupil", *ball(0.066, 24, 1, 0.42, 1), [ink()])), lambda b: (lambda d: ((0.045 * d["look"][0] + 0.058 * d["look"][0], -0.232 + 0.03 * abs(d["look"][0]), 0.065 + 0.085 * d["look"][1]), (0, 0, 0.5 * d["look"][0]), (1, 1, max(0.05, d["lid"]))))(st(b)), None, h)
    for e in (-1, 1):
        pts = [(e * (0.075 + 0.085 * k ** 1.6), 0, 0.245 + 0.2 * math.sin(k * 1.45)) for k in (i / 9 for i in range(10))]; me = o(f"horn{e}", lambda pts=pts, e=e: mesh("horn", *(lambda a, h: (a[0] + h[0], a[1] + [tuple(q + len(a[0]) for q in f) for f in h[1]]))(tube([(x - e * 0.075, y, z - 0.245) for x, y, z in pts], 0.02), ball(0.046, 16, at=(e * 0.085, 0, 0.198))), [paint()]))
        S.put(me, lambda b, e=e: ((e * 0.075, 0, 0.245), (0.6 * st(b)["wag"], 0.35 * st(b)["wag"] * e, 0), (1, 1, 1), P(b)), col, h)
    return r
def tiny(S):  # the same, in one piece, arms up: for the back rows
    def make():
        P = [(*lathe([(0.001, 0.16), (0.10, 0.155), (0.165, 0.195), (0.15, 0.25), (0.08, 0.40), (0.05, 0.5)], 14), 0), (*ball(0.225, 18, at=(0, 0, 0.68)), 0), (*ball(0.135, 16, 1, 0.42, 1, (0, -0.185, 0.685)), 1), (*ball(0.066, 12, 1, 0.42, 1, (0, -0.232, 0.685)), 2)]
        for e in (-1, 1): P += [(*tube([(e * 0.07, 0, 0.4), (e * 0.2, 0, 0.5), (e * 0.27, 0, 0.6)], 0.032, 8), 0), (*tube([(e * 0.07, 0, 0.2), (e * 0.07, 0, 0.03)], 0.036, 8), 0), (*ball(0.06, 10, 1, 1.35, 0.8, (e * 0.07, -0.02, 0.045)), 0), (*tube([(e * 0.075, 0, 0.86), (e * 0.1, 0, 0.98), (e * 0.16, 0, 1.06)], 0.02, 6), 0), (*ball(0.046, 10, at=(e * 0.165, 0, 1.07)), 0)]
        V, F, I = join(P); return mesh("tiny", V, F, [paint(), cream(), ink()], I)
    return S.once("tiny", make)

# ------------------------------------------------------------------ a post
GAP = 0.05
def brick(S, w, lines=None, bare=False, dim=False):
    """w wide, one high, with a tail: it is something somebody said. lines: how long each line of it is, 0 to 1."""
    key = ("brick", round(w, 2), tuple(lines or ()), bare, dim)
    def make():
        W = w - GAP; P = [(*box(W, 0.8, 1 - GAP, 0.13, 4), 0)]; x = -W / 2 + 0.34; T = [(x - 0.16, -0.40, -0.40), (x + 0.2, -0.40, -0.40), (x - 0.13, -0.41, -0.70), (x - 0.16, -0.20, -0.40), (x + 0.2, -0.20, -0.40), (x - 0.13, -0.30, -0.70)]; bm = bmesh.new(); vs = [bm.verts.new(v) for v in T]; [bm.faces.new([vs[i] for i in f]) for f in ((0, 2, 1), (3, 4, 5), (0, 1, 4, 3), (1, 2, 5, 4), (2, 0, 3, 5))]; bmesh.ops.bevel(bm, geom=list(bm.edges), offset=0.03, segments=3, profile=0.5, affect="EDGES", clamp_overlap=True); bm.verts.index_update(); P.append(([tuple(v.co) for v in bm.verts], [tuple(v.index for v in f.verts) for f in bm.faces], 0)); bm.free()
        if not bare:
            P += [(*ball(0.19, 24, 1, 0.35, 1, (-W / 2 + 0.36, -0.40, 0.1)), 1), (*ball(0.088, 18, 1, 0.35, 1, (-W / 2 + 0.36, -0.455, 0.1)), 2)]; L = W - 0.95
            for i, k in enumerate(lines or () if w > 1.35 else ()): P.append((*box(max(0.2, L * k), 0.12, 0.13, 0.055, 3, (-W / 2 + 0.68 + max(0.2, L * k) / 2, -0.42, 0.24 - i * 0.22)), 1))
        V, F, I = join(P); return mesh("brick", V, F, [paint(), mat("dusk", lin("#6E6A66"), 0.9) if dim else cream(), ink()], I)
    return S.once(key, make)
def line(S, L): return S.once(("line", round(L, 2)), lambda: mesh("line", *(lambda b: ([(x + L / 2, y, z) for x, y, z in b[0]], b[1]))(box(L, 0.12, 0.13, 0.055, 3)), [cream()]))
def heart(S):
    def make(): V, F, I = join([(*heart_shape(0.62), 0), (*ball(0.05, 14, 1, 0.5, 1, (-0.1, -0.08, 0.06)), 1), (*ball(0.05, 14, 1, 0.5, 1, (0.1, -0.08, 0.06)), 1)]); return mesh("heart", V, F, [paint(), ink()], I)
    return S.once("heart", make)

# ------------------------------------------------------------------ the camera, the light, the air
def look(cam, at, to, roll=0.0): d = Vector(to) - Vector(at); return d.to_track_quat("-Z", "Y").to_matrix().to_4x4() @ Matrix.Rotation(roll, 4, "Z")
def lamp(S, at, to, size, power, col, fn=None):
    l = bpy.data.lights.new("a", "AREA"); l.size = size; l.energy = power; l.color = col[:3]; o = bpy.data.objects.new("lamp", l); S.col.objects.link(o); o.location = at; o.rotation_euler = (Vector(to) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
    if fn: S.things.append((o, fn))
    return o
def setup(res=(720, 1280), pct=100, spp=10, air=(0.02, 0.026, 0.045, 1), fog=(8, 60), threads=0, shutter=0.42, ev=0.0):
    sc = bpy.context.scene; r = sc.render; r.engine = "CYCLES"; r.resolution_x, r.resolution_y = res; r.resolution_percentage = pct; r.fps = 24; r.use_motion_blur = True; r.motion_blur_shutter = shutter; r.use_persistent_data = True; r.film_transparent = False
    if threads: r.threads_mode = "FIXED"; r.threads = threads
    c = sc.cycles; c.samples = spp; c.use_adaptive_sampling = True; c.adaptive_threshold = 0.05; c.use_denoising = True; c.denoiser = "OPENIMAGEDENOISE"; c.denoising_prefilter = "FAST"; c.max_bounces = 3; c.diffuse_bounces = 2; c.glossy_bounces = 1; c.transmission_bounces = 0; c.transparent_max_bounces = 2; c.caustics_reflective = c.caustics_refractive = False; c.sample_clamp_indirect = 3; c.blur_glossy = 1; c.use_light_tree = False
    w = sc.world or bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True; bg = next(n for n in w.node_tree.nodes if n.type == "BACKGROUND"); bg.inputs[0].default_value = air; bg.inputs[1].default_value = 1.0
    sc.view_settings.view_transform = "AgX"; sc.view_settings.look = "AgX - Punchy"; sc.view_settings.exposure = ev
    w.mist_settings.start, w.mist_settings.depth = fog[0], fog[1] - fog[0]; w.mist_settings.falloff = "LINEAR"; bpy.context.view_layer.use_pass_mist = True
    try:
        t = bpy.data.node_groups.new("post", "CompositorNodeTree"); sc.compositing_node_group = t; t.interface.new_socket("Image", in_out="OUTPUT", socket_type="NodeSocketColor"); n, l = t.nodes, t.links; R = n.new("CompositorNodeRLayers"); M = n.new("ShaderNodeMix"); M.data_type = "RGBA"; M.inputs[7].default_value = tuple(min(1, v * 1.6) for v in air[:3]) + (1,); l.new(R.outputs["Mist"], M.inputs[0]); l.new(R.outputs["Image"], M.inputs[6]); G = n.new("CompositorNodeGlare"); O = n.new("NodeGroupOutput"); l.new(M.outputs[2], G.inputs[0])
        for k, v in (("Type", "Bloom"), ("Threshold", 1.1), ("Strength", 0.35), ("Size", 0.6)):
            if k in G.inputs: G.inputs[k].default_value = v
        l.new(G.outputs[0], O.inputs[0]); r.use_compositing = True
    except Exception as e: print("no compositor:", e)
    return sc
