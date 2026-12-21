"""Look review of a captured effect: numeric tripwires for the most common "looks cheap" causes, plus a review sheet.
usage: python -I fx_review.py <frames_dir> [--fps 60] [--kind instant|loop] [--idle idle.png] [--box x0,y0,x1,y1]
                              [--max-extent 0.7] [--min-extent 0] [--goal game|show] [--from s] [--to s]
                              [--sheet out.png]
                              [--frames 5,12,30] [--trace] [--selftest]
Frames: *.png in name order, frame i at t = i/fps, all the same size, fixed camera.
  --kind instant (default): one-shot effect (hit, slash, explosion). The first frame must be the scene before the
        effect starts (or pass --idle).
  --kind loop: an effect that is running in every frame (aura hold, portal, fire). Needs --idle = the same view with
        the effect off.
  Effects with several parts are reviewed part by part, because the timing checks assume one peak:
        cast -> projectile -> impact:  review the impact with  --from <impact time - 1 frame> --idle <first frame>
        on -> hold -> off (aura, beam): whole clip as instant, the hold with --kind loop --idle <first frame> --from/--to,
                                        the turn-off with --idle <first frame> --from <off time>
  --box: the character's screen box in pixels (measure it on the idle frame). Enables the extent and character checks.
  --max-extent: the upper end of this effect's grade in character heights, from the grade table in SKILL.md
        (reaction 0.7, moment 1.2). Abraxas effects are meant to stay small: larger than this is a WARN.
  --min-extent: optional lower bound in character heights (default 0 = no lower bound).
  --goal game (default): the effect goes into the game as is. How long the brightest part lasts, how long white
        areas last and how long the character is covered are WARN at the gameplay limits.
  --goal show: those three lines are printed as INFO only.
  --sheet: key frames x 3 views (as shown | value only | value at quarter size). --frames picks the frames yourself.
  --trace: per-frame numbers, to see what a check measured.
Everything that differs from the idle frame counts as effect, including the effect's light on characters and floor.
Each line is PASS, WARN or INFO with the measured number. WARN = look at that rule in references/look-rules.md; a WARN
can be a deliberate choice (say so in the report). PASS on every line does not mean the effect looks good, and an effect
must never be made smaller or duller just to turn a WARN into a PASS."""
import argparse, pathlib, sys
import numpy as np
from PIL import Image, ImageDraw

LUM = np.array([0.299, 0.587, 0.114], np.float32)


