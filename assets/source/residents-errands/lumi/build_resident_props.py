"""Build the sanctum errand props for Sola, Selen and Tors with the environment geometry and export pipeline."""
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
    box(p, (size, size, .008), (x, y, z), color, rot_euler=(0, 0, QUARTER))


def mark(p, shape, x, y, z, color='night', scale=1):
    # Circle, triangle and square are the puzzle's reading; keep their outlines exact.
    if shape == 'circle':
        disk(p, .045 * scale, .008, (x, y, z), color)
    elif shape == 'triangle':
        disk(p, .052 * scale, .008, (x, y, z), color, 3)
    else:
        box(p, (.08 * scale, .08 * scale, .008), (x, y, z), color)


def board(p, kind):
    # Constellation slab: slate bed, porcelain face, gold-vein end caps, shape sockets.
    box(p, (.68, .40, .055), (0, 0, .028), 'slate_dark')
    box(p, (.62, .34, .018), (0, 0, .065), 'pearl')
    for x in (-.325, .325):
        box(p, (.03, .40, .012), (x, 0, .061), 'vein')
    shapes = ('circle', 'triangle', 'square')
    for row in ((0,) if kind == 'or' else (-1, 1)):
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
        # Planet gear: bronze wheel, eight verdigris teeth, pale hub carrying the dark shape.
        disk(p, .10, .035, (0, 0, .02), 'bronze', 12)
        for i in range(8):
            a = i * math.tau / 8
            box(p, (.075, .035, .035), (.10 * math.cos(a), .10 * math.sin(a), .02), 'teal_deep', rot_euler=(0, 0, a))
        disk(p, .062, .006, (0, 0, .039), 'vein_light', 12)
        mark(p, shape, 0, 0, .045, 'night', .75)
    else:
        # Constellation ornament: dark outline, warm body, star-cream core in the same shape.
        mark(p, shape, 0, 0, .010, 'night', 1.9)
        mark(p, shape, 0, 0, .018, 'amber_soft', 1.55)
        mark(p, shape, 0, 0, .026, 'star', .7)


def notice(p):
    # Herald tablet: porcelain slab, lavender band, gold star seal.
    box(p, (.25, .18, .05), (0, 0, .025), 'pearl')
    box(p, (.04, .18, .056), (0, 0, .028), 'lavender_deep')
    box(p, (.05, .05, .012), (0, 0, .059), 'vein_light', rot_euler=(0, 0, QUARTER))


def horn(p):
    # Calling horn: porcelain cone with a gold bell lip and teal band on a slate rest.
    cone(p, .035, .12, .28, (0, 0, .13), 'pearl', rot_euler=ALONG_X)
    cone(p, .12, .128, .02, (.145, 0, .13), 'vein_light', rot_euler=ALONG_X)
    cone(p, .095, .095, .006, (.157, 0, .13), 'night', rot_euler=ALONG_X)
    cone(p, .08, .087, .03, (0, 0, .13), 'teal_deep', rot_euler=ALONG_X)
    cone(p, .022, .03, .03, (-.155, 0, .13), 'vein', rot_euler=ALONG_X)
    box(p, (.04, .04, .09), (-.05, 0, .045), 'slate_dark')
    box(p, (.12, .10, .02), (-.05, 0, .01), 'slate_deep')


def material(p):
    # Star-thread bundle: three rolled bolts tied with a gold-vein band.
    for y, z, color in ((-.042, .04, 'lavender'), (.042, .04, 'lavender_deep'), (0, .105, 'pearl_cool')):
        cone(p, .04, .04, .26, (0, y, z), color, vertices=6, rot_euler=ALONG_X)
    box(p, (.035, .172, .148), (0, 0, .074), 'vein')


def score(p):
    # Starlight score: slate sheet, gold scroll bar, three staff lines and four star notes.
    box(p, (.27, .19, .022), (0, 0, .011), 'slate_deep')
    box(p, (.018, .19, .028), (-.118, 0, .014), 'vein')
    for y in (-.05, 0, .05):
        box(p, (.19, .008, .005), (.025, y, .0245), 'slate_light')
    for x, y in ((-.04, -.05), (.015, 0), (.075, .05), (.09, -.05)):
        glint(p, .024, x, y, .027)


