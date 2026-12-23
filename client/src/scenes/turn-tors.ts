import { Mesh, Uint8BufferAttribute, Vector3 } from "three";
import { Sculpt, Surface, turnMaterial } from "./turn-rig";

const brass: [string, number] = ["#df9c49", 4];
const hide: [string, number] = ["#929fb1", 17];

// Tors kept his first casting, with one side of the mouth dented inwards.
// A dark return under the flared lip frames the little clapper, even at phone scale.
export function firstBell(): Mesh {
  const s = new Sculpt();
  s.loft([
    [.126, 0, 0], [.102, .031, .031], [.058, .047, .047], [.019, .072, .072],
    [.015, .085, .085], [.023, .093, .093], [.038, .092, .092],
    [.047, .078, .078], [.076, .059, .059], [.115, .052, .052],
    [.133, .051, .051], [.155, .042, .042], [.171, .025, .025], [.175, 0, 0],
  ], ["#aa7049", 13.375], 28, (p, _, u, v) => {
    const dent = Math.max(0, v) ** 6 * Math.max(0, 1 - p.y / .105);
    p.x += .014 * u * dent;
    p.z -= .036 * dent;
    p.y += .023 * dent;
  });
  s.ring([0, .108, 0], .053, .004, brass, [Math.PI / 2, 0, 0]);
  s.taper([0, .171, 0], .02, .029, .021, 1, ["#926136", 13]);
  s.taper([0, .036, 0], .009, .009, .15, 1, "#492622");
  s.ball([0, -.04, 0], [.027, .029, .027], ["#f3ae46", 4], undefined, 12);
  // Keep the opening visible from either side of the lifted wrist.
  s.curl([[0, .17, .013, .01], [0, .205, .036, .01], [0, .247, .037, .012],
    [0, .268, 0, .012], [0, .247, -.037, .012], [0, .205, -.032, .01],
    [0, .17, -.013, .01]], "#643b2c", 8);
  s.taper([0, .191, .026], .012, .013, .012, 1, ["#a1633f", 13]);
  s.ball([0, .266, -.023], [.045, .035, .04], hide, undefined, 10);
  for (const x of [-.026, 0, .026]) {
    s.curl([[x, .28, -.025, .015], [x, .291, .006, .015], [x, .273, .026, .014],
      [x, .251, .019, .011], [x, .249, .006, 0]], hide, 7);
  }
  s.curl([[.03, .265, -.02, .018], [.046, .258, .005, .016],
    [.039, .25, .024, .013], [.021, .257, .027, 0]], hide, 8);
  const geometry = s.finish().translate(0, -.268, .01);
  const points = geometry.getAttribute("position");
  geometry.setAttribute("restPoint", points);
  geometry.setAttribute("access", new Uint8BufferAttribute(new Uint8Array(points.count).fill(255), 1, true));
  const bell = new Mesh(geometry, turnMaterial);
  bell.position.set(.139, .155, .224);
  return bell;
}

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
  const rim = new Surface();
  const hoops = [[.93, .126], [.99, .112], [1.025, .081], [1.017, .044], [.969, .024],
    [.886, .019], [.826, .029], [.63, .014], [.25, .015]] as const;
  let row = [rim.point(0, .36, -.113)];
  for (const [size, z] of hoops) {
    const loop = section(size, z).map(p => rim.point(p.x, p.y, p.z));
    rim.join(row, loop);
    row = loop;
  }
  rim.join(row, [rim.point(0, .36, -.015)]);
  s.skin(rim, ["#af7047", 13.25]);

  // Rivets pick up light where the second course meets the edge of the shell.
  for (let i = 0; i < 16; i += 2) {
    const [x, y] = outline[i]!;
    const dy = y - .36;
    s.loft([[-.009, 0, 0], [0, .011, .011], [.006, .008, .008], [.009, 0, 0]], brass, 6,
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
    const axis = (p: Vector3) => { p.set(p.y, .344 - p.x, -.127 + p.z); };
    s.loft([
      [.218, 0, 0], [.237, .074, .071], [.251, .085, .081], [.268, .086, .081],
      [.281, .079, .074], [.282, .069, .065], [.275, .064, .062], [.274, 0, 0],
    ], brass, 20, axis, d);
    s.loft([[.275, 0, 0], [.276, .066, .063], [.276, 0, 0]], ["#392630", 9.25], 20, axis, d);
    s.loft([[.275, 0, 0], [.277, .019, .019], [.289, .018, .018], [.294, .013, .013], [.294, 0, 0]], brass, 8, axis, d);
    s.limb([.254 * d, .246, -.099], 1, () => {
      s.loft([
        [.137, 0, 0], [.14, .013, .013], [.152, .011, .011],
        [.155, .035, .035], [.164, .035, .035], [.17, .03, .03],
        [.2, .024, .024], [.211, .011, .011], [.213, .006, .006],
        [.267, .006, .006], [.269, 0, 0],
      ], brass, 10, p => { p.x += .253; p.z -= .092; }, d);
    }, "lean");
  }
}

