Claude 메인 세션(지휘)이 보내는 작업입니다. 사람 지시(2026-12-13): "astra 6.3 으로 인트로 영상 다시 만들라고 시켜." 이 세션이 `gpt-6.3-astra`로 돌고 있어 여기에 맡깁니다. 끝나면 보고만 하고 멈추세요. 검수, 코드 연결 확인, PR, 병합은 메인 세션이 합니다.

# 작업 W6: 오프닝 영상 다시 만들기 (`prelude-v6`)

목표: 게임 첫 화면 뒤에 나오는 24초 오프닝 영상을 새로 만든다. 지금 영상 `client/public/cinematics/prelude-v5.mp4`는 2026-12-05에 Blender 5.3 Cycles로 렌더했다. 그 뒤 게임 안 인물 그림, 성소 모습, 식생, 빛의 꽃, 주인공 후드와 망토가 바뀌었다. 새 영상은 지금 게임과 같은 세계로 보여야 하고, v5보다 화면 품질(조형, 빛, 카메라 움직임, 샷 사이 연결)이 나아야 한다.

사람은 "다시 만들라"고만 했고 무엇이 마음에 안 드는지는 말하지 않았다. 그러므로 먼저 v5를 직접 보고(확인용 스틸을 뽑아 보고) 약한 샷과 이유를 적은 뒤, 그 약점을 고치는 방향으로 만든다. 그 목록을 보고에 넣는다.

## 방식

- 영상 생성 모델은 쓰지 않는다. v5와 같은 코드 기반 방식이다: Blender 생성 스크립트와 `scripts/render-prelude.mjs`.
- `assets/source/cinematics/prelude-v5/build_film.py`를 `assets/source/cinematics/prelude-v6/build_film.py`로 복사해 고친다. v5 파일은 그대로 둔다. `scripts/render-prelude.mjs`가 판 번호를 받도록 고치거나 v6용 옵션을 더한다(v5 다시 만들기가 깨지면 안 된다).
- Blender: `"C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b --python-exit-code 1 -P <스크립트>`. 5.2도 설치돼 있다.
- 먼저 읽을 것: `AGENTS.md`, `assets/source/cinematics/provenance.md`(v5의 샷 구성, 시각, 인물 조형, 다시 만드는 법, 소리), `docs/design/cosmic-overhaul-canon.md` 2.2·2.3·4절, `docs/art/art-bible.md`, `docs/art/immersion-policy.md`, `.agents/rules/design-policy.md`, `.agents/rules/cross-platform.md`, `docs/memory/lessons.md`의 영상·Blender 항목. 인물 참조: `assets/source/concepts/characters-v2/`. 성소는 `content/world/village.json`과 `content/assets/manifest.json`의 환경 GLB를 쓴다(v5의 마지막 샷이 그렇게 한다).

## 내용 (샷 흐름과 소리 박자는 v5 그대로)

소리 트랙 `assets/source/cinematics/prelude-audio-v4.m4a`(24.0초)와 제목 프레임(`assets/source/cinematics/prelude-v4/title/`)을 그대로 쓴다. 길이와 박자를 지켜야 한다.

1. 0.0~5.0초: 황혼의 거울 바다와 진주 알. 심장 박동 2.2초, 4.0초에 알 속 빛이 맥동.
2. 5.0~9.4초: 금빛 균열(킨츠기)이 5.8, 7.1, 8.4초에 세 번.
3. 9.4~15.0초: 알이 연꽃처럼 열리고 별의 아이가 일어나 걷는다. 하늘이 성야로 넘어간다.
4. 15.0~20.0초: 순백 강아지 데미가 나와 별의 아이와 코를 맞댄다(16.2초 종소리, 별빛 반짝임). 데미가 앞장서고 별빛 디딤돌이 떠오른다.
5. 20.0~24.0초: 하늘 위 성소 섬과 네 신수의 성좌 빛기둥. 20.4초부터 소문자 `abraxas` 제목.

## 지켜야 할 것

