# -*- coding: utf-8 -*-
"""Geometry core shared by every Astral Sanctum environment and prop builder.

A PartBuilder collects parts (vertices, polygons, a palette tone and shading hints). build_combined_object fits
them to the contract size, drops faces nobody can see, writes face-weighted normals, bakes the ambient occlusion
once and stores the result in the linear vertex colour COLOR_0.

Shapes are bevelled by one narrow strip whose vertices keep the normal of the large face beside them. A bevelled
box therefore costs the same 24 vertices as a hard one and still catches light along its edges.
"""
import contextlib
import math
import os
import random
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector
from mathutils.bvhtree import BVHTree
from mathutils.geometry import tessellate_polygon

TAU = math.tau
MATERIAL = "AbraxasEnvMat"
SHADE_STEPS = 24.0


# -----------------------------------------------------------------------------
# Colour (sRGB palette, Astral Sanctum v1; converted to linear once)
# -----------------------------------------------------------------------------
PALETTE = {
    # Dream flora: teal, silver-blue, lavender, star coral and pale gold instead of one green.
    "nature_leaf_dark": "#2F6F7A",
    "nature_leaf": "#3F8E94",
    "nature_leaf_light": "#67B9B4",
    "silver_leaf_dark": "#5F86AE",
    "silver_leaf": "#7FA6C9",
    "silver_leaf_light": "#A9C4E0",
    "lavender_leaf_dark": "#7565B0",
    "lavender_leaf": "#9A88D4",
    "lavender_leaf_light": "#C9B8F5",
    "coral_leaf_dark": "#D9708C",
    "coral_leaf": "#F08CA2",
    "coral_leaf_light": "#F7B3BF",
    "pale_gold_dark": "#D9BE84",
    "pale_gold": "#E8D4A6",
    "pale_gold_light": "#F6E7BE",
    "nature_wood": "#8B84B0",
    "nature_stone": "#8A86AE",
    "nature_stone_light": "#B4B0D2",
    "nature_stone_dark": "#5E5A82",
    # Porcelain eggshell. Kept a step below the player's shell (#FAF5EE) so walls never swallow the player.
    "cream": "#F4EFF2",
    "cream_warm": "#E9E3F1",
    "cream_shadow": "#CFC6DE",
    "ink": "#2E274D",
    # Moonstone replaces timber.
    "wood": "#9E98BF",
    "wood_light": "#BEB8D9",
    "wood_dark": "#5B567D",
    # Constellation slate.
    "stone": "#746E96",
    "stone_light": "#A6A0C4",
    "stone_dark": "#423E63",
    "indigo": "#3D3278",
    "indigo_light": "#5A4E9C",
    # Ground reference, matching build_terrain.py.
    "grass": "#557082",
    "grass_dark": "#676694",
    "grass_light": "#4E7A87",
    "path": "#DECFC8",
    "sea": "#314B73",
    "coral": "#F08CA2",
    "coral_soft": "#F7B3BF",
    "gold": "#FFE28A",
    "gold_light": "#FFF6D6",
    "shell_gold": "#E8D4A6",
    "violet": "#C9B8F5",
    "violet_muted": "#9E8FC7",
    "violet_slate": "#6F5FA8",
    "teal": "#67C7C2",
    "teal_light": "#9FE3DC",
    "teal_muted": "#3FA39E",
    "teal_dark": "#2F7F86",
    "bronze": "#B08D57",
    "bronze_light": "#D4B27A",
    "bronze_dark": "#7A5E3C",
    "amber": "#FFB020",
    "amber_light": "#FFD27A",
    "amber_dark": "#E0862E",
    "amber_cloud": "#FFF4E0",
    "star_blue": "#8FB8FF",
    "star_blue_light": "#DCEEFF",
    "blossom_pink": "#F7B3BF",
    "blossom_white": "#FAF5FF",
    # Leaf faces warmed by the plaza light flower.
    "lf_leaf_warm": "#9CC77A",
    "lf_leaf_warm_light": "#C6DE8E",
}


def srgb_to_linear(c: float) -> float:
    if c <= 0.04045:
        return c / 12.92
    return ((c + 0.055) / 1.055) ** 2.4


def linear_to_srgb(c: float) -> float:
    c = max(0.0, min(1.0, c))
    if c <= 0.0031308:
        return c * 12.92
    return 1.055 * (c ** (1.0 / 2.4)) - 0.055


def hex_to_srgb_255(hex_str: str):
    h = hex_str.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))


def hex_to_linear_rgba(hex_str: str):
    return tuple(srgb_to_linear(c / 255.0) for c in hex_to_srgb_255(hex_str)) + (1.0,)


