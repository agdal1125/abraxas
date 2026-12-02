# Abraxas 우주 성소 전면 개편 G6 기능 QA 보고서

- **대상:** `overhaul/cosmic-sanctum` 브랜치 / 2026-12-02
- **범위:**
  - **포함:** 흐름·에피소드·심부름·퍼즐 / `server/`, 명령 API, 저장(로컬 Go API 기준) / UI, HUD, 대사창, 결과·공유 화면 / 렌더, 카메라, 이동, 충돌 / 대사·문구
  - **제외:** 버그 수정 PR(단일 버그 수정 PR이 아닌 전면 개편 마일스톤 QA이므로 해당 없음)
- **시험 환경:** Windows 헤드리스 Chrome(CDP) + 로컬 Go API + Vite 개발 서버 (`scripts/e2e-play.mjs`, 가짜 인증 로컬 모드)
- **판정 요약:** **S1·S2·S3 결함 0건.** 자동 검사, E2E 4개 시나리오(`ko` 3종 + `en` 1종), 12개 중간 새로고침 재개 지점, 32개 뷰포트×글꼴 조합 모두 통과. 경미한 UI 관찰 사항 1건(S4)과 미실행 범위(에뮬레이터·실기기·오디오)를 아래에 분리 기록한다.

---

## 1. 자동 검사 (단위·통합·계약·빌드)

사전 실행으로 통과 확인된 검증 항목이다.

| 영역 | 명령 | 결과 | 근거 요약 |
| --- | --- | --- | --- |
| 클라이언트 타입 | `npm --prefix client run typecheck` | 통과 | 0 errors |
| 클라이언트 단위 테스트 | `npm --prefix client test` | 통과 | 46 files, 254 tests passed |
| 클라이언트 빌드·용량 | `npm --prefix client run build` & `check:size` | 통과 | `dist 6.76 MB / 10.00 MB`, `cinematics 7.36 MB / 13.00 MB` |
| 성향 채점 계약 | `npm run check:scoring` | 통과 | 38문항 + 타이브레이커 4문항, 치우침 `+0.0` |
| 노출 금지·대사·ink | `check-visible-names.mjs`, `check-moka-ink.mjs`, `check-residents-ink.mjs`, `check-dialogue.mjs` | 통과 | 가시 명칭·ink·대사 검증 통과 |
| 3D 에셋·마을 동선 | `check-abraxas-assets.mjs`, `check-village-reach.mjs` | 통과 | 82 GLBs (`1,058,448 bytes`, errors 0), 마을 도달 10 suites 통과 |
| E2E 하네스 단위 | `node --test scripts/e2e-play.test.mjs` | 통과 | 13/13 passed |
| Go 서버 정적·단위 | `go -C server vet ./...`, `go -C server test -count=1 ./...` | 통과 | `http`, `play`, `scoring`, `store` 전부 ok |
| Go 서버 보안 취약점 | `govulncheck` | 통과 | 호출 취약점 0 |

---

## 2. E2E 시나리오별 결과

모든 시나리오에서 프롤로그 → 허브 → 4개 에피소드(`lumi`, `moka`, `echo`, `or`) 및 막간극(`interlude_1~3`) → 축제(`festival`) → 기억의 문(`gate`) → 고백(`confession`) → 결과(`result`)까지 42문항(38+4) 전구간 완주를 확인했다.

| 시나리오 | 언어·모드 | `reached` | `answersCount` | `steps` | `abnormalResponses` | `errors` | 비고 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `.e2e/overhaul-ko-a` | `ko` / `a-auto` | `true` | 42 | 1853 | 0 | 1 (분류 전) | Chrome 백그라운드 `on_device_model` 서비스 종료 stderr 1건 기록. 이후 warning 분류 보강됨 |
| `.e2e/overhaul-ko-b` | `ko` / `b-manual` | `true` | 42 | 1997 | 0 | 0 (`[]`) | 터치 입력, 수동 미니게임 4종(`data-solve`) 클리어, 선택지 전부 `b`, `crossed` 제3거울 엔딩, exit 0 |
| `.e2e/overhaul-ko-resume` | `ko` / `resume` | `true` | 42 | 1864 | 0 | 0 (`[]`) | 12개 재개 지점, 32개 뷰포트×글꼴, 키보드 Tab 4/4 확인, exit 0 |
| `.e2e/overhaul-en-a` | `en` / `a-auto` | `true` | 42 | 1844 | 0 | 0 (`[]`) | 영어 전구간 도달, 성별 중립 원형명·3거울 영문 결과 카드 확인, exit 0 |

