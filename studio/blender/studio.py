"""Builds a place from a recipe and films it. Run by the studio:

    blender --background --factory-startup --python studio.py -- job.json

job.json: {recipe, seconds, fps, width, height, out, stills?, engine?, samples?, textures?}
Frames land in <out>/0001.png and up, progress in <out>/progress.json. Frames that exist are not made again,
so an interrupted job goes on where it stopped.
"""
import json
import math
import os
import random
import sys
import time

import bpy
import bmesh
from mathutils import Matrix, Vector, noise

JOB = json.load(open(sys.argv[sys.argv.index("--") + 1], encoding="utf-8"))
R = JOB["recipe"]
OUT = JOB["out"]
FPS = JOB.get("fps", 24)
FRAMES = max(1, round(JOB["seconds"] * FPS))
rnd = random.Random(R.get("seed", 1))
NIGHT = R["time"] in ("night", "dusk")
FX = set(R.get("effects", []))
scene = bpy.context.scene


def report(**more):
    tmp = os.path.join(OUT, "progress.tmp")
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump({"at": time.time(), "pid": os.getpid(), "frames": FRAMES, **more}, f)
    os.replace(tmp, os.path.join(OUT, "progress.json"))


# ── Small tools ─────────────────────────────────────────────
def rgb(h, k=1.0):
    c = [int(h[i : i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple((x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4) * k for x in c) + (1.0,)


def add(name, data, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1), parent=None):
    o = bpy.data.objects.new(name, data)
    o.location, o.rotation_euler, o.scale = loc, rot, scale
    scene.collection.objects.link(o)
    if parent:
        o.parent = parent
    return o


def mesh(name, verts, faces, mat=None, smooth=False):
    m = bpy.data.meshes.new(name)
    m.from_pydata(verts, [], faces)
    m.validate()
    if mat:
        m.materials.append(mat)
    if smooth:
        m.shade_smooth()
    return m


def shape(name, build, mat=None, smooth=False):
    bm = bmesh.new()
    build(bm)
    m = bpy.data.meshes.new(name)
    bm.to_mesh(m)
    bm.free()
    if mat:
        m.materials.append(mat)
    if smooth:
        m.shade_smooth()
    return m


def box(name, size, loc, mat=None, rot=(0, 0, 0), bevel=0.0):
    def build(bm):
        bmesh.ops.create_cube(bm, size=1)
        bmesh.ops.scale(bm, vec=size, verts=bm.verts)
        if bevel:
            bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=2, affect="EDGES")

    return add(name, shape(name, build, mat), loc, rot)


def tube(name, r1, r2, h, loc, mat=None, seg=24, smooth=True):
    def build(bm):
        bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r1, radius2=r2, depth=h)

    return add(name, shape(name, build, mat, smooth), (loc[0], loc[1], loc[2] + h / 2))


def key(o, path, frames, index=-1, ease="LINEAR"):
    for f, v in frames:
        if index >= 0:
            getattr(o, path)[index] = v
        else:
            setattr(o, path, v)
        o.keyframe_insert(path, index=index, frame=f)
    act = o.animation_data.action
    slot = o.animation_data.action_slot
    for layer in act.layers:
        for strip in layer.strips:
            bag = strip.channelbag(slot)
            for c in bag.fcurves if bag else []:
                if c.data_path == path:
                    for k in c.keyframe_points:
                        k.interpolation = ease


def light(name, kind, loc, power, color, size=0.3, target=None, spot=60):
    d = bpy.data.lights.new(name, kind)
    d.energy, d.color = power, color[:3]
    if kind == "SUN":
        d.angle = size
    elif kind == "AREA":
        d.size = size
        d.use_shadow = True
    else:
        d.shadow_soft_size = size
    if kind == "SPOT":
        d.spot_size, d.spot_blend = math.radians(spot), 0.6
    o = add(name, d, loc)
    if kind == "AREA":
        o.visible_glossy = o.visible_camera = False  # the lamp itself must not show up in floors and windows
    if target is not None:
        o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    return o


# ── Materials ───────────────────────────────────────────────
class Nodes:
    def __init__(self, name, tree=None):
        self.mat = None
        if tree is None:
            self.mat = bpy.data.materials.new(name)
            self.mat.use_nodes = True
            tree = self.mat.node_tree
        self.t = tree
        self.t.nodes.clear()

    def __call__(self, kind, inputs=None, **props):
        n = self.t.nodes.new("ShaderNode" + kind)
        for k, v in props.items():
            setattr(n, k, v)
        for k, v in (inputs or {}).items():
            if isinstance(v, bpy.types.NodeSocket):
                self.t.links.new(v, n.inputs[k])
            else:
                n.inputs[k].default_value = v
        return n

    def out(self, surface=None, volume=None):
        o = self("OutputMaterial")
        if surface:
            self.t.links.new(surface.outputs[0], o.inputs["Surface"])
        if volume:
            self.t.links.new(volume.outputs[0], o.inputs["Volume"])
        return self.mat


def ramp(n, fac, stops):
    r = n("ValToRGB", {"Fac": fac})
    el = r.color_ramp.elements
    while len(el) < len(stops):
        el.new(0.5)
    for e, (p, c) in zip(el, stops):
        e.position, e.color = p, c
    return r.outputs["Color"]


CACHE = {}


def once(f):
    def g(*a):
        k = (f.__name__, a)
        if k not in CACHE:
            CACHE[k] = f(*a)
        return CACHE[k]

    return g


def scanned(kind, scale):
    """A scanned Poly Haven surface, when the studio downloaded one for this kind."""
    t = (JOB.get("textures") or {}).get(kind)
    if not t:
        return None
    n = Nodes(kind + "-scan")
    pos = n("TexCoord").outputs["Object"]
    vec = n("Mapping", {"Vector": pos, "Scale": (scale,) * 3}).outputs["Vector"]

    def image(which, data):
        if which not in t:
            return None
        i = n("TexImage", {"Vector": vec}, projection="BOX", projection_blend=0.25)
        i.image = bpy.data.images.load(t[which], check_existing=True)
        if data:
            i.image.colorspace_settings.name = "Non-Color"
        return i.outputs["Color"]

    color, rough, bump = image("color", False), image("rough", True), image("height", True)
    b = n("BsdfPrincipled", {"Base Color": color, "Roughness": rough if rough else 0.8})
    if bump:
        n.t.links.new(n("Bump", {"Height": bump, "Strength": 0.7, "Distance": 0.08}).outputs["Normal"], b.inputs["Normal"])
    return n.out(b)


@once
def stone(color="#4a4740", scale=1.0, wet=0.0):
    got = scanned("stone", 0.25 * scale)
    if got:
        return got
    n = Nodes("stone")
    pos = n("TexCoord").outputs["Object"]
    bricks = n("TexBrick", {"Vector": n("Mapping", {"Vector": pos, "Rotation": (math.pi / 2, 0, 0)}).outputs["Vector"], "Scale": 1.1 * scale, "Mortar Size": 0.018, "Color1": rgb(color, 1.0), "Color2": rgb(color, 0.55), "Mortar": rgb(color, 0.18), "Row Height": 0.42, "Brick Width": 0.9})
    dirt = n("TexNoise", {"Vector": pos, "Scale": 0.35 * scale, "Detail": 12.0, "Roughness": 0.65}).outputs["Fac"]
    grain = n("TexNoise", {"Vector": pos, "Scale": 9.0 * scale, "Detail": 8.0}).outputs["Fac"]
    col = n("Mix", {6: bricks.outputs["Color"], 7: rgb(color, 0.12), 0: ramp(n, dirt, [(0.42, (0, 0, 0, 1)), (0.72, (0.85, 0.85, 0.85, 1))])}, data_type="RGBA")
    height = n("Math", {0: n("Math", {0: bricks.outputs["Fac"], 1: -0.8}, operation="MULTIPLY").outputs[0], 1: grain}, operation="ADD").outputs[0]
    bump = n("Bump", {"Height": height, "Strength": 0.75, "Distance": 0.06})
    b = n("BsdfPrincipled", {"Base Color": col.outputs[2], "Roughness": 0.9 - 0.6 * wet, "Normal": bump.outputs["Normal"]})
    return n.out(b)


@once
def ground(color="#1d1f18", rock="#3a3834", wet=0.0):
    n = Nodes("ground")
    pos = n("TexCoord").outputs["Object"]
    a = n("TexNoise", {"Vector": pos, "Scale": 0.35, "Detail": 14.0, "Roughness": 0.62}).outputs["Fac"]
    slope = n("SeparateXYZ", {0: n("NewGeometry").outputs["Normal"]}).outputs["Z"]
    col = n("Mix", {0: ramp(n, slope, [(0.55, (1, 1, 1, 1)), (0.85, (0, 0, 0, 1))]), 6: rgb(color), 7: rgb(rock)}, data_type="RGBA")
    col = n("Mix", {0: a, 6: col.outputs[2], 7: rgb(color, 0.3)}, data_type="RGBA")
    snow = R["weather"] == "snow"
    if snow:
        col = n("Mix", {0: ramp(n, slope, [(0.6, (0, 0, 0, 1)), (0.86, (1, 1, 1, 1))]), 6: col.outputs[2], 7: rgb("#c9d3df")}, data_type="RGBA")
    bump = n("Bump", {"Height": n("TexNoise", {"Vector": pos, "Scale": 1.7, "Detail": 15.0, "Roughness": 0.7}).outputs["Fac"], "Strength": 0.9, "Distance": 0.35})
    return n.out(n("BsdfPrincipled", {"Base Color": col.outputs[2], "Roughness": 0.95 - 0.55 * wet, "Normal": bump.outputs["Normal"]}))


