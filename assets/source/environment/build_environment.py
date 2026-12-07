# -*- coding: utf-8 -*-
"""
Abraxas Original Environment Kit Builder for Blender 5.2+
Generates 32 original low-poly diorama environment assets (buildings, trees, foliage,
landmarks, water props, and life props) with vertex colors (COLOR_0), subtle self-AO,
and Draco-compressed GLB exports.
Terrain generation is gated behind BUILD_TERRAIN for after M1 v2 map finalization.
"""

import bpy
import bmesh
import math
import os
import sys
import json
from mathutils import Vector, Euler

# -----------------------------------------------------------------------------
# Configuration Flags
# -----------------------------------------------------------------------------
PHASE1_ONLY = False
BUILD_TERRAIN = os.environ.get("ABRAXAS_BUILD_TERRAIN", "0") == "1"

ROOT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))
SOURCE_ENV_DIR = os.path.join(ROOT_DIR, "assets", "source", "environment")
CONCEPTS_ENV_DIR = os.path.join(ROOT_DIR, "assets", "source", "concepts", "environment")
PREVIEWS_ENV_DIR = os.path.join(ROOT_DIR, "assets", "source", "previews", "environment")
PUBLIC_ENV_DIR = os.path.join(ROOT_DIR, "client", "public", "assets", "abraxas", "environment")
BAKES_DIR = os.path.join(SOURCE_ENV_DIR, "bakes")

BRAIN_DIR = r"C:\Users\jake1\.gemini\antigravity-cli\brain\6a2c885b-bc0a-4d18-81f4-5af4e2830d05"
CONCEPT_SOURCES = {
    "buildings-part1.png": os.path.join(BRAIN_DIR, "abraxas_buildings_part1_concept_sheet_1793496358050.jpg"),
    "buildings-part2.png": os.path.join(BRAIN_DIR, "abraxas_buildings_part2_concept_sheet_1793496364782.jpg"),
    "landmarks-props.png": os.path.join(BRAIN_DIR, "abraxas_plaza_structural_landmarks_concept_sheet_1793496362463.jpg"),
    "nature-foliage.png": os.path.join(BRAIN_DIR, "abraxas_environment_concept_sheet_1793496360216.jpg"),
    "life-props.png": os.path.join(BRAIN_DIR, "abraxas_life_props_concept_sheet_1793496359725.jpg"),
}

PHASE1_KEYS = [
    "entrance-house",
    "plaza-hall",
    "well",
    "streetlight",
    "bench",
    "fence",
    "festival-stage",
    "tree-round",
    "bush",
    "flower-bed",
    "grass-tuft",
    "pebbles",
]

# -----------------------------------------------------------------------------
# Palette & Color Utilities (sRGB -> Linear sRGB, Astral Sanctum v1)
# -----------------------------------------------------------------------------
PALETTE = {
    # Dream flora: teal, silver-blue, lavender, star coral and pale gold instead of one green.
    "nature_leaf_dark": "#2F6F7A",
    "nature_leaf": "#3F8E94",
    "nature_leaf_light": "#67B9B4",
    "silver_leaf_dark": "#5F86AE",
    "silver_leaf": "#7FA6C9",
    "silver_leaf_light": "#A9C4E0",
    "lavender_leaf_dark": "#7565B0",
    "lavender_leaf": "#9A88D4",
    "lavender_leaf_light": "#C9B8F5",
    "coral_leaf_dark": "#D9708C",
    "coral_leaf": "#F08CA2",
    "coral_leaf_light": "#F7B3BF",
    "pale_gold_dark": "#D9BE84",
    "pale_gold": "#E8D4A6",
    "pale_gold_light": "#F6E7BE",
    "nature_wood": "#8B84B0",
    "nature_stone": "#8A86AE",
    "nature_stone_light": "#B4B0D2",
    "nature_stone_dark": "#5E5A82",
    # Porcelain eggshell. Kept a step below the player's shell (#FAF5EE) so walls never swallow the player.
    "cream": "#F4EFF2",
    "cream_warm": "#E9E3F1",
    "cream_shadow": "#CFC6DE",
    "ink": "#2E274D",
    # Moonstone replaces timber.
    "wood": "#9E98BF",
    "wood_light": "#BEB8D9",
    "wood_dark": "#5B567D",
    # Constellation slate.
    "stone": "#746E96",
    "stone_light": "#A6A0C4",
    "stone_dark": "#423E63",
    "indigo": "#3D3278",
    "indigo_light": "#5A4E9C",
    # Ground reference, matching build_terrain.py.
    "grass": "#557082",
    "grass_dark": "#676694",
    "grass_light": "#4E7A87",
    "path": "#DECFC8",
    "sea": "#314B73",
    "coral": "#F08CA2",
    "coral_soft": "#F7B3BF",
    "gold": "#FFE28A",
    "gold_light": "#FFF6D6",
    "shell_gold": "#E8D4A6",
    "violet": "#C9B8F5",
    "violet_muted": "#9E8FC7",
    "violet_slate": "#6F5FA8",
    "teal": "#67C7C2",
    "teal_light": "#9FE3DC",
    "teal_muted": "#3FA39E",
    "teal_dark": "#2F7F86",
    "bronze": "#B08D57",
    "bronze_light": "#D4B27A",
    "bronze_dark": "#7A5E3C",
    "amber": "#FFB020",
    "amber_light": "#FFD27A",
    "amber_dark": "#E0862E",
    "amber_cloud": "#FFF4E0",
    "star_blue": "#8FB8FF",
    "star_blue_light": "#DCEEFF",
    "blossom_pink": "#F7B3BF",
    "blossom_white": "#FAF5FF",
}


DREAM_V1_PALETTE = {
    "sky": "#DDD8F1",
    "mist": "#EDE8F8",
    "ground_grass": "#B5D9C4",
    "cream": "#FFF8EC",
    "cream_warm": "#F7EFE2",
    "cream_shadow": "#E8DEC8",
    "ink": "#5A4E66",
    "wood": "#C8A992",
    "wood_light": "#DEC3AE",
    "wood_dark": "#9E8270",
    "stone": "#CFC8DC",
    "stone_light": "#E2DCEE",
    "stone_dark": "#B3AAC4",
    "grass": "#98C9B5",
    "grass_dark": "#7EB39D",
    "grass_light": "#B5D9C4",
    "path": "#EBD3B9",
    "sea": "#A9D8D3",
    "coral": "#E7B6AB",
    "coral_soft": "#EFC7BE",
    "gold": "#FFE8A3",
    "gold_light": "#FFF3C9",
    "violet": "#C8B6E8",
    "violet_muted": "#B5A3D6",
    "violet_slate": "#9585B5",
    "teal": "#8FD1C8",
    "teal_muted": "#82BEB6",
    "teal_dark": "#689E97",
    "brick": "#E2A89B",
    "brick_dark": "#C98F82",
    "blossom_pink": "#E8BDD4",
    "blossom_white": "#FAF5FF",
}

DREAM_V2_CORE_9_CHIPS = [
    {"role_ko": "하늘 (Sky)", "label": "SKY", "hex": "#D8D0F0", "v1Hex": "#DDD8F1", "desc": "안개 라벤더"},
    {"role_ko": "안개 (Mist)", "label": "MIST", "hex": "#EAE3F7", "v1Hex": "#EDE8F8", "desc": "연보라 안개빛"},
    {"role_ko": "지면 풀 (Grass)", "label": "GRASS", "hex": "#9CD4B5", "v1Hex": "#B5D9C4", "desc": "파스텔 민트 풀 (+22.7% 채도)"},
    {"role_ko": "흙길 (Path)", "label": "PATH", "hex": "#EDC9A3", "v1Hex": "#EBD3B9", "desc": "따뜻한 모래 살구 (+21.0% 채도)"},
    {"role_ko": "건물 벽 (Wall)", "label": "WALL", "hex": "#FFF8EC", "v1Hex": "#FFF8EC", "desc": "따뜻한 크림"},
    {"role_ko": "지붕 (Roof)", "label": "ROOF", "hex": "#EBA698", "v1Hex": "#E7B6AB", "desc": "복숭아 테라코타 (+21.4% 채도)"},
    {"role_ko": "나뭇잎 (Leaves)", "label": "LEAVES", "hex": "#7EC4A6", "v1Hex": "#98C9B5", "desc": "세이지 민트 수관 (+19.2% 채도)"},
    {"role_ko": "물 (Water)", "label": "WATER", "hex": "#94D2CB", "v1Hex": "#A9D8D3", "desc": "맑은 아쿠아 민트"},
    {"role_ko": "빛 (Light)", "label": "LIGHT", "hex": "#FFE08A", "v1Hex": "#FFE8A3", "desc": "은은한 별빛 앰버"},
]

CHARACTER_REP_HEX = "#FF7A59"
CHARACTER_HEAD_HEX = "#FFF8EC"
CHARACTER_EYE_HEX = "#3B2A22"


def srgb_to_linear(c: float) -> float:
    if c <= 0.04045:
        return c / 12.92
    return ((c + 0.055) / 1.055) ** 2.4


def linear_to_srgb(c: float) -> float:
    c = max(0.0, min(1.0, c))
    if c <= 0.0031308:
        return c * 12.92
    return 1.055 * (c ** (1.0 / 2.4)) - 0.055


def hex_to_linear_rgba(hex_str: str, tint: float = 1.0):
    h = hex_str.lstrip("#")
    r = int(h[0:2], 16) / 255.0
    g = int(h[2:4], 16) / 255.0
    b = int(h[4:6], 16) / 255.0
    rl = max(0.0, min(1.0, srgb_to_linear(r) * tint))
    gl = max(0.0, min(1.0, srgb_to_linear(g) * tint))
    bl = max(0.0, min(1.0, srgb_to_linear(b) * tint))
    return (rl, gl, bl, 1.0)


def hex_to_srgb_255(hex_str: str):
    h = hex_str.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))


# -----------------------------------------------------------------------------
# Asset Specifications (§3 Contract)
# -----------------------------------------------------------------------------
ASSET_SPECS = {
    "entrance-house": {
        "dims": (1.40, 1.20, 1.40),
        "max_tri": 4000,
        "max_kib": 180,
        "collision": [{"type": "box", "x": 0.0, "z": 0.0, "halfX": 0.65, "halfZ": 0.55}],
        "concept_sheet": "buildings-part1.png",
    },
    "plaza-hall": {
        "dims": (1.80, 1.50, 1.60),
        "max_tri": 5000,
        "max_kib": 180,
        "collision": [{"type": "box", "x": 0.0, "z": 0.0, "halfX": 0.85, "halfZ": 0.70}],
        "concept_sheet": "buildings-part1.png",
    },
    "bakery": {
        "dims": (1.60, 1.40, 1.50),
        "max_tri": 5000,
        "max_kib": 180,
        "collision": [{"type": "box", "x": 0.0, "z": 0.0, "halfX": 0.75, "halfZ": 0.65}],
        "concept_sheet": "buildings-part1.png",
    },
    "library": {
        "dims": (1.80, 1.50, 1.80),
        "max_tri": 5000,
        "max_kib": 180,
        "collision": [{"type": "box", "x": 0.0, "z": 0.0, "halfX": 0.85, "halfZ": 0.70}],
        "concept_sheet": "buildings-part2.png",
    },
    "smithy": {
        "dims": (1.80, 1.40, 1.50),
        "max_tri": 5000,
        "max_kib": 180,
        "collision": [{"type": "box", "x": 0.0, "z": 0.0, "halfX": 0.85, "halfZ": 0.65}],
        "concept_sheet": "buildings-part2.png",
    },
    "lake-pavilion": {
        "dims": (1.60, 1.40, 1.40),
        "max_tri": 4000,
        "max_kib": 180,
        "collision": [{"type": "box", "x": 0.0, "z": 0.0, "halfX": 0.75, "halfZ": 0.65}],
        "concept_sheet": "buildings-part2.png",
    },
    "tree-round": {
        "dims": (1.02, 1.02, 1.50),
        "max_tri": 1200,
        "max_kib": 60,
        "collision": [{"type": "circle", "x": 0.0, "z": 0.0, "radius": 0.16}],
        "concept_sheet": "nature-foliage.png",
    },
    "tree-layered": {
        "dims": (1.10, 1.10, 1.80),
        "max_tri": 1200,
        "max_kib": 60,
        "collision": [{"type": "circle", "x": 0.0, "z": 0.0, "radius": 0.20}],
        "concept_sheet": "nature-foliage.png",
    },
    "tree-slender": {
        "dims": (0.70, 0.70, 1.60),
        "max_tri": 1200,
        "max_kib": 60,
        "collision": [{"type": "circle", "x": 0.0, "z": 0.0, "radius": 0.16}],
        "concept_sheet": "nature-foliage.png",
    },
    "tree-young": {
        "dims": (0.66, 0.66, 1.20),
        "max_tri": 1200,
        "max_kib": 60,
        "collision": [{"type": "circle", "x": 0.0, "z": 0.0, "radius": 0.12}],
        "concept_sheet": "nature-foliage.png",
    },
    "bush": {
        "dims": (0.60, 0.50, 0.40),
        "max_tri": 500,
        "max_kib": 30,
        "collision": [{"type": "circle", "x": 0.0, "z": 0.0, "radius": 0.22}],
        "concept_sheet": "nature-foliage.png",
    },
    "flower-bed": {
        "dims": (0.70, 0.50, 0.25),
        "max_tri": 600,
        "max_kib": 35,
        "collision": [],
        "concept_sheet": "nature-foliage.png",
    },
    "grass-tuft": {
        "dims": (0.22, 0.20, 0.18),
        "max_tri": 160,
        "max_kib": 15,
        "collision": [],
        "concept_sheet": "nature-foliage.png",
    },
    "mushroom": {
        "dims": (0.24, 0.22, 0.20),
        "max_tri": 160,
        "max_kib": 15,
        "collision": [],
        "concept_sheet": "nature-foliage.png",
    },
    "pebbles": {
        "dims": (0.26, 0.24, 0.06),
        "max_tri": 160,
        "max_kib": 15,
        "collision": [],
        "concept_sheet": "nature-foliage.png",
    },
    "fence": {
        "dims": (1.00, 0.12, 0.45),
        "max_tri": 400,
        "max_kib": 25,
        "collision": [{"type": "box", "x": 0.0, "z": 0.0, "halfX": 0.50, "halfZ": 0.06}],
        "concept_sheet": "landmarks-props.png",
    },
    "rock-small": {
        "dims": (0.40, 0.36, 0.28),
        "max_tri": 300,
        "max_kib": 20,
        "collision": [{"type": "circle", "x": 0.0, "z": 0.0, "radius": 0.18}],
        "concept_sheet": "nature-foliage.png",
    },
    "rock-large": {
        "dims": (0.80, 0.72, 0.52),
        "max_tri": 600,
        "max_kib": 35,
        "collision": [{"type": "circle", "x": 0.0, "z": 0.0, "radius": 0.36}],
        "concept_sheet": "nature-foliage.png",
    },
    "streetlight": {
        "dims": (0.34, 0.22, 1.00),
        "max_tri": 650,
        "max_kib": 40,
        "collision": [{"type": "circle", "x": 0.0, "z": 0.0, "radius": 0.10}],
        "concept_sheet": "landmarks-props.png",
    },
    "bench": {
        "dims": (0.80, 0.35, 0.45),
        "max_tri": 800,
        "max_kib": 45,
        "collision": [{"type": "box", "x": 0.0, "z": 0.0, "halfX": 0.40, "halfZ": 0.18}],
        "concept_sheet": "landmarks-props.png",
    },
    "well": {
        "dims": (0.80, 0.80, 0.80),
        "max_tri": 1500,
        "max_kib": 70,
        "collision": [{"type": "circle", "x": 0.0, "z": 0.0, "radius": 0.38}],
        "concept_sheet": "landmarks-props.png",
    },
    "festival-stage": {
        "dims": (1.80, 1.20, 1.00),
        "max_tri": 2500,
        "max_kib": 100,
        "collision": [{"type": "box", "x": 0.0, "z": 0.0, "halfX": 0.90, "halfZ": 0.60}],
        "concept_sheet": "landmarks-props.png",
    },
    "memory-gate": {
        "dims": (1.40, 0.50, 1.60),
        "max_tri": 2500,
        "max_kib": 100,
        "collision": [
            {"type": "box", "x": -0.55, "z": 0.0, "halfX": 0.15, "halfZ": 0.25},
            {"type": "box", "x": 0.55, "z": 0.0, "halfX": 0.15, "halfZ": 0.25},
        ],
        "concept_sheet": "landmarks-props.png",
    },
    "bridge": {
        "dims": (1.00, 2.00, 0.35),
        "max_tri": 1800,
        "max_kib": 80,
        "collision": [
            {"type": "box", "x": -0.48, "z": 0.0, "halfX": 0.05, "halfZ": 1.00},
            {"type": "box", "x": 0.48, "z": 0.0, "halfX": 0.05, "halfZ": 1.00},
        ],
        "concept_sheet": "landmarks-props.png",
    },
    "water-reed": {
        "dims": (0.26, 0.24, 0.35),
        "max_tri": 500,
        "max_kib": 30,
        "collision": [],
        "concept_sheet": "nature-foliage.png",
    },
    "water-flower": {
        "dims": (0.28, 0.26, 0.12),
        "max_tri": 500,
        "max_kib": 30,
        "collision": [],
        "concept_sheet": "nature-foliage.png",
    },
    "shore-post": {
        "dims": (0.24, 0.24, 0.50),
        "max_tri": 500,
        "max_kib": 30,
        "collision": [{"type": "circle", "x": 0.0, "z": 0.0, "radius": 0.08}],
        "concept_sheet": "nature-foliage.png",
    },
    "bread-crate": {
        "dims": (0.36, 0.28, 0.26),
        "max_tri": 700,
        "max_kib": 40,
        "collision": [{"type": "box", "x": 0.0, "z": 0.0, "halfX": 0.18, "halfZ": 0.14}],
        "concept_sheet": "life-props.png",
    },
    "book-stack": {
        "dims": (0.36, 0.28, 0.30),
        "max_tri": 700,
        "max_kib": 40,
        "collision": [{"type": "box", "x": 0.0, "z": 0.0, "halfX": 0.18, "halfZ": 0.14}],
        "concept_sheet": "life-props.png",
    },
    "tool-rack": {
        "dims": (0.56, 0.32, 0.55),
        "max_tri": 700,
        "max_kib": 40,
        "collision": [{"type": "box", "x": 0.0, "z": 0.0, "halfX": 0.28, "halfZ": 0.16}],
        "concept_sheet": "life-props.png",
    },
    "barrel": {
        "dims": (0.30, 0.30, 0.42),
        "max_tri": 700,
        "max_kib": 40,
        "collision": [{"type": "circle", "x": 0.0, "z": 0.0, "radius": 0.15}],
        "concept_sheet": "life-props.png",
    },
    "log": {
        "dims": (0.60, 0.20, 0.22),
        "max_tri": 700,
        "max_kib": 40,
        "collision": [{"type": "box", "x": 0.0, "z": 0.0, "halfX": 0.30, "halfZ": 0.10}],
        "concept_sheet": "life-props.png",
    },
    "signboard": {
        "dims": (0.48, 0.22, 0.90),
        "max_tri": 600,
        "max_kib": 35,
        "collision": [{"type": "box", "x": 0.0, "z": 0.0, "halfX": 0.22, "halfZ": 0.10}],
        "concept_sheet": "landmarks-props.png",
    },
}


# -----------------------------------------------------------------------------
# Concept Image Import & Conversion
# -----------------------------------------------------------------------------
def sync_concept_images():
    os.makedirs(CONCEPTS_ENV_DIR, exist_ok=True)
    saved = []
    for target_name, src_path in CONCEPT_SOURCES.items():
        if not os.path.exists(src_path):
            print(f"[WARN] Concept source missing: {src_path}")
            continue
        dst_path = os.path.join(CONCEPTS_ENV_DIR, target_name)
        img = bpy.data.images.load(src_path, check_existing=True)
        w, h = img.size[0], img.size[1]
        if w > 1536 or h > 1536:
            scale = 1536.0 / max(w, h)
            img.scale(int(round(w * scale)), int(round(h * scale)))
        img.file_format = 'PNG'
        img.filepath_raw = dst_path
        img.save()
        saved.append(dst_path)
        bpy.data.images.remove(img)
    print(f"[INFO] Synced {len(saved)} concept sheets to {CONCEPTS_ENV_DIR}")


