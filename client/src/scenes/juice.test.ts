import { expect, it } from "vitest";
import * as THREE from "three";
import { MoteBursts, Pops } from "./juice";

it("uploads only the motes a burst starts and hides the pool once they fade", () => {
  const motes = new MoteBursts(new THREE.Scene());
  motes.update(.016);
  expect(motes.points.visible).toBe(false);
  motes.burst(new THREE.Vector3(1, .3, 2));
  const start = motes.points.geometry.getAttribute("aStart") as THREE.BufferAttribute;
  expect(start.updateRanges).toEqual([{ start: 0, count: 16 }]);
  motes.update(.1); expect(motes.points.visible).toBe(true);
  for (let i = 0; i < 60; i++) motes.update(1 / 60);
  expect(motes.points.visible).toBe(false);
});

it("reuses the oldest motes once the pool is full", () => {
  const motes = new MoteBursts(new THREE.Scene());
  for (let i = 0; i < 6; i++) motes.burst(new THREE.Vector3());
  const velocity = motes.points.geometry.getAttribute("aVelocity") as THREE.BufferAttribute;
  expect(velocity.updateRanges).toEqual([{ start: 80 * 3, count: 16 * 3 }]);
  motes.burst(new THREE.Vector3());
  expect(velocity.updateRanges).toEqual([{ start: 0, count: 16 * 3 }]);
});

it("hops a popped object without changing its shape, and sets it back down exactly", () => {
  const pops = new Pops(), object = new THREE.Object3D(); object.scale.setScalar(.7);
  pops.pop(object); pops.update(.1);
  expect(object.position.y).toBeGreaterThan(0); expect(object.scale.toArray()).toEqual([.7, .7, .7]);
  pops.pop(object); for (let i = 0; i < 30; i++) pops.update(1 / 60);
  expect(object.position.y).toBe(0); expect(object.scale.toArray()).toEqual([.7, .7, .7]);
});
