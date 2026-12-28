# Abraxas | Tripo 3D 캐릭터 제작 의뢰서

> 2026년 12월 21일 검토했던 의뢰서다. 당시 전달용 그림은 별도 자료다. 현재 게임은 [T053](T053-clean-sculpt-cast.md)과 [T056](T056-demi-portrait-closeup.md)의 모델을 사용한다. 이 문서를 합치면서 외부 발주나 자료 전송을 하지 않았다.

**의뢰 범위**는 모바일 게임에서 어느 방향으로든 돌아설 수 있는 캐릭터 모델이다. 배정받은 캐릭터 한 체씩 작업한다. 기본 견적은 텍스처를 입힌 중립 자세 모델과 편집 원본까지다. 리깅·모션은 별도 견적으로 구분한다. 게임 코드 수정, 배경, 받침대, 그림 카드 제작은 제외한다.

> **작업자에게 보낼 문구**
> 첨부한 캐릭터를 Tripo Studio에서 제작해 주세요. 먼저 예상 작업비, Tripo 크레딧, 수정 가능 횟수와 일정을 알려 주세요. 첫 검토 때는 무채색 모델의 정면·옆면·뒷면과 위에서 35° 내려다본 회전 영상을 보내 주세요. 형태 확인 후 채색과 정리를 진행해 주세요. 원화나 결과물의 공개 게시와 포트폴리오 사용은 사전 동의가 필요합니다.

## 먼저 확인할 자료

- Windows에서 작업 중인 최신 3D 샘플이나 사양서가 있다면 그 파일의 크기·방향·원점·이름·리그를 우선한다. 외형이 첨부 그림과 다르면 차이를 캡처해 발주자에게 확인한다. 아래 수치는 샘플이 없을 때의 시제품 제안이다.
- 각 폴더의 **shape.jpg**가 신체 비율·소품·후면 기준이다. 세 모습은 같은 캐릭터다. **angles.webp** 첫 줄의 가운데 칸에서 정확한 옆선을 본다. **front.jpg**는 한 체만 있는 초기 정면 원화로 색감·재질 보조용이다. 표정과 소품 차이는 개별 지시를 따른다.
- 전체 발주 시 주인공 → 데미 → 셀렌 순으로 먼저 비교한다. 세 체의 재질과 크기를 맞춘 뒤 나머지 신수에 적용한다. 한 명씩 나눠 맡기면 첫 승인본의 동일 조명 렌더를 다른 작업자와 공유한다.

## Tripo 작업 순서

