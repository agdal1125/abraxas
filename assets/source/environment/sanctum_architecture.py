# -*- coding: utf-8 -*-
"""The six houses of the Astral Sanctum. Footprints, openings and roof heights follow the contract in ASSET_SPECS;
the village adds drums, fires and clock hands over them at fixed heights, so rooflines stay where they are.
"""
import math
import random

from mathutils import Vector

from sanctum_kit import PALETTE as C, TAU, crescent, lerp, ngon, rect, star
from sanctum_masonry import (
    DARK_STONE, PEARL, SHADOW_PEARL, STONE, arched_door, arched_window, balustrade, bezel, column, cone_surface, constellation, cornice, courses, crystal_cluster,
    dome_shell, dome_surface, face, facet_surface, finial, jambs, lantern, meridian, paving, plate, quoins, rose_window, scale_roof, sill_stone, steps, voussoirs,
)

EAST, WEST, NORTH, SOUTH = math.pi * 0.5, -math.pi * 0.5, math.pi, 0.0
STEP_TONES = (C["stone_light"], C["cream_shadow"], C["cream_warm"])
SLATE = (C["cream_shadow"], C["nature_stone_light"])


def coursed(tones):
    """One tone per course with a few strays. Tones drawn at random read as stains on a slope that hides its tile edges."""
    return lambda row, i: tones[(row + ((i * 5 + row * 3) % 7 == 0)) % len(tones)]


def skirt_roof(pb, x, y, z0, z1, inner, rows, counts, tones, center=(0.0, 0.0), ridge=None, lift=0.008):
    """Low hipped ring of shingles from an x-by-y eave up to an inner rectangle that something else covers."""
    cx, cy = center
    ix, iy = inner
    low = [(cx - x, cy - y, z0), (cx + x, cy - y, z0), (cx + x, cy + y, z0), (cx - x, cy + y, z0)]
    high = [(cx - ix, cy - iy, z1), (cx + ix, cy - iy, z1), (cx + ix, cy + iy, z1), (cx - ix, cy + iy, z1)]
    pb.skin([[(px, py, pz - 0.004) for px, py, pz in low], [(px, py, pz - 0.004) for px, py, pz in high]], C["stone_dark"], crease=20.0)
    for i in range(4):
        j = (i + 1) % 4
        n = counts[i % 2]
        scale_roof(pb, facet_surface((low[i], low[j]), (high[i], high[j])), rows, lambda row, n=n, i=i: max(1, round(n * lerp(1.0, (ix, iy)[i % 2] / (x, y)[i % 2], row / rows))), tones, closed=False, lift=lift, thick=0.012, seed=31 + i, tone_at=coursed(tones))
        if ridge:
            pb.tube([Vector(low[i]) + Vector((0, 0, 0.010)), Vector(high[i]) + Vector((0, 0, 0.012))], 0.015, ridge, n=6)


# --- Lantern shrine ------------------------------------------------------------------------------
def build_entrance_house(pb):
    # Plinth: two stepped courses open in the middle for the stair, then a moulded floor slab.
    courses(pb, rect(0.70, 0.60), 0.13, (0.0, 0.07), 0.24, STONE, seed=1, openings=((0, 0.465, 0.935, 0.0, 0.2),))
    courses(pb, rect(0.64, 0.54), 0.12, (0.066, 0.135), 0.23, (C["stone_light"], C["cream_shadow"], C["stone_light"]), seed=2, openings=((0, 0.405, 0.875, 0.0, 0.2),))
    pb.box((1.08, 0.88, 0.13), (0.0, 0.02, 0.066), C["stone_dark"], bevel=0.0)
    pb.moulding(rect(0.565, 0.485), [(0.0, 0.13), (0.015, 0.13), (0.022, 0.142), (0.022, 0.166), (0.0, 0.180)], C["cream_warm"])
    steps(pb, 0.41, -0.60, -0.40, 0.0, 0.182, 3, STEP_TONES)
    for sx in (-1, 1):
        pb.box((0.070, 0.180, 0.158), (sx * 0.240, -0.510, 0.079), C["stone"], bevel=0.008)
        pb.box((0.086, 0.196, 0.022), (sx * 0.240, -0.510, 0.168), C["shell_gold"], bevel=0.007)

    # Porcelain ashlar walls around a dark core, with a real recess for the door.
    pb.box((0.84, 0.68, 0.52), (0.0, 0.0, 0.43), C["ink"], bevel=0.0)
    courses(pb, rect(0.51, 0.43), 0.090, (0.178, 0.282, 0.386, 0.490, 0.592, 0.690), 0.260, PEARL, seed=3, openings=((0, 0.33, 0.69, 0.17, 0.592),), jitter=0.07, bevel=0.006)
    pb.moulding(rect(0.512, 0.432), [(0.0, 0.178), (0.022, 0.178), (0.022, 0.205), (0.006, 0.222)], C["cream_shadow"], caps=(False, False))
    for sx in (-1, 1):
        for sy in (-1, 1):
            quoins(pb, sx * 0.51, sy * 0.43, 0.180, 0.650, 6, sx, sy, 0.150, 0.100, 0.026, (C["stone"], C["stone_light"]), seed=4)
            pb.box((0.145, 0.145, 0.034), (sx * 0.476, sy * 0.396, 0.668), C["shell_gold"], bevel=0.008)
    with face(pb, (0.0, -0.43, 0.180)):
        arched_door(pb, 0.350, 0.405, C["ink"], C["indigo"], C["bronze"], d=-0.070, jewel=C["star_blue_light"])
        jambs(pb, 0.340, 0.232, 0.042, -0.085, 0.022, 4, (C["stone_light"], C["cream_shadow"]))
        voussoirs(pb, 0.340, 0.232, 0.062, -0.085, 0.024, 9, (C["cream_warm"], C["stone_light"]), key=C["shell_gold"])

    # Barrel canopy with its own shingles, carried by two fluted columns on the stair cheeks.
    for sx in (-1, 1):
        column(pb, sx * 0.240, -0.535, 0.178, 0.342, 0.027, flutes=7)
        pb.box((0.056, 0.170, 0.034), (sx * 0.240, -0.490, 0.532), C["stone_light"], bevel=0.007)
    pb.arc((0.0, -0.500, 0.545), 0.246, 0.030, 0.170, 0.0, math.pi, C["stone_dark"], n=14, squash=0.76)
    for sx in (-1, 1):
        def barrel(u, v, sx=sx):
            a = lerp(0.02, 0.47 * math.pi, v)
            p = Vector((sx * math.cos(a) * 0.266, lerp(-0.590, -0.415, u), 0.545 + math.sin(a) * 0.205))
            return p, Vector((sx * math.cos(a), 0.0, math.sin(a)))
        scale_roof(pb, barrel, 5, 3, (C["stone_light"], C["cream_shadow"], C["violet_muted"]), closed=False, seed=5, lift=0.006, thick=0.010)
    pb.arc((0.0, -0.594, 0.545), 0.262, 0.034, 0.022, 0.0, math.pi, C["shell_gold"], n=16, squash=0.77)
    pb.tube([(0.0, -0.600, 0.755), (0.0, -0.425, 0.755)], 0.014, C["shell_gold"], n=8)
    with face(pb, (0.0, -0.606, 0.752)):
        plate(pb, star(4, 0.052, 0.020), 0.0, 0.016, C["gold_light"], bevel=0.006)

    for sx in (-1, 1):
        pb.box((0.090, 0.090, 0.040), (sx * 0.420, -0.505, 0.155), C["stone_dark"], bevel=0.008)
        pb.lathe([(0.032, 0.0), (0.022, 0.025), (0.018, 0.130), (0.026, 0.150), (0.036, 0.162)], (sx * 0.420, -0.505, 0.172), C["stone"], n=10, crease=50.0)
        lantern(pb, (sx * 0.420, -0.505, 0.330), 0.115, glass=C["star_blue"])

    for yaw, x in ((EAST, 0.51), (WEST, -0.51)):
        with face(pb, (x, 0.02, 0.440), yaw):
            rose_window(pb, 0.118, (C["ink"], C["star_blue_light"]), sill=C["stone"])
    with face(pb, (0.0, 0.43, 0.270), NORTH):
        arched_window(pb, 0.20, 0.32, (C["star_blue"], C["star_blue_light"]))

    # Cornice, constellation drum, scaled porcelain dome and the crystal spire.
    cornice(pb, rect(0.515, 0.435), 0.688, 0.066, 0.092, C["cream_warm"], gold=C["shell_gold"], dentils=0.068, dentil_tone=C["cream_shadow"])
    skirt_roof(pb, 0.604, 0.524, 0.764, 0.800, (0.390, 0.320), 3, (12, 10), SLATE, ridge=C["shell_gold"])
    pb.cyl(0.525, 0.520, 0.120, (0.0, 0.0, 0.838), C["indigo"], n=40, sxy=(1.0, 0.829), bevel=0.0)
    for z, r in ((0.786, 0.540), (0.892, 0.536)):
        pb.ring(r, 0.030, 0.022, (0.0, 0.0, z), C["shell_gold"], n=40, sxy=(1.0, 0.829))
    for i in range(16):
        a = i * TAU / 16
        x, y = math.cos(a) * 0.524, math.sin(a) * 0.434
        with face(pb, (x, y, 0.839), math.atan2(math.sin(a) / 0.435, math.cos(a) / 0.525) + math.pi * 0.5):
            if i % 2:
                pb.box((0.024, 0.024, 0.090), (0.0, -0.006, 0.0), C["cream_shadow"], bevel=0.005)
            else:
                plate(pb, star(4, 0.040, 0.015), -0.004, 0.012, C["gold"], bevel=0.005)
    dome_shell(pb, (0.0, 0.0, 0.900), 0.505, 0.418, 0.208, C["cream_shadow"], n=32, m=6)
    surface = dome_surface((0.0, 0.0, 0.900), 0.512, 0.425, 0.214)
    scale_roof(pb, surface, 6, lambda row: (32, 32, 28, 24, 20, 14)[row], PEARL + (C["cream_shadow"],), v=(0.0, 0.80), seed=6, lift=0.007, thick=0.010, jitter=0.07)
    for i in range(8):
        meridian(pb, (0.0, 0.0, 0.900), 0.512, 0.425, 0.214, i * TAU / 8 + TAU / 16, 0.011, C["shell_gold"], end=1.28, lift=0.014)
    pb.lathe([(0.182, 1.082), (0.188, 1.100), (0.170, 1.116), (0.146, 1.122), (0.150, 1.142), (0.126, 1.160), (0.0, 1.164)], (0.0, 0.0, 0.0), C["bronze"], n=20, crease=40.0)
    pb.ring(0.140, 0.022, 0.020, (0.0, 0.0, 1.156), C["gold"], n=20)
    crystal_cluster(pb, (0.0, 0.0, 1.150), 0.250, C["star_blue"], C["star_blue_light"], count=5, seed=7)


