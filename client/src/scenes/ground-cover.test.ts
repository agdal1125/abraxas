import { expect, it } from "vitest";
import * as THREE from "three";
import { GroundCover } from "./ground-cover";

it("draws exactly the placed pieces three would have drawn, with their own matrices, as the view moves", () => {
  const scene = new THREE.Scene(), cover = new GroundCover(scene);
  const geometry = new THREE.ConeGeometry(.2, .4), material = new THREE.MeshLambertMaterial();
  const placed: THREE.Mesh[] = [];
  for (let x = -12; x <= 12; x += 1.5) for (let z = -12; z <= 12; z += 1.5) {
    // A placed prop is a root with the model's mesh one level down, as GLTF scenes are.
    const root = new THREE.Group(), mesh = new THREE.Mesh(geometry, material);
    mesh.position.y = .2; root.add(mesh); root.position.set(x, 0, z); root.rotation.y = x * z; root.scale.setScalar(1 + (x + 12) / 48);
    root.updateMatrixWorld(true); cover.add(root); placed.push(mesh);
  }
  cover.build();
  const camera = new THREE.OrthographicCamera(-4, 4, 2, -2, .1, 100), frustum = new THREE.Frustum(), at = new THREE.Matrix4();
  const instanced = scene.children.find(child => child instanceof THREE.InstancedMesh) as THREE.InstancedMesh;
  expect(scene.children).toHaveLength(1);
  for (const [x, z] of [[0, 0], [3, -5], [-8, 6], [3, -5]] as const) {
    camera.position.set(x + 10, 9.9, z + 10); camera.lookAt(x, 0, z); camera.updateMatrixWorld(); camera.updateProjectionMatrix();
    cover.update(camera);
    frustum.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    // Float32 on both sides: the GPU receives a lone mesh's model matrix as float32 too.
    const expected = placed.filter(mesh => frustum.intersectsObject(mesh)).map(mesh => mesh.matrixWorld.elements.map(Math.fround).join());
    const drawn = Array.from({ length: instanced.count }, (_, i) => { instanced.getMatrixAt(i, at); return at.elements.join(); });
    expect(expected.length).toBeGreaterThan(3);
    expect(expected.length).toBeLessThan(placed.length);
    expect(drawn.sort()).toEqual(expected.sort());
  }
});
