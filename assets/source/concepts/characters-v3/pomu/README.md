# Pomu (v3 camera-matched turnaround)

- Date: 2026-12-06
- Tool: Antigravity `image-generator` (`gemini-4-neon-high`, 1 attempt)
- Reference files: `../guides/pomu-guide.png`, `../../characters-v2/pomu.jpg`
- Source artifact: `pomu_turnaround_v3_1796556556428.jpg` (`1376x768` JPEG)
- Status: **ACCEPTED** (1st try: exact 35° top-down perspective, left-facing 3/4 view, creamy cloud-wool + amber hearth glow + crescent horns + dream-seed + subtle gold constellations, clean `#00FF00` background, no rim light or ground ellipses).

## 8-Direction Extra Views — `pomu-extra.jpg` (2026-12-07, `agy` CLI `gemini-4-neon-high`, 1 attempt, no 429)

- Output: `pomu-extra.jpg` (1376x768 JPEG, native, unedited). Source artifact: `C:\Users\jake1\.gemini\antigravity-cli\brain\3c6eab12-a0bf-4f6f-b889-e826665c29e8\pomu_extra_1796647282203.jpg`.
- References staged in this folder for the run (deleted afterwards; plain copies): `guide-extra.png` = `../guides/pomu-guide-extra.png`, `ref-pomu.jpg` = `pomu.jpg` (v3 sheet).
- Command: `agy -p "<PROMPT>" --model gemini-4-neon-high --settings '{"permissions":{"allow":["write_file(<worktree>/assets/source/concepts/characters-v3/pomu)"]}}' --print-timeout 300s` (run from this folder).

Prompt:

```
IMPORTANT: call your image generation tool EXACTLY ONCE. Do not regenerate, do not retry, do not make variants, do not create helper or temporary images, and do not run shell commands. Read files only with your built-in file tools, not shell commands. Use TWO images in the current folder: guide-extra.png and ref-pomu.jpg.
1) guide-extra.png is a grey clay proxy render and the STRICT reference for the camera angle (steep 35-degree top-down orthographic quarter-view, looking down onto the top of the woolly head and the back, NOT eye-level), pose, silhouette proportions, relative scale, placement within the frame, common horizontal foot baseline and lighting (single key light from upper-left front, soft lavender fill from right). Paint directly onto its exact silhouettes, pixel positions and relative sizes. It holds TWO figures of the same upright lamb: (1) LEFT = exact SIDE PROFILE view: face and muzzle pointing straight to image-LEFT, one crescent horn and one drooping ear on the near side, small arms holding the glowing seed in front of the chest on the left, round tail puff at the lower right; (2) RIGHT = REAR THREE-QUARTER view: the lamb turned away from the camera toward the upper image-LEFT, so we see mostly the back of the woolly head and body, the horns, the ears and the tail puff, with the face hidden.
2) ref-pomu.jpg is the approved front / three-quarter / back sheet of the same character and the reference for identity, colours, proportions and the soft 3D animated film cloud-wool material. Match its head size, wool clumps, horns, ears, feet and constellation marks exactly; do NOT copy its camera angle.
Canon traits for Pomu: small round upright lamb made of creamy cloud-like wool puffs, soft cream face with gentle dark eyes and a tiny pink nose (face only in the side profile), two glossy amber crescent-moon horns, soft drooping cream ears, small tan hooves, a round cream tail puff, delicate tiny golden stars and constellation lines scattered on the wool, and a small glowing golden-amber dream-seed sprout held in both hands at the chest (visible in the side profile, hidden in the rear view).
Both figures must face image-LEFT exactly as in guide-extra.png. Lighting: key light from upper-left front, soft lavender fill from right, matching the guide shading; the seed may glow softly inside the silhouette only. Strictly forbid: NO rim light, NO halo or glow extending beyond the silhouette, NO sparkles or particles floating in the air, NO cast shadow on the floor, NO ground circle or ellipse line in the final image (omit the thin ground ellipses shown in guide-extra.png!), NO text, NO dividers, NO borders or frames. Both figures at the exact same scale, feet on one common horizontal baseline, wide empty space between them and wide margins from all edges. Background: flat uniform solid pure green #00FF00 everywhere. Generate ONE image, save it in the current folder as pomu-extra.png (or reply with the saved artifact file path and its pixel size), and stop.
```

Visual inspection:
- Left (side90): clean profile facing image-left, near horn and ear, glowing seed held at the chest, tail puff at the lower right. Camera looks down a little less steeply than the guide (agy said it leaned toward `ref-pomu.jpg`), matching the existing v3 columns.
- Right (back34): face hidden, horns asymmetric, near ear on the left and tail puff off-centre, so it reads as a back view turned toward image-left. The turn is weaker than the guide's 135° (closer to ~155–160°); in the atlas it still differs from the straight back column, but the side90 → back34 step is larger than back34 → back. Candidate for a retry if image quota allows.
- Identity: cream cloud wool, amber crescent horns, drooping ears, tan hooves, tail puff, tiny gold stars and constellation lines, warm seed glow kept inside the silhouette. No rim light, no floor shadow or ellipse, uniform `#00FF00`. Both figures face image-left; no flip needed.
- Build: `python build_cards.py pomu` → cols 5, cell 284x313, atlas 1420x313, `pomu.webp` 65,356 B. No detached alpha islands. `SPRITES`: `"char-b": { file: "pomu", height: .775, aspect: .9073, cols: 5 }` (the profile's tail puff widens the cell).
