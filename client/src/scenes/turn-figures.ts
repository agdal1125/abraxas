import { Sculpt, Surface } from "./turn-rig";

const pearl: [string, number] = ["#fff1df", 1];
const brass: [string, number] = ["#ebaf5b", 4];
const shine: [string, number] = ["#fff5c2", 3];
const black: [string, number] = ["#160f23", 5];
const sides = [-1, 1];
const embroidered = (tone: string, height: number): [string, number] => [tone, 27 + height];

function star(s: Sculpt, x: number, y: number, z: number, size: number, gold = false): void {
  const paint = gold ? brass : shine;
  s.ball([x, y, z], [size, .24 * size, .25 * size], paint, [0, 0, 0], 6);
  s.ball([x, y, z], [.23 * size, 1.2 * size, .32 * size], paint, [-.52, 0, 0], 6);
}

// From the nape to the face, one aperture shared by ceramic, rolled gold and the sky within.
function hood(s: Sculpt): void {
  const count = 64;
  const angles = Array.from({ length: count }, (_, i) => Math.PI * 2 * i / count);
  const aperture = angles.map((a, i) => .811 + .023 * Math.sin(3 * a) - .011 * Math.cos(5 * a)
    + .019 * Math.sin(9 * a + .75) + .029 * Math.sin(17 * a) + (i % 9 === 0 ? -.037 : 0));
  const shell = new Surface(), trim = new Surface(), sky = new Surface();
  const point = (mesh: Surface, a: number, r: number, depth: number) => {
    const vertical = r * Math.sin(a);
    const h = .9063 * vertical + .4226 * depth;
    const z = .9063 * depth - .4226 * vertical;
    // A broad cheek, flatter chin and narrower crown are visible from above.
    const x = r * Math.cos(a) * (1 - .095 * h - .32 * Math.max(0, -.43 - h));
    return mesh.point(.19 * x, .516 + .178 * h, -.014 + .177 * z);
  };
  let row = [point(shell, 0, 0, -1)];
  for (let j = 1; j <= 13; j++) {
    const arc = angles.map((a, i) => {
      const phi = Math.PI + (Math.asin(aperture[i]! + .022) - Math.PI) * j / 13;
      return point(shell, a, Math.sin(phi), Math.cos(phi));
    });
    shell.join(row, arc);
    row = arc;
  }
  s.skin(shell, ["#fff1dd", 6]);
  const ring = (mesh: Surface, scale: number, outset: number, depth: number) => angles.map((a, i) => {
    const r = aperture[i]! * scale + outset;
    return point(mesh, a, r, Math.sqrt(1 - r * r) + depth);
  });
  const lip = ring(trim, 1, 0, .008);
  const roll = ring(trim, 1, -.007, -.011);
  trim.join(ring(trim, 1, .022, 0), lip);
  trim.join(lip, roll);
  trim.join(roll, ring(trim, 1, .003, -.093));
  s.skin(trim, brass);
  row = ring(sky, 1, .003, -.093);
  for (let j = 6; j > 0; j--) {
    const arc = ring(sky, j / 7, 0, -.093);
    sky.join(row, arc);
    row = arc;
  }
  sky.join(row, [point(sky, 0, 0, .907)]);
  s.skin(sky, ["#170f38", 6.25]);

  for (const d of sides) {
    s.loft([
      [-.026, 0, 0], [-.018, .048, .042], [-.008, .052, .046],
      [.008, .051, .045], [.026, .043, .039], [.036, .028, .026], [.04, 0, 0],
    ], pearl, 16, p => {
      p.set(.112 + .793 * p.x + .609 * p.y, .651 + .793 * p.y - .609 * p.x, -.041 + p.z);
    }, d);
  }
}

// The fold axes run from the collar to a cut hem. Both sides share the edge, with
// a warm lining visible below the two outside points when the character turns.
function mantle(s: Sculpt): void {
  const segments = 40;
  const front = new Surface(), inside = new Surface(), gold = new Surface();
  const vertex = (mesh: Surface, u: number, t: number, offset: number) => {
    const side = Math.abs(u);
    const a = Math.PI - u * (2.756 - .59 * t);
    const shoulder = Math.sin(Math.PI * t);
    const pleat = (.014 * Math.cos(7 * Math.PI * u) + .005 * Math.cos(12 * Math.PI * u)) * t ** 1.4;
    const point = Math.max(0, 1 - 4 * side, 1 - 5 * Math.abs(side - .5), 1 - 6.67 * Math.abs(side - .8));
    const reach = .09 + .154 * t + .034 * shoulder + pleat + offset;
    const x = Math.sin(a) * reach;
    const y = .343 - (.195 - .078 * side + .049 * point) * t + offset;
    const z = Math.cos(a) * (.106 + .12 * t + .029 * shoulder + pleat + offset) - .05 * t * t;
    return mesh.point(x, y, z);
  };
  const across = (mesh: Surface, t: number, offset: number) =>
    Array.from({ length: segments + 1 }, (_, i) => vertex(mesh, i * 2 / segments - 1, t, offset));
  const rows = [0, .125, .265, .47, .68, .84, .965, 1];
  for (const mesh of [front, inside]) {
    const outer = mesh === front;
    let upper = across(mesh, 0, outer ? 0 : -.004);
    for (const t of rows.slice(1)) {
      const lower = across(mesh, t, outer ? 0 : -.004);
      if (outer) mesh.join(upper, lower, false);
      else mesh.join(lower, upper, false);
      upper = lower;
    }
  }
  s.skin(front, ["#fff2df", 8]);
  s.skin(inside, ["#362253", 8.25]);
  const hem = across(gold, 1, .002);
  gold.join(across(gold, .955, .002), hem, false);
  gold.join(hem, across(gold, 1, -.004), false);
  for (const d of sides) {
    const edge = rows.map(t => vertex(gold, d, t, .002));
    const inset = rows.map(t => vertex(gold, d * .978, t, .002));
    if (d > 0) gold.join(edge, inset, false);
    else gold.join(inset, edge, false);
  }
  // The fasteners sit on the folds themselves, so neither floats clear of the cloth in profile.
  for (const d of sides) {
    const pin = vertex(gold, d * .919, .533, .019);
    const rays = [0, 1, 2, 3, 4, 5, 6, 7].map(j => {
      const a = Math.PI * j / 4, radius = j % 2 ? .4 : 1;
      return vertex(gold, d * .919 + radius * .061 * Math.sin(a), .533 + radius * .16 * Math.cos(a), .004);
    });
    gold.join([pin], rays);
  }
  s.skin(gold, brass);
  s.curl([[-.054, .332, .098, .0035], [-.033, .327, .11, .003],
    [0, .318, .115, .0035], [.033, .327, .11, .003], [.054, .332, .098, .0035]], brass, 6);
  const clasp = new Surface(), tip = clasp.point(0, .323, .131);
  const rhombus = Array.from({ length: 8 }, (_, i) => {
    const a = Math.PI * i / 4, r = i % 2 ? .008 : .021;
    return clasp.point(r * Math.sin(a), .319 + r * Math.cos(a), .115 - .005 * Math.cos(a));
  });
  clasp.join([tip], rhombus);
  clasp.join(rhombus, [clasp.point(0, .314, .109)]);
  s.skin(clasp, brass);
}

