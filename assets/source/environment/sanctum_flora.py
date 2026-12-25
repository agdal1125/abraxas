# -*- coding: utf-8 -*-
"""Trees, bushes, ground plants, lake plants and rocks of the Astral Sanctum.

Crowns are built as an inner mass covered with overlapping leaves. Leaves borrow the normal of the mass below them,
so a crown still shades as one round volume while its outline and its light tips show single leaves.
"""
import math
import random

from mathutils import Euler, Matrix, Vector

from sanctum_kit import PALETTE as C, TAU, Leaves, lerp, smoothstep, star

TEAL = (C["nature_leaf_dark"], C["nature_leaf"], C["nature_leaf_light"])
SILVER = (C["silver_leaf_dark"], C["silver_leaf"], C["silver_leaf_light"])
LAVENDER = (C["lavender_leaf_dark"], C["lavender_leaf"], C["lavender_leaf_light"])
CORAL = (C["coral_leaf_dark"], C["coral_leaf"], C["coral_leaf_light"])
BARK = (C["wood_dark"], C["nature_wood"], C["wood_light"])
ROCK = (C["nature_stone_dark"], C["nature_stone"], C["nature_stone_light"])
GOLDEN = math.pi * (3.0 - math.sqrt(5.0))


# --- Wood ----------------------------------------------------------------------------------------
def bark(pb, spine, n=16, ridges=5, depth=0.07, flare=0.35, twist=0.7, tones=BARK, seed=0.0, roots=5):
    """Trunk along (x, y, z, radius) stations with grooved bark and a flared foot."""
    z_top = spine[-1][2]
    rings, ramp, shade = [], [], []
    for x, y, z, r in spine:
        foot = max(0.0, 1.0 - z / max(1e-6, spine[1][2] * 1.6))
        for_ring = []
        for i in range(n):
            a = i * TAU / n
            ridge = math.cos(ridges * a + seed + twist * z / z_top * 4.0)
            root = max(0.0, math.cos(roots * a + seed * 1.7)) ** 1.6
            k = 1.0 + depth * ridge + flare * foot * foot * root
            for_ring.append((x + math.cos(a) * r * k, y + math.sin(a) * r * k, z))
            shade.append(lerp(0.74, 1.0, 0.5 + 0.5 * ridge))
            ramp.append(min(1.0, 0.12 + 0.75 * z / z_top + 0.12 * ridge))
        rings.append(for_ring)
    pb.skin(rings, tones, crease=75.0, ramp=[max(0.0, t) for t in ramp], shade=shade)


def limb(pb, points, r0, r1, n=6, tones=BARK, ramp=(0.35, 0.8)):
    count = len(points)
    radii = [lerp(r0, r1, i / (count - 1)) for i in range(count)]
    steps = [lerp(ramp[0], ramp[1], i / (count - 1)) for i in range(count) for _ in range(n)]
    pb.tube(points, radii, tones, n=n, ramp=steps)


# --- Crowns --------------------------------------------------------------------------------------
def ellipsoid_points(count, low=-1.0):
    for i in range(count):
        z = 1.0 - (i + 0.5) * (1.0 - low) / count
        r = math.sqrt(max(0.0, 1.0 - z * z))
        a = i * GOLDEN
        yield Vector((math.cos(a) * r, math.sin(a) * r, z))


def crown(pb, lobes, tones, length, width, density=1.0, seed=1, mode="shingle", low=-0.45, core=0.86, lift=0.34, spread=0.45,
          height=None, soften=0.68, fold=0.2, curl=0.12, jitter=0.1, simple=False, core_tone=(0, 1), core_n=(12, 7), belly=0.30):
    """lobes: (centre, (rx, ry, rz)[, tones]). mode "shingle" hangs leaves down the lobe like roof tiles, "flame" points
    them up, "fan" pushes them out from the middle."""
    rng = random.Random(seed)
    lo = min(c[2] - r[2] for c, r, *_ in lobes) if height is None else height[0]
    hi = max(c[2] + r[2] for c, r, *_ in lobes) if height is None else height[1]
    batches = {}
    for index, (centre, radii, *own) in enumerate(lobes):
        lobe_tones = own[0] if own else tones
        centre, radii = Vector(centre), Vector(radii)
        n, m = core_n
        # Inner mass: dark below, the middle tone above. The leaves carry the light.
        verts_ramp = []
        for i in range(m + 1):
            z = -math.cos(math.pi * i / m)
            verts_ramp += [smoothstep(-0.7, 1.0, z) * 0.62] * (1 if i in (0, m) else n)
        pb.ball(1.0, centre, (lobe_tones[core_tone[0]], lobe_tones[core_tone[1]]), scale=tuple(radii * core), n=n, m=m, ramp=verts_ramp)
        area = 4.0 * math.pi * ((radii.x * radii.y) ** 1.6 + (radii.x * radii.z) ** 1.6 + (radii.y * radii.z) ** 1.6) ** (1 / 1.6) / 3.0 ** (1 / 1.6)
        count = max(8, int(area * (1.0 - low) * 0.5 / (length * width) * 2.1 * density))
        leaves = batches.setdefault(lobe_tones, Leaves(lobe_tones))
        for unit in ellipsoid_points(count, low):
            unit = Euler((rng.uniform(-0.12, 0.12), rng.uniform(-0.12, 0.12), rng.uniform(-0.2, 0.2))).to_matrix() @ unit
            at = centre + Vector((unit.x * radii.x, unit.y * radii.y, unit.z * radii.z))
            if any(((at.x - c[0]) / r[0]) ** 2 + ((at.y - c[1]) / r[1]) ** 2 + ((at.z - c[2]) / r[2]) ** 2 < 0.80
                   for k, (c, r, *_) in enumerate(lobes) if k != index):
                continue
            normal = Vector((unit.x / radii.x, unit.y / radii.y, unit.z / radii.z)).normalized()
            flat = Vector((unit.x, unit.y, 0.0))
            if flat.length < 0.12:
                a = rng.uniform(0.0, TAU)
                flat = Vector((math.cos(a), math.sin(a), 0.0))
            if mode == "flame":
                guide = Vector((0.0, 0.0, 1.0))
            elif mode == "fan":
                guide = flat.normalized()
            else:
                guide = flat.normalized() * 0.6 - Vector((0.0, 0.0, 1.0))
            along = (guide - normal * guide.dot(normal))
            along = along.normalized() if along.length > 1e-3 else flat.normalized()
            across = normal.cross(along)
            turn = rng.uniform(-spread, spread)
            along = (along * math.cos(turn) + across * math.sin(turn) + normal * (lift * rng.uniform(0.7, 1.35))).normalized()
            size = rng.uniform(0.82, 1.18)
            local = unit.z * 0.5 + 0.5
            whole = (at.z - lo) / max(1e-6, hi - lo)
            t = 0.10 + 0.50 * smoothstep(0.1, 1.0, local) + 0.30 * whole + rng.uniform(-jitter, jitter)
            base = at - along * (length * size * 0.42) - normal * (length * 0.06)
            leaves.leaf(base, along, normal, length * size, width * size, t=(t - 0.20, t + 0.16), fold=fold, curl=curl, soft=normal,
                        soften=soften, simple=simple, belly=belly, shade=rng.uniform(0.94, 1.0))
    for leaves in batches.values():
        leaves.flush(pb)


def star_blossom(pb, center, radius, tilt=(0.0, 0.0), petal=C["pale_gold"], heart=C["gold_light"], phase=0.0, points=5):
    """Small star flower that sits on the leaves: the starlight of the sanctum's trees."""
    with pb.at(center, (tilt[0], tilt[1], phase)):
        n = points * 2
        outer = [(math.cos(i * TAU / n) * (radius if i % 2 == 0 else radius * 0.46), math.sin(i * TAU / n) * (radius if i % 2 == 0 else radius * 0.46), radius * (0.30 if i % 2 == 0 else 0.10)) for i in range(n)]
        pb.skin([[(0.0, 0.0, -radius * 0.25)] * n, outer, [(0.0, 0.0, radius * 0.12)] * n], petal, crease=30.0)
        pb.ball(radius * 0.26, (0.0, 0.0, radius * 0.18), heart, scale=(1.0, 1.0, 0.8), n=6, m=4)