def get_or_create_diorama_material(name=MATERIAL, roughness=0.85):
    mat = bpy.data.materials.get(name)
    if mat is not None:
        return mat
    mat = bpy.data.materials.new(name=name)
    mat.use_backface_culling = True
    nt = mat.node_tree
    nt.nodes.clear()
    out_node = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Metallic"].default_value = 0.0
    bsdf.inputs["Roughness"].default_value = roughness
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.25
    vcol = nt.nodes.new("ShaderNodeVertexColor")
    vcol.layer_name = "COLOR_0"
    nt.links.new(vcol.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(bsdf.outputs["BSDF"], out_node.inputs["Surface"])
    return mat


# -----------------------------------------------------------------------------
# Small outline helpers (2D points, counter-clockwise)
# -----------------------------------------------------------------------------
def ngon(n, rx, ry=None, phase=0.0, at=(0.0, 0.0)):
    ry = rx if ry is None else ry
    return [(at[0] + math.cos(phase + i * TAU / n) * rx, at[1] + math.sin(phase + i * TAU / n) * ry) for i in range(n)]


def rect(hx, hy, cut=0.0, at=(0.0, 0.0)):
    x, y = at
    if cut <= 0.0:
        return [(x - hx, y - hy), (x + hx, y - hy), (x + hx, y + hy), (x - hx, y + hy)]
    c = min(cut, hx * 0.9, hy * 0.9)
    return [(x - hx + c, y - hy), (x + hx - c, y - hy), (x + hx, y - hy + c), (x + hx, y + hy - c),
            (x + hx - c, y + hy), (x - hx + c, y + hy), (x - hx, y + hy - c), (x - hx, y - hy + c)]


def star(points, outer, inner, turn=math.pi / 2, at=(0.0, 0.0)):
    return [(at[0] + (outer if i % 2 == 0 else inner) * math.cos(turn + i * math.pi / points),
             at[1] + (outer if i % 2 == 0 else inner) * math.sin(turn + i * math.pi / points)) for i in range(points * 2)]


def crescent(radius, a0, a1, belly, n=10, at=(0.0, 0.0)):
    # Outer arc from a0 to a1 closed by a shallower inner arc; both ends run to a point.
    outer = [(at[0] + math.cos(a0 + (a1 - a0) * i / n) * radius, at[1] + math.sin(a0 + (a1 - a0) * i / n) * radius) for i in range(n + 1)]
    inner = []
    for i in range(n - 1, 0, -1):
        s = i / n
        r = radius - belly * math.sin(math.pi * s) ** 0.8
        a = a0 + (a1 - a0) * s
        inner.append((at[0] + math.cos(a) * r, at[1] + math.sin(a) * r))
    return outer + inner


def arch(width, height, n=8):
    # Round-headed opening standing on y = 0.
    r = width * 0.5
    return [(-r, 0.0), (r, 0.0)] + [(math.cos(i * math.pi / n) * r, height - r + math.sin(i * math.pi / n) * r) for i in range(n + 1)]


def outline_offset(points, distance):
    # Positive distance grows a counter-clockwise outline.
    n = len(points)
    out = []
    for i in range(n):
        p0, p1, p2 = Vector(points[i - 1]), Vector(points[i]), Vector(points[(i + 1) % n])
        a, b = (p1 - p0), (p2 - p1)
        if a.length < 1e-9 or b.length < 1e-9:
            out.append(tuple(p1))
            continue
        na, nb = Vector((a.y, -a.x)).normalized(), Vector((b.y, -b.x)).normalized()
        m = na + nb
        k = m.length_squared
        out.append(tuple(p1 + (m * (2.0 / k) if k > 0.12 else na) * distance))
    return out


def smoothstep(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3.0 - 2.0 * t)


def lerp(a, b, t):
    return a + (b - a) * t


# -----------------------------------------------------------------------------
# Parts
# -----------------------------------------------------------------------------
class Part:
    __slots__ = ("verts", "polys", "tones", "ramp", "crease", "normals", "shade", "thin")

    def __init__(self, verts, polys, tones, ramp, crease, normals, shade, thin):
        self.verts, self.polys, self.tones, self.ramp = verts, polys, tones, ramp
        self.crease, self.normals, self.shade, self.thin = crease, normals, shade, thin


class PartBuilder:
    def __init__(self):
        self.parts = []
        self._matrix = [Matrix.Identity(4)]
        self._shade = [1.0]

    @contextlib.contextmanager
    def at(self, loc=(0.0, 0.0, 0.0), rot=(0.0, 0.0, 0.0), scale=1.0, matrix=None):
        # Everything added inside the block is placed in this local frame.
        local = matrix if matrix is not None else Matrix.LocRotScale(Vector(loc), Euler(rot, "XYZ"), Vector((scale,) * 3) if isinstance(scale, (int, float)) else Vector(scale))
        self._matrix.append(self._matrix[-1] @ local)
        try:
            yield self
        finally:
            self._matrix.pop()

    def add(self, verts, polys, tone, crease=50.0, ramp=None, normals=None, shade=1.0, thin=False, wound=False):
        """tone: one hex or a tuple of hex stops blended by `ramp` (per vertex, 0..1; part height by default).
        crease: edges sharper than this many degrees stay hard. thin: open single-sided sheet such as a leaf.
        wound: an open shell whose winding is already right; its signed volume says nothing about its outside."""
        matrix = self._matrix[-1]
        points = np.asarray([tuple(v) for v in verts], dtype=float)
        linear = np.array(matrix.to_3x3())
        points = points @ linear.T + np.array(matrix.translation)
        if normals is not None:
            normals = np.asarray([tuple(n) for n in normals], dtype=float) @ np.linalg.inv(linear)
        polys = [tuple(p) for p in polys]
        if not (thin or wound):
            polys = orient(points, polys)
        elif np.linalg.det(linear) < 0:
            polys = [p[::-1] for p in polys]
        tones = tone if isinstance(tone, tuple) else (tone,)
        if ramp is None and len(tones) > 1:
            z = points[:, 2]
            ramp = (z - z.min()) / max(1e-6, z.max() - z.min())
        shades = np.broadcast_to(np.asarray(shade, dtype=float), (len(points),)).copy()
        self.parts.append(Part(points, polys, tones, None if ramp is None else np.asarray(ramp, dtype=float), crease, normals, shades, thin))

    # --- Solids -------------------------------------------------------------
    def hexa(self, corners, tone, bevel=0.012, crease=75.0, cuts=(1, 1, 1), **kw):
        """Bevelled block through eight corners ordered x, then y, then z: 000 100 010 110 001 101 011 111.
        cuts splits the faces along x, y and z so occlusion has vertices to land on."""
        c = [Vector(p) for p in corners]
        lengths = [sum((c[i + step] - c[i]).length for i in starts) / 4.0 for step, starts in ((1, (0, 2, 4, 6)), (2, (0, 1, 4, 5)), (4, (0, 1, 2, 3)))]
        b = min(bevel, 0.32 * min(lengths))
        inset = [b / max(1e-6, length) for length in lengths]

        def place(u, v, w):
            x0 = c[0].lerp(c[1], u).lerp(c[2].lerp(c[3], u), v)
            x1 = c[4].lerp(c[5], u).lerp(c[6].lerp(c[7], u), v)
            return x0.lerp(x1, w)

        verts, polys, index = [], [], {}

        def vert(axis, side, i, j, ni, nj):
            # Vertex (i, j) of the grid on the face looking along +-axis, inset by the bevel.
            key = (axis, side, i, j)
            if key not in index:
                a1, a2 = (axis + 1) % 3, (axis + 2) % 3
                uvw = [0.0, 0.0, 0.0]
                uvw[axis] = float(side)
                uvw[a1] = lerp(inset[a1], 1.0 - inset[a1], i / ni)
                uvw[a2] = lerp(inset[a2], 1.0 - inset[a2], j / nj)
                index[key] = len(verts)
                verts.append(place(*uvw))
            return index[key]

        for axis in range(3):
            a1, a2 = (axis + 1) % 3, (axis + 2) % 3
            ni, nj = cuts[a1], cuts[a2]
            for side in (0, 1):
                for i in range(ni):
                    for j in range(nj):
                        quad = [vert(axis, side, i, j, ni, nj), vert(axis, side, i + 1, j, ni, nj), vert(axis, side, i + 1, j + 1, ni, nj), vert(axis, side, i, j + 1, ni, nj)]
                        polys.append(quad if side else quad[::-1])
        if b > 0.0:
            # Edge strips run along `axis` between the faces of the two other axes.
            for axis in range(3):
                a1, a2 = (axis + 1) % 3, (axis + 2) % 3
                n = cuts[axis]
                for s1 in (0, 1):
                    for s2 in (0, 1):
                        for k in range(n):
                            strip = []
                            for step in (k, k + 1):
                                # Face of a1: its own (a2, axis) grid. Face of a2: its (axis, a1) grid.
                                strip.append((vert(a1, s1, cuts[a2] if s2 else 0, step, cuts[a2], n), vert(a2, s2, step, cuts[a1] if s1 else 0, n, cuts[a1])))
                            quad = [strip[0][0], strip[0][1], strip[1][1], strip[1][0]]
                            polys.append(quad if s1 == s2 else quad[::-1])
            for sx in (0, 1):
                for sy in (0, 1):
                    for sz in (0, 1):
                        side = (sx, sy, sz)
                        tri = []
                        for axis in range(3):
                            a1, a2 = (axis + 1) % 3, (axis + 2) % 3
                            tri.append(vert(axis, side[axis], cuts[a1] if side[a1] else 0, cuts[a2] if side[a2] else 0, cuts[a1], cuts[a2]))
                        polys.append(tri if (sx + sy + sz) % 2 else tri[::-1])
        self.add(verts, polys, tone, crease=crease if b > 0.0 else 30.0, **kw)

    def box(self, size, center, tone, rot=(0.0, 0.0, 0.0), taper=(1.0, 1.0), bevel=0.012, worn=0.0, seed=0, **kw):
        """Bevelled box. taper scales the top face; worn pulls each corner in by up to that distance."""
        hx, hy, hz = size[0] * 0.5, size[1] * 0.5, size[2] * 0.5
        turn = Euler(rot, "XYZ").to_matrix()
        rng = random.Random(seed * 7919 + 13) if worn else None
        corners = []
        for z in (-1, 1):
            for y in (-1, 1):
                for x in (-1, 1):
                    tx, ty = taper if z > 0 else (1.0, 1.0)
                    p = Vector((x * hx * tx, y * hy * ty, z * hz))
                    if rng:
                        p -= Vector((x * rng.random(), y * rng.random(), (z * rng.random()) if z > 0 else 0.0)) * worn
                    corners.append(turn @ p + Vector(center))
        self.hexa(corners, tone, bevel=bevel, **kw)

    def lathe(self, profile, center, tone, n=16, phase=0.0, sxy=(1.0, 1.0), rot=(0.0, 0.0, 0.0), crease=42.0, flute=None, caps=(True, True), **kw):
        """Surface of revolution through (radius, height) points; the outside lies to the right of the profile's path, so
        it runs bottom to top, and back down for the inside of a bowl. flute(i, t) scales the radius."""
        turn = Euler(rot, "XYZ").to_matrix()
        origin = Vector(center)
        verts, polys, rings = [], [], []
        z0, z1 = profile[0][1], profile[-1][1]
        for r, z in profile:
            if r <= 1e-6:
                rings.append([len(verts)])
                verts.append(origin + turn @ Vector((0.0, 0.0, z)))
                continue
            ring = []
            for i in range(n):
                k = r * (flute(i, (z - z0) / max(1e-6, z1 - z0)) if flute else 1.0)
                a = phase + i * TAU / n
                ring.append(len(verts))
                verts.append(origin + turn @ Vector((math.cos(a) * k * sxy[0], math.sin(a) * k * sxy[1], z)))
            rings.append(ring)
        for low, high in zip(rings, rings[1:]):
            for i in range(n):
                j = (i + 1) % n
                if len(low) == 1 and len(high) == 1:
                    break
                if len(low) == 1:
                    polys.append((low[0], high[j], high[i]))
                elif len(high) == 1:
                    polys.append((low[i], low[j], high[0]))
                else:
                    polys.append((low[i], low[j], high[j], high[i]))
        if caps[0] and len(rings[0]) > 1:
            polys.append(tuple(reversed(rings[0])))
        if caps[1] and len(rings[-1]) > 1:
            polys.append(tuple(rings[-1]))
        shut = all(cap or len(ring) == 1 for cap, ring in zip(caps, (rings[0], rings[-1])))
        self.add(verts, polys, tone, crease=crease, wound=not shut, **kw)

    def cyl(self, r0, r1, depth, center, tone, n=16, rot=(0.0, 0.0, 0.0), sxy=(1.0, 1.0), bevel=0.01, phase=0.0, **kw):
        b = min(bevel, depth * 0.3, max(r0, r1) * 0.3)
        h = depth * 0.5
        profile = [(max(0.0, r0 - b), -h), (r0, -h + b), (r1, h - b), (max(0.0, r1 - b), h)] if b > 0.0 else [(r0, -h), (r1, h)]
        kw.setdefault("crease", 62.0 if b > 0.0 else 42.0)
        self.lathe(profile, center, tone, n=n, rot=rot, sxy=sxy, phase=phase, **kw)

    def ball(self, radius, center, tone, scale=(1.0, 1.0, 1.0), n=12, m=8, rot=(0.0, 0.0, 0.0), **kw):
        profile = [(math.sin(math.pi * i / m), -math.cos(math.pi * i / m)) for i in range(m + 1)]
        profile = [(0.0 if i in (0, m) else r * radius, z * radius) for i, (r, z) in enumerate(profile)]
        local = Matrix.LocRotScale(Vector(center), Euler(rot, "XYZ"), Vector(scale))
        with self.at(matrix=local):
            self.lathe(profile, (0.0, 0.0, 0.0), tone, n=n, crease=180.0, **kw)

    def sweep(self, points, section, tone, side=None, closed=False, scales=None, crease=55.0, caps=True, **kw):
        """Pushes a closed 2D section along a polyline. `side` fixes the section's v axis (for arcs that lie in a
        plane); without it the frame turns as little as possible."""
        pts = [Vector(p) for p in points]
        count = len(pts)
        tangents = []
        for i in range(count):
            a = pts[i - 1] if (i or closed) else pts[i]
            b = pts[(i + 1) % count] if (i + 1 < count or closed) else pts[i]
            tangents.append((b - a).normalized())
        verts, polys, previous = [], [], None
        for i in range(count):
            t = tangents[i]
            if side is not None:
                v = Vector(side)
            elif previous is None:
                v = Vector((0.0, 0.0, 1.0)) if abs(t.z) < 0.9 else Vector((1.0, 0.0, 0.0))
            else:
                v = previous
            v = (v - t * v.dot(t)).normalized()
            previous = v
            u = t.cross(v)
            k = scales[i] if scales else 1.0
            ku, kv = k if isinstance(k, tuple) else (k, k)
            # Hold the section's width through a bend.
            if 0 < i < count - 1 or closed:
                bend = max(0.55, (pts[i] - pts[i - 1]).normalized().dot(t))
                ku /= bend if side is not None else 1.0
            verts.extend(pts[i] + u * (a * ku) + v * (b * kv) for a, b in section)
        n = len(section)
        for i in range(count if closed else count - 1):
            a, b = i * n, ((i + 1) % count) * n
            for k in range(n):
                m = (k + 1) % n
                polys.append((a + k, a + m, b + m, b + k))
        if caps and not closed:
            polys.append(tuple(range(n))[::-1])
            polys.append(tuple(range((count - 1) * n, count * n)))
        self.add(verts, polys, tone, crease=crease, **kw)

    def tube(self, points, radius, tone, n=6, closed=False, **kw):
        radii = radius if isinstance(radius, (list, tuple)) else [radius] * len(points)
        kw.setdefault("crease", 75.0)
        self.sweep(points, ngon(n, 1.0, phase=math.pi / n), tone, closed=closed, scales=list(radii), **kw)

    def ring(self, radius, width, thickness, center, tone, n=24, rot=(0.0, 0.0, 0.0), sxy=(1.0, 1.0), bevel=0.3, phase=0.0, **kw):
        # Rounded square-section hoop lying in XY before rotation.
        b = min(width, thickness) * bevel
        with self.at(center, rot):
            points = [(math.cos(phase + i * TAU / n) * radius * sxy[0], math.sin(phase + i * TAU / n) * radius * sxy[1], 0.0) for i in range(n)]
            self.sweep(points, rect(width * 0.5, thickness * 0.5, b), tone, side=(0.0, 0.0, 1.0), closed=True, crease=75.0, **kw)

    def arc(self, center, radius, width, depth, a0, a1, tone, n=12, squash=1.0, plane="XZ", taper=False, bevel=0.3, **kw):
        """Bevelled band following an arc that stands in the XZ or YZ plane; taper thins both ends to a point."""
        cx, cy, cz = center
        points, scales = [], []
        for i in range(n + 1):
            s = i / n
            a = a0 + (a1 - a0) * s
            u, v = math.cos(a) * radius, math.sin(a) * radius * squash
            points.append((cx + u, cy, cz + v) if plane == "XZ" else (cx, cy + u, cz + v))
            k = max(0.08, math.sin(math.pi * s) ** 0.7) if taper else 1.0
            scales.append((k, lerp(0.5, 1.0, k) if taper else 1.0))
        b = min(width, depth) * bevel
        self.sweep(points, rect(width * 0.5, depth * 0.5, b), tone, side=(0.0, 1.0, 0.0) if plane == "XZ" else (1.0, 0.0, 0.0), scales=scales, crease=75.0, **kw)

    def prism(self, outline, z0, z1, tone, bevel=0.0, base_bevel=0.0, top=1.0, crease=None, **kw):
        """Upright extrusion of a 2D outline (convex or not) with a bevelled upper and lower rim."""
        area = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(outline, outline[1:] + outline[:1]))
        ring = list(outline) if area > 0 else list(outline)[::-1]
        cx = sum(p[0] for p in ring) / len(ring)
        cy = sum(p[1] for p in ring) / len(ring)

        def scaled(points, k):
            return [(cx + (x - cx) * k, cy + (y - cy) * k) for x, y in points]

        levels = []
        if base_bevel > 0.0:
            levels.append((outline_offset(ring, -base_bevel), z0))
        levels.append((ring, z0 + base_bevel))
        if bevel > 0.0:
            levels.append((scaled(ring, top), z1 - bevel))
            levels.append((outline_offset(scaled(ring, top), -bevel), z1))
        else:
            levels.append((scaled(ring, top), z1))
        self.skin([[(x, y, z) for x, y in points] for points, z in levels], tone, crease=crease if crease is not None else (66.0 if bevel > 0.0 else 35.0), **kw)

    def moulding(self, outline, profile, tone, crease=34.0, caps=(True, True), **kw):
        """Cornice or plinth: the outline is offset by each profile point (distance, z), bottom to top."""
        self.skin([[(x, y, z) for x, y in outline_offset(outline, d)] for d, z in profile], tone, crease=crease, caps=caps, **kw)

    def skin(self, rings, tone, crease=50.0, caps=(True, True), closed=False, **kw):
        """One surface through equal-length rings; a ring whose points coincide becomes a single apex."""
        verts, polys, loops = [], [], []
        for ring in rings:
            ring = [Vector(p) for p in ring]
            if max((p - ring[0]).length for p in ring) < 1e-6:
                loops.append([len(verts)])
                verts.append(ring[0])
            else:
                loops.append(list(range(len(verts), len(verts) + len(ring))))
                verts.extend(ring)
        n = max(len(loop) for loop in loops)
        pairs = list(zip(loops, loops[1:])) + ([(loops[-1], loops[0])] if closed else [])
        for low, high in pairs:
            for i in range(n):
                j = (i + 1) % n
                if len(low) == 1:
                    polys.append((low[0], high[j], high[i]))
                elif len(high) == 1:
                    polys.append((low[i], low[j], high[0]))
                else:
                    polys.append((low[i], low[j], high[j], high[i]))
        if not closed:
            if caps[0] and len(loops[0]) > 1:
                polys.append(tuple(reversed(loops[0])))
            if caps[1] and len(loops[-1]) > 1:
                polys.append(tuple(loops[-1]))
        self.add(verts, polys, tone, crease=crease, **kw)

    def gem(self, radius, height, center, tone, n=6, phase=0.0, waist=0.42, **kw):
        # Cut crystal: two points around a girdle.
        x, y, z = center
        z0, z1 = z - height * 0.5, z + height * 0.5
        girdle = z0 + height * waist
        b = height * 0.05
        ring = ngon(n, radius, phase=phase, at=(x, y))
        self.skin([[(x, y, z0)] * n, [(a, c, girdle - b) for a, c in ring], [(a, c, girdle + b) for a, c in ring], [(x, y, z1)] * n], tone, crease=20.0, **kw)

    def shard(self, base, radius, height, tone, tip=None, lean=(0.0, 0.0), n=6, phase=0.0, sink=0.02, **kw):
        """Upright crystal: a faceted prism with softened edges whose top third closes to a point off its axis."""
        turn = Euler((lean[0], lean[1], 0.0), "XYZ").to_matrix()
        origin = Vector(base)
        tones = (tone, tip or tone)
        shoulder = height * 0.62

        def ring(r, z, slope=0.0):
            points = []
            for i in range(n):
                a = phase + i * TAU / n
                for side in (-1, 1):
                    # Two points per edge leave a thin worn strip between the facets.
                    b = a + side * 0.11
                    points.append(origin + turn @ Vector((math.cos(b) * r, math.sin(b) * r, z + slope * math.cos(a - phase - 0.7) * r)))
            return points

        apex = origin + turn @ Vector((radius * 0.16, radius * 0.1, height))
        rings = [ring(radius * 0.84, -sink), ring(radius, shoulder, 0.55), [apex] * (2 * n)]
        ramp = [0.0] * (2 * n) + [0.45] * (2 * n) + [1.0]
        self.skin(rings, tones, crease=24.0, ramp=ramp, **kw)

    def tile(self, back_left, back_right, front_right, front_left, out, tone, lift=0.01, thick=0.012, round_=0.3, **kw):
        """Overlapping shingle: the back edge tucks under the next course, the front edge is rounded and lifted.
        `out` only says which side is the weather side."""
        bl, br, fr, fl = (Vector(p) for p in (back_left, back_right, front_right, front_left))
        normal = (fl - bl).cross(br - bl) + (fr - br).cross(br - bl)
        if normal.dot(Vector(out)) < 0.0:
            bl, br, fr, fl, normal = br, bl, fl, fr, -normal
        normal.normalize()
        up = normal * lift
        run_l, run_r, mid = (fl - bl) * round_, (fr - br) * round_, (fl + fr) * 0.5
        top = [bl, fl - run_l + up, fl.lerp(mid, 0.42) - run_l * 0.18 + up, fr.lerp(mid, 0.42) - run_r * 0.18 + up, fr - run_r + up, br]
        verts = top + [p - normal * thick for p in top[1:5]]
        polys = [(0, 1, 2, 3, 4, 5)] + [(1 + i, 6 + i, 7 + i, 2 + i) for i in range(3)] + [(0, 6, 1), (4, 9, 5)]
        self.add(verts, polys, tone, crease=100.0, thin=True, **kw)

    def from_bmesh(self, bm, tone, **kw):
        bm.verts.index_update()
        self.add([v.co.copy() for v in bm.verts], [[v.index for v in f.verts] for f in bm.faces], tone, **kw)
        bm.free()

    def cleaved(self, size, center, planes, tone, bevel=0.012, joints=(), gap=0.010, core=None, crease=70.0, **kw):
        """Stone cut from a block by planes (normal, distance from the centre as a share of the half size), with every
        edge worn to a narrow strip. joints split it into slabs along further planes; `core` darkens the cracks."""
        half = Vector(size) * 0.5
        pieces = [list(planes)]
        for normal, distance in joints:
            n = Vector(normal).normalized()
            shrink = gap / max(1e-6, (Vector((n.x * half.x, n.y * half.y, n.z * half.z))).length) * 0.5
            pieces = [piece + [(tuple(n * s), s * distance - shrink)] for piece in pieces for s in (1, -1)]
        for index, piece in enumerate(pieces + ([list(planes)] if core and joints else [])):
            inner = index == len(pieces)
            bm = bmesh.new()
            bmesh.ops.create_cube(bm, size=2.0)
            for normal, distance in piece:
                n = Vector(normal).normalized()
                cut = bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=n * distance, plane_no=n, clear_outer=True, dist=1e-5)
                edges = [e for e in cut["geom_cut"] if isinstance(e, bmesh.types.BMEdge)]
                if edges:
                    bmesh.ops.edgenet_fill(bm, edges=edges)
            if not bm.faces:
                bm.free()
                continue
            k = 0.955 if inner else 1.0
            for v in bm.verts:
                v.co = Vector((v.co.x * half.x * k, v.co.y * half.y * k, v.co.z * half.z * k))
            bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=bevel * 0.6)
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
            if not inner:
                bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=1, profile=0.5, affect="EDGES", clamp_overlap=True)
            bmesh.ops.translate(bm, vec=Vector(center), verts=bm.verts)
            if inner:
                self.from_bmesh(bm, core, crease=crease)
                continue
            ramp = None
            if isinstance(tone, tuple):
                ramp = [min(1.0, max(0.0, (v.co.z - center[2]) / size[2] + 0.5)) for v in bm.verts]
            self.from_bmesh(bm, tone, crease=crease, ramp=ramp, **kw)