function starBody(s: Sculpt): void {
  const shell = new Surface();
  // A shared crotch flows into the hips. The little boots never disappear into a moving belly.
  const seam = [-.091, -.062, -.031, 0, .031, .062, .091].map(z => shell.point(0, .084 + 4.7 * z * z, z + .005));
  const ring: number[] = [];
  for (const d of [1, -1]) {
    const start = shell.count;
    let lower = [shell.point(.064 * d, 0, .018)];
    const section = (y: number, width: number, depth: number, forward: number, toes = 0) => {
      const upper = Array.from({ length: 20 }, (_, j) => {
        const a = (j - 2) * Math.PI / 10;
        const u = Math.sin(a) * d, v = Math.cos(a) * d;
        const crease = v > .92 && v < .99 ? toes : 0;
        return shell.point(.061 * d + u * width + .09 * d * (v * depth + forward),
          y - .003 * crease, forward + depth * v - .006 * crease);
      });
      shell.join(lower, upper);
      lower = upper;
    };
    section(0, .042, .049, .016);
    section(.007, .052, .066, .02, .7);
    section(.021, .054, .071, .019, 1);
    section(.037, .051, .061, .015, .58);
    section(.052, .045, .047, .006);
    section(.071, .042, .043, -.002);
    section(.091, .046, .055, -.002);
    const end = shell.count;
    const arc = d > 0 ? [...seam].reverse() : seam;
    const top = [arc[0]!];
    for (let j = 1; j < 14; j++) {
      const a = j * Math.PI / 14;
      top.push(shell.point(d * .115 * Math.sin(a), .128 + .008 * Math.sin(a), .005 + d * .101 * Math.cos(a)));
    }
    ring.push(...top);
    top.push(...arc.slice(1).reverse());
    shell.join(lower, top);
    shell.strides.push({ start, end, joint: [d * .061, .131, 0], swing: d });
  }
  let previous = ring;
  for (const [y, rx, rz, z] of [
    [.162, .118, .112, .009], [.196, .113, .117, .013], [.232, .108, .115, .017],
    [.272, .114, .11, .015], [.302, .118, .098, .009], [.323, .105, .093, .003],
    [.342, .08, .076, 0], [.379, .072, .071, 0], [.405, .066, .061, 0],
  ] as const) {
    const next = ring.map((_, i) => {
      const a = i * Math.PI / 14;
      return shell.point(rx * Math.sin(a), y, z + rz * Math.cos(a));
    });
    shell.join(previous, next);
    previous = next;
  }
  shell.join(previous, [shell.point(0, .427, 0)]);
  shell.relax(.064, 1);
  s.skin(shell, ["#fff1df", 7]);
}

function player(s: Sculpt): void {
  starBody(s);
  s.limb([0, .343, 0], 1, () => mantle(s), "drape");
  s.limb([0, .383, -.013], 1, () => hood(s), "lean");
  for (const d of sides) {
    s.limb([.106 * d, .306, 0], -d * .45, () => {
      s.loft([
        [.127, 0, 0, .082, .159], [.139, .026, .032, .077, .157],
        [.16, .032, .037, .068, .161], [.177, .031, .032, .056, .161],
        [.193, .025, .027, .041, .156], [.207, .031, .032, .032, .152],
        [.225, .031, .032, .027, .14], [.256, .032, .04, .012, .127],
        [.29, .034, .041, .006, .108], [.313, 0, 0, 0, .096],
      ], ["#fff0dc", 1.25], 16, undefined, d);
    });
  }
}

