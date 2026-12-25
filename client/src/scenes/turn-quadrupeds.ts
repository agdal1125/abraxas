import { eyes, form, front, trace } from "./turn-face";
import { type Sculpt, Surface } from "./turn-rig";

const black: [string, number] = ["#160f23", 5];
const sides = [-1, 1];

// Four leg loops meet at the underside of the rib cage. Their outer halves form
// the first torso ring; their inner halves share the four seams under the belly.
function quadruped(s: Sculpt, pose: "sit" | "stand" | "fawn"): void {
  const sit = pose === "sit", fawn = pose === "fawn";
  const skin = new Surface();
  const centre = skin.point(0, fawn ? .214 : sit ? .064 : .12, -.035);
  const seam = (x: number, y: number, z: number, floor: number) => [
    skin.point(x, y, z),
    skin.point(x * .86, floor + .009, z * .82 - .006),
    skin.point(x * .53, floor, z * .55 - .016),
    skin.point(x * .24, floor, z * .28 - .025), centre,
  ];
  const side = (d: number) => seam(d * (sit ? .096 : .081), sit ? .133 : .17, -.045, sit ? .059 : .129);
  const seams = fawn ? [
    seam(0, .279, .168, .199), seam(.085, .302, -.045, .208),
    seam(0, .288, -.264, .217), seam(-.085, .302, -.045, .208),
  ] : [
    seam(0, .16, sit ? .097 : .135, sit ? .106 : .115), side(1),
    seam(0, sit ? .098 : .166, sit ? -.188 : -.2, sit ? .055 : .132), side(-1),
  ];

  const rim: number[] = [];
  for (let k = 0; k < 4; k++) {
    const d = k < 2 ? 1 : -1, fore = k === 0 || k === 3;
    const x = d * (fawn ? .067 : fore ? .055 : sit ? .081 : .064);
    const paw = fawn ? (fore ? .112 : -.209) : fore ? .085 : sit ? -.053 : -.151;
    const start = skin.count;
    let loop = [skin.point(x, 0, paw + .015)];
    const section = (y: number, width: number, depth: number, z: number, toe = 0) => {
      const next = Array.from({ length: 16 }, (_, j) => {
        const a = (k * 4 + j - 2) * Math.PI / 8, u = Math.sin(a), v = Math.cos(a);
        // A dog's paw has a cleft on either side of the middle toes, a hoof a single deep one.
        const cleft = fawn ? (v > .99 ? 3.1 * toe : v > .89 ? -.7 * toe : 0) : v > .89 && v < .99 ? toe : 0;
        return skin.point(x + width * u, y - Math.min(y, .0025 * Math.max(0, cleft)), z + depth * v - .005 * cleft);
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
      } else if (sit) {
        section(.048, .034, .045, -.065);
        section(.055, .041, .066, -.078);
        section(.067, .047, .071, -.093);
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
      const px = u * ((sit ? .096 : .08) + (sit ? .031 : .041) * Math.abs(v));
      const py = sit ? .133 + .035 * v : .17 - (fore ? .01 : .004) * Math.abs(v);
      const pz = -.034 + (fore ? (sit ? .133 : .17) : sit ? .154 : .166) * v;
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
      // Demi's bib and rump gather into locks. A fawn's coat stays short.
      const tuft = fawn ? 0 : .0055 * Math.cos(8 * a + 41 * height) * v * v;
      return skin.point((rx + bulge * Math.abs(v)) * u * (1 + 5 * tuft), height + tilt * v, z + (rz + tuft) * v);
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
    trunk(.168, .098, .139, -.039, .028, .024);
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
    // The haunches bear the seated weight. Leave the paws on the same plane.
    const p = skin.vertices;
    for (let i = 0; i < p.length; i += 3) {
      const z = p[i + 2]!, y = p[i + 1]!;
      const fold = Math.max(0, Math.min(1, (-z - .048) / .087, (.168 - y) / .11));
      const rump = .003 + 20 * (z + .135) ** 2 + 6 * Math.max(0, Math.abs(p[i]!) - .055) ** 2;
      if (z < -.065) p[i + 1] = Math.min(y, Math.max(rump, y - fold * .076));
    }
    skin.relax(.001, 5);
    for (let i = 0; i < p.length; i += 3) {
      const z = p[i + 2]!, y = p[i + 1]!;
      if (z >= -.08) continue;
      const pad = Math.max(0, 18 * (z + .116) ** 2 - .001);
      const weight = Math.min(1, (-z - .08) / .034) * Math.max(0, 1.35 - 13 * y);
      p[i + 1] = Math.max(pad, y - .025 * weight);
    }
    // Round the haunches off, then press them flat against the floor under the dog's weight.
    skin.relax(-1, 5, -.1);
    for (const d of sides) {
      let floor = Infinity;
      for (let i = 0; i < p.length; i += 3) if (p[i + 2]! < -.1 && d * p[i]! > .01) floor = Math.min(floor, p[i + 1]!);
      for (let i = 0; i < p.length; i += 3) {
        if (p[i + 2]! >= -.1 || d * p[i]! <= .01) continue;
        const drop = (floor + .006) * Math.max(0, 1 - Math.max(0, p[i + 1]! - floor) / .09);
        p[i + 1] = Math.max(0, p[i + 1]! - drop);
      }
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
    s.curl([sit ? [-.004, tail + .016, -.118, .02] : [0, tail, -.153, .023], [.021, tail + .018, -.201, .03], [.051, tail + .061, -.228, .044],
      [.048, tail + .117, -.218, .051], [.006, tail + .15, -.181, .054], [-.054, tail + .141, -.146, .041],
      [-.073, tail + .103, -.134, .028], [-.062, tail + .081, -.132, .015], [-.036, tail + .079, -.122, 0]], ["#fffaf5", 19.3], 30, { locks: 5, depth: .13, twist: 3.4 });
  }, "wag");

  // A round, freshly brushed head. The coat parts on the crown, falls over the cheeks and ends in soft points under the jaw.
  const head = form(s, [
    [y - .083, 0, 0, z + .022], [y - .077, .056, .054, z + .023], [y - .058, .098, .087, z + .016], [y - .03, .12, .102, z + .005],
    [y + .004, .126, .107, z - .002], [y + .04, .121, .106, z - .005], [y + .075, .1, .094, z - .008], [y + .104, .064, .064, z - .01],
    [y + .121, 0, 0, z - .011],
  ], silk, {
    rows: 28, sides: 60, masses: [
      // Two pads and a small chin make the muzzle. The bridge sinks between the brows.
      [[.021, y - .017, z + .11], [.026, .021, .05], [.006, .001, .034]], [[0, y - .046, z + .095], [.044, .022, .06], [0, 0, .023]],
      [[0, y + .008, z + .11], [.02, .022, .05], [0, 0, .021]], [[.058, y - .034, z + .08], [.036, .028, .06], [.006, -.004, .015]],
      [[.047, y + .021, z + .095], [.02, .017, .04], [0, 0, -.009]], [[.045, y + .06, z + .08], [.04, .016, .05], [.002, 0, .007]],
      [[0, y + .05, z + .1], [.014, .04, .05], [0, 0, -.004]],
    ],
    shape: (p, u, v) => {
      const a = Math.atan2(u, v), h = p.y - y, back = .5 - .5 * v;
      // Hair sweeps away from a middle parting. Its locks deepen towards the ends.
      const fall = Math.max(0, h - .03) / .09, hem = Math.max(0, -.03 - h) / .05;
      const lock = Math.abs(Math.cos(7 * a + 2.4 * Math.sin(a) * (1 - fall))) - .5;
      const depth = .0035 * Math.min(1, fall * 2) * (1 - fall ** 4) + .0055 * hem * (.35 + .65 * Math.min(1, Math.abs(u) * 1.5 + back));
      p.x += u * depth * lock * 1.6; p.z += v * depth * lock * 1.6;
      p.y -= .009 * hem * Math.max(0, lock) * (.3 + Math.abs(u));
      p.y -= .007 * Math.exp(-((p.x / .009) ** 2)) * Math.max(0, fall - .2);
    },
  });
  const tip = front(head, 0, y + .004)! - .004;
  s.loft([
    [y - .008, 0, 0, tip - .007], [y - .004, .007, .008, tip - .003], [y + .004, .015, .012, tip - .001],
    [y + .011, .017, .011, tip - .003], [y + .015, .012, .008, tip - .006], [y + .017, 0, 0, tip - .009],
  ], black, 18);
  s.ball([0, y - .0335, front(head, 0, y - .031)! - .001], [.0098, .0085, .006], "#ff8192", [-.25, 0, 0], 14);
  eyes(s, head, "demi", [.05, y + .019], .0195, .4, .25);
  for (const d of sides) {
    // A folded flap with a narrow section across the skull and a wider one along it.
    // Its upper end is buried in the crown and its thin free edge twists back.
    s.limb([.084 * d, y + .082, z - .014], d, () => {
      s.loft([
        [-.103, 0, 0, -.018, .128], [-.098, .012, .032, -.019, .133],
        [-.09, .019, .051, -.021, .14], [-.074, .025, .064, -.021, .145],
        [-.053, .028, .071, -.019, .146], [-.016, .029, .073, -.016, .14],
        [.017, .028, .072, -.014, .128], [.046, .026, .068, -.012, .112],
        [.073, .024, .057, -.012, .092], [.091, .02, .041, -.014, .072],
        [.1, .014, .023, -.013, .054], [.104, 0, 0, -.012, .038],
      ], ["#fff5ef", 19.1], 40, (p, row, u, v) => {
        p.x += (-.008 - .0013 * row) * v - .014 * v * v + .0033 * u * Math.sin(11 * v + .18 * row);
        p.y += (.009 * v + .003 * Math.sin(v * 11)) * Math.max(0, 1 - row / 5);
        if (row > 0 && row < 4) p.y -= (.008 - .002 * row) * Math.abs(Math.cos(5 * v + .4));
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
      [.374, .035, .033, -.284], [.405, .019, .017, -.302], [.441, 0, 0, -.301],
    ], "#ffe4b5", 24, (p, row, u, v) => {
      const lock = Math.abs(Math.cos(3.5 * Math.atan2(u, v) + .5 * row)) ** .7 - .6, spread = Math.sin(Math.PI * row / 5);
      p.x += .013 * u * lock * spread; p.z += .015 * v * lock * spread; p.y += .011 * lock * spread;
    });
  }, "wag");
  // A fawn's face: round cheeks, a short soft muzzle under the eyes and a high forehead between the antlers.
  const head = form(s, [
    [.457, 0, 0, .168], [.47, .062, .066, .166], [.497, .103, .1, .158], [.533, .134, .12, .147],
    [.574, .144, .127, .138], [.615, .136, .122, .132], [.654, .112, .105, .13], [.686, .069, .068, .13], [.702, 0, 0, .13],
  ], face, {
    rows: 21, sides: 34, masses: [
      [[0, .515, .26], [.052, .036, .08], [0, .004, .052]], [[0, .553, .27], [.03, .04, .06], [0, 0, .021]],
      [[.03, .505, .28], [.026, .022, .05], [.006, 0, .007]], [[.094, .528, .19], [.05, .042, .09], [.009, -.003, .014]],
      [[.079, .588, .245], [.034, .036, .06], [0, 0, -.013]], [[.07, .643, .2], [.055, .022, .08], [0, .002, .009]],
    ],
    // A tuft on the crown, parted into a few soft waves.
    shape: p => {
      const tuft = Math.exp(-((p.x / .054) ** 2) - ((p.z - .165) / .05) ** 2) * Math.max(0, Math.min(1, (p.y - .648) / .04));
      const wave = .5 + .5 * Math.cos(118 * p.x + 14 * (p.z - .165));
      p.y += tuft * (.014 + .015 * wave); p.z += tuft * (.012 + .008 * wave);
    },
  });
  const tip = front(head, 0, .533)!;
  s.loft([
    [.52, 0, 0, tip - .008], [.524, .007, .008, tip - .004], [.532, .016, .012, tip - .002],
    [.54, .019, .011, tip - .004], [.545, .014, .008, tip - .007], [.547, 0, 0, tip - .01],
  ], ["#341929", 5], 18);
  eyes(s, head, "sola", [.08, .584], .0405);
  trace(s, head, [[.045, .632, 0], [.066, .643, .0042], [.092, .642, .0045], [.115, .629, 0]], "#9f3c25");

  for (const d of sides) {
    // A cupped pinna with a curled leading edge and a narrow root.
    s.limb([.114 * d, .586, .112], -d, () => {
      s.loft([
        [0, 0, 0], [.019, .021, .017], [.039, .03, .021], [.058, .042, .025], [.078, .053, .027], [.104, .062, .029], [.129, .066, .029],
        [.148, .062, .027], [.164, .054, .023], [.18, .045, .018], [.194, .035, .013], [.209, .024, .01], [.222, .014, .007], [.234, 0, 0],
      ], ["#f87349", 11.25], 20, (p, row, u, v) => {
        const hollow = Math.sin(Math.PI * p.y / .234);
        // Down inside the bowl, and a rim that thickens towards the front edge.
        if (row > 2 && row < 9 && v > .2) p.z += .0035 * Math.cos(13 * u) * hollow;
        p.z += (.025 * u * u - .024 * Math.max(0, v)) * hollow;
        p.set(.097 + .54 * p.x + .842 * p.y, .562 + .54 * p.y - .842 * p.x,
          .117 + p.z + .11 * p.y - .224 * p.x);
      }, d);
    }, "lean");

    s.curl([[d * .074, .656, .114, .025], [d * .124, .741, .087, .022],
      [d * .178, .821, .061, .022], [d * .17, .875, .041, .017], [d * .15, .908, .026, .012], [d * .141, .916, .024, 0]], fire, 9);
    s.curl([[d * .131, .757, .083, .017], [d * .2, .773, .083, .016], [d * .233, .818, .08, .009], [d * .239, .823, .08, 0]], fire, 9);
    s.curl([[d * .149, .779, .072, .017], [d * .098, .807, .089, .015], [d * .086, .852, .102, .008], [d * .087, .859, .104, 0]], fire, 9);
    s.curl([[d * .17, .842, .046, .014], [d * .198, .859, .056, .011], [d * .214, .883, .057, .006], [d * .218, .891, .057, 0]], fire, 9);
    // A burr at the root and one more small tine behind the beam.
    s.curl([[d * .152, .796, .062, .013], [d * .168, .806, .036, .011], [d * .172, .827, .014, .006], [d * .171, .834, .011, 0]], fire, 7);
    s.loft([[-.013, 0, 0], [-.01, .03, .03], [0, .036, .035], [.011, .029, .029], [.014, 0, 0]], fire, 14, (p, _, u, v) => {
      const knob = 1 + .09 * Math.cos(6 * Math.atan2(u, v));
      p.set(d * (.079 + .87 * p.x * knob + .49 * p.y), .664 + .87 * p.y - .49 * p.x * knob, .111 + p.z * knob);
    });
    s.star([d * .175, .81, .081], .027);
    s.star([d * .09, .829, .107], .011);
    // A broken mantle of warm vanes, swept back from the throat.
    for (let i = 0; i < 7; i++) {
      const a = .172 + .314 * i, x = Math.sin(a), z = Math.cos(a);
      const length = i % 2 ? .86 : 1.115;
      s.loft([
        [0, 0, 0], [.2, .018, .021], [.42, .026, .024],
        [.62, .021, .017], [.82, .011, .008], [1, 0, 0],
      ], [i % 2 ? "#ffa047" : "#f65224", 11.375], 8, p => {
        p.x = -p.x;
        const t = p.y, radius = .048 + length * t * (.061 + .058 * x) + p.z;
        p.set(x * radius + z * p.x, .408 + p.z + t * (.004 - .083 * z - (i % 2 ? .015 : 0)) - .03 * Math.sin(t * 3.14),
          .085 + z * radius - x * p.x - .114 * t * t * x * x);
      }, d);
    }
    // Down at the throat covers the roots of the vanes, and three long plumes stream over the shoulder.
    for (let i = 0; i < 6; i++) {
      const a = .24 + .5 * i, x = Math.sin(a), z = Math.cos(a);
      s.lock([.043 * x * d, .443, .098 + .046 * z], [(.077 + .016 * (i % 2)) * x * d, .392 - .012 * (i % 2), .094 + .094 * z - .03 * x * x],
        [x * d, .25, z], .021, [i % 2 ? "#ffb558" : "#ff7a3c", 11.375], .24);
    }
    for (let i = 0; i < 3; i++) {
      s.lock([.05 * d, .421 - .021 * i, .043 - .012 * i], [(.105 + .021 * i) * d, .428 - .038 * i, -.115 + .024 * i], [d, .5, 0], .019,
        [i === 1 ? "#ffb03f" : "#ff8136", 11.375], .13);
    }
  }
  // The tips of the forelock break out of the tuft that the head itself swells into.
  for (let i = -2; i <= 2; i++) {
    const side = i * i, x = .017 * i + .004 * Math.sin(5 * i);
    s.lock([x, .694 - .004 * side, .178 - .003 * side], [2.1 * x + .005, .757 - .007 * side - .008 * (side % 2), .128 + .012 * (side % 2)],
      [.2 * i, .35, .9], .021, face, .16, 8);
  }
  s.star([0, .646, .244], .024);
}
