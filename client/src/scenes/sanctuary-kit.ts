import * as THREE from "three";

type Ring = readonly [radius: number, height: number];

function shape(position: number[], normal?: number[], tone?: number[]): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  if (normal) geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  if (tone) geometry.setAttribute("tone", new THREE.Float32BufferAttribute(tone, 1));
  return geometry;
}

/** A turned part. The profile runs from the top down, and a bend sharper than `crease` radians keeps a crisp edge. */
export function lathe(profile: readonly Ring[], sides = 14, crease = .6): THREE.BufferGeometry {
  const position: number[] = [], normal: number[] = [], index: number[] = [];
  const slope = profile.slice(1).map(([r, y], k) => {
    const [r0, y0] = profile[k]!;
    return new THREE.Vector2(y0 - y, r - r0).normalize();
  });
  const ring = ([r, y]: Ring, n: THREE.Vector2) => {
    const first = position.length / 3;
    for (let i = 0; i <= sides; i++) {
      const a = i / sides * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      position.push(c * r, y, s * r); normal.push(c * n.x, n.y, s * n.x);
    }
    return first;
  };
  const blend = (k: number, own: THREE.Vector2) => {
    const other = slope[k];
    return other && own.dot(other) > Math.cos(crease) ? own.clone().add(other).normalize() : own;
  };
  slope.forEach((own, k) => {
    const top = ring(profile[k]!, blend(k - 1, own)), low = ring(profile[k + 1]!, blend(k + 1, own));
    for (let i = 0; i < sides; i++) {
      if (profile[k]![0] > 0) index.push(top + i, top + i + 1, low + i);
      if (profile[k + 1]![0] > 0) index.push(top + i + 1, low + i + 1, low + i);
    }
  });
  return shape(position, normal).setIndex(index);
}

/** A block whose edges are cut at 45 degrees, so each one catches a thin line of light. */
export function slab(width: number, height: number, depth: number, bevel = Math.min(.012, width * .2, height * .2, depth * .2)): THREE.BufferGeometry {
  const half = [width / 2, height / 2, depth / 2], position: number[] = [];
  const u = new THREE.Vector3(), v = new THREE.Vector3(), middle = new THREE.Vector3();
  /** The corner toward `sign`, on the face that looks along `axis`. */
  const corner = (sign: readonly number[], axis: number) =>
    new THREE.Vector3().fromArray(sign.map((s, k) => s * (half[k]! - (k === axis ? 0 : bevel))));
  const fan = (...points: THREE.Vector3[]) => {
    const [a, b, c] = points as [THREE.Vector3, THREE.Vector3, THREE.Vector3];
    middle.set(0, 0, 0);
    for (const point of points) middle.add(point);
    const outward = u.subVectors(b, a).cross(v.subVectors(c, a)).dot(middle) > 0;
    for (let i = 2; i < points.length; i++) {
      for (const p of outward ? [a, points[i - 1]!, points[i]!] : [a, points[i]!, points[i - 1]!]) position.push(p.x, p.y, p.z);
    }
  };
  const signs = [-1, 1];
  for (let axis = 0; axis < 3; axis++) {
    const next = (axis + 1) % 3, last = (axis + 2) % 3;
    const at = (n: number, s: number, t: number) => { const sign = [0, 0, 0]; sign[axis] = n; sign[next] = s; sign[last] = t; return sign; };
    for (const n of signs) {
      fan(corner(at(n, -1, -1), axis), corner(at(n, 1, -1), axis), corner(at(n, 1, 1), axis), corner(at(n, -1, 1), axis));
      for (const s of signs) fan(corner(at(n, s, -1), axis), corner(at(n, s, 1), axis), corner(at(n, s, 1), next), corner(at(n, s, -1), next));
    }
  }
  for (const x of signs) for (const y of signs) for (const z of signs) fan(corner([x, y, z], 0), corner([x, y, z], 1), corner([x, y, z], 2));
  const geometry = shape(position);
  geometry.computeVertexNormals();
  return geometry;
}

/** A cut crystal: six long facets above a low girdle and six short ones below. */
export function crystal(radius: number, stretch: number): THREE.BufferGeometry {
  const h = radius * stretch, position: number[] = [];
  const girdle = (i: number) => { const a = i / 6 * Math.PI * 2; return [Math.cos(a) * radius, -h * .2, Math.sin(a) * radius]; };
  for (let i = 0; i < 6; i++) position.push(0, h, 0, ...girdle(i + 1), ...girdle(i), 0, -h, 0, ...girdle(i), ...girdle(i + 1));
  const geometry = shape(position);
  geometry.computeVertexNormals();
  return geometry;
}

