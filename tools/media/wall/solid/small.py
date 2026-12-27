"""SMALL TALK. Somebody small, something small next to it, and a wall with a round window that the sun comes in through. It should not touch the small thing. It does.
The small one falls against one that is a little bigger, and that one against the next; they go out of the picture, round in a curve, and what stands at the end of
the curve is the wall behind it. We see that before it does. The wall comes down, and the window comes down exactly where it stands; the light on the floor said so
from the first picture. Then the dust settles, there is a small thing lying on the floor, and it puts it up again; and with that
the next wall is there.
120 beats a minute, 24 pictures a second: a beat is twelve pictures, and thirty-six of them go round. One colour for the world and one for somebody in it.
    python small.py <out dir> <first> <last> [--pct 100] [--spp 10] [--threads 4] [--step 1]"""
import sys, os, time, json; sys.dont_write_bytecode = True; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import bpy
from brick import *; from scipy.optimize import least_squares
PER, BEATS = 12, 36
SHOTS = [(0, 60), (60, 105), (105, 162), (162, 240), (240, 306), (306, 432)]
T = [4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9, 10, 11, 12, 14, 16]; TW, TB = 18, 24  # when each of them is hit; when the wall is; when it is down
N = len(T); H0, H1 = 0.62, 8.2; HI = [H0 * (H1 / H0) ** (i / (N - 1)) for i in range(N)]; THICK = 0.17
WW, WH, WT, WD, WR = 8.4, 11.6, 0.24, 4.3, 1.12  # the wall: how wide, high, thick; how high the window is, which is also how far away from it somebody stands; how big
WORLD, SKYC, HERO = lin(opt.get("--world", "#EC8C99")), lin(opt.get("--sky", "#FFD27A")), lin(opt.get("--hero", "#2458E6"))
HOR, TOP = [tuple(k * v for v in lin(c)[:3]) + (1,) for k, c in ((1.55, opt.get("--horizon", "#FFBFA0")), (1.9, opt.get("--sky", "#FFCB86")))]
def stone():  # matt, all of one kind; far away it becomes sky
    if "stone" in MAT: return MAT["stone"]
    m = mat("stone", None, 0.9, 0.22, 7, 0.10, 0.05); n, l = m.node_tree.nodes, m.node_tree.links; o = next(x for x in n if x.type == "OUTPUT_MATERIAL"); p = next(x for x in n if x.type == "BSDF_PRINCIPLED"); c = n.new("ShaderNodeCameraData"); r = n.new("ShaderNodeMapRange"); r.name = "fog"; r.interpolation_type = "SMOOTHSTEP"; e = n.new("ShaderNodeEmission"); e.inputs[0].default_value = HOR; x = n.new("ShaderNodeMixShader")
    l.new(c.outputs["View Distance"], r.inputs[0]); lp = n.new("ShaderNodeLightPath"); mu = n.new("ShaderNodeMath"); mu.operation = "MULTIPLY"; l.new(r.outputs[0], mu.inputs[0]); l.new(lp.outputs["Is Camera Ray"], mu.inputs[1]); l.new(mu.outputs[0], x.inputs[0]); l.new(p.outputs[0], x.inputs[1]); l.new(e.outputs[0], x.inputs[2]); l.new(x.outputs[0], o.inputs[0]); m.cycles.emission_sampling = "NONE"; return m

# ------------------------------------------------------------------ a thing that can fall over: a card with a round window and two lines on it
def outline(P, name, deep, bev, res=3):  # flat shapes, one inside the other is a hole, made thick, with soft edges
    c = bpy.data.curves.new(name, "CURVE"); c.dimensions = "2D"; c.fill_mode = "BOTH"; c.extrude = deep / 2 - bev; c.bevel_depth = bev; c.bevel_resolution = res
    for L in P: s = c.splines.new("POLY"); s.points.add(len(L) - 1); s.points.foreach_set("co", [v for x, y in L for v in (x, y, 0, 1)]); s.use_cyclic_u = True
    o = bpy.data.objects.new(name, c); bpy.context.scene.collection.objects.link(o); bpy.context.view_layer.update(); m = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); V = [tuple(v.co) for v in m.vertices]; F = [tuple(p.vertices) for p in m.polygons]; bpy.data.objects.remove(o); return V, F
