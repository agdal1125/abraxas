import * as THREE from "three";
import type { Vec2 } from "../core/world/types";
import { PATH_FIELD_RANGE, type PathField } from "./path-field";
import { wind } from "./nature-wind";

/**
 * What grows where. Every number is a plain function of the position on the map, so the meadow reads differently around
 * the bakery, the lake, or the workshop without reacting to anything the player chose.
 */
export type Biome = {
  /** Added to the ground color (multiplicative offset on r, g, b). */
  tint: [number, number, number];
  /** Star blossoms per square unit at the peak of a flower patch, and the share of pearl, star coral, lilac, pale gold. */
  flowers: number; palette: [number, number, number, number];
  clover: number; litter: number; tall: number; shrub: number; mushrooms: number;
  /** 0 fresh moss, 1 star-dried: pushes blades toward pale ash gold. */
  dry: number;
  /** The zone's accent (linear RGB): flower drifts on the ground, roadside blossoms, and fronds lean toward it. */
  accent: [number, number, number];
  /** Fern fronds per square unit (shady, damp zones). */
  fern: number;
};

function lin(hex: string): [number, number, number] { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; }

// Tints stay modest: on the dark moss ten percent already separates the amber hearth, the indigo archive, the
// bronze anvil, the teal lake, and the violet gate.
export const BIOMES: Record<string, Biome> = {
  entrance: { tint: [.05, .04, -.03], flowers: 3.2, palette: [.5, .2, .1, .2], clover: 6, litter: .3, tall: 1.2, shrub: .08, mushrooms: 0, dry: 0, accent: lin("#e9d79a"), fern: .2 },
  plaza: { tint: [.04, .05, .02], flowers: 3.8, palette: [.3, .5, .2, 0], clover: 5, litter: 1.2, tall: .85, shrub: .08, mushrooms: 0, dry: 0, accent: lin("#e2a3bd"), fern: 0 },
  bakery: { tint: [.16, .06, -.1], flowers: 4.5, palette: [.1, .45, 0, .45], clover: 4, litter: .4, tall: .5, shrub: .08, mushrooms: 0, dry: .25, accent: lin("#f2a874"), fern: 0 },
  library: { tint: [-.14, -.08, .02], flowers: 2.6, palette: [.3, 0, .7, 0], clover: 8, litter: 2.6, tall: 1, shrub: .18, mushrooms: .3, dry: 0, accent: lin("#86a6f0"), fern: 2.4 },
  smithy: { tint: [.07, .03, -.08], flowers: 1.1, palette: [.1, 0, 0, .9], clover: 2.4, litter: 1.8, tall: 1.1, shrub: .1, mushrooms: .05, dry: .32, accent: lin("#d9a65c"), fern: 0 },
  lake: { tint: [-.07, .1, .02], flowers: 2.8, palette: [.5, .1, .4, 0], clover: 7, litter: .4, tall: 2.6, shrub: .26, mushrooms: .18, dry: 0, accent: lin("#8edbb6"), fern: 1.4 },
  gate: { tint: [.05, -.04, .14], flowers: 3, palette: [.4, 0, .6, 0], clover: 5, litter: .6, tall: 1.6, shrub: .12, mushrooms: .1, dry: 0, accent: lin("#b796f2"), fern: 1 },
};

export const ZONE_COUNT = 7;
// Distance (world units) over which a zone's character fades. Zones sit about 10 to 15 units apart.
const SIGMA = 5;

type Anchor = Vec2 & { biome: Biome };

/** Blends the biome table by distance to each zone center. The ground shader mirrors `tint` (same anchors, same falloff). */
export class BiomeMap {
  readonly anchors: Anchor[];

  constructor(zones: Record<string, Vec2>) {
    this.anchors = Object.entries(BIOMES).flatMap(([id, biome]) => zones[id] ? [{ x: zones[id]!.x, z: zones[id]!.z, biome }] : []);
  }

