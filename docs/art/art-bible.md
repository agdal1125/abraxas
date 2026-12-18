# Abraxas 아트 바이블 (Art Bible)

> **단일 현행 아트 기준 (2026-12-06 제정 · 체크포인트 ① 확정 반영):** 이 문서는 `docs/tasks/T029-graphics-alignment.md` 및 [ADR-0007](../adr/0007-painted-cards-camera-matched.md)에 따라 카메라 매칭 그림 카드와 성소 환경·조명·파이프라인의 단일 기준을 정의한다. 옛 기준 문서(`style-guide.md`, `quality-environment.md`, `polyfork-review.md`)는 [docs/art/archive/](archive/)로 보관되었다.
> 성좌의 마당(`02-hub`) 파일럿 전후 비교 검증(체크포인트 ①)을 거쳐 톤 매핑(`AgX`), 4챕터 무드 수치, 지면·장식 밀도, M2 35° 카드 보정 규격을 최종 확정했다.

---

## 1. 적용 범위와 우선순위

문서 간 충돌이 발생할 경우 아래 순서로 우선한다. 단, 어떤 아트·연출 기준도 [측정 무결성 규칙](../../.agents/rules/game-design-policy.md)을 침해할 수 없다.

1. **정본 명세**: [docs/design/cosmic-overhaul-canon.md](../design/cosmic-overhaul-canon.md) (세계관, 비인간 원형 15체 외형·대표색, 성좌 팔레트, 세 개의 거울 계약)
2. **디자인 정책**: [.agents/rules/design-policy.md](../../.agents/rules/design-policy.md) (해상도·가로 우선·비인간 원형·에셋 용량·측정 오염 금지 경계)
3. **아트 바이블 (본 문서)**: `docs/art/art-bible.md` (3D 환경·조명·카메라·그림 카드·M2 파이프라인·합격 게이트)
4. **디자인 시스템**: [docs/art/design-system.md](design-system.md) (UI 토큰, 별자리 석판 컴포넌트, 글꼴, 대비)

- [docs/art/immersion-policy.md](immersion-policy.md)의 4절·6절·7절(실제 게임 화면 가독성 판정, 플랫 셰이딩·단일 AO·예산, 검수 절차)은 본 문서와 충돌하지 않는 범위에서 유효하다.

---

## 2. 카메라 규격

성소는 `THREE.OrthographicCamera` 기반의 **정사영 쿼터뷰** 고정 카메라를 사용한다(`client/src/scenes/village.ts`, `client/src/scenes/light-rig.ts`). 줌·회전 사용자 조작은 두지 않는다.

| 항목 | 값 / 상수 | 설명 |
| --- | --- | --- |
| 카메라 투영 | `OrthographicCamera` | 원근 왜곡 없는 디오라마 구도 |
| 내려다봄 각도 | `VIEW_TILT = 35°` (`degToRad(35)`) | 지면 기준 카메라 부각 |
| 방위각 | `CAMERA_YAW = 45°` (`Math.PI / 4`) | `+x, +z` 대각선에서 `(-1, -, -1)` 방향을 주시 (`CAMERA_OFFSET = (10, 10 * tan(35°) * √2, 10)`) |
| 주인공 투영 높이 | **약 70 CSS px** | `village.ts`의 `viewHalfHeight = height * clientHeight / 140` 계산으로 뷰포트 높이에 맞춰 유지 |
| 지원 해상도 | `740×360` · `844×390` (주 검증) ~ `1280×720` | 가로 우선. 모바일 세로는 회전 안내 오버레이 표시 |

### `CARD_NARROW = cos(35°)` 원리

