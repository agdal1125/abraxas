# -*- coding: utf-8 -*-
"""Shared vocabulary and build step for the sanctum errand props (Pomu, Sola, Selen, Tors).

The props are made with the environment kit (assets/source/environment/sanctum_kit.py): bevelled slabs, star inlays,
gold veins. Contract sizes are fixed; geometry that would have to stretch more than 15% to fit is refused.
"""
import json
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / 'assets/source/environment'))
sys.dont_write_bytecode = True

import sanctum_kit as kit
import sanctum_pipeline as pipeline
from sanctum_kit import rect, star as star_outline

# Ritual palette, kept local so environment palette edits cannot rename a tone under these props.
P = {
    'pearl': '#FAF5EE', 'pearl_cool': '#EFEAF8', 'vein': '#E8D4A6', 'vein_light': '#F3D9A4', 'star': '#FFF6D6',
    'amber_deep': '#C9782F', 'amber': '#FFB020', 'amber_soft': '#F2A65A',
    'slate_deep': '#423E63', 'slate_dark': '#5B567D', 'slate': '#746E96', 'slate_light': '#A6A0C4',
    'bronze_dark': '#8C6E4A', 'bronze': '#B08D57', 'teal_deep': '#2F7F86', 'teal': '#4FA3A5',
    'lavender': '#C9B8F5', 'lavender_deep': '#9E8FC7', 'night': '#2E274D',
}
NAMES = {hex_str: name for name, hex_str in P.items()}
PREVIEW_BACKDROP = '#4B3F72'
MAX_BYTES = 40960


def slab(pb, width, depth, z0, z1, tone, cut=.03, at=(0.0, 0.0), bevel=.006, base=0.0):
    pb.prism(rect(width / 2, depth / 2, cut, at), z0, z1, tone, bevel=bevel, base_bevel=base)


def star(pb, points, outer, inner, z0, z1, tone, at=(0.0, 0.0), turn=math.pi / 2, bevel=.003):
    pb.prism(star_outline(points, outer, inner, turn, at), z0, z1, tone, bevel=bevel)


def front_star(pb, size, x, y, z, tone, depth=.010, lean=0.0):
    # Four-point star on a face that looks toward -Y (the camera side); lean > 0 for a wall that overhangs.
    with pb.at((x, y, z), (math.pi / 2 + lean, 0.0, 0.0)):
        pb.prism(star_outline(4, size, size * .4), 0.0, depth, tone, bevel=min(.004, depth * .5))


def bar(pb, a, b, width, z0, height, tone):
    # Raised line between two points on a top face.
    (ax, ay), (bx, by) = a, b
    pb.box((math.hypot(bx - ax, by - ay), width, height), ((ax + bx) / 2, (ay + by) / 2, z0 + height / 2), tone, rot=(0, 0, math.atan2(by - ay, bx - ax)), bevel=min(.002, height * .4))


def asterism(pb, points, z, line, node, width=.007, height=.004, size=.017):
    for a, b in zip(points, points[1:]):
        bar(pb, a, b, width, z, height, line)
    for i, at in enumerate(points):
        star(pb, 4, size, size * .42, z, z + height * 1.8, node, at=at, turn=math.pi / 2 + i * .35, bevel=.0025)


def studs(pb, spots, z, radius, tone):
    for x, y in spots:
        pb.ball(radius, (x, y, z), tone, scale=(1.0, 1.0, .55), n=8, m=4)


def build_prop(key, builder, dims, max_triangles, camera, shots, collision=()):
    """Builds one prop, writes its GLB and previews, and returns its metadata record.

    shots: (path, zoom) pairs, rendered at the game angle.
    """
    parts = kit.PartBuilder()
    builder(parts)
    corners = [v for part in parts.parts for v in part.verts]
    raw = tuple(round(float(max(v[i] for v in corners) - min(v[i] for v in corners)), 4) for i in range(3))
    assert all(abs(dims[i] / raw[i] - 1) <= .15 for i in range(3)), (key, 'raw', raw, 'contract', dims)
    obj = kit.build_mesh(parts, key, dims)
    record = pipeline.export_record(obj, key, max_triangles, MAX_BYTES, NAMES)
    b = record['bounds']
    assert all(abs(got - want) < .001 for got, want in zip((b['width'], b['depth'], b['height'], b['minY']), (*dims, 0.0))), (key, b, dims)
    span = max(dims)
    for path, zoom in shots:
        path.parent.mkdir(parents=True, exist_ok=True)
        pipeline.shoot(camera, Vector((0, 0, dims[2] * .48)), pipeline.view_from(45.0, 35.0), span * zoom, str(path), 512)
    bpy.data.objects.remove(obj, do_unlink=True)
    return {**record, 'rawBuildSize': list(raw), 'collision': list(collision),
            'manifestDraft': {'path': record['path'], 'scale': 1, 'collision': list(collision)},
            'revisionAuthor': pipeline.REVISION_AUTHOR}


def write_metadata(folder, assets, **extra):
    document = {'paletteVersion': 'astral-sanctum-v2', 'blenderVersion': bpy.app.version_string,
                'colorSpace': 'FLOAT_COLOR COLOR_0: sRGB to linear once, one linear AO multiplication',
                **extra, 'assets': assets, 'totalBytes': sum(a['bytes'] for a in assets.values())}
    (folder / 'asset-metadata.json').write_text(json.dumps(document, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
