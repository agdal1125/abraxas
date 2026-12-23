"""Shoot the opening on the village trailer's 30 fps clock, before the cut to Three.js."""
from pathlib import Path
import runpy

import bpy
import numpy as np

source = Path(__file__).resolve().parents[2] / "cinematics" / "prelude-v7"
opening = runpy.run_path(str(source / "build_film.py"))
sea = opening["sea"]


def action(time):
    # The first pulse, three cracks, bloom and greeting follow the five-bar score.
    if time < 6.0:
        return float(np.interp(time, (0., .47, .76, 1.1, 1.32, 1.88, 2.34, 2.94, 6.0),
                               (1.26, 2.2, 3.12, sea.SHOT_INNER, *sea.CRACK_HITS, sea.BURST, 12.46)))
    return float(np.interp(time, (6., 7.45, 8.22, 9.25),
                           (sea.SHOT_DEMI, 15.85, sea.DEMI_TOUCH, 17.23)))


def build_stage(rng):
    updates = opening["build_stage"](rng)
    rig = bpy.context.scene.camera
    camera = rig.data

    def frame(time):
        t = action(time)
        for update in updates:
            update(t)
        if time < 1.1:
            # One dolly movement across the first two heartbeats.
            shot = sea.shot_twilight(sea.mix(1.26, sea.SHOT_INNER, time / 1.1))
            rig.location = shot["eye"]
            rig.rotation_quaternion = (shot["look"] - shot["eye"]).to_track_quat("-Z", "Y")
            camera.lens = sea.lens_from_fov(shot["fov"])
            camera.dof.focus_distance = shot["focus"]
        # Move closer as the pearl sinks, keeping both feet and the tips of the hood in frame.
        push = sea.ease(9.66, 10.9, t) * (1.0 - sea.ease(11.2, 13., t)) if t < sea.SHOT_DEMI else 0.
        camera.lens *= 1.0 + .38 * push
        camera.shift_y = .021 * push

    return [frame]


if __name__ == "__main__":
    assert all(abs(action(s) - t) < 1e-6 for s, t in ((.47, 2.2), (2.94, sea.BURST), (8.22, sea.DEMI_TOUCH)))
    sea.main(stage=build_stage)
