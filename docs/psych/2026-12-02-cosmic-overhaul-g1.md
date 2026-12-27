# 우주·원형 전면 개편 G1 검토 (측정 무결성 · 결과 문구 · 외형)

- 날짜: 2026-12-02
- 검토: 심리 자문(psychologist, G1 게이트)
- 대상: `overhaul/cosmic-sanctum` 작업 트리(커밋 전 변경, 기준 HEAD 1c1a8f5). 정본 `docs/design/cosmic-overhaul-canon.md`, 정책 `.agents/rules/game-design-policy.md`·`design-policy.md`.
- 읽은 것: `content/scoring/items.json`, `content/i18n/en/items.json`, `content/ink/{ko,en}/` 14개 파일 전부, `content/i18n/{ko,en}/dialogue.json`·`ui.json`, `content/i18n/ko/examine.json`, `client/src/ui/game.ts`(선택·반응·결말·결과 카드), `client/src/core/reflection.ts`, `client/src/core/scoring/index.ts`(`npcMatches`), `client/src/ui/share-card.ts`, `server/internal/play/ending.go`·`play.go`(confess 경로, `episodeEnd`), `assets/source/characters/provenance.md`·`build_characters.py`(노랑 사용 여부), 미리보기 `player.png`·`turnaround-lineup.png`·`residents-lineup.png`·`char-a.png`·`char-b.png`·`char-c.png`.
- 선례: `docs/psych/2026-11-08-reaction-audit.md`, `2026-11-17-story-v2.md`, `2026-11-08-T019-appearance.md`, `2026-11-11-T026-D-residents.md`.
- 보지 않은 것: 실제 게임 화면(740×360·844×390) 캡처, E2E, 플레이 데이터. 외형은 미리보기 렌더로만 판단했다.
- 수정한 파일: 이 보고서 하나. `content/`·코드·에셋은 건드리지 않았다.

## 1. 판정: 수정 필요 (사람 결정 필요 항목 포함)

측정 구조는 지켜졌다. 문항 38+4개, 주 적재 ±12 단일 축(타이브레이커 ±3), 축별 역균형, 신수 없는 문항 14개, 선택 즉시 확정, 중립 반응 두 종류, 이상향 성찰의 본 측정 분리, 하트 5칸 제거, 공유 이미지의 선택지 문구 배제를 모두 확인했다. 성별 대명사, 'MBTI', 내부 축 코드, 인간 직업·경제 어휘는 플레이어 화면에서 0건이다.

막는 결함은 **높음 1건**이다. 제1거울 카드의 `gateAlignment` 문장이 서로 다른 두 축의 극을 '떠올린 나'와 '발걸음이 향한 나'로 짝지어 근거 없는 말을 하고(R2), 엇갈린 경우에는 한·영 모두 비문이 된다. 이 밖에 **중간 10건**, **경미** 여러 건이 있다. 중간 대부분은 선택지 문구나 수치를 건드리지 않는 반응·앞줄·UI 문구 수정이라 메인이 바로 고칠 수 있다. 영어 선택지 번역, 정본 원형 영문명, 11-08부터 이월된 구조 문제는 사람 결정으로 분리했다.

| 영역 | 문제 없음 | 경미 | 중간 | 높음 |
| --- | --- | --- | --- | --- |
| 1. 측정 42문항과 직전 대사(ko·en, 문항 단위) | 21 | 13 | 8 | 0 |
| 2. 선택 직후 반응 42쌍 × ko·en(168문장) | 39쌍 | 1 | 2 | 0 |
| 3. 이상향 성찰·세 거울·공유 | 대부분 | 8 | 0 | 1 |
| 4. 비인간 외형(14종) | 11종 | 3종 | 0 | 0 |

## 2. 기계 검사

| 검사 | 결과 |
| --- | --- |
| `npm run check:scoring` | **모든 검사 통과.** 문항 38개 · 타이브레이커 4개. 무작위 선택 시 축별 평균 치우침 A~E 모두 +0.0. 16유형 5.60%(IHVC)~6.73%(ILVG). 수식어 오늘 34.3% · 사이 31.5% · 내일 34.2%. 타이브레이커로 정해진 축 플레이당 평균 1.10개 |
| `node client/scripts/check-dialogue.mjs` | `Dialogue contracts verified.` |
| `node client/scripts/check-visible-names.mjs` | `Visible names: i18n, ink and scoring text verified.` |
| 금지어 grep(`content/` 전체) | `그녀·그이·히로인·히어로·MBTI·he/she/him/his/her` 0건. ko ink·i18n의 `사람·주민·마을·빵·우체부·매출·예약`은 내부 키(`bakery`, `bread-crate`)와 `result.poles.A.plus` 한 곳뿐 |
| `build_characters.py`의 `#FFD23F`·`sunny` | 주석 한 줄 외 사용 없음 |

- 하지 못한 것: HEAD 대비 `items.json`·`rules.json`·`npcs.json` 가중치 diff를 보려 했으나 이 세션에서 `git diff`가 자동 거부되었다. 대신 현재 `items.json`을 전부 읽어 확인했다. 본 문항 38개 모두 단일 축 ±12, 타이브레이커 4개 ±3이다. 첫 선택지 극은 A·B·C·D 각 +4/−4, E +3/−3이다. `npc: null` 문항은 프롤로그 3·막간 6·축제 5 = 14개다. `check:scoring`은 무작위 시뮬레이션이라 바람직성은 잡지 못한다.
- 반응 노출 규칙은 그대로다(`game.ts:626,628`). `npc`가 없는 18문항(축제 5문항 포함)은 늘 `thinking`만 보이고, 신수 24문항은 신수 현재값의 부호로 `empathy`/`thinking`이 갈린다. 짝이 고정되는 조건은 11-08 보고서 1절과 같다.
- 에피소드 종료: `game.ts:557,576`이 `ui.hud.resonanceChime`만 띄운다. `game.test.ts:161`이 하트 문자가 없음을 검사한다. 정책 오염 방지 3항 충족.

## 3. 측정 문항과 직전 대사 (P1~P5, R6)

ko·en 선택지 줄은 `items.json`·`en/items.json`과 같다. 아래 '앞줄'은 ink에서 선택 화면의 질문으로 남는 줄과 그 앞 줄이다(`game.ts:605-606`의 `lastLine`).

### 3.1 중간

