import { type Sculpt, Surface } from "./turn-rig";

const pearl: [string, number] = ["#fff1df", 1];

// One continuous profile from the short paws to the crown. The width of the opening
// follows the original front view, including the narrow bridge between face and chest.
function shell(s: Sculpt): void {
  const skin = new Surface();
  const crotch = Array.from({ length: 9 }, (_, i) => {
    const z = .021 * (i - 4);
    return skin.point(0, .048 + 2.81 * z * z, z);
  });
  const equator: number[] = [];
  for (const d of [1, -1]) {
    const start = skin.count;
    let lower = [skin.point(d * .073, 0, .018)];
    const paw = (height: number, rx: number, rz: number, forward: number, curl = 0) => {
      const ring = Array.from({ length: 30 }, (_, j) => {
        const a = (j - 4) * Math.PI / 15;
        const u = d * Math.sin(a), v = d * Math.cos(a);
        // Three round toes swell forward, with a narrow cleft on either side of the middle one.
        const front = Math.max(0, v) ** 3 * curl, toe = Math.abs(Math.cos(3 * Math.asin(Math.max(-1, Math.min(1, u * 1.12)))));
        return skin.point(d * .072 + u * rx + .085 * d * v * rz,
          height - .003 * front * (1 - toe), forward + rz * v + front * (.0095 * toe ** .6 - .0075));
      });
      skin.join(lower, ring);
      lower = ring;
    };
    paw(0, .041, .049, .017);
    paw(.008, .049, .061, .02, .56);
    paw(.021, .051, .064, .018, 1);
    paw(.036, .048, .056, .011, .54);
    paw(.046, .043, .047, .005);
    paw(.054, .043, .049, 0);
    const seam = d > 0 ? [...crotch].reverse() : crotch;
    const top = [seam[0]!];
    for (let j = 1; j < 22; j++) {
      const a = j * Math.PI / 22;
      top.push(skin.point(d * .106 * Math.sin(a), .065 - .005 * Math.sin(a), d * .088 * Math.cos(a)));
    }
    equator.push(...top);
    top.push(...seam.slice(1).reverse());
    skin.join(lower, top);
    skin.joints.push({ start, end: skin.count, joint: [d * .072, .093, 0], swing: d });
  }

  // Radii and forward lean are in world units. The last number is the half opening in front.
  const rings = [
    [.074, .126, .101, 0, -.076], [.093, .145, .113, 0, -.026], [.11, .156, .123, .001, .016],
    [.121, .161, .129, .003, .061], [.135, .168, .138, .004, .099],
    [.159, .175, .149, .004, .127], [.19, .178, .151, .004, .137],
    [.216, .174, .148, .004, .135], [.244, .165, .142, .004, .125],
    [.27, .15, .13, .004, .112], [.293, .133, .122, .004, .1],
    [.31, .115, .112, .005, .09], [.326, .105, .11, .006, .078],
    [.344, .112, .116, .007, .066], [.353, .131, .127, .008, .077],
    [.365, .152, .141, .008, .098], [.382, .173, .155, .009, .131],
    [.404, .188, .169, .009, .151], [.428, .197, .178, .009, .16],
    [.455, .2, .182, .009, .162], [.479, .201, .181, .009, .158],
    [.502, .199, .176, .007, .15], [.532, .194, .171, .004, .135],
    [.558, .187, .166, 0, .12], [.582, .174, .155, -.004, .098],
    [.604, .156, .142, -.007, .081], [.623, .141, .129, -.009, .056],
    [.639, .122, .11, -.01, .017], [.649, .105, .096, -.011, -.013],
    [.656, .093, .084, -.011, -.013], [.666, .066, .062, -.011, -.036],
    [.674, .037, .037, -.01, -.065],
  ] as const;
  const opening = Array<number>(skin.count).fill(0);
  let previous = equator, neck = 0;
  for (const [y, rx, rz, z, cut] of rings) {
    if (y === .326) neck = skin.count;
    const height = y - .015 * Math.min(1, Math.max(0, (y - .3) * 11));
    const curl = Math.exp(-((y - .633) ** 2) * 1257);
    const loop = equator.map((_, j) => {
      // Concentrate samples near the two fine lips. Keep enough points on the back for a smooth arc.
      const u = (j > 22 ? j - 44 : j) / 22;
      const a = Math.PI * u - .289 * Math.sin(Math.PI * u);
      const x = rx * Math.sin(a), v = Math.cos(a);
      const chip = (.018 * Math.sin(x * 47 - 1.76) + .146 * x) * curl;
      const dist = Math.min(cut + chip - Math.abs(x), rz * v - .025);
      const lip = Math.exp(-(((dist + .009) / .012) ** 2));
      const nose = Math.exp(-((y - .466) ** 2) * 522 - x * x * 176);
      const cheek = Math.exp(-((y - .446) ** 2) * 617 - ((Math.abs(x) - .101) ** 2) * 288);
      const relief = .004 * lip - .004 * Math.tanh(dist * 91) + (.015 * nose + .008 * cheek) * Math.max(v, 0);
      const i = skin.point(x, height, z + rz * v + relief * Math.max(0, v));
      opening[i] = Math.max(0, Math.min(1, .5 + dist * 4));
      return i;
    });
    skin.join(previous, loop);
    previous = loop;
  }
  skin.join(previous, [skin.point(0, .663, -.01)]);
  skin.joints.push({ start: neck, end: skin.count, joint: [0, .383, -.012], swing: 1, motion: "lean" });
  const mesh = s.skin(skin, ["#fff1e4", 6]);
  // The red channel is constant on porcelain. Use it for the signed distance to the lip.
  const paint = mesh.getAttribute("pigment");
  for (let i = 0; i < skin.count; i++) paint.setX(i, opening[i] ?? 0);
}

