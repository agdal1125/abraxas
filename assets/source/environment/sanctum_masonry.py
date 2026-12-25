# -*- coding: utf-8 -*-
"""Building parts shared by the sanctum's houses, landmarks and furniture: coursed stone, steps, columns, cornices,
doors, windows, scale roofs, lanterns and constellation inlays.

Wall fittings are modelled in a face frame: x runs to the right along the wall, z is up and the viewer stands at -y.
`face(pb, at, yaw)` places that frame; yaw 0 looks at the viewer (-y), 90 degrees looks along +x.
"""
import math
import random

from mathutils import Vector

from sanctum_kit import PALETTE as C, TAU, arch, lerp, ngon, outline_offset, rect, star

STONE = (C["stone"], C["stone"], C["stone_light"], C["stone"])
DARK_STONE = (C["stone_dark"], C["stone"], C["stone_dark"], C["stone_dark"])
PEARL = (C["cream"], C["cream"], C["cream_warm"], C["cream"])
SHADOW_PEARL = (C["cream_shadow"], C["cream_warm"], C["cream_shadow"])


def face(pb, at, yaw=0.0):
    return pb.at(at, (0.0, 0.0, yaw))


def plate(pb, outline, d0, d1, tone, bevel=0.005, **kw):
    """Outline in the wall plane (x, z), pushed from d0 to d1 in front of the wall."""
    with pb.at(rot=(math.pi * 0.5, 0.0, 0.0)):
        pb.prism(outline, d0, d1, tone, bevel=bevel, **kw)


# --- Coursed stone -------------------------------------------------------------------------------
def courses(pb, outline, depth, levels, block, tones, seed=1, openings=(), bevel=0.007, gap=0.003, worn=0.002, jitter=0.10, batter=0.0, stagger=True):
    """Individually bevelled blocks along every edge of a counter-clockwise outline.
    openings: (edge, start, end, z0, z1) with distances measured along that edge."""
    rng = random.Random(seed * 1009 + 7)
    inner = outline_offset(outline, -depth)
    n = len(outline)
    height = levels[-1] - levels[0]
    for level, (z0, z1) in enumerate(zip(levels, levels[1:])):
        for edge in range(n):
            p0, p1 = Vector(outline[edge]), Vector(outline[(edge + 1) % n])
            q0, q1 = Vector(inner[edge]), Vector(inner[(edge + 1) % n])
            length = (p1 - p0).length
            spans = [(0.0, length)]
            for index, a, b, za, zb in openings:
                if index == edge and min(z1, zb) - max(z0, za) > 1e-4:
                    spans = [piece for s, e in spans for piece in ((s, min(e, a)), (max(s, b), e)) if piece[1] - piece[0] > 0.012]
            for s, e in spans:
                count = max(1, round((e - s) / block))
                if stagger and level % 2 and count > 1:
                    marks = [s] + [s + (e - s) * (i + 0.5) / count for i in range(count)] + [e]
                else:
                    marks = [s + (e - s) * i / count for i in range(count + 1)]
                marks = [marks[0]] + [m + rng.uniform(-0.10, 0.10) * block for m in marks[1:-1]] + [marks[-1]]
                for a, b in zip(marks, marks[1:]):
                    u0, u1 = (a + gap * 0.5) / length, (b - gap * 0.5) / length
                    lean = [batter * (z - levels[0]) / height for z in (z0, z1)]
                    out = Vector(((p1 - p0).y, -(p1 - p0).x)).normalized()
                    corners = []
                    for z, k in ((z0 + gap * 0.5, lean[0]), (z1 - gap * 0.5, lean[1])):
                        for low, high in ((p0, p1), (q0, q1)):
                            for u in (u0, u1):
                                p = low.lerp(high, u) - out * k
                                corners.append(Vector((p.x, p.y, z)) + Vector((rng.uniform(-worn, worn), rng.uniform(-worn, worn), 0.0)))
                    pb.hexa(corners, tones[rng.randrange(len(tones))], bevel=bevel, shade=1.0 - jitter * rng.random())


