import bpy
import bmesh
import math
import json
import struct
import os
import sys
from mathutils import Vector, Matrix, Euler

WORKSPACE = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))
SOURCE_DIR = f"{WORKSPACE}/assets/source/characters"
PREVIEW_DIR = f"{WORKSPACE}/assets/source/previews/characters"
EXPORT_DIR = f"{WORKSPACE}/client/public/assets/abraxas/characters"

for d in [SOURCE_DIR, PREVIEW_DIR, EXPORT_DIR]:
    os.makedirs(d, exist_ok=True)


def srgb_to_linear(c: float) -> float:
    if c <= 0.04045:
        return c / 12.92
    return ((c + 0.055) / 1.055) ** 2.4


def linear_to_srgb(c: float) -> float:
    c = max(0.0, min(1.0, c))
    if c <= 0.0031308:
        return c * 12.92
    return 1.055 * (c ** (1.0 / 2.4)) - 0.055


def hex_to_linear_rgba(hex_str: str, alpha: float = 1.0):
    h = hex_str.lstrip("#")
    r = srgb_to_linear(int(h[0:2], 16) / 255.0)
    g = srgb_to_linear(int(h[2:4], 16) / 255.0)
    b = srgb_to_linear(int(h[4:6], 16) / 255.0)
    return (r, g, b, alpha)


def hex_to_srgb_255(hex_str: str):
    h = hex_str.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))


# Canon colours: docs/design/cosmic-overhaul-canon.md 2.2. No skin tones (the old warm_body is gone).
PALETTE = {
    # Shared
    "night": "#241E38",
    "starlight": "#FFF6D6",
    "eye_dark": "#2A2140",
    "wood": "#9B7355",
    "steel": "#8A8F96",
    "cream": "#FFF8EC",
    # player: egg-borne hatchling spirit
    "pearl": "#FAF5EE",
    "pearl_shade": "#DFD8F2",
    "crack_gold": "#F3D9A4",
    "nebula": "#C9B8F5",
    "hatchling": "#EDE6F7",
    # char-a Sola, dawn-flame fawn deity
    "a": "#FF7A59",
    "a_mane": "#FFB86B",
    "a_cream": "#FFF0DC",
    "antler": "#F6E3C2",
    "hoof": "#6B3F35",
    "a_nose": "#5A3340",
    # char-b Pomu, cloud-hearth ram
    "b": "#FFB020",
    "wool": "#FFF4E0",
    "b_face": "#6B4A3A",
    "b_horn": "#EFA23C",
    "b_hoof": "#4A3226",
    "seed": "#FF9F1C",
    "sprout": "#7FA05A",
    # char-c Selen, astronomer owl
    "c": "#8E6BFF",
    "c_wing": "#3D3278",
    "c_disc": "#EDE6FA",
    "c_belly": "#D4C6FA",
    "c_bag": "#5B4A99",
    "lens": "#BDEBF5",
    "beak": "#F3D9A4",
    "talon": "#E8C98A",
    # char-d Tors, clockwork tortoise
    "d": "#14B8A6",
    "d_deep": "#0F8C7E",
    "bronze": "#7A8B99",
    "plastron": "#CDEBD9",
    "d_hammer": "#5C6B78",
    "d_handle": "#6B4E3A",
    # sanctum spirits
    "wisp": "#6E8EF5",
    "wisp_light": "#E8EEFF",
    "wisp_foot": "#4A5FA8",
    "moss": "#6DAA4B",
    "moss_leaf": "#8CC46A",
    "moss_belly": "#B5D69A",
    "peach": "#E889A8",
    "peach_cloud": "#FFF4E0",
    "archive": "#43568C",
    "archive_tail": "#6A7DB5",
    "slate": "#2E3A63",
    "ore": "#5D6270",
    "ore_ear": "#7A8090",
    "ore_vein": "#A8B0BC",
    "shore": "#6D8C62",
    "shore_belly": "#C9D8B0",
    "lotus": "#4F7A45",
    "lotus_cup": "#79A86A",
    "drifter": "#8E4A64",
    "drifter_shell": "#D8C39A",
    "drifter_tip": "#F2D4DC",
    "seedling": "#8FA89B",
    "seedling_belly": "#C5D3CB",
    "sprout_leaf": "#9CC47E",
    "mist": "#7FA0C2",
    "mist_ear": "#A9C3DE",
    "mist_belly": "#C8D8EA",
}


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0
    scene.render.fps = 24
    scene.render.fps_base = 1.0
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"


def finish_part_mesh(bm, name: str, color_hex: str, weight_map: dict, smooth: bool = True):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    for poly in mesh.polygons:
        poly.use_smooth = smooth

    col_attr = mesh.color_attributes.new(name="COLOR_0", type="FLOAT_COLOR", domain="CORNER")
    rgba = hex_to_linear_rgba(color_hex, 1.0)
    for i in range(len(col_attr.data)):
        col_attr.data[i].color = rgba
    mesh.color_attributes.active_color = col_attr
    mesh.color_attributes.render_color_index = 0

    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)

    for bone_name, w in weight_map.items():
        vg = obj.vertex_groups.new(name=bone_name)
        vg.add(list(range(len(mesh.vertices))), w, "REPLACE")

    return obj


def make_ellipsoid(rx, ry, rz, center, u_seg=16, v_seg=10, taper_top=0.0, bulge_bottom=0.0, flatten_bottom=0.0, tilt_euler=(0.0, 0.0, 0.0)):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=u_seg, v_segments=v_seg, radius=1.0)
    rot_mat = Euler(tilt_euler, "XYZ").to_matrix().to_4x4()
    for v in bm.verts:
        z_norm = v.co.z
        scale_xy = 1.0 - taper_top * z_norm
        if bulge_bottom != 0.0 and z_norm < 0.25:
            scale_xy += bulge_bottom * ((0.25 - z_norm) / 1.25) ** 1.3
        x = v.co.x * rx * scale_xy
        y = v.co.y * ry * scale_xy
        z = v.co.z * rz
        if flatten_bottom > 0.0 and z_norm < -1.0 + flatten_bottom:
            z = (-1.0 + flatten_bottom) * rz
        p = rot_mat @ Vector((x, y, z))
        v.co = p + Vector(center)
    return bm


def make_beveled_box(sx, sy, sz, center, bevel_width=0.018, bevel_segments=1, tilt_euler=(0.0, 0.0, 0.0), taper_top=0.0):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        t_factor = 1.0 - taper_top * (v.co.z * 2.0)
        v.co.x *= sx * t_factor
        v.co.y *= sy * t_factor
        v.co.z *= sz
    if bevel_width > 0:
        bmesh.ops.bevel(
            bm,
            geom=bm.edges[:],
            offset=bevel_width,
            offset_type="OFFSET",
            segments=bevel_segments,
            profile=0.5,
            affect="EDGES",
        )
    rot_mat = Euler(tilt_euler, "XYZ").to_matrix().to_4x4()
    for v in bm.verts:
        v.co = (rot_mat @ v.co) + Vector(center)
    return bm


def make_beveled_cylinder(r_bottom, r_top, height, center, segs=12, bevel_width=0.010, bevel_segments=1, tilt_euler=(0.0, 0.0, 0.0), scale_xy=(1.0, 1.0)):
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=segs,
        radius1=r_bottom,
        radius2=r_top,
        depth=height,
    )
    cap_edges = [e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-4]
    if bevel_width > 0 and cap_edges:
        bmesh.ops.bevel(
            bm,
            geom=cap_edges,
            offset=bevel_width,
            offset_type="OFFSET",
            segments=bevel_segments,
            profile=0.5,
            affect="EDGES",
        )
    rot_mat = Euler(tilt_euler, "XYZ").to_matrix().to_4x4()
    for v in bm.verts:
        p = Vector((v.co.x * scale_xy[0], v.co.y * scale_xy[1], v.co.z))
        v.co = (rot_mat @ p) + Vector(center)
    return bm


def make_torus(major_r, minor_r, center, major_seg=16, minor_seg=8, tilt_euler=(0.0, 0.0, 0.0), scale_xyz=(1.0, 1.0, 1.0)):
    bpy.ops.mesh.primitive_torus_add(
        major_radius=major_r,
        minor_radius=minor_r,
        major_segments=major_seg,
        minor_segments=minor_seg,
        location=(0, 0, 0),
    )
    tmp_obj = bpy.context.active_object
    bm = bmesh.new()
    bm.from_mesh(tmp_obj.data)
    bpy.data.objects.remove(tmp_obj, do_unlink=True)
    rot_mat = Euler(tilt_euler, "XYZ").to_matrix().to_4x4()
    for v in bm.verts:
        p = Vector((v.co.x * scale_xyz[0], v.co.y * scale_xyz[1], v.co.z * scale_xyz[2]))
        v.co = (rot_mat @ p) + Vector(center)
    return bm


def make_flat_prism(pts_xz, origin, half_y, bevel=0.003):
    """Extrude a convex-or-concave outline in the XZ plane by +-half_y (flags, stripes)."""
    bm = bmesh.new()
    front_v = [bm.verts.new((origin[0] + x, origin[1] - half_y, origin[2] + z)) for x, z in pts_xz]
    back_v = [bm.verts.new((origin[0] + x, origin[1] + half_y, origin[2] + z)) for x, z in pts_xz]
    n = len(pts_xz)
    bm.faces.new(front_v)
    bm.faces.new(list(reversed(back_v)))
    for i in range(n):
        ni = (i + 1) % n
        bm.faces.new((front_v[i], back_v[i], back_v[ni], front_v[ni]))
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=1, profile=0.5, affect="EDGES")
    return bm


def make_segment(p0, p1, r0, r1, segs=6):
    """Tapered rod from p0 to p1: antler tines, horns, ladder rails, tong arms."""
    p0, p1 = Vector(p0), Vector(p1)
    d = p1 - p0
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r0, radius2=r1, depth=d.length)
    rot = Vector((0.0, 0.0, 1.0)).rotation_difference(d.normalized()).to_matrix().to_4x4()
    mid = (p0 + p1) / 2.0
    for v in bm.verts:
        v.co = (rot @ v.co) + mid
    return bm


def make_tube(points, radii, sides=6):
    """Circle swept along a polyline with parallel-transported frames: spiral horns and the snail shell."""
    bm = bmesh.new()
    pts = [Vector(p) for p in points]
    rings, normal = [], None
    for i, p in enumerate(pts):
        t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        if normal is None:
            ref = Vector((1.0, 0.0, 0.0)) if abs(t.x) < 0.9 else Vector((0.0, 0.0, 1.0))
            normal = t.cross(ref).normalized()
        else:
            normal = (normal - t * normal.dot(t)).normalized()
        binormal = t.cross(normal)
        rings.append([bm.verts.new(p + (normal * math.cos(k * math.tau / sides) + binormal * math.sin(k * math.tau / sides)) * radii[i]) for k in range(sides)])
    for a, b in zip(rings, rings[1:]):
        for k in range(sides):
            nk = (k + 1) % sides
            bm.faces.new((a[k], a[nk], b[nk], b[k]))
    bm.faces.new(rings[0])
    bm.faces.new(list(reversed(rings[-1])))
    return bm


def make_wrap(z_top, z_bot, radius_at, theta_from, theta_to, segs=16, rows=2, thickness=0.0, ry=1.0, center=(0.0, 0.0), top_edge=None, bottom_edge=None, closed=False):
    """Surface of revolution between two heights over an arc (capes, manes, wing cloaks, crowns).
    Angles follow x = cos, y = sin, so the front (-Y) is -pi/2. radius_at(z) shapes the profile and
    top_edge(u) / bottom_edge(u) shift the collar and hem with u in 0..1 along the arc (zigzag cracks, scallops).
    thickness 0 gives a single surface; the exported material is double-sided."""
    bm = bmesh.new()
    n = segs if closed else segs + 1
    layers = [0.0] if thickness <= 0.0 else [0.0, thickness]
    grids = []
    for k in layers:
        grid = []
        for i in range(n):
            u = i / segs
            th = theta_from + (theta_to - theta_from) * u
            zt = z_top + (top_edge(u) if top_edge else 0.0)
            zb = z_bot + (bottom_edge(u) if bottom_edge else 0.0)
            column = []
            for j in range(rows + 1):
                z = zt + (zb - zt) * j / rows
                r = radius_at(z) - k
                column.append(bm.verts.new((center[0] + math.cos(th) * r, center[1] + math.sin(th) * r * ry, z)))
            grid.append(column)
        grids.append(grid)
    for grid in grids:
        for i in range(segs):
            a, b = grid[i], grid[(i + 1) % n]
            for j in range(rows):
                bm.faces.new((a[j], a[j + 1], b[j + 1], b[j]))
    if len(grids) == 2:
        outer, inner = grids
        for i in range(segs):
            a, b = i, (i + 1) % n
            bm.faces.new((outer[a][0], outer[b][0], inner[b][0], inner[a][0]))
            bm.faces.new((outer[a][rows], inner[a][rows], inner[b][rows], outer[b][rows]))
        if not closed:
            for i in (0, n - 1):
                for j in range(rows):
                    bm.faces.new((outer[i][j], inner[i][j], inner[i][j + 1], outer[i][j + 1]))
    return bm


def zigzag(segs, amp):
    """Edge offset for make_wrap: every other vertex along the arc is shifted by amp (cracked shell, flame, scallop)."""
    return lambda u: amp * (round(u * segs) % 2)