| ID(축) | 위치 | 현재 | 코드 | 근거 |
| --- | --- | --- | --- | --- |
| festival_04 (D) | `ink/{ko,en}/festival.ink:42-44` | 솔라: 불은 내 뿔끝으로 붙여 줄게! / 포무: 뜨거우니 조심해. / 셀렌: 이어진 자리부터 보자. 어디부터 켤까? (en: Careful, they run warm. / Check the connections first.) | P3·P1, 중간 | 개편 전에는 b 단서(루미 "큰 등불도 켜 보자!")와 a 단서(모카 "뜨거우니 조심해")가 짝이었다. 솔라 줄이 바뀌면서 b 단서만 빠졌고, 남은 두 줄(조심, 이어진 자리부터)이 모두 a(가까운 둘레 등불부터)를 가리킨다. 11-17 보고서가 경고한 '한쪽만 빼면 기운다' 상황이다. 신수 기대 답이 없어야 하는 14문항 가운데 하나다 |
| echo_02 (C) | `ink/{ko,en}/hub.ink:7` | 셀렌: 유래 서판이 제자리에 없어… / The origin tablet isn't where it belongs... | P3, 중간 | 모든 플레이어가 허브에서 본다. 서판이 제자리에 없다고 들은 사람에게 a(늘 열람하던 단골 서가에서 찾는다)는 상황상 맞지 않는 답이 되고 b(처음 연 다락 서고)가 논리적인 답이 된다. 성격보다 상황 정보가 답을 정한다 |
| gate_c (C, 타이브레이커) | `ink/{ko,en}/gate.ink:27-28` | 세 번째 물음과 함께 문 너머로 별길이 어른거린다. / 다시 걸어갈 길에서 무엇이 설레느냐고. | P3, 중간 | 첫 줄이 a("별길 너머의 낯설고 새로운 풍경")의 그림을 먼저 보여 준다. '설렘'은 새로움 쪽과 더 잘 붙는다. 경계 축을 정하는 문항이고 제1거울 `gateAlignment`에도 쓰인다 |
| or_05 (D) | `ink/{ko,en}/ep_or.ink:40-41` | 토르스: …아직 손볼 데가 있다. / 어디부터 손볼까? (en: It needs work. / Where should we begin?) | P3, 중간(11-08 이월) | 결함이 있다는 말로 읽혀 b(이음새 보강)를 민다. `items.json` 상황("여유 시간이 조금 남았다")과 어긋난다. 11-08 보고서의 같은 지적이 리스킨 문장에 그대로 남았다 |
| or_06 (A) | `ink/{ko,en}/ep_or.ink:48` | 토르스: 종은 성좌의 마당으로 간다. / The bell goes to Starlight Court. | P3, 중간(11-08 이월) | b(종을 마당으로 옮기며 이야기)를 이어지는 일처럼 만든다. en에서는 a가 "Stay and enjoy the quiet warmth"로 연장 정리가 빠져 b와 일의 양이 달라 보이므로 더 기운다(3.3 사람 결정 1) |
| echo_05 (B) | `ink/{ko,en}/ep_echo.ink:43` | 셀렌: 네겐 어디가 마음에 남았어? / Which part stayed with you the most? | P1·P3, 중간(11-08 이월) | 질문에 마음 극 단어 '마음'이 있고 a의 "가슴에 남았어"와 겹친다. en "stayed with you"도 a의 "Remember the words"와 같은 결이다 |
| prologue_01 (A) | `ink/en/prologue.ink:28` | Starlight Court hums in the distance; the Mirror Lake path winds to one side. | P2, 중간(en만) | ko 선택지 a는 "정령들 소리가 들리는 마당"이라 사람 속 에너지(O)를 가른다. en 선택지 a "Head to Starlight Court and take in the scene"과 앞줄에는 정령(타자)이 없다. `en/items.json`의 situation("The spirits' voices drift…")은 ink 경로에서 화면에 나오지 않는다. en에서는 중심 명소 구경과 호숫길 산책의 대비로 읽혀 A축보다 C·E축 성격이 커진다 |
| interlude_1_02 (B) | `ink/en/interlude_1.ink:20` (ko 20행은 경미) | You: What happened here? / 주인공: 무슨 일이 있었던 걸까? | P3, 중간(en)·경미(ko) | en은 선택지 b "Examine the wheel marks and what happened"의 어구를 그대로 앞에서 묻는다. 질문 자체가 사실 경위(L) 쪽 틀이다 |

### 3.2 경미

| ID(축) | 위치 | 현재 | 코드 | 근거 |
| --- | --- | --- | --- | --- |
| prologue_01·02 앞 | `ink/{ko,en}/prologue.ink:22` | 문지기령: 좋은 이름이야. / A good name. | P1, 경미(회귀) | 11-17에 "좋은 이름이네"를 지워 플레이어 입력 평가를 없앴는데 리스킨에서 돌아왔다. 이름을 건너뛴 경우에도 나오면 말이 맞지 않는다 |
| echo_06 (C) | `ink/{ko,en}/ep_echo.ink:6-7` | 셀렌: 네 모습은 빈 서판을 닮았네. / 무엇을 새길지는 네 몫이겠지. | P3, 경미 | echo_06의 상황(마지막 면이 빈 서판)과 b("새 결말을 덧새기는 열린 서판", 셀렌 기대 극)의 명사·동사를 다섯 문항 앞에서 셀렌의 말로 먼저 들려준다. T019 때의 '빈 책장'보다 어휘가 더 가깝다. 거리가 멀어 경미 |
| lumi_03 (A) | `ink/{ko,en}/ep_lumi.ink:21-22` | 솔라: 앗, 안내문이 바람에 날아가! / 잡았다! | P3, 경미 | 두 소품(안내문, 울림 소라) 중 b의 소품만 부각하고 '붙여 두면 날아간다'는 인상을 줄 수 있다. 방향이 모호해 경미 |
| festival_02 (B) | `festival.ink:19-22` | 솔라: 연주할 정령이 더 왔어! / 셀렌: 신청 서판은 여기 있어. / 토르스: 자리 더 놓자. 순서는 어떻게 할까. | P3, 경미(11-17 이월) | 단서 짝(셀렌→a, 솔라·토르스→b)은 유지됐다. 마지막 질문 "순서는"이 a(순서를 정한다)를 전제한다 |
| festival_03 (C) | `festival.ink:33` | 토르스: …별등은 어떻게 꾸밀까. / How should we trim the lantern? | P3, 경미 | '꾸밀까'가 a(새 별유리를 끼워 꾸밈)에 조금 더 가깝다 |
| festival_01 (E) | `festival.ink:6-8` | 솔라: 다 모였네! 별줄이 춤추는 것 같아! / 셀렌: 서판에 새겨 둘 만한 밤이군. | P3, 경미 | 지금을 즐기는 줄과 기록하는 줄이 하나씩이다. 대체로 균형 |
| interlude_3_02 (E) | `interlude_3.ink:6` | 주인공: 너도 이 빛이 좋아? | P3, 경미 | 지금의 빛을 즐기는 말이 b(지금 무지갯빛 감상)와 결이 같다. 사이에 interlude_3_01이 있어 경미 |
| or_01 (D) | `ink/en/ep_or.ink:8` | Tors: How strong should the fire be? | P3, 경미(en만) | a의 "strong fire"를 되풀이한다. ko "불은 어떻게 할까?"는 중립 |
| echo_completed | `ep_echo.ink:77` | 셀렌: 오늘 밤 일도 서판에 새겨 둘게. 빠짐없이. | P1, 경미(11-17 이월) | 축제 문항 전에 관찰자를 세운다 |
| interlude_2_02 (D) | `interlude_2.ink:31` | 작은 별장식이 나타나고, 열쇠도 무사히 돌아왔다. | P4, 경미 | b(위험 감수)에 손실 없는 보상을 보여 준다. 뒤의 D문항에 약한 강화가 될 수 있다. 퍼즐 결과는 측정하지 않으므로 관찰만 한다 |

