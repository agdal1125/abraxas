import * as THREE from "three";
import type { Collider, Vec2 } from "../core/world/types";
import { BiomeMap, groundPatch, patchNoise, type Biome } from "./nature-biome";
import { GroundSampler, Obstacles, TINTS, seeded } from "./nature-grass";
import { ScatterLayer } from "./nature-layer";
import { bellGeometry, cloverGeometry, daisyGeometry, fernGeometry, litterGeometry, mushroomGeometry, pebbleGeometry, shrubGeometry, starGeometry, tallGeometry, tuftGeometry } from "./nature-plants";
import { applyWind, liteMaterial } from "./nature-wind";
import type { PathField } from "./path-field";

/** Lite material that also honors the fixed colours of `Form`, optionally with wind. */
function floraMaterial(key: string, wind?: { amp: number; height: number }): THREE.MeshLambertMaterial {
  const material = liteMaterial();
  if (wind) applyWind(material, { ...wind, grass: true });
  const base = material.onBeforeCompile;
  material.customProgramCacheKey = () => key;
  material.onBeforeCompile = (shader, renderer) => {
    base(shader, renderer);
    shader.vertexShader = shader.vertexShader.replace("#include <color_vertex>", "#include <color_vertex>\nif (color.r < 0.) vColor.rgb = -color.rgb;");
  };
  material.needsUpdate = true;
  return material;
}

const hex = (value: string) => new THREE.Color(value);
// Everything is tuned against the terrain's moonlit moss (#557082, #676694, #4E7A87). Blossoms are the only pale
// accents, in the order the biome palette counts them: pearl, star coral, lilac, pale gold.
const FLOWERS = ["#e9e4f2", "#e8a0a8", "#b3a1e6", "#ead9a0"].map(hex);
const CLOVER = ["#3f7f86", "#4c8f92", "#6aa7a4", "#55679a"].map(hex);
const LEAVES = ["#b9ab86", "#9a8bbd", "#cfc6dc", "#b08894"].map(hex);
const SHRUBS = ["#3d6f7c", "#4a8088", "#5a6aa0", "#6b5f9a"].map(hex);
const CAPS = ["#e39aa6", "#b7a4ea", "#ead9a0", "#8fd6cf"].map(hex);
const STRAW = hex("#7e7c72");
// Blades in a deep moss hollow turn dark teal; in the open grass, sage and pale gold-green. With the zone tints this
// breaks the meadow out of one teal-violet tone.
const DEEP_BLADE = hex("#335c63");
const BRIGHT_BLADES = ["#7f9d86", "#97a87c", "#86a49c"].map(hex);
const PEBBLES = ["#8d89a3", "#a29db3", "#7f8798", "#9b8f8a"].map(hex);
// Fronds sit between the moss and the zone's accent: jade-teal in the archive's shade so they separate from the dark indigo floor.
const FROND = hex("#56a39a");
// Pull the four roadside flower colours into the junction before the halls come into view.
const APPROACHES = [
  { x: 0, z: 0, color: hex("#ffd472") }, { x: -4, z: 0, color: hex("#af88ff") },
  { x: 4, z: -1.7, color: hex("#ff9666") }, { x: 5, z: 3.5, color: hex("#69e3c9") },
];

const PER_UNIT = 96; // candidate points per square unit; every layer thins this by its own rate
const GRASS_CAPACITY = 16000;
// Roadside strip: from just past the sand to this far out (world units). Low plants only, so walking is never blocked.
const VERGE = [.04, .42] as const;
// Wall feet: plants hug anything solid within this margin.
const FOOT = .42;

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Low-frequency world-space cluster mask. Since the 2026-12-11 flora pass the whole meadow keeps a floor of small
 * flora (the earlier 2–3 clumps per view read as an empty field), and the clumps rise well above it.
 */
export const CLUSTER_FLOOR = .6;
export function clusterMask(x: number, z: number): number {
  return CLUSTER_FLOOR + smoothstep(-.1, .45, clusterDepth(x, z)) * 2;
}

/**
 * Which blossom grows at a point: 0 star, 1 daisy, 2 bell. The kinds gather in patches a few steps wide with a few
 * strays between them. Bells stand tallest, so none grow along a path or a wall, where people walk.
 */
