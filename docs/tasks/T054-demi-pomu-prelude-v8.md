# T054 · 데미 말티즈 재설계, 포무 구름 털·얼굴 개선, 오프닝 prelude-v8 교체

2026-12-26 · 브랜치 `feat/t054-demi-pomu-prelude-v8` · 분리 세션 독립 검수 및 완주 E2E 통과 (커밋·병합·배포 전)

사용자가 실제 반려견(말티즈) 인상을 바탕으로 데미 재설계를 요청한 작업을 중심으로, 포무의 35° 시야 가독성·구름 털 품질 개선과 오프닝 시네마틱 `prelude-v8`·링크 미리보기 `og.jpg` 교체를 함께 마무리했다. [별의 아이](../../client/src/scenes/turn-player.ts), 나머지 NPC GLB 12종, 나머지 초상화 14장, `sprites/`, `content/`, `server/`는 건드리지 않았다.

## 역할 분담과 제작 범위

- **데미 재설계 (`demi.glb`, `portraits/demi.webp`)**: 짧은 하이셋 접힌 삼각형 복슬 귀, 둥근 어두운 구슬 눈, 분홍 혀가 보이는 복슬한 흰 주둥이, 머리보다 낮은 깃털 꼬리를 반영했다. GPT Astra 6.3이 시안 3종(사용자 A안 선택)과 1024×1024 8방향 정투영 시트(`front`, `front-left`, `left`, `back-left`, `back` 및 좌우 대칭)를 만들었다. Opus 5.6이 8방향 복슬 말티즈 GLB(**8,714삼각형, 80,896 B**, `tailTopY 0.577`, 얼굴 UV 39.95%, 메시 오류 0, 어두운 털 테두리 0, `bake_demi.py`에서 앞다리 안쪽 텍스처 번짐 복원)와 192×192 투명 초상 `portraits/demi.webp`(**8,838 B**, [speaker-portrait.test.ts](../../client/src/ui/speaker-portrait.test.ts)에 sha256 고정)를 제작했고, [actor-models.ts](../../client/src/scenes/actor-models.ts)의 `ACTOR_FIT.demi.top`을 `0.42`(별의 아이 키의 약 56%)로 맞췄다.
- **포무 구름 털·입체 얼굴 개선 (`pomu.glb`)**: 214개의 작은 구슬을 걷어내고 연속된 13파츠 실크 구름 양털과 매끈한 구름 꼬리로 다시 만들었다. 정수리 털 왕관을 다듬어(`wool/face` 비율 `1.35 → 0.70`) 입체적인 뺨·양 주둥이·하트 코·눈을 조각하고, 눈 띠 곡률을 완만하게 펴 마을 35° 부감 시점의 속눈썹 기울기를 `-2.5° / -2.9°`로 낮췄다(**8,060삼각형, 74,080 B**, `ACTOR_FIT["char-b"].socket = [0.009, 0.237, 0.250]`, [actor-models.ts](../../client/src/scenes/actor-models.ts)에서 숨김 씨앗 양털 비율 색조를 보정).
- **오프닝 `prelude-v8` 및 `og.jpg`**: Opus 5.6이 Blender 5.3.1 Cycles Metal GPU(32샘플, OIDN)로 `prelude-v7*`를 대체했다. `prelude-v8.mp4`(**8,436,380 B / 8.05 MiB**, 24.000초, 576프레임, 1280×720, 24fps, H.264 High yuv420p, `smpte170m`, `colrnclx`, `moov` 선두 배치, AAC 48kHz 스테레오), `prelude-v8-meeting.webp`(**53,352 B**, 앉은 데미 엉덩이가 거울 바다에 `-4..+1mm` 안으로 접지), `prelude-v8.png`(**274,022 B**), `prelude-v8-credits.txt`(**636 B**, UTF-8 BOM), 디노이즈된 `og.jpg`(**89,480 B**, 1200×630)를 교체했다. 원본 스크립트는 [assets/source/cinematics/prelude-v8/](../../assets/source/cinematics/prelude-v8/)에 저장했고, [render-prelude.mjs](../../scripts/render-prelude.mjs)는 `--version 8`을 기본으로 하되 `public/`에서 `v7`이 제거된 뒤에도 재현되도록 `carry()`에 git 보관본 `v7` 폴백을 넣었다.

## 분리 세션 독립 검수 (Opus 5.6)

제작 세션과 완전히 분리된 별도 세션 Opus 5.6이 각 항목을 독립 판정했다.

- **포무**: **PASS** (종합 **9.0/10** — 35° 눈 9.0, 0° 닮음 9.0, 구름 털·꼬리 9.0, 얼굴 입체 8.5, 비율 8.5)
- **데미 8방향 복슬 말티즈**: **PASS** (종합 **8.4/10** — 통합 검수에서 앞다리 안쪽 번짐 복원 확인 완료)
- **마을 통합**: **PASS** (차단 결함 0건)
- **`prelude-v8` 및 `og.jpg` 최종 재검수**: **PASS** (이전 차단 3건 — 앉은 자세 접지, `v7` 제거 후 재현성, 복슬 털 텍스처·범프 — 모두 해소 독립 확인, 576프레임 전체 노이즈 프레임 0건)

## 확인

| 구분 | 항목 | 결과 |
| --- | --- | --- |
| 통과 | 에셋 검사 | `check-abraxas-assets.mjs` — 오류 0, 인물 GLB 14종 합계 **1,132,660 / 1,300,000 B**(`demi.glb` 80,896 B, `pomu.glb` 74,080 B), 초상 15장 합계 **117,800 / 200,000 B** |
| 통과 | 빌드 · 묶음 크기 | `npm --prefix client run build && npm --prefix client run check:size` — `dist` **9.92 / 10.00 MiB**, `cinematics` **8.36 / 13.00 MiB** |
| 통과 | 타입 검사 · 단위 · 스크립트 테스트 | `typecheck`, 클라이언트 단위 **68파일 874개**, 스크립트 테스트 **19/19**(`render-prelude.test.mjs`, `e2e-play.test.mjs`) |
| 통과 | 이름 · 대사 · 채점 · 동선 · 서버 | `check-visible-names`, `check-dialogue`, `check:scoring`, `check:actors`, `check-village-reach`, `go vet ./...`, `go test ./...`(5개 패키지 전체) |
| 통과 | 실제 게임플레이 완주 E2E (Chrome headless) | `ko a-auto`: **42/42**, `reached: true`, 앱 오류 0, 비정상 응답 0, 포인터 불일치 0, 그리기 호출 **54–112**. `en b-manual`: **42/42**, 터치 4/4 에피소드, `reached: true`, 앱 오류 0, 비정상 응답 0, 포인터 불일치 0, 그리기 호출 **54–117** |
| 실패 | 없음 | — |
| 미실행 · 미측정 | 실기기 · 청취 · 심리 검토 · 취약점 · 배포 | 실기기(iOS Safari 포함) 재생·FPS·발열, 브라우저 실제 오디오 청취, 심리 검토(측정·대사 변경 없음), `govulncheck`(서버 무변경), 원격 푸시·배포 |

## 비차단 후속 항목

- `dist` 여유가 **0.08 MiB**다. 다음 에셋을 추가하기 전에 예비 절차형 인물 코드를 정리해야 한다.
- 3× 확대에서 포무 숨김 씨앗 발등이 약간 겨자색으로 보인다.
- `check_frames.py`는 노이즈 프레임이 감지돼도 종료 코드 `0`을 반환한다.
- 16.9–17.0초 구간에서 데미 앞발이 자라나는 디딤돌 가장자리를 잠시 걸친다.
