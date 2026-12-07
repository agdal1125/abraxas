# T031 롤아웃 agy 지시문: 성소 식생·암석·화단·수생·별꽃 재조형

- 작성: 2026-12-07, T031 하위 에이전트(Claude)
- 실행: agy CLI `gemini-4-neon-high`, 설정 `.agy-t031.json`, 작업 폴더는 이 worktree 루트
- 파일럿 지시문: `docs/tasks/T031-agy-brief.md` (빌드 파이프라인 사실, 형태 기준, 보고 형식). 이 문서와 함께 읽는다.
- 절차 원본: `docs/tasks/T031-T032-agy-blender.md`

실행 프롬프트가 지정한 **묶음 하나만** 수행한다. 다른 묶음의 함수는 고치지 않는다.

## 사람 지시 원문 (2026-12-07, 그대로)

> "~/.gemini/antigravity-cli/brain/213b9f38-4b9b-456e-bfe9-5de043ef35f5/asset-and-milestone-plan.md) 문서 읽고 작업 진행해줘. * 이미지 생성과 에셋 작업 관련해서는 agy의 Neon 을 사용하도록 해."

## 도구 규칙

1. **Do not call generate_image or any image generation tool.** (이미지 한도가 다 찼고 다른 에이전트가 쓴다.)
2. 파일 읽기는 내장 파일 도구로 한다. `ls`, `cat`, `type`, `Get-Content`, `python` 같은 셸 명령은 쓰지 않는다.
3. 파일 쓰기는 묶음이 지정한 생성기 파일 하나만 고친다(A·B·C는 `assets/source/environment/build_environment.py`, D는 `assets/source/environment/build_flowers.py`). `run_t031.py`, `run_t031_flowers.py`는 고치지 않는다.
4. 셸 명령은 아래 목록의 문자열만 허용된다. 글자 하나 바꾸지 말고, 셸 연산자(`&&`, `|`, `;`, 리디렉션)를 붙이지 않는다.
   - 묶음 A·B·C:
     ```
     "C:/Program Files/Blender Foundation/Blender 5.2/blender.exe" -b --python-exit-code 1 -P C:/Users/jake1/Desktop/abraxas/.claude/worktrees/agent-a7578566410bd103b/assets/source/environment/run_t031.py
     ```
     (거부되면 앞에 `& `를 붙인 형태)
   - 묶음 D:
     ```
     "C:/Program Files/Blender Foundation/Blender 5.2/blender.exe" -b --python-exit-code 1 -P C:/Users/jake1/Desktop/abraxas/.claude/worktrees/agent-a7578566410bd103b/assets/source/environment/run_t031_flowers.py
     ```
     (거부되면 앞에 `& `를 붙인 형태)
   - `run_t031.py`가 빌드하는 키 목록은 Claude가 묶음마다 맞춰 둔다. 빌드 로그의 `[OK]` 줄이 지금 묶음의 키와 같은지 확인한다.
5. git, npm, node, 커밋은 하지 않는다.
6. 권한 거부, HTTP 429, 한도 오류가 나면 우회하지 말고 바로 멈추고 보고한다.

## 계약 (절차 문서 4절 전문, 그대로)

- 에셋 키, 원점(밑면 중심, 지면 z=0), `ASSET_SPECS`의 `dims`·`collision`·`max_tri`·`max_kib`, 단일 재질 `AbraxasEnvMat`, 정점 색 `COLOR_0`(sRGB 팔레트 → 선형 1회 변환) + 선형 AO 1회, Draco 압축을 바꾸지 않는다. 기존 도우미(`box`, `cyl`, `orb`, `gem`, `shard`, `dome`, `arc_band`, `portal`, `vein`, `inlay`, `stud`, `stone_plinth`, `column`)를 먼저 쓴다.
- 고칠 수 있는 곳은 자기 트랙의 `build_<key>` 함수와, 그 바로 위에 새로 만드는 `# --- T031 ...`(또는 `T032`) 도우미 구역뿐이다. 공용 도우미·`ASSET_SPECS`·`main()`·다른 트랙 함수는 고치지 않는다(두 트랙이 같은 파일을 동시에 고친다).
- 플랫 셰이딩(`use_smooth=False`), 덩어리는 크게 겹치고 작은 공을 혹처럼 붙이지 않는다(`lessons.md` 아트 항목). 성소 팔레트는 `docs/art/art-bible.md` 5절과 `docs/design/cosmic-overhaul-canon.md` 4절.

