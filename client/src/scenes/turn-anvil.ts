import { type BufferGeometry, Color, Vector3 } from "three";
import { type Sculpt, Surface } from "./turn-rig";

type Paint = [string, number];
// Height, half width, half depth, forward, right.
type Section = readonly [y: number, rx: number, rz: number, z?: number, x?: number];
// Centre of a section across a bent limb, with its radii across and along the reference.
type Node = readonly [x: number, y: number, z: number, ra: number, rb: number];

const tan: Paint = ["#c58c62", 26.125];
const sleeve: Paint = ["#bd845c", 26.109375];
const claw: Paint = ["#6d626c", 1.25];

// Belly, throat, jaw and brow share one skin. The throat is deep in front only. Its sides run into the shoulders.
const hide: readonly Section[] = [
  [.078, 0, 0, .004], [.085, .062, .058, .005], [.102, .106, .101, .007], [.132, .131, .129, .01],
  [.168, .142, .143, .013], [.218, .145, .149, .014], [.258, .139, .144, .011], [.284, .133, .137, .009],
  [.308, .128, .131, .007], [.342, .122, .117, .003], [.374, .114, .098, .002], [.392, .11, .089, .006],
  [.402, .114, .106, .015], [.414, .123, .126, .021], [.43, .132, .14, .022], [.447, .137, .147, .02],
  [.464, .139, .149, .017], [.482, .138, .148, .014], [.5, .135, .145, .01], [.52, .129, .138, .006],
  [.546, .118, .124, .001], [.576, .095, .1, -.004], [.612, 0, 0, -.006],
];

