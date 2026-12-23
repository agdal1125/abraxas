import { Color, MathUtils, Mesh, Uint8BufferAttribute, Vector3, type BufferGeometry } from "three";
import { Sculpt, Surface, turnMaterial } from "./turn-rig";

const { clamp, lerp, smoothstep } = MathUtils;
const brass: [string, number] = ["#df9c49", 4];
const bronze: [string, number] = ["#b5813f", 4];
const hide: [string, number] = ["#8497a8", 17];

// Join rows of points into one skin. The left side mirrors the right, including its winding.
function weave(rows: Vector3[][], side = 1, closed = true): Surface {
  const surface = new Surface();
  let last: number[] = [];
  for (const row of rows) {
    const next = row.map(p => surface.point(side * p.x, p.y, p.z));
    if (last.length) surface.join(last, next, closed);
    last = next;
  }
  if (side < 0) surface.indices.reverse();
  return surface;
}

// Colour each vertex without changing its finish.
function dye(mesh: BufferGeometry, tints: Color[]): void {
  const pigment = mesh.getAttribute("pigment");
  for (const [i, { r, g, b }] of tints.entries()) pigment.setXYZ(i, r, g, b);
}

// Split shared corners so stone and forged metal keep flat planes and hard edges.
function chisel(s: Sculpt, source: Surface, paint: [string, number], tone: (face: number) => number = () => 1): void {
  const cut = new Surface(), base = new Color(paint[0]);
  for (const i of source.indices) {
    cut.indices.push(cut.point(source.vertices[3 * i]!, source.vertices[3 * i + 1]!, source.vertices[3 * i + 2]!));
  }
  dye(s.skin(cut, paint), cut.indices.map(i => base.clone().multiplyScalar(tone(Math.floor(i / 3)))));
}

