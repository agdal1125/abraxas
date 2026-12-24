import { type BufferGeometry, Color, Ray, Vector3 } from "three";
import { type Sculpt, Surface } from "./turn-rig";

type XYZ = [number, number, number];
type Paint = string | [string, number];
type Knot = [x: number, y: number, z: number, width: number, depth: number];
type Slice = [z: number, y: number, halfWidth: number, up: number, down: number];

const black: [string, number] = ["#0e0c11", 5];
const sides = [-1, 1];

const ramp = (t: number, from: number, to: number): number => {
  const k = Math.min(1, Math.max(0, (t - from) / (to - from)));
  return k * k * (3 - 2 * k);
};

// A head built from the nose back. Edge loops circle the muzzle and open into the brow,
// cheeks and skull, so the snout grows out of the face instead of sitting on a ball.
// Where `finer` holds, a loop is added halfway to the next slice. The sculpting runs on that loop
// as well, with a fractional row, so eye beds and tufts gain real detail and not just more faces.
function skull(s: Sculpt, slices: Slice[], paint: Paint, count: number, finer: (row: number) => boolean,
  shape: (p: Vector3, row: number, u: number, v: number) => void): void {
  const skin = new Surface(), p = new Vector3();
  let previous: number[] = [];
  for (const row of slices.flatMap((_, i) => finer(i) ? [i, i + .5] : [i])) {
    const k = Math.min(Math.floor(row), slices.length - 2), t = row - k;
    const a = slices[Math.max(0, k - 1)]!, b = slices[k]!, c = slices[k + 1]!, e = slices[k + 2] ?? c;
    const [z, y, width, up, down] = b.map((from, i) => from + .5 * t * (c[i]! - a[i]!
      + t * (2 * a[i]! - 5 * from + 4 * c[i]! - e[i]! + t * (3 * (from - c[i]!) + e[i]! - a[i]!)))) as Slice;
    // A curve through the pole would pinch it. The loop in front of it follows an ellipse instead.
    const full = row > slices.length - 2 ? 1.32 : 1, tip = width < 1e-5;
    const ring = Array.from({ length: tip ? 1 : count }, (_, j) => {
      const angle = j * 2 * Math.PI / count;
      const u = tip ? 0 : Math.sin(angle), v = tip ? 0 : Math.cos(angle);
      p.set(full * width * u, y + full * (v > 0 ? up : down) * v, z);
      shape(p, row, u, v);
      return skin.point(p.x, p.y, p.z);
    });
    if (row) skin.join(previous, ring);
    previous = ring;
  }
  s.skin(skin, paint);
}

// Even out a skin by the weight of each vertex. A positive rate pulls it towards its neighbours.
// Following it with a slightly stronger negative one removes kinks without thinning the volume.
function settle(skin: Surface, rates: number[], weigh: (x: number, y: number, z: number) => number): void {
  const p = skin.vertices, faces = skin.indices;
  const weight = Array.from({ length: skin.count }, (_, i) => weigh(p[3 * i]!, p[3 * i + 1]!, p[3 * i + 2]!));
  const sum = new Float64Array(p.length), degree = new Uint16Array(skin.count);
  for (const rate of rates) {
    sum.fill(0);
    degree.fill(0);
    for (let i = 0; i < faces.length; i++) {
      const a = faces[i]!, b = faces[i % 3 === 2 ? i - 2 : i + 1]!;
      for (let axis = 0; axis < 3; axis++) sum[3 * a + axis]! += p[3 * b + axis]!;
      degree[a]!++;
    }
    for (let i = 0; i < p.length; i++) {
      const k = Math.floor(i / 3);
      if (degree[k]) p[i]! += rate * weight[k]! * (sum[i]! / degree[k]! - p[i]!);
    }
  }
}

const cutKey = (a: number, b: number): number => Math.min(a, b) * 4096 + Math.max(a, b);

// Split the chosen edges and lift each new point onto the curve described by the normals at both ends.
// Edges are chosen by their place in the topology, never by position, so both poses keep one index.
// Points on a leg are stored inside its range, or they would stay behind when the leg swings.
function refine(skin: Surface, cuts: Set<number>): Surface {
  const fine = new Surface(), { indices, joints } = skin;
  const at = Array.from({ length: skin.count }, (_, i) => new Vector3().fromArray(skin.vertices, 3 * i));
  const normal = at.map(() => new Vector3()), face = new Vector3(), run = new Vector3(), bow = new Vector3();
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i]!, b = indices[i + 1]!, c = indices[i + 2]!;
    face.subVectors(at[b]!, at[a]!).cross(run.subVectors(at[c]!, at[a]!));
    for (const k of [a, b, c]) normal[k]!.add(face);
  }
  for (const n of normal) n.normalize();

  const owner = (i: number): number => joints.findIndex(({ start, end }) => i >= start && i < end);
  const moved = new Map<number, number>(), split = new Map<number, number>();
  for (const leg of [...joints.keys(), -1]) {
    const start = fine.count;
    for (const [i, { x, y, z }] of at.entries()) if (owner(i) === leg) moved.set(i, fine.point(x, y, z));
    for (const cut of cuts) {
      const a = Math.floor(cut / 4096), b = cut % 4096;
      if (Math.max(owner(a), owner(b)) !== leg) continue;
      const from = at[a]!, to = at[b]!;
      run.subVectors(to, from);
      bow.copy(normal[a]!).multiplyScalar(-run.dot(normal[a]!)).addScaledVector(normal[b]!, run.dot(normal[b]!))
        .divideScalar(8).clampLength(0, .1 * run.length());
      // The edge of a sole curves within the floor.
      const y = from.y === 0 && to.y === 0 ? 0 : Math.max(0, (from.y + to.y) / 2 + bow.y);
      split.set(cut, fine.point((from.x + to.x) / 2 + bow.x, y, (from.z + to.z) / 2 + bow.z));
    }
    const joint = joints[leg];
    if (joint) fine.joints.push({ ...joint, start, end: fine.count });
  }

  for (let i = 0; i < indices.length; i += 3) {
    const corner = [indices[i]!, indices[i + 1]!, indices[i + 2]!];
    const middle = corner.map((v, j) => split.get(cutKey(v, corner[(j + 1) % 3]!)));
    // Clip every corner between two cut edges, then fan the rest from a new point.
    const rest: number[] = [];
    for (let j = 0; j < 3; j++) {
      const v = moved.get(corner[j]!)!, before = middle[(j + 2) % 3], after = middle[j];
      if (before !== undefined && after !== undefined) fine.indices.push(before, v, after);
      else rest.push(v);
      if (after !== undefined) rest.push(after);
    }
    const hub = Math.max(0, rest.findIndex(v => middle.includes(v)));
    for (let j = 1; j < rest.length - 1; j++) {
      fine.indices.push(rest[hub]!, rest[(hub + j) % rest.length]!, rest[(hub + j + 1) % rest.length]!);
    }
  }
  return fine;
}

// Sweep an oval along a path. `face` turns the broad side of a lock, petal or ear outwards.
// The frame follows from the path itself, so mirrored paths keep their winding.
// Relief is applied in the section's own space: x across, y along the path, z outwards.
function sweep(s: Sculpt, knots: Knot[], face: XYZ, paint: Paint, count: number,
  shape?: (p: Vector3, t: number, u: number, v: number) => void, steps = 1): BufferGeometry {
  const last = (knots.length - 1) * steps;
  const path = Array.from({ length: last + 1 }, (_, row) => {
    const k = Math.min(Math.floor(row / steps), knots.length - 2), t = row / steps - k;
    const a = knots[Math.max(0, k - 1)]!, b = knots[k]!, c = knots[k + 1]!, e = knots[k + 2] ?? c;
    return b.map((from, i) => from + .5 * t * (c[i]! - a[i]! + t * (2 * a[i]! - 5 * from + 4 * c[i]! - e[i]!
      + t * (3 * (from - c[i]!) + e[i]! - a[i]!)))) as Knot;
  });
  const skin = new Surface(), normal = new Vector3(...face), p = new Vector3();
  const along = new Vector3(), across = new Vector3(), out = new Vector3();
  let previous: number[] = [];
  for (const [row, [x, y, z, width, depth]] of path.entries()) {
    const a = path[Math.max(0, row - 1)]!, b = path[Math.min(last, row + 1)]!;
    along.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    across.crossVectors(along, normal).normalize();
    out.crossVectors(across, along);
    const tip = width < 1e-5;
    const ring = Array.from({ length: tip ? 1 : count }, (_, j) => {
      const angle = j * 2 * Math.PI / count, u = Math.sin(angle), v = Math.cos(angle);
      p.set(0, 0, 0);
      if (!tip) {
        p.set(width * u, 0, depth * v);
        shape?.(p, row / last, u, v);
      }
      return skin.point(
        x + across.x * p.x + along.x * p.y + out.x * p.z,
        y + across.y * p.x + along.y * p.y + out.y * p.z,
        z + across.z * p.x + along.z * p.y + out.z * p.z,
      );
    });
    if (row) skin.join(previous, ring);
    previous = ring;
  }
  return s.skin(skin, paint);
}

