import { step, walkable } from "./move";
import { nearest, targetDistance, INTERACTION_RANGE } from "./nearby";
import type { Bounds, Collider, Vec2 } from "./types";

type State = { position: Vec2; best: number; stalled: number; status: "walking" | "arrived" | "blocked" };
type Target = Vec2 & { colliders?: Collider[] };

const DIRS = [
  [1, 0], [-1, 0], [0, 1], [0, -1],
  [1, 1], [1, -1], [-1, 1], [-1, -1],
] as const;

function canWalkSegment(
  a: Vec2,
  b: Vec2,
  canMove: (from: Vec2, to: Vec2) => boolean,
  colliders?: Collider[],
  bounds?: Bounds,
): boolean {
  const dx = b.x - a.x, dz = b.z - a.z, dist = Math.hypot(dx, dz);
  if (dist < 1e-6) return true;
  const samples = Math.max(1, Math.ceil(dist / 0.125));
  let prev = a;
  for (let i = 1; i <= samples; i++) {
    const t = i / samples;
    const next = { x: a.x + dx * t, z: a.z + dz * t };
    if (!canMove(prev, next)) return false;
    prev = next;
  }
  if (!colliders || !bounds) return true;
  // Verify actual step() simulation along the straight segment does not snag or deflect off a wall.
  const dir = { x: dx / dist, z: dz / dist };
  let cur = a, rem = dist;
  const maxSteps = Math.ceil(dist / 0.07) + 4;
  for (let s = 0; s < maxSteps && rem > 1e-5; s++) {
    const dt = Math.min(0.05, rem / 1.4);
    const expected = dt * 1.4;
    const next = step(cur, dir, dt, colliders, bounds);
    if (Math.hypot(next.x - cur.x, next.z - cur.z) < expected - 1e-4) return false;
    if (Math.abs((next.x - a.x) * dir.z - (next.z - a.z) * dir.x) > 1e-4) return false;
    cur = next;
    rem = Math.hypot(b.x - cur.x, b.z - cur.z);
    if ((b.x - cur.x) * dir.x + (b.z - cur.z) * dir.z < -1e-4) return false;
  }
  return rem <= 1e-4;
}

/** Greedily pulls an 8-directional grid path taut using line-of-sight and step() checks. */
export function smoothPath(
  start: Vec2,
  rawPath: Vec2[],
  canMove: (from: Vec2, to: Vec2) => boolean,
  colliders?: Collider[],
  bounds?: Bounds,
): Vec2[] {
  if (rawPath.length <= 1) return rawPath;
  const smoothed: Vec2[] = [];
  let anchor = start, index = 0;
  while (index < rawPath.length) {
    let farthest = index;
    for (let j = rawPath.length - 1; j > index; j--) {
      if (canWalkSegment(anchor, rawPath[j]!, canMove, colliders, bounds)) {
        farthest = j;
        break;
      }
    }
    const next = rawPath[farthest]!;
    smoothed.push(next);
    anchor = next;
    index = farthest + 1;
  }
  return smoothed;
}

export function findPath(start: Vec2, target: Target, colliders: Collider[], bounds: Bounds, visible: (position: Vec2) => boolean = () => true): Vec2[] | null {
  const spacing = .25, canMove = walkable(colliders, bounds);
  const point = (x: number, z: number): Vec2 => ({ x: start.x + x * spacing, z: start.z + z * spacing });
  const key = (x: number, z: number) => `${x},${z}`;
  type Node = { x: number; z: number; cost: number; score: number; parent?: Node };
  // Distance to the closest collision surface is a lower bound, even for rotated props.
  const heuristic = (p: Vec2) => Math.max(0, targetDistance(p, target) - INTERACTION_RANGE);
  const open: Node[] = [{ x: 0, z: 0, cost: 0, score: heuristic(start) }], best = new Map([[key(0, 0), 0]]);
  // Keep low scores at the end, newest first for ties as in the stable sort.
  // Only a few neighbours join each turn. Do not re-sort the entire frontier.
  const enqueue = (node: Node) => {
    let lo = 0, hi = open.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (open[mid]!.score >= node.score) lo = mid + 1;
      else hi = mid;
    }
    open.splice(lo, 0, node);
  };
  while (open.length) {
    const current = open.pop()!, p = point(current.x, current.z);
    if (current.cost !== best.get(key(current.x, current.z))) continue;
    if (targetDistance(p, target) <= INTERACTION_RANGE && visible(p)) {
      const path: Vec2[] = [];
      for (let node: Node | undefined = current; node?.parent; node = node.parent) path.push(point(node.x, node.z));
      return smoothPath(start, path.reverse(), canMove, colliders, bounds);
    }
    for (const [dx, dz] of DIRS) {
      const diagonal = dx !== 0 && dz !== 0;
      const x = current.x + dx, z = current.z + dz, next = point(x, z);
      const cost = current.cost + (diagonal ? Math.SQRT2 * spacing : spacing), id = key(x, z);
      if (cost >= (best.get(id) ?? Infinity)) continue;
      // Prevent corner-cutting by requiring both adjacent cardinal steps to be clear.
      if (diagonal && (!canMove(p, { x: p.x + dx * spacing, z: p.z }) || !canMove(p, { x: p.x, z: p.z + dz * spacing }))) continue;
      if (!canMove(p, next)) continue;
      best.set(id, cost); enqueue({ x, z, cost, score: cost + heuristic(next), parent: current });
    }
  }
  return null;
}

