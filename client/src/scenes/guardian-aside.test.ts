import * as THREE from "three";
import { expect, it } from "vitest";
import { GuardianAside } from "./guardian-aside";
import { GUESTS } from "./festival";
import { SpriteFigure } from "./sprite-figure";

it.each(GUESTS)("pins %s's prop to both versions of the relief and detaches it after the line", id => {
  const story = new GuardianAside(), figure = new SpriteFigure("char-" + id.toLowerCase());
  const prop = () => figure.mesh.getObjectByName("keepsake-" + id)!;
  story.show(id, figure, false, 1);
  figure.update(.1); story.update(.1, false);
  const left = prop();
  expect(left.position.z).toBeGreaterThan(0);
  expect(new THREE.Box3().setFromObject(left).isEmpty()).toBe(false);
  story.clear();
  expect(prop()).toBeUndefined();
  expect(figure.keepsake).toBeUndefined();
  expect(figure.hop).toBe(0); expect(figure.tilt).toBe(0);
  story.show(id, figure, true, 1);
  figure.update(.1); story.update(.1, false);
  expect(prop()).toBe(left);
  expect(prop().scale.x).toBe(-1);
  expect(figure.keepsake?.right).toBe(true);
});

it("holds the bell across a translation and stops the story on a cut", () => {
  const story = new GuardianAside(), tors = new SpriteFigure("char-d"), selen = new SpriteFigure("char-c");
  story.show("D", tors, true, 3);
  story.update(.11, false);
  const angle = tors.tilt;
  expect(Math.abs(angle)).toBeGreaterThan(.02);
  story.show("D", tors, true, 3);
  story.update(0, false);
  expect(tors.tilt).toBe(angle);
  story.show("C", selen, false, 4);
  expect(tors.tilt).toBe(0);
  expect(tors.keepsake).toBeUndefined();
  story.update(.32, false);
  expect(selen.hop).toBeGreaterThan(.04);
  story.update(.02, true);
  expect(selen.hop).toBe(0);
  expect(selen.tilt).toBe(0);
});
