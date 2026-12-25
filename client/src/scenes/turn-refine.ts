import { BufferAttribute, type BufferGeometry } from "three";
import type { Range } from "./turn-rig";

export const MAX_TRIANGLES = 10_000;

// Which edges to halve, in order. The choice is made offline by turn-refine-plan.ts: browsers round differently,
// and vertices in another order would no longer match their baked visibility.
export interface Plan {
  // One entry per triangle on a split edge: triangle << 2 | corner the edge starts from.
  halves: Uint16Array;
  // How many halves each split takes. STRAIGHT marks a crease, which stays straight.
  counts: Uint8Array;
}
export const STRAIGHT = 0x80;

/** A mesh whose edges can be split in place. Every new vertex is lifted onto the curved surface its edge describes. */
export class Facets {
  readonly faces: Uint16Array;
  readonly columns: { name: string; itemSize: number; data: Float64Array }[];
  readonly p: Float64Array;
  readonly n: Float64Array;
  // Both ends of every edge that was halved, in the order of the new vertices.
  readonly joined: Uint16Array;
  readonly sculpted: number;
  count: number;
  triangles: number;

  // Each half adds one triangle and at most one vertex.
  constructor(source: BufferGeometry, halves: number) {
    this.sculpted = this.count = source.getAttribute("position").count;
    this.triangles = source.index!.count / 3;
    this.faces = new Uint16Array(3 * (this.triangles + halves));
    this.faces.set(source.index!.array);
    this.joined = new Uint16Array(2 * halves);
    this.columns = Object.entries(source.attributes).map(([name, { array, itemSize }]) => {
      const data = new Float64Array(itemSize * (this.count + halves));
      data.set(array);
      return { name, itemSize, data };
    });
    this.p = this.columns.find(c => c.name === "position")!.data;
    this.n = this.columns.find(c => c.name === "normal")!.data;
  }

  // Midpoint of the cubic edge of a curved PN triangle, relative to the straight midpoint.
  lift(a: number, b: number): [number, number, number] {
    const { p, n } = this;
    const dx = p[3 * b]! - p[3 * a]!, dy = p[3 * b + 1]! - p[3 * a + 1]!, dz = p[3 * b + 2]! - p[3 * a + 2]!;
    const nx = n[3 * a]!, ny = n[3 * a + 1]!, nz = n[3 * a + 2]!, mx = n[3 * b]!, my = n[3 * b + 1]!, mz = n[3 * b + 2]!;
    const along = dx * nx + dy * ny + dz * nz, back = -(dx * mx + dy * my + dz * mz);
    const x = -(along * nx + back * mx) / 8, y = -(along * ny + back * my) / 8, z = -(along * nz + back * mz) / 8;
    const limit = .16 * Math.sqrt(dx * dx + dy * dy + dz * dz), size = Math.sqrt(x * x + y * y + z * z);
    const scale = size > limit ? limit / size : 1;
    return [x * scale, y * scale, z * scale];
  }

  /** Halves one edge in all the triangles that share it, so no gap opens. Doubled vertices each get their own midpoint. */
  split(halves: Uint16Array | number[], from: number, to: number, straight: boolean): void {
    const { faces, joined, sculpted } = this, first = this.count;
    let lift: [number, number, number] = [0, 0, 0];
    for (let h = from; h < to; h++) {
      const face = halves[h]! >> 2, k = halves[h]! & 3;
      const a = faces[3 * face + k]!, b = faces[3 * face + (k + 1) % 3]!, tip = faces[3 * face + (k + 2) % 3]!;
      if (h === from && !straight) lift = this.lift(a, b);
      let middle = first;
      while (middle < this.count) {
        const c = joined[2 * (middle - sculpted)], d = joined[2 * (middle - sculpted) + 1];
        if ((c === a && d === b) || (c === b && d === a)) break;
        middle++;
      }
      if (middle === this.count) this.halve(a, b, lift, straight);
      const fresh = 3 * this.triangles++;
      faces[3 * face] = a; faces[3 * face + 1] = middle; faces[3 * face + 2] = tip;
      faces[fresh] = middle; faces[fresh + 1] = b; faces[fresh + 2] = tip;
    }
  }

