# Abraxas 원본 캐릭터 에셋 출처 및 제작 기록 (Provenance)

## 2026-12-02 R1 우주 성소 개편: 비인간 원형 신수·정령 전면 재조형

- 제작: Claude. 기준 `docs/design/cosmic-overhaul-canon.md` 2.2절, `.agents/rules/design-policy.md`, G1 기록 `docs/psych/2026-11-08-T019-appearance.md`·`docs/psych/2026-11-11-T026-D-residents.md`. 외부 이미지·에셋·생성 모델은 쓰지 않았고 `build_characters.py`의 기본 도형(구·원뿔·휘감는 면·관·고리)만으로 만들었다.
- 인간 외형을 모두 지웠다: 살구색 피부(`warm_body`), 머리카락, 수염·콧수염, 원피스·앞치마·제복·모자, 입. 모든 존재는 성별이 없는 동물·신성 형상이다. 표정 차이로 답을 암시하지 않도록 입은 어느 존재에도 두지 않는다.
- 옛 컨셉 이미지 복사(`CONCEPT_SOURCES`, `copy_concepts_to_png`)는 사라진 외부 폴더를 가리켜 삭제했다. 아래 1~3절의 컨셉 프롬프트는 폐기된 인간형 디자인의 기록으로만 남긴다.
- 14개 GLB, AO, 개별 프리뷰, 동작 프리뷰, 라인업, 통합 blend를 모두 다시 만들었다. 본 이름·계층, 클립 3종, 걷기 접지 단언(1.4 u/s, 오차 1 mm), 원점, Draco, `COLOR_0` 선형 변환과 AO 1회 적용, 예산은 그대로다.
- 생성기 변경: 목·어깨·손 소품 본의 기준점이 높이 맞춤 배율을 따른다(다리와 엉덩이 높이 0.12는 접지 단언 때문에 고정). 주인공 개별 프리뷰를 이제 저장한다.

| 에셋 | 표시명 | 조형 | 대표색 | 보조 뼈 |
| --- | --- | --- | --- | --- |
| `player` | 주인공 | 깨어난 알의 별의 아이. 앞이 열린 진주백자 알 후드(정수리에 같은 흰색의 깨진 껍질 고리), 금빛 균열 테두리, 밤하늘 안면과 큰 별빛 두 눈, 앞이 트인 알 껍질 망토(지그재그 금빛 균열 단, 라벤더 안감), 가슴 성운 핵, 통통한 발 | `#FAF5EE` `#241E38` `#FFF6D6` `#F3D9A4` `#C9B8F5` `#EDE6F7` `#DFD8F2` | `sec_shell_cap`, `sec_soft_cape` |
| `char-a` | 솔라 | 새벽불꽃 사슴신. 산호빛 아기 사슴, 크림 주둥이·가슴, 큰 귀, 양쪽 두 갈래 별봉오리 뿔, 유성 갈기 깃과 불꽃 끝 갈기 망토, 제비꼬리 성좌 깃발(볼록 조각 둘, 리본 없음, 노란 공 없음) | `#FF7A59` `#FFB86B` | `sec_cloth_mane`, `sec_hair_tuft`, `sec_cloth_flag` |
| `char-b` | 포무 | 구름화로 양신. 구름 양털 몸통과 목도리, 옆을 감싸는 호박빛 화로 망토, 짙은 얼굴과 별빛 눈, 말린 호박빛 달뿔, 처진 귀, 허리춤의 꿈씨앗 한 알 | `#FFB020` `#FFF4E0` | `sec_soft_tuft`, `sec_cloth_cloak` |
| `char-c` | 셀렌 | 천문 부엉이신. 남보라 몸과 밤깃 날개 망토(깃털 단), 얼굴 원반 둘과 하늘빛 렌즈 테, 초승달 이마 테, 부리, 귀깃, 가슴에 안은 닫힌 별자리 서판, 작은 가방 | `#8E6BFF` `#3D3278` `#BDEBF5` | `sec_hang_satchel`, `sec_soft_tufts` |
| `char-d` | 토르스 | 시간태엽 거북신. 청록 몸, 몸보다 넓은 육각 청동·청록 등껍질, 둥글납작한 머리와 바위 뿔, 청동 건틀릿, 단조 망치 | `#14B8A6` `#7A8B99` `#0F8C7E` | `sec_hang_pouch`, `sec_heavy_hammer` |
| `resident-postman` | 문지기령 | 부엉이·종 형상의 푸른 석상 정령. 다리를 덮는 긴 종 몸, 밤안면과 별빛 눈, 귀깃, 손 아래 별빛 등불 | `#6E8EF5` `#E8EEFF` | `sec_hang_lantern` |
| `resident-stage` | 빛줄 정령 | 나뭇잎 귀 둘의 이끼 정령, 작은 나무 사다리(가로대 셋) | `#6DAA4B` | `sec_soft_leaf`, `sec_heavy_ladder` |
| `resident-tasting` | 온기 정령 | 복숭아빛 둥근 화로 정령, 구름 솜털 목도리·귀·꼬리 | `#E889A8` `#FFF4E0` | `sec_soft_ears` |
| `resident-books` | 서고 정령 | 남색 별먼지 정령, 나뭇가지 뿔, 별빛 눈, 닫힌 서판(연필 없음) | `#43568C` | `sec_soft_tail` |
| `resident-workshop` | 모루 정령 | 각진 숯빛 광석 정령, 돌 귀와 광맥 결정, 눈금 없는 단조 집게 | `#5D6270` | `sec_heavy_tongs` |
| `resident-fisher` | 물가 정령 | 연잎 갓을 쓴 개구리형 물방울 정령, 물방울 막대(찌는 크림·나무색 두 부품, 어깨 아래) | `#6D8C62` | `sec_soft_hat`, `sec_hang_float` |
| `resident-merchant` | 유랑 정령 | 포도주빛 달팽이 정령, 나선 등껍질 보따리, 눈자루 더듬이 | `#8E4A64` | `sec_heavy_shell` |
| `resident-villager-a` | 작은 정령 | 세이지빛 씨앗 정령, 두 잎 새싹(지친 표정·리본 없음) | `#8FA89B` | `sec_soft_sprout` |
| `resident-villager-b` | 작은 정령 | 안개하늘빛 정령, 매달린 물방울 귀(걱정 표정·리본 없음) | `#7FA0C2` | `sec_soft_ears` |

