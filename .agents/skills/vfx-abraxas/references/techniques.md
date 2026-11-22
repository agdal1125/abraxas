# 자주 쓰는 형태를 만드는 방법

Three.js 0.187과 CSS 기준이다. 코드는 출발점이고 이 저장소에서 실행해 확인한 것이 아니다. API는 `client/node_modules/three`의 타입 정의로 확인한 뒤 쓴다. 식별자와 주석은 영어로 쓴다.

- [박자 함수](#박자-함수) · [가늘어지는 고리](#가늘어지는-고리) · [각진 조각](#각진-조각) · [튀는 조각](#튀는-조각) · [떠가는 입자](#떠가는-입자)
- [오르는 김](#오르는-김) · [바닥에 그린 빛](#바닥에-그린-빛) · [블렌드 고르기](#블렌드-고르기) · [CSS 이펙트](#css-이펙트) · [캡처](#캡처) · [함정](#함정)

## 박자 함수
이펙트의 상태를 나이 `t`(초)의 순수 함수로 둔다. Three.js를 import하지 않는 파일에 두면 Vitest로 시험할 수 있다.

```ts
const clamp01 = (u: number) => Math.min(1, Math.max(0, u));
export const easeOut = (u: number) => 1 - (1 - clamp01(u)) ** 3;
export const easeIn = (u: number) => clamp01(u) ** 2;
export const smooth = (u: number) => { const c = clamp01(u); return c * c * (3 - 2 * c); };
/** 0 before `start`, 1 after `end`. */
export const span = (t: number, start: number, end: number) => clamp01((t - start) / (end - start));

/** Tap ring: fast out, thins to nothing, alpha only helps at the very end. */
export function tapRing(t: number, life = .3): { scale: number; width: number; opacity: number; done: boolean } {
  const u = t / life;
  return { scale: 1 + .6 * easeOut(u), width: 1 - easeIn(u), opacity: .8 * (1 - span(u, .8, 1)), done: u >= 1 };
}
```

넘쳤다 돌아오기는 1.0 → 1.05 → 1.0 정도로 작게 한다. UI는 CSS의 `cubic-bezier(.34,1.56,.64,1)`을 쓴다.

## 가늘어지는 고리
`RingGeometry`의 안쪽 반경은 만든 뒤에 못 바꾼다. 굵기를 움직이는 방법은 둘이다.

- **셰이더 고리(권장):** `PlaneGeometry` 한 장에 `ShaderMaterial`. 중심에서의 거리로 띠를 그리고 굵기를 uniform으로 받는다. 끊긴 고리는 각도로 마스크한다. `nature-water.ts`와 `light-rig.ts`의 `ShaderMaterial`이 이 저장소의 예다.

```glsl
// fragment: vUv in [0,1]
uniform float uRadius, uWidth, uOpacity; uniform vec3 uColor;
varying vec2 vUv;
void main() {
  vec2 p = vUv * 2. - 1.; float d = abs(length(p) - uRadius);
  float px = fwidth(d);                                   // one screen pixel in d units
  float band = 1. - smoothstep(uWidth - px, uWidth + px, d);
  float gap = step(.12, fract(atan(p.y, p.x) / 6.2832 * 3. + .1));   // three short breaks
  gl_FragColor = vec4(uColor, band * gap * uOpacity);
}
```

- **겹친 고리 둘:** 얇은 `RingGeometry` 두 장을 서로 다른 속도로 키워 굵기 변화처럼 보이게 한다. 셰이더 없이 되지만 드로콜이 둘이다.

바닥에 눕히면 세로가 0.57배로 눌린다. 대상의 크기에 맞추는 값은 기존 `targetRingScale()`을 쓴다.

## 각진 조각
둥근 점 대신 면이 있는 조각을 쓴다.

- **마름모·별·꽃잎:** `BufferGeometry`에 삼각형 2–4개를 직접 넣거나 `ShapeGeometry`로 만든다. 한 번 만들어 공유한다.
- **여러 개:** `InstancedMesh` 하나에 `setMatrixAt(i, matrix)`로 놓고 `instanceMatrix.needsUpdate = true`. 행렬은 프레임마다 새로 만들지 말고 필드에 둔 것 하나를 다시 쓴다. 색을 달리하려면 `setColorAt`을 쓴다.
- **카메라를 향하게:** 정사영이고 카메라가 돌지 않으니, 조각을 카메라 쪽으로 눕히는 회전 하나를 미리 계산해 모든 조각에 쓴다. 그 위에 조각마다 화면 평면 안의 회전만 더한다.
- **음영:** 조각은 `MeshBasicMaterial`로 충분하다. 밝은 면과 어두운 면이 필요하면 정점 색으로 넣는다. 조명을 받게 하면 그늘에서 죽는다.
- **턱:** 조각 아래에 0.02 내린 같은 모양의 갈색 조각을 깔면 표지판 UI의 턱과 같은 말투가 된다.

## 튀는 조각
위치는 적분하지 않고 해석식으로 구한다. 시각만 넣으면 어느 프레임이든 같은 결과가 나온다.

```ts
/** Drag-limited launch plus gravity. drag 3-6 for light paper, lower for heavier bits. */
export function burstOffset(t: number, v0: number, drag: number, gravity: number): number {
  return v0 * (1 - Math.exp(-drag * t)) / drag - .5 * gravity * t * t;
}
```

- 각도는 층화한다(i번째 조각은 부채꼴의 i번째 칸 + 작은 흔들림). 순수 난수는 한쪽으로 뭉친다.
- 흔들림은 인덱스에서 뽑는다(`(i * .618) % 1`처럼). `Math.random()`을 쓰면 캡처 비교와 테스트가 안 된다.
- 조각마다 수명을 ±30% 다르게 한다. 레이어를 끄는 시각은 '마지막 탄생 + 최대 수명'이다.
- 조각은 작아지며 끝난다. 불투명도로 끝내지 않는다.

## 떠가는 입자
기존 `DreamEffects`의 방식이다. `Points` 하나, `PointsMaterial`의 `sizeAttenuation: false`로 화면 크기를 고정하고, 플레이어 둘레의 상자를 감싸며 흐른다.

- 크기는 `resize()`에서 픽셀 비율을 곱해 다시 맞춘다. 품질 단계가 내려가면 픽셀 비율이 바뀐다.
- `Points`는 점마다 회전과 크기가 같다. 꽃잎이 뒤집히게 하려면 `InstancedMesh` 조각으로 바꾸거나, `onBeforeCompile`로 점 크기와 회전을 속성에서 읽게 한다. 후자는 `nature-*.ts`가 쓰는 방식이다.
- 감싸는 상자의 반지름은 카메라 크기에서 구한다(지금 코드처럼). 화면 가장자리에서 튀어나오지 않게 여유를 둔다.
- 위상은 황금각(`i * 2.399`)으로 흩뜨린다.

## 오르는 김
- 각진 덩어리 2–3개를 `InstancedMesh`로. 정이십면체(`IcosahedronGeometry(1, 0)`)를 납작하게 눌러 쓰면 면이 보인다.
- 덩어리마다 나이를 주기 안에서 어긋나게 한다. 나이에 따라 위로 오르고, `wind.uDir` 쪽으로 눕고, 커졌다가 끝에서 작아진다.
- 정점 색으로 위는 크림, 아래는 연회색 갈색. 균일한 회색은 솜이다.
- 주기가 3–5 s면 덩어리 셋으로 끊김이 안 보인다.

## 바닥에 그린 빛
광원을 더하지 않는다. 바닥에 눕힌 면에 크림색을 낮은 불투명도(0.15–0.3)로 그리고, 셰이더에서 가장자리를 가늘게 줄인다. 그림자 위에서는 약하게, 햇빛 위에서는 거의 안 보이는 것이 정상이다. 빛이 꼭 보여야 하면 주변을 어둡게 하는 편이 낫다(장면 등급의 CSS 어둑해짐).

## 블렌드 고르기
- **알파(`NormalBlending`):** 기본이다. 낮 화면에서 색이 그대로 보인다.
- **가산(`AdditiveBlending`):** 그늘, 물, 어둑해진 장면에서만. 밝은 풀과 흙길 위에서는 씻긴다.
- 투명 재질은 `transparent: true`, `depthWrite: false`. 깊이 테스트는 켜 둔다.
- 겹치는 투명 면의 순서가 흔들리면 `renderOrder`로 고정한다.
- 이펙트 메시는 `castShadow = false`, `receiveShadow = false`.
- 색은 `THREE.Color`에 sRGB 16진수로 넣는다. 셰이더 uniform으로 직접 넘기는 색은 색 공간 변환이 어디서 되는지 기존 `ShaderMaterial`을 보고 맞춘다.

## CSS 이펙트
화면 층(대사창, HUD, 미니게임 판, 결과 카드, 장면의 어둑해짐)은 CSS로 만든다.

- `transform`과 `opacity`만 움직인다. `filter`, `box-shadow`, 크기 속성을 움직이면 폰에서 느리다. 지금 `ending-egg`의 `drop-shadow`는 정지 상태라 괜찮다.
- 등장은 `cubic-bezier(.34,1.56,.64,1)` 200 ms, 누름은 80 ms. 선형(`linear`)은 로딩 표시처럼 계속 도는 것에만 쓴다.
- 조각 여러 개는 요소마다 `--i` 변수를 주고 `animation-delay: calc(var(--i) * 40ms)`로 어긋나게 한다. 측정 선택지에는 이 방식을 쓰지 않는다.
- 키프레임을 쓴 규칙마다 `@media (prefers-reduced-motion: reduce)`에서 `animation: none`으로 끄고, 끈 상태가 **끝 상태**로 보이는지 확인한다(`forwards`로 끝나는 애니메이션은 꺼지면 시작 상태로 남는다).
- 색은 `var(--paper)` 같은 토큰을 쓴다. 16진수를 새로 적지 않는다.
- 모서리는 `clip-path`로 자른다. `border-radius`로 둥글리지 않는다(원형은 이동 패드와 진행 표식뿐).

## 캡처
저장소에 프레임 캡처 도구는 없다. 개발 모드에서 `window.__abraxas.village`가 열려 있으니, 이펙트에 시각을 넣는 길이 있으면 한 장씩 찍을 수 있다.

```js
// dev console sketch: the effect must expose a way to set its age
const v = window.__abraxas.village, r = v.renderer, shots = [];
for (let i = 0; i <= 30; i++) {
  /* set the effect age to i / 60 here */
  r.render(v.scene, v.camera);
  shots.push(r.domElement.toDataURL("image/png"));   // must be in the same task as render()
}
```

- 캔버스 크기는 CSS 크기 × 픽셀 비율이다. `--box`는 캔버스 픽셀로 잰다.
- 게임 루프가 같이 돌면 다른 것도 움직인다. 바람과 구름 그늘 때문에 이펙트가 없는 곳도 달라지니, 가능하면 움직임 줄이기 상태에서 찍거나 `--idle`을 같은 시각에 찍는다.
- 패널이 숨겨져 있으면 장면이 멈춘다(`lowpoly-art-gate` 1절).
- CSS 이펙트는 브라우저 도구의 스크린샷을 연속으로 찍는다. 시간 간격이 일정하지 않으니 박자 수치는 참고만 하고 시트를 본다.

## 함정
- 같은 높이에 눕힌 면이 겹치면 깜빡인다. 기존 고리는 y = 0.04와 0.05에 있다.
- `frustumCulled`를 끈 `Points`는 화면 밖에서도 그려진다. 지금 꽃잎이 그렇다. 새 이펙트는 경계 상자를 맞추고 컬링을 켠다.
- 대화 화면은 카메라가 화자 쪽으로 옮겨 간다. 탐색 화면에서만 본 이펙트는 대화 화면에서 인물을 가릴 수 있다.
- 품질 단계가 내려가면 픽셀 비율이 1까지 떨어진다. 1.5에서 보이던 1 px 선이 사라진다.
- `prefers-reduced-motion`은 실행 중에 바뀔 수 있다. 시작할 때 한 번만 읽지 말고 `matchMedia`의 `matches`를 갱신 때 본다(`dream-effects.ts`처럼).
- 탭이 뒤로 가면 `dt`가 크게 들어온다. 나이를 `dt`로 누적하는 이펙트는 한 번에 끝까지 가도 깨지지 않아야 한다.
- 셰이더 컴파일 오류는 타입 검사에 나오지 않는다. 콘솔을 본다.
- `fwidth`는 WebGL 2에서 바로 쓸 수 있다. 값이 0에 가까운 곳에서 나누지 않는다.
