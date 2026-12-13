import { expect, it } from "vitest";
import * as THREE from "three";
import { choiceFrame, conversationYaw, dialogueFocus } from "./feedback";

it("keeps a listening pair looking at each other on both approach sides", () => {
  for (const side of [1, -1]) for (const depth of [-.42, 0, .42]) {
    const x = (side + depth) * Math.SQRT1_2, z = (depth - side) * Math.SQRT1_2;
    const partner = conversationYaw(x, z, true) - Math.PI / 4;
    const player = conversationYaw(-x, -z, false) - Math.PI / 4;
    expect(Math.sign(partner)).toBe(side);
    expect(Math.sign(player)).toBe(-side);
    expect(Math.abs(partner)).toBeLessThan(Math.PI / 3);
    expect(Math.abs(player)).toBeLessThanOrEqual(Math.PI * .5);
  }
});

it("frames nearby characters above the dialogue without changing their scale", () => {
  const player = new THREE.Vector3(0, 0, 0), speaker = new THREE.Vector3(.8, 0, 0);
  const halfHeight = 1.55, target = dialogueFocus(player, speaker, halfHeight);
  const camera = new THREE.OrthographicCamera(-halfHeight * 2, halfHeight * 2, halfHeight, -halfHeight, .1, 100);
  camera.position.copy(target).add(new THREE.Vector3(10, 10 * Math.tan(THREE.MathUtils.degToRad(35)) * Math.SQRT2, 10));
  camera.lookAt(target); camera.updateMatrixWorld(); camera.updateProjectionMatrix();
  for (const point of [player, speaker]) for (const y of [0, .7]) {
    const projected = point.clone().setY(y).project(camera);
    expect(projected.y).toBeGreaterThan(-1 / 3);
    expect(projected.y).toBeLessThan(1);
    expect(Math.abs(projected.x)).toBeLessThan(1);
  }
});

it.each([
  [740, 360, 111, .25, .7, 1.054], [844, 390, 143, .25, .7, 1.054],
  [844, 390, 143, -.7, -.48, .928], [1280, 720, 390, -.7, .27, .893],
  [844, 390, 131, .6, .49, .9],
])("keeps both feet and both heads clear at %ix%i above a panel at %i", (width, height, top, x, z, otherHeight) => {
  const player = new THREE.Vector3(2 + x, .025, 5 + z), speaker = new THREE.Vector3(2, 0, 5);
  const { focus, halfHeight } = choiceFrame(player, speaker, .852, otherHeight, 1.82, { top, viewportHeight: height });
  const aspect = width / height;
  const camera = new THREE.OrthographicCamera(-halfHeight * aspect, halfHeight * aspect, halfHeight, -halfHeight, .1, 100);
  camera.position.copy(focus).add(new THREE.Vector3(10, 10 * Math.tan(THREE.MathUtils.degToRad(35)) * Math.SQRT2, 10));
  camera.lookAt(focus); camera.updateMatrixWorld(); camera.updateProjectionMatrix();
  for (const [at, h] of [[player, .852], [speaker, otherHeight]] as const) for (const above of [0, h]) {
    const y = (1 - at.clone().setY(at.y + above).project(camera).y) * height / 2;
    expect(y).toBeGreaterThanOrEqual(9.99);
    expect(y).toBeLessThanOrEqual(top - 9.99);
  }
});

it("keeps framing finite when the phone rotates or an entire panel fills the viewport", () => {
  for (const top of [0, -50, 10]) {
    const { focus, halfHeight } = choiceFrame(new THREE.Vector3(), new THREE.Vector3(0, 0, .84), .85, 1.05, 2, { top, viewportHeight: 390 });
    expect(halfHeight).toBe(3);
    expect(focus.length()).toBeLessThan(4);
  }
});

it("matches the base framing when there are no choices", () => {
  const player = new THREE.Vector3(0, 0, 0), speaker = new THREE.Vector3(.8, 0, 0);
  expect(dialogueFocus(player, speaker, 2)).toEqual(dialogueFocus(speaker, player, 2));
});
