import * as THREE from "three";

/** How many characters and tappable props can look through foliage at once: the player, Demi, and the nearest others. */
export const REVEAL_SLOTS = 12;
// Height of a character's middle above its feet, and the half-size of the see-through window around it (world units;
// the camera is orthographic, so view units are world units). The tallest antlers are a little over one unit.
const MIDDLE = .41;
const HALF_WIDTH = .5;
const HALF_HEIGHT = .71;
// Keep more of the outer crown than of a solid wall, but clear the face completely in either case.
const CROWN_EDGE = .72;
const TILT = Math.tan(THREE.MathUtils.degToRad(35));

// View-space centre of each revealed character (xyz) and whether the slot is in use (w). Shared by every patched material.
export const reveal = { uReveal: { value: Array.from({ length: REVEAL_SLOTS }, () => new THREE.Vector4()) } };

// Ground positions accompany the view-space slots. The two short-grass
// slots follow the travelling pair even when another actor walks closer.
const roots = (size: number) => ({ value: Array.from({ length: size }, () => new THREE.Vector2(1e4, 1e4)) });
export const pathFeet = roots(2), meadowFeet = roots(REVEAL_SLOTS);

// Mesh fragments and halo centres must agree on which side of a face they are on.
export const revealMask = /* glsl */`
uniform vec4 uReveal[${REVEAL_SLOTS}];
float revealAt(vec3 vp, float edge) {
  float see = 0.;
  for (int i = 0; i < ${REVEAL_SLOTS}; i++) {
    vec4 c = uReveal[i];
    if (c.w < .5) continue;
    vec2 delta = vp.xy - c.xy;
    vec2 d = delta / vec2(${HALF_WIDTH.toFixed(2)}, ${HALF_HEIGHT.toFixed(2)});
    // Upright cards lean in view space. Measure from the plane at this pixel,
    // not its centre, so foliage at the feet clears without erasing the backdrop.
    float front = vp.z - c.z - delta.y * ${TILT.toFixed(5)};
    see = max(see, (1. - smoothstep(.68, 1., length(d))) * smoothstep(-edge, edge, front));
  }
  return see;
}
`;

// Screen-door transparency: no sorting, no blending, no extra pass. Interleaved gradient noise spreads the dropped
// fragments evenly, so at phone pixel density the crown reads as see-through, not as holes.
// The court and the tall fixtures share a mesh. The Y column of the view matrix
// projects a view-space offset back onto world up, without a new varying.
const revealBody = (basic: boolean, opacity: number, floorY?: number) => /* glsl */`
{
  vec3 vp = ${basic ? "vRevealPosition" : "-vViewPosition"};
  float see = ${floorY === undefined ? "" : `cameraPosition.y + dot(vp, viewMatrix[1].xyz) < ${floorY.toFixed(4)} ? 0. : `}revealAt(vp, .025);
  float dither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
  if (see * mix(${opacity.toFixed(2)}, 1., smoothstep(.76, 1., see)) > dither) discard;
}
`;

/**
 * Lets characters show through trees and bushes that stand in front of them. Chains onto the material's existing
 * `onBeforeCompile` (wind). The shadow pass keeps its own depth material, so crowns still cast whole shadows.
 */
export function applyReveal(material: THREE.Material, foreground = false, floorY?: number): void {
  // Basic materials don't expose vViewPosition. Carry the same position through
  // for unlit pinwheels and jewels so only their foreground pixels disappear.
  const basic = material instanceof THREE.MeshBasicMaterial;
  const opacityCut = foreground ? 1 : CROWN_EDGE;
  const base = material.onBeforeCompile.bind(material), key = material.customProgramCacheKey.bind(material);
  material.customProgramCacheKey = () => `${key()}-reveal-${opacityCut}-${floorY ?? "all"}`;
  material.onBeforeCompile = (shader, renderer) => {
    base(shader, renderer);
    shader.uniforms.uReveal = reveal.uReveal;
    if (basic) shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vRevealPosition;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvRevealPosition = mvPosition.xyz;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${revealMask}${basic ? "varying vec3 vRevealPosition;" : ""}`)
      .replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>\n${revealBody(basic, opacityCut, floorY)}`);
  };
  material.needsUpdate = true;
}

const point = new THREE.Vector3();

/** Retain the two lead figures, then fill the remaining slots nearest to focus. */
export function updateReveal(figures: readonly THREE.Vector3[], focus: THREE.Vector3, camera: THREE.Camera): void {
  camera.updateMatrixWorld();
  let order = figures;
  if (figures.length > REVEAL_SLOTS) {
    const sorted = [...figures].sort((a, b) => a.distanceToSquared(focus) - b.distanceToSquared(focus));
    // The focus is the player. The dog may be several paces behind.
    if (sorted.indexOf(figures[1]!) >= REVEAL_SLOTS) sorted[REVEAL_SLOTS - 1] = figures[1]!;
    order = sorted;
  }
  const slots = reveal.uReveal.value;
  for (let i = 0; i < REVEAL_SLOTS; i++) {
    if (i < pathFeet.value.length) pathFeet.value[i]!.set(figures[i]?.x ?? 1e4, figures[i]?.z ?? 1e4);
    const figure = order[i];
    meadowFeet.value[i]!.set(figure?.x ?? 1e4, figure?.z ?? 1e4);
    if (!figure) { slots[i]!.w = 0; continue; }
    point.set(figure.x, figure.y + MIDDLE, figure.z).applyMatrix4(camera.matrixWorldInverse);
    slots[i]!.set(point.x, point.y, point.z, 1);
  }
}