# -----------------------------------------------------------------------------
# Shared Material Creation (Opaque PBR reading COLOR_0)
# -----------------------------------------------------------------------------
def get_or_create_diorama_material(name="AbraxasEnvMat", roughness=0.85):
    mat = bpy.data.materials.get(name)
    if mat is not None:
        return mat
    mat = bpy.data.materials.new(name=name)
    mat.use_backface_culling = True
    nt = mat.node_tree
    nt.nodes.clear()

    out_node = nt.nodes.new("ShaderNodeOutputMaterial")
    out_node.location = (300, 0)

    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (0, 0)
    bsdf.inputs["Metallic"].default_value = 0.0
    bsdf.inputs["Roughness"].default_value = roughness
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.25

    vcol = nt.nodes.new("ShaderNodeVertexColor")
    vcol.location = (-250, 0)
    vcol.layer_name = "COLOR_0"

    nt.links.new(vcol.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(bsdf.outputs["BSDF"], out_node.inputs["Surface"])
    return mat


# -----------------------------------------------------------------------------
# Low-Poly Part Builder Helpers (BMesh + Bevel Modifier Evaluation)
# -----------------------------------------------------------------------------
class PartBuilder:
    def __init__(self):
        self.parts = []

    def _finalize_part_mesh(self, bm, color_hex, bevel_width=0.015, bevel_segments=1, smooth=False, shade_gradient=0.10):
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        temp_mesh = bpy.data.meshes.new("_temp_part")
        bm.to_mesh(temp_mesh)
        bm.free()

        temp_obj = bpy.data.objects.new("_temp_part_obj", temp_mesh)
        bpy.context.collection.objects.link(temp_obj)

        if bevel_width > 0.0 and bevel_segments > 0:
            mod = temp_obj.modifiers.new("Bevel", 'BEVEL')
            mod.width = bevel_width
            mod.segments = bevel_segments
            mod.limit_method = 'ANGLE'
            mod.angle_limit = math.radians(32.0)
            if hasattr(mod, "harden_normals"):
                mod.harden_normals = False

        depsgraph = bpy.context.evaluated_depsgraph_get()
        eval_obj = temp_obj.evaluated_get(depsgraph)
        final_mesh = bpy.data.meshes.new_from_object(eval_obj)

        bpy.context.collection.objects.unlink(temp_obj)
        bpy.data.objects.remove(temp_obj)
        bpy.data.meshes.remove(temp_mesh)

        for poly in final_mesh.polygons:
            poly.use_smooth = smooth

        self.parts.append((final_mesh, color_hex))

    def add_box(self, size, center, color_hex, rot_euler=(0.0, 0.0, 0.0), bevel=0.015, segments=1, smooth=False, taper_top=(1.0, 1.0)):
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1.0)
        sx, sy, sz = size
        for v in bm.verts:
            tx = taper_top[0] if v.co.z > 0 else 1.0
            ty = taper_top[1] if v.co.z > 0 else 1.0
            v.co.x *= sx * tx
            v.co.y *= sy * ty
            v.co.z *= sz
        if any(abs(a) > 1e-5 for a in rot_euler):
            rot_mat = Euler(rot_euler, 'XYZ').to_matrix().to_4x4()
            bmesh.ops.transform(bm, matrix=rot_mat, verts=bm.verts)
        bmesh.ops.translate(bm, vec=Vector(center), verts=bm.verts)
        self._finalize_part_mesh(bm, color_hex, bevel_width=bevel, bevel_segments=segments, smooth=smooth)

    def add_prism_roof(self, width, depth, height, center_bottom, color_hex, ridge_scale=0.92, bevel=0.02, segments=1, axis='Y'):
        bm = bmesh.new()
        hw, hd = width * 0.5, depth * 0.5
        if axis == 'Y':
            v0 = bm.verts.new((-hw, -hd, 0.0))
            v1 = bm.verts.new((hw, -hd, 0.0))
            v2 = bm.verts.new((hw, hd, 0.0))
            v3 = bm.verts.new((-hw, hd, 0.0))
            v4 = bm.verts.new((0.0, -hd * ridge_scale, height))
            v5 = bm.verts.new((0.0, hd * ridge_scale, height))
            bm.faces.new((v0, v3, v2, v1))
            bm.faces.new((v0, v1, v4))
            bm.faces.new((v2, v3, v5))
            bm.faces.new((v1, v2, v5, v4))
            bm.faces.new((v3, v0, v4, v5))
        else:
            v0 = bm.verts.new((-hw, -hd, 0.0))
            v1 = bm.verts.new((hw, -hd, 0.0))
            v2 = bm.verts.new((hw, hd, 0.0))
            v3 = bm.verts.new((-hw, hd, 0.0))
            v4 = bm.verts.new((-hw * ridge_scale, 0.0, height))
            v5 = bm.verts.new((hw * ridge_scale, 0.0, height))
            bm.faces.new((v0, v3, v2, v1))
            bm.faces.new((v0, v1, v5, v4))
            bm.faces.new((v2, v3, v4, v5))
            bm.faces.new((v1, v2, v5))
            bm.faces.new((v3, v0, v4))
        bmesh.ops.translate(bm, vec=Vector(center_bottom), verts=bm.verts)
        self._finalize_part_mesh(bm, color_hex, bevel_width=bevel, bevel_segments=segments, smooth=False)

    def add_cylinder(self, radius_bottom, radius_top, depth, center, color_hex, vertices=12, rot_euler=(0.0, 0.0, 0.0), bevel=0.012, segments=1, smooth=True, scale_xy=(1.0, 1.0)):
        bm = bmesh.new()
        bmesh.ops.create_cone(
            bm,
            cap_ends=True,
            cap_tris=False,
            segments=vertices,
            radius1=radius_bottom,
            radius2=radius_top,
            depth=depth,
        )
        for v in bm.verts:
            v.co.x *= scale_xy[0]
            v.co.y *= scale_xy[1]
        if any(abs(a) > 1e-5 for a in rot_euler):
            rot_mat = Euler(rot_euler, 'XYZ').to_matrix().to_4x4()
            bmesh.ops.transform(bm, matrix=rot_mat, verts=bm.verts)
        bmesh.ops.translate(bm, vec=Vector(center), verts=bm.verts)
        self._finalize_part_mesh(bm, color_hex, bevel_width=bevel, bevel_segments=segments, smooth=smooth)

    def add_sphere(self, radius, center, color_hex, subdivisions=2, scale=(1.0, 1.0, 1.0), rot_euler=(0.0, 0.0, 0.0), smooth=True, bevel=0.0):
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=subdivisions, radius=radius)
        for v in bm.verts:
            v.co.x *= scale[0]
            v.co.y *= scale[1]
            v.co.z *= scale[2]
        if any(abs(a) > 1e-5 for a in rot_euler):
            rot_mat = Euler(rot_euler, 'XYZ').to_matrix().to_4x4()
            bmesh.ops.transform(bm, matrix=rot_mat, verts=bm.verts)
        bmesh.ops.translate(bm, vec=Vector(center), verts=bm.verts)
        self._finalize_part_mesh(bm, color_hex, bevel_width=bevel, bevel_segments=1 if bevel > 0 else 0, smooth=smooth, shade_gradient=0.16)

    def add_loft(self, rings, color_hex):
        # Faceted closed solid through consecutive vertex rings of equal count; first and last rings are capped.
        bm = bmesh.new()
        loops = [[bm.verts.new(point) for point in ring] for ring in rings]
        count = len(loops[0])
        for lower, upper in zip(loops, loops[1:]):
            for i in range(count):
                j = (i + 1) % count
                bm.faces.new((lower[i], lower[j], upper[j], upper[i]))
        bm.faces.new(loops[0])
        bm.faces.new(loops[-1])
        self._finalize_part_mesh(bm, color_hex, bevel_width=0.0, bevel_segments=0, smooth=False)

    def add_ring(self, radius, width, thickness, center, color_hex, vertices=12, rot_euler=(0.0, 0.0, 0.0), scale_xy=(1.0, 1.0)):
        # Square-section hoop lying in XY before rotation.
        bm = bmesh.new()
        loops = []
        for i in range(vertices):
            c = math.cos(i * math.tau / vertices) * scale_xy[0]
            s = math.sin(i * math.tau / vertices) * scale_xy[1]
            outer, inner, half = radius + width * 0.5, radius - width * 0.5, thickness * 0.5
            loops.append([bm.verts.new(p) for p in ((c * outer, s * outer, -half), (c * outer, s * outer, half), (c * inner, s * inner, half), (c * inner, s * inner, -half))])
        for i in range(vertices):
            lower, upper = loops[i], loops[(i + 1) % vertices]
            for k in range(4):
                bm.faces.new((lower[k], lower[(k + 1) % 4], upper[(k + 1) % 4], upper[k]))
        if any(abs(a) > 1e-5 for a in rot_euler):
            bmesh.ops.transform(bm, matrix=Euler(rot_euler, 'XYZ').to_matrix().to_4x4(), verts=bm.verts)
        bmesh.ops.translate(bm, vec=Vector(center), verts=bm.verts)
        self._finalize_part_mesh(bm, color_hex, bevel_width=0.0, bevel_segments=0, smooth=False)

    def add_foliage(self, radius, center, color_hex, scale=(1.0, 1.0, 1.0), seed=1, detail=2):
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=detail, radius=radius)
        for i, v in enumerate(bm.verts):
            n = 1.0 + 0.12 * math.sin(i * 4.7 + seed * 8.3)
            v.co.x *= scale[0] * n
            v.co.y *= scale[1] * n
            v.co.z *= scale[2] * n
        bmesh.ops.translate(bm, vec=Vector(center), verts=bm.verts)
        self._finalize_part_mesh(bm, color_hex, bevel_width=0, bevel_segments=0, smooth=False)

    def add_rock_poly(self, radius, center, color_hex, scale=(1.0, 1.0, 0.8), seed=1, bevel=0.015):
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=1, radius=radius)
        for i, v in enumerate(bm.verts):
            n = math.sin(seed * 17.3 + i * 4.7) * 0.14 + math.cos(seed * 9.1 + i * 2.3) * 0.08
            v.co.x *= scale[0] * (1.0 + n)
            v.co.y *= scale[1] * (1.0 - n * 0.6)
            if v.co.z < -radius * 0.25:
                v.co.z = -radius * 0.35 * scale[2]
            else:
                v.co.z *= scale[2] * (1.0 + n * 0.5)
        bmesh.ops.translate(bm, vec=Vector(center), verts=bm.verts)
        self._finalize_part_mesh(bm, color_hex, bevel_width=bevel, bevel_segments=1, smooth=False, shade_gradient=0.15)

    def build_combined_object(self, key: str, target_dims, lock_x_bounds=False, z_ground_offset=0.0):
        bm = bmesh.new()
        pal_layer = bm.faces.layers.int.new("pal_idx")
        palette_list = []

        for part_mesh, color_hex in self.parts:
            pal_idx = len(palette_list)
            palette_list.append(color_hex)

            part_bm = bmesh.new()
            part_bm.from_mesh(part_mesh)

            vert_map = {}
            for v in part_bm.verts:
                vert_map[v.index] = bm.verts.new(v.co)
            bm.verts.ensure_lookup_table()

            for f in part_bm.faces:
                try:
                    new_f = bm.faces.new([vert_map[v.index] for v in f.verts])
                    new_f.smooth = f.smooth
                    new_f[pal_layer] = pal_idx
                except ValueError:
                    pass
            part_bm.free()
            bpy.data.meshes.remove(part_mesh)
        self.parts.clear()

        bmesh.ops.triangulate(bm, faces=bm.faces)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

        xs = [v.co.x for v in bm.verts]
        ys = [v.co.y for v in bm.verts]
        zs = [v.co.z for v in bm.verts]
        min_x, max_x = min(xs), max(xs)
        min_y, max_y = min(ys), max(ys)
        min_z, max_z = min(zs), max(zs)

        cur_w = max(1e-4, max_x - min_x)
        cur_d = max(1e-4, max_y - min_y)
        cur_h = max(1e-4, max_z - min_z)

        tw, td, th = target_dims
        cx = (min_x + max_x) * 0.5
        cy = (min_y + max_y) * 0.5

        sx = 1.0 if lock_x_bounds else (tw / cur_w)
        sy = td / cur_d
        sz = th / cur_h

        for v in bm.verts:
            if not lock_x_bounds:
                v.co.x = (v.co.x - cx) * sx
            v.co.y = (v.co.y - cy) * sy
            v.co.z = (v.co.z - min_z) * sz + z_ground_offset

        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        face_part_indices = [f[pal_layer] for f in bm.faces]
        bm.faces.layers.int.remove(pal_layer)

        mesh = bpy.data.meshes.new(key)
        bm.to_mesh(mesh)
        bm.free()

        part_min_z = {}
        part_max_z = {}
        for poly in mesh.polygons:
            p_idx = face_part_indices[poly.index]
            for v_idx in poly.vertices:
                vz = mesh.vertices[v_idx].co.z
                if p_idx not in part_min_z or vz < part_min_z[p_idx]:
                    part_min_z[p_idx] = vz
                if p_idx not in part_max_z or vz > part_max_z[p_idx]:
                    part_max_z[p_idx] = vz

        col_attr = mesh.color_attributes.new(name="COLOR_0", type='FLOAT_COLOR', domain='CORNER')
        mesh.color_attributes.active_color = col_attr
        mesh.color_attributes.render_color_index = 0

        for poly in mesh.polygons:
            p_idx = face_part_indices[poly.index]
            color_hex = palette_list[p_idx]
            base_r, base_g, base_b, _ = hex_to_linear_rgba(color_hex, 1.0)
            normal_ao = 0.88 + 0.12 * max(0.0, min(1.0, poly.normal.z + 1.0))
            p_min = part_min_z[p_idx]
            p_span = max(1e-4, part_max_z[p_idx] - p_min)
            for loop_idx in poly.loop_indices:
                v_idx = mesh.loops[loop_idx].vertex_index
                vz = mesh.vertices[v_idx].co.z
                t_part_z = max(0.0, min(1.0, (vz - p_min) / p_span))
                part_ao = 0.85 + 0.15 * min(1.0, t_part_z / 0.45)
                ao = max(0.78, min(1.0, part_ao * normal_ao))
                col_attr.data[loop_idx].color = (
                    base_r * ao,
                    base_g * ao,
                    base_b * ao,
                    1.0,
                )

        mesh.materials.append(get_or_create_diorama_material("AbraxasEnvMat", roughness=0.85))

        obj = bpy.data.objects.new(key, mesh)
        bpy.context.collection.objects.link(obj)
        obj["used_palette_colors"] = sorted(list(set(palette_list)))
        return obj


# -----------------------------------------------------------------------------
# Procedural Asset Constructors (Astral Sanctum kit)
# -----------------------------------------------------------------------------
STONE_TONES = (PALETTE["stone"], PALETTE["stone_light"], PALETTE["stone_dark"], PALETTE["stone_light"])
PEARL_TONES = (PALETTE["cream"], PALETTE["cream_warm"], PALETTE["cream_shadow"], PALETTE["cream_warm"], PALETTE["cream"])
MOON_TONES = (PALETTE["wood"], PALETTE["wood_light"], PALETTE["wood_dark"], PALETTE["wood"], PALETTE["wood_light"])
TEAL_TONES = (PALETTE["teal_dark"], PALETTE["teal_muted"], PALETTE["teal"], PALETTE["teal_muted"], PALETTE["teal_dark"])
AMBER_TONES = (PALETTE["amber_dark"], PALETTE["amber"], PALETTE["amber_light"], PALETTE["amber_cloud"])


def box(pb: PartBuilder, size, center, tone, rot=(0.0, 0.0, 0.0), taper=(1.0, 1.0)):
    pb.add_box(size, center, tone, rot_euler=rot, bevel=0.0, taper_top=taper)


def cyl(pb: PartBuilder, radius_bottom, radius_top, depth, center, tone, n=6, rot=(0.0, 0.0, 0.0), sxy=(1.0, 1.0)):
    pb.add_cylinder(radius_bottom, radius_top, depth, center, tone, vertices=n, rot_euler=rot, bevel=0.0, smooth=False, scale_xy=sxy)


def orb(pb: PartBuilder, radius, center, tone, scale=(1.0, 1.0, 1.0)):
    pb.add_sphere(radius, center, tone, subdivisions=1, scale=scale, smooth=False)


def ring_points(cx, cy, z, rx, ry, n, phase=0.0):
    return [(cx + math.cos(phase + i * math.tau / n) * rx, cy + math.sin(phase + i * math.tau / n) * ry, z) for i in range(n)]


def rect_points(cx, cy, z, hx, hy):
    return [(cx - hx, cy - hy, z), (cx + hx, cy - hy, z), (cx + hx, cy + hy, z), (cx - hx, cy + hy, z)]


def gem(pb: PartBuilder, radius, height, center, tone, n=4, phase=0.0):
    # Bipyramid crystal: the star, bud and lamp shape of the sanctum.
    x, y, z = center
    tip = radius * 0.06
    pb.add_loft([ring_points(x, y, z - height * 0.5, tip, tip, n, phase), ring_points(x, y, z, radius, radius, n, phase), ring_points(x, y, z + height * 0.5, tip, tip, n, phase)], tone)


def shard(pb: PartBuilder, base, radius, height, tone, tip=None, lean=(0.0, 0.0), n=5, phase=0.0, sink=0.02):
    # Upright crystal: a faceted prism whose top third closes to a point, leaning about its foot.
    # The point can take a paler tone so each crystal reads as lit from inside without an emissive material.
    origin = Vector(base)
    turn = Euler((lean[0], lean[1], 0.0), 'XYZ').to_matrix()

    def ring(r, z):
        return [tuple(origin + turn @ Vector((math.cos(phase + i * math.tau / n) * r, math.sin(phase + i * math.tau / n) * r, z))) for i in range(n)]

    foot, shoulder, point = ring(radius * 0.86, -sink), ring(radius, height * 0.64), ring(radius * 0.05, height)
    pb.add_loft([foot, shoulder], tone)
    pb.add_loft([shoulder, point], tip or tone)


def dome(pb: PartBuilder, base, rx, ry, height, tones, n=8, levels=4, crown=0.12, phase=None):
    # Faceted egg vault closing to a small flat crown; a tuple of tones paints one band per level.
    x, y, z = base
    phase = math.pi / n if phase is None else phase
    limit = math.acos(crown)
    rings = []
    for level in range(levels + 1):
        a = limit * level / levels
        rings.append(ring_points(x, y, z + height * math.sin(a) / math.sin(limit), rx * math.cos(a), ry * math.cos(a), n, phase))
    if isinstance(tones, str):
        pb.add_loft(rings, tones)
        return
    for level in range(levels):
        pb.add_loft(rings[level:level + 2], tones[level % len(tones)])


def arc_band(pb: PartBuilder, center, radius, width, depth, a0, a1, tone, n=8, taper=False, squash=1.0, plane="XZ"):
    # Square-section arc standing in the XZ (or YZ) plane; taper thins both ends into a crescent.
    cx, cy, cz = center
    rings = []
    for i in range(n + 1):
        s = i / n
        a = a0 + (a1 - a0) * s
        w = width * (max(0.10, math.sin(math.pi * s) ** 0.7) if taper else 1.0)
        ring = []
        for r, d in ((radius + w * 0.5, -0.5), (radius + w * 0.5, 0.5), (radius - w * 0.5, 0.5), (radius - w * 0.5, -0.5)):
            u, v, t = math.cos(a) * r, math.sin(a) * r * squash, d * depth
            ring.append((cx + u, cy + t, cz + v) if plane == "XZ" else (cx + t, cy + u, cz + v))
        rings.append(ring)
    pb.add_loft(rings, tone)


def portal(pb: PartBuilder, foot, width, height, frame, glow, facing=(0, -1), border=0.045, depth=0.06):
    # Arched opening. foot is the arch foot on the wall plane, facing the outward wall normal.
    nx, ny = facing
    straight = height - width * 0.5
    rot = (0.0, math.pi * 0.5, 0.0) if nx else (math.pi * 0.5, 0.0, 0.0)
    for w, out, tone in ((width, 0.0, frame), (width - border * 2, 0.014, glow)):
        x, y = foot[0] + nx * out, foot[1] + ny * out
        box(pb, (depth, w, straight) if nx else (w, depth, straight), (x, y, foot[2] + straight * 0.5), tone)
        cyl(pb, w * 0.5, w * 0.5, depth, (x, y, foot[2] + straight), tone, n=8, rot=rot)


def vein(pb: PartBuilder, points, y, tone, thickness=0.018, proud=0.012):
    # Thin inlay along an (x, z) polyline on a wall facing along Y: gold cracks and constellation lines.
    for (x0, z0), (x1, z1) in zip(points, points[1:]):
        length = math.hypot(x1 - x0, z1 - z0)
        box(pb, (length + thickness * 0.6, proud, thickness), ((x0 + x1) * 0.5, y, (z0 + z1) * 0.5), tone, rot=(0.0, -math.atan2(z1 - z0, x1 - x0), 0.0))


def inlay(pb: PartBuilder, points, z, tone, thickness=0.022, proud=0.012):
    # The same on a floor or roof top, along an (x, y) polyline.
    for (x0, y0), (x1, y1) in zip(points, points[1:]):
        length = math.hypot(x1 - x0, y1 - y0)
        box(pb, (length + thickness * 0.6, thickness, proud), ((x0 + x1) * 0.5, (y0 + y1) * 0.5, z), tone, rot=(0.0, 0.0, math.atan2(y1 - y0, x1 - x0)))


def stud(pb: PartBuilder, center, size, tone):
    # Diamond star set proud of a wall facing along Y.
    box(pb, (size, 0.016, size), center, tone, rot=(0.0, math.pi * 0.25, 0.0))


def stone_plinth(pb: PartBuilder, width, depth, height, block=0.26, base_z=0.0, center_x=0.0, phase=0):
    # One proud row of uneven slate blocks around a dark core; the gaps between them read as joints.
    middle = base_z + height * 0.5
    box(pb, (width - 0.04, depth - 0.04, height), (center_x, 0.0, middle), PALETTE["stone_dark"])
    lengths = (1.0, 0.76, 1.2, 0.88)

    def pieces(span):
        position, index = -span * 0.5, phase
        while position < span * 0.5 - 0.02:
            length = min(block * lengths[index % 4], span * 0.5 - position)
            yield position + length * 0.5, length, index
            position += length
            index += 1

    for sign in (-1, 1):
        for x, length, index in pieces(width):
            box(pb, (length - 0.012, 0.05, height), (center_x + x, sign * (depth * 0.5 - 0.025), middle), STONE_TONES[index % 4])
        for y, length, index in pieces(depth - 0.1):
            box(pb, (0.05, length - 0.012, height), (center_x + sign * (width * 0.5 - 0.025), y, middle), STONE_TONES[(index + 1) % 4])


def column(pb: PartBuilder, x, y, base_z, height, radius=0.07, shaft=None, band=None):
    # Porcelain shaft on a slate foot under a gold capital.
    box(pb, (radius * 2.5, radius * 2.5, 0.05), (x, y, base_z + 0.025), PALETTE["stone"])
    cyl(pb, radius, radius * 0.86, height - 0.09, (x, y, base_z + 0.05 + (height - 0.09) * 0.5), shaft or PALETTE["cream"])
    if band:
        cyl(pb, radius * 1.12, radius * 1.12, 0.045, (x, y, base_z + height * 0.36), band)
    box(pb, (radius * 2.5, radius * 2.5, 0.04), (x, y, base_z + height - 0.02), PALETTE["shell_gold"])


