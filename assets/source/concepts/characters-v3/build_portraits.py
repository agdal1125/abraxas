"""Builds square portraits from a neutral RGBA master when present, or a v3 turnaround.
The neutral masters are already framed. Encode them with FFmpeg without running the green key.
The optional preview shows the actual game files on a slate background at 64 and 128 pixels.

Usage: python build_portraits.py [--out-dir DIR] [--no-preview] [id ...]
"""
from __future__ import annotations

import argparse
import os
import subprocess
import sys

import numpy as np
from PIL import Image

from build_cards import FULL_DESPILL, HERE, bleed, despill_all, find_asset, head_centre, key_green_screen, split_figures

DEFAULT_OUT = os.path.normpath(os.path.join(HERE, "../../../../client/public/assets/abraxas/portraits"))
# Shown at 64 CSS px on phones and 88 px on larger screens; 192 px covers both at the common 2x-3x pixel ratios.
SIZE = 192
QUALITY = 86
# All portraits together; check-abraxas-assets.mjs asserts the same number.
PORTRAIT_BUDGET_BYTES = 200_000

# The player window uses the standing cell in the existing walk atlas.
SPEAKERS = ("sola", "pomu", "selen", "tors", "demi", "wisp", "garland", "hearth", "archive", "anvil", "shore", "little-a", "little-b")

# Framing per figure, as fractions of the front figure's height: `side` is the square's side, `top` how far above the
# figure's top the square starts (negative = below, cropping antlers or a hat so the face fills the frame), `dx` a
# sideways nudge in units of `side`. Tuned by eye on `_check/portraits.png` so faces sit at a similar size and height.
DEFAULT_FRAME = {"side": 0.62, "top": 0.03, "dx": 0.0}
FRAME: dict[str, dict[str, float]] = {
    "sola": {"side": 0.6, "top": -0.1},
    "pomu": {"side": 0.6, "top": -0.12},
    "selen": {"top": -0.06},
    "demi": {"side": 0.8, "top": -0.12},
    "shore": {"top": -0.24},
    "tors": {"side": 0.76, "top": 0.0},
    "little-a": {"side": 0.92, "top": 0.02},
    "little-b": {"side": 0.72, "top": 0.03},
}


def portrait_override(char_id: str) -> str | None:
    """Optional portrait-only source (`<char_id>/<char_id>-portrait.{png,jpg,webp}`) that overrides the turnaround sheet."""
    return find_asset(os.path.join(HERE, char_id), f"{char_id}-portrait")


def front_figure(char_id: str, cache: str | None) -> tuple[np.ndarray, np.ndarray, tuple[int, int, int, int]]:
    """Keyed front figure (colour, alpha, box). Keying takes a while, so `cache` keeps it between framing passes."""
    override = portrait_override(char_id)
    cached = os.path.join(cache, f"{char_id}{'-portrait' if override else ''}.npz") if cache else None
    if cached and os.path.exists(cached):
        data = np.load(cached)
        return data["rgb"], data["alpha"], tuple(int(v) for v in data["box"])  # type: ignore[return-value]
    sheet = override or find_asset(os.path.join(HERE, char_id), char_id)
    if not sheet:
        raise FileNotFoundError(f"Missing turnaround sheet for '{char_id}'")
    raw = np.asarray(Image.open(sheet).convert("RGB")).astype(np.float32)
    rgb, alpha = key_green_screen(raw)
    if char_id in FULL_DESPILL:
        rgb = despill_all(rgb)
    if override:
        ys, xs = np.nonzero(alpha > 0.2)
        if len(xs) == 0:
            raise ValueError(f"Portrait override '{override}' keyed to empty alpha")
        box = (int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max()))
    else:
        mask, box = split_figures(alpha, 3)[0]  # leftmost figure is the front view
        alpha = np.where(mask, alpha, 0.0)
    rgb = bleed(rgb, alpha > 0.75, passes=6)
    if cached:
        os.makedirs(cache, exist_ok=True)
        np.savez_compressed(cached, rgb=rgb.astype(np.float32), alpha=alpha.astype(np.float32), box=np.array(box))
    return rgb, alpha, box


