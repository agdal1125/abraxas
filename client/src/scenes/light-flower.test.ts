import { describe, expect, it } from "vitest";
import { Group, MathUtils, Mesh, OrthographicCamera, Vector3, type ShaderMaterial } from "three";
import { LightFlower, breath, BREATH_SECONDS, CALM_SECONDS, easeCalm, moteCount, MOTES, settled } from "./light-flower";

describe("light flower", () => {
  it("keeps the glow, ground pool and motes with the flower across a camera cut", () => {
    const scene = new Group(), bud = new Group();
    const flower = new LightFlower(scene, bud);
    expect(scene.children).toHaveLength(4);
    for (const visible of [false, true]) {
      bud.visible = visible;
      flower.update(0, undefined);
      expect(scene.children.every(part => part.visible === visible)).toBe(true);
    }
  });

  it("fades the halo out before the soil cuts its card, at the walking and title camera pitch", () => {
    for (const pitch of [35, 21]) {
      const scene = new Group(), camera = new OrthographicCamera();
      camera.position.set(10, 10 * Math.tan(MathUtils.degToRad(pitch)) * Math.SQRT2, 10); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
      new LightFlower(scene, new Group()).update(0, camera);
      const halo = scene.children.find((part): part is Mesh<never, ShaderMaterial> => part instanceof Mesh && part.material.uniforms.uFloor?.value > -1)!;
      const up = new Vector3(0, 1, 0).applyQuaternion(halo.quaternion);
      const soil = -halo.position.y / up.y / .85, floor = halo.material.uniforms.uFloor!.value as number;
      expect(soil).toBeGreaterThan(-1);
      expect(MathUtils.smoothstep(soil, floor, floor + .42), `${pitch} degrees`).toBeLessThan(.01);
    }
  });

  it("breathes slowly between 0 and 1, starting dim", () => {
    expect(breath(0)).toBeCloseTo(0);
    expect(breath(BREATH_SECONDS / 2)).toBeCloseTo(1);
    expect(breath(BREATH_SECONDS)).toBeCloseTo(0);
    expect(BREATH_SECONDS).toBeGreaterThanOrEqual(2);
  });

  it("holds the middle of its breath while a choice is open, and eases in and out at one fixed rate", () => {
    expect(settled(breath(BREATH_SECONDS / 2), 1)).toBeCloseTo(.5);
    expect(settled(breath(0), 1)).toBeCloseTo(.5);
    expect(settled(.8, 0)).toBeCloseTo(.8);
    expect(easeCalm(0, true, CALM_SECONDS)).toBe(1);
    expect(easeCalm(1, false, CALM_SECONDS)).toBe(0);
    expect(easeCalm(0, true, CALM_SECONDS / 4)).toBeCloseTo(.25);
    expect(easeCalm(1, true, 10)).toBe(1);
  });

  it("keeps fewer motes on lower quality steps", () => {
    expect(moteCount(1)).toBe(MOTES);
    expect(moteCount(.8)).toBeLessThan(MOTES);
    expect(moteCount(.65)).toBeLessThan(moteCount(.8));
    expect(moteCount(.65)).toBeGreaterThan(0);
  });
});
