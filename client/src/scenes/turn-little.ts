import { type Sculpt, Surface } from "./turn-rig";

const sage: [string, number] = ["#91ac90", 27];
const pink: [string, number] = ["#f59984", 27.375];

export function sprout(s: Sculpt): void {
  // A single seed silhouette. Push the cheeks forward below the half-closed eyes.
  s.loft([
    [.033, 0, 0, -.016], [.039, .081, .07, -.016], [.058, .117, .106, -.016],
    [.087, .156, .137, -.016], [.125, .185, .163, -.014], [.169, .212, .182, -.013],
    [.217, .22, .195, -.011], [.249, .222, .202, -.009], [.273, .219, .201, -.007],
    [.29, .215, .197, -.006], [.308, .21, .193, -.007], [.325, .203, .188, -.009],
    [.344, .198, .181, -.011], [.363, .189, .175, -.014], [.383, .18, .163, -.016],
    [.422, .159, .143, -.021], [.452, .126, .114, -.023], [.475, .087, .078, -.024],
    [.483, .057, .053, -.025], [.489, .029, .026, -.025], [.49, 0, 0, -.025],
  ], sage, 44, (p, row, u, v) => {
    if (v <= 0) return;
    const cheek = Math.exp(-((row - 8.65) ** 2) * .47 - ((Math.abs(u) - .39) ** 2) * 6.5);
    const socket = Math.exp(-((row - 12.25) ** 2) * .74 - ((Math.abs(u) - .4) ** 2) * 24);
    p.z += .046 * cheek * v + .019 * v ** 5 * Math.exp(-((row - 10) ** 2) * .57) - .01 * socket;
    p.y += .007 * cheek;
  });
  for (const d of [-1, 1]) {
    s.eye([d * .081, .341, .16], [.044, .03, .013], "hazel", -.162);
    // Rolled ears with a real concavity. The warm side of the fold faces the camera.
    s.loft([
      [-.044, 0, 0], [-.039, .029, .034], [-.026, .048, .052],
      [-.008, .058, .061], [.011, .058, .063], [.022, .05, .058],
      [.029, .045, .054], [.023, .041, .05], [.009, .034, .042],
      [.005, .022, .026], [.002, 0, 0],
    ], ["#9ebb97", 27.125], 24, p => {
      const edge = p.x - .18 * p.z;
      p.set(.162 + edge, .43 - p.z + .051 * edge, .067 + p.y - .405 * edge + .24 * p.z);
    }, d);

    s.limb([.062 * d, .102, 0], d, () => {
      s.loft([
        [0, 0, 0, .021], [0, .027, .032, .021], [.009, .029, .033, .022],
        [.017, .028, .032, .019], [.031, .027, .031, .012],
        [.058, .038, .038], [.083, .042, .044], [.112, 0, 0],
      ], ["#de877c", 27.375], 18, (p, row, u, v) => {
        p.x += .071 + .147 * p.z;
        if (row < 4 && v > .91 && v < .99) p.z -= .009;
      }, d);
    });
    // Forearms tuck into the fur at their outer end, following the belly in profile.
    s.loft([
      [.042, 0, 0, .202, -.2], [.049, .022, .02, .202, -.201],
      [.065, .033, .028, .195, -.198], [.099, .043, .042, .173, -.191],
      [.124, .042, .051, .151, -.189], [.143, .038, .046, .129, -.19],
      [.156, .031, .038, .105, -.196], [.16, 0, 0, .067, -.206],
    ], ["#8fa784", 27.25], 18, (p, row, u) => {
      const taper = Math.max(0, row - 3);
      p.set(p.y - .002 * u * taper, -p.x - .003 * taper, p.z);
    }, d, 2);
    for (const i of [-1, 0, 1]) {
      s.loft([
        [.025, 0, 0], [.029, .006, .007], [.038, .008, .009],
        [.048, .009, .01], [.056, .005, .005], [.058, 0, 0],
      ], pink, 8, p => {
        const sign = i * .011;
        p.set(p.y - .25 * sign + .006 * i * i, .205 - p.x + sign, .207 + p.z + .004 * i - .24 * (p.y - .034));
      }, d);
    }

    for (let i = -1; i <= 1; i++) {
      s.curl([[.114 * d, .292 + i * .007, .18, .0017], [.185 * d, .291 + i * .016, .172, .001],
        [.249 * d, .28 + i * .031, .151, 0]], "#fce0bc", 4);
    }
  }
  s.loft([
    [.299, 0, 0], [.306, .011, .01], [.315, .017, .012],
    [.321, .014, .01], [.323, 0, 0],
  ], ["#ee776d", 27.375], 14, p => { p.z += .221 - .31 * (p.y - .308); });

  s.loft([
    [.097, 0, 0], [.104, .019, .024], [.123, .026, .032],
    [.14, .021, .026], [.151, 0, 0],
  ], ["#8da985", 27.25], 14, p => { p.z -= .178 + .36 * (p.y - .123); });
  s.limb([0, .474, -.025], 1, () => {
    s.curl([[0, .459, -.025, .009], [0, .504, -.023, .009], [-.003, .538, -.018, .005]], "#669038", 8);
    for (const d of [-1, 1]) {
      // Raised midrib and a tapered blade instead of a swollen bud.
      s.loft([
        [0, 0, 0], [.012, .013, .006], [.031, .026, .006], [.057, .034, .006],
        [.078, .034, .005], [.102, .028, .005], [.123, .016, .004], [.147, 0, 0],
      ], ["#a8c554", 27.5], 20, (p, _, u) => {
        const t = p.y / .147;
        const curve = Math.sin(t * Math.PI);
        p.set(p.y * (d > 0 ? .63 : .721) + .68 * p.x - .003 * d - curve * .009,
          .524 + .556 * p.y - .69 * p.x + .023 * curve, -.023 + p.z - .46 * p.x + curve * (.008 - .014 * Math.abs(u)));
      }, d);
    }
  }, "lean");
}

