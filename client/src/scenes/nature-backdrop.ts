import * as THREE from "three";
import type { Vec2 } from "../core/world/types";
import { seeded } from "./nature-grass";
import { wind } from "./nature-wind";
import { TO_CAMERA } from "./light-rig";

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

// Split a long edge on the egg's surface without adding teeth to the broken rim.
function shellMidpoint(a: V3, b: V3, R: number): V3 {
  const x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2.6, z = (a[2] + b[2]) / 2;
  const width = 1 - .16 * y / R;
  const r = Math.max(1e-6, Math.hypot(x / width, y, z / width));
  const scale = (R - .16 * R * y / r) / (r * width);
  return [x * scale, 1.3 * R * y / r, z * scale];
}

type Shard = { R: number; u0: number; uSpan: number; v0: number; vSpan: number; cols: number; rows: number };

/**
 * One piece of a broken eggshell as a curved grid cut from the egg's surface. Every broken edge is jagged and
 * carries a narrow band of facets tagged as rim (gold); edges that end at a pole or close around the egg have none.
 * Returns triangles in the egg's own space.
 */
function shardFacets(shard: Shard, random: () => number): { points: [V3, V3, V3]; rim: boolean }[] {
  const { R, u0, uSpan, v0, vSpan, cols, rows } = shard, closed = uSpan >= 1, v1 = v0 + vSpan;
  // The same band width on the surface both ways: one turn around the egg is nearly twice as long as top to bottom.
  const RIM_V = .019, RIM_U = .012, brokenTop = v0 > 1e-3, brokenBottom = v1 < 1 - 1e-3;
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
 * The sky beyond the island's rim: floating pieces of a broken pearl eggshell with gold along the cracks, standing
 * in layered violet and teal mist, so the edge of the map opens onto a larger world instead of a bare gradient. One
 * static mesh for the shell and one translucent mesh for the mist, which drifts in the vertex shader from the shared wind
 * clock. Both are only drawn while the player is within a few steps of the rim, since nothing else ever shows them.
 */
export class Backdrop {
  readonly mesh: THREE.Mesh;
  readonly mist: THREE.Mesh;

  constructor(scene: THREE.Scene, outer: Vec2[], private readonly nearRim: (x: number, z: number) => number) {
    const random = seeded(4242), position: number[] = [], color: number[] = [], normal: number[] = [];
    const center = outer.reduce((c, p) => ({ x: c.x + p.x / outer.length, z: c.z + p.z / outer.length }), { x: 0, z: 0 });
    const spot = (angle: number, out: number): Vec2 => { const d = reach(outer, center, angle) + out; return { x: center.x + Math.cos(angle) * d, z: center.z + Math.sin(angle) * d }; };

    // Eggshell ruins. The two shapes that say "broken egg" at a glance are the pointed cap and the open bowl, each with
    // one jagged edge; loose curved splinters fill the gaps between them. Hazier (nearer the twilight sky) the farther they sit.
    const PEARL = linear("#DDD3F2"), PEARL_SHADE = linear("#8072AF"), GOLD = linear("#FFDC8E"), GOLD_DEEP = linear("#FFAB57"), HAZE = linear("#6F5F9C");
    const EDGE = linear("#A9DAFF");
    const PIECES = 14, turn = new THREE.Euler(), moved = new THREE.Vector3();
    for (let k = 0; k < PIECES; k++) {
      const angle = (k + random() * .8) / PIECES * Math.PI * 2, far = random(), R = .27 + random() * .36 + far * .56, haze = .12 + far * .3;
      // The view at the rim shows only a few units past it, so most pieces gather close in; the larger a piece, the
      // farther off it stands, and none of them reaches back over the island's rim.
      const at = spot(angle, 1.08 + R * .72 + far * far * 3.6), kind = k % 3, u0 = random(), cut = random(), span = random();
      // Bowls ride low with the broken edge up, caps hang higher and askew, splinters tumble freely.
      const shard: Shard = kind === 0 ? { R, u0, uSpan: 1, v0: .5 + cut * .12, vSpan: .5 - cut * .12, cols: 9, rows: 3 }
        : kind === 1 ? { R, u0, uSpan: 1, v0: 0, vSpan: .34 + cut * .12, cols: 9, rows: 3 }
        : { R, u0, uSpan: .2 + span * .14, v0: .2 + cut * .3, vSpan: .26 + span * .12, cols: 4, rows: 3 };
      const lean = kind === 2 ? 1 : kind === 1 ? .7 : .3;
      turn.set((random() - .5) * lean, random() * Math.PI * 2, (random() - .5) * lean);
      // The piece turns about its own middle: a splinter about its centre, a cap or bowl about the egg's axis at its mid height.
      const middle = eggPoint(R, u0 + shard.uSpan / 2, shard.v0 + shard.vSpan / 2), y = -.44 + random() * .82 + (kind === 1 ? .22 : 0);
      const pivot: V3 = shard.uSpan < 1 ? middle : [0, middle[1], 0];
      const place = (point: V3): V3 => { moved.set(point[0] - pivot[0], point[1] - pivot[1], point[2] - pivot[2]).applyEuler(turn); return [at.x + moved.x, y + moved.y, at.z + moved.z]; };
      const facets = shardFacets(shard, random);
      const heights = facets.flatMap(facet => facet.points.map(p => place(p)[1]));
      const low = Math.min(...heights), spanY = Math.max(1e-3, Math.max(...heights) - low);
      for (const { points: [a, b, c], rim } of facets) {
        const fleck = (random() - .5) * .012;
        const ab = shellMidpoint(a, b, R), bc = shellMidpoint(b, c, R), ca = shellMidpoint(c, a, R);
        for (const p of [a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca]) {
          const point = place(p);
          const height = THREE.MathUtils.clamp((point[1] - low) / spanY + fleck, 0, 1);
          const shade = rim ? lerp(GOLD_DEEP, GOLD, height) : lerp(PEARL_SHADE, PEARL, height);
          // The normal follows the egg's taper and stays continuous across the gold seam.
          const t = p[1] / (R * 1.3), width = 1 - .16 * t;
          moved.set(p[0] * 1.3 / width, R * (t * width + .16 * (1 - t * t)), p[2] * 1.3 / width).normalize().applyEuler(turn);
          position.push(...point);
          normal.push(moved.x, moved.y, moved.z);
          const edge = (1 - Math.abs(moved.dot(TO_CAMERA))) ** 3;
          if (rim) color.push(shade[0] * 2.6, shade[1] * 2.4, shade[2] * 2);
          else color.push(...lerp(lerp(shade, HAZE, haze), EDGE, edge * .65));
        }
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(color, 3));
    geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
    const shell = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, vertexColors: true, emissive: "#392E58" });
    this.mesh = new THREE.Mesh(geometry, shell);
    this.mesh.name = "backdrop"; this.mesh.frustumCulled = false; this.mesh.castShadow = false; this.mesh.receiveShadow = false;
    scene.add(this.mesh);

    // Mist below the rim in three layers, deeper and wider the farther out: flat sheets whose alpha falls off smoothly to
    // a wavy edge (worked out per pixel, so no facet shows), so the ruins stand in banks of fog. Lit lumps here read as
    // solid crystal blocks hovering over the rim.
    const mist: number[] = [], tint: number[] = [], sheet: number[] = [];
    const MIST: V3[] = [linear("#8C78C8"), linear("#5A97A8")], PAD = 1.3;
    const LAYERS = [
      { count: 7, y: -1.1, near: 1.2, far: 5, size: 1.6, grow: 1.2, alpha: .3 },
      { count: 8, y: -2.4, near: 2.5, far: 11, size: 2.4, grow: 1.8, alpha: .38 },
      { count: 7, y: -3.9, near: 5, far: 22, size: 3.4, grow: 2.6, alpha: .46 },
    ];
    for (const layer of LAYERS) for (let k = 0; k < layer.count; k++) {
      const at = spot(random() * Math.PI * 2, layer.near + random() * (layer.far - layer.near)), y = layer.y + (random() - .5) * .5;
      const rx = layer.size + random() * layer.grow, rz = rx * (.45 + random() * .2), spin = random() * Math.PI, tone = MIST[random() < .62 ? 0 : 1]!, phase = random() * 6.28;
      // One quad over the sheet's box; `sheet` carries the position inside the ellipse (edge at length 1), opacity, and phase.
      const corner = (u: number, v: number) => {
        const x = u * rx * PAD, z = v * rz * PAD;
        mist.push(at.x + x * Math.cos(spin) - z * Math.sin(spin), y, at.z + x * Math.sin(spin) + z * Math.cos(spin));
        tint.push(...tone); sheet.push(u * PAD, v * PAD, layer.alpha, phase);
      };
      for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]] as const) corner(u, v);
    }
    const sheets = new THREE.BufferGeometry();
    sheets.setAttribute("position", new THREE.Float32BufferAttribute(mist, 3));
    sheets.setAttribute("color", new THREE.Float32BufferAttribute(tint, 3));
    sheets.setAttribute("sheet", new THREE.Float32BufferAttribute(sheet, 4));
    const veil = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    veil.customProgramCacheKey = () => "nature-backdrop-mist";
    veil.onBeforeCompile = shader => {
      shader.uniforms.uTime = wind.uTime; shader.uniforms.uStrength = wind.uStrength;
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nuniform float uTime;\nuniform float uStrength;\nattribute vec4 sheet;\nvarying vec4 vSheet;")
        // The mist rocks slowly back and forth along the wind; the shell pieces stay put.
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSheet = sheet;\ntransformed.x += sin(uTime * .05 + position.z * .08) * 1.6 * uStrength;\ntransformed.y += sin(uTime * .11 + position.x * .2) * .12 * uStrength;");
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec4 vSheet;")
        .replace("#include <color_fragment>", "#include <color_fragment>\nfloat around = atan(vSheet.y, vSheet.x);\nfloat rim = 1. + .16 * sin(around * 3. + vSheet.w) + .09 * sin(around * 5. - vSheet.w * 1.7);\ndiffuseColor.a *= vSheet.z * (1. - smoothstep(.2 * rim, rim, length(vSheet.xy)));");
    };
    this.mist = new THREE.Mesh(sheets, veil);
    this.mist.name = "backdrop-mist"; this.mist.frustumCulled = false; this.mist.castShadow = false; this.mist.receiveShadow = false;
    scene.add(this.mist);
  }

  update(player: THREE.Vector3): void { this.mesh.visible = this.mist.visible = this.nearRim(player.x, player.z) < 9; }
}