// A tapered finger bends in the plane across its axis and ends in a single point.
function digit(s: Sculpt, path: [number, number, number, number][], axis: Vector3): void {
  const points = path.map(([x, y, z]) => new Vector3(x, y, z));
  s.skin(weave(points.map((p, i) => {
    const r = path[i]![3];
    if (!r) return [p];
    const tangent = points[Math.min(i + 1, points.length - 1)]!.clone().sub(points[Math.max(i - 1, 0)]!).normalize();
    const side = axis.clone().cross(tangent).normalize(), up = tangent.clone().cross(side);
    return Array.from({ length: 6 }, (_, j) => p.clone()
      .addScaledVector(side, r * Math.cos(j * Math.PI / 3)).addScaledVector(up, r * Math.sin(j * Math.PI / 3)));
  })), hide);
}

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
  // Both flanks are cut to the plane of the winding mechanism, so no stone or wire can rise through its dial.
  const seat = (p: Vector3, inset = .004) => {
    const face = .27 + .3 * (p.z + .127) - inset;
    return p.setX(clamp(p.x, -face, face));
  };
  // The lining carries a sliver of enamel between the stones and the shoulders.
  // It then rolls forward into a stiff neck guard, whose inner edge ends inside the nape and closes the shell.
  // The outer row ends inside the hollow stones, past the sunken joints, so no background shows between them.
  const lining = weave([section(.96, .035),section(.64, .02), section(.56, -.016), section(.44, .004)]);
  const leather = ["#8a5a3e", "#8a5a3e", "#ab7850", "#7a4f39"].map(c => new Color(c));
  dye(s.skin(lining, ["#8a5a3e", 13.25]), leather.flatMap(c => outline.map(() => c)));

  // Sixteen hewn stones. Neighbours meet at the same sunken joint, so there is no gap to fill.
  const stones = new Surface();
  const lip = [[.925, .135], [.99, .128], [1.045, .085], [1.025, .036], [.95, .012], [.8, .03]] as const;
  for (let i = 0; i < 16; i++) {
    const a = outline[i]!, b = outline[(i + 1) % 16]!, chip = ((i * 5) % 7 - 3) * .004;
    let last: number[] = [];
    for (const [size, depth] of lip) {
      const row = [0, .1, .9, 1].map(t => {
        const joint = t === 0 || t === 1;
        const k = joint ? .93 + (size - .93) * .74 : size > .93 ? size + chip : size;
        const x = lerp(a[0], b[0], t) * k, h = (lerp(a[1], b[1], t) - .36) * k;
        const p = seat(new Vector3(x, .36 + h, .25 * h - (joint ? .072 + (depth - .072) * .8 : depth)), joint ? .004 : 0);
        return stones.point(p.x, p.y, p.z);
      });
      if (last.length) stones.join(last, row, false);
      last = row;
    }
  }
  chisel(s, stones, ["#a2714e", 17.375], face => {
    const tone = .88 + ((Math.floor(face / 30) * 5) % 7) * .035;
    return Math.floor(face % 6 / 2) === 1 ? tone : tone * .68;
  });
  // A drawn bronze wire seats the glass in the stone.
  s.skin(weave([section(.9, .15), section(.93, .16), section(.96, .128)].map(row => row.map(p => seat(p)))), bronze);

  // Irregular cut glass. Broad planes and a flattened crown keep the shell from reading as a ball.
  const dome = (x: number, y: number) => {
    const r = Math.hypot(x / .27, (y - .36) / .242) / .97;
    return .25 * (y - .36) - .112 - .178 * Math.sqrt(Math.max(0, 1 - r * r));
  };
  const node = ([degrees, r, lift]: readonly [number, number, number]) => {
    const a = degrees * Math.PI / 180, x = .27 * r * Math.cos(a), y = .36 + .242 * r * Math.sin(a);
    return new Vector3(x, y, dome(x, y) - lift);
  };
  const outer = section(.97, .118).map(p => seat(p));
  const m = ([[4, .77, .003], [41, .81, -.002], [93, .79, .004], [130, .77, -.003],
    [181, .8, .002], [221, .84, .003], [274, .71, -.002], [322, .8, .004]] as const).map(node);
  const b = ([[12, .39, 0], [78, .36, .005], [137, .42, -.002], [211, .37, .003], [287, .4, -.003]] as const).map(node);
  const plates = [
    [...b].reverse(),
    [b[0]!, b[1]!, m[2]!, m[1]!, m[0]!], [b[1]!, b[2]!, m[3]!, m[2]!],
    [b[2]!, b[3]!, m[5]!, m[4]!, m[3]!], [b[3]!, b[4]!, m[6]!, m[5]!],
    [b[4]!, b[0]!, m[0]!, m[7]!, m[6]!],
    ...m.map((p, i) => [p, m[(i + 1) % 8]!, outer[(2 * i + 2) % 16]!, outer[2 * i + 1]!, outer[2 * i]!]),
  ];
  const glass = new Surface(), bevel = new Surface(), tints: Color[] = [];
  const teal = ["#087f79", "#0b6d7c", "#17948a", "#0a6468", "#3f94a0", "#0d8478", "#6a93a8"].map(c => new Color(c));
  for (const [i, corners] of plates.entries()) {
    // An off-centre apex breaks each plate into planes of different sizes.
    const apex = new Vector3();
    let total = 0;
    for (const [k, p] of corners.entries()) {
      const weight = 1 + ((3 * i + 2 * k) % 5) * .35;
      apex.addScaledVector(p, weight);
      total += weight;
    }
    apex.divideScalar(total);
    apex.z = lerp(apex.z, dome(apex.x, apex.y), .55) - .003;
    const axis = apex.clone().sub(new Vector3(0, .36, -.063)).normalize();
    const upper = corners.map(p => p.clone().lerp(apex, .075).addScaledVector(axis, .0045));
    bevel.join(corners.map(p => bevel.point(p.x, p.y, p.z)), upper.map(p => bevel.point(p.x, p.y, p.z)));
    apex.addScaledVector(axis, .0045);
    for (const [k, p] of upper.entries()) {
      for (const q of [p, upper[(k + 1) % upper.length]!, apex]) {
        glass.indices.push(glass.point(q.x, q.y, q.z));
        tints.push(teal[(2 * i + 3 * k) % teal.length]!);
      }
    }
  }
  dye(s.skin(glass, ["#087f79", 9]), tints);
  s.skin(bevel, ["#2ba294", 9.125]);
  // Raised studs sit on the knots of the painted constellation.
  for (const [x, y, r] of [[-.151, .244, .008], [-.092, .326, .006], [-.123, .414, .009],
    [.002, .486, .007], [.1, .436, .006], [.15, .27, .009], [.04, .231, .006]] as const) {
    s.loft([[-.012, r, r], [.004, r, r], [.009, 0, 0]], bronze, 6,
      p => { p.set(x + p.x, y + p.z, dome(x, y) - p.y); });
  }
  for (const [x, y] of [[.2025, .485], [-.2025, .485], [.2205, .236], [-.2205, .236]] as const) {
    s.loft([[0, .013, .015], [.004, 0, 0]], bronze, 8, (p, _, u) => {
      const arm = Math.abs(u) > .6 && Math.abs(u) < .8 ? .34 : 1;
      const dy = -p.z * arm;
      p.set(x + p.x * arm, y + dy, .25 * (y + dy - .36) - .015 + p.y);
    });
  }

  for (const d of [-1, 1]) {
    // The winding mechanism sits on the cut stones, above a suspended bell. Its drum runs down into stone and glass.
    // The painted teeth are fixed to this centre. A shallow well keeps them in view from the raised camera.
    const axis = (p: Vector3) => p.set(p.y + .3 * p.z, .344 - p.x, p.z - .127);
    s.loft([[.215, .084, .081], [.281, .086, .083]], bronze, 18, axis, d);
    s.loft([[.281, .086, .083], [.291, .081, .078], [.291, .071, .069], [.278, .065, .063]], bronze, 18, axis, d);
    s.loft([[.28, .067, .065], [.28, 0, 0]], ["#392630", 9.25], 18, axis, d);
    const cog = (x: number) => Array.from({ length: 20 }, (_, j) => {
      const a = j * Math.PI / 10, r = j % 2 ? .036 : .028;
      return axis(new Vector3(r * Math.sin(a), x, r * Math.cos(a)));
    });
    chisel(s, weave([cog(.278), cog(.288), [axis(new Vector3(0, .288, 0))]], d), bronze);
    s.loft([[.287, .014, .014], [.297, .011, .011], [.3, 0, 0]], brass, 6, axis, d);
    s.limb([.262 * d, .246, -.092], 1, () => {
      const hang = (p: Vector3) => { p.x += .262; p.z -= .092; };
      s.loft([
        [.121, 0, 0], [.126, .011, .011], [.138, .007, .007], [.146, .026, .026],
        [.137, .037, .037], [.15, .032, .032], [.176, .025, .025], [.193, .018, .018],
        [.199, .007, .007], [.21, .006, .006],
      ], bronze, 12, hang, d);
      // The strap runs up between the stones and holds the crown of the bell.
      s.loft([[.2, .011, .007], [.262, .011, .007]], "#6a4530", 6, hang, d);
    }, "lean");
  }
}

