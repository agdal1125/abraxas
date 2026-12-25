import * as THREE from "three";
import { SUN_DIRECTION, TO_CAMERA } from "./light-rig";

type Ring = readonly [radius: number, height: number];

/** A turned part. The profile runs from the top down; a bend sharper than `crease` radians keeps a crisp edge. */
export function lathe(profile: readonly Ring[], sides = 28, crease = .6): THREE.BufferGeometry {
  const position: number[] = [], normal: number[] = [], index: number[] = [];
  const slope = profile.slice(1).map(([r, y], k) => { const [r0, y0] = profile[k]!, n = new THREE.Vector2(y0 - y, r - r0); return n.normalize(); });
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
  for (let k = 0; k < slope.length; k++) {
    const top = ring(profile[k]!, blend(k - 1, slope[k]!)), low = ring(profile[k + 1]!, blend(k + 1, slope[k]!));
    for (let i = 0; i < sides; i++) {
      if (profile[k]![0] > 0) index.push(top + i, top + i + 1, low + i);
      if (profile[k + 1]![0] > 0) index.push(top + i + 1, low + i + 1, low + i);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  geometry.setIndex(index);
  return geometry;
}

/** A block whose edges are cut at 45 degrees, so each one catches a thin line of light. */
export function slab(width: number, height: number, depth: number, bevel = Math.min(.012, width * .2, height * .2, depth * .2)): THREE.BufferGeometry {
  const half = [width / 2, height / 2, depth / 2] as const, position: number[] = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  /** The corner toward `sign`, on the face that looks along `axis`. */
  const corner = (sign: readonly number[], axis: number) => new THREE.Vector3(...[0, 1, 2].map(k => sign[k]! * (half[k]! - (k === axis ? 0 : bevel))) as [number, number, number]);
  const fan = (...points: THREE.Vector3[]) => {
    a.copy(points[0]!); b.copy(points[1]!).sub(a); c.copy(points[2]!).sub(a);
    const outward = b.cross(c).dot(points.reduce((sum, p) => sum.add(p), new THREE.Vector3())) > 0;
    for (let i = 2; i < points.length; i++) for (const p of outward ? [points[0]!, points[i - 1]!, points[i]!] : [points[0]!, points[i]!, points[i - 1]!]) position.push(p.x, p.y, p.z);
  };
  const signs = [-1, 1];
  for (let axis = 0; axis < 3; axis++) {
    const u = (axis + 1) % 3, v = (axis + 2) % 3;
    const at = (n: number, s: number, t: number) => { const sign = [0, 0, 0]; sign[axis] = n; sign[u] = s; sign[v] = t; return sign; };
    for (const n of signs) {
      fan(...([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([s, t]) => corner(at(n, s, t), axis)));
      // The edge shared with the next axis runs along the third one.
      for (const s of signs) fan(corner(at(n, s, -1), axis), corner(at(n, s, 1), axis), corner(at(n, s, 1), u), corner(at(n, s, -1), u));
    }
  }
  for (const x of signs) for (const y of signs) for (const z of signs) fan(corner([x, y, z], 0), corner([x, y, z], 1), corner([x, y, z], 2));
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/** A cut crystal: six long facets above its girdle and six shorter ones below, with a flat table when `cut` is above zero. */
export function gem(radius: number, stretch: number, cut = 0): THREE.BufferGeometry {
  const h = radius * stretch, girdle = -h * .12, position: number[] = [];
  const ring = (r: number, y: number, turn = 0) => Array.from({ length: 6 }, (_, i) => { const a = (i + turn) / 6 * Math.PI * 2; return [Math.cos(a) * r, y, Math.sin(a) * r]; });
  const wide = ring(radius, girdle), table = cut ? ring(radius * cut, h) : [], top = [0, h, 0], foot = [0, -h, 0];
  for (let i = 0; i < 6; i++) {
    const a = wide[i]!, b = wide[(i + 1) % 6]!;
    position.push(...foot, ...a, ...b);
    if (cut) position.push(...table[i]!, ...b, ...a, ...table[i]!, ...table[(i + 1) % 6]!, ...b, ...top, ...table[(i + 1) % 6]!, ...table[i]!);
    else position.push(...top, ...b, ...a);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/** Overlapping rounded tiles on a flared spire that narrows from `base` to `top` over `height`, standing on y = 0. */
export function tiledSpire(top: number, base: number, height: number, courses = 8, around = 18): THREE.BufferGeometry {
  const position: number[] = [], normal: number[] = [], tone: number[] = [], index: number[] = [];
  const radius = (t: number) => top + (base - top) * (1 - t) ** 1.28, n = new THREE.Vector3();
  const OUTLINE = [[-1, 1.12], [1, 1.12], [1, .34], [.72, .08], [0, -.06], [-.72, .08], [-1, .34]] as const;
  for (let row = 0; row < courses; row++) for (let i = 0; i < around; i++) {
    const first = position.length / 3, middle = (i + (row % 2) / 2) / around * Math.PI * 2, shade = .9 + .2 * ((row * 7 + i * 5) % 9) / 8;
    for (const [across, up] of [[0, .5] as const, ...OUTLINE]) {
      const t = Math.min(1, (row + up) / courses), a = middle + across * Math.PI / around;
      // The free end stands proud of the row below, and the middle of a tile bulges.
      const r = radius(t) + .017 * (1 - up) + .006 * (1 - across * across), c = Math.cos(a), s = Math.sin(a);
      position.push(c * r, t * height, s * r);
      n.set(Math.cos(a + across * .16), .62 + .1 * (1 - up), Math.sin(a + across * .16)).normalize();
      normal.push(n.x, n.y, n.z);
      tone.push(shade * (up > 1 ? .55 : up < .1 ? 1.12 : .98));
    }
    for (let k = 1; k <= OUTLINE.length; k++) index.push(first, first + k, first + k % OUTLINE.length + 1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  geometry.setAttribute("tone", new THREE.Float32BufferAttribute(tone, 1));
  geometry.setIndex(index);
  return geometry;
}

/** One strip of an awning: it sags from the ridge to the eave, puffs up between its seams, and ends in a rounded tongue. */
export function awningStrip(width: number, side: 1 | -1): THREE.BufferGeometry {
  const COLUMNS = 6, position: number[] = [], tone: number[] = [], index: number[] = [];
  // (distance from the ridge, height); the last two rows hang straight down as the valance.
  const fall = [[0, .1], [.08, .055], [.17, .008], [.26, -.036], [.332, -.068], [.342, -.088], [.342, -.128]] as const;
  fall.forEach(([out, y], row) => {
    for (let i = 0; i <= COLUMNS; i++) {
      const across = i / COLUMNS * 2 - 1, belly = 1 - across * across, last = row === fall.length - 1;
      position.push(across * width / 2, y + (row < 5 ? .011 * belly : last ? -.034 * Math.sqrt(belly) : 0), side * (out + (row >= 5 ? .006 * belly : 0)));
      tone.push((row >= 5 ? .8 : 1.06 - .05 * row) * (.88 + .16 * belly));
    }
  });
  for (let row = 0; row + 1 < fall.length; row++) for (let i = 0; i < COLUMNS; i++) {
    const a = row * (COLUMNS + 1) + i, c = a + COLUMNS + 1;
    index.push(...(side > 0 ? [a, c, a + 1, a + 1, c, c + 1] : [a, a + 1, c, a + 1, c + 1, c]));
  }
  // The cloth needs an underside: the shadow pass only draws faces turned away from the sun.
  const top = position.length / 3, faces = index.length;
  for (let i = 0; i < top; i++) {
    const row = Math.floor(i / (COLUMNS + 1));
    position.push(position[i * 3]!, position[i * 3 + 1]! - (row < 5 ? .008 : 0), position[i * 3 + 2]! - (row < 5 ? 0 : side * .006));
    tone.push(tone[i]! * .7);
  }
  for (let i = 0; i < faces; i += 3) index.push(index[i]! + top, index[i + 2]! + top, index[i + 1]! + top);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("tone", new THREE.Float32BufferAttribute(tone, 1));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

// Unlit pieces take their facets from here: a key from the sun's side and a rim toward the viewer.
const KEY = new THREE.Vector3().copy(SUN_DIRECTION).normalize().multiplyScalar(.62).addScaledVector(TO_CAMERA, .38).normalize();

const litMaterial = () => new THREE.MeshLambertMaterial({ vertexColors: true });
const unlitMaterial = () => new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
type Add = (shape: THREE.BufferGeometry, color: string, x: number, y: number, z: number, yaw?: number) => void;

/**
 * Bakes painted shapes into one draw per moving part, with no material per colour. Lit parts darken toward their foot,
 * and unlit ones get the light and shade of their facets baked in, so neither reads as a flat cut-out.
 */
export function batch(lit = true) {
  const positions: number[] = [], normals: number[] = [], colors: number[] = [], index: number[] = [], n = new THREE.Vector3(), white = new THREE.Color("#ffffff");
  const add: Add = (shape, color, x, y, z, yaw = 0) => {
    // The progress stars are revealed by vertex count, so unlit parts stay without an index.
    const geometry = shape.index && !lit ? shape.toNonIndexed() : shape;
    geometry.rotateY(yaw).translate(x, y, z).computeBoundingBox();
    const p = geometry.getAttribute("position"), m = geometry.getAttribute("normal"), tone = geometry.getAttribute("tone") as THREE.BufferAttribute | undefined;
    const base = new THREE.Color(color), c = new THREE.Color(), low = geometry.boundingBox!.min.y, tall = Math.max(1e-6, geometry.boundingBox!.max.y - low), first = positions.length / 3;
    for (let i = 0; i < p.count; i++) {
      n.fromBufferAttribute(m, i);
      positions.push(p.getX(i), p.getY(i), p.getZ(i)); normals.push(n.x, n.y, n.z);
      if (lit) c.copy(base).multiplyScalar((.8 + .26 * (p.getY(i) - low) / tall) * (tone?.getX(i) ?? 1));
      else { const key = n.dot(KEY); c.copy(base).multiplyScalar(.62 + .38 * THREE.MathUtils.smoothstep(key, -.35, .55)).lerp(white, .42 * THREE.MathUtils.smoothstep(key, .62, 1)); }
      colors.push(c.r, c.g, c.b);
    }
    if (geometry.index) for (let i = 0; i < geometry.index.count; i++) index.push(first + geometry.index.getX(i));
    else for (let i = 0; i < p.count; i++) index.push(first + i);
  };
  function mesh(material: THREE.Material = lit ? litMaterial() : unlitMaterial()) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    if (lit) { geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3)); geometry.setIndex(index); }
    return new THREE.Mesh(geometry, material);
  }
  return { add, mesh, count: () => positions.length / 3 };
}

/** A batch that spans the village: one draw per `CELL` of ground, so a view only pays for the fixtures standing in it. */
export function spread(lit = true) {
  const CELL = 9, cells = new Map<string, ReturnType<typeof batch>>();
  const add: Add = (shape, color, x, y, z, yaw) => {
    const key = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
    if (!cells.has(key)) cells.set(key, batch(lit));
    cells.get(key)!.add(shape, color, x, y, z, yaw);
  };
  function meshes() {
    const material = lit ? litMaterial() : unlitMaterial();
    return [...cells.values()].map(cell => cell.mesh(material));
  }
  return { add, meshes };
}
