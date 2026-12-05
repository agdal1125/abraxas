"""Renders the Abraxas opening film (prelude-v5: Twilight-to-Astral Mirror Sea Awakening, 24.0s) with Blender Cycles.

Run through scripts/render-prelude.mjs. Every object, light, material value and camera on screen is a pure function of
film time t, so any still or frame range renders deterministically. The beat times match prelude-audio-v4.m4a
(heartbeats 2.2/4.0, cracks 5.8/7.1/8.4, bloom 9.4, ripples 11.4/12.6/13.8, Demi's chime 16.2, music swell from 10.0).

Characters follow assets/source/concepts/characters-v2: the hatchling (player) is a pearl eggshell hood with a night-sky
face and two star eyes, Demi is a plain white Maltese-Shih Tzu puppy: fused soft forms under an opaque coat of short
static hair (no glow, no star pattern, no glow ring before the name reveal).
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
        side = np.cross(tangent, up)
        if np.linalg.norm(side) < 1e-4:
            side = np.cross(tangent, np.array((0.0, 1.0, 0.0)))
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


def ellipsoid_patch(name, center, radii, axis, extent, material, parent, offset=0.004, rings=10, segments=64):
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


def patch_rim(name, center, radii, axis, extent, material, parent, inner=0.95, outer=1.07, offset=0.007, segments=96):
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
    NIGHT = ((0.0, "#16132C"), (0.47, "#1E1B38"), (0.5, "#3B3168"), (0.515, "#2E285A"), (0.56, "#221E46"), (0.66, "#1A1738"), (0.82, "#120F28"), (1.0, "#0B0A1C"))
    SUN = Vector((0.5, 1.0, 0.035)).normalized()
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
        lobe.inputs[1].default_value = 18.0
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
        glow.inputs[7].default_value = rgba("#FFB48A")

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
        self.sun_gain.inputs[1].default_value = 1.7 * (1 - n) ** 1.4
        self.band_gain.inputs[1].default_value = 0.95 * ease(6.0, 18.0, t)
        self.dust_gain.inputs[1].default_value = 0.35 + 1.6 * ease(2.0, 16.0, t)
        sun_dir = Vector((0.5, 1.0, mix(0.06, -0.05, ease(0.0, 13.0, t)))).normalized()
        self.sun.rotation_quaternion = sun_dir.to_track_quat("Z", "Y")
        self.sun.data.energy = 2.6 * (1 - ease(1.0, 13.5, t))
        self.sun.data.color = tuple(mix(linear("#FFC49A"), linear("#FF8F7A"), ease(0.0, 11.0, t)))
        self.moon.data.energy = 1.8 + 0.9 * ease(3.0, 15.0, t)
        self.fill.data.energy = mix(0.55, 0.85, n)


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
    noise.inputs["Scale"].default_value = 0.9
    noise.inputs["Detail"].default_value = 4.0
    bump = nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.035
    links.new(coords.outputs["Object"], noise.inputs["Vector"])
    links.new(noise.outputs["Fac"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], nodes["Principled BSDF"].inputs["Normal"])
    size = 300.0
    make_mesh("MirrorSea", np.array(((-size, -size, SEA_Z), (size, -size, SEA_Z), (size, size, SEA_Z), (-size, size, SEA_Z))), quads=((0, 1, 2, 3),), material=mat, smooth_faces=True)


class StarPath:
    COUNT = 17

    def __init__(self):
        self.material = principled("StarStone", "#D8CEE6", roughness=0.4, coat=0.5, emission="#FFE29A", strength=0.0)
        self.stones = []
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
            self.stones.append((stone, y))
        self.emission = self.material.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"]

    def update(self, t):
        # Stones surface one by one in front of Demi as it leads, then glow softly.
        for i, (stone, y) in enumerate(self.stones):
            rise = ease(DEMI_LEAD - 0.4 + i * 0.16, DEMI_LEAD + 0.2 + i * 0.16, t)
            stone.hide_render = rise <= 0.0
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
    shell = principled("HorizonShell", "#D9D0EA", roughness=0.6, coat=0.1, emission="#9E8FC7", strength=0.05)
    for i in range(9):
        angle = mix(-1.3, 1.3, i / 8.0) + rng.uniform(-0.08, 0.08)
        dist = rng.uniform(62.0, 96.0)
        x, y = math.sin(angle) * dist, math.cos(angle) * dist
        if abs(x) < 24.0 and y > 18.0:
            x += 26.0 if x >= 0 else -26.0
        h = rng.uniform(3.2, 7.5)
        data = bmesh.new()
        bmesh.ops.create_icosphere(data, subdivisions=3, radius=1.0)
        drop = [v for v in data.verts if not (v.co.z > -0.15 and v.co.x > -0.3 + 0.2 * math.sin(v.co.z * 9))]
        bmesh.ops.delete(data, geom=drop, context="VERTS")
        for v in data.verts:
            v.co = Vector((v.co.x * h * 0.42, v.co.y * h * 0.42, v.co.z * h))
        obj = from_bmesh(f"ShellRelic_{i}", data, shell)
        obj.location = (x, y, SEA_Z - 0.4)
        obj.rotation_euler = (rng.uniform(-0.2, 0.2), rng.uniform(-0.22, 0.22), angle + math.pi)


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
        self.inner_glow = self._inner_face(self.shell)
        self.shell_glow = self.shell.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"]
        self.gold = emissive("KintsugiGold", "#FFE082", 0.0)
        self.gold_strength = self.gold.node_tree.nodes["Emission"].inputs["Strength"]
        self.core_mat = emissive("EggCoreNebula", "#C9B8F5", 0.0)
        self.core_strength = self.core_mat.node_tree.nodes["Emission"].inputs["Strength"]

        rows, cols = 30, 10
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
                cup_quads.append((a, b, b + 60, a + 60))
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
                    quads.append((i0, i0 + 1, i0 + cols + 2, i0 + cols + 1))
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
        rad = self.RADIUS * math.sin(theta) * (1.0 - 0.14 * math.cos(theta))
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
        visible = t < SHOT_REVEAL
        hide(descendants(self.root), not visible)
        self.light.hide_render = not visible
        if not visible:
            return
        bob = math.sin(t * 1.5) * 0.02 * (1.0 - ease(BURST, BURST + 1.0, t))
        sink = -1.1 * ease(FIRST_STEPS[0] - 0.5, FIRST_STEPS[2] + 0.4, t)
        self.root.location = (0.0, 0.0, SEA_Z + bob + sink)

        crack_kick = sum(0.012 * (i + 1) * pulse(t, hit, 0.04, 6.0) for i, hit in enumerate(CRACK_HITS))
        open_k = ease_out(BURST, BURST + 1.1, t)
        for i, hinge in enumerate(self.petals):
            tilt = crack_kick * (1.0 - open_k) + open_k * (1.3 + 0.08 * math.sin(i * 1.9))
            hinge.rotation_euler = (-tilt, 0.0, hinge.rotation_euler.z)

        for mesh, s in self.seams:
            reveal = self.seam_reveal(s, t)
            mesh.hide_render = reveal <= 0.0 or t >= BURST + 0.25
            if mesh.hide_render:
                continue
            width = 0.012 + 0.012 * reveal
            coords = []
            for r in range(self.rows + 1):
                v = mix(self.CUP, 1.0, r / self.rows)
                v = mix(0.55, v, reveal)
                a = self.seam(s, v)
                p0 = self.point(v, a - width) * 1.012
                p1 = self.point(v, a + width) * 1.012
                coords.extend((p0, p1))
            mesh.data.vertices.foreach_set("co", np.array(coords, dtype=np.float32).ravel())
            mesh.data.update()

        beats = sum(pulse(t, b, 0.06, 2.6) for b in HEARTBEATS) + sum(pulse(t, b, 0.03, 3.0) * 1.6 for b in CRACK_HITS)
        burst = pulse(t, BURST, 0.08, 1.1)
        self.shell_glow.default_value = 0.03 + 0.4 * beats + 0.18 * ease(SHOT_INNER, BURST, t)
        self.inner_glow.default_value = 0.4 + 2.0 * burst + 1.0 * (1 - ease(BURST, 14.0, t))
        self.gold_strength.default_value = 9.0 + 14.0 * beats
        core_on = t < STAND + 0.4
        self.core.hide_render = not core_on
        self.core.scale = (max(0.05, 0.7 + 0.25 * ease(SHOT_INNER, BURST, t) - 0.65 * ease(BURST, STAND, t)),) * 3
        self.core_strength.default_value = 4.0 + 10.0 * beats + 25.0 * burst
        fade = (1.0 - ease(12.0, 15.0, t)) * ease(CRACK_HITS[0] - 0.1, CRACK_HITS[0], t)
        self.light.data.energy = (4.0 + 22.0 * beats + 70.0 * burst) * fade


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
            self.seeds.append((az, speed, up, rng.uniform(0.007, 0.018), rng.uniform(0.0, 0.35), rng.uniform(0, math.tau)))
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
                amount.default_value = 0.6 * k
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
            mat = emissive(f"RippleMat_{idx}", color, 0.0)
            verts = [(math.cos(a) * r, math.sin(a) * r, 0.0) for r in (0.975, 1.0) for a in angles]
            quads = [(k, (k + 1) % segs, segs + (k + 1) % segs, segs + k) for k in range(segs)]
            ring = make_mesh(f"StarRipple_{idx}", np.array(verts), quads=quads, material=mat)
            ring.location = (x, y, SEA_Z + 0.006 + idx * 0.0005)
            no_shadow(ring)
            self.rings.append((ring, mat.node_tree.nodes["Emission"].inputs["Strength"]))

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
            strength.default_value = 3.6 * (1.0 - u) ** 1.8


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
    (0.0, 0.5, 5.6),
    (SHOT_DEMI - 0.7, 0.5, 5.6),
    (DEMI_TOUCH - 0.35, 0.0, 2.12),
    (DEMI_TOUCH + 0.4, 0.0, 2.12),
    (DEMI_LEAD - 0.1, 0.0, 2.21),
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
    HEAD_R = np.array((0.275, 0.255, 0.25))
    BODY_C = np.array((0.0, 0.0, 0.3))
    BODY_R = np.array((0.25, 0.23, 0.26))

    def __init__(self):
        self.dist = distance_table(HERO_KEYS)
        pearl = principled("HatchPearl", "#F3E2D8", roughness=0.42, coat=0.18, coat_roughness=0.2, film=180.0, film_ior=1.33,
                           sheen=0.4, sheen_tint="#FFE9DA", subsurface=0.06, subsurface_scale=0.03, emission="#FFF0E0", strength=0.04)
        add_rim(pearl, "#FFE7B8", 0.6)
        gold = emissive("HatchGoldRim", "#FFD978", 3.2)
        face = self.night_face("HatchFace", "#211B36", 0.0)
        chest = self.night_face("HatchChest", "#1C1734", 1.0)
        iris = principled("HatchIris", "#3A2412", roughness=0.15, coat=1.0, coat_roughness=0.02, emission="#FFB54A", strength=0.7)
        star = emissive("HatchEyeStar", "#FFF6D6", 14.0)
        shine = emissive("HatchEyeShine", "#FFFFFF", 6.0)
        blush = emissive("HatchBlush", "#B4507A", 0.45)

        self.root = pivot("Hatchling")
        self.body = pivot("HatchBody", self.root)
        self.head = pivot("HatchHead", self.body, (0.0, 0.0, 0.48))
        head_c = self.HEAD_C - np.array((0.0, 0.0, 0.48))

        ellipsoid("HatchTorso", self.BODY_C, self.BODY_R, pearl, self.body)
        chest_axis = (0.0, 1.0, 0.08)
        chest_extent = lambda a: 1.0 / math.sqrt((math.cos(a) / 0.62) ** 2 + (math.sin(a) / 0.8) ** 2) * (1 + 0.07 * zigzag(a / math.tau * 11))
        ellipsoid_patch("HatchNebula", self.BODY_C, self.BODY_R, chest_axis, chest_extent, chest, self.body)
        patch_rim("HatchNebulaRim", self.BODY_C, self.BODY_R, chest_axis, chest_extent, gold, self.body)

        # Shell cape over the shoulders, open at the front, with a jagged gold-rimmed hem.
        verts, quads, rim = [], [], []
        cols, rows = 72, 6
        opening = 0.62
        for c in range(cols + 1):
            a = mix(opening, math.tau - opening, c / cols)
            hem = 0.035 * zigzag(c / cols * 13)
            for r in range(rows + 1):
                k = r / rows
                z = mix(0.5, 0.23 + hem, k)
                rad = mix(0.2, 0.305, k ** 0.8)
                verts.append((math.sin(a) * rad, math.cos(a) * rad, z))
        for c in range(cols):
            for r in range(rows):
                i0 = c * (rows + 1) + r
                quads.append((i0, i0 + rows + 1, i0 + rows + 2, i0 + 1))
        cape = make_mesh("HatchCape", np.array(verts), quads=quads, material=pearl, smooth_faces=True)
        cape.parent = self.body
        for c in range(cols + 1):
            a = mix(opening, math.tau - opening, c / cols)
            hem = 0.035 * zigzag(c / cols * 13)
            for dz in (0.0, 0.022):
                rad = 0.309 - dz * 0.4
                rim.append((math.sin(a) * rad, math.cos(a) * rad, 0.23 + hem + dz))
        cape_rim = make_mesh("HatchCapeRim", np.array(rim), quads=[(2 * c, 2 * c + 2, 2 * c + 3, 2 * c + 1) for c in range(cols)], material=gold, smooth_faces=True)
        cape_rim.parent = self.body

        self.arms = []
        for sign in (1, -1):
            arm = pivot("HatchArm", self.body, (sign * 0.24, 0.03, 0.36))
            ellipsoid("HatchPaw", (sign * 0.025, 0.0, -0.07), (0.062, 0.066, 0.088), pearl, arm, 24, 12)
            self.arms.append((arm, sign))
        self.feet = []
        for sign in (1, -1):
            foot = pivot("HatchFoot", self.root, (sign * 0.105, 0.03, 0.0))
            ellipsoid("HatchToe", (0.0, 0.0, 0.05), (0.088, 0.112, 0.058), pearl, foot, 24, 12)
            self.feet.append((foot, sign))

        # Hood and face.
        ellipsoid("HatchHood", head_c, self.HEAD_R, pearl, self.head, 48, 24)
        face_axis = (0.0, 1.0, -0.1)
        face_extent = lambda a: 1.0 / math.sqrt((math.cos(a) / 0.98) ** 2 + (math.sin(a) / (0.84 if math.sin(a) > 0 else 0.92)) ** 2) * (1 + 0.06 * zigzag(a / math.tau * 14 + 0.3))
        ellipsoid_patch("HatchFace", head_c, self.HEAD_R, face_axis, face_extent, face, self.head)
        patch_rim("HatchFaceRim", head_c, self.HEAD_R, face_axis, face_extent, gold, self.head)
        for sign in (1, -1):
            ellipsoid("HatchEar", head_c + np.array((sign * 0.168, -0.035, 0.205)), (0.078, 0.07, 0.072), pearl, self.head, 24, 12)

        n, u, w = frame_axes(face_axis)
        for sign in (1, -1):
            d = patch_direction(n, u, w, 0.43, math.atan2(0.1, sign))
            spot = surface_point(head_c, self.HEAD_R, d) + d * 0.006
            eye = pivot("HatchEye", self.head, tuple(spot))
            orient_to(eye, d)
            ellipsoid("HatchIrisBall", (0.0, 0.0, 0.0), (0.064, 0.026, 0.07), iris, eye, 24, 12)
            glint = star_shape("HatchStar", 0.05, star, eye)
            glint.location = (0.0, 0.03, 0.0)
            dot = ellipsoid("HatchShine", (-0.026, 0.026, 0.03), (0.011, 0.004, 0.011), shine, eye, 10, 6)
            no_shadow(glint)
            no_shadow(dot)
            bd = patch_direction(n, u, w, 0.56, math.atan2(-0.62, sign))
            cheek = ellipsoid("HatchBlush", tuple(surface_point(head_c, self.HEAD_R, bd) + bd * 0.006), (0.04, 0.008, 0.024), blush, self.head, 12, 6)
            no_shadow(cheek)

        # Gold constellation on the back of the hood (canon: every spirit but Demi carries one).
        stars = [(-0.35, 0.55), (-0.05, 0.95), (0.3, 0.7), (0.55, 0.35), (0.2, 0.05)]
        dirs = [np.array((math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el))) for az, el in stars]
        knot = emissive("HatchConstellation", "#FFE082", 8.0)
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
                side = side / max(np.linalg.norm(side), 1e-6) * 0.0035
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
        material = principled(name, color, roughness=0.18, coat=0.8, coat_roughness=0.04)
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
            noise.inputs["Scale"].default_value = 9.0
            noise.inputs["Detail"].default_value = 5.0
            links.new(coords.outputs["Object"], noise.inputs["Vector"])
            heart = nodes.new("ShaderNodeVectorMath")
            heart.operation = "DISTANCE"
            heart.inputs[1].default_value = (0.0, 0.2, 0.33)
            links.new(coords.outputs["Object"], heart.inputs[0])
            fall = nodes.new("ShaderNodeMapRange")
            fall.inputs["From Min"].default_value = 0.13
            fall.inputs["From Max"].default_value = 0.0
            links.new(heart.outputs["Value"], fall.inputs["Value"])
            cloud = nodes.new("ShaderNodeMath")
            cloud.operation = "MULTIPLY"
            links.new(fall.outputs["Result"], cloud.inputs[0])
            links.new(noise.outputs["Fac"], cloud.inputs[1])
            add = nodes.new("ShaderNodeMix")
            add.data_type = "RGBA"
            add.blend_type = "ADD"
            add.inputs[7].default_value = rgba("#A77BFF")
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
        self.root.rotation_euler = (0.0, 0.0, yaw)

        dist = self.dist(t)
        speed = (self.dist(t + 0.06) - self.dist(t - 0.06)) / 0.12
        walk = clamp(speed / 0.5)
        phase = dist / 0.36 * math.pi
        squash = 1 - 0.18 * (1 - rise)
        bob = 0.02 * abs(math.sin(phase)) * walk
        self.body.location = (0.0, 0.0, bob + 0.004 * math.sin(t * 2.6))
        self.body.scale = (1 + 0.06 * (1 - rise), 1 + 0.06 * (1 - rise), squash)
        lean = 0.32 * float(track(t, [(DEMI_TOUCH - 0.55, 0), (DEMI_TOUCH - 0.15, 1), (DEMI_TOUCH + 0.65, 1), (DEMI_TOUCH + 1.1, 0)]))
        self.body.rotation_euler = (-lean * 0.35 + 0.04 * walk, 0.055 * math.sin(phase) * walk, 0.0)
        # Head: wakes looking up, glances around the sea, then down to Demi and ahead.
        look_side = float(track(t, [(STAND, 0.0), (STAND + 0.25, 0.36), (STAND + 0.45, 0.36), (STAND + 0.7, -0.3), (FIRST_STEPS[0] + 0.2, 0.0),
                                    (SHOT_DEMI + 0.2, 0.0), (SHOT_DEMI + 0.6, 0.12), (DEMI_TOUCH - 0.4, 0.0)]))
        look_up = float(track(t, [(BURST, 0.35), (STAND, 0.22), (STAND + 0.6, 0.0)]))
        self.head.rotation_euler = (-lean * 0.9 + look_up + 0.03 * math.sin(t * 1.7), 0.06 * math.sin(phase) * walk, look_side)
        for foot, sign in self.feet:
            step = math.sin(phase + (0.0 if sign > 0 else math.pi))
            foot.location = (sign * 0.105, 0.03 + 0.075 * step * walk, 0.045 * max(0.0, math.cos(phase + (0.0 if sign > 0 else math.pi))) * walk)
            foot.rotation_euler = (-0.25 * step * walk, 0.0, 0.0)
        for arm, sign in self.arms:
            swing = math.sin(phase + (math.pi if sign > 0 else 0.0)) * 0.45 * walk
            wake = 0.5 * float(track(t, [(STAND - 0.2, 0.0), (STAND + 0.2, 1.0), (STAND + 0.8, 0.0)]))
            arm.rotation_euler = (swing - lean * 0.6, -sign * wake, 0.0)


# ---------------------------------------------------------------- Demi (characters-v2/demi): white Maltese-Shih Tzu puppy
def blob(center, radii):
    radii = (radii,) * 3 if np.ndim(radii) == 0 else radii
    return np.asarray(center, dtype=float), np.asarray(radii, dtype=float)


def chain(points, radii, step=0.01):
    """Ellipsoids along a polyline with interpolated radii (scalars or xyz); fused() melts them into one smooth tube."""
    points = [np.asarray(p, dtype=float) for p in points]
    radii = [np.asarray(r, dtype=float) for r in radii]
    out = []
    for i, (a, b) in enumerate(zip(points, points[1:])):
        n = max(1, int(np.linalg.norm(b - a) / step))
        for k in range(n + (1 if i == len(points) - 2 else 0)):
            out.append(blob(a + (b - a) * (k / n), mix(radii[i], radii[i + 1], k / n)))
    return out


def fused(name, blobs, material, parent, voxel, smooth=8):
    """Melts overlapping ellipsoids into one closed surface: voxel remesh plus smoothing, applied once at build time."""
    data = bmesh.new()
    for c, r in blobs:
        geom = bmesh.ops.create_uvsphere(data, u_segments=24, v_segments=12, radius=1.0)
        for v in geom["verts"]:
            v.co = Vector((v.co.x * r[0] + c[0], v.co.y * r[1] + c[1], v.co.z * r[2] + c[2]))
    obj = from_bmesh(name, data, material, parent)
    melt = obj.modifiers.new("Melt", "REMESH")
    melt.mode = "VOXEL"
    melt.voxel_size = voxel
    melt.adaptivity = 0.0
    soften = obj.modifiers.new("Soften", "SMOOTH")
    soften.factor = 0.5
    soften.iterations = smooth
    mesh = bpy.data.meshes.new_from_object(obj.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    old = obj.data
    obj.modifiers.clear()
    obj.data = mesh
    bpy.data.meshes.remove(old)
    if not mesh.materials:
        mesh.materials.append(material)
    mesh.polygons.foreach_set("use_smooth", np.ones(len(mesh.polygons), dtype=bool))
    return obj


def fur(name, skin, material, length, flow, lift, density, seed, radius=0.0009):
    """Static hair curves rooted on a fused skin, parented to the same pivot so the coat moves rigidly with it.

    length(roots, normals) gives each strand's length in the pivot's frame (0 keeps a spot bare); strands lean from the
    surface normal toward the tangential part of flow, so the coat lies down like a combed puppy coat. Seeded, so every
    frame gets the same strands."""
    mesh = skin.data
    mesh.calc_loop_triangles()
    co = np.zeros(len(mesh.vertices) * 3, dtype=np.float32)
    mesh.vertices.foreach_get("co", co)
    co = co.reshape(-1, 3).astype(float)
    tri = np.zeros(len(mesh.loop_triangles) * 3, dtype=np.int32)
    mesh.loop_triangles.foreach_get("vertices", tri)
    tri = tri.reshape(-1, 3)
    nor = np.zeros(len(mesh.loop_triangles) * 3, dtype=np.float32)
    mesh.loop_triangles.foreach_get("normal", nor)
    nor = nor.reshape(-1, 3).astype(float)
    a, b, c = co[tri[:, 0]], co[tri[:, 1]], co[tri[:, 2]]
    area = 0.5 * np.linalg.norm(np.cross(b - a, c - a), axis=1)
    rng = np.random.default_rng(seed)
    count = int(area.sum() * density)
    pick = rng.choice(len(tri), count, p=area / area.sum())
    u, v = rng.random(count), rng.random(count)
    flip = u + v > 1
    u[flip], v[flip] = 1 - u[flip], 1 - v[flip]
    roots = a[pick] + (b[pick] - a[pick]) * u[:, None] + (c[pick] - a[pick]) * v[:, None]
    normals = nor[pick]
    lengths = length(roots, normals) * rng.uniform(0.85, 1.1, count)
    twist = rng.uniform(-0.35, 0.35, count)
    keep = lengths > 0.004
    roots, normals, lengths, twist = roots[keep], normals[keep], lengths[keep], twist[keep]
    flow = np.broadcast_to(np.asarray(flow(roots) if callable(flow) else flow, dtype=float), roots.shape)
    tangent = flow - normals * np.sum(flow * normals, axis=1)[:, None]
    spare = np.cross(normals, (0.0, 0.0, 1.0)) + np.cross(normals, (1.0, 0.0, 0.0)) * 0.01
    weak = np.linalg.norm(tangent, axis=1) < 1e-3
    tangent[weak] = spare[weak]
    tangent /= np.linalg.norm(tangent, axis=1)[:, None]
    side = np.cross(normals, tangent)
    tangent = tangent * np.cos(twist)[:, None] + side * np.sin(twist)[:, None]
    points = [roots - normals * 0.002]
    for k in (1, 2, 3):
        s = k / 3
        d = normals * lift * (1.15 - s) + tangent * (0.35 + s)
        d /= np.linalg.norm(d, axis=1)[:, None]
        points.append(points[-1] + d * (lengths / 3)[:, None])
    points = np.stack(points, axis=1)
    curves = bpy.data.hair_curves.new(name)
    curves.add_curves([4] * len(roots))
    curves.position_data.foreach_set("vector", points.astype(np.float32).ravel())
    widths = curves.attributes.new("radius", "FLOAT", "POINT")
    widths.data.foreach_set("value", np.tile(np.array((1.0, 0.8, 0.5, 0.15), dtype=np.float32) * radius, len(roots)))
    curves.materials.append(material)
    obj = link(bpy.data.objects.new(name, curves))
    obj.parent = skin.parent
    return obj


def near(points, centre, radius):
    """0 at centre rising smoothly to 1 at radius; used to keep fur off the eyes, nose and mouth."""
    d = np.linalg.norm(points - np.asarray(centre), axis=1)
    u = np.clip(d / radius, 0.0, 1.0)
    return u * u * (3 - 2 * u)


class Demi:
    """Fluffy, opaque white puppy: big round head, long drooping ears, black bead eyes, button nose, curled plume tail.

    Each rigid group (body, head, ears, legs, tail) is a few overlapping ellipsoids melted into one surface by a voxel
    remesh, then coated with short static hair curves. Legs reach a planted paw by rotating (and slightly lengthening
    or folding) at a hip buried deep in the body, so a paw on the ground stays put and no leg ever leaves the body."""

    SCALE = 0.95
    HIP = np.array((0.0, -0.1, 0.17))  # hind hips; rearing pivots here so the hind paws stay planted
    HEAD = np.array((0.0, 0.11, 0.33))
    LEGS = ((0.062, 0.095, 0.15, True), (-0.062, 0.095, 0.15, True), (0.066, -0.1, 0.17, False), (-0.066, -0.1, 0.17, False))
    TROT = (0.0, 0.5, 0.5, 0.0)  # LF, RF, LH, RH phase offsets: diagonal pairs
    GALLOP = (0.0, 0.12, 0.5, 0.62)  # front pair then hind pair, for the fast run in
    REAR = 0.62  # body pitch on the hind legs at the nose touch
    STEP = 1 / 96
    FUR = 95000  # strands per square metre of skin (before SCALE)

    def __init__(self):
        skin = principled("DemiSkin", "#FBF8F6", roughness=0.85, sheen=0.4, sheen_roughness=0.5, sheen_tint="#FFFFFF")
        coat = principled("DemiFur", "#FFFFFF", roughness=0.6, sheen=0.6, sheen_roughness=0.35, sheen_tint="#FFFFFF")
        black = principled("DemiBead", "#0B0A10", roughness=0.1, coat=1.0, coat_roughness=0.03, specular=0.8)
        nose = principled("DemiNose", "#141118", roughness=0.3, coat=0.5, coat_roughness=0.2)
        pink = principled("DemiTongue", "#EE8BA0", roughness=0.4)
        shine = emissive("DemiEyeShine", "#FFFFFF", 5.0)

        self.root = pivot("Demi")
        self.rig = pivot("DemiRig", self.root)
        self.rig.scale = (self.SCALE,) * 3
        self.body = pivot("DemiBody", self.rig, tuple(self.HIP))
        o = -self.HIP
        down = np.array((0.0, -0.45, -1.0))

        # Body: barrel trunk, deep chest, haunches and a neck ruff that rises into the head.
        body = fused("DemiTorso", [
            blob(o + (0.0, -0.01, 0.2), (0.105, 0.15, 0.097)),
            blob(o + (0.0, 0.08, 0.215), (0.108, 0.09, 0.105)),
            blob(o + (0.0, -0.1, 0.19), (0.098, 0.07, 0.088)),
            blob(o + (0.0, 0.1, 0.29), (0.082, 0.07, 0.085)),
        ], skin, self.body, 0.006)
        fur("DemiTorsoFur", body, coat, lambda p, n: 0.03 + 0.012 * np.clip(-n[:, 2], 0, 1) + 0.008 * np.clip(n[:, 1], 0, 1),
            down, 0.45, self.FUR, 11)

        self.legs = []
        for i, (lx, ly, hz, front) in enumerate(self.LEGS):
            hip = pivot("DemiLeg", self.body, tuple(o + (lx, ly, hz)))
            parts = chain([(0.0, 0.0, 0.03), (0.0, 0.0, -hz + 0.04)], (0.044, 0.037))
            parts.append(blob((0.0, 0.012, -hz + 0.025), (0.044, 0.054, 0.026)))
            if not front:
                parts.append(blob((0.0, -0.012, -0.03), (0.046, 0.06, 0.07)))
            leg = fused("DemiLegPart", parts, skin, hip, 0.005, 6)
            fur("DemiLegFur", leg, coat, lambda p, n, hz=hz: np.where(n[:, 2] < -0.4, 0.0, np.where(p[:, 2] < -hz + 0.035, 0.012, 0.024)), (0.0, 0.0, -1.0), 0.5, self.FUR, 20 + i)
            self.legs.append((hip, front, hz, i))

        self.tail = pivot("DemiTail", self.body, tuple(o + (0.0, -0.17, 0.27)))
        tail = fused("DemiTailPlume", chain([(0.0, 0.0, -0.01), (0.0, -0.03, 0.07), (0.0, 0.0, 0.13), (0.0, 0.06, 0.15), (0.0, 0.09, 0.12)],
                                             (0.045, 0.05, 0.05, 0.042, 0.03)), skin, self.tail, 0.005)
        fur("DemiTailFur", tail, coat, lambda p, n: np.full(len(p), 0.042), (0.0, 0.3, -1.0), 0.6, self.FUR, 30)

        # Head: big round skull with puffy cheeks and a short muzzle; face fur kept short around eyes, nose and mouth.
        self.head = pivot("DemiHead", self.body, tuple(o + self.HEAD))
        hc = np.array((0.0, 0.03, 0.135))
        hr = np.array((0.19, 0.165, 0.172))
        nose_at = hc + (0.0, 0.205, -0.04)
        mouth_at = hc + (0.0, 0.182, -0.1)
        eyes = []
        for sign in (1, -1):
            d = np.array((sign * 0.42, 0.85, 0.16))
            eyes.append((surface_point(hc, hr, d), d / np.linalg.norm(d)))
        head = fused("DemiSkull", [
            blob(hc, hr),
            blob(hc + (0.085, 0.08, -0.068), (0.088, 0.078, 0.072)),
            blob(hc + (-0.085, 0.08, -0.068), (0.088, 0.078, 0.072)),
            blob(hc + (0.0, 0.142, -0.062), (0.068, 0.064, 0.055)),
        ], skin, self.head, 0.005)

        def face_fur(p, n):
            base = 0.028 + 0.01 * np.clip(-n[:, 2], 0, 1) - 0.014 * np.clip(n[:, 1], 0, 1) * np.clip((p[:, 1] - hc[1]) / hr[1], 0, 1)
            bare = near(p, nose_at, 0.055) * near(p, mouth_at, 0.04) * near(p, eyes[0][0], 0.058) * near(p, eyes[1][0], 0.058)
            return base * bare

        fur("DemiFaceFur", head, coat, face_fur, lambda p: np.column_stack(((p[:, 0] - hc[0]) * 2.0, (p[:, 1] - hc[1]) * 0.6 - 0.08, np.full(len(p), -0.12))),
            0.5, self.FUR, 40)
        ellipsoid("DemiNoseBead", nose_at, (0.029, 0.02, 0.021), nose, self.head, 16, 8)
        ellipsoid("DemiTongueTip", mouth_at + (0.0, 0.004, -0.004), (0.021, 0.013, 0.012), pink, self.head, 16, 8)
        for spot, d in eyes:
            eye = pivot("DemiEye", self.head, tuple(spot))
            orient_to(eye, d)
            ellipsoid("DemiEyeBead", (0.0, 0.0, 0.0), (0.041, 0.032, 0.043), black, eye, 20, 10)
            dot = ellipsoid("DemiEyeShine", (-0.013, 0.03, 0.016), (0.009, 0.003, 0.009), shine, eye, 8, 6)
            no_shadow(dot)

        self.ears = []
        for sign in (1, -1):
            # Long, wide drooping ear hanging from the top of the head and framing the face down past the chin.
            ear = pivot("DemiEar", self.head, tuple(hc + (sign * 0.15, -0.015, 0.1)))
            flap = fused("DemiEarFlap", chain([(sign * 0.03, 0.0, 0.0), (sign * 0.055, 0.0, -0.1), (sign * 0.05, 0.01, -0.2), (sign * 0.045, 0.015, -0.27)],
                                              ((0.04, 0.06, 0.05), (0.042, 0.075, 0.06), (0.04, 0.072, 0.06), (0.032, 0.055, 0.045))), skin, ear, 0.005, 10)
            fur(f"DemiEarFur{sign}", flap, coat, lambda p, n: np.full(len(p), 0.045), (sign * 0.15, 0.0, -1.0), 0.3, self.FUR, 50 + sign)
            self.ears.append((ear, sign))

        # Soft key from the camera side, light-linked to Demi alone: the moon sits behind it in this shot, and the
        # coat should read as plain white fur instead of borrowing a glow. Nothing else in the scene receives it.
        receivers = bpy.data.collections.new("DemiKeyReceivers")
        blockers = bpy.data.collections.new("DemiKeyBlockers")  # skins only: the key lights the coat without fur self-shadow
        for obj in descendants(self.root):
            receivers.objects.link(obj)
            if obj.type == "MESH":
                blockers.objects.link(obj)
        self.key = link(bpy.data.objects.new("DemiKey", bpy.data.lights.new("DemiKey", "SUN")))
        self.key.data.energy = 2.6
        self.key.data.angle = math.radians(35.0)
        self.key.data.color = linear("#FFF4EA")
        self.key.rotation_mode = "QUATERNION"
        self.key.rotation_quaternion = Vector((-0.6, -0.45, 0.65)).normalized().to_track_quat("Z", "Y")
        self.key.light_linking.receiver_collection = receivers
        self.key.light_linking.blocker_collection = blockers
        self.objects = descendants(self.root) + [self.key]
        self._gait_table()

    # ------------------------------------------------------------ motion
    @staticmethod
    def heading(t):
        """Yaw that faces the travel direction, eased from the run toward the child, then the spin round to lead."""
        x, y = place(DEMI_KEYS, t)
        ahead = place(DEMI_KEYS, t + 0.15) - np.array((x, y))
        travel = math.atan2(-ahead[0], ahead[1]) % math.tau if np.linalg.norm(ahead) > 1e-3 else math.pi
        if t < DEMI_LEAD - 0.1:
            return mix(travel, math.pi, ease(DEMI_TOUCH - 0.65, DEMI_TOUCH - 0.35, t))
        lead = travel if travel > math.pi else travel + math.tau
        return mix(math.pi, lead, ease(DEMI_LEAD - 0.1, DEMI_LEAD + 0.35, t))

    def _gait_table(self):
        # Gait phase is integrated from ground speed (plus spin), with a stride that lengthens as Demi speeds up; it
        # runs backwards while Demi backs off the child, so stance paws still stay planted.
        times = np.arange(0.0, DURATION + 1.0, self.STEP)
        points = np.array([place(DEMI_KEYS, x) for x in times])
        yaws = np.array([self.heading(x) for x in times])
        steps = np.diff(points, axis=0)
        moved = np.concatenate(([0.0], np.linalg.norm(steps, axis=1)))
        facing = np.sign(np.sum(steps * np.column_stack((-np.sin(yaws[1:]), np.cos(yaws[1:]))), axis=1))
        turned = np.concatenate(([0.0], np.abs(np.diff(yaws))))
        speed = moved / self.STEP
        travel = moved + 0.12 * turned
        phase = np.cumsum((moved * np.concatenate(([1.0], facing)) + 0.12 * turned) / (0.2 + 0.16 * speed))
        effort = np.convolve(travel / self.STEP, np.ones(9) / 9, mode="same")
        smooth_speed = np.convolve(speed, np.ones(9) / 9, mode="same")
        self.phase = lambda t: float(np.interp(t, times, phase))
        self.effort = lambda t: float(np.interp(t, times, effort))
        self.speed = lambda t: float(np.interp(t, times, smooth_speed))

    @staticmethod
    def paw_offset(p, stride, duty, trot):
        """Paw position (forward offset, lift) in the body frame over one gait cycle p in [0, 1)."""
        reach = min(stride * duty / 2, 0.07) * trot
        if p < duty:
            return reach * (1 - 2 * p / duty), 0.0
        u = (p - duty) / (1 - duty)
        return reach * (2 * (u * u * (3 - 2 * u)) - 1), 0.03 * math.sin(math.pi * u) * trot

    def update(self, t):
        visible = t >= SHOT_DEMI - 0.3
        hide(self.objects, not visible)
        if not visible:
            return
        x, y = place(DEMI_KEYS, t)
        self.root.location = (x, y, ground(y))
        self.root.rotation_euler = (0.0, 0.0, self.heading(t))

        speed = self.speed(t)
        trot = clamp(self.effort(t) / 0.4)
        gallop = ease(2.2, 3.2, speed)
        phase = self.phase(t)
        stride = 0.2 + 0.16 * speed
        duty = mix(0.55, 0.42, gallop)
        rear = float(track(t, [(DEMI_TOUCH - 0.45, 0.0), (DEMI_TOUCH - 0.12, 1.0), (DEMI_TOUCH + 0.55, 1.0), (DEMI_TOUCH + 0.95, 0.0)]))
        hop = float(track(t, [(DEMI_LEAD + 0.75, 0.0), (DEMI_LEAD + 0.95, 1.0), (DEMI_LEAD + 1.15, 0.0)]))
        boop = float(track(t, [(DEMI_TOUCH - 0.2, 0.0), (DEMI_TOUCH, 1.0), (DEMI_TOUCH + 0.3, 0.0)]))

        cycle = math.tau * phase
        bob = (0.008 + 0.014 * gallop) * abs(math.sin(cycle)) * trot * (1 - rear)
        lift = bob + 0.05 * hop
        self.rig.location = (0.0, 0.0, lift)
        rock = (0.03 + 0.05 * gallop) * math.sin(cycle) * trot * (1 - rear)
        pitch = self.REAR * rear + rock
        self.body.rotation_euler = (pitch, 0.0, 0.0)
        breathe = 0.008 * math.sin(t * 3.1)
        nuzzle = 0.22 * rear * math.sin(clamp((t - DEMI_TOUCH) / 0.7) * math.pi)
        self.head.location = tuple(-self.HIP + self.HEAD + (0.0, 0.036 * boop, 0.0))
        self.head.rotation_euler = (-0.75 * self.REAR * rear - 0.6 * rock + breathe, 0.0, 0.14 * math.sin(t * 1.3) * (1 - rear) + nuzzle)

        # Legs: aim each rigid leg from its buried hip at a planted or swinging paw on the ground.
        ground_z = -lift / self.SCALE
        rot = Matrix.Rotation(pitch, 3, "X")
        offsets = mix(np.array(self.TROT), np.array(self.GALLOP), gallop)
        for hip, front, hz, i in self.legs:
            fwd, up = self.paw_offset((phase + offsets[i]) % 1.0, stride, duty, trot)
            rest = Vector(self.LEGS[i][:3])
            at_hip = Vector(self.HIP) + rot @ (rest - Vector(self.HIP))
            local = rot.transposed() @ (Vector((rest.x, rest.y + fwd, ground_z + up)) - at_hip)
            angle = math.atan2(local.y, -local.z)
            reach = clamp(local.length / hz, 0.82, 1.06)
            if front:
                # On the hind legs the front paws fold in under the chest.
                angle = mix(angle, -self.REAR - 0.25, rear)
                reach = mix(reach, 0.84, rear)
            hip.rotation_euler = (angle, 0.0, 0.0)
            hip.scale = (1.0, 1.0, reach)
        wag = math.sin(t * (14.0 if t > DEMI_TOUCH - 0.3 else 6.0)) * (0.5 if t > DEMI_TOUCH - 0.3 else 0.22)
        self.tail.rotation_euler = (0.0, wag, 0.0)
        for ear, sign in self.ears:
            flop = 0.1 * math.sin(cycle * 2 + 0.6) * trot + 0.15 * rear
            ear.rotation_euler = (flop, -sign * (0.04 + 0.1 * hop), 0.0)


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
        self.glint.location = (hx * 0.5, hy + 0.36, 0.5)
        self.glint.rotation_mode = "QUATERNION"
        facing = camera.location - Vector(self.glint.location)
        self.glint.rotation_quaternion = facing.to_track_quat("Y", "Z")
        self.glint.scale = (0.5 + 0.8 * k,) * 3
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

        zones = world.get("zones", {})
        for key, color in GUARDIAN_BEAMS:
            if key not in zones:
                continue
            mat, amount = glow_card(f"Beam_{key}", color, 3.2)
            amount.default_value = 0.38
            data = bmesh.new()
            bmesh.ops.create_cone(data, cap_ends=False, segments=14, radius1=0.42, radius2=0.14, depth=14.0)
            bmesh.ops.translate(data, verts=data.verts, vec=(0.0, 0.0, 7.0))
            beam = from_bmesh(f"ConstellationBeam_{key}", data, mat, collection=self.collection)
            beam.location = (ox + zones[key]["x"], oy - zones[key]["z"], oz + 0.1)
            no_shadow(beam)

        self.light = bpy.data.objects.new("SanctumGlow", bpy.data.lights.new("SanctumGlow", "AREA"))
        self.light.data.size = 30.0
        self.light.data.color = linear("#FFD9A8")
        self.light.location = (ox, oy, oz + 9.0)
        self.collection.objects.link(self.light)

    def update(self, t):
        visible = t >= SHOT_REVEAL - 0.2
        self.collection.hide_render = not visible
        for obj in self.collection.objects:
            obj.hide_render = not visible
        self.light.data.energy = 2400.0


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
        if t < 1.2:
            amount, color, strength = 1.0 - ease(0.0, 1.2, t), "#000000", 0.0
        else:
            amount, color, strength = 0.3 * pulse(t, BURST - 0.04, 0.05, 9.0), "#FFE9C0", 2.5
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
    eye = (mix(-1.9, -0.95, k), mix(-7.8, -3.3, k), mix(0.42, 0.6, k))
    look = (mix(0.25, 0.05, k), 0.0, mix(0.85, 0.72, k))
    return view(eye, look, mix(30.0, 27.0, k), 4.0)


def shot_cracks(t):
    # 5.0-9.4s: slow arc in on the egg as three kintsugi cracks split it from within.
    k = ease(SHOT_INNER, BURST, t)
    kick = sum((jolt(t, hit, 0.012 * (i + 1)) for i, hit in enumerate(CRACK_HITS)), Vector((0, 0, 0)))
    eye = Vector((mix(-0.95, 0.35, k), mix(-2.2, -1.75, k), mix(0.62, 0.78, k))) + kick
    look = (0.0, 0.0, mix(0.64, 0.7, k))
    return view(eye, look, mix(30.0, 28.0, k), 5.6)


def shot_awakening(t):
    # 9.4-15.0s: pulled back by the bloom, then a rising orbit as the hatchling stands and takes its first steps.
    hx, hy = place(HERO_KEYS, t)
    back = ease_out(BURST, BURST + 1.4, t)
    k = ease(BURST, SHOT_DEMI, t)
    ang = mix(-0.75, 0.32, k)
    dist = mix(2.7, 3.1, back) - 0.6 * ease(FIRST_STEPS[0], SHOT_DEMI, t)
    eye = (hx + math.sin(ang) * dist, hy + math.cos(ang) * dist, mix(0.7, 1.05, back) - 0.35 * ease(FIRST_STEPS[0], SHOT_DEMI, t))
    look = (hx, hy - 0.1, mix(0.75, 0.48, ease(BURST, STAND + 0.6, t)))
    return view(eye, look, mix(34.0, 30.0, k), 6.4)


def shot_encounter(t):
    # 15.0-20.0s: Demi trots out of the mist; nose to face at the chime, then turns to lead toward the sanctum.
    hx, hy = place(HERO_KEYS, t)
    dx, dy = place(DEMI_KEYS, t)
    meet = ease(SHOT_DEMI, DEMI_TOUCH - 0.2, t)
    follow = ease(DEMI_LEAD - 0.1, SHOT_REVEAL - 0.9, t)
    eye = Vector((mix(-3.0, -2.5, meet), mix(hy + 0.1, hy + 0.85, meet), mix(0.5, 0.55, meet)))
    eye = eye.lerp(Vector((-2.0, hy - 3.3, 1.35 + ground(hy))), follow)
    look = Vector((mix(0.0, (hx + dx) / 2, meet), mix(hy + 1.1, (hy + dy) / 2 + 0.05, meet), mix(0.38, 0.42, meet)))
    look = look.lerp(Vector(((hx + dx) / 2, (hy + dy) / 2 + 0.9, 0.35 + ground(dy))), follow)
    return view(eye, look, mix(30.0, 26.0, meet), mix(4.0, 6.0, follow))


def shot_reveal(t):
    # 20.0-24.0s: crane up behind the pair as the floating sanctum rises above its own reflection; title at 20.4s.
    k = ease(SHOT_REVEAL, DURATION, t)
    hx, hy = place(HERO_KEYS, t)
    eye = (mix(0.9, 2.4, k), mix(hy - 3.4, hy - 8.5, k), mix(1.0, 10.5, k ** 1.2))
    look = (mix(0.0, 0.0, k), mix(hy + 9.0, SANCTUM_ORIGIN[1] - 7.0, k), mix(2.6, 4.2, k))
    return view(eye, look, mix(32.0, 34.0, k))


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
        device.use = device.type in ("OPTIX", "CUDA")
        use_gpu = use_gpu or device.use
    scene.cycles.device = "GPU" if use_gpu else "CPU"
    scene.cycles.samples = args.samples
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.02
    scene.cycles.use_denoising = True
    if use_gpu:
        scene.cycles.denoiser = "OPTIX"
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
    scene.view_settings.exposure = 0.35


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

    updaters = [sky.update, stars.update, mist.update, path.update, sanctum.update, egg.update, light.update, ripples.update,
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