function hammer(s: Sculpt): void {
  s.taper([-.134, .222, .211], .012, .016, .225, 1, "#7f4935", [0, 0, -.38], 8);
  s.loft([
    [-.069, 0, 0], [-.069, .036, .036], [-.06, .045, .045], [-.043, .045, .045],
    [-.038, .041, .041], [.035, .041, .041], [.045, .047, .047],
    [.061, .047, .047], [.069, .038, .038], [.069, 0, 0],
  ], ["#895448", 13.125], 8, p => {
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

  // A wide, shallow jaw and an angled brow grow out of the neck.
  s.loft([
    [.418, 0, 0, .134], [.433, .081, .086, .132], [.453, .122, .113, .141],
    [.48, .144, .119, .154], [.501, .165, .124, .162],
    [.526, .171, .128, .157], [.546, .169, .13, .147],
    [.568, .166, .126, .137], [.591, .164, .124, .131],
    [.614, .156, .13, .122], [.636, .145, .122, .117],
    [.656, .121, .106, .114], [.677, .084, .076, .112], [.685, 0, 0, .109],
  ], ["#909cac", 17.125], 38, (p, row, u, v) => {
    if (v <= 0) {
      p.z += v * .026 * Math.exp(-((p.y - .553) ** 2) * 135);
      return;
    }
    const brow = v * Math.exp(-((Math.abs(u) - .52) ** 2) * 20);
    const chin = Math.max(0, 1 - Math.abs(row - 5) / 3);
    p.z += .017 * v ** 6 * chin + (row === 7 || row === 8 ? -.008 : row === 9 ? .003 : 0) * brow;
    p.y += .011 * v ** 4 * chin;
  });
  for (const d of [-1, 1]) {
    s.eye([.078 * d, .576, .243], [.043, .025, .011], "bronze", .002);
    s.curl([[.031 * d, .61, .246, 0], [.055 * d, .612, .245, .008],
      [.085 * d, .606, .235, .011], [.115 * d, .6, .217, .008], [.131 * d, .589, .194, 0]], ["#8895a2", 17], 6);
    s.loft([
      [.639, 0, 0, .138, .082], [.653, .047, .051, .136, .082],
      [.679, .044, .044, .137, .086], [.7, .035, .03, .128, .09],
      [.711, .015, .019, .122, .085], [.715, 0, 0, .119, .083],
    ], ["#8d7e77", 17.375], 11, (p, row, u, v) => { p.y += .004 * Math.sin(8 * u + v + row) * v; }, d);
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
          [.001, 0, 0], [.006, .02, .027], [.021, .022, .022],
          [.037, .016, .015], [.049, 0, 0],
        ], "#e0c49b", 7, p => { p.x += .122 + toe * .043; p.z += .137 - .013 * toe * toe - .31 * p.y; }, d);
      }
    });
    const arm = () => {
      s.loft([
        [.181, 0, 0, .181, .133], [.198, .041, .041, .177, .146],
        [.225, .054, .061, .163, .154], [.254, .061, .07, .143, .168],
        [.287, .059, .069, .108, .181], [.314, .056, .068, .084, .183], [.348, .062, .066, .077, .172],
        [.384, .058, .065, .066, .157], [.404, .046, .054, .063, .146],
        [.416, .034, .047, .062, .128], [.421, 0, 0, .057, .098],
      ], hide, 16, undefined, d);
      if (d > 0) for (let i = -1; i <= 1; i++) {
        s.loft([[.178, 0, 0], [.186, .012, .015], [.198, .014, .021], [.216, .013, .021], [.229, 0, 0]], hide, 8,
          p => { p.x += .139 + i * .024; p.z += .194 - .006 * i * i; });
      }
    };
    if (d > 0) s.limb([.157, .406, .116], 1.07, arm, "offer");
    else arm();
  }
  s.loft([
    [.192, 0, 0, .187, -.119], [.203, .019, .022, .189, -.118],
    [.221, .02, .024, .192, -.117], [.236, .014, .017, .197, -.115], [.244, 0, 0, .196, -.113],
  ], hide, 10);
  for (let i = -1; i <= 1; i++) {
    s.ball([-.14 + i * .007, .219 + .016 * i, .213], [.026, .011, .017], hide, [0, 0, -.27], 8);
  }
  s.tool(() => hammer(s));
}
