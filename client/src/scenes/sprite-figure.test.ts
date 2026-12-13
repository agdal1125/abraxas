import { readdirSync, readFileSync } from "node:fs";
import { afterEach, expect, it, vi } from "vitest";
import * as THREE from "three";
import { CARD_NARROW, leanTilt, pickView, screenSide, SpriteFigure, SPRITES } from "./sprite-figure";
import { SUN_DIRECTION } from "./light-rig";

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
      expect(Math.abs(figure.mesh.scale.y - 1)).toBeLessThanOrEqual(.04);
      expect(Math.abs(figure.mesh.rotation.z)).toBeLessThan(.13);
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
  // The painted view turns through the views in between instead of jumping.
  owner.rotation.y = CAMERA_YAW + Math.PI / 2;
  const seen = new Set<number>([firstU(figure)]);
  for (let i = 0; i < 60; i++) { figure.update(1 / 60); seen.add(firstU(figure)); }
  expect(seen.size).toBeGreaterThan(2);
  expect(firstU(figure)).not.toBe(0);

  const still = figureFacing(CAMERA_YAW, true);
  still.owner.rotation.y = CAMERA_YAW + Math.PI / 2; still.figure.update(.016);
  expect(firstU(still.figure)).not.toBe(0);
  still.figure.play("walk"); still.figure.attend(1); still.figure.update(.5);
  expect(still.figure.mesh.rotation.z).toBe(0); expect(still.figure.mesh.position.y).toBe(0);
  expect(still.figure.mesh.scale.x).toBe(CARD_NARROW); expect(still.figure.mesh.scale.y).toBe(1);
});

it("steps through its four walk frames while walking, and shows the standing frame otherwise", () => {
  vi.stubGlobal("window", { matchMedia: () => ({ matches: false }) });
  const rowsSeen = (key: string, reduce = false) => {
    vi.stubGlobal("window", { matchMedia: () => ({ matches: reduce }) });
    const owner = new THREE.Group(), figure = new SpriteFigure(key, new THREE.Texture());
    owner.add(figure.object); figure.update(.016);
    const uv = figure.mesh.geometry.getAttribute("uv") as THREE.BufferAttribute;
    // Row 0 is the top fifth of a walking atlas (or the whole of a one-row atlas).
    const row = () => Math.round((1 - uv.getY(0)) / (uv.getY(0) - uv.getY(uv.count - 1)));
    const standing = row(); figure.play("walk");
    const walking = new Set<number>();
    for (let i = 0; i < 120; i++) { figure.update(1 / 60); walking.add(row()); }
    figure.play("talk"); figure.update(1 / 60);
    return { standing, walking: [...walking].sort(), after: row(), rows: Math.round(1 / (uv.getY(0) - uv.getY(uv.count - 1))) };
  };
  expect(rowsSeen("player")).toEqual({ standing: 0, walking: [1, 2, 3, 4], after: 0, rows: 5 });
  expect(rowsSeen("player", true).walking).toEqual([0]);
  expect(rowsSeen("demi")).toEqual({ standing: 0, walking: [1, 2, 3, 4], after: 0, rows: 6 });
  expect(rowsSeen("char-a")).toEqual({ standing: 0, walking: [0], after: 0, rows: 1 });
});

/** Canvas size from a WebP header (VP8X, lossy VP8 or lossless VP8L). */
function webpSize(file: Buffer): { width: number; height: number } {
  const kind = file.toString("ascii", 12, 16);
  if (kind === "VP8X") return { width: 1 + file.readUIntLE(24, 3), height: 1 + file.readUIntLE(27, 3) };
  if (kind === "VP8 ") return { width: file.readUInt16LE(26) & 0x3fff, height: file.readUInt16LE(28) & 0x3fff };
  const bits = file.readUInt32LE(21);
  return { width: 1 + (bits & 0x3fff), height: 1 + ((bits >> 14) & 0x3fff) };
}

it("swings Demi's tail in depth in profile without displacing the paws, and resets under reduced motion", () => {
  let reduce = false;
  vi.stubGlobal("window", { matchMedia: () => ({ matches: reduce }) });
  const owner = new THREE.Group(), figure = new SpriteFigure("demi");
  owner.add(figure.object); owner.rotation.y = CAMERA_YAW + Math.PI / 2;
  figure.play("walk");
  const position = figure.mesh.geometry.getAttribute("position"), uv = figure.mesh.geometry.getAttribute("uv");
  let maxDepth = 0, pawDepth = 0, minU = 1, maxU = 0;
  // Cover several complete strides and tail sweeps, regardless of the initial idle offset.
  for (let frame = 0; frame < 360; frame++) {
    figure.update(1 / 60);
    for (let i = 0; i < position.count; i++) {
      maxDepth = Math.max(maxDepth, Math.abs(position.getZ(i)));
      if (position.getY(i) <= .08) pawDepth = Math.max(pawDepth, Math.abs(position.getZ(i)));
      minU = Math.min(minU, uv.getX(i)); maxU = Math.max(maxU, uv.getX(i));
    }
  }
  expect(pawDepth).toBe(0);
  expect(minU).toBeGreaterThanOrEqual(.399);
  expect(maxU).toBeLessThanOrEqual(.601);
  expect(maxDepth).toBeGreaterThan(.025);
  reduce = true; figure.update(.016);
  for (let i = 0; i < position.count; i++) expect(Math.abs(position.getZ(i))).toBe(0);
});

