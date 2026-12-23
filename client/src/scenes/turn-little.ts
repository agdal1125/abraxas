import * as THREE from "three";
import { type Sculpt, Surface } from "./turn-rig";

type Finish = [string, number];
type Station = [x: number, y: number, z: number, width: number, depth: number];

const hill = (x: number, w: number, y: number, h: number): number => Math.exp(-((x / w) ** 2) - (y / h) ** 2);

// A closed skin between two poles.
function shell(rows: number, sides: number,
  place: (p: THREE.Vector3, row: number, u: number, v: number) => void, side = 1): Surface {
  const skin = new Surface(), p = new THREE.Vector3();
  let previous: number[] = [];
  for (let row = 0; row < rows; row++) {
    const tip = row === 0 || row === rows - 1;
    const ring = Array.from({ length: tip ? 1 : sides }, (_, j) => {
      const a = j * 2 * Math.PI / sides;
      place(p, row, tip ? 0 : Math.sin(a), tip ? 0 : Math.cos(a));
      return skin.point(side * p.x, p.y, p.z);
    });
    if (row) skin.join(previous, ring);
    previous = ring;
  }
  if (side < 0) skin.indices.reverse();
  return skin;
}

// Sweep a flattened section along a path. `out` is the side facing away from the body.
function bough(path: Station[], out: [number, number, number], sides: number, side = 1,
  shape?: (row: number, u: number, v: number) => [number, number]): Surface {
  const at = path.map(([x, y, z]) => new THREE.Vector3(x, y, z));
  const away = new THREE.Vector3(...out), t = new THREE.Vector3(), b = new THREE.Vector3(), n = new THREE.Vector3();
  return shell(path.length, sides, (p, row, u, v) => {
    const [, , , width, depth] = path[row]!;
    const [i, j] = shape ? shape(row, u, v) : [u, v];
    t.subVectors(at[Math.min(row + 1, at.length - 1)]!, at[Math.max(row - 1, 0)]!).normalize();
    b.crossVectors(t, away).normalize();
    n.crossVectors(b, t);
    p.copy(at[row]!).addScaledVector(b, width * i).addScaledVector(n, depth * j);
  }, side);
}

// Finish IDs cannot blend across a triangle. Split the skin along an edge loop and keep its shared normals.
function split(s: Sculpt, skin: Surface, paints: Finish[],
  pick: (x: number, y: number, z: number, vertex: number) => number): THREE.BufferGeometry[] {
  const whole = new THREE.BufferGeometry(), at = skin.vertices;
  whole.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
  whole.setIndex(skin.indices);
  whole.computeVertexNormals();
  const normal = whole.getAttribute("normal");
  return paints.map((paint, region) => {
    const part = new Surface(), used = new Map<number, number>();
    for (let i = 0; i < skin.indices.length; i += 3) {
      const face = skin.indices.slice(i, i + 3);
      const x = face.reduce((sum, k) => sum + at[3 * k]!, 0) / 3;
      const y = face.reduce((sum, k) => sum + at[3 * k + 1]!, 0) / 3;
      const z = face.reduce((sum, k) => sum + at[3 * k + 2]!, 0) / 3;
      if (pick(x, y, z, Math.min(...face)) !== region) continue;
      for (const k of face) {
        let copy = used.get(k);
        if (copy === undefined) {
          copy = part.point(at[3 * k]!, at[3 * k + 1]!, at[3 * k + 2]!);
          used.set(k, copy);
        }
        part.indices.push(copy);
      }
    }
    const mesh = s.skin(part, paint), lit = mesh.getAttribute("normal");
    for (const [from, to] of used) lit.setXYZ(to, normal.getX(from), normal.getY(from), normal.getZ(from));
    return mesh;
  });
}

function dye(mesh: THREE.BufferGeometry, tone: (p: THREE.Vector3, c: THREE.Color) => void): void {
  const pigment = mesh.getAttribute("pigment"), position = mesh.getAttribute("position");
  const p = new THREE.Vector3(), c = new THREE.Color();
  for (let i = 0; i < position.count; i++) {
    p.set(position.getX(i), position.getY(i), position.getZ(i));
    c.setRGB(pigment.getX(i), pigment.getY(i), pigment.getZ(i));
    tone(p, c);
    pigment.setXYZ(i, c.r, c.g, c.b);
  }
}