def crown_stars(pb, lobes, spots, lift=0.010):
    """Star flowers near the given (x, y, z, radius[, petal]) spots, moved onto the leaf surface and facing outwards."""
    for x, y, z, radius, *petal in spots:
        def depth(lobe):
            (cx, cy, cz), (rx, ry, rz) = lobe[0], lobe[1]
            return ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 + ((z - cz) / rz) ** 2
        origin = Vector(min(lobes, key=depth)[0])
        d = (Vector((x, y, z)) - origin).normalized()
        best = (-1.0, d)
        for centre, radii, *_ in sorted(lobes, key=depth):
            r = Vector(radii)
            p = Vector(((origin.x - centre[0]) / r.x, (origin.y - centre[1]) / r.y, (origin.z - centre[2]) / r.z))
            q = Vector((d.x / r.x, d.y / r.y, d.z / r.z))
            disc = p.dot(q) ** 2 - q.dot(q) * (p.dot(p) - 1.0)
            if disc <= 0.0:
                continue
            near, far = ((-p.dot(q) + side * math.sqrt(disc)) / q.dot(q) for side in (-1, 1))
            if far > best[0] and (best[0] < 0.0 or near < best[0]):
                hit = p + q * far
                best = (far, Vector((hit.x / r.x, hit.y / r.y, hit.z / r.z)).normalized())
        normal = (best[1] + Vector((0.0, 0.0, 0.25))).normalized()
        with pb.at(matrix=Matrix.Translation(origin + d * best[0] + normal * lift) @ normal.to_track_quat("Z", "Y").to_matrix().to_4x4()):
            star_blossom(pb, (0.0, 0.0, 0.0), radius, petal=petal[0] if petal else C["pale_gold"], phase=x * 9.0)


# --- Trees ---------------------------------------------------------------------------------------
def build_tree_round(pb):
    # Teal nebula tree: a stocky curved trunk forks under one broad round crown of seven leafy cushions.
    bark(pb, ((0.000, 0.000, 0.00, 0.150), (0.006, 0.004, 0.05, 0.122), (0.015, 0.010, 0.15, 0.104), (0.036, 0.024, 0.29, 0.094),
              (0.058, 0.038, 0.42, 0.088), (0.072, 0.047, 0.54, 0.090), (0.060, 0.040, 0.66, 0.080), (0.045, 0.030, 0.86, 0.050)),
         n=18, ridges=6, depth=0.075, flare=0.46, seed=0.4)
    for start, mid, end, r in (((0.05, 0.03, 0.46), (-0.07, -0.02, 0.60), (-0.22, -0.07, 0.74), 0.048), ((0.07, 0.045, 0.50), (0.17, 0.05, 0.62), (0.27, 0.04, 0.76), 0.044),
                               ((0.06, 0.035, 0.52), (0.07, -0.08, 0.61), (0.08, -0.22, 0.70), 0.040), ((0.06, 0.05, 0.54), (0.01, 0.14, 0.66), (-0.05, 0.24, 0.80), 0.036)):
        limb(pb, (start, mid, end), r, r * 0.55)
    lobes = (
        ((0.00, 0.01, 1.05), (0.35, 0.34, 0.36)),
        ((-0.25, -0.07, 0.93), (0.25, 0.25, 0.235), (C["nature_leaf_dark"], C["nature_leaf"], C["silver_leaf"])),
        ((0.25, 0.07, 0.90), (0.25, 0.24, 0.23)),
        ((0.06, -0.26, 0.85), (0.26, 0.24, 0.215)),
        ((-0.07, 0.26, 0.96), (0.25, 0.24, 0.225), (C["nature_leaf_dark"], C["nature_leaf"], C["silver_leaf"])),
        ((0.28, -0.17, 0.78), (0.18, 0.18, 0.155)),
        ((-0.20, -0.25, 0.77), (0.18, 0.17, 0.15)),
    )
    crown(pb, lobes, TEAL, length=0.122, width=0.074, density=1.0, seed=11, low=-0.55)
    crown_stars(pb, lobes, ((0.02, 0.02, 1.425, 0.062), (-0.30, -0.16, 1.135, 0.052), (0.30, -0.06, 1.105, 0.052),
        (0.06, -0.34, 1.035, 0.050), (0.17, 0.17, 1.33, 0.046), (-0.17, 0.12, 1.32, 0.046)))


def build_tree_layered(pb):
    # Lavender cloud-pruned pine: an S-curved trunk threads four flat clouds of drooping leaves.
    bark(pb, ((0.000, 0.000, 0.00, 0.165), (-0.006, -0.005, 0.06, 0.130), (-0.022, -0.018, 0.18, 0.108), (-0.055, -0.042, 0.38, 0.096),
              (-0.045, -0.040, 0.54, 0.088), (0.020, -0.022, 0.70, 0.080), (0.040, -0.010, 0.86, 0.072), (0.000, 0.006, 1.04, 0.062),
              (-0.046, 0.014, 1.20, 0.052), (0.000, 0.030, 1.42, 0.040), (0.050, 0.045, 1.60, 0.026)),
         n=18, ridges=6, depth=0.08, flare=0.44, twist=1.3, seed=1.1)
    for start, mid, end, r in (((-0.05, -0.04, 0.44), (-0.16, -0.12, 0.47), (-0.30, -0.18, 0.53), 0.042), ((-0.04, -0.04, 0.48), (0.05, -0.14, 0.50), (0.12, -0.27, 0.53), 0.038),
                               ((0.03, -0.01, 0.82), (0.16, 0.10, 0.88), (0.30, 0.20, 0.95), 0.040), ((-0.03, 0.01, 1.14), (-0.14, -0.05, 1.22), (-0.24, -0.09, 1.30), 0.032)):
        limb(pb, (start, mid, end), r, r * 0.5)

    def pad(cx, cy, cz, r, h, parts, turn):
        out = [((cx, cy, cz + h * 0.30), (r * 0.66, r * 0.64, h * 0.95))]
        for i in range(parts):
            a = turn + i * TAU / parts
            k = 1.0 + 0.10 * math.sin(i * 2.4 + turn)
            out.append(((cx + math.cos(a) * r * 0.52, cy + math.sin(a) * r * 0.52, cz + h * 0.10 * math.sin(i * 1.9)), (r * 0.46 * k, r * 0.46 * k, h * 0.74)))
        return out

    lobes = []
    for index, spec in enumerate(((-0.08, -0.08, 0.60, 0.480, 0.130, 6, 0.3), (0.13, 0.13, 1.010, 0.420, 0.120, 6, 0.9), (-0.10, -0.04, 1.375, 0.330, 0.108, 5, 0.2), (0.06, 0.05, 1.655, 0.215, 0.110, 4, 0.6))):
        cloud = pad(*spec)
        crown(pb, cloud, LAVENDER, length=0.124, width=0.062, density=0.80, seed=21 + index, mode="fan", low=-0.30, lift=0.10, spread=0.55, curl=0.24, core=0.88, core_n=(10, 6),
              height=(spec[2] - spec[4], spec[2] + spec[4] * 1.3), jitter=0.12)
        lobes += cloud
    crown_stars(pb, lobes, ((0.06, 0.05, 1.765, 0.056), (-0.28, -0.24, 0.700, 0.048), (0.14, -0.22, 0.700, 0.046), (0.32, 0.02, 1.105, 0.048), (-0.24, -0.14, 1.460, 0.044), (0.02, 0.30, 1.110, 0.042)))


