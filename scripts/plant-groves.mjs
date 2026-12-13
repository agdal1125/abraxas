#!/usr/bin/env node
// Plants tree groves, bush borders at hall feet, and shore reeds into content/world/village.json as `nature-grove-*`
// placements. Re-running replaces every earlier `nature-grove-*` entry, so the result only depends on this file and the
// rest of the map. Usage: node scripts/plant-groves.mjs [--dry]
//
// Rules (world units; the camera looks from the +x+z diagonal down 35 degrees):
// - Nothing stands on a path, a bridge, the shore, or within reach of a character, a zone, or a placed prop.
// - A crown hides the ground up to about 1.43 x its height behind it (toward -x-z). Trees and bushes are only planted
//   where that hidden strip holds no path and no spot where someone stands, so walkers and cards are never covered.
// - Groves go where the meadow is emptiest first, and each zone keeps its own tree species and mix.
// - Since 2026-12-11, step 4 also plants trees beside paths in the middle of the screen. Their crowns may hide a stretch
//   of path or meadow, because foliage turns see-through in front of characters (client/src/scenes/nature-reveal.ts).
//   Characters and errand props show through too; the spawn, hall fronts, zone markers, and signboards stay uncovered.
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(import.meta.url), "../..");
const mapFile = join(root, "content/world/village.json");
const map = JSON.parse(readFileSync(mapFile, "utf8"));
const assets = JSON.parse(readFileSync(join(root, "content/assets/manifest.json"), "utf8")).assets;
const dry = process.argv.includes("--dry");

let seed = 20261210;
const random = () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = list => list[Math.floor(random() * list.length)];

const keep = map.props.filter(p => !p.id.startsWith("nature-grove-"));
const segDist = (p, a, b) => {
  const dx = b.x - a.x, dz = b.z - a.z, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(p.x - a.x - t * dx, p.z - a.z - t * dz);
};
const polyDist = (p, poly) => { let d = Infinity; for (let i = 0; i < poly.length; i++) d = Math.min(d, segDist(p, poly[i], poly[(i + 1) % poly.length])); return d; };
const inside = (p, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a.z > p.z) !== (b.z > p.z) && p.x < (b.x - a.x) * (p.z - a.z) / (b.z - a.z) + a.x) c = !c; } return c; };
/** Distance from a path's edge (negative on the sand). */
const pathEdge = p => { let d = Infinity; for (const path of map.paths) for (let i = 1; i < path.points.length; i++) d = Math.min(d, segDist(p, path.points[i - 1], path.points[i]) - path.width / 2); return d; };
const lake = map.bounds.holes[0];
const bridges = map.bounds.bridges.map(b => b.points);
const ground = p => inside(p, map.bounds.outer) && polyDist(p, map.bounds.outer) > .9 && !inside(p, lake) && polyDist(p, lake) > .55 && !bridges.some(b => inside(p, b) || polyDist(p, b) < .7);

// Everything that is not plain meadow: placed props (every errand included, since any can be on stage) with their
// footprint, characters, and zones where someone stands or walks to.
const footprint = p => {
  const shapes = assets[p.asset]?.collision ?? [];
  const scale = (assets[p.asset]?.scale ?? 1) * (p.scale ?? 1);
  return Math.max(.15, ...shapes.map(s => (s.type === "circle" ? s.radius : Math.hypot(s.halfX, s.halfZ)) * scale + Math.hypot(s.x, s.z) * scale));
};
const solids = [...keep.map(p => ({ x: p.x, z: p.z, r: footprint(p), small: !(assets[p.asset]?.collision?.length) })), ...map.actors.map(a => ({ x: a.x, z: a.z, r: .3, small: false }))];
const spots = [...map.actors, ...Object.values(map.zones), ...keep.filter(p => /^(moka|lumi|echo|or)-/.test(p.id) || /^(prop-|signboard$|bench$|well$|festival-stage$|streetlight$)/.test(p.asset))];
const FORWARD = { x: Math.SQRT1_2, z: Math.SQRT1_2 };
const SPOT_CLEAR = 1.6;