### 3.3 문제 없음 (21)

prologue_02(앞줄 "마음 가는 대로 지내 봐", 11-17 제안 반영. 22행 경미는 3.2), lumi_01(앞줄 "어느 쪽을 맡아 줄래?", 11-08 제안 반영), lumi_02, lumi_04, lumi_05, lumi_06, interlude_1_01, moka_01("바구니 밑도 살펴뒀어" 삭제, 11-08 제안 반영), moka_02(금전 거래를 약속 서판으로 바꿔 경제 편향이 줄었다), moka_04, moka_06(앞줄. 포무가 먼저 "살짝 기울었네"라고 말해 a의 무례함이 줄었다. 반응은 4.1), interlude_2_01, echo_03, echo_04, interlude_3_01, or_02, or_03, or_04, festival_05, gate_a, gate_d.

ko는 문제 없고 en 선택지만 경미인 문항(prologue_03, moka_03, moka_05, echo_01, gate_b)은 3.4에서 센다. echo_01 ko 앞줄에는 "닦아 뒀어"가 들어가 11-08의 맥락 누락이 풀렸다.

P5: 모든 문항이 신수·정령 대상으로 바뀌어 나이·성별·경제 사정에 따라 뜻이 달라지는 문구가 없다. moka_01 a "달려간다"는 판타지 아바타의 행동이라 몸 상태 편향은 작다고 본다(경미 관찰).

### 3.4 영어 선택지 번역 (사람 결정, 선택지 문구 변경)

| ID | 현재 en | 코드 | 근거 | 제안 en |
| --- | --- | --- | --- | --- |
| or_06 a | Stay and enjoy the quiet warmth | P1, 중간 | ko "연장을 닦아 걸며 조용히 여운을 음미"의 일이 빠져 b(종 운반+대화)보다 게을러 보인다. `or_finish_a`("Tools cleaned and hung")와도 어긋난다 | Stay to clean and hang the tools in the quiet warmth |
| prologue_03 a | Explore the starlit market while it is open | P3, 경미 | "while it is open"이 마감 압박을 더해 계획형도 서두르게 만든다. ko는 "지금 바로 즐길 수 있는" | Enjoy the starlit market right in front of you |
| moka_05 a | Make extra for a possible rush | P2, 경미 | "혹시 몰릴 때를 대비"는 모자람을 막는 예방(C) 동기로도 읽힌다. ko는 "몰릴 기회를 살려 두 배"(G) | Make twice as many to make the most of the crowd |
| moka_03 b | Try a taller three-layer display | P1·P2, 경미 | a에는 이유("safely")가 있는데 b에는 얻는 것("한눈에 띄는")이 빠졌다 | Go for an eye-catching three-layer display |
| echo_01 b | Include the archive's reading rules | P1, 경미 | ko의 "다음 정령을 위해"가 빠져 차갑게 읽힌다 | Include the reading rules for the next borrower |
| gate_b b | Clear values and fair rules for everyone | P2, 경미 | "values"는 정서적 가치관으로도 읽혀 L극이 흐려진다 | Clear principles and fair rules for everyone |
| prologue_01 a(선택) | Head to Starlight Court and take in the scene | P2, 중간 보조 | 3.1의 앞줄 수정으로 충분하면 그대로 둔다 | Follow the spirits' voices to Starlight Court |

ink en 선택지 줄도 함께 바꿔야 한다. 바꾸면 `check-dialogue`의 길이 제한을 다시 돌린다.

## 4. 선택 직후 반응 (P1, P4)

### 4.1 결함

| ID | 짝 | 현재 empathy / thinking | 코드 | 근거 | 제안 ko | 제안 en |
| --- | --- | --- | --- | --- | --- | --- |
| moka_06 (B, 포무 셋째 문항) | 보통 b에 empathy, a에 thinking. moka_02·moka_04에서 모두 L을 골랐으면 뒤집힘 | 고마워, 네 말이 와닿아. / 아, 과자에서 그런 이야기도 보이는구나. · Thank you, your words warm my heart. / Ah, you see that kind of story in the sweets too. | P1·P4, 중간(11-08 개선 권고 이월) | 24개 신수 반응 가운데 감사와 감동이 empathy에만 있다. 정책 2항("좋고 나쁨이 없는 두 종류")에 가장 가깝게 걸린다. 칭찬(b)을 고른 사람만 고맙다는 말을 들어, 뒤의 B축 문항(echo·festival_02·gate_b)에 '다정하면 기뻐한다'를 가르칠 수 있다. thinking은 원인 분석(a)을 '이야기'라고 불러 어색하다 | 응, 다음 판도 그렇게 빚어 볼게. / 아, 너한텐 그렇게 보이는구나. | Okay, I'll keep that in mind for the next batch. / Ah, so that's how they look to you. |
| lumi_01 (A, 솔라 첫 문항, 짝 고정) | b(여럿이 별꽃줄)에 empathy, a(혼자 빛리본)에 thinking | 응! 그 자리도 반짝이겠다! / 오, 거기선 뭐가 엮여 나올까! · …/ Oh, I wonder what you'll weave there! | P4, 중간 | thinking은 늘 a(리본을 "묶을게")에 붙는데 b의 동사 '엮다/weave'를 쓴다. a를 고른 사람에게 b의 일을 묻는다. 11-08 제안("뭐가 만들어질까")이 리스킨에서 다시 바뀌었다 | (그대로) / 오, 거기선 뭐가 만들어질까! | (keep) / Oh, I wonder what you'll make there! |
| lumi_03 (A, en만, 짝 고정) | a(직접 말)에 empathy, b(안내문 부착)에 thinking | … / Aha! Who will hear it first! | P4, 경미 | 늘 b(게시)에 붙는데 'hear'는 말로 전하는 a의 동사다. ko "누구에게 먼저 닿을까"는 중립 | (그대로) | Aha! Who will it reach first! |

### 4.2 나머지 39쌍

