# T030~T033 에셋 정교화·기반 정리·매끄러운 게임플레이

- 작성: 2026-12-07, 메인 세션(Claude)
- 원본 계획: [T030-asset-milestone-plan.md](T030-asset-milestone-plan.md) (Antigravity 인계본 사본, 사람이 2절 결정 4건 승인)
- 결정 기록: `docs/memory/decisions.md` "2026-12-07 에셋 정교화·기반 정리 결정"

## 사람 지시 (원문)

> ~/.gemini/antigravity-cli/brain/213b9f38-4b9b-456e-bfe9-5de043ef35f5/asset-and-milestone-plan.md) 문서 읽고 작업 진행해줘.
>
> \* 이미지 생성과 에셋 작업 관련해서는 agy의 Neon 을 사용하도록 해.

모든 하위 에이전트 지시문은 이 원문과 원본 계획을 가리킨다. 이미지 생성과 에셋 제작(그림 카드 원화, Blender GLB 생성기 조형)은 agy CLI `gemini-4-neon-high`가 맡고, Claude는 지휘·코드 연결·검수·병합을 맡는다. 이미지 생성 에이전트는 한 번에 하나만 돌린다.

## 묶음

| ID | 브랜치 · worktree | 목표 | 소유 파일 | 합격 기준 |
| --- | --- | --- | --- | --- |
| Phase 0 | `chore/repo-hygiene-and-policy` (메인 checkout) | 결정 4건 문서화, 초대권·카카오 폐기 반영, 구 캐릭터 GLB·참조 영상 제거, 병합 끝난 worktree 정리, E2E 4종 후 `origin/main` 푸시 | 정책·메모리 문서, `content/assets/manifest.json`, `client/scripts/check-abraxas-assets.mjs`, `client/src/scenes/village.ts` | 클라이언트·서버 필수 검사, 에셋 검사, E2E 4종 통과 |
| T030 | `art/cards-8dir` (`.claude/worktrees/art-cards-8dir`) | 15체 5열 8방향 아틀라스(추가 원화 18장, Neon), `sola` 체감 키·컷아웃 파편 보정, 스프라이트 1.6 MB 단언, `SPRITES` `cols: 5` 연결, 데미 측면 비가림 정지 | `assets/source/concepts/characters-v3/`, `client/public/assets/abraxas/sprites/`, `client/src/scenes/sprite-figure.ts`, `client/src/scenes/demi.ts` | 파란 바탕 검수 시트, 740×360·844×390 캡처, 스프라이트 ≤ 1.6 MB, `demi.test.ts` |
| T031 | `art/sanctum-flora-fauna` | 성소 수목 4종·관목·화단·수생·암석·별꽃 GLB 재조형(Neon 생성기 작성), 별빛 새·나비 팔레트, 방사형 계층 군집 | `assets/source/environment/build_environment.py`(식생·암석 함수), `build_flowers.py`, `client/public/assets/abraxas/environment/`(해당 키), `client/src/scenes/nature-fauna.ts`, `nature-flora.ts` | 에셋 키·원점·충돌 반경·Draco 계약 유지, 예산 안, 전후 캡처 |
| T032 | `art/sanctum-architecture-world` | 전각 5채·무대·기억의 문·다리 조형 업그레이드(Neon 생성기 작성), 길 앞마당 패드·원경·수면 마감 | `build_environment.py`(건축 함수), 해당 GLB, `path-field.ts`, `nature-biome.ts`, `nature-backdrop.ts`, `nature-water.ts` | `bounds`·`collision` 유지, 1,800~2,800 tri(최대 4,000), 전후 캡처 |
| T033 | `feat/gameplay-and-sanctum-copy` | 비측정 성소 어휘 한·영 정합화, 미니게임 버튼명 통일·740×360 큰 글자 여백(QA-001), 탭↔드래그 전환·히트박스, 지면별 발걸음 | `content/i18n/`, `client/src/ui/`, `client/src/ui/sfx.ts` | `check-dialogue`·`check-visible-names`·`check:scoring`, G1-light, E2E 4종 |

T031과 T032는 같은 생성기 파일의 서로 다른 함수만 고치고 부분 빌드(`ABRAXAS_ENV_TARGETS`)만 돌린다. `environment_kit.blend`와 `asset-metadata.json` 요약은 통합 때 전체 빌드로 한 번 다시 만든다.

## 게이트

- G2: 740×360·844×390 전후 캡처(앱 창 전면, `node scripts/dev-play.mjs`).
- G3: 스프라이트 ≤ 1.6 MB, `dist ≤ 10 MB`, 영상 ≤ 13 MB.
- G1-light: 선택지·화자에 따라 조명·카드·소리가 달라지지 않음. T033 문구는 `psychologist` 사전 검토.
- G6: `e2e-play.mjs` 4종(`ko a-auto`, `en a-auto`, `ko resume`, `ko b-manual`)은 포트 5173·8080이 빈 상태에서 단독 실행.
- 사람 체크포인트(계획 5.1 Step 3): 파일럿 화면(5열 주인공·데미 측면 정지 + 새 수목·별빛 새 + 새 전각) 캡처를 `docs/reviews/2026-12-07-asset-pilot/`에 남긴다.
