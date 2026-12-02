import * as THREE from "three";
import type { Vec2 } from "../core/world/types";
import { flatIcosahedron, seeded } from "./nature-grass";
import { liteMaterial, wind } from "./nature-wind";

type V3 = [number, number, number];

/** Distance from `origin` along `angle` to the polygon's outline (the farthest crossing, so concave bays do not fool it). */
function reach(outer: Vec2[], origin: Vec2, angle: number): number {
  const dx = Math.cos(angle), dz = Math.sin(angle);
  let best = 0;
  for (let i = 0; i < outer.length; i++) {
    const a = outer[i]!, b = outer[(i + 1) % outer.length]!;
    const ex = b.x - a.x, ez = b.z - a.z, det = dx * ez - dz * ex;
    if (Math.abs(det) < 1e-9) continue;
    const t = ((a.x - origin.x) * ez - (a.z - origin.z) * ex) / det, u = ((a.x - origin.x) * dz - (a.z - origin.z) * dx) / det;
    if (t > 0 && u >= 0 && u <= 1) best = Math.max(best, t);
  }
  return best;
}

const linear = (value: string): V3 => { const c = new THREE.Color(value); return [c.r, c.g, c.b]; };
const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** A point on an egg of radius `R` standing on its blunt end. `u` runs once around it; `v` is 0 at the pointed top and 1 at the bottom. */
function eggPoint(R: number, u: number, v: number): V3 {
  const phi = v * Math.PI, theta = u * Math.PI * 2, ring = Math.sin(phi) * R * (1 - .16 * Math.cos(phi));
  return [Math.cos(theta) * ring, Math.cos(phi) * R * 1.3, Math.sin(theta) * ring];
}

type Shard = { R: number; u0: number; uSpan: number; v0: number; vSpan: number; cols: number; rows: number };

/**
 * One piece of a broken eggshell as a grid of flat facets cut from the egg's surface. Every broken edge is jagged and
 * carries a narrow band of facets tagged as rim (gold); edges that end at a pole or close around the egg have none.
 * Returns triangles in the egg's own space with `height` 0 (lowest point) to 1 for shading.
 */
function shardFacets(shard: Shard, random: () => number): { points: [V3, V3, V3]; rim: boolean }[] {
  const { R, u0, uSpan, v0, vSpan, cols, rows } = shard, closed = uSpan >= 1, v1 = v0 + vSpan;
  // The same band width on the surface both ways: one turn around the egg is nearly twice as long as top to bottom.
  const RIM_V = .045, RIM_U = .027, brokenTop = v0 > 1e-3, brokenBottom = v1 < 1 - 1e-3;
  const us = [...(closed ? [] : [0]), ...Array.from({ length: cols + 1 }, (_, i) => (closed ? 0 : RIM_U) + i / cols * (uSpan - (closed ? 0 : 2 * RIM_U))), ...(closed ? [] : [uSpan])];
  const vs = [...(brokenTop ? [0] : []), ...Array.from({ length: rows + 1 }, (_, j) => (brokenTop ? RIM_V : 0) + j / rows * (vSpan - (brokenTop ? RIM_V : 0) - (brokenBottom ? RIM_V : 0))), ...(brokenBottom ? [vSpan] : [])];
  // Zigzag teeth: each column's broken end and each row's broken side is pushed in or out by its own amount.
  const tooth = (count: number, depth: number) => Array.from({ length: count }, (_, i) => (i % 2 ? 1 : -.4) * depth * (.35 + random() * .65));
  const topTeeth = tooth(us.length, vSpan * .3), bottomTeeth = tooth(us.length, vSpan * .3), leftTeeth = tooth(vs.length, uSpan * .1), rightTeeth = tooth(vs.length, uSpan * .1);
  if (closed) { topTeeth[us.length - 1] = topTeeth[0]!; bottomTeeth[us.length - 1] = bottomTeeth[0]!; }
  const grid = vs.map((v, j) => us.map((u, i) => {
    const along = v / vSpan, across = u / uSpan;
    const vv = v0 + v + (brokenTop ? topTeeth[i]! * (1 - along) ** 2 : 0) - (brokenBottom ? bottomTeeth[i]! * along ** 2 : 0);
    const uu = u0 + u + (closed ? 0 : leftTeeth[j]! * (1 - across) ** 2 - rightTeeth[j]! * across ** 2);
    return eggPoint(R, uu, Math.min(1, Math.max(0, vv)));
  }));
  const facets: { points: [V3, V3, V3]; rim: boolean }[] = [];
  const same = (a: V3, b: V3) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 1e-6;
  for (let j = 0; j < vs.length - 1; j++) for (let i = 0; i < us.length - 1; i++) {
    const a = grid[j]![i]!, b = grid[j]![i + 1]!, c = grid[j + 1]![i]!, d = grid[j + 1]![i + 1]!;
    const rim = (brokenTop && j === 0) || (brokenBottom && j === vs.length - 2) || (!closed && (i === 0 || i === us.length - 2));
    // At a pole the row collapses to one point and one of the two triangles has no area.
    if (!same(a, b)) facets.push({ points: [a, b, c], rim });
    if (!same(c, d)) facets.push({ points: [b, d, c], rim });
  }
  return facets;
}

