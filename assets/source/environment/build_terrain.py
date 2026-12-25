# -*- coding: utf-8 -*-
"""Builds the continuous island (terrain.glb) from content/world/village.json (bounds.outer, bounds.holes, paths).

    blender -b --python-exit-code 1 -P assets/source/environment/build_terrain.py

- World coordinates match village.json: x is X and z is Z in Three.js. The turf lies at y = 0, the base at y = -0.35.
- The rim is masonry: pearl coping stones over a gilt fillet and two courses of slate. The lake has a stone kerb and
  its bed surface at y = -0.08.
- The game repaints the turf and draws the roads itself. It takes pale colours above y = -0.012 for road sand and turns
  them into moss, so every stone top stays below that height (positions are quantised to about 2.3 mm).
- Palette values are converted to linear once; the exported colours are checked within 6/255.
"""
import bisect
import json
import math
import os
import random
import struct
import sys

import bpy
import bmesh
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.dont_write_bytecode = True

from sanctum_kit import export_glb, get_or_create_diorama_material, hex_to_linear_rgba, smoothstep, verify_glb_colors
from sanctum_pipeline import PREVIEWS_ENV_DIR, PUBLIC_ENV_DIR, REVISION_AUTHOR, ROOT_DIR, SOURCE_ENV_DIR, merge_metadata, setup_preview_studio, shoot, view_from

VILLAGE_JSON_PATH = os.path.join(ROOT_DIR, "content", "world", "village.json")
MAX_TRIANGLES = 30000
MAX_BYTES = 1024 * 1024

PALETTE = {
    "shell_pearl": "#EFEAF8",
    "shell_gold": "#E8D4A6",
    "bronze_light": "#D4B27A",
    "wood_light": "#BEB8D9",
    "wood_dark": "#5B567D",
    "stone": "#746E96",
    "stone_light": "#A6A0C4",
    "stone_dark": "#423E63",
    "grass": "#557082",
    "grass_dark": "#676694",
    "grass_light": "#4E7A87",
    "path": "#DECFC8",
    "path_center": "#E6D9C8",
    "path_edge": "#D6C8DC",
    "sea": "#314B73",
    "sea_shallow": "#4A7C89",
    "sea_deep": "#232952",
}
TONE_NAMES = {hex_str: name for name, hex_str in PALETTE.items()}
VERIFIED_TONES = [PALETTE[name] for name in ("grass", "grass_dark", "grass_light", "path", "path_center", "path_edge")]


def hex_to_linear_rgb(hex_str: str):
    return hex_to_linear_rgba(hex_str)[:3]


def lerp_rgb(c1, c2, t: float):
    t = max(0.0, min(1.0, t))
    return tuple(a + (b - a) * t for a, b in zip(c1, c2))


# -----------------------------------------------------------------------------
# 2D Polygon, Smoothing & Distance Field Helpers in World (x, z) Coordinates
# -----------------------------------------------------------------------------
def signed_area_xz(poly):
    area = 0.0
    n = len(poly)
    for i in range(n):
        x0, z0 = poly[i]
        x1, z1 = poly[(i + 1) % n]
        area += x0 * z1 - x1 * z0
    return 0.5 * area


def ensure_positive_area_xz(poly):
    if signed_area_xz(poly) < 0.0:
        return list(reversed(poly))
    return list(poly)


def smooth_hex_boundary_xz(poly, passes=2, weight=0.20, preserve_bbox=True):
    """
    Smooths polygon vertices into a continuous organic coastline curve
    while optionally preserving the exact bounding box of the original polygon.
    """
    orig_xs = [p[0] for p in poly]
    orig_zs = [p[1] for p in poly]
    min_x0, max_x0 = min(orig_xs), max(orig_xs)
    min_z0, max_z0 = min(orig_zs), max(orig_zs)
    cx = 0.5 * (min_x0 + max_x0)
    cz = 0.5 * (min_z0 + max_z0)

    pts = list(poly)
    n = len(pts)
    for _ in range(passes):
        nxt = []
        for i in range(n):
            px, pz = pts[(i - 1) % n]
            x, z = pts[i]
            qx, qz = pts[(i + 1) % n]
            sx = (1.0 - 2.0 * weight) * x + weight * (px + qx)
            sz = (1.0 - 2.0 * weight) * z + weight * (pz + qz)
            nxt.append((sx, sz))
        pts = nxt

    if preserve_bbox:
        cur_xs = [p[0] for p in pts]
        cur_zs = [p[1] for p in pts]
        span_x0 = max(1e-6, max_x0 - min_x0)
        span_z0 = max(1e-6, max_z0 - min_z0)
        span_x1 = max(1e-6, max(cur_xs) - min(cur_xs))
        span_z1 = max(1e-6, max(cur_zs) - min(cur_zs))
        cx1 = 0.5 * (min(cur_xs) + max(cur_xs))
        cz1 = 0.5 * (min(cur_zs) + max(cur_zs))
        sx = span_x0 / span_x1
        sz = span_z0 / span_z1
        pts = [((x - cx1) * sx + cx, (z - cz1) * sz + cz) for (x, z) in pts]

    return pts