def ring(r, x=0, y=0, n=72): return [(x + r * math.cos(i / n * TAU), y + r * math.sin(i / n * TAU)) for i in range(n)]
def rrect(x0, x1, y0, y1, r, n=9): return [(cx + r * math.cos(a), cy + r * math.sin(a)) for q, (cx, cy) in enumerate(((x1 - r, y1 - r), (x0 + r, y1 - r), (x0 + r, y0 + r), (x1 - r, y0 + r))) for a in ((q + i / (n - 1)) * PI / 2 for i in range(n))]
def card(S, w, h, t, hole, at, bev, r):
    """Stands on z = 0, falls towards +x: its front lower edge is the origin."""
    def make():
        V, F = outline([rrect(-w / 2 + bev, w / 2 - bev, bev, h - bev, r), ring(hole + bev, 0, at)], "card", t, bev); parts = [([(z - t / 2, -x, y) for x, y, z in V], F, 0)]
        for i, L in enumerate((0.62, 0.40)): b = 0.036 * h; V, F = outline([rrect(-w * 0.31, -w * 0.31 + w * L, h * (0.815 - 0.105 * i) - b / 2, h * (0.815 - 0.105 * i) + b / 2, b * 0.49)], "bar", b * 0.7, b * 0.16); parts.append(([(z, -x, y) for x, y, z in V], F, 0))
        V, F, I = join(parts); return mesh("card", V, F, [stone()], soft=True)
    return S.once(("card", round(w, 3), round(h, 3)), make)
def ground(S, col):  # and the floor is the last one that came down
    V, F = outline([[(-300, -300), (300, -300), (300, 300), (-300, 300)], ring(WR + 0.02)], "ground", WT, 0.02); S.put(mesh("ground", [(x, y, z - WT / 2) for x, y, z in V], F, [stone()]), None, col, flat=True); S.put(mesh("pit", [(-2, -2, -WT), (2, -2, -WT), (2, 2, -WT), (-2, 2, -WT)], [(0, 1, 2, 3)], [stone()]), None, col)

# ------------------------------------------------------------------ how they fall
def lay():  # where each of them stands and which way it looks, so that the last one looks at the back of the wall
    def go(p):
        g, a, c = p; q = np.array([0.0] * 3 + [(i / (N - 4)) ** a * math.exp(-c * i / (N - 4)) + 1e-6 for i in range(1, N - 2)]); q = np.cumsum(q) / q.sum() * 1.5 * PI; x, y = 0.70, 0.0; P = [(x, y, 0.0)]
        for i in range(N - 1): d = g * HI[i] + THICK * HI[i + 1]; m = (q[i] + q[i + 1]) / 2; x += d * math.cos(m); y += d * math.sin(m); P.append((x, y, q[i + 1]))
        return P
    goal = lambda p: (lambda e: ((e[0] - 0) * 1.0, e[1] - (WD + WT + p[0] * HI[-1]), 0.4 * (p[0] - 0.44), 0.05 * p[1], 0.05 * p[2]))(go(p)[-1])
    s = least_squares(goal, (0.45, 0.2, 0.2), bounds=((0.3, -0.6, -6), (0.7, 5, 6))); return s.x[0], go(s.x)
G, AT = lay()
def gap(i): return 0.36 / HI[0] * HI[0] if i == 0 else G * HI[i]
def touch(h, t, d, t2, ph):  # how far one can lean over before it touches the next: d from edge to edge; the next is t2 thick and leans ph itself
    bx, bz = d - t2 * math.cos(ph), t2 * math.sin(ph); lo, hi = 0.0, PI / 2
    for _ in range(26):
        th = (lo + hi) / 2; s, c = math.sin(th), math.cos(th); x, z = h * s, h * c; hit = ((x - bx) * math.cos(ph) - (z - bz) * math.sin(ph) > 0 and (x - bx) * math.sin(ph) + (z - bz) * math.cos(ph) > 0) or (bx * c - bz * s < 0)
        lo, hi = (lo, th) if hit else (th, hi)
    return lo