이 롤아웃에서 구체적으로는 다음과 같다.

- `build_environment.py`의 T031 도우미는 이미 있는 `# --- T031 sanctum flora helpers ---` 구역(`build_lake_pavilion` 끝과 `build_tree_round` 사이) 안에 둔다. 이름은 `t031_`로 시작한다.
- **tree-round는 합격본이다.** `build_tree_round`와 tree-round가 쓰는 도우미(`t031_wobble_ring`, `t031_trunk`, `t031_branch`, `t031_cushion_cluster`)는 한 글자도 고치지 않는다. 다른 모양이 필요하면 인자를 바꿔 부르거나 새 `t031_` 도우미를 만든다.
- 묶음 B·C의 대상 함수(`build_rock_*`, `build_pebbles`, `build_flower_bed`, `build_water_*`)는 파일 안 원래 자리에 그대로 두고 본문만 바꾼다. 이 함수들 전용 새 도우미도 T031 도우미 구역 안에 둔다.
- `PALETTE`, `ASSET_SPECS`, `PartBuilder`, `BUILDERS`, `main()`, 그리고 목록에 없는 모든 함수(건축·소품 함수 포함)는 고치지 않는다.
- 색은 해당 파일의 `PALETTE["..."]` 키로만 지정한다.

## 파일럿에서 배운 것 (반드시 지킨다)

1. **경계 상자 재정렬**: `build_combined_object`가 경계 상자를 `dims`에 비균일로 맞추고 X·Y 중심을 원점으로 옮긴다. 처음부터 `dims` 크기로 조형해 축 배율이 1.0에서 5% 넘게 벗어나지 않게 하고, 바깥 끝을 X·Y 각각 ± 대칭으로 맞춰 밑동(충돌 원 중심)이 원점에 있게 한다. 가장 낮은 점은 z = 0(아래로 내려가는 부품 금지).
2. **우산·전등갓 금지**: 작은 꼭대기 고리로 뾰족하게 닫히는 loft, 위상이 같은 고리가 쌓여 방사형 살이 한 줄로 이어지는 loft는 35° 게임 시점에서 우산·전등갓·버섯 갓으로 읽힌다. 고리 위상을 층마다 반 칸씩 돌리고, 윗면은 넓게 닫는다.
3. **접시 금지**: 얇고 평평한 정다각형 판은 접시·받침대로 읽힌다. 덩어리에는 두께를 주고, 외곽은 불규칙하게 흔든다(정다각형 금지).
4. **명도**: 가장 밝은 톤은 윗면 가운데 작은 부분에만 쓴다. 식생·암석이 전각의 흰 돔보다 밝아 보이면 안 된다.
5. **20면체 금지**: `pb.add_foliage`, `pb.add_rock_poly`, `orb`, `pb.add_sphere`는 공·구겨진 공으로 읽힌다. 덩어리는 `pb.add_loft`로 손수 정한 고리(볼록 다각형)를 쌓아 만든다.
6. **게임 크기**: 주인공 키 0.74 u가 화면에서 약 70 CSS px다. 0.03 u보다 작은 부품은 거의 안 보인다. 큰 덩어리와 면의 명암으로 읽히게 한다.
7. 프리뷰는 형태 확인용이다. 합격 판정은 Claude가 게임 화면으로 한다. 프리뷰가 좋아 보여도 위 2~4를 다시 점검한다.
8. 뚜껑으로 닫히는 고리(loft의 첫·마지막 고리)는 볼록 다각형으로 둔다.

---

## 묶음 A: tree-layered 마지막 다듬기 + tree-slender, tree-young, bush

`run_t031.py` 대상: `tree-layered,tree-slender,tree-young,bush`. 고칠 함수: `build_tree_layered`, `build_tree_slender`, `build_tree_young`, `build_bush`, T031 도우미 구역.

### A-1 tree-layered (이번이 마지막 수정, 3회차 방향 유지)