def build_tree_slender(pb):
    # Silver-blue cypress: a thin trunk and one flame of upright scale leaves, notched where the plumes overlap.
    bark(pb, ((0.000, 0.000, 0.000, 0.078), (0.002, 0.002, 0.030, 0.056), (0.006, 0.004, 0.080, 0.045), (0.022, 0.014, 0.240, 0.040), (0.016, 0.010, 0.420, 0.036), (0.000, 0.000, 0.700, 0.026)),
         n=12, ridges=4, depth=0.09, flare=0.55, seed=0.2)
    plumes = (
        ((-0.085, -0.050, 0.555), (0.185, 0.180, 0.300)), ((0.088, -0.070, 0.660), (0.175, 0.170, 0.300)), ((-0.020, 0.100, 0.760), (0.172, 0.168, 0.300)),
        ((-0.050, -0.045, 0.930), (0.150, 0.146, 0.290)), ((0.050, 0.030, 1.080), (0.128, 0.124, 0.270)), ((-0.010, 0.006, 1.260), (0.098, 0.096, 0.270)),
    )
    crown(pb, plumes, SILVER, length=0.138, width=0.052, density=0.98, seed=31, mode="flame", low=-0.8, lift=0.20, spread=0.30, curl=-0.05, core=0.88, core_n=(10, 7), soften=0.6)
    tuft = Leaves(SILVER)
    for i in range(7):
        a = i * GOLDEN
        d = Vector((math.cos(a) * 0.30, math.sin(a) * 0.30, 1.0))
        tuft.leaf((-0.01, 0.006, 1.43), d, Vector((math.cos(a), math.sin(a), 0.2)), 0.150 - i * 0.004, 0.050, t=(0.5, 1.0), soft=(math.cos(a), math.sin(a), 0.8))
    tuft.flush(pb)
    crown_stars(pb, plumes, ((0.195, -0.150, 0.860, 0.040), (-0.170, -0.130, 1.030, 0.038), (0.030, -0.110, 1.300, 0.036)))


def sapling_puff(pb, lobes, tones, seed, length=0.092, width=0.074):
    # Round coral head: small round leaves over a few merged balls.
    crown(pb, lobes, tones, length=length, width=width, density=0.95, seed=seed, low=-0.8, lift=0.30, spread=0.6, fold=0.26, curl=0.10, core_n=(10, 6), belly=0.36, jitter=0.13)


def head(center, radius, squash=0.82, turn=0.0):
    # One main ball with three smaller ones around its shoulder keeps the head round without a mushroom rim.
    x, y, z = center
    out = [((x, y, z + radius * 0.10), (radius * 0.82, radius * 0.80, radius * squash))]
    for i in range(3):
        a = turn + i * TAU / 3
        out.append(((x + math.cos(a) * radius * 0.42, y + math.sin(a) * radius * 0.42, z - radius * 0.12), (radius * 0.60, radius * 0.60, radius * squash * 0.68)))
    return out


def sapling(pb, heads, stars):
    # heads: (lobes, tones, seed)
    for lobes, tones, seed in heads:
        small = lobes[0][1][0] < 0.115
        sapling_puff(pb, lobes, tones, seed, *((0.084, 0.066) if small else (0.092, 0.074)))
    crown_stars(pb, [lobe for lobes, *_ in heads for lobe in lobes], stars)


def build_tree_young(pb):
    # Star coral sapling: a thin bending trunk, two forking branches and three round leafy heads.
    bark(pb, ((0.000, 0.000, 0.000, 0.058), (0.001, 0.001, 0.028, 0.044), (0.004, 0.003, 0.080, 0.036), (0.020, 0.012, 0.260, 0.032), (0.033, 0.021, 0.430, 0.030),
              (0.040, 0.027, 0.600, 0.026), (0.052, 0.037, 0.780, 0.022), (0.090, 0.066, 0.960, 0.015)), n=12, ridges=4, depth=0.08, flare=0.6, seed=0.9)
    limb(pb, ((0.036, 0.024, 0.49), (-0.04, -0.04, 0.59), (-0.12, -0.12, 0.66), (-0.17, -0.17, 0.75)), 0.022, 0.011)
    limb(pb, ((0.030, 0.018, 0.38), (0.10, 0.10, 0.45), (0.16, 0.16, 0.52), (0.19, 0.19, 0.60)), 0.021, 0.011)
    limb(pb, ((0.046, 0.030, 0.68), (0.10, 0.00, 0.76), (0.14, -0.04, 0.84)), 0.014, 0.007)
    sapling(pb, (
        (head((0.10, 0.07, 1.015), 0.180, turn=0.4), CORAL, 41),
        (head((-0.175, -0.175, 0.775), 0.160, turn=1.1), CORAL, 42),
        (head((0.185, 0.185, 0.620), 0.148, turn=0.1), CORAL, 43),
    ), ((0.11, 0.07, 1.178, 0.042), (-0.21, -0.22, 0.905, 0.036), (0.21, 0.14, 0.742, 0.034)))


def build_tree_young_twin(pb):
    # Shorter coral sapling with a low fork: two broad heads and one small lavender head on a side shoot.
    bark(pb, ((0.000, 0.000, 0.000, 0.064), (0.000, 0.000, 0.030, 0.049), (-0.002, -0.001, 0.090, 0.042), (-0.012, -0.008, 0.270, 0.038), (-0.045, -0.032, 0.430, 0.031),
              (-0.090, -0.063, 0.600, 0.026), (-0.140, -0.095, 0.820, 0.016)), n=12, ridges=4, depth=0.08, flare=0.55, seed=1.9)
    limb(pb, ((-0.010, -0.006, 0.25), (0.06, 0.05, 0.38), (0.13, 0.10, 0.51), (0.18, 0.14, 0.66)), 0.030, 0.014)
    limb(pb, ((0.075, 0.060, 0.40), (0.15, 0.00, 0.46), (0.21, -0.08, 0.53)), 0.017, 0.009)
    limb(pb, ((-0.075, -0.05, 0.54), (-0.17, -0.02, 0.66), (-0.22, 0.02, 0.76)), 0.015, 0.008)
    sapling(pb, (
        (head((-0.145, -0.095, 0.880), 0.205, turn=0.8), CORAL, 51),
        (head((0.175, 0.140, 0.700), 0.180, turn=0.2), CORAL, 52),
        (head((0.215, -0.095, 0.545), 0.112, turn=0.5), LAVENDER, 53),
    ), ((-0.15, -0.10, 1.062, 0.042), (0.22, 0.10, 0.860, 0.036), (0.23, -0.12, 0.645, 0.028)))


def build_tree_young_lean(pb):
    # Taller wind-swept sapling: four small heads climb a gentle S-curve.
    bark(pb, ((0.000, 0.000, 0.000, 0.056), (0.002, -0.001, 0.028, 0.043), (0.008, -0.006, 0.090, 0.035), (0.034, -0.022, 0.270, 0.031), (0.054, -0.034, 0.450, 0.029),
              (0.042, -0.012, 0.660, 0.025), (0.015, 0.025, 0.870, 0.021), (-0.045, 0.040, 1.160, 0.013)), n=12, ridges=4, depth=0.08, flare=0.6, seed=2.6)
    limb(pb, ((0.050, -0.030, 0.52), (0.11, -0.07, 0.61), (0.15, -0.11, 0.72)), 0.019, 0.010)
    limb(pb, ((0.022, 0.012, 0.78), (-0.06, -0.04, 0.85), (-0.14, -0.08, 0.94)), 0.018, 0.009)
    limb(pb, ((0.005, 0.030, 0.94), (0.06, 0.08, 1.00), (0.11, 0.12, 1.08)), 0.015, 0.008)
    sapling(pb, (
        (head((-0.05, 0.04, 1.205), 0.140, squash=0.92, turn=0.5), CORAL, 61),
        (head((0.115, 0.115, 1.075), 0.118, turn=1.3), CORAL, 62),
        (head((-0.140, -0.080, 0.930), 0.126, turn=0.2), CORAL, 63),
        (head((0.155, -0.110, 0.730), 0.122, turn=0.9), CORAL, 64),
    ), ((-0.05, 0.04, 1.345, 0.036), (0.17, -0.13, 0.842, 0.030), (-0.16, -0.11, 1.040, 0.030)))


