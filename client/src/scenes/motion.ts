import type { Vec2 } from "../core/world/types";

/**
 * Rules for how a walker eases into and out of a walk and turns. They are pure so the village, Demi and the painted cards
 * share them, and none of them depends on the frame rate: each takes the seconds since the last frame.
 */

/** Seconds to go from standing to full walking speed, and back to standing. */
export const SPEED_UP_SECONDS = .14, SLOW_DOWN_SECONDS = .1;
/** A walk that is about to end starts slowing this far (world units) from its last point, and never slower than the floor. */
export const SLOW_ZONE = .22, SLOW_FLOOR = .3;
/** Exponential turn rate (1/s) and the slowest turn (radians/s) that still finishes. */
export const TURN_RATE = 11, TURN_FLOOR = 4.2;

/** Moves a pace (0 standing .. 1 full speed) toward the pace wanted, climbing and braking at their own rates. */
export function paceToward(pace: number, wanted: number, dt: number): number {
  const delta = wanted - pace;
  if (delta >= 0) return Math.min(wanted, pace + dt / SPEED_UP_SECONDS);
  return Math.max(wanted, pace - dt / SLOW_DOWN_SECONDS);
}

/** Highest pace allowed with this much walk left, so the walker slows into its last steps instead of stopping dead. */
export function arrivalPace(remaining: number): number {
  return Math.min(1, Math.max(SLOW_FLOOR, remaining / SLOW_ZONE));
}

/** Length of the walk left from `from` along `path`. */
export function pathLength(from: Vec2, path: readonly Vec2[]): number {
  let total = 0, at = from;
  for (const point of path) { total += Math.hypot(point.x - at.x, point.z - at.z); at = point; }
  return total;
}

/** Smallest signed angle that takes `from` to `to`, in -PI..PI. */
export function angleBetween(from: number, to: number): number {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

/**
 * Critically damped follow with a velocity of its own, so a target that jumps (a conversation framing the camera) starts the
 * move gently and one that is already moving keeps its speed. Returns the new value and velocity.
 */
export function smoothDamp(current: number, target: number, velocity: number, smoothTime: number, dt: number): [number, number] {
  const omega = 2 / smoothTime, x = omega * dt, decay = 1 / (1 + x + .48 * x * x + .235 * x * x * x);
  const change = current - target, temp = (velocity + omega * change) * dt;
  return [target + (change + temp) * decay, (velocity - omega * temp) * decay];
}

/** Turns `current` toward `target` the short way: fast while far off, easing in as it arrives, never stalling. */
export function turnToward(current: number, target: number, dt: number): number {
  const diff = angleBetween(current, target), size = Math.abs(diff);
  if (size < 1e-4) return target;
  const step = Math.min(size, Math.max(size * (1 - Math.exp(-TURN_RATE * dt)), TURN_FLOOR * dt));
  return current + Math.sign(diff) * step;
}
