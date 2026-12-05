# Demi walk-cycle strips

- Date: 2026-12-05
- Tool: `agy` CLI, model `gemini-4-neon-high` (Gemini 4 Neon), image generation tool inside agy
- Reference: `ref-demi.jpg` (copy of `../../demi.jpg`, the canon turnaround)
- Command form: `agy -p "<PROMPT>" --model gemini-4-neon-high --settings '{"permissions":{"allow":["write_file(<this folder>)"]}}' --print-timeout 300s`
- Status: in the game. `../../build_sprites.py` keys these strips and adds them to `demi.webp` as the walk rows. The front view uses frames 1 and 3 only (the head changes shape in 2 and 4). `walk-back.png` was generated after the quota reset (see the section below). Its steps 1 and 3 lift the same foot, so the builder mirrors step 1 for step 3.

## walk-side.png (1376x768, 1 generation)

Prompt:

> Use your image generation tool with ref-demi.jpg in the current folder as the character reference. Generate ONE image and save it in the current folder as exactly walk-side.png. Read files only with your built-in file tools, not shell commands. Image content: a 4-frame trot-cycle sprite strip of the exact same puppy from the reference (small pure-white Maltese-Shih Tzu puppy, big round fluffy head, long drooping ears, black bead eyes, small black nose, tiny pink tongue, curled fluffy tail, no markings, no collar, no glow), same proportions, fur and 3D animated film rendering style as the reference. Four full-body figures in ONE horizontal row, left to right, all in three-quarter side view facing image-LEFT and trotting toward image-left. Frame 1: front-left leg and hind-right leg stepping forward. Frame 2: legs gathered under the body, body slightly raised. Frame 3: front-right leg and hind-left leg stepping forward. Frame 4: legs gathered under the body. Ears and tail bounce slightly between frames. Each figure has exactly four legs, one tail, two ears. All four figures the same size, evenly spaced with clear empty space between them, fully inside the image with margin from every edge, paws resting on one common horizontal baseline. Background: one flat solid pure green #00FF00 everywhere, no floor, no shadow, no glow, no sparkles, no text, no frame lines or borders. When done, reply with the saved file path and its pixel size.

Flaws:
- Frames 1 and 3 both lead with the near front leg, so the left/right diagonal swap barely reads. Frames 2 and 4 are near-duplicates.
- The background has faint dark-green mottling in the middle and lower bands and faint vertical seams between frames (max deviation 33/255 from #00FF00, which a chroma key can remove).
- Margins are tight: 16 px left, 18 px right. Baseline 564 to 568 px, all figures the same height.

## walk-front.png (1376x768, 1 generation)

Prompt:

> Use your image generation tool with ref-demi.jpg in the current folder as the character reference (use the left, front-facing pose). Generate ONE image and save it in the current folder as exactly walk-front.png. Read files only with your built-in file tools, not shell commands. Image content: a 4-frame trot-cycle sprite strip of the exact same puppy from the reference (small pure-white Maltese-Shih Tzu puppy, big round fluffy head, long drooping ears, black bead eyes, small black nose, tiny pink tongue, curled fluffy tail, no markings, no collar, no glow), same proportions, fur and 3D animated film rendering style as the reference. Four full-body figures in ONE horizontal row, left to right, all in straight FRONT view, facing the viewer and trotting toward the viewer. Frame 1: its left front paw and right hind paw stepping forward (left front paw lifted toward the viewer). Frame 2: legs gathered under the body, body slightly raised. Frame 3: its right front paw and left hind paw stepping forward. Frame 4: legs gathered under the body. Ears bounce slightly between frames. Each figure has exactly four legs, two ears, one tail. All four figures the same size, evenly spaced with clear empty space between them, fully inside the image with a wide margin from every edge, paws resting on one common horizontal baseline. Background: one perfectly flat, uniform, solid pure green #00FF00 everywhere, with no texture, no gradient, no floor, no shadow, no glow, no sparkles, no text, no frame lines, no dividers or borders. When done, reply with the saved file path and its pixel size.

Flaws:
- In frames 1 and 3 the forward paw sits about 17 px below the others (584 vs 567 px), so the baseline is not exactly shared.
- Frame 4 is slightly smaller than the others (head top at 185 px vs about 171 px). In frames 2 and 4 both front paws are bent, which reads more like a hop than a gathered trot.
- The hind legs are mostly hidden behind the front legs, as expected in a front view.

## walk-back.png, first attempt (failed on quota, no image)

Prompt (sent; returned HTTP 429 RESOURCE_EXHAUSTED, quota resets in about 4h49m):

> Use your image generation tool with ref-demi.jpg in the current folder as the character reference (use the right-most pose, seen from behind). Generate ONE image and save it in the current folder as exactly walk-back.png. Read files only with your built-in file tools, not shell commands. Image content: a 4-frame trot-cycle sprite strip of the exact same puppy from the reference (small pure-white Maltese-Shih Tzu puppy, big round fluffy head, long drooping ears, curled fluffy tail, no markings, no collar, no glow), same proportions, fur and 3D animated film rendering style as the reference. Four full-body figures in ONE horizontal row, left to right, all in straight BACK view, seen from directly behind, trotting away from the viewer; the face is not visible, the back of the head, the long ears and the big curled fluffy tail are visible. Frame 1: its left front leg and right hind leg stepping forward (right hind paw lifting). Frame 2: legs gathered under the body, body slightly raised. Frame 3: its right front leg and left hind leg stepping forward (left hind paw lifting). Frame 4: legs gathered under the body. Ears and tail bounce slightly between frames. Each figure has exactly four legs, two ears, one tail. All four figures the same size, evenly spaced with clear empty space between them, fully inside the image with a wide margin from every edge, paws resting on one common horizontal baseline. Background: one perfectly flat, uniform, solid pure green #00FF00 everywhere, with no texture, no gradient, no floor, no shadow, no glow, no sparkles, no text, no frame lines, no dividers or borders. When done, reply with the saved file path and its pixel size.



## walk-back.png (2026-12-05 17:08, 1 generation, 1376x768 JPEG converted to PNG)

Prompt:

> IMPORTANT: call your image generation tool EXACTLY ONCE. Do not regenerate, retry, make variants or helper images, and do not run shell commands. Use ref-demi.jpg in the current folder as the character reference (use its right-most pose, seen from behind). Generate ONE image and save it in the current folder as walk-back.png, then reply with the saved path and its pixel size and stop. Image content: a 4-frame trot-cycle sprite strip of the exact same puppy from the reference (small pure-white Maltese-Shih Tzu puppy, big round fluffy head, long drooping ears, curled fluffy tail, no markings, no collar, no glow), same proportions, fur and 3D animated film rendering style as the reference, seen from directly BEHIND and trotting straight away from the viewer. The face is not visible; the back of the head, the long ears and the curled fluffy tail are visible. Frame 1: right hind paw lifted with its pad toward the viewer, left hind paw down. Frame 2: all four paws gathered under the body. Frame 3: left hind paw lifted with its pad toward the viewer, right hind paw down. Frame 4: all four paws gathered under the body. Ears and tail bounce slightly between frames. Each figure has exactly four legs, two ears, one tail, and the head keeps the same size and shape in every frame. All four figures the same size, evenly spaced with at least 60 px of empty space between them, fully inside the image with a wide margin from every edge, paws on one common horizontal baseline. Background: one perfectly flat solid pure green #00FF00 everywhere. No floor, no shadow, no glow, no sparkles, no text, no frame lines. Nothing cropped.

Flaw: frames 1 and 3 lift the same foot. The builder uses frames [1, 2, 1 mirrored, 4].