- G1 유지: 진행 표식 노랑 `#FFD23F`은 어떤 소품에도 쓰지 않았다. 머리 높이 근처에 노란 단일 구체나 `!` 꼴이 없다. 다섯 칸 반복, 배지형 별, 상장형 왕관(주인공의 껍질 고리는 후드와 같은 흰색), 눈금, 리본·꽃줄·밧줄, 열쇠, 종(종 형상 몸 외에 추·고리 없음), 톱니, 지도, 접시·썬 조각, 두루마리·깃펜·돋보기를 넣지 않았다. 대기 진폭은 이전 값 그대로 존재마다 고정이다.
- 깃발은 기존 `hand_prop`(arm_l, +X, 정면 화면에서 오른쪽) 본을 유지하려고 같은 손에 두었다.

## 2026-11-11 T026-D 주민 재설계

- 제작: Claude. 지시서 `docs/tasks/T026-D-residents.md`. 외부 이미지·에셋·생성 모델은 쓰지 않았다.
- 공유 모델 `quest-npc`를 지우고 주민 아홉 종을 새로 만들었다: 우체부, 무대지기, 시식 안내인, 책 정리인, 공방 조수, 낚시꾼, 상인, 주민 a·b. 몸통·머리·팔다리는 `resident_base`를 함께 쓰고 색, 모자·머리, 역할 소품, 보조 뼈가 다르다.
- G1 검토(`docs/psych/2026-11-11-T026-D-residents.md`) 반영: 낚시꾼의 찌를 노랑에서 크림과 나무색으로 바꾸고 어깨 아래로 내렸다. 책 정리인 올림머리의 노란 연필을 나무 비녀로, 공방 조수 귀의 연필을 갈색으로 바꿨다.
- 주역과 주인공의 GLB는 이번에 다시 만들지 않았다. `ABRAXAS_ONLY=<키,키>`로 일부만 빌드할 수 있다.

## 2026-11-10 T026-C 걷기 접지와 보조 뼈

