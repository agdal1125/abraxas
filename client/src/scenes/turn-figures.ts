import { Sculpt, Surface } from "./turn-rig";
import { demi, sola } from "./turn-quadrupeds";
import { tors } from "./turn-tors";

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
    gold.join(rays, [vertex(gold, d * .919, .533, -.004)]);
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

function selen(s: Sculpt): void {
  const velvet: [string, number] = ["#3e296e", 10.125], indigo: [string, number] = ["#442679", 10.25];
  const plum = "#251839";
  s.loft([
    [.119, 0, 0], [.14, .051, .047, -.008], [.177, .077, .068, -.009],
    [.213, .071, .066, -.003], [.245, .064, .058, .006], [.281, .071, .07, .011],
    [.319, .082, .076, .011], [.354, .079, .073, .012], [.371, .061, .053, .01],
    [.397, .048, .049, .008], [.428, .047, .049, .013], [.452, .06, .063, .025], [.47, 0, 0, .029],
  ], velvet, 24);

  s.limb([0, .18, -.053], 1, () => {
    // Flatten each cross section on the inside of the bend. The narrow tip folds back.
    const plume = new Surface();
    const knots = [
      [0, .19, .007, 0, 0], [0, .187, -.026, .033, .04],
      [.01, .173, -.062, .036, .04], [.018, .15, -.096, .031, .032],
      [.02, .124, -.124, .043, .044], [.03, .104, -.161, .054, .054],
      [.044, .092, -.197, .064, .071], [.059, .09, -.23, .076, .078],
      [.074, .098, -.261, .09, .084], [.082, .121, -.297, .101, .092],
      [.089, .147, -.316, .107, .098], [.092, .182, -.327, .111, .098],
      [.09, .218, -.329, .106, .096], [.084, .254, -.324, .098, .089],
      [.077, .286, -.31, .082, .078], [.07, .316, -.297, .068, .066],
      [.06, .342, -.278, .054, .051], [.055, .366, -.266, .039, .038],
      [.055, .386, -.263, .027, .024], [.062, .403, -.271, .016, .016],
      [.067, .411, -.289, .011, .009], [.076, .411, -.32, 0, 0],
    ] as const;
    let lower: number[] = [];
    for (const [i, [x, y, z, width, depth]] of knots.entries()) {
      const first = knots[i - 1] ?? knots[0], last = knots[i + 1] ?? knots[knots.length - 1]!;
      const dy = last[1] - first[1], dz = last[2] - first[2], step = Math.hypot(dy, dz);
      const ring = Array.from({ length: width ? 28 : 1 }, (_, j) => {
        const a = j * Math.PI / 14;
        const m = 1 + .07 * Math.sin(6 * a - i * .4) * Math.sin(Math.PI * i / (knots.length - 1));
        const edge = depth * Math.cos(a) * m / step;
        return plume.point(x + width * m * Math.sin(a), y - edge * dz, z + edge * dy);
      });
      if (i) plume.join(lower, ring);
      lower = ring;
    }
    plume.relax(.04, 1);
    s.skin(plume, ["#251048", 10]);
  }, "wag");
  for (const d of sides) {
    s.limb([.044 * d, .19, .004], d, () => {
      s.loft([
        [0, 0, 0, .017, .063], [0, .026, .04, .014, .063], [.008, .03, .042, .012, .063],
        [.024, .026, .035, .007, .062], [.039, .018, .023, -.006, .058],
        [.074, .014, .017, -.017, .054], [.086, .019, .023, -.014, .053],
        [.116, .023, .029, .004, .051], [.139, .031, .038, .009, .049],
        [.168, .037, .045, .003, .044], [.198, .034, .043, -.002, .041],
        [.219, .022, .025, -.001, .035], [.227, 0, 0, -.006, .03],
      ], velvet, 16, undefined, d);
    });

    s.limb([.072 * d, .329, .01], -.54 * d, () => {
      s.loft([
        [.138, 0, 0, .064, .108], [.147, .018, .022, .062, .111],
        [.168, .022, .024, .056, .113], [.191, .015, .018, .042, .11],
        [.225, .022, .023, .016, .106], [.253, .022, .021, -.004, .104],
        [.269, .02, .025, -.007, .102], [.303, .022, .027, -.002, .092],
        [.332, .028, .034, .004, .081], [.35, .024, .023, .006, .07],
        [.361, 0, 0, .008, .062],
      ], velvet, 14, undefined, d);
      if (d < 0) {
        s.loft([
          [.076, 0, 0], [.076, .034, .01], [.084, .039, .014],
          [.15, .039, .014], [.161, .032, .01], [.161, 0, 0],
        ], ["#412d57", 1], 8, p => { p.set(p.x - .123 + .13 * (p.y - .1), p.y - .13 * p.x, p.z + .078 + .112 * p.x); });
        s.star([-.123, .116, .093], .019, true);
        s.curl([[-.115, .176, .066, .009], [-.099, .159, .085, .01],
          [-.106, .146, .093, .009], [-.121, .142, .089, 0]], plum, 7);
      } else {
        s.curl([[.102, .182, .058, .009], [.097, .173, .074, .009], [.103, .157, .076, 0]], plum, 6);
        for (let i = -1; i <= 1; i++) {
          s.loft([[.135, 0, 0], [.14, .006, .009], [.158, .008, .01], [.177, 0, 0]], plum, 6, p => {
            p.x += .114 + i * .012;
            p.z += .068 - .004 * i * i;
            p.y += .004 * i * i;
          });
        }
      }
    });
    // Long bat-like ears with a pleated, concave inner edge.
    s.limb([d * .09, .542, -.014], -d, () => {
      s.loft([
        [.489, 0, 0, -.01, .075], [.522, .042, .031, -.006, .091],
        [.565, .062, .035, -.004, .104], [.603, .056, .031, -.006, .112],
        [.646, .044, .024, -.008, .125], [.704, .028, .016, -.016, .145],
        [.746, .012, .009, -.023, .159], [.766, 0, 0, -.027, .163],
      ], ["#372665", 10.375], 22, (p, row, u, v) => {
        const fold = Math.sin(Math.PI * row / 7);
        p.z += (.024 * u * u - .023 * Math.max(v, 0) - .0065 * u) * fold;
        p.y += u * .012 * fold;
      }, d);
    }, "lean");
  }
  // The cheek ruff, brow and bridge share a single skin.
  const flare = [0, 0, .008, .024, .036, .019, .042, .013, .009];
  const ridge = [0, .006, .026, .044, .061, .066, .053, .021, .008];
  s.loft([
    [.401, 0, 0, .079], [.408, .05, .061, .07], [.416, .079, .081, .057],
    [.428, .107, .093, .047], [.44, .122, .103, .037], [.455, .133, .111, .029],
    [.469, .135, .116, .023], [.482, .133, .115, .019], [.5, .131, .114, .015],
    [.524, .127, .107, .012], [.548, .118, .102, .008], [.574, .103, .094, .008],
    [.592, .079, .08, .005], [.606, .048, .053, .004], [.612, 0, 0, .004],
  ], indigo, 36, (p, row, u, v) => {
    const whisker = (flare[row] ?? 0) * u ** 10;
    p.x += u * whisker;
    p.y += whisker * .49;
    if (v < 0) return;
    const chin = Math.max(0, 1 - Math.abs(row - 4) / 5);
    p.z += (ridge[row] ?? 0) * v ** 9;
    p.z -= .013 * Math.exp(-((Math.abs(u) - .5) ** 2) * 29 - ((p.y - .516) ** 2) * 1610);
    p.y += .024 * v ** 5 * chin;
  });
  s.loft([
    [.457, 0, 0, .201], [.465, .013, .011, .202], [.476, .021, .012, .201],
    [.481, .018, .009, .2], [.483, 0, 0, .195],
  ], black, 12);

  for (const d of sides) {
    s.eye([d * .068, .519, .108], [.041, .026, .013], "amethyst", -.065);
    s.curl([[.027 * d, .522, .119, 0], [.059 * d, .544, .105, .004], [.09 * d, .541, .087, .006],
      [.122 * d, .535, .057, 0]], "#180e2b", 6);
    s.curl([[.04 * d, .563, .098, 0], [.068 * d, .568, .086, .004], [.104 * d, .554, .048, 0]], "#b280df", 6);
  }
  // A hinged monocle with a second, smaller orbit beyond the cheek.
  s.ring([-.069, .533, .139], .053, .0041, brass, [-.42, -.291, 0]);
  s.ring([-.148, .537, .115], .021, .0034, brass, [-.42, -.291, 0]);
  s.star([-.148, .537, .115], .02, true);
  s.curl([[-.119, .531, .124, .004], [-.129, .536, .118, .005],
    [-.134, .538, .059, .004], [-.111, .524, .003, .004]], brass, 6);
}