3회차의 구름 전지 소나무 잎 방석 방향을 그대로 받는다. 다음만 고친다.
- 맨 아래 판의 폭이 바로 위 판 폭의 **1.25배를 넘지 않게** 한다(지금은 맨 아래 판이 커다란 10각 접시처럼 화면을 차지한다).
- 판 외곽을 정다각형이 아니라 **불규칙한 6~8각 덩어리**로 만든다(꼭짓점마다 반지름을 ±10~18% 다르게, 큰 볼록 2~3개). 판마다 **3~6°씩 다르게 기울인다**(방향도 판마다 다르게).
- 판끼리 수평 위치를 조금씩 어긋나게 둔다(0.06~0.14 u). 그 결과 전체 X·Y 바깥 끝이 **±0.55 대칭**이 되게 맞춰, 경계 상자 재정렬 뒤에도 줄기 밑동이 원점(충돌 원 반지름 0.20)에 있게 한다. 배율 1.0±5% 유지.
- 층 사이로 휜 줄기가 보이는 틈, 별빛 봉오리 5개, 높이 1.80, 톤(`lavender_leaf_dark`/`lavender_leaf`/뚜껑만 `lavender_leaf_light`), 320~680 tri는 유지한다.
- 이 묶음의 다음 회차부터 tree-layered는 다시 고치지 않는다.

### A-2 tree-slender (가는 은청 나무, dims 0.70 × 0.70 × 1.60, 충돌 반지름 0.16)

- 살펴보기 문구: "길쭉한 나무가 밤하늘을 향해 뻗어 있다.", "가느다란 가지 끝에서 별빛이 춤춘다."
- 지금은 은청 6각 방추 하나(달걀 모양)다. 다음으로 바꾼다.
- 짧은 뿌리 플레어(반지름 약 0.18~0.20)와 완만히 휜 가는 월장석 줄기(`t031_trunk` 재사용).
- 줄기를 따라 위로 갈수록 작아지는 **좁고 도톰한 잎 덩어리 4~6개**가 나선형으로 엇갈려 붙어 **위로 뻗는 불꽃·사이프러스 실루엣**을 만든다. 덩어리는 가로보다 세로가 긴 불꽃 혀 모양(두께 있음)이고 줄기 쪽으로 깊게 겹친다. 같은 크기 덩어리를 한 축에 쌓으면 눈사람처럼 읽힌다(2회차 검수). 덩어리 사이 홈이 실루엣에 보인다.
- 꼭대기는 가는 끝 + 별빛 봉오리. 옆 가지 끝 1~2곳에도 작은 봉오리(문구의 "가지 끝 별빛").
- 톤: `silver_leaf_dark` / `silver_leaf` / 뚜껑만 `silver_leaf_light`. 줄기 `wood_dark`·`nature_wood`·`wood_light`.
- 320~600 tri.

### A-3 tree-young (어린 산호 나무, dims 0.66 × 0.66 × 1.20, 충돌 반지름 0.12)

- 문구: "어린 나무에 빛나는 새잎이 돋았다.", "작은 잎들이 새로운 바람을 반긴다."
- 지금은 막대 위 산호색 20면체 공 3개다. 다음으로 바꾼다.
- 가늘고 한 번 휜 어린 줄기(뿌리 플레어 반지름 약 0.13~0.15), 줄기 중간에서 갈라지는 짧은 가지 1~2개.
- **작은 쿠션 잎 무리 2~3개**(`t031_cushion_cluster` 재사용 또는 같은 원리, 크기는 tree-round의 약 0.45배). 가장 큰 무리가 위, 작은 무리가 가지 끝에서 높이를 달리한다. 무리 사이로 줄기와 하늘이 보여 '어리고 성긴' 인상.
- 새잎 느낌: 무리 위 띠는 `coral_leaf_light`, 가운데 `coral_leaf`, 아래 `coral_leaf_dark`. 별빛 봉오리 2개(`pale_gold_light`).
- 240~480 tri.

### A-4 bush (성소 관목, dims 0.60 × 0.50 × 0.40, 충돌 반지름 0.22, max 500 tri / 30 KiB)

- 지금은 짧은 막대 위 20면체 공 3개(청록·라벤더)다.
- 줄기는 보이지 않거나 아주 짧게. **낮은 쿠션 덩어리 3~4개**가 서로 깊게 겹쳐 땅에 앉은 관목. 가장 큰 덩어리가 가운데, 작은 덩어리는 가장자리에서 낮게. 맨 아래는 땅에 닿아 넓게 퍼지는 어두운 밑단(접지)으로 떠 보이지 않게.
- 톤: 큰 덩어리 `nature_leaf_dark`/`nature_leaf`/뚜껑 `nature_leaf_light`, 한 덩어리는 `lavender_leaf_dark`/`lavender_leaf`/뚜껑 `lavender_leaf_light`. 별빛 봉오리 1~2개.
- X·Y 바깥 끝 ±0.30 / ±0.25 대칭.
- 200~420 tri.

