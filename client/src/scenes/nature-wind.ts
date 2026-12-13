import * as THREE from "three";
import { meadowFeet, pathFeet } from "./nature-reveal";

// Shared wind state. Every patched material points at these same {value} objects, so one write per frame moves everything.
export const wind = {
  uTime: { value: 0 },
  uStrength: { value: 1 },
  uDir: { value: new THREE.Vector2(.82, .57).normalize() },
};

const PARS = /* glsl */`
uniform float uTime;
uniform float uStrength;
uniform vec2 uDir;
uniform float uAmp;
uniform float uHeight;
// A broad gust that travels across the ground along the wind direction (about 15 units per wave).
float windGust(vec2 p) {
  float a = sin(dot(p, uDir) * .42 - uTime * 1.05) * .5 + .5;
  return a * a;
}
// Displacement in the object's local space. Phase comes from the object origin so a whole crown sways together;
// the weight grows with height, so trunks and stems stay planted.
vec3 windLocal(mat4 wm, vec3 pos) {
  vec2 o = wm[3].xz;
  float h = clamp(pos.y / uHeight, 0., 1.);
  h *= h;
  float flutter = sin(uTime * 2.3 + o.x * 1.7 + o.y * 1.1 + pos.y * 3.);
  float f = uStrength * uAmp * h;
  vec2 d = uDir * f * (.4 + 1.1 * windGust(o)) + vec2(-uDir.y, uDir.x) * f * flutter * .3;
  vec3 w = vec3(d.x, -length(d) * .12, d.y);
  mat3 m = mat3(wm);
  return (transpose(m) * w) / max(dot(m[0], m[0]), 1e-4);
}
`;

/** `pivot`: the mesh merges many plants in world space, and a `pivot` vertex attribute (x, z) holds each plant's base. */
type Patch = { amp: number; height: number; grass?: boolean; pivot?: boolean };

// A merged mesh has one model matrix for all its plants; the pivot gives each plant its own phase and gust.
const PIVOT_PARS = "attribute vec2 pivot;\n";
const PIVOT_ORIGIN = "wWm[3].x = pivot.x; wWm[3].z = pivot.y;";

/** Adds the wind sway to a material's vertex shader. Safe to call once per material. */
export function applyWind(material: THREE.Material, { amp, height, grass, pivot }: Patch): void {
  const tall = height > .15;
  const uniforms = { uAmp: { value: amp }, uHeight: { value: height } };
  material.userData.wind = uniforms; material.userData.windPivot = !!pivot;
  material.customProgramCacheKey = () => grass ? `nature-wind-grass-${tall}` : pivot ? "nature-wind-pivot" : "nature-wind";
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { uTime: wind.uTime, uStrength: wind.uStrength, uDir: wind.uDir, ...uniforms });
    let vertex = shader.vertexShader.replace("#include <common>", `#include <common>\n${pivot ? PIVOT_PARS : ""}${PARS}`);
    if (grass) {
      // Only the taller layers need all the actors. Keep the thousands
      // of short blades around the player's path to two distance checks.
      const feet = tall ? meadowFeet : pathFeet;
      shader.uniforms.uFeet = feet;
      vertex = vertex.replace("#include <common>", `#include <common>\nuniform vec2 uFeet[${feet.value.length}];`);
      vertex = vertex.replace("#include <color_vertex>", `#include <color_vertex>
        mat4 wWm = modelMatrix * instanceMatrix;
        vColor.rgb *= 1. + .26 * windGust(wWm[3].xz) * clamp(position.y / uHeight, 0., 1.);`);
      vertex = vertex.replace("#include <begin_vertex>", `#include <begin_vertex>
        // A clump shares one root. Lower all its tips together and bend
        // outward, even where two feet meet. The root itself never slides.
        vec2 away = vec2(0.);
        float press = 0.;
        for (int i = 0; i < ${feet.value.length}; i++) {
          vec2 delta = wWm[3].xz - uFeet[i];
          float weight = 1. - smoothstep(.011, ${tall ? ".222" : ".119"}, dot(delta, delta));
          away += delta * weight;
          press = max(press, weight);
        }
        transformed += windLocal(wWm, position) * (1. - press * .8);
        vec2 heading = away * inversesqrt(dot(away, away) + .0036);
        float stem = clamp(position.y / uHeight, 0., 1.);
        vec2 push = heading * press * .81 * position.y * sqrt(stem);
        transformed += (transpose(mat3(wWm)) * vec3(push.x, 0., push.y)) / max(dot(wWm[0].xyz, wWm[0].xyz), 1e-4);
        transformed.y *= 1. - .92 * press;`);
    } else {
      vertex = vertex.replace("#include <begin_vertex>", `#include <begin_vertex>
        mat4 wWm = modelMatrix;
        #ifdef USE_INSTANCING
          wWm *= instanceMatrix;
        #endif
        ${pivot ? PIVOT_ORIGIN : ""}
        transformed += windLocal(wWm, position);`);
    }
    shader.vertexShader = vertex;
    // Flat-shaded materials have no vNormal varying; their face normals already read the same from both sides.
    if (grass && !(material as THREE.MeshLambertMaterial).flatShading) shader.fragmentShader = shader.fragmentShader.replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\nnormal = normalize(vNormal);");
  };
  material.needsUpdate = true;
}

const depthMaterials = new Map<THREE.Material, THREE.MeshDepthMaterial>();

/** A depth material that sways with the same uniforms, so a tree's shadow follows its crown. */
export function windDepthMaterial(source: THREE.Material): THREE.MeshDepthMaterial | undefined {
  const uniforms = source.userData.wind as { uAmp: { value: number }; uHeight: { value: number } } | undefined;
  if (!uniforms) return undefined;
  let depth = depthMaterials.get(source);
  if (depth) return depth;
  const pivot = !!source.userData.windPivot;
  depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depth.customProgramCacheKey = () => pivot ? "nature-wind-depth-pivot" : "nature-wind-depth";
  depth.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { uTime: wind.uTime, uStrength: wind.uStrength, uDir: wind.uDir, ...uniforms });
    shader.vertexShader = shader.vertexShader.replace("#include <common>", `#include <common>\n${pivot ? PIVOT_PARS : ""}${PARS}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        mat4 wWm = modelMatrix;
        #ifdef USE_INSTANCING
          wWm *= instanceMatrix;
        #endif
        ${pivot ? PIVOT_ORIGIN : ""}
        transformed += windLocal(wWm, position);`);
  };
  depthMaterials.set(source, depth);
  return depth;
}

/** Lambert material for generated nature meshes: vertex colors, per-instance tint, and the up-facing normals read the same from both sides. */
export function liteMaterial(options: { flat?: boolean } = {}): THREE.MeshLambertMaterial {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, flatShading: !!options.flat });
  if (!options.flat) {
    material.customProgramCacheKey = () => "nature-lite";
    material.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\nnormal = normalize(vNormal);");
    };
  }
  return material;
}
