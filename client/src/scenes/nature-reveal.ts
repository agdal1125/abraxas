import * as THREE from "three";

/** How many characters and tappable props can look through foliage at once: the player, Demi, and the nearest others. */
export const REVEAL_SLOTS = 12;
// Height of a character's middle above its feet, and the half-size of the see-through window around it (world units;
// the camera is orthographic, so view units are world units). The player is about .65 tall.
const MIDDLE = .33;
const HALF_WIDTH = .44;
const HALF_HEIGHT = .54;
// At most this share of the foliage fragments in front of a character is dropped, so a crown still reads as a crown.
const OPACITY_CUT = .72;

// View-space centre of each revealed character (xyz) and whether the slot is in use (w). Shared by every patched material.
export const reveal = { uReveal: { value: Array.from({ length: REVEAL_SLOTS }, () => new THREE.Vector4()) } };

const PARS = /* glsl */`
uniform vec4 uReveal[${REVEAL_SLOTS}];
`;

// Keep depth writes and the common shadow pass. Without MSAA the same window uses screen-door dithering.
const BODY = /* glsl */`
{
  vec3 vp = -vViewPosition;
  float see = 0.;
  for (int i = 0; i < ${REVEAL_SLOTS}; i++) {
    vec4 c = uReveal[i];
    if (c.w < .5) continue;
    vec2 d = (vp.xy - c.xy) / vec2(${HALF_WIDTH.toFixed(2)}, ${HALF_HEIGHT.toFixed(2)});
    // Only what stands between the character and the camera opens up; foliage behind it stays solid.
    see = max(see, (1. - smoothstep(.6, 1., length(d))) * smoothstep(.1, .4, vp.z - c.z));
  }
  float cut = see * ${OPACITY_CUT.toFixed(2)};
  float dither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
  #ifdef REVEAL_COVERAGE
    // Break the four-sample steps along the fade without speckling the player's face.
    diffuseColor.a *= 1. - cut - (dither - .5) * see * (1. - see);
  #else
    if (cut > dither) discard;
  #endif
}
`;

/**
 * Lets characters show through trees and bushes that stand in front of them. Chains onto the material's existing
 * `onBeforeCompile` (wind). The shadow pass keeps its own depth material, so crowns still cast whole shadows.
 */
export function applyReveal(material: THREE.Material): void {
  const base = material.onBeforeCompile.bind(material), key = material.customProgramCacheKey.bind(material);
  material.alphaToCoverage = true;
  material.customProgramCacheKey = () => `${key()}-reveal`;
  material.onBeforeCompile = (shader, renderer) => {
    base(shader, renderer);
    shader.uniforms.uReveal = reveal.uReveal;
    if (renderer.getContext().getContextAttributes()?.antialias) shader.defines = { ...shader.defines, REVEAL_COVERAGE: 1 };
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${PARS}`)
      .replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>\n${BODY}`);
  };
  material.needsUpdate = true;
}

const point = new THREE.Vector3();

/** Writes the view-space middles of up to REVEAL_SLOTS characters, nearest to `focus` first. */
export function updateReveal(figures: readonly THREE.Vector3[], focus: THREE.Vector3, camera: THREE.Camera): void {
  camera.updateMatrixWorld();
  const order = figures.length > REVEAL_SLOTS ? [...figures].sort((a, b) => a.distanceToSquared(focus) - b.distanceToSquared(focus)) : figures;
  const slots = reveal.uReveal.value;
  for (let i = 0; i < REVEAL_SLOTS; i++) {
    const figure = order[i];
    if (!figure) { slots[i]!.w = 0; continue; }
    point.set(figure.x, figure.y + MIDDLE, figure.z).applyMatrix4(camera.matrixWorldInverse);
    slots[i]!.set(point.x, point.y, point.z, 1);
  }
}
