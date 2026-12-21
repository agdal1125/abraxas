import { afterEach, expect, it, vi } from "vitest";
import * as THREE from "three";
import { DreamEffects } from "./dream-effects";

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it("keeps particles in world space when the camera and player move", async () => {
  vi.stubGlobal("window", { matchMedia: () => ({ matches: false }) });
  vi.spyOn(THREE.TextureLoader.prototype, "loadAsync").mockResolvedValue(new THREE.Texture());
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-5, 5, 3, -3, .1, 100);
  camera.position.set(0, 5, 10); camera.lookAt(0, 0, 0); camera.updateMatrixWorld(); camera.updateProjectionMatrix();
  const effects = new DreamEffects(scene, []); await effects.whenReady;
  effects.update(0, new THREE.Vector3(), camera);
  const points = scene.children[0] as THREE.Points;
  const positions = points.geometry.getAttribute("position") as THREE.BufferAttribute;
  const before = new THREE.Vector3().fromBufferAttribute(positions, 1), screenBefore = before.clone().project(camera);
  camera.position.x += 1; camera.updateMatrixWorld();
  effects.update(0, new THREE.Vector3(1, 0, 0), camera);
  const after = new THREE.Vector3().fromBufferAttribute(positions, 1);
  expect(after.toArray()).toEqual(before.toArray());
  expect(after.project(camera).x).not.toBeCloseTo(screenBefore.x);
});

it("centres each glow on its source in the fixed village projection", async () => {
  vi.stubGlobal("window", { matchMedia: () => ({ matches: true }) });
  vi.spyOn(THREE.TextureLoader.prototype, "loadAsync").mockResolvedValue(new THREE.Texture());
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-4, 4, 2, -2, .1, 100);
  camera.position.set(10, 10 * Math.SQRT2 * Math.tan(THREE.MathUtils.degToRad(35)), 10);
  camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
  const fixture = { x: -1, y: .38, z: 1, tone: "#238b83" };
  const effects = new DreamEffects(scene, [{ asset: "streetlight", x: 1, z: -1 }, { asset: "well", x: 0, z: 0 }], undefined, [fixture]);
  await effects.whenReady;
  const glow = scene.children.find(child => child instanceof THREE.Points && child.geometry.getAttribute("position").count === 3) as THREE.Points;
  expect(scene.children).toHaveLength(4);
  const color = new THREE.Color().fromBufferAttribute(glow.geometry.getAttribute("color"), 2);
  expect(color.getHexString()).toBe(fixture.tone.slice(1));
  [new THREE.Vector3(1, .825, -1), new THREE.Vector3(0, .59, 0), new THREE.Vector3(-1, .38, 1)].forEach((point, i) => {
    const center = point.project(camera);
    const halo = new THREE.Vector3().fromBufferAttribute(glow.geometry.getAttribute("position"), i).project(camera);
    expect(halo.x).toBeCloseTo(center.x, 5);
    expect(halo.y).toBeCloseTo(center.y, 5);
    expect(halo.z).toBeLessThan(center.z);
  });
});
