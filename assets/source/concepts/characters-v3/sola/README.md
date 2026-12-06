# Sola (v3 camera-matched turnaround)

- Date: 2026-12-06
- Tool: `agy` CLI, model `gemini-4-neon-high`
- Reference files: `guide.png` (copy of `../guides/sola-guide.png`), `ref-sola.jpg` (copy of `../../characters-v2/sola.jpg`)
- Command form: `agy -p "<PROMPT>" --model gemini-4-neon-high --settings '{"permissions":{"allow":["write_file(C:/Users/jake1/Desktop/abraxas/.claude/worktrees/art-cards-v3/assets/source/concepts/characters-v3/sola)"]}}' --print-timeout 300s`
- Status: **PENDING (blocked on HTTP 429)**. Attempt 1 rejected for failing 35° top-down camera angle & scale; Attempt 2 failed with `HTTP 429 RESOURCE_EXHAUSTED` (quota resets after `3h23m55s`).

## Attempt 1 (rejected, not saved as canon)

- Artifact path (unaccepted): `C:\Users\jake1\.gemini\antigravity-cli\brain\ad519fc6-72ae-4984-9145-7b5a1bd9a36d\sola_turnaround_v3_1796536879836.jpg`

Prompt:

```
IMPORTANT: call your image generation tool EXACTLY ONCE. Do not regenerate, do not retry, do not make variants, do not create helper or temporary images, and do not run shell commands. Read files only with your built-in file tools, not shell commands. Use guide.png and ref-sola.jpg in the current folder. guide.png defines the EXACT camera angle (high 35-degree top-down isometric view looking down at the character), pose, silhouette proportions, relative scale and placement within the frame, left-to-right column order (1st left = straight FRONT view, 2nd middle = 3/4 view facing image-LEFT, 3rd right = straight BACK view), common horizontal foot baseline, and lighting direction (key light from upper-left front, soft lavender fill from right). CRITICAL: Follow guide.png strictly for the 35-degree top-down camera angle (looking down at the top of the head, neck ruff, back, and hooves, NOT eye-level) and ensure the middle 3/4 figure faces image-LEFT. ref-sola.jpg defines the character identity, colours, and 3D animated film fur-and-antler material style. Canon traits for Sola (Dawn-flame fawn deity): tall slender fawn legs with dark hooves (all four legs clearly formed as in guide.png), warm coral-orange body (#FF7A59) with pale cream underbelly and cream fluffy short tail, golden star spots painted on the flank fur (and back of head in back view), fluffy coral-orange dawn-flame mane/ruff around the neck, wide branching golden-cream antlers with a small dark-violet swallowtail constellation pennant tied to the upper antler tine (viewer's upper-right tine in front view, back-right in 3/4 view, viewer's upper-left tine in back view, matching guide.png). Expressive big amber eyes, small black nose, gentle smiling mouth in front and 3/4 views; no face visible in back view. Lighting: key light from upper-left front, soft lavender fill from right, matching guide.png shading. Strictly forbid: NO rim light, NO halo, NO aura, NO glow extending beyond the silhouette, NO floating sparkles or detached flame particles outside the body, NO cast shadow on the floor, NO ground circle or ellipse line in the final image (omit the thin ground ellipses shown in guide.png!), NO text, NO dividers, NO borders or frames. Background: flat uniform solid pure green #00FF00 everywhere. Generate ONE image, reply with the saved artifact file path and pixel size, and stop.
```

Observed flaws (why Attempt 1 was rejected):
- Camera angle is nearly eye-level instead of 35-degree top-down isometric (borrowed `ref-sola.jpg`'s eye-level framing rather than `guide.png` — top of back is not visible in 3/4 view, hooves sit on a near-flat horizontal line instead of isometric ground perspective, head sits too high above neck ruff in front view).
- Vertical scale is far too tall (antlers nearly touch top edge instead of leaving `guide.png`'s ~22% top green margin).
- Surface finish looks slightly smooth/plastic rather than soft fluffy fur.
- Positive notes: middle 3/4 faces image-LEFT, pennant placement and canon traits (coral-orange coat, cream underbelly, golden star spots, dark hooves, clean `#00FF00` background without sparkles/halo/ellipses) were accurate.

## Attempt 2 (failed on HTTP 429 RESOURCE_EXHAUSTED)

- Error: `HTTP 429 / RESOURCE_EXHAUSTED` — `"You have exhausted your capacity on this model. Your quota will reset after 3h23m55s."`
- No image generated.

Prompt sent:

```
IMPORTANT: call your image generation tool EXACTLY ONCE. Do not regenerate, do not retry, do not make variants, do not create helper or temporary images, and do not run shell commands. Read files only with your built-in file tools, not shell commands. Use guide.png and ref-sola.jpg in the current folder. Paint directly onto the exact silhouettes, pixel positions, relative sizes, and steep 35-degree top-down isometric camera perspective of guide.png. CRITICAL CAMERA & SCALE RULE: Strictly lock the camera angle, framing, and proportions to guide.png — do NOT copy ref-sola.jpg's eye-level camera or tall framing! Just like guide.png, leave a wide empty green margin (~22% of image height) above the antlers, and keep the figures at the exact same compact size and ground positions as guide.png. Because of the steep 35-degree downward angle in guide.png: in the 1st FRONT view we look down at the forehead, antlers, and neck ruff; in the 2nd 3/4 view facing image-LEFT we clearly look down onto Sola's upper back/spine and see the hind hooves higher on screen than the front hooves; in the 3rd BACK view we look down at the back of the head, ruff, and rump. Use ref-sola.jpg ONLY for Sola's colours, character details, and soft 3D animated film fluffy-fur material style (NOT its eye-level pose). Canon traits for Sola: tall slender fawn legs with dark hooves, warm coral-orange soft fluffy fur (#FF7A59) with pale cream underbelly and short cream tail, golden star spots on the flank fur (and back of head in back view), fluffy coral-orange dawn-flame mane/ruff around neck, wide branching golden-cream antlers with a small dark-violet swallowtail constellation pennant tied to the upper antler tine exactly where the pennant sits in guide.png (viewer's upper-right tine in front view, back-right in 3/4 view, viewer's upper-left tine in back view). Big amber eyes, small black nose, gentle smiling mouth in front and 3/4 views; no face in back view. Lighting: key light from upper-left front, soft lavender fill from right, matching guide.png shading. Strictly forbid: NO rim light, NO halo, NO aura, NO glow extending beyond the silhouette, NO floating sparkles or detached flame particles, NO cast shadow on the floor, NO ground circle or ellipse line (omit the thin ground ellipses in guide.png!), NO text, NO dividers, NO borders. Background: flat uniform solid pure green #00FF00 everywhere. Generate ONE image, reply with the saved artifact file path, and stop.
```
