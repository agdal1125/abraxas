# -*- coding: utf-8 -*-
"""Builds the sanctum errand crafts for Sola, Selen and Tors with the environment kit.

    blender -b --python-exit-code 1 -P assets/source/residents-errands/lumi/build_resident_props.py

File names, ids, origins, contract sizes and placements are fixed by the game. The circle, triangle and square outlines
are the puzzles' reading and stay exact.
"""
import math
import sys
from pathlib import Path

SOURCE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(SOURCE))
sys.dont_write_bytecode = True

import sanctum_craft as craft
from sanctum_craft import P, asterism, bar, front_star, slab, star, studs
from sanctum_kit import lerp, ngon, outline_offset, rect, smoothstep, star as star_outline

ALONG_X = (0.0, math.pi / 2, 0.0)
SHAPES = ('circle', 'triangle', 'square')


def shape(kind, half, at=(0.0, 0.0)):
    """Puzzle outline. `half` is the radius of the circle, half the side of the square, the reach of the triangle."""
    if kind == 'circle':
        return ngon(32, half, at=at)
    if kind == 'triangle':
        return ngon(3, half, phase=math.pi / 2, at=at)
    return rect(half, half, 0.0, at)


def socket(p, kind, x, y, tone):
    # Recessed-looking seat: a gold rim standing around the dark shape.
    seat = shape(kind, {'circle': .0315, 'triangle': .0364, 'square': .028}[kind], (x, y))
    p.prism(outline_offset(seat, .0065), .072, .0800, P['vein'], bevel=.0025)
    p.prism(seat, .074, .0815, tone, bevel=.0008)


def subject(p, i, x, y):
    # Selen's three shelves: a sprout, a ladle and a star over the same three seats.
    if i == 0:
        bar(p, (x, y - .036), (x, y + .030), .009, .080, .010, P['teal_deep'])
        for side, reach, base in ((-1, .034, -.006), (1, .036, .006)):
            leaf = [(x, y + base - .004), (x + side * reach * .55, y + base + .002), (x + side * reach, y + base + .024), (x + side * reach * .45, y + base + .022), (x, y + base + .008)]
            p.prism(leaf, .080, .0925, P['teal_deep'], bevel=.003)
        star(p, 4, .012, .006, .082, .095, P['vein_light'], at=(x, y + .034))
    elif i == 1:
        bar(p, (x - .036, y), (x + .016, y), .011, .080, .011, P['vein_light'])
        p.lathe([(.017, .080), (.020, .088), (.016, .093), (.010, .0905), (0.0, .089)], (x + .022, y, 0), P['vein_light'], n=16, crease=40.0)
    else:
        star(p, 4, .040, .013, .080, .092, P['vein_light'], at=(x, y))
        star(p, 4, .015, .007, .090, .095, P['star'], at=(x, y), turn=math.pi / 4)


def board(p, kind):
    # Constellation slab: stepped slate bed with bronze corner irons, porcelain face inside a gold fillet, gold lines
    # joining the seats and a star stud in each corner. The pieces rest on the face, so nothing stands above it.
    slab(p, .68, .40, 0, .040, P['slate_deep'], cut=.06, bevel=.007)
    slab(p, .664, .384, .036, .062, P['slate_dark'], cut=.055, bevel=.007)
    slab(p, .626, .346, .056, .0745, P['vein'], cut=.046, bevel=.003)
    slab(p, .610, .330, .060, .0770, P['pearl'], cut=.042, bevel=.003)
    for sx in (-1, 1):
        for sy in (-1, 1):
            with p.at((sx * .311, sy * .171, .021), (0, 0, math.atan2(sy, sx))):
                p.box((.010, .062, .026), (.0015, 0, 0), P['bronze'], bevel=.003)
                p.ball(.006, (.007, 0, 0), P['vein_light'], n=8, m=4)
            star(p, 4, .026, .009, .076, .0805, P['vein_light'], at=(sx * .270, sy * .131), turn=0, bevel=.002)
    rows = (0,) if kind == 'or' else (-1, 1)
    sockets = [((i - 1) * .19, row * .085) for row in rows for i in range(3)]
    path = sockets if kind == 'or' else sockets[:3] + sockets[3:][::-1]
    for a, b in zip(path, path[1:]):
        bar(p, a, b, .008, .0765, .0025, P['vein'])
    for (ax, ay), (bx, by) in zip(path, path[1:]):
        star(p, 4, .012, .005, .0765, .0805, P['vein_light'], at=((ax + bx) / 2, (ay + by) / 2), bevel=.002)
    for row in rows:
        for i, name in enumerate(SHAPES):
            socket(p, name, (i - 1) * .19, row * .085, P['lavender_deep'] if kind == 'echo' else P['slate_deep'])
            if kind == 'echo':
                subject(p, i, (i - 1) * .19, row * .085)
    if kind != 'echo':
        # The contract height is the tip of these four jewels.
        for sx in (-1, 1):
            for sy in (-1, 1):
                p.lathe([(.007, .078), (.006, .083), (0.0, .085)], (sx * .270, sy * .131, 0), P['star'], n=8, crease=50.0)


