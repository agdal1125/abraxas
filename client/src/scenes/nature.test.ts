import { expect, it } from "vitest";
import * as THREE from "three";
import { GroundSampler, blocked, tuftGeometry } from "./nature-grass";
import { Birds } from "./nature-fauna";
import { Backdrop } from "./nature-backdrop";
import { applyReveal } from "./nature-reveal";
import { LakeWater } from "./nature-water";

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

it("keeps the flock in one draw with separated silhouettes", () => {
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-3, 3, 2, -2, .1, 100);
  camera.position.set(10, 10, 10); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
  const birds = new Birds(scene, {} as GroundSampler, [], []);
  birds.summonFlock(camera);
  birds.update(.016, new THREE.Vector3(), camera, true);
  const flock = scene.getObjectByName("birds") as THREE.InstancedMesh;
  expect(flock.geometry.getAttribute("position").count / 3).toBeLessThanOrEqual(110);
  const points = Array.from({ length: birds.flyingCount }, (_, i) => {
    const matrix = new THREE.Matrix4(); flock.getMatrixAt(i, matrix);
    return new THREE.Vector3().setFromMatrixPosition(matrix);
  });
  expect(points.length).toBeGreaterThanOrEqual(3);
  for (const [i, point] of points.entries()) {
    for (const other of points.slice(i + 1)) expect(point.distanceTo(other)).toBeGreaterThan(.55);
  }
  birds.update(30, new THREE.Vector3(), camera, false);
  expect(birds.flyingCount).toBe(0);
  expect(flock.visible).toBe(false);
  birds.update(.016, new THREE.Vector3(), camera, true);
  expect(birds.flyingCount).toBe(0);
  for (let i = 0; i < 90; i++) birds.update(.1, new THREE.Vector3(), camera, true);
  expect(birds.flyingCount).toBeGreaterThan(0);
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
  birds.update(.016, new THREE.Vector3(home.x + 1, 0, home.z), camera, false);
  expect(birds.flyingCount).toBe(0);
});

it("keeps the lit face of each notched pad above the lake and still under reduced motion", () => {
  const scene = new THREE.Scene();
  const lake = new LakeWater(scene, [{ x: -5, z: -4 }, { x: -5, z: 4 }, { x: 5, z: 4 }, { x: 5, z: -4 }], { x: 0, z: 0 });
  const pads = scene.getObjectByName("lake-pads") as THREE.InstancedMesh;
  const normal = pads.geometry.getAttribute("normal");
  for (let i = 0; i < normal.count; i++) expect(normal.getY(i)).toBeGreaterThan(.9);
  lake.update(0, true);
  const rest = pads.instanceMatrix.array.slice();
  lake.update(1, false);
  expect(pads.instanceMatrix.array).toEqual(rest);
  lake.update(1, true);
  expect(pads.instanceMatrix.array).not.toEqual(rest);
});

it.each([true, false])("opens the foreground with hardware coverage only on antialiased canvases (%s)", antialias => {
  const material = new THREE.MeshLambertMaterial();
  applyReveal(material);
  const shader = { uniforms: {}, fragmentShader: THREE.ShaderLib.lambert.fragmentShader } as THREE.WebGLProgramParametersWithUniforms;
  const renderer = { getContext: () => ({ getContextAttributes: () => ({ antialias }) }) } as THREE.WebGLRenderer;
  material.onBeforeCompile(shader, renderer);
  expect(material.alphaToCoverage).toBe(true);
  expect(!!shader.defines?.REVEAL_COVERAGE).toBe(antialias);
  expect(shader.fragmentShader).toContain("if (cut > dither) discard;");
  expect(shader.uniforms.uReveal).toBeDefined();
});

it("keeps bent tufts ankle high, grounded and within eight triangles", () => {
  const grass = tuftGeometry();
  const positions = grass.getAttribute("position");
  expect(grass.index!.count / 3).toBeLessThanOrEqual(8);
  expect(grass.index!.array.every(i => i < positions.count)).toBe(true);
  expect(positions.count).toBe(grass.getAttribute("uv").count);
  const normals = grass.getAttribute("normal"), n = new THREE.Vector3();
  for (let i = 0; i < positions.count; i++) {
    expect(n.fromBufferAttribute(normals, i).length()).toBeCloseTo(1);
    expect(grass.getAttribute("uv").getY(i)).toBe(positions.getY(i) === 0 ? 0 : 1);
  }
  expect(positions.count).toBe(grass.getAttribute("color").count);
  expect(positions.array.every(Number.isFinite)).toBe(true);
  grass.computeBoundingBox();
  expect(grass.boundingBox!.min.y).toBe(0);
  expect(grass.boundingBox!.max.y).toBeLessThan(.1);
});

it("keeps shell normals continuous through the gold and hides the horizon inland", () => {
  const outer = [{ x: -16, z: -16 }, { x: 16, z: -16 }, { x: 16, z: 16 }, { x: -16, z: 16 }];
  const horizon = new Backdrop(new THREE.Scene(), outer, x => 16 - x);
  const geometry = horizon.mesh.geometry, normals = geometry.getAttribute("normal");
  const point = geometry.getAttribute("position"), vector = new THREE.Vector3();
  const seen = new Map<string, THREE.Vector3>();
  let worst = 0;
  for (let i = 0; i < normals.count; i++) {
    const key = vector.fromBufferAttribute(point, i).toArray().join();
    vector.fromBufferAttribute(normals, i);
    worst = Math.max(worst, Math.abs(vector.length() - 1), vector.distanceTo(seen.get(key) ?? vector));
    seen.set(key, vector.clone());
  }
  expect(worst).toBeLessThan(1e-5);
  expect(seen.size).toBeLessThan(normals.count);
  expect(geometry.getAttribute("color").array.every(Number.isFinite)).toBe(true);
  horizon.update(new THREE.Vector3());
  expect(horizon.mesh.visible || horizon.mist.visible).toBe(false);
  horizon.update(new THREE.Vector3(15, 0, 0));
  expect(horizon.mesh.visible && horizon.mist.visible).toBe(true);
});
