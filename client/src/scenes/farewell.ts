import * as THREE from "three";
import type { Vec2 } from "../core/world/types";

// A quiet circuit between the four guests, then back to the open part of the
// plaza. The puppy cuts the corners and avoids crossing in front of the cloak.
export const visits = ["A", "B", "C", "D", "home"] as const;
export type Visit = (typeof visits)[number];
type Footing = [number, number];
const marks: Record<Visit, { hero: Footing; dog: Footing; arc: Footing; short: Footing }> = {
  A: { hero: [.78, -.29], dog: [1.36, -.34], arc: [1.04, .46], short: [1.6, 1.3] },
  B: { hero: [2.49, -.65], dog: [1.96, -.47], arc: [1.66, -.34], short: [2.7, 1] },
  C: { hero: [-.08, 1.26], dog: [.438, .645], arc: [1.12, 1.14], short: [1.8, -1.2] },
  D: { hero: [1.76, 1.38], dog: [2.16, 1.05], arc: [.85, .67], short: [2.7, 1.1] },
  home: { hero: [1.6, .8], dog: [1.19, 1.04], arc: [1.94, 1.12], short: [2.6, 2.1] },
};

function route(from: Vec2, bend: Footing, end: Footing) {
  const curve = new THREE.QuadraticBezierCurve(
    new THREE.Vector2(from.x, from.z), new THREE.Vector2(...bend), new THREE.Vector2(...end));
  curve.arcLengthDivisions = 36;
  return curve;
}

export function farewellLeg(id: Visit, player: Vec2, puppy: Vec2) {
  const mark = marks[id];
  const walk = route(player, mark.arc, mark.hero), trot = route(puppy, mark.short, mark.dog);
  const duration = Math.max(.66, walk.getLength() / 1.77, trot.getLength() / 1.96 + .1);
  const hero = new THREE.Vector2(), dog = new THREE.Vector2();
  const ease = (t: number) => t - .76 * Math.sin(t * 2 * Math.PI) / (2 * Math.PI);
  let elapsed = 0;
  return {
    id, hero, dog, duration,
    step(dt: number) {
      elapsed = Math.min(duration, elapsed + dt);
      walk.getPointAt(ease(elapsed / duration), hero);
      trot.getPointAt(ease(Math.max(0, elapsed - .1) / (duration - .1)), dog);
      return elapsed >= duration;
    },
  };
}
