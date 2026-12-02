# -*- coding: utf-8 -*-
"""Build the Hearth of Warmth ritual props using the environment kit pipeline."""
import importlib.util
import functools
import json
import math
import os
import struct
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parents[3]
SOURCE = Path(__file__).resolve().parent
PUBLIC = ROOT / 'client/public/assets/abraxas/environment'
PREVIEWS = SOURCE / 'previews'
spec = importlib.util.spec_from_file_location('environment', ROOT / 'assets/source/environment/build_environment.py')
env = importlib.util.module_from_spec(spec)
sys.dont_write_bytecode = True
spec.loader.exec_module(env)
env.PUBLIC_ENV_DIR = str(PUBLIC)
# Astral Sanctum ritual palette, kept local so environment palette edits cannot rename a key under these props.
P = {
    'pearl': '#FAF5EE', 'pearl_cool': '#EFEAF8', 'vein': '#E8D4A6', 'vein_light': '#F3D9A4', 'star': '#FFF6D6',
    'amber': '#FFB020', 'amber_soft': '#F2A65A',
    'slate_deep': '#423E63', 'slate_dark': '#5B567D', 'slate': '#746E96', 'slate_light': '#A6A0C4',
    'bronze': '#B08D57',
    'teal_deep': '#2F7F86', 'lavender': '#C9B8F5', 'lavender_deep': '#9E8FC7', 'night': '#2E274D',
}
PREVIEW_BACKDROP = '#4B3F72'
QUARTER = math.pi / 4


def basket(p):
    # Offering cradle: slate foot, porcelain walls, gold-vein rim and a slate handle over two fruits.
    p.add_box((.34, .24, .04), (0, 0, .02), P['slate_dark'])
    for y in (-.125, .125):
        p.add_box((.38, .03, .15), (0, y, .115), P['pearl'])
        p.add_box((.40, .035, .025), (0, y, .2025), P['vein'])
    for x in (-.175, .175):
        p.add_box((.03, .22, .15), (x, 0, .115), P['pearl_cool'])
        p.add_box((.035, .25, .025), (x, 0, .2025), P['vein'])
    for side in (-1, 1):
        p.add_box((.028, .028, .20), (side * .135, 0, .29), P['slate_dark'], rot_euler=(0, -side * .18, 0))
    p.add_box((.25, .03, .03), (0, 0, .385), P['vein_light'])
    p.add_sphere(.095, (-.08, 0, .19), P['amber'], subdivisions=1, scale=(1, .8, .65))
    p.add_sphere(.09, (.08, 0, .19), P['lavender'], subdivisions=1, scale=(1, .8, .65))


def display(p):
    # Altar tier: porcelain slab with a gold-vein lip and back rail on slate legs. Tiers stack every 0.29 m.
    p.add_box((.76, .184, .05), (0, -.094, .285), P['pearl'])
    p.add_box((.76, .198, .05), (0, .101, .285), P['pearl_cool'])
    p.add_box((.76, .014, .058), (0, -.193, .285), P['vein'])
    for x in (-.32, .32):
        for y in (-.15, .15):
            p.add_box((.07, .07, .26), (x, y, .13), P['slate_dark'], taper_top=(.8, .8))
    p.add_box((.58, .03, .03), (0, .15, .10), P['teal_deep'])
    p.add_box((.76, .03, .035), (0, .185, .3275), P['vein_light'])


def bread_round(p):
    # Amber dream seed: a cut-gem round with a pale kernel, so it reads as a seed and not a bun.
    p.add_cylinder(.085, .14, .05, (0, 0, .025), P['amber_soft'], vertices=8)
    p.add_cylinder(.14, .07, .065, (0, 0, .0825), P['amber'], vertices=8)
    p.add_cylinder(.07, .012, .035, (0, 0, .1325), P['star'], vertices=8)


def lune(p, color, z0, z1, width0, width1, radius=.2357, sweep=1.1, segments=8, tilt=.58):
    # Closed crescent plate: a lune of half-width width0 at z0 rising to width1 at z1, then tipped so its face meets the camera.
    bm = bmesh.new()
    cache = {}

    def vert(x, y, z):
        key = (round(x, 5), round(y, 5), round(z, 5))
        if key not in cache:
            cache[key] = bm.verts.new((x, y, z))
        return cache[key]

    def station(index):
        t = -1 + 2 * index / segments
        angle, swell = t * sweep, max(0.0, 1 - t * t) ** .6

        def at(offset, z):
            r = radius + offset * swell
            return vert(r * math.sin(angle), radius - r * math.cos(angle), z)
        return at(width0, z0), at(-width0, z0), at(width1, z1), at(-width1, z1)

    for index in range(segments):
        (out0, in0, out_top0, in_top0), (out1, in1, out_top1, in_top1) = station(index), station(index + 1)
        for loop in ((out0, in0, in1, out1), (out_top0, out_top1, in_top1, in_top0),
                     (out0, out1, out_top1, out_top0), (in0, in_top0, in_top1, in1)):
            corners = [v for i, v in enumerate(loop) if v not in loop[:i]]
            if len(corners) >= 3:
                bm.faces.new(corners)
    bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=Matrix.Rotation(tilt, 3, 'X'), verts=bm.verts)
    p._finalize_part_mesh(bm, color, bevel_width=0, bevel_segments=0, smooth=False)


