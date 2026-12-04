import { afterEach, expect, it, vi } from "vitest";
import * as THREE from "three";
import { CARD_NARROW, leanTilt, screenSide, SpriteFigure, turnSquash } from "./sprite-figure";

afterEach(() => { vi.unstubAllGlobals(); });

function figureFacing(yaw: number, reduce: boolean) {
  vi.stubGlobal("window", { matchMedia: () => ({ matches: reduce }) });
  const owner = new THREE.Group(), figure = new SpriteFigure("char-a", new THREE.Texture());
  owner.add(figure.object); owner.rotation.y = yaw; figure.update(.016);
  return { owner, figure };
}
const firstU = (figure: SpriteFigure) => (figure.mesh.geometry.getAttribute("uv") as THREE.BufferAttribute).getX(0);

it("turns with a squash that swaps the painted view at the narrowest point and ends at full size", () => {
  expect(turnSquash(0)).toMatchObject({ x: 1, y: 1, swapped: false });
  expect(turnSquash(.49).swapped).toBe(false);
  const mid = turnSquash(.5);
  expect(mid.swapped).toBe(true); expect(mid.x).toBeLessThan(.7); expect(mid.y).toBeGreaterThan(1);
  expect(turnSquash(1)).toMatchObject({ x: 1, y: 1 });
});

it("leans toward the side it walks to or listens to, and not at all with nobody there", () => {
  expect(leanTilt(0, 0)).toBeCloseTo(0, 9);
  expect(leanTilt(1, 0)).toBeLessThan(0);
  expect(leanTilt(-1, 0)).toBeGreaterThan(0);
  expect(leanTilt(5, 5)).toBe(leanTilt(1, 1));
  expect(screenSide(2, -2)).toBe(1); expect(screenSide(-2, 2)).toBe(-1); expect(screenSide(1, 1)).toBe(0);
});

it("changes facing through a squash, and not at all under reduced motion", () => {
  const { owner, figure } = figureFacing(Math.PI / 4, false);
  expect(firstU(figure)).toBe(0);
  owner.rotation.y = Math.PI / 4 + Math.PI / 2; figure.update(.016);
  expect(firstU(figure)).toBe(0); expect(figure.mesh.scale.x).toBeLessThan(CARD_NARROW);
  for (let i = 0; i < 20; i++) figure.update(.016);
  expect(firstU(figure)).not.toBe(0); expect(figure.mesh.scale.x).toBeCloseTo(CARD_NARROW, 1);

  const still = figureFacing(Math.PI / 4, true);
  still.owner.rotation.y = Math.PI / 4 + Math.PI / 2; still.figure.update(.016);
  expect(firstU(still.figure)).not.toBe(0);
  still.figure.play("walk"); still.figure.attend(1); still.figure.update(.5);
  expect(still.figure.mesh.rotation.z).toBe(0); expect(still.figure.mesh.position.y).toBe(0); expect(still.figure.mesh.scale.x).toBeCloseTo(CARD_NARROW, 6);
});
