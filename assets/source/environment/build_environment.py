# -*- coding: utf-8 -*-
"""Builds the environment kit: buildings, landmarks, trees, rocks, lake plants and street furniture.

    blender -b --python-exit-code 1 -P assets/source/environment/build_environment.py

Set ABRAXAS_ENV_TARGETS=key,key to rebuild some assets only; the overview pictures and environment_kit.blend are
then left alone. Shapes live in the sanctum_* modules next to this file: kit (geometry, baking, export), masonry
(shared building parts), architecture, landmarks, flora. Flowers and terrain have their own scripts.
"""
import math
import os
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.dont_write_bytecode = True

import sanctum_architecture
import sanctum_flora
import sanctum_landmarks
from sanctum_kit import PALETTE
from sanctum_pipeline import PREVIEWS_ENV_DIR, REVISION_AUTHOR, SOURCE_ENV_DIR, build_object, export_record, flat_object, merge_metadata, render_4up_preview, setup_preview_studio, shoot, view_from


def box(half_x, half_z, x=0.0):
    return {"type": "box", "x": x, "z": 0.0, "halfX": half_x, "halfZ": half_z}


def circle(radius):
    return {"type": "circle", "x": 0.0, "z": 0.0, "radius": radius}


def spec(dims, max_tri, max_kib, sheet, *collision, **fit):
    # dims are Blender X, Y, Z in metres; the exported glTF is Y-up with the front at +Z.
    return {"dims": dims, "max_tri": max_tri, "max_kib": max_kib, "sheet": sheet, "collision": list(collision), "fit": fit}


# Trees keep the trunk on the origin, where their collision circle is; the gate and the bridge keep their raw width so
# the passage stays exactly as wide as modelled.
ASSET_SPECS = {
    "entrance-house": spec((1.40, 1.20, 1.40), 20000, 150, "buildings-part1", box(0.65, 0.55)),
    "plaza-hall": spec((1.80, 1.50, 1.60), 25000, 180, "buildings-part1", box(0.85, 0.70)),
    "bakery": spec((1.60, 1.40, 1.50), 25000, 180, "buildings-part1", box(0.75, 0.65)),
    "library": spec((1.80, 1.50, 1.80), 28000, 190, "buildings-part2", box(0.85, 0.70)),
    "smithy": spec((1.80, 1.40, 1.50), 25000, 180, "buildings-part2", box(0.85, 0.65)),
    "lake-pavilion": spec((1.60, 1.40, 1.40), 18000, 130, "buildings-part2", box(0.75, 0.65)),
    "tree-round": spec((1.02, 1.02, 1.50), 7000, 80, "nature-foliage", circle(0.16), fit="root"),
    "tree-layered": spec((1.10, 1.10, 1.80), 7000, 80, "nature-foliage", circle(0.20), fit="root"),
    "tree-slender": spec((0.70, 0.70, 1.60), 7000, 80, "nature-foliage", circle(0.16), fit="root"),
    "tree-young": spec((0.66, 0.66, 1.20), 5000, 60, "nature-foliage", circle(0.12), fit="root"),
    "tree-young-twin": spec((0.74, 0.66, 1.06), 5000, 60, "nature-foliage", circle(0.12), fit="root"),
    "tree-young-lean": spec((0.58, 0.58, 1.34), 5000, 60, "nature-foliage", circle(0.12), fit="root"),
    "bush": spec((0.60, 0.50, 0.40), 3000, 40, "nature-foliage", circle(0.22)),
    "bush-tall": spec((0.48, 0.44, 0.54), 3000, 40, "nature-foliage", circle(0.22)),
    "bush-spread": spec((0.74, 0.52, 0.30), 3000, 40, "nature-foliage", circle(0.22)),
    "light-flower": spec((0.60, 0.54, 0.48), 5000, 40, "nature-foliage", circle(0.22)),
    "flower-bed": spec((0.70, 0.50, 0.25), 3500, 40, "nature-foliage"),
    "grass-tuft": spec((0.22, 0.20, 0.18), 600, 15, "nature-foliage"),
    "mushroom": spec((0.24, 0.22, 0.20), 1200, 15, "nature-foliage"),
    "pebbles": spec((0.26, 0.24, 0.06), 600, 15, "nature-foliage"),
    "rock-small": spec((0.40, 0.36, 0.28), 900, 20, "nature-foliage", circle(0.18)),
    "rock-large": spec((0.80, 0.72, 0.52), 1500, 35, "nature-foliage", circle(0.36)),
    "water-reed": spec((0.26, 0.24, 0.35), 1500, 30, "nature-foliage"),
    "water-flower": spec((0.28, 0.26, 0.12), 1500, 30, "nature-foliage"),
    "fence": spec((1.00, 0.12, 0.45), 1800, 25, "landmarks-props", box(0.50, 0.06)),
    "streetlight": spec((0.34, 0.22, 1.00), 2500, 40, "landmarks-props", circle(0.10)),
    "bench": spec((0.80, 0.35, 0.45), 3000, 45, "landmarks-props", box(0.40, 0.18)),
    "well": spec((0.80, 0.80, 0.80), 6000, 70, "landmarks-props", circle(0.38)),
    "festival-stage": spec((1.80, 1.20, 1.00), 12000, 100, "landmarks-props", box(0.90, 0.60)),
    "memory-gate": spec((1.40, 0.50, 1.60), 12000, 100, "landmarks-props", box(0.15, 0.25, -0.55), box(0.15, 0.25, 0.55), lock_x=True),
    "bridge": spec((1.00, 2.00, 0.35), 12000, 80, "landmarks-props", box(0.05, 1.00, -0.48), box(0.05, 1.00, 0.48), lock_x=True, z_offset=-0.025),
    "shore-post": spec((0.24, 0.24, 0.50), 1000, 30, "nature-foliage", circle(0.08)),
    "bread-crate": spec((0.36, 0.28, 0.26), 1500, 40, "life-props", box(0.18, 0.14)),
    "book-stack": spec((0.36, 0.28, 0.30), 1500, 40, "life-props", box(0.18, 0.14)),
    "tool-rack": spec((0.56, 0.32, 0.55), 3500, 40, "life-props", box(0.28, 0.16)),
    "barrel": spec((0.30, 0.30, 0.42), 1500, 40, "life-props", circle(0.15)),
    "log": spec((0.60, 0.20, 0.22), 1500, 40, "life-props", box(0.30, 0.10)),
    "signboard": spec((0.48, 0.22, 0.90), 1500, 35, "landmarks-props", box(0.22, 0.10)),
}