@once
def plain(color, rough=0.6, metal=0.0, coat=0.0):
    n = Nodes("plain")
    pos = n("TexCoord").outputs["Object"]
    v = n("TexNoise", {"Vector": pos, "Scale": 3.0, "Detail": 8.0}).outputs["Fac"]
    r = n("MapRange", {"Value": v, "To Min": max(0.02, rough - 0.12), "To Max": min(1.0, rough + 0.12)}).outputs["Result"]
    return n.out(n("BsdfPrincipled", {"Base Color": rgb(color), "Roughness": r, "Metallic": metal, "Coat Weight": coat}))


@once
def wood(color="#2a1509", polish=0.35):
    got = scanned("wood", 0.5)
    if got:
        return got
    n = Nodes("wood")
    pos = n("Mapping", {"Vector": n("TexCoord").outputs["Object"], "Scale": (0.6, 6.0, 6.0)}).outputs["Vector"]
    v = n("TexNoise", {"Vector": pos, "Scale": 2.2, "Detail": 10.0, "Distortion": 1.2}).outputs["Fac"]
    col = ramp(n, v, [(0.3, rgb(color, 0.35)), (0.7, rgb(color, 1.3))])
    return n.out(n("BsdfPrincipled", {"Base Color": col, "Roughness": polish, "Coat Weight": 0.5, "Coat Roughness": 0.12, "Normal": n("Bump", {"Height": v, "Strength": 0.12}).outputs["Normal"]}))


@once
def marble(color="#0b0b0d", vein="#6d655c"):
    got = scanned("marble", 0.35)
    if got:
        return got
    n = Nodes("marble")
    pos = n("TexCoord").outputs["Object"]
    v = n("TexNoise", {"Vector": pos, "Scale": 0.7, "Detail": 12.0, "Distortion": 1.8}).outputs["Fac"]
    col = ramp(n, v, [(0.0, rgb(color)), (0.485, rgb(color)), (0.5, rgb(vein)), (0.515, rgb(color)), (1.0, rgb(color))])
    return n.out(n("BsdfPrincipled", {"Base Color": col, "Roughness": 0.08, "Coat Weight": 0.3}))


@once
def velvet(color):
    n = Nodes("velvet")
    v = n("TexNoise", {"Vector": n("TexCoord").outputs["Object"], "Scale": 40.0, "Detail": 4.0}).outputs["Fac"]
    return n.out(n("BsdfPrincipled", {"Base Color": rgb(color), "Roughness": 0.85, "Sheen Weight": 0.8, "Sheen Tint": rgb(color, 2.5), "Normal": n("Bump", {"Height": v, "Strength": 0.15}).outputs["Normal"]}))


@once
def glow(color, power):
    n = Nodes("glow")
    return n.out(n("Emission", {"Color": rgb(color), "Strength": power}))


@once
def glass(tint="#aab4c0", rough=0.02):
    n = Nodes("glass")
    clear = n("BsdfTransparent", {"Color": rgb(tint)})
    shine = n("BsdfGlossy", {"Roughness": rough, "Color": (1, 1, 1, 1)})
    return n.out(n("MixShader", {0: n("Fresnel", {"IOR": 1.45}).outputs[0], 1: clear.outputs[0], 2: shine.outputs[0]}))


@once
def shards():
    n = Nodes("shards")
    edge = n("Math", {0: n("Fresnel", {"IOR": 1.5}).outputs[0], 1: 0.22}, operation="MAXIMUM").outputs[0]
    return n.out(n("MixShader", {0: edge, 1: n("BsdfTransparent", {"Color": rgb("#c4d6de")}).outputs[0], 2: n("BsdfPrincipled", {"Base Color": rgb("#dfeaf0"), "Roughness": 0.06, "Metallic": 1.0}).outputs[0]}))


@once
def windows(lit, warm="#ffb566", wall="#0b0d12", sx=1.6, sz=3.2):
    """A facade whose windows are lit at random, for buildings that are seen from far away."""
    n = Nodes("windows")
    geo = n("NewGeometry")
    p = n("SeparateXYZ", {0: geo.outputs["Position"]})
    nor = n("SeparateXYZ", {0: geo.outputs["Normal"]})
    m = lambda op, a, b=0.0: n("Math", {0: a, 1: b}, operation=op).outputs[0]
    along = m("ADD", m("MULTIPLY", p.outputs["X"], m("ABSOLUTE", nor.outputs["Y"])), m("MULTIPLY", p.outputs["Y"], m("ABSOLUTE", nor.outputs["X"])))
    u, v = m("DIVIDE", along, sx), m("DIVIDE", p.outputs["Z"], sz)
    frame = m("MULTIPLY", m("GREATER_THAN", m("FRACT", u), 0.28), m("GREATER_THAN", m("FRACT", v), 0.42))
    side = m("LESS_THAN", m("ABSOLUTE", nor.outputs["Z"]), 0.5)
    cell = n("CombineXYZ", {0: m("FLOOR", u), 1: m("FLOOR", v), 2: m("FLOOR", m("MULTIPLY", geo.outputs["Random Per Island"], 97.0))})
    noise_ = n("TexWhiteNoise", {"Vector": cell.outputs[0]}, noise_dimensions="3D")
    on = m("MULTIPLY", m("MULTIPLY", m("LESS_THAN", noise_.outputs["Value"], lit), frame), side)
    tone = n("Mix", {0: m("FRACT", m("MULTIPLY", noise_.outputs["Value"], 71.0)), 6: rgb(warm), 7: rgb("#cfe0ff")}, data_type="RGBA")
    return n.out(n("BsdfPrincipled", {"Base Color": rgb(wall), "Roughness": 0.25, "Metallic": 0.3, "Emission Color": tone.outputs[2], "Emission Strength": m("MULTIPLY", on, m("MULTIPLY_ADD", noise_.outputs["Value"], 9.0))}))


# ── Pieces ──────────────────────────────────────────────────
def terrain(size, res, height, mat, z=0.0, flat=0.0, name="terrain", ridges=False):
    seed = Vector((rnd.uniform(-900, 900), rnd.uniform(-900, 900), 0))
    verts, faces = [], []

    def f(x, y):
        p = Vector((x, y, 0)) / size
        if ridges:
            # sharp crests: noise folded at zero, with finer detail on top
            up = (1 - min(1, abs(noise.noise(p * 3.1 + seed)) * 2.2)) ** 2 * 0.75 + 0.25 * (noise.fractal(p * 9 + seed, 0.9, 2.1, 6) * 0.5 + 0.5)
        else:
            up = noise.fractal(p * 4.5 + seed, 1.0, 2.1, 7) * 0.45 + 0.4
        return up * height * min(1.0, max(0.0, (math.hypot(x, y) - flat) / (size * 0.18))) + z

    for j in range(res + 1):
        for i in range(res + 1):
            x, y = (i / res - 0.5) * size, (j / res - 0.5) * size
            verts.append((x, y, f(x, y)))
    for j in range(res):
        for i in range(res):
            a = j * (res + 1) + i
            faces.append((a, a + 1, a + res + 2, a + res + 1))
    add(name, mesh(name, verts, faces, mat, True))
    return f


def pines(count, where, height):
    """Trees that share a few meshes, so thousands cost little memory."""
    leaf, bark = plain("#0d140d" if R["weather"] != "snow" else "#5b6670", 0.95), plain("#120d09", 0.9)
    kinds = []
    for k in range(4):
        def build(bm):
            layers = 9
            for i in range(layers):
                t = i / layers
                r = 1.35 * (1 - t) ** 0.85 + 0.12
                ret = bmesh.ops.create_cone(bm, cap_ends=False, segments=11, radius1=r, radius2=r * 0.12, depth=1.25, matrix=Matrix.Translation((0, 0, 1.2 + t * 6.2)))
                for v in ret["verts"]:
                    v.co += Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-0.9, 0.35))) * 0.24 * (1.1 - t)
            bmesh.ops.create_cone(bm, cap_ends=True, segments=6, radius1=0.16, radius2=0.05, depth=3, matrix=Matrix.Translation((0, 0, 1.2)))
        kinds.append(shape(f"pine{k}", build, leaf))
    n = 0
    for _ in range(count * 6):
        if n >= count:
            break
        p = where()
        if p is None:
            continue
        s = height / 8 * rnd.uniform(0.6, 1.25)
        add("pine", rnd.choice(kinds), (*p[:2], p[2] - 0.3), (0, 0, rnd.uniform(0, 6.3)), (s, s, s * rnd.uniform(0.9, 1.25)))
        n += 1


def battlements(r, z, mat, n=14, square=None):
    if square:
        w, d = square
        for side in range(4):
            length = w if side % 2 == 0 else d
            k = max(2, int(length / 1.6))
            for i in range(k):
                t = (i + 0.5) / k * length - length / 2
                x, y = [(t, d / 2), (w / 2, t), (t, -d / 2), (-w / 2, t)][side]
                yield (x, y, z), 0.0
    else:
        for i in range(n):
            a = i / n * math.tau
            yield (math.cos(a) * r, math.sin(a) * r, z), a


def tower(x, y, z, r, h, mat, roof, lit=0.35):
    tube("tower", r * 1.08, r, h, (x, y, z), mat, 28)
    tube("ledge", r * 1.0, r * 1.22, 0.9, (x, y, z + h - 0.4), mat, 28)
    block = shape("merlon", lambda bm: bmesh.ops.create_cube(bm, size=1), mat)
    for p, a in battlements(r * 1.15, z + h + 0.9, mat, max(8, int(r * 5))):
        add("merlon", block, (x + p[0], y + p[1], p[2]), (0, 0, a), (0.35, 0.7, 0.9))
    if roof:
        tube("roof", r * 1.25, 0.05, r * 3.2, (x, y, z + h + 0.6), plain("#0e0f13", 0.55), 28)
    for level in range(int(h / 4.5)):
        for a in (rnd.uniform(0, math.tau) for _ in range(3)):
            on = rnd.random() < lit
            zz = z + 3 + level * 4.5
            rr = r * (1.08 - 0.08 * (zz - z) / h) + 0.02
            box("slit", (0.08, 0.5, 1.5), (x + math.cos(a) * rr, y + math.sin(a) * rr, zz), glow("#ff9a3c", 14.0) if on else plain("#020203", 0.9), (0, 0, a))