# --- Starlight Court -----------------------------------------------------------------------------
def build_plaza_hall(pb):
    courses(pb, rect(0.90, 0.75), 0.16, (0.0, 0.072), 0.24, STONE, seed=11, openings=((0, 0.590, 1.210, 0.0, 0.3),))
    courses(pb, rect(0.835, 0.685), 0.14, (0.068, 0.132), 0.28, (C["stone_light"], C["cream_shadow"], C["stone_light"]), seed=12, openings=((0, 0.525, 1.145, 0.0, 0.3),))
    pb.box((1.44, 1.14, 0.126), (0.0, 0.02, 0.064), C["stone_dark"], bevel=0.0)
    pb.moulding(rect(0.775, 0.625, at=(0.0, 0.012)), [(0.0, 0.128), (0.012, 0.128), (0.022, 0.140), (0.022, 0.168), (0.006, 0.180)], C["shell_gold"])
    paving(pb, -0.775, 0.775, -0.610, 0.635, 0.190, 0.020, 9, 8, SHADOW_PEARL, seed=13, skip=lambda x, y: abs(x) < 0.50 and -0.24 < y < 0.42)
    steps(pb, 0.540, -0.75, -0.545, 0.0, 0.188, 3, STEP_TONES)
    for sx in (-1, 1):
        pb.box((0.076, 0.200, 0.170), (sx * 0.312, -0.640, 0.085), C["stone"], bevel=0.009)
        pb.box((0.094, 0.216, 0.024), (sx * 0.312, -0.640, 0.180), C["shell_gold"], bevel=0.008)

    # Indigo cella behind the porch: panelled enamel between gilt pilasters.
    pb.box((1.16, 0.86, 0.62), (0.0, 0.09, 0.495), C["indigo"], bevel=0.0, cuts=(4, 3, 3))
    body = rect(0.58, 0.43, at=(0.0, 0.09))
    pb.moulding(body, [(0.0, 0.188), (0.028, 0.188), (0.028, 0.220), (0.008, 0.240), (0.0, 0.245)], C["stone_dark"], caps=(False, False))
    pb.moulding(body, [(0.0, 0.735), (0.016, 0.745), (0.016, 0.765), (0.030, 0.780), (0.030, 0.800)], C["indigo_light"], caps=(False, False))
    for x, y in ((-0.58, -0.34), (0.58, -0.34), (-0.58, 0.52), (0.58, 0.52), (-0.30, -0.34), (0.30, -0.34), (-0.58, 0.10), (0.58, 0.10)):
        pb.box((0.056, 0.056, 0.500), (x, y, 0.490), C["indigo_light"], bevel=0.007)
        pb.box((0.070, 0.070, 0.022), (x, y, 0.730), C["shell_gold"], bevel=0.005)
        pb.box((0.070, 0.070, 0.022), (x, y, 0.256), C["shell_gold"], bevel=0.005)
    with face(pb, (0.0, -0.34, 0.190)):
        arched_door(pb, 0.360, 0.490, C["bronze_dark"], C["gold"], C["bronze"], d=0.012, jewel=C["gold_light"])
        jambs(pb, 0.360, 0.310, 0.040, 0.0, 0.052, 5, (C["bronze"], C["bronze_dark"]))
        voussoirs(pb, 0.360, 0.310, 0.050, 0.0, 0.052, 9, (C["bronze"], C["bronze_dark"]), key=C["shell_gold"])
        for sx in (-1, 1):
            with pb.at((sx * 0.435, -0.004, 0.0)):
                for z, s in ((0.385, 0.062), (0.185, 0.050)):
                    plate(pb, [(x, y + z) for x, y in star(4, s, s * 0.38)], 0.0, 0.016, C["gold"], bevel=0.006)
                plate(pb, rect(0.006, 0.050, at=(0.0, 0.282)), 0.0, 0.010, C["gold_light"], bevel=0.003)
    for yaw, x in ((EAST, 0.58), (WEST, -0.58)):
        for y in (-0.115, 0.305):
            with face(pb, (x, y, 0.300), yaw):
                arched_window(pb, 0.170, 0.360, (C["violet_muted"], C["violet"]), frame=C["stone_light"], frame2=C["cream_shadow"], sill=C["shell_gold"], proud=0.040)
    for x in (-0.30, 0.30):
        with face(pb, (x, 0.52, 0.300), NORTH):
            arched_window(pb, 0.190, 0.360, (C["violet_muted"], C["violet"]), frame=C["stone_light"], frame2=C["cream_shadow"], sill=C["shell_gold"], proud=0.040)

    for x in (-0.735, -0.355, 0.355, 0.735):
        column(pb, x, -0.585, 0.188, 0.610, 0.058)
    for x in (-0.735, 0.735):
        for y in (-0.200, 0.190, 0.575):
            column(pb, x, y, 0.188, 0.610, 0.058)
    for x in (-0.250, 0.250):
        column(pb, x, 0.575, 0.188, 0.610, 0.058)

    # Architrave, dentilled cornice, a shingled skirt and the front gable.
    pb.moulding(rect(0.800, 0.650), [(-0.10, 0.796), (0.0, 0.796), (0.0, 0.822), (0.012, 0.826), (0.012, 0.850)], C["cream_warm"])
    cornice(pb, rect(0.815, 0.665), 0.846, 0.056, 0.080, C["cream_shadow"], gold=C["shell_gold"], dentils=0.086, dentil_tone=C["cream"])
    skirt_roof(pb, 0.885, 0.735, 0.914, 0.990, (0.560, 0.430), 5, (17, 14), SLATE, ridge=C["shell_gold"])
    gable_front, half, rise, base = -0.742, 0.590, 0.215, 0.912
    with face(pb, (0.0, gable_front + 0.030, base)):
        plate(pb, [(-half, 0.0), (half, 0.0), (0.0, rise)], -0.10, 0.0, C["indigo"], bevel=0.0)
        with pb.at((0.0, 0.0, rise * 0.40), (math.pi * 0.5, 0.0, 0.0)):
            pb.ring(0.062, 0.018, 0.018, (0.0, 0.0, 0.008), C["gold"], n=20)
            pb.ball(0.022, (0.0, 0.0, 0.010), C["gold_light"], n=10, m=6)
            for sx in (-1, 1):
                for k, s in ((0.155, 0.032), (0.285, 0.022)):
                    pb.prism(star(4, s, s * 0.4, at=(sx * k, -0.030)), 0.0, 0.012, C["gold"], bevel=0.004)
    for sx in (-1, 1):
        a = Vector((sx * (half + 0.030), 0.0, base - 0.002))
        b = Vector((0.0, 0.0, base + rise + 0.022))
        slope = math.atan2(b.z - a.z, half + 0.030)
        mid = (a + b) * 0.5
        length = (b - a).length
        pb.box((length, 0.200, 0.030), (mid.x, gable_front + 0.092, mid.z), C["cream"], rot=(0.0, sx * slope, 0.0), bevel=0.006, cuts=(4, 1, 1))
        pb.box((length, 0.026, 0.044), (mid.x, gable_front + 0.004, mid.z + 0.004), C["shell_gold"], rot=(0.0, sx * slope, 0.0), bevel=0.008)
        surface = facet_surface(((a.x, gable_front + 0.012, a.z + 0.020), (a.x, gable_front + 0.215, a.z + 0.020)), ((0.0, gable_front + 0.012, b.z + 0.018), (0.0, gable_front + 0.215, b.z + 0.018)))
        scale_roof(pb, surface, 8, 3, SLATE, closed=False, seed=14, lift=0.007, thick=0.010, tone_at=coursed(SLATE))
    pb.box((1.24, 0.040, 0.026), (0.0, gable_front + 0.020, base + 0.004), C["shell_gold"], bevel=0.007)
    pb.tube([(0.0, gable_front - 0.006, base + rise + 0.036), (0.0, gable_front + 0.220, base + rise + 0.036)], 0.016, C["shell_gold"], n=8)
    with face(pb, (0.0, gable_front - 0.006, base + rise + 0.040)):
        plate(pb, star(4, 0.056, 0.022), 0.0, 0.018, C["gold_light"], bevel=0.007)

    # The indigo star disc: a moulded rim, two enamel fields and the raised constellation.
    cy, sq = 0.060, 0.82
    pb.lathe([(0.640, 0.940), (0.700, 0.975), (0.700, 0.995), (0.760, 1.018), (0.775, 1.030)], (0.0, cy, 0.0), C["cream_warm"], n=48, sxy=(1.0, sq), crease=34.0)
    pb.lathe([(0.765, 1.026), (0.785, 1.040), (0.785, 1.072), (0.770, 1.086), (0.735, 1.092)], (0.0, cy, 0.0), C["shell_gold"], n=48, sxy=(1.0, sq), crease=40.0, caps=(False, False))
    pb.lathe([(0.738, 1.060), (0.738, 1.086), (0.560, 1.090), (0.552, 1.082), (0.546, 1.090), (0.0, 1.096)], (0.0, cy, 0.0), (C["indigo"], C["indigo"], C["indigo_light"]), n=48, sxy=(1.0, sq), crease=24.0, ramp=[0.0] * 48 + [0.2] * 48 + [0.35] * 48 + [0.0] * 48 + [0.45] * 48 + [0.8])
    for i in range(24):
        a = (i + 0.5) * TAU / 24
        x, y = math.cos(a) * 0.650, math.sin(a) * 0.650 * sq + cy
        pb.box((0.150 if i % 2 else 0.060, 0.008, 0.008), (x, y, 1.091), C["indigo_light"], rot=(0.0, 0.0, math.atan2(math.sin(a) * sq, math.cos(a))), bevel=0.0)
    stars = [(-0.50, -0.13 + cy), (-0.28, 0.24 + cy), (-0.32, -0.32 + cy), (0.08, -0.36 + cy), (0.37, -0.18 + cy), (0.48, 0.13 + cy), (0.25, 0.33 + cy)]
    constellation(pb, stars, [(i, i + 1) for i in range(6)], 1.091, width=0.018, height=0.013, size=0.058, sizes=(0.9, 1.15, 0.85, 1.2, 0.9, 1.15, 0.85))

    # Roof lantern: eight little columns around a lit core, a ribbed cupola and a turned finial.
    pb.lathe([(0.240, 1.088), (0.246, 1.104), (0.226, 1.122), (0.205, 1.130), (0.208, 1.146), (0.192, 1.160), (0.0, 1.162)], (0.0, cy, 0.0), C["bronze"], n=24, crease=36.0)
    pb.cyl(0.128, 0.128, 0.200, (0.0, cy, 1.260), C["amber_light"], n=16, bevel=0.0)
    for i in range(8):
        a = i * TAU / 8 + TAU / 16
        x, y = math.cos(a) * 0.166, cy + math.sin(a) * 0.166
        pb.lathe([(0.026, 0.0), (0.026, 0.014), (0.017, 0.026), (0.015, 0.160), (0.026, 0.182), (0.026, 0.196)], (x, y, 1.160), C["bronze_light"], n=8, crease=45.0, caps=(False, False))
        b = a + TAU / 16
        pb.box((0.012, 0.012, 0.190), (math.cos(b) * 0.128, cy + math.sin(b) * 0.128, 1.256), C["bronze_dark"], rot=(0.0, 0.0, b), bevel=0.0)
    pb.lathe([(0.180, 1.352), (0.214, 1.362), (0.222, 1.376), (0.222, 1.392), (0.204, 1.402), (0.0, 1.404)], (0.0, cy, 0.0), C["bronze"], n=24, crease=36.0)
    dome_shell(pb, (0.0, cy, 1.400), 0.196, 0.196, 0.128, (C["indigo"], C["indigo_light"]), n=32, m=6, gores=8, bulge=0.05)
    for i in range(8):
        meridian(pb, (0.0, cy, 1.400), 0.196, 0.196, 0.128, i * TAU / 8, 0.0075, C["shell_gold"], lift=0.001, n=7)
    finial(pb, (0.0, cy, 1.520), 0.040, 0.082, metal=C["bronze"], gold=C["gold_light"])


