# Player (v3 camera-matched turnaround & walk strips)

- Date: 2026-12-06
- Tool: `agy` CLI, model `gemini-4-neon-high`
- Reference files: `guide.png` (copy of `../guides/player-guide.png`), `ref-player.jpg` (copy of `../../characters-v2/player.jpg`)
- Command form: `agy -p "<PROMPT>" --model gemini-4-neon-high --settings '{"permissions":{"allow":["write_file(C:/Users/jake1/Desktop/abraxas/.claude/worktrees/art-cards-v3/assets/source/concepts/characters-v3/player)"]}}' --print-timeout 300s`
- Status: `player.jpg` generated and passed visual inspection. Walk strips (`walk-front`, `walk-side`, `walk-back`) pending — stopped on HTTP 429 during `sola` retry.

## player.jpg (1376x768 JPEG, 1 attempt)

- Native output preserved as `player.jpg` (source artifact: `C:\Users\jake1\.gemini\antigravity-cli\brain\3ac3f3a6-b55f-43c7-b9c1-a4aed930b5fb\player_1796536629543.jpg`).

Prompt:

```
IMPORTANT: call your image generation tool EXACTLY ONCE. Do not regenerate, do not retry, do not make variants, do not create helper or temporary images. Read files only with your built-in file tools, not shell commands. Use guide.png and ref-player.jpg in the current folder. guide.png defines the EXACT camera angle (high 35-degree top-down isometric view looking down at the character), pose, silhouette proportions, relative scale, left-to-right column order (1st left = straight FRONT view, 2nd middle = 3/4 view facing image-LEFT, 3rd right = straight BACK view), common horizontal foot baseline, and lighting direction (key light from upper-left front, soft lavender fill from right). CRITICAL: Follow guide.png strictly for the 35-degree top-down camera angle (looking down at the top of the head and shoulders, NOT eye-level) and ensure the middle 3/4 figure faces image-LEFT exactly as in guide.png (ignore that ref-player.jpg's middle figure faces right). ref-player.jpg defines the character identity, colours, and 3D animated film porcelain-and-velvet material style. Canon traits for Star-Child: smooth pearl-ivory eggshell hood and short cape with gold kintsugi crack rims along the shell openings, two small rounded ear-bumps on top of the hood, deep night-sky void face with two warm golden starlight dot eyes, glowing lavender-purple nebula core inside the dark chest opening, small stubby arms and small round legs/feet. In the right-most BACK view, show delicate golden constellation lines/stars on the back of the pearl-ivory hood and cape, with no face visible. NO human skin, NO hair, NO gender cues. Lighting: key light from upper-left front, soft lavender fill from right, matching guide.png shading. Strictly forbid: NO rim light, NO halo or glow extending beyond the silhouette, NO cast shadow on the floor, NO ground circle or ellipse line in the final image (omit the thin ground ellipses shown in guide.png!), NO text, NO dividers, NO borders or frames. Background: flat uniform solid pure green #00FF00 everywhere. Generate ONE image, save it in the current folder as player.png (or reply with the saved file path and its pixel size), and stop.
```

