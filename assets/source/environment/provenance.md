# Abraxas 원본 환경 키트 제작 출처 및 이력 (Provenance)

## 2026-12-22 환경 45종 정교화 (`art/refine-environment`)

Claude가 환경 GLB 45종을 Blender 5.2.6 LTS에서 전부 다시 만들었다. 외부 모델, 이미지 생성, AI 3D 생성은 쓰지 않았다. 파일명, 원점, 치수, 충돌, 배율과 재질 1개·`COLOR_0`·Draco 출력 방식은 그대로다. 팔레트도 `astral-sanctum-v1`이며 청동 세 단계(`#7A5E3C`, `#B08D57`, `#D4B27A`)만 더했다.

- **공용 도형**: 네 생성기에 흩어져 있던 도형을 [`sanctum_kit.py`](sanctum_kit.py) 하나로 모았다. 상자에는 실제 모따기가 있고, 원통과 아치는 둥글게 나뉘며, 각도로 매끈한 면과 접힌 모서리를 가른다. 게임 카메라가 볼 수 없는 면은 지운 뒤 정점마다 차폐를 굽는다.
- **건물 6종**([`sanctum_architecture.py`](sanctum_architecture.py), [`sanctum_masonry.py`](sanctum_masonry.py)): 돌을 켜켜이 쌓은 벽, 겹친 비늘 지붕과 살 두른 돔, 문짝의 널과 경첩, 창살과 창턱, 처마 돌림띠, 홈을 판 기둥을 넣었다. 빵집 처마의 구름은 이어진 구름 덩어리로 바꿨다.
- **무대·문·다리·우물과 생활 소품**([`sanctum_landmarks.py`](sanctum_landmarks.py)): 널과 못, 석재 줄눈, 금빛 별자리 상감, 밧줄과 테를 만들었다. 걷는 높이와 지나가는 폭은 그대로다.
- **나무·관목·꽃·돌**([`sanctum_flora.py`](sanctum_flora.py)): 안쪽 덩어리 위에 잎을 겹쳐 윗면은 밝고 아랫면은 깊게 했다. 잎의 법선은 덩어리를 따르므로 색이 바뀌는 곳에서 명암이 끊기지 않는다. 나무껍질 골과 뿌리 턱, 갈라진 바위와 이끼를 더했다.
- **지형**(`build_terrain.py`): 섬 가장자리에 덮개돌과 금빛 띠, 석재 두 켜를 두르고 호숫가에 경계석을 놓았다. 잔디와 길의 삼각형 나눔은 그대로다. 바깥 경계는 최대 3.5mm 달라졌다.
- **수치**: 45종 합계가 49,737삼각형·533,420바이트에서 214,334삼각형·1,548,728바이트로 늘었다. 상한은 [메타데이터](asset-metadata.json)에 함께 올렸다.
- **명령**: 저장소 루트에서 아래 순서로 실행한다. `ABRAXAS_ENV_TARGETS=key,key`를 주면 일부만 만들고 `environment_kit.blend`와 전체 미리보기는 건드리지 않는다. 같은 원본으로 10종을 두 번 만들어 바이트가 같은 것을 확인했다.

```
blender -b --python-exit-code 1 -P assets/source/environment/build_environment.py
blender -b --python-exit-code 1 -P assets/source/environment/build_flowers.py
blender -b --python-exit-code 1 -P assets/source/environment/build_terrain.py
```

- **정리**: 원본 스크립트가 더는 만들지 않는 `bakes/*_ao.png` 음영 진단 그림과 옛 시안 불러오기 코드를 지웠다. 메타데이터의 `phase1Only`, `buildTerrain` 항목도 읽는 곳이 없어 뺐다.
- **알려진 약점**: 기억의 문과 중심 신전 지붕의 비늘 색이 가까이서 조금 얼룩져 보인다. 실제 휴대전화의 프레임 속도는 재지 않았다.

## 2026-12-21 돌 모서리, 나뭇잎 그늘과 들꽃 (T040)

Blender 5.2.3 LTS에서 기존 생성기로 19종을 다시 만들었다. 새 외부 원본을 쓰지 않았다. GLB·정점 색·메타데이터와 해당 미리보기를 갱신했다.

- [환경 생성기](build_environment.py)의 `ABRAXAS_ENV_TARGETS` 값은 `rock-small,rock-large,pebbles,grass-tuft,tree-round,tree-layered,tree-slender,tree-young,tree-young-lean,tree-young-twin,bush,bush-tall,bush-spread`이다. 돌의 닳은 가장자리를 둥글리고 풀의 윗면과 밑동을 연결했다. 정점에서 64방향 중 법선 쪽만 검사해 가장 긴 변의 32% 안에 있는 면의 차폐를 거리와 각도로 가중한다. 같은 색 중 가장 밝은 곳을 기준으로 삼아 선형 색에 한 번 곱한다. 128px 음영 그림은 진단용이다.
- [들꽃 생성기](build_flowers.py)는 다섯 가지 꽃 군집과 작은 풀을 함께 만든다. 열다섯 꼭짓점으로 꽃잎의 가장자리가 말리는 모양을 잡았다. 꽃 군집은 각각 282삼각형, 작은 풀은 120삼각형이다.
- [메타데이터](asset-metadata.json)에서 `75b8b6e`와 비교했다. 19종의 경로·배율·충돌은 같고 삼각형은 7,848개에서 8,366개로 늘었다. 파일 크기는 126,676바이트에서 107,728바이트로 줄었다. 전체 45종은 49,737삼각형, 533,420바이트다.
- [마을에서 비교하기](../../../docs/reviews/2026-12-20-silhouette/village.html). 지면에 반복 배치하는 풀잎의 64×64 질감은 게임에서 만든다. 이 질감은 GLB 용량에 포함되지 않는다.

