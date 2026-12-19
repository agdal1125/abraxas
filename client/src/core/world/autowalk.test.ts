import { describe, expect, it } from "vitest";
import { walkable } from "./move";
import { findPath, findPathVia, followPath } from "./autowalk";
import type { Bounds, Collider } from "./types";

const bounds: Bounds = { outer: [{ x: -5, z: -5 }, { x: 5, z: -5 }, { x: 5, z: 5 }, { x: -5, z: 5 }], holes: [], bridges: [] };

describe("autowalk", () => {
  it("visits waypoints in order and refuses a blocked leg", () => {
    const start = { x: 0, z: 0 }, via = [{ x: -3, z: 0 }, { x: -3, z: 3 }], target = { x: 3, z: 3 };
    const path = findPathVia(start, via, target, [], bounds)!;
    const first = path.findIndex(p => Math.hypot(p.x + 3, p.z) <= .85);
    const second = path.findIndex((p, index) => index > first && Math.hypot(p.x + 3, p.z - 3) <= .85);
    expect(first).toBeGreaterThanOrEqual(0);
    expect(second).toBeGreaterThan(first);
    expect(findPathVia(start, via, target, [{ type: "circle", x: -3, z: 3, radius: 1 }], bounds)).toBeNull();
  });
  it("finds a route around an obstacle to interaction range", () => {
    const wall: Collider[] = [{ type: "box", x: 1.5, z: 0, halfX: .3, halfZ: 1.5, rot: 0 }];
    const path = findPath({ x: 0, z: 0 }, { x: 3, z: 0 }, wall, bounds);
    expect(path).not.toBeNull();
    expect(path!.some(p => Math.abs(p.z) > 1.5)).toBe(true);
    expect(Math.hypot(path!.at(-1)!.x - 3, path!.at(-1)!.z)).toBeLessThanOrEqual(.85);
  });

  it("searches towards the nearest edge of a large prop instead of flooding the village", () => {
    let checks = 0;
    const edge: Collider = { type: "circle", x: 3, z: 0, get radius() { checks++; return .6; } };
    const path = findPath({ x: -4, z: 0 }, { x: 4, z: 0, colliders: [edge] }, [], bounds, p => p.x >= 1.5);
    expect(path?.at(-1)).toEqual({ x: 1.75, z: 0 });
    // Count distance checks instead of setting a machine-dependent time limit.
    expect(checks).toBeLessThan(400);
  });

  it("walks out between the plaza flower and workbench when the player's radius just fits", () => {
    const obstacles: Collider[] = [
      { type: "circle", x: 1.15, z: -.85, radius: .22 },
      { type: "box", x: 2, z: -1, halfX: .27, halfZ: .2, rot: 0 },
    ];
    const start = { x: 1.55, z: -.9199 }, target = { x: 3.1, z: -1.3 };
    const clear = walkable(obstacles, bounds);
    const path = findPath(start, target, obstacles, bounds, p => clear(p, target));
    expect(path).not.toBeNull();
    for (const z of [-1.6, -.4]) {
      expect(clear(start, { x: start.x, z })).toBe(true);
      expect(clear(start, { x: start.x + .0001, z })).toBe(false);
    }
    expect(clear(start, { x: start.x - .0001, z: -.4 })).toBe(false);
  });

  it("returns null when the target is enclosed", () => {
    const wall: Collider[] = [{ type: "circle", x: 3, z: 0, radius: 1 }];
    expect(findPath({ x: 0, z: 0 }, { x: 3, z: 0 }, wall, bounds)).toBeNull();
  });
  it("follows the route around an obstacle until arrival", () => {
    const wall: Collider[] = [{ type: "box", x: 1.5, z: 0, halfX: .3, halfZ: 1.5, rot: 0 }];
    const target = { x: 3, z: 0 }, path = findPath({ x: 0, z: 0 }, target, wall, bounds)!;
    let state = { position: { x: 0, z: 0 }, path, best: Infinity, stalled: 0, status: "walking" as "walking" | "arrived" | "blocked" };
    for (let i = 0; i < 300 && state.status === "walking"; i++) state = followPath(state, target, wall, bounds, .05);
    expect(state.status).toBe("arrived");
  });
  it("cancels after 1.2 seconds without progress", () => {
    const wall: Collider[] = [{ type: "circle", x: 1, z: 0, radius: .5 }];
    let state = { position: { x: 0, z: 0 }, path: [{ x: 1, z: 0 }], best: Infinity, stalled: 0, status: "walking" as "walking" | "arrived" | "blocked" };
    for (let i = 0; i < 100 && state.status === "walking"; i++) state = followPath(state, { x: 3, z: 0 }, wall, bounds, .05);
    expect(state.status).toBe("blocked");
  });

  it("produces a smooth non-zigzag path on open diagonal and off-axis routes", () => {
    for (const target of [{ x: 3, z: 3 }, { x: 3, z: 1 }]) {
      const start = { x: 0, z: 0 };
      const path = findPath(start, target, [], bounds)!;
      expect(path).not.toBeNull();
      expect(path.length).toBeLessThanOrEqual(2);
      const headings: number[] = [];
      let prev = start;
      for (const wp of path) {
        headings.push(Math.atan2(wp.z - prev.z, wp.x - prev.x));
        prev = wp;
      }
      for (let i = 1; i < headings.length; i++) {
        const turn = Math.abs(Math.atan2(Math.sin(headings[i]! - headings[i - 1]!), Math.cos(headings[i]! - headings[i - 1]!)));
        expect(turn).toBeLessThan(0.1);
      }
      expect(Math.hypot(path.at(-1)!.x - target.x, path.at(-1)!.z - target.z)).toBeLessThanOrEqual(.85);
    }
  });

  it("carries leftover dt smoothly across reached waypoints in followPath", () => {
    const target = { x: 2, z: 0 };
    const state = {
      position: { x: 0, z: 0 },
      path: [{ x: .01, z: 0 }, { x: 2, z: 0 }],
      best: Infinity,
      stalled: 0,
      status: "walking" as const,
    };
    const next = followPath(state, target, [], bounds, .05);
    expect(next.status).toBe("walking");
    expect(next.path).toEqual([{ x: 2, z: 0 }]);
    expect(next.position.x).toBeCloseTo(.05 * 1.4, 5);
  });
});
