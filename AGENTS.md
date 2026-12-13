# Abraxas — 에이전트 작업 지침

이 파일은 Antigravity, Claude Code, 기타 AGENTS.md를 읽는 모든 에이전트가 매 작업마다 읽는다. 짧게 유지한다. 세부 규칙은 `.agents/rules/`에 있고 필요할 때 읽힌다.

## 프로젝트

- 기억을 잃은 주인공이 30분 동안 마을 NPC들과 지내며 선택으로 16유형 중 자신의 성격을 찾는 모바일 웹 심리 테스트형 연애 어드벤처.
- 기획서: `docs/gdd/README.md` (원본은 Claude 문서 "Abraxas 기획서 v2.0").
- 기술 스택: `docs/adr/0001-tech-stack.md`, 렌더링은 `docs/adr/0005-threejs-rendering.md`. Three.js + TypeScript / Go API on Cloud Run / Firebase Hosting·Anonymous Auth·Firestore.
- 출시 계획: `docs/roadmap/release-plan.md`.

## 언제나 지킬 것

1. 사용자와의 대화, 커밋 메시지 본문, 문서는 한국어로 쓴다. 코드 식별자와 주석은 영어.
2. 측정 무결성 규칙(`.agents/rules/game-design-policy.md`)은 기획서보다 먼저 확인한다. 성향 수치·문항 수를 바꾸는 변경은 사람의 승인 없이 하지 않는다.
3. 플레이어에게 보이는 텍스트에 내부 축 이름(A~E, O/I 등 코드), 성향 수치, 호감도 숫자, 'MBTI'라는 단어를 넣지 않는다.
4. 결과 저장은 서버만 판정한다(초대권 경제는 2026-12-07 폐기). 클라이언트 값은 신뢰하지 않는다.
5. 비밀값(API 키, 서비스 계정)을 코드·문서·로그에 쓰지 않는다. Secret Manager와 `.env.local`(git 제외)만 쓴다.
6. 새 외부 의존성(npm, Go 모듈)을 추가할 때는 이유를 PR 설명에 적는다. Go는 표준 라이브러리를 먼저 검토한다.
7. macOS·Windows를 오가며 작업한다. 저장소 스크립트는 Node(`scripts/*.mjs`)로 쓰고 셸 전용 문법을 쓰지 않는다 (`.agents/rules/cross-platform.md`).
8. 작업이 끝나면 `docs/memory/`와 `docs/devlog/`를 갱신한다 (`.agents/rules/memory-protocol.md`).

## 작업 방식

- 역할: 계획·디자인, 코드, 아트, 검수, 병합을 모두 Claude가 한다(2026-11-06 사람 지시). 그림 생성·편집에만 agy(`gemini-4-neon-high`)와 Google Flow를 쓴다(2026-12-05 사람 지시). 2026-12-12 T034에 한해 사람이 켠 agy 세션이 코드로 애셋을 다듬었다(검수·병합은 Claude, 그림 생성은 Nano Banana 3). 2026-12-13부터 three.js와 애셋 작업(렌더·씬·모델·영상·스프라이트·초상화)은 Orca에 열린 Codex 세션(Astra 6.3)에 일임하고, 검증·PR·병합은 Claude가 한다. 절차는 `.agents/rules/delegation.md`.
- 역할별 subagent(`.claude/agents/`): graphic-designer, game-engineer, game-designer, psychologist, critic-reviewer, qa-engineer, ux-designer. 메인 세션이 지휘와 병합을 맡는다.
- 작업마다 브랜치·worktree를 나눠 병렬로 진행하고 각각 PR로 올린다.
- 테스트는 핵심만(계산 규칙, 신뢰 경계, 실제 회귀). 요청 범위 밖 추상화를 만들지 않는다.

- 큰 변경은 구현 전에 계획을 먼저 보여주고 확인받는다.
- 하나의 PR에는 하나의 목적만 담는다.
- 끝났다고 말하기 전에: 클라이언트 `npm run typecheck && npm test`, 서버 `go vet ./... && go test ./... && govulncheck ./...`.
- 모르는 API는 추측하지 않는다. Three.js는 설치된 타입 정의와 공식 문서를 확인한다. 전역에 설치된 Phaser 스킬은 이 프로젝트에 쓰지 않는다.

## 문서 지도

| 무엇을 | 어디에 |
| --- | --- |
| 확정된 결정과 그 이유 | `docs/memory/decisions.md`, `docs/adr/` |
| 현재 진행 상황, 다음 할 일 | `docs/memory/status.md` |
| 겪어본 함정, 우회법 | `docs/memory/lessons.md` |
| 날짜별 작업 기록 | `docs/devlog/YYYY-MM-DD.md` |
| 아트 기준 | `docs/art/art-bible.md`, `docs/art/design-system.md`, `docs/art/immersion-policy.md` (보관 `docs/art/archive/`) |
| 출시 순서, 사람 결정 | `docs/roadmap/release-plan.md` |
| 벤치마크 리서치 | `docs/research/` |
| 심리 자문 기록 | `docs/psych/` |
| 작업 지시서 · 검수 보고서 | `docs/tasks/`, `docs/reviews/` |
| 기능 QA 보고서 · 플레이테스트 양식 · 출시 점검표 | `docs/qa/` |
| 콘텐츠 구조(흐름·NPC·퀘스트) | `docs/gdd/content-structure.md` |
