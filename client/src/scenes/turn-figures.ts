import { CatmullRomCurve3, Color, MathUtils, Vector3 } from "three";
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

export const SELEN_LENS: [number, number, number] = [-.071, .529, .106];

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
const leafy: Taper = [[0, 0], [.14, .8], [.45, 1], [.78, .58], [1, 0]];
const sleek: Taper = [[0, 0], [.1, 1], [.42, .84], [.76, .44], [1, 0]];

// One flattened lock of fur. The root is buried and the tip lifts off the coat.
// A sleek lock is fullest at the root, so neighbours merge there and part only at their points.
// An optional second tone stains the root with the colour of the coat it grows from.
function lock(s: Sculpt, paint: Paint, root: XYZ, tip: XYZ, outward: XYZ, width: number, depth: number, side = 1,
  shape: Taper = leafy, tone?: string): void {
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
        // The violet eye shades its outer corner, which turns towards the camera in profile.
        const shaded = look.violet ? .06 * MathUtils.smoothstep(x / half, .5, .8) : 0;
        const held = row < end ? Math.min(reach, .83 + shaded)
          : MathUtils.lerp(Math.min(reach, .99), .99, MathUtils.smoothstep(Math.abs(x) / half, .45, .85));
        across = Math.sign(x) * Math.sqrt(Math.max(0, held * held - rise * rise));
      }
      // Carry the lit lower band of the violet iris up both sides of the pupil, so the ring survives foreshortening.
      // The pupil stays in place. The closing line moves by less than the thickness of the lash.
      const wrap = kind === 22 ? .12 * MathUtils.smoothstep(Math.abs(across), .3, .75) * MathUtils.smoothstep(rise, -.45, -.05) : 0;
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
  // The last ring is a skirt that seats the lens under the skin.
  lens(23, [0, .45, .8, 1, .97], 3, (u, v, row) =>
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
  s.curl([rim(-.85, .005, 0, .003), rim(.05, .0085 + .0004 * droop, -.001 + .002 * droop, .0075 - .001 * droop),
    rim(1, .006, -.002, .002 + .001 * droop)], look.lid, 6);
}

