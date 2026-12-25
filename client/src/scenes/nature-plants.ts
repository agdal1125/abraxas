import * as THREE from "three";
import { Form, type Shade, type V3 } from "./nature-form";
import { seeded } from "./nature-grass";

// The shapes the meadow scatters. Each is one small model at scale 1 with its foot at the origin; `Meadow` places, turns,
// sizes, and tints it. Fixed colours are linear, like the terrain's vertex colours.
const STEM: V3 = [.13, .27, .28];
const STEM_LIGHT: V3 = [.2, .38, .38];
const POLLEN: V3 = [.8, .355, .071];
const POLLEN_DARK: V3 = [.46, .16, .06];
const CREAM: V3 = [.9, .87, .93];
const CREAM_SHADE: V3 = [.42, .38, .5];

const mix = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const TAU = Math.PI * 2;
/** Widest at `peak`, closing to a point at both ends. */
const pointed = (peak: number) => (t: number) => t >= 1 ? 0 : Math.sin(Math.PI * t ** (Math.log(.5) / Math.log(peak)));
/** A strap that keeps its width and rounds off at the end. */
const strap = (foot: number) => (t: number) => t >= 1 ? 0 : (foot + (1 - foot) * Math.sin(Math.min(1, t * 1.7) * Math.PI / 2)) * Math.sqrt(1 - Math.max(0, (t - .6) / .4) ** 2);

/** Slender arching blades around one foot: a few tall ones in the middle, the rest falling outward. */
export function tuftGeometry(): THREE.BufferGeometry {
  const random = seeded(17), form = new Form(), blades = 8;
  for (let blade = 0; blade < blades; blade++) {
    const inner = blade < 3, yaw = blade * 2.4 + random() * .5, foot = inner ? .008 : .017, tone = .92 + random() * .16;
    form.leaf({
      at: [Math.cos(yaw) * foot, 0, Math.sin(yaw) * foot], yaw,
      length: (inner ? .098 : .082) * (.82 + random() * .32), width: .0175 + random() * .005,
      rise: inner ? 1.42 : 1.2 - random() * .12, droop: inner ? .5 : 1.05 + random() * .4, segments: 2,
      shape: t => t === 0 ? .72 : t === 1 ? 0 : 1,
      shade: (t, side) => (.62 + 1.06 * t) * tone * (1 + .06 * side), up: .78,
    });
  }
  return form.build();
}

function stalk(form: Form, height: number, bend: number, radius: number): void {
  form.tube([[0, 0, 0], [bend * .3, height * .5, 0], [bend, height, 0]], [radius, radius * .8, radius * .7], t => mix(STEM, STEM_LIGHT, t), 3);
}
function stemLeaf(form: Form, y: number, yaw: number, length: number, width: number): void {
  form.leaf({ at: [0, y, 0], yaw, length, width, rise: .95, droop: 1.15, fold: .35, segments: 2, shape: pointed(.45), shade: (t, side) => mix(STEM, STEM_LIGHT, side === 0 ? .1 : .45 + .55 * t), up: .4 });
}

/** A five-petal star blossom, ankle high: creased petals that rise from a dark throat and roll over at their tips. */
export function starGeometry(): THREE.BufferGeometry {
  const form = new Form(), h = .078, x = .008;
  stalk(form, h, x, .0032);
  stemLeaf(form, .012, .5, .046, .016); stemLeaf(form, .02, 3.3, .04, .015);
  for (let k = 0; k < 5; k++) {
    const yaw = k * TAU / 5 + (k % 2) * .06;
    form.leaf({
      at: [x + Math.cos(yaw) * .004, h, Math.sin(yaw) * .004], yaw, length: .057 + .004 * (k % 2), width: .037, rise: .62, droop: 1.02, fold: .3, segments: 3,
      shape: t => t >= 1 ? 0 : t === 0 ? .3 : pointed(.5)(t),
      shade: (t, side) => (side === 0 ? .74 + .5 * t : .92 + .46 * t), up: .5,
    });
  }
  form.turned([x, h, 0], [[0, .013], [.0068, .0095], [.0082, .001]], 6, k => k === 0 ? POLLEN : k === 1 ? mix(POLLEN, POLLEN_DARK, .25) : POLLEN_DARK);
  return form.build();
}

