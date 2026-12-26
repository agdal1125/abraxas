import { afterEach, expect, it, vi } from "vitest";
import * as THREE from "three";
import { DreamEffects } from "./dream-effects";
import { LightRig } from "./light-rig";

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

it("draws every lamp's ground light in one call, on its own soil and in its own tone", async () => {
  vi.stubGlobal("window", { matchMedia: () => ({ matches: false }) });
  vi.spyOn(THREE.TextureLoader.prototype, "loadAsync").mockResolvedValue(new THREE.Texture());
  const scene = new THREE.Scene();
  const effects = new DreamEffects(scene, [{ asset: "streetlight", x: 1, z: -1 }, { asset: "bench", x: 5, z: 5 }], { x: 9, z: 9 },
    [{ x: -1, y: .9, z: 1, tone: "#238b83", ground: .2 }, { x: 2, y: .5, z: 3, tone: "#ff8732" }]);
  await effects.whenReady;
  const pools = scene.children.filter((child): child is THREE.InstancedMesh => child instanceof THREE.InstancedMesh);
  // Four particle layers and one draw for all the pools. The bench and the lake are not lamps.
  expect(pools).toHaveLength(1); expect(scene.children).toHaveLength(5);
  expect(pools[0]!.count).toBe(3);
  const matrix = new THREE.Matrix4(), color = new THREE.Color();
  [[1, 0, -1, "ffae48"], [-1, .2, 1, "238b83"], [2, .05, 3, "ff8732"]].forEach(([x, ground, z, tone], i) => {
    pools[0]!.getMatrixAt(i, matrix); const at = new THREE.Vector3().setFromMatrixPosition(matrix);
    expect([at.x, at.z]).toEqual([x, z]);
    expect(at.y - (ground as number)).toBeGreaterThan(0); expect(at.y - (ground as number)).toBeLessThan(.05);
    pools[0]!.getColorAt(i, color); expect(color.getHexString()).toBe(tone);
  });
  // Added light would turn pale paths white where pools overlap.
  expect((pools[0]!.material as THREE.Material).blending).toBe(THREE.NormalBlending);
});

it("boosts both lamp layers only during the festival, including under reduced motion", async () => {
  vi.stubGlobal("window", { matchMedia: () => ({ matches: true }) });
  vi.spyOn(THREE.TextureLoader.prototype, "loadAsync").mockResolvedValue(new THREE.Texture());
  const scene = new THREE.Scene(), rig = new LightRig(scene);
  const effects = new DreamEffects(scene, [{ asset: "streetlight", x: 1, z: -1 }], undefined, [], rig.festivalGlow);
  await effects.whenReady;
  const pools = scene.getObjectByName("lamp-pools") as THREE.InstancedMesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  const halo = scene.children.find(child => child instanceof THREE.Points && child.geometry.getAttribute("position").count === 1) as THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  const shader = { ...THREE.ShaderLib.points, uniforms: {} } as THREE.WebGLProgramParametersWithUniforms;
  halo.material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
  expect(shader.uniforms.festivalGlow).toBe(rig.festivalGlow);
  expect(pools.material.uniforms.festivalGlow).toBe(rig.festivalGlow);
  for (const mood of ["sanctum", "festival", "festival", "gate", "festival", "waking", "sanctum"] as const) {
    rig.setMood(mood);
    effects.update(2, new THREE.Vector3(), new THREE.OrthographicCamera());
    expect(rig.festivalGlow.value).toBe(mood === "festival" ? 1 : 0);
  }
});

it("hides only the drifting particles under reduced motion and starts them when it is turned off", async () => {
  const motion = { matches: true };
  vi.stubGlobal("window", { matchMedia: () => motion });
  vi.spyOn(THREE.TextureLoader.prototype, "loadAsync").mockResolvedValue(new THREE.Texture());
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-4, 4, 2, -2, .1, 100), player = new THREE.Vector3(30, 0, 30);
  const effects = new DreamEffects(scene, [{ asset: "streetlight", x: 1, z: -1 }]); await effects.whenReady;
  const shown = () => scene.children.map(child => child.visible);
  effects.update(.1, player, camera);
  expect(shown().filter(visible => !visible)).toHaveLength(2);
  expect(scene.children.find(child => child instanceof THREE.InstancedMesh)!.visible).toBe(true);
  motion.matches = false; effects.update(.1, player, camera);
  expect(shown().every(Boolean)).toBe(true);
  const petals = (scene.children[0] as THREE.Points).geometry.getAttribute("position") as THREE.BufferAttribute;
  expect(new THREE.Vector3().fromBufferAttribute(petals, 0).distanceTo(player)).toBeLessThan(40);
  expect(petals.getX(0)).toBeGreaterThan(10);
});

it("sizes lamp halos in world units, so they grow with the lamp as the camera closes in", async () => {
  vi.stubGlobal("window", { matchMedia: () => ({ matches: false }) });
  vi.spyOn(THREE.TextureLoader.prototype, "loadAsync").mockResolvedValue(new THREE.Texture());
  const scene = new THREE.Scene(), effects = new DreamEffects(scene, [{ asset: "streetlight", x: 1, z: -1 }]); await effects.whenReady;
  const glow = scene.children.find(child => child instanceof THREE.Points && child.geometry.getAttribute("position").count === 1) as THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  const size = glow.material.size;
  effects.resize(true, 1.5); effects.resize(false, 1);
  expect(glow.material.size).toBe(size);
  // Fails if a three.js update renames the line this replaces, which would shrink the halos to one pixel.
  const shader = { vertexShader: THREE.ShaderLib.points.vertexShader, fragmentShader: THREE.ShaderLib.points.fragmentShader, uniforms: {} };
  glow.material.onBeforeCompile(shader as never, {} as never);
  expect(shader.vertexShader).toContain("size * scale * projectionMatrix[1][1]");
});