LAND, TOK, LIFT = 34, 35, 32  # the next wall is there; and the next card; the small one stands again
def wallfall(b): k = pr(b, TW, TB - TW); return PI / 2 * (0.030 * smooth(min(1, k * 7)) + 0.97 * k ** 3.4) if k < 1 else PI / 2
DIST = [math.hypot(AT[i + 1][0] - AT[i][0], AT[i + 1][1] - AT[i][1]) for i in range(N - 1)] + [AT[-1][1] - WD]
from functools import lru_cache
@lru_cache(None)
def falls(b):  # -> how far each of them has leant over by now
    R = [0.0] * N + [wallfall(b)]
    for i in range(N - 1, -1, -1):
        t2 = THICK * HI[i + 1] if i < N - 1 else WT; t1 = T[i + 1] if i < N - 1 else TW
        if b <= T[i]: continue
        a0 = touch(HI[i], THICK * HI[i], DIST[i], t2, 0); k = (b - T[i]) / (t1 - T[i]); R[i] = min(a0 * (0.10 * k + 0.90 * k ** 2.2), touch(HI[i], THICK * HI[i], DIST[i], t2, R[i + 1]), PI / 2)
    return R
REST = (0.60, -0.12, -WT), (0, 1.15, 0.25)
def shade(i): return mix(WORLD, WORLD, 0)
def chain(S, first=0, last=N):
    for i in range(first, last):
        h = HI[i]; me = card(S, h * 0.70, h, THICK * h, 0.115 * h, 0.37 * h, 0.022 * h, 0.05 * h); x, y, a = AT[i]; z = -WT if i == 0 else 0.0
        under = 0 < i and x - 0.4 * h < WW / 2 and y - 0.4 * h < WD  # these are where the wall comes down; the first is in the hole, and is thrown against the edge of it
        S.put(me, lambda b, i=i, x=x, y=y, z=z, a=a, under=under: (REST if i == 0 and b >= TB - 0.02 else ((x, y, z - (2.0 if under and b >= TB - 0.02 else 0)), (0, falls(round(b, 4))[i], a))) + (ONE, shade(i)), shade(i), flat=True).rotation_mode = "XYZ"
def up(b): return 26 * (1 - pr(b, LAND - 1.15, 1.15)) ** 1.0 * (1 - 0.42 * pr(b, LAND - 1.15, 1.15)) if b > 25.5 else 0.0  # how high the next wall still is
def pose(b): return (0, WD, up(b)), (wallfall(b) if b < 25.5 else 0.0)
def wall(S):
    me = card(S, WW, WH, WT, WR, WD, 0.03, 0.10); S.put(me, lambda b: (pose(b)[0], tuple((Matrix.Rotation(-PI / 2, 3, "Z") @ Matrix.Rotation(pose(b)[1], 3, "Y")).to_euler()), ONE), WORLD, flat=True); shaft(S)
def lit(b): return 1 - smooth(pr(b, 16.62, 0.4)) if b < 19.99 else 1.0  # the last card leans on the wall and covers the window
def shaft(S, k=0.215, n=64):  # the sun in the dust between the window and the floor; only the far side of it can be seen, or there is a veil over whoever stands in it
    m = bpy.data.materials.new("shaft"); m.use_nodes = True; N_, L = m.node_tree.nodes, m.node_tree.links; N_.clear(); e, t, x, o, w, p, q = (N_.new(u) for u in ("ShaderNodeEmission", "ShaderNodeBsdfTransparent", "ShaderNodeAddShader", "ShaderNodeOutputMaterial", "ShaderNodeLayerWeight", "ShaderNodeMath", "ShaderNodeMath")); g = N_.new("ShaderNodeNewGeometry"); y = N_.new("ShaderNodeMath"); y.operation = "MULTIPLY_ADD"; y.inputs[1].default_value = 1.0; y.inputs[2].default_value = 0.0; L.new(g.outputs["Backfacing"], y.inputs[0]); e.inputs[0].default_value = (k, 0.74 * k, 0.62 * k, 1)
    w.inputs[0].default_value = 0.5; p.operation = "SUBTRACT"; p.inputs[0].default_value = 1; L.new(w.outputs["Facing"], p.inputs[1]); q.operation = "MULTIPLY"; L.new(y.outputs[0], q.inputs[1]); L.new(p.outputs[0], q.inputs[0]); L.new(q.outputs[0], e.inputs[1]); L.new(t.outputs[0], x.inputs[0]); L.new(e.outputs[0], x.inputs[1]); L.new(x.outputs[0], o.inputs[0]); m.cycles.emission_sampling = "NONE"
    C = [(WR * 0.985 * math.cos(i / n * TAU), WD + WR * 0.985 * math.sin(i / n * TAU)) for i in range(n)]; me = mesh("shaft", [(x, 0, z) for x, z in C] * 2, [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)], [m]); ob = S.put(me); ob.visible_shadow = ob.visible_diffuse = ob.visible_glossy = False
    def f(b):
        (_, y0, dz), th = pose(b); T_ = [(x, y0 - z * math.sin(th), z * math.cos(th) + dz) for x, z in C]; B_ = [(x, y - z - WT, -WT) for x, y, z in T_]; me.vertices.foreach_set("co", np.array(T_ + B_, np.float32).ravel()); me.update(); ob.hide_render = th > 1.45 or dz > 0.9 or lit(b) <= 0; e.inputs[0].default_value = (k * lit(b), 0.74 * k * lit(b), 0.62 * k * lit(b), 1)
    S.each.append(f)