# --- Bushes --------------------------------------------------------------------------------------
def shrub(pb, lobes, seed, blossoms, length=0.086, width=0.052, density=1.0, mode="shingle"):
    crown(pb, lobes, TEAL, length=length, width=width, density=density, seed=seed, mode=mode, low=0.02, lift=0.42, spread=0.6, curl=0.10,
          height=(0.0, max(c[2] + r[2] for c, r, *_ in lobes)), core_n=(10, 6), jitter=0.12)
    # A skirt of longer leaves lies on the ground and hides the seam.
    rng = random.Random(seed + 500)
    skirts = {}
    for centre, radii, *own in lobes:
        tones = own[0] if own else TEAL
        batch = skirts.setdefault(tones, Leaves(tones))
        count = max(7, int((radii[0] + radii[1]) * 32))
        for i in range(count):
            a = i * TAU / count + rng.uniform(-0.15, 0.15)
            out = Vector((math.cos(a), math.sin(a), 0.0))
            at = Vector((centre[0] + out.x * radii[0] * 0.80, centre[1] + out.y * radii[1] * 0.80, 0.012))
            if any(((at.x - c[0]) / r[0]) ** 2 + ((at.y - c[1]) / r[1]) ** 2 < 0.62 for c, r, *_ in lobes if c != centre):
                continue
            size = rng.uniform(0.85, 1.2)
            batch.leaf(at, out + Vector((0.0, 0.0, 0.50)), Vector((-out.x * 0.3, -out.y * 0.3, 1.0)), length * size, width * size * 1.15, t=(0.02, 0.44), curl=0.30, soft=out + Vector((0.0, 0.0, 0.9)))
    for batch in skirts.values():
        batch.flush(pb)
    crown_stars(pb, lobes, blossoms)


def build_bush(pb):
    # Low spreading shrub: three teal cushions and a lavender one tucked behind.
    shrub(pb, (((-0.02, -0.01, 0.075), (0.205, 0.175, 0.270)), ((-0.125, -0.075, 0.050), (0.160, 0.135, 0.190)), ((0.115, 0.075, 0.055), (0.165, 0.140, 0.200), LAVENDER), ((0.095, -0.095, 0.045), (0.145, 0.125, 0.160))),
          71, ((-0.03, -0.02, 0.352, 0.034, C["pale_gold"]), (0.16, 0.07, 0.250, 0.030, C["pale_gold"]), (-0.16, -0.12, 0.225, 0.028, C["pale_gold_light"]), (0.10, -0.15, 0.180, 0.026, C["pale_gold_light"])))


def build_bush_tall(pb):
    # Upright twin-peaked shrub with a small lavender shoulder.
    shrub(pb, (((-0.035, -0.02, 0.200), (0.150, 0.142, 0.325)), ((0.105, 0.045, 0.120), (0.120, 0.112, 0.225)), ((-0.080, 0.085, 0.070), (0.115, 0.105, 0.165), LAVENDER), ((0.040, -0.095, 0.060), (0.110, 0.095, 0.150))),
          72, ((-0.035, -0.02, 0.530, 0.032, C["pale_gold"]), (0.12, 0.03, 0.350, 0.028, C["pale_gold"]), (-0.11, -0.12, 0.330, 0.026, C["pale_gold_light"])),
          length=0.092, width=0.050, density=0.95, mode="flame")


def build_bush_spread(pb):
    # Wide ground-hugging shrub, half teal and half lavender.
    shrub(pb, (((-0.135, -0.035, 0.050), (0.200, 0.160, 0.215)), ((0.155, 0.055, 0.045), (0.180, 0.155, 0.185), LAVENDER), ((0.020, -0.105, 0.040), (0.155, 0.120, 0.150)), ((-0.270, 0.050, 0.035), (0.105, 0.095, 0.125))),
          73, ((-0.14, -0.04, 0.272, 0.032, C["pale_gold"]), (0.18, 0.02, 0.235, 0.030, C["pale_gold"]), (0.02, -0.17, 0.165, 0.026, C["pale_gold_light"])))


# --- Rocks ---------------------------------------------------------------------------------------
def moss(pb, spots, tones=(C["nature_leaf_dark"], C["nature_leaf"], C["nature_leaf_light"])):
    # Flat cushions of moss that hug the foot of a stone: overlapping low domes, no loose leaves.
    ramp = [0.05] * 8 + [0.45] * 8 + [0.78] * 8 + [0.9]
    for index, (x, y, rx, ry, h) in enumerate(spots):
        a = index * 1.9
        for i, (dx, dy, k, top) in enumerate(((0.0, 0.0, 0.72, 1.0), (0.62, 0.25, 0.46, 0.72), (-0.55, 0.38, 0.50, 0.80), (-0.10, -0.62, 0.44, 0.62), (0.45, -0.55, 0.34, 0.50))):
            px, py = dx * math.cos(a) - dy * math.sin(a), dx * math.sin(a) + dy * math.cos(a)
            with pb.at((x + px * rx, y + py * ry, 0.0), scale=(rx * k, ry * k, h * top)):
                pb.lathe([(1.0, 0.0), (0.92, 0.45), (0.58, 0.86), (0.0, 1.0)], (0.0, 0.0, 0.0), tones, n=8, phase=i, crease=180.0, ramp=ramp)


BOULDER_A = (((-0.1, -0.25, 1.0), 0.80), ((1.0, -0.35, 0.55), 0.84), ((-1.0, -0.2, 0.50), 0.90), ((0.25, 1.0, 0.50), 0.86), ((-0.2, -1.0, 0.42), 0.88),
             ((0.8, 0.85, 0.12), 0.95), ((-0.85, 0.8, 0.18), 0.98), ((0.85, -0.85, 0.10), 0.96), ((-0.8, -0.9, 0.22), 0.94), ((0.55, 0.30, 1.0), 0.94), ((-0.7, 0.35, 0.9), 0.99))
BOULDER_B = (((0.2, 0.15, 1.0), 0.82), ((1.0, 0.25, 0.42), 0.90), ((-1.0, 0.35, 0.60), 0.86), ((0.2, 1.0, 0.45), 0.88), ((0.3, -1.0, 0.55), 0.84),
             ((0.9, 0.75, 0.15), 0.98), ((-0.8, 0.85, 0.15), 0.95), ((0.8, -0.9, 0.25), 0.95), ((-0.85, -0.8, 0.12), 0.94), ((-0.45, -0.5, 1.0), 0.98))


def boulder(pb, size, center, planes, bevel, turn=0.0, tones=ROCK, joints=(), gap=0.012):
    with pb.at((center[0], center[1], 0.0), (0.0, 0.0, turn)):
        pb.cleaved(size, (0.0, 0.0, size[2] * 0.5 - 0.02), planes, tones, bevel=bevel, joints=joints, gap=gap, core=C["stone_dark"])


