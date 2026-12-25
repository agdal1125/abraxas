# -*- coding: utf-8 -*-
"""Builds Pomu's Hearth of Warmth ritual crafts with the environment kit.

    blender -b --python-exit-code 1 -P assets/source/moka-errand/build_moka_props.py

File names, ids, origins, contract sizes, collision and the 0.51 m set-down height are fixed by the game.
"""
import math
import sys
from pathlib import Path

SOURCE = Path(__file__).resolve().parent
sys.path.insert(0, str(SOURCE.parent / 'residents-errands'))
sys.dont_write_bytecode = True

import sanctum_craft as craft
from sanctum_craft import P, asterism, front_star, slab, star, studs
from sanctum_kit import lerp, rect, star as star_outline

PREVIEWS = SOURCE / 'previews'


def dream_seed(pb, at, radius, tones, kernel, squash=.80):
    # Eight plump gores under a star-cream kernel.
    x, y, z = at
    profile = [(0.0, -.96), (.52, -.80), (.92, -.34), (1.0, .02), (.88, .40), (.58, .72), (.30, .86)]
    pb.lathe([(r * radius, h * radius * squash) for r, h in profile], (x, y, z), tones, n=24, crease=70.0, flute=lambda i, t: 1.0 - .075 * (i % 3 == 0) * math.sin(math.pi * min(1.0, t)), caps=(False, False))
    pb.lathe([(.36 * radius, .78 * radius * squash), (.33 * radius, .92 * radius * squash), (.16 * radius, 1.02 * radius * squash), (0.0, 1.05 * radius * squash)], (x, y, z), kernel, n=12, crease=60.0, caps=(False, False))


def basket(pb):
    # Warmth cradle: a porcelain censer on a slate foot, a gold rim around a dark well with three dream seeds, and a
    # slate arch so it still carries like a basket.
    slab(pb, .24, .175, 0, .026, P['slate_dark'], cut=.055, bevel=.006)
    slab(pb, .205, .145, .022, .046, P['slate'], cut=.048, bevel=.005)
    bowl = rect(.150, .105, .040)
    pb.moulding(bowl, [(-.022, .040), (-.006, .052), (.014, .096), (.028, .150), (.034, .192)], (P['pearl_cool'], P['pearl']), crease=30.0)
    pb.moulding(bowl, [(-.007, .050), (.003, .054), (.006, .064), (-.001, .070)], P['vein'], caps=(False, False))
    pb.moulding(bowl, [(.024, .186), (.050, .194), (.050, .212), (.042, .220), (.016, .220), (.010, .210), (.010, .180)], P['vein_light'], caps=(False, False))
    slab(pb, .33, .24, .186, .196, P['night'], cut=.05, bevel=0)
    for x, size in ((-.095, .026), (0.0, .040), (.095, .026)):
        front_star(pb, size, x, -.121, .124, P['lavender_deep'], depth=.010, lean=.255)
    for x, y, z, r, tones, kernel in ((-.078, -.022, .238, .078, (P['amber_deep'], P['amber']), P['star']), (.074, -.018, .234, .070, (P['lavender_deep'], P['lavender']), P['star']), (.004, .060, .230, .058, (P['amber_deep'], P['amber_soft']), P['star'])):
        dream_seed(pb, (x, y, z), r, tones, kernel)
    points = [(math.cos(math.pi * i / 16) * .160, 0.0, .206 + math.sin(math.pi * i / 16) * .170) for i in range(17)]
    pb.tube(points, [lerp(.017, .012, math.sin(math.pi * i / 16)) for i in range(17)], (P['slate_deep'], P['slate_dark']), n=8)
    for i in (2, 5, 11, 14):
        a = math.pi * i / 16
        pb.ring(.0155, .008, .012, points[i], P['vein'], n=10, rot=(0.0, -a, 0.0))
    with pb.at((0.0, 0.0, .376), (math.pi / 2, 0.0, 0.0)):
        for flip in (1, -1):
            pb.skin([[(x, y, 0.0) for x, y in star_outline(4, .034, .013)], [(0.0, 0.0, .014 * flip)] * 8] if flip > 0 else [[(0.0, 0.0, -.014)] * 8, [(x, y, 0.0) for x, y in star_outline(4, .034, .013)]], P['star'], crease=20.0, caps=(False, False))