# --- Hearth pavilion -----------------------------------------------------------------------------
def billows(pb, lobes, r0, amp, z, height, squash, tones, seed, fine=7, rows=8):
    """Ring of cumulus lobes of uneven width around the z axis: r0 is the valley radius, amp the depth of a lobe."""
    rng = random.Random(seed * 53)
    widths = [rng.uniform(0.72, 1.28) for _ in range(lobes)]
    total, start, around = sum(widths), rng.uniform(0.0, TAU), []
    for width in widths:
        span = width / total * TAU
        for i in range(fine):
            s = -1.0 + 2.0 * i / fine
            around.append((start + span * (s + 1.0) * 0.5, (1.0 - s * s) ** 0.5, 0.62 + 0.38 * width))
        start += span
    rings = []
    for row in range(rows + 1):
        # Section of a lobe, from under the eaves around the front to the crown.
        turn = lerp(math.radians(-80.0), math.radians(125.0), row / rows)
        rings.append([(math.cos(a) * (r0 + amp * (0.34 + 0.66 * full * size) * math.cos(turn)), math.sin(a) * (r0 + amp * (0.34 + 0.66 * full * size) * math.cos(turn)) * squash, z + height * 0.5 * (0.45 + 0.55 * full * size) * math.sin(turn) + height * 0.16 * full) for a, full, size in around])
    pb.skin(rings, tones, crease=58.0, caps=(False, False))


def loaf(pb, at, size, yaw, tones=(C["amber_dark"], C["amber"], C["amber_light"]), cuts=3):
    # Oval loaf with scored crust.
    length, width, height = size
    with pb.at(at, (0.0, 0.0, yaw)):
        pb.ball(1.0, (0.0, 0.0, height * 0.42), tones, scale=(length * 0.5, width * 0.5, height * 0.58), n=12, m=7)
        for i in range(cuts):
            x = (i - (cuts - 1) * 0.5) * length * 0.26
            top = height * 0.42 + height * 0.58 * math.sqrt(max(0.0, 1.0 - (x / (length * 0.5)) ** 2))
            pb.tube([(x - width * 0.10, -width * 0.26, top - height * 0.12), (x, 0.0, top + 0.002), (x + width * 0.10, width * 0.26, top - height * 0.12)], [0.002, height * 0.075, 0.002], tones[2], n=5)


def jar(pb, at, radius, height, body, lid, knob):
    r, h = radius, height
    pb.lathe([(r * 0.70, 0.0), (r * 0.98, h * 0.22), (r, h * 0.48), (r * 0.78, h * 0.74), (r * 0.84, h * 0.80)], at, body, n=14, crease=60.0)
    x, y, z = at
    pb.lathe([(r * 0.92, h * 0.78), (r * 0.96, h * 0.86), (r * 0.52, h * 0.96), (0.0, h)], (x, y, z), lid, n=14, crease=45.0)
    pb.ball(r * 0.24, (x, y, z + h * 1.06), knob, n=8, m=5)


def flame(pb, at, radius, height, tone, lean=0.0):
    x, y, z = at
    points = [(0.0, 0.0), (0.80, 0.10), (1.0, 0.26), (0.72, 0.52), (0.30, 0.80), (0.0, 1.0)]
    n = 8
    rings = [[(x + math.cos(i * TAU / n) * r * radius + lean * t * t * height, y + math.sin(i * TAU / n) * r * radius * 0.55, z + t * height) for i in range(n)] for r, t in points]
    pb.skin(rings, tone, crease=70.0)


