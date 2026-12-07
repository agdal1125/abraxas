# Archive (v3 camera-matched turnaround)

- Date: 2026-12-06
- Tool: Antigravity `image-generator` (`gemini-4-neon-high`, 1 attempt)
- Reference files: `../guides/archive-guide.png`, `../../characters-v2/archive.jpg`
- Source artifact: `archive_turnaround_v3_1796557036493.jpg` (`1376x768` JPEG)
- Status: **ACCEPTED** (1st try: exact 35° top-down perspective, left-facing 3/4 view, starry indigo flying squirrel with twig horns, gliding cape-membrane, glowing star record-stone, clean `#00FF00` background, no rim light or ground ellipses).

## Dark-Ground Contrast Observation (2026-12-07, observation only, no art change)

- Method: WCAG relative luminance of opaque atlas pixels (alpha > 102) in `client/public/assets/abraxas/sprites/archive.webp` (3 columns), compared with the moonlit moss ground range `#4A5D70` (Y 0.105) to `#687A92` (Y 0.189).
- Archive: Y p25 0.044, median 0.069, p75 0.128. Median contrast 1.30:1 against dark moss and 2.01:1 against light moss.
- For comparison: anvil 1.14 / 1.36, tors 1.01 / 1.54, selen 1.75 / 2.71, player 2.79 / 1.80.
- Reading: the deep indigo body sits close to the dark moss in value, so the silhouette relies on the runtime rim light (`figure-light.ts`) and the `BlobShadows` contact shadow, not on the card's own value. Not yet checked in the 740x360 and 844x390 game views. The 8-direction extra sheet for archive was not generated this round (agy quota 429).

## 8-Direction Extra Views — pending (2026-12-07)

- Not generated: the C1 track stopped at hearth after `HTTP 429` (quota reset expected around 2026-12-08 02:10 KST). No agy call was made for archive.
- Run recipe: stage `guide-extra.png` = `../guides/archive-guide-extra.png` and `ref-archive.jpg` = `archive.jpg` in this folder, run the prompt below once with `agy -p "<PROMPT>" --model gemini-4-neon-high --settings '{"permissions":{"allow":["write_file(<this folder>)"]}}' --print-timeout 300s` from this folder, copy the brain JPEG here as `archive-extra.jpg`, delete the staged copies, then `python ../build_cards.py archive`.
- The atlas stays at 3 columns until then: `"resident-books": { file: "archive", height: .723, aspect: .7260 }`.

Prepared prompt:

```
IMPORTANT: call your image generation tool EXACTLY ONCE. Do not regenerate, do not retry, do not make variants, do not create helper or temporary images, and do not run shell commands. Read files only with your built-in file tools, not shell commands. Use TWO images in the current folder: guide-extra.png and ref-archive.jpg.
1) guide-extra.png is a grey clay proxy render and the STRICT reference for the camera angle (steep 35-degree top-down orthographic quarter-view, looking down onto the top of the head, the twig horns and the shoulders, NOT eye-level), pose, silhouette proportions, relative scale, placement within the frame, common horizontal foot baseline and lighting (single key light from upper-left front, soft lavender fill from right). Paint directly onto its exact silhouettes, pixel positions and relative sizes. It holds TWO figures of the same upright flying squirrel: (1) LEFT = exact SIDE PROFILE view: face and nose pointing straight to image-LEFT, the glowing record-stone held out in front in both hands on the left, the gliding membrane hanging like a cape along the near side, the big round fluffy tail at the lower right; (2) RIGHT = REAR THREE-QUARTER view: the squirrel turned away from the camera toward the upper image-LEFT, so we see the back of the head with the twig horns and round ears, the starry cape membrane spread behind and the big round tail, with the face and the stone hidden.
2) ref-archive.jpg is the approved front / three-quarter / back sheet of the same character and the reference for identity, colours, proportions and the soft 3D animated film fur material. Match its head size, twig horns, ears, cape membrane, record-stone, feet and tail exactly; do NOT copy its camera angle.
Canon traits for Archive: small upright flying squirrel spirit with deep indigo-blue fur sprinkled with tiny white star specks, a pale lavender-grey face mask and belly, big dark eyes and a small pink nose (face only in the side profile), two small brown twig-branch horns on top of the head, round ears with warm amber insides, a wide gliding membrane like a starry indigo cape with golden constellation lines and a warm amber underside, a big round fluffy indigo tail, and a faceted pale-lavender crystal record-stone with glowing golden stars held in both hands.
Both figures must face image-LEFT exactly as in guide-extra.png. The two angles must clearly differ from the ref sheet: the LEFT figure is a true 90-degree side profile (only ONE eye visible, the far side of the face completely hidden), and the RIGHT figure is turned about 135 degrees, NOT a straight back view (its silhouette is asymmetric: the back of the head is offset toward image-LEFT and the far side of the body is foreshortened). Keep the steep top-down camera of guide-extra.png even though ref-archive.jpg is closer to eye level. Lighting: key light from upper-left front, soft lavender fill from right, matching the guide shading; keep the figure readable with clear light and shadow, the stone may glow softly inside the silhouette only. Strictly forbid: NO rim light, NO halo or glow extending beyond the silhouette, NO sparkles or particles floating in the air, NO cast shadow on the floor, NO ground circle or ellipse line in the final image (omit the thin ground ellipses shown in guide-extra.png!), NO text, NO dividers, NO borders or frames. Both figures at the exact same scale, feet on one common horizontal baseline, wide empty space between them and wide margins from all edges, twig horns fully inside the frame. Background: flat uniform solid pure green #00FF00 everywhere. Generate ONE image, save it in the current folder as archive-extra.png (or reply with the saved artifact file path and its pixel size), and stop.
```