// A short ivory mantle folds towards the chin. Its lining shows only in profile.
function mantle(s: Sculpt): void {
  const front = new Surface(), lining = new Surface(), hem = new Surface();
  const point = (mesh: Surface, u: number, t: number, offset: number) => {
    const side = Math.abs(u);
    const edge = .954 - .626 * Math.sin(Math.min(1, t / .235) * 1.57) + .62 * t * t * (3 - 2 * t);
    const fold = Math.exp(-((side - 1) ** 2) * 84 - ((t - .165) ** 2) * 64);
    const a = Math.PI - u * (Math.PI - edge);
    const shoulder = Math.sin(Math.PI * t);
    // Broad waves with small chips bitten out of them, like the broken lip of a shell. The heels stay in view.
    const chips = .0042 * (Math.sin(37 * u + 2.1 * Math.sin(9 * u)) - 1) * Math.max(0, (t - .8) / .2);
    const scallop = .011 * Math.cos(7 * Math.PI * u) + .004 * Math.sin(4 * Math.PI * u) + chips;
    const gather = scallop * t * t;
    const width = .105 + .137 * t + .018 * shoulder + .55 * gather + offset;
    const depth = .137 + .041 * t + .015 * shoulder + gather + offset;
    const rise = side * side * (3 - 2 * side);
    // The back projects below the feet at 35 degrees unless the cloth clears the heels.
    const back = Math.exp(-((side / .38) ** 4));
    const y = .346 - t * (.22 - .046 * back - .111 * rise + scallop * t + .039 * Math.exp(-((side - .718) ** 2) * 21)) + offset;
    const collar = .016 * Math.exp(-((t - .36) ** 2) * 24 - ((1 - side) ** 2) * 84);
    return mesh.point(width * Math.sin(a), y - collar, (depth + .023 * t * (1 - back)) * Math.cos(a) - .015 * t + .019 * fold);
  };
  const arc = (mesh: Surface, t: number, offset: number) =>
    Array.from({ length: 65 }, (_, i) => point(mesh, i / 32 - 1 - .051 * Math.sin(Math.PI * i / 32), t, offset));
  const rows = [0, .085, .153, .202, .265, .378, .538, .716, .872, .967, 1];
  let upper = arc(front, 0, 0), inner = arc(lining, 0, -.005);
  for (const t of rows.slice(1)) {
    const lower = t < 1 ? arc(front, t, 0) : upper, inside = arc(lining, t, -.005);
    if (t < 1) front.join(upper, lower, false);
    lining.join(inside, inner, false);
    upper = lower;
    inner = inside;
  }
  hem.join(arc(hem, .967, 0), arc(hem, 1, 0), false);
  hem.join(arc(hem, 1, 0), arc(hem, 1, -.005), false);
  for (const d of [-1, 1]) {
    const along = rows.map(t => point(hem, d, t, 0));
    const back = rows.map(t => point(hem, d, t, -.005));
    if (d > 0) hem.join(back, along, false);
    else hem.join(along, back, false);
  }
  s.skin(front, ["#fff3e1", 8]);
  s.skin(lining, ["#f6c487", 8.25]);
  s.skin(hem, ["#f3d9a4", 4]);
}

export function player(s: Sculpt): void {
  shell(s);
  s.limb([0, .36, 0], 1, () => mantle(s), "drape");
  for (const d of [-1, 1]) {
    s.limb([0, .383, -.012], 1, () => {
      s.loft([
        [-.026, 0, 0], [-.019, .035, .029], [-.013, .044, .038], [-.004, .049, .041],
        [.006, .052, .043], [.017, .049, .042], [.026, .041, .035], [.033, .026, .023], [.037, 0, 0],
      ], pearl, 30, (p, _, _u, v) => {
        // A shallow bowl on the side that faces forward, inside a thick rolled rim.
        const bowl = Math.hypot(p.x / .034, (p.y - .007) / .024);
        p.z -= .009 * Math.max(0, v) * Math.max(0, 1 - bowl * bowl);
        p.set(.116 + .92 * p.x + .613 * p.y, .6315 + .91 * p.y - .57 * p.x, -.004 + 1.077 * p.z);
      }, d);
    }, "lean");
    s.limb([.119 * d, .308, 0], -.16 * d, () => {
      s.loft([
        [.135, 0, 0, .041, .182], [.138, .014, .019, .041, .182],
        [.148, .024, .029, .038, .183], [.171, .03, .038, .032, .18],
        [.208, .029, .035, .027, .169], [.238, .031, .037, .021, .151],
        [.27, .032, .038, .011, .128], [.302, .024, .033, .002, .11], [.317, 0, 0, 0, .086],
      ], ["#fff0df", 1.25], 16, undefined, d);
    });
  }
}