/**
 * True when the strip of ground hidden behind an object of this height and half-width holds no path and no standing
 * spot. The strip is sampled along its middle and both edges.
 */
function hidesNothing(p, height, half = 0) {
  const side = { x: -FORWARD.z, z: FORWARD.x };
  for (let d = .2; d <= height * 1.43 + .25; d += .2) for (const w of half ? [-half, 0, half] : [0]) {
    const q = { x: p.x - FORWARD.x * d + side.x * w, z: p.z - FORWARD.z * d + side.z * w };
    if (pathEdge(q) < .15) return false;
    if (spots.some(s => Math.hypot(s.x - q.x, s.z - q.z) < .8)) return false;
  }
  return true;
}
const placed = [];
function free(p, radius, gap) {
  if (!ground(p)) return false;
  if (solids.some(s => Math.hypot(s.x - p.x, s.z - p.z) < s.r + radius + gap)) return false;
  return placed.every(s => Math.hypot(s.x - p.x, s.z - p.z) >= s.r + radius + gap * .5);
}
function plant(asset, p, scale, radius) {
  placed.push({ asset, x: +p.x.toFixed(3), z: +p.z.toFixed(3), rot: +(random() * Math.PI * 2).toFixed(3), scale: +scale.toFixed(2), r: radius });
}

// Zone character: which trees grow there, how many bushes ring them, and which flower cluster sits at the bushes' feet.
const ZONES = {
  entrance: { trees: ["tree-round", "tree-young", "tree-young"], flowers: ["flower-cluster-white", "flower-cluster-yellow"] },
  plaza: { trees: ["tree-round"], flowers: ["flower-cluster-white", "flower-cluster-pink"] },
  bakery: { trees: ["tree-young", "tree-young", "tree-round"], flowers: ["flower-cluster-pink", "flower-cluster-yellow", "flower-cluster-red"] },
  library: { trees: ["tree-layered", "tree-layered", "tree-slender"], flowers: ["flower-cluster-purple", "flower-cluster-white"] },
  smithy: { trees: ["tree-slender", "tree-round"], flowers: ["flower-cluster-yellow", "flower-cluster-red"] },
  lake: { trees: ["tree-round", "tree-layered"], flowers: ["flower-cluster-white", "flower-cluster-purple"] },
  gate: { trees: ["tree-layered", "tree-slender", "tree-slender"], flowers: ["flower-cluster-purple", "flower-cluster-white"] },
};
const zoneOf = p => Object.keys(ZONES).reduce((best, id) => Math.hypot(map.zones[id].x - p.x, map.zones[id].z - p.z) < Math.hypot(map.zones[best].x - p.x, map.zones[best].z - p.z) ? id : best, "plaza");
const BUSH_HEIGHT = .45;
// Height and crown half-width of every tree model at scale 1, read from the GLB bounds.
const TREES = { "tree-layered": [1.8, .55], "tree-round": [1.5, .5], "tree-slender": [1.6, .35], "tree-young": [1.2, .33] };
const treeRadius = asset => assets[asset].collision[0]?.radius ?? .2;

// 1. Shore (first, so groves leave the waterline to the reeds): reeds in small stands along the lake edge, away from the bridge and the pavilion deck.
for (let i = 0; i < lake.length; i++) for (const off of [.6, 1]) {
  const a = lake[i], b = lake[(i + 1) % lake.length];
  const nx = -(b.z - a.z), nz = b.x - a.x, len = Math.hypot(nx, nz) || 1;
  for (const sign of [1, -1]) {
    const p = { x: (a.x + b.x) / 2 + sign * nx / len * off, z: (a.z + b.z) / 2 + sign * nz / len * off };
    if (inside(p, lake) || !inside(p, map.bounds.outer) || bridges.some(br => polyDist(p, br) < 1.2) || pathEdge(p) < .5) continue;
    if (spots.some(s => Math.hypot(s.x - p.x, s.z - p.z) < 1.2) || solids.some(s => Math.hypot(s.x - p.x, s.z - p.z) < s.r + .4)) continue;
    if (placed.some(q => Math.hypot(q.x - p.x, q.z - p.z) < q.r + .45) || random() < .3 || !hidesNothing(p, .4)) continue;
    plant(random() < .7 ? "water-reed" : "grass-tuft", p, .85 + random() * .35, .1);
  }
}

