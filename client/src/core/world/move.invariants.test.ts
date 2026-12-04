import { describe, expect, it } from "vitest";
import map from "../../../../content/world/village.json";
import { step } from "./move";
import { rng, villageColliders } from "./test-world";
import type { Bounds, Collider, Vec2 } from "./types";

// Movement invariants, checked against an independent clearance function:
//  1. No wall passing: a step that starts clear ends clear, and every point of
//     the straight move between the two positions is clear too.
//  2. Speed: one step never moves farther than speed × min(dt, 0.05).
//  3. No softlock: a player overlapped by a shape (a resident who walks onto
//     them, a prop that appears) can still walk out.

const RADIUS = 0.18, SPEED = 1.4, TOL = 1e-6;
const villageBounds = map.bounds as Bounds;

function inside(p: Vec2, polygon: Vec2[]): boolean {
  let result = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i]!, b = polygon[j]!;
    if ((a.z > p.z) !== (b.z > p.z) && p.x < (b.x - a.x) * (p.z - a.z) / (b.z - a.z) + a.x) result = !result;
  }
  return result;
}
function segmentDistance(p: Vec2, a: Vec2, b: Vec2): number {
  const dx = b.x - a.x, dz = b.z - a.z, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t);
}
/** How far a shape intrudes into the player's circle at p (0 when clear). */
function penetration(p: Vec2, shape: Collider): number {
  if (shape.type === "circle") return Math.max(0, RADIUS + shape.radius - Math.hypot(p.x - shape.x, p.z - shape.z));
  const c = Math.cos(shape.rot), s = Math.sin(shape.rot), x = p.x - shape.x, z = p.z - shape.z;
  const lx = Math.abs(c * x - s * z) - shape.halfX, lz = Math.abs(s * x + c * z) - shape.halfZ;
  const outside = Math.hypot(Math.max(0, lx), Math.max(0, lz)), depth = Math.min(0, Math.max(lx, lz));
  return Math.max(0, RADIUS - outside - depth);
}
function walkableGround(p: Vec2, bounds: Bounds): boolean {
  if (!inside(p, bounds.outer)) return false;
  return !bounds.holes.some(h => inside(p, h)) || bounds.bridges.some(b => inside(p, b.points));
}
function clear(p: Vec2, colliders: Collider[], bounds: Bounds, tolerance = TOL): boolean {
  return walkableGround(p, bounds) && colliders.every(c => penetration(p, c) <= tolerance);
}
/**
 * Clear along the whole straight move (sampled every 5 mm). Sliding along a round shape follows an
 * arc, so the straight chord between two frames may dip a few micrometres into it; 0.1 mm is allowed.
 */
function clearPath(a: Vec2, b: Vec2, colliders: Collider[], bounds: Bounds): boolean {
  const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.005));
  for (let i = 1; i <= n; i++) if (!clear({ x: a.x + (b.x - a.x) * i / n, z: a.z + (b.z - a.z) * i / n }, colliders, bounds, 1e-4)) return false;
  return true;
}

function randomWorld(random: () => number): { colliders: Collider[]; bounds: Bounds } {
  const colliders: Collider[] = [];
  for (let i = 0; i < 14; i++) {
    const x = (random() - 0.5) * 8, z = (random() - 0.5) * 8;
    if (Math.hypot(x, z) < 1) continue;
    const shape: Collider = random() < 0.5
      ? { type: "circle", x, z, radius: 0.05 + random() * 0.8 }
      : { type: "box", x, z, halfX: random() < 0.3 ? 0.005 : 0.05 + random(), halfZ: 0.05 + random() * 2, rot: random() * Math.PI * 2 };
    if (penetration({ x: 0, z: 0 }, shape) === 0) colliders.push(shape);
  }
  const outer = Array.from({ length: 9 }, (_, i) => ({ x: Math.cos(i / 9 * Math.PI * 2) * (5 + random()), z: Math.sin(i / 9 * Math.PI * 2) * (5 + random()) }));
  return { colliders, bounds: { outer, holes: [], bridges: [] } };
}