/** A daisy: ten rounded petals in two uneven layers around a broad domed heart. */
export function daisyGeometry(): THREE.BufferGeometry {
  const form = new Form(), h = .09, x = -.006;
  stalk(form, h, x, .003);
  stemLeaf(form, .006, 1.4, .05, .013); stemLeaf(form, .01, 3.9, .044, .012); stemLeaf(form, .03, 5.6, .03, .01);
  for (let k = 0; k < 10; k++) {
    const yaw = k * TAU / 10, over = k % 2;
    form.leaf({
      at: [x + Math.cos(yaw) * .008, h + over * .0025, Math.sin(yaw) * .008], yaw, length: over ? .041 : .047, width: .0225, rise: over ? .42 : .2, droop: over ? .5 : .62, segments: 2,
      shape: t => t === 0 ? .45 : t === 1 ? .52 : 1,
      shade: t => (over ? .94 : .74) + .46 * t, up: .55,
    });
  }
  form.turned([x, h + .001, 0], [[0, .0125], [.0078, .0105], [.0125, .004], [.012, -.002]], 8, k => k < 2 ? mix(POLLEN, [1, .62, .2], .3 - .3 * k) : POLLEN_DARK);
  return form.build();
}

/** An arched stalk with four nodding bells, the lowest open widest, and a closed bud at its tip. */
export function bellGeometry(): THREE.BufferGeometry {
  const form = new Form(), path: V3[] = [[0, 0, 0], [.003, .055, 0], [.016, .1, .002], [.042, .125, .004], [.066, .121, .005]];
  form.tube(path, [.0036, .003, .0025, .002, .0012], t => mix(STEM, STEM_LIGHT, t), 3);
  for (const [yaw, length] of [[.8, .085], [2.6, .072], [4.6, .09]] as const) form.leaf({ at: [0, 0, 0], yaw, length, width: .015, rise: 1.2, droop: 1.05, fold: .4, segments: 3, shape: strap(.6), shade: (t, side) => mix(STEM, STEM_LIGHT, side === 0 ? .1 : .3 + .7 * t), up: .4 });
  for (const [x, y, z, size] of [[.012, .087, .012, 1], [.024, .108, -.01, .92], [.045, .117, .012, .8], [.06, .117, -.004, .62]] as const) {
    const r = .0172 * size, hang = .031 * size;
    // Flared lips fall into six points; the light from the sky catches the shoulder, so that is where the bell is palest.
    form.turned([x, y, z], [[0, 0], [r * .62, -hang * .16], [r * .86, -hang * .6], [r * 1.42, -hang]], 6, k => [1.3, 1.24, 1.04, 1.42][k]!, (k, a) => k === 3 ? 1 + .16 * Math.cos(a * 3) : 1);
  }
  form.turned([.069, .118, .005], [[0, .004], [.0045, -.004], [0, -.013]], 5, k => .7 + .2 * k);
  return form.build();
}

/** A clump of long blades that arc over under their own weight, with two seed heads. Knee high at most. */
export function tallGeometry(): THREE.BufferGeometry {
  const random = seeded(31), form = new Form();
  for (let blade = 0; blade < 11; blade++) {
    const yaw = blade * 2.4 + random() * .6, spread = .012 + .06 * Math.sqrt(random()), tone = .85 + random() * .28;
    form.leaf({
      at: [Math.cos(yaw) * spread, 0, Math.sin(yaw) * spread], yaw: yaw + (random() - .5) * .8, length: .22 + random() * .19, width: .02 + random() * .011,
      rise: 1.42 - random() * .16, droop: .5 + random() * 1.15, fold: .32, segments: 4,
      shape: t => t >= 1 ? 0 : t === 0 ? .55 : 1 - .75 * Math.max(0, t - .35) ** 1.4,
      shade: (t, side) => (.3 + 1.16 * t ** .9) * tone * (side === 0 ? .82 : 1 + .06 * side), up: .55,
    });
  }
  for (const [yaw, height, lean] of [[.9, .33, .07], [3.7, .29, .1]] as const) {
    const c = Math.cos(yaw), s = Math.sin(yaw), at = (r: number, y: number): V3 => [c * r, y, s * r];
    form.tube([at(.01, 0), at(.02 + lean * .2, height * .5), at(.02 + lean * .75, height * .86)], [.003, .0026, .002], t => .4 + .8 * t, 3);
    // A plump ear of grain, bending on along the stalk.
    form.tube([at(.02 + lean * .72, height * .84), at(.02 + lean * .86, height * .9), at(.02 + lean * 1.12, height * .97), at(.02 + lean * 1.4, height)], [.002, .0085, .0075, 0], t => 1.15 + .4 * t, 5);
  }
  return form.build();
}