def subdivide_polygon_xz(poly, subdivisions=3):
    out = []
    n = len(poly)
    for i in range(n):
        x0, z0 = poly[i]
        x1, z1 = poly[(i + 1) % n]
        for s in range(subdivisions):
            t = s / float(subdivisions)
            out.append((x0 + (x1 - x0) * t, z0 + (z1 - z0) * t))
    return out


def compute_inward_miter_normals_xz(poly, smooth_passes=3):
    """
    For a polygon with signed_area_xz(poly) > 0, the inward normal of edge
    (dx, dz) is (-dz, dx) / length.
    Returns smoothed inward miter normals [(nx, nz), ...] at each vertex.
    """
    n = len(poly)
    edge_normals = []
    for i in range(n):
        x0, z0 = poly[i]
        x1, z1 = poly[(i + 1) % n]
        dx = x1 - x0
        dz = z1 - z0
        length = max(1e-8, math.hypot(dx, dz))
        edge_normals.append((-dz / length, dx / length))

    miters = []
    for i in range(n):
        nx_prev, nz_prev = edge_normals[(i - 1) % n]
        nx_curr, nz_curr = edge_normals[i]
        mx = nx_prev + nx_curr
        mz = nz_prev + nz_curr
        mlen = math.hypot(mx, mz)
        if mlen < 1e-6:
            mx, mz = nx_curr, nz_curr
        else:
            mx /= mlen
            mz /= mlen
        dot = max(0.60, mx * nx_curr + mz * nz_curr)
        scale = min(1.28, 1.0 / dot)
        miters.append((mx * scale, mz * scale))

    for _ in range(smooth_passes):
        smoothed = []
        for i in range(n):
            px, pz = miters[(i - 1) % n]
            cx, cz = miters[i]
            nx, nz = miters[(i + 1) % n]
            sx = 0.25 * px + 0.50 * cx + 0.25 * nx
            sz = 0.25 * pz + 0.50 * cz + 0.25 * nz
            smoothed.append((sx, sz))
        miters = smoothed

    return miters


def offset_and_smooth_ring_xz(poly, miters, offset_dist: float, corner_relax: float = 0.0):
    n = len(poly)
    ring = [
        (poly[i][0] + miters[i][0] * offset_dist, poly[i][1] + miters[i][1] * offset_dist)
        for i in range(n)
    ]
    if corner_relax > 0.0:
        relaxed = []
        for i in range(n):
            px, pz = ring[(i - 1) % n]
            cx, cz = ring[i]
            nx, nz = ring[(i + 1) % n]
            rx = (1.0 - 2.0 * corner_relax) * cx + corner_relax * (px + nx)
            rz = (1.0 - 2.0 * corner_relax) * cz + corner_relax * (pz + nz)
            relaxed.append((rx, rz))
        ring = relaxed
    return ring


def point_in_poly_xz(pt, poly) -> bool:
    x, z = pt
    inside = False
    n = len(poly)
    for i in range(n):
        x0, z0 = poly[i]
        x1, z1 = poly[(i + 1) % n]
        if (z0 > z) != (z1 > z):
            x_intersect = (x1 - x0) * (z - z0) / (z1 - z0 + 1e-15) + x0
            if x < x_intersect:
                inside = not inside
    return inside


def dist_point_to_segment_xz(px: float, pz: float, ax: float, az: float, bx: float, bz: float) -> float:
    vx = bx - ax
    vz = bz - az
    len_sq = vx * vx + vz * vz
    if len_sq < 1e-12:
        return math.hypot(px - ax, pz - az)
    t = max(0.0, min(1.0, ((px - ax) * vx + (pz - az) * vz) / len_sq))
    proj_x = ax + t * vx
    proj_z = az + t * vz
    return math.hypot(px - proj_x, pz - proj_z)


def dist_point_to_poly_edges_xz(px: float, pz: float, poly) -> float:
    best = 1e9
    n = len(poly)
    for i in range(n):
        ax, az = poly[i]
        bx, bz = poly[(i + 1) % n]
        d = dist_point_to_segment_xz(px, pz, ax, az, bx, bz)
        if d < best:
            best = d
    return best


