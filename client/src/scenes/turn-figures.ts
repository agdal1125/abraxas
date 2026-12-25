import { eyes, form, front, trace } from "./turn-face";
import { Sculpt, Surface } from "./turn-rig";
import { demi, sola } from "./turn-quadrupeds";
import { hearth, wisp } from "./turn-birds";
import { archive, garland, shore } from "./turn-residents";
import { drop, sprout } from "./turn-little";
import { drifter } from "./turn-drifter";
import { anvil } from "./turn-anvil";
import { player } from "./turn-player";
import { tors } from "./turn-tors";

const brass: [string, number] = ["#ebaf5b", 4];
const black: [string, number] = ["#160f23", 5];
const sides = [-1, 1];

export const SELEN_LENS: [number, number, number] = [-.057, .497, .147];

function selen(s: Sculpt): void {
  const velvet: [string, number] = ["#3e296e", 10.125], indigo: [string, number] = ["#442679", 10.25];
  const plum = "#251839";
  s.loft([
    [.119, 0, 0], [.14, .051, .047, -.008], [.177, .077, .068, -.009],
    [.213, .071, .066, -.003], [.245, .064, .058, .006], [.281, .071, .07, .011],
    [.319, .082, .076, .011], [.354, .079, .073, .012], [.371, .061, .053, .01],
    [.397, .048, .049, .008], [.428, .047, .049, .013], [.452, .06, .063, .025], [.47, 0, 0, .029],
  ], velvet, 24);
  // The bib of a fox: broad locks laid over each other, longest in the middle.
  for (const [x, top, length] of [[0, .345, .078], [-.031, .368, .062], [.031, .368, .062], [-.016, .398, .06], [.016, .398, .06], [0, .423, .058]] as const) {
    s.lock([x * .8, top, .052], [x * 1.12, top - length, .092 - 1.9 * Math.abs(x) * .4], [x * 6, .1, 1], .023, velvet, .17);
  }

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
      const ring = Array.from({ length: width ? 36 : 1 }, (_, j) => {
        const a = j * Math.PI / 18;
        const m = 1 + .15 * (Math.abs(Math.cos(3 * a - i * .27)) ** .7 - .6) * Math.sin(Math.PI * i / (knots.length - 1));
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
      ], velvet, 22, (p, row, u, v) => {
        if (row > 0 && row < 4) p.z += (.009 * Math.abs(Math.cos(3 * Math.asin(u))) ** .6 - .006) * Math.max(0, v) ** 2;
      }, d);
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
        // Two boards and a rounded spine around a block of pages.
        const hold = (x: number, y: number, z: number, p: { set(x: number, y: number, z: number): unknown }) => p.set(x - .123 + .13 * (y - .1), y - .13 * x, z + .078 + .112 * x);
        for (const face of [-1, 1]) {
          s.loft([[.074, 0, 0], [.074, .037, .0032], [.078, .04, .0042], [.157, .04, .0042], [.161, .037, .0032], [.161, 0, 0]], ["#412d57", 1], 12, p => {
            const square = Math.min(1, .04 / Math.max(1e-6, Math.hypot(p.x, 0)));
            hold(Math.max(-.037, Math.min(.037, p.x * 1.35 * square)), p.y, p.z + .0125 * face, p);
          });
        }
        s.loft([[.079, 0, 0], [.079, .034, .0105], [.156, .034, .0105], [.156, 0, 0]], "#f0dcc0", 8, p => hold(Math.max(-.034, Math.min(.033, p.x * 1.45)), p.y, p.z * 1.05, p));
        s.loft([[.074, 0, 0], [.074, .006, .0155], [.161, .006, .0155], [.161, 0, 0]], ["#5a3f73", 1], 10, p => hold(p.x + .036, p.y, p.z, p));
        s.star([-.123, .116, .097], .02, true);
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
        [.489, 0, 0, -.01, .075], [.505, .029, .024, -.008, .083], [.522, .042, .031, -.006, .091],
        [.543, .055, .034, -.005, .098], [.565, .062, .035, -.004, .104], [.603, .056, .031, -.006, .112],
        [.646, .044, .024, -.008, .125], [.675, .036, .02, -.012, .135], [.704, .028, .016, -.016, .145],
        [.727, .02, .012, -.02, .152], [.746, .012, .009, -.023, .159], [.766, 0, 0, -.027, .163],
      ], ["#372665", 10.375], 28, (p, row, u, v) => {
        const fold = Math.sin(Math.PI * (p.y - .489) / .277);
        if (row > 1 && row < 10 && v > .1) p.z += .0028 * Math.cos(12 * u) * fold;
        p.x -= .011;
        p.z += (.024 * u * u - .023 * Math.max(v, 0) - .0065 * u) * fold;
        p.y += u * .012 * fold;
      }, d);
    }, "lean");
  }
  // A narrow fox head: high crown, a long bridge into a small muzzle, and cheek fur drawn out to a point.
  const head = form(s, [
    [.408, 0, 0, .06], [.417, .046, .054, .058], [.44, .088, .085, .042], [.468, .114, .105, .026],
    [.5, .121, .112, .016], [.537, .117, .109, .009], [.574, .098, .095, .006], [.604, .061, .063, .004], [.62, 0, 0, .003],
  ], indigo, {
    rows: 23, sides: 38, masses: [
      [[0, .444, .14], [.032, .023, .07], [0, 0, .07]], [[0, .468, .135], [.024, .03, .06], [0, 0, .03]],
      [[.03, .436, .12], [.026, .02, .06], [.003, 0, .022]], [[.074, .452, .08], [.04, .026, .07], [.007, -.002, .012]],
      [[.056, .494, .115], [.034, .021, .05], [0, 0, -.009]], [[.056, .526, .1], [.048, .014, .05], [0, 0, .007]],
    ],
    shape: (p, u) => {
      const tuft = Math.exp(-(((p.y - .462) / .02) ** 2)) * Math.abs(u) ** 9;
      p.x += .026 * Math.sign(u) * tuft; p.y -= .004 * tuft;
    },
  });
  const tip = front(head, 0, .456)!;
  s.loft([
    [.443, 0, 0, tip - .007], [.447, .007, .009, tip - .002], [.455, .014, .012, tip],
    [.461, .0155, .011, tip - .002], [.465, .011, .008, tip - .006], [.467, 0, 0, tip - .01],
  ], black, 18);
  eyes(s, head, "selen", [.057, .494], .0365, .24, .7);
  trace(s, head, [[.034, .531, 0], [.056, .538, .003], [.08, .533, .003], [.1, .519, 0]], "#b280df");
  // A hinged monocle with a second, smaller orbit beyond the cheek.
  s.ring(SELEN_LENS, .044, .0034, brass, [-.12, -.3, 0]);
  s.ring([-.127, .503, .121], .018, .003, brass, [-.12, -.3, 0]);
  s.star([-.127, .503, .121], .017, true);
  // A fine chain drops from the hinge, follows the cheek and goes back under the ear.
  s.curl([[-.132, .486, .118, .0015], [-.145, .458, .1, .0015], [-.148, .446, .066, .0015], [-.132, .462, .026, .0015], [-.112, .49, -.004, .0015]], brass, 5);
  s.ball([-.147, .452, .085], [.0045, .006, .0045], brass, undefined, 8);
  s.curl([[-.098, .5, .133, .003], [-.11, .502, .128, .0035]], brass, 6);
  s.curl([[-.14, .512, .111, .003], [-.142, .516, .059, .003], [-.112, .514, .003, .003]], brass, 6);
}

