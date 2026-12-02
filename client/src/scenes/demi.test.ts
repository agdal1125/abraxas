import { expect, it } from "vitest";
import * as THREE from "three";
import { Demi, whitenPlayer } from "./demi";

it("keeps a stationary pose during sit and gate modes", () => {
  const demi = new Demi({ x: 0, z: 0 });
  demi.setMode("sit", { x: 0, z: 0 });
  const before = demi.object.rotation.y;
  demi.update({ x: 1, z: 0 }, 1);
  expect(demi.object.rotation.y).toBe(before);
  expect(demi.object.position.x).toBe(0);
  demi.setMode("gate", { x: 1, z: 0 });
  demi.update({ x: 2, z: 0 }, 1);
  expect(demi.object.position.x).toBe(0);
});

it("follows recorded corners and resets after a teleport", () => {
  const demi = new Demi({ x: 0, z: 0 });
  demi.setMode("follow", { x: 0, z: 0 });
  for (let i = 1; i <= 10; i++) demi.update({ x: i / 10, z: 0 }, .1);
  for (let i = 1; i <= 10; i++) demi.update({ x: 1, z: i / 10 }, .1);
  expect(demi.object.position.x).toBeLessThanOrEqual(1);
  demi.reset({ x: 10, z: 10 });
  expect(demi.object.position.x).toBe(10);
  expect(demi.object.position.z).toBe(10);
});

it("stays put while held and comes back to following when released", () => {
  const demi = new Demi({ x: 0, z: 0 });
  demi.setMode("follow", { x: 0, z: 0 });
  demi.hold("pet");
  for (let i = 1; i <= 10; i++) demi.update({ x: i / 10, z: 0 }, .1);
  expect(demi.object.position.x).toBe(0);
  demi.release({ x: 1, z: 0 });
  for (let i = 1; i <= 10; i++) demi.update({ x: 1 + i / 10, z: 0 }, .1);
  expect(demi.object.position.x).toBeGreaterThan(0);
});

it("hides the petting starlight mote immediately on release", () => {
  const demi = new Demi({ x: 0, z: 0 });
  const spark = demi.object.children.find(child => child.renderOrder === 10)!;
  demi.hold("pet");
  demi.update({ x: 0, z: 0 }, .1);
  expect(spark.visible).toBe(true);
  demi.release({ x: 0, z: 0 });
  expect(spark.visible).toBe(false);
  demi.update({ x: 0, z: 0 }, .1);
  expect(spark.visible).toBe(false);
});

it("preserves cosmic player vertex colors without washing out night-sky or gold accents", () => {
  const geometry = new THREE.BufferGeometry();
  // Night-sky face (#241E38 linear ~ .018, .013, .039) and kintsugi gold (#F3D9A4 linear ~ .896, .694, .371)
  geometry.setAttribute("color", new THREE.Float32BufferAttribute([.018, .013, .039, .896, .694, .371], 3));
  const material = new THREE.MeshStandardMaterial({ vertexColors: true });
  const player = new THREE.Mesh(geometry, material), npc = new THREE.Mesh(geometry, material);
  whitenPlayer(player);
  const colors = player.geometry.getAttribute("color");
  expect(colors.getX(0)).toBeCloseTo(.018, 4);
  expect(colors.getY(0)).toBeCloseTo(.013, 4);
  expect(colors.getZ(0)).toBeCloseTo(.039, 4);
  expect(colors.getX(1)).toBeCloseTo(.896, 4);
  expect(colors.getY(1)).toBeCloseTo(.694, 4);
  expect(colors.getZ(1)).toBeCloseTo(.371, 4);
  expect(player.material).toBe(npc.material);
});

it("builds the astral foxlet spirit with twin-light palette, no collar, and phone-friendly triangle count", () => {
  const demi = new Demi({ x: 0, z: 0 });
  let triangles = 0;
  const hexes = new Set<string>();
  demi.object.traverse(child => {
    if (!(child instanceof THREE.Mesh)) return;
    expect(child.geometry).not.toBeInstanceOf(THREE.TorusGeometry);
    const geometry = child.geometry as THREE.BufferGeometry;
    triangles += (geometry.index?.count ?? geometry.getAttribute("position").count) / 3;
    const mat = child.material as THREE.MeshStandardMaterial | THREE.MeshBasicMaterial;
    if (mat.color) hexes.add(`#${mat.color.getHexString()}`);
  });
  // Twin-light astral foxlet palette: porcelain (#faf5ff), night-sky indigo (#4a3b8f), golden starlight (#ffe8a3)
  expect(hexes.has("#faf5ff")).toBe(true);
  expect(hexes.has("#4a3b8f")).toBe(true);
  expect(hexes.has("#ffe8a3")).toBe(true);
  // Puppy pink tongue (#f08aa2) is gone
  expect(hexes.has("#f08aa2")).toBe(false);
  expect(triangles).toBeLessThan(3000);
});