export function bloomKind(x: number, z: number, low: boolean, roll: number): 0 | 1 | 2 {
  const patch = patchNoise(x - 4.4, z + 8.1, .8) + (roll - .5) * .7;
  return patch > .22 ? 1 : patch < -.4 && !low ? 2 : 0;
}

/** Raw cluster noise: clumps start where it rises above -0.1 and are deepest at their hearts. */
export function clusterDepth(x: number, z: number): number {
  return patchNoise(x + 3.1, z - 2.7, 1.15) * .65 + patchNoise(x * .7 - z * .5, z * .7 + x * .5 + 4.2, 1.55) * .35;
}

export interface ClumpLayers { heart: number; bloom: number; rim: number }

/**
 * Radial layering inside a clump: shrubs and tall grass gather at its heart, star flowers fill the middle, and clover
 * and fallen petals spread to the rim. Every weight stays within (0, 1], so layering only thins a layer, never adds to it.
 */
export function clumpLayers(depth: number, out: ClumpLayers = { heart: 0, bloom: 0, rim: 0 }): ClumpLayers {
  out.heart = .3 + .7 * smoothstep(.05, .35, depth);
  out.bloom = .4 + .6 * smoothstep(-.05, .2, depth);
  out.rim = .6 + .4 * (1 - smoothstep(.05, .4, depth));
  return out;
}

/** Spatial hash for fast nearest-point clearance checks against village actors and props. */
export class ObjectClearance {
  private readonly cells = new Map<number, Vec2[]>();

  constructor(points: Vec2[], private readonly cellSize = 1) {
    for (const p of points) {
      const key = Math.floor(p.x / cellSize) * 4099 + Math.floor(p.z / cellSize);
      const list = this.cells.get(key);
      if (list) list.push(p); else this.cells.set(key, [p]);
    }
  }

  /** Falls off to 0 within `inner` world units of any actor/prop, ramping to 1 by `outer`. */
  factor(x: number, z: number, inner = .5, outer = .75): number {
    const cx = Math.floor(x / this.cellSize), cz = Math.floor(z / this.cellSize);
    const r = Math.ceil(outer / this.cellSize);
    let minSq = outer * outer;
    for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) {
      const list = this.cells.get((cx + dx) * 4099 + (cz + dz));
      if (!list) continue;
      for (const p of list) {
        const dSq = (p.x - x) ** 2 + (p.z - z) ** 2;
        if (dSq < minSq) minSq = dSq;
      }
    }
    return smoothstep(inner, outer, Math.sqrt(minSq));
  }
}

/** Computes combined clutter density factor from clustering, path-edge clearance (~0.25u) and object clearance (~0.5u). */
export function clutterFactor(x: number, z: number, pathEdgeDist: number, objects?: ObjectClearance): number {
  const pathFalloff = smoothstep(.25, .45, pathEdgeDist);
  const objectFalloff = objects ? objects.factor(x, z, .5, .75) : 1;
  return clusterMask(x, z) * pathFalloff * objectFalloff;
}

/**
 * The whole ground cover: grass, wildflowers, clover and leaf litter, low bushes, mushrooms, and tall grass in the
 * corners. Everything is scattered once, from the position alone, and drawn as instanced meshes.
 */
export class Meadow {
  readonly grass: ScatterLayer;
  /** Star blossoms, daisies, and nodding bells. A drift is mostly one kind. */
  readonly flowers: readonly [ScatterLayer, ScatterLayer, ScatterLayer];
  readonly clover: ScatterLayer;
  readonly litter: ScatterLayer;
  readonly tall: ScatterLayer;
  readonly shrubs: ScatterLayer;
  readonly mushrooms: ScatterLayer;
  readonly ferns: ScatterLayer;
  readonly pebbles: ScatterLayer;