def make_hood(center, rx, ry, rz, hole, segs=16, rows=6, shell=0.012, taper=0.0):
    """Egg-shaped hood with a face opening towards -Y. Rings run around the front axis so the opening is a clean
    planar ellipse; `hole` is its polar angle from the front axis. taper narrows the egg towards the top."""
    bm = bmesh.new()

    def point(phi, theta, k):
        x = math.sin(phi) * math.cos(theta) * (rx - k)
        y = -math.cos(phi) * (ry - k)
        z = math.sin(phi) * math.sin(theta) * (rz - k)
        x *= 1.0 - taper * (z / rz)
        return (center[0] + x, center[1] + y, center[2] + z)

    layers = []
    for k in (0.0, shell):
        rings = []
        for j in range(rows):
            phi = hole + (math.pi - hole) * j / rows
            rings.append([bm.verts.new(point(phi, math.tau * i / segs, k)) for i in range(segs)])
        layers.append((rings, bm.verts.new(point(math.pi, 0.0, k))))
    for rings, pole in layers:
        for j in range(rows - 1):
            for i in range(segs):
                ni = (i + 1) % segs
                bm.faces.new((rings[j][i], rings[j][ni], rings[j + 1][ni], rings[j + 1][i]))
        for i in range(segs):
            bm.faces.new((rings[-1][i], rings[-1][(i + 1) % segs], pole))
    outer, inner = layers[0][0][0], layers[1][0][0]
    for i in range(segs):
        ni = (i + 1) % segs
        bm.faces.new((outer[i], inner[i], inner[ni], outer[ni]))
    return bm


def make_ring_xz(center, ax, az, minor, segs=16, sides=4, t0=0.0, t1=math.tau, warp=None):
    """Elliptical tube ring (or arc) standing in the XZ plane facing -Y: face rims, lens rims, brow crescents."""
    closed = abs((t1 - t0) - math.tau) < 1e-6
    count = segs if closed else segs + 1
    bm = bmesh.new()
    rings = []
    for i in range(count):
        t = t0 + (t1 - t0) * i / segs
        c = Vector((ax * math.cos(t), 0.0, az * math.sin(t)))
        n = Vector((math.cos(t) / ax, 0.0, math.sin(t) / az)).normalized()
        ring = []
        for k in range(sides):
            a = math.tau * k / sides
            p = c + n * minor * math.cos(a) + Vector((0.0, -minor * math.sin(a), 0.0))
            if warp:
                p = warp(p)
            ring.append(bm.verts.new(Vector(center) + p))
        rings.append(ring)
    for i in range(segs):
        a, b = rings[i], rings[(i + 1) % count]
        for k in range(sides):
            nk = (k + 1) % sides
            bm.faces.new((a[k], a[nk], b[nk], b[k]))
    if not closed:
        bm.faces.new(rings[0])
        bm.faces.new(list(reversed(rings[-1])))
    return bm


def add_part(parts, bm, name, color, bone, smooth=True):
    parts.append(finish_part_mesh(bm, name, PALETTE[color], {bone: 1.0}, smooth=smooth))


def surface_y(center, r, x, z):
    """Front (-Y) surface of an axis-aligned ellipsoid at (x, z)."""
    k = 1.0 - ((x - center[0]) / r[0]) ** 2 - ((z - center[2]) / r[2]) ** 2
    return center[1] - r[1] * math.sqrt(max(0.0, k))


def add_eyes(parts, center, r, spread, z, size, style="dark", bone="head"):
    """Two eyes on the front of a head ellipsoid, turned to follow its surface. No mouths anywhere (neutral faces).
    'dark' is a glossy night eye with one starlight glint, 'star' a glowing starlight eye for dark faces."""
    for side in (-1, 1):
        x = side * spread
        y = surface_y(center, r, x, z)
        yaw = (0.0, 0.0, side * math.asin(min(0.9, spread / r[0])))
        if style == "star":
            add_part(parts, make_ellipsoid(size * 0.78, size * 0.42, size, (x, y + size * 0.12, z), u_seg=8, v_seg=6, tilt_euler=yaw), "eye_star", "starlight", bone)
        else:
            add_part(parts, make_ellipsoid(size * 0.8, size * 0.45, size, (x, y + size * 0.1, z), u_seg=8, v_seg=6, tilt_euler=yaw), "eye", "eye_dark", bone)
            add_part(parts, make_ellipsoid(size * 0.32, size * 0.2, size * 0.32, (x - size * 0.28, y - size * 0.30, z + size * 0.38), u_seg=6, v_seg=4), "eye_glint", "starlight", bone)


def add_legs(parts, leg, foot, hip_x, segs, foot_scale=1.0):
    fs = foot_scale
    for side, suffix in ((-1, "r"), (1, "l")):
        bone = f"leg_{suffix}"
        add_part(parts, make_beveled_cylinder(0.036, 0.038, 0.11, (side * hip_x, 0.0, 0.068), segs=segs, bevel_width=0.009), f"leg_{suffix}_mesh", leg, bone)
        add_part(parts, make_ellipsoid(0.039 * fs, 0.047 * fs, 0.025 * fs, (side * hip_x, -0.010, 0.021 * fs), u_seg=segs, v_seg=6, flatten_bottom=0.28), f"foot_{suffix}_mesh", foot, bone)


def add_arms(parts, arm, hand, shoulder_x, shoulder_z, segs, arm_v=6, hand_scale=1.0):
    hs = hand_scale
    for side, suffix in ((-1, "r"), (1, "l")):
        bone = f"arm_{suffix}"
        add_part(parts, make_ellipsoid(0.029, 0.027, 0.068, (side * (shoulder_x + 0.020), 0.0, shoulder_z - 0.046), u_seg=segs, v_seg=arm_v, taper_top=-0.12, tilt_euler=(0.0, -side * 0.38, 0.0)), f"arm_{suffix}_mesh", arm, bone)
        add_part(parts, make_ellipsoid(0.026 * hs, 0.025 * hs, 0.026 * hs, (side * (shoulder_x + 0.042), -0.004, shoulder_z - 0.095), u_seg=8, v_seg=6), f"hand_{suffix}_mesh", hand, bone)


def add_common_limbs(parts, leg, arm, hand, shoulder_x, shoulder_z, hip_x, segs, foot=None, arm_v=6, hand_scale=1.0, foot_scale=1.0):
    add_legs(parts, leg, foot or leg, hip_x, segs, foot_scale)
    add_arms(parts, arm, hand, shoulder_x, shoulder_z, segs, arm_v, hand_scale)


# Every being is a genderless archetypal spirit (docs/design/cosmic-overhaul-canon.md 2.2): no skin tones, human hair,
# beards, skirts or work uniforms. G1 (docs/psych T019, T026-D): no ribbons, scrolls, quills, magnifiers, keys, bells,
# gears, maps, plates or sliced food; no #FFD23F ball or "!" shape near head height; no five-fold repeats, stars as
# badges, crowns as awards, ticks or scales; idle amplitude stays fixed per being.


def build_player_parts():
    # Egg-borne hatchling spirit: a pearl eggshell hood and cape around a night-sky face with two warm starlight eyes.
    parts = []
    add_legs(parts, "hatchling", "hatchling", hip_x=0.050, segs=10, foot_scale=1.28)
    for side, suffix in ((-1, "r"), (1, "l")):
        shoulder, hand = (side * 0.068, -0.012, 0.288), (side * 0.060, -0.090, 0.206)
        add_part(parts, make_segment(shoulder, hand, 0.022, 0.023, segs=8), f"arm_{suffix}_mesh", "hatchling", f"arm_{suffix}")
        add_part(parts, make_ellipsoid(0.026, 0.024, 0.026, hand, u_seg=8, v_seg=5), f"hand_{suffix}_mesh", "hatchling", f"arm_{suffix}")
    add_part(parts, make_ellipsoid(0.095, 0.088, 0.108, (0.0, 0.0, 0.212), u_seg=10, v_seg=7, taper_top=0.15, bulge_bottom=0.10), "torso", "hatchling", "body")
    add_part(parts, make_ellipsoid(0.031, 0.014, 0.035, (0.0, -0.086, 0.232), u_seg=8, v_seg=5), "nebula_core", "nebula", "body")
    add_part(parts, make_ellipsoid(0.011, 0.008, 0.013, (0.0, -0.099, 0.234), u_seg=6, v_seg=4), "core_spark", "starlight", "body")

    face_c, face_r = (0.0, -0.004, 0.448), (0.104, 0.098, 0.100)
    add_part(parts, make_ellipsoid(*face_r, face_c, u_seg=12, v_seg=8), "night_face", "night", "head")
    add_eyes(parts, face_c, face_r, spread=0.038, z=0.450, size=0.030, style="star")
    hood_c, hood_r, hole, taper = (0.0, 0.010, 0.462), (0.130, 0.124, 0.142), math.radians(41), 0.10
    add_part(parts, make_hood(hood_c, *hood_r, hole, segs=16, rows=6, shell=0.012, taper=taper), "egg_hood", "pearl", "head")
    k = 0.006
    rim_c = (hood_c[0], hood_c[1] - math.cos(hole) * (hood_r[1] - k), hood_c[2])
    warp = lambda p: Vector((p.x * (1.0 - taper * (p.z / hood_r[2])), p.y, p.z))
    add_part(parts, make_ring_xz(rim_c, math.sin(hole) * (hood_r[0] - k), math.sin(hole) * (hood_r[2] - k), 0.0075, segs=16, sides=4, warp=warp), "crack_rim", "crack_gold", "head")
    # The broken top of the egg: a small pearl ring of shell teeth, the same white as the hood so it reads as shell, not a crown award.
    crown = make_wrap(0.630, 0.586, lambda z: 0.050 + (z - 0.586) * 0.35, 0.0, math.tau, segs=12, rows=1, thickness=0.006, center=(0.0, 0.010), top_edge=zigzag(12, -0.024), closed=True)
    add_part(parts, crown, "shell_crown", "pearl", "sec_shell_cap")

    # Cape open at the front so the nebula core, hands and feet show. The lower half swings on a spring bone.
    gap = 0.70
    th0, th1 = -math.pi / 2 + gap, 3 * math.pi / 2 - gap
    cloak_r = lambda z: 0.088 + 0.076 * min(1.0, max(0.0, (0.335 - z) / 0.275)) ** 0.7
    add_part(parts, make_wrap(0.338, 0.230, lambda z: cloak_r(z) + 0.002, th0, th1, segs=16, rows=2), "cape_mantle", "pearl", "body")
    add_part(parts, make_wrap(0.240, 0.064, cloak_r, th0, th1, segs=16, rows=2, bottom_edge=zigzag(16, 0.024)), "cape_skirt", "pearl", "sec_soft_cape")
    add_part(parts, make_wrap(0.130, 0.050, lambda z: cloak_r(z) - 0.004, th0, th1, segs=16, rows=1), "cape_lining", "pearl_shade", "sec_soft_cape")
    add_part(parts, make_wrap(0.079, 0.062, lambda z: cloak_r(z) + 0.0025, th0, th1, segs=16, rows=1, top_edge=zigzag(16, 0.024), bottom_edge=zigzag(16, 0.024)), "cape_crack", "crack_gold", "sec_soft_cape")
    return parts


def build_char_a_parts():
    # Sola, dawn-flame fawn deity: coral fawn with a cream muzzle, big ears, round star-bud antlers and a meteor mane cape.
    parts = []
    add_common_limbs(parts, "a", "a", "a_cream", shoulder_x=0.098, shoulder_z=0.302, hip_x=0.054, segs=10, foot="hoof")
    add_part(parts, make_ellipsoid(0.120, 0.112, 0.122, (0.0, 0.0, 0.222), u_seg=14, v_seg=9, taper_top=0.06), "torso", "a", "body")
    add_part(parts, make_ellipsoid(0.068, 0.030, 0.074, (0.0, -0.090, 0.232), u_seg=8, v_seg=5), "chest", "a_cream", "body")
    add_part(parts, make_ellipsoid(0.055, 0.052, 0.040, (0.0, 0.0, 0.345), u_seg=8, v_seg=4), "neck", "a", "body")
    add_part(parts, make_ellipsoid(0.030, 0.024, 0.034, (0.0, 0.114, 0.168), u_seg=6, v_seg=4), "tail", "a_cream", "body")

    head_c, head_r = (0.0, 0.0, 0.468), (0.118, 0.110, 0.112)
    add_part(parts, make_ellipsoid(*head_r, head_c, u_seg=14, v_seg=10), "head_mesh", "a", "head")
    add_part(parts, make_ellipsoid(0.058, 0.052, 0.044, (0.0, -0.090, 0.430), u_seg=8, v_seg=6), "muzzle", "a_cream", "head")
    add_part(parts, make_ellipsoid(0.018, 0.012, 0.012, (0.0, -0.140, 0.446), u_seg=6, v_seg=4), "nose", "a_nose", "head")
    add_eyes(parts, head_c, head_r, spread=0.054, z=0.480, size=0.021)
    for side in (-1, 1):
        tilt = (0.0, -side * 0.42, 0.0)
        add_part(parts, make_ellipsoid(0.072, 0.017, 0.034, (side * 0.148, 0.012, 0.506), u_seg=8, v_seg=5, tilt_euler=tilt), "ear", "a", "head")
        add_part(parts, make_ellipsoid(0.050, 0.010, 0.020, (side * 0.150, 0.000, 0.508), u_seg=6, v_seg=4, tilt_euler=tilt), "ear_inner", "a_cream", "head")
        # Round star-bud antlers: a beam and one tine per side, each ending in a dawn-tinted bud (never one sphere on top).
        base, tip, fork, tine = (side * 0.046, 0.014, 0.552), (side * 0.098, 0.030, 0.652), (side * 0.072, 0.022, 0.604), (side * 0.128, 0.004, 0.622)
        add_part(parts, make_segment(base, tip, 0.013, 0.009), "antler", "antler", "head")
        add_part(parts, make_segment(fork, tine, 0.009, 0.007), "antler_tine", "antler", "head")
        for p in (tip, tine):
            add_part(parts, make_ellipsoid(0.016, 0.016, 0.016, p, u_seg=6, v_seg=4), "antler_bud", "a_mane", "head")
    add_part(parts, make_ellipsoid(0.030, 0.022, 0.044, (0.0, -0.058, 0.566), u_seg=6, v_seg=5, tilt_euler=(0.55, 0.0, 0.0), taper_top=0.45), "forelock", "a", "sec_hair_tuft")

    # Meteor mane: a collar around the neck and a flame-tipped cape down the back.
    add_part(parts, make_wrap(0.392, 0.300, lambda z: 0.072 + (0.392 - z) * 0.48, -math.pi / 2 + 1.0, 3 * math.pi / 2 - 1.0, segs=14, rows=2, thickness=0.008), "mane_collar", "a_mane", "body")
    add_part(parts, make_wrap(0.318, 0.128, lambda z: 0.118 + (0.318 - z) * 0.16, math.pi / 2 - 0.95, math.pi / 2 + 0.95, segs=8, rows=3, thickness=0.008, bottom_edge=zigzag(8, 0.034)), "mane_cape", "a_mane", "sec_cloth_mane")

    staff_center = (0.166, -0.004, 0.342)
    add_part(parts, make_beveled_cylinder(0.008, 0.008, 0.280, staff_center, segs=8, bevel_width=0.002, tilt_euler=(0.0, 0.19, 0.0)), "flag_staff", "wood", "hand_prop")
    add_part(parts, make_ellipsoid(0.010, 0.010, 0.020, (0.193, -0.004, 0.490), u_seg=6, v_seg=4, taper_top=0.6), "flag_finial", "a_cream", "hand_prop")
    # Swallowtail constellation banner. Two convex halves so the swallowtail notch survives triangulation (G1: no ribbons).
    flag_origin = (0.186, -0.004, 0.428)
    for half in ([(0.0, 0.050), (0.165, 0.050), (0.118, 0.0), (0.0, 0.0)], [(0.0, 0.0), (0.118, 0.0), (0.165, -0.050), (0.0, -0.050)]):
        add_part(parts, make_flat_prism(half, flag_origin, 0.006, bevel=0.0), "flag_cloth", "a_mane", "sec_cloth_flag", smooth=False)
    add_part(parts, make_flat_prism([(0.0, 0.050), (0.040, 0.050), (0.040, -0.050), (0.0, -0.050)], flag_origin, 0.0085, bevel=0.0), "flag_stripe", "a_cream", "sec_cloth_flag", smooth=False)
    return parts