def ornament(p, kind):
    # Constellation ornament: dark outline, gold rim, lavender body with gold studs and a raised star-cream core, all
    # in the same shape.
    if kind == 'triangle':
        outline = [(-.075, -.075), (.075, -.075), (0.0, .075)]
        spots = ((-.043, -.0545), (.043, -.0545), (0.0, .031))
        core, middle = -.0285, (0.0, -.0286)
    elif kind == 'square':
        outline = rect(.075, .075, 0.0)
        spots = [(x * .046, y * .046) for x in (-1, 1) for y in (-1, 1)]
        core, middle = -.043, (0.0, 0.0)
    else:
        outline = ngon(36, .075)
        spots = [(math.cos(i * math.tau / 8) * .046, math.sin(i * math.tau / 8) * .046) for i in range(8)]
        core, middle = -.043, (0.0, 0.0)
    p.prism(outline, 0, .0125, P['night'], bevel=.0025)
    p.prism(outline_offset(outline, -.0075), .010, .0205, P['vein_light'], bevel=.003)
    p.prism(outline_offset(outline, -.0150), .016, .0275, (P['lavender_deep'], P['lavender_deep'], P['lavender']), bevel=.004)
    p.prism(outline_offset(outline, core), .025, .0325, P['star'], bevel=.004)
    if kind != 'triangle':
        star(p, 4, .017, .007, .031, .035, P['vein_light'], at=middle, bevel=.002)
    else:
        p.ball(.0045, (*middle, .0325), P['vein_light'], n=8, m=4, scale=(1, 1, .55))
    studs(p, spots, .0275, .0040 if kind == 'triangle' else .0050, P['vein_light'])


def wheel(p, kind):
    # Orrery wheel: bronze rim with a gold fillet, eight verdigris star teeth in gold collars, four tapered spokes and a
    # pale hub that carries the dark shape.
    p.lathe([(.058, .003), (.061, 0.0), (.084, 0.0), (.088, .004), (.088, .031), (.084, .035), (.061, .035), (.058, .032)], (0, 0, 0), P['bronze'], n=40, crease=40.0, caps=(False, False))
    p.lathe([(.0585, .030), (.0585, .006)], (0, 0, 0), P['bronze_dark'], n=40, caps=(False, False))
    p.lathe([(.078, .034), (.077, .0375), (.069, .0375), (.068, .034)], (0, 0, 0), P['vein'], n=40, crease=40.0, caps=(False, False))
    for i in range(8):
        with p.at((0, 0, 0), (0, 0, i * math.tau / 8)):
            p.prism([(.084, -.014), (.108, -.025), (.135, 0.0), (.108, .025), (.084, .014)], .003, .0325, (P['teal_deep'], P['teal_deep'], P['teal']), bevel=.005, base_bevel=.003)
            p.box((.009, .034, .037), (.0885, 0, .0185), P['vein_light'], bevel=.0025)
    for i in range(4):
        with p.at((0, 0, 0), (0, 0, i * math.tau / 4)):
            p.prism([(.030, -.011), (.066, -.006), (.066, .006), (.030, .011)], .006, .029, P['bronze_dark'], bevel=.004)
    p.lathe([(.040, .002), (.044, .006), (.044, .030), (.050, .035), (.052, .039), (.050, .043), (.047, .0435)], (0, 0, 0), P['vein_light'], n=32, crease=40.0)
    # The contract height is the top of the dark shape.
    p.prism(shape(kind, {'circle': .034, 'triangle': .039, 'square': .030}[kind]), .042, .050, P['night'], bevel=.0008)


