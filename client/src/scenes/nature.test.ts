import { expect, it } from "vitest";
import * as THREE from "three";
import { GroundSampler, blocked } from "./nature-grass";
import { Birds } from "./nature-fauna";
import { LanternLight } from "./lantern-light";
import { meadowFeet, pathFeet, reveal, REVEAL_SLOTS, updateReveal } from "./nature-reveal";

function quad(x0: number, x1: number, y: number, rgb: [number, number, number]): THREE.Mesh {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute([x0, y, -2, x0, y, 2, x1, y, -2, x1, y, 2], 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(Array(4).fill(rgb).flat(), 3));
  geometry.setIndex([0, 1, 2, 2, 1, 3]);
  return new THREE.Mesh(geometry);
}

it("finds walkable grass in the terrain mesh and keeps off paths, water, and the edge of a patch", () => {
  const terrain = new THREE.Group();
  terrain.add(quad(-2, 0, 0, [.2, .36, .14]), quad(.5, 1.5, 0, [.49, .27, .11]), quad(2, 3, -.08, [.36, .67, .63]));
  const ground = new GroundSampler(terrain);
  expect(ground.grass(-1, 0)).toBe(true);
  expect(ground.grass(-.04, 0)).toBe(false); // one cell of margin at the patch edge
  expect(ground.grass(1, 0)).toBe(false); // path color
  expect(ground.grass(2.5, 0)).toBe(false); // water level
  expect(ground.grass(10, 0)).toBe(false); // outside the terrain
  expect(ground.height(2.5, 0)).toBeCloseTo(-.08);
});

it("treats rotated boxes and circles as blocked within the margin", () => {
  const colliders = [{ type: "circle" as const, x: 0, z: 0, radius: .3 }, { type: "box" as const, x: 4, z: 0, halfX: 1, halfZ: .1, rot: Math.PI / 2 }];
  expect(blocked(.35, 0, colliders, .1)).toBe(true);
  expect(blocked(.5, 0, colliders, .1)).toBe(false);
  // Rotated 90 degrees, the box is long along z: it blocks (4, .9) but not (4.9, 0).
  expect(blocked(4, .9, colliders, .05)).toBe(true);
  expect(blocked(4.9, 0, colliders, .05)).toBe(false);
});

it("parts short grass for Demi even in a crowd and releases every empty slot when the pair leaves", () => {
  const camera = new THREE.OrthographicCamera(), player = new THREE.Vector3(1, 0, -1);
  camera.position.set(6, 4, 6); camera.lookAt(player);
  const pup = new THREE.Vector3(2, 0, -1), others = Array.from({ length: 16 }, (_, i) => new THREE.Vector3(1, 0, i - .9));
  updateReveal([player, pup, ...others], player, camera);
  expect(pathFeet.value.map(p => p.toArray())).toEqual([[1, -1], [2, -1]]);
  expect(meadowFeet.value[1]!.toArray()).toEqual([1, -.9]);
  expect(meadowFeet.value.some(p => p.x === 2 && p.y === -1)).toBe(true);
  updateReveal([player], player, camera);
  for (const feet of [pathFeet, meadowFeet]) {
    expect(feet.value[0]!.toArray()).toEqual([1, -1]);
    expect(feet.value.slice(1).every(p => p.length() > 100)).toBe(true);
  }
});

it("shares the foreground cutout with the lantern halos and keeps the travelling pair in a crowd", () => {
  const scene = new THREE.Scene(), lights = new LanternLight();
  lights.lamp(-.86, .66, .64, .69, "#ffb641");
  lights.build(scene);
  const pass = scene.getObjectByName("lantern-light") as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  expect(pass.material.uniforms.uReveal).toBe(reveal.uReveal);
  const player = new THREE.Vector3(), dog = new THREE.Vector3(-1.23, 0, .27);
  const crowd = Array.from({ length: 16 }, (_, i) => new THREE.Vector3(i * .05, 0, .5));
  const camera = new THREE.OrthographicCamera();
  updateReveal([player, dog, ...crowd], player, camera);
  const slots = reveal.uReveal.value;
  expect(slots.filter(p => p.w === 1)).toHaveLength(REVEAL_SLOTS);
  expect(slots.some(p => p.x === dog.x && p.z === dog.z && p.w === 1)).toBe(true);
  updateReveal([player], player, camera);
  expect(slots.slice(1).every(p => p.w === 0)).toBe(true);
});

it("startles perched birds by distance alone, and not at all under reduced motion", () => {
  const ground = { grass: () => true, height: () => 0 } as unknown as GroundSampler;
  const camera = new THREE.OrthographicCamera(-3, 3, 2, -2, .1, 100);
  camera.position.set(10, 10, 10); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
  const birds = new Birds(new THREE.Scene(), ground, [], [{ x: 0, z: 0 }]);
  expect(birds.perchedCount).toBe(1);
  const home = (birds as unknown as { resting: { home: THREE.Vector3 }[] }).resting[0]!.home;
  birds.update(.016, new THREE.Vector3(home.x + 5, 0, home.z), camera, true);
  expect(birds.perchedCount).toBe(1);
  birds.update(.016, new THREE.Vector3(home.x + 1, 0, home.z), camera, false);
  expect(birds.perchedCount).toBe(1);
  birds.update(.016, new THREE.Vector3(home.x + 1, 0, home.z), camera, true);
  expect(birds.perchedCount).toBe(0);
  expect(birds.flyingCount).toBe(1);
});

it("keeps the passing flock above the two-shot and away from faces on a zoom", () => {
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-3.6, 3.6, 1.82, -1.82, .1, 100);
  const ground = { grass: () => true, height: () => 0 } as unknown as GroundSampler;
  const birds = new Birds(scene, ground, [], []);
  const mesh = scene.getObjectByName("birds") as THREE.InstancedMesh;
  const matrix = new THREE.Matrix4(), point = new THREE.Vector3();
  camera.position.set(10, 9.9, 10); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
  birds.summonFlock(camera);
  let crossed = false;
  for (let i = 0; i < 200; i++) {
    camera.zoom = i >= 120 ? 1.23 : 1;
    camera.updateProjectionMatrix();
    birds.update(1 / 60, new THREE.Vector3(), camera, true);
    for (let j = 0; j < mesh.count; j++) {
      mesh.getMatrixAt(j, matrix);
      if (!matrix.determinant()) continue;
      point.setFromMatrixPosition(matrix).project(camera);
      if (Math.abs(point.x) > .5) continue;
      crossed = true;
      expect(point.y).toBeGreaterThan(.48);
    }
  }
  expect(crossed).toBe(true);
});
