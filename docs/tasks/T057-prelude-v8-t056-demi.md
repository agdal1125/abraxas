# T057 · 승인된 T056 데미 기준 오프닝(`prelude-v8`) 및 링크 미리보기(`og.jpg`) 재렌더링

2026-12-26 · 워크트리 `/tmp/abraxas-t057` · 분리 세션 독립 검수 PASS (9.0/10) · 실기기·완주 E2E·배포 전

승인된 [T056 데미](T056-demi-portrait-closeup.md)(`demi.glb`, SHA-256 `db1b302c...`) 기준으로 오프닝 영상(`prelude-v8.mp4`, `prelude-v8-meeting.webp`)과 링크 미리보기(`og.jpg`)를 재렌더링·교체했다. `assets/source/cinematics/prelude-v8/{build_film.py,unwrap.py}`에 T056 데미의 체형·단일 매니폴드 꼬리·1024 텍스처 대응 패치를 반영하고, 작업 중 발생한 임시·중간 산출물을 정리해 디스크 용량을 확보했다.

## 산출물

- `client/public/cinematics/prelude-v8.mp4`
  - **8,432,943 B** (`8.04 MiB`, 한도 `8.5 MiB`)
  - 24.000초, 576프레임, 1280×720, 24fps, H.264 High, `yuv420p`, `smpte170m`, AAC-LC 48kHz 스테레오(`-24.3 LUFS`), `moov` faststart
  - SHA-256: `6294a370cd03c99e687512084f54c0dfb6cf42fbd28118e14a767dbc78c20a52`
- `client/public/cinematics/prelude-v8-meeting.webp`
  - **51,146 B**, 1280×720 (388번 프레임)
  - SHA-256: `0348028019cb8cdea074fde2699268b3ff382f2d49d0f4f5a3c176ccef84550c`
- `client/public/cinematics/prelude-v8.png`
  - **274,022 B** (기존 v7 알 포스터와 바이트 동일 유지)
- `client/public/og.jpg`
  - **87,152 B** (1200×630, 64샘플 디노이즈, 한도 `120 KB`)
  - SHA-256: `331434ed90e0d207820f134895ee22de1f3b5e894891e6b4f5df944ecccbbce8`
- `assets/source/cinematics/prelude-v8/{build_film.py,unwrap.py}`
  - T056 데미 단일 매니폴드 꼬리(표면 거리 분리) 및 `1024×1024` 텍스처 대응
  - 몸길이(`Z=1.114`) 기준 앉은 자세 접지 보정(발 `-2.5~+0.4mm`, 엉덩이 `-2.2mm`, 꼬리 `+4mm` 부상)
  - 안와 눈 반사광 보정 및 만남 장면 10° 시선 보정

## 분리 세션 독립 검수 (Opus 5.6 최종 판정)

제작 세션과 분리된 별도 세션 Opus 5.6이 독립 판정했다: **VERDICT: PASS, 9.0 / 10**.

- **프레임 무결성**: `check_frames.py` 0~575 전체 `noisy: none | missing: []`.
- **컷 경계 및 재현성**: 15.0초 컷 경계(0~359 이월 v7 ↔ 360~575 신규 T056) 색조·연속성 통과. 격리 사본 패치 재현 렌더 일치(388번 `60.8 dB`, 420번 `72.0 dB`, 451번 `49.8 dB`, `og.jpg` `70.3 dB`), `render-prelude.test.mjs` `2/2` 통과.
- **정체성·접지·표기**: 17.4~17.7초 및 `og.jpg`에서 T056 초상화 말티즈 정체성·접지·금지 문구 없음 확인.

## 검증 결과

| 구분 | 항목 | 결과 |
| --- | --- | --- |
| 통과 | 에셋 검사 | `node client/scripts/check-abraxas-assets.mjs` — `actors` **1,132,180 / 1,300,000 B**, `errors: 0` |
| 통과 | 타입 검사 · 단위 테스트 | `npm --prefix client run typecheck`, `npm --prefix client test` (**68파일 874/874**) |
| 통과 | 스크립트 테스트 · 채점 | `node --test scripts/*.test.mjs` (**23/23**), `npm run check:scoring` |
| 통과 | 빌드 · 묶음 크기 | `npm --prefix client run build` & `npm --prefix client run check:size` — `dist` **9.91 / 10.00 MiB**, `cinematics` **8.35 / 13.00 MiB** |
| 통과 | 서버 | `cd server && go vet ./... && go test ./...` |
| 실패 | 없음 | — |
| 미실행 · 미측정 | 실기기 · E2E · 취약점 · 푸시/배포 | 실기기 영상 재생·청취, 완주 E2E 재실행, `govulncheck`, 원격 푸시·배포 |