def build_bakery(pb):
    turn = math.pi / 8

    def octagon(rx, ry):
        return ngon(8, rx, ry, phase=turn)

    courses(pb, rect(0.80, 0.70), 0.15, (0.0, 0.104), 0.24, STONE, seed=21)
    pb.box((1.36, 1.16, 0.09), (0.0, 0.0, 0.045), C["stone_dark"], bevel=0.0)
    paving(pb, -0.665, 0.665, -0.565, 0.565, 0.104, 0.022, 7, 6, (C["stone_light"], C["stone"], C["stone_light"]), seed=22, skip=lambda x, y: abs(x) < 0.42 and abs(y) < 0.38)
    pb.moulding(octagon(0.700, 0.610), [(0.0, 0.100), (0.012, 0.104), (0.012, 0.142), (-0.010, 0.160)], C["stone_light"])

    # Coursed octagon with bronze skirt and corner pilasters; the hearth is a real recess in the front wall.
    pb.prism(octagon(0.560, 0.475), 0.150, 0.690, C["ink"])
    front = 0.5 * 0.67 * 2 * math.sin(turn)
    hearth = ((5, front - 0.165, front + 0.165, 0.150, 0.575),)
    courses(pb, octagon(0.665, 0.580), 0.110, (0.158, 0.232), 0.26, (C["bronze"], C["bronze_dark"], C["bronze"]), seed=23, openings=hearth)
    courses(pb, octagon(0.645, 0.562), 0.095, (0.230, 0.345, 0.460, 0.575, 0.660), 0.250, (C["cream_warm"], C["cream_warm"], C["cream_shadow"], C["cream"]), seed=24, openings=((5, 0.247 - 0.165, 0.247 + 0.165, 0.150, 0.575),), jitter=0.08, bevel=0.006)
    for i in range(8):
        a = turn + i * TAU / 8
        x, y = math.cos(a) * 0.640, math.sin(a) * 0.556
        for z, h, w, tone in ((0.186, 0.060, 0.092, C["bronze_dark"]), (0.420, 0.420, 0.066, C["cream_shadow"]), (0.644, 0.036, 0.090, C["bronze"])):
            pb.box((w, w, h), (x, y, z), tone, rot=(0.0, 0.0, a), bevel=0.007)
        pb.box((0.008, 0.030, 0.300), (x + math.cos(a) * 0.033, y + math.sin(a) * 0.033, 0.420), C["bronze_light"], rot=(0.0, 0.0, a), bevel=0.003)
    cornice(pb, octagon(0.655, 0.570), 0.646, 0.050, 0.050, C["bronze_light"], dentils=0.080, dentil_tone=C["bronze"])

    with face(pb, (0.0, -0.518, 0.160)):
        plate(pb, [(x, z) for x, z in _arch(0.330, 0.400)], -0.078, -0.070, C["amber_dark"], bevel=0.0)
        plate(pb, [(x, z) for x, z in _arch(0.230, 0.285)], -0.072, -0.062, C["amber"], bevel=0.0)
        for sx in (-1, 1):
            pb.box((0.020, 0.115, 0.250), (sx * 0.158, 0.018, 0.125), C["bronze_dark"], bevel=0.0)
        jambs(pb, 0.330, 0.236, 0.052, -0.070, 0.055, 5, (C["bronze_dark"], C["bronze"]))
        voussoirs(pb, 0.330, 0.236, 0.066, -0.070, 0.055, 9, (C["bronze"], C["bronze_dark"]), key=C["bronze_light"])
        # Logs behind an iron grate with the hearth fire above them.
        for x0, z, tone in ((-0.090, 0.030, C["wood_dark"]), (-0.075, 0.064, C["nature_wood"])):
            pb.tube([(x0, 0.020, z), (-x0, 0.028, z + 0.010)], 0.020, tone, n=8)
        for x, h, r, tone, lean in ((-0.066, 0.130, 0.036, C["amber"], -0.10), (0.070, 0.120, 0.034, C["amber"], 0.12), (0.0, 0.180, 0.046, C["amber_light"], 0.03), (0.006, 0.108, 0.026, C["gold_light"], -0.02)):
            flame(pb, (x, 0.022 if h > 0.11 else -0.004, 0.066), r, h, tone, lean)
        for i in range(7):
            pb.tube([(-0.126 + i * 0.042, -0.032, 0.012), (-0.126 + i * 0.042, -0.032, 0.080)], 0.0065, C["bronze_dark"], n=5)
        for z in (0.022, 0.078):
            pb.tube([(-0.150, -0.032, z), (0.150, -0.032, z)], 0.0075, C["bronze_dark"], n=5)
    pb.box((0.520, 0.170, 0.050), (0.0, -0.600, 0.128), C["stone_light"], bevel=0.012, cuts=(3, 1, 1))
    pb.box((0.470, 0.100, 0.018), (0.0, -0.590, 0.158), C["bronze_dark"], bevel=0.005)

    # Craft shelf with loaves and seed jars on the diagonal the camera sees, a smaller stand on the other one.
    normal = math.atan2(-0.636, 0.554)
    for sign, half in ((1, 0.205), (-1, 0.135)):
        yaw = normal + math.pi * 0.5 if sign > 0 else -(normal + math.pi * 0.5)
        x, y = sign * 0.425, -0.376
        with face(pb, (x, y, 0.0), yaw):
            for i in range(3):
                pb.box((half * 2.0, 0.048, 0.026), (0.0, -0.030 - i * 0.050, 0.306), (C["wood_light"], C["wood"], C["wood_light"])[i], bevel=0.005, cuts=(3, 1, 1))
            pb.tube([(-half, -0.160, 0.322), (half, -0.160, 0.322)], 0.010, C["bronze"], n=6)
            for k in (-0.78, 0.78):
                pb.box((0.030, 0.130, 0.024), (half * k, -0.080, 0.281), C["bronze_dark"], bevel=0.004)
                pb.tube([(half * k, -0.012, 0.150), (half * k, -0.060, 0.215), (half * k, -0.135, 0.272)], 0.013, C["bronze_dark"], n=6)
            if sign > 0:
                loaf(pb, (-0.140, -0.082, 0.318), (0.120, 0.078, 0.062), 0.2)
                loaf(pb, (-0.022, -0.082, 0.318), (0.086, 0.086, 0.058), 0.9, cuts=2)
                jar(pb, (0.072, -0.074, 0.318), 0.037, 0.090, C["cream_shadow"], C["bronze"], C["amber_light"])
                jar(pb, (0.150, -0.086, 0.318), 0.032, 0.068, C["stone_light"], C["gold"], C["bronze_dark"])
            else:
                jar(pb, (-0.052, -0.080, 0.318), 0.048, 0.110, C["cream_shadow"], C["bronze"], C["amber"])
                loaf(pb, (0.058, -0.082, 0.318), (0.084, 0.080, 0.056), 0.4, cuts=2)
            rose = (C["amber_dark"], C["amber_light"])
        with face(pb, (sign * 0.421, -0.370, 0.500), yaw):
            rose_window(pb, 0.092, rose, frame=C["bronze"], bar=C["bronze_dark"], hub=C["gold_light"], proud=0.040)
    for sx, yaw in ((1, EAST), (-1, WEST)):
        with face(pb, (sx * 0.596, 0.0, 0.440), yaw):
            rose_window(pb, 0.108, (C["amber_dark"], C["amber_light"]), frame=C["bronze"], bar=C["bronze_dark"], proud=0.045, sill=C["bronze_dark"])

    # Cloud eaves: two tiers of billows, each one skin so the lobes run together and part only in the valleys.
    for lobes, r0, amp, z, height, seed, tone in ((12, 0.585, 0.190, 0.745, 0.200, 26, (C["cream_shadow"], C["cream_warm"], C["cream"])), (9, 0.480, 0.165, 0.832, 0.170, 27, (C["cream_shadow"], C["cream"], C["amber_cloud"]))):
        billows(pb, lobes, r0, amp, z, height, 0.86, tone, seed)

    # Coursed chimney behind the dome with a flared hood and a lit mouth.
    ch = (0.400, 0.420)
    courses(pb, rect(0.108, 0.108, at=ch), 0.060, (0.700, 0.785, 0.870, 0.955, 1.040), 0.108, DARK_STONE, seed=25, bevel=0.006)
    # Plinth where the chimney leaves the cloud, so the lobes end against stone.
    pb.moulding(rect(0.158, 0.158, 0.020, at=ch), [(0.0, 0.690), (0.0, 0.868), (-0.012, 0.884), (-0.052, 0.900)], C["stone_dark"])
    courses(pb, rect(0.098, 0.098, at=ch), 0.055, (1.066, 1.145, 1.225), 0.098, STONE, seed=26, bevel=0.006)
    pb.box((0.130, 0.130, 0.52), (ch[0], ch[1], 0.96), C["ink"], bevel=0.0)
    pb.moulding(rect(0.108, 0.108, at=ch), [(0.0, 1.036), (0.012, 1.040), (0.012, 1.062), (0.0, 1.068)], C["bronze"])
    pb.moulding(rect(0.098, 0.098, at=ch), [(0.0, 1.220), (0.026, 1.246), (0.040, 1.252), (0.040, 1.282), (0.020, 1.292)], C["bronze"])
    pb.box((0.170, 0.170, 0.020), (ch[0], ch[1], 1.298), C["amber_light"], bevel=0.006)

    # Melon dome of amber glass under eight brass ribs, crowned by the crescent and its dream seed.
    dome_shell(pb, (0.0, 0.0, 0.860), 0.500, 0.432, 0.390, (C["amber_dark"], C["amber"], C["amber_light"]), n=48, m=9, gores=12, bulge=0.045, ramp=lambda v: min(1.0, v * 1.15))
    for i in range(12):
        meridian(pb, (0.0, 0.0, 0.860), 0.500, 0.432, 0.390, i * TAU / 12, 0.0085, C["bronze_light"], start=0.05, lift=0.002, n=9)
    pb.ring(0.300, 0.016, 0.016, (0.0, 0.0, 1.176), C["bronze_light"], n=36, sxy=(1.0, 0.864))
    pb.lathe([(0.120, 1.232), (0.126, 1.250), (0.100, 1.266), (0.074, 1.272), (0.080, 1.290), (0.050, 1.310), (0.034, 1.334)], (0.0, 0.0, 0.0), C["bronze"], n=16, crease=40.0)
    with face(pb, (0.0, 0.0, 1.396), 0.0):
        plate(pb, crescent(0.104, math.radians(140), math.radians(400), 0.052, n=16), -0.020, 0.020, C["gold"], bevel=0.008)
    pb.gem(0.040, 0.120, (0.0, 0.0, 1.418), C["amber"], n=8)


def _arch(width, height, n=10):
    r = width * 0.5
    return [(-r, 0.0), (r, 0.0)] + [(math.cos(i * math.pi / n) * r, height - r + math.sin(i * math.pi / n) * r) for i in range(n + 1)]


# --- Archive of Stars ----------------------------------------------------------------------------
BOOKS = (C["violet"], C["teal"], C["shell_gold"], C["coral"], C["cream_shadow"], C["teal_muted"], C["violet_muted"], C["indigo_light"])


def book_row(pb, x0, x1, z, depth, height, seed):
    """Upright volumes in a face frame, spines towards the viewer, some leaning and some lying flat."""
    import random
    rng = random.Random(seed * 97)
    x = x0
    last = -1
    while x < x1 - 0.02:
        pick = rng.randrange(len(BOOKS))
        pick = (pick + 1) % len(BOOKS) if pick == last else pick
        last = pick
        if rng.random() < 0.16 and x < x1 - 0.10:
            for k in range(3):
                pb.box((0.084, depth, 0.022), (x + 0.044, -depth * 0.5, z + 0.011 + k * 0.023), BOOKS[(pick + k * 3) % len(BOOKS)], rot=(0.0, 0.0, 0.06 * (k - 1)), bevel=0.003)
            x += 0.094
            continue
        w = rng.uniform(0.022, 0.038)
        h = height * rng.uniform(0.74, 0.98)
        tilt = 0.12 if rng.random() < 0.14 else 0.0
        pb.box((w - 0.002, depth, h), (x + w * 0.5 + tilt * h * 0.5, -depth * 0.5, z + h * 0.5), BOOKS[pick], rot=(0.0, tilt, 0.0), bevel=0.0035)
        for k in (0.20, 0.78):
            if w > 0.029 and not tilt:
                pb.box((w * 0.9, 0.003, 0.006), (x + w * 0.5, -depth - 0.0005, z + h * k), C["gold"], bevel=0.0)
        x += w + tilt * h