def build_path_primitives(raw_paths):
    """
    Processes village.json paths to:
    1) Detect 3-cycles of mutually connected road hexes (junction triangles) so
       their interiors are filled cleanly without tiny green holes.
    Returns (raw_segments, junction_triangles) where:
    - raw_segments: [(ax, az, bx, bz, half_width), ...]
    - junction_triangles: [((ax, az), (bx, bz), (cx, cz), half_width), ...]
    """
    node_coords = {}
    adj = {}
    edge_width = {}

    def node_key(x: float, z: float):
        k = (round(x, 3), round(z, 3))
        if k not in node_coords:
            node_coords[k] = (x, z)
        return k

    raw_segments = []
    for item in raw_paths:
        w = float(item.get("width", 0.9))
        hw = w * 0.5
        pts = item.get("points", [])
        for i in range(len(pts) - 1):
            ax, az = float(pts[i]["x"]), float(pts[i]["z"])
            bx, bz = float(pts[i + 1]["x"]), float(pts[i + 1]["z"])
            ka = node_key(ax, az)
            kb = node_key(bx, bz)
            if ka == kb:
                continue
            adj.setdefault(ka, set()).add(kb)
            adj.setdefault(kb, set()).add(ka)
            ek = (min(ka, kb), max(ka, kb))
            edge_width[ek] = max(edge_width.get(ek, 0.0), hw)
            raw_segments.append((ax, az, bx, bz, hw))

    # Find 3-cycles (junction triangles)
    junction_triangles = []
    nodes_sorted = sorted(adj.keys())
    for u in nodes_sorted:
        for v in sorted(adj[u]):
            if v <= u:
                continue
            for w in sorted(adj[v]):
                if w <= v or w not in adj[u]:
                    continue
                hw = edge_width.get((u, v), 0.45)
                junction_triangles.append((node_coords[u], node_coords[v], node_coords[w], hw))
    return raw_segments, junction_triangles


def world_to_blender(x: float, y: float, z: float) -> Vector:
    """
    Maps Three.js world (x, y, z) to Blender (X_b, Y_b, Z_b) so that
    Blender's glTF exporter with export_yup=True outputs (X=x, Y=y, Z=z).
    """
    return Vector((x, -z, y))


# -----------------------------------------------------------------------------
# Color & Self-AO Evaluators (Linear-sRGB once, Linear AO once)
# -----------------------------------------------------------------------------
class TerrainColors:
    def __init__(self):
        for name, hex_str in PALETTE.items():
            setattr(self, name, hex_to_linear_rgb(hex_str))
        # Five waves at golden-angle bearings give round, directionless meadow patches.
        self.waves = [(math.cos(i * 2.39996), math.sin(i * 2.39996), 0.21 + 0.04 * (i % 3), i * 1.7) for i in range(5)]

    def turf(self, x: float, z: float):
        wave = sum(math.sin((x * dx + z * dz) * freq + phase) for dx, dz, freq, phase in self.waves)
        return self.grass_light if wave > 1.0 else self.grass_dark if wave < -1.0 else self.grass

    def road(self, x: float, z: float):
        return (self.path, self.path_center, self.path_edge)[int(abs(math.sin(x * 2.7 + z * 3.1)) * 100) % 3]

    def water(self, x: float, z: float, hole_poly):
        d_bank = dist_point_to_poly_edges_xz(x, z, hole_poly)
        t_depth = smoothstep(0.05, 1.35, d_bank)
        col = lerp_rgb(self.sea_shallow, self.sea, min(1.0, t_depth * 1.25))
        if t_depth > 0.55:
            col = lerp_rgb(col, self.sea_deep, (t_depth - 0.55) * 0.50)
        return shaded(col, 0.92 + 0.08 * smoothstep(0.0, 0.6, d_bank))


def shaded(rgb, factor=1.0):
    return (rgb[0] * factor, rgb[1] * factor, rgb[2] * factor, 1.0)


class Shoreline:
    """Closed coast curve addressed by arc length. Offsets run along the inward normals of the polygon."""

    def __init__(self, points, inward):
        self.points, self.inward = points, inward
        self.marks = [0.0]
        for i, (x, z) in enumerate(points):
            nx, nz = points[(i + 1) % len(points)]
            self.marks.append(self.marks[-1] + math.hypot(nx - x, nz - z))
        self.length = self.marks[-1]

    def at(self, s, offset, y):
        s %= self.length
        i = min(bisect.bisect_right(self.marks, s) - 1, len(self.points) - 1)
        j, t = (i + 1) % len(self.points), (s - self.marks[i]) / (self.marks[i + 1] - self.marks[i])
        (ax, az), (bx, bz), (anx, anz), (bnx, bnz) = self.points[i], self.points[j], self.inward[i], self.inward[j]
        return (ax + (bx - ax) * t + (anx + (bnx - anx) * t) * offset, y, az + (bz - az) * t + (anz + (bnz - anz) * t) * offset)

    def stones(self, size, seed, shift=0.0):
        """Splits the curve into stones of roughly `size` with uneven joints; yields (index, start, end)."""
        rng = random.Random(seed)
        count = round(self.length / size)
        joints = [(i + shift + rng.uniform(-0.16, 0.16)) * self.length / count for i in range(count)]
        for i, start in enumerate(joints):
            yield i, start, joints[i + 1] if i + 1 < count else joints[0] + self.length


