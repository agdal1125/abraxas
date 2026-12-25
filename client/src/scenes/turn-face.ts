import { type BufferGeometry, Vector3 } from "three";
import { LOOKS, lookFinish, type LookName } from "./turn-looks";
import { type Paint, type Sculpt, Surface, type XYZ } from "./turn-rig";

type Ring = readonly [height: number, halfWidth: number, halfDepth: number, forward?: number];
// A soft volume such as a cheek or a muzzle. It is mirrored unless it sits on the midline.
export type Mass = readonly [at: XYZ, size: XYZ, push: XYZ];

// Closed curves through the outline, evenly spaced along its length. Both poles come out round instead of pointed.
function fair(outline: readonly Ring[], rows: number): [number, number, number, number][] {
  const points = outline.map(([y, x, z, at = 0]) => [y, x, z, at] as [number, number, number, number]);
  const past = (tip: typeof points[number], next: typeof points[number]): typeof points[number] => [next[0], -next[1], -next[2], 2 * tip[3] - next[3]];
  const p = [past(points[0]!, points[1]!), ...points, past(points.at(-1)!, points.at(-2)!)];
  const fine: typeof points = [], length = [0];
  for (let i = 1; i < p.length - 2; i++) for (let s = i === 1 ? 0 : 1; s <= 12; s++) {
    // Centripetal, so uneven spacing never overshoots.
    const knot = [0];
    for (let k = 0; k < 3; k++) knot.push(knot[k]! + Math.max(1e-5, Math.hypot(p[i + k]![0] - p[i + k - 1]![0], p[i + k]![1] - p[i + k - 1]![1], p[i + k]![2] - p[i + k - 1]![2]) ** .5));
    const t = knot[1]! + (knot[2]! - knot[1]!) * s / 12;
    const mix = (a: number, b: number, from: number, to: number) => (a * (to - t) + b * (t - from)) / (to - from);
    fine.push([0, 1, 2, 3].map(k => {
      const [a, b, c, d] = [p[i - 1]![k]!, p[i]![k]!, p[i + 1]![k]!, p[i + 2]![k]!];
      const ab = mix(a, b, knot[0]!, knot[1]!), bc = mix(b, c, knot[1]!, knot[2]!), cd = mix(c, d, knot[2]!, knot[3]!);
      return mix(mix(ab, bc, knot[0]!, knot[2]!), mix(bc, cd, knot[1]!, knot[3]!), knot[1]!, knot[2]!);
    }) as typeof points[number]);
    const n = fine.length;
    if (n > 1) length.push(length[n - 2]! + Math.hypot(...[0, 1, 2].map(k => fine[n - 1]![k]! - fine[n - 2]![k]!)));
  }
  let at = 0;
  return Array.from({ length: rows + 1 }, (_, i) => {
    if (i === 0 || i === rows) return [points.at(i && -1)![0], 0, 0, points.at(i && -1)![3]];
    const want = length.at(-1)! * i / rows;
    while (length[at + 1]! < want) at++;
    const t = (want - length[at]!) / (length[at + 1]! - length[at]!);
    return fine[at]!.map((v, k) => v + (fine[at + 1]![k]! - v) * t) as typeof points[number];
  });
}

/** Moves a point with every volume it lies in. Volumes read the same starting point, so their order does not matter. */
export function swell(p: Vector3, masses: readonly Mass[]): void {
  const { x, y, z } = p;
  for (const [at, size, push] of masses) for (const side of at[0] ? [-1, 1] : [1]) {
    const w = Math.exp(-(((x - side * at[0]) / size[0]) ** 2) - ((y - at[1]) / size[1]) ** 2 - ((z - at[2]) / size[2]) ** 2);
    p.x += side * push[0] * w; p.y += push[1] * w; p.z += push[2] * w;
  }
}

interface Form { rows?: number; sides?: number; masses?: readonly Mass[]; shape?: (p: Vector3, u: number, v: number) => void }

/** A head, or a body that runs into one: a fair outline first, then the volumes of the face. */
export function form(s: Sculpt, outline: readonly Ring[], paint: Paint, { rows = 24, sides = 40, masses = [], shape }: Form = {}): BufferGeometry {
  const skin = new Surface(), p = new Vector3();
  let lower: number[] = [];
  for (const [row, [y, rx, rz, at]] of fair(outline, rows).entries()) {
    const ring = Array.from({ length: rx ? sides : 1 }, (_, j) => {
      const a = 2 * Math.PI * j / sides, u = rx ? Math.sin(a) : 0, v = rx ? Math.cos(a) : 0;
      p.set(rx * u, y, at + rz * v);
      swell(p, masses);
      shape?.(p, u, v);
      return skin.point(p.x, p.y, p.z);
    });
    if (row) skin.join(lower, ring);
    lower = ring;
  }
  return s.skin(skin, paint);
}

/** The height of the face in front of (x, y), or undefined beside it. */
export function front(head: BufferGeometry, x: number, y: number): number | undefined {
  const p = head.getAttribute("position"), index = head.index!.array;
  let best: number | undefined;
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i]!, b = index[i + 1]!, c = index[i + 2]!;
    const ax = p.getX(a) - x, ay = p.getY(a) - y, bx = p.getX(b) - x, by = p.getY(b) - y, cx = p.getX(c) - x, cy = p.getY(c) - y;
    const u = bx * cy - cx * by, v = cx * ay - ax * cy, w = ax * by - bx * ay, area = u + v + w;
    if (area <= 0 || u < 0 || v < 0 || w < 0) continue;
    const z = (u * p.getZ(a) + v * p.getZ(b) + w * p.getZ(c)) / area;
    if (best === undefined || z > best) best = z;
  }
  return best;
}