def build_entrance_house(pb: PartBuilder):
    # Waking Shore lantern shrine: porcelain vault under a blue star lamp.
    stone_plinth(pb, 1.40, 1.20, 0.12)
    box(pb, (1.22, 1.02, 0.06), (0.0, 0.0, 0.15), PALETTE["stone_light"])
    box(pb, (1.04, 0.84, 0.58), (0.0, 0.0, 0.47), PALETTE["cream"])
    for sx in (-0.50, 0.50):
        for sy in (-0.40, 0.40):
            box(pb, (0.10, 0.10, 0.60), (sx, sy, 0.48), PALETTE["stone"])
            box(pb, (0.13, 0.13, 0.03), (sx, sy, 0.775), PALETTE["shell_gold"])
    box(pb, (1.20, 1.00, 0.07), (0.0, 0.0, 0.815), PALETTE["cream_shadow"])
    box(pb, (1.13, 0.93, 0.03), (0.0, 0.0, 0.865), PALETTE["shell_gold"])
    dome(pb, (0.0, 0.0, 0.88), 0.57, 0.47, 0.36, (PALETTE["cream_shadow"], PALETTE["cream_warm"], PALETTE["cream"], PALETTE["cream"]), crown=0.24)
    cyl(pb, 0.16, 0.13, 0.04, (0.0, 0.0, 1.255), PALETTE["bronze"], n=8)
    gem(pb, 0.115, 0.24, (0.0, 0.0, 1.39), PALETTE["star_blue"], phase=math.pi * 0.25)
    gem(pb, 0.05, 0.10, (0.0, 0.0, 1.39), PALETTE["star_blue_light"])
    pb.add_ring(0.125, 0.022, 0.022, (0.0, 0.0, 1.39), PALETTE["gold"], vertices=8)
    # Arched threshold with a star lamp glowing inside.
    portal(pb, (0.0, -0.42, 0.18), 0.36, 0.50, PALETTE["stone"], PALETTE["ink"])
    gem(pb, 0.05, 0.11, (0.0, -0.455, 0.46), PALETTE["star_blue_light"])
    vein(pb, [(0.28, 0.26), (0.35, 0.38), (0.30, 0.50), (0.38, 0.62)], -0.422, PALETTE["gold"])
    for sx in (-0.33, 0.33):
        cyl(pb, 0.03, 0.024, 0.30, (sx, -0.54, 0.33), PALETTE["stone_dark"])
        gem(pb, 0.05, 0.11, (sx, -0.54, 0.54), PALETTE["star_blue"])
        box(pb, (0.07, 0.07, 0.016), (sx, -0.54, 0.482), PALETTE["shell_gold"])
    for sx in (-1, 1):
        cyl(pb, 0.12, 0.12, 0.04, (sx * 0.52, 0.0, 0.50), PALETTE["stone"], n=8, rot=(0.0, math.pi * 0.5, 0.0))
        cyl(pb, 0.085, 0.085, 0.04, (sx * 0.535, 0.0, 0.50), PALETTE["star_blue_light"], n=8, rot=(0.0, math.pi * 0.5, 0.0))


def build_plaza_hall(pb: PartBuilder):
    # Starlight Court temple: indigo cella behind porcelain columns, under a constellation disc.
    stone_plinth(pb, 1.80, 1.50, 0.12)
    box(pb, (1.64, 1.34, 0.06), (0.0, 0.0, 0.15), PALETTE["stone_light"])
    box(pb, (1.22, 0.94, 0.72), (0.0, 0.04, 0.54), PALETTE["indigo"])
    for x in (-0.74, -0.36, 0.36, 0.74):
        column(pb, x, -0.58, 0.18, 0.72)
    for x in (-0.74, 0.74):
        column(pb, x, 0.0, 0.18, 0.72)
        column(pb, x, 0.58, 0.18, 0.72)
    box(pb, (1.72, 1.42, 0.09), (0.0, 0.0, 0.945), PALETTE["cream"])
    box(pb, (1.76, 1.46, 0.03), (0.0, 0.0, 1.005), PALETTE["shell_gold"])
    cyl(pb, 0.70, 0.66, 0.11, (0.0, 0.0, 1.075), PALETTE["cream_warm"], n=12, sxy=(1.0, 0.82))
    cyl(pb, 0.82, 0.78, 0.09, (0.0, 0.0, 1.175), PALETTE["indigo"], n=12, sxy=(1.0, 0.84))
    pb.add_ring(0.79, 0.06, 0.035, (0.0, 0.0, 1.225), PALETTE["shell_gold"], vertices=12, scale_xy=(1.0, 0.84))
    # Constellation drawn on the disc: gold lines between star gems.
    stars = [(-0.56, -0.16), (-0.30, 0.24), (-0.34, -0.36), (0.08, -0.42), (0.40, -0.20), (0.58, 0.14), (0.26, 0.38)]
    inlay(pb, stars, 1.222, PALETTE["gold"])
    for index, (x, y) in enumerate(stars):
        gem(pb, 0.055 if index % 2 else 0.04, 0.05, (x, y, 1.235), PALETTE["gold_light"], phase=index * 0.4)
    # Astrolabe at the hub.
    cyl(pb, 0.09, 0.07, 0.10, (0.0, 0.0, 1.27), PALETTE["bronze_dark"], n=6)
    orb(pb, 0.085, (0.0, 0.0, 1.41), PALETTE["gold_light"])
    pb.add_ring(0.165, 0.035, 0.03, (0.0, 0.0, 1.41), PALETTE["bronze_light"], vertices=10, rot_euler=(math.pi * 0.5, 0.0, 0.5))
    pb.add_ring(0.125, 0.03, 0.03, (0.0, 0.0, 1.41), PALETTE["gold"], vertices=10, rot_euler=(1.05, 0.5, 0.0))
    # Lit doorway and star studs on the cella front.
    portal(pb, (0.0, -0.43, 0.18), 0.40, 0.58, PALETTE["shell_gold"], PALETTE["gold_light"])
    for x, z in ((-0.42, 0.62), (-0.50, 0.38), (0.42, 0.62), (0.50, 0.38)):
        stud(pb, (x, -0.432, z), 0.06, PALETTE["gold"])
    for sy in (-0.24, 0.30):
        portal(pb, (0.61, sy, 0.34), 0.16, 0.34, PALETTE["stone_light"], PALETTE["violet"], facing=(1, 0), border=0.03)


def build_bakery(pb: PartBuilder):
    # Hearth of Warmth pavilion: an amber cloud-hearth dome under a crescent holding a dream seed.
    stone_plinth(pb, 1.60, 1.40, 0.12)
    turn = math.pi / 8
    pb.add_loft([ring_points(0.0, 0.0, 0.12, 0.66, 0.57, 8, turn), ring_points(0.0, 0.0, 0.68, 0.62, 0.535, 8, turn)], PALETTE["amber_cloud"])
    pb.add_loft([ring_points(0.0, 0.0, 0.12, 0.68, 0.59, 8, turn), ring_points(0.0, 0.0, 0.20, 0.68, 0.59, 8, turn)], PALETTE["bronze"])
    # Hearth mouth with flames, flanked by seed bowls.
    portal(pb, (0.0, -0.525, 0.14), 0.42, 0.46, PALETTE["bronze_dark"], PALETTE["amber_dark"])
    for x, height, tone in ((-0.085, 0.13, PALETTE["amber"]), (0.0, 0.20, PALETTE["amber_light"]), (0.085, 0.11, PALETTE["amber"]), (0.0, 0.10, PALETTE["gold_light"])):
        box(pb, (0.085, 0.04, height), (x, -0.575 if height != 0.10 else -0.59, 0.16 + height * 0.5), tone, taper=(0.25, 1.0))
    for sx in (-0.37, 0.37):
        cyl(pb, 0.065, 0.085, 0.06, (sx, -0.585, 0.15), PALETTE["cream_shadow"])
        orb(pb, 0.055, (sx, -0.585, 0.225), PALETTE["amber"], scale=(1.0, 1.0, 1.3))
    # Warm round windows on the two front diagonal walls.
    for sx in (-1, 1):
        cyl(pb, 0.115, 0.115, 0.04, (sx * 0.425, -0.37, 0.44), PALETTE["bronze"], n=8, rot=(math.pi * 0.5, 0.0, sx * math.pi * 0.25))
        cyl(pb, 0.08, 0.08, 0.04, (sx * 0.437, -0.382, 0.44), PALETTE["amber_light"], n=8, rot=(math.pi * 0.5, 0.0, sx * math.pi * 0.25))
    # Cloud bank the dome rises out of.
    pb.add_loft([ring_points(0.0, 0.0, 0.68, 0.70, 0.60, 8, turn), ring_points(0.0, 0.0, 0.74, 0.72, 0.62, 8, turn)], PALETTE["bronze_light"])
    for index in range(8):
        angle = index * math.tau / 8 + 0.2
        pb.add_foliage(0.16 + 0.025 * (index % 2), (math.cos(angle) * 0.60, math.sin(angle) * 0.51, 0.80), PALETTE["amber_cloud"] if index % 2 else PALETTE["cream"], scale=(1.0, 1.0, 0.66), seed=index + 1)
    dome(pb, (0.0, 0.0, 0.78), 0.54, 0.47, 0.44, AMBER_TONES, crown=0.16)
    cyl(pb, 0.085, 0.06, 0.07, (0.0, 0.0, 1.25), PALETTE["bronze"])
    arc_band(pb, (0.0, 0.0, 1.38), 0.12, 0.075, 0.06, math.radians(150), math.radians(390), PALETTE["gold"], n=8, taper=True)
    orb(pb, 0.05, (0.0, 0.0, 1.40), PALETTE["amber"], scale=(1.0, 1.0, 1.4))


def build_library(pb: PartBuilder):
    # Archive of Stars observatory: indigo and bronze dome over a porch of constellation tablets.
    stone_plinth(pb, 1.80, 1.50, 0.12)
    box(pb, (1.64, 1.34, 0.06), (0.0, 0.0, 0.15), PALETTE["stone_light"])
    box(pb, (1.50, 1.20, 0.66), (0.0, 0.0, 0.51), PALETTE["cream"])
    for sx in (-0.70, -0.32, 0.32, 0.70):
        box(pb, (0.10, 1.26, 0.66), (sx, 0.0, 0.51), PALETTE["stone"])
    # Tablets set as voussoirs around the door, each carrying one star.
    for index in range(7):
        angle = math.radians(12 + index * 26)
        x, z = math.cos(angle) * 0.315, 0.50 + math.sin(angle) * 0.315
        box(pb, (0.105, 0.06, 0.135), (x, -0.625, z), PALETTE["indigo"] if index % 2 else PALETTE["indigo_light"], rot=(0.0, math.pi * 0.5 - angle, 0.0))
        stud(pb, (x, -0.658, z), 0.04, PALETTE["gold_light"])
    portal(pb, (0.0, -0.61, 0.18), 0.40, 0.52, PALETTE["ink"], PALETTE["violet"])
    for x in (-0.51, 0.51):
        portal(pb, (x, -0.605, 0.34), 0.16, 0.36, PALETTE["stone_dark"], PALETTE["violet"], border=0.03)
    box(pb, (1.66, 1.36, 0.07), (0.0, 0.0, 0.875), PALETTE["cream_shadow"])
    box(pb, (1.58, 1.28, 0.03), (0.0, 0.0, 0.925), PALETTE["bronze"])
    cyl(pb, 0.66, 0.64, 0.13, (0.0, 0.0, 1.005), PALETTE["bronze_dark"], n=10, sxy=(1.0, 0.86))
    dome(pb, (0.0, 0.0, 1.07), 0.62, 0.535, 0.62, (PALETTE["ink"], PALETTE["indigo"], PALETTE["indigo"], PALETTE["indigo_light"]), n=10, crown=0.12)
    arc_band(pb, (0.0, 0.0, 1.07), 0.63, 0.04, 0.05, math.radians(6), math.radians(174), PALETTE["bronze_light"], n=8)
    arc_band(pb, (0.0, 0.0, 1.07), 0.545, 0.04, 0.05, math.radians(6), math.radians(174), PALETTE["bronze_light"], n=8, squash=0.63 / 0.545, plane="YZ")
    gem(pb, 0.05, 0.12, (0.0, 0.0, 1.74), PALETTE["gold"])
    # Telescope through the dome and stars on its front facets.
    cyl(pb, 0.05, 0.07, 0.40, (0.27, -0.24, 1.50), PALETTE["bronze"], n=6, rot=(0.62, 0.52, 0.0))
    for x, z in ((-0.30, 1.34), (-0.14, 1.52), (-0.40, 1.16)):
        y = -0.535 * math.sqrt(max(0.0, 1.0 - (x / 0.62) ** 2 - ((z - 1.07) / 0.62) ** 2)) - 0.01
        gem(pb, 0.035, 0.05, (x, y, z), PALETTE["gold_light"])
    # Side wall shelf of record stones.
    box(pb, (0.05, 0.58, 0.44), (0.76, 0.0, 0.48), PALETTE["stone_dark"])
    stones = (PALETTE["violet"], PALETTE["teal"], PALETTE["shell_gold"], PALETTE["coral"], PALETTE["cream_shadow"], PALETTE["teal_muted"], PALETTE["violet_muted"])
    for shelf, z in enumerate((0.36, 0.52, 0.68)):
        box(pb, (0.05, 0.50, 0.02), (0.775, 0.0, z - 0.07), PALETTE["stone_light"])
        for index in range(6):
            height = 0.08 + 0.02 * ((index * 3 + shelf) % 3)
            box(pb, (0.03, 0.07, height), (0.785, -0.20 + index * 0.08, z - 0.06 + height * 0.5), stones[(index * 2 + shelf * 3) % 7])


def build_smithy(pb: PartBuilder):
    # Anvil of Time forge: slate hall under a faceted verdigris roof, with a planetary clockwork over the open bay.
    stone_plinth(pb, 1.80, 1.40, 0.12, block=0.30)
    box(pb, (1.02, 1.14, 0.70), (-0.33, 0.0, 0.47), PALETTE["stone"])
    for course in range(3):
        stone_plinth(pb, 1.08, 1.20, 0.235, block=0.24, base_z=0.12 + course * 0.235, center_x=-0.33, phase=course * 2 + 1)
    box(pb, (1.14, 1.26, 0.06), (-0.33, 0.0, 0.855), PALETTE["bronze"])
    # Octagonal crown instead of a cabin hip roof: a verdigris drum, a lit clock lantern and a spire.
    turn = math.pi / 8
    pb.add_loft([ring_points(-0.33, 0.0, 0.885, 0.60, 0.66, 8, turn), ring_points(-0.33, 0.0, 0.96, 0.58, 0.64, 8, turn), ring_points(-0.33, 0.0, 1.10, 0.32, 0.36, 8, turn)], PALETTE["teal_dark"])
    cyl(pb, 0.34, 0.34, 0.035, (-0.33, 0.0, 1.115), PALETTE["bronze_light"], n=8, rot=(0.0, 0.0, turn), sxy=(1.0, 1.1))
    cyl(pb, 0.22, 0.22, 0.13, (-0.33, 0.0, 1.195), PALETTE["indigo"], n=8, rot=(0.0, 0.0, turn), sxy=(1.0, 1.1))
    for index in range(3):
        angle = -math.pi * 0.5 + (index - 1) * 0.62
        gem(pb, 0.03, 0.07, (-0.33 + math.cos(angle) * 0.215, math.sin(angle) * 0.235, 1.195), PALETTE["gold_light"])
    pb.add_loft([ring_points(-0.33, 0.0, 1.26, 0.25, 0.275, 8, turn), ring_points(-0.33, 0.0, 1.43, 0.02, 0.02, 8, turn)], PALETTE["teal_muted"])
    gem(pb, 0.045, 0.11, (-0.33, 0.0, 1.445), PALETTE["gold"])
    # Forge stack with a teal glow at its mouth.
    for course in range(3):
        box(pb, (0.28 - course * 0.012, 0.28 - course * 0.012, 0.15), (-0.66, 0.34, 0.96 + course * 0.15), STONE_TONES[course % 4])
    box(pb, (0.32, 0.32, 0.05), (-0.66, 0.34, 1.41), PALETTE["bronze_dark"])
    box(pb, (0.20, 0.20, 0.03), (-0.66, 0.34, 1.445), PALETTE["teal_light"])
    # Hearth arch with nebula flames.
    portal(pb, (-0.33, -0.615, 0.12), 0.50, 0.52, PALETTE["stone_light"], PALETTE["ink"])
    box(pb, (0.32, 0.05, 0.05), (-0.33, -0.665, 0.155), PALETTE["bronze_dark"])
    for x, y, height, tone in ((-0.41, -0.665, 0.11, PALETTE["violet"]), (-0.33, -0.665, 0.19, PALETTE["coral"]), (-0.25, -0.665, 0.12, PALETTE["teal"]), (-0.33, -0.685, 0.09, PALETTE["gold_light"])):
        box(pb, (0.075, 0.04, height), (x, y, 0.18 + height * 0.5), tone, taper=(0.25, 1.0))
    # Open forge court: a slate arch at the front instead of a lean-to shed, a low back wall, sky above the anvil.
    for sx in (0.27, 0.79):
        box(pb, (0.12, 0.12, 0.06), (sx, -0.56, 0.15), PALETTE["stone_dark"])
        box(pb, (0.09, 0.09, 0.40), (sx, -0.56, 0.38), PALETTE["stone"], taper=(0.8, 0.8))
        box(pb, (0.10, 0.10, 0.025), (sx, -0.56, 0.58), PALETTE["shell_gold"])
    arc_band(pb, (0.53, -0.56, 0.58), 0.26, 0.06, 0.08, math.radians(0), math.radians(180), PALETTE["bronze"], n=8)
    box(pb, (0.05, 0.05, 0.09), (0.52, -0.56, 0.885), PALETTE["bronze_dark"])
    box(pb, (0.60, 0.07, 0.22), (0.53, 0.58, 0.23), PALETTE["stone"])
    box(pb, (0.62, 0.08, 0.025), (0.53, 0.58, 0.35), PALETTE["shell_gold"])
    # Planetary clockwork: toothed bronze hoop, tilted gold orbit, teal planet, resting on the arch crown.
    pb.add_ring(0.27, 0.055, 0.045, (0.52, -0.56, 1.19), PALETTE["bronze_light"], vertices=12, rot_euler=(math.pi * 0.5, 0.0, 0.0))
    for tooth in range(8):
        angle = tooth * math.tau / 8 + 0.39
        box(pb, (0.06, 0.045, 0.06), (0.52 + math.cos(angle) * 0.31, -0.56, 1.19 + math.sin(angle) * 0.31), PALETTE["bronze"], rot=(0.0, -angle, 0.0))
    pb.add_ring(0.17, 0.035, 0.035, (0.52, -0.56, 1.19), PALETTE["gold"], vertices=10, rot_euler=(math.pi * 0.5, 0.0, 0.75))
    orb(pb, 0.075, (0.52, -0.56, 1.19), PALETTE["teal"])
    # Anvil on a slate stump and a quench bowl.
    cyl(pb, 0.10, 0.09, 0.14, (0.52, -0.12, 0.19), PALETTE["stone"])
    box(pb, (0.09, 0.08, 0.05), (0.52, -0.12, 0.285), PALETTE["bronze_dark"])
    box(pb, (0.24, 0.09, 0.05), (0.52, -0.12, 0.335), PALETTE["ink"])
    box(pb, (0.07, 0.05, 0.03), (0.665, -0.12, 0.34), PALETTE["ink"], rot=(0.0, 0.3, 0.0))
    cyl(pb, 0.10, 0.12, 0.12, (0.60, 0.30, 0.18), PALETTE["bronze"])
    cyl(pb, 0.095, 0.095, 0.012, (0.60, 0.30, 0.243), PALETTE["teal_light"])


def build_lake_pavilion(pb: PartBuilder):
    # Mirror Lake pavilion: porcelain deck and columns under a teal scale roof.
    box(pb, (1.52, 1.32, 0.10), (0.0, 0.0, 0.05), PALETTE["stone_dark"])
    for index in range(6):
        box(pb, (1.46 - (index % 2) * 0.03, 0.215, 0.05), (0.0, -0.55 + index * 0.22, 0.125), PEARL_TONES[(index * 3) % 5])
    cyl(pb, 0.24, 0.24, 0.014, (0.0, 0.0, 0.156), PALETTE["teal_light"], n=8)
    pb.add_ring(0.25, 0.04, 0.02, (0.0, 0.0, 0.158), PALETTE["shell_gold"], vertices=8)
    for sx in (-0.62, 0.62):
        for sy in (-0.52, 0.52):
            column(pb, sx, sy, 0.15, 0.76, shaft=PALETTE["cream"], band=PALETTE["teal_muted"])
    # Low rail; the front stays open as the entrance.
    box(pb, (1.24, 0.05, 0.05), (0.0, 0.52, 0.40), PALETTE["cream_shadow"])
    for sx in (-0.62, 0.62):
        box(pb, (0.05, 1.04, 0.05), (sx, 0.0, 0.40), PALETTE["cream_shadow"])
        box(pb, (0.36, 0.05, 0.05), (sx * 0.72, -0.52, 0.40), PALETTE["cream_shadow"])
        for index in range(5):
            box(pb, (0.03, 0.03, 0.20), (sx, -0.38 + index * 0.19, 0.28), PALETTE["teal_dark"])
    for index in range(6):
        box(pb, (0.03, 0.03, 0.20), (-0.50 + index * 0.20, 0.52, 0.28), PALETTE["teal_dark"])
    box(pb, (1.60, 1.40, 0.07), (0.0, 0.0, 0.945), PALETTE["cream_warm"])
    box(pb, (1.52, 1.32, 0.03), (0.0, 0.0, 0.995), PALETTE["shell_gold"])
    # Hipped roof: overlapping scales laid radially over two cones.
    cyl(pb, 0.96, 0.42, 0.26, (0.0, 0.0, 1.11), PALETTE["teal_dark"], n=8, rot=(0.0, 0.0, math.pi * 0.125), sxy=(1.0, 0.88))
    cyl(pb, 0.44, 0.06, 0.20, (0.0, 0.0, 1.31), PALETTE["teal_muted"], n=8, rot=(0.0, 0.0, math.pi * 0.125), sxy=(1.0, 0.88))
    scales = (PALETTE["teal_dark"], PALETTE["teal_muted"], PALETTE["teal"], PALETTE["teal_muted"], PALETTE["teal_light"])
    for ring, (radius, z, length, width, count, slope) in enumerate(((0.82, 1.062, 0.31, 0.27, 20, 0.449), (0.56, 1.188, 0.31, 0.26, 14, 0.449), (0.26, 1.318, 0.40, 0.16, 10, 0.484))):
        for index in range(count):
            angle = (index + ring * 0.5) * math.tau / count
            box(pb, (length, width, 0.024), (math.cos(angle) * radius, math.sin(angle) * radius * 0.88, z), scales[(index * 2 + ring) % 5], rot=(0.0, slope, angle))
    orb(pb, 0.065, (0.0, 0.0, 1.385), PALETTE["gold_light"])


