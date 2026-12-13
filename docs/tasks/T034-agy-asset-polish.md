# T034 agy 지시문 — 애셋 다듬기 (바닥 조정, 식생 변형 모델, 초상화 표정)

- 작성: 2026-12-12, Claude(메인 세션). 처음 번호는 T033이었으나 12-08에 끝난 T033(성소 어휘·조작)과 겹쳐 2026-12-13에 T034로 고쳤다. agy에게 준 사본과 브랜치 안 `run_t033.py`, `REPORT.md`에는 옛 번호가 남아 있다.
- 실행: 사람이 켜 둔 agy 세션. 이미지 생성은 Nano Banana 3.
- 작업 폴더: `C:/Users/jake1/Desktop/abraxas/.claude/worktrees/asset-polish-agy` (브랜치 `art/asset-polish-agy`, main `0c12496` 기준). **이 폴더 밖의 파일은 고치지 않는다.**

## 0. 사람 지시 원문 (2026-12-12, 그대로)

> 현재 켜져있는 agy 세션으로 애셋 다듬는 작업 시켜. 이미지 생성은 nano banana 3로 진행하고, 코드로 작업 진행하라 해줘. 한도 조심해서.

범위는 사람이 고른 세 가지다: **식생 변형 모델, 초상화 표정 수정, 광장·서고·대장간 바닥**. 걷기 그림 추가는 이번 범위가 아니다.

역할: 당신(agy)이 코드와 그림을 만든다. Claude가 검수, 게이트(E2E·심리 검토), 커밋, PR, 병합을 맡는다.

## 1. 먼저 읽을 것

- `AGENTS.md`, `.agents/rules/game-design-policy.md`, `.agents/rules/cross-platform.md`
- `docs/art/art-bible.md` (5절 팔레트, 6절 이미지 생성 규칙, 바닥 장식 항목의 2026-12-11 변경)
- `docs/memory/lessons.md`의 아트·렌더 항목 (특히 `flatShading` 재질과 `vNormal`)
- 식생 2차 증거: `docs/reviews/2026-12-11-flora-pass2/` (`after/`, `shots.json`, `stats.json`)

## 2. 한도 (가장 먼저, 그리고 작업 A·B·C 사이마다)

1. 셸에서 `agy usage`를 실행한다. 2026-12-12 기준 Gemini 주간 한도는 24% 남았고 2026-12-12T22:06Z에 초기화된다.
2. **Gemini 주간 남은 양이 8% 이하이거나 5시간 남은 양이 15% 이하이면 그 자리에서 멈추고** 6절 형식으로 보고한다. 다음 작업으로 넘어가지 않는다.
3. 이미지 생성은 **전체 합쳐 최대 4번**이다(토르스 1, 셀렌 1, 다시 만들기 최대 2). 한 번에 하나씩만 호출하고, 자체 재시도 루프를 돌리지 않는다. HTTP 429가 나오면 이미지 작업을 즉시 멈추고 보고한다.
4. 하위 에이전트를 여러 개 띄우지 않는다. 큰 파일을 통째로 다시 읽지 않는다. Blender 빌드는 작업 B에서 최대 3번이다.

## 3. 공통 규칙

- 방법은 **코드**다. 그림 파일이나 GLB를 손으로 고치지 않고, 저장소의 생성 스크립트와 런타임 코드를 고쳐서 다시 만든다. 새로 쓰는 저장소 스크립트는 Node(`scripts/*.mjs`), 기존 Python 생성기는 그대로 Python.
- 하지 않는 것: `git` 명령 전부(커밋·푸시·브랜치), 새 npm·Go 의존성 추가, `content/ink/`·`content/scoring/`·`client/src/core/`·`server/` 수정, 대사·선택지·결과 문구 수정, 비밀값 읽기·쓰기, 배포.
- 플레이어에게 보이는 글에 내부 축 이름, 성향 수치, 호감도 숫자, 'MBTI'를 넣지 않는다.
- 포트 5173·8080은 Claude의 E2E가 쓴다. 게임을 띄울 때는 `node scripts/dev-play.mjs 5193 8193`만 쓰고, 끝나면 자신이 띄운 프로세스만 끈다.
- 캡처: `node scripts/capture-village.mjs --url http://127.0.0.1:5193 --out <dir> --sizes 844x390 --shots docs/reviews/2026-12-11-flora-pass2/shots.json --stats <dir>/stats.json` (url 끝에 `/`를 붙이지 않는다). 브라우저는 환경 변수 `ABRAXAS_BROWSER="C:/Program Files/Google/Chrome/Application/chrome.exe"`.
- 증거 폴더: `docs/reviews/2026-12-12-asset-polish/{before,after}/`. 고치기 전에 `before`를 먼저 찍는다.
- 의존성 설치는 `client/`에서 `npm ci` 한 번.
- 결정할 수 없는 것이 나오면 추측하지 말고 6절의 "사람에게 물을 질문"에 적는다.