def build_rock_large(pb):
    # Boulder split in two along a clean joint, night crystals in the cleft, moss and chips at the foot.
    boulder(pb, (0.50, 0.56, 0.54), (-0.135, -0.050), BOULDER_A, 0.010, turn=0.18, joints=(((0.82, -0.30, 0.42), 0.30),), gap=0.009)
    boulder(pb, (0.38, 0.44, 0.38), (0.190, 0.095), BOULDER_B, 0.009, turn=-0.35, joints=(((0.35, -0.75, 0.55), 0.36),), gap=0.007)
    boulder(pb, (0.15, 0.13, 0.11), (-0.020, -0.262), BOULDER_B, 0.007, turn=0.8, tones=(ROCK[0], ROCK[1], ROCK[1]))
    boulder(pb, (0.13, 0.12, 0.09), (-0.310, -0.255), BOULDER_A, 0.006, turn=1.9, tones=(ROCK[0], ROCK[1], ROCK[1]))
    for x, y, z, r, h, tone, lean, phase in (
        (0.098, -0.182, 0.0, 0.050, 0.330, C["violet"], (-0.05, -0.10), 0.35), (0.156, -0.196, 0.0, 0.036, 0.215, C["lavender_leaf_light"], (0.16, -0.24), 0.80),
        (0.050, -0.238, 0.0, 0.032, 0.170, C["violet"], (-0.26, -0.26), 0.10), (0.064, 0.060, 0.260, 0.036, 0.190, C["violet"], (0.05, 0.16), 0.50),
    ):
        pb.shard((x, y, z), r, h, tone, tip=C["star_blue_light"], lean=lean, phase=phase, sink=0.0)
    moss(pb, ((-0.335, 0.050, 0.075, 0.095, 0.050), (-0.110, -0.290, 0.085, 0.055, 0.050), (0.330, -0.050, 0.070, 0.090, 0.045)))


def build_rock_small(pb):
    # One cleaved boulder with a chip lying beside it.
    boulder(pb, (0.33, 0.31, 0.295), (-0.010, 0.012), BOULDER_B, 0.008, turn=0.4, joints=(((0.72, -0.42, 0.55), 0.34),), gap=0.007)
    boulder(pb, (0.12, 0.11, 0.085), (0.135, -0.105), BOULDER_A, 0.006, turn=1.2, tones=(ROCK[0], ROCK[1], ROCK[1]))
    for x, y, r, h, tone, lean, phase in ((0.148, 0.010, 0.029, 0.190, C["violet"], (0.10, 0.0), 0.45), (0.140, 0.062, 0.021, 0.125, C["lavender_leaf_light"], (0.20, 0.34), 1.10), (0.162, -0.036, 0.018, 0.090, C["violet"], (0.30, -0.30), 0.20)):
        pb.shard((x, y, 0.0), r, h, tone, tip=C["star_blue_light"], lean=lean, phase=phase, sink=0.0)
    moss(pb, ((-0.130, -0.085, 0.060, 0.050, 0.036), (0.040, 0.135, 0.060, 0.045, 0.032)))


def build_pebbles(pb):
    # Five water-worn slate pebbles and a pearl chip.
    stones = ((-0.058, -0.028, 0.070, 0.052, 0.050, 0.3, ROCK[1]), (0.072, 0.022, 0.054, 0.042, 0.040, -0.4, C["cream_shadow"]), (-0.012, 0.074, 0.048, 0.044, 0.036, 0.9, ROCK[0]),
              (0.046, -0.076, 0.048, 0.040, 0.030, 1.4, ROCK[2]), (-0.088, 0.062, 0.034, 0.027, 0.024, 0.2, ROCK[1]), (0.108, -0.040, 0.022, 0.018, 0.016, 0.5, ROCK[2]))
    for index, (x, y, rx, ry, h, turn, tone) in enumerate(stones):
        with pb.at((x, y, 0.0), (0.10 * math.sin(index * 2.1), 0.12 * math.cos(index * 1.7), turn)):
            n = 8
            rings = []
            for r, z in ((0.86, -0.18), (1.0, 0.30), (0.86, 0.74), (0.46, 1.0)):
                rings.append([(math.cos(i * TAU / n) * rx * r * (1.0 + 0.08 * math.sin(i * 2.7 + index * 1.3)), math.sin(i * TAU / n) * ry * r * (1.0 + 0.08 * math.cos(i * 1.9 + index)), h * z) for i in range(n)])
            pb.skin(rings, tone, crease=60.0)


# --- Ground plants -------------------------------------------------------------------------------
def blade(leaves, at, azimuth, reach, height, width, t=(0.0, 1.0), droop=0.0, segments=3):
    """Arched grass blade: a folded ribbon with a front and a back sheet. Both sheets take the light from above, so a
    clump shades evenly whichever side faces the camera."""
    c, s = math.cos(azimuth), math.sin(azimuth)
    side = Vector((-s, c, 0.0))
    for back in (False, True):
        start = len(leaves.verts)
        for i in range(segments + 1):
            u = i / segments
            w = width * (0.55 + 1.2 * u - 1.75 * u ** 2.4) * 0.5
            p = Vector((at[0] + c * reach * u ** 1.7, at[1] + s * reach * u ** 1.7, at[2] + height * (u - droop * u ** 3)))
            up = Vector((-c * height * 0.6, -s * height * 0.6, reach + 0.4 * height)).normalized()
            for k in ((0,) if i == segments else (-1, 0, 1)):
                leaves.verts.append(p + side * (w * k) - up * (0.0 if k or i == segments else w * 0.42))
                leaves.normals.append((up + side * (0.5 * k) + (Vector((c, s, 0.6)) if back else Vector())).normalized())
                leaves.ramp.append(lerp(t[0], t[1], u))
                leaves.shade.append(1.0)
        faces = []
        for i in range(segments - 1):
            a, b = start + i * 3, start + i * 3 + 3
            faces += [f for k in (0, 1) for f in ((a + k, a + k + 1, b + k + 1), (a + k, b + k + 1, b + k))]
        a, tip = start + (segments - 1) * 3, start + segments * 3
        faces += [(a, a + 1, tip), (a + 1, a + 2, tip)]
        leaves.polys += [f[::-1] for f in faces] if back else faces


def tuft(pb, blades, tones):
    batch = Leaves(tones)
    for item in blades:
        blade(batch, *item[:5], **item[5])
    batch.flush(pb)


def grass_clump(pb, tones, count, height, reach, width, seed):
    # Blades share a root and fan out: the outer ones lie lower and droop more.
    rng = random.Random(seed)
    groups = {}
    for i in range(count):
        a = i * GOLDEN
        k = i / count
        root = (math.cos(a) * width * 0.55, math.sin(a) * width * 0.55, 0.0)
        groups.setdefault(tones[i % len(tones)], []).append((root, a + rng.uniform(-0.2, 0.2), reach * (0.30 + 0.70 * k), height * (1.0 - 0.52 * k) * rng.uniform(0.92, 1.06), width, {"droop": 0.08 + 0.40 * k}))
    for group, blades in groups.items():
        tuft(pb, blades, group)


def build_grass_tuft(pb):
    grass_clump(pb, (TEAL, SILVER, TEAL, LAVENDER), 18, 0.180, 0.105, 0.030, 81)


def build_grass_small(pb):
    grass_clump(pb, (TEAL, TEAL, SILVER), 13, 0.100, 0.085, 0.020, 82)


def petal(leaves, back, base, along, out, length, width, cup=0.35, t=(0.0, 1.0)):
    """One flower petal as a cupped sheet with its own underside, so it reads from both sides."""
    base, along = Vector(base), Vector(along).normalized()
    out = (Vector(out) - along * Vector(out).dot(along)).normalized()
    side = along.cross(out)
    rows = ((0.0, 0.16, 0.0), (0.42, 0.92, 0.10), (0.78, 0.80, 0.42), (1.0, 0.0, 1.0))
    for batch, flip in ((leaves, False), (back, True)):
        start = len(batch.verts)
        for u, w, rise in rows:
            p = base + along * (length * u) + out * (cup * length * rise)
            edge = side * (width * 0.5 * w)
            bowl = out * (width * 0.10 * w)
            points = [p] if w == 0.0 else [p - edge + bowl, p, p + edge + bowl]
            for k, q in enumerate(points):
                batch.verts.append(q)
                lean = 0.0 if len(points) == 1 else (k - 1) * -0.45
                n = (out + side * lean - along * (cup * rise)).normalized()
                batch.normals.append(-n if flip else n)
                batch.ramp.append(lerp(t[0], t[1], u))
                batch.shade.append(0.90 if flip else 1.0)
        quads = [(0, 1, 4, 3), (1, 2, 5, 4), (3, 4, 7, 6), (4, 5, 8, 7)]
        faces = [q for quad in quads for q in ((quad[0], quad[1], quad[2]), (quad[0], quad[2], quad[3]))] + [(6, 7, 9), (7, 8, 9)]
        # side x along = out, so the grid order already faces the front.
        batch.polys += [tuple(start + v for v in (f[::-1] if flip else f)) for f in faces]


