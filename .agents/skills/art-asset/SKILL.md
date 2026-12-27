---
name: art-asset
description: Abraxas 2D 산출물(유형 일러스트, 공유 카드와 OG 이미지, UI 아이콘, 무드 시안)을 만들고 등록한다. 3D 게임 에셋은 3dviz-abraxas를 쓴다.
---

# 2D 원화와 초상화, 공유 이미지

먼저 [docs/art/art-bible.md](../../../docs/art/art-bible.md), [docs/art/design-system.md](../../../docs/art/design-system.md), [docs/design/cosmic-overhaul-canon.md](../../../docs/design/cosmic-overhaul-canon.md), [docs/memory/decisions.md](../../../docs/memory/decisions.md)를 읽는다. 옛 기준(`docs/art/archive/style-guide.md`)은 보관본이며 현행 기준으로 쓰지 않는다.

## 원화와 초상화

- 월드의 배우는 입체 모델이다. 2D 원화는 [인물별 정체성](../../../docs/design/cosmic-overhaul-canon.md#23-캐릭터-외형-기준-2026-12-04)과 얼굴 비율, 소품과 색을 맞추는 기준이다. 기존 카드의 가이드·크로마키와 후처리는 [제작 이력](../../../assets/source/concepts/characters-v3/build_cards.py)을 참고한다.
- [화자 초상화](../../../client/src/ui/speaker-portrait.ts)는 [12월 16일 원본](../../../docs/reviews/2026-12-24-cast/portraits-1216/) 13장과 기존 별의 아이를 쓴다. [모델을 촬영](../../../docs/art/asset-registry.md#화자-초상화-다시-만들기)해 차이가 보이면 입체 조형을 고친다. 인물마다 한 가지 중립 표정이다. 64px와 88px로 줄여 눈·귀·소품 잘림, 빛 방향과 테두리를 본다. 측정 문항에 신수가 없으면 초상화를 숨긴다.
- 게임용 파일, 생성 원본, 출처와 검수 기록은 분리한다. 용량은 [아트 바이블 6절](../../../docs/art/art-bible.md)을 따른다.

## 일반 2D 산출물 순서 (공유 카드 · OG · 아이콘 · 시안)

1. **요청 정리**: 종류(card/ui/fx/mood), 쓰는 곳, 크기, 투명 배경 여부, 변형 수.
2. **제작 방식 고르기**: 게임 속 인물과 세계가 나오는 홍보·OG·일러스트는 위 정본의 인물별 원화와 인게임 모델을 기준으로 삼고 성좌 팔레트와 좌상단 앞 키 라이트를 맞춘다. 단순한 아이콘은 SVG로 그린다. 이미지 생성 모델은 사람이 요청한 원화·편집·무드 시안에만 쓴다.
3. **크기**: 공유 카드는 세로 1080×1350, OG 이미지는 1200×630을 시작값으로 한다. 게임 화면 안 크기는 740×360과 844×390에서 확인한다.
4. **산출**: 후보는 `assets/_generated/<종류>/<이름>-v<번호>.png`에 둔다. 스크립트나 프롬프트, 모델, 참조 이미지, 날짜를 같은 이름의 `.prompt.md`에 남긴다.
5. **후처리**: 투명이 필요하면 PNG, 그 외에는 WebP를 쓴다. 전체 용량은 `npm --prefix client run check:size`로 확인한다.
6. **사람 확인**: 후보를 보여 주고 고른 안만 `client/public/assets/`로 옮긴다. 승인 전에는 게임 코드에서 참조하지 않는다.
7. **기록**: 승인된 에셋을 `docs/art/asset-registry.md`에 한 줄 추가한다(파일, 쓰는 곳, 원본 경로, 승인일).

## 공유 카드 기준

- 제1거울만 공유한다. 작은 썸네일에서도 원형 이름과 그림이 읽혀야 한다.
- 선택 내용, 축 이름, 수치, 내부 코드, 'MBTI'를 넣지 않는다.
- 유형 사이에 우열이 느껴지는 색과 표현을 쓰지 않는다.
- 전문 심리검사가 아니라는 고지 위치는 `abraxas-ux-copy`와 맞춘다.

## 하지 말 것

- 실존 작품·캐릭터·브랜드를 이름으로 지정하거나 닮게 만들기.
- 신수와 정령에게 사람의 성별과 복식을 나타내는 요소 넣기.
- 별의 아이의 밤하늘 얼굴과 두 별빛 눈에 인간의 이목구비 덧붙이기.
- 비용이 큰 고해상도·대량 생성을 사람 확인 없이 돌리기. 한 번에 4장 이하.
