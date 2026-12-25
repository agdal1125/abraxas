import { expect, it } from "vitest";
import * as THREE from "three";
import { SUN_DIRECTION } from "./light-rig";
import { seeded } from "./nature-grass";
import { Relief } from "./nature-relief";
import { SceneryField } from "./nature-scenery";

// The village camera: orthographic, looking down at 35 degrees along (-1, -, -1) at a point on the ground.
function viewCamera(x = 0, z = 0, halfHeight = 1.9, aspect = 844 / 390): THREE.OrthographicCamera {
  const camera = new THREE.OrthographicCamera(-halfHeight * aspect, halfHeight * aspect, halfHeight, -halfHeight, .1, 100);
  camera.position.set(x + 10, 10 * Math.tan(THREE.MathUtils.degToRad(35)) * Math.SQRT2, z + 10);
  camera.lookAt(x, 0, z); camera.updateMatrixWorld();
  return camera;
}

function model(size: number, height: number): THREE.Object3D {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(size, height, size).translate(0, height / 2, 0), new THREE.MeshStandardMaterial());
  return new THREE.Group().add(mesh);
}
const MODELS: Record<string, THREE.Object3D> = { "tree-round": model(.9, 1.6), "rock-large": model(.5, .5), bush: model(.4, .4), "bush-tall": model(.3, .6), "bush-spread": model(.6, .3) };
const load = async (asset: string) => ({ scene: MODELS[asset]!, scale: 1 });

function scattered(asset: string, count: number) {
  const random = seeded(7);
  return Array.from({ length: count }, () => ({ asset, x: Math.fround((random() - .5) * 24), z: Math.fround((random() - .5) * 24), rot: random() * 6, scale: .8 + random() * .4 }));
}
const instanced = (scene: THREE.Scene) => scene.children.filter((child): child is THREE.InstancedMesh => child instanceof THREE.InstancedMesh);

function positions(mesh: THREE.InstancedMesh, count = mesh.count): Set<string> {
  const e = mesh.instanceMatrix.array;
  return new Set(Array.from({ length: count }, (_, i) => `${e[i * 16 + 12]},${e[i * 16 + 14]}`));
}
// Corners of a placement's box, or of that box thrown along the sun onto the ground, inside the view?
function reaches(camera: THREE.Camera, prop: { x: number; z: number; rot: number; scale: number }, size: number, height: number, shadow: boolean): boolean {
  const turn = new THREE.Matrix4().compose(new THREE.Vector3(prop.x, 0, prop.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), prop.rot), new THREE.Vector3().setScalar(prop.scale));
  for (const x of [-1, 1]) for (const y of [0, 1]) for (const z of [-1, 1]) {
    const p = new THREE.Vector3(x * size / 2, y * height, z * size / 2).applyMatrix4(turn);
    if (shadow) p.addScaledVector(SUN_DIRECTION, -p.y / SUN_DIRECTION.y);
    p.project(camera);
    if (Math.abs(p.x) < 1 && Math.abs(p.y) < 1) return true;
  }
  return false;
}

it("keeps every plant that reaches into the view, and every one whose shadow does in the shadow pass only", async () => {
  const scene = new THREE.Scene(), props = scattered("tree-round", 300);
  const field = (await SceneryField.build(scene, props, load, { sway: { amp: .09, height: 1.8 } }))!;
  const [mesh] = instanced(scene) as [THREE.InstancedMesh];
  let shadowOnly = 0;
  for (const [x, z] of [[0, 0], [3, -2], [-6, 5], [9, 9]] as const) {
    const camera = viewCamera(x, z);
    field.update(camera);
    const main = positions(mesh);
    (mesh.onBeforeShadow as () => void)();
    const cast = positions(mesh);
    (mesh.onAfterShadow as () => void)();
    expect(positions(mesh)).toEqual(main);
    for (const prop of props) {
      const key = `${prop.x},${prop.z}`;
      if (reaches(camera, prop, .9, 1.6, false)) expect(main.has(key)).toBe(true);
      if (reaches(camera, prop, .9, 1.6, true)) expect(cast.has(key)).toBe(true);
    }
    shadowOnly += cast.size - main.size;
    expect(main.size).toBeLessThan(props.length / 2);
  }
  expect(shadowOnly).toBeGreaterThan(0);
});