# Corner of the plaza as a composition check: x, y in Blender metres.
SHOWCASE = {
    "plaza-hall": (0.0, 1.8), "entrance-house": (-2.1, -0.4), "festival-stage": (2.1, 0.5), "well": (-0.9, 0.4), "bench": (0.9, 0.4),
    "streetlight": (-0.9, -0.8), "signboard": (0.85, -0.35), "fence": (-1.8, -1.6), "tree-round": (-2.3, 1.6), "bush": (1.6, -1.1),
    "flower-bed": (0.9, -0.9), "grass-tuft": (-0.5, -1.5), "pebbles": (0.4, -1.6), "memory-gate": (2.3, -1.9), "tree-layered": (-3.0, 0.4),
    "tree-slender": (3.2, 1.9), "tree-young": (-1.4, -2.4),
}


def builder_for(key):
    name = "build_" + key.replace("-", "_")
    return next(getattr(module, name) for module in (sanctum_architecture, sanctum_landmarks, sanctum_flora) if hasattr(module, name))


def show(objects, places):
    for key, obj in objects.items():
        obj.hide_render = key not in places
        obj.location = (*places.get(key, (0.0, 0.0)), 0.0)


def render_overviews(objects, camera):
    def ground(pb):
        pb.box((8.0, 8.0, 0.08), (0.0, 0.0, -0.041), PALETTE["grass"], bevel=0.0)
        pb.box((2.2, 6.8, 0.004), (0.0, 0.0, 0.001), PALETTE["path"], bevel=0.0)
        # 0.6 m stand-in for the player: scale reference only.
        pb.ball(0.17, (0.0, -0.8, 0.30), PALETTE["cream"], scale=(1.0, 1.0, 1.76))
    stage = flat_object("_ShowcaseGround", ground)
    show(objects, SHOWCASE)
    shoot(camera, Vector((0.0, 0.3, 0.55)), view_from(45.0, 35.0), 6.6, os.path.join(PREVIEWS_ENV_DIR, "preview-zone-entrance-plaza.png"), 1024)
    bpy.data.objects.remove(stage, do_unlink=True)

    columns, step = 7, 1.9
    rows = math.ceil(len(objects) / columns)
    # Along the screen axes of the game camera, so the grid fills the picture.
    right, back = Vector((1.0, 1.0)).normalized(), Vector((-1.0, 1.0)).normalized()
    places = {}
    for index, key in enumerate(objects):
        p = right * ((index % columns - (columns - 1) * 0.5) * step) + back * (((rows - 1) * 0.5 - index // columns) * step * 1.7)
        places[key] = (p.x, p.y)
    show(objects, places)
    shoot(camera, Vector((0.0, 0.0, 0.5)), view_from(45.0, 35.0), columns * step, os.path.join(PREVIEWS_ENV_DIR, "preview-kit-overview.png"), 1536)
    show(objects, {key: (0.0, 0.0) for key in objects})


def main():
    print(f"[INFO] build_environment.py on Blender {bpy.app.version_string}")
    camera = setup_preview_studio()
    targets = os.environ.get("ABRAXAS_ENV_TARGETS")
    objects, records = {}, {}
    for key in targets.split(",") if targets else ASSET_SPECS:
        asset = ASSET_SPECS[key]
        obj = build_object(key, builder_for(key), asset["dims"], **asset["fit"])
        records[key] = {
            **export_record(obj, key, asset["max_tri"], asset["max_kib"] * 1024),
            "collision": asset["collision"],
            "concept": f"assets/source/concepts/environment/{asset['sheet']}.png",
            "preview": f"assets/source/previews/environment/{key}.png",
            "revisionAuthor": REVISION_AUTHOR,
        }
        render_4up_preview(obj, key, asset["dims"], camera)
        obj.hide_render = True
        objects[key] = obj
    merge_metadata(records)
    if targets:
        print("[INFO] Partial build: overviews and environment_kit.blend left unchanged")
    else:
        render_overviews(objects, camera)
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(SOURCE_ENV_DIR, "environment_kit.blend"), compress=True)
    print(f"[INFO] Built {len(records)} assets: {sum(r['triangles'] for r in records.values())} triangles, {sum(r['bytes'] for r in records.values())} bytes")


if __name__ == "__main__":
    main()
