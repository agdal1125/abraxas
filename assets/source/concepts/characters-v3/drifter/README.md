# Drifter (v3 camera-matched turnaround)

- Date: 2026-12-06
- Tool: Antigravity `image-generator` (`gemini-4-neon-high`, 1 attempt)
- Reference files: `../guides/drifter-guide.png`, `../../characters-v2/drifter.jpg`
- Source artifact: `drifter_turnaround_v3_1796557260150.jpg` (`1376x768` JPEG)
- Status: **ACCEPTED** (1st try: exact 35° top-down perspective matching `drifter-guide.png`, left-facing 3/4 view, wandering snail spirit with oversized plum-burgundy constellation spiral shell, rolled map, star lanterns, clean `#00FF00` background, no rim light or ground ellipses).

## 8-Direction Extra Views — `drifter-extra.jpg` (2026-12-08, `agy` CLI `gemini-4-neon-high`, 1 attempt, no 503, no 429)

- Output: `drifter-extra.jpg` (1376x768 JPEG, native, unedited). Source artifact: `C:\Users\jake1\.gemini\antigravity-cli\brain\d1ed2907-9de0-49fe-a445-98eef12cf654\drifter_extra_1796667196484.jpg`.
- Call: 03:12 KST. `agy usage` before the call: Gemini five-hour 73%.
- References staged in this folder for the run (deleted afterwards; never committed):
  - `guide-extra.png` = `../guides/drifter-guide-extra.png`.
  - `ref-drifter.jpg` = a copy of `drifter.jpg` with its middle (three-quarter) figure painted `#00FF00` (`blank_ref_three_quarter.py`), leaving only the front and back views. On shore the model had copied the ref sheet's three-quarter view into the side profile twice; this avoids that.
- Command: `agy -p "<PROMPT>" --model gemini-4-neon-high --settings '{"permissions":{"allow":["write_file(<worktree>/assets/source/concepts/characters-v3/drifter)"]}}' --print-timeout 300s` (run from this folder).

Prompt:

```
IMPORTANT: call your image generation tool EXACTLY ONCE. Do not regenerate, do not retry, do not make variants, do not create helper or temporary images, and do not run shell commands. Read files only with your built-in file tools, not shell commands. Use TWO images in the current folder: guide-extra.png and ref-drifter.jpg.
1) guide-extra.png is a grey clay proxy render and the STRICT reference for the camera angle (steep 35-degree top-down orthographic quarter-view, looking down onto the eye stalks, the head and the top of the big shell, NOT eye-level), pose, silhouette proportions, relative scale, placement within the frame, common horizontal foot baseline and lighting (single key light from upper-left front, soft lavender fill from right). Paint directly onto its exact silhouettes, pixel positions and relative sizes. It holds TWO figures of the same upright snail: (1) LEFT = exact SIDE PROFILE view: face and eye stalks pointing straight to image-LEFT, the small upright body and legs on the left, the big round spiral shell carried on the back to the right with its spiral seen from the side, a small star lantern hanging low at the shell's front edge; (2) RIGHT = REAR THREE-QUARTER view: the snail turned away from the camera toward the upper image-LEFT, so we see mostly the big spiral shell from behind with its rolled map and trinkets, the two eye stalks rising behind it and a little of the legs, with the face hidden.
2) ref-drifter.jpg shows only two approved views of the same character, the FRONT view on the left and the BACK view on the right (the three-quarter view was removed on purpose; do not copy or invent it) and the reference for identity, colours, proportions and the soft 3D animated film material. Match its head size, eye stalks, shell, map, lanterns, trinkets and legs exactly; do NOT copy its camera angle.
Canon traits for Drifter: small upright wandering snail spirit with soft peach-tan skin, two eye stalks with round eyes on top, gentle sleepy eyes on the face (face only in the side profile), a small star pendant necklace, an oversized puffy plum-burgundy spiral shell with golden constellation lines and small gold stars, a rolled parchment map, a small blue pouch and bronze trinkets tied to the shell with cords, and small brass star lanterns with a warm glow hanging from the shell edge. Keep the lanterns, map and trinkets attached to the shell by their cords, with no floating parts.
Both figures must face image-LEFT exactly as in guide-extra.png. The two angles must clearly differ from the ref sheet: the LEFT figure is a true 90-degree side profile (only ONE eye visible, the far side of the face completely hidden), and the RIGHT figure is turned about 135 degrees, NOT a straight back view (its silhouette is asymmetric: the back of the head is offset toward image-LEFT and the far side of the body is foreshortened). Keep the steep top-down camera of guide-extra.png even though ref-drifter.jpg is closer to eye level. Lighting: key light from upper-left front, soft lavender fill from right, matching the guide shading; the lanterns may glow softly inside the silhouette only. Strictly forbid: NO rim light, NO halo or glow extending beyond the silhouette, NO sparkles or particles, NO cast shadow on the floor, NO ground circle or ellipse line in the final image (omit the thin ground ellipses shown in guide-extra.png!), NO text, NO dividers, NO borders or frames. Both figures at the exact same scale, feet on one common horizontal baseline, wide empty space between them and wide margins from all edges. Background: flat uniform solid pure green #00FF00 everywhere. Generate ONE image, save it in the current folder as drifter-extra.png (or reply with the saved artifact file path and its pixel size), and stop.
```

Visual inspection:
- Left (side90): faces image-left, close to a profile; agy noted a hair of the far eye edge. The eye stalks, the sleepy near eye, the star necklace and the upright body are in front. The big plum shell is on the back with the rolled map, blue pouch, bronze trinkets and a glowing star lantern on cords. The snail foot extends to the lower right.
- Right (back34): turned away toward upper image-left. Only the backs of the eye stalks show, so the face is hidden. The shell spiral with gold constellations faces the camera; the map, pouch and lanterns hang at its edges, and the snail foot extends to the lower right.
- Camera: looks down less steeply than the guide, and the figures are framed larger (agy noted both). Same tendency as the other extra sheets.
- Identity matches `drifter.jpg`. No rim light, no floor shadow or ellipse, uniform `#00FF00`. The lantern glow stays inside the silhouette, and every prop hangs from its cord. No flip needed.

Post-processing (`build_cards.py`):
- `EXTRA_ANCHOR_FRAC[("drifter", "back34")] = 0.28`. The snail foot comes down into the bottom 5% rows, so the default anchor sat 24 px toward it. The anchor is now the centre of the two feet. The side90 anchor was already on the feet.
- Default key and 2 px despill. Opaque pixels with green excess > 8: 9–53 per cell, which is the teal pouch and the trinkets (none above 20). Edge pixels: 0–5. No detached alpha islands.
- Build: `python build_cards.py drifter` → cols 5, cell 328x289, atlas 1640x289, `drifter.webp` 78,942 B (was 47,146 B as 3 columns, 1.67x). The cell is wide because the shell extends far behind the feet in the side view. `SPRITES`: `"resident-merchant": { file: "drifter", height: .716, aspect: 1.1349, cols: 5 }`.
