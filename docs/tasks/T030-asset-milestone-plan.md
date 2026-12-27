# Abraxas 에셋 정교화 및 향후 개발 마일스톤 계획 (Opus 5.5 · Neon 인계본)

- 작성일: 2026-12-07
- 기준 브랜치: `main` (`a370098`) + 진행 중 워크트리 `art/cards-8dir` (`ffb9aec`)
- 실행 체제: **Opus 5.5** (지휘·코드·Blender 3D 생성기·문구·게이트 검수·병합) + **Neon (`gemini-4-neon-high`)** (15체 8방향 추가 원화 1명 순차 생성)

---

## 1. 최근 이틀(12/05 ~ 12/06 밤) 진행 내역 및 인계 직전 상태 진단

### 1.1 완료 및 진행 중 내역 요약

| 일자 / 커밋 | 묶음 | 핵심 반영 내용 | 관련 근거 / 파일 |
| --- | --- | --- | --- |
| **12/05** (`#166`~`#176`) | **T028 성소 통합** | • **오프닝**: `prelude-v5.mp4`(24초, 흰 강아지 데미·별의 아이·T028-A 소품 마지막 성소 샷 재렌더, `8.00 MiB`)<br>• **환경·심부름 소품**: 마을 소품 12종(`art/astral-props`) + 심부름 공예 28종·미니게임 판(`art/astral-errands`) 성소 공예화<br>• **조명·결말·UI**: 카드 셰이더 조명(`figure-light.ts`), 16원형·이상향 별자리 문장(`emblems.ts`), 세 거울 결과·공유 카드, 새 `og.jpg`, Astral Slate 깎인 면 UI | [2026-12-05.md](file:///C:/Users/jake1/Desktop/abraxas/docs/devlog/2026-12-05.md), [README.md](file:///C:/Users/jake1/Desktop/abraxas/docs/reviews/2026-12-05-astral-integrated/README.md) |
| **12/05** (`2bc044d`) | **그림 카드 보정** | • 카드 가로 스쿼시 제거(`scale.x === CARD_NARROW`), 컷아웃 잘림 복원, 주인공·데미 4프레임 걷기 도입 | [sprite-figure.ts](file:///C:/Users/jake1/Desktop/abraxas/client/src/scenes/sprite-figure.ts) |
| **12/06** (`66a8b74`~`d751db0`) | **T029 그래픽 정렬** | • **조명·지면·밀도**: `THREE.AgXToneMapping`(`exposure 1.12`, 벽면 휘도비 `3.24×`), 4챕터 조명 재조정, 런타임 부드러운 길(`path-field.ts`), 바닥 장식 2~3곳 군집화(`46.0%`/`42.2%`)<br>• **M2 35° 카드 15체**: Blender 35° 클레이 가이드 + `gemini-4-neon-high` 페인트오버로 15체 3열 아틀라스 + 걷기 6종 교체(`0.74 MiB`, `dist 7.42 MB / 10 MB`)<br>• **문서 통합**: 단일 아트 기준 [art-bible.md](file:///C:/Users/jake1/Desktop/abraxas/docs/art/art-bible.md) 및 `ADR-0007` 제정 | [2026-12-06.md](file:///C:/Users/jake1/Desktop/abraxas/docs/devlog/2026-12-06.md), [T029-graphics-alignment.md](file:///C:/Users/jake1/Desktop/abraxas/docs/tasks/T029-graphics-alignment.md) |
| **12/06 밤** (`1ca6352`, `0611c7c`, `a370098`) | **이동·깜박임 수정 & 8방향 엔진** *(status.md 미반영)* | • **이동**: 8방향 A*·코너 컷 방지·경로 직선화·남은 `dt` 이월로 자동 이동 지그재그 제거([autowalk.ts](file:///C:/Users/jake1/Desktop/abraxas/client/src/core/world/autowalk.ts))<br>• **깜박임**: `Demi` 추적 히스테리시스(`0.36`~`0.50u`), 데스크톱 식생·원경 마진/용량 확대로 이동 중 팝인·깜박임 해소<br>• **스프라이트 엔진**: `SpriteFigure` 보폭 위상 점프 수정 및 **5열 8방향(`cols?: 3 | 5`) 아틀라스 지원** 추가<br>• **컨셉 보관**: `design/character-lineup-v1/` 커밋 추가(`a370098`) | [autowalk.ts](file:///C:/Users/jake1/Desktop/abraxas/client/src/core/world/autowalk.ts), [demi.ts](file:///C:/Users/jake1/Desktop/abraxas/client/src/scenes/demi.ts), [sprite-figure.ts](file:///C:/Users/jake1/Desktop/abraxas/client/src/scenes/sprite-figure.ts) |
| **12/06 밤** (`9eb0ffd`~`ffb9aec`, 미병합) | **`art/cards-8dir` 워크트리 선행분** | • `.claude/worktrees/art-cards-8dir`에 이미 **15체 전원 `*-guide-extra.png` + `player`/`demi` 걷기 `walk-side90`/`walk-back34` 가이드 렌더(`guides.json`) + 5열 `build_cards.py` 확장(`9eb0ffd`) + `player-extra.png` 1차 생성(`ffb9aec`)** 까지 진행됨 | `.claude/worktrees/art-cards-8dir` |

### 1.2 실제 인게임 캡처(`844×390` · `740×360`) 및 코드 교차 진단 요약

1. **캐릭터·NPC**:
   - **주인공·데미 정면 겹침**: [demi.ts](file:///C:/Users/jake1/Desktop/abraxas/client/src/scenes/demi.ts#L100-L120)가 주인공 궤적 뒤 `0.36u`에 그대로 멈춰, 카메라 방향 이동 후 정지 시 하얀 데미가 주인공 가슴 성운과 몸통을 정면으로 가립니다.
   - **15체 5열 8방향 미완성**: 엔진(`0611c7c`)과 가이드(`art/cards-8dir`)는 준비되었으나 `player` 정지 외 나머지 14체 `*-extra.png` 및 `player`/`demi` 추가 걷기 4장이 아직 미생성 상태이며 `SPRITES`에 `cols: 5`가 연결되지 않았습니다.
   - **체감 크기·컷아웃·명도**: `sola`는 큰 뿔 때문에 몸통이 왜소해 보이고 뿔 끝 깃발 주변에 미세 파편이 있으며, `archive`·`anvil`은 어두운 이끼 위 명도 대비 점검이 필요합니다.
2. **식생·생태**:
   - **저밀도 원시 도형 수목·암석·화단**: `tree-round`, `tree-layered`, `tree-slender`, `tree-young`(`104~440 tri`), `bush`, `rock-large`(`66 tri`), `flower-bed`가 1단계 20면체 공·단순 원뿔 수준이라 고밀도 그림 카드·성소 소품과 조형 격차가 큽니다.
   - **구 테마 갈색 참새 잔재**: [nature-fauna.ts](file:///C:/Users/jake1/Desktop/abraxas/client/src/scenes/nature-fauna.ts#L25-L41)의 `birdGeometry`가 초록 마을 시절의 진갈색·주황 부리 참새 그대로 남아 있습니다.
3. **배경·건축**:
   - **건축 디테일 불균형**: `smithy`(`2,052 tri`, 팔각 시계 등롱 지붕·태엽 아치) 대비 나머지 5채(`entrance-house`, `plaza-hall`, `bakery`, `library`, `lake-pavilion`)와 구조물(`festival-stage`, `memory-gate`, `bridge`)은 단순 상자+12각 돔 수준입니다.
   - **길 끝단·문 앞 연결**: 별모래 길(`path-field.ts`)이 건물 출입구나 끝단에서 진입 석판(Threshold/Apron) 없이 허공에 둥글게 끊기는 구간이 있습니다.

---

## 2. 확정된 사람 결정 (2026-12-07 승인 — 재논의 금지)

> [!IMPORTANT]
> Opus 5.5와 Neon은 아래 4가지 확정 결정을 먼저 `docs/memory/decisions.md`에 기록하고 모든 트랙에 일관되게 적용합니다.

1. **캐릭터·NPC 5열 8방향(`cols: 5`) 범위 → B안 확정 (15체 전원 확장)**
   - 15체 전원을 5열 8방향(`front · front_3/4 · side · back_3/4 · back` + 좌우 반전 = 8방향) 아틀라스로 확장한다. 주인공(`player`)과 데미(`demi`)는 걷기 4프레임도 5열 전 방향을 갖춘다.
   - 이미지 생성은 `agy` CLI `gemini-4-neon-high` 전담 에이전트 **1명 순차 실행 + 단일 호출(`Call generate_image EXACTLY ONCE`)** 원칙을 엄수하고, 스프라이트 15체 총합 **≤ 1.6 MB** 상한을 지킨다(초과 위험 시 WebP quality/셀 높이 `TARGET_PX_PER_UNIT` 미세 조정으로 1.6 MB 이내 유지).
2. **비측정 성소 어휘 정합화 → 다듬기 확정**
   - 성소 공예로 바뀐 소품·심부름에 맞지 않는 옛 마을 낱말(`나무통`, `상자`, `바구니`, `과자` 등 — 살펴보기, 심부름 HUD/오버레이, 미니게임 안내 등 **비측정 텍스트**)을 한·영 모두 성소 의식·공예 어휘로 다듬는다.
   - *경계*: 본 측정 문항(`content/scoring/items.json` 및 측정 선택지 태그 대사)은 건드리지 않는다.
3. **저장소 정리 → 진행 확정**
   - E2E 기준선 통과 확인 후 `origin/main` 동기화 푸시, 병합 완료된 구 워크트리 정리, `design/character-lineup-v1/_ref/prelude-v3.mp4`(13.1 MB 과거 참조 영상) 제거, 미사용 구 3D 캐릭터 GLB(`client/public/assets/abraxas/characters/*.glb`) 정리를 진행한다. *(아래 3.1절 안전 수칙 필수 준수)*
4. **초대권 경제 및 카카오톡 공유 → 전면 폐기 확정**
   - 보류 중이던 **초대권 발급·소모 서버/UI 경제**와 **카카오톡 SDK 공유 연동**을 **전면 폐기**한다.
   - 별도 초대권 제한 없이 자유 재플레이가 가능한 현행 구조를 정식 스펙으로 확정하고, 공유는 네이티브 Web Share API · 링크 복사 · 결과 이미지 저장으로 단일화한다.
   - `.agents/rules/game-design-policy.md`, `.agents/rules/security.md`, `docs/memory/status.md`, `docs/memory/decisions.md`, `docs/roadmap/release-plan.md`에서 초대권·카카오 SDK 예정 항목을 폐기 상태로 정리한다.

---

## 3. 에셋 정교화 및 기반 정리 실행 설계 (Opus 5.5 · Neon 역할 분담)

```mermaid
flowchart LR
  P0["Phase 0 (Opus 5.5)\n저장소 안전 정리 · 폐기 정책 반영\nmain E2E 기준선 · origin/main 푸시"] --> C12["Track C1+C2 (Neon + Opus 5.5)\nart/cards-8dir 이어받기: 15체 5열 8방향\n데미 측면 비가림 · 체감 비율/컷아웃 보정"]
  P0 --> E1["Track E1 (Opus 5.5)\n성소 수목 4종 · 암석 · 화단 · 별꽃 GLB\nnature-fauna 별빛 새/나비 · 계층 군집"]
  P0 --> E2["Track E2 (Opus 5.5)\n5대 성소 전각 · 무대 · 기억의 문 · 다리\n길 앞마당 패드 · 수면/원경 조율"]
  C12 --> GATE["통합 아트·성능 게이트 (Opus 5.5)\nG2(740x360·844x390 전후 캡처)\nG3(sprites<=1.6MB, dist<=10MB)"]
  E1 --> GATE
  E2 --> GATE
  GATE --> P2["Phase 2 (Opus 5.5)\n게임플레이·조작·UI 여백·성소 어휘·사운드\nG1(측정 중립) · G6(전 구간 E2E 4종)"]
```

---

### 3.1 Phase 0 · 저장소 안전 정리 · 정책 갱신 · 기준선 확립 (`chore/repo-hygiene-and-policy`)

- **담당**: Opus 5.5 단독 (단일 작성자·저장소 관리 범위)

> [!CAUTION]
> **인계 필수 주의사항 2가지 (함정 방지)**
> 1. **보존해야 할 미병합 워크트리/브랜치**:
>    - `.claude/worktrees/art-cards-8dir` (`art/cards-8dir`, `ffb9aec`): **절대 삭제 금지!** 15체 8방향 클레이 가이드 19장과 5열 `build_cards.py` 확장, `player-extra.png`가 이미 들어 있으므로 Track C1·C2의 시작점으로 그대로 사용한다.
>    - `art/prelude-demi-fur` (`c099cb0`): `status.md`에 기록된 영상 데미 보관 브랜치이므로 브랜치 참조를 유지한다.
>    - 삭제 대상은 `git branch --merged main`으로 확인된 병합 완료 워크트리 및 더 이상 쓰지 않는 과거 `codex/*`, 임시 `worktree-agent-*` 워크트리로 한정한다(`git worktree remove` 후 `git worktree prune`).
> 2. **구 3D 캐릭터 GLB(`client/public/assets/abraxas/characters/*.glb`) 제거 시 충돌 계약 보존**:
>    - [manifest.json](file:///C:/Users/jake1/Desktop/abraxas/content/assets/manifest.json)의 `player`, `char-a`~`char-d`, `resident-*` 항목은 `village.json` 액터의 **`collision` 반경(`radius: 0.18`~`0.20`)** 공급원이며, [check-abraxas-assets.mjs](file:///C:/Users/jake1/Desktop/abraxas/client/scripts/check-abraxas-assets.mjs#L40-L73)가 모든 `manifest` 항목의 `path`를 GLB로 가정해 `parseGlb`를 실행한다.
>    - 따라서 `characters/*.glb`를 지울 때는 `manifest.json`에서 액터 항목을 삭제하지 말고 `path`를 `"assets/abraxas/sprites/<file>.webp"`로 전환(`clips` 제거)하고, `check-abraxas-assets.mjs`와 클라이언트 에셋 로더([village.ts](file:///C:/Users/jake1/Desktop/abraxas/client/src/scenes/village.ts) 등)가 `.webp` 스프라이트 항목은 GLB 디코딩 대신 파일 존재 및 15체 스프라이트 총합(`≤ 1.6 MB`)을 검증하도록 함께 갱신한다. (오프닝 생성기 `assets/source/cinematics/prelude-v5/build_film.py`가 구 캐릭터 GLB를 참조하지 않는지도 사전 grep으로 확인한다.)

#### 변경 대상 파일
- **[DELETE]** `design/character-lineup-v1/_ref/prelude-v3.mp4` (`13.1 MB` 과거 참조 영상 제거; 컨셉 문서·시안 이미지는 보존하거나 팀 규칙에 맞게 정리)
- **[DELETE]** `client/public/assets/abraxas/characters/*.glb` (미사용 구 3D 캐릭터 14종, 런타임·시네마틱 미참조 확인 후 제거)
- **[MODIFY]** [manifest.json](file:///C:/Users/jake1/Desktop/abraxas/content/assets/manifest.json), [check-abraxas-assets.mjs](file:///C:/Users/jake1/Desktop/abraxas/client/scripts/check-abraxas-assets.mjs) (액터 충돌 반경 유지 + 스프라이트 WebP 검증으로 전환)
- **[MODIFY]** [game-design-policy.md](file:///C:/Users/jake1/Desktop/abraxas/.agents/rules/game-design-policy.md), [security.md](file:///C:/Users/jake1/Desktop/abraxas/.agents/rules/security.md), [release-plan.md](file:///C:/Users/jake1/Desktop/abraxas/docs/roadmap/release-plan.md), [decisions.md](file:///C:/Users/jake1/Desktop/abraxas/docs/memory/decisions.md), [status.md](file:///C:/Users/jake1/Desktop/abraxas/docs/memory/status.md), [art-bible.md](file:///C:/Users/jake1/Desktop/abraxas/docs/art/art-bible.md) (12/06 밤 커밋 반영 + 12/07 확정 결정 4건 및 초대권·카카오 공유 폐기 반영)
- **검증 및 동기화**: 포트 `8080`/`5173` 비점유 확인 → `e2e-play.mjs` 4종(`ko a-auto`, `en a-auto`, `ko resume`, `ko b-manual`) + 클라이언트/서버 필수 검사 통과 → `git push origin main`.

---

### 3.2 Track C1 & C2 · 15체 전원 5열 8방향(`cols: 5`) 아틀라스 & 데미 비가림 동선 (`art/cards-8dir`)

- **담당**:
  - **Neon (`agy` CLI `gemini-4-neon-high`, 1명 순차 단일 호출)**: `.claude/worktrees/art-cards-8dir`의 `guides/*-guide-extra.png` 및 `*-walk-{side90,back34}.png`를 참조해 남은 추가 방향 시트 18장 순차 생성
  - **Opus 5.5**: 각 생성물 파란 배경(`#2855A8`) 육안 검수, `build_cards.py` 크로마키·체감 스케일·용량 예산 최적화, `sprite-figure.ts` `cols: 5` 연결, `demi.ts` 측면 비가림 정지 구현

#### 세부 작업 목록
1. **나머지 18장 추가 방향 원화 순차 생성 (Neon 1명 순차)**:
   - 대상:
     - 정지 추가 2방향(`*-extra.png`: 완전 측면 `90°` + 후면 3/4 `135°`, image-left 기준) **14장**: `demi`, `sola`, `pomu`, `selen`, `tors`, `wisp`, `garland`, `hearth`, `archive`, `anvil`, `shore`, `drifter`, `little-a`, `little-b` (`player-extra.png`는 `ffb9aec` 생성본 검수 후 재사용 또는 보정)
     - 걷기 추가 방향 **4장**: `player-walk-side90.png`, `player-walk-back34.png`, `demi-walk-side90.png`, `demi-walk-back34.png`
   - 규칙: `docs/art/art-bible.md` 6절 프롬프트(`Call generate_image EXACTLY ONCE`, 좌상단 앞 키 라이트, 그림 속 림 라이트·바닥 그림자 금지, `#00FF00` 단색 배경) 엄수. HTTP 429 도달 시 즉시 중단 후 reset 시각 이후 예약 재개. 모든 프롬프트·모델·후처리를 각 `<id>/README.md`에 기록.
2. **5열 아틀라스 정규화 · 체감 비율 · 용량 예산 관리 ([build_cards.py](file:///C:/Users/jake1/Desktop/abraxas/assets/source/concepts/characters-v3/build_cards.py))**:
   - **체감 크기 보정**: `sola`의 높은 뿔로 인해 몸통이 작아 보이는 문제를 `WORLD_SCALE_ADJ`(예: `"sola": 1.08~1.12`, 셀 높이 `≤ 384 px` 이내)로 보정하고, 정령 9체의 상대 키 서열과 `archive`·`anvil`의 어두운 바닥 위 명도 대비를 점검한다.
   - **컷아웃 파편 제거**: `sola` 뿔 끝 성좌 깃발, `selen` 외알 안경, `tors` 태엽 종, `garland` 사다리 주변의 미세 크로마 잔여물·분리 조각 병합 반경을 정밀 조정한다.
   - **1.6 MB 용량 가드**: 3열→5열 확장 시 픽셀 면적이 약 `1.67배`(`0.74 MiB → ~1.23 MiB` 예상) 증가하므로 15체 `.webp` 합계가 **`≤ 1.6 MB`** 안에 들어오는지 자동 단언(assert)을 추가한다.
3. **런타임 5열 연결 및 데미 비가림 동선 ([sprite-figure.ts](file:///C:/Users/jake1/Desktop/abraxas/client/src/scenes/sprite-figure.ts), [demi.ts](file:///C:/Users/jake1/Desktop/abraxas/client/src/scenes/demi.ts))**:
   - `SPRITES` 15체 전원에 `cols: 5` 및 새 `height`·`aspect`·`walk.sole` 반영.
   - `Demi.step()`: 주인공 정지 시 카메라 시선선(`+x, +z`) 바로 앞을 막지 않도록 화면 좌/우 측면 대각선(`(+1, 0, -1)` 방향 `±0.42u`, 뒤쪽 `+0.14u`)으로 비켜 멈추는 측면 정지 오프셋(`flank settle`) 적용 및 단위 테스트(`demi.test.ts`) 보강.

---

### 3.3 Track E1 · 성소 식생 및 생태 에셋 정교화 (`art/sanctum-flora-fauna`)

- **담당**: Opus 5.5 (`graphic-designer` / `game-engineer` 워크트리, Windows headless Blender `5.2+` 실행)

#### 세부 작업 목록
1. **성소 수목·관목·화단·암석 GLB 고도화 ([build_environment.py](file:///C:/Users/jake1/Desktop/abraxas/assets/source/environment/build_environment.py), [build_flowers.py](file:///C:/Users/jake1/Desktop/abraxas/assets/source/environment/build_flowers.py))**:
   - 기존 에셋 키·원점·충돌 반경·단일 재질(`COLOR_0` + 선형 1회 AO)·Draco 압축 계약을 그대로 유지한다.
   - **`tree-round` · `tree-layered` · `tree-slender` · `tree-young`**: 단일 20면체/원뿔을 폐기하고, 뿌리 플레어와 완만히 휜 월장석 줄기 위에 **3~5개 비대칭 다층 성운 수관 클러스터 + 상단 별빛 봉오리 액센트**를 얹어 입체적인 실루엣과 자체 그림자 층위를 만든다(`320~680 tri`).
   - **`bush` · `flower-bed` · `water-flower` · `water-reed`**: `flower-bed`를 깎인 별자리 석판 테두리(`Astral Slate`) + 고저차가 있는 별꽃·수정 잎 화단으로 재설계하고, `bush`와 수생 식물의 잎 겹침을 정교화한다.
   - **`rock-large` · `rock-small` · `pebbles`**: 구겨진 공 같은 20면체를 각진 성운석 절리(Faceted planes) + 바닥 접지 스커트 + 작은 수정 결 포인트로 재조형한다.
   - **`flower-cluster-*`**: 납작한 불가사리 인상을 없애기 위해 중앙~외곽 줄기 높낮이와 꽃잎 기울기를 입체화한다.
2. **성소 별빛 새·나비 개편 ([nature-fauna.ts](file:///C:/Users/jake1/Desktop/abraxas/client/src/scenes/nature-fauna.ts))**:
   - 초록 마을의 진갈색·주황 부리 참새(`BROWN`, `BEAK`)를 성소 팔레트(**은청·라벤더 깃털, 진주빛 가슴, 연금빛 부리·꼬리**)의 별빛 새로 바꾸고, 나비 팔레트·비행 움직임을 야경 성소에 맞게 조율한다(대화·선택과 무관한 순수 거리/시간 반응 불변).
3. **계층형 바닥 군집 ([nature-flora.ts](file:///C:/Users/jake1/Desktop/abraxas/client/src/scenes/nature-flora.ts))**:
   - 군집 중심부에 관목·키 큰 풀·별꽃이 모이고 가장자리로 갈수록 토끼풀·꽃잎으로 잦아드는 방사형 계층 감쇠를 적용해 바닥 노이즈를 정돈한다.

---

### 3.4 Track E2 · 성소 건축 5채 · 랜드마크 · 지면 연결 정교화 (`art/sanctum-architecture-world`)

- **담당**: Opus 5.5 (Track E1과 `build_environment.py`를 공유하므로 **E1 완료 직후 순차 실행**하거나 빌더 모듈을 분리해 충돌을 원천 차단)

#### 세부 작업 목록
1. **성소 전각 5채 + 랜드마크 3종 조형 업그레이드 ([build_environment.py](file:///C:/Users/jake1/Desktop/abraxas/assets/source/environment/build_environment.py))**:
   - T028-A `smithy`(`2,052 tri`)의 조형 밀도에 맞춰 기존 `bounds`·`collision` 박스 안에서 각 전각의 고유 실루엣과 부재 디테일(`1,800~2,800 tri / max 4,000`)을 구축한다:
     - **`entrance-house` (깨어남의 전각)**: 다단 기단, 모서리 부벽, 아치 현관 차양·문설주 깊이, 돔 하부 별자리 몰딩과 상부 수정 첨탑.
     - **`plaza-hall` (성좌의 회당)**: 전면 열주·계단 진입부·천체 고리 박공·지붕 채광 등롱(Lantern dome).
     - **`bakery` (포무의 온기 화로당)**: 투박한 20면체 구름 공을 겹쳐 흐르는 구름 처마로 다듬고 호박빛 화로 아치·굴뚝·전면 공예 선반 보강.
     - **`library` (셀렌의 천문 서고)**: 천체 관측 돔 슬릿·초승달 창살·돌출 서가 베이와 기록석 현관 부조로 일반 전각과 즉시 구별.
     - **`lake-pavilion` (거울 호수 정자)**: 개방형 기둥·아치 난간·달빛 등롱 처마.
     - **`festival-stage` · `memory-gate` · `bridge`**: 성좌 상감 무대와 기둥 등롱, 균열 알껍질 아치와 문지방 석판, 다리 난간 기둥과 해안 접합턱(Abutment).
2. **길 진입 패드·수면·원경 마감 ([path-field.ts](file:///C:/Users/jake1/Desktop/abraxas/client/src/scenes/path-field.ts), [nature-biome.ts](file:///C:/Users/jake1/Desktop/abraxas/client/src/scenes/nature-biome.ts), [nature-backdrop.ts](file:///C:/Users/jake1/Desktop/abraxas/client/src/scenes/nature-backdrop.ts), [nature-water.ts](file:///C:/Users/jake1/Desktop/abraxas/client/src/scenes/nature-water.ts))**:
   - 전각 출입구 앞과 길 끝단이 허공에서 둥글게 끊기지 않도록 앞마당 패드(Apron) 블렌딩을 보강하고, 외곽 부유 알 유적(`Backdrop`) 안개 층위와 호수 기슭 수면 경계를 AgX 노출(`1.12`)에 맞춰 다듬는다.

---

### 3.5 Phase 2 · 매끄러운 게임플레이 · 성소 어휘 · 사운드 폴리싱 (`feat/gameplay-and-sanctum-copy`)

- **담당**: Opus 5.5 (`game-engineer` + `ux-designer` + `psychologist` G1-light 사전 검토)

1. **성소 어휘 일괄 정합화 (한·영 비측정 문구)**:
   - `content/i18n/{ko,en}/`의 살펴보기(`examine`), 심부름 안내(`moka-errand.json`, `residents-errands` 관련 UI), 미니게임 안내 문구에서 바뀐 3D 소품과 어긋나는 옛 마을 단어(`나무통`, `상자`, `바구니`, `과자`, 로마 숫자 책 vs 기록석 불일치, 미니게임 자동 완료 버튼명 불일치 `'자동으로 정리하기'` vs `'자동으로 마치기'`)를 전수 조사해 성소 의식·공예 어휘로 통일한다.
   - *검증*: `check-dialogue`, `check-visible-names`, `check-scoring`으로 측정 문항·금지어 무결성 100% 확인.
2. **조작·카메라·UI 마찰 제거**:
   - 탭 자동 이동 중 드래그 조이스틱 입력 개입 시 멈칫거림 없는 즉시 전환 및 목적지 고리(`tap-ring.ts`) 자연 소멸 점검.
   - 새로 높아진 전각·수목 뒤로 주인공이나 상호작용 소품이 지나갈 때 가려져 탭하기 어려운 구간의 충돌/배치 간격 및 터치 히트박스(`≥ 48×48 CSS px`) 점검.
   - `740×360`·`20px`(큰 글자) 뷰포트에서 셀렌 미니게임 안내 `<p>`에 내부 세로 스크롤이 생기던 여백(QA-001) 해결.
3. **성소 사운드스케이프 다듬기 ([sfx.ts](file:///C:/Users/jake1/Desktop/abraxas/client/src/ui/sfx.ts))**:
   - 달빛 이끼 위 발걸음과 별모래 길·석판 위 발걸음의 미세 음색 차등(위치 지면 판정 기반), 기억 조각 획득 및 미니게임 조작 피드백 음색 정교화.
   - *측정 오염 금지*: 측정 선택지가 열려 있는 동안과 선택 직후에는 배경음·효과음에 어떠한 차등도 두지 않는다.

---

## 4. 향후 마일스톤 로드맵 (초대권·카카오 폐기 반영 현행본)

| 단계 | 마일스톤 / 태스크 | 핵심 목표 및 산출물 | 게이트 / 완료 조건 |
| --- | --- | --- | --- |
| **Phase 0** | **기반 정리 & 정책 확정** | • 확정 결정 4건(8방향 전원, 어휘 다듬기, 저장소 정리, 초대권·카카오 폐기) 문서화<br>• 구 워크트리·13MB 참조 영상·구 캐릭터 GLB 안전 정리, `main` E2E 4종 통과 및 `origin/main` 푸시 | 필수 자동 검사 전 항목 PASS |
| **Phase 1** | **T030~T032 4대 에셋 정교화** | • **T030**: 15체 전원 5열 8방향 아틀라스 + 데미 측면 비가림 동선 + 비율/컷아웃 보정<br>• **T031**: 성소 수목 4종·암석·화단·별꽃 GLB + 별빛 새/나비(`nature-fauna`) + 계층 군집<br>• **T032**: 5대 성소 전각·무대·기억의 문·다리 디테일 업그레이드 + 길 앞마당·원경 마감 | **G2**: `740×360`·`844×390` 전후 비교 캡처 승인<br>**G3**: 스프라이트 `≤ 1.6 MB`, `dist ≤ 10 MB` |
| **Phase 2** | **T033 매끄러운 게임플레이** | • 비측정 성소 어휘(한·영) 전수 정합화, 미니게임 740×360 큰 글자 여백·버튼명 통일<br>• 탭↔드래그 전환·히트박스·가림 점검, 지면별 발걸음 등 합성 사운드 질감 다듬기 | **G1**: 심리·측정 중립 PASS<br>**G6**: 한·영 E2E 4종 + 32 뷰포트 PASS |
| **Phase 3** | **M1 실기기 기준선 & M3 페이싱** | • iPhone(Safari·Chrome) · 중급 Android Chrome · 카카오톡 인앱 브라우저에서 `prelude-v5.mp4`, AgX + 5열 카드 `60초×3회` FPS·p95(`≤ 50ms`), 30분 발열·메모리·사운드 실측<br>• `pacing-audit` 및 실제 사람 5인 완주 테스트(첫 60초 진입감, 왕복 동선 피로도, 세 거울 공감도) | **G3**: 실기기 평균 `≥ 30 FPS`<br>**G4**: 실제 사람 5인 완주 및 문제 해소 |
| **Phase 4** | **M2 결과·공유 완결** *(초대권·카카오 제외)* | • `status.md` 열린 결정 마무리: G1 6.2(신수 동물 vs 16원형 동물 겹침·문화적 함의·공유 이미지 표기), `og.jpg` 및 오프닝(`art/prelude-demi-fur` 채택 여부) 사람 최종 확정<br>• 네이티브 Web Share · 클립보드 링크 복사 · 고해상도 공유 카드 저장 퍼널 완성 | **G1·G5**: 끝 화면 공유 경험 사람 승인 |
| **Phase 5** | **M4~M5 심리 검증 · 출시** | • 한/영 대사 최종 윤문 및 웹 접근성(`prefers-reduced-motion`, 명도 대비, 포커스) 완결<br>• Firebase 에뮬레이터(`--emulators`) E2E, 스테이징 캐시 헤더·`ABRAXAS_SITE_URL` OG 크롤러 검증, 운영 App Check·Firestore 규칙·약관·등급분류 점검 후 소프트 런칭 | `release-gate` G1~G6 최종 통과 |

---

## 5. Opus 5.5 · Neon 인계 체크리스트 & 검증 명령

### 5.1 파일럿 → 롤아웃 실행 순서 (권장)
1. **Step 1 (Opus 5.5)**: Phase 0 수행 (`main` E2E 확인 → 정리 커밋 → 정책/메모리 반영 → `origin/main` 푸시 → `art/cards-8dir`에 최신 `main` 병합).
2. **Step 2 (병렬)**:
   - **Neon (`gemini-4-neon-high` 1명 순차)**: `art/cards-8dir`에서 `demi-extra.png`, `player/demi` 걷기 4장, `4신수` `*-extra.png`부터 우선 생성 → 이어서 `9정령` `*-extra.png` 순차 생성.
   - **Opus 5.5 (별도 워크트리 `art/sanctum-world-v2`)**: 대표 나무(`tree-round`·`tree-layered`) + 별빛 새(`nature-fauna.ts`) + 대표 전각(`entrance-house`·`bakery`) 파일럿 빌드 및 `740×360`·`844×390` 인게임 캡처 비교(`preview.html`) 생성.
3. **Step 3 (사람 체크포인트)**: 대표 파일럿 화면(5열 주인공·데미 측면 정지 + 새 수목·별빛 새 + 새 전각) 확인 후 나머지 전각·식생·정령 전체 반영.
4. **Step 4 (Opus 5.5)**: Phase 2(성소 어휘·미니게임 여백·조작·사운드) 적용 → G1/G2/G3/G6 통합 검증 → `main` 병합 및 `docs/memory/`·`docs/devlog/` 갱신.

### 5.2 필수 자동 검증 명령 세트

```powershell
# 클라이언트 정적 검사 · 단위 테스트 · 빌드 · 번들 용량(게임 <= 10MB, 영상 <= 13MB)
npm --prefix client run typecheck
npm --prefix client test
npm --prefix client run build
npm --prefix client run check:size

# 에셋 무결성(GLB Draco + 스프라이트 총합 <= 1.6MB) · 도달성 · 성향 골든 일치
node client/scripts/check-abraxas-assets.mjs
node scripts/check-village-reach.mjs
npm run check:scoring

# 서버 정적 검사 · 테스트 · 취약점 검사
go -C server vet ./...
go -C server test ./...
go -C server tool govulncheck ./...

# 전 구간 헤드리스 E2E 4종 (포트 8080/5173 비점유 상태에서 단독 실행)
node scripts/e2e-play.mjs ko a-auto
node scripts/e2e-play.mjs en a-auto
node scripts/e2e-play.mjs ko resume
node scripts/e2e-play.mjs ko b-manual
```
