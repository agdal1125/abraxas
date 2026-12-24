import { CatmullRomCurve3, Color, MathUtils, Ray, Vector3 } from "three";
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
const sides = [-1, 1];

export const SELEN_LENS: [number, number, number] = [-.06, .528, .0985];

type XYZ = [number, number, number];
type Paint = string | [string, number];
type Table = readonly (readonly number[])[];
type Skin = { side?: number; ends?: [boolean, boolean]; tone?: string | undefined; relax?: number };

// Place every vertex of a skin directly. The optional fourth value blends in a second pigment.
// Points are given for the right side; a mirrored skin turns its faces back out.
function mould(s: Sculpt, paint: Paint, rows: number, count: number,
  place: (row: number, angle: number) => [number, number, number, number?],
  { side = 1, ends = [true, true], tone, relax }: Skin = {}) {
  const skin = new Surface(), fade: number[] = [];
  let lower: number[] = [];
  for (let row = 0; row < rows; row++) {
    const tip = (row === 0 && ends[0]) || (row === rows - 1 && ends[1]);
    const ring = Array.from({ length: tip ? 1 : count }, (_, j) => {
      const [x, y, z, weight = 0] = place(row, j * 2 * Math.PI / count);
      fade.push(MathUtils.clamp(weight, 0, 1));
      return skin.point(side * x, y, z);
    });
    if (row) skin.join(lower, ring);
    lower = ring;
  }
  if (side < 0) skin.indices.reverse();
  if (relax !== undefined) skin.relax(relax, 1);
  const mesh = s.skin(skin, paint);
  if (tone) {
    const second = new Color(tone), tint = mesh.getAttribute("pigment");
    for (const [i, w] of fade.entries()) {
      tint.setXYZ(i, MathUtils.lerp(tint.getX(i), second.r, w),
        MathUtils.lerp(tint.getY(i), second.g, w), MathUtils.lerp(tint.getZ(i), second.b, w));
    }
  }
  return mesh;
}

// Sweep an oval along a bent path. Depth follows the outward direction and width lies across it.
function sweep(s: Sculpt, paint: Paint, path: [x: number, y: number, z: number, width: number, depth: number][],
  outward: XYZ, count: number, skin: Skin = {}, swell: (row: number, angle: number) => number = () => 1,
  fade: (row: number, angle: number) => number = () => 0): void {
  const frames = path.map((_, i) => {
    const a = path[Math.max(0, i - 1)]!, b = path[Math.min(path.length - 1, i + 1)]!;
    const along = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    const out = new Vector3(...outward);
    out.addScaledVector(along, -out.dot(along)).normalize();
    return { out, across: new Vector3().crossVectors(along, out) };
  });
  mould(s, paint, path.length, count, (row, a) => {
    const [x, y, z, width, depth] = path[row]!, { out, across } = frames[row]!;
    const m = swell(row, a), u = width * m * Math.sin(a), v = depth * m * Math.cos(a);
    return [x + across.x * u + out.x * v, y + across.y * u + out.y * v, z + across.z * u + out.z * v, fade(row, a)];
  }, skin);
}

type Taper = readonly (readonly [along: number, width: number])[];
const sleek: Taper = [[0, 0], [.16, 1], [.6, .68], [1, 0]];
const finger: Taper = [[0, 0], [.25, 1], [.74, .9], [1, 0]];

// One flattened lock of fur. The root is buried and the tip lifts off the coat.
// A sleek lock is fullest at the root, so neighbours merge there and part only at their points.
// An optional second tone stains the root with the colour of the coat it grows from.
function lock(s: Sculpt, paint: Paint, root: XYZ, tip: XYZ, outward: XYZ, width: number, depth: number, side = 1,
  shape: Taper = sleek, tone?: string): void {
  const length = Math.hypot(tip[0] - root[0], tip[1] - root[1], tip[2] - root[2]);
  sweep(s, paint, shape.map(([t, w]) => {
    const lift = .3 * length * t * (1 - t);
    return [MathUtils.lerp(root[0], tip[0], t) + outward[0] * lift, MathUtils.lerp(root[1], tip[1], t) + outward[1] * lift,
      MathUtils.lerp(root[2], tip[2], t) + outward[2] * lift, w * width, w * depth];
  }), outward, 5, { side, tone }, undefined, row => (1 - shape[row]![0]) ** 2);
}

// Interpolate the later columns of a profile by its first.
function between(table: Table, at: number): number[] {
  let i = 1;
  while (i < table.length - 1 && table[i]![0]! < at) i++;
  const a = table[i - 1]!, b = table[i]!;
  const t = MathUtils.clamp((at - a[0]!) / (b[0]! - a[0]!), 0, 1);
  return a.slice(1).map((value, j) => MathUtils.lerp(value, b[j + 1]!, t));
}

// The broad front plane turns quickly at the cheeks, so the eyes lie on the face without bulging.
function facePlane(table: Table, x: number, y: number): number {
  const [width = 0, depth = 0, forward = 0] = between(table, y);
  const across = Math.min(1, Math.abs(x) / Math.max(width, 1e-6)) ** (1 / .9);
  return forward + depth * (1 - across * across) ** .375;
}

// Columns crowd towards the muzzle. The plain back of the head needs far fewer.
function visage(s: Sculpt, paint: Paint, table: Table, count: number, tone: string,
  relief: (x: number, y: number, turn: number) => [number, number, number, number], crowd = .38): void {
  mould(s, paint, table.length, count, (row, a) => {
    const [y = 0, width = 0, depth = 0, forward = 0] = table[row]!;
    const signed = a > Math.PI ? a - 2 * Math.PI : a, turn = signed - crowd * Math.sin(signed);
    const x = width * Math.sign(turn) * Math.abs(Math.sin(turn)) ** .9;
    const z = Math.cos(turn) > 0 ? facePlane(table, x, y) : forward + depth * Math.cos(turn);
    const [dx, dy, dz, weight] = relief(x, y, turn);
    return [x + dx, y + dy, z + dz, weight];
  }, { tone });
}

type Eye = { at: XYZ; half: number; top: number; bottom: number; ball: number; cant: number };

// An almond opening cut from the front of the eye. The heavy lid crops the iris instead of squashing it.
// Pigment keeps the iris coordinates and closing distance expected by the blink in turn-rig.
// A drowsy eye has a rounder opening, a slim upper lid, a lash that thins past the outer corner and a dark rim without ivory.
function gaze(s: Sculpt, d: number, { at, half, top, bottom, ball, cant }: Eye,
  look: { violet: boolean; lash: string; weight: number; wing: number; lid: Paint; drowsy?: boolean }): void {
  const droop = look.drowsy ? 1 : 0, square = droop ? .2 : .35;
  const corner = (u: number) => cant * u + .002 * u * u;
  const edge = (u: number, v: number) => corner(u) + v * (v > 0 ? top * (1 + square * u * u) : bottom);
  const shut = (u: number) => corner(u) - .003 * Math.max(0, 1 - u * u);
  const world = (x: number, y: number, z: number): XYZ => {
    const back = .9211 * z - .3894 * y;
    return [at[0] + .9323 * x + .3616 * back, at[1] + .9211 * y + .3894 * z, at[2] - .3616 * x + .9323 * back];
  };
  const lens = (kind: number, radii: number[], end: number, place: (u: number, v: number, r: number) => XYZ) => {
    // The drowsy iris has its own warm brown finish but shares the bronze coordinates.
    const local: number[] = [], finish = look.drowsy && kind === 23 ? 23.125 : kind;
    const mesh = mould(s, "#ffffff", radii.length, 16, (row, a) => {
      const r = radii[row]!, [x, y, z] = place(r * Math.sin(a), r * Math.cos(a), row);
      const rise = (y - shut(x / half)) / ball;
      let across = x / ball;
      if (kind === 23 && droop) {
        // Stop the corners inside the brown edge. Any further out, ivory mixes with the ink into grey.
        // The limit is a tall oval, so the iris keeps its width under the raised lid.
        across = Math.sign(x) * Math.min(Math.abs(across), .68 * Math.sqrt(Math.max(0, 1 - (rise / .95) ** 2)));
      } else if (kind === 23) {
        // Beyond the iris, hold the ivory of the eye until the dark rim at each corner.
        const reach = Math.hypot(across, rise);
        // The violet eye shades its outer corner only slightly, so the ivory still frames the iris at village scale.
        const shaded = look.violet ? .02 * MathUtils.smoothstep(x / half, .5, .8) : 0;
        const held = row < end ? Math.min(reach, .83 + shaded)
          : MathUtils.lerp(Math.min(reach, .99), .99, MathUtils.smoothstep(Math.abs(x) / half, .45, .85));
        across = Math.sign(x) * Math.sqrt(Math.max(0, held * held - rise * rise));
      }
      // Carry the lit lower band of the violet iris up both sides of the pupil, so the ring survives foreshortening.
      // The pupil stays in place. The closing line moves by less than the thickness of the lash.
      const wrap = kind === 22 ? .16 *MathUtils.smoothstep(Math.abs(across), .3, .75) * MathUtils.smoothstep(rise, -.45, -.05) : 0;
      local.push(.5 + .5 * across, .5 + .5 * (rise - wrap), ball / (1 - .18 * across * across), finish);
      return world(x, y, z);
    }, { side: d, ends: [true, false] });
    const pigment = mesh.getAttribute("pigment");
    for (let i = 0; i < pigment.count; i++) {
      pigment.setXYZW(i, local[4 * i]!, local[4 * i + 1]!, local[4 * i + 2]!, local[4 * i + 3]!);
    }
    if (look.violet) {
      // The rim light always comes from screen right and greys any lens that turns edge-on to it.
      // Lean the shading normals away from that side. They are fixed to the head and keep some of the real curve.
      const normal = mesh.getAttribute("normal"), n = new Vector3();
      const lean = d < 0 ? new Vector3(-.72, .2, .66) : new Vector3(-.08, .2, .98);
      for (let i = 0; i < normal.count; i++) {
        n.fromBufferAttribute(normal, i).multiplyScalar(.3).add(lean).normalize();
        normal.setXYZ(i, n.x, n.y, n.z);
      }
    }
  };
  // A shallower violet lens turns less ivory outwards and hides less of the iris from the side.
  const dome = look.violet ? .009 : .012;
  // The last ring is a skirt that seats the lens under the skin. The violet eye carries its ivory closer to the rim.
  lens(23, [0, .45, look.violet ? .86 : .8, 1, .97], 3, (u, v, row) =>
    [u * half, edge(u, v), row === 4 ? -.011 : dome * (1 - u * u - v * v)]);
  if (look.violet) lens(22, [0, .4, .75, .97], 3, (p, q) => {
    const x = p * ball, u = x / half, limit = Math.sqrt(1 - u * u);
    const y = MathUtils.clamp(shut(u) + q * ball, edge(u, -limit) + .0004, edge(u, limit) - .0004);
    const v = (y - corner(u)) / (y > corner(u) ? top * (1 + square * u * u) : bottom);
    return [x, y, .002 + dome * Math.max(0, 1 - u * u - v * v)];
  });

  const rim = (u: number, lift: number, z: number, radius: number): [number, number, number, number] => {
    const [x, y, w] = world(u * half, edge(u, Math.sqrt(Math.max(0, 1 - u * u))) + lift, z);
    return [d * x, y, w, radius];
  };
  const fall = (p: Vector3): number => {
    const x = d * p.x - at[0], y = p.y - at[1], z = p.z - at[2];
    return Math.max(0, .9211 * y - .1408 * x - .3631 * z - shut((.9323 * x - .3616 * z) / half));
  };
  // The drowsy lash is light and lifted at the inner corner, where weight reads as a frown from above.
  // Its long tip stands far enough forward to clear the turn of the cheek.
  const drop = .0012 * droop, front = .004 + .002 * droop;
  s.curl([rim(-.96, .0005 + .0015 * droop, .003, 0), rim(-.36, .0032 - drop, front, look.weight * (.8 - .2 * droop)),
    rim(.42, .0036 - drop, front, look.weight), rim(1.2 + .04 * droop, look.wing, .002 + .0045 * droop, 0)], look.lash, 6, fall);
  // One short flick leaves the lid above the main stroke, so the outer lashes read as a pair.
  if (droop) s.curl([rim(.66, .0025, front, .5 * look.weight), rim(1.12, .0145, .01, 0)], look.lash, 4, fall);
  // A thick fold over the drowsy eye reads as fatigue, so its lid is the slimmer of the two.
  s.curl([rim(-.85, .005, 0, .003), rim(.05, .0085 + .0004 * droop, -.001 + .002 * droop, .0075 - .0025 * droop),
    rim(1, .006, -.002, .002 + .001 * droop)], look.lid, 6);
}