## 2026-12-20 성소의 식생, 빛꽃과 지붕 (T039)

Codex가 [기존 생성기](build_environment.py)를 다듬어 Blender 5.2.3 LTS에서 15종을 부분 빌드했다. `ABRAXAS_ENV_TARGETS`에 아래 목록을 지정한다.

`tree-round,tree-layered,tree-slender,tree-young,tree-young-twin,tree-young-lean,bush,bush-tall,bush-spread,light-flower,entrance-house,plaza-hall,bakery,library,smithy`

- 수관의 색 경계에서 법선을 이어 붙이고 표면 정점마다 작은 잎을 두 장씩 붙였다. 빛꽃은 세 장씩 겹친 꽃잎이 안쪽으로 모이고 바깥에서 낮게 벌어진다. 줄기와 봉오리의 기울기는 이전과 같다.
- 기슭, 마당, 화로와 서고의 둥근 지붕에 색이 이어지는 유약과 황동 띠를 넣었다. 공방 지붕 아래 길을 향한 면에 황동 시계를 달았다. 바늘은 10시 10분에 고정된다.
- [출력 명세](asset-metadata.json)에서 `193044f`와 비교했다. 식생 10종은 4,638 → 6,654삼각형, 104,884 → 76,904바이트다. 건물 5종은 12,984 → 15,736삼각형, 137,568 → 159,000바이트다. 15종 GLB의 합은 6,548바이트 줄었다.
- 압축한 GLB를 다시 읽고 기준색마다 가장 가까운 정점의 채널 차이가 6/255 이내인지 확인했다. 모델별 치수·충돌·배율·상한·재질 수는 그대로다.
- 개별 GLB, 메타데이터 및 [4면 미리보기](../previews/environment/)를 갱신했다. 전체 키트 `environment_kit.blend`와 구역·전체 미리보기에는 이전 모습이 남아 있다. 적용한 결과는 [성소 산책 화면](../../../docs/reviews/2026-12-20-character-finish/README.md)에서 본다.

## 2026-12-12 광장 빛의 꽃 (`light-flower`, `art/plaza-light-flower`)

- 제작: Claude(graphic-designer). 사람 지시(2026-12-12) "작은 나무 보다는 빛의 꽃을 세워줘"와 함께 받은 참고 그림(어두운 돌밭의 금빛 튤립 봉오리)을 보고 형태만 따랐다. 첫 결과(0.72 m, 가는 줄기)가 가로등처럼 읽혀 사람 지시 "키 낮추고 더 크게. 그리고 이쁘게!"로 다시 만들었다. 참고 그림은 저장소에 넣지 않았다. AI 3D·이미지 생성 모델은 쓰지 않았다.
- 소스: `build_environment.py`의 `build_light_flower`와 도우미 `lf_petal`·`lf_rising_leaf`·`lf_lit_stone`, 실행 `run_light_flower.py`(Blender `5.2.3 LTS`, 부분 빌드). 3차(2026-12-12, "금색 잔처럼 보인다" 검수 반영): 서로 떨어진 뾰족한 꽃잎 여섯 장(겉 셋은 끝이 바깥으로 젖혀지고, 속 셋은 그 틈에서 안으로 모인다). 꽃잎마다 등에 능선을 접어 두 면이 빛을 다르게 받고, 축 쪽 면은 따로 밝은 안감(겉 `gold`, 속 `gold_light`)이라 입구와 틈으로 속빛이 보인다. 등은 높이 구간마다 색을 나눴고(겉 `amber_dark`→`amber`→`amber_light`→`gold`, 속은 한 칸 밝게 `amber`→`amber_light`→`gold`→`gold`) 이웃 꽃잎끼리 한 칸씩 다르다. 줄기와 봉오리는 게임 카메라 반대쪽으로 15° 기울였다(`LF_LEAN_DEG`). 기울기가 보는 방향 평면 안에 있어 화면에서는 곧게 서 있고, 35° 내려다보는 시점에서 봉오리의 입구 대신 옆모습이 보인다. 줄기 밑동에서 화면 좌우 앞으로 휘어 오르다 끝이 말리는 넓은 잎 두 장(윗면 새 팔레트 `lf_leaf_warm` `#9CC77A`, `lf_leaf_warm_light` `#C6DE8E`), 윗면이 금빛을 받는 돌 셋, 이끼 둘.
- 계약: 치수 `0.60 × 0.54 × 0.48 m`, 충돌 원 반지름 `0.22`, 삼각형 `782 / 900`, Draco GLB `18,780 / 40,960 bytes`, 재질 `AbraxasEnvMat` 하나. 예산은 첫 결과의 `500 tri / 30 KiB`에서 올렸다. 팔레트에 잎 윗면용 따뜻한 연두 두 색을 더했다.
- 빛은 GLB가 아니라 런타임(`client/src/scenes/light-flower.ts`)이 만든다. 따뜻한 정점 색(빨강이 파랑·초록보다 넉넉히 앞서는 색)을 발광으로 더하고 그 조각만 AgX 톤 매핑을 건너뛰어 호박색이 탁해지지 않게 했다. 발광은 초록 채널로 등급을 나눠 크림 안감과 끝이 가장 밝다. 봉오리 안의 작은 빛(깊이 검사로 앞 꽃잎에 가려 틈으로만 샌다), 봉오리 뒤 빛무리 카드, 지름 3.3의 바닥 물듦, 떠오르는 크림색 별 모양 알갱이를 셰이더로 그린다. 새 텍스처와 실제 광원은 없다.
- 같이 갱신: GLB, `asset-metadata.json`의 `light-flower` 항목과 summary, 프리뷰 `assets/source/previews/environment/light-flower.png`. AO 진단 PNG는 내용이 같아 바뀌지 않았다. 갱신하지 않음: `environment_kit.blend`, `preview-kit-overview.png`, `preview-zone-entrance-plaza.png`.
- 게임 화면 전후: `docs/reviews/2026-12-12-light-flower/`.

