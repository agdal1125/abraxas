"""Build the sanctum errand crafts for Sola, Selen and Tors with the environment geometry and export pipeline.

Preserve the original origins, dimensions and placements. Keep the two decoration materials distinct.
"""
import importlib.util
import functools
import json
import math
import os
import struct
import sys
from pathlib import Path

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[4]
sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location('environment', ROOT / 'assets/source/environment/build_environment.py')
env = importlib.util.module_from_spec(spec)
spec.loader.exec_module(env)
spec = importlib.util.spec_from_file_location('sanctum_craft', ROOT / 'assets/source/residents-errands/sanctum_craft.py')
craft = importlib.util.module_from_spec(spec)
spec.loader.exec_module(craft)
env.PUBLIC_ENV_DIR = str(ROOT / 'client/public/assets/abraxas/environment')
# Astral Sanctum ritual palette, kept local so environment palette edits cannot rename a key under these props.
P = {
    'pearl': '#FAF5EE', 'pearl_cool': '#EFEAF8', 'vein': '#E8D4A6', 'vein_light': '#F3D9A4', 'star': '#FFF6D6',
    'amber_soft': '#F2A65A', 'shell': '#FFE1B5', 'coral': '#F25132', 'gold': '#F5B952',
    'slate_deep': '#423E63', 'slate_dark': '#5B567D', 'slate': '#746E96', 'slate_light': '#A6A0C4',
    'bronze_dark': '#8C6E4A', 'bronze': '#B08D57', 'teal_deep': '#2F7F86', 'teal_light': '#9FE3DC',
    'lavender': '#C9B8F5', 'lavender_deep': '#9E8FC7', 'night': '#2E274D',
}
PREVIEW_BACKDROP = '#4B3F72'
QUARTER = math.pi / 4
ALONG_X = (0, math.pi / 2, 0)


def box(p, size, center, color, **kw):
    p.add_box(size, center, P[color], bevel=0, **kw)


def disk(p, radius, depth, center, color, vertices=12):
    p.add_cylinder(radius, radius, depth, center, P[color], vertices=vertices, bevel=0, smooth=False)


def cone(p, bottom, top, depth, center, color, vertices=8, **kw):
    p.add_cylinder(bottom, top, depth, center, P[color], vertices=vertices, bevel=0, smooth=False, **kw)


def glint(p, size, x, y, z, color='star'):
    craft.glint(p, size, x, y, z, P[color])


def mark(p, shape, x, y, z, color='night', scale=1):
    # Circle, triangle and square are the puzzle's reading; keep their outlines exact.
    if shape == 'circle':
        disk(p, .045 * scale, .008, (x, y, z), color)
    elif shape == 'triangle':
        disk(p, .052 * scale, .008, (x, y, z), color, 3)
    else:
        box(p, (.08 * scale, .08 * scale, .008), (x, y, z), color)


def board(p, kind):
    # Constellation slab: chamfered slate bed, porcelain face, gold constellation lines joining the shape sockets,
    # four-point star studs at the face corners.
    craft.slab(p, .68, .40, 0, .055, P['slate_dark'], cut=.06)
    craft.slab(p, .62, .34, .055, .074, P['pearl'], cut=.045)
    for x in (-.275, .275):
        for y in (-.135, .135):
            craft.star(p, 4, .028, .009, .074, .078, P['vein_light'], at=(x, y), turn=0)
    shapes = ('circle', 'triangle', 'square')
    rows = (0,) if kind == 'or' else (-1, 1)
    sockets = [((i - 1) * .19, row * .085) for row in rows for i in range(3)]
    path = sockets if kind == 'or' else sockets[:3] + sockets[3:][::-1]
    for a, b in zip(path, path[1:]):
        craft.bar(p, a, b, .008, .0755, .003, P['vein'])
    for row in rows:
        for i, shape in enumerate(shapes):
            x, y = (i - 1) * .19, row * .085
            mark(p, shape, x, y, .078, 'lavender_deep' if kind == 'echo' else 'slate_deep', .7)
            if kind == 'echo':
                if i == 0:
                    box(p, (.012, .08, .009), (x, y, .085), 'teal_deep')
                    box(p, (.07, .012, .009), (x, y, .087), 'teal_deep', rot_euler=(0, 0, .55))
                elif i == 1:
                    box(p, (.07, .018, .009), (x, y, .086), 'vein_light')
                else:
                    box(p, (.018, .07, .009), (x, y, .086), 'vein_light')
                    box(p, (.07, .018, .009), (x, y, .088), 'vein_light')