// Four leg loops meet at the underside of the rib cage. Their outer halves form
// the first torso ring; their inner halves share the four seams under the belly.
function puppy(s: Sculpt, sit: boolean): void {
  const skin = new Surface();
  const centre = skin.point(0, sit ? .06 : .084, -.035);
  const seam = (x: number, y: number, z: number, floor: number, inner = floor, forward = 0) => [
    skin.point(x, y, z),
    skin.point(x * .86, floor + .009, z * .82 - .006 + forward),
    skin.point(x * .53, floor, z * .55 - .016 + forward),
    skin.point(x * .24, inner, z * .28 - .025 + .4 * forward), centre,
  ];
  // Seated, the skin between the thighs arches clear of the ground. It has to start above
  // the relaxation threshold, or it stays pinned as a wedge while its neighbours move.
  // The flank does the same, and its seam runs exactly between the elbow and the folded stifle.
  const arch = (u: number) => .052 * Math.exp(-((u / .3) ** 2));
  const side = (d: number) => sit ? seam(d * .091, .133, -.036, .088, .07, .029) : seam(d * .096, .134, -.037, .088);
  const seams = [
    seam(0, sit ? .16 : .124, sit ? .097 : .138, sit ? .106 : .083), side(1),
    seam(0, sit ? .022 + arch(0) : .13, sit ? -.172 : -.2, sit ? .062 : .091), side(-1),
  ];

  // Edges to round off once the coat is finished: around each paw, over the outside of the
  // shoulders and thighs, and along the back. The belly and the buried neck stay as they are.
  const cuts = new Set<number>();
  const span = (lower: number[], upper: number[], columns = lower.length) => {
    for (let j = 0; j <= columns && j < lower.length; j++) {
      cuts.add(cutKey(lower[j]!, upper[j]!));
      if (j < columns) cuts.add(cutKey(lower[(j + 1) % lower.length]!, upper[j]!));
    }
  };

  const rim: number[] = [];
  for (let k = 0; k < 4; k++) {
    const d = k < 2 ? 1 : -1, fore = k === 0 || k === 3;
    const x = d * (fore ? .055 : sit ? .083 : .064);
    const paw = fore ? .085 : sit ? -.085 : -.151;
    const start = skin.count, rows: number[][] = [];
    let loop = [skin.point(x, 0, paw + .015)];
    const section = (y: number, width: number, depth: number, z: number, toe = 0, feather = 0) => {
      const next = Array.from({ length: 16 }, (_, j) => {
        const a = (k * 4 + j - 2) * Math.PI / 8, u = Math.sin(a), v = Math.cos(a);
        // Two shallow creases divide the three toes of a paw.
        const cleft = v > .89 && v < .99 ? toe : 0;
        if (sit && !fore) {
          const inner = Math.max(0, -d * u);
          const heel = Math.max(0, -v);
          const tuck = Math.max(0, y - .026) * (.54 * inner * inner + .23 * heel);
          // The foot tapers from broad toes to a round heel. The thigh above it keeps its full oval.
          // The heel turns inwards with the square of its reach. A linear shift would plane the
          // outer rear quarter into one flat, diagonal cut from the thigh to the floor.
          const foot = 1 - ramp(y, .03, .06), plan = 1 + foot * (.1 * Math.max(0, v) - .1 * heel);
          return skin.point(x + width * plan * u - d * (.035 - .02 * foot) * heel * heel, y - tuck - Math.min(y, .0025 * cleft),
            z + depth * v - .0065 * cleft);
        }
        const fringe = feather * Math.max(0, -v) ** 2;
        return skin.point(x + width * u, y - Math.min(y, .0025 * cleft), z + depth * v - .005 * cleft - fringe);
      });
      skin.join(loop, next);
      rows.push(next);
      loop = next;
    };
    if (sit && !fore) {
      // The hock lies under a deep, folded thigh, with a round paw in front. The lowest three rows
      // are never relaxed, so they already curl under at the heel. Any fuller, they outlast the
      // smoothing above them and the haunch stands on a cut stump. Each row reaches further back than
      // the one below, so the buttock overhangs the heel. In front the instep slopes down from a
      // slight waist to the toes, and the thigh swells out over it.
      section(0, .029, .0655, -.0455, .38);
      section(.008, .0405, .08, -.051, 1);
      section(.0195, .046, .0875, -.0595, 1);
      section(.033, .0445, .083, -.077);
      section(.05, .054, .082, -.0935);
      section(.072, .065, .0895, -.0935);
      // The stifle leans back as it rises, so it never crosses the elbow in front of it.
      section(.093, .067, .085, -.087);
      section(.114, .058, .0715, -.081);
    } else {
      // A plush column runs into a paw that is barely wider. The fringe behind the wrist hides the ankle.
      section(0, .033, .038, paw + .013, .6);
      section(.006, .0405, .0445, paw + .013, 1.1);
      section(.018, .042, .0455, paw + .0125, 1.2);
      section(.03, .0395, .0405, paw + .009, .7);
      section(.044, .0362, .0358, paw + .0015, 0, .006);
      if (fore && sit) {
        section(.062, .0355, .035, .067, 0, .005);
        section(.084, .0375, .037, .052, 0, .003);
        section(.105, .0405, .042, .038);
      } else if (fore) {
        // Standing, a short forearm widens straight out of the wrist into the breast.
        section(.054, .036, .0355, .081, 0, .005);
        section(.065, .0378, .0378, .076, 0, .003);
        section(.077, .0412, .043, .07);
      } else {
        section(.055, .0365, .038, -.158, 0, .005);
        section(.067, .0392, .0445, -.152, 0, .004);
        section(.08, .0445, .0525, -.143);
      }
    }
    const first = seams[k]!, last = seams[(k + 1) % 4]!;
    const hips = [first[0]!];
    for (let j = 1; j < 8; j++) {
      const a = (k * 8 + j) * Math.PI / 16;
      const u = Math.sin(a), v = Math.cos(a);
      const px = u * ((sit ? .093 : .096) + (sit && !fore ? .068 : .042) * Math.abs(v));
      const py = sit ? .133 + (fore ? .027 : .111) * v ** 3 + (fore ? 0 : arch(u)) : .134 - (fore ? .01 : .004) * Math.abs(v);
      const pz = -.034 + (fore ? (sit ? .133 : .17) : sit ? .142 : .166) * v;
      hips.push(skin.point(px, py, pz));
    }
    rim.push(...hips);
    hips.push(...last, ...first.slice(1, 4).reverse());
    const mid = loop.map((i, j) => {
      const top = hips[j]! * 3;
      const coord = (axis: number) => (skin.vertices[3 * i + axis]! + skin.vertices[top + axis]!) / 2;
      const a = (k * 4 + j - 2) * Math.PI / 8, v = Math.cos(a);
      // Seated, elbow and stifle nearly touch. Filling them towards each other would fold the flank.
      const flank = sit && (fore ? v < 0 : v > 0);
      return skin.point(coord(0) + (fore ? .004 : .01) * Math.sin(a),
        coord(1), coord(2) + (flank ? 0 : fore ? .005 : .01) * v);
    });
    skin.join(loop, mid);
    skin.join(mid, hips);
    for (const row of rows.slice(0, 4)) for (const [j, i] of row.entries()) cuts.add(cutKey(i, row[(j + 1) % 16]!));
    // The first nine columns face outwards.
    span(loop, mid, 8);
    span(mid, hips, 8);
    skin.joints.push({ start, end: loop[15]! + 1, joint: [x, fore ? .097 : .101, paw], swing: fore ? d : -d });
  }

  // Preserve the slope of the back and turn up into the neck over the front legs.
  let lower = rim, tier = 0;
  const trunk = (height: number, rx: number, rz: number, z: number, tilt: number, bulge: number, sag = 0) => {
    const upper = rim.map((_, i) => {
      const a = i * Math.PI / 16, u = Math.sin(a), v = Math.cos(a);
      return skin.point((rx + bulge * Math.abs(v)) * u, height + tilt * v - sag * Math.max(0, -v) ** 2, z + rz * v);
    });
    skin.join(lower, upper);
    // The rows lie furthest apart where the flank turns into the back, the rump and the shoulders.
    if (tier > 1 && tier < 5) span(lower, upper);
    tier++;
    lower = upper;
  };
  if (sit) {
    // The rump sags towards the ground, so its rows stay evenly spaced down the back.
    // The shoulders slope in under the head, and the last two rows close inside it.
    trunk(.165, .104, .145, -.039, .04, .034, .03);
    trunk(.187, .1015, .133, -.028, .03, .022, .022);
    trunk(.2075, .094, .118, -.016, .02, .012, .013);
    trunk(.224, .083, .102, -.008, .012, .006, .006);
    trunk(.2375, .069, .084, 0, .005, .002, .002);
    trunk(.252, .053, .064, .008, .002, 0);
    trunk(.285, .04, .046, .015, 0, 0);
  } else {
    // A short barrel slung low between the legs. Its section is round, not square, so the
    // shoulders fall away under the head. The row below the last one reaches back to just behind
    // the skull, where it carries the crest of the scruff. The last row closes inside the skull.
    trunk(.157, .106, .178, -.029, -.002, .026);
    trunk(.18, .1055, .175, -.03, -.003, .021);
    trunk(.2015, .0965, .16, -.0295, -.003, .015);
    trunk(.2175, .081, .136, -.0245, -.001, .01);
    trunk(.229, .063, .105, -.008, .001, .006);
    trunk(.241, .052, .088, .014, .001, .003);
    trunk(.284, .036, .046, .05, 0, .001);
  }
  skin.join(lower, [skin.point(0, sit ? .31 : .324, sit ? .018 : .055)]);
  skin.relax(.042, sit ? 4 : 3);
  if (sit) {
    skin.relax(.025, 5);
    // Smoothing thins the haunch. Fill the thigh out sideways and the buttock backwards again.
    // Both swells fade before the sole, so the heel still curls under, and into the cleft.
    const p = skin.vertices;
    for (let i = 0; i < p.length; i += 3) {
      const x = p[i]!, y = p[i + 1]!, z = p[i + 2]!, aside = Math.abs(x);
      const reach = Math.hypot(aside - .1, y - .078, z + .092) / .066;
      const seat = Math.exp(-(((aside - .07) / .045) ** 2) - ((y - .064) / .034) ** 2 - ((z + .165) / .045) ** 2);
      p[i] = x + Math.sign(x) * .0185 * Math.exp(-reach * reach) * Math.min(1, aside / .04) * ramp(y, 0, .05);
      p[i + 2] = z - .011 * seat;
    }
    // The pinned rows of the hind foot stand wider than the smoothed thigh above them. Blend that
    // ledge into one round heel. The sole and the toes in front keep their place.
    settle(skin, [.5, .5, .5], (_x, y, z) => ramp(y, .002, .03) * ramp(-z, .04, .09) * (1 - ramp(y, .08, .12)));
  }
  // Take the kinks out of the joins between wrist, shoulder, flank and neck without thinning them.
  settle(skin, [.5, -.53, .5, -.53], (_x, y) => .85 * ramp(y, .018, .05));
  // Part the coat into broad clumps after smoothing. The bib and rump stay fuller than the flank.
  const p = skin.vertices, chest = sit ? .1 : .145, length = sit ? .115 : .165;
  // The ruff crests just inside the wide jaw. Seated, it fades slowly down the breast,
  // because a sharper crest would leave a ledge under the chin in profile.
  const throat = sit ? .21 : .182, neck = sit ? .006 : .05;
  for (let i = 0; i < p.length; i += 3) {
    const x = p[i]!, y = p[i + 1]!, z = p[i + 2]!;
    if (y < .001) p[i + 1] = 0;
    if (y < .07) continue;
    const a = Math.atan2(x / .086, (z + .03) / length);
    // A bank of fur fills the undercut below the back of the skull and runs out along the spine.
    // Its crest meets the skull where that turns vertical. The two surfaces then join in an open
    // angle, not in the sharp fold that bakes into the rim of a helmet.
    const scruff = Math.exp(-(((y - (sit ? .226 : .236)) / .034) ** 2) - ((z + (sit ? .1 : .07)) / .05) ** 2 - (x / .07) ** 2);
    // The belly hangs in a soft curve between the two pairs of legs.
    const belly = sit ? 0 : Math.exp(-((x / .07) ** 2) - ((y - .1) / .03) ** 2 - ((z + .03) / .085) ** 2);
    // Breast fur pads the hollow between the sternum and each shoulder, then hangs a little
    // below the rib cage between the forelegs.
    const breast = Math.exp(-((Math.abs(x) - .06) ** 2 + (y - (sit ? .172 : .158)) ** 2 + (z - (sit ? .07 : .105)) ** 2) / .00145);
    const apron = Math.exp(-((x / .034) ** 2) - ((y - (sit ? .112 : .092)) / .024) ** 2 - ((z - (sit ? .085 : .115)) / .045) ** 2);
    // The bib swells slowly below the throat, narrows and turns under between the forelegs.
    const crest = sit ? .172 : .15, taper = .052 + .3 * Math.max(0, y - crest + .03), turn = y < crest ? .03 : .052;
    const bib = Math.exp(-((x / taper) ** 2) - ((y - crest) / turn) ** 2 - ((z - chest) / .05) ** 2);
    const clump = .0034 * (1 + .9 * bib) * Math.min(1, (y - .07) / .06) * Math.cos(8 * Math.abs(a) + 46 * y);
    const rump = Math.exp(-((x / .066) ** 2) - ((y - (sit ? .13 : .168)) / .05) ** 2 - ((z + .19) / .05) ** 2);
    // A ruff rolls out under the jaw and down into the bib, so the head nests in fur instead of
    // meeting a straight neck. It fades behind the shoulders, where the scruff takes over.
    const around = Math.atan2(Math.abs(x), z - neck), front = Math.max(0, Math.cos(around));
    const fade = Math.min(1, Math.max(0, (z - neck + .04) / .06));
    const spread = !sit ? .024 : y < throat ? .046 : .026;
    const ruff = fade * fade * (3 - 2 * fade) * Math.exp(-(((y - throat) / spread) ** 2))
      * (1 + .25 * Math.cos(6 * around + 40 * (throat - y)));
    const roll = (.008 + (sit ? .016 : .011) * front * front) * ruff;
    p[i] = x + clump * Math.sin(a) + Math.sign(x) * (roll * Math.sin(around) + .005 * breast);
    p[i + 1] = y + (sit ? .018 : .022) * scruff + .003 * ruff - .008 * apron - .006 * belly;
    p[i + 2] = z + clump * Math.cos(a) + (sit ? .0195 : .022) * bib - .006 * rump - (sit ? .015 : .005) * scruff + roll * front
      + .01 * breast;
  }
  s.skin(refine(skin, cuts), ["#fcfcff", 19]);
}

