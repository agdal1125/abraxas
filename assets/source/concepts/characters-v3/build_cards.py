"""Builds camera-matched character sprite atlases from v3 turnaround sheets (green-screen and RGBA).

Reads `guides/guides.json` for `sprite_key`, `pixels_per_unit`, and per-view guide heights so every
character renders at the exact same world scale. Outputs `<out_dir>/<id>.webp`:
- 3 columns (`front`, `three-quarter`, `back`) when only `<id>.{jpg,png}` exists
- 5 columns (`front`, `front34`, `side90`, `back34`, `back`) when `<id>-extra.{jpg,png}` also exists
1 standing row, or 5 rows with a walk strip. Demi has a seated row. The sixth column holds story poses for the child and a greeting for each guardian.
Prints `SPRITES` rows for `client/src/scenes/sprite-figure.ts`, and writes medium-blue `#2855A8`
cutout QA sheets to `characters-v3/_check/`.

Usage: python build_cards.py [--out-dir DIR] [--preview DIR] [--no-preview] [id ...]
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
GUIDES_PATH = os.path.join(HERE, "guides", "guides.json")
DEFAULT_OUT = os.path.normpath(os.path.join(HERE, "../../../../client/public/assets/abraxas/sprites"))
DEFAULT_PREVIEW = os.path.join(HERE, "_check")

# Shared world-to-pixel density across all characters: 420 px/unit puts sola (0.831 u) at 349 px + pad <= 384 px.
TARGET_PX_PER_UNIT = 420.0
# Slight uniform calibration so player standing + walk sole matches v2's ~0.742 upright box height (preserving village.ts auto-zoom).
WORLD_HEIGHT_SCALE = 1.04
# Per-character world height adjustment when a 3D guide silhouette overshoots canon relative scale (demi's curled tail),
# or when tall antlers leave the body reading small next to the others (sola).
WORLD_SCALE_ADJ: dict[str, float] = {"demi": 0.84, "sola": 1.10}
# Characters with no natural green: every figure pixel gets green clamped to max(R, B), which clears studio spill on
# thin parts the 2 px edge despill misses (sola's antler edges and pennant knot, selen's monocle wire).
FULL_DESPILL: set[str] = {"sola", "selen"}
# Optional frame remapping when a generated 4-frame walk strip has a flawed passing frame (e.g. player side frame 4 turned right).
WALK_FRAME_ORDER: dict[tuple[str, str], tuple[int, int, int, int]] = {
    ("player", "side"): (0, 1, 2, 1),
    # side90 frame 3 has the face to image-left but the chest nebula on the trailing side; reuse frame 1.
    ("player", "side90"): (0, 1, 0, 3),
}
# Source frames (indices before WALK_FRAME_ORDER) generated facing image-right on a left-right symmetric character;
# each is mirrored inside its own column so every walk cell faces image-left like the standing cell.
WALK_FRAME_MIRROR: dict[tuple[str, str], tuple[int, ...]] = {
    ("player", "side90"): (1, 3),
}
# Extra sheets generated with both figures facing image-right on a near-symmetric character; each figure is mirrored
# inside its own band so side90/back34 face image-left like the other columns (the runtime mirrors the other half).
EXTRA_MIRROR: set[str] = {"tors"}
# Foot-anchor override for an extra view whose lowest 5% of silhouette rows also catch a tail resting on the ground
# off to one side: anchor x as a fraction of the figure's width, measured from the visible feet in the built cell.
EXTRA_ANCHOR_FRAC: dict[tuple[str, str], float] = {
    ("archive", "back34"): 0.40,
    ("selen", "side90"): 0.31,
    ("selen", "back34"): 0.26,
    ("anvil", "side90"): 0.45,
    ("anvil", "back34"): 0.52,
    ("drifter", "back34"): 0.28,
    ("little-a", "side90"): 0.44,
    ("little-a", "back34"): 0.50,
}
MAX_CELL_H = 384
# Art bible: all 15 sprite atlases together stay within 1.6 MB.
SPRITE_BUDGET_BYTES = 1_600_000
PAD = 3
MIN_SPECK_AREA = 30

GUIDE_VIEWS = ("front", "three_quarter", "back")
WALK_SPEC_3 = (
    ("front", "front"),
    ("side", "three_quarter"),
    ("back", "back"),
)
WALK_SPEC_5 = (
    ("front", "front"),
    ("side", "three_quarter"),
    ("side90", "side90"),
    ("back34", "back34"),
    ("back", "back"),
)
BLUE_BG = (40, 85, 168)       # #2855A8 medium blue QA backdrop
BASELINE_RGB = (255, 64, 64)  # thin red baseline line
GRID_RGB = (74, 122, 204)     # subtle cell grid lines
ANCHOR_RGB = (110, 160, 235)  # faint vertical foot-anchor center line


def label_components(mask: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """4-connected components by row runs and union-find. Returns (labels, areas)."""
    h, w = mask.shape
    parent = [0]

    def find(a: int) -> int:
        while parent[a] != a:
            parent[a] = parent[parent[a]]
            a = parent[a]
        return a

    runs = []
    prev = []
    for y in range(h):
        edges = np.flatnonzero(np.diff(np.concatenate(([0], mask[y].astype(np.int8), [0]))))
        cur = []
        for s, e in zip(edges[::2], edges[1::2]):
            lab = 0
            for ps, pe, pl in prev:
                if ps < e and pe > s:
                    r = find(pl)
                    if not lab:
                        lab = r
                    elif r != lab:
                        parent[r] = lab
            if not lab:
                lab = len(parent)
                parent.append(lab)
            cur.append((s, e, lab))
            runs.append((y, s, e, lab))
        prev = cur

    out = np.zeros((h, w), np.int32)
    for y, s, e, lab in runs:
        out[y, s:e] = find(lab)
    return out, np.bincount(out.ravel(), minlength=len(parent))


def dilate_mask(mask: np.ndarray, size: int) -> np.ndarray:
    return np.asarray(Image.fromarray((mask * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(size))) > 127


def bleed(rgb: np.ndarray, known: np.ndarray, passes: int = 8) -> np.ndarray:
    """Spreads figure colours into transparent pixels so bilinear filtering never pulls dark or green fringes."""
    rgb = rgb.astype(np.float32).copy()
    known = known.copy()
    for _ in range(passes):
        total = np.zeros_like(rgb)
        count = np.zeros(known.shape, np.float32)
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                if dy == 0 and dx == 0:
                    continue
                k = np.roll(np.roll(known, dy, 0), dx, 1)
                total += np.roll(np.roll(rgb, dy, 0), dx, 1) * k[..., None]
                count += k
        fill = ~known & (count > 0)
        if not np.any(fill):
            break
        rgb[fill] = total[fill] / count[fill][:, None]
        known |= fill
    return rgb


def key_green_screen(rgb: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Chroma-keys #00FF00 using exterior flood-fill so green characters never get interior holes, then despills edges.

    Natural mossy/sage/frog greens have excess green <= 45, whereas #00FF00 JPEG backgrounds have excess ~195..255.
    """
    rgb = rgb.astype(np.float32).copy()
    other = np.maximum(rgb[..., 0], rgb[..., 2])
    excess = rgb[..., 1] - other

    # Seed background from image borders and unmistakable pure chroma pockets (e.g. gaps between legs).
    border = np.zeros(excess.shape, bool)
    border[0, :] = border[-1, :] = True
    border[:, 0] = border[:, -1] = True
    seeds = (border & (excess >= 75.0)) | (excess >= 90.0)

    # Flood-fill only through pixels well above natural green characters' max excess (~45).
    comp, _ = label_components(excess >= 62.0)
    bg_labels = np.unique(comp[seeds])
    bg_labels = bg_labels[bg_labels > 0]
    bg_region = np.isin(comp, bg_labels)

    # Soft alpha ramp only on the key boundary (bg_region + 1 px rim); interior body pixels stay 1.0.
    ring1 = dilate_mask(bg_region, 3)
    ring2 = dilate_mask(bg_region, 5)
    raw_alpha = np.clip((125.0 - excess) / (125.0 - 50.0), 0.0, 1.0)
    alpha = np.where(bg_region & (excess >= 125.0), 0.0, np.where(ring1, raw_alpha, 1.0))

    # Despill the 2 px outer boundary so alphaTest (0.4) and studio green bounce never leave a lime rim,
    # while leaving interior green fur/skin untouched.
    rgb[ring2, 1] = np.minimum(rgb[ring2, 1], other[ring2])
    return rgb, alpha


