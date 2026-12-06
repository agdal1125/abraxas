"""Generates 35-degree orthographic Blender clay guide sheets and walk strips for characters-v3.

Matches the game's orthographic camera (35 deg pitch down, 45 deg azimuth) and key sun direction
(SUN_DIRECTION = (-3.2, 5.6, 5.3) relative to TO_CAMERA = (1, sqrt(2)*tan(35deg), 1)):
- Key light: screen upper-left, slightly in front (-0.7200, -0.1779, +0.6708)
- Fill light: soft lavender sky/right fill, NO rim light (added at runtime by figure-light.ts)
- Background: exact solid #00FF00 RGB(0, 255, 0) via Standard view transform + RGBA alpha composite
- Subtle thin ground contact ellipse on Z=0 under each pose

Outputs in this directory:
- <id>-guide.png (1376x768, 3 columns: front, three-quarter facing image-left, back)
- <id>-guide-extra.png (1376x768, 2 columns: pure side-left -90 deg, back-left 3/4 -135 deg)
- player-walk-{front,side,side90,back34,back}.png and demi-walk-{front,side,side90,back34,back}.png (1376x768, 4 frames)
- guides.json (per-character world_height, baseline_y, cell_bounds, pixel dimensions)

Usage:
  "C:/Program Files/Blender Foundation/Blender 5.2/blender.exe" -b --python-exit-code 1 -P build_guides.py [-- [--extra-only] id ...]
"""

import json
import math
import os
import sys
import tempfile

import bpy
import bmesh
import numpy as np
from mathutils import Euler, Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))

IMG_W = 1376
IMG_H = 768
VIEW_TILT_DEG = 35.0
VIEW_TILT = math.radians(VIEW_TILT_DEG)
ORTHO_SCALE = 2.20
PIXELS_PER_UNIT = IMG_W / ORTHO_SCALE
TARGET_Z = 0.4704  # Places Z=0 ground origin at ~625 px from top (143 px from bottom)

# Derived in camera space from light-rig.ts:
# SUN_DIRECTION = (-3.2, 5.6, 5.3).normalize()
# TO_CAMERA = (1, sqrt(2)*tan(35deg), 1).normalize(), VIEW_RIGHT = (1, 0, -1).normalize()
KEY_DIR_BLENDER = Vector((-0.7200, -0.1779, 0.6708)).normalized()
FILL_DIR_BLENDER = Vector((0.75, -0.15, 0.65)).normalized()

COL_X_2 = (-0.48, 0.48)
COL_X_3 = (-0.72, 0.0, 0.72)
COL_X_4 = (-0.81, -0.27, 0.27, 0.81)

# Character facing angles around Z (0 = facing -Y toward camera; negative = turn toward image-left -X)
ANGLE_FRONT = 0.0
ANGLE_THREE_QUARTER = -math.radians(58.0)
ANGLE_SIDE90 = -math.radians(90.0)
ANGLE_BACK34 = -math.radians(135.0)
ANGLE_BACK = math.radians(180.0)

WORLD = {
    "player": 0.70,
    "sola": 0.82,
    "pomu": 0.74,
    "selen": 0.80,
    "tors": 0.74,
    "wisp": 0.62,
    "garland": 0.72,
    "hearth": 0.70,
    "archive": 0.72,
    "anvil": 0.70,
    "shore": 0.70,
    "drifter": 0.70,
    "little-a": 0.56,
    "little-b": 0.58,
    "demi": 0.40,
}

KEYS = {
    "player": "player",
    "sola": "char-a",
    "pomu": "char-b",
    "selen": "char-c",
    "tors": "char-d",
    "wisp": "resident-postman",
    "garland": "resident-stage",
    "hearth": "resident-tasting",
    "archive": "resident-books",
    "anvil": "resident-workshop",
    "shore": "resident-fisher",
    "drifter": "resident-merchant",
    "little-a": "resident-villager-a",
    "little-b": "resident-villager-b",
    "demi": "demi",
}

RING_RADIUS = {
    "player": 0.19,
    "sola": 0.22,
    "pomu": 0.21,
    "selen": 0.21,
    "tors": 0.23,
    "wisp": 0.20,
    "garland": 0.20,
    "hearth": 0.20,
    "archive": 0.21,
    "anvil": 0.21,
    "shore": 0.21,
    "drifter": 0.23,
    "little-a": 0.19,
    "little-b": 0.19,
    "demi": 0.16,
}


