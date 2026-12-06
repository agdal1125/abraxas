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