def despill_all(rgb: np.ndarray) -> np.ndarray:
    out = rgb.copy()
    out[..., 1] = np.minimum(out[..., 1], np.maximum(out[..., 0], out[..., 2]))
    return out


def box_distance_sq(cx: float, cy: float, box: tuple[int, int, int, int]) -> float:
    x0, y0, x1, y1 = box
    dx = max(x0 - cx, 0.0, cx - x1)
    dy = max(y0 - cy, 0.0, cy - y1)
    return dx * dx + dy * dy


def split_figures(alpha: np.ndarray, count: int) -> list[tuple[np.ndarray, tuple[int, int, int, int]]]:
    """Splits `count` figures left-to-right by connected components, dropping specks < 30 px and merging loose parts."""
    solid = alpha > 0.4
    parts, areas = label_components(solid)
    keep_ids = [int(p) for p in range(1, len(areas)) if areas[p] >= MIN_SPECK_AREA]
    if len(keep_ids) < count:
        raise ValueError(f"Expected at least {count} connected bodies, found {len(keep_ids)}")

    # Largest `count` components are the main figure bodies, ordered left-to-right.
    body_ids = sorted(keep_ids, key=lambda p: areas[p], reverse=True)[:count]
    body_meta = []
    for p in body_ids:
        ys, xs = np.nonzero(parts == p)
        cx = float(xs.mean())
        body_meta.append((cx, p, (int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max()))))
    body_meta.sort(key=lambda item: item[0])

    assigned = [{p} for _, p, _ in body_meta]
    body_set = {p for _, p, _ in body_meta}
    for p in keep_ids:
        if p in body_set:
            continue
        ys, xs = np.nonzero(parts == p)
        cx, cy = float(xs.mean()), float(ys.mean())
        best = min(range(count), key=lambda idx: box_distance_sq(cx, cy, body_meta[idx][2]))
        assigned[best].add(p)

    # Include 2 px soft anti-aliased edge around each figure, partitioned cleanly so neighbours never leak in.
    hard_masks = [np.isin(parts, list(pids)) for pids in assigned]
    soft_masks = [dilate_mask(m, 5) for m in hard_masks]
    h, w = alpha.shape
    xs_grid = np.arange(w)[None, :]
    centers = [m[0] for m in body_meta]
    nearest = np.argmin(np.stack([np.abs(xs_grid - cx) for cx in centers], axis=0), axis=0)

    out = []
    for idx, (hard, soft) in enumerate(zip(hard_masks, soft_masks)):
        # Any pixel in soft (but not hard) belongs to this figure unless another figure's hard mask owns it
        # or another figure is horizontally closer.
        other_hard = np.zeros((h, w), bool)
        for j, oh in enumerate(hard_masks):
            if j != idx:
                other_hard |= oh
        mask = hard | (soft & ~other_hard & (nearest == idx) & (alpha > 0.01))
        ys, xs = np.nonzero(hard)
        box = (int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max()))
        out.append((mask, box))
    return out