# --- T031 sanctum flora helpers ---
def t031_wobble_ring(rx, ry, z, n, phase=0.0, wobble=0.0, seed=0.0):
    pts = []
    for i in range(n):
        a = phase + i * math.tau / n
        mod = 1.0 + wobble * (0.65 * math.cos(2.0 * a + seed) + 0.35 * math.sin(3.0 * a - seed * 0.7))
        pts.append(Vector((math.cos(a) * rx * mod, math.sin(a) * ry * mod, z)))
    return pts


def t031_trunk(pb: PartBuilder, spine, bands, n=7, phase=0.25, root_wobble=0.11):
    # Gently curved moonstone trunk with convex flared root buttresses at z=0.
    rings = []
    for idx, (cx, cy, z, r) in enumerate(spine):
        wob = root_wobble if idx == 0 else (root_wobble * 0.45 if idx == 1 else 0.03)
        ring = []
        for i in range(n):
            a = phase + i * math.tau / n
            mod = 1.0 + wob * math.cos(3.0 * a + 0.4)
            ring.append((cx + math.cos(a) * r * mod, cy + math.sin(a) * r * mod, z))
        rings.append(ring)
    for start_idx, end_idx, tone in bands:
        pb.add_loft(rings[start_idx:end_idx + 1], tone)


def t031_branch(pb: PartBuilder, start, end, r_start, r_end, tone, n=6):
    # Short faceted moonstone branch lofted cleanly from trunk spine into a canopy cluster.
    p0, p1 = Vector(start), Vector(end)
    axis = (p1 - p0).normalized()
    up = Vector((0.0, 0.0, 1.0)) if abs(axis.z) < 0.92 else Vector((1.0, 0.0, 0.0))
    u = axis.cross(up).normalized()
    v = axis.cross(u).normalized()
    rings = []
    for pt, rad in ((p0, r_start), (p1, r_end)):
        rings.append([tuple(pt + (u * math.cos(i * math.tau / n) + v * math.sin(i * math.tau / n)) * rad) for i in range(n)])
    pb.add_loft(rings, tone)


def t031_cushion_cluster(pb: PartBuilder, center, rx, ry, h_down, h_up, tones, n=7, phase=0.0, tilt=(0.0, 0.0), wobble=0.05, seed=0.0):
    # Rounded, billowy cushion lobe with half-step staggered ring phases so facets never form umbrella ribs.
    # The brightest top tone covers the upper half and wide rounded crown plateau (0.88 -> 0.56 -> 0.36).
    origin = Vector(center)
    rot = Euler((tilt[0], tilt[1], 0.0), 'XYZ').to_matrix()
    half_step = math.pi / n
    profile = (
        (0.74, -h_down, 0.0, wobble * 0.35),
        (1.00, 0.0, 0.0, wobble),
        (0.88, h_up * 0.45, half_step, wobble * 0.75),
        (0.56, h_up * 0.85, 0.0, wobble * 0.50),
        (0.36, h_up, half_step, wobble * 0.25),
    )
    rings = []
    for scale, z_local, ph_off, w_amp in profile:
        local_ring = t031_wobble_ring(rx * scale, ry * scale, z_local, n, phase + ph_off, w_amp, seed)
        rings.append([tuple(origin + rot @ p) for p in local_ring])
    pb.add_loft(rings[0:2], tones[0])
    pb.add_loft(rings[1:3], tones[1])
    pb.add_loft(rings[2:5], tones[2])


def t031_foliage_pad(pb: PartBuilder, center, rx, ry, h_down, h_up, tones, n=8, phase=0.0, tilt=(0.0, 0.0), wobble=0.15, seed=0.0):
    # Cloud-pruned bonsai foliage pad: irregular convex 6-8 sided cloud outline (+/-10-18% per vertex, 2-3 bold lobes),
    # plump cushioned thickness, staggered low mound (no flat saucer, no umbrella ribs), light only on small center cap.
    origin = Vector(center)
    rot = Euler((tilt[0], tilt[1], 0.0), 'XYZ').to_matrix()
    half_step = math.pi / n
    profile = (
        (0.74, -h_down, 0.0, wobble * 0.45),
        (1.00, 0.0, 0.0, wobble),
        (0.82, h_up * 0.56, half_step, wobble * 0.82),
        (0.48, h_up * 0.90, 0.0, wobble * 0.55),
        (0.28, h_up, half_step, wobble * 0.30),
    )

    def make_cloud_ring(sx, sy, z_local, ph, w_amp):
        raw = []
        for i in range(n):
            a = ph + i * math.tau / n
            mod = 1.0 + w_amp * (0.58 * math.cos(2.0 * a + seed) + 0.42 * math.sin(3.0 * a - seed * 1.3))
            raw.append((math.cos(a) * mod, math.sin(a) * mod))
        xs = [p[0] for p in raw]
        ys = [p[1] for p in raw]
        cx = (min(xs) + max(xs)) * 0.5
        cy = (min(ys) + max(ys)) * 0.5
        span = max(1e-4, max((max(xs) - min(xs)) * 0.5, (max(ys) - min(ys)) * 0.5))
        return [Vector(((x - cx) / span * sx, (y - cy) / span * sy, z_local)) for x, y in raw]

    rings = []
    for scale, z_local, ph_off, w_amp in profile:
        local_ring = make_cloud_ring(rx * scale, ry * scale, z_local, phase + ph_off, w_amp)
        rings.append([tuple(origin + rot @ p) for p in local_ring])
    pb.add_loft(rings[0:2], tones[0])
    pb.add_loft(rings[1:4], tones[1])
    pb.add_loft(rings[3:5], tones[2])


def t031_cypress_tuft(pb: PartBuilder, base, radius, height, azimuth, lean_rad, tones, n=7, phase=0.0, wobble=0.09):
    # Elongated teardrop foliage tuft (taller than wide, rounded underside, pointed tip, half-step staggered 7-gon rings).
    # Each tuft gets its own dark underside, mid body, and small light tip so the crown reads as layered foliage, not crystal.
    origin = Vector(base)
    half_step = math.pi / n
    rot = Euler((0.0, 0.0, azimuth), 'XYZ').to_matrix() @ Euler((0.0, lean_rad, 0.0), 'XYZ').to_matrix()
    profile = (
        (0.34, 0.0, 0.0, wobble * 0.40),
        (1.00, height * 0.28, half_step, wobble),
        (0.62, height * 0.72, 0.0, wobble * 0.75),
        (0.14, height, half_step, wobble * 0.30),
    )
    rings = []
    for scale, z_local, ph_off, w_amp in profile:
        local_ring = t031_wobble_ring(radius * scale, radius * scale * 0.94, z_local, n, phase + ph_off, w_amp, azimuth)
        rings.append([tuple(origin + rot @ p) for p in local_ring])
    pb.add_loft(rings[0:2], tones[0])
    pb.add_loft(rings[1:3], tones[1])
    pb.add_loft(rings[2:4], tones[2])


def t031_leaf_puff(pb: PartBuilder, center, rx, ry, h_down, h_up, tones, n=7, phase=0.0, wobble=0.14, seed=0.0):
    # Irregular rounded foliage clump with deep rounded underside (no flat rim/overhang), staggered rings, small light cap.
    cx, cy, cz = center
    half_step = math.pi / n
    profile = (
        (0.36, -h_down, half_step, wobble * 0.40),
        (0.84, -h_down * 0.48, 0.0, wobble * 0.85),
        (1.00, h_up * 0.10, half_step, wobble),
        (0.62, h_up * 0.74, 0.0, wobble * 0.70),
        (0.28, h_up, half_step, wobble * 0.35),
    )
    rings = []
    for scale, z_local, ph_off, w_amp in profile:
        local_ring = t031_wobble_ring(rx * scale, ry * scale, z_local, n, phase + ph_off, w_amp, seed)
        rings.append([(cx + p.x, cy + p.y, cz + p.z) for p in local_ring])
    pb.add_loft(rings[0:2], tones[0])
    pb.add_loft(rings[1:4], tones[1])
    pb.add_loft(rings[3:5], tones[2])


def t031_bush_cushion(pb: PartBuilder, center_xy, rx, ry, height, tones, n=7, phase=0.0, wobble=0.10, seed=0.0):
    # Broad, low grounded cushion (width >= 1.4x height) sitting flush on z=0 with a dark grounding skirt and smooth mound.
    cx, cy = center_xy
    half_step = math.pi / n
    profile = (
        (1.00, 0.0, 0.0, wobble * 0.55),
        (0.98, height * 0.26, 0.0, wobble),
        (0.72, height * 0.74, half_step, wobble * 0.70),
        (0.36, height, 0.0, wobble * 0.30),
    )
    rings = []
    for scale, z_local, ph_off, w_amp in profile:
        local_ring = t031_wobble_ring(rx * scale, ry * scale, z_local, n, phase + ph_off, w_amp, seed)
        rings.append([(cx + p.x, cy + p.y, p.z) for p in local_ring])
    for idx in range(3):
        pb.add_loft(rings[idx:idx + 2], tones[idx])


def t031_cleaved_rock(
    pb: PartBuilder,
    center_xy,
    rx,
    ry,
    height,
    profile_pts,
    tones,
    lean_xy=(0.0, 0.0),
    top_tilt_xy=(0.0, 0.0),
    hip_mods=None,
    chamfer_mods=None,
    top_scale=0.58,
    ring_twist_deg=15.0,
    skirt_ratio=0.13,
    skirt_flare=1.07,
):
    # Low broad-based faceted boulder: flared dark grounding skirt at z=0, all side walls sloping inward
    # 15-30 deg with slight angular twist across rings, chamfered upper shoulder, and a wide tilted top plane.
    cx, cy = center_xy
    lx, ly = lean_xy
    sx_slope = math.tan(top_tilt_xy[0])
    sy_slope = math.tan(top_tilt_xy[1])
    n = len(profile_pts)
    h_mods = hip_mods if hip_mods is not None else (1.0,) * n
    c_mods = chamfer_mods if chamfer_mods is not None else (1.0,) * n

    def make_ring(scale, z_base, shift_frac, tilt_frac=0.0, mods=None, twist_frac=0.0, clamp_max_z=None):
        ox = cx + lx * shift_frac
        oy = cy + ly * shift_frac
        twist_rad = math.radians(ring_twist_deg * twist_frac)
        raw = []
        for idx, (ang_deg, rad_scale) in enumerate(profile_pts):
            a = math.radians(ang_deg) + twist_rad
            m = mods[idx] if mods is not None else 1.0
            px = math.cos(a) * rad_scale * rx * scale * m
            py = math.sin(a) * rad_scale * ry * scale * m
            dz = (sx_slope * px + sy_slope * py) * tilt_frac
            raw.append((ox + px, oy + py, z_base + dz))
        if clamp_max_z is not None:
            peak = max(p[2] for p in raw)
            shift_z = clamp_max_z - peak
            raw = [(x, y, z + shift_z) for x, y, z in raw]
        return raw

    skirt_h = height * skirt_ratio
    skirt_bot = make_ring(skirt_flare, 0.0, 0.0, twist_frac=0.0)
    skirt_top = make_ring(0.99, skirt_h, skirt_ratio, twist_frac=0.10)
    pb.add_loft([skirt_bot, skirt_top], tones[0])

    b0 = make_ring(1.00, skirt_h * 0.65, skirt_ratio * 0.65, twist_frac=0.0)
    b1 = make_ring(0.87, height * 0.42, 0.44, tilt_frac=0.22, mods=h_mods, twist_frac=0.45)
    t_top = make_ring(top_scale, height, 1.00, tilt_frac=1.00, twist_frac=1.00, clamp_max_z=height)
    top_center_z = sum(p[2] for p in t_top) / n
    b2 = make_ring(top_scale + 0.19, max(height * 0.66, top_center_z - height * 0.16), 0.78, tilt_frac=0.62, mods=c_mods, twist_frac=0.76)
    pb.add_loft([b0, b1, b2], tones[1])
    pb.add_loft([b2, t_top], tones[2])


def t031_pebble(pb: PartBuilder, center_xy, rx, ry, height, profile_pts, tone, top_tilt_xy=(0.0, 0.0), lean_xy=(0.0, 0.0)):
    # Low flat-faceted convex pebble sitting flush on z=0 with a crisp tilted cleavage top plane.
    cx, cy = center_xy
    lx, ly = lean_xy
    sx_slope = math.tan(top_tilt_xy[0])
    sy_slope = math.tan(top_tilt_xy[1])
    base_pts = [(math.cos(math.radians(a)) * r * rx, math.sin(math.radians(a)) * r * ry) for a, r in profile_pts]

    def make_ring(scale, z_base, shift_frac, tilt_frac=0.0, clamp_max_z=None):
        ox = cx + lx * shift_frac
        oy = cy + ly * shift_frac
        raw = []
        for dx, dy in base_pts:
            px = dx * scale
            py = dy * scale
            dz = (sx_slope * px + sy_slope * py) * tilt_frac
            raw.append((ox + px, oy + py, z_base + dz))
        if clamp_max_z is not None:
            peak = max(p[2] for p in raw)
            shift_z = clamp_max_z - peak
            raw = [(x, y, z + shift_z) for x, y, z in raw]
        return raw

    r0 = make_ring(1.00, 0.0, 0.0)
    r1 = make_ring(0.93, height * 0.44, 0.45, tilt_frac=0.25)
    r2 = make_ring(0.62, height, 1.00, tilt_frac=1.00, clamp_max_z=height)
    pb.add_loft([r0, r1, r2], tone)


def build_tree_round(pb: PartBuilder):
    # Teal nebula cushion tree: stocky curved moonstone trunk under one unified rounded mass of 5 interlocking cushion lobes.
    spine = (
        (0.000, 0.000, 0.00, 0.200),
        (0.015, 0.010, 0.15, 0.132),
        (0.048, 0.032, 0.35, 0.114),
        (0.076, 0.050, 0.56, 0.100),
        (0.050, 0.034, 0.80, 0.080),
    )
    t031_trunk(
        pb,
        spine,
        ((0, 1, PALETTE["wood_dark"]), (1, 3, PALETTE["nature_wood"]), (3, 4, PALETTE["wood_light"])),
        n=7,
        phase=0.25,
        root_wobble=0.11,
    )
    t031_branch(pb, (0.054, 0.036, 0.48), (-0.16, -0.05, 0.72), 0.062, 0.036, PALETTE["nature_wood"], n=6)
    t031_branch(pb, (0.070, 0.046, 0.53), (0.18, 0.03, 0.74), 0.056, 0.032, PALETTE["wood_light"], n=6)

    teal_band = (PALETTE["nature_leaf_dark"], PALETTE["nature_leaf"], PALETTE["nature_leaf_light"])
    silver_top = (PALETTE["nature_leaf_dark"], PALETTE["nature_leaf"], PALETTE["silver_leaf_light"])
    silver_mid_top = (PALETTE["nature_leaf_dark"], PALETTE["nature_leaf"], PALETTE["silver_leaf"])

    # Large central cushion heart flanked by 4 half-embedded side lobes; outer X/Y balance at +/-0.51.
    t031_cushion_cluster(pb, (0.00, 0.01, 0.97), 0.42, 0.41, 0.14, 0.39, teal_band, n=8, phase=0.20, tilt=(0.04, -0.03), wobble=0.05, seed=1.1)
    t031_cushion_cluster(pb, (-0.18, -0.04, 0.87), 0.33, 0.31, 0.07, 0.29, silver_top, n=7, phase=0.52, tilt=(0.05, -0.09), wobble=0.05, seed=2.4)
    t031_cushion_cluster(pb, (0.18, 0.05, 0.82), 0.33, 0.30, 0.07, 0.26, teal_band, n=7, phase=0.15, tilt=(-0.05, 0.09), wobble=0.05, seed=3.7)
    t031_cushion_cluster(pb, (0.04, -0.19, 0.76), 0.31, 0.32, 0.07, 0.25, teal_band, n=7, phase=0.82, tilt=(0.08, 0.03), wobble=0.05, seed=4.9)
    t031_cushion_cluster(pb, (-0.05, 0.19, 0.90), 0.31, 0.32, 0.07, 0.26, silver_mid_top, n=7, phase=0.40, tilt=(-0.07, -0.05), wobble=0.05, seed=6.2)

    # 4 starlight buds seated cleanly on the outer rounded cushion ridges; the crown bud sets the 1.50 m tip.
    buds = (
        ((0.00, 0.01, 1.43), 0.056, 0.14, PALETTE["pale_gold_light"], 0.25),
        ((-0.37, -0.11, 1.11), 0.050, 0.115, PALETTE["gold"], 0.65),
        ((0.36, -0.04, 1.05), 0.050, 0.115, PALETTE["pale_gold_light"], 1.05),
        ((0.06, -0.38, 1.00), 0.048, 0.11, PALETTE["gold"], 1.45),
    )
    for pos, rad, height, tone, ph in buds:
        gem(pb, rad, height, pos, tone, phase=ph)


def build_tree_layered(pb: PartBuilder):
    # Lavender cloud-pruned pine: S-curved moonstone trunk threaded through 4 irregular 7-8 sided cloud pads.
    # Tier 1 width <= 1.25x Tier 2; Tier 1 (-0.55) and Tier 2 (+0.55) balance symmetrically around the origin.
    spine = (
        (0.000, 0.000, 0.00, 0.240),
        (-0.020, -0.016, 0.17, 0.148),
        (-0.062, -0.048, 0.45, 0.122),
        (0.042, -0.018, 0.75, 0.098),
        (-0.046, 0.014, 1.15, 0.074),
        (0.056, 0.048, 1.60, 0.044),
    )
    t031_trunk(
        pb,
        spine,
        ((0, 1, PALETTE["wood_dark"]), (1, 3, PALETTE["nature_wood"]), (3, 5, PALETTE["wood_light"])),
        n=7,
        phase=0.35,
        root_wobble=0.11,
    )

    lav_band = (PALETTE["lavender_leaf_dark"], PALETTE["lavender_leaf"], PALETTE["lavender_leaf_light"])

    # 4 ascending staggered irregular 7-8 sided foliage pads with distinct 3-6 deg tilts in different directions.
    t031_foliage_pad(pb, (-0.09, -0.09, 0.49), 0.46, 0.46, 0.09, 0.13, lav_band, n=8, phase=0.22, tilt=(0.07, -0.09), wobble=0.15, seed=1.4)
    t031_foliage_pad(pb, (0.14, 0.14, 0.94), 0.41, 0.41, 0.07, 0.11, lav_band, n=8, phase=0.64, tilt=(-0.08, 0.09), wobble=0.16, seed=2.9)
    t031_foliage_pad(pb, (-0.11, -0.04, 1.32), 0.34, 0.33, 0.06, 0.10, lav_band, n=7, phase=0.14, tilt=(0.09, 0.06), wobble=0.15, seed=4.7)
    t031_foliage_pad(pb, (0.07, 0.06, 1.60), 0.24, 0.23, 0.05, 0.08, lav_band, n=7, phase=0.52, tilt=(-0.06, -0.08), wobble=0.14, seed=6.1)

    # 5 starlight buds seated on the low mound tops, including one tucked beside the curved trunk inside Gap 1.
    buds = (
        ((0.07, 0.06, 1.725), 0.056, 0.15, PALETTE["pale_gold_light"], 0.30),
        ((0.07, -0.15, 0.65), 0.052, 0.13, PALETTE["gold"], 0.70),
        ((-0.27, -0.24, 0.61), 0.048, 0.11, PALETTE["pale_gold_light"], 1.10),
        ((0.31, -0.01, 1.06), 0.048, 0.11, PALETTE["gold"], 1.50),
        ((-0.24, -0.15, 1.43), 0.044, 0.10, PALETTE["pale_gold_light"], 1.90),
    )
    for pos, rad, height, tone, ph in buds:
        gem(pb, rad, height, pos, tone, phase=ph)


def build_tree_slender(pb: PartBuilder):
    # Silver-blue astral cypress: thin curved trunk (0.26 u exposed stem over compact root flare) + 6 spiraled elongated tufts + tuft-tip starlight.
    trunk_spine = (
        (0.000, 0.000, 0.000, 0.105),
        (0.006, 0.004, 0.065, 0.044),
        (0.024, 0.016, 0.260, 0.040),
        (0.012, 0.008, 0.540, 0.036),
        (-0.008, -0.005, 1.080, 0.026),
    )
    t031_trunk(
        pb,
        trunk_spine,
        ((0, 1, PALETTE["wood_dark"]), (1, 3, PALETTE["nature_wood"]), (3, 4, PALETTE["wood_light"])),
        n=6,
        phase=0.20,
        root_wobble=0.09,
    )

    silver_band = (PALETTE["silver_leaf_dark"], PALETTE["silver_leaf"], PALETTE["silver_leaf_light"])

    # 6 deeply overlapping elongated teardrop tufts spiraled ~132 deg around the axis (diagonal seams, notched flame edge).
    # Lower 3 tufts span symmetrically ~+/-0.32 while upper 3 tufts taper sharply into a sleek narrow cypress flame.
    tufts = (
        ((-0.090, -0.055, 0.32), 0.205, 0.50, 205, 12, 0.15),
        ((0.090, -0.075, 0.46), 0.195, 0.48, 330, 13, 0.55),
        ((-0.045, 0.095, 0.62), 0.180, 0.45, 108, 12, 0.95),
        ((-0.060, -0.055, 0.80), 0.150, 0.41, 235, 11, 1.35),
        ((0.055, 0.045, 0.99), 0.128, 0.38, 25, 10, 1.75),
        ((-0.015, 0.010, 1.18), 0.100, 0.35, 150, 6, 2.15),
    )
    for base, rad, height, az_deg, lean_deg, ph in tufts:
        t031_cypress_tuft(pb, base, rad, height, math.radians(az_deg), math.radians(lean_deg), silver_band, n=7, phase=ph, wobble=0.09)

    # Crown starlight summit (1.60 m) plus 2 smaller buds perched directly on the leaning tuft tips (no protruding sticks).
    buds = (
        ((-0.028, 0.018, 1.545), 0.044, 0.11, PALETTE["pale_gold_light"], 0.25),
        ((0.180, -0.125, 0.945), 0.038, 0.088, PALETTE["gold"], 0.75),
        ((-0.105, -0.120, 1.215), 0.036, 0.085, PALETTE["pale_gold_light"], 1.25),
    )
    for pos, rad, height, tone, ph in buds:
        gem(pb, rad, height, pos, tone, phase=ph)