function eyes(s: Sculpt, x: number, y: number, z: number, size: number, tone: "amber" | "azure" | "onyx" | "honey" = "amber"): void {
  for (const d of sides) s.eye([x * d, y, z], [size, size * 1.06, size * .42], tone);
}

function pomu(s: Sculpt): void {
  const wool: [string, number] = ["#ffedd2", 12], honey: [string, number] = ["#ffb328", 12.25];
  // A single fleece from the hem to the crown. Offsetting the curls keeps the back seamless.
  s.loft([
    [.018, 0, 0], [.024, .115, .106, -.012], [.054, .172, .146, -.016],
    [.086, .207, .164, -.02], [.109, .218, .174, -.022], [.135, .225, .184, -.024], [.162, .226, .189, -.026],
    [.194, .204, .181, -.031], [.226, .219, .179, -.038], [.261, .222, .17, -.045],
    [.293, .206, .17, -.041], [.323, .188, .16, -.034], [.351, .18, .184, -.022],
    [.37, .192, .198, -.021], [.392, .197, .19, -.018], [.411, .199, .19, -.014],
    [.44, .201, .189, -.012], [.469, .2, .197, -.008], [.497, .202, .198, -.004],
    [.52, .195, .193], [.545, .188, .191], [.57, .187, .185, .002], [.591, .181, .183, .007],
    [.615, .173, .174, .011], [.637, .159, .16, .012], [.657, .136, .139, .016],
    [.674, .093, .098, .02], [.683, .054, .059, .023], [.691, 0, 0, .022],
  ], wool, 52, (p, row, u, v) => {
    const a = Math.atan2(u, v);
    const bend = 1.32 * Math.sin(p.y * 13 + a);
    const scallop = Math.cos(8 * a + bend);
    const curl = Math.cos(41 * p.y + 1.14 * Math.cos(5 * a - bend) + .41 * scallop);
    const lock = Math.sin(Math.PI * row / 28) ** .51 * (.014 * scallop + .013 * curl);
    const brow = Math.hypot(p.x / .124, (p.y - .489) / .114);
    const front = Math.max(0, Math.min(1, 3.9 * (v - .17)));
    const rim = Math.exp(-((brow - 1.12) ** 2) * 17);
    const hollow = .072 * Math.max(0, 1 - brow ** 3);
    p.x += u * lock;
    p.z += v * lock + front * (.056 * rim - hollow);
    p.y += .008 * (scallop + .41 * curl) * Math.sin(Math.PI * row / 28);
    p.y -= front * rim * (.006 + .014 * Math.cos(a * 10));
  }, 1, 2);
  s.loft([
    [.368, 0, 0, .134], [.38, .066, .067, .15], [.39, .092, .076, .151],
    [.409, .122, .092, .148], [.438, .144, .102, .136], [.469, .154, .111, .124],
    [.501, .152, .111, .119], [.54, .148, .107, .11], [.569, .138, .1, .098],
    [.609, .097, .076, .087], [.626, 0, 0, .074],
  ], ["#ffdfc3", 12.125], 28, (p, row, u, v) => {
    p.x *= 1 - .138 * Math.max(0, (Math.abs(u) - .6) / .4);
    p.z -= .027 * Math.max(0, 1 - Math.abs(row - 7) / 5) * Math.max(0, (Math.abs(u) - .69) / .31);
    const smile = Math.max(0, 1 - Math.abs(row - 4) / 2) * Math.max(0, v);
    p.z += .009 * smile;
    if (row === 6 && v > 0) p.z -= .009 * Math.exp(-((Math.abs(u) - .41) ** 2) * 32);
  });
  for (const d of sides) {
    s.eye([d * .065, .505, .217], [.034, .03, .012], "honey", .015);
    s.curl([[d * .038, .508, .219, 0], [d * .058, .534, .21, .003],
      [d * .083, .531, .204, .004], [d * .112, .517, .184, 0]], "#663139", 6);
    s.curl([[d * .139, .535, .12, 0], [d * .175, .505, .153, .021],
      [d * .204, .485, .162, .035], [d * .244, .489, .159, .036],
      [d * .269, .531, .155, .029], [d * .26, .571, .156, .017], [d * .238, .597, .165, 0]], honey, 12);
    // Downturned ear with a curled lip tucked under the horn.
    s.loft([
      [.393, 0, 0, .133, .26], [.399, .029, .014, .126, .247],
      [.417, .056, .024, .113, .224], [.441, .049, .021, .112, .195],
      [.467, .042, .02, .105, .181], [.484, 0, 0, .104, .164],
    ], "#ffa689", 14, (p, _, u) => { p.z += .014 * u * u; }, d);

    s.limb([.082 * d, .129, .016], d, () => {
      s.loft([
        [0, 0, 0, .063, .091], [0, .041, .053, .061, .091],
        [.009, .051, .068, .055, .091], [.025, .051, .069, .048, .091],
        [.053, .043, .045, .032, .089], [.078, .043, .043, .019, .081],
        [.121, .054, .052, .019, .076], [.145, 0, 0, 0, .074],
      ], ["#df995d", 12.375], 14, undefined, d);
    });
    s.loft([
      [.204, 0, 0, .203, .09], [.218, .046, .055, .196, .099],
      [.237, .064, .069, .164, .133], [.264, .067, .066, .148, .159],
      [.286, .064, .064, .132, .169], [.307, .069, .065, .111, .167],
      [.327, .062, .061, .086, .162], [.35, .049, .055, .074, .143], [.371, 0, 0, .063, .128],
    ], wool, 14, undefined, d);
    s.loft([
      [.202, 0, 0, .225, .056], [.212, .03, .035, .231, .058],
      [.232, .037, .042, .229, .061], [.251, .034, .039, .219, .069],
      [.263, .021, .034, .208, .08], [.268, 0, 0, .203, .092],
    ], ["#e69a52", 12.375], 12, undefined, d);
  }

  s.limb([0, .234, .221], 1, () => {
    // The seed has two open husks and a third, taller flame.
    for (let i = -1; i <= 1; i++) {
      const h = i === 0 ? .157 : .113;
      s.loft([[0, 0, 0], [.26, .021, .013], [.5, .023, .015], [.75, .016, .011], [1, 0, 0]],
        ["#ffc348", 18], 10, p => {
          const t = p.y;
          p.set(p.x + (i ? i * .076 * t : -.019 * Math.sin(4 * t)),
            .197 + h * t, .239 + p.z + .014 * Math.sin(t * 3.7));
        });
    }
    s.star([0, .219, .254], .024);
  }, "lean");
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