def paving(pb, x0, x1, y0, y1, z, thick, nx, ny, tones, seed=1, bevel=0.005, gap=0.004, jitter=0.08, skip=None):
    rng = random.Random(seed * 733 + 3)
    for j in range(ny):
        for i in range(nx):
            shift = 0.5 / nx if j % 2 else 0.0
            u0, u1 = max(0.0, i / nx - shift), min(1.0, (i + 1) / nx - shift + (1.0 if i == nx - 1 and shift else 0.0))
            cx, cy = lerp(x0, x1, (u0 + u1) * 0.5), lerp(y0, y1, (j + 0.5) / ny)
            if skip and skip(cx, cy):
                continue
            pb.box((lerp(x0, x1, u1) - lerp(x0, x1, u0) - gap, (y1 - y0) / ny - gap, thick), (cx, cy, z - thick * 0.5), tones[rng.randrange(len(tones))], bevel=bevel, shade=1.0 - jitter * rng.random())


def steps(pb, width, y_front, y_back, z0, z1, count, tones, narrowing=0.0):
    """Stone treads with a rounded nosing over a set-back riser, rising from y_front towards +y."""
    run, rise = (y_back - y_front) / count, (z1 - z0) / count
    for i in range(count):
        w = width - narrowing * i
        top, y = z0 + rise * (i + 1), y_front + run * i
        lip = min(0.022, rise * 0.4)
        pb.box((w - 0.02, y_back - y - 0.008, rise - lip), (0.0, (y + 0.008 + y_back) * 0.5, top - lip - (rise - lip) * 0.5), tones[(i + 1) % len(tones)], bevel=0.003)
        pb.box((w, run + 0.012, lip), (0.0, y + run * 0.5 + 0.006, top - lip * 0.5), tones[i % len(tones)], bevel=0.007, cuts=(3, 1, 1))


# --- Mouldings -----------------------------------------------------------------------------------
def cornice(pb, outline, z, height, reach, tone, gold=None, dentils=0.0, dentil_tone=None):
    """Classical eaves profile: fillet, cove, corona and crown, with an optional row of dentils below the corona."""
    h, r = height, reach
    pb.moulding(outline, [(0.0, z), (r * 0.18, z), (r * 0.20, z + h * 0.16), (r * 0.42, z + h * 0.34), (r * 0.78, z + h * 0.42), (r * 0.80, z + h * 0.66), (r * 0.88, z + h * 0.72), (r, z + h * 0.92), (r, z + h)], tone, crease=30.0)
    if gold:
        pb.moulding(outline, [(r * 0.80, z + h * 0.99), (r * 1.02, z + h * 0.99), (r * 1.02, z + h * 1.14), (r * 0.94, z + h * 1.20)], gold, crease=30.0)
    if dentils:
        size = dentils * 0.52
        row = outline_offset(outline, r * 0.36)
        for a, b in zip(row, row[1:] + row[:1]):
            a, b = Vector(a), Vector(b)
            count = max(1, int((b - a).length / dentils))
            turn = math.atan2((b - a).y, (b - a).x)
            for i in range(count):
                p = a.lerp(b, (i + 0.5) / count)
                pb.box((size, r * 0.42, h * 0.24), (p.x, p.y, z + h * 0.29), dentil_tone or tone, rot=(0.0, 0.0, turn), bevel=0.0)


