# T052 · 텍스처 GLB 인물 14명

2026-12-25 · 브랜치 `feat/t052-textured-glb-cast` · 배포하지 않음

별의 아이(`player`)를 뺀 14명의 몸을 원화에서 복원한 텍스처 GLB로 바꿨다. [별의 아이 조형](../../client/src/scenes/turn-player.ts), 12월 16일 대화 초상(`portraits/*.webp` 15장, 바이트 동일), 원화 아틀라스, 측정 문항과 대사는 그대로다.

## 바뀐 것

- T051 되돌림 뒤 GPT Astra 6.3 8방향 참조 시트를 만들고, M2 Mac 로컬에서 Depth-Anything-V2-Small 깊이 조각으로 8방향 복원·UV 베이킹한 14개 메시를 768×768 WebP와 12-bit Draco GLB로 최적화했다(`client/public/assets/abraxas/actors/*.glb`, 각 8,600삼각형, 합계 1,037,980바이트).
- [actor-models.ts](../../client/src/scenes/actor-models.ts)가 GLB 14개를 한 번만 받고, T046 조형과 키·바닥 간격을 맞춘다. 받지 못한 파일이 있으면 그 인물만 코드 조형으로 대신한다.
- `Village.load()`가 인물을 모두 받은 뒤 마을을 만든다. 첫 화면에서 몸이 바뀌어 보이지 않는다.
- 셰이더는 텍스처 색의 80%를 그대로 두고 20%만 해·하늘·바닥 빛으로 움직인다. 장면 안개를 받는다.
- 톤 매핑은 끈다. 켜고 비교하자 솔라의 주황, 포무의 금빛, 온기 정령의 분홍이 바랬다. 별의 아이의 재질도 같은 이유로 꺼져 있다.
- 걷기·숨·말하기·앉기는 몸 전체로 표현하고 가장 낮은 발을 바닥에 맞춘다. 측정 중과 동작 줄이기에서는 멈춘다.
- 셀렌의 단안경 빛, 토르스의 종, 두 작은 정령의 엽서, 물가 반영을 새 몸의 위치에 맞췄다. 포무가 씨앗을 감추면 그 자리를 털색으로 덮는다.
- Opus 5.6 독립 검수에서 발견된 동작 줄이기·동일 프레임 선택지 진입 시 이야기 빛(`uStoryLight`) 누락을 [turn-figure.ts](../../client/src/scenes/turn-figure.ts)의 `syncStoryLight()`로 수정했다. `holdForChoice()`와 `moveBody()`가 정지 상태에서도 이야기 빛을 갱신해 포무의 씨앗 은폐 등이 누락되지 않는다.
- [에셋 검사](../../client/scripts/check-abraxas-assets.mjs)가 14개 파일의 이름, Draco 해제, 삼각형 10,000개, 파일당 150 KiB, 합계 1,300,000바이트를 확인한다.

## 알려진 한계

- 물가 정령(`shore`)은 넓은 연잎 모자챙이 35° 카메라에서 졸린 두 눈의 윗부분을 가린다(8방향 원화 시트에 충실해 T046보다 눈이 덜 보임). 코드로 모자를 젖히면 텍스처가 번져 GLB 수정이 필요하다.
- 작은 정령(`little-a`)의 구슬 눈은 초상 기준에 맞춰 낮은 위치에 놓였다.
- 정적 GLB에는 관절과 눈꺼풀이 없다. 14명은 눈 깜박임이나 팔다리·꼬리 개별 동작 대신 몸 전체의 절차적 움직임을 쓴다.
- 데미가 앉으면 앞발이 바닥에서 조금 뜬다.
- `dist` 여유가 0.16 MiB다(코드 조형 폴백을 걷어내기 전까지 빠듯함).

## 확인

| 구분 | 항목 | 결과 |
| --- | --- | --- |
| 통과 | 타입 검사 · 단위 테스트 | `npm --prefix client run typecheck`, `npm --prefix client test` — 68개 파일, 871개 통과(`syncStoryLight()` 동작 줄이기·동일 프레임 선택지 진입 회귀 검증 포함) |
| 통과 | 에셋 · 이름 · 대사 · 채점 · 동선 | `check-abraxas-assets.mjs` 오류 0(GLB 14/14, 각 8,600삼각형, 1,037,980 / 1,300,000바이트), `check-village-reach.mjs`, `check-visible-names.mjs`, `check-dialogue.mjs`, `check:scoring` |
| 통과 | 서버 검사 | `cd server && go vet ./... && go test ./...` |
| 통과 | 빌드 · 묶음 크기 | `dist` 9.84 / 10.00 MiB, `cinematics` 8.09 / 13.00 MiB |
| 통과 | 독립 검수 (Opus 5.6 · G1/G2/G3) | 보호 경로 미변경, G1 선택 정지성(72프레임×11인물 드리프트 0), G3 마을 7시점 그리기 횟수 T046과 동일(67~101회), 차단 결함이던 `syncStoryLight()` 수정 및 재검증 |
| 통과 | 영어 · 터치 완주 (`en b-manual`) | `reached: true`, 42응답, 4신수(`lumi`, `moka`, `echo`, `or`) 완료, 비정상 응답 0, 포인터 불일치 0, 앱 오류 0(Chrome Crashpad/ReadPixels stderr만 존재) |
| 확인 자료 | 시각 비교 (미추적 `.e2e/`) | `.e2e/t052-compare.html`, `.e2e/t052-cast-grid.png`, `.e2e/t052-village-shots/`(740×360 · 844×390) |
| 통과 | 한국어 자동 완주 최종본 (`ko a-auto`) | `syncStoryLight()` 수정 후 최종 빌드에서 `reached: true`, 42응답, 4신수 완료, 비정상 응답 0, 포인터 오작동 0, 앱 오류 0, 드로콜 `festival 60`/`gate 77`/최대 120 (macOS Chrome Crashpad/ReadPixels stderr만 존재) |
| 미실행 | 심리 검토 · 실기기 확인 | 심리 검토, 실제 휴대전화 FPS/발열, iOS Safari WebP+Draco 재생은 미측정 |
