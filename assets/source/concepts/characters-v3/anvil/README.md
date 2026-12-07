# Anvil (v3 camera-matched turnaround)

- Date: 2026-12-06
- Tool: Antigravity `image-generator` (`gemini-4-neon-high`, 1 attempt)
- Reference files: `../guides/anvil-guide.png`, `../../characters-v2/anvil.jpg`
- Source artifact: `anvil_1796557106179.jpg` (`1376x768` JPEG)
- Status: **ACCEPTED** (1st try: exact 35° top-down perspective matching `anvil-guide.png`, left-facing 3/4 view, armored ore-scale pangolin with warm orange ember cracks, stone ears, wooden tongs, clean `#00FF00` background, no rim light or ground ellipses).

## Dark-Ground Contrast Observation (2026-12-07, observation only, no art change)

- Method: WCAG relative luminance of opaque atlas pixels (alpha > 102) in `client/public/assets/abraxas/sprites/anvil.webp` (3 columns), compared with the moonlit moss ground range `#4A5D70` (Y 0.105) to `#687A92` (Y 0.189).
- Anvil: Y p25 0.062, median 0.126, p75 0.225. Median contrast 1.14:1 against dark moss and 1.36:1 against light moss, the lowest of the characters measured.
- For comparison: archive 1.30 / 2.01, tors 1.01 / 1.54, selen 1.75 / 2.71, player 2.79 / 1.80.
- Reading: the grey scale armour and the tan body are both mid-dark values close to the moss. The glowing orange seams give the only strong local contrast, and they read mainly on the back. The silhouette relies on the runtime rim light (`figure-light.ts`) and the `BlobShadows` contact shadow. Not yet checked in the 740x360 and 844x390 game views. The 8-direction extra sheet for anvil was not generated this round (agy quota 429).

## 8-Direction Extra Views — pending (2026-12-07)

- Not generated: the C1 track stopped at hearth after `HTTP 429` (quota reset expected around 2026-12-08 02:10 KST). No agy call was made for anvil.
- Run recipe: stage `guide-extra.png` = `../guides/anvil-guide-extra.png` and `ref-anvil.jpg` = `anvil.jpg` in this folder, run the prompt below once with `agy -p "<PROMPT>" --model gemini-4-neon-high --settings '{"permissions":{"allow":["write_file(<this folder>)"]}}' --print-timeout 300s` from this folder, copy the brain JPEG here as `anvil-extra.jpg`, delete the staged copies, then `python ../build_cards.py anvil`.
- The atlas stays at 3 columns until then: `"resident-workshop": { file: "anvil", height: .683, aspect: .7536 }`.

Prepared prompt:

```
IMPORTANT: call your image generation tool EXACTLY ONCE. Do not regenerate, do not retry, do not make variants, do not create helper or temporary images, and do not run shell commands. Read files only with your built-in file tools, not shell commands. Use TWO images in the current folder: guide-extra.png and ref-anvil.jpg.
1) guide-extra.png is a grey clay proxy render and the STRICT reference for the camera angle (steep 35-degree top-down orthographic quarter-view, looking down onto the top of the head and the scaly back, NOT eye-level), pose, silhouette proportions, relative scale, placement within the frame, common horizontal foot baseline and lighting (single key light from upper-left front, soft lavender fill from right). Paint directly onto its exact silhouettes, pixel positions and relative sizes. It holds TWO figures of the same upright pangolin: (1) LEFT = exact SIDE PROFILE view: face and snout pointing straight to image-LEFT, the small wooden tongs held out in front in the near hand, the armoured scale mantle covering the head top and back on the right, the scaly tail reaching down to the ground at the lower right; (2) RIGHT = REAR THREE-QUARTER view: the pangolin turned away from the camera toward the upper image-LEFT, so we see mostly the overlapping grey ore-scales covering the back and the tail, the small round stone ears and the legs, with the face hidden.
2) ref-anvil.jpg is the approved front / three-quarter / back sheet of the same character and the reference for identity, colours, proportions and the 3D animated film material. Match its head size, scales, ears, tongs, claws and tail exactly; do NOT copy its camera angle.
Canon traits for Anvil: sturdy upright pangolin spirit with warm tan-brown fur on the face, belly, arms and legs, gentle amber eyes and a small dark nose (face only in the side profile), small round grey stone ears, a mantle of large overlapping slate-grey ore scales over the head top, back and tail with thin warm orange ember glow in the cracks between scales, small dark claws, and a pair of simple dark-wood smithing tongs held in the hands. Keep the slate-grey scales clearly lit on the side facing the upper-left key light, with visible light and shadow planes, so the dark scales stay readable.
Both figures must face image-LEFT exactly as in guide-extra.png. The two angles must clearly differ from the ref sheet: the LEFT figure is a true 90-degree side profile (only ONE eye visible, the far side of the face completely hidden), and the RIGHT figure is turned about 135 degrees, NOT a straight back view (its silhouette is asymmetric: the back of the head is offset toward image-LEFT and the far side of the body is foreshortened). Keep the steep top-down camera of guide-extra.png even though ref-anvil.jpg is closer to eye level. Lighting: key light from upper-left front, soft lavender fill from right, matching the guide shading; the ember cracks glow only inside the silhouette. Strictly forbid: NO rim light, NO halo or glow extending beyond the silhouette, NO sparkles or particles, NO cast shadow on the floor, NO ground circle or ellipse line in the final image (omit the thin ground ellipses shown in guide-extra.png!), NO text, NO dividers, NO borders or frames. Both figures at the exact same scale, feet on one common horizontal baseline, wide empty space between them and wide margins from all edges. Background: flat uniform solid pure green #00FF00 everywhere. Generate ONE image, save it in the current folder as anvil-extra.png (or reply with the saved artifact file path and its pixel size), and stop.
```
