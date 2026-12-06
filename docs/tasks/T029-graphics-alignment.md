# T029 그래픽 정합성 정렬 — 카메라 매칭 그림 카드 + 성소 환경·조명 다듬기

- 일자: 2026-12-06
- 기준 커밋: `fix/card-figures-clean` (`2bc044d`)
- 정본·정책: `docs/design/cosmic-overhaul-canon.md`, `.agents/rules/design-policy.md`, `.agents/rules/game-design-policy.md`, `assets/source/concepts/characters-v2/README.md`

## 1. 사람 결정 (2026-12-06 `/grill-me` 확정 — 재논의 금지)

1. **해결 대상 5가지**: ① 그림 카드 인물이 저폴리 배경 위 스티커처럼 붕 뜸, ② 원화 시점과 35° 쿼터뷰 카메라 각도가 어긋나 땅에 서 있는 느낌이 약함, ③ 화면 전체가 뿌연 연보라·저대비이고 인물·환경 조명이 따로 놂, ④ 길·지면의 삼각형 폴리곤 모자이크 왜곡, ⑤ 꽃·돌·풀 등 바닥 장식이 전 화면에 균일하게 깔려 시끄러움.
2. **방향 A**: 그림 카드 방식을 유지하고, 35° 카메라 각도에 맞춰 Neon으로 다시 그린 뒤 빛 방향과 색감을 환경과 통일한다.
3. **환경 셰이딩**: 건물·소품은 각진 저폴리 플랫 셰이딩을 유지한다. 지면과 길만 부드러운 셰이딩·필드 기반 경계로 고친다. 톤 매핑(AgX vs Neutral 비교)을 켜고, 반구광을 약 절반으로 낮추며, 방향광(키 라이트)을 강화하고, 발밑 접촉 음영을 보강한다. SSAO·블룸 등 후처리 패스는 쓰지 않는다.
4. **일관성 방법론 M2 (3D 가이드 + Neon 페인트오버)**: 게임 카메라(내려다봄 35°, 좌우 45° 방위각, 게임 키 라이트 방향)로 렌더한 Blender 단순 클레이 프록시 가이드를 구도·각도·빛 기준으로, `assets/source/concepts/characters-v2/<id>.jpg`를 정체성·질감 기준으로 삼아 `agy` CLI `gemini-4-neon-high`로 다시 그린다.
5. **카드 범위**: 15체 전원. 3방향(정면, 화면 왼쪽을 보는 3/4 측면, 뒷면) + 좌우 반전 유지. 걷기 프레임은 주인공(`player`)과 데미(`demi`)만 유지.
6. **에이전트 역할 분배**: 이미지 생성은 `agy` `gemini-4-neon-high` 전담 에이전트 1명만 순차 실행한다(동시 생성 시 ~8장 뒤 429 한도). 코드·Blender 가이드·환경 셰이딩·문서는 `flash` 하위 에이전트가 워크트리별로 병렬 수행한다. 메인 세션(Opus)이 지휘·캡처 검수·병합을 맡는다.
7. **문서 통합**: 새 `docs/art/art-bible.md` + `docs/adr/0007-painted-cards-camera-matched.md`로 단일 기준을 세우고, `style-guide.md`·`quality-environment.md`·`polyfork-review.md`는 `docs/art/archive/`로 옮긴다. 정책 문서는 경계 규칙과 성경 링크만 남긴다. `lowpoly-art-gate`·`3dviz-abraxas`·`art-asset` 스킬을 갱신한다.
8. **바닥 장식 군집화**: 꽃·돌·풀을 화면당 2~3곳 군집으로 모으고, 길과 캐릭터·소품 주변은 비워 화면 위 작은 소품 수를 약 절반으로 줄인다. 환경 GLB는 고치지 않는다.
9. **사람 검수 체크포인트**: ① 파일럿 1화면(성좌의 마당 `02-hub` 시점, 740×360 + 844×390, 새 조명·톤매핑·지면·장식 + `player`·`demi`·`sola` 새 카드) 전후 비교 승인 뒤, ② 나머지 12체·4챕터 무드 전체 롤아웃 및 최종 캡처 승인 후 PR 병합.
10. **카메라 고정**: 정사영, 내려다봄 35°, 방위각 45°, 주인공 투영 높이 약 70 CSS px. `CAMERA_OFFSET`·`VIEW_TILT`·`CARD_NARROW` 의미는 바꾸지 않는다.

## 2. 브랜치·소유 파일·담당

| 브랜치 | 워크트리 | 담당 | 소유 파일 |
| --- | --- | --- | --- |
| `art/light-ground` (PR-L) | `.claude/worktrees/art-light-ground` | game-engineer (`flash`) | `client/src/scenes/village.ts`, `light-rig.ts`, `light-rig.test.ts`, `figure-light.ts`, `nature-biome.ts`, `nature-flora.ts`, `nature-layer.ts`, `nature-scenery.ts`, `nature-grass.ts`, `blob-shadows.ts`, 새 `path-field.ts` + 테스트 |
| `art/cards-v3` (PR-C) | `.claude/worktrees/art-cards-v3` | graphic-designer (`flash`) + image (`agy` 1명 순차) | `assets/source/concepts/characters-v3/**`, `client/public/assets/abraxas/sprites/*.webp`, `client/src/scenes/sprite-figure.ts` |
| `docs/art-bible` (PR-D) | `.claude/worktrees/docs-art-bible` | docs (`flash`) | `docs/art/art-bible.md`, `docs/adr/0007-painted-cards-camera-matched.md`, `docs/art/archive/**`, `docs/art/{immersion-policy,design-system,asset-registry}.md`, `.agents/rules/design-policy.md`, `.agents/skills/{lowpoly-art-gate,3dviz-abraxas,art-asset}/SKILL.md`, `AGENTS.md` |
| `art/pilot-hub` (통합 검증 전용) | `.claude/worktrees/art-pilot-hub` | 메인 세션 | PR-L + PR-C(파일럿 3체) 병합 후 캡처·검수 |

## 3. 합격 기준

- **조명·색**: 같은 건물의 빛 받는 벽과 그늘 벽의 밝기 차이가 뚜렷함(휘도비 ≥ 1.5). 이끼 위 드리운 그림자가 읽히며, 지붕 흰 영역이 날아가지 않음. 4챕터 무드 모두 색조 정체성을 유지하고 카드 `figure.tint`가 새 노출에 맞음.
- **지면·길**: 길 내부 삼각형 모자이크 및 경계 톱니가 사라지고 부드러운 별모래 그라데이션·별빛 반짝임 유지. `nature-grass.ts`의 길 비배치 및 보행·충돌 불변.
- **장식 밀도**: `nature.ts` 기준 파일럿 화면 내 작은 소품(꽃·돌·잡풀) 표시 수가 기존 대비 약 50%(±10%).
- **카드 정합성**: 35° 내려다본 원근·일관된 좌상단 앞 키 라이트(그림 속 림 라이트 없음)·공통 발밑 기준선·아틀라스 셀 높이 ≤ 384 px·스프라이트 총합 ≤ 1.6 MB·게임 전체 ≤ 10 MB·`CARD_NARROW` 가로 비찌그러짐·경계 깜빡임 방지 테스트 통과.
- **측정 무결성·기능**: 선택지·가중치·문항·대화 UI·진행 표식 색 불변. `npm --prefix client run typecheck && npm --prefix client test && npm --prefix client run check:size && node client/scripts/check-abraxas-assets.mjs` 통과. `740×360`·`844×390` 실제 캡처로 전후 확인.
