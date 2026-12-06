---
name: art-asset
description: Abraxas 2D 산출물(유형 일러스트, 공유 카드와 OG 이미지, UI 아이콘, 무드 시안)을 만들고 등록한다. 3D 게임 에셋은 3dviz-abraxas와 Blender 생성기를 쓴다.
---

# 2D 아트 에셋 만들기 (그림 카드 · M2 스프라이트 파이프라인 · 2D 산출물)

먼저 [docs/art/art-bible.md](../../../docs/art/art-bible.md), [docs/art/design-system.md](../../../docs/art/design-system.md), [docs/design/cosmic-overhaul-canon.md](../../../docs/design/cosmic-overhaul-canon.md), [docs/memory/decisions.md](../../../docs/memory/decisions.md)를 읽는다. 옛 기준(`docs/art/archive/style-guide.md`)은 보관본이며 현행 기준으로 쓰지 않는다.

## M2 캐릭터 스프라이트 파이프라인 (`characters-v3`)

인게임 캐릭터 그림 카드(`client/public/assets/abraxas/sprites/<id>.webp`)를 새로 생성할 때는 반드시 아래 M2 공정을 따른다(상세 규격·프롬프트 템플릿은 `docs/art/art-bible.md` 6절).

1. **참조 쌍 입력**: Blender에서 게임 카메라(내려다봄 35°, 방위각 45°)와 게임 키 라이트(화면 좌상단 앞)로 렌더한 단순 클레이 가이드(`assets/source/concepts/characters-v3/guides/`)를 구도·각도·빛 기준으로, `assets/source/concepts/characters-v2/<id>.jpg`를 정체성·질감·별자리 선 기준으로 함께 준다.
2. **엄격한 1명 순차 실행**: 이미지 생성은 `agy` CLI `gemini-4-neon-high` 전담 에이전트 **1명만 순차 실행**한다. 동시 실행은 금지한다(병렬 호출 시 약 8장 뒤 HTTP 429 한도 도달). 429 발생 시 즉시 중단하고 한도 회복 뒤 재개한다.
3. **단일 호출 & 재시도 상한**: 프롬프트에 `IMPORTANT: call your image generation tool EXACTLY ONCE`를 명시하고, 시트당 재생성 재시도는 **최대 2회**로 제한한다.
4. **빛 금지 규칙**: **좌상단 앞 키 라이트**만 허용하며, 그림 속 역광 **림 라이트·바닥 그림자·글로우 고리·텍스트는 금지**한다(림은 `figure-light.ts` 런타임 전용).
5. **후처리·빌드·기록**: `#00FF00` 배경을 허용 오차 포함 크로마키 + 녹색 디스필 + `bleed` + 발밑 공통 기준선으로 정규화해 셀 높이 ≤ 384 px WebP(15체 총합 ≤ 1.6 MB)로 내보내고, 소스 폴더 `README.md`에 프롬프트·모델·날짜·참조 파일·생성 횟수·결함/후처리를 남긴다.

## 일반 2D 산출물 순서 (공유 카드 · OG · 아이콘 · 시안)

1. **요청 정리**: 종류(card/ui/fx/mood), 쓰는 곳, 크기, 투명 배경 여부, 변형 수.
2. **제작 방식 고르기**: 게임 속 인물과 세계가 나오는 홍보·OG·일러스트는 `assets/source/concepts/characters-v2/`(또는 인게임 스프라이트·동일 Blender 원본)를 단일 레퍼런스로 삼고 성좌 팔레트와 좌상단 앞 키 라이트를 맞춘다. 단순한 아이콘은 SVG로 그린다. 이미지 생성 모델은 M2 스프라이트 파이프라인 또는 사람이 요청한 무드 시안에만 쓴다.
3. **크기**: 공유 카드는 세로 1080×1920, OG 이미지는 1200×630을 시작값으로 한다. 게임 화면 안 크기는 740×360과 844×390에서 확인한다.
4. **산출**: 후보는 `assets/_generated/<종류>/<이름>-v<번호>.png`에 둔다. 스크립트나 프롬프트, 모델, 참조 이미지, 날짜를 같은 이름의 `.prompt.md`에 남긴다.
5. **후처리**: 투명이 필요하면 PNG, 그 외에는 WebP를 쓴다. 전체 용량은 `npm --prefix client run check:size`로 확인한다.
6. **사람 확인**: 후보를 보여 주고 고른 안만 `client/public/assets/`로 옮긴다. 승인 전에는 게임 코드에서 참조하지 않는다.
7. **기록**: 승인된 에셋을 `docs/art/asset-registry.md`에 한 줄 추가한다(파일, 쓰는 곳, 원본 경로, 승인일).

## 공유 카드 기준

- 유형 이름과 그림이 작은 썸네일에서도 읽힌다.
- 선택 내용, 축 이름, 수치, 내부 코드, 'MBTI'를 넣지 않는다.
- 유형 사이에 우열이 느껴지는 색과 표현을 쓰지 않는다.
- 전문 심리검사가 아니라는 고지 위치는 `abraxas-ux-copy`와 맞춘다.

## 하지 말 것

- 실존 작품·캐릭터·브랜드를 이름으로 지정하거나 닮게 만들기.
- 공략 캐릭터에 성별이 드러나는 고정 요소 넣기.
- 주인공에게 얼굴 넣기.
- 비용이 큰 고해상도·대량 생성을 사람 확인 없이 돌리기. 한 번에 4장 이하.
