# -*- coding: utf-8 -*-
"""Landmarks and street furniture: the gate, the altar stage, the bridge, the spring, lamps, benches and small
crystal pieces. Walkable tops, passage widths and the heights that runtime lights hang from stay fixed.
"""
import math
import random

from mathutils import Vector

from sanctum_architecture import STEP_TONES, _stand, gear
from sanctum_flora import planter_flowers
from sanctum_kit import PALETTE as C, TAU, crescent, lerp, outline_offset, rect, star
from sanctum_masonry import DARK_STONE, STONE, column, constellation, courses, face, lantern, paving, plate, steps


def ring_courses(pb, r0, r1, levels, count, tones, seed=1, sxy=(1.0, 1.0), bevel=0.008, gap=0.004, jitter=0.10, batter=0.0):
    # Arc blocks; each is split once so the outside follows the circle.
    rng = random.Random(seed * 311)
    for level, (z0, z1) in enumerate(zip(levels, levels[1:])):
        for i in range(count):
            a0, a1 = (i + 0.5 * (level % 2)) * TAU / count, (i + 1 + 0.5 * (level % 2)) * TAU / count
            trim = gap * 0.5 / r1
            corners = [(math.cos(a) * (r - batter * w) * sxy[0], math.sin(a) * (r - batter * w) * sxy[1], z) for z, w in ((z0 + 0.002, 0.0), (z1 - 0.002, 1.0)) for r in (r0, r1) for a in (a0 + trim, a1 - trim)]
            pb.hexa(corners, tones[rng.randrange(len(tones))], bevel=bevel, shade=1.0 - jitter * rng.random())


def star_solid(pb, center, radius, depth, tone, points=4, inner=0.36, yaw=0.0, turn=math.pi * 0.5):
    """Faceted star standing upright: every point is a ridge running to the middle of both faces."""
    with pb.at(center, (math.pi * 0.5, 0.0, yaw)):
        ring = [(x, y, 0.0) for x, y in star(points, radius, radius * inner, turn=turn)]
        n = len(ring)
        pb.skin([[(0.0, 0.0, -depth)] * n, ring, [(0.0, 0.0, depth)] * n], tone, crease=18.0)


