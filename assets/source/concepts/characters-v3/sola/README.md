# Sola (v3 camera-matched turnaround)

- Date: 2026-12-06
- Tool: Antigravity `image-generator` (`gemini-4-neon-high` session)
- Reference files: `guide.png` (copy of `../guides/sola-guide.png`), `ref-sola.jpg` (copy of `../../characters-v2/sola.jpg`)
- Source artifact: `sola_v2_1796539309935.jpg` (`1376x768` JPEG)
- Status: **ACCEPTED** (2nd attempt via `image-generator`; Attempt 1 via `agy -p` was rejected for eye-level angle).

## Accepted Prompt (Attempt 2)

```
Generate ONE 1376x768 image of Sola (Dawn-flame fawn deity).
Reference 1 (structure/camera/scale/lighting): guide.png
Reference 2 (identity/colours/fur-and-antler material): ref-sola.jpg
Paint directly onto the exact silhouettes, pixel positions, relative sizes, and steep 35-degree top-down isometric camera perspective of guide.png.
Strictly lock camera angle, framing, and proportions to guide.png — do NOT copy ref-sola.jpg's eye-level camera or tall framing.
Column 1 (front): look down at forehead, antlers, neck ruff, four slender legs.
Column 2 (3/4 facing image-LEFT): clearly look down onto upper back/spine with hind hooves higher on screen than front hooves.
Column 3 (back): look down at back of head, ruff, rump, short cream tail.
Canon traits: tall slender fawn legs with dark hooves, warm coral-orange soft fluffy fur (#FF7A59) with pale cream underbelly and short cream tail, golden star spots on flank and back of head, fluffy coral-orange dawn-flame mane/ruff, wide branching golden-cream antlers with dark-violet swallowtail constellation pennant tied to upper antler tine matching guide.png.
Lighting: key light from upper-left front, soft lavender fill from right.
Forbid: NO rim light, NO halo/glow, NO sparkles/particles, NO cast shadow, NO ground ellipses, NO text/dividers/borders.
Background: flat uniform solid pure green #00FF00 everywhere.
```