// Selen's colours are mixed per vertex, in the order the skin is laid down. White pigment carries the finish.
const dye = (from: Color, to: Color, amount: number): Color => from.clone().lerp(to, MathUtils.clamp(amount, 0, 1));

function stain(mesh: ReturnType<Sculpt["skin"]>, colours: Color[]): void {
  const pigment = mesh.getAttribute("pigment");
  for (const [i, { r, g, b }] of colours.entries()) pigment.setXYZ(i, r, g, b);
}

function painted(s: Sculpt, finish: number, rows: number, count: number, place: (row: number, angle: number) => XYZ,
  tint: (p: XYZ, row: number, angle: number) => Color, skin: Skin = {}) {
  const colours: Color[] = [];
  const mesh = mould(s, ["#ffffff", finish], rows, count, (row, a) => {
    const p = place(row, a);
    colours.push(tint(p, row, a));
    return p;
  }, skin);
  stain(mesh, colours);
  return mesh;
}

// A low star set into a surface that may face any way. Its open back rests on the fur.
// Four slim points by default. A five-point star keeps a fuller waist.
function spark(s: Sculpt, at: Vector3, out: Vector3, size: number, paint: Paint, points = 4): void {
  const up = new Vector3(0, 1, 0).addScaledVector(out, -out.y).normalize(), across = new Vector3().crossVectors(out, up);
  mould(s, paint, 2, 2 * points, (row, a) => {
    const r = row ? 0 : size * (Math.cos(points * a) > 0 ? 1 : points > 4 ? .48 : .32);
    const p = at.clone().addScaledVector(out, row * .3 * size)
      .addScaledVector(across, r * Math.sin(a)).addScaledVector(up, r * Math.cos(a));
    return [p.x, p.y, p.z];
  }, { ends: [false, true] });
}