## 2026-12-05 T028-A 성소 소품 (`art/astral-props`)

- 제작: Claude(graphic-designer). Blender `5.3`에서 `build_environment.py`를 부분 빌드(`ABRAXAS_ENV_TARGETS`)로 실행했다. AI 3D·이미지 생성 모델은 쓰지 않았고 모든 형태는 스크립트의 부재 조합이다.
- 목적: 게임 화면에서 아직 마을 생활 소품으로 읽히던 12종을 같은 파일 이름·같은 바운드(`dims`)·같은 충돌로 다시 만들었다. 배치(`content/world/village.json`)와 manifest는 바꾸지 않았다.
- 바꾼 것(옛 인상 → 새 형태):
  - `log` 누운 원통(통나무·두루마리) → 별광석 받침: 낮은 계단식 석판에 높이가 다른 수정 네 개.
  - `bread-crate` 상자·빵 덩어리 → 별모래 접시: 밤돌 접시, 평평한 별모래, 수정 둘, 떠 있는 작은 별. 따뜻한 갈색 덩어리는 빵·머핀으로 읽혀서 뺐다.
  - `barrel` 둥근 통 → 수정 화분: 육각 석분에 금빛 테, 밤빛 수정 다발.
  - `book-stack` 직사각 판 더미(책) → 기록석 돌무더기: 어긋나게 쌓은 다각 석판 셋과 세운 수정.
  - `tool-rack` 판재 선반 → 태엽 아치: 석주 둘과 청동 아치, 시간 톱니·공명 종·망치.
  - `bench` 등받이 공원 벤치 → 초승달 좌대: 등받이 없이 양 끝이 솟는 초승달.
  - `fence` 가로대 울타리 → 성좌 줄: 오벨리스크 둘을 잇는 팽팽한 금빛 지그재그와 꺾이는 곳마다 별. 처진 줄은 줄서기 차단줄로 읽혀서 쓰지 않았다.
  - `streetlight` 옆 팔에 매단 가로등 → 성좌 등롱: 남빛 오벨리스크 위 혼천의 고리 둘과 별.
  - `mushroom` 버섯 갓 → 수정 새싹 셋.
  - `well` 둥근 우물과 지붕 틀 → 빛샘 제단: 지붕 틀을 걷고 가운데 수정 꽃대와 떠 있는 별, 둘레 오벨리스크 셋.
  - `signboard` 비석 앞면의 'S'자 지그재그 → 작은 별자리와 초승달.
  - `smithy` 오두막 지붕·헛간 기둥·가로대 → 팔각 지붕 위 시계 등롱과 첨탑, 앞마당의 석주 아치 위 행성 태엽, 낮은 뒷담.
- 발광 재질은 넣지 않았다. 재질 하나·드로콜 증가 0을 지키려고 밝은 별 색(`gold_light`, `star_blue_light`)을 수정 끝에만 썼다.
- 크기: 바뀐 12개 GLB 합 `58,440 → 70,472 bytes`(+12,032), 환경 GLB 합 `434,948 → 446,980 bytes`, 전체 82 GLB `1,058,448 → 1,070,480 bytes`(+1.1%). 삼각형은 모두 자산별 상한 안이다(`asset-metadata.json`).
- 같이 갱신: GLB 12개, `asset-metadata.json`의 해당 12항목, 프리뷰 `assets/source/previews/environment/<이름>.png` 12장. 갱신하지 않음: `environment_kit.blend`(부분 빌드는 저장하지 않는다), `preview-kit-overview.png`, `preview-zone-entrance-plaza.png`, AO 진단 PNG(값이 0.88 단색이라 내용 변화 없음).
- 게임 화면 전후: `docs/reviews/2026-12-05-astral-props/`.

## 2026-11-05 T018-P3 지면

