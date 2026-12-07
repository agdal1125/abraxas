import type { Vec2 } from "../core/world/types";

/** What the player stands on: moonlit moss (meadow), star-sand path, or slab stone (hall yards and the bridge). */
export type Surface = "moss" | "path" | "stone";

/** Zones whose hall front yard is paved with slabs. */
export const STONE_YARD_ZONES = ["plaza", "bakery", "library", "smithy", "gate"] as const;
export const STONE_YARD_RADIUS = 1.8;

export interface FootingMap {
  /** Normalised distance to the nearest path centreline: 1 is the path edge. */
  pathDistance?: (x: number, z: number) => number;
  bridges: Vec2[][];
  yards: Vec2[];
}

function inside(polygon: Vec2[], x: number, z: number): boolean {
  let hit = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i]!, b = polygon[j]!;
    if ((a.z > z) !== (b.z > z) && x < (b.x - a.x) * (z - a.z) / (b.z - a.z) + a.x) hit = !hit;
  }
  return hit;
}

/** Ground under a point. Stone wins over sand, sand over moss, so a bridge or hall yard keeps its slabs where a path crosses it. */
export function surfaceAt(x: number, z: number, map: FootingMap): Surface {
  if (map.bridges.some(polygon => inside(polygon, x, z))) return "stone";
  if (map.yards.some(yard => Math.hypot(x - yard.x, z - yard.z) <= STONE_YARD_RADIUS)) return "stone";
  if (map.pathDistance && map.pathDistance(x, z) <= 1) return "path";
  return "moss";
}
