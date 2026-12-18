# T036 · 중간 각도 원화 후보

2026-12-18 KST에 agy CLI의 `gemini-4-neon-high`와 내장 이미지 생성 도구를 사용했다. 프롬프트에는 Nano Banana 3를 지정했다. 도구 응답에 이미지 모델의 버전과 시드는 없었다. Gemini 웹에서 만든 파일은 없다.

시점은 위에서 35°로 내려다보는 정사영이다. [기존 가이드 생성기](../characters-v3/guides/build_guides.py)의 `render_sheet`에 `COL_X_4`와 왼쪽 22.5°·67.5°·112.5°·157.5°를 적용했다. 셀렌은 화면 가장자리에서 꼬리가 잘려 정사영 크기와 열 간격을 1.32배로 늘리고 픽셀 배율을 다시 계산했다. `ref-이름.jpg`는 [정본](../characters-v2/)의 같은 이름 파일을 복사해 입력했다.

세 파일 모두 1344×756 JPEG다. 크로마키 제거, 자세 보간, 좌우 반전이나 재압축을 하지 않은 생성 원본이다. 세 후보 모두 이전 그림과 눈·귀·꼬리의 연결이 고르지 않아 게임용 시트에 넣지 않았다. 이 폴더는 검토 자료이며 클라이언트 빌드에는 포함되지 않는다.

| 대상 | 요청 | 성공 | 실패 | 제한 응답 |
| --- | --- | --- | --- | --- |
| 주인공 | 1 | 1 | 0 | 없음 |
| 데미 | 2 | 1 | 1회, 일시적인 처리 용량 부족으로 HTTP 503 | 429 없음 |
| 셀렌 | 1 | 1 | 0 | 없음 |

## 주인공

[3D 가이드](guide-player.png) · [외형 정본](../characters-v2/player.jpg) · [생성 원본](player-midpoints-v1.jpg)

두 번째 각도에 먼 쪽 눈이 남는다. 3열과 4열은 후드와 망토의 방향을 보는 자료로 썼다.

```text
IMPORTANT: call your image generation tool EXACTLY ONCE. Use Nano Banana 3. Do not retry, make variants, use shell commands, browse, edit source files, or create helper images. Read only the TWO pictures in the current directory with your built-in tools. Please paint ONE sprite turnaround image for my original game. guide-player.png is the strict orthographic camera, pose, spacing, key light and angle guide. Keep the exact four poses, each centered in its quarter in a horizontal row. The camera looks DOWN at the top of the head and shoulders by 35 degrees. Starting from facing the viewer, rotate to image LEFT. Column one faces 22.5 degrees left of front (subtle turn, both eyes visible). Column two faces 67.5 degrees left of front (almost side left, far eye occluded). Column three faces 112.5 degrees (slightly beyond side left, mostly back hood). Column four faces 157.5 degrees (near back with leftward turn, no face visible). Keep the same foot baseline, full body, clear separation and generous margins. ref-player.jpg defines identity and painted material only, not poses or layout. A small genderless awakened egg spirit with two small rounded bumps on a pearl-ivory eggshell hood, irregular fine gold kintsugi along the opening, deep navy night-sky face with warm gold starry eyes, soft lavender nebula inside chest, short cape with delicate gold constellations on back, tiny rounded feet. No hair, skin or human features. Same proportion, colours and neutral expression in all poses. Soft single upper left front key light, subtle lavender fill. Absolutely NO rim light, NO floor shadow, no ground circles, no background glow, no scenery, no outlines, no lettering, no frame lines. Background perfectly solid pure green #00FF00 everywhere. Wide landscape canvas. Return just original generated file path and pixel dimensions or exact error and reset time. No other work.
```

## 데미

[3D 가이드](guide-demi.png) · [외형 정본](../characters-v2/demi.jpg) · [생성 원본](demi-midpoints-v1.jpg)

옆을 보는 2열에서 양쪽 눈이 보이고 3열 주둥이가 들린다. 자세 사이에 보폭과 귀 길이가 달라진다.

```text
IMPORTANT: call your image generation tool EXACTLY ONCE. Use Nano Banana 3. No retries, no variations, no shell commands, do not edit source files or create helper images. Use just TWO reference images in this folder with your built-in tools. Paint one original game character turnaround on solid chroma green. guide-demi.png is the STRICT camera angle (orthographic 35 degrees looking DOWN), exact rotations, pose, four-column layout, foot level and lighting reference. ref-demi.jpg defines character identity, colours and porcelain-velvet material ONLY. The same pure white baby puppy in FOUR separated full-body views in ONE horizontal row, body and face each turned to image LEFT from facing us. From left to right: (1) 22.5 degrees from front, slight turn left, both eyes; (2) 67.5 degrees from front, near side profile, one eye; (3) 112.5 degrees from front, just beyond profile, back of head more prominent, snout almost hidden; (4) 157.5 degrees from front, almost rear view, back of head and back, no face. Smooth plain white, short-legged, big round head, single wide drooping ear on each side with rounded edges, black bead eyes, black button nose, tiny pink tongue, plump curving tail curling up over the back. No collar, motifs, stars, clothing, hair tufts or fur clumps. Same size, proportions, posture standing neutrally on four feet, same common baseline and generous margins. Soft single upper-left front key light with lavender reflected shade. NO rim lighting, NO halo, NO ground shadow, NO ground rings, no highlights outside body, no letters, no labels, no panel lines. Entire background solid pure green #00FF00 to all edges. Return just original generated file path and dimensions or exact error and reset time and stop.
```

## 셀렌

[3D 가이드](guide-selen.png) · [외형 정본](../characters-v2/selen.jpg) · [생성 원본](selen-midpoints-v1.jpg)

첫 칸에서 단안경 테가 겹치고 2열과 3열의 꼬리 부피가 다르다. 긴 귀와 꼬리의 회전 반경을 보는 데 썼다.

```text
IMPORTANT: call your image generation tool EXACTLY ONCE. Use Nano Banana 3. No retries, no variations, no shell commands, do not edit source files or create helper images. Use just TWO reference images in this folder with your built-in tools. Paint one original game character turnaround on solid chroma green. guide-selen.png is the STRICT camera angle (orthographic 35 degrees looking DOWN), exact rotations, pose, four-column layout, foot level and lighting reference. ref-selen.jpg defines character identity, colours and porcelain-velvet material ONLY. The same short, stylized two-legged indigo fox spirit in FOUR separated full-body views in ONE horizontal row, body and face each turned to image LEFT from facing us. From left to right: (1) 22.5 degrees from front, slight turn left, both eyes; (2) 67.5 degrees from front, near side profile, one eye; (3) 112.5 degrees from front, just beyond profile, back of head more prominent, snout almost hidden; (4) 157.5 degrees from front, almost rear view, back of head and back, no face. Midnight violet fur, lavender chest patch, fine sparse gold star constellations on tail, two tall triangular ears with pink inner fur, white crescent on brow, a small circular brass monocle above one eye, large curled bushy galactic tail behind hips. Tiny black nose with a light muzzle and a relaxed, clever expression. No clothing or extra objects. Same size, proportions, posture standing neutrally upright on two feet with arms relaxed at sides, same common baseline and generous margins. Soft single upper-left front key light with lavender reflected shade. NO rim lighting, NO halo, NO ground shadow, NO ground rings, no highlights outside body, no letters, no labels, no panel lines. Entire background solid pure green #00FF00 to all edges. Return just original generated file path and dimensions or exact error and reset time and stop.
```