def build_char_b_parts():
    # Pomu, cloud-hearth ram: cloud wool body and collar, an amber hearth cape, curled moon horns and one dream seed.
    parts = []
    add_common_limbs(parts, "b_face", "wool", "b_face", shoulder_x=0.082, shoulder_z=0.305, hip_x=0.054, segs=10, foot="b_hoof")
    add_part(parts, make_ellipsoid(0.112, 0.102, 0.118, (0.0, 0.0, 0.222), u_seg=12, v_seg=8, taper_top=0.20, bulge_bottom=0.15), "torso", "wool", "body")
    for i in range(8):
        a = math.tau * i / 8 + 0.2
        z = 0.168 if i % 2 else 0.262
        r = 0.106 if i % 2 else 0.090
        add_part(parts, make_ellipsoid(0.050, 0.046, 0.048, (math.cos(a) * r, math.sin(a) * r * 0.95, z), u_seg=6, v_seg=4), "wool_puff", "wool", "body")
    for i in range(7):
        a = math.tau * i / 7 - math.pi / 2
        add_part(parts, make_ellipsoid(0.034, 0.032, 0.030, (math.cos(a) * 0.074, math.sin(a) * 0.070, 0.340), u_seg=6, v_seg=4), "wool_collar", "wool", "body")
    # The cape wraps well round the sides so the amber reads from the front too.
    back = (math.pi / 2 - 2.05, math.pi / 2 + 2.05)
    hearth_r = lambda z: 0.124 + (0.338 - z) * 0.24
    add_part(parts, make_wrap(0.338, 0.250, hearth_r, *back, segs=12, rows=1, thickness=0.008), "hearth_cape", "b", "body")
    add_part(parts, make_wrap(0.262, 0.140, lambda z: hearth_r(z) - 0.002, *back, segs=12, rows=2, thickness=0.008, bottom_edge=zigzag(12, 0.020)), "hearth_cape_hem", "b", "sec_cloth_cloak")

    head_c, head_r = (0.0, -0.012, 0.455), (0.098, 0.095, 0.108)
    add_part(parts, make_ellipsoid(*head_r, head_c, u_seg=14, v_seg=9), "face", "b_face", "head")
    add_part(parts, make_ellipsoid(0.056, 0.050, 0.046, (0.0, -0.082, 0.418), u_seg=8, v_seg=5), "muzzle", "b_face", "head")
    for side in (-1, 1):
        x = side * 0.040
        y = surface_y(head_c, head_r, x, 0.468)
        add_part(parts, make_ellipsoid(0.018, 0.009, 0.021, (x, y + 0.002, 0.468), u_seg=8, v_seg=6, tilt_euler=(0.0, 0.0, side * 0.42)), "eye_star", "starlight", "head")
        add_part(parts, make_ellipsoid(0.009, 0.006, 0.011, (x + side * 0.003, y - 0.006, 0.464), u_seg=6, v_seg=4), "pupil", "night", "head")
        add_part(parts, make_ellipsoid(0.050, 0.016, 0.024, (side * 0.104, -0.040, 0.414), u_seg=6, v_seg=4, tilt_euler=(0.0, side * 0.55, 0.0)), "ear", "b_face", "head")
        pts, radii = [], []
        for i in range(12):
            f = i / 11
            a = f * 1.7 * math.pi
            r = 0.050 - 0.028 * f
            pts.append((side * (0.086 + 0.040 * f), 0.012 + r * math.sin(a), 0.470 + r * math.cos(a)))
            radii.append(0.021 - 0.012 * f)
        add_part(parts, make_tube(pts, radii, sides=5), "moon_horn", "b_horn", "head")
    for size, center in (((0.058, 0.054, 0.046), (0.0, 0.004, 0.536)), ((0.040, 0.036, 0.034), (-0.048, -0.020, 0.526)), ((0.040, 0.036, 0.034), (0.048, -0.020, 0.526)), ((0.036, 0.030, 0.030), (0.0, -0.058, 0.528))):
        add_part(parts, make_ellipsoid(*size, center, u_seg=6, v_seg=4), "wool_cap", "wool", "head")
    add_part(parts, make_ellipsoid(0.034, 0.032, 0.030, (0.0, 0.010, 0.584), u_seg=6, v_seg=4), "wool_tuft", "wool", "sec_soft_tuft")

    # One warm dream seed cradled at the waist (G1: no plates, ledgers or sliced portions).
    add_part(parts, make_ellipsoid(0.034, 0.032, 0.040, (0.146, -0.044, 0.222), u_seg=8, v_seg=6, taper_top=0.25), "dream_seed", "seed", "arm_l")
    add_part(parts, make_ellipsoid(0.020, 0.008, 0.010, (0.156, -0.044, 0.266), u_seg=6, v_seg=4, tilt_euler=(0.0, -0.5, 0.0)), "seed_leaf", "sprout", "arm_l")
    return parts


def build_char_c_parts():
    # Selen, astronomer owl: a night-feather wing cloak, crescent-rimmed facial discs with sky lenses, ear tufts and a closed star tablet.
    parts = []
    add_common_limbs(parts, "c_wing", "c_wing", "c_wing", shoulder_x=0.088, shoulder_z=0.315, hip_x=0.048, segs=10, foot="talon")
    add_part(parts, make_ellipsoid(0.112, 0.104, 0.132, (0.0, 0.0, 0.230), u_seg=14, v_seg=9, taper_top=0.10), "torso", "c", "body")
    add_part(parts, make_ellipsoid(0.072, 0.034, 0.092, (0.0, -0.078, 0.220), u_seg=8, v_seg=6), "belly", "c_belly", "body")
    gap = 0.85
    add_part(parts, make_wrap(0.352, 0.128, lambda z: 0.100 + 0.044 * min(1.0, (0.352 - z) / 0.16) ** 0.8, -math.pi / 2 + gap, 3 * math.pi / 2 - gap, segs=14, rows=3, thickness=0.008, bottom_edge=zigzag(14, 0.026)), "wing_cloak", "c_wing", "body")

    head_c, head_r = (0.0, 0.0, 0.490), (0.135, 0.128, 0.126)
    add_part(parts, make_ellipsoid(*head_r, head_c, u_seg=14, v_seg=10), "head_mesh", "c", "head")
    for side in (-1, 1):
        x = side * 0.046
        y = surface_y(head_c, head_r, x, 0.488)
        yaw = (0.0, 0.0, side * 0.36)
        add_part(parts, make_ellipsoid(0.058, 0.020, 0.060, (x, y + 0.010, 0.486), u_seg=10, v_seg=6, tilt_euler=yaw), "face_disc", "c_disc", "head")
        add_part(parts, make_ellipsoid(0.024, 0.010, 0.026, (x, y - 0.008, 0.488), u_seg=8, v_seg=6, tilt_euler=yaw), "eye", "eye_dark", "head")
        add_part(parts, make_ellipsoid(0.008, 0.005, 0.008, (x - 0.008, y - 0.016, 0.497), u_seg=6, v_seg=4), "eye_glint", "starlight", "head")
        add_part(parts, make_ring_xz((x, y - 0.010, 0.488), 0.040, 0.040, 0.0065, segs=14, sides=4), "lens_rim", "lens", "head")
        add_part(parts, make_segment((side * 0.068, 0.004, 0.588), (side * 0.112, 0.012, 0.660), 0.026, 0.004, segs=5), "ear_tuft", "c_wing", "sec_soft_tufts")
    add_part(parts, make_segment((0.0, -0.126, 0.470), (0.0, -0.148, 0.444), 0.015, 0.003, segs=5), "beak", "beak", "head")
    # Crescent brow over the facial discs.
    add_part(parts, make_ring_xz((0.0, -0.106, 0.478), 0.104, 0.074, 0.007, segs=12, sides=4, t0=0.12 * math.pi, t1=0.88 * math.pi), "crescent_brow", "beak", "head")

    # Closed constellation tablet held to the chest (G1: never open, no quill, scroll or magnifier).
    book_c, book_tilt = (0.052, -0.108, 0.218), (0.0, 0.0, -0.30)
    add_part(parts, make_beveled_box(0.088, 0.034, 0.112, book_c, bevel_width=0.005, tilt_euler=book_tilt), "tablet", "c_wing", "arm_l")
    add_part(parts, make_beveled_box(0.084, 0.022, 0.116, (book_c[0] + 0.005, book_c[1] + 0.002, book_c[2]), bevel_width=0.0, tilt_euler=book_tilt), "tablet_pages", "c_disc", "arm_l", smooth=False)
    add_part(parts, make_beveled_box(0.010, 0.004, 0.040, (book_c[0] - 0.010, book_c[1] - 0.012, book_c[2] - 0.070), bevel_width=0.0, tilt_euler=book_tilt), "tablet_mark", "lens", "arm_l", smooth=False)
    # Small satchel on the other hip.
    add_part(parts, make_beveled_box(0.018, 0.010, 0.250, (-0.004, -0.104, 0.250), bevel_width=0.003, tilt_euler=(0.0, math.radians(-38), 0.0)), "satchel_strap", "c_bag", "body")
    add_part(parts, make_beveled_box(0.064, 0.036, 0.058, (-0.072, -0.102, 0.152), bevel_width=0.009, tilt_euler=(0.0, 0.0, math.radians(18))), "satchel", "c_bag", "sec_hang_satchel")
    add_part(parts, make_beveled_box(0.066, 0.012, 0.028, (-0.072, -0.122, 0.168), bevel_width=0.004, tilt_euler=(0.0, 0.0, math.radians(18))), "satchel_flap", "c_wing", "sec_hang_satchel")
    add_part(parts, make_ellipsoid(0.008, 0.005, 0.008, (-0.072, -0.130, 0.160), u_seg=6, v_seg=4), "satchel_button", "lens", "sec_hang_satchel")
    return parts


