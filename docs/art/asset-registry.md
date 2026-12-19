# 승인된 에셋 목록

| 파일 | 씬 | 프롬프트 | 승인일 |
| --- | --- | --- | --- |
| [first-memory.svg](../../client/public/assets/abraxas/ui/first-memory.svg) | 서장 선택을 저장한 뒤 독백 옆에 한 장씩 표시 | [직접 그린 석판 여섯 점과 묶는 순서](../../assets/source/concepts/first-memory/first-memory-v1.prompt.md) | 2026-12-19 승인. 좁은 화면은 독백만 표시 |
| `client/public/assets/abraxas/portraits/{selen,tors}.webp` | 셀렌·토르스 대화 및 선택 화면에 고정된 중립 초상화 | Gemini 앱으로 기존 초상화 편집. 원본과 요청문은 `assets/source/concepts/characters-v3/{selen,tors}/`에 보관 | 2026-12-16 교체, 사람 인상 확인 대기 |
| `client/public/assets/abraxas/environment/{log,bread-crate,barrel,book-stack,tool-rack,bench,fence,streetlight,mushroom,well,signboard,smithy}.glb` | 성소 필드 전역(타이틀 배경 포함): 별광석 받침, 별모래 접시, 수정 화분, 기록석 돌무더기, 태엽 아치, 초승달 좌대, 성좌 줄, 성좌 등롱, 수정 새싹, 빛샘 제단, 별자리 비석, 시간의 모루 | 생성 모델 없음. `assets/source/environment/build_environment.py` 부분 빌드(2026-12-05). 전후 화면 `docs/reviews/2026-12-05-astral-props/` | 사람 확인 대기 (`art/astral-props`) |
| `client/public/assets/abraxas/environment/prop-moka-{basket,display,bread-round,bread-long,bread-flower,dropoff,ledger,plate,mold}.glb` | 포무 심부름 '온기의 화로' 의식 공예(온기 요람·제단 단·꿈씨앗·둥근 구름과자·별꽃 결정·별빛 받침대·약속 서판·성운 그릇·별빛 빚는 틀). 받침대는 다른 심부름의 내려놓는 자리로도 쓴다 | Blender 생성기 `assets/source/moka-errand/build_moka_props.py` + `assets/source/residents-errands/sanctum_craft.py` (이미지 생성 없음) | 미승인 (2026-12-05 T028 영역 B 초안, 사람 확인 대기) |
| `client/public/assets/abraxas/environment/prop-lumi-{notice,horn,material,score,decoration-board,decoration-circle,decoration-triangle,decoration-square}.glb` | 솔라 심부름 성소 공예(별빛 안내문 묶음·울림 소라·별실 실패·별자리 악보 석판·성좌 장식판·세 모양 장식) | Blender 생성기 `assets/source/residents-errands/lumi/build_resident_props.py` (이미지 생성 없음) | 미승인 (2026-12-05 T028 영역 B 초안, 사람 확인 대기) |
| `client/public/assets/abraxas/environment/prop-echo-{book,books-board}.glb` | 셀렌 심부름 별자리 기록석·서가 작업판 | 같은 생성기 | 미승인 (2026-12-05 T028 영역 B 초안, 사람 확인 대기) |
| `client/public/assets/abraxas/environment/prop-or-{bucket-empty,bucket-sand,sand,gear-board,gear-circle,gear-triangle,gear-square,bell,lantern-diagram}.glb` | 토르스 심부름 성소 공예(별모래 항아리 빈 것·채운 것·은하 모래 더미·행성 태엽 정비판·성좌 바퀴 셋·수정 종·성좌 등불 도해) | 같은 생성기 | 미승인 (2026-12-05 T028 영역 B 초안, 사람 확인 대기) |
| `client/public/assets/abraxas/sprites/*.webp` (15장) | 게임 속 인물 그림 카드(정면·옆·뒤). 전 15체가 `characters-v2` 컷아웃에서 **`characters-v3` M2 35° 카메라 매칭 아틀라스**(`build_cards.py`, `WORLD_HEIGHT_SCALE = 1.04`, `WORLD_SCALE_ADJ = {"demi": 0.84}`)로 이관됨. 파일럿 3체(`player`, `demi`, `sola`) 1차 전환 완료 | v2 원화 + v3 M2 가이드·클린업 | 체크포인트 ① 파일럿 3체 승인 (2026-12-06), 나머지 12체 v3 롤아웃 진행 |
| `sprites/player.webp`·`sprites/demi.webp`의 걷기 줄(아래 네 줄) | 주인공·데미가 걸을 때 보이는 4프레임(정면·옆·뒤). 원본 `assets/source/concepts/characters-v2/poses/{player,demi}/walk-{front,side,back}.png` | agy CLI `gemini-4-neon-high`(Gemini 4 Neon), 2026-12-05. 프롬프트 전문은 각 폴더 `README.md`. 주인공 옆 그림은 생성 뒤 좌우 반전, 정면 3번 그림도 반전. 뒷모습 3번 그림은 1번의 반전(주인공은 다리만) | 사람 확인 대기 (`fix/card-figures-clean`) |
| `client/public/og.jpg` | 링크 미리보기(알·별아이 주인공·데미·부유 성소). 원본 `assets/source/marketing/og/build_og.py`(Blender 5.3 Cycles, 오프닝 생성기 재사용) + `compose_og.mjs`(글자) | 새 생성 이미지 없음. 인물은 이미 게임에 쓰는 스프라이트(`sprites/player.webp`·`demi.webp`) 정면 카드 | 사람 승인 대기 |

