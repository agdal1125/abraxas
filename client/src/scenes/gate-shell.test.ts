import * as THREE from "three";
import { expect, test } from "vitest";
import { GateShell } from "./gate-shell";
import { LanternLight } from "./lantern-light";
import { VIEW_UP } from "./feedback";

function stage() {
  const scene = new THREE.Scene(), glow = new LanternLight();
  const shell = new GateShell(scene, glow, new THREE.Vector3(-9, 0, -15.6));
  glow.build(scene);
  const pieces = scene.getObjectByName("gate-shell") as THREE.InstancedMesh;
  const anchors = (scene.getObjectByName("lantern-light") as THREE.Mesh).geometry.getAttribute("anchor");
  const lit = () => Array.from({ length: 12 }, (_, i) => anchors.getW(i)).filter(n => n > 0).length;
  const player = new THREE.Vector3(-7.75, 0, -13.1), dog = player.clone().add(new THREE.Vector3(-.4, 0, .2));
  shell.setCount(11);
  shell.gather(player);
  return { shell, pieces, player, dog, lit };
}

test("the gate waits for the last piece and darkens while a choice is open", () => {
  const { shell, pieces, lit } = stage();
  expect(pieces.visible).toBe(false);
  shell.update(1.4, false, false);
  expect([pieces.count, lit()]).toEqual([11, 11]);
  shell.receive();
  shell.update(3, false, false);
  expect(lit()).toBe(11);
  shell.update(1, false, true);
  expect([pieces.visible, lit()]).toEqual([false, 0]);
  shell.update(1.5, false, false);
  expect(lit()).toBe(0);
  shell.setCount(12);
  shell.update(.3, false, false);
  expect([pieces.count, lit()]).toEqual([12, 12]);
  shell.receive();
  shell.update(1, false, false);
  shell.receive();
  shell.update(1.1, false, false);
  expect([pieces.visible, lit()]).toEqual([false, 0]);
});

test("reduced motion holds a still ring and clearing it leaves no light behind", () => {
  const { shell, pieces, lit, player } = stage();
  shell.update(.01, true, false);
  const before = pieces.instanceMatrix.array.slice();
  shell.update(.6, true, false);
  expect(pieces.instanceMatrix.array).toEqual(before);
  shell.setCount(12); shell.receive();
  shell.update(.4, true, false);
  expect(lit()).toBe(12);
  shell.update(.5, true, false);
  expect(lit()).toBe(0);
  shell.gather(player); shell.update(1.2, false, false);
  shell.clear(); shell.update(1, false, false);
  expect([pieces.visible, lit()]).toEqual([false, 0]);
});

test("the rim and both sets of feet fit above the caption from every approach", () => {
  const { shell, player, dog } = stage();
  for (let i = 0; i < 16; i++) {
    const step = new THREE.Vector3(Math.cos(i * Math.PI / 8), 0, Math.sin(i * Math.PI / 8)).multiplyScalar(.8);
    const p = player.clone().add(step), d = dog.clone().add(step);
    const { focus, halfHeight } = shell.frame(p, d, 1.16, false);
    const start = focus.dot(VIEW_UP);
    expect((shell.centre.dot(VIEW_UP) + 1.16 - start) / halfHeight).toBeLessThan(.914);
    expect((Math.min(p.dot(VIEW_UP), d.dot(VIEW_UP)) - start) / halfHeight).toBeGreaterThan(-.2);
  }
});