// The grip, the haft and the head share one axis.
const haft = new Vector3(.371, .929, 0), across = new Vector3(.929, -.371, 0);
const grip = (along: number, side: number, forward: number) => new Vector3(-.134, .222, .211 + forward)
  .addScaledVector(haft, along).addScaledVector(across, side);

function hammer(s: Sculpt): void {
  s.taper([-.1303, .2313, .211], .0115, .0155, .245, 1, "#76462f", [0, 0, -.38], 8);
  // A squared block with chamfers and flared striking faces.
  const slab = (t: number, k: number) => ([[-.026, .034], [.026, .034], [.034, .026], [.034, -.026],
    [.026, -.034], [-.026, -.034], [-.034, -.026], [-.034, .026]] as const)
    .map(([a, z]) => grip(.0927 + a * k, -t, z * k));
  chisel(s, weave([
    [grip(.0927, .066, 0)], slab(-.066, .88), slab(-.057, 1.04), slab(-.04, .96),
    slab(.04, .96), slab(.057, 1.04), slab(.066, .88), [grip(.0927, -.066, 0)],
  ]), ["#86644f", 13]);
  s.loft([[-.004, .012, .012], [.004, .011, .011], [.009, 0, 0]], bronze, 8,
    p => { p.set(-.102 + p.x, .309 - p.z, .243 + p.y); });
}