- 인간 피부, 머리카락, 성별 단서 금지. 별의 아이는 진주 알껍질 후드, 밤하늘 얼굴, 별빛 두 눈이다. 게임 안 그림 카드와 같은 인물로 보여야 한다.
- 데미는 순백 무늬 없는 강아지, 매끈한 표면. 털 가닥이나 울퉁불퉁한 털 덩어리 금지(2026-11-05 사람 결정). 하트 표현 금지. 이름 공개 전이라 빛고리 없음.
- 네 신수는 성좌 빛기둥으로만 나온다. 화면 안 글자는 마지막 `abraxas` 제목뿐이다.
- 형식: 1280×720, 24fps, 24.0초(576프레임), H.264 High yuv420p, faststart, 소리 AAC. `prelude-v6.mp4`는 8.5 MB 이하.
- 산출물: `client/public/cinematics/prelude-v6.mp4`, 대기 화면용 정지 그림 `client/public/cinematics/prelude-v6.png`(300 KB 이하, v5.png와 같은 시점의 장면), `client/public/cinematics/prelude-v6-credits.txt`(v5 것을 바탕으로).
- 게임이 새 파일을 쓰도록 연결한다: `client/src/ui/cinematic.ts`, `cinematic.css`, `cinematic.test.ts`, `intro-hints.ts`, `game.ts`에서 `prelude-v5`를 가리키는 곳, `.agents/rules/design-policy.md`의 파일 이름 언급, `firebase.json`의 캐시 규칙이 이름에 묶여 있는지 확인. `client/src/ui/game.ts`는 그 문자열만 바꾼다(다른 세션 작업과 겹치지 않게). 연결을 마치면 `client/public/cinematics/prelude-v5.mp4`, `prelude-v5.png`, `prelude-v5-credits.txt`는 지운다(용량 한도 13 MB에 둘 다 들어가지 않는다). `assets/source/cinematics/prelude-v5/`의 스크립트는 남긴다.
- `assets/source/cinematics/provenance.md`를 v6 기준으로 고친다(무엇을 왜 바꿨는지, 다시 만드는 명령).
- 렌더한 프레임(`prelude-v6/out/`)은 커밋하지 않는다. `.gitignore`에 v3, v4의 out만 있으니 v5, v6도 더한다.
- 새 npm 의존성 금지. 저장소 스크립트는 Node로 쓰고 셸 전용 문법을 쓰지 않는다.
- 렌더는 오래 걸린다. 먼저 6개 시각(2.2, 7.3, 10.2, 16.25, 18.6, 23.9초)의 스틸로 구도와 인물을 확인하고, 그다음 전체 576프레임을 렌더한다. 이 기기에서는 다른 세션이 E2E를 돌리고 있어 CPU가 바쁘다. GPU(OptiX) 렌더를 쓴다.

## 작업 위치

- `git -C C:\Users\jake1\Desktop\abraxas fetch origin` 뒤 `git -C C:\Users\jake1\Desktop\abraxas worktree add .claude/worktrees/art-prelude-v6 -b art/prelude-v6 origin/main`. 메인 체크아웃에서 직접 고치지 말 것.

## 끝 조건

- `ffprobe`로 확인한 길이, 해상도, 프레임 속도, 코덱, 파일 크기.
- v5와 v6의 같은 시각 스틸 6쌍을 `docs/reviews/2026-12-13-prelude-v6/`에 저장(합계 3 MB 이하).
- worktree에서 `npm --prefix client run typecheck`, `npm --prefix client test`, `npm --prefix client run build`, `npm --prefix client run check:size` 통과(`node_modules`가 없으면 `npm --prefix client ci`). 포트 8080, 5173은 쓰지 말 것. `scripts/e2e-play.mjs`는 돌리지 말 것.
- `art/prelude-v6` 브랜치에 한국어 커밋 메시지로 커밋. push와 PR은 하지 않는다.

## 보고 형식

v5에서 찾은 약점과 v6에서 고친 방식(샷별), 지시와 다르게 된 점, ffprobe 결과, 렌더 설정과 걸린 시간, 바뀐 파일 목록, 각 검사의 실제 결과, 스틸 경로, 직접 확인하지 못한 것, 사람이 정해야 할 질문. 50줄 이내.