### 묶음 A 자체 확인

- `[OK]` 줄 4개(tree-layered, tree-slender, tree-young, bush)와 tri·bytes·bounds.
- 프리뷰 `assets/source/previews/environment/<key>.png` 네 장을 모두 연다. 왼쪽 아래 3/4 칸과 실루엣 칸을 본다.
- 판정 항목: 우산·전등갓·접시로 읽히지 않는가 / 20면체 공 인상이 없는가 / 줄기 밑동이 원점 십자 위인가 / 덩어리 사이 홈이 실루엣에 보이는가 / 네 나무(tree-round 포함)가 실루엣으로 서로 구별되는가 / tri 범위.

---

## 묶음 B: rock-large, rock-small, pebbles

`run_t031.py` 대상: `rock-large,rock-small,pebbles`. 고칠 함수: `build_rock_large`, `build_rock_small`, `build_pebbles`, T031 도우미 구역(새 도우미는 `t031_` 이름).

목표: 구겨진 20면체 공 인상을 없애고 **각진 성운석 절리 + 바닥 접지 스커트 + 작은 수정 결 포인트**로 만든다.
- **절리**: 돌 하나를 큰 평면으로 깎인 볼록 덩어리 1~3개로 만든다. `pb.add_loft`에 손으로 정한 불규칙 볼록 고리(5~7각)를 3~4단 쌓고, 윗면은 한쪽으로 기운 넓은 평면(경사 8~20°)으로 닫는다. 덩어리 사이에 갈라진 틈(절리선)이 보이게 둘째 덩어리를 약간 기울여 붙인다. 각 면이 크고 평평해 빛 받는 면과 그늘 면이 뚜렷해야 한다.
- **접지 스커트**: 맨 아래에 돌보다 4~8% 넓고 낮은(높이의 10~15%) 어두운 띠(`nature_stone_dark`)를 둘러 땅에 박힌 것처럼 보이게 한다. z = 0 아래로 내리지 않는다.
- **수정 결 포인트**: 절리 틈이나 윗면 가장자리에 작은 수정 1~3개(`shard` 또는 `gem`, 색 `violet` · `lavender_leaf_light` · `star_blue_light` 중). 지금 rock-large의 큰 보라 결정 하나(높이 0.30)는 너무 커서 소품처럼 보이니 줄인다(높이 0.08~0.16).
- 톤: 몸통 `nature_stone`, 위를 보는 면 `nature_stone_light`, 스커트와 아래 `nature_stone_dark`. 돌이 전각 돔보다 밝으면 안 된다.

| 키 | dims | 충돌 반지름 | 예산 | 목표 tri |
| --- | --- | --- | --- | --- |
| rock-large | 0.80 × 0.72 × 0.52 | 0.36 | 600 / 35 KiB | 140~380 |
| rock-small | 0.40 × 0.36 × 0.28 | 0.18 | 300 / 20 KiB | 70~200 |
| pebbles | 0.26 × 0.24 × 0.06 | 없음 | 160 / 15 KiB | 50~150 |

- pebbles: 납작하고 각진 돌 3~4개(크기 다름) + 진주빛 조각 하나(`cream`). 각 돌은 윗면이 기운 낮은 볼록 덩어리. 높이 0.06 안에서.
- rock-large와 rock-small은 서로 다른 실루엣(rock-large는 두 덩어리가 기댄 모양, rock-small은 한 덩어리에 기운 윗면).
- 이 돌들은 지도에 수십 개 흩어져 쓰인다. 같은 모양 반복이 눈에 띄지 않게 한 방향만 특징적인 비대칭으로 둔다.

### 묶음 B 자체 확인

- `[OK]` 줄 3개. 프리뷰 `rock-large.png`, `rock-small.png`, `pebbles.png`를 연다.
- 판정: 구겨진 공으로 읽히지 않는가 / 큰 평면과 절리 틈이 보이는가 / 스커트로 땅에 박혀 보이는가 / 수정이 작은 포인트로만 보이는가 / 원점 정렬.

---

## 묶음 C: flower-bed, water-flower, water-reed

