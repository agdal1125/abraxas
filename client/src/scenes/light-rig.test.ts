import { afterEach, expect, it, vi } from "vitest";
import * as THREE from "three";
import { LightRig, SHADOW_ONLY_LAYER, type LightMood } from "./light-rig";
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
  expect([rig.sun.color.getHexString(), rig.sky.color.getHexString(), rig.sky.groundColor.getHexString()]).toEqual(["ffe8d6", "c4bef0", "4a426e"]);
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
