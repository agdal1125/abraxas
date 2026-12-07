# Garland (v3 camera-matched turnaround)

- Date: 2026-12-06
- Tool: Antigravity `image-generator` (`gemini-4-neon-high`, 1 image generated after 1 transient 503)
- Reference files: `../guides/garland-guide.png`, `../../characters-v2/garland.jpg`
- Source artifact: `garland_turnaround_v3_1796556887599.jpg` (`1376x768` JPEG)
- Status: **ACCEPTED** (olive-moss mouse spirit with leaf ears, back constellation veins, sprout, star-garland sash, wooden ladder, left-facing 3/4 view, clean `#00FF00` background distinct from olive fur, no rim light or ground ellipses).

## 8-Direction Extra Views — `garland-extra.jpg` (2026-12-07, `agy` CLI `gemini-4-neon-high`, 3 calls, no 429)

- Output: `garland-extra.jpg` (1376x768 JPEG, native, unedited). Source artifact: `C:\Users\jake1\.gemini\antigravity-cli\brain\65efdb9b-45c8-4411-b4f6-4124b29c7b5e\garland_extra_1796649665314.jpg`.
- Calls: the 1st (22:07) and 2nd (22:12, after a 3-minute pause) ended with `HTTP 503 UNAVAILABLE: No capacity available for model gemini-3.1-flash-image` and produced no image. The 3rd (22:19, after a 6-minute pause) produced this sheet. No 429 or quota message. The per-sheet cap (1 call + 2 retries) is used up.
- References staged in this folder for the run (deleted afterwards; plain copies): `guide-extra.png` = `../guides/garland-guide-extra.png`, `ref-garland.jpg` = `garland.jpg` (v3 sheet).
- Command: `agy -p "<PROMPT>" --model gemini-4-neon-high --settings '{"permissions":{"allow":["write_file(<worktree>/assets/source/concepts/characters-v3/garland)"]}}' --print-timeout 300s` (run from this folder).

Prompt:

```
IMPORTANT: call your image generation tool EXACTLY ONCE. Do not regenerate, do not retry, do not make variants, do not create helper or temporary images, and do not run shell commands. Read files only with your built-in file tools, not shell commands. Use TWO images in the current folder: guide-extra.png and ref-garland.jpg.
1) guide-extra.png is a grey clay proxy render and the STRICT reference for the camera angle (steep 35-degree top-down orthographic quarter-view, looking down onto the top of the head, the big ears and the shoulders, NOT eye-level), pose, silhouette proportions, relative scale, placement within the frame, common horizontal foot baseline and lighting (single key light from upper-left front, soft lavender fill from right). Paint directly onto its exact silhouettes, pixel positions and relative sizes. It holds TWO figures of the same upright mouse: (1) LEFT = exact SIDE PROFILE view: face and pointed snout facing straight to image-LEFT, the near big round ear seen edge-on above the head, the small wooden ladder carried upright on the back behind the shoulders, the long thin tail curling on the ground at the right; (2) RIGHT = REAR THREE-QUARTER view: the mouse turned away from the camera toward the upper image-LEFT, so we see the back of the head, the backs of both big leaf-like ears, the sprout on top, the wooden ladder strapped on the back and the tail, with the face hidden.
2) ref-garland.jpg is the approved front / three-quarter / back sheet of the same character and the reference for identity, colours, proportions and the soft 3D animated film moss-fur material. Match its head size, ears, sprout, star garland, ladder, feet and tail exactly; do NOT copy its camera angle.
Canon traits for Garland: chubby upright mouse spirit with muted olive-moss green fur (a soft earthy olive, clearly different from the pure green background), big round ears with peach-pink insides whose backs look like green leaves with golden constellation veins, a tiny two-leaf sprout on top of the head, big brown eyes and a small pink nose (face only in the side profile), a string of small pale-yellow star lights draped across the chest and shoulders like a sash, a small brown wooden ladder carried on the back with clear empty gaps between its rungs, small pink hands and feet, and a long thin pinkish-tan tail. Keep the ladder rungs, side rails and star garland attached and continuous, with no floating pieces.
Both figures must face image-LEFT exactly as in guide-extra.png. Lighting: key light from upper-left front, soft lavender fill from right, matching the guide shading. Strictly forbid: NO rim light, NO halo or glow extending beyond the silhouette, NO sparkles or particles, NO cast shadow on the floor, NO ground circle or ellipse line in the final image (omit the thin ground ellipses shown in guide-extra.png!), NO text, NO dividers, NO borders or frames. Both figures at the exact same scale, feet on one common horizontal baseline, wide empty space between them and wide margins from all edges, ears and tail fully inside the frame. Background: flat uniform solid pure green #00FF00 everywhere. Generate ONE image, save it in the current folder as garland-extra.png (or reply with the saved artifact file path and its pixel size), and stop.
```

Visual inspection:
- agy's reply said the result followed the eye-level camera and framing of `ref-garland.jpg` more than the guide. Visual inspection confirms this.
- Left (side90): faces image-left with one eye, the snout, the near ear with its sprout, the far ear's pink inside, the star garland on the chest and the ladder on the back. This is about the same angle as the existing front34 column (roughly 60°), not a 90° profile.
- Right (back34): a straight, symmetric back view (about 180°), with no three-quarter turn. Leaf ears with gold constellation veins, sprout, ladder and tail are all present.
- Identity: olive-moss fur clearly distinct from `#00FF00`, peach ear insides, leaf-backed ears, star garland, wooden ladder with open gaps between the rungs, pink-tan tail. Matches `garland.jpg`. No rim light, no floor shadow or ellipse, uniform `#00FF00`. No flip needed.

Post-processing (`build_cards.py`):
- Default key and 2 px despill. Not in `FULL_DESPILL`, because the fur is naturally green. The gaps between ladder rungs key fully to transparent (4x zoom on magenta), and the rails and rungs carry no green fringe. Semi-transparent edge pixels with green excess > 8: 0–2 per cell. One 1-pixel speck at alpha 11 in the back34 cell; it cannot be seen.
- Build: `python build_cards.py garland` → cols 5, cell 228x277, atlas 1140x277, `garland.webp` 80,480 B (was 48,572 B as 3 columns, 1.66x). `SPRITES`: `"resident-stage": { file: "garland", height: .686, aspect: .8231, cols: 5 }`.
- Open defects:
  - The side90 cell nearly duplicates front34, and the back34 cell nearly duplicates back, so garland turns in 3 visible steps rather than 5.
  - The side90 fur reads slightly lighter and more yellow than front34.
  - This sheet is the first candidate for regeneration.
