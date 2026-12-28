---
trigger: model_decision
description: "작업을 나누거나 담당 파일, 검수, 병합 범위를 정할 때 읽는다."
---

# 작업 분담과 검수

**현재 메인 세션이 계획·배정·통합·최종 검증을 책임진다.** 과거 도구별 분담과 한시 예외는 [결정 이력](../../docs/memory/decisions.md)에 남긴다.

## 진행 순서

1. 메인이 `docs/tasks/T0xx`에 목표·담당 파일·합격 기준을 정리한다. [공통 지침](../../AGENTS.md)의 사전 승인과 아래 게이트를 먼저 확인한다.
2. 메인이 직접 구현하거나 역할에 맞게 맡긴다. 목적별로 브랜치와 PR을 나누고 `.claude/worktrees/` 아래에 worktree를 만든다. 파일이 겹치지 않을 때만 병렬로 진행한다.
3. 기능 변경은 자체 검사 뒤 QA와 비평가가 독립적으로 확인한다. 같은 결함은 한 번만 기록하고 수정판에서 재현 절차를 반복한다.
4. 메인이 diff와 실행 결과를 직접 확인하고 통합 후보에서 [공통 검사](../../AGENTS.md#마무리)를 다시 돌린다. [출시 검사](../skills/release-gate/SKILL.md)에 따라 증거·실패 원인·미측정 항목·남은 결정을 보고한다.
5. 승인된 범위에서만 통합한다. 원격 PR과 병합을 맡았다면 메인이 CI 통과를 확인한 뒤 병합한다. [진행 기록](memory-protocol.md)은 충돌을 줄이기 위해 통합 직후 메인이 한 번 갱신한다.

## 담당

역할별 링크에 소유 경로와 스킬이 있다. 작업 지시서에서 담당 파일을 확정한다.

| 역할 | 맡는 일 |
| --- | --- |
| [game-designer](../../.claude/agents/game-designer.md) | 흐름, 시나리오, 심부름 설계 |
| [game-engineer](../../.claude/agents/game-engineer.md) | Three.js·클라이언트, Go 서버, 스크립트, 성능 |
| [graphic-designer](../../.claude/agents/graphic-designer.md) | 모델, 그림, 애니메이션, 소리 방향과 게임 화면 검수 |
| [ux-designer](../../.claude/agents/ux-designer.md) | 조작, 접근성, 한영 화면 문구 검수 |
| agy Neon (`gemini-4-neon-high`) | 게임의 한영 UX 문구와 엔딩 대사 집필·수정. 매 작업은 독립 단일 턴으로 진행하고 측정 문항은 승인 범위를 지킨다. |
| [psychologist](../../.claude/agents/psychologist.md) | 측정·반응·결과 사전 자문 |
| [qa-engineer](../../.claude/agents/qa-engineer.md) | 결함 재현, 회귀·신뢰 경계·저장 시험 |
| [critic-reviewer](../../.claude/agents/critic-reviewer.md) | 소스와 이전 지적을 보지 않고 플레이한 구간만 비평 |

다음 파일은 지시서에서 작성자를 한 명씩 지정한다. 다른 작업자가 수정하려면 먼저 인계한다.

- `client/src/ui/game.ts`, `client/src/scenes/village.ts`
- `content/world/village.json`, `content/assets/manifest.json`

## 그림

- [아트 절차](../skills/art-asset/SKILL.md)에 따라 단순 아이콘은 SVG로 만든다. agy CLI의 이미지 생성은 Nano Banana 3을 쓴다. Google Flow와 사용자가 요청한 Gemini Web은 그림 생성·편집에만 쓴다.
- 한 번에 한 담당자만 순차 생성한다. agy 사용 전후에 `agy usage`를 확인한다. 원본 옆에 도구·모델·프롬프트·출처를 기록하고, 메인이 게임 크기로 검토한 뒤 사람이 고른 안만 등록·적용한다.
- Windows에서 Blender는 `"C:/Program Files/Blender Foundation/Blender 5.2/blender.exe" -b --python-exit-code 1 -P <고정 스크립트>`로 실행한다. PowerShell로 한글 파일을 쓸 때는 UTF-8을 지정한다.

## 게이트

| 적용할 때 | 담당과 통과 기준 |
| --- | --- |
| G1 측정 · 대사, 선택, 반응, 결과, 연출과 소리 | 변경 전 심리 자문. 정답 암시·평가성 반응·금지 노출이 없고 채점·골든 검사가 통과해야 한다. |
| G2 아트 · 렌더·애셋 | 아트 담당이 740×360·844×390 실제 화면을 비교하고 사람이 인상을 확인한다. |
| G3 성능 · 렌더·애셋·로딩·번들 | 개발 담당이 배포용 빌드와 `check:size`를 확인한다. 실기기 임시 목표는 평균 30 FPS 이상, 프레임 간격 p95 50ms 이하다. |
| G4 비평 · 플레이 흐름 | 새 비평가의 구간 플레이에서 앞선 문제의 재발과 새 치명 문제가 없어야 한다. 마일스톤은 5개 페르소나의 전 구간 비평과 실제 첫 플레이 5인의 결과를 확인한다. |
| G5 사람 · [승인 대상](../../AGENTS.md#공통-규칙)과 법적 판단 | 사람이 결정한 범위를 기록한다. 배포는 별도로 승인받는다. |
| G6 기능 · 흐름·서버·저장·UI·입력·버그 수정 | QA 담당이 [기능 검사](../skills/qa-check/SKILL.md)와 E2E, 수정 회귀를 확인한다. 미해결 S1·S2가 없어야 한다. |

렌더·입력은 대상 기기에서 확인한다. 다른 환경의 측정값은 구분한다. 재미는 사람의 플레이로 판단하고 전문 자문이 필요한 사안은 따로 적는다.
