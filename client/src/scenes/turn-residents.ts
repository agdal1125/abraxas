import * as THREE from "three";
import { type Sculpt, Surface } from "./turn-rig";

type Paint = string | [string, number];
type Point = [number, number, number];
type Bead = [x: number, y: number, z: number, radius: number];
type Dot = { x: number; y: number; z: number };
type Row = [height: number, halfWidth: number, halfDepth: number, forward?: number, right?: number];
type Step = [height: number, x: number, z: number, halfWidth: number, halfLength: number, toe: number];

const brass: [string, number] = ["#eeb260", 4];
const cord: [string, number] = ["#f6dfb0", 1.25];
const bell = (x: number, width: number): number => Math.exp(-((x / width) ** 2));

// Closed cross sections with an optional tonal wash. A zero-width row is a shared tip.
function mould(s: Sculpt, profile: readonly Row[], paint: Paint, sides: number,
  shape?: (p: Dot, u: number, v: number, row: number) => void, side = 1,
  shade?: (x: number, y: number, z: number) => number): void {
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
  if (!shade) return;
  const at = skin.getAttribute("position"), ink = skin.getAttribute("pigment");
  for (let i = 0; i < at.count; i++) {
    const k = shade(at.getX(i), at.getY(i), at.getZ(i));
    ink.setXYZ(i, ink.getX(i) * k, ink.getY(i) * k, ink.getZ(i) * k);
  }
}

