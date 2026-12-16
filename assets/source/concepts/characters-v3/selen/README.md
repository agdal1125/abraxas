# Selen (v3 camera-matched turnaround)

- Date: 2026-12-06
- Tool: Antigravity `image-generator` (`gemini-4-neon-high`, 1 attempt)
- Reference files: `../guides/selen-guide.png`, `../../characters-v2/selen.jpg`
- Source artifact: `selen_turnaround_v3_1796556626945.jpg` (`1376x768` JPEG)
- Status: **ACCEPTED** (1st try: exact 35° top-down perspective, left-facing 3/4 view, astronomer fox deity with long ears, silver crescent, golden monocle, starry galaxy tail, constellation tablet, clean `#00FF00` background, no rim light or ground ellipses).

## 8-Direction Extra Views — `selen-extra.jpg` (2026-12-07, `agy` CLI `gemini-4-neon-high`, 1 attempt, no 429)

- Output: `selen-extra.jpg` (1376x768 JPEG, native, unedited). Source artifact: `C:\Users\jake1\.gemini\antigravity-cli\brain\930822a3-367e-47ee-bbc4-471e40f45d87\selen_extra_1796647617673.jpg`.
- References staged in this folder for the run (deleted afterwards; plain copies): `guide-extra.png` = `../guides/selen-guide-extra.png`, `ref-selen.jpg` = `selen.jpg` (v3 sheet).
- Command: `agy -p "<PROMPT>" --model gemini-4-neon-high --settings '{"permissions":{"allow":["write_file(<worktree>/assets/source/concepts/characters-v3/selen)"]}}' --print-timeout 300s` (run from this folder).

Prompt:

```
IMPORTANT: call your image generation tool EXACTLY ONCE. Do not regenerate, do not retry, do not make variants, do not create helper or temporary images, and do not run shell commands. Read files only with your built-in file tools, not shell commands. Use TWO images in the current folder: guide-extra.png and ref-selen.jpg.
1) guide-extra.png is a grey clay proxy render and the STRICT reference for the camera angle (steep 35-degree top-down orthographic quarter-view, looking down onto the top of the head, the tall ears, the shoulders and the tail, NOT eye-level), pose, silhouette proportions, relative scale, placement within the frame, common horizontal foot baseline and lighting (single key light from upper-left front, soft lavender fill from right). Paint directly onto its exact silhouettes, pixel positions and relative sizes. It holds TWO figures of the same upright fox: (1) LEFT = exact SIDE PROFILE view: pointed muzzle facing straight to image-LEFT, both tall ears up, standing on two legs, the big curled tail rising behind on the right; (2) RIGHT = REAR THREE-QUARTER view: the fox turned away from the camera toward the upper image-LEFT, so we see the back of the head, the backs of both tall ears, the back and the big curled tail sweeping out to the lower right, with the face hidden.
2) ref-selen.jpg is the approved front / three-quarter / back sheet of the same character and the reference for identity, colours, proportions and the soft 3D animated film fur material. Match its head size, ear length, body, legs and tail exactly; do NOT copy its camera angle.
Canon traits for Selen: slender upright astronomer fox with deep indigo-violet fur, pale lavender-white chest ruff and muzzle, very tall pointed ears with peach-pink insides and tiny star specks on the backs, half-lidded violet eyes, a small silver crescent-moon mark on the forehead, a thin round golden monocle over the right eye (on the far side in these views, so at most a thin golden ring edge peeks out in front of the face in the side profile and a small golden sliver beside the head in the rear view), a big fluffy tail filled with a starry purple galaxy pattern and tiny golden constellation lines, and a small dark constellation tablet held in one hand at the side. Face details show only in the side profile.
Both figures must face image-LEFT exactly as in guide-extra.png. Lighting: key light from upper-left front, soft lavender fill from right, matching the guide shading. Strictly forbid: NO rim light, NO halo or glow extending beyond the silhouette, NO sparkles or particles floating in the air, NO cast shadow on the floor, NO ground circle or ellipse line in the final image (omit the thin ground ellipses shown in guide-extra.png!), NO text, NO dividers, NO borders or frames. Both figures at the exact same scale, feet on one common horizontal baseline, wide empty space between them and wide margins from all edges, ears and tail fully inside the frame. Background: flat uniform solid pure green #00FF00 everywhere. Generate ONE image, save it in the current folder as selen-extra.png (or reply with the saved artifact file path and its pixel size), and stop.
```