def candle(x, y, z, s=1.0):
    h = rnd.uniform(0.12, 0.3) * s
    n = Nodes("wax") if "wax" not in CACHE else None
    if n:
        CACHE["wax"] = n.out(n("BsdfPrincipled", {"Base Color": rgb("#e8d3ae"), "Roughness": 0.5, "Subsurface Weight": 0.4, "Emission Color": rgb("#ff8a2c"), "Emission Strength": 0.25}))
    tube("candle", 0.035 * s, 0.032 * s, h, (x, y, z), CACHE["wax"], 12)
    f = add("flame", shape("flame", lambda bm: bmesh.ops.create_uvsphere(bm, u_segments=10, v_segments=8, radius=1), glow("#ffab4a", 60.0), True), (x, y, z + h + 0.045 * s), (0, 0, 0), (0.011 * s, 0.011 * s, 0.038 * s))
    phase = rnd.uniform(0, 99)
    key(f, "scale", [(k, 0.038 * s * (1 + 0.22 * noise.noise(Vector((k * 0.17, phase, 0))))) for k in range(1, FRAMES + 1, 3)], 2)
    return (x, y, z + h + 0.08)


def flicker(o, base):
    phase = rnd.uniform(0, 99)
    d = o.data
    for k in range(1, FRAMES + 1, 2):
        d.energy = base * (1 + 0.28 * noise.noise(Vector((k * 0.16, phase, 0))) + 0.1 * noise.noise(Vector((k * 0.6, phase, 5))))
        d.keyframe_insert("energy", frame=k)


def drape(name, w, h, loc, mat, folds=9, depth=0.22, rot=0.0):
    """A hanging curtain, already in folds."""
    nx, nz = 120, 24
    ph = rnd.uniform(0, 9)
    verts = [((i / nx - 0.5) * w, math.sin(i / nx * folds * math.tau + ph + 0.5 * math.sin(j * 0.2)) * depth * (0.55 + 0.45 * j / nz) + 0.06 * noise.noise(Vector((i * 0.2, j * 0.3, ph))), h * (1 - j / nz)) for j in range(nz + 1) for i in range(nx + 1)]
    faces = [(a, a + 1, a + nx + 2, a + nx + 1) for j in range(nz) for i in range(nx) for a in [j * (nx + 1) + i]]
    return add(name, mesh(name, verts, faces, mat, True), loc, (0, 0, rot))


# ── Sets. Each returns where the camera looks and from where: (target, start, direction to walk) ──
def castle():
    f = terrain(420, 230, 40, ground(), -8, 60)
    base = 34
    rock = ground("#1a1a18", "#34322e")

    def cliff(bm):
        bmesh.ops.create_icosphere(bm, subdivisions=6, radius=1)
        for v in bm.verts:
            v.co = Vector((v.co.x * 27, v.co.y * 24, v.co.z * 46))
            v.co += v.co.normalized() * (noise.fractal(v.co * 0.07, 1.0, 2.0, 7) * 6 + abs(noise.noise(v.co * 0.16)) * 4)
            v.co.z = min(v.co.z, base + noise.noise(v.co * 0.2) * 0.5)

    add("cliff", shape("cliff", cliff, rock, True), (0, 0, 0))
    m, top = stone("#57524a", 0.6), base - 1.5
    box("keep", (15, 12, 24), (0, 2, top + 12), m)
    for p, _ in battlements(0, top + 24.4, m, square=(15, 12)):
        box("merlon", (0.8, 0.8, 1.1), (p[0], p[1] + 2, p[2]), m)
    for i in range(5):
        for j in range(3):
            if rnd.random() < 0.55:
                box("lit", (0.9, 0.12, 2.0), (-5.6 + i * 2.8, -4.03, top + 7 + j * 5.5), glow("#ff9a3c", 11.0))
    tower(-9.5, -5, top, 3.4, 30, m, True)
    tower(10, -4, top, 2.9, 25, m, True)
    tower(3, 9, top, 4.2, 40, m, True, 0.5)
    tower(-15, 5, top - 4, 2.4, 21, m, False)
    tower(16.5, 5, top - 5, 2.3, 20, m, False)
    for a, b in (((-9.5, -5), (10, -4)), ((-9.5, -5), (-15, 5)), ((10, -4), (16.5, 5))):
        dx, dy = b[0] - a[0], b[1] - a[1]
        length = math.hypot(dx, dy)
        box("wall", (length, 1.6, 11), ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, top + 4), m, (0, 0, math.atan2(dy, dx)))

    def spot():
        x, y = rnd.uniform(-190, 190), rnd.uniform(-190, 150)
        if math.hypot(x, y) < 32 or abs(x) < 10 and y < -60:
            return None
        return x, y, f(x, y)

    pines(1500, spot, 13)
    if NIGHT:
        light("yard", "POINT", (0, -7, top + 3), 9000, rgb("#ff8a30"), 1.5)
        light("rim", "SPOT", (-60, 70, 90), 900000, rgb("#8fb4ff"), 5, (0, 0, 50), 40)
    return (0, 0, 44), (22, -100, max(14, f(22, -100) + 4)), 1.0


def city():
    f_mat = [windows(p, w) for p, w in ((0.22, "#ffb566"), (0.35, "#ffd9a0"), (0.12, "#ffa24d"))]
    street = plain("#0a0b0d", 0.16 if R["weather"] in ("rain", "storm") else 0.6)
    add("street", mesh("street", [(-500, -500, 0), (500, -500, 0), (500, 500, 0), (-500, 500, 0)], [(0, 1, 2, 3)], street))
    for i in range(-11, 12):
        for j in range(-9, 14):
            x, y = i * 30, j * 30
            if abs(i) <= 0 or (abs(i) == 1 and j == 2):
                continue
            d = math.hypot(x, y - 60)
            h = max(9, rnd.gauss(26, 9) + 55 * math.exp(-(d / 110) ** 2) * rnd.random())
            box("block", (rnd.uniform(15, 22), rnd.uniform(15, 22), h), (x + rnd.uniform(-2, 2), y, h / 2), rnd.choice(f_mat))
            if rnd.random() < 0.4:
                box("top", (rnd.uniform(4, 9), rnd.uniform(4, 9), 4), (x, y, h + 2), f_mat[2])
    # the tower everything belongs to
    black = windows(0.07, "#ffcf8f", "#020203", 1.4, 3.6)
    box("tower", (24, 24, 172), (0, 78, 86), black)
    box("crown", (24.4, 24.4, 0.5), (0, 78, 166), glow("#ff2a1a" if "red" in FX else "#dfe8ff", 16.0))
    box("office", (24.3, 24.3, 3.2), (0, 78, 160), glow("#ffb35c", 5.0))
    for k in range(70):
        lane = rnd.choice((-4.5, -1.8, 1.8, 4.5))
        red = lane < 0
        c = box("car", (0.9, 0.25, 0.16), (lane, 0, 0.6), glow("#ff1b10" if red else "#fff0d0", 60.0))
        y0, v = rnd.uniform(-260, 260), rnd.uniform(8, 16) * (1 if red else -1)
        key(c, "location", [(1, y0), (FRAMES + 1, y0 + v * FRAMES / FPS)], 1)
    for y in range(-240, 300, 30):
        for x in (-8.5, 8.5):
            light("lamp", "POINT", (x, y, 8), 700, rgb("#ffb066"), 0.4)
    if NIGHT:
        light("moon", "SUN", (0, 0, 100), 0.12, rgb("#9fbcff"), 0.02, (40, 60, 0))
    return (0, 78, 112), (0, -150, 26), 1.0


def forest():
    f = terrain(240, 220, 6, ground(), 0, 0)

    def spot():
        x, y = rnd.uniform(-70, 70), rnd.uniform(-34, 105)
        if abs(x - 3 * math.sin(y * 0.07)) < 4.2 + max(0, -y) * 0.1:
            return None
        return x, y, f(x, y)

    pines(850, spot, 17)
    for _ in range(140):
        x, y = rnd.uniform(-30, 30), rnd.uniform(-30, 60)
        s = rnd.uniform(0.15, 1.0) * (0.4 if abs(x) < 3 else 1)

        def rock(bm):
            bmesh.ops.create_icosphere(bm, subdivisions=3, radius=1)
            for v in bm.verts:
                v.co += v.co * noise.noise(v.co * 1.3 + Vector((x, y, 0))) * 0.7

        add("rock", shape("rock", rock, ground("#161a14", "#33322f"), True), (x, y, f(x, y)), (0, 0, x), (s, s * 1.3, s * 0.7))
    light("behind", "SPOT", (3, 74, 30), 330000, rgb("#9dbdff" if NIGHT else "#ffe2b8"), 2.5, (0, 10, 2), 60)
    light("moon", "SUN", (0, 0, 90), 0.12, rgb("#8fb0ee" if NIGHT else "#ffe8c4"), 0.02, (-40, -70, 0))
    return (0, 26, f(0, 26) + 4.0), (0, -24, f(0, -24) + 1.9), 1.0


