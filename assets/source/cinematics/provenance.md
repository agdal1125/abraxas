# 오프닝 영상 출처 (`prelude-v6`)

2026-12-13에 Blender 5.3.0과 Cycles로 다시 만든 24초 오프닝이다. `client/public/cinematics/prelude-v6.mp4`는 1280×720, 초당 24프레임, H.264 High yuv420p, 2패스 faststart다. 1년간 캐시되는 `cinematics/*.mp4` 규칙에 맞춰 새 이름을 쓰고 배포 폴더에서 v5를 뺐다. v5의 생성 코드는 남겼다.

## 장면을 다시 만든 이유

1. **0~5초 · 거울 바다**. v5에서 돌처럼 납작하게 보이던 알의 법선과 비례를 바로잡았다. 진주층에 여명과 잔물결이 비치고 화면 오른쪽의 해가 수면에 빛길을 낸다. 2.2초와 4초에는 속에서 빛이 뛴다.
2. **5~9.4초 · 균열**. 화면 가장자리에 잘린 두꺼운 지그재그를 줄이고 꽃잎을 따라 굽은 가는 금빛 선을 그었다. 5.8초, 7.1초, 8.4초에 세 번 갈라진다.
3. **9.4~15초 · 별아이**. 껍질이 연꽃처럼 열릴 때 빛줄기가 얼굴을 덮던 문제를 줄였다. 진주색 알껍질 후드 안에 밤하늘 얼굴, 별이 비치는 호박빛 눈과 가슴 성운이 보인다. 보랏빛 망토 자락에 금색 실과 별자리를 넣었다. 일어서서 걸음을 떼면 하늘은 밤이 된다.
4. **15~20초 · 데미**. 서로 얼굴을 파고들던 두 인물의 시선과 기울기를 맞추고 16.2초 종소리에 코 사이로 작은 별빛이 튀게 했다. 데미가 몸을 돌려 앞장서면 별무늬 디딤돌이 떠오른다.
5. **20~24초 · 성소**. 디딤돌에서 섬을 내려다보는 구도로 이어질 때 카메라 위치가 튀던 부분을 고쳤다. `content/world/village.json` 배치와 `content/assets/manifest.json`의 환경 GLB를 사용했다. 빛꽃과 수목을 더하고 네 신수의 색을 담은 빛기둥을 낮춰 20.4초에 나타나는 소문자 제목이 가리지 않게 했다.

인물은 `assets/source/concepts/characters-v2/` 그림을 참조해 `prelude-v6/build_film.py`에서 곡면과 튜브로 조형한다. 사람의 피부나 머리카락, 성별 단서는 없다. 데미는 무늬 없이 매끈한 순백의 몸, 넓은 귀, 검은 눈과 단추 코, 등 위로 말린 꼬리가 특징이다. 이름을 듣기 전이라 빛고리가 없다. 네 신수는 빛기둥으로만 등장한다.

[여섯 시점의 두 판 비교](../../../docs/reviews/2026-12-13-prelude-v6/)에는 인코딩된 영상을 같은 시각에 추출한 그림을 뒀다.

## 다시 만드는 법

저장소 루트에서 Blender 5.3과 FFmpeg를 쓴다. v6 본편은 GeForce RTX 3060 Ti에서 OptiX 단독, 최대 64샘플, 적응 임계값 0.02, 시드 17, OptiX 노이즈 제거로 렌더했다. 프레임은 0부터 시작하며 끝 번호는 제외한다.

```sh
node scripts/render-prelude.mjs frames --version 6 --t 2.2,7.3,10.2,16.25,18.6,23.9 --samples 64
node scripts/render-prelude.mjs frames --version 6 --start 0 --end 576 --samples 64
node scripts/render-prelude.mjs encode --version 6
```

마지막 명령은 제목 프레임(`prelude-v4/title/`)과 소리(`prelude-audio-v4.m4a`)를 합치고 53번 프레임을 800×450 대기 그림으로 저장한다. v5를 재현하려면 같은 명령에서 `--version 5`를 쓴다. 생성한 프레임과 중간 파일은 각 판의 `out/` 아래에만 남긴다.

## 소리

`prelude-audio-v4.m4a`는 `prelude-v4/build_audio.mjs`가 합성한 거울 바다 드론·도자기 균열음·연꽃 개화 화음·물결 파문·데미 인사 종소리 위에 `prelude-audio-v1.m4a`의 후반 순수 연주 구간을 크로스페이드해 만든 24.0초 AAC 128kbps 트랙이다. 출처 목록은 `client/public/cinematics/prelude-v6-credits.txt`에 있다.

- 음악: "HoneyTune - The Day We Smiled (60s Edit)" by HoneyTune, Internet Archive, CC BY 3.0 (http://creativecommons.org/licenses/by/3.0/).
