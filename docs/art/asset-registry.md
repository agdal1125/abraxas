# 에셋 출처와 검수 상태

| 파일 | 용도 | 제작 근거 | 검수 상태 |
| --- | --- | --- | --- |
| [15명 조형](../../client/src/scenes/turn-figures.ts) · [재질](../../client/src/scenes/turn-rig.ts) | 월드에서 연속 회전하는 별아이, 데미, 네 신수와 아홉 정령 | [인물별 원화](../design/cosmic-overhaul-canon.md#23-캐릭터-외형-기준-2026-12-04)를 따라 Three.js에서 직접 조형. 한 명당 삼각형 10,000개. [세분화 순서와 정점별 음영](../../client/src/scenes/visibility/) 15개 합계 148,955바이트 | 2026-12-22 T041 [전신](../reviews/2026-12-22-refine/README.md#인물)과 [얼굴 비교](../reviews/2026-12-22-refine/README.md#얼굴) · 2026-12-21 T040 [첫 기획과 별아이](../reviews/2026-12-20-silhouette/star.html) · [15명 비교](../reviews/2026-12-20-silhouette/index.html). 최종 인상 확인 대기 |
| [마을의 식생과 바위 19종](../../assets/source/environment/provenance.md) | 나무 6종·관목 3종·바위와 자갈 3종·풀 2종·꽃 5종 | 기존 Blender 생성기와 정점 색, 지면의 작은 풀은 64×64 절차형 질감 한 장을 공유 | 2026-12-21 T040 [마을 비교](../reviews/2026-12-20-silhouette/village.html). GLB 107,728바이트, 최종 인상 확인 대기 |
| [소개 영상 30초](../reviews/2026-12-20-silhouette/teaser.html) | 한국어, 1920×1080, 30fps, 스테레오 | [12월 21일 재촬영·연출·악보](../../assets/source/marketing/first-light/README.md) | T040 · 게임 배포 파일과 분리. 공개 전 확인 대기 |
| [성소의 빛꽃과 건물 5종](../../assets/source/environment/asset-metadata.json) | 성소 산책로와 성좌의 마당, 기슭·마당·화로·서고의 돔과 공방 시계 | [Blender 생성기 부분 빌드 기록](../../assets/source/environment/provenance.md) · 기존 팔레트·치수·충돌 유지 | 2026-12-20 T039 [실제 장면 비교](../reviews/2026-12-20-character-finish/README.md) · 인상 확인 대기 |
| [성소의 하늘](../../client/src/scenes/sky.svg) · [원경](../../client/src/scenes/nature-backdrop.ts) | 길 끝에 보이는 남보라 하늘과 흩어진 껍질 | SVG로 직접 그린 별빛과 Three.js 입체 조각 | 2026-12-20 T039 [성소 외곽](../reviews/2026-12-20-character-finish/README.md) |
| [기억의 문](../../client/src/scenes/gate-light.ts) | 모인 조각과 문 안쪽 별빛 | 절차형 셰이더와 인스턴스 메시. 측정과 동작 줄이기에 따라 정지 | 2026-12-20 T039 [통과 장면](../reviews/2026-12-20-character-finish/README.md) |
| [wordmark.svg](../../client/src/ui/wordmark.svg) | 첫 화면의 게임 이름 | 오프닝 v6의 둥근 소문자 인상에 맞춰 네 갈래 별빛과 궤도를 직접 작도한 SVG. 별도 이미지·폰트 요청 없음 | 2026-12-20 T039 [시작 화면 비교](../reviews/2026-12-20-character-finish/README.md) |
| [first-memory.svg](../../client/public/assets/abraxas/ui/first-memory.svg) | 서장 선택을 저장한 뒤 독백 옆에 한 장씩 표시 | [직접 그린 석판 여섯 점과 묶는 순서](../../assets/source/concepts/first-memory/first-memory-v1.prompt.md) | 2026-12-19 승인. 좁은 화면은 독백만 표시 |
| [화자 초상화 14장](../../client/public/assets/abraxas/portraits/) | 대화와 해당 화자의 측정 상황, 64·88px | [월드 인물과 같은 메시와 셰이더](../../client/scripts/render-portraits.mjs). 기존 그림은 v3 제작 이력으로 보존 | 2026-12-22 T041 · [192×192 투명 WebP 14장](../reviews/2026-12-22-refine/portraits.webp), 합계 154,888바이트. 최종 인상 확인 대기 |
| `client/public/assets/abraxas/environment/{log,bread-crate,barrel,book-stack,tool-rack,bench,fence,streetlight,mushroom,well,signboard,smithy}.glb` | 성소 필드 전역(타이틀 배경 포함): 별광석 받침, 별모래 접시, 수정 화분, 기록석 돌무더기, 태엽 아치, 초승달 좌대, 성좌 줄, 성좌 등롱, 수정 새싹, 빛샘 제단, 별자리 비석, 시간의 모루 | 생성 모델 없음. `assets/source/environment/build_environment.py` 부분 빌드(2026-12-05). 전후 화면 `docs/reviews/2026-12-05-astral-props/` | 사람 확인 대기 (`art/astral-props`) |
| `client/public/assets/abraxas/environment/prop-moka-{basket,display,bread-round,bread-long,bread-flower,dropoff,ledger,plate,mold}.glb` | 포무 심부름 '온기의 화로' 의식 공예(온기 요람·제단 단·꿈씨앗·둥근 구름과자·별꽃 결정·별빛 받침대·약속 서판·성운 그릇·별빛 빚는 틀). 받침대는 다른 심부름의 내려놓는 자리로도 쓴다 | Blender 생성기 `assets/source/moka-errand/build_moka_props.py` + `assets/source/residents-errands/sanctum_craft.py` (이미지 생성 없음) | 미승인 (2026-12-05 T028 영역 B 초안, 사람 확인 대기) |
| `client/public/assets/abraxas/environment/prop-lumi-{notice,horn,material,score,decoration-board,decoration-circle,decoration-triangle,decoration-square}.glb` | 솔라 심부름 성소 공예(별빛 안내문 묶음·울림 소라·별실 실패·별자리 악보 석판·성좌 장식판·세 모양 장식) | Blender 생성기 `assets/source/residents-errands/lumi/build_resident_props.py` (이미지 생성 없음) | 미승인 (2026-12-05 T028 영역 B 초안, 사람 확인 대기) |
| `client/public/assets/abraxas/environment/prop-echo-{book,books-board}.glb` | 셀렌 심부름 별자리 기록석·서가 작업판 | 같은 생성기 | 미승인 (2026-12-05 T028 영역 B 초안, 사람 확인 대기) |
| `client/public/assets/abraxas/environment/prop-or-{bucket-empty,bucket-sand,sand,gear-board,gear-circle,gear-triangle,gear-square,bell,lantern-diagram}.glb` | 토르스 심부름 성소 공예(별모래 항아리 빈 것·채운 것·은하 모래 더미·행성 태엽 정비판·성좌 바퀴 셋·수정 종·성좌 등불 도해) | 같은 생성기 | 미승인 (2026-12-05 T028 영역 B 초안, 사람 확인 대기) |
| `client/public/assets/abraxas/sprites/*.webp` 15장 | 원화 대조와 기존 이미지 호환 | v2 원화와 [v3 가이드·후처리](../../assets/source/concepts/characters-v3/build_cards.py) | 2026-12-06 파일럿 3체 승인. 월드 조형은 T036에서 교체 |
| `sprites/player.webp`·`sprites/demi.webp`의 걷기 줄(아래 네 줄) | 그림 카드 시기의 주인공·데미 보행 4프레임(정면·옆·뒤). 원본 `assets/source/concepts/characters-v2/poses/{player,demi}/walk-{front,side,back}.png` | agy CLI `gemini-4-neon-high`(Gemini 4 Neon), 2026-12-05. 프롬프트 전문은 각 폴더 `README.md`. 주인공 옆 그림은 생성 뒤 좌우 반전, 정면 3번 그림도 반전. 뒷모습 3번 그림은 1번의 반전(주인공은 다리만) | 사람 확인 대기 (`fix/card-figures-clean`) |
| [게임 링크 미리보기](../../client/public/og.jpg) | 1200×630 JPEG · 거울의 바다 앞 별아이와 데미 | [첫걸음 영상의 마지막 장면](../../assets/source/marketing/first-light/README.md#링크-미리보기)에서 게임 모델과 워드마크를 함께 촬영 | 2026-12-21 T040 · 사람 확인 대기 |

제작 기록과 배포 예산은 [아트 바이블 6절](art-bible.md#6-소스와-배포)을 따른다. 검수 대기와 사람 승인을 구분한다.

## 화자 초상화 다시 만들기

[인물](../../client/src/scenes/turn-figures.ts)·[재질](../../client/src/scenes/turn-rig.ts)·조명이 바뀌면 [촬영 구도](../../client/scripts/render-portraits.mjs)와 [화자 명단](../../client/src/ui/speaker-portrait.ts)을 확인한다. 데미는 앉아 있고, 모든 눈은 뜨고 있다. 모두 같은 각도로 대사창 쪽을 본다. 각 인물을 960px로 그린 뒤 투명한 192px 정사각형으로 줄인다. 게임은 WebP를 표시하므로 대화마다 3D 장면을 추가로 그릴 필요가 없다.

인물의 정점이 바뀌면 저장소 루트에서 먼저 `npm --prefix client run bake:actors`를 실행한다. 한 명만 고쳤다면 `-- char-b`처럼 키를 붙인다. 나눌 모서리의 순서를 정하고, 192방향에서 정점마다 가려진 정도를 한 바이트로 계산해 인물별 파일 하나에 담는다. 게임은 이 순서를 재생만 한다. 브라우저마다 소수 끝자리가 달라 실행 중에 순서를 정하면 음영이 다른 정점에 붙을 수 있다. 데미의 선 자세와 앉은 자세는 같은 순서를 쓰고 음영만 따로 담는다. `npm --prefix client run check:actors`로 조형과 음영의 일치를 확인한다.

저장소 루트에서 개발 서버를 띄우고, 다른 터미널에서 촬영 명령을 실행한다. Chrome·Edge·Chromium 경로는 필요할 때 `ABRAXAS_BROWSER`로 지정한다.

```sh
node scripts/dev-play.mjs 5291 8291
```

```sh
node scripts/capture-lineup.mjs http://127.0.0.1:5291 .staging/lineup.webp '{"keys":["player","demi"],"cell":720}'
node scripts/capture-dialogue-portraits.mjs http://127.0.0.1:5291 .staging/portraits --render
```

첫 명령은 네 방향의 확대 비교표다. `"pose":"walk"`나 `"pose":"sit"`으로 걷고 앉은 자세를 본다.

눈·귀·뿔·소품을 원화와 월드 정면에 대조한 뒤 검수한 파일을 `client/public/assets/abraxas/portraits/`에 반영한다. `node client/scripts/check-abraxas-assets.mjs`와 클라이언트 테스트를 실행하고 실제 대화와 선택에서 64·88px로 확인한다. 옛 `build_portraits.py`는 보관된 그림의 복원용이다.