// 2. Groves: repeatedly take the emptiest meadow point (farthest from every path, prop, and earlier grove). Trees go
// only where their crown hides nothing; where none fits, the island is a thicket of bushes and flowers instead.
const grid = [];
for (let x = -18; x <= 19; x += .4) for (let z = -18; z <= 19; z += .4) {
  const p = { x: x + (random() - .5) * .3, z: z + (random() - .5) * .3 };
  if (ground(p) && pathEdge(p) > .9 && spots.every(s => Math.hypot(s.x - p.x, s.z - p.z) > SPOT_CLEAR)) grid.push(p);
}
const visited = [];
const emptiness = p => Math.min(pathEdge(p) * .8, ...solids.filter(s => !s.small).map(s => Math.hypot(s.x - p.x, s.z - p.z) - s.r), ...placed.map(s => Math.hypot(s.x - p.x, s.z - p.z) - s.r), ...visited.map(s => Math.hypot(s.x - p.x, s.z - p.z) - 1), polyDist(p, map.bounds.outer) * 1.4);
const GROVES = 140;
for (let g = 0; g < GROVES; g++) {
  let best, score = 1.05; // a meadow narrower than this is left as breathing room
  for (const p of grid) { const e = emptiness(p); if (e > score) { score = e; best = p; } }
  if (!best) break;
  visited.push(best);
  const zone = ZONES[zoneOf(best)];
  const reach = Math.min(1.7, score * .75);
  let trees = 0;
  const want = score > 2.4 ? 3 : score > 1.7 ? 2 : 1;
  for (let tries = 0; tries < 60 && trees < want; tries++) {
    const a = random() * Math.PI * 2, r = (trees === 0 ? random() * .4 : .55 + random() * .5) * reach;
    const p = { x: best.x + Math.cos(a) * r, z: best.z + Math.sin(a) * r };
    // Fall back to the smallest tree when the zone's own species would hide a path.
    const asset = tries > 30 ? "tree-young" : trees === 0 ? zone.trees[0] : pick(zone.trees), scale = .85 + random() * .3, [height, half] = TREES[asset];
    if (pathEdge(p) < .9 || spots.some(s => Math.hypot(s.x - p.x, s.z - p.z) < SPOT_CLEAR) || !free(p, treeRadius(asset), .65) || !hidesNothing(p, height * scale, half * scale)) continue;
    plant(asset, p, scale, Math.max(treeRadius(asset), half * scale)); trees++;
  }
  // Under-storey: bushes and a flower cluster around the grove, so it is a planted island and not a lone pole.
  let bushes = 0;
  const wantBushes = trees ? 2 + (score > 2.4 ? 2 : 1) : 3;
  for (let tries = 0; tries < 60 && bushes < wantBushes; tries++) {
    const a = random() * Math.PI * 2, r = (trees ? .6 + random() * .8 : random() * .7) * reach + (trees ? .3 : 0);
    const p = { x: best.x + Math.cos(a) * r, z: best.z + Math.sin(a) * r };
    if (pathEdge(p) < .55 || spots.some(s => Math.hypot(s.x - p.x, s.z - p.z) < 1.1) || !free(p, .22, .15) || !hidesNothing(p, BUSH_HEIGHT, .2)) continue;
    plant("bush", p, .8 + random() * .45, .28); bushes++;
    for (let k = 0; k < 2; k++) {
      const fa = random() * Math.PI * 2, fr = .42 + random() * .3;
      const f = { x: p.x + Math.cos(fa) * fr, z: p.z + Math.sin(fa) * fr };
      if (pathEdge(f) > .45 && free(f, .12, .02)) plant(pick(zone.flowers), f, .9 + random() * .4, .12);
    }
  }
}