const sage = "#8dab9b";
const pink: Finish = ["#e79a9c", 27.375];
// Slightly over white, so the underside of the face stays milky in the violet shade.
const cream = new THREE.Color().setRGB(1.06, .92, .74);
const moss = new THREE.Color(sage);

// A broad milk-coloured mask. The sage forehead dips between the eyes to meet the nose.
function coat(p: THREE.Vector3, c: THREE.Color): void {
  const x = Math.abs(p.x), y = p.y + .02 * Math.exp(-((x / .032) ** 2));
  const edge = ((x / .191) ** 2.6 + (Math.abs(y - .183) / .125) ** 2.6) ** (1 / 2.6);
  const front = THREE.MathUtils.smoothstep(p.z, 0, .06);
  c.lerp(cream, front * (1 - THREE.MathUtils.smoothstep(edge, .84, 1.13)));
  const socket = front * hill(x - .075, .032, p.y - .305, .03);
  const whorl = Math.exp(-((Math.hypot(x, p.z + .02) / .05) ** 2)) * THREE.MathUtils.smoothstep(p.y, .42, .47);
  c.multiplyScalar(1 - .2 * socket - .24 * whorl);
}

// A settled, low-slung seed. Soft muzzle, full cheeks and a dimple at the root of the shoot.
// `angle` climbs from the belly to the crown, u and v point right and forward.
function pelt(p: THREE.Vector3, angle: number, u: number, v: number): THREE.Vector3 {
  const c = Math.cos(angle), r = Math.max(0, Math.sin(angle)) ** .94 * (1 + .03 * c);
  p.set(.2235 * r * u, .262 - .229 * c, .207 * r * v);
  const x = Math.abs(p.x), y = p.y;
  if (v > 0) {
    const cheek = .015 * hill(x - .118, .052, y - .25, .05);
    p.x += cheek * u;
    p.z += cheek * v + Math.min(1, 3 * v) * (.027 * hill(x, .056, y - .262, .044)
      - .008 * hill(x - .078, .03, y - .306, .028) + .009 * hill(x, .13, y - .375, .06)
      // The coat itself carries the forearm as a low swell and closes over the wrist.
      + .011 * hill(x - .078, .034, y - .222, .025));
  } else p.z -= .014 * v * v * Math.exp(-(((y - .16) / .07) ** 2));
  if (c < 0) p.y -= .011 * Math.exp(-((r / .16) ** 2));
  p.z -= .014;
  return p;
}

// Height of the underside of the belly above a point on the ground.
function belly(x: number, z: number): number {
  const r = Math.hypot(x / .2235, (z + .014) / .207);
  let low = 0, high = Math.PI / 2;
  for (let i = 0; i < 24; i++) {
    const angle = (low + high) / 2;
    if (Math.sin(angle) ** .94 * (1 + .03 * Math.cos(angle)) < r) low = angle;
    else high = angle;
  }
  return .262 - .229 * Math.cos(low);
}

// Ease a point forward until it clears the coat. Moving only in z keeps it in place under the inner-ear tint.
function clearCoat(p: THREE.Vector3, gap: number): void {
  const angle = Math.acos(THREE.MathUtils.clamp((.262 - p.y) / .229, -1, 1));
  const a = Math.atan2(p.x / .2235, (p.z + .014) / .207);
  const q = pelt(new THREE.Vector3(), angle, Math.sin(a), Math.cos(a));
  // The floor on the slope keeps the top of the ear, level with the crown, from counting as buried.
  const short = gap - (Math.hypot(p.x, p.z + .014) - Math.hypot(q.x, q.z + .014)) * Math.max(.3, Math.sin(angle));
  p.z += .5 * (short + Math.hypot(short, .004)) / .65;
}

