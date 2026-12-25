# -*- coding: utf-8 -*-
"""Build steps shared by the environment, flower and errand-prop scripts: studio, export with checks, previews."""
import json
import math
import os

import bpy
from mathutils import Vector

import sanctum_kit as kit
from sanctum_kit import PALETTE

ROOT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))
SOURCE_ENV_DIR = os.path.join(ROOT_DIR, "assets", "source", "environment")
PREVIEWS_ENV_DIR = os.path.join(ROOT_DIR, "assets", "source", "previews", "environment")
PUBLIC_ENV_DIR = os.path.join(ROOT_DIR, "client", "public", "assets", "abraxas", "environment")
METADATA_PATH = os.path.join(SOURCE_ENV_DIR, "asset-metadata.json")
REVISION_AUTHOR = "Claude (environment refinement, 2026-12-22)"
COLOR_NOTE = "경계의 성소 팔레트 v1(2026-12-01): sRGB 팔레트 값을 Linear-sRGB로 한 번만 변환해 COLOR_0(FLOAT_COLOR)에 기록하고 선형 공간에서 AO 곱을 한 번만 적용"
TONE_NAMES = {hex_str: name for name, hex_str in PALETTE.items()}
# Direction towards the game's sun, (-3.2, 5.6, 5.3) in glTF axes.
SUN = Vector((-3.2, -5.3, 5.6)).normalized()


# --- Build and export ----------------------------------------------------------------------------
def build_object(key, builder, dims, **fit):
    parts = kit.PartBuilder()
    builder(parts)
    return kit.build_mesh(parts, key, dims, **fit)


def bounds_of(obj):
    axes = list(zip(*(v.co[:] for v in obj.data.vertices)))
    low, high = [min(a) for a in axes], [max(a) for a in axes]
    return {
        "width": round(high[0] - low[0], 4), "depth": round(high[1] - low[1], 4), "height": round(high[2] - low[2], 4),
        "minY": round(low[2], 4), "maxY": round(high[2], 4),
    }


def export_record(obj, key, max_triangles, max_bytes, names=None):
    """Writes the runtime GLB, re-reads it to check the palette, and returns its measured metadata."""
    path = kit.export_glb(obj, PUBLIC_ENV_DIR, key)
    colours = kit.verify_glb_colors(path, key, list(obj["used_palette_colors"]), names or TONE_NAMES)
    triangles, size = len(obj.data.polygons), os.path.getsize(path)
    record = {
        "path": f"assets/abraxas/environment/{key}.glb",
        "scale": 1,
        "triangles": triangles,
        "bytes": size,
        "maxTriangles": max_triangles,
        "maxBytes": max_bytes,
        "bounds": bounds_of(obj),
        "materials": len(obj.data.materials),
        "vertexColorAttribute": "COLOR_0",
        "colorAttributeType": "FLOAT_COLOR",
        "dracoCompressed": True,
        "colorVerification": colours,
    }
    b = record["bounds"]
    print(f"[OK] {key:26s} | tri={triangles:5d}/{max_triangles:5d} | bytes={size:6d}/{max_bytes:6d} | bounds={b['width']}x{b['depth']}x{b['height']}", flush=True)
    assert triangles <= max_triangles, f"{key} exceeded its triangle budget: {triangles} > {max_triangles}"
    assert size <= max_bytes, f"{key} exceeded its byte budget: {size} > {max_bytes}"
    return record


def merge_metadata(records):
    """Updates only the given keys of the environment metadata and its totals."""
    assets = {}
    if os.path.exists(METADATA_PATH):
        with open(METADATA_PATH, encoding="utf-8") as f:
            assets = json.load(f)["assets"]
    assets.update(records)
    total = sum(int(a["bytes"]) for a in assets.values())
    document = {
        "version": 2,
        "blenderVersion": bpy.app.version_string,
        "paletteVersion": "astral-sanctum-v1",
        "colorSpaceNote": COLOR_NOTE,
        "summary": {"assetCount": len(assets), "totalTriangles": sum(int(a["triangles"]) for a in assets.values()), "totalBytes": total, "totalKiB": round(total / 1024.0, 2)},
        "assets": assets,
    }
    with open(METADATA_PATH, "w", encoding="utf-8") as f:
        json.dump(document, f, indent=2, ensure_ascii=False)
        f.write("\n")


