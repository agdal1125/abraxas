// Offline only. scripts/bake-figure-visibility.mjs stores the result next to the visibility of the same vertices.
import type { BufferGeometry } from "three";
import { Facets, MAX_TRIANGLES, STRAIGHT, type Plan } from "./turn-refine";
import type { Range } from "./turn-rig";

// Edges that bend by less than this (in world units) already read as a curve at portrait size.
const FLAT = 2e-5;

/**
 * Spends the triangles a sculpt leaves under the limit where its silhouette bends most. Each step halves the edge that
 * strays furthest from its curved surface. Sculpted vertices never move. An edge is split on both sides at once,
 * including along seams where vertices are doubled for a crease or a change of paint.
 */
export function plan(source: BufferGeometry, parts: Range[]): Plan {
  const facets = new Facets(source, MAX_TRIANGLES), { p, n, faces } = facets;
  // Doubled vertices share an identity within one part, never across parts that merely touch.
  const weld: number[] = [];
  for (const { start, end } of parts) {
    const seen = new Map<string, number>();
    for (let i = start; i < end; i++) {
      const key = [0, 1, 2].map(k => Math.round(p[3 * i + k]! * 2e5)).join();
      if (!seen.has(key)) seen.set(key, i);
      weld[i] = seen.get(key)!;
    }
  }
  const edges = new Map<number, number[]>();
  const id = (a: number, b: number) => Math.min(weld[a]!, weld[b]!) * 0x10000 + Math.max(weld[a]!, weld[b]!);
  const link = (key: number, face: number) => {
    const list = edges.get(key);
    if (list) list.push(face); else edges.set(key, [face]);
  };
  for (let i = 0; i < 3 * facets.triangles; i++) {
    const a = faces[i]!, b = faces[i % 3 === 2 ? i - 2 : i + 1]!;
    if (weld[a] !== weld[b]) link(id(a, b), Math.floor(i / 3));
  }
  const corner = (key: number, face: number) => [0, 1, 2].find(k => {
    const a = faces[3 * face + k]!, b = faces[3 * face + (k + 1) % 3]!;
    return weld[a] !== weld[b] && id(a, b) === key;
  })!;
  const ends = (key: number) => edges.get(key)!.map(face => {
    const k = corner(key, face), a = faces[3 * face + k]!, b = faces[3 * face + (k + 1) % 3]!;
    return weld[a]! < weld[b]! ? [a, b] as const : [b, a] as const;
  });
  const dot = (a: number, b: number) => n[3 * a]! * n[3 * b]! + n[3 * a + 1]! * n[3 * b + 1]! + n[3 * a + 2]! * n[3 * b + 2]!;
  const straight = (key: number) => {
    const sides = ends(key), [a, b] = sides[0]!;
    return dot(a, b) < -.1 || sides.some(([c, d]) => dot(a, c) < .985 || dot(b, d) < .985);
  };

  // The cost of an edge never changes while it exists, so an entry is stale only once its edge is gone.
  const heap: [cost: number, key: number][] = [];
  const push = (key: number) => {
    const list = edges.get(key)!;
    // An open border meets another part's border, so it keeps the vertices both were sculpted with.
    if (new Set(list).size < 2 || new Set(list).size < list.length || straight(key)) return;
    const [a, b] = ends(key)[0]!;
    // The soles and undersides are seen least from the village camera.
    const cost = Math.hypot(...facets.lift(a, b)) * (n[3 * a + 1]! < -.6 ? .4 : 1);
    if (cost < FLAT) return;
    let i = heap.push([cost, key]) - 1;
    for (let up = (i - 1) >> 1; i && heap[up]![0] < heap[i]![0]; i = up, up = (i - 1) >> 1) {
      [heap[i], heap[up]] = [heap[up]!, heap[i]!];
    }
  };
  const pop = () => {
    const top = heap[0]!, last = heap.pop()!;
    if (!heap.length) return top[1];
    heap[0] = last;
    for (let i = 0; ;) {
      let next = 2 * i + 1;
      if (next >= heap.length) break;
      if (next + 1 < heap.length && heap[next + 1]![0] > heap[next]![0]) next++;
      if (heap[next]![0] <= heap[i]![0]) break;
      [heap[i], heap[next]] = [heap[next]!, heap[i]!];
      i = next;
    }
    return top[1];
  };

  const halves: number[] = [], counts: number[] = [];
  for (const key of edges.keys()) push(key);
  while (heap.length) {
    const key = pop(), list = edges.get(key);
    if (!list) continue;
    if (facets.triangles + list.length > MAX_TRIANGLES) break;
    const first = facets.count, from = halves.length, fresh = facets.triangles, bent = !straight(key);
    const corners = list.map(face => {
      const k = corner(key, face);
      return { face, k, b: faces[3 * face + (k + 1) % 3]!, tip: faces[3 * face + (k + 2) % 3]! };
    });
    for (const { face, k } of corners) halves.push(face << 2 | k);
    counts.push(list.length | (bent ? 0 : STRAIGHT));
    facets.split(halves, from, halves.length, !bent);
    for (let i = first; i < facets.count; i++) weld[i] = first;
    edges.delete(key);
    const touched = new Set<number>();
    corners.forEach(({ face, b, tip }, i) => {
      const other = edges.get(id(b, tip));
      if (other) other[other.indexOf(face)] = fresh + i;
      const a = faces[3 * face]!, middle = faces[3 * face + 1]!;
      for (const [end, users] of [[a, [face]], [b, [fresh + i]], [tip, [face, fresh + i]]] as const) {
        for (const user of users) link(id(end, middle), user);
        touched.add(id(end, middle));
      }
    });
    for (const edge of touched) push(edge);
  }
  return { halves: Uint16Array.from(halves), counts: Uint8Array.from(counts) };
}