def piece(p, shape, gear=False):
    if gear:
        # Orrery wheel: open bronze rim, eight verdigris star teeth, cross spokes, pale hub carrying the dark shape.
        p.add_ring(.085, .03, .035, (0, 0, .0175), P['bronze'], vertices=12)
        for i in range(8):
            a = i * math.tau / 8
            box(p, (.04, .04, .03), (.108 * math.cos(a), .108 * math.sin(a), .0175), 'teal_deep', rot_euler=(0, 0, a + QUARTER))
        for turn in (0, math.pi / 2):
            box(p, (.17, .016, .022), (0, 0, .0175), 'bronze_dark', rot_euler=(0, 0, turn))
        disk(p, .05, .008, (0, 0, .039), 'vein_light', 12)
        mark(p, shape, 0, 0, .045, 'night', .75)
    else:
        # Constellation ornament: dark outline, gold rim, lavender body and a star-cream core in the same shape.
        for z, color, scale in ((.0055, 'night', 1.9), (.0145, 'vein_light', 1.65), (.0235, 'lavender_deep', 1.4), (.031, 'star', .7)):
            mark(p, shape, 0, 0, z, color, scale)


def notice(p):
    # Offset cream sheets with a slate sash and an embossed teal seal.
    for index, (dx, dz, tone, turn) in enumerate(((-.004, .008, 'lavender', -.055),
                                                  (.008, .019, 'vein', .076),
                                                  (.002, .03, 'pearl_cool', -.058),
                                                  (-.003, .04, 'pearl', .042))):
        c, s = math.cos(turn), math.sin(turn)
        p.add_loft([[(dx + c * x - s * y, s * x + c * y, z)
                     for x, y in craft.chamfer_rect(.232 - index * .004, .153 - index * .004, .016)]
                    for z in (dz, dz + .011)], P[tone])
    binding = [(-.085, 0), (.085, 0), (.092, .004), (.092, .047),
               (.082, .054), (-.082, .054), (-.092, .047), (-.092, .004)]
    p.add_loft([[(x, y, z) for y, z in binding] for x in (-.071, .004)], P['slate_dark'])
    for x in (-.065, -.002):
        box(p, (.005, .163, .002), (x, 0, .054), 'gold')
    # Cap the folded ends so the band never reads as a notch in the paper at walking distance.
    for y in (-.08, .08):
        box(p, (.075, .013, .006), (-.0335, y, .054), 'gold')
    p.add_loft([[(-.034 + x, y, z) for x, y in craft.star_points(8, r, r * .76)]
                for z, r in ((.05, .044), (.054, .047), (.059, .05), (.065, .039))],
               (P['bronze'], P['gold'], P['vein_light']))
    craft.star(p, 4, .034, .011, .063, .068, P['teal_deep'], at=(-.034, 0))
    for y, length in ((.026, .066), (.002, .055), (-.022, .042)):
        box(p, (length, .008, .002), (.021 + .5 * length, y, .051), 'slate')