def build_char_d_parts():
    # Tors, clockwork tortoise: teal scaled body under a big hexagonal bronze-and-teal shell, rock horns, gauntlets and a forge hammer.
    parts = []
    add_common_limbs(parts, "d_deep", "d", "bronze", shoulder_x=0.118, shoulder_z=0.300, hip_x=0.058, segs=10, foot="d_deep", hand_scale=1.2, foot_scale=1.1)
    add_part(parts, make_ellipsoid(0.140, 0.120, 0.124, (0.0, 0.0, 0.215), u_seg=14, v_seg=9, taper_top=0.05), "torso", "d", "body")
    add_part(parts, make_ellipsoid(0.092, 0.030, 0.105, (0.0, -0.100, 0.210), u_seg=6, v_seg=5), "plastron", "plastron", "body", smooth=False)
    # Hexagonal shell on the back, wider than the body so it frames the silhouette from the front.
    back_tilt = (-math.pi / 2, 0.0, 0.0)
    add_part(parts, make_beveled_cylinder(0.168, 0.130, 0.070, (0.0, 0.116, 0.248), segs=6, bevel_width=0.012, tilt_euler=back_tilt), "shell_rim", "bronze", "body", smooth=False)
    add_part(parts, make_beveled_cylinder(0.128, 0.100, 0.034, (0.0, 0.160, 0.248), segs=6, bevel_width=0.008, tilt_euler=back_tilt), "shell_plate", "d_deep", "body", smooth=False)
    add_part(parts, make_beveled_cylinder(0.056, 0.044, 0.022, (0.0, 0.180, 0.248), segs=6, bevel_width=0.004, tilt_euler=back_tilt), "shell_boss", "bronze", "body", smooth=False)
    for side, suffix in ((-1, "r"), (1, "l")):
        add_part(parts, make_beveled_box(0.070, 0.090, 0.060, (side * 0.122, 0.0, 0.296), bevel_width=0.018, tilt_euler=(0.0, -side * 0.18, 0.0)), f"scale_plate_{suffix}", "d_deep", "body", smooth=False)
        add_part(parts, make_beveled_cylinder(0.033, 0.033, 0.022, (side * 0.150, -0.002, 0.230), segs=8, bevel_width=0.003, tilt_euler=(0.0, -side * 0.38, 0.0)), f"gauntlet_cuff_{suffix}", "bronze", f"arm_{suffix}")
    add_part(parts, make_torus(0.140, 0.009, (0.0, 0.0, 0.160), major_seg=14, minor_seg=4, scale_xyz=(1.0, 0.86, 1.0)), "sash_ring", "bronze", "body")
    add_part(parts, make_beveled_box(0.050, 0.030, 0.050, (-0.074, -0.098, 0.138), bevel_width=0.008), "pouch", "d_hammer", "sec_hang_pouch")

    head_c, head_r = (0.0, -0.010, 0.445), (0.115, 0.112, 0.092)
    add_part(parts, make_ellipsoid(*head_r, head_c, u_seg=14, v_seg=9), "head_mesh", "d", "head")
    add_part(parts, make_ellipsoid(0.060, 0.048, 0.040, (0.0, -0.090, 0.428), u_seg=8, v_seg=5), "snout", "d", "head")
    add_eyes(parts, head_c, head_r, spread=0.052, z=0.462, size=0.019)
    for side in (-1, 1):
        add_part(parts, make_segment((side * 0.044, 0.000, 0.516), (side * 0.062, 0.006, 0.572), 0.022, 0.008, segs=5), "rock_horn", "bronze", "head", smooth=False)

    hammer_tilt = (0.0, 0.14, 0.0)
    handle_c = (0.176, -0.012, 0.250)
    add_part(parts, make_beveled_cylinder(0.011, 0.011, 0.170, handle_c, segs=8, bevel_width=0.002, tilt_euler=hammer_tilt), "hammer_handle", "d_handle", "sec_heavy_hammer")
    head_pos = (handle_c[0] + 0.085 * math.sin(0.14), handle_c[1], handle_c[2] + 0.085 * math.cos(0.14) + 0.012)
    add_part(parts, make_beveled_box(0.060, 0.118, 0.058, head_pos, bevel_width=0.009, tilt_euler=hammer_tilt), "hammer_head", "d_hammer", "sec_heavy_hammer")
    return parts


# Sanctum spirits (resident-*): one shared small spirit body, then ears, colour and a single role prop each.
# Colours stay clear of the four lead colours. Internal IDs are unchanged (canon 1.3).
RESIDENT_HEAD = (0.0, 0.0, 0.425)
RESIDENT_HEAD_R = (0.120, 0.114, 0.112)


def spirit_base(parts, body, limb=None, foot=None, belly=None, shape="round", eyes="dark", head=None, head_smooth=True):
    limb = limb or body
    add_common_limbs(parts, limb, body, limb, shoulder_x=0.082, shoulder_z=0.285, hip_x=0.048, segs=8, foot=foot or limb)
    if shape == "bell":
        # Long flared bell that hides most of the legs: a floating stone statue rather than a figure in a coat.
        add_part(parts, make_ellipsoid(0.115, 0.106, 0.150, (0.0, 0.0, 0.200), u_seg=12, v_seg=7, taper_top=0.30, bulge_bottom=0.30), "torso", body, "body")
    elif shape == "block":
        add_part(parts, make_beveled_box(0.200, 0.172, 0.210, (0.0, 0.0, 0.205), bevel_width=0.035), "torso", body, "body", smooth=False)
    elif shape == "stout":
        add_part(parts, make_ellipsoid(0.122, 0.110, 0.118, (0.0, 0.0, 0.208), u_seg=10, v_seg=7, taper_top=0.05), "torso", body, "body")
    else:
        add_part(parts, make_ellipsoid(0.106, 0.098, 0.116, (0.0, 0.0, 0.208), u_seg=10, v_seg=7, taper_top=0.15), "torso", body, "body")
    if belly:
        add_part(parts, make_ellipsoid(0.066, 0.030, 0.070, (0.0, -0.080, 0.200), u_seg=8, v_seg=5), "belly", belly, "body")
    head_r = RESIDENT_HEAD_R
    seg = (12, 8) if head_smooth else (8, 6)
    add_part(parts, make_ellipsoid(*head_r, RESIDENT_HEAD, u_seg=seg[0], v_seg=seg[1]), "head_mesh", head or body, "head", smooth=head_smooth)
    if eyes:
        add_eyes(parts, RESIDENT_HEAD, head_r, spread=0.046, z=0.418, size=0.022 if eyes == "star" else 0.020, style=eyes)


def build_resident_postman_parts():
    # Threshold Wisp: a floating owl-and-bell shaped stone spirit with a night face, carrying a small starlight lantern.
    parts = []
    spirit_base(parts, "wisp", limb="wisp_foot", shape="bell", eyes=None)
    add_part(parts, make_torus(0.112, 0.010, (0.0, 0.0, 0.090), major_seg=14, minor_seg=4, scale_xyz=(1.0, 0.92, 1.0)), "bell_rim", "wisp_light", "body")
    disc_c, disc_r = (0.0, surface_y(RESIDENT_HEAD, RESIDENT_HEAD_R, 0.0, 0.420) + 0.014, 0.420), (0.082, 0.030, 0.074)
    add_part(parts, make_ellipsoid(*disc_r, disc_c, u_seg=10, v_seg=6), "night_face", "night", "head")
    add_eyes(parts, disc_c, disc_r, spread=0.032, z=0.424, size=0.024, style="star")
    add_part(parts, make_ring_xz((0.0, disc_c[1] + 0.006, 0.420), 0.092, 0.084, 0.008, segs=12, sides=4, t0=0.10 * math.pi, t1=0.90 * math.pi), "brow_arch", "wisp_light", "head")
    for side in (-1, 1):
        add_part(parts, make_segment((side * 0.068, 0.0, 0.512), (side * 0.100, 0.006, 0.582), 0.026, 0.004, segs=5), "ear_tuft", "wisp", "head", smooth=False)
    # Starlight lantern hanging below the hand (pale, never the marker yellow).
    add_part(parts, make_segment((0.126, -0.012, 0.190), (0.134, -0.030, 0.164), 0.004, 0.004, segs=4), "lantern_hook", "wisp_light", "sec_hang_lantern")
    add_part(parts, make_beveled_cylinder(0.026, 0.020, 0.012, (0.134, -0.030, 0.160), segs=6, bevel_width=0.002), "lantern_cap", "wisp_light", "sec_hang_lantern")
    add_part(parts, make_ellipsoid(0.021, 0.021, 0.028, (0.134, -0.030, 0.128), u_seg=8, v_seg=5), "lantern_light", "starlight", "sec_hang_lantern")
    add_part(parts, make_beveled_cylinder(0.020, 0.025, 0.010, (0.134, -0.030, 0.097), segs=6, bevel_width=0.002), "lantern_base", "wisp_light", "sec_hang_lantern")
    return parts


def build_resident_stage_parts():
    # Garland Sprite: a moss-green sprite with two leaf ears, carrying a small wooden ladder (G1: no ribbons, garlands or rope).
    parts = []
    spirit_base(parts, "moss", belly="moss_belly")
    for side in (-1, 1):
        add_part(parts, make_ellipsoid(0.028, 0.011, 0.066, (side * 0.064, 0.0, 0.566), u_seg=6, v_seg=5, taper_top=0.55, tilt_euler=(0.0, side * 0.38, 0.0)), "leaf_ear", "moss_leaf", "sec_soft_leaf")
    for x in (0.136, 0.186):
        add_part(parts, make_segment((x, -0.024, 0.090), (x + 0.010, -0.024, 0.470), 0.007, 0.006, segs=5), "ladder_rail", "wood", "sec_heavy_ladder")
    for z in (0.180, 0.280, 0.380):
        add_part(parts, make_segment((0.136 + 0.010 * (z - 0.09) / 0.38, -0.024, z), (0.186 + 0.010 * (z - 0.09) / 0.38, -0.024, z), 0.006, 0.006, segs=4), "ladder_rung", "wood", "sec_heavy_ladder")
    return parts


def build_resident_tasting_parts():
    # Hearth Sprite: a round peach spirit wrapped in cloud fluff, with cloud-puff ears (G1: no bread, slices or plates).
    parts = []
    spirit_base(parts, "peach", limb="peach", belly="peach_cloud", shape="stout")
    for i in range(6):
        a = math.tau * i / 6 - math.pi / 2
        add_part(parts, make_ellipsoid(0.034, 0.032, 0.030, (math.cos(a) * 0.074, math.sin(a) * 0.070, 0.318), u_seg=6, v_seg=4), "cloud_collar", "peach_cloud", "body")
    for side in (-1, 1):
        add_part(parts, make_ellipsoid(0.040, 0.034, 0.036, (side * 0.096, 0.010, 0.512), u_seg=6, v_seg=5), "cloud_ear", "peach_cloud", "sec_soft_ears")
        add_part(parts, make_ellipsoid(0.026, 0.024, 0.024, (side * 0.122, 0.004, 0.540), u_seg=6, v_seg=4), "cloud_ear_tip", "peach_cloud", "sec_soft_ears")
    add_part(parts, make_ellipsoid(0.038, 0.034, 0.034, (0.0, 0.112, 0.160), u_seg=6, v_seg=4), "cloud_tail", "peach_cloud", "body")
    return parts


def build_resident_books_parts():
    # Archive Sprite: an indigo star-dust spirit with little twig antlers and a closed slate (G1: no pencil, quill or keys).
    parts = []
    spirit_base(parts, "archive", eyes="star")
    for side in (-1, 1):
        add_part(parts, make_segment((side * 0.040, 0.004, 0.528), (side * 0.070, 0.012, 0.600), 0.009, 0.006, segs=5), "twig_antler", "wood", "head")
        add_part(parts, make_segment((side * 0.056, 0.008, 0.566), (side * 0.088, 0.004, 0.584), 0.006, 0.004, segs=4), "twig_tine", "wood", "head")
    for x, z in ((-0.050, 0.250), (0.034, 0.182), (0.062, 0.268)):
        add_part(parts, make_ellipsoid(0.008, 0.006, 0.008, (x, surface_y((0.0, 0.0, 0.208), (0.106, 0.098, 0.116), x, z) - 0.001, z), u_seg=6, v_seg=4), "star_dust", "wisp_light", "body")
    add_part(parts, make_beveled_box(0.062, 0.020, 0.082, (0.140, -0.036, 0.200), bevel_width=0.006, tilt_euler=(0.0, 0.0, -0.25)), "slate", "slate", "hand_prop")
    add_part(parts, make_beveled_box(0.058, 0.010, 0.078, (0.140, -0.048, 0.200), bevel_width=0.0, tilt_euler=(0.0, 0.0, -0.25)), "slate_face", "archive_tail", "hand_prop", smooth=False)
    add_part(parts, make_ellipsoid(0.036, 0.032, 0.034, (0.0, 0.110, 0.160), u_seg=6, v_seg=4), "dust_tail", "archive_tail", "sec_soft_tail")
    return parts


def build_resident_workshop_parts():
    # Anvil Sprite: a faceted charcoal ore spirit with angular stone ears and plain forge tongs (G1: no markings or scales).
    parts = []
    spirit_base(parts, "ore", shape="block", eyes="star", head_smooth=False)
    for side in (-1, 1):
        add_part(parts, make_beveled_box(0.040, 0.026, 0.052, (side * 0.086, 0.004, 0.520), bevel_width=0.006, tilt_euler=(0.0, side * 0.42, 0.0)), "stone_ear", "ore_ear", "head", smooth=False)
    for x, z, lean in ((-0.088, 0.300, 0.5), (0.096, 0.296, -0.4)):
        add_part(parts, make_segment((x, 0.010, z - 0.010), (x * 1.22, 0.014, z + 0.042), 0.018, 0.004, segs=4), "ore_crystal", "ore_vein", "body", smooth=False)
    for a, b in (((0.124, -0.020, 0.170), (0.158, -0.030, 0.372)), ((0.156, -0.020, 0.170), (0.136, -0.030, 0.372))):
        add_part(parts, make_segment(a, b, 0.006, 0.005, segs=4), "tong_arm", "steel", "sec_heavy_tongs", smooth=False)
    add_part(parts, make_beveled_cylinder(0.009, 0.009, 0.020, (0.147, -0.028, 0.330), segs=6, bevel_width=0.0, tilt_euler=(math.pi / 2, 0.0, 0.0)), "tong_pin", "steel", "sec_heavy_tongs")
    for x in (-0.012, 0.012):
        add_part(parts, make_beveled_box(0.012, 0.014, 0.024, (0.147 + x, -0.030, 0.382), bevel_width=0.002), "tong_jaw", "steel", "sec_heavy_tongs", smooth=False)
    return parts