수직으로 세워 둔 평면 카드(`PlaneGeometry`)를 정사영 카메라로 `35°` 위에서 내려다보면, 화면 Y축으로 투영되는 카드의 세로 높이는 실제 높이의 $\cos(35^\circ) \approx 0.819$배로 줄어든다.  
따라서 `SpriteFigure`(`client/src/scenes/sprite-figure.ts`)는 카드 메쉬의 가로 배율에도 같은 비율인 `CARD_NARROW = Math.cos(THREE.MathUtils.degToRad(35))`를 적용(`mesh.scale.set(CARD_NARROW, breath, 1)`)한다. 이를 통해 `village.ts`가 기대하는 투영 높이(약 70 CSS px)를 유지하면서도 그림 원화의 가로·세로 비율이 세로로 눌리거나 가로로 뚱뚱해지지 않게 보존한다.

---

## 3. 조명 규격

### 태양 방향 및 씬 조명

- **키 라이트 방향(`SUN_DIRECTION`, `light-rig.ts`)**: `new THREE.Vector3(-3.2, 5.6, 5.3).normalize()`
  - 씬에서 태양을 향하는 벡터이며, 카메라가 `(-1, -, -1)`을 바라볼 때 태양은 **화면 좌상단 앞**에 위치한다.
  - 그림자는 지면 오른쪽·뒤쪽으로 비스듬히 드리우고, 건물의 두 가시 벽면(빛 받는 면과 그늘 면) 사이에 뚜렷한 밝기 대비(목표 휘도비 ≥ 1.5)를 만든다.
- **후처리 미사용**: SSAO, 블룸 등 후처리 패스는 사용하지 않는다.
- **톤 매핑 (체크포인트 ① 확정)**: `renderer.toneMapping = THREE.AgXToneMapping`, `renderer.toneMappingExposure = 1.12` (`client/src/scenes/village.ts`; `?tm=agx|neutral|none` A/B 검증 쿼리 파라미터 지원, `none`일 때만 노출 `1`). Neutral 대비 건물 벽면 휘도비 `3.24×`를 확보하면서도 어두운 틈새와 출입구 암부를 뭉개지 않아 AgX를 최종 채택했다.

### 4챕터 무드 표 (`LightMood`)

조명 무드는 오직 스토리 챕터(`entrance` → `waking`, `hub`/`interlude` → `sanctum`, `festival` → `festival`, `gate`/`confession`/`ending` → `gate`)에만 종속되며, 선택지·답변·화자에 따라 변하지 않는다. 아래 표는 체크포인트 ① 검증을 거쳐 `client/src/scenes/light-rig.ts`(`MOODS`)에 확정된 기준값이다.

| 무드 (`LightMood`) | 태양색 / `sunIntensity` | 하늘·지면 반구광 / `skyIntensity` | 구름 음영 `shade` | 카드 `figure` (`tint` / `rim` / `rimStrength` / `bounce`) |
| --- | --- | --- | --- | --- |
| `waking` | `#FFE2CF` / `3.15` | 하늘 `#D2CBF4` · 지면 `#524A78` / `0.92` | `[0.87, 0.87, 0.96]` | `#F2DFD2` / `#FFC9A8` / `0.35` / `#FFC9A8` |
| `sanctum` | `#FFE8D6` / `3.35` | 하늘 `#C4BEF0` · 지면 `#4A426E` / `0.85` | `[0.84, 0.83, 0.95]` | `#EAE2F2` / `#D9CBFF` / `0.35` / `#C9B8F5` |
| `festival` | `#FFD9A8` / `3.05` | 하늘 `#9E98E0` · 지면 `#3A3260` / `0.80` | `[0.80, 0.80, 0.94]` | `#F0D5BC` / `#FFD08A` / `0.4` / `#FFC46B` |
| `gate` | `#F3E6FF` / `3.25` | 하늘 `#B9C6F2` · 지면 `#3F3A6A` / `0.90` | `[0.85, 0.86, 0.97]` | `#DBD9F0` / `#CFE0FF` / `0.4` / `#B9C6F2` |

### 카드 조명(`figure-light.ts`) 및 원화 생성 시 빛 규칙

