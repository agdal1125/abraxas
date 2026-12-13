import type { Bounds, Collider, Vec2 } from './types';

const EPS = 1e-9;
const add = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x + b.x, z: a.z + b.z });
const sub = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x - b.x, z: a.z - b.z });
const mul = (a: Vec2, n: number): Vec2 => ({ x: a.x * n, z: a.z * n });
const dot = (a: Vec2, b: Vec2): number => a.x * b.x + a.z * b.z;
const cross = (a: Vec2, b: Vec2): number => a.x * b.z - a.z * b.x;
const length = (a: Vec2): number => Math.hypot(a.x, a.z);
type Segment = { a: Vec2; b: Vec2 };
type Hit = { t: number; normal: Vec2 };

function inside(p: Vec2, polygon: Vec2[]): boolean {
  let result = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i]!, b = polygon[j]!;
    if ((a.z > p.z) !== (b.z > p.z) && p.x < (b.x - a.x) * (p.z - a.z) / (b.z - a.z) + a.x) result = !result;
  }
  return result;
}

function allowed(p: Vec2, bounds: Bounds): boolean {
  return inside(p, bounds.outer) && (!bounds.holes.some(hole => inside(p, hole)) || bounds.bridges.some(bridge => inside(p, bridge.points)));
}

function segments(polygon: Vec2[]): Segment[] {
  return polygon.map((a, i) => ({ a, b: polygon[(i + 1) % polygon.length]! })).filter(s => length(sub(s.b, s.a)) > EPS);
}

// Bounds and colliders are never mutated after they are created, so their derived edge lists are computed once.
// boundaries() is quadratic in the number of edges and used to run again on every movement step.
const boundaryCache = new WeakMap<Bounds, Segment[]>();
const boxCache = new WeakMap<object, Segment[]>();

function boundaries(bounds: Bounds): Segment[] {
  let result = boundaryCache.get(bounds);
  if (!result) boundaryCache.set(bounds, result = computeBoundaries(bounds));
  return result;
}

function computeBoundaries(bounds: Bounds): Segment[] {
  const all = [bounds.outer, ...bounds.holes, ...bounds.bridges.map(b => b.points)].flatMap(segments);
  const result: Segment[] = [];
  for (const edge of all) {
    const d = sub(edge.b, edge.a), dd = dot(d, d), cuts = [0, 1];
    for (const other of all) {
      const e = sub(other.b, other.a), offset = sub(other.a, edge.a), denominator = cross(d, e);
      if (Math.abs(denominator) > EPS) {
        const t = cross(offset, e) / denominator, u = cross(offset, d) / denominator;
        if (t > EPS && t < 1 - EPS && u >= -EPS && u <= 1 + EPS) cuts.push(t);
      } else if (Math.abs(cross(offset, d)) < EPS) {
        for (const p of [other.a, other.b]) {
          const t = dot(sub(p, edge.a), d) / dd;
          if (t > EPS && t < 1 - EPS) cuts.push(t);
        }
      }
    }
    cuts.sort((a, b) => a - b);
    for (let i = 1; i < cuts.length; i++) {
      if (cuts[i]! - cuts[i - 1]! < EPS) continue;
      const a = add(edge.a, mul(d, cuts[i - 1]!)), b = add(edge.a, mul(d, cuts[i]!));
      const midpoint = mul(add(a, b), 0.5), normal = mul({ x: -d.z, z: d.x }, 1e-7 / Math.sqrt(dd));
      if (allowed(add(midpoint, normal), bounds) !== allowed(sub(midpoint, normal), bounds)) result.push({ a, b });
    }
  }
  return result;
}

function circleHit(p: Vec2, v: Vec2, center: Vec2, radius: number): Hit | null {
  const offset = sub(p, center), a = dot(v, v), b = dot(offset, v), c = dot(offset, offset) - radius * radius;
  if (a < EPS || b >= 0) return null;
  const discriminant = b * b - a * c;
  if (discriminant < 0) return null;
  const t = (-b - Math.sqrt(discriminant)) / a;
  if (t < -EPS || t > 1 + EPS) return null;
  const n = add(offset, mul(v, Math.max(0, t))), size = length(n);
  return size > EPS ? { t: Math.max(0, t), normal: mul(n, 1 / size) } : null;
}

function segmentHit(p: Vec2, v: Vec2, edge: Segment, radius: number): Hit | null {
  const d = sub(edge.b, edge.a), len = length(d), tangent = mul(d, 1 / len), normal = { x: -tangent.z, z: tangent.x };
  const hits: Hit[] = [];
  for (const end of [edge.a, edge.b]) {
    const hit = circleHit(p, v, end, radius);
    if (hit) hits.push(hit);
  }
  for (const sign of [-1, 1]) {
    const n = mul(normal, sign), speed = dot(v, n);
    if (speed >= -EPS) continue;
    const t = (radius - dot(sub(p, edge.a), n)) / speed;
    const along = dot(sub(add(p, mul(v, t)), edge.a), tangent);
    if (t >= -EPS && t <= 1 + EPS && along >= 0 && along <= len) hits.push({ t: Math.max(0, t), normal: n });
  }
  return hits.sort((a, b) => a.t - b.t)[0] ?? null;
}

