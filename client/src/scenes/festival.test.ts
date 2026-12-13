import { expect, test } from "vitest";
import * as THREE from "three";
import map from "../../../content/world/village.json";
import { courtFrame, COURT, festivalStroll, GUESTS } from "./festival";
import { VIEW_UP } from "./feedback";
import { SPRITES } from "./sprite-figure";

const spot = (at: {x: number; z: number}) => new THREE.Vector2(at.x, at.z);

test.each(GUESTS)("the child, dog and %s clear each other, the two lamps and the guests who stay", id => {
  const lamps = [new THREE.Vector2(-.86, .64), spot(map.props.find(p => p.id === "plaza-light-flower")!)];
  const others = GUESTS.filter(other => other !== id).map(other => spot(COURT[other]));
  const stroll = festivalStroll(id);
  const start = stroll.step(0);
  expect(start.hero).toEqual(spot(COURT.player));
  expect(start.dog).toEqual(spot(COURT.dog));
  expect(start.guest).toEqual(spot(COURT[id]));
  let closest = Infinity, clearance = Infinity, fastest = 0;
  const feet = [start.hero, start.dog, start.guest];
  const previous = feet.map(p => p.clone());
  let frame = start;
  for (let i = 0; i < 3 * 60 && !frame.arrived; i++) {
    frame = stroll.step(1 / 60);
    for (const [index, foot] of feet.entries()) {
      for (const other of feet) if (other !== foot) closest = Math.min(closest, foot.distanceTo(other));
      for (const fixture of [...lamps, ...others]) clearance = Math.min(clearance, foot.distanceTo(fixture));
      fastest = Math.max(fastest, 60 * previous[index]!.distanceTo(foot));
      previous[index]!.copy(foot);
    }
  }
  expect(frame.arrived).toBe(true);
  expect(closest).toBeGreaterThan(.45);
  expect(clearance).toBeGreaterThan(.46);
  expect(fastest).toBeLessThan(2.45);
  expect(frame).toEqual(festivalStroll(id).step(Infinity));
  expect(frame.hero.distanceTo(spot(COURT.player))).toBeGreaterThan(2.3);
  expect(frame.hero.length()).toBeGreaterThan(1); // Sola returns to the centre on leaving.
});

test.each([
  [480, 320, 69], [568, 320, 86], [740, 360, 122], [844, 390, 137], [960, 540, 200], [1280, 720, 270],
])("the four guardians stay clear of the HUD and the choices on %ix%i", (width, height, top) => {
  const { focus, halfHeight } = courtFrame(width / height, height, top, 1.16);
  const right = new THREE.Vector3(1, 0, -1).normalize();
  const px = height / (2 * halfHeight);
  const ranges = GUESTS.map(id => {
    const at = COURT[id], sprite = SPRITES["char-" + id.toLowerCase()]!;
    const relative = new THREE.Vector3(at.x, 0, at.z).sub(focus);
    const x = width / 2 + px * relative.dot(right), y = height / 2 - px * relative.dot(VIEW_UP);
    const radius = px * sprite.height * sprite.aspect * .5;
    expect(y - sprite.height * VIEW_UP.y * px).toBeGreaterThan(6);
    expect(y).toBeLessThan(top - 6);
    expect(x + radius).toBeLessThan(width - 56);
    expect(x - radius).toBeGreaterThan(56);
    return [x - radius, x + radius] as const;
  }).sort((a, b) => a[0] - b[0]);
  for (let i = 1; i < ranges.length; i++) expect(ranges[i]![0]).toBeGreaterThanOrEqual(ranges[i-1]![1]);
});
