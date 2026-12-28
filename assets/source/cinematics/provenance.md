# 오프닝 영상 출처 · `prelude-v9`

2026-12-28 · [24초 오프닝](../../../client/public/cinematics/prelude-v9.mp4) · [첫 프레임](../../../client/public/cinematics/prelude-v9.png) · [첫인사](../../../client/public/cinematics/prelude-v9-meeting.webp) · [소리 출처](../../../client/public/cinematics/prelude-v9-credits.txt) · [장면 비교](../../../docs/reviews/2026-12-27-t063/index.html) · [검수](../../../docs/qa/2026-12-28-t063-prelude.md)

## T063 · 물이 먼저 기억한다

[촬영 코드](prelude-v9/build_film.py)는 [v8](prelude-v8/)의 인물과 바다, 게임 속 T056 데미와 별의 아이를 쓴다. 코끝에서 시작한 빛이 알 안에서 별자리로 돌아오고, 두 얼굴 사이에서 다시 켜진다. 거울 바다 위에 발이 닿는 지점마다 파문을 냈다. Blender 5.3 Cycles와 Metal, 40샘플로 0~575를 모두 렌더링했다. 타이틀은 v4의 완성 글자를 21초부터 0.85초에 걸쳐 드러낸다. [링크 그림](../../../client/public/og.jpg)은 T057을 유지한다.

- 1280×720, 24fps, 24초, H.264 High `yuv420p`, 색 변환 행렬 `smpte170m`, 2패스 2700k, faststart. 8,708,840 B. SHA-256 `905ea6556fef56b497e20748a24cc5cf7001ba01bfa56ebe4edec6f62456b634`.
- 대기 화면은 0번에서 추출한 800×450 PNG, 260,009 B다. 대체 화면은 392번의 1280×720 WebP, 59,790 B다.
- 〈고요한 물결〉과 효과음은 기존 [게임 음원 생성 코드](../marketing/first-light/score.mjs)를 그대로 쓴다. AAC-LC 48kHz 스테레오, 160k, −24.3 LUFS. ADTS로 분리한 음성의 SHA-256은 v8과 같은 `a5b879fadfe13d093936db19897448d4f48e3e3e982567a987e0a82fb66a307f`다.

### 재현

저장소 루트에서 클라이언트 의존성을 설치한 뒤 Blender 5.3, Chrome 또는 Chromium, FFmpeg와 NumPy가 있는 Python을 쓴다. 실행 파일 위치가 다르면 `ABRAXAS_BLENDER`, `ABRAXAS_BROWSER`, `ABRAXAS_FFMPEG`를 지정한다.

```sh
node scripts/render-prelude.mjs frames --version 9 --t 2.25,9.7,16.33 --draft
node scripts/render-prelude.mjs frames --version 9 --start 0 --end 576
python3 assets/source/cinematics/prelude-v8/check_frames.py assets/source/cinematics/prelude-v9/out/frames 0 576
node scripts/render-prelude.mjs encode --version 9
```

메모리가 부족하면 두 번째 명령을 `--start 0 --end 48`, `--start 48 --end 96` 순서로 나눠 마지막 `--end 576`까지 찍는다. 끝 번호는 포함하지 않는다. 시작 번호를 생략하면 이전 프레임 폴더가 지워진다. `carry`는 v8 전용이다. `prelude-v9/out/`에서 결과를 확인하고 영상·포스터·첫인사를 함께 교체한다. 중간 파일은 게임에 넣지 않는다.

## 이전 판 기록 · `prelude-v8`

[T057](../../../docs/tasks/T057-prelude-v8-t056-demi.md) · [T054](../../../docs/tasks/T054-demi-pomu-prelude-v8.md) · 이전 게임 파일은 Git `bc91cd2a`의 `client/public/cinematics/`에 있다.

### 승인된 T056 데미로 다시 찍은 v8