def sea():
    n = Nodes("water")
    b = n("BsdfPrincipled", {"Base Color": rgb("#03070b"), "Roughness": 0.07, "IOR": 1.33, "Specular IOR Level": 0.6})
    n.out(b)
    m = mesh("sea", [(-1, -1, 0), (1, -1, 0), (1, 1, 0), (-1, 1, 0)], [(0, 1, 2, 3)], n.mat)
    o = add("sea", m)
    oc = o.modifiers.new("ocean", "OCEAN")
    storm = R["weather"] in ("storm", "rain")
    oc.geometry_mode, oc.repeat_x, oc.repeat_y = "GENERATE", 5, 5
    oc.resolution = oc.viewport_resolution = 13
    oc.spatial_size, oc.wave_scale, oc.choppiness, oc.wind_velocity = 60, (4.2 if storm else 1.3), 1.25, (24 if storm else 11)
    o.location = (-150, -150, 0)
    for fr, t in ((1, 1.0), (FRAMES + 1, 1.0 + FRAMES / FPS)):
        oc.time = t
        oc.keyframe_insert("time", frame=fr)
    for layer in o.animation_data.action.layers:
        for strip in layer.strips:
            for c in strip.channelbag(o.animation_data.action_slot).fcurves:
                for k in c.keyframe_points:
                    k.interpolation = "LINEAR"
    dark = plain("#07080a", 0.5)
    ship = add("ship", None, (0, 34, 0.4))

    def hull(bm):
        rings = []
        for i in range(17):
            t = i / 16
            w = 3.6 * math.sin(math.pi * (0.08 + 0.86 * t)) ** 0.55
            lift = 2.2 * (2 * t - 1) ** 2
            rings.append([bm.verts.new((x * w, (t - 0.5) * 30, z)) for x, z in ((-1, 4 + lift), (-0.86, 1.2), (-0.3, -1.4), (0.3, -1.4), (0.86, 1.2), (1, 4 + lift))])
        for a, c in zip(rings, rings[1:]):
            for i in range(5):
                bm.faces.new((a[i], a[i + 1], c[i + 1], c[i]))
            bm.faces.new((a[5], a[0], c[0], c[5]))
        bm.faces.new(rings[0])
        bm.faces.new(rings[-1][::-1])

    add("hull", shape("hull", hull, dark, True), parent=ship)
    for y, h in ((-9, 19), (0, 24), (9, 18)):
        p = tube("mast", 0.24, 0.12, h, (0, y, 2), dark, 10)
        p.parent = ship
        for k in range(3):
            z, w = 2 + h * (0.32 + 0.24 * k), 10 - k * 2.6
            yard = tube("yard", 0.1, 0.1, w, (0, y, 0), dark, 8)
            yard.rotation_euler, yard.location, yard.parent = (0, math.pi / 2, 0), (0, y, z + h * 0.22), ship
            cells = 10
            vs = [((i / cells - 0.5) * w, y + 1.5 * math.sin(math.pi * i / cells) * math.sin(math.pi * (0.15 + 0.7 * j / cells)), z + h * 0.235 * (1 - j / cells)) for j in range(cells + 1) for i in range(cells + 1)]
            fs = [(a, a + 1, a + cells + 2, a + cells + 1) for j in range(cells) for i in range(cells) for a in [j * (cells + 1) + i]]
            add("sail", mesh("sail", vs, fs, plain("#2c2a28", 0.95), True), parent=ship)
    lamp = light("lantern", "POINT", (0, -13, 8), 900, rgb("#ff9a40"), 0.2)
    lamp.parent = ship
    sway = 0.09 if storm else 0.03
    key(ship, "rotation_euler", [(k, sway * math.sin(k / FPS * 1.1)) for k in range(1, FRAMES + 2, 6)], 1, "BEZIER")
    key(ship, "rotation_euler", [(k, sway * 0.7 * math.sin(k / FPS * 0.8 + 1)) for k in range(1, FRAMES + 2, 6)], 0, "BEZIER")
    ship.rotation_euler[2] = 0.6
    light("moon", "SPOT", (-60, 190, 90), 1500000, rgb("#a9c4ff"), 4, (0, 20, 0), 60)
    return (0, 30, 10), (6, -28, 5.5), 0.7


def hall():
    """A gothic hall: two rows of columns, ribbed arches, a long carpet and tall windows at the end."""
    m = stone("#4d483f", 1.0)
    length, half = 44, 5.4
    box("floor", (18, length + 8, 0.3), (0, length / 2, -0.15), marble("#15120f", "#4a4038"))
    for x in (-8.6, 8.6):
        box("side", (0.6, length + 8, 14), (x, length / 2, 7), m)
    box("end", (18, 0.6, 16), (0, length + 1, 8), m)

    def arch(w, thick, deep):
        def build(bm):
            pts = []
            steps = 14
            for s in (1, -1):
                arc = [(s * (w / 2 - w * (1 - math.cos(a))), w * math.sin(a) * 0.95) for a in [i / steps * math.acos(0.5) for i in range(steps + 1)]]
                pts += arc if s == 1 else arc[::-1][1:]
            for d in (-deep / 2, deep / 2):
                for x, z in pts:
                    k = 1 + thick / w * 2
                    bm.verts.new((x, d, z))
                    bm.verts.new((x * k, d, z * k))
            bm.verts.ensure_lookup_table()
            n = len(pts)
            for i in range(n - 1):
                a, b = i * 2, n * 2 + i * 2
                bm.faces.new([bm.verts[q] for q in (a, a + 2, b + 2, b)])
                bm.faces.new([bm.verts[q] for q in (a + 1, b + 1, b + 3, a + 3)])
                bm.faces.new([bm.verts[q] for q in (a, a + 1, a + 3, a + 2)])
                bm.faces.new([bm.verts[q] for q in (b, b + 2, b + 3, b + 1)])

        return shape("arch", build, m)

    cross, along = arch(half * 2, 0.4, 0.8), arch(5.4, 0.35, 0.7)
    for i in range(9):
        y = i * 5.4
        for x in (-half, half):
            tube("column", 0.62, 0.52, 7, (x, y, 0), m, 20)
            box("foot", (1.7, 1.7, 0.7), (x, y, 0.35), m, bevel=0.08)
            box("head", (1.5, 1.5, 0.5), (x, y, 7.1), m, bevel=0.08)
            if i < 8:
                add("arch", along, (x, y + 2.7, 7.3), (0, 0, math.pi / 2))
            if i % 2 == 0 or "candles" in FX:
                iron = plain("#08080a", 0.45, 0.9)
                tube("stand", 0.05, 0.03, 1.5, (x * 0.8, y + 1.2, 0), iron, 8)
                tube("plate", 0.24, 0.26, 0.04, (x * 0.8, y + 1.2, 1.5), iron, 16)
                for k in range(5):
                    a = k / 5 * math.tau
                    c = candle(x * 0.8 + 0.15 * math.cos(a), y + 1.2 + 0.15 * math.sin(a), 1.54, 1.2)
                flicker(light("candles", "POINT", (c[0], c[1], 2.1), 70, rgb("#ff9a42"), 0.12), 70)
        add("arch", cross, (0, y, 7.3))
    for s in (-1, 1):
        verts = [(s * (half + 0.4 - (half + 0.4) * t), y, 7.4 + math.sin(t * math.pi / 2) * 5.4) for y in (0, length) for t in [i / 12 for i in range(13)]]
        add("vault", mesh("vault", verts, [(i, i + 1, i + 14, i + 13) for i in range(12)], m, True))
    box("carpet", (2.6, length, 0.03), (0, length / 2, 0.02), velvet("#4a0508"))
    for k in range(3):
        x = (k - 1) * 3.4
        h = 9.5 if k == 1 else 7.5
        box("glass", (2.0, 0.1, h), (x, length + 0.66, 2.2 + h / 2), glow("#7fa6ff" if NIGHT else "#ffe9c8", 2.2))
        for b in range(-1, 2):
            box("bar", (0.09, 0.3, h), (x + b * 0.66, length + 0.55, 2.2 + h / 2), plain("#050506", 0.6))
        for b in range(int(h)):
            box("bar", (2.1, 0.3, 0.07), (x, length + 0.55, 2.6 + b), plain("#050506", 0.6))
    # a throne on steps, against the light
    for k in range(3):
        box("step", (6 - k, 4 - k, 0.22), (0, length - 3.4 + k * 0.4, 0.11 + k * 0.22), m)
    dark = wood("#170a05")
    box("seat", (1.3, 1.1, 0.18), (0, length - 2.8, 1.25), velvet("#4a0508"), bevel=0.04)
    box("back", (1.45, 0.16, 3.1), (0, length - 2.25, 2.4), dark, bevel=0.04)
    for x in (-0.7, 0.7):
        box("arm", (0.16, 1.1, 0.9), (x, length - 2.8, 1.35), dark, bevel=0.03)
        tube("spire", 0.09, 0.0, 0.9, (x, length - 2.25, 3.9), dark, 8)
    light("window", "AREA", (0, length + 0.2, 8), 2600, rgb("#86aaff" if NIGHT else "#ffe2b6"), 7, (0, length - 20, 0))
    light("fill", "AREA", (0, -2, 10), 60, rgb("#5f7ec4"), 8, (0, 12, 2))
    if R["view"].get("angle") == "reverse":  # the great doors
        box("end", (20, 0.6, 16), (0, -5.0, 8), m)
        for s in (-1, 1):
            box("door", (1.7, 0.16, 5.4), (s * 0.87, -4.62, 2.7), wood("#1c0f08", 0.5), bevel=0.05)
            for z in (0.9, 2.7, 4.5):
                box("strap", (1.5, 0.06, 0.14), (s * 0.87, -4.52, z), plain("#1a1a1c", 0.4, 0.9))
            tube("ring", 0.16, 0.16, 0.05, (s * 0.25, -4.48, 2.2), plain("#3a3026", 0.35, 0.9), 24)
        light("doors", "SPOT", (0, 5, 8.5), 1500, rgb("#ffab6a"), 0.8, (0, -5, 2.4), 45)
    return (0, length - 8, 4.6), (0, -3.5, 1.75), 0.55