def sun(S, power=5.2, fill=0.42):
    l = bpy.data.lights.new("sun", "SUN"); l.energy = power; l.angle = 0.02; l.color = (1, 0.90, 0.74); o = bpy.data.objects.new("sun", l); S.col.objects.link(o); o.rotation_euler = Vector((0, -1, -1)).to_track_quat("-Z", "Y").to_euler(); S.fill = fill
def one(S, fn, light=1.0):  # somebody; and a little light that is only for them
    have = set(bpy.data.objects); bot(S, HERO, fn, 1.25); c = bpy.data.collections.new("one"); [c.objects.link(o) for o in bpy.data.objects if o not in have and o.type == "MESH"]
    o = lamp(S, (-2.6, -7, 3.2), (0, 0, 0.4), 2.0, 150 * light, (0.86, 0.94, 1.0)); o.light_linking.receiver_collection = c; o.visible_camera = False
    a = bpy.data.objects["sun"]; l = a.data.copy(); l.energy, l.color = 0.66 * a.data.energy, (0.62, 0.84, 1.0); e = bpy.data.objects.new("sun2", l); S.col.objects.link(e); e.rotation_euler = a.rotation_euler; e.light_linking.receiver_collection = c  # the same sun, a little cooler: blue stays blue
    x = bpy.data.collections.new("rest"); [x.objects.link(o) for o in c.objects]; a.light_linking.receiver_collection = x
    for q in x.collection_objects: q.light_linking.link_state = "EXCLUDE"
def finish(S, fog=(30, 240)):
    setup(fog=fog, air=SKYC, **Q); r = stone().node_tree.nodes["fog"]; r.inputs[1].default_value, r.inputs[2].default_value = fog; sc = bpy.context.scene; bg = next(n for n in sc.world.node_tree.nodes if n.type == "BACKGROUND"); n, l = sc.world.node_tree.nodes, sc.world.node_tree.links
    p = n.new("ShaderNodeLightPath"); m = n.new("ShaderNodeMix"); m.data_type = "RGBA"; m.inputs[6].default_value = tuple(S.fill * v for v in mix(SKYC[:3], (0.62, 0.62, 1.0), 0.45)) + (1,); tc = n.new("ShaderNodeTexCoord"); sx = n.new("ShaderNodeSeparateXYZ"); mr = n.new("ShaderNodeMapRange"); mr.interpolation_type = "SMOOTHSTEP"; mr.inputs[1].default_value, mr.inputs[2].default_value = 0.0, 0.42; g = n.new("ShaderNodeMix"); g.data_type = "RGBA"; g.inputs[6].default_value = HOR; g.inputs[7].default_value = TOP; l.new(tc.outputs["Generated"], sx.inputs[0]); l.new(sx.outputs[2], mr.inputs[0]); l.new(mr.outputs[0], g.inputs[0]); l.new(g.outputs[2], m.inputs[7]); l.new(p.outputs["Is Camera Ray"], m.inputs[0]); l.new(m.outputs[2], bg.inputs[0])
    t = sc.compositing_node_group; R = next(x for x in t.nodes if x.bl_idname == "CompositorNodeRLayers"); t.links.new(R.outputs["Image"], next(x for x in t.nodes if x.bl_idname == "NodeGroupOutput").inputs[0]); sc.cycles.max_bounces = 6; sc.cycles.diffuse_bounces = 3; sc.cycles.transparent_max_bounces = 8