## 4. 작업 (이 순서로)

### A. 광장·서고·대장간 바닥 (이미지 생성 없음)

식생 2차(#190) 뒤에도 남은 약점을 고친다.

- **광장**: 모래 십자로와 엔딩 자리 잔디가 비어 평평하다. 서는 자리 반경 1.6과 길은 비운 채, 길 모서리와 잔디 가장자리에 낮은 띠(풀·돌·꽃)와 바닥 색 얼룩을 더한다. 엔딩 자리에 나무를 세울지는 정하지 말고 질문으로 올린다.
- **서고**: 바닥 톤이 푸른 고사리와 붙어 묻힌다. 바닥과 식생이 갈리도록 톤 차이를 준다.
- **대장간**: 짚풀(`dry`)이 무겁다. 양이나 색을 덜어 건물과 길이 읽히게 한다.
- 고칠 곳: `client/src/scenes/nature-biome.ts`(구역 표·`groundPatch`), `nature-flora.ts`, `nature-grass.ts`, 필요하면 `scripts/plant-groves.mjs`와 다시 만든 `content/world/village.json`. `client/src/scenes/village.ts`는 꼭 필요할 때만, 최소로.
- 합격 기준: 같은 카메라의 전후 캡처에서 세 구역 가운데가 덜 비어 보인다. 삼각형·드로콜 증가는 `stats.json` 기준 구역당 +5% 이내. `client/`에서 `npm run typecheck`, `npx vitest run src/scenes`, 저장소 루트에서 `node scripts/check-village-reach.mjs` 통과. 브라우저 콘솔 오류 0(셰이더 컴파일 오류 포함).

### B. 식생 변형 모델 (이미지 생성 없음)

같은 덤불이 한 화면에 8개쯤, 분홍 구슬 나무(`tree-young`)가 여러 번 반복돼 보인다.

- `assets/source/environment/build_environment.py`에 변형을 더한다: `bush` 변형 2종, `tree-young` 변형 1~2종. 실루엣(높이·폭·덩어리 수·기울기)이 게임 크기에서 구별돼야 한다. 색만 바꾼 것은 변형으로 치지 않는다.
- 기존 키(`bush`, `tree-young`)의 형태·`dims`·`collision`·예산은 그대로 둔다. 새 키는 `ASSET_SPECS`에 같은 예산(`bush` 500 tri·30 KiB, 나무 1,200 tri·60 KiB)으로 추가한다. 단일 재질 `AbraxasEnvMat`, 정점 색, 플랫 셰이딩, Draco, `PALETTE`의 기존 색만 쓴다.
- 빌드: `"C:/Program Files/Blender Foundation/Blender 5.2/blender.exe" -b --python-exit-code 1 -P <실행 스크립트>`. 기존 `run_t031.py`를 본떠 새 키만 굽는 `run_t033.py`를 만든다.
- 런타임: 새 GLB를 `content/assets/manifest.json`과 식생 배치(`scripts/plant-groves.mjs` → `village.json`, `client/src/scenes/nature-scenery.ts`)에 넣어, 가까이 선 같은 종이 같은 모델이 되지 않게 섞는다. 드로콜이 늘지 않도록 지금처럼 합친 메시에 넣는다.
- 합격 기준: `node scripts/check-abraxas-assets.mjs` 오류 0, `client/`의 `npm run build`와 `npm run check:size`(배포 10 MB 이내, 지금 7.56 MB) 통과, 입구·호숫가 전후 캡처에서 반복이 줄어 보인다.

### C. 초상화 표정 (Nano Banana 3, 최대 4번)

대화 초상화 12장 가운데 토르스(`tors`)와 셀렌(`selen`)이 엄하게 보인다. 표정이 답을 평가하는 것처럼 읽히면 측정에 영향을 주므로 **무표정에 가까운 차분한 얼굴**로 바꾼다. 웃는 얼굴도, 찡그린 얼굴도 아니다.

- 지금 초상화는 `assets/source/concepts/characters-v3/build_portraits.py`가 정면 원화에서 잘라 만든다. 걷는 그림 카드(`build_cards.py` 산출물)는 바꾸지 않는다. 초상화만 바꾼다.
- 방법: 지금 초상화(또는 정면 원화의 머리·어깨)를 참조 그림으로 주고 Nano Banana 3로 **표정만** 고친 그림을 인물당 1장 만든다. 그림체·색·옷·머리 장식·빛 방향(좌상단 앞)·`#00FF00` 단색 배경은 그대로. 그림 속 림 라이트와 바닥 그림자 금지(`art-bible.md` 6절).
- `build_portraits.py`에 "이 인물은 초상화 전용 원본을 쓴다"는 덮어쓰기 경로를 코드로 넣고, 스크립트로 192px WebP를 다시 굽는다. 12장 합계 200,000 B 이내(지금 91,514 B).
- 생성한 그림마다 프롬프트·모델·후처리를 원본 옆 `README.md`에 적는다.
- 작은 정령 둘이 같은 초상화를 쓴다는 지적이 있다. `client/src/ui/speaker-portrait.ts`의 대응표를 보고 어느 둘인지, 그림을 새로 만들어야 하는지(생성 횟수가 더 든다) 확인만 해서 질문으로 올린다. 이번에 새로 만들지는 않는다.
- `client/src/ui/speaker-portrait.ts`의 표시 규칙(내레이션·주인공 줄은 비움, npc 없는 측정 문항은 선택지 동안 숨김)은 바꾸지 않는다.
- 합격 기준: `_check/portraits.png`에서 두 얼굴이 다른 10장과 같은 그림체로 보이고 표정이 차분하다. `node scripts/check-abraxas-assets.mjs` 통과.

## 5. 끝낼 때 돌릴 검사

`client/`에서 `npm run typecheck && npm test && npm run build && npm run check:size`, 저장소 루트에서 `node scripts/check-abraxas-assets.mjs`, `node scripts/check-village-reach.mjs`, `npm run check:scoring`. 실패한 검사는 통과로 적지 않는다. E2E는 Claude가 돌린다.

## 6. 보고 형식

`docs/reviews/2026-12-12-asset-polish/REPORT.md`에 한국어로 쓴다.

1. 작업별(A·B·C) 한 일, 바꾼 파일, 전후 캡처 경로
2. 실행한 검사와 결과(실패는 출력 그대로), 전후 삼각형·드로콜·배포 크기 수치
3. 시작·끝의 `agy usage` 수치, 이미지 생성 횟수
4. 하지 못한 것과 이유, 측정하지 못한 것
5. 사람에게 물을 질문

## 7. 결과 (2026-12-12, 메인 세션 기록)

agy 보고서: 브랜치 `art/asset-polish-agy`의 `docs/reviews/2026-12-12-asset-polish/REPORT.md`.

| 작업 | 결과 | 어디에 |
| --- | --- | --- |
| A 바닥 | 끝남. 서고·대장간은 차이가 뚜렷, 광장은 차이가 작음 | PR #192 |
| B 변형 모델 | 끝남. `bush-tall`, `bush-spread`, `tree-young-twin`, `tree-young-lean`. Blender 빌드 1번 | PR #192 |
| C 초상화 표정 | 못 함. 첫 이미지 호출에서 HTTP 429(초기화까지 42시간). 덮어쓰기 경로만 추가 | PR #192(경로만), 그림은 후속 PR |

- 한도: Gemini 주간 24% → 22%, 이미지 생성 시도 1번·성공 0번.
- 지시문의 `node scripts/check-abraxas-assets.mjs`는 틀린 경로였다. 맞는 경로는 `node client/scripts/check-abraxas-assets.mjs`.
- 메인 세션 검증: 전후 캡처 직접 확인, E2E `ko a-auto`·`en a-auto` 통과, CI 8/8.

agy 질문에 대한 사람 답(2026-12-12)과 후속:

1. 광장 엔딩 자리 → "작은 나무 보다는 빛의 꽃을 세워줘. 첨부 이미지 처럼", 이어서 "키 낮추고 더 크게. 그리고 이쁘게!" → 브랜치 `art/plaza-light-flower`(graphic-designer 하위 에이전트, 3차까지).
2. 작은 정령 둘 초상화 분리 → "ㅇㅇ 나눠" → 브랜치 `feat/little-sprite-portraits`(game-engineer 하위 에이전트).
3. 토르스·셀렌 표정은 한도가 풀린 뒤 별도 PR → "ㅇㅇ 그렇게해".

지금 상태와 남은 일은 `docs/memory/status.md`의 T034 항목을 본다.
