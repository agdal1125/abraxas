# T032 agy 지시문 — 전각 2채 파일럿 (entrance-house, bakery)

- 작성: 2026-12-07, Claude(T032 하위 에이전트)
- 실행 모델: agy CLI `gemini-4-neon-high`
- 작업 폴더(worktree 루트): `C:/Users/jake1/Desktop/abraxas/.claude/worktrees/agent-adcb7cad27323792b`
- 절차 원본: `docs/tasks/T031-T032-agy-blender.md`, 계획: `docs/tasks/T030-asset-milestone-plan.md` 3.4절

## 0. 사람 지시 원문 (2026-12-07, 그대로)

> ~/.gemini/antigravity-cli/brain/213b9f38-4b9b-456e-bfe9-5de043ef35f5/asset-and-milestone-plan.md) 문서 읽고 작업 진행해줘. * 이미지 생성과 에셋 작업 관련해서는 agy의 Neon 을 사용하도록 해.

이 지시에 따라 환경 GLB 조형(Blender 생성기 함수 작성·수정)은 당신(agy Neon)이 한다. Claude는 이 지시문 작성, 실행, 검수, 런타임 코드, 게임 캡처, 커밋을 맡는다.

**Do not call generate_image or any image generation tool.** (다른 에이전트가 이미지 생성을 혼자 쓰는 중이다.)

## 1. 할 일 한 줄

`assets/source/environment/build_environment.py`의 `build_entrance_house`와 `build_bakery`를 고쳐서, 두 전각을 T028-A `smithy`(2,052 tri, 같은 파일의 `build_smithy`)와 같은 조형 밀도로 올린다. 작은 폰 화면(가로 740~844 CSS px)에서 문·창·몰딩·처마가 실제로 읽혀야 한다.

## 2. 계약 (절차 문서 4절 전문, 그대로 지킨다)

- 에셋 키, 원점(밑면 중심, 지면 z=0), `ASSET_SPECS`의 `dims`·`collision`·`max_tri`·`max_kib`, 단일 재질 `AbraxasEnvMat`, 정점 색 `COLOR_0`(sRGB 팔레트 → 선형 1회 변환) + 선형 AO 1회, Draco 압축을 바꾸지 않는다. 기존 도우미(`box`, `cyl`, `orb`, `gem`, `shard`, `dome`, `arc_band`, `portal`, `vein`, `inlay`, `stud`, `stone_plinth`, `column`)를 먼저 쓴다.
- 고칠 수 있는 곳은 자기 트랙의 `build_<key>` 함수와, 그 바로 위에 새로 만드는 `# --- T031 ...`(또는 `T032`) 도우미 구역뿐이다. 공용 도우미·`ASSET_SPECS`·`main()`·다른 트랙 함수는 고치지 않는다(두 트랙이 같은 파일을 동시에 고친다).
- 플랫 셰이딩(`use_smooth=False`), 덩어리는 크게 겹치고 작은 공을 혹처럼 붙이지 않는다(`lessons.md` 아트 항목). 성소 팔레트는 `docs/art/art-bible.md` 5절과 `docs/design/cosmic-overhaul-canon.md` 4절.

### 이 파일럿에서 더 구체적으로

- 고칠 곳: `build_entrance_house`, `build_bakery` 두 함수의 본문, 그리고 `def build_entrance_house` 바로 위에 새로 만드는 `# --- T032 architecture helpers ---` 구역(새 도우미 함수만). 이 셋 밖의 줄은 한 글자도 바꾸지 않는다. 다른 함수의 순서·서식·공백도 그대로 둔다. 같은 파일을 다른 트랙(T031, 식생·암석 함수)이 동시에 고치므로 diff가 이 구역에만 생겨야 병합된다.
- `PALETTE`에 새 색을 넣지 않는다. 색은 `PALETTE["..."]`의 기존 키와 이미 있는 묶음(`STONE_TONES`, `PEARL_TONES`, `MOON_TONES`, `TEAL_TONES`, `AMBER_TONES`)만 쓴다.
- `PartBuilder`의 기존 메서드(`add_loft`, `add_ring`, `add_box`, `add_cylinder`, `add_prism_roof`)는 불러 써도 되지만 고치지 않는다.
- `run_t032.py`는 고치지 않는다. `assets/source/environment/` 안에 다른 파일을 새로 만들지 않는다.
- 셸 명령은 아래 4절의 Blender 명령 하나만 쓴다. git, python, 다른 프로그램은 실행하지 않는다.

## 3. 좌표와 크기 (꼭 읽을 것)