it("stores a model once however often it is planted, and uploads placements only when the drawn set changes", async () => {
  const scene = new THREE.Scene();
  const field = (await SceneryField.build(scene, scattered("rock-large", 200), load))!;
  const [mesh] = instanced(scene) as [THREE.InstancedMesh];
  expect(instanced(scene)).toHaveLength(1);
  expect(mesh.geometry).toBe((MODELS["rock-large"]!.children[0] as THREE.Mesh).geometry);
  field.update(viewCamera());
  const version = mesh.instanceMatrix.version;
  field.update(viewCamera());
  expect(mesh.instanceMatrix.version).toBe(version);
  field.update(viewCamera(6, 0));
  expect(mesh.instanceMatrix.version).toBeGreaterThan(version);
});

it("lifts plants onto the mounds and never repeats a bush shape next to itself while another is free", async () => {
  const scene = new THREE.Scene(), props = [{ asset: "bush", x: 0, z: 0 }, { asset: "bush", x: 1, z: 0 }, { asset: "bush", x: 0, z: 1 }];
  const field = (await SceneryField.build(scene, props, load, { heightAt: x => x / 4 }))!;
  field.update(viewCamera());
  const meshes = instanced(scene);
  expect(new Set(meshes.map(mesh => mesh.geometry)).size).toBe(3);
  expect(meshes.map(mesh => mesh.count)).toEqual([1, 1, 1]);
  for (const mesh of meshes) { const e = mesh.instanceMatrix.array; expect(e[13]).toBeCloseTo(e[12]! / 4); }
});

it("draws each mound in view face up, at the height walkers stand on", () => {
  const outer = [{ x: -14, z: -14 }, { x: 14, z: -14 }, { x: 14, z: 14 }, { x: -14, z: 14 }];
  const relief = Relief.plan({ pathEdge: (_x, z) => Math.abs(z) - .5, outer, bridges: [], flat: [] });
  const scene = new THREE.Scene(), field = relief.field(scene, new THREE.MeshStandardMaterial(), (_x, _z, into) => into.setRGB(.1, .2, .2));
  const point = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const { position } = field.mesh.geometry.attributes as { position: THREE.BufferAttribute };
  for (const [x, z] of [[0, 0], [6, 4], [0, 0]] as const) {
    const camera = viewCamera(x, z);
    field.update(camera);
    const index = field.mesh.geometry.index!, shown = field.mesh.geometry.drawRange.count, seen = new Set<string>();
    for (let i = 0; i < shown; i += 3) {
      a.fromBufferAttribute(position, index.getX(i)); b.fromBufferAttribute(position, index.getX(i + 1)); c.fromBufferAttribute(position, index.getX(i + 2));
      expect((b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z)).toBeGreaterThan(0);
      for (const p of [a, b, c]) seen.add(`${p.x.toFixed(3)},${p.z.toFixed(3)}`);
    }
    for (const mound of relief.list) {
      const y = relief.heightAt(mound.x, mound.z);
      if (y < .06 || Math.abs(point.set(mound.x, y, mound.z).project(camera).x) > 1 || Math.abs(point.y) > 1) continue;
      expect(seen.has(`${mound.x.toFixed(3)},${mound.z.toFixed(3)}`)).toBe(true);
    }
  }
  let checked = 0;
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i);
    // Overlapping mounds are drawn separately, so a vertex may sit under its taller neighbour but never above the walk height.
    expect(point.y).toBeLessThanOrEqual(relief.heightAt(point.x, point.z) + 1e-4);
    if (Math.abs(point.y - relief.heightAt(point.x, point.z)) < 1e-4) checked++;
  }
  expect(checked).toBeGreaterThan(position.count / 4);
});
