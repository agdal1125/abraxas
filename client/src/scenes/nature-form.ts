import * as THREE from "three";

export type V3 = [number, number, number];
/** A grey level that multiplies the instance's tint, or a fixed linear colour that ignores it. */
export type Shade = number | V3;
export type Dot = { at: V3; shade: Shade };

type Sheet = {
  /** How far the normals lean from the surface toward straight up (0 to 1). Thin leaves read calmer near 1. */
  up?: number;
  /** For solids: normals point away from here. Without it they point to the upper side of the sheet. */
  away?: V3;
  /** The last column joins the first. */
  closed?: boolean;
};

export type Leaf = {
  at: V3;
  yaw: number;
  length: number;
  width: number;
  /** Angle above the ground at the foot, and how far it has bent down by the tip (radians). */
  rise: number;
  droop?: number;
  /** Angle at which the two halves fold up from the midrib. Zero drops the midrib and saves half the triangles. */
  fold?: number;
  /** Tilts the whole blade about its own length. */
  roll?: number;
  segments?: number;
  /** Half width along the leaf, 0 to 1. A leaf that is zero wide at its end closes in a point. */
  shape: (t: number) => number;
  /** `side` runs from -1 at one edge through 0 at the midrib to 1 at the other. */
  shade: (t: number, side: number) => Shade;
  up?: number;
};

/** Builds small plants from smooth indexed surfaces. A negative vertex colour marks a fixed one (see `floraMaterial`). */
export class Form {
  private readonly position: number[] = [];
  private readonly normal: number[] = [];
  private readonly color: number[] = [];
  private readonly index: number[] = [];

  /** Joins neighbouring rows of points with triangles. A row of one point closes the surface there. */
  sheet(rows: Dot[][], { up = 0, away, closed = false }: Sheet = {}): this {
    const first = this.position.length / 3, begin = this.index.length, start: number[] = [];
    for (const row of rows) {
      start.push(this.position.length / 3);
      for (const { at, shade } of row) {
        this.position.push(...at); this.normal.push(0, 0, 0);
        if (typeof shade === "number") this.color.push(shade * .95, shade, shade); else this.color.push(-shade[0], -shade[1], -shade[2]);
      }
    }
    const p = this.position, n = this.normal;
    const face = (a: number, b: number, c: number) => {
      const ux = p[b * 3]! - p[a * 3]!, uy = p[b * 3 + 1]! - p[a * 3 + 1]!, uz = p[b * 3 + 2]! - p[a * 3 + 2]!;
      const vx = p[c * 3]! - p[a * 3]!, vy = p[c * 3 + 1]! - p[a * 3 + 1]!, vz = p[c * 3 + 2]! - p[a * 3 + 2]!;
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
      if (x * x + y * y + z * z < 1e-18) return;
      this.index.push(a, b, c);
      for (const i of [a, b, c]) { n[i * 3]! += x; n[i * 3 + 1]! += y; n[i * 3 + 2]! += z; }
    };
    for (let k = 1; k < rows.length; k++) {
      const a = rows[k - 1]!.length, b = rows[k]!.length, columns = Math.max(a, b);
      for (let s = 0; s < (closed ? columns : columns - 1); s++) {
        const next = (s + 1) % columns, a0 = start[k - 1]! + (a > 1 ? s : 0), a1 = start[k - 1]! + (a > 1 ? next : 0), b0 = start[k]! + (b > 1 ? s : 0), b1 = start[k]! + (b > 1 ? next : 0);
        if (a > 1) face(a0, b0, a1);
        if (b > 1) face(a1, b0, b1);
      }
    }
    const last = p.length / 3;
    let facing = 0;
    for (let i = first; i < last; i++) facing += away ? n[i * 3]! * (p[i * 3]! - away[0]) + n[i * 3 + 1]! * (p[i * 3 + 1]! - away[1]) + n[i * 3 + 2]! * (p[i * 3 + 2]! - away[2]) : n[i * 3 + 1]!;
    if (facing < 0) for (let t = begin; t < this.index.length; t += 3) [this.index[t + 1], this.index[t + 2]] = [this.index[t + 2]!, this.index[t + 1]!];
    const v = new THREE.Vector3(), sign = facing < 0 ? -1 : 1;
    for (let i = first; i < last; i++) {
      v.fromArray(n, i * 3).normalize().multiplyScalar(sign * (1 - up));
      v.y += up;
      if (v.lengthSq() < 1e-6) v.set(0, 1, 0);
      v.normalize().toArray(n, i * 3);
    }
    return this;
  }

