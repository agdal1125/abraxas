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
  // A tangent can round to a repeated hit at t=0. The squared clearance lost is discriminant / a.
  if (discriminant <= a * radius * EPS) return null;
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

// An edge outside this square cannot touch the swept player circle.
function beyondReach(edge: Segment, p: Vec2, reach: number): boolean {
  return Math.min(edge.a.x, edge.b.x) - reach > p.x || Math.max(edge.a.x, edge.b.x) + reach < p.x
    || Math.min(edge.a.z, edge.b.z) - reach > p.z || Math.max(edge.a.z, edge.b.z) + reach < p.z;
}

// Box dimensions bound both axes even after rotation. Keep entire boxes for point-in-polygon tests.
function nearbyShapes(p: Vec2, reach: number, obstacles: Collider[], bounds: Bounds) {
  const edges = boundaries(bounds).filter(edge => !beyondReach(edge, p, reach));
  const colliders = obstacles.filter(c => {
    const limit = reach + (c.type === 'circle' ? c.radius : c.halfX + c.halfZ);
    return Math.abs(p.x - c.x) <= limit && Math.abs(p.z - c.z) <= limit;
  });
  const boxes = colliders.filter((c): c is Extract<Collider, { type: 'box' }> => c.type === 'box').map(boxEdges);
  return { edges, boxes, colliders };
}

export function walkable(colliders: Collider[], bounds: Bounds, radius = 0.18): (a: Vec2, b: Vec2) => boolean {
  const nearby = (p: Vec2, reach: number) => {
    const { edges, boxes, colliders: obstacles } = nearbyShapes(p, reach, colliders, bounds);
    return {
      edges: edges.concat(boxes.flat()),
      polygons: boxes.map(box => box.map(edge => edge.a)),
      circles: obstacles.filter((c): c is Extract<Collider, { type: 'circle' }> => c.type === 'circle'),
    };
  };
  // Each search reuses nearby shapes for short steps. Add half a cell to cover every start in it.
  const cells = new Map<string, ReturnType<typeof nearby>>();
  // Apply the same clearance along the segment as at its end. A tangent is not a blocked path.
  const clearance = Math.max(0, radius - EPS);
  return (a, b) => {
    if (!allowed(b, bounds)) return false;
    const v = sub(b, a), reach = radius + length(v) * 1.000001 + 1e-6;
    const x = Math.floor(a.x), z = Math.floor(a.z), key = x + ',' + z;
    let cell = cells.get(key);
    if (reach > 1) cell = nearby(a, reach);
    else if (!cell) {
      cell = nearby({ x: x + 0.5, z: z + 0.5 }, 1.5);
      cells.set(key, cell);
    }
    const { edges, polygons, circles } = cell;
    if (polygons.some(box => inside(b, box))) return false;
    for (const edge of edges) {
      if (beyondReach(edge, a, reach)) continue;
      if (distanceToSegment(b, edge) < clearance || segmentHit(a, v, edge, clearance)) return false;
    }
    for (const c of circles) {
      if (Math.abs(a.x - c.x) > reach + c.radius || Math.abs(a.z - c.z) > reach + c.radius) continue;
      if (length(sub(b, c)) < clearance + c.radius || circleHit(a, v, c, clearance + c.radius)) return false;
    }
    return true;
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

export function step(pos: Vec2, input: Vec2, dt: number, obstacles: Collider[], bounds: Bounds, opts?: { speed?: number; radius?: number }): Vec2 {
  const radius = opts?.radius ?? 0.18, speed = opts?.speed ?? 1.4;
  const magnitude = length(input), displacement = mul(input, Math.max(0, Math.min(dt, 0.05)) * speed / Math.max(1, magnitude));
  // Sliding can only shorten a step. Keep every shape within a full step plus the player's radius.
  const reach = radius + length(displacement) * 1.000001 + 1e-6;
  const { edges, boxes, colliders } = nearbyShapes(pos, reach, obstacles, bounds);
  const safe = (p: Vec2): boolean => allowed(p, bounds)
    && edges.every(edge => distanceToSegment(p, edge) >= radius - EPS)
    && colliders.every(c => c.type !== 'circle' || length(sub(p, c)) >= radius + c.radius - EPS)
    && boxes.every(box => !inside(p, box.map(edge => edge.a)) && box.every(edge => distanceToSegment(p, edge) >= radius - EPS));
  if (!safe(pos)) return escape(pos, displacement, edges, boxes, colliders, bounds, radius);
  const count = Math.max(1, Math.ceil(length(displacement) / 0.04)), delta = mul(displacement, 1 / count);
  let current = pos;
  const solid = [...edges, ...boxes.flat()];
  for (let i = 0; i < count; i++) {
    let remaining = delta, candidate = current;
    for (let iteration = 0; iteration < 3 && length(remaining) > EPS; iteration++) {
      // A hit needs the candidate to come within radius + |remaining| of the shape, so far shapes are skipped without allocating.
      const reach = radius + length(remaining) * 1.000001 + 1e-6;
      let hit: Hit | undefined;
      for (const edge of solid) {
        if (beyondReach(edge, candidate, reach)) continue;
        const found = segmentHit(candidate, remaining, edge, radius);
        if (found && (!hit || found.t < hit.t)) hit = found;
      }
      for (const collider of colliders) {
        if (collider.type !== 'circle' || Math.hypot(candidate.x - collider.x, candidate.z - collider.z) > reach + collider.radius) continue;
        const found = circleHit(candidate, remaining, collider, radius + collider.radius);
        if (found && (!hit || found.t < hit.t)) hit = found;
      }
      if (!hit) { candidate = add(candidate, remaining); remaining = { x: 0, z: 0 }; break; }
      candidate = add(candidate, mul(remaining, hit.t));
      remaining = mul(remaining, 1 - hit.t);
      remaining = sub(remaining, mul(hit.normal, Math.min(0, dot(remaining, hit.normal))));
    }
    if (!safe(candidate)) return current;
    current = candidate;
  }
  return current;
}