# --- Gate of Memory ------------------------------------------------------------------------------
def build_memory_gate(pb):
    # Two halves of one cracked shell. Pearl plates lie on a gold bed, so every seam is a mended crack; the cut edge
    # and the night lining show underneath. The passage |x| <= 0.40 stays open below z = 1.20.
    def outline(a):
        return 0.692 * math.cos(a) ** 0.62, 1.52 * math.sin(a) ** 0.92

    paving(pb, -0.400, 0.400, -0.220, 0.220, 0.021, 0.021, 5, 3, (C["stone_light"], C["stone"], C["stone_light"]), seed=81, jitter=0.12)
    constellation(pb, [(-0.300, -0.050), (-0.130, 0.055), (0.0, 0.0), (0.130, -0.055), (0.300, 0.050)], ((0, 1), (1, 2), (2, 3), (3, 4)), 0.019, width=0.016, height=0.006, size=0.040, sizes=(0.8, 0.9, 1.5, 0.9, 0.8))

    for side, end in ((-1, math.radians(80.0)), (1, math.radians(72.0))):
        courses(pb, rect(0.150, 0.250, at=(side * 0.55, 0.0)), 0.070, (0.0, 0.066), 0.150, DARK_STONE, seed=82 + side, bevel=0.008)
        courses(pb, rect(0.134, 0.226, at=(side * 0.55, 0.0)), 0.060, (0.064, 0.112), 0.180, STONE, seed=84 + side, bevel=0.007)
        pb.box((0.20, 0.38, 0.104), (side * 0.55, 0.0, 0.054), C["stone_dark"], bevel=0.0)
        pb.moulding(rect(0.124, 0.214, at=(side * 0.55, 0.0)), [(0.0, 0.106), (0.006, 0.112), (0.006, 0.120), (-0.006, 0.128)], C["shell_gold"])

        def section(a, w, out=0.0):
            # Point on the outer mantle: w runs from the front cut edge (-1) over the back of the shell to the rear one.
            c, s = math.cos(a), math.sin(a)
            xo, zo = outline(a)
            thick, half = 0.27 - 0.13 * s, 0.25 - 0.08 * s
            bulge = 0.055 * s * s
            u = abs(w)
            if u > 0.52:
                k = (u - 0.52) / 0.48
                n, y = lerp(-0.006, -0.56 * thick, k), half
            else:
                k = u / 0.52
                y = half * math.sin(k * math.pi * 0.5) ** 0.92
                n = bulge * (1.0 - k * k) - 0.030 * k ** 6
            face_out = (0.0, 1.0) if u > 0.56 else (1.0, 0.0) if u < 0.46 else (0.7, 0.7)
            n += out * face_out[0]
            y = min(y + out * face_out[1] * 0.6, 0.249)
            return Vector((side * min(0.70, xo + n * c), y if w > 0 else -y, zo + n * s))

        # Gold bed under the plates.
        rows, cols = 18, (-1.0, -0.78, -0.56, -0.48, -0.32, -0.12, 0.12, 0.32, 0.48, 0.56, 0.78, 1.0)
        verts = [section(end * i / rows, w, -0.007) for i in range(rows + 1) for w in cols]
        m = len(cols)
        polys = [(i * m + j, i * m + j + 1, (i + 1) * m + j + 1, (i + 1) * m + j) for i in range(rows) for j in range(m - 1)]
        first = (verts[1] - verts[0]).cross(verts[m] - verts[0])
        flip = first.dot(Vector((0.0, -1.0, 0.0))) < 0
        pb.add(verts, [p[::-1] for p in polys] if flip else polys, C["gold"], crease=55.0, thin=True)

        # Pearl plates with jagged shared borders.
        rng = random.Random(87 + side)
        bands = (-1.0, -0.52, -0.10, 0.34, 0.60, 1.0) if side > 0 else (-1.0, -0.60, -0.30, 0.12, 0.52, 1.0)
        count, fine = 7, 3
        jag = {}

        def node(i, j):
            # Fine border lattice: three steps per plate in both directions, displaced once and shared by neighbours.
            if (i, j) not in jag:
                a = i / (count * fine)
                b = j / fine
                k = min(int(b), len(bands) - 2)
                w = lerp(bands[k], bands[k + 1], b - k)
                edge_a, edge_w = i in (0, count * fine), j in (0, fine * (len(bands) - 1))
                jag[(i, j)] = (a + (0.0 if edge_a else rng.uniform(-0.026, 0.026)), w + (0.0 if edge_w else rng.uniform(-0.055, 0.055)))
            return jag[(i, j)]

        for col in range(len(bands) - 1):
            shift = (col * 2) % 3 - 1 if col else 0
            for row in range(count + (1 if shift else 0)):
                i0, i1 = max(0, row * fine + shift), min(count * fine, (row + 1) * fine + shift)
                if i1 - i0 < 1:
                    continue
                j0, j1 = col * fine, (col + 1) * fine
                ni, nj = i1 - i0, j1 - j0
                def patch(u, v):
                    # Coons patch over the four jagged borders.
                    def border(p, t, along):
                        x = t * (ni if along == "i" else nj)
                        k = min(int(x), (ni if along == "i" else nj) - 1)
                        f = x - k
                        a = node(i0 + k, p) if along == "i" else node(p, j0 + k)
                        b = node(i0 + k + 1, p) if along == "i" else node(p, j0 + k + 1)
                        return Vector((lerp(a[0], b[0], f), lerp(a[1], b[1], f)))
                    low, high = border(j0, u, "i"), border(j1, u, "i")
                    left, right = border(i0, v, "j"), border(i1, v, "j")
                    c00, c10, c01, c11 = (Vector(node(i, j)) for i, j in ((i0, j0), (i1, j0), (i0, j1), (i1, j1)))
                    return low.lerp(high, v) + left.lerp(right, u) - c00.lerp(c10, u).lerp(c01.lerp(c11, u), v)
                middle = patch(0.5, 0.5)
                grid = []
                for u in [k / ni for k in range(ni + 1)]:
                    for v in [k / nj for k in range(nj + 1)]:
                        grid.append(patch(u, v))
                def shrink(p, amount):
                    d = p - middle
                    pull = Vector((amount / 1.25 if abs(d.x) > 1e-6 else 0.0, amount / 0.42 if abs(d.y) > 1e-6 else 0.0))
                    free_a, free_w = 1e-6 < p.x < 1.0 - 1e-6, abs(p.y) < 1.0 - 1e-6
                    return Vector((p.x - math.copysign(pull.x, d.x) * (1.0 if free_a else 0.0), p.y - math.copysign(pull.y, d.y) * (1.0 if free_w else 0.0)))
                lift = 0.010 + 0.003 * rng.random()
                w1 = nj + 1
                rim = [k for k in range(w1)] + [(k + 1) * w1 - 1 for k in range(1, ni + 1)] + [ni * w1 + k for k in range(nj - 1, -1, -1)] + [k * w1 for k in range(ni - 1, 0, -1)]
                inner = set(range(len(grid))) - set(rim)
                top = [section(end * p.x, p.y, lift) if k in inner else section(end * q.x, q.y, lift - 0.003) for k, p in enumerate(grid) for q in (shrink(p, 0.0105),)]
                foot = [section(end * q.x, q.y, -0.008) for k in rim for q in (shrink(grid[k], 0.0065),)]
                faces = [(i * w1 + j, i * w1 + j + 1, (i + 1) * w1 + j + 1, (i + 1) * w1 + j) for i in range(ni) for j in range(nj)]
                base = len(top)
                faces += [(rim[(k + 1) % len(rim)], rim[k], base + k, base + (k + 1) % len(rim)) for k in range(len(rim))]
                pb.add(top + foot, [f[::-1] for f in faces] if flip else faces, (C["cream"], C["cream"], C["cream_warm"])[rng.randrange(3)], crease=40.0, thin=True, shade=1.0 - 0.07 * rng.random())

        # Cut thickness of the shell and its night lining, each stepping back from the pearl.
        cut, night = [], []
        for i in range(rows + 1):
            a = end * i / rows
            c, s = math.cos(a), math.sin(a)
            xo, zo = outline(a)
            thick, half = 0.27 - 0.13 * s, 0.25 - 0.08 * s
            def at(n, y):
                return Vector((side * (xo - n * c), y, zo - n * s))
            h = half - 0.012
            cut.append([at(0.10 * thick, -h), at(0.10 * thick, h), at(thick - 0.062, h), at(thick - 0.050, h - 0.010), at(thick - 0.050, -h + 0.010), at(thick - 0.062, -h)])
            k = half - 0.034
            night.append([at(thick - 0.070, -k), at(thick - 0.070, k), at(thick - 0.010, k), at(thick, k - 0.012), at(thick, -k + 0.012), at(thick - 0.010, -k)])
        pb.skin(cut, C["cream_warm"], crease=50.0)
        pb.skin(night, (C["indigo"], C["indigo_light"]), crease=50.0)
        # A small constellation on the lining.
        spots = []
        for degrees, y in ((14.0, 0.05), (24.0, -0.08), (36.0, 0.06), (48.0, -0.05), (58.0, 0.05)):
            a = math.radians(degrees)
            c, s = math.cos(a), math.sin(a)
            xo, zo = outline(a)
            thick = 0.27 - 0.13 * s
            p, out = Vector((side * (xo - thick * c), y, zo - thick * s)), Vector((-side * c, 0.0, -s))
            spots.append(p + out * 0.003)
            with pb.at(matrix=_stand(p, out)):
                pb.prism(star(4, 0.030, 0.011), 0.0, 0.009, C["gold_light"], bevel=0.004)
        for p, q in zip(spots, spots[1:]):
            pb.tube([p.lerp(q, 0.16), p.lerp(q, 0.5) + Vector((side * 0.004, 0.0, 0.004)), p.lerp(q, 0.84)], 0.0055, C["gold"], n=4)

        # Broken crown: a gold seam and layered teeth of pearl, cut shell and lining.
        c, s = math.cos(end), math.sin(end)
        xo, zo = outline(end)
        x1, z1 = outline(end + 0.02)
        t = Vector((side * (x1 - xo), z1 - zo)).normalized()
        thick, half = 0.27 - 0.13 * s, 0.25 - 0.08 * s
        def cross(n, forward):
            return (side * (xo - n * c) + t.x * forward, zo - n * s + t.y * forward)
        def slab(points, tone, y0, y1, bevel=0.006):
            with pb.at(rot=(math.pi * 0.5, 0.0, 0.0)):
                pb.prism(points, y0, y1, tone, bevel=bevel, base_bevel=bevel)
        slab([cross(-0.010, 0.0), cross(thick, 0.0), cross(thick, 0.024), cross(-0.010, 0.024)], C["gold"], -half + 0.004, half - 0.004, bevel=0.004)
        for n0, n1, peak, reach, tone, y0, y1 in (
            (-0.020, 0.062, 0.010, 0.215 if side < 0 else 0.120, C["cream"], -half + 0.002, -0.030), (-0.020, 0.058, 0.034, 0.130 if side < 0 else 0.165, C["cream_warm"], -0.022, 0.060),
            (-0.020, 0.062, 0.012, 0.175 if side < 0 else 0.085, C["cream"], 0.068, half - 0.002), (0.060, thick - 0.004, thick * 0.62, 0.085 if side < 0 else 0.150, C["cream_warm"], -half + 0.018, 0.012),
            (0.060, thick - 0.004, thick * 0.74, 0.130 if side < 0 else 0.095, C["indigo_light"], 0.022, half - 0.022),
        ):
            slab([cross(n0, 0.020), cross(n1, 0.020), cross(lerp(n1, peak, 0.72), 0.020 + reach * 0.62), cross(peak, 0.020 + reach)], tone, y0, y1)
        # Fallen shell pieces on the plinth ledges.
        for x, y, w, tone, yaw in ((0.452, -0.206, 0.062, C["cream"], 0.4), (0.500, -0.226, 0.034, C["cream_warm"], 1.3), (0.456, 0.206, 0.054, C["cream_warm"], -0.5)):
            pb.box((w, w * 0.72, w * 0.36), (side * x, y, 0.114 + w * 0.10), tone, rot=(0.20, side * 0.28, yaw), taper=(0.55, 0.62), bevel=0.006)

    # Crown star and drifting pieces, all above z = 1.20.
    star_solid(pb, (0.030, 0.0, 1.510), 0.088, 0.034, C["gold_light"])
    star_solid(pb, (0.030, 0.0, 1.510), 0.050, 0.028, C["gold"], turn=math.pi * 0.25)
    for x, y, z, size, tone, yaw in ((-0.085, 0.040, 1.385, 0.070, C["cream"], 0.5), (0.145, -0.040, 1.345, 0.056, C["cream_warm"], -0.7), (-0.020, -0.050, 1.310, 0.040, C["cream"], 1.4)):
        pb.box((size, size * 0.34, size * 1.05), (x, y, z), tone, rot=(0.25, 0.5, yaw), taper=(0.42, 0.8), bevel=0.006)
    for x, z in ((-0.200, 1.262), (0.210, 1.235)):
        star_solid(pb, (x, 0.0, z), 0.036, 0.015, C["gold"])


