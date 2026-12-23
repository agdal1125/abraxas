import { Surface, type Sculpt } from "./turn-rig";

type XYZ = [number, number, number];
type Row = [height: number, halfWidth: number, halfDepth: number, forward: number];

const flesh = "#d18b62";
const skin: [string, number] = [flesh, 7.25];
const gold: [string, number] = ["#d98439", 4];
const foil: [string, number] = ["#ebaf5b", 4];
const turquoise: [string, number] = ["#3f8ea3", 1.25];
const cord = "#76482f";
const leather = "#87502f";

const cross = (a: XYZ, b: XYZ): XYZ =>
  [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const along = (a: XYZ, b: XYZ, t: number): XYZ => [a[0] + b[0] * t, a[1] + b[1] * t, a[2] + b[2] * t];
const unit = (a: XYZ): XYZ => {
  const k = 1 / (Math.hypot(...a) || 1);
  return [a[0] * k, a[1] * k, a[2] * k];
};

const dot = (a: XYZ, b: XYZ): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// A round cord through the given points, one ring per point. Its ends are open, so bury them.
function cordage(s: Sculpt, path: [number, number, number, number][], paint: string | [string, number], sides = 3): void {
  const surface = new Surface();
  let normal: XYZ = [0, 0, 0], previous: number[] = [];
  path.forEach(([x, y, z, r], i) => {
    const a = path[Math.max(0, i - 1)]!, b = path[Math.min(path.length - 1, i + 1)]!;
    const onward = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
    if (!i) normal = cross(onward, Math.abs(onward[1]) > .8 ? [1, 0, 0] : [0, 1, 0]);
    // Carry the frame along the path so the cord never twists.
    normal = unit(along(normal, onward, -dot(normal, onward)));
    const side = cross(onward, normal);
    const ring = Array.from({ length: sides }, (_, j) => {
      const angle = 2 * Math.PI * j / sides;
      return surface.point(...along(along([x, y, z], normal, r * Math.cos(angle)), side, r * Math.sin(angle)));
    });
    if (i) surface.join(previous, ring);
    previous = ring;
  });
  s.skin(surface, paint);
}

// A flat strap with turned edges. Its open underside always lies against the body, shell or map.
function strap(s: Sculpt, path: { at: XYZ; out: XYZ }[], width: number): void {
  const surface = new Surface();
  let previous: number[] = [];
  path.forEach(({ at, out }, i) => {
    const a = path[Math.max(0, i - 1)]!.at, b = path[Math.min(path.length - 1, i + 1)]!.at;
    const side = unit(cross(along(b, a, -1), out));
    // Deep edges stay buried where the strap bridges a gather in the shell.
    const ring = ([[-1, -.011], [-.76, .002], [.76, .002], [1, -.011]] as [number, number][])
      .map(([across, height]) => surface.point(...along(along(at, side, across * width), out, height)));
    if (i) surface.join(previous, ring, false);
    previous = ring;
  });
  s.skin(surface, leather);
}

// A thick, folded tab with a closed section. Its edges can sink into the shell where it crosses a gather.
function tab(s: Sculpt, path: { at: XYZ; out: XYZ; width: number; sink: number }[]): void {
  const surface = new Surface();
  let previous: number[] = [];
  path.forEach(({ at, out, width, sink }, i) => {
    const a = path[Math.max(0, i - 1)]!.at, b = path[Math.min(path.length - 1, i + 1)]!.at;
    const onward = unit(along(b, a, -1)), side = unit(cross(onward, out)), up = cross(side, onward);
    const ring = ([[-1, -sink], [-.78, .003], [.78, .003], [1, -sink]] as [number, number][])
      .map(([across, height]) => surface.point(...along(along(at, side, across * width), up, height)));
    if (i) surface.join(previous, ring);
    previous = ring;
  });
  s.skin(surface, leather);
}

// The coil is counted in turns, from its lip (0) to its eye (almost 3).
// One turn's outer edge is the next turn's groove, so mesh rows run along the crease instead of across it.
const reach = (n: number): number => n < 3 ? .245 * Math.cos(Math.max(0, n) * Math.PI / 6) ** 1.6 : 0;

// Narrow gathers between broad, soft panels.
function gather(n: number): number {
  const k = n * (n <= 1 ? 12 : 8);
  const depth = n <= 1 ? .011 : .007 * Math.max(0, Math.min(1, (2.1 - n) * 2));
  return depth * (.72 + .28 * Math.sin(4 * Math.round(k))) * (1 - Math.abs(Math.sin(Math.PI * k))) ** 1.5;
}

// Columns: 0-2 rise from the groove, 3 is the crest, 7 the silhouette, and 8-11 return behind the neck.
function section(n: number, hold = 1, pleat = 1): XYZ[] {
  const edge = reach(n), groove = reach(n + 1), width = edge - groove;
  const crest = -.2 - .026 * Math.min(Math.max(n, 0), 2) - .008 * Math.max(0, n - 2);
  const middle = n <= 1 ? -.1 : crest + .126 * Math.min(1, .3 + .7 * width / .114);
  const top = groove + .34 * width, fold = pleat * gather(n);
  const dip = .05 * Math.min(1, width / .1) * Math.min(1, groove / .06);
  const points: XYZ[] = [
    [.86 * groove, crest + dip, 0],
    [groove + .06 * width, crest + .56 * dip + .5 * fold, 0],
    [groove + .18 * width, crest + .16 * dip + .8 * fold, 0],
  ];
  for (const a of [0, .42, .82, 1.19, Math.PI / 2]) {
    points.push([top + (edge - top - fold) * Math.sin(a), middle + (crest - middle + fold) * Math.cos(a), 0]);
  }
  // The front is fuller than an ellipse, so the shell reaches the shoulders as well as the nape.
  for (const a of [.42, .84, 1.19, 1.52]) {
    // The gathers ease out towards the mouth, so no sharp pleat opens beside the shoulders.
    const ease = fold * Math.sqrt(Math.cos(a));
    points.push([.0735 + (edge - .0735 - ease) * Math.cos(a) ** .72, middle + (.022 - middle - ease) * Math.sin(a) ** .8,
      .12 * Math.sin(a) ** 2]);
  }
  return points.map(([radius, z, sweep]) => {
    const r = .147 + (radius - .147) * hold, a = -1.99 - 2 * Math.PI * n - sweep;
    return [r * Math.cos(a), .338 + r * Math.sin(a), -.09 + (z + .09) * hold];
  });
}

// Find a resting place and its outward normal, bridging the gathers.
function seat(n: number, column: number, lift: number): { at: XYZ; out: XYZ } {
  const on = (turn: number, c: number): XYZ => {
    const row = section(turn, 1, 0), i = Math.min(10, Math.floor(c));
    const a = row[i]!, b = row[i + 1]!;
    return along(a, along(b, a, -1), c - i);
  };
  const across = along(on(n, column + .2), on(n, column - .2), -1);
  const onward = along(on(n + .004, column), on(n - .004, column), -1);
  const out = unit(cross(across, onward));
  return { at: along(on(n, column), out, lift), out };
}

// Five-point foil. Appliqués need one face, hanging charms need two.
function emblem(s: Sculpt, at: XYZ, out: XYZ, size: number, both = false): void {
  const right = unit(cross(Math.abs(out[1]) > .9 ? [0, 0, -1] : [0, 1, 0], out)), up = cross(out, right);
  const star = new Surface();
  const place = (r: number, a: number, h: number): number => star.point(
    ...along(along(along(at, right, size * r * Math.sin(a)), up, size * r * Math.cos(a)), out, size * h));
  const rim = Array.from({ length: 10 }, (_, i) => place(i % 2 ? .47 : 1, i * Math.PI / 5, 0));
  const peak = place(0, 0, .3), back = both ? place(0, 0, -.3) : -1;
  rim.forEach((a, i) => {
    const b = rim[(i + 1) % 10]!;
    star.indices.push(peak, b, a);
    if (both) star.indices.push(back, a, b);
  });
  s.skin(star, foil);
}

function shell(s: Sculpt): void {
  const surface = new Surface(), tones: number[] = [];
  // The first three rows roll the lip under, until it is buried in the previous turn.
  const rows: [number, number][] = [[-.045, .42], [-.028, .86], [-.012, .985]];
  for (let i = 0; i <= 36; i++) rows.push([i / 36, 1]);
  for (let i = 1; i <= 24; i++) rows.push([1 + i / 24, 1]);
  for (let i = 1; i <= 9; i++) rows.push([2 + i * .85 / 9, 1]);
  const shade = [.42, .62, .86, 1.06, 1.12, 1.08, 1.02, 1, .99, .97, .95, .93];
  let previous: number[] = [];
  for (const [n, hold] of rows) {
    // Only the last turn is seen from the front.
    const points = section(n, hold).slice(0, n > 1 ? 8 : 12);
    const ring = points.map((p, column) => {
      tones.push(shade[column]! * (1 - 28 * gather(n)) * (.96 + .06 * Math.sin(n * 9)));
      return surface.point(...p);
    });
    if (previous.length) surface.join(previous.slice(0, ring.length), ring, false);
    previous = ring;
  }
  const pigment = s.skin(surface, "#7f3f63").getAttribute("pigment");
  tones.forEach((tone, i) => {
    pigment.setXYZ(i, pigment.getX(i) * tone, pigment.getY(i) * tone, pigment.getZ(i) * (.18 + .82 * tone));
  });
  // A pale, rolled lining covers the open edge of the coil, then dips softly towards the nape.
  // Its rim stands proud of the shell and its centre ends inside the body.
  s.loft([[.004, .127, .127], [.024, .121, .121], [.032, .106, .106], [.026, .084, .084], [.012, 0, 0]], "#a8627a", 20,
    p => { p.set(p.x, .338 - p.z, p.y); });

  // Couched gold threads join some of the stars.
  const thread = (stops: [number, number][]): void => {
    const path: [number, number, number, number][] = [];
    stops.forEach(([n, column], i) => {
      const before = stops[i - 1];
      for (let k = before ? 1 : 4; k <= 4; k++) {
        const t = 1 - k / 4, [m, c] = before ?? [n, column];
        path.push([...seat(n + (m - n) * t, column + (c - column) * t, .0012).at, .0018]);
      }
    });
    cordage(s, path, foil);
  };
  thread([[1.1875, 3.4], [1.3125, 5.2], [1.4375, 3.8], [1.5625, 5]]);
  thread([[.7083, 3.6], [.7917, 5], [.9583, 4]]);
  for (const [n, column, size] of [
    [1.1875, 3.4, .01], [1.3125, 5.2, .014], [1.4375, 3.8, .01], [1.5625, 5, .013],
    [.7083, 3.6, .012], [.7917, 5, .009], [.9583, 4, .012],
    [.2083, 4.6, .013], [.2917, 8.7, .016], [.125, 9.1, .011], [.7083, 8.6, .015], [.4583, 5.4, .012],
  ] as XYZ[]) {
    const { at, out } = seat(n, column, .0014);
    emblem(s, at, out, size);
  }

  // The map roll lies along the shoulder of the coil. All its bindings use the same axis.
  const rest = seat(.55, 7.4, .026), lean: XYZ = [-.743, .669, .34];
  const axis = unit(along(lean, rest.out, -dot(lean, rest.out))), side = cross(rest.out, axis);
  const roll = (profile: XYZ[], paint: string | [string, number]): void => {
    s.loft(profile, paint, 10, p => {
      p.set(...along(along(along(rest.at, rest.out, p.x), axis, p.y), side, p.z));
    });
  };
  roll([[-.088, 0, 0], [-.088, .027, .027], [-.083, .029, .029], [.084, .03, .03],
    [.09, .028, .028], [.088, .021, .021], [.07, .018, .018], [.068, 0, 0]], "#d8b78f");
  roll([[.071, .012, .012], [.096, .013, .013], [.094, .007, .007], [.072, 0, 0]], "#c49d74");
  roll([[-.03, .029, .029], [-.026, .0335, .0335], [-.002, .0335, .0335], [.002, .029, .029]], turquoise);
  // Two belts leave the groove, cross the map and return along the shell to the nape.
  for (const [n, y] of [[.517, .05], [.583, -.05]] as [number, number][]) {
    const on = (column: number) => seat(n, column, .0025);
    strap(s, [
      ...[1.2, 2, 3, 4, 5, 6.1 + 6 * y].map(on),
      ...[-1.75, -.96, -.31, .31, .96, 1.75].map(a => {
        const out = along(along([0, 0, 0], rest.out, Math.cos(a)), side, Math.sin(a));
        return { at: along(along(rest.at, axis, y), out, .0335), out };
      }),
      ...[8.45 + 7 * y, 9.2, 10, 10.9].map(on),
    ], .0085);
  }

  // A glazed gourd hangs from the lower belt, in front of the map.
  const gourd = seat(.62, 8.8, .017).at;
  s.loft([[-.029, 0, 0], [-.022, .013, .012], [-.006, .021, .018], [.01, .016, .014],
    [.02, .007, .007], [.027, .01, .01], [.029, 0, 0]], turquoise, 7,
  p => { p.set(...along(gourd, [p.x, p.y, p.z], 1)); });
  cordage(s, [[...seat(.583, 8.5, .004).at, .0038], [...seat(.6, 8.65, .01).at, .0038],
    [gourd[0], gourd[1] + .022, gourd[2], .0038]], cord);

  for (const d of [-1, 1]) {
    // The flame is painted at this height and distance from the centre.
    const h = .267 + d * .032, x = d * .251, z = -.05, eyelet = d < 0 ? .342 : .36, hoop = .012;
    // The cord comes out of the groove and ends under the back leaf of the tab.
    const [from, to] = d < 0 ? [.335, .188] : [.605, .665];
    cordage(s, Array.from({ length: 11 }, (_, i): [number, number, number, number] => {
      const t = i / 10;
      return [...seat(from + (to - from) * t ** (d < 0 ? 2.2 : .8), .8 + 4.8 * t, i < 10 ? .0035 : 0).at, .005];
    }), cord);
    // One wide tab lies over the front flank, folds through the eyelet and returns over the back flank.
    // Both roots end inside the shell, so the short span to the eyelet is held from either side.
    const leaf = (column: number, lift: number, width: number) => ({ ...seat(to, column, lift), width, sink: .011 });
    tab(s, [
      leaf(9.5, -.014, .0125), leaf(9, .0035, .0135), leaf(8, .0035, .0125),
      ...[80, 30, -22].map(degrees => {
        const a = degrees * Math.PI / 180, out: XYZ = [d * Math.cos(a), 0, Math.sin(a)];
        return { at: along([x - d * hoop, eyelet, z], out, .007), out, width: .0065, sink: .003 };
      }),
      leaf(7, .0035, .012), leaf(6, .0035, .0135), leaf(5.45, .0035, .0125), leaf(5, -.014, .0115),
    ]);
    for (const column of [8.5, 5.7]) s.ball(seat(to, column, .0065).at, [.0055, .0055, .0055], gold, undefined, 5);
    cordage(s, Array.from({ length: 9 }, (_, i): [number, number, number, number] => {
      const a = Math.PI * (1 + i / 4);
      return [x + hoop * Math.cos(a), eyelet + hoop * Math.sin(a), z, .0032];
    }), gold);
    s.limb([x, eyelet - hoop, z], .81, () => {
      cordage(s, [[x, eyelet - .009, z, .005], [x, (eyelet + h) / 2 + .01, z, .0042], [x, h + .026, z, .005]], cord);
      s.loft([
        [h - .014, 0, 0], [h - .014, .037, .037], [h - .007, .041, .041], [h + .005, .03, .03],
        [h + .017, .013, .013], [h + .025, .009, .009], [h + .03, 0, 0],
      ], gold, 8, p => { p.x += x; p.z += z; });
      s.taper([x, h - .04, z], .034, .027, .058, 1, ["#ffac47", 7.375], undefined, 8);
      s.taper([x, h - .07, z], .03, .027, .009, 1, gold, undefined, 8);
      // One gold filament joins the base to the star.
      s.taper([x, h - .088, z], .0024, .0024, .036, 1, foil, undefined, 4);
      emblem(s, [x, h - .115, z], [0, 0, 1], .016, true);
    }, "lean");
  }
}

// A low, broad face over a narrow neck and a belly that settles onto the hips.
// The first row is the pelvis. Below it, figure() divides the same skin into two legs.
const BODY: Row[] = [
  [.18, .109, .095, .067], [.212, .111, .097, .07], [.246, .102, .09, .071], [.282, .086, .077, .073], [.314, .069, .063, .078],
  [.342, .057, .054, .09], [.36, .062, .058, .105], [.376, .093, .081, .115], [.398, .119, .101, .122],
  [.426, .1335, .113, .1255], [.456, .135, .1165, .1255], [.488, .127, .112, .122], [.52, .109, .099, .117],
  [.547, .077, .071, .112], [.562, .04, .037, .109], [.567, 0, 0, .108],
];
const BODY_SIDES = 24;

// Cheeks, shallow sockets and a small rise at the mouth.
function relief(x: number, y: number): number {
  const u = Math.abs(x);
  return .006 * Math.exp(-(((u - .08) / .032) ** 2) - ((y - .41) / .024) ** 2)
    - .005 * Math.exp(-(((u - .062) / .034) ** 2) - ((y - .462) / .022) ** 2)
    + .006 * Math.exp(-((x / .027) ** 2) - ((y - .428) / .018) ** 2);
}

// Depth of the faceted front, so lids, brows and beads rest on the mesh rather than an ideal ellipse.
function front(x: number, y: number): number {
  let i = 1;
  while (i < BODY.length - 3 && BODY[i + 1]![0] < y) i++;
  const cut = ([height, rx, rz, z]: Row): number => {
    const step = 2 * Math.PI / BODY_SIDES, u = Math.min(1, Math.abs(x) / rx);
    const k = Math.min(BODY_SIDES / 4 - 1, Math.floor(Math.asin(u) / step));
    const depth = (j: number): number => {
      const v = Math.cos(j * step);
      return z + rz * v + relief(rx * Math.sin(j * step), height) * v * v;
    };
    const a = Math.sin(k * step), b = Math.sin((k + 1) * step);
    return depth(k) + (depth(k + 1) - depth(k)) * (u - a) / (b - a);
  };
  const lower = BODY[i]!, upper = BODY[i + 1]!, below = cut(lower);
  return below + (cut(upper) - below) * (y - lower[0]) / (upper[0] - lower[0]);
}

// The back is one skin with the belly. It swells into the shell from the hips to the nape,
// and fades out under the seat and behind the head.
function mantle(y: number): number {
  const ease = (from: number, to: number): number => {
    const t = Math.max(0, Math.min(1, (y - from) / (to - from)));
    return t * t * (3 - 2 * t);
  };
  return .048 * ease(.1, .16) * (1 - ease(.36, .43));
}

// Rows of one leg, from the sole up. Tilt raises the outer edge towards the hip and lowers the inseam.
const LEG: [height: number, tilt: number, halfWidth: number, halfDepth: number, forward: number, right: number][] = [
  [0, 0, .031, .045, .072, .065], [.007, 0, .036, .051, .073, .066], [.02, 0, .0345, .046, .07, .066],
  [.045, 0, .0285, .033, .058, .064], [.074, .006, .034, .0365, .0555, .0625], [.104, .017, .042, .046, .055, .0585],
];

// Head, belly, hips and legs are one welded skin. Separate shells would cross in a ragged line at the hip,
// and their buried vertices would drag baked occlusion into the visible flank.
function figure(s: Sculpt): void {
  const surface = new Surface();
  const legs = [-1, 1].map(d => {
    const start = surface.count, sole = surface.point(.066 * d, 0, .071);
    const rings = LEG.map(([y, tilt, rx, rz, z, x], row) => Array.from({ length: 16 }, (_, k) => {
      // Points 0 and 12 face the midline in front and behind, 6 is the outer thigh, and 14 the inseam.
      const a = (k - 2) * Math.PI / 8, u = Math.sin(a), v = Math.cos(a);
      let toe = 0;
      // A blunt front with three low swells. The lower rows share them, so the sole never splits.
      if (row < 3 && v > .6) toe = v < .8 ? .006 : v < .95 ? (row === 1 ? -.0045 : -.003) : 0;
      return surface.point(d * (x + rx * u), y + tilt * u, z + rz * v + toe);
    }));
    // Only these vertices swing. The weight is almost zero where they meet the outer hip.
    surface.joints.push({ start, end: surface.count, joint: [.059 * d, .162, .055], swing: d });
    return { d, sole, rings };
  });

  const around = (row: (side: number) => Row): number[] => Array.from({ length: BODY_SIDES }, (_, j) => {
    const a = j * 2 * Math.PI / BODY_SIDES, u = Math.sin(a), v = Math.cos(a), [y, rx, rz, z] = row(u * u);
    const swell = v < 0 ? mantle(y) * v * v : 0, x = rx * u;
    return surface.point(x * (1 + 4 * swell), y, z + rz * v - swell + (v > 0 ? relief(x, y) * v * v : 0));
  });
  // The leg line is low at the midline and climbs over each hip, like a fold in soft flesh.
  const groin = around(side => [.12 + .032 * side, .105, .07, .062]);
  const hips = around(side => [.15 + .016 * side, .108, .086, .065]);
  // Three points under the seat close the space between the legs.
  const saddle = ([[.112, .012], [.109, .055], [.113, .1]] as [number, number][]).map(([y, z]) => surface.point(0, y, z));

  for (const { d, sole, rings } of legs) {
    const from = surface.indices.length;
    const outer = Array.from({ length: 13 }, (_, j) => groin[(d * j + BODY_SIDES) % BODY_SIDES]!);
    let previous = [sole];
    for (const ring of [...rings, [...outer, ...saddle]]) {
      surface.join(previous, ring);
      previous = ring;
    }
    // Mirror the winding along with the points.
    if (d < 0) surface.indices.push(...surface.indices.splice(from).reverse());
  }
  surface.join(groin, hips);
  let previous = hips;
  for (const row of BODY) {
    const ring = row[1] ? around(() => row) : [surface.point(0, row[0], row[3])];
    surface.join(previous, ring);
    previous = ring;
  }

  // One finish runs from crown to toe, so no material boundary crosses the thigh.
  const pigment = s.skin(surface, [flesh, 7.125]).getAttribute("pigment");
  const ease = (from: number, to: number, value: number): number => {
    const t = Math.max(0, Math.min(1, (value - from) / (to - from)));
    return t * t * (3 - 2 * t);
  };
  for (let i = 0; i < surface.count; i++) {
    const x = Math.abs(surface.vertices[3 * i]!), y = surface.vertices[3 * i + 1]!, z = surface.vertices[3 * i + 2]!;
    // Match the warm feet of finish 7.25, and cancel this finish's pale chest where it would reach the toes.
    const warm = 1 - ease(0, .142, y);
    const chest = (1 - ease(.042, .095, x)) * ease(.088, .148, z) * (1 - ease(.085, .125, y));
    // Light returned by the thigh softens the occlusion under the shell and arm.
    const bounce = 1 + .16 * Math.exp(-(((y - .165) / .05) ** 2)) * ease(.05, .1, x) * (1 - ease(.06, .11, z));
    pigment.setXYZ(i, pigment.getX(i) * bounce + .357 * warm - .49 * chest,
      pigment.getY(i) * bounce + .123 * warm - .198 * chest, pigment.getZ(i) * bounce + .081 * warm - .144 * chest);
  }
}

// A place on the torso, at an angle measured from the front towards one side.
function rib(y: number, degrees: number, d: number): { at: XYZ; out: XYZ } {
  const i = BODY.findIndex(row => row[0] > y), a = BODY[i - 1]!, b = BODY[i]!, t = (y - a[0]) / (b[0] - a[0]);
  const u = Math.sin(degrees * Math.PI / 180), v = Math.cos(degrees * Math.PI / 180), rear = Math.min(0, v);
  // Interpolate between finished rows, as the mesh does.
  const on = ([height, rx, rz, z]: Row): XYZ => {
    const swell = mantle(height) * rear * rear;
    return [d * rx * u * (1 + 4 * swell), height, z + rz * v - swell];
  };
  const low = on(a), rx = a[1] + (b[1] - a[1]) * t, rz = a[2] + (b[2] - a[2]) * t;
  const out = unit([d * u / rx, 0, v / (rz - 2 * mantle(y) * rear)]);
  return { at: along(along(low, along(on(b), low, -1), t), out, .002), out };
}

// Each feeler flares from the crown, thins, then swells into its eye.
// The bulb is fuller below its middle, so the lower half of the eye still faces a high camera.
const FEELER: [number, number, number, number, number][] = [
  [.52, 0, 0, .112, .04], [.538, .0255, .0245, .112, .043], [.553, .019, .019, .112, .051],
  [.567, .0155, .0155, .111, .061], [.581, .0175, .018, .113, .0745], [.594, .0265, .031, .1155, .0895],
  [.609, .0365, .0375, .1155, .1015], [.627, .0405, .0385, .1145, .107], [.645, .0355, .034, .1125, .109],
  [.658, .021, .0205, .111, .1085], [.665, 0, 0, .111, .108],
];

// A round lens that follows the bulb. A tilted ellipsoid would cut into its front ridge.
function feelerEye(s: Sculpt, d: number): void {
  const cx = .105, cy = .6195, rx = .0168, ry = .0185, sides = 16;
  // The ellipse encloses the faceted bulb, so the lens can never sink below the skin.
  const bulb = (x: number, y: number): number => {
    const i = FEELER.findIndex(row => row[0] > y), a = FEELER[i - 1]!, b = FEELER[i]!, t = (y - a[0]) / (b[0] - a[0]);
    const mix = (k: 1 | 2 | 3 | 4): number => a[k] + (b[k] - a[k]) * t;
    return mix(3) + mix(2) * Math.sqrt(Math.max(0, 1 - ((x - mix(4)) / mix(1)) ** 2));
  };
  const surface = new Surface(), local: [number, number][] = [];
  const place = (u: number, v: number, lift: number): number => {
    const x = d * cx + rx * u, y = cy + ry * v;
    // The buried skirt reaches past the rim, but its paint coordinates must stay within 0 to 1.
    const k = Math.max(1, Math.hypot(u, v));
    local.push([u / k, v / k]);
    return surface.point(x, y, bulb(d * x, y) + lift);
  };
  let previous: number[] = [];
  // The outer row is a skirt that tucks the rim into the skin.
  for (const [r, lift] of [[1.03, -.0035], [1, .0008], [.6, .0036]] as [number, number][]) {
    const ring = Array.from({ length: sides }, (_, j) => {
      const a = 2 * Math.PI * j / sides;
      return place(r * Math.cos(a), r * Math.sin(a), lift);
    });
    if (previous.length) surface.join(previous, ring);
    previous = ring;
  }
  surface.join(previous, [place(0, 0, .0043)]);
  // Same channels as Sculpt.eye: iris coordinates, lid height for the blink, and the onyx finish.
  const pigment = s.skin(surface, "#ffffff").getAttribute("pigment");
  local.forEach(([u, v], i) => pigment.setXYZW(i, .5 + .5 * u, .5 + .5 * v, ry / .921, 21));
}

export function drifter(s: Sculpt): void {
  shell(s);
  figure(s);
  // The tail carries the line of the back out beneath the coil. Its root narrows to stay above the saddle.
  s.loft([
    [0, 0, 0], [.07, .016, .012], [.3, .035, .025], [.52, .045, .031], [.75, .054, .036], [.95, .046, .029], [1, 0, 0],
  ], skin, 8, p => {
    p.set(p.x, .07 + .078 * p.y ** 1.3 - .9 * p.z, -.15 + .168 * p.y + .42 * p.z);
  });

  for (const d of [-1, 1]) {
    // The shader paints ivory around these centres. Leave some of it visible on both sides of the pupil.
    const lash = s.eye([d * .06, .452, front(.06, .452) - .003], [.02, .0235, .0125], "onyx");
    s.curl(([[.029, .461, .0014], [.043, .4725, .0028], [.061, .4755, .0034], [.081, .471, .0032],
      [.102, .453, .001]] as XYZ[]).map(([x, y, r]) => [d * x, y, front(x, y) + .002, r]), "#4a2430", 3, lash);
    // A soft, heavy lid covers the top of the painted ivory and lowers the gaze.
    cordage(s, ([[.027, .464, .001], [.036, .472, .004], [.048, .4785, .006], [.062, .48, .0065],
      [.078, .4765, .006], [.092, .467, .004], [.105, .453, .001]] as XYZ[])
      .map(([x, y, r]) => [d * x, y, front(x, y) - .0005, r]), skin, 4);
    s.curl(([[.047, .5095, .001], [.064, .5115, .0046], [.085, .5, .001]] as XYZ[])
      .map(([x, y, r]) => [d * x, y, front(x, y) - .0008, r]), "#8a4c35", 3);
    s.loft(FEELER, skin, 12, undefined, d);
    feelerEye(s, d);

    s.loft([
      [.162, 0, 0, .123, .15], [.17, .017, .017, .121, .151], [.19, .023, .0225, .113, .149],
      [.216, .0225, .0235, .104, .139], [.246, .026, .027, .095, .123], [.278, .0295, .03, .087, .104],
      [.306, .029, .03, .08, .086], [.326, .019, .021, .077, .066], [.334, 0, 0, .077, .056],
    ], skin, 10, undefined, d);
    // Two loose fingers and a thumb.
    s.curl([[.143 * d, .178, .129, .0105], [.142 * d, .158, .137, .009], [.142 * d, .15, .138, 0]], skin, 4);
    s.curl([[.158 * d, .178, .121, .0105], [.16 * d, .157, .125, .009], [.16 * d, .149, .125, 0]], skin, 4);
    s.curl([[.137 * d, .195, .125, .0095], [.127 * d, .18, .14, .008], [.126 * d, .173, .142, 0]], skin, 4);

    // Each strap leaves the shell at the waist, passes under the arm and returns over the shoulder.
    // Close stations keep it on the curve of the ribs. The first two are hidden inside the shell.
    strap(s, [
      ...([[.192, 146], [.197, 132], [.204, 118], [.212, 105], [.222, 92], [.234, 79], [.247, 66], [.259, 56],
        [.272, 48], [.3, 45], [.326, 48]] as [number, number][])
        .map(([y, degrees]) => rib(y, degrees, d)),
      { at: [.066 * d, .341, .078], out: unit([.5 * d, .85, .15]) },
      { at: [.071 * d, .338, .04], out: unit([.35 * d, .92, -.15]) },
      { at: [.07 * d, .326, .008], out: unit([.3 * d, .8, -.5]) },
    ], .009);
  }

  // One necklace follows the collarbones around to the sides of the neck.
  cordage(s, [[.059, .346, .082, .0035],
    ...[.045, .034, .022, .011, 0, -.011, -.022, -.034, -.045].map((x): [number, number, number, number] => {
      const y = .291 + .032 * (Math.abs(x) / .045) ** 1.3;
      return [x, y, front(x, y) + .002, .0035];
    }),
    [-.059, .346, .082, .0035]], cord);
  for (const x of [-.031, .031]) s.ball([x, .309, front(x, .309) + .003], [.006, .006, .006], foil, undefined, 5);
  s.ball([0, .287, front(0, .287) + .004], [.0075, .008, .007], turquoise, undefined, 5);
  emblem(s, [0, .267, front(0, .267) + .006], unit([0, .22, .97]), .018, true);
}
