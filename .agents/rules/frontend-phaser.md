---
trigger: glob
globs: "client/**/*.ts, client/**/*.json, client/vite.config.*"
description: "Three.js + TypeScript 클라이언트 코드 규칙 (ADR-0005로 Phaser에서 전환, 파일 이름은 유지)."
---

# 클라이언트 규칙 (Three.js + TypeScript)

- TypeScript `strict: true`. `any` 금지(불가피하면 이유 주석).
- 렌더링은 Three.js(ADR-0005). 모르는 API는 `node_modules/three` 타입 정의와 공식 문서로 확인한다. 대사·선택지·결과 UI는 HTML 오버레이.
- 월드와 인물은 [아트 바이블](../../docs/art/art-bible.md), 선택과 저장은 [게임 설계 정책](game-design-policy.md)을 따른다.
- 클라이언트 코드는 역할별로 나눈다.
  - `src/scenes/` 성소 월드와 카메라, 인물·소품·자연·조명·효과. 진입점은 `village.ts`다.
  - `src/core/` 게임 규칙. 성향 계산, 공명, 진행 상태와 길 찾기. **Three.js·DOM을 import하지 않는 순수 TS**. Vitest로 테스트한다.
  - `src/narrative/` inkjs 연동. 대사·선택지 태그 해석.
  - `src/ui/` 진행과 화면 전환, 대사창·선택지·의식·결과 카드.
  - `src/input/` 터치와 키보드 입력.
  - `src/net/` 서버 API 호출. 응답은 런타임 검증 후 사용.
- 성향 가중치는 `content/scoring/*.json`에서 읽는다. 코드에 숫자를 하드코딩하지 않는다.
- 서버가 검증한 진행 상태로 복원하며, 선택을 잠그고 저장이 확정된 뒤 반응을 표시한다.
- 에셋 로딩은 필요한 시점에 한다. 게임 묶음 10 MiB 이하를 빌드에서 확인한다.
- 카카오톡·인스타그램 인앱 브라우저에서 동작해야 한다. 새 브라우저 API를 쓰면 대체 경로를 둔다.
- 공유 카드 이미지는 canvas로 만들어 Web Share API 또는 다운로드로 내보낸다.
