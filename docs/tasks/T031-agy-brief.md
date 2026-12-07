# T031 파일럿 agy 지시문: 성소 수목 2종 재조형 (tree-round, tree-layered)

- 작성: 2026-12-07, T031 하위 에이전트(Claude)
- 실행: agy CLI `gemini-4-neon-high`, 설정 `.agy-t031.json`, 작업 폴더는 이 worktree 루트
- 절차 원본: `docs/tasks/T031-T032-agy-blender.md`

## 사람 지시 원문 (2026-12-07, 그대로)

> "~/.gemini/antigravity-cli/brain/213b9f38-4b9b-456e-bfe9-5de043ef35f5/asset-and-milestone-plan.md) 문서 읽고 작업 진행해줘. * 이미지 생성과 에셋 작업 관련해서는 agy의 Neon 을 사용하도록 해."

이 지시에 따라 GLB 조형, 즉 Blender 생성기 함수를 쓰고 고치는 일은 당신(agy Neon)이 한다. Claude는 이 지시문을 쓰고, 결과를 검수하고, 게임 화면을 캡처하고, 커밋한다.

## 반드시 지킬 도구 규칙

1. **Do not call generate_image or any image generation tool.** (지금 다른 에이전트가 이미지 생성 한도를 혼자 쓰고 있다. 이 작업은 이미지 생성이 아니라 Python 생성기 조형이다.)
2. 파일 읽기는 내장 파일 도구로 한다. `ls`, `cat`, `type`, `Get-Content`, `python` 같은 셸 명령은 쓰지 않는다. 자동 거부된다.
3. 파일 쓰기는 `assets/source/environment/build_environment.py` 하나만 고친다. 다른 파일은 만들지도 고치지도 않는다. 이 폴더의 `run_t031.py`도 고치지 않는다.
4. 셸 명령은 아래 한 줄만 허용된다. 글자 하나도 바꾸지 말고 그대로 실행한다(따옴표 포함). 셸 연산자(`&&`, `|`, `;`, 리디렉션)를 붙이지 않는다.

```
"C:/Program Files/Blender Foundation/Blender 5.2/blender.exe" -b --python-exit-code 1 -P C:/Users/jake1/Desktop/abraxas/.claude/worktrees/agent-a7578566410bd103b/assets/source/environment/run_t031.py
```

PowerShell이 따옴표로 시작하는 명령을 거부하면 앞에 `& `를 붙인 형태 하나만 더 허용된다.

```
& "C:/Program Files/Blender Foundation/Blender 5.2/blender.exe" -b --python-exit-code 1 -P C:/Users/jake1/Desktop/abraxas/.claude/worktrees/agent-a7578566410bd103b/assets/source/environment/run_t031.py
```

이 명령은 `tree-round`, `tree-layered` 두 키만 부분 빌드한다(약 10초). GLB, 프리뷰 PNG, `asset-metadata.json`은 Blender가 쓴다. 당신이 직접 쓰지 않는다.

5. git 명령, npm, node, 커밋은 하지 않는다. 커밋은 Claude가 한다.
6. 권한 거부나 HTTP 429 같은 한도 오류가 나면 우회하지 말고 바로 멈춘 뒤, 어떤 도구에서 무슨 오류가 났는지 보고한다.

## 계약 (절차 문서 4절 전문, 그대로)

- 에셋 키, 원점(밑면 중심, 지면 z=0), `ASSET_SPECS`의 `dims`·`collision`·`max_tri`·`max_kib`, 단일 재질 `AbraxasEnvMat`, 정점 색 `COLOR_0`(sRGB 팔레트 → 선형 1회 변환) + 선형 AO 1회, Draco 압축을 바꾸지 않는다. 기존 도우미(`box`, `cyl`, `orb`, `gem`, `shard`, `dome`, `arc_band`, `portal`, `vein`, `inlay`, `stud`, `stone_plinth`, `column`)를 먼저 쓴다.
- 고칠 수 있는 곳은 자기 트랙의 `build_<key>` 함수와, 그 바로 위에 새로 만드는 `# --- T031 ...`(또는 `T032`) 도우미 구역뿐이다. 공용 도우미·`ASSET_SPECS`·`main()`·다른 트랙 함수는 고치지 않는다(두 트랙이 같은 파일을 동시에 고친다).
- 플랫 셰이딩(`use_smooth=False`), 덩어리는 크게 겹치고 작은 공을 혹처럼 붙이지 않는다(`lessons.md` 아트 항목). 성소 팔레트는 `docs/art/art-bible.md` 5절과 `docs/design/cosmic-overhaul-canon.md` 4절.

