import { expect, it } from "vitest";
import { tapRingAt } from "./tap-ring";

it("peaks early, then comes apart instead of only fading", () => {
  const peak = tapRingAt(.1, false);
  expect(peak.expand).toBeGreaterThan(1);
  expect(peak.erode).toBe(0);
  expect(peak.opacity).toBeCloseTo(.9);
  const late = tapRingAt(.27, false);
  // The lines have mostly parted and the stars shrunk while the ring is still fully opaque.
  expect(late.erode).toBeGreaterThan(.6);
  expect(late.star).toBeLessThan(peak.star);
  expect(late.opacity).toBeCloseTo(.9);
  expect(tapRingAt(.4, false).visible).toBe(false);
});

it("shows one still frame briefly when motion is reduced", () => {
  expect(tapRingAt(.1, true)).toEqual({ expand: 1, erode: 0, star: 1, opacity: .85, visible: true });
  expect(tapRingAt(.25, true).visible).toBe(false);
});
