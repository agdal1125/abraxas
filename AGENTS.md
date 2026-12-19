# Abraxas 작업 지침

마을에서 30분간 내린 선택으로 16가지 유형 중 나를 찾는 모바일 웹 연애 어드벤처다. [구성](docs/adr/0001-tech-stack.md)은 TypeScript·Three.js, Go API, Cloud Run과 Firebase다.

## 시작

1. `git status -sb`와 [현재 작업](docs/memory/status.md)을 확인한다. [결정](docs/memory/decisions.md)과 [교훈](docs/memory/lessons.md)은 관련 항목만 찾는다.
2. [측정 정책](.agents/rules/game-design-policy.md)을 [기획서](docs/gdd/README.md)보다 먼저 읽는다. 큰 변경은 구현 전에 목표·범위·검증 계획을 보여주고 승인받는다. 같은 범위는 다시 묻지 않는다.
3. **현재 메인 세션**이 작업을 나누고 결과를 직접 검증한다. [역할과 파일 담당](.agents/rules/delegation.md)을 정한 뒤 서로 다른 파일만 병렬로 작업한다.

## 공통 규칙

- 문항·측정 수치·유형 이름, 비밀값·Firestore 규칙, 외부 서비스 연결, 데이터 삭제, 결제, 배포는 사람이 승인한다. 로컬 변경 승인은 배포에 적용되지 않는다.
- 대사·화면·공유물에 내부 축·유형 코드, 성향·호감도 숫자, ‘MBTI’를 노출하지 않는다. 첫 거울만 공유하며 실제 선택 문장은 제외한다.
- 서버가 입력을 검증하고 결과를 판정·저장한다. 비밀값은 Secret Manager와 Git에서 제외한 `.env.local`에만 둔다. 코드·문서·로그에 남기지 않는다.
- 대화·문서·커밋 본문은 한국어, 식별자·주석은 영어로 쓴다. [공용 스크립트](.agents/rules/cross-platform.md)는 셸 전용 문법 없이 Node(`scripts/*.mjs`)로 쓴다. 새 의존성은 PR에 이유를 적는다.

## 작업별 기준

| 작업 | 먼저 볼 것 |
| --- | --- |
| 클라이언트 | [Three.js](.agents/rules/frontend-phaser.md)와 [렌더링 결정](docs/adr/0005-threejs-rendering.md). 모르는 API는 설치된 타입과 공식 문서를 대조한다. Phaser 스킬은 쓰지 않는다. |
| 서버·저장 | [Go](.agents/rules/backend-go.md) 표준 라이브러리를 먼저 검토하고 [보안 규칙](.agents/rules/security.md)을 지킨다. |
| 대사·측정·연출 | 변경 전에 [심리 검토](.agents/skills/psych-review/SKILL.md)를 받고 한영을 함께 확인한다. |
| 그림·화면 | [아트 기준](docs/art/art-bible.md)과 [화면 규격](docs/art/design-system.md)을 따른다. 새 그림은 [제작·선정 절차](.agents/rules/delegation.md#그림)에 따라 적용한다. |
| 출시 | [로드맵](docs/roadmap/release-plan.md)과 [출시 검사](.agents/skills/release-gate/SKILL.md)를 대조한다. |

## 마무리

계산 규칙·신뢰 경계·실제 회귀에 집중한다. 완료 전 메인이 [해당 검수](.agents/rules/delegation.md#게이트)와 아래 검사를 수행한다.

- 루트에서 `npm run check:scoring`
- `client/`에서 `npm run typecheck`, `npm test`
- `server/`에서 `go vet ./...`, `go test ./...`, `govulncheck ./...`

[기록 절차](.agents/rules/memory-protocol.md)에 따라 `docs/memory/`와 `docs/devlog/`를 갱신한다. 통과·실패·미실행·미측정을 구분해 보고한다.