function pomu(s: Sculpt): void {
  const wool: [string, number] = ["#ffedd2", 12], honey: [string, number] = ["#ffb328", 12.25];
  // A single fleece from the hem to the crown, gathered into staggered rows of round curls.
  const outline = [
    [.018, .115, .106, -.012], [.054, .172, .146, -.016], [.109, .216, .175, -.022], [.162, .222, .187, -.027],
    [.21, .216, .182, -.034], [.261, .214, .173, -.043], [.31, .196, .165, -.037], [.351, .183, .183, -.022],
    [.392, .194, .191, -.018], [.44, .2, .19, -.012], [.497, .201, .197, -.004], [.55, .188, .19],
    [.6, .178, .179, .009], [.64, .157, .158, .013], [.668, .108, .11, .018], [.689, .03, .032, .023],
  ];
  const at = (y: number, k: number) => {
    const i = Math.max(1, outline.findIndex(row => row[0]! >= y)), lower = outline[i - 1]!, upper = outline[i]!;
    const t = (y - lower[0]!) / (upper[0]! - lower[0]!);
    return (lower[k] ?? 0) * (1 - t) + (upper[k] ?? 0) * t;
  };
  const ROWS = 33, PITCH = .092, AROUND = 8;
  const heights = Array.from({ length: ROWS }, (_, i) => .019 + .667 * (i / (ROWS - 1)));
  s.loft([[.016, 0, 0, -.012], ...heights.map((y): [number, number, number, number] => [y, at(y, 1), at(y, 2), at(y, 3)]), [.694, 0, 0, .023]], wool, 64, (p, row, u, v) => {
    if (row === 0 || row > ROWS) return;
    const a = Math.atan2(u, v), course = p.y / PITCH, shell = Math.max(0, 1 - Math.max(0, p.y - .61) / .09);
    // Distance to the nearest of the curls in this course and the next, which sit in its gaps.
    let puff = .16;
    for (const level of [Math.floor(course), Math.floor(course) + 1]) {
      const shift = (level % 2) / 2 + .07 * Math.sin(level * 5.3);
      const turn = a * AROUND / (2 * Math.PI) + shift, across = turn - Math.round(turn);
      const size = 1 + .13 * Math.sin(level * 2.1 + Math.round(turn) * 3.7);
      const d = Math.hypot(across * 1.72, (course - level) * 1.34) / size;
      puff = Math.max(puff, Math.sqrt(Math.max(0, 1 - d * d)));
    }
    const lock = (.056 * puff - .036) * shell * Math.min(1, row / 3);
    const brow = Math.hypot(p.x / .124, (p.y - .489) / .114);
    const front = Math.max(0, Math.min(1, 3.9 * (v - .17)));
    const rim = Math.exp(-((brow - 1.12) ** 2) * 17);
    const hollow = .05 * Math.max(0, 1 - brow ** 3);
    const calm = 1 - front * Math.max(0, 1 - brow);
    p.x += u * lock * calm;
    p.z += v * lock * calm + front * (.026 * rim - hollow);
    p.y += .012 * puff * shell * calm;
  });
  // The face swells out of the wool: full cheeks, a low soft muzzle and a smooth forehead under the fleece.
  const face = form(s, [
    [.382, 0, 0, .118], [.391, .055, .058, .124], [.415, .102, .088, .127], [.449, .131, .104, .124],
    [.488, .138, .109, .118], [.53, .13, .106, .112], [.572, .101, .09, .104], [.603, .05, .05, .096], [.614, 0, 0, .092],
  ], ["#ffdfc3", 12.125], {
    rows: 19, sides: 32, masses: [
      [[0, .455, .23], [.042, .026, .05], [0, 0, .012]], [[.087, .452, .19], [.036, .03, .06], [.004, -.001, .011]],
      [[.066, .507, .215], [.034, .025, .05], [0, 0, -.006]], [[0, .415, .2], [.03, .014, .05], [0, 0, .004]],
    ],
  });
  eyes(s, face, "pomu", [.066, .502], .033);
  trace(s, face, [[.047, .541, 0], [.064, .548, .0026], [.083, .546, .0026], [.098, .537, 0]], "#a86b52");
  for (const d of sides) {
    s.curl([[d * .139, .535, .12, 0], [d * .175, .505, .153, .021],
      [d * .204, .485, .162, .035], [d * .244, .489, .159, .036],
      [d * .269, .531, .155, .029], [d * .26, .571, .156, .017], [d * .238, .597, .165, 0]], honey, 14);
    // Downturned ear with a curled lip tucked under the horn.
    s.loft([
      [.393, 0, 0, .133, .26], [.399, .029, .014, .126, .247],
      [.417, .056, .024, .113, .224], [.441, .049, .021, .112, .195],
      [.467, .042, .02, .105, .181], [.484, 0, 0, .104, .164],
    ], "#ffa689", 22, (p, row, u, v) => {
      const bowl = Math.sin(Math.PI * row / 5) * Math.max(0, 1 - 1.5 * u * u);
      p.z += .014 * u * u - .017 * Math.max(0, v) * bowl;
    }, d);

    s.limb([.082 * d, .129, .016], d, () => {
      s.loft([
        [0, 0, 0, .063, .091], [0, .041, .053, .061, .091],
        [.009, .051, .068, .055, .091], [.025, .051, .069, .048, .091],
        [.053, .043, .045, .032, .089], [.078, .043, .043, .019, .081],
        [.121, .054, .052, .019, .076], [.145, 0, 0, 0, .074],
      ], ["#df995d", 12.375], 22, (p, row, u, v) => {
        // Two round halves of the hoof.
        if (row > 0 && row < 4) p.z += (.012 * Math.min(1, Math.abs(u) * 3.2) - .008) * Math.max(0, v) ** 3;
      }, d);
    });
    s.loft([
      [.204, 0, 0, .203, .09], [.218, .046, .055, .196, .099],
      [.237, .064, .069, .164, .133], [.264, .067, .066, .148, .159],
      [.286, .064, .064, .132, .169], [.307, .069, .065, .111, .167],
      [.327, .062, .061, .086, .162], [.35, .049, .055, .074, .143], [.371, 0, 0, .063, .128],
    ], wool, 24, (p, row, u, v) => {
      const a = Math.atan2(u, v), curl = Math.abs(Math.cos(2.5 * a + 1.5 * (row % 2))) ** .7 - .5;
      p.x += .012 * u * curl; p.z += .012 * v * curl; p.y += .007 * curl;
    }, d);
    s.loft([
      [.202, 0, 0, .225, .056], [.212, .03, .035, .231, .058],
      [.232, .037, .042, .229, .061], [.251, .034, .039, .219, .069],
      [.263, .021, .034, .208, .08], [.268, 0, 0, .203, .092],
    ], ["#e69a52", 12.375], 20, (p, row, u, v) => {
      if (row > 0 && row < 4) p.z += (.007 * Math.abs(Math.cos(3 * Math.asin(u))) - .004) * Math.max(0, v);
    }, d);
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