function selen(s: Sculpt): void {
  const velvet: [string, number] = ["#3e296e", 10.125], indigo: [string, number] = ["#442679", 10.25];
  const cosmos: [string, number] = ["#251048", 10];
  const plum = "#251839", ruff = "#cfbff0", shade = "#c0ade8", nape = "#5b4296";
  // Narrow shoulders and a long waist leave the weight to the head and the tail.
  const trunk = [
    [.122, 0, 0, -.004], [.134, .042, .04, -.006], [.158, .066, .058, -.008], [.186, .074, .064, -.008],
    [.216, .07, .061, -.004], [.25, .063, .056, .002], [.288, .066, .06, .006], [.322, .069, .06, .007],
    [.348, .06, .052, .007], [.37, .045, .044, .008], [.398, .041, .043, .01], [.43, .044, .046, .014], [.45, 0, 0, .02],
  ] as const;
  mould(s, velvet, trunk.length, 18, (row, a) => {
    const [y, width, depth, forward] = trunk[row]!;
    const x = width * Math.sin(a), belly = Math.exp(-((x / .046) ** 2) - ((y - .21) / .07) ** 2);
    return [x, y, forward + depth * Math.cos(a), Math.cos(a) > 0 ? .85 * belly : 0];
  }, { tone: "#9d86d6" });

  // One soft bib wraps the slender neck, spreads to the shoulders and falls to a point above the belly.
  // Its top closes inside the jaw and its back half is buried in the trunk. The pale tone darkens
  // towards the sides of the neck, so in profile the fur grows out of the coat without an outline.
  const bib = [
    [.244, 0, 0, .052], [.262, .016, .011, .058], [.29, .035, .016, .058], [.318, .05, .025, .05],
    [.346, .056, .034, .037], [.37, .054, .039, .03], [.392, .048, .04, .03], [.408, .04, .04, .034], [.42, 0, 0, .04],
  ] as const;
  mould(s, shade, bib.length, 14, (row, a) => {
    const [y, width, depth, forward] = bib[row]!, v = Math.cos(a);
    return [width * Math.sin(a), y, forward + depth * v, .85 * (1 - MathUtils.smoothstep(v, .05, .5))];
  }, { tone: nape });
  // Long strands follow the bib and break its edge. The upper ones start under the jaw.
  // Each root takes the tone beneath it, and the strands part only near the tips.
  lock(s, shade, [0, .318, .068], [-.002, .232, .064], [0, .1, 1], .016, .007, 1, sleek);
  for (const d of sides) {
    lock(s, shade, [.012, .352, .067], [.021, .267, .067], [.2, .1, .97], .016, .007, d, sleek);
    lock(s, shade, [.03, .358, .055], [.045, .287, .055], [.5, .1, .86], .016, .007, d, sleek);
    lock(s, shade, [.037, .403, .03], [.06, .343, .035], [.85, .1, .52], .017, .006, d, sleek, nape);
    lock(s, ruff, [.03, .404, .047], [.056, .327, .046], [.6, .15, .78], .017, .007, d, sleek, shade);
    lock(s, ruff, [.015, .405, .06], [.03, .314, .073], [.28, .15, .95], .017, .007, d, sleek, shade);
  }
  lock(s, ruff, [0, .39, .064], [.003, .291, .078], [0, .15, .99], .016, .007, 1, sleek, shade);

  s.limb([0, .18, -.053], 1, () => {
    // The brush swings out past the hip, fills at the bend and draws out in one long turned point.
    sweep(s, cosmos, [
      [0, .19, .006, 0, 0], [0, .186, -.028, .03, .034], [.008, .172, -.062, .034, .036],
      [.018, .151, -.096, .034, .037], [.03, .128, -.13, .042, .045], [.046, .11, -.166, .055, .057],
      [.064, .1, -.203, .068, .072], [.083, .099, -.24, .081, .083], [.101, .109, -.274, .093, .092],
      [.116, .13, -.302, .102, .098], [.127, .16, -.32, .107, .1], [.133, .195, -.328, .107, .098],
      [.134, .231, -.326, .102, .093], [.131, .268, -.316, .091, .083], [.126, .304, -.3, .075, .069],
      [.12, .339, -.283, .057, .054], [.116, .372, -.27, .04, .038], [.117, .402, -.267, .025, .024],
      [.124, .428, -.277, .012, .012], [.137, .447, -.297, 0, 0],
    ], [0, 1, 1], 24, { tone: "#8a63d8", relax: .04 },
    // Three broad, shallow folds turn slowly along the brush. Nothing interrupts its outline.
    (row, a) => (1 + .03 * Math.sin(3 * a - row * .3) * Math.sin(Math.PI * row / 19)) * (1 - .16 * Math.max(0, Math.cos(a))),
    row => .75 * MathUtils.smoothstep(row, 12.5, 18.5));
  }, "wag");
  for (const d of sides) {
    s.limb([.044 * d, .19, .004], d, () => {
      s.loft([
        [0, 0, 0, .018, .056], [0, .024, .037, .018, .056], [.007, .029, .0425, .016, .056],
        [.02, .0275, .038, .012, .056], [.034, .0215, .028, .003, .055], [.052, .016, .019, -.006, .053],
        [.078, .0155, .0175, -.01, .051], [.106, .0185, .021, -.007, .049], [.138, .025, .029, -.001, .046],
        [.17, .032, .037, .002, .042], [.2, .033, .037, 0, .038], [.22, 0, 0, -.002, .034],
      ], velvet, 12, (p, row, u, v) => {
        // Two creases divide the front of the paw into three toes.
        if (row > 0 && row < 4 && v > .8 && Math.abs(u) > .4) p.z -= .007;
      }, d);
    });

    s.limb([.072 * d, .329, .01], -.54 * d, () => {
      s.loft([
        [.128, 0, 0, .058, .108], [.137, .014, .017, .058, .11], [.155, .0205, .024, .054, .112],
        [.176, .019, .022, .044, .111], [.196, .0145, .017, .034, .109], [.228, .0165, .018, .018, .106],
        [.262, .018, .019, .004, .101], [.298, .0195, .022, -.002, .093], [.328, .023, .026, .002, .081],
        [.35, .0215, .023, .006, .068], [.364, 0, 0, .008, .055],
      ], velvet, 10, undefined, d);
      if (d < 0) {
        // Square the notebook without losing its worn, rounded corners.
        s.loft([
          [.0755, 0, 0], [.076, .035, .008], [.081, .039, .0105],
          [.154, .039, .0105], [.16, .035, .008], [.1605, 0, 0],
        ], ["#412d57", 1], 8, (p, _, u, v) => {
          const x = Math.abs(u) > .1 && Math.abs(v) > .1 ? p.x * 1.4 : p.x;
          const z = Math.abs(u) > .1 && Math.abs(v) > .1 ? p.z * 1.4 : p.z;
          p.set(x - .123 + .13 * (p.y - .1), p.y - .13 * x, z + .078 + .112 * x);
        });
        s.star([-.123, .116, .093], .019, true);
        for (let i = -1; i <= 1; i++) {
          const x = -.111 + .0115 * i;
          s.curl([[x, .168, .066, .0085], [x, .16 - .002 * i, .092, .008], [x - .001, .141 + .003 * i * i, .093, 0]], plum, 5);
        }
      } else {
        s.curl([[.1, .175, .052, .008], [.094, .164, .068, .008], [.098, .148, .073, 0]], plum, 6);
        for (let i = -1; i <= 1; i++) {
          s.loft([[.122, 0, 0], [.128, .006, .009], [.146, .008, .01], [.166, 0, 0]], plum, 6, p => {
            p.x += .111 + i * .0115;
            p.z += .062 - .004 * i * i;
            p.y += .004 * i * i;
          });
        }
      }
    });
    // Tall ears: a thin rolled rim stands forward of the bowl, and the back stays rounded.
    s.limb([d * .09, .542, -.014], -d, () => {
      const ear = [
        [.5, 0, .09, 0, 0, 0], [.522, .05, .094, .004, .034, .02], [.552, .063, .1, .004, .034, .028],
        [.59, .062, .111, .001, .028, .026], [.63, .053, .124, -.003, .022, .021], [.672, .04, .1365, -.006, .017, .015],
        [.712, .026, .148, -.01, .012, .009], [.745, .012, .157, -.013, .007, .004], [.766, 0, .163, -.018, 0, 0],
      ] as const;
      mould(s, ["#372665", 10.375], ear.length, 18, (row, a) => {
        const [y, width, x, bowl, back, lip] = ear[row]!, u = Math.sin(a), v = Math.cos(a);
        const wall = v > 0 ? .3 * back * v * Math.abs(u) : back * v;
        return [x + width * u, y, bowl + lip * u * u + wall - (width ? .005 * u : 0),
          MathUtils.smoothstep(v, .1, .5) * (.85 - 1.5 * Math.max(0, y - .56))];
      }, { side: d, tone: "#a985cf" });
      lock(s, "#b9a3e4", [.066, .566, .026], [.094, .648, .012], [-.1, 0, .99], .013, .007, d);
      lock(s, "#a88fd8", [.088, .562, .02], [.112, .626, .008], [0, 0, 1], .013, .006, d);
    }, "lean");
  }

  // [height, half-width, half-depth, forward, muzzle length, muzzle half-width]
  const skull = [
    [.404, 0, 0, .075, 0, .03], [.409, .036, .046, .07, .006, .03], [.419, .068, .07, .055, .024, .034],
    [.432, .094, .088, .042, .048, .038], [.446, .114, .1, .032, .066, .04], [.46, .127, .108, .025, .074, .038],
    [.474, .134, .112, .02, .074, .032], [.488, .135, .113, .016, .058, .027], [.503, .131, .111, .013, .036, .024],
    [.52, .126, .107, .011, .018, .022], [.538, .121, .104, .009, .008, .022], [.556, .114, .1, .007, .002, .022],
    [.574, .103, .093, .005, 0, .022], [.591, .084, .08, .003, 0, .022], [.605, .056, .056, .001, 0, .022], [.613, 0, 0, 0, 0, .022],
  ];
  const snout = (x: number, y: number): number => {
    const [, , , length = 0, reach = .03] = between(skull, y), aside = Math.abs(x) - .066;
    return length * Math.exp(-(Math.abs(x / reach) ** 2.4))
      - .012 * Math.exp(-((aside / .034) ** 2) - ((y - .52) / .022) ** 2)
      + .004 * Math.exp(-((aside / .036) ** 2) - ((y - .55) / .011) ** 2);
  };
  // Forehead, stop, bridge and jaw are one skin, tapering from broad cheeks to a small chin.
  visage(s, indigo, skull, 36, "#7252b0", (x, y, turn) => {
    const cheek = .014 * Math.exp(-(((Math.abs(turn) - 1.22) / .2) ** 2) - ((y - .47) / .02) ** 2);
    const mask = Math.exp(-(((Math.abs(x) - .066) / .05) ** 2) - ((y - .524) / .026) ** 2);
    const front = Math.cos(turn) > 0;
    return [Math.sign(x) * cheek, -.3 * cheek, front ? snout(x, y) : 0, front ? .55 * mask : 0];
  });
  s.loft([
    [.461, 0, 0, .204], [.465, .008, .009, .205], [.473, .016, .013, .203],
    [.48, .0185, .012, .2], [.485, .012, .008, .196], [.487, 0, 0, .193],
  ], black, 12, (p, _, u, v) => {
    if (v > 0) p.z -= .0025 * Math.exp(-((Math.abs(u) - .6) ** 2) * 40);
  });

  const brow = (x: number, y: number): number => facePlane(skull, x, y) + snout(x, y);
  for (const d of sides) {
    // Three swept points on each cheek, shorter towards the jaw. The long roots stay under the skin and
    // the tips trail backwards, so they rise gradually from the cheek and follow the jaw in profile.
    lock(s, indigo, [.1, .492, .084], [.169, .477, .032], [.55, .1, .83], .018, .012, d);
    lock(s, indigo, [.096, .47, .09], [.161, .449, .038], [.55, 0, .84], .017, .012, d);
    lock(s, indigo, [.08, .448, .092], [.131, .425, .05], [.5, -.1, .86], .015, .01, d);
    gaze(s, d, { at: [.066, .52, .102], half: .04, top: .0175, bottom: .0155, ball: .0225, cant: .003 },
      { violet: true, lash: "#180e2b", weight: .0042, wing: .005, lid: "#7f62bd" });
    s.curl([[.04 * d, .557, brow(.04, .557), 0], [.07 * d, .5655, brow(.07, .5655), .0036],
      [.102 * d, .554, brow(.102, .554), 0]], "#1d1236", 4);
  }
  // The silver moon is inlaid along the curve of the forehead.
  sweep(s, ["#dcdcec", 1], Array.from({ length: 10 }, (_, i) => {
    const t = 2 * i / 9 - 1, a = Math.PI * (1.25 + .6 * t);
    const width = i % 9 ? .0098 * Math.cos(t * Math.PI / 2) ** .8 : 0, r = .0318 - width;
    const x = r * Math.cos(a), y = .568 + r * Math.sin(a);
    return [x, y, brow(x, y) + .001, width, width * .46];
  }), [0, .35, .94], 6);

  // The monocle leans back and out with the eye socket. It rests on the brow and cheek, clear of the eyebrow.
  s.ring(SELEN_LENS, .055, .0035, brass, [-.36, -.5, 0]);
  // A smaller orbit hangs from its outer edge in the same plane.
  s.ring([-.1412, .53, .0676], .018, .0028, brass, [-.36, -.5, 0]);
  s.star([-.1412, .53, .0676], .014, true);
  s.curl([[-.1184, .529, .0801, .003], [-.1268, .53, .0755, .003]], brass, 4);
  // The temple arm hugs the side of the head and disappears into the fur under the ear.
  s.curl([[-.119, .531, .0795, .0032], [-.1235, .5345, .062, .003],
    [-.126, .538, .038, .0028], [-.114, .541, .006, .0026]], brass, 4);
  // A small pad reaches from the inner rim to the bridge of the nose.
  s.curl([[-.0288, .5114, .1366, .0024], [-.0252, .5045, .1355, .0046], [-.022, .497, .134, 0]], brass, 4);
}

