"""Build the sanctum errand crafts for Sola, Selen and Tors with the environment geometry and export pipeline.

File names, ids, origins, contract sizes and placements are unchanged; only the craft forms change
(2026-12-05, T028 area B).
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
    'amber_soft': '#F2A65A',
    'slate_deep': '#423E63', 'slate_dark': '#5B567D', 'slate': '#746E96', 'slate_light': '#A6A0C4',
    'bronze_dark': '#8C6E4A', 'bronze': '#B08D57', 'teal_deep': '#2F7F86',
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
    # Bundle of starlight notices: a pearl tablet under a lavender one carrying a gold three-star line,
    # a deep lavender binding band and a gold star seal.
    craft.slab(p, .25, .17, 0, .025, P['pearl_cool'], cut=.03, at=(0, -.005))
    craft.slab(p, .23, .16, .025, .045, P['lavender'], cut=.03, at=(.008, .006))
    box(p, (.045, .18, .05), (-.04, 0, .025), 'lavender_deep')
    craft.star(p, 8, .032, .018, .05, .065, P['vein_light'], at=(-.04, 0))
    stars = ((.03, -.03), (.07, .03), (.1, -.02))
    for a, b in zip(stars, stars[1:]):
        craft.bar(p, a, b, .006, .046, .003, P['vein_light'])
    for x, y in stars:
        glint(p, .022, x, y, .048, 'star')


def horn(p):
    # Resonance conch: a pearl spiral shell (pointed spire, swollen body, tapered canal) with gold whorl bands,
    # a flared lavender lip with a gold edge on the camera side, lavender crown knobs, resting on a slate cradle.
    craft.slab(p, .14, .10, 0, .025, P['slate_deep'], cut=.02)
    for x in (-.05, .05):
        box(p, (.025, .09, .05), (x, 0, .045), 'slate_dark')
    craft.segment(p, (-.155, 0, .12), (-.06, 0, .115), .006, .06, P['pearl_cool'])
    craft.segment(p, (-.06, 0, .115), (.02, 0, .11), .06, .1, P['pearl'])
    craft.segment(p, (.02, 0, .11), (.1, 0, .105), .1, .05, P['pearl'])
    craft.segment(p, (.1, 0, .105), (.15, 0, .1), .05, .012, P['pearl_cool'])
    for x, r in ((-.105, .036), (-.06, .062)):
        p.add_ring(r, .012, .014, (x, 0, .117), P['vein'], vertices=8, rot_euler=(0, math.pi / 2, 0))
    box(p, (.15, .024, .1), (.045, -.098, .1), 'lavender', taper_top=(.6, 1))
    box(p, (.15, .01, .016), (.045, -.111, .055), 'vein_light')
    box(p, (.1, .008, .045), (.05, -.112, .1), 'night', taper_top=(.5, 1))
    for x, z, h in ((-.03, .19, .03), (.02, .2, .03), (.065, .185, .028)):
        cone(p, .018, .002, h, (x, 0, z), 'lavender_deep', vertices=4)

def material(p):
    # Star-thread spools: two flanged lavender spools and a pearl roll, tied with a gold band.
    for y, color in ((-.042, 'lavender'), (.042, 'lavender_deep')):
        cone(p, .033, .033, .2, (0, y, .05), color, vertices=6, rot_euler=ALONG_X)
        for x in (-.11, .11):
            cone(p, .05, .05, .02, (x, y, .05), 'slate_dark', vertices=6, rot_euler=ALONG_X)
    cone(p, .035, .035, .2, (0, 0, .105), 'pearl_cool', vertices=6, rot_euler=ALONG_X)
    box(p, (.03, .17, .135), (0, 0, .0725), 'vein_light')
    glint(p, .03, 0, 0, .141)


def score(p):
    # Constellation score tablet: slate sheet between two gold rods, three faint staff lines and five star notes
    # joined by gold melody lines.
    craft.slab(p, .25, .19, 0, .022, P['slate_deep'], cut=.025)
    for x in (-.122, .122):
        cone(p, .018, .018, .19, (x, 0, .02), 'vein', vertices=6, rot_euler=(math.pi / 2, 0, 0))
    for y in (-.05, 0, .05):
        box(p, (.19, .006, .004), (0, y, .0235), 'slate_light')
    notes = ((-.08, -.05), (-.035, 0), (.005, .05), (.045, -.025), (.085, .025))
    for a, b in zip(notes, notes[1:]):
        craft.bar(p, a, b, .006, .025, .003, P['vein_light'])
    for x, y in notes:
        glint(p, .024, x, y, .027)


def book(p):
    # Record stone: tapered slate slab, lavender binding band, a night-sky face inscribed with a gold three-star
    # constellation, and a gold clasp. The dark face keeps it from reading as a white tile.
    craft.slab(p, .27, .20, 0, .05, P['slate'], cut=.035, top=.93)
    box(p, (.03, .188, .058), (-.112, 0, .029), 'lavender_deep')
    craft.slab(p, .19, .145, .05, .062, P['night'], cut=.025, at=(.02, 0))
    stars = ((-.04, -.035), (.03, .025), (.08, -.03))
    for a, b in zip(stars, stars[1:]):
        craft.bar(p, a, b, .008, .0635, .004, P['vein_light'])
    for x, y in stars:
        glint(p, .026, x, y, .066, 'star')
    box(p, (.02, .05, .025), (.127, 0, .0625), 'vein_light')


def bucket(p, filled):
    # Star-sand jar: slate foot, verdigris faceted belly with a gold shoulder band, bronze ear loops, gold lip.
    # Empty shows a dark mouth; filled shows a pale star-sand mound with lavender glints.
    cone(p, .09, .1, .03, (0, 0, .015), 'slate_dark')
    cone(p, .1, .15, .11, (0, 0, .085), 'teal_deep')
    cone(p, .15, .085, .11, (0, 0, .195), 'teal_deep')
    disk(p, .152, .02, (0, 0, .14), 'vein_light', 8)
    for x in (-.125, .125):
        p.add_ring(.025, .012, .014, (x, 0, .2), P['bronze'], vertices=8, rot_euler=(math.pi / 2, 0, 0))
    cone(p, .07, .075, .045, (0, 0, .2725), 'slate_dark')
    disk(p, .1, .02, (0, 0, .305), 'vein_light', 8)
    disk(p, .08, .004, (0, 0, .315), 'pearl_cool' if filled else 'night', 8)
    if filled:
        p.add_sphere(.08, (0, 0, .316), P['pearl_cool'], subdivisions=1, scale=(1, 1, .42))
        glint(p, .03, .02, .015, .344, 'lavender')
        glint(p, .024, -.03, -.02, .338, 'lavender')


def sand(p):
    # Galaxy sand heap held in a low slate ring: pale main mound, lavender side lobe, three gold glints.
    p.add_ring(.165, .03, .025, (0, 0, .0125), P['slate_dark'], vertices=8, scale_xy=(1, .72))
    cone(p, .15, .04, .09, (0, 0, .045), 'pearl_cool', scale_xy=(1, .68))
    cone(p, .075, .02, .055, (.075, .03, .0275), 'lavender', vertices=6)
    for x, y, z in ((-.015, -.01, .094), (.02, .015, .093), (.06, -.04, .06)):
        glint(p, .026, x, y, z, 'vein_light')


def bell(p):
    # Crystal resonance bell: slate ring base, gold lip, faceted lavender crystal body with a star mark,
    # pearl shoulder and a bronze hanging loop.
    disk(p, .15, .03, (0, 0, .015), 'slate_dark', 8)
    disk(p, .135, .02, (0, 0, .04), 'vein_light', 8)
    cone(p, .13, .07, .14, (0, 0, .12), 'lavender')
    cone(p, .07, .04, .025, (0, 0, .2025), 'pearl_cool')
    craft.front_glint(p, .045, 0, -.104, .11, P['star'])
    p.add_ring(.028, .012, .012, (0, 0, .242), P['bronze'], vertices=8, rot_euler=(math.pi / 2, 0, 0))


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
            assert 0 < triangles <= 700 and glb.stat().st_size <= 40960, (key, triangles, glb.stat().st_size)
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
                'maxTriangles': 700, 'maxBytes': 40960,
                'bounds': {'width': round(hi[0]-lo[0], 4), 'depth': round(hi[2]-lo[2], 4), 'height': round(hi[1]-lo[1], 4), 'minY': round(lo[1], 4), 'maxY': round(hi[1], 4)},
                'rawBuildSize': list(raw), 'collision': [], 'colorVerification': verification,
                'manifestDraft': {'path': path, 'scale': 1, 'collision': []},
                'preview': f'assets/source/residents-errands/{resident}/previews/{key}-overview.png',
                'closePreview': f'assets/source/residents-errands/{resident}/previews/{key}-close.png'}
            bpy.data.objects.remove(obj, do_unlink=True)
            print(f'[OK] {key} | tri={triangles}/700 | bytes={glb.stat().st_size}/40960')
        metadata['totalBytes'] = sum(v['bytes'] for v in metadata['assets'].values())
        (source / 'asset-metadata.json').write_text(json.dumps(metadata, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


if __name__ == '__main__':
    main()
