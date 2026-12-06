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