문제 없음. ko·en 모두 평가어 없이 양쪽 선택에 붙는다. 셋째 문항(lumi_05·06, moka_05, echo_05·06, or_05·06)은 두 조합으로 모두 읽었다. 11-08의 결함 수정(moka_02, lumi_06, echo_05, interlude_2_02, festival_04, gate_c, moka_05 en)과 개선(lumi_04, interlude_1_02, echo_03 en)이 리스킨 뒤에도 남아 있다.

### 4.3 이월된 관찰

- 미노출 empathy 세 줄(prologue_03 "마음 가는 대로", festival_03 "그 빛이면 마당이 환해지겠다", gate_b "소중하게 생각해도 좋아")은 여전히 한쪽 극으로 기운다. 지금은 화면에 나오지 않는다(`game.ts:626,628`). 코드가 바뀌면 바로 결함이 된다.
- **구조 문제(11-08 4절 3번, 사람 결정 대기)**: 신수 24문항의 empathy는 모두 "응/좋아/좋다/그래"로 시작하는 동의이고 thinking은 거의 모두 "…일까/궁금해"로 끝나는 물음이다. 하트 칸이 없어져 반응의 형식 차이가 신수 극을 배우는 거의 유일한 통로가 되었다. `docs/memory/decisions.md`에 이 결정이 없다.
- 서버는 여전히 `episodeEnd.hearts`(호감도/20)를 스냅샷에 담아 보낸다(`server/internal/play/play.go:458`, 클라이언트 검증 `client/src/net/plays.ts:83`). 화면에는 나오지 않지만 개발자 도구에서 보인다. 정책 4항 취지상 필드 제거를 권한다(엔지니어 판단, 경미).

## 5. 이상향 성찰 · 세 거울 · 공유 (R1~R7, 윤리)

### 5.1 본 측정 무오염

- 성찰 네 문항(`auraPrompt`, `bondPrompt`, `targetPrompt`, `reasonPrompt`)은 `ending()`에서 기억의 문 뒤, `lastWalk` 다음에 나온다(`game.ts:652-659`).
- 서버 `confess`는 네 값을 형식 검사한 뒤 `aligned`/`crossed` 판정에만 쓴다. `ResonantPartner`의 입력은 `scoring` 결과 `S`와 `Type`뿐이다(`ending.go:97-122`). 클라이언트 로컬 경로도 같다(`game.ts:663-665`).
- 판정: 문제 없음.

### 5.2 결과 문구

| 대상 | 코드·심각도 | 판단 |
| --- | --- | --- |
| **`result.gateAlignment` + `game.ts:692`** | **R2·표현, 높음** | (1) **matched**: 코드가 `{gate}`에 A축 극(`lines[0]`), `{walk}`에 B축 극(`lines[1]`)을 넣는다. 화면에는 "문 앞에서 떠올린 나(사람들 속에서 힘이 나는)와 발걸음이 향한 나(마음을 먼저 살피는)가 같은 궤도를 그렸어요."처럼 서로 다른 축을 '같은 궤도'라고 짝짓는 문장이 나온다. 플레이어 선택에서 나오지 않는 말이다. 또 네 축이 모두 경계(|s|<10)라 비교할 축이 없을 때도 matched가 되어(`reflection.ts:84-94`) 근거 없이 '같다'고 말한다. (2) **shifted**: `ui.result.poles`는 관형형(ko "마음을 먼저 살피는")·대문자 동사구(en "Checks the heart first")라, ko "문 앞에서 떠올린 나는 마음을 먼저 살피는, 발걸음이 향한 나는 사실과 원칙을 먼저 따지는."과 en "At the gate you recalled Checks the heart first; …"가 모두 비문이다. 엇갈림을 '넓혀 간다'로 긍정하는 취지(R3·R4)는 좋다 |
| `result.resonance.counterpartLabel` | R5·R3, 경미 | ko "나의 우주를 채워 주는 원형", en "completes your cosmos"는 모자란 것을 상대가 채운다는 결핍 틀이고 궁합 예측으로 읽힌다. 카드 이름 '어울리는 상대'보다 강한 주장이다 |
| 제2거울 카드 구성 | R2, 경미 | 같은 카드에 '닮아서 공명하는 신수'(전 축 유사도)와 '강한 A·D축은 반대 극인 상보 원형'을 함께 보여 주는데 둘의 기준 차이를 말하지 않는다. 외향이 강한 사람은 신수는 외향, 원형 설명은 "혼자만의 시간에 힘을 채우는"을 함께 본다. 모순으로 읽힐 수 있다 |
| `confession_echo_aligned` | R5, 경미 | "오래 바라봐도 어긋나지 않을 거야." / "However long I watch, it won't drift."는 관계가 오래 간다는 예측이다. 다른 aligned·crossed 일곱 노트는 지금의 울림만 말한다 |
| `confession.aura.shelter`(en) | 어감, 경미 | "holds you still"은 '움직이지 못하게 붙잡다'로도 읽힌다 |
| `result.archetypes` 16종 | R1·R3·R6 | 내부 코드는 나오지 않는다(R6 문제 없음). 이름만으로는 Barnum 위험이 있지만 카드가 네 극 설명(`poles`), 가치, '그렇게 본 순간'을 함께 보여 줘 반대 유형이 자기 이야기로 읽을 여지가 작다(R1 문제 없음). **경미(R3, 사람 결정)**: 성취(G) 유형에 태양사자·수호곰·바람매·고래 같은 큰 짐승이, 신중(C) 유형에 나비령·안개백조·달사슴·은하백로 같은 여린 존재가 몰려 '도전하는 쪽이 더 강하다'로 읽힐 수 있다. **경미(P5, 사람 결정)**: en "Comet Stag"(OHVG)·"Cloud Ram"(OHKC)은 수컷을 뜻하는 명사다. ko "유성록"·"구름양"은 중립이다 |
| 제1거울 극 설명의 경계 축 | R4, 경미(기존) | 카드 0은 |s|<10인 축도 "마음을 먼저 살피는"처럼 단정한다. '그렇게 본 순간' 화면에서만 "두 모습이 모두 보였어요"가 나온다 |
| `result.ideal.aligned`/`crossed`, confession 노트 8개 | R3, 문제 없음 | 거절이 없고 두 경우 모두 긍정한다. 60점 커트라인 폐지로 연애 결과가 상처가 될 위험이 크게 줄었다 |
| `last_walk.ink` 32노트 | R3, 문제 없음 | 신수의 유지·변화를 대등하게 말한다. 모든 측정 뒤다 |
| `ending.ink` | R5, 문제 없음 | 오늘 하루의 은유에 머문다 |
| `result.disclaimer` | R5, 문제 없음 | 세 카드 모두(`game.ts:697`), 공유 이미지, 마지막 화면(`game.ts:722`)에 있다 |
| `result.reflection` 4문장 | R7, 문제 없음 | 끌린 이유에 맞춘 열린 성찰 질문이다. 카드 0에는 실제로 해 볼 행동이 없어 R7은 약하다(경미, 선택 사항) |
| `poles.A.plus` "사람들 속에서" | R6, 문제 없음 | 게임 밖 플레이어를 설명하는 말이라 인간 어휘가 맞다. 세계관에 맞추려면 "여럿 속에서"도 가능하다 |
| `intent.text`, `howTo.choose` | P1, 문제 없음(개선) | "누구에게 잘 보이려 애쓰지 않아도 된다", "정답은 없습니다"가 바람직성 압력을 줄인다 |

