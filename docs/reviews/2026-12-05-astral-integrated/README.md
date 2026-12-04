# T028 통합 빌드 증거 (2026-12-05)

`overhaul/astral-climax` 통합 빌드(영역 A~F, #166~#176)를 실제 `740×360`·`844×390` 뷰포트에서 확인한 기록이다.

## 화면

| 파일 | 내용 |
| --- | --- |
| `740x360-title.png`, `844x390-title.png` | 타이틀(석판 UI, 별 장식, 성소 소품) |
| `740x360-field.png` | 영상 뒤 첫 글 카드 |
| `play-740x360/`, `play-844x390/` | 같은 전체 플레이에서 뽑은 장면: 필드, 선택지, 미니게임 판 4종, 축제, 기억의 문, 고백, 결말 |
| `result-ko/`, `result-en/` | 세 거울 결과 카드 3장 × 두 뷰포트, 등장 순간(60·260·520 ms)과 움직임 줄이기. `*-report.json`에 글 넘침 0, 버튼 보임 기록 |
| `share-cards-16-ko.jpg` | 1080×1350 공유 카드 16 원형 축소본. 모두 같은 틀·메달·글 배치 |

영상 키프레임은 `docs/reviews/2026-12-05-prelude-v5/`에 있다.

## 자동 검사

- `npm --prefix client run typecheck`, `npm --prefix client test`: 52 파일, 257 테스트 통과
- `check:size`: 게임 7.64 MB / 10 MB, 영상 8.00 MB / 13 MB
- E2E (F 영상 병합 뒤 다시 돌림): `ko a-auto`, `en a-auto`, `ko resume`, `ko b-manual` 모두 답 42·오류 0·비정상 응답 0. `ko resume`은 740×360·844×390·960×540·1280×720 × 글자 크기 2종 32개 뷰포트 측정에서 실패 0. 740×360 전체 플레이(`ko a-auto`)도 답 42·오류 0·비정상 0.
- 서버: `gofmt -l` 빈 출력, `go vet ./...`, `go test ./...` 통과. `npm audit --omit=dev --audit-level=high` 0건(#176).

## 측정 중립

- 문항 문구·가중치·문항 수·판정 로직 변경 없음(`check-scoring`, `check-dialogue`, `check-visible-names` 통과).
- 연출은 챕터에만 반응한다. 선택지가 떠 있는 동안 화자 카드 박동을 멈추고, 선택지 버튼은 모두 같은 폭·색·크기다.
- 16 원형 문장과 공유 카드는 같은 틀·색·밝은 별 3개·선 11~14개다.

## 측정하지 못한 것과 사람 결정

- 실기기(iPhone Safari·Chrome, 중급 Android, 카카오톡 인앱) 영상 재생, 프레임, 발열은 재지 않았다. 헤드리스 SwiftShader 캡처는 화면 배치 증거이지 실기기 성능 증거가 아니다.
- `og.jpg` 승인, 오프닝 인상(데미 표면, 9.4초 섬광, 셀렌 미등장, 18.6초 가장자리), G1 6.2 결정 4건, 심부름 문구 낱말은 `docs/memory/status.md`의 사람 결정 목록에 있다.
