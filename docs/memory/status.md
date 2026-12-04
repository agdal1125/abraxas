# 현재 상태

마지막 갱신: 2026-12-04

출시 순서는 [출시 계획](../roadmap/release-plan.md)과 [전면 개편 계획](../roadmap/overhaul-plan.md)을 따른다. 우주·원형 전면 개편(R0~R5)을 마치고 실기기·사람 확인(M1) 단계로 간다.

## 완료된 핵심 단계

- [x] 기반·성향·서버 권위(M0, T001~T027): Three.js 정사영 쿼터뷰 3D + TypeScript / Go API(Cloud Run) / Firebase Anonymous Auth·App Check·Firestore, 38+4 측정 문항과 TS·Go 골든 일치, 4인 심부름·미니게임 4종, 자체 이벤트 수집(`POST /v1/events`), 공유 카드(1080×1350), 합성 발걸음·바람 환경음, 프레임 자동 품질 조절(`QualityGovernor`).
- [x] 우주·원형 전면 개편 R0~R5 (`overhaul/cosmic-sanctum` → `main`, 2026-12-01~02):
  - 정본·정책: [우주 개편 정본](../design/cosmic-overhaul-canon.md), 디자인·게임 디자인·몰입 정책 갱신. 인간 피부·머리카락·성별 단서·빵·인간식 고백·하트 5칸·60점 고백 문턱 전면 폐기(내부 ID·가중치·충돌 좌표·24개 재개 지점 보존).
  - 세 거울 엔진·UI: 제1거울 `나의 우주`(16 우주 원형 + `gateAlignment` 경계 가드) / 제2거울 `어울리는 상대`(5축 성향 벡터 기반 공명 신수·상보 원형·신수 오늘 변화) / 제3거울 `그리는 이상향`(기억의 문 뒤 비측정 성찰 4단계 + `aligned`/`crossed` 대등 결말), 공유 카드 3거울 요약, Astral Slate UI 테마.
  - 3D 캐릭터·성소 환경·오프닝 영상: 깨어난 알의 별아이 주인공(`whitenPlayer` 제거)·쌍빛 여우령 데미·4대 성좌 신수(솔라·포무·셀렌·토르스)·성소 정령 9종(14 GLB), 황혼~성야 부유 성소 환경·심부름 소품 28종(68 GLB, 총 82 GLB `1.01 MiB`), 챕터별 조명(`setMood`), Cycles 렌더링 오프닝 `prelude-v4.mp4`(24.0초, `7.36 MiB`), 새 타이틀 `og.jpg`(1200×630).
  - 검수·검증: G1 심리 자문([2026-12-02-cosmic-overhaul-g1.md](../psych/2026-12-02-cosmic-overhaul-g1.md)) 전 항목 반영, G6 기능 QA([2026-12-02-cosmic-overhaul-qa.md](../qa/2026-12-02-cosmic-overhaul-qa.md)) — 한·영 E2E 4종(`ko a-auto`, `ko b-manual`, `ko resume`, `en a-auto`) 전원 답 42·오류 0·비정상 응답 0·12개 재개·32개 뷰포트 통과, 통합 게이트·비평 검수([2026-12-02-cosmic-overhaul-gate.md](../reviews/2026-12-02-cosmic-overhaul-gate.md)) 병합 전 항목 반영.

- [x] 캐릭터 외형 v2 (2026-12-04): 셀렌 여우신, 데미 흰 강아지로 정본 개정, 기준 그림 `assets/source/concepts/characters-v2/`. 게임 속 캐릭터 15체를 그 그림의 카드(정면·옆·뒤)로 그림(`sprite-figure.ts`). 옛 GLB는 보관.

- [x] 세 거울 결말·16 원형 문장·공유 카드·OG (2026-12-05, `feat/astral-finale`, T028 영역 E): 코드 그림 별자리 문장 20종(`emblems.ts`), 거울+석판 결과 카드, 메달형 공유 카드, Cycles 렌더 `og.jpg`. 증거 `docs/reviews/2026-12-05-astral-finale/`. G1 심리 검토와 `og.jpg` 사람 승인 대기.

## 다음 할 일 (M1 · 실기기 · 사람 확인)
- [ ] T028-A 성소 소품 12종(`art/astral-props`) 사람 인상 확인. 전후 화면 `docs/reviews/2026-12-05-astral-props/`. 살펴보기 문구 `barrel`·`bread-crate`가 새 형태와 어긋남.
- [ ] 오프닝 `prelude-v4.mp4`를 흰 강아지 데미로 다시 렌더.
- [ ] T028 영역 B 심부름 공예 소품 28종·미니게임 판 초안(`art/astral-errands`) 사람 확인. 캡처 `docs/reviews/2026-12-05-astral-errands/`. 문구 속 '바구니'·'과자' 낱말 교체 여부도 함께 정한다.

- [ ] 실기기(iPhone Safari·Chrome, 중급 Android Chrome, 카카오톡 인앱)에서 `prelude-v4.mp4` 재생·건너뛰기, 60초×3회 FPS·p95, 30분 회차 발열·메모리, 합성 사운드 음량·음색 확인.
- [ ] 실제 사람 5인 플레이테스트(첫 60초 진입감, 세 거울 결과 카드 강약·공유 의향, 제2거울 상보 원형 이해도).
- [ ] Firebase 에뮬레이터 E2E(`--emulators`) 재검증 및 스테이징 배포 시 `firebase.json` 캐시 헤더·`ABRAXAS_SITE_URL` OG 크롤러 확인.
- [ ] 미구현 범위(사람 지시로 보류 중): 초대권 경제 서버·UI, 카카오톡 공유 연동.

## 열린 질문 (사람 결정 대기)

- **결과 카드 시각 강약·상보 원형([통합 게이트 3절](../reviews/2026-12-02-cosmic-overhaul-gate.md))**: 원형 일러스트 자리와 타이포 강약 추가 여부, `|s.A|<36 && |s.D|<36`일 때 제2거울 상보 원형이 내 원형과 같아지는 경우의 전용 문구 도입 여부, 공유 카드에 이상향 줄 기본 포함 여부.
- **캐릭터·OG 인상([통합 게이트 2.2절](../reviews/2026-12-02-cosmic-overhaul-gate.md))**: 주인공 후드 고리(왕관 인상)·뒷모습 실루엣, 문지기령과 주인공의 닮음, 서고·모루 정령의 바닥 명도 대비, `og.jpg`에 알·주인공 배치 여부.
- **구조·박자**: 포무 에피소드의 가게 운영 구조·배달 사슬을 성소 의식 구조로 더 바꿀지(문항 문구 변경 승인 필요), 첫 선택 60초 기준점(시작 버튼 vs 영상 종료 직후) 명시 여부, 반응 형식(공감 대 물음)이 신수 극을 드러내는 구조 관찰.
- **정리 후보**: `740×360`·`20px` 셀렌 서가 안내 `<p>` 내부 스크롤(QA-001) 여백 조정 여부. (미사용 `dream-test` GLB 7종은 2026-12-04 코드베이스 정리 브랜치에서 지움.)
