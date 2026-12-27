# T053 · 새로 조각한 인물 14명

2026-12-25 · 브랜치 `feat/t053-clean-sculpt-cast` · 독립 검수 및 완주 E2E 통과, `main` 병합 대기 (커밋·배포 전)

T052의 복셀 뭉침, 녹아내린 소품, 흐릿한 눈을 바로잡기 위해 별의 아이를 뺀 NPC 14명(`sola`, `pomu`, `selen`, `tors`, `demi`, `hearth`, `wisp`, `garland`, `archive`, `anvil`, `shore`, `drifter`, `little-a`, `little-b`)의 GLB를 부품별로 새로 조각한 텍스처 메시로 교체했다. [별의 아이](../../client/src/scenes/turn-player.ts), 12월 16일 대화 초상(`portraits/*.webp`), 스프라이트(`sprites/*.webp`), `content/`, `server/`는 건드리지 않았다.

## 제작 및 검수 파이프라인

- GPT Astra 6.3이 1024×1024 초상 고정 개별 정투영 시트를 렌더했다.
- Opus 5.6이 얼굴 우선 UV(아틀라스의 35~42%)와 정면 초상 눈 투영을 적용해 깔끔한 파라메트릭 3D 메시 14종을 새로 조각했다.
- 제작 세션과 완전히 분리된 별도 세션 Opus 5.6 독립 검수자가 14명 개별 검수(14/14 PASS)와 실제 마을 통합 검수(PASS, 블로커 0건)를 수행했다.

## 바뀐 것

- GLB 14종은 768×768 WebP와 Draco로 압축했다. 각 6,768~8,999삼각형, 32~94 KB, 합계 1,124,560 / 1,300,000 B다.
- 코드 및 테스트는 [actor-models.ts](../../client/src/scenes/actor-models.ts), [turn-figure.ts](../../client/src/scenes/turn-figure.ts), [actor-models.test.ts](../../client/src/scenes/actor-models.test.ts) 세 파일을 수정했다.
- 새 몸은 부품이 나뉘어 있다. [actor-models.ts](../../client/src/scenes/actor-models.ts)의 `poseParts()`가 상자 안에 온전히 들어오는 부품만 옮긴 두 번째 몸(`posed`)을 만든다. 정점 버퍼만 늘고 그리기 횟수는 그대로다.
- 셀렌(`char-c`): 모노클 소켓을 `[-0.054, 0.547, 0.082]`(`-X`, `portraits/selen.webp`와 1:1 일치)로 옮겼다. T052 좌표는 새 얼굴보다 0.15 앞에 떠 있었다.
- 토르스(`char-d`): 종을 들 때 `poseParts()`가 빈팔을 앞으로 58°(1.02 rad) 들어 `[0.166, 0.362, 0.285]`에 맞춘다. 늘어뜨린 손은 바닥에서 0.2 높이라 길이 0.34인 종이 바닥에 닿았다.
- 포무(`char-b`): 새싹 소켓을 `[0.008, 0.234, 0.241]`로 옮겼고, 씨앗을 숨길 때(`uStoryLight`) `poseParts()`로 튀어나온 잎을 털 안쪽으로 넣는다.
- 파일에는 맞닿아 안 보이는 면이 빠져 있다. 옮긴 몸에는 뒤집힌 면을 더해 구멍을 막는다.
- 회귀 테스트 3개([actor-models.test.ts](../../client/src/scenes/actor-models.test.ts))가 실제 Draco GLB를 풀어 세 위치를 확인한다. 독립 검수자가 세 좌표를 각각 T052 값으로 되돌려 변이 검증한 결과, 셀렌·토르스는 테스트가 실패하지만 포무는 이전 좌표가 새싹과 가까워 근접 임계값(`< 0.03`)을 그대로 통과한다.

## 알려진 한계 및 비차단 후속 관찰

- 토르스 종을 든 팔 아래 겹친 면이 비어 있어 뒷면 보정 시 근접(`bell-zoomR`)에서 이색 조각이 보인다. 실플레이 844×390 화면에서는 약 3×7 CSS px 수준이다.
- 포무 씨앗 숨김 시 가슴 덮개 색조가 다소 평면적이라 추후 완화할 수 있다.
- 데미는 꼬리가 머리보다 높아 전체 높이를 맞추므로 정면 몸 폭이 T052보다 약 15% 작다(독립 검수 허용 판정). 앉기 자세 앞발의 미세 부유(T052부터 존재)와 관절·눈꺼풀 부재는 알려진 한계다.
- `dist` 여유는 0.08 MiB다. 다음 에셋을 추가하기 전에 예비 코드 조형을 정리해야 한다.

## 확인

| 구분 | 항목 | 결과 |
| --- | --- | --- |
| 통과 | 에셋 검사 | `node client/scripts/check-abraxas-assets.mjs` — 오류 0, 14/14 Draco GLB 해독, 각 6,768~8,999삼각형, 합계 1,124,560 / 1,300,000 B(32~94 KB) |
| 통과 | 빌드 · 묶음 크기 | `npm --prefix client run build && npm --prefix client run check:size` — `dist` 9.92 / 10.00 MiB, 오프닝 영상 `cinematics` 8.09 / 13.00 MiB(별도) |
| 통과 | 타입 검사 · 단위 테스트 | `npm --prefix client run typecheck`, `npm --prefix client test` — 68개 파일, 874개 통과 |
| 통과 | 이름 · 대사 · 채점 · 동선 · 서버 | `check-visible-names.mjs`, `check-dialogue.mjs`, `npm run check:scoring`, `check-village-reach.mjs`, `go vet ./...`, `go test ./...` 모두 통과 |
| 통과 | 분리 세션 독립 검수 | Opus 5.6 개별 14/14 PASS 및 마을 통합 최종 PASS (블로커 0건; G1 중립성 · G2 시각 품질 · G3 번들 용량 · 코드 감사 완료, 데미 크기 허용) |
| 통과 | 실제 게임플레이 완주 E2E (Chrome headless) | 앱 오류 0 · 비정상 응답 0 · 포인터 불일치 0. `ko a-auto`: 42/42 응답, `reached: true`, 4개 에피소드 완주, 그리기 호출 84~128회. `en b-manual`: 42/42 응답, 터치 4/4 에피소드, `reached: true`, 4개 에피소드 완주, 그리기 호출 55~132회 |
| 통과 | 실제 `dist` 첫 화면 | GLB 14/14 로드, 콘솔 경고 0 |
| 실패 | 없음 | — |
| 확인 자료 | 미추적 `.e2e/` | `t053-compare.html`, `t053-cast-grid.png`, `t053-village-shots/` |
| 미실행 · 미측정 | 실기기 · 심리 검토 · 취약점 검사 · 배포 | 실기기(iOS Safari 포함) FPS·로딩·발열, 심리 검토(측정·대사 변경 없음), `govulncheck`(서버 무변경), 원격 푸시·배포 |
