import * as THREE from "three";
import type { Vec2 } from "../core/world/types";

export type PathSpec = { width: number; points: Vec2[] };

/**
 * What stands around the paths. With it the field also runs a path that stops just short of a hall door on into a worn
 * landing at that door, and thins out a path that ends in open moss instead of capping it round.
 * It only paints the ground and keeps grass off; walking, collision, and route finding never read it.
 */
export type PathSite = {
  /** Placed props; a hall listed in FRONTS gets a landing when a path reaches its door, gates in TERMINALS may end a path. */
  props?: { asset: string; x: number; z: number; rot?: number; scale?: number }[];
  /** Spots where someone stands: a path ending there keeps its round end. */
  spots?: Vec2[];
  /** Bridge deck outlines: a path landing on one keeps its round end. */
  decks?: Vec2[][];
};

/** Maximum normalized distance stored in the path field texture (5 divides 255 evenly at 51 per unit). */
export const PATH_FIELD_RANGE = 5;

/** A hall's door in its own frame: +z is the front, where the generator puts the door (Blender -Y). */
type Front = { depth: number; half: number; offset?: number };

// `depth` is half the hall's depth from ASSET_SPECS dims in build_environment.py (the GLB is fitted to it), so the front
// face sits there whatever the model looks like. `half` is half the straight part of the landing along that face.
const FRONTS: Record<string, Front> = {
  "entrance-house": { depth: .60, half: .14 },
  "plaza-hall": { depth: .75, half: .20 },
  bakery: { depth: .70, half: .16 },
  library: { depth: .75, half: .20 },
  smithy: { depth: .70, half: .34, offset: .10 },
  "lake-pavilion": { depth: .70, half: .24 },
};
/** Structures a path may lead into and stop at. */
const TERMINALS = new Set(["memory-gate", "festival-stage", "well"]);

/**
 * How far a landing reaches out from the plinth face; its spine sits under the plinth lip. Only a door a path runs into
 * gets one: a pale pad before a door with no path read as a patch of light, and the hall's own steps already meet the moss.
 */
const LANDING_REACH = .42, LANDING_INSET = .06;
/** A dead end this close to a door runs on into its landing. */
const DOOR_REACH = 1.6;
/** A dead end this close to someone's spot, a bridge deck, or a gate keeps its round end. */
const ANCHOR_REACH = .9;
/** Any other dead end narrows over up to this length, down to this share of its width, so it fades into the moss. */
const TAPER = 1.2, TAPER_TIP = .28;

/** `tipA`/`tipB`: length over which the half-width narrows toward that end (0 = full width to the end). */
type Segment = { ax: number; az: number; bx: number; bz: number; hw: number; tipA?: number; tipB?: number };
type Triangle = { a: Vec2; b: Vec2; c: Vec2; hw: number };
type DeadEnd = { at: Vec2; segment: number };

function distPointToSegment(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const vx = bx - ax, vz = bz - az, lenSq = vx * vx + vz * vz;
  if (lenSq < 1e-12) return Math.hypot(px - ax, pz - az);
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / lenSq));
  return Math.hypot(px - (ax + t * vx), pz - (az + t * vz));
}

function distPointToTriangle(px: number, pz: number, a: Vec2, b: Vec2, c: Vec2): number {
  const d1 = (px - b.x) * (a.z - b.z) - (a.x - b.x) * (pz - b.z);
  const d2 = (px - c.x) * (b.z - c.z) - (b.x - c.x) * (pz - c.z);
  const d3 = (px - a.x) * (c.z - a.z) - (c.x - a.x) * (pz - a.z);
  if (!((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0))) return 0;
  return Math.min(
    distPointToSegment(px, pz, a.x, a.z, b.x, b.z),
    distPointToSegment(px, pz, b.x, b.z, c.x, c.z),
    distPointToSegment(px, pz, c.x, c.z, a.x, a.z),
  );
}

const smooth01 = (t: number) => { const c = Math.max(0, Math.min(1, t)); return c * c * (3 - 2 * c); };
const taperScale = (fromEnd: number, length: number) => TAPER_TIP + (1 - TAPER_TIP) * smooth01(fromEnd / length);

