import * as THREE from "three";
import { type Sculpt, Surface } from "./turn-rig";

type Paint = string | [string, number];
type Point = [number, number, number];
type Bead = [x: number, y: number, z: number, radius: number];
type Dot = { x: number; y: number; z: number };
type Row = [height: number, halfWidth: number, halfDepth: number, forward?: number, right?: number];
type Step = [height: number, x: number, z: number, halfWidth: number, halfLength: number, toe: number];

const brass: [string, number] = ["#eeb260", 4];
// A warm cream that stays clear of grey in the lily finish. The velvet finish would turn its shadows pink.
const cord: [string, number] = ["#dedac9", 15.25];
const olive = "#90a275";
const bell = (x: number, width: number): number => Math.exp(-((x / width) ** 2));

// Closed cross sections with an optional tonal wash. A zero-width row is a shared tip.
function mould(s: Sculpt, profile: readonly Row[], paint: Paint, sides: number,
  shape?: (p: Dot, u: number, v: number, row: number) => void, side = 1,
  shade?: (x: number, y: number, z: number) => number): THREE.BufferGeometry {
  const mesh = new Surface();
  let previous: number[] = [];
  for (const [row, [y, rx, rz, z = 0, x = 0]] of profile.entries()) {
    const tip = rx === 0;
    const ring = Array.from({ length: tip ? 1 : sides }, (_, j) => {
      const a = j * 2 * Math.PI / sides;
      const u = tip ? 0 : Math.sin(a), v = tip ? 0 : Math.cos(a);
      const p = { x: x + rx * u, y, z: z + rz * v };
      shape?.(p, u, v, row);
      return mesh.point(side * p.x, p.y, p.z);
    });
    if (row) mesh.join(previous, ring);
    previous = ring;
  }
  if (side < 0) mesh.indices.reverse();
  const skin = s.skin(mesh, paint);
  if (!shade) return skin;
  const at = skin.getAttribute("position"), ink = skin.getAttribute("pigment");
  for (let i = 0; i < at.count; i++) {
    const k = shade(at.getX(i), at.getY(i), at.getZ(i));
    ink.setXYZ(i, ink.getX(i) * k, ink.getY(i) * k, ink.getZ(i) * k);
  }
  return skin;
}

// A swelling limb or twig along a curve. Radii are splined too, so joints have no conical breaks.
// Knots swell whole rings. Ridges run along the branch and turn slowly around it.
function bough(s: Sculpt, points: readonly Bead[], paint: Paint, sides: number, steps: number, knot = 0, ridge = 0): void {
  const path = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const { normals, binormals } = path.computeFrenetFrames(steps, false);
  const mesh = new Surface(), last = points.length - 1;
  let previous: number[] = [];
  for (let row = 0; row <= steps; row++) {
    const at = path.getPointAt(row / steps);
    const t = row === steps ? last : path.getUtoTmapping(row / steps, 0) * last;
    const i = Math.min(Math.floor(t), last - 1), f = t - i;
    const b = points[i]![3], c = points[i + 1]![3];
    const a = points[i - 1]?.[3] ?? b, d = points[i + 2]?.[3] ?? c;
    const swell = .5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f ** 3);
    const r = row === 0 ? b : row === steps ? c : Math.max(.0004, swell) * (1 + knot * Math.sin(row * 2.4));
    const n = normals[row]!, m = binormals[row]!;
    const ring = Array.from({ length: r === 0 ? 1 : sides }, (_, j) => {
      const angle = j * 2 * Math.PI / sides, q = r * (1 + ridge * Math.cos(3 * angle + .8 * row));
      const u = q * Math.sin(angle), v = -q * Math.cos(angle);
      return mesh.point(at.x + u * n.x + v * m.x, at.y + u * n.y + v * m.y, at.z + u * n.z + v * m.z);
    });
    if (row) mesh.join(previous, ring);
    previous = ring;
  }
  s.skin(mesh, paint);
}

// A thin cupped blade, used for young leaves and for the trailing edges of fins.
function leaflet(s: Sculpt, base: Point, reach: Point, width: number, paint: Paint, sides = 8, arch = 0): void {
  const length = Math.hypot(...reach);
  const tx = reach[0] / length, ty = reach[1] / length, tz = reach[2] / length;
  const flat = Math.hypot(tx, ty), ax = ty / flat, ay = -tx / flat;
  mould(s, [[0, 0, 0], [.25, .75, .22], [.55, 1, .24], [.82, .55, .16], [1, 0, 0]], paint, sides, p => {
    const h = p.y, w = width * p.x, lift = width * (p.z + .3 * p.x * p.x) + arch * Math.sin(Math.PI * h);
    p.x = base[0] + reach[0] * h + ax * w + ay * tz * lift;
    p.y = base[1] + reach[1] * h + ay * w - ax * tz * lift;
    p.z = base[2] + reach[2] * h + (ax * ty - ay * tx) * lift;
  });
}

// A small five-pointed charm with a raised centre, turned to follow the body beneath it.
function charm(s: Sculpt, at: Point, size: number, yaw: number, paint: Paint, lean = 0): THREE.BufferGeometry {
  const mesh = new Surface(), nx = Math.sin(yaw), nz = Math.cos(yaw), c = Math.cos(lean), k = Math.sin(lean);
  // Right, up and outwards in the plane of the star. A positive lean tips its face to the sky.
  const place = (u: number, v: number, out: number): number => {
    const flat = out * c - v * k;
    return mesh.point(at[0] + u * nz + flat * nx, at[1] + v * c + out * k, at[2] - u * nx + flat * nz);
  };
  const back = [place(0, 0, -.3 * size)];
  const ring = Array.from({ length: 10 }, (_, j) => {
    const a = j * Math.PI / 5, r = size * (j % 2 ? 1 : .53);
    return place(r * Math.sin(a), -r * Math.cos(a), 0);
  });
  mesh.join(back, ring);
  mesh.join(ring, [place(0, 0, .43 * size)]);
  return s.skin(mesh, paint);
}

// Both legs open from one inseam. Shared vertices keep the haunches part of the body.
function legs(skin: Surface, rows: readonly Step[], fork: number, hip: Point, joint: [number, number]): number[] {
  const waist: number[] = [];
  const seam = Array.from({ length: 7 }, (_, j) => skin.point(0,
    fork + (hip[1] - .003 - fork) * ((j - 3) / 3) ** 2, hip[2] * .247 * (j - 3)));
  for (const d of [1, -1]) {
    const start = skin.count, sole = rows[0]!;
    let previous = [skin.point(d * (sole[1] + .004), 0, sole[2])];
    for (const [y, x, z, rx, rz, toe] of rows) {
      const ring = Array.from({ length: 24 }, (_, j) => {
        const a = (j - 3) * Math.PI / 12;
        const u = Math.sin(a), v = d * Math.cos(a);
        const crease = v > .8 && v < .91 ? .02 * toe : 0;
        return skin.point(d * (x + u * rx + .151 * v * rz), y - (y === 0 ? 0 : .252 * crease),
          z + v * rz - .006 * toe * u - crease);
      });
      skin.join(previous, ring);
      previous = ring;
    }
    const bridge = d > 0 ? [...seam].reverse() : seam;
    const thigh = [bridge[0]!];
    for (let j = 1; j < 18; j++) {
      const a = j * Math.PI / 18, c = Math.cos(a);
      thigh.push(skin.point(d * hip[0] * Math.sin(a), hip[1] + .006 * Math.sin(a), d * hip[2] * c * (1 - .19 * c ** 4)));
    }
    waist.push(...thigh);
    thigh.push(...bridge.slice(1).reverse());
    skin.join(previous, thigh);
    skin.joints.push({ start, end: skin.count, joint: [d * joint[0], joint[1], 0], swing: d });
  }
  return waist;
}

function trunk(skin: Surface, waist: number[], rows: readonly Row[],
  shape?: (p: Dot, u: number, v: number, row: number) => void): void {
  let previous = waist;
  for (const [row, [y, rx, rz, z = 0]] of rows.entries()) {
    const ring = Array.from({ length: rx === 0 ? 1 : 36 }, (_, j) => {
      const a = j * Math.PI / 18, u = rx === 0 ? 0 : Math.sin(a), v = rx === 0 ? 0 : Math.cos(a);
      const p = { x: rx * u, y, z: z + rz * v };
      shape?.(p, u, v, row);
      return skin.point(p.x, p.y, p.z);
    });
    skin.join(previous, ring);
    previous = ring;
  }
}

// Depth of the front of a trunk, for ornaments that rest on it.
function chest(rows: readonly Row[], x: number, y: number): number {
  let i = 0;
  while (i < rows.length - 2 && rows[i + 1]![0] < y) i++;
  const a = rows[i]!, b = rows[i + 1]!;
  const t = Math.max(0, Math.min(1, (y - a[0]) / (b[0] - a[0])));
  const mix = (k: 1 | 2 | 3): number => (a[k] ?? 0) + ((b[k] ?? 0) - (a[k] ?? 0)) * t;
  return mix(3) + mix(2) * Math.sqrt(Math.max(0, 1 - (x / mix(1)) ** 2));
}