def review(frames, idle, fps, kind, box=None, sheet="", pick=None, trace=False, out=print, min_extent=0.0, goal="game", max_extent=None):
    """frames: list of HxWx3 uint8 arrays. idle: HxWx3 uint8. Returns {check: (status, value)}."""
    H, W, _ = idle.shape; n = len(frames); res = {}
    idle_f = idle.astype(np.float32)
    small = lambda a: np.asarray(Image.fromarray(a).resize((320, 180), Image.BOX), np.float32)
    idle_s = small(idle); S = [small(f) for f in frames]
    diff_s = [np.abs(s - idle_s).max(2) for s in S]
    fd = lambda i: np.abs(frames[i].astype(np.float32) - idle_f).max(2)          # 0-255 per pixel, full size
    E = np.array([d.mean() for d in diff_s])                                      # energy: area x strength
    B = np.array([np.sort(d.ravel())[-16:].mean() for d in diff_s])              # brightness of the hottest spot
    vis = np.zeros(n, bool); area = np.zeros(n); white = np.zeros(n); maxd = np.zeros(n); dark = np.zeros(n)
    idle_y = idle_f @ LUM
    for i in range(n):                                                            # one pass, nothing full-size kept
        d = fd(i); m = d > 16
        vis[i] = m.sum() >= 12; area[i] = m.mean(); maxd[i] = d.max()
        white[i] = ((frames[i].min(2) >= 250) & m).mean()                         # screen share that is pure white
        dark[i] = ((idle_y - frames[i].astype(np.float32) @ LUM) > 12).mean()     # screen share darker than idle
    soft = "WARN" if goal == "game" else "INFO"                                   # gameplay-only limits

    def put(name, status, value, note):
        res[name] = (status, value); out(f"{status:4s} {name:16s} {value:>9}  {note}")

    def sharp(i):
        y = frames[i].astype(np.float32) @ LUM; gy, gx = np.gradient(y); m = fd(i) > 12
        return float(np.percentile(np.hypot(gx, gy)[m], 99.5)) if m.sum() > 50 else 0.0

    def symmetry(i):
        d = fd(i); tot = d.sum()
        if tot < 1: return 0.0
        ys, xs = np.mgrid[0:H, 0:W]; cy, cx = (ys * d).sum() / tot, (xs * d).sum() / tot
        r = np.sqrt((((ys - cy) ** 2 + (xs - cx) ** 2) * d).sum() / tot) * 2.2
        r = int(max(8, min(r, cy, cx, H - 1 - cy, W - 1 - cx)))
        c = d[int(cy) - r:int(cy) + r, int(cx) - r:int(cx) + r]
        return 0.0 if c.size == 0 or c.std() < 1e-6 else float(np.corrcoef(c.ravel(), np.rot90(c).ravel())[0, 1])

    if trace:
        out("     t   energy  bright  area%  white%  maxdiff")
        for i in range(n):
            out(f"{i / fps:6.3f} {E[i]:8.2f} {B[i]:7.1f} {area[i] * 100:6.2f} {white[i] * 100:7.3f} {maxd[i]:8.0f}")

    if not vis.any():
        out("no effect found: nothing differs visibly from the idle frame"); return res
    on = np.nonzero(vis)[0]; a, b = int(on[0]), int(on[-1])

    if kind == "instant":
        pk = a + int(B[a:b + 1].argmax())
        life = b - a + 1; attack = pk - a + 1; decay = b - pk
        hy, hx = np.unravel_index(int(fd(pk).argmax()), (H, W))
        out(f"effect {a / fps:.3f}-{(b + 1) / fps:.3f} s ({life / fps * 1000:.0f} ms), hottest at {pk / fps:.3f} s, pixel ({hx}, {hy})")
        if a == 0:
            put("capture_start", "WARN", "0", "the effect is already visible in the first frame: start the capture earlier or pass --idle")
        if b == n - 1:
            put("capture_end", "WARN", f"{maxd[-1]:.0f}", "the effect is still visible in the last frame: capture longer")
        elif maxd[b] > 80:
            py_, px_ = np.unravel_index(int(fd(b).argmax()), (H, W))
            put("end_pop", "WARN", f"{maxd[b]:.0f}", f"at {b / fps:.3f} s, pixel ({px_}, {py_}): something this bright is gone one frame later; let residue end by its own lifetime")
        r = attack / life
        put("attack", "PASS" if r <= 0.25 else "WARN", f"{r:.2f}", "share of the lifetime before the hottest frame (fast in: <= 0.25)")
        after = np.nonzero(B[pk:b + 1] < 0.5 * B[pk])[0]
        r = ((pk + after[0]) - a) / life if len(after) else 1.0
        put("brightness_half", "PASS" if r <= 0.5 else soft, f"{r:.2f}", "lifetime share when the hottest spot is down to half (gameplay limit for one-shot hits: <= 0.5; held and swept effects stay hot longer)")
        if decay:
            i1, i2 = pk + round(0.25 * decay), pk + round(0.75 * decay)
            m1, m2 = (diff_s[i] > 0.3 * max(diff_s[i].max(), 1e-6) for i in (i1, i2))
            iou = (m1 & m2).sum() / max((m1 | m2).sum(), 1)
            put("shape_change", "PASS" if iou < 0.8 else "WARN", f"{iou:.2f}", "overlap of early and late decay shapes (uniform fade = sticker: want < 0.8; for a held effect review the turn-off alone)")
        else:
            put("shape_change", "WARN", "n/a", "no visible frames after the peak: capture the decay before comparing shapes")
        wmax = int(white.argmax()); dia = 2 * np.sqrt(white[wmax] * W * H / np.pi)
        put("white_peak", "INFO", f"{dia:.0f}px", f"pure-white area at its largest, as a disc diameter (at {wmax / fps:.3f} s)")
        wms = (white > 0.002).sum() * 1000 / fps
        put("white_duration", "PASS" if wms <= 70 else soft, f"{wms:.0f}ms", "time with a pure-white area wider than ~50 px (a white BLOB should be a 1-3 frame flash; thin white cores and lines may last)")
        body = pk + round(0.25 * decay)
        s = max(sharp(pk), sharp(body))
        put("crisp_detail", "PASS" if s >= 10 else "WARN", f"{s:.0f}", "sharpest luma step per pixel inside the effect (nothing but soft glow: < 10)")
        sym = symmetry(body)
        put("symmetry", "INFO" if sym < 0.9 else "WARN", f"{sym:.2f}", "correlation with a 90-degree turn (>= 0.9: perfect radial blob; add direction or asymmetry)")
        if pick is None:                                                  # more frames where more changes
            c = np.cumsum(np.abs(np.diff(E[a:b + 1], prepend=E[a])) + 1e-3 * E.max()); c /= c[-1]
            pick = sorted({a + int(np.searchsorted(c, q)) for q in np.linspace(0, 1, 7)} | {pk})
    else:
        r = E.min() / max(np.median(E), 1e-6)
        put("always_on", "PASS" if r >= 0.4 else "WARN", f"{r:.2f}", "weakest moment / typical (dead moments in a loop: want >= 0.4)")
        step = np.array([np.abs(S[i + 1] - S[i]).mean() for i in range(n - 1)])
        r = np.median(step) * fps / max(np.median(E), 1e-6)
        put("alive", "PASS" if r >= 0.1 else "WARN", f"{r:.2f}", "change per second / effect strength (a still picture: < 0.1)")
        best = (1.0, 0.0); lo, hi = max(int(0.3 * fps), 2), n // 2
        if hi > lo:
            dP = np.array([np.mean([np.abs(S[t + P] - S[t]).mean() for t in range(0, n - P, 2)]) for P in range(lo, hi)])
            k = int(dP.argmin()); best = (dP[k] / max(np.median(dP), 1e-6), (lo + k) / fps)
        put("repeat", "PASS" if best[0] >= 0.35 else "WARN", f"{best[0]:.2f}", f"closest self-repeat (period {best[1]:.2f} s) / typical (exact repetition shows: want >= 0.35)")
        s = sharp(n // 2)
        put("crisp_detail", "PASS" if s >= 10 else "WARN", f"{s:.0f}", "sharpest luma step per pixel inside the effect (nothing but soft glow: < 10)")
        wms = float(np.median(white))
        put("white", "PASS" if wms <= 0.002 else soft, f"{wms * 100:.2f}%", "typical pure-white screen share (a held effect should not sit on a white blob; thin cores are fine)")
        if pick is None: pick = sorted({round(k * (n - 1) / 5) for k in range(6)})

    put("dark_values", "INFO", f"{dark.max() * 100:.2f}%", f"largest screen share darker than idle, at {int(dark.argmax()) / fps:.3f} s (0 = additive only: fine on dark scenes, flat on bright ones)")
    put("screen_cover", "INFO", f"{area.max() * 100:.0f}%", "largest screen share the effect touches")
    if box:
        x0, y0, x1, y1 = box; ch = max(y1 - y0, 1)
        m = fd(int(area.argmax())) > 40
        if m.any():
            ys, xs = np.nonzero(m); eh, ew = (ys.max() - ys.min() + 1) / ch, (xs.max() - xs.min() + 1) / ch
            big = max(eh, ew); ok = big >= min_extent and (max_extent is None or big <= max_extent)
            limit = f"{min_extent:g}-{max_extent:g}H" if max_extent is not None else f">= {min_extent:g}H"
            put("extent", "PASS" if ok else "WARN", f"{ew:.1f}x{eh:.1f}H", f"size at its largest in character heights, width x height (grade limit on the longer side: {limit}; the world is the lead, effects stay small)")
        nb = sum(1 for i in range(n) if (fd(i)[y0:y1, x0:x1] > 60).mean() > 0.6)
        put("character", "PASS" if nb <= round(0.1 * fps) else soft, f"{nb * 1000 / fps:.0f}ms", "time with > 60% of the character box strongly changed, covered or lit (gameplay limit 100 ms; a hit flash on the target is fine, a held effect or the player's own character is not)")

    if sheet:
        cw = 320; chh = round(cw * H / W)
        img = Image.new("RGB", (cw * len(pick), chh * 3)); dr = ImageDraw.Draw(img)
        for c, i in enumerate(pick):
            im = Image.fromarray(frames[i]); g = im.convert("L").convert("RGB")
            img.paste(im.resize((cw, chh)), (c * cw, 0))
            img.paste(g.resize((cw, chh)), (c * cw, chh))
            img.paste(g.resize((cw // 4, chh // 4), Image.BOX).resize((cw, chh), Image.NEAREST), (c * cw, 2 * chh))
            dr.text((c * cw + 4, 4), f"{i / fps:.3f}s", fill=(255, 255, 0))
        pathlib.Path(sheet).parent.mkdir(parents=True, exist_ok=True); img.save(sheet)
        out(f"sheet: {sheet}  (rows: as shown | value only | value at quarter size)")
    return res


def _selftest():
    """A plain effect (round blob, slow in, uniform fade) must trip the checks; a shaped one must not."""
    H, W, n = 180, 320, 60
    yy, xx = np.mgrid[0:H, 0:W].astype(float); d = np.hypot(xx - 160, yy - 90)
    idle = np.full((H, W, 3), 30.0)
    u8 = lambda f: np.clip(f, 0, 255).astype(np.uint8)
    plain, good = [], []
    for i in range(n):
        u = i / (n - 1)
        a = np.interp(u, [0, 0.05, 0.5, 0.95, 1], [0, 0, 1, 0, 0])            # slow in, slow uniform fade
        plain.append(u8(idle + 200 * a * np.exp(-(d / 30) ** 2)[..., None]))
        f = idle.copy()
        if 2 <= i < n - 4:
            v = (i - 2) / (n - 7); R = 15 + 70 * (1 - (1 - v) ** 3)           # fast in, ease-out ring that thins and breaks
            ring = np.exp(-0.5 * ((d - R) / (5 * (1 - v) + 0.8)) ** 2) * (np.cos(np.arctan2(yy - 90, xx - 160) * 3 + 1) > -0.4 * (1 - v) - v)
            core = np.exp(-(d / 12) ** 2) * max(0.0, 1 - v * 6)
            f = f + 180 * (1 - v) ** 4 * ring[..., None] * np.array([1.0, 0.6, 0.3]) + 400 * core[..., None]
            for k in range(8):                                                  # hard-edged sparks flying out one side, cooling fast
                px, py = 160 + (40 + 12 * k) * v * 2.2, 90 + (k - 4) * 9 * v * 2
                f[(np.abs(xx - px) < 2) & (np.abs(yy - py) < 1)] += 60 + 170 * max(0.0, 1 - v * 5)
        good.append(u8(f))
    quiet = lambda *_: None; idle8 = u8(idle)
    p = review(plain, idle8, 60, "instant", out=quiet); g = review(good, idle8, 60, "instant", box=(140, 40, 180, 140), out=quiet, goal="game")
    big = review(good, idle8, 60, "instant", box=(140, 40, 180, 140), out=quiet, max_extent=0.5)
    assert big["extent"][0] == "WARN", big
    held = review([idle8, good[2]], idle8, 60, "instant", out=quiet)
    assert held["shape_change"] == ("WARN", "n/a") and "crisp_detail" in held, held
    assert p["attack"][0] == "WARN" and p["shape_change"][0] == "WARN" and p["crisp_detail"][0] == "WARN" and p["symmetry"][0] == "WARN", p
    assert all(g[k][0] == "PASS" for k in ("attack", "shape_change", "crisp_detail", "brightness_half", "extent")), g
    loop_static = [u8(idle + 120 * np.exp(-(d / 40) ** 2)[..., None])] * 90
    loop_live = [u8(idle + 120 * np.exp(-(np.hypot(xx - 160 - 25 * np.sin(i * 0.11), yy - 90 - 18 * np.sin(i * 0.173)) / (30 + 6 * np.sin(i * 0.31))) ** 2)[..., None]
                    + 90 * ((np.sin(xx * 0.5 + i * 0.37) > 0.9) & (d < 60))[..., None]) for i in range(90)]
    s = review(loop_static, idle8, 30, "loop", out=quiet); l = review(loop_live, idle8, 30, "loop", out=quiet)
    assert s["alive"][0] == "WARN" and l["alive"][0] == "PASS" and l["always_on"][0] == "PASS", (s, l)
    print("selftest ok")


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("frames_dir", nargs="?"); ap.add_argument("--fps", type=float, default=60.0)
    ap.add_argument("--kind", default="instant", choices=["instant", "loop"]); ap.add_argument("--idle", default="")
    ap.add_argument("--box", default=""); ap.add_argument("--sheet", default=""); ap.add_argument("--frames", default="")
    ap.add_argument("--from", dest="t0", type=float, default=0.0); ap.add_argument("--to", dest="t1", type=float, default=1e9)
    ap.add_argument("--trace", action="store_true"); ap.add_argument("--selftest", action="store_true")
    ap.add_argument("--min-extent", type=float, default=0.0); ap.add_argument("--max-extent", type=float, default=None)
    ap.add_argument("--goal", default="game", choices=["show", "game"])
    a = ap.parse_args()
    if a.selftest:
        _selftest(); sys.exit(0)
    if not a.frames_dir:
        ap.error("frames_dir is required")
    files = sorted(pathlib.Path(a.frames_dir).glob("*.png"), key=lambda q: (len(q.stem), q.stem))
    keep = [i for i in range(len(files)) if a.t0 - 1e-6 <= i / a.fps <= a.t1 + 1e-6]
    if len(keep) < 4:
        sys.exit(f"need at least 4 frames in {a.frames_dir} within --from/--to (got {len(keep)})")
    load = lambda p: np.asarray(Image.open(p).convert("RGB"))
    frames = [load(files[i]) for i in keep]
    if a.kind == "loop" and not a.idle:
        sys.exit("--kind loop needs --idle <png>: the same view with the effect off")
    idle = load(a.idle) if a.idle else frames[0]
    if idle.shape != frames[0].shape:
        sys.exit(f"idle is {idle.shape[1]}x{idle.shape[0]}, frames are {frames[0].shape[1]}x{frames[0].shape[0]}")
    box = tuple(int(v) for v in a.box.split(",")) if a.box else None
    pick = [int(v) - 1 - keep[0] for v in a.frames.split(",")] if a.frames else None    # --frames are 1-based file numbers
    if pick and any(not 0 <= i < len(frames) for i in pick):
        sys.exit("--frames must be frame numbers inside --from/--to")
    if a.t0 > 0: print(f"(times below are measured from --from = {a.t0:g} s)")
    review(frames, idle, a.fps, a.kind, box, a.sheet, pick, a.trace, min_extent=a.min_extent, goal=a.goal, max_extent=a.max_extent)
