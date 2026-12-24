# 이전 초상과 새로 조형한 마을 인물

2026년 12월 24일 · [T045](../tasks/T045-claude-cast.md) · [이전 그림, 두 모델과 동작 비교](../reviews/2026-12-24-cast/index.html)

## 제작 경로

[12월 16일 대화 그림](../reviews/2026-12-24-cast/portraits-1216/) 13장을 `a218bde`에서 그대로 추출했다. [전신 시트](../../assets/source/concepts/characters-v3/) 14장과 직전 `f1356df`의 회전 모습을 인물별로 함께 제공했다. 유랑 정령은 원래 대화 그림이 없다. 별아이는 제작 명단에서 뺐다.

사용자가 지정한 [Claude 3D Builds](https://support.claude.com/en/articles/19151300-get-started-with-claude-3d-builds)는 설치된 Claude Code 2.1.356의 도구와 플러그인 목록에 없었다. 새 세션에서도 호출할 수 없음을 확인했다. Opus 5.6에 전용 기능을 먼저 요청하고, 사용할 수 없는 경우 게임의 [Sculpt](../../client/src/scenes/turn-rig.ts)로 직접 정점 단면, 눈과 팔다리, 소품, 관절을 만들도록 했다. 캐릭터는 게임이 실행될 때 Three.js에서 생성된다.

Opus가 모델 파일을 직접 편집했다. 파일당 한 세션씩 배타적으로 쓰고, 해당 파일과 참조 자료로 읽기·쓰기를 제한했다. 61개 편집 세션에서 시작 파일과 종료 파일의 SHA-256을 이어 대조했다. 8개 파일 모두 직전 버전에서 최종 파일까지 연결됐다. 아래 값은 줄바꿈을 LF로 통일한 최종 소스의 SHA-256 앞 12자리다. Codex가 공통 재질, 자세 전환, 대화 방향, 촬영, 검증과 검수 뷰어를 맡았다.

| 조형 파일 | 인물 | 편집 세션 | 소스 |
| --- | --- | ---: | --- |
| [turn-quadrupeds.ts](../../client/src/scenes/turn-quadrupeds.ts) | [데미](../reviews/2026-12-24-cast/index.html#demi) · [솔라](../reviews/2026-12-24-cast/index.html#sola) | 9 | `2dc66edb627a` |
| [turn-figures.ts](../../client/src/scenes/turn-figures.ts) | [포무](../reviews/2026-12-24-cast/index.html#pomu) · [셀렌](../reviews/2026-12-24-cast/index.html#selen) | 10 | `cc43545cc719` |
| [turn-tors.ts](../../client/src/scenes/turn-tors.ts) | [토르스](../reviews/2026-12-24-cast/index.html#tors) | 5 | `58ab5f85322d` |
| [turn-birds.ts](../../client/src/scenes/turn-birds.ts) | [문지기령](../reviews/2026-12-24-cast/index.html#wisp) · [온기 정령](../reviews/2026-12-24-cast/index.html#hearth) | 10 | `a3778ef6fe0b` |
| [turn-residents.ts](../../client/src/scenes/turn-residents.ts) | [빛줄 정령](../reviews/2026-12-24-cast/index.html#garland) · [서고 정령](../reviews/2026-12-24-cast/index.html#archive) · [물가 정령](../reviews/2026-12-24-cast/index.html#shore) | 10 | `d80cadeba0ad` |
| [turn-anvil.ts](../../client/src/scenes/turn-anvil.ts) | [모루 정령](../reviews/2026-12-24-cast/index.html#anvil) | 5 | `9fec830e4ea6` |
| [turn-drifter.ts](../../client/src/scenes/turn-drifter.ts) | [유랑 정령](../reviews/2026-12-24-cast/index.html#drifter) | 6 | `efb049137a76` |
| [turn-little.ts](../../client/src/scenes/turn-little.ts) | [작은 정령 씨앗](../reviews/2026-12-24-cast/index.html#little-a) · [작은 정령 물방울](../reviews/2026-12-24-cast/index.html#little-b) | 6 | `c77d1773f928` |

## 실제 조형 대조

삼각형은 기본 자세의 본체만 센다. 위치와 인덱스를 차례로 읽은 SHA-256 앞 10자리로 색과 조명의 변화에서 실제 조형 변화를 구분했다. 별아이의 위치, 인덱스, 색 지정, 정점 음영과 대화 초상을 유지했다. 데미는 네 발로 설 때와 앉을 때의 음영을 따로 구웠다.

| 인물 | 본체 삼각형 | 이전 → 새 위치와 인덱스 | 확인 자료 |
| --- | ---: | --- | --- |
| 별아이 | 6,480 → 6,480 | `261019a43f` → `261019a43f` | 유지 |
| 데미 | 6,368 → 6,428 | `6379fb3943` → `99adf59117` | [동작](../reviews/2026-12-24-cast/motion/demi.webp) · [한](../reviews/2026-12-24-cast/play/demi-ko.webp) · [영](../reviews/2026-12-24-cast/play/demi-en.webp) |
| 솔라 | 6,480 → 6,490 | `017a5545ea` → `c8ee9cc3aa` | [동작](../reviews/2026-12-24-cast/motion/sola.webp) · [한](../reviews/2026-12-24-cast/play/sola-ko.webp) · [영](../reviews/2026-12-24-cast/play/sola-en.webp) |
| 포무 | 6,308 → 6,482 | `d0834febd2` → `cc259076e3` | [동작](../reviews/2026-12-24-cast/motion/pomu.webp) · [한](../reviews/2026-12-24-cast/play/pomu-ko.webp) · [영](../reviews/2026-12-24-cast/play/pomu-en.webp) |
| 셀렌 | 6,162 → 6,424 | `bc08a4408f` → `fd617ab539` | [동작](../reviews/2026-12-24-cast/motion/selen.webp) · [한](../reviews/2026-12-24-cast/play/selen-ko.webp) · [영](../reviews/2026-12-24-cast/play/selen-en.webp) |
| 토르스 | 6,440 → 6,468 | `41816f9fce` → `a36be9fe2f` | [동작](../reviews/2026-12-24-cast/motion/tors.webp) · [한](../reviews/2026-12-24-cast/play/tors-ko.webp) · [영](../reviews/2026-12-24-cast/play/tors-en.webp) |
| 문지기령 | 6,136 → 6,471 | `8f87dfeded` → `6c37be27a9` | [동작](../reviews/2026-12-24-cast/motion/wisp.webp) · [한](../reviews/2026-12-24-cast/play/wisp-ko.webp) · [영](../reviews/2026-12-24-cast/play/wisp-en.webp) |
| 온기 정령 | 6,440 → 6,462 | `1be19c713f` → `9e3ce768c0` | [동작](../reviews/2026-12-24-cast/motion/hearth.webp) · [한](../reviews/2026-12-24-cast/play/hearth-ko.webp) · [영](../reviews/2026-12-24-cast/play/hearth-en.webp) |
| 빛줄 정령 | 5,736 → 6,460 | `bcf7c4deb0` → `c9f15dc157` | [동작](../reviews/2026-12-24-cast/motion/garland.webp) · [한](../reviews/2026-12-24-cast/play/garland-ko.webp) · [영](../reviews/2026-12-24-cast/play/garland-en.webp) |
| 서고 정령 | 6,396 → 6,472 | `2101b3d2e9` → `4334d3a777` | [동작](../reviews/2026-12-24-cast/motion/archive.webp) · [한](../reviews/2026-12-24-cast/play/archive-ko.webp) · [영](../reviews/2026-12-24-cast/play/archive-en.webp) |
| 물가 정령 | 6,092 → 6,431 | `d55db878ab` → `a2c68f541c` | [동작](../reviews/2026-12-24-cast/motion/shore.webp) · [한](../reviews/2026-12-24-cast/play/shore-ko.webp) · [영](../reviews/2026-12-24-cast/play/shore-en.webp) |
| 모루 정령 | 6,468 → 6,426 | `7de4b41328` → `fd59ec089d` | [동작](../reviews/2026-12-24-cast/motion/anvil.webp) · [한](../reviews/2026-12-24-cast/play/anvil-ko.webp) · [영](../reviews/2026-12-24-cast/play/anvil-en.webp) |
| 유랑 정령 | 6,436 → 6,408 | `799ef32861` → `77e9d7b674` | [동작](../reviews/2026-12-24-cast/motion/drifter.webp) · [한](../reviews/2026-12-24-cast/play/drifter-ko.webp) · [영](../reviews/2026-12-24-cast/play/drifter-en.webp) |
| 작은 정령 씨앗 | 5,392 → 6,396 | `7b3eb347b2` → `74e712d477` | [동작](../reviews/2026-12-24-cast/motion/little-a.webp) · [한](../reviews/2026-12-24-cast/play/little-a-ko.webp) · [영](../reviews/2026-12-24-cast/play/little-a-en.webp) |
| 작은 정령 물방울 | 6,188 → 6,416 | `d5a60889fe` → `c086252347` | [동작](../reviews/2026-12-24-cast/motion/little-b.webp) · [한](../reviews/2026-12-24-cast/play/little-b-ko.webp) · [영](../reviews/2026-12-24-cast/play/little-b-en.webp) |
| 데미 앉기 | 6,368 → 6,428 | `6de5c10eb6` → `bffd70ba61` | [동작](../reviews/2026-12-24-cast/motion/demi.webp) · [한](../reviews/2026-12-24-cast/play/demi-ko.webp) · [영](../reviews/2026-12-24-cast/play/demi-en.webp) |

- 14명 모두 정점 좌표와 인덱스의 범위, 바닥 높이와 동작을 검사했다. 문지기령과 물방울의 낮은 부유는 의도한 자세다. 각 본체는 1회 그리며 6,396~6,490개다. 토르스가 종을 내밀 때는 망치를 숨기고 본체 6,316개와 별도 소품 2,172개를 두 번에 그린다.
- 각 인물의 [회전 사진](../reviews/2026-12-24-cast/model/)은 13°와 마을의 35°에서 앞·사선·옆·뒤를 본다. 동작 사진은 한 줄에 4칸씩 눈 뜸·절반·감음·다시 뜸, 보행 중 얼굴과 등, 대화 또는 특수 자세를 보여 준다. 데미의 착석, 포무의 꿈씨앗, 토르스의 종을 함께 확인했다.
- [초상](../../client/public/assets/abraxas/portraits/)은 15장 중 14장을 새로 찍었다. 새 조형을 쓴 화자 13명과 빈손 포무 1장이다. 별아이 포함 176,694바이트이며 다시 생성한 15장 모두 저장 파일과 바이트 단위로 일치했다. [정점 음영](../../client/src/scenes/visibility/)은 16개 중 15개를 교체해 60,950바이트다.

## 독립 검수와 회귀 검사

1. 조형을 맡은 세션과 별도로 Claude CLI Opus 5.6이 시트, 여러 각도, 동작, 게임 크기의 사진을 비교했다. 데미의 귀와 눈꺼풀, 포무의 털과 시선, 온기 정령의 눈을 우선 재작업했다. 감은 눈에 검은 구멍이 남거나 좌표가 튀던 부분과 목·뺨 경계를 고쳤다. 소개 영상에서 더 가까이 촬영하자 토르스의 목 뒤로 등갑 안쪽이 비쳤다. Opus가 등판의 안쪽을 메우고 망치와 종을 들 때 어깨의 단면을 둥글게 연결했다. 밝은 바탕과 어두운 바탕에서 대조해 겨드랑이의 짙은 면은 몸통의 그림자로 확인했다. 등갑 석판 이음매에 남은 작은 구멍은 투명 배경에서 1,152px로 네 방향을 찍어 찾았다. 안감 끝을 돌판 안에 묻은 뒤 같은 네 각도에서 등판을 통과한 배경색은 사라졌다. 종을 내미는 마을 화면, 320·568px 뷰어, 소개 영상 확대를 포함한 16장으로 토르스를 재검수했다. 마지막 판정은 14명 모두 통과였다.
2. [마을 장면](../reviews/2026-12-24-cast/play/)에서 정령이 거의 옆을 보던 문제를 해결했다. 두 인물이 떨어져 있을 때만 회전각을 제한했다. 신수와 심부름 배역 13개에 좌우 양쪽에서 접근했을 때 각도가 유한한지, 상대 쪽으로 고개를 돌리는지 검사했다. 문지기령은 서장 이동을 거친 뒤 확인했다. 플레이어의 접근 경로, 충돌, 채점, 본문과 선택지는 건드리지 않았다.
3. Windows Chrome에서 실제 게임을 불러와 화자와 진행 상태를 지정했다. 13명 × 한국어 740×360·844×390, 영어 568×320 큰 글자·844×390의 총 52개 화면에서 대화창 넘침과 초상 겹침은 0건이었다. 서장의 데미는 같은 네 크기에서 이동 및 움직임 줄이기를 따로 확인했다. 온기와 물가에는 초상을 표시할 검사용 인사말을 넣었다. 유랑은 서술로 두었다. 실제 진행과 별개인 화면 검사다.
4. 한영, 기본·큰 글자, 740×360·844×390·1280×720의 [초상 비교](../../scripts/capture-dialogue-portraits.mjs) 48쌍에서 초상 유무에 따라 대화창 위치가 달라지지 않았다. 선택 버튼은 높이 48px 이상이었다. 페이지 전환 시 이전 문서에서 촬영을 시작하지 않도록 로드 완료를 기다린다.
5. Opus가 첫 화면, 신수 대화, 놀이판과 기억의 문 20장, 정령 장면 18장, 작은 영어 화면 13장을 통과로 판정했다. 물가 정령의 모자 아래로 양쪽 눈이 보인다. 큰 잎이 데미 발 일부에 겹치며 어두운 곳에서 서고 정령과 셀렌의 털 외곽 대비는 실기기에서도 확인할 부분이다.

## 회전하는 얼굴을 크게 보며 고친 부분

14명을 한 명씩 4초 동안 같은 렌즈와 동작으로 돌려 봤다. 수정 전의 모델은 `f1356df`다. 비교 영상 가운데의 그림은 12월 16일 초상이다. 대화 초상이 없는 유랑 정령만 당시 전신 그림을 넣었다.

- 첫 검수 이후 Opus가 10명을 손봤다. 포무의 눈동자를 짙은 갈색으로 살리고 셀렌의 보라색 홍채가 사선에서도 단안경 너머로 보이게 했다. 토르스의 시계가 등갑에 묻히던 부분과 빛줄 정령의 별줄이 팔을 관통하던 부분을 고쳤다. 문지기령은 뺨과 가슴, 모루와 유랑 정령은 골반과 발이 만나는 부분을 다듬었다. 씨앗은 귀와 발을 잇고 물방울의 가슴에 별을 온전히 드러냈다.
- 물가 정령은 가까이서 배의 물빛 가장자리가 거칠게 보였다. 피부와 물이 같은 경계를 쓰도록 잇고 눈을 짙은 밤색으로 조형했다. 얼굴에 그려진 금색 원은 지우고 금테를 입선에서 띄웠다. 눈이 감기면 홍채가 드리운 그림자가 함께 줄어든다. 정면, 42°와 83°에서 열림·절반·감김·다시 열림을 비교했다. 마지막에 금테가 눈꺼풀을 뚫던 부분을 고쳤다. 83°에서 감은 눈꼬리에 작은 각은 남는다.
- [깜박임 검사](../../client/src/scenes/turn-figure.test.ts)는 포무의 윗속눈썹을 한 줄 더 그린 뒤에도 정점 수를 예전과 비교해 실패했다. 두 눈의 긴 속눈썹은 각각 10개 단면, 짧은 속눈썹은 각각 4개 단면으로 나눠 단면이 찌그러지지 않고 모두 눈을 따라 움직이는지 확인한다. 셀렌의 단면 수와 검사 기준은 유지했다.
- Claude CLI가 최종 조형과 셰이더를 검토했다. 코드 검토에서 확인이 필요했던 유랑 정령의 몸통은 한 줄 24점이다. 물가 정령의 몸통 앞면은 높이가 첫 단면보다 낮으면 첫 단면으로 제한한다. 수정 후 화자 초상 15장을 독립적으로 두 번 렌더링해 배포용 파일과 대조했다. 마을 대화 52장을 다시 확인하고 교체한 10명의 회전, 동작, 한국어·영어 화면 40장을 갱신했다.

## 작은 대화 화면에서 셀렌을 만날 때

[셀렌을 옆에서 보면](../reviews/2026-12-24-cast/play/selen-en.webp) 금테와 먼 쪽 눈이 겹쳤다. 양쪽에서 다가가는 16장을 비교해 카메라 정면에서 몸을 돌리는 한도를 1.08에서 0.86라디안으로 줄였다. 가까운 눈과 먼 쪽 눈이 함께 보이고 시선은 별아이 쪽에 남는다. [대화 방향 검사](../../client/src/scenes/village.test.ts)에서 양옆을 확인한다.

- 마을에서 보라색 털과 그림자가 합쳐지는 곳에 하늘빛이 얇게 비치도록 했다. 조명 시안 16장과 최종 화면 12장, 수정 전 3장을 따로 검수했다. Opus 5.6이 실제 화면과 [셰이더](../../client/src/scenes/turn-rig.ts)를 통과로 판정했다.
- 재질 값을 삼각형마다 대조했다. 셀렌 2,928개, [서고 정령](../reviews/2026-12-24-cast/play/archive-ko.webp)의 털과 수정 등 4,462개, [솔라](../reviews/2026-12-24-cast/play/sola-ko.webp)의 뿔에 묶인 리본 104개에만 적용된다. 다른 재질과 섞인 삼각형은 없었다.
- Windows Chrome에서 마을 대화 52장을 다시 확인했다. 대화창 넘침과 초상 겹침은 0건이었다. 카메라가 가까워질수록 반사를 줄인다. 16개 회전 사진과 15개 초상은 조명을 조정하기 전과 같은 파일이 나왔다. 초상은 SwiftShader와 D3D11에서 각각 전후를 대조했다. 렌더러끼리는 파일이 달랐다.

## 모델을 따로 열 때

검수용으로 14명의 선 자세를 GLB 한 파일씩 만들었다. 각 파일의 정점과 삼각형, 펼친 좌표를 Three.js에서 다시 불러와 원본과 대조했다. Blender 5.2.3에도 14개가 모두 열렸다. 각 파일에는 2048×2048 크기의 색과 재질 이미지가 한 장씩 있다. 조명에 따라 달라지는 눈과 털의 반짝임, 감기는 눈과 걷기, 소품을 움직이는 동작은 게임에서 확인한다. GLB는 정적 교환용이며 게임은 자체 조형 코드를 그대로 사용한다.

같은 각도로 도는 전후 비교 영상을 인물당 4초씩 14장으로 나눴다. 장 사이를 제외한 연속 프레임을 축소해 흑백 밝기로 대조했을 때 완전히 멈춘 쌍은 없었다. 교환용 파일과 [회전 영상 검사](2026-12-23-first-memory.md)에 쓴 영상 원본은 게임 배포 파일에 포함하지 않았다.

## 로컬에서 다시 확인하기

[인물 모음](../reviews/2026-12-24-cast/index.html)은 14개 항목과 사진 54장, 한영 마을 화면 링크 28개를 제공한다. 320·390·740·844·1,230px 폭에서 그림과 연결을 검사했다. 추가 검수용으로 왼쪽에서 찍은 토르스 사진이 기본 비교표에도 들어가 있던 것을 고쳤다. 최종 조형 14명과 앉은 데미까지 15장을 동일한 13°·35° 카메라로 다시 촬영해 표에 실린 파일과 일치하는지 확인했다.

회전·보행·동작을 직접 비교하려면 별도 작업 폴더에 `f1356df`가 있고 현재 폴더에 클라이언트 패키지가 설치된 상태에서 아래처럼 실행한다. 출력 파일은 새 경로여야 한다. [제작 스크립트](../../client/scripts/cast-review/build.mjs)가 두 버전과 초상을 하나의 HTML로 묶는다. WebGL 2 브라우저에서 오프라인으로 열 수 있다. 게임에는 포함하지 않는다.

```sh
node client/scripts/cast-review/build.mjs ../previous-cast ../Abraxas-Cast/index.html
```

- 뷰어에서 14명을 전환하고 9개 화면 크기에서 버튼을 확인했다. 5개 화면 크기의 터치 모사에서 끌기, 회전, 확대, 걷기, 자세를 검사했다. 작은 화면에서 걸음의 아래쪽이 잘리던 현상과 포무가 빈손일 때도 초상에 남았던 씨앗을 고쳤다. 데미는 서장 이동 시간의 52%에서 다시 촬영했다. 이 변경을 포함해 16장을 Opus가 통과시켰다.
- 클라이언트 타입 검사, 66개 파일 727개 테스트, 조형·음영 검사, 에셋 검사, 마을 이동 14조건, 루트 채점 검사, 배포용 빌드와 크기 검사를 통과했다. 이 작업 단독 빌드에서 게임 8.55 MiB, 영상 8.09 MiB다. 빌드의 큰 청크 경고가 남는다.
- 모바일 크기와 터치 입력은 데스크톱에서 모사했다. 실제 휴대전화 프레임 간격, 발열, 인앱 브라우저와 사람의 최종 인상은 미확인이다. 서버와 운영 환경은 변경하지 않았다.
