# -*- coding: utf-8 -*-
"""Builds the wildflower clusters and the small grass clump, with one preview sheet of all six.

    blender -b --python-exit-code 1 -P assets/source/environment/build_flowers.py

Shapes come from sanctum_flora.py. ABRAXAS_ENV_TARGETS=key,key exports some keys only and skips the sheet.
"""
import os
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.dont_write_bytecode = True

import sanctum_flora
from sanctum_kit import PALETTE as KIT
from sanctum_pipeline import PREVIEWS_ENV_DIR, REVISION_AUTHOR, build_object, export_record, flat_object, merge_metadata, save_pixels, setup_preview_studio, shoot, view_from

GREEN = {"nature_leaf_dark": "#2F6F7A", "nature_leaf": "#3F8E94", "nature_leaf_light": "#7FA6C9"}


def cluster(height, seed, petal_deep, petal, heart):
    return {"dims": (0.28, 0.28, height), "seed": seed, "petal_deep": petal_deep, "petal_color": petal, "center_color": heart}


# Petals run from a deeper throat to the species colour at the tip.
FLOWER_SPECS = {
    "flower-cluster-red": cluster(0.16, 1, "#DB6D8C", "#F29BAE", "#FFF6D6"),
    "flower-cluster-yellow": cluster(0.15, 2, "#F2C46E", "#FFE8A3", "#FFD27A"),
    "flower-cluster-white": cluster(0.14, 3, "#CFC2EA", "#FAF5FF", "#FFE28A"),
    "flower-cluster-pink": cluster(0.16, 4, "#D79FDD", "#F6E2FF", "#FFE28A"),
    "flower-cluster-purple": cluster(0.17, 5, "#9080D0", "#C9B8F5", "#FFF6D6"),
}
GRASS = "grass-small"
GRASS_DIMS = (0.18, 0.18, 0.10)
CLUSTER_BUDGET = (1600, 20000)
GRASS_BUDGET = (400, 15360)


def render_sheet(objects, camera):
    """Upper half at the game angle, lower half head-on, next to a 0.6 m stand-in for the player."""
    def stage(pb):
        pb.box((3.2, 1.2, 0.04), (0.0, 0.0, -0.0205), KIT["grass"], bevel=0.0)
        pb.ball(0.17, (-1.05, 0.0, 0.30), KIT["cream"], scale=(1.0, 1.0, 1.76))
    ground = flat_object("_FlowerStage", stage)
    for index, obj in enumerate(objects.values()):
        obj.location = (-0.66 + index * 0.36, 0.0, 0.0)
    sheet = []
    for name, direction, target in (("front", view_from(0.0, 6.0), Vector((0.05, 0.0, 0.24))), ("game", view_from(20.0, 35.0), Vector((0.05, 0.0, 0.16)))):
        path = os.path.join(bpy.app.tempdir, f"flowers_{name}.png")
        shoot(camera, target, direction, 2.7, path, (1024, 512))
        image = bpy.data.images.load(path)
        sheet += list(image.pixels)
        bpy.data.images.remove(image)
    save_pixels(sheet, 1024, os.path.join(PREVIEWS_ENV_DIR, "flowers.png"))
    bpy.data.objects.remove(ground, do_unlink=True)


def main():
    print(f"[INFO] build_flowers.py on Blender {bpy.app.version_string}")
    camera = setup_preview_studio()
    targets = os.environ.get("ABRAXAS_ENV_TARGETS")
    objects, records = {}, {}
    for key in targets.split(",") if targets else (*FLOWER_SPECS, GRASS):
        if key == GRASS:
            obj, budget = build_object(key, sanctum_flora.build_grass_small, GRASS_DIMS), GRASS_BUDGET
        else:
            spec, budget = FLOWER_SPECS[key], CLUSTER_BUDGET
            obj = build_object(key, lambda pb: sanctum_flora.build_wildflowers(pb, spec, GREEN), spec["dims"])
        records[key] = {
            **export_record(obj, key, *budget),
            "collision": [],
            "concept": "assets/source/concepts/environment/nature-foliage.png",
            "preview": "assets/source/previews/environment/flowers.png",
            "revisionAuthor": REVISION_AUTHOR,
        }
        objects[key] = obj
    if len(objects) == len(FLOWER_SPECS) + 1:
        render_sheet(objects, camera)
    merge_metadata(records)


if __name__ == "__main__":
    main()