## Inspection Notes
- True 35° top-down isometric perspective across all 3 views; middle 3/4 clearly faces image-LEFT.
- Canon traits, pennant placement (right tine front/3-4, left tine back), soft fluffy fur, and upper-left-front key light match `guide.png` and `ref-sola.jpg`.
- Clean `#00FF00` background with zero rim light, halo, sparkles, or ground ellipses.
- Top margin is ~15% (vs `guide.png`'s ~22%); `build_cards.py` normalises figure scale automatically from `guides.json`.

## 8-Direction Extra Views — `sola-extra.jpg` (2026-12-07, `agy` CLI `gemini-4-neon-high`, 1 attempt, no 429)

- Output: `sola-extra.jpg` (1376x768 JPEG, native, unedited). Source artifact: `C:\Users\jake1\.gemini\antigravity-cli\brain\8749d1a5-db25-4930-a8f9-82bd2d657dc7\sola_extra_1796646864166.jpg`.
- References staged in this folder for the run (deleted afterwards; plain copies): `guide-extra.png` = `../guides/sola-guide-extra.png`, `ref-sola.jpg` = `sola.jpg` (v3 sheet).
- Command: `agy -p "<PROMPT>" --model gemini-4-neon-high --settings '{"permissions":{"allow":["write_file(<worktree>/assets/source/concepts/characters-v3/sola)"]}}' --print-timeout 300s` (run from this folder).

Prompt:

```
IMPORTANT: call your image generation tool EXACTLY ONCE. Do not regenerate, do not retry, do not make variants, do not create helper or temporary images, and do not run shell commands. Read files only with your built-in file tools, not shell commands. Use TWO images in the current folder: guide-extra.png and ref-sola.jpg.
1) guide-extra.png is a grey clay proxy render and the STRICT reference for the camera angle (steep 35-degree top-down orthographic quarter-view, looking down onto the top of the head, the antlers, the back and the spine, NOT eye-level), pose, silhouette proportions, relative scale, placement within the frame, common horizontal foot baseline and lighting (single key light from upper-left front, soft lavender fill from right). Paint directly onto its exact silhouettes, pixel positions and relative sizes. It holds TWO figures of the same fawn: (1) LEFT = exact SIDE PROFILE view: muzzle pointing straight to image-LEFT, body length running horizontally, four slender legs visible, short cream tail at the right end; (2) RIGHT = REAR THREE-QUARTER view: the fawn turned away from the camera toward the upper image-LEFT, so we see mostly the back of the head, the ears, the antlers, the back, the rump and the tail, with the face hidden.
2) ref-sola.jpg is the approved front / three-quarter / back sheet of the same character and the reference for identity, colours, proportions and the soft fluffy 3D animated film fur and antler material. Match its head size, antler shape, mane ruff, leg length and star spots exactly; do NOT copy its camera angle.
Canon traits for Sola: tall slender fawn legs with dark hooves, warm coral-orange soft fluffy fur (#FF7A59) with pale cream underbelly and short cream tail, golden star spots on the flank and on the back of the head, fluffy coral-orange dawn-flame mane ruff around the neck, big soft ears with cream insides, wide branching golden-cream antlers, and a small dark-violet swallowtail constellation pennant tied to one upper antler tine of Sola's LEFT antler (in the side profile it is the near antler; in the rear three-quarter view keep it on the same left antler as in the back view of ref-sola.jpg). Big amber eyes and a small dark nose show only in the side profile.
Both figures must face image-LEFT exactly as in guide-extra.png. Lighting: key light from upper-left front, soft lavender fill from right, matching the guide shading. Strictly forbid: NO rim light, NO halo or glow extending beyond the silhouette, NO sparkles or particles, NO cast shadow on the floor, NO ground circle or ellipse line in the final image (omit the thin ground ellipses shown in guide-extra.png!), NO text, NO dividers, NO borders or frames. Both figures at the exact same scale, hooves on one common horizontal baseline, wide empty space between them and wide margins from all edges, antlers and pennant fully inside the frame. Background: flat uniform solid pure green #00FF00 everywhere. Generate ONE image, save it in the current folder as sola-extra.png (or reply with the saved artifact file path and its pixel size), and stop.
```

Visual inspection:
- Left (side90): profile facing image-left, body length horizontal, four legs, near-side eye only; a touch of 3/4 remains (agy reported it too) but it reads clearly more side-on than the v3 3/4 column. Camera looks down onto the back. Pennant on the near (left) antler.
- Right (back34): rear three-quarter toward upper image-left, face hidden, ears/antlers/ruff/tail visible, pennant on the image-left antler as in the v3 back view.
- Identity: coral fur, cream belly and tail, golden star spots, flame ruff, cream antlers, violet swallowtail pennant — all match `sola.jpg`. No rim light, no floor shadow or ellipse, uniform `#00FF00`.
- Both figures face image-left; no flip needed.

Post-processing (`build_cards.py`):
- `FULL_DESPILL = {"sola"}`: green is clamped to max(R, B) on every figure pixel (after the extra sheet's white-balance gain). Sola has no natural green; this removes the greenish-cream fringe along the antler edges in the new views and the thin green line where the pennant knot meets the antler (alpha-tested view: 630 → 1 pixel with green excess > 8).
- `WORLD_SCALE_ADJ["sola"] = 1.10` (plan range 1.08–1.12): the tall antlers made the body read small next to the others. Card height .830 → .912 world units; pixel cell unchanged at 250x335 (≤ 384).
- Detached alpha islands after the build: none.
- Build: `python build_cards.py sola` → cols 5, cell 250x335, atlas 1250x335, `sola.webp` 78,830 B. `SPRITES`: `"char-a": { file: "sola", height: .912, aspect: .7463, cols: 5 }`.

## 2026-12-13 · 신수의 몸짓

`acting.png`는 이 프로젝트에서 쓰던 `sprites/sola.webp`를 참조해 OpenAI ImageGen으로 다시 그린 투명 원화다. 앞줄은 정면·왼쪽 사선·왼쪽 옆, 뒷줄은 왼쪽 뒤 사선·뒤·말을 건네는 사선 순서다. 솔라가 앞발을 가볍게 들고, 뿔의 깃발이 늦게 따라온다. 목소리가 멎거나 선택지가 뜨면 기본 자세로 돌아간다. 응답 내용과 무관하다.

저장소 루트에서 `python assets/source/concepts/characters-v3/build_cards.py --no-preview sola`으로 묶는다. 한 칸은 266×334px, 여섯 칸을 한 줄에 둔다. 이전 초록 배경 원본은 제작 기록으로 남겼다. 참조한 이전 스프라이트가 필요하면 `0f30f14`를 본다.

<details><summary>생성 프롬프트</summary>

```text
Paint a production-quality, transparent full-body 3D game character turnaround sprite sheet of our very same original sun deer Sola, matching the attached reference. Wide landscape aspect ratio 3:2, exactly SIX isolated WHOLE figures of THIS SAME small coral-red baby deer in a precise 3-column 2-row grid, even gutters with generous transparent margins, no touching or cropping, equal scale. NO shadows on the ground, absolutely no floor, text, numbers, lines, etc. Each invisible square cell has one whole complete full-height character with both feet and head fully inside the cell. Fixed elevated orthographic 3/4 game camera from 25 degrees ABOVE eye level, see top of head and tops of the feet. Beautiful painterly miniatures with tactile materials, soft bright key light from above, a fine cool rim light and high contrast.
 The sprite in the attached original reference is a miniature four-legged fawn, anatomically like a young muntjac. Match its proportions, stance, and all accessories faithfully. Fine short velvety coral peach fur, cream muzzle and chest, big dark amber open eyes with a lively gold catchlight, calm curious expression, a collar made of many little orange marigold petals, tiny bright gold 5-point star spots on the forehead and back, four slim legs with dark little hooves and a tiny tail. A pair of graceful tall golden antlers with clearly defined branches, a SINGLE small fluttering deep indigo-purple pennant with tiny stars on the viewer's RIGHT antler like the reference. Keep these very recognisable details identical throughout. No other clothing, ornaments, text or backgrounds. The gaze is attentive, relaxed, and gentle. Rich warm lit gold antlers and star motifs.
Read in ROW order. Top row 3 full views with all four feet on the ground. 1 full FRONT facing us. 2 FRONT THREE QUARTER turned 45 degrees to the viewer's LEFT, both eyes visible, flank visible on the viewer's RIGHT. 3 strict SIDE PROFILE facing LEFT at 90 degrees, tail on our RIGHT. Bottom row 3 views. 4 REAR THREE QUARTER at 135 degrees looking away from us to the LEFT, showing back of the head, neck, back and flanks. 5 pure BACK view at 180 degrees, no face visible. 6 Greeting pose, turned 45 degrees to viewer's LEFT just like number 2. One front hoof delicately raised off the ground with one bent knee, tilting the head just a little in a graceful and friendly greeting. Eyes still open. All SIX same scale and proportions. Allow transparent padding between all six. All antlers, tails and feet entirely inside their 6 cells, plenty of space at the top.
```

</details>
