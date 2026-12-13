# Hearth (v3 camera-matched turnaround)

- Date: 2026-12-06
- Tool: Antigravity `image-generator` (`gemini-4-neon-high`, 1 attempt)
- Reference files: `../guides/hearth-guide.png`, `../../characters-v2/hearth.jpg`
- Source artifact: `hearth_turnaround_1796556964265.jpg` (`1376x768` JPEG)
- Status: **ACCEPTED** (1st try: peach fluffy cloud-chick with amber ember crest, golden dream-seed dish, back constellations, left-facing 3/4 view, upper-left-front key light, clean `#00FF00` background, no rim light or ground ellipses).

## 8-Direction Extra Views — not generated yet (2026-12-07, `agy` CLI `gemini-4-neon-high`, 1 call, 429)

- 1 call at 22:23–22:25 KST ended with `ResourceExhausted, HTTP 429: You have exhausted your capacity on this model. Your quota will reset after 3h45m24s.` No image was produced. Generation for the C1 track stopped there, as the brief requires. The quota should reset around 2026-12-08 02:10 KST.
- Prompt for the next run is embedded below. It adds an explicit angle rule: a true 90-degree profile with one eye, a turn of about 135 degrees that is not a straight back view, and the steep top-down camera kept even though the ref sheet is closer to eye level.
- The atlas stays at 3 columns: `"resident-tasting": { file: "hearth", height: .636, aspect: .7471 }`.

Prepared prompt:

```
IMPORTANT: call your image generation tool EXACTLY ONCE. Do not regenerate, do not retry, do not make variants, do not create helper or temporary images, and do not run shell commands. Read files only with your built-in file tools, not shell commands. Use TWO images in the current folder: guide-extra.png and ref-hearth.jpg.
1) guide-extra.png is a grey clay proxy render and the STRICT reference for the camera angle (steep 35-degree top-down orthographic quarter-view, looking down onto the top of the round head, the crest and the back, NOT eye-level), pose, silhouette proportions, relative scale, placement within the frame, common horizontal foot baseline and lighting (single key light from upper-left front, soft lavender fill from right). Paint directly onto its exact silhouettes, pixel positions and relative sizes. It holds TWO figures of the same round chick: (1) LEFT = exact SIDE PROFILE view: face, eye and beak pointing straight to image-LEFT, the round fluffy body seen from the side, the small golden dish of seeds held out in front in both wings on the left, one small wing on the near side, the tail puff at the right; (2) RIGHT = REAR THREE-QUARTER view: the chick turned away from the camera toward the upper image-LEFT, so we see mostly the fluffy back with its golden constellation lines, the crest, one wing and the tail puff, with the face and the dish hidden.
2) ref-hearth.jpg is the approved front / three-quarter / back sheet of the same character and the reference for identity, colours, proportions and the soft 3D animated film fluffy-feather material. Match its body shape, crest, wings, dish, feet and tail exactly; do NOT copy its camera angle.
Canon traits for Hearth: small round fluffy cloud-chick spirit with soft peach-pink down, a pale cream face with big dark eyes, rosy cheeks and a small golden beak (face only in the side profile), a curling amber-gold ember-flame crest on top of the head, small peach wings with tiny golden stars, a round tail puff, thin orange bird feet, delicate golden constellation lines on the back and belly, and a small woven golden dish of pale glowing seeds held in front with both wings.
Both figures must face image-LEFT exactly as in guide-extra.png. The two angles must clearly differ from the ref sheet: the LEFT figure is a true 90-degree side profile (only ONE eye visible, the far side of the face completely hidden), and the RIGHT figure is turned about 135 degrees, NOT a straight back view (its silhouette is asymmetric: the back of the head is offset toward image-LEFT and the far side of the body is foreshortened). Keep the steep top-down camera of guide-extra.png even though ref-hearth.jpg is closer to eye level. Lighting: key light from upper-left front, soft lavender fill from right, matching the guide shading. Strictly forbid: NO rim light, NO halo or glow extending beyond the silhouette, NO sparkles or particles, NO cast shadow on the floor, NO ground circle or ellipse line in the final image (omit the thin ground ellipses shown in guide-extra.png!), NO text, NO dividers, NO borders or frames. Both figures at the exact same scale, feet on one common horizontal baseline, wide empty space between them and wide margins from all edges. Background: flat uniform solid pure green #00FF00 everywhere. Generate ONE image, save it in the current folder as hearth-extra.png (or reply with the saved artifact file path and its pixel size), and stop.
```