- agy 429 사용량 한도에 따른 Codex 대체 작업으로 Blender 5.2.3에서 다시 생성했다. 모든 길과 빵집 앞마당의 다각형 경계를 삼각분할에 반영하고 면별 풀·흙색과 흙·돌색 절벽을 적용했다.
- 지면 높이와 배치·충돌 데이터는 유지했다. 외부 바다색은 클라이언트 배경에서 그리며, 연못 물은 기존 지형 메시의 물 표현을 유지했다.

## 2026-11-05 T018-P2 지면

- agy 사용량 한도에 따른 Codex 대체 작업으로 Blender 5.2.3에서 지형을 다시 생성했다.
- 빵집 앞 길의 정점 간격을 줄이고 작은 물결을 더했으며 넓은 풀색 변화, 닳은 앞마당과 두 빵집 기단·인근 나무의 접촉 음영을 정점 색으로 표현했다. 텍스처는 추가하지 않았다.
- 지형은 변경 전 19,378삼각형·99,844 bytes, 변경 후 20,354삼각형·103,092 bytes이며 재질은 하나다. 전체 섬 프리뷰만으로 실제 게임 화면의 인상을 판정할 수는 없다.

## 2026-11-01 대표 에셋 A1 개선

- 개선 제작자: Codex `gpt-6.1-terra` (agy 한도로 대체). 기존 제작 이력은 아래에 유지한다.
- `bakery` 창틀·문 판재·처마·기둥 접합부·기단 석재 이음과 접촉 음영을 보완하고 등갓은 별도 거칠기 0.75, 나머지는 0.93으로 구분했다. 나무와 돌은 팔레트 v2 색과 구조적 경계로 구분한다.
- `tree-round`, `bush`는 가지와 비대칭 잎 덩어리 사이 공간을 사용해 층위를 정리했다. 형태는 Abraxas 원본이며 특정 작품을 모방하지 않았다.
- 비교 이미지는 현재 `main` GLB와 변경 GLB를 동일한 16:9 시점·조명으로 렌더한 것이다. 외부 영상·Sansa·사람의 게임 이미지는 접근하거나 확인하지 않았다.

## 1. 제작 개요 및 모델·도구 버전

- **담당 에이전트 모델**: Gemini 4 Argon (Medium)
- **컨셉 이미지 생성 도구**: Antigravity `image-generator` 서브에이전트 (원본 2D 턴어라운드 컨셉 시트 5종 생성 후 Blender 이미지 파이프라인을 통해 1536×1536 이하 PNG로 `assets/source/concepts/environment/`에 사본 저장)
- **3D 모델링·베이크·GLB 내보내기 도구**: Blender `5.2.3 LTS` (`C:/Program Files/Blender Foundation/Blender 5.2/blender.exe`, 빌드 해시 `e13b728c6880`)
- **소스 스크립트**: `assets/source/environment/build_environment.py`
- **Blender 작업 원본**: `assets/source/environment/environment_kit.blend`
- **메타데이터**: `assets/source/environment/asset-metadata.json`
- **색공간 수정(2026-11-01)**: `build_environment.py`(32종), `build_flowers.py`(6종), `build_terrain.py`(연속 지형 1종)에서 기존 `BYTE_COLOR`/`bm.loops.layers.color` 경유 시 발생하던 이중 음영·비선형 AO 곱을 제거하고, sRGB 팔레트 hex(`#RRGGBB`)를 Linear-sRGB로 정확히 **한 번만** 변환하여 `COLOR_0`(`FLOAT_COLOR`, `CORNER`)에 기록하며, AO 곱도 선형 공간에서 **한 번만**(`ao = max(0.78, min(1.0, ...))`) 적용하도록 수정했다. 내보낸 GLB 39종 전체를 다시 읽어 대표 정점(풀 `#5CC96B` 계열, 흙길 `#F2B35E` 계열, 캐릭터 대표색 및 건물·식생 팔레트)의 `COLOR_0` 선형값을 sRGB로 되돌렸을 때 팔레트 hex와 `±6/255` 이내(`terrain`은 `0.00~1.00/255` 오차)로 일치함을 검증했다.

## 2. 독자적 디자인 원칙 및 원본 근거

- 기존 상용 게임·애니메이션·에셋 팩(KayKit 등)의 건물·가구·식물 도안을 모방하거나 재가공하지 않고, **둥글고 따뜻한 로우폴리 디오라마(rounded, warm low-poly diorama)**라는 품질·톤만 참고하여 32종 키트 전체를 처음부터 독자 설계했다.
- 모든 외곽 모서리에 1~2 segment(폭 0.005~0.025m) 베벨을 적용해 두툼하고 부드러운 실루엣을 확보했다.
- 재질은 불투명 `MeshStandardMaterial` 대응 단일 PBR 재질(`AbraxasEnvMat`, `Metallic = 0.0`, `Roughness = 0.85`)만 사용하고, 모든 색상과 부드러운 상하·접지 자체 AO(최소 밝기 0.76 이상으로 클램프하여 검은 얼룩 방지)는 선형 공간(Linear-sRGB) 버텍스 컬러 `COLOR_0`에 기록했다.
- 나뭇잎·꽃·수초·잔풀까지 알파 카드 없이 얇은 불투명 입체 메쉬로 제작했다.
- 내보내기 시 glTF 2.0 Binary(`.glb`), `+Y Up`, Draco 메시 압축(level 6, position 14bit, normal 10bit, texcoord 12bit, color 12bit)을 적용했다.
- 원점은 바닥 접지면 중앙(`(0, 0, 0)`), 정면은 Blender `-Y` (내보낸 GLB 기준 `+Z`)로 통일했다.
  - `bridge`는 캐릭터 보행 상판이 `y = 0` 부근에 놓이도록 접지 높이를 맞췄고(`minY = -0.025m`, `maxY = 0.325m`), 양옆 난간(`x = ±0.48m`)만 충돌 박스를 두어 중앙 통행을 열었다.
  - `memory-gate`는 좌우 기둥(`x = ±0.55m`, 각 폭 `0.30m`) 사이 중앙 `0.80m` 폭의 통로를 완전히 비워 통과를 막지 않도록 설계했다.
