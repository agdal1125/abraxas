# Abraxas 우주·원형 전면 개편 정본 명세 (R0 Canon & Contract)

상태: 2026-12-01 사람 승인(G5 확정), 2026-12-04 캐릭터 외형 개정(셀렌 여우신, 데미 흰 강아지) · 모든 병렬 에이전트(코드, 대사, 3D 아트, 시네마틱, UI)의 단일 기준 문서.

## 1. 개편 핵심 원칙

1. **왜 Abraxas인가**: 플레이어가 여정 속 선택들을 통해 **(1) 나의 우주의 형태(나)**, **(2) 내 파동과 자연스럽게 맞물리는 존재(나와 어울리는 상대)**, **(3) 내가 의식·무의식중에 동경하는 타자의 형상(내가 원하는 이상적인 상대)** 세 개의 거울을 마주하는 몽환적 자기탐색 어드벤처.
2. **성별·히어로/히로인·인간 외형 전면 폐기**: 살구색 피부, 인간 머리카락, 수염, 원피스, 제빵모 등 모든 인간·성별·세속 직업 단서를 제거한다. 모든 등장 존재는 **성별이 없는 동물+신성(원형 신수) 및 성소의 정령**으로 구성한다.
3. **내부 ID 불변 · 외부 표현 전면 전환**: 서버 상태 기계, 24개 재개 지점, 38+4 측정 문항 가중치·역균형, 월드 이동·충돌 좌표를 보존하기 위해 내부 식별자(`lumi`, `moka`, `echo`, `or`, `s1j2`, `v1j2`, `t1p2`, `s2j2`, 세그먼트명, 문항 ID)는 유지하고 표시명·대사·3D 모델·조명·결말만 전환한다.

---

## 2. 세계관 · 장소 · 등장 존재 정본 표 (KO / EN)

### 2.1 세계 및 구역 명칭 (`map.zones` 키 유지)

| 내부 키 | 구 명칭 (폐기) | 신규 한국어 명칭 | 신규 영어 명칭 | 공간 콘셉트 |
| --- | --- | --- | --- | --- |
| `village` (세계명) | 도리마을 | **경계의 성소** (별껍질 섬) | **Astral Sanctum** | 거울의 바다 위에 떠 있는 알 모양의 몽환 성소 섬 |
| `entrance` | 마을 입구 | **깨어남의 기슭** | **Waking Shore** | 알에서 깨어나 처음 닿는 별모래 기슭과 경계 비석 |
| `plaza` | 광장 | **성좌의 마당** | **Starlight Court** | 네 신수의 별빛이 모이는 중심 제단과 연회 마당 |
| `bakery` | 빵집 | **온기의 화로** | **Hearth of Warmth** | 식은 꿈씨앗과 별열매를 데워 온기를 나누는 구름 화로 |
| `library` | 도서관 | **별자리 서고** | **Archive of Stars** | 별의 궤적과 잊힌 꿈 기록석을 갈무리하는 천문 서고 |
| `smithy` | 대장간 | **시간의 모루** | **Anvil of Time** | 멈춘 행성 태엽과 공명의 종을 단련하는 청동 성소 |
| `lake` | 호숫가 | **거울 호수** | **Mirror Lake** | 밤하늘 성운이 비치는 고요한 내면의 수면 |
| `gate` | 기억의 문 | **기억의 문** | **Gate of Memory** | 아브락사스의 알 파편이 모여 열리는 경계의 문 |
| `festival` (구간명) | 축제의 밤 | **성좌의 밤** | **Night of Constellations** | 네 신수의 빛이 모여 잠든 하늘의 성좌를 깨우는 밤 |

### 2.2 주인공 · 길잡이 · 주역 4신수 · 작은 정령 명칭 (`check-visible-names.mjs` 기준)