// Height, half width, then the depth in front of and behind the ear line.
const skull = [
  [.424, .07, .07, .075], [.44, .118, .106, .098], [.462, .146, .126, .108],
  [.484, .161, .136, .113], [.5, .1665, .139, .115], [.514, .169, .14, .117],
  [.527, .17, .14, .119], [.538, .17, .1395, .12], [.548, .1692, .139, .121],
  [.558, .168, .1375, .122], [.57, .166, .1355, .123], [.584, .163, .131, .123],
  [.6, .159, .124, .122], [.618, .152, .114, .12], [.638, .139, .099, .113],
  [.658, .117, .078, .098], [.674, .082, .05, .072], [.683, .04, .022, .036],
] as const;
const swell = (v: number, centre: number, width: number) => Math.exp(-(((v - centre) / width) ** 2));

// A blunt beak, full cheeks and a level brow, modelled in the skin of the head.
function relief(x: number, y: number): number {
  const socket = Math.max(0, 1 - ((x - .077) / .042) ** 2 - ((y - .577) / .034) ** 2);
  return .02 * swell(x, 0, .052) * swell(y, .522, .027)
    + .012 * swell(x, 0, .026) * swell(y, .548, .0125)
    + .006 * swell(x, 0, .045) * swell(y, .478, .014)
    + .009 * swell(x, .095, .042) * swell(y, .538, .022)
    + .006 * swell(x, .078, .046) * swell(y, .618, .014)
    - .0045 * swell(y, .514, .0065) * (1 - smoothstep(x, .045, .075))
    - .012 * socket;
}

// Find the skin between two courses, so the mouth and nostrils lie on it.
function skin(x: number, y: number): number {
  const k = Math.max(1, skull.findIndex(row => row[0] >= y));
  const low = skull[k - 1]!, high = skull[k]!, t = (y - low[0]) / (high[0] - low[0]);
  const width = lerp(low[1], high[1], t), depth = lerp(low[2], high[2], t);
  return .13 + depth * Math.max(0, 1 - (x / width) ** 2) ** .4 + relief(Math.abs(x), y);
}

function head(s: Sculpt): void {
  // Two thirds of the columns describe the face. The nape needs far fewer.
  const angles = Array.from({ length: 40 }, (_, j) => Math.PI / 180
    * (j < 14 ? j * 84 / 13 : j < 27 ? 84 + (j - 13) * 192 / 14 : 360 - (40 - j) * 84 / 13));
  const surface = weave([[new Vector3(0, .416, .14)], ...skull.map(([y, width, front, back]) => angles.map(a => {
    const x = width * Math.sin(a), c = Math.cos(a);
    const z = Math.sign(c) * Math.abs(c) ** .8 * (c > 0 ? front : back);
    return new Vector3(x, y, .13 + z + relief(Math.abs(x), y) * Math.min(1, Math.max(0, 3 * c)));
  })), [new Vector3(0, .687, .127)]]);
  const slate = new Color(hide[0]), pale = new Color("#b4ada3"), dusk = new Color("#56617a"), crown = new Color("#75889c");
  const tints: Color[] = [];
  for (let i = 0; i < surface.vertices.length; i += 3) {
    const x = Math.abs(surface.vertices[i]!), y = surface.vertices[i + 1]!, z = surface.vertices[i + 2]!;
    tints.push(slate.clone().lerp(crown, .45 * smoothstep(y, .6, .68))
      .lerp(pale, .5 * swell(x, 0, .062) * swell(y, .522, .032) * smoothstep(z, .19, .25))
      .lerp(dusk, .45 * swell(x, .077, .05) * swell(y, .582, .032) * smoothstep(z, .16, .22)));
  }
  dye(s.skin(surface, hide), tints);

  // The closed mouth stays level, with a small dip at the beak.
  const mouth = [-1, 1].map(edge => Array.from({ length: 13 }, (_, i) => {
    const x = (i - 6) * .0095;
    const y = .5125 + .003 * (1 - swell(x, 0, .014)) + edge * (.0022 - .0014 * (x / .057) ** 2);
    return new Vector3(x, y, skin(x, y) + .0016);
  }));
  s.skin(weave(mouth, 1, false), "#2b232b");
  for (const d of [-1, 1]) {
    const nostril = Array.from({ length: 6 }, (_, j) => {
      const a = j * Math.PI / 3, x = .0155 + .0042 * Math.cos(a), y = .5485 + .0027 * Math.sin(a) + .0012 * Math.cos(a);
      return new Vector3(x, y, skin(x, y) + .0014);
    });
    s.skin(weave([nostril, [new Vector3(.0155, .5485, skin(.0155, .5485) + .0014)]], d), "#2b232b");
    gaze(s, d);

    // Weathered mineral horns, broken into flat planes and rooted in the brow.
    const horn = ([[.622, .036, .036, .15, .084], [.646, .044, .044, .158, .088], [.672, .045, .043, .163, .091],
      [.695, .036, .034, .163, .092], [.71, .019, .019, .161, .091]] as const).map(([y, rx, rz, z, x], row) =>
      Array.from({ length: 11 }, (_, j) => {
        const a = j * 2 * Math.PI / 11, k = .93 + .013 * ((7 * j + 5 * row) % 11);
        return new Vector3(x + k * rx * Math.sin(a), y + .0013 * ((5 * j + 3 * row) % 7 - 3), z + k * rz * Math.cos(a));
      }));
    chisel(s, weave([...horn, [new Vector3(.089, .717, .16)]], d), ["#8f8984", 17.375],
      face => .86 + .035 * ((face * 5) % 8));
  }
}