def find_asset(folder: str, stem: str) -> str | None:
    for ext in (".png", ".jpg", ".jpeg", ".webp"):
        path = os.path.join(folder, f"{stem}{ext}")
        if os.path.exists(path):
            return path
    return None


def head_centre(alpha: np.ndarray, top: int, bottom: int) -> float:
    """Horizontal centre of the upper 35% (head), which stays stable while legs and tails swing."""
    head_end = max(top + 1, top + round((bottom - top) * 0.35))
    part = alpha[top:head_end] > 0.4
    if not np.any(part):
        ys, xs = np.nonzero(alpha > 0.4)
        return float(xs.mean())
    return float((part.sum(0) * np.arange(part.shape[1])).sum() / part.sum())


def bright(rgb: np.ndarray, alpha: np.ndarray) -> np.ndarray:
    """Median colour of the lighter half of opaque pixels for white-balance matching."""
    pixels = rgb[alpha > 0.9]
    if len(pixels) == 0:
        return np.array([128.0, 128.0, 128.0], dtype=np.float32)
    luma = pixels.sum(1)
    return np.median(pixels[luma >= np.median(luma)], 0)


def resize_figure(rgb: np.ndarray, alpha: np.ndarray, mask: np.ndarray, box: tuple[int, int, int, int], scale: float) -> tuple[np.ndarray, np.ndarray]:
    """Crops one isolated figure, bleeds colour past its alpha edge, and resizes cleanly with LANCZOS."""
    x0, y0, x1, y1 = box
    pad = 4
    cx0, cy0 = max(0, x0 - pad), max(0, y0 - pad)
    cx1, cy1 = min(rgb.shape[1], x1 + pad + 1), min(rgb.shape[0], y1 + pad + 1)

    crop_mask = mask[cy0:cy1, cx0:cx1]
    crop_alpha = np.where(crop_mask, alpha[cy0:cy1, cx0:cx1], 0.0)
    # Bleed from solid interior pixels (alpha > 0.75) into semi-transparent/empty surround so LANCZOS never pulls
    # darkened green-screen edge colours into the silhouette.
    crop_rgb = bleed(rgb[cy0:cy1, cx0:cx1], crop_alpha > 0.75, passes=6)

    new_w = max(1, round((cx1 - cx0) * scale))
    new_h = max(1, round((cy1 - cy0) * scale))
    rgb_img = Image.fromarray(np.clip(crop_rgb + 0.5, 0, 255).astype(np.uint8), "RGB").resize((new_w, new_h), Image.LANCZOS)
    a_img = Image.fromarray(np.clip(crop_alpha * 255 + 0.5, 0, 255).astype(np.uint8), "L").resize((new_w, new_h), Image.LANCZOS)
    return np.asarray(rgb_img).astype(np.float32), np.asarray(a_img).astype(np.float32) / 255.0