def orient(points, polys):
    # Constructors wind consistently; the signed volume tells whether the whole shell is inside out.
    centre = points.mean(axis=0)
    volume = 0.0
    for poly in polys:
        a = points[poly[0]] - centre
        for i in range(1, len(poly) - 1):
            volume += float(np.dot(a, np.cross(points[poly[i]] - centre, points[poly[i + 1]] - centre)))
    return [p[::-1] for p in polys] if volume < 0.0 else polys


# -----------------------------------------------------------------------------
# Foliage: single-sided folded leaves that share the normal of the mass they grow on
# -----------------------------------------------------------------------------
class Leaves:
    """Collects many leaves into one part. A leaf is a pointed oval folded along its midrib: 6 vertices, 4 triangles
    (4 and 2 when `simple`)."""

    def __init__(self, tones):
        self.tones = tones
        self.verts, self.polys, self.normals, self.ramp, self.shade = [], [], [], [], []

    def leaf(self, at, along, out, length, width, t=(0.2, 0.8), fold=0.16, curl=0.0, soft=None, soften=0.65, belly=0.30, shade=1.0, simple=False):
        """along: growth direction; out: the side that faces the viewer; soft: normal of the mass underneath."""
        at, along = Vector(at), Vector(along).normalized()
        out = Vector(out)
        out = (out - along * out.dot(along)).normalized()
        across = along.cross(out)
        soft = Vector(soft).normalized() if soft is not None else out
        half = width * 0.5
        start = len(self.verts)

        def station(u, side, share):
            # The blade arches: it rises over the first half and drops to the tip.
            rise = curl * length * (math.sin(math.pi * min(1.0, u * 1.1)) * 0.35 - u * u)
            p = at + along * (length * u) + out * (rise + abs(side) * fold * half * share) + across * (side * half * share)
            n = (out - across * (side * fold * 1.6) + along * (curl * (u - 0.35) * 1.4)).normalized()
            self.verts.append(p)
            self.normals.append(n.lerp(soft, soften).normalized())
            self.ramp.append(lerp(t[0], t[1], u ** 0.8) + (0.06 if side else 0.0))
            self.shade.append(shade)

        station(0.0, 0, 0.0)
        if simple:
            station(0.5, -1, 1.0)
            station(1.0, 0, 0.0)
            station(0.5, 1, 1.0)
            self.polys += [(start, start + 2, start + 1), (start, start + 3, start + 2)]
            return
        far = min(0.92, belly + 0.40)
        station(belly, -1, 0.94)
        station(far, -1, 0.70)
        station(1.0, 0, 0.0)
        station(far, 1, 0.70)
        station(belly, 1, 0.94)
        self.polys += [(start, start + 2, start + 1), (start, start + 3, start + 2), (start, start + 4, start + 3), (start, start + 5, start + 4)]

    def flush(self, pb: PartBuilder):
        if self.verts:
            pb.add(self.verts, self.polys, self.tones, ramp=np.clip(self.ramp, 0.0, 1.0), normals=self.normals, shade=self.shade, thin=True)


