"""Renders the Abraxas opening film (prelude-v4: Cosmic Mirror Sea Awakening, 24.0s) with Blender Cycles.

Run through scripts/render-prelude.mjs. Every object and camera on screen is a pure function of film time t,
so any still or frame range can be rendered deterministically.
"""
import argparse
import json
import math
import os
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Euler, Matrix, Quaternion, Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "..", ".."))
ASSETS = os.path.join(ROOT, "client", "public")
DURATION = 24.0
FPS = 24

# Story beats (24.0s total)
SHOT_INNER = 5.0
CRACK_HITS = (5.8, 7.1, 8.4)
BURST = 9.4
STAND = 10.6
FIRST_STEPS = (11.4, 12.6, 13.8)
SHOT_DEMI = 15.0
DEMI_TOUCH = 16.2
DEMI_LEAD = 17.4
SHOT_REVEAL = 20.0

SEA_Z = 0.0
SANCTUM_ORIGIN = np.array((0.0, 29.5, 1.35))
ERRAND_PREFIXES = ("moka-", "or-", "lumi-", "echo-")
MOON_DIRECTION = Vector((0.52, -0.62, 0.58)).normalized()


# ---------------------------------------------------------------- math helpers
def linear(hex_color):
    def channel(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    value = hex_color.lstrip("#")
    return np.array([channel(int(value[i:i + 2], 16) / 255) for i in (0, 2, 4)])


def clamp(x, a=0.0, b=1.0):
    return min(b, max(a, float(x)))


def mix(a, b, k):
    return a + (b - a) * k


def smooth(edge0, edge1, x):
    u = np.clip((np.asarray(x, dtype=float) - edge0) / (edge1 - edge0), 0, 1)
    return u * u * (3 - 2 * u)


def ease(a, b, x):
    return float(smooth(a, b, x))


def track(t, keys):
    if t <= keys[0][0]:
        return np.asarray(keys[0][1], dtype=float)
    for (t0, v0), (t1, v1) in zip(keys, keys[1:]):
        if t <= t1:
            return np.asarray(v0, dtype=float) + (np.asarray(v1, dtype=float) - np.asarray(v0, dtype=float)) * ease(t0, t1, t)
    return np.asarray(keys[-1][1], dtype=float)


# ---------------------------------------------------------------- blender helpers
def make_mesh(name, verts, quads=None, tris=None, colors=None, material=None, collection=None, smooth_faces=False):
    quads = np.zeros((0, 4), dtype=np.int32) if quads is None else np.asarray(quads, dtype=np.int32)
    tris = np.zeros((0, 3), dtype=np.int32) if tris is None else np.asarray(tris, dtype=np.int32)
    mesh = bpy.data.meshes.new(name)
    mesh.vertices.add(len(verts))
    mesh.vertices.foreach_set("co", np.asarray(verts, dtype=np.float32).ravel())
    loops = np.concatenate((quads.ravel(), tris.ravel()))
    mesh.loops.add(len(loops))
    mesh.loops.foreach_set("vertex_index", loops)
    mesh.polygons.add(len(quads) + len(tris))
    starts = np.concatenate((np.arange(len(quads)) * 4, len(quads) * 4 + np.arange(len(tris)) * 3))
    mesh.polygons.foreach_set("loop_start", starts.astype(np.int32))
    mesh.update(calc_edges=True)
    mesh.polygons.foreach_set("use_smooth", np.full(len(mesh.polygons), bool(smooth_faces), dtype=bool))
    if colors is not None:
        layer = mesh.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
        rgba = np.ones((len(verts), 4), dtype=np.float32)
        rgba[:, :3] = colors
        layer.data.foreach_set("color", rgba.ravel())
    if material:
        mesh.materials.append(material)
    obj = bpy.data.objects.new(name, mesh)
    (collection or bpy.context.scene.collection).objects.link(obj)
    return obj


def pivot(name, parent=None, location=(0.0, 0.0, 0.0)):
    obj = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(obj)
    obj.parent = parent
    obj.location = location
    obj.rotation_mode = "XYZ"
    return obj


def vertex_material(name, roughness=0.82, glow=0.0):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    nodes, links = material.node_tree.nodes, material.node_tree.links
    bsdf = nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = roughness
    color = nodes.new("ShaderNodeVertexColor")
    color.layer_name = "Color"
    links.new(color.outputs["Color"], bsdf.inputs["Base Color"])
    if glow > 0:
        links.new(color.outputs["Color"], bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = glow
    return material


def flat_material(name, hex_color, roughness=0.8, emission=None, strength=0.0, specular=0.5, metallic=0.0):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    bsdf = material.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*linear(hex_color), 1)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Specular IOR Level"].default_value = specular
    bsdf.inputs["Metallic"].default_value = metallic
    if emission:
        bsdf.inputs["Emission Color"].default_value = (*linear(emission), 1)
        bsdf.inputs["Emission Strength"].default_value = strength
    return material


def clear_scene():
    for block in (bpy.data.objects, bpy.data.meshes, bpy.data.materials, bpy.data.lights, bpy.data.cameras, bpy.data.collections):
        for item in list(block):
            block.remove(item)


# ---------------------------------------------------------------- kit loader
class Kit:
    def __init__(self):
        with open(os.path.join(ROOT, "content", "assets", "manifest.json"), encoding="utf-8") as handle:
            self.manifest = json.load(handle)["assets"]
        self.loaded = {}

    def parts(self, key):
        if key not in self.loaded:
            before = set(bpy.data.objects)
            bpy.ops.import_scene.gltf(filepath=os.path.join(ASSETS, self.manifest[key]["path"]))
            imported = [o for o in bpy.data.objects if o not in before]
            bpy.context.view_layer.update()
            parts = [(o.data, o.matrix_world.copy()) for o in imported if o.type == "MESH"]
            for obj in imported:
                bpy.data.objects.remove(obj)
            self.loaded[key] = parts
        return self.loaded[key]

    def place(self, key, x, y, z, yaw=0.0, scale=1.0, collection=None):
        placed = []
        base = Matrix.Translation((x, y, z)) @ Euler((0.0, 0.0, yaw)).to_matrix().to_4x4() @ Matrix.Scale(scale, 4)
        for mesh, matrix in self.parts(key):
            obj = bpy.data.objects.new(key, mesh)
            obj.matrix_world = base @ matrix
            (collection or bpy.context.scene.collection).objects.link(obj)
            placed.append(obj)
        return placed


# ---------------------------------------------------------------- cosmic world & mirror sea
def build_world():
    world = bpy.data.worlds.new("AstralSky")
    bpy.context.scene.world = world
    world.use_nodes = True
    nodes, links = world.node_tree.nodes, world.node_tree.links
    coords = nodes.new("ShaderNodeTexCoord")
    split = nodes.new("ShaderNodeSeparateXYZ")
    ramp = nodes.new("ShaderNodeValToRGB")
    links.new(coords.outputs["Generated"], split.inputs[0])
    links.new(split.outputs["Z"], ramp.inputs["Fac"])
    stops = (
        (0.0, "#1A1934"),
        (0.32, "#26224C"),
        (0.49, "#6D5A9E"),
        (0.54, "#4B3F72"),
        (0.74, "#241D45"),
        (1.0, "#110E24"),
    )
    elements = ramp.color_ramp.elements
    while len(elements) < len(stops):
        elements.new(0.5)
    for element, (position, color) in zip(elements, stops):
        element.position = position
        element.color = (*linear(color), 1)
    bg = nodes["Background"]
    links.new(ramp.outputs["Color"], bg.inputs["Color"])
    bg.inputs["Strength"].default_value = 1.45

    # Warm moonlit astral key light + soft nebula lavender fill
    moon = bpy.data.objects.new("AstralMoon", bpy.data.lights.new("AstralMoon", "SUN"))
    moon.data.energy = 3.2
    moon.data.color = linear("#FFE8D6")
    moon.data.angle = math.radians(4.0)
    moon.rotation_mode = "QUATERNION"
    moon.rotation_quaternion = MOON_DIRECTION.to_track_quat("Z", "Y")
    bpy.context.scene.collection.objects.link(moon)

    fill = bpy.data.objects.new("NebulaFill", bpy.data.lights.new("NebulaFill", "SUN"))
    fill.data.energy = 1.15
    fill.data.color = linear("#A69CE8")
    fill.data.angle = math.radians(18.0)
    fill.rotation_euler = Euler((math.radians(55), math.radians(24), math.radians(-135)), "XYZ")
    bpy.context.scene.collection.objects.link(fill)


def build_mirror_sea():
    mat = bpy.data.materials.new("MirrorSea")
    mat.use_nodes = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    bsdf = nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*linear("#1B2442"), 1)
    bsdf.inputs["Roughness"].default_value = 0.045
    bsdf.inputs["Metallic"].default_value = 0.28
    bsdf.inputs["Specular IOR Level"].default_value = 0.85

    tex_coord = nodes.new("ShaderNodeTexCoord")
    noise = nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 4.2
    noise.inputs["Detail"].default_value = 3.0
    bump = nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.025
    links.new(tex_coord.outputs["Object"], noise.inputs["Vector"])
    links.new(noise.outputs["Fac"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

    size = 260.0
    verts = np.array(((-size, -size, SEA_Z), (size, -size, SEA_Z), (size, size, SEA_Z), (-size, size, SEA_Z)))
    make_mesh("MirrorSea", verts, quads=np.array(((0, 1, 2, 3),)), material=mat, smooth_faces=True)

    # Subtle shallow starlight stepping platform under the awakening spot & path toward sanctum
    path_mat = flat_material("StarPath", "#D8CEE6", roughness=0.55, emission="#9E8FC7", strength=0.08)
    stones = []
    for idx in range(12):
        y = 1.6 + idx * 1.45
        x = math.sin(idx * 0.55) * 0.28
        r = 0.34 if idx % 3 else 0.44
        data = bmesh.new()
        bmesh.ops.create_cone(data, cap_ends=True, cap_tris=False, segments=7, radius1=r * 1.08, radius2=r, depth=0.06)
        bmesh.ops.translate(data, verts=data.verts, vec=(x, y, SEA_Z - 0.008))
        v = np.array([vert.co[:] for vert in data.verts])
        faces_t = []
        for f in data.faces:
            ids = [vert.index for vert in f.verts]
            for k in range(1, len(ids) - 1):
                faces_t.append((ids[0], ids[k], ids[k + 1]))
        data.free()
        stones.append((v, np.array(faces_t, dtype=np.int32)))

    all_v, all_t, off = [], [], 0
    for v, tr in stones:
        all_v.append(v)
        all_t.append(tr + off)
        off += len(v)
    stone_obj = make_mesh("SteppingStones", np.concatenate(all_v), tris=np.concatenate(all_t), material=path_mat)

    def update(t):
        stone_obj.hide_render = t < DEMI_LEAD - 0.6
    return update


def build_sky_stars_and_monoliths():
    rng = np.random.default_rng(42)
    # Distant fractured porcelain eggshell monoliths on the horizon
    shell_mat = flat_material("HorizonShell", "#EDE8F7", roughness=0.72, emission="#9E8FC7", strength=0.14)
    gold_mat = flat_material("HorizonGold", "#FFE29A", roughness=0.35, emission="#FFE29A", strength=1.8)
    for i in range(9):
        ang = mix(-1.25, 1.25, i / 8.0) + rng.uniform(-0.08, 0.08)
        dist = rng.uniform(44.0, 74.0)
        x, y = math.sin(ang) * dist, math.cos(ang) * dist
        if abs(x) < 12.0 and y > 18.0:
            x += 16.0 if x >= 0 else -16.0
        h = rng.uniform(3.2, 7.5)
        data = bmesh.new()
        bmesh.ops.create_icosphere(data, subdivisions=2, radius=1.0)
        keep = [v for v in data.verts if v.co.z > -0.15 and v.co.x > -0.25]
        drop = [v for v in data.verts if v not in keep]
        bmesh.ops.delete(data, geom=drop, context="VERTS")
        for v in data.verts:
            v.co.x *= h * 0.42
            v.co.y *= h * 0.42
            v.co.z *= h
        verts = np.array([v.co[:] for v in data.verts])
        tris = np.array([[v.index for v in f.verts] for f in data.faces], dtype=np.int32)
        data.free()
        shard = make_mesh(f"ShellRelic_{i}", verts, tris=tris, material=shell_mat)
        shard.location = (x, y, SEA_Z - 0.4)
        shard.rotation_euler = (rng.uniform(-0.22, 0.22), rng.uniform(-0.25, 0.25), ang + math.pi)

    # Starfield & floating nebula motes
    star_mat = flat_material("StarField", "#FFFDF6", roughness=0.4, emission="#FFE8B0", strength=4.2)
    cyan_mat = flat_material("CyanMote", "#B8F4F0", roughness=0.4, emission="#7CE8E2", strength=3.4)
    template_d = bmesh.new()
    bmesh.ops.create_icosphere(template_d, subdivisions=0, radius=1.0)
    tv = np.array([v.co[:] for v in template_d.verts])
    tt = np.array([[v.index for v in f.verts] for f in template_d.faces], dtype=np.int32)
    template_d.free()

    for group_idx, (mat, count, r_min, r_max) in enumerate(((star_mat, 140, 58.0, 115.0), (cyan_mat, 55, 6.0, 32.0))):
        vs, ts, off = [], [], 0
        for _ in range(count):
            if group_idx == 0:
                az = rng.uniform(-1.45, 1.45)
                el = rng.uniform(0.06, 0.72)
                d = rng.uniform(r_min, r_max)
                pos = np.array((math.sin(az) * math.cos(el) * d, math.cos(az) * math.cos(el) * d, math.sin(el) * d))
                rad = rng.uniform(0.11, 0.28)
            else:
                pos = np.array((rng.uniform(-9.0, 9.0), rng.uniform(-4.0, 26.0), rng.uniform(0.28, 3.8)))
                rad = rng.uniform(0.02, 0.048)
            vs.append(tv * rad + pos)
            ts.append(tt + off)
            off += len(tv)
        make_mesh(f"Stars_{group_idx}", np.concatenate(vs), tris=np.concatenate(ts), material=mat)


# ---------------------------------------------------------------- cosmic egg & inner cracks
class CosmicEgg:
    PETALS = 6
    HEIGHT = 1.32
    RADIUS = 0.52

    def __init__(self):
        self.root = pivot("CosmicEgg", None, (0.0, 0.0, SEA_Z))
        shell_mat = flat_material("EggPorcelain", "#FAF5EE", roughness=0.48, emission="#DFD8F2", strength=0.22)
        gold_mat = flat_material("EggCrackGold", "#FFF2B8", roughness=0.2, emission="#FFE082", strength=9.5)
        aurora_mat = flat_material("EggCoreNebula", "#D8C8FF", roughness=0.3, emission="#9E84FF", strength=6.5)

        self.petals = []
        rings = 14
        cols = 5
        for p in range(self.PETALS):
            ang0 = (p / self.PETALS) * math.tau
            ang1 = ((p + 1) / self.PETALS) * math.tau
            ang_mid = (ang0 + ang1) * 0.5
            hx, hy, hz = math.sin(ang_mid) * 0.14, math.cos(ang_mid) * 0.14, 0.04
            hinge = pivot(f"EggPetalHinge_{p}", self.root, (hx, hy, hz))
            hinge.rotation_euler = (0.0, 0.0, -ang_mid)
            rot_inv = Euler((0.0, 0.0, ang_mid), "XYZ").to_matrix()

            verts = []
            quads = []
            for r in range(rings + 1):
                v = r / rings
                theta = v * math.pi
                rad = self.RADIUS * math.sin(theta) * (1.0 - 0.14 * math.cos(theta))
                z = (1.0 - math.cos(theta)) * 0.5 * self.HEIGHT
                for c in range(cols + 1):
                    u = c / cols
                    # Slight overlap (0.008 rad) so closed egg has zero dark gaps before cracking
                    a = mix(ang0 - 0.008, ang1 + 0.008, u)
                    wx = math.sin(a) * rad
                    wy = math.cos(a) * rad
                    local = rot_inv @ Vector((wx - hx, wy - hy, z - hz))
                    verts.append((local.x, local.y, local.z))
            for r in range(rings):
                for c in range(cols):
                    i0 = r * (cols + 1) + c
                    i1 = i0 + 1
                    i2 = i0 + (cols + 1) + 1
                    i3 = i0 + (cols + 1)
                    quads.append((i0, i1, i2, i3))
            petal_mesh = make_mesh(f"EggPetal_{p}", np.array(verts), quads=np.array(quads), material=shell_mat)
            petal_mesh.parent = hinge
            self.petals.append(hinge)

        # Glowing crack seams & inner core sphere
        data = bmesh.new()
        bmesh.ops.create_icosphere(data, subdivisions=2, radius=0.28)
        cv = np.array([v.co[:] for v in data.verts])
        ct = np.array([[v.index for v in f.verts] for f in data.faces], dtype=np.int32)
        data.free()
        self.core = make_mesh("EggCore", cv, tris=ct, material=aurora_mat)
        self.core.parent = self.root
        self.core.location = (0.0, 0.0, 0.54)

        self.crack_ribs = []
        rib_angles = (-2.65, 2.55, 3.12)  # Facing toward the camera (-Y/+X/-X) for dramatic Shot 2 visibility
        for idx, rib_ang in enumerate(rib_angles):
            pts = []
            tris = []
            steps = 14
            for s in range(steps + 1):
                v = 0.10 + 0.80 * (s / steps)
                theta = v * math.pi
                rad = self.RADIUS * math.sin(theta) * (1.0 - 0.14 * math.cos(theta)) * 1.028
                z = (1.0 - math.cos(theta)) * 0.5 * self.HEIGHT
                zig = 0.11 * math.sin(s * 2.3 + idx * 1.7)
                for side in (-0.026, 0.026):
                    a = rib_ang + zig + side
                    pts.append((math.sin(a) * rad, math.cos(a) * rad, z))
            for s in range(steps):
                b = s * 2
                tris.extend(((b, b + 1, b + 3), (b, b + 3, b + 2)))
            rib = make_mesh(f"EggCrackRib_{idx}", np.array(pts), tris=np.array(tris, dtype=np.int32), material=gold_mat)
            rib.parent = self.root
            self.crack_ribs.append(rib)

        self.point = bpy.data.objects.new("EggHeartLight", bpy.data.lights.new("EggHeartLight", "POINT"))
        self.point.data.color = linear("#FFE09E")
        self.point.data.shadow_soft_size = 0.25
        self.point.parent = self.root
        self.point.location = (0.0, 0.0, 0.55)
        bpy.context.scene.collection.objects.link(self.point)

    def update(self, t):
        visible = t < SHOT_REVEAL
        self.root.hide_render = not visible
        self.point.hide_render = not visible
        # Subtle float bob before opening, then gently sinks as petals form a lotus cradle
        bob = math.sin(t * 1.6) * 0.025 * (1.0 - ease(BURST, BURST + 1.2, t))
        sink = -0.38 * ease(BURST + 0.8, 13.2, t)
        self.root.location = (0.0, 0.0, SEA_Z + bob + sink)

        open_k = ease(BURST, BURST + 1.35, t)
        pre_crack = 0.022 * ease(CRACK_HITS[0], CRACK_HITS[0] + 0.25, t) + 0.032 * ease(CRACK_HITS[1], CRACK_HITS[1] + 0.25, t) + 0.048 * ease(CRACK_HITS[2], CRACK_HITS[2] + 0.25, t)
        tilt = pre_crack * (1.0 - open_k) + open_k * 1.22
        for i, hinge in enumerate(self.petals):
            hinge.rotation_euler = (tilt + 0.04 * math.sin(i * 1.7) * open_k, 0.0, hinge.rotation_euler.z)

        for idx, rib in enumerate(self.crack_ribs):
            active = CRACK_HITS[idx] <= t < BURST + 0.45
            rib.hide_render = not active
            if active:
                grow = ease(CRACK_HITS[idx], CRACK_HITS[idx] + 0.22, t)
                rib.scale = (1.0, 1.0, max(0.05, grow))

        pulse = 0.0
        for beat in (2.2, 4.0, CRACK_HITS[0], CRACK_HITS[1], CRACK_HITS[2]):
            if t >= beat:
                dt = t - beat
                pulse += math.exp(-dt * 3.2) * 1.6
        burst_glow = 4.5 * math.exp(-max(0.0, t - BURST) * 1.8) if t >= BURST else 0.0
        core_vis = visible and t < STAND + 0.6
        self.core.hide_render = not core_vis
        core_s = 0.65 + 0.25 * ease(SHOT_INNER, BURST, t) - 0.55 * ease(BURST, STAND + 0.6, t)
        self.core.scale = (max(0.02, core_s),) * 3
        self.point.data.energy = (6.0 + 18.0 * pulse + 32.0 * burst_glow) * (1.0 - ease(11.5, 14.5, t))


# ---------------------------------------------------------------- starlight ripples
class StarRipples:
    def __init__(self):
        self.events = [
            (2.2, 0.0, 0.0, 3.2, "#FFE082"),
            (4.0, 0.0, 0.0, 3.0, "#8DE8E2"),
            (BURST, 0.0, 0.0, 5.2, "#FFE8A3"),
            (FIRST_STEPS[0], 0.0, 0.42, 2.4, "#FFE082"),
            (FIRST_STEPS[1], 0.05, 0.96, 2.5, "#7CE8E2"),
            (FIRST_STEPS[2], -0.04, 1.48, 2.6, "#C9B8F5"),
            (DEMI_TOUCH, 0.0, 1.82, 3.2, "#FFE8A3"),
        ]
        self.rings = []
        segs = 48
        angles = np.linspace(0, math.tau, segs, endpoint=False)
        for idx, (_, x, y, _, color) in enumerate(self.events):
            mat = flat_material(f"RippleMat_{idx}", color, roughness=0.3, emission=color, strength=3.6)
            verts = []
            quads = []
            for r_i, rad in enumerate((0.94, 1.0)):
                for a in angles:
                    verts.append((math.cos(a) * rad, math.sin(a) * rad, 0.0))
            for k in range(segs):
                kn = (k + 1) % segs
                quads.append((k, kn, segs + kn, segs + k))
            ring = make_mesh(f"StarRipple_{idx}", np.array(verts), quads=np.array(quads), material=mat)
            ring.location = (x, y, SEA_Z + 0.008 + idx * 0.0005)
            self.rings.append((ring, mat))

    def update(self, t):
        for (start, x, y, max_r, _), (ring, mat) in zip(self.events, self.rings):
            age = t - start
            life = 2.5
            vis = 0.0 <= age < life and t < SHOT_REVEAL
            ring.hide_render = not vis
            if not vis:
                continue
            u = age / life
            rad = 0.18 + max_r * (1.0 - (1.0 - u) ** 2.4)
            thin = max(0.15, 1.0 - u)
            ring.scale = (rad, rad, 1.0)
            mat.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = 4.2 * (thin ** 1.7)


# ---------------------------------------------------------------- hero (Egg-borne Hatchling from player.glb)
HERO_KEYS = [
    (0.0, 0.0, 0.0, 0.0, 1.0),
    (FIRST_STEPS[0] - 0.2, 0.0, 0.0, 0.0, 1.0),
    (FIRST_STEPS[0] + 0.5, 0.0, 0.45, 0.0, 2.0),
    (FIRST_STEPS[1] + 0.5, 0.04, 0.98, 0.0, 2.5),
    (FIRST_STEPS[2] + 0.6, 0.0, 1.52, 0.0, 3.0),
    (DEMI_LEAD + 0.2, 0.0, 1.52, 0.0, 3.5),
    (SHOT_REVEAL, 0.0, 3.2, 0.0, 10.0),
    (DURATION + 1.0, 0.15, 13.8, 0.0, 29.0),
]

DEMI_KEYS = [
    (0.0, 0.85, 6.2, 0.0, 1.5),
    (SHOT_DEMI - 0.3, 0.65, 4.8, 0.0, 1.5),
    (DEMI_TOUCH - 0.15, 0.04, 2.08, 0.0, 1.5),
    (DEMI_LEAD - 0.2, 0.04, 2.08, 0.0, 1.5),
    (DEMI_LEAD + 0.45, 0.22, 2.95, 0.1, 8.0),
    (SHOT_REVEAL, 0.24, 4.45, 0.1, 14.0),
    (DURATION + 1.0, 0.36, 15.1, 0.0, 29.5),
]


def eval_actor_keys(keys, t):
    if t <= keys[0][0]:
        return keys[0][1:]
    for a, b in zip(keys, keys[1:]):
        if t <= b[0]:
            k = ease(a[0], b[0], t)
            return mix(a[1], b[1], k), mix(a[2], b[2], k), mix(a[3], b[3], k), mix(a[4], b[4], k)
    return keys[-1][1:]


class HatchlingHero:
    def __init__(self):
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=os.path.join(ASSETS, "assets/abraxas/characters/player.glb"))
        imported = [o for o in bpy.data.objects if o.type and o not in before]
        self.rig = next(o for o in imported if o.type == "ARMATURE")
        self.meshes = [o for o in imported if o.type == "MESH"]
        mat = vertex_material("HatchlingCosmic", roughness=0.72, glow=0.18)
        for obj in self.meshes:
            if len(obj.data.color_attributes):
                obj.data.color_attributes[0].name = "Color"
            if len(obj.data.materials):
                obj.data.materials[0] = mat
            else:
                obj.data.materials.append(mat)
        self.clips = {}
        for action in bpy.data.actions:
            if not action.layers or not action.slots:
                continue
            bag = action.layers[0].strips[0].channelbag(action.slots[0])
            channels = {}
            for curve in bag.fcurves:
                channels.setdefault(curve.data_path, {})[curve.array_index] = curve
            self.clips[action.name.lower()] = channels
        self.rig.animation_data_clear()
        self.rig.rotation_mode = "XYZ"
        for bone in self.rig.pose.bones:
            bone.rotation_mode = "QUATERNION"

    def sample(self, clip, frame):
        if clip not in self.clips:
            return {}
        return {path: [curves[i].evaluate(frame) for i in sorted(curves)] for path, curves in self.clips[clip].items()}

    def update(self, t):
        vis = t >= BURST - 0.1
        self.rig.hide_render = not vis
        for m in self.meshes:
            m.hide_render = not vis
        if not vis:
            return
        x, y, ax, ay = eval_actor_keys(HERO_KEYS, t)
        if t >= SHOT_REVEAL:
            # Place along the rising starlight causeway before the floating sanctum
            x, y = mix(0.0, 0.15, ease(SHOT_REVEAL, DURATION, t)), mix(11.2, 14.6, ease(SHOT_REVEAL, DURATION, t))
            z = mix(0.15, 0.55, ease(SHOT_REVEAL, DURATION, t))
        else:
            crouch = -0.14 * (1.0 - ease(BURST + 0.2, STAND, t))
            z = SEA_Z + crouch
        heading = math.atan2(ax - x, -(ay - y)) + math.pi
        self.rig.location = (x, y, z)
        self.rig.rotation_euler = (0.0, 0.0, heading)

        moving = (
            ease(FIRST_STEPS[0] - 0.15, FIRST_STEPS[0] + 0.15, t) * (1.0 - ease(FIRST_STEPS[2] + 0.5, FIRST_STEPS[2] + 0.8, t))
            + ease(DEMI_LEAD + 0.15, DEMI_LEAD + 0.55, t)
        )
        moving = clamp(moving)
        idle = self.sample("idle", (t * FPS) % 48)
        walk = self.sample("walk", (t * FPS) % 19)
        for path in set(idle) | set(walk):
            a = idle.get(path)
            b = walk.get(path, a)
            a = a if a is not None else b
            bname = path.split('"')[1]
            if bname not in self.rig.pose.bones:
                continue
            bone = self.rig.pose.bones[bname]
            if path.endswith("rotation_quaternion") and len(a) == 4 and len(b) == 4:
                bone.rotation_quaternion = Quaternion(a).slerp(Quaternion(b), moving)
            elif path.endswith("location") and len(a) == 3 and len(b) == 3:
                bone.location = [mix(u, v, moving) for u, v in zip(a, b)]


# ---------------------------------------------------------------- Twin-Light Astral Foxlet Spirit (Demi)
def model_to_blender(points):
    return np.asarray(points, dtype=float)[..., [2, 0, 1]]


def loft(rings, n=7, side=(0.0, 0.0, 1.0)):
    centers = [np.array(r[:3], dtype=float) for r in rings]
    side = np.array(side, dtype=float)
    grid = []
    for i, ring in enumerate(rings):
        tangent = centers[min(i + 1, len(rings) - 1)] - centers[max(i - 1, 0)]
        norm = np.linalg.norm(tangent)
        tangent = tangent / (norm if norm > 1e-6 else 1.0)
        u = side - tangent * side.dot(tangent)
        u /= max(np.linalg.norm(u), 1e-6)
        v = np.cross(tangent, u)
        row = []
        for k in range(n):
            angle = (k + (i % 2) * 0.5) / n * math.tau
            row.append(centers[i] + u * math.cos(angle) * ring[3] + v * math.sin(angle) * ring[4])
        grid.append(row)
    tris = []
    for i in range(len(grid) - 1):
        for k in range(n):
            a, b = grid[i][k], grid[i][(k + 1) % n]
            c, d = grid[i + 1][k], grid[i + 1][(k + 1) % n]
            tris.extend(((a, c, b), (b, c, d)) if i % 2 == 0 else ((a, c, d), (a, d, b)))
    for k in range(n):
        tris.append((centers[0], grid[0][k], grid[0][(k + 1) % n]))
        tris.append((centers[-1], grid[-1][(k + 1) % n], grid[-1][k]))
    return np.array(tris)


class FoxletDemi:
    SCALE = 0.36

    def __init__(self):
        porcelain = flat_material("FoxPorcelain", "#FAF5FF", roughness=0.68, emission="#DFD8F2", strength=0.22)
        indigo = flat_material("FoxNightTip", "#4A3B8F", roughness=0.55, emission="#6E5CC2", strength=0.45)
        starlight = flat_material("FoxStarlight", "#FFF6D6", roughness=0.25, emission="#FFE8A3", strength=3.4)

        def part(name, parent, rings, mat=porcelain, n=7, side=(0.0, 0.0, 1.0)):
            verts = model_to_blender(loft(rings, n=n, side=side)).reshape(-1, 3)
            obj = make_mesh(name, verts, tris=np.arange(len(verts)).reshape(-1, 3), material=mat)
            obj.parent = parent
            return obj

        self.root = pivot("DemiFoxlet")
        self.rig = pivot("DemiRig", self.root)
        self.rig.scale = (self.SCALE,) * 3
        self.body = pivot("DemiBody", self.rig, model_to_blender((0.0, 0.34, 0.0)).tolist())

        part("DemiTrunk", self.body, [(-0.34, 0.03, 0, 0.06, 0.07), (-0.25, 0.02, 0, 0.17, 0.18), (-0.06, 0.03, 0, 0.19, 0.2), (0.12, 0.05, 0, 0.18, 0.19), (0.26, 0.08, 0, 0.11, 0.12), (0.31, 0.09, 0, 0.04, 0.05)], n=8)
        part("DemiRuff", self.body, [(0.1, 0.06, 0, 0.14, 0.14), (0.18, 0.14, 0, 0.19, 0.18), (0.24, 0.24, 0, 0.13, 0.12)], n=8)

        self.legs = []
        for lx, lz, hind in ((0.17, 0.095, False), (0.17, -0.095, False), (-0.22, 0.105, True), (-0.22, -0.105, True)):
            hip = pivot("DemiLeg", self.body, model_to_blender((lx, -0.03, lz)).tolist())
            top = 0.12 if hind else 0.095
            part("LegUpper", hip, [(0, 0.08, 0, top * 0.75, top * 0.8), (0, 0.0, 0, top, top * 1.08), (0, -0.15, 0, 0.068, 0.07)], n=6, side=(1, 0, 0), mat=porcelain)
            part("LegTip", hip, [(0, -0.14, 0, 0.068, 0.07), (0, -0.26, 0, 0.054, 0.056), (0.06, -0.29, 0, 0.04, 0.025)], n=6, side=(1, 0, 0), mat=indigo)
            self.legs.append(hip)

        # Sweeping meteor-plume fox tail
        self.tail = pivot("DemiTail", self.body, model_to_blender((-0.3, 0.11, 0.0)).tolist())
        part("TailBase", self.tail, [(0.02, -0.02, 0, 0.045, 0.045), (-0.09, 0.08, 0, 0.12, 0.125), (-0.19, 0.22, 0, 0.17, 0.175), (-0.22, 0.34, 0, 0.155, 0.16)], n=8, mat=porcelain)
        part("TailTip", self.tail, [(-0.2, 0.3, 0, 0.15, 0.155), (-0.18, 0.44, 0, 0.12, 0.125), (-0.1, 0.55, 0, 0.07, 0.075), (-0.02, 0.61, 0, 0.02, 0.02)], n=8, mat=indigo)

        # Foxlet head, large star-fox ears, crescent brow mark, starlight eyes
        self.head = pivot("DemiHead", self.body, model_to_blender((0.25, 0.29, 0.0)).tolist())
        part("HeadSkull", self.head, [(-0.1, 0.02, 0, 0.15, 0.14), (0.02, 0.04, 0, 0.21, 0.195), (0.15, 0.01, 0, 0.155, 0.14), (0.26, -0.03, 0, 0.065, 0.06), (0.31, -0.035, 0, 0.02, 0.02)], n=8, mat=porcelain)
        for sign in (1, -1):
            ear = pivot("DemiEar", self.head, model_to_blender((-0.02, 0.15, sign * 0.11)).tolist())
            ear.rotation_euler = (sign * -0.26, -0.14, 0.0)
            part("EarBase", ear, [(0, 0, 0, 0.075, 0.045), (0.01, 0.14, 0, 0.088, 0.046), (0.02, 0.24, 0, 0.065, 0.035)], n=6, side=(1, 0, 0), mat=porcelain)
            part("EarTip", ear, [(0.02, 0.21, 0, 0.066, 0.036), (0.03, 0.33, 0, 0.042, 0.024), (0.04, 0.41, 0, 0.012, 0.01)], n=6, side=(1, 0, 0), mat=indigo)
            eye = pivot("DemiEye", self.head, model_to_blender((0.17, 0.045, sign * 0.105)).tolist())
            part("EyeOrb", eye, [(-0.018, 0, 0, 0.022, 0.032), (0.018, 0, 0, 0.022, 0.032)], n=6, mat=starlight)

        brow = pivot("DemiCrescent", self.head, model_to_blender((0.185, 0.125, 0.0)).tolist())
        part("Crescent", brow, [(-0.01, -0.02, -0.045, 0.012, 0.012), (0.012, 0.015, 0.0, 0.02, 0.02), (-0.01, -0.02, 0.045, 0.012, 0.012)], n=6, mat=starlight)

        self.meshes = [o for o in bpy.data.objects if o.type == "MESH" and self._is_descendant(o)]

    def _is_descendant(self, obj):
        cur = obj.parent
        while cur:
            if cur == self.root:
                return True
            cur = cur.parent
        return False

    def update(self, t):
        vis = t >= SHOT_DEMI - 0.3
        for m in self.meshes:
            m.hide_render = not vis
        if not vis:
            return
        x, y, ax, ay = eval_actor_keys(DEMI_KEYS, t)
        if t >= SHOT_REVEAL:
            k = ease(SHOT_REVEAL, DURATION, t)
            x, y = mix(0.24, 0.38, k), mix(12.2, 15.8, k)
            z = mix(0.18, 0.62, k)
        else:
            z = SEA_Z
        heading = math.atan2(ax - x, -(ay - y)) + math.pi
        self.root.location = (x, y, z)
        self.root.rotation_euler = (0.0, 0.0, heading)

        trotting = clamp(
            ease(SHOT_DEMI - 0.3, SHOT_DEMI + 0.1, t) * (1.0 - ease(DEMI_TOUCH - 0.3, DEMI_TOUCH, t))
            + ease(DEMI_LEAD, DEMI_LEAD + 0.35, t)
        )
        bow = math.sin(clamp((t - DEMI_TOUCH) / 0.9) * math.pi) if DEMI_TOUCH <= t <= DEMI_TOUCH + 0.9 else 0.0
        self.body.location.z = 0.34 + 0.022 * abs(math.sin(t * 9.0)) * trotting - 0.045 * bow
        self.head.rotation_euler = (0.0, 0.28 * bow - 0.06 * math.sin(t * 2.4), 0.08 * math.sin(t * 1.9))
        self.tail.rotation_euler = (0.24 * math.sin(t * 4.2), 0.0, 0.0)
        for i, leg in enumerate(self.legs):
            phase = t * 9.5 + (0.0 if i in (0, 3) else math.pi)
            leg.rotation_euler = (0.0, 0.45 * math.sin(phase) * trotting, 0.0)


# ---------------------------------------------------------------- floating Astral Sanctum island (Shot 5)
def build_sanctum(kit):
    collection = bpy.data.collections.new("AstralSanctum")
    bpy.context.scene.collection.children.link(collection)
    with open(os.path.join(ROOT, "content", "world", "village.json"), encoding="utf-8") as handle:
        world = json.load(handle)
    ox, oy, oz = SANCTUM_ORIGIN
    placements = [world["terrain"]] + [p for p in world["props"] if not p["id"].startswith(ERRAND_PREFIXES)]
    for item in placements:
        scale = kit.manifest[item["asset"]]["scale"] * item.get("scale", 1)
        kit.place(item["asset"], ox + item["x"], oy - item["z"], oz, item.get("rot", 0.0), scale, collection)

    # Four subtle Guardian Constellation Light Pillars rising from the four sanctuaries
    zones = world.get("zones", {})
    beams = [
        ("plaza", "#FF7A59"),
        ("bakery", "#FFB020"),
        ("library", "#8E6BFF"),
        ("smithy", "#14B8A6"),
    ]
    for zkey, hex_col in beams:
        zpos = zones.get(zkey)
        if not zpos:
            continue
        mat = bpy.data.materials.new(f"Beam_{zkey}")
        mat.use_nodes = True
        nodes, links = mat.node_tree.nodes, mat.node_tree.links
        nodes.clear()
        out = nodes.new("ShaderNodeOutputMaterial")
        mix_s = nodes.new("ShaderNodeMixShader")
        trans = nodes.new("ShaderNodeBsdfTransparent")
        emit = nodes.new("ShaderNodeEmission")
        emit.inputs["Color"].default_value = (*linear(hex_col), 1)
        emit.inputs["Strength"].default_value = 3.2
        tc = nodes.new("ShaderNodeTexCoord")
        sep = nodes.new("ShaderNodeSeparateXYZ")
        ramp = nodes.new("ShaderNodeValToRGB")
        ramp.color_ramp.elements[0].position = 0.0
        ramp.color_ramp.elements[0].color = (0.32, 0.32, 0.32, 1)
        ramp.color_ramp.elements[1].position = 1.0
        ramp.color_ramp.elements[1].color = (0.0, 0.0, 0.0, 1)
        links.new(tc.outputs["Generated"], sep.inputs[0])
        links.new(sep.outputs["Z"], ramp.inputs["Fac"])
        links.new(ramp.outputs["Color"], mix_s.inputs[0])
        links.new(trans.outputs[0], mix_s.inputs[1])
        links.new(emit.outputs[0], mix_s.inputs[2])
        links.new(mix_s.outputs[0], out.inputs["Surface"])

        data = bmesh.new()
        bmesh.ops.create_cone(data, cap_ends=False, segments=12, radius1=0.32, radius2=0.12, depth=7.5)
        bmesh.ops.translate(data, verts=data.verts, vec=(0.0, 0.0, 3.75))
        bv = np.array([v.co[:] for v in data.verts])
        bq = np.array([[v.index for v in f.verts] for f in data.faces], dtype=np.int32)
        data.free()
        beam_obj = make_mesh(f"ConstellationBeam_{zkey}", bv, quads=bq, material=mat, collection=collection, smooth_faces=True)
        beam_obj.location = (ox + zpos["x"], oy - zpos["z"], oz + 0.1)
        beam_obj.visible_shadow = False

    def update(t):
        vis = t >= SHOT_REVEAL - 0.2
        collection.hide_render = not vis
        for obj in collection.objects:
            obj.hide_render = not vis

    return update


# ---------------------------------------------------------------- starlight transition veil
class StarlightVeil:
    def __init__(self, camera):
        material = bpy.data.materials.new("StarlightVeil")
        material.use_nodes = True
        nodes, links = material.node_tree.nodes, material.node_tree.links
        nodes.clear()
        out = nodes.new("ShaderNodeOutputMaterial")
        self.mix = nodes.new("ShaderNodeMixShader")
        emit = nodes.new("ShaderNodeEmission")
        emit.inputs["Color"].default_value = (*linear("#F4EEFF"), 1)
        emit.inputs["Strength"].default_value = 5.5
        clear = nodes.new("ShaderNodeBsdfTransparent")
        links.new(clear.outputs[0], self.mix.inputs[1])
        links.new(emit.outputs[0], self.mix.inputs[2])
        links.new(self.mix.outputs[0], out.inputs["Surface"])
        verts = np.array(((-2.0, -2.0, -0.15), (2.0, -2.0, -0.15), (2.0, 2.0, -0.15), (-2.0, 2.0, -0.15)))
        self.plane = make_mesh("StarlightVeil", verts, quads=np.array(((0, 1, 2, 3),)), material=material)
        self.plane.parent = camera
        for attr in ("visible_diffuse", "visible_glossy", "visible_transmission", "visible_shadow", "visible_volume_scatter"):
            setattr(self.plane, attr, False)

    def update(self, t):
        amount = 0.0
        if t < 0.65:
            amount = 1.0 - ease(0.0, 0.65, t)
        elif BURST - 0.08 <= t < BURST + 0.55:
            u = clamp((t - (BURST - 0.08)) / 0.63)
            amount = 0.68 * math.sin(u * math.pi)
        self.mix.inputs[0].default_value = amount
        self.plane.hide_render = amount <= 0.002


# ---------------------------------------------------------------- camera choreography (5 shots)
def lens_from_fov(vertical_degrees):
    horizontal = 2 * math.atan(math.tan(math.radians(vertical_degrees) / 2) * 16 / 9)
    return 18 / math.tan(horizontal / 2)


def shake(t, when, size, life=0.45):
    k = t - when
    if k < 0 or k > life:
        return Vector((0, 0, 0))
    a = (1 - k / life) ** 2 * size
    return Vector((math.sin(k * 73) * a, math.sin(k * 59 + 1) * a * 0.7, math.sin(k * 67 + 2) * a))


def view(eye, look, fov, focus=None, fstop=0.0):
    return dict(eye=eye, look=look, fov=fov, focus=focus, fstop=fstop)


def shot_mirror_sea(t):
    # 0.0 ~ 5.0s: Poetic low glide across the Cosmic Mirror Sea toward the pulsing Egg
    k = ease(0.0, SHOT_INNER, t)
    eye = Vector((mix(-1.55, -0.82, k), mix(-5.4, -2.55, k), mix(0.58, 0.44, k)))
    look = Vector((0.0, 0.0, mix(0.48, 0.58, k)))
    return view(eye, look, mix(32.0, 29.0, k), (look - eye).length, 5.6)


def shot_inner_cracks(t):
    # 5.0 ~ 9.4s: Crisp close-up as three golden-nebula kintsugi cracks fracture across the porcelain egg
    k = ease(SHOT_INNER, BURST, t)
    jolt = shake(t, CRACK_HITS[0], 0.015) + shake(t, CRACK_HITS[1], 0.022) + shake(t, CRACK_HITS[2], 0.032)
    eye = Vector((mix(-0.55, 0.38, k), mix(-1.88, -1.52, k), mix(0.68, 0.78, k))) + jolt
    look = Vector((0.0, 0.0, mix(0.58, 0.66, k)))
    return view(eye, look, mix(32.0, 30.0, k), (look - eye).length, 8.0)


def shot_awakening_ripples(t):
    # 9.4 ~ 15.0s: Elevated 3/4 view over the opened lotus shell as Hatchling steps onto the Mirror Sea ripples
    k = ease(BURST, SHOT_DEMI, t)
    hx, hy, _, _ = eval_actor_keys(HERO_KEYS, t)
    ang = mix(-0.62, 0.38, k)
    dist = mix(2.55, 2.15, k)
    eye = Vector((hx + math.sin(ang) * dist, hy - math.cos(ang) * dist, mix(1.05, 0.78, k)))
    look = Vector((hx, hy + 0.15, mix(0.32, 0.28, k)))
    return view(eye, look, 30.0, (look - eye).length, 7.2)


def shot_demi_encounter(t):
    # 15.0 ~ 20.0s: Twin-Light Astral Foxlet Demi glides through the mist, touches starlight, and leads forward
    k = ease(SHOT_DEMI, SHOT_REVEAL, t)
    hx, hy, _, _ = eval_actor_keys(HERO_KEYS, t)
    dx, dy, _, _ = eval_actor_keys(DEMI_KEYS, t)
    mid_x, mid_y = (hx + dx) * 0.5, (hy + dy) * 0.5
    eye = Vector((mix(-1.45, -1.05, k), mix(hy - 1.35, hy - 1.95, k), mix(0.38, 0.58, k)))
    look = Vector((mid_x, mix(mid_y, dy + 0.4, ease(DEMI_LEAD, SHOT_REVEAL, t)), mix(0.28, 0.38, k)))
    return view(eye, look, mix(29.0, 27.0, k), (look - eye).length, 6.8)


def shot_sanctum_reveal(t):
    # 20.0 ~ 24.0s: Sweeping aerial vista revealing the entire Floating Astral Sanctum Island on the Mirror Sea
    k = ease(SHOT_REVEAL, DURATION - 0.2, t)
    eye = Vector((mix(1.2, 4.2, k), mix(6.5, 2.2, k), mix(2.2, 8.6, k)))
    look = Vector((mix(0.2, -0.5, k), mix(18.0, 26.5, k), mix(1.4, 2.1, k)))
    return view(eye, look, mix(30.0, 34.0, k))


SHOTS = [
    (SHOT_INNER, shot_mirror_sea),
    (BURST, shot_inner_cracks),
    (SHOT_DEMI, shot_awakening_ripples),
    (SHOT_REVEAL, shot_demi_encounter),
    (DURATION + 1.0, shot_sanctum_reveal),
]


def build_camera():
    camera = bpy.data.objects.new("Camera", bpy.data.cameras.new("Camera"))
    bpy.context.scene.collection.objects.link(camera)
    bpy.context.scene.camera = camera
    camera.rotation_mode = "QUATERNION"
    camera.data.clip_start = 0.02
    camera.data.clip_end = 1000.0
    camera.data.sensor_width = 36.0

    def update(t):
        shot = next(fn for end, fn in SHOTS if t < end)(t)
        eye = shot["eye"]
        camera.location = eye
        camera.rotation_quaternion = (shot["look"] - eye).to_track_quat("-Z", "Y")
        camera.data.lens = lens_from_fov(shot["fov"])
        camera.data.dof.use_dof = shot["fstop"] > 0
        if shot["fstop"] > 0:
            camera.data.dof.aperture_fstop = shot["fstop"]
            camera.data.dof.focus_distance = max(shot["focus"], 0.1)

    return camera, update


# ---------------------------------------------------------------- Cycles GPU render setup
def setup_render(args):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    preferences = bpy.context.preferences.addons["cycles"].preferences
    preferences.compute_device_type = "OPTIX"
    preferences.get_devices()
    use_gpu = False
    for device in preferences.devices:
        device.use = device.type in ("OPTIX", "CUDA")
        if device.use:
            use_gpu = True
    scene.cycles.device = "GPU" if use_gpu else "CPU"
    scene.cycles.samples = args.samples
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.03
    scene.cycles.use_denoising = True
    if use_gpu:
        scene.cycles.denoiser = "OPTIX"
    scene.cycles.seed = 17
    scene.cycles.max_bounces = 4
    scene.cycles.diffuse_bounces = 2
    scene.cycles.glossy_bounces = 2
    scene.cycles.transmission_bounces = 2
    scene.cycles.volume_bounces = 0
    scene.cycles.caustics_reflective = False
    scene.cycles.caustics_refractive = False
    scene.render.use_persistent_data = True
    scene.render.resolution_x = args.width
    scene.render.resolution_y = round(args.width * 9 / 16)
    scene.render.resolution_percentage = 100
    scene.render.fps = FPS
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Punchy"
    scene.view_settings.exposure = 0.28


def render_frames(args, updaters):
    scene = bpy.context.scene
    args.out = os.path.abspath(args.out)
    os.makedirs(args.out, exist_ok=True)
    times = [float(v) for v in args.t.split(",")] if args.t else [i / args.fps for i in range(args.start, math.ceil(DURATION * args.fps) if args.end is None else args.end)]
    for number, t in enumerate(times):
        for update in updaters:
            update(t)
        name = f"t{int(round(t * 1000)):05d}" if args.t else f"{int(round(t * args.fps)):04d}"
        scene.render.filepath = os.path.join(args.out, name + ".png")
        bpy.ops.render.render(write_still=True)
        print(f"FILM frame {number + 1}/{len(times)} t={t:.3f}", flush=True)


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument("--t", default="")
    parser.add_argument("--out", required=True)
    parser.add_argument("--width", type=int, default=1280)
    parser.add_argument("--samples", type=int, default=40)
    parser.add_argument("--fps", type=int, default=FPS)
    parser.add_argument("--start", type=int, default=0)
    parser.add_argument("--end", type=int, default=None)
    args = parser.parse_args(argv)

    clear_scene()
    kit = Kit()
    build_world()
    setup_render(args)
    update_sea = build_mirror_sea()
    build_sky_stars_and_monoliths()
    update_sanctum = build_sanctum(kit)

    egg = CosmicEgg()
    ripples = StarRipples()
    hero = HatchlingHero()
    demi = FoxletDemi()
    camera, update_camera = build_camera()
    veil = StarlightVeil(camera)

    updaters = [update_sea, update_sanctum, egg.update, ripples.update, hero.update, demi.update, update_camera, veil.update]
    render_frames(args, updaters)


if __name__ == "__main__":
    main()