def puffs(S, P):  # dust, as round as everything else here: (when, where, which way, how big, how long)
    me = S.once("puff", lambda: mesh("puff", *ball(1, 24), [stone()])); c = mix(WORLD, (1, 0.90, 0.88, 1), 0.30)
    for t, p, v, r, d in P:
        def f(b, t=t, p=p, v=v, r=r, d=d): k = pr(b, t, d); g = eo(k); s = r * (eo(min(1, k * 5)) * (1 - smooth(pr(k, 0.25, 0.75)))) if 0 < k < 1 else 0; return (p[0] + v[0] * g, p[1] + v[1] * g, max(s * 0.3, p[2] + v[2] * g)), NO, (max(1e-4, s),) * 3
        S.put(me, f, c)
def edge(t, n, x0, x1, y0, y1, far, r, d, seed=0):  # along the edges of what came down
    R = []
    for i in range(n):
        h = lambda k: hsh(i * 7.3 + k + seed); q = h(0) * 2 * (x1 - x0 + y1 - y0); w, l = x1 - x0, y1 - y0
        p, v = ((x0 + q, y0), (0, -1)) if q < w else ((x1, y0 + q - w), (1, 0)) if q < w + l else ((x1 - (q - w - l), y1), (0, 1)) if q < 2 * w + l else ((x0, y1 - (q - 2 * w - l)), (-1, 0)); m = far * (0.35 + 0.9 * h(1)); R.append((t + 0.05 * h(2), (*p, 0.1), (v[0] * m + 0.5 * (h(3) - 0.5), v[1] * m + 0.5 * (h(4) - 0.5), m * 0.30 * h(5)), r * (0.35 + 0.9 * h(6) ** 2), d * (0.6 + 0.6 * h(7))))
    return R
def hop(b, L): return sum(a * math.sin(pr(b, t, 0.42 + a) * PI) for t, a in L)
def blink(b, L): return min([1.0] + [abs(b - t) / 0.16 if abs(b - t) < 0.16 else 1 for t in L])
def at(b):  # along the chain, where it is falling just now: (x, y, how big, which way), between one and the next
    i = max(0, max(k for k in range(N) if T[k] <= b or k == 0)); t1 = T[i + 1] if i < N - 1 else TW; k = pr(b, T[i], t1 - T[i]); j = min(i + 1, N - 1); return tuple(lerp(u, v, k) for u, v in zip((AT[i][0], AT[i][1], math.log(HI[i]), AT[i][2]), (AT[j][0], AT[j][1], math.log(HI[j]), AT[j][2])))

# ================================================================== 1. it should not touch it
HOME = lambda b: (0, -8.6 + 0.10 * b, 1.75)
SEE = lambda b: (0, 0, 1.95); HERE_ = -0.25
def shot1(S):
    H = Hits(); ground(S, WORLD); wall(S); chain(S, 0, 5); sun(S)
    def f(b):
        lk = track(b, [(0, (0, 0)), (0.95, (0, 0)), (1.1, (0.95, -0.45), eo), (1.75, (0.95, -0.45)), (1.9, (0, 0.05), eo), (2.3, (0, 0.05)), (2.45, (-0.95, 0.05), eo), (2.75, (-0.95, 0.05)), (2.95, (0.95, -0.4), eo), (4.6, (0.95, -0.4)), (4.8, (0.98, 0.0), eo)]); x = track(b, [(3.0, HERE_), (3.4, 0.10, eo), (3.85, 0.05), (4.0, 0.17, ei), (4.35, 0.10)]); r = track(b, [(3.2, 0.2), (3.6, 0.92, eo), (4.4, 0.92), (4.7, 1.7, back)])
        return dict(x=x, z=-WT + hop(b, [(3.0, 0.05), (4.55, 0.10)]), look=lk, lid=blink(b, (0.5, 2.1)), arms=(track(b, [(4.4, 0.2), (4.7, 1.7, back)]), r), long=(1, track(b, [(3.85, 1), (4.0, 1.35, ei), (4.35, 1)])), lean=track(b, [(3.1, 0), (3.6, 0.10), (3.85, 0.04), (4.0, 0.22, ei), (4.5, 0)]), sq=0.12 * math.exp(-((b - 3.0) / 0.12) ** 2), wag=0.25 * math.sin(b * 1.4) * 0, yaw=-0.0)
    one(S, f); camera(S, H, HOME, SEE, 58, 0.7, focus=lambda b: (0, 0, 0.6)); finish(S)