def office():
    """The top floor: black stone, one long desk, no mirrors, the city behind the glass."""
    box("floor", (16, 14, 0.2), (0, 3, -0.1), marble("#1c1c20", "#5b5148"))
    box("ceiling", (16, 14, 0.2), (0, 3, 4.7), plain("#17171b", 0.35))
    for x in (-7.9, 7.9):
        box("wall", (0.2, 14, 4.8), (x, 3, 2.3), wood("#3a1d0f", 0.3))
    for i in range(9):
        box("mullion", (0.07, 0.16, 4.7), (-7.6 + i * 1.9, 9.9, 2.3), plain("#050506", 0.35, 0.8))
    box("pane", (15.6, 0.02, 4.7), (0, 9.95, 2.3), glass())
    box("top", (4.4, 1.35, 0.09), (0, 6.3, 0.78), wood("#4a2411", 0.16), bevel=0.02)
    for x in (-1.9, 1.9):
        box("leg", (0.12, 1.15, 0.74), (x, 6.3, 0.37), plain("#08080a", 0.3, 0.9))
    leather = plain("#241c1a", 0.34, 0, 0.5)
    box("back", (0.78, 0.14, 1.2), (0, 7.6, 1.15), leather, (-0.12, 0, 0), 0.06)
    box("seat", (0.76, 0.7, 0.14), (0, 7.25, 0.55), leather, bevel=0.05)
    brass = plain("#8a6230", 0.25, 1.0)
    tube("base", 0.13, 0.12, 0.03, (1.35, 6.35, 0.825), brass)
    tube("stem", 0.012, 0.012, 0.42, (1.35, 6.35, 0.85), brass, 10)
    tube("shade", 0.2, 0.12, 0.2, (1.35, 6.35, 1.22), glow("#ff9d4a", 5.0))
    light("lamp", "POINT", (1.35, 6.35, 1.1), 60, rgb("#ff9440"), 0.1)
    box("papers", (0.3, 0.42, 0.015), (-0.4, 6.2, 0.835), plain("#cfc6b4", 0.8), (0, 0, 0.2))
    tube("glass", 0.045, 0.04, 0.1, (0.55, 6.15, 0.825), glass("#7a0d10"), 20)
    for i in range(5):
        box("shelf", (0.5, 5, 0.04), (-7.5, 2.4, 0.6 + i * 0.8), wood("#120a06", 0.3))
        y = 0.0
        while y < 4.7:
            t = rnd.uniform(0.03, 0.09)
            h = rnd.uniform(0.35, 0.62)
            box("book", (0.3, t, h), (-7.5, y + t / 2, 0.62 + i * 0.8 + h / 2), plain(rnd.choice(("#2a0d0b", "#0d1420", "#1d160c", "#101510")), 0.7))
            y += t + 0.004
    # the way in, seen when the camera looks back
    box("entry", (16, 0.2, 4.8), (0, -3.9, 2.3), wood("#2c150b", 0.3))
    for s in (-1, 1):
        box("door", (1.1, 0.08, 3.1), (s * 0.57, -3.77, 1.55), wood("#160a05", 0.22), bevel=0.02)
        box("handle", (0.04, 0.09, 0.7), (s * 0.12, -3.7, 1.25), brass)
        tube("sconce", 0.09, 0.09, 0.4, (s * 2.1, -3.7, 2.2), glow("#ff9d4a", 6.0), 20)
        light("sconce", "POINT", (s * 2.1, -3.5, 2.4), 45, rgb("#ff9440"), 0.1)
        box("panel", (3.6, 0.05, 3.6), (s * 5.2, -3.78, 2.0), marble("#101013", "#6d5a48"), bevel=0.01)
    mats = [windows(p, w, "#07080c") for p, w in ((0.3, "#ffb566"), (0.45, "#ffd9a0"))]
    for _ in range(420):
        x, y = rnd.uniform(-420, 420), rnd.uniform(70, 760)
        h = max(20, rnd.gauss(60, 26))
        box("far", (rnd.uniform(16, 30), rnd.uniform(16, 30), h), (x, y, h / 2 - 95), rnd.choice(mats))
    light("city", "AREA", (0, 9.7, 3.6), 420, rgb("#7f9fe0" if NIGHT else "#ffe8cc"), 9, (0, 3, 0.5))
    light("edge", "AREA", (-5, 1, 4.3), 170, rgb("#6d88cc"), 3, (0, 6.5, 0.8))
    light("warm", "AREA", (3.2, 4.2, 3.4), 110, rgb("#ff9c52"), 1.2, (0.6, 6.5, 0.8))
    return (0.1, 7.4, 1.55), (0.7, -0.6, 1.4), 0.5


def club():
    red = rgb("#ff1322")
    box("floor", (18, 26, 0.2), (0, 9, -0.1), marble("#070607", "#3d1216"))
    box("ceiling", (18, 26, 0.2), (0, 9, 5.6), plain("#030303", 0.6))
    for s in (-1, 1):
        for i in range(5):
            drape("drape", 4.6, 5.5, (s * 6.6, -1 + i * 4.6, 0.0), velvet("#5c060c"), 10, 0.2, math.pi / 2)
            sofa = velvet("#3c0509")
            box("seat", (1.3, 3.2, 0.45), (s * 5.2, -1 + i * 4.6, 0.26), sofa, bevel=0.1)
            box("back", (0.35, 3.2, 1.1), (s * 5.95, -1 + i * 4.6, 0.62), sofa, bevel=0.1)
            tube("table", 0.45, 0.45, 0.05, (s * 3.8, -1 + i * 4.6, 0.55), marble("#0b0b0d", "#6d655c"), 32)
            tube("leg", 0.05, 0.05, 0.55, (s * 3.8, -1 + i * 4.6, 0), plain("#7a5526", 0.25, 1.0), 12)
            c = candle(s * 3.8, -1 + i * 4.6, 0.6, 1.4)
            flicker(light("table", "POINT", c, 22, rgb("#ff8a3a"), 0.1), 22)
    drape("stage", 13, 5.5, (0, 20.5, 0), velvet("#6d070e"), 22, 0.24)
    box("platform", (9, 4, 0.5), (0, 18, 0.25), marble("#0a0a0b", "#5a4a3a"), bevel=0.03)
    gold = glow("#ffb24a", 9.0)
    box("edge", (9, 0.05, 0.05), (0, 15.98, 0.5), gold)
    for i in range(6):
        box("beam", (13, 0.05, 0.05), (0, i * 4 - 2, 5.45), glow("#ff1a22", 14.0))
    for i in range(5):
        x = (i - 2) * 2.4
        l = light("beam", "SPOT", (x, 15, 5.4), 5200, red if i % 2 == 0 else rgb("#ff9a3c"), 0.08, (x, 17, 0), 26)
        a = l.rotation_euler.copy()
        key(l, "rotation_euler", [(k, a.x + 0.42 * math.sin(k / FPS * 0.9 + i)) for k in range(1, FRAMES + 2, 6)], 0, "BEZIER")
        key(l, "rotation_euler", [(k, a.y + 0.5 * math.sin(k / FPS * 0.7 + i * 1.7)) for k in range(1, FRAMES + 2, 6)], 1, "BEZIER")
    light("wash", "AREA", (0, 4, 5.3), 160, red, 9, (0, 6, 0))
    ball = add("ball", shape("ball", lambda bm: bmesh.ops.create_uvsphere(bm, u_segments=36, v_segments=20, radius=0.6), plain("#e8e8ee", 0.08, 1.0)), (0, 11, 4.4))
    key(ball, "rotation_euler", [(1, 0.0), (FRAMES + 1, FRAMES / FPS * 0.5)], 2)
    if R["view"].get("angle") == "reverse":  # the way in; from the front the camera stands where this would be
        drape("entrance", 18, 5.5, (0, -5.4, 0), velvet("#4a050a"), 30, 0.22)
        box("door", (2.6, 0.1, 3.3), (0, -5.0, 1.65), wood("#160505", 0.2), bevel=0.03)
        box("sign", (2.8, 0.05, 0.05), (0, -4.9, 3.4), glow("#ffb24a", 9.0))
        light("door", "SPOT", (0, -1.5, 5.2), 380, rgb("#ff7a3a"), 0.4, (0, -5, 1.2), 50)
    return (0, 17, 2.1), (0.5, -5.5, 1.5), 0.6


def mountains():
    f = terrain(1500, 420, 330, ground("#15170f", "#3b3a38"), -30, 40, ridges=True)
    pines(1300, lambda: (lambda x, y: (x, y, f(x, y)) if f(x, y) < 45 else None)(rnd.uniform(-240, 240), rnd.uniform(-200, 240)), 14)
    light("rim", "SUN", (0, 0, 200), 1.0, rgb("#a9c4ff" if NIGHT else "#ffd9a8"), 0.02, (90, -80, 90))
    return (0, 60, 105), (0, -260, max(f(x, y) for x in range(-40, 41, 20) for y in range(-280, -120, 20)) + 14), 1.0


# ── Air, sky and weather ────────────────────────────────────
def sky():
    w = bpy.data.worlds.new("sky")
    scene.world = w
    w.use_nodes = True
    n = Nodes("sky", w.node_tree)
    hdri = (JOB.get("textures") or {}).get("sky")
    top, low, power = {"night": ("#04070f", "#141d31", 0.55), "dusk": ("#141a33", "#a2482a", 0.6), "dawn": ("#33425f", "#d99a72", 0.8), "day": ("#5d7ea6", "#c9d3dc", 1.0)}[R["time"]]
    if hdri:
        env = n("TexEnvironment", {"Vector": n("Mapping", {"Vector": n("TexCoord").outputs["Generated"], "Rotation": (0, 0, rnd.uniform(0, 6.3))}).outputs["Vector"]})
        env.image = bpy.data.images.load(hdri)
        col = env.outputs["Color"]
    else:
        d = n("TexCoord").outputs["Generated"]
        z = n("SeparateXYZ", {0: d}).outputs["Z"]
        col = ramp(n, z, [(0.0, rgb(low)), (0.35, rgb(top))])
        clouds = n("TexNoise", {"Vector": n("Mapping", {"Vector": d, "Scale": (1.6, 1.6, 5.0)}).outputs["Vector"], "Scale": 2.4, "Detail": 9.0, "Roughness": 0.6, "Distortion": 0.5}).outputs["Fac"]
        lit = ramp(n, clouds, [(0.48, (0, 0, 0, 1)), (0.78, (1, 1, 1, 1))])
        col = n("Mix", {0: lit, 6: col, 7: rgb(low, 1.9 if NIGHT else 1.2)}, data_type="RGBA").outputs[2]
        if R["time"] == "night" and R["weather"] == "clear":
            st = n("TexVoronoi", {"Vector": d, "Scale": 190.0}).outputs["Distance"]
            stars = ramp(n, st, [(0.0, (4, 4, 5, 1)), (0.035, (0, 0, 0, 1))])
            col = n("Mix", {0: 1.0, 6: col, 7: stars}, data_type="RGBA", blend_type="ADD").outputs[2]
    out = n("OutputWorld")
    n.t.links.new(n("Background", {"Color": col, "Strength": power * (0.5 if hdri and NIGHT else 1.0)}).outputs[0], out.inputs["Surface"])