| 내부 키 / 에셋 | 구 명칭 (폐기) | 신규 KO 표시명 | 신규 EN 표시명 | 비인간 조형 모티브 (성별 단서 0%) | 대표색 / 보조색 |
| --- | --- | --- | --- | --- | --- |
| `player` | 주인공 (흰 마네킹) | **주인공** (입력 별명) | **You** | **깨어난 알의 별아이**: 매끈한 진주백자 알 껍질 후드·망토(금빛 균열 테두리 `#F3D9A4`) 안에 깊은 밤하늘 안면(`#241E38`)과 반짝이는 따뜻한 별빛 두 눈(`#FFF6D6`), 가슴 성운 핵(`#C9B8F5`), 통통한 작은 발 | `#FAF5EE` / `#241E38` / `#FFF6D6` |
| `demi` (`dogUnknown` → `demi`) | ??? → 데미 (강아지) | **???** → **데미** | **???** → **Demi** | **작은 흰 강아지**(말티즈·시츄 믹스, 2026-12-04 사람 지시로 복원): 11/7 오프닝 영상(`prelude-v3`)과 같은 순백 털, 큰 둥근 머리, 턱까지 늘어진 귀, 까만 점 눈·단추 코, 살짝 나온 분홍 혀, 등 위로 말린 꼬리. 목줄·장식·별무늬 없음. 이름 공개(`demi_reveal`) 때만 털 둘레에 옅은 빛고리가 떠오른다 | `#FAF5FF` / `#4A3B8F` / `#FFE8A3` |
| `lumi` (`char-a`) | 루미 (축제 위원) | **솔라** | **Sola** | **새벽불꽃 사슴신**: 둥근 별가지 뿔과 유성 갈기 망토를 지닌 아기 신록(神鹿). 제비꼬리 성좌 깃발 지참 (머리 위 노란 공 금지) | `#FF7A59` / `#FFB86B` |
| `moka` (`char-b`) | 모카 (빵집 주인) | **포무** | **Pomu** | **구름화로 양신**: 몽글몽글한 크림 구름 양털과 둥글게 말린 호박빛 달뿔을 지닌 구름양 신수. 따뜻한 꿈씨앗 한 알을 품음 | `#FFB020` / `#FFF4E0` |
| `echo` (`char-c`) | 에코 (도서관 사서) | **셀렌** | **Selen** | **천문 여우신**(2026-12-04 사람 지시로 부엉이에서 변경): 깊은 밤 남보라 털에 가슴은 밝은 보라, 별빛 끝의 아주 긴 귀, 크고 둥근 보랏빛 눈과 도톰한 윗눈꺼풀·눈가 연보라 무늬(2026-12-04 사람 지시로 대화 초상화 얼굴에 맞춤), 이마의 은빛 초승달 표식, 오른눈(정면에서 화면 왼쪽)에 걸린 작은 추 달린 황동 천체 렌즈 외알, 별자리가 박힌 밤하늘 꼬리. 닫힌 별자리 서판 지참 | `#8E6BFF` / `#3D3278` |
| `or` (`char-d`) | 오르 (대장장이) | **토르스** | **Tors** | **시간태엽 거북신**: 등 뒤에 각진 청록·청동 성좌 등껍질을 지고 단단한 바위 뿔과 청동 단조 망치를 든 현무 장인 신수 | `#14B8A6` / `#7A8B99` |
| `resident-postman` | 우체부 | **문지기령** | **Threshold Wisp** | 깨어남의 기슭을 지키는 등불 부엉이·종 형상의 부유 석상 정령 | `#6E8EF5` / `#E8EEFF` |
| `s1j2` (`resident-stage`) | 무대지기 | **빛줄 정령** | **Garland Sprite** | 나뭇잎 귀를 가진 작은 풀빛 이끼 정령 (작은 나무 사다리/막대 지참) | `#6DAA4B` |
| `v1j2` (`resident-tasting`) | 시식 안내인 | **온기 정령** | **Hearth Sprite** | 복숭아빛 구름 솜털을 두른 작은 화로 정령 | `#E889A8` |
| `t1p2` (`resident-books`) | 책 정리인 | **서고 정령** | **Archive Sprite** | 작은 나무 가지 뿔을 지닌 남색 별먼지 정령 (노란 연필 금지) | `#43568C` |
| `s2j2` (`resident-workshop`) | 공방 조수 | **모루 정령** | **Anvil Sprite** | 작은 돌 귀를 지닌 숯빛 광석 정령 (눈금 없는 나무 집게) | `#5D6270` |
| `resident-fisher` | 낚시꾼 | **물가 정령** | **Shore Sprite** | 연잎 갓을 쓴 작은 물방울 양서류 정령 (노란 찌 금지 — 크림·나무색 물방울 막대 어깨 아래) | `#6D8C62` |
| `resident-merchant` | 상인 | **유랑 정령** | **Drifter Sprite** | 나선 등껍질 보따리를 진 포도주빛 달팽이 정령 | `#8E4A64` |
| `resident-villager-a/b` | 주민 | **작은 정령** | **Little Sprite** | 세이지빛 씨앗 정령 / 안개하늘빛 물방울 정령 (사정·감정 표식 금지) | `#8FA89B` / `#7FA0C2` |

