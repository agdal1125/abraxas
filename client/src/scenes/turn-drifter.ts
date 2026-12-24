import { Surface, type Sculpt } from "./turn-rig";

type XYZ = [number, number, number];
type Row = [height: number, halfWidth: number, halfDepth: number, forward: number];

type Cord = [x: number, y: number, z: number, radius: number];

const flesh = "#f2b87e";
// Only the feet catch the warm ground bounce. The other finish keeps the tail neutral.
const skin: [string, number] = [flesh, 7.25];
const stalk: [string, number] = [flesh, 7.125];
const gold: [string, number] = ["#b57c40", 4];
const foil: [string, number] = ["#ebaf5b", 4];
const glow: [string, number] = ["#fff3b8", 3];
const turquoise: [string, number] = ["#4a93a6", 1.25];
const cord = "#7d4c31";

const cross = (a: XYZ, b: XYZ): XYZ =>
  [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const along = (a: XYZ, b: XYZ, t: number): XYZ => [a[0] + b[0] * t, a[1] + b[1] * t, a[2] + b[2] * t];
const unit = (a: XYZ): XYZ => {
  const k = 1 / (Math.hypot(...a) || 1);
  return [a[0] * k, a[1] * k, a[2] * k];
};

const dot = (a: XYZ, b: XYZ): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const ramp = (from: number, to: number, value: number): number => {
  const t = Math.max(0, Math.min(1, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

type Seat = { at: XYZ; out: XYZ };

// A flat strip of foil or ink. It lies on the surface below it and costs a third of a cord.
function ribbon(s: Sculpt, path: Seat[], half: number, paint: string | [string, number]): void {
  const surface = new Surface();
  let previous: number[] = [];
  path.forEach(({ at, out }, i) => {
    const a = path[Math.max(0, i - 1)]!.at, b = path[Math.min(path.length - 1, i + 1)]!.at;
    const side = unit(cross(out, along(b, a, -1)));
    const row = [surface.point(...along(at, side, half)), surface.point(...along(at, side, -half))];
    if (i) surface.join(previous, row, false);
    previous = row;
  });
  s.skin(surface, paint);
}

// A round cord through the given points, one ring per point. A zero radius closes it to a tip.
// Any other end is open, so bury it.
function cordage(s: Sculpt, path: Cord[], paint: string | [string, number], sides = 3): ReturnType<Sculpt["skin"]> {
  const surface = new Surface();
  let normal: XYZ = [0, 0, 0], previous: number[] = [];
  path.forEach(([x, y, z, r], i) => {
    const a = path[Math.max(0, i - 1)]!, b = path[Math.min(path.length - 1, i + 1)]!;
    const onward = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
    if (!i) normal = cross(onward, Math.abs(onward[1]) > .8 ? [1, 0, 0] : [0, 1, 0]);
    // Carry the frame along the path so the cord never twists.
    normal = unit(along(normal, onward, -dot(normal, onward)));
    const side = cross(onward, normal);
    const ring = Array.from({ length: r ? sides : 1 }, (_, j) => {
      const angle = 2 * Math.PI * j / sides;
      return surface.point(...along(along([x, y, z], normal, r * Math.cos(angle)), side, r * Math.sin(angle)));
    });
    if (i) surface.join(previous, ring);
    previous = ring;
  });
  return s.skin(surface, paint);
}

// The coil is counted in turns, from its lip (0) to its eye (3.6).
// One turn's outer edge is the next turn's groove, so mesh rows run along the crease instead of across it.
// Each turn keeps a broad visible band, and the lip hangs a little below the rest.
const RIM = .233, GIRTH = 1.05;
// Centre of the open front, just below the nape.
const MOUTH = [.012, .342] as const;
const reach = (n: number): number => {
  const turn = Math.max(0, n);
  return turn < 3.6 ? RIM * .5 * (1 - turn / 3.6 + Math.cos(turn * Math.PI / 7.2) ** 1.9)
    + .011 * Math.exp(-((turn / .09) ** 2)) : 0;
};

// The turns climb backwards in small, shrinking steps. The coil is a low cushion on a full outer ring, not a cone.
const summit = (n: number): number => {
  const turn = Math.max(0, n);
  return -.208 - .04 * turn + .0043 * turn * turn;
};

// Narrow seams between broad, padded panels: twelve on the outer turn, ten on the second.
// The seam is a sharp stitch line at the bottom of a wide, shallow swell. The lip itself stays full.
function gather(n: number): number {
  const k = n * (n <= 1 ? 12 : 10), off = Math.abs(k - Math.round(k));
  const depth = n <= 1 ? .0085 * ramp(.02, .07, n) : .0058 * Math.max(0, Math.min(1, (2.1 - n) * 2));
  return depth * (.92 + .08 * Math.sin(4 * Math.round(k))) * (.7 * Math.exp(-off / .085) + .3 * (1 - Math.sin(Math.PI * off)));
}

// Mesh rows gather at the seams, where the cloth bends most, and spread out over the panels.
const ROWS: number[] = [];
for (const [first, folds] of [[0, 12], [10, 10]] as [number, number][]) {
  for (let k = first; k < first + folds; k++) for (const t of [0, .12, .34, .66, .88]) ROWS.push((k + t) / folds);
}
for (let i = 0; i <= 22; i++) ROWS.push(2 + i * 1.45 / 22);

// Mesh columns: 0-2 rise from the groove, 3 is the crest, 7 the silhouette, and 8-11 return behind the neck.
// The outer turn has half steps over the shoulder, because that curve is the outline in profile.
const COLUMNS = [0, 1, 2, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8, 9, 10, 11];
const INNER = [0, 1, 2, 3, 4, 5, 6, 7];
// The tolerance keeps a thread that crosses the row at exactly one turn on the finer columns of that row.
const columnsAt = (n: number): number[] => n > 1 + 1e-6 ? INNER : COLUMNS;

const between = (stops: number[], at: number): number => {
  const i = Math.min(stops.length - 2, Math.floor(at));
  return stops[i]! + (stops[i + 1]! - stops[i]!) * (at - i);
};

// One point of the padded coil. The column may be fractional.
function contour(n: number, column: number, hold = 1, pleat = 1): XYZ {
  const edge = reach(n), groove = reach(n + 1), width = edge - groove, crest = summit(n);
  // An inner turn only needs a wall deep enough to pass under the seam of the turn around it.
  const inside = Math.max(0, Math.min(1, (n - 1) * 4));
  const middle = -.085 + inside * (summit(n - 1) + .045 + .085);
  // The crest sits close to the seam. The rest of the band is one long, soft slope to the silhouette.
  const top = groove + .24 * width, fold = pleat * gather(n);
  const dip = .02 * Math.min(1, width / .05) * Math.min(1, groove / .03);
  let radius: number, z: number, sweep = 0;
  if (column < 3) {
    radius = between([.86 * groove, groove + .05 * width, groove + .13 * width, top], column);
    z = between([crest + dip, crest + .55 * dip + .5 * fold, crest + .15 * dip + .8 * fold, crest + fold], column);
  } else if (column <= 7) {
    const a = between([0, .42, .82, 1.19, Math.PI / 2], column - 3);
    radius = top + (edge - top - fold) * Math.sin(a);
    z = middle + (crest - middle + fold) * Math.cos(a);
  } else {
    // The front rolls over in one round curve, like the back, and only its inner third presses against the nape.
    // Any fuller section leaves a flat face with a hard rim, and the shell reads as a sawn-off barrel.
    // The gathers ease out towards the mouth, so no sharp pleat opens beside the shoulders.
    const a = between([0, .46, .88, 1.22, 1.52], column - 7), ease = fold * Math.sqrt(Math.cos(a));
    radius = .0735 + (edge - .0735 - ease) * Math.cos(a) ** .95;
    z = middle + (.036 - middle - ease) * Math.sin(a);
    sweep = .12 * Math.sin(a) ** 2;
  }
  const r = .147 + (radius - .147) * hold, a = -1.99 - 2 * Math.PI * n - sweep, depth = -.09 + (z + .09) * hold;
  // The outline is round. The village camera looks down on the dome and drops its far end on screen,
  // so the coil climbs as it runs back and its eye stays near the middle of that outline.
  // Both offsets depend on place alone, so neighbouring turns still meet in the same groove.
  const outer = Math.min(1, (r / RIM) ** 2), centred = outer + (1 - outer) * Math.max(0, Math.min(1, (depth + .1) / .1));
  const back = Math.max(0, -.06 - depth), climb = .36 * back * back / (back + .05);
  return [MOUTH[0] + .018 * (1 - centred) + GIRTH * r * Math.cos(a),
    MOUTH[1] + .04 * (1 - centred) + climb + GIRTH * r * Math.sin(a), depth];
}

// Find a resting place on the facets and its outward normal. Zero pleat bridges the gathers, one follows them.
// The normal always ignores the gathers, so a thread stays flat as it crosses a seam.
function seat(n: number, column: number, lift: number, pleat = 0): Seat {
  const on = (turn: number, c: number, fold = 0): XYZ => {
    const stops = columnsAt(turn);
    let i = 1;
    while (i < stops.length - 1 && stops[i]! < c) i++;
    const from = stops[i - 1]!, to = stops[i]!, a = contour(turn, from, 1, fold), b = contour(turn, to, 1, fold);
    return along(a, along(b, a, -1), (c - from) / (to - from));
  };
  const across = along(on(n, column + .2), on(n, column - .2), -1);
  const onward = along(on(n + .004, column), on(n - .004, column), -1);
  const out = unit(cross(across, onward));
  return { at: along(on(n, column, pleat), out, lift), out };
}

// Upright axes in the plane that faces outwards.
function facing(out: XYZ): { right: XYZ; up: XYZ } {
  const right = unit(cross(Math.abs(out[1]) > .9 ? [0, 0, -1] : [0, 1, 0], out));
  return { right, up: cross(out, right) };
}

// Five-point foil. Appliqués need one face, hanging charms need two.
function emblem(s: Sculpt, at: XYZ, out: XYZ, size: number, both = false, paint = foil): void {
  const { right, up } = facing(out);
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
  s.skin(star, paint);
}

function shell(s: Sculpt): void {
  const surface = new Surface(), tones: number[] = [];
  // The first three rows roll the lip under, until it is buried in the previous turn.
  const rows: [number, number][] = [[-.045, .36], [-.028, .84], [-.012, .98], ...ROWS.map((n): [number, number] => [n, 1])];
  const shade = [.5, .66, .88, 1.03, 1.1, 1.08, 1.03, 1, .99, .97, .95, .93];
  let previous: number[] = [], before: number[] = [];
  for (const [n, hold] of rows) {
    // Only the last turn is seen from the front.
    const stops = columnsAt(n);
    const ring = stops.map(column => {
      tones.push(between(shade, column) * (1 - 28 * gather(n)) * (.96 + .06 * Math.sin(n * 9)));
      return surface.point(...contour(n, column, hold));
    });
    // Advance along whichever row is behind. This also stitches the finer outer turn to the inner one without a gap.
    const lower = previous.filter((_, i) => before[i]! <= stops[stops.length - 1]!);
    for (let i = 0, j = 0; lower.length && (i < lower.length - 1 || j < ring.length - 1);) {
      if (j === ring.length - 1 || (i < lower.length - 1 && before[i + 1]! <= stops[j + 1]!)) {
        surface.indices.push(lower[i]!, lower[i + 1]!, ring[j]!);
        i++;
      } else {
        surface.indices.push(lower[i]!, ring[j + 1]!, ring[j]!);
        j++;
      }
    }
    previous = ring;
    before = stops;
  }
  const pigment = s.skin(surface, "#763455").getAttribute("pigment");
  tones.forEach((tone, i) => {
    pigment.setXYZ(i, pigment.getX(i) * tone, pigment.getY(i) * tone, pigment.getZ(i) * (.18 + .82 * tone));
  });
  // A soft fold of the same cloth closes the open edge of the coil. Its centre ends inside the body.
  s.loft([[0, .1, .1], [.025, .097, .097], [.037, .087, .087], [.03, .066, .066], [0, 0, 0]], "#682c4b", 12,
    p => { p.set(MOUTH[0] + GIRTH * p.x, MOUTH[1] - GIRTH * p.z, p.y); });

  // Couched gold threads join some of the stars. Each has a point wherever it crosses an edge of the mesh,
  // so it follows the cloth down into every seam instead of bridging it or sinking into a panel.
  const thread = (stops: [number, number][]): void => {
    const path = [seat(...stops[0]!, .0018, 1)];
    stops.slice(1).forEach(([n, column], i) => {
      const [m, c] = stops[i]!;
      const crossings = [...ROWS.map(row => (row - m) / (n - m)), ...COLUMNS.map(stop => (stop - c) / (column - c))]
        .filter(t => t > .02 && t < .98).sort((p, q) => p - q);
      let last = 0;
      for (const t of [...crossings, 1]) {
        if (t < 1 && t - last < .02) continue;
        last = t;
        path.push(seat(m + (n - m) * t, c + (column - c) * t, .0018, 1));
      }
    });
    ribbon(s, path, .0019, foil);
  };
  // On the coil: a long chain below, a crooked one over the shoulder, a short ray and three tally strokes.
  thread([[.785, 4], [.83, 3.4], [.945, 3.3], [.975, 3.1], [1.075, 3.6]]);
  thread([[.27, 5.2], [.29, 4], [.355, 5], [.385, 3.8]]);
  thread([[1.46, 4.9], [1.43, 3.2]]);
  thread([[.628, 4.3], [.631, 3.2]]);
  thread([[.643, 4.1], [.647, 3.3]]);
  thread([[.692, 4.4], [.696, 3.2]]);
  // Round the rim: a string below the buckle, one figure on each flank, one over the crown and a ray beside the head.
  thread([[.625, 8.62], [.7, 8.8], [.77, 8.55], [.805, 8.9]]);
  thread([[.11, 5.2], [.14, 5.8], [.22, 4.6]]);
  thread([[.545, 5], [.61, 4.7], [.7, 5.2]]);
  thread([[.47, 8.4], [.395, 7.9], [.44, 6.4]]);
  thread([[.3, 9.2], [.31, 8]]);
  // Every star rests on the middle of a panel. Over a seam, its flat back would stand clear of the cloth.
  for (const [n, column, size] of [
    [.785, 4, .013], [.945, 3.3, .012], [1.075, 3.6, .016],
    [.27, 5.2, .015], [.355, 5, .017], [.385, 3.8, .012], [1.43, 3.2, .012],
    [.525, 3.3, .017], [1.64, 4.5, .014], [1.34, 3.4, .016], [1.16, 3.7, .014], [1.85, 4, .011],
    [.7, 8.8, .02], [.77, 8.55, .017], [.805, 8.9, .013], [.28, 8.9, .012], [.36, 8.6, .013],
    [.47, 8.4, .014], [.395, 7.9, .013], [.44, 6.4, .015],
    [.11, 5.2, .015], [.14, 5.8, .013], [.22, 4.6, .012], [.13, 8.8, .014],
    [.545, 5, .012], [.61, 4.7, .014], [.7, 5.2, .015], [.77, 5.4, .014],
  ] as XYZ[]) {
    const { at, out } = seat(n, column, .0014);
    emblem(s, at, out, size);
  }

  // The map roll stands on the flank of the coil, just behind the shoulder. Any further forward or more slanted,
  // and its open end meets the feeler's eye on screen when the village camera faces the drifter.
  // The whole cargo is planned on a chart of the flank, in distances forwards and down from the middle of the roll,
  // so every cord follows the coil and every end meets a knot, a bead or the cloth.
  const lay = (front: number, down: number, lift: number): Seat =>
    seat(.645 + down / 1.3, 6.9 + front / .055, lift);
  const rest = lay(0, 0, .011), lean: XYZ = [0, 1, -.1];
  const axis = unit(along(lean, rest.out, -dot(lean, rest.out))), side = cross(rest.out, axis);
  // The same axis on the chart: how far it leads forwards and climbs, so the cords cross it squarely at any slant.
  const lead = dot(axis, unit(along(lay(.02, 0, 0).at, lay(-.02, 0, 0).at, -1)));
  const climb = Math.sqrt(1 - lead * lead);
  const beside = (y: number, across: number, lift: number): XYZ =>
    lay(climb * across + 1.1 * lead * y, lead * across - 1.1 * climb * y, lift).at;
  // The soft roll bows towards the shell. Its lower end sinks into the cloth and only its open end stands clear.
  const on = (out: number, y: number, across: number): XYZ =>
    along(along(along(rest.at, rest.out, 1.1 * out - 1.8 * y * y), axis, 1.1 * y), side, 1.1 * across);
  // The sheet gains thickness once around, so its free edge makes a small step along the roll.
  const sheet = (u: number, v: number): number => {
    const turn = Math.atan2(u, v) / (2 * Math.PI);
    return 1 + .08 * (turn < -1e-6 ? turn + 1 : Math.max(0, turn));
  };
  const roll = (profile: XYZ[], paint: string | [string, number], slant = 0): void => {
    s.loft(profile, paint, 14, (p, _, u, v) => {
      const wrap = sheet(u, v), fray = Math.abs(p.y) > .098 ? .0026 * Math.sin(3 * Math.atan2(u, v)) : 0;
      p.set(...on(p.x * wrap, p.y + fray + slant * p.z, p.z * wrap));
    });
  };
  // The parchment gives a little under each cord and fills out between them.
  roll([[-.105, 0, 0], [-.105, .028, .028], [-.097, .031, .031], [-.056, .0302, .0302], [0, .0316, .0316],
    [.05, .0302, .0302], [.097, .0312, .0312],
    [.106, .0305, .0305], [.104, .0225, .0225], [.086, .019, .019], [.084, 0, 0]], "#f5e4c3");
  roll([[.087, .0125, .0125], [.112, .0138, .0138], [.11, .0075, .0075], [.088, 0, 0]], "#d2b58a");
  // A narrow twist of cloth holds the pouch against the roll.
  roll([[-.043, .0298, .0298], [-.033, .0352, .0352], [-.022, .0298, .0298]], turquoise, .24);
  // Coastlines of an old map, inked on the outer face of the parchment.
  for (const stroke of [
    [[-.5, .078], [-.1, .064], [.35, .074], [.8, .06]], [[.9, .03], [.45, .014], [0, .027], [-.5, .01]],
    [[-.6, -.07], [-.15, -.082], [.3, -.073], [.75, -.087]],
  ] as [number, number][][]) {
    // A point halfway along each stroke keeps the ink on the round of the roll.
    const line = Array.from({ length: 2 * stroke.length - 1 }, (_, i): [number, number] =>
      [between(stroke.map(([a]) => a), i / 2), between(stroke.map(([, y]) => y), i / 2)]);
    ribbon(s, line.map(([a, y]): Seat => {
      const r = .0312 * sheet(Math.cos(a), Math.sin(a)) + .0012;
      return {
        at: on(r * Math.cos(a), y, r * Math.sin(a)),
        out: along(along([0, 0, 0], rest.out, Math.cos(a)), side, Math.sin(a)),
      };
    }), .0015, "#a17c56");
  }
  // Two cords cross the roll at right angles. Both ends of each go into the shell.
  for (const y of [.05, -.056]) {
    cordage(s, [
      beside(y, -.069, -.018), beside(y, -.052, .003),
      ...[-1.5, -.9, -.3, .3, .9, 1.5].map(a => on(.0352 * Math.cos(a), y, .0352 * Math.sin(a))),
      beside(y, .052, .003), beside(y, .069, -.018),
    ].map((at): Cord => [...at, .0045]), cord, 4);
  }

  // The upper binding ends in one knot, which carries both the pouch and the buckle.
  const hitch = beside(.05, .055, .004);
  s.ball(hitch, [.0082, .0082, .0082], cord, undefined, 5);

  // A full pouch, flattened where it leans on the shell, with a seam cord over its face.
  const pouch = lay(.042, .04, .012), hang = facing(pouch.out);
  const sack = (x: number, y: number, z: number): XYZ =>
    along(along(along(pouch.at, hang.right, 1.18 * x), hang.up, 1.18 * y), pouch.out, 1.18 * z);
  s.loft([[-.034, 0, 0], [-.029, .015, .011], [-.012, .0285, .0195], [.007, .0275, .019],
    [.021, .0145, .0115], [.03, .0095, .008], [.034, 0, 0]], turquoise, 12, p => { p.set(...sack(p.x, p.y, p.z)); });
  cordage(s, ([[0, .023, .011], [.004, .007, .0195], [.003, -.012, .02], [0, -.029, .0115], [0, -.036, -.002]] as XYZ[])
    .map((p): Cord => [...sack(...p), .0024]), cord);
  s.ball(sack(0, .027, .002), [.0105, .0075, .0105], gold, undefined, 5);
  cordage(s, [[...hitch, .004], [...lay(.053, -.022, .0045).at, .004], [...sack(0, .029, .002), .004]], cord);

  // A small enamel buckle lies flat on the shell, strung between two beads.
  // The path starts halfway along an edge, so its seam is straight.
  const charm = lay(.082, .018, .0045), flat = facing(charm.out);
  const corner = (u: number, v: number): XYZ => along(along(charm.at, flat.right, .012 * u), flat.up, .0135 * v);
  cordage(s, ([[0, 1], [1, 1], [1, -1], [-1, -1], [-1, 1], [0, 1]] as [number, number][])
    .map(([u, v]): Cord => [...corner(u, v), .0042]), turquoise);
  cordage(s, [[...corner(0, 1), .0026], [...corner(0, -1), .0026]], foil);
  for (const v of [1.2, -1.2]) s.ball(corner(0, v), [.0058, .0058, .0058], foil, undefined, 4);
  cordage(s, [[...hitch, .0036], [...lay(.074, -.024, .004).at, .0036], [...corner(0, 1.2), .0036]], cord);

  for (const d of [-1, 1]) {
    // The lantern on the bare flank hangs higher than the one beneath the cargo.
    // Both caps rest against the cloth. The bare side hangs just in front of the rim, where the shell turns away,
    // and the other one further back, under the cargo, where the coil has already narrowed.
    const x = d < 0 ? -.241 : .238, z = d < 0 ? -.03 : -.095, knot = d < 0 ? .336 : .262, h = knot - .053;
    // One cord comes over the crown, half sunk in the cloth. It has a point on every row of the coil and dips
    // towards each gather, so no daylight shows below it. The other comes out from under the roll.
    const strung = d < 0
      ? ROWS.filter(n => n > .235 && n < .4).reverse()
        .map((n, i, all): Cord => [...seat(n, 5.6 + 1.8 * i / (all.length - 1), i ? .0016 : -.012, .55).at, i % 2 ? .0051 : .0047])
      : ([[.022, .075, .003], [.014, .098, .0055], [.008, .12, .005]] as XYZ[])
        .map((p): Cord => [...lay(...p).at, .0048]);
    // The weight draws each cord down along the side of the shell. It only swings out as far as the cap holds it off,
    // and is upright again at the knot. A straight leap from the cloth to the knot would read as bent wire.
    const [ex, ey, ez] = strung[strung.length - 1]!;
    const fall = [1 / 3, 2 / 3, 1].map((t): Cord => {
      // It leaves the cloth at a slant, then rounds over until it hangs almost straight.
      const clear = t * (1.8 - .8 * t), drop = t * (.76 + .24 * t);
      return [ex + (x - ex) * clear, ey + (knot - ey) * drop, ez + (z - ez) * clear, .0046];
    });
    cordage(s, [...strung, ...fall], cord, 4);
    // A stitched knot shows what holds the bare side.
    if (d < 0) s.ball([ex, ey, ez], [.0085, .0085, .0085], cord, undefined, 4);
    s.limb([x, knot, z], .81, () => {
      s.ball([x, knot, z], [.0078, .0078, .0078], cord, undefined, 5);
      cordage(s, [[x, knot, z, .0036], [x, h + .038, z, .0036]], cord);
      // A bell-shaped cap: a turned rim, a long flare, a narrow neck and a small finial.
      // Its underside, like that of the base, never faces a camera and stays open.
      s.loft([
        [h - .001, .0345, .0345], [h + .0035, .037, .037], [h + .01, .0318, .0318],
        [h + .02, .0248, .0248], [h + .03, .0185, .0185], [h + .036, .0088, .0088], [h + .041, .0108, .0108], [h + .048, 0, 0],
      ], gold, 10, p => { p.x += x; p.z += z; });
      // The light is painted on the glass itself, so it moves with the lantern. The cup narrows towards its foot.
      const glass = new Surface(), light: XYZ[] = [];
      let previous: number[] = [];
      for (const [y, r, colour] of [
        [-.045, .0205, [.86, .34, .06]], [-.033, .0238, [1, .62, .16]], [-.014, .0272, [1, .55, .12]], [.003, .028, [.8, .25, .04]],
      ] as [number, number, XYZ][]) {
        const ring = Array.from({ length: 10 }, (_, j) => {
          const a = j * Math.PI / 5;
          light.push(colour);
          return glass.point(x + r * Math.sin(a), h + y, z + r * Math.cos(a));
        });
        if (previous.length) glass.join(previous, ring);
        previous = ring;
      }
      const tint = s.skin(glass, glow).getAttribute("pigment");
      light.forEach((colour, i) => tint.setXYZ(i, ...colour));
      s.loft([[h - .052, .019, .019], [h - .043, .0225, .0225]], gold, 10, p => { p.x += x; p.z += z; });
      // Each star leans with the wall of the cup.
      for (const [ox, oz] of [[0, 1], [0, -1], [d, 0]] as [number, number][]) {
        const out = unit([ox, -.16, oz]);
        emblem(s, along([x, h - .0165, z], out, .0283), out, .0155, false, glow);
      }
      // A bead and a small star swing below the base.
      cordage(s, [[x, h - .049, z, .002], [x, h - .082, z, .002]], cord);
      s.ball([x, h - .0625, z], [.0054, .0054, .0054], turquoise, undefined, 5);
      emblem(s, [x, h - .087, z], [0, 0, 1], .0155, true);
    }, "lean");
  }
}

// A broad, soft-cornered head, widest at the cheeks and flatter on top, over drooping shoulders and a pear-shaped belly.
// The first row is the pelvis. Below it, figure() divides the same skin into two legs.
const BODY: Row[] = [
  [.176, .108, .1, .068], [.206, .1065, .099, .07], [.238, .096, .0895, .073], [.272, .079, .0745, .0765],
  [.303, .0655, .063, .082], [.33, .0565, .0555, .0915], [.3505, .058, .056, .1025], [.367, .083, .074, .1125],
  [.385, .1045, .089, .1195], [.405, .1175, .0985, .1235], [.424, .1225, .1025, .1255], [.444, .1235, .1035, .126],
  [.465, .121, .1025, .1255], [.488, .114, .098, .124], [.511, .1015, .089, .121], [.532, .082, .073, .1175],
  [.549, .056, .05, .115], [.5595, .028, .025, .1135], [.5635, 0, 0, .113],
];
const BODY_SIDES = 32;

// On the head the columns crowd towards the face, where the cheeks, the lids and the blush need them.
const column = (j: number, y: number): number => {
  const a = 2 * Math.PI * j / BODY_SIDES;
  return a - .32 * ramp(.35, .4, y) * Math.sin(a);
};

// Low cheeks, shallow sockets and a small rise at the mouth.
function relief(x: number, y: number): number {
  const u = Math.abs(x);
  return .006 * Math.exp(-(((u - .077) / .03) ** 2) - ((y - .409) / .022) ** 2)
    - .0035 * Math.exp(-(((u - .0605) / .031) ** 2) - ((y - .46) / .021) ** 2)
    + .0045 * Math.exp(-((x / .026) ** 2) - ((y - .416) / .018) ** 2);
}

// One point of a section in front of the ears. The face is a broad plane that turns late, at the cheeks.
// On an ellipse the outer corner of each eye falls back, and a high camera lifts it into a glare.
function facet([y, rx, rz, z]: Row, turn: number): [x: number, z: number] {
  const u = Math.abs(Math.sin(turn)), v = Math.max(0, Math.cos(turn)), x = rx * Math.sin(turn);
  const flat = 2 + .6 * ramp(.36, .41, y) * (1 - ramp(.5, .55, y));
  return [x, z + rz * Math.max(0, 1 - u ** flat) ** (1 / flat) + relief(x, y) * v * v];
}

// Depth of the faceted front, so lids, brows and beads rest on the mesh rather than an ideal curve.
function front(x: number, y: number): number {
  let i = 1;
  while (i < BODY.length - 3 && BODY[i + 1]![0] < y) i++;
  const cut = (row: Row): number => {
    const u = Math.min(Math.abs(x), .99 * row[1]);
    let k = 1, a = facet(row, 0), b = facet(row, column(1, row[0]));
    while (b[0] < u && k < BODY_SIDES / 4) {
      a = b;
      b = facet(row, column(++k, row[0]));
    }
    return a[1] + (b[1] - a[1]) * Math.min(1, (u - a[0]) / (b[0] - a[0]));
  };
  const lower = BODY[i]!, upper = BODY[i + 1]!, below = cut(lower);
  return below + (cut(upper) - below) * (y - lower[0]) / (upper[0] - lower[0]);
}

// The back is one skin with the belly. It swells into the shell from the hips to the nape,
// and fades out under the seat and behind the head.
function mantle(y: number): number {
  return .048 * ramp(.1, .16, y) * (1 - ramp(.36, .43, y));
}

// Rows of one leg, from the sole up. Tilt raises the outer edge towards the hip and lowers the inseam.
// Toes is the strength of the toes at that height. Turn eases the columns from the toes to an even spread at the thigh.
const LEG: [height: number, tilt: number, halfWidth: number, halfDepth: number, forward: number, right: number,
  toes: number, turn: number][] = [
  [0, 0, .0245, .0385, .0685, .0572, .7, 0], [.0045, 0, .0285, .0428, .0692, .0575, 1, 0],
  [.012, 0, .0302, .0446, .0697, .0577, 1, 0], [.0215, 0, .0292, .0408, .0678, .0577, .75, .1],
  [.031, 0, .0268, .0352, .0635, .0573, .3, .3], [.043, 0, .0248, .0306, .0595, .0568, 0, .55],
  [.056, .002, .0258, .0308, .0576, .0562, 0, .8], [.074, .006, .0298, .0345, .057, .0556, 0, 1],
  [.099, .015, .039, .045, .057, .0545, 0, 1],
];

// Columns of one foot, in degrees from straight ahead towards the outside, with the forward push of each.
// Nine of the twenty shape three round toes: a crown, two shoulders and a narrow cleft on either side.
const FOOT: [angle: number, push: number][] = [
  [-42, .0035], [-30, .0015], [-19, -.0058], [-9.5, .0018], [0, .0045], [9.5, .0018], [19, -.0058], [30, .0015], [42, .0035],
  [62, 0], [86, 0], [110, 0], [135, 0], [160, 0], [182, 0], [204, 0], [225, 0], [250, 0], [272, 0], [295, 0],
];

// Head, belly, hips and legs are one welded skin. Separate shells would cross in a ragged line at the hip,
// and their buried vertices would drag baked occlusion into the visible flank.
function figure(s: Sculpt): void {
  const surface = new Surface(), clefts = new Set<number>();
  const legs = [-1, 1].map(d => {
    const start = surface.count, sole = surface.point(.0565 * d, 0, .068);
    const rings = LEG.map(([y, tilt, rx, rz, z, x, toes, turn]) => FOOT.map(([angle, push], k) => {
      // At the thigh, points 0 and 16 face the midline in front and behind, 8 is the outer hip, and 18 the inseam.
      const even = k <= 16 ? -45 + 16.875 * k : 225 + 22.5 * (k - 16);
      const a = (angle + (even - angle) * turn) * Math.PI / 180, u = Math.sin(a), v = Math.cos(a);
      const i = surface.point(d * (x + rx * u), y + tilt * u, z + rz * v + toes * push);
      if (toes * push < -.003) clefts.add(i);
      return i;
    }));
    // Only these vertices swing. The weight is almost zero where they meet the outer hip.
    surface.joints.push({ start, end: surface.count, joint: [.056 * d, .162, .057], swing: d });
    return { d, sole, rings };
  });

  const around = (row: (side: number) => Row): number[] => Array.from({ length: BODY_SIDES }, (_, j) => {
    const cut = row(Math.sin(j * 2 * Math.PI / BODY_SIDES) ** 2), [y, rx, rz, z] = cut;
    const turn = column(j, y), v = Math.cos(turn);
    if (v > 0) {
      const [x, depth] = facet(cut, turn);
      return surface.point(x, y, depth);
    }
    const swell = mantle(y) * v * v;
    return surface.point(rx * Math.sin(turn) * (1 + 4 * swell), y, z + rz * v - swell);
  });
  // The leg line is low at the midline and climbs over each hip, like a fold in soft flesh.
  const groin = around(side => [.113 + .036 * side, .1005, .075, .064]);
  const hips = around(side => [.144 + .02 * side, .107, .0925, .066]);
  // Three points under the seat close the space between the legs.
  const saddle = ([[.105, .012], [.102, .056], [.106, .102]] as [number, number][]).map(([y, z]) => surface.point(0, y, z));

  for (const { d, sole, rings } of legs) {
    const from = surface.indices.length;
    const outer = Array.from({ length: BODY_SIDES / 2 + 1 }, (_, j) => groin[(d * j + BODY_SIDES) % BODY_SIDES]!);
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
  const pigment = s.skin(surface, skin).getAttribute("pigment");
  for (let i = 0; i < surface.count; i++) {
    const x = Math.abs(surface.vertices[3 * i]!), y = surface.vertices[3 * i + 1]!, z = surface.vertices[3 * i + 2]!;
    // The pear-shaped belly fades to ivory through its green and blue. Its red is already close to full.
    const ivory = Math.exp(-((x / .066) ** 4) - ((y - .212) / .088) ** 4) * ramp(.05, .13, z);
    // A trace of apricot warms each cheek, under the outer half of the eye. Any stronger and it reads as rouge.
    const flush = Math.exp(-(((x - .083) / .026) ** 2) - ((y - .416) / .0185) ** 2) * ramp(.11, .17, z);
    // Light returned by the thigh softens the occlusion under the shell and arm.
    const bounce = 1 + .16 * Math.exp(-(((y - .165) / .05) ** 2)) * ramp(.05, .1, x) * (1 - ramp(.06, .11, z));
    // This finish warms the skin towards the floor. Take part of that back, or the feet outshine the belly.
    const foot = 1 - ramp(0, .142, y);
    const tone = bounce * (clefts.has(i) ? .72 : 1) * (1 - .24 * foot), rose = 1 - .05 * foot - .19 * flush;
    pigment.setXYZ(i, pigment.getX(i) * tone * (1 - .02 * flush) + .04 * ivory,
      pigment.getY(i) * tone * rose + .15 * ivory, pigment.getZ(i) * tone * rose + .15 * ivory);
  }
}

// Each feeler rises from the crown on a slender, slightly splayed stalk, then swells into its eye.
// The bulb is fuller below its middle, so the lower half of the eye still faces a high camera.
const FEELER: [number, number, number, number, number][] = [
  [.531, .0245, .0235, .112, .0445], [.5535, .0182, .0178, .112, .0492],
  [.568, .0132, .0132, .1125, .055], [.586, .0128, .0128, .113, .0625], [.602, .0165, .0168, .114, .0712],
  [.614, .0272, .0292, .116, .0812], [.627, .0355, .0362, .117, .0886], [.6415, .0387, .0377, .116, .0925],
  [.6585, .0345, .0335, .1135, .0942], [.6715, .0205, .02, .112, .0942], [.679, 0, 0, .1115, .094],
];

// Front of the bulb. The ellipse encloses its facets, so a lens can never sink below the skin.
function bulb(x: number, y: number): number {
  const i = FEELER.findIndex(row => row[0] > y), a = FEELER[i - 1]!, b = FEELER[i]!, t = (y - a[0]) / (b[0] - a[0]);
  const mix = (k: 1 | 2 | 3 | 4): number => a[k] + (b[k] - a[k]) * t;
  return mix(3) + mix(2) * Math.sqrt(Math.max(0, 1 - ((x - mix(4)) / mix(1)) ** 2));
}

// The opening of a face eye, measured outwards from the midline: wide, half shut and a little lower at the outer corner.
// That drop cancels the lift a high camera gives the corner that lies further back. Level corners would scowl.
const EYE = { x: .0605, half: .0285, y: .4515 };
const aside = (x: number): number => (x - EYE.x) / EYE.half;
const corners = (x: number): number => EYE.y - .006 * aside(x);
// A closed lid rests in a shallow, downward curve.
const closed = (x: number): number => corners(x) - .003 * Math.max(0, 1 - aside(x) ** 2);
// The upper lid arches just clear of the round iris. Any lower and the eye looks sleepy.
const upperLid = (x: number): number =>
  corners(x) + .0232 * (1 - .1 * aside(x)) * Math.max(0, 1 - Math.abs(aside(x)) ** 2.4) ** .7;
const lowerLid = (x: number): number => corners(x) - .0185 * Math.max(0, 1 - aside(x) ** 2) ** .6;

// A feeler's eye is wide and round. It sits above the middle of its bulb and looks slightly up,
// so the village camera meets the ivory and the iris instead of the top of the lid.
const BULB = { x: .0925, half: .0265, y: .64 };
const hoodLine = (x: number): number => {
  const u = (x - BULB.x) / BULB.half;
  return .6655 - .0005 * u - .0137 * u * u;
};

// The blink moves a vertex down by this fraction of its stored lid height.
const LID = .921;

// A lens that follows the skin below it. A tilted ellipsoid would cut into the cheek or the bulb.
// Concentric rings run from a buried skirt to a single middle point. Each point carries its three paint channels.
function lens(s: Sculpt, finish: number, sides: number, lifts: number[],
  place: (ring: number, angle: number, lift: number) => [...at: XYZ, ...paint: XYZ]): void {
  const surface = new Surface(), paint: XYZ[] = [];
  let previous: number[] = [];
  lifts.forEach((lift, ring) => {
    const row = Array.from({ length: ring < lifts.length - 1 ? sides : 1 }, (_, j) => {
      const [x, y, z, r, g, b] = place(ring, 2 * Math.PI * j / sides, lift);
      paint.push([r, g, b]);
      return surface.point(x, y, z);
    });
    if (ring) surface.join(previous, row);
    previous = row;
  });
  const mesh = s.skin(surface, "#ffffff"), pigment = mesh.getAttribute("pigment"), normal = mesh.getAttribute("normal");
  paint.forEach((p, i) => {
    pigment.setXYZW(i, ...p, finish);
    // Finish 23.25 shades ivory by its height in view. Turn it towards the sky, or it goes grey at the village camera.
    if (finish === 23.25) {
      normal.setXYZ(i, ...unit([.35 * normal.getX(i), .894 + .35 * normal.getY(i), .447 + .35 * normal.getZ(i)]));
    }
  });
}

// Columns of an upper lid across the eye. The inner seven match the upper rim of the ivory lens.
const LIDS = [-1.15, -.924, -.707, -.383, 0, .383, .707, .924, 1.15];
const plump = (t: number): number => Math.sqrt(Math.max(0, 1 - (t / 1.15) ** 2));

// A full upper lid. Its section runs from a crease sunk in the skin, over a soft swell, to an edge that turns under.
// The edge stands in front of the lens, so the eye looks out from beneath real flesh. Both corners taper into the face.
// It stays in place during a blink, while the lens and the lash close below it.
function hood(s: Sculpt, d: number, paint: [string, number], section: [rise: number, lift: number][],
  place: (t: number, rise: number, lift: number) => XYZ): void {
  const surface = new Surface();
  let previous: number[] = [];
  LIDS.forEach((t, i) => {
    const full = plump(t), corner = i === 0 || i === LIDS.length - 1;
    const row = (corner ? section.slice(0, 1) : section).map(([rise, lift]) => {
      // The crease and both corners sink deeper than the facets of a bulb fall inside its true curve.
      const [x, y, z] = place(t, rise * full, lift * full - .0016);
      return surface.point(d * x, y, z);
    });
    if (i) surface.join(previous, row, false);
    previous = row;
  });
  if (d < 0) surface.indices.reverse();
  s.skin(surface, paint);
}

// Ivory first, then a dark iris on top. Both fold onto the same line in a blink.
function faceEye(s: Sculpt, d: number): void {
  const middle = EYE.y - .0005;
  lens(s, 23.25, 16, [-.003, .0008, .0032, .0038], (ring, a, lift) => {
    const r = [1.06, 1, .55, 0][ring]!, edge = EYE.x + d * EYE.half * Math.cos(a);
    const rim = Math.sin(a) >= 0 ? upperLid(edge) : lowerLid(edge);
    const x = EYE.x + (edge - EYE.x) * r, y = middle + (rim - middle) * r;
    // The upper rim darkens slightly, as if the lid shaded it.
    const k = .5 * Math.min(1, r) * (Math.sin(a) > .1 ? .92 : .8);
    return [d * x, y, front(x, y) + lift, .5 + k * Math.cos(a), .5 + k * Math.sin(a), .5 + (y - closed(x)) / LID];
  });
  // Same channels as Sculpt.eye: iris coordinates, lid height for the blink, and the onyx finish.
  const cx = .0605, cy = .4535, rx = .0165, ry = .0205, scale = .0265;
  // The paint is centred on the closing line, not on the iris. Its scale spans the full drop of the open lid.
  const line = closed(EYE.x);
  lens(s, 21, 12, [.0034, .0054, .007, .0076], (ring, a, lift) => {
    const r = [1, .96, .55, 0][ring]!, full = cx + d * rx * Math.cos(a);
    // The lids bound the round iris. The inner rings shrink from that outline, so none of them fold over.
    const rim = Math.min(upperLid(full), Math.max(lowerLid(full) + .001, cy + ry * Math.sin(a)));
    const x = cx + (full - cx) * r, y = cy + (rim - cy) * r;
    return [d * x, y, front(x, y) + lift, .5 + .5 * r * Math.cos(a), .5 + .5 * (y - line) / scale, scale / LID];
  });

  const across = (t: number): number => EYE.x + EYE.half * t;
  // A thin, dark line under the edge of the lid.
  const weights = [.0005, .0013, .0017, .002, .0021, .0021, .002, .0016, .0005];
  const lashes = LIDS.map((t, i): [number, number] => [t, weights[i]!]);
  const lash = cordage(s, lashes.map(([t, r]): Cord => {
    const x = across(t), y = upperLid(x) + .0003;
    return [d * x, y, front(x, y) + .0004 + .0057 * plump(t), r];
  }), "#3f1f28").getAttribute("pigment");
  // Keep each ring of the lash whole as it follows the lid. Matte pigment codes from .25 store its drop.
  for (let i = 0; i < lash.count; i++) {
    const x = across(lashes[Math.floor(i / 3)]![0]);
    lash.setW(i, .25 + (upperLid(x) - closed(x)) / LID);
  }
  // The raised lid is a narrow fold, so its crease stays clear of the brow.
  hood(s, d, skin, [[1, 0], [.74, .0032], [.46, .0056], [.2, .0072], [0, .0068], [.02, .002]], (t, rise, lift) => {
    const x = across(t), y = upperLid(x) + .0002 + .0125 * rise;
    return [x, y, front(x, y) + lift];
  });
}

function feelerEye(s: Sculpt, d: number): void {
  // Everything closes onto one line, just below the middle of the opening, where the bulb is fullest.
  const line = .638;
  lens(s, 23.25, 14, [-.003, .0018, .0038, .004], (ring, a, lift) => {
    const r = [1.05, 1, .56, 0][ring]!, u = Math.cos(a), v = Math.sin(a), edge = BULB.x + d * BULB.half * u;
    // The ivory runs a little way in under the lid, which alone draws the line across it.
    const rim = v > 0 ? Math.min(BULB.y + .035 * v, hoodLine(edge) + .0015) : BULB.y + .019 * v;
    const y = BULB.y + (rim - BULB.y) * r;
    // The bulb leans outwards as it rises, so the lower half of the eye follows it back towards the stalk.
    const x = BULB.x + (edge - BULB.x) * r + .36 * Math.min(0, y - BULB.y);
    // The paint darkens under the lid.
    const k = (v > .1 ? .46 : .4) * Math.min(1, r);
    // The bulb recedes towards its crown. Extra lift under the lid keeps the top rim from sinking in a blink.
    const crown = ring === 1 ? .003 * Math.max(0, v) ** 4 : 0;
    return [d * x, y, bulb(x, y) + lift + crown, .5 + k * u, .5 + k * v, .5 + (y - line) / LID];
  });
  // A hair outside the middle of the ivory. Any closer to the midline and the two feelers look cross-eyed.
  // The iris leaves ivory all the way around, clear of the raised lid.
  const cx = .0935, cy = .6445, rx = .0145, ry = .0155, scale = .0235;
  lens(s, 21, 12, [.002, .005, .0068, .0074], (ring, a, lift) => {
    // The buried skirt reaches past the rim, but its paint coordinates must stay within 0 to 1.
    const r = [1.04, .98, .58, 0][ring]!, k = .5 * Math.min(1, r), u = Math.cos(a), full = cx + d * rx * u;
    const rim = Math.min(hoodLine(full) + .0005, cy + ry * Math.sin(a));
    const x = cx + (full - cx) * r, y = cy + (rim - cy) * r;
    return [d * x, y, bulb(x, y) + lift, .5 + k * u, .5 + .5 * (y - line) / scale, scale / LID];
  });
  // A short, thin lid. The bulb falls away steeply here, so the crease has to sink deeper than on the face.
  hood(s, d, stalk, [[1, -.0015], [.66, .0036], [.28, .0068], [0, .0072], [.02, .003]], (t, rise, lift) => {
    const x = BULB.x + BULB.half * t, y = hoodLine(x) + .0055 * rise;
    return [x, y, bulb(x, y) + lift];
  });
}

export function drifter(s: Sculpt): void {
  shell(s);
  figure(s);
  // The tail is the back of a snail's foot: a short, flat wedge, softly rounded above, that thins to a slim point.
  // It stays narrower than the gap between the feet for most of its length, so both legs keep their outline from behind.
  // Its root narrows to stay above the saddle.
  s.loft([
    [0, 0, 0], [.03, .0075, .0045], [.1, .0145, .0078], [.22, .023, .0118], [.38, .0325, .017], [.58, .0415, .0235],
    [.8, .047, .0295], [.94, .036, .024], [1, 0, 0],
  ], stalk, 12, (p, _, __, v) => {
    const t = p.y, thick = p.z * (v > 0 ? .6 : 1);
    p.set(p.x, .064 + .08 * t ** 1.15 - .9 * thick, -.135 + .15 * t + .42 * thick);
  });

  for (const d of [-1, 1]) {
    faceEye(s, d);
    // Short, soft and level brows. A raised inner end would look sad, and a thin arch surprised.
    cordage(s, ([[.0485, .4953, .0007], [.055, .4975, .0025], [.0625, .4985, .003], [.07, .4976, .0025],
      [.0765, .4955, .0007]] as XYZ[]).map(([x, y, r]): Cord => [d * x, y, front(x, y) + .0003, r]), "#a5623f");
    s.loft(FEELER, stalk, 14, undefined, d);
    feelerEye(s, d);

    // The arm slopes straight out of the neck, hangs a little away from the belly, draws in softly at the wrist
    // and fills out again at the palm.
    s.loft([
      [.1465, 0, 0, .1185, .1475], [.151, .0145, .0135, .1182, .1474], [.16, .0225, .0205, .1166, .147],
      [.174, .0264, .0242, .113, .1455], [.189, .0256, .0244, .1083, .1415], [.206, .0246, .0248, .1028, .1352],
      [.23, .0258, .0268, .0955, .1245], [.257, .0277, .0284, .0881, .1108], [.282, .0278, .0284, .0822, .0958],
      [.304, .0238, .025, .079, .0795], [.319, .0145, .0155, .0775, .0655], [.3265, 0, 0, .077, .058],
    ], skin, 14, undefined, d);
    // Three short fingers curve around the palm, the middle one longest, and a thumb rests towards the belly.
    // Neighbours overlap at the root, so each pair parts in a crease instead of a gap.
    for (const finger of [
      [[.1415, .168, .126, .0098], [.1402, .154, .1315, .0108], [.1393, .144, .1335, .0102], [.1388, .1375, .134, .0068], [.1386, .1345, .134, 0]],
      [[.1525, .168, .1215, .01], [.1532, .1525, .1255, .0112], [.1531, .141, .1268, .0105], [.1528, .1345, .127, .007], [.1526, .1313, .127, 0]],
      [[.1605, .17, .112, .0096], [.1632, .156, .1135, .0106], [.1636, .1465, .1138, .0098], [.1634, .1405, .1138, .0064], [.1632, .1376, .1138, 0]],
      [[.1335, .19, .12, .0102], [.1255, .178, .131, .0112], [.122, .1695, .1355, .0102], [.1205, .1635, .137, .0066], [.12, .1605, .1372, 0]],
    ] as Cord[][]) {
      cordage(s, finger.map(([x, y, z, r]): Cord => [d * x, y, z, r]), skin, 6);
    }
  }
  // A small, closed mouth. It is all but straight, and its corners ease down by less than its own thickness.
  cordage(s, ([[-.0128, .4168, .0004], [-.0066, .4176, .0013], [0, .4178, .0015], [.0066, .4176, .0013],
    [.0128, .4168, .0004]] as XYZ[]).map(([x, y, r]): Cord => [x, y, front(x, y) + .0006, r]), "#74382f");

  // One necklace follows the collarbones around to the sides of the neck.
  cordage(s, [[.0575, .345, .094, .0035],
    ...[.045, .034, .022, .011, 0, -.011, -.022, -.034, -.045].map((x): Cord => {
      const y = .291 + .032 * (Math.abs(x) / .045) ** 1.3;
      return [x, y, front(x, y) + .002, .0035];
    }),
    [-.0575, .345, .094, .0035]], cord);
  for (const x of [-.0455, -.034, -.0195, .0195, .034, .0455]) {
    const y = .291 + .032 * (Math.abs(x) / .045) ** 1.3;
    // Dull brass at the sides, bright gold towards the pendant.
    s.ball([x, y, front(x, y) + .003], [.0054, .0054, .0054], Math.abs(x) > .04 ? gold : foil, undefined, 5);
  }
  s.ball([0, .287, front(0, .287) + .004], [.0075, .008, .007], turquoise, undefined, 5);
  emblem(s, [0, .267, front(0, .267) + .006], unit([0, .22, .97]), .018, true);
}
