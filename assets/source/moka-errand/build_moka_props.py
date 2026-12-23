# -*- coding: utf-8 -*-
"""Build Pomu's Hearth of Warmth ritual crafts using the environment kit pipeline.

File names, ids, origins, contract sizes, collision and the 0.51 m set-down height are unchanged;
only the craft forms change (2026-12-05, T028 area B).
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

ROOT = Path(__file__).resolve().parents[3]
SOURCE = Path(__file__).resolve().parent
PUBLIC = ROOT / 'client/public/assets/abraxas/environment'
PREVIEWS = SOURCE / 'previews'
sys.dont_write_bytecode = True


def load(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


env = load('environment', ROOT / 'assets/source/environment/build_environment.py')
craft = load('sanctum_craft', ROOT / 'assets/source/residents-errands/sanctum_craft.py')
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
    # The curved porcelain walls narrow into a slate foot. A continuous arch carries both seeds.
    # A rounded rectangle gives the rim a flat grip on both sides and a softer return.
    def rim(z, w, d):
        def curve(x):
            return math.copysign(abs(x) ** .73, x)
        return [(.5 * w * curve(math.cos(i * math.tau / 28)), .5 * d * curve(math.sin(i * math.tau / 28)), z)
                for i in range(28)]

    p.add_loft([rim(0, .239, .17), rim(.008, .26, .181), rim(.029, .26, .181), rim(.037, .245, .167)],
               (P['bronze'], P['vein'], P['vein_light']))
    bowl = [(.028, .24, .165), (.058, .303, .22), (.098, .352, .258),
            (.144, .378, .275), (.19, .39, .281)]
    p.add_loft([rim(*row) for row in bowl], (P['slate_dark'], P['lavender'], P['pearl']))
    p.add_loft([rim(.173, .388, .28), rim(.197, .4, .29)], P['bronze'])
    craft.polish_band(p)
    p.add_loft([rim(.196, .398, .29), rim(.201, .4, .29), rim(.214, .391, .284), rim(.216, .385, .28),
                rim(.216, .354, .251), rim(.201, .34, .234)],
               (P['bronze'], P['vein_light'], P['vein']))
    p.add_loft([rim(.201, .349, .242), rim(.208, .35, .243)], P['night'])
    for x, r, tones, profile in (
            (-.079, .079, ('amber_soft', 'amber', 'star'),
             ((.202, .79), (.225, 1), (.248, .97), (.277, .76), (.307, .38), (.32, .09))),
            (.077, .072, ('lavender_deep', 'lavender', 'pearl_cool'),
             ((.202, .78), (.222, .94), (.247, 1), (.276, .86), (.291, .57), (.297, .19)))):
        p.add_loft([[(x + r * w * math.cos(i * math.tau / 16), .9 * r * w * math.sin(i * math.tau / 16), z)
                     for i in range(16)] for z, w in profile], tuple(P[color] for color in tones))
        crown = profile[-1][0]
        p.add_loft([[(x + a, b, crown + h) for a, b in craft.star_points(4, rad, inner)]
                    for rad, inner, h in ((.021, .009, -.011), (.024, .01, -.003), (.009, .006, .008))],
                   (P['bronze'], P['vein_light'], P['star']))
    arch = []
    for i in range(23):
        a = math.pi * i / 22
        arch.append([((.17 + .016 * math.cos(j * QUARTER)) * math.cos(a),
                      .022 * math.sin(j * QUARTER), .2 + (.18 + .016 * math.cos(j * QUARTER)) * math.sin(a))
                     for j in range(8)])
    p.add_loft(arch, (P['bronze'], P['slate_dark'], P['lavender_deep']))
    for x in (-.17, .17):
        p.add_cylinder(.028, .024, .038, (x, 0, .225), P['vein_light'], vertices=12, bevel=0)
        p.add_ring(.024, .007, .01, (x, 0, .24), P['bronze'], vertices=12)
        craft.polish_band(p)

    def wall(x, y, depth):
        z = .119 + y
        w = craft.radius_at([(h, w / 2) for h, w, _ in bowl], z)
        d = craft.radius_at([(h, d / 2) for h, _, d in bowl], z)
        return x, -d * (1 - (abs(x) / w) ** (2 / .73)) ** (.73 / 2) - depth, z
    craft.inlay(p, craft.star_points(4, .046, .016), wall, P['slate_dark'])


def display(p):
    # Offering altar tier: two tapered slate trestles, a chamfered porcelain slab with a gold lip,
    # and a lavender crest with three star studs. Tiers stack every 0.29 m; the slab top stays at 0.31 m.
    for x in (-.30, .30):
        p.add_box((.09, .32, .26), (x, 0, .13), P['slate_dark'], bevel=0, taper_top=(.7, .86))
        craft.front_glint(p, .05, x, -.155, .15, P['vein_light'])
    p.add_box((.51, .05, .04), (0, 0, .07), P['teal_deep'], bevel=0)
    craft.slab(p, .76, .372, .26, .31, P['pearl'], cut=.05, at=(0, -.006))
    p.add_box((.70, .014, .058), (0, -.193, .285), P['vein'], bevel=0)
    p.add_box((.76, .03, .035), (0, .185, .3275), P['lavender_deep'], bevel=0)
    for x in (-.22, 0, .22):
        p.add_box((.034, .012, .034), (x, .166, .318), P['star'], bevel=0, rot_euler=(0, QUARTER, 0))


def bread_round(p):
    # Dream seed: an eight-facet amber bicone with a star-cream kernel.
    p.add_cylinder(.085, .14, .05, (0, 0, .025), P['amber_soft'], vertices=8)
    p.add_cylinder(.14, .07, .065, (0, 0, .0825), P['amber'], vertices=8)
    p.add_cylinder(.07, .012, .035, (0, 0, .1325), P['star'], vertices=8)


def bread_long(p):
    # Round cloud confection: three faceted pearl-lavender puffs on a gold ring, so it reads as a cloud, not a bun.
    p.add_cylinder(.13, .13, .02, (0, 0, .01), P['vein_light'], vertices=8, scale_xy=(1.55, .6))
    for x, z, r, color in ((-.12, .062, .07, P['lavender']), (.12, .062, .07, P['lavender']), (0, .072, .09, P['pearl_cool'])):
        p.add_sphere(r, (x, 0, z), color, subdivisions=1, scale=(1.1, .86, .75))
    craft.glint(p, .03, .015, -.02, .136, P['star'])


def bread_flower(p):
    # Starflower crystal: five diamond-section spikes around a pentagonal hub.
    for i in range(5):
        a = math.pi / 2 + i * math.tau / 5
        p.add_cylinder(.05, .004, .10, (.085 * math.cos(a), .085 * math.sin(a), .035), P['lavender'],
                       vertices=4, rot_euler=(0, math.pi / 2, a), scale_xy=(.55, 1))
    p.add_cylinder(.07, .035, .05, (0, 0, .045), P['lavender_deep'], vertices=5, rot_euler=(0, 0, math.pi / 2))
    p.add_cylinder(.04, .005, .035, (0, 0, .085), P['star'], vertices=5, rot_euler=(0, 0, math.pi / 2))


def dropoff(p):
    # Star pedestal: stepped slate plinth, a hexagonal column banded in gold, a bronze capital,
    # and a chamfered porcelain top with a lavender star inlay. The top stays flat at 0.51 m.
    craft.slab(p, .50, .36, 0, .05, P['slate_deep'], cut=.06)
    craft.slab(p, .38, .26, .05, .09, P['slate_dark'], cut=.05, top=.94)
    p.add_cylinder(.11, .085, .31, (0, 0, .245), P['slate'], vertices=6)
    for z, r in ((.13, .102), (.36, .09)):
        p.add_cylinder(r, r, .02, (0, 0, z), P['vein_light'], vertices=6)
    craft.front_glint(p, .055, 0, -.088, .245, P['star'])
    craft.slab(p, .34, .24, .40, .45, P['bronze'], cut=.05, top=1.18)
    craft.slab(p, .54, .386, .45, .508, P['pearl'], cut=.06, at=(0, .007))
    p.add_box((.42, .014, .06), (0, -.193, .48), P['vein'], bevel=0)
    craft.star(p, 4, .07, .025, .5, .51, P['lavender_deep'], turn=0)


def ledger(p):
    # Promise tablet: chamfered slate bed, porcelain face, a gold header line, a three-star vow constellation
    # and an amber seal.
    craft.slab(p, .28, .20, 0, .03, P['slate_dark'], cut=.035)
    craft.slab(p, .25, .17, .03, .046, P['pearl'], cut=.028)
    p.add_box((.20, .012, .006), (0, .055, .049), P['vein'], bevel=0)
    stars = ((-.09, -.04), (-.04, .01), (.02, -.03))
    for a, b in zip(stars, stars[1:]):
        craft.bar(p, a, b, .007, .048, .004, P['vein'])
    for x, y in stars:
        craft.glint(p, .022, x, y, .05, P['slate_deep'])
    craft.star(p, 8, .036, .02, .046, .06, P['amber_soft'], at=(.075, -.03))


def plate(p):
    # Nebula dish: slate foot, flared octagonal porcelain bowl, gold rim, night well and a star-cream star.
    p.add_cylinder(.085, .085, .012, (0, 0, .006), P['slate_dark'], vertices=8)
    p.add_cylinder(.11, .15, .022, (0, 0, .023), P['pearl'], vertices=8)
    p.add_cylinder(.125, .125, .003, (0, 0, .0355), P['night'], vertices=8)
    p.add_ring(.1375, .025, .006, (0, 0, .037), P['vein'], vertices=8)
    craft.star(p, 5, .06, .026, .036, .04, P['star'])


def mold(p):
    # Starlight mold: an eight-point slate star with a gold rim, a dark star well and an amber star pour.
    craft.star(p, 8, .13, .085, 0, .05, P['slate_dark'])
    craft.star(p, 8, .13, .085, .05, .058, P['vein_light'])
    craft.star(p, 8, .105, .066, .058, .062, P['night'])
    craft.star(p, 8, .07, .038, .062, .07, P['amber'])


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
    metadata = {'paletteVersion': 'astral-sanctum-v2', 'blenderVersion': bpy.app.version_string,
                'colorSpace': 'FLOAT_COLOR COLOR_0: sRGB to linear once, one linear AO multiplication',
                'basketAttachment': {'coordinateSystem': 'player local, glTF Y-up',
                                     'offset': [0, .181, .239], 'scale': .56},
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
        raw = craft.check_stretch(key, p, dims)
        obj = p.build_combined_object(key, dims)
        glb = Path(env.export_asset_glb(obj, key))
        gltf = glb_json(glb)
        primitives = [primitive for mesh in gltf['meshes'] for primitive in mesh['primitives']]
        assert primitives and all('KHR_draco_mesh_compression' in p.get('extensions', {}) and 'COLOR_0' in p['attributes'] for p in primitives)
        triangles = sum(gltf['accessors'][p['indices']]['count'] // 3 for p in primitives)
        limit = 2300 if name == 'basket' else 700
        assert 0 < triangles <= limit and glb.stat().st_size <= 40960, (key, triangles, glb.stat().st_size)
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
            'path': path, 'triangles': triangles, 'bytes': glb.stat().st_size, 'maxTriangles': limit, 'maxBytes': 40960,
            'bounds': {'width': round(maximum[0] - minimum[0], 4), 'depth': round(maximum[2] - minimum[2], 4), 'height': round(maximum[1] - minimum[1], 4), 'minY': round(minimum[1], 4), 'maxY': round(maximum[1], 4)},
            'rawBuildSize': list(raw),
            'collision': collision, 'colorVerification': verification,
            'manifestDraft': {'path': path, 'scale': 1, 'collision': collision},
            'preview': 'assets/source/moka-errand/previews/' + key + '.png'}
        bpy.data.objects.remove(obj, do_unlink=True)
        print(f'[OK] {key} | tri={triangles}/{limit} | bytes={glb.stat().st_size}/40960 | raw={raw} contract={dims}')
    metadata['totalBytes'] = sum(a['bytes'] for a in metadata['assets'].values())
    (SOURCE / 'asset-metadata.json').write_text(json.dumps(metadata, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


if __name__ == '__main__':
    main()
