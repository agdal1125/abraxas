import { readdirSync, readFileSync } from "node:fs";
import { afterEach, expect, it, vi } from "vitest";
import * as THREE from "three";
import { CARD_NARROW, leanTilt, pickView, screenSide, SpriteFigure, SPRITES } from "./sprite-figure";

afterEach(() => { vi.unstubAllGlobals(); });

const CAMERA_YAW = Math.PI / 4;
function figureFacing(yaw: number, reduce: boolean) {
  vi.stubGlobal("window", { matchMedia: () => ({ matches: reduce }) });
  const owner = new THREE.Group(), figure = new SpriteFigure("char-a", new THREE.Texture());
  owner.add(figure.object); owner.rotation.y = yaw; figure.update(.016);
  return { owner, figure };
}
const firstU = (figure: SpriteFigure) => (figure.mesh.geometry.getAttribute("uv") as THREE.BufferAttribute).getX(0);

it("never squeezes or stretches the painting sideways, whatever the card is doing", () => {
  const { owner, figure } = figureFacing(CAMERA_YAW, false);
  let frame = 0;
  for (const state of ["idle", "walk", "talk"] as const) {
    figure.play(state); figure.attend(state === "talk" ? 1 : 0);
    for (let i = 0; i < 180; i++, frame++) {
      // A quarter turn every half second, so view changes are part of the run.
      owner.rotation.y = CAMERA_YAW + Math.floor(frame / 30) * Math.PI / 2;
      figure.update(1 / 60);
      expect(figure.mesh.scale.x).toBe(CARD_NARROW);
      expect(Math.abs(figure.mesh.scale.y - 1)).toBeLessThanOrEqual(.0101);
      expect(Math.abs(figure.mesh.rotation.z)).toBeLessThan(.09);
    }
  }
});

it("keeps one painted view while the heading wobbles on a boundary", () => {
  const front = 0, side = 1, back = 2, edge = .3 * Math.PI, wobble = THREE.MathUtils.degToRad(5);
  expect(pickView(0, front)).toBe(front); expect(pickView(Math.PI / 2, front)).toBe(side); expect(pickView(Math.PI, side)).toBe(back);
  expect(pickView(edge + wobble, front)).toBe(front); expect(pickView(edge - wobble, side)).toBe(side);
  expect(pickView(.7 * Math.PI - wobble, back)).toBe(back); expect(pickView(.7 * Math.PI + wobble, side)).toBe(side);

  const { owner, figure } = figureFacing(CAMERA_YAW + edge, false);
  figure.play("walk");
  let changes = 0, shown = firstU(figure);
  for (let i = 0; i < 240; i++) {
    owner.rotation.y = CAMERA_YAW + edge + (i % 2 ? wobble : -wobble); figure.update(1 / 60);
    if (firstU(figure) !== shown) { changes++; shown = firstU(figure); }
  }
  expect(changes).toBeLessThanOrEqual(1);
});

it("leans toward the side it walks to or listens to, and not at all with nobody there", () => {
  expect(leanTilt(0, 0)).toBeCloseTo(0, 9);
  expect(leanTilt(1, 0)).toBeLessThan(0);
  expect(leanTilt(-1, 0)).toBeGreaterThan(0);
  expect(leanTilt(5, 5)).toBe(leanTilt(1, 1));
  expect(screenSide(2, -2)).toBe(1); expect(screenSide(-2, 2)).toBe(-1); expect(screenSide(1, 1)).toBe(0);
});

it("shows the new view at once on a turn, and holds still under reduced motion", () => {
  const { owner, figure } = figureFacing(CAMERA_YAW, false);
  expect(firstU(figure)).toBe(0);
  owner.rotation.y = CAMERA_YAW + Math.PI / 2; figure.update(.016);
  expect(firstU(figure)).not.toBe(0);

  const still = figureFacing(CAMERA_YAW, true);
  still.owner.rotation.y = CAMERA_YAW + Math.PI / 2; still.figure.update(.016);
  expect(firstU(still.figure)).not.toBe(0);
  still.figure.play("walk"); still.figure.attend(1); still.figure.update(.5);
  expect(still.figure.mesh.rotation.z).toBe(0); expect(still.figure.mesh.position.y).toBe(0);
  expect(still.figure.mesh.scale.x).toBe(CARD_NARROW); expect(still.figure.mesh.scale.y).toBe(1);
});

/** Canvas size from a WebP header (VP8X, lossy VP8 or lossless VP8L). */
function webpSize(file: Buffer): { width: number; height: number } {
  const kind = file.toString("ascii", 12, 16);
  if (kind === "VP8X") return { width: 1 + file.readUIntLE(24, 3), height: 1 + file.readUIntLE(27, 3) };
  if (kind === "VP8 ") return { width: file.readUInt16LE(26) & 0x3fff, height: file.readUInt16LE(28) & 0x3fff };
  const bits = file.readUInt32LE(21);
  return { width: 1 + (bits & 0x3fff), height: 1 + ((bits >> 14) & 0x3fff) };
}

it("draws every card at the proportions of its painted atlas", () => {
  const folder = new URL("../../public/assets/abraxas/sprites/", import.meta.url);
  const listed = Object.values(SPRITES).map(sprite => `${sprite.file}.webp`).sort();
  expect(readdirSync(folder).sort()).toEqual(listed);
  for (const sprite of Object.values(SPRITES)) {
    const { width, height } = webpSize(readFileSync(new URL(`${sprite.file}.webp`, folder)));
    expect(width % 3, sprite.file).toBe(0);
    expect(Math.abs(width / 3 / height - sprite.aspect), sprite.file).toBeLessThan(.002);
  }
});