def horn(p):
    # Each lip rolls into the next. Complete the inside of the mouth before closing the far end.
    angles = [i * math.tau / 28 for i in range(28)]

    def whorl(x, radius, z, twist):
        return [(x + twist * math.sin(a), .012 + radius * math.cos(a), z + .86 * radius * math.sin(a))
                for a in angles]

    def aperture(a, r, depth):
        u, v = math.cos(a), math.sin(a)
        r *= .84
        return (-.097 + depth + r * (-.53 * u + .18 * v - .33 * max(0, -v) ** 5),
                -.017 + .27 * depth + r * u * (.99 + .21 * v),
                .081 - .13 * depth + r * v * (.92 + .14 * v))

    coils = [(.169, .004, .198, 0), (.116, .029, .156, .008), (.108, .023, .143, .008),
             (.079, .051, .133, .013), (.067, .043, .132, .014), (.038, .082, .116, .022),
             (.023, .069, .113, .023), (.004, .092, .109, .021), (-.017, .106, .106, .018),
             (-.039, .108, .102, .011), (-.061, .101, .097, .005)]
    flare = [(.092, .024), (.104, .012), (.11, .004), (.106, -.004), (.099, -.007),
             (.089, -.005), (.076, .006), (.064, .019), (.051, .039), (.034, .061), (.009, .084)]
    p.add_loft([whorl(*row) for row in coils] +
               [[aperture(a, radius, depth) for a in angles] for radius, depth in flare],
               (P['coral'], P['shell'], P['pearl']))
    for i, tone in ((1, 'gold'), (3, 'coral'), (5, 'teal_deep')):
        x, r, z, t = coils[i]
        end_x, end_r, end_z, end_t = coils[i - 1]
        # Match the centreline and rake of the taper, including the slanted ivory tip.
        width = .012 if i == 1 else .009
        rings = []
        for dx, lift in ((width, .0018), (width - .003, .004), (0, .004), (-.003, .003)):
            f = max(dx, 0) / (end_x - x)
            rings.append(whorl(x + dx, r + f * (end_r - r) + lift,
                               z + f * (end_z - z), t + f * (end_t - t)))
        p.add_loft(rings, P[tone])
        for face in p.parts[-1][0].polygons:
            face.use_smooth = len(face.vertices) == 4

    # Seat the gold lip inside the flare. Keep the circular topology aligned with the mouth.
    lip = []
    for a in angles + [math.tau]:
        lip.append([aperture(a, .097 + .005 * math.cos(b), -.007 + .004 * math.sin(b))
                    for b in [j * math.tau / 6 for j in range(6)]])
    p.add_loft(lip, P['gold'])
    for face in p.parts[-1][0].polygons:
        face.use_smooth = len(face.vertices) == 4
    # A single tapering ridge, coiling inward. Leave the centre free of reflective knobs.
    ridge = []
    for i in range(28):
        t = i / 27
        a = 1.2 + math.tau * 1.33 * t
        taper = min(1, .09 + t * 6, .025 + (1 - t) * 4.5)
        r = .083 - .057 * t + (.01 if t < .5 else -.012) * (1 - taper)
        depth = .002 + .075 * t ** 1.45 + .009 * (1 - taper)
        ridge.append([aperture(a, r + dr * taper, depth + dz * taper)
                      for dr, dz in ((-.01, -.002), (-.003, -.009), (.006, -.002), (0, .007))])
    p.add_loft(ridge, (P['coral'], P['amber_soft'], P['gold']))
    # Roots swell out of the crest, clear of the enamel bands on either side.
    for x, z, spread in ((.073, .174, .57), (.011, .19, .88), (-.035, .187, 1)):
        p.add_loft([[(x + offset * spread + r * spread * math.cos(i * QUARTER), .012 + .78 * r * math.sin(i * QUARTER), z + h)
                     for i in range(8)] for h, offset, r in
                    ((-.017, -.002, .021), (.004, .002, .017), (.016, .011, .012), (.047, .027, .002))],
                   (P['shell'], P['coral'], P['amber_soft']))


def material(p):
    # Spool ends widen into rounded flanges. The soft gold wrap follows all three rolls.
    angles = [i * math.tau / 12 for i in range(12)]

    def reel(y, z, profile, tones):
        p.add_loft([[(x, y + r * math.cos(a), z + r * math.sin(a)) for a in angles]
                    for x, r in profile], tuple(P[tone] for tone in tones))
        for face in p.parts[-1][0].polygons:
            face.use_smooth = abs(face.normal.x) < .96

    for y in (-.042, .042):
        reel(y, .046, [(-.12, .028), (-.117, .043), (-.105, .043), (-.101, .035),
                       (.101, .035), (.105, .043), (.117, .043), (.12, .028)],
             ('night', 'lavender_deep', 'lavender'))
        for x in (-.12, .12):
            cone(p, .014, .014, .005, (x, y, .046), 'vein', vertices=8, rot_euler=ALONG_X)
    reel(0, .107, [(-.102, .024), (-.094, .036), (.094, .036), (.102, .024)],
         ('lavender_deep', 'pearl_cool', 'pearl'))
    loop = [(-.062, .004), (-.082, .018), (-.09, .048), (-.082, .073), (-.037, .13), (-.018, .146)]
    outline = loop + [(-y, z) for y, z in reversed(loop)]
    p.add_loft([[(x, y, z) for y, z in outline] for x in (-.021, .021)], (P['bronze'], P['gold'], P['vein_light']))
    craft.star(p, 4, .025, .012, .14, .155, P['teal_deep'])
    # Loose satin end draped over the wound ribbon, tucked under the band.
    tail = [(.016, -.029, .123), (.037, -.056, .111), (.041, -.081, .078),
            (.055, -.087, .054), (.082, -.093, .047), (.101, -.091, .015)]
    p.add_loft([[(x + w, y + d, z + .5 * w) for w, d in ((-.017, 0), (0, -.004), (.017, 0), (0, .003))]
                for x, y, z in tail], ('#317486', '#47D4D5', '#C7FFF1'))