def book(p):
    # Record stone: slate slab, lavender binding band, porcelain face inscribed with a three-star constellation.
    box(p, (.27, .20, .05), (0, 0, .025), 'slate', taper_top=(.94, .92))
    box(p, (.03, .188, .058), (-.112, 0, .029), 'lavender_deep')
    box(p, (.20, .15, .012), (.02, 0, .055), 'pearl_cool')
    stars = ((-.04, -.035), (.03, .025), (.09, -.03))
    for (ax, ay), (bx, by) in zip(stars, stars[1:]):
        box(p, (math.hypot(bx - ax, by - ay), .008, .005), ((ax + bx) / 2, (ay + by) / 2, .0625), 'vein', rot_euler=(0, 0, math.atan2(by - ay, bx - ax)))
    for x, y in stars:
        glint(p, .024, x, y, .066, 'slate_deep')


def bucket(p, filled):
    # Galaxy sand bowl: flared verdigris bowl, gold rim, dark well or pale sand, bronze carrying arch.
    disk(p, .075, .02, (0, 0, .01), 'slate_deep', 8)
    cone(p, .10, .145, .17, (0, 0, .095), 'teal_deep')
    disk(p, .15, .02, (0, 0, .19), 'vein_light', 8)
    disk(p, .12, .012, (0, 0, .201), 'pearl_cool' if filled else 'night', 8)
    if filled:
        glint(p, .035, .03, .025, .209, 'lavender')
        glint(p, .028, -.04, -.03, .209, 'lavender')
    for x in (-.135, .135):
        box(p, (.02, .02, .15), (x, 0, .265), 'bronze_dark')
    box(p, (.29, .02, .02), (0, 0, .34), 'bronze')


def sand(p):
    # Galaxy sand mound: pale main heap, lavender side lobe, three gold glints.
    p.add_sphere(.18, (0, 0, .045), P['pearl_cool'], subdivisions=1, scale=(1, .75, .25))
    p.add_sphere(.09, (.085, .03, .035), P['lavender'], subdivisions=1, scale=(1, .8, .35))
    for x, y, z in ((-.05, -.02, .088), (.02, .05, .084), (.04, -.06, .078)):
        glint(p, .026, x, y, z, 'vein_light')


def bell(p):
    # Resonance bell: verdigris body, gold lip band, bronze crown on a slate ring.
    disk(p, .15, .03, (0, 0, .015), 'slate_dark', 8)
    cone(p, .14, .085, .17, (0, 0, .115), 'teal_deep')
    disk(p, .147, .025, (0, 0, .045), 'vein_light', 8)
    disk(p, .04, .04, (0, 0, .22), 'bronze', 6)
    box(p, (.10, .025, .025), (0, 0, .2525), 'bronze_dark')


def diagram(p):
    # Lantern branch chart: slate bed, porcelain face, teal branches, gold nodes and an amber lantern.
    box(p, (.54, .36, .045), (0, 0, .0225), 'slate_dark')
    box(p, (.49, .31, .014), (0, 0, .052), 'pearl')
    box(p, (.03, .23, .012), (-.12, 0, .065), 'teal_deep')
    box(p, (.25, .025, .012), (0, .09, .065), 'teal_deep')
    box(p, (.025, .18, .012), (.11, .01, .065), 'teal_deep')
    for x in (-.12, .11):
        glint(p, .04, x, .09, .074, 'vein_light')
    disk(p, .06, .018, (.11, -.08, .07), 'amber_soft', 6)
    glint(p, .04, .11, -.08, .083)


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
        metadata = {'paletteVersion': 'astral-sanctum-v1', 'blenderVersion': bpy.app.version_string,
                    'colorSpace': 'FLOAT_COLOR COLOR_0: sRGB to linear once, one linear AO multiplication',
                    'origin': 'ground center; glTF Y-up', 'targetAssetReuse': MAPPING[resident], 'assets': {}}
        for name, (builder, dims) in assets.items():
            key = f'prop-{resident}-{name}'
            p = env.PartBuilder()
            p.add_sphere = functools.partial(p.add_sphere, smooth=False)
            builder(p)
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
                'collision': [], 'colorVerification': verification,
                'manifestDraft': {'path': path, 'scale': 1, 'collision': []},
                'preview': f'assets/source/residents-errands/{resident}/previews/{key}-overview.png',
                'closePreview': f'assets/source/residents-errands/{resident}/previews/{key}-close.png'}
            bpy.data.objects.remove(obj, do_unlink=True)
            print(f'[OK] {key} | tri={triangles}/700 | bytes={glb.stat().st_size}/40960')
        metadata['totalBytes'] = sum(v['bytes'] for v in metadata['assets'].values())
        (source / 'asset-metadata.json').write_text(json.dumps(metadata, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


if __name__ == '__main__':
    main()