// Only the visible cap of the eye is modelled. The iris stays round inside a wider opening.
function gaze(s: Sculpt, d: number): void {
  // These axes match the direction in which the shared blink closes a lens.
  const place = (e: number, f: number, h: number) => new Vector3(
    .077 + .932 * e - .141 * f + .333 * h, .577 + .921 * f + .389 * h, .2507 - .3616 * e - .363 * f + .859 * h);
  const opening = (degrees: number) => {
    const c = Math.cos(degrees * Math.PI / 180), n = Math.sin(degrees * Math.PI / 180);
    return { c, n, e: .042 * c, f: .0015 * c + (n > 0 ? .0255 * n ** .9 : -.0285 * (-n) ** 1.05) };
  };
  // Horizontal iris coordinates slow down over the white of the eye.
  const stops = [[0, 0], [.0139, .38], [.026, .72], [.0378, .86], [.0421, .97]] as const;
  const spread = (e: number) => {
    const k = Math.max(1, stops.findIndex(stop => stop[0] >= Math.abs(e)));
    const low = stops[k - 1]!, high = stops[k]!;
    return Math.sign(e) * lerp(low[1], high[1], (Math.abs(e) - low[0]) / (high[0] - low[0]));
  };
  const iris: [number, number][] = [];
  const lens = weave([0, .33, .62, .9, 1].map(r => Array.from({ length: r ? 18 : 1 }, (_, j) => {
    const { e, f } = opening(-20 * j);
    iris.push([.5 + .5 * d * spread(r * e), .5 + .5 * r * f / .0305]);
    return place(r * e, r * f, .008 - .0115 * r * r);
  })), d);
  const glass = s.skin(lens, ["#ffffff", 23]).getAttribute("pigment");
  for (const [i, [x, y]] of iris.entries()) glass.setXYZW(i, x, y, .0305, 23);

  // A weighted upper lid. Its free edge travels with the lens and its root stays in the brow.
  const lids = ["#28242d", "#4b5462", "#7c8d9e", "#7a8b9d"].map(c => new Color(c));
  const tints: Color[] = [], drops: number[] = [];
  const upper = weave(([[-.001, -.0035, .0035, .004, 1], [.001, .001, .006, .006, 1],
    [.007, .007, .0065, .011, .55], [.014, .017, -.004, .012, 0]] as const).map(([out, up, h, fall, close], row) =>
    Array.from({ length: 13 }, (_, j) => {
      const { c, n, e, f } = opening(190 - j * 200 / 12), y = f + n * up;
      tints.push(lids[row]!);
      drops.push(close * Math.max(0, y));
      return place(e + c * out, y, h - fall * c * c);
    })), d, false);
  const lid = s.skin(upper, ["#7c8d9e", .25]);
  dye(lid, tints);
  // Matte codes from .25 carry the distance to the line of closure.
  for (const [i, drop] of drops.entries()) lid.getAttribute("pigment").setW(i, .25 + drop);

  const shades: Color[] = [];
  const lower = weave(([[0, -.0015, .001, .003], [.004, .005, .003, .008], [.012, .015, -.012, .006]] as const)
    .map(([out, down, h, fall], row) => Array.from({ length: 11 }, (_, j) => {
      const { c, n, e, f } = opening(-8 - j * 16.4);
      shades.push(lids[row + 1]!);
      return place(e + c * out, f + n * down, h - fall * c * c);
    })), d, false);
  dye(s.skin(lower, "#7c8d9e"), shades);
}

