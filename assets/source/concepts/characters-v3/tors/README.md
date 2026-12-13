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

## 2026-12-13 대화 초상화

기존 v3 정면 그림에서 잘라 낸 `portraits/tors.webp`를 참조해 OpenAI ImageGen으로 `tors-neutral.png`를 제작했다. 눈썹과 눈매가 선택에 대한 평가로 보이지 않도록 편안하게 듣는 한 표정만 쓴다. 방향별 필드 원화는 보존했다. 배포 파일은 `build_portraits.py`의 중립 원화 경로로 만든다.

Edit the attached original Abraxas game dialogue portrait of Tors. A single square character portrait with transparent background, same crop and proportions. Exactly the same little blue-gray stone tortoise spirit with smooth rounded dark volcanic basalt horns, subtle fine scale texture, round cheeks, two tiny nostrils, tan-plated belly, large teal and antique bronze tortoise shell framing the head and shoulders, small brass bells and a glimpse of the mallet at the bottom. Preserve painterly fantasy illustration texture, soft key light from the upper left. Change the facial expression so that this is the silent, attentive face of someone listening without judgment. Emotionally NEUTRAL. Open round charcoal eyes with symmetrical warm little catchlights looking straight at the viewer. Relaxed brow ridges, completely level eyelids, closed, tiny straight mouth. Remove the angry V shape of the original eyebrows completely. No frown, glare, sadness, hint of smile, evaluation or human cues. No hair. No letters, border, background, halo, shadow or UI, RGBA transparent clean mobile portrait readable at 64px.

## 2026-12-13 · 신수의 몸짓

`acting.png`는 이 프로젝트에서 쓰던 `sprites/tors.webp`와 무표정 초상화 `portraits/tors.webp`를 참조해 OpenAI ImageGen으로 다시 그린 투명 원화다. 앞줄은 정면·왼쪽 사선·왼쪽 옆, 뒷줄은 왼쪽 뒤 사선·뒤·말을 건네는 사선 순서다. 토르스가 공명의 종을 빚는 손을 들어 설명한다. 눈매는 초상화에 맞췄다. 목소리가 멎거나 선택지가 뜨면 기본 자세로 돌아간다. 응답 내용과 무관하다.

저장소 루트에서 `python assets/source/concepts/characters-v3/build_cards.py --no-preview tors`으로 묶는다. 한 칸은 282×310px, 여섯 칸을 한 줄에 둔다. 이전 초록 배경 원본은 제작 기록으로 남겼다. 참조한 이전 스프라이트가 필요하면 `0f30f14`를 본다.

<details><summary>생성 프롬프트</summary>

```text
Paint a production-quality, transparent full-body 3D game character turnaround sprite sheet of our very same original turtle Tors, matching both attached references. Wide landscape aspect ratio 3:2, exactly SIX isolated WHOLE figures of THIS SAME small stocky turtle in a precise 3-column 2-row grid, even gutters with generous transparent margins, no touching or cropping, equal scale. NO shadows on the ground, absolutely no floor, text, numbers, lines, etc. Each invisible square cell has one whole complete full-height character with both feet and head fully inside the cell. Fixed elevated orthographic 3/4 game camera from 25 degrees ABOVE eye level, see top of head and tops of the feet. Beautiful painterly miniatures with tactile materials, soft bright key light from above, a fine cool rim light and high contrast.
Use the SECOND reference close-up for the face. Calm and attentive like a curious child, BOTH eyes slightly round wide OPEN with small soft gold catchlights, level eyebrows, neutral tiny closed mouth, neither upset nor smiling. Follow this face throughout, superseding the frown in the first reference. Match the body and accessories exactly to first reference. Upright biped fantasy tortoise, hefty and kind, two round stone nubs on top of his blue-gray scaled head, sandy honey plastron, little three-toed feet, holding the small artisan's brown bronze rectangular work mallet from the reference down at the waist, enormous faceted deep jade green obsidian shell with constellation lines, bronze-gold inlaid border, little clock gears on both sides, two tiny round gold bells hanging low from the shell near legs. Do NOT add anything else. No human garments, no base or scenery.
Read in ROW order. Top row contains 3 views. 1 FULL FRONT facing us like the portrait but include the entire figure. 2 FRONT THREE QUARTER turned 45 degrees to the viewer's LEFT, both eyes visible, mallet at his side. 3 strict SIDE PROFILE facing LEFT at 90 degrees showing the edge of his shell. Bottom row contains 3 views. 4 REAR THREE QUARTER at 135 degrees, showing the shell and the BACK of head turned away to the viewer's left. 5 pure BACK view at 180 degrees, symmetrical large lustrous green shell with gold lines and side gears. 6 Speaking pose turned 45 degrees to viewer's LEFT exactly like number 2. He lifts the little mallet up to just under his chin and turns the free hand palm up, a craftsman explaining something with an attentive expression. Same scale and proportions in all six. Every part entirely inside each of the 6 transparent square cells.
```

</details>
