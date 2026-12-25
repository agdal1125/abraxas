import { eyes, form } from "./turn-face";
import { CatmullRomCurve3, Vector3 } from "three";
import { type Sculpt, Surface } from "./turn-rig";

const brass: [string, number] = ["#df9c49", 4];
const hide: [string, number] = ["#929fb1", 17];

// The straight bottom edge leaves room for both heels. Upper plates taper over the shoulders.
function carapace(s: Sculpt): void {
  const outline = [
    [.269, .36], [.252, .454], [.198, .543], [.111, .594],
    [0, .613], [-.111, .594], [-.198, .543], [-.252, .454],
    [-.269, .36], [-.276, .263], [-.214, .181], [-.116, .141],
    [0, .132], [.116, .141], [.214, .181], [.276, .263],
  ] as const;
  const section = (scale: number, depth: number) => outline.map(([x, y]) => {
    const h = (y - .36) * scale;
    return new Vector3(x * scale, .36 + h, .25 * h - depth);
  });
  // The leather rim runs through the same corners as the plates, in three-point scutes with a seam between them.
  const curve = new CatmullRomCurve3(outline.map(([x, y]) => new Vector3(x, y, 0)), true, "centripetal");
  const RIM = 48;
  const rounded = Array.from({ length: RIM }, (_, i) => {
    const t = i / 3, whole = Math.floor(t + 1e-6);
    return i % 3 === 0 ? new Vector3(...outline[whole]!, 0) : curve.getPoint(t / 16);
  });
  const hoop = (scale: number, depth: number, seam: number) => rounded.map(({ x, y }, i) => {
    const notch = i % 6 === 0 ? 1 - .03 * seam : i % 6 === 3 ? 1 + .006 * seam : 1;
    const h = (y - .36) * scale * notch;
    return new Vector3(x * scale * notch, .36 + h, .25 * h - depth + (i % 6 === 0 ? .008 * seam : 0));
  });
  const rim = new Surface();
  const hoops = [[.93, .126], [.99, .112], [1.025, .081], [1.017, .044], [.969, .024],
    [.886, .019], [.826, .029], [.63, .014], [.25, .015]] as const;
  let row = [rim.point(0, .36, -.113)];
  for (const [i, [size, z]] of hoops.entries()) {
    const loop = hoop(size, z, i > 0 && i < 5 ? 1 : 0).map(p => rim.point(p.x, p.y, p.z));
    rim.join(row, loop);
    row = loop;
  }
  rim.join(row, [rim.point(0, .36, -.015)]);
  s.skin(rim, ["#af7047", 13.25]);

  // Rivets pick up light where the second course meets the edge of the shell.
  for (let i = 0; i < 16; i += 2) {
    const [x, y] = outline[i]!;
    const dy = y - .36;
    s.loft([[-.009, 0, 0], [0, .012, .012], [.006, .009, .009], [.01, 0, 0]], brass, 10,
      p => { p.set(x * .804 + p.x, .36 + dy * .804 + p.z, .201 * dy - .201 - p.y + p.z * .25); });
  }

  // Each plate has its own bevel normals. Adjacent plates share the same lower edge.
  const enamel = new Surface(), bevel = new Surface();
  const facet = (corners: Vector3[]) => {
    const centre = corners.reduce((sum, p) => sum.add(p), new Vector3()).divideScalar(corners.length);
    const axis = centre.clone().sub(new Vector3(0, .36, -.063)).normalize();
    const upper = corners.map(p => p.clone().lerp(centre, .106).addScaledVector(axis, .0065));
    const base = corners.map(p => bevel.point(p.x, p.y, p.z));
    const edge = upper.map(p => bevel.point(p.x, p.y, p.z));
    bevel.join(base, edge);
    const surface = upper.map(p => enamel.point(p.x, p.y, p.z));
    centre.addScaledVector(axis, .012);
    enamel.join(surface, [enamel.point(centre.x, centre.y, centre.z)]);
  };
  const outer = section(.96, .109), middle = section(.775, .207), boss = section(.424, .28);
  for (let i = 0; i < 16; i++) {
    const j = (i + 1) % 16, k = (i + 2) % 16;
    facet([middle[i]!, middle[j]!, outer[j]!, outer[i]!]);
    if (i % 2 === 0) facet([boss[i]!, boss[k]!, middle[k]!, middle[j]!, middle[i]!]);
  }
  facet(boss.filter((_, i) => i % 2 === 0).reverse());
  s.skin(enamel, ["#087f79", 9]);
  s.skin(bevel, ["#169285", 9.125]);

  for (const d of [-1, 1]) {
    // The winding mechanism faces out along the side, above a suspended bell.
    const axis = (p: Vector3) => { p.set(p.y + .014, .344 - p.x, -.131 + p.z); };
    s.loft([
      [.218, 0, 0], [.237, .074, .071], [.251, .085, .081], [.268, .086, .081],
      [.281, .079, .074], [.282, .069, .065], [.275, .064, .062], [.274, 0, 0],
    ], brass, 40, (p, row) => {
      // Twenty square teeth of the great wheel.
      if (row === 2 || row === 3) {
        const tooth = Math.floor(((Math.atan2(p.x, p.z) / (2 * Math.PI) + 1) * 40) + .5) % 2 ? 1.1 : .97;
        p.x *= tooth; p.z *= tooth;
      }
      axis(p);
    }, d);
    s.loft([[.275, 0, 0], [.276, .066, .063], [.276, 0, 0]], ["#392630", 9.25], 40, axis, d);
    s.loft([[.275, 0, 0], [.277, .019, .019], [.289, .018, .018], [.294, .013, .013], [.294, 0, 0]], brass, 14, axis, d);
    s.limb([.254 * d, .246, -.099], 1, () => {
      s.loft([
        [.137, 0, 0], [.14, .013, .013], [.152, .011, .011],
        [.155, .035, .035], [.164, .035, .035], [.17, .03, .03],
        [.2, .024, .024], [.211, .011, .011], [.213, .006, .006],
        [.267, .006, .006], [.269, 0, 0],
      ], brass, 16, p => { p.x += .253; p.z -= .092; }, d);
    }, "lean");
  }
}