def notice(p):
    # Bundle of starlight notices: loose pearl sheets under a lavender one with a gold three-star line, tied by a deep
    # lavender ribbon and closed with a gold star seal.
    for i, (turn, tone) in enumerate(((.05, P['pearl_cool']), (-.035, P['pearl']), (.02, P['pearl_cool']))):
        with p.at((0, -.004, 0), (0, 0, turn)):
            slab(p, .236, .154, i * .009, i * .009 + .0078, tone, cut=.022, bevel=.002)
    slab(p, .236, .158, .027, .043, P['lavender'], cut=.026, at=(.006, .004), bevel=.004)
    slab(p, .214, .136, .0425, .0440, P['lavender_deep'], cut=.020, at=(.006, .004), bevel=0)
    slab(p, .206, .128, .0428, .0450, P['lavender'], cut=.018, at=(.006, .004), bevel=0)
    p.box((.040, .180, .049), (-.045, 0, .0245), P['lavender_deep'], bevel=.004)
    for x in (-.060, -.030):
        p.box((.005, .1805, .0495), (x, 0, .0249), P['vein'], bevel=.001)
    p.lathe([(.031, .046), (.034, .052), (.031, .057), (.024, .056)], (-.045, 0, 0), P['vein'], n=24, crease=40.0, flute=lambda i, t: 1.0 + .03 * math.sin(i * 2.4))
    star(p, 8, .025, .014, .054, .065, P['star'], at=(-.045, 0), bevel=.004)
    asterism(p, ((.022, -.030), (.064, .032), (.098, -.022)), .0445, P['vein_light'], P['star'], width=.006, height=.0035, size=.017)


