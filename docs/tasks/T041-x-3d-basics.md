# T041 · 강아지 한 마리로 배우는 3D 모델링과 렌더링

2026-12-24 · `docs/x-3d-basics` · 기준 `76f72b0`

원고에서 말하는 현재 모델과 정점·삼각형 수는 `76f72b0`에서 측정했다. 이후 `main`에 합친 [12월 16일 기준 조형](T046-december-cast.md)의 수치와 구분한다.

## 목표와 범위

X 아티클을 처음 3D를 접하는 제작자가 읽고 캐릭터의 모양과 움직임, 그리는 과정에서 생긴 문제를 구별하도록 쓴다. 메인이 원고와 매체, 근거 확인을 맡는다. 검토본은 `docs/articles/3d-basics/`에 둔다. 게임과 외부 서비스 설정은 그대로 두고 공개 게시와 배포는 하지 않는다.

## 확인 기준

- 8초 회전을 기준으로 그림을 교체하던 때와 지금을 구분한다. 정사영 35° 화면에서 데미의 코와 귀가 도는 모습을 같은 속도로 보여 준다.
- 어두운 보랏빛 바탕에서 흰 털과 망의 선을 구분한다. 초승달 벤치와 데미의 제작 경로를 각각 확인한다. 앉을 때 앞발이 지면에 머무는지 본다.
- unblur의 과거 기록은 현재 코드와 대조한다. 제품 설명은 공식 문서를 확인하고 개발에 쓴 도구와 독자가 시도할 도구를 나눈다.
- 원고와 첨부물에는 선택지와 결과, 개인 정보, 편집 메모를 노출하지 않는다. 좁은 화면의 줄바꿈과 그림, 매체 파일과 복사본을 확인한다.

## 원고의 근거