def setup_scene():
    """Initializes a clean Blender 5.2 EEVEE scene with Standard color transform and camera/lights."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.eevee.taa_render_samples = 32
    scene.render.resolution_x = IMG_W
    scene.render.resolution_y = IMG_H
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.color_depth = "8"

    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"
    scene.view_settings.exposure = 0.0
    scene.view_settings.gamma = 1.0

    world = bpy.data.worlds.new("ClayWorld")
    if not world.use_nodes:
        world.use_nodes = True
    bg = world.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = (0.14, 0.12, 0.22, 1.0)
    bg.inputs["Strength"].default_value = 0.55
    scene.world = world

    # Camera looking down 35 deg from -Y toward +Y
    dist = 10.0
    cam_pos = Vector((0.0, -dist * math.cos(VIEW_TILT), TARGET_Z + dist * math.sin(VIEW_TILT)))
    target = Vector((0.0, 0.0, TARGET_Z))
    cam_data = bpy.data.cameras.new("OrthoCam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = ORTHO_SCALE
    cam_data.clip_start = 0.1
    cam_data.clip_end = 50.0
    cam_obj = bpy.data.objects.new("OrthoCam", cam_data)
    cam_obj.location = cam_pos
    cam_obj.rotation_euler = (target - cam_pos).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    # Key sun: screen upper-left, slightly in front
    key_data = bpy.data.lights.new("KeySun", type="SUN")
    key_data.energy = 2.65
    key_data.color = (1.0, 0.97, 0.94)
    key_data.angle = math.radians(4.0)
    key_data.use_shadow = True
    key_obj = bpy.data.objects.new("KeySun", key_data)
    key_obj.rotation_euler = (-KEY_DIR_BLENDER).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(key_obj)

    # Soft lavender fill from screen-right / upper sky (NO shadow, NO rim light behind subject)
    fill_data = bpy.data.lights.new("LavenderFill", type="SUN")
    fill_data.energy = 0.55
    fill_data.color = (0.76, 0.70, 1.0)
    fill_data.angle = math.radians(35.0)
    fill_data.use_shadow = False
    fill_obj = bpy.data.objects.new("LavenderFill", fill_data)
    fill_obj.rotation_euler = (-FILL_DIR_BLENDER).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(fill_obj)

    return scene


def make_materials():
    """Creates neutral matte clay materials (primary light-grey + dark-grey eye/recess accents) and ground ring."""
    def clay_mat(name, base_rgba, roughness=0.78, specular=0.15):
        mat = bpy.data.materials.new(name)
        if not mat.use_nodes:
            mat.use_nodes = True
        bsdf = mat.node_tree.nodes["Principled BSDF"]
        bsdf.inputs["Base Color"].default_value = base_rgba
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Specular IOR Level"].default_value = specular
        return mat

    clay = clay_mat("ClayMain", (0.50, 0.50, 0.53, 1.0), roughness=0.78, specular=0.14)
    clay_soft = clay_mat("ClaySoft", (0.58, 0.58, 0.61, 1.0), roughness=0.82, specular=0.10)
    clay_accent = clay_mat("ClayAccent", (0.36, 0.36, 0.40, 1.0), roughness=0.76, specular=0.16)
    clay_dark = clay_mat("ClayDark", (0.14, 0.14, 0.18, 1.0), roughness=0.55, specular=0.25)

    ring_mat = bpy.data.materials.new("GroundRing")
    if not ring_mat.use_nodes:
        ring_mat.use_nodes = True
    nt = ring_mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs["Color"].default_value = (0.0, 0.25, 0.0, 1.0)
    em.inputs["Strength"].default_value = 1.0
    nt.links.new(em.outputs["Emission"], out.inputs["Surface"])

    return {
        "main": clay,
        "soft": clay_soft,
        "accent": clay_accent,
        "dark": clay_dark,
        "ring": ring_mat,
    }


def make_root(name, x, rot_z):
    root = bpy.data.objects.new(name, None)
    root.location = (x, 0.0, 0.0)
    root.rotation_euler = (0.0, 0.0, rot_z)
    bpy.context.scene.collection.objects.link(root)
    return root


def _link(obj, parent, mat):
    bpy.context.scene.collection.objects.link(obj)
    obj.parent = parent
    if mat is not None:
        obj.data.materials.append(mat)
    for poly in obj.data.polygons:
        poly.use_smooth = True
    return obj


def add_sphere(parent, loc, radius, scale=(1.0, 1.0, 1.0), rot=(0.0, 0.0, 0.0), mat=None, segs=24, rings=16):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=radius)
    mesh = bpy.data.meshes.new("Sphere")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new("Sphere", mesh)
    obj.location = loc
    obj.scale = scale
    obj.rotation_euler = rot
    return _link(obj, parent, mat)


def add_capsule(parent, p0, p1, r0, r1=None, mat=None, segs=18):
    """Builds a smooth tapered capsule connecting p0 and p1 with hemispherical caps."""
    if r1 is None:
        r1 = r0
    v0 = Vector(p0)
    v1 = Vector(p1)
    diff = v1 - v0
    length = diff.length
    if length < 1e-5:
        return add_sphere(parent, v0, r0, mat=mat)

    bm = bmesh.new()
    n_rings = 5
    rings = []
    # Bottom cap rings
    for i in range(n_rings):
        ang = -math.pi / 2 + (math.pi / 2) * (i / n_rings)
        z = r0 * math.sin(ang)
        r = max(1e-4, r0 * math.cos(ang))
        rings.append((z, r))
    # Shaft mid rings
    for t in (0.0, 0.5, 1.0):
        rings.append((t * length, r0 + (r1 - r0) * t))
    # Top cap rings
    for i in range(1, n_rings + 1):
        ang = (math.pi / 2) * (i / n_rings)
        z = length + r1 * math.sin(ang)
        r = max(1e-4, r1 * math.cos(ang))
        rings.append((z, r))

    vert_rings = []
    for z, r in rings:
        row = []
        for s in range(segs):
            th = 2 * math.pi * s / segs
            row.append(bm.verts.new((r * math.cos(th), r * math.sin(th), z)))
        vert_rings.append(row)

    for i in range(len(vert_rings) - 1):
        rA, rB = vert_rings[i], vert_rings[i + 1]
        for s in range(segs):
            ns = (s + 1) % segs
            bm.faces.new((rA[s], rA[ns], rB[ns], rB[s]))
    bm.faces.new(vert_rings[0][::-1])
    bm.faces.new(vert_rings[-1])

    mesh = bpy.data.meshes.new("Capsule")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new("Capsule", mesh)
    obj.location = v0
    obj.rotation_euler = diff.to_track_quat("Z", "Y").to_euler()
    return _link(obj, parent, mat)


def _catmull_rom_sample(points_radii, subdivide=4):
    """Interpolates 4D (x, y, z, r) control points with a Catmull-Rom spline."""
    if len(points_radii) < 3 or subdivide <= 1:
        return [Vector(p[:3]) for p in points_radii], [p[3] for p in points_radii]
    ctrl = [Vector(p) for p in points_radii]
    ext = [ctrl[0] * 2 - ctrl[1]] + ctrl + [ctrl[-1] * 2 - ctrl[-2]]
    out = []
    for i in range(1, len(ext) - 2):
        p0, p1, p2, p3 = ext[i - 1], ext[i], ext[i + 1], ext[i + 2]
        steps = subdivide if i < len(ext) - 3 else subdivide + 1
        for k in range(steps):
            t = k / subdivide
            t2, t3 = t * t, t * t * t
            v = 0.5 * (
                (2.0 * p1)
                + (-p0 + p2) * t
                + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t2
                + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * t3
            )
            out.append(v)
    return [Vector((v.x, v.y, v.z)) for v in out], [max(0.002, v.w) for v in out]


def add_tube(parent, points_radii, mat=None, segs=18, closed_caps=True, subdivide=4):
    """Sweeps a smooth circular cross-section along Catmull-Rom interpolated (x, y, z, r) points."""
    pts, rads = _catmull_rom_sample(points_radii, subdivide=subdivide)
    bm = bmesh.new()
    rings = []
    prev_up = Vector((0, 1, 0))
    for i, (pt, rad) in enumerate(zip(pts, rads)):
        if i == 0:
            tangent = (pts[1] - pts[0]).normalized()
        elif i == len(pts) - 1:
            tangent = (pts[-1] - pts[-2]).normalized()
        else:
            tangent = (pts[i + 1] - pts[i - 1]).normalized()
        if tangent.length < 1e-6:
            tangent = Vector((0, 0, 1))
        # Parallel-transport frame from previous tangent to avoid twists
        side = tangent.cross(prev_up)
        if side.length < 1e-4:
            alt = Vector((1, 0, 0)) if abs(tangent.x) < 0.8 else Vector((0, 0, 1))
            side = tangent.cross(alt)
        side.normalize()
        up = side.cross(tangent).normalized()
        prev_up = up
        ring = []
        for s in range(segs):
            th = 2 * math.pi * s / segs
            offset = (side * math.cos(th) + up * math.sin(th)) * rad
            ring.append(bm.verts.new(pt + offset))
        rings.append(ring)

    for i in range(len(rings) - 1):
        rA, rB = rings[i], rings[i + 1]
        for s in range(segs):
            ns = (s + 1) % segs
            bm.faces.new((rA[s], rA[ns], rB[ns], rB[s]))
    if closed_caps:
        bm.faces.new(rings[0][::-1])
        bm.faces.new(rings[-1])

    mesh = bpy.data.meshes.new("Tube")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new("Tube", mesh)
    return _link(obj, parent, mat)


def add_cone_frustum(parent, p0, p1, r0, r1, mat=None, segs=20, scale_xy=(1.0, 1.0)):
    v0 = Vector(p0)
    v1 = Vector(p1)
    diff = v1 - v0
    length = diff.length
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r0, radius2=r1, depth=length)
    for v in bm.verts:
        v.co.x *= scale_xy[0]
        v.co.y *= scale_xy[1]
        v.co.z += length * 0.5
    mesh = bpy.data.meshes.new("Frustum")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new("Frustum", mesh)
    obj.location = v0
    obj.rotation_euler = diff.to_track_quat("Z", "Y").to_euler()
    return _link(obj, parent, mat)


def add_box(parent, loc, size, rot=(0.0, 0.0, 0.0), mat=None, bevel_width=0.008):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x *= size[0]
        v.co.y *= size[1]
        v.co.z *= size[2]
    if bevel_width > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel_width, segments=2, affect="EDGES")
    mesh = bpy.data.meshes.new("Box")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new("Box", mesh)
    obj.location = loc
    obj.rotation_euler = rot
    return _link(obj, parent, mat)


def add_disc(parent, loc, radius, thickness, rot=(0.0, 0.0, 0.0), mat=None, segs=24):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=radius, radius2=radius, depth=thickness)
    mesh = bpy.data.meshes.new("Disc")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new("Disc", mesh)
    obj.location = loc
    obj.rotation_euler = rot
    return _link(obj, parent, mat)


def add_torus_ring(parent, loc, major_r, minor_r, rot=(0.0, 0.0, 0.0), mat=None, maj_segs=28, min_segs=10):
    bm = bmesh.new()
    rings = []
    for i in range(maj_segs):
        th = 2 * math.pi * i / maj_segs
        cx, cy = major_r * math.cos(th), major_r * math.sin(th)
        rad_dir = Vector((math.cos(th), math.sin(th), 0.0))
        ring = []
        for j in range(min_segs):
            ph = 2 * math.pi * j / min_segs
            pt = Vector((cx, cy, 0.0)) + rad_dir * (minor_r * math.cos(ph)) + Vector((0, 0, minor_r * math.sin(ph)))
            ring.append(bm.verts.new(pt))
        rings.append(ring)
    for i in range(maj_segs):
        ni = (i + 1) % maj_segs
        for j in range(min_segs):
            nj = (j + 1) % min_segs
            bm.faces.new((rings[i][j], rings[ni][j], rings[ni][nj], rings[i][nj]))
    mesh = bpy.data.meshes.new("Torus")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new("Torus", mesh)
    obj.location = loc
    obj.rotation_euler = rot
    return _link(obj, parent, mat)


def add_ground_ellipse(x, radius, mat):
    """Flat thin annulus on Z=0 directly under the character."""
    bm = bmesh.new()
    segs = 48
    r_out = radius
    r_in = max(0.02, radius - 0.0055)
    outer, inner = [], []
    for i in range(segs):
        th = 2 * math.pi * i / segs
        c, s = math.cos(th), math.sin(th)
        outer.append(bm.verts.new((r_out * c, r_out * s, 0.0005)))
        inner.append(bm.verts.new((r_in * c, r_in * s, 0.0005)))
    for i in range(segs):
        ni = (i + 1) % segs
        bm.faces.new((inner[i], outer[i], outer[ni], inner[ni]))
    mesh = bpy.data.meshes.new("GroundRing")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new("GroundRing", mesh)
    obj.location = (x, 0.0, 0.0)
    bpy.context.scene.collection.objects.link(obj)
    obj.data.materials.append(mat)
    return obj


# ---------------------------------------------------------------------------
# 15 Character Clay Blockout Builders (all standing on Z=0 in local coordinates,
# facing -Y toward the front camera, +X is character's left / screen-right).
# ---------------------------------------------------------------------------

def build_player(root, mats, step=None):
    """Star-Child: pearl eggshell hood with two ear-bumps, night-sky face/chest recess, flared cape hem."""
    # step: None (stand), or (leg_swing, lift) where positive leg_swing moves character's LEFT (+X) leg forward (-Y)
    swing, lift = step if step is not None else (0.0, 0.0)
    m_main, m_soft, m_acc, m_dark = mats["main"], mats["soft"], mats["accent"], mats["dark"]

    # Stubby legs & feet
    for side, sgn in ((-1, -1), (1, 1)):
        leg_ang = sgn * swing
        dy = -math.sin(leg_ang) * 0.072  # -Y is forward
        dz = max(0.0, -dy * 0.28)
        add_capsule(root, (side * 0.068, 0.0, 0.13 + lift), (side * 0.068, dy, 0.032 + dz + lift * 0.5), 0.048, 0.044, m_main)
        add_sphere(root, (side * 0.068, dy - 0.02, 0.024 + dz + lift * 0.5), 0.042, (0.95, 1.25, 0.62), mat=m_main)

    # Round chubby torso & flared eggshell cape
    add_sphere(root, (0.0, 0.01, 0.23 + lift), 0.165, (1.02, 0.96, 1.05), mat=m_main)
    add_cone_frustum(root, (0.0, 0.02, 0.21 + lift), (0.0, 0.01, 0.40 + lift), 0.205, 0.135, mat=m_soft, segs=24, scale_xy=(1.05, 0.92))
    # Chest dark recess (nebula opening)
    add_sphere(root, (0.0, -0.105, 0.24 + lift), 0.095, (0.95, 0.58, 1.10), mat=m_acc)

    # Short arms (swing opposite to legs: positive sgn when left leg forward -> right arm forward)
    for side, sgn in ((-1, 1), (1, -1)):
        arm_dy = -sgn * swing * 0.065
        add_capsule(root, (side * 0.16, 0.0, 0.30 + lift), (side * 0.195, -0.02 + arm_dy, 0.21 + lift), 0.036, 0.032, m_main)

    # Large rounded hood head
    add_sphere(root, (0.0, 0.0, 0.50 + lift), 0.185, (1.04, 1.0, 1.02), mat=m_soft)
    # Recessed night-sky face oval + flush eyes
    add_sphere(root, (0.0, -0.092, 0.495 + lift), 0.128, (0.96, 0.68, 0.96), mat=m_acc)
    for side in (-1, 1):
        add_sphere(root, (side * 0.050, -0.168, 0.50 + lift), 0.022, (1.0, 0.55, 1.08), mat=m_dark)

    # Two small ear-bumps on top of eggshell hood
    for side in (-1, 1):
        add_sphere(root, (side * 0.11, -0.01, 0.665 + lift), 0.044, (1.15, 0.95, 0.78), (0.0, side * -0.35, 0.0), mat=m_soft)


def build_demi(root, mats, step=None):
    """Demi: pure-white Maltese-Shih Tzu puppy with big round head, long drooping ears, curled tail, 4 legs."""
    # step: None or (fl_swing, fr_swing, lift, pass_side) for diagonal trot
    if step is None:
        fl_s, fr_s, lift, pass_side = 0.0, 0.0, 0.0, 0
    else:
        fl_s, fr_s, lift, pass_side = step
    m_main, m_soft, m_acc, m_dark = mats["main"], mats["soft"], mats["accent"], mats["dark"]

    # Torso
    add_capsule(root, (0.0, -0.065, 0.135 + lift), (0.0, 0.095, 0.125 + lift), 0.088, 0.084, m_main)

    # Four legs (character's left = +X, right = -X; -Y is forward)
    legs = [
        (0.056, -0.075, fl_s, 1),   # Front-Left
        (-0.056, -0.075, fr_s, -1), # Front-Right
        (0.054, 0.095, fr_s, -1),   # Hind-Left
        (-0.054, 0.095, fl_s, 1),   # Hind-Right
    ]
    for lx, ly, sw, diag in legs:
        dy = -math.sin(sw) * 0.060
        if pass_side != 0:
            dz = 0.024 if diag == pass_side else 0.0
        else:
            dz = max(0.0, -dy * 0.25)
        add_capsule(root, (lx, ly, 0.11 + lift), (lx, ly + dy, 0.020 + dz + lift * 0.35), 0.028, 0.024, m_main)
        add_sphere(root, (lx, ly + dy - 0.01, 0.017 + dz + lift * 0.35), 0.025, (0.95, 1.25, 0.72), mat=m_main)

    # Big round fluffy head
    hz = 0.276 + lift
    hy = -0.092
    add_sphere(root, (0.0, hy, hz), 0.126, (1.06, 1.0, 0.98), mat=m_soft)
    # Fluffy muzzle & bead eyes & nose
    add_sphere(root, (0.0, hy - 0.108, hz - 0.022), 0.046, (1.15, 0.85, 0.82), mat=m_soft)
    add_sphere(root, (0.0, hy - 0.144, hz - 0.012), 0.014, (1.2, 0.9, 0.85), mat=m_dark)
    add_sphere(root, (0.0, hy - 0.136, hz - 0.036), 0.011, (1.1, 0.8, 0.7), mat=m_acc)
    for side in (-1, 1):
        add_sphere(root, (side * 0.048, hy - 0.110, hz + 0.008), 0.018, (1.0, 0.7, 1.0), mat=m_dark)

    # Long drooping floppy ears
    for side in (-1, 1):
        add_capsule(root, (side * 0.106, hy + 0.01, hz + 0.03), (side * 0.140, hy + 0.015, hz - 0.112), 0.040, 0.056, m_soft)

    # Smooth curled fluffy tail over rump
    tail_bounce = lift * 0.4
    add_tube(root, [
        (0.0, 0.125, 0.155 + lift + tail_bounce, 0.032),
        (0.0, 0.175, 0.195 + lift + tail_bounce, 0.044),
        (0.0, 0.185, 0.250 + lift + tail_bounce, 0.052),
        (0.0, 0.150, 0.285 + lift + tail_bounce, 0.050),
        (0.0, 0.105, 0.270 + lift + tail_bounce, 0.034),
    ], mat=m_soft)
    add_sphere(root, (0.0, 0.115, 0.265 + lift + tail_bounce), 0.045, mat=m_soft)


def build_sola(root, mats):
    """Sola: tall dawn-flame fawn with slender legs, fluffy flame collar, large ears, branching antlers + flag."""
    m_main, m_soft, m_acc, m_dark = mats["main"], mats["soft"], mats["accent"], mats["dark"]

    # Four slender fawn legs with small hooves
    legs = [
        ((-0.068, -0.095, 0.27), (-0.088, -0.105, 0.015)),
        ((0.068, -0.095, 0.27), (0.088, -0.105, 0.015)),
        ((-0.062, 0.115, 0.28), (-0.082, 0.135, 0.015)),
        ((0.062, 0.115, 0.28), (0.082, 0.135, 0.015)),
    ]
    for p0, p1 in legs:
        add_capsule(root, p0, p1, 0.024, 0.015, m_main)
        add_cone_frustum(root, (p1[0], p1[1], 0.0), (p1[0], p1[1], 0.025), 0.020, 0.016, m_dark)

    # Slender torso & upright neck
    add_capsule(root, (0.0, -0.09, 0.295), (0.0, 0.115, 0.305), 0.080, 0.075, m_main)
    add_capsule(root, (0.0, -0.105, 0.31), (0.0, -0.115, 0.455), 0.056, 0.044, m_main)

    # Fluffy dawn-flame collar/mane around neck & shoulders
    for i in range(12):
        ang = 2 * math.pi * i / 12
        cx = math.sin(ang) * 0.085
        cy = -0.07 + math.cos(ang) * 0.095
        add_cone_frustum(root, (cx * 0.6, cy * 0.7 - 0.03, 0.34), (cx * 1.45, cy * 1.45 - 0.02, 0.39), 0.038, 0.008, m_soft, segs=10)
    add_sphere(root, (0.0, 0.02, 0.355), 0.072, (1.15, 1.35, 0.78), mat=m_soft)
    add_cone_frustum(root, (0.0, 0.16, 0.32), (0.0, 0.21, 0.38), 0.028, 0.008, m_soft, segs=12)

    # Fawn head & muzzle
    hy, hz = -0.125, 0.515
    add_sphere(root, (0.0, hy, hz), 0.098, (1.04, 1.08, 0.96), mat=m_main)
    add_sphere(root, (0.0, hy - 0.09, hz - 0.024), 0.045, (1.0, 1.15, 0.85), mat=m_soft)
    add_sphere(root, (0.0, hy - 0.132, hz - 0.012), 0.013, (1.1, 0.8, 0.8), mat=m_dark)
    for side in (-1, 1):
        add_sphere(root, (side * 0.050, hy - 0.082, hz + 0.006), 0.020, (1.0, 0.65, 1.1), mat=m_dark)

    # Large leaf-like fawn ears (sculpted ellipsoids)
    for side in (-1, 1):
        add_sphere(root, (side * 0.145, hy + 0.015, hz + 0.075), 0.068, (1.35, 0.42, 0.68), (0.15, side * -0.45, side * 0.18), mat=m_main)

    # Tall wide branching antlers up to Z=0.82
    for side in (-1, 1):
        add_tube(root, [
            (side * 0.042, hy + 0.005, hz + 0.08, 0.018),
            (side * 0.095, hy + 0.015, 0.68, 0.015),
            (side * 0.135, hy + 0.015, 0.77, 0.012),
            (side * 0.125, hy + 0.010, 0.82, 0.008),
        ], mat=m_soft)
        add_capsule(root, (side * 0.095, hy + 0.015, 0.68), (side * 0.065, hy - 0.02, 0.75), 0.012, 0.007, m_soft)
        add_capsule(root, (side * 0.115, hy + 0.015, 0.72), (side * 0.175, hy + 0.025, 0.76), 0.011, 0.007, m_soft)

    # Swallowtail pennant flag tied directly to upper (+X) antler tine
    add_capsule(root, (0.132, hy + 0.015, 0.765), (0.195, hy + 0.035, 0.735), 0.006, 0.006, m_acc)
    add_box(root, (0.205, hy + 0.038, 0.725), (0.11, 0.016, 0.052), (0.1, 0.30, -0.35), mat=m_acc, bevel_width=0.004)


def build_pomu(root, mats):
    """Pomu: round seated cloud-ram with billowing wool puffs, crescent horns, held dream-seed."""
    m_main, m_soft, m_acc, m_dark = mats["main"], mats["soft"], mats["accent"], mats["dark"]

    # Two small hooves tucked cleanly at base of cloud body
    for side in (-1, 1):
        add_sphere(root, (side * 0.092, -0.115, 0.030), 0.040, (0.95, 1.30, 0.80), mat=m_acc)

    # Plump seated cloud-wool lower body built from overlapping soft cloud spheres
    add_sphere(root, (0.0, 0.01, 0.21), 0.21, (1.06, 0.98, 1.02), mat=m_soft)
    for ang_deg in range(0, 360, 45):
        ang = math.radians(ang_deg)
        add_sphere(root, (math.cos(ang) * 0.145, math.sin(ang) * 0.13 + 0.01, 0.16), 0.088, mat=m_soft)
        add_sphere(root, (math.cos(ang + 0.35) * 0.13, math.sin(ang + 0.35) * 0.11 + 0.02, 0.28), 0.082, mat=m_soft)

    # Small fluffy wool tail at back
    add_sphere(root, (0.0, 0.21, 0.13), 0.068, mat=m_soft)

    # Huge fluffy wool head + cloud crown
    hz = 0.50
    add_sphere(root, (0.0, 0.0, hz), 0.175, (1.05, 1.0, 1.04), mat=m_soft)
    for dx, dy, dz, r in [
        (0.0, 0.0, 0.665, 0.082), (-0.085, 0.01, 0.64, 0.074), (0.085, 0.01, 0.64, 0.074),
        (-0.145, 0.01, 0.56, 0.068), (0.145, 0.01, 0.56, 0.068),
        (0.0, 0.13, 0.58, 0.085),
    ]:
        add_sphere(root, (dx, dy, dz), r, mat=m_soft)

    # Smooth oval face recess & eyes
    add_sphere(root, (0.0, -0.105, hz - 0.02), 0.108, (1.05, 0.65, 0.88), mat=m_main)
    for side in (-1, 1):
        add_sphere(root, (side * 0.048, -0.168, hz - 0.015), 0.018, (1.0, 0.65, 1.0), mat=m_dark)

    # Drooping sheep ears + upward crescent moon horns standing proud of wool puffs
    for side in (-1, 1):
        add_capsule(root, (side * 0.14, -0.02, hz - 0.02), (side * 0.215, 0.0, hz - 0.065), 0.028, 0.016, m_main)
        # Crescent horn curling up & inward on side of head
        add_tube(root, [
            (side * 0.165, -0.045, hz + 0.015, 0.022),
            (side * 0.238, -0.050, hz + 0.055, 0.034),
            (side * 0.235, -0.050, hz + 0.125, 0.024),
            (side * 0.185, -0.050, hz + 0.155, 0.008),
        ], mat=m_acc)

    # Short arms cradling glowing dream-seed at chest
    for side in (-1, 1):
        add_capsule(root, (side * 0.13, -0.08, 0.34), (side * 0.065, -0.19, 0.30), 0.035, 0.028, m_main)
    # 3-petal dream-seed
    add_sphere(root, (0.0, -0.21, 0.32), 0.044, (0.85, 0.75, 1.35), mat=m_acc)
    for side in (-1, 1):
        add_sphere(root, (side * 0.028, -0.205, 0.34), 0.030, (0.7, 0.65, 1.25), (0.0, side * 0.4, 0.0), mat=m_acc)


def build_selen(root, mats):
    """Selen: tall slender standing astronomer FOX with huge pointed ears, fluffy tail, monocle, tablet."""
    m_main, m_soft, m_acc, m_dark = mats["main"], mats["soft"], mats["accent"], mats["dark"]

    # Slender fox legs & paws
    for side in (-1, 1):
        add_capsule(root, (side * 0.048, 0.0, 0.20), (side * 0.046, -0.01, 0.020), 0.024, 0.017, m_main)
        add_sphere(root, (side * 0.046, -0.028, 0.015), 0.022, (0.9, 1.35, 0.65), mat=m_dark)

    # Slim torso & chest ruff
    add_capsule(root, (0.0, 0.0, 0.20), (0.0, -0.01, 0.39), 0.068, 0.052, m_main)
    add_sphere(root, (0.0, -0.042, 0.31), 0.055, (0.95, 0.72, 1.30), mat=m_soft)

    # Slender arms; right arm (-X in front) holds small stone constellation tablet
    add_capsule(root, (-0.065, -0.01, 0.37), (-0.095, -0.035, 0.22), 0.022, 0.016, m_main)
    add_capsule(root, (0.065, -0.01, 0.37), (0.092, -0.02, 0.22), 0.022, 0.016, m_main)
    add_box(root, (-0.098, -0.055, 0.20), (0.055, 0.018, 0.072), (0.0, 0.15, 0.35), mat=m_acc, bevel_width=0.005)

    # Pointed fox head + snout + cheek tufts + crescent forehead relief
    hz = 0.475
    add_sphere(root, (0.0, -0.01, hz), 0.088, (1.12, 1.0, 0.92), mat=m_main)
    add_cone_frustum(root, (0.0, -0.06, hz - 0.02), (0.0, -0.145, hz - 0.032), 0.052, 0.016, m_soft)
    add_sphere(root, (0.0, -0.148, hz - 0.028), 0.012, mat=m_dark)
    for side in (-1, 1):
        add_cone_frustum(root, (side * 0.075, -0.02, hz - 0.02), (side * 0.125, 0.0, hz - 0.035), 0.032, 0.008, m_main)
        add_sphere(root, (side * 0.045, -0.082, hz + 0.005), 0.016, (1.15, 0.65, 0.72), mat=m_dark)
    # Crescent mark flush on forehead
    add_torus_ring(root, (0.0, -0.076, hz + 0.032), 0.018, 0.004, (math.radians(58), 0.0, 0.0), mat=m_soft)

    # Floating celestial monocle over right eye (-X)
    add_torus_ring(root, (-0.056, -0.115, hz + 0.006), 0.032, 0.004, (math.radians(90), 0.0, 0.0), mat=m_acc)
    add_torus_ring(root, (-0.105, -0.112, hz + 0.012), 0.014, 0.003, (math.radians(90), 0.0, 0.0), mat=m_acc)

    # Very long tall pointed fox ears up to Z=0.80
    for side in (-1, 1):
        add_cone_frustum(root, (side * 0.055, 0.0, hz + 0.055), (side * 0.105, 0.01, 0.80), 0.054, 0.008, m_main, segs=18, scale_xy=(0.95, 0.65))
        add_cone_frustum(root, (side * 0.055, -0.012, hz + 0.065), (side * 0.100, 0.002, 0.76), 0.035, 0.005, m_soft, segs=14, scale_xy=(0.9, 0.4))

    # Huge sweeping fluffy fox tail curling out to left-back (-X, +Y)
    add_tube(root, [
        (0.0, 0.055, 0.18, 0.034),
        (-0.07, 0.135, 0.155, 0.070),
        (-0.155, 0.165, 0.215, 0.092),
        (-0.195, 0.145, 0.305, 0.082),
        (-0.165, 0.115, 0.385, 0.044),
        (-0.130, 0.095, 0.425, 0.012),
    ], mat=m_soft)


def build_tors(root, mats):
    """Tors: wide stout clockwork tortoise with domed angular back shell, gears, bells, rock horns, hammer."""
    m_main, m_soft, m_acc, m_dark = mats["main"], mats["soft"], mats["accent"], mats["dark"]

    # Wide pillar-like tortoise legs
    for side in (-1, 1):
        add_capsule(root, (side * 0.105, -0.02, 0.17), (side * 0.115, -0.025, 0.032), 0.060, 0.062, m_main)
        add_sphere(root, (side * 0.115, -0.045, 0.024), 0.060, (1.05, 1.25, 0.45), mat=m_main)
        for toe in (-0.03, 0.0, 0.03):
            add_sphere(root, (side * 0.115 + toe, -0.105, 0.016), 0.015, mat=m_soft)

    # Stout torso & front plastron
    add_sphere(root, (0.0, -0.02, 0.31), 0.17, (1.02, 0.92, 1.05), mat=m_main)
    add_sphere(root, (0.0, -0.09, 0.31), 0.128, (0.98, 0.60, 1.15), mat=m_soft)
    # Short pointed tortoise tail
    add_cone_frustum(root, (0.0, 0.14, 0.18), (0.0, 0.19, 0.12), 0.035, 0.008, m_main)

    # Arms + bronze hammer in right hand (-X)
    add_capsule(root, (-0.155, -0.04, 0.38), (-0.125, -0.16, 0.27), 0.045, 0.038, m_main)
    add_capsule(root, (0.155, -0.04, 0.38), (0.145, -0.14, 0.25), 0.045, 0.038, m_main)
    # Hammer handle & head
    add_capsule(root, (-0.15, -0.20, 0.22), (-0.075, -0.21, 0.37), 0.013, 0.013, m_acc)
    add_box(root, (-0.068, -0.215, 0.375), (0.095, 0.048, 0.052), (0.0, 0.45, 0.15), mat=m_acc, bevel_width=0.006)

    # Heavy flat-browed tortoise head + 2 chunky rock horns
    hz = 0.57
    add_sphere(root, (0.0, -0.06, hz), 0.125, (1.08, 1.02, 0.92), mat=m_main)
    add_sphere(root, (0.0, -0.14, hz - 0.02), 0.075, (1.12, 0.72, 0.65), mat=m_main)
    for side in (-1, 1):
        add_sphere(root, (side * 0.058, -0.172, hz + 0.012), 0.019, (1.2, 0.65, 0.75), mat=m_dark)
        # Rock horns on crown up to Z=0.74
        add_cone_frustum(root, (side * 0.072, -0.055, hz + 0.085), (side * 0.082, -0.05, 0.74), 0.042, 0.028, m_acc, segs=7)

    # Domed angular/faceted shell on back
    add_sphere(root, (0.0, 0.11, 0.38), 0.215, (1.06, 0.75, 1.12), mat=m_acc, segs=10, rings=7)
    # Shell rim collar
    add_torus_ring(root, (0.0, 0.06, 0.38), 0.215, 0.032, (math.radians(82), 0.0, 0.0), mat=m_soft, maj_segs=18)
    # Side clockwork gears & hanging bells attached cleanly to shell rim
    for side in (-1, 1):
        add_disc(root, (side * 0.232, 0.09, 0.38), 0.068, 0.024, (0.0, math.radians(90), 0.0), mat=m_soft, segs=14)
        add_capsule(root, (side * 0.195, 0.06, 0.27), (side * 0.205, 0.06, 0.22), 0.008, 0.008, m_acc)
        add_cone_frustum(root, (side * 0.205, 0.06, 0.225), (side * 0.205, 0.06, 0.170), 0.012, 0.028, m_soft, segs=12)


def build_wisp(root, mats):
    """Wisp: floating bell-shaped owl stone statue with belly lantern niche and dangling clapper bell."""
    m_main, m_soft, m_acc, m_dark = mats["main"], mats["soft"], mats["accent"], mats["dark"]

    # Floating offset: bottom clapper sits at Z=0.045, body from Z=0.16..0.55
    add_sphere(root, (0.0, 0.0, 0.35), 0.195, (1.02, 0.92, 1.06), mat=m_main)
    # Belly lantern niche (smooth dark recess + lantern bell inside)
    add_sphere(root, (0.0, -0.128, 0.265), 0.082, (0.95, 0.55, 1.08), mat=m_dark)
    add_capsule(root, (0.0, -0.155, 0.335), (0.0, -0.155, 0.305), 0.007, 0.007, m_acc)
    add_cone_frustum(root, (0.0, -0.155, 0.310), (0.0, -0.155, 0.235), 0.020, 0.034, m_soft, segs=12)

    # Tucked owl claws & hanging clapper bell under body
    for side in (-1, 1):
        add_sphere(root, (side * 0.065, -0.095, 0.175), 0.025, mat=m_acc)
    add_capsule(root, (0.0, 0.0, 0.16), (0.0, 0.0, 0.115), 0.010, 0.010, m_acc)
    add_cone_frustum(root, (0.0, 0.0, 0.12), (0.0, 0.0, 0.058), 0.018, 0.036, m_soft, segs=16)
    add_sphere(root, (0.0, 0.0, 0.052), 0.012, mat=m_acc)

    # Owl facial discs, eyes & tiny beak
    for side in (-1, 1):
        add_disc(root, (side * 0.060, -0.162, 0.425), 0.062, 0.022, (math.radians(78), side * -0.15, 0.0), mat=m_soft)
        add_sphere(root, (side * 0.058, -0.178, 0.425), 0.025, (1.0, 0.65, 1.0), mat=m_dark)
    add_cone_frustum(root, (0.0, -0.175, 0.415), (0.0, -0.21, 0.395), 0.020, 0.004, m_acc)

    # Wing-tuft ear horns on crown up to Z=0.62 & small flared side wings
    for side in (-1, 1):
        add_capsule(root, (side * 0.09, -0.02, 0.51), (side * 0.165, 0.0, 0.615), 0.032, 0.018, m_soft)
        add_capsule(root, (side * 0.11, 0.0, 0.50), (side * 0.185, 0.01, 0.575), 0.026, 0.014, m_soft)
        add_cone_frustum(root, (side * 0.17, 0.01, 0.33), (side * 0.255, 0.02, 0.38), 0.045, 0.015, m_soft, scale_xy=(0.8, 0.45))


def build_garland(root, mats):
    """Garland: moss mouse with huge cupped leaf ears, sprout on head, tail, wooden ladder on back."""
    m_main, m_soft, m_acc, m_dark = mats["main"], mats["soft"], mats["accent"], mats["dark"]

    # Mouse legs & feet
    for side in (-1, 1):
        add_capsule(root, (side * 0.052, 0.0, 0.14), (side * 0.055, -0.01, 0.024), 0.034, 0.024, m_main)
        add_sphere(root, (side * 0.055, -0.03, 0.018), 0.028, (0.95, 1.35, 0.6), mat=m_soft)

    # Chubby torso & short arms
    add_sphere(root, (0.0, 0.0, 0.22), 0.125, (1.02, 0.96, 1.10), mat=m_main)
    for side in (-1, 1):
        add_capsule(root, (side * 0.11, -0.02, 0.27), (side * 0.135, -0.03, 0.17), 0.028, 0.022, m_main)

    # Long curved mouse tail
    add_tube(root, [
        (0.0, 0.10, 0.13, 0.018),
        (0.08, 0.17, 0.10, 0.015),
        (0.18, 0.13, 0.12, 0.012),
        (0.22, 0.05, 0.20, 0.008),
    ], mat=m_soft)

    # Wooden ladder strapped on back (+X/+Y side)
    lx = 0.095
    for rail in (-0.036, 0.036):
        add_capsule(root, (lx + rail, 0.135, 0.07), (lx + rail, 0.125, 0.45), 0.010, 0.010, m_acc)
    for rz in (0.12, 0.19, 0.26, 0.33, 0.40):
        add_capsule(root, (lx - 0.036, 0.13, rz), (lx + 0.036, 0.13, rz), 0.007, 0.007, m_acc)

    # Round mouse head & snout & eyes
    hz = 0.42
    add_sphere(root, (0.0, -0.01, hz), 0.118, (1.06, 0.98, 0.94), mat=m_main)
    add_sphere(root, (0.0, -0.115, hz - 0.018), 0.036, (1.1, 0.85, 0.85), mat=m_soft)
    add_sphere(root, (0.0, -0.145, hz - 0.008), 0.012, mat=m_dark)
    for side in (-1, 1):
        add_sphere(root, (side * 0.052, -0.105, hz + 0.008), 0.020, (1.0, 0.65, 1.0), mat=m_dark)

    # Huge cupped leaf-shaped mouse ears
    for side in (-1, 1):
        add_disc(root, (side * 0.135, 0.0, hz + 0.13), 0.108, 0.026, (math.radians(78), 0.0, side * -0.22), mat=m_soft)

    # Twin sprout on top of head up to Z=0.72
    add_capsule(root, (0.0, -0.01, 0.53), (0.0, -0.01, 0.64), 0.008, 0.006, m_acc)
    for side in (-1, 1):
        add_sphere(root, (side * 0.032, -0.01, 0.675), 0.036, (0.65, 0.35, 1.25), (0.0, side * -0.55, 0.0), mat=m_soft)


def build_hearth(root, mats):
    """Hearth: round fluffy peach chick with head flame, flapping wings, and held bowl of dream-seeds."""
    m_main, m_soft, m_acc, m_dark = mats["main"], mats["soft"], mats["accent"], mats["dark"]

    # Thin bird legs & 3-toed feet
    for side in (-1, 1):
        add_capsule(root, (side * 0.052, 0.0, 0.09), (side * 0.052, 0.0, 0.015), 0.013, 0.011, m_acc)
        for toe in (-0.35, 0.0, 0.35):
            add_capsule(root, (side * 0.052, 0.0, 0.012), (side * 0.052 + math.sin(toe) * 0.04, -0.045, 0.010), 0.008, 0.006, m_acc)

    # Very round fluffy body & tail tuft & wings
    add_sphere(root, (0.0, 0.0, 0.225), 0.155, (1.04, 1.0, 0.96), mat=m_soft)
    add_sphere(root, (0.0, 0.16, 0.185), 0.052, mat=m_soft)
    for side in (-1, 1):
        # Outer scalloped wing
        add_sphere(root, (side * 0.175, 0.02, 0.24), 0.056, (1.25, 0.55, 0.85), (0.0, side * 0.3, 0.0), mat=m_main)
        # Front wing-arms holding bowl
        add_capsule(root, (side * 0.115, -0.07, 0.28), (side * 0.065, -0.17, 0.27), 0.032, 0.026, m_main)

    # Held tray/bowl with 3 little dream-seed gems
    add_sphere(root, (0.0, -0.18, 0.28), 0.065, (1.25, 0.85, 0.45), mat=m_acc)
    for dx, dz in ((-0.022, 0.305), (0.0, 0.318), (0.022, 0.305)):
        add_sphere(root, (dx, -0.185, dz), 0.018, (0.85, 0.85, 1.25), mat=m_soft)

    # Big fluffy chick head + beak + eyes
    hz = 0.455
    add_sphere(root, (0.0, -0.01, hz), 0.135, (1.08, 1.0, 0.96), mat=m_soft)
    add_cone_frustum(root, (0.0, -0.135, hz - 0.015), (0.0, -0.175, hz - 0.02), 0.024, 0.005, m_acc)
    for side in (-1, 1):
        add_sphere(root, (side * 0.052, -0.125, hz + 0.012), 0.020, (1.0, 0.65, 1.0), mat=m_dark)

    # Sculpted curved flame crest on top of head up to Z=0.70
    add_tube(root, [
        (0.0, -0.01, 0.575, 0.040),
        (0.0, -0.01, 0.615, 0.044),
        (0.015, 0.0, 0.665, 0.022),
        (0.032, 0.01, 0.70, 0.005),
    ], mat=m_main)


def build_archive(root, mats):
    """Archive: flying squirrel with cape-like gliding patagium, twig antlers, round tail, dream stone."""
    m_main, m_soft, m_acc, m_dark = mats["main"], mats["soft"], mats["accent"], mats["dark"]

    # Legs & paws
    for side in (-1, 1):
        add_capsule(root, (side * 0.056, 0.0, 0.16), (side * 0.062, -0.015, 0.022), 0.036, 0.022, m_main)
        add_sphere(root, (side * 0.062, -0.035, 0.016), 0.024, (0.95, 1.35, 0.6), mat=m_dark)

    # Torso & fluffy round squirrel tail
    add_capsule(root, (0.0, 0.0, 0.16), (0.0, -0.01, 0.37), 0.095, 0.072, m_main)
    add_sphere(root, (0.0, 0.155, 0.175), 0.088, (0.95, 1.05, 1.12), mat=m_soft)

    # Cloak-like gliding membrane (patagium) flared out to both sides
    for side in (-1, 1):
        add_cone_frustum(root, (side * 0.055, 0.02, 0.37), (side * 0.215, 0.045, 0.14), 0.058, 0.115, m_acc, segs=14, scale_xy=(0.85, 0.32))

    # Arms hugging faceted dream-record crystal slab
    for side in (-1, 1):
        add_capsule(root, (side * 0.085, -0.04, 0.32), (side * 0.048, -0.14, 0.26), 0.024, 0.020, m_main)
    add_sphere(root, (0.0, -0.145, 0.275), 0.056, (0.85, 0.55, 1.25), mat=m_soft, segs=8, rings=5)

    # Round squirrel head & ears & eyes
    hz = 0.465
    add_sphere(root, (0.0, -0.01, hz), 0.118, (1.06, 1.0, 0.96), mat=m_main)
    add_sphere(root, (0.0, -0.115, hz - 0.02), 0.032, (1.1, 0.8, 0.8), mat=m_soft)
    add_sphere(root, (0.0, -0.142, hz - 0.012), 0.011, mat=m_dark)
    for side in (-1, 1):
        add_sphere(root, (side * 0.054, -0.108, hz + 0.008), 0.022, (1.0, 0.65, 1.0), mat=m_dark)
        add_sphere(root, (side * 0.105, 0.0, hz + 0.082), 0.044, (0.95, 0.55, 1.15), (0.0, side * -0.25, 0.0), mat=m_main)

    # Forked twig antlers rising up to Z=0.72
    for side in (-1, 1):
        add_capsule(root, (side * 0.048, -0.01, 0.565), (side * 0.085, 0.0, 0.72), 0.010, 0.005, m_acc)
        add_capsule(root, (side * 0.070, 0.0, 0.65), (side * 0.045, -0.015, 0.705), 0.007, 0.004, m_acc)


def build_anvil(root, mats):
    """Anvil: stocky armored pangolin with layered back scales, thick tail, stone ears, wooden tongs."""
    m_main, m_soft, m_acc, m_dark = mats["main"], mats["soft"], mats["accent"], mats["dark"]

    # Sturdy legs
    for side in (-1, 1):
        add_capsule(root, (side * 0.075, -0.01, 0.17), (side * 0.078, -0.015, 0.032), 0.048, 0.044, m_main)
        add_sphere(root, (side * 0.078, -0.038, 0.022), 0.045, (1.0, 1.25, 0.55), mat=m_main)

    # Stout pear-shaped torso & head merged
    add_sphere(root, (0.0, -0.01, 0.29), 0.145, (1.04, 0.96, 1.16), mat=m_soft)
    add_sphere(root, (0.0, -0.03, 0.515), 0.118, (1.02, 1.04, 1.02), mat=m_soft)
    # Pangolin snout & eyes
    add_sphere(root, (0.0, -0.135, 0.49), 0.048, (1.1, 0.95, 0.78), mat=m_soft)
    add_sphere(root, (0.0, -0.172, 0.495), 0.013, mat=m_dark)
    for side in (-1, 1):
        add_sphere(root, (side * 0.052, -0.125, 0.525), 0.018, (1.0, 0.65, 0.9), mat=m_dark)
        # Round stone ears on top corners
        add_sphere(root, (side * 0.092, -0.01, 0.625), 0.036, (0.95, 0.62, 0.95), mat=m_acc)

    # Armored scale mantle covering top of head, back, shoulders & thick downward tail
    add_sphere(root, (0.0, 0.035, 0.565), 0.118, (1.05, 0.92, 0.98), mat=m_acc, segs=9, rings=6)
    add_sphere(root, (0.0, 0.068, 0.36), 0.155, (1.08, 0.78, 1.25), mat=m_acc, segs=10, rings=7)
    add_cone_frustum(root, (0.0, 0.11, 0.25), (0.0, 0.195, 0.075), 0.105, 0.025, m_acc, segs=8, scale_xy=(0.95, 0.65))

    # Arms holding long wooden tongs across belly
    for side in (-1, 1):
        add_capsule(root, (side * 0.12, -0.03, 0.38), (side * 0.08, -0.14, 0.27), 0.034, 0.028, m_main)
    add_capsule(root, (-0.145, -0.175, 0.225), (0.075, -0.175, 0.335), 0.010, 0.012, m_acc)
    add_capsule(root, (-0.135, -0.165, 0.245), (0.075, -0.175, 0.335), 0.010, 0.012, m_acc)


def build_shore(root, mats):
    """Shore: frog with wide wavy lotus-leaf hat, plump belly, water-drop rod."""
    m_main, m_soft, m_acc, m_dark = mats["main"], mats["soft"], mats["accent"], mats["dark"]

    # Frog legs & webbed feet
    for side in (-1, 1):
        add_capsule(root, (side * 0.068, 0.0, 0.15), (side * 0.072, -0.01, 0.025), 0.036, 0.022, m_main)
        add_sphere(root, (side * 0.075, -0.042, 0.015), 0.035, (1.05, 1.35, 0.45), mat=m_main)

    # Plump round belly & tiny bump tail & arms
    add_sphere(root, (0.0, 0.0, 0.245), 0.135, (1.04, 0.98, 1.05), mat=m_main)
    add_sphere(root, (0.0, -0.06, 0.23), 0.105, (0.98, 0.72, 1.02), mat=m_soft)
    add_sphere(root, (0.0, 0.14, 0.18), 0.028, mat=m_main)
    for side in (-1, 1):
        add_capsule(root, (side * 0.12, -0.02, 0.31), (side * 0.135, -0.06, 0.19), 0.026, 0.022, m_main)

    # Wide frog head with bulging eye domes
    hz = 0.44
    add_sphere(root, (0.0, -0.01, hz), 0.122, (1.16, 1.0, 0.85), mat=m_main)
    for side in (-1, 1):
        add_sphere(root, (side * 0.078, -0.088, hz + 0.045), 0.042, mat=m_main)
        add_sphere(root, (side * 0.078, -0.118, hz + 0.045), 0.024, (1.0, 0.65, 1.0), mat=m_dark)

    # Wide lotus-leaf hat on top (up to Z=0.69)
    add_disc(root, (0.0, 0.0, 0.585), 0.255, 0.022, (math.radians(-6), math.radians(-5), 0.0), mat=m_soft, segs=28)
    add_sphere(root, (0.0, 0.01, 0.61), 0.125, (1.45, 1.35, 0.42), mat=m_soft)

    # Short wooden rod + dangling teardrop water droplet on right (-X in front)
    add_capsule(root, (0.06, -0.09, 0.34), (-0.18, -0.125, 0.195), 0.012, 0.014, m_acc)
    add_cone_frustum(root, (-0.18, -0.125, 0.105), (-0.18, -0.125, 0.185), 0.038, 0.008, m_soft)
    add_sphere(root, (-0.18, -0.125, 0.105), 0.038, mat=m_soft)


def build_drifter(root, mats):
    """Drifter: snail with tall eyestalks, giant spiral shell backpack, hanging lantern & scroll."""
    m_main, m_soft, m_acc, m_dark = mats["main"], mats["soft"], mats["accent"], mats["dark"]

    # Legs & feet
    for side in (-1, 1):
        add_capsule(root, (side * 0.055, -0.04, 0.16), (side * 0.058, -0.045, 0.024), 0.028, 0.022, m_main)
        add_sphere(root, (side * 0.058, -0.065, 0.016), 0.026, (0.95, 1.35, 0.55), mat=m_main)

    # Slim snail torso & arms & small tail peeking below shell
    add_capsule(root, (0.0, -0.04, 0.17), (0.0, -0.05, 0.37), 0.072, 0.055, m_main)
    add_cone_frustum(root, (0.0, 0.04, 0.17), (0.0, 0.14, 0.13), 0.038, 0.010, m_soft)
    for side in (-1, 1):
        add_capsule(root, (side * 0.07, -0.04, 0.34), (side * 0.11, -0.07, 0.20), 0.022, 0.018, m_main)

    # Snail head + tall eyestalks up to Z=0.70
    hz = 0.445
    add_sphere(root, (0.0, -0.06, hz), 0.088, (1.06, 0.98, 0.92), mat=m_main)
    for side in (-1, 1):
        add_sphere(root, (side * 0.042, -0.132, hz + 0.005), 0.018, (1.0, 0.65, 1.0), mat=m_dark)
        add_capsule(root, (side * 0.045, -0.06, hz + 0.06), (side * 0.078, -0.06, 0.655), 0.016, 0.013, m_main)
        add_sphere(root, (side * 0.080, -0.06, 0.672), 0.032, mat=m_soft)
        add_sphere(root, (side * 0.080, -0.088, 0.672), 0.016, (1.0, 0.65, 1.0), mat=m_dark)

    # Giant spiral backpack shell behind body
    add_sphere(root, (0.0, 0.13, 0.365), 0.21, (1.08, 0.88, 1.06), mat=m_acc)
    # Coiled whorl relief on back & sides
    add_torus_ring(root, (0.0, 0.23, 0.365), 0.125, 0.042, (math.radians(90), 0.0, 0.0), mat=m_soft)
    add_sphere(root, (0.0, 0.28, 0.365), 0.065, (1.0, 0.6, 1.0), mat=m_acc)

    # Rolled map scroll & hanging star lanterns attached to shell sides
    add_capsule(root, (0.145, 0.10, 0.44), (0.215, 0.13, 0.56), 0.034, 0.034, m_soft)
    for side in (-1, 1):
        add_capsule(root, (side * 0.202, 0.11, 0.365), (side * 0.218, 0.10, 0.28), 0.007, 0.007, m_acc)
        add_cone_frustum(root, (side * 0.218, 0.10, 0.28), (side * 0.218, 0.10, 0.22), 0.022, 0.030, m_soft, segs=8)


def build_little_a(root, mats):
    """Little Sprite A: round seed-like dormouse ball with twin sprout on top."""
    m_main, m_soft, m_acc, m_dark = mats["main"], mats["soft"], mats["accent"], mats["dark"]

    # Tiny stubby legs
    for side in (-1, 1):
        add_capsule(root, (side * 0.062, -0.02, 0.08), (side * 0.062, -0.02, 0.016), 0.024, 0.020, m_acc)

    # Big round seed-ball body/head
    add_sphere(root, (0.0, 0.0, 0.245), 0.195, (1.05, 1.0, 1.02), mat=m_main)
    # Tucked paws & tiny round tail
    for side in (-1, 1):
        add_capsule(root, (side * 0.11, -0.14, 0.21), (side * 0.048, -0.185, 0.22), 0.024, 0.020, m_soft)
        add_sphere(root, (side * 0.065, -0.175, 0.275), 0.020, (1.0, 0.65, 0.9), mat=m_dark)
    add_sphere(root, (0.0, 0.195, 0.135), 0.026, mat=m_soft)
    add_sphere(root, (0.0, -0.195, 0.255), 0.012, mat=m_dark)

    # Round dormouse ears
    for side in (-1, 1):
        add_disc(root, (side * 0.145, -0.02, 0.39), 0.056, 0.022, (math.radians(80), 0.0, side * -0.25), mat=m_soft)

    # Twin-leaf sprout on top up to Z=0.56
    add_capsule(root, (0.0, 0.0, 0.44), (0.0, 0.0, 0.51), 0.007, 0.005, m_acc)
    for side in (-1, 1):
        add_sphere(root, (side * 0.036, 0.0, 0.535), 0.036, (1.15, 0.35, 0.65), (0.0, side * -0.4, 0.0), mat=m_soft)


def build_little_b(root, mats):
    """Little Sprite B: floating water-droplet jellyfish with ruffled top fin-ears and wavy tentacles."""
    m_main, m_soft, m_acc, m_dark = mats["main"], mats["soft"], mats["accent"], mats["dark"]

    # Floating slightly above Z=0 (tentacle tips at Z=0.045)
    add_sphere(root, (0.0, 0.0, 0.395), 0.165, (1.08, 1.0, 0.92), mat=m_soft)
    for side in (-1, 1):
        add_sphere(root, (side * 0.052, -0.155, 0.365), 0.018, (1.0, 0.65, 1.0), mat=m_dark)
        # Ruffled fin-ears on top of dome up to Z=0.58
        add_sphere(root, (side * 0.115, 0.0, 0.535), 0.042, (0.85, 0.45, 1.15), (0.0, side * 0.35, 0.0), mat=m_main)
        # Short stubby arms
        add_capsule(root, (side * 0.075, -0.01, 0.25), (side * 0.125, -0.02, 0.18), 0.026, 0.020, m_main)

    # Bell stem
    add_capsule(root, (0.0, 0.0, 0.30), (0.0, 0.0, 0.16), 0.078, 0.068, m_main)

    # Ring of wavy short tentacles
    for i in range(8):
        ang = 2 * math.pi * i / 8
        rx, ry = math.cos(ang), math.sin(ang)
        add_tube(root, [
            (rx * 0.055, ry * 0.055, 0.175, 0.022),
            (rx * 0.095, ry * 0.095, 0.12, 0.024),
            (rx * 0.125, ry * 0.125, 0.065, 0.015),
        ], mat=m_soft)
        add_sphere(root, (rx * 0.125, ry * 0.125, 0.052), 0.012, mat=m_acc)


BUILDERS = {
    "player": build_player,
    "demi": build_demi,
    "sola": build_sola,
    "pomu": build_pomu,
    "selen": build_selen,
    "tors": build_tors,
    "wisp": build_wisp,
    "garland": build_garland,
    "hearth": build_hearth,
    "archive": build_archive,
    "anvil": build_anvil,
    "shore": build_shore,
    "drifter": build_drifter,
    "little-a": build_little_a,
    "little-b": build_little_b,
}


# ---------------------------------------------------------------------------
# Rendering, RGBA -> #00FF00 compositing, and Pixel Measurement
# ---------------------------------------------------------------------------

def render_pass(scene, filepath):
    scene.render.filepath = filepath
    bpy.ops.render.render(write_still=True)
    img = bpy.data.images.load(filepath, check_existing=False)
    img.colorspace_settings.name = "Non-Color"
    buf = np.empty(IMG_W * IMG_H * 4, dtype=np.float32)
    img.pixels.foreach_get(buf)
    bpy.data.images.remove(img)
    # Blender stores rows bottom-to-top; flip to top-to-bottom
    return buf.reshape(IMG_H, IMG_W, 4)[::-1].copy()


def measure_columns(alpha, col_centers_x):
    """Measures each column's character bounding box, width, height, foot baseline, and anchor_x."""
    n = len(col_centers_x)
    bounds_x = [0]
    for i in range(n - 1):
        mid = int(round((col_centers_x[i] + col_centers_x[i + 1]) * 0.5))
        bounds_x.append(mid)
    bounds_x.append(IMG_W)

    solid = alpha > 0.4
    results = []
    for i in range(n):
        cx0, cx1 = bounds_x[i], bounds_x[i + 1]
        sub = solid[:, cx0:cx1]
        ys, xs = np.nonzero(sub)
        if len(ys) == 0:
            results.append({"cell_bounds": [cx0, 0, cx0, 0], "width_px": 0, "height_px": 0, "foot_y_from_top": 0, "anchor_x": cx0})
            continue
        x0 = int(xs.min()) + cx0
        x1 = int(xs.max()) + cx0 + 1
        y0 = int(ys.min())
        y1 = int(ys.max()) + 1
        foot_rows = ys >= ys.max() - max(2, round((ys.max() - ys.min()) * 0.04))
        anchor_x = float((xs[foot_rows].min() + xs[foot_rows].max()) * 0.5 + cx0)
        results.append({
            "cell_bounds": [x0, y0, x1, y1],
            "width_px": x1 - x0,
            "height_px": y1 - y0,
            "foot_y_from_top": y1 - 1,
            "foot_y_from_bottom": IMG_H - y1,
            "anchor_x": round(anchor_x, 1),
        })
    return results


