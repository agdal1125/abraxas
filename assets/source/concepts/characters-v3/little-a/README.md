# Little Sprite A (v3 camera-matched turnaround)

- Date: 2026-12-06
- Tool: Antigravity `image-generator` (`gemini-4-neon-high`, 1 attempt)
- Reference files: `../guides/little-a-guide.png`, `../../characters-v2/little-a.jpg`
- Source artifact: `little_a_turnaround_1796557330623.jpg` (`1376x768` JPEG)
- Status: **ACCEPTED** (1st try: exact 35° top-down perspective matching `little-a-guide.png`, left-facing 3/4 view, muted dusty grey-sage dormouse seed spirit with two sprout leaves, clean `#00FF00` background, no rim light or ground ellipses).

## 8-Direction Extra Views — `little-a-extra.jpg` (2026-12-08, `agy` CLI `gemini-4-neon-high`, 1 attempt, no 503, no 429)

- Output: `little-a-extra.jpg` (1376x768 JPEG, native, unedited). Source artifact: `C:\Users\jake1\.gemini\antigravity-cli\brain\351e087f-fedd-4c17-b265-643c24652c0f\little_a_extra_1796667338290.jpg`.
- Call: 03:14 KST. `agy usage` before the call: Gemini five-hour 72%.
- References staged in this folder for the run (deleted afterwards; never committed):
  - `guide-extra.png` = `../guides/little-a-guide-extra.png`.
  - `ref-little-a.jpg` = a copy of `little-a.jpg` with its middle (three-quarter) figure painted `#00FF00` (`blank_ref_three_quarter.py`), leaving only the front and back views, as for drifter.
- Command: `agy -p "<PROMPT>" --model gemini-4-neon-high --settings '{"permissions":{"allow":["write_file(<worktree>/assets/source/concepts/characters-v3/little-a)"]}}' --print-timeout 300s` (run from this folder).

Prompt:

```
IMPORTANT: call your image generation tool EXACTLY ONCE. Do not regenerate, do not retry, do not make variants, do not create helper or temporary images, and do not run shell commands. Read files only with your built-in file tools, not shell commands. Use TWO images in the current folder: guide-extra.png and ref-little-a.jpg.
1) guide-extra.png is a grey clay proxy render and the STRICT reference for the camera angle (steep 35-degree top-down orthographic quarter-view, looking down onto the top of the round body and the sprout, NOT eye-level), pose, silhouette proportions, relative scale, placement within the frame, common horizontal foot baseline and lighting (single key light from upper-left front, soft lavender fill from right). Paint directly onto its exact silhouettes, pixel positions and relative sizes. It holds TWO figures of the same tiny round dormouse: (1) LEFT = exact SIDE PROFILE view: the little face with its cream muzzle pointing straight to image-LEFT at the lower front of the ball-shaped body, one small round ear on the near side, the two-leaf sprout on top, the tiny curled tail at the right; (2) RIGHT = REAR THREE-QUARTER view: the dormouse turned away from the camera toward the upper image-LEFT, so we see mostly the round fluffy back, both small ears, the sprout and the curled tail at the lower right, with the face hidden.
2) ref-little-a.jpg shows only two approved views of the same character, the FRONT view on the left and the BACK view on the right (the three-quarter view was removed on purpose; do not copy or invent it) and the reference for identity, colours, proportions and the soft 3D animated film plush-fur material. Match its body shape, ears, sprout, muzzle, feet and tail exactly; do NOT copy its camera angle.
Canon traits for Little Sprite A: tiny ball-shaped dormouse seed spirit with soft dusty grey-sage fur (a muted grey-green, clearly different from the pure green background), small round ears with pink insides, small dark bead eyes and a pink nose on a cream muzzle (face only in the side profile), a small two-leaf sage sprout growing from the top of the head, tiny pink-grey feet and a small curled fluffy tail.
Both figures must face image-LEFT exactly as in guide-extra.png. The two angles must clearly differ from the ref sheet: the LEFT figure is a true 90-degree side profile (only ONE eye visible, the far side of the face completely hidden), and the RIGHT figure is turned about 135 degrees, NOT a straight back view (its silhouette is asymmetric: the back of the head is offset toward image-LEFT and the far side of the body is foreshortened). Keep the steep top-down camera of guide-extra.png even though ref-little-a.jpg is closer to eye level. Lighting: key light from upper-left front, soft lavender fill from right, matching the guide shading. Strictly forbid: NO rim light, NO halo or glow extending beyond the silhouette, NO sparkles or particles, NO cast shadow on the floor, NO ground circle or ellipse line in the final image (omit the thin ground ellipses shown in guide-extra.png!), NO text, NO dividers, NO borders or frames. Both figures at the exact same scale, feet on one common horizontal baseline, wide empty space between them and wide margins from all edges. Background: flat uniform solid pure green #00FF00 everywhere. Generate ONE image, save it in the current folder as little-a-extra.png (or reply with the saved artifact file path and its pixel size), and stop.
```

Visual inspection:
- Left (side90): faces image-left in a clean profile. One dark eye, the cream muzzle and the pink nose tip are on the left edge; the near ear shows its pink inside and the far ear only peeks over the crown. The sprout is seen edge-on as one leaf on its stem. The curled tail rests on the ground at the lower right, and one pink paw shows under the body.
- Right (back34): turned away toward upper image-left. Only a sliver of the cream cheek shows at the left edge, so the face is hidden. Both ears are seen from behind, the sprout's two leaves open toward the camera, and the curled tail hangs at the lower right. Two paws show under the body.
- Camera: looks down less steeply than the guide, and the figures are framed much larger. Same tendency as the other extra sheets; `build_cards.py` normalises scale to the front cell.
- Identity matches `little-a.jpg`: the same sage-grey fur, cream muzzle and sprout. No rim light, no floor shadow or ellipse, uniform `#00FF00`. No flip needed.

Post-processing (`build_cards.py`):
- `EXTRA_ANCHOR_FRAC[("little-a", "side90")] = 0.44` and `[("little-a", "back34")] = 0.50`. In both views the curled tail reaches the bottom 5% rows (in back34 it hangs lower than the paws), so the default anchor sat 37 px (side90) and 17 px (back34) toward the tail. For this round body the anchor is now the ball's centre. In side90 that is also the visible paw (x 89 against paw 78–96 in the built cell), the same rule as the front view, where ball centre and paw centre coincide.
- Default key and 2 px despill. Edge pixels with green excess > 8: 0 in every cell. Opaque pixels with green excess > 20: 0 in both new cells (the existing columns have 487–1328 from the sage fur itself). One alpha component per cell.
- Build: `python build_cards.py little-a` → cols 5, cell 226x228, atlas 1130x228, `little-a.webp` 48,124 B (was 26,974 B as 3 columns, 1.78x). `SPRITES`: `"resident-villager-a": { file: "little-a", height: .565, aspect: .9912, cols: 5 }`.