// Cushioned plates follow the same rising seams as the plastron finish.
function plastron(s: Sculpt): void {
  const courses = [
    [.116, .062, .128, 1], [.132, .088, .15, 0], [.158, .118, .172, 0], [.19, .14, .181, 1],
    [.222, .153, .193, 0], [.255, .16, .191, 1], [.287, .163, .197, 0], [.32, .162, .191, 1],
    [.352, .156, .191, 0], [.385, .145, .18, 1], [.405, .132, .172, 0], [.418, .118, .15, 1],
  ] as const;
  const ivory = new Color("#ddb47c"), seam = new Color("#bd8f5c"), tints: Color[] = [];
  const arc = 78 * Math.PI / 180, end = Math.cos(arc);
  // The sheet tucks under the arms at both edges.
  const sheet = weave(courses.map(([y, width, front, groove]) =>
    [-1, -.87, -.62, -.34, -.08, 0, .08, .34, .62, .87, 1].map(t => {
      const x = width * Math.sin(t * arc) / Math.sin(arc);
      const bulge = (Math.cos(t * arc) - end) / (1 - end);
      tints.push(groove || t === 0 ? seam : ivory);
      return new Vector3(x, y + .29 * Math.abs(x), .07 + (front - .07) * bulge - (t === 0 ? .003 : 0));
    })), 1, false);
  dye(s.skin(sheet, ["#ddb47c", 17.25]), tints);
}

// The columns gather on the flanks, since the plastron and the shell hide the front and the back.
// Rows sit on the visible skin between hip, arm and lining, so buried corners cannot darken it.
function torso(s: Sculpt): void {
  // Degrees from the front, then the share of the flank's swell.
  const half = [[0, 0], [50, 0], [66, 0], [80, .55], [92, 1], [104, 1], [116, .8], [140, .2], [180, 0]] as const;
  const columns = [...half.map(([a, k]) => [a, k, 1] as const),
    ...half.slice(1, -1).reverse().map(([a, k]) => [a, k, -1] as const)];
  // Height, half width, depth in front and behind, centre, then the swell over the ribs and shoulder blades.
  const rows = [
    [.14, .118, .104, .104, .02, 0], [.205, .1705, .132, .132, .02, .004],
    [.232, .173, .1305, .1305, .019, .008], [.258, .1753, .1294, .1294, .018, .01],
    [.286, .1778, .128, .128, .017, .013], [.318, .178, .1265, .1265, .0174, .018],
    [.352, .1706, .1244, .1244, .0234, .022], [.388, .1625, .122, .122, .0297, .022],
    [.425, .12, .101, .11, .0615, .022], [.472, .104, .1, .108, .105, .004],
  ] as const;
  s.skin(weave([[new Vector3(0, .118, .02)], ...rows.map(([y, width, front, back, centre, swollen]) =>
    columns.map(([degrees, share, side]) => {
      const a = degrees * Math.PI / 180, c = Math.cos(a);
      // Shallow skin folds climb towards the back between the hip and the armpit.
      const fold = y > .21 && y < .36 ? .004 * Math.cos(110 * (y - .286) + 2 * (a - 1.71)) : 0;
      return new Vector3(side * (width + share * (swollen + fold)) * Math.sin(a), y, centre + c * (c > 0 ? front : back));
    }))]), hide);
}

