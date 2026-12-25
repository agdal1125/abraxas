import { Vector3 } from "three";
import { eyes, form, front } from "./turn-face";
import { type Sculpt, Surface } from "./turn-rig";

const chestnut: [string, number] = ["#bb6a48", 26.125];
const basalt: [string, number] = ["#635869", 26];
const claw: [string, number] = ["#e5a678", 1.25];

// A narrow crown and a broad skirt. The last four courses turn over the brow.
function armour(s: Sculpt): void {
  const slate = new Surface(), elevation: number[] = [];
  const outline = [[0, .89], [.93, .5], [.86, -.394], [.035, -1.12], [-.9, -.36], [-.945, .44]] as const;
  function shard(center: Vector3, a: number, slope: number, width: number, height: number, tilt: number): void {
    const x = new Vector3(Math.cos(a), 0, Math.sin(a));
    const normal = new Vector3(Math.sin(a), slope, -Math.cos(a)).normalize();
    const up = new Vector3().crossVectors(x, normal);
    const at = (u: number, v: number, h: number) => {
      const p = center.clone().addScaledVector(x, width * (u + tilt * v))
        .addScaledVector(up, v * height).addScaledVector(normal, h - .012 * v);
      return slate.point(p.x, p.y, p.z);
    };
    const edge = outline.map(([u, v]) => at(u, v, .01 - .008 * u * u));
    const bevel = outline.map(([u, v]) => at(u * .875, v * .861, .018 - .005 * u * u));
    elevation.push(...edge.map(() => .09), ...bevel.map(() => .78), 0, 1);
    slate.join([at(0, 0, -.036)], edge);
    slate.join(edge, bevel);
    slate.join(bevel, [at(.057, -.123, .024)]);
  }

  // Height, width, depth, forward, upward slope, count, half arc.
  const courses = [
    [.127, .134, .154, -.012, -.43, 7, 1.13],
    [.183, .159, .175, -.012, -.21, 8, 1.28],
    [.241, .171, .18, -.012, -.03, 9, 1.53],
    [.301, .175, .187, -.009, .114, 10, 1.727],
    [.36, .167, .181, -.006, .187, 11, 1.917],
    [.414, .154, .167, -.002, .174, 10, 1.986],
    [.474, .149, .155, .002, .212, 11, 1.969],
    [.541, .139, .143, .006, .472, 16, Math.PI],
    [.571, .12, .132, .003, .795, 13, Math.PI],
    [.598, .081, .09, -.001, 1.73, 9, Math.PI],
    [.614, .029, .036, -.003, 4.65, 4, Math.PI],
  ] as const;
  for (const [row, [y, w, depth, z, slope, count, arc]] of courses.entries()) {
    const whole = arc === Math.PI;
    const step = 2 * arc / (whole ? count : count - 1);
    for (let i = 0; i < count; i++) {
      const a = step * (i - (whole ? count / 2 : (count - 1) / 2)) + (row === 6 ? .097 : 0);
      const front = Math.max(0, -Math.cos(a));
      const nick = .0041 * Math.sin(i * 34 + row * 7);
      const brow = row === 7 ? .016 * Math.sin(a * 3) ** 2 * front - .008 * front ** 20 : 0;
      const center = new Vector3(w * Math.sin(a), y + nick + brow - (row === 7 ? .018 * (1 - front) : 0), z - Math.cos(a) * depth);
      shard(center, a, slope, w * step * .661, row === 10 ? .034 : row === 7 ? .052 - .011 * front : .046,
        .129 * Math.sin(7 * a + row));
    }
  }

  s.limb([0, .161, -.112], 1, () => {
    s.loft([
      [.08, 0, 0, -.143], [.097, .06, .073, -.158], [.118, .084, .093, -.159],
      [.14, .096, .113, -.146], [.16, .082, .076, -.122], [.18, 0, 0, -.095],
    ], basalt, 15, (p, _, u, v) => { p.z -= .055 * Math.max(0, -v) ** 4; p.y += .022 * u * u; });
    s.star([0, .16, -.314], .015, true);
  }, "wag");
  for (const d of [-1, 1]) {
    const y = .283 + d * .021;
    shard(new Vector3(d * .184, y, .084), d * 1.882, .4, .042, .044, -.114);
    shard(new Vector3(d * .166, y, .124), d * 2.237, .429, .041, .045, .148);
    shard(new Vector3(d * .151, y - .029, .146), d * 2.44, .413, .036, .039, .265);
    shard(new Vector3(d * .164, y + .047, .084), d * 2.167, .635, .036, .04, -.133);
  }
  const start = slate.count;
  for (const d of [-1, 1]) {
    shard(new Vector3(.041 * d, .161, -.215), .62 * d, 1.34, .046, .042, -.11);
    shard(new Vector3(.027 * d, .148, -.256), .5 * d, 1.92, .036, .049, -.12);
  }
  shard(new Vector3(0, .143, -.288), 0, 1.32, .031, .032, .04);
  slate.joints.push({ start, end: slate.count, joint: [0, .161, -.112], swing: 1, motion: "wag" });
  const facets = s.skin(slate, ["#675a69", 26.03125]).getAttribute("pigment");
  for (let i = 0; i < elevation.length; i++) facets.setX(i, elevation[i]!);
}

