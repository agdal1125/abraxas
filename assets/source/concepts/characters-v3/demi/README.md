# Demi (v3 camera-matched turnaround & walk strips)

- Date: 2026-12-06
- Tool: `agy` CLI, model `gemini-4-neon-high`
- Reference files: `guide.png` (copy of `../guides/demi-guide.png`), `ref-demi.jpg` (copy of `../../characters-v2/demi.jpg`)
- Command form: `agy -p "<PROMPT>" --model gemini-4-neon-high --settings '{"permissions":{"allow":["write_file(C:/Users/jake1/Desktop/abraxas/.claude/worktrees/art-cards-v3/assets/source/concepts/characters-v3/demi)"]}}' --print-timeout 300s`
- Status: `demi.jpg` generated and passed visual inspection. Walk strips (`walk-front`, `walk-side`, `walk-back`) pending — stopped on HTTP 429 during `sola` retry.

## demi.jpg (1376x768 JPEG, 1 attempt)

- Native output preserved as `demi.jpg` (source artifact: `C:\Users\jake1\.gemini\antigravity-cli\brain\cf31034d-a79d-4b54-9254-19c49fba7799\demi_turnaround_v3_1796536773246.jpg`).

Prompt:

```
IMPORTANT: call your image generation tool EXACTLY ONCE. Do not regenerate, do not retry, do not make variants, do not create helper or temporary images, and do not run shell commands. Read files only with your built-in file tools, not shell commands. Use guide.png and ref-demi.jpg in the current folder. guide.png defines the EXACT camera angle (high 35-degree top-down isometric view looking down at the character), pose, silhouette proportions, relative scale and placement within the frame, left-to-right column order (1st left = straight FRONT view, 2nd middle = 3/4 view facing image-LEFT, 3rd right = straight BACK view), common horizontal foot baseline, and lighting direction (key light from upper-left front, soft lavender fill from right). CRITICAL: Follow guide.png strictly for the 35-degree top-down camera angle (looking down at the top of the head, back, and curled tail, NOT eye-level) and ensure the middle 3/4 figure faces image-LEFT. ref-demi.jpg defines the character identity, colours, and 3D animated film fluffy-fur material style. Canon traits for Demi: small pure-white Maltese-Shih Tzu puppy with big round fluffy head, long drooping ears, black bead eyes, tiny black button nose, tiny pink tongue (visible in front and 3/4 views, NOT in back view), curled fluffy tail resting over the back, four short legs. Pure white fur everywhere — NO markings, NO crescent, NO collar, NO star patterns. Lighting: key light from upper-left front, soft lavender fill from right, matching guide.png shading. Strictly forbid: NO rim light, NO halo or glow extending beyond the silhouette, NO cast shadow on the floor, NO ground circle or ellipse line in the final image (omit the thin ground ellipses shown in guide.png!), NO text, NO dividers, NO borders or frames. Background: flat uniform solid pure green #00FF00 everywhere. Generate ONE image, save it if permitted or reply with the saved artifact file path and pixel size, and stop.
```

Visual inspection & observed flaws:
- Camera angle & scale: matches `guide.png`'s 35-degree top-down isometric view, compact relative scale, and frame placement very closely.
- Direction: middle 3/4 view faces image-LEFT.
- Canon traits: pure-white Maltese-Shih Tzu puppy with big round fluffy head, long drooping ears, black bead eyes, tiny black button nose, tiny pink tongue (front & 3/4 only), curled fluffy tail on back, four short legs. No markings, no crescent, no collar, no star patterns.
- Lighting & background: key light from upper-left front, soft lavender fill on right/back, no rim light, no halo, no floor shadow, no ground ellipses. Background corner mean RGB `[9.8, 239.2, 9.4]`, max deviation `31/255` from `#00FF00` (minor JPEG compression blocks in upper green band, chroma-keyable with tolerance).

## walk-front / walk-side / walk-back

- Not yet generated (blocked by HTTP 429 quota exhaustion during `sola` retry; reset wait `3h23m55s`). Reference files `guide-walk-front.png`, `guide-walk-side.png`, `guide-walk-back.png` are staged in this folder.