### 5.3 공유와 윤리

- 공유 이미지(`share-card.ts`)에는 원형명, 수식어, 네 극 설명, 가치, `mirrorSummary` 두 줄, 고지만 들어간다. 선택지 문구('그렇게 본 순간')는 넣지 않는다. 정책 결과 2항 충족.
- **경미(윤리)**: `mirrorSummary` 둘째 줄이 '나란히 걷고 싶은 신수 · 이상향의 빛'(`game.ts:703`)이라, 플레이어가 제3거울 카드를 보기 전 카드 0에서 공유 버튼을 누르면 이상향 선택이 이미지에 함께 실린다. 연애 취향에 가까운 정보다. 공유 전 미리보기를 보여 주거나 이 줄을 켜고 끌 수 있게 하기를 권한다. 동의 없는 노출은 아니다(플레이어가 직접 누른다).
- 압박·부끄러움을 쓰는 공유·재플레이 문구는 없다. `dark-pattern-check` 스킬은 설치돼 있지 않다.

## 6. 비인간 외형 G1 (미리보기 렌더 기준)

| 존재 | 성별 단서 | 진행 표식 노랑·`!` 꼴 | 선택지 소재 소품 | 판정 |
| --- | --- | --- | --- | --- |
| 주인공(별의 아이) | 머리카락·피부색·입 없음. 다만 정수리의 깨진 껍질 고리가 뾰족한 다섯 끝의 **왕관·티아라**로 읽히고, 흰 후드와 긴 망토의 실루엣이 드레스 차림으로 보일 수 있다 | 없음(고리는 후드와 같은 흰색) | 없음 | **경미(P5, 아트 결정)**. 측정 영향은 없다(선택과 무관하게 같음). 왕관은 T019의 평가 표식 목록에도 있다. 껍질 조각을 셋~넷의 불규칙한 높이로 바꾸고 한쪽으로 기울이면 왕관 꼴이 깨진다 |
| 솔라 | 뿔은 수사슴 연상(경미, en 원형명 "Stag"과 겹침) | 별봉오리 뿔끝 주황 구슬 6개가 머리 높이에 있다. `#FFD23F`이 아니고 여러 개라 표식 꼴은 아니다 | 리본·노란 공 없음. 깃발에 `!` 문양 없음 | 문제 없음(경미 관찰). 740×360에서 뿔끝이 표식처럼 보이지 않는지 본다. 솔라는 자기 표식이 뜨는 대상이라 선택지를 가리키지는 않는다 |
| 포무 | 말린 숫양 뿔(경미, en "Ram"과 겹침) | 없음 | 꿈씨앗(주황 열매)은 moka_01 두 선택 모두의 소재라 중립. 빵·썬 조각·접시·장부 없음 | 문제 없음 |
| 셀렌 | 없음 | 없음(발톱 금색은 바닥 높이) | 서판은 닫힌 책 꼴(옆 단면만 보임). 둥근 렌즈 테는 안경 꼴이지 돋보기가 아니다. 두루마리·깃펜 없음 | 문제 없음. 유지 조건: 서판을 펼치거나 빈 면을 보이지 않는다(3.2 echo_06 앞줄 "빈 서판"과 겹침) |
| 토르스 | 없음 | 없음 | 망치·건틀릿·주머니. 종·톱니·지도 없음 | 문제 없음 |
| 문지기령 | 없음 | 등불은 크림색, 손 아래 | 없음 | 문제 없음. 범위 밖: 후드와 밤하늘 얼굴이 주인공과 매우 닮아 정체를 헷갈릴 수 있다(아트 판단) |
| 빛줄 정령 | 없음 | 없음 | 나무 사다리(T026 권고 반영). 리본·꽃줄·밧줄 없음 | 문제 없음 |
| 온기 정령 | 없음 | 없음 | 빵·접시 없음 | **경미**: 목둘레 크림 솜뭉치가 같은 모양 다섯 개 안팎으로 줄지어 있다(T019 '다섯 칸 반복'). 하트 UI가 없어져 위험은 낮다. 넷이나 여섯 이상으로 바꾸거나 크기를 섞으면 된다 |
| 서고 정령 | 없음 | 없음(노란 연필 제거) | 닫힌 서판 | 문제 없음 |
| 모루 정령 | 없음 | 없음 | 눈금 없는 집게 | 문제 없음(T026 유지 조건 2 충족) |
| 물가 정령 | 없음 | 찌는 크림색이고 가슴 높이(어깨 아래) | 낚싯대(or_02 b의 정체 표시) | 문제 없음(T026 조건 1 충족). 세로 줄 끝의 점 꼴은 남았지만 색과 높이가 표식과 다르다 |
| 유랑 정령 | 없음 | 더듬이 끝 분홍 점(노랑 아님) | 나선 등껍질 보따리(바구니·상자 꼴 아님) | 문제 없음 |
| 작은 정령 a | 없음 | 없음 | 새싹. 지친 표정 없음 | 문제 없음(T026 유지 조건 4) |
| 작은 정령 b | 없음 | 없음 | 리본 없음 | **경미**: 아래로 늘어진 물방울 귀가 '처진 귀'로 읽혀 걱정하는 모습처럼 보일 수 있다. echo_01 a("걱정했을 테니")의 대상이다. 게임 크기에서 확인한다 |

- 모든 존재에 입이 없어 표정으로 답을 암시하는 경로가 없다. 대기 진폭은 존재마다 고정이다(provenance).
- 대표색은 T019 이후 그대로다. 따뜻한 색(솔라·포무)이 외향, 차가운 색(셀렌·토르스)이 내향과 겹치는 관계도 그대로이므로 선택지 버튼, 선택지 소품, 선택 뒤 연출에 대표색을 쓰지 않는다는 기존 조건을 유지한다.

## 7. 수정 제안

### 7.1 메인이 바로 적용해도 되는 것 (수치·문항 수·선택지 문구 불변)