function pomu(s: Sculpt): void {
  const wool: [string, number] = ["#ffedd2", 12], honey: [string, number] = ["#ffb328", 12.25];
  const hoof: [string, number] = ["#cda27a", 12.375], crease = "#ffcab0";
  // The face sits proud of the coat. Its rows gather between the chin and the nose, where the profile turns.
  const face = [
    [.392, 0, 0, .14], [.398, .07, .058, .137], [.408, .101, .08, .1285], [.417, .119, .0905, .124],
    [.426, .131, .0985, .121], [.435, .1415, .104, .118], [.446, .15, .109, .114], [.46, .156, .1125, .1097],
    [.478, .158, .1145, .1055], [.497, .1568, .1138, .1027], [.52, .152, .112, .099],
    [.548, .142, .107, .094], [.58, .122, .096, .088], [.61, 0, 0, .08],
  ];
  visage(s, ["#ffe6d0", 12.125], face, 24, "#ffb9a8", (x, y, turn) => {
    const front = Math.cos(turn) > 0 ? 1 : 0, aside = Math.abs(x);
    // The muzzle crests just below the painted smile. The lip then faces slightly upwards and stays in view
    // when the head bows. A long slope carries the nose, and the chin tucks away quickly underneath.
    const muzzle = .021 * Math.exp(-((aside / .044) ** 2.4) - ((y - .435) / (y > .435 ? .036 : .017)) ** 2);
    // Each cheek is a low, round swell that fades out before the lower rim of the eye.
    const cheek = .013 * Math.exp(-(((aside - .094) / .034) ** 2) - ((y - .449) / (y > .449 ? .021 : .024)) ** 2);
    const socket = .01 * Math.exp(-(((aside - .066) / .03) ** 2) - ((y - .514) / .024) ** 2);
    return [0, 0, front * (muzzle + cheek - socket), .8 * (1 - MathUtils.smoothstep(y, .405, .475))];
  }, .6);

  // One unbroken fleece runs from the edge of the face to the hem. Its rings start upright around the face,
  // fan out from under the chin over the crown and nape, and lie level by the time they reach the belly.
  // Each knot is one course of curls: [back y, z, chest y, z, side x, y, z], measured in the creases.
  const flow = [
    [.628, .185, .357, .16, .168, .484, .17], [.656, .1, .352, .128, .18, .478, .098],
    [.664, -.01, .339, .126, .183, .458, .045], [.62, -.116, .318, .128, .177, .412, .002],
    [.52, -.176, .285, .138, .178, .345, -.018], [.4, -.184, .235, .147, .192, .265, -.028],
    [.28, -.202, .17, .157, .204, .185, -.032], [.16, -.21, .1, .156, .203, .105, -.028],
    [.034, -.145, .034, .098, .135, .034, -.02],
  ] as const;
  const spine = (points: Vector3[]) => new CatmullRomCurve3(points, false, "catmullrom");
  const back = spine(flow.map(([y, z]) => new Vector3(0, y, z)));
  const chest = spine(flow.map(([, , y, z]) => new Vector3(0, y, z)));
  const flank = spine(flow.map(([, , , , x, y, z]) => new Vector3(x, y, z)));
  // Angle zero follows the brow, crown and back. Half a turn follows the chin and belly.
  const hull = (course: number, angle: number): Vector3 => {
    const t = MathUtils.clamp(course / (flow.length - 1), 0, 1), up = Math.cos(angle), across = Math.sin(angle);
    const rear = back.getPoint(t), front = chest.getPoint(t), beside = flank.getPoint(t);
    // Fill the diagonals of the crown so the dome stays broad above the horns.
    const full = 1 + .12 * MathUtils.smoothstep(course, .4, 1.2) * (1 - MathUtils.smoothstep(course, 3.5, 6))
      * (2 * Math.max(0, up) * across) ** 2;
    const p = rear.clone().add(front).multiplyScalar(.5).lerp(beside, across * across);
    p.addScaledVector(rear.sub(front), .5 * up * full);
    p.x = beside.x * across * full;
    return p;
  };
  // The path [x, y] of the constellation that turn-rig stitches across the back.
  const trail = [[-.129, .42], [-.033, .484], [.054, .468], [.104, .521]];
  // The first course rolls around the face: a deep fringe above, shallower curls below.
  const roll = [-.35, .5, 1.2, 2, 2.8];
  // Then come the seam behind the fringe, seven staggered courses of four rings, the hem and a closing point.
  const offsets = [-.3, 0, .3, .5];
  mould(s, wool, 36, 50, (row, a) => {
    if (row === 35) return [0, .026, -.016];
    const section = roll[row], band = row < 6 ? 0 : 1 + Math.floor((row - 6) / 4), odd = band % 2;
    // Half a column of twist in alternate courses keeps every seam between curls on vertices.
    const around = a - Math.PI / 10 + odd * Math.PI / 50;
    const turned = around + .05 * Math.sin(3 * around + .8);
    const lobe = around * 5 / Math.PI + odd / 2, near = Math.round(lobe), q = Math.min(1, 2 * Math.abs(lobe - near));
    if (section !== undefined) {
      const up = Math.cos(turned), across = Math.sin(turned), top = Math.max(0, up), low = Math.max(0, -up);
      const puff = Math.sqrt(1 - q ** 2.4);
      const size = (.033 + .011 * top - .003 * low) * (1 + .11 * Math.sin(((near + 10) % 10) * 2.3)) * (.72 + .3 * puff);
      const radial = -size * Math.cos(section);
      return [across * (.15 + radial), .484 + up * (.108 + radial) - .006 * puff * top,
        .165 + .013 * top * top + .003 * low * low + size * Math.sin(section), .5 * (1 - puff)];
    }
    const hem = row === 34, offset = row === 5 || hem ? .5 : offsets[(row - 6) % 4]!;
    // Seams zigzag between the curls of neighbouring courses, so no straight groove circles the head.
    const step = hem ? 8 : band + offset * (1 + .34 * (1 - 2 * q));
    const curl = Math.sqrt(Math.max(0, (1 - q ** 2.6) * (1 - Math.abs(2 * offset) ** 2.6)));
    // Uneven bends crowd some curls and stretch others. They fade out at the fringe and the hem.
    const drift = Math.sin(Math.PI * MathUtils.clamp((step - .5) / 7.3, 0, 1));
    const course = step + drift * (.1 * Math.sin(2 * around + 1.3 * step) - .07 * Math.cos(3 * around + .5 * step));
    const angle = turned + drift * (.08 * Math.sin(3 * around + 1.9 * step) + .035 * Math.sin(5 * around - 2.7 * step)
      + .08 * Math.sin(1.7 * step + .6));
    const p = hull(course, angle), along = hull(course + .04, angle).sub(hull(course - .04, angle));
    const out = hull(course, angle + .04).sub(hull(course, angle - .04)).cross(along).normalize();
    // Creases fill in under the constellation, so no curl cuts across its stars or thread.
    const [height = 0] = between(trail, p.x);
    const calm = p.z < 0 ? Math.exp(-(((p.y - height) / .03) ** 2)) * (1 - MathUtils.smoothstep(Math.abs(p.x), .13, .175)) : 0;
    const puff = MathUtils.lerp(curl, .78, .65 * calm);
    // Curls swell along the surface normal in proportion to their course, and flatten where rings gather at the chin.
    const pitch = along.length() / .08;
    const swell = Math.min(.027, .21 * pitch) * (1 + .25 * Math.sin(((near + 10) % 10) * 2.4 + band * 1.9)) * puff;
    p.addScaledVector(out, swell);
    // Wool on the upright sides sags a little over the course below.
    return [p.x, p.y - .2 * swell * (1 - Math.abs(out.y)), p.z, .55 * (1 - puff) * Math.min(1, pitch / .07)];
  }, { ends: [false, true], tone: crease });

  // The tail is one round tuft, gathered by three soft folds that turn towards its top.
  mould(s, wool, 8, 16, (row, a) => {
    const t = Math.PI * row / 7, girth = Math.sin(t) ** .85, fold = Math.cos(3 * a + .8 * row);
    const r = girth * (1 + .07 * fold);
    return [.06 * r * Math.sin(a), .103 - .054 * Math.cos(t), -.232 - .012 * Math.sin(t) + .052 * r * Math.cos(a),
      .22 * girth * (1 - fold)];
  }, { tone: crease });

  for (const d of sides) {
    // The lid rests in a soft arc over a large brown iris. The deeper lower edge uncovers its warm band.
    // The outer corner sits further back on the face, so a high camera lifts it on screen by about .007.
    // The cant barely exceeds that lift: a lower corner looks weary, a higher one looks stern.
    gaze(s, d, { at: [.065, .505, .206], half: .033, top: .0195, bottom: .0165, ball: .03, cant: -.0075 },
      { violet: false, lash: "#35171d", weight: .0046, wing: .005, lid: ["#ffdcc6", 12.125], drowsy: true });
    // A crescent horn: the tip coils in and forward, leaving a clear hollow beside the fringe.
    sweep(s, honey, Array.from({ length: 14 }, (_, i) => {
      const t = i / 13, a = Math.PI * (13 + 17.5 * t) / 12, r = .056 - .01 * t;
      const width = i % 13 ? .029 * Math.sin(Math.PI * t) ** .75 * (1.12 - .25 * t) : 0;
      return [.207 + r * Math.cos(a), .567 + r * Math.sin(a), .108 + .012 * Math.sin(Math.PI * t) + .016 * t * t, width, .8 * width];
    }), [0, 0, 1], 10, { side: d });
    // A soft leaf of an ear droops from under the horn, hollowed along its front.
    sweep(s, ["#ffe3cf", 12.375], [
      [.13, .468, .1, 0, 0], [.152, .466, .104, .024, .014], [.185, .458, .108, .036, .015],
      [.217, .446, .107, .034, .012], [.245, .432, .103, .02, .008], [.262, .423, .1, 0, 0],
    ], [0, .25, .97], 10, { side: d, tone: "#ffac98" },
    (_, a) => Math.cos(a) > .6 ? .3 : 1, (_, a) => MathUtils.smoothstep(Math.cos(a), .2, .9) * .85);

    s.limb([.082 * d, .129, .016], d, () => {
      // Small cloven feet show in front of the coat. The hidden shin closes in a plain cone.
      s.loft([
        [0, 0, 0, .125, .091], [0, .027, .034, .127, .091], [.007, .034, .043, .125, .091],
        [.02, .035, .044, .12, .091], [.038, .031, .038, .108, .09], [.06, .03, .034, .08, .088],
        [.13, 0, 0, .025, .08],
      ], hoof, 14, (p, row, _, v) => { if (row > 0 && row < 5 && v > .99) p.z -= .01; }, d);
    });
    // Full sleeves fold forward over the belly and gather at the wrists.
    sweep(s, wool, [
      [.13, .35, .06, 0, 0], [.145, .338, .085, .038, .036], [.163, .31, .115, .054, .047],
      [.169, .278, .145, .054, .048], [.154, .253, .176, .056, .051], [.127, .24, .205, .045, .041],
      [.099, .234, .225, .039, .037], [.085, .232, .232, .02, .019], [.079, .232, .235, 0, 0],
    ], [0, 1, 0], 12, { side: d, tone: crease }, (row, a) => 1 + .1 * Math.sin(3 * a + row * 1.9),
    (row, a) => .3 - .3 * Math.sin(3 * a + row * 1.9));
    // The hooves close on the flame from either side, just touching the outer petals.
    sweep(s, hoof, [
      [.091, .229, .223, 0, 0], [.081, .227, .231, .023, .024], [.065, .223, .24, .026, .026],
      [.05, .221, .246, .021, .021], [.04, .221, .248, 0, 0],
    ], [0, 1, 0], 10, { side: d });
  }

  s.tool(() => s.limb([0, .234, .221], 1, () => {
    // Two husks open around a taller flame. Each petal is thin, curved and closed to a point.
    for (let i = -1; i <= 1; i++) {
      sweep(s, ["#ffc348", 18], Array.from({ length: 7 }, (_, j) => {
        const t = j / 6, width = j % 6 ? (i ? .021 : .025) * Math.sin(Math.PI * t ** .85) : 0;
        const x = i ? i * (.084 * t + .005 * Math.sin(Math.PI * t)) : -.017 * Math.sin(4.2 * t);
        return [x, .197 + (i ? .113 : .157) * t, .239 + (i ? .014 : .006) * Math.sin(t * 3.1), width, .5 * width];
      }), [0, 0, 1], 8);
    }
    s.star([0, .219, .254], .02);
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