## Walk-Cycle Strips (2026-12-06, Antigravity `image-generator` / `gemini-4-neon-high`, 1 attempt each)

- **`walk-front.png`** (cropped top row of `demi_walk_front_1796549606642.jpg`, placed on 1376x768 `#00FF00` PNG): References `guides/demi-walk-front.png` + `demi.jpg` (left view). Generator emitted two identical rows of 4 puppies; top row (y=0..374) was cleanly cropped onto pure `#00FF00` — all 4 trot frames (alternating front paws + raised passing poses) match `demi.jpg` identically.
- **`walk-side.jpg`** (`demi_walk_side_sheet_1796549672817.jpg`, 1376x768 JPEG): References `guides/demi-walk-side.png` + `demi.jpg` (middle left-facing 3/4 view). Single row of 4 frames with crisp diagonal trot alternation, identical pure-white fluffy fur, clean `#00FF00` background.
- **`walk-back.jpg`** (`demi_walk_back_sheet_1796549739440.jpg`, 1376x768 JPEG): References `guides/demi-walk-back.png` + `demi.jpg` (right back view). Single row of 4 frames with clear alternating hind-paw lifts and subtle paw pads, pure white fur, clean `#00FF00` background.

## 8-Direction Extra Views — `demi-extra.jpg` (2026-12-07, `agy` CLI `gemini-4-neon-high`, 1 attempt, no 429)

- Output: `demi-extra.jpg` (1376x768 JPEG, native, unedited). Source artifact: `C:\Users\jake1\.gemini\antigravity-cli\brain\26cf2f78-5074-48f5-bd1a-0669972951e5\demi_extra_1796645431987.jpg`.
- References staged in this folder for the run (deleted afterwards; both are plain copies): `guide-extra.png` = `../guides/demi-guide-extra.png`, `ref-demi.jpg` = `demi.jpg` (v3 sheet).
- Command: `agy -p "<PROMPT>" --model gemini-4-neon-high --settings '{"permissions":{"allow":["write_file(<worktree>/assets/source/concepts/characters-v3/demi)"]}}' --print-timeout 300s` (run from this folder).

Prompt:

```
IMPORTANT: call your image generation tool EXACTLY ONCE. Do not regenerate, do not retry, do not make variants, do not create helper or temporary images, and do not run shell commands. Read files only with your built-in file tools, not shell commands. Use guide-extra.png and ref-demi.jpg in the current folder. guide-extra.png defines the EXACT camera angle (high 35-degree top-down orthographic view looking down at the character), pose, silhouette proportions, relative scale and placement within the frame, left-to-right order, common horizontal foot baseline, and lighting direction (key light from upper-left front, soft lavender fill from right). It holds TWO figures of the same puppy: (1) LEFT = exact SIDE PROFILE view: nose pointing straight to image-LEFT, body length running horizontally, curled tail at the right end, one long ear hanging on the near side of the head; (2) RIGHT = REAR THREE-QUARTER view: the puppy turned away from the camera so we see mostly the back, rump and curled tail, with the head turned toward image-LEFT and away from us (face hidden, only the back of the head and one long ear visible). CRITICAL: Follow guide-extra.png strictly for the 35-degree top-down camera angle in BOTH figures (we look down onto the top of the head, the back and the curled tail, NOT eye-level), and both figures must face image-LEFT exactly as in guide-extra.png. ref-demi.jpg defines the character identity, colours, proportions and 3D animated film fluffy-fur material style (it shows front, 3/4 and back views of the same puppy; match its head size, ear length, leg length and fur exactly). Canon traits for Demi: small pure-white Maltese-Shih Tzu puppy with big round fluffy head, long drooping ears, black bead eyes, tiny black button nose, tiny pink tongue (only in the side profile, NOT in the rear view), curled fluffy tail resting over the back, four short legs. Pure white fur everywhere: NO markings, NO crescent, NO collar, NO star patterns. Lighting: key light from upper-left front, soft lavender fill from right, matching guide-extra.png shading. Strictly forbid: NO rim light, NO halo or glow extending beyond the silhouette, NO cast shadow on the floor, NO ground circle or ellipse line in the final image (omit the thin ground ellipses shown in guide-extra.png!), NO text, NO dividers, NO borders or frames. Both figures at the exact same scale, feet on one common horizontal baseline, wide empty space between them and wide margins from all edges. Background: flat uniform solid pure green #00FF00 everywhere. Generate ONE image, save it in the current folder as demi-extra.png (or reply with the saved artifact file path and its pixel size), and stop.
```

