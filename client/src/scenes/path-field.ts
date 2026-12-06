import * as THREE from "three";
import type { Vec2 } from "../core/world/types";

export type PathSpec = { width: number; points: Vec2[] };

/** Maximum normalized distance stored in the path field texture (5 divides 255 evenly at 51 per unit). */
export const PATH_FIELD_RANGE = 5;

type Segment = { ax: number; az: number; bx: number; bz: number; hw: number };
type Triangle = { a: Vec2; b: Vec2; c: Vec2; hw: number };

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

/** Extracts path segments and 3-cycle junction triangles (matching build_terrain.py) so junctions fill cleanly. */
function extractPrimitives(paths: PathSpec[]): { segments: Segment[]; triangles: Triangle[]; defaultHalfWidth: number } {
  const coords = new Map<string, Vec2>();
  const adj = new Map<string, Set<string>>();
  const edgeHalfWidth = new Map<string, number>();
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
      segments.push({ ax: p0.x, az: p0.z, bx: p1.x, bz: p1.z, hw });
    }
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

  return { segments, triangles, defaultHalfWidth };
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

  constructor(paths: PathSpec[], outer: Vec2[], readonly texel = 0.08) {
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

    const { segments, triangles, defaultHalfWidth } = extractPrimitives(paths);
    const total = this.cols * this.rows;
    const norm = new Float32Array(total).fill(PATH_FIELD_RANGE);
    this.edge = new Float32Array(total).fill(PATH_FIELD_RANGE * defaultHalfWidth);

    const stampBox = (x0: number, x1: number, z0: number, z1: number, hw: number, distFn: (x: number, z: number) => number) => {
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
          const d = distFn(x, z), nd = d / hw, ed = d - hw, idx = rowOffset + ix;
          if (nd < norm[idx]!) norm[idx] = nd;
          if (ed < this.edge[idx]!) this.edge[idx] = ed;
        }
      }
    };

    for (const s of segments) {
      stampBox(Math.min(s.ax, s.bx), Math.max(s.ax, s.bx), Math.min(s.az, s.bz), Math.max(s.az, s.bz), s.hw,
        (x, z) => distPointToSegment(x, z, s.ax, s.az, s.bx, s.bz));
    }
    for (const t of triangles) {
      stampBox(Math.min(t.a.x, t.b.x, t.c.x), Math.max(t.a.x, t.b.x, t.c.x), Math.min(t.a.z, t.b.z, t.c.z), Math.max(t.a.z, t.b.z, t.c.z), t.hw,
        (x, z) => distPointToTriangle(x, z, t.a, t.b, t.c));
    }

    this.data = new Uint8Array(total);
    for (let i = 0; i < total; i++) {
      this.data[i] = Math.round(Math.min(1, Math.max(0, norm[i]! / PATH_FIELD_RANGE)) * 255);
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
