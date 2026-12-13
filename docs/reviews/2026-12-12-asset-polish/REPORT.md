# T033 애셋 다듬기 보고서 (2026-12-12)

- 작업 폴더: `C:/Users/jake1/Desktop/abraxas/.claude/worktrees/asset-polish-agy` (브랜치 `art/asset-polish-agy`, worktree 외부 수정 없음)
- 작성: agy 세션 (git 명령·커밋·푸시·E2E 미실행)

---

## 1. 작업별 한 일, 바꾼 파일, 전후 캡처 경로

### A. 광장·서고·대장간 바닥

- **광장(`plaza`)**: `BIOMES.plaza`의 꽃(`2.6 → 3.8`)·클로버(`3 → 5`)·키 큰 풀(`0.6 → 0.85`)·낮은 관목(`0.04 → 0.08`) 밀도와 바닥 틴트(`[.05, .03, 0] → [.04, .05, .02]`)를 보강했습니다. `paintGround` 셰이더에서 `groundPatch`의 명암·꽃밭 얼룩(`0.55 → 0.64`)과 길가 밟힌 띠(`verge`, `0.15 → 0.22`) 대비를 높였고, `nature-flora.ts`에서 길 모서리·잔디 가장자리 낮은 띠(`verge`)의 꽃(`15 → 19`), 짧은 풀(`9 → 13`), 작은 돌(`2.2 → 3.6`)을 늘리되 서는 자리 반경 `1.6`(`clearOf(px, pz, 1.6)`)과 길 내부는 비웠습니다.
- **서고(`library`)**: `BIOMES.library.tint`를 `[-.07, .05, .1]`에서 `[-.14, -.08, .02]`로 어둡고 깊은 남색-슬레이트 톤으로 내리고, `nature-flora.ts`의 고사리 기본색 `FROND`를 `#4b7f86 → #56a39a`(강조색 혼합 비중 `0.45..0.65 → 0.28..0.44`, 밝기 `1.15 → 1.2`)로 조정해 바닥과 고사리가 뚜렷이 갈리게 했습니다.
- **대장간(`smithy`)**: `BIOMES.smithy.dry`를 `0.8 → 0.32`로 낮추고, `tint`(`[.1, .06, -.1] → [.07, .03, -.08]`)와 `litter`(`3 → 1.8`)를 줄였으며, `STRAW` 색을 `#9a917f → #7e7c72`(혼합 비율 `0.55 → 0.42`)로 누그러뜨려 대장간 건물과 별모래 길이 먼저 읽히게 했습니다. 변경된 `smithy.dry` 기준에 맞춰 `nature-flora.test.ts` 단언(`> 0.75 → > 0.28`)을 갱신했습니다.
- **바꾼 파일**:
  - `client/src/scenes/nature-biome.ts`
  - `client/src/scenes/nature-flora.ts`
  - `client/src/scenes/nature-flora.test.ts`

### B. 식생 변형 모델

- **Blender 5.2 변형 4종 추가 (빌드 1회 / 최대 3회)**: 기존 `bush`·`tree-young`의 형태·`dims`·`collision`·예산은 유지한 채 `PALETTE` 기존 색·단일 재질 `AbraxasEnvMat`·플랫 셰이딩·Draco 규격으로 4종을 추가하고 `run_t033.py`로 부분 빌드했습니다.
  - `bush-tall`: `0.48×0.44×0.54`, `232 / 500 tri`, `5,876 / 30,720 B` (좁고 위로 솟은 쌍봉 관목)
  - `bush-spread`: `0.74×0.52×0.30`, `224 / 500 tri`, `5,648 / 30,720 B` (낮고 넓게 퍼진 3엽 관목)
  - `tree-young-twin`: `0.74×0.66×1.06`, `386 / 1,200 tri`, `8,752 / 61,440 B` (낮게 두 갈래로 뻗은 쌍관 산호 묘목)
  - `tree-young-lean`: `0.58×0.58×1.34`, `476 / 1,200 tri`, `10,408 / 61,440 B` (키가 크고 S자로 기운 4단 계단식 묘목)
