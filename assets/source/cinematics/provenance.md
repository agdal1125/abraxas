# 오프닝 영상 출처 (`prelude-v6`)

2026-12-23 T042 오프닝은 [v6 영상](../../../client/public/cinematics/prelude-v6.mp4)과 [대기 화면](../../../client/public/cinematics/prelude-v6.png), [소리 출처](../../../client/public/cinematics/prelude-v6-credits.txt)를 함께 쓴다. MP4는 캐시가 1년인 파일이므로 이름을 바꿨다. [v6 재현 절차](#오프닝-v6-제작과-재현)와 [여섯 장면 비교](../../../docs/reviews/2026-12-13-prelude-v6/README.md)를 참고한다.

## v5 제작 기록

`client/public/cinematics/prelude-v5.mp4`는 2026-12-05 T028 영역 F 지시로 다시 만든 24.0초(1280×720, 24fps, H.264 High yuv420p 2패스 faststart) Blender 5.3 Cycles GPU 오프닝 영상이다. 영상과 묶음 파일은 1년 캐시라(`firebase.json`의 `cinematics/*.mp4`) 새 파일 이름을 쓴다. 옛 `prelude-v4.mp4`는 `client/public`에서 지웠다.

`prelude-v4`(2026-12-01)의 5개 샷 흐름과 소리 박자는 그대로 두고 화면을 새 정본(`docs/design/cosmic-overhaul-canon.md` 2.2·2.3·4절, `assets/source/concepts/characters-v2/`)에 맞춰 바꿨다.

1. **황혼의 거울 바다와 진주 알 (`0.0~5.0초`)**: 산호보라 황혼 하늘 아래 낮게 미끄러지는 카메라. 알 옆으로 지는 해가 수면에 빛길을 낸다. 심장 박동(2.2·4.0초)에 맞춰 알 속 빛이 맥동한다.
2. **안에서 갈라지는 금빛 균열 (`5.0~9.4초`)**: 진주 껍질이 세 번(5.8·7.1·8.4초) 금빛 이음선(킨츠기)으로 갈라진다. 이음선은 꽃잎 경계를 그대로 따라가므로 9.4초에 그 선을 따라 껍질이 열린다.
3. **연꽃처럼 열린 알과 별아이 (`9.4~15.0초`)**: 따뜻한 빛줄기와 별가루가 터지며 껍질이 연꽃처럼 열리고, 별아이(진주 알껍질 후드·밤하늘 얼굴·별빛 두 눈·가슴 성운·금빛 균열 테두리·등 별자리)가 일어나 세 걸음마다 별자리 파문을 남긴다. 알은 수면 아래로 가라앉는다. 하늘은 이 사이 성야로 넘어가며 별과 은하수가 떠오른다.
4. **흰 강아지 데미 (`15.0~20.0초`)**: 낮은 성운 안개에서 순백 말티즈·시츄 강아지 데미가 걸어 나와 뒷발로 서서 별아이 얼굴에 코를 맞댄다(16.2초 종소리에 작은 별빛 반짝임, 하트 아님). 몸을 돌려 앞장서면 별빛 디딤돌이 하나씩 떠오른다.
5. **부유하는 경계의 성소와 제목 (`20.0~24.0초`)**: 디딤돌 계단이 이어지는 하늘 위 성소 섬(`village.json` 배치와 `content/assets/manifest.json`의 환경 GLB, 월장석 밑면과 매달린 수정)이 수면에 비치고, 네 신수의 성좌 빛기둥이 솟는다. 20.4초부터 소문자 `abraxas` 제목이 맺힌다. 같은 날 T028-A 성소 소품 12종이 병합된 뒤, 섬이 보이기 시작하는 19.8초부터 끝까지(프레임 476~575, 100프레임)만 새 GLB로 다시 렌더하고 나머지 476프레임은 그대로 두고 다시 인코딩했다(`frames --start 476 --end 576`, `--end`는 포함하지 않음). 섬은 19.8초 전에는 렌더에서 숨겨져 있어 앞 프레임은 소품 교체의 영향을 받지 않는다.

### v5 인물 조형

- 별아이와 데미는 `prelude-v5/build_film.py`가 매번 코드로 만든다(타원체·곡면 창·튜브). 게임은 2026-12-04부터 `characters-v2` 그림 카드로 인물을 그리므로, 옛 `player.glb`(후드 고리) 대신 그림 카드의 외형을 따랐다.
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

T035 영상은 `prelude-v6/build_film.py`에서 렌더한다. 황혼 물빛과 진주 알의 반사를 구분하고, 금빛 균열 안쪽의 빛이 박동에 맞춰 퍼지게 했다. 별아이 후드와 별자리 망토, 데미의 늘어진 귀와 둥근 꼬리, 두 인물에 비치는 조명을 다시 만들었다. 성소의 가로등과 빛의 꽃에 조명을 추가하고, 신수의 빛기둥은 제목 아래에 맺히도록 짧게 했다. 당시에는 v4의 제목 프레임과 24초 오디오를 재사용했다. T042에서는 제목을 유지하고 악보를 교체했다.

```bash
node scripts/render-prelude.mjs frames --version 6 --draft --cpu --samples 2 --t 2.2,7.3,10.2,16.25,18.6,23.9
node scripts/render-prelude.mjs frames --version 6
node scripts/render-prelude.mjs encode --version 6
```

- 첫 명령은 구도 확인용 448×252 CPU 스틸이다. 전체 렌더는 macOS에서 Metal, 그 외에는 OptiX를 기본으로 선택한다. Blender와 FFmpeg 실행 파일은 `ABRAXAS_BLENDER`, `ABRAXAS_FFMPEG`로 지정할 수 있다.
- 나눠 렌더할 때는 `--start 0 --end 120`처럼 시작 번호를 포함하고 끝 번호를 제외한다. 이어 할 때는 첫 누락 번호를 `--start`로 지정한다. 시작 번호 없이 전체 렌더를 요청하면 기존 작업 프레임을 지운다.
- 0000~0575 중 한 장이라도 없으면 인코딩 전에 중단한다. 결과는 `prelude-v6/out/` 안의 MP4와 PNG다. 포스터는 53번 프레임에서 만든다. 작업 폴더는 Git과 게임 배포에서 제외된다.
- 기본 판은 v6다. v5와 v6 모두 각 판의 `out/`에 인코딩한다. 검수한 MP4와 PNG를 `client/public/cinematics/`에 복사하고 같은 판의 출처 파일을 둔다.
- 꽃잎이 잠길 때 안쪽이 검게 비던 부분을 줄이려고 잠기기 직전부터 접었다. 데미가 코를 대는 장면에서 눈과 볼은 머리의 움직임을 따르고 작은 섬광은 두 인물의 접점에 놓았다.
- T035 첫 완성본은 1280×720, 24fps, 576프레임, 24초, H.264 High yuv420p, AAC LC, faststart다. 영상은 8,131,602바이트, 포스터는 800×450에 128,772바이트다. 영상과 소리의 길이가 같고 v4 음원과 당시 v6의 AAC 스트림 해시가 일치한다.
- T042의 24초 v6 영상은 8,221,501바이트다. T041의 영상 스트림은 같고 AAC는 새 악보로 재현했다. [세 파일 검증](../../../docs/qa/2026-12-23-sound.md)에서 확인한다.
