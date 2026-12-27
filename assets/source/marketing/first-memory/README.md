# 마을에 온 별의 아이

[한국어 소개 영상](../../../../docs/reviews/2026-12-22-assets/index.html#memory) · [장면별 검사](../../../../docs/qa/2026-12-23-first-memory.md) · [촬영안](../../../../docs/tasks/T044-first-memory.md)

별의 아이가 눈을 뜬다. 물 위로 달려온 데미와 처음으로 눈이 마주친다. 둘은 성소로 걸어가고, 마을에서 저마다 다른 목소리로 인사를 받는다. 2026년 12월 23일에 촬영을 시작해 24일에 [새 인물](../../../../docs/reviews/2026-12-24-cast/index.html)과 초상을 넣은 30초 영상이다. [24초 게임 오프닝](../../cinematics/provenance.md)에서도 같은 데미와 첫인사 장면을 볼 수 있다. [기존 30초 소개 영상](../first-light/README.md)은 비교를 위해 보존한다.

| 시각 | 촬영 | 소리 |
| --- | --- | --- |
| 0~6초 | 진주알의 금을 지나 별의 아이의 얼굴까지 다가간다. | 〈고요한 물결〉의 첫 세 음 사이로 두 번의 맥박과 세 번의 균열이 들린다. |
| 6~9초 | 데미가 달려와 앉는다. 코와 별눈 사이에 빛이 맺힌다. | 발밑의 물결과 첫 만남의 높은 한 음이 길게 남는다. |
| 9~12초 | 가로등 곁을 지나가는 둘과 별의 아이의 대화 초상을 함께 찍는다. | 게임과 같이 두 발이 한 번씩 디딜 때마다 이끼 소리를 한 번 낸다. |
| 12~22초 | 셀렌과 솔라의 대화 사이에 포무의 꿈씨앗과 토르스의 종을 담는다. 한 명당 75프레임이다. | 인물별 신호음 없이 선율이 이어진다. |
| 22~30초 | 문지기령에서 별의 아이로 시선이 옮겨간다. 26.6초에 같은 위치의 눈으로 화면을 잇는다. | 주선율의 마지막 음을 길게 누른 뒤 잔향을 거둔다. |

## 재료

- [거울 바다](shore.py)에서 [v7 조형](../../cinematics/prelude-v7/build_film.py)의 정점, 표면 무늬, 앉은 자세와 수면의 반사를 써서 동작과 카메라를 30fps에 맞춰 다시 계산한다.
- [마을](village.js)은 로컬 개발판의 배경과 Three.js 인물, 대화창과 초상을 사용한다. 카메라·조명·시선·소품 위치는 영상용이다. 배우와 배경이 같은 그림자를 쓰도록 한 뒤 배경만 흐린다. 768×432 화면에서 3D는 3840×2160으로 그리고 대사와 함께 1920×1080으로 촬영한다. 화살표와 선택지는 표시하지 않는다.
- [촬영기](capture.mjs)가 한국어 원문 여섯 줄과 표시 이름을 확인한다. 게임의 첫 화면이 준비되면 진행을 멈추고 별도 시계를 쓴다. 모험을 시작하거나 저장하지 않는다. [마지막 제목](../first-light/film.js)은 첫걸음의 연출에서 안개를 거두고 새로 찍었다.
- [음악](../first-light/score.mjs)은 자체 합성한 〈고요한 물결〉의 30초 편곡이다. [이끼를 밟는 음색](../../../../client/src/ui/sfx.ts)은 게임과 같은 함수로 48kHz에서 따로 녹음한다. 게임에서 마스터로 옮길 때 음량 차이를 보정하고 주인공이 있는 오른쪽으로 조금 치우치게 섞는다. 음성 더빙은 없다.

## 재촬영

저장소 루트에서 실행한다. 게임용 의존성을 먼저 설치한다. Blender 5.2.3, WebGL 2가 되는 Chrome, FFmpeg와 FFprobe를 사용했다. `blender`가 실행 경로에 없으면 `ABRAXAS_BLENDER`와 아래 명령의 이름을 설치 경로에 맞춘다. Chrome은 `ABRAXAS_BROWSER`로 바꿀 수 있다. 중간 산출물에는 비어 있는 경로를 사용한다.

```sh
node assets/source/cinematics/prelude-v7/bake.mjs
blender -b --factory-startup --python-exit-code 1 -P assets/source/marketing/first-memory/shore.py -- --fps 30 --width 1920 --samples 64 --out .staging/sea --start 0 --end 270
npm --prefix client run dev -- --host 127.0.0.1 --port 5281 --strictPort
```

개발 서버가 실행 중인 동안 다른 터미널에서 촬영한다. 촬영 중에 게임 파일을 바꾸면 페이지가 새로 고쳐질 수 있다.

```sh
node assets/source/marketing/first-light/render.mjs http://127.0.0.1:5281 .staging/memory --memory
node assets/source/marketing/first-memory/encode.mjs .staging/sea .staging/memory
node assets/source/marketing/first-memory/encode.mjs .staging/sea .staging/memory --web
```

`first-memory.mp4`는 고화질판, `first-memory-web.mp4`는 검수 페이지용이다. 마을의 바람과 작은 빛은 첫 화면이 준비되는 시간에 따라 위상이 조금 달라질 수 있다. 카메라와 인물의 움직임, 음표와 발소리는 프레임과 표본 시각으로 정한다. 검수용 영상과 사진은 `client/public`에 복사하지 않는다.
