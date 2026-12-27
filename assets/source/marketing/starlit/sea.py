"""Render the pearl, the greeting and the final reverse dolly from the v8 stage."""
from pathlib import Path
import runpy
from math import sin, cos

import bpy
import numpy as np
from mathutils import Vector

v8 = runpy.run_path(str(Path(__file__).resolve().parents[2] / "cinematics/prelude-v8/build_film.py"))
sea = v8["sea"]
ease, mix = sea.ease, sea.mix


def action(s):
    if s < 6.1:
        return float(np.interp(s, [0., .47, .92, 1.14, 1.32, 1.88, 2.34, 2.94, 4.38, 6.1],
                               [1.36, *sea.HEARTBEATS, sea.SHOT_INNER, *sea.CRACK_HITS, sea.BURST, 10.98, 13.12]))
    if s < 9.5:
        return float(np.interp(s, [6.1, 7.29, 8.22, 9.5], [sea.SHOT_DEMI, 15.85, sea.DEMI_TOUCH, 17.23]))
    return float(np.interp(s, [24., 25.07, 27.03, 30.], [18.28, 19.89, 21.94, 24.]))


def stage(rng):
    # Stretch the underside of the violet sky down to meet the reflections.
    night = sea.Sky.NIGHT
    sea.Sky.NIGHT = (night[0], (.422, night[1][1]), (.463, "#483869"), *night[2:])
    updates = v8["build_stage"](rng)
    rig = bpy.context.scene.camera
    lens = rig.data
    # Let the water dissolve into the sky before the crane exposes the end of the mesh.
    tree = bpy.data.materials["MirrorSea"].node_tree
    depth = tree.nodes.new("ShaderNodeCameraData")
    fog = tree.nodes.new("ShaderNodeMapRange")
    fog.interpolation_type = "SMOOTHERSTEP"
    fog.inputs["From Min"].default_value = 74.
    fog.inputs["From Max"].default_value = 268.
    air = tree.nodes.new("ShaderNodeBsdfTransparent")
    fade = tree.nodes.new("ShaderNodeMixShader")
    tree.links.new(depth.outputs["View Distance"], fog.inputs["Value"])
    tree.links.new(fog.outputs[0], fade.inputs[0])
    tree.links.new(tree.nodes["Principled BSDF"].outputs[0], fade.inputs[1])
    tree.links.new(air.outputs[0], fade.inputs[2])
    tree.links.new(fade.outputs[0], tree.nodes["Material Output"].inputs["Surface"])

    def frame(s):
        t = action(s)
        for update in updates:
            update(t)
        bpy.data.objects["SeaMist"].hide_render = True
        lens.shift_x = lens.shift_y = 0.
        if s < 1.14:
            # Keep a low horizon and let the second ring pass the camera.
            u = s / 1.14
            shot = sea.shot_twilight(mix(2.26, sea.SHOT_INNER, u))
            rig.location = shot["eye"]
            rig.rotation_quaternion = (shot["look"]-rig.location).to_track_quat("-Z", "Y")
            lens.lens = sea.lens_from_fov(shot["fov"])
            lens.dof.focus_distance = shot["focus"]
        elif s < 2.94:
            lens.lens *= 1 + .31*ease(1.36, 2.88, s)
        elif s < 4.4:
            lens.lens *= 1 + .33*ease(3.08, 4.39, s)
            lens.shift_y = .019*ease(3.22, 4.4, s)
        elif s < 6.1:
            # Stand at the child's eye level. Leave the sea to the left for the first line.
            x, y = sea.place(v8["HERO_PATH"], t)
            ang = mix(-.19, -.6, (s-4.4)/1.7)
            target = Vector((x, y, .586))
            rig.location = target + Vector((sin(ang)*2.2, cos(ang)*2.2, .014))
            rig.rotation_quaternion = (target-rig.location).to_track_quat("-Z", "Y")
            lens.lens = sea.lens_from_fov(mix(19.5, 16., (s-4.4)/1.7))
            lens.shift_x = -.203
            lens.dof.focus_distance = 1.989
            lens.dof.aperture_fstop = 5.8
        elif s < 7.6:
            lens.lens *= 1 - .026*ease(6.1, 7.6, s)
        elif s < 9.5:
            # The glint sits between two faces. Keep the eye line fixed through the cut.
            lens.lens *= 1.805 + .225*ease(7.4, 9.46, s)
            lens.shift_y = .036 - .025*ease(8.03, 9.46, s)
            lens.dof.aperture_fstop = 7.2
        elif s >= 24.:
            # Finish the tilt before the title arrives. Hold the island low through the crane.
            lens.shift_y = .126*ease(25.8, 26.76, s) - .096*ease(27.6, 30., s)
            follow = ease(25.86, 26.65, s)*(1. - ease(27.56, 29.65, s))
            lens.lens *= 1.10 - .07*ease(24., 26.64, s) + .116*follow

    return [frame]


if __name__ == "__main__":
    assert all(abs(action(s)-t) < 1e-5 for s, t in zip(
        (1.32, 1.88, 2.34, 2.94, 8.22), (*sea.CRACK_HITS, sea.BURST, sea.DEMI_TOUCH)))
    sea.main(stage=stage)