def field_bundle(p):
    # A broad rolled leaf supports both hands. The two cones nest in the fold.
    cradle = [(-.134, .028, .044), (-.107, .059, .012), (-.067, .076, .012),
              (0, .084, .013), (.067, .076, .012), (.107, .059, .012), (.134, .028, .044)]
    p.add_loft([[(x, y * r, z + h) for y, h in ((-1, .036), (-.8, .006), (0, -.012), (.8, .006),
                                                 (1, .036), (.8, .02), (0, .004), (-.8, .02))]
                for x, r, z in cradle], ('#172C51', '#186975', '#89DCCA'))

    def leaf(root, tip, width, curve, colors):
        a, b = Vector(root), Vector(tip)
        side = Vector((b.y - a.y, a.x - b.x, 0)).normalized()
        rings = []
        for t, size in ((0, .24), (.28, .87), (.51, 1), (.77, .68), (1, .04)):
            point = a.lerp(b, t) + Vector(curve) * math.sin(t * math.pi)
            rings.append([point + side * w * width * size + Vector((0, 0, h * size))
                          for w, h in ((-1, 0), (0, -.007), (1, 0), (0, .011))])
        p.add_loft(rings, colors)

    for sign in (-1, 1):
        leaf((sign * .022, .027, .025), (sign * .137, .054, .121), .032,
             (sign * .017, .013, -.017), ('#254572', '#6DBAB4', '#E4FAC2'))
        leaf((sign * .007, -.031, .024), (sign * .135, -.067, .064), .026,
             (sign * .007, -.024, .004), ('#18365E', '#339697', '#9DE5D6'))
    leaf((-.018, .012, .022), (.008, .057, .151), .028, (.017, .014, -.014),
         ('#123E5A', '#3B8896', '#DAFFF2'))

    for x, y, size in ((-.05, -.003, 1), (.052, -.014, .87)):
        rings = []
        for i, (z, r) in enumerate(((0, .026), (.021, .044), (.034, .053), (.038, .036), (.057, .049),
                                    (.062, .033), (.082, .041), (.086, .022), (.111, .01))):
            points = craft.star_points(5, r, .77 * r, (i + 1) // 2 * .38)
            rings.append([(x + size * u, y + size * v, .019 + size * (z + (.009 if i in (2, 4, 6) and j % 2 == 0 else 0)))
                          for j, (u, v) in enumerate(points)])
        p.add_loft(rings, ('#633143', '#CF643A', '#FFD280'))
        craft.star(p, 4, .023 * size, .01 * size, .019 + .103 * size, .019 + .12 * size,
                   P['star'], at=(x, y), turn=.25)


def score(p):
    # A high-contrast stave spans the gold rollers.
    p.add_loft([[(x, y, z) for x, y in craft.chamfer_rect(w, d, .014)]
                for w, d, z in ((.211, .132, .009), (.22, .144, .012), (.224, .144, .018), (.216, .138, .025))],
               (P['teal_deep'], P['slate_dark'], P['night']))
    angles = [i * math.tau / 12 for i in range(12)]
    for x in (-.112, .112):
        p.add_loft([[(x + r * math.cos(a), y, .022 + r * math.sin(a)) for a in angles]
                    for y, r in ((-.103, .012), (-.092, .023), (-.082, .023), (-.077, .018),
                                 (.077, .018), (.082, .023), (.092, .023), (.103, .012))],
                   (P['bronze'], P['gold'], P['vein_light']))
    for y in (-.032, 0, .032):
        box(p, (.19, .004, .003), (0, y, .025), 'slate_light')
    for x, y in ((-.039, -.027), (.033, -.007)):
        disk(p, .018, .007, (x, y, .029), 'star', vertices=10)
        box(p, (.008, .053, .007), (x + .014, y + .024, .029), 'star')
    craft.bar(p, (-.025, .023), (.047, .043), .015, .03, .008, P['star'])


def book(p):
    # Enamel record stone. A rolled hinge and a clasp break the outline on opposite sides.
    def plate(w, d, bottom, top_z, tone, cut, top=1, offset=0):
        # Terminate every section at the flat side of the D-shaped spine.
        def edge(t, z):
            right, height = .5 * w * t + offset, .5 * d * t
            path = [(-.094, -height), (right - cut, -height), (right, cut - height),
                    (right, height - cut), (right - cut, height), (-.094, height)]
            return (
                [(*path[0], z)] +
                [(x + .16 * (u - x), y + .16 * (v - y), z)
                 for i, (x, y) in enumerate(path[1:-1], 1) for u, v in (path[i - 1], path[i + 1])] +
                [(*path[-1], z)])
        p.add_loft([edge(1, bottom), edge(top, top_z)], tone)
        craft.polish_band(p)

    plate(.236, .164, -.002, .003, P['night'], cut=.024)
    plate(.248, .177, .002, .006, P['gold'], cut=.025)
    plate(.25, .18, .005, .012, P['slate_dark'], cut=.021)
    plate(.261, .194, .011, .021, P['vein'], cut=.025)
    plate(.25, .183, .02, .042, P['slate_light'], cut=.021)
    plate(.267, .2, .041, .056, P['teal_deep'], cut=.028, top=.986)
    plate(.232, .187, .055, .061, P['gold'], cut=.023, offset=.014)
    p.add_loft([[(x + .014, y, z) for x, y in craft.chamfer_rect(w, d, .022)]
                for w, d, z in ((.21, .163, .06), (.2, .153, .064), (.196, .15, .066))],
               (P['slate_dark'], P['slate_deep'], P['night']))
    angles = [i * math.pi / 12 - math.pi / 2 for i in range(13)]

    def hinge(y, r):
        return [(-.092 - 1.35 * r * math.cos(a), y, .033 + r * math.sin(a)) for a in angles]

    p.add_loft([hinge(-.1, .033), hinge(-.098, .036), hinge(-.09, .038),
                hinge(.09, .038), hinge(.098, .036), hinge(.1, .033)],
               (P['teal_deep'], P['teal_light'], P['pearl_cool']))
    for y in (-.069, .069):
        p.add_loft([hinge(y - .01, .038), hinge(y - .008, .04),
                    hinge(y + .008, .04), hinge(y + .01, .038)], P['gold'])
        for face in p.parts[-1][0].polygons:
            face.use_smooth = abs(face.normal.y) < .95
    p.add_loft([[(x + .12, y, z) for x, y in craft.chamfer_rect(w, d, .005)]
                for w, d, z in ((.04, .044, .014), (.044, .049, .018), (.044, .049, .068), (.04, .045, .071))],
               P['vein_light'])
    craft.polish_band(p)
    craft.glint(p, .016, .12, 0, .073, P['teal_deep'], .006)
    stars = ((-.048, -.024), (.008, .028), (.068, -.027))
    for a, b in zip(stars, stars[1:]):
        craft.bar(p, a, b, .009, .067, .004, P['vein_light'])
    for i, (x, y) in enumerate(stars):
        craft.star(p, 4, .039 if i == 1 else .027, .013, .065, .074, P['star'], at=(x, y))
    for x, y in ((-.057, .038), (.062, .031), (.012, -.045)):
        glint(p, .008, x, y, .068, 'vein')
    craft.star(p, 4, .047, .013, -.005, 0, P['vein'], at=(.012, 0))
    for x in (-.058, .082):
        craft.glint(p, .014, x, 0, -.003, P['vein_light'], .004)


def bucket(p, filled):
    # The lobed shoulder and flattened foot give the sand vessel a broad two-handed grip.
    angles = [i * math.tau / 20 for i in range(20)]

    def turn(z, r):
        return [(r * math.cos(a), r * math.sin(a), z) for a in angles]

    body = [(0, .079), (.012, .094), (.032, .093), (.049, .105), (.095, .134),
            (.136, .147), (.167, .146), (.201, .132), (.237, .099), (.251, .075),
            (.27, .062), (.288, .068), (.305, .089), (.314, .087), (.31, .062), (.252, .053)]
    p.add_loft([turn(*row) for row in body], (P['night'], P['teal_deep'], P['teal_light'], P['slate_dark']))
    p.add_ring(.147, .008, .013, (0, 0, .141), P['vein_light'], vertices=20)
    craft.polish_band(p)
    p.add_ring(.081, .019, .011, (0, 0, .312), P['gold'], vertices=20)
    craft.polish_band(p)
    for x in (-.122, .122):
        p.add_ring(.023, .011, .022, (x, 0, .224), P['bronze'], vertices=10, rot_euler=(math.pi / 2, 0, 0))

    def wall(x, y, depth):
        z = .171 + y
        r = craft.radius_at(body, z)
        return x, -math.sqrt(r * r - x * x) - depth, z
    craft.inlay(p, craft.star_points(4, .035, .012), wall, P['vein_light'])
    if filled:
        # A shallow drift sits inside the gilded rim.
        p.add_loft([[(dx + r * math.cos(i * math.tau / 9), r * math.sin(i * math.tau / 9), z)
                     for i in range(9)] for z, r, dx in ((.302, .061, 0), (.313, .064, 0), (.321, .069, 0),
                                                         (.339, .049, -.004), (.352, .031, .003),
                                                         (.36, .008, .013))],
                   (P['slate_deep'], P['teal_deep'], P['teal_light']))
        for turn, z, radius in ((-.84, .338, .011), (2.7, .336, .009)):
            c, s = math.cos(turn), math.sin(turn)
            p.add_loft([[((d - y * .82) * c - x * s, (d - y * .82) * s + x * c, z + y)
                         for x, y in craft.star_points(4, radius, radius * .38)] for d in (.026, .054)], P['star'])


def sand(p):
    # Galaxy sand heap held in a low slate ring: pale main mound, lavender side lobe, three gold glints.
    p.add_ring(.165, .03, .025, (0, 0, .0125), P['slate_dark'], vertices=8, scale_xy=(1, .72))
    cone(p, .15, .04, .09, (0, 0, .045), 'pearl_cool', scale_xy=(1, .68))
    cone(p, .075, .02, .055, (.075, .03, .0275), 'lavender', vertices=6)
    for x, y, z in ((-.015, -.01, .094), (.02, .015, .093), (.06, -.04, .06)):
        glint(p, .026, x, y, z, 'vein_light')


def bell(p):
    # A flared double wall and an open mouth, with a suspended clapper under the crystal.
    angles = [i * math.tau / 32 for i in range(32)]

    def spun(profile, tones):
        p.add_loft([[(r * math.cos(a), r * math.sin(a), z) for a in angles] for z, r in profile], tones)

    skirt = [(.003, .142), (.006, .148), (.016, .148), (.03, .13), (.042, .117),
             (.067, .098), (.099, .083), (.134, .074), (.159, .071), (.179, .067),
             (.192, .058), (.203, .044), (.207, .024)]
    spun([(.16, .032), (.106, .059), (.068, .079), (.029, .11), (.009, .137)] + skirt,
         (P['teal_deep'], P['teal_light'], P['lavender'], P['pearl_cool']))
    p.add_ring(.142, .015, .014, (0, 0, .018), P['gold'], vertices=32)
    craft.polish_band(p)
    p.add_ring(.074, .01, .008, (0, 0, .15), P['vein'], vertices=24)
    craft.polish_band(p)
    p.add_cylinder(.033, .022, .012, (0, 0, .208), P['gold'], vertices=12, bevel=0)
    craft.polish_band(p)
    # Use a rolled cross-section for the grip so that a highlight follows either side.
    hoop = []
    for i in range(21):
        a = math.tau * i / 20 - math.pi / 2
        hoop.append([((.031 + .007 * math.cos(b)) * math.cos(a), .01 * math.sin(b),
                      .234 + (.031 + .007 * math.cos(b)) * math.sin(a))
                     for b in [j * QUARTER for j in range(8)]])
    p.add_loft(hoop, (P['bronze'], P['gold'], P['vein_light']))
    cone(p, .008, .006, .13, (0, 0, .098), 'slate_dark', 6)
    p.add_loft([[(r * math.cos(i * QUARTER), r * math.sin(i * QUARTER), z) for i in range(8)]
                for z, r in ((.004, .01), (.022, .026), (.043, .012))], P['gold'])

    def enamel(points, turn, z, tone):
        u, v = math.cos(turn), math.sin(turn)

        def wall(x, y, depth):
            r = math.sqrt(craft.radius_at(skirt, z + y) ** 2 - x * x) + depth
            return r * u - x * v, r * v + x * u, z + y
        craft.inlay(p, points, wall, P[tone])

    for i in range(3):
        enamel([(0, -.037), (.015, 0), (0, .037), (-.015, 0)],
               i * math.pi / 2, .099, 'pearl_cool')
    enamel(craft.star_points(4, .033, .012), -math.pi / 2, .102, 'gold')


def diagram(p):
    # Lantern constellation chart: chamfered slate bed, porcelain face, teal branch lines, gold star nodes,
    # an amber lantern hexagon and star studs at the corners.
    craft.slab(p, .54, .36, 0, .045, P['slate_dark'], cut=.05)
    craft.slab(p, .49, .31, .045, .059, P['pearl'], cut=.04)
    box(p, (.03, .23, .012), (-.12, 0, .065), 'teal_deep')
    box(p, (.25, .025, .012), (0, .09, .065), 'teal_deep')
    box(p, (.025, .18, .012), (.11, .01, .065), 'teal_deep')
    for x in (-.12, .11):
        craft.star(p, 8, .03, .016, .062, .075, P['vein_light'], at=(x, .09))
    disk(p, .06, .018, (.11, -.08, .07), 'amber_soft', 6)
    glint(p, .04, .11, -.08, .083)
    for x in (-.205, .205):
        for y in (-.115, .115):
            craft.star(p, 4, .022, .007, .059, .063, P['vein'], at=(x, y), turn=0)


ASSETS = {
    'lumi': {
        'notice': (notice, (.25, .18, .065)), 'horn': (horn, (.31, .24, .22)),
        'field': (field_bundle, (.27, .17, .14)),
        'material': (material, (.27, .17, .14)), 'score': (score, (.27, .19, .04)),
        'decoration-board': (lambda p: board(p, 'lumi'), (.68, .40, .085)),
        **{f'decoration-{s}': (lambda p, s=s: piece(p, s), (.15, .15, .035)) for s in ('circle', 'triangle', 'square')},
    },
    'echo': {'book': (book, (.27, .20, .075)), 'books-board': (lambda p: board(p, 'echo'), (.68, .40, .095))},
    'or': {
        'bucket-empty': (lambda p: bucket(p, False), (.30, .30, .35)),
        'bucket-sand': (lambda p: bucket(p, True), (.30, .30, .35)), 'sand': (sand, (.36, .27, .10)),
        'gear-board': (lambda p: board(p, 'or'), (.68, .40, .085)),
        **{f'gear-{s}': (lambda p, s=s: piece(p, s, True), (.27, .27, .05)) for s in ('circle', 'triangle', 'square')},
        'bell': (bell, (.30, .30, .27)), 'lantern-diagram': (diagram, (.54, .36, .09)),
    },
}

MAPPING = {
    'lumi': {'lumi-horn': 'prop-lumi-horn', 'lumi-notices': 'prop-lumi-notice',
        'lumi-ribbon-source': 'prop-lumi-material', 'lumi-field-source': 'prop-lumi-field',
        'lumi-score-new': 'prop-lumi-score', 'lumi-score-old': 'prop-lumi-score',
        'lumi-decoration-board': 'prop-lumi-decoration-board',
        'circle-1/circle-2': 'prop-lumi-decoration-circle', 'triangle-1/triangle-2': 'prop-lumi-decoration-triangle',
        'square-1/square-2': 'prop-lumi-decoration-square',
        'lumi-rest/lumi-stage-workbench': 'prop-moka-dropoff',
        'lumi-table-alone/lumi-table-together': 'prop-moka-dropoff + prop-lumi-material + runtime ribbon or garland',
        'lumi-card-new/lumi-card-traditional/lumi-welcome-postcard': 'prop-moka-dropoff + runtime card or postcard',
        'lumi-welcome-plaza': 'prop-lumi-decoration-circle'},
    'echo': {'echo-picture-book/echo-history-record/echo-attic-record/echo-notebook/echo-legend': 'prop-echo-book',
        'echo-bookshelf': 'prop-echo-books-board', 'plant-1/plant-2/cooking-1/cooking-2/stars-1/stars-2': 'prop-echo-book; subject mark in UI',
        'echo-rest/echo-reading-desk/echo-story-table/echo-open-display': 'prop-moka-dropoff',
        'echo-history-shelf/echo-cooking-shelf': 'book-stack; role display',
        'echo-attic-door/echo-glass-case/echo-story/bookmarks/notes': 'existing environment plus role display; W to choose'},
    'or': {'or-bucket empty': 'prop-or-bucket-empty', 'or-bucket filled': 'prop-or-bucket-sand',
        'or-sand': 'prop-or-sand', 'or-clock-board': 'prop-or-gear-board',
        'gear-circle': 'prop-or-gear-circle', 'gear-triangle': 'prop-or-gear-triangle', 'gear-square': 'prop-or-gear-square',
        'or-bell': 'prop-or-bell', 'or-lantern-link': 'prop-or-lantern-diagram',
        'or-rest/or-grinding-bench/or-plaza-stand': 'prop-moka-dropoff',
        'or-tools': 'tool-rack', 'or-fire/or-weight/or-hook/or-map': 'existing environment plus role display; W to choose'},
}


def read_glb(path):
    with path.open('rb') as f:
        magic, version, length, size, kind = struct.unpack('<IIIII', f.read(20))
        assert (magic, version, length, kind) == (0x46546c67, 2, path.stat().st_size, 0x4e4f534a)
        return json.loads(f.read(size))


def main():
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)
    camera, sun, fill, marker = env.setup_preview_studio()
    sun.data.energy, fill.data.energy, marker.hide_render = 2.2, .8, True
    scene = bpy.context.scene
    backdrop = scene.world.node_tree.nodes.get('Background') if scene.world and scene.world.node_tree else None
    if backdrop:
        backdrop.inputs[0].default_value = env.hex_to_linear_rgba(PREVIEW_BACKDROP)
    scene.render.resolution_x = scene.render.resolution_y = 384
    scene.render.image_settings.file_format = 'PNG'
    for resident, assets in ASSETS.items():
        source = ROOT / 'assets/source/residents-errands' / resident
        previews = source / 'previews'
        source.mkdir(parents=True, exist_ok=True)
        previews.mkdir(parents=True, exist_ok=True)
        metadata = {'paletteVersion': 'astral-sanctum-v2', 'blenderVersion': bpy.app.version_string,
                    'colorSpace': 'FLOAT_COLOR COLOR_0: sRGB to linear once, one linear AO multiplication',
                    'origin': 'ground center; glTF Y-up', 'targetAssetReuse': MAPPING[resident], 'assets': {}}
        for name, (builder, dims) in assets.items():
            key = f'prop-{resident}-{name}'
            p = env.PartBuilder()
            p.add_sphere = functools.partial(p.add_sphere, smooth=False)
            builder(p)
            raw = craft.check_stretch(key, p, dims)
            obj = p.build_combined_object(key, dims)
            glb = Path(env.export_asset_glb(obj, key))
            gltf = read_glb(glb)
            primitives = [v for mesh in gltf['meshes'] for v in mesh['primitives']]
            assert primitives and all('KHR_draco_mesh_compression' in v.get('extensions', {}) and 'COLOR_0' in v['attributes'] for v in primitives)
            triangles = sum(gltf['accessors'][v['indices']]['count'] // 3 for v in primitives)
            limit = {'horn': 2710, 'bell': 2180, 'book': 920, 'bucket-empty': 1200, 'bucket-sand': 1340}.get(name, 700)
            assert 0 < triangles <= limit and glb.stat().st_size <= 40960, (key, triangles, glb.stat().st_size)
            positions = [gltf['accessors'][v['attributes']['POSITION']] for v in primitives]
            lo = [min(a['min'][i] for a in positions) for i in range(3)]
            hi = [max(a['max'][i] for a in positions) for i in range(3)]
            assert all(abs(hi[i] - lo[i] - (dims[0], dims[2], dims[1])[i]) < .001 for i in range(3)) and abs(lo[1]) < .001
            verification = env.verify_glb_colors(str(glb), key, obj['used_palette_colors'])
            span = max(dims)
            target = Vector((0, 0, dims[2] * .48))
            camera.location = target + Vector((2.8, -2.8, 2.3)) * span
            camera.rotation_euler = (target - camera.location).to_track_quat('-Z', 'Y').to_euler()
            for view, zoom in (('overview', 2.6), ('close', 1.55)):
                camera.data.ortho_scale = span * zoom
                scene.render.filepath = str(previews / f'{key}-{view}.png')
                bpy.ops.render.render(write_still=True)
            path = f'assets/abraxas/environment/{key}.glb'
            metadata['assets'][key] = {'path': path, 'triangles': triangles, 'bytes': glb.stat().st_size,
                'maxTriangles': limit, 'maxBytes': 40960,
                'bounds': {'width': round(hi[0]-lo[0], 4), 'depth': round(hi[2]-lo[2], 4), 'height': round(hi[1]-lo[1], 4), 'minY': round(lo[1], 4), 'maxY': round(hi[1], 4)},
                'rawBuildSize': list(raw), 'collision': [], 'colorVerification': verification,
                'manifestDraft': {'path': path, 'scale': 1, 'collision': []},
                'preview': f'assets/source/residents-errands/{resident}/previews/{key}-overview.png',
                'closePreview': f'assets/source/residents-errands/{resident}/previews/{key}-close.png'}
            bpy.data.objects.remove(obj, do_unlink=True)
            print(f'[OK] {key} | tri={triangles}/{limit} | bytes={glb.stat().st_size}/40960')
        metadata['totalBytes'] = sum(v['bytes'] for v in metadata['assets'].values())
        (source / 'asset-metadata.json').write_text(json.dumps(metadata, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


if __name__ == '__main__':
    main()
