# 15체 부품 리그 (2026-12-05)

마을 속 캐릭터 15체는 셀렌 시험(`../selen-pilot/README.md`)과 같은 부품 리그로 움직인다. 런타임은 `client/src/scenes/rig-figure.ts`, 좌표는 `client/src/scenes/rig-data.ts`(빌더 생성, 손으로 고치지 않음), 그림은 `client/public/assets/abraxas/sprites/<file>-rig.webp`(부품)과 `<file>-face.webp`(눈 감은 얼굴·말하는 입)이다.

| 키 | 그림 | 움직임(`gait`) |
| --- | --- | --- |
| `player` | player | walk |
| `char-a` | sola | walk |
| `char-b` | pomu | hop |
| `char-c` | selen | walk |
| `char-d` | tors | walk |
| `demi` | demi | hop |
| `resident-postman` | wisp | float |
| `resident-stage` | garland | walk |
| `resident-tasting` | hearth | hop |
| `resident-books` | archive | walk |
| `resident-workshop` | anvil | walk |
| `resident-fisher` | shore | hop |
| `resident-merchant` | drifter | slide |
| `resident-villager-a` | little-a | hop |
| `resident-villager-b` | little-b | float |

- `walk`: 허벅지·정강이로 나눈 다리가 무릎을 굽혀 걷는다.
- `hop`: 다리 없이 몸 전체가 통통 튄다.
- `float`: 떠서 흔들리고 귀·날개를 파닥인다.
- `slide`: 늘었다 줄며 미끄러진다.

## 만든 순서

1. 컨셉 시트(`../<id>.jpg`)에서 정면·3/4·뒤를 잘라 약 1344px로 키우고, 로컬 ComfyUI img2img(디노이즈 약 0.5)로 다시 그린 뒤 바탕을 뺐다(HD 판).
2. HD 판을 컨셉의 2배 좌표에 맞추고(정렬), 컨셉과 색을 맞췄다.
3. 어색한 곳을 고쳤다. 컨셉과 다르게 그려진 소품·다리는 컨셉 그림을 2배로 옮겼고(물가 물방울·다리, 빛줄 3/4 사다리), 틈은 뒤에서 털로 채웠다. 수염은 가늘게 다시 그렸다.
4. 눈 감은 얼굴은 절차적으로 그렸다. 눈꺼풀에 둥근 음영·주름, 주변 털결이나 점무늬, 두 눈 같은 색.
5. 부품으로 잘라 한 장에 모으고 `rig-data.ts`를 생성했다.
6. 캐릭터마다 별도 Opus 5.5 검수 세션에 원본 크기 그림을 보내 치명 0·큼 0이 될 때까지 고쳤다. 컨셉 시트를 그대로 따른 탓에 남은 큼(솔라·빛줄 뒷모습 등)은 고치지 않고 사람 결정으로 넘겼다(`docs/memory/status.md`). 보고서는 프로젝트 공유 폴더 `abraxas-lineup/review/<id>-r<N>/review.md`.

## 작업 파일 (git 밖)

- HD 판과 컨셉 조각: 프로젝트 공유 폴더 `abraxas-lineup/hd-all/<id>/`.
- 정렬·수정·깜빡임·빌더 스크립트와 캐릭터별 설정: 프로젝트 공유 폴더 `abraxas-lineup/allc-pipeline/`. `python3 redo.py <id>` 한 번으로 정렬부터 리그 빌드까지 다시 만든다. 수정 목록은 `stamps.py`의 `MARKS`, 눈·입 설정은 `cfg/<id>.json`.

## 옛 카드 그림

리그로 바꾼 14체의 옛 카드 그림(`<file>.webp`, 정면·옆·뒤 한 장)은 게임에서 더는 읽지 않아 `../cards/`로 옮겼다. 배포 묶음 10MB 한도를 지키기 위해서다(옮기기 전 10.57MB, 옮긴 뒤 9.65MB). 마을 밖에서 주인공을 따라다니는 데미(`demi.ts`)는 아직 카드 그림을 써서 `demi.webp`는 그대로 둔다.
