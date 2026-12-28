# T041 · 더 정교한 인물과 마을, 다시 찍은 초상화

2026-12-22 · 기준 `76f72b0` · 개발 중 시안

> 12월 28일 두 작업의 원본을 `main` 이력에 합쳤다. [인물·마을 중간본](https://github.com/agdal1125/abraxas/tree/7d350939f3d590bc475c14629a26fc2c379f79f7)과 [환경 중간본](https://github.com/agdal1125/abraxas/tree/bc6aa31448453ff661a1e9b762ab8c7c580c1d00)은 검증 전이다. 게임에는 이후에 만든 [입체 인물](T053-clean-sculpt-cast.md)과 [현재 조형](../art/asset-registry.md)을 유지한다. 아래 항목은 당시의 제작 계획이다.

[인물 1](../reviews/2026-12-22-refine/characters-1.webp) · [인물 2](../reviews/2026-12-22-refine/characters-2.webp) · [인물 3](../reviews/2026-12-22-refine/characters-3.webp) · [얼굴](../reviews/2026-12-22-refine/faces.webp) · [초상화](../reviews/2026-12-22-refine/portraits.webp) · [마을 1](../reviews/2026-12-22-refine/village-1.webp) · [마을 2](../reviews/2026-12-22-refine/village-2.webp) · [마을 3](../reviews/2026-12-22-refine/village-3.webp)

## 목표

사용자 요청은 네 가지다. 게임 속 3D 에셋을 더 정교하게 만들고, 인물·NPC·주인공은 각각 삼각형 10,000개까지 쓴다. 식생과 집 등 나머지는 제한 없이 만든다. 에셋을 다시 생성하고 대화 초상화도 다시 손본다.

- 인물의 정체성, 원화의 색과 소품, 비인간 비율, 마을 카메라 각도를 지킨다. 별의 아이는 [첫 기획](../../design/character-lineup-v1/site/img/player.jpg)의 단순한 모습을 유지하고 얼굴과 가슴 사이에 장식을 더하지 않는다.
- 늘어난 면은 윤곽과 실제 형태에 쓴다. 털·깃털·비늘·잎맥·나무껍질·벽돌처럼 원화에 있는 구조를 빚는다. 장식을 새로 띄우지 않는다.
- 성향 수치·문항·대사·저장·이동 경로·충돌은 바꾸지 않는다. 배포하지 않는다.

## 담당

| 범위 | 파일 | 담당 |
| --- | --- | --- |
| 인물 15명·초상화 14장·문서·통합 | `client/src/scenes/turn-*`, `client/scripts/render-portraits.mjs`, `docs/` | 메인 세션 |
| 건물·나무·바위·소품 GLB | `assets/source/environment/`, `client/public/assets/abraxas/environment/` | 환경 작업자 |
| 풀·꽃·덤불·배경·성소 | `client/src/scenes/nature*`, `sanctuary*`, `light-flower.ts` | 식생 작업자 |

## 확인

1. 740×360과 844×390에서 `76f72b0`와 같은 카메라·조명으로 마을 전후를 비교한다. 인물은 앞·사선·뒤와 걷고 앉은 자세를 본다.
2. 초상화는 64·88px 석판과 실제 대화·선택 화면에서 한국어와 영어로 본다. 측정 중 답을 암시하는 표정과 빛의 변화가 없어야 한다.
3. 그리기 횟수·삼각형·프레임 간격·메인 스레드 시간·배포 용량을 같은 PC에서 잰다. 휴대전화 측정과 구분한다.
4. 인물·에셋·이동 가능 구역·타입·테스트·빌드·용량·채점 검사와 처음부터 끝까지의 진행을 확인한다.
