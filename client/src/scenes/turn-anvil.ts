import { type BufferGeometry, Color, Vector3 } from "three";
import { type Sculpt, Surface } from "./turn-rig";

type Paint = [string, number];
// Height, half width, half depth, forward, right.
type Section = readonly [y: number, rx: number, rz: number, z?: number, x?: number];
// Centre of a section across a bent limb, with its radii across and along the reference.
type Node = readonly [x: number, y: number, z: number, ra: number, rb: number];

const tan: Paint = ["#c58c62", 26.125];
const sleeve: Paint = ["#bd845c", 26.109375];
const claw: Paint = ["#6d626c", 1.25];

// Belly, throat, jaw and brow share one skin. The throat is deep in front only. Its sides run into the shoulders.
const hide: readonly Section[] = [
  [.078, 0, 0, .004], [.085, .062, .058, .005], [.102, .106, .101, .007], [.132, .131, .129, .01],
  [.172, .143, .144, .013], [.218, .145, .149, .014], [.258, .139, .144, .011], [.284, .133, .137, .009],
  [.308, .128, .131, .007], [.342, .122, .117, .003], [.374, .114, .098, .002], [.392, .11, .089, .006],
  [.402, .114, .106, .015], [.414, .123, .126, .021], [.43, .132, .14, .022], [.447, .137, .147, .02],
  [.464, .139, .149, .017], [.482, .138, .148, .014], [.5, .135, .145, .01], [.52, .129, .138, .006],
  [.546, .118, .124, .001], [.576, .095, .1, -.004], [.612, 0, 0, -.006],
];