def horn(p):
    # Resonance conch: a pearl shell that really winds (pointed spire, swollen body, tapered canal) with a gold line in
    # the groove, a flared lavender lip around a dark mouth on the camera side, crown knobs and a slate cradle.
    turns, cols = 4.2, 20
    axis = .112

    def radius(s, turn):
        # s runs from the spire tip to the canal; the whorls shift by one groove per turn.
        body = .006 + .099 * smoothstep(0.0, 1.0, s / .60) if s < .60 else lerp(.105, .010, smoothstep(0.0, 1.0, (s - .60) / .40))
        u = (turns * (1.0 - (1.0 - min(1.0, s / .72)) ** 1.35) + turn) % 1.0
        ridge = abs(math.sin(math.pi * u)) ** .55
        return body * (1.0 - .17 * (1.0 - ridge) * smoothstep(0.0, .1, .74 - s))

    rows = 34
    rings = []
    for k in range(rows + 1):
        s = k / rows
        x = lerp(-.155, .155, s)
        rings.append([(x, math.sin(j * math.tau / cols) * radius(s, j / cols) * .93, axis - .012 * s + math.cos(j * math.tau / cols) * radius(s, j / cols)) for j in range(cols)])
    p.skin(rings, P['pearl'], crease=48.0)
    # Gold wire laid in the groove of the first whorls, so it follows the winding instead of floating around it.
    wire = []
    for step in range(cols * 2 + 1):
        turn = step / cols
        groove = next(k for k in (i / 400 for i in range(400)) if turns * (1.0 - (1.0 - min(1.0, k / .72)) ** 1.35) + turn % 1.0 >= math.floor(turn) + 1.0 + (turn % 1.0 > 0))
        a, r = turn * math.tau, radius(groove, turn % 1.0) + .0025
        wire.append((lerp(-.155, .155, groove), math.sin(a) * r * .93, axis - .012 * groove + math.cos(a) * r))
    p.tube(wire, .0042, P['vein'], n=6)
    with p.at((.040, 0, .100), (math.pi / 2, 0, 0)):
        p.lathe([(.046, .060), (.050, .092), (.058, .108), (.068, .122), (.076, .131), (.074, .1335), (.064, .127), (.054, .114), (.048, .101)], (0, 0, 0), (P['lavender_deep'], P['lavender'], P['lavender']), n=28, sxy=(1.0, .78), crease=60.0, caps=(False, False))
        p.lathe([(.0485, .1020), (.030, .0995), (0.0, .0990)], (0, 0, 0), P['night'], n=28, sxy=(1.0, .78), crease=60.0, caps=(False, False))
        p.lathe([(.0735, .1275), (.0785, .1290), (.0775, .1335), (.0715, .1330)], (0, 0, 0), P['vein_light'], n=28, sxy=(1.0, .78), crease=60.0, caps=(False, False))
    for x, z, r, lean in ((-.034, .176, .013, -.30), (.000, .196, .016, -.10), (.040, .198, .016, .12), (.076, .178, .013, .38)):
        p.lathe([(r, -.004), (r * .72, .010), (r * .20, .024), (0.0, .027)], (x, 0, z), P['lavender_deep'], n=8, rot=(0.0, lean, 0.0), crease=50.0)
    slab(p, .160, .120, 0, .020, P['slate_deep'], cut=.022, bevel=.005)
    for x in (-.052, .056):
        saddle = [(-.050, .016), (.050, .016), (.050, .070), (.040, .076), (.022, .050), (0.0, .043), (-.022, .050), (-.040, .076), (-.050, .070)]
        with p.at((x, 0, 0), (math.pi / 2, 0, math.pi / 2)):
            p.prism(saddle, -.010, .010, P['slate_dark'], bevel=.003)
        for y in (-.045, .045):
            p.ball(.008, (x, y, .076), P['vein'], n=8, m=6)


def spool(p, y, thread, turns=8):
    # Wound thread between two flanges with a pale hub cap; the ridges are the turns of thread.
    profile = []
    for i in range(turns):
        x0 = lerp(-.109, .109, i / turns)
        x1 = lerp(-.109, .109, (i + 1) / turns)
        profile += [(.0295, x0 + .002), (.0345, lerp(x0, x1, .30)), (.0345, lerp(x0, x1, .70)), (.0295, x1 - .002)]
    p.lathe(profile, (0, y, .046), thread, n=14, rot=ALONG_X, crease=60.0, caps=(False, False))
    for side in (-1, 1):
        p.cyl(.046, .046, .020, (side * .120, y, .046), P['slate_dark'], n=20, rot=ALONG_X, bevel=.005)
        p.cyl(.020, .020, .012, (side * .129, y, .046), P['vein'], n=12, rot=ALONG_X, bevel=.003)


def material(p):
    # Star-thread spools: two wound lavender spools and a pearl cloth roll, tied with a gold band and a star.
    spool(p, -.039, P['lavender'])
    spool(p, .039, P['lavender_deep'])
    spiral = [(.0355 - .004 * (i / 20) + (.0045 if i == 0 else 0.0)) for i in range(20)]
    p.skin([[(x, math.cos(i * math.tau / 20 + .6) * r * k, .101 + math.sin(i * math.tau / 20 + .6) * r * k) for i, r in enumerate(spiral)] for x, k in ((-.104, .90), (-.100, 1.0), (.100, 1.0), (.104, .90))], P['pearl_cool'], crease=40.0)
    for side in (-1, 1):
        p.lathe([(.026, 0.0), (.026, .0035), (.018, .0035), (.018, .001), (.010, .001), (.010, .0035), (0.0, .0035)], (side * .1035, 0, .101), P['lavender'], n=16, rot=(0, side * math.pi / 2, 0), crease=40.0, caps=(False, False))
    loop = []
    for (cy, cz, r), a0, a1 in (((0.0, .101, .0385), 28, 152), ((-.039, .046, .0385), 152, 270), ((.039, .046, .0385), 270, 388)):
        loop += [(0.0, cy + math.cos(math.radians(lerp(a0, a1, i / 6))) * r, cz + math.sin(math.radians(lerp(a0, a1, i / 6))) * r) for i in range(7)]
    p.sweep(loop, rect(.0025, .013, .001), P['vein_light'], side=(1.0, 0.0, 0.0), closed=True, crease=50.0)
    star(p, 4, .026, .010, .134, .144, P['star'], bevel=.004)


