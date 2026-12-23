import * as THREE from "three";
import type { Collider, Vec2 } from "../core/world/types";
import { BiomeMap, groundPatch, patchNoise, type Biome } from "./nature-biome";
import { GroundSampler, Obstacles, TINTS, flatIcosahedron, meadowTexture, seeded, tuftGeometry } from "./nature-grass";
import { ScatterLayer } from "./nature-layer";
import { applyWind, liteMaterial } from "./nature-wind";
import type { PathField } from "./path-field";

type V3 = [number, number, number];

/** Builds flat-shaded triangle soups. A negative vertex color means "keep this color, ignore the per-instance tint". */
class Soup {
  readonly position: number[] = [];
  readonly color: number[] = [];
  readonly normal: number[] = [];
  tri(a: V3, b: V3, c: V3, ca: number | V3, cb: number | V3 = ca, cc: number | V3 = ca, up = true): this {
    const n: V3 = up ? [0, 1, 0] : (() => {
      const u = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)), v = new THREE.Vector3(...c).sub(new THREE.Vector3(...a));
      const out = u.cross(v).normalize(); return [out.x, out.y, out.z];
    })();
    for (const [p, col] of [[a, ca], [b, cb], [c, cc]] as [V3, number | V3][]) {
      this.position.push(...p); this.normal.push(...n);
      if (typeof col === "number") this.color.push(col * .95, col, col); else this.color.push(-col[0], -col[1], -col[2]);
    }
    return this;
  }
  build(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(this.position, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(this.color, 3));
    geometry.setAttribute("normal", new THREE.Float32BufferAttribute(this.normal, 3));
    return geometry;
  }
}

// Fixed colours are linear, like the terrain's vertex colours: a teal stem a step lighter than the moss it grows from.
const STEM: V3 = [.13, .27, .28];

/** A five-petal star blossom, ankle high, on a hair-thin stem with one leaf. */
function flowerGeometry(): THREE.BufferGeometry {
  const soup = new Soup(), h = .085, throat = .017 * Math.tan(Math.PI / 5);
  const heart: V3 = [0, h + .002, 0], pollen: V3 = [.8, .355, .071];
  for (let k = 0; k < 5; k++) {
    const a = k * Math.PI * .4, c = Math.cos(a), s = Math.sin(a);
    const at = (r: number, offset: number, y: number): V3 => [c * r - s * offset, y, s * r + c * offset];
    const lip = at(.032, .015, h + .004), tip = at(.047, -.002, h + .01 + .006 * (k % 2));
    soup.tri(heart, at(.017, throat, h - .006), lip, pollen, .67, 1.17);
    soup.tri(heart, lip, tip, pollen, 1.17, 1.34);
    soup.tri(heart, tip, at(.017, -throat, h - .006), pollen, 1.34, .67);
  }
  soup.tri([-.004, 0, 0], [.004, 0, 0], heart, STEM, STEM, [.2, .38, .38], false);
  soup.tri([0, .024, 0], [.036, .05, .014], [0, .04, .004], STEM, [.17, .33, .34], STEM, false);
  return soup.build();
}

/** A clump of nine long blades, knee high at most. Meant for corners away from where anyone walks. */
function tallGeometry(): THREE.BufferGeometry {
  const random = seeded(31), soup = new Soup();
  for (let blade = 0; blade < 9; blade++) {
    const angle = random() * Math.PI * 2, spread = .09 * Math.sqrt(random()), ox = Math.cos(angle) * spread, oz = Math.sin(angle) * spread;
    const yaw = random() * Math.PI, c = Math.cos(yaw), s = Math.sin(yaw);
    const h = .19 + random() * .19, w = .022 + random() * .017, lean = (random() - .52) * .29;
    const at = (x: number, y: number, bend: number): V3 => [ox + c * x - s * bend, y, oz + s * x + c * bend];
    const left = at(-w * .57, h * .42, lean * .16), right = at(w * .64, h * .55, lean * .31);
    soup.tri(at(-w * .32, 0, 0), at(w * .41, 0, 0), left, .25, .4, .66);
    soup.tri(left, at(w * .41, 0, 0), right, .66, .4, 1.12);
    soup.tri(left, right, at(-w * .34, h, lean), .66, 1.12, 1.48);
  }
  return soup.build();
}