// A smooth patch z = f(x, y) through the face around one point. The facets of the mesh must not show in a lens.
function patch(head: BufferGeometry, x: number, y: number, reach: number): (x: number, y: number) => number {
  const rows: number[][] = Array.from({ length: 6 }, () => Array<number>(7).fill(0));
  const basis = (px: number, py: number) => {
    const u = (px - x) / reach, v = (py - y) / reach;
    return [1, u, v, u * u, u * v, v * v];
  };
  for (let ring = 0; ring <= 3; ring++) for (let j = 0; j < (ring ? 12 : 1); j++) {
    const px = x + reach * ring / 3 * Math.cos(j * Math.PI / 6), py = y + reach * ring / 3 * Math.sin(j * Math.PI / 6);
    const z = front(head, px, py);
    if (z === undefined) continue;
    const b = basis(px, py);
    for (let i = 0; i < 6; i++) { for (let k = 0; k < 6; k++) rows[i]![k]! += b[i]! * b[k]!; rows[i]![6]! += b[i]! * z; }
  }
  for (let i = 0; i < 6; i++) {
    rows[i]![i]! += 1e-9;
    for (let k = 0; k < 6; k++) if (k !== i) {
      const f = rows[k]![i]! / rows[i]![i]!;
      for (let j = i; j < 7; j++) rows[k]![j]! -= f * rows[i]![j]!;
    }
  }
  const w = rows.map((row, i) => row[6]! / row[i]!);
  return (px, py) => basis(px, py).reduce((sum, b, i) => sum + b * w[i]!, 0);
}

/**
 * Two lenses that follow the curve of the face. `turn` is how far they look outwards with it, `bulge` how far they stand out.
 * Below 1, `follow` flattens them into eyeballs that stand clear of a strongly curved brow.
 */
export function eyes(s: Sculpt, head: BufferGeometry, name: LookName, [x, y]: [number, number], width: number, bulge = .3, turn = .6, follow = 1): void {
  const { up, down, pinch, slant, lash } = LOOKS[name], face = patch(head, x, y, width * 1.25);
  const e = 1e-3, centre = new Vector3(x, y, face(x, y));
  const axis = new Vector3(-(face(x + e, y) - face(x - e, y)) / (2 * e), -(face(x, y + e) - face(x, y - e)) / (2 * e), 1).normalize();
  axis.lerp(new Vector3(0, 0, 1), 1 - turn).normalize();
  const right = new Vector3(0, 1, 0).cross(axis).normalize(), above = axis.clone().cross(right);
  const RINGS = [0, .48, .8, 1, 1.05], AROUND = 24, p = new Vector3();
  for (const side of [1, -1]) {
    const lens = new Surface(), local: number[] = [];
    let inner: number[] = [];
    for (const r of RINGS) {
      const ring = Array.from({ length: r ? AROUND : 1 }, (_, j) => {
        const a = 2 * Math.PI * j / AROUND, u = r * Math.cos(a), v = r * Math.sin(a);
        const h = v * (v > 0 ? up : down) * (1 - pinch * u * u) + slant * u;
        p.copy(centre).addScaledVector(right, u * width).addScaledVector(above, h * width);
        const flat = p.clone();
        for (let k = 0; k < 4; k++) p.addScaledVector(axis, (face(p.x, p.y) - p.z) * axis.z);
        if (r <= 1) p.lerpVectors(flat, p, follow);
        // Never let a facet of the skin cut through the rim.
        if (r <= 1) p.z += Math.max(0, (front(head, p.x, p.y) ?? -1) - p.z);
        p.addScaledVector(axis, r > 1 ? -.12 * width : .02 * width + bulge * width * (1 - r * r) ** .62);
        local.push(.5 + .3 * u * side, .5 + .3 * h);
        return lens.point(side * p.x, p.y, p.z);
      });
      if (r) lens.join(inner, ring);
      inner = ring;
    }
    if (side > 0) lens.indices.reverse();
    if (lash) {
      // The lash line runs off the outer corner in one short stroke.
      const stroke = ([[.5, .8, 0], [.82, .5, .07], [1.02, .27, .055], [1.02 + lash, .3 + .55 * lash, 0]] as const).map(([u, v, r]) => {
        const h = v * up * (1 - pinch * Math.min(1, u * u)) + slant * u;
        p.copy(centre).addScaledVector(right, u * width).addScaledVector(above, h * width);
        for (let k = 0; k < 4; k++) p.addScaledVector(axis, (face(p.x, p.y) - p.z) * axis.z);
        p.addScaledVector(axis, .06 * width);
        return [side * p.x, p.y, p.z, r * width] as [number, number, number, number];
      });
      s.curl(stroke, "#1d0f1c", 6);
    }
    const pigment = s.skin(lens, ["#ffffff", lookFinish(name)]).getAttribute("pigment");
    for (let i = 0; i < pigment.count; i++) pigment.setXY(i, local[2 * i]!, local[2 * i + 1]!);
  }
}

/** A thin mark that lies on the face, such as a brow or a lash. Points are [x, y, thickness], drawn on both sides. */
export function trace(s: Sculpt, head: BufferGeometry, points: readonly [number, number, number][], paint: Paint, proud = .4): void {
  const on = points.map(([x, y, r]) => [x, y, (front(head, x, y) ?? 0) + proud * r, r] as [number, number, number, number]);
  for (const side of [-1, 1]) s.curl(on.map(([x, y, z, r]) => [side * x, y, z, r]), paint, 7);
}