function boxEdges(box: Extract<Collider, { type: 'box' }>): Segment[] {
  let edges = boxCache.get(box);
  if (!edges) boxCache.set(box, edges = computeBoxEdges(box));
  return edges;
}

function computeBoxEdges(box: Extract<Collider, { type: 'box' }>): Segment[] {
  const c = Math.cos(box.rot), s = Math.sin(box.rot);
  const points: [number, number][] = [[-box.halfX, -box.halfZ], [box.halfX, -box.halfZ], [box.halfX, box.halfZ], [-box.halfX, box.halfZ]];
  return segments(points.map(([x, z]) => ({ x: box.x + c * x + s * z, z: box.z - s * x + c * z })));
}

function distanceToSegment(p: Vec2, edge: Segment): number {
  // Same arithmetic as the vector helpers, written out so the per-step safety checks do not allocate.
  const dx = edge.b.x - edge.a.x, dz = edge.b.z - edge.a.z;
  const t = Math.max(0, Math.min(1, ((p.x - edge.a.x) * dx + (p.z - edge.a.z) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(p.x - (edge.a.x + dx * t), p.z - (edge.a.z + dz * t));
}

type Circle = Extract<Collider, { type: 'circle' }>;
type Obstacles = { edges: Segment[]; boxes: Segment[][]; solid: Segment[]; circles: Circle[]; allowed?: boolean };
type Field = { bounds: Bounds; count: number; all: Obstacles; cells: Map<string, Obstacles> };
// The village appends immutable shapes or replaces its array when a resident moves.
const fields = new WeakMap<Collider[], Field>();
const CELL = 1.5, PADDING = .625;

function obstacles(edges: Segment[], boxes: Segment[][], circles: Circle[]): Obstacles {
  return { edges, boxes, circles, solid: edges.concat(boxes.flat()) };
}

// A diagonal on the 25 cm grid plus the walker's radius fits inside the padding.
// The same candidates cover every substep of a slide. Projection never adds
// distance. Longer queries fall back to the complete set, in the original order.
function nearby(pos: Vec2, reach: number, colliders: Collider[], bounds: Bounds): Obstacles {
  let field = fields.get(colliders);
  if (!field || field.bounds !== bounds || field.count !== colliders.length) {
    const boxes = colliders.filter((c): c is Extract<Collider, { type: 'box' }> => c.type === 'box').map(boxEdges);
    const circles = colliders.filter((c): c is Circle => c.type === 'circle');
    field = { bounds, count: colliders.length, all: obstacles(boundaries(bounds), boxes, circles), cells: new Map() };
    fields.set(colliders, field);
  }
  const all = field.all;
  if (reach + 1e-6 >= PADDING) return all;
  const x = Math.floor(pos.x / CELL), z = Math.floor(pos.z / CELL), key = x + ',' + z;
  const cached = field.cells.get(key);
  if (cached) return cached;
  const left = x * CELL - PADDING, right = (x + 1) * CELL + PADDING;
  const top = z * CELL - PADDING, bottom = (z + 1) * CELL + PADDING;
  const edges = all.edges.filter(({ a, b }) => Math.min(a.x, b.x) <= right && Math.max(a.x, b.x) >= left
    && Math.min(a.z, b.z) <= bottom && Math.max(a.z, b.z) >= top);
  // Keep entire rotated boxes, including ones which contain this whole cell.
  const boxes = all.boxes.filter(box => box.some(e => e.a.x <= right) && box.some(e => e.a.x >= left)
    && box.some(e => e.a.z <= bottom) && box.some(e => e.a.z >= top));
  const circles = all.circles.filter(c => c.x - c.radius <= right && c.x + c.radius >= left
    && c.z - c.radius <= bottom && c.z + c.radius >= top);
  const local = obstacles(edges, boxes, circles);
  // With no boundary in the padded cell its inside/outside result is constant.
  if (!edges.length) local.allowed = allowed(pos, bounds);
  field.cells.set(key, local);
  return local;
}

function clear(p: Vec2, bounds: Bounds, radius: number, shapes: Obstacles): boolean {
  return (shapes.allowed ?? allowed(p, bounds))
    && shapes.edges.every(edge => distanceToSegment(p, edge) >= radius - EPS)
    && shapes.circles.every(c => length(sub(p, c)) >= radius + c.radius - EPS)
    && shapes.boxes.every(box => !inside(p, box.map(edge => edge.a)) && box.every(edge => distanceToSegment(p, edge) >= radius - EPS));
}

export function walkable(colliders: Collider[], bounds: Bounds, radius = 0.18): (a: Vec2, b: Vec2) => boolean {
  return (a, b) => {
    const delta = sub(b, a), shapes = nearby(a, radius + length(delta), colliders, bounds);
    return clear(b, bounds, radius, shapes)
      && shapes.solid.every(edge => !segmentHit(a, delta, edge, radius))
      && shapes.circles.every(c => !circleHit(a, delta, c, radius + c.radius));
  };
}

/** How far each shape intrudes into the player's circle at p: bounds edges, then boxes, then circles. */
function intrusions(p: Vec2, edges: Segment[], boxes: Segment[][], colliders: Collider[], radius: number): number[] {
  const out = edges.map(edge => Math.max(0, radius - distanceToSegment(p, edge)));
  for (const box of boxes) {
    const distance = Math.min(...box.map(edge => distanceToSegment(p, edge)));
    out.push(inside(p, box.map(edge => edge.a)) ? radius + distance : Math.max(0, radius - distance));
  }
  for (const c of colliders) if (c.type === 'circle') out.push(Math.max(0, radius + c.radius - length(sub(p, c))));
  return out;
}

// A player can end up overlapped when a resident walks onto them or a prop appears where they stand.
// They may then move only in ways that shrink the overlap: no shape intrudes more, and shapes that
// were clear are swept as usual, so escaping never enters or passes through anything else.
function escape(pos: Vec2, displacement: Vec2, edges: Segment[], boxes: Segment[][], colliders: Collider[], bounds: Bounds, radius: number): Vec2 {
  if (length(displacement) < EPS || !allowed(pos, bounds)) return pos;
  const candidate = add(pos, displacement);
  if (!allowed(candidate, bounds)) return pos;
  const now = intrusions(pos, edges, boxes, colliders, radius), next = intrusions(candidate, edges, boxes, colliders, radius);
  let total = 0, nextTotal = 0;
  for (let i = 0; i < now.length; i++) {
    if (next[i]! > now[i]! + EPS) return pos;
    total += now[i]!; nextTotal += next[i]!;
  }
  if (nextTotal >= total - EPS) return pos;
  const clear = (i: number) => now[i]! <= EPS;
  let index = 0;
  for (const edge of edges) if (clear(index++) && segmentHit(pos, displacement, edge, radius)) return pos;
  for (const box of boxes) if (clear(index++) && box.some(edge => segmentHit(pos, displacement, edge, radius))) return pos;
  for (const c of colliders) if (c.type === 'circle' && clear(index++) && circleHit(pos, displacement, c, radius + c.radius)) return pos;
  return candidate;
}

export function step(pos: Vec2, input: Vec2, dt: number, colliders: Collider[], bounds: Bounds, opts?: { speed?: number; radius?: number }): Vec2 {
  const radius = opts?.radius ?? 0.18, speed = opts?.speed ?? 1.4;
  const magnitude = length(input), displacement = mul(input, Math.max(0, Math.min(dt, 0.05)) * speed / Math.max(1, magnitude));
  const shapes = nearby(pos, radius + length(displacement), colliders, bounds);
  const { edges, boxes, solid, circles } = shapes;
  if (!clear(pos, bounds, radius, shapes)) return escape(pos, displacement, edges, boxes, circles, bounds, radius);
  const count = Math.max(1, Math.ceil(length(displacement) / 0.04)), delta = mul(displacement, 1 / count);
  let current = pos;
  for (let i = 0; i < count; i++) {
    let remaining = delta, candidate = current;
    for (let iteration = 0; iteration < 3 && length(remaining) > EPS; iteration++) {
      // A hit needs the candidate to come within radius + |remaining| of the shape, so far shapes are skipped without allocating.
      const reach = radius + length(remaining) * 1.000001 + 1e-6;
      let hit: Hit | undefined;
      for (const edge of solid) {
        if (Math.min(edge.a.x, edge.b.x) - reach > candidate.x || Math.max(edge.a.x, edge.b.x) + reach < candidate.x
          || Math.min(edge.a.z, edge.b.z) - reach > candidate.z || Math.max(edge.a.z, edge.b.z) + reach < candidate.z) continue;
        const found = segmentHit(candidate, remaining, edge, radius);
        if (found && (!hit || found.t < hit.t)) hit = found;
      }
      for (const collider of circles) {
        if (Math.hypot(candidate.x - collider.x, candidate.z - collider.z) > reach + collider.radius) continue;
        const found = circleHit(candidate, remaining, collider, radius + collider.radius);
        if (found && (!hit || found.t < hit.t)) hit = found;
      }
      if (!hit) { candidate = add(candidate, remaining); remaining = { x: 0, z: 0 }; break; }
      candidate = add(candidate, mul(remaining, hit.t));
      remaining = mul(remaining, 1 - hit.t);
      remaining = sub(remaining, mul(hit.normal, Math.min(0, dot(remaining, hit.normal))));
    }
    if (!clear(candidate, bounds, radius, shapes)) return current;
    current = candidate;
  }
  return current;
}