export function garland(s: Sculpt): void {
  type Spot = { at: Point; yaw: number; lean: number };
  type Pair = readonly [number, number];
  const moss: Paint = ["#76882f", 14.125], bare: Paint = ["#d4a27c", 14.375];
  const { smoothstep, lerp } = THREE.MathUtils;

  // The head is modelled level, then lifted by 6.9° about the nape so the smile clears the chin in the village camera.
  const chin = { cos: Math.cos(.12), sin: Math.sin(.12) };
  const nod = (x: number, y: number, z: number): Point => [
    x, .345 + chin.cos * (y - .345) + chin.sin * (z + .03), -.03 + chin.cos * (z + .03) - chin.sin * (y - .345),
  ];
  const nodSpot = ({ at, yaw, lean }: Spot): Spot => {
    const flat = Math.cos(lean), y = Math.sin(lean), z = flat * Math.cos(yaw);
    return {
      at: nod(...at), yaw: Math.atan2(flat * Math.sin(yaw), chin.cos * z - chin.sin * y),
      lean: Math.asin(chin.cos * y + chin.sin * z),
    };
  };

  // Narrow ankles open into full thighs. The weight of the body sits low, just above the inseam.
  const skin = new Surface();
  const waist = legs(skin, [
    [0, .056, .014, .024, .036, .2], [.007, .057, .016, .027, .04, .3],
    [.016, .057, .013, .025, .036, .2], [.027, .057, .002, .024, .028, 0],
    [.044, .058, -.004, .031, .034, 0], [.064, .057, -.006, .04, .046, 0], [.084, .054, -.005, .047, .058, 0],
  ], .088, [.105, .122, .09], [.056, .132]);
  const torso: Row[] = [
    [.142, .1105, .099, .004], [.166, .111, .102, .007], [.192, .1055, .099, .009],
    // The upper back is full, so the ladder has something to rest against.
    [.207, .1013, .0967, .0068], [.222, .0965, .0935, .004], [.238, .091, .0885, .002],
    [.254, .085, .083, 0], [.284, .0725, .0735, -.001],
    [.314, .0565, .0585, .006], [.343, 0, 0, .018],
  ];
  const paunch = (y: number): number => .008 * bell(y - .158, .045);
  trunk(skin, waist, torso, (p, _, v) => { p.z += paunch(p.y) * Math.max(0, v) ** 2; });
  skin.relax(.046, 1);
  s.skin(skin, moss);

  // A round, slightly pear-shaped skull. The cheeks are fullest below the eyes and the chin closes in one soft curve.
  const skull: Row[] = [
    [.309, 0, 0, .022], [.3125, .041, .036, .022], [.3195, .073, .066, .022], [.329, .0985, .0885, .0215],
    [.34, .1185, .106, .0205], [.352, .1325, .118, .0195], [.364, .141, .1255, .0183], [.376, .1458, .1298, .0173],
    [.388, .1475, .1315, .0163], [.4, .1472, .1315, .0154], [.412, .1452, .1305, .0145], [.425, .1418, .1288, .0135],
    [.439, .1368, .126, .0125], [.454, .1302, .122, .011], [.47, .1215, .116, .009], [.487, .1095, .106, .0073],
    [.504, .0935, .0915, .0056], [.519, .0745, .0735, .0045], [.531, .0525, .052, .0036], [.539, .0285, .0285, .003],
    [.542, 0, 0, .003],
  ];
  // The lens moves with the head but keeps the pitch of the blink in turn-rig, so a closing lid never leaves its socket.
  const eye = nod(.064, .426, .1225), lens: Point = [.033, .032, .0115], slant = -.15;
  // A plump muzzle stands clear of the cheeks. A faint swell above each lens carries the brow.
  const relief = (u: number, v: number, y: number): number => .024 * bell(y - .377, .029) * v ** 10
    + .006 * bell(Math.abs(u) - .64, .2) * bell(y - .362, .03) + .003 * bell(Math.abs(u) - .5, .2) * bell(y - .474, .014);
  mould(s, skull, ["#7f9037", 14.25], 36, (p, u, v, row) => {
    const [across, front] = facing(p, u, v, skull[row]!, .35);
    if (front > 0) p.z += relief(across, front, p.y);
    [p.x, p.y, p.z] = nod(p.x, p.y, p.z);
    if (front > 0) socket(p, eye, lens, slant);
  });
  // A point on the level face, for the brows and the corners of the mouth, carried along by the lift.
  const onFace = (x: number, y: number, out: number): Point => {
    let i = 0;
    while (i < skull.length - 2 && skull[i + 1]![0] < y) i++;
    const a = skull[i]!, b = skull[i + 1]!, u = x / lerp(a[1], b[1], (y - a[0]) / (b[0] - a[0]));
    return nod(x, y, chest(skull, x, y) + relief(u, Math.sqrt(Math.max(0, 1 - u * u)), y) + out);
  };
  // A small nose, broad above and narrow below, set most of its depth into the muzzle.
  mould(s, [
    [.3805, 0, 0, .1645], [.3845, .0065, .0075, .165], [.391, .0125, .0098, .165],
    [.3965, .0138, .009, .163], [.4005, .009, .006, .16], [.402, 0, 0, .158],
  ], "#e98383", 14, p => { [p.x, p.y, p.z] = nod(p.x, p.y, p.z); });

  // Seats for cord, stars and leather on a front or back surface, lifted along its normal.
  const lay = (depth: (x: number, y: number) => number, out: number) => (x: number, y: number, lift: number): Spot => {
    const h = .006;
    const zx = (depth(x + h, y) - depth(x - h, y)) / (2 * h), zy = (depth(x, y + h) - depth(x, y - h)) / (2 * h);
    const n = out * Math.hypot(zx, zy, 1);
    return {
      at: [x - lift * zx / n, y - lift * zy / n, depth(x, y) + lift / n],
      yaw: Math.atan2(-zx / n, 1 / n), lean: Math.asin(-zy / n),
    };
  };
  const flip = (rows: readonly Row[]): Row[] => rows.map(([y, wide, deep, z = 0]): Row => [y, wide, -deep, z]);
  const hind = flip(torso), occiput = flip(skull);
  const belly = lay((x, y) => chest(torso, x, y) + paunch(y) * (1 - (x / .11) ** 2), 1);
  const spine = lay((x, y) => chest(hind, x, y), -1), scalp = lay((x, y) => chest(occiput, x, y), -1);
  const nape = (x: number, y: number, out: number): Spot => nodSpot(scalp(x, y, out));
  // Self-lit stars keep their yellow in shade. Deeper valleys and a pale centre preserve the relief.
  const pin = ({ at, yaw, lean }: Spot, size: number): void => {
    const ink = charm(s, at, size, yaw, ["#ffd968", 3], lean).getAttribute("pigment");
    // Vertex 0 is the back, 1 to 10 alternate valley and point, and the last is the raised centre.
    for (let i = 0; i < ink.count; i++) {
      const tone = new THREE.Color(i === ink.count - 1 ? "#fff3b8" : i === 0 || i % 2 ? "#eeb544" : "#ffd968");
      ink.setXYZ(i, tone.r, tone.g, tone.b);
    }
  };

  // Long sleeves hang from low shoulders and are fullest just above the wrist.
  const arm: Row[] = [
    [.15, 0, 0, .03, .126], [.156, .017, .018, .03, .126], [.17, .0255, .027, .027, .1265],
    [.192, .03, .032, .021, .126], [.217, .0305, .0335, .014, .121], [.243, .029, .0325, .008, .112],
    [.267, .027, .03, .005, .1], [.288, .023, .026, .004, .085], [.305, 0, 0, .004, .064],
  ];
  // Angles run from the front of the sleeve, round its outer side, to the back.
  const sleeve = (d: number, y: number, angle: number, lift: number): Spot => {
    let i = 0;
    while (i < arm.length - 2 && arm[i + 1]![0] < y) i++;
    const a = arm[i]!, b = arm[i + 1]!, t = (y - a[0]) / (b[0] - a[0]);
    const mix = (k: 1 | 2 | 3 | 4): number => lerp(a[k] ?? 0, b[k] ?? 0, t);
    return {
      at: [d * (mix(4) + (mix(1) + lift) * Math.sin(angle)), y, mix(3) + (mix(2) + lift) * Math.cos(angle)],
      yaw: d * angle, lean: .18,
    };
  };

  // The ladder clears the lifted skull and leans, with its foot further out behind the heels.
  const tilt = (y: number): number => -.114 + .075 * (y - .359);

  // The ear is one thin leaf, cut into rings from the middle of its back, round the rim and into the hollow.
  // Each ring holds its height, its radius, and its share of four gestures: the inner edge that rolls over the
  // hollow, the leaf tip, the heel that settles on the crown, and the thick root that runs into the skull.
  type Cut = [out: number, reach: number, roll: number, tip: number, heel: number, root: number];
  const hem: Cut = [.006, .935, 1, .12, .35, 0];
  const outside: Cut[] = [
    [-.041, 0, 0, 0, 0, 0], [-.0396, .22, 0, 0, 0, .15], [-.0346, .42, 0, 0, 0, .45], [-.0265, .6, 0, 0, .15, .8],
    [-.0168, .75, 0, .2, .4, .95], [-.0069, .87, 0, .55, .7, 1], [.0012, .955, .05, .9, .9, .8],
    [.006, 1, .25, 1, 1, .1], [.0092, .99, .6, .8, .8, 0], [.0088, .958, .9, .4, .55, 0], hem,
  ];
  const inside: Cut[] = [
    hem, [-.0015, .86, .85, 0, .15, 0], [-.0105, .72, .5, 0, 0, 0], [-.0188, .5, .2, 0, 0, 0],
    [-.0238, .26, .05, 0, 0, 0], [-.0255, 0, 0, 0, 0, 0],
  ];
  // The direction (u, v) runs across the leaf and along its midrib, towards the tip.
  const leaf = (u: number, v: number, [out, reach, roll, tip, heel, root]: Cut): Point => {
    const x = reach * u, y = reach * v, low = Math.max(0, -y) ** 2;
    const turn = .05 * roll * Math.max(0, -.3 * v - .95 * u) ** 2;
    const spur = tip * Math.max(0, 1 - Math.atan2(Math.abs(u), v) / .55) ** 1.9;
    const a = (u < 0 ? .13 : .122) * x * (1 - .04 * Math.max(0, y) ** 2 - .1 * low) + turn;
    const b = .112 * y * (1 - .2 * low) + .034 * spur - .016 * heel * Math.max(0, -.57 * u - .82 * v) ** 6;
    // The inner edge comes forward, the outer edge and the tip fall back. Both faces share this bend, so the leaf stays thin.
    const c = out + .15 * turn + .014 * Math.max(0, -x) ** 2 - .01 * Math.max(0, x) ** 2 - .012 * Math.max(0, y) ** 3
      - .02 * spur - .028 * root * Math.max(0, -.3 * u - .954 * v) ** 4;
    // Axes across the leaf, along its midrib and out of the hollow. The hollow stays just outside the skull.
    return nod(.152 + .7275 * a + .4913 * b + .479 * c, .553 - .609 * a + .784 * b + .12 * c,
      -.014 - .3165 * a - .3791 * b + .87 * c);
  };
  // A seat on the green back at any place of the leaf, lifted along the true normal of its curve.
  const onLeaf = (d: number, u: number, v: number, out: number): Spot => {
    const at = (p: number, q: number): THREE.Vector3 => {
      const r = Math.max(1e-6, Math.hypot(p, q));
      let i = 0;
      while (i < 6 && outside[i + 1]![1] < r) i++;
      const a = outside[i]!, b = outside[i + 1]!, t = (r - a[1]) / (b[1] - a[1]);
      return new THREE.Vector3(...leaf(p / r, q / r, a.map((k, n) => lerp(k, b[n]!, t)) as Cut));
    };
    const h = .01, p = at(u, v), along = at(u, v + h).sub(at(u, v - h)), across = at(u + h, v).sub(at(u - h, v));
    const n = along.cross(across).normalize();
    p.addScaledVector(n, out);
    return { at: [d * p.x, p.y, p.z], yaw: Math.atan2(d * n.x, n.z), lean: Math.asin(n.y) };
  };
  const petals = 40;

  for (const d of [-1, 1]) {
    // Columns gather at the leaf tip, where the outline turns fastest. The first column is the tip itself.
    const bearing = (j: number): number => {
      const t = j * 2 * Math.PI / petals;
      return t - .35 * Math.sin(t);
    };
    const shell = (cuts: readonly Cut[], paint: Paint): THREE.BufferGeometry => {
      const mesh = new Surface();
      let previous: number[] = [];
      for (const [row, cut] of cuts.entries()) {
        const ring = Array.from({ length: cut[1] === 0 ? 1 : petals }, (_, j) => {
          const [x, y, z] = leaf(-Math.sin(bearing(j)), Math.cos(bearing(j)), cut);
          return mesh.point(d * x, y, z);
        });
        if (row) mesh.join(previous, ring);
        previous = ring;
      }
      if (d < 0) mesh.indices.reverse();
      return s.skin(mesh, paint);
    };
    // Finish 14.125 is plain moss up here. The veins and stars are modelled, so the painted leaf of finish 14 is not used.
    shell(outside, ["#748d33", 14.125]);
    // The hollow deepens towards its middle and under the rolled inner edge.
    const blush = shell(inside, ["#f5a77c", 14.375]).getAttribute("pigment");
    for (let i = 0; i < blush.count; i++) {
      const row = Math.floor(i / petals);
      const k = [1, .97, .88, .8, .75, .73][row]! * (row > 0 && row < 5 ? 1 - .12 * Math.max(0, Math.sin(bearing(i % petals))) : 1);
      blush.setXYZ(i, blush.getX(i) * k, blush.getY(i) * k, blush.getZ(i) * k);
    }

    // Raised veins with buried edges: one midrib from the root to the tip, and five curved pairs that thin towards the rim.
    const ribs = new Surface();
    const rib = (path: readonly Pair[], broad: number, high: number): void => {
      let previous: number[] = [];
      for (const [i, [u, v]] of path.entries()) {
        const a = path[Math.max(0, i - 1)]!, b = path[Math.min(path.length - 1, i + 1)]!;
        const tu = b[0] - a[0], tv = b[1] - a[1], fade = 1 - i / (path.length - 1);
        const w = broad * (.35 + .65 * fade) / Math.hypot(tu, tv);
        const row = [
          onLeaf(d, u + w * tv, v - w * tu, -.0012), onLeaf(d, u, v, high * (.25 + .75 * fade)),
          onLeaf(d, u - w * tv, v + w * tu, -.0012),
        ].map(({ at }) => ribs.point(...at));
        if (i) ribs.join(previous, row, false);
        previous = row;
      }
    };
    rib([-.6, -.42, -.22, -.02, .18, .38, .58, .78, .96].map((v): Pair => [0, v]), .036, .0034);
    for (const side of [-1, 1]) {
      for (const [from, u, v] of [
        [-.52, .85, -.02], [-.28, .81, .3], [-.02, .69, .53], [.24, .5, .71], [.49, .28, .83],
      ] as const) {
        rib([0, 1 / 3, 2 / 3, 1].map((t): Pair => [
          side * u * (1.2 * t * (1 - t) + t * t), from + (v - from) * (.6 * t * (1 - t) + t * t),
        ]), .026, .0026);
      }
    }
    if (d < 0) ribs.indices.reverse();
    s.skin(ribs, ["#94a84a", 14.125]);

    // The two ears carry different constellations, as in the painting.
    const [stars, links]: [Pair[], Pair[]] = d > 0
      ? [[[-.41, .16], [-.48, -.29], [.18, .36], [.5, .07], [.05, -.28], [.62, -.15]], [[0, 1], [3, 4]]]
      : [[[-.58, -.1], [.15, .19], [.39, .38], [.05, -.28], [.69, -.05], [.58, -.44]], [[1, 2], [2, 3], [4, 5]]];
    for (const [i, j] of links) {
      const [au, av] = stars[i]!, [bu, bv] = stars[j]!;
      bough(s, [0, 1 / 3, 2 / 3, 1].map((t): Bead =>
        [...onLeaf(d, lerp(au, bu, t), lerp(av, bv, t), .003).at, .0013]), ["#dcb665", 3], 3, 3);
    }
    for (const [u, v] of stars) pin(onLeaf(d, u, v, .0042), .0095);

    // A chestnut iris. Finish 25.03125 shades like honey and belongs to this figure alone.
    // It is narrower and set towards the nose, which leaves a clear crescent of ivory at the outer corner.
    openEye(s, d, eye, lens, slant, 20, 25.03125, .0036, "#2a1f14", .8, .13);
    // The inner ends sit higher, because the curve of the forehead lowers them in the village camera.
    const line = (x: number, y: number, out: number, r: number): Bead => {
      const at = onFace(x, y, out);
      return [d * at[0], at[1], at[2], r];
    };
    bough(s, [line(.049, .4905, .0005, 0), line(.073, .4935, .001, .0044), line(.097, .4745, 0, 0)], "#5a6a2c", 5, 7);
    // The mouth painted by finish 14.25 is almost level and ends at .024. A fine crease takes over inside its end
    // and lifts the corner into a faint smile.
    bough(s, [line(.016, .3708, -.001, 0), line(.0255, .3735, .0004, .0024), line(.0345, .3795, -.0018, 0)],
      "#5a2722", 4, 4);

    mould(s, arm, moss, 14, undefined, d);
    mould(s, [[.141, 0, 0, .034, .126], [.145, .0105, .0115, .034, .126], [.154, .0145, .015, .032, .126], [.166, .012, .013, .03, .126]],
      bare, 12, undefined, d);
    const digits = [-1.5, -.5, .5, 1.5];
    // Short, blunt fingers lie side by side. The outer two are shorter, and each closes in a round pad.
    for (const i of digits) {
      bough(s, [[d * (.126 + .0056 * i), .15, .0375, .005], [d * (.126 + .0068 * i), .1405, .0415, .0054],
        [d * (.1258 + .0072 * i), .1315 + .0011 * i * i, .0425, .0046],
        [d * (.1258 + .0072 * i), .1255 + .0013 * i * i, .0415, 0]], bare, 6, 4);
    }
    // Toes share the hip of their leg, so they stay with the foot through a stride.
    s.limb([d * .056, .132, 0], d, () => {
      for (const i of digits) {
        const x = d * (.062 + .0095 * i), back = .0025 * i * i;
        bough(s, [[x, .0095, .04 - back, .0058], [x, .0085, .054 - back, .0064],
          [x, .0075, .0635 - back, .0048], [x, .0065, .067 - back, 0]], bare, 5, 4);
      }
    });

    // Long, narrow rails with eased corners.
    const rail = (p: Dot, u: number, v: number): void => {
      const k = Math.max(Math.abs(u), Math.abs(v), .5) ** -.6;
      p.x = .044 + p.x * k + .0012 * Math.sin(p.y * 21);
      p.z = tilt(p.y) + p.z * k;
    };
    mould(s, [
      [.042, 0, 0], [.045, .0062, .0075], [.051, .0078, .0094], [.2, .0072, .0088],
      [.351, .0076, .009], [.356, .006, .0072], [.359, 0, 0],
    ], "#8f5429", 8, rail, d);
    // Leather bindings hold both ends of each strap to its rail.
    for (const y of [.188, .305]) {
      mould(s, [[y - .009, .0068, .0082], [y, .0108, .0124], [y + .009, .0068, .0082]], "#74452a", 8, rail, d);
    }
    // Each strap is a whole loop: over the shoulder, down the chest, under the sleeve and back to the rail.
    const strap = ([[.066, .276], [.071, .25], [.083, .226]] as const).map(([x, y]): Bead => {
      const { at } = belly(x, y, .001);
      return [d * at[0], at[1], at[2], .0055];
    });
    bough(s, [[.044 * d, .305, tilt(.305), .006], [.058 * d, .314, -.066, .006], [.067 * d, .315, -.012, .006],
      [.068 * d, .302, .026, .0058], ...strap, [.1 * d, .207, .02, .0055], [.094 * d, .198, -.045, .0055],
      [.044 * d, .188, tilt(.188), .0055]], "#74452a", 4, 18);
  }
  // Rung ends pass through the rails and show as small pegs.
  for (let i = 0; i < 7; i++) {
    const y = .07 + i * .0433;
    s.taper([0, y, tilt(y)], .0054, .0054, .108, 1, "#a5652f", [0, 0, 1.571], 6);
  }

  // One cord dips from shoulder to shoulder. The other leaves its middle and circles both sleeves and the back.
  const twine: Paint = ["#dcb665", 3];
  const string = (path: readonly Point[], steps: number): void =>
    bough(s, path.map((at): Bead => [...at, .0024]), twine, 3, steps);
  // Ride over the leather towards the sides of the chest.
  const drape = (x: number, y: number, lift = .004): Spot =>
    belly(x, y, lift + .004 * smoothstep(Math.abs(x), .045, .062));
  string([
    [.068, .313, .004], sleeve(1, .29, -.2, .004).at, drape(.048, .27).at, drape(.022, .255).at, drape(0, .25).at,
    drape(-.03, .259).at, drape(-.056, .281).at, sleeve(-1, .291, -.2, .004).at, [-.068, .313, .004],
  ], 20);
  string([
    drape(.002, .249).at, drape(.022, .232).at, drape(.043, .221).at, drape(.07, .222).at,
    sleeve(1, .231, -.35, .0045).at, sleeve(1, .24, .35, .0045).at, sleeve(1, .256, 1.2, .0045).at,
    sleeve(1, .262, 2, .0045).at, sleeve(1, .256, 2.9, .0045).at,
    spine(.06, .243, .004).at, spine(0, .232, .004).at, spine(-.06, .245, .004).at,
    sleeve(-1, .257, 2.9, .0045).at, sleeve(-1, .263, 2, .0045).at, sleeve(-1, .258, 1.2, .0045).at,
    sleeve(-1, .248, .3, .0045).at, sleeve(-1, .2555, -.5, .0045).at, drape(-.062, .262).at,
    drape(-.034, .2575).at, drape(0, .25).at,
  ], 42);
  string([drape(0, .248).at, drape(-.002, .228).at, drape(-.003, .212).at], 2);

  // Stars follow the uneven rhythm of the painting. The largest two mark the middle of the chest.
  pin(drape(0, .25, .009), .017);
  pin(drape(-.003, .204, .008), .0165);
  pin(drape(.048, .27, .008), .014);
  pin(drape(-.03, .259, .008), .014);
  pin(drape(-.056, .281, .008), .013);
  pin(drape(.043, .221, .008), .0135);
  pin(sleeve(1, .236, 0, .009), .014);
  pin(sleeve(-1, .248, .25, .009), .014);
  pin(sleeve(-1, .2555, -.5, .009), .013);
  for (const d of [-1, 1]) {
    pin(sleeve(d, .29, -.2, .009), .0135);
    pin(sleeve(d, .257, 1.15, .009), .0135);
    pin(sleeve(d, .262, 2.3, .009), .013);
    pin(spine(.062 * d, .244, .009), .0135);
  }

  // Two small constellations rest on the back of the head, each line bent over the curve of the skull.
  const sky = [[.097, .427], [.057, .421], [.098, .383], [-.01, .471], [-.044, .51]] as const;
  for (const [x, y] of sky) pin(nape(x, y, .0025), .0085);
  for (const [i, j] of [[0, 1], [1, 2], [2, 0], [3, 4]] as const) {
    const [ax, ay] = sky[i], [bx, by] = sky[j];
    bough(s, [0, .5, 1].map((t): Bead => [...nape(lerp(ax, bx, t), lerp(ay, by, t), .001).at, .0013]), twine, 3, 2);
  }

  // One tall leaf, a lower one to its side and a small bud.
  // The stem is rooted in the lifted crown, but still grows straight up.
  const shoot: Paint = ["#93ab46", 0], [rootX, rootY, rootZ] = nod(.006, .53, .004);
  const sprout = (x: number, y: number, z: number): Point => [rootX + x, rootY + y, rootZ + z];
  bough(s, [[...sprout(0, 0, 0), .0052], [...sprout(.002, .026, .004), .004], [...sprout(.003, .048, .005), .0028]], shoot, 5, 4);
  leaflet(s, sprout(.003, .042, .005), [.002, .068, -.006], .0125, shoot, 10, .005);
  leaflet(s, sprout(.001, .032, .004), [-.042, .04, .006], .0125, shoot, 10, .005);
  leaflet(s, sprout(.002, .018, .003), [.027, .02, .006], .0085, shoot, 10, .003);

  // The tail swells out of the rump, leaves between two rungs, sinks behind the heels and rises in a thin hook
  // on the left of the portrait.
  s.limb([0, .137, -.07], 1, () => {
    bough(s, [[0, .139, -.07, .0175], [0, .136, -.108, .0142], [0, .131, -.155, .0124], [-.022, .085, -.192, .011],
      [-.08, .042, -.185, .0098], [-.15, .036, -.15, .0083], [-.205, .075, -.112, .0064], [-.224, .13, -.088, .0044],
      [-.212, .178, -.075, 0]], "#d8b680", 8, 22);
  }, "wag");
}