# --- Preview studio ------------------------------------------------------------------------------
def setup_preview_studio(backdrop="#3B3560"):
    """Empty scene lit from the game's sun direction with the game's warm key and violet fill."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version = 0
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.image_settings.file_format = "PNG"
    scene.render.resolution_percentage = 100
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.exposure = 0.35
    world = bpy.data.worlds.new("PreviewWorld")
    world.use_nodes = True
    # The backdrop stays dark in the picture while the same hue lights the shadows as strongly as the game's ambient.
    nodes, links = world.node_tree.nodes, world.node_tree.links
    ambient = nodes["Background"]
    ambient.inputs[0].default_value, ambient.inputs[1].default_value = kit.hex_to_linear_rgba("#8C86C8"), 0.75
    seen, path, mix = nodes.new("ShaderNodeBackground"), nodes.new("ShaderNodeLightPath"), nodes.new("ShaderNodeMixShader")
    seen.inputs[0].default_value = kit.hex_to_linear_rgba(backdrop)
    links.new(path.outputs["Is Camera Ray"], mix.inputs[0])
    links.new(ambient.outputs[0], mix.inputs[1])
    links.new(seen.outputs[0], mix.inputs[2])
    links.new(mix.outputs[0], nodes["World Output"].inputs["Surface"])
    scene.world = world
    for name, direction, energy, tone in (("PreviewSun", SUN, 3.6, "#FFE8D6"), ("PreviewFill", Vector((0.8, 0.5, 0.6)), 0.7, "#C4BEF0")):
        data = bpy.data.lights.new(name, "SUN")
        data.energy, data.color, data.angle = energy, kit.hex_to_linear_rgba(tone)[:3], 0.04
        light = bpy.data.objects.new(name, data)
        light.rotation_euler = direction.to_track_quat("Z", "Y").to_euler()
        scene.collection.objects.link(light)
    camera_data = bpy.data.cameras.new("PreviewCam")
    camera_data.type = "ORTHO"
    camera = bpy.data.objects.new("PreviewCam", camera_data)
    scene.collection.objects.link(camera)
    scene.camera = camera
    return camera


def view_from(yaw, pitch):
    """Camera direction in degrees; yaw 0 faces the front (-Y), 45 matches the game."""
    a, p = math.radians(yaw - 90.0), math.radians(pitch)
    return Vector((math.cos(a) * math.cos(p), math.sin(a) * math.cos(p), math.sin(p)))


def shoot(camera, target, direction, scale, path, size):
    scene = bpy.context.scene
    camera.location = target + direction * 30.0
    camera.rotation_euler = direction.to_track_quat("Z", "Y").to_euler()
    camera.data.ortho_scale = scale
    camera.data.clip_end = 100.0
    scene.render.resolution_x, scene.render.resolution_y = size if isinstance(size, tuple) else (size, size)
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)


def flat_object(name, builder):
    """Stand-in geometry for previews (ground, ruler): kit parts at their raw size, without baking."""
    parts = kit.PartBuilder()
    builder(parts)
    verts, faces, tones = [], [], []
    for part in parts.parts:
        base = len(verts)
        verts += [tuple(v) for v in part.verts]
        faces += [tuple(base + i for i in poly) for poly in part.polys]
        tones += [part.tones[-1]] * len(part.polys)
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    colour = mesh.color_attributes.new("COLOR_0", "FLOAT_COLOR", "CORNER")
    for poly, tone in zip(mesh.polygons, tones):
        for loop in poly.loop_indices:
            colour.data[loop].color = kit.hex_to_linear_rgba(tone)
    mesh.materials.append(kit.get_or_create_diorama_material())
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def silhouette_material():
    mat = bpy.data.materials.get("SilhouetteMat")
    if mat is None:
        mat = bpy.data.materials.new("SilhouetteMat")
        mat.use_nodes = True
        nodes = mat.node_tree.nodes
        nodes.clear()
        out, emission = nodes.new("ShaderNodeOutputMaterial"), nodes.new("ShaderNodeEmission")
        emission.inputs["Color"].default_value = (0.82, 0.78, 0.92, 1.0)
        mat.node_tree.links.new(emission.outputs["Emission"], out.inputs["Surface"])
    return mat


def render_4up_preview(obj, key, dims, camera, folder=PREVIEWS_ENV_DIR):
    """1024px sheet: front, side, game angle and silhouette, beside a 1 m ruler with a half-metre mark."""
    os.makedirs(folder, exist_ok=True)
    w, d, h = dims
    span = max(math.hypot(w, d), h) * 1.25

    def ruler(pb):
        x = -w * 0.5 - span * 0.09
        pb.box((0.018, 0.018, 1.0), (x, 0.0, 0.5), PALETTE["cream"], bevel=0.0)
        for z in (0.5, 0.99):
            pb.box((0.05, 0.02, 0.016), (x, 0.0, z), PALETTE["coral"], bevel=0.0)
    bar = flat_object("_Ruler1m", ruler)
    own = obj.data.materials[0]
    target = Vector((0.0, 0.0, h * 0.5))
    sheet = [0.0] * (1024 * 1024 * 4)
    for (yaw, pitch, dark), (ox, oy) in zip(((0.0, 8.0, False), (90.0, 8.0, False), (45.0, 35.0, False), (45.0, 35.0, True)), ((0, 512), (512, 512), (0, 0), (512, 0))):
        obj.data.materials[0] = silhouette_material() if dark else own
        bar.hide_render = dark or yaw != 0.0
        path = os.path.join(bpy.app.tempdir, f"{key}_{ox}_{oy}.png")
        shoot(camera, target, view_from(yaw, pitch), span, path, 512)
        image = bpy.data.images.load(path)
        pixels = list(image.pixels)
        for row in range(512):
            start = ((oy + row) * 1024 + ox) * 4
            sheet[start:start + 2048] = pixels[row * 2048:(row + 1) * 2048]
        bpy.data.images.remove(image)
        os.remove(path)
    obj.data.materials[0] = own
    bpy.data.objects.remove(bar, do_unlink=True)
    save_pixels(sheet, 1024, os.path.join(folder, f"{key}.png"))


def save_pixels(pixels, size, path):
    image = bpy.data.images.new("sheet", width=size, height=size, alpha=False)
    image.pixels[:] = pixels
    image.file_format = "PNG"
    image.filepath_raw = path
    image.save()
    bpy.data.images.remove(image)
