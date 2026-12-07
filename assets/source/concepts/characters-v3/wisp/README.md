# Wisp (v3 camera-matched turnaround)

- Date: 2026-12-06
- Tool: Antigravity `image-generator` (`gemini-4-neon-high`, 1 attempt)
- Reference files: `../guides/wisp-guide.png`, `../../characters-v2/wisp.jpg`
- Source artifact: `wisp_turnaround_v3_1796556771660.jpg` (`1376x768` JPEG)
- Status: **ACCEPTED** (1st try: elevated top-down view, left-facing 3/4 view, carved blue-marbled stone bell-owl with recessed warm lantern and hanging clapper bell, gold constellation engravings on back, clean `#00FF00` background, no rim light or ground ellipses).

## 8-Direction Extra Views — `wisp-extra.jpg` (2026-12-07, `agy` CLI `gemini-4-neon-high`, 1 attempt, no 429)

- Output: `wisp-extra.jpg` (1376x768 JPEG, native, unedited). Source artifact: `C:\Users\jake1\.gemini\antigravity-cli\brain\4b7c4dae-c0ee-4ae8-ac09-649a3de362de\wisp_extra_1796648710267.jpg`.
- References staged in this folder for the run (deleted afterwards; plain copies): `guide-extra.png` = `../guides/wisp-guide-extra.png`, `ref-wisp.jpg` = `wisp.jpg` (v3 sheet).
- Command: `agy -p "<PROMPT>" --model gemini-4-neon-high --settings '{"permissions":{"allow":["write_file(<worktree>/assets/source/concepts/characters-v3/wisp)"]}}' --print-timeout 300s` (run from this folder).

Prompt:

```
IMPORTANT: call your image generation tool EXACTLY ONCE. Do not regenerate, do not retry, do not make variants, do not create helper or temporary images, and do not run shell commands. Read files only with your built-in file tools, not shell commands. Use TWO images in the current folder: guide-extra.png and ref-wisp.jpg.
1) guide-extra.png is a grey clay proxy render and the STRICT reference for the camera angle (steep 35-degree top-down orthographic quarter-view, looking down onto the top of the round head and the ear tufts, NOT eye-level), pose, silhouette proportions, relative scale, placement within the frame, common horizontal baseline at the bottom of the hanging bell, and lighting (single key light from upper-left front, soft lavender fill from right). Paint directly onto its exact silhouettes, pixel positions and relative sizes. It holds TWO figures of the same little round owl: (1) LEFT = exact SIDE PROFILE view: face, eye and beak pointing straight to image-LEFT, the round egg-shaped body seen from the side, one small wing folded on the near side, ear tufts on top, the small bell hanging below; (2) RIGHT = REAR THREE-QUARTER view: the owl turned away from the camera toward the upper image-LEFT, so we see mostly the round back with its golden constellation engraving, the ear tufts and one wing, with the face hidden.
2) ref-wisp.jpg is the approved front / three-quarter / back sheet of the same character and the reference for identity, colours, proportions and the 3D animated film carved-stone-and-soft-feather material. Match its body shape, ear tufts, wings, feet, lantern and bell exactly; do NOT copy its camera angle.
Canon traits for Wisp: small round owl spirit carved from periwinkle-blue marbled stone with pale lavender-white marble veins, soft pale facial disc with big dark round eyes and a small golden beak, a tiny golden four-point star on the forehead, two feathery ear tufts, small stubby wings, tiny blue feet, a recessed round opening in the belly holding a small warm-glowing brass lantern (visible only in the side profile, and only from the side), a small blue stone bell with a gold rim hanging under the body on a short gold chain, and fine golden constellation lines and stars engraved on the back.
Both figures must face image-LEFT exactly as in guide-extra.png. Lighting: key light from upper-left front, soft lavender fill from right, matching the guide shading; the lantern may glow softly inside the silhouette only. Strictly forbid: NO rim light, NO halo or glow extending beyond the silhouette, NO sparkles or particles, NO cast shadow on the floor, NO ground circle or ellipse line in the final image (omit the thin ground ellipses shown in guide-extra.png!), NO text, NO dividers, NO borders or frames. Keep the bell attached to the body by its chain, with no floating parts. Both figures at the exact same scale, bells on one common horizontal baseline, wide empty space between them and wide margins from all edges. Background: flat uniform solid pure green #00FF00 everywhere. Generate ONE image, save it in the current folder as wisp-extra.png (or reply with the saved artifact file path and its pixel size), and stop.
```

Visual inspection:
- Left (side90): faces image-left. Beak, one big eye, forehead star, ear tufts and the near wing are visible, and the belly lantern shows from the side. The edge of the far eye disc just shows, so this is a few degrees short of a strict profile (agy noted the same).
- Right (back34): turned away toward upper image-left with the face hidden. The back has gold constellation lines and stars, one wing spreads to the left, the far wing and ear tuft show at the upper right.
- Bells hang from short gold chains on both figures. No floating parts.
- Camera: looks down less steeply than the guide. This matches the other extra sheets.
- Identity: periwinkle marbled stone with pale veins, pale facial disc, gold beak and star, stone bell with gold rim. Matches `wisp.jpg`. No rim light, no floor shadow or ellipse, uniform `#00FF00`, and the lantern glow stays inside the silhouette. Both figures face image-left, so no flip was needed. They are framed larger than the guide; the build normalizes height.

Post-processing (`build_cards.py`):
- Default key and 2 px despill only. Opaque pixels with green excess > 8: 0–1 per cell. Semi-transparent edge pixels: 0–2. No detached alpha islands.
- Build: `python build_cards.py wisp` → cols 5, cell 202x230, atlas 1010x230, `wisp.webp` 54,828 B (was 33,696 B as 3 columns, 1.63x). `SPRITES`: `"resident-postman": { file: "wisp", height: .570, aspect: .8783, cols: 5 }`.