- 제작: Claude. 지시서 `docs/tasks/T026-C-char-motion.md`. 외부 이미지·에셋·생성 모델은 쓰지 않았다.
- 걷기 클립을 다시 썼다. 주기 10프레임, 보폭 0.292 u, 디딘 발이 몸 기준 1.4 u/s로 뒤로 간다. 생성기가 디딘 발의 오차 1 mm를 단언한다.
- 보조 뼈 `sec_<재질>_<부위>_<길이 mm>`를 더했다(주인공 1, 루미 3, 모카 2, 에코 2, 오르 3). 클립에는 키가 없고 런타임 `spring-bones.ts`가 움직인다.
- 모카 앞치마를 가슴판과 자락으로 나누고, 오르 두건에 꼬리 두 가닥을 더했다.
- 주인공을 포함한 여섯 인물의 GLB, AO, 프리뷰, 동작 프리뷰를 다시 만들었다. 주인공의 형태와 색은 바꾸지 않았다.

## 2026-11-08 T019 인물 개성 외관

- 제작: Claude. 지시서 `docs/tasks/T019-character-personality.md`. 외부 이미지·에셋·생성 모델은 쓰지 않았고 `build_characters.py`의 기본 도형만 고쳤다.
- 생성기 범위를 주인공 외 다섯 인물 전체로 넓혔다. 루미·모카·에코·오르·보조 주민의 GLB, AO, 개별 프리뷰, 동작 프리뷰를 이번 리비전에서 다시 만들었다. 주인공 GLB·AO·프리뷰는 그대로다.
- 루미: 하늘색 목도리와 날리는 꼬리, 노랑 별 머리핀, 정수리 곱슬, 노랑 신발, 제비꼬리 축제 깃발(노랑 바탕, 깃대 쪽 산호 띠)과 깃대 끝 장식.
- 모카: 가운데로 맞춘 둥근 제빵 모자(머리카락이 모자를 뚫던 결함 수정), 갈색 단발, 갈색 신발, 왼손의 둥근 빵.
- 에코: 남보라 머리(옷과 분리), 크림색 높은 깃, 가죽 표지·크림 책장·노랑 책갈피의 책, 엇갈려 멘 가방과 두루마리, 남보라 신발.
- 오르: 두건 위 작업 고글, 굵은 장갑과 장갑 목, 강철 버클과 공구 주머니, 세워 든 망치, 장화. 뒷머리를 넓혀 뒤에서 보이던 크림 테를 가렸다.
- 보조 주민: 회색 → 세이지 조끼, 귀리색 소매, 토프 바지·모자, 갈색 신발과 짧은 뒷머리.
- 대기 동작 진폭만 인물별로 다르다(루미 1.5, 모카 1.0, 에코 0.7, 오르 0.6, 보조 1.0). 걷기·대화 클립은 공용이다.
- 전후 비교의 이전 모델은 `main`(`b83eb5c`)의 배포 GLB다. 통합 blend는 여섯 인물을 다시 구성하며 배포 GLB와 달리 AO가 베이크되지 않는다.

## 2026-11-05 T017-A2 3차 수정

- agy의 429 사용량 한도로 Codex가 대체했다. 모카의 머리와 앞치마, 오르의 뒷머리를 수정했다. 다른 인물의 생성 코드는 바꾸지 않았다.
- 생성기의 현재 범위에 따라 모카·에코·오르·보조 주민의 GLB와 AO, 프리뷰를 다시 생성했다. 주인공과 루미의 GLB·AO는 유지했다. 통합 blend는 여섯 인물을 재구성하며 배포 GLB와 달리 AO가 베이크되지 않는다.
- 전후 비교의 이전 모델은 이번 3차 수정 직전 작업 트리의 GLB다. 뒷모습 쿼터뷰는 임시 렌더로 확인하고 삭제했다.

## 2026-11-05 루미 시제품 2차 수정

- agy 사용량 한도(429)로 Codex가 이어받아 머리와 목 연결을 보강하고 주머니를 제거했다. 깃대와 황금색 깃발을 바깥으로 배치했으며 전후 비교와 동작 프리뷰를 다시 렌더했다.
- 전후 비교의 이전 모델은 작업 트리의 기존 결과가 아닌 `HEAD`의 배포 GLB다. 통합 blend와 배포 GLB의 AO 차이는 아래 시제품 기록과 같다.

## 2026-11-01 대표 에셋 A1 개선