def crescent_window(pb, radius, frame=C["stone_light"], proud=0.048):
    """Round night window with a gilt moon and a star in its tracery."""
    with pb.at(rot=(math.pi * 0.5, 0.0, 0.0)):
        pb.cyl(radius * 0.94, radius * 0.94, 0.010, (0.0, 0.0, 0.003), C["ink"], n=18, bevel=0.0)
        pb.prism(crescent(radius * 0.72, math.radians(60), math.radians(300), radius * 0.36, n=9), 0.004, 0.022, C["gold"], bevel=0.005)
        pb.prism(star(4, radius * 0.30, radius * 0.11, at=(radius * 0.26, radius * 0.04)), 0.004, 0.022, C["gold_light"], bevel=0.004)
        bezel(pb, radius, radius * 0.28, proud, frame, n=22)
        bezel(pb, radius * 0.84, 0.014, proud * 0.66, C["bronze"], n=22)
    sill_stone(pb, radius * 1.9, -radius * 1.16, proud + 0.02, C["stone"])


def build_library(pb):
    courses(pb, rect(0.90, 0.75), 0.15, (0.0, 0.090), 0.25, STONE, seed=31)
    courses(pb, rect(0.835, 0.685), 0.12, (0.086, 0.160), 0.29, (C["stone_light"], C["cream_shadow"], C["stone_light"]), seed=32, openings=((0, 0.545, 1.125, 0.0, 0.3),))
    pb.box((1.50, 1.20, 0.150), (0.0, 0.0, 0.076), C["stone_dark"], bevel=0.0)
    steps(pb, 0.560, -0.745, -0.560, 0.088, 0.164, 2, (C["cream_shadow"], C["cream_warm"]))

    # Hall walls: large porcelain ashlar between slate corner piers.
    pb.box((1.26, 1.00, 0.68), (0.0, 0.0, 0.49), C["ink"], bevel=0.0)
    walls = rect(0.72, 0.59)
    bay = (1, 0.590 - 0.290, 0.590 + 0.290, 0.250, 0.700)
    niche = (2, 0.720 - 0.230, 0.720 + 0.230, 0.250, 0.610)
    door = (0, 0.720 - 0.170, 0.720 + 0.170, 0.150, 0.610)
    courses(pb, walls, 0.095, (0.158, 0.250), 0.29, (C["cream_shadow"], C["cream_warm"], C["cream_shadow"]), seed=33, openings=(door,), jitter=0.07)
    courses(pb, walls, 0.095, (0.250, 0.370, 0.490, 0.610, 0.700, 0.790), 0.300, PEARL, seed=34, openings=(door, bay, niche), jitter=0.06, bevel=0.006)
    for sx in (-1, 1):
        for sy in (-1, 1):
            x, y = sx * 0.705, sy * 0.575
            pb.box((0.150, 0.150, 0.075), (x, y, 0.196), C["stone_dark"], bevel=0.009)
            for i in range(5):
                pb.box((0.118, 0.118, 0.102), (x, y, 0.286 + i * 0.106), C["stone"] if i % 2 else C["stone_light"], bevel=0.009, shade=0.95)
            pb.box((0.146, 0.146, 0.040), (x, y, 0.786), C["bronze"], bevel=0.009)
    cornice(pb, rect(0.735, 0.605), 0.800, 0.074, 0.098, C["cream_warm"], gold=C["bronze_light"], dentils=0.092, dentil_tone=C["cream_shadow"])
    skirt_roof(pb, 0.820, 0.690, 0.892, 0.962, (0.440, 0.360), 5, (14, 12), (C["stone_light"], C["violet_muted"]), ridge=C["bronze_light"])

    # Record-stone portal: engraved stelae carry a lintel tablet above the recessed door.
    with face(pb, (0.0, -0.59, 0.162)):
        arched_door(pb, 0.330, 0.430, C["ink"], C["violet_slate"], C["bronze"], d=-0.070, jewel=C["gold"])
        voussoirs(pb, 0.326, 0.265, 0.052, -0.085, 0.030, 7, (C["indigo_light"], C["indigo"]), key=C["bronze_light"])
        jambs(pb, 0.326, 0.265, 0.034, -0.085, 0.024, 4, (C["indigo"], C["indigo_light"]))
        for sx in (-1, 1):
            x = sx * 0.285
            pb.box((0.170, 0.090, 0.048), (x, -0.038, 0.024), C["stone_dark"], bevel=0.008)
            pb.box((0.146, 0.070, 0.425), (x, -0.032, 0.258), C["indigo"], bevel=0.010, cuts=(1, 1, 3))
            pb.box((0.166, 0.086, 0.026), (x, -0.038, 0.482), C["bronze"], bevel=0.007)
            with pb.at((x, -0.066, 0.0), (math.pi * 0.5, 0.0, 0.0)):
                pts = [(-sx * 0.026, 0.110), (sx * 0.026, 0.215), (-sx * 0.020, 0.320), (sx * 0.022, 0.410)]
                constellation(pb, pts, ((0, 1), (1, 2), (2, 3)), 0.0, width=0.012, height=0.008, size=0.026)
        pb.box((0.760, 0.092, 0.100), (0.0, -0.040, 0.546), C["indigo_light"], bevel=0.010, cuts=(4, 1, 1))
        pb.box((0.800, 0.112, 0.026), (0.0, -0.046, 0.608), C["bronze_light"], bevel=0.008)
        with pb.at((0.0, -0.085, 0.546), (math.pi * 0.5, 0.0, 0.0)):
            constellation(pb, [(-0.29, -0.010), (-0.13, 0.016), (0.0, 0.0), (0.13, 0.016), (0.29, -0.010)], ((0, 1), (1, 2), (2, 3), (3, 4)), 0.0, width=0.012, height=0.008, size=0.030, sizes=(0.8, 0.9, 1.4, 0.9, 0.8))
    for x in (-0.540, 0.540):
        with face(pb, (x, -0.59, 0.480)):
            crescent_window(pb, 0.112)
    with face(pb, (-0.72, 0.0, 0.500), WEST):
        crescent_window(pb, 0.140)

    # Archive bay: a hooded reading window full of record books on the +x side.
    with face(pb, (0.72, 0.0, 0.0), EAST):
        pb.box((0.700, 0.125, 0.050), (0.0, -0.055, 0.225), C["stone_light"], taper=(1.02, 1.06), bevel=0.009, cuts=(4, 1, 1))
        pb.box((0.580, 0.020, 0.460), (0.0, 0.060, 0.475), C["stone_dark"], bevel=0.0)
        for sx in (-1, 1):
            pb.box((0.060, 0.170, 0.450), (sx * 0.310, -0.030, 0.475), C["stone"], bevel=0.009)
            pb.box((0.078, 0.140, 0.026), (sx * 0.310, -0.055, 0.700), C["bronze"], bevel=0.006)
        for shelf, z in enumerate((0.250, 0.405, 0.555)):
            pb.box((0.570, 0.150, 0.020), (0.0, -0.022, z), C["wood_light"], bevel=0.004)
            pb.box((0.570, 0.010, 0.026), (0.0, -0.100, z), C["bronze"], bevel=0.003)
            with pb.at((0.0, -0.005, 0.0)):
                book_row(pb, -0.268, 0.268, z + 0.010, 0.078, 0.128, 35 + shelf)
        def hood(u, v):
            return Vector((lerp(-0.370, 0.370, u), lerp(-0.128, 0.0, v), lerp(0.716, 0.800, v))), Vector((0.0, -0.5, 1.0)).normalized()
        pb.hexa([(-0.36, -0.118, 0.704), (0.36, -0.118, 0.704), (-0.36, 0.0, 0.704), (0.36, 0.0, 0.704), (-0.36, -0.112, 0.716), (0.36, -0.112, 0.716), (-0.36, 0.0, 0.792), (0.36, 0.0, 0.792)], C["bronze_dark"], bevel=0.004)
        scale_roof(pb, hood, 3, 10, (C["bronze"], C["bronze_dark"]), closed=False, seed=36, lift=0.006, thick=0.009)
    # Rear archive niche between two arched windows.
    with face(pb, (0.0, 0.59, 0.0), NORTH):
        pb.box((0.460, 0.020, 0.370), (0.0, 0.085, 0.430), C["stone_dark"], bevel=0.0)
        for sx in (-1, 1):
            pb.box((0.050, 0.130, 0.370), (sx * 0.250, 0.015, 0.430), C["stone"], bevel=0.008)
        for shelf, z in enumerate((0.250, 0.430)):
            pb.box((0.450, 0.130, 0.020), (0.0, 0.020, z), C["wood_light"], bevel=0.004)
            with pb.at((0.0, 0.030, 0.0)):
                book_row(pb, -0.215, 0.215, z + 0.010, 0.078, 0.140, 41 + shelf)
        pb.box((0.580, 0.110, 0.036), (0.0, -0.030, 0.632), C["bronze"], bevel=0.009, cuts=(4, 1, 1))
        for x in (-0.480, 0.480):
            with pb.at((x, 0.0, 0.330)):
                arched_window(pb, 0.170, 0.330, (C["violet_muted"], C["violet"]), sill=C["stone"], proud=0.040)

    # Observatory: riveted drum, panelled night dome with a shutter slit, and the brass telescope.
    pb.lathe([(0.640, 0.930), (0.660, 0.944), (0.660, 0.964), (0.630, 0.976), (0.628, 1.030), (0.652, 1.040), (0.652, 1.058), (0.625, 1.068)], (0.0, 0.0, 0.0), C["bronze"], n=48, sxy=(1.0, 0.862), crease=36.0)
    for i in range(24):
        a = i * TAU / 24
        x, y = math.cos(a) * 0.628, math.sin(a) * 0.628 * 0.862
        pb.box((0.012, 0.030, 0.050), (x, y, 1.003), C["bronze_light"], rot=(0.0, 0.0, math.atan2(math.sin(a) / 0.862, math.cos(a))), bevel=0.004)
    dome = ((0.0, 0.0, 1.060), 0.610, 0.526, 0.650)
    dome_shell(pb, *dome, (C["ink"], C["indigo"], C["indigo"], C["indigo_light"]), n=48, m=11, ramp=lambda v: min(1.0, 0.12 + v))
    for i in range(16):
        a = (i + 0.5) * TAU / 16
        if abs(math.remainder(a - 1.5 * math.pi, TAU)) > 0.30:
            meridian(pb, *dome, a, 0.0075, C["indigo_light"], start=0.03, end=1.36, lift=0.002, n=10)
    for e in (0.42, 0.86):
        pb.ring(math.cos(e) * 0.610 + 0.003, 0.012, 0.012, (0.0, 0.0, 1.060 + math.sin(e) * 0.650), C["indigo_light"], n=48, sxy=(1.0, 0.862))
    surface = dome_surface(*dome)
    chart = ((0.900, 0.36), (0.965, 0.56), (0.045, 0.40), (0.105, 0.62), (0.185, 0.44), (0.560, 0.42), (0.480, 0.60), (0.395, 0.36))
    for u, v in chart:
        with pb.at(matrix=_stand(*surface(u, v))):
            pb.prism(star(4, 0.046, 0.017), -0.004, 0.012, C["gold"], bevel=0.005)
    for i, j in ((0, 1), (1, 2), (2, 3), (3, 4), (5, 6), (6, 7)):
        points = []
        u0, v0 = chart[i]
        u1, v1 = chart[j]
        u1 += round(u0 - u1)
        for k in range(6):
            t = lerp(0.14, 0.86, k / 5)
            s, out = surface(lerp(u0, u1, t), lerp(v0, v1, t))
            points.append(s + out * 0.004)
        pb.tube(points, 0.0060, C["gold"], n=5)
    for side in (-1, 1):
        a = 1.5 * math.pi + side * 0.175
        meridian(pb, *dome, a, 0.022, C["bronze_light"], start=0.02, end=1.44, lift=0.010, n=12)
    slit = []
    for i in range(12):
        e = lerp(0.03, 1.42, i / 11)
        slit.append([Vector((math.cos(a) * math.cos(e) * 0.615, math.sin(a) * math.cos(e) * 0.531, 1.060 + math.sin(e) * 0.655)) for a in (1.5 * math.pi - 0.165, 1.5 * math.pi, 1.5 * math.pi + 0.165)])
    verts = [p for row in slit for p in row]
    polys = [(r * 3 + k, r * 3 + k + 1, r * 3 + k + 4, r * 3 + k + 3) for r in range(11) for k in range(2)]
    pb.add(verts, polys, C["ink"], crease=80.0, thin=True)
    axis = Vector((0.0, -math.cos(math.radians(36)), math.sin(math.radians(36))))
    root = Vector((0.0, -0.200, 1.380))
    with pb.at(matrix=_stand(root, axis)):
        pb.lathe([(0.052, 0.0), (0.056, 0.200), (0.064, 0.206), (0.064, 0.226), (0.056, 0.232), (0.066, 0.360), (0.078, 0.368), (0.078, 0.392), (0.068, 0.398), (0.080, 0.500), (0.092, 0.510), (0.092, 0.545), (0.074, 0.548)], (0.0, 0.0, 0.0), C["bronze"], n=18, crease=36.0)
        pb.ring(0.085, 0.020, 0.022, (0.0, 0.0, 0.536), C["bronze_light"], n=18)
        pb.ball(0.074, (0.0, 0.0, 0.540), C["star_blue_light"], scale=(1.0, 1.0, 0.24), n=16, m=6)
        pb.tube([(0.076, 0.0, 0.180), (0.086, 0.0, 0.200), (0.086, 0.0, 0.380), (0.076, 0.0, 0.400)], 0.012, C["bronze_light"], n=6)
    for side in (-1, 1):
        pb.tube([(side * 0.105, -0.330, 1.440), (side * 0.080, -0.335, 1.490)], 0.018, C["bronze_dark"], n=6)
    pb.lathe([(0.140, 1.688), (0.148, 1.704), (0.120, 1.720), (0.084, 1.726), (0.088, 1.742), (0.050, 1.752)], (0.0, 0.0, 0.0), C["bronze"], n=18, crease=36.0)
    finial(pb, (0.0, 0.0, 1.735), 0.040, 0.070, metal=C["bronze"], gold=C["gold"])