def column(pb, x, y, z, height, radius, shaft=C["cream"], trim=C["cream_shadow"], gold=C["shell_gold"], flutes=8, band=None):
    """Fluted column on a square plinth with a torus base, a gilt necking ring and a bell capital."""
    r = radius
    with pb.at((x, y, z)):
        base, cap = r * 1.05, r * 1.35
        pb.box((r * 3.0, r * 3.0, r * 0.55), (0.0, 0.0, r * 0.275), C["stone"], bevel=0.006)
        pb.lathe([(r * 1.36, r * 0.52), (r * 1.46, r * 0.68), (r * 1.30, r * 0.84), (r * 1.12, r * 0.90), (r * 1.02, base + r * 0.1)], (0.0, 0.0, 0.0), trim, n=12, crease=48.0, caps=(False, False))
        top = height - cap
        pb.lathe([(r, base), (r * 0.86, top)], (0.0, 0.0, 0.0), shaft, n=flutes * 2, flute=lambda i, t: 1.0 if i % 2 else 0.885, crease=22.0, caps=(False, False))
        pb.lathe([(r * 0.88, top - r * 0.10), (r * 1.08, top), (r * 1.08, top + r * 0.10), (r * 0.92, top + r * 0.18)], (0.0, 0.0, 0.0), gold, n=12, crease=45.0, caps=(False, False))
        pb.lathe([(r * 0.90, top + r * 0.12), (r * 1.02, top + r * 0.55), (r * 1.42, top + r * 0.95)], (0.0, 0.0, 0.0), trim, n=12, crease=60.0, caps=(False, False))
        pb.box((r * 3.05, r * 3.05, r * 0.42), (0.0, 0.0, height - r * 0.21), shaft, bevel=0.006)
        if band:
            pb.lathe([(r * 1.0, height * 0.36), (r * 1.13, height * 0.37), (r * 1.13, height * 0.41), (r * 1.0, height * 0.42)], (0.0, 0.0, 0.0), band, n=12, crease=45.0, caps=(False, False))


def quoins(pb, x, y, z0, z1, count, sx, sy, long, short, thick, tones, seed=1):
    """Corner stones that alternate their long side between the two walls of the corner."""
    rng = random.Random(seed * 577)
    rise = (z1 - z0) / count
    for i in range(count):
        lx, ly = (long, short) if i % 2 else (short, long)
        pb.box((lx, ly, rise - 0.005), (x + sx * (thick - lx * 0.5), y + sy * (thick - ly * 0.5), z0 + rise * (i + 0.5)), tones[i % len(tones)], bevel=0.008, worn=0.003, seed=seed * 10 + i, shade=1.0 - 0.10 * rng.random())


# --- Openings (face frame) -----------------------------------------------------------------------
def voussoirs(pb, width, spring, radial, d0, d1, count, tones, key=None, span=(0.0, math.pi)):
    r0 = width * 0.5
    step = (span[1] - span[0]) / count
    for i in range(count):
        is_key = key is not None and i == count // 2
        a0, a1 = span[0] + step * i + 0.012, span[0] + step * (i + 1) - 0.012
        r1 = r0 + radial * (1.35 if is_key else 1.0)
        front = d1 * (1.28 if is_key else 1.0)
        corners = [(math.cos(a) * r, -d, spring + math.sin(a) * r) for d in (d0, front) for r in (r0, r1) for a in (a0, a1)]
        pb.hexa(corners, key if is_key else tones[i % len(tones)], bevel=0.005)


def jambs(pb, width, height, thick, d0, d1, count, tones):
    for sx in (-1, 1):
        for i in range(count):
            w = thick * (1.0 if i % 2 else 1.22)
            z = height / count
            pb.box((w, d1 - d0, z - 0.003), (sx * (width * 0.5 + w * 0.5), -(d0 + d1) * 0.5, z * (i + 0.5)), tones[i % len(tones)], bevel=0.005)


def arched_window(pb, width, height, glass, frame=C["stone_light"], frame2=C["cream_warm"], bar=C["bronze_dark"], sill=C["stone"], key=C["shell_gold"], proud=0.045):
    """Round-headed window: dressed jambs and voussoirs, a sill on brackets, leaded glass set back behind the frame."""
    r = width * 0.5
    spring = height - r
    plate(pb, arch(width * 1.02, height, 8), 0.0, 0.008, (glass[0], glass[1]), bevel=0.0)
    pane = 0.010
    pb.box((0.012, 0.012, height - 0.02), (0.0, -pane - 0.004, height * 0.5), bar, bevel=0.0)
    for z in (spring * 0.5, spring):
        pb.box((width, 0.012, 0.012), (0.0, -pane - 0.003, z), bar, bevel=0.0)
    for a in (math.radians(50), math.radians(130)):
        pb.tube([(0.0, -pane - 0.003, spring), (math.cos(a) * r * 0.98, -pane - 0.003, spring + math.sin(a) * r * 0.98)], 0.0055, bar, n=4)
    jambs(pb, width, spring, 0.030, 0.0, proud, 2, (frame, frame2))
    voussoirs(pb, width, spring, 0.034, 0.0, proud, 5, (frame2, frame), key=key)
    sill_stone(pb, width + 0.12, 0.0, proud + 0.022, sill)