def save_rgba_over_green(path, chars_rgba, rings_rgba):
    """Composites subtle ground rings + clay characters onto exact #00FF00 RGB(0, 255, 0)."""
    green = np.zeros((IMG_H, IMG_W, 3), dtype=np.float32)
    green[:, :, 1] = 1.0

    # First composite rings softly (26% opacity) over #00FF00
    r_a = rings_rgba[:, :, 3:4] * 0.26
    bg = rings_rgba[:, :, :3] * r_a + green * (1.0 - r_a)

    # Then composite opaque/anti-aliased clay characters over bg
    c_a = chars_rgba[:, :, 3:4]
    out_rgb = chars_rgba[:, :, :3] * c_a + bg * (1.0 - c_a)
    u8 = np.clip(np.rint(out_rgb * 255.0), 0, 255).astype(np.uint8)

    # Save via Blender image (bottom-to-top) with Standard colorspace
    out_rgba = np.ones((IMG_H, IMG_W, 4), dtype=np.float32)
    out_rgba[:, :, :3] = u8[::-1].astype(np.float32) / 255.0
    img = bpy.data.images.new("Out", IMG_W, IMG_H, alpha=False)
    img.colorspace_settings.name = "sRGB"
    img.pixels.foreach_set(out_rgba.ravel())
    img.filepath_raw = path
    img.file_format = "PNG"
    img.save()
    bpy.data.images.remove(img)


