# T028 황혼~성야 몽환 성소 완성 (Astral Climax)

- 지시: 2026-12-05 사람 목표(`/goal`). 원문 요지: `characters-v2` 도자기·별빛 인물과 각진 3D 부유 성소를 챕터 조명·움직임으로 한 화면처럼 묶고, 남은 마을 소품·미니게임 판을 성소 공예로 바꾸고, Astral Slate UI와 별자리 이펙트를 다듬고, `prelude-v4`·`og.jpg`·세 거울 결말·16 원형 문장·1080×1350 공유 카드를 절정으로 만든다. 실제 `740×360`·`844×390`에서, 게임 10 MB·영상 13 MB 안에서, 측정 중립을 지키며 증명한다.
- 기반 브랜치: `overhaul/astral-climax` (← `feat/character-sprites`, PR #164 포함).
- 정본: `docs/design/cosmic-overhaul-canon.md`, `docs/art/design-system.md`, `docs/art/immersion-policy.md`, `assets/source/concepts/characters-v2/README.md`, `.agents/rules/game-design-policy.md`, `.agents/rules/design-policy.md`.

## 모든 영역 공통 규칙

1. 측정 중립: 선택지·문항 문구, 가중치, 문항 수, 판정 로직(`client/src/core/scoring`, `server/internal/scoring`, `content/scoring`)은 바꾸지 않는다. 연출은 챕터에만 반응하고 선택·답·화자에 반응하지 않는다. 선택지 버튼은 모두 같은 폭·색·크기다.
2. 16 원형은 같은 정성·같은 화려함으로 만든다. 어떤 원형도 더 귀하거나 더 어두워 보이면 안 된다.
3. 플레이어에게 보이는 글에 축 코드(A~E, O/I 등), 수치, 'MBTI'를 넣지 않는다.
4. 인간 피부·머리카락·성별 단서·빵·인간식 고백·하트는 쓰지 않는다(정본 폐기 목록).
5. 예산: `npm --prefix client run build && npm --prefix client run check:size` — 게임 10 MB, `dist/cinematics` 13 MB.
6. 증명: 실제 `740×360`, `844×390` 뷰포트 스크린샷(Browser 패널 `resize_window`), `npm --prefix client run typecheck && npm --prefix client test`.
7. 새 npm·Go 의존성은 추가하지 않는다.

## 작업 영역

| 영역 | 브랜치 | 범위 | 주 파일 |
| --- | --- | --- | --- |
| A 성소 환경 소품 | `art/astral-props` | 통나무·통·빵 상자·책 더미·벤치·울타리·도구 걸이·우물·표지판·가로등·버섯 등 마을 소품을 성소 공예(별돌 제단, 성좌 등롱, 수정 화분, 별모래 석주 등)로 교체. 파일 이름·배치 좌표·충돌은 유지 | `assets/source/environment/*.py`, `client/public/assets/abraxas/environment/*.glb` |
| B 심부름 공예·미니게임 판 | `art/astral-errands` | `prop-moka-*`(빵·틀·접시)·`prop-or-*`·`prop-lumi-*`·`prop-echo-*` 소품과 미니게임 DOM 판(`minigames.css`·`moka-errand.css`·`residents-errands.css`)을 성소 의식 공예로. 문항 문구·ID 불변 | 위 GLB, `client/src/ui/*errand*`, `client/src/ui/minigames.*` |
| C 챕터 조명·캐릭터 움직임 | `feat/astral-light-motion` | 챕터별 조명이 그림 카드 인물에도 닿게(가장자리 빛, 색 온도, 바닥 반사), 숨쉬기·걸음 튐·방향 전환·대화 시 기울임 같은 표현 동작 | `client/src/scenes/light-rig.ts`, `sprite-figure.ts`, `village.ts` 조명·인물 부분 |
| D Astral Slate UI·별자리 VFX | `feat/astral-ui-vfx` | 타이틀·대사창·선택지·HUD 석판의 비스듬한 깎임·턱·별빛 결, 탭 고리·진행 표식·기억 조각의 별자리 이펙트 | `client/src/style.css`, `hud.css`, `tap-ring.ts`, `dream-effects.ts`, `juice.ts` |
| E 결말·문장·공유 카드·OG | `feat/astral-finale` | 세 거울 결말 화면 연출, 16 원형 문장(코드 생성 SVG, 동등 품질), 1080×1350 공유 카드, `og.jpg` | `client/src/ui/game.ts` 결과 부분, `share-card.ts`, 새 `emblems.ts`, `client/public/og.jpg` |
| F 오프닝 영상 | `art/prelude-v5` | 흰 강아지 데미로 오프닝 재렌더, 13 MB 이하 | `assets/source/cinematics/`, `client/public/cinematics/` |

영역 간 파일이 겹치면(특히 `village.ts`, `style.css`, `game.ts`) 자기 범위 블록만 고친다. 병합은 메인 세션이 한다.