# -----------------------------------------------------------------------------
# Combined mesh: fit, cull, normals, occlusion, colour
# -----------------------------------------------------------------------------
RAYS = []
for _i in range(56):
    _z, _a = (_i + 0.5) / 28 - 1.0, _i * 2.3999632297
    _r = math.sqrt(1.0 - _z * _z)
    RAYS.append(Vector((_r * math.cos(_a), _r * math.sin(_a), _z)))


def _rays(yaws, *elevations):
    return [Vector((math.cos(e) * math.cos(a), math.cos(e) * math.sin(a), math.sin(e))) for e in map(math.radians, elevations) for a in (i * TAU / yaws + 0.2 for i in range(yaws))]


VIEW_RAYS = _rays(12, 35.0) + _rays(8, 18.0, 62.0)
SHADE_RAYS = _rays(6, -42.0)


def polygon_normals(points, polys):
    normals = np.zeros((len(polys), 3))
    for i, poly in enumerate(polys):
        p = points[list(poly)]
        q = np.roll(p, -1, axis=0)
        normals[i] = np.cross(p - p[0], q - p[0]).sum(axis=0) * 0.5
    areas = np.linalg.norm(normals, axis=1)
    return normals / np.maximum(areas, 1e-12)[:, None], areas


def triangulate(points, poly):
    if len(poly) == 3:
        return [poly]
    p = points[list(poly)]
    if len(poly) == 4:
        # Split along the diagonal that keeps the two halves flatter, the shorter one when they tie.
        def fold(a, b, c, d):
            n1, n2 = np.cross(p[b] - p[a], p[c] - p[a]), np.cross(p[c] - p[a], p[d] - p[a])
            return float(np.dot(n1, n2) / max(1e-15, np.linalg.norm(n1) * np.linalg.norm(n2)))
        first, second = fold(0, 1, 2, 3), fold(1, 2, 3, 0)
        if abs(first - second) < 0.02:
            use_first = np.linalg.norm(p[0] - p[2]) <= np.linalg.norm(p[1] - p[3])
        else:
            use_first = first > second
        order = ((0, 1, 2), (0, 2, 3)) if use_first else ((1, 2, 3), (1, 3, 0))
        return [tuple(poly[k] for k in tri) for tri in order]
    normal = np.cross(p - p[0], np.roll(p, -1, axis=0) - p[0]).sum(axis=0)
    out = []
    for tri in tessellate_polygon([[Vector(v) for v in p]]):
        a, b, c = tri
        n = np.cross(p[b] - p[a], p[c] - p[a])
        if np.linalg.norm(n) < 1e-13:
            continue
        out.append(tuple(poly[k] for k in (tri if np.dot(n, normal) > 0 else tri[::-1])))
    return out


