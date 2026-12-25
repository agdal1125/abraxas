import * as THREE from "three";
import type { Vec2 } from "../core/world/types";
import { seeded } from "./nature-grass";
import { ViewRect } from "./nature-layer";

/** A low, round rise in the meadow: centre, radius, and height at the top (world units). */
export type Mound = { x: number; z: number; r: number; h: number };
/** A point that must stay level: fully flat within `r`, back to full mound height `ramp` further out. */
export type FlatSpot = Vec2 & { r: number; ramp: number };

export type ReliefSite = {
  /** Signed distance to the nearest path edge (> 0 on the meadow). */
  pathEdge: (x: number, z: number) => number;
  outer: Vec2[];
  lake?: Vec2[];
  bridges: Vec2[][];
  /** Halls, furniture, errand props, characters, and zones. */
  flat: FlatSpot[];
};

const CELL = 4;
const RINGS = 9;
const SEGMENTS = 28;
// Where the height runs out (at the rim, along a path, around a hall) the mesh drops this far under the terrain, so the
// seam never flickers. From SINK_ABOVE up it follows the height function exactly, which grass and walkers stand on.
const SINK = .025;
const SINK_ABOVE = .06;
// Paths sit in a shallow lane: the meadow rises over this distance from the path edge.
const BANK = [.06, .7] as const;

/** Smooth bump: 1 at the centre, 0 with zero slope at the rim. */
function bump(d: number, r: number): number {
  const t = d / r;
  return t >= 1 ? 0 : (1 - t * t) ** 2;
}
function smoothstep(a: number, b: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function segmentDistance(p: Vec2, a: Vec2, b: Vec2): number {
  const dx = b.x - a.x, dz = b.z - a.z, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(p.x - a.x - t * dx, p.z - a.z - t * dz);
}
function polygonDistance(p: Vec2, polygon: Vec2[]): number {
  let d = Infinity;
  for (let i = 0; i < polygon.length; i++) d = Math.min(d, segmentDistance(p, polygon[i]!, polygon[(i + 1) % polygon.length]!));
  return d;
}
function inside(p: Vec2, polygon: Vec2[]): boolean {
  let hit = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i]!, b = polygon[j]!;
    if ((a.z > p.z) !== (b.z > p.z) && p.x < (b.x - a.x) * (p.z - a.z) / (b.z - a.z) + a.x) hit = !hit;
  }
  return hit;
}

class Hash<T extends Vec2> {
  private readonly cells = new Map<number, T[]>();
  constructor(items: T[], reach: (item: T) => number) {
    for (const item of items) {
      const r = reach(item);
      for (let cx = Math.floor((item.x - r) / CELL); cx <= Math.floor((item.x + r) / CELL); cx++) for (let cz = Math.floor((item.z - r) / CELL); cz <= Math.floor((item.z + r) / CELL); cz++) {
        const key = cx * 4099 + cz, list = this.cells.get(key);
        if (list) list.push(item); else this.cells.set(key, [item]);
      }
    }
  }
  near(x: number, z: number): T[] | undefined { return this.cells.get(Math.floor(x / CELL) * 4099 + Math.floor(z / CELL)); }
}

/**
 * Low mounds that roll the meadow. They are visuals with a height function: walkers, grass, and planted groves are
 * lifted by `heightAt`. Paths, halls, furniture, errand props, and the spots where characters stand are held level, so
 * collision, path finding, and tap targets do not change, and every path runs in a shallow lane between grassy banks.
 * The layout depends only on the map.
 */
export class Relief {
  private readonly mounds: Hash<Mound>;
  private readonly flat: Hash<FlatSpot>;

  constructor(readonly list: Mound[], flat: FlatSpot[], private readonly pathEdge: (x: number, z: number) => number) {
    this.mounds = new Hash(list, m => m.r);
    this.flat = new Hash(flat, f => f.r + f.ramp);
  }