// Four leg loops meet at the underside of the rib cage. Their outer halves form
// the first torso ring; their inner halves share the four seams under the belly.
function puppyBody(s: Sculpt, sit: boolean): void {
  const skin = new Surface();
  const centre = skin.point(0, sit ? .064 : .12, -.035);
  const seam = (x: number, y: number, z: number, floor: number) => [
    skin.point(x, y, z),
    skin.point(x * .86, floor + .009, z * .82 - .006),
    skin.point(x * .53, floor, z * .55 - .016),
    skin.point(x * .24, floor, z * .28 - .025), centre,
  ];
  const side = (d: number) => seam(d * (sit ? .096 : .081), sit ? .133 : .17, -.045, sit ? .059 : .129);
  const seams = [
    seam(0, .16, sit ? .097 : .135, sit ? .106 : .115), side(1),
    seam(0, sit ? .098 : .166, sit ? -.188 : -.2, sit ? .055 : .132), side(-1),
  ];

  const rim: number[] = [];
  for (let k = 0; k < 4; k++) {
    const d = k < 2 ? 1 : -1, fore = k === 0 || k === 3;
    const x = d * (fore ? .055 : sit ? .081 : .064);
    const paw = fore ? .085 : sit ? -.053 : -.151;
    const start = skin.count;
    let loop = [skin.point(x, 0, paw + .015)];
    const section = (y: number, width: number, depth: number, z: number, toe = 0) => {
      const next = Array.from({ length: 16 }, (_, j) => {
        const a = (k * 4 + j - 2) * Math.PI / 8, u = Math.sin(a), v = Math.cos(a);
        const cleft = v > .89 && v < .99 ? toe : 0;
        return skin.point(x + width * u, y - Math.min(y, .0025 * cleft), z + depth * v - .005 * cleft);
      });
      skin.join(loop, next);
      loop = next;
    };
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
    const first = seams[k]!, last = seams[(k + 1) % 4]!;
    const hips = [first[0]!];
    for (let j = 1; j < 8; j++) {
      const a = (k * 8 + j) * Math.PI / 16;
      const u = Math.sin(a), v = Math.cos(a);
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
    skin.strides.push({ start, end: loop[15]! + 1, joint: [x, fore ? .131 : .135, paw], swing: fore ? d : -d });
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
  if (sit) {
    trunk(.168, .098, .139, -.039, .028, .024);
    trunk(.201, .088, .115, -.017, .021, .012);
    trunk(.226, .078, .096, -.003, .006, 0);
    trunk(.255, .068, .079, .004, 0, 0);
    trunk(.282, .067, .068, .015, 0, 0);
    trunk(.312, .069, .067, .023, 0, 0);
  } else {
    trunk(.194, .084, .169, -.031, -.003, .036);
    trunk(.224, .078, .154, -.019, -.005, .029);
    trunk(.248, .067, .126, -.002, -.01, .014);
    trunk(.262, .061, .091, .03, -.003, 0);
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
      const rump = Math.max(0, .003 + 8 * (z + .134) ** 2);
      if (z < -.065) p[i + 1] = Math.min(y, Math.max(rump, y - fold * .076));
    }
    skin.relax(.009, 4);
  }
  s.skin(skin, ["#fffaf5", 19]);
}

function demi(s: Sculpt, sit: boolean): void {
  const y = sit ? .339 : .334, z = sit ? .022 : .096;

  const silk: [string, number] = ["#fffaf4", 19.2];
  puppyBody(s, sit);
  const tail = sit ? .07 : .163;
  s.limb([0, tail, -.153], 1, () => {
    s.curl([[0, tail, -.153, .024], [.022, tail + .02, -.208, .034], [.054, tail + .066, -.224, .042],
      [.089, tail + .12, -.202, .05], [.092, tail + .131, -.155, .043], [.076, tail + .112, -.116, .027],
      [.047, tail + .095, -.113, .015], [.023, tail + .093, -.139, 0]], ["#fffaf5", 19.3], 16);
  }, "wag");

  const relief = [0, .005, .01, .022, .033, .043, .038, .017, .006, .003];
  // The bridge, two cheek pads, stop and jaw are relief on the head, not separate muzzles.
  s.loft([
    [-.079, 0, 0, .024], [-.075, .048, .055, .035],
    [-.064, .082, .081, .024], [-.044, .104, .093, .014],
    [-.027, .114, .098, .01], [-.011, .116, .1, .002],
    [.005, .118, .101], [.018, .117, .103, -.002],
    [.032, .115, .103, -.004], [.045, .11, .103, -.004],
    [.057, .106, .1, -.006], [.077, .094, .09, -.007],
    [.094, .076, .074, -.009], [.108, .053, .052, -.01],
    [.114, .026, .029, -.011], [.119, 0, 0, -.011],
  ], silk, 40, (p, row, u, v) => {
    const protrusion = relief[row] ?? 0;
    if (row === 14) p.y += .0038 * (1 + Math.sin(12 * u + v)) * Math.abs(u);
    if (v > 0) {
      p.z += protrusion * v ** 5 * (1 + .28 * Math.sin(u * 9) ** 2);
      p.z -= .011 * Math.exp(-((Math.abs(u) - .46) ** 2) * 40 - ((p.y - .035) ** 2) * 1500);
      p.y -= .006 * v ** 7 * Math.sin(7 * u) ** 2 * Math.exp(-((p.y + .02) ** 2) * 520);
    }
    p.set(p.x, p.y + y, p.z + z);
  });
  s.loft([
    [y - .005, 0, 0, z + .144], [y, .01, .01, z + .145],
    [y + .011, .019, .013, z + .143], [y + .017, .018, .01, z + .142],
    [y + .021, .012, .008, z + .142], [y + .022, 0, 0, z + .141],
  ], black, 16);
  s.ball([0, y - .035, z + .137], [.013, .011, .008], "#ff8192", [-.35, 0, 0], 12);
  for (const d of sides) {
    // Short cheek tufts change the outline below the ear.
    for (let i = 0; i < 3; i++) {
      const dx = .013 * i, h = .006 * i;
      s.curl([[(.085 - dx) * d, y - .032, z + .036, .008],
        [(.084 - dx) * d, y - .051 - h, z + .046 + dx, .009],
        [(.068 - dx) * d, y - .068 - h, z + .038 + dx, 0]], silk, 5);
    }
    s.eye([.05 * d, y + .036, z + .083], [.021, .021, .008], "onyx");
    // A folded flap with a narrow section across the skull and a wider one along it.
    // Its upper end is buried in the crown and its thin free edge twists back.
    s.limb([.084 * d, y + .082, z - .014], d, () => {
      s.loft([
        [-.103, 0, 0, -.02, .123], [-.101, .009, .031, -.021, .128],
        [-.092, .014, .049, -.025, .135], [-.074, .017, .062, -.025, .142],
        [-.054, .018, .068, -.021, .146], [-.016, .02, .071, -.015, .14],
        [.017, .02, .074, -.012, .127], [.046, .021, .072, -.009, .113],
        [.073, .022, .06, -.009, .094], [.091, .02, .043, -.013, .076],
        [.1, .015, .023, -.011, .058], [.104, 0, 0, -.01, .04],
      ], ["#fff5ef", 19.1], 28, (p, row, u, v) => {
        p.x += (-.009 - .0012 * row) * v - .013 * v * v + .0031 * u * Math.sin(10 * v + .18 * row);
        p.y += (.008 * v + .0028 * Math.sin(v * 11)) * Math.max(0, 1 - row / 5);
        if (row === 1 || row === 2) p.y -= .006 * Math.max(0, Math.cos(24 * v + row)) ** 4;
        p.set(p.x, y + p.y, z + p.z);
      }, d);
    }, "lean");
  }
}

function selen(s: Sculpt): void {
  const indigo = "#463079", plum = "#22143f", glow: [string, number] = ["#331f62", 2];
  s.ball([0, .247, 0], [.086, .154, .08], indigo, undefined, 16);
  s.leaf([0, .269, .061], [.064, .119, .046], "#c79cf2", [-.16, 0, Math.PI], 12);
  star(s, -.009, .278, .112, .017, true);
  star(s, .024, .24, .112, .009, true);
  s.limb([0, .187, -.066], 1, () => {
    s.curl([[0, .187, -.049, .031], [.017, .134, -.15, .056], [.063, .118, -.251, .102], [.085, .177, -.345, .118], [.073, .293, -.364, .089], [.039, .371, -.298, .043], [.033, .418, -.282, 0]], ["#351760", 10], 14);
    star(s, .15, .244, -.391, .022);
    star(s, .055, .256, -.464, .012);
    star(s, .002, .163, -.418, .018);
  }, "wag");
  for (const d of sides) {
    s.limb([d * .048, .154, 0], d, () => {
      s.leaf([.051 * d, .139, 0], [.041, .082, .048], indigo, [0, 0, Math.PI]);
      s.taper([.048 * d, .084, 0], .032, .019, .13, .98, plum);
      s.ball([.048 * d, .02, .013], [.032, .02, .038], plum);
    });
    s.limb([.076 * d, .341, 0], -d * .65, () => {
      s.ball([d * .094, .247, 0], [.025, .114, .027], indigo, [0, 0, d * .195]);
      s.ball([d * .112, .152, .005], [.025, .04, .026], plum);
      if (d < 0) {
        s.taper([-.127, .122, .027], .057, .057, .023, .78, ["#362657", 1], [1.41, -.41, .21], 6);
        star(s, -.13, .125, .045, .017, true);
      }
    });
    s.limb([.098 * d, .49, -.016], -d, () => {
      s.leaf([.118 * d, .589, -.028], [.058, .16, .048], glow, [-.11, 0, -.232 * d], 13);
      s.leaf([.122 * d, .594, .004], [.039, .115, .029], "#9b5089", [-.211, 0, -.232 * d], 11);
      s.leaf([.122 * d, .586, .024], [.021, .073, .016], "#efa7bc", [-.211, 0, -.232 * d]);
      star(s, .145 * d, .683, -.047, .012);
    }, "lean");
  }
  s.ball([0, .447, 0], [.154, .133, .128], indigo, undefined, 22);
  s.ball([0, .428, .089], [.124, .051, .084], "#ead8ff", [-.28, 0, 0], 14);
  s.ball([0, .453, .119], [.058, .041, .076], indigo, [-.29, 0, 0], 14);
  s.ball([0, .47, .194], [.019, .013, .014], black);
  for (const d of sides) {
    s.eye([d * .066, .492, .116], [.039, .028, .013], "amethyst", .028);
    s.curl([[d * .032, .509, .122, .002], [d * .065, .519, .112, .004], [d * .114, .517, .094, .001]], plum, 6);
    s.ball([d * .068, .532, .102], [.035, .004, .006], "#ae79d0", [-.5, .43 * d, -.156 * d], 8);
    s.leaf([d * .024, .327, .085], [.028, .064, .022], "#d8bdf2", [-.25, 0, 2.7 * d]);
    s.leaf([d * .046, .308, .069], [.019, .053, .015], "#c798e9", [-.16, 0, 2.54 * d], 8);
    s.leaf([.133 * d, .44, .017], [.045, .066, .042], indigo, [0, 0, -1.66 * d]);
    s.leaf([.115 * d, .423, .056], [.025, .062, .035], "#9c71c6", [0, .25 * d, -1.45 * d]);
    s.leaf([.114 * d, .427, .068], [.016, .054, .029], "#e5c3f4", [0, .25 * d, -1.37 * d]);
  }
  s.ring([-.07, .507, .151], .053, .005, brass, [-.49, -.21, 0]);
  s.ball([-.131, .517, .134], [.029, .004, .004], brass, [0, -.21, -.2], 6);
  s.ring([-.15, .525, .127], .021, .0039, brass, [-.49, -.21, 0]);
  s.curl([[-.126, .52, .137, .004], [-.134, .515, .083, .004], [-.112, .516, .016, .003]], brass, 6);
  s.curl([[-.02, .565, .073, .001], [-.026, .542, .095, .007], [-.01, .529, .11, .009],
    [.015, .531, .109, .007], [.031, .55, .092, 0]], ["#fff1fe", 3], 6);
  star(s, .042, .335, .112, .013, true);
}

function eyes(s: Sculpt, x: number, y: number, z: number, size: number, tone: "amber" | "azure" | "onyx" | "honey" = "amber"): void {
  for (const d of sides) s.eye([x * d, y, z], [size, size * 1.06, size * .42], tone);
}

function sola(s: Sculpt): void {
  const fawn = "#ff794b", pale = "#ffd296", hoof = "#784244";
  const fire: [string, number] = ["#ffa429", 18];
  s.ball([0, .304, -.037], [.14, .144, .224], [fawn, 11], undefined, 20);
  s.ball([0, .395, .088], [.112, .166, .117], fawn, [.2, 0, 0]);
  s.ball([0, .503, .133], [.175, .163, .148], [fawn, 11], undefined, 24);
  s.ball([0, .468, .243], [.101, .078, .072], "#ffe7c4", [-.32, 0, 0], 16);
  s.ball([0, .501, .3], [.026, .016, .018], black, [-.4, 0, 0], 12);
  eyes(s, .08, .545, .258, .041);
  s.curl([[0, .491, .313, .002], [0, .477, .316, .002]], "#8b4636", 6);
  s.curl([[-.038, .483, .311, .001], [-.021, .475, .315, .003], [0, .477, .316, .003],
    [.021, .475, .315, .003], [.038, .483, .311, .001]], "#692c3f", 6);
  s.limb([0, .336, -.221], 1, () => s.leaf([0, .352, -.264], [.045, .071, .047], pale, [-1.05, 0, 0], 12), "wag");
  for (const d of sides) {
    for (const end of sides) {
      const x = .077 * d, z = end > 0 ? .074 : -.165;
      s.limb([x, .254, z], d * end, () => {
        s.taper([x, .163, z], .046, .021, .223, .9, fawn, [.041 * end, 0, 0], 10);
        s.taper([x, .029, z + .004], .023, .029, .058, 1.19, hoof);
      });
    }
    s.limb([.132 * d, .526, .12], -d, () => {
      s.leaf([.184 * d, .567, .113], [.077, .132, .046], fawn, [-.16, 0, -.94 * d], 14);
      s.leaf([.195 * d, .571, .144], [.054, .102, .027], "#ed7969", [-.21, 0, -.94 * d], 12);
    }, "lean");
    s.curl([[d * .084, .59, .069, .03], [d * .145, .702, .052, .031], [d * .179, .789, .015, .029], [d * .145, .858, -.008, .018]], fire, 9);
    s.curl([[d * .14, .71, .05, .021], [d * .225, .736, .048, .021], [d * .238, .803, .042, .014]], fire, 9);
    s.curl([[d * .143, .734, .047, .021], [d * .085, .764, .067, .019], [d * .074, .816, .077, .01]], fire, 9);
    s.ball([d * .145, .858, -.008], [.019, .019, .019], fire);
    s.ball([d * .238, .803, .042], [.015, .015, .015], fire);
    s.ball([d * .074, .816, .077], [.013, .013, .013], fire);
    star(s, d * .177, .771, .052, .032);
    s.curl([[d * .044, .589, .254, .002], [d * .076, .595, .241, .006], [d * .107, .572, .228, .001]], "#b25936", 6);
    for (let i = 0; i < 5; i++) {
      const a = .44 + .61 * i;
      s.leaf([d * .122 * Math.sin(a), .355 + .009 * i, .088 + .127 * Math.cos(a)],
        [.043, .099, .037], i % 2 ? "#ffb846" : "#ef4932", [.6 - .59 * i, 0, -d * (2.62 - .39 * i)], 9);
    }
    star(s, d * .104, .366, .189, .02);
    s.ball([d * .104, .489, .244], [.021, .008, .008], "#ee7371", [-.35, .48 * d, 0]);
  }
  for (let t = -1; t <= 1; t++) {
    s.leaf([t * .029, .641, .156], [.022, .054, .023], "#ff6841", [-.32, 0, -.52 * t], 9);
  }
  star(s, 0, .608, .246, .022);
  s.leaf([0, .341, .219], [.043, .089, .028], "#ff9762", [-.12, 0, Math.PI]);
}

function pomu(s: Sculpt): void {
  const wool: [string, number] = ["#fff1d7", 12], blush = "#f4ab84";
  s.ball([0, .327, -.042], [.235, .316, .216], wool, undefined, 14);
  for (let row = 0; row < 3; row++) for (let i = 0; i < 9; i++) {
    const a = i * Math.PI * 2 / 9 + row * .33;
    if (Math.cos(a) > .44) continue;
    const puff = .108 + .009 * Math.sin(7 * a);
    s.ball([Math.sin(a) * .151, .184 + row * .15 + .013 * Math.cos(3 * a), Math.cos(a) * .148 - .038],
      [puff, puff + .012, puff], wool, undefined, 12);
  }
  s.ball([0, .438, .087], [.174, .154, .157], "#ffe0c7", undefined, 18);
  for (let i = -2; i <= 2; i++) s.ball([i * .064, .581 - .015 * i * i, .084], [.087, .079, .114], wool, undefined, 12);
  s.ball([0, .572, -.035], [.158, .109, .157], wool, undefined, 12);
  for (const d of sides) s.eye([d * .065, .467, .23], [.032, .027, .012], "honey", .02);
  s.ball([0, .427, .243], [.015, .01, .009], "#ce736e");
  s.curl([[-.027, .413, .24, .001], [0, .41, .242, .004], [.027, .413, .24, .001]], "#925340", 6);
  for (const d of sides) {
    s.limb([d * .075, .132, 0], d, () => s.ball([d * .075, .047, .014], [.058, .047, .068], "#c98556", undefined, 12));
    s.curl([[d * .149, .503, .156, .004], [d * .168, .457, .18, .023],
      [d * .207, .441, .192, .031], [d * .248, .463, .183, .027], [d * .253, .509, .17, .016],
      [d * .226, .55, .161, 0]], ["#ffac24", 4], 11);
    s.leaf([d * .194, .389, .134], [.04, .096, .04], blush, [0, 0, -1.99 * d], 12);
    s.curl([[d * .04, .483, .234, .002], [d * .066, .491, .226, .004], [d * .103, .481, .209, .001]], "#7a433e", 6);
    s.ball([d * .067, .224, .22], [.028, .029, .034], "#dc9554", undefined, 9);
    star(s, d * .112, .645, -.065, .022, true);
    star(s, d * .139, .278, -.237, .025, true);
    s.ball([d * .093, .43, .214], [.025, .011, .009], "#ffb6a0", [-.36, .47 * d, 0], 10);
    s.ball([d * .112, .235, .167], [.054, .105, .066], wool, [-.45, 0, -.7 * d], 10);
    s.leaf([d * .038, .254, .226], [.023, .068, .028], ["#ffc348", 18], [-.18, 0, -.68 * d]);
  }
  s.limb([0, .204, .234], 1, () => {
    s.leaf([0, .235, .235], [.036, .086, .038], ["#ffb421", 18], [-.27, 0, -.17]);
    star(s, 0, .207, .269, .022);
  }, "lean");
}

function hammer(s: Sculpt, x: number, y: number, z: number): void {
  s.taper([x - .023, y - .071, z], .012, .015, .222, 1, "#7f4d39", [0, 0, -.38], 7);
  s.taper([x + .01, y + .014, z], .044, .042, .124, 1, "#70464a", [0, 0, 1.19], 6);
  s.taper([x + .061, y - .006, z], .045, .045, .014, 1, brass, [0, 0, 1.19], 6);
  s.taper([x - .047, y + .036, z], .045, .045, .016, 1, ["#817176", 13], [0, 0, 1.19], 6);
  star(s, x + .018, y + .015, z + .043, .018, true);
}

function tors(s: Sculpt): void {
  const hide: [string, number] = ["#9ca8bb", 17], plate = "#d4a36d", rim = "#94613d";
  s.ball([0, .334, -.052], [.28, .281, .134], rim, undefined, 16);
  s.ball([0, .335, -.122], [.288, .31, .209], ["#158d88", 9], undefined, 26);
  s.ring([0, .335, -.209], .272, .012, brass);
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6;
    s.ball([.248 * Math.sin(a), .335 + .267 * Math.cos(a), -.229], [.016, .016, .016], brass, undefined, 6);
  }
  s.ball([0, .303, .029], [.185, .211, .152], hide, undefined, 14);
  for (let i = 0; i < 3; i++) s.ball([0, .237 + .064 * i, .126], [.152 - .013 * Math.abs(i - 1), .068, .066], plate, undefined, 12);
  s.ball([0, .49, .119], [.189, .152, .173], hide, undefined, 22);
  s.ball([0, .469, .216], [.134, .071, .097], "#c9bab0", [-.19, 0, 0], 16);
  for (const d of sides) s.eye([.083 * d, .541, .267], [.041, .034, .015], "bronze", .012);
  for (const d of sides) {
    s.limb([d * .105, .18, 0], d, () => {
      s.ball([.111 * d, .11, .022], [.077, .108, .082], hide);
      s.ball([.112 * d, .047, .055], [.08, .047, .093], hide, undefined, 12);
      for (let j = -1; j <= 1; j++) s.ball([.112 * d + j * .033, .026, .132 - .007 * j * j], [.019, .019, .026], "#d7cbaf", undefined, 8);
    });
    s.ball([.173 * d, .301, .083], [.061, .163, .07], hide, [-.32, 0, .19 * d], 16);
    s.ball([.157 * d, .218, .151], [.059, .066, .059], hide, [-.37, 0, .19 * d], 12);
    s.ball([d * .082, .586, .237], [.051, .009, .018], hide, [-.49, .32 * d, -.086 * d], 12);
    s.ball([d * .037, .51, .302], [.01, .006, .007], "#5f4844", undefined, 6);
    s.ball([.086 * d, .633, .124], [.046, .056, .048], ["#958988", 13], [-.46, 0, -d * .215], 10);
    s.ring([d * .278, .337, -.123], .074, .017, brass, [0, d * 1.57, 0]);
    s.taper([d * .293, .337, -.123], .04, .04, .03, 1, brass, [0, 0, 1.57], 8);
    s.limb([.25 * d, .252, -.118], 1, () => {
      s.ring([d * .255, .148, -.114], .025, .006, brass);
      s.taper([.252 * d, .213, -.117], .012, .039, .075, 1, brass, [0, 0, -d * .21], 8);
      s.ball([.255 * d, .17, -.118], [.013, .014, .013], brass);
    }, "lean");
  }
  s.curl([[-.051, .47, .307, .001], [0, .47, .314, .004], [.051, .47, .307, .001]], "#614443", 6);
  hammer(s, -.111, .293, .208);
  for (let finger = -1; finger <= 1; finger++) {
    s.ball([-.151 + finger * .007, .21 + finger * .019, .207], [.024, .011, .018], hide, [0, 0, -.28], 6);
  }
}

