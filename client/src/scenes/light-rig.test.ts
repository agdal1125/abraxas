import { afterEach, expect, it, vi } from "vitest";
import * as THREE from "three";
import { LightRig, SHADOW_ONLY_LAYER, SUN_DIRECTION, type LightMood } from "./light-rig";
import { FIGURE_LIGHT } from "./figure-light";

afterEach(() => { vi.unstubAllGlobals(); });

// The village camera: orthographic, looking down at 35 degrees along (-1, -, -1) at a point on the ground.
function viewCamera(halfHeight: number, aspect: number, x: number, z: number): THREE.OrthographicCamera {
  const camera = new THREE.OrthographicCamera(-halfHeight * aspect, halfHeight * aspect, halfHeight, -halfHeight, .1, 100);
  camera.position.set(x + 10, 10 * Math.tan(THREE.MathUtils.degToRad(35)) * Math.SQRT2, z + 10);
  camera.lookAt(x, 0, z); camera.updateMatrixWorld();
  return camera;
}

it("puts every point on screen up to character height, and casters as tall as a tree, inside the sun's shadow box", () => {
  vi.stubGlobal("window", { matchMedia: () => ({ matches: false }) });
  const edges = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]] as const;
  for (const [width, height] of [[740, 360], [844, 390], [1280, 720], [1366, 768], [1440, 1080], [1920, 1080], [2560, 1080], [2560, 1440]] as const) {
    // The player is about .7 units tall and always drawn about 70 px tall.
    const halfHeight = .7 * height / 140, aspect = width / height;
    const rig = new LightRig(new THREE.Scene());
    rig.resize(halfHeight, aspect, 2048);
    rig.update(0, { x: 3, z: -2 });
    rig.sun.updateMatrixWorld(); rig.sun.target.updateMatrixWorld(); rig.sun.shadow.updateMatrices(rig.sun);
    const sun = rig.sun.position.clone().sub(rig.sun.target.position).normalize();
    const view = viewCamera(halfHeight, aspect, 3, -2), look = view.getWorldDirection(new THREE.Vector3());
    for (const [sx, sy] of edges) {
      const ground = new THREE.Vector3(sx, sy, 0).unproject(view);
      ground.addScaledVector(look, -ground.y / look.y);
      // A receiver .7 high drawn at this edge pixel sits along the view ray, toward the camera.
      const points = { ground, receiver: ground.clone().addScaledVector(look, .7 / look.y), caster: ground.clone().addScaledVector(sun, 3 / sun.y) };
      for (const [name, point] of Object.entries(points)) {
        const p = point.clone().project(rig.sun.shadow.camera), label = `${width}x${height} ${name} at ${sx},${sy}`;
        if (name !== "caster") expect(Math.max(Math.abs(p.x), Math.abs(p.y)), label).toBeLessThanOrEqual(1);
        expect(Math.abs(p.z), label).toBeLessThanOrEqual(1);
      }
    }
  }
});

const MOODS: LightMood[] = ["waking", "sanctum", "festival", "gate"];
const lightsIn = (scene: THREE.Scene) => { let count = 0; scene.traverse(child => { if ((child as THREE.Light).isLight) count++; }); return count; };
const lookOf = (rig: LightRig, scene: THREE.Scene) => {
  const shade = scene.children.find((child): child is THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> => child instanceof THREE.Mesh)!;
  return [rig.sun.color.getHexString(), rig.sun.intensity, rig.sky.color.getHexString(), rig.sky.groundColor.getHexString(), rig.sky.intensity, (shade.material.uniforms.shade!.value as THREE.Color).toArray().join()].join("|");
};

it("starts in the sanctum mood with the twilight sun and sky colours", () => {
  vi.stubGlobal("window", { matchMedia: () => ({ matches: false }) });
  const scene = new THREE.Scene(), rig = new LightRig(scene), fresh = lookOf(rig, scene);
  expect(rig.mood).toBe("sanctum");
  expect([rig.sun.color.getHexString(), rig.sky.color.getHexString(), rig.sky.groundColor.getHexString()]).toEqual(["ffe8d6", "c4bef0", "645a93"]);
  rig.setMood("sanctum");
  expect(lookOf(rig, scene)).toBe(fresh);
});