it("does not jump walk phase or vertical hop when setPace() changes after t = 60s", () => {
  vi.stubGlobal("window", { matchMedia: () => ({ matches: false }) });
  const owner = new THREE.Group(), figure = new SpriteFigure("player", new THREE.Texture());
  owner.add(figure.object);
  // Advance idle time past 60s before starting to walk.
  for (let i = 0; i < 60 * 60; i++) figure.update(1 / 60);
  figure.play("walk");
  figure.setPace(1);
  figure.update(1 / 60);
  const uv = figure.mesh.geometry.getAttribute("uv") as THREE.BufferAttribute;
  const row = () => Math.round((1 - uv.getY(0)) / (uv.getY(0) - uv.getY(uv.count - 1)));
  const yBefore = figure.mesh.position.y;
  const rowBefore = row();
  // Abruptly changing pace on the next frame must only advance stride by dt * 11 * pace, never t * 11 * deltaPace.
  figure.setPace(1.8);
  figure.update(1 / 60);
  expect(Math.abs(figure.mesh.position.y - yBefore)).toBeLessThan(.02);
  expect(row() - rowBefore).toBeLessThanOrEqual(1);
});

it("selects all 5 views + mirroring with hysteresis across 360° for 8-direction atlases", () => {
  const edges = [.125 * Math.PI, .375 * Math.PI, .625 * Math.PI, .875 * Math.PI];
  const wobble = THREE.MathUtils.degToRad(4);
  for (let view = 0; view < 5; view++) {
    const center = view * (Math.PI / 4);
    expect(pickView(center, -1, 5)).toBe(view);
    expect(pickView(-center, -1, 5)).toBe(view);
  }
  for (let i = 0; i < edges.length; i++) {
    expect(pickView(edges[i]! + wobble, i, 5)).toBe(i);
    expect(pickView(edges[i]! - wobble, i + 1, 5)).toBe(i + 1);
  }

  vi.stubGlobal("window", { matchMedia: () => ({ matches: false }) });
  const owner = new THREE.Group(), figure = new SpriteFigure("resident-postman", new THREE.Texture());
  owner.add(figure.object);
  const uv = figure.mesh.geometry.getAttribute("uv") as THREE.BufferAttribute;
  const views = [0, 45, 90, 135, 180, -45, -90, -135].map(deg => {
    owner.rotation.y = CAMERA_YAW + THREE.MathUtils.degToRad(deg);
    figure.update(.2);
    return { deg, u0: Number(uv.getX(0).toFixed(2)), u1: Number(uv.getX(figure.mesh.geometry.parameters.widthSegments).toFixed(2)), scaleX: figure.mesh.scale.x };
  });
  expect(views).toEqual([
    { deg: 0, u0: 0, u1: .2, scaleX: CARD_NARROW },
    { deg: 45, u0: .4, u1: .2, scaleX: CARD_NARROW },
    { deg: 90, u0: .6, u1: .4, scaleX: CARD_NARROW },
    { deg: 135, u0: .8, u1: .6, scaleX: CARD_NARROW },
    { deg: 180, u0: .8, u1: 1, scaleX: CARD_NARROW },
    { deg: -45, u0: .2, u1: .4, scaleX: CARD_NARROW },
    { deg: -90, u0: .4, u1: .6, scaleX: CARD_NARROW },
    { deg: -135, u0: .6, u1: .8, scaleX: CARD_NARROW },
  ]);

  // Wobbling on any 5-col boundary never flickers between adjacent views.
  for (const edge of edges) {
    owner.rotation.y = CAMERA_YAW + edge;
    figure.update(.2);
    let changes = 0, shown = firstU(figure);
    for (let i = 0; i < 120; i++) {
      owner.rotation.y = CAMERA_YAW + edge + (i % 2 ? wobble : -wobble);
      figure.update(1 / 60);
      if (firstU(figure) !== shown) { changes++; shown = firstU(figure); }
    }
    expect(changes).toBeLessThanOrEqual(1);
  }
});

