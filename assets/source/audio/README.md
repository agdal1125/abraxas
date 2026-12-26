# 효과음과 내레이션

T050 · 2026-12-24 / T058 · 2026-12-26. OpenAI Sound에서 생성한 원음과 FFmpeg 9.0.2를 사용했다. [생성 설정](prompts.json)에 사용한 테이크별 프롬프트, 시드, 길이, 구간을 기록했다. 원본 WAV와 연속 생성용 DAT는 로컬 `.takes/`에만 둔다. 게임은 `client/src/ui/audio/`의 MP3만 사용한다.

- 효과음은 Sound의 generate_audio로 만든 걸음, 모래, 물건 접촉, 유리와 돌 공명이다. 별모래는 같은 시각의 두 행을 더한다. 모래의 마찰음이 발의 착지음을 덮지 않도록 낮췄다.
- 영어는 VoiceCaster에서 고른 한 목소리로 extend_audio를 사용했다. 마지막 줄은 mirrors 발음이 또렷한 별도 테이크다. 대본은 한영 Ink의 demi_follow 첫 줄, gate_intro 둘째 줄, ending_cards 첫 줄과 대조했다.
- 원본 48 kHz를 표의 시각부터 모노로 합치고 필터 적용 후 44.1 kHz로 변환했다. 각 구간의 앞 12 ms와 뒤 34 ms 이상은 비웠다. 남은 길이에 선형 페이드를 적용하고 표의 이득으로 합산했다. 마지막 구간 뒤에 80 ms를 두고 libmp3lame 고정 비트율로 인코딩했다.
- FFmpeg loudnorm의 input_i와 input_tp는 MP3 파일 전체를 다시 디코딩해 측정했다. 게임 출력 전 값이다. 효과음의 기본 배율은 0.22이고 걸음만 아래와 같이 보정한다. 모든 재생 구간의 첫 5 ms와 마지막 20 ms에서 피크가 −60 dBFS 미만인지 확인했다.

- foley.mp3 · 120729 B · 96 kbps · -32.63 LUFS · -7.43 dBTP
- narration-en.mp3 · 112371 B · 80 kbps · -23.35 LUFS · -3.44 dBTP
- narration-ko.mp3 · 118379 B · 11.780초 · 모노 44.1 kHz · 80 kbps CBR · −23.79 LUFS · −3.99 dBTP

### narration-ko.mp3

영어판과 같은 OpenAI Sound VoiceCaster 음성 `voice_vc_e73ffe29789c_32193896e3e4461bb75f7a6317139466`을 사용했다. 한 사람에게 동화를 들려주는 듯 따뜻하고 차분한 중성 음색으로 한국어 Ink의 세 문장을 읽도록 했다. `extend_audio`로 만든 테이크 중 첫 문장은 ko3(시드 5804), 나머지는 ko1(5802)을 골랐다.

| 구간 | 대사 | 시작 초 | 길이 초 | 자동 넘김 초 | LUFS | dBTP |
|---|---|---:|---:|---:|---:|---:|
| awakening | 알껍질이 갈라지던 순간이 첫 기억이다. | 0.00 | 3.30 | 3.50 | −24.15 | −3.99 |
| threshold | 흩어졌던 알 껍질 조각들이 문 둘레에 모여 반짝인다. | 3.50 | 4.60 | 4.83 | −23.90 | −5.25 |
| mirrors | 흩어진 별들이 세 개의 거울로 모여든다. | 8.30 | 3.40 | 3.67 | −23.74 | −8.55 |

원본 `.takes/ko1.wav`와 `.takes/ko3.wav`가 있으면 저장소 루트에서 `node assets/source/audio/master-ko.mjs`로 다시 만든다. [마스터링 스크립트](master-ko.mjs)는 48 kHz 스테레오를 모노로 합쳐 `asetrate=50200`, 표의 `atempo`, `highpass=f=85` 순으로 처리한다. 구간 사이 무음은 200 ms, 파일 끝은 80 ms다. MP3를 풀어 길이, 경계의 무음, 전체 음량과 피크를 검사한 뒤 게임 파일을 교체한다.

| 구간 | 원본 시작 초 | atempo | 페이드 입출력 ms | 이득 dB |
|---|---:|---:|---:|---:|
| awakening | 0.81 | 0.81 | 30/130 | 9.50 |
| threshold | 4.86 | 1.00 | 30/100 | 9.75 |
| mirrors | 10.56 | 1.00 | 30/110 | 7.70 |

### 발소리 보정

`foley.mp3` 원본을 유지했다. [sfx.ts](../../../client/src/ui/sfx.ts)에서 녹음한 여섯 걸음과 합성 걸음 모두 기본 배율에 +7 dB(`10 ** (7 / 20)`)를 적용한다. 녹음에만 550 Hz 중심, Q 0.8, +4 dB의 완만한 피킹 필터를 걸었다. 배경음과 다른 접촉음의 음량은 그대로다.

기존 측정용 합성 걸음은 같은 조건에서 녹음한 이끼 걸음보다 6.82 LU 작았다. 공통 이득을 적용하기 전의 차이를 줄이기 위해 발뒤꿈치와 발끝의 세기, 길이, 필터를 조정하고 합성 잡음의 생성률을 8 kHz로 고정했다. 측정 중과 종료 후 4,000 ms 동안, 또 답에 따라 길이 갈리는 구간에서는 지면을 무시하고 같은 이끼 합성음을 쓴다.

Chrome `OfflineAudioContext` 모노 48 kHz에서 지면마다 8초간 34걸음을 렌더링했다. 첫 착지는 0.05초, 간격은 보폭 0.32를 속도 1.4로 나눈 값이다. 합성음의 난수는 전후 비교 때만 고정했다. FFmpeg `loudnorm`으로 재고 300 Hz 이상은 `highpass=f=300`을 먼저 적용했다.

