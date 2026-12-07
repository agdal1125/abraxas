# 현재 상태

마지막 갱신: 2026-12-07

출시 순서는 [출시 계획](../roadmap/release-plan.md)과 [전면 개편 계획](../roadmap/overhaul-plan.md)을 따른다. 우주·원형 전면 개편(R0~R5)을 마치고 실기기·사람 확인(M1) 단계로 간다.

## 완료된 핵심 단계

- [x] 기반·성향·서버 권위(M0, T001~T027): Three.js 정사영 쿼터뷰 3D + TypeScript / Go API(Cloud Run) / Firebase Anonymous Auth·App Check·Firestore, 38+4 측정 문항과 TS·Go 골든 일치, 4인 심부름·미니게임 4종, 자체 이벤트 수집(`POST /v1/events`), 공유 카드(1080×1350), 합성 발걸음·바람 환경음, 프레임 자동 품질 조절(`QualityGovernor`).
- [x] 우주·원형 전면 개편 R0~R5 (`overhaul/cosmic-sanctum` → `main`, 2026-12-01~02):
  - 정본·정책: [우주 개편 정본](../design/cosmic-overhaul-canon.md), 디자인·게임 디자인·몰입 정책 갱신. 인간 피부·머리카락·성별 단서·빵·인간식 고백·하트 5칸·60점 고백 문턱 전면 폐기(내부 ID·가중치·충돌 좌표·24개 재개 지점 보존).
  - 세 거울 엔진·UI: 제1거울 `나의 우주`(16 우주 원형 + `gateAlignment` 경계 가드) / 제2거울 `어울리는 상대`(5축 성향 벡터 기반 공명 신수·상보 원형·신수 오늘 변화) / 제3거울 `그리는 이상향`(기억의 문 뒤 비측정 성찰 4단계 + `aligned`/`crossed` 대등 결말), 공유 카드 3거울 요약, Astral Slate UI 테마.
  - 3D 캐릭터·성소 환경·오프닝 영상: 깨어난 알의 별아이 주인공(`whitenPlayer` 제거)·쌍빛 여우령 데미·4대 성좌 신수(솔라·포무·셀렌·토르스)·성소 정령 9종(14 GLB), 황혼~성야 부유 성소 환경·심부름 소품 28종(68 GLB, 총 82 GLB `1.01 MiB`), 챕터별 조명(`setMood`), Cycles 렌더링 오프닝 `prelude-v5.mp4`(24.0초, `8.00 MiB`, 흰 강아지 데미·그림 카드 별아이), 새 타이틀 `og.jpg`(1200×630).
  - 검수·검증: G1 심리 자문([2026-12-02-cosmic-overhaul-g1.md](../psych/2026-12-02-cosmic-overhaul-g1.md)) 전 항목 반영, G6 기능 QA([2026-12-02-cosmic-overhaul-qa.md](../qa/2026-12-02-cosmic-overhaul-qa.md)) — 한·영 E2E 4종(`ko a-auto`, `ko b-manual`, `ko resume`, `en a-auto`) 전원 답 42·오류 0·비정상 응답 0·12개 재개·32개 뷰포트 통과, 통합 게이트·비평 검수([2026-12-02-cosmic-overhaul-gate.md](../reviews/2026-12-02-cosmic-overhaul-gate.md)) 병합 전 항목 반영.

- [x] 캐릭터 외형 v2 (2026-12-04): 셀렌 여우신, 데미 흰 강아지로 정본 개정, 기준 그림 `assets/source/concepts/characters-v2/`. 게임 속 캐릭터 15체를 그 그림의 카드(정면·옆·뒤)로 그림(`sprite-figure.ts`). 옛 GLB는 보관.

- [x] 세 거울 결말·16 원형 문장·공유 카드·OG (2026-12-05, `feat/astral-finale`, T028 영역 E): 코드 그림 별자리 문장 20종(`emblems.ts`), 거울+석판 결과 카드, 메달형 공유 카드, Cycles 렌더 `og.jpg`. 증거 `docs/reviews/2026-12-05-astral-finale/`. G1 심리 검토([2026-12-05-astral-finale-g1.md](../psych/2026-12-05-astral-finale-g1.md)) 코드 항목 반영(제2거울 원형 먼저, 같은 원형 안내, 공유 이미지는 제1거울만). `og.jpg` 사람 승인 대기.