def build_tree_young(pb: PartBuilder):
    # Star coral sapling: thin gently-curved trunk + visible branches + 3 rounded irregular puffs (no flat mushroom rim).
    spine = (
        (0.000, 0.000, 0.000, 0.075),
        (0.004, 0.003, 0.055, 0.042),
        (0.032, 0.020, 0.42, 0.036),
        (0.046, 0.032, 0.74, 0.030),
        (0.068, 0.048, 0.96, 0.022),
    )
    t031_trunk(
        pb,
        spine,
        ((0, 1, PALETTE["wood_dark"]), (1, 3, PALETTE["nature_wood"]), (3, 4, PALETTE["wood_light"])),
        n=7,
        phase=0.30,
        root_wobble=0.10,
    )
    # Two clearly visible thin branches reaching to lower-right and mid-left puffs.
    t031_branch(pb, (0.036, 0.024, 0.50), (-0.14, -0.14, 0.71), 0.026, 0.016, PALETTE["nature_wood"], n=6)
    t031_branch(pb, (0.030, 0.018, 0.39), (0.16, 0.16, 0.56), 0.026, 0.016, PALETTE["wood_light"], n=6)

    coral_band = (PALETTE["coral_leaf_dark"], PALETTE["coral_leaf"], PALETTE["coral_leaf_light"])

    # 3 distinct rounded puffs at 3 different heights & 35-deg screen positions; Puff 2 (-0.33) & Puff 3 (+0.33) balance origin.
    t031_leaf_puff(pb, (0.11, 0.08, 1.00), 0.165, 0.160, 0.110, 0.140, coral_band, n=7, phase=0.22, wobble=0.14, seed=1.5)
    t031_leaf_puff(pb, (-0.18, -0.18, 0.75), 0.150, 0.150, 0.100, 0.125, coral_band, n=7, phase=0.62, wobble=0.14, seed=3.1)
    t031_leaf_puff(pb, (0.19, 0.19, 0.59), 0.140, 0.140, 0.095, 0.115, coral_band, n=7, phase=0.41, wobble=0.14, seed=4.8)

    # 2 pale gold starlight buds: apex defines 1.20 m height, second perched on mid-left puff.
    gem(pb, 0.040, 0.09, (0.11, 0.08, 1.155), PALETTE["pale_gold_light"], phase=0.35)
    gem(pb, 0.036, 0.085, (-0.19, -0.19, 0.89), PALETTE["pale_gold_light"], phase=0.95)


def build_bush(pb: PartBuilder):
    # Unified low spreading sanctum shrub: 4 wide low cushions (width >= 1.47x height) deeply merged into one lumpy mound.
    teal_band = (PALETTE["nature_leaf_dark"], PALETTE["nature_leaf"], PALETTE["nature_leaf_light"])
    lav_band = (PALETTE["lavender_leaf_dark"], PALETTE["lavender_leaf"], PALETTE["lavender_leaf_light"])

    # Central teal mound + deeply overlapping left-front & front-right teal lobes + lower wider lavender cushion tucked half behind.
    t031_bush_cushion(pb, (-0.02, -0.01), 0.25, 0.21, 0.34, teal_band, n=7, phase=0.20, wobble=0.10, seed=1.3)
    t031_bush_cushion(pb, (-0.10, -0.08), 0.20, 0.17, 0.24, teal_band, n=7, phase=0.62, wobble=0.10, seed=2.7)
    t031_bush_cushion(pb, (0.09, 0.08), 0.21, 0.17, 0.26, lav_band, n=7, phase=0.38, wobble=0.10, seed=4.1)
    t031_bush_cushion(pb, (0.08, -0.09), 0.19, 0.16, 0.21, teal_band, n=7, phase=0.85, wobble=0.10, seed=5.5)

    # 2 starlight buds: crown sets exact 0.40 m height, second rests on the tucked lavender shoulder.
    gem(pb, 0.036, 0.08, (-0.02, -0.01, 0.36), PALETTE["pale_gold_light"], phase=0.30)
    gem(pb, 0.032, 0.075, (0.13, 0.08, 0.27), PALETTE["gold"], phase=0.85)


def build_flower_bed(pb: PartBuilder):
    # Slate planter of star blossoms.
    box(pb, (0.68, 0.48, 0.09), (0.0, 0.0, 0.045), PALETTE["stone"])
    pb.add_foliage(0.28, (0.0, 0.0, 0.10), PALETTE["nature_leaf_dark"], scale=(1.1, 0.75, 0.38))
    blossoms = (
        ((-0.18, -0.08, 0.215), PALETTE["coral_leaf_light"]),
        ((0.0, -0.10, 0.225), PALETTE["pale_gold_light"]),
        ((0.18, -0.06, 0.215), PALETTE["lavender_leaf_light"]),
        ((-0.10, 0.08, 0.225), PALETTE["star_blue_light"]),
        ((0.12, 0.08, 0.215), PALETTE["blossom_white"]),
    )
    for index, (position, tone) in enumerate(blossoms):
        gem(pb, 0.065, 0.055, position, tone, phase=index * 0.6)
        orb(pb, 0.022, (position[0], position[1], position[2] + 0.02), PALETTE["gold"])


def build_grass_tuft(pb: PartBuilder):
    # Five angular blades stay within the 160-triangle budget.
    blades = (
        ((0.0, 0.0, 0.09), (0.045, 0.035, 0.18), (0.0, 0.0, 0.0), PALETTE["nature_leaf"]),
        ((-0.05, -0.02, 0.08), (0.04, 0.03, 0.15), (0.12, -0.28, 0.2), PALETTE["silver_leaf"]),
        ((0.05, 0.02, 0.08), (0.04, 0.03, 0.15), (-0.12, 0.28, -0.2), PALETTE["lavender_leaf"]),
        ((0.0, -0.04, 0.07), (0.038, 0.03, 0.13), (0.25, 0.05, 0.0), PALETTE["nature_leaf_light"]),
        ((0.0, 0.04, 0.07), (0.038, 0.03, 0.13), (-0.25, -0.05, 0.0), PALETTE["nature_leaf_dark"]),
    )
    for center, size, rot, tone in blades:
        box(pb, size, center, tone, rot=rot, taper=(0.25, 0.35))


def build_mushroom(pb: PartBuilder):
    # Crystal sprouts (the file keeps its old name): three small star crystals pushing out of a slate chip.
    cyl(pb, 0.085, 0.06, 0.03, (0.0, 0.0, 0.015), PALETTE["nature_stone_dark"], n=6, sxy=(1.15, 1.0))
    sprouts = (
        ((0.0, 0.0, 0.03), 0.034, 0.17, PALETTE["lavender_leaf"], PALETTE["lavender_leaf_light"], (0.06, -0.08)),
        ((-0.07, -0.03, 0.02), 0.026, 0.10, PALETTE["coral_leaf"], PALETTE["coral_leaf_light"], (0.30, -0.42)),
        ((0.07, 0.03, 0.02), 0.028, 0.12, PALETTE["silver_leaf"], PALETTE["silver_leaf_light"], (-0.28, 0.40)),
    )
    for base, radius, height, tone, tip, lean in sprouts:
        shard(pb, base, radius, height, tone, tip=tip, lean=lean, n=4, phase=0.4)


def build_pebbles(pb: PartBuilder):
    # Four flat cleaved slate pebbles of distinct sizes plus one angular pearl chip, within 0.26 x 0.24 x 0.06.
    t031_pebble(
        pb,
        (-0.058, -0.028),
        0.072,
        0.052,
        0.060,
        ((8, 0.96), (76, 1.02), (156, 1.00), (228, 0.92), (298, 0.98)),
        PALETTE["nature_stone"],
        top_tilt_xy=(math.radians(-15), math.radians(10)),
        lean_xy=(-0.005, 0.003),
    )
    t031_pebble(
        pb,
        (0.075, 0.022),
        0.055,
        0.042,
        0.044,
        ((0, 1.00), (62, 0.90), (144, 0.98), (218, 0.92), (296, 0.94)),
        PALETTE["cream"],
        top_tilt_xy=(math.radians(16), math.radians(-10)),
        lean_xy=(0.004, -0.003),
    )
    t031_pebble(
        pb,
        (-0.012, 0.074),
        0.048,
        0.046,
        0.042,
        ((18, 0.94), (92, 1.00), (168, 0.96), (242, 0.92), (312, 0.98)),
        PALETTE["nature_stone_dark"],
        top_tilt_xy=(math.radians(12), math.radians(14)),
        lean_xy=(0.003, 0.004),
    )
    t031_pebble(
        pb,
        (0.048, -0.076),
        0.048,
        0.044,
        0.036,
        ((24, 0.96), (102, 0.92), (176, 1.00), (266, 1.00), (326, 0.94)),
        PALETTE["nature_stone_light"],
        top_tilt_xy=(math.radians(-14), math.radians(-14)),
        lean_xy=(-0.003, -0.004),
    )
    t031_pebble(
        pb,
        (-0.084, 0.068),
        0.034,
        0.028,
        0.028,
        ((15, 1.00), (105, 0.94), (198, 0.98), (288, 0.92)),
        PALETTE["nature_stone_dark"],
        top_tilt_xy=(math.radians(15), math.radians(-12)),
        lean_xy=(0.002, 0.002),
    )


def build_fence(pb: PartBuilder):
    # Constellation line: two slate obelisks joined by a taut zigzag of gold with a star at every bend. No rails
    # and no sagging rope, so it reads as a drawn star figure marking the edge of the sanctum, not a farm fence
    # or a queue barrier; the collision box still spans the whole length.
    for px in (-0.44, 0.44):
        box(pb, (0.12, 0.12, 0.05), (px, 0.0, 0.025), PALETTE["stone_dark"])
        box(pb, (0.075, 0.075, 0.30), (px, 0.0, 0.20), PALETTE["stone"], taper=(0.62, 0.62))
        box(pb, (0.062, 0.062, 0.022), (px, 0.0, 0.255), PALETTE["shell_gold"])
        gem(pb, 0.034, 0.075, (px, 0.0, 0.385), PALETTE["stone_light"])
        gem(pb, 0.026, 0.05, (px, 0.0, 0.43), PALETTE["gold_light"])
    figure = [(-0.42, 0.30), (-0.20, 0.22), (0.02, 0.33), (0.22, 0.24), (0.42, 0.30)]
    vein(pb, figure, 0.0, PALETTE["shell_gold"], thickness=0.022, proud=0.022)
    for (x, z), tone in zip(figure[1:-1], (PALETTE["star_blue_light"], PALETTE["gold_light"], PALETTE["violet"])):
        gem(pb, 0.034, 0.075, (x, 0.0, z), tone, phase=math.pi * 0.25)


def build_rock_small(pb: PartBuilder):
    # Single low broad-based 6-sided nebula-stone boulder: all walls leaning inward 16-28 deg, steeper upper chamfer
    # bevel on high sides, 15-deg slanted top plane (~58% base width), dark grounding skirt, and 2 upper-rim crystals.
    stone_tones = (PALETTE["nature_stone_dark"], PALETTE["nature_stone"], PALETTE["nature_stone_light"])
    profile = ((6, 1.01), (56, 0.88), (98, 1.02), (182, 1.01), (264, 1.02), (318, 0.86))
    t031_cleaved_rock(
        pb,
        (0.0, 0.0),
        0.186,
        0.168,
        0.28,
        profile,
        stone_tones,
        lean_xy=(0.0, 0.0),
        top_tilt_xy=(math.radians(-15), math.radians(8)),
        hip_mods=(0.98, 0.95, 1.02, 0.97, 1.02, 0.94),
        chamfer_mods=(0.98, 0.96, 0.86, 0.82, 0.88, 0.98),
        top_scale=0.58,
        ring_twist_deg=16.0,
        skirt_ratio=0.14,
        skirt_flare=1.07,
    )
    shard(pb, (0.082, -0.058, 0.182), 0.025, 0.088, PALETTE["violet"], tip=PALETTE["star_blue_light"], lean=(0.24, 0.22), n=4, phase=0.45, sink=0.02)
    shard(pb, (0.104, -0.016, 0.172), 0.019, 0.068, PALETTE["lavender_leaf_light"], tip=PALETTE["star_blue_light"], lean=(-0.10, 0.34), n=4, phase=1.10, sink=0.02)


def build_rock_large(pb: PartBuilder):
    # One broad boulder split by a narrow upper joint: two inward-sloping masses deeply fused across their bases
    # and lower halves (~25% width overlap) parting only in the upper 45% (0.03-0.05 u crack mouth), with chamfered
    # upper shoulders and crystals perched at the crack mouth and outer upper ridge so they read from every angle.
    stone_tones = (PALETTE["nature_stone_dark"], PALETTE["nature_stone"], PALETTE["nature_stone_light"])
    profile_a = ((10, 0.86), (62, 0.98), (118, 1.03), (176, 1.00), (226, 0.90), (272, 1.02), (322, 0.88))
    profile_b = ((4, 1.01), (78, 1.02), (144, 0.90), (206, 0.88), (266, 0.96), (318, 0.94))
    t031_cleaved_rock(
        pb,
        (-0.105, -0.050),
        0.280,
        0.290,
        0.52,
        profile_a,
        stone_tones,
        lean_xy=(0.010, 0.005),
        top_tilt_xy=(math.radians(-14), math.radians(8)),
        hip_mods=(0.94, 1.01, 0.98, 1.02, 0.95, 1.00, 0.96),
        chamfer_mods=(0.94, 0.96, 0.86, 0.82, 0.88, 0.96, 0.96),
        top_scale=0.56,
        ring_twist_deg=14.0,
        skirt_ratio=0.13,
        skirt_flare=1.06,
    )
    t031_cleaved_rock(
        pb,
        (0.168, 0.098),
        0.215,
        0.242,
        0.36,
        profile_b,
        stone_tones,
        lean_xy=(-0.005, -0.003),
        top_tilt_xy=(math.radians(13), math.radians(9)),
        hip_mods=(1.02, 0.96, 0.94, 0.95, 1.01, 0.98),
        chamfer_mods=(0.84, 0.86, 0.96, 0.96, 0.94, 0.90),
        top_scale=0.58,
        ring_twist_deg=-14.0,
        skirt_ratio=0.14,
        skirt_flare=1.06,
    )
    shard(pb, (0.048, 0.018, 0.305), 0.036, 0.140, PALETTE["violet"], tip=PALETTE["star_blue_light"], lean=(0.12, 0.18), n=5, phase=0.35, sink=0.03)
    shard(pb, (0.085, -0.025, 0.275), 0.028, 0.110, PALETTE["lavender_leaf_light"], tip=PALETTE["star_blue_light"], lean=(0.28, 0.22), n=4, phase=0.80, sink=0.02)
    shard(pb, (-0.235, -0.175, 0.355), 0.028, 0.105, PALETTE["violet"], tip=PALETTE["star_blue_light"], lean=(0.28, -0.28), n=4, phase=1.20, sink=0.03)


def build_streetlight(pb: PartBuilder):
    # Constellation lantern: a slate obelisk carrying an armillary of two crossed rings around a star.
    # No side arm or hanging hook, so the silhouette is a standing star rather than a street lamp.
    cyl(pb, 0.11, 0.10, 0.05, (0.0, 0.0, 0.025), PALETTE["stone_dark"], n=8, rot=(0.0, 0.0, math.pi / 8))
    cyl(pb, 0.075, 0.065, 0.07, (0.0, 0.0, 0.085), PALETTE["stone"], n=8, rot=(0.0, 0.0, math.pi / 8))
    box(pb, (0.07, 0.07, 0.52), (0.0, 0.0, 0.38), PALETTE["indigo_light"], taper=(0.6, 0.6))
    for z in (0.25, 0.53):
        box(pb, (0.068, 0.068, 0.024) if z > 0.3 else (0.08, 0.08, 0.024), (0.0, 0.0, z), PALETTE["shell_gold"])
    cyl(pb, 0.05, 0.03, 0.05, (0.0, 0.0, 0.665), PALETTE["bronze_dark"], n=6)
    pb.add_ring(0.145, 0.026, 0.026, (0.0, 0.0, 0.825), PALETTE["bronze_light"], vertices=10, rot_euler=(math.pi * 0.5, 0.0, 0.0))
    pb.add_ring(0.098, 0.022, 0.022, (0.0, 0.0, 0.825), PALETTE["gold"], vertices=10, rot_euler=(math.pi * 0.5, 0.0, math.pi * 0.5))
    gem(pb, 0.07, 0.17, (0.0, 0.0, 0.825), PALETTE["gold_light"], phase=math.pi * 0.25)
    gem(pb, 0.022, 0.05, (0.0, 0.0, 0.975), PALETTE["gold"])


def build_bench(pb: PartBuilder):
    # Crescent seat: a moonstone slab on two slate blocks, cradled by a crescent whose horns rise at both ends.
    # The middle stays open at seat height, so there is no park-bench backrest.
    for lx in (-0.26, 0.26):
        box(pb, (0.13, 0.26, 0.17), (lx, 0.0, 0.085), PALETTE["stone"], taper=(0.86, 0.9))
        box(pb, (0.135, 0.265, 0.02), (lx, 0.0, 0.11), PALETTE["shell_gold"])
    box(pb, (0.70, 0.26, 0.05), (0.0, -0.02, 0.195), PALETTE["violet_muted"])
    box(pb, (0.66, 0.22, 0.02), (0.0, -0.02, 0.228), PALETTE["wood_light"])
    box(pb, (0.62, 0.02, 0.016), (0.0, -0.152, 0.195), PALETTE["gold"])
    arc_band(pb, (0.0, 0.11, 0.64), 0.42, 0.10, 0.08, math.radians(205), math.radians(335), PALETTE["cream"], n=10, taper=True)
    arc_band(pb, (0.0, 0.11, 0.64), 0.376, 0.018, 0.084, math.radians(218), math.radians(322), PALETTE["shell_gold"], n=8)


def build_well(pb: PartBuilder):
    # Star spring altar: slate curb under a porcelain rim, shell shards arching over a floating star.
    blocks = 10
    for course, (z, height) in enumerate(((0.09, 0.18), (0.25, 0.14))):
        for block in range(blocks):
            angle = (block + course * 0.5) * math.tau / blocks
            tones = PEARL_TONES if course else STONE_TONES
            box(pb, (0.21, 0.13, height), (math.cos(angle) * 0.31, math.sin(angle) * 0.31, z), tones[(block * 7 + course * 2) % 3], rot=(0.0, 0.0, angle + math.pi * 0.5))
    cyl(pb, 0.27, 0.27, 0.02, (0.0, 0.0, 0.25), PALETTE["teal_light"], n=8)
    # No arch or roof frame over the water (that read as a village well): a crystal bloom rises from the
    # spring on a porcelain stem, and three low obelisks stand on the curb.
    cyl(pb, 0.07, 0.05, 0.16, (0.0, 0.0, 0.32), PALETTE["cream"], n=6)
    cyl(pb, 0.10, 0.06, 0.04, (0.0, 0.0, 0.41), PALETTE["shell_gold"], n=6)
    shard(pb, (0.0, 0.0, 0.42), 0.055, 0.30, PALETTE["violet"], tip=PALETTE["lavender_leaf_light"], n=5)
    for index in range(3):
        angle = index * math.tau / 3 + 0.5
        shard(pb, (math.cos(angle) * 0.05, math.sin(angle) * 0.05, 0.42), 0.035, 0.17, PALETTE["star_blue"], tip=PALETTE["star_blue_light"], lean=(-math.sin(angle) * 0.5, math.cos(angle) * 0.5), n=4, phase=angle)
    gem(pb, 0.05, 0.11, (0.0, 0.0, 0.83), PALETTE["gold_light"], phase=math.pi * 0.25)
    for index in range(3):
        angle = index * math.tau / 3 + math.pi * 0.5
        x, y = math.cos(angle) * 0.31, math.sin(angle) * 0.31
        box(pb, (0.07, 0.07, 0.22), (x, y, 0.43), PALETTE["stone_dark"], rot=(0.0, 0.0, angle), taper=(0.55, 0.55))
        gem(pb, 0.026, 0.06, (x, y, 0.565), PALETTE["gold"])


def build_festival_stage(pb: PartBuilder):
    # Night of Constellations altar: star-map floor between two pillars of light.
    box(pb, (1.80, 1.20, 0.08), (0.0, 0.0, 0.04), PALETTE["stone_dark"])
    box(pb, (1.72, 1.12, 0.10), (0.0, 0.0, 0.13), PALETTE["cream_shadow"])
    for i in range(6):
        box(pb, (1.64, 0.172, 0.03), (0.0, -0.435 + i * 0.174, 0.195), PALETTE["indigo"] if i % 2 else PALETTE["indigo_light"])
    for sy in (-1, 1):
        box(pb, (1.72, 0.035, 0.035), (0.0, sy * 0.5425, 0.1975), PALETTE["shell_gold"])
    for sx in (-1, 1):
        box(pb, (0.035, 1.05, 0.035), (sx * 0.8425, 0.0, 0.1975), PALETTE["shell_gold"])
    cyl(pb, 0.17, 0.17, 0.012, (0.0, -0.02, 0.214), PALETTE["teal"], n=8)
    stars = [(-0.64, -0.30), (-0.38, 0.02), (-0.58, 0.28), (-0.38, 0.02), (0.0, -0.02), (0.36, -0.26), (0.66, -0.06), (0.40, 0.26), (0.0, -0.02)]
    inlay(pb, stars, 0.214, PALETTE["gold"])
    for index, (x, y) in enumerate(stars[:8]):
        if index != 3:
            gem(pb, 0.05, 0.04, (x, y, 0.225), PALETTE["gold_light"], phase=index * 0.5)
    for px in (-0.80, 0.80):
        column(pb, px, 0.50, 0.21, 0.60, radius=0.055)
        box(pb, (0.06, 0.06, 0.15), (px, 0.50, 0.885), PALETTE["gold_light"], taper=(0.3, 0.3))
        gem(pb, 0.04, 0.09, (px, 0.50, 0.955), PALETTE["gold"])
    # A line of lights sags between the pillar tops.
    lights = (PALETTE["gold"], PALETTE["violet"], PALETTE["teal"], PALETTE["coral"])
    line = [(-0.76 + i * 0.19, 0.80 - 0.14 * (1.0 - ((-0.76 + i * 0.19) / 0.76) ** 2)) for i in range(9)]
    vein(pb, line, 0.50, PALETTE["shell_gold"], thickness=0.014, proud=0.014)
    for index, (x, z) in enumerate(line[1:-1]):
        gem(pb, 0.04, 0.09, (x, 0.50, z - 0.05), lights[index % 4])