def display(pb):
    # Offering tier: two slate trestles tied by a verdigris stretcher, a porcelain slab with a scalloped gold lip and a
    # lavender crest. Tiers stack every 0.29 m; the slab top stays at 0.31 m.
    for x in (-.30, .30):
        pb.box((.115, .350, .030), (x, 0, .015), P['slate_deep'], bevel=.007)
        pb.box((.078, .310, .205), (x, 0, .128), P['slate_dark'], taper=(.80, .88), bevel=.009)
        pb.box((.098, .330, .030), (x, 0, .244), P['slate'], bevel=.007)
        front_star(pb, .032, x, -.143, .130, P['vein_light'], depth=.010, lean=-.09)
    pb.box((.54, .036, .036), (0, 0, .078), P['teal_deep'], bevel=.007, cuts=(3, 1, 1))
    pb.lathe([(.034, -.026), (.040, 0.0), (.034, .026)], (0, 0, .078), P['vein'], n=16, rot=(math.pi / 2, 0, 0), crease=40.0)
    slab(pb, .76, .372, .262, .310, P['pearl'], cut=.05, at=(0, -.006), bevel=.010, base=.008)
    # Scalloped lip hanging from the front edge.
    lip = [(-.335, .296)]
    for i in range(7):
        lip += [(-.335 + (i + k / 5) * .670 / 7, .272 - .016 * math.sin(math.pi * k / 5)) for k in range(0 if i == 0 else 1, 6)]
    with pb.at((0, 0, 0), (math.pi / 2, 0, 0)):
        pb.prism(lip + [(.335, .296)], .188, .200, P['vein'], bevel=.003)
    pb.box((.74, .026, .030), (0, .183, .325), P['lavender_deep'], bevel=.007, cuts=(4, 1, 1))
    for x in (-.24, -.12, 0, .12, .24):
        front_star(pb, .017 if x else .020, x, .171, .322, P['star'], depth=.007)
    for x in (-.33, .33):
        pb.ball(.015, (x, .183, .330), P['vein'], n=10, m=6)


def bread_round(pb):
    # Dream seed: eight plump amber gores with deep seams under a star-cream kernel.
    gore = (.84, .95, 1.0, 1.0, .95)
    pb.lathe([(.058, 0.0), (.092, .006), (.128, .034), (.141, .062), (.130, .088), (.098, .112), (.060, .124)], (0, 0, 0), (P['amber_deep'], P['amber'], P['amber']), n=40, crease=46.0, flute=lambda i, t: lerp(1.0, gore[i % 5], math.sin(math.pi * lerp(.12, .88, t))), caps=(False, False))
    pb.lathe([(.070, .108), (.068, .124), (.050, .134), (.030, .140), (0.0, .142)], (0, 0, 0), P['star'], n=16, crease=60.0, flute=lambda i, t: 1.0 if i % 2 else .88, caps=(False, False))
    star(pb, 4, .026, .010, .138, .150, P['vein'], bevel=.004)


def bread_long(pb):
    # Cloud confection: overlapping pearl and lavender puffs on a gold dish, so it reads as a cloud, not a bun.
    pb.lathe([(.110, 0.0), (.128, .004), (.132, .014), (.122, .020), (.100, .018)], (0, 0, 0), P['vein_light'], n=32, sxy=(1.55, .60), crease=42.0)
    for x, y, z, r, tones in ((-.150, .004, .046, .050, (P['lavender_deep'], P['lavender'])), (.152, -.002, .044, .048, (P['lavender_deep'], P['lavender'])), (-.086, -.012, .062, .064, (P['lavender'], P['pearl_cool'])), (.090, .008, .064, .066, (P['lavender'], P['pearl_cool'])), (.004, -.002, .074, .078, (P['lavender'], P['pearl_cool'], P['pearl'])), (-.044, .032, .070, .050, (P['lavender'], P['pearl_cool'])), (.050, -.030, .058, .048, (P['lavender'], P['pearl_cool']))):
        pb.ball(r, (x, y, z), tones, scale=(1.05, .84, .80), n=16, m=10)
    star(pb, 4, .024, .010, .130, .142, P['star'], bevel=.004)
    studs(pb, ((-.088, -.022), (.096, -.004)), .112, .010, P['vein'])