def build_resident_fisher_parts():
    # Shore Sprite: a small amphibian droplet spirit under a lotus-leaf hat, holding a droplet rod whose float hangs below the shoulder.
    parts = []
    spirit_base(parts, "shore", belly="shore_belly", eyes=None)
    for side in (-1, 1):
        mound = (side * 0.056, -0.040, 0.500)
        add_part(parts, make_ellipsoid(0.036, 0.034, 0.032, mound, u_seg=8, v_seg=5), "eye_mound", "shore", "head")
        y = mound[1] - 0.030
        add_part(parts, make_ellipsoid(0.016, 0.009, 0.018, (mound[0], y, 0.502), u_seg=8, v_seg=6), "eye", "eye_dark", "head")
        add_part(parts, make_ellipsoid(0.006, 0.004, 0.006, (mound[0] - 0.005, y - 0.007, 0.509), u_seg=6, v_seg=4), "eye_glint", "starlight", "head")
    add_part(parts, make_ellipsoid(0.168, 0.162, 0.013, (0.0, 0.010, 0.548), u_seg=12, v_seg=4), "lotus_hat", "lotus", "sec_soft_hat")
    add_part(parts, make_ellipsoid(0.090, 0.088, 0.024, (0.0, 0.010, 0.562), u_seg=10, v_seg=4, flatten_bottom=0.4), "lotus_cup", "lotus_cup", "sec_soft_hat")
    rod_tilt = 0.35
    add_part(parts, make_beveled_cylinder(0.006, 0.004, 0.500, (0.150, -0.012, 0.400), segs=5, bevel_width=0.0, tilt_euler=(0.0, rod_tilt, 0.0)), "rod", "wood", "hand_prop")
    tip = (0.150 + 0.250 * math.sin(rod_tilt), -0.012, 0.400 + 0.250 * math.cos(rod_tilt))
    # G1: never a yellow ball under a vertical line; the droplet float is cream and wood and hangs below the shoulder.
    add_part(parts, make_beveled_box(0.004, 0.004, 0.350, (tip[0], tip[1], tip[2] - 0.175), bevel_width=0.0), "line", "cream", "sec_hang_float", smooth=False)
    add_part(parts, make_ellipsoid(0.016, 0.016, 0.026, (tip[0], tip[1], tip[2] - 0.370), u_seg=6, v_seg=5, taper_top=0.55), "float", "cream", "sec_hang_float")
    add_part(parts, make_beveled_cylinder(0.008, 0.005, 0.018, (tip[0], tip[1], tip[2] - 0.342), segs=5, bevel_width=0.0), "float_cap", "wood", "sec_hang_float")
    return parts


def build_resident_merchant_parts():
    # Drifter Sprite: a wine-coloured snail spirit carrying its spiral shell as its pack, with two small eye-stalk feelers.
    parts = []
    spirit_base(parts, "drifter", shape="stout", eyes="star")
    for side in (-1, 1):
        tip = (side * 0.064, -0.030, 0.600)
        add_part(parts, make_segment((side * 0.036, -0.010, 0.522), tip, 0.010, 0.007, segs=5), "feeler", "drifter", "head")
        add_part(parts, make_ellipsoid(0.016, 0.016, 0.016, tip, u_seg=6, v_seg=4), "feeler_tip", "drifter_tip", "head")
    pts, radii = [], []
    for i in range(24):
        f = i / 23
        a = 3.5 * math.pi - (1.0 - f) * 2.5 * math.pi
        r = 0.006 + 0.068 * f
        pts.append((0.0, 0.156 + r * math.sin(a), 0.300 + r * math.cos(a)))
        radii.append(0.010 + 0.050 * f)
    add_part(parts, make_tube(pts, radii, sides=8), "spiral_shell", "drifter_shell", "sec_heavy_shell")
    return parts


def build_resident_villager_a_parts():
    # Little Sprite: a sage seed spirit with a two-leaf sprout (G1: no tired face, sweat, tears or bow knots).
    parts = []
    spirit_base(parts, "seedling", belly="seedling_belly")
    add_part(parts, make_segment((0.0, 0.004, 0.528), (0.006, 0.004, 0.580), 0.007, 0.005, segs=5), "sprout_stem", "moss", "sec_soft_sprout")
    for side in (-1, 1):
        add_part(parts, make_ellipsoid(0.032, 0.008, 0.016, (side * 0.030, 0.004, 0.588), u_seg=6, v_seg=4, tilt_euler=(0.0, -side * 0.45, 0.0)), "sprout_leaf", "sprout_leaf", "sec_soft_sprout")
    return parts


def build_resident_villager_b_parts():
    # Little Sprite: a mist-sky droplet spirit with droplet ears (G1: no worried face or bow knots).
    parts = []
    spirit_base(parts, "mist", belly="mist_belly")
    for side in (-1, 1):
        # Hanging droplets: narrow where they meet the head, round at the bottom (not pointed upright ears).
        add_part(parts, make_ellipsoid(0.034, 0.025, 0.052, (side * 0.124, 0.006, 0.392), u_seg=6, v_seg=5, taper_top=0.55, tilt_euler=(0.0, -side * 0.22, 0.0)), "droplet_ear", "mist_ear", "sec_soft_ears")
    return parts


RESIDENT_SPECS = [
    # key, height, builder, idle amplitude
    ("resident-postman", 0.60, build_resident_postman_parts, 1.3),
    ("resident-stage", 0.60, build_resident_stage_parts, 0.8),
    ("resident-tasting", 0.57, build_resident_tasting_parts, 1.2),
    ("resident-books", 0.60, build_resident_books_parts, 0.7),
    ("resident-workshop", 0.57, build_resident_workshop_parts, 0.6),
    ("resident-fisher", 0.64, build_resident_fisher_parts, 0.5),
    ("resident-merchant", 0.58, build_resident_merchant_parts, 1.0),
    ("resident-villager-a", 0.55, build_resident_villager_a_parts, 0.9),
    ("resident-villager-b", 0.55, build_resident_villager_b_parts, 1.0),
]


def join_and_fit_height(parts, char_key: str, target_height: float):
    bpy.ops.object.select_all(action="DESELECT")
    for p in parts:
        p.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    mesh_obj = bpy.context.active_object
    mesh_obj.name = f"{char_key}_mesh"
    mesh_obj.data.name = f"{char_key}_geom"

    verts = mesh_obj.data.vertices
    min_z = min(v.co.z for v in verts)
    max_z = max(v.co.z for v in verts)
    cur_h = max_z - min_z
    scale_f = target_height / cur_h
    for v in verts:
        v.co.z = (v.co.z - min_z) * scale_f
        v.co.x *= scale_f
        v.co.y *= scale_f
    mesh_obj.data.update()

    mesh_obj.location = (0.0, 0.0, 0.0)
    mesh_obj.rotation_euler = (0.0, 0.0, 0.0)
    mesh_obj.scale = (1.0, 1.0, 1.0)
    # Secondary bone pivots are authored in part coordinates and must follow the same fit.
    mesh_obj["fit_scale"] = scale_f
    mesh_obj["fit_min_z"] = min_z
    return mesh_obj


def bake_ao_into_vertex_color(mesh_obj, char_key: str):
    bpy.ops.object.select_all(action="DESELECT")
    mesh_obj.select_set(True)
    bpy.context.view_layer.objects.active = mesh_obj

    mesh = mesh_obj.data
    if not mesh.uv_layers:
        mesh.uv_layers.new(name="UVMap")

    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66.0), island_margin=0.03)
    bpy.ops.object.mode_set(mode="OBJECT")

    ao_img = bpy.data.images.new(name=f"{char_key}_ao", width=512, height=512, alpha=False, float_buffer=False)
    ao_img.colorspace_settings.name = "Non-Color"

    mat = bpy.data.materials.new(name=f"{char_key}_mat")
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    nodes.clear()

    out_node = nodes.new(type="ShaderNodeOutputMaterial")
    bsdf = nodes.new(type="ShaderNodeBsdfPrincipled")
    bsdf.inputs["Metallic"].default_value = 0.0
    bsdf.inputs["Roughness"].default_value = 0.85

    vcol_node = nodes.new(type="ShaderNodeVertexColor")
    vcol_node.layer_name = "COLOR_0"
    links.new(vcol_node.outputs["Color"], bsdf.inputs["Base Color"])
    links.new(bsdf.outputs["BSDF"], out_node.inputs["Surface"])

    tex_node = nodes.new(type="ShaderNodeTexImage")
    tex_node.image = ao_img
    for n in nodes:
        n.select = False
    tex_node.select = True
    nodes.active = tex_node

    mesh.materials.clear()
    mesh.materials.append(mat)

    scene = bpy.context.scene
    prev_engine = scene.render.engine
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 32
    scene.cycles.bake_type = "AO"
    scene.render.bake.margin = 8
    scene.render.bake.use_clear = True

    bpy.ops.object.bake(type="AO")

    ao_path = f"{SOURCE_DIR}/ao_{char_key}.png"
    ao_img.filepath_raw = ao_path
    ao_img.file_format = "PNG"
    ao_img.save()

    pixels = list(ao_img.pixels)
    uv_layer = mesh.uv_layers.active.data
    col_attr = mesh.color_attributes["COLOR_0"].data

    for loop_idx in range(len(mesh.loops)):
        uv = uv_layer[loop_idx].uv
        px = min(511, max(0, int(uv.x * 511.0)))
        py = min(511, max(0, int(uv.y * 511.0)))
        ao_val = pixels[(py * 512 + px) * 4]
        ao = 0.82 + 0.18 * max(0.0, min(1.0, ao_val))
        c = col_attr[loop_idx].color
        col_attr[loop_idx].color = (
            min(1.0, c[0] * ao),
            min(1.0, c[1] * ao),
            min(1.0, c[2] * ao),
            1.0,
        )

    nodes.remove(tex_node)
    bpy.data.images.remove(ao_img)
    while len(mesh.uv_layers) > 0:
        mesh.uv_layers.remove(mesh.uv_layers[0])

    scene.render.engine = prev_engine


def create_armature_and_bind(mesh_obj, char_key: str, shoulder_x=0.092, shoulder_z=0.30, hip_x=0.052):
    arm_data = bpy.data.armatures.new(f"{char_key}_armature_data")
    arm_obj = bpy.data.objects.new(f"{char_key}", arm_data)
    bpy.context.collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="EDIT")

    eb = arm_data.edit_bones
    # Neck and shoulder pivots are authored in part coordinates, so they follow the height fit like the mesh does.
    # The legs stay at the fixed hip height the walk clip's foot-grounding check is written for.
    scale_f, min_z = mesh_obj["fit_scale"], mesh_obj["fit_min_z"]
    fit = lambda x, y, z: Vector((x * scale_f, y * scale_f, (z - min_z) * scale_f))

    b_root = eb.new("root")
    b_root.head = (0.0, 0.0, 0.0)
    b_root.tail = (0.0, 0.0, 0.10)
    b_root.use_deform = True

    b_body = eb.new("body")
    b_body.head = (0.0, 0.0, 0.12)
    b_body.tail = fit(0.0, 0.0, 0.34)
    b_body.parent = b_root
    b_body.use_deform = True

    b_head = eb.new("head")
    b_head.head = fit(0.0, 0.0, 0.34)
    b_head.tail = fit(0.0, 0.0, 0.56)
    b_head.parent = b_body
    b_head.use_deform = True

    for side, suffix in ((-1, "r"), (1, "l")):
        b_arm = eb.new(f"arm_{suffix}")
        b_arm.head = fit(side * shoulder_x, 0.0, shoulder_z)
        b_arm.tail = fit(side * (shoulder_x + 0.042), 0.0, shoulder_z - 0.095)
        b_arm.parent = b_body
        b_arm.use_deform = True

        b_leg = eb.new(f"leg_{suffix}")
        b_leg.head = (side * hip_x, 0.0, 0.12)
        b_leg.tail = (side * hip_x, 0.0, 0.01)
        b_leg.parent = b_root
        b_leg.use_deform = True

    b_prop = eb.new("hand_prop")
    b_prop.head = fit(shoulder_x + 0.042, -0.012, shoulder_z - 0.095)
    b_prop.tail = fit(shoulder_x + 0.042, -0.012, shoulder_z - 0.015)
    b_prop.parent = eb["arm_l"]
    b_prop.use_deform = True

    for name, parent, pivot, tip in SECONDARY_BONES.get(char_key, []):
        head = Vector((pivot[0] * scale_f, pivot[1] * scale_f, (pivot[2] - min_z) * scale_f))
        tail = Vector((tip[0] * scale_f, tip[1] * scale_f, (tip[2] - min_z) * scale_f))
        # glTF joints carry no length, so the runtime reads it (in millimetres) from the name.
        final_name = f"{name}_{round((tail - head).length * 1000):03d}"
        b_sec = eb.new(final_name)
        b_sec.head = head
        b_sec.tail = tail
        b_sec.parent = eb[parent]
        b_sec.use_deform = True
        group = mesh_obj.vertex_groups.get(name)
        assert group is not None, f"{char_key}: no part is bound to {name}"
        group.name = final_name

    # Align bone roll so every bone has local Z pointing forward (-Y) and local X pointing sideways (+X)
    for b in eb:
        b.align_roll(Vector((0.0, -1.0, 0.0)))

    bpy.ops.object.mode_set(mode="OBJECT")

    mesh_obj.parent = arm_obj
    mod = mesh_obj.modifiers.new(name="Armature", type="ARMATURE")
    mod.object = arm_obj
    return arm_obj


