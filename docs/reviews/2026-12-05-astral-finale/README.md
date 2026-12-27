# 2026-12-05 세 거울 결말·16 원형 문장·공유 카드·OG (영역 E, `feat/astral-finale`)

T028 영역 E의 증거 묶음. 결과 카드 캡처는 영역 A·C·D 병합 뒤에 다시 찍었다. 캡처는 모두 헤드리스 Chrome, DPR 1, 모바일 가로 에뮬레이션이다. Browser 창이 숨어 있어 애니메이션이 멈추므로 창 캡처를 쓰지 않았다.

## 무엇을 바꿨나

- `client/src/ui/emblems.ts`: 16 원형과 이상향 4종(보듬는 빛·넓히는 빛 × 마주 보는·지평을 넓히는)의 별자리 문장. 코드로 그리는 SVG와 캔버스, 외부 파일 없음. 모두 같은 금빛 테·점선 고리·궤도·밝은 별 3개·먼지 14개, 노드와 선 11~14개, 도형 크기를 반지름 66으로 맞춘다. 글자와 축 코드는 그리지 않는다.
- `client/src/ui/result-card.ts`, `result.css`: 세 거울 카드를 같은 틀로 그린다. 왼쪽 둥근 거울(문장), 오른쪽 석판 글. 문구 내용·순서·고지는 그대로다(`mirrorLines`가 예전과 같은 줄을 낸다). 등장은 200ms 탄성 한 박자, 움직임 줄이기면 끈다.
- `client/src/ui/share-card.ts`: 1080×1350 위쪽에 큰 문장 메달, 아래에 석판. 선택지 문구는 넣지 않는다.
- `client/public/og.jpg`: 갈라지는 알, 별의 아이 주인공, 데미, 떠 있는 성소를 Blender Cycles로 렌더하고 글자를 얹었다. 원본은 `assets/source/marketing/og/`.

## 파일

| 경로 | 내용 |
| --- | --- |
| `result/ko-740x360-card{0,1,2}.png`, `result/ko-844x390-card{0,1,2}.png` | 한국어 세 거울, 두 화면 크기 (강한 응답 패턴, IHKG) |
| `result/en-*.png` | 영어 같은 조합 |
| `result/ko-boundary-740x360-card{0,1,2}.png` | 모든 축이 0 근처인 응답 패턴 (OHVC) |
| `result/*-card0-t60.png`, `-t260.png`, `-t520.png` | 등장 60·260·520ms 시점 (애니메이션을 멈춰 찍음) |
| `result/*-card0-reduced-motion.png` | 움직임 줄이기 |
| `result/*-report.json` | 카드 위치, 글 넘침(px), 버튼이 화면 안에 48px 이상으로 보이는지 |
| `share/share-sheet.png` | 한국어 16 원형 공유 카드 한 장에 |
| `share/share-{OHVG,IHKC,ILVC,OLKG}.png`, `share/en-share-{OHVG,ILVC}.png` | 원본 크기 표본 |
| `emblem-sheet.png` | 문장 20종 (라벨은 검수용, 게임에는 없음) |
| `og/og-before.jpg`, `og/og-after.jpg` | OG 전후 |

## 측정한 것

- 글 넘침: ko·en 강한 패턴, ko 경계 패턴의 세 카드 × 두 화면 크기 18개 모두 0px, 버튼 모두 화면 안.
- `npm --prefix client run typecheck`, `npm --prefix client test`: `overhaul/astral-climax`(영역 A·C·D)를 병합한 뒤 52파일 257개 통과. 다른 작업의 Blender·Python이 기계를 점유해 기본 5초 제한에서 이동·공명 테스트가 시간 초과로 떨어질 때가 있어 `--testTimeout=60000`으로 돌렸다. 바꾼 코드와 무관한 테스트다.
- `build`, `check:size`: 게임 7.62 MB / 10 MB(병합 후), 영상 7.36 MB / 13 MB.
- `emblems.test.ts`: 16개 생성·서로 다름·복잡도 범위·같은 색·글자와 코드 없음. `share-card.test.ts`: 4.5:1 대비, 제목이 가장 큼, 글이 메달 아래, 16 원형 글 배치 동일.

## 측정하지 못한 것

- 실기기(iPhone Safari, 중급 Android, 카카오톡 인앱), DPR 1.5·3, 큰 글자 설정.
- 처음부터 결과까지 이어서 하는 E2E. 결과 카드는 게임 채점 코드로 만든 결과를 스냅숏에 넣어 열었다.
- 링크 미리보기 크롤러에서 보이는 모습(배포 주소가 필요).

## 심리 검토(G1)가 볼 것

1. 문장 동물(유성록, 봄여우, 태양사자, 고래 등)이 가치 위계를 암시하지 않는지. 맹수·작은 동물 차이가 있다.
2. 제3거울 문장을 이상향(빛·관계 결)에서 고른 것. 고른 신수 그림이 아니라 이상향 문장이다.
3. `aligned`와 `crossed` 결말이 같은 연출인지 (같다).
4. 공명 원형이 내 원형과 같을 때 제1·제2거울에 같은 문장이 두 번 나온다.
5. 성찰 질문을 청록 굵은 글로 둔 것이 정답처럼 읽히지 않는지.
6. 공유 카드의 거울 요약 줄 기본 포함.