> **참고 (`overhaul-ko-a`의 `errors` 1건):** `Unexpected on_device_model service disconnect; reason: 0` 로그가 `errors`에 1건 기록되었으나 게임·API 오류는 아니며, 이후 실행된 `overhaul-ko-b`·`overhaul-ko-resume`·`overhaul-en-a`에서는 동일 로그가 `warnings`로 분류되어 `errors: []`, exit 0으로 종료되었다.

---

## 3. 중간 새로고침 재개 검증 (`overhaul-ko-resume`)

세 주요 에피소드(`lumi`, `echo`, `or`)의 네 분기 지점(`choice`, `rest`, `puzzle`, `report`)에서 새로고침 후 동일 회차와 진행 단계가 복구되는지 확인했다. 12/12 지점 모두 통과했다.

| NPC | `choice` | `rest` | `puzzle` | `report` |
| --- | --- | --- | --- | --- |
| `lumi` (솔라) | `true` | `true` | `true` | `true` |
| `echo` (셀렌) | `true` | `true` | `true` | `true` |
| `or` (토르스) | `true` | `true` | `true` | `true` |

---

## 4. 뷰포트 × 글꼴 크기 및 키보드 접근성 (`overhaul-ko-resume`)

4개 화면 크기(`844×390`, `740×360`, `960×540`, `1280×720`) × 2개 글자 크기(`17px`, `20px`) × 4개 미니게임 보드(`lumi`, `moka`, `echo`, `or`) 총 **32개 조합**을 측정했다.

| 항목 | 측정 범위 | 결과 |
| --- | --- | --- |
| 보드 실패(`failures`) | 32 조합 전체 | 32/32 `[]` (0건) |
| 최소 버튼 높이(`minButtonHeight`) | 32 조합 전체 | 32/32 `48` (48px 이상 기준 충족) |
| 가로 넘침(`horizontalOverflow`) | 32 조합 전체 | 32/32 `0` |
| 닫기 버튼 가시성(`closeVisible`) | 32 조합 전체 | 32/32 `true` |
| 키보드 `Tab` 포커스 이동 | `lumi`, `moka`, `echo`, `or` | 4/4 `true` |

---

## 5. 입력 방식·이동·포인터 정합성 증거

| 시나리오 | `direct` | `walked` | `pointer` | `mouse` | `touch` | `touchEvidence` (`lumi`/`moka`/`echo`/`or`) | `pointerMismatches` |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `overhaul-ko-a` | 67 | 61 | 4 | 4 | 0 | `0 / 0 / 0 / 0` | `[]` (0건) |
| `overhaul-ko-b` | 68 | 62 | 4 | 0 | 4 | `1 / 1 / 1 / 1` | `[]` (0건) |
| `overhaul-ko-resume` | 76 | 59 | 4 | 4 | 0 | `0 / 0 / 0 / 0` | `[]` (0건) |
| `overhaul-en-a` | 67 | 62 | 4 | 4 | 0 | `0 / 0 / 0 / 0` | `[]` (0건) |

- 4개 시나리오 모두 `pointerEvidence`는 `lumi: 1, moka: 1, echo: 1, or: 1`이며, 클릭/터치 좌표와 목표 객체 간 `pointerMismatches`는 전 시나리오 0건이다.
- `overhaul-ko-b`에서는 터치 입력만으로 수동 미니게임 4종(`data-solve`)을 완료했고, 선택지 전부 `b` 선택 시 자연 공명(`셀렌`)과 고백 대상(`솔라`)이 교차하는 `crossed` 제3거울 엔딩 도달을 확인했다.

---

## 6. 대표 캡처 시각 확인 결과

1. `.e2e/overhaul-ko-a/result-card-0.png` — 제1거울(`나의 우주`): 원형명(`새벽을 여는 유성록`), `처음의 나`, 4개 성향 문장, 가치(`자극 · 자율 · 안전`), 면책 문구("재미로 보는 심리 게임이며 전문 심리검사가 아닙니다."), 우측 버튼 4종(`계속`, `그렇게 본 순간`, `공유하기`, `처음부터 다시`)이 잘림 없이 출력되며 내부 축 코드·수치·'MBTI' 미노출 확인.
2. `.e2e/overhaul-ko-b/result-card-2.png` — 제3거울(`그리는 이상향`): 교차 결말("자연스레 공명하는 별은 셀렌, 마음이 향한 별은 솔라. 교차하는 별빛이 당신의 우주를 넓혀요."), 면책 문구, 우측 버튼 3종(`마지막 장면으로`, `공유하기`, `처음부터 다시`) 정상 배치 확인.
3. `.e2e/overhaul-en-a/result-card-0.png` — 영문 제1거울(`My Cosmos`): 성별 중립 원형명(`Dawn-Breaking Comet Deer`), 영문 가치·면책 문구("This is a psychology game for fun, not a professional assessment.") 및 버튼(`Next`, `The moments behind this`, `Share`, `Play again`) 정상 출력, 한국어 혼입 없음.
4. `.e2e/overhaul-en-a/result-card-1.png`, `.e2e/overhaul-en-a/result-card-2.png` — 영문 제2거울(`Resonant Counterpart`) 및 제3거울(`Desired Ideal`) 카드의 줄바꿈, 수호성 명칭(`Sola`), 버튼 배치가 여백 안에서 정상 표시됨.
5. `.e2e/overhaul-ko-resume/viewport-echo-740x360-20.png` — 아래 경미 관찰 사항 참조.