이 작업에서 구체적으로는 다음과 같다.

- 고칠 함수: `build_tree_round`, `build_tree_layered` 두 개뿐이다. 함수 이름과 `BUILDERS` 등록은 그대로 둔다.
- 새 도우미가 필요하면 `build_lake_pavilion` 함수 끝과 `def build_tree_round` 사이에 `# --- T031 sanctum flora helpers ---` 주석으로 시작하는 구역을 만들어 그 안에만 둔다. 도우미 이름은 `t031_`로 시작한다(예: `t031_trunk`, `t031_cloud_tier`). T032 에이전트가 같은 파일의 건축 함수를 동시에 고치므로 이름이 겹치면 안 된다.
- `build_tree_slender`, `build_tree_young`, `build_bush`, 기타 모든 함수, `PartBuilder` 클래스, `PALETTE`, `ASSET_SPECS`, `main()`은 한 글자도 고치지 않는다.
- 색은 `PALETTE["..."]` 키로만 지정한다. 새 hex를 만들지 않는다.
- `PartBuilder` 메서드는 `pb.add_loft(rings, tone)`, `pb.add_box(...)`, `pb.add_cylinder(..., smooth=False)`처럼 플랫으로 쓴다. `pb.add_foliage`(찌그러진 20면체 공)와 `orb`는 수관 덩어리로 쓰지 않는다. 지금 tree-round가 공 덩어리로 읽히는 원인이 바로 이것이다.

## 빌드 파이프라인에서 알아야 할 사실

`main()`의 `pb.build_combined_object(key, spec["dims"])`가 모든 부품을 합친 뒤 다음을 한다.

1. **경계 상자를 `dims`에 비균일로 맞춰 늘이거나 줄인다.** X·Y는 경계 상자 중심을 원점으로 옮기고, Z는 가장 낮은 점을 0으로 옮긴 뒤 높이를 `dims`의 세 번째 값에 맞춘다.
   - tree-round `dims` = 1.02 × 1.02 × 1.50, 충돌 원 반지름 0.16(원점 중심)
   - tree-layered `dims` = 1.10 × 1.10 × 1.80, 충돌 원 반지름 0.20(원점 중심)
   - 그러니 **처음부터 이 크기로 조형한다.** 축마다 배율이 1.0에서 5% 넘게 벗어나지 않게 한다.
   - **수관이 비대칭이어도 가장 바깥 끝은 X와 Y 각각 ± 대칭으로 맞춘다**(예: 가장 왼쪽 덩어리 끝 x = -0.51, 가장 오른쪽 끝 x = +0.51). 그렇지 않으면 경계 상자 중심이 움직여 줄기 밑동이 원점에서 벗어나고, 게임의 충돌 원과 보이는 줄기가 어긋난다. 줄기 밑동 중심은 원점에서 0.03 안에 있어야 한다.
   - 가장 낮은 점은 뿌리 플레어 밑면 z = 0이다. 아무것도 z < 0으로 내리지 않는다(`shard`의 기본 `sink=0.02`를 쓰면 0을 넘겨 밑으로 내려가니 쓸 때 `sink=0.0`).
   - 가장 높은 점은 별빛 봉오리 끝이다. 이것이 `dims` 높이를 정한다.
2. 삼각형으로 쪼갠 뒤 삼각형 수를 센다. 빌드가 `max_tri` 1200과 `max_kib` 60을 단언한다. **이번 목표는 키마다 320~680 tri다.**
3. 부품마다 정점 색에 AO를 한 번 곱한다(부품 아래쪽과 아래를 보는 면이 0.78~0.88배로 어두워짐). 그래서 한 덩어리를 아래·가운데·위 층으로 나눠 다른 톤을 주면 자체 그림자 층위가 생긴다.
4. 각 팔레트 색이 GLB 안 어딘가에서 거의 원색으로 측정돼야 한다(±6/255, `verify_glb_colors`). 위를 보는 면이 하나도 없는 아주 작은 부품에만 쓴 색은 이 검사에 걸릴 수 있다. 실패하면 `[COLOR VERIFY FAIL]`이 나오고 빌드가 멈춘다.

