import { Group, Vector3 } from "three";
import { expect, it } from "vitest";
import map from "../../../content/world/village.json";
import { walkable } from "../core/world/move";
import { villageColliders } from "../core/world/test-world";
import { LakeCrossing } from "./lake-crossing";

it("passes on the dry bank with both carts clear of one another and holds still under reduced motion", () => {
  const dish = new Group(); dish.name = "dish";
  const scene = new LakeCrossing(dish, new Group());
  const clear = walkable(villageColliders(), map.bounds, .18);
  const positions = () => scene.group.children.flatMap(root =>
    [root, root.getObjectByName("dish")!].map(node => node.getWorldPosition(new Vector3())));
  expect(scene.group.visible).toBe(false);
  scene.start(false);
  const first = positions();
  for (let frame = 0; frame <= 72; frame++) {
    scene.update(1 / 30, false);
    const points = positions();
    for (const point of points) expect(clear(point, point), JSON.stringify(point)).toBe(true);
    for (const a of points.slice(0, 2)) for (const b of points.slice(2)) expect(a.distanceTo(b)).toBeGreaterThan(.34);
  }
  const last = positions();
  expect(Math.sign(last[0]!.x - last[2]!.x)).toBe(-Math.sign(first[0]!.x - first[2]!.x));
  scene.start(true);
  const still = positions();
  scene.update(2, true);
  expect(positions()).toEqual(still);
});