const bump = (d: number, width: number): number => Math.exp(-((d / width) ** 2));
const ease = (a: number, b: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function tint(mesh: BufferGeometry, pick: (i: number) => Color | undefined): void {
  const pigment = mesh.getAttribute("pigment");
  for (let i = 0; i < pigment.count; i++) {
    const c = pick(i);
    if (c) pigment.setXYZ(i, c.r, c.g, c.b);
  }
}

// Columns gather at the front when even < 1, and thin out where the mantle hides the back.
const bearing = (column: number, sides: number, even: number): number => {
  const t = 2 * column / sides - 1;
  return Math.PI * (even * t + (1 - even) * t ** 3);
};

// Pass a surface and its open ring to continue an existing skin.
type Shape = (p: Vector3, row: number, u: number, v: number, column: number) => void;
function wrap(profile: readonly Section[], sides: number, even: number, shape?: Shape, side = 1,
  surface = new Surface(), previous: number[] = []): Surface {
  const p = new Vector3();
  for (const [row, [y, rx, rz, z = 0, x = 0]] of profile.entries()) {
    const tip = rx === 0 && rz === 0;
    const ring = Array.from({ length: tip ? 1 : sides }, (_, j) => {
      const angle = bearing(j, sides, even);
      const u = tip ? 0 : Math.sin(angle), v = tip ? 0 : Math.cos(angle);
      p.set(x + rx * u, y, z + rz * v);
      shape?.(p, row, u, v, j);
      return surface.point(side * p.x, p.y, p.z);
    });
    if (previous.length) surface.join(previous, ring);
    previous = ring;
  }
  if (side < 0) surface.indices.reverse();
  return surface;
}

function pelt(s: Sculpt, profile: readonly Section[], paint: Paint, sides: number, even: number, shape?: Shape, side = 1): BufferGeometry {
  return s.skin(wrap(profile, sides, even, shape, side), paint);
}

// Sections stay square to a bent path, so elbows, knuckles and claws keep their thickness.
function branch(s: Sculpt, path: readonly Node[], reference: Vector3, paint: Paint, sides: number, side = 1, tuft = -1): BufferGeometry {
  const surface = new Surface();
  const centre = path.map(([x, y, z]) => new Vector3(x, y, z));
  let previous: number[] = [];
  for (const [row, [, , , ra, rb]] of path.entries()) {
    const c = centre[row]!;
    const along = centre[Math.min(row + 1, path.length - 1)]!.clone().sub(centre[Math.max(row - 1, 0)]!).normalize();
    const ez = reference.clone().addScaledVector(along, -reference.dot(along)).normalize();
    const ex = new Vector3().crossVectors(along, ez);
    const ring = Array.from({ length: ra === 0 ? 1 : sides }, (_, j) => {
      const angle = 2 * Math.PI * j / sides, lock = row === tuft && j % 2 ? 1 : 0;
      const swell = 1 + .13 * lock;
      const p = c.clone().addScaledVector(ex, ra * swell * Math.sin(angle))
        .addScaledVector(ez, rb * swell * Math.cos(angle)).addScaledVector(along, .013 * lock);
      return surface.point(side * p.x, p.y, p.z);
    });
    if (row) surface.join(previous, ring);
    previous = ring;
  }
  if (side < 0) surface.indices.reverse();
  return s.skin(surface, paint);
}

// Half width, half depth and centre of the undisplaced skin at a height.
function girth(y: number): [w: number, d: number, z: number] {
  const i = Math.max(1, hide.findIndex(([height]) => height >= y));
  const [y0, w0, d0, z0 = 0] = hide[i - 1]!, [y1, w1, d1, z1 = 0] = hide[i]!;
  const t = (y - y0) / (y1 - y0);
  return [w0 + t * (w1 - w0), d0 + t * (d1 - d0), z0 + t * (z1 - z0)];
}

// The front of the head, used to seat the small plates of the widow's peak.
function forehead(x: number, y: number): number {
  const [w, d, z] = girth(y);
  return z + d * Math.sqrt(Math.max(0, 1 - (x / w) ** 2));
}

// The first row of the hide above the hips. The rows below it only describe the belly for girth().
const WAIST = 5;
const HIDE_SIDES = 26;
const HIDE_EVEN = .5;

// The pivot lies inside the belly. The swing fades out here, just above the line where the thigh meets the hip.
const hipJoint = (d: number): [number, number, number] => [.077 * d, .2, 0];

// One leg from the sole up. Tilt raises the outer edge towards the hip and lowers the inseam.
const LEG: readonly (readonly [y: number, tilt: number, rx: number, rz: number, z: number, x: number])[] = [
  [0, 0, .044, .058, .04, .08], [.01, 0, .049, .064, .039, .081], [.028, 0, .0475, .058, .034, .081],
  [.048, 0, .045, .048, .022, .08], [.076, .006, .049, .051, .014, .078], [.104, .02, .056, .06, .008, .076],
];

// Both legs grow out of the belly as one welded skin. A separate thigh slides across the belly in a stride,
// and its rim cuts through in a ragged line. Returns the open ring below the waist.
function haunches(surface: Surface): number[] {
  const half = HIDE_SIDES / 2;
  const legs = [-1, 1].map(d => {
    const start = surface.count, sole = surface.point(.08 * d, 0, .04);
    const rings = LEG.map(([y, tilt, rx, rz, z, x], row) => Array.from({ length: half + 5 }, (_, k) => {
      // Points 0 to 13 run from the front around the outer thigh to the back, close to the columns of the belly.
      // The last four return along the inseam.
      const t = k / half;
      const a = Math.PI * (k <= half ? 1.5 * (.65 * t + .35 * t ** 3) - .25 : 1.25 + .1 * (k - half));
      const u = Math.sin(a), v = Math.cos(a), px = x + rx * u;
      const toe = row < 3 && v > .3 ? .005 * Math.cos(2 * Math.PI * (px - .081) / .028) : 0;
      return surface.point(d * px, y + tilt * u, z + rz * v + toe);
    }));
    // Only the leg swings. The groin and everything above it stay with the body.
    surface.joints.push({ start, end: surface.count, joint: hipJoint(d), swing: d });
    return { d, sole, rings };
  });

  // Rings on the belly itself, low at the midline and climbing over each hip.
  const around = (low: number, rise: number): number[] => Array.from({ length: HIDE_SIDES }, (_, j) => {
    const angle = bearing(j, HIDE_SIDES, HIDE_EVEN), u = Math.sin(angle);
    const y = low + rise * u * u, [w, depth, z] = girth(y);
    return surface.point(w * u, y, z + depth * Math.cos(angle));
  });
  const groin = around(.1, .07), fold = around(.128, .054), hips = around(.166, .034);
  // The underside of the belly closes the space between the legs, from back to front.
  const saddle = ([[.092, -.055], [.086, -.015], [.086, .03], [.092, .07]] as const).map(([y, z]) => surface.point(0, y, z));

  for (const { d, sole, rings } of legs) {
    const from = surface.indices.length;
    const outer = Array.from({ length: half + 1 }, (_, k) => groin[(half + d * k) % HIDE_SIDES]!);
    let previous = [sole];
    for (const ring of [...rings, [...outer, ...saddle]]) {
      surface.join(previous, ring);
      previous = ring;
    }
    // Mirror the winding along with the points.
    if (d < 0) surface.indices.push(...surface.indices.splice(from).reverse());
  }
  surface.join(groin, fold);
  surface.join(fold, hips);
  return hips;
}

type Face = { points: readonly number[]; faces: readonly number[] };

// The front of the uncut skin at a point of the face.
function touch({ points, faces }: Face, x: number, y: number): number {
  let front = 0;
  for (let i = 0; i < faces.length; i += 3) {
    const a = 3 * faces[i]!, b = 3 * faces[i + 1]!, c = 3 * faces[i + 2]!;
    const ax = points[a]!, ay = points[a + 1]!;
    const bx = points[b]! - ax, by = points[b + 1]! - ay, cx = points[c]! - ax, cy = points[c + 1]! - ay;
    const area = bx * cy - by * cx;
    if (area < 1e-9) continue;
    const px = x - ax, py = y - ay;
    const v = (px * cy - py * cx) / area, w = (bx * py - by * px) / area, u = 1 - v - w;
    if (Math.min(u, v, w) < -1e-5) continue;
    front = Math.max(front, u * points[a + 2]! + v * points[b + 2]! + w * points[c + 2]!);
  }
  return front;
}

// Cutting a socket leaves unused points. Drop them, so every vertex has a normal and a place in the bake.
// The order is kept, so the range of each leg stays contiguous.
function compact(surface: Surface): Surface {
  const out = new Surface(), used = new Set(surface.indices), moved: number[] = [], from = surface.vertices;
  for (let i = 0; i < surface.count; i++) {
    moved.push(out.count);
    if (used.has(i)) out.point(from[3 * i]!, from[3 * i + 1]!, from[3 * i + 2]!);
  }
  moved.push(out.count);
  for (const i of surface.indices) out.indices.push(moved[i]!);
  for (const part of surface.joints) out.joints.push({ ...part, start: moved[part.start]!, end: moved[part.end]! });
  return out;
}

function body(s: Sculpt): void {
  const skin = new Surface(), waist = haunches(skin);
  wrap(hide.slice(WAIST), HIDE_SIDES, HIDE_EVEN, (p, above, u, v, j) => {
    const row = above + WAIST, lock = j % 2, x = Math.abs(p.x);
    // A ruff fills the sides of the neck out to the mantle and slopes down into the shoulders.
    // The throat keeps its depth under the chin.
    if (row > 8 && row < 17) {
      const ruff = bump(p.y - .4, p.y < .4 ? .07 : .032) * ease(.5, .05, v) * ease(-.95, -.6, v);
      p.x += .04 * Math.sign(u) * ruff;
      p.z += .012 * ruff;
    }
    // Soft locks are pulled out of the skin itself, down the cheeks and the sides of the neck.
    if (row > 8 && row < 15) {
      const side = lock * ease(.45, .9, Math.abs(u)) * ease(-.6, -.2, v);
      p.x *= 1 + .024 * side;
      p.y -= .006 * side;
    }
    if (v <= 0) return;
    if (row === 7 || row === 8) {
      const bib = bump(x, .062) * (row === 8 ? 1 : lock);
      p.z += .01 * bib;
      if (row === 7) p.y -= .013 * bib;
    }
    if (p.y < .4) return;
    const y = p.y;
    p.z += .04 * bump(y - .441, .03) * bump(x, .05) + .014 * bump(y - .475, .035) * bump(x, .028)
      + .01 * bump(x - .098, .025) * bump(y - .482, .04)
      - .017 * bump(x - .058, .034) * bump(y - .485, .028);
  }, 1, skin, waist);
  const face: Face = { points: skin.vertices.slice(), faces: skin.indices.slice() };
  for (const d of [-1, 1]) socket(skin, face, d);
  s.skin(compact(skin), tan);
  // A wedge with a flat bridge, sunk into the end of the muzzle.
  pelt(s, [
    [.443, 0, 0, .205], [.447, .008, .007, .209], [.454, .016, .011, .21],
    [.462, .022, .012, .207], [.467, .018, .01, .202], [.471, 0, 0, .196],
  ], ["#4b3239", 5], 10, .8, (p, _, u) => { p.z -= .005 * u * u; });
}

// The lens and the socket share one tilted frame. Angles run from the outer corner over the brow.
function orbit(d: number) {
  const at = new Vector3(.062 * d, .482, .139), rx = .0295, ry = .0275, depth = .0115, slant = .03;
  const out = new Vector3(.932 * d, 0, -.362), up = new Vector3(-.141 * d, .921, -.363), normal = new Vector3(.333 * d, .389, .859);
  // The opening in lens radii. The upper lid rests lower than the full circle.
  const rim = (angle: number): number => .93 - .15 * Math.max(0, Math.sin(angle)) ** 2;
  const dome = (angle: number): number => depth * Math.sqrt(1 - rim(angle) ** 2);
  // Repeat the taper and slant of the lens in its tilted plane.
  const place = (angle: number, radius: number, height: number): Vector3 => {
    const u = radius * Math.cos(angle), k = Math.min(1, u * u);
    const rise = radius * Math.sin(angle) * (1 - .18 * k) + slant * u + .15 * k;
    return at.clone().addScaledVector(out, rx * u).addScaledVector(up, ry * rise).addScaledVector(normal, height);
  };

  // The inverse of place, seen along the axis of the lens.
  const polar = (p: Vector3): { angle: number; radius: number } => {
    const delta = p.clone().sub(at), u = delta.dot(out) / rx, k = Math.min(1, u * u);
    const v = (delta.dot(up) / ry - slant * u - .15 * k) / (1 - .18 * k);
    return { angle: (Math.atan2(v, u) + 2 * Math.PI) % (2 * Math.PI), radius: Math.hypot(u, v) };
  };
  return { at, radii: [rx, ry, depth] as [number, number, number], slant, rim, dome, place, polar };
}

// Open the face around the lens and sew the lid to the cut. Shared vertices carry one normal and one baked
// shadow across the seam. A lid laid over a whole face leaves dark, buried vertices around a bright patch.
function socket(skin: Surface, face: Face, d: number): void {
  const { rim, dome, place, polar } = orbit(d), sides = 14, p = new Vector3();
  const polarOf = (i: number) => polar(p.fromArray(skin.vertices, 3 * i));
  const inside = (i: number): boolean => skin.vertices[3 * i + 2]! > .05 && polarOf(i).radius < 1.36;

  const kept: number[] = [], cut: [number, number][] = [], edges = new Set<string>();
  for (let i = 0; i < skin.indices.length; i += 3) {
    const [a, b, c] = [skin.indices[i]!, skin.indices[i + 1]!, skin.indices[i + 2]!];
    if (![a, b, c].some(inside)) {
      kept.push(a, b, c);
      continue;
    }
    for (const [from, to] of [[a, b], [b, c], [c, a]] as const) {
      cut.push([from, to]);
      edges.add(`${from},${to}`);
    }
  }
  // Only the border of the opening has edges without a twin. Walk it in the direction of the lens angles.
  const next = new Map<number, number>();
  for (const [from, to] of cut) {
    if (edges.has(`${to},${from}`)) continue;
    if (d > 0) next.set(from, to);
    else next.set(to, from);
  }
  const angles = new Map([...next.keys()].map(i => [i, polarOf(i).angle] as const));
  const loop = [[...next.keys()].reduce((a, b) => angles.get(b)! < angles.get(a)! ? b : a)];
  while (loop.length < next.size) loop.push(next.get(loop[loop.length - 1]!)!);

  const lid = new Surface();
  // Append to the skin itself, but keep the new faces apart until their winding is settled.
  const ring = (point: (angle: number, upper: number) => Vector3): number[] => Array.from({ length: sides }, (_, j) => {
    const angle = 2 * Math.PI * j / sides, q = point(angle, Math.max(0, Math.sin(angle)));
    return skin.point(q.x, q.y, q.z);
  });
  const outer = ring((angle, upper) => {
    const q = place(angle, 1.18, 0);
    return q.setZ(touch(face, q.x, q.y) + .0012 + .003 * upper);
  });
  const lip = ring((angle, upper) => {
    const q = place(angle, rim(angle) + .09, dome(angle) + .0022 + .0012 * upper);
    return q.setZ(Math.max(q.z, touch(face, q.x, q.y) + .0015));
  });
  const under = (angle: number): Vector3 => place(angle, rim(angle), dome(angle) - .0008);

  // The cut and the lid have different counts. Advance whichever side has the nearer next angle.
  for (let i = 0, j = 0; i < loop.length || j < sides;) {
    const a = loop[i % loop.length]!, c = outer[j % sides]!;
    const b = loop[(i + 1) % loop.length]!, e = outer[(j + 1) % sides]!;
    const onCut = i === loop.length ? Infinity : angles.get(b)! + (i + 1 === loop.length ? 2 * Math.PI : 0);
    const onLid = j === sides ? Infinity : 2 * Math.PI * (j + 1) / sides;
    if (onCut < onLid) {
      lid.indices.push(a, b, c);
      i++;
    } else {
      lid.indices.push(a, e, c);
      j++;
    }
  }
  lid.join(outer, lip);
  lid.join(lip, ring(under));
  // The closed lid lies just under the lens. All its vertices are at the rim, where light still reaches them.
  const closed = ring(under);
  for (let j = 1; j < sides - 1; j++) lid.indices.push(closed[0]!, closed[j]!, closed[j + 1]!);
  if (d < 0) lid.indices.reverse();
  skin.indices.length = 0;
  skin.indices.push(...kept, ...lid.indices);
}

// A shallow lens lies in the socket, with a fine lash along the upper lid.
function eyes(s: Sculpt, d: number): void {
  const { at, radii, slant, rim, dome, place } = orbit(d);
  const close = s.eye([at.x, at.y, at.z], radii, "amber", slant);
  const lash = ([[2.9, 0], [2, .0026], [1.1, .0036], [.2, 0]] as const).map(([angle, r]): [number, number, number, number] => {
    const p = place(angle, rim(angle) + .01, dome(angle) + .0022);
    return [p.x, p.y, p.z, r];
  });
  s.curl(lash, "#3b2421", 5, close);
}

// Short fur rolls over the rim into a shallow, closed ear. A groove parts the rim from the inner fold.
// The rim sinks at the base, where the ear opens towards the cheek.
function ear(s: Sculpt, d: number): void {
  const facing = new Vector3(.36, .25, .9).normalize();
  const down = new Vector3(0, -1, 0).addScaledVector(facing, facing.y).normalize();
  const across = new Vector3().crossVectors(facing, down);
  const mesh = pelt(s, [
    [-.03, 0, 0], [-.024, .021, .021], [-.01, .034, .034], [.002, .038, .038], [.01, .0365, .0365],
    [.0125, .031, .031], [.005, .0255, .0255], [.004, .019, .019], [-.0015, .011, .011], [0, 0, 0],
  ], ["#625f6c", 26.109375], 14, 1, (p, row, u, v, j) => {
    const tuft = 1 + (row > 2 && row < 6 ? .045 * Math.sin(2.4 * j) : 0);
    const x = p.x * tuft * (1 - .1 * v), z = p.z * tuft * (v < 0 ? 1.05 : .94);
    let y = p.y;
    if (row === 4 || row === 5) y -= .008 * ease(.1, 1, v);
    if (row === 7) y += .0055 * ease(.1, .9, .55 * u - .8 * v);
    // Seat the ear in front of the crown plates, so none can pass through the bowl.
    p.set(.119, .562, .072).addScaledVector(across, x).addScaledVector(facing, y).addScaledVector(down, z);
  }, d);
  const inside = ["#6f6470", "#6a4a44", "#9a6a52", "#7c5043", "#5c3a38"].map(c => new Color(c));
  tint(mesh, i => inside[Math.floor((i - 1) / 14) - 4]);
}

// The claws share the pivot of the leg, so they stay seated in the toes.
function claws(s: Sculpt, d: number): void {
  s.limb(hipJoint(d), d, () => {
    for (let i = -1; i <= 1; i++) {
      const x = .081 + .027 * i, z = -.01 * Math.abs(i);
      branch(s, [
        [x, .023, .09 + z, 0, 0], [x, .021, .102 + z, .0085, .009],
        [x + .001 * i, .012, .116 + z, .006, .006], [x + .002 * i, .003, .127 + z, 0, 0],
      ], new Vector3(0, 1, 0), claw, 5, d);
    }
  });
}

// Each paw holds both bars, three fingers over the front and the thumb closing from below.
function arm(s: Sculpt, d: number): void {
  const grip = d > 0 ? new Vector3(.061, .227, .194) : new Vector3(.08, .178, .206);
  const elbow = .148 + .4 * grip.y;
  const { x, y, z } = grip;
  branch(s, [
    // Begin inside the neck, so the shoulder slopes out of it.
    [.094, .386, -.004, 0, 0], [.11, .362, .002, .035, .037], [.13, .312, .024, .042, .041],
    [.143, .27, .052, .035, .034], [.148, elbow, .084, .031, .031],
    [(.156 + x + .035) / 2, (elbow + y) / 2 - .004, (.084 + z - .03) / 2, .028, .029],
    [x + .035, y, z - .03, .023, .026], [x + .005, y, z - .023, .017, .034], [x - .024, y, z - .017, 0, 0],
  ], new Vector3(1, .3, 0), sleeve, 12, d, 3);

  // Work in the mirrored space of the paw: along the bars, and down across them.
  const along = new Vector3(.944, .33 * d, 0), down = new Vector3(.33 * d, -.944, 0);
  const digit = (offset: number, path: readonly (readonly [number, number, number])[]): void => {
    const mesh = branch(s, path.map(([across, forward, r]): Node => {
      const p = grip.clone().addScaledVector(along, offset).addScaledVector(down, across);
      return [p.x, p.y, p.z + forward, r, r];
    }), along, sleeve, 6, d);
    // The last ring and the tip become a short dark claw.
    const count = mesh.getAttribute("position").count, dark = new Color("#5a4c52");
    tint(mesh, i => i >= count - 7 ? dark : undefined);
  };
  for (let i = -1; i <= 1; i++) {
    digit(.0195 * i, [
      [-.03, -.022, 0], [-.042, -.006, .0105], [-.029, .019, .0115],
      [.003, .027, .0105], [.024, .022, .0075], [.036, .013, 0],
    ]);
  }
  digit(-.036, [[.026, -.02, 0], [.038, -.003, .0105], [.026, .02, .0105], [.008, .025, .007], [-.006, .022, 0]]);
}

// Flat halves meet along a hard ridge. The bevel falls below the next plate, so no edge can float.
const outline = [[.4, .5], [.5, .04], [.31, -.3], [0, -.5], [-.31, -.3], [-.5, .04], [-.4, .5]] as const;

function armour(s: Sculpt): void {
  const slate = new Surface(), elevation: number[] = [], tone: number[] = [];
  let seed = 0;

  // x runs across the plate and normal out of it. A positive turn swings the point towards x.
  function shard(center: Vector3, x: Vector3, normal: Vector3, width: number, height: number, turn = 0, curve = 0, ridge = .006): void {
    seed++;
    const rise = new Vector3().crossVectors(x, normal);
    const right = x.clone().multiplyScalar(Math.cos(turn)).addScaledVector(rise, Math.sin(turn));
    const up = rise.multiplyScalar(Math.cos(turn)).addScaledVector(x, -Math.sin(turn));
    const thick = Math.min(1, height / .078), shade = 1 + .13 * Math.sin(seed * 2.4);
    const chip = .035 * Math.sin(seed * 5.1), nick = .04 * Math.sin(seed * 3.7);
    const at = (u: number, v: number, drop: number, level: number): number => {
      const side = u + (v < -.4 ? nick : 0), y = v + (v < .2 && v > -.4 ? chip * Math.sign(u) : 0);
      const h = thick * (.012 - .018 * y + ridge * (1 - Math.min(1, 2 * Math.abs(u))) - drop) - curve * (side * width) ** 2;
      const p = center.clone().addScaledVector(right, side * width).addScaledVector(up, y * height).addScaledVector(normal, h);
      elevation.push(level);
      tone.push(shade);
      return slate.point(p.x, p.y, p.z);
    };
    const edge = outline.map(([u, v]) => at(u, v, .019, .04));
    const bevel = outline.map(([u, v]) => at(u * .87, v * .89, 0, .7));
    slate.join(edge, bevel, false);
    // Separate vertices on both sides of the ridge keep the two stone faces crisp.
    for (const half of [outline.slice(0, 4), outline.slice(3)]) {
      const top = at(0, .46, 0, .72);
      const face = half.map(([u, v]) => at(u * .87, v * .89, 0, u === 0 ? .7 : .92));
      for (let i = 0; i < 3; i++) slate.indices.push(top, face[i]!, face[i + 1]!);
    }
  }

  // An ember bed lies under the stone. Its front folds into the body as a dark lining.
  const bed = pelt(s, [
    [.112, 0, 0, -.1], [.12, .06, .045, -.105], [.145, .105, .085, -.078], [.19, .142, .122, -.05],
    [.245, .16, .142, -.036], [.305, .165, .15, -.03], [.365, .163, .151, -.026], [.425, .16, .15, -.022],
    [.48, .156, .147, -.019], [.53, .144, .138, -.017], [.572, .117, .117, -.015], [.6, .075, .08, -.014],
    [.613, 0, 0, -.013],
  ], ["#d9642c", 3], 20, 1, (p, _, __, v) => {
    if (v > .35) {
      const depth = (p.z + .02) / v, folded = p.z - .75 * depth * (v - .35);
      p.z = folded + (p.z - folded) * ease(.55, .59, p.y);
    }
    // The bed takes no light. Keep its front edge inside the fur, beside the neck and over the hip.
    if (v > .2) {
      const tuck = 1 - ease(.44, .5, p.y);
      p.x *= 1 - .18 * tuck;
      p.z -= .02 * tuck;
    } else if (v > -.1) p.x *= 1 - .14 * (1 - ease(.25, .3, p.y));
  });
  const place = bed.getAttribute("position");
  const lining = new Color("#392a30"), dim = new Color("#8c3519"), hot = new Color("#ee7c38"), flank = new Color("#7a513b");
  const nape = new Color("#80563f");
  tint(bed, i => {
    const y = place.getY(i), turn = Math.PI * (1 - Math.abs(((i - 1) % 20) / 10 - 1));
    if (y < .135) return lining;
    // Beyond the last plates of the skirt the bed is shaded hide. Embers glow only between stones.
    if (y < .33 && turn > 1.5) return flank;
    // The bed is unlit, so the lining warms towards shaded fur where it could show beside the neck.
    if (y < .565 && turn > 1.6) return lining.clone().lerp(nape, bump(y - .4, .08));
    return dim.clone().lerp(hot, (.5 + .5 * Math.sin(i * 2.4)) * (.55 + .45 * ease(.2, .4, y)));
  });

  // Height, half width, half depth, forward, upward slope, count, step, plate height.
  // Odd and even courses alternate, so each point falls over a joint in the course below.
  const courses = [
    [.158, .122, .104, -.068, -.55, 5, .475, .072], [.205, .152, .132, -.047, -.3, 6, .48, .078],
    [.256, .165, .148, -.036, -.1, 7, .48, .082], [.308, .169, .155, -.03, .02, 8, .474, .084],
    [.36, .168, .156, -.026, .05, 9, .47, .084], [.412, .165, .155, -.023, .07, 8, .5, .084],
    [.463, .162, .152, -.02, .13, 9, .475, .082], [.512, .154, .146, -.018, .33, 8, .5, .078],
    [.553, .135, .132, -.016, .78, 9, .48, .074],
  ] as const;
  const ring = (a: number, y: number, w: number, depth: number, z: number, slope: number, width: number, height: number, ridge?: number): void => {
    const x = new Vector3(Math.cos(a), 0, Math.sin(a));
    const normal = new Vector3(Math.sin(a), slope, -Math.cos(a)).normalize();
    shard(new Vector3(w * Math.sin(a), y, z - depth * Math.cos(a)), x, normal, width, height,
      .05 * Math.sin(seed * 4.3), .5 / (w * Math.hypot(1, slope)), ridge);
  };
  for (const [y, w, depth, z, slope, count, step, height] of courses) {
    for (let i = 0; i < count; i++) {
      const a = step * (i - (count - 1) / 2);
      ring(a, y + .003 * Math.sin(seed * 2.9), w, depth, z, slope, .92 * step * (w + depth) / 2, height);
    }
  }
  for (let i = 0; i < 7; i++) ring(Math.PI + i * 2 * Math.PI / 7, .59, .094, .097, -.014, 1.4, .079, .078, i ? .006 : .01);
  for (let i = 0; i < 4; i++) ring(Math.PI + i * Math.PI / 2, .61, .04, .043, -.013, 3.5, .061, .068, i ? .006 : .01);

  // Small plates step down from both temples and close in a ridged V between the eyes.
  const peak = (x: number, y: number, width: number, height: number, turn: number, ridge?: number): void => {
    const e = .01;
    const normal = new Vector3(
      (forehead(x - e, y) - forehead(x + e, y)) / (2 * e), (forehead(x, y - e) - forehead(x, y + e)) / (2 * e), 1).normalize();
    const across = new Vector3(-1, 0, 0).addScaledVector(normal, normal.x).normalize();
    shard(new Vector3(x, y, forehead(x, y)).addScaledVector(normal, .005), across, normal, width, height, turn, 2.5, ridge);
  };
  peak(0, .522, .04, .056, 0, .011);
  peak(0, .556, .054, .062, 0, .011);
  for (const d of [-1, 1]) {
    peak(.029 * d, .54, .036, .048, .3 * d);
    peak(.058 * d, .551, .037, .047, .24 * d);
    peak(.085 * d, .556, .035, .044, .12 * d);
    peak(.044 * d, .572, .046, .052, .16 * d);
  }

  // The skirt narrows onto the tail, leaving a soft tip beyond the last plate.
  const joint: [number, number, number] = [0, .161, -.112];
  const root = new Vector3(0, .176, -.115), back = new Vector3(0, -.45, -.893), lift = new Vector3(0, .893, -.45);
  const tail = [[0, 0, 0], [.02, .064, .044], [.06, .062, .042], [.1, .048, .034], [.14, .03, .023], [.168, .015, .013], [.18, 0, 0]] as const;
  s.limb(joint, 1, () => {
    branch(s, tail.map(([t, rx, rz]): Node => {
      const p = root.clone().addScaledVector(back, t);
      return [p.x, p.y, p.z, rx, rz];
    }), lift, ["#e0a679", 26.109375], 10);
  }, "wag");
  const start = slate.count;
  for (const [t, turn, rx, rz, width, height] of [
    [.058, -.55, .062, .042, .054, .062], [.058, .55, .062, .042, .054, .062], [.088, 0, .053, .037, .054, .06],
    [.112, -.6, .043, .031, .038, .05], [.112, .6, .043, .031, .038, .05], [.138, 0, .031, .024, .036, .048],
  ] as const) {
    const side = new Vector3(1, 0, 0);
    const normal = side.clone().multiplyScalar(Math.sin(turn)).addScaledVector(lift, Math.cos(turn)).normalize();
    const across = side.clone().multiplyScalar(Math.cos(turn)).addScaledVector(lift, -Math.sin(turn)).normalize();
    const center = root.clone().addScaledVector(back, t).addScaledVector(side, rx * Math.sin(turn)).addScaledVector(lift, rz * Math.cos(turn));
    shard(center, across, normal, width, height, 0, 6);
  }
  slate.joints.push({ start, end: slate.count, joint, swing: 1, motion: "wag" });

  // These stay outside the tail's joint range. Below each ear the mantle turns in to meet the cheek and
  // the shoulder. Two more plates close the skirt over the hip.
  for (const d of [-1, 1]) {
    ring(2.3 * d, .415, .196, .06, .002, .02, .048, .07);
    ring(2.3 * d, .458, .196, .06, .002, .04, .054, .076);
    ring(2.3 * d, .503, .188, .06, .002, .16, .052, .076);
    ring(1.42 * d, .158, .122, .104, -.068, -.55, .05, .07);
    ring(1.68 * d, .205, .152, .132, -.047, -.3, .06, .076);
  }

  // Red carries elevation for the ember and bevel shader. Green and blue vary the slate by plate.
  const facets = s.skin(slate, ["#676b7d", 26.03125]).getAttribute("pigment");
  for (let i = 0; i < elevation.length; i++) {
    facets.setXYZ(i, elevation[i]!, facets.getY(i) * tone[i]!, facets.getZ(i) * tone[i]!);
  }
}

// Two dark bars cross at the rivet. Daylight remains between the handles and inside the jaws.
function tongs(s: Sculpt): void {
  const lay = (p: Vector3): void => {
    const along = p.y, across = p.x;
    p.set(.944 * along + .33 * across, .206 + .33 * along - .944 * across, .199 - .08 * along + p.z);
  };
  for (const d of [-1, 1]) {
    s.loft([
      [-.19, 0, 0, 0, d * .019], [-.186, .011, .011, 0, d * .019], [-.11, .0135, .013, 0, d * .021],
      [.02, .0125, .0125, 0, d * .019], [.085, .013, .012, d * .005, d * .012], [.118, .017, .009, d * .008],
      [.15, .012, .011, d * .004, -d * .018], [.182, .011, .013, 0, -d * .014], [.2, 0, 0, 0, -d * .007],
    ], ["#70483a", 26.1875], 8, lay);
  }
  s.loft([
    [-.02, 0, 0], [-.018, .01, .01], [.018, .01, .01], [.022, .007, .007], [.024, 0, 0],
  ], ["#8d6350", 4], 8, p => {
    // Turn the pin to face forward through both bars.
    p.set(.111 + p.x, .245 - p.z, .19 + p.y);
  });
}

export function anvil(s: Sculpt): void {
  body(s);
  for (const d of [-1, 1]) {
    eyes(s, d);
    ear(s, d);
    claws(s, d);
    arm(s, d);
  }
  armour(s);
  tongs(s);
}