function selen(s: Sculpt): void {
  const coat = new Color("#43347f"), crown = new Color("#46368a"), plum = new Color("#2b2140");
  const cream = new Color("#cfc0f0"), lilac = new Color("#b09ce0"), belly = new Color("#bdabe9");
  const gold: [string, number] = ["#dca65a", 3], starlit: [string, number] = ["#dcd6ff", 3];
  // Plain short fur. The ears and the tail keep the starry finish 10.125.
  const nap = 10.25;
  // A pear of a body: full hips, a slim waist, then shoulders that slope into a furred neck without a step.
  // The neck stays wide until it is inside the skull, so no gap opens under the head from behind.
  const trunk = [
    [.1, 0, 0, -.002], [.112, .044, .042, -.004], [.134, .068, .058, -.006], [.16, .077, .065, -.006],
    [.192, .0745, .0635, -.002], [.228, .066, .058, .003], [.268, .0585, .053, .005], [.306, .059, .051, .004],
    [.332, .0635, .05, .002], [.354, .068, .0495, 0], [.372, .0668, .0475, 0], [.388, .0615, .0455, .001],
    [.403, .055, .0435, .003], [.419, .0498, .0422, .0055], [.436, .0465, .042, .0085], [.452, .044, .0415, .011],
    [.47, 0, 0, .012],
  ] as const;
  const blunt = (n: number, power: number) => Math.sign(n) * Math.abs(n) ** power;
  painted(s, nap, trunk.length, 20, (row, a) => {
    // Columns crowd towards the belly, where the pale oval needs a clean edge.
    const [y, width, depth, forward] = trunk[row]!, turn = a - .3 * Math.sin(a);
    // The section squares off between the shoulder blades, so the arms leave a broad back instead of a tube.
    const power = 1 - .16 * Math.exp(-(((y - .35) / .035) ** 2));
    return [width * blunt(Math.sin(turn), power), y, forward + depth * blunt(Math.cos(turn), power)];
  }, ([x, y, z]) => dye(coat, belly, z > 0 ? 1 - MathUtils.smoothstep(Math.hypot(x / .052, (y - .21) / .07), .7, 1.08) : 0));
  // The way the trunk faces near a point. The top of each arm borrows it, so light crosses the shoulder without a seam.
  const facing = (x: number, y: number, z: number): Vector3 => {
    const [width = 1, depth = 1, forward = 0] = between(trunk, y);
    const [wider = 1, deeper = 1] = between(trunk, y - .01), [slimmer = 1, flatter = 1] = between(trunk, y + .01);
    const u = x / width, v = (z - forward) / depth;
    return new Vector3(u / width, (u * u * (wider - slimmer) / width + v * v * (deeper - flatter) / depth) / .02, v / depth).normalize();
  };

  // A short V of fur starts under the jaw, spreads over the front of both shoulders and closes high on the chest.
  // It lies close to the body, because a long sheet that stands off the trunk reads as a beard.
  // It is an open sheet. All of its edges sink into the trunk, so nothing of it shows from behind.
  const bib = [
    [.272, .006, .003, .0525], [.28, .0145, .009, .0525], [.291, .028, .017, .0495], [.303, .043, .0245, .0455],
    [.315, .0555, .031, .041], [.327, .0645, .037, .0365], [.341, .0715, .0425, .032], [.355, .0748, .046, .0285],
    [.369, .0748, .048, .0265], [.383, .072, .049, .0253], [.396, .068, .049, .0253], [.41, .0625, .048, .0265],
    [.426, .056, .0455, .0285], [.442, .049, .041, .0325], [.456, .036, .03, .038],
  ] as const;
  // Three uneven waves drift, part and rejoin as they fall. Their widths never line up, so no lock repeats its neighbour
  // and no row alternates with the next, which would read as scales.
  const clump = (y: number, a: number): number => {
    const drift = a + .16 * Math.sin(17 * y + 1.1) + .05 * Math.sin(41 * y + 2.3 * a);
    return .52 * Math.cos(6.3 * drift + .5) + .31 * Math.cos(10.9 * drift - 9 * y + 1.9) + .17 * Math.cos(17 * drift + 13 * y);
  };
  const brim = 1.75;
  // This sheet is only the undercoat. Its relief stays shallow, so the locks laid over it never drown in it.
  const chest = (y: number, a: number): XYZ => {
    const [width = 0, depth = 0, forward = 0] = between(bib, y), aside = Math.abs(a);
    const relief = .0028 * clump(y, a) * Math.min(1, width / .05)
      * (1 - MathUtils.smoothstep(aside, 1.05, 1.6)) * (1 - MathUtils.smoothstep(y, .425, .45));
    const sunk = 1 - .22 * MathUtils.smoothstep(aside / brim, .7, 1);
    return [(width * sunk + relief) * Math.sin(a), y, forward + (depth * sunk + relief) * Math.cos(a)];
  };
  const fur = new Color("#fffcff"), valley = new Color("#cbbdf0");
  const mantle = new Surface(), shades: Color[] = [];
  let hem: number[] = [];
  for (const [row, [y]] of bib.entries()) {
    const ring = Array.from({ length: 21 }, (_, j) => {
      const q = j / 10 - 1, a = brim * q * (.72 + .28 * q * q), full = clump(y, a);
      const [x, , z] = chest(y, a);
      // The brightest fur forms a V that opens from the point of the chest to both shoulders.
      const vee = 1 - MathUtils.smoothstep(Math.abs(x) / (.012 + .62 * (y - .272)), .55, 1.1);
      // The pale fur gives way to the coat on the shoulder itself, along the same uneven locks.
      // It is a shade deeper than the locks, so the partings between them keep their depth.
      shades.push(dye(dye(valley, fur, .12 + .35 * full + .34 * vee), coat, MathUtils.smoothstep(Math.abs(a) - .12 * full, 1.15, 1.45)));
      // Full locks hang lower than the grooves between them.
      return mantle.point(x, y - (row ? .006 * Math.max(0, full) * (1 - MathUtils.smoothstep(y, .28, .325)) : 0), z);
    });
    if (row) mantle.join(hem, ring, false);
    hem = ring;
  }
  stain(s.skin(mantle, ["#ffffff", nap]), shades);
  // Fine, single-pointed locks lie over the undercoat in five loose layers. Each one starts below the surface, rises as it
  // falls and ends clear of the buried roots of the layer below, so every tip casts a real edge.
  // The locks follow this envelope: the bib itself, then the belly just under its hem.
  const pelt: Table = [
    [.24, .046, .022, .0385], [.262, .045, .022, .0385], [.28, .046, .0225, .0395], [.291, .049, .026, .0405],
    [.303, .053, .0295, .041], [.315, .0575, .033, .0395], ...bib.slice(5),
  ];
  // [along the lock, breadth, height of the crest, height of both edges]
  const fall = [
    [0, .72, -.004, -.006], [.22, 1, .003, -.003], [.48, .84, .0068, .0002], [.76, .46, .0088, .0045],
  ] as const;
  const locks = new Surface(), sheen: Color[] = [];
  // Uneven but repeatable, so the visibility bake always meets the same vertices.
  const stray = (seed: number): number => {
    const n = 43758.5453 * Math.sin(12.9898 * seed);
    return 2 * (n - Math.floor(n)) - 1;
  };
  let strand = 0;
  // [root height, length in the middle, angle of the outermost lock, locks, lift]
  for (const [high, length, reach, count, lift] of [
    [.33, .076, .46, 9, .75], [.351, .07, .82, 13, .95], [.376, .066, 1.06, 16, 1], [.403, .062, 1.17, 18, 1.05],
    [.432, .058, 1.06, 15, 1],
  ] as const) {
    for (let i = 0; i < count; i++) {
      const seed = ++strand, q = 2 * i / (count - 1) - 1;
      // Neighbours lean together in twos and threes, so the tips gather into wisps instead of even rows.
      const from = reach * q + .035 * stray(seed), to = .95 * from + .07 * Math.sin(9 * from + 40 * high) + .05 * stray(seed + .37);
      const root = high + .008 * stray(seed + .61), low = root - length * (1 - .3 * q * q) * (1 + .2 * stray(seed + .83));
      const sway = .055 * stray(seed + .19), breadth = .0077 * (1 + .18 * stray(seed + .47)), glow = .95 + .05 * stray(seed + .71);
      const lay = (t: number, u: number, height: number, bright: number): number => {
        const y = MathUtils.lerp(root, low, t), bend = MathUtils.lerp(from, to, t) + sway * Math.sin(Math.PI * t);
        const [width = 1, depth = 1, forward = 0] = between(pelt, y);
        const a = bend + u * breadth / Math.hypot(width * Math.cos(bend), depth * Math.sin(bend));
        const raised = height > 0 ? height * lift : height;
        sheen.push(dye(valley, fur, bright * glow * MathUtils.smoothstep(t, -.1, .3)));
        return locks.point((width + raised) * Math.sin(a), y, forward + (depth + raised) * Math.cos(a));
      };
      // The crest wanders off the middle, so no lock is a mirrored leaf.
      const part = .3 * stray(seed + .29);
      let above: number[] = [];
      for (const [row, [t, wide, crest, edge]] of fall.entries()) {
        const ring = [lay(t, -wide, edge, .86), lay(t, part * wide, crest, 1), lay(t, wide, edge, .86)];
        // The rows run downwards, so the new one is the lower.
        if (row) locks.join(ring, above, false);
        above = ring;
      }
      const tip = lay(1, part, .0082 + .005 * Math.abs(q) ** 3, 1);
      for (const j of [0, 1]) locks.indices.push(tip, above[j + 1]!, above[j]!);
    }
  }
  stain(s.skin(locks, ["#ffffff", nap]), sheen);

  // The brush is as wide as the hips where it leaves them. It runs far back, almost brushes the ground,
  // then rises in a plump J. Each section spans the J from its outer edge to its inner edge, so the tight crook never folds.
  // The rising half climbs nearly upright and stays full to its rounded shoulder. Only a short, soft flick leaves it.
  // [outer reach, outer height, inner reach, inner height, half-thickness]
  const plume = [
    [0, .165, 0, .165, 0], [.04, .112, .034, .202, .042], [.085, .076, .082, .19, .062], [.135, .044, .126, .176, .078],
    [.19, .021, .168, .165, .092], [.247, .009, .205, .162, .103], [.305, .011, .238, .166, .11], [.36, .03, .266, .178, .113],
    [.408, .066, .287, .195, .113], [.443, .112, .3, .215, .11], [.463, .162, .307, .237, .104], [.471, .213, .311, .261, .096],
    [.469, .262, .316, .287, .086], [.459, .305, .325, .314, .074], [.445, .339, .339, .34, .06], [.431, .364, .358, .364, .0445],
    [.423, .383, .379, .385, .029], [.424, .4, .4, .403, .0155], [.436, .416, .424, .419, .006], [.455, .432, .455, .432, 0],
  ] as const;
  const last = plume.length - 1;
  const station = (i: number, a: number, lift: number): Vector3 => {
    const [far, low, near, high, thick] = plume[i]!, middle = (far + near) / 2;
    const half = Math.hypot(near - far, high - low) / 2;
    const run = half ? (near - far) / (2 * half) : 0, rise = half ? (high - low) / (2 * half) : 1;
    // Three shallow folds turn slowly along the brush. Nothing interrupts its outline.
    const fold = 1 + .024 * Math.sin(3 * a - .3 * i) * Math.sin(Math.PI * i / last);
    const up = (half * fold + lift) * Math.cos(a), aside = (thick * fold + lift) * Math.sin(a), reach = middle + run * up;
    // Seen from above, the reach runs straight back first and only then bends towards the right.
    // From the front quarter the whole brush therefore clears the hip instead of hiding behind it.
    const gx = -.14 - 1.32 * middle, gz = -1 + .2 * middle, size = Math.hypot(gx, gz);
    return new Vector3(-.14 * reach - .66 * reach * reach - gz / size * aside, (low + high) / 2 + rise * up,
      -reach + .1 * reach * reach + gx / size * aside);
  };
  // On the rising half, angle zero faces forward, a quarter turn faces the body and half a turn faces back.
  const brush = (row: number, a: number, lift = 0): Vector3 => {
    const i = Math.min(last - 1, Math.floor(row));
    return station(i, a, lift).lerp(station(i + 1, a, lift), row - i);
  };
  s.limb([0, .17, -.045], 1, () => {
    const night = new Color("#261860"), violet = new Color("#5b3fb0"), dawn = new Color("#a794e2");
    // The rows crowd towards the tip, so the colours follow the true length of the brush instead of the row number.
    const travel = [0];
    for (let i = 1; i <= last; i++) {
      const [f0, l0, n0, h0] = plume[i - 1]!, [f1, l1, n1, h1] = plume[i]!;
      travel.push(travel[i - 1]! + Math.hypot(f1 + n1 - f0 - n0, l1 + h1 - l0 - h0) / 2);
    }
    painted(s, 10.125, plume.length, 28, (row, a) => {
      const p = brush(row, a);
      return [p.x, p.y, p.z];
    }, (_, row, a) => {
      // The coat of the back deepens into night, then warms through violet to a lilac tip. Each change spans several rows,
      // because anything narrower than the row spacing turns into rings around the brush.
      // A slow drift around the section keeps the changes from running straight across.
      const t = travel[row]! / travel[last]! + .03 * Math.sin(a + .7) + .014 * Math.sin(2 * a - 1.3);
      // One faint, broad glow lies on a single flank. The finish supplies the finer nebula.
      const glow = .28 * Math.exp(-(((t - .6) / .16) ** 2)) * (.5 + .5 * Math.cos(a - 1.2 - 3 * t));
      const body = dye(dye(night, coat, 1 - MathUtils.smoothstep(t, .04, .3)), violet, glow);
      return dye(dye(body, violet, .8 * MathUtils.smoothstep(t, .46, .9)), dawn, .9 * MathUtils.smoothstep(t, .7, 1));
    });
    const pin = (row: number, a: number, size: number, paint: Paint) => {
      const at = brush(row, a, .001);
      spark(s, at, brush(row, a, .02).sub(at).normalize(), size, paint, size > .015 ? 5 : 4);
    };
    // Gold threads bow with the brush, so no chord sinks into the fur. Each view keeps its own figure.
    for (const [r0, a0, r1, a1] of [
      [11, -1.25, 9.6, -.8], [7.2, -1.5, 8.4, -.7], [6.6, .9, 7.8, 1.35], [7.8, 1.35, 7, 1.9], [11.4, 3.3, 9.8, 2.75],
      [13.4, -.9, 12.2, -.1],
    ] as const) {
      const mark = (t: number): [number, number, number, number] => {
        const p = brush(MathUtils.lerp(r0, r1, t), MathUtils.lerp(a0, a1, t), .0015);
        return [p.x, p.y, p.z, .0013];
      };
      s.curl([mark(0), mark(.5), mark(1)], gold, 3);
    }
    for (const [row, a, size] of [
      [11, -1.25, .007], [9.6, -.8, .011], [7.2, -1.5, .009], [7.8, -1.1, .007], [8.4, -.7, .009], [6.6, .9, .008],
      [7.8, 1.35, .01], [7, 1.9, .007], [11.4, 3.3, .007], [9.8, 2.75, .008], [8.6, 2.05, .017],
      [13.4, -.9, .007], [12.2, -.1, .009],
    ] as const) pin(row, a, size, gold);
    for (const [row, a, size] of [
      [14.6, -.3, .0055], [10.4, -.2, .005], [5.9, -.9, .0055], [11.6, .9, .005],
      [5.4, 1.2, .006], [12.6, 2.5, .0055], [10, -2.4, .006], [6.4, -2.2, .005],
      [15.1, .8, .0045], [14.4, 2.1, .005], [13.4, 1.4, .0055], [14.2, -2.2, .005],
    ] as const) pin(row, a, size, starlit);
  }, "wag");
  // The notebook hangs below the right hand with its inner cover turned 38 degrees off the front.
  // One quarter view therefore meets the cover and the other meets the pale fore-edge.
  // It follows the splay of the arm: its foot swings forward and outward, clear of the leg through a full stride.
  const [bookX, bookZ] = [.609, .793] as const;
  const cover = (along: number, y: number, thick: number): XYZ => {
    const hang = .135 - y, across = along + .16 * hang, out = thick - .14 * hang;
    return [.117 + bookZ * across + bookX * out, y - .16 * along, .0565 + bookX * across - bookZ * out];
  };
  for (const d of sides) {
    s.limb([.044 * d, .18, .004], d, () => {
      const leg = [
        [0, 0, 0, .013, .052], [0, .024, .032, .013, .052], [.007, .0295, .0385, .0135, .052],
        [.019, .03, .038, .012, .052], [.032, .026, .031, .006, .0515], [.047, .0205, .024, -.001, .0505],
        [.073, .0185, .0205, -.005, .049], [.112, .0265, .029, -.004, .046], [.15, .036, .0385, -.002, .041],
        [.186, .036, .038, -.001, .0365], [.22, 0, 0, 0, .032],
      ] as const;
      painted(s, nap, leg.length, 14, (row, a) => {
        const [y, width, depth, forward, aside] = leg[row]!, u = Math.sin(a), v = Math.cos(a);
        // The paw keeps its width around the toes and closes in a soft, broad curve instead of a point.
        const full = (n: number) => row > 0 && row < 5 ? Math.sign(n) * Math.abs(n) ** .84 : n;
        // Two shallow creases divide its front into three toes.
        const crease = row > 0 && row < 4 && v > .8 && Math.abs(u) > .3 ? .0045 : 0;
        return [aside + width * full(u), y, forward + depth * full(v) - crease];
      }, ([, y]) => dye(coat, plum, .85 * (1 - MathUtils.smoothstep(y, .025, .12))), { side: d });
    });

    s.limb([.07 * d, .36, 0], -.54 * d, () => {
      // The arm widens upwards and leans into the slope of the trunk, so the shoulder has no ball and no seam in outline.
      const arm = [
        [.116, 0, 0, .03, .098], [.123, .0125, .0155, .031, .099], [.14, .0185, .022, .028, .1],
        [.158, .0165, .0205, .023, .0985], [.177, .014, .0165, .018, .0965], [.222, .0165, .0185, .008, .0915],
        [.268, .019, .0215, .002, .0835], [.308, .022, .0255, 0, .0735], [.336, .0247, .0288, 0, .063],
        [.358, .0252, .0305, -.001, .0535], [.374, .0228, .0285, -.002, .0445], [.388, .017, .0215, -.002, .036],
        [.398, 0, 0, -.002, .03],
      ] as const;
      const sleeve = painted(s, nap, arm.length, 12, (row, a) => {
        const [y, width, depth, forward, aside] = arm[row]!;
        return [aside + width * Math.sin(a), y, forward + depth * Math.cos(a)];
      }, ([, y]) => dye(coat, plum, 1 - MathUtils.smoothstep(y, .15, .25)), { side: d });
      const place = sleeve.getAttribute("position"), normal = sleeve.getAttribute("normal"), n = new Vector3();
      for (let i = 0; i < place.count; i++) {
        const y = place.getY(i), merge = .85 * MathUtils.smoothstep(y, .322, .372);
        if (!merge) continue;
        n.fromBufferAttribute(normal, i).lerp(facing(place.getX(i), y, place.getZ(i)), merge).normalize();
        normal.setXYZ(i, n.x, n.y, n.z);
      }
      const glove: Paint = ["#2b2140", nap];
      if (d < 0) {
        // Every face of the book is a separate flat sheet, so the boards and the paper keep crisp edges.
        const sheet = (paint: Paint, rows: XYZ[][], lean?: Vector3) => {
          const page = new Surface();
          const rings = rows.map(row => row.map(([along, y, thick]) => {
            const [x, height, z] = cover(along, y, thick);
            return page.point(-x, height, z);
          }));
          for (let i = 1; i < rings.length; i++) page.join(rings[i - 1]!, rings[i]!, false);
          const mesh = s.skin(page, paint);
          if (!lean) return;
          const normal = mesh.getAttribute("normal"), n = new Vector3();
          for (let i = 0; i < normal.count; i++) {
            n.fromBufferAttribute(normal, i).multiplyScalar(.3).add(lean).normalize();
            normal.setXYZ(i, n.x, n.y, n.z);
          }
        };
        // The front cover faces away from the key light, and the rim light greys it from the other quarter.
        // Lean its shading normals towards the key, as on the violet lenses, so it stays teal in both views.
        const lit = new Vector3(-.35, .3, .88);
        const teal: Paint = ["#2fa79c", 1], spine: Paint = ["#1d7f7e", 1], parchment: Paint = ["#f0e4c8", 3];
        const [half, foot, head, board, block] = [.037, .05, .138, .0105, .0075];
        // The outline of one board with worn corners, split into a left and a right side from foot to head.
        const outline = [[half - .005, foot], [half, foot + .005], [half, head - .005], [half - .005, head]] as const;
        for (const face of [-1, 1]) {
          const plate = (thick: number) => [-1, 1].map(edge =>
            outline.map(([along, y]): XYZ => [-edge * face * along, y, face * thick]));
          sheet(teal, plate(board), face < 0 ? lit : undefined);
          sheet(teal, plate(block).reverse());
          const around = (thick: number): XYZ[] => {
            const [left = [], right = []] = plate(thick);
            return [...left, ...[...right].reverse(), left[0]!];
          };
          sheet(teal, [around(block), around(board)]);
        }
        // The paper sits a little inside the boards on its three open sides.
        const paper = [[-half, foot + .004], [half - .003, foot + .004], [half - .003, head - .004], [-half, head - .004]] as const;
        for (let i = 0; i < 3; i++) {
          sheet(parchment, [-block, block].map(thick => [paper[i]!, paper[i + 1]!].map(([along, y]): XYZ => [along, y, thick])));
        }
        sheet(spine, [-1, -.5, .5, 1].map(t => [head - .003, foot + .003].map((y): XYZ =>
          [-half - (Math.abs(t) < 1 ? .0035 : 0), y, t * board])));
        // Both covers carry the same two stars, joined by a gold thread.
        for (const face of [-1, 1]) {
          const [ax, ay, az] = cover(.012, .091, (board + .0004) * face), [bx, by, bz] = cover(-.015, .069, (board + .0004) * face);
          const out = new Vector3(-bookX * face, .14 * face, -bookZ * face).normalize();
          spark(s, new Vector3(-ax, ay, az), out, .0135, gold);
          spark(s, new Vector3(-bx, by, bz), out, .009, gold);
          s.curl([[-ax, ay, az, .0014], [-bx, by, bz, .0014]], gold, 3);
        }
        // The thumb closes over the cover that faces the viewer and three fingers over the one behind it.
        for (let i = -1; i <= 1; i++) {
          lock(s, glove, cover(.007 * i - .015, .16, .011), cover(.0125 * i - .01, .112 + .003 * i * i, .0135),
            [bookX, 0, -bookZ], .0062, .0065, d, finger);
        }
        lock(s, glove, cover(-.014, .158, .005), cover(-.011, .116, -.0125), [-bookX, 0, bookZ], .0068, .0065, d, finger);
      } else {
        for (let i = -1; i <= 1; i++) {
          lock(s, glove, [.1 + .0095 * i, .157, .04], [.1 + .0105 * i, .111 + .003 * i * i, .045], [0, 0, 1], .0062, .0085, d, finger);
        }
        lock(s, glove, [.088, .165, .036], [.081, .13, .048], [-.6, 0, .8], .0065, .0065, d, finger);
      }
    });
    // Tall fox ears turn outwards. From the front the starry flank shows beside the open bowl.
    // The inner edge flares as it reaches the crown, so the flank grows out of the forehead instead of standing on it.
    // The bowl opens 36 degrees outwards. At 45 the far ear stands exactly edge-on to the quarter camera and shrinks to a thorn.
    // A deep back keeps that ear a broad cone, widest where it meets the skull.
    // [height, half-width, centre x, centre z, depth of the back, rise of the rim]
    const [aim, span] = [.588, .809] as const;
    s.limb([.085 * d, .555, -.028], -d, () => {
      const ear = [
        [.508, 0, .07, -.026, 0, 0], [.535, .054, .0735, -.027, .058, .008], [.56, .0675, .0775, -.0285, .068, .0135],
        [.585, .0725, .081, -.0305, .072, .0175], [.61, .0735, .0855, -.033, .0705, .02], [.634, .07, .0935, -.0355, .066, .0205],
        [.66, .063, .1035, -.038, .0595, .02], [.694, .0545, .1145, -.041, .0505, .018], [.73, .0445, .1235, -.045, .0395, .0147],
        [.764, .034, .1305, -.0488, .0285, .0112], [.794, .0235, .1355, -.0522, .0188, .0075],
        [.818, .0145, .1385, -.0545, .011, .0042], [.833, .0075, .14, -.0555, .0055, .0018], [.842, 0, .1405, -.056, 0, 0],
      ] as const;
      const shell = (y: number, a: number, lift = 0): XYZ => {
        const [width = 0, x = 0, z = 0, back = 0, lip = 0] = between(ear, y), u = Math.sin(a), v = Math.cos(a);
        // The front sinks into a deep V of a bowl between two rolled rims.
        const depth = lip * u * u + back * v * (v > 0 ? .2 * Math.abs(u) - .42 * v : 1) + lift;
        return [x + span * width * u + aim * depth, y, z - aim * width * u + span * depth];
      };
      const flank = new Color("#3d2f7e"), dusk = new Color("#33266c");
      painted(s, 10.125, ear.length, 20, (row, a) => shell(ear[row]![0], a),
        ([, y]) => dye(flank, dusk, MathUtils.smoothstep(y, .6, .81)), { side: d });

      // A thin sheet lines the bowl on the same rows and columns as the shell, so no dark facet can break through it.
      // Only its border sinks into the rim, which leaves one clean roll around a bright peach bowl.
      const lining = new Surface(), colours: Color[] = [];
      const peach = new Color("#f4be94"), rose = new Color("#cf8f83"), haze = new Color("#b795d2"), violet = new Color("#b79bd6");
      let lower: number[] = [];
      for (let row = 1; row < ear.length - 1; row++) {
        const y = ear[row]![0], t = (y - .538) / .29;
        const ring = Array.from({ length: 9 }, (_, j) => {
          const q = j / 4 - 1, border = j % 8 === 0 || row === ear.length - 2;
          const [x, , z] = shell(y, q * .4 * Math.PI, border ? -.001 : .002);
          // Peach glows in the middle of the bowl, then fades to lilac along both rims and towards the tip.
          const warm = dye(dye(peach, rose, .4 * (1 - q * q) * (1 - t)), violet, .6 * MathUtils.smoothstep(Math.abs(q), .4, 1));
          colours.push(dye(warm, haze, .75 * MathUtils.smoothstep(t, .45, 1)));
          return lining.point(d * x, y, z);
        });
        if (lower.length) lining.join(lower, ring, false);
        lower = ring;
      }
      if (d < 0) lining.indices.reverse();
      stain(s.skin(lining, ["#ffffff", 14.375]), colours);
      // Pale down is rooted all along the inner rim and across the foot of the bowl, and combs up into it.
      // Two ragged sheets lie inside the hollow. Nothing stands in front of the rim, where it would read as a second horn.
      // [along the root, root height, root angle, tip height, tip angle]
      const comb = [
        [0, .712, -1.08, .738, -.9], [.3, .668, -1.06, .712, -.66], [.6, .625, -1, .684, -.4],
        [.82, .6, -.66, .658, -.12], [1, .594, -.1, .638, .3],
      ] as const;
      const shade = new Color("#a08bd0"), mist = new Color("#cdbdee"), pale = new Color("#e3d8f8");
      for (const [points, reach, lift] of [[8, 1, 0], [6, .6, .0025]] as const) {
        const down = new Surface(), tones: Color[] = [], count = 2 * points + 1;
        let inner: number[] = [];
        for (const step of [0, .5, 1]) {
          const ring = Array.from({ length: count }, (_, j) => {
            const [low = 0, from = 0, high = 0, to = 0] = between(comb, j / (count - 1)), point = j % 2;
            const far = step * reach * (point ? 1 - .2 * Math.sin(5 * j + points + d) : .38);
            // Low enough to stay below the rim, so no pale barb breaks the outline of the far ear.
            const rise = step === 0 ? -.002 : step < 1 ? lift + (point ? .0065 : .004) : lift + .003;
            const [x, y, z] = shell(MathUtils.lerp(low, high, far), MathUtils.lerp(from, to, far), rise);
            tones.push(step === 0 ? shade : step < 1 && !point ? mist : pale);
            return down.point(d * x, y, z);
          });
          if (step) down.join(inner, ring, false);
          inner = ring;
        }
        if (d < 0) down.indices.reverse();
        stain(s.skin(down, ["#ffffff", nap]), tones);
      }
      // Two stars sit on the flank seen from the front and two on the back.
      for (const [y, a] of [[.69, -1.8], [.752, -1.95], [.758, 2.8], [.705, -2.85]] as const) {
        const u = Math.sin(a), v = Math.cos(a), [x, height, z] = shell(y + .006 * d, a);
        const out = new Vector3(d * (span * u + aim * v), 0, span * v - aim * u);
        spark(s, new Vector3(d * x, height, z).addScaledVector(out, .001), out, .0055, starlit);
      }
    }, "lean");
  }

  // The head is held up: the face leans back about twenty degrees at the eyes, the same tilt as the lenses in gaze,
  // while the short muzzle stays level. The village camera then meets the face instead of the forehead.
  // [height, half-width, half-depth, forward, muzzle length, muzzle half-width]
  const skull = [
    [.443, 0, 0, .056, 0, .042], [.4455, .034, .052, .052, .032, .042], [.452, .055, .071, .041, .038, .042],
    [.462, .081, .086, .029, .0415, .043], [.474, .1005, .0965, .018, .043, .0435], [.487, .1145, .1025, .0095, .042, .041],
    [.501, .1215, .1055, .0045, .032, .034], [.515, .1245, .1055, .001, .021, .025], [.528, .1235, .1035, -.0025, .011, .022],
    // Above the brows the outline follows one arc from ear to ear, with no level stretch on top.
    [.543, .1195, .1005, -.0065, .005, .022], [.558, .113, .0955, -.0095, .002, .022], [.572, .1065, .09, -.0115, 0, .022],
    [.585, .0975, .083, -.0135, 0, .022], [.597, .0855, .0735, -.0155, 0, .022], [.607, .073, .063, -.017, 0, .022],
    [.616, .0585, .0505, -.0185, 0, .022], [.6235, .0425, .037, -.0195, 0, .022], [.629, .0255, .022, -.02, 0, .022],
    [.6315, 0, 0, -.02, 0, .022],
  ];
  // The cheek ruff is drawn out of the head itself as one full, rounded swell level with the nose.
  // Its length rises and falls without a jump between rows, because a single long row reads as a blade.
  // [height, length of the fur beyond the cheek]
  const ruff = [
    [.452, 0], [.462, .002], [.471, .0045], [.482, .0075], [.492, .009], [.4995, .0095], [.5055, .0085], [.515, .0055],
    [.527, .002], [.545, 0],
  ] as const;
  const snout = (x: number, y: number): number => {
    const [, , , length = 0, reach = .03] = between(skull, y), aside = Math.abs(x);
    // The socket leans towards the nose, which leaves enough cheek to hold the outer corner of the lens.
    return length * Math.exp(-((aside / reach) ** 2.4))
      - .01 * Math.exp(-(((aside - .052) / .03) ** 2) - ((y - .522) / .019) ** 2)
      + .004 * Math.exp(-(((aside - .058) / .034) ** 2) - ((y - .552) / .011) ** 2);
  };
  // The broad plane that carries the eyes relaxes into a true oval towards the crown, so the forehead rounds off on every side.
  const plane = (x: number, y: number): number => {
    const [width = 0, depth = 0, forward = 0] = between(skull, y);
    const across = Math.min(1, Math.abs(x) / Math.max(width, 1e-6)) ** (1 / .9);
    return forward + depth * (1 - across * across) ** MathUtils.lerp(.375, .5, MathUtils.smoothstep(y, .565, .605));
  };
  const face = (x: number, y: number): number => plane(x, y) + snout(x, y);
  // The pale mask starts beside the nose, dips under each eye and runs out along the cheek.
  const mask = (x: number): number => .4925 + .027 * MathUtils.smoothstep(Math.abs(x), .01, .075);
  const levels = [.443, .4455, .452, .4615, .471, .482, .492, .4995, .5055, .515, .527, .54, .556, .5715,
    .585, .597, .607, .616, .6235, .629, .6315];
  const bridge = new Color("#5f4ea8"), lid = new Color("#9480d0");
  // Forehead, short muzzle and rounded jaw are one skin. Two of its rows follow the edge of the mask,
  // so the colours part along a clean curve instead of stepping between vertices.
  painted(s, nap, levels.length, 34, (row, a) => {
    const base = levels[row]!, signed = a > Math.PI ? a - 2 * Math.PI : a, turn = signed - .38 * Math.sin(signed);
    const spread = Math.sign(turn) * Math.abs(Math.sin(turn)) ** .9, front = Math.cos(turn);
    const [across = 0] = between(skull, base);
    const y = base + (mask(across * spread) - .5025) * Math.exp(-(((base - .5025) / .024) ** 2)) * MathUtils.smoothstep(front, 0, .35);
    const [width = 0, depth = 0, forward = 0] = between(skull, y), x = width * spread;
    // The ruff rises gently from the face and rolls over several columns before it returns behind the cheek.
    const [length = 0] = between(ruff, y), tuft = length * Math.exp(-(((Math.abs(turn) - 1.5) / .36) ** 2));
    // The back of the head is a little shallower than the face, which keeps the profile lean.
    return [x + Math.sign(x) * tuft, y - .15 * tuft, (front > 0 ? face(x, y) : forward + .93 * depth * front) - .45 * tuft];
  }, ([x, y, z]) => {
    // The pale cheek wraps around its rounded edge and ends just behind it.
    const aside = Math.abs(x), front = MathUtils.smoothstep(z + .15 * aside, -.022, .022);
    const nose = .5 * front * Math.exp(-((aside / .026) ** 2) - ((y - .506) / .03) ** 2);
    const shadow = .9 * front * Math.exp(-(((aside - .058) / .034) ** 2) - ((y - .538) / .015) ** 2);
    const pale = front * (1 - MathUtils.smoothstep(y - mask(x), -.003, .004));
    return dye(dye(dye(crown, bridge, nose), lid, shadow), dye(cream, lilac, .5 * MathUtils.smoothstep(aside, .065, .13)), pale);
  });
  // A small, low nose. Its rounded triangle is sunk into the end of the muzzle.
  s.loft([
    [.4685, 0, 0, .149], [.4715, .006, .007, .151], [.4775, .0135, .0105, .153],
    [.4845, .016, .0105, .152], [.4905, .0125, .0085, .1485], [.4935, 0, 0, .144],
  ], ["#2e1e30", 1.25], 10);
  // The closed mouth is one quiet line, level across the middle and barely lifted at the corners.
  const lip = (x: number, y: number, radius: number): [number, number, number, number] => [x, y, face(x, y) + .001, radius];
  s.curl([lip(-.036, .4735, 0), lip(-.017, .4645, .0016), lip(0, .466, .0016), lip(.017, .4645, .0016), lip(.036, .4735, 0)], "#2a1b33", 3);
  s.curl([lip(0, .475, .0014), lip(0, .466, .0014)], "#2a1b33", 3);

  for (const d of sides) {
    // Narrow almond eyes under a low, relaxed lid. The deeper lower edge keeps the violet iris in view from above,
    // and the wide iris leaves only a sliver of ivory at each corner.
    gaze(s, d, { at: [.058, .522, .0925], half: .031, top: .0086, bottom: .0145, ball: .0178, cant: .003 },
      { violet: true, lash: "#180e2b", weight: .0023, wing: .0045, lid: ["#a290dc", nap] });
    s.curl([[.034 * d, .553, face(.034, .553), 0], [.06 * d, .561, face(.06, .561), .0026],
      [.092 * d, .555, face(.092, .555), 0]], "#1d1236", 4);
  }
  // The silver moon is inlaid along the curve of the forehead, midway between the brows and the crown.
  sweep(s, ["#dcdcec", 1], Array.from({ length: 13 }, (_, i) => {
    const t = i / 6 - 1, a = Math.PI * (1.25 + .6 * t);
    const width = i % 12 ? .0112 * Math.cos(t * Math.PI / 2) ** .8 : 0, r = .0335 - width;
    // The forehead slopes away here, so a shorter rise in height draws a round moon on the skin.
    const x = r * Math.cos(a), y = .585 + .77 * r * Math.sin(a);
    return [x, y, face(x, y) + .001, width, width * .4];
  }), [0, .64, .77], 8);

  // The monocle rests on the brow and the cheek in the plane of the eye, a wire's breadth from the fur.
  const tilted = (x: number, y: number) => new Vector3(x, y, 0)
    .applyAxisAngle(new Vector3(1, 0, 0), -.4).applyAxisAngle(new Vector3(0, 1, 0), -.42);
  const level = tilted(1, 0), upright = tilted(0, 1), axis = level.clone().cross(upright);
  // A paler gold than the shared brass, because the thin wire mostly reflects the dark side of the sky.
  const frame: Paint = ["#f7c878", 4];
  // Finer steps than a stock ring, so the wire stays a true circle in the close portrait.
  const hoop = (centre: XYZ, radius: number, wire: number, steps: number): void => {
    const band = new Surface();
    const rings = Array.from({ length: steps }, (_, i) => {
      const turn = i * 2 * Math.PI / steps;
      const out = level.clone().multiplyScalar(Math.cos(turn)).addScaledVector(upright, Math.sin(turn));
      return Array.from({ length: 8 }, (__, j) => {
        const a = j * Math.PI / 4;
        const p = new Vector3(...centre).addScaledVector(out, radius + wire * Math.cos(a)).addScaledVector(axis, -wire * Math.sin(a));
        return band.point(p.x, p.y, p.z);
      });
    });
    for (const [i, ring] of rings.entries()) band.join(ring, rings[(i + 1) % steps]!);
    s.skin(band, frame);
  };
  hoop(SELEN_LENS, .04, .0042, 36);
  // A second, smaller ring extends from its outer edge in the same plane, joined by one bar that swells at both joints.
  // It clears the slim cheek, so it also shows from behind.
  hoop([-.1385, .528, .0634], .019, .0035, 22);
  s.curl([[-.0974, .528, .0818, .0038], [-.1095, .528, .0764, .0027], [-.1216, .528, .071, .0038]], frame, 4);
}

