// Test-only helpers shared by the headless movement replays and invariant checks.
import map from "../../../../content/world/village.json";
import manifestFile from "../../../../content/assets/manifest.json";
import type { Collider } from "./types";

type Shape = { type: "circle"; x: number; z: number; radius: number } | { type: "box"; x: number; z: number; halfX: number; halfZ: number };
const manifest = manifestFile.assets as unknown as Record<string, { scale: number; collision: Shape[] }>;
/** Same placement arithmetic as Village.addColliders. */
export function villageColliders(): Collider[] {
  const out: Collider[] = [];
  for (const placement of [...map.props, ...map.actors] as { id: string; asset: string; x: number; z: number; scale?: number; rot?: number }[]) {
    // The basket moves with the player. Its original stand remains solid.
    const asset = manifest[placement.id === "moka-basket-source" ? "prop-moka-dropoff" : placement.asset];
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