export function tors(s: Sculpt): void {
  carapace(s);
  torso(s);
  s.loft([
    [.073, 0, 0, -.172], [.102, .024, .026, -.163], [.143, .046, .047, -.135], [.185, .044, .046, -.112],
  ], hide, 10);
  plastron(s);
  head(s);

  for (const d of [-1, 1]) {
    // Heavy pillars. The front of the sole divides into three toes that carry the weight.
    s.limb([d * .11, .204, .023], d, () => {
      s.loft([
        [0, .074, .082, .044, .122], [.01, .084, .094, .046, .122], [.03, .085, .094, .045, .122],
        [.054, .076, .08, .034, .12], [.085, .071, .071, .022, .118], [.125, .075, .078, .018, .113],
        [.165, .083, .088, .016, .104], [.205, .082, .09, .014, .094], [.242, .066, .074, .012, .082],
      ], hide, 20, (p, row, u, v) => {
        const step = Math.abs(Math.round(Math.atan2(u, v) * 10 / Math.PI));
        if (row > 2 || step > 3) return;
        const lobe = (step % 2 ? -.007 : .008) * (row === 2 ? .6 : 1);
        p.x += u * lobe;
        p.z += v * lobe;
      }, d);
      for (const a of [-Math.PI / 5, 0, Math.PI / 5]) {
        s.loft([[.002, .012, .01], [.015, .013, .011], [.028, .009, .007], [.035, 0, 0]], "#a99e98", 5,
          p => { p.x += .122 + .09 * Math.sin(a); p.z += .043 + .1 * Math.cos(a) - .3 * p.y; }, d);
      }
    });
    const arm = () => {
      // The empty hand hangs forward. The other closes behind the haft of the hammer.
      s.loft([
        ...(d > 0 ? [
          [.178, 0, 0, .178, .134], [.19, .033, .025, .178, .139], [.212, .046, .038, .171, .147],
          [.24, .048, .052, .158, .158], [.268, .047, .053, .136, .172],
        ] : [
          [.18, 0, 0, .15, .14], [.188, .03, .03, .153, .142], [.208, .042, .042, .156, .147],
          [.234, .045, .045, .154, .153], [.264, .045, .049, .138, .167],
        ]) as [number, number, number, number, number][],
        // The deltoid closes as a dome that leans under the plastron. Each loop turns further than the last,
        // so neither the hanging nor the lifted arm shows a flat cap. The offer pivot stays inside the skin.
        [.298, .053, .06, .108, .182], [.335, .0615, .068, .084, .181], [.372, .06, .068, .073, .1675],
        [.404, .0485, .059, .066, .15], [.427, .035, .04, .061, .136], [.441, 0, 0, .056, .124],
      ], hide, 16, undefined, d);
      if (d < 0) return;
      for (let i = -1; i <= 1; i++) {
        const x = .139 + .024 * i, z = -.006 * i * i;
        digit(s, [[x, .222, .196 + z, .014], [x, .202, .208 + z, .0145],
          [x, .185, .205 + z, .0125], [x, .176, .194 + z, 0]], new Vector3(1, 0, 0));
      }
      digit(s, [[.11, .228, .18, .014], [.101, .207, .192, .0125], [.107, .19, .199, 0]], new Vector3(0, 0, 1));
    };
    if (d > 0) s.limb([.157, .406, .116], 1.07, arm, "offer");
    else arm();
  }
  // Three fingers wrap in front of the haft, and the thumb closes over them.
  const wrap = (along: number, path: [number, number, number][]) => digit(s, path.map(([side, forward, r]) => {
    const p = grip(along, side, forward);
    return [p.x, p.y, p.z, r];
  }), haft);
  for (const along of [-.021, 0, .021]) {
    wrap(along, [[-.03, -.022, .013], [-.0255, .004, .013], [-.013, .022, .0125],
      [.007, .025, .0115], [.022, .012, .009], [.024, -.003, 0]]);
  }
  wrap(.04, [[-.015, -.045, .013], [.018, -.024, .0135], [.0245, 0, .0125], [.012, .02, .011], [-.006, .025, 0]]);
  s.tool(() => hammer(s));
}