## 형태 목표

게임 카메라는 정사영, 35° 내려다봄, Blender 좌표로 +X·-Y 쪽 대각선 위에서 본다. 프리뷰 왼쪽 아래 칸(iso)이 대략 그 시점이다. 게임 화면에서 tree-round 한 그루는 세로 약 140 CSS px, 주인공은 약 70 px로 보인다. 0.04 u보다 작은 장식은 거의 안 보이니 큰 덩어리와 층의 명암으로 읽히게 한다.

### 두 나무 공통

- **뿌리 플레어**: 밑면은 줄기보다 넓게 벌어진 6~7각 받침. 반지름은 충돌 원 반지름 + 0.02~0.06(tree-round 약 0.18~0.21, tree-layered 약 0.22~0.25). 뿌리 쪽 고리를 살짝 들쭉날쭉하게 하면 뿌리처럼 읽힌다. 단, 뚜껑으로 닫히는 고리(첫·마지막 고리)는 볼록 다각형으로 둔다(오목 n각형 뚜껑은 삼각화 때 메워지거나 뒤틀린다).
- **완만히 휜 월장석 줄기**: `pb.add_loft`로 6~7각 고리 4~5개를 쌓되, 위로 갈수록 가늘어지고 중심이 한쪽으로 부드럽게 휜다(최대 옆 변위 0.06~0.10). 꺾이지 말고 곡선으로 보이게. 톤은 `nature_wood`를 바탕으로, 밑동은 `wood_dark`, 빛 받는 위쪽 고리는 `wood_light`처럼 층을 준다. 줄기에서 수관으로 들어가는 짧은 가지 1~2개는 있어도 된다.
- **3~5개의 비대칭 다층 성운 수관 클러스터**: 공이 아니라 **납작하고 각진 '성운 구름판'** 덩어리. 한 클러스터는 `pb.add_loft`로 고리 3~4개(아래 좁음 → 가운데 가장 넓음 → 위 좁고 낮은 왕관)를 쌓은 렌즈·방석 모양이고, 아래 띠·가운데 띠·위 띠에 어두운→중간→밝은 톤을 준다(`dome`의 띠별 톤과 같은 원리). 고리는 7~9각, 위상과 반지름을 클러스터마다 조금씩 달리해 대칭으로 보이지 않게 한다.
  - 클러스터들은 크기·높이·기울기가 서로 다르고, **크게 겹쳐** 하나의 수관을 이룬다. 덩어리 사이에 실루엣의 홈(노치)이 보여야 한다.
  - 작은 공·작은 판을 덩어리 표면에 혹처럼 붙이지 않는다.
- **상단 별빛 봉오리 액센트**: 수관 위쪽과 층 사이에 `gem`(쌍뿔 결정) 3~5개. 하나는 가장 높은 꼭대기에 올라가 실루엣 끝을 만든다. 색은 `pale_gold_light` 또는 `gold`. 크기는 반지름 0.04~0.07, 높이 0.09~0.15(너무 작으면 게임에서 안 보이고, 너무 크면 장난감처럼 보인다).
- 모든 면은 플랫 셰이딩이다. `pb.add_loft`는 이미 플랫이다.

### tree-round (둥근 성운 나무, 청록)

- 살펴보기 문구가 "둥근 나무 그늘", "둥근 잎"이므로 전체 수관 외곽은 **넓고 둥근 우산형**으로 읽혀야 한다. 단 하나의 공이 아니라 크고 작은 구름판 4~5개가 겹친 둥근 무리.
- 수관은 줄기 위 약 z 0.62~1.40에, 가장 넓은 폭은 거의 1.02. 가장 큰 클러스터 하나가 중앙 위, 나머지가 그 둘레에 높이를 달리해 비대칭으로 겹친다.
- 톤: 아래 띠 `nature_leaf_dark`, 가운데 `nature_leaf`, 위 `nature_leaf_light`. 한두 클러스터의 위 띠에 `silver_leaf_light`나 `silver_leaf`를 섞어 성운 빛을 준다.
- 줄기는 짧고 굵다(수관 아래 노출 높이 약 0.45~0.6).

### tree-layered (겹 성운 나무, 라벤더)