def smooth_corner_normals(corner_vert, corner_poly, normals, areas, crease):
    # Every corner averages the faces around its vertex that lie within the crease angle. Squared areas let a wide
    # face keep its own direction while the narrow bevel beside it turns through the edge.
    order = np.argsort(corner_vert, kind="stable")
    verts = corner_vert[order]
    starts = np.flatnonzero(np.r_[True, verts[1:] != verts[:-1]])
    counts = np.diff(np.r_[starts, len(verts)])
    size = np.repeat(counts, counts)
    first = np.repeat(starts, counts)
    left = np.repeat(np.arange(len(verts)), size)
    offset = np.arange(len(left)) - np.repeat(np.cumsum(size) - size, size)
    right = np.repeat(first, size) + offset
    ci, cj = order[left], order[right]
    pi, pj = corner_poly[ci], corner_poly[cj]
    near = np.einsum("ij,ij->i", normals[pi], normals[pj]) >= np.cos(np.radians(np.minimum(crease[pi], 180.0))) - 1e-6
    weight = areas[pj] ** 2 * near
    total = np.zeros((len(corner_vert), 3))
    np.add.at(total, ci, normals[pj] * weight[:, None])
    length = np.linalg.norm(total, axis=1)
    flat = length < 1e-20
    total[flat] = normals[corner_poly[flat]]
    length[flat] = 1.0
    return total / length[:, None]