  constructor(scene: THREE.Scene, ground: GroundSampler, colliders: Collider[], biomes: BiomeMap, keepClear: Vec2[], bridges: Vec2[][] = [], pathField?: PathField, clearObjects: Vec2[] = []) {
    const grassMaterial = liteMaterial();
    applyWind(grassMaterial, { amp: .026, height: .1, grass: true });
    const flowerMaterial = floraMaterial("nature-flower", { amp: .02, height: .1 }), coverMaterial = floraMaterial("nature-cover");
    this.grass = new ScatterLayer(scene, "grass-field", tuftGeometry(), grassMaterial, GRASS_CAPACITY);
    this.flowers = [
      new ScatterLayer(scene, "star-flowers", starGeometry(), flowerMaterial, 5000, .12),
      new ScatterLayer(scene, "daisies", daisyGeometry(), flowerMaterial, 4000, .12),
      new ScatterLayer(scene, "bell-flowers", bellGeometry(), flowerMaterial, 2000, .15),
    ];
    this.clover = new ScatterLayer(scene, "clover-field", cloverGeometry(), coverMaterial, 4000, .02);
    this.litter = new ScatterLayer(scene, "leaf-litter", litterGeometry(), coverMaterial, 1500, .02);
    this.tall = new ScatterLayer(scene, "tall-grass", tallGeometry(), floraMaterial("nature-tall", { amp: .07, height: .4 }), 2400, .3);
    this.shrubs = new ScatterLayer(scene, "low-bushes", shrubGeometry(), floraMaterial("nature-shrub"), 240, .12);
    this.mushrooms = new ScatterLayer(scene, "mushrooms", mushroomGeometry(), floraMaterial("nature-mushroom"), 120, .08);
    this.ferns = new ScatterLayer(scene, "ferns", fernGeometry(), floraMaterial("nature-fern", { amp: .031, height: .17 }), 900, .2);
    this.pebbles = new ScatterLayer(scene, "pebbles", pebbleGeometry(), floraMaterial("nature-pebble"), 900, .04);
    this.scatter(ground, colliders, biomes, keepClear, bridges.map(points => ({ minX: Math.min(...points.map(p => p.x)) - .5, maxX: Math.max(...points.map(p => p.x)) + .5, minZ: Math.min(...points.map(p => p.z)) - .5, maxZ: Math.max(...points.map(p => p.z)) + .5 })), pathField, clearObjects.length ? new ObjectClearance(clearObjects) : undefined);
    for (const layer of this.layers) layer.seal();
  }

  get layers(): ScatterLayer[] { return [this.grass, ...this.flowers, this.clover, this.litter, this.tall, this.shrubs, this.mushrooms, this.ferns, this.pebbles]; }