// Blend two pigments across a skin without changing its finish.
function dye(skin: THREE.BufferGeometry, from: string, to: string, weight: (i: number) => number): void {
  const a = new THREE.Color(from), b = new THREE.Color(to), mix = new THREE.Color();
  const ink = skin.getAttribute("pigment");
  for (let i = 0; i < ink.count; i++) {
    mix.lerpColors(a, b, weight(i));
    ink.setXYZ(i, mix.r, mix.g, mix.b);
  }
}

// A place on a finished skin and the normal there.
type Seat = [at: THREE.Vector3, normal: THREE.Vector3];

// The vertex of a skin nearest to a point, so an inlay rests on the surface as it was finally shaped.
function perch(skin: THREE.BufferGeometry, x: number, y: number, z: number): Seat {
  const at = skin.getAttribute("position"), near = new THREE.Vector3(x, y, z), p = new THREE.Vector3();
  let best = 0, least = Infinity;
  for (let i = 0; i < at.count; i++) {
    const far = p.fromBufferAttribute(at, i).distanceToSquared(near);
    if (far < least) { least = far; best = i; }
  }
  return [new THREE.Vector3().fromBufferAttribute(at, best),
    new THREE.Vector3().fromBufferAttribute(skin.getAttribute("normal"), best)];
}

// A star sewn flat to a surface. Its back is never seen, so only the raised face is built.
function spangle(s: Sculpt, [at, normal]: Seat, size: number, paint: Paint, points = 5): void {
  const mesh = new Surface(), right = new THREE.Vector3(normal.z, 0, -normal.x).normalize();
  const up = normal.clone().cross(right);
  const place = (u: number, v: number, out: number): number => {
    const p = at.clone().addScaledVector(right, u).addScaledVector(up, v).addScaledVector(normal, out);
    return mesh.point(p.x, p.y, p.z);
  };
  // One point always stands upright.
  const ring = Array.from({ length: 2 * points }, (_, j) => {
    const a = j * Math.PI / points, r = size * ((j + points) % 2 ? .43 : 1);
    return place(r * Math.sin(a), -r * Math.cos(a), .0012);
  });
  mesh.join(ring, [place(0, 0, .0012 + .22 * size)]);
  s.skin(mesh, paint);
}