def clear_characters_and_rings():
    for obj in list(bpy.data.objects):
        if obj.type not in ("CAMERA", "LIGHT"):
            bpy.data.objects.remove(obj, do_unlink=True)
    for mesh in list(bpy.data.meshes):
        if mesh.users == 0:
            bpy.data.meshes.remove(mesh)


def world_x_to_px(wx):
    return IMG_W * 0.5 + wx * PIXELS_PER_UNIT


def render_sheet(scene, mats, name, cols_spec, out_path, tmp_dir):
    """Builds all columns in one scene, renders chars + rings cleanly, composites onto #00FF00, returns measurements."""
    clear_characters_and_rings()
    builder = BUILDERS[name]
    ring_r = RING_RADIUS[name]

    rings = []
    char_objs = []
    for col_x, rot_z, step in cols_spec:
        root = make_root(f"{name}_{col_x:.2f}", col_x, rot_z)
        if step is None:
            builder(root, mats)
        else:
            builder(root, mats, step=step)
        char_objs.append(root)
        for ch in root.children_recursive:
            char_objs.append(ch)
        rings.append(add_ground_ellipse(col_x, ring_r, mats["ring"]))

    # Pass 1: characters only (hide rings)
    for r in rings:
        r.hide_render = True
    chars_rgba = render_pass(scene, os.path.join(tmp_dir, "_chars.png"))

    # Pass 2: rings only (hide characters)
    for r in rings:
        r.hide_render = False
    for c in char_objs:
        c.hide_render = True
    rings_rgba = render_pass(scene, os.path.join(tmp_dir, "_rings.png"))

    save_rgba_over_green(out_path, chars_rgba, rings_rgba)

    col_centers_px = [world_x_to_px(c[0]) for c in cols_spec]
    return measure_columns(chars_rgba[:, :, 3], col_centers_px)