- **배치·런타임 병합**: `manifest.json`에 4종을 등록하고, `scripts/plant-groves.mjs`에 후처리 패스를 두어 기존 좌표·충돌을 그대로 유지한 채 반경 `4.5` 이내의 같은 종이 서로 다른 변형을 쓰도록 배분했습니다(`bush` 53 / `bush-tall` 42 / `bush-spread` 54, `tree-young` 8 / `tree-young-twin` 8 / `tree-young-lean` 11). `nature-scenery.ts`에도 비-그로브 배치용 근접 변형 분산을 추가했고, `nature.ts`의 바람 흔들림·가림 투과 정규식을 `/^bush(-|$)/`로 확장해 모든 변형이 기존 `groves` 단일 합친 메시 안에서 드로콜 증가 없이 그려지게 했습니다.
- **바꾼 파일**:
  - `assets/source/environment/build_environment.py`
  - `assets/source/environment/run_t033.py` (신규)
  - `assets/source/environment/asset-metadata.json`
  - `assets/source/environment/bakes/_tree-young-twin_*.png`, `_tree-young-lean_*.png`, `_bush-tall_*.png`, `_bush-spread_*.png` (신규)
  - `client/public/assets/abraxas/environment/tree-young-twin.glb`, `tree-young-lean.glb`, `bush-tall.glb`, `bush-spread.glb` (신규)
  - `content/assets/manifest.json`
  - `content/world/village.json`
  - `scripts/plant-groves.mjs`
  - `client/src/scenes/nature.ts`
  - `client/src/scenes/nature-scenery.ts`

### C. 초상화 표정 (토르스·셀렌)

- **이미지 생성 중단(HTTP 429)**: 토르스(`tors`) 초상화 표정 수정 1회차 호출에서 이미지 모델이 `HTTP 429 (RESOURCE_EXHAUSTED — quota resets after 42h2m54s)`를 반환해 지시대로 즉시 중단했습니다. 토르스·셀렌 초상화 WebP와 `_check/portraits.png`는 변경되지 않았습니다.
- **파이프라인 준비**: 할당량 복구 후 `<char_id>/<char_id>-portrait.{png,jpg,webp}` 파일을 넣으면 걷기 카드 시트(`build_cards.py`)를 건드리지 않고 초상화만 192px WebP로 다시 구울 수 있도록 `build_portraits.py`에 초상화 전용 원본 덮어쓰기 경로를 추가했습니다.
- **작은 정령 초상화 확인**: `client/src/ui/speaker-portrait.ts`에서 `ui.names.littleSprite`가 `"little-a"` 1장으로만 매핑되어 있고 `little-b`(`resident-villager-b`)는 `PORTRAIT_FILES`·`SPEAKERS`에 없음을 확인했습니다(`assets/source/concepts/characters-v3/little-b/little-b.jpg` 정면 원화는 이미 존재).
- **바꾼 파일**:
  - `assets/source/concepts/characters-v3/build_portraits.py`

### 전후 캡처 경로 (`844×390`)

- 전(`before`): `docs/reviews/2026-12-12-asset-polish/before/` (`entrance`, `plaza`, `bakery`, `library`, `lakeside`, `smithy`, `behind-tree`, `stats.json`)
- 후(`after`): `docs/reviews/2026-12-12-asset-polish/after/` (`entrance`, `plaza`, `bakery`, `library`, `lakeside`, `smithy`, `behind-tree`, `stats.json`)

---

## 2. 실행한 검사와 결과, 수치 비교

### 검사 결과

| 검사 명령 | 결과 | 비고 |
| --- | --- | --- |
| `client/`: `npm run typecheck` | 통과 | 오류 0 |
| `client/`: `npm test` | 통과 | 56개 파일, 286개 테스트 전부 통과 (초기 배치 시드 변경으로 `move.invariants.test.ts` 1건 실패 → `plant-groves.mjs` 후처리 변형 배분으로 수정 후 재통과) |
| `client/`: `npm run build` | 통과 | `built in 5.26s` |
| `client/`: `npm run check:size` | 통과 | `dist size: 7.59 MB (limit: 10.00 MB)`, `cinematics size: 8.00 MB (limit: 13.00 MB)` |
| 루트: `node client/scripts/check-abraxas-assets.mjs` | 통과 | `total: 637964 bytes; errors: 0`, `sprites: 1277006 / 1600000 B`, `portraits: 12 files, 91514 / 200000 B` (지시서의 `node scripts/check-abraxas-assets.mjs` 경로는 존재하지 않아 실제 경로 `client/scripts/check-abraxas-assets.mjs`로 실행) |
| 루트: `node scripts/check-village-reach.mjs` | 통과 | 12개 시나리오 전체 목표 도달 가능 |
| 루트: `npm run check:scoring` | 통과 | 문항 38개·타이브레이커 4개, 치우침 `+0.0`, 모든 검사 통과 |
| 루트: `python -m py_compile assets/source/concepts/characters-v3/build_portraits.py` | 통과 | 구문 오류 없음 |
| 캡처 중 브라우저 콘솔·셰이더 오류 | 0건 | `capture-village.mjs` 전·후 정상 종료 |

