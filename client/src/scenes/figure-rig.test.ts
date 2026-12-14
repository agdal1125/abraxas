import { describe, expect, it, vi, afterEach } from "vitest";
import * as THREE from "three";
import { FigureRig } from "./figure-rig";
import { returnGesture } from "./return-gesture";
import { FaceLight } from "./figure-light";
import { FOOT_SPACING, SpriteFigure, SPRITES } from "./sprite-figure";

afterEach(() => { vi.unstubAllGlobals(); });

describe("articulated paintings", () => {
  it.each(Object.keys(SPRITES))("pins the feet through eight turns, and restores the original %s for reduced motion", key => {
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

  it("keeps the painted triangles facing forward through turns and secondary motion", () => {
    const tilt = Math.tan(35 * Math.PI / 180);
    for (const key of Object.keys(SPRITES)) {
      const sprite = SPRITES[key]!, count = key.startsWith("resident-") ? 8 : 16, sole = sprite.walk?.sole ?? 0;
      const plane = new THREE.PlaneGeometry(sprite.height * sprite.aspect, sprite.height, count, count).translate(0, sprite.height * (.5 - sole), 0);
      const rig = new FigureRig(key, plane, sole);
      const index = plane.index!.array, p = plane.getAttribute("position");
      const y = (i: number) => p.getY(i) - p.getZ(i) * tilt;
      let least = Infinity;
      const checkFacing = () => {
        for (let n = 0; n < index.length; n += 3) {
          const a = index[n]!, b = index[n + 1]!, c = index[n + 2]!;
          const cross = (p.getX(b) - p.getX(a)) * (y(c) - y(a)) - (p.getX(c) - p.getX(a)) * (y(b) - y(a));
          least = Math.min(least, cross);
        }
      };
      for (let sample = 0; sample < 362; sample++) {
        // Include a near-fold of the fox's tail and the puppy's curl from the long sweep.
        const frame = sample === 360 ? 8821 : sample === 361 ? 11009 : sample;
        const i = frame % 8, t = frame * .084;
        rig.pose(Math.min(i, 8 - i), i > 4, t, frame * 2.43, sprite.walk ? 1 : 0, 1,
          frame % 13 > 6 ? 1 : -1, frame % 17 > 8 ? .75 : -.75, false);
        if (rig.gait) rig.plant(frame * 2.43, i * Math.PI / 4, 1, .062 * Math.abs(Math.sin(t)));
        checkFacing();
      }
      // Selen's sneeze and Tors looking down used to fold the neck when a
      // second speech nod peaked at the same time. Check both sides of that beat.
      for (const sample of [
        { actor: "char-c", guest: "C", view: 7, age: .60, phase: 5, side: -1, turn: .75 },
        { actor: "char-c", guest: "C", view: 4, age: .60, phase: 0, side: 1, turn: .75 },
        { actor: "char-d", guest: "D", view: 0, age: .575, phase: 0, side: 1, turn: .75 },
        { actor: "char-d", guest: "D", view: 0, age: .65, phase: 0, side: 1, turn: .75 },
        { actor: "demi", guest: "C", view: 1, age: 134/120, phase: 26, side: 1, turn: -.75 },
      ] as const) {
        if (sample.actor !== key) continue;
        const { guest, view, age, phase, side, turn } = sample;
        const pose = returnGesture(guest, age)!;
        rig.pose(Math.min(view, 8 - view), view > 4, age + 1.081 * phase, 0, 0, key === "demi" ? 0 : 1,
          side, turn, false, false, key === "demi" ? pose.dog : pose.guardian);
        checkFacing();
      }
      expect.soft(least, key).toBeGreaterThan(0);
    }
  });

  it.each(["char-a", "char-b", "char-c", "char-d"])("alternates the support foot through all eight views of %s", key => {
    const sprite = SPRITES[key]!;
    const plane = new THREE.PlaneGeometry(sprite.height * sprite.aspect, sprite.height, 16, 16).translate(0, sprite.height * .5, 0);
    const rig = new FigureRig(key, plane, 0);
    const p = plane.getAttribute("position");
    for (let i = 0; i < 8; i++) {
      const step = (stride: number) => {
        rig.pose(Math.min(i, 8 - i), i > 4, .2, stride, 1, 0, 0, 0, false);
        rig.plant(stride, i * Math.PI / 4, 1, .025);
        return Array.from({ length: 17 }, (_, x) => p.getY(p.count - 17 + x) + .025);
      };
      const a = step(.5 * Math.PI), b = step(1.5 * Math.PI);
      expect(Math.min(...a)).toBeCloseTo(0, 5);
      expect(Math.min(...b)).toBeCloseTo(0, 5);
      expect(Math.max(...a)).toBeCloseTo(rig.gait!.rise, 5);
      expect(Math.max(...b)).toBeCloseTo(rig.gait!.rise, 5);
      expect(a.every((y, j) => Math.min(y, b[j]!) < .0001)).toBe(true);
    }
  });

  it.each(["char-a", "char-b", "char-c", "char-d"])("keeps the planted foot intact even at the edge of the painted view for %s", key => {
    const sprite = SPRITES[key]!;
    const mesh = new THREE.PlaneGeometry(sprite.height * sprite.aspect, sprite.height, 16, 16).translate(0, sprite.height * .5, 0);
    const rig = new FigureRig(key, mesh, 0);
    const p = mesh.getAttribute("position"), tri = mesh.index!.array;
    const projected = (i: number) => p.getY(i) - Math.tan(35 * Math.PI / 180) * p.getZ(i);
    const area = sprite.height ** 2 * sprite.aspect / 256;
    let least = Infinity;
    for (let i = 0; i < 8; i++) for (const turn of [-.49, 0, .49]) for (let phase = 0; phase < 24; phase++) {
      const stride = phase * Math.PI / 12;
      rig.pose(Math.min(i, 8 - i), i > 4, .9, stride, 1, 0, 0, turn, false);
      rig.plant(stride, i * Math.PI / 4 + turn, 1, .02 * Math.sin(stride) ** 2);
      for (let n = 0; n < tri.length; n += 3) {
        const a = tri[n]!, b = tri[n + 1]!, c = tri[n + 2]!;
        const cross = (p.getX(b) - p.getX(a)) * (projected(c) - projected(a)) - (p.getX(c) - p.getX(a)) * (projected(b) - projected(a));
        least = Math.min(least, cross / area);
      }
    }
    expect(least).toBeGreaterThan(.15);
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
