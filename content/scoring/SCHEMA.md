# 성향 데이터 형식

서버가 결과를 계산하고 저장한다. 클라이언트(TypeScript)와 서버(Go)가 같은 파일을 읽는다. 아래 예시는 현재 데이터에서 한 문항과 한 신수를 발췌했다. 형식을 바꾸면 `scripts/check-scoring.mjs`와 양쪽 파서를 함께 고친다.

`situation`과 `note`는 설계 메모다. 플레이어가 보는 장면 설명은 `content/ink/`의 대사가 정본이며, `situation`의 내용이 ink에 없으면 ink에 넣거나 `situation`을 고친다. `picks.*.text`는 ink 선택지와 글자까지 같아야 한다(`client/scripts/check-dialogue.mjs`).

## `items.json`

```json
{
  "version": 1,
  "items": [
    {
      "id": "lumi_02",
      "segment": "ep_lumi",
      "kind": "dilemma",
      "axis": "C",
      "npc": "lumi",
      "situation": "성좌의 밤 중심 제단에 올릴 의식을 두고 솔라가 두 장의 별자리 카드를 내려놓으며 의견을 묻는다.",
      "picks": {
        "a": {
          "text": "올해 처음 선보이는 오로라 그림자극을 제단에 올리자",
          "w": {
            "C": 12
          },
          "values": [
            "자극",
            "자율"
          ]
        },
        "b": {
          "text": "해마다 이맘때면 열던 별등불 의식을 올해도 이어 가자",
          "w": {
            "C": -12
          },
          "values": [
            "전통",
            "조화"
          ]
        }
      },
      "note": "성소 의식 기획에서 새로운 연출 시도(V)와 오랜 전통의 계승(K) 중 가치를 측정"
    }
  ],
  "tiebreakers": [
    {
      "id": "gate_a",
      "axis": "A",
      "situation": "기억의 문 앞에서 첫 물음이 울린다. 긴 하루의 끝에 당신의 마음을 채우는 풍경은 어느 쪽인가.",
      "picks": {
        "a": {
          "text": "다정한 목소리가 오가며 함께 웃고 떠들던 활기찬 성좌의 마당",
          "w": {
            "A": 3
          }
        },
        "b": {
          "text": "고요한 밤공기 속에서 오롯이 나 자신과 마주하던 거울 호수",
          "w": {
            "A": -3
          }
        }
      }
    }
  ]
}
```

- `segment`는 구간, `kind`는 장면 종류, `npc`는 에피소드 신수의 내부 ID다. 신수가 없는 문항은 `null`을 쓴다.
- `w`는 축별 가중치다. 주 적재 축(`axis`)은 ±8~15, 보조 적재 축은 최대 1개, ±3~5.
- 한 문항 안에서 주 적재 축의 + 쪽 선택지와 − 쪽 선택지가 각각 최소 1개.
- `picks`는 `a`, `b`(필수), `c`(선택). 화면에는 이 순서로 나온다.
- `values`: `kind`가 `dilemma`일 때 모든 선택지에 필수. Schwartz 10가치 이름(한국어) 1~2개.
- 극 코드: A + O / − I, B + H / − L, C + V / − K, D + G / − C, E + N(오늘) / − F(내일).
- 타이브레이커: 주축마다 1개(`gate_a`~`gate_d`), 그 축만 ±3.

## `npcs.json`

```json
{
  "version": 1,
  "npcs": [
    {
      "id": "lumi",
      "name": "A",
      "start": {
        "A": 30,
        "B": 30,
        "C": 30,
        "D": 30,
        "E": 30
      },
      "themeAxes": [
        "A",
        "C"
      ]
    }
  ]
}
```

- `name`은 내부 구분값이다. 화면은 현지화된 이름을 쓴다. 다섯 축의 `start`와 `themeAxes`는 [게임 설계 정책](../../.agents/rules/game-design-policy.md)과 [콘텐츠 구조](../../docs/gdd/content-structure.md)를 따른다.

## `rules.json`

정책 수치를 코드 대신 데이터로 둔다. 값은 `game-design-policy.md`와 같아야 하고 `check-scoring.mjs`가 확인한다.

- `scoreLimit`: 플레이어·NPC 성향 범위(±100), `tieThreshold`: 경계 구간과 수식어 기준(10)
- `npcStep`: NPC 성향 이동 폭(20), `affinityStart`·`affinityGain`·`affinityMin`·`affinityMax`: 내부 공명치 시작(20)·일치 시 증가(+12)·범위(0~100)
- `affinityThinkingGain`: 불일치 시 내부 공명치 증가(+4)
- `errandAffinityGain`: 담당 의식 완료 시 내부 공명치 증가(+8). 서버가 검증한 완료 사건을 회차당 한 번 합산하고 기존 범위로 제한한다.
- `festivalAffinityGain`: 성좌의 밤 동행 가산치 설정(+10). 현행 [서버](../../server/internal/play/ending.go)는 동행만 기록한다. 실제 공명치에 더하지 않으며 제2거울의 입력도 아니다.
- `resonanceThemeWeight`·`resonanceMainWeight`·`resonanceAuxWeight`: 제2거울(나와 어울리는 상대) 정수 가중치 — 신수 주제 축(3), 비주제 주축(2), 보조축 E(1)
- `resonanceContrastThreshold`: 제2거울 상보 원형(`resonantType`) 산출 시 A·D축 반대 극 전환 절댓값 기준(36)