// A wing-shaped mantle. Its ribs radiate from under the skull: the front edge sweeps over the upper arm
// to a broad, rounded side tip, and the back falls in two low lobes that part around the root of the tail.
function archiveCloak(s: Sculpt): void {
  // Ribs from the front edge to the spine, each from collar to hem. The second and third carry the round of the tip.
  const ribs: Point[][] = [
    [[.034, .402, .078], [.068, .346, .092], [.106, .296, .1], [.15, .254, .082], [.194, .22, .046], [.234, .1965, .012]],
    [[.045, .409, .06], [.086, .351, .066], [.134, .299, .066], [.182, .249, .038], [.226, .202, -.002], [.26, .17, -.036]],
    [[.054, .4145, .034], [.098, .3505, .028], [.142, .2945, .016], [.184, .24, -.008], [.224, .183, -.042], [.254, .134, -.078]],
    [[.056, .417, .004], [.099, .3485, -.014], [.136, .285, -.038], [.164, .222, -.066], [.186, .16, -.09], [.206, .108, -.11]],
    [[.046, .418, -.02], [.084, .3455, -.054], [.116, .2755, -.087], [.14, .2, -.113], [.156, .126, -.129], [.16, .062, -.138]],
    [[.026, .42, -.042], [.048, .345, -.083], [.068, .273, -.119], [.084, .198, -.142], [.096, .126, -.155], [.104, .066, -.16]],
    [[0, .42, -.05], [0, .345, -.094], [0, .279, -.13], [0, .226, -.149], [0, .19, -.159], [0, .167, -.165]],
  ];
  // Four columns to a rib, so every rib is itself a column.
  const spacing = 4, columns = 2 * spacing * (ribs.length - 1) + 1, hem = 9;
  const spline = (points: THREE.Vector3[]): THREE.CatmullRomCurve3 =>
    new THREE.CatmullRomCurve3(points, false, "catmullrom", .5);
  // Mirror the ribs through the spine first, so the curve stays smooth across the back.
  const both = [
    ...ribs.map(rib => rib.map(([x, y, z]) => new THREE.Vector3(x, y, z))),
    ...ribs.slice(0, -1).reverse().map(rib => rib.map(([x, y, z]) => new THREE.Vector3(-x, y, z))),
  ];
  const levels = ribs[0]!.map((_, i) => spline(both.map(rib => rib[i]!)));
  const sheet = Array.from({ length: columns }, (_, j) => {
    const fall = spline(levels.map(level => level.getPoint(j / (columns - 1))));
    return Array.from({ length: hem + 1 }, (_, row) => fall.getPoint(row / hem));
  });

  const velvet = new Surface(), lining = new Surface(), edge = new Surface();
  const drape = (mesh: Surface, j: number, row: number, inset: number): number => {
    const at = sheet[j]![row]!;
    const across = sheet[Math.min(j + 1, columns - 1)]![row]!.clone().sub(sheet[Math.max(j - 1, 0)]![row]!);
    const up = sheet[j]![Math.max(row - 1, 0)]!.clone().sub(sheet[j]![Math.min(row + 1, hem)]!);
    const out = across.cross(up).normalize();
    // Broad, shallow folds open towards the hem. The shoulders and the round of the tip stay smooth.
    const calm = THREE.MathUtils.smoothstep(Math.min(j, columns - 1 - j) / spacing, .5, 2.5);
    const fold = .003 * calm * (row / hem) ** 1.5 * Math.cos(7 * Math.PI * Math.abs(2 * j / (columns - 1) - 1));
    return mesh.point(at.x + out.x * (fold - inset), at.y + out.y * (fold - inset), at.z + out.z * (fold - inset));
  };
  const arc = (mesh: Surface, row: number, inset: number): number[] =>
    Array.from({ length: columns }, (_, j) => drape(mesh, j, row, inset));
  // The cloth thins towards the hem.
  const thick = (row: number): number => .0065 - .003 * (row / hem) ** 2;
  let outer = arc(velvet, 0, 0), inner: number[] | undefined;
  for (let row = 1; row <= hem; row++) {
    const front = arc(velvet, row, 0), back = arc(lining, row, thick(row));
    velvet.join(front, outer, false);
    if (inner) lining.join(inner, back, false);
    outer = front;
    inner = back;
  }
  edge.join(arc(edge, hem, thick(hem)), arc(edge, hem, 0), false);
  for (const j of [0, columns - 1]) {
    const seam = Array.from({ length: hem + 1 }, (_, row) => drape(edge, j, row, 0));
    const inside = Array.from({ length: hem + 1 }, (_, row) => drape(edge, j, row, thick(row)));
    if (j) edge.join(seam, inside, false);
    else edge.join(inside, seam, false);
  }
  const cloth = s.skin(velvet, ["#37407c", 2]);
  // Amber cloth glows at the hem and the front edges, and deepens under the collar.
  // It shares the warm finish of the ears, which has neither the violet haze nor the stars of the outside.
  dye(s.skin(lining, ["#7d3b2e", 14.375]), "#7d3b2e", "#ea9440", i => {
    const fall = (1 + Math.floor(i / columns)) / hem, front = Math.abs(2 * (i % columns) / (columns - 1) - 1);
    return .3 + .7 * Math.max(fall ** 1.2, front ** 3);
  });
  // The narrow turned edge stays blue, so amber only shows where the lining itself is seen.
  s.skin(edge, ["#4c4a86", 2.046875]);

  // Sewn constellations fill the wings and the low lobes, clear of the chain that finish 2 paints across the back.
  // A place is a rib, counted from the front edge on the right round to the one on the left, and a fall from collar to hem.
  const at = cloth.getAttribute("position"), lit = cloth.getAttribute("normal");
  const seat = (rib: number, fall: number): Seat => {
    const x = rib * spacing, y = fall * hem, j = Math.min(Math.floor(x), columns - 2), row = Math.min(Math.floor(y), hem - 1);
    const p = new THREE.Vector3(), n = new THREE.Vector3(), corner = new THREE.Vector3(), fx = x - j, fy = y - row;
    for (const [i, k, weight] of [
      [0, 0, (1 - fx) * (1 - fy)], [1, 0, fx * (1 - fy)], [0, 1, (1 - fx) * fy], [1, 1, fx * fy],
    ] as const) {
      const index = (row + k) * columns + j + i;
      p.addScaledVector(corner.fromBufferAttribute(at, index), weight);
      n.addScaledVector(corner.fromBufferAttribute(lit, index), weight);
    }
    return [p, n.normalize()];
  };
  const gold: Paint = ["#ffd27a", 3], thread: Paint = ["#d9a552", 3], { lerp } = THREE.MathUtils;
  for (const chain of [
    [[.5, .24], [.8, .36], [1.3, .4]], [[.45, .66], [.95, .74], [1.5, .7], [1.75, .84]], [[3.7, .84], [4.3, .74], [4.9, .7]],
    [[11.4, .3], [11.05, .42]], [[11.6, .62], [11.2, .76], [10.7, .72], [10.5, .86]], [[8.6, .7], [8.1, .82], [7.5, .78]],
    [[7.1, .55]], [[9.3, .6]], [[5.2, .9]],
  ] as [number, number][][]) {
    for (const [i, [rib, fall]] of chain.entries()) {
      spangle(s, seat(rib, fall), i % 2 ? .0062 : .0082, gold);
      const next = chain[i + 1];
      if (!next) continue;
      bough(s, [0, .5, 1].map((t): Bead => {
        const [p, n] = seat(lerp(rib, next[0], t), lerp(fall, next[1], t));
        p.addScaledVector(n, .0009);
        return [p.x, p.y, p.z, .0011];
      }), thread, 3, 2);
    }
  }
}

// A full squirrel plume: a slim root swells into one round volume that rolls over and closes in a soft, tucked tip.
// The roll is tighter than the plume is thick. Its inner side is held short of the centre of the bend,
// so the skin never folds through itself and the outline stays a single smooth curve.
function plume(s: Sculpt, points: readonly Bead[], crown: number, paint: Paint): void {
  const path = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const girth = new THREE.SplineCurve(points.map(([, , , r], i) => new THREE.Vector2(i, r)));
  const mesh = new Surface(), sides = 28, body = 17, cap = 6, samples = 120, length = path.getLength();
  const waist = 1 - crown / length;
  const thick = (k: number): number => girth.getPoint(path.getUtoTmapping(k, 0)).y;
  // Points towards the centre of the bend. Its length is the curvature.
  const bendAt = (k: number): THREE.Vector3 => {
    const a = Math.max(0, k - .025), b = Math.min(1, k + .025);
    return path.getTangentAt(b).sub(path.getTangentAt(a)).divideScalar((b - a) * length);
  };

  // Rows gather where the outer edge turns fastest. The dome is divided evenly by angle.
  const reach = [0];
  for (let i = 1; i <= samples; i++) {
    const k = waist * (i - .5) / samples;
    reach.push(reach[i - 1]! + 1 + 3 * thick(k) * bendAt(k).length());
  }
  const stops: number[] = [];
  for (let row = 0, i = 1; row <= body; row++) {
    const goal = reach[samples]! * row / body;
    while (i < samples && reach[i]! < goal) i++;
    stops.push(waist * (i - 1 + (goal - reach[i - 1]!) / (reach[i]! - reach[i - 1]!)) / samples);
  }
  for (let row = 1; row <= cap; row++) stops.push(1 - (1 - waist) * (1 - Math.sin(row * Math.PI / 2 / cap)));

  // The coat at one place along the plume, by angle and share of its thickness.
  const coat = (k: number): (a: number, share?: number) => THREE.Vector3 => {
    const at = path.getPointAt(k), along = path.getTangentAt(k), bend = bendAt(k);
    const n = new THREE.Vector3(1, 0, 0).addScaledVector(along, -along.x).normalize();
    const m = along.clone().cross(n);
    const close = Math.max(0, 1 - length * (1 - k) / crown);
    // Slightly slimmer than a dome, so the tip reads as gathered hair.
    const r = thick(k) * Math.max(0, 1 - close ** 1.9) ** .56;
    // Seven locks turn along the coat. They are deepest at the root and the tip, and too low to break the round outline.
    const lock = .012 + .03 * bell(k - .18, .11) + .022 * bell(k - .96, .12);
    return (a, share = 1) => {
      const tuft = share * r * (1 + lock * Math.cos(7 * a + 9 * k));
      const out = n.clone().multiplyScalar(1.06 * tuft * Math.sin(a)).addScaledVector(m, -tuft * Math.cos(a));
      const inward = out.dot(bend);
      if (inward > 0) out.addScaledVector(bend, inward / bend.lengthSq() * ((1 + inward ** 4) ** -.25 - 1));
      return out.add(at);
    };
  };
  let previous: number[] = [];
  for (const [row, k] of stops.entries()) {
    const last = row === body + cap, hair = coat(k), end = path.getPointAt(k);
    const ring = Array.from({ length: last ? 1 : sides }, (_, j) => {
      const p = last ? end : hair(j * 2 * Math.PI / sides);
      return mesh.point(p.x, p.y, p.z);
    });
    if (row) mesh.join(previous, ring);
    previous = ring;
  }
  s.skin(mesh, paint);

  // Loose locks overlap around the outside of the root. Each starts inside the coat and only its end lifts clear.
  for (const [from, turn, span] of [
    [.16, 0, .14], [.18, -.75, .13], [.18, .75, .13], [.2, -1.5, .12], [.2, 1.5, .12], [.29, -.38, .12], [.29, .38, .12],
  ] as const) {
    bough(s, ([[0, .8, .011], [.45, .86, .0125], [.78, .95, .0078], [1, 1.05, 0]] as const).map(([t, share, r]): Bead => {
      const p = coat(from + span * t)(Math.PI + turn, share);
      return [p.x, p.y, p.z, r];
    }), paint, 5, 3);
  }
}

// A broad dark iris over a real ivory lens, held by a fine ink line. Archive and Garland share its construction.
// Iris finishes read red and green as coordinates and blue as the height of the lid. The ivory and the ink
// each hold one constant coordinate, so blue alone carries their signed distance to the line of closure.
// An almond above zero draws both lids in towards the corners.
function openEye(s: Sculpt, d: number, at: Point, lens: Point, slant: number, sides: number, finish: number,
  lash: number, ink: string, wide = .88, shift = .05, almond = 0): void {
  const place = eyeSpace(d, at, lens, slant);
  const dome = (a: number, b: number): number => lens[2] * Math.sqrt(Math.max(0, 1 - a * a - b * b));
  // Each spoke holds a point of the rim and the edge of the iris on the same bearing. The iris sits towards
  // the nose and reaches both lids, so ivory can only show at the two corners.
  const spokes = Array.from({ length: sides }, (_, j) => {
    const t = j * 2 * Math.PI / sides, u = Math.sin(t), v = -Math.cos(t) * (1 - almond * u * u), a = wide * u - shift;
    const fit = Math.min(1, .995 / Math.hypot(a, v));
    return { u, v, a: a * fit, fit, ivory: THREE.MathUtils.smoothstep(1 - fit * Math.hypot(a, v), .012, .05) };
  });
  const write = (mesh: Surface, kind: number, codes: readonly Point[]): void => {
    if (d < 0) mesh.indices.reverse();
    const tint = s.skin(mesh, ["#ffffff", kind]).getAttribute("pigment");
    for (const [i, [u, v, lid]] of codes.entries()) tint.setXYZ(i, .5 + .5 * u, .5 + .5 * v, lid);
  };

  // An ink wall runs back into the head. The ivory then follows the spokes of the iris and stays beneath
  // its facets, so it can never break through as a pale ring. Its centre is left open.
  const white = new Surface(), whiteCodes: Point[] = [];
  let previous: number[] = [];
  for (let row = 0; row < 5; row++) {
    const ring = spokes.map(({ u, v, a: edge, fit, ivory }) => {
      const r = [1.07, 1.035, 1, 1, .8][row]!, inner = row > 2, pale = row > 1 ? ivory : 0;
      const a = inner ? r * (edge + shift) - shift : r * u, b = r * v * (inner ? fit : 1);
      const z = [-.013, -.0005, .0006, dome(a, b) + .0002, dome(a, b) - .002][row]!;
      whiteCodes.push([1 - .155 * pale, .2 - .25 * pale, .5 + lens[1] * lidFall(a, b)]);
      return white.point(...place(a, b, z));
    });
    if (row) white.join(previous, ring);
    previous = ring;
  }
  write(white, 23.25, whiteCodes);

  const iris = new Surface(), irisCodes: Point[] = [];
  previous = [];
  for (const [row, r] of [1, .74, .42, 0].entries()) {
    const ring = (r ? spokes : spokes.slice(0, 1)).map(({ u, v, a: edge, fit }) => {
      const a = r * (edge + shift) - shift, b = r * v * fit;
      // The shader multiplies blue by its own taper. Divide that out, so the iris lands on the same line as its lid.
      const taper = lidFall(a, Math.sign(v)) * Math.sign(v);
      irisCodes.push([d * r * u, r * v, lens[1] * fit * taper / (1 - .18 * (r * u) ** 2)]);
      return iris.point(...place(a, b, dome(a, b) + .0012));
    });
    if (row) iris.join(previous, ring);
    previous = ring;
  }
  write(iris, finish, irisCodes);

  // The upper lid line falls onto the same arc.
  const lid = [.06, .27, .5, .73, .94].map((k): Bead => {
    const a = Math.cos(Math.PI * k), b = Math.sin(Math.PI * k) * (1 - almond * a * a);
    return [...place(1.01 * a, 1.01 * b, .25 * lens[2]), lash * b];
  });
  s.curl(lid, ink, 4, p => lens[1] * Math.max(0, intoLens(p, at, lens, slant).b));
}