# --- Night of Constellations stage ---------------------------------------------------------------
def build_festival_stage(pb):
    courses(pb, rect(0.90, 0.60), 0.15, (0.0, 0.098), 0.25, STONE, seed=91, openings=((0, 0.615, 1.185, 0.0, 0.3), (3, 0.335, 0.865, 0.0, 0.3)))
    pb.box((1.62, 1.02, 0.180), (0.0, 0.0, 0.092), C["stone_dark"], bevel=0.0)
    # Upper tier: porcelain panels between pilasters, a gilt edge around the boards.
    tier = rect(0.835, 0.535)
    pb.prism(rect(0.815, 0.515), 0.094, 0.176, C["cream_shadow"])
    pb.moulding(tier, [(0.0, 0.094), (0.022, 0.098), (0.022, 0.112), (0.0, 0.120)], C["stone_light"], caps=(False, False))
    for edge, (a, b) in enumerate(zip(tier, tier[1:] + tier[:1])):
        a, b = Vector(a), Vector(b)
        count = 8 if edge % 2 == 0 else 5
        turn = math.atan2((b - a).y, (b - a).x)
        for i in range(count + 1):
            p = a.lerp(b, i / count)
            if (edge == 0 and abs(p.x) < 0.30) or (edge == 3 and abs(p.y) < 0.27):
                continue
            pb.box((0.034, 0.034, 0.066), (p.x, p.y, 0.146), C["cream_warm"], rot=(0.0, 0.0, turn), bevel=0.004)
            if i < count:
                q = a.lerp(b, (i + 0.5) / count)
                if (edge == 0 and abs(q.x) < 0.32) or (edge == 3 and abs(q.y) < 0.28):
                    continue
                with face(pb, (q.x, q.y, 0.147), turn):
                    plate(pb, star(4, 0.026, 0.010), -0.022, -0.008, C["shell_gold"], bevel=0.004)
    for x0, x1, y0, y1 in ((-0.835, 0.835, 0.500, 0.545), (0.800, 0.845, -0.545, 0.545), (-0.845, -0.290, -0.545, -0.500), (0.290, 0.845, -0.545, -0.500), (-0.845, -0.800, -0.545, -0.255), (-0.845, -0.800, 0.255, 0.545)):
        w, d = x1 - x0, y1 - y0
        pb.box((w, d, 0.040), ((x0 + x1) * 0.5, (y0 + y1) * 0.5, 0.198), C["shell_gold"], bevel=0.010, cuts=(4 if w > d else 1, 4 if d > w else 1, 1))
    pb.box((1.60, 1.00, 0.020), (0.0, 0.0, 0.186), C["ink"], bevel=0.0)
    for i in range(12):
        y = -0.4585 + i * 0.0834
        tone = C["indigo"] if i % 2 else C["indigo_light"]
        joint = -0.30 + 0.22 * ((i * 5) % 4)
        for x0, x1 in ((-0.800, joint - 0.002), (joint + 0.002, 0.800)):
            pb.box((x1 - x0, 0.0800, 0.022), ((x0 + x1) * 0.5, y, 0.201), tone, bevel=0.004, cuts=(3, 1, 1), shade=0.93 + 0.07 * math.sin(i * 1.9 + x0))

    steps(pb, 0.500, -0.600, -0.500, 0.0, 0.206, 3, STEP_TONES)
    with pb.at((0.0, 0.0, 0.0), (0.0, 0.0, -math.pi * 0.5)):
        steps(pb, 0.440, -0.900, -0.790, 0.0, 0.206, 3, STEP_TONES)
    for x, y, w, d in ((-0.276, -0.545, 0.052, 0.110), (0.276, -0.545, 0.052, 0.110), (-0.845, -0.246, 0.110, 0.052), (-0.845, 0.246, 0.110, 0.052)):
        pb.box((w, d, 0.206), (x, y, 0.103), C["stone"], bevel=0.008)
        pb.box((w + 0.014, d + 0.014, 0.020), (x, y, 0.213), C["shell_gold"], bevel=0.006)

    # Star map in the boards: a mirror medallion and the two figures it ties together.
    pb.lathe([(0.190, 0.208), (0.190, 0.218), (0.178, 0.222), (0.162, 0.216)], (0.0, 0.0, 0.0), C["shell_gold"], n=32, crease=40.0, caps=(False, False))
    pb.cyl(0.168, 0.168, 0.010, (0.0, 0.0, 0.212), C["teal"], n=28, bevel=0.0)
    pb.prism(star(8, 0.140, 0.062, turn=0.0), 0.214, 0.222, C["teal_light"], bevel=0.005)
    pb.prism(star(4, 0.066, 0.026), 0.218, 0.230, C["gold_light"], bevel=0.005)
    nodes = [(-0.58, -0.24), (-0.34, 0.06), (-0.54, 0.28), (0.36, -0.24), (0.58, 0.04), (0.34, 0.28), (-0.185, 0.030), (0.155, -0.105), (0.150, 0.115)]
    constellation(pb, nodes[:6], ((0, 1), (1, 2), (3, 4), (4, 5)), 0.211, width=0.022, height=0.010, size=0.054, sizes=(1.1, 0.95, 1.0, 0.95, 1.1, 1.0))
    for a, b in ((1, 6), (3, 7), (5, 8)):
        p, q = Vector(nodes[a]), Vector(nodes[b])
        p = p.lerp(q, 0.032 / (q - p).length)
        d = q - p
        pb.box((d.length, 0.022, 0.010), ((p.x + q.x) * 0.5, (p.y + q.y) * 0.5, 0.216), C["gold"], rot=(0.0, 0.0, math.atan2(d.y, d.x)), bevel=0.004)

    for x in (-0.780, 0.780):
        column(pb, x, 0.475, 0.200, 0.560, 0.034)
        pb.box((0.110, 0.110, 0.020), (x, 0.475, 0.768), C["shell_gold"], bevel=0.006)
        lantern(pb, (x, 0.475, 0.776), 0.180, glass=C["gold_light"])
        pb.box((0.110, 0.110, 0.038), (x, -0.475, 0.232), C["stone_dark"], bevel=0.009)
        pb.lathe([(0.040, 0.250), (0.030, 0.272), (0.026, 0.370), (0.042, 0.394), (0.052, 0.402)], (x, -0.475, 0.0), C["stone"], n=12, crease=48.0)
        lantern(pb, (x, -0.475, 0.400), 0.116, glass=C["gold_light"], metal=C["bronze"])

    # Garland: a sagging cord with turned glass drops.
    def cord(x):
        return Vector((x, 0.455, 0.735 - 0.165 * (1.0 - (x / 0.745) ** 2)))
    pb.tube([cord(-0.745 + 1.49 * i / 14) for i in range(15)], 0.0095, C["shell_gold"], n=5)
    for i, tone in enumerate((C["gold"], C["violet"], C["teal"], C["coral"], C["star_blue"], C["gold_light"], C["violet"], C["teal"], C["coral"])):
        p = cord(-0.600 + i * 0.150)
        size = 1.0 if i % 2 == 0 else 0.76
        pb.lathe([(0.016 * size, -0.004), (0.020 * size, -0.018 * size), (0.012 * size, -0.026 * size)], p, C["bronze_dark"], n=7, crease=40.0)
        pb.lathe([(0.0, -0.125 * size), (0.032 * size, -0.074 * size), (0.028 * size, -0.044 * size), (0.012 * size, -0.022 * size)], p, tone, n=8, crease=25.0)