**허용 화자 집합 (`check-visible-names.mjs`)**:
- `ko`: `["주인공", "문지기령", "???", "데미", "솔라", "포무", "셀렌", "토르스", "작은 정령", "빛줄 정령", "온기 정령", "서고 정령", "물가 정령", "유랑 정령", "모루 정령"]`
- `en`: `["You", "Threshold Wisp", "???", "Demi", "Sola", "Pomu", "Selen", "Tors", "Little Sprite", "Garland Sprite", "Hearth Sprite", "Archive Sprite", "Shore Sprite", "Drifter Sprite", "Anvil Sprite"]`

### 2.3 캐릭터 외형 기준 (2026-12-04)

15체의 외형 정본은 `assets/source/concepts/characters-v2/`의 라인업 시트(정면·3/4·뒷면)다. 위 표의 모티브 문장과 그림이 다르면 그림이 맞다. 공통 규칙:

- 둥근 치비 비율, 벨벳 털·도자기 질감, 속에서 새어 나오는 빛. 배경·림라이트는 4절 하늘 그라데이션을 따른다.
- 신수·정령·주인공은 몸 어딘가에 금빛 별자리 선(`#FFE082`)을 지닌다. 데미만 예외로 순백·무늬 없음.
- 머리카락처럼 보이는 앞머리·속눈썹을 두지 않는다(솔라 갈기는 목둘레 털로만).

---

## 3. '세 개의 거울(Three Mirrors)' 데이터 · 수식 · API 계약

### 3.1 제1거울: 나의 우주 — 16종 우주 원형 명칭 (`ui.result.archetypes`)

플레이어 화면에는 내부 코드(`OHVG` 등)를 절대 노출하지 않고 아래 원형 이름만 표시한다.

| 코드 | 한국어 원형명 | 영어 원형명 |
| --- | --- | --- |
| `OHVG` | 새벽을 여는 유성록 | Dawn-Breaking Comet Deer |
| `OHVC` | 별꽃을 피우는 봄여우 | Star-Blooming Vernal Fox |
| `OHKG` | 화로를 지키는 태양사자 | Hearth-Keeping Sun Lion |
| `OHKC` | 온기를 품은 구름양 | Warmth-Cradling Cloud Sheep |
| `OLVG` | 성운을 가르는 바람매 | Nebula-Crossing Wind Hawk |
| `OLVC` | 빛의 지도를 그리는 나비령 | Light-Charting Astral Moth |
| `OLKG` | 궤도를 세우는 황금산양 | Orbit-Forging Golden Ibex |
| `OLKC` | 등대를 밝히는 해안학 | Beacon-Tending Shore Crane |
| `IHVG` | 심해에 별을 품은 고래 | Star-Bearing Abyssal Whale |
| `IHVC` | 꿈결을 거니는 달사슴 | Dream-Walking Moon Fawn |
| `IHKG` | 고요한 불씨의 수호곰 | Quiet-Ember Guardian Bear |
| `IHKC` | 수면을 감싸는 안개백조 | Mist-Weaving Mirror Swan |
| `ILVG` | 밤하늘을 관측하는 별부엉이 | Night-Gazing Star Owl |
| `ILVC` | 기억을 엮는 은하백로 | Memory-Threading Galaxy Egret |
| `ILKG` | 시간을 단련하는 청동거북 | Time-Tempering Bronze Tortoise |
| `ILKC` | 고요를 지키는 수정스라소니 | Stillness-Keeping Crystal Lynx |