def build_memory_gate(pb: PartBuilder):
    # Gate of Memory: two halves of one cracked pearl eggshell face each other. Belly at the ground,
    # crown broken open in interlocking teeth; night-indigo lining inside, gold in every crack.
    def outline(a):
        return 0.70 * math.cos(a) ** 0.62, 1.52 * math.sin(a) ** 0.92

    for side, end, reach_outer, reach_inner in ((-1, math.radians(80.0), 0.21, 0.10), (1, math.radians(72.0), 0.09, 0.19)):
        box(pb, (0.30, 0.50, 0.10), (side * 0.55, 0.0, 0.05), PALETTE["stone_dark"])
        steps = 9
        shell, lining = [], []
        for i in range(steps + 1):
            a = end * i / steps
            c, s = math.cos(a), math.sin(a)
            xo, zo = outline(a)
            thick, half = 0.27 - 0.13 * s, 0.25 - 0.08 * s
            xm, zm = xo - (thick - 0.07) * c, zo - (thick - 0.07) * s
            xi, zi = xo - thick * c, zo - thick * s
            bulge = 0.06 * s * s  # squared so the belly never widens past the 1.40 m footprint
            shell.append([(side * xo, -half, zo), (side * (xo + bulge * c), 0.0, zo + bulge * s), (side * xo, half, zo), (side * xm, half, zm), (side * xm, -half, zm)])
            lining.append([(side * xm, -half + 0.03, zm), (side * xm, half - 0.03, zm), (side * xi, half - 0.03, zi), (side * xi, -half + 0.03, zi)])
        pb.add_loft(shell, PALETTE["cream"])
        pb.add_loft(lining, PALETTE["indigo_light"])

        # Broken rim: a gold seam, then two teeth. The halves trade long and short so the crack interlocks.
        (x0, z0), (x1, z1) = outline(end), outline(end + 0.02)
        length = math.hypot(x1 - x0, z1 - z0)
        tx, tz = side * (x1 - x0) / length, (z1 - z0) / length
        outer, inner = (shell[-1][0][0], shell[-1][0][2]), (lining[-1][3][0], lining[-1][3][2])
        middle = ((outer[0] + inner[0]) * 0.5, (outer[1] + inner[1]) * 0.5)
        half = 0.25 - 0.08 * math.sin(end)

        def prism(points, tone, depth):
            pb.add_loft([[(x, -depth, z) for x, z in points], [(x, depth, z) for x, z in points]], tone)

        def onward(point, distance):
            return point[0] + tx * distance, point[1] + tz * distance

        prism([outer, inner, onward(inner, 0.02), onward(outer, 0.02)], PALETTE["gold"], half)
        for start, stop, reach, tone in ((outer, middle, reach_outer, PALETTE["cream"]), (middle, inner, reach_inner, PALETTE["cream_warm"])):
            apex = onward((start[0] * 0.6 + stop[0] * 0.4, start[1] * 0.6 + stop[1] * 0.4), 0.02 + reach)
            prism([onward(start, 0.02), onward(stop, 0.02), apex], tone, half - 0.012)

        # Gold cracks zigzag up both faces of the shell, with short branches to the rim.
        def on_shell(degrees, inset):
            a = math.radians(degrees)
            xo, zo = outline(a)
            run = inset * (0.20 - 0.13 * math.sin(a))
            return side * (xo - run * math.cos(a)), zo - run * math.sin(a), 0.25 - 0.08 * math.sin(a)

        last = math.degrees(end) - 4.0
        cracks = (
            [on_shell(5.0, 0.75), on_shell(15.0, 0.20), on_shell(26.0, 0.80), on_shell(37.0, 0.22), on_shell(49.0, 0.78), on_shell(60.0, 0.25), on_shell(last, 0.70)],
            [on_shell(26.0, 0.80), on_shell(31.0, 1.0)],
            [on_shell(49.0, 0.78), on_shell(54.0, 0.0)],
        )
        for crack in cracks:
            for (xa, za, ya), (xb, zb, yb) in zip(crack, crack[1:]):
                for face in (-1, 1):
                    # The face narrows toward the crown, so the inlay is deep enough to stay flush at both ends.
                    vein(pb, [(xa, za), (xb, zb)], face * ((ya + yb) * 0.5 + 0.002), PALETTE["gold"], thickness=0.028, proud=0.034)

    # A star hangs in the open crown among loose shell chips; smaller stars drift under the arch.
    gem(pb, 0.065, 0.16, (0.04, 0.0, 1.47), PALETTE["gold_light"])
    gem(pb, 0.04, 0.09, (-0.07, 0.05, 1.33), PALETTE["cream"], n=5)
    gem(pb, 0.03, 0.07, (0.15, -0.04, 1.30), PALETTE["cream_warm"], n=5)
    for x, z in ((-0.20, 1.10), (0.22, 1.04)):
        gem(pb, 0.032, 0.07, (x, 0.0, z), PALETTE["gold"])


def build_bridge(pb: PartBuilder):
    # Star-sand bridge: pearl treads between slate posts and moonstone rails.
    for i in range(9):
        py = -0.88 + i * 0.22
        arch_z = 0.02 * math.cos((py / 1.0) * math.pi * 0.5)
        box(pb, (0.92, 0.19, 0.05), (0.0, py, arch_z), PALETTE["cream_warm"] if i % 2 == 0 else PALETTE["cream_shadow"])
    for sx in (-0.46, 0.46):
        for py in (-0.92, 0.0, 0.92):
            pb.add_box((0.08, 0.08, 0.32), (sx, py, 0.16), PALETTE["stone"], bevel=0.008)
        pb.add_box((0.07, 1.98, 0.06), (sx, 0.0, 0.30), PALETTE["wood_light"], bevel=0.008)
        pb.add_box((0.07, 1.98, 0.05), (sx, 0.0, 0.16), PALETTE["shell_gold"], bevel=0.006)


def build_water_reed(pb: PartBuilder):
    reeds = (
        ((-0.05, 0.0, 0.17), 0.34, True),
        ((0.04, -0.03, 0.15), 0.30, True),
        ((0.01, 0.04, 0.12), 0.24, False),
        ((-0.06, -0.04, 0.10), 0.20, False),
    )
    for (rx, ry, rz), height, has_head in reeds:
        cyl(pb, 0.018, 0.012, height, (rx, ry, rz), PALETTE["nature_leaf"])
        if has_head:
            cyl(pb, 0.028, 0.026, 0.09, (rx, ry, height - 0.06), PALETTE["pale_gold"], n=8)


def build_water_flower(pb: PartBuilder):
    cyl(pb, 0.13, 0.13, 0.025, (0.0, 0.0, 0.015), PALETTE["teal_dark"], n=8)
    pb.add_sphere(0.065, (0.02, -0.01, 0.065), PALETTE["lavender_leaf_light"], subdivisions=1, scale=(1.2, 1.2, 0.75), smooth=False)
    pb.add_sphere(0.032, (0.02, -0.01, 0.095), PALETTE["gold_light"], subdivisions=1, smooth=False)


def build_shore_post(pb: PartBuilder):
    # Shore marker: banded porcelain post under a small star.
    pb.add_box((0.24, 0.24, 0.08), (0.0, 0.0, 0.04), PALETTE["stone_dark"], bevel=0.01)
    cyl(pb, 0.085, 0.07, 0.34, (0.0, 0.0, 0.25), PALETTE["cream_shadow"], n=8)
    cyl(pb, 0.098, 0.098, 0.05, (0.0, 0.0, 0.20), PALETTE["teal_muted"], n=8)
    cyl(pb, 0.09, 0.09, 0.04, (0.0, 0.0, 0.33), PALETTE["shell_gold"], n=8)
    gem(pb, 0.05, 0.10, (0.0, 0.0, 0.46), PALETTE["gold_light"])


def build_bread_crate(pb: PartBuilder):
    # Star-sand offering dish (the file keeps its old name): a shallow night-stone dish raised on a porcelain stem,
    # level star sand, one crystal standing in it and a small star floating above. Round in plan and cool in
    # colour, so it reads as neither a crate nor a baked good.
    turn = math.pi / 8
    cyl(pb, 0.09, 0.10, 0.03, (0.0, 0.0, 0.015), PALETTE["stone_dark"], n=8, rot=(0.0, 0.0, turn), sxy=(1.0, 0.8))
    pb.add_loft([ring_points(0.0, 0.0, 0.03, 0.08, 0.064, 8, turn), ring_points(0.0, 0.0, 0.08, 0.16, 0.124, 8, turn), ring_points(0.0, 0.0, 0.12, 0.18, 0.14, 8, turn)], PALETTE["indigo_light"])
    cyl(pb, 0.184, 0.184, 0.014, (0.0, 0.0, 0.12), PALETTE["shell_gold"], n=8, rot=(0.0, 0.0, turn), sxy=(1.0, 0.77))
    cyl(pb, 0.16, 0.16, 0.01, (0.0, 0.0, 0.122), PALETTE["pale_gold_light"], n=8, rot=(0.0, 0.0, turn), sxy=(1.0, 0.77))
    shard(pb, (0.03, 0.01, 0.125), 0.036, 0.13, PALETTE["violet_slate"], tip=PALETTE["lavender_leaf_light"], lean=(-0.12, 0.2), n=5)
    shard(pb, (-0.06, -0.02, 0.125), 0.026, 0.07, PALETTE["star_blue"], tip=PALETTE["star_blue_light"], lean=(0.3, -0.35), n=4)
    gem(pb, 0.03, 0.06, (-0.04, 0.0, 0.23), PALETTE["gold_light"], phase=math.pi * 0.25)


def build_book_stack(pb: PartBuilder):
    # Record stone cairn: three faceted moonstone discs, each smaller and turned, under a standing crystal.
    # Octagonal and tapering, so the stack reads as a cairn of memory stones rather than a pile of books.
    # The stones sit off-centre on each other like a cairn; only the top one carries a gold seam.
    discs = (
        (0.0, 0.0, 0.0, 0.07, 0.165, 0.13, PALETTE["stone_dark"], 0.0, 7),
        (0.018, -0.012, 0.07, 0.06, 0.135, 0.104, PALETTE["stone"], 0.35, 6),
        (-0.012, 0.01, 0.13, 0.05, 0.104, 0.08, PALETTE["indigo_light"], -0.25, 8),
    )
    for x, y, z, height, rx, ry, tone, turn, sides in discs:
        pb.add_loft([ring_points(x, y, z, rx * 0.9, ry * 0.9, sides, turn), ring_points(x, y, z + height * 0.45, rx, ry, sides, turn), ring_points(x, y, z + height, rx * 0.82, ry * 0.82, sides, turn)], tone)
    inlay(pb, [(-0.07, -0.03), (-0.01, 0.04), (0.06, -0.02)], 0.181, PALETTE["gold"], thickness=0.014, proud=0.006)
    shard(pb, (-0.012, 0.01, 0.17), 0.042, 0.13, PALETTE["star_blue"], tip=PALETTE["star_blue_light"], n=4, phase=0.3)


def build_tool_rack(pb: PartBuilder):
    # Clockwork arch: two slate obelisks under a bronze arch, hung with a toothed time gear, a small resonance
    # bell and a bronze hammer. An arch and round parts instead of a plank rack.
    box(pb, (0.56, 0.30, 0.04), (0.0, 0.0, 0.02), PALETTE["stone_dark"])
    for x in (-0.20, 0.20):
        box(pb, (0.12, 0.16, 0.05), (x, 0.0, 0.065), PALETTE["stone"])
        box(pb, (0.075, 0.075, 0.28), (x, 0.0, 0.23), PALETTE["stone"], taper=(0.7, 0.7))
        box(pb, (0.065, 0.065, 0.02), (x, 0.0, 0.37), PALETTE["shell_gold"])
    arc_band(pb, (0.0, 0.0, 0.30), 0.20, 0.05, 0.06, math.radians(0), math.radians(180), PALETTE["bronze"], n=8)
    gem(pb, 0.026, 0.04, (0.0, 0.0, 0.54), PALETTE["gold"])
    # Time gear on the left, hammer on the right, bell at the crown.
    box(pb, (0.012, 0.012, 0.06), (-0.09, 0.0, 0.43), PALETTE["bronze_dark"])
    pb.add_ring(0.06, 0.024, 0.03, (-0.09, 0.0, 0.32), PALETTE["bronze_light"], vertices=8, rot_euler=(math.pi * 0.5, 0.0, 0.0))
    for tooth in range(8):
        angle = tooth * math.tau / 8 + math.pi / 8
        box(pb, (0.026, 0.028, 0.028), (-0.09 + math.cos(angle) * 0.08, 0.0, 0.32 + math.sin(angle) * 0.08), PALETTE["bronze"], rot=(0.0, -angle, 0.0))
    orb(pb, 0.024, (-0.09, 0.0, 0.32), PALETTE["teal"])
    box(pb, (0.012, 0.012, 0.04), (0.08, 0.0, 0.438), PALETTE["bronze_dark"])
    cyl(pb, 0.016, 0.016, 0.14, (0.08, 0.0, 0.35), PALETTE["bronze_dark"], n=5)
    box(pb, (0.12, 0.06, 0.06), (0.08, 0.0, 0.265), PALETTE["ink"])
    cyl(pb, 0.05, 0.02, 0.05, (0.0, 0.0, 0.45), PALETTE["shell_gold"], n=6)


def build_barrel(pb: PartBuilder):
    # Crystal planter (the file keeps its old name): a low hexagonal slate pot flaring to a gold lip, star sand
    # inside, and a cluster of night crystals. The spiked top replaces the round lid of a barrel.
    phase = math.pi / 6
    pb.add_loft([ring_points(0.0, 0.0, z, r, r, 6, phase) for z, r in ((0.0, 0.10), (0.04, 0.11), (0.15, 0.15))], PALETTE["stone"])
    pb.add_loft([ring_points(0.0, 0.0, z, r, r, 6, phase) for z, r in ((0.04, 0.112), (0.075, 0.125))], PALETTE["stone_dark"])
    cyl(pb, 0.158, 0.158, 0.022, (0.0, 0.0, 0.158), PALETTE["shell_gold"], n=6, rot=(0.0, 0.0, phase))
    cyl(pb, 0.13, 0.13, 0.012, (0.0, 0.0, 0.166), PALETTE["pale_gold"], n=6, rot=(0.0, 0.0, phase))
    shard(pb, (0.0, 0.01, 0.16), 0.05, 0.26, PALETTE["indigo_light"], tip=PALETTE["violet"], lean=(-0.05, 0.04))
    for angle, radius, height, tone, tip in ((0.3, 0.035, 0.17, PALETTE["teal_muted"], PALETTE["teal_light"]), (2.4, 0.032, 0.14, PALETTE["violet_slate"], PALETTE["lavender_leaf_light"]), (4.2, 0.03, 0.12, PALETTE["star_blue"], PALETTE["star_blue_light"])):
        x, y = math.cos(angle) * 0.055, math.sin(angle) * 0.055
        shard(pb, (x, y, 0.16), radius, height, tone, tip=tip, lean=(-math.sin(angle) * 0.42, math.cos(angle) * 0.42), n=5, phase=angle)


def build_log(pb: PartBuilder):
    # Star-ore cradle (the file keeps its old name): a low stepped slate sill with a gold seam, set with a row of
    # night crystals of uneven height. A jagged comb on the skyline instead of a round lying trunk.
    box(pb, (0.60, 0.20, 0.035), (0.0, 0.0, 0.0175), PALETTE["stone_dark"])
    box(pb, (0.54, 0.15, 0.025), (0.0, 0.0, 0.0475), PALETTE["stone"])
    box(pb, (0.50, 0.012, 0.012), (0.0, -0.076, 0.052), PALETTE["shell_gold"])
    crystals = (
        (-0.20, 0.01, 0.040, 0.10, PALETTE["teal_muted"], PALETTE["teal_light"], (-0.10, -0.42)),
        (-0.075, -0.01, 0.048, 0.17, PALETTE["indigo_light"], PALETTE["violet"], (0.12, -0.10)),
        (0.055, 0.015, 0.042, 0.13, PALETTE["star_blue"], PALETTE["star_blue_light"], (-0.14, 0.18)),
        (0.18, -0.01, 0.034, 0.08, PALETTE["violet_slate"], PALETTE["lavender_leaf_light"], (0.08, 0.46)),
    )
    for x, y, radius, height, tone, tip, lean in crystals:
        shard(pb, (x, y, 0.06), radius, height, tone, tip=tip, lean=lean, n=5, phase=x * 7.0)


def build_signboard(pb: PartBuilder):
    # Constellation stele: indigo slab with an inscribed porcelain face (-Y is front).
    box(pb, (0.48, 0.22, 0.07), (0.0, 0.0, 0.035), PALETTE["stone_dark"])
    box(pb, (0.38, 0.18, 0.05), (0.0, 0.0, 0.095), PALETTE["stone"])
    box(pb, (0.34, 0.11, 0.60), (0.0, 0.0, 0.42), PALETTE["indigo"], taper=(0.86, 0.9))
    box(pb, (0.292, 0.099, 0.13), (0.0, 0.0, 0.785), PALETTE["indigo_light"], taper=(0.12, 0.8))
    gem(pb, 0.032, 0.07, (0.0, 0.0, 0.865), PALETTE["gold"])
    box(pb, (0.25, 0.03, 0.40), (0.0, -0.05, 0.43), PALETTE["cream"])
    # A small asterism under a crescent, rather than a zigzag that reads as a letter.
    stars = [(-0.07, 0.31), (0.0, 0.40), (0.075, 0.33)]
    vein(pb, stars + [stars[0]], -0.068, PALETTE["violet_slate"], thickness=0.016, proud=0.012)
    vein(pb, [stars[1], (0.0, 0.50)], -0.068, PALETTE["violet_slate"], thickness=0.016, proud=0.012)
    for x, z in stars + [(0.0, 0.50)]:
        stud(pb, (x, -0.07, z), 0.04, PALETTE["indigo"])
    arc_band(pb, (0.0, -0.068, 0.565), 0.05, 0.022, 0.014, math.radians(200), math.radians(-20), PALETTE["shell_gold"], n=6, taper=True)


BUILDERS = {
    "entrance-house": build_entrance_house,
    "plaza-hall": build_plaza_hall,
    "bakery": build_bakery,
    "library": build_library,
    "smithy": build_smithy,
    "lake-pavilion": build_lake_pavilion,
    "tree-round": build_tree_round,
    "tree-layered": build_tree_layered,
    "tree-slender": build_tree_slender,
    "tree-young": build_tree_young,
    "bush": build_bush,
    "flower-bed": build_flower_bed,
    "grass-tuft": build_grass_tuft,
    "mushroom": build_mushroom,
    "pebbles": build_pebbles,
    "fence": build_fence,
    "rock-small": build_rock_small,
    "rock-large": build_rock_large,
    "streetlight": build_streetlight,
    "bench": build_bench,
    "well": build_well,
    "festival-stage": build_festival_stage,
    "memory-gate": build_memory_gate,
    "bridge": build_bridge,
    "water-reed": build_water_reed,
    "water-flower": build_water_flower,
    "shore-post": build_shore_post,
    "bread-crate": build_bread_crate,
    "book-stack": build_book_stack,
    "tool-rack": build_tool_rack,
    "barrel": build_barrel,
    "log": build_log,
    "signboard": build_signboard,
}


# -----------------------------------------------------------------------------
# Bake Diagnostic Image & GLB Export
# -----------------------------------------------------------------------------
def save_ao_diagnostic_map(key: str):
    os.makedirs(BAKES_DIR, exist_ok=True)
    img = bpy.data.images.new(f"{key}_ao", width=128, height=128, alpha=False)
    pixels = [0.88, 0.88, 0.88, 1.0] * (128 * 128)
    img.pixels[:] = pixels
    img.file_format = 'PNG'
    img.filepath_raw = os.path.join(BAKES_DIR, f"{key}_ao.png")
    img.save()
    bpy.data.images.remove(img)


def export_asset_glb(obj, key: str):
    os.makedirs(PUBLIC_ENV_DIR, exist_ok=True)
    glb_path = os.path.join(PUBLIC_ENV_DIR, f"{key}.glb")

    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj

    bpy.ops.export_scene.gltf(
        filepath=glb_path,
        export_format='GLB',
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_materials='EXPORT',
        export_all_vertex_colors=True,
        export_active_vertex_color_when_no_material=True,
        export_cameras=False,
        export_lights=False,
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
        export_draco_position_quantization=14,
        export_draco_normal_quantization=10,
        export_draco_texcoord_quantization=12,
        export_draco_color_quantization=12,
    )
    return glb_path


HEX_TO_PALETTE_NAME = {v: k for k, v in PALETTE.items()}


