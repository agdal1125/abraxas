"""Builds the in-game character cards (client/public/assets/abraxas/sprites/<id>.webp) from the turnaround sheets.

Each atlas holds three equal cells left to right: front, three-quarter (looking toward image-left) and back.
Every cell shows the whole figure, at the same scale, with the feet centred on the cell and resting on one baseline,
so a card neither loses an ear or a tail at its edge nor jumps when it changes view or mirrors.

The alpha comes from the first cutouts (cutouts-v1, made on 2026-12-04 with a matting tool that is not in this repo).
Those were cropped to fixed cells, which cut parts off and let slivers of the next figure in. This script finds where
each old cell sits in its sheet, keys the missing parts from the sheet around it, and drops the slivers and specks.

Usage: python build_sprites.py [id ...]     (needs numpy, Pillow and torch)
Prints the `SPRITES` rows for client/src/scenes/sprite-figure.ts.
"""
import json, os, sys
import numpy as np
import torch
import torch.nn.functional as F
from PIL import Image, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, "../../../../client/public/assets/abraxas/sprites"))
OLD_CELL = 320
PAD = 3
MARGIN = 96
REACH = 0
# World height of a 320 px tall cell, from the first cards; the new cells keep this pixel-to-world scale.
WORLD = {"player": .7, "sola": .82, "pomu": .74, "selen": .8, "tors": .74, "wisp": .62, "garland": .72, "hearth": .7,
         "archive": .72, "anvil": .7, "shore": .7, "drifter": .7, "little-a": .56, "little-b": .58, "demi": .4}
KEYS = {"player": "player", "sola": "char-a", "pomu": "char-b", "selen": "char-c", "tors": "char-d", "wisp": "resident-postman",
        "garland": "resident-stage", "hearth": "resident-tasting", "archive": "resident-books", "anvil": "resident-workshop",
        "shore": "resident-fisher", "drifter": "resident-merchant", "little-a": "resident-villager-a", "little-b": "resident-villager-b", "demi": "demi"}
# How far a pixel must differ from the fitted backdrop to count as figure outside the old cell. Sheets with a starry or
# cloudy backdrop, or a figure that glows, need a higher bar.
KEY = {"demi": 60, "garland": 45, "little-a": 40, "drifter": 40, "player": 30, "pomu": 40, "little-b": 50, "tors": 40, "shore": 40, "sola": 30, "wisp": 30}
# Sides that must not grow although the old cell touches the figure there: the sheet corner behind them is not backdrop-flat.
NO_GROW = {("tors", 2): "r"}
# Sheets whose three-quarter view was painted looking toward image-right. The game expects image-left, so it is mirrored.
FACES_RIGHT = {"player"}
# Regions keyed from the sheet even inside the old cell, where the first cutout left a part in pieces:
# (frame, x0, y0, x1, y1 in sheet pixels, bar).
PATCH = {"sola": [(0, 330, 50, 480, 210, 34), (1, 760, 60, 940, 205, 34)]}


def fit_background(rgb):
    h, w, _ = rgb.shape
    ys, xs = np.mgrid[0:h, 0:w]
    x = xs / w * 2 - 1; y = ys / h * 2 - 1
    feats = np.stack([np.ones_like(x), x, y, x * x, x * y, y * y, x ** 3, x * x * y, x * y * y, y ** 3, y ** 4], -1).reshape(-1, 11)
    flat = rgb.reshape(-1, 3)
    keep = np.zeros((h, w), bool); m = max(2, int(h * .05))
    keep[:m] = keep[-m:] = True; keep[:, :m] = keep[:, -m:] = True
    keep = keep.reshape(-1)
    for _ in range(6):
        coef, *_ = np.linalg.lstsq(feats[keep], flat[keep], rcond=None)
        bg = feats @ coef
        keep = np.abs(flat - bg).max(1) < 10
    return bg.reshape(h, w, 3)