/** Three heart-shaped leaflets on each of three short stems, folded along the middle with a pale chevron. */
export function cloverGeometry(): THREE.BufferGeometry {
  const form = new Form();
  for (const [x, z, y, size, turn] of [[0, 0, .03, 1, .4], [.055, .022, .021, .74, 1.3], [-.03, .05, .018, .66, 2.2]] as const) {
    form.tube([[x * .4, 0, z * .4], [x, y, z]], [.0024, .0018], t => .5 + .3 * t, 3);
    for (let k = 0; k < 3; k++) {
      const yaw = turn + k * TAU / 3, c = Math.cos(yaw), s = Math.sin(yaw), r = .043 * size;
      const at = (along: number, across: number, lift: number): V3 => [x + (c * along - s * across) * r, y + lift * r, z + (s * along + c * across) * r];
      // Rows run outward; the last one dips at the middle, which is the notch of the heart.
      form.sheet([
        [{ at: at(.06, 0, 0), shade: .62 }],
        [{ at: at(.5, -.42, .22), shade: .96 }, { at: at(.52, 0, .06), shade: 1.34 }, { at: at(.5, .42, .22), shade: 1.04 }],
        [{ at: at(.95, -.44, .2), shade: 1 }, { at: at(.86, 0, .02), shade: .7 }, { at: at(.95, .44, .2), shade: 1.08 }],
      ], { up: .55 });
    }
  }
  return form.build();
}

/** Two fallen petals and a leaf, curled where they lie. */
export function litterGeometry(): THREE.BufferGeometry {
  const form = new Form();
  for (const [x, z, yaw, length, width] of [[-.03, 0, .4, .06, .034], [.035, .03, 2.3, .05, .03], [.012, -.045, 4.3, .064, .024]] as const) {
    form.leaf({ at: [x, .006, z], yaw, length, width, rise: .32, droop: -.1, fold: .42, roll: .12, segments: 3, shape: pointed(.55), shade: (t, side) => side === 0 ? .66 : .84 + .3 * t, up: .35 });
  }
  return form.build();
}

/** A low mound of overlapping round leaves over a dark heart, paler toward the crown, with a few shoots breaking the outline. */
export function shrubGeometry(): THREE.BufferGeometry {
  const random = seeded(53), form = new Form();
  for (const [ox, oz, rx, ry, count] of [[0, 0, .165, .135, 64], [.125, .07, .1, .088, 30]] as const) {
    form.lump(1, u => [ox + u.x * rx * .84, Math.max(0, .3 * ry + u.y * ry * .78), oz + u.z * rx * .84], u => .34 + .2 * Math.max(0, u.y), [ox, 0, oz]);
    for (let k = 0; k < count; k++) {
      // Golden-angle rings from the foot to the crown, so the leaves lie like tiles with no bald patch.
      const v = (k + .5) / count, y = v ** 1.2, ring = Math.sqrt(1 - y * y), yaw = k * 2.39996, wob = .94 + random() * .14;
      const tone = (.62 + .74 * y) * (.9 + random() * .22), size = (.07 + random() * .016) * (rx / .165) ** .5;
      form.leaf({
        at: [ox + Math.cos(yaw) * ring * rx * .8 * wob, ry * (.14 + .9 * y) * wob, oz + Math.sin(yaw) * ring * rx * .8 * wob], yaw: yaw + (random() - .5) * .5, length: size, width: size * .8,
        rise: -.35 + 1.5 * y, droop: .7, fold: .24, segments: 3, shape: strap(.5),
        shade: (t, side) => tone * (side === 0 ? .7 + .26 * t : .8 + .42 * t), up: .42,
      });
    }
  }
  for (const [yaw, r] of [[.7, .05], [2.9, .075], [5, .03]] as const) for (let k = 0; k < 4; k++) form.leaf({
    at: [Math.cos(yaw) * r, .13 + k * .012, Math.sin(yaw) * r], yaw: yaw + k * 2.4, length: .052 - k * .007, width: .026 - k * .003, rise: .75 + k * .2, droop: .5, fold: .3, segments: 2, shape: pointed(.45), shade: t => 1.15 + .5 * t, up: .45,
  });
  return form.build();
}

