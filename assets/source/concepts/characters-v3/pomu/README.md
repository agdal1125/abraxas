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

## 2026-12-13 · 신수의 몸짓

`acting.png`는 이 프로젝트에서 쓰던 `sprites/pomu.webp`를 참조해 OpenAI ImageGen으로 다시 그린 투명 원화다. 앞줄은 정면·왼쪽 사선·왼쪽 옆, 뒷줄은 왼쪽 뒤 사선·뒤·말을 건네는 사선 순서다. 포무가 꿈씨앗을 안아 올리며 두 앞발 사이로 빛이 번진다. 목소리가 멎거나 선택지가 뜨면 기본 자세로 돌아간다. 응답 내용과 무관하다.

저장소 루트에서 `python assets/source/concepts/characters-v3/build_cards.py --no-preview pomu`으로 묶는다. 한 칸은 302×308px, 여섯 칸을 한 줄에 둔다. 이전 초록 배경 원본은 제작 기록으로 남겼다. 참조한 이전 스프라이트가 필요하면 `0f30f14`를 본다.

<details><summary>생성 프롬프트</summary>

```text
Paint a production-quality, transparent full-body 3D game character turnaround sprite sheet of our very same original dream sheep Pomu, matching the attached reference. Wide landscape aspect ratio 3:2, exactly SIX isolated WHOLE figures of THIS SAME small round baby sheep in a precise 3-column 2-row grid, even gutters with generous transparent margins, no touching or cropping, equal scale. NO shadows on the ground, absolutely no floor, text, numbers, lines, etc. Each invisible square cell has one whole complete full-height character with both feet and head fully inside the cell. Fixed elevated orthographic 3/4 game camera from 25 degrees ABOVE eye level, see top of head and tops of the feet. Beautiful painterly miniatures with tactile materials, soft bright key light from above, a fine cool rim light and high contrast.
 The sprite in the attached original reference is a round egg-shaped cloud sheep, very short and plush. Keep the silhouette and every tiny detail. Full-body miniature, a little taller than wide. An off-white warm apricot wool coat so fluffy it never stops, one single oval mound of small soft curling acacia-cloud tufts from the top of its head to the tip of its tiny round tail. Tiny pink ears, a symmetrical pair of golden translucent short curled ram horns on the sides. Delicate gold constellation lines at the back and on the hair. A little ivory face surrounded by cloud wool, wide-open dark-brown soft oval eyes with bright little catchlights and a gentle neutral expression, a small pink sheep nose. Two small tan round hooves held together at belly level cradling a tiny three-leaf luminous golden sprout. Two adorable short legs with only rounded little feet at the bottom visible. Rich warm honey illumination cast by the sprout on the wool. Do not add any other accessories or clothing or anything outside the silhouettes. No sparkles outside the body.
Read in ROW order. Top row 3 full views. 1 full FRONT facing us, eyes open, sprout cradled low. 2 FRONT THREE QUARTER turned 45 degrees to the viewer's LEFT, both eyes visible, still holding the sprout at belly. 3 strict SIDE PROFILE facing LEFT at 90 degrees, tail on our RIGHT. Bottom row 3 views. 4 REAR THREE QUARTER at 135 degrees looking away from us to the LEFT, we're looking at her very fluffy back. 5 pure BACK view at 180 degrees, symmetrical golden horns and constellations on the wool of her back, little poof of tail, no face visible. 6 A DIFFERENT speaking pose, turned 45 degrees to viewer's LEFT exactly like number 2. Pomu has RAISED her glowing golden three-leaf sprout UP to just under her chin, still cradling it in both hands. Attentive and curious expression with eyes still open. All SIX same scale and proportions. Allow transparent padding between all six. All horns, tails and feet entirely inside their 6 cells.
```

</details>