- T054에서 `prelude-v7*`를 대체한 v8을, T057에서 승인된 [T056 데미](../../../docs/tasks/T056-demi-portrait-closeup.md)(`demi.glb`, SHA-256 `db1b302c...`) 기준으로 재렌더링·교체했다. 원본 스크립트는 [`prelude-v8/`](prelude-v8/)에 둔다.
- **영상 규격**: `prelude-v8.mp4` 8,432,943 B(8.04 MiB, 한도 8.5 MiB), 24.000초, 576프레임, 1280×720, 24fps, H.264 High `yuv420p`, `smpte170m`, `moov` faststart, AAC-LC 48kHz 스테레오(`-24.3 LUFS`), SHA-256 `6294a370cd03c99e687512084f54c0dfb6cf42fbd28118e14a767dbc78c20a52`. 대기 화면 `prelude-v8.png` 274,022 B(기존 v7 알 포스터와 바이트 동일 유지), 대체 정지 화면 `prelude-v8-meeting.webp` 51,146 B(1280×720, 388번 프레임, SHA-256 `0348028019cb8cdea074fde2699268b3ff382f2d49d0f4f5a3c176ccef84550c`), 출처 `prelude-v8-credits.txt` 636 B(UTF-8 BOM), 링크 미리보기 `og.jpg` 87,152 B(1200×630, 64샘플 디노이즈, 한도 120 KB, SHA-256 `331434ed90e0d207820f134895ee22de1f3b5e894891e6b4f5df944ecccbbce8`).
- **조형·접지**: `prelude-v8/{build_film.py,unwrap.py}`에 T056 데미의 단일 매니폴드 꼬리(표면 거리 분리), `1024×1024` 텍스처, 몸길이(`Z=1.114`) 기준 앉은 자세 접지(발 `-2.5~+0.4mm`, 엉덩이 `-2.2mm`, 꼬리 `+4mm` 부상), 안와 눈 반사광 보정, 만남 장면 10° 시선 보정을 반영했다. `check_frames.py` 기준 0~575 전체 `noisy: none | missing: []`.
- **재현성·검수**: `scripts/render-prelude.mjs`가 `--version 8`과 git 보관본 `v7` 폴백(`carry()`)을 지원한다. 15.0초 컷 경계(0~359 이월 v7 ↔ 360~575 신규 T056) 색조·연속성, 격리 사본 패치 재현 렌더 일치(388번 `60.8 dB`, 420번 `72.0 dB`, 451번 `49.8 dB`, `og.jpg` `70.3 dB`), `render-prelude.test.mjs` 2/2 통과, 17.4~17.7초 및 `og.jpg`의 T056 초상화 말티즈 정체성·접지·금지 문구 없음을 분리 세션 Opus 5.6이 독립 확인했다(VERDICT: PASS, 9.0/10).
- T054 당시에는 `check_frames.py`가 노이즈를 발견해도 종료 코드가 `0`이었다. T063부터 누락이나 과도한 입자가 있으면 실패한다.

## 이전 판 기록 (`prelude-v7`)

