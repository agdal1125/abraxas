"""Renders the Abraxas opening film (prelude-v6: Twilight-to-Astral Mirror Sea Awakening, 24.0s) with Blender Cycles.

Run through scripts/render-prelude.mjs. Every object, light, material value and camera on screen is a pure function of
film time t, so any still or frame range renders deterministically. The beat times match prelude-audio-v4.m4a
(heartbeats 2.2/4.0, cracks 5.8/7.1/8.4, bloom 9.4, ripples 11.4/12.6/13.8, Demi's chime 16.2, music swell from 10.0).

Characters follow assets/source/concepts/characters-v2: the hatchling (player) is a pearl eggshell hood with a night-sky
face and two star eyes, Demi is a plain white Maltese-Shih Tzu puppy with smooth porcelain-velvet forms (no fur clumps,
no star pattern, no glow ring before the name reveal).
"""
import argparse
import json
import math
import os
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "..", ".."))
ASSETS = os.path.join(ROOT, "client", "public")
DURATION = 24.0
FPS = 24

# Story beats (locked to prelude-audio-v4.m4a)
HEARTBEATS = (2.2, 4.0)
SHOT_INNER = 5.0
CRACK_HITS = (5.8, 7.1, 8.4)
BURST = 9.4
STAND = 10.6
FIRST_STEPS = (11.4, 12.6, 13.8)
SHOT_DEMI = 15.0
DEMI_TOUCH = 16.2
DEMI_LEAD = 17.4
SHOT_REVEAL = 20.0

SEA_Z = 0.0
SANCTUM_ORIGIN = np.array((0.0, 40.0, 5.6))
ERRAND_PREFIXES = ("moka-", "or-", "lumi-", "echo-")
# Constellation beams keep each guardian's canon colour (cosmic-overhaul-canon 2.2).
GUARDIAN_BEAMS = (("plaza", "#FF7A59"), ("bakery", "#FFB020"), ("library", "#8E6BFF"), ("smithy", "#14B8A6"))