const bump = (d: number, width: number): number => Math.exp(-((d / width) ** 2));
const ease = (a: number, b: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function tint(mesh: BufferGeometry, pick: (i: number) => Color | undefined): void {
  const pigment = mesh.getAttribute("pigment");
  for (let i = 0; i < pigment.count; i++) {
    const c = pick(i);
    if (c) pigment.setXYZ(i, c.r, c.g, c.b);
  }
}

// Columns gather at the front when even < 1, and thin out where the mantle hides the back.
function pelt(s: Sculpt, profile: readonly Section[], paint: Paint, sides: number, even: number,
  shape?: (p: Vector3, row: number, u: number, v: number, column: number) => void, side = 1): BufferGeometry {
  const surface = new Surface(), p = new Vector3();
  let previous: number[] = [];
  for (const [row, [y, rx, rz, z = 0, x = 0]] of profile.entries()) {
    const tip = rx === 0 && rz === 0;
    const ring = Array.from({ length: tip ? 1 : sides }, (_, j) => {
      const t = 2 * j / sides - 1, angle = Math.PI * (even * t + (1 - even) * t ** 3);
      const u = tip ? 0 : Math.sin(angle), v = tip ? 0 : Math.cos(angle);
      p.set(x + rx * u, y, z + rz * v);
      shape?.(p, row, u, v, j);
      return surface.point(side * p.x, p.y, p.z);
    });
    if (row) surface.join(previous, ring);
    previous = ring;
  }
  if (side < 0) surface.indices.reverse();
  return s.skin(surface, paint);
}

// Sections stay square to a bent path, so elbows, knuckles and claws keep their thickness.
function branch(s: Sculpt, path: readonly Node[], reference: Vector3, paint: Paint, sides: number, side = 1, tuft = -1): BufferGeometry {
  const surface = new Surface();
  const centre = path.map(([x, y, z]) => new Vector3(x, y, z));
  let previous: number[] = [];
  for (const [row, [, , , ra, rb]] of path.entries()) {
    const c = centre[row]!;
    const along = centre[Math.min(row + 1, path.length - 1)]!.clone().sub(centre[Math.max(row - 1, 0)]!).normalize();
    const ez = reference.clone().addScaledVector(along, -reference.dot(along)).normalize();
    const ex = new Vector3().crossVectors(along, ez);
    const ring = Array.from({ length: ra === 0 ? 1 : sides }, (_, j) => {
      const angle = 2 * Math.PI * j / sides, lock = row === tuft && j % 2 ? 1 : 0;
      const swell = 1 + .13 * lock;
      const p = c.clone().addScaledVector(ex, ra * swell * Math.sin(angle))
        .addScaledVector(ez, rb * swell * Math.cos(angle)).addScaledVector(along, .013 * lock);
      return surface.point(side * p.x, p.y, p.z);
    });
    if (row) surface.join(previous, ring);
    previous = ring;
  }
  if (side < 0) surface.indices.reverse();
  return s.skin(surface, paint);
}

// The undisplaced front of the head, used to seat the small plates of the widow's peak.
function forehead(x: number, y: number): number {
  const i = Math.max(1, hide.findIndex(([height]) => height >= y));
  const [y0, w0, d0, z0 = 0] = hide[i - 1]!, [y1, w1, d1, z1 = 0] = hide[i]!;
  const t = (y - y0) / (y1 - y0);
  return z0 + t * (z1 - z0) + (d0 + t * (d1 - d0)) * Math.sqrt(Math.max(0, 1 - (x / (w0 + t * (w1 - w0))) ** 2));
}

// The front of the finished skin at a point of the face, with its shading normal.
function touch(skin: BufferGeometry, x: number, y: number): { z: number; normal: Vector3 } {
  const at = skin.getAttribute("position"), light = skin.getAttribute("normal"), faces = skin.index!;
  const hit = { z: 0, normal: new Vector3(0, 0, 1) };
  for (let i = 0; i < faces.count; i += 3) {
    const a = faces.getX(i), b = faces.getX(i + 1), c = faces.getX(i + 2);
    const bx = at.getX(b) - at.getX(a), by = at.getY(b) - at.getY(a);
    const cx = at.getX(c) - at.getX(a), cy = at.getY(c) - at.getY(a);
    const area = bx * cy - by * cx;
    if (area < 1e-9) continue;
    const px = x - at.getX(a), py = y - at.getY(a);
    const v = (px * cy - py * cx) / area, w = (bx * py - by * px) / area, u = 1 - v - w;
    if (Math.min(u, v, w) < -1e-5) continue;
    const z = u * at.getZ(a) + v * at.getZ(b) + w * at.getZ(c);
    if (z <= hit.z) continue;
    hit.z = z;
    hit.normal.set(
      u * light.getX(a) + v * light.getX(b) + w * light.getX(c),
      u * light.getY(a) + v * light.getY(b) + w * light.getY(c),
      u * light.getZ(a) + v * light.getZ(b) + w * light.getZ(c)).normalize();
  }
  return hit;
}

function body(s: Sculpt): BufferGeometry {
  const skin = pelt(s, hide, tan, 26, .5, (p, row, u, v, j) => {
    const lock = j % 2, x = Math.abs(p.x);
    // Soft locks are pulled out of the skin itself, down the cheeks and the sides of the neck.
    if (row > 8 && row < 15) {
      const side = lock * ease(.45, .9, Math.abs(u)) * ease(-.6, -.2, v);
      p.x *= 1 + .024 * side;
      p.y -= .006 * side;
    }
    if (v <= 0) return;
    if (row === 7 || row === 8) {
      const bib = bump(x, .062) * (row === 8 ? 1 : lock);
      p.z += .01 * bib;
      if (row === 7) p.y -= .013 * bib;
    }
    if (p.y < .4) return;
    const y = p.y;
    p.z += .04 * bump(y - .441, .03) * bump(x, .05) + .014 * bump(y - .475, .035) * bump(x, .028)
      + .01 * bump(x - .098, .025) * bump(y - .482, .04)
      - .017 * bump(x - .058, .034) * bump(y - .485, .028);
  });
  // A wedge with a flat bridge, sunk into the end of the muzzle.
  pelt(s, [
    [.443, 0, 0, .205], [.447, .008, .007, .209], [.454, .016, .011, .21],
    [.462, .022, .012, .207], [.467, .018, .01, .202], [.471, 0, 0, .196],
  ], ["#4b3239", 5], 10, .8, (p, _, u) => { p.z -= .005 * u * u; });
  return skin;
}

// A shallow lens lies in the socket. A lid of the same fur laps over its rim and settles onto the face.
function eyes(s: Sculpt, d: number, skin: BufferGeometry): void {
  const at = new Vector3(.062 * d, .482, .139), rx = .0295, ry = .0275, depth = .0115, slant = .03;
  const close = s.eye([at.x, at.y, at.z], [rx, ry, depth], "amber", slant);
  const out = new Vector3(.932 * d, 0, -.362), up = new Vector3(-.141 * d, .921, -.363), normal = new Vector3(.333 * d, .389, .859);
  // The opening in lens radii. The upper lid rests lower than the full circle.
  const rim = (angle: number): number => .93 - .15 * Math.max(0, Math.sin(angle)) ** 2;
  const dome = (angle: number): number => depth * Math.sqrt(1 - rim(angle) ** 2);
  // Repeat the taper and slant of the lens in its tilted plane.
  const place = (angle: number, radius: number, height: number): Vector3 => {
    const u = radius * Math.cos(angle), k = Math.min(1, u * u);
    const rise = radius * Math.sin(angle) * (1 - .18 * k) + slant * u + .15 * k;
    return at.clone().addScaledVector(out, rx * u).addScaledVector(up, ry * rise).addScaledVector(normal, height);
  };

  const lid = new Surface(), sides = 14, settled: Vector3[] = [];
  let previous: number[] = [];
  for (const [row, reach] of [1.65, 1.28, .09, 0].entries()) {
    const ring = Array.from({ length: sides }, (_, j) => {
      const angle = 2 * Math.PI * j / sides, upper = Math.max(0, Math.sin(angle));
      if (row < 2) {
        const p = place(angle, reach, 0), hit = touch(skin, p.x, p.y);
        settled.push(hit.normal);
        return lid.point(p.x, p.y, hit.z + (row ? .0018 + .0035 * upper : .0003));
      }
      const p = place(angle, rim(angle) + reach, dome(angle) + (row === 2 ? .0022 + .0012 * upper : -.0008));
      return lid.point(p.x, p.y, row === 2 ? Math.max(p.z, touch(skin, p.x, p.y).z + .0015) : p.z);
    });
    if (row) lid.join(previous, ring);
    previous = ring;
  }
  if (d < 0) lid.indices.reverse();
  // Borrow the light of the face at the outer edge, so the lid has no visible border.
  const light = s.skin(lid, tan).getAttribute("normal"), n = new Vector3();
  settled.forEach((face, i) => {
    n.fromBufferAttribute(light, i).lerp(face, i < sides ? 1 : .4).normalize();
    light.setXYZ(i, n.x, n.y, n.z);
  });

  const lash = ([[2.9, 0], [2, .0026], [1.1, .0036], [.2, 0]] as const).map(([angle, r]): [number, number, number, number] => {
    const p = place(angle, rim(angle) + .01, dome(angle) + .0022);
    return [p.x, p.y, p.z, r];
  });
  s.curl(lash, "#3b2421", 5, close);
}

// Short fur rolls over the rim into a shallow, closed ear. A groove parts the rim from the inner fold.
// The rim sinks at the base, where the ear opens towards the cheek.
function ear(s: Sculpt, d: number): void {
  const facing = new Vector3(.36, .25, .9).normalize();
  const down = new Vector3(0, -1, 0).addScaledVector(facing, facing.y).normalize();
  const across = new Vector3().crossVectors(facing, down);
  const mesh = pelt(s, [
    [-.03, 0, 0], [-.024, .021, .021], [-.01, .034, .034], [.002, .038, .038], [.01, .0365, .0365],
    [.0125, .031, .031], [.005, .0255, .0255], [.004, .019, .019], [-.0015, .011, .011], [0, 0, 0],
  ], ["#625f6c", 26.109375], 14, 1, (p, row, u, v, j) => {
    const tuft = 1 + (row > 2 && row < 6 ? .045 * Math.sin(2.4 * j) : 0);
    const x = p.x * tuft * (1 - .1 * v), z = p.z * tuft * (v < 0 ? 1.05 : .94);
    let y = p.y;
    if (row === 4 || row === 5) y -= .008 * ease(.1, 1, v);
    if (row === 7) y += .0055 * ease(.1, .9, .55 * u - .8 * v);
    // Seat the ear in front of the crown plates, so none can pass through the bowl.
    p.set(.119, .562, .072).addScaledVector(across, x).addScaledVector(facing, y).addScaledVector(down, z);
  }, d);
  const inside = ["#6f6470", "#6a4a44", "#9a6a52", "#7c5043", "#5c3a38"].map(c => new Color(c));
  tint(mesh, i => inside[Math.floor((i - 1) / 14) - 4]);
}

function leg(s: Sculpt, d: number): void {
  s.limb([.077 * d, .236, 0], d, () => {
    pelt(s, [
      [0, 0, 0, .04, .08], [0, .044, .058, .04, .08], [.01, .049, .064, .039, .081],
      [.028, .0475, .058, .034, .081], [.048, .045, .048, .022, .08], [.085, .051, .053, .012, .078],
      [.13, .061, .066, .006, .074], [.18, .056, .066, .002, .07], [.222, 0, 0, 0, .07],
    ], tan, 14, .55, (p, row, _, v) => {
      if (row > 0 && row < 4 && v > .3) p.z += .005 * Math.cos(2 * Math.PI * (p.x - .081) / .028);
    }, d);
    for (let i = -1; i <= 1; i++) {
      const x = .081 + .027 * i, z = -.01 * Math.abs(i);
      branch(s, [
        [x, .023, .09 + z, 0, 0], [x, .021, .102 + z, .0085, .009],
        [x + .001 * i, .012, .116 + z, .006, .006], [x + .002 * i, .003, .127 + z, 0, 0],
      ], new Vector3(0, 1, 0), claw, 5, d);
    }
  });
}

// Each paw holds both bars, three fingers over the front and the thumb closing from below.
function arm(s: Sculpt, d: number): void {
  const grip = d > 0 ? new Vector3(.061, .227, .194) : new Vector3(.08, .178, .206);
  const elbow = .148 + .4 * grip.y;
  const { x, y, z } = grip;
  branch(s, [
    // Begin inside the neck, so the shoulder slopes out of it.
    [.094, .386, -.004, 0, 0], [.11, .362, .002, .035, .037], [.13, .312, .024, .042, .041],
    [.143, .27, .052, .035, .034], [.148, elbow, .084, .031, .031],
    [(.156 + x + .035) / 2, (elbow + y) / 2 - .004, (.084 + z - .03) / 2, .028, .029],
    [x + .035, y, z - .03, .023, .026], [x + .005, y, z - .023, .017, .034], [x - .024, y, z - .017, 0, 0],
  ], new Vector3(1, .3, 0), sleeve, 12, d, 3);

  // Work in the mirrored space of the paw: along the bars, and down across them.
  const along = new Vector3(.944, .33 * d, 0), down = new Vector3(.33 * d, -.944, 0);
  const digit = (offset: number, path: readonly (readonly [number, number, number])[]): void => {
    const mesh = branch(s, path.map(([across, forward, r]): Node => {
      const p = grip.clone().addScaledVector(along, offset).addScaledVector(down, across);
      return [p.x, p.y, p.z + forward, r, r];
    }), along, sleeve, 6, d);
    // The last ring and the tip become a short dark claw.
    const count = mesh.getAttribute("position").count, dark = new Color("#5a4c52");
    tint(mesh, i => i >= count - 7 ? dark : undefined);
  };
  for (let i = -1; i <= 1; i++) {
    digit(.0195 * i, [
      [-.03, -.022, 0], [-.042, -.006, .0105], [-.029, .019, .0115],
      [.003, .027, .0105], [.024, .022, .0075], [.036, .013, 0],
    ]);
  }
  digit(-.036, [[.026, -.02, 0], [.038, -.003, .0105], [.026, .02, .0105], [.008, .025, .007], [-.006, .022, 0]]);
}

// Flat halves meet along a hard ridge. The bevel falls below the next plate, so no edge can float.
const outline = [[.4, .5], [.5, .04], [.31, -.3], [0, -.5], [-.31, -.3], [-.5, .04], [-.4, .5]] as const;

function armour(s: Sculpt): void {
  const slate = new Surface(), elevation: number[] = [], tone: number[] = [];
  let seed = 0;

  // x runs across the plate and normal out of it. A positive turn swings the point towards x.
  function shard(center: Vector3, x: Vector3, normal: Vector3, width: number, height: number, turn = 0, curve = 0, ridge = .006): void {
    seed++;
    const rise = new Vector3().crossVectors(x, normal);
    const right = x.clone().multiplyScalar(Math.cos(turn)).addScaledVector(rise, Math.sin(turn));
    const up = rise.multiplyScalar(Math.cos(turn)).addScaledVector(x, -Math.sin(turn));
    const thick = Math.min(1, height / .078), shade = 1 + .13 * Math.sin(seed * 2.4);
    const chip = .035 * Math.sin(seed * 5.1), nick = .04 * Math.sin(seed * 3.7);
    const at = (u: number, v: number, drop: number, level: number): number => {
      const side = u + (v < -.4 ? nick : 0), y = v + (v < .2 && v > -.4 ? chip * Math.sign(u) : 0);
      const h = thick * (.012 - .018 * y + ridge * (1 - Math.min(1, 2 * Math.abs(u))) - drop) - curve * (side * width) ** 2;
      const p = center.clone().addScaledVector(right, side * width).addScaledVector(up, y * height).addScaledVector(normal, h);
      elevation.push(level);
      tone.push(shade);
      return slate.point(p.x, p.y, p.z);
    };
    const edge = outline.map(([u, v]) => at(u, v, .019, .04));
    const bevel = outline.map(([u, v]) => at(u * .87, v * .89, 0, .7));
    slate.join(edge, bevel, false);
    // Separate vertices on both sides of the ridge keep the two stone faces crisp.
    for (const half of [outline.slice(0, 4), outline.slice(3)]) {
      const top = at(0, .46, 0, .72);
      const face = half.map(([u, v]) => at(u * .87, v * .89, 0, u === 0 ? .7 : .92));
      for (let i = 0; i < 3; i++) slate.indices.push(top, face[i]!, face[i + 1]!);
    }
  }

  // An ember bed lies under the stone. Its front folds into the body as a dark lining.
  const bed = pelt(s, [
    [.112, 0, 0, -.1], [.12, .06, .045, -.105], [.145, .105, .085, -.078], [.19, .142, .122, -.05],
    [.245, .16, .142, -.036], [.305, .165, .15, -.03], [.365, .163, .151, -.026], [.425, .16, .15, -.022],
    [.48, .156, .147, -.019], [.53, .144, .138, -.017], [.572, .117, .117, -.015], [.6, .075, .08, -.014],
    [.613, 0, 0, -.013],
  ], ["#d9642c", 3], 20, 1, (p, _, __, v) => {
    if (v <= .35) return;
    const depth = (p.z + .02) / v, folded = p.z - .75 * depth * (v - .35);
    p.z = folded + (p.z - folded) * ease(.55, .59, p.y);
  });
  const place = bed.getAttribute("position");
  const lining = new Color("#392a30"), dim = new Color("#8c3519"), hot = new Color("#ee7c38"), flank = new Color("#5e3b2e");
  tint(bed, i => {
    const y = place.getY(i);
    if (y < .135 || (y < .565 && place.getZ(i) > 0)) return lining;
    // Beyond the last plates of the skirt the bed is shaded hide. Embers glow only between stones.
    const turn = Math.PI * (1 - Math.abs(((i - 1) % 20) / 10 - 1));
    if (y < .33 && turn > 1.5) return flank;
    return dim.clone().lerp(hot, (.5 + .5 * Math.sin(i * 2.4)) * (.55 + .45 * ease(.2, .4, y)));
  });

  // Height, half width, half depth, forward, upward slope, count, step, plate height.
  // Odd and even courses alternate, so each point falls over a joint in the course below.
  const courses = [
    [.158, .122, .104, -.068, -.55, 5, .475, .072], [.205, .152, .132, -.047, -.3, 6, .48, .078],
    [.256, .165, .148, -.036, -.1, 7, .48, .082], [.308, .169, .155, -.03, .02, 8, .474, .084],
    [.36, .168, .156, -.026, .05, 9, .47, .084], [.412, .165, .155, -.023, .07, 8, .5, .084],
    [.463, .162, .152, -.02, .13, 9, .475, .082], [.512, .154, .146, -.018, .33, 8, .5, .078],
    [.553, .135, .132, -.016, .78, 9, .48, .074],
  ] as const;
  const ring = (a: number, y: number, w: number, depth: number, z: number, slope: number, width: number, height: number, ridge?: number): void => {
    const x = new Vector3(Math.cos(a), 0, Math.sin(a));
    const normal = new Vector3(Math.sin(a), slope, -Math.cos(a)).normalize();
    shard(new Vector3(w * Math.sin(a), y, z - depth * Math.cos(a)), x, normal, width, height,
      .05 * Math.sin(seed * 4.3), .5 / (w * Math.hypot(1, slope)), ridge);
  };
  for (const [y, w, depth, z, slope, count, step, height] of courses) {
    for (let i = 0; i < count; i++) {
      const a = step * (i - (count - 1) / 2);
      ring(a, y + .003 * Math.sin(seed * 2.9), w, depth, z, slope, .92 * step * (w + depth) / 2, height);
    }
  }
  for (let i = 0; i < 7; i++) ring(Math.PI + i * 2 * Math.PI / 7, .59, .094, .097, -.014, 1.4, .079, .078, i ? .006 : .01);
  for (let i = 0; i < 4; i++) ring(Math.PI + i * Math.PI / 2, .61, .04, .043, -.013, 3.5, .061, .068, i ? .006 : .01);

  // Small plates step down from both temples and close in a ridged V between the eyes.
  const peak = (x: number, y: number, width: number, height: number, turn: number, ridge?: number): void => {
    const e = .01;
    const normal = new Vector3(
      (forehead(x - e, y) - forehead(x + e, y)) / (2 * e), (forehead(x, y - e) - forehead(x, y + e)) / (2 * e), 1).normalize();
    const across = new Vector3(-1, 0, 0).addScaledVector(normal, normal.x).normalize();
    shard(new Vector3(x, y, forehead(x, y)).addScaledVector(normal, .005), across, normal, width, height, turn, 2.5, ridge);
  };
  peak(0, .522, .04, .056, 0, .011);
  peak(0, .556, .054, .062, 0, .011);
  for (const d of [-1, 1]) {
    peak(.029 * d, .54, .036, .048, .3 * d);
    peak(.058 * d, .551, .037, .047, .24 * d);
    peak(.085 * d, .556, .035, .044, .12 * d);
    peak(.044 * d, .572, .046, .052, .16 * d);
  }

  // The skirt narrows onto the tail, leaving a soft tip beyond the last plate.
  const joint: [number, number, number] = [0, .161, -.112];
  const root = new Vector3(0, .176, -.115), back = new Vector3(0, -.45, -.893), lift = new Vector3(0, .893, -.45);
  const tail = [[0, 0, 0], [.02, .064, .044], [.06, .062, .042], [.1, .048, .034], [.14, .03, .023], [.168, .015, .013], [.18, 0, 0]] as const;
  s.limb(joint, 1, () => {
    branch(s, tail.map(([t, rx, rz]): Node => {
      const p = root.clone().addScaledVector(back, t);
      return [p.x, p.y, p.z, rx, rz];
    }), lift, ["#e0a679", 26.109375], 10);
  }, "wag");
  const start = slate.count;
  for (const [t, turn, rx, rz, width, height] of [
    [.058, -.55, .062, .042, .054, .062], [.058, .55, .062, .042, .054, .062], [.088, 0, .053, .037, .054, .06],
    [.112, -.6, .043, .031, .038, .05], [.112, .6, .043, .031, .038, .05], [.138, 0, .031, .024, .036, .048],
  ] as const) {
    const side = new Vector3(1, 0, 0);
    const normal = side.clone().multiplyScalar(Math.sin(turn)).addScaledVector(lift, Math.cos(turn)).normalize();
    const across = side.clone().multiplyScalar(Math.cos(turn)).addScaledVector(lift, -Math.sin(turn)).normalize();
    const center = root.clone().addScaledVector(back, t).addScaledVector(side, rx * Math.sin(turn)).addScaledVector(lift, rz * Math.cos(turn));
    shard(center, across, normal, width, height, 0, 6);
  }
  slate.joints.push({ start, end: slate.count, joint, swing: 1, motion: "wag" });

  // These stay outside the tail's joint range. Below each ear the mantle turns in to meet the cheek and
  // the shoulder. Two more plates close the skirt over the hip.
  for (const d of [-1, 1]) {
    ring(2.3 * d, .415, .196, .06, .002, .02, .048, .07);
    ring(2.3 * d, .458, .196, .06, .002, .04, .054, .076);
    ring(2.3 * d, .503, .188, .06, .002, .16, .052, .076);
    ring(1.42 * d, .158, .122, .104, -.068, -.55, .05, .07);
    ring(1.68 * d, .205, .152, .132, -.047, -.3, .06, .076);
  }

  // Red carries elevation for the ember and bevel shader. Green and blue vary the slate by plate.
  const facets = s.skin(slate, ["#676b7d", 26.03125]).getAttribute("pigment");
  for (let i = 0; i < elevation.length; i++) {
    facets.setXYZ(i, elevation[i]!, facets.getY(i) * tone[i]!, facets.getZ(i) * tone[i]!);
  }
}

// Two dark bars cross at the rivet. Daylight remains between the handles and inside the jaws.
function tongs(s: Sculpt): void {
  const lay = (p: Vector3): void => {
    const along = p.y, across = p.x;
    p.set(.944 * along + .33 * across, .206 + .33 * along - .944 * across, .199 - .08 * along + p.z);
  };
  for (const d of [-1, 1]) {
    s.loft([
      [-.19, 0, 0, 0, d * .019], [-.186, .011, .011, 0, d * .019], [-.11, .0135, .013, 0, d * .021],
      [.02, .0125, .0125, 0, d * .019], [.085, .013, .012, d * .005, d * .012], [.118, .017, .009, d * .008],
      [.15, .012, .011, d * .004, -d * .018], [.182, .011, .013, 0, -d * .014], [.2, 0, 0, 0, -d * .007],
    ], ["#70483a", 26.1875], 8, lay);
  }
  s.loft([
    [-.02, 0, 0], [-.018, .01, .01], [.018, .01, .01], [.022, .007, .007], [.024, 0, 0],
  ], ["#8d6350", 4], 8, p => {
    // Turn the pin to face forward through both bars.
    p.set(.111 + p.x, .245 - p.z, .19 + p.y);
  });
}

export function anvil(s: Sculpt): void {
  const skin = body(s);
  for (const d of [-1, 1]) {
    eyes(s, d, skin);
    ear(s, d);
    leg(s, d);
    arm(s, d);
  }
  armour(s);
  tongs(s);
}