`run_t031.py` 대상: `flower-bed,water-flower,water-reed`. 고칠 함수: `build_flower_bed`, `build_water_flower`, `build_water_reed`, T031 도우미 구역.

### C-1 flower-bed (dims 0.70 × 0.50 × 0.25, 충돌 없음, max 600 tri / 35 KiB, 목표 300~560)

- 문구: "가지런한 별꽃밭에 달빛이 내려앉았다.", "꽃밭 위로 작은 빛가루가 천천히 흔들린다."
- 지금은 석판 상자 위 납작한 청록 둔덕과 보석 꽃이라 '연잎 올린 쟁반'처럼 보인다.
- **깎인 별자리 석판 테두리**: 낮은 석판 테두리 4변(높이 약 0.07~0.09, 두께 0.05~0.06). 모서리는 비스듬히 깎고(단차·모따기), 테두리 윗면에 얇은 금빛 별자리 선(`inlay`, `shell_gold`)과 별 박이(`stud` 또는 작은 `gem`) 2~3개. 테두리 톤 `stone` / 윗면 `stone_light` / 바깥 아래 `stone_dark`.
- **화단 안쪽**: 어두운 흙(`indigo` 또는 `nature_stone_dark`)을 테두리보다 조금 낮게 채우고, 그 위에 **고저차가 있는 별꽃·수정 잎**:
  - 수정 잎: 가늘고 기운 결정 잎 6~10개(`shard`, 색 `nature_leaf`/`silver_leaf`/`teal_muted`), 높이 0.06~0.14로 들쭉날쭉.
  - 별꽃: 줄기(가는 `cyl`) 위 5각 별꽃 5~7송이를 **세 높이(약 0.12 / 0.17 / 0.23)** 로. 꽃은 납작한 원판이 아니라 꽃잎이 위로 살짝 오므린 작은 별(얕은 loft 또는 `gem` 조합). 색은 `coral_leaf_light`, `pale_gold_light`, `lavender_leaf_light`, `star_blue_light`, `blossom_white` 중 3~4색, 가운데 `gold`.
- 가장 높은 꽃이 0.25 높이를 정한다. 테두리가 0.70 × 0.50 바깥 끝(± 대칭)을 정한다.

### C-2 water-flower (dims 0.28 × 0.26 × 0.12, 충돌 없음, max 500 tri, 목표 140~320)

- 문구: "물꽃 곁으로 별빛 잔물결이 번진다.", "꽃잎이 작은 구름처럼 물 위에 떠 있다."
- 지금은 8각 청록 원판 + 라벤더 20면체 + 금 구슬이다.
- **연잎**: 한쪽이 V자로 갈라진 얇은 잎판(볼록 조각 2개로 만들어 홈이 메워지지 않게), 톤 `teal_dark`/윗면 `teal_muted`. 작은 둘째 잎 하나.
- **별 연꽃**: 뾰족한 꽃잎 두 겹(바깥 5~6장은 넓게 벌어지고, 안쪽 4~5장은 위로 오므림, 위상 엇갈림). 톤 `lavender_leaf_light`(바깥) · `blossom_white`(안쪽), 가운데 `gold_light`. 위에서 봐도 구름 같은 겹꽃으로 읽히게.

### C-3 water-reed (dims 0.26 × 0.24 × 0.35, 충돌 없음, max 500 tri, 목표 140~340)

- 문구: "갈대가 물결에 맞춰 흔들린다.", "물가의 갈대들이 속삭이며 인사를 건넨다."
- 지금은 굵기가 같은 원기둥 4개 위 금색 원기둥이다.
- 밑동에서 모여 올라가는 **납작하고 끝이 가늘어지는 잎 리본 5~7장**(서로 다른 방향으로 휘고 길이 다름, 한두 장은 중간에서 꺾임). 톤 `nature_leaf_dark`/`nature_leaf`/끝 `silver_leaf`.
- **이삭 2~3개**: 가는 줄기 끝의 길쭉한 각진 이삭(`pale_gold` · `pale_gold_dark`, 위 끝 `pale_gold_light`), 높이를 달리한다.
- 밑동 작은 물 위 받침(`teal_dark`, 낮게)으로 수면에 꽂힌 느낌.

### 묶음 C 자체 확인