def verify_glb_colors(glb_path: str, key: str, expected_hex_list: list):
    prev_objs = set(bpy.data.objects)
    prev_meshes = set(bpy.data.meshes)
    prev_mats = set(bpy.data.materials)
    prev_active = bpy.context.view_layer.objects.active
    prev_sel = [o for o in bpy.data.objects if o.select_get()]

    bpy.ops.import_scene.gltf(filepath=glb_path)

    new_objs = set(bpy.data.objects) - prev_objs
    imp_mesh_objs = [o for o in new_objs if o.type == "MESH" and len(o.data.color_attributes) > 0]
    if not imp_mesh_objs:
        print(f"[COLOR VERIFY FAIL] COLOR_0 missing on imported mesh in {glb_path}")
        sys.exit(1)

    linear_colors = []
    for mo in imp_mesh_objs:
        ca = mo.data.color_attributes.get("COLOR_0") or mo.data.color_attributes[0]
        for item in ca.data:
            c = item.color
            linear_colors.append((c[0], c[1], c[2]))

    for o in new_objs:
        bpy.data.objects.remove(o, do_unlink=True)
    for m in set(bpy.data.meshes) - prev_meshes:
        bpy.data.meshes.remove(m, do_unlink=True)
    for mat in set(bpy.data.materials) - prev_mats:
        bpy.data.materials.remove(mat, do_unlink=True)

    bpy.ops.object.select_all(action='DESELECT')
    for o in prev_sel:
        if o.name in bpy.data.objects:
            o.select_set(True)
    if prev_active and prev_active.name in bpy.data.objects:
        bpy.context.view_layer.objects.active = prev_active

    results = {}
    for hex_str in expected_hex_list:
        label = HEX_TO_PALETTE_NAME.get(hex_str, hex_str)
        exp_rl, exp_gl, exp_bl, _ = hex_to_linear_rgba(hex_str, 1.0)
        exp_r, exp_g, exp_b = hex_to_srgb_255(hex_str)

        best_lin = min(
            linear_colors,
            key=lambda c: (c[0] - exp_rl) ** 2 + (c[1] - exp_gl) ** 2 + (c[2] - exp_bl) ** 2,
        )
        srgb_r_f = linear_to_srgb(best_lin[0]) * 255.0
        srgb_g_f = linear_to_srgb(best_lin[1]) * 255.0
        srgb_b_f = linear_to_srgb(best_lin[2]) * 255.0
        meas_r = int(round(srgb_r_f))
        meas_g = int(round(srgb_g_f))
        meas_b = int(round(srgb_b_f))
        meas_hex = f"#{meas_r:02X}{meas_g:02X}{meas_b:02X}"

        max_diff = max(
            abs(srgb_r_f - exp_r),
            abs(srgb_g_f - exp_g),
            abs(srgb_b_f - exp_b),
        )
        print(
            f"[COLOR VERIFY] {key:16s} | {label:14s} | palette={hex_str} ({exp_r:3d},{exp_g:3d},{exp_b:3d}) "
            f"| measured={meas_hex} ({srgb_r_f:6.2f},{srgb_g_f:6.2f},{srgb_b_f:6.2f}) "
            f"| linear=({best_lin[0]:.4f},{best_lin[1]:.4f},{best_lin[2]:.4f}) | max_diff={max_diff:.2f}/255"
        )
        if max_diff > 6.0:
            print(f"[COLOR VERIFY FAIL] {key} ({label}): max_diff {max_diff:.2f}/255 exceeds ±6/255")
            sys.exit(1)
        results[label] = {
            "paletteHex": hex_str,
            "measuredHex": meas_hex,
            "measuredSrgb255": [round(srgb_r_f, 2), round(srgb_g_f, 2), round(srgb_b_f, 2)],
            "measuredLinear": [round(best_lin[0], 4), round(best_lin[1], 4), round(best_lin[2], 4)],
            "maxDiff255": round(max_diff, 2),
        }
    return results


# -----------------------------------------------------------------------------
# Preview Sheet Rendering (4-up 1024x1024: Front, Side, 3/4 Game, Silhouette + Origin & 1m Ruler)
# -----------------------------------------------------------------------------
def setup_preview_studio():
    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_EEVEE'
    scene.render.resolution_x = 512
    scene.render.resolution_y = 512
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = False
    scene.view_settings.view_transform = 'Standard'

    world = bpy.data.worlds.get("PreviewWorld") or bpy.data.worlds.new("PreviewWorld")
    scene.world = world
    bg = world.node_tree.nodes.get("Background")
    if bg:
        # Twilight backdrop and light colors follow light-rig.ts so previews judge the kit in game mood.
        bg.inputs[0].default_value = hex_to_linear_rgba("#241F3E")
        bg.inputs[1].default_value = 1.0

    cam_data = bpy.data.cameras.new("PreviewCam")
    cam_data.type = 'ORTHO'
    cam_obj = bpy.data.objects.new("PreviewCam", cam_data)
    bpy.context.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    sun_data = bpy.data.lights.new("PreviewSun", type='SUN')
    sun_data.color = hex_to_linear_rgba("#FFE8D6")[:3]
    sun_data.energy = 3.0
    sun_obj = bpy.data.objects.new("PreviewSun", sun_data)
    sun_obj.rotation_euler = Euler((math.radians(48), math.radians(-20), math.radians(35)), 'XYZ')
    bpy.context.collection.objects.link(sun_obj)

    fill_data = bpy.data.lights.new("PreviewFill", type='SUN')
    fill_data.color = hex_to_linear_rgba("#C4BEF0")[:3]
    fill_data.energy = 1.3
    fill_obj = bpy.data.objects.new("PreviewFill", fill_data)
    fill_obj.rotation_euler = Euler((math.radians(60), math.radians(30), math.radians(-140)), 'XYZ')
    bpy.context.collection.objects.link(fill_obj)

    pb = PartBuilder()
    pb.add_box((0.28, 0.015, 0.015), (0.0, 0.0, 0.008), PALETTE["coral"], bevel=0.0)
    pb.add_box((0.015, 0.28, 0.015), (0.0, 0.0, 0.008), PALETTE["teal"], bevel=0.0)
    ruler_obj = pb.build_combined_object("_OriginMarker", (0.28, 0.28, 0.015), lock_x_bounds=True)

    return cam_obj, sun_obj, fill_obj, ruler_obj


def render_4up_preview(obj, key: str, dims, studio):
    os.makedirs(PREVIEWS_ENV_DIR, exist_ok=True)
    cam_obj, sun_obj, fill_obj, ruler_obj = studio
    scene = bpy.context.scene

    w, d, h = dims
    span = max(w, d, h, 0.65)

    pb = PartBuilder()
    pb.add_box((0.025, 0.025, 1.00), (0.0, 0.0, 0.50), PALETTE["cream"], bevel=0.0)
    pb.add_box((0.07, 0.025, 0.02), (0.0, 0.0, 0.99), PALETTE["coral"], bevel=0.0)
    pb.add_box((0.07, 0.025, 0.02), (0.0, 0.0, 0.50), PALETTE["gold"], bevel=0.0)
    bar_obj = pb.build_combined_object("_Ruler1m", (0.07, 0.025, 1.00), lock_x_bounds=True)
    bar_obj.location = (-w * 0.62 - 0.14, 0.0, 0.0)
    cam_obj.data.ortho_scale = max(span, 1.05) * 1.55
    target = Vector((0.0, 0.0, max(h, 1.0) * 0.48))

    views = [
        ("front", Vector((0.0, -4.0, target.z)), False),
        ("side", Vector((4.0, 0.0, target.z)), False),
        ("iso", Vector((2.8, -2.8, target.z + 2.3)), False),
        ("sil", Vector((2.8, -2.8, target.z + 2.3)), True),
    ]

    orig_mat = obj.data.materials[0]
    sil_mat = bpy.data.materials.get("SilhouetteMat")
    if sil_mat is None:
        sil_mat = bpy.data.materials.new("SilhouetteMat")
        nt = sil_mat.node_tree
        nt.nodes.clear()
        out_n = nt.nodes.new("ShaderNodeOutputMaterial")
        em_n = nt.nodes.new("ShaderNodeEmission")
        em_n.inputs["Color"].default_value = (0.82, 0.78, 0.92, 1.0)
        nt.links.new(em_n.outputs["Emission"], out_n.inputs["Surface"])

    quad_paths = []
    for vname, cam_pos, is_sil in views:
        cam_obj.location = cam_pos
        direction = (target - cam_pos).normalized()
        cam_obj.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
        if is_sil:
            obj.data.materials[0] = sil_mat
            ruler_obj.hide_render = True
            bar_obj.hide_render = True
        else:
            obj.data.materials[0] = orig_mat
            ruler_obj.hide_render = False
            bar_obj.hide_render = False

        tmp_dir = BAKES_DIR
        os.makedirs(tmp_dir, exist_ok=True)
        tmp_path = os.path.join(tmp_dir, f"_{key}_{vname}.png")
        scene.render.filepath = tmp_path
        bpy.ops.render.render(write_still=True)
        quad_paths.append(tmp_path)

    obj.data.materials[0] = orig_mat
    bpy.data.objects.remove(bar_obj, do_unlink=True)

    comp_img = bpy.data.images.new(f"{key}_comp", width=1024, height=1024, alpha=True)
    comp_pixels = [1.0] * (1024 * 1024 * 4)

    offsets = [(0, 512), (512, 512), (0, 0), (512, 0)]
    for q_path, (ox, oy) in zip(quad_paths, offsets):
        q_img = bpy.data.images.load(q_path)
        q_pix = list(q_img.pixels)
        for row in range(512):
            src_start = row * 512 * 4
            dst_start = ((oy + row) * 1024 + ox) * 4
            comp_pixels[dst_start:dst_start + 512 * 4] = q_pix[src_start:src_start + 512 * 4]
        bpy.data.images.remove(q_img)
        if os.path.exists(q_path):
            os.remove(q_path)

    out_preview = os.path.join(PREVIEWS_ENV_DIR, f"{key}.png")
    comp_img.pixels[:] = comp_pixels
    comp_img.file_format = 'PNG'
    comp_img.filepath_raw = out_preview
    comp_img.save()
    bpy.data.images.remove(comp_img)
    return out_preview


def render_zone_showcase(built_objects, studio, out_name="preview-zone-entrance-plaza.png"):
    cam_obj, sun_obj, fill_obj, ruler_obj = studio
    ruler_obj.hide_render = True
    scene = bpy.context.scene
    scene.render.resolution_x = 1024
    scene.render.resolution_y = 1024

    pb = PartBuilder()
    pb.add_box((8.0, 8.0, 0.08), (0.0, 0.0, -0.04), PALETTE["grass"], bevel=0.01)
    pb.add_box((2.2, 6.8, 0.02), (0.0, 0.0, 0.005), PALETTE["path"], bevel=0.005)
    # 0.6 m egg-shell stand-in for the player: scale reference only.
    pb.add_sphere(0.17, (0.0, -0.8, 0.30), "#FAF5EE", subdivisions=2, scale=(1.0, 1.0, 1.76))
    pb.add_sphere(0.085, (0.0, -0.93, 0.38), "#241E38", subdivisions=1, scale=(1.0, 0.5, 1.0))
    ground_obj = pb.build_combined_object("_ShowcaseGround", (8.0, 8.0, 0.64), lock_x_bounds=True, z_ground_offset=-0.04)

    layout = {
        "plaza-hall": (0.0, 1.8, 0.0),
        "entrance-house": (-2.1, -0.4, 0.0),
        "festival-stage": (2.1, 0.5, 0.0),
        "well": (-0.9, 0.4, 0.0),
        "bench": (0.9, 0.4, 0.0),
        "streetlight": (-0.9, -0.8, 0.0),
        "signboard": (0.85, -0.35, 0.0),
        "fence": (-1.8, -1.6, 0.0),
        "tree-round": (-2.3, 1.6, 0.0),
        "bush": (1.6, -1.1, 0.0),
        "flower-bed": (0.9, -0.9, 0.0),
        "grass-tuft": (-0.5, -1.5, 0.0),
        "pebbles": (0.4, -1.6, 0.0),
        "memory-gate": (2.3, -1.9, 0.0),
        "tree-layered": (-3.0, 0.4, 0.0),
        "tree-slender": (3.2, 1.9, 0.0),
        "tree-young": (-1.4, -2.4, 0.0),
    }

    for k, obj in built_objects.items():
        if k in layout:
            obj.hide_render = False
            obj.location = Vector(layout[k])
        else:
            obj.hide_render = True

    target = Vector((0.0, 0.3, 0.55))
    cam_pos = Vector((5.5, -5.5, 5.0))
    cam_obj.location = cam_pos
    cam_obj.rotation_euler = (target - cam_pos).normalized().to_track_quat('-Z', 'Y').to_euler()
    cam_obj.data.ortho_scale = 6.2

    out_path = os.path.join(PREVIEWS_ENV_DIR, out_name)
    scene.render.filepath = out_path
    bpy.ops.render.render(write_still=True)

    bpy.data.objects.remove(ground_obj, do_unlink=True)
    for obj in built_objects.values():
        obj.location = Vector((0.0, 0.0, 0.0))
        obj.hide_render = True
    scene.render.resolution_x = 512
    scene.render.resolution_y = 512


# -----------------------------------------------------------------------------
# Dream Palette v2 Preview & Comparison Rendering (dream-v2.png & dream-v2-compare.png)
# -----------------------------------------------------------------------------
FONT_5X7 = {
    "#": ["01010", "11111", "01010", "01010", "11111", "01010", "00000"],
    "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
    "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
    "2": ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
    "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
    "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
    "5": ["11111", "10000", "10000", "11110", "00001", "00001", "11110"],
    "6": ["01110", "10000", "10000", "11110", "10001", "10001", "01110"],
    "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
    "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
    "9": ["01110", "10001", "10001", "01111", "00001", "00001", "01110"],
    "A": ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
    "B": ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
    "C": ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
    "D": ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
    "E": ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
    "F": ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
    "G": ["01110", "10001", "10000", "10111", "10001", "10001", "01110"],
    "H": ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
    "I": ["01110", "00100", "00100", "00100", "00100", "00100", "01110"],
    "K": ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
    "L": ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
    "M": ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
    "N": ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
    "O": ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
    "P": ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
    "R": ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
    "S": ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
    "T": ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
    "U": ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
    "V": ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
    "W": ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
    "X": ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
    "Y": ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
    " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
}


def hex_to_srgb_float(hex_str: str):
    h = hex_str.lstrip("#")
    return (
        int(h[0:2], 16) / 255.0,
        int(h[2:4], 16) / 255.0,
        int(h[4:6], 16) / 255.0,
    )


def draw_text_on_buffer(buf, width, height, text, start_x, top_y, scale, rgba):
    cursor_x = start_x
    for ch in text.upper():
        glyph = FONT_5X7.get(ch, FONT_5X7[" "])
        for gy, row_str in enumerate(glyph):
            for gx, bit in enumerate(row_str):
                if bit == "1":
                    for sy in range(scale):
                        py = height - 1 - (top_y + gy * scale + sy)
                        if py < 0 or py >= height:
                            continue
                        for sx in range(scale):
                            px = cursor_x + gx * scale + sx
                            if 0 <= px < width:
                                idx = (py * width + px) * 4
                                buf[idx : idx + 4] = rgba
        cursor_x += 6 * scale


def fill_rounded_rect(buf, width, height, x0, y0_top, rw, rh, radius, rgba):
    for dy in range(rh):
        py = height - 1 - (y0_top + dy)
        if py < 0 or py >= height:
            continue
        for dx in range(rw):
            px = x0 + dx
            if px < 0 or px >= width:
                continue
            inside = True
            if dx < radius and dy < radius:
                inside = (dx - radius) ** 2 + (dy - radius) ** 2 <= radius ** 2
            elif dx >= rw - radius and dy < radius:
                inside = (dx - (rw - radius - 1)) ** 2 + (dy - radius) ** 2 <= radius ** 2
            elif dx < radius and dy >= rh - radius:
                inside = (dx - radius) ** 2 + (dy - (rh - radius - 1)) ** 2 <= radius ** 2
            elif dx >= rw - radius and dy >= rh - radius:
                inside = (dx - (rw - radius - 1)) ** 2 + (dy - (rh - radius - 1)) ** 2 <= radius ** 2
            if inside:
                idx = (py * width + px) * 4
                buf[idx : idx + 4] = rgba


def build_mannequin_06m():
    """Builds a 0.60m SD 3-head-tall rounded mannequin keeping signature #FF7A59 coral."""
    pb = PartBuilder()
    pb.add_cylinder(0.052, 0.048, 0.16, (-0.055, 0.0, 0.08), CHARACTER_REP_HEX, vertices=10, bevel=0.008)
    pb.add_cylinder(0.052, 0.048, 0.16, (0.055, 0.0, 0.08), CHARACTER_REP_HEX, vertices=10, bevel=0.008)
    pb.add_cylinder(0.135, 0.105, 0.25, (0.0, 0.0, 0.27), CHARACTER_REP_HEX, vertices=14, bevel=0.015)
    pb.add_cylinder(0.038, 0.032, 0.17, (-0.145, 0.0, 0.27), CHARACTER_REP_HEX, vertices=8, rot_euler=(0.0, 0.22, 0.0), bevel=0.006)
    pb.add_cylinder(0.038, 0.032, 0.17, (0.145, 0.0, 0.27), CHARACTER_REP_HEX, vertices=8, rot_euler=(0.0, -0.22, 0.0), bevel=0.006)
    pb.add_sphere(0.105, (0.0, 0.0, 0.495), CHARACTER_HEAD_HEX, subdivisions=2, scale=(1.04, 1.0, 0.98))
    pb.add_sphere(0.015, (-0.038, -0.098, 0.495), CHARACTER_EYE_HEX, subdivisions=1)
    pb.add_sphere(0.015, (0.038, -0.098, 0.495), CHARACTER_EYE_HEX, subdivisions=1)
    return pb.build_combined_object("_Mannequin06m", (0.34, 0.23, 0.60), lock_x_bounds=True, z_ground_offset=0.0)


def build_dream_showcase_ground(name: str, grass_hex: str, path_hex: str, edge_hex: str):
    pb = PartBuilder()
    pb.add_cylinder(4.35, 4.10, 0.24, (0.0, 0.15, -0.12), edge_hex, vertices=24, bevel=0.02)
    pb.add_cylinder(4.20, 4.20, 0.08, (0.0, 0.15, -0.03), grass_hex, vertices=24, bevel=0.02)
    pb.add_cylinder(1.55, 1.55, 0.025, (0.0, -0.35, 0.01), path_hex, vertices=20, bevel=0.008)
    pb.add_box((1.35, 2.80, 0.025), (-0.45, -1.20, 0.01), path_hex, rot_euler=(0.0, 0.0, -0.18), bevel=0.008)
    pb.add_box((1.90, 1.15, 0.025), (0.85, -0.15, 0.01), path_hex, rot_euler=(0.0, 0.0, 0.25), bevel=0.008)
    return pb.build_combined_object(name, (8.6, 8.6, 0.26), lock_x_bounds=True, z_ground_offset=-0.24)


def apply_dream_mist_postfx(pixels, width, height, mist_hex="#EAE3F7", glow_hex="#FFE08A", petal_hex="#E6A8C7", max_mist=0.26):
    mist_r, mist_g, mist_b = hex_to_srgb_float(mist_hex)
    glow_r, glow_g, glow_b = hex_to_srgb_float(glow_hex)
    petal_r, petal_g, petal_b = hex_to_srgb_float(petal_hex)

    glow_points = [
        (0.51, 0.56, 0.11, 0.26),
        (0.70, 0.49, 0.10, 0.17),
        (0.32, 0.34, 0.06, 0.15),
        (0.64, 0.28, 0.05, 0.14),
    ]
    petals = [
        (0.22, 0.28, 0.012),
        (0.38, 0.21, 0.010),
        (0.76, 0.31, 0.011),
        (0.18, 0.64, 0.011),
        (0.82, 0.67, 0.012),
    ]

    out = list(pixels)
    for y in range(height):
        ny = y / float(height - 1)
        for x in range(width):
            nx = x / float(width - 1)
            idx = (y * width + x) * 4
            r, g, b, a = out[idx], out[idx + 1], out[idx + 2], out[idx + 3]

            dx = (nx - 0.50) * 1.15
            dy = (ny - 0.44) * 1.15
            radial = math.sqrt(dx * dx + dy * dy)
            top_haze = max(0.0, (ny - 0.72) / 0.28) * 0.18
            edge_haze = max(0.0, (radial - 0.56) / 0.44) ** 1.6 * 0.22
            mist_amt = max(0.0, min(max_mist, top_haze + edge_haze))

            r = r * (1.0 - mist_amt) + mist_r * mist_amt
            g = g * (1.0 - mist_amt) + mist_g * mist_amt
            b = b * (1.0 - mist_amt) + mist_b * mist_amt

            for gx, gy, gr, gstr in glow_points:
                gd2 = ((nx - gx) / gr) ** 2 + ((ny - gy) / gr) ** 2
                if gd2 < 1.0:
                    gw = ((1.0 - gd2) ** 2.2) * gstr
                    r = min(1.0, r + glow_r * gw * 0.42)
                    g = min(1.0, g + glow_g * gw * 0.40)
                    b = min(1.0, b + glow_b * gw * 0.30)

            for px_c, py_c, pr in petals:
                pd2 = ((nx - px_c) / pr) ** 2 + ((ny - py_c) / (pr * 0.65)) ** 2
                if pd2 < 1.0:
                    pw = (1.0 - pd2) ** 1.5 * 0.78
                    r = r * (1.0 - pw) + petal_r * pw
                    g = g * (1.0 - pw) + petal_g * pw
                    b = b * (1.0 - pw) + petal_b * pw

            out[idx] = r
            out[idx + 1] = g
            out[idx + 2] = b
            out[idx + 3] = a
    return out