def measure_cell(rgb: np.ndarray, alpha: np.ndarray, ground: int | None = None, anchor: float | None = None) -> dict:
    opaque = alpha > 0.4
    ys, xs = np.nonzero(opaque)
    top, bottom, left, right = int(ys.min()), int(ys.max()), int(xs.min()), int(xs.max())
    if anchor is None:
        parts, areas = label_components(opaque)
        main = int(np.argmax(areas[1:]) + 1)
        bys, bxs = np.nonzero(parts == main)
        foot_rows = bys >= bys.max() - max(2, round((bys.max() - bys.min()) * 0.05))
        anchor = float((bxs[foot_rows].min() + bxs[foot_rows].max()) * 0.5)
    if ground is None:
        ground = bottom
    return {
        "rgb": rgb,
        "alpha": alpha,
        "top": top,
        "bottom": bottom,
        "left": left,
        "right": right,
        "anchor": float(anchor),
        "ground": int(ground),
    }


def step_back(idle: dict, side: int) -> dict:
    """Fallback walk pose for back view: lifts left (side=0) or right (side=1) foot slightly."""
    rgb, alpha = idle["rgb"].copy(), idle["alpha"].copy()
    height = idle["bottom"] - idle["top"] + 1
    foot, lift = round(height * 0.1), round(height * 0.03)
    middle = int(round(idle["anchor"]))
    cols = slice(0, middle) if side == 0 else slice(middle, alpha.shape[1])
    line, bottom = idle["bottom"] - foot, idle["bottom"]
    foot_rgb, foot_alpha = rgb[line:bottom + 1, cols].copy(), alpha[line:bottom + 1, cols].copy()
    alpha[line:bottom + 1, cols] = 0.0
    over = foot_alpha[..., None]
    rows = slice(line - lift, bottom - lift + 1)
    rgb[rows, cols] = foot_rgb * over + rgb[rows, cols] * (1.0 - over)
    alpha[rows, cols] = np.maximum(alpha[rows, cols], foot_alpha)
    return dict(idle, rgb=rgb, alpha=alpha)