function feet(s: Sculpt, x: number, width: number, tone: string): void {
  for (const d of sides) s.limb([d * x, .118, 0], d, () => {
    s.ball([x * d, .084, 0], [width * .79, .066, width * .83], tone, undefined, 10);
    s.ball([x * d, .029, .017], [width, .029, width * 1.16], tone, undefined, 12);
  });
}

function wisp(s: Sculpt): void {
  const blue = "#9389ef", light = "#c3d4ff";
  s.ball([0, .318, -.025], [.203, .231, .18], ["#726fcf", 2], undefined, 26);
  s.ball([0, .399, .041], [.19, .166, .145], blue, undefined, 26);
  s.ball([0, .22, .098], [.128, .116, .08], light, undefined, 16);
  s.ring([0, .226, .162], .089, .009, brass, [-.21, 0, 0]);
  s.ball([0, .222, .158], [.086, .09, .041], ["#c6602c", 4], [-.29, 0, 0], 14);
  s.taper([0, .227, .206], .035, .041, .085, .72, ["#ffdb73", 3], undefined, 8);
  s.taper([0, .278, .206], .009, .052, .03, .76, brass, undefined, 8);
  s.taper([0, .179, .206], .049, .038, .015, .76, brass, undefined, 8);
  star(s, 0, .225, .236, .026);
  for (const d of sides) {
    for (let i = 0; i < 3; i++) {
      s.leaf([d * (.115 + i * .017), .535 - .022 * i, .062], [.028, .089 - .012 * i, .034],
        [i === 1 ? "#b6bcff" : "#868ade", 2], [-.23, 0, -d * (.73 + .18 * i)]);
    }
    s.taper([.033 * d, .227, .22], .004, .005, .089, 1, brass, undefined, 6);
    s.ball([d * .077, .422, .148], [.087, .092, .055], light, [-.4, .27 * d, 0], 20);
    s.ball([d * .08, .431, .184], [.058, .061, .031], "#ffefd8", [-.4, .27 * d, 0], 18);
    s.limb([.16 * d, .34, .025], d, () => {
      for (let i = 0; i < 3; i++) s.leaf([d * (.211 - i * .012), .301 - i * .036, .021], [.041, .102 - i * .014, .045], i === 1 ? "#87abeb" : "#7972d4", [0, 0, -d * (.69 + i * .27)]);
    }, "lean");
    s.ball([d * .07, .121, .069], [.039, .027, .039], "#e0ac5e");
  }
  eyes(s, .071, .438, .214, .041, "azure");
  s.taper([0, .375, .191], .024, 0, .05, 1, brass, [-.52, 0, 0], 6);
  s.taper([0, .077, 0], .034, .061, .071, 1, ["#847ad4", 1]);
  s.ball([0, .025, 0], [.021, .02, .021], brass);
  s.ring([0, .051, 0], .063, .009, brass, [1.57, 0, 0]);
  star(s, 0, .524, .14, .018, true);
}

