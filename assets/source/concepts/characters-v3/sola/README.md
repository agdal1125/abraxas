# Sola (v3 camera-matched turnaround)

- Date: 2026-12-06
- Tool: Antigravity `image-generator` (`gemini-4-neon-high` session)
- Reference files: `guide.png` (copy of `../guides/sola-guide.png`), `ref-sola.jpg` (copy of `../../characters-v2/sola.jpg`)
- Source artifact: `sola_v2_1796539309935.jpg` (`1376x768` JPEG)
- Status: **ACCEPTED** (2nd attempt via `image-generator`; Attempt 1 via `agy -p` was rejected for eye-level angle).

## Accepted Prompt (Attempt 2)

```
Generate ONE 1376x768 image of Sola (Dawn-flame fawn deity).
Reference 1 (structure/camera/scale/lighting): guide.png
Reference 2 (identity/colours/fur-and-antler material): ref-sola.jpg
Paint directly onto the exact silhouettes, pixel positions, relative sizes, and steep 35-degree top-down isometric camera perspective of guide.png.
Strictly lock camera angle, framing, and proportions to guide.png — do NOT copy ref-sola.jpg's eye-level camera or tall framing.
Column 1 (front): look down at forehead, antlers, neck ruff, four slender legs.
Column 2 (3/4 facing image-LEFT): clearly look down onto upper back/spine with hind hooves higher on screen than front hooves.
Column 3 (back): look down at back of head, ruff, rump, short cream tail.
Canon traits: tall slender fawn legs with dark hooves, warm coral-orange soft fluffy fur (#FF7A59) with pale cream underbelly and short cream tail, golden star spots on flank and back of head, fluffy coral-orange dawn-flame mane/ruff, wide branching golden-cream antlers with dark-violet swallowtail constellation pennant tied to upper antler tine matching guide.png.
Lighting: key light from upper-left front, soft lavender fill from right.
Forbid: NO rim light, NO halo/glow, NO sparkles/particles, NO cast shadow, NO ground ellipses, NO text/dividers/borders.
Background: flat uniform solid pure green #00FF00 everywhere.
```

## Inspection Notes
- True 35° top-down isometric perspective across all 3 views; middle 3/4 clearly faces image-LEFT.
- Canon traits, pennant placement (right tine front/3-4, left tine back), soft fluffy fur, and upper-left-front key light match `guide.png` and `ref-sola.jpg`.
- Clean `#00FF00` background with zero rim light, halo, sparkles, or ground ellipses.
- Top margin is ~15% (vs `guide.png`'s ~22%); `build_cards.py` normalises figure scale automatically from `guides.json`.