## 8-Direction Extra Views — `hearth-extra.jpg` (2026-12-08, `agy` CLI `gemini-4-neon-high`, 1 image after 4 capacity errors, no 429)

- Output: `hearth-extra.jpg` (1376x768 JPEG, native, unedited). Source artifact: `C:\Users\jake1\.gemini\antigravity-cli\brain\2f8e4f1d-5a30-49cc-aa92-303ad2894f81\hearth_extra_1796665982885.jpg`.
- Calls this round:
  - 02:14, 02:18, 02:25 and 02:36 KST ended with `HTTP 503 UNAVAILABLE: No capacity available for model gemini-3.1-flash-image` and produced no image. Under the coordinator's rule, 503 does not count toward the per-character attempt cap; from 02:38 the run switched to 15-minute capacity probes.
  - The 02:51 probe produced this sheet, the first image-producing attempt.
  - The 2026-12-07 22:24 call (HTTP 429, section above) was before the quota reset.
- `agy usage` before the 02:51 probe: Gemini five-hour 76%.
- References staged in this folder for the run (deleted afterwards; plain copies): `guide-extra.png` = `../guides/hearth-guide-extra.png`, `ref-hearth.jpg` = `hearth.jpg` (v3 sheet).
- Command: `agy -p "<PROMPT>" --model gemini-4-neon-high --settings '{"permissions":{"allow":["write_file(<worktree>/assets/source/concepts/characters-v3/hearth)"]}}' --print-timeout 300s` (run from this folder). The prompt is the one in the section above, including the angle rule.

Visual inspection:
- agy's reply said the camera and framing leaned toward the eye-level `ref-hearth.jpg`, and that the far eye partly shows in the left figure. Visual inspection confirms both.
- Left (side90): faces image-left with the beak, the near eye, blush, ember crest and the dish of seeds held out in front; the near wing and tail puff are on the right.
  - The far eye shows as a thin sliver at the face edge, so this is about 65–70°, not a strict 90° profile.
  - In the atlas it is still visibly more turned than the front34 column: the far eye is a sliver instead of a full eye, and the dish sits further forward.
- Right (back34): face and dish hidden. The near wing is on the left, the tail puff is offset to the lower right and the body is asymmetric, so it reads as turned toward upper image-left (about 150–155°). It is clearly different from the symmetric back column.
- Identity: peach-pink down, cream face, gold beak, amber ember crest, peach wings with gold stars, gold constellation lines, orange feet, woven gold dish. Matches `hearth.jpg`. No rim light, no floor shadow or ellipse, uniform `#00FF00`. Both figures face image-left, so no flip was needed. The figures are framed larger than the guide (feet about 18 px above the bottom edge, nothing cut off); the build normalizes height.

Post-processing (`build_cards.py`):
- Default key and 2 px despill. Opaque pixels with green excess > 8: 0 in every cell. Semi-transparent edge pixels: 0–3. The fluffy fur edge carries no green fringe (4x zoom on magenta), and there are no detached alpha islands.
- Build: `python build_cards.py hearth` → cols 5, cell 198x257, atlas 990x257, `hearth.webp` 57,784 B (was 34,768 B as 3 columns, 1.66x). `SPRITES`: `"resident-tasting": { file: "hearth", height: .636, aspect: .7704, cols: 5 }`.
- Open defect: side90 is short of a strict profile, and the camera is lower than the 35° guide, as on the other extra sheets.