function garland(s: Sculpt): void {
  const green = "#96a144", pea = "#c0c862", peach = "#eda574";
  feet(s, .066, .039, "#c68956");
  s.ball([0, .222, 0], [.119, .163, .102], green, undefined, 18);
  s.ball([0, .208, .061], [.081, .123, .052], pea, undefined, 14);
  s.ball([0, .415, .031], [.163, .153, .143], green, undefined, 24);
  for (const d of sides) {
    s.ball([.167 * d, .487, .005], [.111, .124, .059], green, [0, .48 * d, -.47 * d], 20);
    s.ball([.177 * d, .497, .047], [.096, .11, .032], [peach, 14], [0, .48 * d, -.47 * d], 18);
    s.leaf([.174 * d, .498, -.048], [.069, .107, .022], "#7c973a", [0, .51 * d, -.47 * d]);
    s.ball([.038 * d, .391, .144], [.063, .046, .043], pea, undefined, 14);
    for (let i = 0; i < 2; i++) {
      s.curl([[.057 * d, .397, .176, .0025], [.11 * d, .397 - .013 * i, .161, .002], [.154 * d, .411 - .03 * i, .144, .0005]], "#ffdda5", 5);
    }
    s.leaf([.032 * d, .578, .018], [.023, .055, .018], "#c3d767", [0, 0, -.94 * d]);
    s.ball([.067 * d, .446, .153], [.041, .043, .019], "#fff0c1", [-.31, .28 * d, 0], 14);
    s.ball([.126 * d, .242, .011], [.028, .091, .029], green, [-.25, 0, d * .19], 12);
    s.ball([.14 * d, .164, .034], [.025, .03, .025], peach, undefined, 10);
    s.taper([d * .059, .25, -.117], .012, .012, .346, 1, "#9c5730", [.16, 0, 0], 7);
    s.curl([[.102 * d, .322, 0, .004], [.098 * d, .302, .074, .004], [0, .261, .119, .004]], brass, 5);
    star(s, d * .077, .283, .109, .018, true);
    star(s, d * .113, .314, .041, .018, true);
  }
  for (let i = 0; i < 5; i++) s.taper([0, .104 + i * .064, -.14 + i * .01], .008, .008, .127, 1, "#ba7444", [0, 0, 1.57], 6);
  s.leaf([-.013, .575, .026], [.037, .066, .021], "#c1d459", [.14, 0, .51]);
  s.limb([0, .14, -.078], 1, () => s.curl([[0, .14, -.085, .014], [.039, .069, -.155, .012], [.127, .057, -.215, .01], [.173, .134, -.227, .006], [.152, .209, -.195, .001]], peach, 10), "wag");
  eyes(s, .065, .446, .17, .034, "honey");
  s.ball([0, .403, .187], [.023, .017, .014], "#ea8385");
  s.curl([[-.019, .385, .183, .001], [0, .38, .183, .003], [.019, .385, .183, .001]], "#6a3626", 6);
  star(s, 0, .257, .123, .019, true);
}