export function demi(s: Sculpt, sit: boolean): void {
  // The face keeps its layout at 1.12 times the former size around this origin. The groom, the
  // eye sockets and the mouth in dogCoat are measured from the standing one.
  const y = sit ? .288 : .272, z = sit ? .045 : .122;
  const silk: [string, number] = ["#fcfcff", 19.2];
  puppy(s, sit);
  s.limb([0, sit ? .096 : .176, -.153], 1, () => {
    // A thick plume that leaves the rump low and rolls forward like whipped cream, leaning to one
    // side, until its rounded end rests on the back. The roll stays just wider than the plume is
    // thick, so its inner wall never folds and a dimple is left in profile. From the village camera
    // its top shows above the crown.
    const roll: Knot[] = [
      [0, .168, -.128, .028, .032], [.001, .176, -.178, .041, .049], [.003, .191, -.226, .047, .058],
      [.006, .2145, -.2605, .0495, .063], [.01, .251, -.2725, .051, .065], [.014, .283, -.2495, .051, .065],
      [.018, .292, -.2115, .0495, .063], [.023, .2755, -.177, .0445, .0565], [.028, .245, -.164, .035, .0445],
      [.0325, .219, -.178, 0, 0],
    ];
    // Seated, the same roll rides down with the rump and leans on the lower back, so it never
    // unrolls on the way. Only the root changes: its open ring sits small and deep, above the arch
    // that rises between the thighs.
    const plume = sit ? roll.map(([x, y, z, width, depth], i): Knot => i === 0 ? [0, .115, -.094, .011, .011]
      : i === 1 ? [x, .107, -.15, .03, .034] : [x, y - .073, z + .028, width, depth]) : roll;
    // The first axis of the section points away from the centre of the roll.
    const coat = sweep(s, plume, [1, 0, 0], ["#fcfcff", 19.3], 20, (p, t, u, v) => {
      const body = Math.sin(Math.PI * t), outer = Math.max(0, u);
      // Broad, shallow waves on the outside only. The inner wall is drawn in to clear the centre.
      p.multiplyScalar(1 + .035 * body * (.5 + .5 * u) * Math.cos(3 * Math.atan2(u, v) - 7 * t));
      if (u < 0) p.x *= 1 - .1 * body;
      // The outside narrows to a dome, so the top of the roll is round when seen from the front.
      p.z *= 1 - .16 * body * outer * outer;
      // Slanted locks stand a few millimetres proud of the roll and break up its outline.
      p.x *= 1 + .07 * body * outer * Math.sin(35 * t + 2.2 * v);
      // The path closes in a cone. Fill its last two rings to a dome, so the plume ends in a soft
      // round tuft and not in a hook.
      p.multiplyScalar(1 + 3.3 * Math.max(0, 9 * t - 8) ** 2);
    }, 3);
    // Two periodic coordinates and the distance to the tip carry the groom around the roll.
    const hair = coat.getAttribute("pigment");
    for (let i = 0; i < hair.count; i++) {
      const a = (i % 20) * Math.PI / 10;
      hair.setXYZ(i, .5 + .5 * Math.cos(a), .5 + .5 * Math.sin(a), Math.floor(i / 20) / 27);
    }
  }, "wag");

  // An oversized cotton-ball head: the eyes and the tiny muzzle sit in its lower third, under a
  // steep, domed forehead. A round chin drops straight below the mouth, and the jaw opens early into
  // wide cheeks. The nose is then a short step out of a ball and not the end of a cone in profile.
  // Behind the cheeks the loops follow a true ellipse, nearly as deep as the head is wide, and crowd
  // towards the pole. The skull is a ball from the side, from behind and from above.
  // Fur falls from the back of the skull onto the withers: [backwards, down] for the last four slices.
  // Standing, it turns under in a round lap. Swept any further back, it ends in a spur over the spine.
  const nape = sit ? [[.006, .0075], [.013, .013], [.011, .0095], [.0055, .0055]]
    : [[.006, .003], [.021, .009], [.03, .009], [.022, .011]];
  const lay = (row: number, axis: number): number => {
    const i = Math.floor(row - 15), from = nape[i]?.[axis] ?? 0;
    return from + ((nape[i + 1]?.[axis] ?? 0) - from) * (row - 15 - i);
  };
  skull(s, [
    [.154, -.007, 0, 0, 0], [.1525, -.009, .0205, .015, .0195], [.1475, -.011, .036, .024, .031],
    [.135, -.011, .0495, .033, .046], [.1215, -.006, .061, .044, .0615], [.1095, .002, .073, .063, .0775],
    [.0975, .011, .087, .086, .0935], [.085, .0195, .1015, .1055, .108], [.07, .0265, .117, .1225, .1205],
    [.051, .032, .1305, .1375, .1305], [.029, .0355, .141, .149, .137], [.004, .0375, .1475, .156, .1395],
    [-.022, .038, .149, .158, .1395], [-.05, .0375, .1435, .1535, .1335], [-.077, .0365, .1335, .1435, .1235],
    [-.101, .0355, .119, .128, .109], [-.122, .0345, .1005, .108, .091], [-.139, .0335, .0785, .0845, .071],
    [-.152, .0325, .053, .057, .048], [-.162, .032, 0, 0, 0],
  ], silk, 48, row => (row > 3 && row < 12) || (row > 13 && row < 19), (p, row, u, v) => {
    if (v < 0) {
      // Pass from the tapered chin to plump cheeks behind the mouth. A stronger bulge squares the jaw.
      const cheek = Math.min(1, Math.max(0, (row - 4) / 4)), back = Math.min(1, Math.max(0, (row - 10) / 4));
      p.x *= 1 + .1 * v * Math.min(1, row / 7) * (1 - cheek)
        + .17 * cheek * (1 - back) * v * v * (1 - v * v) - .04 * back * v * v;
    }
    // Lean the upper half of each loop forwards. The forehead swells over the brow in profile,
    // while the eyes below it keep their place. The lean eases off towards the crown and the temples,
    // so the fringe is a dome and never a block with a cut corner.
    const dome = (1 - .38 * ramp(p.y, .095, .17)) * (1 - .3 * Math.min(1, (p.x / .12) ** 2));
    p.z += .017 * dome * ramp(p.y, .055, .115) * ramp(p.z, -.01, .06);
    if (row > 0 && row < 5) {
      // Two soft whisker pads with a shallow philtrum between them.
      const near = Math.min(1, 5 - row), pad = near * Math.exp(-((Math.abs(u) - .8) ** 2) * 9 - ((v + .45) ** 2) * 7);
      p.x *= 1 + .1 * pad;
      p.z += .005 * pad;
      if (v < 0) p.z -= .003 * near * Math.exp(-((p.x / .005) ** 2));
    }
    const x = Math.abs(p.x);
    if (row > 2 && row < 11) {
      // Ease the bridge between the eyes into one upright plane that runs up into the forehead,
      // so their sockets do not leave a wedge on the brow.
      p.z -= .0045 * Math.exp(-((x / .029) ** 2) - ((p.y - .05) / .027) ** 2);
      // Bed the lens in the coat. The bed is wider than the lens, so the facets hanging from the
      // brow reach its plane before they cross the upper rim and the button eye stays round.
      const dx = x - .056, dy = p.y - .0347;
      const bed = Math.exp(-(((dx * dx + dy * dy) / .0011) ** 2));
      p.z += (.1028 - .388 * dx - .453 * dy - p.z) * bed;
      p.z += .005 * Math.exp(-(((x - .073) / .028) ** 2) - ((p.y + .026) / .022) ** 2);
    }
    if (row > 7 && row < 19) {
      // Broad waves in the skin itself deepen from the crown to the edge of the jaw.
      // Six vertices span each wave, and both ends fade so no lock has a cut edge.
      const depth = .007 + .02 * Math.min(1, Math.max(0, (.45 - v) / 1.1));
      // Each wave leans to one side, so it reads as a lock lying over the next and not as a flute.
      const around = Math.atan2(Math.abs(u), v), wave = 8 * around + .3 * row;
      const tuft = depth * Math.sin(Math.PI * (row - 7) / 12) * Math.cos(wave + .4 * Math.cos(wave));
      p.x *= 1 + tuft;
      p.y += .13 * v * tuft;
      // Short side hair crosses those locks on the cheek and ruffles the outline in front of the ear.
      const wisp = Math.exp(-(((v + .35) / .4) ** 2) - ((row - 10.5) / 2) ** 2) * Math.cos(2.4 * row + 5 * around);
      p.x += .0022 * wisp * u;
      // Below the root the cheek fills out towards the ear, so no groove opens between them.
      p.x += .004 * u * Math.exp(-(((p.y - .02) / .06) ** 2) - ((p.z + .012) / .04) ** 2);
      // The scalp swells where the ear leaves it, so the two surfaces meet at a shallow angle.
      const root = .006 * Math.exp(-(((x - .121) / .046) ** 2) - ((p.y - .115) / .046) ** 2 - ((p.z + .028) / .068) ** 2);
      // Down fills the lower cheek, so the face stays one round outline in front of both ears.
      const down = .007 * Math.exp(-(((v + .45) / .35) ** 2) - ((row - 10) / 2.6) ** 2);
      p.x += Math.sign(p.x) * (root + down * Math.abs(u));
      p.y += root;
      // The lower edge of the coat settles on the nape in broad, barely uneven locks. It builds from
      // behind the cheeks, leaving the chin round, and fades before the pole. Any deeper lap cuts
      // a dark notch over the spine.
      const rear = Math.min(1, (row - 7) / 6), under = Math.min(1, Math.max(0, (-v - .1) / .7));
      const hem = rear * rear * (3 - 2 * rear) * under * under * (3 - 2 * under) * (1 - ramp(row, 15.6, 19));
      const lap = Math.cos(6 * Math.atan2(Math.abs(u), -v) - .35 * (row - 13));
      p.y -= hem * (.0035 + .0015 * lap);
      p.z -= .003 * hem;
      // The last loops sweep back and down over the nape, furthest above the spine. The head keeps
      // its round lower edge from behind, and in profile the coat runs on into the back.
      const drape = under * under * (3 - 2 * under) * (1 + .1 * lap);
      p.y -= lay(row, 1) * drape;
      p.z -= lay(row, 0) * drape;
    }
    p.y += y;
    p.z += z;
  });
  // A small inverted triangle, broad at the top and set into the end of the muzzle. Its front is
  // planed flat, so it reads as leather and not as a bead. The top is shallow, because the village
  // camera adds its depth to its height.
  s.loft([
    [y - .0035, 0, 0, z + .1535], [y + .0005, .0052, .0058, z + .1535],
    [y + .0065, .0112, .0092, z + .152], [y + .0132, .0172, .0098, z + .1485],
    [y + .0182, .015, .0078, z + .1435], [y + .0205, 0, 0, z + .1385],
  ], black, 16, (p, _, _u, v) => { p.z -= .0024 * Math.max(0, v) ** 4; });
  s.ball([0, y - .028, z + .1505], [.015, .0112, .0078], "#ff8192", [-.35, 0, 0], 12);

  for (const d of sides) {
    // A round button, as wide as in the portrait. Above a radius of .02 the lens takes the finer
    // grid, which keeps its outline a circle in close-ups.
    s.eye([.056 * d, y + .0347, z + .1036], [.0202, .0212, .0103], "onyx");
    s.limb([.118 * d, y + .108, z - .012], d, () => {
      // A soft, hanging ear of long fur. Its broad root lies along the skull from the crown to the
      // temple and surfaces at a shallow angle, so no edge marks where it starts. Both margins stay
      // under the scalp until the ear has passed the temple. From there it wraps the side of the
      // head like a cape: the outside turns the corner from the cheek to the nape in one curve.
      // It is widest beside the cheek and loses its depth on the way down to a light, thin end.
      // The upper half keeps close to the curve of the skull, and the lower half falls almost plumb.
      const flap: Knot[] = [
        [.06, .132, -.022, 0, 0], [.087, .125, -.024, .046, .0195], [.1165, .104, -.026, .061, .024],
        [.1425, .0735, -.028, .069, .027], [.1565, .039, -.03, .072, .029], [.1645, .003, -.032, .0715, .0305],
        [.1695, -.0305, -.034, .0705, .0305], [.173, -.0615, -.036, .0695, .0285], [.175, -.0915, -.038, .066, .0245],
        [.174, -.1185, -.0395, .0585, .019], [.1705, -.1395, -.0405, .0435, .0125], [.1675, -.1535, -.0405, 0, 0],
      ];
      sweep(s, flap.map(([px, py, pz, width, depth]): Knot => [d * px, y + py, z + pz, width, depth]),
        [.74 * d, .65, 0], ["#fcfcff", 19.1], 26, (p, t, u, v) => {
          // Mirroring reverses the section, so `front` always points at the face.
          const front = u * d;
          // Every offset narrows with the ear, or the last ring tilts and the round end looks cut.
          const close = Math.min(1, (1 - t) / .2);
          // The curve through the knots runs straight at the tip. Fill the last ring to half an ellipse.
          p.multiplyScalar(1 + 7 * Math.max(0, t - .91));
          // Both faces are a little fuller than an oval. The back swells further where it closes the
          // hollow behind the cheek, and is flat again well above the end. Carried any lower, that
          // swelling turns the ear into a pouch.
          p.z *= Math.abs(v) ** -.1;
          if (v < 0) p.z *= 1 + .42 * ramp(t, .1, .3) * (1 - ramp(t, .5, .86));
          // Long, shallow locks run down both faces, drift sideways and deepen towards the end.
          const lock = close * ramp(t, .3, .75) * Math.cos(6 * front + 2 * t - .8);
          p.z *= 1 + .075 * lock;
          // Behind, the root starts narrow and thin and widens on the way down. Its hairline runs
          // diagonally across the skull, so the rear quarter view never meets a square corner.
          if (front < 0) {
            p.x *= 1 - .4 * (1 - ramp(t, .1, .55));
            if (v > 0) p.z *= 1 + .3 * front * (1 - ramp(t, .45, .85));
          }
          // Bend the section around the skull. The rear margin dives below the scalp for the upper
          // half and still curls in towards the nape below it. The front one stays against the cheek.
          const drop = front > 0 ? .03 - .012 * ramp(t, .62, .92)
            : .05 + .014 * ramp(t, .2, .45) - .022 * ramp(t, .55, .9);
          p.z -= drop * close * u * u;
          // The light end hangs in one slow ripple.
          p.z -= .004 * close * ramp(t, .5, .85) * Math.sin(2.8 * front + .5);
          // Shallow tufts break the long margins without changing the shape of the ear.
          p.x *= 1 + .032 * close * ramp(t, .3, .6) * Math.sin(22 * t + 2.5 * v);
          // The root lies flat on the skull, then the ear turns slightly to the front. Any further
          // and the rear margin swings out from the head like a wing.
          const twist = .06 + .14 * ramp(t, .15, .7), c = Math.cos(twist), k = d * Math.sin(twist);
          p.set(p.x * c + p.z * k, p.y, p.z * c - p.x * k);
          // Three locks end at different lengths. The offset stays smaller than the gap to the tip,
          // so the last ring never folds over the point that closes it.
          p.y += .005 * ramp(t, .5, .85) * Math.min(1, (1 - t) / .1) * Math.cos(7 * front + .6);
        }, 2);
    }, "lean");
  }
}