- Blender 좌표: X = 폭, Y = 깊이, Z = 위. **정면(문)은 −Y 쪽**이다. 게임에서는 이 −Y 면이 건물의 앞이 된다.
- `build_combined_object`가 만든 형상 전체의 경계 상자를 `dims`에 **축마다 따로** 맞춰 늘이거나 줄인다(X·Y는 가운데 정렬, Z는 바닥을 0으로). 그래서
  - 날것(raw) 형상의 경계를 `dims`와 거의 같게 만든다. 첨탑 끝, 처마 끝, 굴뚝이 경계를 넘으면 건물 전체가 그만큼 납작하거나 홀쭉해진다.
  - `entrance-house`: dims (1.40, 1.20, 1.40) → x ±0.70, y ±0.60, z 0~1.40. 가장 높은 점(수정 첨탑 끝)이 z ≈ 1.40이 되게 한다.
  - `bakery`: dims (1.60, 1.40, 1.50) → x ±0.80, y ±0.70, z 0~1.50. 가장 높은 점(초승달 장식 또는 굴뚝 중 높은 것)이 z ≈ 1.50.
  - 가장 넓은 부분은 기단(`stone_plinth`)이 맡게 둔다. 처마·차양이 기단보다 밖으로 나가지 않게 한다.
- 충돌 상자(플레이어가 막히는 곳, Blender 좌표로 환산):
  - `entrance-house`: |x| ≤ 0.65, |y| ≤ 0.55
  - `bakery`: |x| ≤ 0.75, |y| ≤ 0.65
  - 벽·부벽·굴뚝 몸통 같은 서 있는 덩어리는 이 상자 안에 둔다. 상자와 경계 사이(약 0.05)는 기단 계단, 낮은 턱, 머리 위 처마만 쓴다.
- 삼각형 예산: 두 건물 모두 **1,800~2,800 tri**(상한 4,000)를 목표로 한다. 빌드 로그 `[OK]` 줄의 `tri=`가 최종값이다(삼각화 뒤 개수).
- 게임 시점: 35° 내려다보는 정사영, 방위 45°. 정면(−Y)과 옆면 하나가 보인다. 1.4 높이 건물이 화면에서 약 120 CSS px이므로 **0.05보다 작은 부재는 안 보인다**. 문틀·창틀·몰딩의 돌출이나 들어간 깊이는 0.04~0.08로 준다. 아주 작은 별 장식을 여러 개 뿌리는 것보다 큰 면과 깊이로 읽히게 한다.
- 빛: 화면 좌상단 앞에서 오는 해 하나. 같은 건물의 빛 받는 면과 그늘 면이 뚜렷이 달라야 하므로, 큰 면을 순백 한 색으로 덮지 말고 `cream`/`cream_warm`/`cream_shadow`처럼 단을 나눠 칠한다.

## 4. 빌드와 자체 확인

허용된 명령은 이것 하나다(두 형태 중 하나를 그대로 쓴다. 글자 하나라도 다르면 거부된다).

```
"C:/Program Files/Blender Foundation/Blender 5.2/blender.exe" -b --python-exit-code 1 -P C:/Users/jake1/Desktop/abraxas/.claude/worktrees/agent-adcb7cad27323792b/assets/source/environment/run_t032.py
```

```
& "C:/Program Files/Blender Foundation/Blender 5.2/blender.exe" -b --python-exit-code 1 -P C:/Users/jake1/Desktop/abraxas/.claude/worktrees/agent-adcb7cad27323792b/assets/source/environment/run_t032.py
```

- 이 명령은 `entrance-house`, `bakery`만 빌드한다. 끝나면 로그에 `[OK] entrance-house | tri=... | bytes=...`와 `[OK] bakery ...`가 나와야 한다. `[COLOR VERIFY FAIL]`, `exceeded tri budget`, Traceback이 나오면 고친다.
- 빌드가 끝날 때마다 **자기 파일 도구로 프리뷰 PNG를 직접 열어** 형태를 확인한다.
  - `C:/Users/jake1/Desktop/abraxas/.claude/worktrees/agent-adcb7cad27323792b/assets/source/previews/environment/entrance-house.png`
  - `C:/Users/jake1/Desktop/abraxas/.claude/worktrees/agent-adcb7cad27323792b/assets/source/previews/environment/bakery.png`
  - 4칸 구성: 왼쪽 위 정면(−Y), 오른쪽 위 옆면(+X), 왼쪽 아래 사선(게임과 비슷), 오른쪽 아래 실루엣. 왼쪽의 막대는 1 단위 자다.
  - 실루엣 칸만 보고도 무슨 건물인지 말할 수 있는지, 사선 칸에서 문·창·몰딩의 깊이가 보이는지, 부재가 떠 있거나 박혀 사라진 곳이 없는지, 박스 기울기 부호가 틀려 모양이 뒤집히지 않았는지 본다.