---

## 7. 발견된 결함 및 경미 관찰 사항

S1~S3 결함은 발견되지 않았으며, 경미한 UI 관찰 사항 1건(S4)만 확인되었다.

### QA-001 `740×360` 소형 가로 화면 + `20px` 큰 글자 설정에서 셀렌 서가 정리 안내문 세로 스크롤 발생 (S4, 재현 1/1)
- **환경:** `overhaul/cosmic-sanctum`, `740×360`, 글자 크기 `20px`, 마우스, `ko`, 로컬 Go API
- **단계:**
  1. 설정에서 글자 크기를 `20px`로 변경하고 뷰포트를 `740×360`으로 맞춘다.
  2. 셀렌(`echo`) 에피소드의 서가 정리 미니게임(`서가 정리 · 1/3`)을 연다.
- **기대:** 안내 문구(`<p>`) 전체가 스크롤 없이 한눈에 보인다.
- **실제:** 보드 외곽 크기(`left: 50, top: 60, right: 690, bottom: 348`), 책 4권 인터랙션 영역, 하단 버튼(`자동으로 마치기`, `잠깐 닫기`, 높이 `48px`), 가로 넘침(`0`), 닫기 버튼 가시성(`closeVisible: true`)은 모두 정상이나, 안내 `<p>` 영역에 세로 스크롤이 생겨 2줄째("맞춰 세워 주세요.") 상단 일부만 보이고 나머지는 스크롤해야 볼 수 있다.
- **증거:** `.e2e/overhaul-ko-resume/viewport-echo-740x360-20.png`, `.e2e/overhaul-ko-resume/run-summary.json`
- **훅 없이 재현:** 예 (플레이 중 해당 해상도·글자 설정에서 재현)
- **비고:** 진행 막힘이나 버튼 가림은 없으므로 병합 차단 사유는 아니며, 소형 가로 화면에서 안내 `<p>`의 최대 높이 또는 줄간격 여유 조정 여부는 선택적 개선 사항이다.

---

## 8. 미실행 범위 (이번 검수 제외)

다음 항목은 이번 Windows 헤드리스 CDP + 로컬 Go API + 가짜 인증 검수 범위에서 실행하지 않았으므로 별도 확인이 필요하다.

| 미실행 항목 | 사유 및 비고 |
| --- | --- |
| Firebase 에뮬레이터 E2E (`--emulators`) | 이번 E2E 4종은 로컬 인메모리 Go API + 가짜 인증 모드로 실행됨. 실제 Firebase Anonymous Auth / Firestore 규칙 / App Check 경계는 에뮬레이터 또는 스테이징에서 별도 검증 필요 |
| 실제 모바일 기기 (iOS Safari, Android Chrome, 카카오톡 인앱) | 헤드리스 Chrome CDP 기준만 확인함. 실기기 터치 감도, 세이프 에어리어, 백그라운드 복귀, 발열·프레임, 공유 시트 동작 미확인 |
| 오디오·사운드 청취 | 헤드리스 환경에서 BGM/효과음 실제 재생 여부 및 음질·볼륨 밸런스 미청취 |
| 수동 탐색 시험·임의 API 변조 호출 | 단위/Go 서버 테스트 외에 실행 중인 `dev-play` 대상의 수동 변조 요청·서버 중단 복구·연타 탐색은 미실행 |

---

## 9. 사람이 정할 것

- `QA-001` (`740×360` + `20px` 설정 시 셀렌 `서가 정리` 안내 `<p>` 세로 스크롤)을 현 상태로 수용할지, 후속 UI 다듬기에서 안내 문구 높이/여백을 손볼지 결정.
- 병합 후 또는 출시 전 단계에서 미실행 범위(Firebase 에뮬레이터 E2E, 실기기 iOS/Android/카카오톡 인앱 플레이테스트, 오디오 청취) 진행 일정 확정.
