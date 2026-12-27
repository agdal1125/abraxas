# 에셋 출처와 검수 상태

| 파일 | 용도 | 제작 근거 | 검수 상태 |
| --- | --- | --- | --- |
| [텍스처 인물 GLB 14종](../../client/public/assets/abraxas/actors/) | 별의 아이(`player`)를 뺀 14명의 월드 본체(`anvil`, `archive`, `demi`, `drifter`, `garland`, `hearth`, `little-a`, `little-b`, `pomu`, `selen`, `shore`, `sola`, `tors`, `wisp`) | T053의 GPT Astra 6.3 정투영·Opus 5.6 부품별 조각 GLB를 기반으로, T054에서 포무(연속 13파츠 구름 털·입체 얼굴, 8,060삼각형, 74,080 B)를 교체했고, T056에서 데미(눈 돌출 해소·안와 정밀화·초상화 클로즈업 1:1 정합, 8,956삼각형, 80,416 B, 1024×1024 WebP 1장·정면 얼굴 UV 비중 50.4%, SHA-256 `db1b302cd9e06b717b657e01b7ab947ef92f08e2a2d59174e29292a548132104`)를 재교체했다. 나머지 12종은 768×768 WebP + Draco, 합계 1,132,180 B(예산 1,300,000 B). 이전 판 파일은 git 이력에 있다 | 2026-12-26 [T056](../tasks/T056-demi-portrait-closeup.md) · 에셋·빌드·단위(874/874) 통과, 분리 세션 Opus 5.6 최종 검수 PASS(데미 9.4/10, 눈·코·입 SSIM 0.919, 전 방향 IoU ≥95.85%). [T055](../tasks/T055-demi-8dir-95pct.md)(데미 9.1/10), [T054](../tasks/T054-demi-pomu-prelude-v8.md)(포무 9.0/10, 완주 E2E 각 42/42), [T053](../tasks/T053-clean-sculpt-cast.md)(14명 교체)은 이전 기준. T056 완주 E2E·실기기 확인 대기 |
| [15명 조형](../../client/src/scenes/turn-figures.ts) · [별의 아이](../../client/src/scenes/turn-player.ts) · [재질](../../client/src/scenes/turn-rig.ts) | 별의 아이 본체 유지 및 나머지 14명의 GLB 로드 실패 폴백 | [별의 아이](../reviews/2026-12-20-silhouette/star.html)는 유지했다. [이전 초상과 전신 시트](../reviews/2026-12-24-cast/index.html)로 Claude CLI Opus 5.6이 다른 14명의 Three.js 메시를 다시 만들었다. [정점 음영](../../client/src/scenes/visibility/) 16개 합계 60,950바이트 | 2026-12-24 T045 · [조형, 동작, 대화 방향](../qa/2026-12-24-claude-cast.md) 검수 통과. 2026-12-25 T052에서 별의 아이 외 14명은 GLB로 전환(폴백 유지) |
| [마을의 식생과 바위 19종](../../assets/source/environment/provenance.md) | 나무 6종·관목 3종·바위와 자갈 3종·풀 2종·꽃 5종 | 기존 Blender 생성기와 정점 색, 지면의 작은 풀은 64×64 절차형 질감 한 장을 공유 | 2026-12-21 T040 [마을 비교](../reviews/2026-12-20-silhouette/village.html). GLB 107,728바이트, 최종 인상 확인 대기 |
| [거울 바다에서 깨어나는 별의 아이](../../client/public/cinematics/prelude-v8.mp4) | 게임 도입 24초, [대기 화면](../../client/public/cinematics/prelude-v8.png)과 [정지 화면](../../client/public/cinematics/prelude-v8-meeting.webp), [한영 소리 출처](../../client/public/cinematics/prelude-v8-credits.txt) | 승인된 T056 데미(`demi.glb`, SHA-256 `db1b302c...`) 기준으로 `prelude-v8/{build_film.py,unwrap.py}`를 패치해 재렌더링·교체했다([출처 기록](../../assets/source/cinematics/provenance.md)). `prelude-v8.mp4` 8,432,943 B(8.04 MiB, 1280×720, 24fps, 576프레임, AAC-LC `-24.3 LUFS`), `prelude-v8-meeting.webp` 51,146 B(388번 프레임), `prelude-v8.png` 274,022 B(v7 동일 유지) | 2026-12-26 [T057](../tasks/T057-prelude-v8-t056-demi.md) · 분리 세션 Opus 5.6 독립 검수 PASS(9.0/10, 0~575 노이즈·누락 0건, 15.0초 컷 경계·재현 렌더·접지 검증 완료; [T054](../tasks/T054-demi-pomu-prelude-v8.md) 초판 대체). 실기기 재생·청취 대기 |
| [고요한 물결](../../assets/source/marketing/first-light/README.md) | 오프닝 24초와 소개 영상 30초, 성소의 음악과 잔물결·모티프 | [자체 합성](../../assets/source/marketing/first-light/score.mjs) · [마을 악보](../../client/src/ui/village-score.ts)와 [보조 합성음](../../client/src/ui/sfx.ts) | 2026-12-23 T042 · [재생과 청취](../qa/2026-12-23-sound.md). 실기기 청취 대기 |
| [효과음 15종과 영어 내레이션](../../assets/source/audio/README.md) | 걸음·별모래·물건 접촉·유리·돌 공명(`foley.mp3`), 선택형 영어 내레이션(`narration-en.mp3`) | OpenAI Sound(`generate_audio`·VoiceCaster `extend_audio`) + FFmpeg 9.0.2 편집([설정 기록](../../assets/source/audio/prompts.json)). `foley.mp3` 120,729 B(96 kbps, −32.63 LUFS), `narration-en.mp3` 112,371 B(80 kbps, −23.35 LUFS) | 2026-12-24 T050 · AI 생성 음성 고지 문구 반영. 한국어 내레이션 녹음과 실기기 음량 균형 청취 대기 |
| [별의 아이와 데미의 첫걸음](../reviews/2026-12-27-t059/index.html) | 플레이 영상 60fps, 예고편 30fps. 각 30초, 한국어, 1920×1080, 스테레오 | [촬영과 음향](../../assets/source/marketing/starlit/README.md) · 게임 실황과 오프닝 v8 무대, 마을 모델, 마을 연주와 〈고요한 물결〉, 게임 효과음 | [T059](../tasks/T059-play-trailer.md) · 게임 배포 파일과 분리. 공개 전 확인 대기 |
| [마을에 온 별의 아이 30초](../reviews/2026-12-22-assets/index.html#memory) | 한국어, 1920×1080, 30fps, 스테레오 | [12월 24일 재촬영·연출·악보](../../assets/source/marketing/first-memory/README.md) · [이전 소개 영상](../reviews/2026-12-22-assets/index.html#film) | T044 · 900프레임. 게임 배포 파일과 분리. 공개 전 확인 대기 |
| [성소의 빛꽃과 건물 5종](../../assets/source/environment/asset-metadata.json) | 성소 산책로와 성좌의 마당, 기슭·마당·화로·서고의 돔과 공방 시계 | [Blender 생성기 부분 빌드 기록](../../assets/source/environment/provenance.md) · 기존 팔레트·치수·충돌 유지 | 2026-12-20 T039 [실제 장면 비교](../reviews/2026-12-20-character-finish/README.md) · 인상 확인 대기 |
| [성소의 하늘](../../client/src/scenes/sky.svg) · [원경](../../client/src/scenes/nature-backdrop.ts) | 길 끝에 보이는 남보라 하늘과 흩어진 껍질 | SVG로 직접 그린 별빛과 Three.js 입체 조각 | 2026-12-20 T039 [성소 외곽](../reviews/2026-12-20-character-finish/README.md) |
| [기억의 문](../../client/src/scenes/gate-light.ts) | 모인 조각과 문 안쪽 별빛 | 절차형 셰이더와 인스턴스 메시. 측정과 동작 줄이기에 따라 정지 | 2026-12-20 T039 [통과 장면](../reviews/2026-12-20-character-finish/README.md) |
| [wordmark.svg](../../client/src/ui/wordmark.svg) | 첫 화면의 게임 이름 | 오프닝 v6의 둥근 소문자 인상에 맞춰 네 갈래 별빛과 궤도를 직접 작도한 SVG. 별도 이미지·폰트 요청 없음 | 2026-12-20 T039 [시작 화면 비교](../reviews/2026-12-20-character-finish/README.md) |
| [first-memory.svg](../../client/public/assets/abraxas/ui/first-memory.svg) | 서장 선택을 저장한 뒤 독백 옆에 한 장씩 표시 | [직접 그린 석판 여섯 점과 묶는 순서](../../assets/source/concepts/first-memory/first-memory-v1.prompt.md) | 2026-12-19 승인. 좁은 화면은 독백만 표시 |
| [화자 14명의 초상화 15장](../../client/public/assets/abraxas/portraits/) | 대화와 해당 화자의 측정 상황에서 64·88px | [12월 16일 원본](../reviews/2026-12-24-cast/portraits-1216/) 12명(포무 두 상태 포함), 기존 별의 아이, T054에서 다시 그린 데미(`demi.webp`, 8,838 B, sha256 고정) | 2026-12-26 [T054](../tasks/T054-demi-pomu-prelude-v8.md) · 192×192 투명 WebP 합계 117,800 B. 포무 두 파일은 같은 원본을 쓴다. |
| `client/public/assets/abraxas/environment/{log,bread-crate,barrel,book-stack,tool-rack,bench,fence,streetlight,mushroom,well,signboard,smithy}.glb` | 성소 필드 전역(타이틀 배경 포함): 별광석 받침, 별모래 접시, 수정 화분, 기록석 돌무더기, 태엽 아치, 초승달 좌대, 성좌 줄, 성좌 등롱, 수정 새싹, 빛샘 제단, 별자리 비석, 시간의 모루 | 생성 모델 없음. `assets/source/environment/build_environment.py` 부분 빌드(2026-12-05). 전후 화면 `docs/reviews/2026-12-05-astral-props/` | 사람 확인 대기 (`art/astral-props`) |
| [포무의 공예 9종](../../assets/source/moka-errand/provenance.md) | 온기 바구니, 진열대, 구름과자, 꿈씨앗, 별빛 받침대 등 | Blender 5.3 · 삼각형 3,472개, GLB 합계 40,980바이트 | 2026-12-23 T041 · [손 접촉과 보행](../reviews/2026-12-22-assets/index.html#cargo) 검수 통과. 사람 확인 대기 |
| [솔라의 공예 9종](../../assets/source/residents-errands/lumi/provenance.md) | 안내문 묶음, 울림 소라, 별실 실패, 새로 만든 들판 재료, 별자리 악보, 장식판과 세 모양 장식 | Blender 5.3 · 삼각형 5,592개, GLB 합계 57,804바이트 | 2026-12-23 T041 · [손 접촉과 보행](../reviews/2026-12-22-assets/index.html#cargo) 검수 통과. 사람 확인 대기 |
| [첫 거울의 동물 별자리 16종](../reviews/2026-12-27-t061/index.html) | 엔딩의 첫 거울과 1080×1350 저장 카드 | [별자리](../../client/src/ui/emblems.ts)에 맞춰 [유리의 윤곽과 면](../../client/src/ui/star-glass.ts)을 직접 그린다. 그림 파일을 추가로 불러오지 않는다. | [T061](../qa/2026-12-27-t061-first-mirror.md) · 한영 저장 카드 32장과 게임 화면 대조 |
| [솔라의 심부름 결과](../../client/src/scenes/lumi-craft.ts) | 빛리본, 별꽃줄, 의식 카드 두 장과 별엽서 | 기존 받침대와 실타래에 새로 조형한 입체 장식을 얹는다. 두 제단은 빈 상판부터 모서리를 얇은 금테로 두른다. 한 개당 최대 800삼각형, 엽서 두 장은 같은 조형과 재질을 공유 | 2026-12-23 T041 · [여섯 가지 행동 전후](../reviews/2026-12-22-assets/index.html#errands) 검수 통과. 사람 확인 대기 |
| [셀렌의 공예 2종](../../assets/source/residents-errands/echo/provenance.md) | 별자리 기록석, 서가 작업판 | Blender 5.3 · 삼각형 1,392개, GLB 합계 15,132바이트 | 2026-12-23 T041 · [손 접촉과 보행](../reviews/2026-12-22-assets/index.html#cargo) 검수 통과. 사람 확인 대기 |
| [토르스의 공예 9종](../../assets/source/residents-errands/or/provenance.md) | 별모래 항아리 두 상태, 모래 더미, 태엽 정비판과 바퀴 셋, 수정 종, 등불 도해 | Blender 5.3 · 삼각형 6,296개, GLB 합계 61,304바이트 | 2026-12-23 T041 · [손 접촉과 보행](../reviews/2026-12-22-assets/index.html#cargo) 검수 통과. 사람 확인 대기 |
| `client/public/assets/abraxas/sprites/*.webp` 15장 | 원화 대조와 기존 이미지 호환 | v2 원화와 [v3 가이드·후처리](../../assets/source/concepts/characters-v3/build_cards.py) | 2026-12-06 파일럿 3체 승인. 월드 조형은 T036에서 교체 |
| `sprites/player.webp`·`sprites/demi.webp`의 걷기 줄(아래 네 줄) | 그림 카드 시기의 주인공·데미 보행 4프레임(정면·옆·뒤). 원본 `assets/source/concepts/characters-v2/poses/{player,demi}/walk-{front,side,back}.png` | agy CLI `gemini-4-neon-high`(Gemini 4 Neon), 2026-12-05. 프롬프트 전문은 각 폴더 `README.md`. 주인공 옆 그림은 생성 뒤 좌우 반전, 정면 3번 그림도 반전. 뒷모습 3번 그림은 1번의 반전(주인공은 다리만) | 사람 확인 대기 (`fix/card-figures-clean`) |
| [게임 링크 미리보기](../../client/public/og.jpg) | 1200×630 JPEG · 거울의 바다 앞 별의 아이와 데미 | 승인된 T056 데미 기준으로 [오프닝 v8 제작 스크립트](../../assets/source/cinematics/prelude-v8/build_og.py)로 64샘플 디노이즈 재렌더(87,152 B, 한도 120 KB) | 2026-12-26 [T057](../tasks/T057-prelude-v8-t056-demi.md) · 분리 세션 Opus 5.6 독립 검수 PASS(9.0/10, 재현 렌더 70.3 dB, 정체성·접지·금지 문구 없음 확인). 사람 확인 대기 |

제작 기록과 배포 예산은 [아트 바이블 6절](art-bible.md#6-소스와-배포)을 따른다. 검수 대기와 사람 승인을 구분한다.

## 화자 초상화 다시 만들기

게임의 화자 초상은 데미(`portraits/demi.webp`, T054에서 말티즈 재설계본으로 교체해 sha256 고정)를 뺀 나머지 NPC 12명이 한국 시각 12월 16일 최종판 `748ee38`의 투명 WebP를 그대로 쓴다. 별의 아이는 이 판에 초상이 없어 현재 파일을 유지한다. 포무의 보고와 마지막 인사에 쓰이는 `portrait:pomu-tucked`도 같은 원본이다. [화자별 검사](../../client/src/ui/speaker-portrait.test.ts)가 게임 파일과 보관 원본(데미는 sha256)을 비교한다.

[3D 촬영 구도](../../client/scripts/render-portraits.mjs)와 [화자 명단](../../client/src/ui/speaker-portrait.ts)은 근접 검수용이다. 960px로 그린 인물을 192px로 줄여 표정과 특징을 대조한다. 게임은 WebP를 표시하므로 대화마다 3D 장면을 추가로 그릴 필요가 없다.

인물의 정점이 바뀌면 저장소 루트에서 먼저 `npm --prefix client run bake:actors`를 실행한다. 192방향에서 정점마다 가려진 정도를 계산해 한 바이트로 기록한다. 데미는 선 자세와 앉은 자세를 따로 굽는다. `npm --prefix client run check:actors`로 조형과 음영의 일치를 확인한다.

저장소 루트에서 개발 서버를 띄우고, 다른 터미널에서 촬영 명령을 실행한다. Chrome·Edge·Chromium 경로는 필요할 때 `ABRAXAS_BROWSER`로 지정한다.

```sh
node scripts/dev-play.mjs 5291 8291
```

```sh
node scripts/capture-dialogue-portraits.mjs http://127.0.0.1:5291 .staging/portraits --render
```

검수 이미지는 지정한 출력 폴더에만 둔다. 눈·귀·뿔·소품을 초상과 전신 원화에 대조한 뒤 마을 모델을 수정한다. `node client/scripts/check-abraxas-assets.mjs`와 클라이언트 테스트를 실행하고 실제 대화와 선택에서 64·88px로 확인한다. 옛 `build_portraits.py`는 보관된 그림의 복원용이다.