Visual inspection:
- Camera: top-down 35° read in both figures (top of head, back and curled tail visible). Both face image-LEFT, so no flip was needed.
- Left (side90): profile with the nose to image-left; the far eye edge is slightly visible (a hair toward front-side, as agy itself reported). At card size it reads as a side view, slightly closer to the existing 3/4 column than a strict 90° profile.
- Right (back34): rear three-quarter, face hidden, one long ear and the curled tail on the near side.
- Identity: pure-white fur, long ears, black bead eyes, button nose, pink tongue only in the profile; no markings or collar.
- Lighting/background: no rim light, no floor shadow or ellipse; corner mean RGB `[9.3, 244.3, 9.2]`, max deviation `33/255` (JPEG), keys cleanly.
- Figures are drawn larger in frame than the guide; `build_cards.py` normalizes extra-view height against the base views, so no manual post-processing was applied.
- Build: `python build_cards.py demi` → cols 5, cell 222x213, atlas 1110x1065 (walk rows reuse idle for side90/back34 until the walk strips exist), `demi.webp` 160,934 B.

## 8-Direction Walk Strips — `walk-side90.jpg`, `walk-back34.jpg` (2026-12-07, `agy` CLI `gemini-4-neon-high`, 1 attempt each, no 429)

- Command: `agy -p "<PROMPT>" --model gemini-4-neon-high --settings '{"permissions":{"allow":["write_file(<worktree>/assets/source/concepts/characters-v3/demi)"]}}' --print-timeout 300s` (run from this folder).
- Reference copies staged in this folder for the runs and deleted afterwards: `guide-walk-side90.png` / `guide-walk-back34.png` (= `../guides/demi-walk-{side90,back34}.png`), `ref-demi-extra.jpg` (= `demi-extra.jpg`), `ref-walk-side.jpg` (= `walk-side.jpg`), `ref-walk-back.jpg` (= `walk-back.jpg`).

### walk-side90.jpg (1376x768 JPEG, native, 1 call)

- Source artifact: `brain/9218c3bc-e1b3-417a-8b41-0aac67210dd1/walk_side90_1796646441502.jpg`. No post-processing.
- Inspection: all 4 frames are a left-facing profile with identical head, ears, face and curled tail; leg pairs alternate; camera reads top-down like `demi-extra.jpg`; no rim light/shadow/ellipse; clean `#00FF00`.
- Note: at the standing cell's height the trotting body is a little longer than the standing side90 figure, so the tail reaches ~18 px further right in the walk cells. That widened the atlas cell from 222 to 258 px (`aspect` 1.0423 → 1.2113).

Prompt:

