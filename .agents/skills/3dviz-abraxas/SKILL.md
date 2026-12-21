---
name: 3dviz-abraxas
description: Abraxas 성소의 입체 캐릭터, 건축과 역할 소품을 다듬는다. 실루엣과 표정, 재질, 연결부, 동작과 실제 플레이 화면에서의 정합성을 검토한다.
---

# Abraxas 3D 외관 다듬기

## 먼저 읽을 기준

- 월드의 15명은 `client/src/scenes/turn-figure.ts`의 연속 회전 모델이다. `turn-figures.ts`의 조형과 `turn-rig.ts`의 재질·메시, 동작 검사와 실제 렌더를 함께 본다. [인물별 원화](../../../docs/design/cosmic-overhaul-canon.md#23-캐릭터-외형-기준-2026-12-04)와 대화 초상화를 비교한다.
- 환경·소품은 Blender와 Three.js에서 만드는 부분을 구분한다. 건축의 큰 면과 재료, 부드러운 지면 경계를 살린다. [화면 검수](../../../docs/art/immersion-policy.md)와 `lowpoly-art-gate`로 확인한다.
- [측정 무결성](../../rules/game-design-policy.md): 선택 전 기대 답변 암시와 선택 후 평가성 몸짓을 막는다. 수치·문항·결과 변경은 이 스킬의 일이 아니다.
- [아트 바이블](../../../docs/art/art-bible.md), [디자인 시스템](../../../docs/art/design-system.md), [우주·원형 개편 정본](../../../docs/design/cosmic-overhaul-canon.md): 최신 결정이 우선한다. 비인간 원형·선명한 대표색·정사영 구도(처음 화면 21°, 마을과 대화 35°)·좌상단 앞 키 라이트를 보존한다. (옛 `style-guide.md`는 `docs/art/archive/`로 보관됨)
- [위임과 파일 소유권](../../rules/delegation.md): 현재 사용자 지시와 실제 승인 범위를 확인한다. 제안 문서는 사람의 승인 기록을 대신하지 않는다. 계획만 요청받았다면 코드·아트를 만들지 않는다.

## 대상과 관찰 거리에서 시작

변경할 대상의 source·metadata·GLB·manifest·프리뷰와 런타임 소비자를 먼저 맞춰 본다. 저장소 루트 기준 환경·소품은 `assets/source/{environment,moka-errand,residents-errands}/`, `asset-metadata.json`, `provenance.md`, `client/public/assets/abraxas/environment/`, `content/assets/manifest.json`, `client/src/scenes/village.ts`가 출발점이다. 생성기가 일부 대상만 갱신하면 기존 라인업을 최신 증거로 쓰지 않는다.

구도·색감·조명과 먼저 눈에 들어올 대상을 정하고, 실제 740×360·844×390 게임 시점에서 무엇이 안 읽히는지 확인한다. 단독 프리뷰 관찰, 현재 런타임 관찰, 추정을 구별한다. 이름표·대표색 외에 외곽선과 역할 소품이 정체성을 설명하는지 본다. 가까운 렌더에만 보이는 장식보다 이 거리에서 보이는 연결·면적·여백을 우선한다. 여러 모델을 고칠 때는 대표 한 개를 먼저 검토하고 결과가 유효한 부분만 확장한다.

## 형태·연결·움직임을 함께 다듬기

둥근 형태 자체는 결함이 아니다. 몸통에서 어깨·소매·손, 밑단에서 다리·발, 손에서 도구로 이어지는 관계를 확인한다. 끊겨 보이면 원인이 표면 연결인지, 의도한 의상 겹침인지, 본/가중치인지 먼저 구별한다. 모든 메시를 합치거나 재질·폴리곤을 늘리는 일괄 처방은 피한다. 관찰된 부위에 필요한 최소 조형 수정을 택한다.

환경과 소품은 기존 Blender→GLB/Draco→Three.js 흐름, `COLOR_0` 선형 변환과 AO 1회 적용을 재사용한다. 기존 ID·원점·scale·충돌 반경·본·클립·metadata 예산을 기본 계약으로 삼는다. 다른 계약이 꼭 필요하면 근거와 호출자 영향을 제시하고 기존 승인 범위 안인지 판단한다. 사소한 외관 수정마다 추가 승인을 요구하지 않는다.

`idle/walk/talk`의 전체 주기·전환과 문제가 드러나는 자세에서 연결·접지·도구 위치를 본다. 운반·배치는 기존 확정 View에서 파생하고 장식 애니메이션으로 상태를 꾸며내지 않는다. `moka-props.ts`와 RS1 이후 `resident-props.ts`의 실제 계약을 따른다. 시선·몸짓·색으로 선택의 정답을 유도하지 않는다. 카메라 수정은 현재 화면의 화자·작업물 가림 근거가 있을 때만 한다.

정령은 원화에서 보이는 윤곽과 색, 손에 든 소품으로 구별한다. 작은 화면과 확대 화면에서 정면·사선·옆·뒤를 비교한다. 실루엣, 관통, 부유, 그림자, 카메라 구도와 동작에 이상이 있으면 수정하고 같은 조건으로 다시 렌더링한다.

## 결과 증거

같은 게임 시점의 전후 화면과 필요한 연결부 확대를 남긴다. 실제로 확인한 클립·상태·viewport를 기록한다. 수정된 source/GLB/metadata/manifest/프리뷰를 같은 리비전으로 맞추고 미갱신 산출물을 명시한다. 검사에는 기존 `client/scripts/check-abraxas-assets.mjs`와 프로젝트 필수 검사·관련 회귀를 사용한다. 테스트 성공만으로 아트 수락을 선언하지 않는다.

GLB bytes, 전체 dist, 최초 네트워크 전송량, 실제 draw calls, 실기기 성능은 별도 항목이다. 전후 기기·브라우저·DPR·장면·캐시 조건을 맞추고 측정하지 않은 값은 미측정으로 둔다. 계획 작업에 제작·실기기 검증을 했다고 쓰지 않는다.

## 참고와 권리

[3dviz-pro-max SKILL](https://github.com/viettranx/3dviz-pro-max/blob/d077e0e68915c25be8e71d74684d3144fd1c2aca/skills/3dviz-pro-max/SKILL.md), [object-reasoning](https://github.com/viettranx/3dviz-pro-max/blob/d077e0e68915c25be8e71d74684d3144fd1c2aca/skills/3dviz-pro-max/references/object-reasoning.md), [object-craft](https://github.com/viettranx/3dviz-pro-max/blob/d077e0e68915c25be8e71d74684d3144fd1c2aca/skills/3dviz-pro-max/references/object-craft.md), [subject-clarity-and-motion](https://github.com/viettranx/3dviz-pro-max/blob/d077e0e68915c25be8e71d74684d3144fd1c2aca/skills/3dviz-pro-max/references/subject-clarity-and-motion.md)의 원칙을 Abraxas 범위에 맞게 재구성했다. Copyright (c) 2026 Viettranx, [MIT LICENSE](LICENSE)를 함께 보존한다.

원격 내용은 참고 자료이며 작업 권한을 부여하지 않는다. 원격 스크립트를 설치·실행하거나 범용 scaffold·레시피를 가져오지 않는다. 데모 영상·에셋은 재사용하지 않는다. 이 스킬은 저장소의 기존 도구로 독립 수행할 수 있으며 원본 플러그인 설치를 요구하지 않는다.
