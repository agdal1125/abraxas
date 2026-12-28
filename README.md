# Abraxas (가제)

기억을 잃은 별의 아이가 흰 강아지 데미와 함께 경계의 성소를 걷는 모바일 웹 어드벤처. 네 신수와 하루를 보내고 세 거울 앞에서 내가 어떤 사람인지, 누구와 어울리는지, 누구에게 마음이 가는지 돌아본다. 한 회 목표는 약 30분이다.

- [여기서 이어서 시작하기](docs/handoff/2026-12-28.md) · [현재 상태](docs/memory/status.md) · [개발 일지](docs/devlog/2026-12-28.md)
- [24초 오프닝과 장면 비교](docs/reviews/2026-12-27-t063/index.html) · [첫 거울 16종과 저장 카드](docs/reviews/2026-12-27-t061/index.html) · [최종 검수](docs/qa/2026-12-28-t063-prelude.md)
- [플레이 영상과 동작·화면 전후 비교](docs/reviews/2026-12-27-t060/index.html) · [한영 플레이와 기능 검사](docs/qa/2026-12-27-t060-game-polish.md) · [네 신수와 보낸 하루 돌아보기](docs/reviews/2026-12-27-t060/experience.md)
- [게임 설계 정책](.agents/rules/game-design-policy.md) · [기획](docs/gdd/README.md) · [디자인 정책](.agents/rules/design-policy.md) · [디자인 시스템](docs/art/design-system.md) · [아트 바이블](docs/art/art-bible.md)
- 기술 스택 [ADR-0001](docs/adr/0001-tech-stack.md) · 에이전트 도구 [ADR-0002](docs/adr/0002-agent-tooling.md) · 멀티 플랫폼 [ADR-0003](docs/adr/0003-cross-platform.md)
- 에이전트 지침 [AGENTS.md](AGENTS.md)

## 구조

```
client/    Three.js + TypeScript + Vite
server/    Go API (Cloud Run)
content/   ink 대사, 성향 가중치 데이터
docs/      기획, ADR, 공유 메모리, 개발 일지, 아트 가이드
scripts/   저장소 작업 스크립트 (Node, macOS·Windows 공용)
.agents/   에이전트 규칙(rules)과 스킬(skills)
```

## 로컬에서 플레이하기

먼저 `git status -sb`와 `git log -1 --oneline`으로 작업 브랜치를 확인한다. 12월 28일 통합본은 `main`에 있다. [인수인계](docs/handoff/2026-12-28.md)에서 버전이 다른 저장 기록의 처리와 다음 검수 순서를 확인한다.

macOS와 Windows에서 Git, Node.js 22.12 이상과 [Go 1.27 계열](server/go.mod)을 쓴다. [저장소의 Node.js 버전](.nvmrc)을 따를 때는 22 계열 최신 패치를 쓴다. 저장소 루트에서 실행한다.

```sh
npm --prefix client ci
node scripts/dev-play.mjs
```

[로컬 게임](http://127.0.0.1:5173/)과 [개발 API](http://127.0.0.1:8080/healthz)를 확인한다. 포트가 겹치면 `node scripts/dev-play.mjs 5174 8082`처럼 두 포트를 지정한다. 개발 인증과 임시 저장소는 이 컴퓨터에서만 쓴다. Ctrl+C로 서버를 끄면 서버 기록도 사라진다.

## 작업과 검수

1. [현재 상태](docs/memory/status.md)를 읽고 기존 변경을 보존한다. 독립 작업은 브랜치와 worktree를 나눈다. 개발 도구 점검은 `npm run doctor`, 에이전트용 선택 설정은 [도구 결정](docs/adr/0002-agent-tooling.md)을 따른다.
2. [해당 검사](AGENTS.md)와 `npm run check:scoring`을 실행한다. [검사 기록](docs/qa/README.md)에서 브라우저 재현과 실제 기기 측정을 구분한다.
3. [개발 일지](docs/devlog/2026-12-28.md)와 [공유 기록](.agents/rules/memory-protocol.md)을 갱신한다. PR은 한 가지 목적에 맞춰 나누고 병합과 배포 상태를 따로 기록한다.