- 그림 카드는 `MeshBasicMaterial({ alphaTest: 0.4, alphaToCoverage: true, toneMapped: false, side: THREE.DoubleSide })`를 사용해 씬 방향광·반구광의 영향을 직접 받지 않는다. `alphaToCoverage`로 오린 가장자리에도 주변 메쉬와 같은 MSAA가 걸린다(2026-12-08).
- 원화 셀은 화면 속 카드 높이의 약 4배다. 기본 밉 선택은 그림을 주변 메쉬 모서리보다 흐리게 만드므로, 카드 셰이더는 원화를 LOD 바이어스 `-0.75`로 한 단계 선명하게 읽는다(2026-12-08).
- **그림자**: 카드는 카메라를 보고 서 있어 태양에서 보면 거의 옆면이다. 그래서 같은 지오메트리를 태양 쪽으로 돌린 쌍둥이 카드(`SpriteFigure.shadow`)가 그림자를 드리운다. 이 카드는 `SHADOW_ONLY_LAYER`에만 있어 태양 그림자 카메라만 그리고 화면에는 나오지 않는다. 그림자 패스 드로콜이 화면 안 카드 수만큼 는다(성소 빵집 앞 222 → 229). 발밑 접지 원반(`BlobShadows`)은 그대로 둔다(2026-12-08).
- 대신 `lightFigureMaterial`이 `FIGURE_LIGHT` 유니폼을 읽어 프래그먼트 셰이더에서 3가지를 합성한다:
  1. `tint`: 챕터 색온도 승산
  2. `bounce`: 발밑(`vMapUv.y` 하단 `0..0.24`) 지면 반사광(`BlobShadows`의 `setBounce` 헤일로와 동기화)
  3. `rim` · `rimStrength`: 화면 우상단 `rimDirection = (0.75, 0.66)` 방향으로 1.4 화면 픽셀 안쪽의 경계 픽셀에 얇은 역광 테두리 추가(**림 라이트는 런타임 전용**). 3.2픽셀·강도 0.6~0.7일 때는 연보라 후광이 스티커 외곽선처럼 읽혀 2026-12-08에 줄였다.
- **원화/시트 생성 시 필수 빛 규칙**:
  > **"좌상단 앞 키 라이트, 그림 속 림 라이트 금지"**  
  원화 자체에 밝은 역광 림 라이트를 그려 넣으면, 3/4 시점 좌우 반전(`mirrored`) 시 빛 방향이 뒤집히고 런타임 `figure-light.ts`의 림 라이트와 이중으로 겹쳐 인물이 배경 위로 붕 뜨게 된다.

---

## 4. 캐릭터 그림 카드 규격

### T036 작업 브랜치의 회전 검증

2026-12-18 사용자 확인 범위에서 15체의 마을 모습에 [입체 모델을 적용해 비교했다](../reviews/2026-12-18-turns/README.md). 각 인물은 `turn-figures.ts`의 형태와 `turn-rig.ts`의 공통 재질로 그린다. `turn-figure.ts`가 시선과 걸음, 꼬리를 움직이며 선택 중에는 자세를 멈춘다. 카메라와 조명 무드, 대화 초상화는 유지한다. 정식 아트 기준 변경은 실기기와 사람 검수 뒤 판단한다.

기존 15체(`player`, `demi`, 4신수, 성소 정령 9체)의 `SpriteFigure`(`client/src/scenes/sprite-figure.ts`) 그림과 아래 규격은 대조와 복원에 쓴다.

### 8방향 5열 아틀라스 (2026-12-07 확정, `cols: 5`)

- 15체 전원을 **5열 8방향** 아틀라스로 확장한다(2026-12-07 사람 결정). 한 행은 왼쪽부터 **정면(`0`) · 정면 3/4(`1`) · 완전 측면 90°(`2`) · 후면 3/4 135°(`3`) · 뒷면(`4`)** 이다. 가운데 세 열은 모두 화면 왼쪽(image-left)을 보며, 오른쪽을 향할 때는 UV를 좌우 반전해 8방향을 만든다.
- 원화: 기존 3방향 시트 `<id>.jpg` + 추가 2방향 시트 `<id>-extra.{png,jpg}`(왼쪽 side90, 오른쪽 back34). `player`·`demi` 걷기는 `walk-{front,side,side90,back34,back}` 5스트립.
- `pickView(relative, current, 5)` 경계: `22.5° · 67.5° · 112.5° · 157.5°`(`EDGES_8`), 히스테리시스 `±5.4°`(`HOLD_8 = 0.03π`).
- 런타임은 `SPRITES[key].cols`가 없으면 아래 3열 규칙을 그대로 쓴다(이행 기간 호환).