```
IMPORTANT: call your image generation tool EXACTLY ONCE. Do not regenerate, do not retry, do not make variants, do not create helper or temporary images, and do not run shell commands. Read files only with your built-in file tools, not shell commands. Use THREE images in the current folder: guide-walk-side90.png, ref-demi-extra.jpg and ref-walk-side.jpg.
1) guide-walk-side90.png is a 4-frame TROT CYCLE strip in ONE horizontal row of a grey clay proxy puppy. It defines the EXACT camera angle (high 35-degree top-down orthographic view looking down onto the top of the head, the back and the curled tail, NOT eye-level), the facing (ALL 4 frames are a SIDE PROFILE trotting toward image-LEFT, nose pointing left, tail at the right end), the leg pose of each frame (frames 1 and 3 = diagonal leg pairs reaching apart in opposite phases, frames 2 and 4 = passing poses with the legs gathered under the body), proportions, relative scale, placement within the frame, common horizontal foot baseline and lighting direction (key light from upper-left front, soft lavender fill from right).
2) ref-demi-extra.jpg shows Demi: its LEFT figure is the exact side-profile look to reproduce in every frame (same head size, ears, fur, colours and 3D animated film fluffy-fur material).
3) ref-walk-side.jpg is an earlier approved trot strip of the same puppy seen from a three-quarter angle. Use it ONLY for the fur look, leg length and stride size; do NOT copy its viewing angle.
Canon traits for Demi: small pure-white Maltese-Shih Tzu puppy with a big round fluffy head, long drooping ears, black bead eyes, tiny black button nose, tiny pink tongue, curled fluffy tail resting over the back, four short legs. Pure white fur everywhere: NO markings, NO crescent, NO collar, NO star patterns. Keep the head, ears, face and tail IDENTICAL in all 4 frames; only the four legs and a tiny body bob change. Every frame faces image-LEFT in profile: never turn the face toward the camera or to the right, never show the rump end-on.
Lighting: key light from upper-left front, soft lavender fill from right, matching the guide shading. Strictly forbid: NO rim light, NO halo or glow extending beyond the silhouette, NO cast shadow on the floor, NO ground circle or ellipse line (omit the thin ground ellipses shown in the guide!), NO motion lines, NO dust, NO text, NO dividers, NO borders or frames. All 4 puppies at the exact same scale, feet on one common horizontal baseline, clear empty space between them and wide margins from all edges. Background: flat uniform solid pure green #00FF00 everywhere. Generate ONE image, save it in the current folder as walk-side90.png (or reply with the saved artifact file path and its pixel size), and stop.
```

### walk-back34.jpg (1376x768 JPEG, native, 1 call)

- Source artifact: `brain/3b909771-67bd-408c-84a6-1ee99a7c0de3/walk_back34_1796646586479.jpg`. No post-processing.
- Inspection: all 4 frames trot away toward upper image-left, face hidden, one long ear and curled tail consistent; frame 3 shows a lifted hind paw pad (same as `walk-back.jpg`); no rim light/shadow/ellipse; clean `#00FF00`.

Prompt:

```
IMPORTANT: call your image generation tool EXACTLY ONCE. Do not regenerate, do not retry, do not make variants, do not create helper or temporary images, and do not run shell commands. Read files only with your built-in file tools, not shell commands. Use THREE images in the current folder: guide-walk-back34.png, ref-demi-extra.jpg and ref-walk-back.jpg.
1) guide-walk-back34.png is a 4-frame TROT CYCLE strip in ONE horizontal row of a grey clay proxy puppy. It defines the EXACT camera angle (high 35-degree top-down orthographic view looking down onto the back of the head, the back and the curled tail, NOT eye-level), the facing (ALL 4 frames are a REAR THREE-QUARTER view: the puppy trots away from the camera toward the upper image-LEFT, we see the back of its head, one long ear, its back, rump and curled tail; the face is hidden), the leg pose of each frame (frames 1 and 3 = diagonal leg pairs reaching apart in opposite phases, frames 2 and 4 = passing poses with the legs gathered under the body), proportions, relative scale, placement within the frame, common horizontal foot baseline and lighting direction (key light from upper-left front, soft lavender fill from right).
2) ref-demi-extra.jpg shows Demi: its RIGHT figure is the exact rear three-quarter look to reproduce in every frame (same head size, ears, fur, curled tail, colours and 3D animated film fluffy-fur material).
3) ref-walk-back.jpg is an earlier approved trot strip of the same puppy seen straight from behind. Use it ONLY for the fur look, leg length, paw pads and stride size; do NOT copy its viewing angle.
Canon traits for Demi: small pure-white Maltese-Shih Tzu puppy with a big round fluffy head, long drooping ears, curled fluffy tail resting over the back, four short legs. Pure white fur everywhere: NO markings, NO crescent, NO collar, NO star patterns. The face (eyes, nose, tongue) is on the far side and must NOT be visible. Keep the head, ears and tail IDENTICAL in all 4 frames; only the four legs and a tiny body bob change. Every frame faces away toward the upper image-LEFT: never turn the face toward the camera or to the right.
Lighting: key light from upper-left front, soft lavender fill from right, matching the guide shading. Strictly forbid: NO rim light, NO halo or glow extending beyond the silhouette, NO cast shadow on the floor, NO ground circle or ellipse line (omit the thin ground ellipses shown in the guide!), NO motion lines, NO dust, NO text, NO dividers, NO borders or frames. All 4 puppies at the exact same scale, feet on one common horizontal baseline, clear empty space between them and wide margins from all edges. Background: flat uniform solid pure green #00FF00 everywhere. Generate ONE image, save it in the current folder as walk-back34.png (or reply with the saved artifact file path and its pixel size), and stop.
```

