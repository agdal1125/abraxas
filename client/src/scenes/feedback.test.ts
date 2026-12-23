import { expect, it } from "vitest";
import * as THREE from "three";
import { TurnFigure } from "./turn-figure";
import { courtView, dialogueView, landmarkView, TITLE_PITCH, titleView } from "./feedback";

it("frames nearby characters above the dialogue without changing their scale", () => {
  const player = new THREE.Vector3(0, 0, 0), speaker = new THREE.Vector3(.8, 0, 0);
  const halfHeight = 1.55, target = dialogueView(player, speaker, halfHeight).focus;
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

it("stays at the delivery when the speaking spirit is across the village", () => {
  const player = new THREE.Vector3(14, 0, 6.1), remote = new THREE.Vector3(10.8, 0, -2.1);
  for (const choices of [undefined, { top: 110, viewportHeight: 360 }]) {
    expect(dialogueView(player, remote, 2.1, choices)).toEqual(dialogueView(player, player, 2.1, choices));
  }
});

it.each([[740, 360, 128], [844, 390, 143], [740, 360, 88], [960, 540, 204]])(
  "fits both silhouettes above the choices at %ix%i with %ipx free", (width, height, top) => {
    const player = new THREE.Vector3(.7, 0, .24), speaker = new THREE.Vector3();
    const base = THREE.MathUtils.clamp(.743 * height / 148, 1.78, 3.25);
    const { focus, halfHeight } = dialogueView(player, speaker, base, { top, viewportHeight: height });
    const aspect = width / height;
    const camera = new THREE.OrthographicCamera(-halfHeight * aspect, halfHeight * aspect, halfHeight, -halfHeight, .1, 100);
    camera.position.copy(focus).add(new THREE.Vector3(1, Math.SQRT2 * Math.tan(35 * Math.PI / 180), 1));
    camera.lookAt(focus); camera.updateMatrixWorld();
    const y = (p: THREE.Vector3) => (1 - p.clone().project(camera).y) * height / 2;
    for (const point of [player, speaker]) {
      expect(y(point)).toBeLessThanOrEqual(top - 8);
      expect(y(point.clone().setY(.85))).toBeGreaterThanOrEqual(12);
    }
    expect(dialogueView(speaker, player, base, { top, viewportHeight: height })).toEqual({ focus, halfHeight });
    expect(halfHeight).toBeGreaterThanOrEqual(base);
  },
);

it("keeps Demi's seated tail clear of a two-line farewell at 460x270", () => {
  const player = new THREE.Vector3(.81, 0, -.19), demi = new THREE.Vector3(1.291, 0, -.388);
  const height = 270, top = 155;
  const { focus, halfHeight } = dialogueView(player, new THREE.Vector3(), .94, { top, viewportHeight: height, demi });
  const figure = new TurnFigure("demi");
  figure.setSeat(1);
  figure.object.position.copy(demi);
  figure.object.rotation.y = Math.atan2(player.x - demi.x, player.z - demi.z);
  figure.object.updateMatrixWorld(true);
  const up = new THREE.Vector3(-1, Math.SQRT2 / Math.tan(35 * Math.PI / 180), -1).normalize();
  const positions = figure.mesh.geometry.getAttribute("position"), p = new THREE.Vector3();
  let bottom = -Infinity;
  for (let i = 0; i < positions.count; i++) {
    const y = p.fromBufferAttribute(positions, i).applyMatrix4(figure.mesh.matrixWorld).dot(up);
    bottom = Math.max(bottom, (1 + (focus.dot(up) - y) / halfHeight) * height / 2);
  }
  expect(bottom).toBeLessThanOrEqual(top - 6);
});

it.each(["char-a", "char-b", "char-c", "char-d"])("keeps the full %s silhouette above the choices and craft trays at either end of the path", key => {
  const speaker = new THREE.Vector3(), up = new THREE.Vector3(-1, Math.SQRT2 / Math.tan(35 * Math.PI / 180), -1).normalize();
  const figure = new TurnFigure(key), p = new THREE.Vector3();
  const positions = figure.mesh.geometry.getAttribute("position");
  for (const side of [-1, 1]) {
    const player = new THREE.Vector3(.3 * side, 0, .74 * side);
    figure.object.rotation.y = Math.atan2(player.x, player.z);
    figure.object.updateMatrixWorld(true);
    let low = Infinity, high = -Infinity;
    for (let i = 0; i < positions.count; i++) {
      const y = p.fromBufferAttribute(positions, i).applyMatrix4(figure.mesh.matrixWorld).dot(up);
      low = Math.min(low, y);
      high = Math.max(high, y);
    }
    for (const [height, top, board] of [
      [320, 95, false], [360, 128, false], [390, 143, false], [720, 307, false],
      [270, 58.5, true], [309, 64, true], [320, 75, true],
    ] as const) {
      const base = THREE.MathUtils.clamp(.743 * height / 148, 1.78, 3.25);
      const { focus, halfHeight } = dialogueView(player, speaker, base, { top, viewportHeight: height, board });
      const screen = (y: number) => (1 + (focus.dot(up) - y) / halfHeight) * height / 2;
      expect(screen(high)).toBeGreaterThanOrEqual(board ? 6 : 12);
      expect(screen(low)).toBeLessThanOrEqual(top - (board ? 4 : 8));
    }
  }
});

it("keeps the face in frame when the text leaves too little room for the feet", () => {
  const at = new THREE.Vector3(), height = 360;
  const { focus, halfHeight } = dialogueView(at, at, 1.8, { top: 40, viewportHeight: height });
  const up = new THREE.Vector3(-1, Math.SQRT2 / Math.tan(35 * Math.PI / 180), -1).normalize();
  expect(halfHeight).toBe(3.25);
  expect((focus.dot(up) + halfHeight - .7) * height / (2 * halfHeight)).toBeCloseTo(12);
});

it.each([740 / 360, 844 / 390, 16 / 9])("frames the title figure clear of the controls at aspect %f", aspect => {
  const player = new THREE.Vector3(6, 0, 10);
  const { focus, halfHeight } = titleView(player, aspect);
  const camera = new THREE.OrthographicCamera(-aspect * halfHeight, aspect * halfHeight, halfHeight, -halfHeight, .1, 100);
  camera.position.copy(focus).add(new THREE.Vector3(1, Math.SQRT2 * Math.tan(TITLE_PITCH * Math.PI / 180), 1));
  camera.lookAt(focus);
  camera.updateMatrixWorld();
  const center = player.clone().setY(.37).project(camera);
  expect((center.x + 1) / 2).toBeCloseTo(.7);
  expect(center.y).toBeCloseTo(0);
  expect(player.toArray()).toEqual([6, 0, 10]);
});

it.each([360, 390])("fits the memory gate and both pairs of feet above the text at height %i", height => {
  const gate = new THREE.Vector3(-9, 1.9, -15.59);
  const hero = new THREE.Vector3(-7.56, 0, -13.24), demi = new THREE.Vector3(-7.24, 0, -12.66);
  const up = new THREE.Vector3(-1, Math.SQRT2 / Math.tan(35 * Math.PI / 180), -1).normalize();
  const { focus, halfHeight } = landmarkView(gate, hero, demi, height, 1.8, 98);
  const y = (v: THREE.Vector3) => (1 - v.clone().sub(focus).dot(up) / halfHeight) * height / 2;
  expect(y(gate)).toBeGreaterThan(8);
  expect(Math.max(y(hero), y(demi))).toBeLessThan(height - 98 - 8);
  expect(landmarkView(gate, demi, hero, height, 1.8, 98)).toEqual({ focus, halfHeight });
  expect(gate.toArray()).toEqual([-9, 1.9, -15.59]);
});

it.each([[360, 128], [390, 143], [360, 88], [320, 82]])(
  "keeps the whole court above answers with %ipx height and %ipx available", (height, top) => {
    const center = new THREE.Vector3(-.22, 0, .22);
    const { focus, halfHeight } = courtView(center, height, 1.8, top);
    const up = new THREE.Vector3(-1, Math.SQRT2 / Math.tan(35 * Math.PI / 180), -1).normalize();
    const y = (x: number, h: number, z: number) =>
      (1 - new THREE.Vector3(x, h, z).sub(focus).dot(up) / halfHeight) * height / 2;
    expect(y(0, .72, -.4)).toBeGreaterThan(6);
    expect(y(-1.15, .83, 1.25)).toBeGreaterThan(6);
    expect(y(.81, 0, 1.21)).toBeLessThan(top - 6);
    expect(y(1.22, 0, .87)).toBeLessThan(top - 6);
  },
);