/** Each leaflet shares the root and folds gently along a lighter central vein. */
function coverGeometry(): THREE.BufferGeometry {
  const soup = new Soup(), stem: V3 = [0, .009, 0];
  for (let k = 0; k < 3; k++) {
    const a = k * 2.094 + .4, c = Math.cos(a), s = Math.sin(a), y = .018 + k * .003;
    const at = (r: number, w: number, h: number): V3 => [c * r - s * w, h, s * r + c * w];
    const vein = at(.043, 0, y + .008), tip = at(.064, 0, y + .001);
    for (const side of [-1, 1]) {
      const flank = at(.033, side * .019, y - .005), ear = at(.059, side * .016, y);
      soup.tri(stem, flank, vein, .68, .86, 1.16)
        .tri(vein, flank, ear, 1.16, .86, .99)
        .tri(vein, ear, tip, 1.16, .99, 1.08);
    }
  }
  return soup.build();
}

/** Two flattened lumps, ankle to shin high: a low bush. */
function shrubGeometry(): THREE.BufferGeometry {
  const random = seeded(53), soup = new Soup();
  for (const [ox, oz, rx, ry] of [[0, 0, .17, .11], [.1, .06, .1, .075]] as const) {
    const ico = flatIcosahedron(), p = ico.getAttribute("position");
    const jitter = new Map<string, V3>();
    const vertex = (i: number): V3 => {
      const key = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
      if (!jitter.has(key)) jitter.set(key, [(random() - .5) * .25, (random() - .5) * .25, (random() - .5) * .25]);
      const j = jitter.get(key)!;
      return [ox + (p.getX(i) + j[0]) * rx, Math.max(0, (p.getY(i) + j[1]) * ry + ry * .45), oz + (p.getZ(i) + j[2]) * rx];
    };
    for (let i = 0; i < p.count; i += 3) {
      const a = vertex(i), b = vertex(i + 1), c = vertex(i + 2);
      soup.tri(a, b, c, .55 + .6 * a[1] / ry, .55 + .6 * b[1] / ry, .55 + .6 * c[1] / ry, false);
    }
  }
  return soup.build();
}

const CREAM: V3 = [.9, .87, .93];

/** Three mushrooms of different sizes: pearl stems, caps that take the instance tint. */
function mushroomGeometry(): THREE.BufferGeometry {
  const soup = new Soup();
  for (const [ox, oz, h, r] of [[0, 0, .07, .05], [.07, .03, .045, .032], [-.04, .06, .035, .026]] as const) {
    const stem = (k: number, top: number): V3 => [ox + Math.cos(k * 1.5708) * r * .32 * top, top === 1 ? h : 0, oz + Math.sin(k * 1.5708) * r * .32 * top];
    for (let k = 0; k < 4; k++) soup.tri(stem(k, 0), stem(k + 1, 0), stem(k, 1), CREAM, CREAM, CREAM, false).tri(stem(k + 1, 0), stem(k + 1, 1), stem(k, 1), CREAM, CREAM, CREAM, false);
    const rim = (k: number): V3 => [ox + Math.cos(k * 1.0472) * r, h - r * .18, oz + Math.sin(k * 1.0472) * r];
    for (let k = 0; k < 6; k++) soup.tri([ox, h + r * .35, oz], rim(k), rim(k + 1), 1, .78, .84, false);
  }
  return soup.build();
}

/** The edges of a frond roll toward the light as it uncurls, then taper to a drooping tip. */
function fernGeometry(): THREE.BufferGeometry {
  const random = seeded(71), soup = new Soup();
  for (let frond = 0; frond < 6; frond++) {
    const yaw = frond / 6 * Math.PI * 2 + random() * .5, c = Math.cos(yaw), s = Math.sin(yaw);
    const reach = .145 + random() * .067, rise = .11 + random() * .065, start = soup.position.length;
    const spine = [0, .22, .44, .65, .83, 1].map(t => {
      const arc = Math.sin(t * Math.PI * .84), tilt = t * .68 * (frond % 2 ? 1 : -1);
      const w = .03 * Math.sin(t * Math.PI) + .004 * (1 - t);
      const edge = (x: number): V3 => [c * reach * t - s * x, rise * arc + x * tilt, s * reach * t + c * x];
      const shade = .31 + .48 * arc + .23 * t;
      return { left: edge(-w), right: edge(w), dark: shade - w * 3, light: shade + w * 4 };
    });
    for (let k = 1; k < spine.length; k++) {
      const a = spine[k - 1]!, b = spine[k]!;
      soup.tri(a.left, b.left, a.right, a.dark, b.dark, a.light);
      if (k < spine.length - 1) soup.tri(a.right, b.left, b.right, a.light, b.dark, b.light);
    }
    // Derive a continuous normal from the arch, so a shaded frond still shows its curve.
    const normal = new THREE.Vector3();
    for (let i = start; i < soup.position.length; i += 3) {
      const t = (soup.position[i]! * c + soup.position[i + 2]! * s) / reach;
      const slope = Math.cos(t * Math.PI * .84) * rise * 1.32 / reach;
      normal.set(-c * slope, 1, -s * slope).normalize().toArray(soup.normal, i);
    }
  }
  return soup.build();
}