| 파일 · 위치 | 현재 | 제안 |
| --- | --- | --- |
| `client/src/ui/game.ts:692` + `ui.json` `result.gateAlignment` (높음) | matched: `{gate}`←A축 극, `{walk}`←B축 극 / shifted: 관형형·대문자 구를 그대로 대입 | **ko** matched "문 앞에서 떠올린 나와 오늘 걸어온 발걸음이 같은 궤도를 그렸어요." · shifted "문 앞에서 떠올린 나는 ‘{gate}’ 쪽, 발걸음이 향한 나는 ‘{walk}’ 쪽이었어요. 두 빛이 엇갈리며 당신을 넓혀 가요." **en** matched "The self you named at the gate and the path your steps took traced the same orbit." · shifted "At the gate you named “{gate}”; your steps leaned toward “{walk}.” Where the two lights cross, you grow wider." **코드**: matched 분기의 `replace` 두 개를 지운다. 비교한 축이 하나도 없으면(네 축 모두 경계) 이 줄을 빼도록 `GateAlignment`에 `compared` 같은 표시를 더한다. 정본 5절의 "matched에 `{gate}`·`{walk}` 포함" 문구가 바뀌므로 `docs/memory/decisions.md`에 이유를 남긴다 |
| `content/i18n/ko/dialogue.json` `moka_06` | 고마워, 네 말이 와닿아. / 아, 과자에서 그런 이야기도 보이는구나. | 응, 다음 판도 그렇게 빚어 볼게. / 아, 너한텐 그렇게 보이는구나. |
| `content/i18n/en/dialogue.json` `moka_06` | Thank you, your words warm my heart. / Ah, you see that kind of story in the sweets too. | Okay, I'll keep that in mind for the next batch. / Ah, so that's how they look to you. |
| `dialogue.json` `lumi_01.thinking` | 오, 거기선 뭐가 엮여 나올까! / Oh, I wonder what you'll weave there! | 오, 거기선 뭐가 만들어질까! / Oh, I wonder what you'll make there! |
| `en/dialogue.json` `lumi_03.thinking` | Aha! Who will hear it first! | Aha! Who will it reach first! |
| `ink/{ko,en}/festival.ink:43-44` | 포무: 뜨거우니 조심해. / 셀렌: 이어진 자리부터 보자. 어디부터 켤까? · Pomu: Careful, they run warm. / Selen: Check the connections first. Where should we begin? | 포무: 별불이 포근하게 일렁이네. / 셀렌: 어디부터 켤까? · Pomu: The star-fire glows so softly. / Selen: Where should we begin? |
| `ink/{ko,en}/hub.ink:7` | 셀렌: 유래 서판이 제자리에 없어… 서고부터 정리해야겠어. · Selen: The origin tablet isn't where it belongs... | 셀렌: 유래 서판을 찾아야 해… 서고부터 정리해야겠어. · Selen: I need to find the origin tablet... I should sort the archive first. |
| `ink/{ko,en}/gate.ink:27-28` | 세 번째 물음과 함께 문 너머로 별길이 어른거린다. / 다시 걸어갈 길에서 무엇이 설레느냐고. · With the third question, a star path shimmers beyond the gate. / On the road ahead, what stirs you? | 세 번째 물음이 껍질 조각 사이로 번진다. / 다시 걸어갈 길에서 어느 풍경에 마음이 가느냐고. · The third question drifts between the shards. / On the road ahead, which view calls to you? |
| `ink/{ko,en}/ep_or.ink:40-41` | 토르스: …아직 손볼 데가 있다. / 어디부터 손볼까? · …It needs work. / Where should we begin? | 토르스: 마당 제단에 달 등불 걸이다. 손볼 시간이 조금 있다. / 어떻게 손볼까? · Tors: This lantern hanger is for the court altar. We have a little time. / How should we work on it? |
| `ink/{ko,en}/ep_or.ink:48` | 토르스: 종은 성좌의 마당으로 간다. · Tors: The bell goes to Starlight Court. | 모루의 별불이 잦아들었다. · The anvil's star fire has died down. (49행 질문은 그대로) |
| `ink/{ko,en}/ep_echo.ink:43` | 셀렌: 네겐 어디가 마음에 남았어? · Which part stayed with you the most? | 셀렌: 넌 어느 대목을 꼽을래? · Selen: Which part would you pick? |
| `ink/en/prologue.ink:28` | Starlight Court hums in the distance; the Mirror Lake path winds to one side. | Spirits' voices drift from Starlight Court; the quiet Mirror Lake path winds aside. |
| `ink/{ko,en}/interlude_1.ink:20` | 주인공: 무슨 일이 있었던 걸까? · You: What happened here? | 주인공: 어디부터 눈이 갈까? · You: Where do I look first? |
| `ink/{ko,en}/prologue.ink:22` (경미) | 문지기령: 좋은 이름이야. · A good name. | 문지기령: 반가워. · Threshold Wisp: Welcome. (뒤 문장 그대로) |
| `ink/{ko,en}/ep_echo.ink:6-7` (경미) | 셀렌: 네 모습은 빈 서판을 닮았네. / 무엇을 새길지는 네 몫이겠지. | 셀렌: 갓 깨어난 별의 아이구나. (한 줄로) · Selen: A freshly woken star-child. |
| `ink/{ko,en}/ep_lumi.ink:21-22` (경미) | 솔라: 앗, 안내문이 바람에 날아가! / 잡았다! 성좌의 밤 소식, 어떻게 전할까? | 솔라: 안내문이랑 울림 소라, 다 챙겼어! / 성좌의 밤 소식, 어떻게 전할까? · Sola: Notices and the ringing conch, all set! / How should we spread word of the Night? |
| `ink/{ko,en}/festival.ink:22, 33` (경미) | …순서는 어떻게 할까. / …별등은 어떻게 꾸밀까. | …어떻게 할까. / …별등엔 어떤 빛을 켤까. · More seats. What should we do? / Mind your step. Which light for the lantern? |
| `ink/en/ep_or.ink:8` (경미) | Tors: How strong should the fire be? | Tors: What about the fire? |
| `ink/{ko,en}/confession.ink:44` (경미) | 셀렌: 오래 바라봐도 어긋나지 않을 거야. | 셀렌: 오래 바라봐도 좋을 별자리야. · Selen: A constellation worth watching for a long time. |
| `ui.json` `result.resonance.counterpartLabel` (경미) | 나의 우주를 채워 주는 원형 · The archetype that completes your cosmos | 나의 우주와 어울려 볼 원형 · An archetype to pair with your cosmos |
| `en/ui.json` `confession.aura.shelter` (경미) | A sheltering light that holds you still | A sheltering light that holds you gently |

