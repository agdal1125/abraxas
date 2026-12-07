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

## 8-Direction Extra Views — regeneration attempt r2 (2026-12-08, `agy` CLI `gemini-4-neon-high`, 1 call, no 503, no 429) — not adopted

- Goal: fix the open defects above, where side90 copied front34 and back34 copied back. The rule set for this one-time retry was to replace `garland-extra.jpg` only if the new sheet has side90 ≠ front34 **and** back34 ≠ back.
- Call: 03:39 KST. `agy usage` before the call: Gemini five-hour 69%. One image, no 503, no 429.
- Source artifact (kept outside the repo, not committed): `C:\Users\jake1\.gemini\antigravity-cli\brain\8e64ba00-8d45-4433-ab91-b500297003cb\garland_extra_1796668815178.jpg` (1376x768 JPEG).
- References staged in this folder for the run (deleted afterwards; never committed):
  - `guide-extra.png` = `../guides/garland-guide-extra.png`.
  - `ref-garland.jpg` = a copy of `garland.jpg` with its middle (three-quarter) figure painted `#00FF00` (`blank_ref_three_quarter.py`), leaving only the front and back views. This is the same technique that fixed the shore side profile.
- Command: `agy -p "<PROMPT>" --model gemini-4-neon-high --settings '{"permissions":{"allow":["write_file(<worktree>/assets/source/concepts/characters-v3/garland)"]}}' --print-timeout 300s` (run from this folder).

Prompt (adds the strict angle sentence to the r1 prompt above):

```
IMPORTANT: call your image generation tool EXACTLY ONCE. Do not regenerate, do not retry, do not make variants, do not create helper or temporary images, and do not run shell commands. Read files only with your built-in file tools, not shell commands. Use TWO images in the current folder: guide-extra.png and ref-garland.jpg.
1) guide-extra.png is a grey clay proxy render and the STRICT reference for the camera angle (steep 35-degree top-down orthographic quarter-view, looking down onto the top of the head, the big ears and the shoulders, NOT eye-level), pose, silhouette proportions, relative scale, placement within the frame, common horizontal foot baseline and lighting (single key light from upper-left front, soft lavender fill from right). Paint directly onto its exact silhouettes, pixel positions and relative sizes. It holds TWO figures of the same upright mouse: (1) LEFT = exact SIDE PROFILE view: face and pointed snout facing straight to image-LEFT, the near big round ear seen edge-on above the head, the small wooden ladder carried upright on the back behind the shoulders, the long thin tail curling on the ground at the right; (2) RIGHT = REAR THREE-QUARTER view: the mouse turned away from the camera toward the upper image-LEFT, so we see the back of the head, the backs of both big leaf-like ears, the sprout on top, the wooden ladder strapped on the back and the tail, with the face hidden.
2) ref-garland.jpg shows only two approved views of the same character, the FRONT view on the left and the BACK view on the right (the three-quarter view was removed on purpose; do not copy or invent it) and the reference for identity, colours, proportions and the soft 3D animated film moss-fur material. Match its head size, ears, sprout, star garland, ladder, feet and tail exactly; do NOT copy its camera angle.
Canon traits for Garland: chubby upright mouse spirit with muted olive-moss green fur (a soft earthy olive, clearly different from the pure green background), big round ears with peach-pink insides whose backs look like green leaves with golden constellation veins, a tiny two-leaf sprout on top of the head, big brown eyes and a small pink nose (face only in the side profile), a string of small pale-yellow star lights draped across the chest and shoulders like a sash, a small brown wooden ladder carried on the back with clear empty gaps between its rungs, small pink hands and feet, and a long thin pinkish-tan tail. Keep the ladder rungs, side rails and star garland attached and continuous, with no floating pieces.
Both figures must face image-LEFT exactly as in guide-extra.png. The previous attempt failed because it copied the angles of ref-garland.jpg; this time the two angles must clearly differ from every view in ref-garland.jpg. LEFT figure = an exact 90-degree SIDE PROFILE: the snout points straight to image-LEFT, only ONE eye is visible, the far side of the face and the far ear are completely hidden behind the head, the near ear is seen almost edge-on, and the ladder on the back is seen edge-on as a narrow vertical shape behind the shoulders. RIGHT figure = a REAR THREE-QUARTER view turned about 135 degrees toward the upper image-LEFT, NOT a straight back view: its silhouette is asymmetric, the head and the near (left) ear are offset toward image-LEFT, the far ear is partly hidden behind the head, the ladder is seen at an angle with its rungs foreshortened, and the far side of the body is foreshortened. Keep the steep top-down camera of guide-extra.png (we look down onto the top of the head and the shoulders) even though ref-garland.jpg is closer to eye level. Lighting: key light from upper-left front, soft lavender fill from right, matching the guide shading. Strictly forbid: NO rim light, NO halo or glow extending beyond the silhouette, NO sparkles or particles, NO cast shadow on the floor, NO ground circle or ellipse line in the final image (omit the thin ground ellipses shown in guide-extra.png!), NO text, NO dividers, NO borders or frames. Both figures at the exact same scale, feet on one common horizontal baseline, wide empty space between them and wide margins from all edges, ears and tail fully inside the frame. Background: flat uniform solid pure green #00FF00 everywhere. Generate ONE image, save it in the current folder as garland-extra.png (or reply with the saved artifact file path and its pixel size), and stop.
```

Result:
- Left (side90): fixed. A real profile. The snout points straight to image-left and only one eye shows. The ladder on the back is seen edge-on as a narrow rail, and the body is narrower than in front34. The near ear still shows its peach inside rather than being edge-on.
- Right (back34): not fixed. Still a nearly symmetric straight back view: both leaf ears, the ladder and the tail are centred, with no three-quarter turn. agy's reply said so too.
- Camera: closer to eye level than the guide, and framed larger, as before.
- Identity, light and background are fine: olive-moss fur, leaf ears with gold veins, star garland, open ladder rungs, pink-tan tail. No rim light, no shadow or ellipse, uniform `#00FF00`.
- Silhouette overlap (IoU of alpha > 0.4 between atlas cells, from a temporary build):

  | Sheet | side90 vs front34 | back34 vs back |
  | --- | --- | --- |
  | r1 (committed) | 0.95 | 0.89 |
  | r2 (this attempt) | 0.45 | 0.87 |

- Decision: not adopted. r2 meets side90 ≠ front34 but not back34 ≠ back, so `garland-extra.jpg` (r1) and `garland.webp` (80,480 B) stay unchanged. The temporary r2 build was 76,946 B with `aspect: .8303`. The side90 anchor would then need an `EXTRA_ANCHOR_FRAC` override, because the tail lies at the lower right.
- Options for a person to choose: (a) keep r1; (b) adopt r2 as is, which gives a correct side90 while back34 stays a near duplicate of back; (c) build a composite sheet from the r2 left figure and the r1 right figure, which edits a native output; (d) another generation for back34 only.
- Remaining anchor issue (both r1 and r2): in back34 and in the main-sheet back cell, the tail curls on the ground to the lower left and pulls the anchor about 14 px left of the feet and ladder centre (anchor x 114 vs. about 128 in the built cell). The two cells are pulled by the same amount, so the jump happens only when turning between side90 and back34: about 3.5 CSS px at the in-game height of about 70 px. `EXTRA_ANCHOR_FRAC` covers only extra views, so this fix would also need a main-sheet anchor override. It was left alone.
