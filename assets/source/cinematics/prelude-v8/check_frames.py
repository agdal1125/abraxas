"""Find frames that Cycles saved without denoising: Metal reports out-of-memory but still exits 0.

Compares each frame's fine grain with its neighbours. Usage: python3 check_frames.py <frames> [first] [last]
"""
from pathlib import Path
import os
import shutil
import subprocess
import sys

import numpy as np

ffmpeg = os.environ.get("ABRAXAS_FFMPEG") or shutil.which("ffmpeg") or "ffmpeg"
folder = Path(sys.argv[1])
first, last = int(sys.argv[2]) if len(sys.argv) > 2 else 0, int(sys.argv[3]) if len(sys.argv) > 3 else 576
W, H = 1280, 720
grain = {}
for i in range(first, last):
    path = folder / f"{i:04d}.png"
    if not path.exists():
        continue
    raw = subprocess.run([ffmpeg, "-v", "error", "-i", str(path), "-f", "rawvideo", "-pix_fmt", "gray", "-"],
                         capture_output=True).stdout
    if len(raw) != W * H:
        print("UNREADABLE", i)
        continue
    a = np.frombuffer(raw, np.uint8).reshape(H, W).astype(np.float32)
    # The median ignores stars and outlines, leaving only the grain of flat water and sky.
    residual = np.abs(a[1:-1, 1:-1] * 4 - a[:-2, 1:-1] - a[2:, 1:-1] - a[1:-1, :-2] - a[1:-1, 2:])
    grain[i] = float(np.mean(np.minimum(residual, 40)))
keys = sorted(grain)
if not keys:
    sys.exit("No readable frames")
bad = [i for i in keys if grain[i] > 1.6 * np.median([grain[k] for k in keys if abs(k - i) <= 6]) + .5]
print(len(keys), "frames; grain min/median/max", *(round(float(f(list(grain.values()))), 2) for f in (min, np.median, max)))
missing = [i for i in range(first, last) if i not in grain]
print("noisy:", bad or "none", "| missing:", missing[:12])
if bad or missing:
    sys.exit(1)