- 개선 제작자: Codex `gpt-6.1-terra` (agy 한도로 대체). 기존 제작 이력은 아래에 유지한다.
- `char-a`의 공형 몸통·대표색·깃발을 유지하고 소매·밑단·포켓과 신발 색 경계를 추가했다. 의상 부품은 기존 본에 결합하고 클립과 원점을 유지했다.
- 비교 이미지는 현재 `main` GLB와 변경 GLB를 동일한 16:9 시점·조명으로 렌더한 것이다. 외부 참고 이미지는 확인하지 않았으며 특정 작품을 모방하지 않았다.

## 1. 제작 도구 및 실행 환경

- **컨셉 아트 생성 도구**: Antigravity `image-generator` 서브에이전트 (실제 호출하여 6종 턴어라운드 컨셉 시트 생성)
- **에이전트 모델**: `gemini-4-argon-medium`
- **3D 모델링·베이크·리깅·내보내기 도구**: **Blender 5.2.3 LTS** (`C:/Program Files/Blender Foundation/Blender 5.2/blender.exe`, 해시 `e13b728c6880`)
- **제작 스크립트**: `assets/source/characters/build_characters.py`
- **Blender 소스 파일**: `assets/source/characters/characters.blend`
- **자체 AO 베이크 소스**: `assets/source/characters/ao_<key>.png` (Cycles 32 samples, 512×512, 여백 8px, 선형 공간에서 `COLOR_0` 버텍스 컬러에 약하게 곱한 뒤 내보내기 시 텍스처 노드를 제거해 순수 `COLOR_0` 정점 컬러로 경량화)
- **색공간 수정(2026-11-01)**: sRGB 팔레트 hex(`#RRGGBB`)를 Linear-sRGB로 정확히 **한 번만** 변환하여 `COLOR_0`(`FLOAT_COLOR`, `CORNER`)에 기록하고, Cycles AO 곱도 선형 공간에서 **한 번만**(`0.82 + 0.18 * ao`) 적용하도록 수정했다. 내보낸 GLB를 다시 읽어 대표 정점의 `COLOR_0` 선형값을 sRGB로 되돌렸을 때 모든 대표색이 팔레트 hex와 `0.00/255` 오차(`±6/255` 이내)로 일치함을 검증했다.
- **GLB 압축**: glTF 2.0 binary (`.glb`) + `KHR_draco_mesh_compression` (level 6, position 14bit, normal 10bit, color 12bit, +Y up)

---

## 2. 독자적 형태 설계 이유 및 아트 바이블 준수 사항

1. **기존 IP 모방 배제 및 원형 기하 실루엣 기반 설계**:
   - 실존 게임·애니메이션·상표·로고·기존 캐릭터나 외부 에셋(KayKit 등)을 일절 참조하거나 재사용하지 않고, 오직 **‘둥글고 따뜻한 로우폴리 디오라마’**라는 재질·조명 톤만 기준으로 삼았다.
   - 모든 캐릭터는 **성별 중립 SD 3등신** 비례(전체 키 대비 머리 약 1/3)로 통일하고, 머리카락이나 성별 고정 의상 없이 **기본 입체 도형(구·물방울·원기둥·블록·알 껍질·작은 챙 모자)**과 **역할 소품(깃발·앞치마·둥근 안경·망치)**만으로 흑백 실루엣에서도 즉시 구분되도록 설계했다.
2. **측정 오염 방지 및 중립 표현**:
   - 얼굴은 주인공(`player`, 눈·입 없음)을 제외한 5종 모두 단순한 점 눈과 작은 일자 입(`#3B2A22`)만 두어 플레이어가 특정 답변의 호불호를 표정에서 유추하지 못하게 했다.
   - `talk` 클립 역시 하트·물음표·긍정/부정 과장 연출 없이 공감과 생각에 잠김 양쪽 반응에 모두 자연스럽게 쓰이는 **중립 고개 끄덕임·기울임과 잔잔한 손짓** 한 가지 동작으로 베이크했다.