def blossom(pb, center, radius, tilt, petal_tones, heart, petals=5, phase=0.0, cup=0.34, rows=1, width=0.86, core=0.30):
    """Open star flower: cupped petals in one or two whorls around a small domed heart, on a green calyx."""
    turn = Euler((tilt[0], tilt[1], 0.0)).to_matrix()
    origin = Vector(center)
    front, back = Leaves(petal_tones), Leaves(petal_tones)
    for row in range(rows):
        size = radius * (1.0 - 0.30 * row)
        for i in range(petals):
            a = phase + (i + 0.5 * row) * TAU / petals
            d = Vector((math.cos(a), math.sin(a), 0.18 + 0.45 * row))
            up = Vector((-math.cos(a) * 0.3, -math.sin(a) * 0.3, 1.0))
            petal(front, back, origin + turn @ Vector((math.cos(a) * radius * 0.10, math.sin(a) * radius * 0.10, radius * 0.04 * row)), turn @ d, turn @ up, size * 0.92, size * width, cup=cup + 0.1 * row)
    front.flush(pb)
    back.flush(pb)
    with pb.at(matrix=Matrix.LocRotScale(origin, Euler((tilt[0], tilt[1], 0.0)), None)):
        pb.ball(radius * core, (0.0, 0.0, radius * 0.12), heart, scale=(1.0, 1.0, 0.72), n=7, m=4)