// Unshared corners give each cut face its own reflection.
function crystal(s: Sculpt, at: Point, radii: Point, paint: Paint): void {
  const mesh = new Surface(), sides = 7;
  const rings = [[-.74, .6], [-.22, .98], [.34, .94], [.78, .52]] as const;
  const corner = (row: number, j: number): Point => {
    if (row < 0 || row >= rings.length) return [at[0], at[1] + (row < 0 ? -radii[1] : radii[1]), at[2]];
    const [h, r] = rings[row]!, k = j % sides;
    const a = (j + .5 * row) * 2 * Math.PI / sides, chip = 1 + .045 * Math.sin(2.3 * k + 1.7 * row);
    return [at[0] + radii[0] * r * chip * Math.sin(a), at[1] + radii[1] * (h + .05 * Math.cos(1.9 * k + row)),
      at[2] + radii[2] * r * chip * Math.cos(a)];
  };
  const face = (...points: Point[]): void => { mesh.indices.push(...points.map(p => mesh.point(...p))); };
  for (let row = -1; row < rings.length; row++) for (let j = 0; j < sides; j++) {
    if (row >= 0) face(corner(row, j), corner(row, j + 1), corner(row + 1, j));
    if (row < rings.length - 1) face(corner(row, j + 1), corner(row + 1, j + 1), corner(row + 1, j));
  }
  // Neighbouring facets drift between lavender and rose. The two triangles of a facet share one tone.
  const ink = s.skin(mesh, paint).getAttribute("pigment"), rose = new THREE.Color("#b488cc"), tone = new THREE.Color();
  for (let i = 0; i < ink.count; i++) {
    const face = Math.floor(i / 3), facet = face < sides ? face : sides + Math.floor((face - sides) / 2);
    tone.setRGB(ink.getX(i), ink.getY(i), ink.getZ(i)).lerp(rose, .28 + .28 * Math.sin(2.4 * facet))
      .multiplyScalar(.94 + .16 * Math.cos(1.7 * facet));
    ink.setXYZ(i, tone.r, tone.g, tone.b);
  }
}

export function archive(s: Sculpt): void {
  const navy: Paint = ["#3c4680", 2.25], pelt: Paint = ["#39427a", 2.046875], horn: Paint = "#7a5840";
  const crownCoat: Paint = ["#3f4b88", 2.375], paw: Paint = ["#292d52", 2.046875], claw: Paint = "#1b1a2c";
  const glow: Paint = ["#ffd98a", 3], { lerp } = THREE.MathUtils;
  const skin = new Surface();
  // Slim haunches narrow sharply to small dark feet.
  const waist = legs(skin, [
    [0, .06, .02, .026, .036, .35], [.008, .06, .022, .029, .04, .65], [.018, .06, .016, .026, .034, .45],
    [.034, .061, -.003, .02, .022, 0], [.053, .062, -.009, .029, .033, 0],
    [.076, .063, -.008, .048, .053, 0], [.1, .062, -.006, .056, .065, 0],
  ], .1, [.12, .143, .1], [.063, .15]);
  trunk(skin, waist, [
    [.17, .125, .112, -.008], [.202, .122, .112, -.01], [.238, .11, .104, -.007],
    [.276, .093, .09, -.001], [.312, .078, .075, .006], [.35, .063, .061, .014],
    [.385, .052, .054, .022], [.41, 0, 0, .028],
  ], (p, _, v) => {
    // A soft chest carries the ivory of the muzzle down to the belly.
    p.z += .007 * Math.max(0, v) ** 3 * bell(p.y - .345, .034);
  });
  skin.relax(.046, 1);
  const body = s.skin(skin, navy);
  for (const d of [-1, 1]) {
    // Toes, claws and the stars of the thigh share the hip of their leg, so they stay with it through a stride.
    s.limb([.063 * d, .15, 0], d, () => {
      for (const i of [-1, 0, 1]) {
        const x = d * (.063 + .019 * i), back = .004 * Math.abs(i);
        bough(s, [[x, .0112, .044 - back, .0092], [x, .0112, .056 - back, .0102], [x, .0092, .0665 - back, .0082],
          [x, .0075, .0725 - back, 0]], paw, 5, 3);
        bough(s, [[x, .0125, .0675 - back, .0034], [x, .0105, .0745 - back, .0025], [x, .0055, .0795 - back, 0]], claw, 4, 2);
      }
      spangle(s, perch(body, .098 * d, .116, .052), .0078, glow);
      spangle(s, perch(body, .108 * d, d > 0 ? .088 : .1, .012), .0058, glow);
    });
  }
  s.limb([0, .149, -.066], 1, () => {
    // The root leaves between the two back lobes. The plume climbs close to the spine, rolls backwards and turns down,
    // and its tip tucks in under the roll. From behind it is a round ball in the middle of the hem.
    // The rise leans a little to the right of the portrait, so its shoulder still shows beside the chin from the front,
    // below the ears from the village camera.
    plume(s, [[0, .137, -.078, .022], [.002, .108, -.13, .034], [.012, .114, -.187, .051], [.028, .158, -.225, .068],
      [.04, .21, -.24, .083], [.038, .252, -.266, .092], [.026, .257, -.307, .093], [.012, .225, -.34, .088],
      [.005, .182, -.346, .076], [.002, .148, -.328, .058]], .062, ["#363f7c", 2.046875]);
  }, "wag");
  archiveCloak(s);

  // A round skull with a full forehead. The muzzle is short, broad and blunt beneath the eyes.
  // Rows are close together from the mouth to the brow, so the skin under a closing lid stays round.
  const skull: Row[] = [
    [.384, 0, 0, .036], [.389, .046, .048, .038], [.4, .08, .076, .039], [.418, .11, .1, .037],
    [.431, .1223, .1102, .0354], [.444, .1311, .118, .0334], [.457, .1355, .1222, .0313], [.47, .1377, .1248, .0292],
    [.483, .1383, .1265, .0271], [.496, .1374, .127, .0251], [.509, .1352, .1265, .023], [.522, .1322, .125, .0209],
    [.536, .1276, .122, .0187], [.55, .1211, .1172, .0164], [.566, .1112, .1092, .0139], [.586, .094, .0938, .0112],
    [.604, .0698, .0706, .01], [.618, .0406, .0416, .01], [.627, 0, 0, .01],
  ];
  const eye: Point = [.0715, .507, .1235], lens: Point = [.0345, .0318, .0108], slant = -.09;
  const face = mould(s, skull, crownCoat, 36, (p, u, v, row) => {
    const [across, front] = facing(p, u, v, skull[row]!, .38), y = p.y;
    if (front <= 0) return;
    // The muzzle is fullest at the painted mouth, so the village camera still sees the lips below the nose.
    p.z += .028 * bell(y - .443, .036) * front ** 6 + .007 * bell(across, .25) * bell(y - .483, .04);
    // Two low whisker pads leave a faint cleft under the nose.
    p.z += .004 * front * bell(Math.abs(across) - .2, .1) * bell(y - .441, .02);
    // The forehead is smooth and low. A ridge above the lenses would shade them into a frown.
    p.z += .005 * bell(y - .55, .035) * front ** 4;
    p.z -= .012 * front * bell(Math.abs(across) - .88, .11) * bell(y - .455, .045);
    socket(p, eye, lens, slant);
  });
  // The nose is broad above and narrow below, with a soft upper edge.
  mould(s, [
    [.4515, 0, 0, .179], [.456, .0065, .0065, .181], [.4625, .0125, .0098, .181],
    [.468, .0145, .0092, .179], [.472, .0095, .006, .176], [.4745, 0, 0, .1715],
  ], ["#d08a7c", 14.375], 14);
  // One gold star on each side of the head, and pale specks scattered over the forehead.
  spangle(s, perch(face, .118, .455, .062), .0085, glow);
  spangle(s, perch(face, -.108, .55, .06), .007, glow);
  for (const [x, y, z] of [
    [-.028, .565, .12], [.018, .585, .105], [.046, .557, .118], [-.055, .578, .09], [.07, .572, .085],
    [0, .602, .07], [-.085, .545, .085],
  ] as const) spangle(s, perch(face, x, y, z), .0038, ["#dfe6ff", 3], 4);

  for (const d of [-1, 1]) {
    // Slightly tapered corners show a little ivory on both sides of the iris.
    openEye(s, d, eye, lens, slant, 24, 21.375, .0038, "#120e18", .82, .045, .12);
    // A round ear turned three quarters outwards. Its navy back shows beside the crown from the front,
    // and the amber hollow faces the quarter view.
    const ear = (p: Dot): void => {
      const top = Math.max(0, -p.z), root = Math.max(0, p.z), depth = 1.12 * p.y;
      const w = .045 * p.x * (1 - .12 * top * top - .2 * root * root), h = -.056 * p.z * (1 + .06 * top ** 4);
      const across = .971 * w + .239 * h, up = .971 * h - .239 * w;
      p.x = .118 + .76 * across + .65 * depth;
      p.y = .609 + up;
      p.z = -.002 - .65 * across + .76 * depth;
    };
    mould(s, [
      [-.029, 0, 0], [-.025, .5, .5], [-.014, .84, .84], [-.001, .985, .985],
      [.006, 1, 1], [.011, .95, .95], [.009, .86, .86], [.003, .79, .79],
    ], crownCoat, 20, ear, d);
    mould(s, [[.003, .79, .79], [-.006, .62, .62], [-.012, .35, .35], [-.014, 0, 0]],
      ["#f4a760", 14.375], 20, ear, d,
      (x, y) => .7 + .34 * Math.min(1, Math.hypot((Math.abs(x) - .112) / .028, (y - .609) / .047)));

    // Weathered twigs: one bent stem, a short inner spur, a long outer fork and two fine ends.
    // The stem clears the back of the ear first, then opens outwards well past the width of the head.
    // Every twig keeps its thickness almost to the end, then closes quickly, like weathered wood and not a thorn.
    bough(s, [[.054 * d, .588, .008, .0168], [.0655 * d, .628, .002, .0142], [.084 * d, .664, -.008, .0122],
      [.108 * d, .701, -.016, .0094], [.13 * d, .738, -.021, .0058], [.137 * d, .7505, -.022, 0]], horn, 7, 10, .09, .09);
    bough(s, [[.08 * d, .654, -.006, .0092], [.0735 * d, .686, .005, .0072], [.0795 * d, .712, .0115, .0048],
      [.081 * d, .719, .012, 0]], horn, 5, 5, .06);
    bough(s, [[.1 * d, .688, -.013, .0092], [.134 * d, .704, -.01, .0072], [.163 * d, .719, -.0125, .0048],
      [.17 * d, .722, -.013, 0]], horn, 5, 5, .06);
    bough(s, [[.131 * d, .702, -.01, .0064], [.147 * d, .724, -.004, .005], [.1545 * d, .74, -.002, .0034],
      [.156 * d, .744, -.002, 0]], horn, 5, 5);
    bough(s, [[.117 * d, .714, -.018, .0064], [.111 * d, .732, -.012, .0046], [.1092 * d, .7435, -.0102, .0032],
      [.109 * d, .747, -.01, 0]], horn, 5, 5);
    for (const i of [-1, 0, 1]) {
      bough(s, [[.045 * d, .45 + .004 * i, .161, .0011], [.092 * d, .448 + .008 * i, .148, .0009],
        [.142 * d, .443 + .014 * i, .117, 0]], "#b9b4c6", 3, 4);
    }

    // The upper arm stays under the mantle. The forearm narrows at the wrist, then opens into a palm below the stone.
    bough(s, [[.06 * d, .34, .032, .022], [.092 * d, .312, .044, .0265], [.112 * d, .276, .066, .0275],
      [.11 * d, .251, .096, .0238], [.09 * d, .243, .124, .0172], [.073 * d, .246, .142, .0178], [.061 * d, .25, .156, 0]],
    pelt, 11, 10);
    for (const [i, [reach, r]] of ([[.78, .0066], [.84, .0074], [.8, .0074], [.46, .0064]] as const).entries()) {
      // Each finger leaves the palm, follows the cut of the stone at its own height and stops short of the stars.
      const y = .2325 + .0117 * i, h = (y - .287) / .072, girth = lerp(.6, .98, (h + .74) / .52);
      const wrap = (a: number, thick: number, out: number): Bead =>
        [d * (.061 * girth + out) * Math.cos(a), y, .143 + (.05 * girth + out) * Math.sin(a), thick];
      bough(s, [[.074 * d, .234 + .0085 * i, .14, r], wrap(.12, r, .0085), wrap(.6 * reach, .95 * r, .0065),
        wrap(reach, .8 * r, .006), wrap(reach + .1, 0, .004)], paw, 6, 5);
      bough(s, [wrap(reach, .0032, .0085), wrap(reach + .12, .0026, .0075), wrap(reach + .2, 0, .0035)], claw, 4, 2);
    }
  }
  crystal(s, [0, .287, .143], [.061, .072, .05], ["#8f80d4", 2.1875]);
  charm(s, [.003, .308, .1895], .022, 0, glow, .35);
  charm(s, [-.033, .275, .182], .0145, -.5, glow);
  charm(s, [.034, .27, .1805], .0095, .52, glow);
  charm(s, [.008, .247, .18], .012, .1, glow, -.45);
}

