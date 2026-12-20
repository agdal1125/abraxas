# -*- coding: utf-8 -*-
"""
Abraxas Original Environment Kit Builder for Blender 5.2+
Generates the original diorama environment assets (buildings, trees, foliage,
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
from mathutils import Vector, Euler, Matrix
from mathutils.bvhtree import BVHTree
from mathutils.geometry import barycentric_transform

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
    # Leaf faces warmed by the plaza light flower.
    "lf_leaf_warm": "#9CC77A",
    "lf_leaf_warm_light": "#C6DE8E",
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
    "tree-young-twin": {
        "dims": (0.74, 0.66, 1.06),
        "max_tri": 1200,
        "max_kib": 60,
        "collision": [{"type": "circle", "x": 0.0, "z": 0.0, "radius": 0.12}],
        "concept_sheet": "nature-foliage.png",
    },
    "tree-young-lean": {
        "dims": (0.58, 0.58, 1.34),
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
    "bush-tall": {
        "dims": (0.48, 0.44, 0.54),
        "max_tri": 500,
        "max_kib": 30,
        "collision": [{"type": "circle", "x": 0.0, "z": 0.0, "radius": 0.22}],
        "concept_sheet": "nature-foliage.png",
    },
    "bush-spread": {
        "dims": (0.74, 0.52, 0.30),
        "max_tri": 500,
        "max_kib": 30,
        "collision": [{"type": "circle", "x": 0.0, "z": 0.0, "radius": 0.22}],
        "concept_sheet": "nature-foliage.png",
    },
    "light-flower": {
        "dims": (0.60, 0.54, 0.48),
        "max_tri": 900,
        "max_kib": 40,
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
        # A single surface keeps the normals continuous across changes of colour.
        bm = bmesh.new()
        loops = [[bm.verts.new(point) for point in ring] for ring in rings]
        count = len(loops[0])
        for lower, upper in zip(loops, loops[1:]):
            for i in range(count):
                j = (i + 1) % count
                bm.faces.new((lower[i], lower[j], upper[j], upper[i]))
        bm.faces.new(loops[0])
        bm.faces.new(loops[-1])
        self._finalize_part_mesh(bm, color_hex, bevel_width=0.0, bevel_segments=0, smooth=isinstance(color_hex, tuple))

    def add_sprigs(self, shoulder, span, tones, seed):
        # Root each pair on a real vertex so the tips can sway with the same crown in the game.
        center = sum((Vector(p) for p in shoulder), Vector()) / len(shoulder)
        count = 4 if span > 0.35 else 3 if span > 0.21 else 2
        for i in range(count):
            at = Vector(shoulder[int((i / count + seed * 0.37) * len(shoulder)) % len(shoulder)])
            heading = math.atan2(at.y - center.y, at.x - center.x)
            for side, size, tone in ((-0.52, 0.74, tones[1]), (0.52, 1.0, tones[2])):
                a = heading + side + 0.28 * math.sin(i * 3 + seed)
                length = min(span * 0.61, 0.167) * size
                direction = Vector((math.cos(a), math.sin(a), 0.24 + 0.38 * size)) * length
                across = Vector((-math.sin(a), math.cos(a), 0.0)) * length * 0.28
                up = Vector((0.0, 0.0, length))
                mid = at + 0.47 * direction + 0.08 * up
                bm = bmesh.new()
                base, left, tip, right, vein = [bm.verts.new(p) for p in (
                    at - 0.13 * up, mid + across, at + direction, mid - across, mid + 0.17 * up)]
                for u, v in ((base, left), (left, tip), (tip, right), (right, base)):
                    bm.faces.new((u, v, vein))
                bm.faces.new((base, right, tip, left))
                self._finalize_part_mesh(bm, (tones[0], tones[1], tone), bevel_width=0, smooth=True)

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

        palettes = [c if isinstance(c, tuple) else (c,) for c in palette_list]
        linear = [[Vector(hex_to_linear_rgba(c, 1.0)[:3]) for c in tones] for tones in palettes]
        for poly in mesh.polygons:
            p_idx = face_part_indices[poly.index]
            tones = linear[p_idx]
            base_r, base_g, base_b = tones[0]
            normal_ao = 0.88 + 0.12 * max(0.0, min(1.0, poly.normal.z + 1.0))
            p_min = part_min_z[p_idx]
            p_span = max(1e-4, part_max_z[p_idx] - p_min)
            for loop_idx in poly.loop_indices:
                v_idx = mesh.loops[loop_idx].vertex_index
                vz = mesh.vertices[v_idx].co.z
                t_part_z = max(0.0, min(1.0, (vz - p_min) / p_span))
                if len(tones) == 3:
                    # Keep a deep lower skirt and a narrow, sunlit crown on a single uninterrupted surface.
                    mid = max(0.0, min(1.0, (t_part_z - 0.30) / 0.16))
                    tip = max(0.0, min(1.0, (t_part_z - 0.69) / 0.24))
                    base_r, base_g, base_b = tones[0].lerp(tones[1], mid).lerp(tones[2], tip)
                    normal_ao = 0.96 + 0.04 * min(1.0, mesh.vertices[v_idx].normal.z + 1.0)
                elif len(tones) == 4:
                    # Keep the four enamel colours on a continuous vault.
                    base = tones[0].lerp(tones[1], max(0.0, min(1.0, (t_part_z - 0.20) / 0.13)))
                    shoulder = max(0.0, min(1.0, (t_part_z - 0.51) / 0.13))
                    crown = max(0.0, min(1.0, (t_part_z - 0.80) / 0.14))
                    base_r, base_g, base_b = base.lerp(tones[2], shoulder).lerp(tones[3], crown)
                part_ao = 0.85 + 0.15 * min(1.0, t_part_z / (0.17 if len(tones) > 1 else 0.45))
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
        obj["used_palette_colors"] = sorted({tone for palette in palettes for tone in palette})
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


def dome(pb: PartBuilder, base, rx, ry, height, tones, crown, n=24, levels=8):
    # One elliptical vault, seated on the drum and closed under the finial.
    x, y, z = base
    limit = math.acos(crown)
    rings = []
    for level in range(levels + 1):
        a = limit * level / levels
        rings.append(ring_points(x, y, z + height * math.sin(a) / math.sin(limit), rx * math.cos(a), ry * math.cos(a), n))
    pb.add_loft(rings, tones)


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


# --- T032 architecture helpers ---
def t032_bar_between(pb: PartBuilder, p0, p1, thickness, tone):
    # Faceted strut connecting two 3D points (used for curved constellation inlays and braces).
    dx, dy, dz = p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]
    length = math.sqrt(dx * dx + dy * dy + dz * dz)
    if length < 1e-4:
        return
    horiz = math.hypot(dx, dy)
    yaw = math.atan2(dy, dx)
    pitch = -math.atan2(dz, horiz)
    mid = ((p0[0] + p1[0]) * 0.5, (p0[1] + p1[1]) * 0.5, (p0[2] + p1[2]) * 0.5)
    box(pb, (length + thickness * 0.5, thickness, thickness), mid, tone, rot=(0.0, pitch, yaw))


def t032_stepped_buttress(pb: PartBuilder, cx, cy, base_z, height, sx, sy):
    # Three-tier corner buttress stepping inward toward the wall as it rises, capped in shell gold.
    h1 = height * 0.30
    h2 = height * 0.38
    h3 = height - h1 - h2 - 0.032
    box(pb, (0.15, 0.15, h1), (cx + sx * 0.006, cy + sy * 0.006, base_z + h1 * 0.5), PALETTE["stone_dark"], taper=(0.92, 0.92))
    box(pb, (0.124, 0.124, h2), (cx - sx * 0.005, cy - sy * 0.005, base_z + h1 + h2 * 0.5), PALETTE["stone"], taper=(0.90, 0.90))
    box(pb, (0.10, 0.10, h3), (cx - sx * 0.015, cy - sy * 0.015, base_z + h1 + h2 + h3 * 0.5), PALETTE["stone_light"])
    box(pb, (0.132, 0.132, 0.032), (cx - sx * 0.01, cy - sy * 0.01, base_z + height - 0.016), PALETTE["shell_gold"])


def t032_voussoir_arch(pb: PartBuilder, center_x, y, spring_z, radius, radial_h, depth, count, tones, keystone_tone=None):
    # Radial wedge blocks forming a proud arch ring in the XZ plane.
    arc_step = math.pi / count
    for index in range(count):
        angle = (index + 0.5) * arc_step
        is_key = (count % 2 == 1) and (index == count // 2)
        rh = radial_h * (1.28 if is_key else 1.0)
        d = depth * (1.18 if is_key else 1.0)
        bw = (radius * arc_step) * (1.06 if is_key else 0.96)
        r_mid = radius + (rh - radial_h) * 0.35
        x = center_x + math.cos(angle) * r_mid
        z = spring_z + math.sin(angle) * r_mid
        tone = keystone_tone if (is_key and keystone_tone) else tones[index % len(tones)]
        box(pb, (bw, d, rh), (x, y, z), tone, rot=(0.0, math.pi * 0.5 - angle, 0.0), taper=(1.16, 1.0))


def t032_recessed_rose_window(pb: PartBuilder, center, yaw, radius, depth, frame_tone, back_tone, pane_tone, mullion_tone, sill_tone=None):
    # Deep octagonal window recessed inside a proud stone/bronze frame ring with crossed mullions.
    nx, ny = math.cos(yaw), math.sin(yaw)
    cx, cy, cz = center
    rot_axis = (0.0, math.pi * 0.5, yaw)
    cyl(pb, radius * 0.90, radius * 0.90, 0.02, (cx + nx * 0.008, cy + ny * 0.008, cz), back_tone, n=8, rot=rot_axis)
    cyl(pb, radius * 0.72, radius * 0.72, 0.02, (cx + nx * 0.018, cy + ny * 0.018, cz), pane_tone, n=8, rot=rot_axis)
    m_off = 0.032
    box(pb, (0.018, radius * 1.48, 0.022), (cx + nx * m_off, cy + ny * m_off, cz), mullion_tone, rot=(0.0, 0.0, yaw))
    box(pb, (0.018, 0.022, radius * 1.48), (cx + nx * m_off, cy + ny * m_off, cz), mullion_tone, rot=(0.0, 0.0, yaw))
    pb.add_ring(radius, radius * 0.36, depth, (cx + nx * (depth * 0.45), cy + ny * (depth * 0.45), cz), frame_tone, vertices=8, rot_euler=rot_axis)
    if sill_tone:
        box(pb, (depth * 1.05, radius * 2.35, 0.036), (cx + nx * (depth * 0.48), cy + ny * (depth * 0.48), cz - radius - 0.025), sill_tone, rot=(0.0, 0.0, yaw))


def t032_cloud_band(pb: PartBuilder, cx, cy, levels, lobes, phase, segments, tone):
    # Continuous billowy cloud loft using rectified sine arches (plump convex puffs, crisp creases).
    rings = []
    for z, rx, ry, amp, zw in levels:
        ring = []
        for i in range(segments):
            theta = i * math.tau / segments
            puff = abs(math.sin(lobes * theta * 0.5 + phase))
            r_mult = 1.0 + amp * (puff - 0.5) * 2.0
            ring.append((cx + math.cos(theta) * rx * r_mult, cy + math.sin(theta) * ry * r_mult, z + zw * puff))
        rings.append(ring)
    pb.add_loft(rings, tone)


def t032_constellation_drum(pb: PartBuilder, base_z, height, rx, ry, segments=10):
    # Indigo drum with stepped gold moldings and flush, bold constellation lines + star gems.
    turn = math.pi / segments
    step = math.tau / segments
    pb.add_loft(
        [ring_points(0.0, 0.0, base_z, rx + 0.038, ry + 0.038, segments, turn), ring_points(0.0, 0.0, base_z + 0.022, rx + 0.018, ry + 0.018, segments, turn)],
        PALETTE["shell_gold"],
    )
    drum_z0 = base_z + 0.018
    drum_z1 = base_z + height - 0.020
    pb.add_loft(
        [ring_points(0.0, 0.0, drum_z0, rx, ry, segments, turn), ring_points(0.0, 0.0, drum_z1, rx * 0.985, ry * 0.985, segments, turn)],
        PALETTE["indigo"],
    )
    pb.add_loft(
        [ring_points(0.0, 0.0, drum_z1, rx + 0.024, ry + 0.024, segments, turn), ring_points(0.0, 0.0, base_z + height, rx + 0.008, ry + 0.008, segments, turn)],
        PALETTE["cream_warm"],
    )
    pb.add_ring(rx - 0.006, 0.044, 0.020, (0.0, 0.0, base_z + height - 0.002), PALETTE["gold"], vertices=segments, rot_euler=(0.0, 0.0, turn), scale_xy=(1.0, (ry - 0.006) / (rx - 0.006)))

    z_mid = (drum_z0 + drum_z1) * 0.5
    z_span = (drum_z1 - drum_z0) * 0.42

    def on_drum(angle, z_val, inset=0.0):
        local_a = ((angle - turn) % step) - step * 0.5
        poly_r = (math.cos(step * 0.5) / math.cos(local_a)) * 0.992
        return (
            math.cos(angle) * (rx * poly_r - inset),
            math.sin(angle) * (ry * poly_r - inset),
            z_val,
        )

    # 3 bold stars per visible face (front -Y, sides +/-X), embedded flush into the drum facets
    arcs = (
        (-math.pi * 0.5, ((-0.44, -0.45), (0.0, 0.45), (0.44, -0.45))),
        (0.0, ((-0.30, 0.42), (0.0, -0.42), (0.30, 0.42))),
        (math.pi, ((-0.30, -0.42), (0.0, 0.42), (0.30, -0.42))),
    )
    for center_angle, pattern in arcs:
        bar_pts = []
        for idx, (da, z_rel) in enumerate(pattern):
            a = center_angle + da
            pz = z_mid + z_rel * z_span
            bar_pts.append(on_drum(a, pz, inset=0.002))
            star_pos = on_drum(a, pz, inset=0.008)
            star_r = 0.045 if idx == 1 else 0.042
            gem(pb, star_r, star_r * 1.55, star_pos, PALETTE["gold_light"], n=4, phase=a)
        for p0, p1 in zip(bar_pts, bar_pts[1:]):
            t032_bar_between(pb, p0, p1, 0.030, PALETTE["gold"])


def t032_cyl_between(pb: PartBuilder, p0, p1, r0, r1, tone, n=8):
    # Faceted tapered cylinder connecting two exact 3D endpoints p0 -> p1.
    dx, dy, dz = p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]
    length = math.sqrt(dx * dx + dy * dy + dz * dz)
    if length < 1e-4:
        return
    horiz = math.hypot(dx, dy)
    tilt = math.atan2(horiz, dz)
    yaw = math.atan2(dy, dx)
    mid = ((p0[0] + p1[0]) * 0.5, (p0[1] + p1[1]) * 0.5, (p0[2] + p1[2]) * 0.5)
    cyl(pb, r0, r1, length, mid, tone, n=n, rot=(0.0, tilt, yaw))


def t032_temple_column(pb: PartBuilder, x, y, base_z, height, radius=0.066):
    # Classical sanctuary column with 2-step square plinth base, tapered shaft, and flared capital.
    box(pb, (radius * 2.75, radius * 2.75, 0.042), (x, y, base_z + 0.021), PALETTE["stone_dark"])
    box(pb, (radius * 2.35, radius * 2.35, 0.036), (x, y, base_z + 0.056), PALETTE["stone_light"])
    shaft_h = height - 0.140
    shaft_mid = base_z + 0.070 + shaft_h * 0.5
    cyl(pb, radius, radius * 0.88, shaft_h, (x, y, shaft_mid), PALETTE["cream"], n=6)
    box(pb, (radius * 2.25, radius * 2.25, 0.036), (x, y, base_z + height - 0.052), PALETTE["cream_warm"], taper=(1.18, 1.18))
    box(pb, (radius * 2.75, radius * 2.75, 0.036), (x, y, base_z + height - 0.018), PALETTE["shell_gold"])


def t032_pediment(pb: PartBuilder, y_front, width, depth, base_z, peak_h, recess=0.052):
    # Triangular temple pediment facing -Y with recessed indigo tympanum and oversized celestial ring relief.
    hw = width * 0.5
    peak_z = base_z + peak_h
    y_tymp = y_front + recess
    y_back = y_front + depth
    # Recessed indigo tympanum triangle anchored cleanly into the roof deck
    pb.add_loft(
        [
            [(-hw + 0.06, y_tymp, base_z + 0.01), (hw - 0.06, y_tymp, base_z + 0.01), (0.0, y_tymp, peak_z - 0.03)],
            [(-hw + 0.06, y_back, base_z + 0.01), (hw - 0.06, y_back, base_z + 0.01), (0.0, y_back, peak_z - 0.03)],
        ],
        PALETTE["indigo"],
    )
    # Proud horizontal cornice sill & raking molding beams projecting ahead of the tympanum
    m_y = y_front + depth * 0.5
    box(pb, (width + 0.04, depth + 0.015, 0.036), (0.0, m_y - 0.005, base_z), PALETTE["cream_warm"])
    slope_len = math.hypot(hw + 0.03, peak_h + 0.01)
    slope_ang = math.atan2(peak_h, hw)
    for sx in (-1, 1):
        cx = sx * (hw * 0.5)
        cz = base_z + peak_h * 0.5 + 0.012
        box(pb, (slope_len, depth + 0.02, 0.044), (cx, m_y - 0.008, cz), PALETTE["cream"], rot=(0.0, sx * slope_ang, 0.0))
        box(pb, (slope_len + 0.02, depth + 0.03, 0.020), (cx, m_y - 0.012, cz + 0.028), PALETTE["shell_gold"], rot=(0.0, sx * slope_ang, 0.0))
    # Bold oversized celestial ring emblem (outer radius 0.152 >= 0.14, bar thickness 0.036 >= 0.03)
    # seated proudly across the recessed indigo tympanum and crowning the pediment apex
    cz = base_z + peak_h * 0.58
    ry_relief = y_front + 0.018
    pb.add_ring(0.134, 0.036, 0.036, (0.0, ry_relief, cz), PALETTE["gold_light"], vertices=10, rot_euler=(math.pi * 0.5, 0.0, 0.0))
    pb.add_ring(0.082, 0.032, 0.032, (0.0, ry_relief - 0.004, cz), PALETTE["gold"], vertices=8, rot_euler=(math.pi * 0.5, 0.0, 0.42))
    orb(pb, 0.040, (0.0, ry_relief - 0.006, cz), PALETTE["gold_light"])
    for sx in (-1, 1):
        box(pb, (0.24, 0.028, 0.030), (sx * 0.275, y_tymp - 0.018, base_z + peak_h * 0.36), PALETTE["gold"])


def t032_crescent_window(pb: PartBuilder, center, yaw, radius, depth, frame_tone, back_tone, pane_tone, crescent_tone, mullion_tone, sill_tone=None):
    # Recessed circular/octagonal window with a bold crescent-moon tracery filling the upper half.
    nx, ny = math.cos(yaw), math.sin(yaw)
    tx, ty = -ny, nx
    cx, cy, cz = center
    rot_axis = (0.0, math.pi * 0.5, yaw)
    # Deep recessed glass pane (>= 0.04 behind outer frame rim)
    cyl(pb, radius * 0.88, radius * 0.88, 0.02, (cx + nx * 0.010, cy + ny * 0.010, cz), pane_tone, n=8, rot=rot_axis)
    # Crescent tracery arcing cleanly across the upper half (horns up-left/up-right, belly across midline)
    c_off = 0.030
    c_depth = 0.024
    c_rings = []
    arc_r = radius * 0.58
    arc_cz = cz + radius * 0.56
    for i in range(6):
        s = i / 5.0
        ang = math.radians(196.0 + s * 148.0)
        thick = radius * (0.12 + 0.24 * (math.sin(math.pi * s) ** 0.75))
        ring = []
        for r_cur, d_cur in ((arc_r + thick * 0.5, -0.5), (arc_r + thick * 0.5, 0.5), (arc_r - thick * 0.5, 0.5), (arc_r - thick * 0.5, -0.5)):
            u = math.cos(ang) * r_cur
            v = arc_cz + math.sin(ang) * r_cur
            off = c_off + d_cur * c_depth
            ring.append((cx + nx * off + tx * u, cy + ny * off + ty * u, v))
        c_rings.append(ring)
    pb.add_loft(c_rings, crescent_tone)
    # Lower vertical mullion bar supporting the crescent belly down to the window bottom
    box(pb, (0.020, 0.024, radius * 0.80), (cx + nx * 0.028, cy + ny * 0.028, cz - radius * 0.36), mullion_tone, rot=(0.0, 0.0, yaw))
    # Proud outer octagonal stone/bronze frame ring
    pb.add_ring(radius, radius * 0.36, depth, (cx + nx * (depth * 0.45), cy + ny * (depth * 0.45), cz), frame_tone, vertices=8, rot_euler=rot_axis)
    if sill_tone:
        box(pb, (depth * 1.05, radius * 2.35, 0.034), (cx + nx * (depth * 0.48), cy + ny * (depth * 0.48), cz - radius - 0.024), sill_tone, rot=(0.0, 0.0, yaw))


def t032_dome_slit(pb: PartBuilder, base, rx, ry, height, crown, azimuth, slit_width=0.175, rib_width=0.048, rib_proud=0.048, levels=6):
    # Flush wide observatory slit (ink) flanked by bright, proud gold shutter ribs hugging the dome ellipsoid.
    bx, by, bz = base
    limit = math.acos(crown)
    ux, uy = math.cos(azimuth), math.sin(azimuth)
    tx, ty = -uy, ux

    def strip_loft(s0, s1, embed_in, proud_out, tone):
        rings = []
        for i in range(levels + 1):
            a = 0.04 + (limit * 0.96 - 0.04) * (i / levels)
            ca, sa = math.cos(a), math.sin(a)
            # Ellipsoid meridian of the glazed vault.
            r_x = rx * ca
            r_y = ry * ca
            px = bx + ux * r_x
            py = by + uy * r_y
            pz = bz + height * sa / math.sin(limit)
            # Approximate outward surface normal along meridian
            nr_x = ux * ca / max(0.15, rx)
            nr_y = uy * ca / max(0.15, ry)
            nr_z = sa / max(0.15, height)
            n_len = math.sqrt(nr_x * nr_x + nr_y * nr_y + nr_z * nr_z)
            nx_s, ny_s, nz_s = nr_x / n_len, nr_y / n_len, nr_z / n_len
            # Keep slit and ribs wide and bold up toward the crown so they read clearly at 740x360
            w_scale = max(0.62, min(1.0, ca / 0.30))
            ls0, ls1 = s0 * w_scale, s1 * w_scale
            rings.append([
                (px + tx * ls0 - nx_s * embed_in, py + ty * ls0 - ny_s * embed_in, pz - nz_s * embed_in),
                (px + tx * ls1 - nx_s * embed_in, py + ty * ls1 - ny_s * embed_in, pz - nz_s * embed_in),
                (px + tx * ls1 + nx_s * proud_out, py + ty * ls1 + ny_s * proud_out, pz + nz_s * proud_out),
                (px + tx * ls0 + nx_s * proud_out, py + ty * ls0 + ny_s * proud_out, pz + nz_s * proud_out),
            ])
        pb.add_loft(rings, tone)

    hw = slit_width * 0.5
    strip_loft(-hw, hw, 0.025, 0.012, PALETTE["ink"])
    strip_loft(-hw - rib_width, -hw + 0.004, 0.024, rib_proud, PALETTE["gold"])
    strip_loft(hw - 0.004, hw + rib_width, 0.024, rib_proud, PALETTE["gold"])


def t032_eave_arch(pb: PartBuilder, p0, p1, top_z, drop, thickness, tone, trim_tone=None, segments=6):
    # Shallow arched spandrel beam curving cleanly down at both column ends under the eaves.
    dx, dy = p1[0] - p0[0], p1[1] - p0[1]
    span = math.hypot(dx, dy)
    if span < 1e-4:
        return
    nx, ny = -dy / span, dx / span
    ht = thickness * 0.5
    crown_h = 0.048
    rings = []
    for i in range(segments + 1):
        s = i / segments
        cx = p0[0] + dx * s
        cy = p0[1] + dy * s
        # Parabolic arch intrados rising to top_z - crown_h at mid-span and dropping by drop at ends
        u = (s - 0.5) * 2.0
        z_bot = top_z - crown_h - drop * (u * u)
        rings.append([
            (cx - nx * ht, cy - ny * ht, z_bot),
            (cx + nx * ht, cy + ny * ht, z_bot),
            (cx + nx * ht, cy + ny * ht, top_z),
            (cx - nx * ht, cy - ny * ht, top_z),
        ])
    pb.add_loft(rings, tone)
    if trim_tone:
        trim_rings = []
        ht_t = ht + 0.008
        for i in range(segments + 1):
            s = i / segments
            cx = p0[0] + dx * s
            cy = p0[1] + dy * s
            u = (s - 0.5) * 2.0
            z_bot = top_z - crown_h - drop * (u * u)
            trim_rings.append([
                (cx - nx * ht_t, cy - ny * ht_t, z_bot - 0.018),
                (cx + nx * ht_t, cy + ny * ht_t, z_bot - 0.018),
                (cx + nx * ht_t, cy + ny * ht_t, z_bot + 0.010),
                (cx - nx * ht_t, cy - ny * ht_t, z_bot + 0.010),
            ])
        pb.add_loft(trim_rings, trim_tone)


def t032_arched_balustrade(pb: PartBuilder, p0, p1, base_z, height, bays, rail_tone, post_tone, arch_tone):
    # Low balustrade with repeated arched openings visible between sturdy piers.
    dx, dy = p1[0] - p0[0], p1[1] - p0[1]
    span = math.hypot(dx, dy)
    if span < 1e-4:
        return
    yaw = math.atan2(dy, dx)
    mid_x, mid_y = (p0[0] + p1[0]) * 0.5, (p0[1] + p1[1]) * 0.5
    curb_h = 0.044
    rail_h = 0.044
    rail_z = base_z + height - rail_h * 0.5
    # Bottom curb and top handrail
    box(pb, (span, 0.068, curb_h), (mid_x, mid_y, base_z + curb_h * 0.5), PALETTE["stone_light"], rot=(0.0, 0.0, yaw))
    box(pb, (span + 0.02, 0.072, rail_h), (mid_x, mid_y, rail_z), rail_tone, rot=(0.0, 0.0, yaw))
    # Intermediate piers and miniature arched spandrels over every bay
    open_z0 = base_z + curb_h
    open_z1 = base_z + height - rail_h
    open_h = open_z1 - open_z0
    for i in range(1, bays):
        s = i / bays
        px, py = p0[0] + dx * s, p0[1] + dy * s
        box(pb, (0.048, 0.052, open_h), (px, py, open_z0 + open_h * 0.5), post_tone, rot=(0.0, 0.0, yaw))
    for i in range(bays):
        s0 = (i + 0.04) / bays
        s1 = (i + 0.96) / bays
        bp0 = (p0[0] + dx * s0, p0[1] + dy * s0)
        bp1 = (p0[0] + dx * s1, p0[1] + dy * s1)
        t032_eave_arch(pb, bp0, bp1, open_z1 + 0.005, open_h * 0.42, 0.044, arch_tone, segments=3)


def t032_hanging_lantern(pb: PartBuilder, x, y, top_z, glow_tone):
    # Moonlight lantern hung under pavilion eaves: bronze cap, glowing core (dia >= 0.088), lower tassel.
    cyl(pb, 0.012, 0.012, 0.042, (x, y, top_z - 0.020), PALETTE["bronze_dark"], n=6)
    cyl(pb, 0.062, 0.020, 0.040, (x, y, top_z - 0.056), PALETTE["bronze_dark"], n=6)
    cyl(pb, 0.046, 0.046, 0.090, (x, y, top_z - 0.118), glow_tone, n=6)
    cyl(pb, 0.050, 0.036, 0.020, (x, y, top_z - 0.168), PALETTE["bronze_dark"], n=6)
    box(pb, (0.026, 0.026, 0.042), (x, y, top_z - 0.196), PALETTE["gold"], taper=(0.30, 0.30))


def t032_lantern_pillar(pb: PartBuilder, x, y, base_z, top_z):
    # Festival altar rear pillar with square base, porcelain shaft, open bronze lantern cage, and glowing core.
    cage_bot = top_z - 0.275
    shaft_h = cage_bot - (base_z + 0.075)
    # 2-step square pedestal base
    box(pb, (0.175, 0.175, 0.042), (x, y, base_z + 0.021), PALETTE["stone_dark"])
    box(pb, (0.145, 0.145, 0.035), (x, y, base_z + 0.058), PALETTE["stone_light"])
    # Tapered porcelain shaft + mid band + flared capital tray
    cyl(pb, 0.058, 0.048, shaft_h - 0.04, (x, y, base_z + 0.075 + (shaft_h - 0.04) * 0.5), PALETTE["cream"], n=6)
    cyl(pb, 0.060, 0.060, 0.024, (x, y, base_z + 0.075 + shaft_h * 0.45), PALETTE["shell_gold"], n=6)
    box(pb, (0.145, 0.145, 0.034), (x, y, cage_bot - 0.028), PALETTE["cream_warm"], taper=(1.15, 1.15))
    box(pb, (0.170, 0.170, 0.024), (x, y, cage_bot), PALETTE["bronze"])
    # Open bronze-strut lantern cage around bright gold_light core (diameter 0.096 >= 0.08)
    cage_h = 0.155
    cage_mid = cage_bot + 0.012 + cage_h * 0.5
    for dx in (-0.058, 0.058):
        for dy in (-0.058, 0.058):
            box(pb, (0.022, 0.022, cage_h), (x + dx, y + dy, cage_mid), PALETTE["bronze_dark"])
    cyl(pb, 0.048, 0.048, 0.125, (x, y, cage_mid), PALETTE["gold_light"], n=6)
    cyl(pb, 0.050, 0.042, 0.024, (x, y, cage_bot + 0.024), PALETTE["amber"], n=6)
    # Flared bronze roof cap + finial reaching exact top_z
    cap_z = cage_bot + 0.012 + cage_h
    box(pb, (0.175, 0.175, 0.022), (x, y, cap_z + 0.010), PALETTE["bronze_dark"])
    box(pb, (0.165, 0.165, 0.048), (x, y, cap_z + 0.044), PALETTE["bronze"], taper=(0.35, 0.35))
    gem(pb, 0.036, 0.068, (x, y, top_z - 0.034), PALETTE["gold"], n=4)


def build_entrance_house(pb: PartBuilder):
    # Waking Shore lantern shrine: stepped slate plinth, buttressed porcelain sanctuary,
    # arched porch canopy, constellation drum, faceted dome, and proud blue crystal spire cluster.

    # 1. Multi-tiered stone plinth with recessed front steps (bounds: x +-0.70, y +-0.60)
    stone_plinth(pb, 1.40, 1.20, 0.07, block=0.28, base_z=0.0)
    # Tier 2 (z=0.07..0.135): recessed by 0.06 per side, notched open at front middle for steps
    box(pb, (1.28, 0.90, 0.065), (0.0, 0.09, 0.1025), PALETTE["stone_light"])
    for sx in (-1, 1):
        box(pb, (0.42, 0.18, 0.065), (sx * 0.43, -0.45, 0.1025), PALETTE["stone_light"])
    # Tier 3 (z=0.135..0.18): upper sanctuary stylobate + gold trim
    box(pb, (1.16, 0.96, 0.045), (0.0, 0.01, 0.1575), PALETTE["cream_shadow"])
    box(pb, (1.12, 0.92, 0.016), (0.0, 0.01, 0.184), PALETTE["shell_gold"])
    # 3 carved stone steps + cheek walls leading from y=-0.60 up to doorway threshold y=-0.43
    box(pb, (0.44, 0.11, 0.062), (0.0, -0.545, 0.036), PALETTE["stone_light"])
    box(pb, (0.42, 0.10, 0.062), (0.0, -0.495, 0.098), PALETTE["cream_shadow"])
    box(pb, (0.40, 0.09, 0.052), (0.0, -0.445, 0.158), PALETTE["cream_warm"])
    for sx in (-0.235, 0.235):
        box(pb, (0.065, 0.17, 0.145), (sx, -0.515, 0.108), PALETTE["stone"])
        box(pb, (0.078, 0.185, 0.022), (sx, -0.515, 0.188), PALETTE["shell_gold"])

    # 2. Sanctuary porcelain body with flush-aligned recessed front doorway bay (z=0.18..0.69)
    # Main rear/core mass spans x +-0.51, y [-0.34..+0.43]; front piers match x +-0.51 exactly (zero seam)
    box(pb, (1.02, 0.77, 0.11), (0.0, 0.045, 0.235), PALETTE["cream_shadow"])
    box(pb, (1.02, 0.77, 0.40), (0.0, 0.045, 0.49), PALETTE["cream"])
    for sx in (-0.34, 0.34):
        box(pb, (0.34, 0.11, 0.11), (sx, -0.375, 0.235), PALETTE["cream_shadow"])
        box(pb, (0.34, 0.11, 0.40), (sx, -0.375, 0.49), PALETTE["cream"])
    box(pb, (0.38, 0.11, 0.16), (0.0, -0.375, 0.61), PALETTE["cream_warm"])
    # Dado belt wrapping the rear/sides and front piers without crossing the recessed doorway
    box(pb, (1.045, 0.78, 0.024), (0.0, 0.05, 0.292), PALETTE["cream_warm"])
    for sx in (-0.34, 0.34):
        box(pb, (0.355, 0.12, 0.024), (sx, -0.378, 0.292), PALETTE["cream_warm"])
    box(pb, (1.045, 0.885, 0.048), (0.0, 0.0, 0.666), PALETTE["cream_warm"])

    # 3. Four stepped corner buttresses (z=0.18..0.69, protruding ~0.06 beyond wall)
    for sx in (-1, 1):
        for sy in (-1, 1):
            t032_stepped_buttress(pb, sx * 0.51, sy * 0.425, 0.18, 0.51, sx, sy)

    # 4. Deep recessed arched portal + arched porch canopy + star lanterns
    # Recessed dark door leaf at y=-0.345 (0.085 behind front wall y=-0.43, 0.125 behind jambs)
    box(pb, (0.34, 0.03, 0.36), (0.0, -0.345, 0.37), PALETTE["ink"])
    box(pb, (0.016, 0.018, 0.31), (0.0, -0.362, 0.345), PALETTE["bronze_dark"])
    gem(pb, 0.048, 0.10, (0.0, -0.368, 0.385), PALETTE["star_blue_light"])
    # Reveal walls + proud stone jambs + radial voussoir arch
    for sx in (-0.175, 0.175):
        box(pb, (0.045, 0.12, 0.29), (sx, -0.405, 0.325), PALETTE["stone_dark"])
        box(pb, (0.065, 0.06, 0.29), (sx * 1.10, -0.455, 0.325), PALETTE["stone_light"])
        box(pb, (0.08, 0.075, 0.026), (sx * 1.10, -0.455, 0.478), PALETTE["shell_gold"])
    t032_voussoir_arch(pb, 0.0, -0.458, 0.468, 0.18, 0.060, 0.066, 7, (PALETTE["stone_light"], PALETTE["cream_warm"]), keystone_tone=PALETTE["shell_gold"])

    # Arched porch canopy projecting from y=-0.41 to y=-0.575, held by two columns on the cheek walls
    for sx in (-0.235, 0.235):
        cyl(pb, 0.036, 0.032, 0.31, (sx, -0.535, 0.35), PALETTE["cream_warm"], n=6)
        cyl(pb, 0.044, 0.044, 0.026, (sx, -0.535, 0.35), PALETTE["bronze"], n=6)
        box(pb, (0.075, 0.075, 0.028), (sx, -0.535, 0.515), PALETTE["shell_gold"])
        box(pb, (0.055, 0.14, 0.040), (sx, -0.475, 0.525), PALETTE["stone_light"])
    arc_band(pb, (0.0, -0.492, 0.52), 0.265, 0.062, 0.172, math.radians(0), math.radians(180), PALETTE["cream_shadow"], n=6, squash=0.72)
    arc_band(pb, (0.0, -0.572, 0.52), 0.268, 0.032, 0.024, math.radians(0), math.radians(180), PALETTE["shell_gold"], n=6, squash=0.72)
    gem(pb, 0.036, 0.072, (0.0, -0.572, 0.735), PALETTE["gold_light"], phase=math.pi * 0.25)

    # Flanking star lanterns beside the steps on Tier 2 plinth
    for sx in (-0.40, 0.40):
        box(pb, (0.072, 0.072, 0.042), (sx, -0.505, 0.155), PALETTE["stone_dark"])
        cyl(pb, 0.027, 0.022, 0.20, (sx, -0.505, 0.272), PALETTE["stone"], n=6)
        box(pb, (0.065, 0.065, 0.02), (sx, -0.505, 0.38), PALETTE["shell_gold"])
        gem(pb, 0.048, 0.105, (sx, -0.505, 0.442), PALETTE["star_blue"])

    # 5. Recessed rose windows on +/-X side walls and narrow arched window on +Y rear wall
    for sx, yaw in ((-1, math.pi), (1, 0.0)):
        t032_recessed_rose_window(
            pb, (sx * 0.51, 0.04, 0.465), yaw, 0.115, 0.060,
            PALETTE["stone_light"], PALETTE["ink"], PALETTE["star_blue_light"], PALETTE["bronze"], sill_tone=PALETTE["stone"],
        )
    portal(pb, (0.0, 0.43, 0.33), 0.22, 0.30, PALETTE["stone_light"], PALETTE["star_blue_light"], facing=(0, 1), border=0.04, depth=0.055)
    box(pb, (0.26, 0.07, 0.032), (0.0, 0.45, 0.32), PALETTE["stone"])

    # 6. Stepped cornice + constellation drum under the dome (z=0.69..0.885)
    box(pb, (1.16, 0.96, 0.032), (0.0, 0.0, 0.706), PALETTE["stone_light"])
    box(pb, (1.24, 1.04, 0.044), (0.0, 0.0, 0.742), PALETTE["cream_shadow"])
    box(pb, (1.18, 0.98, 0.022), (0.0, 0.0, 0.774), PALETTE["shell_gold"])
    t032_constellation_drum(pb, 0.778, 0.128, 0.525, 0.435, segments=10)

    # 7. Glazed porcelain dome with flush gold ribs + bronze collar + bold blue crystal spire (top z=1.40)
    dome(pb, (0.0, 0.0, 0.904), 0.515, 0.428, 0.205, (PALETTE["cream_shadow"], PALETTE["cream_warm"], PALETTE["cream"], PALETTE["cream_warm"]), crown=0.26)
    rib_rx, rib_ry = 0.518, 0.431
    arc_band(pb, (0.0, 0.0, 0.902), rib_rx, 0.024, 0.024, math.radians(10), math.radians(170), PALETTE["shell_gold"], n=16, squash=0.212 / rib_rx, plane="XZ")
    arc_band(pb, (0.0, 0.0, 0.902), rib_ry, 0.024, 0.024, math.radians(10), math.radians(170), PALETTE["shell_gold"], n=16, squash=0.212 / rib_ry, plane="YZ")

    # Bronze finial collar seated firmly on dome crown (z=1.09..1.15)
    cyl(pb, 0.175, 0.145, 0.038, (0.0, 0.0, 1.112), PALETTE["bronze_dark"], n=8)
    cyl(pb, 0.142, 0.115, 0.034, (0.0, 0.0, 1.142), PALETTE["bronze"], n=8)
    pb.add_ring(0.132, 0.026, 0.022, (0.0, 0.0, 1.156), PALETTE["gold"], vertices=8)

    # Tall proud crystal spire cluster: central crystal (r=0.076, height=0.285 -> top z=1.40) + 3 canted shards
    shard(pb, (0.0, 0.0, 1.115), 0.076, 0.285, PALETTE["star_blue"], tip=PALETTE["star_blue_light"], n=5, phase=0.2, sink=0.02)
    for index in range(3):
        angle = index * math.tau / 3 + math.radians(28)
        sx, sy = math.cos(angle), math.sin(angle)
        shard(
            pb, (sx * 0.072, sy * 0.072, 1.135), 0.048, 0.175 if index != 1 else 0.155,
            PALETTE["star_blue"], tip=PALETTE["star_blue_light"],
            lean=(-sy * 0.38, sx * 0.38), n=4, phase=angle, sink=0.02,
        )


def build_plaza_hall(pb: PartBuilder):
    # Starlight Court temple: stepped colonnaded sanctuary with carved stair entry,
    # deep shaded porch, celestial-ring front pediment, signature indigo constellation disc,
    # and octagonal roof lantern cupola reaching z=1.60 (bounds: 1.80 x 1.50 x 1.60).

    # 1. Multi-tier stone plinth with carved front steps & cheek walls (bounds: x +-0.90, y +-0.75)
    stone_plinth(pb, 1.80, 1.50, 0.07, block=0.30, base_z=0.0)
    # Tier 2 (z=0.07..0.13): recessed 0.07 per side, notched open at front middle for steps
    box(pb, (1.66, 1.12, 0.06), (0.0, 0.12, 0.10), PALETTE["stone_light"])
    for sx in (-1, 1):
        box(pb, (0.52, 0.24, 0.06), (sx * 0.57, -0.56, 0.10), PALETTE["stone_light"])
    # Tier 3 (z=0.13..0.185): temple stylobate floor extending under colonnade & porch
    box(pb, (1.58, 1.06, 0.055), (0.0, 0.11, 0.1575), PALETTE["cream_shadow"])
    for sx in (-1, 1):
        box(pb, (0.49, 0.22, 0.055), (sx * 0.545, -0.53, 0.1575), PALETTE["cream_shadow"])
    box(pb, (1.56, 1.26, 0.016), (0.0, 0.01, 0.188), PALETTE["shell_gold"])
    # 3 carved ceremonial steps leading from y=-0.75 up onto the porch floor
    box(pb, (0.56, 0.14, 0.066), (0.0, -0.68, 0.038), PALETTE["stone_light"])
    box(pb, (0.52, 0.12, 0.064), (0.0, -0.615, 0.100), PALETTE["cream_shadow"])
    box(pb, (0.48, 0.12, 0.058), (0.0, -0.55, 0.158), PALETTE["cream_warm"])
    for sx in (-0.305, 0.305):
        box(pb, (0.07, 0.20, 0.155), (sx, -0.63, 0.112), PALETTE["stone"])
        box(pb, (0.084, 0.215, 0.022), (sx, -0.63, 0.194), PALETTE["shell_gold"])

    # 2. Deep-set indigo cella (front wall at y=-0.34 -> 0.26 porch setback behind front columns at y=-0.60)
    box(pb, (1.16, 0.86, 0.62), (0.0, 0.09, 0.495), PALETTE["indigo"])
    box(pb, (1.19, 0.89, 0.055), (0.0, 0.09, 0.212), PALETTE["stone_dark"])
    box(pb, (1.19, 0.89, 0.042), (0.0, 0.09, 0.785), PALETTE["indigo_light"])
    # Lit sanctuary doorway on the cella front with dark bronze framing, gold leaf, and bold astragal bars
    portal(pb, (0.0, -0.34, 0.185), 0.42, 0.52, PALETTE["bronze_dark"], PALETTE["gold"], border=0.052, depth=0.065)
    box(pb, (0.028, 0.030, 0.44), (0.0, -0.376, 0.405), PALETTE["bronze_dark"])
    box(pb, (0.31, 0.028, 0.028), (0.0, -0.376, 0.455), PALETTE["bronze"])
    gem(pb, 0.044, 0.088, (0.0, -0.382, 0.455), PALETTE["gold_light"], n=4)
    for sx in (-0.43, 0.43):
        stud(pb, (sx, -0.346, 0.58), 0.064, PALETTE["gold"])
        stud(pb, (sx, -0.346, 0.36), 0.052, PALETTE["gold_light"])
    # Recessed side arched windows on +X and -X cella walls (clearly visible between side columns)
    for sx in (-1, 1):
        for sy in (-0.08, 0.28):
            portal(pb, (sx * 0.58, sy, 0.32), 0.18, 0.34, PALETTE["stone_light"], PALETTE["violet"], facing=(sx, 0), border=0.034, depth=0.055)
            box(pb, (0.065, 0.21, 0.028), (sx * 0.595, sy, 0.31), PALETTE["shell_gold"])

    # 3. Classical front colonnade (4 bold columns, r=0.066) + side colonnade columns (inside collision +-0.85, +-0.70)
    for x in (-0.74, -0.34, 0.34, 0.74):
        t032_temple_column(pb, x, -0.60, 0.185, 0.61, radius=0.066)
    for x in (-0.74, 0.74):
        t032_temple_column(pb, x, -0.02, 0.185, 0.61, radius=0.066)
        t032_temple_column(pb, x, 0.56, 0.185, 0.61, radius=0.066)

    # 4. Stepped entablature + celestial-ring triangular pediment anchored into roof deck on front (-Y)
    box(pb, (1.68, 1.38, 0.048), (0.0, -0.01, 0.818), PALETTE["cream_warm"])
    box(pb, (1.76, 1.46, 0.040), (0.0, -0.01, 0.862), PALETTE["cream_shadow"])
    box(pb, (1.72, 1.42, 0.022), (0.0, -0.01, 0.892), PALETTE["shell_gold"])
    t032_pediment(pb, -0.71, 1.64, 0.20, 0.892, 0.270, recess=0.054)

    # 5. Signature indigo constellation disc roof & bold inlaid gold constellation (preserved identity)
    disc_y = 0.05
    cyl(pb, 0.68, 0.65, 0.10, (0.0, disc_y, 0.945), PALETTE["cream_warm"], n=12, sxy=(1.0, 0.82))
    cyl(pb, 0.80, 0.77, 0.095, (0.0, disc_y, 1.042), PALETTE["indigo"], n=12, sxy=(1.0, 0.82))
    pb.add_ring(0.775, 0.058, 0.034, (0.0, disc_y, 1.096), PALETTE["shell_gold"], vertices=12, scale_xy=(1.0, 0.82))
    stars = [(-0.56, -0.14 + disc_y), (-0.30, 0.24 + disc_y), (-0.34, -0.34 + disc_y), (0.08, -0.38 + disc_y), (0.40, -0.18 + disc_y), (0.56, 0.14 + disc_y), (0.26, 0.36 + disc_y)]
    inlay(pb, stars, 1.094, PALETTE["gold"], thickness=0.028, proud=0.018)
    for index, (x, y) in enumerate(stars):
        gem(pb, 0.056 if index % 2 else 0.044, 0.055, (x, y, 1.108), PALETTE["gold_light"], phase=index * 0.4)

    # 6. Tall proud octagonal roof lantern cupola rising cleanly above the disc silhouette (r=0.19, top z=1.60)
    lt_y = disc_y
    cyl(pb, 0.245, 0.212, 0.050, (0.0, lt_y, 1.115), PALETTE["bronze_dark"], n=8)
    cyl(pb, 0.208, 0.194, 0.028, (0.0, lt_y, 1.152), PALETTE["bronze"], n=8)
    # Bright lantern glazing core framed by 8 dark bronze mullions
    cyl(pb, 0.174, 0.174, 0.205, (0.0, lt_y, 1.268), PALETTE["amber_light"], n=8)
    cyl(pb, 0.178, 0.178, 0.032, (0.0, lt_y, 1.182), PALETTE["gold"], n=8)
    for i in range(8):
        ang = i * math.tau / 8 + math.pi / 8
        mx, my = math.cos(ang) * 0.186, lt_y + math.sin(ang) * 0.186
        box(pb, (0.038, 0.038, 0.215), (mx, my, 1.268), PALETTE["bronze_dark"], rot=(0.0, 0.0, ang))
    # Lantern cornice + enamelled indigo cupola + proud gold finial (top tip z=1.60)
    cyl(pb, 0.224, 0.218, 0.034, (0.0, lt_y, 1.384), PALETTE["bronze"], n=8)
    cyl(pb, 0.212, 0.200, 0.018, (0.0, lt_y, 1.406), PALETTE["shell_gold"], n=8)
    dome(pb, (0.0, lt_y, 1.412), 0.196, 0.196, 0.118, (PALETTE["indigo"], PALETTE["indigo_light"], PALETTE["bronze_light"]), crown=0.20, n=16, levels=6)
    cyl(pb, 0.056, 0.038, 0.030, (0.0, lt_y, 1.536), PALETTE["bronze"], n=6)
    gem(pb, 0.048, 0.096, (0.0, lt_y, 1.552), PALETTE["gold_light"], n=4, phase=math.pi * 0.25)


def build_bakery(pb: PartBuilder):
    # Hearth of Warmth pavilion: stepped octagonal hearth-hall with deep amber hearth arch,
    # continuous flowing sculpted cloud eaves, rear chimney stack, craft display shelf,
    # amber-striped dome, and crescent finial cradling a dream seed (bounds: 1.60 x 1.40 x 1.50).
    turn = math.pi / 8

    # 1. Two-tier plinth + octagonal hearth body with tonal banding and corner pilasters
    stone_plinth(pb, 1.60, 1.40, 0.10, block=0.28, base_z=0.0)
    pb.add_loft(
        [ring_points(0.0, 0.0, 0.10, 0.72, 0.63, 8, turn), ring_points(0.0, 0.0, 0.16, 0.70, 0.61, 8, turn)],
        PALETTE["stone_light"],
    )
    # Bronze lower wall skirt + cream_shadow dado + cream_warm upper body
    pb.add_loft(
        [ring_points(0.0, 0.0, 0.16, 0.67, 0.585, 8, turn), ring_points(0.0, 0.0, 0.23, 0.66, 0.575, 8, turn)],
        PALETTE["bronze"],
    )
    pb.add_loft(
        [ring_points(0.0, 0.0, 0.23, 0.648, 0.565, 8, turn), ring_points(0.0, 0.0, 0.32, 0.642, 0.56, 8, turn)],
        PALETTE["cream_shadow"],
    )
    pb.add_loft(
        [ring_points(0.0, 0.0, 0.32, 0.636, 0.554, 8, turn), ring_points(0.0, 0.0, 0.66, 0.616, 0.536, 8, turn)],
        PALETTE["cream_warm"],
    )
    # Stepped bronze eaves cornice supporting the cloud bank
    pb.add_loft(
        [ring_points(0.0, 0.0, 0.645, 0.655, 0.57, 8, turn), ring_points(0.0, 0.0, 0.695, 0.685, 0.596, 8, turn)],
        PALETTE["bronze_light"],
    )
    # 8 corner pilasters along octagon vertices
    for i in range(8):
        angle = turn + i * math.tau / 8
        px, py = math.cos(angle) * 0.625, math.sin(angle) * 0.545
        box(pb, (0.068, 0.068, 0.45), (px, py, 0.435), PALETTE["cream_shadow"], rot=(0.0, 0.0, angle))
        box(pb, (0.082, 0.082, 0.042), (px, py, 0.21), PALETTE["bronze_dark"], rot=(0.0, 0.0, angle))
        box(pb, (0.082, 0.082, 0.032), (px, py, 0.652), PALETTE["bronze"], rot=(0.0, 0.0, angle))

    # 2. Deep recessed amber hearth arch on front (-Y) face (outer bay to y=-0.61, fireback at y=-0.515 -> 0.095 depth)
    # Hearthstone apron step on plinth
    box(pb, (0.56, 0.16, 0.055), (0.0, -0.585, 0.135), PALETTE["stone_light"])
    box(pb, (0.52, 0.13, 0.032), (0.0, -0.58, 0.178), PALETTE["bronze_dark"])
    # Protruding side cheeks & spandrel with dark bronze_dark inner reveal lining for deep shadow contrast
    for sx in (-1, 1):
        box(pb, (0.055, 0.11, 0.42), (sx * 0.232, -0.555, 0.38), PALETTE["stone"])
        box(pb, (0.072, 0.115, 0.30), (sx * 0.194, -0.568, 0.325), PALETTE["bronze_dark"])
        box(pb, (0.095, 0.072, 0.028), (sx * 0.212, -0.60, 0.45), PALETTE["bronze_light"])
    box(pb, (0.50, 0.105, 0.11), (0.0, -0.555, 0.595), PALETTE["cream_shadow"])
    # Dark bronze inner arch intrados lining the recessed upper curve
    arc_band(pb, (0.0, -0.562, 0.435), 0.172, 0.036, 0.092, math.radians(4), math.radians(176), PALETTE["bronze_dark"], n=6)
    # Rich amber_dark & amber firebox backdrop (keeps deep warm orange under AgX instead of washing to cream)
    for w, h, y_pos, tone in (
        (0.34, 0.39, -0.520, PALETTE["amber_dark"]),
        (0.24, 0.25, -0.538, PALETTE["amber"]),
    ):
        straight = h - w * 0.5
        box(pb, (w, 0.022, straight), (0.0, y_pos, 0.185 + straight * 0.5), tone)
        cyl(pb, w * 0.5, w * 0.5, 0.022, (0.0, y_pos, 0.185 + straight), tone, n=6, rot=(math.pi * 0.5, 0.0, 0.0))
    # Compact glowing flame core in the lower hearth (< 1/4 of opening area) behind bronze grate bar
    box(pb, (0.34, 0.04, 0.032), (0.0, -0.580, 0.205), PALETTE["bronze_dark"])
    for fx, fy, fw, fh, tone in (
        (-0.075, -0.560, 0.068, 0.125, PALETTE["amber"]),
        (0.075, -0.560, 0.064, 0.115, PALETTE["amber"]),
        (0.0, -0.565, 0.074, 0.155, PALETTE["amber_light"]),
        (0.0, -0.576, 0.046, 0.092, PALETTE["gold_light"]),
    ):
        box(pb, (fw, 0.038, fh), (fx, fy, 0.195 + fh * 0.5), tone, taper=(0.22, 0.55))
    # Proud bronze voussoir arch ring framing the hearth mouth
    t032_voussoir_arch(pb, 0.0, -0.605, 0.435, 0.205, 0.068, 0.065, 7, (PALETTE["bronze"], PALETTE["bronze_dark"]), keystone_tone=PALETTE["bronze_light"])

    # 3. Front craft display shelf on the front-right diagonal wall (faces the 35-deg game camera)
    # Front-right diagonal face midpoint ~(0.415, -0.362), outward normal yaw = atan2(-0.636, 0.554) ~ -0.854 rad
    yaw_fr = -0.854
    nx_fr, ny_fr = math.cos(yaw_fr), math.sin(yaw_fr)
    tx_fr, ty_fr = -ny_fr, nx_fr  # tangent along the wall face
    shelf_cx, shelf_cy = 0.405 + nx_fr * 0.088, -0.352 + ny_fr * 0.088
    # Moonstone shelf plank + front bronze edge rail + two grounded bronze bracket supports
    box(pb, (0.155, 0.42, 0.038), (shelf_cx, shelf_cy, 0.305), PALETTE["wood_light"], rot=(0.0, 0.0, yaw_fr))
    box(pb, (0.14, 0.40, 0.025), (shelf_cx - nx_fr * 0.008, shelf_cy - ny_fr * 0.008, 0.278), PALETTE["wood"], rot=(0.0, 0.0, yaw_fr))
    box(pb, (0.022, 0.42, 0.022), (shelf_cx + nx_fr * 0.074, shelf_cy + ny_fr * 0.074, 0.332), PALETTE["bronze"], rot=(0.0, 0.0, yaw_fr))
    for offset in (-0.155, 0.155):
        bx = shelf_cx + tx_fr * offset
        by = shelf_cy + ty_fr * offset
        box(pb, (0.125, 0.044, 0.135), (bx, by, 0.215), PALETTE["bronze_dark"], rot=(0.0, 0.0, yaw_fr))
        box(pb, (0.045, 0.056, 0.035), (bx + nx_fr * 0.048, by + ny_fr * 0.048, 0.165), PALETTE["bronze"], rot=(0.0, 0.0, yaw_fr))
    # 4 chunky faceted loaves & dream-seed jars resting on the shelf (no tiny spheres)
    # Loaf 1 (warm amber hearth loaf)
    lx1, ly1 = shelf_cx + tx_fr * (-0.125), shelf_cy + ty_fr * (-0.125)
    box(pb, (0.095, 0.115, 0.055), (lx1, ly1, 0.35), PALETTE["amber_dark"], rot=(0.0, 0.0, yaw_fr), taper=(0.82, 0.85))
    box(pb, (0.075, 0.095, 0.026), (lx1, ly1, 0.386), PALETTE["amber"], rot=(0.0, 0.0, yaw_fr), taper=(0.65, 0.72))
    # Loaf 2 (smaller golden-dusted boule)
    lx2, ly2 = shelf_cx + tx_fr * (-0.01), shelf_cy + ty_fr * (-0.01)
    cyl(pb, 0.048, 0.036, 0.056, (lx2, ly2, 0.352), PALETTE["amber"], n=6)
    cyl(pb, 0.034, 0.018, 0.022, (lx2, ly2, 0.388), PALETTE["cream_shadow"], n=6)
    # Seed jar 1 (tall faceted ceramic vessel holding glowing seed gem)
    jx1, jy1 = shelf_cx + tx_fr * 0.095, shelf_cy + ty_fr * 0.095
    cyl(pb, 0.044, 0.036, 0.082, (jx1, jy1, 0.365), PALETTE["cream_shadow"], n=6)
    cyl(pb, 0.042, 0.042, 0.018, (jx1, jy1, 0.408), PALETTE["bronze"], n=6)
    gem(pb, 0.032, 0.062, (jx1, jy1, 0.432), PALETTE["amber_light"], n=5)
    # Seed jar 2 (compact moonstone spice pot)
    jx2, jy2 = shelf_cx + tx_fr * 0.17, shelf_cy + ty_fr * 0.17
    cyl(pb, 0.036, 0.030, 0.060, (jx2, jy2, 0.354), PALETTE["stone_light"], n=6)
    cyl(pb, 0.032, 0.018, 0.018, (jx2, jy2, 0.390), PALETTE["gold"], n=6)

    # Matching open-legged seed-vessel stand on the front-left diagonal wall
    yaw_fl = -(math.pi - abs(yaw_fr))
    nx_fl, ny_fl = math.cos(yaw_fl), math.sin(yaw_fl)
    tx_fl, ty_fl = -ny_fl, nx_fl
    fl_cx, fl_cy = -0.405 + nx_fl * 0.08, -0.352 + ny_fl * 0.08
    box(pb, (0.14, 0.25, 0.034), (fl_cx, fl_cy, 0.298), PALETTE["wood_light"], rot=(0.0, 0.0, yaw_fl))
    for offset in (-0.09, 0.09):
        box(pb, (0.11, 0.04, 0.13), (fl_cx + tx_fl * offset, fl_cy + ty_fl * offset, 0.215), PALETTE["bronze_dark"], rot=(0.0, 0.0, yaw_fl))
    cyl(pb, 0.056, 0.064, 0.065, (fl_cx, fl_cy, 0.345), PALETTE["cream_shadow"], n=6)
    gem(pb, 0.046, 0.095, (fl_cx, fl_cy, 0.406), PALETTE["amber"], n=5)

    # 4. Recessed warm octagonal windows on front-left, front-right, and +X side walls
    t032_recessed_rose_window(
        pb, (0.41, -0.358, 0.515), yaw_fr, 0.105, 0.052,
        PALETTE["bronze"], PALETTE["amber_dark"], PALETTE["amber_light"], PALETTE["bronze_dark"],
    )
    t032_recessed_rose_window(
        pb, (-0.41, -0.358, 0.505), yaw_fl, 0.105, 0.052,
        PALETTE["bronze"], PALETTE["amber_dark"], PALETTE["amber_light"], PALETTE["bronze_dark"],
    )
    t032_recessed_rose_window(
        pb, (0.58, 0.0, 0.475), 0.0, 0.11, 0.054,
        PALETTE["bronze"], PALETTE["amber_dark"], PALETTE["amber_light"], PALETTE["bronze_dark"], sill_tone=PALETTE["bronze_dark"],
    )

    # 5. Continuous flowing 3-tier sculpted cloud eaves (6 lush plump billows per tier, phase-nested; inside +-0.80, +-0.70)
    # Lower shaded cloud roll (cream_shadow)
    t032_cloud_band(
        pb, 0.0, 0.0,
        (
            (0.655, 0.61, 0.53, 0.03, 0.0),
            (0.702, 0.705, 0.61, 0.065, 0.012),
            (0.752, 0.715, 0.62, 0.072, 0.020),
        ),
        lobes=6, phase=0.0, segments=24, tone=PALETTE["cream_shadow"],
    )
    # Middle bright billowy cloud roll (cream, 4 rings for plump rounded vertical cross-section)
    t032_cloud_band(
        pb, 0.0, 0.0,
        (
            (0.732, 0.71, 0.615, 0.068, 0.016),
            (0.775, 0.72, 0.625, 0.075, 0.026),
            (0.818, 0.67, 0.58, 0.062, 0.028),
            (0.846, 0.565, 0.49, 0.032, 0.012),
        ),
        lobes=6, phase=0.0, segments=24, tone=PALETTE["cream"],
    )
    # Upper hearth-lit cloud crest (amber_cloud), phase-shifted half a puff to nestle softly over lower creases
    t032_cloud_band(
        pb, 0.0, 0.0,
        (
            (0.805, 0.61, 0.53, 0.052, 0.014),
            (0.855, 0.59, 0.51, 0.060, 0.028),
            (0.892, 0.49, 0.425, 0.024, 0.010),
        ),
        lobes=6, phase=math.pi * 0.5, segments=24, tone=PALETTE["amber_cloud"],
    )

    # 6. Rear-right hearth chimney (+X, +Y so it separates cleanly from the crescent in front, side, and 45-deg oblique silhouettes)
    # Strictly inside collision (|x|<=0.75, |y|<=0.65) and lower than the crescent finial (top z=1.34 < 1.50)
    ch_x, ch_y = 0.36, 0.42
    # Lower integrated stone flue anchored to plinth
    box(pb, (0.24, 0.24, 0.56), (ch_x, ch_y, 0.44), PALETTE["stone_dark"])
    # Tapered masonry chimney stack rising cleanly above the cloud eaves
    for w, z_bot, h, tone in (
        (0.22, 0.72, 0.18, PALETTE["stone"]),
        (0.20, 0.90, 0.17, PALETTE["stone_light"]),
        (0.18, 1.07, 0.15, PALETTE["stone"]),
    ):
        box(pb, (w, w, h), (ch_x, ch_y, z_bot + h * 0.5), tone)
    # Bronze band + broad flared chimney hood + glowing amber mouth
    box(pb, (0.215, 0.215, 0.036), (ch_x, ch_y, 1.065), PALETTE["bronze"])
    box(pb, (0.235, 0.235, 0.044), (ch_x, ch_y, 1.242), PALETTE["bronze_dark"], taper=(1.15, 1.15))
    box(pb, (0.28, 0.28, 0.036), (ch_x, ch_y, 1.282), PALETTE["bronze"])
    box(pb, (0.20, 0.20, 0.024), (ch_x, ch_y, 1.306), PALETTE["bronze_dark"])
    box(pb, (0.165, 0.165, 0.030), (ch_x, ch_y, 1.320), PALETTE["amber_light"])
    box(pb, (0.10, 0.10, 0.020), (ch_x, ch_y, 1.340), PALETTE["gold_light"])

    # 7. Amber-striped dome + crescent and dream-seed finial (highest point z=1.50)
    dome(pb, (0.0, 0.0, 0.855), 0.515, 0.445, 0.395, AMBER_TONES, crown=0.16)
    # Two raised brass ribs link the crescent to the warm cloud eaves.
    for r, plane in ((0.518, "XZ"), (0.448, "YZ")):
        arc_band(pb, (0.0, 0.0, 0.855), r, 0.019, 0.023, 0.025, math.pi - 0.025, PALETTE["bronze_light"], n=16, squash=0.402 / r, plane=plane)
    # Subtle bronze finial pedestal on dome crown
    cyl(pb, 0.115, 0.082, 0.052, (0.0, 0.0, 1.266), PALETTE["bronze"], n=8)
    cyl(pb, 0.078, 0.056, 0.042, (0.0, 0.0, 1.312), PALETTE["bronze_dark"], n=8)
    # Golden crescent cradling a faceted amber dream seed (top tip reaches z=1.50)
    arc_band(pb, (0.0, 0.0, 1.402), 0.12, 0.072, 0.056, math.radians(145), math.radians(395), PALETTE["gold"], n=10, taper=True)
    gem(pb, 0.054, 0.16, (0.0, 0.0, 1.42), PALETTE["amber"], n=6)
    gem(pb, 0.028, 0.085, (0.0, 0.0, 1.43), PALETTE["amber_light"], n=6)


def build_library(pb: PartBuilder):
    # Archive of Stars observatory: record-stone stele portal, crescent-tracery windows,
    # protruding +X archive bay, rear +Y archive niche + window, tall indigo observatory dome
    # with flush viewing slit, shutter ribs, and protruding brass telescope (bounds: 1.80 x 1.50 x 1.80).

    # 1. Two-tier plinth + observatory hall body (x +-0.72 so +X bay stays within collision |x|<=0.85)
    stone_plinth(pb, 1.80, 1.50, 0.09, block=0.30, base_z=0.0)
    box(pb, (1.66, 1.36, 0.07), (0.0, 0.0, 0.125), PALETTE["stone_light"])
    # Entry threshold step on front (-Y, flush with -0.75)
    box(pb, (0.56, 0.15, 0.075), (0.0, -0.675, 0.125), PALETTE["cream_shadow"])
    # Layered hall body: dado + cream main walls + upper frieze (z=0.16..0.82)
    box(pb, (1.46, 1.20, 0.12), (0.0, 0.0, 0.22), PALETTE["cream_shadow"])
    box(pb, (1.44, 1.18, 0.48), (0.0, 0.0, 0.52), PALETTE["cream"])
    box(pb, (1.46, 1.20, 0.06), (0.0, 0.0, 0.79), PALETTE["cream_warm"])
    # Four corner stone pilasters with bronze capitals
    for sx in (-0.71, 0.71):
        for sy in (-0.58, 0.58):
            box(pb, (0.12, 0.12, 0.66), (sx, sy, 0.49), PALETTE["stone"])
            box(pb, (0.14, 0.14, 0.04), (sx, sy, 0.18), PALETTE["stone_dark"])
            box(pb, (0.14, 0.14, 0.032), (sx, sy, 0.81), PALETTE["bronze"])
    # Stepped observatory eaves cornice (z=0.82..0.91)
    box(pb, (1.64, 1.36, 0.055), (0.0, 0.0, 0.848), PALETTE["cream_shadow"])
    box(pb, (1.58, 1.30, 0.036), (0.0, 0.0, 0.892), PALETTE["bronze"])

    # 2. Front (-Y) record-stone stele portal: upright flanking stelae, lintel tablet, flush gold inlays, recessed doorway
    # Recessed violet/ink arched doorway (wall at -0.59, inner surround at -0.595)
    portal(pb, (0.0, -0.595, 0.16), 0.36, 0.47, PALETTE["ink"], PALETTE["violet_muted"], border=0.042, depth=0.06)
    box(pb, (0.20, 0.025, 0.31), (0.0, -0.612, 0.32), PALETTE["violet"])
    box(pb, (0.020, 0.022, 0.35), (0.0, -0.625, 0.34), PALETTE["bronze_dark"])
    # Compact voussoir tablets cradling the arch under the lintel
    t032_voussoir_arch(pb, 0.0, -0.625, 0.455, 0.185, 0.055, 0.052, 5, (PALETTE["indigo"], PALETTE["indigo_light"]), keystone_tone=PALETTE["bronze_light"])
    # Two upright record-stone stelae flanking the door (z=0.16..0.63) with flush gold orbit/star inlays (thickness 0.028)
    for sx in (-0.28, 0.28):
        box(pb, (0.165, 0.085, 0.045), (sx, -0.62, 0.182), PALETTE["stone_dark"])
        box(pb, (0.148, 0.068, 0.43), (sx, -0.62, 0.415), PALETTE["indigo"])
        box(pb, (0.165, 0.082, 0.028), (sx, -0.62, 0.635), PALETTE["bronze"])
        # Flush gold orbit polyline + 2 bold star gems strictly centered inside the stele face y=-0.650
        y_face = -0.648
        sign = 1.0 if sx > 0 else -1.0
        p_bot = (sx - sign * 0.024, y_face, 0.27)
        p_mid = (sx + sign * 0.024, y_face, 0.42)
        p_top = (sx - sign * 0.020, y_face, 0.56)
        t032_bar_between(pb, p_bot, p_mid, 0.028, PALETTE["gold"])
        t032_bar_between(pb, p_mid, p_top, 0.028, PALETTE["gold"])
        for pt in (p_bot, p_top):
            gem(pb, 0.034, 0.056, (pt[0], y_face - 0.004, pt[2]), PALETTE["gold_light"], n=4)
    # Horizontal record-stone lintel slab spanning above both stelae (z=0.65..0.75)
    box(pb, (0.74, 0.088, 0.095), (0.0, -0.625, 0.70), PALETTE["indigo_light"])
    box(pb, (0.78, 0.105, 0.026), (0.0, -0.625, 0.758), PALETTE["bronze_light"])
    t032_bar_between(pb, (-0.26, -0.665, 0.70), (0.26, -0.665, 0.70), 0.028, PALETTE["gold"])
    for lx in (-0.22, 0.0, 0.22):
        gem(pb, 0.036 if lx == 0.0 else 0.028, 0.056, (lx, -0.669, 0.70), PALETTE["gold_light"], n=4)

    # 3. Recessed crescent-tracery windows on front (-Y) flanking the portal and on -X side wall
    for sx in (-0.54, 0.54):
        t032_crescent_window(
            pb, (sx, -0.59, 0.475), -math.pi * 0.5, 0.115, 0.062,
            PALETTE["stone_light"], PALETTE["ink"], PALETTE["ink"], PALETTE["gold"], PALETTE["bronze"], sill_tone=PALETTE["stone"],
        )
    t032_crescent_window(
        pb, (-0.72, 0.0, 0.50), math.pi, 0.135, 0.065,
        PALETTE["stone_light"], PALETTE["ink"], PALETTE["ink"], PALETTE["gold"], PALETTE["bronze"], sill_tone=PALETTE["stone"],
    )

    # 4. Protruding +X bookshelf/archive bay (projects 0.12 from x=0.72 to x=0.84, strictly inside collision |x|<=0.85)
    # Corbeled stone sill base + recessed bay cheeks + dark back + sloped bronze-trimmed hood
    box(pb, (0.13, 0.70, 0.055), (0.78, 0.0, 0.215), PALETTE["stone_light"], taper=(1.08, 1.02))
    box(pb, (0.04, 0.64, 0.46), (0.74, 0.0, 0.47), PALETTE["stone_dark"])
    for sy in (-0.315, 0.315):
        box(pb, (0.125, 0.065, 0.46), (0.782, sy, 0.47), PALETTE["stone"])
        box(pb, (0.135, 0.075, 0.028), (0.785, sy, 0.705), PALETTE["bronze"])
    # Sloped bay hood roof (wedge loft from wall x=0.72, z=0.80 down to eave x=0.85, z=0.70)
    pb.add_loft(
        [
            [(0.72, -0.36, 0.70), (0.85, -0.36, 0.70), (0.72, -0.36, 0.805)],
            [(0.72, 0.36, 0.70), (0.85, 0.36, 0.70), (0.72, 0.36, 0.805)],
        ],
        PALETTE["bronze_dark"],
    )
    box(pb, (0.025, 0.74, 0.026), (0.845, 0.0, 0.705), PALETTE["bronze_light"])
    # 3 recessed shelves with bold, chunky colored record-stone blocks
    stones = (PALETTE["violet"], PALETTE["teal"], PALETTE["shell_gold"], PALETTE["coral"], PALETTE["cream_shadow"], PALETTE["teal_muted"], PALETTE["violet_muted"])
    for shelf, sz in enumerate((0.255, 0.405, 0.555)):
        box(pb, (0.10, 0.58, 0.024), (0.79, 0.0, sz), PALETTE["wood_light"])
        for index in range(4):
            bh = 0.095 + 0.022 * ((index * 3 + shelf) % 2)
            by = -0.20 + index * 0.135
            box(pb, (0.068, 0.105, bh), (0.792, by, sz + 0.012 + bh * 0.5), stones[(index * 2 + shelf * 3) % 7])

    # 5. Rear (+Y) facade (visible on the 2nd in-game library): shallow archive bay + flanking arched windows
    box(pb, (0.54, 0.085, 0.045), (0.0, 0.625, 0.22), PALETTE["stone_light"])
    box(pb, (0.50, 0.035, 0.40), (0.0, 0.60, 0.44), PALETTE["stone_dark"])
    for sx in (-0.23, 0.23):
        box(pb, (0.06, 0.09, 0.40), (sx, 0.625, 0.44), PALETTE["stone"])
    box(pb, (0.58, 0.11, 0.042), (0.0, 0.635, 0.66), PALETTE["bronze"])
    for shelf, sz in enumerate((0.28, 0.45)):
        box(pb, (0.42, 0.07, 0.022), (0.0, 0.63, sz), PALETTE["wood_light"])
        for index in range(3):
            bh = 0.105 + 0.018 * ((index + shelf) % 2)
            box(pb, (0.105, 0.058, bh), (-0.13 + index * 0.13, 0.632, sz + 0.011 + bh * 0.5), stones[(index * 3 + shelf) % 7])
    for sx in (-0.49, 0.49):
        portal(pb, (sx, 0.59, 0.34), 0.18, 0.34, PALETTE["stone_light"], PALETTE["violet"], facing=(0, 1), border=0.035, depth=0.055)
        box(pb, (0.21, 0.068, 0.030), (sx, 0.605, 0.33), PALETTE["stone"])

    # 6. Revolving bronze drum + tall indigo observatory dome + flush front viewing slit + brass telescope (top z=1.80)
    cyl(pb, 0.65, 0.635, 0.14, (0.0, 0.0, 0.98), PALETTE["bronze_dark"], n=10, sxy=(1.0, 0.86))
    pb.add_ring(0.645, 0.032, 0.024, (0.0, 0.0, 0.925), PALETTE["bronze_light"], vertices=10, scale_xy=(1.0, 0.86))
    pb.add_ring(0.635, 0.032, 0.024, (0.0, 0.0, 1.045), PALETTE["bronze_light"], vertices=10, scale_xy=(1.0, 0.86))
    dome(pb, (0.0, 0.0, 1.05), 0.615, 0.53, 0.66, (PALETTE["ink"], PALETTE["indigo"], PALETTE["indigo"], PALETTE["indigo_light"]), crown=0.12)
    # Wide flush viewing slit (width 0.175 ink) flanked by bright 0.048-proud gold shutter ribs
    slit_az = math.radians(-90.0)
    t032_dome_slit(pb, (0.0, 0.0, 1.05), 0.615, 0.53, 0.66, 0.12, slit_az, slit_width=0.175, rib_width=0.048, rib_proud=0.048, levels=10)
    # Cross meridian bronze rib across +-X dome flanks
    arc_band(pb, (0.0, 0.0, 1.05), 0.618, 0.034, 0.038, math.radians(10), math.radians(170), PALETTE["bronze"], n=16, squash=0.668 / 0.618, plane="XZ")
    # Brass telescope emerging boldly out of the dark viewing slit (r=0.058..0.088, breaks upper-left oblique silhouette, within bounds)
    ux, uy = math.cos(slit_az), math.sin(slit_az)
    elev = math.radians(36.0)
    dx_t, dy_t, dz_t = ux * math.cos(elev), uy * math.cos(elev), math.sin(elev)
    p0 = (ux * 0.26, uy * 0.26, 1.40)
    p1 = (p0[0] + dx_t * 0.39, p0[1] + dy_t * 0.39, p0[2] + dz_t * 0.39)
    p2 = (p0[0] + dx_t * 0.51, p0[1] + dy_t * 0.51, p0[2] + dz_t * 0.51)
    p3 = (p0[0] + dx_t * 0.53, p0[1] + dy_t * 0.53, p0[2] + dz_t * 0.53)
    t032_cyl_between(pb, p0, p1, 0.058, 0.074, PALETTE["bronze"], n=8)
    t032_cyl_between(pb, p1, p2, 0.078, 0.088, PALETTE["bronze_light"], n=8)
    t032_cyl_between(pb, p2, p3, 0.068, 0.066, PALETTE["star_blue_light"], n=8)
    # Observatory apex turret & gold spire finial reaching exact top z=1.80
    cyl(pb, 0.135, 0.10, 0.042, (0.0, 0.0, 1.712), PALETTE["bronze_dark"], n=8)
    cyl(pb, 0.085, 0.055, 0.030, (0.0, 0.0, 1.742), PALETTE["bronze_light"], n=8)
    gem(pb, 0.048, 0.092, (0.0, 0.0, 1.754), PALETTE["gold"], n=4)


def build_smithy(pb: PartBuilder):
    # Anvil of Time forge: slate hall under a faceted verdigris roof, with a planetary clockwork over the open bay.
    stone_plinth(pb, 1.80, 1.40, 0.12, block=0.30)
    box(pb, (1.02, 1.14, 0.70), (-0.33, 0.0, 0.47), PALETTE["stone"])
    for course in range(3):
        stone_plinth(pb, 1.08, 1.20, 0.235, block=0.24, base_z=0.12 + course * 0.235, center_x=-0.33, phase=course * 2 + 1)
    box(pb, (1.14, 1.26, 0.06), (-0.33, 0.0, 0.855), PALETTE["bronze"])
    # The north wall faces the road. Set a brass dial into it between two copper uprights.
    for x in (-0.768, 0.108):
        box(pb, (0.082, 0.065, 0.685), (x, 0.602, 0.475), PALETTE["bronze_dark"])
        box(pb, (0.035, 0.025, 0.616), (x, 0.637, 0.473), PALETTE["bronze_light"])
        for z in (0.173, 0.786):
            box(pb, (0.116, 0.09, 0.065), (x, 0.609, z), PALETTE["bronze"])
    dial = (math.pi * 0.5, 0.0, 0.0)
    cyl(pb, 0.286, 0.298, 0.05, (-0.33, 0.613, 0.47), PALETTE["bronze_dark"], n=24, rot=dial)
    cyl(pb, 0.25, 0.25, 0.018, (-0.33, 0.64, 0.47), PALETTE["teal_dark"], n=24, rot=dial)
    pb.add_ring(0.258, 0.037, 0.042, (-0.33, 0.647, 0.47), PALETTE["bronze_light"], vertices=24, rot_euler=dial)
    for i in range(12):
        a = i * math.tau / 12
        tick = 0.06 if i % 3 == 0 else 0.029
        box(pb, (tick, 0.012, 0.024), (-0.33 + 0.206 * math.cos(a), 0.654, 0.47 + 0.206 * math.sin(a)), PALETTE["gold_light"], rot=(0.0, -a, 0.0))
    for x, z in ((-0.485, 0.56), (-0.242, 0.548)):
        t032_cyl_between(pb, (-0.33, 0.665, 0.47), (x, 0.665, z), 0.023, 0.011, PALETTE["gold_light"])
    cyl(pb, 0.034, 0.031, 0.028, (-0.33, 0.676, 0.47), PALETTE["shell_gold"], n=10, rot=dial)
    # Folded seams along the eight ridges of the verdigris crown.
    turn = math.pi / 8
    pb.add_loft([ring_points(-0.33, 0.0, 0.885, 0.60, 0.66, 8, turn), ring_points(-0.33, 0.0, 0.96, 0.58, 0.64, 8, turn), ring_points(-0.33, 0.0, 1.10, 0.32, 0.36, 8, turn)], PALETTE["teal_dark"])
    for i in range(8):
        c, d = math.cos(i * math.pi / 4 + turn), math.sin(i * math.pi / 4 + turn)
        t032_cyl_between(pb, (-0.33 + c * 0.58, d * 0.64, 0.96), (-0.33 + c * 0.32, d * 0.36, 1.10), 0.014, 0.01, PALETTE["bronze_light"], n=5)
    cyl(pb, 0.34, 0.34, 0.035, (-0.33, 0.0, 1.115), PALETTE["bronze_light"], n=8, rot=(0.0, 0.0, turn), sxy=(1.0, 1.1))
    cyl(pb, 0.22, 0.22, 0.13, (-0.33, 0.0, 1.195), PALETTE["indigo"], n=8, rot=(0.0, 0.0, turn), sxy=(1.0, 1.1))
    for index in range(8):
        angle = index * math.pi / 4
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
    pb.add_ring(0.27, 0.055, 0.045, (0.52, -0.56, 1.19), PALETTE["bronze_light"], vertices=24, rot_euler=(math.pi * 0.5, 0.0, 0.0))
    for tooth in range(8):
        angle = tooth * math.tau / 8 + 0.39
        box(pb, (0.06, 0.045, 0.06), (0.52 + math.cos(angle) * 0.31, -0.56, 1.19 + math.sin(angle) * 0.31), PALETTE["bronze"], rot=(0.0, -angle, 0.0))
    pb.add_ring(0.17, 0.035, 0.035, (0.52, -0.56, 1.19), PALETTE["gold"], vertices=18, rot_euler=(math.pi * 0.5, 0.0, 0.75))
    pb.add_sphere(0.075, (0.52, -0.56, 1.19), PALETTE["teal"])
    # Anvil on a slate stump and a quench bowl.
    cyl(pb, 0.10, 0.09, 0.14, (0.52, -0.12, 0.19), PALETTE["stone"])
    box(pb, (0.09, 0.08, 0.05), (0.52, -0.12, 0.285), PALETTE["bronze_dark"])
    box(pb, (0.24, 0.09, 0.05), (0.52, -0.12, 0.335), PALETTE["ink"])
    box(pb, (0.07, 0.05, 0.03), (0.665, -0.12, 0.34), PALETTE["ink"], rot=(0.0, 0.3, 0.0))
    cyl(pb, 0.10, 0.12, 0.12, (0.60, 0.30, 0.18), PALETTE["bronze"])
    cyl(pb, 0.095, 0.095, 0.012, (0.60, 0.30, 0.243), PALETTE["teal_light"])


def build_lake_pavilion(pb: PartBuilder):
    # Mirror Lake pavilion: stepped stone base & porcelain deck with central inlaid mirror pool,
    # open columns, arched eaves brackets, 3-side arched balustrades, open front with stepping stones,
    # hanging moonlight lanterns on fascia corners, and signature teal scale roof (bounds: 1.60 x 1.40 x 1.40).

    # 1. Stepped base plinth + porcelain deck + central inlaid mirror + front stepping stones (x +-0.80, y +-0.70)
    stone_plinth(pb, 1.60, 1.40, 0.075, block=0.32, base_z=0.0)
    # Gold perimeter deck collar seated just below the pearl plank tops so the alternating pearl deck reads clearly
    box(pb, (1.48, 1.26, 0.024), (0.0, 0.0, 0.125), PALETTE["shell_gold"])
    for index in range(6):
        box(pb, (1.42 - (index % 2) * 0.025, 0.198, 0.068), (0.0, -0.50 + index * 0.20, 0.118), PEARL_TONES[(index * 3) % 5])
    # Front (-Y) lakeside stepping stones leading cleanly up onto the open deck (within y >= -0.70)
    box(pb, (0.56, 0.13, 0.078), (0.0, -0.635, 0.040), PALETTE["stone_light"])
    box(pb, (0.48, 0.11, 0.074), (0.0, -0.575, 0.114), PALETTE["cream_warm"])
    # Preserved central inlaid mirror pool on the deck floor
    cyl(pb, 0.24, 0.24, 0.014, (0.0, -0.02, 0.158), PALETTE["teal_light"], n=8)
    pb.add_ring(0.25, 0.042, 0.022, (0.0, -0.02, 0.160), PALETTE["shell_gold"], vertices=8)

    # 2. Open pavilion columns (4 corners + rear center, r=0.058 >= 0.055; all 4 sides open)
    cx, cy = 0.58, 0.48
    for px, py in ((-cx, -cy), (cx, -cy), (-cx, cy), (cx, cy), (0.0, cy)):
        t032_temple_column(pb, px, py, 0.15, 0.67, radius=0.058)
        cyl(pb, 0.065, 0.065, 0.032, (px, py, 0.40), PALETTE["teal_muted"], n=6)

    # 3. Arched eaves brackets under the cornice (thickness 0.056 >= 0.05) + 3-side arched balustrades
    t032_eave_arch(pb, (-cx, -cy), (cx, -cy), 0.82, 0.14, 0.058, PALETTE["cream_shadow"], trim_tone=PALETTE["teal_muted"], segments=4)
    t032_eave_arch(pb, (-cx, -cy), (-cx, cy), 0.82, 0.13, 0.058, PALETTE["cream_shadow"], trim_tone=PALETTE["teal_muted"], segments=4)
    t032_eave_arch(pb, (cx, -cy), (cx, cy), 0.82, 0.13, 0.058, PALETTE["cream_shadow"], trim_tone=PALETTE["teal_muted"], segments=4)
    t032_eave_arch(pb, (-cx, cy), (0.0, cy), 0.82, 0.10, 0.056, PALETTE["cream_shadow"], trim_tone=PALETTE["teal_muted"], segments=4)
    t032_eave_arch(pb, (0.0, cy), (cx, cy), 0.82, 0.10, 0.056, PALETTE["cream_shadow"], trim_tone=PALETTE["teal_muted"], segments=4)

    # Arched balustrades on -X, +X, and +Y sides; front (-Y) stays completely open as the lakeside entrance
    t032_arched_balustrade(pb, (-cx, -cy + 0.05), (-cx, cy - 0.05), 0.15, 0.27, 3, PALETTE["cream_warm"], PALETTE["teal_dark"], PALETTE["cream_shadow"])
    t032_arched_balustrade(pb, (cx, -cy + 0.05), (cx, cy - 0.05), 0.15, 0.27, 3, PALETTE["cream_warm"], PALETTE["teal_dark"], PALETTE["cream_shadow"])
    t032_arched_balustrade(pb, (-cx + 0.05, cy), (-0.05, cy), 0.15, 0.27, 1, PALETTE["cream_warm"], PALETTE["teal_dark"], PALETTE["cream_shadow"])
    t032_arched_balustrade(pb, (0.05, cy), (cx - 0.05, cy), 0.15, 0.27, 1, PALETTE["cream_warm"], PALETTE["teal_dark"], PALETTE["cream_shadow"])

    # 4. Fascia band (vertical side trim only) + unified 4-tier overlapping hipped teal scale roof (x +-0.80, y +-0.70)
    box(pb, (1.44, 1.24, 0.034), (0.0, 0.0, 0.837), PALETTE["cream_shadow"])
    box(pb, (1.56, 1.36, 0.044), (0.0, 0.0, 0.876), PALETTE["cream_shadow"])
    box(pb, (1.58, 1.38, 0.018), (0.0, 0.0, 0.904), PALETTE["shell_gold"])
    for sx in (-1, 1):
        for sy in (-1, 1):
            t032_hanging_lantern(pb, sx * 0.705, sy * 0.605, 0.855, PALETTE["star_blue_light"])
            # Golden corner eave ornament perched on the skirt corners (inside +-0.80, +-0.70)
            gem(pb, 0.034, 0.068, (sx * 0.755, sy * 0.655, 0.938), PALETTE["gold"], n=4)

    # 5. Unified 4-tier overlapping hipped teal scale roof: 1 pure color per tier (teal_dark -> teal_muted -> teal -> teal_light),
    #    uniform slope and uniform spacing per tier, each upper tier overlapping slightly over the tier below (top z=1.40)
    roof_tiers = (
        # (z_bot, z_top, hx_bot, hx_top, count_x, count_y, tone)
        (0.902, 1.018, 0.775, 0.585, 4, 3, PALETTE["teal_dark"]),
        (0.996, 1.116, 0.618, 0.425, 3, 2, PALETTE["teal_muted"]),
        (1.094, 1.214, 0.455, 0.262, 2, 2, PALETTE["teal"]),
        (1.192, 1.308, 0.292, 0.088, 1, 1, PALETTE["teal_light"]),
    )
    aspect_y = 0.675 / 0.775
    for z0, z1, hx0, hx1, nx_tiles, ny_tiles, tone in roof_tiers:
        hy0, hy1 = hx0 * aspect_y, hx1 * aspect_y
        # Solid hipped tier backing (each upper tier starts 0.022 below previous top and overhangs cleanly)
        pb.add_loft([rect_points(0.0, 0.0, z0, hx0, hy0), rect_points(0.0, 0.0, z1, hx1, hy1)], tone)
        # Uniform-slope, uniformly spaced overlapping scale tiles arrayed on all 4 sloped faces
        dz = z1 - z0
        run_x = hx0 - hx1
        run_y = hy0 - hy1
        slope_x = math.atan2(dz, run_x)
        slope_y = math.atan2(dz, run_y)
        len_x = math.hypot(run_x, dz) * 0.96
        len_y = math.hypot(run_y, dz) * 0.96
        z_mid = (z0 + z1) * 0.5 + 0.010
        x_mid = (hx0 + hx1) * 0.5
        y_mid = (hy0 + hy1) * 0.5
        # Front (-Y) and Back (+Y) faces
        span_x = (hx0 + hx1) * 0.88
        tile_w_x = (span_x / nx_tiles) * 0.90
        for sy in (-1, 1):
            for i in range(nx_tiles):
                tx = -span_x * 0.5 + (i + 0.5) * (span_x / nx_tiles)
                box(pb, (tile_w_x, len_y, 0.024), (tx, sy * y_mid, z_mid), tone, rot=(-sy * slope_y, 0.0, 0.0))
        # Left (-X) and Right (+X) faces
        span_y = (hy0 + hy1) * 0.88
        tile_w_y = (span_y / ny_tiles) * 0.90
        for sx in (-1, 1):
            for i in range(ny_tiles):
                ty = -span_y * 0.5 + (i + 0.5) * (span_y / ny_tiles)
                box(pb, (len_x, tile_w_y, 0.024), (sx * x_mid, ty, z_mid), tone, rot=(0.0, sx * slope_x, 0.0))
    # 4 crisp corner hip ridges tying all 4 tiers into one cohesive pavilion roof
    for sx in (-1, 1):
        for sy in (-1, 1):
            t032_bar_between(pb, (sx * 0.745, sy * 0.648, 0.916), (sx * 0.095, sy * 0.083, 1.305), 0.036, PALETTE["teal_dark"])
    # Finial crown reaching exact top z=1.40
    cyl(pb, 0.11, 0.075, 0.036, (0.0, 0.0, 1.308), PALETTE["bronze_dark"], n=8)
    cyl(pb, 0.072, 0.048, 0.026, (0.0, 0.0, 1.335), PALETTE["shell_gold"], n=6)
    gem(pb, 0.052, 0.092, (0.0, 0.0, 1.354), PALETTE["gold_light"], n=4, phase=math.pi * 0.25)


# --- T031 sanctum flora helpers ---
def t031_wobble_ring(rx, ry, z, n, phase=0.0, wobble=0.0, seed=0.0):
    pts = []
    for i in range(n):
        a = phase + i * math.tau / n
        mod = 1.0 + wobble * (0.65 * math.cos(2.0 * a + seed) + 0.35 * math.sin(3.0 * a - seed * 0.7))
        pts.append(Vector((math.cos(a) * rx * mod, math.sin(a) * ry * mod, z)))
    return pts


def t031_trunk(pb: PartBuilder, spine, n=7, phase=0.25, root_wobble=0.11):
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
    pb.add_loft(rings, (PALETTE["wood_dark"], PALETTE["nature_wood"], PALETTE["wood_light"]))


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
    # A low broad shoulder and a compact crown give the light a long, continuous falloff.
    origin = Vector(center)
    rot = Euler((tilt[0], tilt[1], 0.0), 'XYZ').to_matrix()
    half_step = math.pi / n
    profile = (
        (0.42, -h_down, 0.0, wobble * 0.35),
        (0.85, -h_down * 0.63, half_step, wobble * 0.72),
        (1.00, 0.0, 0.0, wobble),
        (0.88, h_up * 0.45, half_step, wobble * 0.75),
        (0.56, h_up * 0.85, 0.0, wobble * 0.50),
        (0.23, h_up, half_step, wobble * 0.25),
    )
    rings = []
    for scale, z_local, ph_off, w_amp in profile:
        local_ring = t031_wobble_ring(rx * scale, ry * scale, z_local, n, phase + ph_off, w_amp, seed)
        rings.append([tuple(origin + rot @ p) for p in local_ring])
    pb.add_loft(rings, tones)
    pb.add_sprigs(rings[-2], rx, tones, seed)


def t031_foliage_pad(pb: PartBuilder, center, rx, ry, h_down, h_up, tones, n=8, phase=0.0, tilt=(0.0, 0.0), wobble=0.15, seed=0.0):
    # Four overlapping cushions spiral up the bending trunk. The edges tuck under like little clouds.
    origin = Vector(center)
    rot = Euler((tilt[0], tilt[1], 0.0), 'XYZ').to_matrix()
    half_step = math.pi / n
    profile = (
        (0.38, -h_down * 1.30, 0.0, wobble * 0.45),
        (0.82, -h_down * 0.88, half_step, wobble),
        (1.00, 0.0, 0.0, wobble),
        (0.94, h_up * 0.76, half_step, wobble * 0.82),
        (0.66, h_up * 1.35, 0.0, wobble * 0.55),
        (0.29, h_up * 1.64, half_step, wobble * 0.30),
    )

    def make_cloud_ring(sx, sy, z_local, ph, w_amp):
        raw = []
        for i in range(n):
            a = ph + i * math.tau / n
            mod = 1.0 + w_amp * (0.34 * math.cos(2.0 * a + seed) + 0.46 * math.sin(3.0 * a - seed * 1.3) + 0.54 * math.sin(6.0 * a + seed))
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
    pb.add_loft(rings, tones)
    pb.add_sprigs(rings[-2], rx, tones, seed)


def t031_cypress_tuft(pb: PartBuilder, base, radius, height, azimuth, lean_rad, tones, n=7, phase=0.0, wobble=0.09):
    # Elongated teardrop foliage tuft (taller than wide, rounded underside, pointed tip, half-step staggered rings).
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
    pb.add_loft(rings, tones)
    pb.add_sprigs(rings[-2], radius, tones, azimuth)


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
    pb.add_loft(rings, tones)
    pb.add_sprigs(rings[-2], rx, tones, seed)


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
    pb.add_loft(rings, tones)
    pb.add_sprigs(rings[-2], rx, tones, seed)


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
    b1 = make_ring(0.87, height * 0.49, 0.47, tilt_frac=0.22, mods=h_mods, twist_frac=0.45)
    t_top = make_ring(top_scale, height, 1.00, tilt_frac=1.00, twist_frac=1.00, clamp_max_z=height)
    top_center_z = sum(p[2] for p in t_top) / n
    b2 = make_ring(top_scale + 0.19, max(height * 0.66, top_center_z - height * 0.16), 0.78, tilt_frac=0.62, mods=c_mods, twist_frac=0.76)

    # Wear just the exposed corners. Keep a broad plane on each face and on the tilted top.
    def worn(ring):
        return [
            Vector(point).lerp(Vector(ring[(i + side) % n]), 0.12)
            for i, point in enumerate(ring) for side in (-1, 1)
        ]

    def between(a, b, t):
        return [Vector(p).lerp(Vector(q), t) for p, q in zip(a, b)]

    centre = sum(map(Vector, t_top), Vector()) / n
    cap = [Vector(p).lerp(centre, 0.12) for p in t_top]
    pb.add_loft([worn(ring) for ring in (
        skirt_bot, skirt_top, b1, between(b1, b2, 0.82), b2,
        between(b2, t_top, 0.79), t_top, cap,
    )], tones)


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


def t031_chamfered_rect_ring(hx, hy, chamfer, z):
    # Strictly convex 8-vertex chamfered rectangle in CCW order, symmetric about origin.
    c = min(chamfer, hx * 0.45, hy * 0.45)
    return [
        (-hx + c, -hy, z),
        (hx - c, -hy, z),
        (hx, -hy + c, z),
        (hx, hy - c, z),
        (hx - c, hy, z),
        (-hx + c, hy, z),
        (-hx, hy - c, z),
        (-hx, -hy + c, z),
    ]


def t031_hollow_curb_ring(pb: PartBuilder, hx, hy, chamfer, wall_w, z0, z1, bevel_in, tone):
    # Closed 8-segment beveled stone coping rim around a chamfered-rectangle planter cavity.
    bm = bmesh.new()
    in_c = max(0.012, chamfer - wall_w * 0.55)
    top_c = max(0.012, chamfer - bevel_in * 0.60)
    ob = [bm.verts.new(p) for p in t031_chamfered_rect_ring(hx, hy, chamfer, z0)]
    ot = [bm.verts.new(p) for p in t031_chamfered_rect_ring(hx - bevel_in, hy - bevel_in, top_c, z1)]
    it = [bm.verts.new(p) for p in t031_chamfered_rect_ring(hx - wall_w, hy - wall_w, in_c, z1)]
    ib = [bm.verts.new(p) for p in t031_chamfered_rect_ring(hx - wall_w, hy - wall_w, in_c, z0)]
    count = len(ob)
    for i in range(count):
        j = (i + 1) % count
        bm.faces.new((ob[i], ob[j], ot[j], ot[i]))
        bm.faces.new((ot[i], ot[j], it[j], it[i]))
        bm.faces.new((it[i], it[j], ib[j], ib[i]))
        bm.faces.new((ib[i], ib[j], ob[j], ob[i]))
    pb._finalize_part_mesh(bm, tone, bevel_width=0.0, bevel_segments=0, smooth=False)


def t031_star_blossom(pb: PartBuilder, center, radius, cup_h, tilt_euler, petal_tone, center_tone, phase=0.0):
    # 5-pointed upward-cupped star blossom (20 tris) with a faceted golden diamond core (8 tris).
    rot_mat = Euler(tilt_euler, 'XYZ').to_matrix().to_4x4()
    shift = Vector(center)

    bm = bmesh.new()
    v_bot = bm.verts.new((0.0, 0.0, -cup_h * 0.30))
    v_hub = bm.verts.new((0.0, 0.0, cup_h * 0.14))
    tips = []
    notches = []
    for i in range(5):
        a_tip = phase + i * math.tau / 5.0
        a_notch = a_tip + math.pi / 5.0
        tips.append(bm.verts.new((math.cos(a_tip) * radius, math.sin(a_tip) * radius, cup_h)))
        notches.append(bm.verts.new((math.cos(a_notch) * radius * 0.54, math.sin(a_notch) * radius * 0.54, cup_h * 0.38)))
    for i in range(5):
        prev_n = notches[(i - 1) % 5]
        curr_n = notches[i]
        tip = tips[i]
        bm.faces.new((v_hub, prev_n, tip))
        bm.faces.new((v_hub, tip, curr_n))
        bm.faces.new((v_bot, tip, prev_n))
        bm.faces.new((v_bot, curr_n, tip))
    bmesh.ops.transform(bm, matrix=rot_mat, verts=bm.verts)
    bmesh.ops.translate(bm, vec=shift, verts=bm.verts)
    pb._finalize_part_mesh(bm, petal_tone, bevel_width=0.0, bevel_segments=0, smooth=False)

    bm_c = bmesh.new()
    r_c = radius * 0.30
    z_mid = cup_h * 0.42
    v_lo = bm_c.verts.new((0.0, 0.0, cup_h * 0.08))
    v_hi = bm_c.verts.new((0.0, 0.0, cup_h * 0.88))
    eq = [
        bm_c.verts.new((math.cos(phase + 0.35 + k * math.pi * 0.5) * r_c, math.sin(phase + 0.35 + k * math.pi * 0.5) * r_c, z_mid))
        for k in range(4)
    ]
    for k in range(4):
        nk = (k + 1) % 4
        bm_c.faces.new((eq[k], eq[nk], v_hi))
        bm_c.faces.new((eq[nk], eq[k], v_lo))
    bmesh.ops.transform(bm_c, matrix=rot_mat, verts=bm_c.verts)
    bmesh.ops.translate(bm_c, vec=shift, verts=bm_c.verts)
    pb._finalize_part_mesh(bm_c, center_tone, bevel_width=0.0, bevel_segments=0, smooth=False)


def t031_notched_lily_pad(pb: PartBuilder, center_xy, radius, notch_angle, notch_gap, height, dark_tone, top_tone, rim_steps=3, seed=0.0):
    # Two-tone lily pad with an open V-notch built from two strictly convex halves so triangulation never fills the cut.
    cx, cy = center_xy
    half_gap = notch_gap * 0.5
    halves = (
        (notch_angle + half_gap, notch_angle + math.pi),
        (notch_angle + math.pi, notch_angle + math.tau - half_gap),
    )

    def half_ring(a0, a1, scale, z_center, z_rim):
        pts = [(cx, cy, z_center)]
        for i in range(rim_steps + 1):
            t = i / float(rim_steps)
            a = a0 + (a1 - a0) * t
            wob = 1.0 + 0.05 * math.sin(3.0 * a + seed)
            pts.append((cx + math.cos(a) * radius * scale * wob, cy + math.sin(a) * radius * scale * wob, z_rim))
        return pts

    for a0, a1 in halves:
        pb.add_loft(
            [
                half_ring(a0, a1, 0.90, 0.0, 0.0),
                half_ring(a0, a1, 1.00, height * 0.56, height * 0.64),
            ],
            dark_tone,
        )
        pb.add_loft(
            [
                half_ring(a0, a1, 0.95, height * 0.48, height * 0.56),
                half_ring(a0, a1, 0.85, height * 0.88, height),
            ],
            top_tone,
        )


def t031_lotus_petal(pb: PartBuilder, origin, azimuth, pitch_rad, length, width, thickness, curl_rad, tone):
    # Plump, upward-curving pointed lotus petal (16 tris) with faceted top ridge and lower keel.
    bm = bmesh.new()
    v0 = bm.verts.new((0.0, 0.0, 0.0))

    x1 = length * 0.36
    z1 = length * 0.06 * math.sin(curl_rad)
    w1 = width * 0.52
    t1 = thickness * 0.52
    r1 = [
        bm.verts.new((x1, -w1, z1)),
        bm.verts.new((x1, 0.0, z1 + t1)),
        bm.verts.new((x1, w1, z1)),
        bm.verts.new((x1, 0.0, z1 - t1)),
    ]

    x2 = length * 0.72
    z2 = length * 0.24 * math.sin(curl_rad)
    w2 = width * 0.42
    t2 = thickness * 0.38
    r2 = [
        bm.verts.new((x2, -w2, z2)),
        bm.verts.new((x2, 0.0, z2 + t2)),
        bm.verts.new((x2, w2, z2)),
        bm.verts.new((x2, 0.0, z2 - t2)),
    ]

    x3 = length * (1.0 - 0.16 * (1.0 - math.cos(curl_rad)))
    z3 = length * 0.46 * math.sin(curl_rad)
    v3 = bm.verts.new((x3, 0.0, z3))

    for k in range(4):
        nk = (k + 1) % 4
        bm.faces.new((v0, r1[nk], r1[k]))
        bm.faces.new((r1[k], r1[nk], r2[nk], r2[k]))
        bm.faces.new((r2[k], r2[nk], v3))

    rot_mat = Euler((0.0, 0.0, azimuth), 'XYZ').to_matrix().to_4x4() @ Euler((0.0, -pitch_rad, 0.0), 'XYZ').to_matrix().to_4x4()
    bmesh.ops.transform(bm, matrix=rot_mat, verts=bm.verts)
    bmesh.ops.translate(bm, vec=Vector(origin), verts=bm.verts)
    pb._finalize_part_mesh(bm, tone, bevel_width=0.0, bevel_segments=0, smooth=False)


def t031_reed_blade(pb: PartBuilder, base_xy, azimuth, stations, base_tone, tip_tone=None):
    # Tapering arched or mid-kinked reed leaf ribbon with a triangular midrib cross-section (solid under backface culling).
    bx, by = base_xy
    ux, uy = math.cos(azimuth), math.sin(azimuth)
    vx, vy = -uy, ux
    rings = []
    count = len(stations)
    for idx, (r, z, hw, thick) in enumerate(stations):
        if idx == 0:
            dr = stations[1][0] - r
            dz = stations[1][1] - z
        elif idx == count - 1:
            dr = r - stations[idx - 1][0]
            dz = z - stations[idx - 1][1]
        else:
            dr = stations[idx + 1][0] - stations[idx - 1][0]
            dz = stations[idx + 1][1] - stations[idx - 1][1]
        mag = max(1e-4, math.hypot(dr, dz))
        nr, nz = -dz / mag, dr / mag
        cx, cy = bx + ux * r, by + uy * r
        rings.append([
            (cx - vx * hw, cy - vy * hw, z),
            (cx + vx * hw, cy + vy * hw, z),
            (cx + ux * nr * thick, cy + uy * nr * thick, z + nz * thick),
        ])
    if tip_tone and count >= 3:
        pb.add_loft(rings[:-1], base_tone)
        pb.add_loft(rings[-2:], tip_tone)
    else:
        pb.add_loft(rings, base_tone)


def t031_reed_plume(pb: PartBuilder, stalk_pts, stalk_r, plume_len, plume_r, stalk_tone, plume_tones):
    # Slender curved reed stalk (3-sided loft) topped with an elongated 3-band staggered-diamond seed plume.
    stalk_rings = []
    for idx, pt in enumerate(stalk_pts):
        p = Vector(pt)
        if idx == 0:
            axis = (Vector(stalk_pts[1]) - p).normalized()
        elif idx == len(stalk_pts) - 1:
            axis = (p - Vector(stalk_pts[idx - 1])).normalized()
        else:
            axis = (Vector(stalk_pts[idx + 1]) - Vector(stalk_pts[idx - 1])).normalized()
        ref = Vector((1.0, 0.0, 0.0)) if abs(axis.z) > 0.92 else Vector((0.0, 0.0, 1.0))
        u = axis.cross(ref).normalized()
        v = axis.cross(u).normalized()
        rad = stalk_r[0] + (stalk_r[1] - stalk_r[0]) * (idx / float(len(stalk_pts) - 1))
        stalk_rings.append([tuple(p + (u * math.cos(k * math.tau / 3.0) + v * math.sin(k * math.tau / 3.0)) * rad) for k in range(3)])
    pb.add_loft(stalk_rings, stalk_tone)

    base = Vector(stalk_pts[-1])
    axis = (base - Vector(stalk_pts[-2])).normalized()
    ref = Vector((1.0, 0.0, 0.0)) if abs(axis.z) > 0.92 else Vector((0.0, 0.0, 1.0))
    u = axis.cross(ref).normalized()
    v = axis.cross(u).normalized()

    def plume_ring(frac, rad, phase):
        c = base + axis * (plume_len * frac)
        return [tuple(c + (u * math.cos(phase + k * math.pi * 0.5) + v * math.sin(phase + k * math.pi * 0.5)) * rad) for k in range(4)]

    p0 = plume_ring(0.00, stalk_r[1] * 1.15, 0.0)
    p1 = plume_ring(0.28, plume_r, math.pi * 0.25)
    p2 = plume_ring(0.72, plume_r * 0.88, 0.0)
    p3 = plume_ring(1.00, plume_r * 0.16, math.pi * 0.25)
    pb.add_loft([p0, p1], plume_tones[0])
    pb.add_loft([p1, p2], plume_tones[1])
    pb.add_loft([p2, p3], plume_tones[2])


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
        n=10,
        phase=0.25,
        root_wobble=0.11,
    )
    t031_branch(pb, (0.054, 0.036, 0.48), (-0.16, -0.05, 0.72), 0.062, 0.036, PALETTE["nature_wood"], n=6)
    t031_branch(pb, (0.070, 0.046, 0.53), (0.18, 0.03, 0.74), 0.056, 0.032, PALETTE["wood_light"], n=6)

    teal_band = (PALETTE["nature_leaf_dark"], PALETTE["nature_leaf"], PALETTE["nature_leaf_light"])
    silver_top = (PALETTE["nature_leaf_dark"], PALETTE["nature_leaf"], PALETTE["silver_leaf_light"])
    silver_mid_top = (PALETTE["nature_leaf_dark"], PALETTE["nature_leaf"], PALETTE["silver_leaf"])

    # Large central cushion heart flanked by 4 half-embedded side lobes; outer X/Y balance at +/-0.51.
    t031_cushion_cluster(pb, (0.00, 0.01, 0.97), 0.42, 0.41, 0.14, 0.39, teal_band, n=12, phase=0.20, tilt=(0.04, -0.03), wobble=0.05, seed=1.1)
    t031_cushion_cluster(pb, (-0.18, -0.04, 0.87), 0.33, 0.31, 0.07, 0.29, silver_top, n=11, phase=0.52, tilt=(0.05, -0.09), wobble=0.05, seed=2.4)
    t031_cushion_cluster(pb, (0.18, 0.05, 0.82), 0.33, 0.30, 0.07, 0.26, teal_band, n=11, phase=0.15, tilt=(-0.05, 0.09), wobble=0.05, seed=3.7)
    t031_cushion_cluster(pb, (0.04, -0.19, 0.76), 0.31, 0.32, 0.07, 0.25, teal_band, n=11, phase=0.82, tilt=(0.08, 0.03), wobble=0.05, seed=4.9)
    t031_cushion_cluster(pb, (-0.05, 0.19, 0.90), 0.31, 0.32, 0.07, 0.26, silver_mid_top, n=11, phase=0.40, tilt=(-0.07, -0.05), wobble=0.05, seed=6.2)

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
    # Lavender cloud-pruned pine: S-curved moonstone trunk threaded through 4 irregular cloud cushions.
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
        n=10,
        phase=0.35,
        root_wobble=0.11,
    )

    lav_band = (PALETTE["lavender_leaf_dark"], PALETTE["lavender_leaf"], PALETTE["lavender_leaf_light"])

    # 4 ascending staggered foliage cushions with distinct 3-6 deg tilts in different directions.
    t031_foliage_pad(pb, (-0.09, -0.09, 0.49), 0.46, 0.46, 0.09, 0.13, lav_band, n=16, phase=0.22, tilt=(0.07, -0.09), wobble=0.15, seed=1.4)
    t031_foliage_pad(pb, (0.14, 0.14, 0.94), 0.41, 0.41, 0.07, 0.11, lav_band, n=16, phase=0.64, tilt=(-0.08, 0.09), wobble=0.16, seed=2.9)
    t031_foliage_pad(pb, (-0.11, -0.04, 1.32), 0.34, 0.33, 0.06, 0.10, lav_band, n=15, phase=0.14, tilt=(0.09, 0.06), wobble=0.15, seed=4.7)
    t031_foliage_pad(pb, (0.07, 0.06, 1.60), 0.24, 0.23, 0.05, 0.08, lav_band, n=15, phase=0.52, tilt=(-0.06, -0.08), wobble=0.14, seed=6.1)

    # 5 starlight buds seated on the low mound tops, including one tucked beside the curved trunk inside Gap 1.
    buds = (
        ((0.07, 0.06, 1.774), 0.056, 0.15, PALETTE["pale_gold_light"], 0.30),
        ((0.07, -0.15, 0.69), 0.052, 0.13, PALETTE["gold"], 0.70),
        ((-0.27, -0.24, 0.65), 0.048, 0.11, PALETTE["pale_gold_light"], 1.10),
        ((0.31, -0.01, 1.11), 0.048, 0.11, PALETTE["gold"], 1.50),
        ((-0.24, -0.15, 1.48), 0.044, 0.10, PALETTE["pale_gold_light"], 1.90),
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
        n=10,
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
        t031_cypress_tuft(pb, base, rad, height, math.radians(az_deg), math.radians(lean_deg), silver_band, n=11, phase=ph, wobble=0.09)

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
        n=10,
        phase=0.30,
        root_wobble=0.10,
    )
    # Two clearly visible thin branches reaching to lower-right and mid-left puffs.
    t031_branch(pb, (0.036, 0.024, 0.50), (-0.14, -0.14, 0.71), 0.026, 0.016, PALETTE["nature_wood"], n=6)
    t031_branch(pb, (0.030, 0.018, 0.39), (0.16, 0.16, 0.56), 0.026, 0.016, PALETTE["wood_light"], n=6)

    coral_band = (PALETTE["coral_leaf_dark"], PALETTE["coral_leaf"], PALETTE["coral_leaf_light"])

    # 3 distinct rounded puffs at 3 different heights & 35-deg screen positions; Puff 2 (-0.33) & Puff 3 (+0.33) balance origin.
    t031_leaf_puff(pb, (0.11, 0.08, 1.00), 0.165, 0.160, 0.110, 0.140, coral_band, n=11, phase=0.22, wobble=0.14, seed=1.5)
    t031_leaf_puff(pb, (-0.18, -0.18, 0.75), 0.150, 0.150, 0.100, 0.125, coral_band, n=11, phase=0.62, wobble=0.14, seed=3.1)
    t031_leaf_puff(pb, (0.19, 0.19, 0.59), 0.140, 0.140, 0.095, 0.115, coral_band, n=11, phase=0.41, wobble=0.14, seed=4.8)

    # 2 pale gold starlight buds: apex defines 1.20 m height, second perched on mid-left puff.
    gem(pb, 0.040, 0.09, (0.11, 0.08, 1.155), PALETTE["pale_gold_light"], phase=0.35)
    gem(pb, 0.036, 0.085, (-0.19, -0.19, 0.89), PALETTE["pale_gold_light"], phase=0.95)


def build_bush(pb: PartBuilder):
    # Unified low spreading sanctum shrub: 4 wide low cushions (width >= 1.47x height) deeply merged into one lumpy mound.
    teal_band = (PALETTE["nature_leaf_dark"], PALETTE["nature_leaf"], PALETTE["nature_leaf_light"])
    lav_band = (PALETTE["lavender_leaf_dark"], PALETTE["lavender_leaf"], PALETTE["lavender_leaf_light"])

    # Central teal mound + deeply overlapping left-front & front-right teal lobes + lower wider lavender cushion tucked half behind.
    t031_bush_cushion(pb, (-0.02, -0.01), 0.25, 0.21, 0.34, teal_band, n=10, phase=0.20, wobble=0.10, seed=1.3)
    t031_bush_cushion(pb, (-0.10, -0.08), 0.20, 0.17, 0.24, teal_band, n=10, phase=0.62, wobble=0.10, seed=2.7)
    t031_bush_cushion(pb, (0.09, 0.08), 0.21, 0.17, 0.26, lav_band, n=10, phase=0.38, wobble=0.10, seed=4.1)
    t031_bush_cushion(pb, (0.08, -0.09), 0.19, 0.16, 0.21, teal_band, n=10, phase=0.85, wobble=0.10, seed=5.5)

    # 2 starlight buds: crown sets exact 0.40 m height, second rests on the tucked lavender shoulder.
    gem(pb, 0.036, 0.08, (-0.02, -0.01, 0.36), PALETTE["pale_gold_light"], phase=0.30)
    gem(pb, 0.032, 0.075, (0.13, 0.08, 0.27), PALETTE["gold"], phase=0.85)


def build_tree_young_twin(pb: PartBuilder):
    # Shorter, wider Y-forked coral sapling: low fork into two unequal branches with 2 broad crowns + 1 low side puff.
    spine = (
        (0.000, 0.000, 0.000, 0.082),
        (0.000, 0.000, 0.065, 0.050),
        (-0.012, -0.008, 0.28, 0.044),
        (-0.085, -0.060, 0.58, 0.032),
        (-0.140, -0.095, 0.82, 0.022),
    )
    t031_trunk(
        pb,
        spine,
        n=10,
        phase=0.45,
        root_wobble=0.11,
    )
    # Strong opposite fork branching right-front to balance the silhouette cleanly around the trunk base.
    t031_branch(pb, (-0.010, -0.006, 0.27), (0.17, 0.13, 0.64), 0.034, 0.018, PALETTE["nature_wood"], n=6)
    t031_branch(pb, (0.080, 0.060, 0.45), (0.21, -0.08, 0.52), 0.020, 0.013, PALETTE["wood_light"], n=5)

    coral_band = (PALETTE["coral_leaf_dark"], PALETTE["coral_leaf"], PALETTE["coral_leaf_light"])
    lav_band = (PALETTE["lavender_leaf_dark"], PALETTE["lavender_leaf"], PALETTE["lavender_leaf_light"])

    # Two wide crowns at distinct heights + one small tucked lavender-coral accent puff.
    t031_leaf_puff(pb, (-0.15, -0.10, 0.86), 0.210, 0.195, 0.115, 0.145, coral_band, n=11, phase=0.18, wobble=0.14, seed=6.2)
    t031_leaf_puff(pb, (0.18, 0.14, 0.68), 0.185, 0.175, 0.105, 0.130, coral_band, n=11, phase=0.74, wobble=0.13, seed=7.9)
    t031_leaf_puff(pb, (0.21, -0.09, 0.54), 0.115, 0.110, 0.075, 0.095, lav_band, n=10, phase=0.50, wobble=0.12, seed=9.1)

    gem(pb, 0.042, 0.095, (-0.15, -0.10, 1.02), PALETTE["pale_gold_light"], phase=0.25)


def build_tree_young_lean(pb: PartBuilder):
    # Taller, slender wind-swept sapling with 4 staggered smaller puffs climbing a gentle S-curve.
    spine = (
        (0.000, 0.000, 0.000, 0.072),
        (0.008, -0.006, 0.070, 0.040),
        (0.055, -0.035, 0.45, 0.034),
        (0.015, 0.025, 0.86, 0.027),
        (-0.045, 0.040, 1.16, 0.018),
    )
    t031_trunk(
        pb,
        spine,
        n=10,
        phase=0.12,
        root_wobble=0.09,
    )
    t031_branch(pb, (0.045, -0.028, 0.54), (0.15, -0.11, 0.72), 0.022, 0.013, PALETTE["nature_wood"], n=5)
    t031_branch(pb, (0.022, 0.015, 0.78), (-0.14, -0.08, 0.94), 0.021, 0.013, PALETTE["wood_light"], n=5)
    t031_branch(pb, (0.000, 0.030, 0.95), (0.11, 0.12, 1.08), 0.018, 0.011, PALETTE["wood_light"], n=5)

    coral_band = (PALETTE["coral_leaf_dark"], PALETTE["coral_leaf"], PALETTE["coral_leaf_light"])

    # Four smaller stepped puffs creating a slender, tall silhouette clearly distinct from the 3-orb Y.
    t031_leaf_puff(pb, (-0.05, 0.04, 1.20), 0.135, 0.130, 0.105, 0.135, coral_band, n=11, phase=0.31, wobble=0.13, seed=2.3)
    t031_leaf_puff(pb, (0.12, 0.12, 1.07), 0.115, 0.110, 0.085, 0.105, coral_band, n=10, phase=0.82, wobble=0.14, seed=4.4)
    t031_leaf_puff(pb, (-0.14, -0.08, 0.92), 0.125, 0.120, 0.090, 0.110, coral_band, n=10, phase=0.15, wobble=0.14, seed=5.9)
    t031_leaf_puff(pb, (0.16, -0.11, 0.72), 0.120, 0.115, 0.080, 0.100, coral_band, n=10, phase=0.58, wobble=0.14, seed=8.2)

    gem(pb, 0.036, 0.085, (-0.05, 0.04, 1.34), PALETTE["pale_gold_light"], phase=0.40)
    gem(pb, 0.030, 0.072, (0.16, -0.11, 0.83), PALETTE["gold"], phase=1.10)


def build_bush_tall(pb: PartBuilder):
    # Upright narrow twin-peaked shrub (taller and narrower than `bush`): 1 tall teal crown + 1 mid side lobe + 1 low lavender base.
    teal_band = (PALETTE["nature_leaf_dark"], PALETTE["nature_leaf"], PALETTE["nature_leaf_light"])
    lav_band = (PALETTE["lavender_leaf_dark"], PALETTE["lavender_leaf"], PALETTE["lavender_leaf_light"])

    t031_bush_cushion(pb, (-0.03, -0.02), 0.18, 0.17, 0.49, teal_band, n=10, phase=0.35, wobble=0.11, seed=6.1)
    t031_bush_cushion(pb, (0.11, 0.05), 0.14, 0.13, 0.34, teal_band, n=9, phase=0.82, wobble=0.10, seed=7.4)
    t031_bush_cushion(pb, (-0.09, 0.09), 0.13, 0.12, 0.24, lav_band, n=9, phase=0.15, wobble=0.10, seed=8.8)

    gem(pb, 0.036, 0.082, (-0.03, -0.02, 0.51), PALETTE["pale_gold_light"], phase=0.22)
    gem(pb, 0.030, 0.070, (0.11, 0.05, 0.36), PALETTE["gold"], phase=0.77)


def build_bush_spread(pb: PartBuilder):
    # Wide, low ground-hugging 3-lobe cluster (wider and flatter than `bush`).
    teal_band = (PALETTE["nature_leaf_dark"], PALETTE["nature_leaf"], PALETTE["nature_leaf_light"])
    lav_band = (PALETTE["lavender_leaf_dark"], PALETTE["lavender_leaf"], PALETTE["lavender_leaf_light"])

    t031_bush_cushion(pb, (-0.13, -0.04), 0.24, 0.19, 0.27, teal_band, n=10, phase=0.48, wobble=0.10, seed=3.3)
    t031_bush_cushion(pb, (0.16, 0.06), 0.21, 0.18, 0.23, lav_band, n=10, phase=0.12, wobble=0.10, seed=4.9)
    t031_bush_cushion(pb, (0.02, -0.11), 0.18, 0.14, 0.20, teal_band, n=9, phase=0.75, wobble=0.10, seed=6.7)

    gem(pb, 0.034, 0.074, (-0.13, -0.04, 0.285), PALETTE["pale_gold_light"], phase=0.52)


# Degrees the light flower's stem and bud lean away from the game camera.
LF_LEAN_DEG = 15.0


def lf_petal(pb: PartBuilder, az_deg, base_z, stations, tones, place):
    # A continuous convex back and a folded inner face share the same translucent-looking rim.
    a = math.radians(az_deg)
    n = Vector((math.cos(a), math.sin(a), 0.0))
    t = Vector((-math.sin(a), math.cos(a), 0.0))
    rings = []
    for dz, r, w in stations:
        c = n * r + Vector((0.0, 0.0, base_z + dz))
        fold, thickness = w * 0.46, 0.002 + w * 0.10
        rim = c - n * fold
        rings.append([place(p) for p in (
            rim - t * w, c - t * (0.59 * w), c + n * (0.30 * w),
            c + t * (0.59 * w), rim + t * w, c - n * thickness,
        )])
    pb.add_loft(rings, tones)


def lf_rising_leaf(pb: PartBuilder, az_deg, path, tones):
    # Broad leaf that leaves the stem foot, sweeps up and out, and curls over at the tip. Station = (along, height,
    # half_width): the cross-section is a shallow channel (edges up, midrib down) built across the local leaf
    # direction, so the two halves catch the key light differently and the leaf never reads as a flat plate.
    a = math.radians(az_deg)
    d = Vector((math.cos(a), math.sin(a), 0.0))
    side = Vector((-math.sin(a), math.cos(a), 0.0))
    pts = [d * along + Vector((0.0, 0.0, h)) for along, h, _ in path]
    rings = []
    for i, (along, h, w) in enumerate(path):
        tangent = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        up = side.cross(tangent).normalized()
        if up.z < 0.0:
            up = -up
        c = pts[i]
        fold, thick = w * 0.32, 0.004 + w * 0.05
        rings.append([tuple(c - side * w + up * fold), tuple(c + up * 0.002), tuple(c + side * w + up * fold), tuple(c - up * thick)])
    pb.add_loft(rings, tones)


def lf_lit_stone(pb: PartBuilder, center_xy, rx, ry, height, phase, body, lit):
    # Faceted stone whose cap is painted in the flower's warm light; the side stays night stone.
    cx, cy = center_xy
    foot = ring_points(cx, cy, 0.0, rx, ry, 5, phase)
    shoulder = ring_points(cx, cy, height * 0.55, rx * 0.92, ry * 0.92, 5, phase + 0.2)
    cap = ring_points(cx, cy, height, rx * 0.55, ry * 0.55, 5, phase + 0.35)
    pb.add_loft([foot, shoulder], body)
    pb.add_loft([shoulder, cap], lit)


def build_light_flower(pb: PartBuilder):
    # Plaza light flower (2026-12-12, third pass: "꽃으로 안 읽힌다, 금색 잔처럼 보인다"). A tulip bud of six separate
    # pointed petals on a short stem, with two broad leaves sweeping up from the foot and a few warm-lit stones.
    # The game camera looks down 35 degrees along Blender azimuth -45 (azimuths 45 and 225 are screen right and left).
    # Seen from there an upright bud shows its open top and reads as a cup, so stem and bud lean away from the camera:
    # the lean stays in the view plane (still upright on screen) and turns the bud's side, the tulip silhouette, to us.
    lean = Matrix.Rotation(math.radians(-LF_LEAN_DEG), 3, Vector((1.0, 1.0, 0.0)).normalized())

    def place(p):
        return tuple(lean @ Vector(p))

    bud_z = 0.11
    # Short stem that ends inside the bud.
    t031_branch(pb, place((0.0, 0.0, -0.01)), place((0.006, -0.004, 0.08)), 0.024, 0.020, PALETTE["pale_gold_dark"], n=6)
    t031_branch(pb, place((0.006, -0.004, 0.08)), place((0.0, 0.0, bud_z + 0.06)), 0.020, 0.017, PALETTE["pale_gold_dark"], n=6)
    # Two broad leaves from the stem foot, sweeping up toward screen left and right and curling over at the tip.
    # The lit upper face is a warm spring green, as if catching the flower's light.
    leaf_tones = (PALETTE["nature_leaf"], PALETTE["lf_leaf_warm"], PALETTE["lf_leaf_warm_light"])
    lf_rising_leaf(pb, 248.0, (
        (0.010, 0.012, 0.012),
        (0.085, 0.060, 0.062),
        (0.175, 0.112, 0.078),
        (0.250, 0.138, 0.056),
        (0.300, 0.118, 0.004),
    ), leaf_tones)
    lf_rising_leaf(pb, 22.0, (
        (0.010, 0.012, 0.012),
        (0.080, 0.054, 0.058),
        (0.165, 0.100, 0.072),
        (0.235, 0.124, 0.052),
        (0.280, 0.106, 0.004),
    ), leaf_tones)
    # The bright inner whorl closes over the heart. The three outer tips peel away below it.
    inner = (
        (0.000, 0.020, 0.020),
        (0.060, 0.076, 0.059),
        (0.125, 0.105, 0.077),
        (0.185, 0.113, 0.074),
        (0.240, 0.101, 0.059),
        (0.283, 0.078, 0.042),
        (0.317, 0.056, 0.022),
        (0.345, 0.052, 0.003),
    )
    for az in (15.0, 135.0, 255.0):
        lf_petal(pb, az, bud_z, inner, (PALETTE["amber"], PALETTE["gold"], PALETTE["gold_light"]), place)
    outer = (
        (0.000, 0.022, 0.018),
        (0.030, 0.096, 0.056),
        (0.070, 0.138, 0.084),
        (0.130, 0.159, 0.099),
        (0.183, 0.160, 0.088),
        (0.232, 0.158, 0.061),
        (0.270, 0.175, 0.032),
        (0.293, 0.212, 0.003),
    )
    for az in (-45.0, 75.0, 195.0):
        lf_petal(pb, az, bud_z, outer, (PALETTE["amber_dark"], PALETTE["amber"], PALETTE["gold"]), place)
    # Warm-lit stones and two moss cushions at the foot.
    lf_lit_stone(pb, (0.16, -0.14), 0.062, 0.050, 0.050, 0.2, PALETTE["nature_stone_dark"], PALETTE["pale_gold_dark"])
    lf_lit_stone(pb, (-0.215, 0.12), 0.050, 0.042, 0.040, 1.1, PALETTE["nature_stone_dark"], PALETTE["bronze_light"])
    lf_lit_stone(pb, (-0.04, -0.20), 0.036, 0.030, 0.028, 2.3, PALETTE["nature_stone"], PALETTE["pale_gold_dark"])
    t031_pebble(pb, (0.235, 0.05), 0.060, 0.044, 0.022, ((0, 1.0), (75, 0.9), (150, 1.0), (220, 0.85), (295, 1.0)), PALETTE["nature_leaf_dark"], top_tilt_xy=(0.1, 0.05))
    t031_pebble(pb, (-0.12, -0.06), 0.048, 0.040, 0.018, ((10, 1.0), (100, 0.9), (190, 1.0), (280, 0.9)), PALETTE["nature_leaf"], top_tilt_xy=(-0.1, 0.0))


def build_flower_bed(pb: PartBuilder):
    # Chamfered constellation slate planter (0.70 x 0.50 x 0.25) with recessed indigo soil,
    # gold curb inlays & star studs, uneven crystal leaves, and 6 cupped 5-point star blossoms at 3 heights.
    # 1. Stepped chamfered stone curb: dark plinth (z=0..0.032), mid wall (0.030..0.068), beveled hollow coping (0.066..0.088).
    pb.add_loft(
        [t031_chamfered_rect_ring(0.350, 0.250, 0.058, 0.000), t031_chamfered_rect_ring(0.342, 0.242, 0.055, 0.032)],
        PALETTE["stone_dark"],
    )
    pb.add_loft(
        [t031_chamfered_rect_ring(0.336, 0.236, 0.054, 0.030), t031_chamfered_rect_ring(0.334, 0.234, 0.053, 0.068)],
        PALETTE["stone"],
    )
    t031_hollow_curb_ring(pb, 0.338, 0.238, 0.054, 0.054, 0.066, 0.088, 0.010, PALETTE["stone_light"])

    # 2. Gold constellation inlay lines & 3 diamond star studs seated proud on the coping top (z=0.088).
    inlay(pb, [(-0.22, -0.214), (0.22, -0.214)], 0.090, PALETTE["shell_gold"], thickness=0.014, proud=0.006)
    inlay(pb, [(-0.22, 0.214), (0.22, 0.214)], 0.090, PALETTE["shell_gold"], thickness=0.014, proud=0.006)
    inlay(pb, [(0.314, -0.14), (0.314, 0.14)], 0.090, PALETTE["shell_gold"], thickness=0.014, proud=0.006)
    inlay(pb, [(-0.314, -0.14), (-0.314, 0.14)], 0.090, PALETTE["shell_gold"], thickness=0.014, proud=0.006)
    for sx, sy in ((0.296, -0.198), (-0.07, -0.214), (-0.296, 0.198)):
        box(pb, (0.026, 0.026, 0.012), (sx, sy, 0.092), PALETTE["gold"], rot=(0.0, 0.0, math.pi * 0.25))

    # 3. Recessed indigo soil bed inside the planter cavity (top z=0.073 < 0.088 coping rim).
    pb.add_loft(
        [t031_chamfered_rect_ring(0.290, 0.190, 0.036, 0.056), t031_chamfered_rect_ring(0.258, 0.160, 0.030, 0.073)],
        PALETTE["indigo"],
    )

    # 4. Seven uneven leaning crystal leaves (heights 0.07..0.14) framing and filling the blossom bed.
    crystal_leaves = (
        ((-0.22, -0.08, 0.064), 0.023, 0.100, PALETTE["nature_leaf"], (0.30, -0.26), 0.2),
        ((-0.09, -0.10, 0.064), 0.021, 0.078, PALETTE["teal_muted"], (0.34, -0.08), 1.1),
        ((0.08, -0.10, 0.064), 0.022, 0.088, PALETTE["silver_leaf"], (0.32, 0.16), 2.0),
        ((0.22, -0.01, 0.064), 0.023, 0.112, PALETTE["nature_leaf"], (0.14, 0.34), 0.7),
        ((0.15, 0.09, 0.064), 0.024, 0.138, PALETTE["teal_muted"], (-0.24, 0.24), 1.6),
        ((-0.03, 0.10, 0.064), 0.023, 0.128, PALETTE["silver_leaf"], (-0.28, -0.10), 2.5),
        ((-0.20, 0.05, 0.064), 0.022, 0.096, PALETTE["nature_leaf"], (-0.20, -0.32), 0.4),
    )
    for base, rad, h, tone, lean, ph in crystal_leaves:
        shard(pb, base, rad, h, tone, lean=lean, n=3, phase=ph, sink=0.0)

    # 5. Six fuller cupped 5-point star blossoms on leaning stems across 3 clear height tiers (~0.12 / 0.17 / 0.23; peak=0.250).
    blossoms = (
        # (stem_root_xy, blossom_center, radius, cup_h, tilt_euler, petal_tone, phase)
        ((-0.03, 0.02), (-0.04, 0.03, 0.218), 0.064, 0.030, (0.22, 0.10, 0.0), PALETTE["pale_gold_light"], 0.18),
        ((0.10, 0.04), (0.12, 0.05, 0.208), 0.059, 0.028, (0.24, -0.15, 0.0), PALETTE["lavender_leaf_light"], 0.85),
        ((-0.15, -0.03), (-0.17, -0.04, 0.166), 0.056, 0.026, (0.26, 0.18, 0.0), PALETTE["coral_leaf_light"], 1.42),
        ((0.03, -0.07), (0.04, -0.09, 0.162), 0.055, 0.026, (0.30, -0.06, 0.0), PALETTE["star_blue_light"], 2.10),
        ((0.18, -0.06), (0.20, -0.07, 0.122), 0.052, 0.024, (0.32, -0.20, 0.0), PALETTE["coral_leaf_light"], 0.55),
        ((-0.12, 0.08), (-0.14, 0.09, 0.126), 0.052, 0.024, (0.18, 0.18, 0.0), PALETTE["lavender_leaf_light"], 1.80),
    )
    for (rx, ry), b_pos, rad, cup_h, tilt, tone, ph in blossoms:
        t031_branch(pb, (rx, ry, 0.060), (b_pos[0], b_pos[1], b_pos[2] - 0.004), 0.010, 0.008, PALETTE["nature_leaf_dark"], n=3)
        t031_star_blossom(pb, b_pos, rad, cup_h, tilt, tone, PALETTE["gold"], phase=ph)


def build_grass_tuft(pb: PartBuilder):
    # Five narrow blades with an arched spine and a crease down the middle.
    for i, (height, reach, hue) in enumerate((
        (0.18, 0.038, "nature_leaf"), (0.135, 0.078, "silver_leaf"),
        (0.144, 0.074, "nature_leaf"), (0.106, 0.090, "lavender_leaf"),
        (0.126, 0.087, "nature_leaf"),
    )):
        angle = i * 2.4
        c, s = math.cos(angle), math.sin(angle)
        rings = []
        for t, width in ((0, 0.008), (0.285, 0.016), (0.65, 0.015), (1, 0.001)):
            distance = 0.012 + reach * t * t
            rings.append([
                (c * (distance + d) - s * x, s * (distance + d) + c * x, height * t)
                for x, d in ((-width, 0), (0, 0.19 * width), (width, 0), (0, -0.21 * width))
            ])
        pb.add_loft(rings, (PALETTE[hue + "_dark"], PALETTE[hue], PALETTE[hue + "_light"]))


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
        (PALETTE["nature_stone_dark"], PALETTE["nature_stone"], PALETTE["nature_stone"]),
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
        (PALETTE["nature_stone_dark"], PALETTE["cream"], PALETTE["cream"]),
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
        (PALETTE["nature_stone_dark"], PALETTE["nature_stone_dark"], PALETTE["nature_stone_dark"]),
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
        (PALETTE["nature_stone_dark"], PALETTE["nature_stone_light"], PALETTE["nature_stone_light"]),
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
        (PALETTE["nature_stone_dark"], PALETTE["nature_stone_dark"], PALETTE["nature_stone_dark"]),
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
    # Night of Constellations altar: 2-tier stepped stage with -Y & -X stairs, flush bold star-map inlay,
    # open bronze-frame rear lantern pillars, low front corner lantern posts, and thick garland of glowing gems
    # (bounds: 1.80 x 1.20 x 1.00; stage floor |x|<=0.70, |y|<=0.40 kept low and clear; tri <= 2500).

    # 1. Two-tier stone & porcelain stage plinth (Tier 1: 1.80x1.20, Tier 2 recessed 0.06 -> 1.68x1.08)
    stone_plinth(pb, 1.80, 1.20, 0.095, block=0.30, base_z=0.0)
    box(pb, (1.68, 1.08, 0.090), (0.0, 0.0, 0.140), PALETTE["cream_shadow"])
    box(pb, (1.72, 1.12, 0.022), (0.0, 0.0, 0.104), PALETTE["stone_light"])
    # Striped night-indigo stage floor planks (z=0.185..0.212)
    for i in range(6):
        box(pb, (1.58, 0.160, 0.028), (0.0, -0.405 + i * 0.162, 0.198), PALETTE["indigo"] if i % 2 else PALETTE["indigo_light"])
    # Gold & shell_gold perimeter molding around the upper stage deck, cleanly split at the -Y and -X stair entries
    # Back (+Y) and Right (+X) continuous edges
    box(pb, (1.68, 0.044, 0.036), (0.0, 0.522, 0.200), PALETTE["shell_gold"])
    box(pb, (1.66, 0.022, 0.016), (0.0, 0.532, 0.220), PALETTE["gold"])
    box(pb, (0.044, 1.00, 0.036), (0.822, 0.0, 0.200), PALETTE["shell_gold"])
    box(pb, (0.022, 0.98, 0.016), (0.832, 0.0, 0.220), PALETTE["gold"])
    # Front (-Y) edge split left/right of the front stairs
    for sx in (-0.56, 0.56):
        box(pb, (0.56, 0.044, 0.036), (sx, -0.522, 0.200), PALETTE["shell_gold"])
        box(pb, (0.54, 0.022, 0.016), (sx, -0.532, 0.220), PALETTE["gold"])
    # Left (-X) edge split front/rear of the -X stairs
    for sy in (-0.38, 0.38):
        box(pb, (0.044, 0.28, 0.036), (-0.822, sy, 0.200), PALETTE["shell_gold"])
        box(pb, (0.022, 0.26, 0.016), (-0.832, sy, 0.220), PALETTE["gold"])

    # Two crisp 2-step ceremonial staircases: front (-Y) and left end (-X, primary game view), within bounds
    # Front (-Y) stairs: Step 1 proud to y=-0.60, Step 2 stepping cleanly up to the indigo deck
    box(pb, (0.52, 0.095, 0.104), (0.0, -0.552, 0.052), PALETTE["stone_light"])
    box(pb, (0.48, 0.095, 0.100), (0.0, -0.515, 0.152), PALETTE["cream_warm"])
    for sx in (-0.275, 0.275):
        box(pb, (0.052, 0.155, 0.198), (sx, -0.522, 0.099), PALETTE["stone"])
        box(pb, (0.062, 0.165, 0.020), (sx, -0.522, 0.206), PALETTE["shell_gold"])
    # Left (-X) stairs: Step 1 proud to x=-0.90, Step 2 landing cleanly onto the indigo deck
    box(pb, (0.095, 0.44, 0.104), (-0.852, 0.0, 0.052), PALETTE["stone_light"])
    box(pb, (0.095, 0.40, 0.100), (-0.815, 0.0, 0.152), PALETTE["cream_warm"])
    for sy in (-0.235, 0.235):
        box(pb, (0.155, 0.052, 0.198), (-0.822, sy, 0.099), PALETTE["stone"])
        box(pb, (0.165, 0.062, 0.020), (-0.822, sy, 0.206), PALETTE["shell_gold"])

    # Flush bold constellation inlay on the indigo stage floor (thickness 0.030, stars ~0.045, flat & walkable)
    cyl(pb, 0.165, 0.165, 0.012, (0.0, 0.0, 0.214), PALETTE["teal"], n=8)
    pb.add_ring(0.175, 0.030, 0.014, (0.0, 0.0, 0.215), PALETTE["shell_gold"], vertices=8)
    star_nodes = ((-0.58, -0.24), (-0.34, 0.06), (-0.54, 0.28), (0.36, -0.24), (0.58, 0.04), (0.34, 0.28))
    constellation_paths = (
        [star_nodes[0], star_nodes[1], star_nodes[2]],
        [star_nodes[1], (0.0, 0.0), star_nodes[3], star_nodes[4], star_nodes[5], (0.0, 0.0)],
    )
    for path in constellation_paths:
        inlay(pb, path, 0.214, PALETTE["gold"], thickness=0.030, proud=0.014)
    for index, (sx, sy) in enumerate(star_nodes):
        gem(pb, 0.046 if index % 2 == 0 else 0.042, 0.026, (sx, sy, 0.218), PALETTE["gold_light"], n=4, phase=index * 0.4)

    # 2. Rear bronze-cage lantern pillars (z=0.20..1.00) + low front corner lantern posts (z=0.20..0.55)
    for px in (-0.78, 0.78):
        t032_lantern_pillar(pb, px, 0.475, 0.205, 1.00)
        # Low front (-Y) corner lantern post (outside |x|<=0.70, |y|<=0.40)
        box(pb, (0.115, 0.115, 0.036), (px, -0.475, 0.222), PALETTE["stone_dark"])
        box(pb, (0.072, 0.072, 0.185), (px, -0.475, 0.330), PALETTE["stone"], taper=(0.86, 0.86))
        box(pb, (0.105, 0.105, 0.022), (px, -0.475, 0.428), PALETTE["bronze"])
        cyl(pb, 0.042, 0.042, 0.076, (px, -0.475, 0.475), PALETTE["gold_light"], n=6)
        box(pb, (0.115, 0.115, 0.036), (px, -0.475, 0.530), PALETTE["bronze_dark"], taper=(0.35, 0.35))

    # Bold sagging festival garland cord (thickness 0.024 >= 0.02) + 5 chunky hanging light gems
    lights = (PALETTE["gold"], PALETTE["violet"], PALETTE["teal"], PALETTE["coral"], PALETTE["gold_light"])
    cord = [(-0.74 + i * (1.48 / 6.0), 0.475, 0.725 - 0.155 * (1.0 - ((-0.74 + i * (1.48 / 6.0)) / 0.74) ** 2)) for i in range(7)]
    for p0, p1 in zip(cord, cord[1:]):
        t032_bar_between(pb, p0, p1, 0.024, PALETTE["shell_gold"])
    for index, (gx, gy, gz) in enumerate(cord[1:-1]):
        box(pb, (0.036, 0.036, 0.022), (gx, gy, gz - 0.015), PALETTE["bronze_dark"])
        gem(pb, 0.048, 0.105, (gx, gy, gz - 0.068), lights[index % 5], n=4, phase=math.pi * 0.25)


def build_memory_gate(pb: PartBuilder):
    # Gate of Memory: two facing halves of one cracked pearl eggshell with layered cut thickness
    # (cream outer / cream_warm cross-section / indigo_light interior), flush bold gold kintsugi cracks,
    # interlocking broken teeth, 2-tier slate plinths, and an inlaid stone threshold slab.
    # lock_x_bounds=True: raw X strictly in [-0.70, +0.70] centered at 0; passage |x|<=0.40 clear below z=1.20.
    def outline(a):
        return 0.70 * math.cos(a) ** 0.62, 1.52 * math.sin(a) ** 0.92

    # 1. Threshold stone slab across the passage floor (|x|<=0.40, |y|<=0.22, height 0.026 <= 0.03)
    box(pb, (0.80, 0.44, 0.020), (0.0, 0.0, 0.010), PALETTE["stone"])
    box(pb, (0.74, 0.36, 0.026), (0.0, 0.0, 0.013), PALETTE["stone_light"])
    inlay(pb, [(-0.31, 0.0), (0.31, 0.0)], 0.026, PALETTE["gold"], thickness=0.028, proud=0.008)
    gem(pb, 0.056, 0.016, (0.0, 0.0, 0.026), PALETTE["gold_light"], n=4)

    for side, end, reach_outer, reach_inner in ((-1, math.radians(80.0), 0.21, 0.10), (1, math.radians(72.0), 0.09, 0.19)):
        # 2. Two-tier base plinth under each shell foot (strictly x in [+-0.40, +-0.70], y in [-0.25, +0.25], z>=0)
        box(pb, (0.30, 0.50, 0.064), (side * 0.55, 0.0, 0.032), PALETTE["stone_dark"])
        for fy in (-0.235, 0.235):
            box(pb, (0.28, 0.030, 0.056), (side * 0.55, fy, 0.028), PALETTE["stone"])
        box(pb, (0.26, 0.44, 0.048), (side * 0.55, 0.0, 0.088), PALETTE["stone"])
        box(pb, (0.245, 0.42, 0.016), (side * 0.55, 0.0, 0.118), PALETTE["shell_gold"])

        # 3. Layered cracked eggshell arch: outer pearl mantle (cream), exposed cut thickness (cream_warm),
        #    and inner night-sky lining (indigo_light) — smooth 14-step curve, clean 3-tone sectional step
        steps = 14
        outer_shell, cut_layer, lining = [], [], []
        for i in range(steps + 1):
            a = end * i / steps
            c, s = math.cos(a), math.sin(a)
            xo, zo = outline(a)
            thick, half = 0.27 - 0.13 * s, 0.25 - 0.08 * s
            # Split thickness cleanly: outer pearl crust (0.075) -> exposed cut cross-section -> indigo interior (0.070)
            xc, zc = xo - 0.075 * c, zo - 0.075 * s
            xm, zm = xo - (thick - 0.070) * c, zo - (thick - 0.070) * s
            xi, zi = xo - thick * c, zo - thick * s
            bulge = 0.055 * s * s  # squared so outer belly never exceeds x = +-0.70
            outer_shell.append([
                (side * xo, -half, zo),
                (side * (xo + bulge * c), 0.0, zo + bulge * s),
                (side * xo, half, zo),
                (side * xc, half, zc),
                (side * xc, -half, zc),
            ])
            h_cut = half - 0.010
            cut_layer.append([
                (side * xc, -h_cut, zc),
                (side * xc, h_cut, zc),
                (side * xm, h_cut, zm),
                (side * xm, -h_cut, zm),
            ])
            h_in = half - 0.026
            lining.append([
                (side * xm, -h_in, zm),
                (side * xm, h_in, zm),
                (side * xi, h_in, zi),
                (side * xi, -h_in, zi),
            ])
        pb.add_loft(outer_shell, PALETTE["cream"])
        pb.add_loft(cut_layer, PALETTE["cream_warm"])
        pb.add_loft(lining, PALETTE["indigo_light"])

        # Flush celestial constellation dots inlaid on the inner indigo vault wall (outside |x|<=0.40 passage)
        vault_pts = []
        for deg, vy in ((20.0, -0.07), (35.0, 0.06), (50.0, -0.04)):
            a = math.radians(deg)
            c, s = math.cos(a), math.sin(a)
            xo, zo = outline(a)
            thick = 0.27 - 0.13 * s
            xi_v, zi_v = xo - thick * c, zo - thick * s
            vx = side * max(0.422, xi_v + 0.004)
            vault_pts.append((vx, vy, zi_v))
            gem(pb, 0.022, 0.040, (vx, vy, zi_v), PALETTE["gold_light"], n=4)
        for p0, p1 in zip(vault_pts, vault_pts[1:]):
            t032_bar_between(pb, p0, p1, 0.016, PALETTE["gold"])

        # 4. Broken crown rim with layered thickness & interlocking teeth
        (x0, z0), (x1, z1) = outline(end), outline(end + 0.02)
        length = math.hypot(x1 - x0, z1 - z0)
        tx, tz = side * (x1 - x0) / length, (z1 - z0) / length
        outer_pt = (outer_shell[-1][0][0], outer_shell[-1][0][2])
        cut_pt = (cut_layer[-1][0][0], cut_layer[-1][0][2])
        inner_pt = (lining[-1][3][0], lining[-1][3][2])
        middle = ((outer_pt[0] + inner_pt[0]) * 0.5, (outer_pt[1] + inner_pt[1]) * 0.5)
        half_end = 0.25 - 0.08 * math.sin(end)

        def prism(points, tone, depth):
            pb.add_loft([[(x, -depth, z) for x, z in points], [(x, depth, z) for x, z in points]], tone)

        def onward(point, distance):
            return point[0] + tx * distance, point[1] + tz * distance

        # Gold fractured rim seam + layered outer pearl & inner cut-thickness interlocking teeth
        prism([outer_pt, inner_pt, onward(inner_pt, 0.026), onward(outer_pt, 0.026)], PALETTE["gold"], half_end - 0.002)
        for start, stop, reach, tone, inset_d in (
            (outer_pt, middle, reach_outer, PALETTE["cream"], 0.008),
            (cut_pt, middle, reach_outer * 0.88, PALETTE["cream_warm"], 0.002),
            (middle, inner_pt, reach_inner, PALETTE["cream_warm"], 0.014),
        ):
            apex = onward((start[0] * 0.6 + stop[0] * 0.4, start[1] * 0.6 + stop[1] * 0.4), 0.026 + reach)
            prism([onward(start, 0.026), onward(stop, 0.026), apex], tone, half_end - inset_d)

        # 5. Flush bold gold kintsugi cracks (thickness 0.030) hugging front, back, and outer curved flank
        def on_face(degrees, inset, face_sign):
            a = math.radians(degrees)
            xo, zo = outline(a)
            s = math.sin(a)
            run = inset * (0.20 - 0.13 * s)
            h_surf = (0.25 - 0.08 * s) - 0.006
            return (side * min(0.678, xo - run * math.cos(a)), face_sign * h_surf, zo - run * s)

        last_deg = math.degrees(end) - 4.0
        crack_defs = (
            ((6.0, 0.72), (17.0, 0.20), (28.0, 0.78), (39.0, 0.22), (51.0, 0.76), (62.0, 0.25), (last_deg, 0.68)),
            ((28.0, 0.78), (33.0, 0.96)),
            ((51.0, 0.76), (56.0, 0.08)),
        )
        for face in (-1, 1):
            for seq in crack_defs:
                pts3 = [on_face(deg, ins, face) for deg, ins in seq]
                for p0, p1 in zip(pts3, pts3[1:]):
                    t032_bar_between(pb, p0, p1, 0.030, PALETTE["gold"])
        # Flush gold crack tracing up the outer curved shell flank (strictly |x| + half_t <= 0.695 < 0.700)
        flank_pts = []
        for deg, y_off in ((14.0, -0.05), (26.0, 0.06), (38.0, -0.04), (50.0, 0.05), (62.0, -0.02)):
            a = math.radians(deg)
            xo, zo = outline(a)
            c, s = math.cos(a), math.sin(a)
            bulge = 0.055 * s * s
            fx = side * min(0.676, xo + bulge * c * 0.65 - 0.006)
            flank_pts.append((fx, y_off, zo + bulge * s * 0.65))
        for p0, p1 in zip(flank_pts, flank_pts[1:]):
            t032_bar_between(pb, p0, p1, 0.028, PALETTE["gold"])

        # 6. Grounded fallen eggshell shards visibly resting on the front/rear plinth ledges (strictly outside |x|<=0.40)
        box(pb, (0.064, 0.050, 0.044), (side * 0.448, -0.212, 0.084), PALETTE["cream"], rot=(0.20, side * 0.32, 0.35), taper=(0.50, 0.60))
        box(pb, (0.054, 0.044, 0.036), (side * 0.455, 0.212, 0.080), PALETTE["cream_warm"], rot=(-0.22, -side * 0.28, -0.30), taper=(0.50, 0.60))

    # 7. Crown star & drifting shell fragments strictly above z=1.20 (top tip reaches exact z=1.60)
    gem(pb, 0.068, 0.16, (0.03, 0.0, 1.52), PALETTE["gold_light"], n=4)
    gem(pb, 0.042, 0.09, (-0.08, 0.04, 1.38), PALETTE["cream"], n=5)
    gem(pb, 0.032, 0.07, (0.14, -0.04, 1.34), PALETTE["cream_warm"], n=5)
    for x, z in ((-0.20, 1.26), (0.21, 1.23)):
        gem(pb, 0.034, 0.07, (x, 0.0, z), PALETTE["gold"], n=4)


def build_bridge(pb: PartBuilder):
    # Star-sand bridge: pearl treads with shore end slabs, 2-tier corner shore abutments,
    # 5 railing posts per side with bases, crescent corner finials, arched bay brackets,
    # moonstone top rails & shell_gold lower bands.
    # lock_x_bounds=True: raw X strictly [-0.50, +0.50], Y [-1.00, +1.00], Z [0.00, 0.35] (exact height 0.35).
    # Walkway |x|<=0.42 kept completely clear above the flat floor deck.

    # 1. Shore end transition slabs (|y| in [0.90, 1.00], |x|<=0.42, top z=0.048, bottom z=0.000)
    for sy in (-1, 1):
        box(pb, (0.84, 0.10, 0.048), (0.0, sy * 0.95, 0.024), PALETTE["stone_light"])
    # 9 pearl treads across y in [-0.89, +0.89] with gentle crown arch matching end slab top at ends
    for i in range(9):
        py = -0.80 + i * 0.20
        camber = 0.014 * math.cos((py / 0.90) * math.pi * 0.5)
        box(pb, (0.84, 0.178, 0.048), (0.0, py, 0.024 + camber), PALETTE["cream_warm"] if i % 2 == 0 else PALETTE["cream_shadow"])
    # Subtle side stringer curbs beneath the railings (|x| in [0.424, 0.488])
    for sx in (-1, 1):
        box(pb, (0.064, 1.80, 0.052), (sx * 0.456, 0.0, 0.026), PALETTE["stone_dark"])

    # 2. Four 2-tier shore abutments at corners (|x| in [0.42, 0.50], |y| in [0.84, 1.00], height 0.168)
    for sx in (-1, 1):
        for sy in (-1, 1):
            box(pb, (0.080, 0.160, 0.085), (sx * 0.460, sy * 0.920, 0.0425), PALETTE["stone_dark"])
            box(pb, (0.076, 0.140, 0.070), (sx * 0.460, sy * 0.920, 0.120), PALETTE["stone"])
            box(pb, (0.078, 0.146, 0.016), (sx * 0.460, sy * 0.920, 0.162), PALETTE["stone_light"])

    # 3. Railing posts (5 per side at x=+-0.460, cross-section 0.072>=0.07, strictly in |x| [0.421, 0.499])
    #    plus wood_light moonstone top rails, shell_gold lower bands, arched bay spandrels, and crescent finials (max z=0.350)
    post_ys = (-0.91, -0.455, 0.0, 0.455, 0.91)
    for sx in (-1, 1):
        px = sx * 0.460
        for idx, py in enumerate(post_ys):
            is_end = (idx == 0 or idx == 4)
            if is_end:
                # End post stands atop the 2-tier shore abutment (z=0.168..0.286) + capital + golden crescent finial to z=0.350
                box(pb, (0.072, 0.072, 0.118), (px, py, 0.227), PALETTE["stone"])
                box(pb, (0.078, 0.078, 0.018), (px, py, 0.295), PALETTE["shell_gold"])
                arc_band(pb, (px, py, 0.332), 0.025, 0.014, 0.022, math.radians(150), math.radians(390), PALETTE["gold"], n=6, taper=True, plane="YZ")
                gem(pb, 0.013, 0.028, (px, py, 0.334), PALETTE["gold_light"], n=4)
            else:
                # Mid post rises from base pedestal on side stringer (z=0.05..0.286) + capital + golden finial
                box(pb, (0.078, 0.084, 0.036), (px, py, 0.068), PALETTE["stone_light"])
                box(pb, (0.072, 0.072, 0.200), (px, py, 0.186), PALETTE["stone"])
                box(pb, (0.078, 0.078, 0.016), (px, py, 0.294), PALETTE["shell_gold"])
                orb(pb, 0.024, (px, py, 0.320), PALETTE["gold"])
        # Continuous moonstone top rail (wood_light) and shell_gold lower band
        box(pb, (0.056, 1.88, 0.042), (px, 0.0, 0.264), PALETTE["wood_light"])
        box(pb, (0.050, 1.88, 0.032), (px, 0.0, 0.162), PALETTE["shell_gold"])
        # Centered bay balusters + shallow arched under-rail brackets linking the bridge to lake-pavilion
        for y0, y1 in zip(post_ys, post_ys[1:]):
            by = (y0 + y1) * 0.5
            box(pb, (0.034, 0.034, 0.200), (px, by, 0.152), PALETTE["stone_light"])
            t032_eave_arch(pb, (px, y0 + 0.034), (px, y1 - 0.034), 0.252, 0.046, 0.036, PALETTE["cream_shadow"], segments=3)


def build_water_reed(pb: PartBuilder):
    # Shoreline reed clump (0.26 x 0.24 x 0.35): low water collar, 7 tapering arched/kinked leaf ribbons,
    # and 3 slender stalks bearing elongated 3-tone faceted plumes at staggered heights.
    collar_bot = [
        (p.x, p.y, 0.0)
        for p in t031_wobble_ring(0.064, 0.058, 0.0, 7, phase=0.25, wobble=0.10, seed=1.7)
    ]
    collar_top = [
        (p.x, p.y, 0.022)
        for p in t031_wobble_ring(0.044, 0.040, 0.022, 7, phase=0.68, wobble=0.08, seed=1.7)
    ]
    pb.add_loft([collar_bot, collar_top], PALETTE["teal_dark"])

    # 4 tall arching/kinked outer ribbons with moonlit silver tips (bold game-scale width) balancing X=+-0.130, Y=+-0.120.
    tall_blades = (
        ((0.012, -0.004), math.radians(6), ((0.00, 0.008, 0.021, 0.009), (0.032, 0.138, 0.018, 0.008), (0.080, 0.244, 0.013, 0.006), (0.118, 0.224, 0.005, 0.004))),
        ((-0.012, 0.004), math.radians(184), ((0.00, 0.008, 0.021, 0.009), (0.026, 0.142, 0.018, 0.008), (0.048, 0.214, 0.014, 0.007), (0.118, 0.168, 0.005, 0.004))),
        ((-0.004, -0.010), math.radians(-84), ((0.00, 0.008, 0.020, 0.009), (0.028, 0.128, 0.017, 0.008), (0.072, 0.230, 0.012, 0.006), (0.110, 0.208, 0.005, 0.004))),
        ((0.004, 0.010), math.radians(94), ((0.00, 0.008, 0.020, 0.009), (0.026, 0.148, 0.017, 0.008), (0.068, 0.268, 0.012, 0.006), (0.110, 0.252, 0.005, 0.004))),
    )
    for b_xy, az, st in tall_blades:
        t031_reed_blade(pb, b_xy, az, st, PALETTE["nature_leaf"], tip_tone=PALETTE["silver_leaf"])

    # 3 shorter/mid inner ribbons (including a crisp front-right kink) for dense base silhouette.
    short_blades = (
        ((0.010, -0.008), math.radians(-38), ((0.00, 0.008, 0.020, 0.009), (0.032, 0.145, 0.016, 0.007), (0.102, 0.118, 0.005, 0.004)), PALETTE["nature_leaf_dark"]),
        ((-0.010, 0.008), math.radians(136), ((0.00, 0.008, 0.020, 0.009), (0.036, 0.130, 0.015, 0.007), (0.086, 0.220, 0.005, 0.004)), PALETTE["nature_leaf_dark"]),
        ((-0.008, -0.010), math.radians(-136), ((0.00, 0.008, 0.019, 0.009), (0.032, 0.106, 0.015, 0.007), (0.082, 0.162, 0.005, 0.004)), PALETTE["nature_leaf"]),
    )
    for b_xy, az, st, tone in short_blades:
        t031_reed_blade(pb, b_xy, az, st, tone)

    # 3 curved reed stalks with bold elongated faceted plumes at staggered heights (tallest reaches exact z=0.350).
    plume_tones = (PALETTE["pale_gold_dark"], PALETTE["pale_gold"], PALETTE["pale_gold_light"])
    t031_reed_plume(
        pb,
        ((0.004, -0.004, 0.008), (0.015, -0.010, 0.145), (0.028, -0.018, 0.250)),
        (0.009, 0.006),
        0.101,
        0.021,
        PALETTE["nature_leaf_dark"],
        plume_tones,
    )
    t031_reed_plume(
        pb,
        ((-0.010, 0.006, 0.008), (-0.026, 0.016, 0.118), (-0.044, 0.028, 0.202)),
        (0.0085, 0.0055),
        0.089,
        0.019,
        PALETTE["nature_leaf"],
        plume_tones,
    )
    t031_reed_plume(
        pb,
        ((0.008, 0.012, 0.008), (0.020, 0.028, 0.096), (0.036, 0.048, 0.162)),
        (0.008, 0.0055),
        0.075,
        0.017,
        PALETTE["nature_leaf_dark"],
        plume_tones,
    )


def build_water_flower(pb: PartBuilder):
    # Star lotus (0.28 x 0.26 x 0.12): two smooth curved V-notched lily pads (main + smaller companion) carrying
    # a two-tiered cloud-like star lotus (5 broad spreading outer petals, 5 staggered cupping inner petals, gold core).
    t031_notched_lily_pad(
        pb,
        (-0.022, -0.012),
        0.118,
        math.radians(-42),
        math.radians(46),
        0.022,
        PALETTE["teal_dark"],
        PALETTE["teal_muted"],
        rim_steps=4,
        seed=1.2,
    )
    t031_notched_lily_pad(
        pb,
        (0.074, 0.064),
        0.066,
        math.radians(108),
        math.radians(44),
        0.018,
        PALETTE["teal_dark"],
        PALETTE["teal_muted"],
        rim_steps=3,
        seed=3.4,
    )

    lotus_origin = (-0.022, -0.012, 0.022)
    # Outer ring: 5 broad plump spreading lavender petals forming a soft cloud cushion.
    for i in range(5):
        az = math.radians(18.0 + i * 72.0)
        t031_lotus_petal(pb, lotus_origin, az, math.radians(18.0), 0.094, 0.060, 0.018, math.radians(26.0), PALETTE["lavender_leaf_light"])

    # Inner ring: 5 staggered broad cupping pearl petals (36 deg offset, peak z=0.120).
    for i in range(5):
        az = math.radians(54.0 + i * 72.0)
        t031_lotus_petal(pb, (lotus_origin[0], lotus_origin[1], lotus_origin[2] + 0.006), az, math.radians(48.0), 0.100, 0.052, 0.016, math.radians(30.0), PALETTE["blossom_white"])

    # Faceted golden lotus heart (8-tri octahedron) tucked inside the inner petal cup.
    bm_g = bmesh.new()
    cx, cy, cz = lotus_origin[0], lotus_origin[1], lotus_origin[2] + 0.044
    v_lo = bm_g.verts.new((cx, cy, cz - 0.020))
    v_hi = bm_g.verts.new((cx, cy, cz + 0.024))
    eq = [
        bm_g.verts.new((cx + math.cos(0.35 + k * math.pi * 0.5) * 0.028, cy + math.sin(0.35 + k * math.pi * 0.5) * 0.028, cz))
        for k in range(4)
    ]
    for k in range(4):
        nk = (k + 1) % 4
        bm_g.faces.new((eq[k], eq[nk], v_hi))
        bm_g.faces.new((eq[nk], eq[k], v_lo))
    pb._finalize_part_mesh(bm_g, PALETTE["gold_light"], bevel_width=0.0, bevel_segments=0, smooth=False)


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
    "tree-young-twin": build_tree_young_twin,
    "tree-young-lean": build_tree_young_lean,
    "bush": build_bush,
    "bush-tall": build_bush_tall,
    "bush-spread": build_bush_spread,
    "light-flower": build_light_flower,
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
SHADED_ASSETS = {k for k in ASSET_SPECS if k.startswith(("tree-", "bush", "rock-"))} | {"pebbles", "grass-tuft"}


def bake_contact(mesh, key, dims):
    # Cosine-weighted local visibility. Bake before Draco export, with no runtime texture.
    points = [v.co.copy() for v in mesh.vertices]
    faces = [tuple(p.vertices) for p in mesh.polygons]
    tree = BVHTree.FromPolygons(points, faces, all_triangles=True)
    span = max(dims)
    radius = span * 0.32
    rays = []
    for i in range(64):
        z, a = (i + 0.5) / 32 - 1, i * 2.3999632297
        r = math.sqrt(1 - z * z)
        rays.append(Vector((r * math.cos(a), r * math.sin(a), z)))

    light = []
    for v in mesh.vertices:
        normal = v.normal
        origin = v.co + normal * (span * 0.0002)
        total = blocked = 0.0
        for ray in rays:
            weight = normal.dot(ray)
            if weight <= 0:
                continue
            total += weight
            distance = tree.ray_cast(origin, ray, radius)[3]
            if distance is not None:
                blocked += weight * (1 - distance / radius)
        light.append(1 - 0.76 * blocked / max(1e-6, total))
    assert 0 < min(light) < max(light) <= 1
    colors = mesh.color_attributes["COLOR_0"].data
    # Grade the occlusion relative to the most exposed point of each painted shade.
    # Even a branch entirely under the canopy needs a lit side in the moonlight.
    peaks = {}
    pigments = [None] * len(points)
    for loop in mesh.loops:
        i = loop.vertex_index
        tone = tuple(colors[loop.index].color[:3])
        pigments[i] = tone
        peaks[tone] = max(light[i], peaks.get(tone, 0.0))
    light = [1.0 - (peaks[tone] - k) for tone, k in zip(pigments, light)]
    for loop in mesh.loops:
        sample = colors[loop.index]
        r, g, b, _ = sample.color
        k = light[loop.vertex_index]
        sample.color = (k * r, k * g, k * b, 1.0)

    # Project the actual per-vertex factors into the preview camera, without albedo.
    size = 128
    eye = Vector((1, -1, 1)).normalized()
    right = Vector((1, 1, 0)).normalized()
    up = eye.cross(right)
    base = Vector((0, 0, dims[2] * 0.5)) + eye * (2 * span)
    grey = [Vector((k, k, k)) for k in light]
    pixels = []
    for y in range(size):
        row = base + up * ((y + 0.5 - size / 2) * 1.5 * span / size)
        for x in range(size):
            start = row + right * ((x + 0.5 - size / 2) * 1.5 * span / size)
            hit, _, index, _ = tree.ray_cast(start, -eye)
            value = 0.025
            if hit is not None:
                a, b, c = faces[index]
                value = barycentric_transform(hit, points[a], points[b], points[c], grey[a], grey[b], grey[c]).x
            pixels.extend((value, value, value, 1.0))
    os.makedirs(BAKES_DIR, exist_ok=True)
    img = bpy.data.images.new(f"{key}_ao", width=size, height=size, alpha=False)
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
# Keys reshaped in the current revision get REVISION_AUTHOR; every other key keeps the author line it already has,
# so a full rebuild does not claim untouched assets.
REVISION_AUTHOR = "Claude + agy Neon (asset refinement T031/T032, 2026-12-07)"
REVISED_KEYS = {
    "tree-layered", "tree-slender", "tree-young", "tree-young-twin", "tree-young-lean",
    "bush", "bush-tall", "bush-spread", "rock-large", "rock-small", "pebbles",
    "flower-bed", "water-flower", "water-reed",
    "entrance-house", "bakery", "plaza-hall", "library", "lake-pavilion", "festival-stage", "memory-gate", "bridge",
}
# Keys made after that revision name their own author.
KEY_AUTHORS = {
    **{key: "Codex (T040, 2026-12-21)" for key in SHADED_ASSETS},
    "light-flower": "Codex (curved petals T039, 2026-12-20) after Claude (plaza light flower, 2026-12-12)",
}


def load_existing_assets(meta_path):
    if not os.path.exists(meta_path):
        return {}
    try:
        with open(meta_path, "r", encoding="utf-8") as f:
            return json.load(f).get("assets", {})
    except Exception:
        return {}


def main():
    print(f"[INFO] Running build_environment.py on Blender {bpy.app.version_string}")
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version = 0

    studio = setup_preview_studio()

    meta_path = os.path.join(SOURCE_ENV_DIR, "asset-metadata.json")
    existing_assets = load_existing_assets(meta_path)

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

        if key in SHADED_ASSETS:
            bake_contact(obj.data, key, spec["dims"])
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
            "revisionAuthor": KEY_AUTHORS.get(key) or (REVISION_AUTHOR if key in REVISED_KEYS else existing_assets.get(key, {}).get("revisionAuthor", REVISION_AUTHOR)),
            "colorVerification": color_verify,
        }
        print(f"[OK] {key:16s} | tri={tri_count:4d}/{spec['max_tri']:4d} | bytes={byte_size:6d}/{spec['max_kib']*1024:6d} | bounds={bounds['width']}x{bounds['depth']}x{bounds['height']}")

    if BUILD_TERRAIN:
        build_terrain_from_v2_map()

    if not targets:
        render_zone_showcase(built_objects, studio)
        render_kit_overview(built_objects, studio)

    os.makedirs(SOURCE_ENV_DIR, exist_ok=True)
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
