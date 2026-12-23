import { expect, it } from "vitest";
import { measureQuiet, setMeasureQuiet, stepVoice, type Ground } from "./sfx";

const grounds: Ground[] = ["moss", "path", "stone"];

it("gives each ground its own footfall outside measurement quiet", () => {
  const voices = grounds.map(ground => JSON.stringify(stepVoice(ground, 0, false)));
  expect(new Set(voices).size).toBe(3);
});

it("keeps both feet low and soft on every surface", () => {
  for (const ground of grounds) for (const foot of [0, 1] as const) {
    const { center, gain, length } = stepVoice(ground, foot, false);
    expect(center).toBeLessThan(300);
    expect(gain).toBeLessThan(.55);
    expect(length).toBeGreaterThan(.09);
  }
});

it("plays one fixed footfall whatever the ground while measurement is quiet", () => {
  for (const side of [0, 1] as const) {
    const voices = grounds.map(ground => JSON.stringify(stepVoice(ground, side, true)));
    expect(new Set(voices).size).toBe(1);
  }
});

it("stays quiet while choices are open and for a few seconds after they close", () => {
  setMeasureQuiet(false, 0);
  expect(measureQuiet(1)).toBe(false);
  setMeasureQuiet(true, 10);
  expect(measureQuiet(5000)).toBe(true);
  setMeasureQuiet(false, 6000);
  expect(measureQuiet(6001)).toBe(true);
  expect(measureQuiet(6000 + 4000)).toBe(false);
});