  /** A bent, folded blade: grass, petals, fronds, and foliage. */
  leaf({ at, yaw, length, width, rise, droop = 0, fold = 0, roll = 0, segments = 3, shape, shade, up = .5 }: Leaf): this {
    const c = Math.cos(yaw), s = Math.sin(yaw), rows: Dot[][] = [];
    let along = 0, lift = 0;
    for (let k = 0; k <= segments; k++) {
      const t = k / segments, angle = rise - droop * t, w = width / 2 * shape(t);
      if (k) { const mid = rise - droop * (t - .5 / segments); along += Math.cos(mid) * length / segments; lift += Math.sin(mid) * length / segments; }
      const dot = (side: number): Dot => {
        const out = side * w * Math.cos(fold), rise = Math.abs(side) * w * Math.sin(fold) + out * Math.sin(roll), x = along - Math.sin(angle) * rise, z = out * Math.cos(roll);
        return { at: [at[0] + c * x - s * z, at[1] + lift + Math.cos(angle) * rise, at[2] + s * x + c * z], shade: shade(t, side) };
      };
      rows.push(w < 1e-5 ? [dot(0)] : fold ? [dot(-1), dot(0), dot(1)] : [dot(-1), dot(1)]);
    }
    return this.sheet(rows, { up });
  }

  /** A round stem through `points`, one radius per point. A radius of zero ends it in a point. */
  tube(points: V3[], radii: number[], shade: (t: number) => Shade, sides = 4): this {
    const rows = points.map((p, k): Dot[] => {
      const r = radii[k]!, t = k / (points.length - 1);
      if (r <= 0) return [{ at: p, shade: shade(t) }];
      const before = points[Math.max(0, k - 1)]!, after = points[Math.min(points.length - 1, k + 1)]!;
      const axis = new THREE.Vector3(after[0] - before[0], after[1] - before[1], after[2] - before[2]).normalize();
      const u = new THREE.Vector3(1, 0, 0).addScaledVector(axis, -axis.x).normalize(), v = axis.clone().cross(u);
      return Array.from({ length: sides }, (_, i) => {
        const a = i / sides * Math.PI * 2, x = Math.cos(a) * r, y = Math.sin(a) * r;
        return { at: [p[0] + u.x * x + v.x * y, p[1] + u.y * x + v.y * y, p[2] + u.z * x + v.z * y] as V3, shade: shade(t) };
      });
    });
    const middle = points[Math.floor(points.length / 2)]!;
    return this.sheet(rows, { closed: true, away: middle });
  }

  /** A solid of revolution about the upright through `at`, from `profile` points of (radius, height), top first. */
  turned(at: V3, profile: readonly (readonly [number, number])[], sides: number, shade: (k: number, angle: number) => Shade, wobble: (k: number, angle: number) => number = () => 1): this {
    const rows = profile.map(([r, y], k): Dot[] => r <= 0 ? [{ at: [at[0], at[1] + y, at[2]], shade: shade(k, 0) }]
      : Array.from({ length: sides }, (_, i) => { const a = i / sides * Math.PI * 2, w = r * wobble(k, a); return { at: [at[0] + Math.cos(a) * w, at[1] + y, at[2] + Math.sin(a) * w], shade: shade(k, a) }; }));
    const heights = profile.map(([, y]) => y);
    return this.sheet(rows, { closed: true, away: [at[0], at[1] + (Math.max(...heights) + Math.min(...heights)) / 2, at[2]] });
  }

  /** A rounded lump: a unit sphere of `detail` run through `place`. */
  lump(detail: number, place: (unit: THREE.Vector3) => V3, shade: (unit: THREE.Vector3) => Shade, away: V3): this {
    const sphere = new THREE.IcosahedronGeometry(1, detail).getAttribute("position"), found = new Map<string, number>(), unit = new THREE.Vector3();
    const first = this.position.length / 3, corners: number[] = [];
    for (let i = 0; i < sphere.count; i++) {
      unit.fromBufferAttribute(sphere, i).normalize();
      const key = `${unit.x.toFixed(4)},${unit.y.toFixed(4)},${unit.z.toFixed(4)}`;
      let at = found.get(key);
      if (at === undefined) {
        found.set(key, at = this.position.length / 3);
        const s = shade(unit);
        this.position.push(...place(unit)); this.normal.push(0, 0, 0);
        if (typeof s === "number") this.color.push(s * .95, s, s); else this.color.push(-s[0], -s[1], -s[2]);
      }
      corners.push(at);
    }
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), centre = new THREE.Vector3(...away);
    for (let i = 0; i < corners.length; i += 3) {
      const [i0, i1, i2] = [corners[i]!, corners[i + 1]!, corners[i + 2]!];
      a.fromArray(this.position, i0 * 3); b.fromArray(this.position, i1 * 3).sub(a); c.fromArray(this.position, i2 * 3).sub(a); b.cross(c);
      this.index.push(i0, i1, i2);
      for (const k of [i0, i1, i2]) { this.normal[k * 3]! += b.x; this.normal[k * 3 + 1]! += b.y; this.normal[k * 3 + 2]! += b.z; }
    }
    for (let k = first; k < this.position.length / 3; k++) {
      a.fromArray(this.normal, k * 3);
      // Flattened undersides can collapse to nothing; they face the ground, so any outward direction does.
      if (a.lengthSq() < 1e-14) a.fromArray(this.position, k * 3).sub(centre);
      a.normalize().toArray(this.normal, k * 3);
    }
    return this;
  }

  get vertices(): number { return this.position.length / 3; }

  build(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(this.position, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(this.color, 3));
    geometry.setAttribute("normal", new THREE.Float32BufferAttribute(this.normal, 3));
    geometry.setIndex(this.index);
    return geometry;
  }
}