  at(x: number, z: number, into: Biome): Biome {
    let sum = 0;
    into.tint.fill(0); into.palette.fill(0); into.accent.fill(0);
    into.flowers = into.clover = into.litter = into.tall = into.shrub = into.mushrooms = into.dry = into.fern = 0;
    for (const a of this.anchors) {
      const w = Math.exp(-((x - a.x) ** 2 + (z - a.z) ** 2) / (2 * SIGMA * SIGMA));
      sum += w;
      for (let i = 0; i < 3; i++) into.tint[i]! += w * a.biome.tint[i]!;
      for (let i = 0; i < 4; i++) into.palette[i]! += w * a.biome.palette[i]!;
      for (let i = 0; i < 3; i++) into.accent[i]! += w * a.biome.accent[i]!;
      into.fern += w * a.biome.fern;
      into.flowers += w * a.biome.flowers; into.clover += w * a.biome.clover; into.litter += w * a.biome.litter;
      into.tall += w * a.biome.tall; into.shrub += w * a.biome.shrub; into.mushrooms += w * a.biome.mushrooms; into.dry += w * a.biome.dry;
    }
    if (sum < 1e-6) return into;
    // Rates follow the nearest zones; the color shift fades out far from every zone instead.
    const rate = 1 / sum, fade = 1 / Math.max(sum, 1);
    for (let i = 0; i < 3; i++) into.tint[i]! *= fade;
    for (let i = 0; i < 4; i++) into.palette[i]! *= rate;
    for (let i = 0; i < 3; i++) into.accent[i]! *= rate;
    into.fern *= rate;
    into.flowers *= rate; into.clover *= rate; into.litter *= rate; into.tall *= rate; into.shrub *= rate; into.mushrooms *= rate; into.dry *= rate;
    return into;
  }
}

/** Value noise stand-in: two crossed sines, -1 to 1, with features about `1 / scale` units wide. Cheap and good enough for patches. */
export function patchNoise(x: number, z: number, scale: number): number {
  return Math.sin(x * scale + Math.sin(z * scale * .78) * 1.7) * Math.sin(z * scale * .91 - x * scale * .38 + 1.3);
}

export type GroundPatch = { deep: number; bright: number; bloom: number };

