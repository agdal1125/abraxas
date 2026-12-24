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

/** Outward direction of the egg's surface at a point on it. */
function eggNormal(R: number, p: V3): V3 {
  const t = p[1] / (R * 1.3), width = 1 - .16 * t, n: V3 = [p[0] * 1.3 / width, R * (t * width + .16 * (1 - t * t)), p[2] * 1.3 / width];
  const length = Math.hypot(...n);
  return [n[0] / length, n[1] / length, n[2] / length];
}

const along = (p: V3, n: V3, d: number): V3 => [p[0] + n[0] * d, p[1] + n[1] * d, p[2] + n[2] * d];
const minus = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: V3): V3 => { const length = Math.hypot(...a) || 1; return [a[0] / length, a[1] / length, a[2] / length]; };

type Shard = { R: number; u0: number; uSpan: number; v0: number; vSpan: number; cols: number; rows: number };
/** `shell` is the outer face, `inside` the hollow one, and `gold` the seam along a break. */
type Part = "shell" | "inside" | "gold";
type Corner = { at: V3; normal: V3; part: Part };

/**
 * One piece of a broken eggshell as triangles in the egg's own space: an outer and an inner face joined by a rounded
 * lip. Every broken edge is jagged and gilded; edges that end at a pole or close around the egg have none.
 */
