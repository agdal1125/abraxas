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

it("eases the destination ring out instead of cutting it, and brings it back at once", async () => {
  const { destinationFade } = await import("./tap-ring");
  expect(destinationFade(0, true, .016)).toBe(1);
  const mid = destinationFade(1, false, .09);
  expect(mid).toBeGreaterThan(0); expect(mid).toBeLessThan(1);
  expect(destinationFade(mid, false, .2)).toBe(0);
  expect(destinationFade(1, false, .016, true)).toBe(0);
});