def bezel(pb, radius, width, depth, tone, n=20):
    # Moulded round frame on a wall; its hidden back is left open.
    r0, r1, b = radius - width * 0.5, radius + width * 0.5, width * 0.28
    pb.lathe([(r1, 0.0), (r1, depth - b), (r1 - b, depth), (r0 + b, depth), (r0, depth - b), (r0, 0.0)], (0.0, 0.0, 0.0), tone, n=n, crease=62.0, caps=(False, False))


def sill_stone(pb, width, z, reach, tone):
    pb.box((width, reach, 0.024), (0.0, -reach * 0.5, z - 0.012), tone, bevel=0.006)
    for sx in (-1, 1):
        pb.box((0.026, reach * 0.6, 0.030), (sx * width * 0.35, -reach * 0.3, z - 0.037), tone, taper=(1.0, 1.3), bevel=0.0)


def rose_window(pb, radius, glass, frame=C["stone_light"], bar=C["bronze"], hub=C["gold_light"], spokes=6, proud=0.045, sill=None):
    """Round window: moulded ring, leaded petals around a jewelled hub."""
    with pb.at(rot=(math.pi * 0.5, 0.0, 0.0)):
        pb.cyl(radius * 0.94, radius * 0.94, 0.010, (0.0, 0.0, 0.003), glass[0], n=16, bevel=0.0)
        for i in range(spokes):
            a = (i + 0.5) * TAU / spokes
            pb.prism(crescent_petal(radius * 0.20, radius * 0.74, math.pi / spokes * 0.70, a, n=3), 0.006, 0.015, glass[1])
            b = i * TAU / spokes
            pb.box((radius * 0.74, 0.013, 0.014), (math.cos(b) * radius * 0.50, math.sin(b) * radius * 0.50, 0.018), bar, rot=(0.0, 0.0, b), bevel=0.0)
        pb.lathe([(radius * 0.18, 0.012), (radius * 0.16, 0.030), (0.0, 0.034)], (0.0, 0.0, 0.0), bar, n=10, crease=45.0)
        pb.ball(radius * 0.11, (0.0, 0.0, 0.034), hub, n=7, m=4)
        bezel(pb, radius, radius * 0.30, proud, frame)
    if sill:
        sill_stone(pb, radius * 1.9, -radius * 1.16, proud + 0.02, sill)


def crescent_petal(r0, r1, half, a, n=5):
    # Rounded wedge pane between two spokes.
    outer = [(math.cos(a - half + 2 * half * i / n) * r1, math.sin(a - half + 2 * half * i / n) * r1) for i in range(n + 1)]
    k = half * 0.55
    return outer + [(math.cos(a + k) * r0, math.sin(a + k) * r0), (math.cos(a - k) * r0, math.sin(a - k) * r0)]


