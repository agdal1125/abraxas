# Player walk-cycle strips

- Date: 2026-12-05
- Tool: `agy` CLI, model `gemini-4-neon-high` (Gemini 4 Neon). Reference: `ref-player.jpg` (copy of `../../player.jpg`).
- Command form: `agy -p "<PROMPT>" --model gemini-4-neon-high --settings '{"permissions":{"allow":["write_file(<this folder>)"]}}' --print-timeout 300s`
- Status: in the game. `../../build_sprites.py` keys these strips and adds them to `player.webp` as the walk rows. `walk-back.png` was generated after the quota reset (see the section below). Its steps 1 and 3 lift the same foot, so the builder mirrors step 1 for step 3 (only the legs under the cape, so the back constellation is not reversed).
- Output: agy saved its images as 1376x768 JPEG in its own artifact folder, not here. I converted them to PNG and copied them into this folder. The background is close to #00FF00 but not exact (mean RGB about 10,248,6, with JPEG noise). Chroma keying needs a tolerance.

## Generations used: 4 successful + 1 failed on quota (budget 5)

| File | Generations | Post-processing |
| --- | --- | --- |
| walk-side.png | 3 (one agy call; agy retried twice on its own because the figure faced right) | Picked the 2nd image, mirrored horizontally so it faces image-left |
| walk-front.png | 1 | Frame 3 mirrored in place so it steps with the other foot |
| walk-back.png | 1 failed on quota (HTTP 429), then 1 after the reset | Step 3 mirrors step 1's legs |

Source images (agy artifact folder): `C:/Users/jake1/.gemini/antigravity-cli/brain/25a8a259-579e-40c0-8362-e7aa989bd5d0/walk_side_1796440317307.jpg`, `C:/Users/jake1/.gemini/antigravity-cli/brain/f9869b4b-b407-4b1e-92bf-4e85d885402b/walk_front_1796440841906.jpg`.

## Prompts

### walk-side.png
```
Use your image generation tool with the file ref-player.jpg in the current folder as the character reference. Generate ONE image and save it in the current folder with the exact file name walk-side.png. Read files only with your built-in file tools, not shell commands. Image content: a 4-frame walk-cycle sprite strip of exactly the same character as in ref-player.jpg (the chubby chibi star-child: pearl-white eggshell hood with two round ear bumps on top, night-sky dark face with two golden star eyes and soft pink cheeks, purple nebula on the chest, gold kintsugi crack edges along the shell openings, short arms, stubby round legs), same proportions, colours, materials and 3D-animated-film rendering style, no new accessories. Four full-body figures in ONE horizontal row, left to right, all in three-quarter side view facing image-LEFT (like the middle figure of the reference) and walking toward image-left. Frame 1: right leg stepping forward, heel contact, left leg back. Frame 2: passing pose, legs together under the body, body slightly raised. Frame 3: left leg stepping forward, heel contact, right leg back. Frame 4: passing pose, legs together, body slightly raised. Arms swing gently opposite to the legs. All four figures the same size, evenly spaced with clear empty space between them, fully inside the image with margin from every edge, feet resting on one common horizontal baseline. Background: one flat solid pure green #00FF00 everywhere. No floor, no ground circle, no shadow, no glow ring, no sparkles, no text, no labels, no frame lines. No extra or missing limbs, no deformed faces, nothing cropped. Reply with the saved path and its pixel size.
```
Note: the middle figure in the reference actually faces image-right. agy's 3 attempts (including one from a mirrored reference it made itself) all faced right, and it hit the 300 s timeout before saving.