/** Two or three flat pebbles lying in the grass: the small stones along a path verge or at a wall's foot. */
function pebbleGeometry(): THREE.BufferGeometry {
  const random = seeded(89), soup = new Soup();
  const p = flatIcosahedron().getAttribute("position"), normal = new THREE.Vector3();
  for (const [ox, oz, size] of [[0, 0, .055], [.075, .035, .036], [-.04, .06, .028]] as const) {
    const sx = size * (1 + random() * .4), sy = size * .5, yaw = random() * Math.PI;
    const vertex = (i: number): V3 => {
      const x = p.getX(i) * sx, z = p.getZ(i) * size;
      return [ox + Math.cos(yaw) * x - Math.sin(yaw) * z, Math.max(0, p.getY(i) * sy + sy * .4), oz + Math.sin(yaw) * x + Math.cos(yaw) * z];
    };
    for (let i = 0; i < p.count; i += 3) {
      const a = vertex(i), b = vertex(i + 1), c = vertex(i + 2);
      const start = soup.normal.length;
      soup.tri(a, b, c, .51 + .6 * a[1] / sy, .51 + .6 * b[1] / sy, .51 + .6 * c[1] / sy);
      // Smooth only the rolled edges while keeping the low, cleaved stone silhouette.
      for (let j = start; j < soup.position.length; j += 3) {
        normal.fromArray(soup.position, j);
        normal.set(normal.x - ox, size * .36 + normal.y, normal.z - oz).normalize().toArray(soup.normal, j);
      }
    }
  }
  return soup.build();
}

