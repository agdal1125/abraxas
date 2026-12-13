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

## 2026-12-13 대화 초상화

기존 v3 정면 그림에서 잘라 낸 `portraits/selen.webp`를 참조해 OpenAI ImageGen으로 `selen-neutral.png`를 제작했다. 눈썹과 눈매가 선택에 대한 평가로 보이지 않도록 편안하게 듣는 한 표정만 쓴다. 방향별 필드 원화는 보존했다. 배포 파일은 `build_portraits.py`의 중립 원화 경로로 만든다.

Edit the attached original Abraxas game portrait of Selen. Create ONE square front-view dialogue portrait with transparent background at the same head scale and crop as the original. Keep the same original design including the aurora violet and deep indigo soft painted fur, silver crescent forehead, huge tall ears reaching beyond top edge with peach inner ears, lilac chest, small portion of dark violet starry tail on viewer left, fine brass circular astronomical monocle over the viewer-left eye and temple arm ending in a smaller circular ring. Preserve the quiet illustrated storybook texture and soft key light from upper left. Change the expression to emotionally NEUTRAL and calm, present, observant. Eyes looking straight at the viewer, level relaxed lids, open round luminous iris with tiny warm catchlight, natural straight tiny closed mouth. No smirk, no smile, no downward frown, no arched brows, no sleepy or narrowed judging eyes. Non-human genderless fox with no human clothes, no typography. No backdrop, halo, light aura, border, cast shadow or UI. Sharp clean contour, transparent RGBA asset, suitable for mobile game at 64px.

## 2026-12-13 · 신수의 몸짓

`acting.png`는 이 프로젝트에서 쓰던 `sprites/selen.webp`와 무표정 초상화 `portraits/selen.webp`를 참조해 OpenAI ImageGen으로 다시 그린 투명 원화다. 앞줄은 정면·왼쪽 사선·왼쪽 옆, 뒷줄은 왼쪽 뒤 사선·뒤·말을 건네는 사선 순서다. 셀렌이 외알안경을 고쳐 쓴다. 눈썹과 눈꺼풀은 초상화처럼 편안하게 열려 있다. 목소리가 멎거나 선택지가 뜨면 기본 자세로 돌아간다. 응답 내용과 무관하다.

저장소 루트에서 `python assets/source/concepts/characters-v3/build_cards.py --no-preview selen`으로 묶는다. 한 칸은 272×306px, 여섯 칸을 한 줄에 둔다. 이전 초록 배경 원본은 제작 기록으로 남겼다. 참조한 이전 스프라이트가 필요하면 `0f30f14`를 본다.

<details><summary>생성 프롬프트</summary>

```text
Paint a production-quality, transparent full-body 3D game character turnaround sprite sheet of our very same original starlight fox Selen, matching both attached references. Wide landscape aspect ratio 3:2, exactly SIX isolated WHOLE figures of THIS SAME small purple fox in a precise 3-column 2-row grid, even gutters with generous transparent margins, no touching or cropping, equal scale. NO shadows on the ground, absolutely no floor, text, numbers, lines, etc. Each invisible square cell has one whole complete full-height character with both feet and head fully inside the cell. Fixed elevated orthographic 3/4 game camera from 25 degrees ABOVE eye level, see top of head and tops of the feet. Beautiful painterly miniatures with tactile materials, soft bright key light from above, a fine cool rim light and high contrast.
Use the SECOND reference close-up for the face. Calm, curious and attentive, BOTH violet eyes slightly round wide OPEN with soft starlight highlights, level eyebrows, neutral tiny closed mouth, neither upset nor smiling. Follow this face, superseding the squint in the first reference. Take the body and accessories from reference 1, a slim little biped fox with fine velvety fur, indigo-violet pajamas of fur, a tiny lilac white bib and cheeks, delicate thin gold circular monocle over the eye on the viewer's LEFT (our left), luminous silver crescent on forehead, VERY tall upright pointed ears lined in salmon-pink, large graceful crescent plume tail with thousands of tiny stars and luminous purple galaxy inside it, a few gold constellations. Keep proportions, short legs, ears, colors, no clothing. No book, props or scenery. No flecks outside silhouettes.
Read in ROW order. Top row 3 views. 1 FULL FRONT facing us like the portrait with her whole tail to the viewer's LEFT. 2 FRONT THREE QUARTER turned 45 degrees to the viewer's LEFT, both eyes visible. Tail curves UP on the viewer's RIGHT. 3 strict SIDE PROFILE facing LEFT at 90 degrees, the beautiful tail curved up on our RIGHT. Bottom row 3 views. 4 REAR THREE QUARTER at 135 degrees looking away from us to the LEFT, showing back of the head and right side of the beautiful large fox tail. 5 pure BACK view at 180 degrees, the starry tail curves to our RIGHT. 6 Speaking pose turned 45 degrees to viewer's LEFT exactly like number 2, one paw lifted, just touching the outside edge of the monocle as though adjusting it while addressing her visitor. A curious, attentive expression. Eyes still open. Same scale and proportions in all six. Leave ample transparent margin between each sprite. All ears, tails and feet entirely inside the 6 transparent square cells.
```

</details>