type Curls = {
  size: number; tone: string; ends: [XYZ | undefined, XYZ]; side?: number;
  calm?: (p: Vector3) => number; first?: readonly XYZ[];
};

// Gather a smooth body into round, uneven curls that press against each other like a cloud.
// The curls live in space rather than on the grid, so they keep their shape wherever the rings fan out or crowd.
// Vertices close to a crease slide into it, and the normals come from the curls themselves instead of the coarse faces.
// Every curl is heavier below its middle, so it laps over the one beneath and the coat hangs in soft layers.
function quilt(s: Sculpt, paint: Paint, body: (along: number, angle: number) => Vector3, stops: readonly number[], count: number,
  { size, tone, ends: [head, foot], side = 1, calm = () => 0, first = [] }: Curls) {
  // The whole relief sits slightly lower than the body. Creases go deeper while the crests keep the outline.
  const step = 2 * Math.PI / count, crisp = 320, puff = .29, sink = .07, sag = .22;
  const base = stops.flatMap((along, row) => Array.from({ length: count }, (_, j) => {
    // Each row turns by half a column, which keeps the triangles even and hides the direction of the grid.
    const angle = (j + row / 2) * step, p = body(along, angle);
    const run = body(along + .04, angle).sub(body(along - .04, angle));
    const turn = body(along, angle + .04).sub(body(along, angle - .04));
    const next = Math.min((stops[row + 1] ?? Infinity) - along, along - (stops[row - 1] ?? -Infinity));
    const reach = .42 * Math.min(run.length() * next, turn.length() * step) / .08;
    // The uneven widths also break the symmetry of the body, so the choice of the next curl never ends in a tie.
    const width = size * (1 + .15 * Math.sin(37 * p.x + 23 * p.y + 1.3) + .1 * Math.sin(11 * p.x - 19 * p.y + 29 * p.z));
    return { p, out: turn.cross(run).normalize(), reach, width };
  }));

  const curls: { at: Vector3; radius: number; height: number }[] = [];
  const room = base.map(() => Infinity);
  const gather = (i: number): void => {
    const { p: at, width } = base[i]!;
    curls.push({ at, radius: .64 * width, height: puff * width });
    for (const [j, other] of base.entries()) room[j] = Math.min(room[j]!, other.p.distanceTo(at) / other.width);
  };
  for (const target of first) {
    const goal = new Vector3(...target);
    gather(base.reduce((best, { p }, i) => p.distanceTo(goal) < base[best]!.p.distanceTo(goal) ? i : best, 0));
  }
  // Always fill the barest spot next, until every vertex lies within one curl's width of a centre.
  const barest = (): number => room.reduce((best, value, i) => value > room[best]! ? i : best, 0);
  for (let i = barest(); room[i]! >= 1; i = barest()) gather(i);

  type Lobe = { bulge: number; slope: Vector3 };
  const relief = (p: Vector3) => {
    // A shallow floor fills the deep corners where three curls meet.
    let sum = Math.exp(-.003 * crisp), top: Lobe | undefined, second: Lobe | undefined;
    const slope = new Vector3();
    for (const { at, radius, height } of curls) {
      const q = p.distanceToSquared(at) / radius ** 2;
      if (q > 6) continue;
      const lobe: Lobe = {
        bulge: height * (1 - q ** 1.25 - sag * (p.y - at.y) / radius),
        slope: p.clone().sub(at).multiplyScalar(-2.5 * height * q ** .25 / radius ** 2),
      };
      lobe.slope.y -= sag * height / radius;
      const weight = Math.exp(crisp * lobe.bulge);
      sum += weight;
      slope.addScaledVector(lobe.slope, weight);
      if (!top || lobe.bulge > top.bulge) { second = top; top = lobe; }
      else if (!second || lobe.bulge > second.bulge) second = lobe;
    }
    return { rise: Math.log(sum) / crisp, slope: slope.divideScalar(sum), top, second };
  };

  const normals: Vector3[] = [];
  const coat = base.map(({ p, out, reach, width }): [number, number, number, number] => {
    const flat = (v: Vector3): Vector3 => v.addScaledVector(out, -v.dot(out));
    const seat = p.clone(), { top, second } = relief(p);
    if (top && second) {
      const part = flat(top.slope.clone().sub(second.slope)), gap = top.bulge - second.bulge, steep = part.length();
      if (gap < reach * steep) seat.addScaledVector(part, -gap / steep ** 2);
    }
    const { rise, slope } = relief(seat), soft = 1 - calm(p);
    seat.addScaledVector(out, soft * (rise - sink * width));
    // The lowest curls settle just above the ground instead of passing through it.
    seat.y = Math.max(.006, seat.y);
    normals.push(out.clone().addScaledVector(flat(slope), -soft).normalize());
    return [seat.x, seat.y, seat.z, .7 * soft * (1 - MathUtils.clamp(rise / (puff * width), 0, 1))];
  });

  // The closing point rises with the curls around it, so no dimple is left at the pole.
  const pole = new Vector3(...foot);
  for (const [j, [x, y, z]] of coat.slice(-count).entries()) {
    pole.addScaledVector(new Vector3(x, y, z).sub(base[base.length - count + j]!.p), 1 / count);
  }
  const points: [number, number, number, number?][] = [...(head ? [head] : []), ...coat, [pole.x, Math.max(.006, pole.y), pole.z]];
  const skip = head ? 1 : 0;
  let i = 0;
  const mesh = mould(s, paint, stops.length + skip + 1, count, () => points[i++]!, { side, ends: [!!head, true], tone });
  const normal = mesh.getAttribute("normal"), n = new Vector3();
  for (const [j, curl] of normals.entries()) {
    n.fromBufferAttribute(normal, j + skip);
    curl.x *= side;
    if (n.dot(curl) <= 0) continue;
    n.lerp(curl, .75).normalize();
    normal.setXYZ(j + skip, n.x, n.y, n.z);
  }
  return mesh;
}