- 연속 지형(`terrain`)은 `content/world/village.json` v2 폴리곤(`bounds.outer`·`holes`·`bridges`, `paths`) 확정 후 전용 스크립트 `assets/source/environment/build_terrain.py`로 생성했다.

## 4. 연속 지형 (`terrain.glb`) 제작 이력

- **소스 스크립트**: `assets/source/environment/build_terrain.py`
- **Blender 작업 원본**: `assets/source/environment/terrain.blend`
- **내보낸 런타임 GLB**: `client/public/assets/abraxas/environment/terrain.glb`
- **미리보기 이미지(쿼터뷰)**: `assets/source/previews/environment/terrain.png`
- **설계 및 구현 상세**:
  - `content/world/village.json` v2(`coast: "organic-v1"`, `outer` 꼭짓점 160개, 둥근 연못 `holes` 꼭짓점 88개)의 월드 좌표계를 그대로 사용하여 Three.js(+Y Up)로 불러왔을 때 `(x -> X, z -> Z)` 위치가 정확히 일치하도록 변환(`X_b = x`, `Y_b = -z`, `Z_b = y`)하고 원점을 `(0, 0, 0)`으로 고정했다.
  - `bounds.outer` 자연 해안선 다각형(160 꼭짓점)을 간선당 3등분 세분화(480 정점, 간격 약 `0.24m`) 및 경량 스무딩하여 해안선 곡선이 매끄럽게 이어지도록 구성하고, 상판 높이 `y = 0.0m`, 전체 두께 `0.35m`(`minY = -0.35m`, `maxY = 0.0m`)의 두툼한 섬 지면과 외곽 6단 둥근 잔디 베벨·따뜻한 흙/돌 단면(`#B88C6A`, `#9B7355`, `#878378`, `#6E4E37`)을 유지했다. 섬 밖 바다는 엔진에서 그리므로 포함하지 않았다.
  - `bounds.holes` 내부 둥근 연못(88 꼭짓점 -> 176 정점으로 세분화)은 부드러운 4단 제방 베벨을 거쳐 수면 높이 `y = -0.08m`로 낮춘 연못 메쉬로 구성하고, 수심에 따른 청록·하늘색(`#7ED3FA` -> `#5BC0F8` -> `#3FA0DF`) 그라데이션과 물가 자체 AO를 선형 공간에서 한 번만 곱해 표현했다.
  - `paths` 배열의 모든 길 구간(폭 `path.width = 0.9m`)과 3방향 교차로 구간을 따라 적응형 Constrained Delaunay 정점을 배치하고, 중심부(`#F5C276`, `#F2B35E`)부터 가장자리(`#D99B4E`)까지 `smoothstep`으로 부드럽게 풀색과 섞이도록 `FLOAT_COLOR` 버텍스 컬러(`COLOR_0`)에 기록했다.
  - 지면 풀색은 환경 키트 식생과 동일한 톤(`#5CC96B`, `#7EE089`, `#3A9E57`)의 등방성 밝기 변화와 해안·연못가 자체 AO(`0.85 ~ 1.0`, 절벽 하단 최소 `0.78`)를 선형 공간에서 단 한 번 적용했다.
  - **색상 검증 (`verify_glb_colors`, 허용 오차 `±6/255`)**:
    - `grass` (`#5CC96B`): 실측 `#5CC96B` (`92.00, 201.00, 107.00`), 오차 `0.00/255`
    - `grass_dark` (`#3A9E57`): 실측 `#3B9F58` (`59.00, 159.00, 88.00`), 오차 `1.00/255`
    - `grass_light` (`#7EE089`): 실측 `#7EE089` (`126.00, 224.00, 137.00`), 오차 `0.00/255`
    - `path` (`#F2B35E`): 실측 `#F2B35E` (`242.00, 179.00, 94.00`), 오차 `0.00/255`
    - `path_center` (`#F5C276`): 실측 `#F5C276` (`245.00, 194.00, 118.00`), 오차 `0.00/255`
    - `path_edge` (`#D99B4E`): 실측 `#D99B4E` (`217.00, 155.00, 78.00`), 오차 `0.00/255`
  - **실측 예산**: 삼각형 `17,208`개 (상한 `30,000`개 이하), Draco 압축 GLB `96,332` bytes (`94.07 KiB`, 상한 `1 MiB` 이하), bounds `width = 39.0778m`, `depth = 34.3814m`, `height = 0.35m` (`minX = -19.5389`, `maxX = 19.5389`, `minY = -0.35`, `maxY = 0.0`, `minZ = -17.1907`, `maxZ = 17.1907`).