export function sprout(s: Sculpt): void {
  // Body and ears are one skin. A vertex buried in another part bakes to black and bleeds along its triangles,
  // so the ears grow out of openings in the coat, and small rings hold the contact shade around each ankle.
  const slices = [0, 6, 20, 34, 46, 57, 67, 73, 78, 83, 88, 93, 99, 105, 111, 117, 123, 129, 135, 141, 148, 156, 165, 173, 180];
  const sides = 56, body = new Surface(), p = new THREE.Vector3();
  const rings = slices.map((slice, row) => {
    const tip = row === 0 || row === slices.length - 1;
    return Array.from({ length: tip ? 1 : sides }, (_, j) => {
      const t = Math.min(j, sides - j) * 2 * Math.PI / sides, side = j > sides / 2 ? -1 : 1;
      // Columns gather towards the face.
      let a = t - .35 * Math.sin(t), angle = slice * Math.PI / 180;
      const across = (Math.min(j, sides - j) - 11) / 4, up = (row - 17.5) / 2.5;
      if (Math.max(Math.abs(across), Math.abs(up)) === 1) {
        // Round the rectangular opening in the grid into an oval ear root.
        a = (53.7 + 22.9 * across * Math.sqrt(1 - up * up / 2)) * Math.PI / 180;
        angle = (132.5 + 15.5 * up * Math.sqrt(1 - across * across / 2)) * Math.PI / 180;
      }
      pelt(p, angle, tip ? 0 : side * Math.sin(a), tip ? 0 : Math.cos(a));
      return body.point(p.x, p.y, p.z);
    });
  });
  for (let row = 0; row < rings.length - 1; row++) {
    const lower = rings[row]!, upper = rings[row + 1]!;
    for (let j = 0; j < sides; j++) {
      const column = Math.min(j, sides - 1 - j), next = (j + 1) % sides;
      if (row >= 15 && row < 20 && column >= 7 && column < 15) continue;
      if (row >= 1 && row < 3 && column >= 8 && column < 20) continue;
      body.join([lower[j] ?? lower[0]!, lower[next] ?? lower[0]!], [upper[j] ?? upper[0]!, upper[next] ?? upper[0]!], false);
    }
  }
  // Walk around an opening, anticlockwise from its lower front corner on the right-hand side.
  const opening = (d: number, bottom: number, top: number, front: number, back: number): number[] => {
    const at = (row: number, column: number): number => rings[row]![d > 0 ? column : sides - column]!;
    const loop: number[] = [];
    for (let j = front; j < back; j++) loop.push(at(bottom, j));
    for (let i = bottom; i < top; i++) loop.push(at(i, back));
    for (let j = back; j > front; j--) loop.push(at(top, j));
    for (let i = top; i > bottom; i--) loop.push(at(i, front));
    return loop;
  };
  const onRight = (vertex: number): THREE.Vector3 =>
    new THREE.Vector3(Math.abs(body.vertices[3 * vertex]!), body.vertices[3 * vertex + 1]!, body.vertices[3 * vertex + 2]!);

  // A thick furred rim, heavier above and outside, opening down towards the cheek. The last column clears the coat.
  const cup = [
    [.01, .058, .063, .009], [.022, .052, .058, .011], [.027, .044, .051, .0115], [.021, .038, .045, .007],
    [.008, .031, .038, 0], [.003, .019, .023, 0], [.001, 0, 0, 0],
  ] as const;
  const cups: [number, number][] = [];
  for (const d of [-1, 1]) {
    const firstFace = body.indices.length;
    const root = opening(d, 15, 20, 7, 15), from = root.map(onRight);
    const bowl = cup.map(([axis, rx, rz, gap], row) => Array.from({ length: rx ? root.length : 1 }, (_, k) => {
      const t = (k - 4) * 2 * Math.PI / root.length, u = Math.sin(t), v = Math.cos(t);
      const lobe = 1 + .1 * Math.max(0, -v) * (1 + .5 * u) + .05 * Math.max(0, u) - .08 * Math.max(0, v) ** 2;
      const x = rx * u * lobe, z = rz * v * lobe, edge = x - .18 * z;
      // Only the lip falls back towards the cheek. The floor stays full, within the depth the inner-ear finish tints.
      const fall = !rx ? 0 : row < 4 ? .012 : row === 4 ? .006 : .001;
      const open = fall * Math.max(0, v) ** 2 - (rx ? .005 * Math.max(0, -v) * Math.max(0, u) : 0);
      const point = new THREE.Vector3(.162 + edge, .43 - z + .051 * edge, .067 + axis - open - .405 * edge + .24 * z);
      if (gap) clearCoat(point, gap);
      return point;
    }));
    // The back of the ear flares out of the coat and arrives at the rim along the axis of the cup.
    const neck = ([[.3, .001], [.58, .004], [.82, .007]] as const).map(([t, gap]) => from.map((start, k) => {
      const end = bowl[0]![k]!;
      const bend = end.clone().addScaledVector(new THREE.Vector3(.367, .218, .907), -.4 * start.distanceTo(end));
      const point = start.clone().lerp(bend, t).lerp(bend.clone().lerp(end, t), t);
      clearCoat(point, gap);
      return point;
    }));
    let previous = root;
    for (const [row, ring] of [...neck, ...bowl].entries()) {
      if (row === neck.length) cups.push([body.count, Infinity]);
      const next = ring.map(point => body.point(d * point.x, point.y, point.z));
      body.join(previous, next);
      previous = next;
    }
    cups[cups.length - 1]![1] = body.count;

    // Concentric rings under the hip keep the contact shade round, close to the ankle and off the belly.
    let edge = opening(d, 1, 3, 8, 20);
    const turns = edge.map((vertex, k) => {
      const at = onRight(vertex), start = 2.44;
      const angle = start + THREE.MathUtils.euclideanModulo(Math.atan2(at.z - .007, at.x - .072) - start, 2 * Math.PI);
      // Even out the spacing, since the columns converge under the belly.
      return .5 * (angle + 3.44 + (k - 6) * 2 * Math.PI / edge.length);
    });
    for (const radius of [.036, .022, 0]) {
      const ring = (radius ? turns : [0]).map(turn => {
        const x = .072 + radius * Math.cos(turn), z = .007 + 1.08 * radius * Math.sin(turn);
        return body.point(d * x, belly(x, z), z);
      });
      body.join(edge, ring);
      edge = ring;
    }
    if (d < 0) {
      const mirrored = body.indices.splice(firstFace).reverse();
      body.indices.push(...mirrored);
    }
  }
  // The front is dyed per vertex. The back, and a patch on each flank, keep the finish that carries the stars.
  // Finish 27 paints its own bib, so its edge must stay clear of the belly.
  const starred = (x: number, y: number, z: number): boolean => Math.abs(x) > .13 && y > .095 && y < .17 && z < .115;
  const grid = rings[rings.length - 1]![0]!;
  for (const mesh of split(s, body, [[sage, 27], [sage, 27.25], ["#93b1a1", 27.125]], (x, y, z, vertex) => {
    if (cups.some(([start, end]) => vertex >= start && vertex < end)) return 2;
    return (vertex > grid && y > .3) || (z > .03 && !starred(x, y, z)) ? 1 : 0;
  })) dye(mesh, coat);

  for (const d of [-1, 1]) {
    s.eye([.075 * d, .302, .178], [.0205, .0235, .013], "onyx", -.08);

    s.limb([.062 * d, .102, 0], d, () => {
      // A narrow furred ankle runs into one flat paw. The toes are only a ripple in its front edge.
      // Two rings follow the slope of the belly, one just below the coat and one well inside it.
      // The ankle then crosses the coat at the same height all round, without a jagged dark edge.
      const slab = [
        [0, 0, 0, .02], [0, .024, .031, .02], [.007, .0285, .037, .021], [.016, .028, .036, .019],
        [.028, .0255, .031, .013], [-.004, .026, .029, .006], [.02, .029, .031, .002], [.09, .03, .032, -.002], [.108, 0, 0, 0],
      ] as const;
      const foot = shell(slab.length, 20, (p, row, u, v) => {
        const [y, rx, rz, z] = slab[row]!;
        const toes = row < 4 ? .0035 * Math.max(0, v) * Math.cos(2 * Math.PI * rx * u / .022) : 0;
        const depth = z + rz * v + toes, x = .071 + rx * u + .147 * depth;
        p.set(x, row === 5 || row === 6 ? belly(x, depth) + y : y, depth);
      }, d);
      dye(s.skin(foot, pink), (p, c) => { c.lerp(moss, THREE.MathUtils.smoothstep(p.y - .16 * p.z, .016, .034)); });
    });

    // A grooming pose. The forearm is part of the coat, so only the pink paw surfaces from the down.
    s.skin(bough([
      [.062, .235, .187, 0, 0], [.055, .238, .193, .0105, .0105], [.047, .2425, .2035, .0145, .0118],
      [.039, .247, .2085, .014, .0099], [.033, .25, .211, .0098, .0067], [.03, .2515, .211, 0, 0],
    ], [.3, .1, .95], 12, d), pink);
    // Three short fingers curl over the muzzle. The middle one leads, so the tips form one rounded edge.
    for (const i of [-1, 0, 1]) {
      const back = .0022 * Math.abs(i);
      s.skin(bough(([
        [.045, .2435, .2055, 0, 0, .006], [.04, .2465, .2095, .0053, .0051, .0068],
        [.032, .251, .2137, .0055, .0053, .0078], [.0262, .2535, .2132, .0042, .0042, .0076], [.0238, .254, .2105, 0, 0, .0074],
      ] as const).map(([x, y, z, width, depth, fan]): Station =>
        [x + .42 * fan * i + back, y + .9 * fan * i - .5 * back, z, width, depth]), [.2, 0, .98], 8, d), pink);
    }

    for (let i = -1; i <= 1; i++) {
      s.curl([[.1 * d, .264 + i * .008, .176, .0015], [.175 * d, .269 + i * .015, .168, .0009],
        [.242 * d, .254 + i * .028, .135, 0]], "#efe3cf", 4);
    }
  }
  // Wide at the bridge, narrowing to the lip. It rests on the muzzle instead of hanging off it.
  s.loft([
    [.271, 0, 0], [.2765, .0075, .008], [.284, .0135, .0115],
    [.291, .0145, .011], [.2955, .0085, .007], [.297, 0, 0],
  ], pink, 14, p => { p.z += .214 - .27 * (p.y - .284); });

  // The tail falls from the rump, then winds in on itself with a thinning tip.
  const tail: Station[] = [[-.012, .158, -.168, 0, 0]];
  for (let k = 0; k <= 10; k++) {
    const t = k / 10, a = (200 + 330 * t) * Math.PI / 180, r = .034 * (1 - .62 * t);
    const thick = .026 * (1 - .58 * t * t);
    tail.push([.014 + r * Math.cos(a), .128 + r * Math.sin(a),
      -.2 - .028 * THREE.MathUtils.smoothstep(t, 0, .4) - .01 * t, thick, thick * .95]);
  }
  tail.push([.001, .121, -.238, 0, 0]);
  s.skin(bough(tail, [0, 0, -1], 12), [sage, 27.25]);

  s.limb([0, .474, -.025], 1, () => {
    s.curl([[0, .459, -.025, .0085], [0, .5, -.024, .0065], [-.002, .539, -.021, .0048], [-.002, .545, -.021, 0]], "#75825a", 8);
    // Paddle-shaped seed leaves. Thick along the keel, thin at the edge, with a drooping round tip.
    const blade = [
      [0, 0, 0], [.07, .005, .0038], [.2, .0145, .0046], [.38, .0235, .005],
      [.57, .0272, .0046], [.76, .0245, .0036], [.91, .0145, .0024], [1, 0, 0],
    ] as const;
    for (const d of [-1, 1]) {
      const reach = d > 0 ? .087 : .096, rise = d > 0 ? .084 : .073;
      s.skin(shell(blade.length, 16, (p, row, u, v) => {
        const [t, width, thick] = blade[row]!;
        const across = width * u, fold = .24 * Math.abs(across) + thick * v;
        const x = .001 + reach * t, y = .536 + rise * t - .027 * t * t;
        const vein = Math.sin(Math.PI * THREE.MathUtils.clamp((y - .525 + x) * 5.4, 0, 1));
        p.set(x - .3 * fold, y - .59 * across + .77 * fold, -.021 + .008 * vein + .81 * across + .56 * fold);
      }, d), ["#a3a978", 27.5]);
    }
  }, "lean");
}

