import { expect, it } from "vitest";
import { surfaceAt, type FootingMap } from "./footing";

const map: FootingMap = {
  pathDistance: x => Math.abs(x - 5) / .45,
  bridges: [[{ x: -1, z: -1 }, { x: 1, z: -1 }, { x: 1, z: 1 }, { x: -1, z: 1 }]],
  yards: [{ x: 10, z: 0 }],
};

it("tells moss, star-sand and slab stone apart, with stone winning over sand", () => {
  expect(surfaceAt(20, 20, map)).toBe("moss");
  expect(surfaceAt(5.2, 3, map)).toBe("path");
  expect(surfaceAt(0, 0, map)).toBe("stone");
  expect(surfaceAt(10.5, 1, map)).toBe("stone");
  expect(surfaceAt(5, 0, { ...map, yards: [{ x: 5, z: 0 }] })).toBe("stone");
});
