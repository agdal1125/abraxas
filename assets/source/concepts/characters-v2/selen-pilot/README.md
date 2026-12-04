# 셀렌 표정·동작 시험 (2026-12-04)

- 대화 초상화 표정 6종: 기본(`neutral`), 기쁨, 놀람, 슬픔, 부끄러움, 생각. 기본 얼굴 한 장(MOSS-Image, 1024×1024)에서 눈·입 주변만 인페인팅(디노이즈 0.78)으로 다시 그렸다. 귀·몸·외눈 렌즈는 그대로.
- 마을 속 리그: `client/src/scenes/rig-figure.ts`. 원화 정면·옆·뒤 3장을 귀·머리·몸·꼬리·다리 영역으로 나눠 피벗 기준으로 굽힌다. 눈 감은 그림과 입 벌린 그림은 원화의 해당 부분만 인페인팅해 `client/public/assets/abraxas/sprites/selen-face.webp`에 모았다.
- 생성 스크립트·마스크는 로컬 `design/selen-pilot/_gen/`(git 제외).