- 살펴보기 문구가 "겹겹이 쌓인 잎 사이로 별빛이 샌다"이므로 **층이 위로 쌓인 나무**로 읽혀야 한다. 지금의 원뿔 3단(대칭 피라미드)은 버린다.
- 휜 줄기를 따라 납작한 구름판 층 3~4개가 위로 올라가며 작아지고, **층마다 중심이 줄기의 휜 방향을 따라 번갈아 어긋난다**(비대칭). 층과 층 사이 틈으로 줄기와 별빛 봉오리가 살짝 보인다.
- 가장 아래 층이 가장 넓어(폭 약 1.10) 경계 상자의 X·Y를 정한다. 꼭대기는 작은 층 또는 별빛 봉오리로 끝난다(높이 1.80).
- 톤: 아래 띠 `lavender_leaf_dark`, 가운데 `lavender_leaf`, 위 `lavender_leaf_light`. 맨 위 층 한두 곳에 `violet` 또는 `star_blue_light`를 섞어도 된다.
- tree-round와 나란히 놓았을 때 실루엣으로 바로 구별되어야 한다(둥근 무리 대 위로 쌓인 층).

### 하지 말 것

- 20면체 공(`add_foliage`, `orb`, `add_sphere`)으로 수관을 만들기.
- 완전 대칭 원뿔·피라미드.
- 0.03 u보다 작은 부품을 수십 개 뿌리기(삼각형 낭비, 게임에서 안 보임).
- 초록 계열 새 색, 발광 재질, 텍스처, 두 번째 재질.

## 자체 확인 (반복)

1. `build_environment.py`의 두 함수(와 T031 도우미 구역)를 고친다.
2. 허용된 Blender 명령을 실행한다. 출력에서 다음 줄을 찾는다.
   - `[OK] tree-round       | tri=... | bytes=... | bounds=1.02x1.02x1.5`
   - `[OK] tree-layered     | tri=... | bytes=... | bounds=1.1x1.1x1.8`
   - `Traceback`, `AssertionError`, `[COLOR VERIFY FAIL]`이 있으면 고치고 다시 실행한다.
3. **프리뷰 PNG를 내장 파일 도구로 직접 열어 눈으로 본다.**
   - `assets/source/previews/environment/tree-round.png`
   - `assets/source/previews/environment/tree-layered.png`
   - 4칸 배치: 왼쪽 위 정면(-Y에서), 오른쪽 위 측면(+X에서), 왼쪽 아래 3/4 게임 시점, 오른쪽 아래 실루엣(같은 3/4 시점, 단색). 왼쪽의 세로 막대는 1 m 자, 바닥 십자는 원점이다.
4. 다음을 스스로 판정한다. 하나라도 아니면 고쳐서 2~3을 다시 한다.
   - 실루엣 칸에서 수관이 **겹친 큰 덩어리 3~5개**로 읽히는가(하나의 동그라미, 혹 붙은 덩어리가 아님)
   - 줄기가 **완만하게 휘어** 보이고 밑동이 뿌리처럼 벌어지는가
   - 줄기 밑동이 바닥 십자(원점) 위에 있는가
   - 덩어리마다 아래 어둡고 위 밝은 **층의 명암**이 보이는가
   - 꼭대기에 별빛 봉오리가 실루엣 끝으로 보이는가
   - 두 나무가 실루엣만으로 구별되는가
   - tri가 320~680 안인가
5. 빌드와 프리뷰 확인은 4회 안에서 끝낸다. 4회 해도 기준을 못 맞추면 그 상태에서 멈추고 무엇이 안 되는지 보고한다.

## 끝낼 때 보고 형식

마지막 응답에 아래를 그대로 채워 쓴다.

```
T031 PILOT REPORT
- edited: build_tree_round, build_tree_layered, T031 helper block (helper names: ...)
- other code touched: none   (아니면 무엇을 왜)
- build runs: N
- [OK] lines (마지막 빌드 그대로 복사):
  ...
- tree-round: clusters=N, trunk curve=..., root flare radius=..., star buds=N, tones used=...
- tree-layered: tiers=N, offsets=..., root flare radius=..., star buds=N, tones used=...
- preview self-check (항목마다 yes/no와 한 줄 이유):
  ...
- known issues / doubts:
  ...
- tools refused or errors: none (아니면 그대로)
```