def mirror_in_column(rgb: np.ndarray, alpha: np.ndarray, mask: np.ndarray, box: tuple[int, int, int, int]) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Mirrors one figure left-right inside a band centred on its box, so the box itself stays where it was."""
    x0, _, x1, _ = box
    pad = min(8, x0, rgb.shape[1] - 1 - x1)
    a, b = x0 - pad, x1 + pad + 1
    rgb, alpha, mask = rgb.copy(), alpha.copy(), mask.copy()
    rgb[:, a:b] = rgb[:, a:b][:, ::-1]
    alpha[:, a:b] = alpha[:, a:b][:, ::-1]
    mask[:, a:b] = mask[:, a:b][:, ::-1]
    return rgb, alpha, mask


def process_walk_strip(path: str, idle: dict, guide_walk: dict | None, guide_idle_h: float, target_scale_from_guide: float, frame_order: tuple[int, int, int, int] = (0, 1, 2, 3), mirror: tuple[int, ...] = (), match_idle: bool = False, full_despill: bool = False) -> list[dict]:
    """Keys and normalizes a 4-frame walk strip to match the standing `idle` cell's scale and white balance.

    `match_idle` sizes the frames from the standing cell's pixel height and the guide's walk/stand ratio instead of the
    raw guide density; the side90/back34 standing cells are height-clamped, so raw guide density would overshoot them.
    """
    raw = np.asarray(Image.open(path).convert("RGB")).astype(np.float32)
    rgb, alpha = key_green_screen(raw)
    gain = np.clip(bright(idle["rgb"], idle["alpha"]) / bright(rgb, alpha), 0.85, 1.15)
    rgb = np.clip(rgb * gain, 0.0, 255.0)
    if full_despill:
        rgb = despill_all(rgb)

    sources = []
    for i, (mask, box) in enumerate(split_figures(alpha, 4)):
        if i in mirror:
            sources.append((*mirror_in_column(rgb, alpha, mask, box), box))
        else:
            sources.append((rgb, alpha, mask, box))
    figures = [sources[i] for i in frame_order]

    if guide_walk and len(guide_walk.get("frames", [])) == 4 and match_idle:
        g_heights = [f["height_px"] for f in guide_walk["frames"]]
        s_heights = [box[3] - box[1] + 1 for *_, box in figures]
        idle_px = idle["bottom"] - idle["top"] + 1
        scale = idle_px * (sum(g_heights) / len(g_heights) / guide_idle_h) / (sum(s_heights) / len(s_heights))
    elif guide_walk and len(guide_walk.get("frames", [])) == 4:
        g_heights = [f["height_px"] for f in guide_walk["frames"]]
        s_heights = [box[3] - box[1] + 1 for *_, box in figures]
        scale = (sum(g_heights) / sum(s_heights)) * target_scale_from_guide
    else:
        idle_h = idle["bottom"] - idle["top"] + 1
        stand_h = min(box[3] - box[1] + 1 for *_, box in figures)
        scale = idle_h / stand_h

    idle_h = idle["bottom"] - idle["top"] + 1
    offset = head_centre(idle["alpha"], idle["top"], idle["bottom"]) - idle["anchor"]
    cells = []
    for f_rgb, f_alpha, mask, box in figures:
        s_rgb, s_alpha = resize_figure(f_rgb, f_alpha, mask, box, scale)
        ys, _ = np.nonzero(s_alpha > 0.4)
        top = int(ys.min())
        ground = top + idle_h - 1
        anchor = head_centre(s_alpha, top, ground) - offset
        cells.append(measure_cell(s_rgb, s_alpha, ground=ground, anchor=anchor))
    return cells


def walk_rows(char_dir: str, char_id: str, idle_cells: list[dict], guides: dict, target_scale_from_guide: float) -> list[list[dict]]:
    """Returns 4 walk rows if any `walk-*` strip exists, otherwise empty."""
    spec = WALK_SPEC_5 if len(idle_cells) == 5 else WALK_SPEC_3
    paths = {walk_name: find_asset(char_dir, f"walk-{walk_name}") for walk_name, _ in spec}
    if not any(paths.values()):
        return []

    guide_walks = guides.get("walks", {}).get(char_id, {})
    guide_views = guides["characters"][char_id]["views"]

    columns = []
    for idx, (walk_name, guide_view) in enumerate(spec):
        if paths[walk_name]:
            g_idle_h = guide_views[guide_view]["height_px"]
            order = WALK_FRAME_ORDER.get((char_id, walk_name), (0, 1, 2, 3))
            mirror = WALK_FRAME_MIRROR.get((char_id, walk_name), ())
            columns.append(process_walk_strip(paths[walk_name], idle_cells[idx], guide_walks.get(walk_name), g_idle_h, target_scale_from_guide, order, mirror, walk_name in ("side90", "back34"), char_id in FULL_DESPILL))
        elif walk_name == "back":
            columns.append([step_back(idle_cells[idx], 0), idle_cells[idx], step_back(idle_cells[idx], 1), idle_cells[idx]])
        else:
            columns.append([idle_cells[idx]] * 4)
    return [list(row) for row in zip(*columns)]


def acting_strip(path: str, standing: list[dict], seated: bool) -> list[dict]:
    """Pack either five seated views or five front-facing story gestures."""
    rgba = np.asarray(Image.open(path).convert("RGBA"), dtype=np.float32)
    rgb, alpha = rgba[..., :3], rgba[..., 3] / 255.0
    cells = []
    # Centre the hips and front paws, not the loose tail or the hanging ears.
    centres = [.50, .47, .49, .55, .50] if seated else [.5] * 5
    target = max(c["ground"] - c["top"] + 1 for c in standing)
    ratios = [.885] * 5 if seated else [.862, .874, .918, .968, .968]
    for (mask, box), centre, ratio in zip(split_figures(alpha, 5), centres, ratios, strict=True):
        scale = target * ratio / (box[3] - box[1] + 1)
        color, opacity = resize_figure(rgb, alpha, mask, box, scale)
        _, x = np.nonzero(opacity > 0.4)
        anchor = float(x.min() + centre * (x.max() - x.min()))
        cells.append(measure_cell(color, opacity, anchor=anchor))
    return cells


def render_blue_preview(atlas_u8: np.ndarray, cols_count: int, rows_count: int, cell_w: int, cell_h: int, baseline_offset_y: int) -> Image.Image:
    """Composites atlas onto #2855A8 blue with a thin red baseline line, cell grid, and anchor center lines."""
    h, w, _ = atlas_u8.shape
    bg = np.zeros((h, w, 3), dtype=np.float32)
    bg[..., 0], bg[..., 1], bg[..., 2] = BLUE_BG

    a = atlas_u8[..., 3:4].astype(np.float32) / 255.0
    comp = atlas_u8[..., :3].astype(np.float32) * a + bg * (1.0 - a)
    img = Image.fromarray(np.clip(comp + 0.5, 0, 255).astype(np.uint8), "RGB")
    draw = ImageDraw.Draw(img)

    for c in range(1, cols_count):
        x = c * cell_w
        draw.line([(x, 0), (x, h - 1)], fill=GRID_RGB, width=1)
    for c in range(cols_count):
        cx = c * cell_w + cell_w // 2
        draw.line([(cx, 0), (cx, h - 1)], fill=ANCHOR_RGB, width=1)
    for r in range(rows_count):
        if r > 0:
            y_grid = r * cell_h
            draw.line([(0, y_grid), (w - 1, y_grid)], fill=GRID_RGB, width=1)
        y_base = r * cell_h + baseline_offset_y
        draw.line([(0, y_base), (w - 1, y_base)], fill=BASELINE_RGB, width=1)
    draw.rectangle([(0, 0), (w - 1, h - 1)], outline=GRID_RGB, width=1)
    return img