// Remove every face that touches a covered vertex. Returns the boundary, the vertices left unused,
// and the depth of the surface that was there.
function cutOpening(skin: Surface, covered: (i: number) => boolean): {
  loop: number[]; spare: number[]; depth: (x: number, y: number) => number | undefined;
} {
  const patch: number[] = [], shell: number[] = [], edges = new Set<string>(), next = new Map<number, number>();
  for (let i = 0; i < skin.indices.length; i += 3) {
    const face = skin.indices.slice(i, i + 3);
    (face.some(covered) ? patch : shell).push(...face);
  }
  const follow = (i: number): number => patch[i % 3 === 2 ? i - 2 : i + 1]!;
  patch.forEach((a, i) => edges.add(`${a}/${follow(i)}`));
  patch.forEach((a, i) => { if (!edges.has(`${follow(i)}/${a}`)) next.set(a, follow(i)); });
  const loop = [...next.keys()].slice(0, 1);
  while (loop.length < next.size) loop.push(next.get(loop[loop.length - 1]!)!);
  const spare = [...new Set(patch)].filter(covered);
  // Copy the points, because the spare vertices are placed again elsewhere.
  const old = patch.map((i): Point => [skin.vertices[3 * i]!, skin.vertices[3 * i + 1]!, skin.vertices[3 * i + 2]!]);
  skin.indices.length = 0;
  skin.indices.push(...shell);
  const depth = (x: number, y: number): number | undefined => {
    for (let i = 0; i < old.length; i += 3) {
      const a = old[i]!, b = old[i + 1]!, c = old[i + 2]!;
      const bx = b[0] - a[0], by = b[1] - a[1], cx = c[0] - a[0], cy = c[1] - a[1], area = bx * cy - cx * by;
      const u = ((x - a[0]) * cy - cx * (y - a[1])) / area, v = (bx * (y - a[1]) - (x - a[0]) * by) / area;
      if (u > -1e-6 && v > -1e-6 && u + v < 1.000001) return a[2] + u * (b[2] - a[2]) + v * (c[2] - a[2]);
    }
    return undefined;
  };
  return { loop, spare, depth };
}

// The lens space of Archive and Garland: across and up in lens radii, and depth along the axis of the lens.
// It turns 25° outwards to lie along the cheek. The pitch is that of Sculpt.eye, so a blink still slides over the lens.
const turned = { sin: .4226, cos: .9063 };
// The village camera lifts the outer end of a turned lens. A negative slant brings the closing lid back to level.
const closure = (a: number, slant: number): number => slant * a + .06 * a * a;
// Height above the line of closure. The upper lid stays full towards the outer corner, so the gaze never droops.
const lidFall = (a: number, b: number): number => b * (1 - (a > 0 && b > 0 ? .05 : .16) * a * a);

function eyeSpace(d: number, at: Point, lens: Point, slant: number): (a: number, b: number, z: number) => Point {
  return (a, b, z) => {
    const x = lens[0] * a, y = lens[1] * (lidFall(a, b) + closure(a, slant));
    const out = -.389 * y + .921 * z;
    return [d * (at[0] + turned.cos * x + turned.sin * out), at[1] + .921 * y + .389 * z,
      at[2] - turned.sin * x + turned.cos * out];
  };
}

// The inverse for either side: across, height above the closed lid, and distance in front of the rim.
function intoLens(p: Dot, at: Point, lens: Point, slant: number): { a: number; b: number; out: number } {
  const { sin, cos } = turned, dx = Math.abs(p.x) - at[0], dy = p.y - at[1], dz = p.z - at[2];
  const a = (cos * dx - sin * dz) / lens[0];
  return {
    a, b: (.921 * dy - .389 * (sin * dx + cos * dz)) / lens[1] - closure(a, slant),
    out: .389 * dy + .921 * (sin * dx + cos * dz),
  };
}

// Fit the skin to a lens. A shallow bed lies just behind the rim, so the eye is set into the face all the way round
// and a blink uncovers rounded skin. Skin that falls away behind the outer corner rises to meet it over a wider band.
function socket(p: Dot, at: Point, lens: Point, slant: number): void {
  const { smoothstep } = THREE.MathUtils, { a, b, out } = intoLens(p, at, lens, slant), r = Math.hypot(a, b);
  const gap = .0035 * Math.max(0, 1 - r * r) - .003 - out;
  const hold = gap > 0 ? 1 - smoothstep(r, 1.15, 1.9) : 1 - smoothstep(r, 1.08, 1.5);
  p.z += hold * gap / (.921 * turned.cos);
}

// Crowd the columns of a skull towards the face, where the lenses and the muzzle need them.
// Returns the turned position across and in front.
function facing(p: Dot, u: number, v: number, [, wide, deep, z = 0]: Row, crowd: number): [number, number] {
  const turn = Math.atan2(u, v), a = turn - crowd * Math.sin(turn), across = Math.sin(a), front = Math.cos(a);
  p.x = wide * across;
  p.z = z + deep * front;
  return [across, front];
}

// The frog keeps its own heavier taper.
const lidRise = (lens: Point, a: number, b: number): number => lens[1] * b * (1 - .18 * a * a);

// The eyes of the frog look further outwards than Sculpt.eye, so the outer corner follows the cheek.
// The pitch is the same. A blink therefore still slides along the lens, with only a slight sideways drift.
function frogSpace(d: number, at: Point, lens: Point, slant: number): (a: number, b: number, z: number) => Point {
  return (a, b, z) => {
    const x = lens[0] * a, y = lens[1] * (b * (1 - .18 * a * a) + slant * a + .15 * a * a);
    return [d * (at[0] + .8525 * x - .2033 * y + .4814 * z), at[1] + .921 * y + .389 * z,
      at[2] - .5227 * x - .3316 * y + .7851 * z];
  };
}

// A dark lens without a sclera, sunk into the cheek and held from below by a plump gold crescent.
function darkEye(s: Sculpt, d: number, at: Point, lens: Point, slant: number): void {
  const place = frogSpace(d, at, lens, slant), sides = 18;
  const { smoothstep } = THREE.MathUtils;
  // Ten steps round the open lower half and eight under the lid put a vertex exactly on each corner.
  const circle = (r: number): [number, number][] => Array.from({ length: r ? sides : 1 }, (_, j) => {
    const t = Math.PI * (j <= 5 ? j / 10 : j < 13 ? .5 + (j - 5) / 8 : 1.5 + (j - 13) / 10);
    return [r * Math.sin(t), -r * Math.cos(t)];
  });

  // Depth and radius from the root of the socket, over a low fold of skin, to a full lower lid.
  // The green dome lies just beneath the open lens, so a blink uncovers rounded skin and no hollow.
  const socket = new Surface();
  let previous: number[] = [];
  for (const [row, [z, r]] of ([
    [-.04, 1.2], [-.01, 1.27], [-.002, 1.17], [-.003, 1], [.0085, .7], [.0118, 0],
  ] as const).entries()) {
    const ring = circle(r).map(([a, b]) => {
      // The upper half of the dome sits deeper, clear of the heavy lid as it comes down.
      if (r < 1) return socket.point(...place(a, b, z - .003 * Math.max(0, b)));
      // Past the corners the fold and its wall draw in beneath the lid, inside its lowest position in a blink.
      const tuck = smoothstep(b / r, 0, .38), k = 1 + (1 / r - 1) * tuck;
      return socket.point(...place(a * k, b * k, z - .004 * tuck));
    });
    if (row) socket.join(previous, ring);
    previous = ring;
  }
  if (d < 0) socket.indices.reverse();
  s.skin(socket, [olive, 15.25]);

  // The gold is a separate open roll. It is fullest below the lens, slims towards both corners
  // and ends beneath the lid. Radius, depth and linear colour run from the cheek to the lens.
  const roll = new Surface(), gold: Point[] = [];
  previous = [];
  for (const [row, [r, z, colour]] of ([
    [1.22, -.005, [.94, .593, .05]], [1.15, .0066, [1.1, .608, .08]],
    [1.03, .0078, [1.06, .6, .062]], [.955, .0005, [.94, .593, .032]],
  ] as [number, number, Point][]).entries()) {
    const arc = Array.from({ length: 13 }, (_, j) => {
      const t = (j / 6 - 1) * .6 * Math.PI, up = -Math.cos(t), tuck = smoothstep(up, 0, .3);
      const full = (.78 + .22 * Math.max(0, -up)) * (1 - .7 * tuck), k = .955 + (r - .955) * full;
      gold.push(colour);
      return roll.point(...place(k * Math.sin(t), k * up, z * full - .006 * tuck));
    });
    if (row) roll.join(previous, arc, false);
    previous = arc;
  }
  if (d < 0) roll.indices.reverse();
  // The soft ivory light in turn-rig needs red above .92 and green above .59 at every vertex.
  // It keeps the gold clear of the brown occlusion under the leaf. The code sits just above .25,
  // so interpolation cannot fall out of that range, and the roll stays still during a blink.
  const rim = s.skin(roll, ["#ffffff", .2505]).getAttribute("pigment");
  for (const [i, c] of gold.entries()) rim.setXYZ(i, ...c);

  // Only the front of the lens is built. Its iris coordinates stay inside the broad black pupil,
  // reach the chestnut ring near the lower edge, then turn back to black where the lens meets the rim.
  // The honey iris has no ivory, and its own large reflections fall outside these coordinates.
  // Finish 25.0625 shades like honey, but reads blue as the signed closing distance, offset by .5.
  const dome = new Surface(), iris: [number, number, number][] = [];
  previous = [];
  for (const [row, r] of [1, .9, .7, .38, 0].entries()) {
    const ring = circle(r).map(([a, b]) => {
      const inward = r === 1 ? .55 : 1, u = inward * .4 * d * a, v = inward * (.4 * b - .1);
      iris.push([.5 + .5 * u, .5 + .5 * v, .5 + lidRise(lens, a, b)]);
      return dome.point(...place(a, b, r === 1 ? -.002 : lens[2] * Math.sqrt(1 - r * r)));
    });
    if (row) dome.join(previous, ring);
    previous = ring;
  }
  if (d < 0) dome.indices.reverse();
  const glass = s.skin(dome, ["#ffffff", 25.0625]).getAttribute("pigment");
  for (const [i, [u, v, fall]] of iris.entries()) glass.setXYZ(i, u, v, fall);

  // One small catchlight, on the same side of both eyes. It folds away behind the lid with the lens.
  const spark = new Surface(), falls: number[] = [];
  const dab = (x: number, y: number): number => {
    const a = d * (-.3 + x), b = .11 + y;
    falls.push(lidRise(lens, a, b));
    return spark.point(...place(a, b, lens[2] * Math.sqrt(1 - a * a - b * b) + .0004));
  };
  const edge = Array.from({ length: 8 }, (_, j) => dab(.09 * Math.sin(j * Math.PI / 4), -.085 * Math.cos(j * Math.PI / 4)));
  spark.join(edge, [dab(0, 0)]);
  const light = s.skin(spark, ["#fff3dc", .25]).getAttribute("pigment");
  for (const [i, fall] of falls.entries()) light.setW(i, .25 + fall);
}

// A heavy upper lid over darkEye. It follows a slightly larger lens from its soft lower edge to the brow.
// Both ends curl round the lens and dive under the gold rim, so no corner stands clear of the head.
function heavyLid(s: Sculpt, d: number, at: Point, lens: Point, slant: number): void {
  const mesh = new Surface(), columns = 12, wide = 1.1, sink: number[] = [], tone: THREE.Color[] = [];
  const place = frogSpace(d, at, lens, slant);
  const point = (a: number, b: number, z: number, fall: number, extra: number, colour: string): number => {
    sink.push(fall * lidRise(lens, a, b) + extra);
    tone.push(new THREE.Color(colour));
    return mesh.point(...place(a, b, z));
  };
  // Blink codes share the velvet finish, whose shadows are violet. A greener pigment brings the lid back to olive.
  const skin = "#8aac58";
  const corners = [-wide, wide].map(a => point(a, 0, -.012, 0, 0, skin));
  // Height and depth over the lens, the share of the blink, and any extra fall that shows the lash when shut.
  const rows = [
    [.25, .0135, 1, .003, "#26291a"], [.26, .0182, 1, 0, "#7a9b4b"], [.575, .0162, .6, 0, "#80a251"],
    [.926, .0108, .3, 0, "#86a855"], [1.09, .004, .1, 0, skin], [1.22, -.012, 0, 0, skin],
    [1.15, -.04, 0, 0, skin],
  ] as const;
  let previous: number[] = [];
  for (const [row, [b, z, fall, extra, colour]] of rows.entries()) {
    const ring = [corners[0]!];
    for (let k = 1; k < columns; k++) {
      const a = -wide * Math.cos(Math.PI * k / columns), r = Math.sin(Math.PI * k / columns);
      // The front thins towards both ends and passes under the gold one column before each corner.
      // Behind the equator the lid keeps its depth in the head.
      ring.push(point(a, b * r, z > 0 ? z * r - .019 * (1 - r) ** 3 : z, fall, extra * r, colour));
    }
    ring.push(corners[1]!);
    if (row) for (let j = 0; j < columns; j++) {
      if (j) mesh.indices.push(previous[j]!, previous[j + 1]!, ring[j]!);
      if (j < columns - 1) mesh.indices.push(previous[j + 1]!, ring[j + 1]!, ring[j]!);
    }
    previous = ring;
  }
  if (d < 0) mesh.indices.reverse();
  // Matte pigment codes from .25 carry the fall of each vertex during a blink.
  const ink = s.skin(mesh, [olive, .25]).getAttribute("pigment");
  for (const [i, c] of tone.entries()) ink.setXYZW(i, c.r, c.g, c.b, .25 + sink[i]!);
}

