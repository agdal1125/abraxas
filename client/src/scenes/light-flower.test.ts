import { describe, expect, it } from "vitest";
import { breath, BREATH_SECONDS, moteCount, MOTES } from "./light-flower";

describe("light flower", () => {
  it("breathes slowly between 0 and 1, starting dim", () => {
    expect(breath(0)).toBeCloseTo(0);
    expect(breath(BREATH_SECONDS / 2)).toBeCloseTo(1);
    expect(breath(BREATH_SECONDS)).toBeCloseTo(0);
    expect(BREATH_SECONDS).toBeGreaterThanOrEqual(2);
  });

  it("keeps fewer motes on lower quality steps", () => {
    expect(moteCount(1)).toBe(MOTES);
    expect(moteCount(.8)).toBeLessThan(MOTES);
    expect(moteCount(.65)).toBeLessThan(moteCount(.8));
    expect(moteCount(.65)).toBeGreaterThan(0);
  });
});