def arched_door(pb, width, height, leaf, panel, metal=C["bronze"], d=0.0, leaves=2, jewel=None):
    """Pair of panelled door leaves under a round head, with strap hinges, studs and ring pulls."""
    r = width * 0.5
    spring = height - r
    plate(pb, arch(width, height, 10), d - 0.02, d, leaf, bevel=0.0)
    half = width / leaves
    for i in range(leaves):
        cx = -width * 0.5 + half * (i + 0.5)
        sx = 1.0 if cx >= 0 else -1.0
        w = half * 0.66
        for z0, z1 in ((0.035, spring * 0.42), (spring * 0.52, spring * 0.98)):
            plate(pb, rect(w * 0.5, (z1 - z0) * 0.5, at=(cx, (z0 + z1) * 0.5)), d, d + 0.010, panel, bevel=0.006)
        top = [(cx - w * 0.5, spring + 0.022), (cx + w * 0.5, spring + 0.022)]
        rr = r - 0.030
        for k in range(5):
            x = cx + w * 0.5 - w * k / 4
            if abs(x) < rr:
                top.append((x, spring + math.sqrt(rr * rr - x * x) - 0.004))
        if leaves == 2:
            plate(pb, top, d, d + 0.010, panel, bevel=0.005)
        for z in (spring * 0.20, spring * 0.88):
            pb.box((half * 0.62, 0.010, 0.020), (cx + sx * half * 0.16, -d - 0.013, z), metal, bevel=0.004)
            for k in (-0.10, 0.36):
                pb.ball(0.0075, (cx + sx * half * k, -d - 0.019, z), C["shell_gold"], n=6, m=4)
        with pb.at((cx - sx * half * 0.32, -d - 0.016, spring * 0.52), (math.pi * 0.5, 0.0, 0.0)):
            pb.ring(0.020, 0.007, 0.007, (0.0, -0.014, 0.004), C["gold"], n=12)
            pb.cyl(0.010, 0.008, 0.012, (0.0, 0.004, 0.0), metal, n=8, bevel=0.002)
    if leaves == 2:
        pb.box((0.012, 0.014, height - 0.012), (0.0, -d - 0.006, height * 0.5), metal, bevel=0.003)
    if jewel:
        with pb.at((0.0, -d - 0.018, spring + r * 0.30), (math.pi * 0.5, 0.0, 0.0)):
            pb.prism(star(4, r * 0.30, r * 0.12), 0.0, 0.014, jewel, bevel=0.005)


# --- Roofs ---------------------------------------------------------------------------------------
def scale_roof(pb, surface, rows, count, tones, lift=0.010, thick=0.012, round_=0.34, overlap=1.32, seed=1, closed=True, v=(0.0, 1.0), jitter=0.12, tone_at=None, gap=0.05):
    """Rows of overlapping shingles. surface(u, v) returns a point and its outward direction; v runs from eave to
    ridge. count(row) gives the tiles in a row."""
    rng = random.Random(seed * 389 + 1)
    step = (v[1] - v[0]) / rows
    for row in range(rows):
        n = count(row) if callable(count) else count
        va, vb = v[0] + step * row, min(v[1], v[0] + step * (row + overlap))
        shift = 0.5 if row % 2 else 0.0
        for i in range(n + (0 if closed or not shift else 1)):
            u0, u1 = (i - shift + gap * 0.5) / n, (i + 1 - shift - gap * 0.5) / n
            if not closed:
                u0, u1 = max(0.0, u0), min(1.0, u1)
                if u1 - u0 < 0.18 / n:
                    continue
            (bl, _), (br, out), (fr, _), (fl, _) = surface(u0, vb), surface(u1, vb), surface(u1, va), surface(u0, va)
            tone = tone_at(row, i) if tone_at else tones[rng.randrange(len(tones))]
            pb.tile(bl, br, fr, fl, out, tone, lift=lift * rng.uniform(0.85, 1.2), thick=thick, round_=round_, shade=1.0 - jitter * rng.random())


def dome_surface(center, rx, ry, rz, start=0.0, end=0.5 * math.pi, turn=0.0):
    cx, cy, cz = center

    def at(u, v):
        a, e = turn + u * TAU, lerp(start, end, v)
        c, s = math.cos(e), math.sin(e)
        p = Vector((cx + math.cos(a) * c * rx, cy + math.sin(a) * c * ry, cz + s * rz))
        return p, Vector((math.cos(a) * c / rx, math.sin(a) * c / ry, s / rz)).normalized()
    return at


