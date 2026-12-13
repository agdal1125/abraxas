import * as THREE from "three";
import type { Vec2 } from "../core/world/types";

export const OPENING_STOPS = {
  wisp: { x: 4.75, z: 8.23 },
  fork: { x: 3, z: 5.2 },
  slate: { x: 1.45, z: 2.51 },
};
export type OpeningStop = keyof typeof OPENING_STOPS;
export type Passage = "stones" | "wind";

function lane(from: Vec2, to: Vec2, path: [number, number][], dog = false) {
  const mark = (at: Vec2) => new THREE.Vector2(at.x + (dog ? .32 : 0), at.z - (dog ? .32 : 0));
  const track = new THREE.SplineCurve([mark(from), ...path.map(([x, z]) => new THREE.Vector2(x, z)), mark(to)]);
  track.arcLengthDivisions = 96;
  const sample = new THREE.Vector2();
  return (t: number) => {
    // Ease into a steady walking speed. Follow arc length, not knot index.
    const ramp = .16, end = 1 - t;
    const dist = t < ramp ? t * t / (2 * ramp) : end < ramp ? 1 - ramp - end * end / (2 * ramp) : t - ramp / 2;
    track.getPointAt(THREE.MathUtils.clamp(dist / (1 - ramp), 0, 1), sample);
    return { x: sample.x, z: sample.y };
  };
}

/** Only after the saved answer. Both walks arrive together and approach
 * the next prompt in exactly the same pose. Neither carries a reward. */
export function forkWalk(which: Passage) {
  const { fork, slate } = OPENING_STOPS;
  const stone = which === "stones";
  const hero = lane(fork, slate, stone
    ? [[2.18, 5.28], [1.69, 5.21], [1.42, 4.99], [1.35, 4.67], [1.51, 4.33], [1.95, 3.81], [1.94, 3.27]]
    : [[3.48, 4.66], [3.75, 4.07], [3.64, 3.63], [3.24, 3.39], [2.48, 3.41], [1.94, 3.23]]);
  const dog = lane(fork, slate, stone
    ? [[2.98, 4.65], [2.29, 4.42], [1.89, 4.06], [1.76, 3.53], [1.87, 2.73]]
    : [[3.77, 4.3], [4.2, 3.32], [4.07, 2.63], [3.48, 2.24], [2.42, 2.25]], true);
  const lead = hero(.08);
  const heading = Math.atan2(lead.x - fork.x, lead.z - fork.z);
  return (dogTime: number, heroTime: number) => ({ dog: dog(dogTime), hero: hero(heroTime), heading });
}