def score(p):
    # Constellation score: a slate sheet rolled onto two turned gold rods, three faint staff lines and five star notes
    # joined by gold melody lines.
    sheet = [(-.106, .0290), (-.098, .0250), (-.086, .0235), (.086, .0235), (.098, .0250), (.106, .0290)]
    under = [(x, max(0.0, z - .0235)) for x, z in sheet[::-1]]
    with p.at((0, 0, 0), (math.pi / 2, 0, 0)):
        p.prism([(x, z) for x, z in under] + sheet, -.084, .084, P['slate_deep'], bevel=.002, crease=30.0)
    for x in (-.1165, .1165):
        profile = [(0.0, -.095), (.008, -.093), (.010, -.088), (.006, -.083), (.0155, -.080), (.0185, -.076), (.0185, -.066), (.0160, -.062), (.0160, .062), (.0185, .066), (.0185, .076), (.0155, .080), (.006, .083), (.010, .088), (.008, .093), (0.0, .095)]
        p.lathe(profile, (x, 0, .0195), P['vein'], n=16, rot=(math.pi / 2, 0, 0), crease=40.0)
    for y in (-.050, 0, .050):
        p.box((.170, .0045, .003), (0, y, .0243), P['slate_light'], bevel=.001)
    for y in (-.072, .072):
        p.box((.170, .003, .003), (0, y, .0240), P['vein'], bevel=.001)
    asterism(p, ((-.075, -.050), (-.035, 0), (.005, .050), (.042, -.025), (.078, .025)), .0245, P['vein_light'], P['star'], width=.006, height=.004, size=.018)


def book(p):
    # Record stone: a layered slate tablet with a gold seam, two lavender binding bands, a night-sky face that carries a
    # gold three-star constellation and a gold clasp. The dark face keeps it from reading as a white tile.
    slab(p, .268, .198, 0, .021, P['slate_dark'], cut=.034, bevel=.005, base=.003)
    slab(p, .256, .186, .018, .029, P['vein'], cut=.030, bevel=.001)
    slab(p, .264, .194, .026, .053, P['slate'], cut=.033, bevel=.007)
    slab(p, .170, .148, .050, .0585, P['vein_light'], cut=.024, at=(.027, 0), bevel=.003)
    slab(p, .156, .134, .052, .0605, P['night'], cut=.020, at=(.027, 0), bevel=0)
    for x in (-.093, -.072):
        p.box((.012, .200, .058), (x, 0, .029), P['lavender_deep'], bevel=.004)
    asterism(p, ((-.026, -.036), (.030, .026), (.080, -.028)), .0595, P['vein_light'], P['star'], width=.007, height=.004, size=.021)
    studs(p, ((-.032, .048), (.086, .046), (.036, -.050)), .0605, .0035, P['star'])
    p.box((.010, .050, .044), (.1300, 0, .030), P['vein_light'], bevel=.003)
    p.box((.026, .040, .010), (.1220, 0, .0555), P['vein_light'], bevel=.003)
    p.lathe([(.010, .058), (.011, .064), (.007, .071), (0.0, .075)], (.1200, 0, 0), P['amber_soft'], n=10, crease=30.0)