def _stand(at, out):
    # Frame whose z axis points along `out`.
    from mathutils import Matrix
    return Matrix.Translation(at) @ Vector(out).to_track_quat("Z", "Y").to_matrix().to_4x4()


# --- Anvil of Time -------------------------------------------------------------------------------
def gear(pb, radius, teeth, width, thick, tone, spokes=0, hub=None, depth=0.18, phase=0.0):
    """Toothed wheel lying in the local XY plane."""
    outline, inner = [], []
    for i in range(teeth):
        a = phase + i * TAU / teeth
        step = TAU / teeth
        for f, r in ((-0.30, 1.0), (-0.18, 1.0 + depth), (0.18, 1.0 + depth), (0.30, 1.0)):
            outline.append((math.cos(a + step * f) * radius * r, math.sin(a + step * f) * radius * r))
            inner.append((math.cos(a + step * f) * (radius - width), math.sin(a + step * f) * (radius - width)))
    h, b = thick * 0.5, min(0.005, thick * 0.2)
    pull = 1.0 - b / radius
    rings = [[(x, y, -h) for x, y in inner], [(x * pull, y * pull, -h) for x, y in outline], [(x, y, -h + b) for x, y in outline], [(x, y, h - b) for x, y in outline], [(x * pull, y * pull, h) for x, y in outline], [(x, y, h) for x, y in inner]]
    pb.skin(rings, tone, crease=40.0, closed=True)
    for i in range(spokes):
        a = phase + i * TAU / spokes
        length = radius - width * 0.7
        pb.box((length, width * 0.55, thick * 0.66), (math.cos(a) * length * 0.5, math.sin(a) * length * 0.5, 0.0), tone, rot=(0.0, 0.0, a), bevel=0.004)
    if hub:
        pb.cyl(width * 1.25, width * 1.25, thick * 1.5, (0.0, 0.0, 0.0), hub, n=14, bevel=0.005)