const water: [string, number] = ["#85c7e4", 16.25];
const bead: [string, number] = ["#99cafb", 16.375];

export function drop(s: Sculpt): void {
  const skin = new Surface(), bell: number[] = [];
  // Each lobe of the skirt shares both radial seams with its neighbours. The narrow inner ring closes the underside.
  const cuts = Array.from({ length: 8 }, (_, i) => {
    const a = (i - .5) * Math.PI / 4;
    return Array.from({ length: 5 }, (_, j) => {
      const r = .021 + .021 * j;
      return skin.point(r * Math.sin(a), .154 + .024 * (j / 4) ** 2, r * Math.cos(a));
    });
  });
  skin.join([skin.point(0, .15, 0)], cuts.map(row => row[0]!));
  const tips = [
    [.059, .113, -.009], [.077, .127, -.008], [.088, .153, .008], [.066, .143, .004],
    [.094, .115, .006], [.101, .151, -.006], [.081, .154, .013], [.067, .124, -.004],
  ] as const;
  for (const [i, [y, r, side]] of tips.entries()) {
    const a = i * Math.PI / 4, u = Math.sin(a), v = Math.cos(a);
    const x = r * u + side * v, z = r * v - side * u;
    const joint: [number, number, number] = [.071 * u, .154, .071 * v];
    const swing = -.68 * u + (i % 2 ? .194 : -.221);
    const start = skin.count;
    let lower = [skin.point(x, y, z)];
    for (const [t, width, depth, arc] of [
      [.047, .015, .016, .87], [.135, .025, .03, .46], [.252, .031, .035, -.02],
      [.363, .03, .033, -.54], [.475, .026, .028, -.63],
      [.592, .025, .027, -.55], [.71, .026, .029, -.02],
      [.83, .027, .033, .34], [.931, .027, .036, .19],
    ] as const) {
      const ring = Array.from({ length: 14 }, (_, j) => {
        const angle = (j - 2.5) * Math.PI / 7;
        const radial = r + (.069 - r) * t + .012 * arc + depth * Math.cos(angle);
        const along = side * (1 - t) + Math.sin(angle) * width;
        const lift = Math.cos(angle) * (t * .012 + .014 * Math.sin(t * Math.PI));
        return skin.point(u * radial + v * along, y + (.161 - y) * t + lift, v * radial - u * along);
      });
      skin.join(lower, ring);
      lower = ring;
    }
    skin.joints.push({ start, end: skin.count, joint, swing, motion: "lean" });
    const left = cuts[i]!, right = cuts[(i + 1) % 8]!;
    const outer = [left[4]!];
    for (let j = 1; j < 5; j++) {
      const b = a + (j - 2.5) * Math.PI / 20;
      const radius = .11 + .008 * Math.sin(j * Math.PI / 5);
      outer.push(skin.point(radius * Math.sin(b), .176, radius * Math.cos(b)));
    }
    bell.push(...outer);
    skin.join(lower, [...outer, ...right.slice().reverse(), ...left.slice(0, 4)]);

    // A free bead follows its own lobe, preserving the little gap under the drop.
    if (i < 3 || i > 5) s.limb(joint, swing, () => {
      const size = i % 2 ? .012 : .01;
      s.loft([[-1, 0, 0], [-.747, .693, .693], [0, 1, 1], [.684, .713, .713], [1, 0, 0]], bead, 10,
        p => { p.set(x + p.x * size, y - .027 + p.y * size, z + p.z * size); });
    }, "lean");
  }

  // Roll the wide lip of the bell back into the stem, leaving a soft plane for the face.
  let previous = bell;
  for (const [y, rx, rz, z] of [
    [.193, .111, .105, 0], [.217, .104, .092, 0], [.248, .09, .078, 0], [.274, .078, .072, 0],
    [.283, .102, .094, .003], [.289, .132, .126, .005], [.3, .16, .149, .005],
    [.32, .186, .171, .005], [.352, .202, .185, .004], [.382, .211, .194, .003],
    [.415, .212, .195, .001], [.448, .205, .188, -.002], [.479, .195, .177, -.004],
    [.509, .18, .161, -.007], [.54, .159, .143, -.008], [.566, .134, .122, -.008],
    [.587, .099, .091, -.008], [.6, .064, .058, -.009], [.608, .03, .028, -.009], [.611, 0, 0, -.009],
  ] as const) {
    const ring = Array.from({ length: rx ? 40 : 1 }, (_, j) => {
      const a = (j - 2.5) * Math.PI / 20;
      const cheek = .008 * Math.max(0, Math.cos(a)) ** 4 * Math.exp(-421 * (y - .371) ** 2);
      return skin.point(rx * Math.sin(a), y, z + rz * Math.cos(a) + cheek);
    });
    skin.join(previous, ring);
    previous = ring;
  }
  skin.relax(.141, 1);
  s.skin(skin, ["#6da5ca", 16]);

  for (const d of [-1, 1]) {
    s.eye([.068 * d, .398, .191], [.0205, .025, .01], "azure");
    // Three lobes around one submerged root, in a thin fan.
    s.loft([
      [-.017, 0, 0], [-.012, .033, .035], [-.007, .045, .048],
      [.001, .054, .059], [.011, .053, .058], [.019, .047, .049],
      [.022, .037, .04], [.024, .022, .024], [.026, 0, 0],
    ], ["#a1d1f5", 16.125], 44, (p, _, u, v) => {
      const fin = Math.atan2(u, -v);
      const crest = Math.sqrt(.54 + .5 * Math.cos(6 * fin + .24));
      const lobe = .665 + .405 * crest + .273 * Math.max(0, -v);
      const x = p.x * lobe, y = -p.z * lobe;
      const waist = Math.max(0, v);
      p.set(.136 + .857 * x + .45 * y - .016 * waist, .568 - .487 * x + .932 * y - .026 * waist,
        .002 + p.y + .221 * y - .391 * x - .163 * (1 - crest) * Math.hypot(p.x, p.z));
    }, d);

    s.limb([.079 * d, .254, .016], -.58 * d, () => {
      s.loft([
        [.163, 0, 0, .076, .131], [.168, .017, .017, .074, .128],
        [.18, .027, .026, .066, .126], [.202, .033, .033, .05, .119],
        [.222, .032, .033, .036, .108], [.244, .03, .031, .022, .091],
        [.264, .024, .025, .012, .071], [.277, 0, 0, .01, .055],
      ], water, 16, undefined, d);
    }, "lean");
  }
}