it("gives each chapter mood its own light, applies the same mood twice without drift, and never adds a light", () => {
  vi.stubGlobal("window", { matchMedia: () => ({ matches: false }) });
  const scene = new THREE.Scene(), rig = new LightRig(scene), lights = lightsIn(scene), children = scene.children.length;
  const looks = MOODS.map(mood => {
    rig.setMood(mood);
    const once = lookOf(rig, scene);
    rig.setMood(mood);
    expect(lookOf(rig, scene), mood).toBe(once);
    expect(rig.mood).toBe(mood);
    return once;
  });
  expect(new Set(looks).size).toBe(MOODS.length);
  // Coming back from another mood lands on the same values as going there first.
  rig.setMood("waking");
  expect(lookOf(rig, scene)).toBe(looks[0]);
  expect(lightsIn(scene)).toBe(lights);
  expect(scene.children.length).toBe(children);
  expect(rig.sun.castShadow).toBe(true);
  expect(rig.sun.shadow.camera.layers.isEnabled(SHADOW_ONLY_LAYER)).toBe(true);
});

it("lights the painted cards by chapter alone: the card look differs per mood and ignores everything but setMood", () => {
  vi.stubGlobal("window", { matchMedia: () => ({ matches: false }) });
  const rig = new LightRig(new THREE.Scene());
  const cardLook = () => [FIGURE_LIGHT.tint.value.getHexString(), FIGURE_LIGHT.rim.value.getHexString(), FIGURE_LIGHT.rimStrength.value, FIGURE_LIGHT.bounce.value.getHexString()].join("|");
  const looks = MOODS.map(mood => { rig.setMood(mood); return cardLook(); });
  expect(new Set(looks).size).toBe(MOODS.length);
  // Moving the view, ticking time and resizing leave the card look as the chapter set it.
  rig.setMood("festival"); const festival = cardLook();
  rig.update(5, { x: 4, z: 1 }); rig.resize(1.55, 2, 1024); rig.update(.016, { x: -3, z: 2 });
  expect(cardLook()).toBe(festival);
  // Every card reads the same shared uniforms, so no card can get a kinder look than another.
  expect(Object.keys(FIGURE_LIGHT).sort()).toEqual(["bounce", "rim", "rimDirection", "rimStrength", "tint"]);
  // A tint is a cast within about a quarter of white, never a repaint, and the rim stays a thin accent.
  for (const mood of MOODS) { rig.setMood(mood); const hex = FIGURE_LIGHT.tint.value.getHex(); expect(Math.min(hex >> 16, (hex >> 8) & 255, hex & 255), mood).toBeGreaterThan(180); expect(FIGURE_LIGHT.rimStrength.value, mood).toBeLessThanOrEqual(.75); }
});

/** The share of fog the game draws on the ground seen at a screen height from -1 (bottom) to 1 (top). */
function hazeAt(scene: THREE.Scene, camera: THREE.OrthographicCamera, screenY: number): number {
  scene.onBeforeRender({} as THREE.WebGLRenderer, scene, camera, new THREE.Group() as never, undefined as never, undefined as never);
  const look = camera.getWorldDirection(new THREE.Vector3()), point = new THREE.Vector3(0, screenY, 0).unproject(camera);
  point.addScaledVector(look, -point.y / look.y);
  const fog = scene.fog as THREE.Fog;
  return THREE.MathUtils.smoothstep(-point.applyMatrix4(camera.matrixWorldInverse).z, fog.near, fog.far);
}

