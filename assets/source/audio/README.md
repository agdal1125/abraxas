# T050 효과음과 내레이션

2026-12-24 · OpenAI Sound에서 생성한 원음과 FFmpeg 9.0.2를 사용했다. [생성 설정](prompts.json)에 사용한 테이크별 프롬프트, 시드, 길이, 구간을 기록했다. 원본 WAV와 연속 생성용 파일은 로컬 `.takes/`에만 둔다. 게임은 `client/src/ui/audio/`의 MP3만 사용한다.

- 효과음은 Sound의 generate_audio로 만든 걸음, 모래, 물건 접촉, 유리와 돌 공명이다. 별모래는 같은 시각의 두 행을 더한다. 모래의 마찰음이 발의 착지음을 덮지 않도록 낮췄다.
- 영어는 VoiceCaster에서 고른 한 목소리로 extend_audio를 사용했다. 마지막 줄은 mirrors 발음이 또렷한 별도 테이크다. 대본은 한영 Ink의 demi_follow 첫 줄, gate_intro 둘째 줄, ending_cards 첫 줄과 대조했다.
- 원본 48 kHz를 표의 시각부터 모노로 합치고 필터 적용 후 44.1 kHz로 변환했다. 각 구간의 앞 12 ms와 뒤 34 ms 이상은 비웠다. 남은 길이에 선형 페이드를 적용하고 표의 이득으로 합산했다. 마지막 구간 뒤에 80 ms를 두고 libmp3lame 고정 비트율로 인코딩했다.
- FFmpeg loudnorm의 input_i와 input_tp는 MP3 파일 전체를 다시 디코딩해 측정했다. 게임 출력 전 값이며, 효과음에는 게임에서 0.22 배율을 적용한다. 모든 재생 구간의 첫 5 ms와 마지막 20 ms에서 피크가 −60 dBFS 미만인지 확인했다.

- foley.mp3 · 120729 B · 96 kbps · -32.63 LUFS · -7.43 dBTP
- narration-en.mp3 · 112371 B · 80 kbps · -23.35 LUFS · -3.44 dBTP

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