const water: Finish = ["#85c7e4", 16.25];

export function drop(s: Sculpt): void {
  const skin = new Surface(), bell: number[] = [];
  // Each lobe of the skirt shares both radial seams with its neighbours. The narrow inner ring closes the underside.
  // Finish 16 fixes the chest star at x -.036, y + .28z = .231, right on a front seam.
  // The two front seams hang lower, so the whole star lies on unbroken skin above the fork.
  const hang = (i: number): number => .012 + .022 * THREE.MathUtils.smoothstep(Math.cos((i - .5) * Math.PI / 4), .3, .9);
  const cuts = Array.from({ length: 8 }, (_, i) => {
    const a = (i - .5) * Math.PI / 4;
    return Array.from({ length: 5 }, (_, j) => {
      const r = .021 + .021 * j;
      return skin.point(r * Math.sin(a), .186 + (.022 - hang(i)) * (j / 4) ** 2, r * Math.cos(a));
    });
  });
  skin.join([skin.point(0, .182, 0)], cuts.map(row => row[0]!));
  const tips = [
    [.078, .14, -.008], [.09, .158, .01], [.112, .172, -.008], [.094, .156, .008],
    [.082, .138, .007], [.1, .16, -.01], [.108, .17, .012], [.086, .155, -.006],
  ] as const;
  for (const [i, [y, r, side]] of tips.entries()) {
    const a = i * Math.PI / 4, u = Math.sin(a), v = Math.cos(a);
    const x = r * u + side * v, z = r * v - side * u;
    const joint: [number, number, number] = [.071 * u, .196, .071 * v];
    const swing = -.68 * u + (i % 2 ? .194 : -.221);
    const start = skin.count;
    let lower = [skin.point(x, y, z)];
    // Each arm thins to a thread of water, then fills into a heavy drop that has not fallen yet.
    for (const [t, width, depth, tilt] of [
      [.045, .0108, .0108, 0], [.12, .0168, .0168, 0], [.2, .0166, .0166, 0],
      [.28, .0118, .0118, .08], [.34, .0094, .0098, .2], [.42, .0152, .0158, .38],
      [.54, .021, .0222, .55], [.68, .0248, .0268, .6], [.8, .0262, .0305, .48], [.9, .0265, .034, .3],
    ] as const) {
      const ring = Array.from({ length: 15 }, (_, j) => {
        const angle = (j - 3) * 2 * Math.PI / 15;
        // The underside is flatter than the rounded outer face.
        const across = depth * Math.cos(angle) * (t > .4 && Math.cos(angle) < 0 ? .8 : 1);
        const radial = r + (.066 - r) * t ** 1.6 + across;
        const along = side * (1 - t) + Math.sin(angle) * width;
        return skin.point(u * radial + v * along, y + (.198 - y) * t + tilt * across, v * radial - u * along);
      });
      skin.join(lower, ring);
      lower = ring;
    }
    skin.joints.push({ start, end: skin.count, joint, swing, motion: "lean" });
    const left = cuts[i]!, right = cuts[(i + 1) % 8]!;
    const outer = [left[4]!];
    for (let j = 1; j < 6; j++) {
      const b = a + (j - 3) * Math.PI / 24;
      const radius = .108 + .008 * Math.sin(j * Math.PI / 6);
      // Points beside a seam follow it down, rounding the web between two arms.
      const web = j === 1 ? hang(i) : j === 5 ? hang(i + 1) : 0;
      outer.push(skin.point(radius * Math.sin(b), .206 - .24 * web, radius * Math.cos(b)));
    }
    bell.push(...outer);
    skin.join(lower, [...outer, ...right.slice().reverse(), ...left.slice(0, 4)]);
  }

  // A slim stem under one brimming head, fullest at cheek height like water about to spill.
  let previous = bell;
  for (const [y, rx, rz, z] of [
    [.224, .104, .097, 0], [.24, .093, .086, 0], [.254, .082, .076, 0], [.266, .077, .072, .001],
    [.272, .102, .095, .003], [.28, .132, .123, .005], [.297, .161, .15, .006],
    // Closer rows at eye height carry the lower lids.
    [.322, .186, .173, .006], [.348, .2012, .1873, .005], [.371, .2092, .1948, .004], [.394, .2135, .1989, .0025],
    [.422, .2145, .2, .001], [.454, .209, .195, -.002], [.487, .197, .184, -.004],
    [.518, .179, .167, -.006], [.546, .155, .145, -.007], [.57, .126, .118, -.008],
    [.589, .092, .086, -.008], [.602, .06, .056, -.009], [.609, .03, .028, -.009], [.611, 0, 0, -.009],
  ] as const) {
    const ring = Array.from({ length: rx ? 48 : 1 }, (_, j) => {
      const a = (j - 3) * Math.PI / 24, u = Math.sin(a), v = Math.cos(a), x = Math.abs(rx * u);
      // Cheeks and brow swell around shallow sockets. The back of the head carries its own weight.
      const swell = v > 0 ? Math.min(1, 4 * v) * (.013 * hill(x - .112, .05, y - .362, .042)
        + .008 * hill(x, .045, y - .365, .03) - .006 * hill(x - .068, .03, y - .395, .03)
        // The lens tips upwards, so a soft lid rises to meet its lower edge.
        + .005 * hill(x - .066, .036, y - .366, .017) + .007 * hill(x, .12, y - .5, .06)) : .008 * v * v * Math.exp(-(((y - .44) / .07) ** 2));
      return skin.point((rx + swell) * u, y, z + (rz + swell) * v);
    });
    skin.join(previous, ring);
    previous = ring;
  }
  skin.relax(.172, 1);
  s.skin(skin, ["#6da5ca", 16]);

  for (const d of [-1, 1]) {
    // A shallow lens, seated in the head with its rim just under the skin.
    s.eye([.066 * d, .39, .189], [.021, .0253, .0115], "azure");
    // A plump jelly ear, full and round behind with a shallow dish in front. The root flares where it leaves the crown.
    s.skin(bough([
      [.108, .516, 0, 0, 0], [.116, .528, 0, .033, .034], [.128, .545, .001, .042, .043],
      [.1365, .5575, .002, .0435, .0405], [.144, .569, .002, .0428, .0365], [.1515, .5825, .0015, .0442, .036],
      [.1585, .5955, 0, .043, .035], [.1645, .607, -.002, .038, .0325], [.1695, .617, -.0045, .0305, .0275],
      [.1735, .6255, -.007, .0205, .0195], [.176, .631, -.009, .0108, .0108], [.177, .6335, -.01, 0, 0],
    ], [0, 0, 1], 24, d, (row, u, v) => {
      // Fade the dish at both ends, so neither the root nor the tip forms a shelf.
      const cup = THREE.MathUtils.clamp(Math.min((row - 4) / 2, (10 - row) / 3), 0, 1);
      const dish = v > 0 ? (.3 + .28 * cup) * v ** 3 : 0;
      return [u * (u > 0 ? 1.09 : .93), v - dish];
    }), ["#a1d1f5", 16.125]);

    s.limb([.079 * d, .254, .016], -.58 * d, () => {
      // Short flippers drift outwards, broad past the elbow and flat at the tip.
      s.skin(bough([
        [.064, .256, .012, 0, 0], [.076, .25, .016, .017, .017], [.096, .239, .024, .0245, .022],
        [.118, .223, .034, .028, .0225], [.138, .205, .043, .0285, .02], [.155, .187, .049, .025, .016],
        [.166, .174, .052, .0155, .01], [.1715, .167, .053, 0, 0],
      ], [0, 0, 1], 16, d), water);
    }, "lean");
  }
}
