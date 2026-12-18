import { Group } from "three";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { angleBetween } from "./motion";
import { TurnFigure } from "./turn-figure";
import { SPRITES } from "./sprite-figure";

function actor(key: string) {
  const parent = new Group(), figure = new TurnFigure(key);
  parent.add(figure.object);
  const face = (angle: number, dt: number, quiet = false) => {
    parent.rotation.y = angle;
    figure.update(dt, quiet);
    return parent.rotation.y + figure.object.rotation.y;
  };
  return { figure, face };
}

describe.each(Object.keys(SPRITES))("%s body", key => {
  it.each([30, 60])("tracks both slow arcs without dropped poses at %i fps", fps => {
    const { face, figure } = actor(key);
    for (const sign of [1, -1]) {
      let previous = face(0, 1 / fps);
      for (let i = 1; i <= 8 * fps; i++) {
        const angle = i * sign * Math.PI / (4 * fps), pose = face(angle, 1 / fps);
        expect(angleBetween(previous, pose)).toBeCloseTo(sign * Math.PI / (4 * fps), 6);
        previous = pose;
      }
    }
    expect(figure.mesh.castShadow).toBe(true);
    expect(figure.mesh.geometry.index!.count / 3).toBeLessThan(6500);
    expect(figure.mesh.geometry.getAttribute("position").array.every(Number.isFinite)).toBe(true);
  });

  it("turns through profile, takes the short arc and responds to a reversal immediately", () => {
    const { face } = actor(key), dt = 1 / 30;
    face(0, dt);
    const views = Array.from({ length: 12 }, () => face(Math.PI, dt));
    expect(views.some(yaw => Math.abs(yaw - Math.PI / 2) < Math.PI / 8)).toBe(true);
    expect(views[11]).toBeCloseTo(Math.PI, 5);
    const a = face(Math.PI - .02, dt), b = face(-Math.PI + .02, dt);
    expect(angleBetween(a, b)).toBeCloseTo(.04, 6);
    const turning = face(-Math.PI / 2, dt);
    expect(angleBetween(turning, face(Math.PI, dt))).toBeLessThan(0);
  });

  it("does not flip across a view boundary or overshoot a stopped turn", () => {
    const { face } = actor(key);
    const dt = 1 / 30;
    for (let i = -4; i < 4; i++) {
      const edge = (i + .5) * Math.PI / 4;
      for (let j = 0; j < 8; j++) face(edge, dt);
      const left = face(edge - .015, dt), right = face(edge + .015, dt);
      expect(angleBetween(left, right)).toBeCloseTo(.03, 6);
      expect(face(edge - .015, dt)).toBeCloseTo(left, 6);
    }
    for (let i = 0; i < 15; i++) face(0, dt);
    const first = face(Math.PI / 2, dt);
    expect(first).toBeGreaterThan(0);
    expect(face(-Math.PI / 2, dt)).toBeLessThan(first);
    for (let i = 0; i < 15; i++) face(0, dt);
    expect(face(0, dt)).toBeCloseTo(0, 6);
  });

  it("freezes the body and tail during a choice and honors reduced motion", () => {
    const { face, figure } = actor(key);
    const pos = figure.mesh.geometry.getAttribute("position");
    const rest = pos.array.slice();
    figure.play("walk"); figure.advanceStride(.037); face(0, .033);
    const walk = pos.array.slice(), scale = figure.mesh.scale.y;
    expect(walk).not.toEqual(rest);
    expect(face(Math.PI, 1, true)).toBeCloseTo(0);
    expect(figure.mesh.scale.y).toBe(scale);
    expect(pos.array).toEqual(walk);
    vi.stubGlobal("window", { matchMedia: () => ({ matches: true }) });
    onTestFinished(() => { vi.unstubAllGlobals(); });
    expect(face(Math.PI, .001)).toBeCloseTo(Math.PI);
    expect(pos.array).toEqual(rest);
    expect(figure.mesh.scale.y).toBe(1);
    expect(figure.mesh.position.y).toBe(0);
  });
});

it("Demi folds the hind legs, keeps front paws planted and rises before walking", () => {
  const { figure, face } = actor("demi");
  const p = figure.mesh.geometry.getAttribute("position");
  const feet = () => Array.from({ length: p.count }, (_, i) => i).filter(i => p.getY(i) < .001).map(i => p.getZ(i));
  const standing = feet();
  figure.play("sit");
  face(0, 1 / 30);
  const between = feet();
  expect(Math.min(...between)).toBeGreaterThan(Math.min(...standing));
  for (let i = 0; i < 12; i++) face(0, 1 / 30);
  expect(Math.min(...feet())).toBeGreaterThan(Math.min(...between));
  expect(Math.max(...feet())).toBeCloseTo(Math.max(...standing));
  const seated = p.array.slice();
  face(0, .5, true);
  expect(p.array).toEqual(seated);
  figure.play("idle");
  face(0, .5);
  expect(feet()).toEqual(standing);
  figure.play("sit");
  face(0, .01);
  figure.setSeat(1);
  expect(p.array).toEqual(seated);
});

it.each(["player", "demi"])("%s keeps the planted paw on the same world point at changing speeds", key => {
  const { face, figure } = actor(key);
  const position = figure.mesh.geometry.getAttribute("position");
  const sole = Array.from({ length: position.count }, (_, i) => i)
    .find(i => position.getY(i) < .001 && position.getX(i) > 0 && position.getZ(i) > 0)!;
  expect(sole).toBeDefined();
  figure.play("walk");
  face(0, 0);
  const origin = position.getZ(sole) * figure.object.scale.x;
  let travelled = 0;
  for (const distance of [.004, .015, .037, .046, .012]) {
    travelled += distance;
    figure.advanceStride(distance);
    face(0, 1 / 30);
    expect(travelled + position.getZ(sole) * figure.object.scale.x).toBeCloseTo(origin, 6);
    expect(position.getY(sole)).toBeCloseTo(0, 5);
  }
});