# --- Star-sand bridge ----------------------------------------------------------------------------
def build_bridge(pb):
    # Pearl boards between two kerbs; the walkway |x| <= 0.42 stays flat and clear.
    for i in range(17):
        y = -0.944 + i * 0.118
        lift = 0.014 * math.cos(y / 0.95 * math.pi * 0.5)
        tone = C["stone_light"] if i in (0, 16) else (C["cream_warm"], C["cream_shadow"], C["cream_warm"], C["cream"])[(i * 3) % 4]
        pb.box((0.842, 0.112, 0.046), (0.0, y, 0.025 + lift), tone, bevel=0.007, cuts=(4, 1, 1), shade=0.95 + 0.05 * math.sin(i * 2.3))
        for x in (-0.385, 0.385):
            pb.ball(0.0095, (x, y, 0.047 + lift), C["shell_gold"], scale=(1.0, 1.0, 0.45), n=7, m=4)
    posts = (-0.910, -0.455, 0.0, 0.455, 0.910)
    for sx in (-1, 1):
        x = sx * 0.460
        for y0, y1 in zip((-0.84, -0.42, 0.0, 0.42), (-0.42, 0.0, 0.42, 0.84)):
            pb.box((0.066, y1 - y0 - 0.004, 0.058), (x, (y0 + y1) * 0.5, 0.029), C["stone"] if y0 in (-0.42, 0.42) else C["stone_dark"], bevel=0.007)
        for index, y in enumerate(posts):
            last = index in (0, 4)
            if last:
                sy = 1 if y > 0 else -1
                for k, (d, tone) in enumerate(((0.158, C["stone_dark"]), (0.150, C["stone"]), (0.142, C["stone_light"]))):
                    pb.box((0.080 - k * 0.002, d, 0.054), (x, sy * (1.0 - d * 0.5) if k == 0 else y + sy * 0.006, 0.027 + k * 0.055), tone, bevel=0.007)
            else:
                pb.box((0.078, 0.088, 0.040), (x, y, 0.074), C["stone_light"], bevel=0.007)
            z0 = 0.165 if last else 0.092
            pb.box((0.058, 0.058, 0.288 - z0), (x, y, (z0 + 0.288) * 0.5), C["stone"], bevel=0.008, taper=(0.94, 0.94))
            pb.box((0.006, 0.030, 0.070), (x - sx * 0.028, y, 0.215 if last else 0.190), C["stone_light"], bevel=0.0)
            pb.box((0.078, 0.078, 0.018), (x, y, 0.294), C["shell_gold"], bevel=0.006)
            if last:
                with face(pb, (x, y, 0.326), math.pi * 0.5):
                    plate(pb, crescent(0.0235, math.radians(140), math.radians(400), 0.013, n=9), -0.010, 0.010, C["gold"], bevel=0.003)
            else:
                pb.lathe([(0.014, 0.300), (0.024, 0.314), (0.024, 0.326), (0.010, 0.342), (0.0, 0.348)], (x, y, 0.0), C["gold"], n=10, crease=55.0)
        pb.box((0.062, 1.860, 0.030), (x, 0.0, 0.268), C["wood_light"], bevel=0.010, cuts=(1, 9, 1))
        pb.box((0.044, 1.860, 0.018), (x, 0.0, 0.246), C["wood"], bevel=0.004, cuts=(1, 6, 1))
        for y0, y1 in zip(posts, posts[1:]):
            a, b = y0 + 0.036, y1 - 0.036
            # Pierced arches between turned balusters.
            for k in range(3):
                u, v = lerp(a, b, k / 3), lerp(a, b, (k + 1) / 3)
                r = (v - u) * 0.5
                n = 8
                top = [(math.cos(math.pi - i * math.pi / n) * r * 0.90 + (u + v) * 0.5, 0.166 + math.sin(i * math.pi / n) * 0.054) for i in range(n + 1)]
                shape = [(u, 0.240), (u, 0.160)] + top + [(v, 0.160), (v, 0.240)]
                with face(pb, (x, 0.0, 0.0), math.pi * 0.5):
                    plate(pb, shape, -0.013, 0.013, C["cream_shadow"], bevel=0.004)
            for k in (1, 2):
                y = lerp(a, b, k / 3)
                pb.lathe([(0.016, 0.054), (0.010, 0.072), (0.018, 0.108), (0.009, 0.150), (0.015, 0.166)], (x, y, 0.0), C["cream_warm"], n=8, crease=70.0, caps=(False, False))
            pb.box((0.036, b - a, 0.012), (x, (a + b) * 0.5, 0.064), C["shell_gold"], bevel=0.003)