### Build

- `python build_cards.py demi` → cols 5, cell 258x213, atlas 1290x1065 (5 rows), `demi.webp` 173,906 B. `SPRITES`: `height .443`, `aspect 1.2113`, `cols 5`, `walk.sole .0516`.
- side90/back34 walk frames are sized to the standing cell (`match_idle`, see `../player/README.md`).

## 2026-12-13 앉은 자세와 옆모습

`demi.jpg`와 `demi-extra.jpg`의 캐릭터를 참조해 OpenAI ImageGen으로 `sit.png`(2172×724, 투명 배경)를 만들었다. 정면에서 뒤까지 45도씩 다섯 자세가 기존 네 걸음 아래 여섯째 행에 들어간다. 기존 두 번째 사선 그림을 쓰던 정측면은 `walk-side90.jpg`에서 발을 모은 두 번째 프레임으로 교체했다. 아래 명령으로 데미만 다시 묶는다.

```sh
python assets/source/concepts/characters-v3/build_cards.py demi --no-preview
```

스프라이트 한 칸은 258×213, 전체 1290×1278이다. 화면에서 보이는 크기는 현재 카메라에 맞춰 월드 높이 0.516을 사용한다. 표정의 눈 좌표는 서 있는 자세와 앉은 자세를 따로 측정했다.

### 생성 지시 원문

Produce a new, original PRODUCTION GAME SPRITE SHEET for the exact tiny white puppy character in these two reference sheets. This is an additional seated turnaround for a three.js game. Match the reference identity and fur rendering scrupulously, but change pose. Ultra wide landscape image, transparent alpha background, one horizontal row, exactly FIVE separate images of the SAME PUPPY. Five evenly spaced full-body centered cutouts in five equal-width columns. Consistent scale, same bottom baseline and air around every puppy, no overlap, no cropped paws or tails, lots of space between. No words or labels anywhere.
In ALL five cells the dog is SITTING on its fluffy little rump, straight side-by-side front paws planted in front, hind legs tucked at sides, looking up a little attentively and calmly as if waiting for its friend. One small soft plumed white tail loosely curls beside the rump on the ground. Character is a miniature white Maltese puppy with a very large round ball head, tiny body, delicate fine smooth white fur, long straight silky floppy rounded ears hanging down, round black bead eyes with one tiny pinlight and tiny black button nose, short muzzle. No collar, accessories, decoration, markings or pink ears. Pearl white in light, delicate cool lavender-grey shadows. Original high quality soft 3D animated film toy-like render matching reference lighting from top left, no outline and no floor, no drop shadows, alpha cut out. Camera is the same for all, ORTHOGRAPHIC from 30 degrees above, so one sees the top of the head and the top of paws.
Rotate only the seated dog 45 degrees to image LEFT between adjacent sprites, an exact turntable. From left to right: 1. Straight FRONT, looking towards us, symmetrical two eyes. 2. FRONT-LEFT three quarter view, nose towards lower left, both eyes. 3. Exact SIDE PROFILE facing left, only ONE eye and one long hanging ear visible, nose silhouette on left, tail on right. 4. REAR-LEFT three quarter, looking away towards upper left, back of head and ears, haunches and tail, ZERO eyes. 5. Straight BACK view, facing away from us, two symmetrical ears, rounded back and rump with tail curled low across the floor. All seated and at matching scale. Do not include standing versions.