# ================================================================== 2. each a little bigger than the last
def shot2(S):
    H = Hits(); [H.add(t, 0, 0, 0.10 * HI[i]) for i, t in enumerate(T) if 5 <= t < 9]; ground(S, WORLD); wall(S); chain(S); sun(S); one(S, lambda b: dict(x=0.1, z=-WT + hop(b, [(5.5, 0.1), (6.5, 0.1), (7.5, 0.1)]), look=(0.98, 0), arms=(1.7, 1.7)))
    def eye(b): x, y, h, a = at(b); h = math.exp(h); return (x - 1.5 * h, y - 5.0 * h, 1.25 * h)
    def to(b): x, y, h, a = at(b); h = math.exp(h); return (x + 0.10 * h, y + 0.1 * h, 0.62 * h)
    camera(S, H, eye, to, 38, 1.2, shake=0.04); finish(S)

# ================================================================== 3. and what is at the end of it
def shot3(S):
    H = Hits(); [H.add(t, 0, 0, 0.5) for t in (9, 10, 11, 12)]; ground(S, WORLD); wall(S); chain(S); sun(S); one(S, lambda b: dict(x=0.1, z=-WT + 0.5 * abs(math.sin((b - 8.5) * PI)), look=(0.98, 0), arms=(1.8, 1.8)), 0.6)
    camera(S, H, lambda b: track(b, [(8.7, (7.6, -5, 15)), (11.2, (4.6, -14, 43), smooth), (13.6, (4.3, -15, 46), lambda k: k)]), lambda b: track(b, [(8.7, (7.4, 3.0, 0)), (11.2, (3.6, 6.6, 0), smooth), (13.6, (3.4, 6.4, 0), lambda k: k)]), 36, 5, shake=0.10); finish(S, (90, 400))

# ================================================================== 4. it can hear something
THUD = [(14, 0.10), (16, 0.17), (18, 0.26)]
def shot4(S):
    H = Hits(); H.add(14, 0, 0, 0.7); H.add(16, 0, 0, 1.3); H.add(18, 0, 0, 2.4); ground(S, WORLD); wall(S); chain(S); sun(S)
    def f(b):
        lk = track(b, [(13.4, (0.98, 0)), (14.1, (0.98, 0)), (14.3, (0.2, 0.2), eo), (15.0, (0.2, 0.2)), (15.2, (-0.95, 0.0), eo), (16.05, (-0.95, 0)), (16.25, (0, 0.3), eo), (16.9, (0, 0.3)), (17.2, (0, 0.95), eo), (18.0, (0, 0.95)), (18.12, (0, 0.0), eo)])
        return dict(x=0.05, z=-WT + hop(b, THUD) + (0.09 * abs(math.sin((b - 13.5) * TAU)) if b < 14 else 0), look=lk, lid=blink(b, (14.6, 18.55)) * track(b, [(18, 1), (18.12, 1.18, eo)]), arms=track(b, [(14.0, (1.75, 1.75)), (14.5, (0.6, 0.6)), (16, (0.6, 0.6)), (16.4, (0.25, 0.25)), (18, (0.25, 0.25)), (18.2, (0.75, 0.75), eo), (19.3, (0.5, 0.5))]), tilt=track(b, [(14.2, 0), (14.6, 0.22, eo), (15.9, 0.22), (16.3, -0.05, eo), (17.2, 0)]), yaw=track(b, [(18.75, 0), (19.45, PI, smooth)]), pitch=track(b, [(19.3, 0), (19.9, -0.34, smooth)]), wag=0.5 * sum(math.exp(-(b - t) * 4) * math.sin((b - t) * 20) for t, _ in THUD if b > t))
    one(S, f); puffs(S, [(t + 0.02 * i, ((hsh(i + t) - 0.5) * 4.4, WD - 0.3, 0.05), ((hsh(i * 3 + t) - 0.5) * 1.2, -0.6 - 0.8 * hsh(i + 5), 0.15), 0.10 * a / 0.17 * (0.5 + hsh(i + 9)), 1.2) for t, a in THUD for i in range(14)])
    camera(S, H, lambda b: track(b, [(13.4, (0, -8.6, 1.75)), (18, (0, -9.6, 1.7), lambda k: k), (20, (0, -10.6, 1.5), smooth)]), lambda b: track(b, [(13.4, (0, 0, 1.95)), (18, (0, 0, 2.15), lambda k: k), (20, (0, 0, 2.75), smooth)]), 58, 1.0, focus=lambda b: (0, 0, 0.6), shake=0.045); finish(S)

