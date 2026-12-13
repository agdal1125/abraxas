# 승인된 에셋 목록

| 파일 | 씬 | 프롬프트 | 승인일 |
| --- | --- | --- | --- |
| [마당과 호수의 가장자리 그늘](../../client/src/ui/slate/glimpse.webp) | 첫 선택 직후 넓게 비추는 두 풍경 | 원래 CSS에서 아래쪽 남보라 그늘과 가장자리의 타원형 그늘만 844×390 투명 바탕에 렌더링했다. 면적 평균으로 192×88까지 줄여 WebP 품질 94로 담았다. 그림과 글은 실시간으로 그린다. | 2026-12-14 작업본, 사람 확인 대기 |
| [네 신수의 공예판](../../client/src/ui/minigame-art.ts) | 별꽃줄과 달잎, 화덕, 기록석, 행성 태엽 | 판 양쪽에 구역 실루엣을 그리고 네 음을 다른 모양으로 새겼다. 화덕의 불씨는 바늘을 따라 밝아지고 두 기록석은 앞뒤로 엇갈린다. 톱니에는 회전 방향을 읽을 수 있게 상아색 눈금을 붙였다. 생성 도구 없이 코드로 그린 SVG다. | 2026-12-14 작업본, 사람 확인 대기 |
| [알림·목표용 석판](../../client/src/ui/slate/) 5장 | 조각 안내와 방향, 목표, 오른쪽 위의 세 버튼 | 원래 CSS를 3배 해상도에서 글자 없이 그려 무손실 WebP에 담았다. 밤색과 진주색 판은 240×52px, 작은 판은 142×30px, 버튼은 48×48px, 별자리 선은 200×5px를 기준으로 삼았다. | 2026-12-14 작업본, 사람 확인 대기 |
| [별알 SVG](../../client/public/icons/star-egg.svg)와 `icons/icon-{180,192,512}.png` | 주인공이 스스로에게 던지는 질문, 브라우저 탭과 홈 화면 | 진주층과 껍질 안 별을 직접 벡터로 그렸다. Chrome에서 1536px 캔버스로 렌더링하고 고품질 보간으로 축소한 다음 FFmpeg로 RGB 픽셀을 유지하며 PNG를 압축했다. 화면 안 초상화는 192px 버전을 쓰고 브라우저 탭은 SVG를 쓴다. | 2026-12-14 작업본, 사람 확인 대기 |
| `client/public/assets/abraxas/environment/{log,bread-crate,barrel,book-stack,tool-rack,bench,fence,streetlight,mushroom,well,signboard,smithy}.glb` | 성소 필드 전역(타이틀 배경 포함): 별광석 받침, 별모래 접시, 수정 화분, 기록석 돌무더기, 태엽 아치, 초승달 좌대, 성좌 줄, 성좌 등롱, 수정 새싹, 빛샘 제단, 별자리 비석, 시간의 모루 | 생성 모델 없음. `assets/source/environment/build_environment.py` 부분 빌드(2026-12-05). 전후 화면 `docs/reviews/2026-12-05-astral-props/` | 사람 확인 대기 (`art/astral-props`) |
| `client/public/assets/abraxas/environment/prop-moka-{basket,display,bread-round,bread-long,bread-flower,dropoff,ledger,plate,mold}.glb` | 포무 심부름 '온기의 화로' 의식 공예(온기 요람·제단 단·꿈씨앗·둥근 구름과자·별꽃 결정·별빛 받침대·약속 서판·성운 그릇·별빛 빚는 틀). 받침대는 다른 심부름의 내려놓는 자리로도 쓴다 | Blender 생성기 `assets/source/moka-errand/build_moka_props.py` + `assets/source/residents-errands/sanctum_craft.py` (이미지 생성 없음) | 미승인 (2026-12-05 T028 영역 B 초안, 사람 확인 대기) |
| `client/public/assets/abraxas/environment/prop-lumi-{notice,horn,material,score,decoration-board,decoration-circle,decoration-triangle,decoration-square}.glb` | 솔라 심부름 성소 공예(별빛 안내문 묶음·울림 소라·별실 실패·별자리 악보 석판·성좌 장식판·세 모양 장식) | Blender 생성기 `assets/source/residents-errands/lumi/build_resident_props.py` (이미지 생성 없음) | 미승인 (2026-12-05 T028 영역 B 초안, 사람 확인 대기) |
| `client/public/assets/abraxas/environment/prop-echo-{book,books-board}.glb` | 셀렌 심부름 별자리 기록석·서가 작업판 | 같은 생성기 | 미승인 (2026-12-05 T028 영역 B 초안, 사람 확인 대기) |
| `client/public/assets/abraxas/environment/prop-or-{bucket-empty,bucket-sand,sand,gear-board,gear-circle,gear-triangle,gear-square,bell,lantern-diagram}.glb` | 토르스 심부름 성소 공예(별모래 항아리 빈 것·채운 것·은하 모래 더미·행성 태엽 정비판·성좌 바퀴 셋·수정 종·성좌 등불 도해) | 같은 생성기 | 미승인 (2026-12-05 T028 영역 B 초안, 사람 확인 대기) |
| `client/public/assets/abraxas/sprites/*.webp` (15장) | 성소 인물 8방향과 대화 동작 | `assets/source/concepts/characters-v3/`의 원화와 조립 스크립트 | 2026-12-13 작업본, 사람 확인 대기 |
| `sprites/player.webp` · `sprites/demi.webp` | 다섯 방향 걷기와 주인공 기상, 데미 앉기 | 35° 가이드와 기존 걷기 원화, ImageGen으로 그린 `player/wake.png`와 `demi/sit.png` | 사람 확인 대기 |
| `sprites/{sola,pomu,selen,tors}.webp` | 신수별 인사와 말하는 자세 | 각 원화 폴더의 `acting.png`와 제작 기록 | 사람 확인 대기 |
| `portraits/{selen,tors}.webp` | 중립적인 표정의 대화 초상화 | ImageGen 원화와 `build_portraits.py` | 사람 확인 대기 |
| `pool.webp` · `return.webp` | 첫 화면과 귀환 장면 | [거울 바다 원화와 출처](../../assets/source/concepts/first-light/README.md), 각각 199,906과 134,474바이트 | 사람 확인 대기 |
| `client/public/cinematics/prelude-v6.{mp4,png}` | 첫 만남 직전 24초와 재생 대기 화면 | [Blender 생성·렌더 기록](../../assets/source/cinematics/provenance.md) | 사람 확인 대기 |
| `client/public/og.jpg` | 링크 미리보기(알·별아이 주인공·데미·부유 성소). 원본 `assets/source/marketing/og/build_og.py`(Blender 5.3 Cycles, 오프닝 생성기 재사용) + `compose_og.mjs`(글자) | 새 생성 이미지 없음. 인물은 이미 게임에 쓰는 스프라이트(`sprites/player.webp`·`demi.webp`) 정면 카드 | 사람 승인 대기 |