### 3방향 시점과 경계 히스테리시스 (`pickView`, 3열 호환)

- 아틀라스 한 행은 왼쪽부터 **정면(`FRONT = 0`) · 3/4 좌측(`SIDE = 1`) · 뒷면(`BACK = 2`)** 3열로 구성한다.
- 3/4 시점은 항상 **화면 왼쪽(image-left)** 을 바라보도록 고정한다. 캐릭터가 화면 오른쪽(`relative > 0`)을 향할 때는 `mirrored = (view === SIDE && relative > 0)` 조건으로 UV 좌우를 반전한다.
- `pickView(relative, current)` 경계각 및 히스테리시스:
  - `FRONT_EDGE = 0.3 * π` (**54°**), `BACK_EDGE = 0.7 * π` (**126°**)
  - `EDGE_HOLD = 0.04 * π` (**±7.2°**): 현재 시점이 `FRONT`면 61.2°까지 유지, `SIDE`면 46.8°~133.2° 사이 유지, `BACK`이면 118.8°까지 유지
  - `VIEW_REST = 0.12`초: 시점 전환 후 최소 0.12초 동안 재전환을 막아 경계선 위에서 카드가 깜빡이지 않게 한다.

### `WORLD` 키 높이 표 (15체)

`assets/source/concepts/characters-v3/build_cards.py`(`TARGET_PX_PER_UNIT = 420.0`, `WORLD_HEIGHT_SCALE = 1.04`, `WORLD_SCALE_ADJ = {"demi": 0.84}`) 및 기존 `characters-v2/build_sprites.py` `WORLD` 기준 높이와 `sprite-figure.ts` `SPRITES` 등록 매핑 (파일럿 3체 `player`·`sola`·`demi`는 M2 v3 확정치, 나머지 12체는 v3 롤아웃 진행):

| 아틀라스 ID | `SPRITES` 키 | 표시명 (KO) | `WORLD` 기준 높이 | `SPRITES.height` (확정 / 현행) | 걷기 행 |
| --- | --- | --- | ---: | ---: | --- |
| `player` | `player` | 주인공 | `0.70` | **`0.743`** (M2 확정) | 4프레임 (`sole = 0.0367`) |
| `sola` | `char-a` | 솔라 | `0.82` | **`0.820`** (M2 확정) | 없음 |
| `pomu` | `char-b` | 포무 | `0.74` | `0.754` (v2, v3 이관 예정) | 없음 |
| `selen` | `char-c` | 셀렌 | `0.80` | `0.818` (v2, v3 이관 예정) | 없음 |
| `tors` | `char-d` | 토르스 | `0.74` | `0.752` (v2, v3 이관 예정) | 없음 |
| `wisp` | `resident-postman` | 문지기령 | `0.62` | `0.622` (v2, v3 이관 예정) | 없음 |
| `garland` | `resident-stage` | 빛줄 정령 | `0.72` | `0.725` (v2, v3 이관 예정) | 없음 |
| `hearth` | `resident-tasting` | 온기 정령 | `0.70` | `0.707` (v2, v3 이관 예정) | 없음 |
| `archive` | `resident-books` | 서고 정령 | `0.72` | `0.727` (v2, v3 이관 예정) | 없음 |
| `anvil` | `resident-workshop` | 모루 정령 | `0.70` | `0.696` (v2, v3 이관 예정) | 없음 |
| `shore` | `resident-fisher` | 물가 정령 | `0.70` | `0.702` (v2, v3 이관 예정) | 없음 |
| `drifter` | `resident-merchant` | 유랑 정령 | `0.70` | `0.713` (v2, v3 이관 예정) | 없음 |
| `little-a` | `resident-villager-a` | 작은 정령 A | `0.56` | `0.572` (v2, v3 이관 예정) | 없음 |
| `little-b` | `resident-villager-b` | 작은 정령 B | `0.58` | `0.587` (v2, v3 이관 예정) | 없음 |
| `demi` | `demi` | 데미 | `0.40` | **`0.443`** (M2 확정, `WORLD_SCALE_ADJ = 0.84`) | 4프레임 (`sole = 0.0516`) |

