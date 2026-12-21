import { expect, it, vi } from "vitest";
import * as THREE from "three";

// The disc texture is drawn on a 2D canvas, which the test environment does not have.
vi.stubGlobal("document", { createElement: () => ({ getContext: () => ({ createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} }) }) });
const { BlobShadows } = await import("./blob-shadows");

it("anchors the small contact shadow on the current step, even before a render", () => {
  const scene = new THREE.Scene(), blobs = new BlobShadows(scene), dog = new THREE.Group();
  scene.add(dog); blobs.add(dog, .64);
  dog.position.set(2, .1, -1); blobs.update();
  const at = new THREE.Matrix4(); blobs.mesh.getMatrixAt(0, at);
  expect(new THREE.Vector3().setFromMatrixPosition(at).distanceTo(new THREE.Vector3(2, .112, -1))).toBeLessThan(1e-6);
  expect(at.determinant()).toBeCloseTo(.64 ** 2);
});

it("turns the long axis with the paws and keeps the same sRGB texture when growing", () => {
  const scene = new THREE.Scene(), blobs = new BlobShadows(scene, 1), owner = new THREE.Group();
  const material = blobs.mesh.material as THREE.MeshBasicMaterial;
  expect(material.map!.colorSpace).toBe(THREE.SRGBColorSpace);
  expect(material.toneMapped).toBe(false);
  owner.rotation.y = Math.PI / 2;
  blobs.add(owner, .64, .93);
  blobs.add(new THREE.Group());
  blobs.update();
  expect(blobs.mesh.material).toBe(material);
  const matrix = new THREE.Matrix4(); blobs.mesh.getMatrixAt(0, matrix);
  expect(Math.abs(matrix.elements[4])).toBeCloseTo(.93);
  expect(Math.abs(matrix.elements[2])).toBeCloseTo(.64);
});

it("draws one disc per owner where its own child mesh used to be, and hides it with any hidden ancestor", () => {
  const scene = new THREE.Scene(), blobs = new BlobShadows(scene, 2), owners = [0, 1, 2].map(i => { const g = new THREE.Group(); g.position.set(i, 0, i * 2); g.rotation.y = i; scene.add(g); blobs.add(g); return g; });
  owners[1]!.visible = false; scene.updateMatrixWorld(true); blobs.update();
  expect(scene.children.filter(child => child instanceof THREE.InstancedMesh)).toHaveLength(1);
  expect(blobs.mesh.count).toBe(3);
  // The reference is the old per-character plane: a child of the owner, flat on the ground just above it.
  const plane = new THREE.Object3D(); plane.rotation.x = -Math.PI / 2; plane.position.y = .012; owners[2]!.add(plane); plane.updateMatrixWorld(true);
  const at = new THREE.Matrix4();
  blobs.mesh.getMatrixAt(2, at); at.elements.forEach((v, i) => expect(v).toBeCloseTo(plane.matrixWorld.elements[i]!, 6));
  blobs.mesh.getMatrixAt(1, at); expect(at.determinant()).toBe(0);
});
