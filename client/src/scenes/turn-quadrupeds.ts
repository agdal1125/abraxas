import { type BufferGeometry, Vector3 } from "three";
import { type Sculpt, Surface } from "./turn-rig";

type XYZ = [number, number, number];
type Paint = string | [string, number];
type Knot = [x: number, y: number, z: number, width: number, depth: number];
type Slice = [z: number, y: number, halfWidth: number, up: number, down: number];

const black: [string, number] = ["#160f23", 5];
const sides = [-1, 1];

// A head built from the nose back. Edge loops circle the muzzle and open into the brow,
// cheeks and skull, so the snout grows out of the face instead of sitting on a ball.
function skull(s: Sculpt, slices: Slice[], paint: Paint, count: number,
  shape: (p: Vector3, row: number, u: number, v: number) => void): void {
  const skin = new Surface(), p = new Vector3();
  let previous: number[] = [];
  for (const [row, [z, y, width, up, down]] of slices.entries()) {
    const ring = Array.from({ length: width ? count : 1 }, (_, j) => {
      const a = j * 2 * Math.PI / count;
      const u = width ? Math.sin(a) : 0, v = width ? Math.cos(a) : 0;
      p.set(width * u, y + (v > 0 ? up : down) * v, z);
      shape(p, row, u, v);
      return skin.point(p.x, p.y, p.z);
    });
    if (row) skin.join(previous, ring);
    previous = ring;
  }
  s.skin(skin, paint);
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
function quadruped(s: Sculpt, pose: "sit" | "stand" | "fawn"): void {
  const sit = pose === "sit", fawn = pose === "fawn";
  const skin = new Surface();
  const centre = skin.point(0, fawn ? .214 : sit ? .06 : .12, -.035);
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
  const side = (d: number) => sit ? seam(d * .091, .133, -.036, .088, .07, .029) : seam(d * .081, .17, -.045, .129);
  const seams = fawn ? [
    seam(0, .279, .168, .199), seam(.085, .302, -.045, .208),
    seam(0, .288, -.264, .217), seam(-.085, .302, -.045, .208),
  ] : [
    seam(0, .16, sit ? .097 : .135, sit ? .106 : .115), side(1),
    seam(0, sit ? .022 + arch(0) : .166, sit ? -.172 : -.2, sit ? .062 : .132), side(-1),
  ];

  const rim: number[] = [];
  for (let k = 0; k < 4; k++) {
    const d = k < 2 ? 1 : -1, fore = k === 0 || k === 3;
    const x = d * (fawn ? .067 : fore ? .055 : sit ? .083 : .064);
    const paw = fawn ? (fore ? .112 : -.209) : fore ? .085 : sit ? -.085 : -.151;
    const start = skin.count;
    let loop = [skin.point(x, 0, paw + .015)];
    const section = (y: number, width: number, depth: number, z: number, toe = 0, feather = 0) => {
      const next = Array.from({ length: 16 }, (_, j) => {
        const a = (k * 4 + j - 2) * Math.PI / 8, u = Math.sin(a), v = Math.cos(a);
        // One split divides a hoof. Two shallower creases divide the three toes of a paw.
        const cleft = (fawn ? v > .99 : v > .89 && v < .99) ? toe : 0;
        if (sit && !fore) {
          const inner = Math.max(0, -d * u);
          const heel = Math.max(0, -v);
          const tuck = Math.max(0, y - .026) * (.54 * inner * inner + .23 * heel);
          return skin.point(x + width * u - d * .035 * heel, y - tuck, z + depth * v - .005 * cleft);
        }
        const fringe = feather * Math.max(0, -v) ** 2;
        return skin.point(x + width * u, y - Math.min(y, .0025 * cleft), z + depth * v - .005 * cleft - fringe);
      });
      skin.join(loop, next);
      loop = next;
    };
    if (fawn) {
      // The front cannon is nearly straight. The rear hock steps back from the stifle.
      // The hoof is a split wedge. A cuff of fur overhangs it at the pastern.
      section(0, .021, .028, paw + .01, 1.4);
      section(.009, .0235, .029, paw + .009, 1.8);
      section(.028, .02, .021, paw + .002, .7);
      section(.04, .0235, .024, paw - .003, 0, .003);
      section(.06, .02, .021, paw - .006);
      if (fore) {
        section(.105, .0168, .0178, .101);
        section(.135, .0212, .0205, .1);
        section(.163, .0215, .0245, .084);
        section(.19, .0265, .033, .073);
        section(.217, .035, .044, .069);
      } else {
        section(.107, .017, .0195, -.233);
        section(.128, .0212, .0295, -.234);
        section(.159, .0238, .0335, -.207);
        section(.201, .0355, .05, -.172);
        section(.23, .047, .066, -.169);
      }
    } else if (sit && !fore) {
      // The whole hock lies on the ground. A deep thigh rolls over it, leaving the toes in front.
      section(0, .034, .082, -.06, .38);
      section(.009, .044, .091, -.062, 1);
      section(.021, .048, .0925, -.069, 1);
      section(.034, .047, .077, -.092);
      section(.05, .055, .083, -.096);
      section(.07, .064, .089, -.091);
      // The stifle leans back as it rises, so it never crosses the elbow in front of it.
      section(.092, .066, .0855, -.0855);
      section(.114, .058, .072, -.081);
    } else {
      // A plush column settles into the paw. The fringe behind the wrist hides the ankle.
      section(0, .033, .038, paw + .013, .6);
      section(.006, .0425, .046, paw + .013, 1.1);
      section(.018, .044, .047, paw + .013, 1.2);
      section(.03, .0405, .041, paw + .009, .7);
      section(.044, .0365, .036, paw + .002, 0, .007);
      if (fore) {
        section(.062, .0355, .035, sit ? .067 : .079, 0, .005);
        section(.084, .0375, .037, sit ? .052 : .065, 0, .003);
        section(.105, .0405, .042, sit ? .038 : .057);
      } else {
        section(.062, .036, .037, -.16, 0, .005);
        section(.084, .0375, .043, -.154, 0, .004);
        section(.107, .0435, .053, -.132);
      }
    }
    const first = seams[k]!, last = seams[(k + 1) % 4]!;
    const hips = [first[0]!];
    for (let j = 1; j < 8; j++) {
      const a = (k * 8 + j) * Math.PI / 16;
      const u = Math.sin(a), v = Math.cos(a);
      if (fawn) {
        hips.push(skin.point(u * (.085 + .066 * Math.abs(v)), .302 - (fore ? .023 : .014) * Math.abs(v), -.045 + (fore ? .213 : .219) * v));
        continue;
      }
      const px = u * ((sit ? .093 : .086) + (sit && !fore ? .068 : .041) * Math.abs(v));
      const py = sit ? .133 + (fore ? .027 : .111) * v ** 3 + (fore ? 0 : arch(u)) : .17 - (fore ? .01 : .004) * Math.abs(v);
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
    skin.joints.push({ start, end: loop[15]! + 1, joint: [x, fawn ? .25 : fore ? .131 : .135, paw], swing: fore ? d : -d });
  }

  // Preserve the slope of the back and turn up into the neck over the front legs.
  let lower = rim;
  const trunk = (height: number, rx: number, rz: number, z: number, tilt: number, bulge: number, sag = 0) => {
    const upper = rim.map((_, i) => {
      const a = i * Math.PI / 16, u = Math.sin(a), v = Math.cos(a);
      return skin.point((rx + bulge * Math.abs(v)) * u, height + tilt * v - sag * Math.max(0, -v) ** 2, z + rz * v);
    });
    skin.join(lower, upper);
    lower = upper;
  };
  if (fawn) {
    trunk(.33, .082, .212, -.045, -.009, .063);
    trunk(.358, .071, .196, -.034, -.002, .045);
    trunk(.387, .061, .158, -.004, -.012, .036);
    trunk(.405, .058, .108, .05, -.014, .025);
    trunk(.428, .053, .077, .09, -.008, .009);
    trunk(.458, .049, .06, .112, .01, .004);
    trunk(.49, .051, .055, .121, .011, .003);
    trunk(.526, .066, .068, .124, 0, .004);
    skin.join(lower, [skin.point(0, .55, .124)]);
    skin.relax(.061, 3);
    // Model the muscle after smoothing: full haunch and shoulder, a drawn waist and a proud sternum.
    const p = skin.vertices;
    const swell = (x: number, y: number, z: number, radius: number, dx: number, dz = 0) => {
      for (let i = 0; i < p.length; i += 3) {
        if (p[i + 1]! < .09) continue;
        const reach = Math.hypot(Math.abs(p[i]!) - x, p[i + 1]! - y, p[i + 2]! - z) / radius;
        const w = Math.exp(-reach * reach);
        p[i]! += Math.sign(p[i]!) * dx * w;
        p[i + 2]! += dz * w;
      }
    };
    swell(.078, .283, -.2, .055, .008);
    swell(.07, .285, .1, .048, .006);
    swell(.08, .305, -.05, .052, -.005);
    swell(0, .325, .168, .045, 0, .009);
    s.skin(skin, ["#fb6940", 11]);
    return;
  }
  if (sit) {
    // The rump sags towards the ground, so its rows stay evenly spaced down the back.
    trunk(.164, .097, .142, -.039, .04, .036, .03);
    trunk(.183, .096, .131, -.028, .031, .025, .022);
    trunk(.201, .093, .118, -.017, .021, .013, .012);
    trunk(.226, .083, .1, -.003, .006, 0);
    trunk(.249, .071, .084, .004, 0, 0);
    trunk(.28, .063, .067, .015, 0, 0);
    trunk(.312, .069, .067, .023, 0, 0);
  } else {
    trunk(.194, .091, .172, -.031, -.003, .038);
    trunk(.209, .09, .167, -.027, -.003, .036);
    trunk(.224, .087, .16, -.021, -.004, .033);
    trunk(.248, .074, .132, -.002, -.008, .018);
    trunk(.265, .063, .096, .03, -.003, .004);
    trunk(.28, .066, .074, .06, .004, 0);
    trunk(.313, .074, .073, .08, .005, 0);
  }
  skin.join(lower, [skin.point(0, sit ? .339 : .327, sit ? .022 : .09)]);
  skin.relax(.042, sit ? 4 : 3);
  if (sit) {
    skin.relax(.025, 5);
    // Smoothing thins the haunch. Fill it out again, then let the hock and rump settle under
    // its weight. The drop is a share of the height, so the rows keep their order and the heel
    // rolls up from the ground. It fades towards the toes and into the cleft between the thighs.
    const p = skin.vertices;
    for (let i = 0; i < p.length; i += 3) {
      const x = p[i]!, y = p[i + 1]!, z = p[i + 2]!;
      const reach = Math.hypot(Math.abs(x) - .1, y - .078, z + .092) / .07;
      p[i] = x + Math.sign(x) * .015 * Math.exp(-reach * reach) * Math.min(1, Math.abs(x) / .04);
      const t = Math.min(1, Math.max(0, (-z - .06) / .07));
      const out = Math.min(1, Math.abs(x) / .045), haunch = out * out * (3 - 2 * out);
      p[i + 1] = y * (1 - .55 * haunch * t * t * (3 - 2 * t) * Math.exp(-((y / .045) ** 2)));
    }
  }
  // Part the coat into broad clumps after smoothing. The bib and rump stay fuller than the flank.
  const p = skin.vertices, chest = sit ? .095 : .135, length = sit ? .115 : .165;
  // Seated, the ruff crests inside the jaw and fades slowly down the breast. A lower crest
  // would leave a ledge under the chin in profile.
  const throat = sit ? .285 : .252, neck = sit ? .006 : .05;
  for (let i = 0; i < p.length; i += 3) {
    const x = p[i]!, y = p[i + 1]!, z = p[i + 2]!;
    if (y < .001) p[i + 1] = 0;
    if (y < .07) continue;
    const a = Math.atan2(x / .086, (z + .03) / length);
    // A fuller scruff rises to meet the round back of the skull and fills the notch below it.
    const scruff = Math.exp(-(((y - (sit ? .274 : .283)) / .036) ** 2) - ((z + (sit ? .055 : .015)) / .045) ** 2);
    // The bib swells slowly below the throat, narrows and turns under between the forelegs.
    const taper = .046 + .3 * Math.max(0, y - .17), turn = y < .2 ? .03 : .056;
    const bib = Math.exp(-((x / taper) ** 2) - ((y - .2) / turn) ** 2 - ((z - chest) / .05) ** 2);
    const clump = .0034 * (1 + .9 * bib) * Math.min(1, (y - .07) / .06) * Math.cos(8 * Math.abs(a) + 46 * y);
    const rump = Math.exp(-((x / .066) ** 2) - ((y - (sit ? .13 : .19)) / .05) ** 2 - ((z + .19) / .05) ** 2);
    // A ruff rolls out under the jaw and down into the bib, so the head nests in fur instead of
    // meeting a straight neck. It fades behind the shoulders, where the scruff takes over.
    const around = Math.atan2(Math.abs(x), z - neck), front = Math.max(0, Math.cos(around));
    const fade = Math.min(1, Math.max(0, (z - neck + .04) / .06));
    const spread = !sit ? .024 : y < throat ? .055 : .03;
    const ruff = fade * fade * (3 - 2 * fade) * Math.exp(-(((y - throat) / spread) ** 2))
      * (1 + .25 * Math.cos(6 * around + 40 * (throat - y)));
    const roll = (.008 + (sit ? .016 : .011) * front * front) * ruff;
    p[i] = x * (1 + .12 * scruff) + clump * Math.sin(a) + Math.sign(x) * roll * Math.sin(around);
    p[i + 1] = y + (sit ? .002 : .009) * scruff + .003 * ruff;
    p[i + 2] = z + clump * Math.cos(a) + .0175 * bib - .006 * rump - (sit ? .015 : .007) * scruff + roll * front;
  }
  s.skin(skin, ["#fffaf5", 19]);
}

export function demi(s: Sculpt, sit: boolean): void {
  const y = sit ? .339 : .334, z = sit ? .022 : .096;

  const silk: [string, number] = ["#fffaf4", 19.2];
  quadruped(s, sit ? "sit" : "stand");
  const tail = sit ? .07 : .163;
  s.limb([0, tail, -.153], 1, () => {
    // A plume that climbs off the rump and rolls forward into an open C, leaning to one side.
    // The roll is always wider than the plume is thick, so its inner wall never folds and the
    // hollow stays open in profile. From the village camera its top shows above the crown.
    // Seated, the same rings unroll around the haunch on that side. The open root ring sits
    // high and deep, above the arch that rises between the thighs.
    const plume: Knot[] = sit ? [
      [0, .115, -.094, .011, .011], [.01, .096, -.165, .025, .024], [.045, .07, -.219, .037, .035],
      [.101, .0575, -.231, .048, .045], [.153, .055, -.211, .054, .048], [.187, .053, -.166, .052, .046],
      [.196, .047, -.119, .045, .04], [.19, .0385, -.079, .035, .031], [.182, .03, -.053, .022, .021],
      [.182, .02, -.036, .011, .011], [.187, .014, -.026, 0, 0],
    ] : [
      [0, .167, -.15, .026, .026], [.004, .182, -.187, .034, .033], [.01, .2048, -.2262, .037, .038],
      [.017, .2397, -.2547, .038, .0415], [.024, .2805, -.2634, .038, .043], [.031, .3159, -.2454, .0375, .043],
      [.037, .3317, -.2093, .0365, .0415], [.043, .3209, -.1736, .0345, .0385], [.049, .294, -.1559, .0315, .0335],
      [.054, .2704, -.157, .026, .027], [.057, .2545, -.167, 0, 0],
    ];
    // In both poses the first axis of the section points away from the centre of the roll.
    const coat = sweep(s, plume, sit ? [0, -1, 0] : [1, 0, 0], ["#fffaf5", 19.3], 20, (p, t, u, v) => {
      const body = Math.sin(Math.PI * t);
      p.multiplyScalar(1 + .07 * body * Math.cos(5 * Math.atan2(u, v) - 7 * t));
      p.x *= 1 + .06 * body * Math.max(0, u) * Math.sin(31 * t);
    }, 3);
    // Two periodic coordinates and the distance to the tip carry the groom around the roll.
    const hair = coat.getAttribute("pigment");
    for (let i = 0; i < hair.count; i++) {
      const a = (i % 20) * Math.PI / 10;
      hair.setXYZ(i, .5 + .5 * Math.cos(a), .5 + .5 * Math.sin(a), Math.floor(i / 20) / 30);
    }
  }, "wag");

  // A high, round crown over a short, blunt muzzle. The jaw drops early into two full cheeks,
  // so the profile rounds under the mouth instead of tapering to a point. The last loops sink
  // slightly as they close, which carries one full curve from the crown into the nape.
  skull(s, [
    [.1375, -.006, 0, 0, 0], [.1355, -.008, .018, .014, .017], [.13, -.01, .032, .022, .026],
    [.1215, -.011, .0435, .0295, .034], [.111, -.009, .055, .0385, .0425], [.1, -.002, .068, .052, .0535],
    [.09, .007, .0815, .0685, .0655], [.0775, .0135, .0955, .0845, .076], [.06, .0175, .109, .0975, .0855],
    [.038, .02, .1205, .107, .092], [.012, .0215, .1275, .1112, .0965], [-.016, .022, .128, .111, .0975],
    [-.044, .0215, .122, .1065, .0945], [-.07, .0205, .109, .0945, .086], [-.091, .0185, .085, .0745, .07],
    [-.104, .0165, .0505, .0455, .044], [-.109, .016, 0, 0, 0],
  ], silk, 48, (p, row, u, v) => {
    if (v < 0) {
      // Pass from the tapered chin to a squarer, plump section behind the mouth.
      const cheek = Math.min(1, Math.max(0, (row - 4) / 4)), back = Math.min(1, Math.max(0, (row - 9) / 4));
      p.x *= 1 + .15 * v * Math.min(1, row / 7) * (1 - cheek)
        + .4 * cheek * (1 - back) * v * v * (1 - v * v) - .06 * back * v * v;
    }
    if (row > 0 && row < 5) {
      // Two soft whisker pads with a shallow philtrum between them.
      const pad = Math.exp(-((Math.abs(u) - .8) ** 2) * 9 - ((v + .45) ** 2) * 7);
      p.x *= 1 + .1 * pad;
      p.z += .005 * pad;
      if (v < 0) p.z -= .003 * Math.exp(-((p.x / .005) ** 2));
    }
    const x = Math.abs(p.x);
    if (row > 2 && row < 10) {
      // Level the bridge between the eyes, so their sockets do not leave a wedge on the brow.
      p.z -= .004 * Math.exp(-((x / .022) ** 2) - ((p.y - .042) / .02) ** 2);
      // Bed the lens in the coat, with a low brow above it and a full cheek below.
      const dx = x - .05, dy = p.y - .031;
      const bed = Math.exp(-(((dx * dx + dy * dy) / .00075) ** 2));
      p.z += (.0918 - .388 * dx - .453 * dy - p.z) * bed;
      p.z += .005 * Math.exp(-(((x - .046) / .022) ** 2) - ((p.y - .061) / .012) ** 2);
      // Sink the skin behind the upper rim of the lens. The facets that cross the rim hang from the
      // loop above it, so the dip centres on that loop, leaning inwards, rather than on the rim itself.
      p.z -= .0052 * Math.exp(-(((dx + .004) / .02) ** 2) - ((dy - .027) / .013) ** 2);
      p.z += .005 * Math.exp(-(((x - .064) / .024) ** 2) - ((p.y + .02) / .018) ** 2);
    }
    if (row > 6 && row < 16) {
      // Broad waves in the skin itself deepen from the crown to the edge of the jaw.
      // Six vertices span each wave, and both ends fade so no lock has a cut edge.
      const depth = .006 + .032 * Math.min(1, Math.max(0, (.45 - v) / 1.1));
      const tuft = depth * Math.sin(Math.PI * (row - 6) / 10) * Math.cos(8 * Math.atan2(Math.abs(u), v) + .3 * row);
      p.x *= 1 + tuft;
      p.y += .1 * v * tuft;
      // The scalp swells where the ear leaves it, so the two surfaces meet at a shallow angle.
      const root = .004 * Math.exp(-(((x - .088) / .035) ** 2) - ((p.y - .08) / .035) ** 2 - ((p.z + .02) / .06) ** 2);
      // Down fills the lower cheek and rounds the outline between the eye and the front of the ear.
      const down = .0045 * Math.exp(-(((v + .45) / .35) ** 2) - ((row - 9) / 2.6) ** 2);
      p.x += Math.sign(p.x) * (root + down * Math.abs(u));
      p.y += root;
      // The lower edge of the coat leans back and laps over the nape in broad, uneven locks.
      // It builds from behind the cheeks, leaving the chin round, and fades before the pole.
      const rear = Math.min(1, (row - 6) / 6), under = Math.min(1, Math.max(0, (-v - .1) / .7));
      const hem = rear * rear * (3 - 2 * rear) * under * under * (3 - 2 * under) * (row === 15 ? .4 : row === 14 ? .85 : 1);
      const lap = Math.cos(6 * Math.atan2(Math.abs(u), -v) - .35 * (row - 12));
      p.x *= 1 - .05 * hem;
      p.y -= hem * (.0075 + .0035 * lap);
      p.z -= hem * (.004 + .0025 * lap);
    }
    p.y += y;
    p.z += z;
  });
  // A small rounded wedge, broad at the top and set into the end of the muzzle.
  s.loft([
    [y - .003, 0, 0, z + .136], [y + .001, .008, .008, z + .1365],
    [y + .009, .0155, .0115, z + .1345], [y + .015, .0168, .011, z + .131],
    [y + .0195, .011, .008, z + .1275], [y + .021, 0, 0, z + .125],
  ], black, 14);
  s.ball([0, y - .0235, z + .1335], [.012, .0085, .0065], "#ff8192", [-.35, 0, 0], 10);

  for (const d of sides) {
    s.eye([.05 * d, y + .031, z + .0925], [.0202, .0214, .0098], "onyx");
    s.limb([.084 * d, y + .082, z - .014], d, () => {
      // The root starts two centimetres inside the skull, already broad, so it surfaces on the
      // temple as a wide arch. The ear hangs a little away from the cheek like a soft ribbon.
      // It is widest in its lower third, and the last widths follow half an ellipse. The end
      // gathers inwards and back by equal amounts: on the turned rings those two slants cancel,
      // so the round end stays level. It also keeps the far tip behind the jaw in three-quarter view.
      const flap: Knot[] = [
        [.05, .088, -.018, 0, 0], [.0665, .0905, -.019, .027, .008], [.0835, .0868, -.0195, .037, .0102],
        [.0985, .0768, -.02, .0425, .0122], [.1118, .0622, -.0205, .0465, .0138], [.123, .043, -.0218, .049, .0148],
        [.1345, .018, -.0238, .052, .0158], [.1465, -.0085, -.0262, .055, .0168],
        [.1538, -.034, -.0298, .0582, .0174], [.1555, -.0565, -.0344, .0592, .0174], [.1538, -.0755, -.0388, .0545, .0164],
        [.151, -.0898, -.0424, .0428, .0142], [.1484, -.0994, -.045, .0255, .0098], [.1468, -.1035, -.0462, 0, 0],
      ];
      sweep(s, flap.map(([px, py, pz, width, depth]): Knot => [d * px, y + py, z + pz, width, depth]),
        [.74 * d, .65, 0], ["#fff8f2", 19.1], 28, (p, t, u, v) => {
          // Mirroring reverses the section, so `front` always points at the face.
          const body = Math.sin(Math.PI * t), front = u * d;
          const free = Math.min(1, Math.max(0, (t - .3) / .4)), turn = free * free * (3 - 2 * free);
          // The nape side needs its own transition, from the end of the root to the widest part.
          const rear = Math.max(0, -front);
          const nape = Math.sin(Math.PI * Math.min(1, Math.max(0, (t - .15) / .57))) ** 2;
          // Near the root both margins feather into the scalp. The rear edge rounds off sooner,
          // because it leaves the skull first and a thin edge there reads as an eave.
          const ease = Math.min(1, Math.max(0, (t - .22) / .24)), round = ease * ease * (3 - 2 * ease);
          // The lining swells where it leaves the skull. It closes the gap under the root, then
          // levels the cup of the hanging leaf into a soft, shallow cushion.
          p.z *= v > 0 ? v ** (1.25 * (1 - (front < 0 ? round : turn))) : .5 + .28 * turn + .5 * nape;
          // Every offset narrows with the ear, or the last ring tilts and the round end looks cut.
          const close = Math.min(1, (1 - t) / .23);
          // Three soft locks gather towards the end as ridges in the same closed section.
          const lock = close * Math.max(0, (t - .5) / .5) * Math.cos(7 * front);
          p.z *= 1 + .22 * lock;
          // Follow the skull's own fall in depth, keeping both margins just under its surface.
          // Past the temple both margins relax into one shallow, even curve, so neither folds the end.
          // The rear margin lets go a little sooner, but hugs the nape on its way out.
          const release = turn * (1.6 - .6 * turn);
          p.z -= (front > 0 ? 2.2 - .4 * turn : 10.5 - 8.9 * release) * p.x * p.x + .005 * (1 - .6 * turn) * close * u * u;
          p.z -= .004 * nape * rear * rear;
          // One soft fold runs from the root down the front of the leaf and dies out above the locks.
          p.z += .004 * Math.sin(Math.PI * Math.min(1, t / .75)) * Math.max(0, v) * Math.exp(-(((front - .55) / .24) ** 2));
          p.z += .0028 * Math.sin(8 * front + 3 * t) * Math.max(0, v) * body;
          // The hanging part twists: its front margin rests on the cheek and its rear one opens,
          // which shows the broad side from the front and the lining from behind. The rear lags behind
          // the front, so its margin swings out in a curve instead of a straight diagonal. Both have
          // caught up at the widest ring, which sets the width of the ear from the front.
          const twist = .72 * (turn - .16 * nape * rear), c = Math.cos(twist), k = d * Math.sin(twist);
          p.set(p.x * c + p.z * k, p.y, p.z * c - p.x * k);
          // The locks end at slightly different lengths, but every ring still closes on one tip.
          // Behind the root the margin also sags along the ear, which keeps it on the skull for longer.
          p.y += .005 * close * lock + .014 * nape * rear * rear;
        });
    }, "lean");
  }
}

export function sola(s: Sculpt): void {
  const face: [string, number] = ["#ff7647", 11.125], fire: [string, number] = ["#ffa429", 18];
  quadruped(s, "fawn");
  s.limb([0, .338, -.219], 1, () => {
    // A raised flag: the pale underside faces back, under a shorter coral lock.
    sweep(s, [
      [0, .322, -.222, 0, 0], [0, .345, -.25, .026, .018], [0, .375, -.272, .035, .022],
      [0, .402, -.288, .029, .017], [0, .424, -.303, .014, .009], [0, .436, -.316, 0, 0],
    ], [0, -.5, -.85], "#ffe4b5", 10);
    sweep(s, [
      [0, .335, -.214, 0, 0], [0, .362, -.238, .023, .014], [0, .392, -.258, .029, .014],
      [0, .418, -.279, .02, .01], [0, .439, -.302, 0, 0],
    ], [0, .6, .7], ["#fb6940", 11], 9);
  }, "wag");

  // Wide across the eyes, then a light jaw and a short, narrow muzzle with a real stop.
  skull(s, [
    [.322, .53, 0, 0, 0], [.318, .526, .022, .02, .022], [.306, .524, .036, .03, .03],
    [.288, .524, .046, .038, .036], [.268, .526, .054, .045, .042], [.25, .532, .066, .056, .05],
    [.236, .545, .088, .078, .066], [.222, .558, .108, .097, .081], [.204, .568, .124, .11, .092],
    [.18, .574, .137, .12, .099], [.15, .577, .145, .126, .103], [.118, .578, .146, .127, .103],
    [.084, .579, .138, .121, .098], [.053, .581, .118, .105, .085], [.029, .583, .085, .077, .063],
    [.013, .585, .045, .041, .034], [.007, .586, 0, 0, 0],
  ], face, 32, (p, row, u, v) => {
    if (v < 0) p.x *= 1 + .24 * v * Math.min(1, Math.max(0, (row - 3) / 5));
    else if (row < 7) p.x *= 1 - .18 * v;
    if (row > 0 && row < 5 && v < 0) {
      // The lip is fullest at the corners of the mouth and creased below the nose.
      p.z += .003 * Math.exp(-((Math.abs(u) - .8) ** 2) * 11);
      p.z -= .003 * Math.exp(-((p.x / .006) ** 2));
    }
    const x = Math.abs(p.x);
    if (row > 3 && row < 11) {
      // A slightly domed bed closes over the rim of the lens. The brow rolls softly into it.
      const dx = x - .072, dy = p.y - .588, r = dx * dx + dy * dy;
      const bed = Math.exp(-((r / .003) ** 3));
      p.z += (.2325 - .388 * dx - .453 * dy - r - p.z) * bed;
      p.z += .0035 * Math.exp(-(((x - .074) / .034) ** 2) - ((p.y - .638) / .018) ** 2);
      p.z += .004 * Math.exp(-(((x - .098) / .022) ** 2) - ((p.y - .535) / .016) ** 2);
    }
  });
  // The nose leather is broad above, drawn in below and notched at each nostril.
  s.loft([
    [.528, 0, 0, .318], [.533, .012, .01, .319], [.543, .021, .0145, .316],
    [.552, .0255, .0145, .311], [.558, .021, .012, .306], [.561, 0, 0, .301],
  ], ["#341929", 5], 12, (p, row, u, v) => {
    if (row === 2 && v > .4 && Math.abs(u) > .4) p.z -= .003;
  });

  for (const d of sides) {
    const mirror = (knots: Knot[]) => knots.map(([x, y, z, width, depth]): Knot => [d * x, y, z, width, depth]);
    // The centre of the lens sits below the skin, leaving a shallow almond-shaped dome.
    const lid = s.eye([d * .072, .588, .2295], [.0365, .0375, .0115], "amber", .1);
    // A slim lash thickens towards the lifted outer corner and closes with the lens.
    s.curl([[d * .0415, .606, .239, 0], [d * .0619, .6233, .2238, .0028],
      [d * .0897, .6198, .2145, .0038], [d * .113, .61, .2065, 0]], "#3a1a1d", 5, lid);
    sweep(s, mirror([
      [.042, .6385, .228, 0, 0], [.056, .65, .2165, .003, .0025], [.075, .6535, .2085, .0036, .0028],
      [.09, .6485, .2025, .0028, .0024], [.103, .639, .195, 0, 0],
    ]), [.3 * d, .4, .86], "#a8402a", 5);

    // A broad leaf with a narrow root. Both edges roll forward around the hollow.
    s.limb([.114 * d, .586, .112], -d, () => {
      s.loft([
        [0, 0, 0], [.03, .026, .022], [.066, .048, .028], [.1, .063, .031], [.136, .067, .03],
        [.17, .058, .025], [.2, .04, .017], [.222, .02, .009], [.236, 0, 0],
      ], ["#f87349", 11.25], 18, (p, row, u, v) => {
        const hollow = Math.sin(Math.PI * row / 8), t = p.y / .236;
        p.z += (.027 * u * u - .026 * Math.max(0, v)) * hollow;
        p.x += .005 * u * u * hollow - .012 * t * t;
        p.set(.097 + .54 * p.x + .842 * p.y, .562 + .54 * p.y - .842 * p.x,
          .117 + p.z + .11 * p.y - .224 * p.x);
      }, d);
    }, "lean");

    // Each antler leaves a burr at the skull, opens like a lyre and turns back in at the tip.
    const antler = (knots: [number, number, number, number][]) => sweep(s,
      mirror(knots.map(([x, y, z, r]): Knot => [x, y, z, r, r])), [0, 0, 1], fire, 8, (p, t, u, v) => {
        p.multiplyScalar(1 + .045 * Math.cos(3 * Math.atan2(u, v) + 4 * t));
      });
    antler([
      [.06, .668, .124, .018], [.07, .688, .12, .0245], [.079, .7, .116, .0205], [.1, .716, .107, .0195],
      [.126, .738, .096, .0188], [.156, .772, .082, .0178], [.175, .813, .067, .0165],
      [.1805, .856, .052, .0147], [.17, .89, .041, .0125], [.154, .909, .034, .0085], [.146, .9155, .031, 0],
    ]);
    antler([[.088, .707, .112, .013], [.081, .738, .122, .0145], [.077, .766, .13, .012],
      [.079, .785, .134, .008], [.08, .791, .135, 0]]);
    antler([[.146, .76, .088, .012], [.178, .774, .092, .014], [.205, .797, .095, .012],
      [.22, .82, .096, .0085], [.224, .828, .096, 0]]);
    antler([[.178, .826, .061, .01], [.162, .844, .07, .0115], [.15, .859, .077, .0095],
      [.143, .869, .081, .006], [.141, .873, .082, 0]]);
  }

  // A swallow-tailed ribbon of night sky, tied to the left antler only.
  const night: [string, number] = ["#4a3390", 10.125];
  sweep(s, [
    [.1776, .832, .0603, .0145, .0145], [.1786, .841, .0572, .0195, .0195], [.1796, .85, .0541, .0145, .0145],
  ], [0, 0, 1], night, 8);
  sweep(s, [
    [.186, .844, .056, .011, .003], [.206, .844, .058, .0205, .0022], [.235, .841, .062, .0225, .002],
    [.262, .839, .056, .0225, .002], [.284, .836, .048, .0225, .0018], [.285, .836, .048, 0, 0],
  ], [0, 0, 1], night, 8, (p, t, u) => {
    if (t > .7) p.y += .022 * Math.abs(u);
  });

  // The mane falls from one line buried in the neck: high at the nape, low at the throat.
  // Each fall gives the side reach, height, front drop, centre, half length and arch of its tips.
  type Fall = [side: number, height: number, drop: number, centre: number, length: number, arch: number];
  const fall = (a: number, t: number, [side, height, drop, centre, length, arch]: Fall): XYZ => {
    const x = Math.sin(a), z = Math.cos(a), lift = arch * Math.sin(Math.PI * t), top = .446 - .02 * z;
    return [
      x * (.046 + (side - .046) * t + .5 * lift), top + (height - drop * z - top) * t + lift,
      .1075 + .047 * z + (centre - .1075 + (length - .047) * z) * t + .5 * lift * z,
    ];
  };
  // A continuous mantle closes the gaps. Its pointed hem shows between the lower locks,
  // clears the withers and turns back under into the breast.
  const mantle = new Surface();
  let edge: number[] = [];
  for (let row = 0; row < 4; row++) {
    const ring = Array.from({ length: 36 }, (_, j) => {
      const a = j * Math.PI / 18, x = Math.sin(a), z = Math.cos(a);
      if (!row) return mantle.point(.05 * x, .385 - .03 * z, .09 + .07 * z);
      const t = row === 1 ? .68 + .17 * Math.cos(12 * a) : row === 2 ? .36 : 0;
      return mantle.point(...fall(a, t, [.138, .384, .042, .07, .12, .004]));
    });
    if (row) mantle.join(edge, ring);
    edge = ring;
  }
  s.skin(mantle, ["#d13f2b", 11.375]);

  // Two tiers of long, ridged locks grow out of the same line and overlap like feathers.
  const lock = (a: number, tier: Fall, width: number, colour: string) => {
    const length = 1 + .05 * Math.cos(5 * a);
    const at = (t: number, w: number): Knot => [...fall(a, t * length, tier), w * width, w * width * .38];
    sweep(s, [at(0, 0), at(.22, .8), at(.5, 1), at(.8, .62), at(1, 0)],
      [.45 * Math.sin(a), 1, .45 * Math.cos(a)], [colour, 11.375], 7, (p, _, u) => { p.z -= .22 * width * u * u; });
  };
  for (let i = 0; i < 12; i++) lock((i + .5) * Math.PI / 6, [.138, .392, .042, .07, .12, .016], .03, "#e8452f");
  for (let i = 0; i < 10; i++) lock(i * Math.PI / 5, [.112, .415, .03, .085, .09, .016], .028, "#fa6242");

  // A small cluster of stars follows the slope of the forehead.
  s.star([0, .642, .229], .022);
  s.star([.036, .656, .2185], .01);
  s.star([-.038, .65, .222], .009);
  s.star([.017, .674, .2075], .008);
  s.star([-.02, .671, .21], .007);
}