| 주장 | 근거 | 구분 | 쓸 수 있는 범위 |
| --- | --- | --- | --- |
| 내가 만든 Abraxas | 작성자 요청과 게임 소개 | 작성자 진술 | 제작자 1인칭, 서비스 사용 후기는 제외 |
| 다섯 방향 원화와 반전으로 여덟 방향을 표시했다 | [캐릭터 구현](../../client/src/scenes/sprite-figure.ts), [이전 실험](T036-smooth-character-turns.md) | 관찰 | 예전 월드의 스프라이트 아틀라스에 한정 |
| 데미의 방향을 8초 동안 한 바퀴 바꾸면 480프레임 중 그림 교체 8회, 최장 유지 60프레임, 현재 모델은 프레임당 0.75° | [회전 비교](../reviews/2026-12-18-turns/README.md)와 현행 두 표시 방식의 재현 | 관찰 | 초당 60번 갱신한 비교 실험. 실기기 FPS와 분리 |
| 데미는 정점 3,426개, 삼각형 6,368개, 본체 메시 하나 | [조형](../../client/src/scenes/turn-quadrupeds.ts), [합치기와 재질](../../client/src/scenes/turn-rig.ts) | 관찰 | 현재 데미의 위치 속성 개수와 인덱스 개수 ÷ 3. 예전 후보의 수치와 구분 |
| 앞발을 딛고 앉으며 보폭은 이동 거리를 따른다 | [자세 코드](../../client/src/scenes/turn-figure.ts), [검사](../../client/src/scenes/turn-figure.test.ts) | 관찰 | 메시 변형과 걷기 주기. 모든 지형에서 무조건 안 미끄러진다는 뜻은 아님 |
| 초승달 벤치는 삼각형 236개, 파일 4,004바이트 | [Blender 생성기](../../assets/source/environment/build_environment.py), [배포 파일](../../client/public/assets/abraxas/environment/bench.glb), [메타데이터](../../assets/source/environment/asset-metadata.json) | 관찰 | 벤치 GLB 1개. 전체 전송량 및 메모리와 구별 |
| 마을은 35° 정사영, WebGL 2. 오프닝은 Blender Cycles로 미리 렌더링 | [아트 기준](../art/art-bible.md), [마을](../../client/src/scenes/village.ts), [오프닝](../../assets/source/cinematics/prelude-v6/build_film.py), [Three.js](https://threejs.org/docs/pages/WebGLRenderer.html) | 관찰 및 외부 확인 | 현재 플레이 구도. 제목 화면은 별도 각도 |
| 가린 나뭇잎에만 처리, 조건에 따라 점무늬 처리 | [식생](../../client/src/scenes/nature-reveal.ts) | 관찰 | MSAA 경로는 알파 투 커버리지, 대체 경로만 스크린도어 |
| 고정 장면에서 드로콜 70회로 동일, 삼각형 99,840개에서 118,566개 | [초기 비교 기록](../reviews/2026-12-18-turns/README.md) | 관찰 | 초기 3D 전환 시 740×360 셀렌 앞. 현행 데미 수치와 합산 금지 |
| 점·선·면, UV, 스키닝, glTF | [Blender 구조](https://docs.blender.org/manual/en/5.2/modeling/meshes/structure.html), [UV](https://docs.blender.org/manual/en/5.2/editors/uv/introduction.html), [뼈대](https://docs.blender.org/manual/en/5.2/animation/armatures/introduction.html), [스키닝](https://docs.blender.org/manual/en/5.2/animation/armatures/skinning/introduction.html), [내보내기](https://docs.blender.org/manual/en/5.2/addons/scene_gltf2.html) | 외부 확인 | 편집용 사각 면 수와 내보낸 삼각형 수를 구별 |
| 생성, 편집, 실물 제작 도구의 용도 | [Tripo](https://www.tripo3d.ai/product-doc/studio/model-generation/image-to-3d), [Meshy](https://docs.meshy.ai/en/webapp/image-to-3d), [TripoSR](https://github.com/VAST-AI-Research/TripoSR), [Claude 3D Builds](https://claude.com/resources/articles/claude-3d-builds), [Blender 연결](https://www.anthropic.com/news/claude-for-creative-work) | 외부 확인 | 독자가 고를 수 있는 예시. 실제 사용·평가로 쓰지 않음 |
| 웹에서 그리는 도구와 API | [Three.js](https://github.com/mrdoob/three.js), [셰이더](https://threejs.org/docs/pages/ShaderMaterial.html), [WebGL](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API), [WebGPU](https://developer.mozilla.org/en-US/docs/Web/API/WebGPU_API), [Draco](https://google.github.io/draco/) | 외부 확인 | WebGPU는 별도 API로 소개 |

프로젝트 용어장과 unblur의 과거 Abraxas 기록에서 Sprite Atlas, Walk Cycle, Mesh Deformation, Screen-Door Transparency, Performance Budget을 골랐다. 위 표의 코드와 실험으로 당시 방식과 현행 구현을 구별했다.

## 원고에서 다룬 unblur 용어

| 보이는 현상 | 확인한 구현 | 용어 | 다른 작업에도 쓸 수 있는 요청 |
| --- | --- | --- | --- |
| 회전 중 얼굴이 툭 바뀐다 | 예전에는 한 장에서 방향과 자세에 맞는 칸을 골랐다 | 스프라이트 아틀라스 | 정면과 사선 사이에서 몇 프레임 동안 같은 그림을 쓰는지 보여 줘. |
| 발이 바닥을 민다 | 걷는 한 주기를 이동 거리에 맞춰 진행한다 | 워크 사이클 | 바닥에 닿은 발이 다음에 들릴 때까지 같은 자리에 있는지 봐 줘. |
| 엉덩이가 내려간다 | 두 자세의 정점을 하나씩 대응시켰다 | 메시 변형 | 서 있을 때와 앉을 때 앞발 끝의 위치를 비교해 줘. |
| 나뭇잎 사이로 데미가 보인다 | MSAA가 없는 경로에서 가리는 픽셀 일부를 건너뛴다 | 스크린도어 투명도 | 같은 카메라에서 가림 처리 전후를 나란히 보여 줘. |
| 빌드 뒤 용량 검사에서 걸릴 수 있다 | 게임 본체와 오프닝에 따로 상한을 뒀다 | 성능 예산 | 파일 크기와 한 프레임에 그리는 양을 따로 알려 줘. |

## 실험과 그림

- [회전 영상](../articles/3d-basics/media/01-turn.mp4)은 초당 60번 같은 각도를 두 방식에 입력해 만든 8초 비교다. 0부터 세어 38, 98, 158, 218, 278, 338, 398, 458번째 프레임에서 예전 그림이 바뀌었다. 30번째 프레임에는 0°와 22.5°다. 자세 전환 다섯 단계에서 앞발 접지점이 놓인 맨 앞쪽 좌표는 약 0.137로 같았다.
- Blender 5.2.3 LTS의 기본 큐브에서 [삼각화](https://docs.blender.org/manual/en/5.2/modeling/meshes/editing/face/triangulate_faces.html) 전후 정점·모서리·면을 셌다. 8·12·6에서 8·18·12가 됐다. 원래 큐브를 GLB로 내보내니 삼각형 12개, 위치 레코드 24개, 서로 다른 위치 8곳, 모퉁이당 법선 방향 3개였다. 모든 GLB에 이 배수를 적용할 수는 없다.
- 표지와 회전·망·자세 그림은 프로젝트 데미를 렌더링했다. 재질과 광장은 [근접 화면](../reviews/2026-12-20-silhouette/village/close-after.webp)과 [광장 화면](../reviews/2026-12-20-silhouette/village/square-after.webp)을 썼다. 나뭇잎은 프로젝트 나무와 데미를 별도 장면에 두고 MSAA를 끈 비교다.
- ‘Mesh.ai’는 3D 생성이라는 맥락에서 [Meshy](https://docs.meshy.ai/en/webapp/image-to-3d)로 해석했다. Claude 3D Builds를 소개할 때는 실물 제작과 Blender 연결을 구별했다. 제품 사용 후기는 넣지 않았다.

## 편집 검토

X 오리지널 아티클 한 편을 두 번 검토했다. 아래 점수는 편집 기준에 따른 자체 평가다.

| 원고 | 문체 20 | 근거 25 | 도입 15 | 기술 독자 효용 20 | 대화 가치 10 | 실행성 10 | 합계와 판단 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 초안 | 18 | 24 | 14 | 17 | 8 | 10 | 91점 통과. 영상과 큐브 실습 보강 |
| [게시용 원고](../articles/3d-basics/article.md) | 19 | 25 | 14 | 19 | 8 | 10 | 95점 통과. 게시 후보 1순위 |

초안의 한국어 교정에서 136문장 중 5문장을 다듬었다. 예를 들어 한 문장 안에서 연이어 정의하던 리깅과 스키닝을 두 동작으로 나눴다. 초안 변경률 1.48%, B, 검증 6건 통과다. 이후 큐브 실험과 영상 등 내용을 추가한 최종본은 별도로 대조했다.

## 결과물 검증

- [미리보기](../articles/3d-basics/index.html), 단일 HTML, ZIP을 풀어 연 사본에서 본문 6,121자와 소제목 11개를 비교했다. Chrome에서 320×640, 360×740, 390×844, 740×360, 844×390, 1280×800으로 봤다. 이미지 7장과 영상 1개가 열렸고 가로 넘침이 없었다. 제목과 서식 있는 본문, 일반 본문은 클립보드 쓰기 직전의 값을 비교했다.
- 동영상은 1280×768, H.264, 60fps, 8초, 480프레임이다. 전체 디코딩에 성공했다. ZIP 안의 파일 12개와 별도 단일 HTML은 원본과 해시가 같다.
- 본문 링크 25개 중 23개는 직접 열어 확인했다. 자동 요청에 403을 반환한 Tripo의 [이미지](https://www.tripo3d.ai/product-doc/studio/model-generation/image-to-3d)와 [텍스트](https://www.tripo3d.ai/product-doc/studio/model-generation/text-to-3d) 문서는 웹 검색 도구로 공식 본문을 확인했다.
- [게시 안내](../articles/3d-basics/publish-guide.md)에 소개글, 첨부 위치, 대체 텍스트를 넣었다. 휴대폰 실기기 성능, 운영체제 클립보드 권한, X 편집기의 서식 유지와 표지 잘림은 미확인이다. 외부 게시와 배포는 하지 않았다.