it("leaves the same faint haze at the top edge in every framing and none from the middle of the view down", () => {
  vi.stubGlobal("window", { matchMedia: () => ({ matches: false }) });
  const scene = new THREE.Scene(); new LightRig(scene);
  // Like the village, the fog arrives after the rig, with distances that miss a phone's whole view.
  scene.fog = new THREE.Fog("#2D2552", 20, 42);
  // A naming close-up, a talk, walking at 360 and 390 px, and the tallest desktop view.
  for (const halfHeight of [.695, 1.26, 1.81, 1.96, 3.25]) for (const pitch of [35, 21]) {
    const camera = viewCamera(halfHeight, 740 / 360, 3, -2);
    camera.position.y = 10 * Math.tan(THREE.MathUtils.degToRad(pitch)) * Math.SQRT2; camera.lookAt(3, 0, -2); camera.updateMatrixWorld();
    const label = `half height ${halfHeight} at ${pitch} degrees`, top = hazeAt(scene, camera, 1);
    expect(top, label).toBeGreaterThanOrEqual(.14); expect(top, label).toBeLessThanOrEqual(.18);
    expect(hazeAt(scene, camera, .5), label).toBeLessThan(.03);
    expect(hazeAt(scene, camera, 0), label).toBe(0); expect(hazeAt(scene, camera, -1), label).toBe(0);
  }
});

it("colours the haze by chapter alone", () => {
  vi.stubGlobal("window", { matchMedia: () => ({ matches: false }) });
  const scene = new THREE.Scene(), rig = new LightRig(scene), camera = viewCamera(1.81, 740 / 360, 3, -2);
  scene.fog = new THREE.Fog("#2D2552", 20, 42);
  const haze = () => { hazeAt(scene, camera, 1); return scene.fog!.color.getHexString(); };
  const colours = MOODS.map(mood => { rig.setMood(mood); return haze(); });
  expect(new Set(colours).size).toBe(MOODS.length);
  rig.update(5, { x: 4, z: 1 }); rig.resize(1.55, 2, 1024);
  expect(haze()).toBe(colours.at(-1));
});

// three's AgX at the game's exposure, ending in display luma.
function displayLuma(light: THREE.Color): number {
  const mix = (m: number[], c: number[]) => [0, 1, 2].map(row => m[row]! * c[0]! + m[row + 3]! * c[1]! + m[row + 6]! * c[2]!);
  let c = mix([.6274, .0691, .0164, .3293, .9195, .088, .0433, .0113, .8956], light.toArray().map(v => v * 1.12));
  c = mix([.856627, .137319, .111898, .0951212, .761242, .0767994, .0482516, .101439, .811302], c).map(v => {
    const x = THREE.MathUtils.clamp((Math.log2(Math.max(v, 1e-10)) + 12.47393) / 16.5, 0, 1), x2 = x * x, x4 = x2 * x2;
    return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + .4298 * x2 + .1191 * x - .00232;
  });
  c = mix([1.1271, -.14133, -.14133, -.110607, 1.157824, -.110607, -.016494, -.016494, 1.251936], c).map(v => Math.max(0, v) ** 2.2);
  c = mix([1.6605, -.1246, -.0182, -.5876, 1.1329, -.1006, -.0728, -.0083, 1.1187], c).map(v => THREE.MathUtils.clamp(v, 0, 1));
  const luma = .2126 * c[0]! + .7152 * c[1]! + .0722 * c[2]!;
  return 1.055 * luma ** (1 / 2.4) - .055;
}

it("keeps the sunlit wall at least 1.5 times as bright as the wall beside it in every chapter", () => {
  vi.stubGlobal("window", { matchMedia: () => ({ matches: false }) });
  const rig = new LightRig(new THREE.Scene());
  for (const mood of MOODS) for (const stone of ["#CFC7D8", "#8A80A8", "#3B3266"]) {
    rig.setMood(mood);
    // The camera sees each building's +z and +x walls. The sun reaches only the first.
    const wall = (facing: THREE.Vector3) => rig.sky.color.clone().add(rig.sky.groundColor).multiplyScalar(rig.sky.intensity / 2)
      .add(rig.sun.color.clone().multiplyScalar(rig.sun.intensity * Math.max(0, SUN_DIRECTION.dot(facing))))
      .multiply(new THREE.Color(stone)).multiplyScalar(1 / Math.PI);
    expect(displayLuma(wall(new THREE.Vector3(0, 0, 1))) / displayLuma(wall(new THREE.Vector3(1, 0, 0))), `${mood} ${stone}`).toBeGreaterThanOrEqual(1.5);
  }
});