### 3.2 제2거울: 나와 어울리는 상대 (`resonantNpcId` & `resonantType`) 결정론적 수식

Go(`server/internal/play/ending.go`)와 TypeScript(`client/src/core/reflection.ts`) 양쪽에서 **100% 동일한 정수 연산**으로 계산한다.

1. `scoring.Score()`가 반환한 플레이어의 최종 5축 점수 `s = {A, B, C, D, E}` (타이브레이커 포함, 각 `[-100, +100]`)를 입력으로 받는다.
2. 주역 4신수 `npc ∈ ["lumi", "moka", "echo", "or"]` (표시 순서 고정) 각각에 대해 원형 공명 정수 점수를 계산한다:
   - 주축 `ax ∈ {A, B, C, D}`: 해당 신수의 `themeAxes`에 포함되면 가중치 `w = 3`, 아니면 `w = 2`.
   - `dir(v) = +1 if v >= 0 else -1`.
   - `resonance(npc) = Σ_{ax ∈ A..D} (w * s[ax] * dir(npc.start[ax])) + s.E * dir(npc.start.E)`.
   - 동점 시 타이브레이크: `themeScore(npc) = Σ_{ax ∈ npc.themeAxes} (s[ax] * dir(npc.start[ax]))`가 더 큰 쪽 우선, 그래도 같으면 고정 순서 `["lumi", "moka", "echo", "or"]` 중 앞선 신수를 선택한다.
3. **상보·공명 16원형 (`resonantType`)**:
   - 플레이어의 내면 판단·가치관(`B`, `C`축)은 같은 극을 공유해 깊이 이해하고, 에너지와 추진 방식(`A`, `D`축)은 플레이어 점수의 절댓값이 강한 축(`|s| >= 36`)에서는 균형을 잡아주는 반대 극, 완만한 축(`|s| < 36`)에서는 편안히 동행하는 같은 극을 취한다:
     - `r_A = (|s.A| >= 36) ? opposite(type[0]) : type[0]`
     - `r_B = type[1]`
     - `r_C = type[2]`
     - `r_D = (|s.D| >= 36) ? opposite(type[3]) : type[3]`
   - 이 4글자 조합(`resonantType`)으로 16종 원형 중 내 우주를 가장 조화롭게 완성하는 상보 원형 이름을 함께 제시한다.

### 3.3 제3거울: 내가 원하는 이상적인 상대 (`confess` 명령 확장 & 60점 판정 폐기)

- `content/scoring/rules.json`: `confessionThreshold` 제거 (하위 호환이 필요한 곳 외에는 성공/보류 커트라인 없음).
- `Command` (`kind: "confess"`):
  ```json
  {
    "kind": "confess",
    "npcId": "lumi" | "moka" | "echo" | "or",
    "idealAura": "shelter" | "spark",
    "idealBond": "mirror" | "horizon",
    "reason": "similar" | "drawn" | "both" | "unsure"
  }
  ```
- 서버·클라이언트 스냅샷:
  - `snapshot.confession`:
    ```ts
    {
      npcId: EndingNPC;
      idealAura: "shelter" | "spark";
      idealBond: "mirror" | "horizon";
      reason: "similar" | "drawn" | "both" | "unsure";
      outcome: "aligned" | "crossed"; // aligned if npcId === result.resonantNpcId, else crossed
    }
    ```
  - `snapshot.result`:
    ```ts
    {
      type: string;                        // e.g. "OHVG" (화면 미노출, archetypes 매핑용)
      modifier: "today" | "tomorrow" | "between";
      resonantNpcId: EndingNPC;            // 제2거울 자연 공명 신수
      resonantType: string;                // 제2거울 상보·공명 16원형 코드
      npcTypes: Record<EndingNPC, string>; // 각 신수의 여정 후 최종 극
    }
    ```
- `ink` 결말 노트 (`content/ink/{ko,en}/confession.ink`):
  - 구 `confession_<npc>_accepted` / `confession_<npc>_waiting` 대신 **`confession_<npc>_aligned`** / **`confession_<npc>_crossed`** (모두 거절 없는 따뜻하고 몽환적인 신수의 공명 응답 2줄 이내)로 구성하고, `check-dialogue.mjs`의 `required.confession`도 동일하게 맞춘다.