def stem(pb, base, top, r0, r1, tones, bow=0.014, n=4, segments=3):
    b, t = Vector(base), Vector(top)
    flat = Vector((t.x - b.x, t.y - b.y, 0.0))
    out = flat.normalized() if flat.length > 1e-5 else Vector((1.0, 0.0, 0.0))
    points = [b.lerp(t, i / segments) + out * (math.sin(math.pi * i / segments) * bow) for i in range(segments + 1)]
    pb.tube(points, [lerp(r0, r1, i / segments) for i in range(segments + 1)], tones, n=n)
    return points[(segments + 1) // 2]


def build_wildflowers(pb, spec, palette):
    """Bouquet of star flowers on curved stems: three open flowers, one half-open, one bud, and a rosette of leaves."""
    seed = spec["seed"]
    rng = random.Random(seed * 101)
    height = spec["dims"][2]
    green = (palette["nature_leaf_dark"], palette["nature_leaf"], palette["nature_leaf_light"])
    petal_tones = (spec["petal_deep"], spec["petal_color"])
    turn = (seed - 1) * 0.68
    plan = (  # angle, distance, height share, radius, petals, whorls
        (2.45, 0.026, 1.00, 0.060, 5, 2), (-0.50, 0.066, 0.80, 0.054, 5, 1), (-2.45, 0.070, 0.60, 0.050, 5, 1), (0.85, 0.078, 0.50, 0.040, 5, 1),
    )
    leaves = Leaves(green)
    for index, (a, d, share, r, petals, rows) in enumerate(plan):
        a += turn + rng.uniform(-0.12, 0.12)
        z = height * share - r * 0.52
        top = Vector((math.cos(a) * d, math.sin(a) * d, z))
        mid = stem(pb, (math.cos(a) * 0.007, math.sin(a) * 0.007, 0.0), top, 0.0062, 0.0042, (green[0], green[1]), n=3, segments=2)
        lean = 0.20 + 0.055 / max(0.3, share) * (0.4 + d * 8.0)
        tilt = (-math.sin(a) * lean, math.cos(a) * lean)
        blossom(pb, top, r, tilt, petal_tones, spec["center_color"], petals=petals, phase=turn + index * 0.92, rows=rows)
        side = a + (1.1 if index % 2 else -1.1)
        leaves.leaf(mid, (math.cos(side), math.sin(side), 0.9), (-math.cos(side), -math.sin(side), 1.0), 0.062, 0.024, t=(0.2, 0.75), curl=0.2, soft=(0, 0, 1), soften=0.4)
    # Closed bud nodding on the last side.
    a = turn - 1.45
    tip = Vector((math.cos(a) * 0.075, math.sin(a) * 0.075, height * 0.42))
    stem(pb, (0.0, 0.0, 0.0), tip, 0.0055, 0.0040, (green[0], green[1]), n=3, segments=2)
    with pb.at(tip, (-math.sin(a) * 0.55, math.cos(a) * 0.55, 0.0)):
        pb.lathe([(0.0, -0.006), (0.013, 0.004), (0.015, 0.016), (0.0, 0.044)], (0.0, 0.0, 0.0), petal_tones, n=6, crease=180.0)
    for i in range(8):
        b = turn + i * TAU / 8 + rng.uniform(-0.2, 0.2)
        size = 0.118 + 0.026 * (i % 2)
        out = Vector((math.cos(b), math.sin(b), 0.0))
        leaves.leaf(out * 0.008, out + Vector((0, 0, 0.62 + 0.35 * (i % 3) * 0.5)), Vector((-out.x * 0.6, -out.y * 0.6, 1.0)), size, 0.036, t=(0.05, 0.62 + 0.18 * (i % 2)), fold=0.35, curl=0.34, soft=(out.x * 0.4, out.y * 0.4, 1.0), soften=0.35)
    leaves.flush(pb)


# --- Lake plants ---------------------------------------------------------------------------------
def build_water_reed(pb):
    # Shore clump: broad arched leaves in two greens and four curved stalks with plump, scaled seed heads. The heads are
    # the only warm spot on the water, so they stay large enough to read at game size.
    moss(pb, ((0.0, 0.0, 0.058, 0.052, 0.018),), tones=(C["teal_dark"], C["nature_leaf_dark"], C["nature_leaf"]))
    grass_clump(pb, ((C["nature_leaf_dark"], C["nature_leaf"], C["silver_leaf"]), (C["nature_leaf_dark"], C["nature_leaf"], C["nature_leaf_light"])), 15, 0.262, 0.112, 0.040, 91)
    gold = (C["pale_gold_dark"], C["pale_gold"], C["pale_gold_light"])
    for x, y, lean, height, size in ((0.006, -0.004, (0.026, -0.020), 0.236, 1.0), (-0.012, 0.008, (-0.050, 0.020), 0.190, 0.90), (0.010, 0.014, (0.040, 0.046), 0.158, 0.80), (-0.006, -0.014, (-0.018, -0.062), 0.150, 0.80)):
        top = Vector((x + lean[0], y + lean[1], height))
        stem(pb, (x, y, 0.005), top, 0.0075, 0.0055, (C["nature_leaf_dark"], C["nature_leaf"]), bow=-0.006, n=4)
        axis = Vector((lean[0], lean[1], height * 0.9)).normalized()
        length = 0.106 * size
        pb.tube([top + axis * (length * t) for t in (-0.02, 0.12, 0.40, 0.72, 1.0)], [r * size for r in (0.005, 0.0150, 0.0175, 0.0115, 0.0015)], gold, n=8)
        plume = Leaves(gold)
        for row in range(4):
            for i in range(5):
                a = i * TAU / 5 + row * 0.63
                out = Vector((math.cos(a), math.sin(a), 0.0))
                at = top + axis * (length * (0.04 + row * 0.19)) + out * (0.010 * size)
                plume.leaf(at, axis + out * (0.50 - row * 0.09), out, 0.040 * size, 0.024 * size, t=(0.25 + row * 0.12, 0.62 + row * 0.12), soft=out + axis * 0.4, soften=0.5, simple=True)
        plume.flush(pb)


def lily_pad(pb, center, radius, notch, seed, lift=0.0):
    # Rolled rim, a real notch and pressed veins.
    n, gap = 22, 0.46
    x, y = center
    rows = ((0.0, 0.006), (0.55, 0.008), (0.90, 0.011), (1.0, 0.021), (0.985, 0.004))
    angles = [notch + gap * 0.5 + (TAU - gap) * i / n for i in range(n + 1)]
    verts, ramp, shade = [], [], []
    for r, z in rows:
        for i, a in enumerate(angles):
            wave = 1.0 + 0.035 * math.sin(5.0 * a + seed)
            vein = 0.0022 * (1 if i % 3 == 0 else -0.6) * (1.0 if 0.3 < r < 0.95 else 0.0)
            verts.append((x + math.cos(a) * radius * r * wave, y + math.sin(a) * radius * r * wave, lift + z + vein + 0.003 * math.sin(2 * a + seed) * r))
            ramp.append((0.72 if i % 3 else 0.35) if 0.3 < r < 0.95 else (0.9 if r >= 0.985 and z > 0.01 else 0.2))
            shade.append(1.0)
    m = n + 1
    polys = [(k * m + i, k * m + i + 1, (k + 1) * m + i + 1, (k + 1) * m + i) for k in range(len(rows) - 1) for i in range(n)]
    # Rows run outwards, so the top of the pad is the reverse of the grid order.
    pb.add(verts, [p[::-1] for p in polys], (C["teal_dark"], C["teal_muted"], C["teal"]), crease=70.0, ramp=ramp, shade=shade, thin=True)


def build_water_flower(pb):
    # Star lotus: three whorls of pointed petals over a ring of stamens, two notched pads and a bud.
    lily_pad(pb, (-0.022, -0.012), 0.118, math.radians(-42), 1.2)
    lily_pad(pb, (0.078, 0.066), 0.062, math.radians(108), 3.4, lift=0.004)
    origin = Vector((-0.022, -0.012, 0.024))
    whorls = ((9, 0.100, 0.036, 0.30, 0.16, (C["lavender_leaf"], C["lavender_leaf_light"])), (8, 0.092, 0.034, 0.78, 0.18, (C["lavender_leaf_light"], C["blossom_white"])), (6, 0.080, 0.030, 1.75, 0.10, (C["blossom_pink"], C["blossom_white"])))
    for row, (count, length, width, rise, cup, tones) in enumerate(whorls):
        front, back = Leaves(tones), Leaves(tones)
        for i in range(count):
            a = (i + 0.5 * (row % 2)) * TAU / count + row * 0.21
            d = Vector((math.cos(a), math.sin(a), rise))
            petal(front, back, origin + Vector((math.cos(a) * 0.012, math.sin(a) * 0.012, 0.004 * row)), d, (-math.cos(a) * rise, -math.sin(a) * rise, 1.0), length, width, cup=cup)
        front.flush(pb)
        back.flush(pb)
    pb.lathe([(0.012, 0.0), (0.017, 0.022), (0.013, 0.032), (0.0, 0.034)], origin, C["gold"], n=8, crease=60.0)
    for i in range(8):
        a = i * TAU / 8
        pb.tube((origin + Vector((math.cos(a) * 0.012, math.sin(a) * 0.012, 0.012)), origin + Vector((math.cos(a) * 0.027, math.sin(a) * 0.027, 0.044))), [0.0028, 0.0044], C["gold_light"], n=3)
    with pb.at((0.092, -0.052, 0.0)):
        stem(pb, (-0.01, 0.006, -0.0), (0.004, 0.0, 0.040), 0.005, 0.004, (C["teal_dark"], C["nature_leaf"]), n=4, segments=2)
        pb.lathe([(0.0, 0.034), (0.013, 0.044), (0.014, 0.056), (0.0, 0.086)], (0.004, 0.0, 0.0), (C["nature_leaf"], C["lavender_leaf_light"], C["blossom_white"]), n=7, crease=180.0)


def build_mushroom(pb):
    # Crystal sprouts (the file keeps its old name): star crystals pushing out of a split slate chip in moss.
    boulder(pb, (0.15, 0.13, 0.060), (-0.020, 0.004), BOULDER_A, 0.007, turn=0.3, tones=(ROCK[0], ROCK[0], ROCK[1]))
    boulder(pb, (0.09, 0.08, 0.042), (0.075, -0.040), BOULDER_B, 0.006, turn=1.1, tones=(ROCK[0], ROCK[0], ROCK[1]))
    for base, radius, height, tone, tip, lean in (
        ((0.0, 0.0, 0.03), 0.026, 0.170, C["lavender_leaf"], C["lavender_leaf_light"], (0.06, -0.08)), ((-0.048, -0.020, 0.02), 0.020, 0.105, C["coral_leaf"], C["coral_leaf_light"], (0.30, -0.42)),
        ((0.050, 0.024, 0.02), 0.021, 0.125, C["silver_leaf"], C["silver_leaf_light"], (-0.28, 0.40)), ((0.016, -0.046, 0.02), 0.015, 0.080, C["lavender_leaf"], C["lavender_leaf_light"], (0.52, 0.10)),
        ((-0.020, 0.046, 0.02), 0.014, 0.070, C["silver_leaf"], C["silver_leaf_light"], (-0.50, -0.16)),
    ):
        pb.shard(base, radius, height, tone, tip=tip, lean=lean, phase=base[0] * 30.0, sink=0.02)
    moss(pb, ((-0.085, -0.050, 0.030, 0.026, 0.018), (0.045, 0.072, 0.034, 0.026, 0.018)))


# --- Plaza light flower --------------------------------------------------------------------------
LF_LEAN_DEG = 15.0  # Stem and bud lean away from the game camera so the bud shows its tulip side, not its mouth.


def light_petal(pb, azimuth, base_z, stations, tones, place):
    """Thick petal: a round back, a folded inner face and a thin rim, one smooth skin."""
    a = math.radians(azimuth)
    out, side = Vector((math.cos(a), math.sin(a), 0.0)), Vector((-math.sin(a), math.cos(a), 0.0))
    rings, ramp = [], []
    z0, z1 = stations[0][0], stations[-1][0]
    for z, r, w in stations:
        c = out * r + Vector((0.0, 0.0, base_z + z))
        fold = w * 0.46
        ring = []
        for u in (-1.0, -0.72, -0.38, 0.0, 0.38, 0.72, 1.0):
            ring.append(c - out * (fold * u * u) + side * (u * w) + out * (0.022 * w))
        for u in (0.6, 0.0, -0.6):
            ring.append(c - out * (fold * u * u + 0.002 + w * 0.12) + side * (u * w * 0.94))
        rings.append([place(p) for p in ring])
        t = (z - z0) / (z1 - z0)
        ramp += [min(1.0, t * 0.92 + 0.10 * abs(u)) for u in (-1.0, -0.72, -0.38, 0.0, 0.38, 0.72, 1.0)] + [min(1.0, t + 0.12)] * 3
    pb.skin(rings, tones, crease=80.0, ramp=ramp)


def light_leaf(pb, azimuth, path, tones):
    a = math.radians(azimuth)
    d, side = Vector((math.cos(a), math.sin(a), 0.0)), Vector((-math.sin(a), math.cos(a), 0.0))
    points = [d * along + Vector((0.0, 0.0, h)) for along, h, _ in path]
    rings, ramp = [], []
    for i, (_along, _h, w) in enumerate(path):
        tangent = (points[min(i + 1, len(points) - 1)] - points[max(i - 1, 0)]).normalized()
        up = side.cross(tangent).normalized()
        up = -up if up.z < 0.0 else up
        c = points[i]
        ring = [c + side * (w * u) + up * (w * (0.34 * u * u - (0.05 if u == 0.0 else 0.0))) for u in (-1.0, -0.55, -0.12, 0.0, 0.12, 0.55, 1.0)]
        ring += [c + side * (w * u) + up * (w * 0.34 * u * u - 0.004 - w * 0.06) for u in (0.55, 0.0, -0.55)]
        rings.append(ring)
        t = i / (len(path) - 1)
        ramp += [0.25 + 0.65 * t + (0.16 if u == 0.0 else 0.0) for u in (-1.0, -0.55, -0.12, 0.0, 0.12, 0.55, 1.0)] + [0.05] * 3
    pb.skin(rings, tones, crease=60.0, ramp=[min(1.0, r) for r in ramp])


def dense(stations, steps=2):
    # Catmull-Rom through the hand-set stations for a rounder outline.
    out = []
    for i in range(len(stations) - 1):
        p0, p1, p2, p3 = stations[max(0, i - 1)], stations[i], stations[i + 1], stations[min(len(stations) - 1, i + 2)]
        for k in range(steps):
            t = k / steps
            out.append(tuple(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3) for a, b, c, d in zip(p0, p1, p2, p3)))
    return out + [stations[-1]]