- 이번 회차 안에서 빌드는 최대 6번까지 해도 된다. 만족스러우면 더 돌리지 않는다.
- 비교 기준은 `assets/source/previews/environment/smithy.png`와 `build_smithy` 코드다.

## 5. 형태 목표

### 5.1 `entrance-house` — 깨어남의 전각 (Waking Shore lantern shrine)

지금: 한 단 기단 + 상자 몸통 + 모서리 각기둥 + 12각 돔 + 꼭대기 파란 보석. 1,016 tri. 상자에 돔을 얹은 정도로만 읽힌다. 이 건물은 섬 곳곳에 7채가 서 있는 '기본 전각'이므로 정체성은 유지하고 짜임새를 올린다.

1. **다단 기단**: 2~3단으로 물러나는 돌 기단. 각 단이 0.05 안팎씩 안으로 들어가고, 정면 문 앞에는 2~3칸 계단(또는 경사 턱)이 기단을 파고들어 문까지 이어진다. `stone_plinth`를 맨 아랫단에 쓰고 위 단은 더 밝은 돌(`stone_light`)로 구분한다.
2. **모서리 부벽**: 네 모서리에 아래가 넓고 위로 좁아지는(단이 진) 돌 부벽. 몸통 벽보다 0.04~0.06 튀어나와 모서리 그늘이 생긴다. 머리에 `shell_gold` 갓돌.
3. **아치 현관 차양·문설주 깊이**: 문을 벽 안으로 0.06 이상 들이고, 밝은 돌 문설주(양옆 기둥 + 아치 쐐기돌)가 두께를 갖고 둘러싼다. 문 위에 아치형 차양(작은 지붕 또는 아치 후드)이 두 개의 받침(까치발 또는 짧은 기둥)으로 벽에서 앞으로 나온다. 지금의 별 등불(양옆 파란 보석 등)은 남겨도 되고 차양과 어울리게 옮겨도 된다. 문 안쪽은 어둡게(`ink`) 두어 입구가 읽히게 한다.
4. **돔 하부 별자리 몰딩**: 돔이 앉는 자리에 2~3단 몰딩(처마 띠, 북(drum))을 두고, 그 띠에 금빛 별점과 별자리 선(`gold`, `gold_light`; `vein`/`inlay`/`stud` 사용 가능)을 상감한다. 별 장식은 정면과 옆면에서 각각 3~5개 정도, 0.05 이상 크기로.
5. **상부 수정 첨탑**: 꼭대기의 보석 하나를 청동 깃(`bronze`) 위에 선 수정 첨탑으로 바꾼다. 가운데 높은 수정 하나 + 둘레에 작은 수정 2~4개(`shard` 사용), 끝은 `star_blue_light`, 몸은 `star_blue`. 첨탑 끝이 전체 높이 1.40의 꼭대기다. 첨탑이 너무 가늘어 게임 크기에서 바늘처럼 사라지지 않게 밑동 반지름 0.06 이상.

옆면(±X)과 뒷면(+Y)에도 둥근 창 또는 좁은 아치 창 하나씩은 둔다(지금의 원형 창을 깊이 있게 다듬어도 된다).

### 5.2 `bakery` — 포무의 온기 화로당 (Hearth of Warmth pavilion)

지금: 8각 몸통 + 호박빛 줄무늬 돔 + 처마 둘레에 20면체 구름 공 8개 + 꼭대기 초승달. 1,588 tri. 구름 공이 따로따로 붙은 혹처럼 보이고, 굴뚝이 없어 '화로당'으로 읽히지 않는다.

1. **흐르는 구름 처마**: 구름 공 8개(`pb.add_foliage` 반복)를 없애고, 몸통 위를 한 바퀴 도는 **이어진** 구름 처마로 바꾼다. 예: `pb.add_loft`로 링 여러 개를 쌓되 링 반지름을 각도에 따라 물결치게(cos(k·θ), k=6~8, 16~24 분할) 해서 둥글게 말린 구름 띠를 만든다. 아랫면은 그늘색(`cream_shadow`), 윗면은 `cream`·`amber_cloud`로 2~3단. 공 무더기가 아니라 하나로 흐르는 처마로 읽혀야 한다. 처마가 기단(x ±0.80, y ±0.70)보다 밖으로 나가지 않게 한다.
2. **호박빛 화로 아치**: 정면 화로 입구를 깊이 있는 아치로. 청동 쐐기돌 테(`bronze`, `bronze_dark`) + 안쪽으로 단계적으로 밝아지는 호박빛 층(`amber_dark` → `amber` → `amber_light`)과 불꽃. 입구가 벽 안으로 0.06 이상 들어가 보여야 한다.
3. **굴뚝**: 돔 뒤쪽(+Y 쪽, 또는 뒤 사선)에서 솟는 굴뚝. 돌 또는 청동 몸통이 위로 조금 좁아지고, 머리에 넓은 갓과 호박빛 입(`amber_light` 또는 `gold_light`)이 있다. 몸통 굵기 0.12 이상. 꼭대기 장식(초승달)보다 낮게 두어 전체 높이를 늘리지 않는다. 굴뚝 몸통은 충돌 상자(|x| ≤ 0.75, |y| ≤ 0.65) 안.
4. **전면 공예 선반**: 정면 화로 옆(한쪽 또는 양쪽)에 낮은 선반이나 진열대(`wood`/`wood_light` 월석, `bronze` 받침)를 두고, 그 위에 면이 보이는 빵 덩이·씨앗 단지(각진 `cyl`·`gem`, `amber`, `cream_shadow`)를 올린다. 작은 공을 여러 개 붙이지 말고 선반 하나에 큰 덩이 3~5개로 읽히게 한다.