# Secondary bones (T026-C): parts that hang or sit loosely get their own bone. The baked clips never key them;
# client/src/scenes/spring-bones.ts drives them at runtime so cloth, hair, hats and bags lag behind the body,
# each with its own weight. The middle word of the name is the material the runtime looks up.
# (name, parent bone, pivot, tip) in part coordinates, before the height fit.
SECONDARY_BONES = {
    "player": [
        ("sec_shell_cap", "head", (0.0, 0.010, 0.590), (0.0, 0.010, 0.640)),
        ("sec_soft_cape", "body", (0.0, 0.060, 0.240), (0.0, 0.100, 0.100)),
    ],
    "char-a": [
        ("sec_cloth_mane", "body", (0.0, 0.110, 0.318), (0.0, 0.140, 0.140)),
        ("sec_hair_tuft", "head", (0.0, -0.040, 0.548), (0.0, -0.080, 0.598)),
        ("sec_cloth_flag", "hand_prop", (0.186, -0.004, 0.428), (0.330, -0.004, 0.428)),
    ],
    "char-b": [
        ("sec_soft_tuft", "head", (0.0, 0.010, 0.560), (0.0, 0.010, 0.614)),
        ("sec_cloth_cloak", "body", (0.0, 0.120, 0.262), (0.0, 0.150, 0.150)),
    ],
    "char-c": [
        ("sec_hang_satchel", "body", (-0.066, -0.108, 0.212), (-0.074, -0.106, 0.120)),
        ("sec_soft_tufts", "head", (0.0, 0.006, 0.580), (0.0, 0.010, 0.650)),
    ],
    "char-d": [
        ("sec_hang_pouch", "body", (-0.074, -0.098, 0.168), (-0.074, -0.100, 0.108)),
        ("sec_heavy_hammer", "hand_prop", (0.160, -0.012, 0.205), (0.188, -0.012, 0.345)),
    ],
    "resident-postman": [("sec_hang_lantern", "hand_prop", (0.126, -0.012, 0.190), (0.134, -0.030, 0.092))],
    "resident-stage": [
        ("sec_soft_leaf", "head", (0.0, 0.0, 0.520), (0.0, 0.0, 0.620)),
        ("sec_heavy_ladder", "hand_prop", (0.126, -0.012, 0.190), (0.166, -0.024, 0.470)),
    ],
    "resident-tasting": [("sec_soft_ears", "head", (0.0, 0.006, 0.500), (0.0, 0.006, 0.556))],
    "resident-books": [("sec_soft_tail", "body", (0.0, 0.092, 0.180), (0.0, 0.140, 0.150))],
    "resident-workshop": [("sec_heavy_tongs", "hand_prop", (0.130, -0.012, 0.190), (0.147, -0.028, 0.380))],
    "resident-fisher": [
        ("sec_soft_hat", "head", (0.0, 0.0, 0.530), (0.0, 0.0, 0.600)),
        ("sec_hang_float", "hand_prop", (0.2357, -0.012, 0.6348), (0.2357, -0.012, 0.2600)),
    ],
    "resident-merchant": [("sec_heavy_shell", "body", (0.0, 0.092, 0.330), (0.0, 0.150, 0.200))],
    "resident-villager-a": [("sec_soft_sprout", "head", (0.0, 0.004, 0.526), (0.006, 0.004, 0.590))],
    "resident-villager-b": [("sec_soft_ears", "head", (0.0, 0.004, 0.480), (0.0, 0.004, 0.400))],
}

# The game moves characters at 1.4 units per second (client/src/core/world/move.ts). The walk clip plants each
# foot for half a cycle and slides it back at exactly that speed, so the foot stays put on the ground.
WALK_SPEED = 1.4
WALK_FRAMES = 10
WALK_STRIDE = WALK_SPEED * (WALK_FRAMES / 24.0) / 2.0
WALK_SWING = 0.50
WALK_LIFT = 0.034
HIP_HEIGHT = 0.12


def walk_leg_pose(cycle: float):
    """Leg pose at a point of the walk cycle (0..1): (pitch, forward shift, downward shift) in bone space."""
    cycle %= 1.0
    if cycle < 0.5:
        forward, lift = WALK_STRIDE * (0.5 - cycle / 0.5), 0.0
    else:
        t = (cycle - 0.5) / 0.5
        forward, lift = WALK_STRIDE * (t * t * (3.0 - 2.0 * t) - 0.5), WALK_LIFT * math.sin(math.pi * t)
    pitch = WALK_SWING * forward / (WALK_STRIDE / 2.0)
    # The foot swings on the hip, so rotation alone moves it HIP_HEIGHT * sin(pitch) forward and lifts it.
    return pitch, forward - HIP_HEIGHT * math.sin(pitch), HIP_HEIGHT * (1.0 - math.cos(pitch)) - lift


# Idle temperament (T019): same neutral clip, only amplitude differs per resident.
# Lumi bounces, Moka sways gently, Echo and Or stay still. Talk/walk stay shared so reactions remain neutral.
IDLE_AMPLITUDE = {"char-a": 1.5, "char-b": 1.0, "char-c": 0.7, "char-d": 0.6, **{key: amplitude for key, _, _, amplitude in RESIDENT_SPECS}}


def apply_pose_at_phase(arm_obj, clip_name: str, phase: float, idle_amp: float = 1.0):
    s1 = math.sin(phase)
    c1 = math.cos(phase)
    s2 = math.sin(phase * 2.0)

    for pb in arm_obj.pose.bones:
        pb.location = (0.0, 0.0, 0.0)
        pb.rotation_euler = (0.0, 0.0, 0.0)
        pb.scale = (1.0, 1.0, 1.0)

    arm_obj.pose.bones["root"].location = (0.0, 0.0, 0.0)

    if clip_name == "idle":
        # Note: along bone axis is local Y; pitch forward/back is local X; roll sideways is local Z
        k = idle_amp
        arm_obj.pose.bones["body"].location = (0.0, 0.008 * k * s1, 0.0)
        arm_obj.pose.bones["body"].rotation_euler = (0.04 * k * s1, 0.0, 0.03 * k * c1)
        arm_obj.pose.bones["head"].rotation_euler = (-0.06 * k * s1, 0.04 * k * s1, 0.04 * k * c1)
        arm_obj.pose.bones["arm_l"].rotation_euler = (0.08 * k * s1, 0.0, 0.04 * k * (1.0 - c1))
        arm_obj.pose.bones["arm_r"].rotation_euler = (-0.08 * k * s1, 0.0, -0.04 * k * (1.0 - c1))
    elif clip_name == "walk":
        cycle = phase / math.tau
        # The body is highest when the planted leg is upright and lowest when the feet change over.
        bounce = 0.014 * (0.5 - 0.5 * math.cos(2.0 * phase))
        arm_obj.pose.bones["body"].location = (0.0, bounce, 0.0)
        arm_obj.pose.bones["body"].rotation_euler = (0.10, 0.08 * c1, 0.04 * c1)
        arm_obj.pose.bones["head"].rotation_euler = (-0.05 - 0.03 * math.cos(2.0 * phase), -0.05 * c1, -0.03 * c1)
        for bone_name, offset in (("leg_l", 0.0), ("leg_r", 0.5)):
            pitch, forward, down = walk_leg_pose(cycle + offset)
            arm_obj.pose.bones[bone_name].rotation_euler = (pitch, 0.0, 0.0)
            arm_obj.pose.bones[bone_name].location = (0.0, down, forward)
        arm_obj.pose.bones["arm_l"].rotation_euler = (-0.55 * c1, 0.0, 0.0)
        arm_obj.pose.bones["arm_r"].rotation_euler = (0.55 * c1, 0.0, 0.0)
    elif clip_name == "talk":
        nod = 0.14 * math.sin(phase * 2.0)
        tilt = 0.08 * s1
        arm_obj.pose.bones["body"].location = (0.0, 0.006 * abs(s2), 0.0)
        arm_obj.pose.bones["body"].rotation_euler = (0.04 * s2, 0.04 * s1, 0.0)
        arm_obj.pose.bones["head"].rotation_euler = (nod, 0.05 * s1, tilt)
        arm_obj.pose.bones["arm_l"].rotation_euler = (0.32 * (0.5 - 0.5 * c1), 0.0, 0.10 * s1)
        arm_obj.pose.bones["arm_r"].rotation_euler = (0.22 * (0.5 - 0.5 * math.cos(phase * 2.0)), 0.0, -0.08 * s1)


def bake_three_actions(arm_obj, char_key: str):
    bpy.ops.object.select_all(action="DESELECT")
    arm_obj.select_set(True)
    bpy.context.view_layer.objects.active = arm_obj

    if not arm_obj.animation_data:
        arm_obj.animation_data_create()

    for pb in arm_obj.pose.bones:
        pb.rotation_mode = "XYZ"

    clips = [
        ("idle", 48),
        ("walk", WALK_FRAMES),
        ("talk", 38),
    ]
    animated = [pb for pb in arm_obj.pose.bones if not pb.name.startswith("sec_")]

    for clip_name, end_frame in clips:
        act = bpy.data.actions.new(name=f"{char_key}_{clip_name}")
        act.use_fake_user = True
        arm_obj.animation_data.action = act
        if hasattr(arm_obj.animation_data, "action_slot") and arm_obj.animation_data.action_slot is None:
            if len(act.slots) > 0:
                arm_obj.animation_data.action_slot = act.slots[0]

        for f in range(0, end_frame + 1):
            phase = (f / end_frame) * math.tau
            apply_pose_at_phase(arm_obj, clip_name, phase, IDLE_AMPLITUDE.get(char_key, 1.0))
            for pb in animated:
                pb.keyframe_insert(data_path="location", frame=f)
                pb.keyframe_insert(data_path="rotation_euler", frame=f)
                pb.keyframe_insert(data_path="scale", frame=f)
            if clip_name == "walk" and f <= WALK_FRAMES // 2:
                # Grounding check: while planted, the left foot must move back at walking speed and stay on the floor.
                bpy.context.view_layer.update()
                foot = arm_obj.matrix_world @ arm_obj.pose.bones["leg_l"].matrix @ Vector((0.0, HIP_HEIGHT, 0.0))
                travelled = WALK_SPEED * f / 24.0
                assert abs(-foot.y - (WALK_STRIDE / 2.0 - travelled)) < 0.001 and abs(foot.z) < 0.001, f"{char_key}: planted foot slips at frame {f}: {tuple(foot)}"

        track = arm_obj.animation_data.nla_tracks.new()
        track.name = clip_name
        strip = track.strips.new(name=clip_name, start=0, action=act)
        strip.name = clip_name
        track.mute = False

    arm_obj.animation_data.action = None
    # Mute NLA tracks during static preview renders so rest pose is evaluated cleanly;
    # export_character_glb unmutes them before export!
    for tr in arm_obj.animation_data.nla_tracks:
        tr.mute = True
    for pb in arm_obj.pose.bones:
        pb.location = (0.0, 0.0, 0.0)
        pb.rotation_euler = (0.0, 0.0, 0.0)
        pb.scale = (1.0, 1.0, 1.0)


def export_character_glb(arm_obj, mesh_obj, char_key: str) -> str:
    bpy.ops.object.select_all(action="DESELECT")
    arm_obj.select_set(True)
    mesh_obj.select_set(True)
    bpy.context.view_layer.objects.active = arm_obj

    for tr in arm_obj.animation_data.nla_tracks:
        tr.mute = False

    out_path = f"{EXPORT_DIR}/{char_key}.glb"
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=False,
        export_texcoords=False,
        export_normals=True,
        export_attributes=True,
        export_skins=True,
        export_all_influences=False,
        export_animations=True,
        export_animation_mode="NLA_TRACKS",
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
        export_draco_position_quantization=14,
        export_draco_normal_quantization=10,
        export_draco_texcoord_quantization=12,
        export_draco_color_quantization=12,
        export_draco_generic_quantization=12,
    )

    for tr in arm_obj.animation_data.nla_tracks:
        tr.mute = True
    return out_path


# Palette entries each GLB must still carry after Draco and AO (checked on the re-imported file).
CHAR_REP_COLORS = {key: [(label, PALETTE[label]) for label in labels] for key, labels in {
        "player": ("pearl", "crack_gold", "starlight", "nebula", "hatchling"),
        "char-a": ("a", "a_mane", "a_cream"),
        "char-b": ("b", "wool", "b_face", "b_horn"),
        "char-c": ("c", "c_wing", "c_disc", "lens"),
        "char-d": ("d", "d_deep", "bronze", "plastron"),
        "resident-postman": ("wisp", "wisp_light"),
        "resident-stage": ("moss", "moss_leaf"),
        "resident-tasting": ("peach", "peach_cloud"),
        "resident-books": ("archive",),
        "resident-workshop": ("ore",),
        "resident-fisher": ("shore", "lotus"),
        "resident-merchant": ("drifter", "drifter_shell"),
        "resident-villager-a": ("seedling",),
        "resident-villager-b": ("mist",),
}.items()}


def verify_glb_colors(glb_path: str, char_key: str):
    prev_objs = set(bpy.data.objects)
    prev_meshes = set(bpy.data.meshes)
    prev_mats = set(bpy.data.materials)
    prev_arms = set(bpy.data.armatures)
    prev_actions = set(bpy.data.actions)
    prev_active = bpy.context.view_layer.objects.active
    prev_sel = [o for o in bpy.data.objects if o.select_get()]

    bpy.ops.import_scene.gltf(filepath=glb_path)

    new_objs = set(bpy.data.objects) - prev_objs
    imp_mesh_objs = [o for o in new_objs if o.type == "MESH" and len(o.data.color_attributes) > 0]
    if not imp_mesh_objs:
        print(f"[COLOR VERIFY FAIL] COLOR_0 missing on imported mesh in {glb_path}")
        sys.exit(1)

    linear_colors = []
    for mo in imp_mesh_objs:
        ca = mo.data.color_attributes.get("COLOR_0") or mo.data.color_attributes[0]
        for item in ca.data:
            c = item.color
            linear_colors.append((c[0], c[1], c[2]))

    for o in new_objs:
        bpy.data.objects.remove(o, do_unlink=True)
    for m in set(bpy.data.meshes) - prev_meshes:
        bpy.data.meshes.remove(m, do_unlink=True)
    for mat in set(bpy.data.materials) - prev_mats:
        bpy.data.materials.remove(mat, do_unlink=True)
    for arm in set(bpy.data.armatures) - prev_arms:
        bpy.data.armatures.remove(arm, do_unlink=True)
    for act in set(bpy.data.actions) - prev_actions:
        bpy.data.actions.remove(act, do_unlink=True)

    bpy.ops.object.select_all(action="DESELECT")
    for o in prev_sel:
        if o.name in bpy.data.objects:
            o.select_set(True)
    if prev_active and prev_active.name in bpy.data.objects:
        bpy.context.view_layer.objects.active = prev_active

    results = {}
    for label, hex_str in CHAR_REP_COLORS.get(char_key, []):
        exp_rl, exp_gl, exp_bl, _ = hex_to_linear_rgba(hex_str, 1.0)
        exp_r, exp_g, exp_b = hex_to_srgb_255(hex_str)

        best_lin = min(
            linear_colors,
            key=lambda c: (c[0] - exp_rl) ** 2 + (c[1] - exp_gl) ** 2 + (c[2] - exp_bl) ** 2,
        )
        srgb_r_f = linear_to_srgb(best_lin[0]) * 255.0
        srgb_g_f = linear_to_srgb(best_lin[1]) * 255.0
        srgb_b_f = linear_to_srgb(best_lin[2]) * 255.0
        meas_r = int(round(srgb_r_f))
        meas_g = int(round(srgb_g_f))
        meas_b = int(round(srgb_b_f))
        meas_hex = f"#{meas_r:02X}{meas_g:02X}{meas_b:02X}"

        max_diff = max(
            abs(srgb_r_f - exp_r),
            abs(srgb_g_f - exp_g),
            abs(srgb_b_f - exp_b),
        )
        print(
            f"[COLOR VERIFY] {char_key:9s} | {label:9s} | palette={hex_str} ({exp_r:3d},{exp_g:3d},{exp_b:3d}) "
            f"| measured={meas_hex} ({srgb_r_f:6.2f},{srgb_g_f:6.2f},{srgb_b_f:6.2f}) "
            f"| linear=({best_lin[0]:.4f},{best_lin[1]:.4f},{best_lin[2]:.4f}) | max_diff={max_diff:.2f}/255"
        )
        if max_diff > 6.0:
            print(f"[COLOR VERIFY FAIL] {char_key} ({label}): max_diff {max_diff:.2f}/255 exceeds ?6/255")
            sys.exit(1)
        results[label] = {
            "paletteHex": hex_str,
            "measuredHex": meas_hex,
            "measuredSrgb255": [round(srgb_r_f, 2), round(srgb_g_f, 2), round(srgb_b_f, 2)],
            "measuredLinear": [round(best_lin[0], 4), round(best_lin[1], 4), round(best_lin[2], 4)],
            "maxDiff255": round(max_diff, 2),
        }
    return results