Visual inspection & observed flaws:
- Camera angle: true 35-degree top-down isometric view matching `guide.png` across all three views.
- Direction: middle 3/4 view cleanly faces image-LEFT (correcting `ref-player.jpg`'s right-facing middle figure).
- Canon traits: pearl-ivory eggshell hood/cape with gold kintsugi crack rim, two ear-bumps, night-sky void face with two golden starlight dot eyes, lavender nebula core inside chest, small legs/feet, golden constellation lines on back of hood/cape, no human skin/hair/gender cues.
- Lighting & background: key light from upper-left front, soft lavender fill from right, no rim light, no halo outside silhouette, no floor shadow, no ground ellipse lines. Background is solid green (corner mean RGB `[8.3, 242.0, 8.1]`, max deviation `32/255` from `#00FF00` due to JPEG compression; chroma-keyable with tolerance).
- Scale: figures sit slightly taller/larger in the frame than `guide.png` (top margin slightly tighter), though proportions and mutual scale across the 3 views are consistent.

## walk-front / walk-side / walk-back

- Not yet generated (blocked by HTTP 429 quota exhaustion during `sola` retry; reset wait `3h23m55s`). Reference files `guide-walk-front.png`, `guide-walk-side.png`, `guide-walk-back.png` are staged in this folder.

## Walk-Cycle Strips (2026-12-06, Antigravity `image-generator` / `gemini-4-neon-high`, 1 attempt each)

- **`walk-front.jpg`** (`player_walk_front_sprite_1796549428774.jpg`, 1376x768 JPEG): References `guides/player-walk-front.png` + `player.jpg` (left view). All 4 frames clean: alternating left/right stride + raised passing poses, identical hood/eyes/nebula, clean `#00FF00` background.
- **`walk-side.jpg`** (`player_walk_side_sprite_1796549489522.jpg`, 1376x768 JPEG): References `guides/player-walk-side.png` + `player.jpg` (middle 3/4 left-facing view). Frames 1–3 exact (contact-L, passing, contact-R); Frame 4 head turned right, so `build_cards.py` remaps `("player", "side") -> (0, 1, 2, 1)` reusing Frame 2 for the second passing pose.
- **`walk-back.jpg`** (`player_walk_back_strip_1796549549172.jpg`, 1376x768 JPEG): References `guides/player-walk-back.png` + `player.jpg` (right back view). All 4 frames clean: alternating back steps + passing poses, consistent gold constellation markings on head/cape, no face visible.

## 8-Direction Extra Views (2026-12-06, Antigravity `image-generator` / `gemini-4-neon-high`, 1 attempt)

- **`player-extra.png`** (derived from `player_extra_v3_1796562381753.jpg`, 1376x768 PNG): References `guides/player-guide-extra.png` + `player.jpg`. Right column (`back34`, -135°) matched directly; left column (`side90`) generated facing +90° right profile on symmetric character, so left half was horizontally flipped (`x=0..688`) to face -90° left cleanly without re-rolling. `walk-side90` and `walk-back34` queued after quota reset.

## 8-Direction Walk Strips — `walk-side90.jpg`, `walk-back34.jpg` (2026-12-07, `agy` CLI `gemini-4-neon-high`)

- Command: `agy -p "<PROMPT>" --model gemini-4-neon-high --settings '{"permissions":{"allow":["write_file(<worktree>/assets/source/concepts/characters-v3/player)"]}}' --print-timeout 300s` (run from this folder). No HTTP 429 in this batch; two calls hit HTTP 503 `No capacity available for model gemini-3.1-flash-image` and produced no image.
- Reference copies staged in this folder for the runs and deleted afterwards: `guide-walk-side90.png` / `guide-walk-back34.png` (= `../guides/player-walk-{side90,back34}.png`), `ref-player-extra.png` (= `player-extra.png`), `ref-walk-side.jpg` (= `walk-side.jpg`), `ref-walk-back.jpg` (= `walk-back.jpg`).

### walk-side90.jpg (1376x768 JPEG, native; 3 calls: 503 → rejected → used)

- Call 1 (21:12): HTTP 503, no image. Same prompt as call 2.
- Call 2 (21:14): `brain/4b4e1adf-ab43-4939-9cc3-8fdbe4c634d0/walk_side90_1796645714624.jpg` — **rejected**: tall humanoid body with long legs, frames 2 and 4 drawn from the back, eye-level camera. Identity broken. Not kept.
- Call 3 (21:16): `brain/30ae23b1-63cc-46b7-8115-d023723b360a/walk_side90_1796645847186.jpg` — **used** as `walk-side90.jpg`. Chibi proportions and identity correct. Defects: frames 2 and 4 face image-right; frame 3 has the face to image-left but the chest nebula on the trailing (right) side; camera is closer to eye level than the guide (it matches the side90 figure in `player-extra.png`, so standing and walking cells agree).
- Post-processing in `build_cards.py` (source file untouched): `WALK_FRAME_MIRROR[("player", "side90")] = (1, 3)` mirrors frames 2 and 4 inside their own columns (left-right symmetric character, `player-extra.png` precedent); `WALK_FRAME_ORDER[("player", "side90")] = (0, 1, 0, 3)` replaces defective frame 3 with frame 1. Both contact cells are therefore the same frame; the two passing cells differ.

Call 1/2 prompt:

```
IMPORTANT: call your image generation tool EXACTLY ONCE. Do not regenerate, do not retry, do not make variants, do not create helper or temporary images, and do not run shell commands. Read files only with your built-in file tools, not shell commands. Use guide-walk-side90.png and ref-player-extra.png in the current folder. guide-walk-side90.png is a 4-frame WALK CYCLE strip in ONE horizontal row. It defines the EXACT camera angle (high 35-degree top-down orthographic view looking down at the top of the head and shoulders, NOT eye-level), the SIDE PROFILE facing (every frame faces straight image-LEFT), the leg pose of each frame (frames 1 and 3 = contact poses with opposite feet stepping forward, frames 2 and 4 = passing poses with the legs together), silhouette proportions, relative scale, placement within the frame, common horizontal foot baseline and lighting direction (key light from upper-left front, soft lavender fill from right). ref-player-extra.png defines the character identity: use its LEFT figure (the side profile facing image-LEFT) as the exact look of every frame: same head size, same hood, same cape, same colours and the same 3D animated film porcelain-and-velvet material. Canon traits for Star-Child: smooth pearl-ivory eggshell hood and short cape with gold kintsugi crack rims along the shell openings, two small rounded ear-bumps on top of the hood, deep night-sky void face with a warm golden starlight dot eye (in profile only one eye shows, near the left edge of the face), glowing lavender-purple nebula core inside the dark chest opening, small stubby arms and small round legs/feet, delicate golden constellation lines on the hood and cape. NO human skin, NO hair, NO gender cues. Keep the head, hood, eye and cape IDENTICAL in all 4 frames; only the legs, the arms and a tiny body bob change. Every frame must face image-LEFT; do not turn any head toward the camera or to the right. Lighting: key light from upper-left front, soft lavender fill from right, matching the guide shading. Strictly forbid: NO rim light, NO halo or glow extending beyond the silhouette, NO cast shadow on the floor, NO ground circle or ellipse line (omit the thin ground ellipses shown in the guide!), NO motion lines, NO text, NO dividers, NO borders or frames. All 4 figures at the exact same scale, feet on one common horizontal baseline, clear empty space between figures and wide margins from all edges. Background: flat uniform solid pure green #00FF00 everywhere. Generate ONE image, save it in the current folder as walk-side90.png (or reply with the saved artifact file path and its pixel size), and stop.
```

Call 3 prompt:

```
IMPORTANT: call your image generation tool EXACTLY ONCE. Do not regenerate, do not retry, do not make variants, do not create helper or temporary images, and do not run shell commands. Read files only with your built-in file tools, not shell commands. Use THREE images in the current folder: guide-walk-side90.png, ref-player-extra.png and ref-walk-side.jpg.
1) guide-walk-side90.png is a 4-frame WALK CYCLE strip in ONE horizontal row of a grey clay proxy. It defines the EXACT camera angle (high 35-degree top-down orthographic view looking down onto the top of the big round head, NOT eye-level), the facing (ALL 4 frames are a strict SIDE PROFILE walking toward image-LEFT), the leg pose of each frame (frames 1 and 3 = contact poses with opposite feet stepping forward, frames 2 and 4 = passing poses with the legs together), the squat chibi proportions, relative scale, placement within the frame, common horizontal foot baseline and lighting direction (key light from upper-left front, soft lavender fill from right).
2) ref-player-extra.png shows the character Star-Child: its LEFT figure is the exact side-profile look to reproduce in every frame (same hood, cape, colours and 3D animated film porcelain-and-velvet material).
3) ref-walk-side.jpg is an earlier approved walk strip of the same character seen from a different (three-quarter) angle. Use it ONLY for the body proportions, leg length and stride size; do NOT copy its viewing angle.
Proportions are critical: a squat chibi toddler shape. The round hooded head is about as tall as the whole body below it; the body is a small rounded egg under a short cape; the legs are very short stubby round legs (about one fifth of the total height) with small round feet and no visible knees; small stubby arms. Do NOT draw a tall humanoid body, long legs, a slim torso or a small head.
Canon traits for Star-Child: smooth pearl-ivory eggshell hood and short cape with gold kintsugi crack rims along the shell openings, two small rounded ear-bumps on top of the hood, deep night-sky void face with a warm golden starlight dot eye (in profile only one eye shows, near the left edge of the face opening), glowing lavender-purple nebula core inside the dark chest opening, delicate golden constellation lines on the hood and cape. NO human skin, NO hair, NO gender cues.
Keep the head, hood, face opening, eye and cape IDENTICAL in all 4 frames; only the stubby legs, the arms and a tiny body bob change. Every frame faces image-LEFT in profile: never show the back, never turn the face toward the camera or to the right.
Lighting: key light from upper-left front, soft lavender fill from right, matching the guide shading. Strictly forbid: NO rim light, NO halo or glow extending beyond the silhouette, NO cast shadow on the floor, NO ground circle or ellipse line (omit the thin ground ellipses shown in the guide!), NO motion lines, NO text, NO dividers, NO borders or frames. All 4 figures at the exact same scale, feet on one common horizontal baseline, clear empty space between figures and wide margins from all edges. Background: flat uniform solid pure green #00FF00 everywhere. Generate ONE image, save it in the current folder as walk-side90.png (or reply with the saved artifact file path and its pixel size), and stop.
```

### walk-back34.jpg (1376x768 JPEG, native; 2 calls: 503 → used)

- Call 1 (21:20): HTTP 503, no image.
- Call 2 (21:22): `brain/61c61529-9fd1-4296-bc53-ad97e220301d/walk_back34_1796646200020.jpg` — **used** as `walk-back34.jpg`, no post-processing. All 4 frames face away toward upper image-left, face and nebula hidden, hood/ear-bumps/constellations consistent, true 35° top-down camera, no rim light/shadow/ellipse.
- Observed: these frames follow the guide's 35° camera more closely than the back34 figure in `player-extra.png`, so the head reads slightly larger in the walk cells than in the standing back34 cell. Walk frames are scaled to the standing cell's height (`match_idle`), so the baseline and card height stay unchanged.

Prompt (both calls):

```
IMPORTANT: call your image generation tool EXACTLY ONCE. Do not regenerate, do not retry, do not make variants, do not create helper or temporary images, and do not run shell commands. Read files only with your built-in file tools, not shell commands. Use THREE images in the current folder: guide-walk-back34.png, ref-player-extra.png and ref-walk-back.jpg.
1) guide-walk-back34.png is a 4-frame WALK CYCLE strip in ONE horizontal row of a grey clay proxy. It defines the EXACT camera angle (high 35-degree top-down orthographic view looking down onto the top and back of the big round head, NOT eye-level), the facing (ALL 4 frames are a REAR THREE-QUARTER view: the character walks away from the camera toward the upper image-LEFT, we see its back and the back of its hood, the face is hidden), the leg pose of each frame (frames 1 and 3 = contact poses with opposite feet stepping forward, frames 2 and 4 = passing poses with the legs together), the squat chibi proportions, relative scale, placement within the frame, common horizontal foot baseline and lighting direction (key light from upper-left front, soft lavender fill from right).
2) ref-player-extra.png shows the character Star-Child: its RIGHT figure is the exact rear three-quarter look to reproduce in every frame (same hood, ear-bumps, cape, golden constellation lines, colours and 3D animated film porcelain-and-velvet material).
3) ref-walk-back.jpg is an earlier approved walk strip of the same character seen straight from behind. Use it ONLY for the body proportions, leg length and stride size; do NOT copy its viewing angle.
Proportions are critical: a squat chibi toddler shape. The round hooded head is about as tall as the whole body below it; the body is a small rounded egg under a short cape; the legs are very short stubby round legs (about one fifth of the total height) with small round feet and no visible knees; small stubby arms. Do NOT draw a tall humanoid body, long legs, a slim torso or a small head.
Canon traits for Star-Child seen from behind: smooth pearl-ivory eggshell hood and short cape with gold kintsugi crack rims along the cape hem, two small rounded ear-bumps on top of the hood, delicate golden constellation lines and small stars on the back of the hood and cape. The face and chest nebula are on the far side and must NOT be visible. NO human skin, NO hair, NO gender cues.
Keep the head, hood, ear-bumps and cape IDENTICAL in all 4 frames; only the stubby legs, the arms and a tiny body bob change. Every frame faces away toward the upper image-LEFT: never show the face, never turn toward the camera or to the right.
Lighting: key light from upper-left front, soft lavender fill from right, matching the guide shading. Strictly forbid: NO rim light, NO halo or glow extending beyond the silhouette, NO cast shadow on the floor, NO ground circle or ellipse line (omit the thin ground ellipses shown in the guide!), NO motion lines, NO text, NO dividers, NO borders or frames. All 4 figures at the exact same scale, feet on one common horizontal baseline, clear empty space between figures and wide margins from all edges. Background: flat uniform solid pure green #00FF00 everywhere. Generate ONE image, save it in the current folder as walk-back34.png (or reply with the saved artifact file path and its pixel size), and stop.
```

### Build

- `python build_cards.py player` → cols 5, cell 196x300, atlas 980x1500 (5 rows), `player.webp` 254,054 B. `SPRITES` row unchanged except `cols: 5`: `height .743`, `aspect .6533`, `walk.sole .0367`.
- `build_cards.py` change: side90/back34 walk strips are sized from the standing cell's pixel height × the guide's walk/stand ratio (`match_idle`). Without it the raw guide density made the side90 walk frames ~8% taller than the height-clamped standing cell and pushed the feet below the baseline (cell 314 px, height .778, sole .0796).

## 깨어나는 동작과 별을 건네는 동작

2026-12-13. 이 캐릭터의 정면 원화 `player.jpg`를 참조해 OpenAI ImageGen에서 투명 배경의 다섯 자세를 새로 그렸다. `wake.png`의 순서는 눈을 감고 앉기, 눈뜨기, 일어서기, 두 손을 모으기, 별 건네기다. 첫 대사와 선택이 모두 끝난 뒤의 고백 장면에서만 쓴다. 답에 따라 표정을 바꾸지 않는다.

기존 빌드 도구가 이 다섯 자세를 마지막 열에 패킹한다. 폭 1176, 높이 1500이며 셀은 196×300이다. 발 기준선과 기존 다섯 방향, 네 보행 프레임은 공유한다. 화면에서는 현재 마을에 맞춘 주인공 높이 0.884를 쓴다.

```sh
python assets/source/concepts/characters-v3/build_cards.py player
```

### 생성 지시문

Create a high-end game sprite animation strip of our exact original pearl egg mascot from the provided reference. One single landscape horizontal row of FIVE clean fully separate complete figures with transparent space in between, each with the same front-facing camera and same scale. Wide 3.6:1 frame. Each of the five sprites is a different pose of the FRONT VIEW ONLY of the same character (leftmost character in reference). This is NOT a turnaround: ALL look straight towards us. Orthographic view from 28 degrees above so we see the top of the big round hood and the tops of the tiny feet. Fixed camera, feet aligned along a common ground baseline with transparent padding. No floor, no shadows outside the characters, no background, no text, numbers, labels or grid.
This is a little NONHUMAN fantasy creature. Match the reference completely. Same giant round ivory eggshell hood with two little smooth pearl ears on top, jagged face opening with tiny gold kintsugi cracks, a deep indigo night-sky face surrounded by a thin gold trim, very subtle tiny nose and mouth, enormous dark honey amber eyes with 4-point golden star catchlights when open, deep violet belly full of tiny stars and a lavender nebula, miniature ivory cracked eggshell scalloped cape, tiny pearl mitten-like arms, two tiny cream paws, no fingers. Soft painterly three dimensional finish with gentle studio lighting from upper left, luxurious warm porcelain and luminous galaxy, lavender shadow. No skin or hair. Same hood width and same head proportions on every pose, the head is HALF the entire standing body height.
Five distinct key poses for a heartfelt cinematic. From left to right. 1. WAKING. Seated on ground, little feet out in front, hands resting low, head dipped slightly down, BOTH EYES FULLY CLOSED like two soft dark curved lines. 2. AWAKE. Same sitting pose, feet out, raising head a little, both big amber eyes now OPEN, starry sparkle. 3. RISING. Crouched with head slightly bowed and arms reaching down beside legs to stand, both eyes open, feet flat, knees bent, between sitting and standing. 4. A WISH. Standing fully, two little ivory mitten hands held TOGETHER in front over the violet glow in the belly, eyes closed peacefully. 5. OFFERING. Standing fully with both eyes open, the two hands extend gently forward, palms up and cradling a single very small glowing four-point golden star between them, still in front of belly. Keep the star inside the silhouette. No scattered sparkles outside the figures. Beautiful clean and consistent cutouts of all FIVE FULL characters at equal horizontal intervals, no cropping.