# -----------------------------------------------------------------------------
# Spatial Hash for Adaptive Interior Point Seeding
# -----------------------------------------------------------------------------
class SpatialHash2D:
    def __init__(self, cell_size=0.25):
        self.cell_size = cell_size
        self.cells = {}

    def _key(self, x: float, z: float):
        return (int(math.floor(x / self.cell_size)), int(math.floor(z / self.cell_size)))

    def can_insert(self, x: float, z: float, min_dist: float) -> bool:
        cx, cz = self._key(x, z)
        r = int(math.ceil(min_dist / self.cell_size))
        min_sq = min_dist * min_dist
        for dx in range(-r, r + 1):
            for dz in range(-r, r + 1):
                for px, pz in self.cells.get((cx + dx, cz + dz), ()):
                    if (px - x) ** 2 + (pz - z) ** 2 < min_sq:
                        return False
        return True

    def insert(self, x: float, z: float):
        k = self._key(x, z)
        self.cells.setdefault(k, []).append((x, z))


# -----------------------------------------------------------------------------
# Continuous Terrain Mesh Construction
# -----------------------------------------------------------------------------
def build_terrain_object():
    with open(VILLAGE_JSON_PATH, "r", encoding="utf-8") as f:
        village = json.load(f)

    assert village.get("version") == 2 and "bounds" in village, "village.json must be v2 with bounds"
    bounds_data = village["bounds"]
    coast_tag = village.get("coast", "organic-v1")

    outer_raw = [(float(p["x"]), float(p["z"])) for p in bounds_data["outer"]]
    outer_raw = ensure_positive_area_xz(outer_raw)
    # Gently smooth the 160-vertex organic coastline while preserving exact bounding box
    outer_smoothed = smooth_hex_boundary_xz(outer_raw, passes=1, weight=0.18, preserve_bbox=True)

    holes_raw = []
    for h in bounds_data.get("holes", []):
        h_pts = [(float(p["x"]), float(p["z"])) for p in h]
        h_pts = ensure_positive_area_xz(h_pts)
        holes_raw.append(smooth_hex_boundary_xz(h_pts, passes=1, weight=0.16, preserve_bbox=True))

    path_segments, junction_triangles = build_path_primitives(village.get("paths", []))

    # Finer and smoother than the map polygon (about 0.24 m a step), so the coast curves without kinks.
    outer_sub = smooth_hex_boundary_xz(subdivide_polygon_xz(outer_smoothed, subdivisions=3), passes=2, weight=0.20)
    outer_miters = compute_inward_miter_normals_xz(outer_sub, smooth_passes=3)
    top_outer_ring = offset_and_smooth_ring_xz(outer_sub, outer_miters, 0.160, 0.16)

    ponds = []
    for hole in holes_raw:
        points = smooth_hex_boundary_xz(subdivide_polygon_xz(hole, subdivisions=2), passes=1, weight=0.16)
        ponds.append((points, compute_inward_miter_normals_xz(points, smooth_passes=3)))
    top_hole_rings = [offset_and_smooth_ring_xz(points, miters, -0.120, 0.14) for points, miters in ponds]

    colors = TerrainColors()

    # -------------------------------------------------------------------------
    # Constrained Delaunay Triangulation for Top Surface (y = 0.0)
    # -------------------------------------------------------------------------
    cdt_verts = []
    cdt_edges = []
    shash = SpatialHash2D(cell_size=0.25)

    # 1) Add outer_ring0 constraint loop
    n_out = len(top_outer_ring)
    for i, (x, z) in enumerate(top_outer_ring):
        cdt_verts.append((x, z))
        shash.insert(x, z)
        cdt_edges.append((i, (i + 1) % n_out))

    # 2) Add each hole_ring0 constraint loop
    for h_ring in top_hole_rings:
        base = len(cdt_verts)
        nh = len(h_ring)
        for i, (x, z) in enumerate(h_ring):
            cdt_verts.append((x, z))
            shash.insert(x, z)
            cdt_edges.append((base + i, base + (i + 1) % nh))

    def valid_top_interior_pt(px: float, pz: float, min_boundary_clearance: float) -> bool:
        if not point_in_poly_xz((px, pz), top_outer_ring):
            return False
        if dist_point_to_poly_edges_xz(px, pz, top_outer_ring) < min_boundary_clearance:
            return False
        for h_ring in top_hole_rings:
            if point_in_poly_xz((px, pz), h_ring):
                return False
            if dist_point_to_poly_edges_xz(px, pz, h_ring) < min_boundary_clearance:
                return False
        return True

    # Closed, overlapping road outlines become constrained triangulation edges.
    road_polys = []
    for ax, az, bx, bz, hw in path_segments:
        length = math.hypot(bx - ax, bz - az)
        if length < 1e-5:
            continue
        tx, tz = (bx - ax) / length, (bz - az) / length
        nx, nz = -tz, tx
        # Round each end with short edges; overlapping caps soften junctions.
        poly = []
        for x, z, direction in ((bx, bz, 1), (ax, az, -1)):
            for i in range(7):
                angle = -math.pi / 2 + math.pi * i / 6
                poly.append((x + direction * hw * (tx * math.cos(angle) - nx * math.sin(angle)),
                             z + direction * hw * (tz * math.cos(angle) - nz * math.sin(angle))))
        road_polys.append(poly)
    road_polys.extend([list(tri[:3]) for tri in junction_triangles])
    road_polys.append([(5.99, -5.95), (6.12, -5.57), (6.61, -5.43),
                       (7.18, -5.64), (7.23, -6.01), (6.93, -6.35), (6.31, -6.37)])
    road_polys.append([(13.1, 6.45), (13.45, 5.65), (14.15, 5.35),
                       (14.65, 5.7), (14.55, 6.3), (13.8, 6.7)])
    assert all(point_in_poly_xz(((a + c) / 2, (b + d) / 2), poly)
               for (a, b, c, d, _), poly in zip(path_segments, road_polys))
    assert point_in_poly_xz((6.58, -5.95), road_polys[-2])
    assert point_in_poly_xz((14.15, 5.85), road_polys[-1])
    for poly in road_polys:
        base = len(cdt_verts)
        cdt_verts.extend(poly)
        cdt_edges.extend((base + i, base + (i + 1) % len(poly)) for i in range(len(poly)))
        for x, z in poly:
            shash.insert(x, z)

    # 4) Seed equilateral triangular grid across remaining grass interior
    xs_all = [p[0] for p in top_outer_ring]
    zs_all = [p[1] for p in top_outer_ring]
    min_x, max_x = min(xs_all), max(xs_all)
    min_z, max_z = min(zs_all), max(zs_all)

    grid_dx = 0.75
    grid_dz = grid_dx * math.sqrt(3.0) * 0.5
    row = 0
    z_cur = min_z + grid_dz
    while z_cur < max_z:
        x_cur = min_x + (grid_dx * 0.5 if (row % 2 == 1) else 0.0)
        while x_cur < max_x:
            if valid_top_interior_pt(x_cur, z_cur, 0.24) and shash.can_insert(x_cur, z_cur, 0.25):
                cdt_verts.append((x_cur, z_cur))
                shash.insert(x_cur, z_cur)
            x_cur += grid_dx
        z_cur += grid_dz
        row += 1

    v_cdt, _e_cdt, f_cdt, _, _, _ = delaunay_2d_cdt(
        [Vector((x, z)) for (x, z) in cdt_verts],
        cdt_edges,
        [],
        0,
        1e-5,
    )

    # -------------------------------------------------------------------------
    # Assemble BMesh with Exact Vertex Welding and Guaranteed Outward/Up Normals
    # -------------------------------------------------------------------------
    bm = bmesh.new()
    vert_cache = {}

    def get_bm_vert(x: float, y: float, z: float):
        key = (round(x, 4), round(y, 4), round(z, 4))
        v = vert_cache.get(key)
        if v is None:
            v = bm.verts.new(world_to_blender(x, y, z))
            vert_cache[key] = v
        return v

    face_records = []

    def add_oriented_triangle(p0, p1, p2, c0, c1, c2, expected_normal_b: Vector, is_smooth: bool):
        v0 = get_bm_vert(*p0)
        v1 = get_bm_vert(*p1)
        v2 = get_bm_vert(*p2)
        if v0 == v1 or v1 == v2 or v2 == v0:
            return
        n = (v1.co - v0.co).cross(v2.co - v0.co)
        if n.length_squared < 1e-12:
            return
        if n.dot(expected_normal_b) < 0.0:
            v1, v2 = v2, v1
            c1, c2 = c2, c1
        try:
            f = bm.faces.new((v0, v1, v2))
            f.smooth = is_smooth
            face_records.append((f, (c0, c1, c2)))
        except ValueError:
            pass

    up_normal_b = Vector((0.0, 0.0, 1.0))

    # 1) Each triangle has a single color; constrained edges separate roads from grass.
    for f_indices in f_cdt:
        if len(f_indices) < 3:
            continue
        for k in range(1, len(f_indices) - 1):
            points = [v_cdt[i] for i in (f_indices[0], f_indices[k], f_indices[k + 1])]
            cx = sum(p.x for p in points) / 3
            cz = sum(p.y for p in points) / 3
            if not point_in_poly_xz((cx, cz), top_outer_ring):
                continue
            if any(point_in_poly_xz((cx, cz), h) for h in top_hole_rings):
                continue
            if any(point_in_poly_xz((cx, cz), poly) for poly in road_polys):
                rgb = colors.road(cx, cz)
            else:
                rgb = colors.turf(cx, cz)
            color = (*rgb, 1.0)
            add_oriented_triangle(
                (points[0].x, 0.0, points[0].y),
                (points[1].x, 0.0, points[1].y),
                (points[2].x, 0.0, points[2].y),
                color, color, color, up_normal_b, is_smooth=False,
            )

    def add_quad(p, c, expected, smooth):
        normal = world_to_blender(*expected)
        add_oriented_triangle(p[0], p[1], p[2], c[0], c[1], c[2], normal, smooth)
        add_oriented_triangle(p[0], p[2], p[3], c[0], c[2], c[3], normal, smooth)

    def add_band(curve_a, curve_b, tone, out):
        """Strip between two closed rings; out(i) is a vector on its visible side."""
        n = len(curve_a)
        for i in range(n):
            j = (i + 1) % n
            add_quad((curve_a[i], curve_a[j], curve_b[j], curve_b[i]), (tone,) * 4, out(i), False)

    def add_stone(coast, start, end, profile, tone, gap=0.006, bevel=0.014, pinch=0.006):
        """Curved block swept along the coast. profile: (offset, y, shade) from the turf over the top and down the face;
        the ends pinch in, which leaves a worn edge at every joint."""
        co = sum(p[0] for p in profile) / len(profile)
        cy = sum(p[1] for p in profile) / len(profile)
        start, end = start + gap * 0.5, end - gap * 0.5
        cuts = [(start, 1.0), (start + bevel, 0.0), (end - bevel, 0.0), (end, 1.0)]
        a, m, b = (Vector(coast.at(s, 0.0, 0.0)) for s in (start, (start + end) * 0.5, end))
        if ((a + b) * 0.5 - m).length > 0.006:
            cuts.insert(2, ((start + end) * 0.5, 0.0))
        rings = []
        for s, worn in cuts:
            ring = []
            for offset, y, _ in profile:
                d = math.hypot(offset - co, y - cy)
                pull = 1.0 - worn * pinch / max(1e-6, d)
                ring.append(coast.at(s, co + (offset - co) * pull, cy + (y - cy) * pull))
            rings.append(ring)
        tones = [shaded(tone, p[2]) for p in profile]
        for row, following in zip(rings, rings[1:]):
            middle = [sum(p[k] for p in row + following) / (2 * len(profile)) for k in range(3)]
            for k in range(len(profile) - 1):
                quad = (row[k], row[k + 1], following[k + 1], following[k])
                centre = [sum(p[axis] for p in quad) * 0.25 for axis in range(3)]
                add_quad(quad, (tones[k], tones[k + 1], tones[k + 1], tones[k]), [centre[axis] - middle[axis] for axis in range(3)], True)

    def add_star(coast, s, offset, y, radius, tone):
        """Flat four-point inlay on a stone, pointing along the coast."""
        points = []
        for i in range(8):
            r, a = radius if i % 2 == 0 else radius * 0.36, i * math.pi / 4.0
            points.append(coast.at(s + math.cos(a) * r, offset + math.sin(a) * r * 0.72, y))
        middle = coast.at(s, offset, y)
        for i in range(8):
            add_oriented_triangle(middle, points[i], points[(i + 1) % 8], tone, tone, tone, up_normal_b, False)

    # 2) Island rim. A dark bed runs behind the masonry, so joints never show the sky.
    rng = random.Random(2201)
    coast = Shoreline(outer_sub, outer_miters)
    turf_edge = [(x, 0.0, z) for x, z in top_outer_ring]
    ring_at = lambda offset, y: [(p[0] + m[0] * offset, y, p[1] + m[1] * offset) for p, m in zip(outer_sub, outer_miters)]
    outward = lambda i: (-outer_miters[i][0], 0.0, -outer_miters[i][1])
    bed = [turf_edge, ring_at(0.140, -0.040), ring_at(0.050, -0.040), ring_at(0.056, -0.350)]
    add_band(bed[0], bed[1], shaded(colors.stone_dark, 0.9), outward)
    add_band(bed[1], bed[2], shaded(colors.stone_dark, 0.8), lambda i: (0.0, 1.0, 0.0))
    add_band(bed[2], bed[3], shaded(colors.stone_dark, 0.8), outward)
    coping = ((0.172, -0.019, 0.90), (0.030, -0.019, 1.0), (0.008, -0.030, 1.0), (0.000, -0.050, 0.96), (0.000, -0.088, 0.86), (0.018, -0.106, 0.74))
    for index, start, end in coast.stones(0.62, 2202):
        tone = lerp_rgb(colors.shell_pearl, colors.wood_light, rng.choice((0.0, 0.18, 0.40, 0.62)))
        add_stone(coast, start, end, coping, tone)
        if index % 6 == 3:
            add_star(coast, (start + end) * 0.5, 0.090, -0.0145, 0.056, shaded(colors.bronze_light))
    gilt = shaded(colors.shell_gold, 0.92)
    add_band(ring_at(0.026, -0.104), ring_at(0.022, -0.122), gilt, outward)
    for level, (top, bottom, offset, size) in enumerate(((-0.122, -0.226, 0.026, 0.46), (-0.230, -0.350, 0.040, 0.58))):
        face = ((offset + 0.010, top, 0.92), (offset, top - 0.010, 1.0), (offset, bottom + 0.012, 0.84), (offset + 0.010, bottom, 0.70))
        for _, start, end in coast.stones(size, 2203 + level, 0.5 * level):
            tone = lerp_rgb(colors.stone, colors.wood_dark, rng.choice((0.0, 0.35, 0.7))) if level == 0 else lerp_rgb(colors.wood_dark, colors.stone_dark, rng.choice((0.0, 0.35, 0.7)))
            add_stone(coast, start, end, face, tone, bevel=0.010, pinch=0.005)

    # 3) Lake: a rounded pearl kerb on a dark bed, then the bed surface of the water at y = -0.08.
    kerb = ((-0.132, -0.019, 0.92), (-0.018, -0.019, 1.0), (0.026, -0.028, 0.98), (0.050, -0.050, 0.90), (0.056, -0.092, 0.72))
    for pond_index, ((points, miters), turf_ring) in enumerate(zip(ponds, top_hole_rings)):
        shore = Shoreline(points, miters)
        ring_at = lambda offset, y: [(p[0] + m[0] * offset, y, p[1] + m[1] * offset) for p, m in zip(points, miters)]
        inward = lambda i: (miters[i][0], 0.0, miters[i][1])
        lip, floor = ring_at(-0.100, -0.040), ring_at(0.020, -0.040)
        water_edge = ring_at(0.030, -0.080)
        add_band([(x, 0.0, z) for x, z in turf_ring], lip, shaded(colors.stone_dark, 0.9), inward)
        add_band(lip, floor, shaded(colors.stone_dark, 0.8), lambda i: (0.0, 1.0, 0.0))
        add_band(floor, water_edge, shaded(colors.stone_dark, 0.8), inward)
        for _, start, end in shore.stones(0.36, 2210 + pond_index):
            tone = lerp_rgb(colors.shell_pearl, colors.path_edge, rng.choice((0.15, 0.45, 0.75, 1.0)))
            add_stone(shore, start, end, kerb, tone, bevel=0.012)

        water_ring = [(x, z) for x, _, z in water_edge]
        w_verts = list(water_ring)
        w_edges = [(i, (i + 1) % len(water_ring)) for i in range(len(water_ring))]
        w_hash = SpatialHash2D(cell_size=0.25)
        for x, z in w_verts:
            w_hash.insert(x, z)

        w_xs = [p[0] for p in water_ring]
        w_zs = [p[1] for p in water_ring]
        w_min_x, w_max_x = min(w_xs), max(w_xs)
        w_min_z, w_max_z = min(w_zs), max(w_zs)

        wz = w_min_z + 0.32
        w_row = 0
        while wz < w_max_z:
            wx = w_min_x + (0.20 if (w_row % 2 == 1) else 0.0)
            while wx < w_max_x:
                if (
                    point_in_poly_xz((wx, wz), water_ring)
                    and dist_point_to_poly_edges_xz(wx, wz, water_ring) >= 0.20
                    and w_hash.can_insert(wx, wz, 0.25)
                ):
                    w_verts.append((wx, wz))
                    w_hash.insert(wx, wz)
                wx += 0.40
            wz += 0.35
            w_row += 1

        wv_cdt, _we_cdt, wf_cdt, _, _, _ = delaunay_2d_cdt(
            [Vector((x, z)) for (x, z) in w_verts],
            w_edges,
            [],
            0,
            1e-5,
        )

        water_y = -0.080
        for f_indices in wf_cdt:
            if len(f_indices) < 3:
                continue
            cx = sum(wv_cdt[idx].x for idx in f_indices) / float(len(f_indices))
            cz = sum(wv_cdt[idx].y for idx in f_indices) / float(len(f_indices))
            if not point_in_poly_xz((cx, cz), water_ring):
                continue
            for k in range(1, len(f_indices) - 1):
                i0, i1, i2 = f_indices[0], f_indices[k], f_indices[k + 1]
                x0, z0 = wv_cdt[i0].x, wv_cdt[i0].y
                x1, z1 = wv_cdt[i1].x, wv_cdt[i1].y
                x2, z2 = wv_cdt[i2].x, wv_cdt[i2].y
                c0 = colors.water(x0, z0, water_ring)
                c1 = colors.water(x1, z1, water_ring)
                c2 = colors.water(x2, z2, water_ring)
                add_oriented_triangle(
                    (x0, water_y, z0),
                    (x1, water_y, z1),
                    (x2, water_y, z2),
                    c0, c1, c2,
                    up_normal_b,
                    is_smooth=True,
                )

    bm.normal_update()

    valid_face_loop_cols = [loop_cols for f, loop_cols in face_records if f.is_valid]

    mesh = bpy.data.meshes.new("terrain")
    bm.to_mesh(mesh)
    bm.free()

    col_attr = mesh.color_attributes.new(name="COLOR_0", type='FLOAT_COLOR', domain='CORNER')
    mesh.color_attributes.active_color = col_attr
    mesh.color_attributes.render_color_index = 0

    for poly_idx, poly in enumerate(mesh.polygons):
        loop_cols = valid_face_loop_cols[poly_idx]
        for loop_idx, rgba in zip(poly.loop_indices, loop_cols):
            col_attr.data[loop_idx].color = rgba

    mesh.set_sharp_from_angle(angle=math.radians(50.0))
    mat = get_or_create_diorama_material(roughness=0.88)
    mesh.materials.append(mat)

    obj = bpy.data.objects.new("terrain", mesh)
    obj["coast"] = coast_tag
    bpy.context.collection.objects.link(obj)
    return obj