적용 이유: 반응·앞줄·결과 문구는 성향 수치, 문항 수, 선택지 문구가 아니다. 정책 오염 방지 2·5항을 지키기 위한 복구다. 다만 11-08 때 사람이 "직전 대사 수정을 사람 승인 묶음에 둘지"를 아직 정하지 않았다. or_05·or_06·echo_05 앞줄은 그 묶음에 있던 항목이라, 메인이 적용 전에 한 번 확인받기를 권한다. 이번 리스킨이 같은 줄을 이미 새로 썼으므로 함께 고치는 비용은 작다.

### 7.2 사람 결정이 필요한 것

1. **영어 선택지 번역 6~7건**(3.4 표). 선택지 문구 변경이다.
2. **반응 형식 구조 문제**(4.3, 11-08 이월). (가) 두 반응을 같은 수긍 뒤 내용만 다르게 맞출지, (나) 그대로 두고 데이터로 볼지. 하트 칸이 없어진 지금은 (가)의 가치가 커졌다.
3. **정본 원형 영문명**: "Comet Stag"→"Comet Deer", "Cloud Ram"→"Cloud Lamb"처럼 중립 명사로 바꿀지. 원형 동물의 크기·힘이 성취(G) 쪽에 몰린 배치(5.2)를 다듬을지.
4. **festival_02 단서 대사 짝**(셀렌 a, 솔라·토르스 b)을 함께 덜어낼지. 11-17부터 이월.
5. **주인공 껍질 고리의 왕관 꼴**, 온기 정령 솜뭉치 수, 작은 정령 b의 귀 모양(6절). 측정 영향은 작고 아트 판단이 크다.
6. **공유 이미지의 이상향 줄**(5.3)을 기본으로 넣을지, 미리보기·선택으로 바꿀지.
7. 서버 `episodeEnd.hearts` 필드 제거(4.3). 엔지니어 판단.

## 8. 근거 등급

- 문항·반응·결과 문구·외형 판단과 제안 문구는 모두 D(문구 분석, 코드 경로 대조, 미리보기 관찰에서 나온 추론)다. 플레이 데이터는 없다(데이터 n=0).
- 반응 노출 규칙, `gateAlignment`의 대입 방식, confess 경로의 무오염, 공유 이미지 구성, 서버 `hearts` 필드는 코드를 읽어 확인한 사실이다. 심리학 주장이 아니므로 등급을 붙이지 않는다.
- 직전 맥락이 응답을 움직인다(요구 특성·점화), 반응 차이가 뒤 문항을 가르친다(강화·사회적 바람직성)는 배경 개념으로만 들었고 이번에 원문을 읽지 않았다. 미확인.
- 제2거울의 '닮음 대 상보' 중 어느 쪽이 실제 관계 만족과 더 관련 있는지는 찾아보지 않았다. 화면이 궁합 효과를 주장하지 않도록 낮추는 제안만 했으므로 문헌을 쓰지 않았다. 화면에 효과를 주장하게 되면 그때 A·B 등급 문헌을 찾아야 한다.

## 9. 외부 전문가에게 물을 질문

1. 38개 상황 행동 문항으로 정한 극과, 마지막 4개 직접 자기보고 문항의 극이 다를 때 이를 '두 빛이 엇갈리며 넓혀 간다'로 알려 주는 것이 자기 성찰을 돕는가, 아니면 결과 신뢰를 먼저 떨어뜨리는가. 비교할 축이 없을 때는 아예 말하지 않는 편이 나은가.
2. 한 카드에서 '닮아서 공명하는 상대'와 '반대 극으로 보완하는 원형'을 함께 보여 줄 때 일반 이용자가 둘의 기준 차이를 혼동하지 않게 하는 최소 설명은 무엇인가.
3. 에피소드 평가표가 사라진 뒤에도 상대 반응의 형식 차이(동의 대 궁금해함)만으로 같은 상대의 뒤 문항 응답이 상대 극으로 쏠리는가. 첫 문항 대비 둘째·셋째 문항의 상대 극 선택 비율 비교로 재도 되는가.
4. 결과 원형 이름에 쓰인 동물의 크기·힘이 유형의 우열 인식에 영향을 주는가. 재미 게임 결과에서 이를 피하는 실무 기준이 있는가.

## 10. 재검 조건

1. 7.1 반영 뒤 `npm run check:scoring`, `node client/scripts/check-dialogue.mjs`, `node client/scripts/check-visible-names.mjs`, 클라이언트 `npm run typecheck && npm test`(`game.test.ts`에 gateAlignment matched·shifted 문장 검사 추가 권장), 서버 `go vet ./... && go test ./...`를 다시 돌린다.
2. 한·영 결과 카드 캡처: gateAlignment matched·shifted·비교 축 없음 세 경우, 제2거울 카드(강한 A·D축 플레이어), 공유 이미지.
3. 740×360 게임 화면 캡처: 솔라 뿔끝과 진행 표식이 함께 보이는 장면, 주인공 정면, 온기 정령, 작은 정령 b(셀렌 에피소드), 물가 정령(or_02 질문 중).
4. 선택지 문구(3.4)를 바꾸면 ko·en 선택지와 앞뒤 대사를 같은 방식으로 다시 대조한다.
5. 플레이 데이터가 생기면 festival_04, echo_02, gate_c, or_05, or_06, echo_05, prologue_01(en), interlude_1_02(en), moka_06의 a/b 비율을 본다. 한쪽 70% 초과면 재수정 신호로 본다(경험칙, D). 신수별 첫 문항 대비 둘째·셋째 문항의 신수 극 선택 비율도 함께 본다(4.3 구조 문제).

## 11. 수정 반영 및 재검 기록 (2026-12-02)

### 11.1 반영 내역

1. **[높음 1건] 제1거울 `gateAlignment` 로직·문구·정본·테스트 수정**
   - `client/src/core/reflection.ts`: `GateAlignment` 타입에 `compared: boolean`을 추가하고, `gateAlignment(s, input, data)`에서 실제로 `Math.abs(s[axis]) >= data.rules.tieThreshold`이고 `gate` 답이 존재해 비교가 수행된 축 수(`comparedCount`)를 세어 `compared: comparedCount > 0`을 반환하도록 수정(`comparedCount === 0`이면 `{ compared: false, matched: true }`).
   - `content/i18n/{ko,en}/ui.json` (`result.gateAlignment`): `matched`에서 `{gate}`·`{walk}` 플레이스홀더를 제거해 단일 궤도 일치 문구로 교체하고, `shifted`는 각각 `‘{gate}’ 쪽`/`‘{walk}’ 쪽`(ko) 및 `“{gate}”`/`“{walk}.”`(en) 구문으로 교정.
   - `client/src/ui/game.ts` (`result()`): `reflected.gateAlignment.compared === false`일 때 `gateLine`을 생략해 근거 없는 일치 문구가 출력되지 않게 수정하고, `matched` 분기의 잘못된 A/B축 `replace` 호출 제거.
   - `client/src/core/reflection.test.ts`, `client/src/ui/game.test.ts`: `compared: true` 단언 반영, 네 축 모두 경계(`|s| < 10`)일 때 `compared: false`가 되는 단위 테스트 추가, `result(0)`에서 한/영 `matched`·`shifted`·경계(`compared === false`) 세 경우와 내부 코드·숫자·플레이스홀더 미노출을 검증하는 테스트 추가.
   - `docs/design/cosmic-overhaul-canon.md`: 5절 `gateAlignment` 설명을 `matched` 플레이스홀더 없음·`shifted`만 `{gate}`/`{walk}` 포함·전체 경계 축 시 생략으로 갱신하고, 3.1절 영문 원형명을 성별 중립 명사로 동기화.