// Two unmarked wooden jaws, held just in front of the chest.
function tongs(s: Sculpt): void {
  for (const d of [-1, 1]) {
    s.loft([
      [-.209, 0, 0], [-.202, .011, .013], [-.148, .011, .013],
      [.061, .013, .013], [.092, .017, .013], [.132, .013, .013], [.169, .017, .014], [.183, 0, 0],
    ], ["#8a4426", 26.1875], 12, p => {
      const along = p.y, gap = .011 + Math.max(0, along - .04) * .104 + Math.max(0, -.122 - along) * .085;
      const across = p.x + gap * d;
      p.set(.881 * along + .473 * across, .253 + .473 * along - .881 * across, .194 - .099 * along + p.z);
    });
  }
  s.loft([
    [-.015, 0, 0], [-.011, .015, .014], [.011, .015, .014], [.015, 0, 0],
  ], ["#583423", 26.1875], 8, p => { p.set(-.062 + p.x, .22 - p.z, .201 + p.y); });
}

export function anvil(s: Sculpt): void {
  // A single pelt joins hip, breast, jaw, muzzle and forehead.
  const body = form(s, [
    [.042, 0, 0, .004], [.06, .099, .09, .005], [.095, .133, .129, .004], [.14, .147, .149, 0], [.195, .156, .16, 0], [.25, .161, .165, 0],
    [.305, .157, .158, -.001], [.352, .139, .137, -.005], [.384, .119, .116, -.003], [.407, .124, .124, .009], [.433, .143, .142, .017],
    [.463, .15, .15, .017], [.497, .144, .147, .01], [.531, .131, .138, .005], [.563, .112, .118, .001], [.592, .08, .087, 0],
    [.612, .042, .047, 0], [.62, 0, 0, 0],
  ], chestnut, {
    rows: 34, sides: 40, masses: [
      [[0, .438, .17], [.042, .024, .06], [0, .002, .028]], [[0, .468, .165], [.022, .026, .05], [0, 0, .009]],
      [[.026, .426, .175], [.024, .016, .05], [.003, 0, .006]], [[.092, .443, .12], [.044, .03, .07], [.007, -.002, .01]],
      [[.064, .483, .15], [.036, .024, .05], [0, 0, -.011]], [[.062, .516, .14], [.055, .016, .05], [0, 0, .007]],
    ],
    shape: (p, u, v) => {
      // Long breast fur parts into soft ridges that deepen towards the belly and stop below the jaw.
      const a = Math.atan2(u, v), coat = Math.max(0, Math.min(1, (.37 - p.y) * 9)) * Math.min(1, p.y * 9);
      const ridge = .0052 * coat * Math.cos(11 * a + 2.2 * Math.sin(9 * p.y + 2 * a));
      p.x += ridge * u; p.z += ridge * v;
      if (v < 0) p.z -= Math.max(0, .042 - 1.37 * (p.y - .333) ** 2) * v * v;
    },
  });
  const tip = front(body, 0, .456)!;
  s.loft([
    [.445, 0, 0, tip - .007], [.449, .007, .008, tip - .002], [.456, .0155, .011, tip],
    [.4625, .018, .01, tip - .002], [.467, .012, .007, tip - .006], [.469, 0, 0, tip - .01],
  ], ["#482329", 5], 18);
  eyes(s, body, "anvil", [.066, .484], .035, .28, .6);
  for (const d of [-1, 1]) {
    s.loft([
      [-.032, 0, 0], [-.023, .031, .036], [-.012, .039, .044],
      [.006, .041, .044], [.019, .035, .038], [.025, .026, .027], [.028, 0, 0],
    ], basalt, 16, p => {
      p.multiplyScalar(1.16);
      p.set(.121 + .89 * p.x + .46 * p.y, .617 - .916 * p.z + .395 * p.y, .052 + .81 * p.y - .435 * p.x + .356 * p.z);
    }, -d);
    s.star([.131 * d, .628, .081], .025);
    s.limb([.077 * d, .236, 0], d, () => {
      s.loft([
        [0, 0, 0, .061, .108], [0, .049, .054, .061, .111], [.016, .052, .062, .059, .113],
        [.034, .047, .053, .045, .107], [.058, .055, .063, .026, .1], [.088, .068, .093, .02, .104],
        [.131, .078, .112, .009, .107], [.184, .067, .098, .001, .098],
        [.221, .044, .064, -.003, .081], [.244, 0, 0, 0, .07],
      ], chestnut, 28, (p, row, u, v) => {
        // The thigh hangs in shallow locks that end in points above the ankle.
        const a = Math.atan2(u, v), lock = Math.abs(Math.cos(3.5 * a + .5 * row)) ** 1.5 - .4;
        const depth = row < 4 || row > 8 ? 0 : row === 4 ? 1 : .55;
        p.x += .0075 * depth * lock * u; p.z += .0075 * depth * lock * v;
        if (row === 4) p.y -= .011 * lock;
      }, d);
      for (let i = -1; i <= 1; i++) {
        s.loft([[0, 0, 0], [.32, .011, .012], [.66, .012, .011], [1, 0, 0]], claw, 6, p => {
          p.set(.112 + .027 * i + p.x, .006 + .026 * p.y + .795 * p.z, .141 - .05 * p.y - .01 * Math.abs(i) + .51 * p.z);
        }, d);
      }
    });
    const grip = .253 + d * .053;
    s.loft([
      [-.04, 0, 0, .169, .092], [-.029, .032, .037, .167, .093], [-.008, .048, .05, .152, .106],
      [.021, .056, .067, .123, .131], [.04, .051, .061, .084, .149],
      [.07, .053, .055, .054, .142], [.109, .037, .048, .039, .118], [.131, 0, 0, .022, .102],
    ], ["#9c5036", 26.109375], 14, (p, row) => {
      p.y += grip - d * .037 * Math.max(0, row - 3) / 4;
    }, d);
    s.loft([
      [0, 0, 0], [.39, .017, .017], [.8, .016, .016], [1, 0, 0],
    ], ["#9b573a", 26.109375], 7, p => {
      const t = p.y;
      p.set(.114 - .056 * t + p.x, grip + .008 + .043 * t - d * .011, .132 + .062 * t + p.z - .01 * d);
    }, d);
    for (let i = -1; i <= 1; i++) {
      s.loft([[0, 0, 0], [.24, .015, .015], [.71, .014, .015], [.929, .011, .012], [1, 0, 0]], ["#994d37", 26.109375], 6, p => {
        const t = p.y, angle = 2.947 * t;
        p.set(.114 - .042 * t + .019 * i + p.x, grip + d * .013 * i + .036 * (1 - 2 * t) - Math.cos(angle) * p.z,
          .175 + .053 * Math.sin(angle) - d * .009 - .49 * p.z);
      }, d);
    }
  }
  armour(s);
  tongs(s);
}
