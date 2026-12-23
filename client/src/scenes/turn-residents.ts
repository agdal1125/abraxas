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
function charm(s: Sculpt, at: Point, size: number, yaw = 0, paint: Paint = ["#ffdc82", 1.25]): void {
  const mesh = new Surface(), nx = Math.sin(yaw), nz = Math.cos(yaw);
  const back = [mesh.point(at[0] - .3 * size * nx, at[1], at[2] - .3 * size * nz)];
  const ring = Array.from({ length: 10 }, (_, j) => {
    const a = j * Math.PI / 5, r = size * (j % 2 ? 1 : .53), u = r * Math.sin(a);
    return mesh.point(at[0] + u * nz, at[1] - r * Math.cos(a), at[2] - u * nx);
  });
  mesh.join(back, ring);
  mesh.join(ring, [mesh.point(at[0] + .43 * size * nx, at[1], at[2] + .43 * size * nz)]);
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
    bough(s, [[.057 * d, .31, -.108, .008], [.077 * d, .331, -.05, .0075], [.082 * d, .337, .004, .0075],
      [.071 * d, .309, .057, .007], [.091 * d, .262, .054, .006]], "#7c4a2c", 6, 10);

    charm(s, [.083 * d, .322, .036], .014, .9 * d);
    charm(s, [.05 * d, .284, .085], .016, .5 * d);
    charm(s, [.158 * d, .258, .018], .013, 1.25 * d);
    charm(s, [.126 * d, .245, .059], .015, .5 * d);
    charm(s, [.06 * d, .227, .105], .015, .4 * d);
  }
  // Two loose swags. The lower one goes around both sleeves before returning to the back.
  s.curl([[-.086, .33, .022, .003], [-.05, .285, .081, .003], [0, .258, .107, .003],
    [.05, .285, .081, .003], [.086, .33, .022, .003]], brass, 4);
  s.curl([[-.132, .273, -.03, .003], [-.16, .262, .006, .003], [-.126, .248, .055, .003], [-.06, .23, .101, .003],
    [0, .218, .122, .003], [.06, .23, .101, .003], [.126, .248, .055, .003], [.16, .262, .006, .003], [.132, .273, -.03, .003]], brass, 4);
  charm(s, [0, .256, .111], .02);
  charm(s, [0, .213, .126], .017);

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
    [.58, .072, .064, -.01], [.606, 0, 0, -.017],
  ];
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
  s.skin(skin, ["#789860", 15.125]);

  // The drop below the skin seals the edge of the pool. Its face swells like held water.
  const pool = (x: number, y: number): number =>
    chest(body, x, y) - .004 + .024 * Math.sqrt(Math.max(0, 1 - (x / .092) ** 2 - ((y - .218) / .08) ** 2));
  mould(s, [[0, 1, 1], [0, .96, .96], [0, .8, .8], [0, .5, .5], [0, 0, 0]], ["#8fd2d3", 15.375], 28, p => {
    p.x *= .092;
    p.y = .218 - .08 * p.z;
    p.z = pool(p.x, p.y);
  });
  const stars = [[-.05, .204], [-.016, .184], [.018, .197], [.043, .232]] as const;
  bough(s, stars.map(([x, y]): Bead => [x, y, pool(x, y) + .001, .0014]), brass, 3, 6);
  for (const [x, y] of stars) s.star([x, y, pool(x, y) + .001], .0085, true);

  for (const d of [-1, 1]) {
    const at: Point = [.096, .499, .143], lens: Point = [.04, .042, .02];
    s.eye([d * at[0], at[1], at[2]], lens, "hazel", -.09);
    // A fleshy fold rests on the lens. The coloured lid below it still closes with each blink.
    bough(s, lidArc(d, at, lens, -.09, .0085), moss, 6, 7);
    // Swept fins leave the rump and forearms as thin, tapering membranes.
    leaflet(s, [.012 * d, .178, -.098], [.05 * d, -.052, -.112], .027, moss, 10, .012);
  }
  leaflet(s, [.15, .262, -.012], [.03, -.034, -.05], .015, moss, 10, .005);
  leaflet(s, [-.143, .29, .012], [-.032, -.02, -.052], .015, moss, 10, .005);

  // Bend the angular grid along the painted veins, so relief and colour share each ridge.
  mould(s, [
    [-.005, 0, 0], [-.006, .36, .36], [-.006, .7, .7], [-.005, .9, .9],
    [-.003, .985, .985], [0, 1, 1], [.004, .975, .975], [.005, .88, .88],
    [.006, .7, .7], [.006, .47, .47], [.006, .22, .22], [.007, 0, 0],
  ], ["#56845a", 15], 48, (p, _u, _v, row) => {
    const r = Math.hypot(p.x, p.z), around = Math.atan2(p.z, p.x);
    const a = around - (.56 * r + .38 * Math.sin(3 * around)) / 6;
    const edge = r ** 3, curl = Math.max(0, (r - .82) / .18) ** 2;
    const notch = Math.max(0, Math.cos(a - 2.68)) ** 95;
    const brim = 1 + (.032 * Math.sin(5 * a + .6) + .016 * Math.sin(9 * a)) * edge - .15 * notch * edge;
    const vein = row > 5 && row < 11 ? .0048 * Math.max(0, 1 - 2 * Math.abs(Math.sin(6 * around))) * (1 - .35 * r) : 0;
    // The rim rolls upwards by uneven amounts. The front stays clear of the village camera.
    p.y += .624 + vein - .088 * r * r + (.017 + .014 * Math.sin(4 * a + .8)) * curl
      + .012 * Math.sin(5 * a + .45) * edge + .01 * (r * Math.max(0, Math.sin(a))) ** 2;
    p.x = .245 * r * Math.cos(a) * brim;
    p.z = .212 * r * Math.sin(a) * brim - .019;
  });

  // The right arm bends around the pole, the left arm hangs clear of the hip.
  bough(s, [[-.082, .357, .001, .02], [-.112, .334, .004, .029], [-.14, .298, .022, .026], [-.146, .266, .068, .023],
    [-.127, .247, .105, .021], [-.113, .243, .123, .018], [-.108, .242, .133, 0]], moss, 12, 12);
  bough(s, [[.082, .357, 0, .02], [.112, .334, 0, .029], [.138, .297, -.008, .027], [.153, .255, -.004, .023],
    [.158, .218, .012, .025], [.153, .188, .031, .019], [.15, .172, .039, 0]], moss, 12, 12);
  // T runs along the pole and up points away from the ground. Fingers circle that same axis.
  const pole = (along: number, x: number, z: number): Point =>
    [-.17 + .885 * along + .466 * x, .209 + .466 * along - .885 * x, .137 + z];
  for (const i of [-1, 0, 1]) {
    const hold = (a: number, r: number): Bead =>
      [...pole(.068 + .016 * i, -.0185 * Math.cos(a), .0185 * Math.sin(a)), r];
    bough(s, [hold(-.9, .009), hold(.2, .009), hold(1.2, .0082), hold(2.1, .0095), hold(2.6, 0)], moss, 6, 6);
    bough(s, [[.151 + .01 * i, .187, .034, .01], [.15 + .016 * i, .169, .046, .0075],
      [.149 + .021 * i, .153 + .004 * i * i, .052, .0095], [.149 + .022 * i, .143 + .004 * i * i, .053, 0]], moss, 6, 6);
  }
  bough(s, [[...pole(.056, -.012, -.014), .01], [...pole(.036, -.0175, .001), .0085],
    [...pole(.018, -.017, .005), .0092], [...pole(.009, -.016, .005), 0]], moss, 6, 6);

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
  ], "#b98a55", 10, alongPole);
  mould(s, [[-.08, .013, .013], [-.078, .0175, .0175], [-.06, .017, .017], [-.058, .0125, .0125]], cord, 10, alongPole);
  s.taper([-.22, .143, .137], .003, .002, .078, 1, cord, undefined, 6);
  s.loft([
    [.021, 0, 0], [.025, .018, .018], [.036, .031, .031], [.053, .035, .035],
    [.068, .032, .032], [.082, .025, .025], [.097, .013, .013],
    [.115, .005, .005], [.127, 0, 0],
  ], ["#6cbbe7", 15.375], 18, p => { p.x -= .22; p.z += .137; });
}