function hearth(s: Sculpt): void {
  const plumage = "#ff9b91", pale = "#ffd1a5", orange = "#e88232";
  feet(s, .052, .041, orange);
  s.ball([0, .199, -.014], [.16, .158, .151], plumage, undefined, 22);
  s.ball([0, .408, .034], [.181, .175, .169], embroidered("#ff8e89", .436), undefined, 26);
  s.ball([0, .416, .109], [.148, .134, .114], pale, undefined, 18);
  for (const d of sides) {
    for (let i = 0; i < 3; i++) {
      s.leaf([d * (.171 - .007 * i), .236 - .021 * i, -.018 * i], [.036, .101 - .009 * i, .04],
        i === 1 ? "#e76b7a" : "#fc8b88", [0, 0, -d * (1.59 + .28 * i)]);
      s.ball([d * (.131 + .016 * i), .467 - .057 * i, .097], [.047, .06, .053], plumage, undefined, 12);
    }
    star(s, d * .151, .452, .152, .017, true);
    s.ball([d * .072, .502, .192], [.026, .004, .007], "#ba7165", [-.35, .32 * d, -.13 * d]);
    s.ball([.111 * d, .407, .178], [.028, .012, .01], "#ff9c83", [-.32, .52 * d, 0]);
    s.ball([.105 * d, .259, .161], [.068, .046, .042], plumage, [-.54, .27 * d, 0], 14);
    s.leaf([d * .038, .578, .025], [.03, .061, .036], orange, [-.53, 0, -.38 * d]);
  }
  s.limb([0, .55, .045], 1, () => {
    s.curl([[0, .548, .045, .026], [0, .607, .042, .046], [-.012, .649, .034, .028], [.019, .693, .017, 0]], ["#ff962b", 4]);
    s.leaf([0, .604, .079], [.022, .049, .02], ["#fff090", 3]);
  }, "lean");
  star(s, 0, .559, .136, .022, true);
  eyes(s, .068, .45, .208, .032, "honey");
  s.ball([0, .411, .227], [.024, .012, .021], "#b2422a", [-.37, 0, 0], 12);
  s.ball([0, .403, .226], [.022, .009, .016], "#ec8b37", [-.37, 0, 0], 10);
  s.taper([0, .423, .234], 0, .035, .053, .55, orange, [1.36, 0, 0], 16);
  s.ball([0, .223, -.161], [.068, .078, .064], pale, undefined, 16);
  s.taper([0, .268, .19], .102, .072, .042, .78, "#c3792f", undefined, 22);
  s.ball([0, .291, .194], [.094, .024, .071], ["#f9bc58", 1], undefined, 14);
  for (let i = -1; i <= 1; i++) {
    s.ball([i * .048, .308, .223], [.023, .027, .024], ["#ff809e", 1], undefined, 12);
    star(s, i * .048, .322, .246, .014);
  }
}

function archive(s: Sculpt): void {
  const fur = "#43487f", cape: [string, number] = ["#39326b", 2];
  feet(s, .066, .052, "#42416a");
  s.ball([0, .238, 0], [.139, .181, .115], fur, undefined, 12);
  s.taper([0, .236, -.032], .113, .237, .222, .66, cape, [.32, 0, 0], 18);
  s.taper([0, .13, -.067], .234, .238, .008, .66, brass, [.32, 0, 0], 18);
  s.limb([0, .157, -.069], 1, () => {
    s.ball([0, .219, -.209], [.154, .144, .152], ["#35447e", 2], undefined, 24);
    s.ball([0, .233, -.237], [.139, .135, .149], ["#534282", 2], undefined, 20);
  }, "wag");
  s.ball([0, .46, .012], [.183, .158, .154], [fur, 2], undefined, 26);
  s.ball([0, .426, .116], [.105, .063, .063], "#d3d5ff", undefined, 16);
  for (const d of sides) {
    s.ball([d * .081, .477, .136], [.049, .051, .026], "#b2add9", [-.32, .44 * d, 0], 16);
    s.taper([d * .056, .63, -.017], .009, .019, .14, .94, "#887045", [-.29, 0, -d * .18], 7);
    s.curl([[d * .051, .597, -.005, .017], [d * .076, .665, -.018, .013], [d * .111, .68, -.022, .011], [d * .146, .712, -.035, .002]], "#ad6d53", 7);
    s.ball([d * .136, .55, .003], [.067, .078, .053], fur, undefined, 19);
    s.ball([d * .137, .566, .036], [.05, .056, .038], "#e4978b", undefined, 12);
    s.ball([d * .109, .26, .086], [.05, .095, .054], fur, [-.68, 0, -.58 * d], 12);
    s.ball([d * .071, .242, .161], [.044, .041, .051], fur, undefined, 12);
    star(s, d * .174, .205, .084, .015, true);
    s.leaf([d * .164, .228, .014], [.044, .148, .054], cape, [-.16, 0, -d * 2.55], 12);
  }
  eyes(s, .078, .483, .163, .037, "honey");
  s.ball([0, .449, .18], [.022, .014, .015], "#b35c65", undefined, 12);
  s.curl([[-.021, .428, .178, .001], [0, .426, .181, .003], [.021, .428, .178, .001]], "#493051", 6);
  s.taper([0, .287, .157], .009, .078, .098, .73, ["#e3ccff", 1], [0, 0, -.11], 6);
  s.taper([0, .206, .157], .078, .045, .066, .73, ["#ab84ef", 1], [0, 0, -.11], 6);
  star(s, 0, .262, .216, .031);
}