- `[OK]` 줄 3개, 프리뷰 세 장. 판정: 쟁반·원판으로 읽히지 않는가 / 꽃이 세 높이로 보이는가 / 테두리가 깎인 석판으로 보이는가 / 연꽃이 겹꽃으로, 갈대가 잎 리본과 이삭으로 읽히는가 / 원점 정렬.

---

## 묶음 D: build_flowers.py의 flower-cluster-* 5종

`run_t031_flowers.py`가 `build_flowers.py`의 6키(꽃 5종 + `grass-small`)를 모두 빌드한다(프리뷰 `flowers.png`가 6키를 한 장에 그리기 때문). 고칠 함수: `build_wildflower_cluster` 하나와, 그 바로 위에 새로 만드는 `# --- T031 flower helpers ---` 구역(이름 `t031_`로 시작). `build_flowers.py`의 `PALETTE`, `FLOWER_SPECS`, `PartBuilder`, `build_grass_small`, `render_flowers_preview`, `update_asset_metadata`, `main()`은 고치지 않는다(**grass-small 결과는 바뀌면 안 된다**).

- 이 파일의 `PartBuilder`는 `build_environment.py`와 다른 클래스다. 쓸 수 있는 메서드: `add_box`, `add_cylinder`, `add_sphere`, `add_plump_petal`, `add_flower_head`. `add_loft`는 없다(필요하면 T031 구역에 bmesh로 같은 원리의 도우미를 만들고 `pb._finalize_part_mesh(bm, color_hex, smooth=False)`로 넘긴다).
- 키별 색은 `spec["petal_color"]`, `spec["center_color"]`를 그대로 쓴다. 잎·줄기는 `PALETTE["nature_leaf_dark"]`, `PALETTE["nature_leaf"]`, `PALETTE["nature_leaf_light"]`.
- dims 0.28 × 0.28 × 0.14~0.17, max 300 tri / 20,000 B, 충돌 없음.

목표: 지금의 **납작한 불가사리 인상**을 없앤다. 원인은 바닥에 X자로 눕힌 잎 4장과 같은 높이·같은 방향으로 펼친 꽃잎이다.
- **줄기 높낮이**: 꽃 3송이 + 봉오리 1개의 높이를 뚜렷이 다르게(대략 전체 높이의 100% / 75% / 55%, 봉오리 40%). 줄기는 곧지 않고 바깥으로 살짝 벌어진다.
- **꽃잎 기울기**: 꽃마다 머리를 서로 다른 방향으로 15~35° 기울이고, 꽃잎은 위로 오므린 얕은 그릇(컵)으로 만들어 35° 위에서 봐도 꽃잎 안쪽과 바깥쪽 명암이 갈린다. 꽃잎 수는 5장 유지.
- **잎**: 바닥에 눕힌 X자 잎 4장 대신, 밑동에서 30~55° 솟은 잎 3~4장을 방향과 길이를 다르게(잎 하나는 줄기 중간에서). 잎끼리 정확히 90°로 벌어지지 않게.
- 다섯 키의 seed로 회전·높이 배치가 조금씩 달라지게 한다.

### 묶음 D 자체 확인

- `[OK]` 줄 6개(꽃 5종 + grass-small). grass-small 줄의 tri·bytes가 바뀌지 않았는지 확인한다(빌드 전 `asset-metadata.json`의 `grass-small` 항목과 비교).
- 프리뷰 `assets/source/previews/environment/flowers.png`(위 절반 3/4 게임 시점, 아래 절반 정면과 0.6 m 마네킹)를 연다.
- 판정: 불가사리처럼 납작하게 퍼져 보이지 않는가 / 꽃 세 높이가 정면에서 보이는가 / 3/4 시점에서 꽃잎 컵의 안팎 명암이 보이는가 / 300 tri 안인가.

---

## 끝낼 때 보고 형식

```
T031 ROLLOUT REPORT (batch X)
- edited: <functions>, helper block (helper names: ...)
- other code touched: none   (아니면 무엇을 왜)
- build runs: N
- [OK] lines (마지막 빌드 그대로 복사):
  ...
- per key: shape summary, tones used, tri
- preview self-check (항목마다 yes/no와 한 줄 이유):
  ...
- known issues / doubts:
  ...
- tools refused or errors: none (아니면 그대로)
```

빌드와 프리뷰 확인은 한 회차에 최대 3번이다. 그 안에 기준을 못 맞추면 그 상태로 멈추고 무엇이 안 되는지 보고한다.
