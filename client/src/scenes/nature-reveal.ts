import * as THREE from "three";
import type { Vec2 } from "../core/world/types";

// Draw translucent props after the opaque actors and before the village cloud shade and contact shadows (-1).
export const FOLIAGE_ORDER = -2;

// At 45 degrees, x - z is screen width and x + z runs towards the camera.
// Framing out the whole foreground prop keeps a cut trunk or sign base out of a close shot.
export function coversSubject(spot: Vec2, subjects: readonly Vec2[]): boolean {
  return subjects.some(target => {
    const dx = spot.x - target.x, dz = spot.z - target.z;
    return Math.abs(dx - dz) < .88 && dx + dz > -.32 && dx + dz < 3.8;
  });
}

/** How many characters and tappable props can look through foliage at once: the player, Demi, and the nearest others. */
export const REVEAL_SLOTS = 12;
// Height of a character's middle above its feet, and the half-size of the see-through window around it (world units;
// the camera is orthographic, so view units are world units). The player is about .65 tall.
const MIDDLE = .33;
const HALF_WIDTH = .44;
const HALF_HEIGHT = .54;
// Outside the walking pair retain some of the foreground canopy.
const OPACITY_CUT = .72;

// View-space centre (xyz) and foreground cut strength (w); zero means an empty slot.
export const reveal = { uReveal: { value: Array.from({ length: REVEAL_SLOTS }, () => new THREE.Vector4()) } };

const PARS = /* glsl */`
uniform vec4 uReveal[${REVEAL_SLOTS}];
`;

// Fade a small object as a unit, using its foot for depth and its crown for screen overlap.
// All vertices of one tree make the same decision, including its trunk, branches and fruit.
const OBSTRUCTION = /* glsl */`
  vec2 up = viewMatrix[1].yz;
  vCover = 0.;
  for (int i = 0; i < ${REVEAL_SLOTS}; i++) {
    vec4 c = uReveal[i];
    if (c.w < .5) continue;
    vec3 d = foot - c.xyz;
    float front = dot(d.zy, vec2(up.x, -up.y));
    float rise = d.y + (bounds.x + ${MIDDLE}) * up.x;
    // Cross several frames at 20 Hz even when Demi runs at full speed.
    float across = 1. - smoothstep(.06, .46, abs(d.x) - bounds.y * .78);
    float overlap = across * smoothstep(-.16, .27, front) * smoothstep(0., .33, rise);
    vCover = max(vCover, min(c.w, .91) * overlap);
  }
`;

// Only a large building or landmark needs a local opening.
const WINDOW = /* glsl */`
  vec3 vp = -vViewPosition;
  float see = 0.;
  for (int i = 0; i < ${REVEAL_SLOTS}; i++) {
    vec4 c = uReveal[i];
    if (c.w < .5) continue;
    vec2 d = (vp.xy - c.xy) / vec2(${HALF_WIDTH.toFixed(2)}, ${HALF_HEIGHT.toFixed(2)});
    // Only what stands between the character and the camera opens up; foliage behind it stays solid.
    float depth = smoothstep(.1, .4, vp.z - c.z + (c.w - ${OPACITY_CUT.toFixed(2)}));
    see = max(see, c.w * (1. - smoothstep(.62, 1., length(d))) * depth);
  }
  float cut = see;
`;

// Preserve depth and shadow writes, using screen-door coverage only when MSAA is unavailable.
const COVERAGE = /* glsl */`
  #ifdef REVEAL_COVERAGE
    diffuseColor.a *= 1. - cut;
  #else
    float dither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
    if (cut > dither) discard;
  #endif
`;

/**
 * Lets characters show through trees and bushes that stand in front of them. Chains onto the material's existing
 * `onBeforeCompile` (wind). The shadow pass keeps its own depth material, so crowns still cast whole shadows.
 */
export function applyReveal(material: THREE.Material, piece?: "field" | THREE.Vector2): void {
  const base = material.onBeforeCompile.bind(material), key = material.customProgramCacheKey.bind(material);
  if (piece) {
    // Blend after the opaque walkers. A single pass keeps both single-sample and MSAA canvases consistent.
    material.transparent = true;
    material.forceSinglePass = true;
  } else material.alphaToCoverage = true;
  material.customProgramCacheKey = () => `${key()}-reveal-${piece === "field" ? "field" : piece ? "prop" : "window"}`;
  material.onBeforeCompile = (shader, renderer) => {
    base(shader, renderer);
    shader.uniforms.uReveal = reveal.uReveal;
    if (piece) {
      const field = piece === "field";
      const input = field ? (material.userData.windPivot ? "" : "attribute vec4 pivot;") : "uniform vec2 uBounds;";
      if (!field) shader.uniforms.uBounds = { value: piece };
      const anchor = field
        ? "vec3 foot = (viewMatrix * vec4(pivot.x, 0., pivot.y, 1.)).xyz; vec2 bounds = pivot.zw;"
        : "vec3 foot = modelViewMatrix[3].xyz; vec2 bounds = uBounds * length(modelMatrix[1].xyz);";
      shader.vertexShader = `${PARS}\n${input}\nvarying float vCover;\n` + shader.vertexShader.replace(
        "#include <begin_vertex>", `#include <begin_vertex>\n{ ${anchor} ${OBSTRUCTION} }`
      );
    } else if (material instanceof THREE.MeshBasicMaterial) {
      // Unlit gems and flames have no built-in view position.
      shader.vertexShader = "varying vec3 vViewPosition;\n" + shader.vertexShader.replace(
        "#include <project_vertex>", "#include <project_vertex>\nvViewPosition = -mvPosition.xyz;"
      );
      shader.fragmentShader = "varying vec3 vViewPosition;\n" + shader.fragmentShader;
    }
    if (!piece && renderer.getContext().getContextAttributes()?.antialias) shader.defines = { ...shader.defines, REVEAL_COVERAGE: 1 };
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${piece ? "varying float vCover;" : PARS}`)
      .replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>\n{ ${piece ? "diffuseColor.a *= 1. - vCover;" : WINDOW + COVERAGE} }`);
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
    // Preserve the feet, which are lower and further back in view space than the torso.
    const near = 1 - THREE.MathUtils.smoothstep(figure.distanceTo(focus), 1, 1.6);
    slots[i]!.set(point.x, point.y, point.z, OPACITY_CUT + .26 * near);
  }
}