# --- Star spring ---------------------------------------------------------------------------------
def build_well(pb):
    ring_courses(pb, 0.270, 0.400, (0.0, 0.082), 14, STONE, seed=101)
    ring_courses(pb, 0.265, 0.372, (0.080, 0.162, 0.244), 12, (C["stone"], C["stone_light"], C["stone_dark"], C["stone"]), seed=102, batter=0.010)
    pb.lathe([(0.255, 0.236), (0.372, 0.236), (0.388, 0.250), (0.388, 0.276), (0.374, 0.290), (0.278, 0.296), (0.262, 0.284), (0.258, 0.236)], (0.0, 0.0, 0.0), C["cream"], n=36, crease=38.0, caps=(False, False))
    pb.lathe([(0.366, 0.290), (0.358, 0.300), (0.344, 0.301), (0.336, 0.292)], (0.0, 0.0, 0.0), C["shell_gold"], n=36, crease=45.0, caps=(False, False))
    pb.lathe([(0.266, 0.246), (0.200, 0.249), (0.192, 0.254), (0.184, 0.249), (0.120, 0.250), (0.112, 0.256), (0.104, 0.250), (0.0, 0.250)], (0.0, 0.0, 0.0), (C["teal"], C["teal_light"]), n=32, crease=60.0, caps=(False, False), ramp=[0.2] * 32 + [0.6] * 32 + [1.0] * 32 + [0.6] * 32 + [0.7] * 32 + [1.0] * 32 + [0.7] * 32 + [0.9])
    for i in range(12):
        a = (i + 0.5) * TAU / 12
        with face(pb, (math.cos(a) * 0.370, math.sin(a) * 0.370, 0.203), a + math.pi * 0.5):
            if i % 2:
                plate(pb, star(4, 0.030, 0.012), -0.010, 0.008, C["gold"], bevel=0.004)
    pb.lathe([(0.088, 0.244), (0.078, 0.262), (0.046, 0.286), (0.040, 0.340), (0.052, 0.366), (0.108, 0.396), (0.132, 0.420), (0.134, 0.432), (0.118, 0.428), (0.060, 0.408)], (0.0, 0.0, 0.0), C["cream"], n=24, crease=48.0, flute=lambda i, t: 1.0 if i % 2 else 0.955, caps=(False, True))
    pb.ring(0.133, 0.012, 0.012, (0.0, 0.0, 0.430), C["shell_gold"], n=24)
    pb.shard((0.0, 0.0, 0.420), 0.050, 0.290, C["violet"], tip=C["lavender_leaf_light"], phase=0.2)
    for i in range(6):
        a = i * TAU / 6 + 0.5
        k = (1.0, 0.66, 0.86, 0.60, 0.94, 0.70)[i]
        tone, tip = ((C["star_blue"], C["star_blue_light"]), (C["violet"], C["lavender_leaf_light"]))[i % 2]
        pb.shard((math.cos(a) * 0.052, math.sin(a) * 0.052, 0.412), 0.030, 0.178 * k, tone, tip=tip, lean=(-math.sin(a) * 0.5, math.cos(a) * 0.5), phase=a)
    star_solid(pb, (0.0, 0.0, 0.765), 0.054, 0.024, C["gold_light"], yaw=math.pi * 0.25)
    for i in range(3):
        a = i * TAU / 3 + math.pi * 0.5
        x, y = math.cos(a) * 0.325, math.sin(a) * 0.325
        pb.box((0.078, 0.078, 0.022), (x, y, 0.308), C["stone_dark"], rot=(0.0, 0.0, a), bevel=0.006)
        pb.box((0.058, 0.058, 0.200), (x, y, 0.418), C["stone_dark"], rot=(0.0, 0.0, a), taper=(0.62, 0.62), bevel=0.007)
        pb.box((0.056, 0.056, 0.014), (x, y, 0.392), C["shell_gold"], rot=(0.0, 0.0, a), bevel=0.004)
        pb.box((0.050, 0.050, 0.014), (x, y, 0.522), C["shell_gold"], rot=(0.0, 0.0, a), bevel=0.004)
        pb.gem(0.021, 0.062, (x, y, 0.560), C["gold"], n=6)


# --- Street furniture ----------------------------------------------------------------------------
def build_streetlight(pb):
    # Slate obelisk carrying two crossed rings around a star. The lit star stays at z = 0.825.
    turn = math.pi / 8
    pb.lathe([(0.108, 0.0), (0.110, 0.020), (0.098, 0.034), (0.092, 0.038), (0.092, 0.052), (0.080, 0.060)], (0.0, 0.0, 0.0), C["stone_dark"], n=8, phase=turn, crease=30.0)
    pb.lathe([(0.078, 0.058), (0.078, 0.092), (0.066, 0.108), (0.060, 0.112), (0.060, 0.126)], (0.0, 0.0, 0.0), C["stone"], n=8, phase=turn, crease=30.0)
    pb.box((0.070, 0.070, 0.520), (0.0, 0.0, 0.380), C["indigo"], taper=(0.58, 0.58), bevel=0.008)
    for yaw in range(4):
        with pb.at(rot=(0.0, 0.0, yaw * math.pi * 0.5)):
            pb.hexa([(-0.017, -0.036, 0.275), (0.017, -0.036, 0.275), (-0.017, -0.026, 0.275), (0.017, -0.026, 0.275), (-0.013, -0.0275, 0.505), (0.013, -0.0275, 0.505), (-0.013, -0.018, 0.505), (0.013, -0.018, 0.505)], C["indigo_light"], bevel=0.003)
    for z, w in ((0.150, 0.086), (0.250, 0.076), (0.530, 0.062)):
        pb.box((w, w, 0.020), (0.0, 0.0, z), C["shell_gold"], bevel=0.006)
    pb.lathe([(0.026, 0.632), (0.050, 0.644), (0.052, 0.658), (0.030, 0.672), (0.024, 0.690), (0.034, 0.700)], (0.0, 0.0, 0.0), C["bronze"], n=12, crease=40.0)
    with pb.at((0.0, 0.0, 0.825), (math.pi * 0.5, 0.0, 0.0)):
        pb.ring(0.145, 0.024, 0.024, (0.0, 0.0, 0.0), C["bronze_light"], n=24)
        for i in range(12):
            a = i * TAU / 12
            pb.ball(0.0075, (math.cos(a) * 0.145, math.sin(a) * 0.145, 0.013), C["gold"], n=5, m=4)
    pb.ring(0.106, 0.018, 0.018, (0.0, 0.0, 0.825), C["gold"], n=20, rot=(math.pi * 0.5, 0.0, math.pi * 0.5))
    star_solid(pb, (0.0, 0.0, 0.825), 0.088, 0.034, C["gold_light"])
    star_solid(pb, (0.0, 0.0, 0.825), 0.082, 0.030, C["gold_light"], yaw=math.pi * 0.5)
    pb.lathe([(0.012, 0.970), (0.020, 0.980), (0.0, 1.0)], (0.0, 0.0, 0.0), C["gold"], n=8, crease=50.0)


def build_bench(pb):
    # Crescent seat: moonstone boards on two carved slate feet, cradled by a crescent whose horns rise at both ends.
    # The seat top stays at 0.238 m, where the game sets Sola's thread spools down.
    for x in (-0.260, 0.260):
        pb.box((0.150, 0.280, 0.034), (x, -0.010, 0.017), C["stone_dark"], bevel=0.009)
        pb.box((0.116, 0.236, 0.129), (x, -0.010, 0.0975), C["stone"], taper=(0.88, 0.94), bevel=0.010)
        pb.box((0.126, 0.262, 0.020), (x, -0.010, 0.171), C["shell_gold"], bevel=0.006)
        with face(pb, (x, -0.124, 0.100)):
            plate(pb, star(4, 0.034, 0.013), 0.0, 0.010, C["shell_gold"], bevel=0.004)
    pb.box((0.690, 0.044, 0.030), (0.0, -0.110, 0.195), C["violet_muted"], bevel=0.006, cuts=(4, 1, 1))
    pb.box((0.690, 0.044, 0.030), (0.0, 0.080, 0.195), C["violet_muted"], bevel=0.006, cuts=(4, 1, 1))
    for i in range(5):
        pb.box((0.720 - 0.012 * abs(i - 2), 0.050, 0.028), (0.0, -0.126 + i * 0.054, 0.224), C["wood_light"] if i % 2 == 0 else C["wood"], bevel=0.008, cuts=(4, 1, 1))
        for x in (-0.300, 0.300):
            pb.ball(0.0085, (x, -0.126 + i * 0.054, 0.239), C["gold"], scale=(1.0, 1.0, 0.5), n=7, m=4)
    with face(pb, (0.0, 0.125, 0.640)):
        plate(pb, crescent(0.470, math.radians(207), math.radians(333), 0.105, n=18), -0.036, 0.036, C["cream"], bevel=0.012)
        plate(pb, [(x, y + 0.006) for x, y in crescent(0.446, math.radians(217), math.radians(323), 0.030, n=16)], 0.030, 0.044, C["shell_gold"], bevel=0.004)
        for degrees, s in ((232, 0.020), (251, 0.024), (270, 0.032), (289, 0.024), (308, 0.020)):
            a = math.radians(degrees)
            plate(pb, star(4, s, s * 0.4, at=(math.cos(a) * 0.402, math.sin(a) * 0.402)), 0.030, 0.046, C["gold"], bevel=0.004)
    for sx in (-1, 1):
        a = math.radians(270 + sx * 63)
        pb.ball(0.020, (math.cos(a) * 0.462, 0.125, 0.640 + math.sin(a) * 0.462), C["gold"], n=9, m=6)