1. **형태 생성** · [Image to 3D 공식 안내](https://www.tripo3d.ai/product-doc/studio/model-generation/image-to-3d)를 따른다. shape.jpg에서 정면 한 체만 여백을 두고 잘라 녹색을 제거한다. 균일한 중간 회색 배경에서 뿔·꼬리·발이 모두 보이게 한다. 여러 모습이 든 시트 전체를 올리면 몸이 여러 개 생길 수 있다.
2. **입력 선택** · 단일 이미지로 시작한다. 후면이 틀리면 Smart Mesh의 Multi-view를 지원하는 버전에서 같은 자세·크기의 정면, 측면, 후면을 각각 한 장씩 넣는다. 35° 내려다본 그림이므로 깊이가 찌그러지면 정면 한 장으로 돌아가 후면을 수작업으로 맞춘다. 사선을 측면으로 넣거나 비대칭 소품을 반전하지 않는다. 그림을 쓸 수 없을 때는 [Text to 3D](https://www.tripo3d.ai/product-doc/studio/model-generation/text-to-3d)에 해당 영문 블록 하나만 붙여 넣는다.
3. **형태 검토** · 지원되면 Clean Topology / Smart Mesh에서 편집용 쿼드로 시작한다. 회색 재질로 바닥·겨드랑이·다리 사이·꼬리 뿌리까지 확인한다. 문제 부위는 개별 수정 지시를 적용한다. 작은 소품 때문에 본체가 변형되면 소품만 따로 모델링한다.
4. **채색** · 형태 승인 후 Texture를 적용한다. 부드러운 손그림 색면과 둥근 입체감, 넓고 은은한 하이라이트를 유지한다. 털은 큰 덩어리로 조각한다. 금빛 별자리 선은 데미를 제외한 다섯 체에만 얇게 그린다. 고정 그림자·역광·바닥 빛·떠다니는 입자·글자는 제거한다. 눈과 가슴의 빛은 별도 마스크로 조절할 수 있게 한다.
5. **정리와 출력** · Blender에서 겹면·뒤집힌 노멀·떠 있는 파편·UV 이음새를 정리한다. 움직일 부위가 몸에 붙지 않게 하고 소품은 별도 오브젝트로 둔다. GLB를 빈 뷰어에 다시 불러와 색·방향·접지·누락을 확인한다.

## 시제품 납품과 검수

- **기본 묶음** · 캐릭터 폴더명으로 player.glb처럼 저장한다. 편집 가능한 .blend와 사용 텍스처, 회전 영상 .mp4, 작업 기록 .txt를 함께 보낸다. 기록에는 사용한 참조·프롬프트·Tripo 버전과 설정·수정점·최종 삼각형 수·재질 수·파일 크기를 적는다.
- **임시 규격** · GLB 기준 +Y 위, +Z 정면, 발 사이 지면 중심을 원점으로 한다. 네발은 네 발의 중심을 쓴다. 비교용으로 주인공 높이를 1로 놓고 데미는 약 0.55, 신수는 1 전후로 맞춘다. 솔라 뿔은 위로 더 나와도 된다. 한 체당 소품 포함 1만 삼각형 이내, 재질 1~2개, 기본색 1024² 한 장을 목표로 한다. 초과하면 실루엣을 깎기 전에 수치와 비교 화면을 보낸다.
- **회전 시험** · 정사영 카메라로 위에서 35° 내려다보고 좌우 각 8초에 한 바퀴씩 돌린다. 30fps 이상으로 녹화한다. 740×360과 844×390에서 주인공이 약 70px로 보이는 배율로 확인한다. 이름 없이도 구별되고, 눈·귀·발·소품이 튀거나 반대편에 복제되지 않으며 원점이 흔들리지 않아야 한다.
- **리깅을 추가 발주한 경우** · 최신 샘플의 본과 클립 규격을 따른다. 미제공 시 제자리 Idle·Walk 루프를 제안한다. 발 미끄러짐과 관절 찌그러짐을 확인한다. 특정 방향을 가리키거나 정답·오답을 암시하는 반응은 넣지 않는다.

## player · 주인공 | 깨어난 별의 아이

```text
One tiny bipedal star child, full body, standing with feet apart and mitten arms slightly open. Oversized round pearl-white eggshell hood with two small rounded shell bumps. Irregular cracked gold rim frames a recessed midnight-violet sky with just two warm starry eyes. Short white shell cape, violet nebula core in the belly, two stubby feet. Fine gold constellations across the back. Smooth satin ceramic, softly painted mobile fantasy game model, plain background.
```

- 진주백 #FAF5EE, 얼굴 안쪽 #241E38, 눈 #FFF6D6, 핵 #C9B8F5. 후드가 몸의 절반 이상을 차지한다. 인간 얼굴·코·입·머리카락을 만들지 않는다.
- 얼굴이 뚫리면 후드 안쪽에 어두운 곡면을 넣는다. 옆에서 눈이 튀어나오지 않고 등에는 별자리만 남아야 한다. 망토 아래 두 발을 분리한다.

## demi · 데미 | 작은 흰 강아지

```text
One tiny pure white Maltese and Shih Tzu mix puppy standing naturally on four distinct short legs. Big round fluffy head, two soft floppy ears reaching the jaw, black bead eyes, short muzzle, tiny black button nose and a hint of pink tongue. One plumed tail curls up over the back. Small rounded paws, soft sculpted tufts of white fur. Unadorned, stylized hand-painted mobile game companion, full body, plain background.
```

- 순백 #FAF5FF에 부드러운 음영만 둔다. 목줄·리본·별무늬·광륜 금지. 여우처럼 뾰족한 귀가 생기면 귀 끝을 턱 높이까지 내린다.
- 측면에서 주둥이가 보이고 등과 꼬리 사이에 틈이 있어야 한다. 네 발을 따로 움직일 수 있게 한다. 귀와 꼬리의 뿌리를 남긴다.

## selen · 셀렌 | 천문 여우신

```text
One slender upright bipedal celestial fox spirit with two very tall tapered ears, short fox muzzle, calm open eyes, deep indigo fur and a pale lavender chest tuft. Silver crescent on the forehead. One enormous curved bushy tail with a painted star map and violet tip. A single thin brass monocle at the right eye and a closed star tablet by the right hand. Two feet apart, arms relaxed, full body, softly painted fantasy game model, plain background.
```

- 남보라 #3D3278, 보라 #8E6BFF. 귀 두 개와 꼬리 한 개가 먼저 읽혀야 한다. 눈을 가늘게 흘겨보거나 웃지 않는다.
- 캐릭터 오른쪽 눈 앞의 렌즈와 닫힌 서판은 각각 분리한다. 꼬리가 등과 붙으면 뿌리만 연결하고 곡선을 바깥으로 뺀다. 안경테가 양쪽으로 이어지지 않게 한다.

## sola · 솔라 | 새벽불꽃 사슴신

```text
One young dawn deer spirit standing on four slim separate legs with dark hooves. Coral-orange coat, cream muzzle, wide leaf-shaped ears, two rounded branching golden antlers and a short raised tail. Layered flame-shaped apricot neck ruff. Tiny gold stars connected along the flanks. One small dark violet swallowtail pennant tied to the left antler. Gentle neutral eyes, full body, softly painted stylized mobile game model, plain background.
```

- 산호 #FF7A59, 살구 #FFB86B. 목갈기는 꽃잎 같은 입체 털로 만든다. 실제 불꽃·앞머리·머리 위 노란 공은 제외한다.
- 캐릭터 왼쪽 뿔 끝에 제비꼬리 깃발 하나만 단다. 뿔 가지가 뭉치면 가지 수를 줄이고 간격을 넓힌다. 귀와 뿔, 발굽 네 개가 분리돼야 한다.

## pomu · 포무 | 구름화로 양신

```text
One round upright cloud sheep spirit balancing on two tiny visible hooves. Large soft clumps of ivory cloud wool form an oval body, with a small cream face, gentle dark eyes, side ears and two curled amber crescent horns. Two short forelimbs cradle a single warm gold sprouting seed at the belly. Fine golden star lines across the fleece on the back. Soft matte hand-painted fantasy game model, full body, plain background.
```

- 크림 #FFF4E0, 호박 #FFB020. 얼굴 둘레와 등은 크기가 다른 구름 덩어리로 잇는다. 뿔은 귀 위 양쪽에서 둥글게 말린다.
- 씨앗은 두 손 사이에 따로 둔다. 씨앗을 숨겨도 배가 막혀 있고 손이 두 개 보여야 한다. 발이 양털 안으로 사라지면 밑단을 올린다.

## tors · 토르스 | 시간태엽 거북신

```text
One sturdy upright tortoise guardian on two broad planted feet. Slate blue-grey skin, two short stone horns, calm level eyes, broad arms and a segmented warm ochre belly plate. A deep domed faceted teal shell with bronze edging, side gears and fine gold constellation inlay. One short bronze smith hammer held low in the right hand. Solid rounded silhouette, softly painted fantasy mobile game model, full body, plain background.
```

- 청록 #14B8A6, 석회청 #7A8B99. 눈썹과 입꼬리는 수평에 가깝게 유지한다. 이마에 짧은 돌뿔 두 개가 보이게 한다.
- 등껍질은 등 전체를 덮는 볼록한 다면체다. 어깨와 팔이 테두리를 뚫지 않게 한다. 오른손에서 망치를 분리해도 손 모양이 남아야 한다. 망치 머리가 땅에 닿지 않게 한다.