### 발밑 공통 기준선 · 시트 · 용량 상한

- **발밑 공통 기준선**: 모든 셀에서 발의 가로 중심(`anchor`)을 셀 중앙에, 발바닥 접지선(`ground`)을 동일한 가로 기준선에 맞춘다. 걷기 시 카메라 쪽으로 내딛는 발이 기준선 아래로 내려오면 `walk.sole` 비율만큼 아래 여백을 두고 `PlaneGeometry` 중심을 `0.5 - sole`만큼 올려 땅에 묻히지 않게 한다.
- **시트 형식**: **5열 × 1행**(서 있는 자세) 또는 걷기 포함 **5열 × 5행**(1행 서기 + 2~5행 걷기 4프레임, `player`·`demi`만). 추가 원화가 없는 캐릭터는 3열로 남는다.
- **셀 높이 상한**: **≤ 384 px**
- **스프라이트 총 용량**: `client/public/assets/abraxas/sprites/*.webp` 15체 합계 **≤ 1.6 MB**(1,600,000 bytes). `check-abraxas-assets.mjs`가 단언한다. 액터의 `content/assets/manifest.json` 항목은 충돌 반경 계약만 두고 `path`가 이 아틀라스를 가리킨다(구 캐릭터 GLB는 2026-12-07 제거).
- **가로 찌그러짐 금지**: 카드의 가로 배율은 항상 `scale.x === CARD_NARROW`로 고정한다. 걷기·대화·숨쉬기 연출은 `position.y`(들썩임), `rotation.z`(기울기), `scale.y`(1% 호흡)만 사용한다.

---

## 5. 환경 규격