def build_portrait(char_id: str, cache: str | None = None) -> Image.Image:
    override = portrait_override(char_id)
    rgb, alpha, (x0, y0, x1, y1) = front_figure(char_id, cache)
    if override:
        frame = {"side": 1.0, "top": 0.0, "dx": 0.0}
    else:
        frame = {**DEFAULT_FRAME, **FRAME.get(char_id, {})}
    height = y1 - y0 + 1
    side = round(height * frame["side"])
    cx = (x0 + x1) / 2 + frame["dx"] * side if override else head_centre(alpha, y0, y1) + frame["dx"] * side
    left, top = round(cx - side / 2), round(y0 - frame["top"] * height)

    # Paste into a transparent square so a frame that reaches past the sheet edge stays empty, not stretched.
    canvas_rgb = np.zeros((side, side, 3), np.float32)
    canvas_a = np.zeros((side, side), np.float32)
    sx0, sy0 = max(left, 0), max(top, 0)
    sx1, sy1 = min(left + side, rgb.shape[1]), min(top + side, rgb.shape[0])
    canvas_rgb[sy0 - top:sy1 - top, sx0 - left:sx1 - left] = rgb[sy0:sy1, sx0:sx1]
    canvas_a[sy0 - top:sy1 - top, sx0 - left:sx1 - left] = alpha[sy0:sy1, sx0:sx1]

    rgb_img = Image.fromarray(np.clip(canvas_rgb + 0.5, 0, 255).astype(np.uint8), "RGB").resize((SIZE, SIZE), Image.LANCZOS)
    a_img = Image.fromarray(np.clip(canvas_a * 255 + 0.5, 0, 255).astype(np.uint8), "L").resize((SIZE, SIZE), Image.LANCZOS)
    out = rgb_img.convert("RGBA")
    out.putalpha(a_img)
    return out


def preview(portraits: list[tuple[str, Image.Image]]) -> Image.Image:
    """Night-slate tiles like the game frame, at 64 px (phone) and 128 px, so framing is judged at real size."""
    night = (44, 35, 82, 255)
    pad, small, big = 8, 64, 128
    sheet = Image.new("RGBA", (pad + len(portraits) * (big + pad), pad * 3 + small + big), (23, 20, 43, 255))
    for i, (_, img) in enumerate(portraits):
        x = pad + i * (big + pad)
        for size, y in ((small, pad), (big, pad * 2 + small)):
            tile = Image.new("RGBA", (size, size), night)
            tile.alpha_composite(img.resize((size, size), Image.LANCZOS))
            sheet.alpha_composite(tile, (x, y))
    return sheet


def main() -> None:
    parser = argparse.ArgumentParser(description="Build dialogue portraits from v3 turnaround sheets.")
    parser.add_argument("ids", nargs="*", help=f"Speakers to build (default: {' '.join(SPEAKERS)}).")
    parser.add_argument("--out-dir", default=DEFAULT_OUT)
    parser.add_argument("--no-preview", action="store_true")
    parser.add_argument("--cache", help="Folder to keep keyed figures in between runs (framing passes take seconds, not minutes).")
    args = parser.parse_args()

    os.makedirs(args.out_dir, exist_ok=True)
    built = []
    for char_id in args.ids or SPEAKERS:
        master = os.path.join(HERE, char_id, f"{char_id}-neutral.png")
        dest = os.path.join(args.out_dir, f"{char_id}.webp")
        if char_id in ("selen", "tors"):
            subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", master,
                            "-vf", f"scale={SIZE}:{SIZE}:flags=lanczos,format=yuva420p",
                            "-c:v", "libwebp", "-quality", "90", "-compression_level", "6",
                            "-frames:v", "1", dest], check=True)
            with Image.open(dest) as encoded:
                img = encoded.convert("RGBA")
        else:
            img = build_portrait(char_id, args.cache)
            img.save(dest, "WEBP", quality=QUALITY, method=6, exact=False)
        built.append((char_id, img))
    if not args.no_preview:
        os.makedirs(os.path.join(HERE, "_check"), exist_ok=True)
        preview(built).save(os.path.join(HERE, "_check", "portraits.png"), "PNG")

    total = sum(os.path.getsize(os.path.join(args.out_dir, f"{cid}.webp")) for cid in SPEAKERS if os.path.exists(os.path.join(args.out_dir, f"{cid}.webp")))
    print(f"portraits total {total} B (budget {PORTRAIT_BUDGET_BYTES} B)", file=sys.stderr)
    if total > PORTRAIT_BUDGET_BYTES:
        raise SystemExit(f"Portrait budget exceeded: {total} B > {PORTRAIT_BUDGET_BYTES} B")


if __name__ == "__main__":
    main()