function fuzzWalk(seed: number, start: Vec2, colliders: Collider[], bounds: Bounds, frames: number): void {
  const random = rng(seed);
  let position = start;
  for (let frame = 0; frame < frames; frame++) {
    const angle = random() * Math.PI * 2, magnitude = random() * 1.6, dt = random() < 0.1 ? random() * 2 : random() * 0.06;
    const speed = random() < 0.05 ? 40 : random() < 0.5 ? 0.79 : SPEED;
    const next = step(position, { x: Math.cos(angle) * magnitude, z: Math.sin(angle) * magnitude }, dt, colliders, bounds, { speed });
    const moved = Math.hypot(next.x - position.x, next.z - position.z);
    const context = `seed ${seed} frame ${frame} from ${JSON.stringify(position)} to ${JSON.stringify(next)}`;
    expect(moved, context).toBeLessThanOrEqual(Math.min(dt, 0.05) * speed + 1e-9);
    expect(clear(next, colliders, bounds), context).toBe(true);
    // step() moves in sub-steps of at most 4 cm and slides along walls, so a longer dash may bend
    // around a corner; the straight line between frames is checked when it is a single sub-step.
    if (Math.min(dt, 0.05) * speed <= 0.04) expect(clearPath(position, next, colliders, bounds), context).toBe(true);
    position = next;
  }
}

describe("movement invariants", () => {
  it("never passes a wall in random worlds with thin fences, hitches and dashes", () => {
    for (let seed = 1; seed <= 60; seed++) {
      const world = randomWorld(rng(seed * 7919));
      fuzzWalk(seed, { x: 0, z: 0 }, world.colliders, world.bounds, 300);
    }
  });

  it("never passes a wall on the village map", () => {
    const colliders = villageColliders();
    expect(clear(map.spawn, colliders, villageBounds)).toBe(true);
    for (let seed = 1; seed <= 12; seed++) fuzzWalk(seed, { ...map.spawn }, colliders, villageBounds, 400);
  });

  it("lets a player walk out of a shape that appeared on top of them", () => {
    const bounds: Bounds = { outer: [{ x: -5, z: -5 }, { x: 5, z: -5 }, { x: 5, z: 5 }, { x: -5, z: 5 }], holes: [], bridges: [] };
    const shapes: Collider[] = [
      { type: "circle", x: 0.1, z: 0, radius: 0.18 },
      { type: "box", x: 0, z: 0.1, halfX: 0.4, halfZ: 0.3, rot: 0.3 },
    ];
    for (const shape of shapes) {
      let position: Vec2 = { x: 0, z: 0 };
      const before = penetration(position, shape);
      expect(before).toBeGreaterThan(0);
      // Pushing deeper is refused; walking away gets out within a second.
      expect(step(position, { x: shape.x - position.x || 1e-3, z: shape.z - position.z }, 0.05, [shape], bounds)).toEqual(position);
      const away = { x: position.x - shape.x, z: position.z - shape.z }, size = Math.hypot(away.x, away.z) || 1;
      for (let i = 0; i < 20; i++) {
        const next = step(position, { x: away.x / size, z: away.z / size }, 0.05, [shape], bounds);
        expect(penetration(next, shape)).toBeLessThanOrEqual(penetration(position, shape) + TOL);
        position = next;
      }
      expect(penetration(position, shape)).toBe(0);
    }
  });

  it("escaping one shape never pushes into another", () => {
    const bounds: Bounds = { outer: [{ x: -5, z: -5 }, { x: 5, z: -5 }, { x: 5, z: 5 }, { x: -5, z: 5 }], holes: [], bridges: [] };
    const overlap: Collider = { type: "circle", x: 0.05, z: 0, radius: 0.2 };
    const wall: Collider = { type: "box", x: -0.45, z: 0, halfX: 0.05, halfZ: 2, rot: 0 };
    let position: Vec2 = { x: 0, z: 0 };
    for (let i = 0; i < 40; i++) {
      position = step(position, { x: -1, z: 0 }, 0.05, [overlap, wall], bounds);
      expect(penetration(position, wall)).toBeLessThanOrEqual(TOL);
    }
    expect(position.x).toBeGreaterThanOrEqual(-0.45 + 0.05 + RADIUS - TOL);
  });
});