def bread_long(p):
    # Crescent cloud fruit: a gold-rimmed moon resting on its belly, horns raised and pale face toward the camera.
    lune(p, P['vein_light'], 0, .028, .06, .052)
    lune(p, P['star'], .028, .036, .048, .044)


def bread_flower(p):
    # Starflower crystal: five diamond-section spikes around a pentagonal hub.
    for i in range(5):
        a = math.pi / 2 + i * math.tau / 5
        p.add_cylinder(.05, .004, .10, (.085 * math.cos(a), .085 * math.sin(a), .035), P['lavender'],
                       vertices=4, rot_euler=(0, math.pi / 2, a), scale_xy=(.55, 1))
    p.add_cylinder(.07, .035, .05, (0, 0, .045), P['lavender_deep'], vertices=5, rot_euler=(0, 0, math.pi / 2))
    p.add_cylinder(.04, .005, .035, (0, 0, .085), P['star'], vertices=5, rot_euler=(0, 0, math.pi / 2))


def dropoff(p):
    # Sanctum pedestal: slate plinth and pillars carry a porcelain slab. The top stays flat at 0.51 m for carried items.
    p.add_box((.50, .36, .05), (0, 0, .025), P['slate_deep'])
    for x in (-.19, .19):
        for y in (-.125, .125):
            p.add_box((.08, .08, .38), (x, y, .24), P['slate'], taper_top=(.8, .8))
    p.add_sphere(.07, (0, 0, .21), P['vein_light'], subdivisions=1, scale=(1, 1, 1.35))
    p.add_box((.42, .28, .04), (0, 0, .43), P['bronze'])
    p.add_box((.54, .184, .06), (0, -.094, .48), P['pearl'])
    p.add_box((.54, .198, .06), (0, .101, .48), P['pearl_cool'])
    p.add_box((.54, .014, .066), (0, -.193, .477), P['vein'])


def ledger(p):
    # Promise tablet: slate bed, porcelain face, a gold heading line, two vow lines and an amber seal.
    p.add_box((.28, .20, .03), (0, 0, .015), P['slate_dark'])
    p.add_box((.25, .17, .018), (0, 0, .039), P['pearl'])
    p.add_box((.21, .014, .006), (0, .05, .051), P['vein'])
    for y in (.005, -.04):
        p.add_box((.13, .01, .005), (-.035, y, .0505), P['slate_light'])
    p.add_box((.045, .045, .01), (.08, -.03, .053), P['amber_soft'], rot_euler=(0, 0, QUARTER))


def plate(p):
    # Offering dish: flared porcelain bowl, gold-vein rim, lavender star mark in the well.
    p.add_cylinder(.11, .15, .025, (0, 0, .0125), P['pearl'], vertices=12)
    p.add_cylinder(.15, .15, .008, (0, 0, .029), P['vein'], vertices=12)
    p.add_cylinder(.115, .115, .01, (0, 0, .031), P['pearl_cool'], vertices=12)
    p.add_cylinder(.035, .035, .004, (0, 0, .038), P['lavender_deep'], vertices=4)


def mold(p):
    # Ember mold: slate crucible with a gold-vein rim around a dark well holding one amber ember.
    p.add_cylinder(.115, .13, .055, (0, 0, .0275), P['slate_dark'], vertices=8)
    p.add_cylinder(.13, .13, .01, (0, 0, .06), P['vein_light'], vertices=8)
    p.add_cylinder(.10, .10, .008, (0, 0, .064), P['night'], vertices=8)
    p.add_cylinder(.07, .012, .016, (0, 0, .068), P['amber'], vertices=4)


# Dimensions are Blender X, Y, Z; the exported glTF is Y-up.
ASSETS = {
    'basket': (basket, (.40, .29, .40), []),
    'display': (display, (.76, .40, .345), [{'type': 'box', 'x': 0, 'z': 0, 'halfX': .38, 'halfZ': .20}]),
    'bread-round': (bread_round, (.28, .28, .15), []),
    'bread-long': (bread_long, (.42, .16, .14), []),
    'bread-flower': (bread_flower, (.28, .28, .10), []),
    'dropoff': (dropoff, (.54, .40, .51), [{'type': 'box', 'x': 0, 'z': 0, 'halfX': .27, 'halfZ': .20}]),
    'ledger': (ledger, (.28, .20, .06), []),
    'plate': (plate, (.30, .30, .04), []),
    'mold': (mold, (.26, .26, .07), []),
}