// A swelling limb or twig along a curve. Radii are splined too, so joints have no conical breaks.
function bough(s: Sculpt, points: readonly Bead[], paint: Paint, sides: number, steps: number, knot = 0): void {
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
      const angle = j * 2 * Math.PI / sides, u = r * Math.sin(angle), v = -r * Math.cos(angle);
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
function charm(s: Sculpt, at: Point, size: number, yaw = 0, paint: Paint = ["#ffdc82", 1.25], lean = 0): void {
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
  s.skin(mesh, paint);
}

// Trace the upper rim in the same tilted space as Sculpt.eye. Outer corners taper away.
function lidArc(d: number, at: Point, radii: Point, slant: number, width: number): Bead[] {
  return [.06, .27, .5, .73, .94].map(k => {
    const c = Math.cos(Math.PI * k), h = Math.sin(Math.PI * k);
    const x = 1.01 * radii[0] * c, z = .25 * radii[2];
    const y = 1.01 * radii[1] * (h * (1 - .18 * c * c) + slant * c + .15 * c * c);
    const depth = -.389 * y + .921 * z;
    return [d * (at[0] + .932 * x + .362 * depth), at[1] + .921 * y + .389 * z,
      at[2] - .362 * x + .932 * depth, width * h];
  });
}

function gaze(s: Sculpt, d: number, at: Point, radii: Point, iris: Parameters<Sculpt["eye"]>[2], slant: number, ink: string): void {
  const lash = s.eye([d * at[0], at[1], at[2]], radii, iris, slant);
  s.curl(lidArc(d, at, radii, slant, .0031), ink, 4, lash);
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
  const moss: Paint = ["#73902d", 14.125], fingertips: Paint = ["#eba28c", 14.375];
  const skin = new Surface();
  const waist = legs(skin, [
    [0, .069, .017, .033, .044, .35], [.008, .07, .019, .037, .049, .65],
    [.019, .07, .016, .036, .045, .5], [.032, .069, .002, .032, .035, .1],
    [.053, .068, -.004, .038, .04, 0], [.077, .066, -.005, .047, .051, 0], [.1, .063, -.004, .053, .062, 0],
  ], .103, [.119, .143, .093], [.068, .15]);
  const torso: Row[] = [
    [.166, .125, .102], [.194, .125, .108, .004], [.224, .118, .106, .007],
    [.257, .105, .096, .006], [.29, .09, .083, .004], [.322, .076, .068, .004],
    [.35, .058, .054, .01], [.376, 0, 0, .02],
  ];
  trunk(skin, waist, torso, (p, _, v) => { p.z += .006 * Math.max(0, v) ** 2 * bell(p.y - .186, .04); });
  skin.relax(.046, 1);
  s.skin(skin, moss);

  // Seat straps, cord and stars on the chest itself, lifted along its normal.
  const front = (x: number, y: number): number =>
    chest(torso, x, y) + .006 * (1 - (x / .124) ** 2) * bell(y - .186, .04);
  const rest = (x: number, y: number, lift: number): { at: Point; yaw: number; lean: number } => {
    const h = .008;
    const nx = (front(x - h, y) - front(x + h, y)) / (2 * h), ny = (front(x, y - h) - front(x, y + h)) / (2 * h);
    const n = Math.hypot(nx, ny, 1);
    return { at: [x + lift * nx / n, y + lift * ny / n, front(x, y) + lift / n], yaw: Math.atan2(nx, 1), lean: Math.asin(ny / n) };
  };
  const pin = (x: number, y: number, size: number, lift = .007): void => {
    const { at, yaw, lean } = rest(x, y, lift);
    charm(s, at, size, yaw, undefined, lean);
  };

  // Low, wide cheeks and a short muzzle. The forehead rolls back above shallow sockets.
  mould(s, [
    [.349, 0, 0, .032], [.354, .052, .05, .034], [.366, .098, .084, .034],
    [.383, .129, .107, .033], [.402, .146, .121, .032], [.42, .154, .129, .03],
    [.438, .156, .131, .028], [.458, .153, .13, .026], [.48, .148, .127, .023],
    [.503, .139, .122, .02], [.526, .125, .112, .016], [.548, .104, .096, .013],
    [.567, .075, .072, .011], [.58, .042, .042, .01], [.587, 0, 0, .01],
  ], ["#7f9c34", 14.25], 32, (p, u, v) => {
    if (v <= 0) { p.z -= .014 * v; return; }
    const y = p.y;
    p.z += .028 * bell(y - .433, .03) * v ** 12;
    p.z -= .01 * bell(Math.abs(u) - .46, .2) * bell(y - .477, .034);
    p.z += .004 * bell(Math.abs(u) - .5, .2) * bell(y - .527, .014);
  });
  mould(s, [
    [.434, 0, 0, .177], [.439, .008, .008, .18], [.447, .0155, .011, .18],
    [.453, .0145, .009, .178], [.457, 0, 0, .173],
  ], "#ee8587", 12);

  for (const d of [-1, 1]) {
    // A veined leaf forms the back of the ear and rolls over into a thick lip.
    const unfurl = (p: Dot, u: number, v: number): void => {
      const tip = Math.max(0, -v), r2 = p.x * p.x + p.z * p.z;
      const x = .112 * p.x * (1 - .2 * tip * tip), y = -.132 * p.z * (1 + .07 * tip ** 8);
      const depth = p.y + .012 * Math.max(0, -u) * r2;
      p.x = .193 + x + .15 * y;
      p.y = .524 + y - .02 * x;
      p.z = -.018 + depth + .06 * x - .06 * y;
    };
    mould(s, [
      [-.044, 0, 0], [-.036, .45, .45], [-.024, .8, .8], [-.011, .94, .94],
      [.003, 1, 1], [.01, .975, .975], [.011, .92, .92], [.006, .87, .87],
    ], ["#739a2b", 14], 32, unfurl, d);
    mould(s, [[.006, .87, .87], [-.006, .76, .76], [-.018, .5, .5], [-.024, 0, 0]],
      ["#f5a88a", 14.375], 32, unfurl, d,
      (x, y) => .7 + .34 * Math.min(1, Math.hypot((Math.abs(x) - .193) / .1, (y - .524) / .118)));
    gaze(s, d, [.069, .48, .133], [.036, .038, .015], "amber", .02, "#2b2110");
    bough(s, [[.047 * d, .529, .115, 0], [.068 * d, .537, .102, .0034], [.089 * d, .53, .091, 0]], "#52652a", 4, 5);

    mould(s, [
      [.152, 0, 0, .044, .136], [.163, .02, .021, .044, .137], [.182, .029, .03, .037, .138],
      [.207, .034, .036, .026, .136], [.236, .034, .038, .014, .128], [.265, .033, .038, .006, .117],
      [.292, .031, .036, .002, .101], [.314, .025, .031, .001, .082], [.33, 0, 0, 0, .06],
    ], moss, 14, undefined, d);
    mould(s, [[.142, 0, 0, .047, .137], [.148, .014, .014, .047, .137], [.162, .018, .018, .045, .137], [.176, .014, .014, .041, .137]],
      fingertips, 9, undefined, d);
    for (let i = -1; i <= 1; i++) {
      bough(s, [[d * (.137 + .009 * i), .158, .05, .0075], [d * (.136 + .012 * i), .143 + .002 * i * i, .058, .0075],
        [d * (.134 + .012 * i), .131 + .004 * i * i, .058, 0]], fingertips, 5, 4);
    }

    // Worn timber with eased corners. Cord wraps the grips near the top of each rail.
    const tilt = (y: number): number => -.116 + .1 * (y - .262);
    mould(s, [
      [.113, 0, 0], [.117, .0078, .0095], [.124, .0098, .0118],
      [.396, .0088, .0108], [.403, .007, .009], [.407, 0, 0],
    ], "#9c5a30", 8, (p, u, v) => {
      const k = Math.max(Math.abs(u), Math.abs(v), .5) ** -.6;
      p.x = .057 + p.x * k + .002 * Math.sin(p.y * 21);
      p.z = tilt(p.y) + p.z * k;
    }, d);
    mould(s, [[.334, .009, .011], [.338, .0145, .0165], [.37, .014, .016], [.374, .009, .011]], cord, 8,
      p => { p.x += .057 + .002 * Math.sin(p.y * 21); p.z += tilt(p.y); }, d);
    // Each strap is a whole loop: over the shoulder, down the chest, under the sleeve and back to the rail.
    const strap = ([[.071, .3], [.074, .268], [.086, .24], [.104, .222]] as const).map(([x, y]): Bead => {
      const { at } = rest(x, y, .003);
      return [d * at[0], at[1], at[2], .007];
    });
    bough(s, [[.057 * d, .31, -.108, .008], [.07 * d, .326, -.052, .0075], [.08 * d, .328, -.004, .0075],
      [.078 * d, .316, .031, .0072], ...strap, [.122 * d, .213, .012, .007], [.111 * d, .208, -.045, .007],
      [.082 * d, .203, -.08, .007], [.057 * d, .197, -.119, .007]], "#7c4a2c", 6, 16);

    // The outer stars button both cords to the strap, so they ride above the leather.
    pin(.071 * d, .3, .014, .0115);
    pin(.037 * d, .27, .016);
    pin(.086 * d, .24, .0135, .0115);
    pin(.056 * d, .22, .015);
  }
  // Two loose swags hang between the straps, inside both sleeves. Their ends are buried in the leather.
  const swag = (half: readonly (readonly [number, number])[]): void => {
    const span = [...half.map(([x, y]) => [-x, y] as const), ...half.slice(0, -1).reverse()];
    s.curl(span.map(([x, y]): Bead => [...rest(x, y, .0035).at, .003]), brass, 4);
  };
  swag([[.071, .3], [.037, .27], [0, .258]]);
  swag([[.086, .24], [.056, .22], [.029, .209], [0, .205]]);
  pin(0, .257, .02);
  pin(0, .203, .017);

  const shoot: Paint = ["#a3bd4c", 0];
  bough(s, [[0, .572, .012, .006], [.002, .6, .015, .0045], [.001, .622, .016, .003]], shoot, 5, 4);
  leaflet(s, [.001, .608, .015], [-.007, .062, -.007], .0145, shoot, 8, .005);
  leaflet(s, [.001, .6, .015], [-.043, .034, .006], .014, shoot, 8, .005);
  leaflet(s, [.002, .594, .015], [.036, .028, .008], .012, shoot, 8, .004);
  for (let i = 0; i < 5; i++) {
    const y = .148 + i * .056;
    s.taper([0, y, -.116 + .1 * (y - .262)], .0065, .0065, .146, 1, "#b97a45", [0, 0, 1.571], 7);
  }
  s.limb([0, .14, -.073], 1, () => {
    bough(s, [[0, .14, -.067, .015], [.03, .083, -.127, .0125], [.103, .056, -.156, .0105],
      [.192, .069, -.189, .008], [.227, .126, -.186, .006], [.211, .19, -.153, .0035], [.19, .206, -.126, 0]], fingertips, 8, 16);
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

// The gliding membrane at rest: a gathered fold on the flank, with every border sunk below the fur.
// It ends above the moving part of the thigh, so a stride never pulls the leg out of it.
function flankFold(s: Sculpt, body: readonly Row[], d: number): void {
  const mesh = new Surface(), columns = 9;
  const rows = [[.127, 0], [.14, .5], [.156, .87], [.176, 1], [.2, .9], [.226, .65], [.256, .32], [.286, 0]] as const;
  const swell = (j: number): number => Math.sin(Math.PI * (j / (columns - 1)) ** 1.25);
  let previous: number[] = [];
  for (const [row, [y, full]] of rows.entries()) {
    let i = 0;
    while (i < body.length - 2 && body[i + 1]![0] < y) i++;
    const low = body[i]!, high = body[i + 1]!, t = (y - low[0]) / (high[0] - low[0]);
    const rx = low[1] + (high[1] - low[1]) * t, rz = low[2] + (high[2] - low[2]) * t;
    const z = (low[3] ?? 0) + ((high[3] ?? 0) - (low[3] ?? 0)) * t;
    const ring = Array.from({ length: columns }, (_, j) => {
      const k = j / (columns - 1), a = 1.28 + 1.25 * k, u = Math.sin(a), v = Math.cos(a);
      const lift = -.009 + full * (.025 * swell(j) + .0025 * Math.sin(3 * Math.PI * k));
      const nx = u / rx, nz = v / rz, n = Math.hypot(nx, nz);
      return mesh.point(d * (rx * u + lift * nx / n), y, z + rz * v + lift * nz / n);
    });
    if (row) mesh.join(previous, ring, false);
    previous = ring;
  }
  if (d < 0) mesh.indices.reverse();
  // Only the crest catches the warm mauve of the lining. The borders fade into the coat.
  dye(s.skin(mesh, ["#3a3867", 2.046875]), "#3a3867", "#94707f",
    i => .8 * (rows[Math.floor(i / columns)]![1] * swell(i % columns)) ** 2);
}

function archiveCloak(s: Sculpt): void {
  // One folded membrane from collar to hem. Each row is cut to clear the sleeve at its height:
  // fall, height, half width, front depth, back depth, centre, and the angle of the front opening.
  // The opening sweeps round the shoulder, then drops almost straight behind the forearm.
  const cut = [
    [0, .423, .058, .062, .062, .016, .62], [.14, .392, .082, .082, .084, .006, .66],
    [.3, .362, .108, .109, .112, 0, .72], [.46, .33, .131, .125, .12, -.002, .857],
    [.62, .296, .157, .181, .13, -.002, 1.101], [.77, .262, .173, .233, .138, -.004, 1.266],
    [.9, .232, .183, .25, .14, -.008, 1.337], [1, .205, .184, .256, .132, -.012, 1.39],
  ] as const;
  const velvet = new Surface(), lining = new Surface(), edge = new Surface();
  const drape = (mesh: Surface, k: number, row: number, inset: number): number => {
    const [t, height, side, ahead, behind, centre, open] = cut[row]!;
    const a = open + 2 * (Math.PI - open) * k, around = Math.min(a, 2 * Math.PI - a);
    const fold = .0045 * Math.cos(9 * a) * t ** 1.5 - inset, c = Math.cos(a);
    // The wing tip points down just behind the opening, which rounds the corner of the cloth.
    // A longer lobe follows the spine and curls in ahead of the plume.
    const tip = bell(around - open - .22, .3), lobe = bell(Math.PI - around, .85);
    return mesh.point((side + fold) * Math.sin(a), height - .022 * tip * t ** 4 - .034 * lobe * t * t - inset,
      centre + ((c > 0 ? ahead : behind) + fold) * c);
  };
  const arc = (mesh: Surface, row: number, inset: number): number[] =>
    Array.from({ length: 33 }, (_, j) => drape(mesh, j / 32, row, inset));
  const hem = cut.length - 1;
  let outer = arc(velvet, 0, 0), inner: number[] | undefined;
  for (let row = 1; row <= hem; row++) {
    const front = arc(velvet, row, 0), back = arc(lining, row, .005);
    velvet.join(front, outer, false);
    if (inner) lining.join(inner, back, false);
    outer = front;
    inner = back;
  }
  edge.join(arc(edge, hem, .005), arc(edge, hem, 0), false);
  for (const k of [0, 1]) {
    const seam = cut.map((_, row) => drape(edge, k, row, 0)), inside = cut.map((_, row) => drape(edge, k, row, .005));
    if (k) edge.join(seam, inside, false);
    else edge.join(inside, seam, false);
  }
  s.skin(velvet, ["#333264", 2]);
  // Apricot at the front opening sinks to night plum behind the body.
  dye(s.skin(lining, ["#3d2c58", 2.046875]), "#3d2c58", "#dc8f68", i => bell(Math.min(i % 33, 32 - i % 33), 6));
  s.skin(edge, ["#b9745c", 2.046875]);
}

// Unshared corners give each cut face its own reflection.
function crystal(s: Sculpt, at: Point, radii: Point, paint: Paint): void {
  const mesh = new Surface(), sides = 7;
  const rings = [[-.64, .76], [.06, 1], [.64, .73]] as const;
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
  s.skin(mesh, paint);
}

export function archive(s: Sculpt): void {
  const navy: Paint = ["#394071", 2.25], pelt: Paint = ["#383d70", 2.046875], horn: Paint = "#795a43";
  const skin = new Surface();
  // Round haunches narrow sharply to small dark feet.
  const waist = legs(skin, [
    [0, .066, .018, .03, .042, .35], [.008, .066, .02, .034, .047, .65], [.018, .066, .015, .031, .041, .45],
    [.034, .067, -.004, .024, .027, 0], [.055, .067, -.009, .033, .037, 0],
    [.078, .069, -.008, .053, .058, 0], [.1, .068, -.006, .062, .071, 0],
  ], .1, [.132, .143, .108], [.063, .15]);
  const torso: Row[] = [
    [.17, .137, .121, -.008], [.202, .133, .121, -.012], [.238, .119, .112, -.009],
    [.276, .1, .096, -.002], [.312, .083, .078, .006], [.35, .066, .062, .014],
    [.385, .054, .056, .022], [.41, 0, 0, .028],
  ];
  trunk(skin, waist, torso);
  skin.relax(.046, 1);
  s.skin(skin, navy);
  s.limb([0, .149, -.066], 1, () => {
    // A full squirrel plume leaves from under the back lobe and stands clear of the cloak.
    bough(s, [[0, .135, -.085, .022], [.004, .102, -.148, .046], [.014, .108, -.218, .066], [.026, .158, -.268, .074],
      [.034, .218, -.276, .066], [.032, .262, -.256, .044], [.028, .286, -.23, 0]], ["#35336a", 2.046875], 14, 12);
  }, "wag");
  archiveCloak(s);

  // Pointed locks lie over the collar and lengthen down the pale chest.
  mould(s, [
    [.366, .068, .068, 0], [.358, .102, .106, -.002], [.386, .09, .095, .004], [.41, .066, .07, .014], [.426, 0, 0, .024],
  ], navy, 28, (p, u, v, row) => {
    if (row !== 1) return;
    const lock = Math.cos(14 * Math.atan2(u, v)), front = Math.max(0, v) ** 3;
    p.x *= 1 + .045 * lock;
    p.z *= 1 + .045 * lock;
    p.y -= .008 * lock + .018 * front;
  });

  mould(s, [
    [.383, 0, 0, .034], [.388, .055, .054, .036], [.4, .102, .088, .036], [.418, .137, .11, .034],
    [.44, .156, .122, .031], [.465, .161, .127, .028], [.49, .158, .128, .024], [.515, .151, .126, .02],
    [.54, .139, .12, .016], [.565, .121, .108, .013], [.588, .097, .09, .011],
    [.607, .067, .064, .01], [.62, .036, .036, .01], [.627, 0, 0, .01],
  ], ["#39447c", 2.375], 36, (p, u, v) => {
    if (v <= 0) return;
    const y = p.y;
    p.z += .032 * bell(y - .447, .027) * v ** 12;
    p.z -= .01 * bell(Math.abs(u) - .5, .2) * bell(y - .503, .034);
    // Full cheeks turn back early, so the navy coat frames the pale mask.
    p.z -= .025 * v * bell(Math.abs(u) - .88, .11) * bell(y - .47, .05);
    // A quiet brow above the lens gives the gaze weight without closing the eye.
    p.z += .006 * bell(Math.abs(u) - .43, .19) * bell(y - .556, .016);
  });
  mould(s, [
    [.452, 0, 0, .181], [.457, .008, .008, .183], [.465, .0155, .011, .182], [.471, .013, .008, .179], [.475, 0, 0, .173],
  ], ["#cf8478", 14.375], 10);

  for (const d of [-1, 1]) {
    gaze(s, d, [.075, .507, .129], [.036, .039, .016], "bronze", .09, "#17152c");
    flankFold(s, [[.125, .127, .09, -.003], [.149, .132, .106], ...torso], d);
    // A tall oval ear gathers towards its tip. The furred back rolls over a separate apricot hollow,
    // which opens outwards and a little upwards for the village camera.
    const ear = (p: Dot): void => {
      const top = Math.max(0, -p.z), root = Math.max(0, p.z), depth = p.y;
      const x = .036 * p.x * (1 - .3 * top * top - .12 * root * root), y = -.062 * p.z * (1 + .05 * top ** 8);
      p.x = .134 + .969 * x + .247 * y;
      p.y = .61 + .969 * y - .247 * x;
      p.z = -.004 + depth - .26 * x - .14 * y;
    };
    mould(s, [
      [-.029, 0, 0], [-.025, .5, .5], [-.014, .84, .84], [-.001, .985, .985],
      [.006, 1, 1], [.011, .95, .95], [.009, .86, .86], [.003, .79, .79],
    ], ["#39447c", 2.375], 18, ear, d);
    mould(s, [[.003, .79, .79], [-.006, .62, .62], [-.012, .35, .35], [-.014, 0, 0]],
      ["#f6ad78", 14.375], 18, ear, d,
      (x, y) => .72 + .32 * Math.min(1, Math.hypot((Math.abs(x) - .134) / .029, (y - .61) / .05)));
    bough(s, [[.056 * d, .592, .012, .0145], [.065 * d, .64, .002, .011], [.087 * d, .684, -.01, .0088],
      [.099 * d, .715, -.02, .0062], [.121 * d, .746, -.02, 0]], horn, 6, 8, .09);
    bough(s, [[.068 * d, .65, -.001, .0075], [.055 * d, .682, .011, .005], [.058 * d, .705, .018, 0]], horn, 5, 4);
    bough(s, [[.085 * d, .679, -.008, .008], [.121 * d, .701, -.002, .0055], [.149 * d, .728, -.004, 0]], horn, 5, 4);
    bough(s, [[.117 * d, .698, -.003, .0055], [.139 * d, .7, .008, .0038], [.158 * d, .712, .011, 0]], horn, 5, 4);
    // Two short, hair-thin whiskers end inside the outline of the cheek.
    for (const i of [-1, 1]) {
      bough(s, [[.047 * d, .449 + .004 * i, .16, .0011], [.09 * d, .447 + .008 * i, .152, .0009],
        [.13 * d, .443 + .013 * i, .126, 0]], "#b5acbc", 3, 4);
    }

    bough(s, [[.066 * d, .345, .03, .024], [.1 * d, .315, .045, .029], [.119 * d, .27, .07, .03],
      [.113 * d, .236, .112, .026], [.09 * d, .226, .138, .021], [.078 * d, .226, .15, 0]], pelt, 10, 9);
    for (let i = 0; i < 3; i++) {
      // Each finger follows the ellipse of the stone at its own height.
      const y = .211 + .0165 * i, girth = Math.sqrt(1 - ((y - .258) / .084) ** 2);
      const wrap = (a: number, r: number, lift: number): Bead =>
        [d * (.07 * girth + .006) * Math.cos(a), y + lift, .143 + (.054 * girth + .006) * Math.sin(a), r];
      bough(s, [wrap(-.15, .0105, 0), wrap(.4, .009, .001), wrap(.8, .008, .003), wrap(1, 0, .004)], ["#292a4c", 2.046875], 5, 5);
    }
  }
  crystal(s, [0, .258, .143], [.07, .084, .054], ["#b99aee", 2.1875]);
  const glow: Paint = ["#ffd98a", 3];
  charm(s, [.004, .276, .195], .021, 0, glow);
  charm(s, [-.028, .246, .19], .0125, -.3, glow);
  charm(s, [.029, .239, .189], .01, .3, glow);
  charm(s, [.002, .219, .187], .011, 0, glow);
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

// The tilted space of Sculpt.eye: across and up in lens radii, and depth along the axis of the lens.
// The height above the line of closure is lidRise, which the shader removes during a blink.
function eyeSpace(d: number, at: Point, lens: Point, slant: number): (a: number, b: number, z: number) => Point {
  return (a, b, z) => {
    const x = lens[0] * a, y = lens[1] * (b * (1 - .18 * a * a) + slant * a + .15 * a * a);
    const out = -.389 * y + .921 * z;
    return [d * (at[0] + .932 * x + .362 * out), at[1] + .921 * y + .389 * z, at[2] - .362 * x + .932 * out];
  };
}
const lidRise = (lens: Point, a: number, b: number): number => lens[1] * b * (1 - .18 * a * a);

// A dark chestnut lens without a sclera, seated in a thin gold rim that rolls out of the head.
function darkEye(s: Sculpt, d: number, at: Point, lens: Point, slant: number): void {
  const place = eyeSpace(d, at, lens, slant), sides = 18;
  // Ten steps round the open lower half and eight under the lid put a vertex exactly on each corner.
  const circle = (r: number): [number, number][] => Array.from({ length: r ? sides : 1 }, (_, j) => {
    const t = Math.PI * (j <= 5 ? j / 10 : j < 13 ? .5 + (j - 5) / 8 : 1.5 + (j - 13) / 10);
    return [r * Math.sin(t), -r * Math.cos(t)];
  });

  // Depth, radius and colour from the root of the socket, over the gold rim, to a full lower lid.
  // The green dome lies just beneath the open lens, so a blink uncovers rounded skin and no hollow.
  const socket = new Surface(), tone: THREE.Color[] = [];
  let previous: number[] = [];
  for (const [row, [z, r, colour]] of ([
    [-.046, 1.1, "#789860"], [-.012, 1.12, "#789860"], [-.005, 1.1, "#b98237"],
    [.0015, 1.045, "#c48d3c"], [.0008, .97, "#7f9a5e"], [.0062, .84, "#86a56c"],
    [.0145, .46, "#86a56c"], [.0172, 0, "#86a56c"],
  ] as const).entries()) {
    const ring = circle(r).map(([a, b]) => {
      const ink = new THREE.Color(colour);
      tone.push(ink);
      // The upper half of the dome sits deeper, clear of the heavy lid as it comes down.
      if (r < 1) return socket.point(...place(a, b, r < .9 ? z - .003 * Math.max(0, b) : z));
      // Past the corners the rim and its wall draw in beneath the lid, inside its lowest position in a blink.
      // The gold melts into olive on the way, so only the lower U remains.
      const up = b / r, tuck = THREE.MathUtils.smoothstep(up, 0, .38), k = 1 + (1 / r - 1) * tuck;
      ink.lerp(new THREE.Color("#789860"), THREE.MathUtils.smoothstep(up, -.2, .38));
      return socket.point(...place(a * k, b * k, z - .004 * tuck));
    });
    if (row) socket.join(previous, ring);
    previous = ring;
  }
  if (d < 0) socket.indices.reverse();
  const rim = s.skin(socket, ["#789860", 15.25]).getAttribute("pigment");
  for (const [i, c] of tone.entries()) rim.setXYZ(i, c.r, c.g, c.b);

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
  const place = eyeSpace(d, at, lens, slant);
  const point = (a: number, b: number, z: number, fall: number, extra: number, colour: string): number => {
    sink.push(fall * lidRise(lens, a, b) + extra);
    tone.push(new THREE.Color(colour));
    return mesh.point(...place(a, b, z));
  };
  const corners = [-wide, wide].map(a => point(a, 0, -.012, 0, 0, "#789860"));
  // Height and depth over the lens, the share of the blink, and any extra fall that shows the lash when shut.
  const rows = [
    [.25, .0178, 1, .003, "#29261a"], [.26, .0222, 1, 0, "#5f7a48"], [.575, .0194, .6, 0, "#66824e"],
    [.926, .0123, .3, 0, "#6f8d58"], [1.09, .0028, .1, 0, "#76955e"], [1.2, -.018, 0, 0, "#789860"],
    [1.1, -.046, 0, 0, "#789860"],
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
  const ink = s.skin(mesh, ["#789860", .25]).getAttribute("pigment");
  for (const [i, c] of tone.entries()) ink.setXYZW(i, c.r, c.g, c.b, .25 + sink[i]!);
}

export function shore(s: Sculpt): void {
  const moss: Paint = ["#7f9c62", 15.25];
  // Join both thighs to the belly across a common seam. The membrane lies flat on the floor.
  const skin = new Surface();
  const waist = legs(skin, [
    [0, .092, .025, .046, .047, .47], [.008, .092, .026, .051, .054, 1],
    [.017, .092, .024, .048, .051, .87], [.026, .091, .015, .036, .04, .29],
    [.037, .091, -.002, .026, .029, 0], [.056, .09, -.01, .028, .031, 0],
    [.081, .085, -.012, .036, .04, 0], [.104, .079, -.009, .046, .051, 0], [.12, .071, -.004, .056, .061, 0],
  ], .11, [.129, .135, .089], [.081, .132]);

  // A single throat joins the fold of the mouth to the clear belly.
  const body: Row[] = [
    [.156, .131, .106, .006], [.185, .137, .122, .008], [.216, .139, .129, .008], [.248, .135, .125, .004],
    [.282, .127, .111, -.002], [.316, .117, .1, -.004], [.352, .112, .1, .001],
    [.375, .117, .107, .008], [.393, .131, .114, .018], [.411, .148, .122, .029],
    [.423, .156, .131, .035], [.432, .156, .131, .036], [.438, .152, .124, .036],
    [.445, .154, .136, .033], [.46, .153, .139, .029], [.481, .15, .135, .024],
    [.503, .145, .127, .019], [.521, .138, .118, .013], [.548, .114, .098, .002],
    [.606, 0, 0, -.017],
  ];
  const girdle = skin.count;
  trunk(skin, waist, body, (p, u, v, row) => {
    const front = Math.max(0, v);
    const lip = Math.max(0, 1 - Math.abs(row - 12) / 4) * front ** 7;
    const orbit = v <= 0 ? 0 : bell(Math.abs(u) - .667, .36) * bell(row - 16, 2.4);
    p.y += .026 * lip + .019 * orbit;
    p.z += .021 * lip + .031 * orbit;
    // Tuck the mouth line under a soft upper lip, following the painted seam to its corners.
    if (row === 12) p.z -= .007 * Math.sqrt(front);
    if (row === 13) p.z += .004 * Math.sqrt(front);
  });
  skin.relax(.039, 1);

  // The water is set into an opening in the belly. Skin and water meet at the same points,
  // so neither surface cuts through the other and no hidden vertex darkens the skin around the rim.
  const middle = .223, wide = .092, tall = .077, shores = 40;
  const spot = (i: number): Point => [skin.vertices[3 * i]!, skin.vertices[3 * i + 1]!, skin.vertices[3 * i + 2]!];
  const covered = (i: number): boolean => {
    const [x, y, z] = spot(i);
    return i >= girdle && z > 0 && Math.hypot(x / wide, (y - middle) / tall) < 1.09;
  };
  const opening = cutOpening(skin, covered);
  const cradle: Row[] = [[.135, .129, .072], ...body];
  // Average the belly over one row of the trunk, so its breaks never show in the profile of the water.
  const calm = (x: number, y: number): number =>
    [-2, -1, 0, 1, 2].reduce((sum, i) => sum + chest(cradle, x, y + .0075 * i), 0) / 5;
  const pool = (x: number, y: number): number => {
    const r = Math.hypot(x / wide, (y - middle) / tall), k = 1 / Math.max(r, 1e-6);
    const ex = x * k, ey = middle + (y - middle) * k;
    // Settle onto the true depth of the skin towards the rim.
    const settle = r ** 3 * ((opening.depth(ex, ey) ?? calm(ex, ey)) - calm(ex, ey));
    return calm(x, y) + settle + .022 * Math.max(0, 1 - r * r) ** .7;
  };

  // The shader paints a pale, blue-tinged bib on finish 15.125. End it in the crease under the jaw,
  // on a doubled row, and keep the plain moss finish on the chest around the water.
  const crease = girdle + 36 * 8, plain = new Set<number>();
  const place = (x: number, y: number, z: number): number => {
    const i = opening.spare.pop();
    if (i === undefined) return skin.point(x, y, z);
    skin.vertices[3 * i] = x; skin.vertices[3 * i + 1] = y; skin.vertices[3 * i + 2] = z;
    return i;
  };
  const jaw = Array.from({ length: 36 }, (_, j) => place(...spot(crease + j)));
  for (let i = 0; i < skin.indices.length; i += 3) {
    const face = skin.indices.slice(i, i + 3);
    if (face.some(v => v >= crease + 36)) {
      face.forEach((v, j) => { if (v >= crease && v < crease + 36) skin.indices[i + j] = jaw[v - crease]!; });
    } else if (face.some(v => spot(v)[2] > .018)) face.forEach(v => plain.add(v));
  }

  // Zip the opening to the rim by angle. Both loops run anticlockwise from the right.
  const bearing = (i: number): number => {
    const [x, y] = spot(i), a = Math.atan2((y - middle) / tall, x / wide);
    return a < 0 ? a + 2 * Math.PI : a;
  };
  const start = opening.loop.reduce((best, i, j, all) => bearing(i) < bearing(all[best]!) ? j : best, 0);
  const bank = [...opening.loop.slice(start), ...opening.loop.slice(0, start)];
  const rim = Array.from({ length: shores }, (_, k) => {
    // The same expression as the rings of mould, a quarter turn on, so both rims match exactly.
    const a = ((k + shores / 4) % shores) * 2 * Math.PI / shores;
    const x = Math.sin(a) * wide, y = middle - tall * Math.cos(a);
    return place(x, y, pool(x, y));
  });
  for (let i = 0, k = 0; i < bank.length || k < shores;) {
    const outer = bank[i % bank.length]!, inner = rim[k % shores]!;
    const ahead = i + 1 < bank.length ? bearing(bank[i + 1]!) : bearing(bank[0]!) + 2 * Math.PI;
    if (k === shores || (i < bank.length && ahead < (k + 1) * 2 * Math.PI / shores)) {
      skin.indices.push(outer, bank[++i % bank.length]!, inner);
    } else skin.indices.push(rim[++k % shores]!, inner, outer);
  }
  for (const i of [...bank, ...rim]) plain.add(i);

  const hide = s.skin(skin, ["#789860", 15.125]);
  // A paler throat eases the ivory jaw into the moss of the chest.
  dye(hide, "#789860", "#b4bd8c", i => {
    const [, y, z] = spot(i);
    return plain.has(i) ? .7 * THREE.MathUtils.smoothstep(z, .03, .1) * THREE.MathUtils.smoothstep(y, .3, .39) : 0;
  });
  const finish = hide.getAttribute("pigment"), facing = hide.getAttribute("normal");
  for (const i of plain) finish.setW(i, 15.25);
  // Only the paint changes at the doubled row. Its two sides share their normals.
  for (const [j, upper] of jaw.entries()) {
    const lower = crease + j;
    const n = new THREE.Vector3(facing.getX(lower) + facing.getX(upper), facing.getY(lower) + facing.getY(upper),
      facing.getZ(lower) + facing.getZ(upper)).normalize();
    facing.setXYZ(lower, n.x, n.y, n.z);
    facing.setXYZ(upper, n.x, n.y, n.z);
  }

  // Rings are even in angle across the dome. The outermost one is the rim of the opening.
  mould(s, [
    [0, 1, 1], [0, .95, .95], [0, .81, .81], [0, .59, .59], [0, .31, .31], [0, 0, 0],
  ], ["#8fd2d3", 15.375], shores, p => {
    p.x *= wide;
    p.y = middle - tall * p.z;
    p.z = pool(p.x, p.y);
  });
  const stars = [[-.05, .204], [-.016, .184], [.018, .197], [.043, .232]] as const;
  // Midpoints keep the thread on the curve of the water between its stars.
  const trail = stars.flatMap(([x, y], i): Bead[] => {
    const next = stars[i + 1], knot: Bead = [x, y, pool(x, y) + .0008, .0014];
    if (!next) return [knot];
    const mx = (x + next[0]) / 2, my = (y + next[1]) / 2;
    return [knot, [mx, my, pool(mx, my) + .0008, .0014]];
  });
  bough(s, trail, brass, 3, 10);
  // Every point of a star takes its depth from the pool, so no arm lifts off in profile.
  for (const [x, y] of stars) {
    mould(s, [[-.0004, 1, 1], [.003, 0, 0]], brass, 8, (p, u) => {
      const lift = p.y, arm = Math.abs(u) > .6 && Math.abs(u) < .8 ? .31 : 1;
      p.x = x + .0085 * p.x * arm;
      p.y = y - .0099 * p.z * arm;
      p.z = pool(p.x, p.y) + lift;
    });
  }

  for (const d of [-1, 1]) {
    // The lower inner rim clears the bulge of the muzzle, and its lowest point stays above the lip.
    const at: Point = [.096, .504, .149], lens: Point = [.04, .0355, .02], slant = -.09;
    darkEye(s, d, at, lens, slant);
    heavyLid(s, d, at, lens, slant);
  }

  // One solid leaf grows out of the rump, narrows at its stem and droops to a thin tip.
  // Height, depth, half width and half thickness along its spine. The first ring is inside the body.
  const tail = [
    [.166, -.07, .025, .022], [.163, -.103, .0225, .0185], [.155, -.127, .021, .0135], [.142, -.148, .025, .0105],
    [.126, -.164, .025, .0082], [.111, -.175, .018, .006], [.1, -.182, .009, .0035], [.093, -.186, 0, 0],
  ] as const;
  mould(s, tail.map(([, , width, thick], i): Row => [i, width, thick]), ["#789860", 15.25], 11, (p, u, v, row) => {
    const [y, z, width, thick] = tail[row]!;
    const from = tail[Math.max(0, row - 1)]!, to = tail[Math.min(tail.length - 1, row + 1)]!;
    const ty = to[0] - from[0], tz = to[1] - from[1], n = Math.hypot(ty, tz);
    // A low midrib and drooping edges, measured along the normal of the spine.
    const lift = p.z + .12 * thick * Math.max(0, v) ** 6 - .2 * width * u * u;
    p.y = y - tz / n * lift;
    p.z = z + ty / n * lift;
  });

  // Bend the angular grid along the painted veins, so relief and colour share each ridge.
  mould(s, [
    [-.005, 0, 0], [-.006, .7, .7], [-.005, .9, .9],
    [-.003, .985, .985], [0, 1, 1], [.004, .975, .975], [.005, .88, .88],
    [.006, .7, .7], [.006, .47, .47], [.006, .22, .22], [.007, 0, 0],
  ], ["#56845a", 15], 48, (p, _u, _v, row) => {
    const r = Math.hypot(p.x, p.z), around = Math.atan2(p.z, p.x);
    const a = around - (.56 * r + .38 * Math.sin(3 * around)) / 6;
    const edge = r ** 3, curl = Math.max(0, (r - .82) / .18) ** 2;
    const notch = Math.max(0, Math.cos(a - 2.68)) ** 95;
    const brim = 1 + (.032 * Math.sin(5 * a + .6) + .016 * Math.sin(9 * a)) * edge - .15 * notch * edge;
    const vein = row > 4 && row < 10 ? .0048 * Math.max(0, 1 - 2 * Math.abs(Math.sin(6 * around))) * (1 - .35 * r) : 0;
    // The rim rolls upwards by uneven amounts. The front stays clear of the village camera.
    p.y += .624 + vein - .088 * r * r + (.017 + .014 * Math.sin(4 * a + .8)) * curl
      + .012 * Math.sin(5 * a + .45) * edge + .01 * (r * Math.max(0, Math.sin(a))) ** 2;
    p.x = .245 * r * Math.cos(a) * brim;
    p.z = .212 * r * Math.sin(a) * brim - .019;
  });

  // The right arm bends around the pole, the left arm hangs clear of the hip.
  bough(s, [[-.082, .357, .001, .02], [-.112, .334, .004, .029], [-.14, .298, .022, .026], [-.146, .266, .068, .023],
    [-.127, .247, .105, .021], [-.113, .243, .123, .018], [-.108, .242, .133, 0]], moss, 11, 12);
  bough(s, [[.082, .357, 0, .02], [.112, .334, 0, .029], [.138, .297, -.008, .027], [.153, .255, -.004, .023],
    [.158, .218, .012, .025], [.153, .188, .031, .019], [.15, .172, .039, 0]], moss, 11, 10);
  // T runs along the pole and up points away from the ground. Fingers circle that same axis.
  const pole = (along: number, x: number, z: number): Point =>
    [-.17 + .885 * along + .466 * x, .209 + .466 * along - .885 * x, .137 + z];
  for (const i of [-1, 0, 1]) {
    const hold = (a: number, r: number): Bead =>
      [...pole(.068 + .016 * i, -.0185 * Math.cos(a), .0185 * Math.sin(a)), r];
    bough(s, [hold(-.9, .009), hold(.2, .009), hold(1.2, .0082), hold(2.1, .0095), hold(2.6, 0)], moss, 6, 5);
    bough(s, [[.151 + .01 * i, .187, .034, .01], [.15 + .016 * i, .169, .046, .0075],
      [.149 + .021 * i, .153 + .004 * i * i, .052, .0095], [.149 + .022 * i, .143 + .004 * i * i, .053, 0]], moss, 6, 5);
  }
  bough(s, [[...pole(.056, -.012, -.014), .01], [...pole(.036, -.0175, .001), .0085],
    [...pole(.018, -.017, .005), .0092], [...pole(.009, -.016, .005), 0]], moss, 6, 5);

  s.curl([[-.11, .232, .136, .0055], [-.033, .274, .131, .0055],
    [.043, .316, .097, .0055], [.092, .35, .066, .0055],
    [.118, .363, -.004, .0055], [.086, .35, -.073, .0055],
    [.014, .313, -.11, .0055], [-.069, .273, -.103, .0055],
    [-.121, .242, -.068, .0055], [-.146, .212, .009, .0055],
    [-.133, .213, .079, .0055], [-.108, .232, .136, .0055]], cord, 5);
  const alongPole = (p: Dot): void => { [p.x, p.y, p.z] = pole(p.y, p.x, p.z); };
  mould(s, [
    [-.098, 0, 0], [-.096, .0145, .0145], [-.066, .014, .014], [-.02, .0118, .0118], [-.012, .0145, .0145],
    [-.004, .0114, .0114], [.05, .0108, .0108], [.092, .0095, .0095], [.096, 0, 0],
  ], "#b98a55", 9, alongPole);
  mould(s, [[-.08, .013, .013], [-.078, .0175, .0175], [-.06, .017, .017], [-.058, .0125, .0125]], cord, 10, alongPole);
  // Both ends of the line are hidden, in the pole and in the neck of the drop.
  mould(s, [[.104, .002, .002, .137, -.22], [.182, .003, .003, .137, -.22]], cord, 6);
  // The lower half is a true round, with its rings closer together towards the pole.
  s.loft([
    [.021, 0, 0], [.0235, .0134, .0134], [.0305, .0247, .0247], [.041, .0324, .0324],
    [.054, .0352, .0352], [.067, .0328, .0328], [.08, .0262, .0262], [.093, .0168, .0168],
    [.106, .0085, .0085], [.118, .0035, .0035], [.127, 0, 0],
  ], ["#6cbbe7", 15.375], 18, p => { p.x -= .22; p.z += .137; });
}