function shardCorners(shard: Shard, random: () => number): Corner[] {
  const { R, u0, uSpan, v0, vSpan, cols, rows } = shard, closed = uSpan >= 1, v1 = v0 + vSpan, FINE = 2, THICK = .1 * R;
  // The same band width on the surface both ways: one turn around the egg is nearly twice as long as top to bottom.
  const RIM_V = .019, RIM_U = .012, brokenTop = v0 > 1e-3, brokenBottom = v1 < 1 - 1e-3;
  const us = [...(closed ? [] : [0]), ...Array.from({ length: cols + 1 }, (_, i) => (closed ? 0 : RIM_U) + i / cols * (uSpan - (closed ? 0 : 2 * RIM_U))), ...(closed ? [] : [uSpan])];
  const vs = [...(brokenTop ? [0] : []), ...Array.from({ length: rows + 1 }, (_, j) => (brokenTop ? RIM_V : 0) + j / rows * (vSpan - (brokenTop ? RIM_V : 0) - (brokenBottom ? RIM_V : 0))), ...(brokenBottom ? [vSpan] : [])];
  // Zigzag teeth: each column's broken end and each row's broken side is pushed in or out by its own amount.
  const tooth = (count: number, depth: number) => Array.from({ length: count }, (_, i) => (i % 2 ? 1 : -.4) * depth * (.35 + random() * .65));
  const topTeeth = tooth(us.length, vSpan * .3), bottomTeeth = tooth(us.length, vSpan * .3), leftTeeth = tooth(vs.length, uSpan * .1), rightTeeth = tooth(vs.length, uSpan * .1);
  if (closed) { topTeeth[us.length - 1] = topTeeth[0]!; bottomTeeth[us.length - 1] = bottomTeeth[0]!; }
  const between = (list: number[], k: number) => { const i = Math.min(list.length - 2, Math.floor(k)); return list[i]! + (list[i + 1]! - list[i]!) * (k - i); };
  /** A point of the surface by fractional column and row. */
  const surface = (i: number, j: number): V3 => {
    const u = between(us, i), v = between(vs, j), down = v / vSpan, across = u / uSpan;
    const vv = v0 + v + (brokenTop ? between(topTeeth, i) * (1 - down) ** 2 : 0) - (brokenBottom ? between(bottomTeeth, i) * down ** 2 : 0);
    const uu = u0 + u + (closed ? 0 : between(leftTeeth, j) * (1 - across) ** 2 - between(rightTeeth, j) * across ** 2);
    return eggPoint(R, uu, Math.min(1, Math.max(0, vv)));
  };
  const M = us.length - 1, N = vs.length - 1, corners: Corner[] = [];
  const same = (p: V3, q: V3) => Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]) < 1e-6;
  const triangle = (p: Corner, q: Corner, r: Corner) => {
    // Only front faces are drawn, so each triangle has to turn the way its normals point.
    const facing = cross(minus(q.at, p.at), minus(r.at, p.at));
    if (dot(facing, p.normal) + dot(facing, q.normal) + dot(facing, r.normal) < 0) corners.push(p, r, q); else corners.push(p, q, r);
  };
  const quad = (a: Corner, b: Corner, c: Corner, d: Corner) => {
    // At a pole the row collapses to one point and one of the two triangles has no area.
    if (!same(a.at, b.at)) triangle(a, b, c);
    if (!same(c.at, d.at)) triangle(b, d, c);
  };
  /** Covers the grid with one face, `step` fine rows at a time. */
  const face = (step: number, corner: (at: V3, column: number, row: number) => Corner) => {
    for (let j = 0; j < N * FINE; j += step) for (let i = 0; i < M * FINE; i++) {
      const at = (x: number, y: number) => corner(surface(x / FINE, y / FINE), Math.floor(i / FINE), Math.floor(j / FINE));
      quad(at(i, j), at(i + 1, j), at(i, j + step), at(i + 1, j + step));
    }
  };
  const gilded = (column: number, row: number) => (brokenTop && row === 0) || (brokenBottom && row === N - 1) || (!closed && (column === 0 || column === M - 1));
  face(1, (at, column, row) => ({ at, normal: eggNormal(R, at), part: gilded(column, row) ? "gold" : "shell" }));
  // The hollow of a closed piece meets its lip only along a row, so it can take half the rows without opening a gap.
  face(closed ? FINE : 1, at => { const n = eggNormal(R, at); return { at: along(at, n, -THICK), normal: [-n[0], -n[1], -n[2]], part: "inside" }; });

  /** Rounds the break from the outer face over to the inner one; `within` holds points just inside the edge. */
  const lip = (edge: V3[], within: V3[]) => {
    const rows = edge.map((at, k): Corner[] => {
      const normal = eggNormal(R, at), out = unit(minus(at, within[k]!));
      return [{ at, normal, part: "gold" }, { at: along(along(at, normal, -THICK / 2), out, THICK * .4), normal: out, part: "gold" }, { at: along(at, normal, -THICK), normal: [-normal[0], -normal[1], -normal[2]], part: "gold" }];
    });
    for (let k = 1; k < rows.length; k++) for (const s of [0, 1]) quad(rows[k - 1]![s]!, rows[k]![s]!, rows[k - 1]![s + 1]!, rows[k]![s + 1]!);
  };
  const row = (j: number) => Array.from({ length: M * FINE + 1 }, (_, i) => surface(i / FINE, j)), column = (i: number) => Array.from({ length: N * FINE + 1 }, (_, j) => surface(i, j / FINE));
  if (brokenTop) lip(row(0), row(.3));
  if (brokenBottom) lip(row(N), row(N - .3));
  if (!closed) { lip(column(0), column(.3)); lip(column(M), column(M - .3)); }
  return corners;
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
    const EDGE = linear("#A9DAFF"), INSIDE = linear("#B7A2DE"), INSIDE_DEEP = linear("#5B4A8C");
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
      const corners = shardCorners(shard, random), placed = corners.map(corner => place(corner.at));
      // Every piece draws its place from this one stream; skipping these values keeps the ruins composed as they were.
      for (let skip = shard.uSpan < 1 ? 60 : 63; skip > 0; skip--) random();
      let low = Infinity, high = -Infinity;
      for (const [, y] of placed) { low = Math.min(low, y); high = Math.max(high, y); }
      corners.forEach(({ normal: facing, part }, i) => {
        const point = placed[i]!, height = (point[1] - low) / Math.max(1e-3, high - low);
        moved.set(...facing).applyEuler(turn);
        position.push(...point); normal.push(moved.x, moved.y, moved.z);
        // The far pieces and the foot of each one sink into the mist, so the ruins recede instead of hanging as cutouts.
        const depth = Math.min(1, haze + (.1 + far * .25) * (1 - height) ** 2);
        if (part === "gold") { const shade = lerp(GOLD_DEEP, GOLD, height); color.push(...lerp([shade[0] * 2.6, shade[1] * 2.4, shade[2] * 2], HAZE, depth * .6)); return; }
        const edge = (1 - Math.abs(moved.dot(TO_CAMERA))) ** 3, shade = part === "shell" ? lerp(PEARL_SHADE, PEARL, height) : lerp(INSIDE_DEEP, INSIDE, height);
        color.push(...lerp(lerp(shade, HAZE, depth), EDGE, edge * (part === "shell" ? .65 : .25)));
      });
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(color, 3));
    geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
    const shell = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: "#392E58" });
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