function anvil(s: Sculpt): void {
  const ochre = "#c48660", stone: [string, number] = ["#494050", 26];
  feet(s, .083, .064, ochre);
  s.ball([0, .249, -.024], [.162, .211, .167], ochre, undefined, 14);
  s.ball([0, .251, .09], [.134, .153, .083], "#e4b587");
  s.ball([0, .436, .038], [.155, .149, .159], ochre, undefined, 14);
  s.ball([0, .426, .151], [.096, .063, .099], "#e3ab79", undefined, 10);
  s.ball([0, .442, .238], [.029, .022, .026], "#51333b");
  for (const d of sides) s.eye([.068 * d, .483, .177], [.033, .033, .014], "amber", .036);
  s.ball([0, .345, -.075], [.193, .243, .164], stone, undefined, 14);
  s.ball([0, .502, -.034], [.163, .113, .146], stone, undefined, 12);
  s.leaf([0, .146, -.216], [.092, .165, .084], stone, [-2.23, 0, 0]);
  // Layer the stone armour down the back and over the brow. Offset rows leave warm seams between the scales.
  for (let row = 0; row < 4; row++) for (let i = -3; i <= 3; i++) {
    const a = i * .47 + (row % 2) * .17, size = 1 - .095 * Math.abs(row - 1.5);
    s.leaf([.185 * Math.sin(a) * size, .204 + row * .098, -.073 - .164 * Math.cos(a) * size],
      [.067 * size, .098, .039], [row % 2 === 0 ? "#726678" : "#62596c", 26],
      [-.22 - .14 * (row - 2), -a, Math.PI], 8);
  }
  for (let row = 0; row < 5; row++) {
    const arc = -1 + .431 * row, width = row === 4 ? 2 : 3;
    for (let i = -width; i <= width; i++) {
      const a = .392 * i + (row % 2) * .144;
      s.ball([.157 * Math.sin(a), .448 + .164 * Math.cos(a) * Math.cos(arc), .017 + .17 * Math.cos(a) * Math.sin(arc)],
        [.057, .037, .065], [i % 2 ? "#665a69" : "#71626c", 26], [arc, .13 * i, -a], 7);
    }
  }
  s.leaf([0, .547, .154], [.037, .063, .03], ["#665a69", 26], [-.56, 0, Math.PI], 9);
  for (const d of sides) {
    s.ball([.147 * d, .572, .071], [.054, .058, .048], ["#564653", 13], undefined, 12);
    star(s, .151 * d, .597, .112, .026);
    for (let i = 0; i < 3; i++) {
      s.ball([d * (.107 + .021 * i), .217 + .016 * i + .049 * d, .188], [.015, .022, .018], "#855038");
    }
    s.ball([.123 * d, .246 + .025 * d, .12], [.053, .111, .061], ochre, [-.54, 0, -d * .34], 12);
    s.ball([.075 * d, .517, .166], [.026, .004, .007], "#945a48", [-.36, .31 * d, -.22 * d]);
    s.taper([0, .222 + d * .011, .19], .011, .014, .326, 1, "#643d37", [0, 0, 1.98 + d * .109], 8);
  }
  s.curl([[-.024, .425, .247, .001], [0, .416, .249, .003], [.024, .425, .247, .001]], "#6f3231", 6);
  s.ball([0, .222, .204], [.015, .015, .012], brass);
}

function shore(s: Sculpt): void {
  const moss = "#68977a", mint = "#a1dfbc";
  feet(s, .097, .057, moss);
  s.ball([0, .222, 0], [.153, .184, .139], embroidered(moss, .212), undefined, 22);
  s.ball([0, .224, .094], [.109, .131, .064], [mint, 1], undefined, 20);
  s.ball([0, .415, 0], [.183, .107, .157], moss, undefined, 23);
  s.ball([0, .38, .057], [.157, .063, .119], "#bed39c", undefined, 18);
  for (const d of sides) {
    s.ball([d * .094, .478, .076], [.074, .074, .072], moss, undefined, 16);
    s.ball([d * .094, .487, .126], [.054, .056, .034], ["#dda952", 1], [-.37, .18 * d, 0], 16);
    s.eye([d * .094, .496, .155], [.043, .042, .026], "onyx");
    s.ball([d * .138, .24, .071], [.036, .105, .042], moss, [-.53, 0, d * .13], 12);
    for (let i = -1; i <= 1; i++) {
      s.ball([d * .092 + i * .028, .019, .065 - i * i * .012], [.018, .016, .027], mint);
    }
  }
  s.ball([0, .515, -.014], [.124, .057, .116], moss, undefined, 14);
  s.lilyPad();
  s.ball([0, .606, -.032], [.037, .018, .031], "#88a868");
  s.ball([-.097, .628, .056], [.023, .022, .022], ["#bcf7ed", 1], undefined, 16);
  star(s, 0, .466, .141, .014, true);
  s.curl([[-.108, .4, .144, .002], [0, .407, .161, .004], [.108, .4, .144, .002]], "#424630", 6);
  s.taper([-.151, .208, .133], .012, .016, .23, 1, "#947145", [0, 0, .42], 7);
  s.taper([-.202, .227, .129], .004, .004, .145, 1, brass, undefined, 6);
  s.leaf([-.202, .126, .129], [.039, .069, .039], ["#91e3f3", 1], undefined, 16);
  star(s, -.21, .117, .17, .012);
  s.curl([[.162, .283, .025, .008], [.112, .275, .114, .008], [0, .251, .163, .008], [-.097, .214, .134, .008], [-.152, .17, .079, .008]], "#e9d8ac", 6);
}

