import { type BufferGeometry, Color, Vector3 } from "three";
import { type Sculpt, Surface } from "./turn-rig";

type Paint = [string, number];
// Height, half width, half depth, forward, right.
type Section = readonly [y: number, rx: number, rz: number, z?: number, x?: number];
// Centre of a section across a bent limb, with its radii across and along the reference.
type Node = readonly [x: number, y: number, z: number, ra: number, rb: number];

const tan: Paint = ["#c48a60", 26.125];
const sleeve: Paint = ["#d6a075", 26.109375];
const claw: Paint = ["#77686b", 1.25];

// Belly, throat, jaw and brow share one skin. The throat is deep in front only. Its sides run into the shoulders.
// The belly ends high enough to show both legs. The head is small: widest at the eyes, with a narrow jaw,
// and its dome fills the stone cap closely, so no plate of the brow stands off the scalp.
const hide: readonly Section[] = [
  [.1, 0, 0, .004], [.107, .062, .058, .005], [.124, .1, .094, .006], [.15, .123, .118, .008],
  [.18, .137, .132, .01], [.218, .142, .14, .011], [.262, .14, .136, .009], [.298, .135, .128, .006],
  [.326, .127, .117, .003], [.35, .115, .104, .002], [.37, .106, .094, .003], [.383, .102, .097, .011],
  [.394, .1045, .114, .018], [.403, .1065, .123, .0205], [.412, .1085, .128, .0205], [.422, .1105, .1305, .02],
  [.433, .1125, .1315, .019], [.444, .1145, .1325, .0175], [.456, .1165, .133, .016], [.468, .1175, .133, .0145],
  [.481, .1172, .132, .0125], [.494, .1155, .1305, .01], [.508, .1125, .128, .0065], [.522, .109, .1235, .002],
  [.537, .1045, .117, -.0025], [.552, .0985, .1085, -.007], [.567, .0895, .0975, -.0115], [.582, .0765, .0825, -.016],
  [.597, .055, .058, -.02], [.608, 0, 0, -.02],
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
function branch(s: Sculpt, path: readonly Node[], reference: Vector3, paint: Paint, sides: number, side = 1): BufferGeometry {
  const surface = new Surface();
  const centre = path.map(([x, y, z]) => new Vector3(x, y, z));
  let previous: number[] = [];
  for (const [row, [, , , ra, rb]] of path.entries()) {
    const c = centre[row]!;
    const along = centre[Math.min(row + 1, path.length - 1)]!.clone().sub(centre[Math.max(row - 1, 0)]!).normalize();
    const ez = reference.clone().addScaledVector(along, -reference.dot(along)).normalize();
    const ex = new Vector3().crossVectors(along, ez);
    const ring = Array.from({ length: ra === 0 ? 1 : sides }, (_, j) => {
      const angle = 2 * Math.PI * j / sides;
      const p = c.clone().addScaledVector(ex, ra * Math.sin(angle))
        .addScaledVector(ez, rb * Math.cos(angle));
      return surface.point(side * p.x, p.y, p.z);
    });
    if (row) surface.join(previous, ring);
    previous = ring;
  }
  if (side < 0) surface.indices.reverse();
  return s.skin(surface, paint);
}

// A layer of fur grows out of the coat and ends in uneven locks. Its first row is buried, the seams between locks sink
// back to the skin and the edge turns under, so no lock starts as a separate pad.
// Place receives a column, the distance towards the tips (0 at the root, 1 at the hem) and the height above the skin.
const LOCK = [[0, 0], [.52, .8], [1, 1], [.46, .7]] as const;
function pile(s: Sculpt, lengths: readonly number[], closed: boolean, height: number, tones: [root: Color, tip: Color], finish: number,
  place: (column: number, along: number, lift: number) => Vector3, side: number): void {
  const surface = new Surface(), shade: Color[] = [], columns = lengths.length * LOCK.length + (closed ? 0 : 1);
  let previous: number[] = [];
  for (const row of [0, 1, 2, 3, 4]) {
    const ring = Array.from({ length: columns }, (_, j) => {
      const [point, crest] = LOCK[j % LOCK.length]!, length = lengths[Math.floor(j / LOCK.length)] ?? 0;
      const hem = .56 + .44 * point * length;
      const along = [0, .26, .54, hem, hem - .2][row]!;
      const lift = [-.008, .001 + .0015 * crest, height * (.75 * crest - .15), height * (1.1 * crest - .3), -.006][row]!;
      shade.push(tones[0].clone().lerp(tones[1], [0, .15, .5, 1, 0][row]! * crest));
      const p = place(j / LOCK.length, along, lift);
      return surface.point(side * p.x, p.y, p.z);
    });
    if (row) surface.join(previous, ring, closed);
    previous = ring;
  }
  if (side < 0) surface.indices.reverse();
  tint(s.skin(surface, [tan[0], finish]), i => shade[i]);
}

// Half width, half depth and centre of the undisplaced skin at a height.
function girth(y: number): [w: number, d: number, z: number] {
  const i = Math.max(1, hide.findIndex(([height]) => height >= y));
  const [y0, w0, d0, z0 = 0] = hide[i - 1]!, [y1, w1, d1, z1 = 0] = hide[i]!;
  const t = (y - y0) / (y1 - y0);
  return [w0 + t * (w1 - w0), d0 + t * (d1 - d0), z0 + t * (z1 - z0)];
}

// Muzzle, bridge, chin, lip pads and cheek, raised from the head. The plates of the brow follow the same relief.
// The muzzle is narrow with a blunt end. It is highest just under the nose, so the profile turns up at the end.
const relief = (x: number, y: number): number =>
  .043 * bump(y - .434, .026) * Math.exp(-((Math.abs(x) / .038) ** 2.6)) + .012 * bump(y - .464, .026) * bump(x, .022)
  + .0055 * bump(y - .407, .011) * bump(x, .026) + .0025 * bump(x - .018, .011) * bump(y - .423, .011)
  + .004 * bump(x - .084, .024) * bump(y - .438, .022);

// Exponent of the cross section in front. The face is flatter than an oval at the eyes and turns sharply at
// the cheekbone, so a narrow head still has skin around the outer corner of each lens.
const flatness = (y: number): number =>
  2 + ease(.39, .455, y) - .75 * ease(.465, .515, y) - .25 * ease(.53, .575, y);

// Lay the skin into the tilted plane of the lens, then return to the face over the brow, cheek and bridge.
// The dome of the lens and the closed lid then continue the face instead of standing off it.
function recess(x: number, y: number, z: number): number {
  const dx = x - .066, dy = y - .472, dz = -.388 * dx - .453 * dy;
  const u = (.932 * dx - .362 * dz) / .0285, v = (-.141 * dx + .921 * dy - .363 * dz) / .027;
  const bed = .127 + dz + .0035 + .003 * ease(0, 1, v);
  return bed + (z - bed) * ease(1.2, 2.1, Math.hypot(u, v));
}

// The first row of the hide above the hips. The rows below it only describe the belly for girth().
const WAIST = 5;
const HIDE_SIDES = 36;
const HIDE_EVEN = .5;

// The pivot lies inside the belly. The swing fades out here, just above the line where the thigh meets the hip.
const hipJoint = (d: number): [number, number, number] => [.077 * d, .2, 0];

// One leg from the sole up. Tilt raises the outer edge towards the hip and lowers the inseam.
const LEG: readonly (readonly [y: number, tilt: number, rx: number, rz: number, z: number, x: number])[] = [
  [0, 0, .044, .057, .036, .078], [.01, 0, .049, .063, .036, .079], [.027, 0, .0475, .057, .031, .079],
  [.048, 0, .0445, .047, .02, .078], [.088, .004, .0448, .0465, .012, .077], [.13, .016, .05, .054, .008, .076],
];

// Both legs grow out of the belly as one welded skin. A separate thigh slides across the belly in a stride,
// and its rim cuts through in a ragged line. Returns the open ring below the waist.
function haunches(surface: Surface): number[] {
  const half = HIDE_SIDES / 2;
  const legs = [-1, 1].map(d => {
    const start = surface.count, sole = surface.point(.08 * d, 0, .04);
    const rings = LEG.map(([y, tilt, rx, rz, z, x], row) => Array.from({ length: half + 5 }, (_, k) => {
      // The first half + 1 points run from the front around the outer thigh to the back, close to the belly's columns.
      // The last four return along the inseam.
      const t = k / half;
      const a = Math.PI * (k <= half ? 1.5 * (.65 * t + .35 * t ** 3) - .25 : 1.25 + .1 * (k - half));
      const u = Math.sin(a), v = Math.cos(a), px = x + rx * u;
      const toe = row < 3 && v > .3 ? .005 * Math.cos(2 * Math.PI * (px - .079) / .028) : 0;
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
  const groin = around(.132, .05), fold = around(.156, .044), hips = around(.182, .028);
  // The underside of the belly closes the space between the legs, from back to front.
  const saddle = ([[.124, -.055], [.118, -.015], [.118, .03], [.124, .07]] as const).map(([y, z]) => surface.point(0, y, z));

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

function body(s: Sculpt): Face {
  const skin = new Surface(), waist = haunches(skin);
  wrap(hide.slice(WAIST), HIDE_SIDES, HIDE_EVEN, (p, above, u, v, j) => {
    // The front column carries a lock, so the bib ends in a point on the midline.
    const row = above + WAIST, lock = (j + 1) % 2, y = p.y;
    if (v > 0) {
      const [, rx, rz, z = 0] = hide[row]!, power = flatness(y);
      const lateral = Math.min(1, Math.abs(u) ** (1 - .2 * ease(.38, .42, y)));
      p.x = rx * Math.sign(u) * lateral;
      p.z = z + rz * (1 - lateral ** power) ** (1 / power);
    }
    const x = Math.abs(p.x);
    // A ruff fills the sides of the neck out to the mantle and slopes down into the shoulders.
    // It ends below the jaw, which stays narrow. The throat keeps its depth under the chin.
    if (row > 8 && row < 16) {
      const ruff = bump(y - .372, y < .372 ? .07 : .022) * ease(.5, .05, v) * ease(-.95, -.6, v);
      p.x += .04 * Math.sign(u) * ruff;
      p.z += .012 * ruff;
      // Soft locks are pulled out of the skin itself, down the sides of the neck.
      const side = lock * ease(.45, .9, Math.abs(u)) * ease(-.6, -.2, v);
      p.x *= 1 + .03 * side;
      p.y -= .008 * side;
    } else if (row > 15) {
      // Well behind the cheekbone the fur stands out to meet the hem of the mantle, so no hollow opens there.
      // From the front it lies in shade and leaves the outline of the face narrow.
      p.x += .024 * Math.sign(u) * bump(y - .47, .055) * ease(.05, -.2, v) * ease(-.95, -.5, v);
      // The cheek ends in a few locks swept back towards the stone.
      const swept = lock * bump(y - .455, .03) * bump(v + .1, .2);
      p.z -= .012 * swept;
      p.y -= .005 * swept;
    }
    if (v <= 0) return;
    // The bib swells below the throat and breaks into a few hanging locks over an undercut.
    if (row >= 6 && row <= 8) {
      const bib = bump(x, .062);
      p.z += bib * (row === 8 ? .014 : row === 7 ? .018 * lock : -.003);
      if (row === 7) p.y -= .02 * bib * lock;
    }
    if (y > .38) p.z = recess(x, y, p.z + relief(x, y));
  }, 1, skin, waist);
  const face: Face = { points: skin.vertices.slice(), faces: skin.indices.slice() };
  for (const d of [-1, 1]) socket(skin, face, d);
  const mesh = s.skin(compact(skin), tan), place = mesh.getAttribute("position");
  // Pale chest and muzzle, a warmer face, russet under the stone and a dark margin on each lid.
  const flank = new Color(tan[0]), bib = new Color("#dcab80"), cheek = new Color("#d28c5e");
  const snout = new Color("#dfb089"), brow = new Color("#ca7e53"), margin = new Color("#74432f");
  const scalp = new Color("#4a4148");
  const lenses = [orbit(-1), orbit(1)] as const, p = new Vector3();
  tint(mesh, i => {
    p.set(place.getX(i), place.getY(i), place.getZ(i));
    const x = Math.abs(p.x), y = p.y, front = ease(0, .09, p.z);
    const c = flank.clone()
      .lerp(bib, front * (1 - ease(.6, 1.1, Math.hypot(x / .1, (y - .25) / .125))))
      .lerp(cheek, front * ease(.37, .41, y))
      .lerp(snout, front * (1 - ease(.5, 1.1, Math.hypot(x / .072, (y - .421) / .041))))
      .lerp(brow, .7 * front * ease(.495, .535, y))
      // Under the stone the skin is as dark as a seam, so a joint between plates never shows brown fur.
      .lerp(scalp, ease(.014, .034, y - .497 - .5 * x));
    if (p.z < .05) return c;
    // The closed lid takes the russet of the brow. The dark lip is strong above the eye only.
    // An even ring around the whole lens would outline a disc during a blink.
    const { rim, polar } = lenses[p.x < 0 ? 0 : 1], { angle, radius } = polar(p), past = radius - rim(angle);
    return c.lerp(brow, .5 * (1 - ease(-.06, .02, past)))
      .lerp(margin, (.26 + .32 * Math.max(0, Math.sin(angle))) * ease(.02, .08, past) * (1 - ease(.1, .3, past)));
  });
  // A wedge with a flat bridge, wrapped around the end of the muzzle. Its back and sides sink into the skin.
  // Its upper edge leads, so the tip lifts a little.
  pelt(s, [
    [.428, 0, 0, .188], [.4325, .009, .0075, .196], [.4395, .0175, .0105, .2],
    [.4475, .0215, .0122, .1995], [.4535, .018, .0103, .1935], [.4585, 0, 0, .1765],
  ], ["#533840", 5], 14, .8, (p, row, u, v) => {
    p.z -= .013 * u * u + .008 * Math.max(0, -v);
    // Two shallow nostrils under the leading edge.
    if (row === 2 && v > 0) p.z -= .003 * bump(Math.abs(u) - .6, .22);
  });
  return face;
}

// The lens and the socket share one tilted frame. Angles run from the outer corner over the brow.
function orbit(d: number) {
  const at = new Vector3(.066 * d, .472, .127), rx = .0285, ry = .027, depth = .0115, slant = .07;
  const out = new Vector3(.932 * d, 0, -.362), up = new Vector3(-.141 * d, .921, -.363), normal = new Vector3(.333 * d, .389, .859);
  // The opening in lens radii. The upper lid rests a little lower than the full circle, but stays clear of the
  // pupil from the raised village camera.
  const rim = (angle: number): number => .94 - .11 * Math.max(0, Math.sin(angle)) ** 2;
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
  const { rim, dome, place, polar } = orbit(d), sides = 20, p = new Vector3();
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
    return q.setZ(touch(face, q.x, q.y) + .0005 + .0015 * upper);
  });
  const lip = ring((angle, upper) => {
    const q = place(angle, rim(angle) + .09, dome(angle) + .0014 + .0014 * upper);
    return q.setZ(Math.max(q.z, touch(face, q.x, q.y) + .0008));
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
  // The closed lid is a shallow dome under the lens, so it carries the curve of the cheek across the socket.
  // It stays below the lash, which comes to rest at .0086. The shader lifts the baked shadow during a blink.
  const closed = ring(under), fold = ring(angle => place(angle, .55 * rim(angle), .0074));
  const crest = place(0, 0, .0082);
  lid.join(closed, fold);
  lid.join(fold, [skin.point(crest.x, crest.y, crest.z)]);
  if (d < 0) lid.indices.reverse();
  skin.indices.length = 0;
  skin.indices.push(...kept, ...lid.indices);
}

// A shallow lens lies in the socket, with a fine lash along the upper lid.
function eyes(s: Sculpt, d: number): void {
  const { at, radii, slant, rim, dome, place } = orbit(d);
  const close = s.eye([at.x, at.y, at.z], radii, "amber", slant);
  const lash = ([[3, 0], [2.1, .003], [1.1, .004], [.1, 0]] as const).map(([angle, r]): [number, number, number, number] => {
    const p = place(angle, rim(angle) + .01, dome(angle) + .0022);
    return [p.x, p.y, p.z, r];
  });
  s.curl(lash, "#2f1b19", 5, close);
}

// Short fur rolls over the rim into a shallow, closed ear. A groove parts the rim from the inner fold.
// The rim sinks at the base, where the ear opens towards the cheek.
function ear(s: Sculpt, d: number): void {
  const facing = new Vector3(.36, .25, .9).normalize();
  const down = new Vector3(0, -1, 0).addScaledVector(facing, facing.y).normalize();
  const across = new Vector3().crossVectors(facing, down);
  const sides = 18;
  const mesh = pelt(s, [
    [-.032, 0, 0], [-.026, .0165, .0165], [-.014, .0275, .0275], [-.002, .0318, .0318], [.0055, .0318, .0318],
    [.0102, .029, .029], [.0118, .0248, .0248], [.0092, .0212, .0212], [.002, .0178, .0178],
    [-.0055, .012, .012], [-.009, .0055, .0055], [-.0098, 0, 0],
  ], ["#65636f", 26.109375], sides, 1, (p, row, u, v) => {
    const x = p.x * (1 - .1 * v), z = p.z * (v < 0 ? 1.05 : .94);
    let y = p.y;
    if (row >= 4 && row <= 7) y -= (row === 4 ? .004 : .0075) * ease(.1, 1, v);
    if (row === 9) y += .0045 * ease(.1, .9, .55 * u - .8 * v);
    // The ear grows out of the side of the head, where the cap of the brow meets the mantle.
    // The plates around it end behind the plane of the rim, so none can pass through the bowl.
    p.set(.108, .576, .034).addScaledVector(across, x).addScaledVector(facing, y).addScaledVector(down, z);
  }, d);
  // From the crest of the rim to the floor of the bowl.
  const inside = ["#6d6a76", "#5b535b", "#463a41", "#3b2e33", "#33262b", "#33262b"].map(c => new Color(c));
  tint(mesh, i => inside[Math.floor((i - 1) / sides) - 5]);
}

// The cheek ends in a fan of locks, swept back from the level of the eye to the corner of the jaw, over the hem of the stone.
// The coat is measured on the skin itself. Seen from the side, depth runs backwards along the first axis of touch().
function whiskers(s: Sculpt, skin: Face, d: number): void {
  const profile: Face = { faces: skin.faces, points: skin.points.map((_, i, p) => i % 3 === 0 ? -p[i + 2]! : i % 3 === 1 ? p[i]! : p[i - 2]!) };
  pile(s, [.7, 1, .85, .95, .6], false, .0065, [new Color("#bd7d53"), new Color("#dfa778")], tan[1], (column, along, lift) => {
    const y = .497 - .018 * column - .018 * along * along;
    // The root wavers, so the fan has no straight front edge.
    const front = .05 + .007 * Math.sin(2.4 * column + .6) - .0022 * (column - 2.5) ** 2, z = front + (-.021 - front) * along;
    // The root lies only just below the skin. Any deeper, and the bake smears its shadow over the front of the cheek.
    return new Vector3(touch(profile, -z, y) + (along ? lift : -.0012), y, z);
  }, d);
}

// The claws share the pivot of the leg, so they stay seated in the toes.
function claws(s: Sculpt, d: number): void {
  s.limb(hipJoint(d), d, () => {
    for (let i = -1; i <= 1; i++) {
      const x = .079 + .028 * i, z = -.01 * Math.abs(i);
      branch(s, [
        [x, .0215, .085 + z, 0, 0], [x, .018, .0955 + z, .0072, .0074],
        [x + .001 * i, .0125, .1055 + z, .0056, .0054], [x + .002 * i, .0065, .1125 + z, 0, 0],
      ], new Vector3(0, 1, 0), claw, 7, d);
    }
  });
}

// The tongs cross in front of the belly. Their free end reaches forward past the right paw, so they also read in profile.
const CROSSING = new Vector3(0, .268, .18);
const ALONG = new Vector3(.88, .19, -.435).normalize();
const ACROSS = new Vector3(.19, -.88, 0).normalize();
const FACING = new Vector3().crossVectors(ACROSS, ALONG);
const held = (along: number, across: number, forward: number): Vector3 =>
  CROSSING.clone().addScaledVector(ALONG, along).addScaledVector(ACROSS, across).addScaledVector(FACING, forward);

// Short, full arms bend at the elbow and bring both paws to the tongs. The right paw (d < 0) closes over the
// lower bars from above. The left paw comes from below, and the upper bars lie in its palm.
function arm(s: Sculpt, d: number): void {
  const right = d < 0;
  const hand: readonly Node[] = right
    ? [[.132, .278, .058, .039, .039], [.122, .26, .108, .0345, .035], [.104, .252, .152, .03, .03],
      [.084, .2505, .184, .0295, .023], [.062, .25, .2, 0, 0]]
    // The wrist passes under the free end of the bars, so the end stays in sight above it.
    : [[.132, .274, .054, .0385, .039], [.126, .246, .096, .034, .034], [.108, .232, .126, .029, .029],
      [.084, .24, .143, .025, .024], [.058, .25, .147, .018, .022], [.036, .254, .148, 0, 0]];
  branch(s, [
    // Begin inside the neck, so the shoulder slopes out of it.
    [.088, .376, -.008, 0, 0], [.108, .354, 0, .036, .038], [.125, .315, .02, .043, .043], ...hand,
  ], new Vector3(1, .3, 0), sleeve, 14, d);

  // A cap of fur hangs from the shoulder and breaks into locks over the upper arm. It follows the first bend of the arm.
  const joints = [new Vector3(.104, .36, -.003), new Vector3(.125, .315, .02), new Vector3(hand[0]![0], hand[0]![1], hand[0]![2])];
  pile(s, [.75, 1, .8, .95, .6, .5, .6], true, .01, [new Color(sleeve[0]), new Color("#ecc096")], sleeve[1], (column, along, lift) => {
    const t = .12 + 1.38 * along, i = t < 1 ? 0 : 1, from = joints[i]!, to = joints[i + 1]!;
    const p = from.clone().lerp(to, t - i), down = joints[2]!.clone().sub(joints[0]!).normalize();
    const out = new Vector3(1, .3, 0).addScaledVector(down, -new Vector3(1, .3, 0).dot(down)).normalize();
    const fore = new Vector3().crossVectors(down, out), angle = 2 * Math.PI * (column - 2) / 7;
    const radius = .043 - .008 * Math.max(0, 1 - t) ** 2 - .004 * Math.max(0, t - 1);
    return p.addScaledVector(out, (radius + lift) * Math.cos(angle)).addScaledVector(fore, (radius + lift) * Math.sin(angle));
  }, d);

  const nail = new Color(claw[0]), sides = 8;
  const digit = (path: readonly Node[], reference: Vector3): void => {
    const mesh = branch(s, path, reference, sleeve, sides, d), count = mesh.getAttribute("position").count;
    // The last ring and the tip become a short, blunt claw.
    tint(mesh, i => i >= count - sides - 1 ? nail : undefined);
  };

  // Work in the mirrored space of the paw: along the bars, down across them, and forward from them.
  const mirror = (v: Vector3): Vector3 => new Vector3(d * v.x, v.y, v.z);
  const along = mirror(ALONG).negate(), grip = right ? -.078 : .062;
  const wrapped = (offset: number, path: readonly (readonly [number, number, number])[]): void =>
    digit(path.map(([across, forward, r]): Node => {
      const p = mirror(held(grip - offset, across, forward));
      return [p.x, p.y, p.z, r, r];
    }), along);

  if (!right) {
    // Three short fingers rise from the palm over the front of both bars and hook above them.
    for (let i = -1; i <= 1; i++) {
      wrapped(.0205 * i, [
        [.03, -.012, 0], [.036, .003, .012], [.027, .0205, .0136],
        [.003, .027, .0128], [-.013, .0235, .0078], [-.021, .017, 0],
      ]);
    }
    return;
  }
  // Three short fingers close over the front, and the thumb from below.
  for (let i = -1; i <= 1; i++) {
    wrapped(.021 * i, [
      [-.028, -.024, 0], [-.038, -.006, .0125], [-.028, .017, .0142],
      [-.002, .026, .0132], [.016, .023, .008], [.025, .017, 0],
    ]);
  }
  wrapped(-.04, [[.026, -.02, 0], [.036, -.003, .0118], [.025, .019, .012], [.01, .024, .0075], [0, .021, 0]]);
}

// A closed form for the plates to lie on. Level is negative inside, and core is a point to press towards.
type Shell = { level: (p: Vector3) => number; core: (p: Vector3) => Vector3 };
// Height, half width, and depth ahead of and behind the spine.
type Contour = readonly [y: number, w: number, front: number, back: number];

const SPINE = -.02;
// The last contours round off by themselves above the crown and below the skirt.
const crown: readonly Contour[] = [[.575, .11, .104, .115], [.6, .08, .08, .082], [.616, .04, .045, .045]];
// A deep teardrop over the back. Its very shallow front keeps the hem behind the ears, cheeks and shoulders.
// The stones stand well clear of this form, so it is slimmer than the finished silhouette.
const cape: readonly Contour[] = [
  [.12, .045, .02, .085], [.15, .08, .03, .115], [.185, .112, .034, .142], [.225, .137, .036, .163],
  [.27, .151, .038, .178], [.32, .159, .04, .186], [.37, .162, .041, .188], [.42, .161, .042, .186],
  [.47, .156, .044, .178], [.51, .147, .052, .164], [.545, .131, .07, .144], ...crown,
];
// The stones on top rest on a rounder dome. On the cape itself they lie level, and the head looks cut off in profile.
const dome: readonly Contour[] = [
  ...cape.slice(0, -2), [.6, .086, .086, .088], [.62, .06, .062, .066], [.635, .03, .032, .034],
];
// Half the angle the ember bed covers, measured from the spine. The hem climbs from the tail to the shoulders,
// then stays behind the ears. It leaves the cheeks, hips and legs free.
const reach = (y: number): number => Math.min(1.6, .42 + 4.9 * (y - .12));
// The same dome over the forehead, about .005 outside the fur at every height.
const cap: readonly Contour[] = [
  [.45, .12, .174, .16], [.468, .1225, .172, .16], [.481, .1222, .169, .16], [.494, .1205, .165, .16],
  [.508, .1175, .159, .16], [.522, .114, .15, .16], [.537, .1095, .139, .15], [.552, .1035, .126, .14],
  [.567, .098, .1115, .125], [.576, .095, .1025, .115], [.6, .079, .08, .082], [.616, .04, .045, .045],
];

const above = (table: readonly Contour[], y: number): number => {
  const i = table.findIndex(([height]) => height >= y);
  return i < 0 ? table.length - 1 : Math.max(1, i);
};

function breadth(table: readonly Contour[], y: number): [w: number, front: number, back: number] {
  const i = above(table, y), [y0, w0, f0, b0] = table[i - 1]!, [y1, w1, f1, b1] = table[i]!;
  const t = Math.min(1, Math.max(0, (y - y0) / (y1 - y0)));
  return [w0 + t * (w1 - w0), f0 + t * (f1 - f0), b0 + t * (b1 - b0)];
}

// Squared depths blend linearly between contours, so the form closes in a smooth dome instead of a point.
// The raised form follows the flat front and the relief of the face.
function shell(table: readonly Contour[], raised = false): Shell {
  const heart = new Vector3(0, .4, -.03);
  return {
    core: () => heart,
    level: p => {
      const i = above(table, p.y), [y0, w0, f0, b0] = table[i - 1]!, [y1, w1, f1, b1] = table[i]!;
      const ahead = p.z > SPINE, a = ahead ? f0 : b0, b = ahead ? f1 : b1;
      const dz = p.z - SPINE - (ahead && raised ? relief(Math.abs(p.x), p.y) : 0);
      const t = (p.y - y0) / (y1 - y0), k = Math.min(1, Math.max(0, t));
      const ratio = (1 - k) * a / w0 + k * b / w1, n = ahead && raised ? flatness(p.y) : 2;
      return Math.abs(p.x * ratio) ** n + Math.abs(dz) ** n - a ** n - t * (b ** n - a ** n);
    },
  };
}

function settle({ level, core }: Shell, p: Vector3): Vector3 {
  const from = core(p), ray = p.clone().sub(from), q = new Vector3();
  let near = .4, far = 1.5;
  for (let i = 0; i < 18; i++) {
    const t = (near + far) / 2;
    if (level(q.copy(from).addScaledVector(ray, t)) < 0) near = t;
    else far = t;
  }
  return q.copy(from).addScaledVector(ray, near);
}

function outward({ level }: Shell, p: Vector3): Vector3 {
  const e = .003, q = new Vector3();
  const slope = (x: number, y: number, z: number): number =>
    level(q.set(p.x + x, p.y + y, p.z + z)) - level(q.set(p.x - x, p.y - y, p.z - z));
  return new Vector3(slope(e, 0, 0), slope(0, e, 0), slope(0, 0, e)).normalize();
}

type Outline = readonly (readonly [u: number, v: number])[];
// A broad pentagon. The upper edge lies under the course above, wide enough to close the joints there.
const pentagon: Outline = [[.46, .5], [.5, .1], [.46, -.16], [0, -.5], [-.46, -.16], [-.5, .1], [-.46, .5]];
// Broken stones: one blunt at the foot, and one with a corner knocked off. Both keep the breadth of
// the pentagon at the upper edge, so they can take its place in any course.
const block: Outline = [[.46, .5], [.5, .02], [.37, -.38], [0, -.5], [-.37, -.38], [-.5, .02], [-.46, .5]];
const chipped: Outline = [[.46, .5], [.5, .1], [.42, -.22], [0, -.5], [-.31, -.44], [-.5, -.06], [-.46, .5]];
const mirrored: Outline = chipped.map(([u, v]) => [-u, v] as const).reverse();
const stones = [block, chipped, pentagon, mirrored, block];
// Beside the brow the point is flatter, so no tip stands out between the eye and the ear.
const scallop: Outline = [[.46, .5], [.5, .06], [.4, -.31], [0, -.5], [-.4, -.31], [-.5, .06], [-.46, .5]];
// The lowest plate of the brow. Straight sides run down to one sharp point between the eyes.
const spear: Outline = [[.42, .5], [.5, .16], [.28, -.16], [0, -.5], [-.28, -.16], [-.5, .16], [-.42, .5]];
// Hem is the side with fur below it instead of another plate: -1, 1, or 2 for the whole outline.
// A stacked plate sits on the ridge of the plate below. Other points fall over a joint.
// Flare is the width of the glowing ledge around the foot, and slab the height of the stone above the shell.
// Gauge overrides the thickness that follows from the height of a plate. Taper thins the point.
type Cut = {
  turn?: number; ridge?: number; lift?: number; hem?: number; stacked?: boolean; outline?: Outline;
  flare?: number; slab?: number; gauge?: number; taper?: number;
};

function armour(s: Sculpt): void {
  const slate = new Surface(), elevation: number[] = [], tone: number[] = [];
  let seed = 0;

  // Every point is pressed onto the shell before it is raised, so a broad plate bends with the back.
  // Across runs over the plate. A positive turn swings the point towards it.
  function shard(form: Shell, middle: Vector3, across: Vector3, width: number, height: number,
    { turn = 0, ridge = .006, lift = 0, hem = 0, stacked = false, outline = pentagon,
      flare = .007, slab = .0135, gauge = Math.min(1, height / .105), taper = 0 }: Cut = {}): void {
    seed++;
    const center = settle(form, middle), normal = outward(form, center);
    const x = across.clone().addScaledVector(normal, -across.dot(normal)).normalize();
    const rise = new Vector3().crossVectors(x, normal);
    const right = x.clone().multiplyScalar(Math.cos(turn)).addScaledVector(rise, Math.sin(turn));
    const up = rise.multiplyScalar(Math.cos(turn)).addScaledVector(x, -Math.sin(turn));
    const thick = gauge, shade = 1 + .05 * Math.sin(seed * 2.4);
    const at = (u: number, v: number, h: number, level: number): number => {
      const p = settle(form, center.clone().addScaledVector(right, u * width).addScaledVector(up, v * height));
      p.addScaledVector(outward(form, p), thick * h + lift);
      elevation.push(level);
      tone.push(shade);
      return slate.point(p.x, p.y, p.z);
    };
    // The ridge runs out towards the upper edge, so it cannot break through the course above.
    const crease = (u: number, v: number): number => ridge * (1 - Math.min(1, 2 * Math.abs(u))) * (1 - 2 * Math.max(0, v));
    const slope = (u: number, v: number): number => (slab - .024 * v + crease(u, v)) * (1 - taper * ease(0, -.5, v));
    // Offsets are distances, not proportions, so the wall and bevel keep one width on every plate.
    const wide = (u: number, by: number): number => u * (1 + 2 * thick * by / width);
    const tall = (v: number, by: number): number => v * (1 + 2 * thick * by / height);
    const top = (u: number, v: number, level: number): number => {
      const a = wide(u, -.0045), b = tall(v, -.0045);
      return at(a, b, slope(a, b), level);
    };
    // The foot follows the surface of the course below and sinks just into it. Embers glow at the foot only.
    // It spreads past the rim, so the line of light faces outwards and survives a view from above.
    // A free edge runs down into the fur and stays plain stone.
    const foot = outline.map(([u, v]) => {
      const free = hem === 2 || hem * u > 0 || (outline === scallop && u === 0), by = free ? .003 : flare;
      const a = wide(u, by), b = tall(v, by);
      const rest = .0005 - .024 * b - .5 * (.0135 - slab) + (stacked ? crease(u, v) - .002 : 0);
      return at(a, b, free ? -.018 - lift / thick : rest, free ? .75 : 0);
    });
    const rim = outline.map(([u, v]) => at(u, v, slope(u, v) - .003, .58));
    slate.join(foot, rim, false);
    slate.join(rim, outline.map(([u, v]) => top(u, v, .9)), false);
    // Separate vertices on both sides of the ridge keep the two stone faces crisp.
    for (const d of [1, -1]) {
      const head = top(0, .5, .72), mid = top(0, 0, .72);
      const face = (d > 0 ? outline.slice(0, 4) : outline.slice(3)).map(([u, v]) => top(u, v, u === 0 ? .72 : .92));
      const [a, b, c, e] = [face[0]!, face[1]!, face[2]!, face[3]!];
      if (d > 0) slate.indices.push(head, a, b, head, b, mid, mid, b, c, mid, c, e);
      else slate.indices.push(mid, a, b, mid, b, c, head, mid, c, head, c, e);
    }
  }

  // A dim ember bed closes the form under the stone. Past the hem it folds into the body as a dark lining.
  const BED = 18;
  const bed = pelt(s, [
    [.128, 0, 0, -.085],
    ...[.15, .22, .3, .38, .46, .53, .58, .605].map((y): Section => {
      const [w, , back] = breadth(cape, y);
      return [y, w - .004, back - .004, SPINE];
    }),
    [.617, 0, 0, SPINE],
  ], ["#8f3d1f", 3], BED, 1, (p, _, u, v) => {
    if (v > 0) {
      const [, front, back] = breadth(cape, p.y);
      p.z = SPINE + (p.z - SPINE) * front / back;
    }
    // The bed takes no light. Beyond the last plate of each course it turns in below the fur of the flank and cheek.
    const limit = reach(p.y), turn = Math.atan2(Math.abs(u), -v);
    const fold = 1 - .25 * ease(limit - .1, limit + .2, turn) * (1 - ease(.55, .58, p.y));
    // The cap of the brow is narrower than the mantle, so the bed draws in with it over the forehead.
    const tuck = fold * (1 - .1 * ease(.55, .58, p.y) * ease(0, .5, v));
    p.x *= tuck;
    p.z = SPINE + (p.z - SPINE) * tuck;
  });
  const place = bed.getAttribute("position");
  const lining = new Color("#392a30"), flank = new Color("#7a513b"), nape = new Color("#80563f");
  tint(bed, i => {
    const y = place.getY(i), turn = Math.PI - Math.abs(bearing((i - 1) % BED, BED, 1));
    if (y < .14) return lining;
    // Embers belong between stones only. Past the hem the bed is shaded fur.
    if (turn < reach(y) - .12) return undefined;
    // Under the closed cap of the brow it can only be a seam, so it stays dark.
    if (y > .555) return lining;
    return y < .36 ? flank : lining.clone().lerp(nape, Math.max(bump(y - .4, .08), ease(.5, .55, y)));
  });

  // Angles run from the spine around both sides, and meet over the forehead.
  const mantle = shell(cape), summit = shell(dome), brow = shell(cap, true);
  const spot = (a: number, y: number): Vector3 => {
    const [w, front, back] = breadth(cape, y), c = Math.cos(a);
    return new Vector3(w * Math.sin(a), y, SPINE - c * (c < 0 ? front : back));
  };
  const scale = (a: number, y: number, step: number, height: number, cut?: Cut, form = mantle): void => {
    const width = 1.02 * spot(a + step / 2, y).distanceTo(spot(a - step / 2, y));
    shard(form, spot(a, y), spot(a + .02, y).sub(spot(a - .02, y)), width, height, cut);
  };
  // Height, plate height, count, step, the angle a plate spans, flare and slab.
  // Below the dome all courses share one step, and odd and even counts alternate, so each point falls over a joint.
  // A plate is twice as long as its course is deep, and three layers meet at the corners.
  // The span leaves a narrow joint where the ledges of two neighbours meet in a glowing groove.
  // The lower back turns away from the raised camera. Its stones are flatter and their ledges wider,
  // so the embers stay in sight down to the tail.
  for (const [y, height, count, step, span, flare, slab] of [
    [.56, .128, 7, .56, .54, .0095, .0135], [.5, .128, 6, .56, .52, .0095, .0135],
    [.44, .128, 7, .56, .52, .0095, .0135], [.38, .128, 6, .56, .52, .0105, .012], [.32, .126, 5, .56, .52, .0125, .0105],
    [.262, .122, 4, .56, .52, .0155, .009], [.208, .112, 3, .56, .52, .0155, .009],
  ] as const) {
    for (let i = 0; i < count; i++) {
      const a = step * (i - (count - 1) / 2), end = i === 0 || i === count - 1;
      // The spine keeps its keeled pentagons. Beside it, outline, length, lean and thickness differ from stone to stone.
      const k = seed + 1, spine = a === 0;
      const cut: Cut = {
        ridge: spine ? .0095 : .006 + .002 * Math.sin(k * 1.7), hem: i === 0 ? -1 : i === count - 1 ? 1 : 0, flare,
        slab: slab + (spine ? .001 : .0014 * Math.sin(k * 2.9)), outline: spine ? pentagon : stones[(k * 3) % stones.length]!,
        turn: spine || end ? 0 : .07 * Math.sin(k * 4.1),
      };
      // Beside the face the hem is cut short from below. Long points there hang over the cheek like hair.
      const trim = !end ? 0 : y > .55 ? .012 : y > .43 && y < .45 ? .024 : 0;
      // The last course rides over the first plates of the tail.
      const grow = spine || end ? 0 : .009 * Math.sin(k * 5.3);
      scale(a, y + trim / 2, span, height - trim + grow, { ...cut, lift: y < .21 ? .003 : 0 });
    }
  }
  // One closed ring runs around the whole crown, so the brow and the mantle overlap without a break.
  // Eleven plates put a joint over the spine, in step with the courses below, and a plate over the forehead.
  for (let i = -5; i <= 5; i++) {
    const a = Math.PI + i * 2 * Math.PI / 11, side = Math.abs(i);
    if (side < 2) scale(a, .602, .62, .085, { ridge: i ? .006 : .01, lift: .002, gauge: .75, outline: i ? block : pentagon }, brow);
    // The pair above the ears is short, so it ends behind the bowl.
    else if (side === 2) scale(a, .609, .6, .084, { outline: block });
    else scale(a, .602, .62, side === 4 ? .122 : .104, { outline: i < 0 ? chipped : mirrored });
  }
  // The crown is laid from front to back like the rest of the armour, never around a centre. A pair on either side
  // points along the head, and two broad keels part between the ears and cover every joint from the brow to the nape.
  const plate = (x: number, z: number, tx: number, tz: number, width: number, height: number, cut: Cut): void =>
    shard(summit, new Vector3(x, .63, z), new Vector3(-tz, 0, tx), width, height, cut);
  for (const d of [-1, 1]) {
    plate(.043 * d, -.066, .24 * d, -.97, .08, .092, { ridge: .006, lift: .002, outline: d < 0 ? chipped : block });
    plate(.046 * d, .012, .3 * d, .95, .08, .086, { ridge: .006, lift: .003, outline: d < 0 ? block : mirrored });
  }
  plate(0, -.066, 0, -1, .078, .112, { ridge: .011, lift: .005 });
  plate(0, .012, 0, 1, .076, .124, { ridge: .012, lift: .006, stacked: true });

  // Staggered scales narrow from ear to ear down to one sharp point just above the eyes.
  const peak = (x: number, y: number, width: number, height: number, cut: Cut): void => {
    const [w, front] = breadth(cap, y);
    const z = SPINE + relief(Math.abs(x), y) + front * Math.sqrt(Math.max(0, 1 - (x / w) ** 2));
    shard(brow, new Vector3(x, y, z), new Vector3(-1, 0, 0), width, height, cut);
  };
  // One gauge keeps these small plates level. Rows are about .024 apart along the brow and twice as tall,
  // so each point rests on the middle of the row below, and the ring of the crown covers the last row.
  const gauge = .62;
  peak(0, .52, .05, .066, { ridge: .007, hem: 2, outline: spear, taper: .5, gauge });
  peak(0, .556, .052, .056, { lift: .002, gauge });
  for (const d of [-1, 1]) {
    // The outer edge of the V lies on fur. Across runs towards -x here, so its sign is reversed.
    const edge = { ridge: .005, hem: -d, outline: scallop, gauge };
    peak(.0255 * d, .538, .049, .054, { ...edge, turn: .22 * d, lift: .0015 });
    peak(.05 * d, .556, .046, .056, { ...edge, turn: .2 * d, lift: .002 });
    peak(.068 * d, .574, .038, .052, { ...edge, turn: .12 * d, lift: .0025 });
    peak(.025 * d, .575, .05, .06, { turn: .06 * d, lift: .0025, gauge });
  }

  // The teardrop runs on into a long, low tail, with a soft tip beyond the last plate.
  const joint: [number, number, number] = [0, .15, -.1];
  const root = new Vector3(0, .13, -.1), back = new Vector3(0, -.5, -.866), lift = new Vector3(0, .866, -.5);
  // The root starts inside the hips and flares out of them, so fur runs on above and below the tail.
  const tail = [
    [-.05, 0, 0], [-.035, .05, .03], [0, .064, .04], [.042, .064, .042], [.087, .053, .037],
    [.132, .04, .029], [.176, .027, .02], [.207, .016, .012], [.222, 0, 0],
  ] as const;
  s.limb(joint, 1, () => {
    branch(s, tail.map(([t, rx, rz]): Node => {
      const p = root.clone().addScaledVector(back, t);
      return [p.x, p.y, p.z, rx, rz];
    }), lift, ["#cf9468", 26.109375], 10);
  }, "wag");
  const girthAt = (t: number): [rx: number, rz: number] => {
    const i = Math.max(1, tail.findIndex(([at]) => at >= t)), [t0, x0, z0] = tail[i - 1]!, [t1, x1, z1] = tail[i]!;
    const k = Math.min(1, Math.max(0, (t - t0) / (t1 - t0)));
    return [Math.max(.002, x0 + k * (x1 - x0)), Math.max(.002, z0 + k * (z1 - z0))];
  };
  const along = (p: Vector3): number => p.clone().sub(root).dot(back);
  const sheath: Shell = {
    core: p => root.clone().addScaledVector(back, along(p)),
    level: p => {
      const [rx, rz] = girthAt(along(p));
      return Math.hypot(p.x / rx, p.clone().sub(root).dot(lift) / rz) - 1;
    },
  };
  const start = slate.count;
  for (const [t, turn, width, height] of [
    [.058, -.5, .062, .076], [.058, .5, .062, .076],
    [.088, 0, .06, .07], [.088, -1, .046, .066], [.088, 1, .046, .066],
    [.117, -.5, .044, .064], [.117, .5, .044, .064],
    [.145, 0, .044, .06], [.172, 0, .034, .05],
  ] as const) {
    const [rx, rz] = girthAt(t), u = Math.sin(turn), v = Math.cos(turn);
    const middle = root.clone().addScaledVector(back, t).addScaledVector(lift, rz * v);
    middle.x += rx * u;
    shard(sheath, middle, new Vector3(rx * v, 0, 0).addScaledVector(lift, -rz * u), width, height,
      { hem: t > .16 ? 2 : Math.abs(turn) > .7 || t > .1 ? Math.sign(turn) : 0, stacked: t > .16 });
  }
  slate.joints.push({ start, end: slate.count, joint, swing: 1, motion: "wag" });

  // Red carries elevation for the ember and bevel shader. Green and blue vary the slate by plate.
  const facets = s.skin(slate, ["#777b85", 26.03125]).getAttribute("pigment");
  for (let i = 0; i < elevation.length; i++) {
    facets.setXYZ(i, elevation[i]!, facets.getY(i) * tone[i]!, facets.getZ(i) * tone[i]!);
  }
}

// Two thin, blunt bars cross at a shallow angle between the paws. One passes in front of the other at the pin.
function tongs(s: Sculpt): void {
  const lay = (p: Vector3): void => { p.copy(held(p.y, p.x, p.z)); };
  for (const d of [-1, 1]) {
    s.loft([
      [-.168, 0, 0, d * .003, d * .019], [-.164, .0076, .0076, d * .003, d * .0185],
      [-.085, .0088, .0084, d * .0055, d * .0105], [0, .0088, .0082, d * .0078, 0],
      [.07, .0086, .0082, d * .005, -d * .0085], [.102, .0074, .0072, d * .003, -d * .012],
      [.106, 0, 0, d * .003, -d * .012],
    ], ["#5d3c33", 26.1875], 8, lay);
  }
  s.loft([[0, 0, 0], [.003, .0078, .0078], [.0175, .0072, .0072], [.0205, 0, 0]], ["#7d5647", 4], 6, p => {
    // Turn the pin to face forward through both bars.
    p.copy(held(p.x, p.z, p.y));
  });
}

export function anvil(s: Sculpt): void {
  const skin = body(s);
  for (const d of [-1, 1]) {
    eyes(s, d);
    ear(s, d);
    claws(s, d);
    arm(s, d);
    whiskers(s, skin, d);
  }
  armour(s);
  tongs(s);
}