## 2026-12-13 · 온기 정령의 몸짓

- 새 3×2 원화 `acting.png`는 ImageGen으로 그렸다. 한 쪽 날개 아래로 보이는 꼬리와 부리, 두 날개로 그릇을 들어 보이는 자세를 구분했다. 기존 시트는 참조용으로 보존한다.
- `af5634f`의 hearth.webp와 같은 기준으로 알파 0.4를 넘는 영역을 비교했다. 앞 사선과 옆의 겹침 비율은 0.925에서 0.856으로, 뒤 사선과 등의 겹침은 0.903에서 0.883으로 바뀌었다. 겹침만으로 판정하지 않고 발과 소품의 위치도 따로 확인한다.
- `build_cards.py`의 `ACTING`에서 발 중심을 지정한다. 결과는 셀 188x243픽셀 여섯 칸, 76,006바이트, 월드 높이 0.696이다. 대화용 열은 주인공을 비스듬히 볼 때만 잠깐 쓴다.

<details><summary>생성 프롬프트</summary>

```text
Create a production in-game 2.5D character turnaround sprite atlas for our ORIGINAL game, using the referenced character artwork as the identity anchor. PNG true transparent background with full alpha. No backdrop, checker, text, margins artwork, arrows, numbers, environment, floor, glow cloud, shadow, or cast shadow. Landscape canvas ratio 3:2, exactly THREE columns and TWO rows, total SIX completely separate figures, centered in identical square cells, wide CLEAR GAPS between them. Strict row major. Exactly one full figure per cell, tips of crest or ears, feet and tail all safely inside their own cell with room around. Consistent scale for all six poses, same fill, same distance, hero fills 78% of each square's height. Full body standing, feet visible, orthographic game camera looking down 20 degrees so the top of head and both foot positions read well, no foreshortening. Soft velvety painterly fur with tactile highlights and deep violet occlusion, clean edges, beautifully detailed miniature storybook sculpture, cozy colored light grazing top left, clear luminous rim from back right. Model consistency matters more than embellishment. Do not outline in black. Keep same color, proportions, accessories. ORIGINAL REFERENCE ANGLES ARE INCORRECT; ROTATE the 3D body in equal 45 degree increments to make five UNIQUE angles, do NOT copy the old angles.
Character is ONE tiny round peach-pink fluffy hearth chick with a small flame-shaped gold crest curling from its head, two soft cheek blushes, beady large near-black eyes, tiny gold-orange bill, peach fluffy chest, tiny orange bird feet, short tail feathers and freckles of fine gold star constellations across feathers. Looks like a soft pompom. Tiny peach-pink wing hands gently hold a flat shallow gold dish full of three glowing golden dream-seed buds at the chick's chest, in front of its body. Show this same dish in every front and side view only, hide dish behind the body in views 4 and 5. No other items. In reading order. TOP LEFT 1. Facing us dead straight, symmetrical. TOP MIDDLE 2. Front three-quarter turned 45 degrees towards viewer's LEFT, both eyes must show, flank visible on viewer's right. TOP RIGHT 3. Strict 90 degree full side profile facing viewer's LEFT, ONLY one eye, nose pointing perfectly left. Rear of body on right. SECOND ROW LEFT 4. Back THREE-QUARTER 135 degree rear side view. Face points diagonally up-left, rear toward us. Camera sees the back AND the near flank at once. Back accessories visibly off center on image right. No eyes. SECOND ROW MIDDLE 5. Perfectly symmetrical FULL BACK facing away, no facial features. SECOND ROW RIGHT 6. A talking pose, same angle as 2 facing left three-quarter, eyes open and mouth slightly open mid-sentence. In pose 6, eyes wide, beak sweetly open as if chattering, raises its dish with glowing golden buds slightly up in its wing hands as if proudly offering a tiny fire to a traveler. No tears, no squinting.
```

</details>