/** Three mushrooms and a button: flared stems with a skirt, rolled caps with a dark rim, and pale flecks on the crown. */
export function mushroomGeometry(): THREE.BufferGeometry {
  const random = seeded(61), form = new Form();
  for (const [ox, oz, h, r, sides] of [[0, 0, .074, .052, 16], [.078, .03, .048, .034, 13], [-.044, .062, .037, .027, 11], [.034, .074, .02, .015, 9]] as const) {
    const lean = (random() - .5) * .16 * h;
    form.tube([[ox, 0, oz], [ox, h * .25, oz], [ox + lean * .5, h * .7, oz], [ox + lean, h, oz]], [r * .42, r * .27, r * .22, r * .26], t => mix(CREAM_SHADE, CREAM, .25 + .75 * t), 8);
    form.turned([ox + lean * .5, h * .62, oz], [[r * .24, .004], [r * .46, -h * .1], [r * .24, -h * .05]], 9, k => k === 1 ? CREAM : CREAM_SHADE, (k, a) => k === 1 ? 1 + .1 * Math.cos(a * 4) : 1);
    const cap: [number, number][] = [[0, r * .74], [r * .34, r * .69], [r * .66, r * .5], [r * .9, r * .2], [r, -r * .08], [r * .9, -r * .2], [r * .24, -r * .06]];
    form.turned([ox + lean, h, oz], cap, sides, k => [1.24, 1.2, 1.06, .88, .7, .34, .24][k]!);
    if (r < .02) continue;
    for (let k = 0; k < 8; k++) {
      const a = k * 2.39996, t = Math.sqrt((k + .4) / 8) * .8, ring = r * t, y = r * .74 * Math.sqrt(Math.max(0, 1 - (t * .96) ** 2)), size = r * (.17 - .08 * t) * (.8 + random() * .4);
      const n = new THREE.Vector3(Math.cos(a) * t, 1.1 * Math.sqrt(1 - t * t) + .1, Math.sin(a) * t).normalize(), u = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)), v = u.clone().cross(n);
      const mid = new THREE.Vector3(ox + lean + Math.cos(a) * ring, h + y, oz + Math.sin(a) * ring);
      const rim = Array.from({ length: 6 }, (_, i) => { const b = i / 6 * TAU, p = mid.clone().addScaledVector(u, Math.cos(b) * size).addScaledVector(v, Math.sin(b) * size); return { at: [p.x, p.y, p.z] as V3, shade: mix(CREAM, CREAM_SHADE, .2) as Shade }; });
      const top = mid.clone().addScaledVector(n, size * .38);
      form.sheet([[{ at: [top.x, top.y, top.z], shade: CREAM }], rim], { closed: true, away: [ox, h * .5, oz] });
    }
  }
  return form.build();
}

/** Six arching fronds. Pairs of slim leaflets shrink toward the tip and sweep forward, so each frond has a feathered edge. */
export function fernGeometry(): THREE.BufferGeometry {
  const random = seeded(71), form = new Form(), fronds = 6, pairs = 7;
  for (let frond = 0; frond < fronds; frond++) {
    const yaw = frond / fronds * TAU + random() * .5, c = Math.cos(yaw), s = Math.sin(yaw), length = .215 + random() * .06, rise = 1.32 + random() * .16, droop = 1.6 + random() * .5, tone = [1.16, .78, 1.02, .88, 1.2, .82][frond]!;
    const spine = (t: number): { at: V3; angle: number } => {
      let along = 0, y = 0;
      for (let k = 0; k < 8; k++) { const a = rise - droop * t * (k + .5) / 8; along += Math.cos(a) * length * t / 8; y += Math.sin(a) * length * t / 8; }
      return { at: [c * along, y, s * along], angle: rise - droop * t };
    };
    form.tube([0, .35, .7, 1].map(t => spine(t).at), [.0042, .0034, .0024, 0], t => (.34 + .8 * t) * tone, 3);
    for (let k = 0; k < pairs; k++) {
      const t = .2 + .76 * k / (pairs - 1), { at, angle } = spine(t), size = .068 * Math.sin(Math.PI * Math.min(1, .3 + .66 * t)) ** .7 + .012;
      for (const side of [-1, 1]) form.leaf({
        at, yaw: yaw + side * (1.18 - .42 * t), length: size, width: .026 - .009 * t, rise: angle * .4 + .22, droop: .85, segments: 2, roll: -side * angle * .4,
        shape: p => p === 0 ? .5 : p === 1 ? 0 : 1,
        shade: p => (.26 + .62 * t + .44 * p) * tone, up: .4,
      });
    }
  }
  return form.build();
}

/** River stones: one broad, two smaller, and a chip, each worn round but still a little uneven. */
export function pebbleGeometry(): THREE.BufferGeometry {
  const random = seeded(89), form = new Form();
  for (const [ox, oz, size, detail] of [[0, 0, .055, 2], [.078, .035, .037, 1], [-.042, .062, .03, 1], [.034, -.052, .018, 1]] as const) {
    const long = 1.1 + random() * .35, flat = .5 + random() * .16, yaw = random() * Math.PI, c = Math.cos(yaw), s = Math.sin(yaw), skew = random() * TAU;
    form.lump(detail, u => {
      // Two broad planes ground off the ball give the stone a direction without a hard edge.
      const plane = Math.min(1, .86 / Math.max(.01, u.x * Math.cos(skew) + u.z * Math.sin(skew))) * Math.min(1, .8 / Math.max(.01, u.y)), r = size * plane;
      const x = u.x * r * long, z = u.z * r;
      return [ox + c * x - s * z, Math.max(0, u.y * r * flat + size * flat * .42), oz + s * x + c * z];
    }, u => .5 + .36 * (u.y * .5 + .5) + .22 * Math.max(0, u.y) ** 3, [ox, size * flat * .4, oz]);
  }
  return form.build();
}
