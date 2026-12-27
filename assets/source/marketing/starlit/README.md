# 별의 아이와 데미의 첫걸음

[최신 두 편 재생](../../../../docs/reviews/2026-12-27-t060/index.html#films) · [초판 재생](../../../../docs/reviews/2026-12-27-t059/index.html) · [제작과 검수 기록](../../../../docs/tasks/T059-play-trailer.md) · [모형과 소리의 출처](../../../../docs/art/asset-registry.md)

2026년 12월 27일 초판은 `46dde9ac` 기준이다. [T060 검수본](../../../../docs/qa/2026-12-27-t060-game-polish.md#검수본)은 인물과 길 안내를 고친 `e56b1c98`에서 플레이 화면을 다시 촬영했다. 장면 길이와 소리, 시네마틱 예고편은 초판을 유지했다. 두 편 모두 30초, 한국어 1920×1080, BT.709, H.264와 48kHz 스테레오 AAC를 쓴다. 프레임 번호는 0부터 시작한다. 더빙은 없다.

## 플레이 영상 · 60 fps

로컬 시험 서버에서 한국어와 큰 글씨를 켜고 터치로 진행했다. 800×450 화면을 초당 60번씩 그려 1,800장을 촬영했다. 터치 10번은 실제 입력 위치에 작은 파문으로 표시했다. 각 구간 안에서는 재생 속도를 유지했다.

| 프레임 | 장면 |
| --- | --- |
| 0–221 | 눈을 뜬 별의 아이와 먼저 뛰어가는 데미 |
| 222–410 | 네 신수의 이름을 보고 길 찾기 |
| 411–707 | 솔라와 첫인사, 호숫가 산책 |
| 708–935 | 포무에게 인사하고 화로에서 과자 꺼내기 |
| 936–1187 | 셀렌을 만나 기록석 정리하기 |
| 1188–1487 | 토르스와 첫인사, 별모래 심부름. 1398에서 이동 중 7.5초 생략 |
| 1488–1619 | 태엽 돌리기 |
| 1620–1799 | 성좌의 밤에 모인 네 신수 |

각 첫인사는 120프레임이다. 작업판 세 곳은 화면 아래 688×387 영역을 확대하고 판 밖의 배경만 흐렸다. 마지막은 같은 게임 장면을 3840×2160으로 그려 가운데 무리를 잡았다. 측정 문항, 선택지와 반응이 뜨는 시점, 응답에 따라 달라지는 소품과 소리는 편집에서 제외했다. 회차별 선택 기록은 영상 원본에 포함하지 않는다.

소리는 [마을 연주](../../../../client/src/ui/village-score.ts) 위에 [게임 효과음](../../../../client/src/ui/sfx.ts)을 입력 시각에 맞춰 다시 녹음했다. 이동을 자른 곳에서 겹친 걸음 하나를 덜어 발소리 30개와 작업·도착 소리 14개가 남았다. 배경·걸음·작업을 1, 0.87, 0.78로 섞고 39 Hz 아래를 줄였다.

## 예고편 · 30 fps

| 프레임 | 화면 | 소리 |
| --- | --- | --- |
| 0–131 | 거울 바다의 알에 금이 세 번 간다. 89에서 가까이 보던 껍질을 물 위의 알과 잇는다. | 두 번의 맥박과 균열음, 껍질이 열릴 때 낮은 공명 |
| 132–284 | 눈높이에서 별의 아이를 마주 보고, 데미가 다가올 때 둘 사이로 파고든다. | 두 얼굴 사이에 빛이 맺힐 때 유리 울림 |
| 285–359 | 풀밭을 지나는 둘의 걸음을 따라간다. | 이끼 발소리 다섯 번 |
| 360–623 | 마당, 화로, 서고, 모루에서 각 신수를 66프레임씩 만난다. | 네 인물의 등장에 별도 효과음 없이 선율이 이어진다. |
| 624–719 | 부엉이의 등불 앞에서 데미가 앉고 별빛이 떠오른다. | 음악의 여운을 별길로 잇는다. |
| 720–899 | 둘이 별길을 따라가며 마을과 제목이 드러난다. | 디딤돌에 닿는 발과 마지막 빛의 잔향 |

[거울 바다](sea.py)는 [게임 오프닝 v8](../../cinematics/prelude-v8/build_film.py)의 무대와 동작을 새 카메라로 렌더링했다. [마을](village.js)은 게임의 Three.js 장면에 카메라를 놓고 한 프레임에 48개 시점의 빛을 모아 눈에 초점을 맞췄다. [데미의 움직임](paws.py)은 같은 v8 정점을 게임 모델의 이음새와 맞춘다. [자막과 제목](titles.js)은 마을 구간에 ‘게임 화면 재구성’을 표시한다.

[기존 〈고요한 물결〉](../first-light/score.mjs)의 30초 편곡에 [효과음 트랙](foley.flac)을 더했다. 트랙은 게임의 이끼·돌 걸음과 [유리·공명 소리](../../audio/README.md)를 재생하고 타이밍과 음역을 조정한 48kHz, 24비트 스테레오다. 마지막 제목에는 유리의 잔향을 거꾸로 붙였다.

## 예고편 재촬영

저장소 루트에서 빈 작업 폴더를 사용한다. 게임 의존성, Blender 5.3.1, WebGL 2를 지원하는 Chrome, FFmpeg와 FFprobe로 제작했다. 브라우저 경로는 `ABRAXAS_BROWSER`로 지정할 수 있다. 다음 명령은 중간 프레임과 영상에 같은 이름을 쓴다. 이전 촬영분을 보관하려면 폴더를 달리한다.

```sh
node assets/source/cinematics/prelude-v8/bake.mjs
blender -b --factory-startup --python-exit-code 1 -P assets/source/marketing/starlit/sea.py -- --fps 30 --width 1920 --samples 48 --start 0 --end 285 --out .staging/starlit/sea
blender -b --factory-startup --python-exit-code 1 -P assets/source/marketing/starlit/sea.py -- --fps 30 --width 1920 --samples 48 --start 720 --end 900 --out .staging/starlit/sea
blender -b --factory-startup --python-exit-code 1 -P assets/source/marketing/starlit/paws.py -- .staging/starlit/paws.bin
```

`node scripts/dev-play.mjs 5291 8291`로 로컬 개발 서버를 띄운 뒤 별도 터미널에서 실행한다. [촬영기](capture.mjs)는 첫 화면의 마을과 글꼴이 준비되면 게임 시계를 멈춘다. 게임 진행과 저장이 필요 없다. [인코더](encode.mjs)는 고화질본과 용량을 줄인 판을 각각 `master`와 `mobile`에 쓰고 두 트랙의 길이, 프레임 수, 색 정보와 전체 디코딩을 확인한다.

```sh
node assets/source/marketing/first-light/render.mjs http://127.0.0.1:5291 .staging/starlit --starlit
node assets/source/marketing/starlit/encode.mjs .staging/starlit
node assets/source/marketing/starlit/encode.mjs .staging/starlit --web
```