export function sola(s: Sculpt): void {
  const coral = "#f37f56", cream = "#fbe3c9";
  // The head is modelled level, then lifted from the neck so the chin clears the chest. Lenses
  // keep their fixed tilt, so the eyes and their beds are placed after this turn.
  const nod = (p: Vector3): Vector3 => {
    const dy = p.y - .549, dz = p.z - .1;
    return p.set(p.x, .559 + .9902 * dy + .1395 * dz, .1 + .9902 * dz - .1395 * dy);
  };
  const ease = (t: number, from: number, to: number): number => {
    const k = Math.min(1, Math.max(0, (t - from) / (to - from)));
    return k * k * (3 - 2 * k);
  };
  // Markings live in the vertex colours, so they stay on the sculpt when a contour moves.
  const dye = (skin: BufferGeometry, colour: string, mask: (x: number, y: number, z: number, i: number) => number): void => {
    const at = skin.getAttribute("position"), tint = skin.getAttribute("pigment"), to = new Color(colour);
    for (let i = 0; i < at.count; i++) {
      const w = mask(Math.abs(at.getX(i)), at.getY(i), at.getZ(i), i);
      const r = tint.getX(i), g = tint.getY(i), b = tint.getZ(i);
      tint.setXYZ(i, r + (to.r - r) * w, g + (to.g - g) * w, b + (to.b - b) * w);
    }
  };
  // Drop a point onto a finished skin along `out`, and leave it `lift` proud of the surface.
  const ray = new Ray(), a = new Vector3(), b = new Vector3(), c = new Vector3(), hit = new Vector3();
  const cast = (skin: BufferGeometry, from: Vector3, out: Vector3, lift: number): Vector3 => {
    const at = skin.getAttribute("position"), index = skin.index!;
    ray.origin.copy(from).addScaledVector(out, .1);
    ray.direction.copy(out).negate();
    let near = Infinity;
    for (let i = 0; i < index.count; i += 3) {
      a.fromBufferAttribute(at, index.getX(i));
      b.fromBufferAttribute(at, index.getX(i + 1));
      c.fromBufferAttribute(at, index.getX(i + 2));
      if (ray.intersectTriangle(a, b, c, true, hit)) near = Math.min(near, hit.distanceTo(ray.origin));
    }
    return ray.at((Number.isFinite(near) ? near : .1) - lift, new Vector3());
  };
  // Five-pointed foil pressed onto the skin. Every point is cast on its own, so the foil follows
  // the curve instead of hovering above it or sinking in.
  const star = (skin: BufferGeometry, [x, y, z]: XYZ, facing: XYZ, size: number, colour = "#f9c55a"): void => {
    const foil = new Surface(), out = new Vector3(...facing).normalize();
    const right = new Vector3(0, 1, 0).cross(out).normalize(), up = new Vector3().crossVectors(out, right);
    for (let k = 0; k < 11; k++) {
      const angle = Math.PI / 2 + (k - 1) * Math.PI / 5, r = k ? size * (k % 2 ? 1 : .47) : 0;
      const from = new Vector3(x, y, z).addScaledVector(right, r * Math.cos(angle)).addScaledVector(up, r * Math.sin(angle));
      const point = cast(skin, from, out, k ? .0015 : .003);
      foil.point(point.x, point.y, point.z);
      if (k) foil.indices.push(0, k, k % 10 + 1);
    }
    s.skin(foil, [colour, 3]);
  };

  // A short, plump barrel on sturdy legs. The outer halves of four leg loops form the first
  // ring of the torso, and their inner halves share the seams under the belly.
  const hide = new Surface(), navel = hide.point(0, .218, -.03);
  const seam = (x: number, y: number, z: number, floor: number) => [
    hide.point(x, y, z), hide.point(x * .86, floor + .009, z * .82 - .005),
    hide.point(x * .53, floor, z * .55 - .013), hide.point(x * .24, floor, z * .28 - .021), navel,
  ];
  const seams = [
    seam(0, .285, .142, .207), seam(.082, .3, -.03, .213),
    seam(0, .285, -.222, .221), seam(-.082, .3, -.03, .213),
  ];
  const rim: number[] = [];
  for (let k = 0; k < 4; k++) {
    const d = k < 2 ? 1 : -1, fore = k === 0 || k === 3;
    const x = d * (fore ? .077 : .073), paw = fore ? .105 : -.158, start = hide.count;
    let loop = [hide.point(x, 0, paw + .012)];
    const section = (y: number, width: number, depth: number, z: number, hoof = 0, feather = 0) => {
      // A hoof has straight flanks and two blunt toes. The columns beside the front one close in
      // on it, so the cleft is a narrow slit and not a wide notch.
      const plane = (n: number) => hoof ? Math.sign(n) * Math.abs(n) ** .8 : n;
      const next = Array.from({ length: 16 }, (_, j) => {
        const angle = (k * 4 + j - 2) * Math.PI / 8, u = Math.sin(angle), v = Math.cos(angle);
        const toe = hoof > 0 && v > .9, slit = toe && v > .99;
        const across = toe && !slit ? .3 * Math.sign(u) : plane(u);
        const ahead = slit ? 1 - .42 * hoof : toe ? 1 : plane(v);
        // The legs stand slightly apart at the ground and lean in towards the shoulder.
        return hide.point(x - d * .07 * y + width * across, y, z + depth * ahead - feather * Math.max(0, -v) ** 2);
      });
      hide.join(loop, next);
      loop = next;
    };
    // A small, planed hoof with a bevelled sole narrows upwards. The cuff of fur starts wider, in a
    // row of its own, so horn and coat part along a clean step. The leg above it is a sturdy column
    // that widens steadily into the shoulder, without a thin wrist.
    section(0, .0215, .0275, paw + .0085, 1);
    section(.0035, .0232, .0292, paw + .0082, 1);
    section(.017, .0218, .0262, paw + .0055, .85);
    section(.0275, .02, .0228, paw + .0025, .45);
    section(.0305, .0222, .0236, paw + .001);
    section(.04, .0262, .0268, paw - .002, 0, .003);
    section(.066, .0252, .0258, paw - .004);
    if (fore) {
      section(.112, .0258, .0268, .0985);
      section(.158, .0298, .0322, .0895);
      section(.206, .0356, .0438, .0755);
    } else {
      // The hock steps back under the rump, then a full thigh rolls forward over it.
      section(.104, .0248, .0268, -.178);
      section(.13, .0272, .0345, -.178);
      section(.165, .0325, .0432, -.158);
      section(.21, .0438, .0578, -.137);
    }
    const first = seams[k]!, last = seams[(k + 1) % 4]!, hips = [first[0]!];
    for (let j = 1; j < 8; j++) {
      const angle = (k * 8 + j) * Math.PI / 16, u = Math.sin(angle), v = Math.cos(angle);
      hips.push(hide.point(u * (.082 + .06 * Math.abs(v)), .3 - .015 * Math.abs(v), -.03 + (fore ? .172 : .192) * v));
    }
    rim.push(...hips);
    hips.push(...last, ...first.slice(1, 4).reverse());
    const mid = loop.map((i, j) => {
      const angle = (k * 4 + j - 2) * Math.PI / 8, bulge = fore ? .004 : .01;
      const half = (axis: number) => (hide.vertices[3 * i + axis]! + hide.vertices[3 * hips[j]! + axis]!) / 2;
      return hide.point(half(0) + bulge * Math.sin(angle), half(1), half(2) + bulge * Math.cos(angle));
    });
    hide.join(loop, mid);
    hide.join(mid, hips);
    // The pivot follows the lean of the leg, so it stays inside the shoulder and the thigh.
    hide.joints.push({ start, end: loop[15]! + 1, joint: [x - d * .0175, .25, paw], swing: fore ? d : -d });
  }
  let lower = rim;
  for (const [height, rx, rz, z, tilt, bulge] of [
    [.33, .082, .186, -.032, -.006, .056], [.361, .072, .173, -.026, -.002, .042],
    [.387, .06, .138, -.006, -.008, .033], [.403, .054, .094, .04, -.012, .02],
    [.425, .049, .062, .078, -.006, .007],
  ] as const) {
    const upper = rim.map((_, i) => {
      const u = Math.sin(i * Math.PI / 16), v = Math.cos(i * Math.PI / 16);
      return hide.point((rx + bulge * Math.abs(v)) * u, height + tilt * v, z + rz * v);
    });
    hide.join(lower, upper);
    lower = upper;
  }
  hide.join(lower, [hide.point(0, .44, .078)]);
  hide.relax(.061, 3);
  // Take the remaining kinks out of the shoulder, stifle and flank without thinning them.
  settle(hide, [.5, -.53], (_x, y) => .8 * ease(y, .07, .12));
  // Model the muscle after smoothing: heavy round haunches that fill out behind the thigh, a soft
  // shoulder, a drawn waist and a small, proud chest that shows below the mane.
  for (const [x, y, z, radius, dx, dz] of [
    [.076, .285, -.15, .057, .014, 0], [.04, .305, -.2, .046, .003, -.008],
    [.068, .28, .085, .045, .006, 0], [.078, .3, -.035, .046, -.004, 0], [0, .3, .145, .046, 0, .01],
  ] as const) {
    const p = hide.vertices;
    for (let i = 0; i < p.length; i += 3) {
      if (p[i + 1]! < .09) continue;
      const reach = Math.hypot(Math.abs(p[i]!) - x, p[i + 1]! - y, p[i + 2]! - z) / radius;
      const w = Math.exp(-reach * reach);
      p[i]! += Math.sign(p[i]!) * dx * w;
      p[i + 2]! += dz * w;
    }
  }
  // The coat lies in long, shallow swells over the back and deepens towards the rump.
  for (let i = 0; i < hide.vertices.length; i += 3) {
    const p = hide.vertices, x = p[i]!, y = p[i + 1]!, z = p[i + 2]!;
    const nap = (.001 + .0012 * ease(z, -.06, -.17)) * ease(y, .25, .33) * Math.cos(47 * z + 31 * Math.abs(x));
    p[i] = x + .6 * nap * Math.min(1, Math.max(-1, x / .04));
    p[i + 1] = y + nap;
  }
  // The neck is waisted, never a column. It spreads into the breast under the mane and opens again
  // into the jaw and the nape. Its first ring is hidden by the mantle, its last lies in the head.
  // Behind the ears it is deeper and wider than in front. This thick nape fans out steadily from under
  // the skull and lands on the arch of the upper petals, while the throat stays slender.
  let throat: number[] = [];
  for (const [y, rx, rz, z, nape, spread] of [
    [.388, .063, .066, .084, .07, 0], [.418, .0565, .0635, .089, .08, .2], [.446, .052, .0625, .0935, .0905, .365],
    [.472, .053, .0665, .0965, .0885, .275], [.496, .055, .07, .098, .0865, .2],
  ] as const) {
    const ring = Array.from({ length: 20 }, (_, j) => {
      const u = Math.sin(j * Math.PI / 10), v = Math.cos(j * Math.PI / 10);
      return hide.point(rx * (1 + spread * ease(-v, -.35, .6)) * u, y, z + (v < 0 ? nape : rz) * v);
    });
    if (throat.length) hide.join(throat, ring);
    throat = ring;
  }
  const coat = s.skin(hide, [coral, 11]);
  // Cream runs unbroken from the throat over the breast to the belly, and again below the tail.
  // It narrows on the neck, so coral turns the corner on both sides of the throat.
  dye(coat, cream, (x, y, z) => {
    const slim = ease(y, .4, .44);
    return Math.max(
      ease(x, .064 - .012 * slim, .034 - .014 * slim) * ease(z, .075, .118) * ease(y, .192, .225),
      .92 * ease(x, .068, .036) * ease(y, .26, .23) * ease(y, .18, .205),
      ease(x, .05, .02) * ease(z, -.165, -.195) * ease(y, .345, .32),
    );
  });
  // Light bounces off the mane onto the shaded throat. Without it the cream there turns lilac.
  dye(coat, "#ffcf9f", (x, y, z) => .55 * ease(y, .385, .425) * ease(x, .05, .02) * ease(z, .09, .12));
  dye(coat, "#3b2c2d", (_x, y) => ease(y, .0302, .0278));
  // Loose down hangs from the throat. The locks are flat and overlap widely, so they read as one soft
  // bib, and their ends stay hidden among the roots of the mane. Separate tips would look like teeth.
  // The outer pair takes a tone between cream and coral.
  for (const [a, drop, width, colour] of [
    [0, .066, .0215, "#ffdebc"], [.5, .063, .0205, "#ffdebc"], [-.5, .064, .0205, "#ffdebc"],
    [1, .06, .018, "#f8ac83"], [-1, .058, .018, "#f8ac83"],
  ] as const) {
    const at = (t: number, lift: number, w: number): Knot => [
      (.052 + lift) * Math.sin(a), .47 - drop * t, .0925 + (.062 + lift) * Math.cos(a), w * width, .25 * w * width,
    ];
    sweep(s, [at(0, -.009, .8), at(.32, .001, 1), at(.62, .0035, 1), at(.86, .0045, .78), at(1, .004, 0)],
      [Math.sin(a), .1, Math.cos(a)], [colour, 11], 7);
  }
  // A handful of small stars is scattered over each haunch. The last one turns the corner to the rump.
  for (const d of sides) {
    for (const [y, z, size] of [
      [.349, -.122, .0085], [.341, -.152, .0125], [.327, -.101, .0095], [.318, -.133, .0105],
      [.309, -.164, .0095], [.294, -.112, .0075],
    ] as const) star(coat, [d * .085, y, z], [d * .94, .34, 0], size);
    star(coat, [d * .058, .325, -.2], [d * .55, .3, -.78], .0105);
  }

  s.limb([0, .345, -.195], 1, () => {
    // A short, flicked leaf: broad just above the rump, then drawn out to a soft point. Coral runs
    // up its front almost to the end, and the ivory underside shows from behind.
    const tuft = sweep(s, [
      [0, .332, -.184, 0, 0], [0, .349, -.21, .0245, .0185], [0, .3665, -.2285, .0295, .0212],
      [0, .385, -.2405, .0265, .0188], [0, .402, -.247, .018, .0132], [0, .4155, -.2485, .0085, .0068],
      [0, .4225, -.248, 0, 0],
    ], [0, -.5, -.85], [coral, 11], 16, (p, t, u, v) => {
      p.multiplyScalar(1 + .045 * Math.cos(3 * Math.atan2(Math.abs(u), v) + 5 * t));
    });
    dye(tuft, "#fdf3e6", (_x, _y, _z, i) => {
      const row = Math.floor((i + 15) / 16), v = Math.cos((i - 1) * Math.PI / 8);
      return Math.max(ease(row, 3.4, 5), row > 5 ? 1 : ease(v, -.2, .5) * ease(row, .4, 1.6));
    });
  }, "wag");

  // A tall, round forehead over full cheeks. The face opens early behind a short, soft muzzle,
  // so in profile the nose is a small step out of a round head and not the end of a cone.
  const skin = new Surface(), p = new Vector3();
  let previous: number[] = [];
  const slices: Slice[] = [
    [.249, .507, 0, 0, 0], [.247, .506, .02, .019, .018], [.2395, .505, .036, .031, .031],
    [.228, .506, .049, .042, .042], [.2165, .511, .0625, .054, .0515], [.2065, .52, .079, .073, .064],
    [.1965, .531, .095, .0975, .0785], [.183, .54, .107, .1165, .0905], [.163, .5455, .1145, .13, .099],
    [.137, .548, .1175, .138, .1045], [.107, .549, .1175, .14, .1055], [.075, .549, .114, .136, .103],
    [.044, .549, .104, .124, .095], [.015, .549, .081, .098, .0765], [-.0045, .549, .043, .052, .0415],
    [-.0125, .549, 0, 0, 0],
  ];
  // The opening is an almond around a round iris, with ivory left on both sides. Together with the
  // lash, the upper lid hides the top sixth of the coloured disc and clears the catchlight. Any lower
  // and the gaze turns into a glare. The lower lid just touches the disc.
  // Only the outer corner is raised, by `flick`.
  const eye = { x: .068, y: .59, z: .1932, inner: .0405, outer: .044, upper: .0235, lower: .0345, flick: .0045, iris: .0325 };
  for (const [row, [z, y, width, up, down]] of slices.entries()) {
    const ring = Array.from({ length: width ? 32 : 1 }, (_, j) => {
      const u = width ? Math.sin(j * Math.PI / 16) : 0, v = width ? Math.cos(j * Math.PI / 16) : 0;
      p.set(width * u, y + (v > 0 ? up : down) * v, z);
      // The bridge narrows between the eyes. Below them the cheeks hold their full width, then
      // turn quickly under into a small chin. The fullness fades towards the round nape.
      p.x *= v < 0 ? 1 + ease(row, 2, 6) * (1 - .6 * ease(row, 9, 13)) * (-.3 * v * (1 - v * v) - .17 * v * v)
        : 1 - .16 * v * Math.min(1, Math.max(0, (8 - row) / 3));
      if (row > 0 && row < 5 && v < 0) {
        // The lip is fullest at the corners of the mouth and creased below the nose.
        p.z += .0025 * Math.exp(-((Math.abs(u) - .8) ** 2) * 11);
        p.z -= .0025 * Math.exp(-((p.x / .006) ** 2));
      }
      nod(p);
      return skin.point(p.x, p.y, p.z);
    });
    if (row) skin.join(previous, ring);
    previous = ring;
  }
  // Split the skin around both eyes, from the bridge to the temple and down to the cheek. The lids
  // are sculpted after that, on the finer points, so they are folds and not bent facets.
  const cuts = new Set<number>(), knot = (row: number, j: number) => 1 + (row - 1) * 32 + j;
  for (let row = 4; row < 8; row++) for (let j = 2; j < 10; j++) for (const k of [j, 31 - j]) {
    const near = knot(row, k), beside = knot(row, k + 1), far = knot(row + 1, k), across = knot(row + 1, k + 1);
    for (const [from, to] of [[near, beside], [far, across], [near, far], [beside, across], [beside, far]] as const) {
      cuts.add(cutKey(from, to));
    }
  }
  const mask = refine(skin, cuts);
  for (let i = 0; i < mask.vertices.length; i += 3) {
    const at = mask.vertices, y = at[i + 1]!, z = at[i + 2]!;
    // Undo the nod to find the slice. Everything behind the temple keeps its shape.
    const front = ease(.1 + .9902 * (z - .1) + .1395 * (y - .559), .13, .17);
    // The eyes sit wide, where the face turns to the side. A slightly domed bed in the plane
    // of the lens closes over its rim, and lets go before the wall of the skull behind it.
    const dx = Math.abs(at[i]!) - eye.x, dy = y - eye.y, r = dx * dx + dy * dy;
    const bed = (eye.z + .003 - .388 * dx - .453 * dy - r - z) * Math.exp(-((r / .0027) ** 4));
    // A padded fold follows the arch of the upper lid and a slimmer one cradles the lower lid.
    // Both turn up towards the outer corner. The brow above is a faint swell. The upper crest stays
    // clear of the opening, or the fold would hang over the lens and lower the lid again.
    const lid = .0036 * Math.exp(-((dx / .036) ** 2) - ((dy - .03 +(dx > 0 ? 3.5 : 7) * dx * dx) / .0105) ** 2)
      + .0018 * Math.exp(-((dx / .034) ** 2) - ((dy + .0385 - (dx > 0 ? 13 : 8) * dx * dx) / .008) ** 2);
    const brow = .002 * Math.exp(-((dx / .034) ** 2) - ((dy - .054) / .015) ** 2);
    // A round apple of the cheek carries the lower lid and fills the front quarter view.
    const apple = .004 * Math.exp(-(((dx - .005) / .024) ** 2) - ((dy + .05) / .016) ** 2);
    at[i + 2] = z + front * (bed + lid + brow + apple);
  }
  const head = s.skin(mask, [coral, 11.125]);
  // Clean cream surrounds each eye, widest over the lid and at the inner corner. It runs down
  // beside the nose into the muzzle, under the chin and back to the throat. The bridge stays coral.
  dye(head, cream, (x, y, z) => Math.max(
    ease(z, .12, .165) * ease(Math.min(
      Math.hypot((x - .067) / .052, (y - .602) / .046), Math.hypot((x - .037) / .02, (y - .552) / .036),
      Math.hypot(x / .062, (y - .515) / .038),
    ), 1.12, .86),
    ease(x, .052, .028) * ease(z, .095, .13) * ease(y, .505, .485),
  ));
  // One larger star with small ones scattered around it, and a quiet echo on the back of the head.
  for (const [x, y, size] of [
    [-.009, .645, .0155], [-.036, .661, .0085], [.018, .671, .0095], [.041, .656, .0085],
    [.022, .634, .0075], [-.017, .68, .007],
  ] as const) {
    const at = nod(new Vector3(x, y, .188));
    star(head, [at.x, at.y, at.z], [0, .615, .79], size);
  }
  for (const [x, y, size] of [
    [.001, .626, .0105], [-.019, .644, .0085], [.024, .643, .008], [-.031, .616, .008], [.012, .604, .0075],
  ] as const) {
    const at = nod(new Vector3(x, y, .01));
    star(head, [at.x, at.y, at.z], [0, .29, -.957], size);
  }

  // The nose leather is broad above, drawn in below and notched at each nostril.
  s.loft([
    [.511, 0, 0, .2455], [.5155, .0105, .0085, .2455], [.524, .0178, .0122, .2425],
    [.5325, .0208, .0122, .2375], [.5385, .0155, .0095, .2315], [.542, 0, 0, .2265],
  ], ["#2b1719", 5], 16, (p, row, u, v) => {
    if (row === 2 && v > .3 && Math.abs(u) > .5) p.z -= .0025;
    nod(p);
  });

  for (const d of sides) {
    const mirror = (knots: Knot[]) => knots.map(([x, y, z, width, depth]): Knot => [d * x, y, z, width, depth]);
    // The line on which the lids meet. It hangs below the middle of the eye, so the upper lid does
    // most of the travelling and the lit lower half of the iris is the last to go. The lens faces up
    // and outwards, so the camera already lifts its outer end. Falling outwards here keeps a
    // half-closed eye level and drowsy instead of slanting it into a scowl.
    const seal = (out: number) => -.01 - .18 * out + 2.4 * out * out;
    // A point in the fixed plane of the lens: away from the nose, up the face, and off its surface.
    const place = (out: number, y: number, lift: number): XYZ =>
      [d * (eye.x + .932 * out - .141 * y + .333 * lift), eye.y + .921 * y + .389 * lift,
        eye.z - .362 * out - .363 * y + .858 * lift];
    // Powers above one draw the round opening out into two corners. The inner one stays level and
    // both lids sweep up into the outer one, on top of the lift it gets from the tilt of the lens.
    const almond = (side: number, v: number): [out: number, y: number] => {
      const out = side * (side > 0 ? eye.outer : eye.inner), rise = eye.flick * Math.max(0, side) ** 2;
      return [out, .001 - .012 * out + rise + (v > 0 ? eye.upper * v ** 1.45 : -eye.lower * (-v) ** 1.35)];
    };
    const opening = Array.from({ length: 36 }, (_, j) => {
      const [out, y] = almond(d * Math.sin(j * Math.PI / 18), Math.cos(j * Math.PI / 18));
      const reach = Math.hypot(out, y);
      return { out, y, reach, edge: Math.min(eye.iris, .94 * reach) };
    });
    // Iris and white are cut from one dome and meet edge to edge, so neither can show through the other.
    type Bead = [out: number, y: number, lift: number, r: number, g: number, b: number];
    const dome = (f: number) => .0115 * Math.sqrt(Math.max(0, 1 - f * f));
    const lens = (rings: Bead[][], finish: number): void => {
      const shell = new Surface();
      let inside: number[] = [];
      for (const [row, beads] of rings.entries()) {
        const ring = beads.map(([out, y, lift]) => shell.point(...place(out, y, lift)));
        if (row) shell.join(inside, ring);
        inside = ring;
      }
      const tint = s.skin(shell, ["#ffffff", finish]).getAttribute("pigment");
      for (const [i, [, , , r, g, b]] of rings.flat().entries()) tint.setXYZ(i, r, g, b);
    };
    // Red and green hold round iris coordinates, so the lid crops the disc without squashing the pupil.
    // Blue stores the signed travel to the seal from one half, for the iris as well as the white.
    // The golden finish 25.0625 has a very wide pupil. Coding the inner part of the disc slightly
    // too far out shrinks that pupil to .58 of the iris and leaves a broad ring of gold.
    const iris = (k: number) => opening.map(({ out, y, reach, edge }): Bead => {
      const f = k * edge / reach, q = k * edge / eye.iris, code = Math.min(1.21 * q, .315 + .685 * q);
      return [f * out, f * y, dome(f), .5 + .5 * code * d * out / reach, .5 + .5 * code * y / reach,
        .5 + f * y - seal(f * out)];
    });
    lens([iris(0).slice(0, 1), iris(.34), iris(.6), iris(.8), iris(1)], 25.0625);
    // Recessed ivory fills the corners only. Its coded radius draws a fine dark rim, and closes to
    // that rim above and below the iris.
    const white = (row: number) => opening.map(({ out, y, reach, edge }): Bead => {
      const gap = reach - edge, ink = 1 - ease(gap, .002, .0055);
      const k = row === 0 ? 0 : row === 1 ? Math.max(.25, 1 - .0024 / gap) : 1;
      const code = row === 0 ? .4 + .6 * ink : row === 1 ? .86 + .14 * ink : 1;
      const f = (edge + gap * k) / reach;
      // The last ring turns under the skin, so the open shell never shows its edge.
      return [f * out, f * y, row === 2 ? -.003 : dome(f),
        .5 + .5 * code * d * out / reach, .5 + .5 * code * y / reach, .5 + f * y - seal(f * out)];
    });
    lens([white(0), white(1), white(2)], 23.25);

    // The upper lash rides on the rim and travels with it to the same seal.
    const lid = (at: Vector3): number => {
      const dx = d * at.x - eye.x, dy = at.y - eye.y, dz = at.z - eye.z;
      return Math.max(0, -.141 * dx + .921 * dy - .363 * dz - seal(.932 * dx - .362 * dz));
    };
    const lash = (out: number, y: number, r: number): [number, number, number, number] =>
      [...place(out, y, .0045), r];
    const margin = (side: number, r: number) => lash(...almond(side, Math.sqrt(1 - side * side)), r);
    // It is fine at the inner corner and fullest over the outer third, then leaves the almond in a
    // short, soft flick. Two smaller lashes fan out above it and shorten towards the middle of the lid.
    s.curl([margin(-.96, 0), margin(-.55, .0019), margin(0, .0028), margin(.52, .0031), margin(.86, .0027),
      lash(.0508, .0145, 0)], "#1c0d0c", 5, lid);
    s.curl([margin(.76, .002), lash(.045, .0252, 0)], "#1c0d0c", 4, lid);
    s.curl([margin(.5, .0017), lash(.031, .0311, 0)], "#1c0d0c", 4, lid);
    // A faint, relaxed brow is laid on the finished skin above the cream. Its inner end is the
    // higher one, which keeps the look gentle.
    const gaze = new Vector3(.333 * d, .389, .858).normalize();
    s.curl(([[.046, .654, .183, 0], [.073, .661, .168, .0016], [.099, .647, .166, 0]] as const)
      .map(([x, y, z, r]): [number, number, number, number] => {
        const at = cast(head, new Vector3(d * x, y, z), gaze, .0005);
        return [at.x, at.y, at.z, r];
      }), "#c25a38", 4);

    // A thin, open leaf on a broad root. Its face looks ahead instead of outwards and it is swept
    // back only slightly, so the rear quarter sees a wide convex back and never a folded edge.
    s.limb([.108 * d, .612, .077], -d, () => {
      const leaf = ([
        [0, 0, 0], [.02, .029, .0105], [.044, .0445, .0122], [.072, .0545, .0128], [.1, .0565, .0125],
        [.127, .0485, .0112], [.151, .0345, .0092], [.171, .0175, .0062], [.184, 0, 0],
      ] as const).map(([l, width, depth]): Knot =>
        [.088 + .88 * l - .3 * l * l, .596 + .34 * l + .8 * l * l, .083 - .2 * l - .15 * l * l, width, depth]);
      const ear = sweep(s, mirror(leaf), [.1 * d, .16, 1], [coral, 11.25], 20, (p, t, u, v) => {
        const cup = Math.sin(Math.PI * t);
        if (v > .1) {
          // Gather the front loops inwards. They leave room for a rolled, furry border.
          p.x *= 1 - .13 * Math.min(1, v / .35);
          p.z += .004 * cup * Math.exp(-(((Math.abs(u) - .92) / .14) ** 2));
        }
        // Mirroring reverses the section, so u * d always points at the fuller lower edge.
        p.x *= 1 + .13 * u * d;
        p.z += (.012 * u * u - .016 * Math.max(0, v)) * cup;
      });
      // The lining stops inside the rolled border and well short of the tip and the root.
      const lining = (i: number) => [Math.floor((i + 19) / 20), Math.cos((i - 1) * Math.PI / 10)] as const;
      dye(ear, "#f8d5c2", (_x, _y, _z, i) => {
        const [row, v] = lining(i);
        if (row < 2 || row > 6) return 0;
        return row === 2 || row === 6 ? ease(v, .66, .88) : ease(v, .36, .68);
      });
      // One thin streak of down runs out of the ear.
      dye(ear, "#fff0df", (_x, _y, _z, i) => {
        const [row, v] = lining(i);
        return row > 1 && row < 5 && v > .97 ? .85 : 0;
      });
    }, "lean");

    // Smooth, tapering antlers: up and wide out from a low burr, swept back, then nearly upright
    // to the tip. Rows are read from a curve through the knots, so no bend shows a corner. A small
    // hemisphere closes every slim end, which stays round and is never sharpened.
    // Butter yellow pales along each branch.
    const antler = (knots: [x: number, y: number, z: number, radius: number][], rows: number, count: number) => {
      const path = Array.from({ length: rows + 1 }, (_, row): Knot => {
        const at = row * (knots.length - 1) / rows, k = Math.min(Math.floor(at), knots.length - 2), t = at - k;
        const before = knots[Math.max(0, k - 1)]!, here = knots[k]!, next = knots[k + 1]!, after = knots[k + 2] ?? next;
        const [x, y, z, r] = here.map((from, i) => from + .5 * t * (next[i]! - before[i]!
          + t * (2 * before[i]! - 5 * from + 4 * next[i]! - after[i]!
            + t * (3 * (from - next[i]!) + after[i]! - before[i]!)))) as [number, number, number, number];
        return [x, y, z, r, r];
      });
      const [x, y, z, r] = path[rows]!, [px, py, pz] = path[rows - 1]!;
      const ahead = new Vector3(x - px, y - py, z - pz).normalize();
      for (const [lift, girth] of [[.64, .76], [.93, .36], [1, 0]] as const) {
        path.push([x + ahead.x * r * lift, y + ahead.y * r * lift, z + ahead.z * r * lift, r * girth, r * girth]);
      }
      const horn = sweep(s, mirror(path), [0, 0, 1], ["#ffe08a", 11.4375], count, (p, t, u, v) => {
        p.multiplyScalar(1 + .016 * Math.cos(3 * Math.atan2(u, v) + 4 * t));
      });
      dye(horn, "#fff1ac", (_x, _y, _z, i) => ease(Math.floor(i / count) / (path.length - 1), .3, .85));
    };
    antler([
      [.0585, .656, .083, .0225], [.069, .682, .077, .0208], [.1, .712, .066, .0188],
      [.133, .7355, .056, .018], [.157, .767, .043, .0174], [.1685, .807, .03, .0165],
      [.169, .846, .02, .0152], [.1605, .8805, .0135, .0132], [.1478, .9051, .0112, .0102],
    ], 12, 12);
    // Each tine starts on the axis of the shaft, nearly as thick as the shaft itself, and slims as it
    // leaves. The join reads as a fork that has grown and not as a peg pushed into a hole.
    antler([[.0855, .6985, .0715, .015], [.0822, .722, .0768, .0132], [.0792, .748, .0822, .0118],
      [.0772, .7745, .0875, .0092]], 5, 9);
    antler([[.1385, .742, .0535, .0148], [.158, .7525, .0548, .0132], [.1765, .7655, .057, .0112],
      [.1925, .7805, .0595, .0088]], 5, 9);
    antler([[.1675, .8165, .0275, .0138], [.1535, .8285, .0308, .0122], [.139, .8415, .0343, .0104],
      [.1262, .8538, .0375, .0082]], 5, 9);
  }

  // A small, dark swallow-tailed ribbon of night sky, tied to the left antler only.
  const night: [string, number] = ["#33235f", 10.125];
  sweep(s, [
    [.1691, .829, .0245, .0158, .0158], [.1692, .8365, .0225, .0188, .0188], [.1691, .844, .0205, .0155, .0155],
  ], [0, 0, 1], night, 12);
  const ribbon = sweep(s, [
    [.1815, .83, .0225, .012, .0026], [.1925, .824, .0235, .0245, .0022], [.2125, .82, .027, .0265, .002],
    [.2345, .817, .029, .0265, .0019], [.2545, .8145, .0245, .0262, .0018], [.255, .8145, .0245, 0, 0],
  ], [0, 0, 1], night, 8, (p, t, u) => {
    if (t > .7) p.y += .022 * Math.abs(u);
  });
  for (const [x, y, face] of [
    [.2045, .831, 1], [.2235, .811, 1], [.2445, .825, 1], [.2225, .818, -1],
  ] as const) star(ribbon, [x, y, .026], [0, 0, face], .0038, "#d6caf5");

  // The mane falls from one line around the neck: high at the nape, and in front just low enough to
  // show a short, soft throat under the chin.
  // Each fall gives the side reach, height, front drop, centre, half length and arch of its tips.
  type Fall = [side: number, height: number, drop: number, centre: number, length: number, arch: number];
  const fall = (a: number, t: number, [side, height, drop, centre, length, arch]: Fall): XYZ => {
    const x = Math.sin(a), z = Math.cos(a), lift = arch * Math.sin(Math.PI * t), top = .424 - .02 * z;
    return [
      x * (.048 + (side - .048) * t + .5 * lift), top + (height - drop * z - top) * t + lift,
      .088 + .05 * z + (centre - .088 + (length - .05) * z) * t + .5 * lift * z,
    ];
  };
  // A continuous mantle closes the gaps. Its hem dips between the lower locks,
  // clears the withers and turns back under into the breast.
  const mantle = new Surface();
  let edge: number[] = [];
  for (let row = 0; row < 4; row++) {
    const ring = Array.from({ length: 28 }, (_, j) => {
      const a = j * Math.PI / 14, x = Math.sin(a), z = Math.cos(a);
      if (!row) return mantle.point(.055 * x, .35 - .03 * z, .08 + .055 * z);
      const t = row === 1 ? .6 + .07 * Math.cos(14 * a) : row === 2 ? .36 : 0;
      return mantle.point(...fall(a, t, [.132, .35, .043, .076, .103, .004]));
    });
    if (row) mantle.join(edge, ring);
    edge = ring;
  }
  s.skin(mantle, ["#d35a3c", 11.375]);

  // Two tiers of plush petals grow out of the same line, their open roots buried in the neck. Each
  // one is full above, flat below, and draws in over three rows to a soft point. `curl` brings that
  // end in and down, so the lower tier settles on the shoulder and the upper tier rests on it.
  const lock = (a: number, tier: Fall, width: number, colour: string, curl: number) => {
    // Uneven lengths and a slight sideways drift keep the ring from reading as a cog.
    const length = 1 + .06 * Math.cos(5 * a), drift = .055 * Math.sin(3 * a + 40 * width);
    const at = (t: number, w: number): Knot => {
      const turn = a + drift * t * t, [x, y, z] = fall(turn, t * length, tier), tuck = curl * ease(t, .5, 1);
      return [x - tuck * Math.sin(turn), y - .5 * tuck, z - tuck * Math.cos(turn), w * width, w * width * .4];
    };
    const petal = sweep(s, [at(0, .5), at(.28, .88), at(.54, 1), at(.76, .82), at(.91, .46), at(1, 0)],
      [.45 * Math.sin(a), 1, .45 * Math.cos(a)], [colour, 11.375], 8, (p, t, u) => {
        if (p.z < 0) p.z *= .55;
        p.z -= .26 * Math.abs(p.x * u);
        // The middle of the last ring runs ahead of its margins and rounds off the end.
        if (t > .7) p.y += .1 * width * (1 - Math.abs(u));
      });
    dye(petal, "#ffa680", (_x, _y, _z, i) => .5 * ease(Math.floor(i / 8), 1.6, 4));
  };
  for (let i = 0; i < 14; i++) lock((i + .5) * Math.PI / 7, [.142, .358, .046, .076, .106, .018], .031, "#ea6a4a", .013);
  for (let i = 0; i < 12; i++) lock(i * Math.PI / 6, [.116, .398, .038, .082, .084, .022], .0275, "#f5835e", .007);
}