def build_fence(pb):
    # Two slate obelisks joined by a drawn star figure of gold wire.
    for x in (-0.44, 0.44):
        pb.box((0.120, 0.120, 0.036), (x, 0.0, 0.018), C["stone_dark"], bevel=0.009)
        pb.box((0.092, 0.092, 0.026), (x, 0.0, 0.048), C["stone"], bevel=0.007)
        pb.box((0.070, 0.070, 0.290), (x, 0.0, 0.200), C["stone"], taper=(0.64, 0.64), bevel=0.008)
        for z, w in ((0.120, 0.076), (0.262, 0.064)):
            pb.box((w, w, 0.018), (x, 0.0, z), C["shell_gold"], bevel=0.005)
        pb.box((0.058, 0.058, 0.016), (x, 0.0, 0.350), C["stone_light"], bevel=0.005)
        pb.gem(0.032, 0.086, (x, 0.0, 0.402), C["gold_light"], n=6, waist=0.36)
    figure = [Vector(p) for p in ((-0.415, 0.0, 0.300), (-0.200, 0.0, 0.220), (0.020, 0.0, 0.330), (0.220, 0.0, 0.240), (0.415, 0.0, 0.300))]
    for p, q in zip(figure, figure[1:]):
        pb.tube([p, p.lerp(q, 0.5) - Vector((0.0, 0.0, 0.006)), q], 0.0105, C["shell_gold"], n=6)
    for p, tone in zip(figure[1:-1], (C["star_blue_light"], C["gold_light"], C["violet"])):
        star_solid(pb, p, 0.052, 0.022, tone)
        pb.ring(0.020, 0.012, 0.030, p, C["bronze_light"], n=10, rot=(math.pi * 0.5, 0.0, 0.0))


def build_shore_post(pb):
    pb.box((0.240, 0.240, 0.040), (0.0, 0.0, 0.020), C["stone_dark"], bevel=0.010)
    pb.box((0.200, 0.200, 0.040), (0.0, 0.0, 0.058), C["stone"], bevel=0.009)
    pb.lathe([(0.092, 0.076), (0.096, 0.092), (0.082, 0.104), (0.078, 0.108), (0.066, 0.392), (0.084, 0.408), (0.084, 0.424), (0.060, 0.432)], (0.0, 0.0, 0.0), C["cream_shadow"], n=20, crease=36.0, flute=None)
    for z, h, tone in ((0.180, 0.052, C["teal_muted"]), (0.318, 0.040, C["shell_gold"])):
        r = lerp(0.078, 0.066, (z - 0.108) / 0.284)
        pb.lathe([(r, z - 0.004), (r + 0.012, z + 0.002), (r + 0.012, z + h - 0.006), (r - 0.002, z + h)], (0.0, 0.0, 0.0), tone, n=20, crease=45.0, caps=(False, False))
    star_solid(pb, (0.0, 0.0, 0.462), 0.044, 0.020, C["gold_light"], yaw=math.pi * 0.25)


# --- Crystal pieces ------------------------------------------------------------------------------
def build_bread_crate(pb):
    # Star-sand dish on a stem (the file keeps its old name): star sand, two crystals and a small star.
    sxy = (1.0, 0.777)
    pb.lathe([(0.098, 0.0), (0.102, 0.012), (0.086, 0.024), (0.050, 0.032), (0.040, 0.048), (0.052, 0.060)], (0.0, 0.0, 0.0), C["stone_dark"], n=20, sxy=sxy, crease=42.0)
    pb.lathe([(0.052, 0.056), (0.110, 0.070), (0.156, 0.092), (0.174, 0.116)], (0.0, 0.0, 0.0), C["indigo_light"], n=32, sxy=sxy, crease=60.0, flute=lambda i, t: 1.0 - 0.045 * (i % 2) * math.sin(math.pi * min(1.0, t * 1.1)), caps=(False, False))
    pb.lathe([(0.172, 0.112), (0.180, 0.118), (0.178, 0.130), (0.164, 0.132), (0.158, 0.122)], (0.0, 0.0, 0.0), C["shell_gold"], n=32, sxy=sxy, crease=42.0, caps=(False, False))
    pb.lathe([(0.162, 0.120), (0.120, 0.128), (0.060, 0.136), (0.0, 0.138)], (0.0, 0.0, 0.0), C["pale_gold_light"], n=20, sxy=sxy, crease=90.0, caps=(False, False))
    pb.shard((0.034, 0.010, 0.125), 0.032, 0.132, C["violet_slate"], tip=C["lavender_leaf_light"], lean=(-0.12, 0.20))
    pb.shard((-0.066, -0.020, 0.122), 0.024, 0.076, C["star_blue"], tip=C["star_blue_light"], lean=(0.30, -0.35))
    pb.shard((0.082, -0.036, 0.120), 0.017, 0.052, C["star_blue"], tip=C["star_blue_light"], lean=(0.40, 0.30))
    star_solid(pb, (-0.045, 0.0, 0.224), 0.036, 0.016, C["gold_light"], yaw=math.pi * 0.25)