def cone_surface(center, r0, r1, z0, z1, sxy=(1.0, 1.0), sag=0.0, turn=0.0):
    # Straight or concave (sag > 0) pointed roof of revolution.
    cx, cy = center

    def at(u, v):
        a = turn + u * TAU
        r = lerp(r0, r1, v) - sag * math.sin(math.pi * v)
        slope = (z1 - z0) / max(1e-6, r0 - r1)
        p = Vector((cx + math.cos(a) * r * sxy[0], cy + math.sin(a) * r * sxy[1], lerp(z0, z1, v)))
        return p, Vector((math.cos(a) * slope, math.sin(a) * slope, 1.0)).normalized()
    return at


def facet_surface(low, high):
    # Flat trapezoid between an eave edge (a, b) and a ridge edge (c, d) above it.
    a, b = (Vector(p) for p in low)
    c, d = (Vector(p) for p in high)
    out = (b - a).cross(c - a).normalized()
    out = out if out.z > 0 else -out

    def at(u, v):
        return a.lerp(b, u).lerp(c.lerp(d, u), v), out
    return at


def dome_shell(pb, center, rx, ry, rz, tones, n=32, m=8, start=0.0, end=0.5 * math.pi, gores=0, bulge=0.0, ramp=None):
    """Smooth dome; gores > 0 swells the panels between that many ribs like a melon."""
    cx, cy, cz = center
    profile = [(math.cos(lerp(start, end, i / m)), math.sin(lerp(start, end, i / m)) * rz) for i in range(m + 1)]
    if end >= 0.5 * math.pi - 1e-6:
        profile[-1] = (0.0, rz)
    flute = (lambda i, t: 1.0 + bulge * abs(math.sin(math.pi * gores * i / n)) ** 0.8) if gores else None
    kw = {}
    if ramp:
        kw["ramp"] = [ramp(i / m) for i in range(m + 1) for _ in range(1 if profile[i][0] < 1e-6 else n)]
    pb.lathe(profile, (cx, cy, cz), tones, n=n, sxy=(rx, ry), flute=flute, crease=40.0 if gores else 80.0, caps=(False, True), **kw)


def meridian(pb, center, rx, ry, rz, azimuth, radius, tone, start=0.0, end=0.5 * math.pi, lift=0.006, n=8, sides=5):
    # Metal rib over a dome.
    cx, cy, cz = center
    c, s = math.cos(azimuth), math.sin(azimuth)
    points = []
    for i in range(n + 1):
        e = lerp(start, end, i / n)
        points.append((cx + c * (math.cos(e) * rx + lift * math.cos(e)), cy + s * (math.cos(e) * ry + lift * math.cos(e)), cz + math.sin(e) * rz + lift * math.sin(e)))
    pb.sweep(points, ngon(sides, radius, phase=math.pi * 0.5), tone, side=(-s, c, 0.0), crease=80.0)


# --- Lights and ornaments ------------------------------------------------------------------------
def lantern(pb, at, size, glass=C["star_blue_light"], metal=C["bronze_dark"], gold=C["shell_gold"], sides=6, hang=0.0):
    """Caged lamp. `at` is the middle of its foot; hang > 0 adds a chain above the cap."""
    s = size
    with pb.at(at):
        pb.lathe([(0.30 * s, 0.0), (0.44 * s, 0.04 * s), (0.44 * s, 0.13 * s), (0.36 * s, 0.17 * s)], (0.0, 0.0, 0.0), metal, n=sides, crease=30.0)
        pb.lathe([(0.27 * s, 0.17 * s), (0.31 * s, 0.45 * s), (0.27 * s, 0.75 * s)], (0.0, 0.0, 0.0), glass, n=sides, crease=30.0)
        for i in range(sides):
            a = i * TAU / sides
            pb.tube([(math.cos(a) * 0.37 * s, math.sin(a) * 0.37 * s, 0.15 * s), (math.cos(a) * 0.37 * s, math.sin(a) * 0.37 * s, 0.78 * s)], 0.042 * s, metal, n=3)
        pb.lathe([(0.42 * s, 0.75 * s), (0.54 * s, 0.77 * s), (0.54 * s, 0.82 * s), (0.30 * s, 0.98 * s), (0.10 * s, 1.16 * s)], (0.0, 0.0, 0.0), metal, n=sides, crease=30.0)
        pb.ball(0.10 * s, (0.0, 0.0, 1.22 * s), gold, n=6, m=4)
        if hang:
            links = max(2, int(hang / (0.16 * s)))
            for i in range(links):
                pb.box((0.09 * s, 0.03 * s, hang / links), (0.0, 0.0, 1.34 * s + i * hang / links), metal, rot=(0.0, 0.0, math.pi * 0.5 * (i % 2)), bevel=0.0)