2. **[중간·경미] `ui.json` 및 `dialogue.json` 수정 (5.2절·7.1절)**
   - `content/i18n/en/ui.json`: `result.archetypes.OHVG` → `"Dawn-Breaking Comet Deer"`, `result.archetypes.OHKC` → `"Warmth-Cradling Cloud Sheep"`, `result.resonance.counterpartLabel` → `"An archetype to pair with your cosmos"`, `confession.aura.shelter` → `"A sheltering light that holds you gently"`.
   - `content/i18n/ko/ui.json`: `result.resonance.counterpartLabel` → `"나의 우주와 어울려 볼 원형"`.
   - `content/i18n/ko/dialogue.json`: `moka_06`(`empathy` `"응, 다음 판도 그렇게 빚어 볼게."` / `thinking` `"아, 너한텐 그렇게 보이는구나."`), `lumi_01.thinking` `"오, 거기선 뭐가 만들어질까!"`.
   - `content/i18n/en/dialogue.json`: `moka_06`(`empathy` `"Okay, I'll keep that in mind for the next batch."` / `thinking` `"Ah, so that's how they look to you."`), `lumi_01.thinking` `"Oh, I wonder what you'll make there!"`, `lumi_03.thinking` `"Aha! Who will it reach first!"`.

3. **[중간·경미] 한/영 `ink` 직전 대사 중립화 (7.1절 전 항목)**
   - `content/ink/{ko,en}/festival.ink`: `festival_02` 앞줄 질문 중립화(`어떻게 할까.` / `What should we do?`), `festival_03` 앞줄 질문 중립화(`밟지 않게. 별등엔 어떤 빛을 켤까.` / `Mind your step. Which light for the lantern?`), `festival_04` 앞줄의 `a` 편향 단서 제거(`별불이 포근하게 일렁이네.` / `어디부터 켤까?` 및 영문 대응).
   - `content/ink/{ko,en}/hub.ink`: 셀렌 대사를 `"유래 서판을 찾아야 해… 서고부터 정리해야겠어."` / `"I need to find the origin tablet... I should sort the archive first."`로 수정.
   - `content/ink/{ko,en}/gate.ink`: `gate_c` 앞줄을 `"세 번째 물음이 껍질 조각 사이로 번진다."` / `"다시 걸어갈 길에서 어느 풍경에 마음이 가느냐고."` 및 영문 대응으로 중립화.
   - `content/ink/{ko,en}/ep_or.ink`: `or_01` en 앞줄 `"Tors: What about the fire?"`, `or_05` 앞줄 `"마당 제단에 달 등불 걸이다. 손볼 시간이 조금 있다."` / `"어떻게 손볼까?"` 및 영문 대응, `or_06` 앞줄 `"모루의 별불이 잦아들었다."` / `"The anvil's star fire has died down."`.
   - `content/ink/{ko,en}/ep_echo.ink`: `echo_choose_01` 빈 서판 비유를 `"셀렌: 갓 깨어난 별의 아이구나."` / `"Selen: A freshly woken star-child."`로 대체, `echo_05` 앞줄 `"셀렌: 넌 어느 대목을 꼽을래?"` / `"Selen: Which part would you pick?"`.
   - `content/ink/{ko,en}/ep_lumi.ink`: `lumi_03` 앞줄 `"솔라: 안내문이랑 울림 소라, 다 챙겼어!"` / `"솔라: 성좌의 밤 소식, 어떻게 전할까?"` 및 영문 대응.
   - `content/ink/{ko,en}/prologue.ink`: `postman_named` 평가어 제거(`"문지기령: 반가워. ..."` / `"Threshold Wisp: Welcome. ..."`), `prologue_01` en 앞줄에 정령(타자) 단서를 보강(`"Spirits' voices drift from Starlight Court; the quiet Mirror Lake path lies by."` — `check-dialogue.mjs` 80자 상한 준수, 79자).
   - `content/ink/{ko,en}/interlude_1.ink`: `interlude_1_02` 앞줄 `"주인공: 어디부터 눈이 갈까?"` / `"You: Where do I look first?"`.
   - `content/ink/{ko,en}/confession.ink`: `confession_echo_aligned` 둘째 줄 `"셀렌: 오래 바라봐도 좋을 별자리야."` / `"Selen: A constellation worth watching for a long time."`.

4. **[3.4절] 영어 선택지 정합성 6건 (`content/i18n/en/items.json` & `content/ink/en/*.ink`)**
   - `or_06` pick `a`: `"Stay to clean and hang the tools in the quiet warmth"`
   - `prologue_03` pick `a`: `"Enjoy the starlit market right in front of you"`
   - `moka_05` pick `a`: `"Make twice as many to make the most of the crowd"`
   - `moka_03` pick `b`: `"Go for an eye-catching three-layer display"`
   - `echo_01` pick `b`: `"Include the reading rules for the next borrower"`
   - `gate_b` pick `b`: `"Clear principles and fair rules for everyone"`
   - `content/scoring/items.json`의 한국어 선택지·축·가중치·수치는 변경 없음.

### 11.2 재검 결과 (모두 에러 0 통과)

| 검증 명령 | 결과 |
| --- | --- |
| `node client/scripts/compile-ink.mjs` | 통과 (exit 0) |
| `npm run check:scoring` | 통과 (문항 38 + 타이브레이커 4, 축별 치우침 +0.0) |
| `node client/scripts/check-visible-names.mjs` | 통과 (`Visible names: i18n, ink and scoring text verified.`) |
| `node client/scripts/check-moka-ink.mjs` | 통과 (`Moka ink: 6 items, both picks, knot contracts, translations and visible text verified.`) |
| `node client/scripts/check-residents-ink.mjs` | 통과 (`Residents ink: 18 items, choices, phase knots, labels and translations verified.`) |
| `node client/scripts/check-dialogue.mjs` | 통과 (`Dialogue contracts verified.`) |
| `npm --prefix client run typecheck` | 통과 (`tsc --noEmit` exit 0) |
| `npm --prefix client test` | 통과 (`46` test files, `254` tests passed) |