def main():
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    extra_only = "--extra-only" in args
    only = {a for a in args if a != "--extra-only"}

    scene = setup_scene()
    mats = make_materials()

    # Exact pixel Y where world (0, 0, 0) projects on screen
    origin_y_from_top = IMG_H * 0.5 + TARGET_Z * math.cos(VIEW_TILT) * PIXELS_PER_UNIT

    guides_path = os.path.join(HERE, "guides.json")
    manifest = json.load(open(guides_path, "r", encoding="utf-8")) if os.path.exists(guides_path) and (only or extra_only) else {
        "image_size": [IMG_W, IMG_H],
        "camera": {
            "projection": "ORTHO",
            "tilt_deg": VIEW_TILT_DEG,
            "azimuth_deg": 45.0,
            "ortho_scale": ORTHO_SCALE,
            "pixels_per_unit": round(PIXELS_PER_UNIT, 4),
            "ground_origin_y_from_top": round(origin_y_from_top, 2),
            "ground_origin_y_from_bottom": round(IMG_H - origin_y_from_top, 2),
        },
        "lighting": {
            "sun_direction_threejs": [-3.2, 5.6, 5.3],
            "key_direction_blender": [round(v, 4) for v in KEY_DIR_BLENDER],
            "fill_type": "soft_lavender_sky",
            "rim_light": False,
        },
        "characters": {},
        "walks": {},
    }

    with tempfile.TemporaryDirectory() as tmp_dir:
        # 1. 15 turnaround guide sheets (front, front-left 3/4, back)
        if not extra_only:
            for name in WORLD:
                if only and name not in only:
                    continue
                out_file = f"{name}-guide.png"
                out_path = os.path.join(HERE, out_file)
                cols = [
                    (COL_X_3[0], ANGLE_FRONT, None),
                    (COL_X_3[1], ANGLE_THREE_QUARTER, None),
                    (COL_X_3[2], ANGLE_BACK, None),
                ]
                meas = render_sheet(scene, mats, name, cols, out_path, tmp_dir)
                baseline_y = max(m["foot_y_from_top"] for m in meas)
                prev = manifest["characters"].get(name, {})
                prev_views = prev.get("views", {})
                entry = {
                    "sprite_key": KEYS[name],
                    "world_height": WORLD[name],
                    "guide": out_file,
                    "baseline_y_from_top": baseline_y,
                    "baseline_y_from_bottom": IMG_H - baseline_y,
                    "ground_origin_y_from_top": round(origin_y_from_top, 2),
                    "views": {
                        "front": meas[0],
                        "three_quarter": meas[1],
                        "back": meas[2],
                    },
                }
                if "extra_guide" in prev:
                    entry["extra_guide"] = prev["extra_guide"]
                for extra_v in ("side90", "back34"):
                    if extra_v in prev_views:
                        entry["views"][extra_v] = prev_views[extra_v]
                manifest["characters"][name] = entry
                print(f"[guide] {name}: front={meas[0]['width_px']}x{meas[0]['height_px']} "
                      f"3/4={meas[1]['width_px']}x{meas[1]['height_px']} "
                      f"back={meas[2]['width_px']}x{meas[2]['height_px']} baseline={baseline_y}")

        # 1b. 15 2-view extra guide sheets (pure side-left -90 deg, back-left 3/4 -135 deg)
        for name in WORLD:
            if only and name not in only:
                continue
            if name not in manifest["characters"]:
                raise KeyError(f"'{name}' missing from {guides_path}; run without --extra-only first")
            out_file = f"{name}-guide-extra.png"
            out_path = os.path.join(HERE, out_file)
            cols = [
                (COL_X_2[0], ANGLE_SIDE90, None),
                (COL_X_2[1], ANGLE_BACK34, None),
            ]
            meas = render_sheet(scene, mats, name, cols, out_path, tmp_dir)
            manifest["characters"][name]["extra_guide"] = out_file
            manifest["characters"][name]["views"]["side90"] = meas[0]
            manifest["characters"][name]["views"]["back34"] = meas[1]
            print(f"[extra] {name}: side90={meas[0]['width_px']}x{meas[0]['height_px']} "
                  f"back34={meas[1]['width_px']}x{meas[1]['height_px']}")

        # 2. Walk-guide strips for player and demi (4 frames: contact-L, passing, contact-R, passing)
        walk_poses = {
            "player": [
                (0.75, 0.0),   # Frame 1: contact-L (left leg forward, right back)
                (0.0, 0.028),  # Frame 2: passing (body lifted)
                (-0.75, 0.0),  # Frame 3: contact-R (right leg forward, left back)
                (0.0, 0.022),  # Frame 4: passing (body lifted)
            ],
            "demi": [
                (0.85, -0.85, 0.0, 0),     # Frame 1: FL + HR forward
                (0.0, 0.0, 0.018, 1),      # Frame 2: passing (FL+HR gathered/lifted)
                (-0.85, 0.85, 0.0, 0),     # Frame 3: FR + HL forward
                (0.0, 0.0, 0.018, -1),     # Frame 4: passing (FR+HL gathered/lifted)
            ],
        }
        walk_views = [
            ("side90", ANGLE_SIDE90),
            ("back34", ANGLE_BACK34),
        ] if extra_only else [
            ("front", ANGLE_FRONT),
            ("side", ANGLE_THREE_QUARTER),
            ("side90", ANGLE_SIDE90),
            ("back34", ANGLE_BACK34),
            ("back", ANGLE_BACK),
        ]
        for name in ("player", "demi"):
            if only and name not in only and f"{name}-walk" not in only:
                continue
            manifest["walks"].setdefault(name, {})
            poses = walk_poses[name]
            for vname, ang in walk_views:
                out_file = f"{name}-walk-{vname}.png"
                out_path = os.path.join(HERE, out_file)
                cols = [(COL_X_4[i], ang, poses[i]) for i in range(4)]
                meas = render_sheet(scene, mats, name, cols, out_path, tmp_dir)
                baseline_y = max(m["foot_y_from_top"] for m in meas)
                manifest["walks"][name][vname] = {
                    "guide": out_file,
                    "baseline_y_from_top": baseline_y,
                    "baseline_y_from_bottom": IMG_H - baseline_y,
                    "ground_origin_y_from_top": round(origin_y_from_top, 2),
                    "frames": meas,
                }
                print(f"[walk]  {name}-{vname}: heights={[m['height_px'] for m in meas]} baseline={baseline_y}")

    with open(guides_path, "w", encoding="utf-8", newline="\n") as f:
        json.dump(manifest, f, indent=2)
        f.write("\n")


if __name__ == "__main__":
    main()
