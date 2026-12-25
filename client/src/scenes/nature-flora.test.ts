import { expect, it } from "vitest";
import * as THREE from "three";
import { GroundSampler, Obstacles, blocked } from "./nature-grass";
import { BiomeMap, type Biome } from "./nature-biome";
import { bloomKind, clumpLayers } from "./nature-flora";
import { bellGeometry, cloverGeometry, daisyGeometry, fernGeometry, mushroomGeometry, pebbleGeometry, shrubGeometry, starGeometry, tuftGeometry } from "./nature-plants";

function quad(x0: number, x1: number, y: number, rgb: [number, number, number]): THREE.Mesh {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute([x0, y, -2, x0, y, 2, x1, y, -2, x1, y, 2], 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(Array(4).fill(rgb).flat(), 3));
  geometry.setIndex([0, 1, 2, 2, 1, 3]);
  return new THREE.Mesh(geometry);
}

it("measures distance to paths, water, and the terrain edge so tall grass can stay off walking routes", () => {
  const terrain = new THREE.Group();
  terrain.add(quad(-4, 0, 0, [.2, .36, .14]), quad(0, .6, 0, [.49, .27, .11]), quad(.6, 2, -.08, [.36, .67, .63]));
  const ground = new GroundSampler(terrain);
  expect(ground.pathDistance(-1, 0)).toBeCloseTo(1, 0);
  expect(ground.pathDistance(-3.5, 0)).toBeGreaterThan(3);
  expect(ground.waterDistance(-1, 0)).toBeCloseTo(1.6, 0);
  expect(ground.edgeDistance(-3.5, 0)).toBeLessThan(.7);
});

it("finds blockers through the spatial hash exactly as the plain scan does", () => {
  const colliders = [{ type: "circle" as const, x: 0, z: 0, radius: .3 }, { type: "box" as const, x: 4, z: 0, halfX: 1, halfZ: .1, rot: Math.PI / 2 }];
  const solids = new Obstacles(colliders);
  for (const [x, z, margin] of [[.35, 0, .1], [.5, 0, .1], [4, .9, .05], [4.9, 0, .05], [40, 40, .5], [0, .85, .6]] as const) {
    expect(solids.blocked(x, z, margin)).toBe(blocked(x, z, colliders, margin));
  }
});

it("blends zone biomes by distance, and fades the color shift far from every zone", () => {
  const biomes = new BiomeMap({ lake: { x: 0, z: 0 }, smithy: { x: 30, z: 0 } });
  const here: Biome = { tint: [0, 0, 0], flowers: 0, palette: [0, 0, 0, 0], clover: 0, litter: 0, tall: 0, shrub: 0, mushrooms: 0, dry: 0, accent: [0, 0, 0], fern: 0 };
  expect(biomes.at(0, 0, here).dry).toBeLessThan(.05);
  expect(biomes.at(30, 0, here).dry).toBeGreaterThan(.28);
  const lakeTall = biomes.at(0, 0, here).tall;
  expect(lakeTall).toBeGreaterThan(biomes.at(30, 0, here).tall);
  expect(Math.abs(biomes.at(500, 500, here).tint[1]!)).toBeLessThan(1e-6);
});

it("layers a clump without ever adding plants: tall plants gather inward, low cover outward", () => {
  let last = clumpLayers(-1);
  for (let depth = -1; depth <= 1.0001; depth += .05) {
    const here = clumpLayers(depth);
    for (const weight of [here.heart, here.bloom, here.rim]) { expect(weight).toBeGreaterThan(0); expect(weight).toBeLessThanOrEqual(1); }
    expect(here.heart).toBeGreaterThanOrEqual(last.heart);
    expect(here.bloom).toBeGreaterThanOrEqual(last.bloom);
    expect(here.rim).toBeLessThanOrEqual(last.rim);
    last = here;
  }
  expect(clumpLayers(.5).heart).toBeGreaterThan(clumpLayers(0).heart * 3);
  expect(clumpLayers(0).rim).toBeGreaterThan(clumpLayers(.5).rim * 1.5);
});

it("grows every ground plant from the soil and keeps it below faces at its largest size", () => {
  const plants = { tuft: [tuftGeometry(), 1.97], star: [starGeometry(), 1.8], daisy: [daisyGeometry(), 1.8], bell: [bellGeometry(), 1.8], clover: [cloverGeometry(), 1.6], fern: [fernGeometry(), 1.85], pebble: [pebbleGeometry(), 1.4], mushroom: [mushroomGeometry(), 1.5], shrub: [shrubGeometry(), 1] } as const;
  for (const [name, [geometry, scale]] of Object.entries(plants)) {
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox!;
    expect(min.y, name).toBeLessThan(.003);
    expect(max.y * scale, name).toBeLessThan(.33);
    for (const attribute of ["position", "normal", "color"]) expect(geometry.getAttribute(attribute).array.every(Number.isFinite), name).toBe(true);
    const count = geometry.getAttribute("position").count, normal = geometry.getAttribute("normal"), n = new THREE.Vector3();
    expect(geometry.index!.array.every(i => i < count), name).toBe(true);
    for (let i = 0; i < count; i++) expect(n.fromBufferAttribute(normal, i).length(), name).toBeCloseTo(1);
  }
});

it("darkens grass at the root and lightens it at the tip, no higher than an ankle", () => {
  const grass = tuftGeometry(), position = grass.getAttribute("position"), color = grass.getAttribute("color");
  let root = 0, tip = Infinity;
  for (let i = 0; i < position.count; i++) {
    expect(position.getY(i)).toBeLessThan(.1);
    if (position.getY(i) < .001) root = Math.max(root, color.getY(i)); else if (position.getY(i) > .05) tip = Math.min(tip, color.getY(i));
  }
  expect(root).toBeLessThan(tip);
});

it("gathers one kind of blossom in a patch and keeps the tall bells off paths and walls", () => {
  const seen = new Set<number>();
  let same = 0, total = 0;
  for (let x = -20; x < 20; x += .7) for (let z = -20; z < 20; z += .7) {
    const kind = bloomKind(x, z, false, .5);
    seen.add(kind); total++;
    if (bloomKind(x + .25, z, false, .5) === kind) same++;
    for (const roll of [0, .5, .99]) expect(bloomKind(x, z, true, roll)).not.toBe(2);
  }
  expect([...seen].sort()).toEqual([0, 1, 2]);
  expect(same / total).toBeGreaterThan(.75);
});
