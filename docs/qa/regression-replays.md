# 결정론적 리플레이·퍼징 회귀 테스트

고친 버그는 브라우저 없이 도는 시뮬레이션으로 다시 재현해 막는다. 같은 입력은 항상 같은 결과를 내므로, 실패하면 시드나 리플레이 파일 하나로 그대로 재현된다.

## 구성

| 층 | 파일 | 하는 일 |
| --- | --- | --- |
| 서버 상태 머신 | `server/internal/play/sim_test.go` | 콘텐츠 파일만 보고 명령을 제안하는 헤드리스 플레이어. 판정은 엔진이 한다 |
| 시드 리플레이 | `replay_test.go` `TestSimulatedPlaysReachTheResultAndReplayIdentically` | 시드 16개로 처음부터 결과까지 플레이(20%는 무작위 잡음 명령). 기록을 다시 돌려 문서가 바이트 단위로 같은지 확인 |
| 버그 리플레이 | `server/internal/play/testdata/replays/*.json` | 고친 버그 하나당 파일 하나. `bug`·`fixed`가 없으면 실패. 단계마다 수락/거절과 스냅숏 필드를 확인 |
| 퍼징 | `FuzzPlayCommands` | 바이트열을 명령 순서로 바꿔 엔진에 넣는다. `go test`는 시드 말뭉치만 돌리고, 오래 돌릴 때는 `go test ./internal/play -run XXX -fuzz FuzzPlayCommands -fuzztime 5m` |
| 네트워크 장애 | `server/internal/http/replay_test.go` | 응답 유실·늦게 도착한 옛 요청·낡은 회차 번호를 시드로 섞어 한 판을 HTTP로 진행. 장애가 없을 때와 최종 상태가 같고 회차 번호는 명령 수와 같아야 한다 |
| 공유 한 판 | `content/quests/fixtures/full-play.json` | 시드 7의 한 판 전체 명령. 서버가 최신인지 확인하고 클라이언트가 같은 명령으로 저장 복구를 재생한다. 콘텐츠가 바뀌면 `ABRAXAS_UPDATE_REPLAY=1 go test ./internal/play -run SharedPlay`로 다시 만든다 |
| 이동 | `client/src/core/world/move.replay.test.ts` | 실제 마을 지도·충돌 영역에서 시드 입력(프레임 끊김 포함)으로 걷기를 재생하고, 출발점에서 네 주역까지 자동 이동이 도착하는지 확인 |
| 저장 복구 | `client/src/net/pending.replay.test.ts` | 공유 한 판의 모든 명령이 대기 기록 저장·복구를 통과하는지 확인 |

## 고친 버그와 테스트 대응

| 버그 | 고친 곳 | 테스트 |
| --- | --- | --- |
| 거절된 명령이 저장 상태를 반쯤 바꿈 | 448b06b | `replays/atomic-rejection.json`, 모든 시뮬레이션 단계의 불변 검사 |
| 모카 완료 뒤 episodeEnd 계약 충돌로 같은 요청 약 3,000회 재전송 | 7649c35 | `replays/episode-end-cleared.json` |
| 심부름 완료를 두 번 받아 보상·이벤트 중복 | 448b06b, 7649c35 | `replays/errand-completes-once.json` |
| 뒤 단계 명령으로 심부름 건너뛰기 | f8b56e0 | `replays/errand-no-skip.json`, 기존 `errand_skip_test.go` |
| 저장된 답을 다른 선택으로 다시 보내 바꾸기 | 448b06b | `replays/choice-locked.json`, 네트워크 장애 리플레이 |
| 축제 동행·타이브레이커·고백이 두 번 일어나거나 결과가 바뀜 | 5b72f28, b464a9b | `replays/ending-once.json` |
| 응답 유실 뒤 재전송이 두 번 적용됨 | 448b06b | `TestTransportFaultReplays` |
| 새 명령 종류가 대기 기록 검증에서 빠져 저장 전에 막힘 | 2026-11-03 교훈 | `pending.replay.test.ts` |
| 자동 이동이 집에 막힘 | 2026-10-31 일지 | `move.replay.test.ts` |
| 빠른 이동이 얇은 울타리를 뚫음 | 2b3eb4c | 기존 `move.test.ts` |
| 숨긴 소품의 충돌 영역이 통로를 막음 | 2026-11-03 교훈 | 기존 `residents-reach.test.ts` |
| 축제 동행 버튼을 두 번 눌러 명령이 두 번 나감, 연출 중 입력으로 문 장면이 두 번 시작 | #115 | 기존 `game.test.ts` |

렌더링·영상·글꼴처럼 화면을 봐야 하는 결함(그림자 범위, 정점 색, 영상 끊김)은 헤드리스 시뮬레이션으로 판정할 수 없어 E2E와 사람 확인에 남긴다.

## 새 버그를 고칠 때

1. 재현하는 명령 순서를 `testdata/replays/<이름>.json`으로 적는다. `bug`에 증상, `fixed`에 커밋을 쓴다.
2. 고치기 전에 실패하는지 확인하고, 고친 뒤 통과시킨다.
3. 시뮬레이션이나 퍼저가 찾은 실패는 시드나 입력 바이트로 그대로 재현되므로, 그 기록을 리플레이 파일로 옮긴다.
