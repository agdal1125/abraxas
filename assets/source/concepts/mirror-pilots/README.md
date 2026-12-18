# T038 · 세 거울 공유 카드 배경 시안

2026-12-19 한국 시각에 [공유 카드](../../../../client/src/ui/share-card.ts)의 밤하늘 자리에 쓸 배경을 agy CLI로 요청했다. 메달과 석판, 문구를 게임에서 따로 얹을 수 있도록 위쪽 양옆에만 장식을 두는 구도다. 원본과 요청 기록은 이 폴더에만 둔다. 게임 적용과 채택은 보류했다.

| 시안 | 요청 | 생성 원본 | 검토 상태 |
| --- | --- | --- | --- |
| [천구의와 별조각](armillary-v1.prompt.md) | 1회 | [864×1152 JPEG](armillary-v1.jpg) | 배치 검토용 |
| [호숫가 성소](lakeside-v1.prompt.md) | 2회 | [864×1152 JPEG](lakeside-v1.jpg) | 첫 요청이 HTTP 503으로 끝나 두 번째 요청으로 확보 |

두 요청 모두 `agy --disable-slash-commands --model gemini-4-neon-high --print-timeout 300s --print`에 각 기록의 영문 프롬프트를 한 인수로 전달했다. 내장 이미지 도구에 Nano Banana 3를 지정하고 순서대로 요청했다. 프롬프트에 [미술 기준](../../../../docs/art/art-bible.md)과 [디자인 시스템](../../../../docs/art/design-system.md)의 색과 조명을 설명했다. 참조 파일을 첨부하지 않았다. 시드가 제공되지 않아 같은 프롬프트로 다시 요청해도 그림이 달라질 수 있다.