/** Overlapping rounded tiles on a flared spire that narrows from `base` to `top` over `height`, standing on y = 0. */
export function tiledSpire(top: number, base: number, height: number, courses = 6, around = 14): THREE.BufferGeometry {
  const position: number[] = [], normal: number[] = [], tone: number[] = [], index: number[] = [];
  const outline = [[-1, 1.12], [1, 1.12], [1, .3], [.6, .02], [-.6, .02], [-1, .3]] as const;
  const radius = (t: number) => top + (base - top) * (1 - t) ** 1.28, n = new THREE.Vector3();
  for (let row = 0; row < courses; row++) for (let i = 0; i < around; i++) {
    const first = position.length / 3, middle = (i + (row % 2) / 2) / around * Math.PI * 2;
    const glaze = .88 + .24 * ((row * 7 + i * 5) % 9) / 8;
    for (const [across, up] of outline) {
      // The free end stands proud of the row below.
      const t = Math.min(1, (row + up) / courses), a = middle + across * Math.PI / around, r = radius(t) + .02 * (1 - up);
      position.push(Math.cos(a) * r, t * height, Math.sin(a) * r);
      n.set(Math.cos(a), .66, Math.sin(a)).normalize();
      normal.push(n.x, n.y, n.z);
      // Each course is shaded by the one that overlaps it.
      tone.push(glaze * (up > 1 ? .55 : up < .1 ? 1.14 : 1));
    }
    for (let k = 2; k < outline.length; k++) index.push(first, first + k - 1, first + k);
  }
  return shape(position, normal, tone).setIndex(index);
}

/** One strip of an awning on one side of its ridge. It sags to the eave, puffs up between its seams and ends in a rounded tongue. */
export function awningStrip(width: number, side: 1 | -1): THREE.BufferGeometry {
  const COLUMNS = 4, position: number[] = [], tone: number[] = [], index: number[] = [];
  // Distance from the ridge and height. The last two rows hang straight down as the valance.
  const fall = [[0, .1], [.14, .02], [.33, -.06], [.342, -.084], [.342, -.128]] as const, eave = 3;
  fall.forEach(([out, y], row) => {
    for (let i = 0; i <= COLUMNS; i++) {
      const across = i / COLUMNS * 2 - 1, belly = 1 - across * across, hem = row === fall.length - 1;
      position.push(across * width / 2, y + (row < eave ? .012 * belly : hem ? -.036 * Math.sqrt(belly) : 0), side * (out + (row < eave ? 0 : .007 * belly)));
      tone.push((row < eave ? 1.06 - .05 * row : .82) * (.86 + .18 * belly));
    }
  });
  for (let row = 0; row + 1 < fall.length; row++) for (let i = 0; i < COLUMNS; i++) {
    const a = row * (COLUMNS + 1) + i, c = a + COLUMNS + 1;
    index.push(...(side > 0 ? [a, c, a + 1, a + 1, c, c + 1] : [a, a + 1, c, a + 1, c + 1, c]));
  }
  // The shadow pass draws only faces turned away from the sun, so the cloth needs an underside.
  const top = position.length / 3, faces = index.length;
  for (let i = 0; i < top; i++) {
    const hanging = i >= eave * (COLUMNS + 1);
    position.push(position[i * 3]!, position[i * 3 + 1]! - (hanging ? 0 : .008), position[i * 3 + 2]! - (hanging ? side * .006 : 0));
    tone.push(tone[i]! * .7);
  }
  for (let i = 0; i < faces; i += 3) index.push(index[i]! + top, index[i + 2]! + top, index[i + 1]! + top);
  const geometry = shape(position, undefined, tone).setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** A pinwheel vane pointing up from its hub. The raised crease splits it into a lit half and a shaded one. */
export function vane(): THREE.BufferGeometry {
  const rim = [[0, 0, .026], [-.05, .085, .008], [-.034, .16, .012], [.028, .243, .02], [.064, .13, .008], [.03, .04, .014]] as const;
  const crease = [.006, .128, .036], back = [.006, .128, -.006], position: number[] = [];
  rim.forEach((a, i) => {
    const b = rim[(i + 1) % rim.length]!;
    position.push(...crease, ...b, ...a, ...back, ...a, ...b);
  });
  // Thin paper lets light through, so a vane is brighter than the stone and metal around it.
  const geometry = shape(position, undefined, position.flatMap((_, i) => i % 3 ? [] : [2]));
  geometry.computeVertexNormals();
  return geometry;
}

/** A gear tooth that narrows from `root` to `tip`. */
export function tooth(root: number, tip: number, height: number, depth: number): THREE.BufferGeometry {
  const geometry = new THREE.BoxGeometry(root, height, depth), position = geometry.getAttribute("position");
  for (let i = 0; i < position.count; i++) if (position.getY(i) > 0) position.setX(i, position.getX(i) * tip / root);
  geometry.computeVertexNormals();
  return geometry;
}