def inspect_glb(glb_path: str, mesh_obj, char_key: str, max_tri: int, max_kib: int):
    file_bytes = os.path.getsize(glb_path)
    with open(glb_path, "rb") as f:
        magic, version, length = struct.unpack("<4sII", f.read(12))
        assert magic == b"glTF" and version == 2
        chunk_len, chunk_type = struct.unpack("<I4s", f.read(8))
        assert chunk_type == b"JSON"
        gltf_json = json.loads(f.read(chunk_len).decode("utf-8"))

    anim_names = [a.get("name") for a in gltf_json.get("animations", [])]
    skins = gltf_json.get("skins", [])
    joint_count = len(skins[0].get("joints", [])) if skins else 0
    extensions_used = gltf_json.get("extensionsUsed", [])
    meshes = gltf_json.get("meshes", [])
    prim_count = sum(len(m.get("primitives", [])) for m in meshes)
    mat_count = len(gltf_json.get("materials", []))
    has_color0 = any(
        "COLOR_0" in p.get("attributes", {})
        for m in meshes
        for p in m.get("primitives", [])
    )

    verts = mesh_obj.data.vertices
    xs = [v.co.x for v in verts]
    ys = [v.co.z for v in verts]
    zs = [-v.co.y for v in verts]
    tris = len(mesh_obj.data.polygons)
    kib = round(file_bytes / 1024.0, 2)

    assert tris <= max_tri, f"Triangle count {tris} exceeds budget {max_tri} for {glb_path}"
    assert file_bytes <= max_kib * 1024, f"File size {file_bytes} exceeds budget {max_kib} KiB for {glb_path}"
    assert set(anim_names) == {"idle", "walk", "talk"}, f"Missing expected clips in {glb_path}: {anim_names}"
    assert joint_count <= 16, f"Joint count {joint_count} exceeds 16 deform bones in {glb_path}"
    assert has_color0, f"COLOR_0 missing in {glb_path}"
    assert "KHR_draco_mesh_compression" in extensions_used, f"Draco missing in {glb_path}"

    color_verify = verify_glb_colors(glb_path, char_key)

    info = {
        "bytes": file_bytes,
        "kib": kib,
        "triangles": tris,
        "primitives": prim_count,
        "materials": mat_count,
        "joints": joint_count,
        "clips": anim_names,
        "hasColor0": has_color0,
        "colorAttributeType": "FLOAT_COLOR",
        "draco": True,
        "bounds": {
            "min": [round(min(xs), 4), round(min(ys), 4), round(min(zs), 4)],
            "max": [round(max(xs), 4), round(max(ys), 4), round(max(zs), 4)],
            "size": [
                round(max(xs) - min(xs), 4),
                round(max(ys) - min(ys), 4),
                round(max(zs) - min(zs), 4),
            ],
        },
        "colorVerification": color_verify,
    }
    print(f"[GLB VERIFY] {os.path.basename(glb_path)} -> {json.dumps(info)}")
    return info


def aim_camera_at(cam_obj, loc, target):
    cam_obj.location = Vector(loc)
    direction = Vector(target) - Vector(loc)
    rot_quat = direction.to_track_quat("-Z", "Y")
    cam_obj.rotation_euler = rot_quat.to_euler()


