import { describe, expect, it, vi, afterEach } from "vitest";
import * as THREE from "three";
import { FigureRig } from "./figure-rig";
import { FaceLight } from "./figure-light";
import { FOOT_SPACING, SpriteFigure } from "./sprite-figure";

afterEach(() => { vi.unstubAllGlobals(); });

describe("articulated paintings", () => {
  it.each(["player", "demi", "char-a", "char-b", "char-c", "char-d", "resident-books"])("pins the feet through eight turns, and restores the original %s for reduced motion", key => {
    const mesh = new THREE.PlaneGeometry(.69, 1, 16, 16).translate(0, .45, 0);
    const rest = mesh.getAttribute("position").array.slice();
    const rig = new FigureRig(key, mesh, .05);
    for (let i = 0; i < 8; i++) {
      rig.pose(Math.min(i, 8 - i), i > 4, .27 * i, i * .5, .8, 1, -1, -.45, false);
      const pose = mesh.getAttribute("position").array;
      expect(pose.slice(-51)).toEqual(rest.slice(-51));
      expect(pose.every(Number.isFinite)).toBe(true);
      expect(pose.some((v, j) => j % 3 === 2 && v > .01)).toBe(true);
    }
    rig.pose(0, false, 0, 0, 0, 0, 0, 0, true);
    expect(mesh.getAttribute("position").array).toEqual(rest);
  });

  it("synchronizes both feet with distance, even when the render rate changes", () => {
    vi.stubGlobal("window", { matchMedia: () => ({ matches: false }) });
    function at(rate: number, distance: number) {
      const figure = new SpriteFigure("player");
      figure.play("walk");
      for (let frame = 0; frame < rate; frame++) {
        figure.move(distance / rate);
        figure.update(1 / rate);
      }
      return figure.mesh.geometry.getAttribute("uv").getY(0);
    }
    for (const rate of [20, 30, 90, 120]) {
      for (const factor of [1, 1.5, 2, 2.5]) expect(at(rate, FOOT_SPACING * factor)).toBe(at(60, FOOT_SPACING * factor));
    }
    expect(at(60, FOOT_SPACING)).not.toEqual(at(60, FOOT_SPACING * 2));
  });

  it("does not paint a glint or a blink over a back, a walking pose, or a still", () => {
    const face = new FaceLight();
    face.update("player", 0, 2.47, false, false);
    expect(face.lid.value.z).toBe(1);
    face.update("player", 2, 0, false, false);
    expect(face.eyes.value.z).toBe(-1);
    for (const [view, still, walking] of [[4, false, false], [0, false, true], [0, true, false]] as const) {
      face.update("player", view, 2.47, still, walking);
      expect(face.lid.value.lengthSq()).toBe(0);
    }
  });
});
