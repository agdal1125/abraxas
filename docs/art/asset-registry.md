# 승인된 에셋 목록

| 파일 | 씬 | 프롬프트 | 승인일 |
| --- | --- | --- | --- |
| `client/public/assets/abraxas/environment/{log,bread-crate,barrel,book-stack,tool-rack,bench,fence,streetlight,mushroom,well,signboard,smithy}.glb` | 성소 필드 전역(타이틀 배경 포함): 별광석 받침, 별모래 접시, 수정 화분, 기록석 돌무더기, 태엽 아치, 초승달 좌대, 성좌 줄, 성좌 등롱, 수정 새싹, 빛샘 제단, 별자리 비석, 시간의 모루 | 생성 모델 없음. `assets/source/environment/build_environment.py` 부분 빌드(2026-12-05). 전후 화면 `docs/reviews/2026-12-05-astral-props/` | 사람 확인 대기 (`art/astral-props`) |
| `client/public/assets/abraxas/environment/prop-moka-{basket,display,bread-round,bread-long,bread-flower,dropoff,ledger,plate,mold}.glb` | 포무 심부름 '온기의 화로' 의식 공예(온기 요람·제단 단·꿈씨앗·둥근 구름과자·별꽃 결정·별빛 받침대·약속 서판·성운 그릇·별빛 빚는 틀). 받침대는 다른 심부름의 내려놓는 자리로도 쓴다 | Blender 생성기 `assets/source/moka-errand/build_moka_props.py` + `assets/source/residents-errands/sanctum_craft.py` (이미지 생성 없음) | 미승인 (2026-12-05 T028 영역 B 초안, 사람 확인 대기) |
| `client/public/assets/abraxas/environment/prop-lumi-{notice,horn,material,score,decoration-board,decoration-circle,decoration-triangle,decoration-square}.glb` | 솔라 심부름 성소 공예(별빛 안내문 묶음·울림 소라·별실 실패·별자리 악보 석판·성좌 장식판·세 모양 장식) | Blender 생성기 `assets/source/residents-errands/lumi/build_resident_props.py` (이미지 생성 없음) | 미승인 (2026-12-05 T028 영역 B 초안, 사람 확인 대기) |
| `client/public/assets/abraxas/environment/prop-echo-{book,books-board}.glb` | 셀렌 심부름 별자리 기록석·서가 작업판 | 같은 생성기 | 미승인 (2026-12-05 T028 영역 B 초안, 사람 확인 대기) |
| `client/public/assets/abraxas/environment/prop-or-{bucket-empty,bucket-sand,sand,gear-board,gear-circle,gear-triangle,gear-square,bell,lantern-diagram}.glb` | 토르스 심부름 성소 공예(별모래 항아리 빈 것·채운 것·은하 모래 더미·행성 태엽 정비판·성좌 바퀴 셋·수정 종·성좌 등불 도해) | 같은 생성기 | 미승인 (2026-12-05 T028 영역 B 초안, 사람 확인 대기) |
| `client/public/og.jpg` | 링크 미리보기(알·별아이 주인공·데미·부유 성소). 원본 `assets/source/marketing/og/build_og.py`(Blender 5.3 Cycles, 오프닝 생성기 재사용) + `compose_og.mjs`(글자) | 새 생성 이미지 없음. 인물은 이미 게임에 쓰는 스프라이트(`sprites/player.webp`·`demi.webp`) 정면 카드 | 사람 승인 대기 |