3. **치수·원점·축 계약**:
   - `1 unit = 1m`, 원점 `(0, 0, 0)`은 양발 바닥 접지면 중앙(`min Y = 0.0m`).
   - Blender 내부 작업은 `Z-up, 정면 -Y`로 제작 후 glTF 내보내기 시 `+Y up, 정면 +Z, 바닥 XZ`로 변환했다.
   - 모든 캐릭터는 8개 deform bones(`root`, `body`, `head`, `arm_l`, `arm_r`, `hand_prop`, `leg_l`, `leg_r`, 상한 16개 이하)와 정점당 최대 2개 가중치(상한 4개 이하), 단일 메시·단일 PBR 재질(`Metallic 0.0`, `Roughness 0.85`, `COLOR_0` 버텍스 컬러)로 구성했다.
   - `idle`(2.0초, 48f), `walk`(0.8초, 19f), `talk`(1.6초, 38f) 3개 클립을 24fps 제자리 루프(`root` 이동 0)로 베이크하여 NLA 트랙으로 내보냈다.

---

## 3. 캐릭터 6종 컨셉 생성 프롬프트 및 경로

`image-generator`가 아티팩트 디렉터리에 생성한 원본 이미지와 `build_characters.py`를 통해 `assets/source/concepts/characters/` 아래에 PNG(1024×1024, 상한 1536² 이하)로 저장한 사본 경로는 다음과 같다.