- [x] T028 통합 (2026-12-05, `overhaul/astral-climax`): C 챕터 조명·카드 표현 동작(#166), D Astral Slate 깎인 면·별빛 결·별자리 고리(#167), A 성소 소품 12종(#168), E 결말·문장·공유 카드·OG(#169), B 심부름 공예 28종·미니게임 판(#170), G1(#171), F 오프닝 v5(#172·마지막 샷 A 소품 재렌더 #174), 데미 꼬리 서술 정리(#173). 선택지가 떠 있는 동안 화자 카드 박동 정지, 진행 표식 위아래 떠다님. E2E 하네스가 기억의 문 조각 화면을 탭해 넘기게 고친 뒤 `ko a-auto` 답 42·오류 0·비정상 0. 게임 7.64 MB / 10, 영상 8.00 MB / 13.

- [x] 그림 카드 움직임·아틀라스 수정 (2026-12-05, `fix/card-figures-clean`): 카드를 가로로 찌그러뜨리지 않음, 방향 경계 깜빡임 제거, 아틀라스 15장을 `build_sprites.py`로 다시 만들어 잘린 귀·꼬리·망토 복원과 발 위치 통일, 주인공 옆모습 방향 수정, 주인공·데미 걷기 그림(agy `gemini-4-neon-high`). 앞·옆·뒤 걷기 그림 모두 들어감.
- [x] T029 그래픽 정합성 정렬 (`main` 반영, 2026-12-06): `AgX` 톤 매핑(`exposure 1.12`, 벽면 명암비 3.24배)·4챕터 조명 재조정·`path-field.ts` 부드러운 별모래 길·장식 군집화(46.0%/42.2%)·M2 파이프라인(Blender 35° 클레이 가이드 + `gemini-4-neon-high`)으로 15체 전원 + 주인공·데미 걷기 6종 35° 아틀라스 교체(0.74 MiB, `dist 7.42 MB / 10 MB`). `docs/art/art-bible.md`·`ADR-0007` 통합 및 구 문서 `archive/` 보관. G1-light 심리 검수 PASS, 클라이언트 263/263·Go 테스트·`check-scoring`·에셋 검사 통과(G6 `e2e-play.mjs`는 포트 8080 점유 중인 기존 `abraxas-lan` 서버로 미실행). 증거 `docs/reviews/2026-12-06-graphics-pilot/`, `docs/reviews/2026-12-06-graphics-rollout/`.

- [x] 이동·깜박임 수정과 8방향 엔진 (2026-12-06 밤, `1ca6352`·`0611c7c`): 8방향 A*·코너 컷 방지·경로 직선화·남은 `dt` 이월로 자동 이동 지그재그 제거(`autowalk.ts`), 데미 추적 히스테리시스(0.36~0.50u), 데스크톱 식생·원경 마진 확대로 팝인 해소, `SpriteFigure` 보폭 위상 점프 수정과 5열 8방향(`cols?: 3 | 5`) 아틀라스 지원. 캐릭터 컨셉 `design/character-lineup-v1/` 보관(`a370098`).
- [x] Phase 0 기반 정리 (2026-12-07, `chore/repo-hygiene-and-policy`): 결정 4건 기록, 초대권 경제·카카오톡 SDK 공유 폐기를 정책·보안·출시 계획에 반영, 구 캐릭터 GLB 14종·`prelude-v3.mp4` 참조 영상 제거(액터 충돌 반경은 `manifest.json`에 유지, 경로는 스프라이트), `village.ts`의 GLB 인물 경로·`spring-bones`·`twilight-rim` 제거, `check-abraxas-assets.mjs`가 스프라이트 합계 1.6 MB 단언.

## 진행 중 (T030~T033, [작업 지시](../tasks/T030-asset-refinement.md))

- [ ] T030 15체 5열 8방향 아틀라스(Neon 추가 원화 18장) + 데미 측면 비가림 정지 (`art/cards-8dir`)
- [ ] T031 성소 수목·암석·화단·별꽃 GLB + 별빛 새·나비 + 계층 군집 (`art/sanctum-flora-fauna`)
- [ ] T032 전각 5채·무대·기억의 문·다리 + 길 앞마당·원경 마감 (`art/sanctum-architecture-world`)
- [ ] T033 비측정 성소 어휘·미니게임 여백·조작·발걸음 (`feat/gameplay-and-sanctum-copy`)

## 다음 할 일 (M1 · 실기기 · 사람 확인)
- [x] 오프닝 영상을 흰 강아지 데미·그림 카드 별아이·황혼→성야 색 흐름으로 다시 렌더(`prelude-v5.mp4`, 2026-12-05, `art/prelude-v5`). 마지막 성소 샷(19.8~24초)은 T028-A 소품 GLB로 다시 렌더(`art/prelude-v5-sanctum`). 사람 인상 확인 대기.
- [ ] T028-A 성소 소품 12종(`art/astral-props`) 사람 인상 확인. 전후 화면 `docs/reviews/2026-12-05-astral-props/`. 살펴보기 문구는 새 형태에 맞춰 고침(벤치·접시·화분·태엽 아치).
- [ ] T028 영역 B 심부름 공예 소품 28종·미니게임 판 초안(`art/astral-errands`) 사람 확인. 캡처 `docs/reviews/2026-12-05-astral-errands/`. 문구 속 옛 마을 낱말은 2026-12-07 결정으로 T033에서 성소 어휘로 다듬는다.

- [ ] 실기기(iPhone Safari·Chrome, 중급 Android Chrome, 카카오톡 인앱)에서 `prelude-v5.mp4` 재생·건너뛰기, 60초×3회 FPS·p95, 30분 회차 발열·메모리, 합성 사운드 음량·음색 확인.
- [ ] 실제 사람 5인 플레이테스트(첫 60초 진입감, 세 거울 결과 카드 강약·공유 의향, 제2거울 상보 원형 이해도).
- [ ] Firebase 에뮬레이터 E2E(`--emulators`) 재검증 및 스테이징 배포 시 `firebase.json` 캐시 헤더·`ABRAXAS_SITE_URL` OG 크롤러 확인.
- [x] ~~초대권 경제 서버·UI, 카카오톡 공유 연동~~: 2026-12-07 전면 폐기. 재플레이 자유, 공유는 Web Share·링크 복사·이미지 저장.

## 열린 질문 (사람 결정 대기)

- **영상 속 데미(2026-12-05)**: 게임 다음 순서. 털을 입힌 새 데미가 `art/prelude-demi-fur` 브랜치에 있다. 2026-11-05 "털 덩어리는 징그럽다" 결정과 어긋나는지 사람이 본 뒤 PR로 올린다.

- **결과 카드·신수 동물(2026-12-05 G1 6.2)**: 결과 카드 문장·타이포 강약과 같은 원형 안내·공유 이미지 제1거울만은 반영함(되돌리기 쉬움). 남은 결정: 신수 동물(솔라 사슴·포무 양·토르스 거북·셀렌 여우)과 원형 문장 동물의 겹침 처리, 원형 이름 속 동물 서열·'여우' 같은 문화적 함의, 제2거울 문장을 늘 좌우 반전할지, 공유 이미지에 공명 신수 이름만이라도 둘지.
- **캐릭터·OG 인상([통합 게이트 2.2절](../reviews/2026-12-02-cosmic-overhaul-gate.md))**: 주인공 후드 고리(왕관 인상)·뒷모습 실루엣, 문지기령과 주인공의 닮음, 서고·모루 정령의 바닥 명도 대비, `og.jpg`에 알·주인공 배치 여부.
- **구조·박자**: 포무 에피소드의 가게 운영 구조·배달 사슬을 성소 의식 구조로 더 바꿀지(문항 문구 변경 승인 필요), 첫 선택 60초 기준점(시작 버튼 vs 영상 종료 직후) 명시 여부, 반응 형식(공감 대 물음)이 신수 극을 드러내는 구조 관찰.
- **정리 후보**: `740×360`·`20px` 셀렌 서가 안내 `<p>` 내부 스크롤(QA-001)은 T033에서 고친다.
