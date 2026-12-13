import * as THREE from "three";
import type { Vec2 } from "../core/world/types";
import { VIEW_UP } from "./feedback";

export const GUESTS = ["A", "B", "C", "D"] as const;
export type Guest = typeof GUESTS[number];

// Floor coordinates along the camera's right and toward it. Keep the little
// dog on the child's left. The guests keep the same sides as on the last walk.
const floor = (side: number, depth: number): Vec2 => ({
  x: (depth + side) * Math.SQRT1_2,
  z: (depth - side) * Math.SQRT1_2,
});
export const COURT = {
  player: floor(.27, 1.28), dog: floor(-.27, 1.14),
  C: floor(-1.97, 1.54), D: floor(-1.11, 1.35),
  A: floor(1.11, 1.35), B: floor(1.97, 1.54),
};

// The whole cast fits between the two HUD margins, above the actual choices.
// The tallest antlers and the contact shadows define a 1.04-unit band at 35°.
export function courtFrame(aspect: number, height: number, choicesTop: number | null, base: number) {
  const visible = THREE.MathUtils.clamp(choicesTop ?? .65 * height, 1, Math.max(1, height));
  const fitWidth = 2.5 * height / Math.max(1, aspect * height - 124);
  const fitHeight = 1.04 * height / (2 * Math.max(1, visible - 18));
  const halfHeight = Math.min(4, Math.max(base, fitWidth, fitHeight));
  const focus = new THREE.Vector3(COURT.player.x, 0, COURT.player.z);
  focus.x -= .27 * Math.SQRT1_2; focus.z += .27 * Math.SQRT1_2;
  focus.addScaledVector(VIEW_UP, .345 - halfHeight * (1 - visible / Math.max(1, height)));
  return { focus, halfHeight };
}

function track(from: Vec2, ...stops: Vec2[]) {
  const curve = new THREE.SplineCurve([from, ...stops].map(at => new THREE.Vector2(at.x, at.z)));
  curve.arcLengthDivisions = 72;
  const sample = new THREE.Vector2();
  return (t: number) => curve.getPointAt(t - .82 * Math.sin(t * 2 * Math.PI) / (2 * Math.PI), sample);
}

/** Through the two lights flanking the inlay. The outer guests clear their
 * neighbours first, then draw level with the child. Demi takes the inside. */
export function festivalStroll(id: Guest) {
  const left = id === "C" || id === "D";
  const outer = id === "C" || id === "B";
  const side = left ? -1 : 1;
  const p = left ? .73 : -.05;
  const g = left ? -.56 : .83;
  const strides = outer ? [floor(side * 1.87, .83), floor(side * 1.17, .73)] : [];
  const guardian = track(COURT[id], ...strides, floor(g, .35), floor(g, -.4), floor(g - .1, -1.02));
  const child = track(COURT.player, floor(p, .33), floor(p, -.42), floor(p - .12, -1.12));
  const puppy = track(COURT.dog, floor(p - .47, .44), floor(p - .55, -.4), floor(p - .65, -.81));
  const duration = outer ? 2.76 : 2.24;
  let time = 0;
  const progress = (delay: number) => Math.max(0, time - delay) / (duration - delay);
  return {
    id, duration,
    step(dt: number) {
      time = Math.min(duration, time + dt);
      const delay = outer ? .48 : .05;
      return { guest: guardian(progress(0)), hero: child(progress(delay)), dog: puppy(progress(delay + .12)), arrived: time === duration };
    },
  };
}