지금의 둥근 창, 돔, 꼭대기 초승달과 씨앗 장식은 정체성으로 남기되 위 4가지와 어울리게 다듬는다.

## 6. 하지 말 것

- 다른 게임·작품·브랜드를 닮게 만들지 않는다.
- 위 2절 구역 밖의 코드를 고치지 않는다. `ASSET_SPECS`, `main()`, `PALETTE`, 공용 도우미, 다른 `build_*` 함수 포함.
- 허용 명령 밖의 셸 명령을 시도하지 않는다. 거부되면 우회하지 말고 보고에 적는다.
- 이미지 생성 도구를 부르지 않는다.

## 7. 끝낼 때 보고 형식

마지막 답변을 아래 형식으로 쓴다(한국어).

```
## T032 agy 보고
- 이번 회차 빌드 횟수: N
- 마지막 [OK] 줄 2개(로그 그대로):
- 고친 구역: (함수/도우미 이름 목록)
- entrance-house 5항목 결과: 다단 기단 / 모서리 부벽 / 아치 현관 차양·문설주 / 돔 하부 별자리 몰딩 / 수정 첨탑 — 각 한 줄
- bakery 4항목 결과: 구름 처마 / 화로 아치 / 굴뚝 / 전면 공예 선반 — 각 한 줄
- 프리뷰 자체 확인 소견: (정면·사선·실루엣에서 본 것)
- 남은 문제·불확실한 점:
- 계약 확인: dims·collision·ASSET_SPECS·main()·공용 도우미·PALETTE 불변 / 기존 팔레트 키만 사용 / 이미지 생성 도구 미사용 / 허용 명령 외 셸 명령 미사용
```

## 8. 2회차 검수 의견 (Claude, 1회차 결과를 게임 화면 740×360·844×390에서 본 뒤)

1회차 결과(entrance-house 2,792 tri, bakery 2,784 tri)는 계약을 지켰고 프리뷰와 게임 화면 모두 크게 나아졌다. 게임 크기에서 아래 두 가지만 덜 읽힌다. 이 둘만 고치고 나머지 형태는 그대로 둔다.

1. **bakery 화로 아치 안쪽이 크림색으로 바랜다.** 게임 화면(AgX 톤매핑, 해가 화로 반대쪽)에서 화로 안 빛층이 연한 노랑·크림으로 보여 '불 피운 화로'로 읽히지 않는다. 1회차 전 버전의 진한 호박빛 문(`amber_dark`)이 오히려 따뜻하게 읽혔다. 화로 입구 안쪽의 넓은 면은 `amber_dark`·`amber`로 채우고, 가장 밝은 `amber_light`·`gold_light`는 입구 아래쪽 작은 불꽃 심(전체 개구부 면적의 1/4 이하)으로만 쓴다. 아치 안쪽 둘레(문설주 안 면)는 `bronze_dark`로 어둡게 해서 깊이가 보이게 한다.
2. **entrance-house 돔 아래 별자리 띠의 선이 가는 막대 조각처럼 흩어져 보인다.** 게임 크기에서 `gold` 선(굵기 0.018)과 `gold_light` 별 보석이 하얀 잔가지처럼 끊겨 보인다. 선은 굵기 0.028~0.032로 키우고 북(drum) 면에 붙여(띄우지 말고) 이어지게 하며, 별은 면마다 3개 이하로 줄이되 크기를 0.045 안팎으로 키운다. 뒷면 별은 없어도 된다.

- 삼각형은 두 건물 모두 1,800~2,800 tri를 유지한다.
- 고칠 곳과 계약, 허용 명령, 이미지 생성 금지는 1회차와 같다. 빌드는 최대 3번.
- 끝나면 7절 형식으로 보고한다.