def build_mesh(pb: PartBuilder, key: str, dims, lock_x=False, z_offset=0.0, fit="center", occlusion=0.72, reach=None, ground=True):
    """fit: "center" recentres the bounds as the contract asks; "root" keeps x = y = 0 at the ground in place and
    slides only the upper part, so a trunk stays on its collision circle while the crown fills the bounds."""
    parts = pb.parts
    offsets = np.cumsum([0] + [len(p.verts) for p in parts])
    points = np.vstack([p.verts for p in parts])
    lo, hi = points.min(axis=0), points.max(axis=0)
    span = np.maximum(hi - lo, 1e-6)
    centre = (lo + hi) * 0.5
    scale = np.array(dims, dtype=float) / span
    if lock_x:
        scale[0], centre[0] = 1.0, 0.0
    pb.fit_scale = tuple(float(s) for s in scale)
    if fit == "root":
        height = (points[:, 2] - lo[2]) / span[2]
        slide = np.clip(height / 0.45, 0.0, 1.0)
        slide = slide * slide * (3.0 - 2.0 * slide)
        points[:, 0] -= centre[0] * slide
        points[:, 1] -= centre[1] * slide
        # The slide changes the bounds a little when low parts reach the edge; settle on the final box.
        lo, hi = points.min(axis=0), points.max(axis=0)
        reach_xy = np.maximum(np.abs(lo[:2]), np.abs(hi[:2]))
        scale[:2] = np.array(dims[:2]) * 0.5 / np.maximum(reach_xy, 1e-6)
        points[:, :2] *= scale[:2]
    else:
        points[:, :2] = (points[:, :2] - centre[:2]) * scale[:2]
    points[:, 2] = (points[:, 2] - lo[2]) * scale[2] + z_offset

    polys, poly_part = [], []
    for index, part in enumerate(parts):
        base = int(offsets[index])
        polys += [tuple(base + v for v in poly) for poly in part.polys]
        poly_part += [index] * len(part.polys)
    poly_part = np.array(poly_part)
    normals, areas = polygon_normals(points, polys)
    keep = areas > 1e-10
    # Nobody sees the face an object stands on.
    floor = points[:, 2].min()
    for i, poly in enumerate(polys):
        if keep[i] and normals[i][2] < -0.95 and max(points[v][2] for v in poly) < floor + 1e-4:
            keep[i] = False
    thin = np.array([p.thin for p in parts])

    # Drop faces no camera can see: the game looks down from any yaw, never from below. Undersides that end a light
    # ray stay, because three.js draws the back faces into the shadow map.
    vectors = [Vector(p) for p in points]
    every, every_part = [], []
    for i, poly in enumerate(polys):
        if areas[i] > 1e-10:
            for tri in triangulate(points, poly):
                every.append(tri)
                every_part.append(int(poly_part[i]))
    shell = BVHTree.FromPolygons(vectors, every, all_triangles=True)

    def free(origin, ray, limit):
        # A single-sided sheet hides nothing when it is seen from behind.
        for _ in range(12):
            hit, face_normal, face, far = shell.ray_cast(origin, ray, limit)
            if hit is None:
                return True
            if not thin[every_part[face]] or face_normal.dot(ray) < 0.0:
                return False
            limit -= far
            origin = hit + ray * 2e-5
        return False

    size = max(dims) * 4.0
    for i, poly in enumerate(polys):
        if not keep[i]:
            continue
        normal = Vector(normals[i])
        corners = [vectors[v] for v in poly]
        middle = sum(corners, Vector()) / len(corners)
        spots = [middle]
        for a, b in zip(corners, corners[1:] + corners[:1]):
            span = (b - a).length
            for t in ((0.5,) if span < 0.04 else (0.06, 0.28, 0.5, 0.72, 0.94)):
                p = a.lerp(b, t)
                reach = (middle - p).length
                # Just inside the rim, and halfway in: a wide slab may show only a narrow margin.
                spots += [p.lerp(middle, min(0.2, 0.004 / max(1e-6, reach))), p.lerp(middle, 0.4)]
        spots = [p + normal * 4e-4 for p in spots]
        views = [ray for ray in VIEW_RAYS if normal.dot(ray) > 0.04]
        if any(free(p, ray, size) for p in spots for ray in views):
            continue
        if areas[i] > 6e-4 and normal.z < 0.3 and any(free(p, ray, 0.05) for p in spots[:4] for ray in SHADE_RAYS if normal.dot(ray) > 0.1):
            continue
        keep[i] = False
    # A belly that overhangs its own foot hides every face at ground level; keep that ring so the bounds still reach
    # the ground.
    heights = [[points[v][2] - floor for v in poly] for poly in polys]
    footing = np.array([areas[i] > 1e-10 and min(h) < 1e-4 < max(h) for i, h in enumerate(heights)])
    if not keep[footing].any():
        keep |= footing

    polys = [poly for poly, k in zip(polys, keep) if k]
    poly_part, normals, areas = poly_part[keep], normals[keep], areas[keep]
    corner_vert = np.array([v for poly in polys for v in poly])
    corner_poly = np.repeat(np.arange(len(polys)), [len(p) for p in polys])
    crease = np.array([p.crease for p in parts], dtype=float)[poly_part]
    corner_normal = smooth_corner_normals(corner_vert, corner_poly, normals, areas, crease)
    explicit = np.zeros((len(points), 3))
    has_explicit = np.zeros(len(points), dtype=bool)
    for index, part in enumerate(parts):
        if part.normals is not None:
            explicit[offsets[index]:offsets[index + 1]] = part.normals / scale
            has_explicit[offsets[index]:offsets[index + 1]] = True
    mask = has_explicit[corner_vert]
    if mask.any():
        own = explicit[corner_vert[mask]]
        corner_normal[mask] = own / np.maximum(np.linalg.norm(own, axis=1), 1e-9)[:, None]

    tris = []
    for i, poly in enumerate(polys):
        slot = {v: k for k, v in enumerate(poly)}
        for tri in triangulate(points, poly):
            tris.append((tri, i, tuple(slot[v] for v in tri)))
    first_corner = np.r_[0, np.cumsum([len(p) for p in polys])]

    # Ambient occlusion per distinct (vertex, normal), so it never adds a seam of its own.
    rounded = np.round(corner_normal * 64).astype(int)
    samples, corner_sample, sample_poly = {}, np.zeros(len(corner_vert), dtype=int), []
    for c in range(len(corner_vert)):
        tag = (int(corner_vert[c]),) + tuple(rounded[c])
        if tag not in samples:
            samples[tag] = len(samples)
            sample_poly.append(c)
        corner_sample[c] = samples[tag]
    all_tris = [t[0] for t in tris]
    owner = [int(poly_part[t[1]]) for t in tris]
    scene_points = list(vectors)
    scene_tris = list(all_tris)
    if ground:
        r = max(dims) * 4.0
        base = len(scene_points)
        z = z_offset if z_offset < 0 else 0.0
        scene_points += [Vector((-r, -r, z)), Vector((r, -r, z)), Vector((r, r, z)), Vector((-r, r, z))]
        scene_tris += [(base, base + 1, base + 2), (base, base + 2, base + 3)]
    tree = BVHTree.FromPolygons(scene_points, scene_tris, all_triangles=True)
    distance_limit = reach if reach is not None else min(0.3, max(0.05, max(dims) * 0.22))
    centres = {}
    for i, poly in enumerate(polys):
        centres[i] = Vector(points[list(poly)].mean(axis=0))
    light = np.zeros(len(samples))
    valid = np.ones(len(samples), dtype=bool)
    lift = max(dims) * 0.0006 + 0.0006
    for s, c in enumerate(sample_poly):
        normal = Vector(corner_normal[c])
        poly = int(corner_poly[c])
        at = vectors[int(corner_vert[c])]
        inward = centres[poly] - at
        # Sample just inside the face so a neighbour that only touches the edge does not blacken it.
        origin = at + inward * min(0.12, 0.012 / max(1e-6, inward.length)) + normal * lift
        total = blocked = backs = count = 0.0
        for ray in RAYS:
            weight = normal.dot(ray)
            if weight <= 0.02:
                continue
            total += weight
            count += 1
            hit, face_normal, face, far = tree.ray_cast(origin, ray, distance_limit)
            if hit is None:
                continue
            if face < len(owner) and not parts[owner[face]].thin and face_normal.dot(ray) > 0.0:
                backs += 1
            fade = 1.0 - far / distance_limit
            blocked += weight * fade
        light[s] = 1.0 - occlusion * blocked / max(1e-6, total)
        valid[s] = backs < count * 0.4
    # Vertices hidden inside another part take the mean of the visible corners of their faces.
    if not valid.all():
        for _ in range(3):
            total = np.zeros(len(samples))
            count = np.zeros(len(samples))
            for i in range(len(polys)):
                ids = corner_sample[first_corner[i]:first_corner[i + 1]]
                good = ids[valid[ids]]
                if len(good) == len(ids) or len(good) == 0:
                    continue
                for s in ids[~valid[ids]]:
                    total[s] += light[good].mean() * len(good)
                    count[s] += len(good)
            ready = (~valid) & (count > 0)
            if not ready.any():
                break
            light[ready] = total[ready] / count[ready]
            valid |= ready
        light[~valid] = 0.72

    # Colour: tone ramp, then one occlusion factor scaled so the most open spot of each tone keeps its palette value.
    palette = sorted({tone.upper() for part in parts for tone in part.tones})
    slot = {tone: i for i, tone in enumerate(palette)}
    linear = np.array([hex_to_linear_rgba(tone)[:3] for tone in palette])
    weights = np.zeros((len(points), len(palette)))
    shade = np.concatenate([p.shade for p in parts])
    for index, part in enumerate(parts):
        rows = slice(offsets[index], offsets[index + 1])
        stops = len(part.tones)
        if stops == 1:
            weights[rows, slot[part.tones[0].upper()]] = 1.0
            continue
        x = np.clip(part.ramp, 0.0, 1.0) * (stops - 1)
        low = np.minimum(np.floor(x).astype(int), stops - 2)
        for k in range(len(x)):
            weights[offsets[index] + k, slot[part.tones[low[k]].upper()]] += 1.0 - (x[k] - low[k])
            weights[offsets[index] + k, slot[part.tones[low[k] + 1].upper()]] += x[k] - low[k]
    # Fixed steps of brightness, too fine to see, keep flat areas flat and compress far better.
    corner_factor = np.round(light[corner_sample] * shade[corner_vert] * SHADE_STEPS) / SHADE_STEPS
    corner_weight = weights[corner_vert]
    peaks = np.ones(len(palette))
    shown = []
    for k in range(len(palette)):
        pure = corner_weight[:, k] > 0.985
        if pure.any():
            peaks[k] = corner_factor[pure].max()
            shown.append(palette[k])
        elif (corner_weight[:, k] > 0.3).any():
            peaks[k] = corner_factor[corner_weight[:, k] > 0.3].max()
    corner_colour = np.clip((corner_weight @ linear) * (corner_factor / (corner_weight @ peaks))[:, None], 0.0, 1.0)

    used = sorted({v for tri in all_tris for v in tri})
    remap = {v: i for i, v in enumerate(used)}
    mesh = bpy.data.meshes.new(key)
    mesh.from_pydata([tuple(points[v]) for v in used], [], [tuple(remap[v] for v in tri) for tri in all_tris])
    loops = [first_corner[i] + k for tri, i, slots in tris for k in slots]
    mesh.polygons.foreach_set("use_smooth", [True] * len(all_tris))
    colour = mesh.color_attributes.new(name="COLOR_0", type="FLOAT_COLOR", domain="CORNER")
    rgba = np.ones((len(loops), 4))
    rgba[:, :3] = corner_colour[loops]
    colour.data.foreach_set("color", rgba.ravel())
    mesh.color_attributes.active_color = colour
    mesh.color_attributes.render_color_index = 0
    mesh.normals_split_custom_set([tuple(corner_normal[c]) for c in loops])
    mesh.update()
    mesh.materials.append(get_or_create_diorama_material())
    obj = bpy.data.objects.new(key, mesh)
    bpy.context.collection.objects.link(obj)
    obj["used_palette_colors"] = shown
    obj["culled"] = int((~keep).sum())
    parts.clear()
    return obj


