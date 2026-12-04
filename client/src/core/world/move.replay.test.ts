import { describe, expect, it } from "vitest";
import map from "../../../../content/world/village.json";
import { step } from "./move";
import { findPath, followPath } from "./autowalk";
import type { Bounds, Collider, Vec2 } from "./types";
import { rng, villageColliders } from "./test-world";

// Headless, seeded movement on the real village map. Every prop collider is
// switched on, which is the most crowded the village can get.

const bounds = map.bounds as Bounds;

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