  private halve(a: number, b: number, lift: [number, number, number], straight: boolean): void {
    const { p, n } = this, fresh = this.count++, at = 3 * fresh;
    this.joined[2 * (fresh - this.sculpted)] = a;
    this.joined[2 * (fresh - this.sculpted) + 1] = b;
    for (const { data, itemSize } of this.columns) {
      for (let k = 0; k < itemSize; k++) data[itemSize * fresh + k] = (data[itemSize * a + k]! + data[itemSize * b + k]!) / 2;
    }
    // A planted sole stays on the floor.
    const floor = Math.min(p[3 * a + 1]!, p[3 * b + 1]!) < 1e-6;
    p[at]! += lift[0]; p[at + 1]! += floor ? Math.max(0, lift[1]) : lift[1]; p[at + 2]! += lift[2];
    // Quadratic normal, which also follows an edge through an inflection.
    let across = 0, length = 0;
    for (let k = 0; k < 3; k++) {
      const step = p[3 * b + k]! - p[3 * a + k]!;
      across += step * (n[3 * a + k]! + n[3 * b + k]!);
      length += step * step;
    }
    const v = straight ? 0 : 2 * across / length;
    let size = 0;
    for (let k = 0; k < 3; k++) {
      n[at + k] = n[3 * a + k]! + n[3 * b + k]! - v * (p[3 * b + k]! - p[3 * a + k]!);
      size += n[at + k]! ** 2;
    }
    size = Math.sqrt(size) || 1;
    for (let k = 0; k < 3; k++) n[at + k]! /= size;
  }
}

/** Replays a plan on a sculpt. Animated limbs address contiguous vertices, so `ranges` moves along with the new ones. */
export function refine(source: BufferGeometry, ranges: Range[], { halves, counts }: Plan): BufferGeometry {
  const facets = new Facets(source, halves.length);
  let from = 0;
  for (const packed of counts) {
    const to = from + (packed & ~STRAIGHT);
    facets.split(halves, from, to, packed >= STRAIGHT);
    from = to;
  }
  const { count, faces, columns, joined, sculpted } = facets;
  // Group 0 is the body. A vertex between a limb and the body follows the limb.
  const group = new Uint8Array(count), sizes = new Uint32Array(ranges.length + 1);
  ranges.forEach(({ start, end }, i) => {
    if (group.subarray(start, end).some(Boolean)) throw new Error("Limb ranges overlap");
    group.fill(i + 1, start, end);
  });
  for (let i = sculpted; i < count; i++) {
    group[i] = Math.max(group[joined[2 * (i - sculpted)]!]!, group[joined[2 * (i - sculpted) + 1]!]!);
  }
  for (const id of group) sizes[id]!++;
  const next = sizes.map((_, i) => sizes.subarray(0, i).reduce((sum, size) => sum + size, 0));
  ranges.forEach((range, i) => { range.start = next[i + 1]!; range.end = range.start + sizes[i + 1]!; });
  const place = new Uint16Array(count);
  for (let i = 0; i < count; i++) place[i] = next[group[i]!]!++;

  for (const { name, itemSize, data } of columns) {
    const out = new Float32Array(itemSize * count);
    for (let i = 0; i < count; i++) {
      const to = itemSize * place[i]!, at = itemSize * i;
      for (let k = 0; k < itemSize; k++) out[to + k] = data[at + k]!;
    }
    source.setAttribute(name, new BufferAttribute(out, itemSize));
  }
  for (let i = 0; i < faces.length; i++) faces[i] = place[faces[i]!]!;
  return source.setIndex(new BufferAttribute(faces, 1));
}
