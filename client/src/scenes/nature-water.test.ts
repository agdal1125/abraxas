import { expect, it } from "vitest";
import * as THREE from "three";
import village from "../../../content/world/village.json";
import { LakeWater } from "./nature-water";

it("lights the upper face of each leaf and covers both sides of Mirror Lake", () => {
  const scene = new THREE.Scene();
  const water = new LakeWater(scene, village.bounds.holes[0]!, village.props.filter(p => p.asset.startsWith("water-")));
  water.update(0, false);
  const leaves = scene.getObjectByName("lake-pads") as THREE.InstancedMesh;
  const pos = leaves.geometry.getAttribute("position") as THREE.BufferAttribute;
  const triangle = new THREE.Triangle();
  for (let i = 0; i < pos.count; i += 3) {
    triangle.setFromAttributeAndIndices(pos, i, i + 1, i + 2);
    expect(triangle.getNormal(new THREE.Vector3()).y).toBeGreaterThan(.9);
  }
  const matrix = new THREE.Matrix4();
  const depth = Array.from({ length: leaves.count }, (_, i) => {
    leaves.getMatrixAt(i, matrix);
    return new THREE.Vector3().setFromMatrixPosition(matrix).z;
  });
  expect(Math.max(...depth) - Math.min(...depth)).toBeGreaterThan(3);
});

it("keeps ripples beneath the drifting flower and leaves dry reeds alone", () => {
  const scene = new THREE.Scene();
  const water = new LakeWater(scene, village.bounds.holes[0]!, []);
  const lily = new THREE.Object3D(), bank = new THREE.Object3D();
  lily.position.set(-6, 0, 10.39);
  bank.position.set(-8.55, .2, 11.71);
  water.adopt(bank, "water-reed");
  water.adopt(lily, "water-flower");
  const film = scene.getObjectByName("lake-film") as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  const ring: THREE.Vector3 = film.material.uniforms.uRings!.value[0];
  for (let i = 0; i < 10; i++) {
    water.update(1, true);
    expect([ring.x, ring.y]).toEqual([lily.position.x, lily.position.z]);
    expect(Math.abs(lily.position.y - film.position.y)).toBeLessThan(.01);
    expect(bank.position.toArray()).toEqual([-8.55, .2, 11.71]);
  }
  const still = lily.position.clone();
  water.update(5, false);
  expect(lily.position).toEqual(still);
});