def crystal_cluster(pb, at, size, tone, tip, count=5, seed=1, lean=0.42):
    rng = random.Random(seed * 211)
    x, y, z = at
    pb.shard((x, y, z), size * 0.27, size, tone, tip=tip, phase=0.2, sink=size * 0.08)
    for i in range(count):
        a = i * TAU / count + rng.uniform(-0.2, 0.2) + 0.5
        k = rng.uniform(0.44, 0.66)
        pb.shard((x + math.cos(a) * size * 0.20, y + math.sin(a) * size * 0.20, z), size * 0.15 * (0.8 + k * 0.4), size * k, tone, tip=tip, lean=(-math.sin(a) * lean, math.cos(a) * lean), phase=a, sink=size * 0.08)


def constellation(pb, points, links, z, line=C["gold"], node=C["gold_light"], width=0.018, height=0.010, size=0.040, sizes=None):
    """Raised metal inlay on a horizontal surface: thin bars between four-pointed stars."""
    for a, b in links:
        p, q = Vector(points[a]), Vector(points[b])
        d = q - p
        gap = size * 0.55
        if d.length < 2.2 * gap:
            continue
        mid = (p + q) * 0.5
        pb.box((d.length - 2 * gap, width, height), (mid.x, mid.y, z + height * 0.5), line, rot=(0.0, 0.0, math.atan2(d.y, d.x)), bevel=0.004)
    for i, (x, y) in enumerate(points):
        s = size * (sizes[i] if sizes else 1.0)
        pb.prism(star(4, s, s * 0.40, at=(x, y)), z, z + height * 1.5, node, bevel=min(0.006, height * 0.7))


def finial(pb, at, radius, height, metal=C["bronze"], gold=C["gold"]):
    # Turned stem with a ball and a pointed tip.
    r, h = radius, height
    pb.lathe([(r, 0.0), (r * 1.05, h * 0.06), (r * 0.80, h * 0.14), (r * 0.42, h * 0.22), (r * 0.36, h * 0.34), (r * 0.60, h * 0.38), (r * 0.36, h * 0.43)], at, metal, n=12, crease=50.0)
    x, y, z = at
    pb.lathe([(0.0, h * 0.40), (r * 0.52, h * 0.48), (r * 0.60, h * 0.56), (r * 0.46, h * 0.66), (r * 0.16, h * 0.80), (0.0, h)], (x, y, z), gold, n=12, crease=60.0)


def balustrade(pb, start, end, z, height, count, tone=C["cream_warm"], rail=C["cream_shadow"], cap=None):
    """Turned balusters between a kerb and a rounded handrail."""
    a, b = Vector((*start, 0.0)), Vector((*end, 0.0))
    d = b - a
    turn = math.atan2(d.y, d.x)
    mid = (a + b) * 0.5
    pb.box((d.length, 0.052, 0.026), (mid.x, mid.y, z + 0.013), rail, rot=(0.0, 0.0, turn), bevel=0.005)
    pb.box((d.length, 0.060, 0.030), (mid.x, mid.y, z + height - 0.015), cap or rail, rot=(0.0, 0.0, turn), bevel=0.010, cuts=(4, 1, 1))
    h = height - 0.056
    r = min(0.024, d.length / count * 0.32)
    for i in range(count):
        p = a.lerp(b, (i + 0.5) / count)
        pb.lathe([(r * 0.9, 0.0), (r * 0.48, h * 0.16), (r, h * 0.42), (r * 0.42, h * 0.80), (r * 0.9, h)], (p.x, p.y, z + 0.026), tone, n=7, crease=70.0, caps=(False, False))