def label(mask):
    """4-connected components by row runs and union-find. Returns labels (0 = empty) and the area of each label."""
    h, w = mask.shape
    parent = [0]

    def find(a):
        while parent[a] != a:
            parent[a] = parent[parent[a]]; a = parent[a]
        return a
    runs = []; prev = []
    for y in range(h):
        edges = np.flatnonzero(np.diff(np.concatenate(([0], mask[y].astype(np.int8), [0]))))
        cur = []
        for s, e in zip(edges[::2], edges[1::2]):
            lab = 0
            for ps, pe, pl in prev:
                if ps < e and pe > s:
                    r = find(pl)
                    if not lab: lab = r
                    elif r != lab: parent[r] = lab
            if not lab:
                lab = len(parent); parent.append(lab)
            cur.append((s, e, lab)); runs.append((y, s, e, lab))
        prev = cur
    out = np.zeros((h, w), np.int32)
    for y, s, e, lab in runs: out[y, s:e] = find(lab)
    return out, np.bincount(out.ravel(), minlength=len(parent))


def ssd_map(image, template, mask):
    """Mean squared difference over the masked template for every placement in the image (3xHxW tensors)."""
    out = (mask * template * template).sum() - 2 * F.conv2d(image[None], (template * mask)[None]) + F.conv2d((image * image)[None], mask[None, None].repeat(1, 3, 1, 1))
    return (out / (mask.sum() * 3))[0, 0]


def tensor(image): return torch.tensor(np.asarray(image), dtype=torch.float32).permute(2, 0, 1) / 255