def make_contact_sheet(previews: list[tuple[str, Image.Image]]) -> Image.Image:
    """Stacks per-character blue QA previews vertically into one combined contact sheet."""
    gutter = 10
    max_w = max(im.width for _, im in previews)
    total_h = sum(im.height for _, im in previews) + gutter * (len(previews) - 1)
    sheet = Image.new("RGB", (max_w, total_h), (20, 38, 74))
    y = 0
    for _, im in previews:
        sheet.paste(im, (0, y))
        y += im.height + gutter
    return sheet


def number(value: float, digits: int) -> str:
    return f"{value:.{digits}f}".lstrip("0")


# The new sheets have five orientations and one acting pose in a 3x2 grid.
# Keep world heights independent of texture resolution. Horizontal anchors are the
# middle of the planted feet in source pixels (a tall tail can be wider than the body).
GUARDIAN: dict[str, tuple[float, int, list[int]]] = {
    "sola": (1.054, 328, [278, 759, 1267, 310, 760, 1239]),
    "pomu": (.893, 302, [290, 737, 1219, 263, 767, 1227]),
    "selen": (.900, 300, [315, 726, 1215, 241, 722, 1230]),
    "tors": (.928, 304, [300, 737, 1215, 294, 755, 1219]),
}


def guardian_row(char_id: str) -> list[dict]:
    _height, pixels, anchors = GUARDIAN[char_id]
    rgba = np.asarray(Image.open(os.path.join(HERE, char_id, "acting.png")).convert("RGBA"), dtype=np.float32)
    cells = []
    for row in np.vsplit(rgba, 2):
        rgb, alpha = row[..., :3], row[..., 3] / 255.0
        for mask, box in split_figures(alpha, 3):
            scale = pixels / (box[3] - box[1] + 1)
            color, opacity = resize_figure(rgb, alpha, mask, box, scale)
            cell = measure_cell(color, opacity)
            cell["anchor"] = cell["left"] + scale * (anchors[len(cells)] - box[0])
            cells.append(cell)
    return cells


def layout(rows: list[list[dict]]) -> tuple[list[list[dict]], int, int, int, int]:
    every = [c for row in rows for c in row]
    half = max(max(c["anchor"] - c["left"], c["right"] - c["anchor"]) for c in every)
    above = max(c["ground"] - c["top"] + 1 for c in every)
    below = max(0, max(c["bottom"] - c["ground"] for c in every))
    cw = 2 * int(np.ceil(half)) + 2 * PAD + 2
    ch = above + below + 2 * PAD
    return rows, cw, ch, above, below