function smooth(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * The meadow's colour patches, a few per screen: deep moss hollows, bright open grass, and flower drifts. The ground
 * shader computes the same three numbers (GROUND_PATCH_GLSL), so grass and blossoms can follow the patches they stand in.
 */
export function groundPatch(x: number, z: number, out: GroundPatch = { deep: 0, bright: 0, bloom: 0 }): GroundPatch {
  const a = Math.sin(x * .55 + Math.sin(z * .43) * 1.7) * Math.sin(z * .5 - x * .21 + 1.3);
  const b = Math.sin(x * 1.1 + Math.sin(z * .9) * 1.5) * Math.sin(z * 1.04 - x * .4 + 2.1);
  const c = Math.sin(x * 2.3 + Math.sin(z * 1.9) * 1.2) * Math.sin(z * 2.15 - x * .8 + .7);
  const field = a * .55 + b * .35 + c * .15;
  out.deep = smooth(-.05, -.4, field);
  out.bright = smooth(.05, .4, field);
  const drift = Math.sin(x * .83 + Math.sin(z * .71) * 1.9) * Math.sin(z * .77 - x * .33 + 4.1) + b * .25;
  out.bloom = smooth(.3, .7, drift) * (1 - out.deep);
  return out;
}

const GROUND_PATCH_GLSL = /* glsl */`
vec3 groundPatch(vec2 p) {
  float a = sin(p.x * .55 + sin(p.y * .43) * 1.7) * sin(p.y * .5 - p.x * .21 + 1.3);
  float b = sin(p.x * 1.1 + sin(p.y * .9) * 1.5) * sin(p.y * 1.04 - p.x * .4 + 2.1);
  float c = sin(p.x * 2.3 + sin(p.y * 1.9) * 1.2) * sin(p.y * 2.15 - p.x * .8 + .7);
  float field = a * .55 + b * .35 + c * .15;
  float deep = smoothstep(-.05, -.4, field);
  float bright = smoothstep(.05, .4, field);
  float drift = sin(p.x * .83 + sin(p.y * .71) * 1.9) * sin(p.y * .77 - p.x * .33 + 4.1) + b * .25;
  return vec3(deep, bright, smoothstep(.3, .7, drift) * (1. - deep));
}
`;

const GLSL = /* glsl */`
uniform vec2 uZonePos[${ZONE_COUNT}];
uniform vec3 uZoneTint[${ZONE_COUNT}];
uniform vec3 uZoneAccent[${ZONE_COUNT}];
uniform float uTime;
uniform sampler2D uPathField;
uniform vec2 uPathOrigin;
uniform vec2 uPathSize;
uniform float uPathRange;
uniform vec3 uPathCenter;
uniform vec3 uPathEdge;
uniform vec3 uPathBase;
uniform vec3 uMossBase;
varying vec3 vFieldPos;
${GROUND_PATCH_GLSL}`;

const FALLBACK_PATH_TEX = (() => {
  const tex = new THREE.DataTexture(new Uint8Array([255]), 1, 1, THREE.RedFormat, THREE.UnsignedByteType);
  tex.unpackAlignment = 1;
  tex.needsUpdate = true;
  return tex;
})();

const PATH_CENTER_LINEAR = new THREE.Color("#CEB8A6");
const PATH_EDGE_LINEAR = new THREE.Color("#928491");
const PATH_BASE_LINEAR = new THREE.Color("#AD9799");
const MOSS_BASE_LINEAR = new THREE.Color("#557082");

/**
 * Mottles the moss-colored part of the terrain with organic broad/mid patches and zone tints, and replaces
 * the per-triangle path mosaic with a smooth path-field gradient feathered into the moss.
 * Runs in the terrain's own fragment shader, so it costs no extra draw call.
 */
export function paintGround(terrain: THREE.Object3D, map: BiomeMap, pathField?: PathField): void {
  const pos = Array.from({ length: ZONE_COUNT }, (_, i) => new THREE.Vector2(map.anchors[i]?.x ?? 1e5, map.anchors[i]?.z ?? 1e5));
  const tint = Array.from({ length: ZONE_COUNT }, (_, i) => new THREE.Vector3(...(map.anchors[i]?.biome.tint ?? [0, 0, 0])));
  const accent = Array.from({ length: ZONE_COUNT }, (_, i) => new THREE.Vector3(...(map.anchors[i]?.biome.accent ?? [.5, .5, .5])));
  const pathOrigin = pathField ? new THREE.Vector2(pathField.bounds.minX, pathField.bounds.minZ) : new THREE.Vector2(0, 0);
  const pathSize = pathField ? new THREE.Vector2(pathField.bounds.maxX - pathField.bounds.minX, pathField.bounds.maxZ - pathField.bounds.minZ) : new THREE.Vector2(1, 1);
  const pathTex = pathField?.texture ?? FALLBACK_PATH_TEX;
  const done = new Set<THREE.Material>();
  terrain.traverse(child => {
    if (!(child instanceof THREE.Mesh)) return;
    for (const material of Array.isArray(child.material) ? child.material : [child.material] as THREE.Material[]) {
      if (done.has(material) || !(material as THREE.MeshStandardMaterial).vertexColors) continue;
      done.add(material);
      material.customProgramCacheKey = () => "nature-ground-field";
      material.onBeforeCompile = (shader: THREE.WebGLProgramParametersWithUniforms) => {
        shader.uniforms.uZonePos = { value: pos };
        shader.uniforms.uZoneTint = { value: tint };
        shader.uniforms.uZoneAccent = { value: accent };
        shader.uniforms.uTime = wind.uTime;
        shader.uniforms.uPathField = { value: pathTex };
        shader.uniforms.uPathOrigin = { value: pathOrigin };
        shader.uniforms.uPathSize = { value: pathSize };
        shader.uniforms.uPathRange = { value: PATH_FIELD_RANGE };
        shader.uniforms.uPathCenter = { value: PATH_CENTER_LINEAR };
        shader.uniforms.uPathEdge = { value: PATH_EDGE_LINEAR };
        shader.uniforms.uPathBase = { value: PATH_BASE_LINEAR };
        shader.uniforms.uMossBase = { value: MOSS_BASE_LINEAR };
        shader.vertexShader = shader.vertexShader
          .replace("#include <common>", `#include <common>\n${GLSL}`)
          .replace("#include <begin_vertex>", "#include <begin_vertex>\nvFieldPos = (modelMatrix * vec4(transformed, 1.)).xyz;");
        shader.fragmentShader = shader.fragmentShader
          .replace("#include <common>", `#include <common>\n${GLSL}`)
          .replace("#include <color_fragment>", `#include <color_fragment>
            float onTop = step(-.012, vFieldPos.y);
            vec2 pathUv = clamp((vFieldPos.xz - uPathOrigin) / uPathSize, 0., 1.);
            float pathD = texture2D(uPathField, pathUv).r * uPathRange;
            vec2 soil = vFieldPos.xz;
            float wear = sin(soil.x * 6. + 2. * sin(soil.y * 4.)) * sin(soil.y * 8. + soil.x * 3.);
            vec2 silt = soil + .07 * sin(soil.yx * 9. + wear);
            float grit = sin(dot(silt, vec2(39., -17.))) * sin(dot(silt, vec2(19., 51.)));
            pathD += .105 * wear + .06 * grit;
            float pathMask = (1. - smoothstep(.63, 1.24, pathD)) * onTop;
            {
              float grassy = smoothstep(1.08, 1.22, max(vColor.g, vColor.b) / max(vColor.r, .01)) * (1. - smoothstep(.38, .46, max(vColor.r, max(vColor.g, vColor.b)))) * onTop;
              // The field alone draws paths, door landings, and thinning ends; sand baked into the terrain vertices anywhere
              // outside it (old road polygons, the old bakery apron) turns to moss so it never ghosts past a landing or a tip.
              // sandMix is roughly how much road sand a fragment's vertex colour carries (moss averages ~.17, sand ~.64), so
              // the half-sand fringe where a baked road meets moss turns fully to moss too instead of leaving a pale halo.
              float sandMix = smoothstep(.2, .6, (vColor.r + vColor.g + vColor.b) / 3.) * onTop;
              float mossArea = max(grassy, max(step(pathD, 1.35), sandMix) * onTop);
              vec3 mossInput = mix(diffuseColor.rgb, uMossBase, sandMix);
              vec2 p = vFieldPos.xz;
              vec3 zone = vec3(0.), accent = vec3(0.);
              float sum = 0.;
              for (int i = 0; i < ${ZONE_COUNT}; i++) {
                vec2 zd = p - uZonePos[i];
                float w = exp(-dot(zd, zd) / ${(2 * SIGMA * SIGMA).toFixed(1)});
                zone += w * uZoneTint[i]; accent += w * uZoneAccent[i]; sum += w;
              }
              zone /= max(sum, 1.); accent /= max(sum, 1e-4);
              vec3 patchKind = groundPatch(p);
              vec3 shifted = mossInput * (1. + zone);
              // Deep moss hollows: darker and greener. Bright open grass: lighter sage with a touch of warmth.
              shifted *= mix(vec3(1.), vec3(.48, .78, .72), patchKind.x);
              shifted *= mix(vec3(1.), vec3(1.38, 1.56, 1.12), patchKind.y);
              // Flower drifts: the ground itself takes the zone's accent, under the blossoms that grow there.
              shifted = mix(shifted, shifted * .52 + accent * .35, patchKind.z * .64);
              // Fallen petals: a few soft flecks of the accent, about 16 cm apart, inside the drifts only.
              vec2 fleckCell = floor(p * 6.);
              float fh = fract(sin(dot(fleckCell, vec2(41.3, 289.1))) * 43758.5453);
              vec2 fleckAt = vec2(fract(fh * 13.7), fract(fh * 29.3)) * .6 + .2;
              float grain = length((fract(p * 6.) - fleckAt) * vec2(1., 1.4));
              float fleck = (1. - smoothstep(.12, .2, grain)) * step(.55, fh) * patchKind.z;
              shifted = mix(shifted, accent * .85, fleck * .7);
              // Worn verge: the moss just past the sand is trodden darker, so the path edge reads as a step, not a line.
              float verge = smoothstep(1., 1.1, pathD) * (1. - smoothstep(1.25, 2.2, pathD));
              shifted *= 1. - verge * .22;
              vec3 groundRgb = mix(diffuseColor.rgb, shifted, mossArea);

              float pathWave = sin(p.x * .42 + sin(p.y * .31) * 1.4) * cos(p.y * .37 - p.x * .19 + .8);
              vec3 pathCol = mix(uPathEdge, uPathCenter, 1. - smoothstep(.35, 1., pathD));
              pathCol = mix(pathCol, uPathBase, .2 * (.5 + .5 * sin(p.x * .35 - p.y * .29)));
              pathCol *= 1. + pathWave * .08 + wear * .09 + grit * .055;
              float gravel = (1. - smoothstep(.09, .23, grain)) * step(.68, fh);
              pathCol = mix(pathCol, mix(uPathEdge * .54, uPathCenter * 1.55, step(.82, fh)), gravel * (.22 + .74 * smoothstep(.2, .82, pathD)));

              diffuseColor.rgb = mix(groundRgb, pathCol, pathMask);
              // The court's twelve seats and brass orbits are fixed stonework. Only Sanctuary lights the earned stars.
              float court = length(p);
              if (court < 1.38 && onTop > .5) {
                float bearing = atan(p.y, p.x + .00001);
                float sector = bearing * 1.9098593;
                float offset = abs(fract(sector + .5) - .5);
                float stone = 1. - smoothstep(1.145, 1.18, court);
                float band = smoothstep(.882,.907,court) - smoothstep(1.073,1.098,court);
                float seam = (1. - smoothstep(.001,.017,offset)) * band;
                float inner = abs(court - .41);
                float rims = min(abs(court-.9),abs(court-1.089));
                float etch = min(rims,min(abs(court-1.151),inner));
                float scroll = abs(court - .99 - .045 * cos(12.*bearing));
                float petals = abs(court - (.29 + .091*cos(4.*bearing)));
                float wire = 1. - smoothstep(.002,.016,min(etch,min(scroll,petals)));
                vec3 rose = mix(vec3(.29,.182,.2),vec3(.42,.307,.29),.51 + .22*wear + .12*grit);
                rose *= 1. - .32 * band - .22 * seam;
                float north = .5 + .5*cos(4.*bearing);
                vec3 metal = mix(vec3(.49,.292,.157), vec3(.927,.692,.401),north);
                rose = mix(rose,metal,wire * .77);
                diffuseColor.rgb = mix(diffuseColor.rgb,rose,.82 * stone);
              }
            }`)
          .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
            {
              // Star sand: a few grains of the pale paths catch the light and twinkle. Each 11 cm cell may hold one grain at
              // a fixed spot with its own rhythm; the time comes from the wind clock, so it stands still with reduced motion.
              float pathGlow = pathMask;
              vec2 cell = floor(vFieldPos.xz * 9.);
              float h = fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453);
              vec2 at = vec2(fract(h * 17.3), fract(h * 31.7)) * .5 + .25;
              float spot = 1. - smoothstep(.0, .16, length(fract(vFieldPos.xz * 9.) - at));
              float twinkle = pow(max(0., sin(uTime * (1.2 + h * 2.3) + h * 40.)), 6.);
              totalEmissiveRadiance += vec3(1., .93, .78) * step(.9, h) * spot * pathGlow * (.25 + 1.2 * twinkle);
            }`);
      };
      material.needsUpdate = true;
    }
  });
}