/**
 * The sky beyond the island's rim: huge floating pieces of a broken pearl eggshell with gold along the cracks, and
 * low violet and teal nebula banks, so the edge of the map opens onto a larger world instead of a bare gradient. One
 * static mesh; the clouds drift in the vertex shader from the shared wind clock. It is only drawn while the player is
 * within a few steps of the rim, since nothing else ever shows it.
 */
export class Backdrop {
  readonly mesh: THREE.Mesh;

  constructor(scene: THREE.Scene, outer: Vec2[], private readonly nearRim: (x: number, z: number) => number) {
    const random = seeded(4242), position: number[] = [], color: number[] = [], drift: number[] = [];
    const center = outer.reduce((c, p) => ({ x: c.x + p.x / outer.length, z: c.z + p.z / outer.length }), { x: 0, z: 0 });
    const tri = (a: V3, b: V3, c: V3, shade: V3, moves = 0, shadeB = shade, shadeC = shade) => { position.push(...a, ...b, ...c); color.push(...shade, ...shadeB, ...shadeC); drift.push(moves, moves, moves); };
    const spot = (angle: number, out: number): Vec2 => { const d = reach(outer, center, angle) + out; return { x: center.x + Math.cos(angle) * d, z: center.z + Math.sin(angle) * d }; };

    // Eggshell ruins. The two shapes that say "broken egg" at a glance are the pointed cap and the open bowl, each with
    // one jagged edge; loose curved splinters fill the gaps between them. Hazier (nearer the twilight sky) the farther they sit.
    const PEARL = linear("#F6F2FA"), PEARL_SHADE = linear("#B9AED6"), GOLD = linear("#FFE6A8"), GOLD_DEEP = linear("#EBC98A"), HAZE = linear("#6F5F9C");
    const PIECES = 14, turn = new THREE.Euler(), moved = new THREE.Vector3();
    for (let k = 0; k < PIECES; k++) {
      const angle = (k + random() * .8) / PIECES * Math.PI * 2, far = random(), R = 1.1 + random() * 1.6 + far * 2.6, haze = .12 + far * .3;
      // The view at the rim shows only a few units past it, so most pieces gather close in; the larger a piece, the
      // farther off it stands, and none of them reaches back over the island's rim.
      const at = spot(angle, 2.2 + R * .6 + far * far * 14), kind = k % 3, u0 = random(), cut = random(), span = random();
      // Bowls ride low with the broken edge up, caps hang higher and askew, splinters tumble freely.
      const shard: Shard = kind === 0 ? { R, u0, uSpan: 1, v0: .5 + cut * .12, vSpan: .5 - cut * .12, cols: 9, rows: 3 }
        : kind === 1 ? { R, u0, uSpan: 1, v0: 0, vSpan: .34 + cut * .12, cols: 9, rows: 3 }
        : { R, u0, uSpan: .2 + span * .14, v0: .2 + cut * .3, vSpan: .26 + span * .12, cols: 4, rows: 3 };
      const lean = kind === 2 ? 1 : kind === 1 ? .7 : .3;
      turn.set((random() - .5) * lean, random() * Math.PI * 2, (random() - .5) * lean);
      // The piece turns about its own middle: a splinter about its centre, a cap or bowl about the egg's axis at its mid height.
      const middle = eggPoint(R, u0 + shard.uSpan / 2, shard.v0 + shard.vSpan / 2), y = -1.6 + random() * 3.4 + (kind === 1 ? 1.2 : 0);
      const pivot: V3 = shard.uSpan < 1 ? middle : [0, middle[1], 0];
      const place = (point: V3): V3 => { moved.set(point[0] - pivot[0], point[1] - pivot[1], point[2] - pivot[2]).applyEuler(turn); return [at.x + moved.x, y + moved.y, at.z + moved.z]; };
      const facets = shardFacets(shard, random).map(facet => ({ rim: facet.rim, points: facet.points.map(place) as [V3, V3, V3] }));
      const low = Math.min(...facets.flatMap(facet => facet.points.map(point => point[1]))), high = Math.max(...facets.flatMap(facet => facet.points.map(point => point[1])));
      for (const { points: [a, b, c], rim } of facets) {
        // Pearl at the top of the piece sinking to lavender below, with a little change from facet to facet.
        const height = ((a[1] + b[1] + c[1]) / 3 - low) / Math.max(high - low, 1e-3), flicker = (random() - .5) * .16;
        const shade = rim ? lerp(GOLD_DEEP, GOLD, height) : lerp(PEARL_SHADE, PEARL, Math.min(1, Math.max(0, height + flicker)));
        // The gold keeps more of its colour through the haze: it is what marks the edge as a crack.
        tri(a, b, c, lerp(shade, HAZE, rim ? haze * .4 : haze));
      }
    }

    // Nebula banks: a few flattened lumps each in violet or teal, low around the island and drifting slowly with the wind.
    const lumps = flatIcosahedron(), p = lumps.getAttribute("position");
    const BANKS: [V3, V3][] = [[linear("#C3B0EC"), linear("#5B4A94")], [linear("#8FD0CE"), linear("#3E6C8C")]];
    for (let k = 0; k < 18; k++) {
      const at = spot(random() * Math.PI * 2, 2.5 + random() ** 2 * 18), y = -4.5 + random() * 5.5, parts = 2 + Math.floor(random() * 2.2);
      const [TOP, UNDER] = BANKS[random() < .62 ? 0 : 1]!;
      for (let part = 0; part < parts; part++) {
        const ox = at.x + (part - parts / 2) * (1.3 + random() * .8), oz = at.z + (random() - .5) * 1.1, s = .5 + random() * .7;
        const point = (i: number): V3 => [ox + p.getX(i) * s * 2.4, y + p.getY(i) * s * .36, oz + p.getZ(i) * s * 1.2];
        for (let i = 0; i < p.count; i += 3) { const a = point(i), b = point(i + 1), c = point(i + 2); tri(a, b, c, a[1] > y ? TOP : UNDER, 1, b[1] > y ? TOP : UNDER, c[1] > y ? TOP : UNDER); }
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(color, 3));
    geometry.setAttribute("drift", new THREE.Float32BufferAttribute(drift, 1));
    geometry.computeVertexNormals();
    const material = liteMaterial({ flat: true });
    material.customProgramCacheKey = () => "nature-backdrop";
    material.onBeforeCompile = shader => {
      shader.uniforms.uTime = wind.uTime; shader.uniforms.uStrength = wind.uStrength;
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nuniform float uTime;\nuniform float uStrength;\nattribute float drift;")
        // Clouds rock slowly back and forth along the wind; islets stay put.
        .replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed.x += drift * sin(uTime * .05 + position.z * .08) * 1.6 * uStrength;\ntransformed.y += drift * sin(uTime * .11 + position.x * .2) * .12 * uStrength;");
    };
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.name = "backdrop"; this.mesh.frustumCulled = false; this.mesh.castShadow = false; this.mesh.receiveShadow = false;
    scene.add(this.mesh);
  }

  update(player: THREE.Vector3): void { this.mesh.visible = this.nearRim(player.x, player.z) < 9; }
}