def green_sheet(char_id: str, guides: dict):
    char_dir = os.path.join(HERE, char_id)
    sheet_path = find_asset(char_dir, char_id)
    if not sheet_path:
        raise FileNotFoundError(f"Missing turnaround sheet for '{char_id}' in {char_dir}")
    if char_id not in guides["characters"]:
        raise KeyError(f"'{char_id}' missing from {GUIDES_PATH}")

    char_guide = guides["characters"][char_id]
    guide_ppu = float(guides["camera"]["pixels_per_unit"])
    target_scale_from_guide = TARGET_PX_PER_UNIT / guide_ppu

    raw = np.asarray(Image.open(sheet_path).convert("RGB")).astype(np.float32)
    rgb, alpha = key_green_screen(raw)
    if char_id in FULL_DESPILL:
        rgb = despill_all(rgb)
    figures = split_figures(alpha, 3)

    guide_heights = [char_guide["views"][v]["height_px"] for v in GUIDE_VIEWS]
    sheet_heights = [box[3] - box[1] + 1 for _, box in figures]
    sheet_to_guide = sum(guide_heights) / sum(sheet_heights)
    scale = sheet_to_guide * target_scale_from_guide

    extra_path = find_asset(char_dir, f"{char_id}-extra")
    cols = 5 if extra_path else 3
    rgb_ex = alpha_ex = None
    figures_ex: list[tuple[np.ndarray, tuple[int, int, int, int]]] = []
    extra_scales: list[float] = []
    if extra_path:
        raw_ex = np.asarray(Image.open(extra_path).convert("RGB")).astype(np.float32)
        rgb_ex, alpha_ex = key_green_screen(raw_ex)
        figures_ex = split_figures(alpha_ex, 2)
        if char_id in EXTRA_MIRROR:
            mirrored = []
            for mask, box in figures_ex:
                rgb_ex, alpha_ex, mask = mirror_in_column(rgb_ex, alpha_ex, mask, box)
                mirrored.append((mask, box))
            figures_ex = mirrored
        base_gh_mean = sum(guide_heights) / len(guide_heights)
        base_target_mean = (sum(sheet_heights) / len(sheet_heights)) * scale
        extra_scales = []
        for vname, (_, box) in zip(("side90", "back34"), figures_ex):
            rel = char_guide["views"][vname]["height_px"] / base_gh_mean
            # Clamp extra-view height ratio against base views so 3D ear/foot/tail depth foreshortening
            # in side90/back34 guides never inflates the character's head/body scale or camera auto-zoom.
            target_h = base_target_mean * float(np.clip(rel, 0.88, 1.02))
            extra_scales.append(target_h / (box[3] - box[1] + 1))

    def scale_standing(factor: float) -> tuple[list[list[dict]], int, int, int, int]:
        base_idle = []
        for mask, box in figures:
            s_rgb, s_alpha = resize_figure(rgb, alpha, mask, box, factor)
            base_idle.append(measure_cell(s_rgb, s_alpha))

        if extra_path and rgb_ex is not None and alpha_ex is not None:
            gain_ex = np.clip(
                bright(base_idle[0]["rgb"], base_idle[0]["alpha"]) / np.maximum(bright(rgb_ex, alpha_ex), 1.0),
                0.85,
                1.15,
            )
            rgb_ex_matched = np.clip(rgb_ex * gain_ex, 0.0, 255.0)
            if char_id in FULL_DESPILL:
                rgb_ex_matched = despill_all(rgb_ex_matched)
            cap_ratio = factor / scale
            extra_idle = []
            for vname, (mask, box), ex_scale in zip(("side90", "back34"), figures_ex, extra_scales):
                s_rgb, s_alpha = resize_figure(rgb_ex_matched, alpha_ex, mask, box, ex_scale * cap_ratio)
                cell = measure_cell(s_rgb, s_alpha)
                frac = EXTRA_ANCHOR_FRAC.get((char_id, vname))
                if frac is not None:
                    cell = measure_cell(s_rgb, s_alpha, anchor=cell["left"] + frac * (cell["right"] - cell["left"]))
                extra_idle.append(cell)
            # Col order: front, front34, side90, back34, back
            idle = [base_idle[0], base_idle[1], extra_idle[0], extra_idle[1], base_idle[2]]
        else:
            idle = base_idle

        rows = [idle] + walk_rows(char_dir, char_id, idle, guides, target_scale_from_guide * (factor / scale))
        if char_id == "demi":
            # In the standing turnaround the middle cell shows a second three-quarter.
            # The planted passing frame shares the same ground line and has a true profile.
            rows[0][2] = rows[2][2]
            rows.append(acting_strip(os.path.join(char_dir, "sit.png"), idle, True))
        if char_id == "player":
            # A column, not another row: stay inside a 2048px texture on mobile.
            poses = acting_strip(os.path.join(char_dir, "wake.png"), idle, False)
            for row, cell in zip(rows, poses, strict=True):
                row.append(cell)
        return layout(rows)

    rows, cell_w, cell_h, above, below = scale_standing(scale)
    effective_ppu = TARGET_PX_PER_UNIT
    if cell_h > MAX_CELL_H:
        cap = (MAX_CELL_H - 2 * PAD) / (cell_h - 2 * PAD)
        effective_ppu = TARGET_PX_PER_UNIT * cap
        rows, cell_w, cell_h, above, below = scale_standing(scale * cap)

    world_h = (cell_h / effective_ppu) * WORLD_HEIGHT_SCALE * WORLD_SCALE_ADJ.get(char_id, 1.0)
    return rows, cell_w, cell_h, above, below, world_h, cols