def setup_preview_helpers(scene):
    scene.render.engine = "BLENDER_EEVEE"
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"
    scene.render.film_transparent = False

    if not scene.world:
        scene.world = bpy.data.worlds.new("PreviewWorld")
    bg_node = scene.world.node_tree.nodes.get("Background")
    if bg_node:
        bg_node.inputs[0].default_value = hex_to_linear_rgba("#F5EDE0", 1.0)
        bg_node.inputs[1].default_value = 0.72

    helper_col = bpy.data.collections.new("PreviewHelpers")
    scene.collection.children.link(helper_col)

    def link_helper(obj):
        for c in list(obj.users_collection):
            c.objects.unlink(obj)
        helper_col.objects.link(obj)
        return obj

    bm_guide = bmesh.new()
    b_gx = make_beveled_box(0.56, 0.008, 0.004, (0.0, 0.0, -0.002), bevel_width=0.0)
    b_gy = make_beveled_box(0.010, 0.14, 0.006, (0.0, 0.0, 0.0), bevel_width=0.0)
    b_pole = make_beveled_box(0.010, 0.010, 1.00, (-0.26, 0.0, 0.50), bevel_width=0.0)
    b_t50 = make_beveled_box(0.036, 0.010, 0.006, (-0.25, 0.0, 0.50), bevel_width=0.0)
    b_t60 = make_beveled_box(0.048, 0.010, 0.007, (-0.245, 0.0, 0.60), bevel_width=0.0)
    b_t100 = make_beveled_box(0.048, 0.010, 0.007, (-0.245, 0.0, 1.00), bevel_width=0.0)

    mesh_guide = bpy.data.meshes.new("guide_mesh")
    for sub_bm in (b_gx, b_gy, b_pole, b_t50, b_t60, b_t100):
        for v in sub_bm.verts:
            bm_guide.verts.new(v.co)
        bm_guide.verts.ensure_lookup_table()
        offset = len(bm_guide.verts) - len(sub_bm.verts)
        for f in sub_bm.faces:
            bm_guide.faces.new([bm_guide.verts[offset + v.index] for v in f.verts])
        sub_bm.free()

    bm_guide.to_mesh(mesh_guide)
    bm_guide.free()

    guide_obj = bpy.data.objects.new("GuideRuler", mesh_guide)
    link_helper(guide_obj)
    guide_mat = bpy.data.materials.new("GuideMat")
    guide_bsdf = guide_mat.node_tree.nodes.get("Principled BSDF")
    if guide_bsdf:
        guide_bsdf.inputs["Base Color"].default_value = hex_to_linear_rgba("#3B2A22", 1.0)
        guide_bsdf.inputs["Roughness"].default_value = 0.9
    guide_obj.data.materials.append(guide_mat)

    sun_data = bpy.data.lights.new("KeySun", type="SUN")
    sun_data.energy = 1.35
    sun_obj = bpy.data.objects.new("KeySun", sun_data)
    sun_obj.rotation_euler = (math.radians(52), math.radians(-18), math.radians(32))
    link_helper(sun_obj)

    fill_data = bpy.data.lights.new("FillSun", type="SUN")
    fill_data.energy = 0.45
    fill_obj = bpy.data.objects.new("FillSun", fill_data)
    fill_obj.rotation_euler = (math.radians(65), math.radians(25), math.radians(-140))
    link_helper(fill_obj)

    cam_data = bpy.data.cameras.new("PreviewCam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = 0.78
    cam_obj = bpy.data.objects.new("PreviewCam", cam_data)
    link_helper(cam_obj)
    scene.camera = cam_obj

    return helper_col, cam_obj, cam_data, bg_node


def cleanup_preview_helpers(helper_col):
    for obj in list(helper_col.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    bpy.data.collections.remove(helper_col)


def render_character_preview(arm_obj, mesh_obj, char_key: str):
    scene = bpy.context.scene
    scene.render.resolution_x = 512
    scene.render.resolution_y = 512
    helper_col, cam_obj, cam_data, bg_node = setup_preview_helpers(scene)

    views = [
        ("front", (0.0, -2.0, 0.34), (0.0, 0.0, 0.34), 0.78),
        ("side", (2.0, 0.0, 0.34), (0.0, 0.0, 0.34), 0.78),
        ("quarter", (1.35, -1.35, 1.15), (0.0, 0.0, 0.31), 0.80),
    ]

    temp_paths = {}
    for vname, loc, target, oscale in views:
        aim_camera_at(cam_obj, loc, target)
        cam_data.ortho_scale = oscale
        tpath = f"{SOURCE_DIR}/_tmp_{char_key}_{vname}.png"
        scene.render.filepath = tpath
        bpy.ops.render.render(write_still=True)
        temp_paths[vname] = tpath

    orig_mat = mesh_obj.data.materials[0]
    sil_mat = bpy.data.materials.new("SilMat")
    snodes = sil_mat.node_tree.nodes
    slinks = sil_mat.node_tree.links
    snodes.clear()
    sout = snodes.new("ShaderNodeOutputMaterial")
    semit = snodes.new("ShaderNodeEmission")
    semit.inputs["Color"].default_value = (1.0, 1.0, 1.0, 1.0)
    semit.inputs["Strength"].default_value = 1.0
    slinks.new(semit.outputs["Emission"], sout.inputs["Surface"])
    mesh_obj.data.materials[0] = sil_mat

    if bg_node:
        bg_node.inputs[0].default_value = (0.04, 0.04, 0.05, 1.0)
        bg_node.inputs[1].default_value = 1.0
    aim_camera_at(cam_obj, (0.0, -2.0, 0.34), (0.0, 0.0, 0.34))
    cam_data.ortho_scale = 0.78
    tpath_sil = f"{SOURCE_DIR}/_tmp_{char_key}_sil.png"
    scene.render.filepath = tpath_sil
    bpy.ops.render.render(write_still=True)
    temp_paths["sil"] = tpath_sil

    mesh_obj.data.materials[0] = orig_mat

    comp_img = bpy.data.images.new(f"{char_key}_preview", width=1024, height=1024, alpha=True)
    comp_pixels = [0.0] * (1024 * 1024 * 4)

    quadrants = [
        ("front", 0, 512),
        ("side", 512, 512),
        ("quarter", 0, 0),
        ("sil", 512, 0),
    ]
    for qname, ox, oy in quadrants:
        qimg = bpy.data.images.load(temp_paths[qname])
        qpixels = list(qimg.pixels)
        for y in range(512):
            src_row = (y * 512) * 4
            dst_row = ((oy + y) * 1024 + ox) * 4
            comp_pixels[dst_row : dst_row + 512 * 4] = qpixels[src_row : src_row + 512 * 4]
        bpy.data.images.remove(qimg)

    comp_img.pixels = comp_pixels
    out_preview = f"{PREVIEW_DIR}/{char_key}.png"
    comp_img.filepath_raw = out_preview
    comp_img.file_format = "PNG"
    comp_img.save()
    bpy.data.images.remove(comp_img)

    cleanup_preview_helpers(helper_col)
    print(f"[PREVIEW] Saved {out_preview}")
    return temp_paths


def render_action_strips(arm_obj, char_key: str):
    scene = bpy.context.scene
    scene.render.resolution_x = 256
    scene.render.resolution_y = 256
    helper_col, cam_obj, cam_data, bg_node = setup_preview_helpers(scene)
    aim_camera_at(cam_obj, (1.25, -1.45, 1.05), (0.0, 0.0, 0.30))
    cam_data.ortho_scale = 0.72

    clip_frames = [
        ("idle", [0, 12, 24, 36]),
        ("walk", [0, 5, 10, 14]),
        ("talk", [0, 9, 19, 28]),
    ]

    sheet = bpy.data.images.new("action_strips", width=1024, height=768, alpha=True)
    sheet_pixels = [0.0] * (1024 * 768 * 4)

    for row_idx, (cname, frames) in enumerate(clip_frames):
        oy = (2 - row_idx) * 256
        for tr in arm_obj.animation_data.nla_tracks:
            tr.mute = (tr.name != cname)
        for col_idx, f_num in enumerate(frames):
            ox = col_idx * 256
            scene.frame_set(f_num)
            bpy.context.view_layer.update()
            tpath = f"{SOURCE_DIR}/_tmp_act_{cname}_{col_idx}.png"
            scene.render.filepath = tpath
            bpy.ops.render.render(write_still=True)
            timg = bpy.data.images.load(tpath)
            tpix = list(timg.pixels)
            for y in range(256):
                srow = (y * 256) * 4
                drow = ((oy + y) * 1024 + ox) * 4
                sheet_pixels[drow : drow + 256 * 4] = tpix[srow : srow + 256 * 4]
            bpy.data.images.remove(timg)
            os.remove(tpath)

    for tr in arm_obj.animation_data.nla_tracks:
        tr.mute = True
    scene.frame_set(0)
    for pb in arm_obj.pose.bones:
        pb.location = (0.0, 0.0, 0.0)
        pb.rotation_euler = (0.0, 0.0, 0.0)
        pb.scale = (1.0, 1.0, 1.0)

    out_path = f"{PREVIEW_DIR}/action-strips-{char_key}.png"
    sheet.pixels = sheet_pixels
    sheet.filepath_raw = out_path
    sheet.file_format = "PNG"
    sheet.save()
    bpy.data.images.remove(sheet)
    cleanup_preview_helpers(helper_col)
    print(f"[PREVIEW] Saved {out_path}")


def render_before_after(mesh_obj, arm_obj, char_key):
    scene = bpy.context.scene
    scene.render.resolution_x = 160
    scene.render.resolution_y = 120
    helper_col, cam_obj, cam_data, bg_node = setup_preview_helpers(scene)
    bpy.data.objects["GuideRuler"].hide_render = True
    aim_camera_at(cam_obj, (10.0, -10.0, 10.0 * math.tan(math.radians(35)) * math.sqrt(2) + 0.30), (0.0, 0.0, 0.30))
    cam_data.ortho_scale = 1.80
    bpy.ops.import_scene.gltf(filepath=f"{SOURCE_DIR}/_before/{char_key}.glb")
    old_objects = list(bpy.context.selected_objects)
    old_mesh = next(obj for obj in old_objects if obj.type == "MESH")
    old_arm = next(obj for obj in old_objects if obj.type == "ARMATURE")
    if old_arm.animation_data:
        old_arm.animation_data.action = None
        for track in old_arm.animation_data.nla_tracks:
            track.mute = True
    sil_mat = bpy.data.materials.new("CompareSilhouette")
    sil_mat.use_nodes = True
    nodes = sil_mat.node_tree.nodes
    nodes.clear()
    output = nodes.new("ShaderNodeOutputMaterial")
    emission = nodes.new("ShaderNodeEmission")
    emission.inputs["Color"].default_value = (0.04, 0.04, 0.05, 1.0)
    sil_mat.node_tree.links.new(emission.outputs[0], output.inputs["Surface"])
    pixels = [1.0] * (1280 * 720 * 4)
    for col, current in enumerate((old_mesh, mesh_obj)):
        old_mesh.hide_render = col != 0
        mesh_obj.hide_render = col != 1
        original_mat = current.data.materials[0]
        for silhouette in (False, True):
            if silhouette:
                current.data.materials[0] = sil_mat
            temp = f"{SOURCE_DIR}/_tmp_compare.png"
            scene.render.filepath = temp
            bpy.ops.render.render(write_still=True)
            img = bpy.data.images.load(temp, check_existing=False)
            src = list(img.pixels)
            bpy.data.images.remove(img)
            os.remove(temp)
            if col == 0 and not silhouette:
                pixels = src[:4] * (1280 * 720)
            if silhouette:
                current.data.materials[0] = original_mat
                for y in range(120):
                    start = ((y * 1280) + col * 640 + 240) * 4
                    pixels[start:start + 640] = src[y * 640:(y + 1) * 640]
            else:
                for y in range(120):
                    start = (((y + 600) * 1280) + col * 640 + 240) * 4
                    pixels[start:start + 640] = src[y * 640:(y + 1) * 640]
                    for x in range(160):
                        rgba = src[(y * 160 + x) * 4:(y * 160 + x + 1) * 4]
                        for dy in range(4):
                            start = (((120 + y * 4 + dy) * 1280) + col * 640 + x * 4) * 4
                            pixels[start:start + 16] = rgba * 4
    mesh_obj.hide_render = False
    sheet = bpy.data.images.new("before_after", width=1280, height=720, alpha=True)
    sheet.pixels = pixels
    sheet.filepath_raw = f"{SOURCE_DIR}/_before/{char_key}.png"
    sheet.file_format = "PNG"
    sheet.save()
    bpy.data.images.remove(sheet)
    for obj in old_objects:
        bpy.data.objects.remove(obj, do_unlink=True)
    cleanup_preview_helpers(helper_col)


def stitch_lineup_sheets(all_temp_paths: dict):
    sil_sheet = bpy.data.images.new("silhouette_lineup", width=1024, height=512, alpha=True)
    sil_pixels = [0.04, 0.04, 0.05, 1.0] * (1024 * 512)

    main_four = ["char-a", "char-b", "char-c", "char-d"]
    for idx, key in enumerate(main_four):
        img = bpy.data.images.load(all_temp_paths[key]["sil"])
        img.scale(256, 256)
        pix = list(img.pixels)
        ox = idx * 256
        oy = 256
        for y in range(256):
            srow = (y * 256) * 4
            drow = ((oy + y) * 1024 + ox) * 4
            sil_pixels[drow : drow + 256 * 4] = pix[srow : srow + 256 * 4]
        bpy.data.images.remove(img)

    all_six = ["player", "char-a", "char-b", "char-c", "char-d", "resident-postman"]
    for idx, key in enumerate(all_six):
        img = bpy.data.images.load(all_temp_paths[key]["sil"])
        img.scale(170, 170)
        pix = list(img.pixels)
        ox = idx * 170 + 2
        oy = 43
        for y in range(170):
            srow = (y * 170) * 4
            drow = ((oy + y) * 1024 + ox) * 4
            sil_pixels[drow : drow + 170 * 4] = pix[srow : srow + 170 * 4]
        bpy.data.images.remove(img)

    sil_path = f"{PREVIEW_DIR}/silhouette-lineup.png"
    sil_sheet.pixels = sil_pixels
    sil_sheet.filepath_raw = sil_path
    sil_sheet.file_format = "PNG"
    sil_sheet.save()
    bpy.data.images.remove(sil_sheet)
    print(f"[PREVIEW] Saved {sil_path}")

    turn_sheet = bpy.data.images.new("turnaround_lineup", width=1024, height=512, alpha=True)
    bg_rgba = list(hex_to_linear_rgba("#F5EDE0", 0.72))
    bg_rgba[3] = 1.0
    turn_pixels = bg_rgba * (1024 * 512)

    for r_idx, vname in enumerate(["front", "side", "quarter"]):
        oy = (2 - r_idx) * 170 + 1
        for c_idx, key in enumerate(all_six):
            img = bpy.data.images.load(all_temp_paths[key][vname])
            img.scale(170, 170)
            pix = list(img.pixels)
            ox = c_idx * 170 + 2
            for y in range(170):
                srow = (y * 170) * 4
                drow = ((oy + y) * 1024 + ox) * 4
                turn_pixels[drow : drow + 170 * 4] = pix[srow : srow + 170 * 4]
            bpy.data.images.remove(img)

    turn_path = f"{PREVIEW_DIR}/turnaround-lineup.png"
    turn_sheet.pixels = turn_pixels
    turn_sheet.filepath_raw = turn_path
    turn_sheet.file_format = "PNG"
    turn_sheet.save()
    bpy.data.images.remove(turn_sheet)
    print(f"[PREVIEW] Saved {turn_path}")

    residents = [key for key, *_ in RESIDENT_SPECS if key in all_temp_paths]
    if residents:
        sheet = bpy.data.images.new("residents_lineup", width=170 * len(residents), height=340, alpha=True)
        pixels = bg_rgba * (170 * len(residents) * 340)
        for row, view in enumerate(["quarter", "front"]):
            for column, key in enumerate(residents):
                img = bpy.data.images.load(all_temp_paths[key][view])
                img.scale(170, 170)
                pix = list(img.pixels)
                for y in range(170):
                    start = ((row * 170 + y) * 170 * len(residents) + column * 170) * 4
                    pixels[start : start + 170 * 4] = pix[y * 170 * 4 : (y + 1) * 170 * 4]
                bpy.data.images.remove(img)
        sheet.pixels = pixels
        sheet.filepath_raw = f"{PREVIEW_DIR}/residents-lineup.png"
        sheet.file_format = "PNG"
        sheet.save()
        bpy.data.images.remove(sheet)

    for key, vmap in all_temp_paths.items():
        for vname, tpath in vmap.items():
            if os.path.exists(tpath):
                os.remove(tpath)


def save_combined_blend_file(specs):
    reset_scene()
    bpy.context.preferences.filepaths.save_version = 0
    for idx, (key, height, builder_fn, sx, sz, hx, _, _, _) in enumerate(specs):
        col = bpy.data.collections.new(key)
        bpy.context.scene.collection.children.link(col)
        parts = builder_fn()
        mesh_obj = join_and_fit_height(parts, key, height)
        arm_obj = create_armature_and_bind(mesh_obj, key, shoulder_x=sx, shoulder_z=sz, hip_x=hx)
        bake_three_actions(arm_obj, key)
        for tr in arm_obj.animation_data.nla_tracks:
            tr.mute = False
        arm_obj.location = (idx * 0.65, 0.0, 0.0)
        for obj in (arm_obj, mesh_obj):
            for c in list(obj.users_collection):
                c.objects.unlink(obj)
            col.objects.link(obj)

    blend_path = f"{SOURCE_DIR}/characters.blend"
    blend1_path = f"{SOURCE_DIR}/characters.blend1"
    if os.path.exists(blend_path):
        os.remove(blend_path)
    bpy.ops.wm.save_as_mainfile(filepath=blend_path, compress=True)
    if os.path.exists(blend1_path):
        os.remove(blend1_path)
    print(f"[BLEND] Saved {blend_path}")


def main():
    blender_ver = bpy.app.version_string
    print(f"[BLENDER] Running Blender {blender_ver}")

    specs = [
        ("player", 0.60, build_player_parts, 0.068, 0.288, 0.048, 0.18, 2000, 120),
        ("char-a", 0.65, build_char_a_parts, 0.098, 0.302, 0.054, 0.18, 3000, 180),
        ("char-b", 0.60, build_char_b_parts, 0.082, 0.305, 0.054, 0.18, 3000, 180),
        ("char-c", 0.65, build_char_c_parts, 0.088, 0.315, 0.048, 0.18, 3500, 180),
        ("char-d", 0.60, build_char_d_parts, 0.118, 0.300, 0.058, 0.20, 3000, 180),
        *[(key, height, builder, 0.082, 0.285, 0.048, 0.18, 2000, 120) for key, height, builder, _ in RESIDENT_SPECS],
    ]

    metadata = {
        "version": 1,
        "generator": f"Blender {blender_ver}",
        "colorSpaceNote": "sRGB palette is converted to linear COLOR_0; AO is applied once.",
        "assets": {},
    }
    with open(f"{SOURCE_DIR}/asset-metadata.json", "r", encoding="utf-8") as f:
        metadata["assets"] = json.load(f)["assets"]
    metadata["assets"].pop("quest-npc", None)
    only = [key for key in os.environ.get("ABRAXAS_ONLY", "").split(",") if key]
    all_temp_paths = {}

    for key, height, builder_fn, sx, sz, hx, col_r, max_tri, max_kib in specs:
        if only and key not in only:
            continue
        reset_scene()
        parts = builder_fn()
        mesh_obj = join_and_fit_height(parts, key, height)
        bake_ao_into_vertex_color(mesh_obj, key)
        arm_obj = create_armature_and_bind(mesh_obj, key, shoulder_x=sx, shoulder_z=sz, hip_x=hx)
        bake_three_actions(arm_obj, key)
        glb_path = export_character_glb(arm_obj, mesh_obj, key)
        info = inspect_glb(glb_path, mesh_obj, key, max_tri=max_tri, max_kib=max_kib)
        tpaths = render_character_preview(arm_obj, mesh_obj, key)
        all_temp_paths[key] = tpaths

        render_action_strips(arm_obj, key)
        if os.path.exists(f"{SOURCE_DIR}/_before/{key}.glb"):
            render_before_after(mesh_obj, arm_obj, key)

        entry = {
            "path": f"assets/abraxas/characters/{key}.glb",
            "scale": 1,
            "collision": [{"type": "circle", "x": 0, "z": 0, "radius": col_r}],
            "clips": ["idle", "walk", "talk"],
            "revisionAuthor": "Claude (R1 cosmic sanctum)",
            "budget": {
                "maxTriangles": max_tri,
                "maxKiB": max_kib,
            },
            "measured": info,
        }
        metadata["assets"][key] = entry

    # Build lineup from the actual deployed GLBs, including unchanged models.
    for key, *_ in specs:
        if not os.path.exists(f"{EXPORT_DIR}/{key}.glb"):
            continue
        reset_scene()
        bpy.ops.import_scene.gltf(filepath=f"{EXPORT_DIR}/{key}.glb")
        imported = list(bpy.context.selected_objects)
        mesh = next(obj for obj in imported if obj.type == "MESH")
        arm = next(obj for obj in imported if obj.type == "ARMATURE")
        if arm.animation_data:
            arm.animation_data.action = None
            for track in arm.animation_data.nla_tracks:
                track.mute = True
        all_temp_paths[key] = render_character_preview(arm, mesh, key)
    stitch_lineup_sheets(all_temp_paths)
    compare_keys = ("char-a", "char-b", "char-c", "char-d")
    if all(os.path.exists(f"{SOURCE_DIR}/_before/{key}.png") for key in compare_keys):
        cols, rows = 3, 2
        sheet = bpy.data.images.new("lineup_compare", width=1280 * cols, height=720 * rows, alpha=True)
        pixels = [1.0] * (1280 * cols * 720 * rows * 4)
        for i, key in enumerate(compare_keys):
            img = bpy.data.images.load(f"{SOURCE_DIR}/_before/{key}.png", check_existing=False)
            src = list(img.pixels)
            col, row = i % cols, (rows - 1) - i // cols
            for y in range(720):
                start = ((row * 720 + y) * 1280 * cols + col * 1280) * 4
                pixels[start:start + 1280 * 4] = src[y * 1280 * 4:(y + 1) * 1280 * 4]
            bpy.data.images.remove(img)
        sheet.pixels = pixels
        sheet.filepath_raw = f"{PREVIEW_DIR}/lineup-before-after.png"
        sheet.file_format = "PNG"
        sheet.save()
        bpy.data.images.remove(sheet)

    save_combined_blend_file(specs)

    meta_path = f"{SOURCE_DIR}/asset-metadata.json"
    with open(meta_path, "w", encoding="utf-8") as f:
        json.dump(metadata, f, ensure_ascii=False, indent=2)
        f.write("\n")
    print(f"[METADATA] Saved {meta_path}")


if __name__ == "__main__":
    main()