# ================================================================== 5. the window is where it stands
def shot5(S):
    H = Hits(); H.add(24, 0, 0, 4.5); ground(S, WORLD); wall(S); chain(S, 0, N - 1); sun(S)
    one(S, lambda b: dict(x=0.02, y=0, z=-WT + hop(b, [(24, 0.30)]), yaw=PI, pitch=track(b, [(20, -0.34), (22.6, -0.40), (23.3, 0.15), (24, 0.25)]), arms=track(b, [(21.6, (0.5, 0.5)), (22.6, (1.95, 1.95), smooth)]), sq=track(b, [(23.0, 0), (23.8, 0.22), (24.0, 0.22), (24.3, 0)]), lid=1), 1.0)
    puffs(S, edge(24.0, 260, -WW / 2, WW / 2, WD - WH, WD, 4.2, 0.52, 3.0) + [(24.02, (WR * math.cos(q), WR * math.sin(q), 0.2), (0.25 * math.cos(q), 0.25 * math.sin(q), 0.5), 0.13 * (0.5 + hsh(i)), 1.0) for i in range(16) for q in (i / 16 * TAU,)] + [(24.05 + 0.25 * hsh(i + 60), ((hsh(i) - 0.5) * 7, -7.4, 0.2), ((hsh(i + 7) - 0.5) * 3.4, -3.6 - 2.6 * hsh(i + 14), 1.0 + 6.4 * hsh(i + 21)), 1.15 + 0.9 * hsh(i + 28), 4.6) for i in range(46)])
    camera(S, H, lambda b: track(b, [(20, (0, -21, 3.2)), (24, (0, -17.5, 8.6), smooth), (25.5, (0, -16.6, 9.0), eo)]), lambda b: track(b, [(20, (0, 0, 4.6)), (24, (0, -0.6, 0.6), smooth)]), 40, 5, focus=lambda b: (0, 0, 0.5), shake=0.10); finish(S)