def build_light_flower(pb):
    """Tulip bud of six pointed petals on a short stem, four sweeping leaves and warm-lit stones. Runtime code reads the
    warm vertex colours as light and expects the bud's heart where it always was; keep the lean and the bud height."""
    lean = Matrix.Rotation(math.radians(-LF_LEAN_DEG), 3, Vector((1.0, 1.0, 0.0)).normalized())

    def place(p):
        return lean @ Vector(p)

    bud_z = 0.11
    pb.tube([place((0.0, 0.0, -0.01)), place((0.004, -0.003, 0.04)), place((0.006, -0.004, 0.08)), place((0.0, 0.0, bud_z + 0.06))], [0.026, 0.021, 0.019, 0.018], C["pale_gold_dark"], n=10)
    for i in range(6):
        a = i * TAU / 6 + 0.3
        tip = place((math.cos(a) * 0.060, math.sin(a) * 0.060, bud_z + 0.012))
        pb.tube([place((math.cos(a) * 0.012, math.sin(a) * 0.012, bud_z - 0.018)), place((math.cos(a) * 0.042, math.sin(a) * 0.042, bud_z - 0.006)), tip], [0.010, 0.011, 0.002], C["pale_gold_dark"], n=5)
    warm = (C["nature_leaf"], C["lf_leaf_warm"], C["lf_leaf_warm_light"])
    light_leaf(pb, 248.0, dense(((0.010, 0.012, 0.012), (0.085, 0.060, 0.062), (0.175, 0.112, 0.078), (0.250, 0.138, 0.056), (0.300, 0.118, 0.004))), warm)
    light_leaf(pb, 22.0, dense(((0.010, 0.012, 0.012), (0.080, 0.054, 0.058), (0.165, 0.100, 0.072), (0.235, 0.124, 0.052), (0.280, 0.106, 0.004))), warm)
    light_leaf(pb, 318.0, dense(((0.010, 0.010, 0.010), (0.060, 0.034, 0.036), (0.120, 0.052, 0.042), (0.175, 0.040, 0.003))), warm)
    light_leaf(pb, 135.0, dense(((0.010, 0.010, 0.010), (0.065, 0.044, 0.038), (0.130, 0.070, 0.044), (0.190, 0.060, 0.003))), warm)
    inner = dense(((0.000, 0.020, 0.020), (0.060, 0.076, 0.059), (0.125, 0.105, 0.077), (0.185, 0.113, 0.074), (0.240, 0.101, 0.059), (0.283, 0.078, 0.042), (0.317, 0.056, 0.022), (0.345, 0.052, 0.003)))
    for az in (15.0, 135.0, 255.0):
        light_petal(pb, az, bud_z, inner, (C["amber"], C["gold"], C["gold_light"]), place)
    outer = dense(((0.000, 0.022, 0.018), (0.030, 0.096, 0.056), (0.070, 0.138, 0.084), (0.130, 0.159, 0.099), (0.183, 0.160, 0.088), (0.232, 0.158, 0.061), (0.270, 0.175, 0.032), (0.293, 0.212, 0.003)))
    for az in (-45.0, 75.0, 195.0):
        light_petal(pb, az, bud_z, outer, (C["amber_dark"], C["amber"], C["gold"]), place)
    for i in range(7):
        a = i * TAU / 7
        pb.tube([place((math.cos(a) * 0.012, math.sin(a) * 0.012, bud_z + 0.05)), place((math.cos(a) * 0.030, math.sin(a) * 0.030, bud_z + 0.23))], [0.005, 0.004], C["gold_light"], n=4)
        pb.ball(0.011, place((math.cos(a) * 0.031, math.sin(a) * 0.031, bud_z + 0.24)), C["gold_light"], n=5, m=4)
    for x, y, size, planes, turn, lit in ((0.165, -0.145, (0.13, 0.11, 0.075), BOULDER_A, 0.3, C["pale_gold_dark"]), (-0.215, 0.120, (0.11, 0.09, 0.060), BOULDER_B, 1.1, C["bronze_light"]),
                                          (-0.045, -0.205, (0.08, 0.07, 0.045), BOULDER_B, 2.3, C["pale_gold_dark"]), (0.080, 0.215, (0.09, 0.07, 0.045), BOULDER_A, 0.9, C["bronze_light"])):
        boulder(pb, size, (x, y), planes, 0.007, turn=turn, tones=(C["nature_stone_dark"], C["nature_stone_dark"], lit))
    moss(pb, ((0.240, 0.045, 0.054, 0.042, 0.022), (-0.125, -0.070, 0.050, 0.042, 0.020), (-0.020, 0.130, 0.048, 0.040, 0.018)))


# --- Planter -------------------------------------------------------------------------------------
def planter_flowers(pb, spots, ground):
    """Blossoms, buds and leaf rosettes for a stone planter. spots: (x, y, height, radius, tones, heart)."""
    rng = random.Random(95)
    leaves = Leaves(TEAL)
    silver = Leaves(SILVER)
    for index, (x, y, z, r, tones, heart) in enumerate(spots):
        a = rng.uniform(0.0, TAU)
        root = (x * 0.86, y * 0.86, ground)
        mid = stem(pb, root, (x, y, z), 0.0070, 0.0048, (C["nature_leaf_dark"], C["nature_leaf"]), bow=0.010, n=4, segments=2)
        blossom(pb, (x, y, z), r, (-y * 1.6 + 0.12, x * 1.0), tones, heart, phase=a, rows=2 if r > 0.055 else 1)
        for side in (0.9, -1.3):
            b = a + side
            leaves.leaf(mid, (math.cos(b), math.sin(b), 0.6), (0, 0, 1), 0.060, 0.026, t=(0.25, 0.85), curl=0.2, soft=(0, 0, 1), soften=0.4)
        for i in range(5):
            b = a + i * TAU / 5
            batch = silver if (index + i) % 3 == 0 else leaves
            batch.leaf((root[0], root[1], ground), (math.cos(b), math.sin(b), 0.75), (-math.cos(b) * 0.5, -math.sin(b) * 0.5, 1.0), rng.uniform(0.075, 0.105), 0.034, t=(0.05, 0.8), fold=0.3, curl=0.35, soft=(0, 0, 1), soften=0.4)
    leaves.flush(pb)
    silver.flush(pb)