def crystal_ray(pb, azimuth, start, length, width, height, z, tones):
    # Diamond-section spike with a sharp ridge, lying outward.
    with pb.at((0, 0, z), (0, 0, azimuth)):
        rings = [[(x, y * w, h * w) for y, h in ((-width / 2, 0.0), (0.0, -height * .4), (width / 2, 0.0), (0.0, height * .6))] for x, w in ((start, .55), (start + length * .34, 1.0))]
        pb.skin([[(x, y, h) for x, y, h in ring] for ring in rings] + [[(start + length, 0.0, height * .1)] * 4], tones, crease=16.0)


def bread_flower(pb):
    # Starflower crystal: five long rays, five short ones between them and a cut hub.
    for i in range(5):
        a = math.pi / 2 + i * math.tau / 5
        crystal_ray(pb, a, .022, .126, .066, .070, .032, (P['lavender_deep'], P['lavender'], P['pearl_cool']))
        crystal_ray(pb, a + math.tau / 10, .022, .068, .050, .062, .040, (P['lavender_deep'], P['lavender']))
    pb.lathe([(.052, .034), (.056, .052), (.040, .070), (.030, .074)], (0, 0, 0), P['lavender_deep'], n=10, phase=math.pi / 2, crease=20.0, caps=(False, True))
    pb.lathe([(.032, .070), (.034, .080), (.020, .094), (0.0, .100)], (0, 0, 0), P['star'], n=10, crease=24.0, caps=(False, False))


def dropoff(pb):
    # Star pedestal: stepped slate plinth, a banded hexagonal shaft, a bronze capital and a porcelain top whose star
    # inlay is flush. The top stays flat at 0.51 m.
    slab(pb, .50, .36, 0, .030, P['slate_deep'], cut=.06, bevel=.007)
    slab(pb, .44, .31, .026, .058, P['slate_dark'], cut=.055, bevel=.007)
    slab(pb, .36, .25, .054, .090, P['slate'], cut=.05, bevel=.008)
    for sx in (-1, 1):
        for sy in (-1, 1):
            star(pb, 4, .018, .007, .056, .064, P['vein'], at=(sx * .186, sy * .122))
    phase = math.pi / 6
    pb.lathe([(.128, .086), (.132, .100), (.112, .118), (.106, .122), (.088, .384), (.098, .398)], (0, 0, 0), P['slate'], n=6, phase=phase, crease=24.0)
    for i in range(6):
        a = phase + (i + .5) * math.tau / 6
        with pb.at((math.cos(a) * .0795, math.sin(a) * .0795, .245), (0, 0, a + math.pi / 2)):
            pb.box((.056, .014, .170), (0, .004, 0), P['slate_dark'], rot=(-.06, 0, 0), bevel=.005)
            with pb.at((0, -.0025, 0), (math.pi / 2, 0, 0)):
                pb.prism(star_outline(4, .028, .011), 0.0, .009, P['star'], bevel=.004)
    for z, r in ((.142, .116), (.352, .102)):
        pb.lathe([(r - .010, z - .012), (r, z - .008), (r, z + .008), (r - .010, z + .012)], (0, 0, 0), P['vein_light'], n=6, phase=phase, crease=24.0, caps=(False, False))
    pb.moulding(rect(.150, .100, .040), [(-.030, .388), (-.004, .400), (.004, .414), (.018, .426), (.040, .436), (.040, .452)], P['bronze'])
    slab(pb, .54, .386, .448, .508, P['pearl'], cut=.06, at=(0, .007), bevel=.012, base=.010)
    # Gold inlay band around the edge, and a flush lavender star.
    pb.moulding(rect(.262, .186, .056, at=(0, .007)), [(.0065, .468), (.011, .471), (.011, .486), (.0065, .489)], P['vein'], caps=(False, False))
    star(pb, 4, .075, .026, .500, .510, P['lavender_deep'], turn=0, bevel=.002)
    star(pb, 4, .042, .016, .500, .510, P['lavender'], turn=math.pi / 4, bevel=.002)


