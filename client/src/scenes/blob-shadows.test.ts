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

const { SpriteFigure, CARD_NARROW, FOOT_SPACING } = await import("./sprite-figure");

function standing(key: string, reduce: boolean) {
  vi.stubGlobal("window", { matchMedia: () => ({ matches: reduce }) });
  const scene = new THREE.Scene(), blobs = new BlobShadows(scene, 1);
  const owner = new THREE.Group(), figure = new SpriteFigure(key);
  scene.add(owner); owner.add(figure.object); figure.mesh.visible = true;
  blobs.add(owner, 1, figure);
  const stamp = (index: number) => {
    const m = new THREE.Matrix4(); blobs.mesh.getMatrixAt(index, m);
    return new THREE.Vector3().setFromMatrixPosition(m).applyAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 4);
  };
  return { scene, owner, figure, blobs, stamp };
}

it("mirrors the hoof pools with the printed view and keeps a raised hoof off the paving", () => {
  const { scene, figure, blobs, stamp } = standing("char-a", true);
  figure.keepsake = { right: false, raised: false };
  figure.update(.1); blobs.update();
  expect(scene.children.filter(c => c instanceof THREE.InstancedMesh)).toHaveLength(1);
  expect(blobs.mesh.count).toBe(5); // body and four legs
  const far = stamp(1), near = stamp(2);
  expect(far.x).toBeLessThan(near.x);
  expect(far.z).toBeLessThan(near.z);
  expect(far.y).toBeCloseTo(near.y, 6);
  figure.keepsake.right = true; figure.update(.1); blobs.update();
  expect(stamp(1).x).toBeCloseTo(-far.x, 6);
  expect(stamp(1).z).toBeCloseTo(far.z, 6);
  figure.keepsake.raised = true; figure.update(.1); blobs.update();
  expect(blobs.mesh.count).toBe(4);
  figure.object.visible = false; blobs.update();
  expect(blobs.mesh.count).toBe(1);
});

it("puts the child's shadow under the supporting foot and leaves only the broad pool on a hop", () => {
  const { owner, figure, blobs, stamp } = standing("player", false);
  owner.rotation.y = Math.PI / 4;
  figure.play("walk"); figure.move(0); figure.update(.1); blobs.update();
  expect(blobs.mesh.count).toBe(2);
  expect(stamp(1).x).toBeCloseTo((125 / 196 - .5) * figure.mesh.geometry.parameters.width * CARD_NARROW, 3);
  figure.move(FOOT_SPACING); figure.update(.1); blobs.update();
  expect(stamp(1).x).toBeLessThan(0);
  figure.hop = .09; figure.update(.1); blobs.update();
  expect(blobs.mesh.count).toBe(1);
});

it("changes to the puppy's seated paw marks and drops all of them with a hidden parent", () => {
  const { owner, figure, blobs } = standing("demi", true);
  owner.rotation.y = Math.PI / 4 + Math.PI / 2;
  figure.update(.1); blobs.update();
  expect(blobs.mesh.count).toBe(3);
  figure.seated = true; figure.update(.1); blobs.update();
  expect(blobs.mesh.count).toBe(4);
  owner.visible = false; blobs.update();
  expect(blobs.mesh.count).toBe(1);
});