2026-12-24 · `prelude-v7*`는 T054에서 `client/public/cinematics/`에서 제거되었고 git 이력에 보관되어 있다. [두 판 나란히 보기](../../../docs/reviews/2026-12-22-assets/film/index.html#meeting) · [첫 촬영](../../../docs/qa/2026-12-23-opening.md) · [새 데미와 재촬영](../../../docs/qa/2026-12-23-first-memory.md)

## 게임 안의 인물로 다시 찍은 v7

- 이전에는 거울 바다에서만 쓰는 별의 아이와 데미가 따로 있었다. 이제 [게임 인물](../../../client/src/scenes/turn-figures.ts)을 [촬영 준비 단계](prelude-v7/bake.mjs)에서 불러온다. 데미의 선 자세와 앉은 자세는 삼각형 순서까지 일치해야 한다. 마을에서 보는 인물의 정점을 움직이고, 초상화를 그리는 셰이더에서 색과 무늬를 받는다.
- [펼친 표면](prelude-v7/unwrap.py)에 [무늬를 입힌다](prelude-v7/paint.js). 2048×2048 이미지에 별의 아이 표정 일곱 가지와 발광 영역, 데미의 털을 따로 기록한다. 중립광에서 무늬를 꺼낸 뒤 실제 장면에서 빛과 접합부의 그늘을 다시 계산한다. 렌더 결과는 장소의 빛, 재질, 카메라와 동작에 따라 달라진다.
- 껍질은 조각 크기를 유지한 채 기울어져 잠긴다. 거울 바다에 비친 면과 수면 위에 남은 가장자리만 보인다. 껍질이 잠긴 자리에 금빛 물결이 퍼지고 별의 아이의 발 아래에 하늘빛 물결이 생긴다.
- [촬영](prelude-v7/build_film.py)은 v6의 거울 바다와 성소를 이어 쓴다. 별의 아이가 잠에서 깨고 걸음마다 얕은 물결이 돈다. 데미가 뒷다리를 접으면 별의 아이의 고개와 시선이 내려간다. [새 30초 소개 영상](../marketing/first-memory/README.md)에서도 데미가 앉으면 꼬리 끝이 말린다. 둘이 별길을 따라 걸을 때는 옆에서 찍는다. v4의 제목과 T042의 [〈고요한 물결〉](../marketing/first-light/score.mjs)은 유지한다.

- 24일에 [데미의 새 조형](../../../docs/qa/2026-12-24-claude-cast.md)을 적용했다. 귀가 시작되는 곳의 털을 머리에 섞고, 알을 비추던 빛이 줄어드는 시점을 눈이 뜨이는 순간에 맞췄다. 별의 아이의 조형과 무늬는 유지했다. 두 영상은 마을에서 별의 아이와 데미를 만드는 같은 코드에서 출발하며 프레임 속도와 장면 전환이 다르다.

### 다시 만드는 법

루트와 `client`의 패키지를 설치한 저장소에서 실행한다. Blender 5.2.3 LTS, WebGL 2가 되는 Chromium, FFmpeg가 필요하다. 위치가 다르면 `ABRAXAS_BLENDER`, `ABRAXAS_BROWSER`, `ABRAXAS_FFMPEG`를 지정한다. 인물의 중간 파일은 게임에 싣지 않는다.

```sh
node scripts/render-prelude.mjs frames --draft --cpu --samples 2 --t 10.79,13.92,15.625,16.21,17.5,19.21,22.21
node scripts/render-prelude.mjs frames
node scripts/render-prelude.mjs encode
```

- 전체 촬영은 기존 중간 프레임 폴더를 새로 만들고 1280×720, 초당 24장, 48샘플로 시작한다. 중간부터 이어 찍을 때는 `--start`에 첫 프레임 번호를 준다. `--end`는 포함하지 않는다. 같은 모델과 재질, Blender 버전으로 이어 찍는다.
- `prelude-v7/out/frames/0000.png`부터 `0575.png`까지 있어야 한다. 20.4초부터 제목을 합성하고 H.264 두 패스와 48kHz AAC 스테레오를 묶는다. 대기 화면은 59번을 800×450으로 줄인 트루컬러 PNG다. 대체 화면은 388번을 1280×720 WebP 품질 94로 저장한다.
- v7은 알과 두 인물이 보이는 원본 PNG의 sRGB 전달 특성과 BT.709 원색을 유지한다. 합성 때 사용한 BT.601 색 변환 행렬을 MP4에 명시한다. 이 정보가 빠지면 Chrome이 흰 털과 달빛을 더 푸른 녹색으로 표시했다. [같은 시점의 색 비교](../../../docs/qa/2026-12-23-first-memory.md)와 [파일 검사](../../../scripts/render-prelude.test.mjs)를 함께 확인한다.
- 촬영 뒤 `prelude-v7/out/`에서 MP4와 PNG, WebP를 확인한다. 세 파일과 소리 출처를 `client/public/cinematics`에 함께 둔다. 교체 시 네 파일의 판 번호와 `client/src/ui/intro-hints.ts`의 경로를 함께 바꾼다. 오프닝을 캐시한 사용자도 새 파일을 받게 한다. 이전 [v6 여섯 장면](../../../docs/reviews/2026-12-13-prelude-v6/README.md)과 [제작 절차](#오프닝-v6-제작과-재현)는 아래에 보존했다.

## v5 제작 기록

`client/public/cinematics/prelude-v5.mp4`는 2026-12-05 T028 영역 F 지시로 다시 만든 24.0초(1280×720, 24fps, H.264 High yuv420p 2패스 faststart) Blender 5.3 Cycles GPU 오프닝 영상이다. 영상과 묶음 파일은 1년 캐시라(`firebase.json`의 `cinematics/*.mp4`) 새 파일 이름을 쓴다. 옛 `prelude-v4.mp4`는 `client/public`에서 지웠다.

`prelude-v4`(2026-12-01)의 5개 샷 흐름과 소리 박자는 그대로 두고 화면을 새 정본(`docs/design/cosmic-overhaul-canon.md` 2.2·2.3·4절, `assets/source/concepts/characters-v2/`)에 맞춰 바꿨다.

1. **황혼의 거울 바다와 진주 알 (`0.0~5.0초`)**: 산호보라 황혼 하늘 아래 낮게 미끄러지는 카메라. 알 옆으로 지는 해가 수면에 빛길을 낸다. 심장 박동(2.2·4.0초)에 맞춰 알 속 빛이 맥동한다.
2. **안에서 갈라지는 금빛 균열 (`5.0~9.4초`)**: 진주 껍질이 세 번(5.8·7.1·8.4초) 금빛 이음선(킨츠기)으로 갈라진다. 이음선은 꽃잎 경계를 그대로 따라가므로 9.4초에 그 선을 따라 껍질이 열린다.
3. **연꽃처럼 열린 알과 별의 아이 (`9.4~15.0초`)**: 따뜻한 빛줄기와 별가루가 터지며 껍질이 연꽃처럼 열리고, 별의 아이(진주 알껍질 후드·밤하늘 얼굴·별빛 두 눈·가슴 성운·금빛 균열 테두리·등 별자리)가 일어나 세 걸음마다 별자리 파문을 남긴다. 알은 수면 아래로 가라앉는다. 하늘은 이 사이 성야로 넘어가며 별과 은하수가 떠오른다.
4. **흰 강아지 데미 (`15.0~20.0초`)**: 낮은 성운 안개에서 순백 말티즈·시츄 강아지 데미가 걸어 나와 뒷발로 서서 별의 아이 얼굴에 코를 맞댄다(16.2초 종소리에 작은 별빛 반짝임, 하트 아님). 몸을 돌려 앞장서면 별빛 디딤돌이 하나씩 떠오른다.
5. **부유하는 경계의 성소와 제목 (`20.0~24.0초`)**: 디딤돌 계단이 이어지는 하늘 위 성소 섬(`village.json` 배치와 `content/assets/manifest.json`의 환경 GLB, 월장석 밑면과 매달린 수정)이 수면에 비치고, 네 신수의 성좌 빛기둥이 솟는다. 20.4초부터 소문자 `abraxas` 제목이 맺힌다. 같은 날 T028-A 성소 소품 12종이 병합된 뒤, 섬이 보이기 시작하는 19.8초부터 끝까지(프레임 476~575, 100프레임)만 새 GLB로 다시 렌더하고 나머지 476프레임은 그대로 두고 다시 인코딩했다(`frames --start 476 --end 576`, `--end`는 포함하지 않음). 섬은 19.8초 전에는 렌더에서 숨겨져 있어 앞 프레임은 소품 교체의 영향을 받지 않는다.

### v5 인물 조형

- 별의 아이와 데미는 `prelude-v5/build_film.py`가 매번 코드로 만든다(타원체·곡면 창·튜브). 게임은 2026-12-04부터 `characters-v2` 그림 카드로 인물을 그리므로, 옛 `player.glb`(후드 고리) 대신 그림 카드의 외형을 따랐다.
- 데미: 순백·무늬 없음, 큰 둥근 머리, 얼굴 옆으로 늘어진 넓은 귀, 까만 구슬 눈, 단추 코, 분홍 혀끝, 등 위로 말린 꼬리. 2026-11-05 사람 결정("털 덩어리는 징그럽다")에 따라 털 가닥·울퉁불퉁한 털 덩어리 대신 매끈한 도자기·벨벳 표면(Sheen 광택)과 은은한 별빛 가장자리 빛을 썼다. 이름 공개 전이므로 빛고리는 없다.
- 인간 피부·머리카락·성별 단서는 없다. 셀렌을 포함한 4신수는 성소의 성좌 빛기둥(대표색)으로만 나온다.

### v5 다시 만드는 법

모든 프레임은 시각 `t`의 순수 함수다. 기본 64샘플(적응 샘플링 0.02, OptiX 디노이저).

```bash
node scripts/render-prelude.mjs frames --version 5 --t 2.2,7.3,10.2,16.25,18.6,23.9   # 확인용 스틸
node scripts/render-prelude.mjs frames --version 5                        # 576프레임 (--start/--end로 나눠 돌릴 수 있음)
node scripts/render-prelude.mjs encode --version 5                        # prelude-v4 제목·소리와 합쳐 prelude-v5.mp4
```

제목 프레임(`prelude-v4/title/`)과 소리(`prelude-audio-v4.m4a`, `prelude-v4/build_audio.mjs`)는 v4 것을 그대로 쓴다. `prelude-v4/build_film.py`는 이전 판 기록으로 남겨 둔다.

## 고요한 물결

12월 23일 T042부터 [공통 악보](../marketing/first-light/score.mjs)의 `prelude` 편곡을 쓴다. 부화 9.4초와 데미를 만나는 16.2초를 중심으로 마디와 효과음을 배치했다. 48kHz 스테레오 WAV를 새로 만들고 2.5dB 낮춰 AAC 160kbps로 인코딩한다. 아래 5판까지의 음원은 제작 이력이다.

```sh
node assets/source/marketing/first-light/score.mjs .staging/prelude.wav prelude
```

## 이전 소리와 이용 조건

[합성 스크립트](prelude-v4/build_audio.mjs)가 거울 바다의 울림과 균열음, 연꽃이 피는 화음, 물결과 인사 종소리를 만든다. `prelude-audio-v1.m4a`의 37.41~51.41초를 잘라 영상의 10~24초에 섞었다. 시작 3.6초 동안 원본 소리를 키우고 끝 1.4초 동안 줄인다. `prelude-audio-v4.m4a`와 T035 당시의 v6 MP4에서 각각 AAC를 복사해 대조했다. 48kHz, 24초, 1,126프레임과 스트림 해시가 일치한다.

첫 믹스의 출처 파일(`b24dcc2`의 `prelude-v1-credits.txt`, `3add52b`의 v3 파일과 동일)은 HoneyTune의 〈The Day We Smiled (60s Edit)〉를 Internet Archive, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)으로 기재했다. [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)으로 기재된 녹음 11건의 제목과 제작자도 [당시의 출처 목록](prelude-v4/credits.txt)에 옮겼다. 14초에 어떤 녹음이 포함됐는지 트랙별로 구분할 수 없어 원본 전체의 목록이라고 밝혔다.

이전 음원을 다시 쓰려면 당시 받은 파일, 내려받은 페이지와 사용 조건을 대조한다. 현재 보관한 자료만으로는 곡의 원래 배포 페이지 주소와 각 녹음의 개별 배포 기록을 확인하지 못했다.

## 오프닝 v6 제작과 재현

T035 영상은 `prelude-v6/build_film.py`에서 렌더한다. 황혼 물빛과 진주 알의 반사를 구분하고, 금빛 균열 안쪽의 빛이 박동에 맞춰 퍼지게 했다. 별의 아이 후드와 별자리 망토, 데미의 늘어진 귀와 둥근 꼬리, 두 인물에 비치는 조명을 다시 만들었다. 성소의 가로등과 빛의 꽃에 조명을 추가하고, 신수의 빛기둥은 제목 아래에 맺히도록 짧게 했다. 당시에는 v4의 제목 프레임과 24초 오디오를 재사용했다. T042에서는 제목을 유지하고 악보를 교체했다.

```bash
node scripts/render-prelude.mjs frames --version 6 --draft --cpu --samples 2 --t 2.2,7.3,10.2,16.25,18.6,23.9
node scripts/render-prelude.mjs frames --version 6
node scripts/render-prelude.mjs encode --version 6
```

- 첫 명령은 구도 확인용 448×252 CPU 스틸이다. 전체 렌더는 macOS에서 Metal, 그 외에는 OptiX를 기본으로 선택한다. Blender와 FFmpeg 실행 파일은 `ABRAXAS_BLENDER`, `ABRAXAS_FFMPEG`로 지정할 수 있다.
- 나눠 렌더할 때는 `--start 0 --end 120`처럼 시작 번호를 포함하고 끝 번호를 제외한다. 이어 할 때는 첫 누락 번호를 `--start`로 지정한다. 시작 번호 없이 전체 렌더를 요청하면 기존 작업 프레임을 지운다.
- 0000~0575 중 한 장이라도 없으면 인코딩 전에 중단한다. 결과는 `prelude-v6/out/` 안의 MP4와 PNG다. 포스터는 53번 프레임에서 만든다. 작업 폴더는 Git과 게임 배포에서 제외된다.
- v5와 v6은 버전을 명시한다. 두 판 모두 각 판의 `out/`에 인코딩한다. 검수한 MP4와 PNG를 `client/public/cinematics/`에 복사하고 같은 판의 출처 파일을 둔다.
- 꽃잎이 잠길 때 안쪽이 검게 비던 부분을 줄이려고 잠기기 직전부터 접었다. 데미가 코를 대는 장면에서 눈과 볼은 머리의 움직임을 따르고 작은 섬광은 두 인물의 접점에 놓았다.
- T035 첫 완성본은 1280×720, 24fps, 576프레임, 24초, H.264 High yuv420p, AAC LC, faststart다. 영상은 8,131,602바이트, 포스터는 800×450에 128,772바이트다. 영상과 소리의 길이가 같고 v4 음원과 당시 v6의 AAC 스트림 해시가 일치한다.
- T042의 24초 v6 영상은 8,221,501바이트다. T041의 영상 스트림은 같고 AAC는 새 악보로 재현했다. [세 파일 검증](../../../docs/qa/2026-12-23-sound.md)에서 확인한다.
