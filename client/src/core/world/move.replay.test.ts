import { describe, expect, it } from "vitest";
import map from "../../../../content/world/village.json";
import manifestFile from "../../../../content/assets/manifest.json";
import { step } from "./move";
import { findPath, followPath } from "./autowalk";
import type { Bounds, Collider, Vec2 } from "./types";

// Headless, seeded movement on the real village map. Every prop collider is
// switched on, which is the most crowded the village can get.

type Shape = { type: "circle"; x: number; z: number; radius: number } | { type: "box"; x: number; z: number; halfX: number; halfZ: number };
const manifest = manifestFile.assets as unknown as Record<string, { scale: number; collision: Shape[] }>;
const bounds = map.bounds as Bounds;
const RADIUS = 0.18;

/** Same placement arithmetic as Village.addColliders. */
export function villageColliders(): Collider[] {
  const out: Collider[] = [];
  for (const placement of [...map.props, ...map.actors] as { asset: string; x: number; z: number; scale?: number; rot?: number }[]) {
    const asset = manifest[placement.asset];
    if (!asset) continue;
    const scale = asset.scale * (placement.scale ?? 1), rot = placement.rot ?? 0, c = Math.cos(rot), s = Math.sin(rot);
    for (const shape of asset.collision) {
      const x = placement.x + (c * shape.x + s * shape.z) * scale, z = placement.z + (-s * shape.x + c * shape.z) * scale;
      out.push(shape.type === "circle" ? { type: "circle", x, z, radius: shape.radius * scale } : { type: "box", x, z, halfX: shape.halfX * scale, halfZ: shape.halfZ * scale, rot });
    }
  }
  return out;
}

/** mulberry32: a tiny seeded PRNG so every run replays bit for bit. */
export function rng(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Input frames a player could produce: held directions, stick wobble, idle frames and frame hitches. */
function inputs(seed: number, count: number): { input: Vec2; dt: number }[] {
  const random = rng(seed), out: { input: Vec2; dt: number }[] = [];
  let angle = random() * Math.PI * 2;
  for (let i = 0; i < count; i++) {
    if (random() < 0.08) angle = random() * Math.PI * 2;
    angle += (random() - 0.5) * 0.3;
    const magnitude = random() < 0.1 ? 0 : 0.3 + random() * 1.2;
    const dt = random() < 0.05 ? 0.2 + random() * 0.8 : 1 / 60 + random() * (1 / 20);
    out.push({ input: { x: Math.cos(angle) * magnitude, z: Math.sin(angle) * magnitude }, dt });
  }
  return out;
}

export function walkReplay(seed: number, count: number, colliders: Collider[]): Vec2[] {
  let position: Vec2 = { ...map.spawn };
  const trail = [position];
  for (const frame of inputs(seed, count)) trail.push(position = step(position, frame.input, frame.dt, colliders, bounds));
  return trail;
}

describe("movement replays on the village map", () => {
  const colliders = villageColliders();

  it("replays the same inputs to the same positions", () => {
    for (const seed of [1, 2, 3]) expect(walkReplay(seed, 400, colliders)).toEqual(walkReplay(seed, 400, colliders));
  });

  it("starts the player at a free spawn point", () => {
    const after = step(map.spawn, { x: 1, z: 0 }, 0.05, colliders, bounds);
    expect(after).not.toEqual(map.spawn);
  });

  it("finds a walking route from spawn to every resident", () => {
    // Regression: auto-walk stopped at houses until the grid search was added (devlog 2026-10-31).
    for (const actor of map.actors.filter(a => ["A", "B", "C", "D"].includes(a.id))) {
      const others = colliders.filter(c => Math.hypot(c.x - actor.x, c.z - actor.z) > 0.6);
      const path = findPath(map.spawn, actor, others, bounds);
      expect(path, actor.id).not.toBeNull();
      let state = { position: { ...map.spawn }, path: path!, best: Infinity, stalled: 0, status: "walking" as "walking" | "arrived" | "blocked" };
      for (let i = 0; i < 6000 && state.status === "walking"; i++) state = followPath(state, actor, others, bounds, 1 / 30);
      expect(state.status, actor.id).toBe("arrived");
    }
  });
});