  private scatter(ground: GroundSampler, colliders: Collider[], biomes: BiomeMap, keepClear: Vec2[], decks: { minX: number; maxX: number; minZ: number; maxZ: number }[], pathField?: PathField, objects?: ObjectClearance): void {
    const solids = new Obstacles(colliders), random = seeded(20261112), step = 1 / Math.sqrt(PER_UNIT), b = ground.bounds;
    const biome: Biome = { tint: [0, 0, 0], flowers: 0, palette: [0, 0, 0, 0], clover: 0, litter: 0, tall: 0, shrub: 0, mushrooms: 0, dry: 0, accent: [0, 0, 0], fern: 0 };
    const patch = groundPatch(0, 0), accent = new THREE.Color();
    const color = new THREE.Color(), r: [number, number, number, number, number, number, number, number] = [0, 0, 0, 0, 0, 0, 0, 0], clump = clumpLayers(0);
    let lastCell = NaN; // the biome blend changes slowly, so it is recomputed per half-unit cell, not per point
    const clearOf = (x: number, z: number, radius: number) => keepClear.every(p => (p.x - x) ** 2 + (p.z - z) ** 2 > radius * radius);
    const rate = (perUnit: number) => perUnit / PER_UNIT;
    // Tints a base color with the zone's shift, a slow light/dark variation, and its dryness.
    const tinted = (base: THREE.Color, x: number, z: number, dryRoll: number, variance: number) => {
      // Blades follow the ground patch they grow in: darker in deep moss, lighter in the open grass.
      const lift = (1 + patchNoise(x, z, .4) * .07 + (variance - .5) * .08) * (1 - .1 * patch.deep + .08 * patch.bright);
      color.copy(base).lerp(DEEP_BLADE, patch.deep * .75).lerp(BRIGHT_BLADES[Math.floor(variance * 2.99)]!, patch.bright * .78);
      color.setRGB(color.r * (1 + biome.tint[0]) * lift, color.g * (1 + biome.tint[1]) * lift, color.b * (1 + biome.tint[2]) * lift);
      if (dryRoll < biome.dry) color.lerp(STRAW, .42);
      return color;
    };
    for (let z = b.minZ; z < b.maxZ; z += step) for (let x = b.minX; x < b.maxX; x += step) {
      const px = x + (random() - .5) * step * 1.7, pz = z + (random() - .5) * step * 1.7;
      for (let i = 0; i < 8; i++) r[i] = random();
      if (!ground.grass(px, pz) || solids.blocked(px, pz, .08) || decks.some(d => px > d.minX && px < d.maxX && pz > d.minZ && pz < d.maxZ)) continue;
      const y = ground.height(px, pz), yaw = random() * Math.PI * 2, rank = random();
      const cellKey = Math.floor(px * 2) * 4099 + Math.floor(pz * 2);
      if (cellKey !== lastCell) {
        biomes.at(px, pz, biome); accent.setRGB(...biome.accent); lastCell = cellKey;
        for (const entry of APPROACHES) {
          const weight = 1 - smoothstep(1, 3.6, Math.hypot(px - entry.x, pz - entry.z));
          accent.lerp(entry.color, .9 * weight);
        }
      }
      groundPatch(px, pz, patch);
      // Slow patchiness: some meadows are lush, some thinner. Thin patches still keep most of their blades; the bright
      // open grass is the thickest and tallest.
      const lush = .5 + .5 * Math.sin(px * .31 + Math.sin(pz * .23) * 2) * Math.cos(pz * .27 - px * .11);
      if (r[0] < .62 + .3 * lush + .2 * patch.bright) this.grass.add(px, y, pz, yaw, (.95 + r[1] * .75 * (.6 + .4 * lush)) * (1 + .15 * patch.bright), rank, tinted(TINTS[Math.floor(r[2] * TINTS.length)]!, px, pz, r[3], r[4]));
      const near = (margin: number) => solids.blocked(px, pz, margin);
      const pathEdge = pathField ? pathField.edgeDistance(px, pz) : ground.pathDistance(px, pz);
      const clutter = clutterFactor(px, pz, pathEdge, objects);
      if (clutter > 0) clumpLayers(clusterDepth(px, pz), clump);
      // Wildflowers: a thin scatter over the whole meadow, thick drifts where the ground shows a flower patch. A third of
      // the blossoms take the zone's accent, so the bakery's drifts read warm and the archive's cool.
      const bloom = Math.max(patch.bloom, Math.max(0, patchNoise(px + 17, pz - 9, .5) * .5 + .5 - .3) / .7 * .6);
      const verge = pathEdge > VERGE[0] && pathEdge < VERGE[1] && (objects ? objects.factor(px, pz, .45, .7) : 1) > .5 && clearOf(px, pz, 1.6);
      const foot = !verge && pathEdge > .3 && near(FOOT) && (objects ? objects.factor(px, pz, .45, .7) : 1) > .5;
      const flowerRate = rate(biome.flowers * (1.4 + 16 * bloom * bloom)) * clutter * clump.bloom
        + (verge ? rate(19) * (.35 + .65 * smoothstep(-.3, .3, patchNoise(px - 7, pz + 11, .9))) : 0) + (foot ? rate(9) : 0);
      if (r[5] < flowerRate) {
        let pick = r[6] * biome.palette.reduce((a, c) => a + c, 0), kind = 0;
        while (kind < 3 && pick > biome.palette[kind]!) { pick -= biome.palette[kind]!; kind++; }
        const tone = r[2] < (verge || foot ? .8 : .48) ? color.copy(accent).lerp(FLOWERS[0]!, .1) : color.copy(FLOWERS[kind]!);
        this.flowers[bloomKind(px, pz, verge || foot, r[1])].add(px, y, pz, yaw, 1 + r[7] * .8, rank, tone.multiplyScalar(.94 + r[4] * .1));
      }
      // Clover and leaf litter follow the same cluster mask and path/object clearances.
      const mat = .35 + .65 * (patchNoise(px - 5, pz + 3, 1.05) * .5 + .5);
      if (clutter > 0 && r[3] < rate(biome.clover * 2.5 * mat) * clutter * clump.rim) this.clover.add(px, y, pz, yaw, .8 + r[4] * .8, rank, color.copy(CLOVER[Math.floor(r[6] * CLOVER.length)]!).multiplyScalar(.92 + r[7] * .16));
      else if (clutter > 0 && r[3] > 1 - rate(biome.litter * .45) * clutter * clump.rim && (r[4] < .3 || near(.8))) this.litter.add(px, y, pz, yaw, .9 + r[7] * .7, rank, color.copy(LEAVES[Math.floor(r[6] * LEAVES.length)]!));
      // Tall grass and reeds only where nobody walks: beside trees, rocks and walls, along the shore, at the island's rim.
      if (clutter > 0 && r[5] > 1 - rate(biome.tall * 2.4) * Math.min(1, clutter) * clump.heart && ground.pathDistance(px, pz) > 1.1 && clearOf(px, pz, 1.7)) {
        // In the open meadow a clump's heart is its own nook: tall blades stand there and stay rare at its rim.
        const nook = near(.9) ? 1 : ground.waterDistance(px, pz) < 1.3 ? .9 : ground.edgeDistance(px, pz) < 1.6 ? .7 : .55 * clump.heart;
        if (r[6] < nook) this.tall.add(px, y, pz, yaw, .8 + r[7] * .5, rank, tinted(TINTS[Math.floor(r[2] * TINTS.length)]!, px, pz, r[3], r[4]).multiplyScalar(1.02));
      }
      // Roadside and wall-foot strips: short tufts, a few pebbles. Low enough that feet on the path stay visible.
      if ((verge || foot) && r[7] < rate(verge ? 13 : 8)) this.tall.add(px, y, pz, yaw, (verge ? .58 : .72) + r[1] * .32, rank, tinted(TINTS[Math.floor(r[2] * TINTS.length)]!, px, pz, r[3], r[4]).multiplyScalar(1.05));
      if ((verge || foot) && r[4] < rate(3.6) && r[6] > .28) this.pebbles.add(px, y, pz, yaw, .8 + r[0] * .6, rank, color.copy(PEBBLES[Math.floor(r[2] * PEBBLES.length)]!));
      // Ferns in the shady, damp zones, gathered at clump hearts and wall feet.
      if (biome.fern > 0 && clutter > 0 && r[6] < rate(biome.fern * 3.5) * Math.min(1, clutter) * clump.heart * (foot || near(.9) ? 1.6 : .7) && ground.pathDistance(px, pz) > .45 && clearOf(px, pz, 1.2)) {
        this.ferns.add(px, y, pz, yaw, 1.15 + r[3] * .7, rank, color.copy(FROND).lerp(accent, .16 + r[4] * .12).multiplyScalar(.96 + r[0] * .22));
      }
      if (clutter > 0 && r[1] < rate(biome.shrub * 3.2) * Math.min(1, clutter) * clump.heart && (r[2] < .35 || near(.9)) && ground.pathDistance(px, pz) > .9 && clearOf(px, pz, 1.4)) this.shrubs.add(px, y, pz, yaw, .55 + r[7] * .45, rank, color.copy(SHRUBS[Math.floor(r[6] * SHRUBS.length)]!));
      if (clutter > 0 && r[7] < rate(biome.mushrooms * 1.5) * clutter && (near(.7) || ground.waterDistance(px, pz) < 1.2) && ground.pathDistance(px, pz) > .5 && clearOf(px, pz, 1)) this.mushrooms.add(px, y, pz, yaw, .9 + r[0] * .6, rank, color.copy(CAPS[Math.floor(r[6] * CAPS.length)]!));
    }
  }

  /** Phones draw fewer of the finer details; the bigger shapes keep most of their numbers. */
  setDensity(value: number): void {
    this.grass.setDensity(value); this.clover.setDensity(value); this.litter.setDensity(value);
    for (const layer of this.flowers) layer.setDensity(Math.min(1, value + .2));
    this.tall.setDensity(Math.min(1, value + .2));
    this.ferns.setDensity(Math.min(1, value + .2)); this.pebbles.setDensity(value);
    this.shrubs.setDensity(1); this.mushrooms.setDensity(1);
  }

  update(camera: THREE.OrthographicCamera): void { for (const layer of this.layers) layer.update(camera); }
}