function distPointToPolygon(px: number, pz: number, polygon: Vec2[]): number {
  let inside = false, best = Infinity;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i]!, b = polygon[j]!;
    if ((a.z > pz) !== (b.z > pz) && px < (b.x - a.x) * (pz - a.z) / (b.z - a.z) + a.x) inside = !inside;
    best = Math.min(best, distPointToSegment(px, pz, a.x, a.z, b.x, b.z));
  }
  return inside ? 0 : best;
}

type Door = { at: Vec2; fx: number; fz: number; landing: Segment };

/** Each hall's door in world space, and the landing spine along its front face, tucked just under the plinth lip. */
function doorsOf(site: PathSite): Door[] {
  return (site.props ?? []).flatMap(prop => {
    const front = FRONTS[prop.asset];
    if (!front) return [];
    const k = prop.scale ?? 1, rot = prop.rot ?? 0, c = Math.cos(rot), s = Math.sin(rot);
    // Object3D.rotation.y = rot maps local (x, z) to (x c + z s, -x s + z c).
    const world = (lx: number, lz: number): Vec2 => ({ x: prop.x + (lx * c + lz * s) * k, z: prop.z + (-lx * s + lz * c) * k });
    const spine = front.depth - LANDING_INSET, mid = front.offset ?? 0;
    const a = world(mid - front.half, spine), b = world(mid + front.half, spine);
    return [{ at: world(mid, spine), fx: s, fz: c, landing: { ax: a.x, az: a.z, bx: b.x, bz: b.z, hw: LANDING_REACH * k } }];
  });
}

/** Extracts path segments and 3-cycle junction triangles (matching build_terrain.py) so junctions fill cleanly. */
function extractPrimitives(paths: PathSpec[]): { segments: Segment[]; triangles: Triangle[]; ends: DeadEnd[]; defaultHalfWidth: number } {
  const coords = new Map<string, Vec2>();
  const adj = new Map<string, Set<string>>();
  const edgeHalfWidth = new Map<string, number>();
  const edgeSegment = new Map<string, number>();
  const segments: Segment[] = [];
  let defaultHalfWidth = 0.45;

  const nodeKey = (x: number, z: number) => {
    const key = `${x.toFixed(3)},${z.toFixed(3)}`;
    if (!coords.has(key)) coords.set(key, { x, z });
    return key;
  };

  for (const path of paths) {
    const hw = Math.max(0.05, (path.width || 0.9) * 0.5);
    defaultHalfWidth = hw;
    const pts = path.points ?? [];
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i]!, p1 = pts[i + 1]!;
      const ka = nodeKey(p0.x, p0.z), kb = nodeKey(p1.x, p1.z);
      if (ka === kb) continue;
      if (!adj.has(ka)) adj.set(ka, new Set());
      if (!adj.has(kb)) adj.set(kb, new Set());
      adj.get(ka)!.add(kb); adj.get(kb)!.add(ka);
      const ek = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
      edgeHalfWidth.set(ek, Math.max(edgeHalfWidth.get(ek) ?? 0, hw));
      if (!edgeSegment.has(ek)) edgeSegment.set(ek, segments.length);
      segments.push({ ax: p0.x, az: p0.z, bx: p1.x, bz: p1.z, hw });
    }
  }

  const ends: DeadEnd[] = [];
  for (const [key, links] of adj) {
    if (links.size !== 1) continue;
    const other = [...links][0]!, ek = key < other ? `${key}|${other}` : `${other}|${key}`;
    ends.push({ at: coords.get(key)!, segment: edgeSegment.get(ek)! });
  }

  const triangles: Triangle[] = [];
  const nodes = [...adj.keys()].sort();
  for (const u of nodes) {
    const nu = adj.get(u)!;
    for (const v of [...nu].sort()) {
      if (v <= u) continue;
      for (const w of [...adj.get(v)!].sort()) {
        if (w <= v || !nu.has(w)) continue;
        const ek = u < v ? `${u}|${v}` : `${v}|${u}`;
        triangles.push({ a: coords.get(u)!, b: coords.get(v)!, c: coords.get(w)!, hw: edgeHalfWidth.get(ek) ?? defaultHalfWidth });
      }
    }
  }

  return { segments, triangles, ends, defaultHalfWidth };
}