| 걸음 | 전체 LUFS 전 → 후 | 300 Hz 이상 LUFS 전 → 후 | 보정 후 dBTP |
|---|---:|---:|---:|
| 이끼 | −49.52 → −41.92 | −59.39 → −51.10 | −27.05 |
| 별모래 | −50.84 → −43.16 | −55.48 → −47.52 | −28.72 |
| 석판 | −49.93 → −42.28 | −59.67 → −50.44 | −27.23 |
| 측정용 합성 | −56.34 → −42.36 | −60.43 → −50.31 | −23.81 |

보정 후 녹음과 측정용 합성의 전체 음량 차이는 48 kHz에서 최대 0.80 LU, 44.1 kHz에서 최대 0.78 LU였다. 실제 휴대폰 스피커에서의 체감 차이는 미확인이다.

### 거울 카드

`sfx.mirror()`는 결과나 카드 번호를 받지 않는다. 한 번 울릴 때 392·588·1176·1179 Hz를 동시에 시작해 높은 두 음 사이에서 잔잔한 떨림을 만든다. 48 kHz 모노 2초 기준 −39.04 LUFS, −28.08 dBTP다. 측정이 시작되면 잔향을 끊고 종료 후 4,000 ms까지 재생을 막는다. 통합 시 `Game.result()`의 카드 표시 직후 `this.markResultPanel()` 옆에서 한 번 호출한다. 앞선 `ending_cards` 내레이션과는 별도다.

### foley.mp3

| 구간 | 시작 초 | 길이 초 | 원본 | 원본 시작 초 | FFmpeg 필터 | 페이드 입출력 ms | 이득 dB |
|---|---:|---:|---|---:|---|---:|---:|
| moss0 | 0.00 | 0.24 | walk | 0.385 | highpass=f=100,lowpass=f=1510 | 26/80 | 14.900 |
| moss1 | 0.33 | 0.24 | walk | 1.396 | highpass=f=100,lowpass=f=1650 | 24/80 | 12.080 |
| path0 | 0.66 | 0.24 | sand | 2.32 | asetrate=26000,highpass=f=110,lowpass=f=2350 | 32/74 | 22.060 |
| path1 | 0.99 | 0.24 | sand | 1.48 | asetrate=29000,highpass=f=110,lowpass=f=2250 | 30/65 | 19.650 |
| stone0 | 1.32 | 0.24 | walk | 6.054 | highpass=f=80,lowpass=f=1180 | 24/73 | 0.480 |
| stone1 | 1.65 | 0.24 | walk | 4.158 | highpass=f=80,lowpass=f=1250 | 22/75 | -2.270 |
| pickup | 2.00 | 0.62 | touch | 0.49 | highpass=f=165,lowpass=f=4700 | 45/105 | 32.080 |
| place | 2.70 | 0.62 | touch | 1.78 | highpass=f=86,lowpass=f=2400 | 29/180 | 20.180 |
| fragment | 3.40 | 1.72 | glass | 0.28 | asetrate=32640,highpass=f=420,lowpass=f=6800 | 100/440 | 25.610 |
| gateResonance | 5.20 | 2.32 | glass | 4.23 | asetrate=37500,highpass=f=68,lowpass=f=4600 | 64/480 | 25.600 |
| ovenThud | 7.60 | 0.40 | touch | 3.41 | highpass=f=78,lowpass=f=2200 | 25/93 | 10.450 |
| bookTok | 8.08 | 0.40 | touch | 4.816 | highpass=f=110,lowpass=f=3200 | 18/90 | 14.170 |
| bookSwap | 8.56 | 0.40 | touch | 6.426 | highpass=f=155,lowpass=f=4900 | 45/105 | 24.210 |
| gearClick | 9.04 | 0.40 | touch | 9.26 | asetrate=35400,highpass=f=185,lowpass=f=3400 | 25/100 | 2.000 |
| ribbonBrush | 9.52 | 0.40 | touch | 7.93 | highpass=f=300,lowpass=f=4700 | 35/91 | 41.880 |
| path0-body | 0.66 | 0.24 | walk | 2.316 | highpass=f=100,lowpass=f=600 | 37/83 | 7.960 |
| path1-body | 0.99 | 0.24 | walk | 3.156 | highpass=f=100,lowpass=f=620 | 37/85 | 9.420 |

### narration-en.mp3

| 구간 | 시작 초 | 길이 초 | 원본 | 원본 시작 초 | FFmpeg 필터 | 페이드 입출력 ms | 이득 dB |
|---|---:|---:|---|---:|---|---:|---:|
| awakening | 0.00 | 3.50 | en3 | 1.16 | asetrate=50200,atempo=0.825,highpass=f=85 | 30/150 | 14.670 |
| threshold | 3.70 | 4.00 | en3 | 4.575 | asetrate=50200,atempo=1.0,highpass=f=85 | 30/95 | 13.660 |
| mirrors | 7.90 | 3.20 | end | 1.36 | asetrate=50200,atempo=0.80,highpass=f=85 | 36/165 | 12.450 |

## 통합 시 확인

내레이션 기본값은 꺼짐이다. 카드 넘김과 가림에는 stopNarration을 호출하고 언어 변경에는 새 언어로 preloadNarration을 호출한다. 측정 선택 시작과 음소거, 탭 숨김은 모듈이 중단한다. 토르스의 경로가 다시 합쳐질 때까지 step의 fixed와 pickup·place의 neutral을 켠다. 한쪽에만 있는 접촉음은 합성음까지 생략한다. 선택값이나 결과는 전달하지 않는다.
