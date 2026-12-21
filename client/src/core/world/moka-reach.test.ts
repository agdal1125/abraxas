import { describe, expect, it } from "vitest";
import map from "../../../../content/world/village.json";
import { villageColliders } from "./test-world";
import { walkable } from "./move";
import quest from "../../../../content/quests/moka-errand.json";
import { findPath, findPathVia } from "./autowalk";
import type { Vec2 } from "./types";

describe("moka world", () => {
  const colliders = villageColliders();

  it("reaches the pink flower from the narrow space beside the basket stand", () => {
    const flower = map.props.find(p => p.id === "prop-258")!;
    const clear = walkable(colliders, map.bounds);
    for (const start of [{ x: 9.05555, z: -4.45837 }, { x: 9.12, z: -4.45837 }, { x: 9.145, z: -4.35 }]) {
      expect(clear(start, { x: start.x - .25, z: start.z })).toBe(false);
      const path = findPath(start, flower, colliders, map.bounds);
      expect(path).not.toBeNull();
      let p = start;
      for (const point of path!) {
        expect(clear(p, point)).toBe(true);
        p = point;
      }
      expect(Math.hypot(p.x - flower.x, p.z - flower.z)).toBeLessThanOrEqual(.85);
    }
  });

  it("connects both routes and all interaction targets", () => {
    const points = new Map<string, Vec2>([...map.props, ...map.actors].map(p => [p.id, p]));
    for (const [id, point] of Object.entries(map.zones)) points.set(id, point);
    const ids = new Set<string>(["B", "v1j2", ...Object.values(quest.phases).flatMap(phase => "targets" in phase ? phase.targets : Object.values(phase.targetsByPick))]);
    for (const route of Object.values(quest.routes)) for (const id of route.waypoints) ids.add(id);
    for (const id of ids) {
      const point = points.get(id);
      expect(point, id).toBeDefined();
      if (point) expect(findPath(map.spawn, point, colliders, map.bounds), id).not.toBeNull();
    }
    const pickup = findPath(map.spawn, points.get("moka-basket-source")!, colliders, map.bounds)!.at(-1)!;
    for (const route of Object.values(quest.routes)) {
      const path = findPathVia(pickup, route.waypoints.map(id => points.get(id)!), points.get("moka-workshop-dropoff")!, colliders, map.bounds);
      expect(path, route.name).not.toBeNull();
    }
  }, 60000);
});