- 에피소드 종료 연출:
  - 기존 `♥♥♥♡♡` 하트 5칸 패널을 제거하고, `ui.hud.resonanceChime` (`"✦ 성좌에 고요한 공명이 맺혔다"` / `"✦ A quiet resonance settles in the stars"`) 중립 알림 패널로 표시한다 (측정 답에 따른 차등 없음!).

---

## 4. 몽환 성소 아트 · UI · 인트로 시네마틱 기준

1. **색채 및 조명 (`Twilight-to-Astral`)**:
   - 하늘·배경 그라데이션: 깊은 성운 남보라 `#1E1B38` → 황혼 라벤더 `#4B3F72` → 여명 산호보라 `#8B6FA8` → 거울 수면 청록 `#4A7C89`.
   - 지면: 초록 잔디 일변도 대신 **달빛 이끼 라벤더·청록(`#4A5D70` ~ `#687A92`)** 바탕과 **별모래 금은빛 오솔길(`#D8C9B8`)**.
   - UI 토큰 (`style.css`, `share-card.ts`): 나무 표지판을 **별자리 석판(Astral Slate)** 톤(깊은 밤하늘 석판 또는 밝은 성운 양피지 `#F4F0FA`, 테두리 `#9E8FC7`, 강조 별빛 `#FFE082`, 본문 대비 4.5:1 이상 엄수, 최소 터치 높이 48px 유지)으로 전환.
2. **인트로 시네마틱 (`client/public/cinematics/prelude-v4.mp4`)**:
   - 길이: **약 24초** (24fps, 1280×720, Cycles GPU 렌더, 13MB 이하).
   - 구성: 거울의 바다 위 빛나는 알(`0~5s`) → 알 내부에서 갈라지는 성운빛 균열 3회, 인간 살색 눈꺼풀 완전 제거(`5~10s`) → 깨어난 알의 별아이 주인공이 수면 위에 서며 퍼지는 별자리 파문(`10~15s`) → 흰 강아지 데미가 다가와 코를 맞대고 앞장섬(`15~20s`, 현재 `prelude-v4.mp4`는 옛 별여우령으로 렌더되어 재렌더 필요) → 안개 너머 부유하는 경계의 성소 섬과 소문자 `abraxas` 타이틀(`20~24s`).
   - 첫 선택 도달 시간: 영상 종료 직후 짧은 문지기령 인사를 거쳐 **전체 60초 이내 `prologue_01` 선택 진입**.

---

## 5. `content/i18n/{ko,en}/ui.json` 확장 키 계약

기존 `ui.json`의 모든 키 구조를 유지하면서 아래 키를 정확히 추가·갱신해 타입 불일치를 원천 차단한다.

- `confession`:
  - `auraPrompt`: string
  - `aura`: `{ "shelter": string, "spark": string }`
  - `bondPrompt`: string
  - `bond`: `{ "mirror": string, "horizon": string }`
  - `targetPrompt`: string
  - `reasonPrompt`: string
  - `reason`: `{ "similar": string, "drawn": string, "both": string, "unsure": string }`
- `result`:
  - `cards`: `{ "self": "나의 우주" / "My Cosmos", "other": "어울리는 상대" / "Resonant Counterpart", "village": "그리는 이상향" / "Desired Ideal" }`
  - `archetypes`: 16개 유형 코드(`OHVG`..`ILKC`) → 원형 이름 string 맵
  - `gateAlignment`: `{ "matched": string, "shifted": string }` (`matched`는 플레이스홀더 없음, `shifted`만 `{gate}`, `{walk}` 플레이스홀더 포함; 네 축이 모두 경계일 때는 문장 생략)
  - `resonance`: `{ "guardianLabel": string, "counterpartLabel": string }`
  - `ideal`: `{ "portraitLabel": string, "chosenLabel": string, "aligned": string, "crossed": string }` (`{resonant}`, `{chosen}` 플레이스홀더 포함)
- `hud.resonanceChime`: string (에피소드 완료 시 하트 5칸 대신 표시하는 중립 공명 문구)
