# Tors (v3 camera-matched turnaround)

- Date: 2026-12-06
- Tool: Antigravity `image-generator` (`gemini-4-neon-high`, 1 attempt)
- Reference files: `../guides/tors-guide.png`, `../../characters-v2/tors.jpg`
- Source artifact: `tors_turnaround_1796556704326.jpg` (`1376x768` JPEG)
- Status: **ACCEPTED** (1st try: exact 35° top-down perspective, left-facing 3/4 view, faceted teal-crystal shell with bronze gears & hanging bells, stone horns, bronze mallet, clean `#00FF00` background, no rim light or ground ellipses).

## 8-Direction Extra Views — `tors-extra.jpg` (2026-12-07, `agy` CLI `gemini-4-neon-high`, 3 calls, no 429)

- Output: `tors-extra.jpg` (1376x768 JPEG, native, unedited). Source artifact: `C:\Users\jake1\.gemini\antigravity-cli\brain\f1df16e1-162b-4f1b-994c-2bbc56ef3a78\tors_extra_1796648369287.jpg`.
- Calls: 1st (21:49) and 2nd (21:51) ended with `HTTP 503 UNAVAILABLE: No capacity available for model gemini-3.1-flash-image` and produced no image. After a 4-minute pause, the 3rd call (21:58) produced this sheet. No 429 or quota message. The per-sheet cap (1 call + 2 retries) is now used up.
- References staged in this folder for the run (deleted afterwards; plain copies): `guide-extra.png` = `../guides/tors-guide-extra.png`, `ref-tors.jpg` = `tors.jpg` (v3 sheet).
- Command: `agy -p "<PROMPT>" --model gemini-4-neon-high --settings '{"permissions":{"allow":["write_file(<worktree>/assets/source/concepts/characters-v3/tors)"]}}' --print-timeout 300s` (run from this folder).

Prompt:

```
IMPORTANT: call your image generation tool EXACTLY ONCE. Do not regenerate, do not retry, do not make variants, do not create helper or temporary images, and do not run shell commands. Read files only with your built-in file tools, not shell commands. Use TWO images in the current folder: guide-extra.png and ref-tors.jpg.
1) guide-extra.png is a grey clay proxy render and the STRICT reference for the camera angle (steep 35-degree top-down orthographic quarter-view, looking down onto the top of the head, the stone horns and the top of the shell, NOT eye-level), pose, silhouette proportions, relative scale, placement within the frame, common horizontal foot baseline and lighting (single key light from upper-left front, soft lavender fill from right). Paint directly onto its exact silhouettes, pixel positions and relative sizes. It holds TWO figures of the same upright tortoise: (1) LEFT = exact SIDE PROFILE view: head and beak facing straight to image-LEFT, the domed shell seen from the side on the right, a small bronze mallet held up in the near hand in front, a small bronze bell hanging under the shell rim; (2) RIGHT = REAR THREE-QUARTER view: the tortoise turned away from the camera toward the upper image-LEFT, so we see mostly the big faceted shell from behind, the back of the head with its two stone horns, and the legs, with the face hidden.
2) ref-tors.jpg is the approved front / three-quarter / back sheet of the same character and the reference for identity, colours, proportions and the 3D animated film material. Match its head size, horns, shell, mallet, bells and legs exactly; do NOT copy its camera angle.
Canon traits for Tors: sturdy upright tortoise with slate blue-grey scaly skin, two rough grey stone horn nubs on top of the head, sleepy half-lidded eyes and a small beak (face only in the side profile), tan plated belly shell, a big domed shell of faceted teal-green crystal framed by a bronze-brown rim with small gold stars, golden constellation lines across the crystal, ornate bronze clockwork gear medallions on the sides of the shell, small bronze bells hanging from the shell rim, and a small bronze mallet held in one hand.
Both figures must face image-LEFT exactly as in guide-extra.png. Lighting: key light from upper-left front, soft lavender fill from right, matching the guide shading. Strictly forbid: NO rim light, NO halo or glow extending beyond the silhouette, NO sparkles or particles, NO cast shadow on the floor, NO ground circle or ellipse line in the final image (omit the thin ground ellipses shown in guide-extra.png!), NO text, NO dividers, NO borders or frames. Keep the bells attached to the shell rim and the mallet attached to the hand, with no floating parts. Both figures at the exact same scale, feet on one common horizontal baseline, wide empty space between them and wide margins from all edges. Background: flat uniform solid pure green #00FF00 everywhere. Generate ONE image, save it in the current folder as tors-extra.png (or reply with the saved artifact file path and its pixel size), and stop.
```

