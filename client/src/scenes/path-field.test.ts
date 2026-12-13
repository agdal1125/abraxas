import { expect, it } from "vitest";
import * as THREE from "three";
import { PATH_FIELD_RANGE, PathField } from "./path-field";
import village from "../../../content/world/village.json";

it("rasterises a linear RedFormat DataTexture over bounds.outer at ~0.08 world units per texel", () => {
  const field = new PathField(village.paths, village.bounds.outer);
  expect(field.texel).toBeCloseTo(0.08);
  expect(field.cols).toBeGreaterThan(400);
  expect(field.rows).toBeGreaterThan(400);
  expect(field.texture.format).toBe(THREE.RedFormat);
  expect(field.texture.minFilter).toBe(THREE.LinearFilter);
  expect(field.texture.magFilter).toBe(THREE.LinearFilter);
  expect(field.texture.unpackAlignment).toBe(1);
});

it("rounds the inner corner without widening a straight bank", () => {
  const field = new PathField([{ width: 1, points: [{ x: 2, z: 0 }, { x: 0, z: 0 }, { x: 0, z: 2 }] }], [{ x: -3, z: -3 }, { x: 3, z: 3 }]);
  expect(field.normDistance(.5, .5)).toBeLessThan(.85);
  expect(field.normDistance(.5, 1.5)).toBeCloseTo(1, 1);
});

it("reports normalised distance ~0 at path centre, ~1 at path edge, and >1 outside", () => {
  const outer = [{ x: -5, z: -5 }, { x: 5, z: -5 }, { x: 5, z: 5 }, { x: -5, z: 5 }];
  const field = new PathField([{ width: 0.9, points: [{ x: -2, z: 0 }, { x: 2, z: 0 }] }], outer);

  // Path centreline
  expect(field.normDistance(0, 0)).toBeLessThan(0.12);
  expect(field.edgeDistance(0, 0)).toBeCloseTo(-0.45, 1);

  // Path edge at half-width = 0.45
  expect(field.normDistance(0, 0.45)).toBeCloseTo(1.0, 1);
  expect(field.edgeDistance(0, 0.45)).toBeCloseTo(0, 1);

  // Outside the path
  expect(field.normDistance(0, 1.0)).toBeGreaterThan(1.5);
  expect(field.edgeDistance(0, 1.0)).toBeCloseTo(0.55, 1);
  expect(field.normDistance(0, 4.0)).toBeCloseTo(PATH_FIELD_RANGE, 1);

  // Raw DataTexture R channel matches normalised encoding (0 at centre, ~1/RANGE at edge)
  const ix = Math.floor((0 - field.bounds.minX) / field.texel);
  const izCenter = Math.floor((0 - field.bounds.minZ) / field.texel);
  const izEdge = Math.floor((0.45 - field.bounds.minZ) / field.texel);
  expect(field.data[izCenter * field.cols + ix]! * PATH_FIELD_RANGE / 255).toBeLessThan(0.15);
  expect(Math.abs(field.data[izEdge * field.cols + ix]! * PATH_FIELD_RANGE / 255 - 1)).toBeLessThan(0.1);
});

it("fills 3-way junction triangles cleanly and matches village.json path centres/edges", () => {
  const outer = [{ x: -4, z: -4 }, { x: 4, z: -4 }, { x: 4, z: 4 }, { x: -4, z: 4 }];
  const tri = new PathField([
    { width: 0.9, points: [{ x: 0, z: 0 }, { x: 2, z: 0 }] },
    { width: 0.9, points: [{ x: 2, z: 0 }, { x: 1, z: 1.732 }] },
    { width: 0.9, points: [{ x: 1, z: 1.732 }, { x: 0, z: 0 }] },
  ], outer);
  // Centroid of the 3-way triangle should be inside the filled junction (normDistance == 0)
  expect(tri.normDistance(1, 0.577)).toBeLessThan(0.1);

  // Real village.json path check (plaza segment (-2, 0) -> (0, 0), width 0.9)
  const field = new PathField(village.paths, village.bounds.outer);
  expect(field.normDistance(-1, 0)).toBeLessThan(0.12);
  expect(field.normDistance(-1, 0.45)).toBeCloseTo(1.0, 1);
});

it("runs a dead end near a hall door into a landing there, leaves a door no path reaches bare, and thins out a dead end in open moss", () => {
  const outer = [{ x: -6, z: -6 }, { x: 6, z: -6 }, { x: 6, z: 6 }, { x: -6, z: 6 }];
  // A path from the west stops short of a bakery door (bakery at the origin facing +z, front face at z = 0.7).
  const toDoor = { width: 0.9, points: [{ x: -4, z: 1.5 }, { x: -0.8, z: 1.5 }] };
  // One path ends in open moss far from anything, another where someone stands.
  const stray = { width: 0.9, points: [{ x: 2, z: -4 }, { x: 4, z: -4 }] };
  const toSpot = { width: 0.9, points: [{ x: -4, z: -3 }, { x: -2, z: -3 }] };
  const plain = new PathField([toDoor, stray, toSpot], outer);
  // A second hall stands facing +z at (4, 3) with no path anywhere near its door (front face at z = 3.6).
  const halls = [{ asset: "bakery", x: 0, z: 0, rot: 0 }, { asset: "entrance-house", x: 4, z: 3, rot: 0 }];
  const field = new PathField([toDoor, stray, toSpot], outer, undefined, { props: halls, spots: [{ x: -2, z: -3 }] });

  // A landing just outside the door, which is open moss without the site.
  expect(plain.normDistance(0, 0.9)).toBeGreaterThan(1.5);
  expect(field.normDistance(0, 0.9)).toBeLessThan(1);
  // No pad before the door no path reaches.
  expect(field.normDistance(4, 3.8)).toBeGreaterThan(1.5);
  // The gap between the dead end and the door is now path.
  expect(plain.normDistance(-0.4, 1.2)).toBeGreaterThan(1);
  expect(field.normDistance(-0.4, 1.2)).toBeLessThan(1);
  // The stray path narrows near its tip but keeps its width in the middle.
  expect(plain.normDistance(3.9, -3.75)).toBeLessThan(1);
  expect(field.normDistance(3.9, -3.75)).toBeGreaterThan(1);
  expect(field.normDistance(3, -3.75)).toBeLessThan(1);
  // The end where someone stands keeps its round cap.
  expect(field.normDistance(-1.8, -3)).toBeCloseTo(plain.normDistance(-1.8, -3), 1);
});
