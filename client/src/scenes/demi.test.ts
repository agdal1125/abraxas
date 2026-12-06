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

it("draws the white puppy as one painted card that keeps facing the camera", () => {
  const demi = new Demi({ x: 0, z: 0 });
  const cards: THREE.Mesh[] = [];
  demi.object.traverse(child => { if (child instanceof THREE.Mesh && child.name === "sprite-demi") cards.push(child); });
  expect(cards).toHaveLength(1);
  demi.setMode("follow", { x: 0, z: 0 });
  demi.object.rotation.y = 1.3;
  demi.update({ x: 0, z: 0 }, .1);
  // The card's world yaw is the camera's (+x+z diagonal) whatever way Demi faces.
  const yaw = new THREE.Euler().setFromQuaternion(cards[0]!.getWorldQuaternion(new THREE.Quaternion()), "YXZ").y;
  expect(yaw).toBeCloseTo(Math.PI / 4, 5);
});

it("uses follow hysteresis (0.50 start / 0.36 stop) without flickering walk/idle or heading", () => {
  const demi = new Demi({ x: 0, z: 0 });
  demi.setMode("follow", { x: 0, z: 0 });
  // Advance player up to 0.44 (< 0.50 start threshold): Demi waits in place.
  for (let i = 1; i <= 11; i++) demi.update({ x: i * .04, z: 0 }, .05);
  expect(demi.object.position.x).toBe(0);

  // Advance player past 0.50: Demi starts following and continues past 0.45 down toward 0.36.
  demi.update({ x: .52, z: 0 }, .05);
  const afterStart = demi.object.position.x;
  expect(afterStart).toBeGreaterThan(0);

  // Walk steadily until Demi closes within 0.36, checking it never alternates stop/go mid-approach.
  let stoppedAt = -1;
  for (let i = 0; i < 15; i++) {
    const before = demi.object.position.x;
    demi.update({ x: .52, z: 0 }, .05);
    const moved = demi.object.position.x - before > 1e-4;
    if (!moved && stoppedAt === -1) stoppedAt = .52 - demi.object.position.x;
    if (stoppedAt !== -1) expect(moved).toBe(false);
  }
  expect(stoppedAt).toBeLessThanOrEqual(.36 + 1e-6);

  // Tiny movement noise < 0.005 does not snap heading.
  const headingBefore = demi.object.rotation.y;
  demi.walkTo({ x: demi.object.position.x, z: demi.object.position.z + .002 });
  expect(demi.object.rotation.y).toBe(headingBefore);
});
