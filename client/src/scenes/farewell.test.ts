import { expect, test } from "vitest";
import map from "../../../content/world/village.json";
import { farewellLeg, visits } from "./farewell";
import { COURT } from "./festival";

const start = map.zones["ending-player"];
const puppy = { x: start.x - .41, z: start.z + .24 };

test.each([12, 60, 144])("both sets of feet stay apart and finish beside the guest at %i fps", fps => {
  let p = start, d = puppy, closest = Infinity;
  for (const id of visits) {
    const curve = farewellLeg(id, p, d);
    let arrived = false;
    for (let frame = 0; frame < fps * 3; frame++) {
      arrived = curve.step(1 / fps);
      p = { x: curve.hero.x, z: curve.hero.y };
      d = { x: curve.dog.x, z: curve.dog.y };
      closest = Math.min(closest, Math.hypot(d.x - p.x, d.z - p.z));
      if (arrived) break;
    }
    expect(arrived).toBe(true);
    if (id === "home") continue;
    const guest = map.zones[`ending-${id}`];
    expect(Math.hypot(p.x - guest.x, p.z - guest.z)).toBeLessThan(1);
    expect(Math.abs((p.x - guest.x) - (p.z - guest.z)) * Math.SQRT1_2).toBeGreaterThan(.7);
  }
  expect(closest).toBeGreaterThan(.39);
  expect(p.x).toBeCloseTo(COURT.player.x);
  expect(p.z).toBeCloseTo(COURT.player.z);
  expect(d.x).toBeCloseTo(COURT.dog.x);
  expect(d.z).toBeCloseTo(COURT.dog.z);
});

test("a cut goes to exactly the same stop without playing the motion", () => {
  for (const id of visits) {
    const cut = farewellLeg(id, start, puppy), walk = farewellLeg(id, start, puppy);
    expect(cut.step(Infinity)).toBe(true);
    expect(walk.step(walk.duration)).toBe(true);
    expect(cut.hero).toEqual(walk.hero);
    expect(cut.dog).toEqual(walk.dog);
  }
});