/**
 * Dresses the dead ends: one near a hall door runs on into a landing at that door, one at a spot, bridge, or gate stays as
 * it is, and any other thins out. Mutates and extends `segments`.
 */
function dressSite(segments: Segment[], ends: DeadEnd[], site: PathSite): void {
  const doors = doorsOf(site);
  const fed = new Set<Door>();
  const gates = (site.props ?? []).filter(prop => TERMINALS.has(prop.asset));
  const anchored = (p: Vec2) =>
    (site.spots ?? []).some(s => Math.hypot(s.x - p.x, s.z - p.z) < ANCHOR_REACH) ||
    gates.some(g => Math.hypot(g.x - p.x, g.z - p.z) < ANCHOR_REACH) ||
    (site.decks ?? []).some(deck => deck.length > 2 && distPointToPolygon(p.x, p.z, deck) < ANCHOR_REACH);

  for (const end of ends) {
    const s = segments[end.segment]!;
    let best: Door | undefined, bestD = DOOR_REACH;
    for (const door of doors) {
      const dx = end.at.x - door.at.x, dz = end.at.z - door.at.z, d = Math.hypot(dx, dz);
      // Only a door the end is in front of; a path passing behind a hall must not cut through it.
      if (d < bestD && dx * door.fx + dz * door.fz > -.2) { best = door; bestD = d; }
    }
    if (best) {
      segments.push({ ax: end.at.x, az: end.at.z, bx: best.at.x, bz: best.at.z, hw: s.hw });
      fed.add(best);
      continue;
    }
    if (anchored(end.at)) continue;
    const length = Math.hypot(s.bx - s.ax, s.bz - s.az);
    const tip = Math.min(TAPER, length * .85);
    if (Math.hypot(s.bx - end.at.x, s.bz - end.at.z) < 1e-6) s.tipB = tip; else s.tipA = tip;
  }
  for (const door of fed) segments.push(door.landing);
}

/**
 * Runtime-rasterised distance field for village paths over the island bounding box.
 * R channel stores clamped distance to the nearest path centreline normalised by half-width
 * (0 at centre, 1 at path edge, >1 outside up to PATH_FIELD_RANGE).
 */
export class PathField {
  readonly bounds: { minX: number; minZ: number; maxX: number; maxZ: number };
  readonly cols: number;
  readonly rows: number;
  readonly data: Uint8Array;
  readonly texture: THREE.DataTexture;
  private readonly edge: Float32Array;

  constructor(paths: PathSpec[], outer: Vec2[], readonly texel = 0.08, site?: PathSite) {
    let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
    for (const p of outer) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
    }
    if (!Number.isFinite(minX)) { minX = minZ = -1; maxX = maxZ = 1; }
    this.cols = Math.max(1, Math.ceil((maxX - minX) / texel));
    this.rows = Math.max(1, Math.ceil((maxZ - minZ) / texel));
    this.bounds = { minX, minZ, maxX: minX + this.cols * texel, maxZ: minZ + this.rows * texel };

    const { segments, triangles, ends, defaultHalfWidth } = extractPrimitives(paths);
    if (site) dressSite(segments, ends, site);
    const total = this.cols * this.rows;
    const norm = new Float32Array(total).fill(PATH_FIELD_RANGE);
    this.edge = new Float32Array(total).fill(PATH_FIELD_RANGE * defaultHalfWidth);

    // `sample` writes the distance to the shape and the half-width that applies there (narrower toward a thinning end).
    const probe = { d: 0, hw: 0 };
    const stampBox = (x0: number, x1: number, z0: number, z1: number, hw: number, sample: (x: number, z: number) => void) => {
      const pad = PATH_FIELD_RANGE * hw + texel;
      const ix0 = Math.max(0, Math.floor((x0 - pad - minX) / texel));
      const ix1 = Math.min(this.cols - 1, Math.floor((x1 + pad - minX) / texel));
      const iz0 = Math.max(0, Math.floor((z0 - pad - minZ) / texel));
      const iz1 = Math.min(this.rows - 1, Math.floor((z1 + pad - minZ) / texel));
      for (let iz = iz0; iz <= iz1; iz++) {
        const z = minZ + (iz + 0.5) * texel;
        const rowOffset = iz * this.cols;
        for (let ix = ix0; ix <= ix1; ix++) {
          const x = minX + (ix + 0.5) * texel;
          sample(x, z);
          const nd = probe.d / probe.hw, ed = probe.d - probe.hw, idx = rowOffset + ix;
          if (nd < norm[idx]!) norm[idx] = nd;
          if (ed < this.edge[idx]!) this.edge[idx] = ed;
        }
      }
    };