// 3. Hall feet: a few bushes and flower clusters against the walls of every hall, on the sides no path reaches.
for (const hall of keep.filter(p => /^(entrance-house|bakery|library|smithy|plaza-hall|lake-pavilion)$/.test(p.asset))) {
  const shape = assets[hall.asset].collision[0], zone = ZONES[zoneOf(hall)];
  const c = Math.cos(hall.rot ?? 0), s = Math.sin(hall.rot ?? 0);
  let count = 0;
  for (let k = 0; k < 16 && count < 4; k++) {
    const side = k % 4, along = (random() - .5) * 1.6, out = .4 + random() * .25;
    const lx = side === 0 ? shape.halfX + out : side === 1 ? -shape.halfX - out : along * shape.halfX;
    const lz = side === 2 ? shape.halfZ + out : side === 3 ? -shape.halfZ - out : along * shape.halfZ;
    const p = { x: hall.x + c * lx + s * lz, z: hall.z - s * lx + c * lz };
    if (!ground(p) || pathEdge(p) < .6 || spots.some(q => Math.hypot(q.x - p.x, q.z - p.z) < 1.1) || placed.some(q => Math.hypot(q.x - p.x, q.z - p.z) < .5) || !hidesNothing(p, BUSH_HEIGHT)) continue;
    if (count % 2 === 0) plant("bush", p, .7 + random() * .3, .3); else plant(pick(zone.flowers), p, 1 + random() * .3, .12);
    count++;
  }
}

// 4. Middle-of-screen trees: beside the paths near the halls, where the eye goes. Each keeps clear of the sand and of
// other trees, so the paths read as tree-lined rather than walled in. Characters and tappable props show through
// crowns in front of them (nature-reveal.ts), so a crown may stand in front of them. Still uncovered: the zone markers,
// which have no body to show through, the spawn and hall fronts, where the player first stands in each place, and the
// signboards, which can be read at any time.
const targets = [map.spawn, ...["entrance", "plaza", "bakery", "library", "smithy", "lake", "gate"].map(id => map.zones[id]), ...keep.filter(p => p.asset === "signboard")];
function hidesNoTarget(p, height, half = 0) {
  const side = { x: -FORWARD.z, z: FORWARD.x };
  for (let d = .2; d <= height * 1.43 + .25; d += .2) for (const w of half ? [-half, 0, half] : [0]) {
    const q = { x: p.x - FORWARD.x * d + side.x * w, z: p.z - FORWARD.z * d + side.z * w };
    if (targets.some(s => Math.hypot(s.x - q.x, s.z - q.z) < .7)) return false;
  }
  return true;
}
const HUBS = ["entrance", "plaza", "bakery", "library", "smithy", "lake", "gate"].map(id => map.zones[id]);
const trees = () => placed.filter(q => q.asset.startsWith("tree-"));
const roadside = [];
for (let x = -18; x <= 19; x += .5) for (let z = -18; z <= 19; z += .5) {
  const p = { x: x + (random() - .5) * .4, z: z + (random() - .5) * .4 };
  const edge = pathEdge(p);
  if (edge < .55 || edge > 2.6 || !ground(p) || HUBS.every(h => Math.hypot(h.x - p.x, h.z - p.z) > 8)) continue;
  // The errand's two routes are a choice; neither may gain trees the other lacks, so their surroundings stay as they were.
  if (Object.entries(map.zones).some(([id, z]) => id.startsWith("moka-route-") && Math.hypot(z.x - p.x, z.z - p.z) < 3.5)) continue;
  // The first free-walk screen (entrance) and the plaza are seen most, so their roadsides are offered first.
  const seen = [map.zones.entrance, map.zones.plaza].some(h => Math.hypot(h.x - p.x, h.z - p.z) < 5);
  roadside.push({ p, roll: random() - (seen ? .6 : 0) });
}
roadside.sort((a, b) => a.roll - b.roll);
let middle = 0;
for (const { p } of roadside) {
  if (middle >= 48) break;
  const zone = ZONES[zoneOf(p)], asset = pick(zone.trees), scale = .9 + random() * .25, [height, half] = TREES[asset];
  // Small ground plants may sit under a crown, just not on the trunk. Anything with a collider keeps a walker's width
  // away, so the trunk never pinches a gap narrower than the player next to a fence or a bench.
  const r = treeRadius(asset);
  if (spots.some(s => Math.hypot(s.x - p.x, s.z - p.z) < .9) || solids.some(s => Math.hypot(s.x - p.x, s.z - p.z) < (s.small ? .35 : s.r + r + .5))) continue;
  if (placed.some(q => Math.hypot(q.x - p.x, q.z - p.z) < (q.asset.startsWith("flower-") ? .3 : q.r + r + .25))) continue;
  if (trees().some(q => Math.hypot(q.x - p.x, q.z - p.z) < 2.3) || !hidesNoTarget(p, height * scale, half * scale)) continue;
  plant(asset, p, scale, Math.max(treeRadius(asset), half * scale)); middle++;
  // A bush and a flower cluster at the foot, on the side away from the path.
  for (let tries = 0; tries < 8; tries++) {
    const a = random() * Math.PI * 2, f = { x: p.x + Math.cos(a) * .55, z: p.z + Math.sin(a) * .55 };
    if (pathEdge(f) < .45 || spots.some(s => Math.hypot(s.x - f.x, s.z - f.z) < 1.1) || !free(f, .12, .05)) continue;
    plant(tries % 2 ? "bush" : pick(zone.flowers), f, .75 + random() * .3, tries % 2 ? .25 : .12);
    break;
  }
}