def build_character(char_id: str, guides: dict, out_dir: str, preview_dir: str | None) -> tuple[str, Image.Image | None]:
    char_guide = guides["characters"][char_id]
    if char_id in GUARDIAN:
        rows, cell_w, cell_h, above, below = layout([guardian_row(char_id)])
        world_h, views = GUARDIAN[char_id][0], 5
    else:
        rows, cell_w, cell_h, above, below, world_h, views = green_sheet(char_id, guides)

    cols = len(rows[0])
    atlas = np.zeros((cell_h * len(rows), cell_w * cols, 4), np.float32)
    for r, row in enumerate(rows):
        for i, c in enumerate(row):
            hgt = c["bottom"] - c["top"] + 1
            wid = c["right"] - c["left"] + 1
            dx = i * cell_w + cell_w // 2 - int(round(c["anchor"] - c["left"]))
            dy = r * cell_h + PAD + above - (c["ground"] - c["top"] + 1)
            atlas[dy:dy + hgt, dx:dx + wid, :3] = c["rgb"][c["top"]:c["bottom"] + 1, c["left"]:c["right"] + 1]
            atlas[dy:dy + hgt, dx:dx + wid, 3] = c["alpha"][c["top"]:c["bottom"] + 1, c["left"]:c["right"] + 1] * 255.0

    atlas[..., :3] = bleed(atlas[..., :3], atlas[..., 3] > 150)
    atlas_u8 = np.clip(atlas + 0.5, 0, 255).astype(np.uint8)

    os.makedirs(out_dir, exist_ok=True)
    webp_path = os.path.join(out_dir, f"{char_id}.webp")
    # Preserve the full edge mask and cut only the RGB quality for the six-column cast.
    quality = 84 if char_id in GUARDIAN else 88
    Image.fromarray(atlas_u8, "RGBA").save(webp_path, "WEBP", quality=quality, method=6, exact=True)
    webp_bytes = os.path.getsize(webp_path)

    preview_img = None
    if preview_dir:
        os.makedirs(preview_dir, exist_ok=True)
        preview_img = render_blue_preview(atlas_u8, cols, len(rows), cell_w, cell_h, PAD + above - 1)
        preview_img.save(os.path.join(preview_dir, f"{char_id}-blue.png"), "PNG")

    sprite_key = char_guide["sprite_key"]
    key_ts = sprite_key if sprite_key.isidentifier() else f'"{sprite_key}"'
    aspect = cell_w / cell_h
    cols_ts = f", cols: {views}" if views != 3 else ""
    if cols > views:
        cols_ts += ", gestures: true"
    walk_ts = f", walk: {{ sole: {number(below / cell_h, 4)} }}" if len(rows) > 1 else ""
    if char_id == "demi":
        walk_ts += ", seated: true"
    ts_row = f'  {key_ts}: {{ file: "{char_id}", height: {number(world_h, 3)}, aspect: {number(aspect, 4)}{cols_ts}{walk_ts} }},'

    print(
        f"{char_id}: cols {cols} "
        f"cell {cell_w}x{cell_h} rows {len(rows)} atlas {atlas_u8.shape[1]}x{atlas_u8.shape[0]} "
        f"webp {webp_bytes} B -> {webp_path}",
        file=sys.stderr,
    )
    return ts_row, preview_img


def main() -> None:
    parser = argparse.ArgumentParser(description="Build v3 character sprite atlases from green-screen or RGBA sheets.")
    parser.add_argument("ids", nargs="*", help="Character IDs to build (default: all characters with a source sheet).")
    parser.add_argument("--out-dir", default=DEFAULT_OUT, help=f"Output directory for .webp atlases (default: {DEFAULT_OUT}).")
    parser.add_argument("--preview", default=DEFAULT_PREVIEW, help=f"Output directory for blue-bg QA sheets (default: {DEFAULT_PREVIEW}).")
    parser.add_argument("--no-preview", action="store_true", help="Skip saving blue-bg QA preview PNGs.")
    args = parser.parse_args()

    with open(GUIDES_PATH, "r", encoding="utf-8") as f:
        guides = json.load(f)

    char_ids = args.ids or [cid for cid in guides["characters"] if find_asset(os.path.join(HERE, cid), cid)]
    if not char_ids:
        print("No character turnaround sheets found.", file=sys.stderr)
        sys.exit(1)

    preview_dir = None if args.no_preview else args.preview
    ts_rows = []
    previews = []
    for cid in char_ids:
        ts_row, preview_img = build_character(cid, guides, args.out_dir, preview_dir)
        ts_rows.append(ts_row)
        if preview_img is not None:
            previews.append((cid, preview_img))

    if preview_dir and previews:
        make_contact_sheet(previews).save(os.path.join(preview_dir, "contact-blue.png"), "PNG")

    print("\n".join(ts_rows))

    atlases = [os.path.join(args.out_dir, f"{cid}.webp") for cid in guides["characters"]]
    total = sum(os.path.getsize(p) for p in atlases if os.path.exists(p))
    print(f"sprite atlases total {total} B (budget {SPRITE_BUDGET_BYTES} B)", file=sys.stderr)
    if total > SPRITE_BUDGET_BYTES:
        raise SystemExit(f"Sprite budget exceeded: {total} B > {SPRITE_BUDGET_BYTES} B in {args.out_dir}")


if __name__ == "__main__":
    main()