    for (const s of segments) {
      const vx = s.bx - s.ax, vz = s.bz - s.az, lenSq = vx * vx + vz * vz, len = Math.sqrt(lenSq);
      stampBox(Math.min(s.ax, s.bx), Math.max(s.ax, s.bx), Math.min(s.az, s.bz), Math.max(s.az, s.bz), s.hw, (x, z) => {
        const t = lenSq < 1e-12 ? 0 : Math.max(0, Math.min(1, ((x - s.ax) * vx + (z - s.az) * vz) / lenSq));
        probe.d = Math.hypot(x - (s.ax + t * vx), z - (s.az + t * vz));
        let k = 1;
        if (s.tipA) k = Math.min(k, taperScale(t * len, s.tipA));
        if (s.tipB) k = Math.min(k, taperScale((1 - t) * len, s.tipB));
        probe.hw = s.hw * k;
      });
    }
    for (const t of triangles) {
      stampBox(Math.min(t.a.x, t.b.x, t.c.x), Math.max(t.a.x, t.b.x, t.c.x), Math.min(t.a.z, t.b.z, t.c.z), Math.max(t.a.z, t.b.z, t.c.z), t.hw, (x, z) => {
        probe.d = distPointToTriangle(x, z, t.a, t.b, t.c);
        probe.hw = t.hw;
      });
    }

    this.data = new Uint8Array(total);
    for (let i = 0; i < total; i++) {
      // Ease inward corners where two verges meet. Straight banks have zero curvature.
      const d = norm[i]!, x = i % this.cols, r = 3, row = r * this.cols;
      const bend = d > .5 && d < 2 && x >= r && x < this.cols - r && i >= row && i < total - row
        ? Math.min(0, (norm[i - r]! + norm[i + r]! + norm[i - row]! + norm[i + row]!) * .25 - d) : 0;
      this.data[i] = Math.round(Math.max(0, d + bend) * 255 / PATH_FIELD_RANGE);
    }

    const texture = new THREE.DataTexture(this.data, this.cols, this.rows, THREE.RedFormat, THREE.UnsignedByteType);
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.unpackAlignment = 1;
    texture.generateMipmaps = false;
    texture.needsUpdate = true;
    this.texture = texture;
  }

  private sampleBilinear(source: ArrayLike<number>, x: number, z: number): number {
    const fx = Math.max(0, Math.min(this.cols - 1, (x - this.bounds.minX) / this.texel - 0.5));
    const fz = Math.max(0, Math.min(this.rows - 1, (z - this.bounds.minZ) / this.texel - 0.5));
    const x0 = Math.floor(fx), x1 = Math.min(this.cols - 1, x0 + 1);
    const z0 = Math.floor(fz), z1 = Math.min(this.rows - 1, z0 + 1);
    const tx = fx - x0, tz = fz - z0;
    const c00 = source[z0 * this.cols + x0]!, c10 = source[z0 * this.cols + x1]!;
    const c01 = source[z1 * this.cols + x0]!, c11 = source[z1 * this.cols + x1]!;
    return (c00 * (1 - tx) + c10 * tx) * (1 - tz) + (c01 * (1 - tx) + c11 * tx) * tz;
  }

  /** Normalised distance to nearest path centreline (0 at centre, 1 at edge, >1 outside up to PATH_FIELD_RANGE). */
  normDistance(x: number, z: number): number {
    return this.sampleBilinear(this.data, x, z) * (PATH_FIELD_RANGE / 255);
  }

  /** Signed world-unit distance to nearest path edge (<= 0 inside path, > 0 outside). */
  edgeDistance(x: number, z: number): number {
    return this.sampleBilinear(this.edge, x, z);
  }
}
