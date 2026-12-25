"""The link preview: the same two actors on the mirror sea, facing the viewer. Title is composed afterwards."""
import argparse
import bpy
import sys
from pathlib import Path

import numpy as np
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import importlib.util
spec = importlib.util.spec_from_file_location("prelude_v8", Path(__file__).resolve().parent / "build_film.py")
film = importlib.util.module_from_spec(spec)
spec.loader.exec_module(film)
sea = film.sea

T = 16.45
HERO = (-.42, 1.52)
DEMI = (-1.06, 1.68)
# Seated, Demi lifts the muzzle toward the star child. Facing the viewer, the level gaze after the turn reads better.
POSE = 17.86


def stand(actor, spot, yaw, t):
    actor.keys = [(0., *spot), (sea.DURATION, *spot)]
    actor.dist = lambda _: 0.
    place = actor.place
    # The path has risen by then; keep both on the water of the shared moment.
    actor.place = lambda _, vertices, __: place(T, vertices, yaw)
    actor.update(t)


args = argparse.ArgumentParser()
args.add_argument("--out", required=True)
args.add_argument("--width", type=int, default=1200)
args.add_argument("--samples", type=int, default=64)
args = args.parse_args(sys.argv[sys.argv.index("--") + 1:])
args.cpu = False
sea.clear_scene()
sea.setup_render(args)
scene = bpy.context.scene
scene.render.resolution_y = round(args.width * 630 / 1200)
updaters = film.build_stage(np.random.default_rng(42))
for update in updaters:
    update(T)
for figure in [u.__self__ for u in updaters if isinstance(getattr(u, "__self__", None), film.Figure)]:
    if isinstance(figure, film.StarChild):
        stand(figure, HERO, .10, 14.95)
    else:
        stand(figure, DEMI, -.30, POSE)
for name in ("GreetingGlint", "Greeting veil"):
    bpy.data.objects[name].hide_render = True
bpy.data.objects["Star at the nose"].data.energy = 0.
eye, look = Vector((.02, 5.75, .78)), Vector((.02, 1.52, .53))
camera = scene.camera
camera.location = eye
camera.rotation_quaternion = (look - eye).to_track_quat("-Z", "Y")
camera.data.lens = sea.lens_from_fov(23.5)
camera.data.dof.use_dof = False
scene.render.filepath = args.out
bpy.ops.render.render(write_still=True)