def build_smithy(pb):
    cx = -0.33
    courses(pb, rect(0.90, 0.70), 0.17, (0.0, 0.120), 0.25, DARK_STONE, seed=51)
    pb.box((1.52, 1.12, 0.108), (0.0, 0.0, 0.054), C["stone_dark"], bevel=0.0)
    paving(pb, 0.200, 0.735, -0.535, 0.535, 0.122, 0.022, 4, 7, (C["stone"], C["stone_dark"], C["stone"]), seed=52)

    # Slate forge hall with bronze corner irons.
    pb.box((0.90, 1.00, 0.72), (cx, 0.0, 0.48), C["ink"], bevel=0.0)
    hall = rect(0.525, 0.585, at=(cx, 0.0))
    mouth = (0, 0.525 - 0.205, 0.525 + 0.205, 0.10, 0.590)
    courses(pb, hall, 0.095, (0.118, 0.236, 0.354, 0.472, 0.590, 0.708, 0.826), 0.275, (C["stone"], C["stone_dark"], C["stone"], C["stone_light"], C["stone"]), seed=53, openings=(mouth,), bevel=0.009, worn=0.004, jitter=0.12)
    for sx in (-1, 1):
        for sy in (-1, 1):
            x, y = cx + sx * 0.510, sy * 0.570
            for z in (0.190, 0.480, 0.770):
                pb.box((0.082, 0.082, 0.036), (x, y, z), C["bronze_dark"], bevel=0.007)
                for ox, oy in ((sx * 0.043, 0.0), (0.0, sy * 0.043)):
                    pb.ball(0.010, (x + ox, y + oy, z), C["bronze_light"], n=6, m=4)
    cornice(pb, rect(0.530, 0.590, at=(cx, 0.0)), 0.822, 0.048, 0.056, C["bronze"], dentils=0.082, dentil_tone=C["bronze_dark"])

    skirt_roof(pb, 0.580, 0.640, 0.876, 0.912, (0.420, 0.470), 3, (9, 10), (C["stone"], C["stone_dark"]), center=(cx, 0.0), ridge=C["bronze"])

    # The clock looks over the road from the north wall, framed by two copper uprights.
    with face(pb, (cx, 0.585, 0.470), NORTH):
        for sx in (-1, 1):
            pb.box((0.076, 0.050, 0.640), (sx * 0.438, -0.020, 0.005), C["bronze_dark"], bevel=0.008)
            pb.box((0.030, 0.018, 0.560), (sx * 0.438, -0.050, 0.005), C["bronze_light"], bevel=0.005)
            for z in (-0.305, 0.315):
                pb.box((0.110, 0.078, 0.058), (sx * 0.438, -0.026, z), C["bronze"], bevel=0.009)
        with pb.at(rot=(math.pi * 0.5, 0.0, 0.0)):
            pb.lathe([(0.300, 0.0), (0.306, 0.020), (0.292, 0.036), (0.268, 0.042), (0.262, 0.060), (0.244, 0.062), (0.238, 0.050)], (0.0, 0.0, 0.0), C["bronze_light"], n=40, crease=34.0, caps=(False, False))
            pb.lathe([(0.250, 0.030), (0.242, 0.048), (0.158, 0.048), (0.154, 0.042), (0.150, 0.048), (0.0, 0.048)], (0.0, 0.0, 0.0), (C["teal_dark"], C["teal_dark"], C["teal_muted"]), n=40, crease=24.0, ramp=[0.0] * 40 + [0.1] * 40 + [0.3] * 40 + [0.0] * 40 + [0.5] * 40 + [0.7])
            for i in range(12):
                a = i * TAU / 12
                if i % 3:
                    pb.box((0.034, 0.013, 0.012), (0.205 * math.cos(a), 0.205 * math.sin(a), 0.052), C["gold_light"], rot=(0.0, 0.0, a), bevel=0.003)
                else:
                    pb.prism(star(4, 0.034, 0.013, turn=a, at=(0.202 * math.cos(a), 0.202 * math.sin(a))), 0.046, 0.060, C["gold"], bevel=0.004)
            for x, z in ((0.155, 0.090), (-0.088, 0.078)):
                d = Vector((x, z)).normalized()
                n = Vector((-d.y, d.x))
                tip, mid = Vector((x, z)), Vector((x, z)) * 0.62
                pb.prism([tuple(-d * 0.030 + n * 0.007), tuple(-d * 0.030 - n * 0.007), tuple(mid - n * 0.013), tuple(tip), tuple(mid + n * 0.013)], 0.060, 0.072, C["gold_light"], bevel=0.004)
            pb.cyl(0.024, 0.018, 0.024, (0.0, 0.0, 0.074), C["shell_gold"], n=14, bevel=0.005)

    # Verdigris crown: shingled facets under seamed hips, a jewelled lantern stage and a small spire roof.
    turn = math.pi / 8
    low, high = ngon(8, 0.600, 0.665, phase=turn, at=(cx, 0.0)), ngon(8, 0.325, 0.360, phase=turn, at=(cx, 0.0))
    pb.skin([[(x, y, 0.880) for x, y in low], [(x, y, 0.918) for x, y in low], [(x, y, 1.098) for x, y in high]], C["teal_dark"], crease=20.0)
    pb.moulding(ngon(8, 0.592, 0.657, phase=turn, at=(cx, 0.0)), [(0.0, 0.878), (0.022, 0.884), (0.022, 0.908), (0.004, 0.920)], C["bronze_light"])
    for i in range(8):
        j = (i + 1) % 8
        surface = facet_surface(((*low[i], 0.926), (*low[j], 0.926)), ((*high[i], 1.106), (*high[j], 1.106)))
        scale_roof(pb, surface, 5, lambda row: (6, 5, 5, 4, 4)[row], (C["teal_dark"], C["teal_muted"], C["teal_dark"], C["teal_dark"]), closed=False, seed=54 + i, lift=0.008, thick=0.011, jitter=0.16)
        pb.tube([(*low[i], 0.932), (*high[i], 1.112)], 0.013, C["bronze_light"], n=6)
    pb.lathe([(0.320, 1.092), (0.346, 1.104), (0.346, 1.122), (0.300, 1.134), (0.222, 1.138)], (cx, 0.0, 0.0), C["bronze_light"], n=32, sxy=(1.0, 1.1), crease=36.0)
    pb.cyl(0.215, 0.215, 0.130, (cx, 0.0, 1.195), C["indigo"], n=8, phase=turn, sxy=(1.0, 1.1), bevel=0.0)
    for i in range(8):
        a = i * TAU / 8
        with face(pb, (cx + math.cos(a) * 0.199, math.sin(a) * 0.219, 1.195), a + math.pi * 0.5):
            plate(pb, star(4, 0.036, 0.014), 0.0, 0.012, C["gold_light"], bevel=0.005)
        b = a + turn
        pb.box((0.022, 0.022, 0.122), (cx + math.cos(b) * 0.215, math.sin(b) * 0.236, 1.195), C["bronze_light"], rot=(0.0, 0.0, b), bevel=0.004)
    pb.lathe([(0.225, 1.252), (0.252, 1.262), (0.252, 1.276), (0.236, 1.284)], (cx, 0.0, 0.0), C["bronze_light"], n=8, phase=turn, sxy=(1.0, 1.1), crease=36.0)
    pb.lathe([(0.236, 1.270), (0.130, 1.340), (0.050, 1.412), (0.0, 1.420)], (cx, 0.0, 0.0), C["teal_dark"], n=24, sxy=(1.0, 1.1), crease=70.0)
    scale_roof(pb, cone_surface((cx, 0.0), 0.244, 0.046, 1.280, 1.418, sxy=(1.0, 1.1), sag=0.012), 5, lambda row: (20, 18, 14, 10, 8)[row], (C["teal_muted"], C["teal"], C["teal_muted"]), seed=62, lift=0.006, thick=0.009, jitter=0.12)
    finial(pb, (cx, 0.0, 1.408), 0.036, 0.092, gold=C["gold"])

    # Forge stack with a teal glow at the mouth.
    stack = (-0.660, 0.340)
    courses(pb, rect(0.140, 0.140, at=stack), 0.075, (0.900, 1.000, 1.100, 1.200, 1.300, 1.385), 0.140, STONE, seed=63, bevel=0.007)
    pb.box((0.150, 0.150, 0.500), (*stack, 1.130), C["ink"], bevel=0.0)
    pb.moulding(rect(0.140, 0.140, at=stack), [(0.0, 1.380), (0.022, 1.396), (0.022, 1.426), (-0.010, 1.440)], C["bronze_dark"])
    pb.box((0.200, 0.200, 0.024), (*stack, 1.444), C["teal_light"], bevel=0.007)

    # Hearth: a deep arch with nebula flames over the coals.
    with face(pb, (cx, -0.585, 0.120)):
        plate(pb, _arch(0.420, 0.470), -0.080, -0.074, C["violet_slate"], bevel=0.0)
        jambs(pb, 0.410, 0.265, 0.058, -0.080, 0.048, 4, (C["stone_light"], C["stone"]))
        voussoirs(pb, 0.410, 0.265, 0.068, -0.080, 0.048, 9, (C["stone"], C["stone_light"]), key=C["bronze_light"])
        pb.box((0.420, 0.150, 0.046), (0.0, -0.010, 0.023), C["bronze_dark"], bevel=0.009)
        for i in range(9):
            pb.ball(0.024, (-0.152 + i * 0.038, 0.006 + 0.014 * math.sin(i * 2.2), 0.056), C["ink"] if i % 3 else C["coral_leaf_dark"], n=7, m=5)
        for x, h, r, tone, lean in ((-0.095, 0.150, 0.036, C["violet"], -0.10), (0.095, 0.160, 0.038, C["teal"], 0.12), (0.0, 0.230, 0.050, C["coral"], 0.03), (0.004, 0.130, 0.028, C["gold_light"], -0.02)):
            flame(pb, (x, 0.010 if h > 0.14 else -0.022, 0.066), r, h, tone, lean)

    # Open court: slate piers under a bronze arch, a low back wall, sky above the anvil.
    for x in (0.270, 0.790):
        pb.box((0.130, 0.130, 0.054), (x, -0.560, 0.147), C["stone_dark"], bevel=0.009)
        for i in range(4):
            pb.box((0.096 - i * 0.004, 0.096 - i * 0.004, 0.094), (x, -0.560, 0.222 + i * 0.097), C["stone"] if i % 2 else C["stone_light"], bevel=0.008, shade=0.94)
        pb.box((0.116, 0.116, 0.028), (x, -0.560, 0.576), C["shell_gold"], bevel=0.008)
    pb.arc((0.53, -0.56, 0.588), 0.260, 0.056, 0.080, 0.0, math.pi, C["bronze"], n=20)
    for r in (0.232, 0.288):
        pb.arc((0.53, -0.56, 0.588), r, 0.012, 0.092, 0.0, math.pi, C["bronze_light"], n=20)
    pb.box((0.080, 0.096, 0.080), (0.530, -0.560, 0.872), C["bronze_dark"], bevel=0.010)
    courses(pb, rect(0.310, 0.040, at=(0.530, 0.590)), 0.034, (0.120, 0.200, 0.290), 0.155, DARK_STONE, seed=64)
    pb.box((0.650, 0.104, 0.028), (0.530, 0.590, 0.304), C["shell_gold"], bevel=0.008, cuts=(4, 1, 1))
    # Planetary clockwork standing on the arch crown.
    with pb.at((0.530, -0.560, 1.185), (math.pi * 0.5, 0.0, 0.0)):
        gear(pb, 0.268, 20, 0.044, 0.040, C["bronze_light"], depth=0.13)
        for i in range(4):
            a = i * TAU / 4 + 0.4
            pb.box((0.150, 0.018, 0.018), (math.cos(a) * 0.165, math.sin(a) * 0.165, 0.0), C["bronze_dark"], rot=(0.0, 0.0, a), bevel=0.004)
    pb.ring(0.176, 0.022, 0.022, (0.530, -0.560, 1.185), C["gold"], n=28, rot=(math.pi * 0.5, 0.0, 0.75))
    pb.ball(0.078, (0.530, -0.560, 1.185), (C["teal_dark"], C["teal"], C["teal_light"]), n=16, m=10)
    pb.ball(0.024, (0.530 + 0.176 * math.cos(0.75), -0.560 + 0.176 * math.sin(0.75), 1.185), C["gold_light"], n=9, m=6)

    # Anvil on a banded stump, hammer, quench bowl and a rack of irons.
    pb.lathe([(0.108, 0.120), (0.104, 0.140), (0.092, 0.200), (0.096, 0.258)], (0.520, -0.120, 0.0), C["wood_dark"], n=14, crease=50.0)
    for z in (0.150, 0.236):
        pb.ring(0.100, 0.014, 0.018, (0.520, -0.120, z), C["bronze"], n=16)
    with pb.at((0.520, -0.120, 0.258)):
        pb.box((0.130, 0.090, 0.024), (0.0, 0.0, 0.012), C["ink"], bevel=0.005)
        pb.box((0.080, 0.056, 0.044), (0.0, 0.0, 0.044), C["ink"], taper=(1.25, 1.2), bevel=0.006)
        pb.box((0.210, 0.086, 0.040), (0.010, 0.0, 0.084), C["stone_dark"], bevel=0.007)
        pb.lathe([(0.034, 0.0), (0.026, 0.045), (0.0, 0.100)], (-0.090, 0.0, 0.086), C["stone_dark"], n=10, rot=(0.0, -math.pi * 0.5, 0.0), crease=70.0)
        pb.box((0.060, 0.036, 0.034), (0.052, -0.004, 0.122), C["bronze_light"], rot=(0.0, 0.0, 0.5), bevel=0.006)
        pb.tube([(0.050, -0.004, 0.122), (0.118, -0.120, 0.112)], 0.010, C["wood_light"], n=6)
    pb.lathe([(0.086, 0.120), (0.104, 0.136), (0.118, 0.200), (0.126, 0.240), (0.112, 0.244), (0.104, 0.226)], (0.600, 0.300, 0.0), C["bronze"], n=20, crease=45.0, caps=(True, False))
    pb.cyl(0.106, 0.106, 0.010, (0.600, 0.300, 0.226), C["teal_light"], n=20, bevel=0.0)
    with face(pb, (0.195, 0.160, 0.0), EAST):
        pb.box((0.420, 0.024, 0.036), (0.0, -0.012, 0.560), C["bronze_dark"], bevel=0.005)
        for x, length, tone in ((-0.150, 0.200, C["stone_light"]), (-0.060, 0.240, C["bronze_light"]), (0.040, 0.190, C["stone_light"]), (0.135, 0.225, C["bronze_light"])):
            pb.tube([(x, -0.032, 0.560), (x, -0.032, 0.560 - length)], 0.008, C["wood_light"], n=5)
            pb.box((0.050, 0.026, 0.034), (x, -0.034, 0.560 - length), tone, bevel=0.006)


