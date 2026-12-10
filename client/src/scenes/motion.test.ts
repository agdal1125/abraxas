import { expect, it } from "vitest";
import { angleBetween, arrivalPace, pathLength, paceToward, SLOW_DOWN_SECONDS, SLOW_FLOOR, SLOW_ZONE, SPEED_UP_SECONDS, smoothDamp, turnToward } from "./motion";

/** Seconds and distance of a straight 1.4 u/s walk that eases in and slows into its end, stepped at `fps`. */
function walk(length: number, fps: number, ease: boolean): { seconds: number; peak: number } {
  const dt = 1 / fps;
  let at = 0, pace = ease ? 0 : 1, seconds = 0, peak = 0;
  while (at < length - 1e-9 && seconds < 20) {
    pace = ease ? Math.min(paceToward(pace, 1, dt), arrivalPace(length - at)) : 1;
    at = Math.min(length, at + 1.4 * dt * pace); seconds += dt; peak = Math.max(peak, pace);
  }
  return { seconds, peak };
}

it("climbs to full speed and brakes to a stop in fixed times, whatever the frame rate", () => {
  for (const fps of [20, 30, 60, 144]) {
    let pace = 0, t = 0;
    while (pace < 1) { pace = paceToward(pace, 1, 1 / fps); t += 1 / fps; }
    expect(t, `up at ${fps} fps`).toBeGreaterThanOrEqual(SPEED_UP_SECONDS - 1e-9);
    expect(t, `up at ${fps} fps`).toBeLessThan(SPEED_UP_SECONDS + 1 / fps + 1e-9);
    t = 0;
    while (pace > 0) { pace = paceToward(pace, 0, 1 / fps); t += 1 / fps; }
    expect(t, `down at ${fps} fps`).toBeLessThan(SLOW_DOWN_SECONDS + 1 / fps + 1e-9);
  }
  expect(paceToward(.5, .5, .1)).toBe(.5);
});

it("slows only inside the last stretch of a walk and never below the floor", () => {
  expect(arrivalPace(5)).toBe(1);
  expect(arrivalPace(SLOW_ZONE)).toBe(1);
  expect(arrivalPace(SLOW_ZONE / 2)).toBeCloseTo(.5, 9);
  expect(arrivalPace(0)).toBe(SLOW_FLOOR);
  expect(pathLength({ x: 0, z: 0 }, [{ x: 3, z: 0 }, { x: 3, z: 4 }])).toBe(7);
  expect(pathLength({ x: 1, z: 1 }, [])).toBe(0);
});

it("costs a walk only a fraction of a second, and finishes at any frame rate", () => {
  for (const fps of [20, 30, 60]) {
    for (const length of [.5, 2, 8]) {
      const plain = walk(length, fps, false), eased = walk(length, fps, true);
      expect(eased.seconds - plain.seconds, `${length} u at ${fps} fps`).toBeGreaterThan(0);
      expect(eased.seconds - plain.seconds, `${length} u at ${fps} fps`).toBeLessThan(.4);
    }
  }
  // A walk shorter than the slow zone never reaches full speed, and never stalls either.
  expect(walk(.1, 60, true).peak).toBeLessThan(1);
});

it("follows a jumped target without a lurch and keeps the speed it already had", () => {
  for (const fps of [30, 60]) {
    let value = 0, velocity = 0, top = 0;
    for (let i = 0; i < fps * 3; i++) { [value, velocity] = smoothDamp(value, 3, velocity, .2, 1 / fps); top = Math.max(top, velocity); }
    expect(value).toBeCloseTo(3, 2);
    // A first-frame exponential follow at rate 5 would start at 15 u/s; this starts from rest and peaks lower.
    expect(top).toBeLessThan(12);
  }
  expect(smoothDamp(0, 10, 1.4, .2, 1 / 60)[1]).toBeGreaterThan(1.4);
});

it("turns the short way, quickly at first and settling in, at any frame rate", () => {
  expect(angleBetween(3, -3)).toBeCloseTo(2 * Math.PI - 6, 9);
  expect(angleBetween(0, Math.PI / 2)).toBeCloseTo(Math.PI / 2, 9);
  for (const fps of [20, 60, 144]) {
    let heading = 0, t = 0, big = 0;
    while (Math.abs(angleBetween(heading, Math.PI)) > 1e-3 && t < 2) {
      const before = heading; heading = turnToward(heading, Math.PI, 1 / fps); t += 1 / fps;
      if (t < .1) big = Math.max(big, Math.abs(heading - before) * fps);
    }
    // A half turn takes a fraction of a second: not a snap, not a drag.
    expect(t, `${fps} fps`).toBeGreaterThan(.12); expect(t, `${fps} fps`).toBeLessThan(.45);
    expect(big, `${fps} fps`).toBeGreaterThan(8);
  }
  // Across the +-PI seam it goes the short way instead of unwinding.
  const across = turnToward(3.0, -3.0, .05);
  expect(across).toBeGreaterThan(3.0);
  expect(turnToward(1, 1, .1)).toBe(1);
});
