# 오프닝 영상 출처 (`prelude-v4`)

`client/public/cinematics/prelude-v4.mp4`는 2026-12-01 전면 개편 정본(`docs/design/cosmic-overhaul-canon.md` 4.2절)에 따라 제작한 24.0초(1280×720, 24fps, H.264 High 2패스 faststart) Blender 5.2 Cycles GPU 오프닝 영상이다.

기존 51.42초 한낮 초록 들판·인간 살색 눈꺼풀·반려견 산책 구성을 폐기하고 다음 5개 샷으로 구성했다:

1. **거울의 바다와 맥동하는 알 (`0.0~5.0초`)**: 밤하늘 성운이 비치는 거울 수면 위의 진주백자 알과 황금·청록 파문.
2. **내면으로부터의 균열 (`5.0~9.4초`)**: 알 내부에서 세 번 갈라지는 금빛·오로라 균열(인간 눈꺼풀 제거).
3. **별아이의 깨어남과 별자리 파문 (`9.4~15.0초`)**: 연꽃처럼 열린 알에서 깨어난 알의 별아이(`player.glb`)가 수면 위에 첫발을 디디며 퍼지는 별자리 파문.
4. **별여우령 데미와의 조우 (`15.0~20.0초`)**: 빛과 그림자의 별여우령 데미가 안개 속에서 다가와 이마의 별빛을 맞대고 앞장섬.
5. **부유하는 경계의 성소와 타이틀 (`20.0~24.0초`)**: 네 신수의 성좌 기둥이 솟은 부유 성소 섬(`village.json`)이 드러나며 진주빛 소문자 `abraxas` 로고가 맺힘.

## 다시 만드는 법

장면 전체는 `prelude-v4/build_film.py`에 있으며 모든 프레임은 시각 `t`의 순수 함수로 결정된다.

```bash
node assets/source/cinematics/prelude-v4/render_title.mjs
node assets/source/cinematics/prelude-v4/build_audio.mjs
node scripts/render-prelude.mjs frames --t 2.2,7.1,12.6,16.5,22.0
node scripts/render-prelude.mjs frames
node scripts/render-prelude.mjs encode
```

## 소리

`prelude-audio-v4.m4a`는 `prelude-v4/build_audio.mjs`가 합성한 거울 바다 드론·도자기 균열음·연꽃 개화 화음·물결 파문·별여우령 종소리 위에 `prelude-audio-v1.m4a`의 후반 순수 연주 구간을 크로스페이드해 만든 24.0초 AAC 128kbps 트랙이다. 출처 목록은 `client/public/cinematics/prelude-v4-credits.txt`에 있다.

- 음악: "HoneyTune - The Day We Smiled (60s Edit)" by HoneyTune, Internet Archive, CC BY 3.0 (http://creativecommons.org/licenses/by/3.0/).
