"""Renders the link preview backdrop (1200x630) for client/public/og.jpg with Blender Cycles.

The world, mirror sea, cracked egg and floating sanctum come from the opening film's generator
(assets/source/cinematics/prelude-v4/build_film.py), frozen just after the egg opens. The star-born hero and Demi are
the game's own character cards (client/public/assets/abraxas/sprites/*.webp, front view), stood up as flat cards the
way the game draws them, so the preview shows the same faces the player meets.

Run: blender -b --python-exit-code 1 -P build_og.py -- --out <dir> [--samples 96]
Then: node compose_og.mjs <dir>/backdrop.png   (adds the wordmark and writes client/public/og.jpg)
"""
import argparse
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "..", "cinematics", "prelude-v4"))
import build_film as film  # noqa: E402

# The moment the shell parts: petals just opening, light pouring out of the seams.
EGG_T = 9.8
WIDTH, HEIGHT = 1200, 630


def card(name, sprite, height, location, camera_eye, glow=1.0):
    """A character card: the front third of a sprite sheet on an upright plane turned to face the camera."""
    path = os.path.join(film.ASSETS, "assets", "abraxas", "sprites", f"{sprite}.webp")
    image = bpy.data.images.load(path)
    w, h = image.size
    aspect = (w / 3) / h
    material = bpy.data.materials.new(f"Card_{name}")
    material.use_nodes = True
    nodes, links = material.node_tree.nodes, material.node_tree.links
    nodes.clear()
    out = nodes.new("ShaderNodeOutputMaterial")
    tex = nodes.new("ShaderNodeTexImage")
    tex.image = image
    tex.interpolation = "Cubic"
    emit = nodes.new("ShaderNodeEmission")
    emit.inputs["Strength"].default_value = glow
    clear = nodes.new("ShaderNodeBsdfTransparent")
    mix = nodes.new("ShaderNodeMixShader")
    links.new(tex.outputs["Color"], emit.inputs["Color"])
    links.new(tex.outputs["Alpha"], mix.inputs[0])
    links.new(clear.outputs[0], mix.inputs[1])
    links.new(emit.outputs[0], mix.inputs[2])
    links.new(mix.outputs[0], out.inputs["Surface"])

    half = height * aspect / 2
    verts = np.array(((-half, 0, 0), (half, 0, 0), (half, 0, height), (-half, 0, height)))
    obj = film.make_mesh(name, verts, quads=np.array(((0, 1, 2, 3),)), material=material)
    uv = obj.data.uv_layers.new(name="UVMap")
    for loop, (u, v) in zip(uv.data, ((0, 0), (1 / 3, 0), (1 / 3, 1), (0, 1))):
        loop.uv = (u, v)
    obj.location = location
    facing = Vector(camera_eye) - Vector(location)
    obj.rotation_euler = (0.0, 0.0, math.atan2(facing.x, -facing.y))
    obj.visible_shadow = False
    return obj


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", required=True)
    parser.add_argument("--samples", type=int, default=96)
    args = parser.parse_args(argv)

    film.clear_scene()
    kit = film.Kit()
    film.build_world()
    film.setup_render(argparse.Namespace(samples=args.samples, width=WIDTH))
    scene = bpy.context.scene
    scene.render.resolution_x, scene.render.resolution_y = WIDTH, HEIGHT
    film.build_mirror_sea()(film.SHOT_REVEAL)  # The starlit stepping stones toward the sanctum are showing.
    film.build_sky_stars_and_monoliths()
    # Pushed back and lifted so the island floats clear of the hero, with sky between it and its reflection.
    film.SANCTUM_ORIGIN = np.array((0.0, 40.0, 2.4))
    film.build_sanctum(kit)(film.SHOT_REVEAL)
    # The island's dark underside would mirror as a black lens on the sea; the sea reflects the sky there instead.
    for obj in bpy.data.collections["AstralSanctum"].objects:
        if obj.name.startswith("terrain"):
            obj.visible_glossy = False
    egg = film.CosmicEgg()
    egg.update(EGG_T)
    egg.point.data.energy *= 0.55

    # A low three-quarter view: the cracking egg and the two cards in front, the sanctum floating behind.
    eye = Vector((0.95, -4.5, 1.25))
    look = Vector((0.4, 5.7, 0.62))
    camera = bpy.data.objects.new("Camera", bpy.data.cameras.new("Camera"))
    scene.collection.objects.link(camera)
    scene.camera = camera
    camera.location = eye
    camera.rotation_mode = "QUATERNION"
    camera.rotation_quaternion = (look - eye).to_track_quat("-Z", "Y")
    camera.data.sensor_fit = "HORIZONTAL"
    camera.data.sensor_width = 36.0
    camera.data.lens = 30.0
    camera.data.clip_start = 0.02
    camera.data.clip_end = 1000.0
    camera.data.dof.use_dof = True
    camera.data.dof.focus_distance = (Vector((0.86, -0.12, 0.5)) - eye).length
    camera.data.dof.aperture_fstop = 6.5

    card("StarChild", "player", 0.92, (0.86, -0.12, film.SEA_Z), eye, glow=1.0)
    card("Demi", "demi", 0.58, (1.42, 0.42, film.SEA_Z), eye, glow=0.95)

    os.makedirs(args.out, exist_ok=True)
    scene.render.filepath = os.path.join(os.path.abspath(args.out), "backdrop.png")
    bpy.ops.render.render(write_still=True)
    print("OG backdrop", scene.render.filepath, flush=True)


main()