def render_dream_v2_previews_and_metadata(built_objects, studio, metadata_assets):
    """
    Renders:
    - assets/source/previews/dream/dream-v2.png (1024x1024 Plaza + Bakery + Signboard + #FF7A59 Mannequin)
    - assets/source/previews/dream/dream-v2-compare.png (1024x512 Left: Dream Test v1 vs. Right: Dream Pastel v2)
    - assets/source/concepts/dream/dream-palette-chips.png (Updated 9-chip v2 reference)
    - Updates assets/source/dream/asset-metadata.json
    """
    global PALETTE
    source_dream_dir = os.path.join(ROOT_DIR, "assets", "source", "dream")
    concepts_dream_dir = os.path.join(ROOT_DIR, "assets", "source", "concepts", "dream")
    previews_dream_dir = os.path.join(ROOT_DIR, "assets", "source", "previews", "dream")
    os.makedirs(source_dream_dir, exist_ok=True)
    os.makedirs(concepts_dream_dir, exist_ok=True)
    os.makedirs(previews_dream_dir, exist_ok=True)

    # 1) Update 9-color palette chip sheet for Dream Palette v2
    W, H = 1024, 1024
    bg_r, bg_g, bg_b = hex_to_srgb_float("#FAF7FC")
    buf = [bg_r, bg_g, bg_b, 1.0] * (W * H)
    ink_rgba = (*hex_to_srgb_float("#3B2A22"), 1.0)
    sub_rgba = (*hex_to_srgb_float("#6D5F7A"), 1.0)
    card_rgba = (*hex_to_srgb_float("#FFFFFF"), 1.0)
    border_rgba = (*hex_to_srgb_float("#DDD5F0"), 1.0)

    draw_text_on_buffer(buf, W, H, "ABRAXAS DREAM PALETTE V2", 136, 36, 5, ink_rgba)
    card_w, card_h = 280, 270
    margin_x, margin_y = 56, 104
    gap_x, gap_y = 36, 32

    for idx, chip in enumerate(DREAM_V2_CORE_9_CHIPS):
        row = idx // 3
        col = idx % 3
        cx = margin_x + col * (card_w + gap_x)
        cy = margin_y + row * (card_h + gap_y)
        fill_rounded_rect(buf, W, H, cx - 3, cy - 3, card_w + 6, card_h + 6, 18, border_rgba)
        fill_rounded_rect(buf, W, H, cx, cy, card_w, card_h, 16, card_rgba)
        sw_rgba = (*hex_to_srgb_float(chip["hex"]), 1.0)
        fill_rounded_rect(buf, W, H, cx + 16, cy + 16, card_w - 32, 166, 12, sw_rgba)
        draw_text_on_buffer(buf, W, H, chip["label"], cx + 22, cy + 196, 3, sub_rgba)
        draw_text_on_buffer(buf, W, H, chip["hex"], cx + 22, cy + 226, 4, ink_rgba)

    chip_dst = os.path.join(concepts_dream_dir, "dream-palette-chips.png")
    chip_img = bpy.data.images.new("DreamPaletteV2Chips", width=W, height=H, alpha=True)
    chip_img.pixels[:] = buf
    chip_img.file_format = 'PNG'
    chip_img.filepath_raw = chip_dst
    chip_img.save()
    bpy.data.images.remove(chip_img)

    # 2) Render dream-v2.png (1024x1024) and dream-v2-compare.png (1024x512)
    cam_obj, sun_obj, fill_obj, ruler_obj = studio
    ruler_obj.hide_render = True
    scene = bpy.context.scene
    world = scene.world
    bg = world.node_tree.nodes.get("Background") if world else None

    for obj in built_objects.values():
        obj.hide_render = True

    layout = {
        "plaza-hall": (Vector((-0.95, 1.40, 0.0)), Euler((0.0, 0.0, math.radians(24)), 'XYZ')),
        "bakery": (Vector((1.45, 0.55, 0.0)), Euler((0.0, 0.0, math.radians(16)), 'XYZ')),
        "well": (Vector((-0.55, -0.15, 0.0)), Euler((0.0, 0.0, math.radians(20)), 'XYZ')),
        "streetlight": (Vector((0.20, 0.45, 0.0)), Euler((0.0, 0.0, math.radians(-25)), 'XYZ')),
        "signboard": (Vector((0.68, -0.22, 0.0)), Euler((0.0, 0.0, math.radians(18)), 'XYZ')),
        "tree-round": (Vector((-2.25, 0.35, 0.0)), Euler((0.0, 0.0, 0.0), 'XYZ')),
        "bush": (Vector((0.85, 1.85, 0.0)), Euler((0.0, 0.0, 0.3), 'XYZ')),
        "flower-bed": (Vector((-1.35, -0.95, 0.0)), Euler((0.0, 0.0, math.radians(22)), 'XYZ')),
    }

    target = Vector((0.0, 0.15, 0.55))
    cam_pos = Vector((5.4, -5.4, 4.9))
    cam_obj.location = cam_pos
    cam_obj.rotation_euler = (target - cam_pos).normalized().to_track_quat('-Z', 'Y').to_euler()
    cam_obj.data.ortho_scale = 6.2

    mannequin_obj = build_mannequin_06m()
    mannequin_obj.location = Vector((0.18, -0.78, 0.0))
    mannequin_obj.rotation_euler = Euler((0.0, 0.0, math.radians(38)), 'XYZ')

    extra_v2_objs = []
    for dup_key, loc, rot in [
        ("tree-round", Vector((0.35, 2.35, 0.0)), Euler((0.0, 0.0, 1.1), 'XYZ')),
        ("bush", Vector((-1.95, -0.45, 0.0)), Euler((0.0, 0.0, -0.5), 'XYZ')),
        ("flower-bed", Vector((1.55, -0.75, 0.0)), Euler((0.0, 0.0, math.radians(24)), 'XYZ')),
    ]:
        dup_obj = built_objects[dup_key].copy()
        bpy.context.collection.objects.link(dup_obj)
        dup_obj.location = loc
        dup_obj.rotation_euler = rot
        dup_obj.hide_render = False
        extra_v2_objs.append(dup_obj)

    for k, (loc, rot) in layout.items():
        obj = built_objects[k]
        obj.location = loc
        obj.rotation_euler = rot
        obj.hide_render = False

    v2_ground = build_dream_showcase_ground(
        "_DreamV2Ground",
        PALETTE["grass_light"],
        PALETTE["path"],
        PALETTE["stone_dark"],
    )

    if bg:
        bg.inputs[0].default_value = hex_to_linear_rgba("#D8D0F0")
        bg.inputs[1].default_value = 1.02
    sun_obj.data.color = hex_to_linear_rgba("#FFF6E5")[:3]
    sun_obj.data.energy = 2.65
    fill_obj.data.color = hex_to_linear_rgba("#E4DCF5")[:3]
    fill_obj.data.energy = 1.22

    # Render 1024x1024 dream-v2.png
    scene.render.resolution_x = 1024
    scene.render.resolution_y = 1024
    v2_raw_1024 = os.path.join(previews_dream_dir, "_dream_v2_raw_1024.png")
    scene.render.filepath = v2_raw_1024
    bpy.ops.render.render(write_still=True)

    v2_img_1024 = bpy.data.images.load(v2_raw_1024)
    v2_pix_1024 = apply_dream_mist_postfx(
        list(v2_img_1024.pixels), 1024, 1024,
        mist_hex="#EAE3F7", glow_hex=PALETTE["gold"], petal_hex=PALETTE["blossom_pink"], max_mist=0.25,
    )
    bpy.data.images.remove(v2_img_1024)
    if os.path.exists(v2_raw_1024):
        os.remove(v2_raw_1024)

    dream_v2_path = os.path.join(previews_dream_dir, "dream-v2.png")
    out_v2 = bpy.data.images.new("DreamV2Final", width=1024, height=1024, alpha=True)
    out_v2.pixels[:] = v2_pix_1024
    out_v2.file_format = 'PNG'
    out_v2.filepath_raw = dream_v2_path
    out_v2.save()
    bpy.data.images.remove(out_v2)

    # Render 512x512 Dream v2 right panel
    scene.render.resolution_x = 512
    scene.render.resolution_y = 512
    v2_raw_512 = os.path.join(previews_dream_dir, "_dream_v2_raw_512.png")
    scene.render.filepath = v2_raw_512
    bpy.ops.render.render(write_still=True)
    v2_img_512 = bpy.data.images.load(v2_raw_512)
    v2_pix_512 = apply_dream_mist_postfx(
        list(v2_img_512.pixels), 512, 512,
        mist_hex="#EAE3F7", glow_hex=PALETTE["gold"], petal_hex=PALETTE["blossom_pink"], max_mist=0.25,
    )
    bpy.data.images.remove(v2_img_512)
    if os.path.exists(v2_raw_512):
        os.remove(v2_raw_512)

    # Hide v2 objects and build Dream Test v1 objects for the left panel comparison
    v2_ground.hide_render = True
    for k in layout:
        built_objects[k].hide_render = True
    for o in extra_v2_objs:
        o.hide_render = True

    saved_v2_palette = dict(PALETTE)
    PALETTE = dict(DREAM_V1_PALETTE)
    v1_objs = {}
    for k, (loc, rot) in layout.items():
        pb = PartBuilder()
        BUILDERS[k](pb)
        v1_o = pb.build_combined_object(f"_v1_{k}", ASSET_SPECS[k]["dims"])
        v1_o.location = loc
        v1_o.rotation_euler = rot
        v1_objs[k] = v1_o

    extra_v1_objs = []
    for dup_key, loc, rot in [
        ("tree-round", Vector((0.35, 2.35, 0.0)), Euler((0.0, 0.0, 1.1), 'XYZ')),
        ("bush", Vector((-1.95, -0.45, 0.0)), Euler((0.0, 0.0, -0.5), 'XYZ')),
        ("flower-bed", Vector((1.55, -0.75, 0.0)), Euler((0.0, 0.0, math.radians(24)), 'XYZ')),
    ]:
        dup_v1 = v1_objs[dup_key].copy()
        bpy.context.collection.objects.link(dup_v1)
        dup_v1.location = loc
        dup_v1.rotation_euler = rot
        extra_v1_objs.append(dup_v1)

    v1_ground = build_dream_showcase_ground(
        "_DreamV1Ground",
        DREAM_V1_PALETTE["ground_grass"],
        DREAM_V1_PALETTE["path"],
        DREAM_V1_PALETTE["stone_dark"],
    )

    if bg:
        bg.inputs[0].default_value = hex_to_linear_rgba(DREAM_V1_PALETTE["sky"])
        bg.inputs[1].default_value = 1.05
    sun_obj.data.energy = 2.65
    fill_obj.data.energy = 1.25

    v1_raw_512 = os.path.join(previews_dream_dir, "_dream_v1_raw_512.png")
    scene.render.filepath = v1_raw_512
    bpy.ops.render.render(write_still=True)
    v1_img_512 = bpy.data.images.load(v1_raw_512)
    v1_pix_512 = apply_dream_mist_postfx(
        list(v1_img_512.pixels), 512, 512,
        mist_hex="#EDE8F8", glow_hex="#FFE8A3", petal_hex="#E8BDD4", max_mist=0.34,
    )
    bpy.data.images.remove(v1_img_512)
    if os.path.exists(v1_raw_512):
        os.remove(v1_raw_512)

    PALETTE = saved_v2_palette

    # Composite side-by-side 1024x512: Left = DREAM TEST V1, Right = DREAM PASTEL V2
    comp_w, comp_h = 1024, 512
    comp_buf = [1.0] * (comp_w * comp_h * 4)
    for row in range(512):
        src_start = row * 512 * 4
        dst_left = (row * comp_w + 0) * 4
        dst_right = (row * comp_w + 512) * 4
        comp_buf[dst_left : dst_left + 512 * 4] = v1_pix_512[src_start : src_start + 512 * 4]
        comp_buf[dst_right : dst_right + 512 * 4] = v2_pix_512[src_start : src_start + 512 * 4]

    div_rgba = (*hex_to_srgb_float("#3B2A22"), 1.0)
    for row in range(512):
        for dx in (511, 512):
            idx = (row * comp_w + dx) * 4
            comp_buf[idx : idx + 4] = div_rgba

    badge_bg = (*hex_to_srgb_float("#FFF8EC"), 1.0)
    fill_rounded_rect(comp_buf, comp_w, comp_h, 16, 14, 184, 34, 8, badge_bg)
    fill_rounded_rect(comp_buf, comp_w, comp_h, 528, 14, 204, 34, 8, badge_bg)
    draw_text_on_buffer(comp_buf, comp_w, comp_h, "DREAM TEST V1", 28, 22, 2, div_rgba)
    draw_text_on_buffer(comp_buf, comp_w, comp_h, "DREAM PASTEL V2", 540, 22, 2, div_rgba)

    compare_v2_path = os.path.join(previews_dream_dir, "dream-v2-compare.png")
    comp_img = bpy.data.images.new("DreamV2CompareFinal", width=comp_w, height=comp_h, alpha=True)
    comp_img.pixels[:] = comp_buf
    comp_img.file_format = 'PNG'
    comp_img.filepath_raw = compare_v2_path
    comp_img.save()
    bpy.data.images.remove(comp_img)

    # Clean up temporary showcase objects & restore studio settings
    for o in list(v1_objs.values()) + extra_v1_objs + extra_v2_objs + [v1_ground, v2_ground, mannequin_obj]:
        bpy.data.objects.remove(o, do_unlink=True)

    for obj in built_objects.values():
        obj.location = Vector((0.0, 0.0, 0.0))
        obj.rotation_euler = Euler((0.0, 0.0, 0.0), 'XYZ')
        obj.hide_render = True

    if bg:
        bg.inputs[0].default_value = hex_to_linear_rgba(PALETTE["cream"])
        bg.inputs[1].default_value = 1.0
    sun_obj.data.color = (1.0, 1.0, 1.0)
    sun_obj.data.energy = 3.2
    fill_obj.data.color = (1.0, 1.0, 1.0)
    fill_obj.data.energy = 1.1
    scene.render.resolution_x = 512
    scene.render.resolution_y = 512

    # 3) Update assets/source/dream/asset-metadata.json
    dream_meta_path = os.path.join(source_dream_dir, "asset-metadata.json")
    existing_fx = {}
    if os.path.exists(dream_meta_path):
        try:
            with open(dream_meta_path, "r", encoding="utf-8") as f:
                old_dream_meta = json.load(f)
                existing_fx = old_dream_meta.get("fxSprites", {})
        except Exception:
            existing_fx = {}

    showcase_keys = list(layout.keys())
    dream_v2_assets = {k: metadata_assets[k] for k in showcase_keys if k in metadata_assets}
    d_tris = sum(int(a["triangles"]) for a in dream_v2_assets.values())
    d_bytes = sum(int(a["bytes"]) for a in dream_v2_assets.values())

    dream_meta_doc = {
        "version": 2,
        "blenderVersion": bpy.app.version_string,
        "colorSpaceNote": (
            "Dream 파스텔 v2 확정 빌드(2026-11-01): 시험판 대비 잔디·나무·흙길·지붕 채도를 +15~25% 보강하고 "
            "FLOAT_COLOR COLOR_0에 단일 sRGB->Linear 변환 및 단일 선형 AO 곱을 적용, 재임포트 ±6/255 색 검증 통과."
        ),
        "characterSignatureColorKept": CHARACTER_REP_HEX,
        "core9PaletteV2": DREAM_V2_CORE_9_CHIPS,
        "dreamPaletteV2": dict(PALETTE),
        "dreamPaletteV1": DREAM_V1_PALETTE,
        "summary": {
            "showcaseAssetCount": len(dream_v2_assets),
            "totalEnvironmentAssetCount": len(metadata_assets),
            "showcaseTriangles": d_tris,
            "showcaseBytes": d_bytes,
            "showcaseKiB": round(d_bytes / 1024.0, 2),
        },
        "showcaseAssets": dream_v2_assets,
        "fxSprites": existing_fx,
        "concepts": [
            "assets/source/concepts/dream/dream-plaza-bakery.png",
            "assets/source/concepts/dream/dream-palette-chips.png",
        ],
        "previews": [
            "assets/source/previews/dream/dream-v2.png",
            "assets/source/previews/dream/dream-v2-compare.png",
            "assets/source/previews/dream/dream-test.png",
            "assets/source/previews/dream/dream-compare.png",
        ],
    }
    with open(dream_meta_path, "w", encoding="utf-8") as f:
        json.dump(dream_meta_doc, f, indent=2, ensure_ascii=False)
        f.write("\n")

    print(f"[INFO] Saved Dream v2 previews: {dream_v2_path}, {compare_v2_path} and updated {dream_meta_path}")


def render_kit_overview(built_objects, studio, out_name="preview-kit-overview.png"):
    cam_obj, sun_obj, fill_obj, ruler_obj = studio
    ruler_obj.hide_render = True
    scene = bpy.context.scene
    scene.render.resolution_x = 1024
    scene.render.resolution_y = 1024

    keys = list(built_objects.keys())
    cols = 6
    rows = (len(keys) + cols - 1) // cols
    spacing_x = 2.0
    spacing_y = 2.0

    for idx, k in enumerate(keys):
        r = idx // cols
        c = idx % cols
        ox = (c - (cols - 1) * 0.5) * spacing_x
        oy = ((rows - 1) * 0.5 - r) * spacing_y
        obj = built_objects[k]
        obj.location = Vector((ox, oy, 0.0))
        obj.hide_render = False

    target = Vector((0.0, 0.0, 0.4))
    cam_pos = Vector((8.0, -8.0, 7.5))
    cam_obj.location = cam_pos
    cam_obj.rotation_euler = (target - cam_pos).normalized().to_track_quat('-Z', 'Y').to_euler()
    cam_obj.data.ortho_scale = 17.5

    out_path = os.path.join(PREVIEWS_ENV_DIR, out_name)
    scene.render.filepath = out_path
    bpy.ops.render.render(write_still=True)

    for obj in built_objects.values():
        obj.location = Vector((0.0, 0.0, 0.0))
        obj.hide_render = False
    scene.render.resolution_x = 512
    scene.render.resolution_y = 512


# -----------------------------------------------------------------------------
# Optional Terrain Builder Hook (Skipped when BUILD_TERRAIN is False)
# -----------------------------------------------------------------------------
def build_terrain_from_v2_map():
    v2_path = os.path.join(ROOT_DIR, "content", "world", "village.json")
    if not os.path.exists(v2_path):
        print("[WARN] village.json not found for terrain build")
        return None
    with open(v2_path, "r", encoding="utf-8") as f:
        data = json.load(f)
    if data.get("version") != 2 or "bounds" not in data:
        print("[WARN] village.json is not v2 yet; skipping terrain build")
        return None
    print("[INFO] Terrain v2 hook ready for M1 bounds.outer/holes/bridges/paths")
    return None


# -----------------------------------------------------------------------------
# Main Pipeline Execution
# -----------------------------------------------------------------------------
def main():
    print(f"[INFO] Running build_environment.py on Blender {bpy.app.version_string}")
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version = 0

    studio = setup_preview_studio()

    targets = os.environ.get("ABRAXAS_ENV_TARGETS")
    keys_to_build = targets.split(",") if targets else (PHASE1_KEYS if PHASE1_ONLY else list(ASSET_SPECS.keys()))
    built_objects = {}
    metadata_assets = {}
    total_bytes = 0
    total_tris = 0

    for key in keys_to_build:
        spec = ASSET_SPECS[key]
        pb = PartBuilder()
        BUILDERS[key](pb)

        lock_x = key in ("memory-gate", "bridge")
        z_offset = -0.025 if key == "bridge" else 0.0
        obj = pb.build_combined_object(key, spec["dims"], lock_x_bounds=lock_x, z_ground_offset=z_offset)
        built_objects[key] = obj

        for other_k, other_obj in built_objects.items():
            other_obj.hide_render = (other_k != key)

        save_ao_diagnostic_map(key)
        glb_path = export_asset_glb(obj, key)
        color_verify = verify_glb_colors(glb_path, key, list(obj.get("used_palette_colors", [])))
        render_4up_preview(obj, key, spec["dims"], studio)

        tri_count = len(obj.data.polygons)
        byte_size = os.path.getsize(glb_path)
        total_tris += tri_count
        total_bytes += byte_size

        xs = [v.co.x for v in obj.data.vertices]
        ys = [v.co.y for v in obj.data.vertices]
        zs = [v.co.z for v in obj.data.vertices]
        bounds = {
            "width": round(max(xs) - min(xs), 4),
            "depth": round(max(ys) - min(ys), 4),
            "height": round(max(zs) - min(zs), 4),
            "minY": round(min(zs), 4),
            "maxY": round(max(zs), 4),
        }

        assert tri_count <= spec["max_tri"], f"{key} exceeded tri budget: {tri_count} > {spec['max_tri']}"
        assert byte_size <= spec["max_kib"] * 1024, f"{key} exceeded byte budget: {byte_size} > {spec['max_kib'] * 1024}"

        metadata_assets[key] = {
            "path": f"assets/abraxas/environment/{key}.glb",
            "scale": 1,
            "collision": spec["collision"],
            "triangles": tri_count,
            "bytes": byte_size,
            "maxTriangles": spec["max_tri"],
            "maxBytes": spec["max_kib"] * 1024,
            "bounds": bounds,
            "materials": len(obj.data.materials),
            "vertexColorAttribute": "COLOR_0",
            "colorAttributeType": "FLOAT_COLOR",
            "dracoCompressed": True,
            "concept": f"assets/source/concepts/environment/{spec['concept_sheet']}",
            "preview": f"assets/source/previews/environment/{key}.png",
            "revisionAuthor": "Claude (astral sanctum props, 2026-12-05)",
            "colorVerification": color_verify,
        }
        print(f"[OK] {key:16s} | tri={tri_count:4d}/{spec['max_tri']:4d} | bytes={byte_size:6d}/{spec['max_kib']*1024:6d} | bounds={bounds['width']}x{bounds['depth']}x{bounds['height']}")

    if BUILD_TERRAIN:
        build_terrain_from_v2_map()

    if not targets:
        render_zone_showcase(built_objects, studio)
        render_kit_overview(built_objects, studio)

    os.makedirs(SOURCE_ENV_DIR, exist_ok=True)
    meta_path = os.path.join(SOURCE_ENV_DIR, "asset-metadata.json")
    existing_assets = {}
    if os.path.exists(meta_path):
        try:
            with open(meta_path, "r", encoding="utf-8") as f:
                old_doc = json.load(f)
                existing_assets = old_doc.get("assets", {})
        except Exception:
            existing_assets = {}

    merged_assets = dict(existing_assets)
    for k, v in metadata_assets.items():
        merged_assets[k] = v

    all_tris = sum(int(item.get("triangles", 0)) for item in merged_assets.values())
    all_bytes = sum(int(item.get("bytes", 0)) for item in merged_assets.values())

    metadata_doc = {
        "version": 2,
        "blenderVersion": bpy.app.version_string,
        "paletteVersion": "astral-sanctum-v1",
        "colorSpaceNote": "경계의 성소 팔레트 v1(2026-12-01): sRGB 팔레트 값을 Linear-sRGB로 한 번만 변환해 COLOR_0(FLOAT_COLOR)에 기록하고 선형 공간에서 AO 곱을 한 번만 적용",
        "phase1Only": PHASE1_ONLY,
        "buildTerrain": BUILD_TERRAIN,
        "summary": {
            "assetCount": len(merged_assets),
            "totalTriangles": all_tris,
            "totalBytes": all_bytes,
            "totalKiB": round(all_bytes / 1024.0, 2),
        },
        "assets": merged_assets,
    }
    with open(meta_path, "w", encoding="utf-8") as f:
        json.dump(metadata_doc, f, indent=2, ensure_ascii=False)
        f.write("\n")

    blend_path = os.path.join(SOURCE_ENV_DIR, "environment_kit.blend")
    blend1_path = os.path.join(SOURCE_ENV_DIR, "environment_kit.blend1")
    if not targets:
        bpy.ops.wm.save_as_mainfile(filepath=blend_path)
        if os.path.exists(blend1_path):
            os.remove(blend1_path)
    else:
        print("[INFO] Partial build: existing environment kit left unchanged")
    print(f"[INFO] Completed {len(metadata_assets)} kit assets (total {total_tris} tris, {round(total_bytes/1024.0, 2)} KiB). Saved {meta_path}")


if __name__ == "__main__":
    main()