Visual inspection:
- Both figures face image-RIGHT, the reverse of the guide (agy said so in its reply as well).
- Left (side90): head in profile with one eye and the snout, stone horn bumps, clockwork gear and bell on the shell side, mallet in the near hand. The body is turned slightly toward the camera (part of the plastron shows), so this is closer to a 70° view than a strict 90° profile. Still clearly more turned than the front34 column.
- Right (back34): close to a straight back view (about 160–165°). The head sits slightly off-centre above the shell and the mallet handle peeks out at one side. Both gears and both bells are visible.
- Camera: looks down less steeply than the 35° guide (the shell top shows only a little). Same tendency as the other extra sheets.
- Identity: grey-blue scaly skin, stone horn bumps, faceted teal crystal shell with brown stone rim, bronze gears with gold constellation lines, two brass bells, tan plastron, bronze mallet. Matches `tors.jpg`. No rim light, no floor shadow or ellipse, uniform `#00FF00`. The figures are framed larger than the guide; the build normalizes height against the base views.

Post-processing (`build_cards.py`):
- New `EXTRA_MIRROR = {"tors"}`: each figure is mirrored left-right inside its own band (`mirror_in_column`), so side90 and back34 face image-left like the other columns. Tors is nearly symmetric. Side effect: the mallet moves to the other hand in these two columns. The runtime already mirrors these views for the opposite directions, so the hand swap shows up either way.
- Not added to `FULL_DESPILL`, because the teal shell has natural green. The bells have no green fringe (4x zoom on magenta), and semi-transparent edge pixels with green excess > 8 number 0–3 per cell. No detached alpha islands.
- Build: `python build_cards.py tors` → cols 5, cell 248x317, atlas 1240x317, `tors.webp` 86,278 B (was 50,614 B as 3 columns, 1.70x). `SPRITES`: `"char-d": { file: "tors", height: .785, aspect: .7823, cols: 5 }`.
- Open defect: the back34 turn is weak (close to the back column), and side90 is slightly less than a full profile. This is a candidate for regeneration if the human wants a stronger rear three-quarter.

## 토르스 대화용 초상화 · 2026-12-16

- 기준은 `80f4eea`의 `client/public/assets/abraxas/portraits/tors.webp`다. Gemini Mac 앱의 이미지 만들기에서 2회 편집했다. 앱은 이미지 모델 버전을 표시하지 않았다.
- 1차에서 눈꼬리가 여전히 날카로워 2차로 눈을 둥글게 열었다. 걷기 원화와 아틀라스는 유지했다.
- 2차 2048×2048 PNG를 `cwebp -q 96 -sharp_yuv -m 6 -resize 768 768`로 변환해 `tors-portrait.webp`로 보관했다. `python ../build_portraits.py --no-preview tors`가 녹색 배경과 가장자리 색을 정리해 192×192 투명 WebP를 만든다.

### 첫 요청

> IMPORTANT: call your image generation tool EXACTLY ONCE. Edit only this attached square portrait of our original little tortoise spirit. Keep the same composition, head size, forward gaze, shoulders, rocky horns, scale pattern, shell, bronze hammer, soft painted 3D rendering and frontal upper-left key light. Change only the expression so it feels calm and unjudging: relax the angry inward slant of both top eyelids; open the round dark eyes modestly, level both brows and draw a very small, straight closed mouth with level corners. Neither a smile nor a frown. No human eyebrows, no blush. Substitute pure flat chroma green #00FF00 for all transparent background pixels. No green within the figure, no shadow behind it, no rim light, lettering, border or extra objects. Return one square image in the original tight crop, shoulders reaching the lower edge.

### 두 번째 요청

> IMPORTANT: call your image generation tool EXACTLY ONCE. Please edit the previous green-screen tortoise image again. The eyes are still very angry and diagonal. Replace both eyes with gentle, round, open, centered dark brown bead-like eyes with little white highlights, round like two circles, horizontal lower lids and ZERO slant. Remove the furrowed brow ridge completely. Barely visible flat straight mouth. The tortoise is quietly listening to a story. Keep the same age, horns, shell, body, hammer, colors, soft lighting, square composition and flat chroma green #00FF00 background unchanged.