def build_book_stack(pb):
    # Cairn of three record stones under a standing crystal (the file keeps its old name).
    for x, y, z, h, rx, ry, tone, edge, turn, n in ((0.0, 0.0, 0.0, 0.072, 0.172, 0.134, C["stone_dark"], C["stone"], 0.0, 9), (0.018, -0.012, 0.072, 0.062, 0.140, 0.108, C["stone"], C["stone_light"], 0.35, 8), (-0.012, 0.010, 0.134, 0.050, 0.108, 0.084, C["indigo"], C["indigo_light"], -0.25, 9)):
        pb.lathe([(0.90, z), (1.0, z + h * 0.22), (1.0, z + h * 0.62), (0.90, z + h * 0.90), (0.84, z + h)], (x, y, 0.0), (tone, edge), n=n, phase=turn, sxy=(rx, ry), crease=32.0, flute=lambda i, t, n=n: 1.0 + 0.05 * math.sin(i * 2.3 + n))
        pb.lathe([(1.005, z + h * 0.38), (1.025, z + h * 0.42), (1.005, z + h * 0.50)], (x, y, 0.0), C["shell_gold"], n=n, phase=turn, sxy=(rx, ry), crease=20.0, flute=lambda i, t, n=n: 1.0 + 0.05 * math.sin(i * 2.3 + n), caps=(False, False))
    constellation(pb, [(-0.082, -0.026), (-0.050, 0.042), (0.052, 0.030), (0.052, -0.034)], ((0, 1), (2, 3)), 0.183, width=0.010, height=0.006, size=0.020)
    pb.shard((-0.012, 0.010, 0.182), 0.038, 0.118, C["star_blue"], tip=C["star_blue_light"], phase=0.3)
    pb.shard((0.026, -0.012, 0.182), 0.020, 0.060, C["star_blue"], tip=C["star_blue_light"], phase=0.8, lean=(0.18, 0.42))


def build_tool_rack(pb):
    # Clockwork arch: slate obelisks under a bronze arch hung with a time gear, a bell and a hammer.
    pb.box((0.560, 0.300, 0.032), (0.0, 0.0, 0.016), C["stone_dark"], bevel=0.009)
    pb.box((0.500, 0.220, 0.020), (0.0, 0.0, 0.040), C["stone"], bevel=0.007)
    for x in (-0.200, 0.200):
        pb.box((0.110, 0.130, 0.040), (x, 0.0, 0.066), C["stone_light"], bevel=0.009)
        pb.box((0.074, 0.074, 0.250), (x, 0.0, 0.208), C["stone"], taper=(0.72, 0.72), bevel=0.008)
        pb.box((0.074, 0.074, 0.018), (x, 0.0, 0.338), C["shell_gold"], bevel=0.006)
        pb.box((0.068, 0.068, 0.014), (x, 0.0, 0.140), C["shell_gold"], bevel=0.004)
    pb.arc((0.0, 0.0, 0.332), 0.200, 0.036, 0.052, 0.0, math.pi, C["bronze"], n=18, squash=0.86)
    for r in (0.180, 0.222):
        pb.arc((0.0, 0.0, 0.332), r, 0.010, 0.060, 0.0, math.pi, C["bronze_light"], n=18, squash=0.86)
    star_solid(pb, (0.0, 0.0, 0.534), 0.034, 0.014, C["gold"])
    pb.tube([(-0.094, 0.0, 0.468), (-0.094, 0.0, 0.392)], 0.0065, C["bronze_dark"], n=5)
    with pb.at((-0.094, 0.0, 0.312), (math.pi * 0.5, 0.0, 0.0)):
        gear(pb, 0.070, 12, 0.020, 0.026, C["bronze_light"], spokes=4, hub=C["bronze_dark"], depth=0.20)
        pb.ball(0.017, (0.0, 0.0, 0.018), C["teal"], n=9, m=6)
    pb.tube([(0.0, 0.0, 0.500), (0.0, 0.0, 0.462)], 0.0060, C["bronze_dark"], n=5)
    pb.lathe([(0.046, 0.384), (0.044, 0.394), (0.032, 0.412), (0.028, 0.438), (0.016, 0.454), (0.0, 0.460)], (0.0, 0.0, 0.0), C["shell_gold"], n=14, crease=48.0)
    pb.ball(0.011, (0.0, 0.0, 0.380), C["bronze_dark"], n=7, m=5)
    pb.tube([(0.096, 0.0, 0.468), (0.096, 0.0, 0.240)], [0.008, 0.012], C["wood_light"], n=7)
    pb.box((0.110, 0.050, 0.050), (0.096, 0.0, 0.252), C["stone_dark"], bevel=0.009)
    for sx in (-1, 1):
        pb.box((0.014, 0.056, 0.056), (0.096 + sx * 0.046, 0.0, 0.252), C["bronze"], bevel=0.005)


def build_barrel(pb):
    # Crystal planter (the file keeps its old name): a six-sided slate pot, a gilt lip, star sand and night crystals.
    phase = math.pi / 6
    pb.lathe([(0.108, 0.0), (0.112, 0.012), (0.100, 0.026), (0.104, 0.040), (0.146, 0.146)], (0.0, 0.0, 0.0), C["stone"], n=6, phase=phase, crease=24.0)
    pb.lathe([(0.1055, 0.040), (0.114, 0.046), (0.120, 0.064), (0.114, 0.072)], (0.0, 0.0, 0.0), C["stone_dark"], n=6, phase=phase, crease=24.0, caps=(False, False))
    for i in range(6):
        a = phase + (i + 0.5) * TAU / 6
        with pb.at((math.cos(a) * 0.106, math.sin(a) * 0.106, 0.108), (0.0, 0.0, a + math.pi * 0.5)):
            with pb.at(rot=(-0.37, 0.0, 0.0)):
                plate(pb, star(4, 0.026, 0.010), 0.0, 0.010, C["shell_gold"], bevel=0.004)
    pb.lathe([(0.140, 0.142), (0.158, 0.148), (0.158, 0.164), (0.148, 0.172), (0.126, 0.170), (0.122, 0.160)], (0.0, 0.0, 0.0), C["shell_gold"], n=6, phase=phase, crease=24.0, caps=(False, False))
    pb.lathe([(0.130, 0.160), (0.080, 0.168), (0.0, 0.174)], (0.0, 0.0, 0.0), C["pale_gold"], n=12, crease=90.0, caps=(False, False))
    pb.shard((0.0, 0.010, 0.160), 0.045, 0.262, C["indigo_light"], tip=C["violet"], lean=(-0.05, 0.04))
    for a, d, r, h, tone, tip in ((0.3, 0.056, 0.031, 0.175, C["teal_muted"], C["teal_light"]), (2.4, 0.056, 0.029, 0.145, C["violet_slate"], C["lavender_leaf_light"]), (4.2, 0.056, 0.027, 0.125, C["star_blue"], C["star_blue_light"]), (1.4, 0.070, 0.019, 0.085, C["indigo_light"], C["violet"]), (5.2, 0.072, 0.018, 0.075, C["teal_muted"], C["teal_light"])):
        pb.shard((math.cos(a) * d, math.sin(a) * d, 0.160), r, h, tone, tip=tip, lean=(-math.sin(a) * 0.42, math.cos(a) * 0.42), phase=a)