Visual inspection:
- Left (side90): profile facing image-left, both tall ears up, crescent mark, the monocle seen edge-on as two thin golden rings in front of the face (same double-ring read as the v3 3/4 column), tablet in the near hand, galaxy tail curling up on the right. Camera looks down onto the head and shoulders.
- Right (back34): turned away toward upper image-left, face hidden (only the muzzle tip shows past the cheek), monocle as a small gold ring beside the head on the right, galaxy tail sweeping to the lower right.
- Identity: indigo-violet fur, lavender ruff, peach ear insides with star specks, galaxy tail with gold constellation lines — matches `selen.jpg`. No rim light, no floor shadow or ellipse, uniform `#00FF00`. Both figures face image-left; no flip needed.

Post-processing (`build_cards.py`):
- Added to `FULL_DESPILL` (no natural green): clears the few green-tinted pixels on the thin monocle wire (opaque pixels with green excess > 8: 17 → 6). The wire keeps its olive-gold tone from the source; no chroma pocket remains inside the rings, and the rear-view ring stays attached to the head (no detached alpha islands).
- Build: `python build_cards.py selen` → cols 5, cell 234x309, atlas 1170x309, `selen.webp` 71,052 B. `SPRITES`: `"char-c": { file: "selen", height: .765, aspect: .7573, cols: 5 }`.

## Foot-Anchor Fix for the Extra Views (2026-12-08, no new image)

- An anchor audit of all atlases showed that in `selen-extra.jpg` the galaxy tail comes down to the ground line next to the feet. The default anchor (centre of the bottom 5% silhouette rows) therefore sat on the tail side: 30 px off in side90 and 50 px off in back34. In the game the body would slide sideways when the view switches.
- `build_cards.py` now sets `EXTRA_ANCHOR_FRAC[("selen", "side90")] = 0.31` and `[("selen", "back34")] = 0.26`. These are the centre of the two feet as a fraction of the figure width, read from the opaque runs of the built cells. The front, front34 and back columns already had the anchor at the feet and are unchanged.
- The shared cell widens because the tail now extends further from the anchor: cell 304x309, atlas 1520x309, `selen.webp` 70,190 B. `SPRITES`: `"char-c": { file: "selen", height: .765, aspect: .9838, cols: 5 }` (aspect was .7573; height unchanged).

## 셀렌 대화용 초상화 · 2026-12-16

- 기준은 `80f4eea`의 `client/public/assets/abraxas/portraits/selen.webp`다. Gemini Mac 앱의 이미지 만들기에서 1회 편집했다. 앱은 이미지 모델 버전을 표시하지 않았다.
- 눈꺼풀을 조금 올리고 한쪽 입꼬리가 올라가 보이던 인상을 줄였다. 초승달, 외알 렌즈, 꼬리와 걷기 원화는 유지했다.
- 2048×2048 PNG를 `cwebp -q 96 -sharp_yuv -m 6 -resize 768 768`로 변환해 `selen-portrait.webp`로 보관했다. `python ../build_portraits.py --no-preview selen`이 녹색 배경과 가장자리 색을 정리해 192×192 투명 WebP를 만든다. 꼬리 때문에 얼굴이 오른쪽으로 밀리지 않도록 초상화 원본의 가로 중심을 유지한다.

### 요청

> IMPORTANT: call your image generation tool EXACTLY ONCE. Edit only the expression of this original violet fox spirit portrait. Preserve the exact square crop, silhouette, tall ears, brass monocle on our left, silver crescent moon, galaxy tail, violet and lavender fur, soft 3D illustration and upper-left key light. Make the face attentive and neutral: relax the heavy eyelids, remove the sideways smirk, give both eyes an even calm forward gaze under soft level lids, a tiny closed straight mouth with level corners. Neither angry nor smiling. No new brows, blush, eyelashes, objects, text or border. Replace all transparent background with perfectly uniform flat chroma green #00FF00. No rim light, halo or shadow behind. One square image, the same close-up framing, tips of the ears touching the top edge and chest reaching the bottom edge.