def export_glb(obj, folder: str, key: str):
    os.makedirs(folder, exist_ok=True)
    path = os.path.join(folder, f"{key}.glb")
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_all_vertex_colors=True,
        export_active_vertex_color_when_no_material=True,
        export_cameras=False,
        export_lights=False,
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
        export_draco_position_quantization=14,
        export_draco_normal_quantization=10,
        export_draco_texcoord_quantization=12,
        export_draco_color_quantization=12,
    )
    return path


def verify_glb_colors(glb_path: str, key: str, expected_hex_list, names=None):
    """Re-imports the GLB and checks that every palette tone survives in COLOR_0 within 6/255 of its sRGB value."""
    before_objs, before_meshes, before_mats = set(bpy.data.objects), set(bpy.data.meshes), set(bpy.data.materials)
    bpy.ops.import_scene.gltf(filepath=glb_path)
    new_objs = set(bpy.data.objects) - before_objs
    samples = []
    for obj in new_objs:
        if obj.type != "MESH" or not len(obj.data.color_attributes):
            continue
        data = (obj.data.color_attributes.get("COLOR_0") or obj.data.color_attributes[0]).data
        flat = np.zeros(len(data) * 4)
        data.foreach_get("color", flat)
        samples.append(flat.reshape(-1, 4)[:, :3])
    for obj in new_objs:
        bpy.data.objects.remove(obj, do_unlink=True)
    for mesh in set(bpy.data.meshes) - before_meshes:
        bpy.data.meshes.remove(mesh, do_unlink=True)
    for mat in set(bpy.data.materials) - before_mats:
        bpy.data.materials.remove(mat, do_unlink=True)
    if not samples:
        print(f"[COLOR VERIFY FAIL] COLOR_0 missing on imported mesh in {glb_path}")
        sys.exit(1)
    colours = np.vstack(samples)
    results = {}
    for hex_str in expected_hex_list:
        label = (names or {}).get(hex_str.upper(), hex_str)
        target = np.array(hex_to_linear_rgba(hex_str)[:3])
        # Judge the nearest few samples in sRGB; the nearest in linear space is not always the nearest on screen.
        near = colours[np.argsort(((colours - target) ** 2).sum(axis=1))[:64]]
        want = hex_to_srgb_255(hex_str)
        best = min(near, key=lambda c: max(abs(linear_to_srgb(c[i]) * 255.0 - want[i]) for i in range(3)))
        got = [linear_to_srgb(v) * 255.0 for v in best]
        diff = max(abs(got[i] - want[i]) for i in range(3))
        if diff > 6.0:
            print(f"[COLOR VERIFY FAIL] {key} ({label} {hex_str}): max_diff {diff:.2f}/255 exceeds 6/255")
            sys.exit(1)
        results[label] = {
            "paletteHex": hex_str,
            "measuredHex": "#" + "".join(f"{int(round(v)):02X}" for v in got),
            "measuredSrgb255": [round(v, 2) for v in got],
            "measuredLinear": [round(float(v), 4) for v in best],
            "maxDiff255": round(diff, 2),
        }
    print(f"[COLOR VERIFY] {key}: {len(results)} tones within 6/255")
    return results