def glb_json(path):
    with open(path, 'rb') as f:
        magic, version, length, json_length, chunk = struct.unpack('<IIIII', f.read(20))
        assert magic == 0x46546c67 and version == 2 and length == os.path.getsize(path) and chunk == 0x4e4f534a
        return json.loads(f.read(json_length))


def main():
    PREVIEWS.mkdir(parents=True, exist_ok=True)
    PUBLIC.mkdir(parents=True, exist_ok=True)
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)
    camera, sun, fill, marker = env.setup_preview_studio()
    sun.data.energy = 2.2
    fill.data.energy = .8
    marker.hide_render = True
    scene = bpy.context.scene
    backdrop = scene.world.node_tree.nodes.get('Background') if scene.world and scene.world.node_tree else None
    if backdrop:
        backdrop.inputs[0].default_value = env.hex_to_linear_rgba(PREVIEW_BACKDROP)
    scene.render.resolution_x = scene.render.resolution_y = 512
    scene.render.image_settings.file_format = 'PNG'
    metadata = {'paletteVersion': 'astral-sanctum-v1', 'blenderVersion': bpy.app.version_string,
                'colorSpace': 'FLOAT_COLOR COLOR_0: sRGB to linear once, one linear AO multiplication',
                'basketAttachment': {'coordinateSystem': 'player local, glTF Y-up',
                                     'offset': [0, .30, .30], 'scale': 1,
                                     'status': 'initial proposal; verify player forward direction, clipping and face visibility in game'},
                'displayStack': {'count': [1, 3], 'stepY': .29,
                                 'collision': 'one base footprint regardless of tier count'},
                'assets': {}}
    for name, (builder, dims, collision) in ASSETS.items():
        key = 'prop-moka-' + name
        p = env.PartBuilder()
        p.add_box = functools.partial(p.add_box, bevel=0)
        p.add_cylinder = functools.partial(p.add_cylinder, bevel=0, smooth=False)
        p.add_sphere = functools.partial(p.add_sphere, smooth=False)
        builder(p)
        obj = p.build_combined_object(key, dims)
        glb = Path(env.export_asset_glb(obj, key))
        gltf = glb_json(glb)
        primitives = [primitive for mesh in gltf['meshes'] for primitive in mesh['primitives']]
        assert primitives and all('KHR_draco_mesh_compression' in p.get('extensions', {}) and 'COLOR_0' in p['attributes'] for p in primitives)
        triangles = sum(gltf['accessors'][p['indices']]['count'] // 3 for p in primitives)
        assert 0 < triangles <= 700 and glb.stat().st_size <= 40960, (key, triangles, glb.stat().st_size)
        positions = [gltf['accessors'][p['attributes']['POSITION']] for p in primitives]
        minimum = [min(a['min'][i] for a in positions) for i in range(3)]
        maximum = [max(a['max'][i] for a in positions) for i in range(3)]
        assert all(abs((maximum[i] - minimum[i]) - (dims[0], dims[2], dims[1])[i]) < .001 for i in range(3))
        verification = env.verify_glb_colors(str(glb), key, obj['used_palette_colors'])
        span = max(dims)
        target = Vector((0, 0, dims[2] * .48))
        camera.location = target + Vector((2.8, -2.8, 2.3)) * span
        camera.rotation_euler = (target - camera.location).to_track_quat('-Z', 'Y').to_euler()
        camera.data.ortho_scale = span * 1.65
        scene.render.filepath = str(PREVIEWS / (key + '.png'))
        bpy.ops.render.render(write_still=True)
        path = 'assets/abraxas/environment/' + key + '.glb'
        metadata['assets'][key] = {
            'path': path, 'triangles': triangles, 'bytes': glb.stat().st_size, 'maxTriangles': 700, 'maxBytes': 40960,
            'bounds': {'width': round(maximum[0] - minimum[0], 4), 'depth': round(maximum[2] - minimum[2], 4), 'height': round(maximum[1] - minimum[1], 4), 'minY': round(minimum[1], 4), 'maxY': round(maximum[1], 4)},
            'collision': collision, 'colorVerification': verification,
            'manifestDraft': {'path': path, 'scale': 1, 'collision': collision},
            'preview': 'assets/source/moka-errand/previews/' + key + '.png'}
        bpy.data.objects.remove(obj, do_unlink=True)
        print(f'[OK] {key} | tri={triangles}/700 | bytes={glb.stat().st_size}/40960')
    metadata['totalBytes'] = sum(a['bytes'] for a in metadata['assets'].values())
    (SOURCE / 'asset-metadata.json').write_text(json.dumps(metadata, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


if __name__ == '__main__':
    main()