# -----------------------------------------------------------------------------
# GLB Export, Position Bounds & Color Verification
# -----------------------------------------------------------------------------
def inspect_glb_position_bounds(glb_path: str):
    """
    Reads the glTF 2.0 JSON chunk from the exported GLB to verify exact
    Three.js (+Y up, +X right, +Z forward) POSITION accessor min/max bounds.
    """
    with open(glb_path, "rb") as f:
        magic, _version, _length = struct.unpack("<4sII", f.read(12))
        assert magic == b"glTF", "Invalid GLB magic"
        chunk_len, chunk_type = struct.unpack("<II", f.read(8))
        assert chunk_type == 0x4E4F534A, "Expected JSON chunk"
        gltf_json = json.loads(f.read(chunk_len).decode("utf-8"))

    pos_idx = gltf_json["meshes"][0]["primitives"][0]["attributes"]["POSITION"]
    acc = gltf_json["accessors"][pos_idx]
    tri_total = sum(
        gltf_json["accessors"][prim["indices"]]["count"] // 3
        for mesh in gltf_json.get("meshes", [])
        for prim in mesh.get("primitives", [])
    )
    return acc["min"], acc["max"], acc["count"], tri_total


def main():
    print(f"[INFO] build_terrain.py on Blender {bpy.app.version_string}")
    camera = setup_preview_studio()
    terrain = build_terrain_object()
    path = export_glb(terrain, PUBLIC_ENV_DIR, "terrain")
    colours = verify_glb_colors(path, "terrain", VERIFIED_TONES, TONE_NAMES)
    shoot(camera, Vector((0.0, 0.0, -0.1)), view_from(45.0, 35.0), 42.5, os.path.join(PREVIEWS_ENV_DIR, "terrain.png"), 1024)

    low, high, vertices, triangles = inspect_glb_position_bounds(path)
    (min_x, min_y, min_z), (max_x, max_y, max_z) = ([round(v, 4) for v in corner] for corner in (low, high))
    size = os.path.getsize(path)
    assert triangles <= MAX_TRIANGLES, f"terrain exceeded its triangle budget: {triangles} > {MAX_TRIANGLES}"
    assert size <= MAX_BYTES, f"terrain exceeded its byte budget: {size} > {MAX_BYTES}"
    merge_metadata({"terrain": {
        "path": "assets/abraxas/environment/terrain.glb",
        "scale": 1,
        "coast": terrain["coast"],
        "collision": [],
        "triangles": triangles,
        "bytes": size,
        "maxTriangles": MAX_TRIANGLES,
        "maxBytes": MAX_BYTES,
        "bounds": {
            "width": round(max_x - min_x, 4), "depth": round(max_z - min_z, 4), "height": round(max_y - min_y, 4),
            "minX": min_x, "maxX": max_x, "minY": min_y, "maxY": max_y, "minZ": min_z, "maxZ": max_z,
        },
        "materials": len(terrain.data.materials),
        "vertexColorAttribute": "COLOR_0",
        "colorAttributeType": "FLOAT_COLOR",
        "dracoCompressed": True,
        "preview": "assets/source/previews/environment/terrain.png",
        "revisionAuthor": REVISION_AUTHOR,
        "colorVerification": colours,
    }})
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(SOURCE_ENV_DIR, "terrain.blend"), compress=True)
    print(f"[OK] terrain | tri={triangles}/{MAX_TRIANGLES} | vertices={vertices} | bytes={size}/{MAX_BYTES} | x {min_x}..{max_x} y {min_y}..{max_y} z {min_z}..{max_z}")


if __name__ == "__main__":
    main()