# ================================================================== 6. it has learnt nothing
def shot6(S):
    H = Hits(); H.add(LAND, 0, 0, 2.2); H.add(TOK, 0, 0, 0.25); ground(S, WORLD); wall(S); sun(S); h = HI[0]; me = card(S, h * 0.70, h, THICK * h, 0.115 * h, 0.37 * h, 0.022 * h, 0.05 * h)
    def small(b): k = pr(b, LIFT - 0.85, 0.85); a = 1.15 * (1 - smooth(k)); w = 0.16 * math.exp(-(b - LIFT) * 3.5) * math.sin((b - LIFT) * 13) if b > LIFT else 0; w += 0.10 * math.exp(-(b - LAND) * 3.5) * math.sin((b - LAND) * 15) if b > LAND else 0; return (lerp(0.60, AT[0][0], smooth(k)), lerp(-0.12, 0, k), -WT + 0.14 * math.sin(k * PI) + abs(w) * 0.05), (0, a + w, lerp(0.25, 0, k)), ONE, shade(0)
    S.put(me, small, WORLD, flat=True)
    for i in range(1, 5): g = HI[i]; x, y, a = AT[i]; S.put(card(S, g * 0.70, g, THICK * g, 0.115 * g, 0.37 * g, 0.022 * g, 0.05 * g), lambda b, x=x, y=y, a=a, i=i: ((x, y, 9 * (1 - pr(b, TOK - 0.75 + 0.12 * (i - 1), 0.75))), (0, 0, a), ONE if b > TOK - 1 else (0.001,) * 3, shade(i)), shade(i), flat=True)
    def f(b):
        lk = track(b, [(28.0, (0, 0)), (28.3, (-0.95, 0.05), eo), (28.9, (-0.95, 0.05)), (29.15, (0.95, 0.1), eo), (29.6, (0.95, 0.1)), (29.8, (0, 0), eo), (30.5, (0, 0)), (30.7, (0.95, -0.7), eo), (32.3, (0.95, -0.5)), (32.5, (0, 0), eo), (33.1, (0, 0)), (33.35, (0, 0.95), eo), (33.95, (0, 0.95)), (34.08, (0, 0), eo), (35.02, (0, 0)), (35.14, (0.95, 0.0), eo), (35.5, (0.95, 0)), (35.66, (0, 0), eo)])
        x = track(b, [(30.8, HERE_ + 0.2), (31.1, 0.02), (31.9, 0.05), (32.3, 0.0), (32.9, HERE_)]); lid = track(b, [(27.2, 0.02), (27.4, 0.45, eo), (27.75, 0.45), (27.95, 1.1, eo), (28.2, 1), (29.85, 1), (30.05, 0.4), (30.4, 0.4), (30.6, 1)])
        return dict(x=x, z=-WT + hop(b, [(30.85, 0.05), (32.5, 0.10), (LAND, 0.22), (TOK, 0.03)]), look=lk, lid=lid * blink(b, (33.0, 34.6)), arms=(track(b, [(28.0, 1.95), (28.4, 1.5), (29.8, 1.5), (30.1, 0.1), (32.3, 0.2), (32.6, 0.9, back), (33.2, 0.2)]), track(b, [(28.0, 1.95), (28.4, 1.5), (29.8, 1.5), (30.1, 0.1), (31.0, 0.1), (31.2, 0.35), (32.0, 0.85), (32.6, 0.9, back), (33.2, 0.2)])), long=(1, track(b, [(31.0, 1), (31.2, 1.4), (31.9, 1.25), (32.3, 1)])), lean=track(b, [(30.95, 0), (31.25, 0.42, eo), (32.0, 0.10), (32.3, 0)]), sq=track(b, [(25.5, 0.20), (27.8, 0.16), (28.1, -0.04, eo), (28.5, 0), (29.85, 0), (30.1, 0.10), (30.5, 0.0)]) + 0.10 * math.exp(-((b - 32.45) / 0.10) ** 2), tilt=0, wag=0.5 * sum(math.exp(-(b - t) * 4) * math.sin((b - t) * 20) for t in (LAND,) if b > t))
    one(S, f); q = edge(24.4, 60, -2.6, 2.6, 0.9, 3.2, 1.0, 0.24, 4.2, 3) + [(24.3 + 0.25 * hsh(i + 60), ((hsh(i) - 0.5) * 2.2, -4.6, 0.4 + 2.6 * hsh(i + 7)), ((hsh(i) - 0.5) * 2.4, 0.9 * hsh(i + 14), 0.35), 0.52 + 0.42 * hsh(i + 28), 3.6 + 1.0 * hsh(i + 33)) for i in range(44)]; puffs(S, q + [(LAND + 0.02 * hsh(i), ((hsh(i + 40) - 0.5) * 5, WD - 0.35, 0.05), ((hsh(i * 3) - 0.5) * 1.4, -0.9 - 1.2 * hsh(i + 5), 0.25), 0.24 * (0.4 + hsh(i + 9)), 1.7) for i in range(26)])
    camera(S, H, lambda b: HOME(b - BEATS), SEE, 58, 0.7, focus=lambda b: (0, 0, 0.6), shake=0.045); finish(S)

if __name__ == "__main__":
    t0 = time.time(); os.makedirs(out, exist_ok=True); i = next(k for k, (a, z) in enumerate(SHOTS) if a <= f0 < z); f1 = min(f1, SHOTS[i][1] - 1); S = Stage(); S.each = []; (shot1, shot2, shot3, shot4, shot5, shot6)[i](S); S.bake(f0, f1, PER); sc = bpy.context.scene; sc.render.image_settings.file_format = "OPEN_EXR"; sc.render.image_settings.color_depth = "16"; sc.render.image_settings.exr_codec = "ZIP"; sc.render.image_settings.color_mode = "RGB"; print("BUILT", i + 1, len(S.things), round(time.time() - t0, 1), "G", round(G, 3), flush=True)
    from bpy_extras.object_utils import world_to_camera_view as uv
    for f in range(f0, f1 + 1, int(opt.get("--step", 1))):
        p = os.path.join(out, f"{f:04d}.exr")
        if os.path.exists(p) and "--again" not in opt: continue
        t = time.time(); sc.frame_set(f); b = f / PER; [g(b) for g in S.each]; sc.render.filepath = p; bpy.ops.render.render(write_still=True); q = uv(sc, sc.camera, Vector((0, 0, 0))); json.dump(dict(u=q.x, v=1 - q.y, d=q.z), open(p[:-4] + ".json", "w")); print("FRAME", f, round(time.time() - t, 1), flush=True)
