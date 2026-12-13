import * as THREE from "three";
import { expect, it } from "vitest";
import { SceneryIndex } from "./scenery-index";

function at(width: number, cast: boolean) {
  const camera = new THREE.OrthographicCamera(-width, width, 3, -3, .1, 50);
  camera.position.set(10, 10 * Math.SQRT2 * Math.tan(35 * Math.PI / 180), 10);
  camera.lookAt(0, 0, 0);
  const geometry = new THREE.BufferGeometry();
  const positions: number[] = [];
  for (const [offset, height] of [[-3, 2], [0, 1], [6, 0]] as const) {
    const x = offset * Math.SQRT1_2;
    positions.push(x, height, -x, x, height + .1, -x, x + .1, height, -x);
  }
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  const index = new SceneryIndex(geometry, [3, 6, 9], cast);
  const drawn = () => {
    index.update(camera);
    return [...geometry.index!.array.slice(0, geometry.drawRange.count)];
  };
  return { drawn, geometry, camera };
}

it("retains an offscreen spire only when its shadow still falls in the shot", () => {
  expect(at(1, false).drawn()).toEqual([3, 4, 5]);
  expect(at(1, true).drawn()).toEqual([0, 1, 2, 3, 4, 5]);
});

it("refreshes the visible indices on a cut or zoom and skips an unchanged upload", () => {
  const { drawn, geometry, camera } = at(1, false);
  expect(drawn()).toEqual([3, 4, 5]);
  const version = geometry.index!.version;
  camera.position.x += .225; camera.position.z -= .225;
  expect(drawn()).toEqual([3, 4, 5]);
  expect(geometry.index!.version).toBe(version);
  camera.position.x += 4.5; camera.position.z -= 4.5;
  expect(drawn()).toEqual([6, 7, 8]);
  camera.position.x += 2; camera.position.z -= 2;
  expect(drawn()).toEqual([]);
  camera.right = 15; camera.left = -15;
  expect(drawn()).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
});