### 3.1 `player` (주인공 — 얼굴 없는 둥근 몸 + 반쪽 알 껍질, 키 0.58m)
- **원본 아티팩트 경로**: `C:/Users/jake1/.gemini/antigravity-cli/brain/101c2ff1-b0d8-495b-baac-4c63174efa87/character_concept_player_1793496357497.jpg`
- **컨셉 PNG 사본 경로**: `assets/source/concepts/characters/player.png`
- **독자적 형태 이유**: 기억을 잃은 주인공의 정체성과 외형 최소화 원칙을 표현하기 위해 눈·입·머리카락을 모두 비운 크림색(`#FFF8EC`) 둥근 머리와 따뜻한 베이지 몸통(`#EED6B8`) 위에 지그재그 금이 간 반쪽 알 껍질 모자(`#E9D7BB`)만 얹어 독자적인 실루엣을 만들었다.
- **프롬프트**:
  > Original 3D character design turnaround concept art sheet, showing front view and side view side-by-side on a clean solid light cream background (#FFF8EC). At the bottom of the sheet is a horizontal row of 3 circular flat color palette swatches. The aesthetic is warm low-poly diorama toy figure, soft beveled edges, smooth matte clay and painted wood texture with zero gloss or metallic sheen, soft ambient occlusion. Proportions are gender-neutral 3-head-tall super deformed (SD) figurine: round head making up 1/3 height, rounded torso, short stubby arms and little rounded feet. The character is completely faceless with a smooth blank head containing NO eyes, NO nose, and NO mouth. On top of the round head sits a cracked half-eggshell helmet cap in warm eggshell beige (#E9D7BB) with gentle zig-zag jagged rim points. Side-by-side orthographic turnaround presentation, studio model sheet, clean minimalist design, no logos, no text, no watermarks.

### 3.2 `char-a` (공략 캐릭터 A — 공형 몸통 + 깃발, `#FF7A59`, 키 0.60m)
- **2026-11-05 시제품 변경**: agy 사용량 한도(429)로 Codex 대체. 산호색 짧은 머리, 확대된 눈, 목 띠 제거와 긴 깃대를 적용했다. 통합 blend는 여섯 모델을 다시 구성하며, AO를 베이크한 배포 GLB와 다르다. 이번 배포 GLB·AO·개별 프리뷰 갱신 대상은 루미뿐이다. 기존 컨셉 및 아래 프롬프트는 변경 전 기록이다.
- **원본 아티팩트 경로**: `C:/Users/jake1/.gemini/antigravity-cli/brain/101c2ff1-b0d8-495b-baac-4c63174efa87/character_concept_chara_1793496376028.jpg`
- **컨셉 PNG 사본 경로**: `assets/source/concepts/characters/char-a.png`
- **독자적 형태 이유**: 광장과 축제를 이끄는 활기찬 성향을 둥근 공형(구형) 코랄 오렌지(`#FF7A59`) 몸통과 크림색 둥근 목 둘레 링(`#FFF8EC`), 손 본(`hand_prop`)에 결합된 나무 막대(`#9B7355`) 삼각 페넌트 깃발(`#FFF8EC`)로 단순화해 원거리 쿼터뷰와 흑백 실루엣에서도 즉시 식별되게 했다.
- **프롬프트**:
  > Original 3D character design turnaround concept art sheet, showing front view and side view side-by-side on a clean solid light cream background (#FFF8EC). At the bottom of the sheet is a horizontal row of 4 circular flat color palette swatches (coral orange, cream, dark brown, wood tone). The aesthetic is warm low-poly diorama toy figure, soft beveled edges, smooth matte clay and painted wood texture with zero gloss or metallic sheen, soft ambient occlusion. Proportions are gender-neutral 3-head-tall super deformed (SD) figurine. The character has a smooth round cream-colored head (#FFF8EC) with no hair, featuring two simple minimalist dark brown dot eyes and a tiny neutral horizontal line mouth (#3B2A22). The torso is plump and spherical ball-shaped in warm coral orange (#FF7A59) with a clean subtle cream-colored collar ring trim around the neck. Short rounded arms and stubby feet. In the right hand, the figure holds a small triangular cream pennant flag attached to a short wooden stick. Side-by-side orthographic turnaround presentation, clean studio model sheet, no logos, no text, no watermarks.

### 3.3 `char-b` (공략 캐릭터 B — 물방울형 몸통 + 앞치마, `#FFB020`, 키 0.60m)
- **원본 아티팩트 경로**: `C:/Users/jake1/.gemini/antigravity-cli/brain/101c2ff1-b0d8-495b-baac-4c63174efa87/character_concept_charb_1793496394723.jpg`
- **컨셉 PNG 사본 경로**: `assets/source/concepts/characters/char-b.png`
- **독자적 형태 이유**: 따뜻하고 포근한 인상을 주기 위해 위쪽 어깨는 좁고 아래쪽 배가 볼록한 물방울형(서양배형) 호박색(`#FFB020`) 몸통을 채택하고, 전면에 둥근 크림색 앞치마와 목 끈(`#FFF8EC`)을 입체 메시로 배치해 측면·정면 모두 독자적인 곡선 윤곽을 갖도록 했다.
- **프롬프트**:
  > Original 3D character design turnaround concept art sheet, showing front view and side view side-by-side on a clean solid light cream background (#FFF8EC). At the bottom of the sheet is a horizontal row of 4 circular flat color palette swatches (golden amber, cream, dark brown, soft shadow tone). The aesthetic is warm low-poly diorama toy figure, soft beveled edges, smooth matte clay and painted wood texture with zero gloss or metallic sheen, soft ambient occlusion. Proportions are gender-neutral 3-head-tall super deformed (SD) figurine. The character has a smooth round cream-colored head (#FFF8EC) with no hair, featuring two simple minimalist dark brown dot eyes and a tiny neutral line mouth (#3B2A22). The body has a distinct pear-shaped teardrop rounded torso (narrower at the shoulders, wider rounded bottom) in warm golden amber (#FFB020). The figure wears a simple minimalist rounded cream-white baker apron (#FFF8EC) on the front of the torso. Short stubby arms and legs. Side-by-side orthographic turnaround presentation, clean studio model sheet, no logos, no text, no watermarks.

### 3.4 `char-c` (공략 캐릭터 C — 원기둥형 몸통 + 큰 머리 + 둥근 안경, `#8E6BFF`, 키 0.65m)
- **원본 아티팩트 경로**: `C:/Users/jake1/.gemini/antigravity-cli/brain/101c2ff1-b0d8-495b-baac-4c63174efa87/char_c_1793496351405.jpg`
- **컨셉 PNG 사본 경로**: `assets/source/concepts/characters/char-c.png`
- **독자적 형태 이유**: 사색적이고 차분한 인상을 수직 원기둥형 보라색(`#8E6BFF`) 몸통과 작은 크림색 목도리 탭(`#FFF8EC`), 다른 캐릭터보다 살짝 큰 머리(전체 키 0.65m) 및 굵은 둥근 안경테(`#3B2A22`)로 구성해 키와 머리 비례만으로도 실루엣이 구분되도록 했다.
- **프롬프트**:
  > Original 3D character turnaround concept art sheet showing Front View and Side View side-by-side against a clean solid light cream background (#FFF8EC). At the bottom of the sheet, include 4 clean circular or rectangular flat color palette swatches (soft violet purple, warm cream, dark brown). Style: Rounded warm low-poly 3D diorama toy figure, soft beveled edges, matte smooth clay/wood surface with zero gloss. Gender-neutral 3-head-tall super-deformed proportions (head is one third of total height, stubby limbs). Character design: Upright cylindrical pill-shaped torso in soft violet purple (#8E6BFF) with a small cream scarf collar (#FFF8EC) at the neck. Round cream head (#FFF8EC) with two simple dark brown dot eyes, tiny neutral mouth, and distinctive thick round dark brown eyeglass frames (#3B2A22). No hair, completely smooth head. Short stubby arms and legs in A-pose. Studio lighting, clean model turnaround sheet.

### 3.5 `char-d` (공략 캐릭터 D — 블록형 몸통 + 넓은 어깨 + 망치, `#14B8A6`, 키 0.60m)
- **원본 아티팩트 경로**: `C:/Users/jake1/.gemini/antigravity-cli/brain/101c2ff1-b0d8-495b-baac-4c63174efa87/char_d_1793496370897.jpg`
- **컨셉 PNG 사본 경로**: `assets/source/concepts/characters/char-d.png`
- **독자적 형태 이유**: 단단하고 묵직한 제작자 이미지를 모서리를 부드럽게 베벨한 청록색(`#14B8A6`) 블록형 몸통과 좌우로 넓은 어깨 패드, 나무색 허리 벨트(`#9B7355`), 손 본(`hand_prop`)에 결합된 돌/철 망치(`#777777` 헤드 + `#9B7355` 자루)로 표현해 각진 실루엣 대비를 분명히 했다.
- **프롬프트**:
  > Original 3D character turnaround concept art sheet showing Front View and Side View side-by-side against a clean solid light cream background (#FFF8EC). At the bottom of the sheet, include 4 flat color palette swatches (teal, wooden-brown, cream, dark gray). Style: Rounded warm low-poly 3D diorama toy figure, soft beveled edges, matte smooth clay and painted wood surface with zero gloss. Gender-neutral 3-head-tall super-deformed proportions (head is one third of total height). Character design: Sturdy beveled block-shaped torso with broad squared-off rounded shoulders in teal (#14B8A6) with a simple wooden-brown belt accent (#9B7355) around the waist. Round cream head (#FFF8EC), completely smooth and bald, with two simple dark brown dot eyes and a tiny neutral mouth (#3B2A22). Short sturdy arms and legs. The figure holds a small compact beveled rectangular stone/iron hammer (#777777 head, #9B7355 handle) in one hand. Clean studio lighting, model turnaround sheet.

### 3.6 `quest-npc` (퀘스트 NPC — 회색조 몸통 + 작은 모자, `#A0A0A0`/`#777777`, 키 0.56m)
- **원본 아티팩트 경로**: `C:/Users/jake1/.gemini/antigravity-cli/brain/101c2ff1-b0d8-495b-baac-4c63174efa87/quest_npc_1793496386962.jpg`
- **컨셉 PNG 사본 경로**: `assets/source/concepts/characters/quest-npc.png`
- **공유 ID**: `s1j2`, `s2j2`, `s3j2`, `s4j2` (4개 퀘스트 NPC ID 공유)
- **독자적 형태 이유**: 공략 캐릭터 4인의 고채도 대표색을 방해하지 않도록 중성 회색조(`#A0A0A0` 몸통, `#777777` 작은 챙 모자)와 아담한 키(0.56m)로 설계하여 마을 주민 NPC로서의 역할을 명확히 구분했다.
- **프롬프트**:
  > Original 3D character turnaround concept art sheet showing Front View and Side View side-by-side against a clean solid light cream background (#FFF8EC). At the bottom of the sheet, include flat color palette swatches (warm medium gray, dark gray cap color, cream, dark brown). Style: Rounded warm low-poly 3D diorama toy figure, soft beveled edges, matte smooth clay and painted wood surface with zero gloss. Gender-neutral 3-head-tall super-deformed proportions (head is one third of total height, short stubby cylindrical limbs). Character design: Compact rounded oval torso in warm medium gray (#A0A0A0). Round cream head (#FFF8EC) with two simple dark brown dot eyes and a tiny neutral mouth (#3B2A22). No hair. Wearing a small rounded dark gray brimmed cap (#777777) perched neatly on top of the head. Short stubby arms and legs in neutral pose. Clean studio lighting, model turnaround sheet.