def bucket(p, filled):
    # Star-sand jar: stepped slate foot, fluted verdigris belly under a gold shoulder band with star studs, bronze ear
    # loops, slate neck and a rolled gold lip. Empty shows a dark mouth, filled a heaped mound of pale star sand.
    p.lathe([(.086, 0.0), (.096, .004), (.098, .014), (.090, .022), (.094, .030)], (0, 0, 0), P['slate_dark'], n=28, crease=40.0)
    lobe = (1.0, .985, .955, .985)
    p.lathe([(.092, .026), (.112, .052), (.132, .086), (.143, .116), (.146, .140)], (0, 0, 0), P['teal_deep'], n=32, crease=50.0, flute=lambda i, t: lobe[i % 4], caps=(False, False))
    p.lathe([(.146, .150), (.140, .176), (.122, .208), (.098, .238), (.082, .254)], (0, 0, 0), P['teal_deep'], n=32, crease=50.0, flute=lambda i, t: lobe[i % 4], caps=(False, False))
    p.lathe([(.140, .126), (.148, .130), (.150, .145), (.148, .160), (.140, .164)], (0, 0, 0), P['vein_light'], n=32, crease=42.0, caps=(False, False))
    for i in range(8):
        a = (i + .5) * math.tau / 8
        with p.at((math.cos(a) * .1455, math.sin(a) * .1455, .145), (0, 0, a + math.pi / 2)):
            with p.at((0, 0, 0), (math.pi / 2, 0, 0)):
                p.prism(star_outline(4, .017, .007), 0, .0050, P['star'], bevel=.002)
    p.lathe([(.080, .246), (.090, .251), (.089, .259), (.070, .264)], (0, 0, 0), P['vein'], n=28, crease=42.0, caps=(False, False))
    p.lathe([(.078, .256), (.072, .276), (.076, .300), (.088, .314)], (0, 0, 0), P['slate_dark'], n=28, crease=60.0, caps=(False, False))
    p.lathe([(.086, .308), (.098, .314), (.102, .324), (.098, .335), (.088, .338), (.080, .332), (.078, .318)], (0, 0, 0), P['vein_light'], n=32, crease=55.0, caps=(False, False))
    for side in (-1, 1):
        # Ear loop from the shoulder up to the gold collar.
        a, b, c, d = (.106, .198), (.154, .206), (.158, .284), (.084, .257)
        ear = []
        for t in (i / 10 for i in range(11)):
            k = (1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3
            ear.append((side * sum(w * q[0] for w, q in zip(k, (a, b, c, d))), 0.0, sum(w * q[1] for w, q in zip(k, (a, b, c, d)))))
        p.tube(ear, .0085, P['bronze'], n=8)
    if not filled:
        p.lathe([(.081, .322), (.074, .300), (0.0, .296)], (0, 0, 0), P['night'], n=28, crease=60.0, caps=(False, False))
        return
    p.lathe([(.082, .326), (.070, .338), (.044, .346), (.020, .3495), (0.0, .350)], (0, 0, 0), P['pearl_cool'], n=24, crease=80.0, flute=lambda i, t: 1.0 + .03 * math.sin(i * 1.7), caps=(False, False))
    for x, y, z, size, tone in ((.028, .018, .3445, .015, 'lavender'), (-.034, -.018, .3430, .014, 'lavender'), (.010, -.046, .3405, .013, 'vein_light'), (-.018, .044, .3410, .012, 'vein_light')):
        star(p, 4, size, size * .42, z - .004, z + .0055, P[tone], at=(x, y), turn=x * 40, bevel=.002)


def sand(p):
    # Galaxy sand heap in a low slate basin with a gold rim: a rippled pale mound, a lavender side drift, gold glints
    # and a few star crystals half buried.
    oval = (1.0, .75)
    p.lathe([(.166, 0.0), (.178, .004), (.180, .016), (.175, .024), (.164, .0265), (.154, .022), (.150, .012)], (0, 0, 0), P['slate_dark'], n=36, sxy=oval, crease=50.0, caps=(False, False))
    p.lathe([(.168, .0245), (.172, .0285), (.166, .0300), (.161, .0255)], (0, 0, 0), P['vein'], n=36, sxy=oval, crease=50.0, caps=(False, False))
    ripple = lambda i, t: 1.0 + .035 * math.sin(i * math.tau / 36 * 5 + t * 5.0) * math.sin(math.pi * min(1.0, t + .1))
    p.lathe([(.156, .010), (.140, .020), (.112, .040), (.080, .064), (.048, .084), (.022, .094), (0.0, .097)], (-.010, -.004, 0), P['pearl_cool'], n=36, sxy=(1.0, .72), crease=60.0, flute=ripple, caps=(False, False))
    p.lathe([(.074, .012), (.062, .026), (.040, .044), (.018, .054), (0.0, .056)], (.082, .030, 0), P['lavender'], n=24, sxy=(1.0, .82), crease=60.0, flute=lambda i, t: 1.0 + .04 * math.sin(i * 1.3 + t * 4), caps=(False, False))
    for x, y, z, size in ((-.012, -.006, .094, .020), (-.066, -.036, .046, .016), (.044, -.052, .038, .017), (-.052, .034, .050, .014)):
        star(p, 4, size, size * .42, z - .010, z + .006, P['vein_light'], at=(x, y), turn=x * 30, bevel=.003)
    for x, y, z, r, h, lean in ((.098, -.034, .016, .012, .040, (.25, .35)), (.112, -.022, .014, .009, .030, (.05, .55)), (-.112, .012, .018, .011, .036, (-.10, -.45))):
        with p.at((x, y, z), (lean[0], lean[1], 0)):
            p.lathe([(r * .8, -.008), (r, h * .55), (0.0, h)], (0, 0, 0), (P['lavender_deep'], P['lavender']), n=6, crease=20.0)


def bell(p):
    # Crystal resonance bell: slate ring base, gold lip, a flared twelve-facet lavender body with gold ribs and a star,
    # pearl shoulder, and a bronze loop on a turned crown.
    p.lathe([(.140, 0.0), (.148, .004), (.150, .014), (.146, .026), (.134, .030)], (0, 0, 0), P['slate_dark'], n=40, crease=42.0)
    p.lathe([(.130, .028), (.137, .032), (.139, .041), (.134, .050), (.122, .052)], (0, 0, 0), P['vein_light'], n=40, crease=42.0)
    phase = math.pi / 12 + math.pi / 2
    wall = [(.124, .048), (.112, .070), (.100, .100), (.091, .130), (.083, .160), (.070, .186)]
    p.lathe(wall, (0, 0, 0), (P['lavender_deep'], P['lavender'], P['lavender']), n=12, phase=phase, crease=16.0, caps=(False, False))
    for i in range(12):
        a = phase + i * math.tau / 12
        p.tube([(math.cos(a) * r * 1.004, math.sin(a) * r * 1.004, z) for r, z in wall], .0032, P['vein'], n=5)
    front_star(p, .030, 0, -.0935, .112, P['star'], depth=.010, lean=-.26)
    p.lathe([(.074, .180), (.077, .187), (.072, .194)], (0, 0, 0), P['vein_light'], n=32, crease=42.0, caps=(False, False))
    p.lathe([(.070, .190), (.064, .202), (.046, .212), (.024, .217), (.018, .222), (.021, .228), (.012, .233)], (0, 0, 0), P['pearl_cool'], n=28, crease=50.0)
    p.ring(.0165, .008, .009, (0, 0, .2495), P['bronze'], n=18, rot=(math.pi / 2, 0, 0))


def diagram(p):
    # Lantern constellation chart: stepped slate bed, porcelain face in a gold fillet, teal branch lines in gold-edged
    # grooves, gold star nodes, an amber lantern in a bronze frame and star studs at the corners.
    slab(p, .54, .36, 0, .030, P['slate_deep'], cut=.05, bevel=.006)
    slab(p, .526, .346, .027, .049, P['slate_dark'], cut=.046, bevel=.006)
    slab(p, .496, .316, .045, .0585, P['vein'], cut=.040, bevel=.002)
    slab(p, .482, .302, .048, .0605, P['pearl'], cut=.036, bevel=.002)
    for a, b in (((-.12, -.115), (-.12, .115)), ((-.125, .090), (.125, .090)), ((.11, -.060), (.11, .100))):
        bar(p, a, b, .034, .0600, .0020, P['vein'])
        bar(p, a, b, .024, .0605, .0125, P['teal_deep'])
    for x in (-.12, .11):
        star(p, 8, .034, .018, .064, .076, P['vein_light'], at=(x, .09))
        star(p, 4, .016, .007, .074, .080, P['star'], at=(x, .09))
    # The gold link of the finished errand is laid at this height between the left line and the lamp.
    lamp = (.11, -.08, 0)
    p.lathe([(.064, .060), (.066, .066), (.060, .071)], lamp, P['bronze'], n=6, crease=30.0)
    p.lathe([(.056, .068), (.056, .078), (.040, .084), (.024, .0855)], lamp, P['amber_soft'], n=6, crease=20.0)
    star(p, 4, .026, .011, .083, .090, P['star'], at=(.11, -.08))
    for sx in (-1, 1):
        for sy in (-1, 1):
            star(p, 4, .022, .008, .0600, .0645, P['vein_light'], at=(sx * .205, sy * .115), turn=0, bevel=.002)


ASSETS = {
    'lumi': {
        'notice': (notice, (.25, .18, .065), 2000), 'horn': (horn, (.31, .24, .22), 4500),
        'material': (material, (.27, .17, .14), 4500), 'score': (score, (.27, .19, .04), 2000),
        'decoration-board': (lambda p: board(p, 'lumi'), (.68, .40, .085), 3500),
        **{f'decoration-{s}': (lambda p, s=s: ornament(p, s), (.15, .15, .035), 1500) for s in SHAPES},
    },
    'echo': {'book': (book, (.27, .20, .075), 1500), 'books-board': (lambda p: board(p, 'echo'), (.68, .40, .095), 4000)},
    'or': {
        'bucket-empty': (lambda p: bucket(p, False), (.30, .30, .35), 4000),
        'bucket-sand': (lambda p: bucket(p, True), (.30, .30, .35), 4000), 'sand': (sand, (.36, .27, .10), 2500),
        'gear-board': (lambda p: board(p, 'or'), (.68, .40, .085), 3500),
        **{f'gear-{s}': (lambda p, s=s: wheel(p, s), (.27, .27, .05), 3000) for s in SHAPES},
        'bell': (bell, (.30, .30, .27), 3500), 'lantern-diagram': (diagram, (.54, .36, .09), 2000),
    },
}

MAPPING = {
    'lumi': {'lumi-horn': 'prop-lumi-horn', 'lumi-notices': 'prop-lumi-notice',
        'lumi-ribbon-source': 'prop-lumi-material', 'lumi-field-source': 'prop-lumi-material',
        'lumi-score-new': 'prop-lumi-score', 'lumi-score-old': 'prop-lumi-score',
        'lumi-decoration-board': 'prop-lumi-decoration-board',
        'circle-1/circle-2': 'prop-lumi-decoration-circle', 'triangle-1/triangle-2': 'prop-lumi-decoration-triangle',
        'square-1/square-2': 'prop-lumi-decoration-square',
        'lumi-rest/lumi-stage-workbench': 'prop-moka-dropoff',
        'lumi-table-alone/lumi-table-together': 'bench; role display',
        'lumi-card-new/lumi-card-traditional/lumi-welcome-postcard': 'prop-lumi-notice; role display'},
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


def main():
    camera = craft.pipeline.setup_preview_studio(craft.PREVIEW_BACKDROP)
    for resident, assets in ASSETS.items():
        records = {}
        for name, (builder, dims, budget) in assets.items():
            key = f'prop-{resident}-{name}'
            shots = {view: SOURCE / resident / 'previews' / f'{key}-{view}.png' for view in ('overview', 'close')}
            records[key] = {**craft.build_prop(key, builder, dims, budget, camera, [(shots['overview'], 2.6), (shots['close'], 1.55)]),
                            'preview': shots['overview'].relative_to(craft.ROOT).as_posix(),
                            'closePreview': shots['close'].relative_to(craft.ROOT).as_posix()}
        craft.write_metadata(SOURCE / resident, records, origin='ground center; glTF Y-up', targetAssetReuse=MAPPING[resident])


if __name__ == '__main__':
    main()
