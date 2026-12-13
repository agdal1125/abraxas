import * as THREE from "three";
import type { Vec2 } from "../core/world/types";

export const OPENING_STOPS = {
  wisp: { x: 4.75, z: 8.23 },
  fork: { x: 3, z: 5.2 },
  slate: { x: 1.45, z: 2.51 },
};
export type OpeningStop = keyof typeof OPENING_STOPS;
export type Passage = "stones" | "wind";

/**
 * The nest sits on a strip of path between the stone marker and the fence.
 * Keep both the step AND the straight walk to the wisp on the open sand.
 * The strip's axes follow the screen (right, towards us).
 */
export function firstStep(origin: Vec2, target: Vec2): Vec2 {
  const dx = target.x - origin.x, dz = target.z - origin.z;
  const across = THREE.MathUtils.clamp((dx - dz) * Math.SQRT1_2, -.45, .12);
  const depth = THREE.MathUtils.clamp((dx + dz) * Math.SQRT1_2, -1.18, .52);
  return { x: origin.x + (depth + across) * Math.SQRT1_2, z: origin.z + (depth - across) * Math.SQRT1_2 };
}

/** Demi waits for the child to catch up instead of retracing the path.
 * Keep the turn around the crate independent of where the child stops. */
export function firstGuide(origin: Vec2, progress: number): Vec2 {
  const to = OPENING_STOPS.wisp, bend = .19 * Math.sin(Math.PI * progress);
  return {
    x: origin.x + (to.x - origin.x) * progress + .32 - bend,
    z: origin.z + (to.z - origin.z) * progress - .32 + bend,
  };
}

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

export const OPENING_SIGHTS = {
  market: { x: 3.12, z: 1.18 },
  map: { x: .49, z: 2.61 },
};
export type OpeningView = "court" | "lake" | keyof typeof OPENING_SIGHTS;

export function openingFrame(view: OpeningView, time: number, aspect: number) {
  if (view === "market" || view === "map") {
    const side = view === "market" ? 1 : -1;
    const where = OPENING_STOPS.slate;
    const focus = new THREE.Vector3(where.x + side * .65, .10, where.z - side * .65);
    return { focus, halfHeight: Math.max(1.07, 2.05 / aspect) };
  }
  // Keep the two later landmarks out of the first reply, with space
  // below the deer's hooves for the two-line caption on short screens.
  const drift = .075 * THREE.MathUtils.smoothstep(time, 0, 3.1);
  if (view === "court") {
    return { focus: new THREE.Vector3(.06 - drift, .145, .04 - drift), halfHeight: .985 };
  }
  return { focus: new THREE.Vector3(-5.51 - drift, -.075, 10.21 - drift), halfHeight: 1.17 };
}