INSIDE = R["set"] in ("hall", "office", "club")


def air(target, start):
    """Fog that light can catch. Inside there is always a little, or beams would be invisible."""
    dense = {"clear": 0.12, "fog": 1.0, "rain": 0.45, "snow": 0.4, "storm": 0.6}[R["weather"]]
    reach = (Vector(target) - Vector(start)).length
    if INSIDE:
        if R["set"] == "office":
            return
        density, size, z = (0.012 + 0.02 * (dense > 0.9)), 60, 10
    else:
        density, size, z = dense * 0.75 / max(reach, 30), max(reach * 5, 240), reach * 0.5
    n = Nodes("air")
    geo = n("NewGeometry").outputs["Position"]
    v = n("TexNoise", {"Vector": n("Mapping", {"Vector": geo, "Scale": (6 / reach, 6 / reach, 16 / reach)}, ).outputs["Vector"], "Scale": 1.0, "Detail": 4.0}).outputs["Fac"]
    mapping = [x for x in n.t.nodes if x.bl_idname == "ShaderNodeMapping"][0]
    for fr, x in ((1, 0.0), (FRAMES + 1, FRAMES / FPS * 0.09)):
        mapping.inputs["Location"].default_value[0] = x
        mapping.inputs["Location"].keyframe_insert("default_value", index=0, frame=fr)
    height = n("SeparateXYZ", {0: geo}).outputs["Z"]
    fall = n("MapRange", {"Value": height, "From Min": 0.0, "From Max": z, "To Min": 1.0, "To Max": 0.12 if not INSIDE else 0.8}).outputs["Result"]
    puff = n("MapRange", {"Value": v, "From Min": 0.35, "From Max": 0.65, "To Min": 0.25, "To Max": 1.5}).outputs["Result"]
    d = n("Math", {0: n("Math", {0: fall, 1: puff}, operation="MULTIPLY").outputs[0], 1: density}, operation="MULTIPLY").outputs[0]
    n.out(volume=n("VolumeScatter", {"Color": rgb("#c3cfe2") if NIGHT else rgb("#efe9df"), "Density": d, "Anisotropy": 0.45}))
    o = box("air", (size, size, z * 2 + 40), (target[0], target[1], z), n.mat)
    o.visible_shadow = False


def cloud_of(name, me, count, place, move, scale):
    """Many small things sharing one mesh, each on its own straight path."""
    for _ in range(count):
        p, v = place(), move()
        o = add(name, me, p, (0, 0, 0), scale if not callable(scale) else scale())
        for i in range(3):
            if v[i]:
                key(o, "location", [(1, p[i]), (FRAMES + 1, p[i] + v[i] * FRAMES / FPS)], i)
        yield o


