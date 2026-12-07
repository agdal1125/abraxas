# Little Sprite B (v3 camera-matched turnaround)

- Date: 2026-12-06
- Tool: Antigravity `image-generator` (`gemini-4-neon-high`, 1 attempt)
- Reference files: `../guides/little-b-guide.png`, `../../characters-v2/little-b.jpg`
- Source artifact: `little_b_turnaround_1796557403627.jpg` (`1376x768` JPEG)
- Status: **ACCEPTED** (1st try: exact 35° top-down perspective matching `little-b-guide.png`, left-facing 3/4 view, pale sky-blue frosted-water-gel jellyfish spirit with two ear-fins and short tentacles, zero green bleed-through, clean `#00FF00` background, no rim light or ground ellipses).

## 8-Direction Extra Views — `little-b-extra.jpg` (2026-12-08, `agy` CLI `gemini-4-neon-high`, 1 image attempt, 1 × 503, no 429)

- Output: `little-b-extra.jpg` (1376x768 JPEG, native, unedited). Source artifact: `C:\Users\jake1\.gemini\antigravity-cli\brain\57bba62c-0eed-4800-ad59-e2f0227ab081\little_b_extra_1796668598520.jpg`.
- Call log (`agy usage` Gemini five-hour before each call):
  - 03:19 KST (71%): `transport error (Unavailable, HTTP 503): No capacity available for model gemini-3.1-flash-image`. No image; agy did not retry.
  - 03:35 KST (70%), after a 15-minute wait: image produced and accepted.
- References staged in this folder for the run (deleted afterwards; never committed):
  - `guide-extra.png` = `../guides/little-b-guide-extra.png`.
  - `ref-little-b.jpg` = a copy of `little-b.jpg` with its middle (three-quarter) figure painted `#00FF00` (`blank_ref_three_quarter.py`), leaving only the front and back views, as for drifter.
- Command: `agy -p "<PROMPT>" --model gemini-4-neon-high --settings '{"permissions":{"allow":["write_file(<worktree>/assets/source/concepts/characters-v3/little-b)"]}}' --print-timeout 300s` (run from this folder).

Prompt (same for both calls):

```
IMPORTANT: call your image generation tool EXACTLY ONCE. Do not regenerate, do not retry, do not make variants, do not create helper or temporary images, and do not run shell commands. Read files only with your built-in file tools, not shell commands. Use TWO images in the current folder: guide-extra.png and ref-little-b.jpg.
1) guide-extra.png is a grey clay proxy render and the STRICT reference for the camera angle (steep 35-degree top-down orthographic quarter-view, looking down onto the top of the round head, NOT eye-level), pose, silhouette proportions, relative scale, placement within the frame, common horizontal baseline at the tentacle tips, and lighting (single key light from upper-left front, soft lavender fill from right). Paint directly onto its exact silhouettes, pixel positions and relative sizes. It holds TWO figures of the same little jelly spirit: (1) LEFT = exact SIDE PROFILE view: the round head with its two dot eyes at the far left edge facing straight to image-LEFT, one small ear-fin on top and one on the near side, the short tentacles fanning down below; (2) RIGHT = REAR THREE-QUARTER view: the jelly turned away from the camera toward the upper image-LEFT, so we see the round back of the head, both ear-fins and the tentacles, with the face hidden.
2) ref-little-b.jpg shows only two approved views of the same character, the FRONT view on the left and the BACK view on the right (the three-quarter view was removed on purpose; do not copy or invent it) and the reference for identity, colours, proportions and the soft 3D animated film frosted water-gel material. Match its head size, ear-fins, tentacle count and length exactly; do NOT copy its camera angle.
Canon traits for Little Sprite B: tiny jellyfish-like water spirit made of pale sky-blue frosted water gel with a soft inner glow, a big round head with two small rounded ear-fins, two small dark bead eyes and faint pink blush (face only in the side profile), and a short skirt of about six to eight rounded tentacles with slightly darker blue tips. No green tint anywhere inside the gel.
Both figures must face image-LEFT exactly as in guide-extra.png. The two angles must clearly differ from the ref sheet: the LEFT figure is a true 90-degree side profile (only ONE eye visible, the far side of the face completely hidden), and the RIGHT figure is turned about 135 degrees, NOT a straight back view (its silhouette is asymmetric: the back of the head is offset toward image-LEFT and the far side of the body is foreshortened). Keep the steep top-down camera of guide-extra.png even though ref-little-b.jpg is closer to eye level. Lighting: key light from upper-left front, soft lavender fill from right, matching the guide shading. Strictly forbid: NO rim light, NO halo or glow extending beyond the silhouette, NO sparkles, bubbles or particles, NO cast shadow on the floor, NO ground circle or ellipse line in the final image (omit the thin ground ellipses shown in guide-extra.png!), NO text, NO dividers, NO borders or frames. Both figures at the exact same scale, tentacle tips on one common horizontal baseline, wide empty space between them and wide margins from all edges. Background: flat uniform solid pure green #00FF00 everywhere. Generate ONE image, save it in the current folder as little-b-extra.png (or reply with the saved artifact file path and its pixel size), and stop.
```

Visual inspection:
- Left (side90): faces image-left, close to a profile. The near eye and the pink blush sit at the left edge of the head; the far eye shows only as a sliver past the outline (agy noted this too). Both ear-fins line up near the head's vertical centre line: the far one on the crown, the near one lower on the dome facing the camera. Relative to the head's centre and radius, the near eye is at −0.84 and the fins at −0.07 / +0.15, against −0.63 and ±0.35 in the three-quarter view of `little-b.jpg`, so this is clearly more turned than the front three-quarter. About 80°, not a full 90°.
- Right (back34): turned away toward upper image-left. Face hidden. Its silhouette is asymmetric: one fin on the crown at the right and one lower on the left, one tentacle reaching out on each side.
- Camera: looks down less steeply than the guide, and the figures are framed much larger. Same tendency as the other extra sheets; `build_cards.py` normalises scale to the front cell.
- Identity matches `little-b.jpg`: pale sky-blue frosted gel, two ear-fins, darker tentacle tips, the same tentacle count and length. No green tint inside the gel, no rim light, no glow beyond the silhouette, no floor shadow or ellipse, uniform `#00FF00`. No flip needed.

Post-processing (`build_cards.py`):
- Default anchor. The tentacles fan evenly, so no tail pull. The side90 anchor is under the head centre (84 vs. 85). The back34 anchor is 10 px right of the head centre, mirroring the existing front34 cell (8 px), so turning between the two three-quarter views keeps the head offset symmetric.
- Default key and 2 px despill. Opaque pixels with green excess > 8: 0 in both new cells. Edge pixels: 0. One alpha component per cell.
- Build: `python build_cards.py little-b` → cols 5, cell 168x249, atlas 840x249, `little-b.webp` 40,584 B (was 24,978 B as 3 columns, 1.62x). `SPRITES`: `"resident-villager-b": { file: "little-b", height: .617, aspect: .6747, cols: 5 }`.