// 5. Variant mixing: assign bush and tree-young variants in a post-pass so positions and colliders stay unchanged while
// nearby plants of the same species never share the same silhouette.
const VARIANT_SETS = {
  bush: ["bush", "bush-tall", "bush-spread"],
  "tree-young": ["tree-young", "tree-young-twin", "tree-young-lean"],
};
const VARIANT_NEAR = 4.5;
for (const [base, variants] of Object.entries(VARIANT_SETS)) {
  const assigned = keep.filter(p => variants.includes(p.asset)).map(p => ({ x: p.x, z: p.z, asset: p.asset }));
  for (const item of placed) {
    if (item.asset !== base) continue;
    const near = assigned.filter(q => Math.hypot(q.x - item.x, q.z - item.z) < VARIANT_NEAR);
    const used = new Set(near.map(q => q.asset));
    const fresh = variants.filter(v => !used.has(v));
    let chosen;
    if (fresh.length) {
      chosen = pick(fresh);
    } else {
      near.sort((a, b) => Math.hypot(a.x - item.x, a.z - item.z) - Math.hypot(b.x - item.x, b.z - item.z));
      const closest = near[0]?.asset;
      chosen = pick(variants.filter(v => v !== closest));
    }
    item.asset = chosen;
    assigned.push({ x: item.x, z: item.z, asset: chosen });
  }
}

const counts = placed.reduce((acc, p) => ({ ...acc, [p.asset]: (acc[p.asset] ?? 0) + 1 }), {});
console.log(`planted ${placed.length}:`, counts);
if (!dry) {
  // Edit the text instead of re-serialising the map, so hand-written numbers elsewhere keep their spelling.
  let text = readFileSync(mapFile, "utf8").replace(/,\n    \{\n      "id": "nature-grove-[^}]*\}/g, "");
  const entries = placed.map((p, i) => `,\n    {\n      "id": "nature-grove-${i + 1}",\n      "asset": "${p.asset}",\n      "x": ${p.x},\n      "z": ${p.z},\n      "rot": ${p.rot},\n      "scale": ${p.scale}\n    }`).join("");
  const end = text.indexOf("\n  ],\n  \"coast\"");
  if (end < 0) throw new Error("props array end not found");
  text = text.slice(0, end) + entries + text.slice(end);
  JSON.parse(text);
  writeFileSync(mapFile, text);
}
