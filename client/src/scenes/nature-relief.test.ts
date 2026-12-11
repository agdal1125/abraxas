import { expect, it } from "vitest";
import { Relief } from "./nature-relief";

const outer = [{ x: -10, z: -10 }, { x: 10, z: -10 }, { x: 10, z: 10 }, { x: -10, z: 10 }];
// One straight path along z = 0, half a unit wide on each side.
const pathEdge = (_x: number, z: number) => Math.abs(z) - .5;

it("keeps paths, standing spots, and halls level while the open meadow rolls", () => {
  const spot = { x: 4, z: 5, r: .45, ramp: .8 };
  const relief = Relief.plan({ pathEdge, outer, bridges: [], flat: [spot] });
  expect(relief.list.length).toBeGreaterThan(10);
  let highest = 0;
  for (let x = -8; x <= 8; x += .25) {
    expect(relief.heightAt(x, 0)).toBe(0);
    expect(relief.heightAt(x, .5)).toBe(0);
    for (let z = 1; z <= 8; z += .25) highest = Math.max(highest, relief.heightAt(x, z));
  }
  expect(relief.heightAt(spot.x, spot.z)).toBe(0);
  expect(relief.heightAt(spot.x + .4, spot.z)).toBe(0);
  // Low enough to read as a meadow swell, not a hill: under half a character's height.
  expect(highest).toBeGreaterThan(.1);
  expect(highest).toBeLessThan(.5);
});

it("lays the same mounds for the same map", () => {
  const site = { pathEdge, outer, bridges: [], flat: [] };
  expect(Relief.plan(site).list).toEqual(Relief.plan(site).list);
});