def build_log(pb):
    # Star-ore cradle (the file keeps its old name): a slate sill set with a comb of night crystals.
    for i in range(3):
        pb.box((0.198, 0.200, 0.034), (-0.200 + i * 0.200, 0.0, 0.017), (C["stone_dark"], C["stone"], C["stone_dark"])[i], bevel=0.008, shade=0.94 if i == 1 else 1.0)
    pb.box((0.540, 0.144, 0.028), (0.0, 0.0, 0.046), C["stone"], bevel=0.008, cuts=(4, 1, 1))
    for y in (-0.074, 0.074):
        pb.box((0.500, 0.010, 0.012), (0.0, y, 0.048), C["shell_gold"], bevel=0.003)
    pb.box((0.470, 0.088, 0.014), (0.0, 0.0, 0.062), C["indigo"], bevel=0.005, cuts=(3, 1, 1))
    for x, y, r, h, tone, tip, lean in (
        (-0.200, 0.010, 0.034, 0.100, C["teal_muted"], C["teal_light"], (-0.10, -0.42)), (-0.150, -0.022, 0.022, 0.062, C["teal_muted"], C["teal_light"], (0.36, -0.12)),
        (-0.075, -0.006, 0.041, 0.170, C["indigo_light"], C["violet"], (0.10, -0.10)), (-0.028, 0.026, 0.024, 0.092, C["indigo_light"], C["violet"], (-0.30, 0.18)),
        (0.055, 0.012, 0.037, 0.130, C["star_blue"], C["star_blue_light"], (-0.12, 0.18)), (0.098, -0.022, 0.022, 0.070, C["star_blue"], C["star_blue_light"], (0.36, 0.28)),
        (0.180, -0.006, 0.030, 0.086, C["violet_slate"], C["lavender_leaf_light"], (0.08, 0.46)), (0.140, 0.026, 0.019, 0.054, C["violet_slate"], C["lavender_leaf_light"], (-0.32, 0.10)),
    ):
        pb.shard((x, y, 0.062), r, h, tone, tip=tip, lean=lean, phase=x * 7.0)


def build_signboard(pb):
    # Constellation stele: indigo slab with an inscribed porcelain face towards -y.
    pb.box((0.480, 0.220, 0.044), (0.0, 0.0, 0.022), C["stone_dark"], bevel=0.010)
    pb.box((0.420, 0.180, 0.036), (0.0, 0.0, 0.062), C["stone"], bevel=0.009)
    pb.box((0.372, 0.140, 0.024), (0.0, 0.0, 0.092), C["shell_gold"], bevel=0.007)
    pb.box((0.336, 0.106, 0.600), (0.0, 0.0, 0.400), C["indigo"], taper=(0.88, 0.92), bevel=0.012, cuts=(2, 1, 4))
    pb.box((0.330, 0.118, 0.026), (0.0, 0.0, 0.706), C["shell_gold"], bevel=0.008)
    pb.hexa([(-0.148, -0.048, 0.718), (0.148, -0.048, 0.718), (-0.148, 0.048, 0.718), (0.148, 0.048, 0.718), (-0.022, -0.036, 0.838), (0.022, -0.036, 0.838), (-0.022, 0.036, 0.838), (0.022, 0.036, 0.838)], C["indigo_light"], bevel=0.010)
    pb.gem(0.026, 0.078, (0.0, 0.0, 0.861), C["gold"], n=6)
    with face(pb, (0.0, -0.044, 0.0)):
        shape = [(-0.128, 0.215), (0.128, 0.215), (0.122, 0.592), (0.070, 0.640), (-0.070, 0.640), (-0.122, 0.592)]
        plate(pb, outline_offset(shape, 0.014), 0.0, 0.012, C["shell_gold"], bevel=0.005)
        plate(pb, shape, 0.006, 0.019, C["cream"], bevel=0.005)
        # An asterism under a crescent; no letters.
        stars = [(-0.070, 0.305), (0.0, 0.400), (0.075, 0.325), (0.0, 0.500)]
        with pb.at((0.0, -0.019, 0.0), (math.pi * 0.5, 0.0, 0.0)):
            constellation(pb, stars, ((0, 1), (1, 2), (0, 2), (1, 3)), 0.0, line=C["violet_slate"], node=C["indigo"], width=0.013, height=0.007, size=0.030, sizes=(1.0, 1.15, 1.0, 0.9))
            pb.prism([(x, y + 0.572) for x, y in crescent(0.044, math.radians(150), math.radians(390), 0.022, n=12)], 0.0, 0.010, C["gold"], bevel=0.003)
    with face(pb, (0.0, 0.044, 0.0), math.pi):
        plate(pb, star(8, 0.078, 0.034, at=(0.0, 0.420)), 0.0, 0.014, C["indigo_light"], bevel=0.006)
        plate(pb, star(4, 0.046, 0.018, at=(0.0, 0.420)), 0.010, 0.022, C["shell_gold"], bevel=0.005)


def build_flower_bed(pb):
    # Slate planter with a gilt coping, dark soil and star flowers at three heights.
    body = rect(0.340, 0.240, 0.050)
    courses(pb, body, 0.050, (0.0, 0.066), 0.170, STONE, seed=111, bevel=0.007, gap=0.0025)
    coping = rect(0.350, 0.250, 0.054)
    inner = outline_offset(coping, -0.058)
    deep = outline_offset(coping, -0.050)
    pb.skin([[(x, y, 0.062) for x, y in outline_offset(coping, -0.006)], [(x, y, 0.068) for x, y in coping], [(x, y, 0.084) for x, y in coping], [(x, y, 0.092) for x, y in outline_offset(coping, -0.008)], [(x, y, 0.092) for x, y in deep], [(x, y, 0.085) for x, y in inner], [(x, y, 0.050) for x, y in inner]], C["stone_light"], crease=30.0, caps=(False, False))
    for x, y, w, d in ((0.0, -0.222, 0.440, 0.010), (0.0, 0.222, 0.440, 0.010), (0.322, 0.0, 0.010, 0.260), (-0.322, 0.0, 0.010, 0.260)):
        pb.box((w, d, 0.008), (x, y, 0.093), C["shell_gold"], bevel=0.003)
    for sx in (-1, 1):
        for sy in (-1, 1):
            pb.prism(star(4, 0.024, 0.010, at=(sx * 0.302, sy * 0.202)), 0.090, 0.100, C["gold"], bevel=0.004)
    # Soil with a few clods.
    soil = outline_offset(coping, -0.052)
    pb.skin([[(x, y, 0.070) for x, y in soil], [(x * 0.72, y * 0.70, 0.082) for x, y in soil], [(0.0, 0.0, 0.086)] * len(soil)], (C["ink"], C["indigo"]), crease=80.0)
    rng = random.Random(112)
    for _ in range(12):
        pb.ball(0.012 + 0.006 * rng.random(), (rng.uniform(-0.25, 0.25), rng.uniform(-0.15, 0.15), 0.078), C["indigo"], scale=(1.2, 1.0, 0.6), n=6, m=4)
    gold, pink, lilac, blue = ((C["pale_gold"], C["pale_gold_light"]), (C["coral_leaf"], C["coral_leaf_light"]), (C["lavender_leaf"], C["lavender_leaf_light"]), (C["star_blue"], C["star_blue_light"]))
    planter_flowers(pb, ((-0.040, 0.030, 0.222, 0.062, gold, C["gold"]), (0.130, 0.055, 0.206, 0.058, lilac, C["gold"]), (-0.185, -0.040, 0.176, 0.054, pink, C["gold"]), (0.045, -0.095, 0.158, 0.054, blue, C["gold"]),
                         (0.215, -0.065, 0.136, 0.050, pink, C["gold"]), (-0.150, 0.100, 0.150, 0.050, lilac, C["gold"]), (-0.080, -0.115, 0.128, 0.046, gold, C["gold"]), (0.240, 0.110, 0.142, 0.046, gold, C["gold"]), (0.040, 0.125, 0.160, 0.048, pink, C["gold"])), 0.080)