## 캐릭터 그림 카드 아틀라스 (`client/public/assets/abraxas/sprites/*.webp`, 15체)

2026-12-13 작업본의 15장은 총 1,591,320바이트다. 기준은 1,600,000바이트다. 13개 초상화는 총 107,874바이트다. 등록 키와 셀, 월드 높이는 [아트 바이블](art-bible.md#성소-인물-15명의-키와-시트)에 정리했다. 원화와 수정 이력은 [인물 원본](../../assets/source/concepts/characters-v3/) 아래 각 인물의 README에 둔다.

이전 원화에 대한 사람 확인 기록은 당시 버전에 적용된다. 새 동작과 초상화는 이번 검토 대상이다.

| 아틀라스 파일 | `SPRITES` 키 | 캐릭터명 | 이전 원본 (v2) | M2 35° 아틀라스 (`characters-v3`) | 승인 상태 |
| --- | --- | --- | --- | --- | --- |
| `sprites/player.webp` | `player` | 주인공 (별아이) | `characters-v2/player.jpg` + `poses/player/walk-*.png` | [player](../../assets/source/concepts/characters-v3/player/) · 0.884 · 6×5 | 기존 파일럿 승인 (2026-12-06, `T029`), 새 시트 확인 대기 |
| `sprites/demi.webp` | `demi` | 데미 | `characters-v2/demi.jpg` + `poses/demi/walk-*.png` | [demi](../../assets/source/concepts/characters-v3/demi/) · 0.516 · 5×6 | 기존 파일럿 승인 (2026-12-06, `T029`), 새 시트 확인 대기 |
| `sprites/sola.webp` | `char-a` | 솔라 | `characters-v2/sola.jpg` | [sola](../../assets/source/concepts/characters-v3/sola/) · 1.054 · 6×1 | 기존 파일럿 승인 (2026-12-06, `T029`), 새 시트 확인 대기 |
| `sprites/pomu.webp` | `char-b` | 포무 | `characters-v2/pomu.jpg` | [pomu](../../assets/source/concepts/characters-v3/pomu/) · 0.893 · 6×1 | 35° 적용, 사람 확인 대기 |
| `sprites/selen.webp` | `char-c` | 셀렌 | `characters-v2/selen.jpg` | [selen](../../assets/source/concepts/characters-v3/selen/) · 0.900 · 6×1 | 35° 적용, 사람 확인 대기 |
| `sprites/tors.webp` | `char-d` | 토르스 | `characters-v2/tors.jpg` | [tors](../../assets/source/concepts/characters-v3/tors/) · 0.928 · 6×1 | 35° 적용, 사람 확인 대기 |
| `sprites/wisp.webp` | `resident-postman` | 문지기령 | `characters-v2/wisp.jpg` | [wisp](../../assets/source/concepts/characters-v3/wisp/) · 0.731 · 5×1 | 35° 적용, 사람 확인 대기 |
| `sprites/garland.webp` | `resident-stage` | 빛줄 정령 | `characters-v2/garland.jpg` | [garland](../../assets/source/concepts/characters-v3/garland/) · 0.701 · 6×1 | 35° 적용, 사람 확인 대기 |
| `sprites/hearth.webp` | `resident-tasting` | 온기 정령 | `characters-v2/hearth.jpg` | [hearth](../../assets/source/concepts/characters-v3/hearth/) · 0.696 · 6×1 | 35° 적용, 사람 확인 대기 |
| `sprites/archive.webp` | `resident-books` | 서고 정령 | `characters-v2/archive.jpg` | [archive](../../assets/source/concepts/characters-v3/archive/) · 0.764 · 5×1 | 35° 적용, 사람 확인 대기 |
| `sprites/anvil.webp` | `resident-workshop` | 모루 정령 | `characters-v2/anvil.jpg` | [anvil](../../assets/source/concepts/characters-v3/anvil/) · 0.686 · 5×1 | 35° 적용, 사람 확인 대기 |
| `sprites/shore.webp` | `resident-fisher` | 물가 정령 | `characters-v2/shore.jpg` | [shore](../../assets/source/concepts/characters-v3/shore/) · 0.718 · 5×1 | 35° 적용, 사람 확인 대기 |
| `sprites/drifter.webp` | `resident-merchant` | 유랑 정령 | `characters-v2/drifter.jpg` | [drifter](../../assets/source/concepts/characters-v3/drifter/) · 0.716 · 5×1 | 35° 적용, 사람 확인 대기 |
| `sprites/little-a.webp` | `resident-villager-a` | 작은 정령 A | `characters-v2/little-a.jpg` | [little-a](../../assets/source/concepts/characters-v3/little-a/) · 0.626 · 5×1 | 35° 적용, 사람 확인 대기 |
| `sprites/little-b.webp` | `resident-villager-b` | 작은 정령 B | `characters-v2/little-b.jpg` | [little-b](../../assets/source/concepts/characters-v3/little-b/) · 0.660 · 5×1 | 35° 적용, 사람 확인 대기 |