export function shore(s: Sculpt): void {
  const moss: Paint = [olive, 15.25];
  const { smoothstep, clamp, lerp } = THREE.MathUtils;
  // Slim, straight legs stand on small feet. Both thighs join the belly across a common seam.
  const skin = new Surface();
  const waist = legs(skin, [
    [0, .07, .012, .027, .036, 0], [.008, .07, .013, .032, .041, 0], [.02, .07, .01, .0315, .038, 0],
    [.034, .07, .002, .0275, .031, 0], [.052, .07, -.004, .0265, .028, 0],
    [.078, .069, -.005, .0295, .033, 0], [.102, .066, -.004, .038, .046, 0],
  ], .092, [.104, .125, .1], [.07, .132]);

  // An egg-shaped body, fullest behind the water, closes to a real neck beneath the jaw.
  const torso: Row[] = [
    [.15, .113, .108, .002], [.18, .1205, .1195, .003], [.197, .1221, .1236, .003], [.214, .1228, .1256, .003],
    [.231, .1222, .126, .0025], [.248, .1205, .125, .002], [.265, .1176, .1217, .001], [.281, .1135, .1165, 0],
    [.31, .102, .1035, -.002], [.333, .09, .092, 0], [.35, .087, .089, .006],
    // The jaw opens quickly above the neck. Its chin is shallow and its cheeks are broad.
    [.361, .101, .1, .012], [.375, .1215, .1165, .018],
  ];
  const girdle = skin.count;
  // The flanks swell a little to meet the arms, so each shoulder grows out of the body over a soft crease.
  trunk(skin, waist, torso, (p, u) => { p.x += .006 * Math.sign(u) * u ** 4 * bell(p.y - .3, .028); });
  skin.relax(.039, 1);

  // The round head is added after the relaxation, so the narrow fold of the mouth stays crisp.
  // Rows 2 to 4 are the lower lip, the fold and the upper lip.
  const head: Row[] = [
    [.39, .1335, .1265, .021], [.407, .1385, .1315, .0225], [.4185, .14, .133, .023],
    [.422, .14, .1325, .023], [.4255, .1402, .1335, .023], [.436, .1401, .1337, .0224], [.446, .1395, .1335, .0215],
    [.458, .1387, .1327, .0202], [.47, .1375, .1315, .0185], [.496, .1325, .1265, .0135], [.524, .1205, .117, .007],
    [.558, .094, .093, -.002], [.602, 0, 0, -.012],
  ];
  // How far each row follows the curve of the mouth. It fades out above the eyes.
  const follow = [.5, .75, 1, 1, 1, .87, .75, .625, .5, .25];
  // A low muzzle, and two broad mounds that carry the eyes. The mounds are fullest at the outer corners,
  // where the round skull would otherwise fall away behind the far eye in a three-quarter view.
  const swell = (u: number, v: number, y: number): number => v <= 0 ? 0 :
    .013 * bell(y - .424, .034) * v ** 5 + .024 * Math.sqrt(v) * bell(Math.abs(u) - .86, .3) * bell(y - .486, .036);
  const face = skin.count;
  trunk(skin, Array.from({ length: 36 }, (_, j) => face - 36 + j), head, (p, u, v, row) => {
    const front = smoothstep(v, 0, .5), across = Math.abs(u), hold = follow[row] ?? 0;
    p.z += swell(u, v, p.y);
    // The mouth is almost level. It sinks a little on both sides of the centre and lifts at its corners.
    p.y += hold * smoothstep(v, -.3, .2) * (.0095 * smoothstep(across, .3, .85) - .0045 * bell(across - .27, .17));
    if (row === 3) p.z -= .0045 * front;
    if (row === 4) p.z += .003 * front;
  });
  // Keep the relaxed trunk as it is now. The opening below reuses some of its points, and the strap rests on it.
  const flesh = skin.vertices.slice();

  // The water is set into an opening in the belly. Skin and water meet at the same points,
  // so neither surface cuts through the other and no hidden vertex darkens the skin around the rim.
  const middle = .245, wide = .098, tall = .085, shores = 40;
  const spot = (i: number): Point => [skin.vertices[3 * i]!, skin.vertices[3 * i + 1]!, skin.vertices[3 * i + 2]!];
  const covered = (i: number): boolean => {
    const [x, y, z] = spot(i);
    return i >= girdle && z > 0 && Math.hypot(x / wide, (y - middle) / tall) < 1.09;
  };
  const opening = cutOpening(skin, covered);
  const cradle: Row[] = [[.125, .104, .08], ...torso];
  // Average the belly over one row of the trunk, so its breaks never show in the profile of the water.
  const calm = (x: number, y: number): number =>
    [-2, -1, 0, 1, 2].reduce((sum, i) => sum + chest(cradle, x, y + .0075 * i), 0) / 5;
  const pool = (x: number, y: number): number => {
    const r = Math.hypot(x / wide, (y - middle) / tall), k = 1 / Math.max(r, 1e-6);
    const ex = x * k, ey = middle + (y - middle) * k;
    // Settle onto the true depth of the skin towards the rim.
    const settle = r ** 3 * ((opening.depth(ex, ey) ?? calm(ex, ey)) - calm(ex, ey));
    // A shallow lens, so the pole and its drop can hang clear in front of it in profile.
    return calm(x, y) + settle + .027 * Math.max(0, 1 - r * r) ** .6;
  };

  const place = (x: number, y: number, z: number): number => {
    const i = opening.spare.pop();
    if (i === undefined) return skin.point(x, y, z);
    skin.vertices[3 * i] = x; skin.vertices[3 * i + 1] = y; skin.vertices[3 * i + 2] = z;
    return i;
  };

  // Zip the opening to a soft lip of skin by angle, then roll the lip in to the water. Both loops run anticlockwise from the right.
  const bearing = (i: number): number => {
    const [x, y] = spot(i), a = Math.atan2((y - middle) / tall, x / wide);
    return a < 0 ? a + 2 * Math.PI : a;
  };
  const start = opening.loop.reduce((best, i, j, all) => bearing(i) < bearing(all[best]!) ? j : best, 0);
  const bank = [...opening.loop.slice(start), ...opening.loop.slice(0, start)];
  // The same expression as the rings of mould, a quarter turn on, so both rims match exactly.
  const around = Array.from({ length: shores }, (_, k) => {
    const a = ((k + shores / 4) % shores) * 2 * Math.PI / shores;
    return [Math.sin(a), Math.cos(a)] as const;
  });
  // Two rings round the lip over. Together with the rim they also take up every vertex left by the opening.
  const [lip, brim] = ([[1.06, .0018], [1.022, .0029]] as const).map(([reach, lift]) => around.map(([u, v]) => {
    const x = reach * wide * u, y = middle - reach * tall * v;
    return place(x, y, (opening.depth(x, y) ?? calm(x, y)) + lift);
  })) as [number[], number[]];
  const rim = around.map(([u, v]) => {
    const x = u * wide, y = middle - tall * v;
    return place(x, y, pool(x, y));
  });
  for (let i = 0, k = 0; i < bank.length || k < shores;) {
    const outer = bank[i % bank.length]!, inner = lip[k % shores]!;
    const ahead = i + 1 < bank.length ? bearing(bank[i + 1]!) : bearing(bank[0]!) + 2 * Math.PI;
    if (k === shores || (i < bank.length && ahead < (k + 1) * 2 * Math.PI / shores)) {
      skin.indices.push(outer, bank[++i % bank.length]!, inner);
    } else skin.indices.push(lip[++k % shores]!, inner, outer);
  }
  skin.join(lip, brim);
  skin.join(brim, rim);

  // Paint whole rows of the jaw. Ivory runs from the throat to the fold of the mouth and narrows towards
  // the cheeks. The colours belong to the mesh, so they follow the modelled lips from every side.
  const ink = s.skin(skin, moss).getAttribute("pigment"), tone = new THREE.Color();
  const stain = (i: number, colour: string, weight: number): void => {
    tone.set(olive).lerp(new THREE.Color(colour), weight);
    ink.setXYZ(i, tone.r, tone.g, tone.b);
  };
  for (const [first, colour, from, to, most] of [
    [face - 108, "#e2dfc0", .35, .9, .2], [face - 72, "#e2dfc0", .2, .75, .65], [face - 36, "#e2dfc0", .1, .6, .95],
    [face, "#e2dfc0", 0, .4, 1], [face + 36, "#e2dfc0", -.1, .25, 1], [face + 72, "#e2dfc0", -.15, .2, 1],
    [face + 108, "#454a33", 0, .45, 1],
  ] as const) {
    for (let j = 0; j < 36; j++) stain(first + j, colour, most * smoothstep(Math.cos(j * Math.PI / 18), from, to));
  }
  for (const i of rim) stain(i, "#76865c", 1);

  // Two small nostrils lie flat on the muzzle.
  for (const d of [-1, 1]) {
    mould(s, [[0, 1, 1], [.0011, 0, 0]], "#4b5138", 6, p => {
      const lift = p.y, x = .0175 * d + .0042 * p.x, y = .4525 - .0032 * p.z, u = x / .139;
      p.x = x;
      p.y = y;
      p.z = chest(head, x, y) + swell(u, Math.sqrt(1 - u * u), y) + .0004 + lift;
    });
  }

  // Rings are even in angle across the dome. The outermost one is the rim of the opening.
  const water = mould(s, [
    [0, 1, 1], [0, .96, .96], [0, .88, .88], [0, .76, .76], [0, .6, .6], [0, .41, .41], [0, .2, .2], [0, 0, 0],
  ], ["#9fd0c6", 15.375], shores, p => {
    p.x *= wide;
    p.y = middle - tall * p.z;
    p.z = pool(p.x, p.y);
  });
  // Deeper towards the top and the middle, where the belly shows through. Light gathers low and along the rim.
  const wet = water.getAttribute("position");
  dye(water, "#86bfb6", "#b4dfd3", i => {
    const b = (wet.getY(i) - middle) / tall, r = Math.hypot(wet.getX(i) / wide, b);
    return clamp(.5 - .4 * b + .22 * smoothstep(r, .7, 1) - .16 * bell(r, .45), 0, 1);
  });
  // Gold dots joined by straight threads. The seat gives every point its own place on a curved surface,
  // so nothing lifts off in profile.
  type Pair = readonly [number, number];
  const inlay = (seat: (a: number, b: number, lift: number) => Point, stars: readonly Pair[],
    links: readonly Pair[], steps: number, bead: readonly Row[]): void => {
    for (const [i, j] of links) {
      const [ax, ay] = stars[i]!, [bx, by] = stars[j]!;
      bough(s, Array.from({ length: steps + 1 }, (_, k): Bead =>
        [...seat(lerp(ax, bx, k / steps), lerp(ay, by, k / steps), .0008), .0012]), brass, 3, steps);
    }
    for (const [a, b] of stars) {
      mould(s, bead, brass, 6, p => {
        [p.x, p.y, p.z] = seat(a + p.x, b - p.z, p.y);
      });
    }
  };
  inlay((x, y, lift) => [x, y, pool(x, y) + lift],
    [[-.05, .24], [-.003, .249], [.031, .211], [.068, .224], [.048, .288], [.011, .187]],
    [[0, 1], [1, 2], [2, 3], [3, 4], [2, 5]], 3, [[-.001, .0043, .0043], [.0019, .0031, .0031], [.0032, 0, 0]]);

  for (const d of [-1, 1]) {
    // The eyes sit deep in the mounds, and low enough for the village camera to see the drowsy lid
    // beneath the raised front of the leaf. The lens is shallow, so the far one never leaves the cheek.
    const at: Point = [.08, .483, .1245], lens: Point = [.0385, .033, .015], slant = -.06;
    darkEye(s, d, at, lens, slant);
    heavyLid(s, d, at, lens, slant);
  }

  // A short, round tail. A slight waist at its root makes it grow out of the rump.
  mould(s, [
    [0, .024, .023], [.014, .0225, .0215], [.027, .0262, .025], [.042, .0275, .0262],
    [.056, .0215, .0205], [.0645, .011, .0105], [.067, 0, 0],
  ], moss, 16, p => {
    const along = p.y, up = p.z;
    p.y = .157 + .2 * along + .98 * up;
    p.z = -.098 - .98 * along + .2 * up;
  });

  // The leaf is a height field: a full, round dome, raised at the front and tipped a little towards the pole.
  // Eleven veins lie in shallow valleys between soft pillows. The angular grid bends with them.
  const hub = -.02, span = .247, veins = 11, step = 2 * Math.PI / veins;
  const bend = (g: number, k: number): number =>
    .04 * Math.sin(2 * g + .9) + .06 * k * Math.sin(3 * g + .4) + .055 * k * k * Math.sin(4 * g);
  // Distance from the hub, bearing on the bent grid, and true bearing.
  const locate = (x: number, z: number): [k: number, g: number, turn: number] => {
    const k = Math.hypot(x, z - hub) / span, turn = Math.atan2(x, z - hub);
    let g = turn;
    for (let i = 0; i < 12; i++) g = turn - bend(g, k);
    return [k, g, turn];
  };
  const crown = (x: number, z: number): number => {
    const [k, g, turn] = locate(x, z), q = k * k;
    return .552 + .082 * (1 - 1.05 * q + .05 * q * q) + .07 * x + .135 * (z - hub) - .004 * bell(k, .1)
      + .014 * k * Math.max(0, 1.15 - k) * Math.sin(veins / 2 * g) ** 2
      + q * (.006 * Math.sin(2 * turn + .7) + .0035 * Math.sin(3 * turn - 1));
  };
  const leafAt = (k: number, g: number): [x: number, z: number] => {
    const turn = g + bend(g, k);
    // The outline is a soft circle, with no teeth or notch.
    const r = span * k * (1 + (.012 * Math.sin(3 * turn + .6) + .008 * Math.sin(5 * turn + 2)) * k ** 3);
    return [r * Math.sin(turn), hub + r * Math.cos(turn)];
  };
  // The underside runs in to a ring just inside the skull, so the hat is a solid cushion that sits on the head.
  // The rim is a thick, waxy roll.
  const pad: Row[] = [
    [.546, .1, .096], [-.021, .95, .95], [-.0145, .988, .988], [-.0065, 1, 1], [-.0012, .98, .98], [0, .94, .94],
    [0, .86, .86], [0, .75, .75], [0, .62, .62], [0, .47, .47], [0, .31, .31], [0, .15, .15], [0, 0, 0],
  ];
  // The main veins are raised out of the leaf itself. A separate strip would shade the leaf beneath it to a black line.
  // Seven columns serve each vein: its crest, a foot on either side, and four across the pillow.
  // The feet close in as the vein thins, then spread evenly round the rim.
  const columns = 7, spokes = columns * veins;
  const vein = (k: number): number => .0048 * (1 - .55 * k) * (1 - smoothstep(k, .8, .935));
  const foot = (k: number): number =>
    lerp(Math.min(.3 * step, .0062 * (1 - .62 * k) / (span * Math.max(k, .001))), step / columns, smoothstep(k, .88, 1));
  const leaf = mould(s, pad, ["#8a9f6d", 15.125], spokes, (p, u, v, row) => {
    if (row === 0) return;
    const k = Math.hypot(p.x, p.z), w = foot(k);
    const j = (Math.round(Math.atan2(u, v) / (2 * Math.PI) * spokes) + spokes) % spokes, c = j % columns;
    const [x, z] = leafAt(k, Math.floor(j / columns) * step + (c ? w + (step - 2 * w) * (c - 1) / (columns - 2) : 0));
    p.x = x;
    p.y += crown(x, z) + (c ? 0 : vein(k));
    p.z = z;
  });
  // Pale crests between slightly deeper feet carry the drawing of the veins at village scale.
  const wax = leaf.getAttribute("pigment");
  for (let i = 0; i < wax.count; i++) {
    const c = i % spokes % columns, k = pad[Math.floor(i / spokes)]![1];
    if (i < 5 * spokes || (c > 1 && c < columns - 1)) continue;
    tone.set("#8a9f6d").lerp(new THREE.Color(c ? "#7a9060" : "#abbd8c"), vein(k) / vein(0));
    wax.setXYZ(i, tone.r, tone.g, tone.b);
  }
  // The height of a vein at any place, so gold thread can pass over it.
  const ridge = (x: number, z: number): number => {
    const [k, g] = locate(x, z);
    return vein(k) * Math.max(0, 1 - Math.abs(g - step * Math.round(g / step)) / foot(k));
  };
  // Side veins start inside a main vein and thin towards the rim. Their edges rest just above the leaf,
  // because a buried edge would bake to a dark outline.
  const ribs = new Surface();
  const rib = (path: readonly Pair[], width: number, height: number): void => {
    const line = path.map(([k, g]) => leafAt(k, g));
    let previous: number[] = [];
    for (const [i, [x, z]] of line.entries()) {
      const a = line[Math.max(0, i - 1)]!, b = line[Math.min(line.length - 1, i + 1)]!;
      const tx = b[0] - a[0], tz = b[1] - a[1], fade = 1 - i / (line.length - 1);
      const w = width * (.25 + .75 * fade) / Math.hypot(tx, tz);
      const flank = (side: number): number => {
        const px = x - side * w * tz, pz = z + side * w * tx;
        return ribs.point(px, crown(px, pz) + .0005, pz);
      };
      const row = [flank(-1), ribs.point(x, crown(x, z) + height * (.3 + .7 * fade ** .7), z), flank(1)];
      if (i) ribs.join(previous, row, false);
      previous = row;
    }
  };
  for (let i = 0; i < veins; i++) {
    // Three branches leave on alternate sides. Each one opens quickly, then runs out beside its vein.
    const first = i % 2 ? 1 : -1, drift = .04 * Math.sin(1.9 * i);
    for (const [side, from, to, reach, width] of [
      [first, .36 + drift, .9, .2, .0038], [-first, .51 - drift, .92, .17, .0035], [first, .69 + drift, .93, .075, .0027],
    ] as const) {
      rib([0, 1 / 3, 2 / 3, 1].map((t): Pair =>
        [lerp(from, to, t), i * step + side * reach * t * (1.35 - .35 * t)]), width, .8 * width);
    }
  }
  s.skin(ribs, ["#a0b381", 15.125]);

  // Constellations of the painting, as positions across and forwards on the leaf.
  for (const chain of [
    [[-.165, .084], [-.119, .092], [-.113, .055]],
    [[-.083, .18], [-.056, .153], [-.025, .12], [-.065, .1]],
    [[.079, .048], [.097, .03], [.119, .058], [.142, .08]],
    [[.1, -.082], [.09, -.105], [.117, -.119], [.173, -.138]],
    [[-.105, -.112], [-.131, -.095], [-.155, -.125]],
  ] as [number, number][][]) {
    inlay((x, back, lift) => [x, crown(x, -back) + ridge(x, -back) + lift + .0007, -back],
      chain.map(([x, z]): Pair => [x, -z]), chain.slice(1).map((_, i): Pair => [i, i + 1]), 3,
      [[-.0015, .0043, .0043], [.0026, 0, 0]]);
  }

  // Both arms hang loose from low shoulders, slim at the wrist and fuller at the palm.
  const arm: Row[] = [
    [.133, 0, 0, .021, .1315], [.1358, .0115, .0145, .021, .1315], [.1425, .0186, .023, .0205, .1318],
    [.153, .0224, .0274, .0185, .132], [.166, .0231, .0271, .0152, .1318], [.181, .0215, .0243, .0115, .131],
    [.2, .0209, .0232, .0075, .1302], [.22, .0217, .0239, .004, .1288], [.24, .0234, .0255, .0005, .1266],
    [.261, .025, .027, -.002, .1234], [.282, .0258, .0278, -.003, .1185], [.3, .0249, .0268, -.003, .113],
    // A rounded shoulder closes over the top of the arm without a corner.
    [.3145, .0217, .0237, -.0028, .107], [.326, .0148, .0165, -.0025, .1005], [.332, 0, 0, -.002, .0955],
  ];
  for (const d of [-1, 1]) {
    mould(s, arm, moss, 14, undefined, d);
    // Three short fingers overlap from the palm down, so only shallow clefts part them. The outer two are shorter.
    for (const i of [-1, 0, 1]) {
      const up = .003 * Math.abs(i);
      bough(s, [[.1318 * d, .153, .0195 + .0125 * i, .0098], [.1318 * d, .1415, .0205 + .0152 * i, .0102],
        [.1302 * d, .131 + .6 * up, .022 + .0158 * i, .0091], [.1284 * d, .1245 + up, .0228 + .0156 * i, .0062],
        [.1274 * d, .1215 + up, .023 + .0155 * i, 0]], moss, 7, 4);
    }
    // A small thumb rests against the front of the palm.
    bough(s, [[.1235 * d, .17, .03, .0072], [.1185 * d, .1595, .0385, .0078], [.1168 * d, .1505, .0425, .0064],
      [.1172 * d, .1445, .043, 0]], moss, 6, 4);
    // Three plump toes share the hip of their leg, so they stay with the foot through a stride.
    s.limb([.07 * d, .132, 0], d, () => {
      for (const i of [-1, 0, 1]) {
        const back = .005 * Math.abs(i);
        // The roots gather inside the instep, so the clefts run up the foot and fade.
        bough(s, [[d * (.0735 + .0135 * i), .0165, .027, .0112], [d * (.075 + .0185 * i), .0145, .0445 - back, .0128],
          [d * (.0762 + .0205 * i), .0131, .0595 - back, .0121], [d * (.0765 + .0212 * i), .0105, .0715 - back, .0081],
          [d * (.0765 + .0212 * i), .0094, .0768 - back, 0]], moss, 7, 5);
      }
    });
  }

  // The pole hangs from the strap, clear of the right hand. Its high end rests on the water and its low end
  // reaches further forward than the belly, so pole and drop both show in profile.
  // Along runs from its low end to its high end.
  const low = new THREE.Vector3(-.182, .18, .162);
  const axis = new THREE.Vector3(-.06, .268, .142).sub(low).normalize();
  const across = new THREE.Vector3(axis.y, -axis.x, 0).normalize(), out = across.clone().cross(axis);
  const pole = (along: number, x: number, z: number): Point => [
    low.x + along * axis.x + x * across.x + z * out.x,
    low.y + along * axis.y + x * across.y + z * out.y,
    low.z + along * axis.z + x * across.z + z * out.z,
  ];
  const alongPole = (p: Dot): void => { [p.x, p.y, p.z] = pole(p.y, p.x, p.z); };
  // Round sections, as a place along the pole and a radius.
  const turnedRows = (rows: readonly Pair[]): Row[] => rows.map(([y, r]): Row => [y, r, r]);
  // Whittled wood, never quite round, with one knuckle. The high end is hollowed to take the strap.
  mould(s, turnedRows([
    [-.006, 0], [-.005, .0078], [-.0015, .0102], [.022, .0104], [.046, .0097], [.0635, .0099], [.0685, .0117],
    [.074, .0119], [.079, .0102], [.104, .0101], [.132, .0108], [.157, .0114], [.1632, .01], [.1625, .0073], [.156, 0],
  ]), ["#b98c58", 15.25], 10, (p, u, v, row) => {
    const k = 1 + .035 * Math.sin(3 * Math.atan2(u, v) + .5 * row);
    p.x *= k;
    p.z *= k;
    alongPole(p);
  }, 1, (x, y, z) => {
    const along = (x - low.x) * axis.x + (y - low.y) * axis.y + (z - low.z) * axis.z;
    return 1 - .2 * bell(along - .0645, .006) - .16 * bell(along - .079, .005) - .3 * smoothstep(along, .159, .1632);
  });
  // Three turns of cord hold the drop. A single broader turn beyond the knuckle holds the lower end of the strap.
  mould(s, turnedRows([
    [.0005, .0092], [.0035, .0134], [.007, .012], [.0105, .0138], [.014, .012], [.0175, .0134], [.0205, .0092],
  ]), cord, 10, alongPole);
  mould(s, turnedRows([[.0832, .0092], [.0862, .0138], [.09, .015], [.0938, .0138], [.0968, .0092]]), cord, 10, alongPole);

  // The strap leaves the hollow of the high end, lies over the top of the water, turns over the left shoulder
  // and runs down the whole back to the right hip. It passes under the arm and comes straight forward to the pole,
  // where the pole itself crosses the hip, so the front view hides most of that span.
  const thick = .0066, rest = .0044;
  const over = (x: number, y: number): Bead => [x, y, pool(x, y) + .006, thick];
  // Read the relaxed skin itself, between its own columns and rows, so the cord touches the body all the way.
  const wrap = (y: number, degrees: number): Bead => {
    const column = Math.floor(degrees / 10), f = degrees / 10 - column, turn = degrees * Math.PI / 180;
    const on = (row: number, axis: number): number => {
      const ring = girdle + 36 * row;
      return lerp(flesh[3 * (ring + column % 36) + axis]!, flesh[3 * (ring + (column + 1) % 36) + axis]!, f);
    };
    let row = 0;
    while (row < torso.length - 2 && on(row + 1, 1) < y) row++;
    const t = (y - on(row, 1)) / (on(row + 1, 1) - on(row, 1));
    return [lerp(on(row, 0), on(row + 1, 0), t) + rest * Math.sin(turn), y,
      lerp(on(row, 2), on(row + 1, 2), t) + rest * Math.cos(turn), thick];
  };
  bough(s, [
    [...pole(.15, 0, 0), thick], [...pole(.176, 0, .001), thick], over(-.018, .3), over(.002, .317), over(.0155, .325),
    wrap(.3355, 30), wrap(.341, 47), wrap(.344, 66), wrap(.345, 88), wrap(.341, 112), wrap(.331, 134),
    wrap(.314, 154), wrap(.293, 173), wrap(.27, 192), wrap(.247, 211), wrap(.226, 230), wrap(.21, 250),
    wrap(.2035, 270), wrap(.207, 284), [-.1215, .2165, .098, thick], [...pole(.09, 0, -.007), thick],
  ], cord, 7, 40);

  // A mint drop hangs below the knot. Both ends of its line are hidden, in the pole and in its neck.
  // Its weight sits low: a full, round base and a long, slightly hollow neck.
  const hang = (rows: readonly Pair[]): Row[] => rows.map(([y, r]): Row => [y, r, r, .1606, -.1738]);
  mould(s, hang([[.158, .0032], [.186, .0032]]), cord, 5);
  mould(s, hang([[.154, .0082], [.1568, .0118], [.1602, .0126], [.1636, .0108], [.1662, .006]]), cord, 8);
  const drop = mould(s, hang([
    [.0725, 0], [.0743, .0088], [.079, .0176], [.0868, .0259], [.0968, .032], [.108, .0346], [.119, .0337],
    [.1298, .0294], [.1395, .0228], [.1475, .016], [.1545, .0103], [.161, .0066], [.166, 0],
  ]), ["#93cfc8", 15.375], 16);
  // Light passes down through the neck and gathers in the base.
  const fall = drop.getAttribute("position");
  dye(drop, "#b4e0d6", "#78b5b0", i => smoothstep(fall.getY(i), .08, .158));
}