### walk-front.png
```
IMPORTANT: call your image generation tool EXACTLY ONCE. Do not regenerate, do not retry, do not make variants, do not create helper or temporary images, do not run shell commands. Use the file ref-player.jpg in the current folder as the character reference (use its LEFT figure, the front view). Generate ONE image and save it in the current folder as walk-front.png, then reply with the saved path and its pixel size and stop. Image content: a 4-frame walk-cycle sprite strip of exactly the same character as in ref-player.jpg (chubby chibi star-child: pearl-white eggshell hood with two round ear bumps on top, night-sky dark face with two golden star eyes and soft pink cheeks, purple nebula on the chest, gold kintsugi crack edges along the shell openings, short arms, stubby round legs), same proportions, colours, materials and 3D-animated-film rendering style, no new accessories. Four full-body figures in ONE horizontal row, left to right, all in FRONT view facing the viewer and walking toward the viewer. Frame 1: the character's right leg stepping forward (foot lower and slightly larger), left leg back. Frame 2: passing pose, both feet together under the body, body slightly raised. Frame 3: the character's left leg stepping forward, right leg back. Frame 4: passing pose, feet together, body slightly raised. Arms swing gently opposite to the legs. All four figures the same size, evenly spaced with clear empty space between them, fully inside the image with margin from every edge, feet on one common horizontal baseline. Background: one flat solid pure green #00FF00 everywhere. No floor, no ground circle, no shadow, no glow ring, no sparkles, no text, no frame lines. No extra or missing limbs, no deformed faces, nothing cropped.
```

### walk-back.png (first attempt, failed on quota)
Same structure as the front prompt (call the tool exactly once, ref RIGHT figure = back view), with these changes: the character is seen from behind, there is a golden constellation on the back of the hood and cape, no face is visible, the four figures walk straight away from the viewer, frame 1 steps with the right leg (sole tilted up, visible from behind), frame 3 steps with the LEFT leg, and the spacing and margins are wider.

## Flaws

- walk-side.png: mirrored after generation, so the gold cracks and the constellation are mirrored compared with the canon. The stride is small: frames 1 and 3 differ only a little, and the arm swing is barely visible. Gaps between figures are about 35-60 px, and the edge margins are about 39 px.
- walk-front.png: frame 3 is a mirror of agy's frame 3, so its crack pattern is mirrored. Frames 2 and 4 are almost the same image. The arms hardly swing. Gaps between figures are only about 20 px. The lowest pixel on the contact frames sits about 13 px below the passing frames because the lifted front foot hangs low, so the baseline is not exactly common.
- walk-back.png: frames 1 and 3 lift the same foot (see below).

## walk-back.png (2026-12-05 17:08, 1 generation, 1376x768 JPEG converted to PNG)

Prompt:

> IMPORTANT: call your image generation tool EXACTLY ONCE. Do not regenerate, retry, make variants or helper images, and do not run shell commands. Use ref-player.jpg in the current folder as the character reference (use its RIGHT figure, the back view). Generate ONE image and save it in the current folder as walk-back.png, then reply with the saved path and its pixel size and stop. Image content: a 4-frame walk-cycle sprite strip of exactly the same character as in ref-player.jpg, seen from directly BEHIND (chubby chibi star-child in a pearl-white eggshell hood with two round ear bumps on top, a short pearl-white cape with gold kintsugi crack edges, golden constellation lines on the back of the hood and cape, short arms, stubby round legs). Same proportions, colours, materials and 3D animated film rendering style as the reference, no new accessories. No face is visible. Four full-body figures in ONE horizontal row, left to right, all walking straight AWAY from the viewer. Frame 1: right leg forward, the left foot behind with its sole tilted up toward the viewer. Frame 2: passing pose, both feet together under the body, body slightly raised. Frame 3: left leg forward, the right foot behind with its sole tilted up toward the viewer. Frame 4: passing pose, feet together, body slightly raised. Arms swing gently opposite to the legs. All four figures the same size, evenly spaced with at least 60 px of empty space between them, fully inside the image with a wide margin from every edge, feet on one common horizontal baseline. Background: one perfectly flat solid pure green #00FF00 everywhere. No floor, no shadow, no glow ring, no sparkles, no text, no frame lines. No extra or missing limbs, nothing cropped.

Flaw: frames 1 and 3 lift the same foot. The builder uses frames [1, 2, 1 mirrored, 4].