  /** Rolls mounds over the meadow (about a third of the room stays level), clear of water, the coast, and bridges. */
  static plan(site: ReliefSite, seed = 20261211): Relief {
    const random = seeded(seed), mounds: Mound[] = [];
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const p of site.outer) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z); }
    for (let z = minZ; z < maxZ; z += 1.2) for (let x = minX; x < maxX; x += 1.2) {
      const p = { x: x + (random() - .5) * 1, z: z + (random() - .5) * 1 };
      const r = 1 + random() * .9, h = r * (.15 + random() * .08), roll = random();
      if (roll < .3) continue;
      if (!inside(p, site.outer) || polygonDistance(p, site.outer) < r + .3) continue;
      if (site.lake && (inside(p, site.lake) || polygonDistance(p, site.lake) < r + .25)) continue;
      if (site.pathEdge(p.x, p.z) < .35) continue;
      if (site.bridges.some(b => inside(p, b) || polygonDistance(p, b) < r + .4)) continue;
      if (mounds.some(m => Math.hypot(m.x - p.x, m.z - p.z) < (m.r + r) * .55)) continue;
      mounds.push({ x: +p.x.toFixed(3), z: +p.z.toFixed(3), r: +r.toFixed(3), h: +h.toFixed(3) });
    }
    return new Relief(mounds, site.flat, site.pathEdge);
  }

  /** How much of the mound height a point keeps: 0 on paths and flat spots, 1 in the open meadow. */
  private level(x: number, z: number): number {
    let keep = smoothstep(BANK[0], BANK[1], this.pathEdge(x, z));
    if (keep <= 0) return 0;
    for (const f of this.flat.near(x, z) ?? []) keep *= smoothstep(f.r, f.r + f.ramp, Math.hypot(x - f.x, z - f.z));
    return keep;
  }

  /**
   * Where mounds overlap the taller one wins. That is exactly what the depth test shows where their discs cross, so
   * walkers and grass stand on the drawn surface and overlapping discs never fight over the same depth.
   */
  heightAt(x: number, z: number): number {
    const list = this.mounds.near(x, z);
    if (!list) return 0;
    let y = 0;
    for (const m of list) y = Math.max(y, m.h * bump(Math.hypot(x - m.x, z - m.z), m.r));
    return y > 0 ? y * this.level(x, z) : 0;
  }

  private own(m: Mound, x: number, z: number): number {
    const y = m.h * bump(Math.hypot(x - m.x, z - m.z), m.r);
    return y > 0 ? y * this.level(x, z) : 0;
  }

  /**
   * Each mound as a disc of smooth-shaded triangles in world space, coloured like the terrain under it. Drawn with the
   * terrain's own material, the colour patches, zone tints, and shadows run across the seam.
   */
  field(scene: THREE.Scene, material: THREE.Material, color: (x: number, z: number, into: THREE.Color) => THREE.Color): MoundField {
    const c = new THREE.Color(), n = new THREE.Vector3(), e = .05;
    const position: number[] = [], normal: number[] = [], tint: number[] = [];
    // Each disc draws only its own mound: the middle, then ring after ring outward.
    for (const m of this.list) for (let k = 0; k <= RINGS; k++) for (let s = 0; s < (k ? SEGMENTS : 1); s++) {
      const angle = s / SEGMENTS * Math.PI * 2, r = m.r * Math.sqrt(k / RINGS), x = m.x + Math.cos(angle) * r, z = m.z + Math.sin(angle) * r;
      const y = this.own(m, x, z);
      n.set(this.own(m, x - e, z) - this.own(m, x + e, z), 2 * e, this.own(m, x, z - e) - this.own(m, x, z + e)).normalize();
      color(x, z, c);
      position.push(x, y - SINK * Math.max(0, 1 - y / SINK_ABOVE), z); normal.push(n.x, n.y, n.z); tint.push(c.r, c.g, c.b);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(tint, 3));
    return new MoundField(scene, this.list, geometry, material);
  }
}

/** The mounds as one mesh. Their vertices are uploaded once; only the short list of triangles to draw follows the view. */
export class MoundField {
  readonly mesh: THREE.Mesh;
  private readonly spheres: Float32Array;
  private readonly disc: number[] = [];
  private readonly view = new ViewRect();
  private readonly drawn: Int32Array;

  constructor(scene: THREE.Scene, list: Mound[], geometry: THREE.BufferGeometry, material: THREE.Material) {
    this.spheres = Float32Array.from(list.flatMap(m => [m.x, 0, m.z, m.r]));
    this.drawn = new Int32Array(list.length).fill(-1);
    // Counter-clockwise seen from above, so the faces point up.
    const at = (k: number, s: number) => k ? 1 + (k - 1) * SEGMENTS + s % SEGMENTS : 0;
    for (let s = 0; s < SEGMENTS; s++) {
      this.disc.push(0, at(1, s + 1), at(1, s));
      for (let k = 1; k < RINGS; k++) this.disc.push(at(k, s), at(k, s + 1), at(k + 1, s), at(k, s + 1), at(k + 1, s + 1), at(k + 1, s));
    }
    const size = this.disc.length * list.length;
    geometry.setIndex(new THREE.BufferAttribute(geometry.getAttribute("position").count > 65535 ? new Uint32Array(size) : new Uint16Array(size), 1).setUsage(THREE.DynamicDrawUsage));
    geometry.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.name = "meadow-mounds"; this.mesh.frustumCulled = false; this.mesh.receiveShadow = true;
    scene.add(this.mesh);
  }

  update(camera: THREE.OrthographicCamera): void {
    const { geometry } = this.mesh, index = geometry.index!, vertices = 1 + RINGS * SEGMENTS, triangles = this.disc.length;
    this.view.set(camera);
    let n = 0, changed = false;
    for (let i = 0; i < this.drawn.length; i++) {
      if (!this.view.seen(this.spheres, i * 4)) continue;
      if (this.drawn[n] !== i) {
        this.drawn[n] = i;
        for (let k = 0; k < triangles; k++) index.array[n * triangles + k] = i * vertices + this.disc[k]!;
        changed = true;
      }
      n++;
    }
    // Ranges add up until the next draw uploads them, so nothing written in between is lost.
    if (changed) { index.addUpdateRange(0, n * triangles); index.needsUpdate = true; }
    geometry.setDrawRange(0, n * triangles);
    this.mesh.visible = n > 0;
  }
}