def ledger(pb):
    # Promise tablet: slate bed, porcelain face, ruled gold lines, a vow of three stars and an amber seal.
    slab(pb, .28, .20, 0, .030, P['slate_dark'], cut=.035, bevel=.007)
    slab(pb, .25, .17, .026, .046, P['pearl'], cut=.028, bevel=.005)
    for y, w in ((.058, .190), (.042, .150)):
        pb.box((w, .007, .005), ((w - .190) / 2, y, .0475), P['vein'], bevel=.0015)
    asterism(pb, ((-.090, -.045), (-.040, .008), (.018, -.032)), .045, P['vein'], P['slate_deep'], size=.016)
    pb.lathe([(.038, .044), (.040, .050), (.034, .055), (.026, .053)], (.078, -.030, 0), P['amber_soft'], n=20, crease=40.0, flute=lambda i, t: 1.0 + .03 * math.sin(i * 2.6))
    star(pb, 4, .022, .009, .052, .060, P['star'], at=(.078, -.030))
    studs(pb, ((-.1165, -.0765), (.1165, -.0765), (-.1165, .0765), (.1165, .0765)), .030, .0065, P['vein'])


def plate(pb):
    # Nebula dish: slate foot, fluted porcelain bowl, gold rim, a night well and a star.
    pb.lathe([(.082, 0.0), (.088, .003), (.082, .012)], (0, 0, 0), P['slate_dark'], n=28, crease=40.0)
    pb.lathe([(.080, .010), (.118, .015), (.142, .025), (.150, .033)], (0, 0, 0), P['pearl'], n=40, crease=60.0, flute=lambda i, t: 1.0 - .02 * (i % 2) * t, caps=(False, False))
    pb.lathe([(.148, .031), (.150, .037), (.142, .040), (.128, .036)], (0, 0, 0), P['vein'], n=40, crease=42.0, caps=(False, False))
    pb.lathe([(.130, .037), (.110, .032), (.070, .030), (0.0, .030)], (0, 0, 0), (P['slate_deep'], P['night']), n=32, crease=80.0, caps=(False, False))
    star(pb, 5, .062, .026, .028, .037, P['star'], bevel=.004)
    for i in range(10):
        a = (i + .5) * math.tau / 10
        star(pb, 4, .010, .004, .031, .037, P['vein_light'], at=(math.cos(a) * .098, math.sin(a) * .098), bevel=.002)


def mold(pb):
    # Starlight mold: an eight-point slate star, a gold rim around a dark well and an amber pour with a raised heart.
    outer = star_outline(8, .130, .086)
    pb.prism(outer, 0, .050, (P['slate_dark'], P['slate']), bevel=.006)
    pb.prism(star_outline(8, .122, .080), .046, .060, P['vein_light'], bevel=.004)
    pb.prism(star_outline(8, .104, .066), .050, .0615, P['night'])
    pb.prism(star_outline(8, .082, .050), .056, .067, (P['amber_deep'], P['amber']), bevel=.006)
    star(pb, 4, .034, .014, .064, .070, P['star'], bevel=.003)


# Dimensions are Blender X, Y, Z; the exported glTF is Y-up.
ASSETS = {
    'basket': (basket, (.40, .29, .40), 4500, []),
    'display': (display, (.76, .40, .345), 2500, [{'type': 'box', 'x': 0, 'z': 0, 'halfX': .38, 'halfZ': .20}]),
    'bread-round': (bread_round, (.28, .28, .15), 1500, []),
    'bread-long': (bread_long, (.42, .16, .14), 2500, []),
    'bread-flower': (bread_flower, (.28, .28, .10), 1000, []),
    'dropoff': (dropoff, (.54, .40, .51), 2500, [{'type': 'box', 'x': 0, 'z': 0, 'halfX': .27, 'halfZ': .20}]),
    'ledger': (ledger, (.28, .20, .06), 1500, []),
    'plate': (plate, (.30, .30, .04), 2000, []),
    'mold': (mold, (.26, .26, .07), 1500, []),
}


def main():
    camera = craft.pipeline.setup_preview_studio(craft.PREVIEW_BACKDROP)
    records = {}
    for name, (builder, dims, budget, collision) in ASSETS.items():
        key = 'prop-moka-' + name
        records[key] = {**craft.build_prop(key, builder, dims, budget, camera, [(PREVIEWS / (key + '.png'), 1.65)], collision),
                        'preview': 'assets/source/moka-errand/previews/' + key + '.png'}
    craft.write_metadata(
        SOURCE, records,
        basketAttachment={'coordinateSystem': 'player local, glTF Y-up', 'offset': [0, .30, .30], 'scale': 1,
                          'status': 'initial proposal; verify player forward direction, clipping and face visibility in game'},
        displayStack={'count': [1, 3], 'stepY': .29, 'collision': 'one base footprint regardless of tier count'})


if __name__ == '__main__':
    main()
