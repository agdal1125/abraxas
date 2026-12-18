# 천구의와 별조각 · 첫 시안

2026-12-19 한국 시각에 agy CLI `gemini-4-neon-high`로 1회 요청해 [원본](armillary-v1.jpg) 1장을 받았다. Nano Banana 3를 요청했으며 성공 응답에는 실제 이미지 모델 이름과 버전이 없었다. 참조 이미지는 쓰지 않았다.

- 생성 파일명은 `celestial_sanctuary_armillary_1797614819476.jpg`다. 이름만 바꾸고 JPEG 원본 388,084바이트를 그대로 보관했다.
- 원본과 복사본의 SHA-256은 `443fd2855b8cbedbe3c4e5261aae1921ef0d5c90728696b0eb4c4b6ca23c262a`로 같다.
- 위 양옆에 금빛 호와 광물 조각이 놓이고 아래로 갈수록 짙은 남색으로 어두워진다. 글자와 인물은 없다.
- 요청한 화면비는 4∶5이고 응답 파일은 864×1152의 3∶4다. 1080×1350 카드에 맞춰 볼 때는 위쪽 864×1080 영역을 기준으로 삼는다. 오른쪽 금빛 호가 메달 테와 닿는지 확인할 필요가 있다.
- 이 배치에서 하단 글자용 여백에 해당하는 원본 좌표 `272 ≤ x < 592, 992 ≤ y < 1080`의 28,160개 화소에 대해 글자색 `#F6F3FC`와 배경색의 명암비를 계산했다. 최솟값은 16.04∶1이다. JPEG를 RGB로 풀어 원본 화소만 검사했으며 완성 카드의 명암비는 합성 뒤 다시 확인한다.

## 요청 원문

```text
IMPORTANT: call your image generation tool EXACTLY ONCE. Use the built-in generate_image tool with Nano Banana 3. Do not retry, make variants, read files, access the workspace, use shell commands, browse, write code or edit files. Work from this prompt alone. Paint ONE original full-bleed vertical 4:5 night sky illustration, portrait, for a dreamy low-poly fantasy adventure. One continuous edge-to-edge scene. Quiet, intimate, luminous. Looking into the deep indigo air of a celestial sanctuary at midnight. The near edges of an enormous ancient armillary instrument drift into the upper LEFT and upper RIGHT corners, like two incomplete arcs of finely chamfered pale gold, worn brass and midnight enamel, cropped by the edges of the picture. A small cluster of floating faceted star-mineral fragments on the upper left, one small teal gemstone and a fine gold glint on the upper right. Their shallow hand-cut planes catch a single soft key light from the upper left front. Restrained painterly gouache with clean, broad crystalline planes and softly brushed violet light. Sparse tiny pinprick stars, gentle depth, deep midnight #17142B and indigo #2C2352 with a soft lavender #4A3B7A haze, glints of #FFE082 and #7FD0D6. Keep the strongest details in the two UPPER OUTER corners within the outer quarter of the width and top quarter of the height. Only deep, uninterrupted dark sky through the middle half of the width, including the upper centre. Faint shadows and a few distant flecks follow the far left and right edges downward. The entire bottom fades to very dark quiet indigo. No centred subject, no complete rings, no central orb, no medallion, no emblem, no human or creature, no moon, no lettering, no glyphs, no numbers, no border, no panel, no brand, no interface or mockup. Return only the original generated file path and pixel dimensions or exact error and reset time. No other work.
```