function hammer(s: Sculpt): void {
  s.taper([-.134, .222, .211], .012, .016, .225, 1, "#7f4935", [0, 0, -.38], 8);
  s.loft([
    [-.069, 0, 0], [-.069, .036, .036], [-.06, .045, .045], [-.043, .045, .045],
    [-.038, .041, .041], [.035, .041, .041], [.045, .047, .047],
    [.061, .047, .047], [.069, .038, .038], [.069, 0, 0],
  ], ["#895448", 13.125], 16, p => {
    // A square head with worn corners.
    const corner = .82 / Math.max(Math.abs(p.x), Math.abs(p.z), 1e-6) * Math.hypot(p.x, p.z);
    p.x *= Math.min(1.16, corner); p.z *= Math.min(1.16, corner);
    p.set(-.102 + .372 * p.x - .929 * p.y, .309 + .929 * p.x + .372 * p.y, .211 + p.z);
  });
  s.taper([-.141, .325, .211], .047, .047, .011, 1, brass, [0, 0, 1.19], 8);
  s.taper([-.065, .294, .211], .046, .046, .01, 1, brass, [0, 0, 1.19], 8);
}

export function tors(s: Sculpt): void {
  carapace(s);
  s.loft([
    [.124, 0, 0], [.153, .112, .098, .02], [.217, .171, .133, .02],
    [.318, .18, .126, .014], [.396, .161, .124, .03],
    [.425, .11, .095, .065], [.464, .105, .101, .105],
    [.498, .119, .106, .119], [.523, 0, 0, .119],
  ], hide, 22);
  s.loft([
    [.073, 0, 0, -.172], [.102, .026, .027, -.163],
    [.143, .048, .048, -.135], [.18, .044, .046, -.114], [.196, 0, 0, -.105],
  ], hide, 14);
  s.loft([
    [.127, 0, 0, .065], [.145, .067, .052, .077], [.179, .115, .064, .091],
    [.216, .139, .073, .099], [.27, .153, .084, .101],
    [.341, .153, .077, .104], [.392, .139, .076, .102],
    [.413, .124, .051, .094], [.419, .106, .036, .075], [.421, 0, 0, .074],
  ], ["#e5b775", 17.25], 18, (p, row, u, v) => {
    p.y -= Math.max(0, v) * (row > 5 ? .035 : .012) * (1 - Math.abs(u));
  });

  // A boulder of a head: full jowls, a blunt beak of a muzzle and one heavy fold of brow over each eye.
  const head = form(s, [
    [.419, 0, 0, .136], [.431, .074, .079, .137], [.46, .13, .114, .145], [.5, .164, .127, .151], [.542, .172, .131, .147],
    [.587, .166, .129, .136], [.63, .146, .12, .124], [.665, .102, .091, .115], [.682, .05, .046, .111], [.687, 0, 0, .109],
  ], ["#909cac", 17.125], {
    rows: 23, sides: 38, masses: [
      [[0, .516, .28], [.072, .046, .08], [0, .002, .03]], [[.112, .474, .2], [.05, .036, .09], [.007, -.003, .011]],
      [[.094, .589, .235], [.062, .02, .07], [.002, -.005, .019]], [[.095, .55, .235], [.046, .02, .06], [0, 0, -.011]],
      [[0, .622, .23], [.07, .04, .08], [0, 0, .007]], [[0, .455, .25], [.05, .018, .07], [0, 0, .006]],
    ],
  });
  eyes(s, head, "tors", [.093, .55], .042, .22, .75);
  for (const d of [-1, 1]) {
    s.loft([
      [.639, 0, 0, .138, .082], [.653, .047, .051, .136, .082],
      [.679, .044, .044, .137, .086], [.7, .035, .03, .128, .09],
      [.711, .015, .019, .122, .085], [.715, 0, 0, .119, .083],
    ], ["#8d7e77", 17.375], 18, (p, row, u, v) => { p.y += .004 * Math.sin(8 * u + v + row) * v; }, d);
    s.limb([d * .11, .204, .023], d, () => {
      s.loft([
        [0, 0, 0, .034, .123], [0, .073, .083, .04, .123],
        [.013, .085, .099, .042, .123], [.04, .083, .096, .038, .123],
        [.074, .069, .071, .028, .119], [.108, .067, .068, .015, .118],
        [.145, .076, .088, .026, .11], [.175, .083, .09, .018, .101],
        [.209, .079, .09, .016, .092], [.24, .066, .073, .012, .082], [.249, 0, 0, .013, .065],
      ], hide, 16, undefined, d);
      for (let toe = -1; toe <= 1; toe++) {
        s.loft([
          [.001, 0, 0], [.004, .017, .023], [.011, .021, .027], [.021, .022, .022],
          [.031, .019, .018], [.041, .012, .012], [.049, 0, 0],
        ], "#e0c49b", 10, p => { p.x += .122 + toe * .043; p.z += .137 - .013 * toe * toe - .31 * p.y; }, d);
      }
    });
    s.loft([
      [.181, 0, 0, .181, .133], [.198, .041, .041, .177, .146],
      [.225, .054, .061, .163, .154], [.254, .061, .07, .143, .168],
      [.287, .059, .069, .108, .181], [.314, .056, .068, .084, .183], [.348, .062, .066, .077, .172],
      [.384, .058, .065, .066, .157], [.404, .046, .054, .063, .146],
      [.416, .034, .047, .062, .128], [.421, 0, 0, .057, .098],
    ], hide, 16, undefined, d);
  }
  hammer(s);
  s.loft([
    [.192, 0, 0, .187, -.119], [.203, .019, .022, .189, -.118],
    [.221, .02, .024, .192, -.117], [.236, .014, .017, .197, -.115], [.244, 0, 0, .196, -.113],
  ], hide, 10);
  for (let i = -1; i <= 1; i++) {
    s.loft([[.178, 0, 0], [.186, .012, .015], [.198, .014, .021], [.216, .013, .021], [.229, 0, 0]], hide, 10,
      p => { p.x += .139 + i * .024; p.z += .194 - .006 * i * i; });
    s.ball([-.14 + i * .007, .219 + .016 * i, .213], [.026, .011, .017], hide, [0, 0, -.27], 10);
  }
}