## 3. 원본 컨셉 시트 목록 및 프롬프트 기록

### 3.1 `buildings-part1.png` (`entrance-house`, `plaza-hall`, `bakery`)
- **원본 생성 경로**: `C:/Users/jake1/.gemini/antigravity-cli/brain/6a2c885b-bc0a-4d18-81f4-5af4e2830d05/abraxas_buildings_part1_concept_sheet_1793496358050.jpg`
- **저장소 사본 경로**: `assets/source/concepts/environment/buildings-part1.png`
- **생성 프롬프트**:
  > Generate an original 2D concept sheet PNG for the Abraxas environment kit: Buildings Part 1 (`entrance-house`, `plaza-hall`, `bakery`). Style & Tone: Original rounded, warm low-poly diorama style with chunky beveled silhouettes, matte opaque materials, and cozy pastel-natural colors. Do NOT imitate or reference any existing game, anime, or asset pack. Layout requirements on a clean cream background (#FFF8EC): 1. `entrance-house` (1.4x1.2x1.4m): A welcoming small cottage with a rounded gable roof, arched wooden door, warm lantern, and small signpost. Show Front view, Side view, and 3/4 Isometric view. 2. `plaza-hall` (1.8x1.5x1.6m): A community hall with a gentle stepped roof, small central bell/clock turret, wide double doorway, and fabric bunting. Show Front view, Side view, and 3/4 Isometric view. 3. `bakery` (1.6x1.4x1.5m): A cozy bakery with a rounded brick oven chimney, warm amber/terracotta awning, display window, and bread motif sign. Show Front view, Side view, and 3/4 Isometric view. 4. Include a color palette chip strip at the bottom showing cream (#FFF8EC), ink (#3B2A22), wood (#9B7355), stone (#B1ADA2), warm coral (#FF7A59), and warm gold (#FFB020).
- **채택 이유**: 어귀 안내인의 집(둥근 박공지붕·등불·표지판), 광장 회관(단차 지붕·중앙 시계/종탑·가랜드), 빵집(벽돌 화덕 굴뚝·줄무늬 어닝·빵 간판)의 실루엣이 명확히 구분되며 따뜻한 크림·목재 톤을 일관되게 유지함.

### 3.2 `buildings-part2.png` (`library`, `smithy`, `lake-pavilion`)
- **원본 생성 경로**: `C:/Users/jake1/.gemini/antigravity-cli/brain/6a2c885b-bc0a-4d18-81f4-5af4e2830d05/abraxas_buildings_part2_concept_sheet_1793496364782.jpg`
- **저장소 사본 경로**: `assets/source/concepts/environment/buildings-part2.png`
- **생성 프롬프트**:
  > Generate an original 2D concept sheet PNG for the Abraxas environment kit: Buildings Part 2 (`library`, `smithy`, `lake-pavilion`). Style & Tone: Original rounded, warm low-poly diorama style with chunky beveled silhouettes, matte opaque materials, and cozy pastel-natural colors. Do NOT imitate or reference any existing game, anime, or asset pack. Layout requirements on a clean cream background (#FFF8EC): 1. `library` (1.8x1.5x1.8m): A tall, tranquil library building with a steeply pitched rounded roof, circular skylight window, arched doorway, and subtle purple/slate roof tiles (#8E6BFF muted with slate/wood). Show Front view, Side view, and 3/4 Isometric view. 2. `smithy` (1.8x1.4x1.5m): A sturdy forge building with a chunky stone hearth chimney, timber roof overhang, open workbench alcove, and teal/slate accents (#14B8A6 muted with stone #B1ADA2). Show Front view, Side view, and 3/4 Isometric view. 3. `lake-pavilion` (1.6x1.4x1.4m): A scenic lakeside pavilion with four rounded wooden pillars, low railings (closed perimeter, no interior entry), and a curved octagonal/hip roof in soft teal-wood tones. Show Front view, Side view, and 3/4 Isometric view. 4. Include a color palette chip strip at the bottom showing cream (#FFF8EC), ink (#3B2A22), wood (#9B7355), stone (#B1ADA2), soft violet (#8E6BFF), and teal (#14B8A6).
- **채택 이유**: 도서관의 높은 박공지붕·원형 채광창·측면 서가, 대장간의 석조 화덕 굴뚝·우측 개방 처마·모루, 호수 쉼터의 4기둥·막힌 난간·청록 모임지붕이 구역별 성격을 직관적으로 드러냄.

### 3.3 `landmarks-props.png` (`well`, `streetlight`, `bench`, `fence`, `festival-stage`, `memory-gate`, `bridge`)
- **원본 생성 경로**: `C:/Users/jake1/.gemini/antigravity-cli/brain/6a2c885b-bc0a-4d18-81f4-5af4e2830d05/abraxas_plaza_structural_landmarks_concept_sheet_1793496362463.jpg`
- **저장소 사본 경로**: `assets/source/concepts/environment/landmarks-props.png`
- **생성 프롬프트**:
  > Generate an original 2D concept sheet PNG for the Abraxas environment kit: Plaza & Structural Landmarks (`well`, `streetlight`, `bench`, `fence`, `festival-stage`, `memory-gate`, `bridge`). Style & Tone: Original rounded, warm low-poly diorama style with chunky beveled edges and matte opaque surfaces. Do NOT imitate or reference any existing game, anime, or asset pack. Layout requirements on a clean cream background (#FFF8EC): For each item, show Front, Side, and 3/4 Isometric views: 1. `well` (0.8x0.8x0.8m): Round stone curb with two wooden posts and a small pitched shingle roof. 2. `streetlight` (height 1.0m): Rounded dark-timber/iron post with a curved arm and warm glowing lantern. 3. `bench` (0.8x0.35x0.45m): Chunky rounded wooden park bench with backrest. 4. `fence` (1.0x0.12x0.45m): Low modular wooden post-and-rail fence segment. 5. `festival-stage` (1.8x1.2x1.0m): Low wooden platform stage with back arch posts and festive bunting flags. 6. `memory-gate` (1.4x0.5x1.6m): Ancient stone archway with two wide pillars (clear open passage in the middle) and carved top lintel. 7. `bridge` (1.0x2.0x0.35m): Low-arch wooden footbridge with flat deck at y=0 and two side railings leaving the center open for walking. Include a color palette chip strip at the bottom (#FFF8EC, #3B2A22, #9B7355, #B1ADA2, #F2B35E, #FFB020).
- **채택 이유**: 광장 소품과 기억의 문·다리의 통행 개방 구조가 명확하며, 3등신 캐릭터(0.60m) 비례와 어울리는 두툼한 비례감을 갖춤.

### 3.4 `nature-foliage.png` (나무 4종, 식생 5종, 바위 2종, 물가 소품 3종)
- **원본 생성 경로**: `C:/Users/jake1/.gemini/antigravity-cli/brain/6a2c885b-bc0a-4d18-81f4-5af4e2830d05/abraxas_environment_concept_sheet_1793496360216.jpg`
- **저장소 사본 경로**: `assets/source/concepts/environment/nature-foliage.png`
- **생성 프롬프트**:
  > Generate an original 2D concept sheet PNG for the Abraxas environment kit: Trees, Foliage, Rocks & Water Props (`tree-round`, `tree-layered`, `tree-slender`, `tree-young`, `bush`, `flower-bed`, `grass-tuft`, `mushroom`, `pebbles`, `rock-small`, `rock-large`, `water-reed`, `water-flower`, `shore-post`). Style & Tone: Original rounded, warm low-poly diorama style with opaque 3D geometry (no flat alpha cards), chunky beveled silhouettes, and soft gradients. Do NOT imitate or reference any existing game or asset pack. Layout requirements on a clean cream background (#FFF8EC) with Front, Side, and 3/4 views: 1. Trees (4 types): `tree-round` (spherical cluster canopy, 1.5m), `tree-layered` (tiered conical canopy, 1.8m), `tree-slender` (tall upright oval canopy, 1.6m), `tree-young` (small sapling, 1.2m). 2. Ground plants: `bush` (rounded shrub, 0.6x0.5x0.4m), `flower-bed` (low border with 5-color chunky blossoms, 0.7x0.5x0.25m), `grass-tuft` (chunky 3D blades), `mushroom` (small rounded cap cluster), `pebbles` (smooth flat river stones). 3. Rocks: `rock-small` (0.4m beveled boulder), `rock-large` (0.8m layered rounded boulder). 4. Water edge: `water-reed` (cattail reeds, 0.35m), `water-flower` (floating lily pad with blossom, 0.12m), `shore-post` (wooden mooring bollard, 0.50m). Include palette chips (#5CC96B, #3A9E57, #9B7355, #B1ADA2, #5BC0F8, #FF7A59, #FFB020, #8E6BFF).
- **채택 이유**: 나무 4종(`round`, `layered`, `slender`, `young`)의 수관 실루엣이 뚜렷이 구별되며, 5색 꽃 화단과 물가 수초·수련·말뚝이 모두 불투명 입체 덩어리로 표현됨.

### 3.5 `life-props.png` (`bread-crate`, `book-stack`, `tool-rack`, `barrel`, `log`)
- **원본 생성 경로**: `C:/Users/jake1/.gemini/antigravity-cli/brain/6a2c885b-bc0a-4d18-81f4-5af4e2830d05/abraxas_life_props_concept_sheet_1793496359725.jpg`
- **저장소 사본 경로**: `assets/source/concepts/environment/life-props.png`
- **생성 프롬프트**:
  > Generate an original 2D concept sheet PNG for the Abraxas environment kit: Life Props (`bread-crate`, `book-stack`, `tool-rack`, `barrel`, `log`). Style & Tone: Original rounded, warm low-poly diorama style with chunky beveled edges and matte opaque surfaces. Do NOT imitate or reference any existing game or asset pack. Layout requirements on a clean cream background (#FFF8EC) showing Front, Side, and 3/4 Isometric views for each of the 5 props: 1. `bread-crate` (0.36x0.28x0.25m): Slatted wooden crate filled with warm golden loaves and rolls. 2. `book-stack` (0.36x0.28x0.30m): Tied stack of thick hardcover books with colorful spines (violet, teal, cream, amber). 3. `tool-rack` (0.56x0.32x0.55m): Wooden A-frame rack holding simple rounded smithing tools (tongs, mallet, shovel). 4. `barrel` (diameter 0.30m, height 0.42m): Plump wooden stave barrel with two dark metal/wood hoops. 5. `log` (0.60x0.20x0.22m): Cut timber log with warm bark, pale wood end-grain rings, and a tiny sprout. Include a color palette chip strip at the bottom (#FFF8EC, #3B2A22, #9B7355, #B1ADA2, #FFB020, #8E6BFF, #14B8A6).
- **채택 이유**: 빵집·도서관·대장간·호숫가 주변에 배치할 생활 소품 5종이 각 구역의 서사와 색감을 자연스럽게 보강함.

## 4. 추가 식생 에셋 6종 (`build_flowers.py`)

- **소스 스크립트**: `assets/source/environment/build_flowers.py`
- **실행 도구**: Blender `5.2.3 LTS` (`C:/Program Files/Blender Foundation/Blender 5.2/blender.exe`, 빌드 해시 `e13b728c6880`)
- **미리보기 시트**: `assets/source/previews/environment/flowers.png` (0.60m SD 캐릭터 마네킹과 나란히 3/4 쿼터뷰 및 정면 입면 비교)
- **추가 항목 및 독자 설계 근거**:
  - **작은 들꽃 무리 5종** (`flower-cluster-red` `#FF5A5F`, `flower-cluster-yellow` `#FFD23F`, `flower-cluster-white` `#FFF8EC`, `flower-cluster-pink` `#FF7EB6`, `flower-cluster-purple` `#9B7BFF`):
    - 화단 목재 상자나 흙 둔덕 없이 지면(`z = 0`)에서 곧바로 줄기 4개(활짝 핀 5꽃잎 원판 3송이 + 봉오리 1송이)와 바닥의 작은 입체 잎 4장이 솟아오르는 일반적인 들꽃 군집 형태로 독자 제작했다.
    - 각 꽃송이는 알파 카드 없이 볼록한 로우폴리 5장 꽃잎 원판과 중심 수술 원기둥으로 구성되며, 단일 불투명 재질(`AbraxasEnvMat`)과 선형 버텍스 컬러 `COLOR_0` + 하단 자체 AO를 적용했다.
    - 치수는 지름 `0.28m × 0.28m`, 높이 `0.14~0.17m`, 충돌 없음(`collision: []`), 삼각형 `280 tris` (예산 300 이하), Draco GLB `7,356~7,432 bytes` (예산 20KB 이하)를 충족한다.
  - **작은 잔풀 1종** (`grass-small`):
    - 기존 `grass-tuft`보다 작은 식생 군집 배치용으로, 지름 `0.18m × 0.18m`, 높이 `0.10m`, 충돌 없음(`collision: []`), 삼각형 `112 tris` (예산 120 이하), Draco GLB `3,632 bytes`로 제작했다.

## 5. 경계의 성소 전면 리빌드 (2026-12-02)

- **기준**: `docs/design/cosmic-overhaul-canon.md` 2.1절·4절, `.agents/rules/design-policy.md`. 팔레트 판은 `astral-sanctum-v1`.
- **소스**: `build_terrain.py`, `build_flowers.py`, `build_environment.py` (Blender 5.2.3 LTS). 세 스크립트 모두 Claude가 독자 작성했고 외부 에셋과 특정 상용 게임의 외관을 쓰지 않았다.
- **보존한 계약**: GLB 키와 파일명, 원점, 치수(`ASSET_SPECS.dims`), 충돌, 삼각형·바이트 상한. 이전 커밋의 `asset-metadata.json`과 비교해 충돌·치수·상한이 모두 같다.
- **조형 전환**: 입구 집 → 등불 성소(백자 볼트와 푸른 별등), 광장 회관 → 중심 신전(성좌 원반과 천체의), 빵집 → 온기의 화로 정자(호박빛 구름 돔, 초승달과 꿈씨앗), 도서관 → 별자리 서고 천문관(남보라·청동 돔과 서판 아치), 대장간 → 시간의 모루(청록 다면 지붕, 행성 태엽 고리, 성운 불꽃), 호수 정자 → 거울 호수 정자, 축제 무대 → 성좌의 밤 연회 제단, 기억의 문 → 마주 선 알 껍질 두 조각(금빛 균열, 남보라 안감).
- **식생**: 나무 네 종을 청록·라벤더·은청·별빛 산호로 나누고, 들꽃은 다섯 갈래 별꽃으로 바꿨다. 에셋 키의 색 이름(`-red` 등)은 런타임 계약이라 그대로 두었다.
- **빌드 변경**: `build_environment.py`를 인자 없이 돌리면 33종을 모두 내보낸다(이전에는 3종만 내보냈다). 빵집의 두 번째 재질을 없애 프리미티브가 2개에서 1개로 줄었다.
- **미리보기**: 에셋별 4분할 시트, `preview-zone-entrance-plaza.png`, `preview-kit-overview.png`, `flowers.png`, `terrain.png`. 배경과 조명 색은 `light-rig.ts`의 성소 무드를 따른다. Blender 프리뷰는 형태 확인용이며 게임 화면 합격 근거가 아니다.