## 캐릭터 그림 카드 아틀라스 (`client/public/assets/abraxas/sprites/*.webp`, 15체)

- **전원 M2 35° 이관 방침**: 인게임 스프라이트 15체 전원은 `characters-v2` 컷아웃에서 **`assets/source/concepts/characters-v3/` M2 35° 카메라 매칭 아틀라스**(`build_cards.py`: 외곽 홍수 채우기 그린 키, 2px 디스필 + `bleed`, `WORLD_HEIGHT_SCALE = 1.04`, `WORLD_SCALE_ADJ = {"demi": 0.84}` → `player` 높이 `~0.743`, `demi` 높이 `~0.443`)로 이관한다.
- **공통 규격**: 3열(정면 · 3/4 좌측 · 뒷면) × 1행(걷기 있는 `player`·`demi`는 5행), 셀 높이 ≤ 384 px, 15체 총합 **≤ 1.6 MB**, 발밑 공통 기준선 및 `CARD_NARROW = cos(35°)` 보정 (`client/src/scenes/sprite-figure.ts`, 세부 규칙은 [art-bible.md](art-bible.md)).
- **출처 기록 규칙**: v2 원화(`assets/source/concepts/characters-v2/`) 또는 v3 카메라 매칭 M2 파이프라인(`assets/source/concepts/characters-v3/`)으로 생성할 때 각 폴더 `README.md`에 모델(`agy` CLI `gemini-4-neon-high`), 날짜, 참조 가이드·레퍼런스, 프롬프트 전문, 생성 횟수·429 여부, 결함 및 후처리를 반드시 기록한다.

| 아틀라스 파일 | `SPRITES` 키 | 캐릭터명 | 이전 원본 (v2) | M2 35° 아틀라스 (`characters-v3`) | 승인 상태 |
| --- | --- | --- | --- | --- | --- |
| `sprites/player.webp` | `player` | 주인공 (별아이) | `characters-v2/player.jpg` + `poses/player/walk-*.png` | `characters-v3/player/` (`height .743`, `sole .0367`) | 체크포인트 ① 승인 (2026-12-06, `T029`) |
| `sprites/demi.webp` | `demi` | 데미 | `characters-v2/demi.jpg` + `poses/demi/walk-*.png` | `characters-v3/demi/` (`height .443`, `sole .0516`) | 체크포인트 ① 승인 (2026-12-06, `T029`) |
| `sprites/sola.webp` | `char-a` | 솔라 | `characters-v2/sola.jpg` | `characters-v3/sola/` (`height .820`) | 체크포인트 ① 승인 (2026-12-06, `T029`) |
| `sprites/pomu.webp` | `char-b` | 포무 | `characters-v2/pomu.jpg` | `characters-v3/pomu/` (v3 35° 이관 대상) | v3 롤아웃 진행 (`T029`) |
| `sprites/selen.webp` | `char-c` | 셀렌 | `characters-v2/selen.jpg` | `characters-v3/selen/` (v3 35° 이관 대상) | v3 롤아웃 진행 (`T029`) |
| `sprites/tors.webp` | `char-d` | 토르스 | `characters-v2/tors.jpg` | `characters-v3/tors/` (v3 35° 이관 대상) | v3 롤아웃 진행 (`T029`) |
| `sprites/wisp.webp` | `resident-postman` | 문지기령 | `characters-v2/wisp.jpg` | `characters-v3/wisp/` (v3 35° 이관 대상) | v3 롤아웃 진행 (`T029`) |
| `sprites/garland.webp` | `resident-stage` | 빛줄 정령 | `characters-v2/garland.jpg` | `characters-v3/garland/` (v3 35° 이관 대상) | v3 롤아웃 진행 (`T029`) |
| `sprites/hearth.webp` | `resident-tasting` | 온기 정령 | `characters-v2/hearth.jpg` | `characters-v3/hearth/` (v3 35° 이관 대상) | v3 롤아웃 진행 (`T029`) |
| `sprites/archive.webp` | `resident-books` | 서고 정령 | `characters-v2/archive.jpg` | `characters-v3/archive/` (v3 35° 이관 대상) | v3 롤아웃 진행 (`T029`) |
| `sprites/anvil.webp` | `resident-workshop` | 모루 정령 | `characters-v2/anvil.jpg` | `characters-v3/anvil/` (v3 35° 이관 대상) | v3 롤아웃 진행 (`T029`) |
| `sprites/shore.webp` | `resident-fisher` | 물가 정령 | `characters-v2/shore.jpg` | `characters-v3/shore/` (v3 35° 이관 대상) | v3 롤아웃 진행 (`T029`) |
| `sprites/drifter.webp` | `resident-merchant` | 유랑 정령 | `characters-v2/drifter.jpg` | `characters-v3/drifter/` (v3 35° 이관 대상) | v3 롤아웃 진행 (`T029`) |
| `sprites/little-a.webp` | `resident-villager-a` | 작은 정령 A | `characters-v2/little-a.jpg` | `characters-v3/little-a/` (v3 35° 이관 대상) | v3 롤아웃 진행 (`T029`) |
| `sprites/little-b.webp` | `resident-villager-b` | 작은 정령 B | `characters-v2/little-b.jpg` | `characters-v3/little-b/` (v3 35° 이관 대상) | v3 롤아웃 진행 (`T029`) |
