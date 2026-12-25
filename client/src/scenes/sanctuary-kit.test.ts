import { expect, it } from "vitest";
import * as THREE from "three";
import { awningStrip, batch, gem, lathe, slab, spread, tiledSpire } from "./sanctuary-kit";
import { SUN_DIRECTION } from "./light-rig";

const shapes: [string, THREE.BufferGeometry][] = [
  ["lathe", lathe([[0, .1], [.05, .1], [.08, .02], [.04, -.1], [0, -.1]])], ["slab", slab(.4, .1, .2)],
  ["gem", gem(.1, 2)], ["cut gem", gem(.1, 1.2, .5)], ["spire", tiledSpire(.1, .5, .6)], ["awning", awningStrip(.15, 1)], ["far awning", awningStrip(.15, -1)],
];

it.each(shapes)("turns every face of a %s the way its normals point, so none renders black or vanishes", (_, shape) => {
  const geometry = shape.index ? shape.toNonIndexed() : shape, position = geometry.getAttribute("position"), normal = geometry.getAttribute("normal");
  const [a, b, c, n, mean] = Array.from({ length: 5 }, () => new THREE.Vector3()) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];
  for (let i = 0; i < position.count; i += 3) {
    a.fromBufferAttribute(position, i); b.fromBufferAttribute(position, i + 1).sub(a); c.fromBufferAttribute(position, i + 2).sub(a);
    mean.set(0, 0, 0);
    for (let k = 0; k < 3; k++) { expect(n.fromBufferAttribute(normal, i + k).length()).toBeCloseTo(1); mean.add(n); }
    expect(b.cross(c).dot(mean)).toBeGreaterThan(-1e-9);
  }
});

// The tiles of a spire lie on a closed body of their own, so they are left out.
it.each(shapes.filter(([name]) => name !== "spire"))("lets a %s block the sun at any turn, though the shadow pass only draws faces turned away from it", (_, shape) => {
  const mesh = new THREE.Mesh(shape, new THREE.MeshBasicMaterial({ side: THREE.BackSide })), centre = new THREE.Vector3();
  for (let turn = 0; turn < 8; turn++) {
    mesh.rotation.y = turn * Math.PI / 4 + .1; mesh.updateMatrixWorld(true);
    new THREE.Box3().setFromObject(mesh).getCenter(centre);
    const ray = new THREE.Raycaster(centre.addScaledVector(SUN_DIRECTION, 5), SUN_DIRECTION.clone().negate());
    expect(ray.intersectObject(mesh).length).toBeGreaterThan(0);
  }
});

it("splits fixtures that stand far apart so a view can skip the ones outside it, without losing any", () => {
  const fixtures = spread();
  for (const x of [-20, 1, 2, 20]) fixtures.add(slab(.2, .2, .2), "#ffffff", x, 0, 1);
  const meshes = fixtures.meshes(), corners = meshes.map(mesh => mesh.geometry.getAttribute("position").count);
  expect(meshes).toHaveLength(3);
  expect(corners.reduce((sum, count) => sum + count)).toBe(4 * slab(.2, .2, .2).getAttribute("position").count);
  for (const { geometry } of meshes) { geometry.computeBoundingSphere(); expect(geometry.boundingSphere!.radius).toBeLessThan(9); }
});

it("counts unlit vertices in drawing order, so a star can be revealed part by part", () => {
  const stars = batch(false);
  stars.add(gem(.1, 1), "#ffffff", 0, 0, 0);
  const first = stars.count();
  stars.add(slab(.1, .1, .1), "#ffe393", 1, 0, 0);
  const mesh = stars.mesh(), position = mesh.geometry.getAttribute("position");
  expect(mesh.geometry.index).toBeNull();
  expect(position.count).toBe(stars.count());
  for (let i = 0; i < position.count; i++) expect(position.getX(i) > .5).toBe(i >= first);
});
