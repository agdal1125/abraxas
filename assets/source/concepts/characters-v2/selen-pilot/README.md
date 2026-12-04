# 셀렌 표정·동작 시험 (2026-12-04)

- 대화 초상화 표정 6종: 기본(`neutral`), 기쁨, 놀람, 슬픔, 부끄러움, 생각. 기본 얼굴 한 장(MOSS-Image, 1024×1024)에서 눈·입 주변만 인페인팅(디노이즈 0.78)으로 다시 그렸다. 귀·몸·외눈 렌즈는 그대로.
- 마을 속 리그: `client/src/scenes/rig-figure.ts`. 원화 정면·옆·뒤 3장을 몸판, 꼬리, 다리(허벅지·정강이), 옆모습 앞팔(위팔·아래팔) 부품으로 잘라 뼈대로 움직인다. 부품 그림은 `client/public/assets/abraxas/sprites/selen-rig.webp`, 좌표는 `client/src/scenes/rig-data.ts`(빌더 생성, 손으로 고치지 않음). 다리를 가리던 손·태블릿, 팔·다리를 떼어낸 자리는 인페인팅으로 채웠다(시드 비교 후 선택). 눈 감은 그림과 입 벌린 그림은 원화의 해당 부분만 인페인팅해 `client/public/assets/abraxas/sprites/selen-face.webp`에 모았다.
- 생성 스크립트·마스크와 리그 빌더(`_gen/rig2/build.py`, `parts.json`)는 로컬 `design/selen-pilot/_gen/`(git 제외).
- 얼굴 통일(2026-12-04, 사람 결정 '초상화 얼굴로 맞추기'): 게임 그림 정면은 초상화 얼굴을 옮겨 붙인 뒤 이음새만 인페인팅(0.55)했고, 3/4는 눈만 인페인팅(0.72)했다. 옛 안경 옆 렌즈는 지웠다. 초상화 6장은 외알 위치를 맞추려 좌우 반전했다. `selen.jpg`·`selen-front.jpg`도 새 얼굴로 바꿨다.