it.each(["resident-villager-a", "resident-villager-b"])("keeps both eyes visible while %s speaks, then follows the passer-by again", key => {
  const owner = new THREE.Group(), figure = new SpriteFigure(key);
  owner.add(figure.object);
  for (const side of [-1, 1]) {
    owner.rotation.y = CAMERA_YAW + side * Math.PI / 4;
    for (const state of ["idle", "talk", "idle"] as const) {
      figure.play(state);
      for (let i = 0; i < 24; i++) figure.update(1 / 60);
      expect(firstU(figure)).toBeCloseTo(state === "talk" ? 0 : side > 0 ? .4 : .2);
    }
  }
});

it.each(["char-a", "char-b", "char-c", "char-d", "resident-stage", "resident-tasting"])("gives %s a single speaking gesture with no cue once silent", key => {
  for (const side of [-1, 1]) {
    vi.stubGlobal("window", { matchMedia: () => ({ matches: false }) });
    const owner = new THREE.Group(), figure = new SpriteFigure(key, new THREE.Texture());
    owner.add(figure.object);
    owner.rotation.y = CAMERA_YAW + side * Math.PI / 4;
    figure.update(.2);
    const home = firstU(figure);
    figure.play("talk"); figure.update(.2);
    expect(firstU(figure)).toBeCloseTo(side > 0 ? 1 : 5 / 6);
    figure.play("idle"); figure.update(.01);
    expect(firstU(figure)).toBe(home);
    figure.play("talk");
    for (let i = 0; i < 120; i++) figure.update(1 / 60);
    expect(firstU(figure)).toBe(home);
    vi.stubGlobal("window", { matchMedia: () => ({ matches: true }) });
    figure.play("idle"); figure.play("talk"); figure.update(.3);
    expect(firstU(figure)).toBe(home);
  }
});

it("draws every card at the proportions of its painted atlas", () => {
  const folder = new URL("../../public/assets/abraxas/sprites/", import.meta.url);
  const listed = Object.values(SPRITES).map(sprite => `${sprite.file}.webp`).sort();
  expect(readdirSync(folder).sort()).toEqual(listed);
  for (const sprite of Object.values(SPRITES)) {
    const { width, height } = webpSize(readFileSync(new URL(`${sprite.file}.webp`, folder)));
    const cols = (sprite.cols ?? 3) + (sprite.gestures ? 1 : 0);
    const rows = sprite.seated ? 6 : sprite.walk ? 5 : 1;
    expect([width % cols, height % rows], sprite.file).toEqual([0, 0]);
    expect(Math.abs(width / cols / (height / rows) - sprite.aspect), sprite.file).toBeLessThan(.002);
  }
});

it("casts the figure's silhouette toward the sun from a twin the view camera never draws", () => {
  const { owner, figure } = figureFacing(CAMERA_YAW, false), view = new THREE.OrthographicCamera();
  const sun = new THREE.Vector2(SUN_DIRECTION.x, SUN_DIRECTION.z).normalize();
  expect(figure.mesh.castShadow).toBe(false);
  expect(figure.shadow.castShadow).toBe(true);
  expect(figure.shadow.layers.test(view.layers)).toBe(false);
  figure.play("walk");
  for (const yaw of [0, 1.3, Math.PI, -2]) {
    owner.rotation.y = yaw; figure.update(1 / 60); owner.updateMatrixWorld(true);
    const facing = figure.shadow.getWorldDirection(new THREE.Vector3());
    expect(Math.abs(new THREE.Vector2(facing.x, facing.z).normalize().dot(sun)), `yaw ${yaw}`).toBeGreaterThan(.99);
    // Same geometry, so the shadow shows the painted view, mirroring and walk frame the camera sees.
    expect(figure.shadow.geometry).toBe(figure.mesh.geometry);
  }
});

it("keeps the five story poses away from movement and returns to the standing portrait", () => {
  vi.stubGlobal("window", { matchMedia: () => ({ matches: false }) });
  const owner = new THREE.Group(), actor = new SpriteFigure("player");
  owner.rotation.y = CAMERA_YAW;
  owner.add(actor.object);
  const uv = actor.mesh.geometry.getAttribute("uv");
  const poses = ["sleep", "awake", "rising", "wish", "offer"] as const;
  poses.forEach((gesture, row) => {
    actor.gesture = gesture; actor.update(1 / 60);
    expect(uv.getX(0)).toBeCloseTo(5 / 6);
    expect(uv.getY(0)).toBeCloseTo(1 - row / 5);
  });
  actor.gesture = "sleep"; actor.update(1 / 60);
  actor.gesture = null; actor.update(1 / 60);
  expect(uv.getX(0)).toBe(0);
  actor.gesture = "offer"; actor.play("walk"); actor.update(.05);
  expect(uv.getX(0)).toBe(0);
});