/**
 * The fixed camera looks down the x + z diagonal. At a greeting, finish the last leg
 * a half step to one side so that both faces read. Never re-route an errand or push
 * a character through scenery for a better picture.
 */
export function approachActor(start: Vec2, path: Vec2[], actor: Vec2, colliders: Collider[], bounds: Bounds, visible: (position: Vec2) => boolean): Vec2[] {
  const end = path.at(-1);
  if (!end) return path;
  const offset = ((end.x - actor.x) - (end.z - actor.z)) * Math.SQRT1_2;
  if (Math.abs(offset) >= .68) return path;
  const previous = path.at(-2) ?? start, canMove = walkable(colliders, bounds);
  const length = (a: Vec2, b: Vec2) => Math.hypot(b.x - a.x, b.z - a.z);
  const direct = length(previous, end);
  let best = path, cost = direct + .87;
  for (const side of [Math.sign(offset) || 1, -(Math.sign(offset) || 1)]) {
    for (const depth of [0, .25, -.25, .43, -.43]) {
      const across = side * Math.sqrt(.816 ** 2 - depth ** 2);
      const at = { x: actor.x + (across + depth) * Math.SQRT1_2, z: actor.z + (depth - across) * Math.SQRT1_2 };
      const score = length(previous, at) + Math.abs(depth) * .78;
      if (score >= cost || !visible(at) || !canWalkSegment(previous, at, canMove, colliders, bounds)) continue;
      cost = score;
      best = [...path.slice(0, -1), at];
    }
  }
  return best;
}

export function findPathVia(start: Vec2, waypoints: Vec2[], target: Target, colliders: Collider[], bounds: Bounds, visible: (position: Vec2) => boolean = () => true): Vec2[] | null {
  let position = start;
  const path: Vec2[] = [];
  for (const point of [...waypoints, target]) {
    const leg = findPath(position, point, colliders, bounds, point === target ? visible : undefined);
    if (!leg) return null;
    path.push(...leg);
    position = leg.at(-1) ?? position;
  }
  return path;
}

export function followPath(state: State & { path: Vec2[] }, target: Target, colliders: Collider[], bounds: Bounds, dt: number): State & { path: Vec2[] } {
  if (!state.path.length) return { ...state, status: nearest(state.position, [{ id: "target", ...target }]) ? "arrived" : "blocked" };
  let position = state.position, path = state.path, best = state.best, stalled = state.stalled;
  let remainingDt = Math.max(0, Math.min(dt, 0.05));
  while (remainingDt > 1e-6 && path.length > 0) {
    const waypoint = path[0]!;
    const dx = waypoint.x - position.x, dz = waypoint.z - position.z, distance = Math.hypot(dx, dz);
    if (distance < 1e-5) { path = path.slice(1); best = Infinity; stalled = 0; continue; }
    const stepDt = Math.min(remainingDt, distance / 1.4);
    const next = step(position, { x: dx / distance, z: dz / distance }, stepDt, colliders, bounds);
    const moved = Math.hypot(next.x - position.x, next.z - position.z);
    position = next;
    const remaining = Math.hypot(waypoint.x - position.x, waypoint.z - position.z);
    if (remaining < 1e-5) {
      remainingDt -= stepDt;
      path = path.slice(1); best = Infinity; stalled = 0;
      continue;
    }
    const progress = remaining < best - .01;
    if (moved < 1e-6) {
      stalled = progress ? 0 : stalled + remainingDt;
      best = progress ? remaining : best;
      break;
    }
    remainingDt -= stepDt;
    stalled = progress ? 0 : stalled + stepDt;
    best = progress ? remaining : best;
  }
  if (!path.length) return { position, path, best: Infinity, stalled: 0, status: "arrived" };
  return { position, path, best, stalled, status: stalled >= 1.2 ? "blocked" : "walking" };
}