function pomu(s: Sculpt): void {
  const wool: [string, number] = ["#fff3dc", 12], honey: [string, number] = ["#ffb066", 12.25];
  const hoof: [string, number] = ["#f0cda0", 12.375], crease = "#f2bd92";
  // The face sits proud of the coat. Its rows gather between the chin and the nose, where the profile turns.
  const face = [
    [.392, 0, 0, .14], [.398, .07, .058, .137], [.408, .101, .08, .1285], [.417, .119, .0905, .124],
    [.426, .131, .0985, .121], [.435, .1415, .104, .118], [.446, .15, .109, .114], [.46, .156, .1125, .1097],
    [.478, .158, .1145, .1055], [.497, .1568, .1138, .1027], [.52, .152, .112, .099],
    [.548, .142, .107, .094], [.58, .122, .096, .088], [.61, 0, 0, .08],
  ];
  visage(s, ["#ffe9d6", 12.125], face, 20, "#ffd0b2", (x, y, turn) => {
    const front = Math.cos(turn) > 0 ? 1 : 0, aside = Math.abs(x);
    // The short muzzle crests just below the painted smile. The lip then faces slightly upwards and stays in view
    // when the head bows. A soft slope carries the nose, and the chin tucks away behind the collar.
    // It falls away quickly to both sides, so a high camera sees the corners of the mouth lift instead of droop.
    const muzzle = .016 * Math.exp(-((aside / .037) ** 2.2) - ((y - .445) / (y > .445 ? .036 : .022)) ** 2);
    // Each cheek is a low, round swell that fades out before the lower rim of the eye.
    const cheek = .008 * Math.exp(-(((aside - .098) / .034) ** 2) - ((y - .46) / (y > .46 ? .02 : .028)) ** 2);
    const socket = .01 * Math.exp(-(((aside - .069) / .03) ** 2) - ((y - .513) / .024) ** 2);
    return [0, 0, front * (muzzle + cheek - socket), .5 * (1 - MathUtils.smoothstep(y, .4, .45))];
  }, .6);

  // One unbroken fleece runs from the edge of the face to the hem. Its rings start upright around the face,
  // fan out from under the chin over the crown and nape, and lie level by the time they reach the belly.
  // Each knot is [back y, z, chest y, z, side x, y, z], measured under the curls. The first ring is buried in the face.
  // The forelock rolls forward over the brow in one deep curve that runs on into the crown, so the profile has no corner.
  // The wool stays thin beside the cheeks and flush under the chin. An even roll all the way round would read as a hood.
  // The outline is a cocoon: a round dome, shoulders that spread without a neck, and the most weight at the haunches.
  // Beside the cheeks the wool stays behind the outer corner of the eye, which keeps the eye open in profile.
  const flow = [
    [.575, .165, .42, .16, .116, .49, .163], [.583, .2, .408, .205, .129, .49, .183],
    [.608, .219, .392, .216, .147, .488, .179], [.64, .2, .37, .217, .166, .484, .159],
    [.664, .15, .345, .212, .176, .478, .13], [.674, .07, .32, .21, .179, .468, .085],
    [.662, -.02, .295, .21, .181, .45, .045], [.618, -.105, .268, .209, .187, .415, .012],
    [.535, -.16, .24, .209, .197, .36, -.01], [.43, -.188, .21, .208, .209, .29, -.02],
    [.31, -.21, .178, .204, .217, .21, -.025], [.185, -.218, .135, .192, .215, .135, -.027],
    [.085, -.195, .075, .165, .192, .068, -.025], [.034, -.14, .034, .12, .142, .032, -.02],
  ] as const;
  const spine = (points: Vector3[]) => new CatmullRomCurve3(points, false, "catmullrom");
  const back = spine(flow.map(([y, z]) => new Vector3(0, y, z)));
  const chest = spine(flow.map(([, , y, z]) => new Vector3(0, y, z)));
  const flank = spine(flow.map(([, , , , x, y, z]) => new Vector3(x, y, z)));
  // Angle zero follows the brow, crown and back. Half a turn follows the chin and belly.
  // Columns crowd towards the back and the forelock. The breast lies behind the sleeves and the seed and needs fewer.
  const hull = (course: number, angle: number): Vector3 => {
    const turn = angle - .2 * Math.sin(angle), up = Math.cos(turn), across = Math.sin(turn);
    const t = MathUtils.clamp(course / (flow.length - 1), 0, 1);
    const rear = back.getPoint(t), front = chest.getPoint(t), beside = flank.getPoint(t);
    // Fill the diagonals of the crown so the dome stays broad above the horns.
    // The front corners fill out as well, so each sleeve lies half sunk in the body instead of hanging in front of it.
    const crown = .12 * MathUtils.smoothstep(course, 2.5, 4.5) * (1 - MathUtils.smoothstep(course, 7.5, 10));
    const shoulder = .1 * MathUtils.smoothstep(course, 5, 7) * (1 - MathUtils.smoothstep(course, 10.5, 12.5));
    const full = 1 + (up > 0 ? crown : shoulder) * (2 * up * across) ** 2;
    const p = rear.clone().add(front).multiplyScalar(.5).lerp(beside, across * across);
    p.addScaledVector(rear.sub(front), .5 * up * full);
    p.x = beside.x * across * full;
    // Two soft thighs push the hem forward over the feet until only the toes show.
    p.z += .03 * MathUtils.smoothstep(p.z, .02, .1)
      * Math.exp(-(((Math.abs(p.x) - .088) / .05) ** 2) - ((p.y - .08) / .055) ** 2);
    return p;
  };
  // The path [x, y] of the constellation that turn-rig stitches across the back.
  const trail = [[-.129, .42], [-.033, .484], [.054, .468], [.104, .521]];
  const calm = ({ x, y, z }: Vector3): number => {
    // Curls flatten slightly under the stitched constellation, and more behind the seed and beside the eyes.
    const [height = 0] = between(trail, x);
    if (z < 0) return .2 * Math.exp(-(((y - height) / .03) ** 2)) * (1 - MathUtils.smoothstep(Math.abs(x), .13, .175));
    const breast = Math.exp(-((x / .075) ** 2) - ((y - .29) / .075) ** 2);
    const temple = MathUtils.smoothstep(z, .13, .17) * Math.exp(-(((Math.abs(x) - .14) / .03) ** 2) - ((y - .5) / .055) ** 2);
    // The underside of the forelock keeps a scalloped edge that still clears the lids from a high camera.
    const brow = MathUtils.smoothstep(z, .14, .18) * MathUtils.smoothstep(y, .52, .55) * (1 - MathUtils.smoothstep(y, .585, .615));
    return Math.max(.4 * breast, .6 * temple, .35 * brow);
  };
  // Rings per knot follow the length of the back, where the fan opens widest.
  const stops = [0];
  for (const [knot, rings] of [1, 2, 2, 3, 4, 4, 4, 4, 5, 5, 5, 4, 3].entries()) {
    for (let i = 1; i <= rings; i++) stops.push(knot + i / rings);
  }
  // Four curls of the forelock are placed by hand. The one left of the middle hangs lowest, still clear of the lids.
  // About five vertices cross each curl, enough for a round crest between two soft creases.
  const fleece = quilt(s, wool, hull, stops, 54, {
    size: .086, tone: crease, ends: [undefined, [0, .02, -.016]], calm,
    first: [[-.028, .594, .216], [.056, .602, .212], [-.108, .566, .19], [.125, .555, .184]],
  });

  // Small gold stars and their threads are laid on the finished faces of the fleece, so they follow every curl.
  // They come before the seed and bow together with the wool beneath them.
  const shell = fleece.getAttribute("position"), faces = fleece.index!, ray = new Ray();
  const lay = (x: number, y: number, z: number, from: Vector3) => {
    const a = new Vector3(), b = new Vector3(), c = new Vector3(), hit = new Vector3();
    const at = new Vector3(x, y, z), out = from.clone();
    ray.set(at.clone().add(from), from.clone().negate());
    let nearest = Infinity;
    for (let i = 0; i < faces.count; i += 3) {
      a.fromBufferAttribute(shell, faces.getX(i));
      b.fromBufferAttribute(shell, faces.getX(i + 1));
      c.fromBufferAttribute(shell, faces.getX(i + 2));
      if (!ray.intersectTriangle(a, b, c, true, hit)) continue;
      const far = hit.distanceTo(ray.origin);
      if (far >= nearest) continue;
      nearest = far;
      at.copy(hit);
      out.copy(b.sub(a).cross(c.sub(a))).normalize();
    }
    return { at: at.addScaledVector(out, .0015), out };
  };
  const ahead = new Vector3(0, 0, 1), behind = new Vector3(0, 0, -1);
  const hip = new Vector3(.6, 0, .8), above = new Vector3(.6, .75, .28).normalize();
  // Two figures on the forelock, one on the belly, single stars at the hip and the crown, and a loose scatter behind.
  // The stitched constellation in turn-rig carries the rest of the back.
  for (const [x, y, z, size, from] of [
    [-.1, .628, .2, .013, ahead], [-.04, .626, .2, .006, ahead], [.098, .622, .2, .013, ahead], [.022, .59, .2, .006, ahead],
    [-.007, .145, .2, .013, ahead], [.035, .168, .2, .006, ahead], [.17, .16, .12, .013, hip], [.12, .63, .04, .013, above],
    [.038, .585, -.13, .014, behind], [.122, .3, -.18, .014, behind], [-.116, .345, -.17, .011, behind],
    [-.103, .292, -.18, .012, behind], [-.1, .19, -.19, .013, behind],
  ] as const) {
    const { at, out } = lay(x, y, z, from);
    // The large stars have five points. The small ones are only knots in a thread.
    spark(s, at, out, size, brass, size > .01 ? 5 : 4);
  }
  for (const { path, count, from } of [
    { path: [[-.1, .628], [-.068, .622], [-.04, .626]], count: 7, from: ahead },
    { path: [[.098, .622], [.052, .604], [.022, .59]], count: 7, from: ahead },
    { path: [[-.007, .145], [-.037, .195]], count: 5, from: ahead },
    { path: [[-.007, .145], [.035, .168]], count: 5, from: ahead },
    { path: [[-.116, .345], [-.103, .292]], count: 5, from: behind },
    { path: [[-.1, .19], [-.145, .235]], count: 5, from: behind },
  ]) {
    const { out } = lay(path[0]![0]!, path[0]![1]!, 0, from);
    sweep(s, brass, Array.from({ length: count }, (_, i) => {
      const u = i / (count - 1) * (path.length - 1), leg = Math.min(Math.floor(u), path.length - 2);
      const a = path[leg]!, b = path[leg + 1]!, width = i && i < count - 1 ? .0017 : 0;
      const { at, out: lift } = lay(MathUtils.lerp(a[0]!, b[0]!, u - leg), MathUtils.lerp(a[1]!, b[1]!, u - leg), 0, from);
      // A little slack carries the thread over the crest between two samples.
      at.addScaledVector(lift, .001);
      return [at.x, at.y, at.z, width, width];
    }), [out.x, out.y, out.z], 3);
  }

  // The tail is a smaller cloud of the same wool. Its rings run backwards out of the rump: a wide, buried root,
  // a slight waist, then a round ball. The poles of the ball therefore never break its outline from behind.
  // Each knot is [radius, height, z].
  const plug = spine(([
    [.068, .128, -.14], [.07, .124, -.185], [.063, .115, -.217], [.0625, .108, -.245],
    [.0585, .104, -.271], [.045, .101, -.293], [.022, .1, -.305],
  ] as const).map(([radius, y, z]) => new Vector3(radius, y, z)));
  quilt(s, wool, (along, a) => {
    const { x: girth, y, z } = plug.getPoint(MathUtils.clamp(along / 6, 0, 1));
    return new Vector3(girth * Math.sin(a), y + .95 * girth * Math.cos(a), z);
  }, [0, .6, 1.2, 1.8, 2.4, 3, 3.6, 4.2, 4.8, 5.4, 6], 26, { size: .06, tone: crease, ends: [undefined, [0, .1, -.309]] });

  // Short, plump sleeves of the same curls: a buried shoulder, a heavy elbow and a cuff that swallows the wrist.
  // The shoulder starts deep in the body and swells slowly, so it surfaces as one more curl instead of a cap.
  const arm = [
    [.118, .404, .072, 0], [.132, .386, .094, .028], [.147, .361, .117, .041], [.156, .331, .137, .049],
    [.157, .301, .154, .052], [.15, .277, .172, .051], [.135, .261, .191, .048], [.116, .253, .209, .044],
    [.097, .25, .224, .038], [.081, .249, .235, .027], [.07, .249, .24, 0],
  ] as const;
  const bone = spine(arm.map(([x, y, z]) => new Vector3(x, y, z)));
  const girths = arm.map(([, , , girth], i) => [i, girth]);
  const sleeve = (along: number, a: number): Vector3 => {
    const t = along / (arm.length - 1), run = bone.getTangent(t), out = new Vector3(.5, .3, .81);
    out.addScaledVector(run, -out.dot(run)).normalize();
    const [girth = 0] = between(girths, along);
    return bone.getPoint(t).addScaledVector(out, girth * Math.cos(a))
      .addScaledVector(run.cross(out), girth * Math.sin(a));
  };

  for (const d of sides) {
    // A calm, nearly straight lid clears most of a dark chestnut iris, and the rounder lower edge keeps the look gentle.
    // The outer corner sits further back on the face, so a high camera lifts it on screen by about .006.
    // The cant cancels that lift: a lower corner looks weary, a higher one looks stern.
    gaze(s, d, { at: [.069, .506, .205], half: .0305, top: .0195, bottom: .0185, ball: .027, cant: -.0058 },
      { violet: false, lash: "#35171d", weight: .0036, wing: .0058, lid: ["#ffe2cf", 12.125], drowsy: true });
    // A stout horn grows out of the temple just above the ear, rolls down and out, then rises to one slim point.
    // It is taller than it is wide, a waxing moon with its weight at the bottom.
    // Its plane turns 35 degrees outwards and leans back, so front, quarter and side views all find the crescent.
    const outer: XYZ = [.819, 0, -.574], rise: XYZ = [-.139, .97, -.198];
    // Shallow growth folds cross its thick half and fade out towards both points.
    sweep(s, honey, Array.from({ length: 17 }, (_, i) => {
      const t = i / 16, a = MathUtils.degToRad(195 + 260 * t);
      const width = i % 16 ? .03 * Math.sin(Math.PI * t ** .6) ** .75 : 0;
      const u = .046 * Math.cos(a), v = .056 * Math.sin(a);
      return [.191 + outer[0] * u + rise[0] * v, .558 + rise[1] * v, .113 + outer[2] * u + rise[2] * v, width, .95 * width];
    }), [.5565, .242, .7947], 12, { side: d }, row => 1 + .028 * Math.cos(row * Math.PI / 2) * Math.sin(Math.PI * row / 16));
    // A plump leaf of an ear lies out from under the horn, with a shallow hollow and a blunt tip.
    // It wears the finish of the face, because the finish of the hooves turns mauve in shadow.
    sweep(s, ["#fff0e2", 12.125], [
      [.136, .487, .126, 0, 0], [.15, .4855, .1365, .0135, .012], [.17, .481, .143, .0225, .0165],
      [.193, .474, .143, .0275, .017], [.216, .4635, .1362, .027, .0155], [.236, .452, .1262, .021, .0125],
      [.249, .4438, .118, .0115, .008], [.2555, .439, .1135, 0, 0],
    ], [0, .25, .97], 12, { side: d, tone: "#ff9f8c" },
    (_, a) => 1 - .5 * MathUtils.smoothstep(Math.cos(a), .4, .9), (_, a) => MathUtils.smoothstep(Math.cos(a), .2, .9) * .8);

    s.limb([.082 * d, .129, .016], d, () => {
      // Only the cloven toes peep out from under the haunches. The hidden shin closes in a plain cone.
      s.loft([
        [0, 0, 0, .158, .091], [0, .024, .032, .16, .091], [.008, .0295, .039, .159, .091],
        [.022, .03, .039, .154, .091], [.04, .025, .032, .139, .09], [.13, 0, 0, .05, .08],
      ], hoof, 16, (p, row, _, v) => {
        // A narrow cleft between two full toes.
        if (row > 0 && row < 4) p.z += v > .99 ? -.012 : v > .9 ? .002 : 0;
      }, d);
    });
    quilt(s, wool, sleeve, [.5, 1.1, 1.8, 2.5, 3.2, 3.9, 4.6, 5.3, 6, 6.7, 7.4, 8.1, 8.8, 9.4], 18, {
      size: .068, tone: crease, side: d, ends: [[.118, .404, .072], [.07, .249, .24]],
    });
    // Small hooves grow out of the cuffs and hold the seed from both sides, so its pointed root shows between them.
    // They stay below the bend of a bowing head. A cleft runs along the front of each to its tip.
    sweep(s, hoof, [
      [.1, .25, .222, 0, 0], [.086, .249, .236, .022, .021], [.066, .247, .25, .0255, .025],
      [.046, .246, .257, .0245, .024], [.03, .246, .258, .0165, .0165], [.022, .246, .257, 0, 0],
    ], [0, 1, 0], 12, { side: d }, (row, a) => row > 2 && Math.sin(a) < -.99 ? .82 : 1);
  }

  s.tool(() => s.limb([0, .23, .238], 1, () => {
    // Five small leaves unfold from one point between the hooves. They are broad and overlapping low down,
    // so no gap opens between them like the tines of a fork, and each draws in through a hollow curve to a fine tip.
    // No groove runs down the front, because a facet there reads as cut crystal.
    // Every tip stays below the smile, even when the head bows.
    const leaflet = [[0, 0], [.08, .4], [.2, .78], [.35, 1], [.52, .95], [.7, .64], [.87, .25], [1, 0]] as const;
    const amber: Paint = ["#ffc348", 18], pale: Paint = ["#ffeaa6", 28.4375];
    // [side, reach, height, half-width, bow, depth, finish], from the tall leaf at the back to the low pair in front.
    // The pale pair glows between the amber ones. Left and right are slightly uneven, as if they had grown.
    for (const [i, reach, height, girth, swing, depth, paint] of [
      [0, .014, .156, .027, .01, .249, amber],
      [-1, .031, .126, .0215, .012, .256, pale], [1, .036, .118, .0225, .012, .257, pale],
      [-1, .055, .084, .0185, .011, .263, amber], [1, .06, .092, .0195, .011, .264, amber],
    ] as const) {
      sweep(s, paint, leaflet.map(([t, full]) => {
        const bow = Math.sin(Math.PI * t), width = girth * full;
        // The side leaves swing wide and then straighten. The tall one leans away before its tip turns back.
        const x = i ? i * (reach * t + swing * bow) : reach * t * t - swing * bow;
        return [x, .222 + height * (i ? t ** 1.1 : t), depth + .012 * t + .005 * bow, width, .46 * width];
      }), [0, 0, 1], 8);
    }
  }, "lean"));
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
