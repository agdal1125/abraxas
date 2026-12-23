import { type Sculpt, Surface } from "./turn-rig";

const black: [string, number] = ["#160f23", 5];
const sides = [-1, 1];

// Four leg loops meet at the underside of the rib cage. Their outer halves form
// the first torso ring; their inner halves share the four seams under the belly.
function quadruped(s: Sculpt, pose: "sit" | "stand" | "fawn"): void {
  const sit = pose === "sit", fawn = pose === "fawn";
  const skin = new Surface();
  const centre = skin.point(0, fawn ? .214 : sit ? .044 : .12, -.035);
  const seam = (x: number, y: number, z: number, floor: number) => [
    skin.point(x, y, z),
    skin.point(x * .86, floor + .009, z * .82 - .006),
    skin.point(x * .53, floor, z * .55 - .016),
    skin.point(x * .24, floor, z * .28 - .025), centre,
  ];
  const side = (d: number) => seam(d * (sit ? .091 : .081), sit ? .133 : .17, -.045, sit ? .031 : .129);
  const seams = fawn ? [
    seam(0, .279, .168, .199), seam(.085, .302, -.045, .208),
    seam(0, .288, -.264, .217), seam(-.085, .302, -.045, .208),
  ] : [
    seam(0, .16, sit ? .097 : .135, sit ? .106 : .115), side(1),
    seam(0, sit ? .072 : .166, sit ? -.192 : -.2, sit ? .038 : .132), side(-1),
  ];

  const rim: number[] = [];
  for (let k = 0; k < 4; k++) {
    const d = k < 2 ? 1 : -1, fore = k === 0 || k === 3;
    const x = d * (fawn ? .067 : fore ? .055 : sit ? .083 : .064);
    const paw = fawn ? (fore ? .112 : -.209) : fore ? .085 : sit ? -.085 : -.151;
    const start = skin.count;
    let loop = [skin.point(x, 0, paw + .015)];
    const section = (y: number, width: number, depth: number, z: number, toe = 0) => {
      const next = Array.from({ length: 16 }, (_, j) => {
        const a = (k * 4 + j - 2) * Math.PI / 8, u = Math.sin(a), v = Math.cos(a);
        const cleft = v > .89 && v < .99 ? toe : 0;
        if (sit && !fore) {
          const inner = Math.max(0, -d * u);
          const heel = Math.max(0, -v);
          const tuck = Math.max(0, y - .026) * (.54 * inner * inner + .23 * heel);
          return skin.point(x + width * u - d * .035 * heel, y - tuck, z + depth * v - .005 * cleft);
        }
        return skin.point(x + width * u, y - Math.min(y, .0025 * cleft), z + depth * v - .005 * cleft);
      });
      skin.join(loop, next);
      loop = next;
    };
    if (fawn) {
      // The front cannon is nearly straight. The rear hock steps back from the stifle.
      section(0, .024, .029, paw + .009, .38);
      section(.008, .026, .03, paw + .008, .45);
      section(.03, .021, .022, paw + .001);
      section(.045, .023, .024, paw - .004);
      section(.061, .021, .022, paw - .007);
      if (fore) {
        section(.105, .017, .018, .101);
        section(.131, .023, .021, .099);
        section(.163, .022, .025, .081);
        section(.19, .026, .031, .071);
        section(.217, .033, .041, .068);
      } else {
        section(.107, .018, .02, -.23);
        section(.126, .024, .029, -.23);
        section(.159, .024, .032, -.205);
        section(.201, .034, .046, -.17);
        section(.23, .045, .062, -.168);
      }
    } else if (sit && !fore) {
      // The folded hock rests behind the toes. The knee rolls forward over the planted paw.
      section(0, .036, .079, -.075, .38);
      section(.009, .045, .087, -.075, 1);
      section(.021, .046, .086, -.074, 1);
      section(.032, .04, .072, -.101);
      section(.045, .047, .079, -.101);
      section(.063, .056, .089, -.091);
      section(.084, .061, .09, -.074);
      section(.106, .054, .082, -.069);
    } else {
      section(0, .031, .039, paw + .013, .58);
      section(.007, .041, .046, paw + .014, 1);
      section(.018, .042, .047, paw + .014, 1);
      section(.029, .037, .041, paw + .01, .6);
      section(.041, .033, .033, paw + .002);
      if (fore) {
        section(.06, .031, .031, sit ? .065 : .078);
        section(.083, .034, .033, sit ? .05 : .061);
        section(.104, .036, .038, sit ? .037 : .056);
      } else {
        section(.06, .031, .032, -.159);
        section(.083, .032, .037, -.153);
        section(.106, .038, .047, -.13);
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
      const px = u * ((sit ? .091 : .08) + (sit && !fore ? .068 : .041) * Math.abs(v));
      const py = sit ? .133 + (fore ? .027 : .061) * v ** 3 : .17 - (fore ? .01 : .004) * Math.abs(v);
      const pz = -.034 + (fore ? (sit ? .133 : .17) : sit ? .16 : .166) * v;
      hips.push(skin.point(px, py, pz));
    }
    rim.push(...hips);
    hips.push(...last, ...first.slice(1, 4).reverse());
    const mid = loop.map((i, j) => {
      const top = hips[j]! * 3;
      const coord = (axis: number) => (skin.vertices[3 * i + axis]! + skin.vertices[top + axis]!) / 2;
      const a = (k * 4 + j - 2) * Math.PI / 8;
      return skin.point(coord(0) + (fore ? .004 : .01) * Math.sin(a),
        coord(1), coord(2) + (fore ? .005 : .01) * Math.cos(a));
    });
    skin.join(loop, mid);
    skin.join(mid, hips);
    skin.joints.push({ start, end: loop[15]! + 1, joint: [x, fawn ? .25 : fore ? .131 : .135, paw], swing: fore ? d : -d });
  }

  // Preserve the slope of the back and turn up into the neck over the front legs.
  let lower = rim;
  const trunk = (height: number, rx: number, rz: number, z: number, tilt: number, bulge: number) => {
    const upper = rim.map((_, i) => {
      const a = i * Math.PI / 16, u = Math.sin(a), v = Math.cos(a);
      return skin.point((rx + bulge * Math.abs(v)) * u, height + tilt * v, z + rz * v);
    });
    skin.join(lower, upper);
    lower = upper;
  };
  if (fawn) {
    trunk(.33, .085, .21, -.045, -.009, .057);
    trunk(.357, .074, .193, -.033, -.003, .039);
    trunk(.386, .065, .157, -.004, -.013, .032);
    trunk(.403, .064, .106, .052, -.015, .023);
    trunk(.426, .059, .077, .091, -.008, .008);
    trunk(.457, .055, .063, .113, .01, .004);
    trunk(.49, .058, .058, .121, .011, .003);
    trunk(.526, .073, .075, .122, 0, .004);
    skin.join(lower, [skin.point(0, .554, .123)]);
    skin.relax(.061, 3);
    s.skin(skin, ["#fb6940", 11]);
    return;
  }
  if (sit) {
    trunk(.164, .093, .14, -.039, .04, .036);
    trunk(.201, .088, .115, -.017, .021, .012);
    trunk(.226, .078, .096, -.003, .006, 0);
    trunk(.249, .066, .081, .004, 0, 0);
    trunk(.28, .059, .065, .015, 0, 0);
    trunk(.312, .069, .067, .023, 0, 0);
  } else {
    trunk(.194, .084, .169, -.031, -.003, .036);
    trunk(.224, .078, .154, -.019, -.005, .029);
    trunk(.247, .066, .126, -.002, -.01, .013);
    trunk(.263, .057, .091, .03, -.003, 0);
    trunk(.276, .063, .071, .061, .004, 0);
    trunk(.311, .073, .073, .081, .005, 0);
  }
  skin.join(lower, [skin.point(0, sit ? .339 : .327, sit ? .022 : .09)]);
  skin.relax(.042, sit ? 4 : 3);
  if (sit) {
    skin.relax(.025, 5);
    // Keep a short weight-bearing patch on the ground after smoothing the ankle.
    const p = skin.vertices;
    for (let i = 0; i < p.length; i += 3) {
      if (p[i + 2]! < -.085) p[i + 1] = Math.max(0, p[i + 1]! - .008);
    }
  }
  s.skin(skin, ["#fffaf5", 19]);
}

export function demi(s: Sculpt, sit: boolean): void {
  const y = sit ? .339 : .334, z = sit ? .022 : .096;

  const silk: [string, number] = ["#fffaf4", 19.2];
  quadruped(s, sit ? "sit" : "stand");
  const tail = sit ? .07 : .163;
  s.limb([0, tail, -.153], 1, () => {
    // A loose curl across the back, tapering to a tuft at the inside of the turn.
    s.curl(sit ? [
      [0, .084, -.121, .022], [.016, .074, -.188, .029], [.058, .065, -.221, .038],
      [.113, .063, -.217, .048], [.161, .061, -.181, .054], [.176, .054, -.127, .044],
      [.17, .041, -.081, .03], [.16, .032, -.055, .017], [.177, .019, -.04, 0],
    ] : [[0, tail, -.153, .023], [.021, tail + .018, -.201, .03], [.051, tail + .061, -.228, .044],
      [.048, tail + .117, -.218, .051], [.006, tail + .15, -.181, .054], [-.054, tail + .141, -.146, .041],
      [-.073, tail + .103, -.134, .028], [-.062, tail + .081, -.132, .012], [-.04, tail + .085, -.126, 0]], ["#fffaf5", 19.3], 18);
  }, "wag");

  const relief = [0, .008, .015, .026, .036, .042, .041, .026, .009, .002];
  // The bridge, two cheek pads, stop and jaw are relief on the head, not separate muzzles.
  s.loft([
    [-.077, 0, 0, .024], [-.073, .052, .055, .035],
    [-.064, .082, .081, .024], [-.044, .104, .093, .014],
    [-.027, .114, .098, .01], [-.011, .116, .1, .002],
    [.005, .118, .101], [.018, .117, .103, -.002],
    [.032, .115, .103, -.004], [.045, .11, .103, -.004],
    [.057, .106, .1, -.006], [.077, .094, .09, -.007],
    [.094, .076, .074, -.009], [.108, .053, .052, -.01],
    [.114, .032, .034, -.011], [.117, .023, .023, -.012], [.121, .009, .011, -.013], [.122, 0, 0, -.013],
  ], silk, 44, (p, row, u, v) => {
    const protrusion = relief[row] ?? 0;
    if (row > 14) p.y += .007 * Math.max(0, Math.sin(10 * u + 2 * v)) ** 3 * Math.abs(u);
    if (row > 0 && row < 6) {
      const edge = Math.sin(row * .54);
      p.y -= edge * (.007 * u * u + .003 * Math.cos(20 * u) * Math.max(0, -v));
      p.z += .004 * edge * Math.min(0, v);
    }
    if (row >= 8) p.y += .002 * Math.sin(17 * u + 3 * v) * (row - 8) / 9;
    if (v > 0) {
      p.z += protrusion * v ** 4 * (1 + .31 * Math.sin(u * 8) ** 2);
      p.z -= .011 * Math.exp(-((Math.abs(u) - .46) ** 2) * 40 - ((p.y - .031) ** 2) * 1630);
      p.y -= .006 * v ** 7 * Math.sin(7 * u) ** 2 * Math.exp(-((p.y + .02) ** 2) * 520);
    }
    p.set(p.x, p.y + y, p.z + z);
  });
  s.loft([
    [y - .007, 0, 0, z + .141], [y - .002, .01, .011, z + .142],
    [y + .009, .019, .016, z + .139], [y + .015, .018, .014, z + .137],
    [y + .019, .012, .01, z + .135], [y + .021, 0, 0, z + .131],
  ], black, 16);
  s.ball([0, y - .022, z + .142], [.013, .009, .008], "#ff8192", [-.35, 0, 0], 12);
  for (const d of sides) {
    // Short cheek tufts change the outline below the ear.
    for (let i = 0; i < 3; i++) {
      const dx = .013 * i, h = .006 * i;
      s.curl([[(.085 - dx) * d, y - .032, z + .036, .008],
        [(.084 - dx) * d, y - .051 - h, z + .046 + dx, .009],
        [(.068 - dx) * d, y - .068 - h, z + .038 + dx, 0]], silk, 5);
    }
    s.eye([.05 * d, y + .031, z + .085], [.021, .022, .008], "onyx");
    // A folded flap with a narrow section across the skull and a wider one along it.
    // Its upper end is buried in the crown and its thin free edge twists back.
    s.limb([.084 * d, y + .082, z - .014], d, () => {
      s.loft([
        [-.101, 0, 0, -.018, .118], [-.098, .009, .032, -.019, .12],
        [-.09, .014, .051, -.022, .126], [-.074, .017, .064, -.022, .134],
        [-.053, .019, .072, -.019, .137], [-.016, .019, .074, -.014, .133],
        [.017, .019, .074, -.012, .123], [.046, .019, .071, -.009, .111],
        [.073, .02, .06, -.009, .094], [.091, .018, .043, -.013, .075],
        [.1, .014, .023, -.011, .057], [.104, 0, 0, -.01, .04],
      ], ["#fff5ef", 19.1], 32, (p, row, u, v) => {
        p.x += (-.009 - .0013 * row) * v - .013 * v * v + .0024 * u * Math.sin(10 * v + .18 * row);
        p.y += (.007 * v + .0015 * Math.sin(v * 8)) * Math.max(0, 1 - row / 5);
        p.set(p.x, y + p.y, z + p.z);
      }, d);
    }, "lean");
  }
}

export function sola(s: Sculpt): void {
  const face: [string, number] = ["#ff7647", 11.125], fire: [string, number] = ["#ffa429", 18];
  quadruped(s, "fawn");
  s.limb([0, .338, -.219], 1, () => {
    s.loft([
      [.295, 0, 0, -.215], [.323, .027, .042, -.244], [.352, .042, .046, -.261],
      [.374, .035, .033, -.284], [.405, .016, .015, -.302], [.433, 0, 0, -.299],
    ], "#ffe4b5", 12);
  }, "wag");
  // The wedge of the nose grows out of the white cheeks up to the bridge.
  const bridge = [0, .015, .027, .035, .045, .047, .037, .017, .009];
  s.loft([
    [.456, 0, 0, .19], [.461, .057, .069, .179], [.476, .091, .095, .169],
    [.492, .111, .11, .158], [.514, .137, .12, .151], [.537, .144, .128, .146],
    [.554, .146, .126, .139], [.567, .145, .124, .135], [.597, .143, .121, .133],
    [.619, .14, .12, .132], [.637, .13, .115, .132], [.663, .106, .095, .133],
    [.684, .076, .071, .133], [.699, .04, .04, .133], [.705, 0, 0, .132],
  ], face, 32, (p, row, u, v) => {
    if (v > 0) {
      p.z += (bridge[row] ?? 0) * v ** 7;
      p.z -= .018 * Math.exp(-((Math.abs(u) - .5) ** 2) * 19 - ((p.y - .582) ** 2) * 844);
      p.y += .012 * v ** 6 * Math.max(0, 1 - Math.abs(row - 3) / 5);
    }
  });
  s.loft([
    [.523, 0, 0, .318], [.53, .014, .012, .317], [.546, .027, .015, .314],
    [.555, .025, .012, .311], [.559, .015, .008, .31], [.559, 0, 0, .307],
  ], ["#341929", 5], 12);

  for (const d of sides) {
    s.eye([d * .072, .587, .237], [.041, .043, .016], "amber");
    s.curl([[.036 * d, .622, .246, 0], [.061 * d, .639, .228, .005],
      [.089 * d, .637, .215, .006], [.113 * d, .615, .198, 0]], "#9f3c25", 6);
    // A cupped pinna with a curled leading edge and a narrow root.
    s.limb([.114 * d, .586, .112], -d, () => {
      s.loft([
        [0, 0, 0], [.039, .03, .021], [.078, .053, .027], [.129, .066, .029],
        [.164, .054, .023], [.194, .035, .013], [.222, .014, .007], [.234, 0, 0],
      ], ["#f87349", 11.25], 16, (p, row, u, v) => {
        const hollow = Math.sin(Math.PI * row / 7);
        p.z += (.025 * u * u - .024 * Math.max(0, v)) * hollow;
        p.set(.097 + .54 * p.x + .842 * p.y, .562 + .54 * p.y - .842 * p.x,
          .117 + p.z + .11 * p.y - .224 * p.x);
      }, d);
    }, "lean");

    s.curl([[d * .074, .656, .114, .025], [d * .124, .741, .087, .022],
      [d * .178, .821, .061, .022], [d * .17, .875, .041, .017], [d * .15, .908, .026, .012], [d * .141, .916, .024, 0]], fire, 7);
    s.curl([[d * .131, .757, .083, .017], [d * .2, .773, .083, .016], [d * .233, .818, .08, .009], [d * .239, .823, .08, 0]], fire, 7);
    s.curl([[d * .149, .779, .072, .017], [d * .098, .807, .089, .015], [d * .086, .852, .102, .008], [d * .087, .859, .104, 0]], fire, 7);
    s.curl([[d * .17, .842, .046, .014], [d * .198, .859, .056, .011], [d * .214, .883, .057, .006], [d * .218, .891, .057, 0]], fire, 7);
    s.star([d * .175, .81, .081], .027);
    s.star([d * .09, .829, .107], .011);
    // A broken mantle of warm vanes, swept back from the throat.
    for (let i = 0; i < 7; i++) {
      const a = .172 + .314 * i, x = Math.sin(a), z = Math.cos(a);
      const length = i % 2 ? .86 : 1.115;
      s.loft([
        [0, 0, 0], [.2, .018, .021], [.42, .026, .024],
        [.71, .017, .013], [1, 0, 0],
      ], [i % 2 ? "#ffa047" : "#f65224", 11.375], 7, p => {
        p.x = -p.x;
        const t = p.y, radius = .048 + length * t * (.061 + .058 * x) + p.z;
        p.set(x * radius + z * p.x, .408 + p.z + t * (.004 - .083 * z - (i % 2 ? .015 : 0)) - .03 * Math.sin(t * 3.14),
          .085 + z * radius - x * p.x - .114 * t * t * x * x);
      }, d);
    }
    for (let i = 0; i < 6; i++) {
      const a = .25 * i + .13, x = Math.sin(a), z = Math.cos(a);
      const length = .131 + .021 * Math.sin(i * 5);
      s.loft([[0, 0, 0], [.42, .023, .015], [.72, .013, .008], [1, 0, 0]],
        [i % 2 ? "#fc6036" : "#ff9747", 11.375], 7, p => {
          const height = p.y, r = .054 + .048 * height + p.z;
          p.set(x * r - z * p.x + .023 * x * height,
            .398 - z * length * height + x * (p.z - .037 * Math.sin(3 * height)),
            .092 + z * r + x * p.x - x * height * .164);
        }, d);
    }
  }
  for (let i = -1; i <= 1; i++) {
    s.loft([[.65, 0, 0], [.665, .031, .029], [.695, .021, .022], [.732 - i * i * .013, 0, 0]],
      ["#ff612e", 11.375], 7, p => {
        p.z += .196 - .68 * (p.y - .66);
        p.x += i * (.021 + .55 * (p.y - .66)) + .023 * Math.sin((p.y - .676) * 24);
      });
  }
  s.star([0, .646, .244], .024);
}