def weather(cam_at):
    c = Vector(cam_at)
    near = lambda s, h: (c.x + rnd.uniform(-s, s), c.y + rnd.uniform(3.2, s * 2.8), c.z + rnd.uniform(-2, h))
    if INSIDE:
        return
    if R["weather"] in ("rain", "storm"):
        drop = shape("drop", lambda bm: bmesh.ops.create_cone(bm, cap_ends=False, segments=3, radius1=0.0028, radius2=0.0008, depth=0.34), glow("#aebfdc", 0.35))
        fall = 9 * FRAMES / FPS
        wind = 2.2 if R["weather"] == "storm" else 0.5
        for o in cloud_of("rain", drop, 1400, lambda: (lambda p: (p[0], p[1], p[2] + rnd.uniform(0, fall)))(near(5, 5)), lambda: (wind, 0, -9.0), (1, 1, 1)):
            o.rotation_euler[1] = -math.atan2(wind, 9)
    if R["weather"] == "snow":
        flake = shape("flake", lambda bm: bmesh.ops.create_icosphere(bm, subdivisions=1, radius=0.012), glow("#e8eefb", 0.7))
        fall = 1.2 * FRAMES / FPS
        list(cloud_of("snow", flake, 1600, lambda: (lambda p: (p[0], p[1], p[2] + rnd.uniform(0, fall)))(near(5, 5)), lambda: (rnd.uniform(-0.4, 0.7), rnd.uniform(-0.3, 0.3), -rnd.uniform(0.8, 1.5)), (1, 1, 1)))
    if R["weather"] == "storm":
        bolt = light("lightning", "SUN", (0, 0, 300), 0.0, rgb("#cfe0ff"), 0.05, (120, 160, 0))
        for at in sorted(rnd.sample(range(6, max(8, FRAMES)), min(max(1, FRAMES // 60), max(1, FRAMES - 8)))):
            for k, e in ((0, 0.0), (1, 7.0), (3, 1.0), (4, 5.0), (9, 0.0)):
                bolt.data.energy = e
                bolt.data.keyframe_insert("energy", frame=at + k)


# ── Effects, with Blender's own physics where it matters ────
def bats(target, start):
    """Flying shapes that flap and stay together, like a swarm leaving a tower."""
    t, s = Vector(target), Vector(start)
    reach = (t - s).length
    dark = plain("#030304", 0.9)
    poses = []
    for k in range(6):
        up = math.sin(k / 6 * math.tau)
        v = [(0, 0.5, 0), (0, -0.5, 0), (0.7, 0.32, 0.45 * up), (0.62, -0.32, 0.45 * up), (1.5, 0.05, 0.75 * up), (1.25, -0.5, 0.65 * up)]
        v += [(-x, y, z) for x, y, z in v[2:]]
        poses.append((v, [(0, 2, 3, 1), (2, 4, 5, 3), (0, 1, 7, 6), (6, 7, 9, 8)]))
    size = reach * 0.015
    for i in range(170):
        me = mesh("bat", poses[0][0], poses[0][1], dark)
        o = add("bat", me)
        o.shape_key_add(name="Basis")
        for k in range(1, 6):
            sk = o.shape_key_add(name=str(k))
            for j, co in enumerate(poses[k][0]):
                sk.data[j].co = co
        beat, ph = rnd.uniform(5.5, 8.5), rnd.random()
        for fr in range(1, FRAMES + 2, 2):
            now = int((fr / FPS * beat + ph) * 6) % 6
            for k in range(1, 6):
                sk = me.shape_keys.key_blocks[str(k)]
                sk.value = 1.0 if k == now else 0.0
                sk.keyframe_insert("value", frame=fr)
        lag = rnd.uniform(0, 1.8)
        off = Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 0.6))) * reach * 0.045
        for fr in range(1, FRAMES + 2, 6):
            u = fr / FPS * 0.22 + 0.1 - lag * 0.2
            swirl = Vector((math.sin(u * 5 + ph), math.cos(u * 4), math.sin(u * 7 + ph * 5) * 0.5)) * reach * 0.09
            p = t.lerp(s, u * 0.85) + Vector((0, 0, reach * 0.08)) + off * (0.5 + u) + swirl
            if fr == 1:
                o.location = p
            o.rotation_euler = (p - o.location).to_track_quat("Y", "Z").to_euler() if fr > 1 else (0, 0, 0)
            o.location = p
            o.keyframe_insert("location", frame=fr)
            o.keyframe_insert("rotation_euler", frame=fr)
        g = size * rnd.uniform(0.7, 1.3)
        o.scale = (g, g, g)


def embers(at, spread):
    spark = shape("spark", lambda bm: bmesh.ops.create_icosphere(bm, subdivisions=1, radius=1), glow("#ff6a1c", 40.0))
    s = spread * 0.0042
    for o in cloud_of("ember", spark, 260, lambda: (at[0] + rnd.gauss(0, spread * 0.35), at[1] + rnd.gauss(0, spread * 0.35), at[2] + rnd.uniform(-spread * 0.4, spread)), lambda: (rnd.uniform(-0.05, 0.09) * spread, rnd.uniform(-0.06, 0.06) * spread, rnd.uniform(0.08, 0.3) * spread), lambda: (s * rnd.uniform(0.4, 1.4),) * 3):
        pass


def fire(at, size, smoke_only=False):
    """Real fluid simulation, kept small enough for a laptop."""
    h = size * 2.6
    dom = box("domain", (size * 1.7, size * 1.7, h), (at[0], at[1], at[2] + h / 2 - size * 0.12))
    bpy.context.view_layer.update()
    d = dom.modifiers.new("fluid", "FLUID")
    d.fluid_type = "DOMAIN"
    s = d.domain_settings
    s.domain_type = "GAS"
    s.resolution_max = JOB.get("fluid", 72)
    s.use_noise = False
    s.use_adaptive_domain = False
    s.cache_type = "ALL"
    s.cache_directory = os.path.join(OUT, "fluid")
    warm = 24
    s.cache_frame_start, s.cache_frame_end = 1 - warm, FRAMES
    s.cache_data_format = "OPENVDB"
    s.alpha, s.beta = 0.4, (1.2 if smoke_only else 4.0)
    s.vorticity = 0.22
    s.use_dissolve_smoke, s.dissolve_speed = True, 34 if smoke_only else 14
    s.burning_rate, s.flame_smoke, s.flame_max_temp = 0.3, 0.5, 3.0
    src = add("source", shape("source", lambda bm: bmesh.ops.create_uvsphere(bm, u_segments=20, v_segments=10, radius=1)), at, (0, 0, 0), (size * 0.3, size * 0.3, size * 0.1))
    f = src.modifiers.new("fluid", "FLUID")
    f.fluid_type = "FLOW"
    fs = f.flow_settings
    fs.flow_type, fs.flow_behavior = ("SMOKE" if smoke_only else "BOTH"), "INFLOW"
    fs.fuel_amount, fs.density, fs.temperature = 1.1, 0.9, 1.6
    fs.use_texture = True
    tex = bpy.data.textures.new("burn", "CLOUDS")
    tex.noise_scale = size * 0.16
    fs.noise_texture, fs.texture_size = tex, 1.0
    for fr, v in ((1 - warm, 0.0), (FRAMES, (FRAMES + warm) / FPS * 1.4)):
        fs.texture_offset = v
        fs.keyframe_insert("texture_offset", frame=fr)
    src.hide_render = True
    n = Nodes("flames")
    info = n("VolumeInfo")
    heat = info.outputs["Flame"]
    col = ramp(n, heat, [(0.0, rgb("#5a0a02")), (0.35, rgb("#ff4a08")), (0.75, rgb("#ffb347")), (1.0, rgb("#fff0c8"))])
    power = n("Math", {0: n("Math", {0: heat, 1: 1.6}, operation="POWER").outputs[0], 1: 34.0 / size}, operation="MULTIPLY").outputs[0]
    dens = n("Math", {0: info.outputs["Density"], 1: (9.0 if smoke_only else 1.8) / size}, operation="MULTIPLY").outputs[0]
    if smoke_only:  # a faint light of its own, or smoke vanishes in a dark room
        power = n("Math", {0: info.outputs["Density"], 1: 0.4 / size}, operation="MULTIPLY").outputs[0]
        col = rgb("#8fa3c4" if NIGHT else "#c9ccd0")
    n.out(volume=n("VolumePrincipled", {"Color": rgb("#3c3a3a" if not smoke_only else "#8d9299"), "Density": dens, "Density Attribute": "", "Emission Strength": power, "Emission Color": col}))
    dom.data.materials.append(n.mat)
    scene.frame_start, scene.frame_end = 1 - warm, FRAMES
    with bpy.context.temp_override(scene=scene, object=dom, active_object=dom):
        bpy.context.view_layer.objects.active = dom
        if not os.path.isdir(os.path.join(s.cache_directory, "data")) or not os.listdir(os.path.join(s.cache_directory, "data")):
            report(stage="Simulating fire" if not smoke_only else "Simulating smoke", done=0)
        bpy.ops.fluid.bake_all()
    if not smoke_only:
        flicker(light("fire", "POINT", (at[0], at[1], at[2] + size * 0.7), 130 * size ** 2, rgb("#ff6a1e"), size * 0.3), 130 * size ** 2)


def cloth(at, w, h, color, wind=(0.0, -1.0, 0.0), pole=False):
    """A curtain or a flag, simulated as cloth in the wind."""
    nx, nz = 36, 44
    verts = [((i / nx - (0 if pole else 0.5)) * w, 0.05 * math.sin(i * 0.9), -j / nz * h) for j in range(nz + 1) for i in range(nx + 1)]
    faces = [(a, a + 1, a + nx + 2, a + nx + 1) for j in range(nz) for i in range(nx) for a in [j * (nx + 1) + i]]
    n = Nodes("cloth")
    v = n("TexNoise", {"Vector": n("TexCoord").outputs["Object"], "Scale": 60.0}).outputs["Fac"]
    thin = n("MixShader", {0: 0.28, 1: n("BsdfPrincipled", {"Base Color": rgb(color), "Roughness": 0.8, "Sheen Weight": 0.3, "Normal": n("Bump", {"Height": v, "Strength": 0.08}).outputs["Normal"]}).outputs[0], 2: n("BsdfTranslucent", {"Color": rgb(color)}).outputs[0]})
    o = add("cloth", mesh("cloth", verts, faces, n.out(thin), True), at)
    g = o.vertex_groups.new(name="pin")
    g.add([j * (nx + 1) for j in range(nz + 1)] if pole else list(range(0, nx + 1, 3)), 1.0, "ADD")
    c = o.modifiers.new("cloth", "CLOTH")
    c.settings.vertex_group_mass = "pin"
    c.settings.quality, c.settings.mass, c.settings.air_damping = 7, 0.18, 1.2
    c.settings.tension_stiffness = c.settings.compression_stiffness = 12
    c.settings.bending_stiffness = 0.25
    c.collision_settings.use_self_collision = False
    c.point_cache.frame_start, c.point_cache.frame_end = -30, FRAMES
    sub = o.modifiers.new("smooth", "SUBSURF")
    sub.levels = sub.render_levels = 1
    force = bpy.data.objects.new("wind", None)
    scene.collection.objects.link(force)
    with bpy.context.temp_override(object=force, active_object=force):
        bpy.context.view_layer.objects.active = force
        bpy.ops.object.forcefield_toggle()
    f = force.field
    f.type, f.strength, f.flow, f.noise = "WIND", 34 * max(0.4, h / 4), 0.6, 4.0
    force.rotation_euler = Vector(wind).to_track_quat("Z", "Y").to_euler()
    force.location = Vector(at) - Vector(wind) * 3
    for fr in range(-30, FRAMES + 1, 14):
        f.strength = 34 * max(0.4, h / 4) * (0.45 + 0.9 * abs(noise.noise(Vector((fr * 0.05, at[0], 0)))) * 2)
        f.keyframe_insert("strength", frame=fr)
    return o


def shatter(at, size, mat, floor):
    """Breaks an object into pieces and lets rigid body physics do the rest."""
    pieces = []
    first = bmesh.new()
    bmesh.ops.create_cube(first, size=1)
    bmesh.ops.scale(first, vec=size, verts=first.verts)
    todo = [first]
    while len(todo) < 70:
        todo.sort(key=lambda b: b.calc_volume())
        big = todo.pop()
        co = sum((v.co for v in big.verts), Vector()) / len(big.verts)
        no = Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1))).normalized()
        for side in (1, -1):
            b = big.copy()
            cut = bmesh.ops.bisect_plane(b, geom=b.verts[:] + b.edges[:] + b.faces[:], plane_co=co, plane_no=no * side, clear_outer=True)
            bmesh.ops.holes_fill(b, edges=[e for e in cut["geom_cut"] if isinstance(e, bmesh.types.BMEdge)])
            bmesh.ops.recalc_face_normals(b, faces=b.faces)
            if len(b.verts) > 3:
                todo.append(b)
        big.free()
    bpy.ops.rigidbody.world_add()
    world = scene.rigidbody_world
    world.collection = bpy.data.collections.new("bodies")
    world.point_cache.frame_start, world.point_cache.frame_end = 1, FRAMES
    world.substeps_per_frame = 16
    for b in todo:
        c = sum((v.co for v in b.verts), Vector()) / len(b.verts)
        bmesh.ops.translate(b, vec=-c, verts=b.verts)
        me = bpy.data.meshes.new("piece")
        b.to_mesh(me)
        b.free()
        me.materials.append(mat)
        o = add("piece", me, Vector(at) + c)
        world.collection.objects.link(o)
        o.rigid_body.mass = 2.0
        o.rigid_body.friction, o.rigid_body.restitution = 0.7, 0.08
        o.rigid_body.collision_shape = "CONVEX_HULL"
        o.rigid_body.use_margin, o.rigid_body.collision_margin = True, 0.004
        pieces.append(o)
    ground_ = box("rest", (30, 30, 0.4), (at[0], at[1], floor - 0.2))
    ground_.hide_render = True
    world.collection.objects.link(ground_)
    ground_.rigid_body.type = "PASSIVE"
    # the blow comes from the front, a third of the way in
    hit = max(4, FRAMES // 4)
    ball = add("blow", shape("blow", lambda bm: bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=10, radius=0.4)), (at[0], at[1] - 7, at[2]))
    ball.hide_render = True
    world.collection.objects.link(ball)
    ball.rigid_body.type, ball.rigid_body.kinematic = "PASSIVE", True
    ball.rigid_body.collision_shape = "SPHERE"
    key(ball, "location", [(1, at[1] - 7), (hit, at[1] - 1), (hit + 5, at[1] + 1.6), (hit + 6, at[1] + 40)], 1)