def locate(sheet, frame, scale, shrink=1):
    """Best placement of an old frame (RGBA image) in the sheet resized by `scale`. Returns (error, x, y)."""
    w, h = round(sheet.width * scale), round(sheet.height * scale)
    image = tensor(sheet.resize((w // shrink, h // shrink), Image.LANCZOS))
    small = np.asarray(frame.resize((frame.width // shrink, frame.height // shrink), Image.LANCZOS)).astype(np.float32) / 255
    template = torch.tensor(small[..., :3]).permute(2, 0, 1); mask = (torch.tensor(small[..., 3]) > .95).float()
    if image.shape[1] < template.shape[1] or image.shape[2] < template.shape[2]: return (9., 0, 0)
    errors = ssd_map(image, template, mask); value, index = errors.flatten().min(0)
    y, x = divmod(index.item(), errors.shape[1])
    return (value.item(), x * shrink, y * shrink)


def bleed(rgb, known, passes=8):
    """Spreads figure colours into the transparent surround so filtered edges do not pick up a dark fringe."""
    rgb = rgb.astype(np.float32).copy(); known = known.copy()
    for _ in range(passes):
        total = np.zeros_like(rgb); count = np.zeros(known.shape, np.float32)
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                k = np.roll(np.roll(known, dy, 0), dx, 1); total += np.roll(np.roll(rgb, dy, 0), dx, 1) * k[..., None]; count += k
        fill = ~known & (count > 0)
        rgb[fill] = total[fill] / count[fill][:, None]; known |= fill
    return rgb


def placement(name, sheet, frames):
    """Scale of the old cells and where each sits in the scaled sheet. The search is slow, so its result is kept."""
    path = f"{HERE}/cutouts-v1/placement.json"
    known = json.load(open(path)) if os.path.exists(path) else {}
    if name not in known:
        # The old cells share one scale: find it on the front frame, from coarse to fine.
        rough = sorted((locate(sheet, frames[0], s, 4) + (s,) for s in np.arange(.36, .92, .004)), key=lambda r: r[0])[:4]
        scale = min((locate(sheet, frames[0], s, 2) + (s,) for near in rough for s in np.arange(near[3] - .004, near[3] + .0041, .002)), key=lambda r: r[0])[3]
        scale = min((locate(sheet, frames[0], s) + (s,) for s in np.arange(scale - .002, scale + .0021, .001)), key=lambda r: r[0])[3]
        known[name] = {"scale": round(float(scale), 3), "cells": [[round(v, 5) if k == 0 else v for k, v in enumerate(locate(sheet, frame, scale))] for frame in frames]}
        with open(path, "w", newline="\n") as file: json.dump(known, file, indent=1, sort_keys=True); file.write("\n")
    return known[name]["scale"], [tuple(cell) for cell in known[name]["cells"]]


def figure_parts(alpha, left, right):
    """Old parts to keep: the body (largest) and loose parts that are not specks, hairlines, pieces cut off at the cell
    edge, or pieces beyond the seams at columns `left` and `right` (all slivers of the neighbouring figure)."""
    solid = alpha > .4
    parts, areas = label(solid); body = int(np.argmax(areas[1:]) + 1); keep = {body}
    cores = np.unique(parts[np.asarray(Image.fromarray((solid * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3))) > 127])
    for part in cores:
        if part in (0, body) or areas[part] < 40: continue
        ys, xs = np.nonzero(parts == part)
        if xs.min() > 0 and xs.max() < alpha.shape[1] - 1 and ys.min() > 0 and ys.max() < OLD_CELL - 1 and left <= xs.mean() < right: keep.add(int(part))
    return np.isin(parts, list(keep)) & solid


def fan(lines, touch):
    """Opens `lines` (nearest the cell edge first) where a clipped part may continue: line d reaches d + 3 px past the
    pixels of the figure on the edge, so growth fans out from the cut and never runs along the edge into the backdrop."""
    where = np.nonzero(touch)[0]
    for d, line in enumerate(lines):
        for at in where: line[max(0, at - d - 3):at + d + 4] = True


def cut(name):
    sheet = Image.open(f"{HERE}/{name}.jpg").convert("RGB"); old = Image.open(f"{HERE}/cutouts-v1/{name}.webp").convert("RGBA")
    cw = old.width // 3; frames = [old.crop((i * cw, 0, (i + 1) * cw, OLD_CELL)) for i in range(3)]
    scale, placed = placement(name, sheet, frames)
    w, h = round(sheet.width * scale), round(sheet.height * scale)
    scaled = np.asarray(sheet.resize((w, h), Image.LANCZOS)).astype(np.float32)
    difference = np.abs(scaled - fit_background(scaled)).max(2)
    bar = KEY.get(name, 18)
    # Between two neighbours, the column with the least figure in it is where one stops and the next begins; of equally
    # empty columns, the one nearest the middle of the gap between the old cells.
    seams = [0]
    for i in range(2):
        a, b = placed[i][1] + cw // 2, placed[i + 1][1] + cw // 2
        rows = slice(max(0, placed[i][2]), placed[i][2] + OLD_CELL)
        counts = (difference[rows, a:b] >= bar).sum(0); middle = (placed[i][1] + cw + placed[i + 1][1]) / 2 - a
        seams.append(a + min(range(b - a), key=lambda x: (counts[x], abs(x - middle))))
    seams.append(w)
    cells = []
    for i, frame in enumerate(frames):
        error, ox, oy = placed[i]
        rgba = np.asarray(frame).astype(np.float32); alpha = rgba[..., 3] / 255
        kept = figure_parts(alpha, seams[i] - ox, seams[i + 1] - ox)
        # Work area: a little past the seams at the sides (a tail may reach under the neighbour's ear) and a margin above.
        # Never below: under the feet there is only floor.
        x0, y0, x1, y1 = max(0, min(ox, seams[i] - REACH)), max(0, oy - MARGIN), min(w, max(ox + cw, seams[i + 1] + REACH)), min(h, oy + OLD_CELL)
        inside = np.zeros((y1 - y0, x1 - x0), bool); inside[oy - y0:oy - y0 + OLD_CELL, ox - x0:ox - x0 + cw] = True
        old_solid = np.zeros_like(inside); old_solid[inside] = kept.ravel()
        solid = difference[y0:y1, x0:x1] >= bar
        # A side grows only where the old cell cut the figure (at least 2 px of it on that edge).
        allowed = np.zeros_like(inside)
        skip = NO_GROW.get((name, i), "")
        if kept[:, 0].sum() >= 2 and "l" not in skip: fan(allowed[oy - y0:oy - y0 + OLD_CELL, :ox - x0][:, ::-1].T, kept[:, 0])
        if kept[:, -1].sum() >= 2 and "r" not in skip: fan(allowed[oy - y0:oy - y0 + OLD_CELL, ox - x0 + cw:].T, kept[:, -1])
        if kept[0].sum() >= 2: fan(allowed[:oy - y0, ox - x0:ox - x0 + cw][::-1], kept[0])
        patch = np.zeros_like(inside)
        for frame_index, px0, py0, px1, py1, patch_bar in PATCH.get(name, []):
            if frame_index != i: continue
            a, b, c, d = (round(v * scale) for v in (px0, py0, px1, py1))
            region = np.zeros_like(inside); region[max(0, b - y0):max(0, d - y0), max(0, a - x0):max(0, c - x0)] = True
            patch |= region & (difference[y0:y1, x0:x1] >= patch_bar)
        grow = (solid & allowed & ~inside) | (patch & ~old_solid)
        # Only growth that touches the kept figure counts.
        near = np.asarray(Image.fromarray((old_solid * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3))) > 127
        joined, _ = label(grow); touching = np.unique(joined[grow & near])
        new = np.isin(joined, touching[touching > 0])
        soft = np.asarray(Image.fromarray((new * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(.6))).astype(np.float32) / 255
        new_alpha = np.where(new, np.maximum(soft, .75), 0)
        old_alpha = np.zeros_like(new_alpha); old_alpha[inside] = (alpha * kept).ravel()
        old_rgb = np.zeros((y1 - y0, x1 - x0, 3), np.float32); old_rgb[inside] = rgba[..., :3].reshape(-1, 3)
        final_alpha = np.maximum(old_alpha, new_alpha)
        final_rgb = np.where(((old_alpha >= new_alpha) & (old_alpha > 0))[..., None], old_rgb, scaled[y0:y1, x0:x1])
        if i == 1 and name in FACES_RIGHT: final_alpha, final_rgb = final_alpha[:, ::-1], final_rgb[:, ::-1]
        opaque = final_alpha > .4
        ys, xs = np.nonzero(opaque); top, bottom, left, right = ys.min(), ys.max(), xs.min(), xs.max()
        # Feet: the middle of what the body rests on (its lowest 5 percent).
        parts, areas = label(opaque); main = int(np.argmax(areas[1:]) + 1)
        bys, bxs = np.nonzero(parts == main); foot_rows = bys >= bys.max() - max(2, round((bys.max() - bys.min()) * .05))
        anchor = (bxs[foot_rows].min() + bxs[foot_rows].max()) / 2
        cells.append(dict(rgb=final_rgb, alpha=final_alpha, top=top, bottom=bottom, left=left, right=right, anchor=anchor,
                          added=int(new.sum()), dropped=int((alpha > .4).sum() - kept.sum()), error=error))
    half = max(max(c["anchor"] - c["left"], c["right"] - c["anchor"]) for c in cells)
    cell_w = 2 * int(np.ceil(half)) + 2 * PAD + 2; cell_h = max(c["bottom"] - c["top"] + 1 for c in cells) + 2 * PAD
    atlas = np.zeros((cell_h, cell_w * 3, 4), np.float32)
    for i, c in enumerate(cells):
        hgt, wid = c["bottom"] - c["top"] + 1, c["right"] - c["left"] + 1
        dx = i * cell_w + cell_w // 2 - int(round(c["anchor"] - c["left"])); dy = cell_h - PAD - hgt
        atlas[dy:dy + hgt, dx:dx + wid, :3] = c["rgb"][c["top"]:c["bottom"] + 1, c["left"]:c["right"] + 1]
        atlas[dy:dy + hgt, dx:dx + wid, 3] = c["alpha"][c["top"]:c["bottom"] + 1, c["left"]:c["right"] + 1] * 255
    atlas[..., :3] = bleed(atlas[..., :3], atlas[..., 3] > 100)
    Image.fromarray(np.clip(atlas + .5, 0, 255).astype(np.uint8), "RGBA").save(f"{OUT}/{name}.webp", "WEBP", quality=90, method=6, exact=True)
    print(f"{name}: scale {scale:.3f} cell {cell_w}x{cell_h} " + " ".join(f"[err {c['error']:.4f} +{c['added']} -{c['dropped']}]" for c in cells), file=sys.stderr)
    return f'  {KEYS[name]!r}: {{ file: "{name}", height: {WORLD[name] * cell_h / OLD_CELL:.3f}, aspect: {cell_w / cell_h:.4f} }},'


if __name__ == "__main__":
    rows = [cut(name) for name in (sys.argv[1:] or WORLD)]
    print("\n".join(rows))