### 전후 삼각형 · 드로콜 수치 (`stats.json`, `844×390`, main 패스)

| 구역 | 전 드로콜 | 후 드로콜 | 증감 | 전 삼각형 | 후 삼각형 | 증감 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `entrance` | 92 | 93 | +1.1% | 100,328 | 101,462 | +1.1% |
| `plaza` | 94 | 95 | +1.1% | 98,772 | 100,020 | +1.3% |
| `bakery` | 82 | 84 | +2.4% | 110,339 | 110,513 | +0.2% |
| `library` | 93 | 94 | +1.1% | 118,801 | 119,659 | +0.7% |
| `lakeside` | 75 | 77 | +2.7% | 86,029 | 89,008 | +3.5% |
| `smithy` | 60 | 60 | 0.0% | 72,734 | 73,487 | +1.0% |
| `behind-tree` | 90 | 93 | +3.3% | 113,142 | 117,171 | +3.6% |

- 모든 구역의 드로콜·삼각형 증가폭이 합격 기준(+5% 이내)을 충족합니다.
- 배포 크기: `7.56 MB → 7.59 MB` (`+0.03 MB`, 상한 `10.00 MB` 이내).

---

## 3. `agy usage` 수치 및 이미지 생성 횟수

| 시점 | Gemini 주간 잔량 | Gemini 5시간 잔량 | 초기화 시각 (UTC) |
| --- | ---: | ---: | --- |
| 시작 전 | 24% | 100% | 주간 `2026-12-12T22:06:14Z` / 5시간 `2026-12-11T20:12:03Z` |
| 작업 A → B 사이 | 22% | 96% | 동일 |
| 작업 B → C 사이 | 22% | 93% | 동일 |
| 종료 시점 | 22% | 93% | 동일 |

- **이미지 생성 횟수**: 시도 **1회** / 성공 **0회** (최대 4회 상한 준수). 토르스 1회차 호출에서 `HTTP 429 (RESOURCE_EXHAUSTED, quota resets after 42h2m54s)` 발생 후 즉시 중단.

---

## 4. 하지 못한 것과 이유, 측정하지 못한 것

- **토르스(`tors`)·셀렌(`selen`) 초상화 표정 재생성 및 192px WebP 재빌드**: 이미지 생성 모델(Nano Banana)의 할당량 초과(`HTTP 429`, 초기화까지 `42h2m54s`)로 인해 1회차에서 중단했습니다. 할당량 초기화 후 토르스·셀렌 각 1장을 생성해 `assets/source/concepts/characters-v3/{tors,selen}/{tors,selen}-portrait.png`에 저장하고 `build_portraits.py`를 실행하면 즉시 반영됩니다.
- **초상화 원본 `README.md` 기록**: 실제로 생성된 이미지가 없어 프롬프트·모델·후처리 기록을 덧붙이지 않았습니다.
- **E2E(`e2e:play`) 및 `740×360` 캡처**: 지시문에 따라 E2E는 Claude가 실행하며, 이번 캡처는 지정된 `844×390` 해상도(`shots.json`)만 측정했습니다.

---

## 5. 사람에게 물을 질문

1. **광장 엔딩 자리에 나무를 세울지**: 이번 작업 A에서는 서는 자리 반경 1.6과 길을 비우고 가장자리 낮은 띠·바닥 얼룩만 보강했습니다. 광장 엔딩 자리 주변에 시야를 가리지 않는 작은 나무를 추가로 세울까요, 아니면 현재처럼 낮은 초화 띠로 열어 둘까요?
2. **작은 정령 둘의 초상화 분리 여부**: `client/src/ui/speaker-portrait.ts`에서 `ui.names.littleSprite`("작은 정령") 하나가 `"little-a"` 초상화를 쓰며, `little-b`(`resident-villager-b`, 작은 정령 B)는 `PORTRAIT_FILES`와 `SPEAKERS`에 빠져 있습니다. `assets/source/concepts/characters-v3/little-b/little-b.jpg` 정면 원화가 **이미 있으므로 이미지 생성 횟수를 추가로 쓰지 않고** `build_portraits.py`로 초상화를 잘라낼 수 있습니다. 대사에서 작은 정령 둘의 화자 이름(`littleSprite`)을 나눠 `little-b` 초상화를 연결할까요?
3. **토르스·셀렌 초상화 재개 시점**: 이미지 모델 할당량이 약 42시간 뒤 초기화됩니다. 초기화 후 agy에서 토르스·셀렌 초상화만 이어서 생성할까요, 아니면 작업 A·B를 먼저 PR로 병합하고 작업 C를 별도 후속 PR로 분리할까요?