# ── Camera ──────────────────────────────────────────────────
def film(target, start, pace):
    v = R["view"]
    t, s = Vector(target), Vector(start)
    away = s - t
    angle = {"front": 0, "left": -55, "right": 55, "reverse": 180}.get(v.get("angle", "front"), 0)
    if INSIDE and v.get("angle") == "reverse":
        s, t = t + (s - t) * 0.12, s + Vector((0, 0, 0.6))
        away = s - t
    elif INSIDE:
        # there are walls: turn a little and look from closer instead of walking around
        if angle:
            s = t + Matrix.Rotation(math.radians(angle * 0.42), 3, "Z") @ (away * 0.8)
            limit = {"hall": 4.4, "office": 6.6, "club": 3.4}[R["set"]]
            s.x = max(-limit, min(limit, s.x))
            away = s - t
    elif R["set"] == "forest" and angle:
        # off the path the camera would stand inside a tree, so it stays there and turns its head
        if angle == 180:
            s, t = t.lerp(s, 0.35), s.copy()
        else:
            t = s - Matrix.Rotation(math.radians(-angle * 0.6), 3, "Z") @ away
        away = s - t
    else:
        away = Matrix.Rotation(math.radians(angle), 3, "Z") @ away
        s = t + away
    size = v.get("size", "wide")
    close = {"wide": 1.0, "medium": 0.62, "detail": 0.34}[size]
    if R["set"] == "forest" and abs(angle) in range(1, 180):
        close = 1.0
    s = t + (s - t) * close
    away = s - t
    reach = away.length * pace
    a, b, ta, tb = s.copy(), s.copy(), t.copy(), t.copy()
    side = away.cross(Vector((0, 0, 1))).normalized()
    move = v.get("move", "push-in")
    if move == "push-in":
        b = s - away.normalized() * reach * 0.2
    elif move == "pull-back":
        a = s - away.normalized() * reach * 0.24
    elif move in ("truck-left", "truck-right"):
        k = side * reach * 0.09 * (1 if move == "truck-left" else -1)
        a, b, ta, tb = s - k, s + k, t - k * 0.6, t + k * 0.6
    elif move == "rise":
        b = s + Vector((0, 0, min(reach * 0.24, 1.6 if INSIDE else 1e9)))
    elif move == "descend":
        a = s + Vector((0, 0, min(reach * 0.24, 1.6 if INSIDE else 1e9)))
    elif move == "fly-over":
        a, b = s + Vector((0, 0, reach * 0.12)), s - away * 0.55 * pace + Vector((0, 0, reach * 0.26 if not INSIDE else 0.4))
    cam = add("camera", bpy.data.cameras.new("camera"))
    aim = add("aim", None)
    d = cam.data
    d.lens = {"wide": 24, "normal": 35, "long": 65}[v.get("lens", "wide")]
    d.sensor_fit, d.sensor_height = "VERTICAL", 36
    d.clip_start, d.clip_end = 0.05, 4000
    if size != "wide":
        d.dof.use_dof, d.dof.focus_object, d.dof.aperture_fstop = True, aim, 2.0
    c = cam.constraints.new("TRACK_TO")
    c.target, c.track_axis, c.up_axis = aim, "TRACK_NEGATIVE_Z", "UP_Y"
    ph = rnd.uniform(0, 50)
    for fr in range(1, FRAMES + 2, 4):
        u = (fr - 1) / max(1, FRAMES)
        e = u * u * (3 - 2 * u) * 0.35 + u * 0.65
        p = a.lerp(b, e)
        if move == "orbit":
            p = t + Matrix.Rotation(math.radians((e - 0.5) * (24 if INSIDE else 42)), 3, "Z") @ away
        # a hand holds the camera, barely
        breath = Vector((noise.noise(Vector((fr * 0.02, ph, 0))), noise.noise(Vector((fr * 0.02, ph, 9))), noise.noise(Vector((fr * 0.025, ph, 20)))))
        cam.location = p + breath * reach * (0.003 if move != "static" else 0.0)
        aim.location = ta.lerp(tb, e) + breath * reach * (0.004 if move != "static" else 0.0)
        cam.keyframe_insert("location", frame=fr)
        aim.keyframe_insert("location", frame=fr)
    scene.camera = cam
    return a


# ── Picture ─────────────────────────────────────────────────
def setup():
    r = scene.render
    r.resolution_x, r.resolution_y, r.resolution_percentage = JOB["width"], JOB["height"], 100
    r.fps = FPS
    r.use_persistent_data = True
    r.image_settings.file_format = "PNG"
    r.image_settings.color_mode = "RGB"
    engine = JOB.get("engine", "eevee")
    if engine == "cycles":
        import addon_utils

        addon_utils.enable("cycles")
        r.engine = "CYCLES"
        c = scene.cycles
        c.samples, c.use_denoising, c.volume_bounces, c.max_bounces = JOB.get("samples", 48), True, 0, 5
        c.use_adaptive_sampling, c.adaptive_threshold = True, 0.06
        c.volume_step_rate = 4.0
        try:
            p = bpy.context.preferences.addons["cycles"].preferences
            p.compute_device_type = "METAL" if sys.platform == "darwin" else "OPTIX"
            for d in p.get_devices_for_type(p.compute_device_type):
                d.use = True
            c.device = "GPU"
        except Exception:
            c.device = "CPU"
    else:
        r.engine = "BLENDER_EEVEE"
        e = scene.eevee
        e.taa_render_samples = JOB.get("samples", 32)
        e.use_raytracing = True
        e.use_shadows = True
        e.volumetric_tile_size, e.volumetric_samples = ("2" if FX & {"fire", "smoke"} else "8"), 48
        e.use_volumetric_shadows, e.volumetric_shadow_samples = True, 8
        reach = 900 if not INSIDE else 60
        e.volumetric_start, e.volumetric_end = 0.1, reach
        r.use_motion_blur = True
    r.motion_blur_shutter = 0.5
    if engine == "cycles":
        r.use_motion_blur = True
    scene.view_settings.view_transform = "AgX"
    looks = [i.identifier for i in scene.view_settings.bl_rna.properties["look"].enum_items]
    for want in ("AgX - Medium High Contrast", "Medium High Contrast"):
        if want in looks:
            scene.view_settings.look = want
            break
    scene.view_settings.exposure = R.get("exposure", 0.0) + {"castle": 0.6, "city": 0.2, "forest": 0.5, "sea": 0.4, "hall": 0.4, "office": 1.1, "club": 0.4, "mountains": 0.7}[R["set"]]


def expose(frame):
    """Takes a small test picture and opens the lens when the scene would come out too dark to read."""
    import numpy

    r, view = scene.render, scene.view_settings
    path = os.path.join(OUT, "test.png")
    scene.frame_set(frame)
    r.resolution_percentage, r.filepath = 15, path
    for _ in range(2):
        bpy.ops.render.render(write_still=True)
        img = bpy.data.images.load(path, check_existing=False)
        px = numpy.empty(len(img.pixels), dtype=numpy.float32)
        img.pixels.foreach_get(px)
        bpy.data.images.remove(img)
        bright = float(numpy.percentile(px.reshape(-1, 4)[:, :3].mean(axis=1), 88))
        if bright >= 0.2:
            break
        view.exposure += min(2.2, math.log2(0.26 / max(bright, 0.02)) * 1.6)
    r.resolution_percentage = 100
    os.remove(path)


def main():
    os.makedirs(OUT, exist_ok=True)
    report(stage="Building the set", done=0)
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    scene.frame_start, scene.frame_end = 1, FRAMES
    sky()
    target, start, pace = {"castle": castle, "city": city, "forest": forest, "sea": sea, "hall": hall, "office": office, "club": club, "mountains": mountains}[R["set"]]()
    cam_at = film(target, start, pace)
    air(target, start)
    weather(cam_at)
    t = Vector(target)
    reach = (Vector(start) - t).length
    near = t if INSIDE else t.lerp(Vector(start), 0.72)
    if not INSIDE and FX & {"fire", "smoke", "curtains", "shatter", "embers"}:
        near.z = start[2] - reach * 0.03
    if "bats" in FX:
        bats(target, start)
    if "fire" in FX:
        size = 1.3 if INSIDE else reach * 0.035
        fire((near.x + (1.8 if R["set"] == "hall" else 0), near.y - (2 if INSIDE else 0), 0.25 if INSIDE else near.z), size)
        embers((near.x, near.y, (0.6 if INSIDE else near.z) + size), size * 2.2)
    elif "smoke" in FX:
        fire((near.x, min(start[1] + 11, near.y - 2) if INSIDE else near.y, 0.1 if INSIDE else near.z), 2.4 if INSIDE else reach * 0.05, True)
    if "embers" in FX and "fire" not in FX:
        embers((t.x, Vector(start).lerp(t, 0.35).y, start[2] + 0.4), max(3.0, reach * 0.12))
    if "curtains" in FX:
        at = {"office": (-2.2, 9.5, 4.5), "hall": (-3.6, 41.5, 10.5), "club": (0, 15.4, 5.4)}.get(R["set"], (near.x, near.y, near.z + reach * 0.09))
        h = {"office": 4.2, "hall": 9.0, "club": 5.0}.get(R["set"], reach * 0.09)
        for s in (0, 1):
            cloth((at[0] + s * (4.4 if R["set"] == "office" else 7.2 if R["set"] == "hall" else 3), at[1], at[2]), h * 0.55, h, "#3a0508" if R["set"] != "office" else "#d8d4cc")
    if "shatter" in FX:
        floor = 0.0 if INSIDE else near.z
        y = Vector(start).lerp(t, 0.4).y
        shatter((0.0, y, floor + 1.05), (1.3, 0.12, 2.1), shards() if R["set"] in ("office", "club", "city") else stone("#57524a", 1.0), floor)
    setup()
    moving = FX & {"curtains", "shatter"}
    stills = JOB.get("stills")
    wanted = [1] if stills else list(range(1, FRAMES + 1))
    if stills == "middle":
        wanted = [max(1, FRAMES // 2)]
    if moving:
        for f in range(-30, wanted[0]):  # physics needs every frame before the first one
            scene.frame_set(f)
    if os.path.exists(os.path.join(OUT, "lens.json")):  # going on after a stop: keep the same brightness
        scene.view_settings.exposure = json.load(open(os.path.join(OUT, "lens.json")))
    elif "exposure" not in R:
        report(stage="Measuring the light", done=0)
        expose(wanted[len(wanted) // 2] if not moving else wanted[0])
        with open(os.path.join(OUT, "lens.json"), "w") as fh:
            json.dump(scene.view_settings.exposure, fh)
    began, made = time.time(), 0
    for f in range(wanted[0], wanted[-1] + 1) if moving else wanted:
        path = os.path.join(OUT, f"{f:04d}.png")
        scene.frame_set(f)
        if f not in wanted or os.path.exists(path):
            continue
        # a half-written picture must never count as done
        scene.render.filepath = os.path.join(OUT, "now.png")
        bpy.ops.render.render(write_still=True)
        os.replace(os.path.join(OUT, "now.png"), path)
        made += 1
        done = wanted.index(f) + 1
        report(stage="Rendering", done=done, left=round((time.time() - began) / made * (len(wanted) - done)))
    report(stage="Done", done=len(wanted), finished=True)


try:
    main()
except Exception as e:
    import traceback

    traceback.print_exc()
    report(stage="Failed", done=0, error=f"{type(e).__name__}: {e}"[:300])
    sys.exit(1)