# ---------------------------------------------------------------- math helpers
def linear(hex_color):
    def channel(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    value = hex_color.lstrip("#")
    return np.array([channel(int(value[i:i + 2], 16) / 255) for i in (0, 2, 4)])


def rgba(hex_color):
    return (*linear(hex_color), 1.0)


def clamp(x, a=0.0, b=1.0):
    return min(b, max(a, float(x)))


def mix(a, b, k):
    return a + (b - a) * k


def ease(edge0, edge1, x):
    u = clamp((x - edge0) / (edge1 - edge0))
    return u * u * (3 - 2 * u)


def ease_out(edge0, edge1, x):
    u = clamp((x - edge0) / (edge1 - edge0))
    return 1 - (1 - u) ** 3


def track(t, keys):
    """Smoothstep between (time, value) keys; values may be scalars or tuples."""
    if t <= keys[0][0]:
        return np.asarray(keys[0][1], dtype=float)
    for (t0, v0), (t1, v1) in zip(keys, keys[1:]):
        if t <= t1:
            return np.asarray(v0, dtype=float) + (np.asarray(v1, dtype=float) - np.asarray(v0, dtype=float)) * ease(t0, t1, t)
    return np.asarray(keys[-1][1], dtype=float)


def pulse(t, start, attack, decay):
    if t < start:
        return 0.0
    k = t - start
    return clamp(k / attack) * math.exp(-max(0.0, k - attack) * decay)


def hash01(*values):
    v = math.sin(sum(x * m for x, m in zip(values, (127.1, 311.7, 74.7, 19.3)))) * 43758.5453
    return v - math.floor(v)


def zigzag(x):
    """Triangle wave in [-1, 1] with period 1: crisp crack teeth."""
    f = x - math.floor(x)
    return 4 * abs(f - 0.5) - 1


# Night factor: twilight at 0s settles into the full astral night by the time Demi arrives.
def night(t):
    return ease(0.6, 16.5, t)


# ---------------------------------------------------------------- blender helpers
def link(obj, collection=None):
    (collection or bpy.context.scene.collection).objects.link(obj)
    return obj


def make_mesh(name, verts, quads=None, tris=None, material=None, collection=None, smooth_faces=False):
    quads = np.zeros((0, 4), dtype=np.int32) if quads is None else np.asarray(quads, dtype=np.int32).reshape(-1, 4)
    tris = np.zeros((0, 3), dtype=np.int32) if tris is None else np.asarray(tris, dtype=np.int32).reshape(-1, 3)
    mesh = bpy.data.meshes.new(name)
    mesh.vertices.add(len(verts))
    mesh.vertices.foreach_set("co", np.asarray(verts, dtype=np.float32).ravel())
    loops = np.concatenate((quads.ravel(), tris.ravel())).astype(np.int32)
    mesh.loops.add(len(loops))
    mesh.loops.foreach_set("vertex_index", loops)
    mesh.polygons.add(len(quads) + len(tris))
    starts = np.concatenate((np.arange(len(quads)) * 4, len(quads) * 4 + np.arange(len(tris)) * 3))
    mesh.polygons.foreach_set("loop_start", starts.astype(np.int32))
    mesh.update(calc_edges=True)
    mesh.polygons.foreach_set("use_smooth", np.full(len(mesh.polygons), bool(smooth_faces), dtype=bool))
    if material:
        mesh.materials.append(material)
    return link(bpy.data.objects.new(name, mesh), collection)


def from_bmesh(name, data, material=None, parent=None, smooth_faces=True, collection=None):
    verts = np.array([v.co[:] for v in data.verts])
    faces = [[v.index for v in f.verts] for f in data.faces]
    data.free()
    quads = [f for f in faces if len(f) == 4]
    tris = [f for f in faces if len(f) == 3]
    for f in faces:
        if len(f) > 4:
            tris.extend((f[0], f[k], f[k + 1]) for k in range(1, len(f) - 1))
    obj = make_mesh(name, verts, quads=quads or None, tris=tris or None, material=material, collection=collection, smooth_faces=smooth_faces)
    obj.parent = parent
    return obj


def pivot(name, parent=None, location=(0.0, 0.0, 0.0)):
    obj = link(bpy.data.objects.new(name, None))
    obj.parent = parent
    obj.location = location
    obj.rotation_mode = "XYZ"
    return obj


def ellipsoid(name, center, radii, material, parent=None, segments=40, rings=20):
    data = bmesh.new()
    bmesh.ops.create_uvsphere(data, u_segments=segments, v_segments=rings, radius=1.0)
    for v in data.verts:
        v.co = Vector((v.co.x * radii[0] + center[0], v.co.y * radii[1] + center[1], v.co.z * radii[2] + center[2]))
    return from_bmesh(name, data, material, parent)


def tube(name, points, radii, material, parent=None, segments=24, caps=True):
    """Smooth lofted tube through points with elliptical (rx, rz) or round radii; used for ears and the tail."""
    points = [np.asarray(p, dtype=float) for p in points]
    verts, quads, tris = [], [], []
    up = np.array((0.0, 0.0, 1.0))
    for i, p in enumerate(points):
        tangent = points[min(i + 1, len(points) - 1)] - points[max(i - 1, 0)]
        tangent /= max(np.linalg.norm(tangent), 1e-6)
        side = np.cross(tangent, up) if not i else side - tangent * np.dot(side, tangent)
        if np.linalg.norm(side) < 1e-4:
            side = np.cross(tangent, np.eye(3)[np.argmin(np.abs(tangent))])
        side /= np.linalg.norm(side)
        normal = np.cross(side, tangent)
        r = radii[i] if np.ndim(radii[i]) else (radii[i], radii[i])
        for k in range(segments):
            a = k / segments * math.tau
            verts.append(p + side * math.cos(a) * r[0] + normal * math.sin(a) * r[1])
    for i in range(len(points) - 1):
        for k in range(segments):
            a, b = i * segments + k, i * segments + (k + 1) % segments
            quads.append((a, b, b + segments, a + segments))
    if caps:
        for end, sign in ((0, 1), (len(points) - 1, -1)):
            centre = len(verts)
            verts.append(points[end])
            for k in range(segments):
                a, b = end * segments + k, end * segments + (k + 1) % segments
                tris.append((centre, b, a) if sign > 0 else (centre, a, b))
    obj = make_mesh(name, np.array(verts), quads=quads, tris=tris, material=material, smooth_faces=True)
    obj.parent = parent
    return obj


def surface_point(center, radii, direction):
    d = direction / np.linalg.norm(direction)
    s = 1.0 / math.sqrt(sum((d[i] / radii[i]) ** 2 for i in range(3)))
    return np.asarray(center) + d * s


def frame_axes(axis):
    n = np.asarray(axis, dtype=float)
    n /= np.linalg.norm(n)
    w = np.array((0.0, 0.0, 1.0)) - n * n[2]
    if np.linalg.norm(w) < 1e-4:
        w = np.array((0.0, 1.0, 0.0))
    w /= np.linalg.norm(w)
    u = np.cross(w, n)
    return n, u, w


def patch_direction(n, u, w, angle, alpha):
    return math.cos(angle) * n + math.sin(angle) * (math.cos(alpha) * u + math.sin(alpha) * w)


def ellipsoid_patch(name, center, radii, axis, extent, material, parent, offset=0.004, rings=16, segments=144):
    """A window conforming to an ellipsoid (face, chest). extent(alpha) gives the angular radius."""
    n, u, w = frame_axes(axis)
    verts = [surface_point(center, radii, n) + n * offset]
    for i in range(1, rings + 1):
        for j in range(segments):
            alpha = j / segments * math.tau
            d = patch_direction(n, u, w, extent(alpha) * i / rings, alpha)
            verts.append(surface_point(center, radii, d) + d * offset)
    tris = [(0, 1 + j, 1 + (j + 1) % segments) for j in range(segments)]
    quads = []
    for i in range(rings - 1):
        for j in range(segments):
            a = 1 + i * segments + j
            b = 1 + i * segments + (j + 1) % segments
            quads.append((a, a + segments, b + segments, b))
    obj = make_mesh(name, np.array(verts), quads=quads, tris=tris, material=material, smooth_faces=True)
    obj.parent = parent
    return obj


def patch_rim(name, center, radii, axis, extent, material, parent, inner=0.987, outer=1.018, offset=0.007, segments=144):
    n, u, w = frame_axes(axis)
    verts, quads = [], []
    for j in range(segments):
        alpha = j / segments * math.tau
        for scale in (inner, outer):
            d = patch_direction(n, u, w, extent(alpha) * scale, alpha)
            verts.append(surface_point(center, radii, d) + d * offset)
    for j in range(segments):
        a, b = 2 * j, 2 * ((j + 1) % segments)
        quads.append((a, b, b + 1, a + 1))
    obj = make_mesh(name, np.array(verts), quads=quads, material=material, smooth_faces=True)
    obj.parent = parent
    return obj


def star_shape(name, size, material, parent, points=4, inner=0.28, thickness=0.004):
    verts = [(0.0, thickness, 0.0)]
    for k in range(points * 2):
        a = k / (points * 2) * math.tau
        r = size if k % 2 == 0 else size * inner
        verts.append((math.sin(a) * r, 0.0, math.cos(a) * r))
    tris = [(0, 1 + k, 1 + (k + 1) % (points * 2)) for k in range(points * 2)]
    obj = make_mesh(name, np.array(verts), tris=tris, material=material)
    obj.parent = parent
    return obj


def orient_to(obj, direction):
    """Points the object's local +Y along direction (used for eye discs and stars on curved faces)."""
    obj.rotation_mode = "QUATERNION"
    obj.rotation_quaternion = Vector(direction).to_track_quat("Y", "Z")


def hide(objects, hidden):
    for obj in objects:
        obj.hide_render = hidden


def descendants(root):
    return [root, *root.children_recursive]


def clear_scene():
    for block in (bpy.data.objects, bpy.data.meshes, bpy.data.materials, bpy.data.lights, bpy.data.cameras, bpy.data.collections, bpy.data.worlds):
        for item in list(block):
            block.remove(item)


# ---------------------------------------------------------------- materials
def principled(name, color, roughness=0.5, **inputs):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    bsdf = material.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = rgba(color)
    bsdf.inputs["Roughness"].default_value = roughness
    names = {
        "metallic": "Metallic", "coat": "Coat Weight", "coat_roughness": "Coat Roughness", "sheen": "Sheen Weight",
        "sheen_roughness": "Sheen Roughness", "subsurface": "Subsurface Weight", "subsurface_scale": "Subsurface Scale",
        "film": "Thin Film Thickness", "film_ior": "Thin Film IOR", "specular": "Specular IOR Level", "strength": "Emission Strength",
    }
    for key, value in inputs.items():
        if key == "emission":
            bsdf.inputs["Emission Color"].default_value = rgba(value)
        elif key == "sheen_tint":
            bsdf.inputs["Sheen Tint"].default_value = rgba(value)
        elif key == "subsurface_radius":
            bsdf.inputs["Subsurface Radius"].default_value = value
        else:
            bsdf.inputs[names[key]].default_value = value
    return material


def add_rim(material, color, strength, power=3.0):
    """Adds a soft view-facing starlight rim on top of a Principled material; returns the strength socket."""
    nodes, links = material.node_tree.nodes, material.node_tree.links
    out = nodes["Material Output"]
    bsdf = nodes["Principled BSDF"]
    layer = nodes.new("ShaderNodeLayerWeight")
    layer.inputs["Blend"].default_value = 0.5
    curve = nodes.new("ShaderNodeMath")
    curve.operation = "POWER"
    curve.inputs[1].default_value = power
    links.new(layer.outputs["Facing"], curve.inputs[0])
    emit = nodes.new("ShaderNodeEmission")
    emit.inputs["Color"].default_value = rgba(color)
    gain = nodes.new("ShaderNodeMath")
    gain.operation = "MULTIPLY"
    gain.inputs[1].default_value = strength
    links.new(curve.outputs[0], gain.inputs[0])
    links.new(gain.outputs[0], emit.inputs["Strength"])
    add = nodes.new("ShaderNodeAddShader")
    links.new(bsdf.outputs[0], add.inputs[0])
    links.new(emit.outputs[0], add.inputs[1])
    links.new(add.outputs[0], out.inputs["Surface"])
    return gain.inputs[1]


def emissive(name, color, strength):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    nodes, links = material.node_tree.nodes, material.node_tree.links
    nodes.clear()
    out = nodes.new("ShaderNodeOutputMaterial")
    emit = nodes.new("ShaderNodeEmission")
    emit.inputs["Color"].default_value = rgba(color)
    emit.inputs["Strength"].default_value = strength
    links.new(emit.outputs[0], out.inputs["Surface"])
    return material


def glow_card(name, color, strength):
    """Transparent emission whose alpha follows the mesh's generated Z/axis gradient; for rays and beams."""
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    nodes, links = material.node_tree.nodes, material.node_tree.links
    nodes.clear()
    out = nodes.new("ShaderNodeOutputMaterial")
    mixer = nodes.new("ShaderNodeMixShader")
    clear = nodes.new("ShaderNodeBsdfTransparent")
    emit = nodes.new("ShaderNodeEmission")
    emit.inputs["Color"].default_value = rgba(color)
    emit.inputs["Strength"].default_value = strength
    coords = nodes.new("ShaderNodeTexCoord")
    split = nodes.new("ShaderNodeSeparateXYZ")
    fade = nodes.new("ShaderNodeMath")
    fade.operation = "POWER"
    fade.inputs[1].default_value = 1.6
    invert = nodes.new("ShaderNodeMath")
    invert.operation = "SUBTRACT"
    invert.inputs[0].default_value = 1.0
    amount = nodes.new("ShaderNodeMath")
    amount.operation = "MULTIPLY"
    amount.inputs[1].default_value = 1.0
    links.new(coords.outputs["Generated"], split.inputs[0])
    links.new(split.outputs["Z"], invert.inputs[1])
    links.new(invert.outputs[0], fade.inputs[0])
    links.new(fade.outputs[0], amount.inputs[0])
    links.new(amount.outputs[0], mixer.inputs[0])
    links.new(clear.outputs[0], mixer.inputs[1])
    links.new(emit.outputs[0], mixer.inputs[2])
    links.new(mixer.outputs[0], out.inputs["Surface"])
    return material, amount.inputs[1]


def no_shadow(obj):
    obj.visible_shadow = False
    return obj


# ---------------------------------------------------------------- twilight-to-astral sky
class Sky:
    """World gradient that blends a coral-lavender twilight into the deep astral night (canon 4.1 palette)."""

    DUSK = ((0.0, "#2A2248"), (0.47, "#4B3F72"), (0.5, "#E39A86"), (0.507, "#C58C9E"), (0.525, "#8B6FA8"), (0.565, "#5A4A86"), (0.64, "#3A3168"), (1.0, "#1E1B38"))
    NIGHT = ((0.0, "#16132C"), (0.47, "#1E1B38"), (0.5, "#6E4D8A"), (0.515, "#443574"), (0.56, "#292357"), (0.66, "#1A1738"), (0.82, "#120F28"), (1.0, "#0B0A1C"))
    SUN = Vector((0.54, 1.0, 0.045)).normalized()
    MOON = Vector((0.85, -0.35, 0.55)).normalized()

    def __init__(self):
        world = bpy.data.worlds.new("AstralSky")
        bpy.context.scene.world = world
        world.use_nodes = True
        nodes, links = world.node_tree.nodes, world.node_tree.links
        coords = nodes.new("ShaderNodeTexCoord")
        direction = nodes.new("ShaderNodeVectorMath")
        direction.operation = "NORMALIZE"
        links.new(coords.outputs["Generated"], direction.inputs[0])
        split = nodes.new("ShaderNodeSeparateXYZ")
        links.new(direction.outputs[0], split.inputs[0])
        height = nodes.new("ShaderNodeMapRange")
        height.inputs["From Min"].default_value = -1.0
        height.inputs["From Max"].default_value = 1.0
        links.new(split.outputs["Z"], height.inputs["Value"])

        ramps = []
        for stops in (self.DUSK, self.NIGHT):
            ramp = nodes.new("ShaderNodeValToRGB")
            elements = ramp.color_ramp.elements
            while len(elements) < len(stops):
                elements.new(0.5)
            for element, (position, color) in zip(elements, stops):
                element.position = position
                element.color = rgba(color)
            links.new(height.outputs["Result"], ramp.inputs["Fac"])
            ramps.append(ramp)
        self.blend = nodes.new("ShaderNodeMix")
        self.blend.data_type = "RGBA"
        links.new(ramps[0].outputs["Color"], self.blend.inputs[6])
        links.new(ramps[1].outputs["Color"], self.blend.inputs[7])

        # Warm sunset glow around the setting sun, gone by nightfall.
        dot = nodes.new("ShaderNodeVectorMath")
        dot.operation = "DOT_PRODUCT"
        dot.inputs[1].default_value = self.SUN
        links.new(direction.outputs[0], dot.inputs[0])
        lobe = nodes.new("ShaderNodeMath")
        lobe.operation = "POWER"
        lobe.inputs[1].default_value = 84.0
        positive = nodes.new("ShaderNodeMath")
        positive.operation = "MAXIMUM"
        positive.inputs[1].default_value = 0.0
        links.new(dot.outputs["Value"], positive.inputs[0])
        links.new(positive.outputs[0], lobe.inputs[0])
        self.sun_gain = nodes.new("ShaderNodeMath")
        self.sun_gain.operation = "MULTIPLY"
        links.new(lobe.outputs[0], self.sun_gain.inputs[0])
        glow = nodes.new("ShaderNodeMix")
        glow.data_type = "RGBA"
        glow.blend_type = "ADD"
        links.new(self.sun_gain.outputs[0], glow.inputs["Factor"])
        links.new(self.blend.outputs[2], glow.inputs[6])
        glow.inputs[7].default_value = rgba("#FF8659")

        # Milky way: a soft band of violet-teal nebula across the night sky, broken by noise.
        band_dot = nodes.new("ShaderNodeVectorMath")
        band_dot.operation = "DOT_PRODUCT"
        band_dot.inputs[1].default_value = Vector((0.8, -0.05, 0.6)).normalized()
        links.new(direction.outputs[0], band_dot.inputs[0])
        band_abs = nodes.new("ShaderNodeMath")
        band_abs.operation = "ABSOLUTE"
        links.new(band_dot.outputs["Value"], band_abs.inputs[0])
        band = nodes.new("ShaderNodeMapRange")
        band.inputs["From Min"].default_value = 0.0
        band.inputs["From Max"].default_value = 0.28
        band.inputs["To Min"].default_value = 1.0
        band.inputs["To Max"].default_value = 0.0
        links.new(band_abs.outputs[0], band.inputs["Value"])
        noise = nodes.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = 3.2
        noise.inputs["Detail"].default_value = 6.0
        noise.inputs["Roughness"].default_value = 0.62
        links.new(direction.outputs[0], noise.inputs["Vector"])
        clouds = nodes.new("ShaderNodeMapRange")
        clouds.inputs["From Min"].default_value = 0.42
        clouds.inputs["From Max"].default_value = 0.78
        links.new(noise.outputs["Fac"], clouds.inputs["Value"])
        band_mask = nodes.new("ShaderNodeMath")
        band_mask.operation = "MULTIPLY"
        links.new(band.outputs["Result"], band_mask.inputs[0])
        links.new(clouds.outputs["Result"], band_mask.inputs[1])
        above = nodes.new("ShaderNodeMapRange")
        above.inputs["From Min"].default_value = 0.0
        above.inputs["From Max"].default_value = 0.12
        links.new(split.outputs["Z"], above.inputs["Value"])
        band_sky = nodes.new("ShaderNodeMath")
        band_sky.operation = "MULTIPLY"
        links.new(band_mask.outputs[0], band_sky.inputs[0])
        links.new(above.outputs["Result"], band_sky.inputs[1])
        self.band_gain = nodes.new("ShaderNodeMath")
        self.band_gain.operation = "MULTIPLY"
        links.new(band_sky.outputs[0], self.band_gain.inputs[0])
        tint = nodes.new("ShaderNodeValToRGB")
        tint.color_ramp.elements[0].color = rgba("#2B5E72")
        tint.color_ramp.elements[1].color = rgba("#8E6BFF")
        links.new(noise.outputs["Fac"], tint.inputs["Fac"])
        nebula = nodes.new("ShaderNodeMix")
        nebula.data_type = "RGBA"
        nebula.blend_type = "ADD"
        links.new(self.band_gain.outputs[0], nebula.inputs["Factor"])
        links.new(glow.outputs[2], nebula.inputs[6])
        links.new(tint.outputs["Color"], nebula.inputs[7])

        # Fine star dust from a voronoi lattice; the bright stars are meshes (Stars) so the denoiser keeps them.
        cells = nodes.new("ShaderNodeTexVoronoi")
        cells.inputs["Scale"].default_value = 260.0
        cells.inputs["Randomness"].default_value = 1.0
        links.new(direction.outputs[0], cells.inputs["Vector"])
        dots = nodes.new("ShaderNodeMapRange")
        dots.inputs["From Min"].default_value = 0.05
        dots.inputs["From Max"].default_value = 0.0
        links.new(cells.outputs["Distance"], dots.inputs["Value"])
        dust = nodes.new("ShaderNodeMath")
        dust.operation = "MULTIPLY"
        links.new(dots.outputs["Result"], dust.inputs[0])
        links.new(above.outputs["Result"], dust.inputs[1])
        self.dust_gain = nodes.new("ShaderNodeMath")
        self.dust_gain.operation = "MULTIPLY"
        links.new(dust.outputs[0], self.dust_gain.inputs[0])
        sparkle = nodes.new("ShaderNodeMix")
        sparkle.data_type = "RGBA"
        sparkle.blend_type = "ADD"
        links.new(self.dust_gain.outputs[0], sparkle.inputs["Factor"])
        links.new(nebula.outputs[2], sparkle.inputs[6])
        sparkle.inputs[7].default_value = rgba("#FFF4DA")

        bg = nodes["Background"]
        links.new(sparkle.outputs[2], bg.inputs["Color"])
        self.strength = bg.inputs["Strength"]

        # One concentrated light on the horizon and a reflected path across the water.
        self.disc_mat = emissive("Sundown", "#FFC47C", 1)
        self.disc = ellipsoid("SunDisc", (0, 0, 0), (2.7, 2.7, 2.7), self.disc_mat, None, 48, 24)
        self.disc.visible_diffuse = False
        no_shadow(self.disc)
        self.sun = link(bpy.data.objects.new("SettingSun", bpy.data.lights.new("SettingSun", "SUN")))
        self.sun.data.angle = math.radians(3.0)
        self.sun.visible_glossy = False  # the sky lobe already mirrors in the sea; a lamp highlight reads as a block
        self.sun.rotation_mode = "QUATERNION"
        self.moon = link(bpy.data.objects.new("AstralMoon", bpy.data.lights.new("AstralMoon", "SUN")))
        self.moon.data.angle = math.radians(5.0)
        self.moon.data.color = linear("#D9D2FF")
        self.moon.rotation_mode = "QUATERNION"
        self.moon.rotation_quaternion = self.MOON.to_track_quat("Z", "Y")
        self.fill = link(bpy.data.objects.new("NebulaFill", bpy.data.lights.new("NebulaFill", "SUN")))
        self.fill.data.angle = math.radians(25.0)
        self.fill.data.color = linear("#9C8CE0")
        self.fill.rotation_euler = Euler((math.radians(62), 0.0, math.radians(200)), "XYZ")

    def update(self, t):
        n = night(t)
        self.blend.inputs["Factor"].default_value = n
        self.strength.default_value = mix(0.58, 1.0, n)
        self.sun_gain.inputs[1].default_value = 0.92 * (1 - n) ** 1.4
        self.band_gain.inputs[1].default_value = 0.25 + 1.75 * ease(3.0, 12.0, t)
        self.dust_gain.inputs[1].default_value = 0.35 + 1.6 * ease(2.0, 16.0, t)
        sun_dir = Vector((0.5, 1.0, mix(0.06, -0.05, ease(0.0, 13.0, t)))).normalized()
        self.sun.rotation_quaternion = sun_dir.to_track_quat("Z", "Y")
        self.disc.location = (48.0, 80.0, mix(4.7, -3.1, ease(0, BURST, t)))
        self.disc.hide_render = t >= BURST
        self.disc_mat.node_tree.nodes["Emission"].inputs["Strength"].default_value = 4.2 * (1 - ease(4.0, BURST, t))
        self.sun.data.energy = 2.6 * (1 - ease(1.0, 13.5, t))
        self.sun.data.color = tuple(mix(linear("#FFC49A"), linear("#FF8F7A"), ease(0.0, 11.0, t)))
        self.moon.data.energy = 1.8 + 0.9 * ease(3.0, 15.0, t)
        self.fill.data.energy = mix(0.55, 0.85, n)


class PortraitLights:
    """Large soft sources travel with the actors. Keep the night sky and sea dark."""
    def __init__(self):
        self.sources = []
        for name, offset, tint, power, size in (
            ("PeachKey", (-1.65, 1.45, 2.1), "#FFE0C1", 96, 1.9),
            ("LilacBounce", (-0.85, -1.5, 0.95), "#C6BDFF", 36, 2.1),
            ("Daybreak", (1.32, 0.7, 1.21), "#FFB572", 108, 1.3),
        ):
            lamp = link(bpy.data.objects.new(name, bpy.data.lights.new(name, "AREA")))
            lamp.data.shape = "DISK"
            lamp.data.size = size
            lamp.data.color = linear(tint)
            lamp.visible_glossy = False
            lamp.rotation_mode = "QUATERNION"
            lamp.rotation_quaternion = Vector(offset).to_track_quat("Z", "Y")
            self.sources.append((lamp, Vector(offset), power))

    def update(self, t):
        x, y = place(HERO_KEYS, t)
        for lamp, offset, power in self.sources:
            lamp.location = Vector((x, y, 0.48 + ground(y))) + offset
            lamp.data.energy = power * (0.55 + 0.45 * ease(BURST, STAND, t)) * (1 - ease(19, 21, t))


# ---------------------------------------------------------------- mirror sea, mist and the rising star path
def path_height(y):
    """Starlight stair rising from the sea to the floating sanctum's rim."""
    k = clamp((y - 2.0) / 19.0)
    return 6.6 * k ** 1.8


def build_mirror_sea():
    mat = principled("MirrorSea", "#141A33", roughness=0.035, metallic=0.32, specular=0.9)
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    coords = nodes.new("ShaderNodeTexCoord")
    noise = nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 2.7
    noise.inputs["Detail"].default_value = 4.0
    bump = nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.12
    bump.inputs["Distance"].default_value = 0.023
    links.new(coords.outputs["Object"], noise.inputs["Vector"])
    links.new(noise.outputs["Fac"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], nodes["Principled BSDF"].inputs["Normal"])
    size = 300.0
    make_mesh("MirrorSea", np.array(((-size, -size, SEA_Z), (size, -size, SEA_Z), (size, size, SEA_Z), (-size, size, SEA_Z))), quads=((0, 1, 2, 3),), material=mat, smooth_faces=True)


class StarPath:
    COUNT = 17

    def __init__(self):
        self.material = principled("StarStone", "#8686CD", roughness=0.25, coat=0.5, emission="#8DBBFF", strength=0.0)
        self.stones = []
        guide = emissive("PathStar", "#FFDD85", 3)
        for i in range(self.COUNT):
            y = 1.75 + i * 1.18
            x = math.sin(i * 0.61) * 0.22
            r = 0.36 if i % 3 else 0.44
            data = bmesh.new()
            bmesh.ops.create_cone(data, cap_ends=True, cap_tris=False, segments=7, radius1=r, radius2=r * 0.82, depth=0.08)
            bmesh.ops.translate(data, verts=data.verts, vec=(0.0, 0.0, -0.04))
            stone = from_bmesh(f"StarStone_{i}", data, self.material, smooth_faces=False)
            stone.location = (x, y, path_height(y) + (0.0 if path_height(y) > 0.01 else SEA_Z + 0.012))
            stone.rotation_euler = (0.0, 0.0, i * 0.7)
            mark = star_shape("PathStar", r * 0.56, guide, stone)
            mark.rotation_euler.x = math.pi / 2
            mark.location.z = 0.009
            self.stones.append((stone, y, mark))
        self.emission = self.material.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"]

    def update(self, t):
        # Stones surface one by one in front of Demi as it leads, then glow softly.
        for i, (stone, y, mark) in enumerate(self.stones):
            rise = ease(DEMI_LEAD - 0.4 + i * 0.16, DEMI_LEAD + 0.2 + i * 0.16, t)
            stone.hide_render = mark.hide_render = rise <= 0.0
            stone.scale = (rise, rise, rise)
        self.emission.default_value = 0.6 * ease(DEMI_LEAD, DEMI_LEAD + 1.5, t)


class Mist:
    """Low, thin violet sea mist that Demi steps out of; densest in the encounter shot."""

    def __init__(self):
        mat = bpy.data.materials.new("SeaMist")
        mat.use_nodes = True
        nodes, links = mat.node_tree.nodes, mat.node_tree.links
        nodes.clear()
        out = nodes.new("ShaderNodeOutputMaterial")
        volume = nodes.new("ShaderNodeVolumePrincipled")
        volume.inputs["Color"].default_value = rgba("#B9A8E8")
        coords = nodes.new("ShaderNodeTexCoord")
        split = nodes.new("ShaderNodeSeparateXYZ")
        links.new(coords.outputs["Generated"], split.inputs[0])
        edges = []
        for axis in ("X", "Y"):
            centred = nodes.new("ShaderNodeMath")
            centred.operation = "MULTIPLY_ADD"
            centred.inputs[1].default_value = 2.0
            centred.inputs[2].default_value = -1.0
            links.new(split.outputs[axis], centred.inputs[0])
            dist = nodes.new("ShaderNodeMath")
            dist.operation = "ABSOLUTE"
            links.new(centred.outputs[0], dist.inputs[0])
            soft = nodes.new("ShaderNodeMapRange")
            soft.interpolation_type = "SMOOTHSTEP"
            soft.inputs["From Min"].default_value = 1.0
            soft.inputs["From Max"].default_value = 0.45
            links.new(dist.outputs[0], soft.inputs["Value"])
            edges.append(soft)
        window = nodes.new("ShaderNodeMath")
        window.operation = "MULTIPLY"
        links.new(edges[0].outputs["Result"], window.inputs[0])
        links.new(edges[1].outputs["Result"], window.inputs[1])
        falloff = nodes.new("ShaderNodeMapRange")
        falloff.inputs["From Min"].default_value = 0.0
        falloff.inputs["From Max"].default_value = 1.0
        falloff.inputs["To Min"].default_value = 1.0
        falloff.inputs["To Max"].default_value = 0.0
        links.new(split.outputs["Z"], falloff.inputs["Value"])
        position = nodes.new("ShaderNodeNewGeometry")
        noise = nodes.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = 0.35
        noise.inputs["Detail"].default_value = 2.0
        links.new(position.outputs["Position"], noise.inputs["Vector"])
        shape = nodes.new("ShaderNodeMath")
        shape.operation = "MULTIPLY"
        links.new(falloff.outputs["Result"], shape.inputs[0])
        links.new(noise.outputs["Fac"], shape.inputs[1])
        windowed = nodes.new("ShaderNodeMath")
        windowed.operation = "MULTIPLY"
        links.new(shape.outputs[0], windowed.inputs[0])
        links.new(window.outputs[0], windowed.inputs[1])
        shape = windowed
        self.density = nodes.new("ShaderNodeMath")
        self.density.operation = "MULTIPLY"
        links.new(shape.outputs[0], self.density.inputs[0])
        links.new(self.density.outputs[0], volume.inputs["Density"])
        links.new(volume.outputs[0], out.inputs["Volume"])
        data = bmesh.new()
        bmesh.ops.create_cube(data, size=1.0)
        self.box = from_bmesh("SeaMist", data, mat, smooth_faces=False)
        self.box.scale = (12.0, 16.0, 0.55)
        self.box.location = (0.0, 3.5, 0.275)
        no_shadow(self.box)

    def update(self, t):
        amount = 0.05 + 0.16 * ease(SHOT_DEMI - 1.0, SHOT_DEMI, t) * (1 - ease(DEMI_LEAD, SHOT_REVEAL, t))
        self.density.inputs[1].default_value = amount
        self.box.hide_render = amount < 0.005 or t >= SHOT_REVEAL


def build_horizon(rng):
    # Distant broken eggshell relics standing in the mirror sea, pearl porcelain.
    shell = principled("HorizonShell", "#9986BD", roughness=0.6, coat=0.1, emission="#A785C8", strength=0.32)
    # Broken crescents instead of silhouettes tangent to the egg and the island.
    for i, angle in enumerate((-1.27, -0.94, -0.54, -0.32, 0.76, 0.86, 1.08, 1.23, 1.44)):
        dist = rng.uniform(62.0, 96.0)
        h = rng.uniform(1.5, 3.0)
        verts, quads = [], []
        for j in range(25):
            u = j / 24
            span = (1 - u ** 1.65) * h
            x = h * (u ** 2 * 0.82 - 0.5)
            for side in (-1, 1):
                verts.append((x + side * span * 0.39, -0.13 * span * side, u * h))
            if j:
                n = j * 2
                quads.append((n - 2, n - 1, n + 1, n))
        obj = make_mesh(f"ShellRelic_{i}", np.array(verts), quads=quads, material=shell, smooth_faces=True)
        obj.location = (math.sin(angle) * dist, math.cos(angle) * dist, SEA_Z - 0.13)
        obj.rotation_euler = (0, -0.18, -angle + (math.pi if i % 2 else 0))


class Stars:
    """Bright mesh stars that come out as the twilight deepens, with a slow twinkle."""

    GROUPS = (("#FFFDF6", 700, 0.05, 0.11), ("#FFE8B0", 220, 0.09, 0.19), ("#C9DAFF", 200, 0.06, 0.14))

    def __init__(self, rng):
        template = bmesh.new()
        bmesh.ops.create_icosphere(template, subdivisions=1, radius=1.0)
        tv = np.array([v.co[:] for v in template.verts])
        tt = np.array([[v.index for v in f.verts] for f in template.faces], dtype=np.int32)
        template.free()
        self.groups = []
        for idx, (color, count, r_min, r_max) in enumerate(self.GROUPS):
            vs, ts = [], []
            for k in range(count):
                az = rng.uniform(-math.pi, math.pi)
                el = rng.uniform(0.03, 1.2) ** 1.25
                d = rng.uniform(90.0, 140.0)
                pos = np.array((math.sin(az) * math.cos(el) * d, math.cos(az) * math.cos(el) * d, math.sin(el) * d))
                vs.append(tv * rng.uniform(r_min, r_max) * d / 100.0 + pos)
                ts.append(tt + k * len(tv))
            mat = emissive(f"Stars_{idx}", color, 0.0)
            obj = make_mesh(f"Stars_{idx}", np.concatenate(vs), tris=np.concatenate(ts), material=mat)
            for attr in ("visible_diffuse", "visible_shadow"):
                setattr(obj, attr, False)
            self.groups.append((mat.node_tree.nodes["Emission"].inputs["Strength"], idx))

    def update(self, t):
        for strength, idx in self.groups:
            come_out = ease(1.0 + idx * 2.5, 14.0 + idx * 1.5, t)
            twinkle = 1.0 + 0.12 * math.sin(t * (2.1 + idx * 0.7) + idx)
            strength.default_value = 10.0 * come_out * twinkle + 0.5


# ---------------------------------------------------------------- cosmic egg, kintsugi cracks and the awakening light
class CosmicEgg:
    PETALS = 6
    HEIGHT = 1.32
    RADIUS = 0.52
    CUP = 0.17  # the bottom cup below this latitude stays whole and cradles the hatchling
    SEAM0 = math.pi - 0.38  # first seam faces the camera in the crack shot

    def __init__(self):
        self.root = pivot("CosmicEgg", None, (0.0, 0.0, SEA_Z))
        self.shell = principled("EggPearl", "#EFE4DC", roughness=0.3, coat=0.6, coat_roughness=0.06, film=300.0, film_ior=1.45,
                                sheen=0.25, sheen_tint="#E8DBFF", subsurface=0.2, subsurface_scale=0.08, emission="#FFE7C2", strength=0.0)
        # Nacre follows object coordinates shared by all six petals until the bloom.
        nodes, links = self.shell.node_tree.nodes, self.shell.node_tree.links
        coord = nodes.new("ShaderNodeTexCoord")
        coord.object = self.root
        grain = nodes.new("ShaderNodeTexNoise")
        grain.inputs["Scale"].default_value = 5.5
        grain.inputs["Detail"].default_value = 6.0
        grain.inputs["Distortion"].default_value = 0.52
        links.new(coord.outputs["Object"], grain.inputs["Vector"])
        nacre = nodes.new("ShaderNodeValToRGB")
        nacre.color_ramp.elements[0].color = rgba("#8D79BE")
        nacre.color_ramp.elements[1].color = rgba("#FFE3AB")
        nacre.color_ramp.elements.new(0.54).color = rgba("#FFF0EA")
        links.new(grain.outputs["Fac"], nacre.inputs["Fac"])
        links.new(nacre.outputs["Color"], nodes["Principled BSDF"].inputs["Base Color"])
        radius = nodes.new("ShaderNodeVectorMath")
        radius.operation = "DISTANCE"
        radius.inputs[1].default_value = (0, -0.48, 0.63)
        links.new(coord.outputs["Object"], radius.inputs[0])
        halo = nodes.new("ShaderNodeValToRGB")
        halo.color_ramp.elements[0].color = rgba("#FFF6AC")
        halo.color_ramp.elements.new(0.34).color = rgba("#FE813B")
        halo.color_ramp.elements[-1].color = rgba("#2B1739")
        halo.color_ramp.interpolation = "B_SPLINE"
        links.new(radius.outputs["Value"], halo.inputs["Fac"])
        links.new(halo.outputs["Color"], nodes["Principled BSDF"].inputs["Emission Color"])
        self.inner_glow = self._inner_face(self.shell)
        self.shell_glow = self.shell.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"]
        self.gold = emissive("KintsugiGold", "#FFE082", 0.0)
        self.gold_strength = self.gold.node_tree.nodes["Emission"].inputs["Strength"]
        self.core_mat = emissive("EggCoreNebula", "#C9B8F5", 0.0)
        self.core_strength = self.core_mat.node_tree.nodes["Emission"].inputs["Strength"]

        rows, cols = 64, 30
        cup_verts, cup_quads = [], []
        cup_rows = 6
        for r in range(cup_rows + 1):
            v = self.CUP * r / cup_rows
            for c in range(60):
                a = c / 60 * math.tau
                cup_verts.append(self.point(v, a))
        for r in range(cup_rows):
            for c in range(60):
                a, b = r * 60 + c, r * 60 + (c + 1) % 60
                cup_quads.append((a, a + 60, b + 60, b))
        cup = make_mesh("EggCup", np.array(cup_verts), quads=cup_quads, material=self.shell, smooth_faces=True)
        cup.parent = self.root

        self.petals = []
        for p in range(self.PETALS):
            mid = self.SEAM0 + (p + 0.5) / self.PETALS * math.tau
            hinge_pos = self.point(self.CUP, mid) * np.array((0.92, 0.92, 1.0))
            hinge = pivot(f"EggPetalHinge_{p}", self.root, tuple(hinge_pos))
            hinge.rotation_euler = (0.0, 0.0, -mid)
            back = Matrix.Rotation(mid, 3, "Z")
            verts, quads = [], []
            for r in range(rows + 1):
                v = mix(self.CUP - 0.015, 1.0, r / rows)
                a0, a1 = self.seam(p, v), self.seam(p + 1, v)
                for c in range(cols + 1):
                    world = self.point(v, mix(a0 - 0.004, a1 + 0.004, c / cols))
                    local = back @ Vector(world - hinge_pos)
                    verts.append(local[:])
            for r in range(rows):
                for c in range(cols):
                    i0 = r * (cols + 1) + c
                    quads.append((i0, i0 + cols + 1, i0 + cols + 2, i0 + 1))
            petal = make_mesh(f"EggPetal_{p}", np.array(verts), quads=quads, material=self.shell, smooth_faces=True)
            petal.parent = hinge
            self.petals.append(hinge)

        # Kintsugi seams: one glowing ribbon per petal boundary, revealed by the three cracks.
        self.seams = []
        for s in range(self.PETALS):
            mesh = make_mesh(f"KintsugiSeam_{s}", np.zeros(((rows + 1) * 2, 3)), quads=[(2 * r, 2 * r + 1, 2 * r + 3, 2 * r + 2) for r in range(rows)], material=self.gold)
            mesh.parent = self.root
            no_shadow(mesh)
            self.seams.append((mesh, s))
        self.rows = rows
        # A hairline fork traces across the camera-facing petal at the third strike.
        self.forks = []
        for j, (s, v0, dv, da) in enumerate(((0, .48, .19, .52), (1, .61, -.25, -.5), (0, .39, -.09, -.26),
                                              (1, .69, .14, .29), (0, .68, .09, .28), (1, .43, -.14, .37))):
            line = []
            for i in range(25):
                u = i / 24
                v = v0 + dv * u + 0.012 * math.sin(16 * u) * math.sin(math.pi * u)
                a = self.seam(s, v0) + da * u + 0.022 * zigzag(u * 7.4) * math.sin(math.pi * u)
                point = self.point(v, a)
                point[:2] *= 1.009
                line.append(point)
            fork = tube(f"Fissure{j}", line, [0.0046 * (1 - i / 25) for i in range(25)], self.gold, self.root, 7)
            no_shadow(fork)
            self.forks.append((fork, np.array(line), np.array([v.co[:] for v in fork.data.vertices])))

        data = bmesh.new()
        bmesh.ops.create_icosphere(data, subdivisions=3, radius=0.3)
        self.core = from_bmesh("EggCore", data, self.core_mat, self.root)
        self.core.location = (0.0, 0.0, 0.56)
        no_shadow(self.core)

        self.light = link(bpy.data.objects.new("EggHeartLight", bpy.data.lights.new("EggHeartLight", "POINT")))
        self.light.data.color = linear("#FFD9A0")
        self.light.data.shadow_soft_size = 0.3
        self.light.parent = self.root
        self.light.location = (0.0, 0.0, 0.62)

    @staticmethod
    def _inner_face(material):
        """Inside of the shell glows mother-of-pearl gold; returns the glow strength socket."""
        nodes, links = material.node_tree.nodes, material.node_tree.links
        out = nodes["Material Output"]
        bsdf = nodes["Principled BSDF"]
        geometry = nodes.new("ShaderNodeNewGeometry")
        emit = nodes.new("ShaderNodeEmission")
        emit.inputs["Color"].default_value = rgba("#FFD9A8")
        inner = nodes.new("ShaderNodeAddShader")
        links.new(bsdf.outputs[0], inner.inputs[0])
        links.new(emit.outputs[0], inner.inputs[1])
        mixer = nodes.new("ShaderNodeMixShader")
        links.new(geometry.outputs["Backfacing"], mixer.inputs[0])
        links.new(bsdf.outputs[0], mixer.inputs[1])
        links.new(inner.outputs[0], mixer.inputs[2])
        links.new(mixer.outputs[0], out.inputs["Surface"])
        return emit.inputs["Strength"]

    def point(self, v, a):
        theta = v * math.pi
        rad = self.RADIUS * math.sin(theta) * (1.0 + 0.115 * math.cos(theta))
        z = (1.0 - math.cos(theta)) * 0.5 * self.HEIGHT
        return np.array((math.sin(a) * rad, math.cos(a) * rad, z))

    def seam(self, p, v):
        base = self.SEAM0 + p / self.PETALS * math.tau
        q = p % self.PETALS
        if v <= self.CUP + 1e-6 or v >= 0.985:
            return base
        k = (v - self.CUP) / (0.985 - self.CUP)
        taper = math.sin(k * math.pi) ** 0.6
        return base + taper * (0.075 * zigzag(v * 6.5 + q * 0.37) + 0.03 * zigzag(v * 15.0 + q * 0.71))

    def seam_reveal(self, s, t):
        """How far (0..1) seam s has cracked open from its middle."""
        order = {0: 0, 1: 1, 5: 2}.get(s, 2)
        start = CRACK_HITS[order] + (0.0 if s in (0, 1, 5) else 0.12)
        return ease_out(start, start + 0.3, t)

    def update(self, t):
        visible = t < FIRST_STEPS[2] + 0.42
        hide(descendants(self.root), not visible)
        self.light.hide_render = not visible
        if not visible:
            return
        bob = math.sin(t * 1.5) * 0.02 * (1.0 - ease(BURST, BURST + 1.0, t))
        closing = ease(FIRST_STEPS[0] - 0.27, FIRST_STEPS[2] + 0.4, t)
        scale = max(0.001, 1 - closing)
        # Fold the petals flat before the first step clears the cup.
        flat = 1 - 0.95 * ease(STAND + 0.12, FIRST_STEPS[0] + 0.52, t)
        self.root.scale = (scale, scale, scale * flat)
        self.root.location = (0.0, 0.0, SEA_Z + bob - 0.002 * closing)

        crack_kick = sum(0.012 * (i + 1) * pulse(t, hit, 0.04, 6.0) for i, hit in enumerate(CRACK_HITS))
        open_k = ease_out(BURST, BURST + 1.1, t)
        for i, hinge in enumerate(self.petals):
            tilt = crack_kick * (1.0 - open_k) + open_k * (1.14 + 0.055 * math.sin(i * 1.9))
            hinge.rotation_euler = (-tilt, 0.0, hinge.rotation_euler.z)

        # The petals rotate through the waterline. Lift the calyx with the bloom.
        self.root.location.z += open_k * 0.075 * scale * flat
        for mesh, s in self.seams:
            reveal = self.seam_reveal(s, t)
            mesh.hide_render = reveal <= 0.0 or t >= BURST + 0.25
            if mesh.hide_render:
                continue
            coords = []
            for r in range(self.rows + 1):
                v = mix(self.CUP, 1.0, r / self.rows)
                v = mix(0.55, v, reveal)
                a = self.seam(s, v)
                width = (0.006 + 0.011 * hash01(r, s)) * reveal
                p0 = self.point(v, a - width) * 1.012
                p1 = self.point(v, a + width) * 1.012
                coords.extend((p0, p1))
            mesh.data.vertices.foreach_set("co", np.array(coords, dtype=np.float32).ravel())
            mesh.data.update()

        for j, (fork, line, source) in enumerate(self.forks):
            reveal = ease_out(CRACK_HITS[2] + j * .026, CRACK_HITS[2] + .36 + j * .026, t)
            fork.hide_render = reveal <= 0 or t >= BURST
            if not fork.hide_render:
                # Collapse only the unrevealed tip along the arc, so the base stays attached.
                coords = source.copy()
                count = max(1, round(reveal * 24))
                coords[count * 7:-2] = line[count]
                coords[-1] = line[count]
                fork.data.vertices.foreach_set("co", coords.astype(np.float32).ravel())
                fork.data.update()

        beats = sum(pulse(t, b - 0.06, 0.06, 2.6) for b in HEARTBEATS) + sum(pulse(t, b, 0.03, 3.0) * 1.6 for b in CRACK_HITS)
        burst = pulse(t, BURST, 0.08, 1.1)
        self.shell_glow.default_value = 0.014 + 1.36 * beats + 0.12 * ease(SHOT_INNER, BURST, t)
        self.inner_glow.default_value = 0.15 + 0.9 * burst + 0.15 * (1 - ease(BURST, 14.0, t))
        self.gold_strength.default_value = 4.8 + 5.8 * beats
        core_on = t < BURST + 0.18
        self.core.hide_render = not core_on
        self.core.scale = (max(0.05, 0.7 + 0.25 * ease(SHOT_INNER, BURST, t) - 0.65 * ease(BURST, STAND, t)),) * 3
        self.core_strength.default_value = 4.0 + 10.0 * beats + 25.0 * burst
        fade = (1.0 - ease(12.0, 15.0, t)) * ease(CRACK_HITS[0] - 0.1, CRACK_HITS[0], t)
        self.light.data.energy = (0.15 + 6.0 * beats + 3.0 * burst) * fade * (1 - ease(BURST, BURST + 0.54, t))


class AwakeningLight:
    """Light shafts and star motes thrown out of the egg when it blooms (9.4s)."""

    RAYS = 13
    MOTES = 150

    def __init__(self, rng):
        self.rays = []
        for i in range(self.RAYS):
            mat, amount = glow_card(f"AwakeRay_{i}", "#FFE6B0" if i % 3 else "#D6C8FF", 4.0)
            data = bmesh.new()
            length = rng.uniform(1.8, 3.4)
            bmesh.ops.create_cone(data, cap_ends=False, segments=10, radius1=0.035, radius2=rng.uniform(0.16, 0.3), depth=length)
            bmesh.ops.translate(data, verts=data.verts, vec=(0.0, 0.0, length / 2))
            ray = from_bmesh(f"AwakeRay_{i}", data, mat, smooth_faces=True)
            az = i / self.RAYS * math.tau + rng.uniform(-0.2, 0.2)
            tilt = rng.uniform(0.12, 0.55)  # steep enough that no shaft reaches the camera
            ray.location = (0.0, 0.0, 0.62)
            ray.rotation_euler = (tilt, 0.0, az)
            no_shadow(ray)
            self.rays.append((ray, amount, rng.uniform(0.0, 0.25)))

        self.seeds = []
        for i in range(self.MOTES):
            az = rng.uniform(0, math.tau)
            speed = rng.uniform(0.6, 2.6)
            up = rng.uniform(0.8, 3.4)
            self.seeds.append((az, speed, up, rng.uniform(0.004, 0.012), rng.uniform(0.0, 0.35), rng.uniform(0, math.tau)))
        tmpl = bmesh.new()
        bmesh.ops.create_icosphere(tmpl, subdivisions=0, radius=1.0)
        self.tv = np.array([v.co[:] for v in tmpl.verts])
        tt = np.array([[v.index for v in f.verts] for f in tmpl.faces], dtype=np.int32)
        tmpl.free()
        self.motes = []
        for c, color in enumerate(("#FFE08A", "#9FEDE6", "#CDB8FF")):
            ids = list(range(c, self.MOTES, 3))
            mat = emissive(f"Mote_{c}", color, 9.0)
            mesh = make_mesh(f"Motes_{c}", np.zeros((len(ids) * len(self.tv), 3)), tris=np.concatenate([tt + k * len(self.tv) for k in range(len(ids))]), material=mat)
            no_shadow(mesh)
            self.motes.append((mesh, ids))

    def mote(self, i, t):
        az, speed, up, size, delay, phase = self.seeds[i]
        k = max(0.0, t - BURST - delay)
        drag = (1 - math.exp(-1.6 * k)) / 1.6
        r = 0.25 + speed * drag
        z = 0.62 + up * drag - 0.16 * k * k
        x, y = math.sin(az) * r, math.cos(az) * r
        z = max(z, SEA_Z + 0.02)
        life = 1.0 - ease(2.2, 5.2, k)
        twinkle = 0.75 + 0.25 * math.sin(t * 11 + phase)
        return np.array((x, y, z)), size * life * twinkle * ease(0.0, 0.12, k)

    def update(self, t):
        rays_on = BURST - 0.06 <= t < BURST + 2.4
        for ray, amount, lag in self.rays:
            ray.hide_render = not rays_on
            if rays_on:
                k = pulse(t, BURST - 0.06 + lag * 0.3, 0.12, 1.5)
                amount.default_value = 0.21 * k * (1 - ease(BURST + 0.15, BURST + 0.8, t))
                ray.scale = (1.0, 1.0, 0.35 + 0.65 * ease_out(BURST, BURST + 0.5, t))
        motes_on = BURST <= t < BURST + 6.0 and t < SHOT_REVEAL
        for mesh, ids in self.motes:
            mesh.hide_render = not motes_on
            if not motes_on:
                continue
            coords = []
            for i in ids:
                p, s = self.mote(i, t)
                coords.append(self.tv * max(s, 1e-4) + p)
            mesh.data.vertices.foreach_set("co", np.concatenate(coords).astype(np.float32).ravel())
            mesh.data.update()


class StarRipples:
    def __init__(self):
        self.events = [
            (HEARTBEATS[0], 0.0, 0.0, 2.6, "#FFE082"),
            (HEARTBEATS[1], 0.0, 0.0, 2.8, "#8DE8E2"),
            (BURST, 0.0, 0.0, 6.0, "#FFE8A3"),
            (FIRST_STEPS[0], 0.0, 0.45, 1.6, "#FFE082"),
            (FIRST_STEPS[1], 0.04, 0.98, 1.7, "#7CE8E2"),
            (FIRST_STEPS[2], 0.0, 1.52, 1.8, "#C9B8F5"),
            (DEMI_TOUCH, 0.0, 1.86, 2.4, "#FFE8A3"),
        ]
        self.rings = []
        segs = 72
        angles = np.linspace(0, math.tau, segs, endpoint=False)
        for idx, (_, x, y, _, color) in enumerate(self.events):
            mat = emissive(f"RippleMat_{idx}", color, 2.8)
            nodes, links = mat.node_tree.nodes, mat.node_tree.links
            blend = nodes.new("ShaderNodeMixShader")
            clear = nodes.new("ShaderNodeBsdfTransparent")
            links.new(clear.outputs[0], blend.inputs[1])
            links.new(nodes["Emission"].outputs[0], blend.inputs[2])
            links.new(blend.outputs[0], nodes["Material Output"].inputs["Surface"])
            verts = [(math.cos(a) * r, math.sin(a) * r, 0.0) for r in (0.975, 1.0) for a in angles]
            quads = [(k, (k + 1) % segs, segs + (k + 1) % segs, segs + k) for k in range(segs)]
            ring = make_mesh(f"StarRipple_{idx}", np.array(verts), quads=quads, material=mat)
            ring.location = (x, y, SEA_Z + 0.006 + idx * 0.0005)
            no_shadow(ring)
            self.rings.append((ring, blend.inputs[0]))

    def update(self, t):
        for (start, _, _, max_r, _), (ring, strength) in zip(self.events, self.rings):
            age = t - start
            life = 2.6
            ring.hide_render = not (0.0 <= age < life and t < SHOT_REVEAL)
            if ring.hide_render:
                continue
            u = age / life
            rad = 0.12 + max_r * (1.0 - (1.0 - u) ** 2.6)
            ring.scale = (rad, rad, 1.0)
            strength.default_value = 0.94 * (1.0 - u) ** 1.8


# ---------------------------------------------------------------- actors: shared path & gait
HERO_KEYS = [  # t, x, y
    (0.0, 0.0, 0.0),
    (FIRST_STEPS[0] - 0.15, 0.0, 0.0),
    (FIRST_STEPS[0] + 0.45, 0.0, 0.45),
    (FIRST_STEPS[1] + 0.45, 0.04, 0.98),
    (FIRST_STEPS[2] + 0.5, 0.0, 1.52),
    (DEMI_LEAD + 0.5, 0.0, 1.52),
    (SHOT_REVEAL, 0.04, 3.05),
    (DURATION + 1.0, 0.1, 7.9),
]

DEMI_KEYS = [
    (0.0, 0.25, 3.76),
    (SHOT_DEMI - 0.2, 0.25, 3.76),
    (DEMI_TOUCH - 0.35, 0.0, 2.135),
    (DEMI_LEAD - 0.1, 0.0, 2.135),
    (DEMI_LEAD + 0.6, 0.06, 2.75),
    (SHOT_REVEAL, 0.14, 4.35),
    (DURATION + 1.0, 0.24, 9.6),
]


def place(keys, t):
    return np.asarray(track(t, [(k[0], k[1:]) for k in keys]), dtype=float)


def distance_table(keys, step=1 / 96):
    times = np.arange(0.0, DURATION + 1.0, step)
    points = np.array([place(keys, x) for x in times])
    dist = np.concatenate(([0.0], np.cumsum(np.linalg.norm(np.diff(points, axis=0), axis=1))))
    return lambda t: float(np.interp(t, times, dist))


def ground(y):
    return path_height(y) if y > 1.55 else SEA_Z


# ---------------------------------------------------------------- hatchling (characters-v2/player)
class Hatchling:
    """Pearl eggshell hood with round ear knobs, a night-sky face with two star eyes and a nebula heart (canon 2.2)."""

    HEAD_C = np.array((0.0, 0.0, 0.66))
    HEAD_R = np.array((0.294, 0.269, 0.277))
    BODY_C = np.array((0.0, 0.0, 0.3))
    BODY_R = np.array((0.25, 0.23, 0.26))

    def __init__(self):
        self.dist = distance_table(HERO_KEYS)
        pearl = principled("HatchPearl", "#F3E2D8", roughness=0.42, coat=0.18, coat_roughness=0.2, film=180.0, film_ior=1.33,
                           sheen=0.4, sheen_tint="#FFE9DA", subsurface=0.06, subsurface_scale=0.03, emission="#FFF0E0", strength=0.04)
        add_rim(pearl, "#FFE7B8", 0.38)
        gold = emissive("HatchGoldRim", "#FFBE59", 1.35)
        face = self.night_face("HatchFace", "#211B36", 0.0)
        chest = self.night_face("HatchChest", "#1C1734", 1.0)
        iris = principled("HatchIris", "#3A2412", roughness=0.15, coat=1.0, coat_roughness=0.02, emission="#FF9B21", strength=0.085)
        star = emissive("HatchEyeStar", "#FFDB75", 9.0)
        shine = emissive("HatchEyeShine", "#FFFFFF", 6.0)
        blush = emissive("HatchBlush", "#B4507A", 0.45)

        self.root = pivot("Hatchling")
        self.body = pivot("HatchBody", self.root)
        self.head = pivot("HatchHead", self.body, (0.0, 0.0, 0.48))
        head_c = self.HEAD_C - np.array((0.0, 0.0, 0.48))

        ellipsoid("HatchTorso", self.BODY_C, self.BODY_R, pearl, self.body)
        chest_axis = (0.0, 1.0, 0.08)
        chest_extent = lambda a: 1.0 / math.sqrt((math.cos(a) / 0.91) ** 2 + (math.sin(a) / 1.02) ** 2) * (1 + 0.035 * zigzag(a / math.tau * 11))
        ellipsoid_patch("HatchNebula", self.BODY_C, self.BODY_R, chest_axis, chest_extent, chest, self.body)
        patch_rim("HatchNebulaRim", self.BODY_C, self.BODY_R, chest_axis, chest_extent, gold, self.body)

        # A high split collar opens into a scalloped train. Every stitch shares the cape surface.
        self.mantle = pivot("Mantle", self.body, (0, 0, 0.51))

        def drape(u, k, offset=0.0):
            opening = 0.44 + 0.47 * k
            a = mix(opening, math.tau - opening, u)
            hem = 0.17 + 0.20 * (1 + math.cos(a)) / 2 + 0.013 * math.cos(u * math.tau * 9)
            rad = 0.19 + 0.142 * k ** 0.72 + 0.009 * math.cos(u * math.tau * 9) * k + offset
            return np.array((math.sin(a) * rad, math.cos(a) * rad, (hem - 0.51) * k))

        cols, rows = 144, 18
        verts = [drape(c / cols, r / rows) for c in range(cols + 1) for r in range(rows + 1)]
        quads = [(i, i + rows + 1, i + rows + 2, i + 1)
                 for i in range(cols * (rows + 1)) if i % (rows + 1) < rows]
        mantle = principled("MantleSilk", "#8672B5", roughness=0.48, sheen=0.5, sheen_tint="#FBDCDC")
        add_rim(mantle, "#F6BDFF", 0.28)
        cape = make_mesh("HatchCape", np.array(verts), quads=quads, material=mantle, smooth_faces=True)
        cape.parent = self.mantle
        cape.modifiers.new("Lining", "SOLIDIFY").thickness = 0.007
        edge = [drape(0, k) for k in np.linspace(0, 1, rows, endpoint=False)]
        edge += [drape(u, 1) for u in np.linspace(0, 1, cols + 1)]
        edge += [drape(1, k) for k in np.linspace(1, 0, rows + 1)[1:]]
        tube("HatchHem", edge, [0.0035] * len(edge), gold, self.mantle, 8)
        chart = [(0.27, 0.49), (0.38, 0.72), (0.49, 0.62), (0.56, 0.39), (0.66, 0.55), (0.75, 0.36)]
        for i, (u, k) in enumerate(chart):
            point = drape(u, k, 0.006)
            mark = star_shape("MantleStar", 0.021 if i in (1, 4) else 0.011, gold, self.mantle)
            mark.location = tuple(point)
            orient_to(mark, (point[0], point[1], 0.33 * np.linalg.norm(point[:2])))
            if i:
                line = [drape(*mix(np.array(chart[i - 1]), np.array(chart[i]), f), 0.004)
                        for f in np.linspace(0, 1, 12)]
                tube("MantleGold", line, [0.0017] * len(line), gold, self.mantle, 6)

        self.arms = []
        for sign in (1, -1):
            arm = pivot("HatchArm", self.body, (sign * 0.24, 0.03, 0.36))
            ellipsoid("HatchPaw", (sign * 0.024, 0.04, -0.09), (0.062, 0.066, 0.088), pearl, arm, 24, 12)
            self.arms.append((arm, sign))
        self.feet = []
        for sign in (1, -1):
            foot = pivot("HatchFoot", self.root, (sign * 0.105, 0.03, 0.0))
            ellipsoid("HatchToe", (0.0, 0.0, 0.05), (0.088, 0.112, 0.058), pearl, foot, 24, 12)
            self.feet.append((foot, sign))

        # Hood and face.
        ellipsoid("HatchHood", head_c, self.HEAD_R, pearl, self.head, 48, 24)
        face_axis = (0.0, 1.0, -0.1)
        face_extent = lambda a: 1.0 / math.sqrt((math.cos(a) / 0.94) ** 2 + (math.sin(a) / (0.79 if math.sin(a) > 0 else 1.05)) ** 2) * (1 + 0.033 * zigzag(a / math.tau * 15 + 0.3) + 0.026 * math.sin(7 * a))
        ellipsoid_patch("HatchFace", head_c, self.HEAD_R, face_axis, face_extent, face, self.head)
        patch_rim("HatchFaceRim", head_c, self.HEAD_R, face_axis, face_extent, gold, self.head)
        for sign in (1, -1):
            ellipsoid("HatchEar", head_c + np.array((sign * 0.171, 0.015, 0.224)), (0.077, 0.072, 0.058), pearl, self.head, 24, 12)

        n, u, w = frame_axes(face_axis)
        for sign in (1, -1):
            d = patch_direction(n, u, w, 0.43, math.atan2(0.1, sign))
            spot = surface_point(head_c, self.HEAD_R, d) + d * 0.006
            eye = pivot("HatchEye", self.head, tuple(spot))
            orient_to(eye, d)
            ellipsoid("HatchIrisBall", (0.0, 0.0, 0.0), (0.056, 0.017, 0.061), iris, eye, 24, 12)
            glint = star_shape("HatchStar", 0.034, star, eye)
            glint.location = (0.0, 0.019, 0.0)
            dot = ellipsoid("HatchShine", (-0.023, 0.015, 0.027), (0.011, 0.004, 0.011), shine, eye, 10, 6)
            no_shadow(glint)
            no_shadow(dot)
            bd = patch_direction(n, u, w, 0.56, math.atan2(-0.62, sign))
            cheek = ellipsoid("HatchBlush", (0, 0, 0), (0.029, 0.004, 0.011), blush, self.head, 20, 10)
            cheek.location = tuple(surface_point(head_c, self.HEAD_R, bd) + bd * 0.005)
            orient_to(cheek, bd)
            no_shadow(cheek)

        ellipsoid("HatchNose", (0, 0.272, 0.113), (0.014, 0.009, 0.009), iris, self.head)
        # Gold constellation on the back of the hood (canon: every spirit but Demi carries one).
        stars = [(-0.35, 0.55), (-0.05, 0.95), (0.3, 0.7), (0.55, 0.35), (0.2, 0.05)]
        dirs = [np.array((math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el))) for az, el in stars]
        knot = emissive("HatchConstellation", "#FFB445", 2.3)
        for i, d in enumerate(dirs):
            p = surface_point(head_c, self.HEAD_R, d) + d * 0.004
            s = star_shape("HatchBackStar", 0.022 if i % 2 else 0.03, knot, self.head)
            s.location = tuple(p)
            orient_to(s, d)
        line_v, line_q = [], []
        for a, b in zip(dirs, dirs[1:]):
            for k in range(13):
                d = a + (b - a) * (k / 12)
                d /= np.linalg.norm(d)
                p = surface_point(head_c, self.HEAD_R, d) + d * 0.003
                side = np.cross(d, b - a)
                side = side / max(np.linalg.norm(side), 1e-6) * 0.0019
                base = len(line_v)
                line_v.extend((p - side, p + side))
                if k:
                    line_q.append((base - 2, base - 1, base + 1, base))
        lines = make_mesh("HatchConstellationLines", np.array(line_v), quads=line_q, material=knot)
        lines.parent = self.head
        self.objects = descendants(self.root)

    @staticmethod
    def night_face(name, color, nebula):
        """Deep night-sky face/chest with star specks and, for the chest, a violet nebula heart."""
        material = principled(name, color, roughness=0.46, coat=0.06, coat_roughness=0.25, specular=0.16)
        nodes, links = material.node_tree.nodes, material.node_tree.links
        bsdf = nodes["Principled BSDF"]
        coords = nodes.new("ShaderNodeTexCoord")
        cells = nodes.new("ShaderNodeTexVoronoi")
        cells.inputs["Scale"].default_value = 55.0
        links.new(coords.outputs["Object"], cells.inputs["Vector"])
        specks = nodes.new("ShaderNodeMapRange")
        specks.inputs["From Min"].default_value = 0.09
        specks.inputs["From Max"].default_value = 0.0
        links.new(cells.outputs["Distance"], specks.inputs["Value"])
        glow = nodes.new("ShaderNodeMix")
        glow.data_type = "RGBA"
        glow.inputs[6].default_value = rgba("#000000")
        glow.inputs[7].default_value = rgba("#FFF2D0")
        links.new(specks.outputs["Result"], glow.inputs["Factor"])
        if nebula:
            noise = nodes.new("ShaderNodeTexNoise")
            noise.inputs["Scale"].default_value = 19.0
            noise.inputs["Detail"].default_value = 5.0
            links.new(coords.outputs["Object"], noise.inputs["Vector"])
            heart = nodes.new("ShaderNodeVectorMath")
            heart.operation = "DISTANCE"
            heart.inputs[1].default_value = (0.0, 0.23, 0.31)
            links.new(coords.outputs["Object"], heart.inputs[0])
            fall = nodes.new("ShaderNodeMapRange")
            fall.inputs["From Min"].default_value = 0.175
            fall.interpolation_type = "SMOOTHERSTEP"
            fall.inputs["From Max"].default_value = 0.0
            links.new(heart.outputs["Value"], fall.inputs["Value"])
            cloud = nodes.new("ShaderNodeMath")
            cloud.operation = "MULTIPLY"
            links.new(fall.outputs["Result"], cloud.inputs[0])
            wisps = nodes.new("ShaderNodeMapRange")
            wisps.inputs["From Min"].default_value = 0.34
            wisps.inputs["From Max"].default_value = 0.7
            links.new(noise.outputs["Fac"], wisps.inputs["Value"])
            links.new(wisps.outputs["Result"], cloud.inputs[1])
            add = nodes.new("ShaderNodeMix")
            add.data_type = "RGBA"
            add.blend_type = "ADD"
            add.inputs[7].default_value = rgba("#9948FF")
            links.new(cloud.outputs[0], add.inputs["Factor"])
            links.new(glow.outputs[2], add.inputs[6])
            glow = add
        links.new(glow.outputs[2], bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = 3.0
        return material

    def update(self, t):
        visible = t >= BURST - 0.1
        hide(self.objects, not visible)
        if not visible:
            return
        x, y = place(HERO_KEYS, t)
        ahead = place(HERO_KEYS, t + 0.15) - np.array((x, y))
        rise = ease(BURST + 0.15, STAND, t)
        z = ground(y) - 0.1 * (1 - rise)
        self.root.location = (x, y, z)
        yaw = math.atan2(-ahead[0], ahead[1]) if np.linalg.norm(ahead) > 1e-3 else 0.0
        greet = ease(15.1, 15.95, t) * (1 - ease(16.86, 17.8, t))
        self.root.rotation_euler = (0.0, 0.0, yaw + 0.19 * greet)

        dist = self.dist(t)
        speed = (self.dist(t + 0.06) - self.dist(t - 0.06)) / 0.12
        walk = clamp(speed / 0.5)
        phase = dist / 0.36 * math.pi
        squash = 1 - 0.18 * (1 - rise)
        bob = 0.02 * abs(math.sin(phase)) * walk
        self.body.location = (0.0, 0.0, bob + 0.004 * math.sin(t * 2.6))
        self.mantle.rotation_euler.x = -0.055 * math.sin(phase - 0.7) * walk - 0.08 * (1 - rise)
        self.body.scale = (1 + 0.06 * (1 - rise), 1 + 0.06 * (1 - rise), squash)
        lean = 0.37 * float(track(t, [(DEMI_TOUCH - 0.55, 0), (DEMI_TOUCH - 0.15, 1), (DEMI_TOUCH + 0.65, 1), (DEMI_TOUCH + 1.1, 0)]))
        self.body.rotation_euler = (-lean * 0.35 + 0.04 * walk, 0.055 * math.sin(phase) * walk, 0.0)
        # Head: wakes looking up, glances around the sea, then down to Demi and ahead.
        look_side = float(track(t, [(STAND, 0.0), (STAND + 0.25, 0.36), (STAND + 0.45, 0.36), (STAND + 0.7, -0.3), (FIRST_STEPS[0] + 0.2, 0.0),
                                    (SHOT_DEMI + 0.2, 0.0), (SHOT_DEMI + 0.6, 0.12), (DEMI_TOUCH - 0.4, 0.0)]))
        look_up = float(track(t, [(BURST, 0.35), (STAND, 0.22), (STAND + 0.6, 0.0)]))
        self.head.rotation_euler = (-lean * 0.9 + look_up + 0.03 * math.sin(t * 1.7), 0.06 * math.sin(phase) * walk, look_side)
        for foot, sign in self.feet:
            step = math.sin(phase + (0.0 if sign > 0 else math.pi))
            foot.location = (sign * 0.105, 0.03 + 0.123 * step * walk, 0.045 * max(0.0, math.cos(phase + (0.0 if sign > 0 else math.pi))) * walk)
            foot.rotation_euler = (-0.25 * step * walk, 0.0, 0.0)
        for arm, sign in self.arms:
            swing = math.sin(phase + (math.pi if sign > 0 else 0.0)) * 0.45 * walk
            wake = 0.5 * float(track(t, [(STAND - 0.2, 0.0), (STAND + 0.2, 1.0), (STAND + 0.8, 0.0)]))
            arm.rotation_euler = (swing - lean * 0.6, -sign * wake, 0.0)


# ---------------------------------------------------------------- Demi (characters-v2/demi): white Maltese-Shih Tzu puppy
class Demi:
    """Smooth porcelain-velvet puppy: big round head, drooping ears, black bead eyes, button nose, curled tail."""

    SCALE = 1.04
    HIP = np.array((0.0, -0.1, 0.1))

    def __init__(self):
        self.dist = distance_table(DEMI_KEYS)
        white = principled("DemiPorcelain", "#FFFFFF", roughness=0.62, coat=0.08, coat_roughness=0.3, sheen=1.0, sheen_roughness=0.45,
                           sheen_tint="#FFFFFF", subsurface=0.1, subsurface_scale=0.02, subsurface_radius=(1.0, 0.75, 0.6), emission="#FFF6EE", strength=0.06)
        add_rim(white, "#FFF3EC", 0.34)
        black = principled("DemiBead", "#0E0C14", roughness=0.08, coat=1.0, coat_roughness=0.02, specular=0.8)
        nose = principled("DemiNose", "#17131C", roughness=0.25, coat=0.6)
        pink = principled("DemiTongue", "#F08AA2", roughness=0.35, subsurface=0.3, subsurface_scale=0.02)
        shine = emissive("DemiEyeShine", "#FFFFFF", 7.0)

        self.root = pivot("Demi")
        self.rig = pivot("DemiRig", self.root)
        self.rig.scale = (self.SCALE,) * 3
        self.body = pivot("DemiBody", self.rig, tuple(self.HIP))
        o = -self.HIP

        ellipsoid("DemiTrunk", o + (0, -0.012, 0.18), (0.122, 0.177, 0.128), white, self.body)
        self.legs = []
        for lx, ly, front in ((0.07, 0.085, True), (-0.07, 0.085, True), (0.075, -0.11, False), (-0.075, -0.11, False)):
            hip = pivot("DemiLeg", self.body, tuple(o + (lx, ly * 0.9, 0.1)))
            ellipsoid("DemiLegPart", (0.0, 0.0, -0.035), (0.05, 0.055, 0.06), white, hip, 20, 10)
            ellipsoid("DemiPawPad", (0.0, 0.014, -0.072), (0.056, 0.066, 0.03), white, hip, 20, 10)
            self.legs.append((hip, front, lx))
        self.tail = pivot("DemiTail", self.body, tuple(o + (0.0, -0.15, 0.22)))
        # Single curled sweep, with a rounded tip and continuous cross sections.
        turns = np.linspace(-0.55, 2.53, 32)
        curl = [(0, -0.079 * math.sin(a), 0.09 - 0.09 * math.cos(a)) for a in turns]
        widths = [0.066 * (1 - (2 * i / 31 - 1) ** 2) ** 0.45 + 0.001 for i in range(32)]
        tube("DemiCurl", curl, widths, white, self.tail)

        self.head = pivot("DemiHead", self.body, tuple(o + (0.0, 0.08, 0.27)))
        hc = np.array((0.0, 0.03, 0.13))
        hr = np.array((0.2, 0.17, 0.175))
        ellipsoid("DemiSkull", hc, hr, white, self.head, 48, 24)
        ellipsoid("DemiMuzzle", hc + (0.0, 0.142, -0.05), (0.093, 0.06, 0.061), white, self.head, 24, 12)
        ellipsoid("DemiNoseBead", hc + (0.0, 0.2, -0.026), (0.028, 0.018, 0.021), nose, self.head, 16, 8)
        ellipsoid("DemiTongueTip", hc + (0.0, 0.18, -0.104), (0.021, 0.014, 0.014), pink, self.head, 16, 8)
        for sign in (1, -1):
            d = np.array((sign * 0.41, 0.9, 0.105))
            spot = surface_point(hc, hr, d)
            eye = pivot("DemiEye", self.head, tuple(spot))
            orient_to(eye, d / np.linalg.norm(d))
            ellipsoid("DemiEyeBead", (0.0, -0.004, 0.0), (0.038, 0.022, 0.04), black, eye, 20, 10)
            dot = ellipsoid("DemiEyeShine", (-0.012, 0.018, 0.015), (0.009, 0.003, 0.009), shine, eye, 8, 6)
            no_shadow(dot)
        self.ears = []
        for sign in (1, -1):
            # Long, wide drooping ear hugging the side of the head and framing the face down past the chin.
            ear = pivot("DemiEar", self.head, tuple(hc + (sign * 0.155, 0.0, 0.09)))
            # One continuous teardrop per ear, broad at the bottom.
            sections = np.linspace(0, math.pi, 28)
            centres = [(sign * (0.036 - 0.032 * math.cos(a)), -0.025, 0.147 * math.cos(a) - 0.107)
                       for a in sections]
            widths = [(0.102 * math.sin(a) + 0.001, 0.064 * math.sin(a) * (1 - 0.32 * math.cos(a)) + 0.001)
                      for a in sections]
            tube("DemiEarDrop", centres, widths, white, ear)
            self.ears.append((ear, sign))
        self.objects = descendants(self.root)

    def update(self, t):
        visible = t >= SHOT_DEMI - 0.3
        hide(self.objects, not visible)
        if not visible:
            return
        x, y = place(DEMI_KEYS, t)
        ahead = place(DEMI_KEYS, t + 0.15) - np.array((x, y))
        self.root.location = (x, y, ground(y))
        # Faces the hatchling while approaching, spins round to lead the way.
        if t < DEMI_TOUCH - 0.4 and np.linalg.norm(ahead) > 1e-3:
            yaw = math.atan2(-ahead[0], ahead[1]) % math.tau
        elif t < DEMI_LEAD - 0.1:
            yaw = math.pi - 0.24 * ease(DEMI_TOUCH - 0.42, DEMI_TOUCH - 0.03, t)
        else:
            yaw = mix(math.pi - 0.24, 0, ease(DEMI_LEAD - 0.12, DEMI_LEAD + 0.52, t))
        self.root.rotation_euler = (0.0, 0.0, yaw)

        dist = self.dist(t)
        speed = (self.dist(t + 0.05) - self.dist(t - 0.05)) / 0.1
        trot = clamp(speed / 0.9)
        phase = dist / 0.31 * math.pi
        rear = float(track(t, [(DEMI_TOUCH - 0.45, 0.0), (DEMI_TOUCH - 0.12, 1.0), (DEMI_TOUCH + 0.55, 1.0), (DEMI_TOUCH + 0.95, 0.0)]))
        hop = float(track(t, [(DEMI_LEAD + 0.75, 0.0), (DEMI_LEAD + 0.95, 1.0), (DEMI_LEAD + 1.15, 0.0)]))
        self.rig.location = (0.0, 0.0, 0.012 * abs(math.sin(phase)) * trot + 0.05 * hop)
        self.body.rotation_euler = (0.49 * rear + 0.03 * math.sin(phase * 2) * trot, 0.0, 0.0)
        breathe = 0.008 * math.sin(t * 3.1)
        self.head.rotation_euler = (-0.395 * rear + 0.08 * trot * math.sin(phase * 2) + breathe, 0.11 * math.sin(t * 3.5) * (1 - rear), -0.32 * (1 - rear) * (1 - ease(DEMI_TOUCH, DEMI_LEAD, t)) + 0.06 * rear * math.sin(clamp((t - DEMI_TOUCH) / 0.7) * math.pi))
        for hip, front, lx in self.legs:
            diagonal = (front and lx > 0) or (not front and lx < 0)
            swing = math.sin(phase + (0.0 if diagonal else math.pi)) * 0.6 * trot
            tuck = -0.9 * rear if front else 0.25 * rear
            hip.rotation_euler = (swing + tuck, 0.0, 0.0)
        wag = math.sin(t * (14.0 if t > DEMI_TOUCH - 0.3 else 6.0)) * (0.5 if t > DEMI_TOUCH - 0.3 else 0.22)
        self.tail.rotation_euler = (0.0, wag, 0.0)
        for ear, sign in self.ears:
            flop = 0.12 * math.sin(phase * 2 + 0.6) * trot + 0.18 * rear
            ear.rotation_euler = (flop, -sign * (0.05 + 0.1 * hop), 0.0)


class Greeting:
    """A tiny starlight glint where the hatchling's face and Demi's nose meet (16.2s chime); not a heart."""

    def __init__(self):
        self.material = emissive("GreetingGlint", "#FFF2C4", 0.0)
        self.strength = self.material.node_tree.nodes["Emission"].inputs["Strength"]
        self.glint = star_shape("GreetingGlint", 0.06, self.material, None, points=4, inner=0.18)
        no_shadow(self.glint)

    def update(self, t, camera):
        k = pulse(t, DEMI_TOUCH - 0.02, 0.08, 2.4)
        self.glint.hide_render = k < 0.01 or t >= SHOT_REVEAL
        if self.glint.hide_render:
            return
        hx, hy = place(HERO_KEYS, t)
        self.glint.location = (hx - 0.153, hy + 0.388, 0.486)
        self.glint.rotation_mode = "QUATERNION"
        facing = camera.location - Vector(self.glint.location)
        self.glint.rotation_quaternion = facing.to_track_quat("Y", "Z")
        self.glint.scale = (0.12 + 0.6 * k,) * 3
        self.strength.default_value = 16.0 * k


# ---------------------------------------------------------------- floating Astral Sanctum
class Kit:
    def __init__(self):
        with open(os.path.join(ROOT, "content", "assets", "manifest.json"), encoding="utf-8") as handle:
            self.manifest = json.load(handle)["assets"]
        self.loaded = {}

    def parts(self, key):
        if key not in self.loaded:
            before = set(bpy.data.objects)
            bpy.ops.import_scene.gltf(filepath=os.path.join(ASSETS, self.manifest[key]["path"]))
            imported = [o for o in bpy.data.objects if o not in before]
            bpy.context.view_layer.update()
            self.loaded[key] = [(o.data, o.matrix_world.copy()) for o in imported if o.type == "MESH"]
            for obj in imported:
                bpy.data.objects.remove(obj)
        return self.loaded[key]

    def place(self, key, x, y, z, yaw, scale, collection):
        base = Matrix.Translation((x, y, z)) @ Euler((0.0, 0.0, yaw)).to_matrix().to_4x4() @ Matrix.Scale(scale, 4)
        for mesh, matrix in self.parts(key):
            obj = bpy.data.objects.new(key, mesh)
            obj.matrix_world = base @ matrix
            collection.objects.link(obj)


class Sanctum:
    def __init__(self, kit, rng):
        self.collection = bpy.data.collections.new("AstralSanctum")
        bpy.context.scene.collection.children.link(self.collection)
        with open(os.path.join(ROOT, "content", "world", "village.json"), encoding="utf-8") as handle:
            world = json.load(handle)
        ox, oy, oz = SANCTUM_ORIGIN
        for item in [world["terrain"]] + [p for p in world["props"] if not p["id"].startswith(ERRAND_PREFIXES)]:
            scale = kit.manifest[item["asset"]]["scale"] * item.get("scale", 1)
            kit.place(item["asset"], ox + item["x"], oy - item["z"], oz, item.get("rot", 0.0), scale, self.collection)

        # Faceted moonstone underside so the island reads as floating, with hanging crystal shards.
        rock = principled("IslandUnderside", "#687A92", roughness=0.7, emission="#46457A", strength=0.35)
        crystal = principled("IslandCrystal", "#8FE3DC", roughness=0.15, coat=0.5, emission="#5CC9C2", strength=1.6)
        depths = (0.0, 1.0, 2.6, 4.6, 6.8, 8.8, 10.2)
        radii = (18.6, 17.2, 14.0, 10.0, 6.0, 2.6, 0.4)
        segs = 44
        verts, tris = [], []
        for r, (dz, rad) in enumerate(zip(depths, radii)):
            for s in range(segs):
                a = (s + 0.5 * (r % 2)) / segs * math.tau
                jitter = 1.0 + (rng.uniform(-0.08, 0.08) if r else 0.0)
                verts.append((ox + math.sin(a) * rad * jitter, oy + math.cos(a) * rad * jitter, oz - 0.95 - dz + (rng.uniform(-0.3, 0.3) if r else 0.0)))
        for r in range(len(depths) - 1):
            for s in range(segs):
                a, b = r * segs + s, r * segs + (s + 1) % segs
                c, d = a + segs, b + segs
                tris.extend(((a, c, b), (b, c, d)) if r % 2 == 0 else ((a, c, d), (a, d, b)))
        make_mesh("IslandUnderside", np.array(verts), tris=tris, material=rock, collection=self.collection)
        for i in range(16):
            a = rng.uniform(0, math.tau)
            rr = rng.uniform(3.0, 14.0)
            depth = mix(2.0, 9.0, 1 - rr / 15.0)
            data = bmesh.new()
            length = rng.uniform(1.2, 3.2)
            bmesh.ops.create_cone(data, cap_ends=True, segments=5, radius1=rng.uniform(0.25, 0.55), radius2=0.0, depth=length)
            bmesh.ops.translate(data, verts=data.verts, vec=(0.0, 0.0, -length / 2))
            shard = from_bmesh(f"IslandShard_{i}", data, crystal, smooth_faces=False, collection=self.collection)
            shard.location = (ox + math.sin(a) * rr, oy + math.cos(a) * rr, oz - 0.6 - depth * 0.85)

        # Echo the game's flower and warm street lighting in the distant village.
        for prop in world["props"]:
            if prop["asset"] not in ("light-flower", "streetlight"):
                continue
            flower = prop["asset"] == "light-flower"
            lamp = bpy.data.objects.new("Lantern", bpy.data.lights.new("Lantern", "POINT"))
            lamp.data.color = linear("#FFBB51" if flower else "#FFCE87")
            lamp.data.energy = 170 if flower else 38
            lamp.data.shadow_soft_size = 0.75
            lamp.location = (ox + prop["x"], oy - prop["z"], oz + (1.6 if flower else 1.25))
            self.collection.objects.link(lamp)

        zones = world.get("zones", {})
        for key, color in GUARDIAN_BEAMS:
            if key not in zones:
                continue
            mat, amount = glow_card(f"Beam_{key}", color, 3.2)
            amount.default_value = 0.52
            data = bmesh.new()
            bmesh.ops.create_cone(data, cap_ends=False, segments=14, radius1=0.49, radius2=0.055, depth=5.2)
            bmesh.ops.translate(data, verts=data.verts, vec=(0.0, 0.0, 2.6))
            beam = from_bmesh(f"ConstellationBeam_{key}", data, mat, collection=self.collection)
            beam.location = (ox + zones[key]["x"], oy - zones[key]["z"], oz + 0.1)
            no_shadow(beam)
            stars = emissive(f"Beacon_{key}", color, 5)
            for i, (x, z) in enumerate(((0.0, 4.65), (-0.38, 3.75), (0.38, 3.2))):
                mark = star_shape("BeaconStar", 0.34 if not i else 0.14, stars, None)
                mark.location = beam.location + Vector((x, 0, z))
                mark.users_collection[0].objects.unlink(mark)
                self.collection.objects.link(mark)
                no_shadow(mark)

        self.light = bpy.data.objects.new("SanctumGlow", bpy.data.lights.new("SanctumGlow", "AREA"))
        self.light.data.size = 30.0
        self.light.data.color = linear("#FFD9A8")
        self.light.location = (ox, oy, oz + 9.0)
        self.collection.objects.link(self.light)

    def update(self, t):
        visible = t >= 18.2
        self.collection.hide_render = not visible
        for obj in self.collection.objects:
            obj.hide_render = not visible
        self.light.data.energy = 5800.0


# ---------------------------------------------------------------- veil: fade from black and the warm bloom flash
class Veil:
    def __init__(self, camera):
        material = bpy.data.materials.new("Veil")
        material.use_nodes = True
        nodes, links = material.node_tree.nodes, material.node_tree.links
        nodes.clear()
        out = nodes.new("ShaderNodeOutputMaterial")
        self.mix = nodes.new("ShaderNodeMixShader")
        self.emit = nodes.new("ShaderNodeEmission")
        clear = nodes.new("ShaderNodeBsdfTransparent")
        links.new(clear.outputs[0], self.mix.inputs[1])
        links.new(self.emit.outputs[0], self.mix.inputs[2])
        links.new(self.mix.outputs[0], out.inputs["Surface"])
        verts = np.array(((-2.0, -2.0, -0.05), (2.0, -2.0, -0.05), (2.0, 2.0, -0.05), (-2.0, 2.0, -0.05)))
        self.plane = make_mesh("Veil", verts, quads=((0, 1, 2, 3),), material=material)
        self.plane.parent = camera
        for attr in ("visible_diffuse", "visible_glossy", "visible_transmission", "visible_shadow", "visible_volume_scatter"):
            setattr(self.plane, attr, False)

    def update(self, t):
        if t < 1.0:
            amount, color, strength = 0.58 * (1.0 - ease(0.0, 1.0, t)), "#251C4B", 0.35
        else:
            amount, color, strength = 0.72 * pulse(t, BURST - 0.09, 0.09, 12.0), "#FFE9C0", 2.5
        self.mix.inputs[0].default_value = amount
        self.emit.inputs["Color"].default_value = rgba(color)
        self.emit.inputs["Strength"].default_value = strength
        self.plane.hide_render = amount <= 0.003


# ---------------------------------------------------------------- camera (5 shots)
def lens_from_fov(vertical_degrees):
    horizontal = 2 * math.atan(math.tan(math.radians(vertical_degrees) / 2) * 16 / 9)
    return 18 / math.tan(horizontal / 2)


def jolt(t, when, size, life=0.4):
    k = t - when
    if k < 0 or k > life:
        return Vector((0, 0, 0))
    a = (1 - k / life) ** 2 * size
    return Vector((math.sin(k * 71) * a, math.sin(k * 53 + 1) * a * 0.6, math.sin(k * 61 + 2) * a))


def view(eye, look, fov, fstop=0.0, focus=None):
    eye, look = Vector(eye), Vector(look)
    return dict(eye=eye, look=look, fov=fov, fstop=fstop, focus=focus if focus is not None else (look - eye).length)


def shot_twilight(t):
    # 0.0-5.0s: low glide over the mirror sea toward the pearl egg against the setting sun.
    k = ease(0.0, SHOT_INNER, t)
    eye = (mix(-1.55, -1.05, k), mix(-7.4, -3.1, k), mix(0.68, 0.86, k))
    look = (mix(0.62, 0.0, k), 0.0, mix(0.94, 0.65, k))
    return view(eye, look, mix(30.0, 27.0, k), 4.0)


def shot_cracks(t):
    # 5.0-9.4s: slow arc in on the egg as three kintsugi cracks split it from within.
    k = ease(SHOT_INNER, BURST, t)
    kick = sum((jolt(t, hit, 0.012 * (i + 1)) for i, hit in enumerate(CRACK_HITS)), Vector((0, 0, 0)))
    eye = Vector((mix(-1.05, 0.08, k), mix(-3.1, -2.24, k), mix(0.86, 0.74, k))) + kick
    look = (0.0, 0.0, mix(0.65, 0.71, k))
    return view(eye, look, mix(27.0, 26.0, k), 5.6)


def shot_awakening(t):
    # 9.4-15.0s: pulled back by the bloom, then a rising orbit as the hatchling stands and takes its first steps.
    hx, hy = place(HERO_KEYS, t)
    back = ease_out(BURST, BURST + 1.4, t)
    k = ease(BURST, SHOT_DEMI, t)
    ang = -0.12 - 0.84 * ease(12.4, 15.2, t)
    dist = mix(2.9, 3.05, back) - 0.56 * ease(FIRST_STEPS[0], SHOT_DEMI, t)
    eye = (hx + math.sin(ang) * dist, hy + math.cos(ang) * dist, mix(0.74, 1.7, back) - 1.07 * ease(FIRST_STEPS[0], SHOT_DEMI, t))
    look = (hx, hy - 0.04, mix(0.62, 0.47, ease(BURST, STAND + 0.4, t)))
    return view(eye, look, mix(34.0, 30.0, k), 6.4)


def shot_encounter(t):
    # 15.0-20.0s: Demi trots out of the mist; nose to face at the chime, then turns to lead toward the sanctum.
    hx, hy = place(HERO_KEYS, t)
    dx, dy = place(DEMI_KEYS, t)
    meet = ease(SHOT_DEMI, DEMI_TOUCH - 0.1, t)
    follow = ease(DEMI_LEAD - 0.36, SHOT_REVEAL, t)
    az = mix(-1.72, -1.48, meet) - 1.14 * follow
    target = Vector(((hx + dx) * 0.5, (hy + dy) * 0.5 + 0.32 * follow, 0.46 + ground(hy) + 0.09 * follow))
    distance = mix(3.6, 2.51, meet) + 1.55 * follow
    eye = target + Vector((math.sin(az) * distance, math.cos(az) * distance, 0.09 + 1.02 * follow))
    return view(eye, target, mix(31, 28, meet) + 3 * follow, mix(4.0, 6.0, follow))


def shot_reveal(t):
    # 20.0-24.0s: crane up behind the pair as the floating sanctum rises above its own reflection; title at 20.4s.
    k = ease(SHOT_REVEAL, DURATION, t)
    # Tilt along the stairs before the wordmark settles, then hold the beacons below its baseline.
    tilt = ease(SHOT_REVEAL, SHOT_REVEAL + 0.94, t)
    start = shot_encounter(SHOT_REVEAL)
    eye = start["eye"].lerp(Vector((-4.1, -6.0, 14.6)), k)
    target = Vector((0, SANCTUM_ORIGIN[1], 11.15))
    direction = (target - eye).normalized()
    look = eye + (start["look"] - start["eye"]).normalized().lerp(direction, tilt)
    return view(eye, look, mix(31.0, 34.0, k))


SHOTS = [(SHOT_INNER, shot_twilight), (BURST, shot_cracks), (SHOT_DEMI, shot_awakening), (SHOT_REVEAL, shot_encounter), (DURATION + 1.0, shot_reveal)]


def build_camera():
    camera = link(bpy.data.objects.new("Camera", bpy.data.cameras.new("Camera")))
    bpy.context.scene.camera = camera
    camera.rotation_mode = "QUATERNION"
    camera.data.clip_start = 0.02
    camera.data.clip_end = 1000.0
    camera.data.sensor_width = 36.0

    def update(t):
        shot = next(fn for end, fn in SHOTS if t < end)(t)
        camera.location = shot["eye"]
        camera.rotation_quaternion = (shot["look"] - shot["eye"]).to_track_quat("-Z", "Y")
        camera.data.lens = lens_from_fov(shot["fov"])
        camera.data.dof.use_dof = shot["fstop"] > 0
        if shot["fstop"] > 0:
            camera.data.dof.aperture_fstop = shot["fstop"]
            camera.data.dof.focus_distance = max(shot["focus"], 0.1)

    return camera, update


# ---------------------------------------------------------------- Cycles GPU render setup
def setup_render(args):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    preferences = bpy.context.preferences.addons["cycles"].preferences
    preferences.compute_device_type = "OPTIX"
    preferences.get_devices()
    use_gpu = False
    for device in preferences.devices:
        device.use = device.type == "OPTIX"
        if device.use:
            print("FILM OptiX:", device.name, flush=True)
        use_gpu = use_gpu or device.use
    if not use_gpu:
        raise RuntimeError("prelude-v6 requires an OptiX GPU")
    scene.cycles.device = "GPU"
    scene.cycles.samples = args.samples
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.02
    scene.cycles.use_denoising = True
    scene.cycles.denoiser = "OPTIX"
    scene.render.image_settings.compression = 10
    scene.cycles.seed = 17
    scene.cycles.max_bounces = 6
    scene.cycles.diffuse_bounces = 2
    scene.cycles.glossy_bounces = 3
    scene.cycles.transmission_bounces = 4
    scene.cycles.transparent_max_bounces = 16
    scene.cycles.volume_bounces = 0
    scene.cycles.volume_step_rate = 4.0
    scene.cycles.caustics_reflective = False
    scene.cycles.caustics_refractive = False
    scene.render.use_persistent_data = True
    scene.render.resolution_x = args.width
    scene.render.resolution_y = round(args.width * 9 / 16)
    scene.render.resolution_percentage = 100
    scene.render.fps = FPS
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Punchy"
    scene.view_settings.exposure = 0.4

    # Preserve small accents and soften only highlights in scene-linear space.
    group = bpy.data.node_groups.new("Starlight", "CompositorNodeTree")
    scene.compositing_node_group = group
    scene.render.compositor_device = "GPU"
    group.interface.new_socket(name="Image", in_out="OUTPUT", socket_type="NodeSocketColor")
    layers = group.nodes.new("CompositorNodeRLayers")
    glare = group.nodes.new("CompositorNodeGlare")
    glare.inputs["Type"].default_value = "Fog Glow"
    glare.inputs["Threshold"].default_value = 1.05
    glare.inputs["Size"].default_value = 0.38
    glare.inputs["Strength"].default_value = 0.54
    output = group.nodes.new("NodeGroupOutput")
    group.links.new(layers.outputs["Image"], glare.inputs["Image"])
    group.links.new(glare.outputs["Image"], output.inputs["Image"])


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument("--t", default="")
    parser.add_argument("--out", required=True)
    parser.add_argument("--width", type=int, default=1280)
    parser.add_argument("--samples", type=int, default=64)
    parser.add_argument("--fps", type=int, default=FPS)
    parser.add_argument("--start", type=int, default=0)
    parser.add_argument("--end", type=int, default=None)
    args = parser.parse_args(argv)

    clear_scene()
    rng = np.random.default_rng(42)
    setup_render(args)
    sky = Sky()
    lights = PortraitLights()
    build_mirror_sea()
    build_horizon(rng)
    stars = Stars(rng)
    mist = Mist()
    path = StarPath()
    sanctum = Sanctum(Kit(), rng)
    egg = CosmicEgg()
    light = AwakeningLight(rng)
    ripples = StarRipples()
    hero = Hatchling()
    demi = Demi()
    greeting = Greeting()
    camera, update_camera = build_camera()
    veil = Veil(camera)

    updaters = [sky.update, lights.update, stars.update, mist.update, path.update, sanctum.update, egg.update, light.update, ripples.update,
                hero.update, demi.update, update_camera, lambda t: greeting.update(t, camera), veil.update]

    scene = bpy.context.scene
    args.out = os.path.abspath(args.out)
    os.makedirs(args.out, exist_ok=True)
    end = math.ceil(DURATION * args.fps) if args.end is None else args.end
    times = [float(v) for v in args.t.split(",")] if args.t else [i / args.fps for i in range(args.start, end)]
    for number, t in enumerate(times):
        for update in updaters:
            update(t)
        name = f"t{int(round(t * 1000)):05d}" if args.t else f"{int(round(t * args.fps)):04d}"
        scene.render.filepath = os.path.join(args.out, name + ".png")
        bpy.ops.render.render(write_still=True)
        print(f"FILM frame {number + 1}/{len(times)} t={t:.3f}", flush=True)


if __name__ == "__main__":
    main()