- **건물·소품 (각진 저폴리 플랫 셰이딩 유지)**: 건물과 소품 GLB는 면이 살아 있는 플랫 셰이딩, 정점 색(`COLOR_0`), 부재 단위 조형, 단일 AO, 실시간 그림자를 유지한다(`T018-P3` 방향). 환경 GLB 자체의 모델링은 고치지 않는다.
- **지면·길 (부드러운 셰이딩 + 필드 기반 경계)**: 지면과 길에 한해 부드러운 셰이딩과 런타임 `path-field` 기반 경계 블렌딩을 적용해 길 내부 삼각형 모자이크 및 경계 톱니 왜곡을 제거한다. `path-field.ts`(`PathField`)가 섬 경계 상자 위에 **`0.08` 월드 단위/텍셀**(`texel = 0.08`, `PATH_FIELD_RANGE = 5`)의 `DataTexture`(`LinearFilter`)를 생성하고, `nature-biome.ts`(`paintGround`)가 길 가장자리에서 약 **`0.09` 월드 단위**(`halfWidth = 0.45` 기준 `0.20 × 0.45 = 0.09u`) 폭으로 이끼와 부드럽게 페더링한다. 구역 색조 변화와 별모래 길의 별빛 반짝임은 유지하며, `nature-grass.ts`의 길 비배치·보행·충돌 판정은 바꾸지 않는다.
- **바닥 장식 군집화 (체크포인트 ① 확정)**: 꽃·작은 돌·잡풀 등 바닥 장식(`nature-flora.ts`, `nature-scenery.ts`, `nature-layer.ts`)은 전 화면 균일 산포를 금지하고 `clusterMask`로 **화면당 2~3곳 군집**으로 모은다. `clutterFactor`가 길 가장자리 **`0.25` 월드 단위**(`smoothstep(0.25, 0.45, pathEdgeDist)`), 캐릭터·상호작용 소품 주변 **`0.5` 월드 단위**(`ObjectClearance` `0.5..0.75`) 이내를 비우며, `02-hub` 파일럿 실측 확정 밀도는 작은 바닥 장식 기준 `844×390`에서 **`46.0%`**(`845 → 389`), `740×360`에서 **`42.2%`**(`713 → 301`)이다. **2026-12-11 변경(사람 지시, 식생 2차 #190)**: "화면당 2~3곳 군집" 상한을 풀었다. `clusterMask` 바닥값을 `0.6`으로 올려 군집 밖에도 잔풀·꽃이 깔리고, 길가·건물 발치에는 낮은 풀·돌·꽃 띠를 두른다. 길 가장자리와 캐릭터·상호작용 소품 주변을 비우는 규칙은 그대로다.
- **성소 팔레트 요약** (`cosmic-overhaul-canon.md` 4절):
  - 하늘·배경 그라데이션: `#1E1B38` → `#4B3F72` → `#8B6FA8` → `#4A7C89`
  - 달빛 이끼: `#4A5D70` ~ `#687A92`
  - 별모래 길: `#D8C9B8`
  - UI 석판·별빛: 밤 석판 `#2C2352` / `#17142B`, 밝은 석판 `#F5F2FA`, 별빛 `#FFE082` (상세 UI 토큰은 [design-system.md](design-system.md))

---

## 6. M2 일관성 파이프라인

M2(3D 클레이 가이드 + Neon 페인트오버) 파이프라인은 15체 카드가 성소 카메라·조명·비율과 어긋나지 않도록 원화를 재생산하는 표준 공정이다.

### 입력 기준과 에이전트 실행 규칙

1. **구도·각도·빛 기준**: 게임 카메라(내려다봄 `35°`, 방위각 `45°`)와 게임 키 라이트(`SUN_DIRECTION`, 화면 좌상단 앞)로 Blender에서 렌더한 단순 클레이 프록시 가이드(`assets/source/concepts/characters-v3/guides/`)
2. **정체성·재질 기준**: `assets/source/concepts/characters-v2/<id>.jpg` (별자리 선, 털·도자기 질감, 대표색, 치비 비율)
3. **단일 호출 규칙 (내부 재시도 루프 금지)**: 이미지 생성 에이전트는 반드시 `generate_image`를 **정확히 1회만 호출**한다(`Call generate_image EXACTLY ONCE`). 에이전트 내부에서 자체 판단으로 재생성·보정 루프를 돌리지 않아 이미지 할당량 낭비를 원천 차단한다.
4. **순차 실행 · HTTP 429 즉시 중단 및 예약 재개**: 이미지 생성은 `agy` CLI `gemini-4-neon-high` 모델 전담 에이전트 **1명만 순차 실행**한다(동시 실행 금지). HTTP 429 한도에 걸리면 즉시 중단하고, 안내된 **정확한 할당량 초기화 시각(reset time) 이후로 재개 일정을 예약**한다.
5. **외부 재시도 상한**: 한 시트(또는 스트립)당 외부 수동 재시도는 **최대 2회**로 제한한다. 2회 내 결함(예: 걷기 4프레임 중 특정 프레임 방향 오류)이 남으면 빌드 스크립트의 프레임 재매핑(`WALK_FRAME_ORDER`) 등 부분 보정으로 수습하거나 사람에게 보고한다.

### 영어 프롬프트 템플릿

프롬프트 작성 시 아래 필수 지시문을 유지하며 캐릭터별 외형 묘사만 교체한다.

```text
IMPORTANT: call your image generation tool EXACTLY ONCE. Do not regenerate, retry, make variants or helper images, and do not run shell commands.
Use TWO reference images in the current folder:
1) guide-<id>.png as the STRICT camera angle (35-degree downward orthographic quarter-view), pose, proportion, common foot baseline, and lighting reference (single key light from front top-left; NO rim light, NO backlight halo).
2) ref-<id>.jpg (from characters-v2) as the character identity, colour palette, velvet fur/porcelain material, golden constellation markings, and 3D animated film rendering style reference.
Generate ONE turnaround sheet with 3 full-body figures in ONE horizontal row, left to right:
(1) FRONT view facing the camera, (2) THREE-QUARTER view facing image-LEFT, (3) BACK view seen from behind.
All 3 figures at the exact same scale, feet centred in each column and resting on one common horizontal baseline, clear empty space between figures and wide margins from all edges.
Lighting: match the guide's single key light from front top-left only. NO rim light, NO outline glow, NO ground shadow, NO floor disc, NO sparkles, NO text, NO labels, NO frame lines.
Background: one perfectly flat solid pure green #00FF00 everywhere.
Save the image as <output-filename> and reply with the saved path and its pixel size.
```

### 출처 `README.md` 기록 항목

모든 생성 폴더(`assets/source/concepts/characters-v3/<id>/README.md` 등)에는 아래 항목을 빠짐없이 남긴다.

- 생성 날짜 및 모델명(`agy` CLI `gemini-4-neon-high`)
- 참조 파일(클레이 가이드 경로 + `characters-v2` 레퍼런스 경로)
- 사용한 영어 프롬프트 전문
- 생성 횟수(성공/실패 및 429 발생 여부)
- 시드 또는 관찰된 결함·후처리 내역(좌우 반전, 프레임 교체 등)

### 크로마키 · 디스필 · 정규화 빌드 절차 (`build_cards.py`)

1. `agy`가 아티팩트 폴더에 저장한 원본 이미지(JPEG 등)를 작업 폴더(`assets/source/concepts/characters-v3/<id>/`)로 가져와 정규화한다.
2. **외곽 홍수 채우기(exterior flood-fill) 크로마키**: `key_green_screen`이 이미지 외곽 테두리 및 순수 크로마 영역(`excess >= 125`)에서 출발해 `excess >= 62` 구간만 홍수 채우기로 배경을 분리한다. 이끼·개구리 등 자연 녹색 계열 캐릭터(`excess <= 45`) 내부에 투명 구멍이 뚫리지 않도록 보호한다.
3. **2px 경계 디스필 + `bleed`**: 배경 경계 **2px** 외곽(`ring2`)만 녹색 반사광(green spill)을 제거(despill)해 내부 녹색 털·피부를 보존하고, `bleed` 패스로 투명 주변 픽셀에 불투명 인접 색을 채워 리사이즈·필터링 시 검은·녹색 테두리가 생기지 않게 한다.
4. **공통 스케일 및 보정**: `assets/source/concepts/characters-v3/build_cards.py`에서 `TARGET_PX_PER_UNIT = 420.0`, **`WORLD_HEIGHT_SCALE = 1.04`**, **`WORLD_SCALE_ADJ = {"demi": 0.84}`** 를 적용해 `player` 월드 높이를 **`~0.743`**(`0.743`, `village.ts` 자동 줌 기준 보존)으로, `demi` 월드 높이를 **`~0.443`**(`0.443`)으로 유지한다. 발 가로 중심(`anchor`)·공통 발밑 기준선(`ground`)·걷기 여백(`sole`)을 계산해 셀 높이 **≤ 384 px** 규격의 3열 아틀라스(`client/public/assets/abraxas/sprites/<id>.webp`)로 내보낸다.
5. `build_cards.py`가 출력한 `SPRITES` 행(`height`, `aspect`, `walk.sole`)을 `client/src/scenes/sprite-figure.ts`에 반영하고 `_check/*-blue.png`(`#2855A8` 배경 QA 시트)로 접지선을 확인한다.

---

## 7. 합격 게이트

### 실제 캡처 기준

- 검증 해상도: **`740×360`**, **`844×390`** CSS px (모바일 가로 기준, DPR 함께 기록).
- Blender 프리뷰나 확대 썸네일을 합격 근거로 삼지 않는다. 반드시 `node scripts/dev-play.mjs` 실행 후 앱 창을 전면에 둔 상태에서 이동·대화·선택지 화면을 캡처한다.

### 자체 검수 체크리스트

- [ ] **가독성**: 이름표·UI를 가린 740×360 화면에서 주인공·데미·4신수·정령·건물 역할이 5초 안에 구별되는가
- [ ] **카메라·원근 정합성**: 카드 인물이 환경과 같은 35° 내려다본 구도로 땅에 서 있는가
- [ ] **조명 정합성**: 인물의 밝은 면/그늘 면(좌상단 앞 키 라이트)이 건물 그림자 방향과 일치하고, 그림 속 인위적 림 라이트가 없는가
- [ ] **접지·깜빡임**: 모든 인물이 발밑 공통 기준선·접촉 그림자(`BlobShadows`) 위에 얹혀 있고, `pickView`(54°/126°) 경계 회전 시 깜빡임이 없는가
- [ ] **지면·장식**: 길 위 삼각형 모자이크/경계 톱니가 사라지고, 바닥 장식이 풀밭을 고르게 채우되(2026-12-11 식생 2차) 길·인물 주변이 깨끗한가
- [ ] **건물 대비**: 같은 건물 빛 받는 벽과 그늘 벽의 휘도비가 충분하며(≥ 1.5), 지붕 흰 부분이 포화돼 날아가지 않는가

### 연계 게이트 및 사람 체크포인트

| 게이트 | 기준 | 확인 명령 / 절차 |
| --- | --- | --- |
| **G2 (아트)** | `lowpoly-art-gate` 통과, 전후 동일 조건 캡처 비교 | `740×360` · `844×390` 전후 스크린샷 |
| **G3 (성능·용량)** | 스프라이트 총합 ≤ 1.6 MB, dist ≤ 10 MB, cinematics ≤ 13 MB, 실기기 목표 30 FPS | `node client/scripts/check-abraxas-assets.mjs`, `npm --prefix client run check:size`, `threejs-mobile-perf` |
| **G1-light (측정 중립)** | 선택지·답변·화자에 따라 조명, 카드 `tint`/`rim`/`bounce`, 장식, 시선이 달라지지 않음 | `.agents/rules/game-design-policy.md` 대조 |

**사람 체크포인트 (2단계)**:
1. **파일럿 승인 (체크포인트 ① 완료 — 2026-12-06)**: 성좌의 마당(`02-hub`) 1화면(`740×360` · `844×390`)에 AgX 톤매핑(`exposure 1.12`)·새 조명·`path-field` 지면·장식 군집과 파일럿 3체(`player`, `demi`, `sola`) 35° M2 카드를 올려 전후 비교 후 사람 승인 완료.
2. **전체 롤아웃 승인 (체크포인트 ② 대기)**: 나머지 12체 v3 카드 이관 및 4챕터 무드(`waking`, `sanctum`, `festival`, `gate`) 전체 적용 후 최종 캡처로 사람 승인 뒤 병합.

---

## 8. 일러스트 ↔ 인게임 일관성 방법론

인게임 캐릭터 카드, 공유 카드(`1080×1350`), 링크 미리보기(`client/public/og.jpg`), 오프닝 영상(`prelude-v5.mp4`), 향후 16유형 일러스트가 서로 다른 그림체처럼 보이지 않도록 아래 세 규칙을 강제한다.

1. **단일 레퍼런스 보드**: 모든 파생 아트워크는 `assets/source/concepts/characters-v2/`의 15체 외형 정본(및 그로부터 파생된 인게임 스프라이트·동일 Blender 원본)을 참조 원본으로 삼는다.
2. **팔레트·광원 통일**: 성좌 팔레트(정본 4절)와 **좌상단 앞 키 라이트** 기준을 공유한다. 파생 일러스트에서 인위적 역광으로 실루엣을 과장하더라도 캐릭터 고유 색·별자리 선·치비 비율을 훼손하지 않는다.
3. **참조 원본 명시 의무**: 모든 파생 아트워크는 [docs/art/asset-registry.md](asset-registry.md) 및 소스 폴더 `README.md`에 **참조한 원본 파일 경로, 제작 스크립트/모델, 프롬프트, 승인일**을 반드시 기록한다.