# --- Mirror Lake pavilion ------------------------------------------------------------------------
def build_lake_pavilion(pb):
    courses(pb, rect(0.80, 0.70), 0.16, (0.0, 0.078), 0.24, STONE, seed=71, openings=((0, 0.510, 1.090, 0.0, 0.3),))
    pb.box((1.34, 1.14, 0.100), (0.0, 0.010, 0.050), C["stone_dark"], bevel=0.0)
    pb.moulding(rect(0.735, 0.625), [(0.0, 0.074), (0.012, 0.080), (0.012, 0.108), (0.0, 0.122)], C["shell_gold"])
    for i in range(12):
        y = -0.570 + i * 0.1037
        pb.box((1.430, 0.099, 0.030), (0.0, y, 0.136), (C["cream"], C["cream_warm"], C["cream"], C["cream_shadow"], C["cream_warm"])[(i * 3) % 5], bevel=0.005, cuts=(5, 1, 1), shade=0.95 + 0.05 * math.sin(i * 2.1))
    steps(pb, 0.560, -0.700, -0.600, 0.0, 0.150, 2, (C["stone_light"], C["cream_warm"]))
    # Mirror set into the deck.
    pb.lathe([(0.268, 0.146), (0.270, 0.158), (0.250, 0.164), (0.236, 0.156)], (0.0, -0.020, 0.0), C["shell_gold"], n=36, crease=40.0, caps=(False, False))
    pb.cyl(0.242, 0.242, 0.008, (0.0, -0.020, 0.153), (C["teal"], C["teal_light"]), n=36, bevel=0.0)
    for i in range(8):
        a = i * TAU / 8
        pb.prism(star(4, 0.030 if i % 2 else 0.042, 0.013, turn=a, at=(math.cos(a) * 0.315, -0.020 + math.sin(a) * 0.315)), 0.148, 0.158, C["shell_gold"], bevel=0.004)

    cx, cy = 0.58, 0.48
    for x, y in ((-cx, -cy), (cx, -cy), (-cx, cy), (cx, cy), (0.0, cy)):
        column(pb, x, y, 0.150, 0.672, 0.050, band=C["teal_muted"])

    # Pierced arches between the capitals and turned balusters on three sides; the lake side stays open.
    def valance(a, b, drop, waves):
        p, q = Vector((*a, 0.0)), Vector((*b, 0.0))
        length = (q - p).length
        with pb.at(tuple((p + q) * 0.5 + Vector((0.0, 0.0, 0.822))), (0.0, 0.0, math.atan2((q - p).y, (q - p).x))):
            half = length * 0.5 - 0.045
            low = []
            n = 7 * waves
            for i in range(n + 1):
                s = i / n
                local = (s * waves) % 1.0 if i < n else 1.0
                low.append((lerp(-half, half, s), -drop * (1.0 - math.sin(math.pi * local) ** 0.55) - 0.030))
            plate(pb, low + [(half, 0.0), (-half, 0.0)], -0.016, 0.016, C["cream_shadow"], bevel=0.005)
            pb.tube([(x, 0.0, z) for x, z in low], 0.012, C["teal_muted"], n=5)
            for i in range(waves):
                with pb.at((lerp(-half, half, (i + 0.5) / waves), 0.0, -0.016), (math.pi * 0.5, 0.0, 0.0)):
                    pb.prism(star(4, 0.022, 0.009), -0.024, 0.024, C["shell_gold"], bevel=0.004)

    for a, b, drop, waves in (((-cx, -cy), (cx, -cy), 0.120, 1), ((-cx, -cy), (-cx, cy), 0.110, 1), ((cx, -cy), (cx, cy), 0.110, 1), ((-cx, cy), (0.0, cy), 0.090, 1), ((0.0, cy), (cx, cy), 0.090, 1)):
        valance(a, b, drop, waves)
    for a, b, n in (((-cx, -cy + 0.075), (-cx, cy - 0.075), 8), ((cx, -cy + 0.075), (cx, cy - 0.075), 8), ((-cx + 0.075, cy), (-0.075, cy), 5), ((0.075, cy), (cx - 0.075, cy), 5)):
        balustrade(pb, a, b, 0.150, 0.250, n, cap=C["cream"])

    # Eaves with gold fillet, corner lamps, and a curved hip roof laid in five shades of teal scales.
    pb.box((1.26, 1.06, 0.030), (0.0, 0.0, 0.838), C["cream_shadow"], bevel=0.0)
    # Soffit out to the drip line; it also carries the roof's shadow, since the tiles are one-sided.
    pb.box((1.54, 1.34, 0.012), (0.0, 0.0, 0.884), C["cream_shadow"], bevel=0.0)
    cornice(pb, rect(0.660, 0.560), 0.822, 0.060, 0.120, C["cream_warm"], gold=C["shell_gold"], dentils=0.090, dentil_tone=C["cream_shadow"])
    for sx in (-1, 1):
        for sy in (-1, 1):
            lantern(pb, (sx * 0.700, sy * 0.600, 0.690), 0.082, hang=0.036)
    hx, hy, z0, z1 = 0.790, 0.690, 0.898, 1.318

    def slope(side):
        def at(u, v):
            # The pitch steepens towards the crown and the corners sweep up a little.
            k = 1.0 - v
            reach = 0.085 + 0.915 * k ** 1.18
            across = lerp(-1.0, 1.0, u)
            lift = 0.030 * abs(across) ** 3 * k ** 3
            z = lerp(z0, z1, v) + lift
            x, y = (across * hx * reach, -hy * reach) if side % 2 == 0 else (hx * reach, across * hy * reach)
            out = Vector((0.0, -(z1 - z0) / hy * 1.2, 1.0)) if side % 2 == 0 else Vector(((z1 - z0) / hx * 1.2, 0.0, 1.0))
            if side >= 2:
                x, y, out = -x, -y, Vector((-out.x, -out.y, out.z))
            return Vector((x, y, z)), out.normalized()
        return at

    shades = (C["teal_dark"], C["teal_dark"], C["teal_muted"], C["teal_muted"], C["teal_muted"], C["teal"], C["teal"], C["teal"], C["teal_light"])
    for side in range(4):
        surface = slope(side)
        rows = 9
        grid = [[surface(i / 6, v / 8)[0] - Vector((0.0, 0.0, 0.010)) for i in range(7)] for v in range(9)]
        verts = [p for row in grid for p in row]
        polys = [(r * 7 + i, r * 7 + i + 1, r * 7 + i + 8, r * 7 + i + 7) for r in range(8) for i in range(6)]
        pb.add(verts, polys, C["teal_dark"], crease=60.0, thin=True)
        wide = 13 if side % 2 == 0 else 11
        scale_roof(pb, surface, rows, lambda row, wide=wide: max(2, round(wide * (0.10 + 0.90 * (1.0 - row / rows) ** 1.1))), shades, closed=False, seed=73 + side, lift=0.009, thick=0.012, jitter=0.12, tone_at=lambda row, i: shades[max(0, min(8, row + (1 if (i * 7 + row * 3) % 5 == 0 else 0)))])
        ridge = [surface(0.0, v / 8)[0] + Vector((0.0, 0.0, 0.012)) for v in range(9)]
        pb.tube(ridge, [0.021 - 0.007 * v / 8 for v in range(9)], C["teal_dark"], n=7)
        for v in range(1, 8, 2):
            pb.ball(0.018, ridge[v] + Vector((0.0, 0.0, 0.010)), C["shell_gold"], n=7, m=5)
        pb.lathe([(0.018, -0.006), (0.024, 0.010), (0.014, 0.024), (0.018, 0.036), (0.0, 0.066)], ridge[0], C["gold"], n=9, crease=60.0)
        eave = [surface(i / 8, 0.0)[0] - Vector((0.0, 0.0, 0.012)) for i in range(9)]
        pb.tube(eave, 0.014, C["shell_gold"], n=6)
    pb.lathe([(0.100, 1.296), (0.108, 1.312), (0.084, 1.326), (0.060, 1.332), (0.064, 1.346), (0.040, 1.356)], (0.0, 0.0, 0.0), C["bronze"], n=18, crease=36.0)
    finial(pb, (0.0, 0.0, 1.338), 0.036, 0.074, gold=C["gold_light"])