/** Lite material that also honors the negative vertex colors from `Soup`, optionally with wind. */
function floraMaterial(key: string, wind?: { amp: number; height: number }, flat = false): THREE.MeshLambertMaterial {
  const material = liteMaterial({ flat });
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
const CLOVER = ["#61898a", "#648f92", "#83a7a0", "#687f91"].map(hex);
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
    return smoothstep(inner, outer, this.distance(x, z, outer));
  }

  distance(x: number, z: number, outer: number): number {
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
    return Math.sqrt(minSq);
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
  readonly flowers: ScatterLayer;
  readonly cover: ScatterLayer;
  readonly tall: ScatterLayer;
  readonly shrubs: ScatterLayer;
  readonly mushrooms: ScatterLayer;
  readonly ferns: ScatterLayer;
  readonly pebbles: ScatterLayer;

  constructor(scene: THREE.Scene, ground: GroundSampler, colliders: Collider[], biomes: BiomeMap, keepClear: Vec2[], bridges: Vec2[][] = [], pathField?: PathField, clearObjects: Vec2[] = []) {
    const grassMaterial = liteMaterial();
    grassMaterial.map = meadowTexture();
    grassMaterial.alphaTest = .44;
    applyWind(grassMaterial, { amp: .026, height: .1, grass: true });
    this.grass = new ScatterLayer(scene, "grass-field", tuftGeometry(), grassMaterial, GRASS_CAPACITY);
    this.flowers = new ScatterLayer(scene, "flower-field", flowerGeometry(), floraMaterial("nature-flower", { amp: .02, height: .1 }), 7000, .12);
    this.cover = new ScatterLayer(scene, "clover-field", coverGeometry(), floraMaterial("nature-cover"), 5000, .02);
    this.tall = new ScatterLayer(scene, "tall-grass", tallGeometry(), floraMaterial("nature-tall", { amp: .07, height: .4 }), 2400, .3);
    this.shrubs = new ScatterLayer(scene, "low-bushes", shrubGeometry(), floraMaterial("nature-shrub", undefined, true), 240, .12);
    this.mushrooms = new ScatterLayer(scene, "mushrooms", mushroomGeometry(), floraMaterial("nature-mushroom", undefined, true), 120, .08);
    this.ferns = new ScatterLayer(scene, "ferns", fernGeometry(), floraMaterial("nature-fern", { amp: .031, height: .17 }), 900, .2);
    this.pebbles = new ScatterLayer(scene, "pebbles", pebbleGeometry(), floraMaterial("nature-pebble"), 900, .04);
    this.scatter(ground, colliders, biomes, keepClear, bridges.map(points => ({ minX: Math.min(...points.map(p => p.x)) - .5, maxX: Math.max(...points.map(p => p.x)) + .5, minZ: Math.min(...points.map(p => p.z)) - .5, maxZ: Math.max(...points.map(p => p.z)) + .5 })), pathField, clearObjects.length ? new ObjectClearance(clearObjects) : undefined);
    for (const layer of this.layers) layer.seal();
  }

  get layers(): ScatterLayer[] { return [this.grass, this.flowers, this.cover, this.tall, this.shrubs, this.mushrooms, this.ferns, this.pebbles]; }

  private scatter(ground: GroundSampler, colliders: Collider[], biomes: BiomeMap, keepClear: Vec2[], decks: { minX: number; maxX: number; minZ: number; maxZ: number }[], pathField?: PathField, objects?: ObjectClearance): void {
    const solids = new Obstacles(colliders), random = seeded(20261112), step = 1 / Math.sqrt(PER_UNIT), b = ground.bounds;
    const biome: Biome = { tint: [0, 0, 0], flowers: 0, palette: [0, 0, 0, 0], clover: 0, litter: 0, tall: 0, shrub: 0, mushrooms: 0, dry: 0, accent: [0, 0, 0], fern: 0 };
    const patch = groundPatch(0, 0), accent = new THREE.Color();
    const color = new THREE.Color(), r: [number, number, number, number, number, number, number, number] = [0, 0, 0, 0, 0, 0, 0, 0], clump = clumpLayers(0);
    let lastCell = NaN; // the biome blend changes slowly, so it is recomputed per half-unit cell, not per point
    const standing = new ObjectClearance(keepClear, 1.7);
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
      // Worn ground reaches both sides of a conversation, including the seated dog.
      const clearance = standing.distance(px, pz, 1.7);
      const growth = smoothstep(.84, 1.7, clearance);
      if (r[0] < (.62 + .3 * lush + .2 * patch.bright) * (.22 + .78 * growth)) this.grass.add(px, y, pz, yaw, (.95 + r[1] * .75 * (.6 + .4 * lush)) * (1 + .15 * patch.bright) * (.45 + .55 * growth), rank, tinted(TINTS[Math.floor(r[2] * TINTS.length)]!, px, pz, r[3], r[4]));
      const near = (margin: number) => solids.blocked(px, pz, margin);
      const pathEdge = pathField ? pathField.edgeDistance(px, pz) : ground.pathDistance(px, pz);
      const clutter = clutterFactor(px, pz, pathEdge, objects);
      if (clutter > 0) clumpLayers(clusterDepth(px, pz), clump);
      // Wildflowers: a thin scatter over the whole meadow, thick drifts where the ground shows a flower patch. A third of
      // the blossoms take the zone's accent, so the bakery's drifts read warm and the archive's cool.
      const bloom = Math.max(patch.bloom, Math.max(0, patchNoise(px + 17, pz - 9, .5) * .5 + .5 - .3) / .7 * .6);
      const verge = pathEdge > VERGE[0] && pathEdge < VERGE[1] && (objects ? objects.factor(px, pz, .45, .7) : 1) > .5 && clearance > 1.6;
      const foot = !verge && clearance > 1.45 && pathEdge > .3 && near(FOOT) && (objects ? objects.factor(px, pz, .45, .7) : 1) > .5;
      const flowerRate = rate(biome.flowers * (1.4 + 16 * bloom * bloom)) * clutter * clump.bloom
        + (verge ? rate(19) * (.35 + .65 * smoothstep(-.3, .3, patchNoise(px - 7, pz + 11, .9))) : 0) + (foot ? rate(9) : 0);
      if (r[5] < flowerRate * growth) {
        let pick = r[6] * biome.palette.reduce((a, c) => a + c, 0), kind = 0;
        while (kind < 3 && pick > biome.palette[kind]!) { pick -= biome.palette[kind]!; kind++; }
        const tone = r[2] < (verge || foot ? .8 : .48) ? color.copy(accent).lerp(FLOWERS[0]!, .1) : color.copy(FLOWERS[kind]!);
        this.flowers.add(px, y, pz, yaw, 1 + r[7] * .8, rank, tone.multiplyScalar(.94 + r[4] * .1));
      }
      // Clover and leaf litter follow the same cluster mask and path/object clearances.
      const mat = .35 + .65 * (patchNoise(px - 5, pz + 3, 1.05) * .5 + .5);
      if (clutter > 0 && r[3] < rate(biome.clover * 1.7 * mat) * clutter * clump.rim) this.cover.add(px, y, pz, yaw, .8 + r[4] * .8, rank, color.copy(CLOVER[Math.floor(r[6] * CLOVER.length)]!).multiplyScalar(.92 + r[7] * .16));
      else if (clutter > 0 && r[3] > 1 - rate(biome.litter * .45) * clutter * clump.rim && (r[4] < .3 || near(.8))) this.cover.add(px, y, pz, yaw, .9 + r[7] * .7, rank, color.copy(LEAVES[Math.floor(r[6] * LEAVES.length)]!));
      // Tall grass and reeds only where nobody walks: beside trees, rocks and walls, along the shore, at the island's rim.
      if (clutter > 0 && r[5] > 1 - rate(biome.tall * 2.4) * Math.min(1, clutter) * clump.heart && ground.pathDistance(px, pz) > 1.1 && clearance >= 1.7) {
        // In the open meadow a clump's heart is its own nook: tall blades stand there and stay rare at its rim.
        const nook = near(.9) ? 1 : ground.waterDistance(px, pz) < 1.3 ? .9 : ground.edgeDistance(px, pz) < 1.6 ? .7 : .55 * clump.heart;
        if (r[6] < nook) this.tall.add(px, y, pz, yaw, .8 + r[7] * .5, rank, tinted(TINTS[Math.floor(r[2] * TINTS.length)]!, px, pz, r[3], r[4]).multiplyScalar(1.02));
      }
      // Roadside and wall-foot strips: short tufts, a few pebbles. Low enough that feet on the path stay visible.
      if ((verge || foot) && r[7] < rate(verge ? 13 : 8)) this.tall.add(px, y, pz, yaw, (verge ? .58 : .72) + r[1] * .32, rank, tinted(TINTS[Math.floor(r[2] * TINTS.length)]!, px, pz, r[3], r[4]).multiplyScalar(1.05));
      if ((verge || foot) && r[4] < rate(3.6) && r[6] > .28) this.pebbles.add(px, y, pz, yaw, .8 + r[0] * .6, rank, color.copy(PEBBLES[Math.floor(r[2] * PEBBLES.length)]!));
      // Ferns in the shady, damp zones, gathered at clump hearts and wall feet.
      if (biome.fern > 0 && clutter > 0 && r[6] < rate(biome.fern * 3.5) * Math.min(1, clutter) * clump.heart * (foot || near(.9) ? 1.6 : .7) && ground.pathDistance(px, pz) > .45 && clearance > 1.2) {
        this.ferns.add(px, y, pz, yaw, 1.15 + r[3] * .7, rank, color.copy(FROND).lerp(accent, .16 + r[4] * .12).multiplyScalar(.96 + r[0] * .22));
      }
      if (clutter > 0 && r[1] < rate(biome.shrub * 3.2) * Math.min(1, clutter) * clump.heart && (r[2] < .35 || near(.9)) && ground.pathDistance(px, pz) > .9 && clearance > 1.4) this.shrubs.add(px, y, pz, yaw, .55 + r[7] * .45, rank, color.copy(SHRUBS[Math.floor(r[6] * SHRUBS.length)]!));
      if (clutter > 0 && r[7] < rate(biome.mushrooms * 1.5) * clutter && (near(.7) || ground.waterDistance(px, pz) < 1.2) && ground.pathDistance(px, pz) > .5 && clearance > 1) this.mushrooms.add(px, y, pz, yaw, .9 + r[0] * .6, rank, color.copy(CAPS[Math.floor(r[6] * CAPS.length)]!));
    }
  }

  /** Phones draw fewer of the finer details; the bigger shapes keep most of their numbers. */
  setDensity(value: number): void {
    this.grass.setDensity(value); this.cover.setDensity(value);
    this.flowers.setDensity(Math.min(1, value + .2)); this.tall.setDensity(Math.min(1, value + .2));
    this.ferns.setDensity(Math.min(1, value + .2)); this.pebbles.setDensity(value);
    this.shrubs.setDensity(1); this.mushrooms.setDensity(1);
  }

  update(camera: THREE.OrthographicCamera, subjects?: readonly Vec2[]): void { for (const layer of this.layers) layer.update(camera, subjects); }
}
