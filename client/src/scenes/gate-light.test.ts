import * as THREE from "three";
import { expect, it } from "vitest";
import { GateLight } from "./gate-light";

const hero = new THREE.Vector3(-7.56, 0, -13.24);
function setup() {
  const gate = new GateLight(new THREE.Vector3(-9, 0, -15.59));
  const shards = gate.group.children.find(child => child instanceof THREE.InstancedMesh)!;
  return { gate, shards };
}

it("holds the collected shards still during questions, then brings the last one home", () => {
  const { gate, shards } = setup();
  gate.show("gather", 11, hero, false);
  gate.update(2, false);
  expect(shards.count).toBe(11);
  const settled = shards.instanceMatrix.array.slice();
  gate.show("hold", 11, hero, false);
  gate.update(3, false);
  expect(shards.instanceMatrix.array).toEqual(settled);
  gate.show("release", 12, hero, false);
  expect(shards.count).toBe(12);
  const matrix = new THREE.Matrix4();
  const distance = () => {
    shards.getMatrixAt(0, matrix);
    return new THREE.Vector3().setFromMatrixPosition(matrix).add(gate.group.position).distanceTo(hero);
  };
  const start = distance();
  gate.update(1.1, false);
  expect(distance()).toBeLessThan(start);
  gate.update(1, false);
  expect(shards.visible).toBe(false);
});

it("skips the flight with reduced motion and does not replay it when the setting changes", () => {
  const { gate, shards } = setup();
  gate.show("gather", 11, hero, true);
  const still = shards.instanceMatrix.array.slice();
  gate.update(.2, false);
  expect(shards.instanceMatrix.array).toEqual(still);
  gate.show("release", 12, hero, true);
  expect(shards.visible).toBe(false);
  gate.show("gather", 11, hero, false);
  gate.update(.25, true);
  expect(shards.visible).toBe(true);
  expect(shards.instanceMatrix.array).toEqual(still);
});

it("lights the threshold the same for every player, holds it still during questions and adds no light", () => {
  const spill = (gate: GateLight) => (gate.group.getObjectByName("gate-spill") as THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>).material.uniforms;
  const { gate } = setup(), { gate: other } = setup();
  const both = () => { expect(spill(other)).toEqual(spill(gate)); return spill(gate).uOpen!.value as number; };
  for (const [target, count] of [[gate, 11], [other, 3]] as const) target.show("hold", count, hero, false);
  const held = both();
  gate.update(1, false); other.update(3, false);
  expect(both()).toBe(held);
  for (const [target, count] of [[gate, 12], [other, 4]] as const) { target.show("release", count, hero, false); target.update(.4, false); }
  const opening = both();
  expect(opening).toBeGreaterThan(held);
  // Reduced motion goes straight to the open state.
  gate.show("release", 12, hero, true);
  expect(spill(gate).uOpen!.value).toBe(1);
  gate.group.traverse(child => { expect(child).not.toBeInstanceOf(THREE.Light); });
});