function drifter(s: Sculpt): void {
  const copper = "#994963", melon = "#d77a86", plum = "#70306a";
  feet(s, .062, .048, copper);
  s.ball([0, .232, .061], [.096, .158, .095], copper, undefined, 13);
  s.ball([0, .211, .114], [.076, .116, .06], melon, undefined, 12);
  s.ball([0, .409, .114], [.134, .126, .119], melon, undefined, 20);
  s.ball([0, .342, -.111], [.259, .249, .228], [plum, 2], undefined, 24);
  for (const d of sides) {
    s.ball([.111 * d, .227, .083], [.031, .108, .034], copper, [.1, 0, .26 * d], 10);
    s.taper([.09 * d, .534, .087], .023, .032, .158, 1, melon, [-.16, 0, -d * .18], 8);
    s.ball([.105 * d, .607, .084], [.042, .045, .043], melon, undefined, 12);
    s.ball([.106 * d, .614, .112], [.03, .032, .019], "#f7d7bc");
    s.eye([.105 * d, .619, .13], [.023, .024, .01], "onyx");
    s.ball([d * .055, .431, .214], [.041, .036, .017], "#ffcede", [-.48, .29 * d, 0], 12);
    s.curl([[.11 * d, .335, .121, .007], [.076 * d, .31, .174, .006], [0, .288, .184, .006]], brass, 6);
    s.ball([d * .041, .301, .184], [.011, .011, .011], ["#a7c2f6", 1]);
    s.ball([d * .083, .391, .201], [.022, .012, .008], "#eb8065", [-.19, .28 * d, 0]);
    const coil: [number, number, number, number][] = [];
    for (let i = 0; i <= 16; i++) {
      const a = i * .67, radius = .012 + i * .011;
      coil.push([d * Math.sqrt(1 - (radius / .249) ** 2) * .252, .342 + Math.sin(a) * radius, -.111 + Math.cos(a) * radius, .018 + i * .0006]);
    }
    s.curl(coil, "#aa5577", 7);
    s.taper([.177 * d, .503, .004], .038, .038, .146, 1, "#fce3b2", [.4, 0, -d * .49], 10);
    s.taper([.177 * d, .502, .006], .041, .041, .022, 1, "#904a45", [.4, 0, -d * .49], 10);
    s.limb([.177 * d, .51, .04], 1, () => {
      s.curl([[.177 * d, .51, .04, .01], [.207 * d, .45, .053, .01], [.245 * d, .354, .038, .007], [.245 * d, .257, .038, .004]], brass, 6);
      s.taper([.245 * d, .219, .038], .027, .034, .065, 1, ["#ffca56", 4], undefined, 6);
      s.taper([.245 * d, .258, .038], .014, .038, .025, 1, brass, undefined, 6);
      star(s, .245 * d, .218, .066, .016);
    }, "lean");
  }
  eyes(s, .056, .436, .228, .031, "honey");
  s.curl([[-.02, .405, .231, .001], [0, .409, .233, .004], [.02, .405, .231, .001]], "#82314a", 6);
  s.ring([0, .345, -.327], .089, .015, "#aa5577", undefined, 5.08);
  star(s, 0, .279, .184, .026, true);
  star(s, -.06, .356, -.338, .014, true);
  star(s, .052, .301, -.335, .019, true);
}

function sprout(s: Sculpt): void {
  const sage = "#90aa89", pale = "#e2dbb0";
  feet(s, .089, .04, "#c77c70");
  s.ball([0, .268, -.017], [.223, .211, .21], embroidered(sage, .345), undefined, 32);
  s.ball([0, .268, .109], [.176, .12, .117], pale, undefined, 24);
  s.ball([0, .165, .082], [.106, .11, .108], pale, undefined, 18);
  for (const d of sides) {
    s.ball([.171 * d, .415, .03], [.068, .074, .051], sage, undefined, 20);
    s.ball([.176 * d, .43, .056], [.051, .056, .036], "#ef9586", undefined, 18);
    s.ball([.083 * d, .373, .162], [.022, .005, .007], "#645048", [-.32, .32 * d, -.34 * d]);
    s.ball([.067 * d, .282, .184], [.066, .048, .037], "#ffedcb", [-.35, .31 * d, 0], 14);
    s.ball([.101 * d, .179, .15], [.066, .045, .052], sage, [-.21, .28 * d, .55 * d], 12);
    s.ball([.045 * d, .2, .2], [.022, .023, .02], "#ed9b91", undefined, 10);
    s.ball([.106 * d, .289, .2], [.029, .013, .009], "#f4ad99", [-.19, .28 * d, 0]);
  }
  s.ball([0, .222, -.211], [.051, .057, .051], sage, undefined, 14);
  s.limb([0, .468, -.031], 1, () => {
    s.taper([0, .502, -.031], .009, .013, .115, 1, "#658661", undefined, 7);
    for (const d of sides) s.leaf([.043 * d, .573, -.031], [.034, .085, .048], "#86b171", [-.25, 0, -d * .97], 14);
  }, "lean");
  for (const d of sides) s.eye([d * .077, .331, .204], [.032, .024, .012], "honey", -.032);
  s.ball([0, .294, .226], [.017, .013, .013], "#cb7376", undefined, 10);
  for (const d of sides) s.curl([[0, .287, .228, .002], [.007 * d, .272, .228, .003], [.02 * d, .274, .225, .001]], "#8f584a", 6);
}

function drop(s: Sculpt): void {
  const water: [string, number] = ["#aeddf6", 1];
  s.ball([0, .387, 0], [.215, .202, .203], ["#9fcbed", 16], undefined, 32);
  s.ball([0, .227, 0], [.139, .112, .118], ["#81b0da", 1], undefined, 18);
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    s.limb([0, .25, 0], i % 2 ? .48 : -.48, () => {
      const r = i % 2 ? .14 : .102, h = i % 2 ? .161 : .135;
      s.leaf([r * Math.sin(a), h, r * Math.cos(a)], [.038, .1, .038], i % 2 ? water : ["#8ebbe1", 1],
        [-.52 * Math.cos(a), 0, .52 * Math.sin(a)], 14);
      s.ball([(r + .055) * Math.sin(a), h - .114, (r + .055) * Math.cos(a)], [.019, .019, .019], water, undefined, 10);
    });
  }
  for (const d of sides) {
    for (let i = -1; i <= 1; i++) s.ball([(.13 + i * .031) * d, .573 - Math.abs(i) * .021, 0], [.027, .054, .032], water, [-.2, 0, -d * (.38 + i * .4)], 12);
    s.ball([.098 * d, .375, .175], [.024, .013, .009], "#f0a7b6", [-.13, .36 * d, 0]);
    s.leaf([.143 * d, .22, .064], [.04, .087, .042], water, [0, 0, -d * 2.44], 14);
  }
  eyes(s, .067, .426, .19, .026, "azure");
  s.curl([[-.018, .395, .202, .002], [0, .391, .203, .004], [.018, .395, .202, .002]], "#893450", 6);
  star(s, .111, .49, .14, .023, true);
  star(s, .138, .452, .143, .012, true);
  star(s, .022, .235, .117, .014, true);
}

export function sculptActor(key: string, sit = false): Sculpt {
  const body = new Sculpt();
  if (key === "player") player(body);
  else if (key === "demi") demi(body, sit);
  else if (key === "char-c") selen(body);
  else if (key === "char-a") sola(body);
  else if (key === "char-b") pomu(body);
  else if (key === "char-d") tors(body);
  else if (key === "resident-postman") wisp(body);
  else if (key === "resident-stage") garland(body);
  else if (key === "resident-tasting") hearth(body);
  else if (key === "resident-books") archive(body);
  else if (key === "resident-workshop") anvil(body);
  else if (key === "resident-fisher") shore(body);
  else if (key === "resident-merchant") drifter(body);
  else if (key === "resident-villager-a") sprout(body);
  else if (key === "resident-villager-b") drop(body);
  else throw new Error("Unknown actor "  + key);
  return body;
}
