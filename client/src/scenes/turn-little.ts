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
  pick: (triangle: number, vertex: number) => number): THREE.BufferGeometry[] {
  const whole = new THREE.BufferGeometry(), at = skin.vertices;
  whole.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
  whole.setIndex(skin.indices);
  whole.computeVertexNormals();
  const normal = whole.getAttribute("normal");
  return paints.map((paint, region) => {
    const part = new Surface(), used = new Map<number, number>();
    for (let i = 0; i < skin.indices.length; i += 3) {
      const face = skin.indices.slice(i, i + 3);
      if (pick(i / 3, Math.min(...face)) !== region) continue;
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

function dye(mesh: THREE.BufferGeometry, tone: (p: THREE.Vector3, c: THREE.Color, vertex: number) => void): void {
  const pigment = mesh.getAttribute("pigment"), position = mesh.getAttribute("position");
  const p = new THREE.Vector3(), c = new THREE.Color();
  for (let i = 0; i < position.count; i++) {
    p.set(position.getX(i), position.getY(i), position.getZ(i));
    c.setRGB(pigment.getX(i), pigment.getY(i), pigment.getZ(i));
    tone(p, c, i);
    pigment.setXYZ(i, c.r, c.g, c.b);
  }
}

// A plain oval eye. Sculpt.eye lifts both corners of its lens, which turns a small dot into a wedge.
// The default tilt and lid height match Sculpt.eye, so the shader closes this lens along the same axis.
// The shader's axis is fixed. For another tilt, scale the lid until both halves meet as seen from 24° above,
// midway between the close camera and the village one.
function button(s: Sculpt, at: [number, number, number], radii: [number, number, number], d: number, iris: number,
  tilt = .4): void {
  const rows = 12, local: [number, number][] = [], [rx, ry, rz] = radii;
  const across = new THREE.Vector3(1, 0, 0), up = new THREE.Vector3(0, 1, 0), centre = new THREE.Vector3(...at);
  const lens = s.skin(shell(rows, 20, (p, row, u, v) => {
    const a = row * Math.PI / (rows - 1), x = Math.sin(a) * u, y = -Math.cos(a);
    local.push([x, y]);
    p.set(rx * x, ry * y, rz * Math.sin(a) * v).applyAxisAngle(across, -tilt).applyAxisAngle(up, .37).add(centre);
  }, d), ["#ffffff", iris]);
  const pigment = lens.getAttribute("pigment"), lid = ry * (.9237 * Math.cos(tilt) + .3834 * Math.sin(tilt));
  for (const [i, [x, y]] of local.entries()) pigment.setXYZ(i, .5 + .5 * d * x, .5 + .5 * y / (1 - .18 * x * x), lid);
}

// Read a table of stations at a fractional row, along a smooth curve through its entries.
function between(table: readonly (readonly number[])[], at: number): number[] {
  const last = table.length - 1, i = Math.min(Math.floor(at), last - 1), t = at - i;
  const before = table[Math.max(i - 1, 0)]!, after = table[Math.min(i + 2, last)]!, next = table[i + 1]!;
  return table[i]!.map((from, k) => {
    const to = next[k]!, leave = (to - before[k]!) / 2, arrive = (after[k]! - from) / 2;
    return from + t * (leave + t * (3 * (to - from) - 2 * leave - arrive + t * (2 * (from - to) + leave + arrive)));
  });
}

const fur: Finish = ["#96b296", 27.25];
const pink: Finish = ["#dc98a0", 27.375];
// The down shader warms its pigment, so a cream without pink starts almost even in red and green.
const cream = new THREE.Color().setRGB(1.02, .99, .76);
const milky = new THREE.Color().setRGB(1.04, 1.012, .805);
const fold = new THREE.Color().setRGB(.88, .82, .58);
// The shoot never catches the key light from behind or below, and the warm bounce turns olive to brown there.
// These greens are deeper than the lit side, so both sides read as the same leaf.
const sap = new THREE.Color().setRGB(.2, .52, .17);
const moss = new THREE.Color().setRGB(.17, .25, .07);

// Azimuths where the cream mask starts to round off and where it ends on the flank, measured from the front.
const cheek = 46 * Math.PI / 180, flank = 73.4 * Math.PI / 180;

// Upper edge of the cream mask in front of the cheek. It runs level under the eyes and dips to the nose.
const brim = (x: number): number => .284 - .01 * Math.exp(-((x / .035) ** 2));

// Coordinates of the mask. It is a level band up to the cheek (u = 0), closed by an oval end.
// v is 1 on the upper edge and -1 on the lower one.
const patch = (azimuth: number, y: number, top: number): [u: number, v: number] =>
  [Math.max(0, (azimuth - cheek) / (flank - cheek)), (y - .173) / (y > .173 ? top - .173 : .108)];

// 1 on the outline of the mask, less inside it.
const girth = (u: number, v: number): number => (u ** 2.3 + Math.abs(v) ** 2.3) ** (1 / 2.3);

// Draw the square corners of the grid in towards the mask until its rows and columns follow the oval.
// The edge of the colour then runs along the mesh all the way round. The pull fades out on both sides.
function tuck(azimuth: number, angle: number): [azimuth: number, angle: number] {
  const { smoothstep } = THREE.MathUtils;
  const [u, v] = patch(azimuth, .262 - .229 * Math.cos(angle), .284), square = Math.max(u, Math.abs(v));
  if (!u) return [azimuth, angle];
  const weight = smoothstep(square, .35, .9) * (1 - smoothstep(square, 1.1, 1.75));
  const pull = 1 - weight * (1 - square / girth(u, v));
  const y = .173 + v * pull * (v > 0 ? .111 : .108);
  return [cheek + (flank - cheek) * u * pull, Math.acos((.262 - y) / .229)];
}

// Distance from the axis of the forearm, between the paw (.048, .2433) and the elbow (.133, .2305).
function reach(x: number, y: number): number {
  const t = THREE.MathUtils.clamp(((x - .048) * .085 - (y - .2433) * .0128) / .007389, 0, 1);
  return Math.hypot(x - .048 - .085 * t, y - .2433 + .0128 * t);
}

function coat(p: THREE.Vector3, c: THREE.Color): void {
  const { smoothstep } = THREE.MathUtils;
  const x = Math.abs(p.x), azimuth = Math.atan2(x / .2235, (p.z + .014) / .207);
  // One close pair of edge loops runs right round the mask. The step fits between them,
  // so the cream fades into the green across one even band of triangles, about as wide as the pile is deep.
  const mask = 1 - smoothstep(girth(...patch(azimuth, p.y, brim(x))), .965, 1.035);
  c.lerp(cream, mask);
  // Shade close around the forearm only. The cream stays clean up to the brim, and the elbow melts into it.
  c.lerp(fold, .32 * mask * (1 - smoothstep(reach(x, p.y), .014, .031)) * (1 - .9 * smoothstep(x, .1, .14)));
  const whorl = Math.exp(-((Math.hypot(x, p.z + .02) / .05) ** 2)) * smoothstep(p.y, .42, .47);
  c.multiplyScalar(1 - .24 * whorl);
}

// One round, plush seed. The face is barely raised; only a dimple under the shoot breaks the ball.
// `angle` climbs from the belly to the crown, u and v point right and forward.
function pelt(p: THREE.Vector3, angle: number, u: number, v: number): THREE.Vector3 {
  const c = Math.cos(angle), r = Math.max(0, Math.sin(angle)) ** .94 * (1 + .03 * c);
  p.set(.2235 * r * u, .262 - .229 * c, .207 * r * v);
  const x = Math.abs(p.x), y = p.y;
  if (v > 0) {
    const swell = Math.min(1, 3 * v) * .007 * hill(x - .11, .06, y - .255, .06);
    p.x += swell * u;
    // A low muzzle over a fuller chest keeps the profile a ball instead of a point.
    p.z += swell * v + Math.min(1, 3 * v) * .004 * hill(x, .06, y - .275, .04)
      + .006 * v * v * Math.exp(-(((y - .15) / .06) ** 2));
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

// A point above the front of the coat, measured along its normal.
function above(x: number, y: number, lift: number): THREE.Vector3 {
  const angle = Math.acos((.262 - y) / .229);
  const u = x / (.2235 * Math.sin(angle) ** .94 * (1 + .03 * Math.cos(angle)));
  const p = pelt(new THREE.Vector3(), angle, u, Math.sqrt(1 - u * u));
  const out = new THREE.Vector3(p.x / .05, (p.y - .262) / .0524, (p.z + .014) / .0428).normalize();
  return p.addScaledVector(out, lift);
}

// Paw, wrist, forearm and elbow. The root is tucked in under the paw and spreads into the down towards the elbow.
const forearm: readonly (readonly [x: number, half: number, lift: number, root: number])[] = [
  [.0445, .0142, .018, .82], [.0492, .0162, .0222, .82], [.0548, .0163, .0224, .83], [.0605, .0145, .0197, .87],
  [.068, .0163, .0206, .92], [.081, .0191, .0217, .95], [.096, .0202, .0208, .99], [.112, .0195, .0175, 1.07],
  [.127, .0168, .012, 1.16], [.1385, .0128, .0058, 1.24],
];

// Outline of the forearm at a station, which may be fractional. `side` runs from the lower edge (-1) to the upper edge (1).
// Both ends are half ovals. Everywhere else `side` is -1 or 1 and the cap vanishes.
function cuff(station: number, side: number, spread: number, rise: number): THREE.Vector3 {
  const [along, half, lift] = between(forearm, station) as [number, number, number, number];
  const turn = side * Math.PI / 2, x = along + (station < 5 ? -.0118 : .012) * Math.cos(turn);
  const core = THREE.MathUtils.clamp(x, .048, .133), at = core + spread * (x - core);
  return above(at, .2505 - .1506 * at + spread * half * Math.sin(turn), lift * rise);
}

export function sprout(s: Sculpt): void {
  // Body, ears and arms are one skin. A vertex buried in another part bakes to black and bleeds along its triangles,
  // so ears and arms grow out of openings in the coat, and small rings hold the contact shade around each ankle.
  // Close pairs of rows carry the lower (27° and 34°) and upper (90.9° and 93.1°) edge of the mask.
  // The slot of each ear spans 119–151°.
  const slices = [0, 5, 16, 27, 34, 40, 48, 57, 66, 75, 79, 83, 87, 90.9, 93.1, 99, 106, 113,
    119, 123, 127, 131, 135, 139, 143, 147, 151, 158, 166, 173, 180];
  const sides = 56, earLow = 18, earMid = 22, earTop = 26, earFront = 15, earBack = 18;
  const armLow = 9, armTop = 13, armFront = 1, armBack = 10;
  const hipLow = 1, hipTop = 3, hipFront = 8, hipBack = 20;
  const body = new Surface(), p = new THREE.Vector3();
  // Bend the rows at the front until that pair lies along the brim, then ease back to level behind the cheek.
  const bend = (slice: number, a: number): number => {
    const { clamp, radToDeg, smoothstep } = THREE.MathUtils;
    const near = slice < 92 ? clamp((slice - 60) / 30.9, 0, 1) : clamp((119 - slice) / 25.9, 0, 1);
    if (!near) return slice;
    const x = pelt(p, 1.6, Math.sin(a), Math.cos(a)).x;
    const edge = radToDeg(Math.acos((.262 - brim(x)) / .229));
    return slice + near * (edge - 92) * (1 - smoothstep(a, 1.3, 1.95));
  };
  // Draw columns 14 and 15 together at the flank, in degrees. Their neighbours share out the gap.
  const gather = [.75, 1.5, 2.25, -1.9, -1.2, -.6];
  const rings = slices.map((slice, row) => {
    const tip = row === 0 || row === slices.length - 1;
    return Array.from({ length: tip ? 1 : sides }, (_, j) => {
      const t = Math.min(j, sides - j) * 2 * Math.PI / sides, side = j > sides / 2 ? -1 : 1;
      // Columns gather towards the face.
      let a = t - .35 * Math.sin(t);
      // The pair spreads out again above the mask, before the slot of the ear.
      a += (gather[Math.min(j, sides - j) - 12] ?? 0) * (1 - THREE.MathUtils.smoothstep(slice, 93.1, 113)) * Math.PI / 180;
      let angle = bend(slice, a) * Math.PI / 180;
      if (row > 1 && row < earLow) [a, angle] = tuck(a, angle);
      // The ear is a cup facing forward. Its root is a lens along the meridian, deeper behind the rim than in front.
      const column = Math.min(j, sides - j), up = (row - earMid) / 4;
      if (Math.abs(up) <= 1 && (column === earFront || column === earBack)) {
        a = (83.3 + (column === earFront ? -7.6 : 18.2) * Math.sqrt(1 - .5 * up * up)) * Math.PI / 180;
      }
      pelt(p, angle, tip ? 0 : side * Math.sin(a), tip ? 0 : Math.cos(a));
      return body.point(p.x, p.y, p.z);
    });
  });
  for (let row = 0; row < rings.length - 1; row++) {
    const lower = rings[row]!, upper = rings[row + 1]!;
    for (let j = 0; j < sides; j++) {
      const column = Math.min(j, sides - 1 - j), next = (j + 1) % sides;
      if (row >= earLow && row < earTop && column >= earFront && column < earBack) continue;
      if (row >= armLow && row < armTop && column >= armFront && column < armBack) continue;
      if (row >= hipLow && row < hipTop && column >= hipFront && column < hipBack) continue;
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

  // Each triangle remembers its finish: 0 for the coat, 1 for the bare inside of an ear, 2 for an arm, 3 for its paw.
  const regions: number[] = new Array<number>(body.indices.length / 3).fill(0);
  const weave = (d: number, lower: number[], upper: number[], closed: boolean, region: number): void => {
    const first = body.indices.length, faces = body.indices;
    body.join(lower, upper, closed);
    if (d < 0) for (let i = first; i < faces.length; i += 3) [faces[i + 1], faces[i + 2]] = [faces[i + 2]!, faces[i + 1]!];
    while (regions.length < faces.length / 3) regions.push(region);
  };

  // Nested horseshoes start and end on the slot: scale of the outline, height over the root, offset towards the front.
  type Arc = readonly [size: number, lift: number, forward: number];
  // The bowl is hollowed out behind a round rim, and the back is a dome of its own.
  // The back is a plain oval in section, without shoulders. It stops short of the rear of the root,
  // so the last arc flares out into the coat instead of standing on it.
  const front: Arc[] = [[.96, .0255, .011], [.84, .0255, .0185], [.68, .0243, .01], [.4, .0215, -.007]];
  const behind: Arc[] = [[.97, .0255, -.0115], [.885, .025, -.0225], [.73, .024, -.0315], [.5, .0228, -.0375], [.24, .0215, -.0402]];
  for (const d of [-1, 1]) {
    const at = (row: number, column: number): number => rings[row]![d > 0 ? column : sides - column]!;
    const low = onRight(at(earLow, 16)), high = onRight(at(earTop, 16)), root = low.clone().lerp(high, .5);
    // Turned a little outwards, so the bowl still shows from the side.
    const along = high.clone().sub(low).normalize(), face = new THREE.Vector3(.16, .08, 1);
    face.addScaledVector(along, -face.dot(along)).normalize();
    const out = new THREE.Vector3().crossVectors(along, face);
    const arc = (start: number, end: number, [size, lift, forward]: Arc): number[] => [
      start,
      ...Array.from({ length: 19 }, (_, k) => {
        const turn = (k - 9) * 105 / 9 * Math.PI / 180, r = .0605 * size;
        const q = root.clone().addScaledVector(out, lift + r * Math.cos(turn))
          .addScaledVector(along, r * Math.sin(turn)).addScaledVector(face, forward);
        return body.point(d * q.x, q.y, q.z);
      }),
      end,
    ];
    const outline = arc(at(earLow, 16), at(earTop, 16), [1, .0255, 0]);
    // A plump furred rim rolls over into a pink bowl that runs down to the head.
    let ridge = outline;
    for (const [k, shape] of front.entries()) {
      const next = arc(at(earLow + k, earFront), at(earTop - k, earFront), shape);
      weave(d, ridge, next, false, k > 2 ? 1 : 0);
      ridge = next;
    }
    weave(d, ridge, [at(earMid, earFront)], false, 1);
    ridge = outline;
    for (const [k, shape] of behind.entries()) {
      // The first arc ends on the column between the rim and the rear edge. The others step along that edge.
      const step = Math.max(0, k - 1), column = k ? earBack : earBack - 1;
      const next = arc(at(earLow + step, column), at(earTop - step, column), shape);
      weave(d, next, ridge, false, 0);
      ridge = next;
    }
    weave(d, [at(earMid, earBack)], ridge, false, 0);

    // Concentric rings under the hip keep the contact shade round, close to the ankle and off the belly.
    let edge = opening(d, hipLow, hipTop, hipFront, hipBack);
    const turns = edge.map((vertex, k) => {
      const at = onRight(vertex), start = 2.8;
      const angle = start + THREE.MathUtils.euclideanModulo(Math.atan2(at.z - .007, at.x - .072) - start, 2 * Math.PI);
      // Even out the spacing, since the columns converge under the belly.
      return .5 * (angle + 3.44 + (k - 6) * 2 * Math.PI / edge.length);
    });
    for (const radius of [.034, .022, 0]) {
      const ring = (radius ? turns : [0]).map(turn => {
        const x = .072 + radius * Math.cos(turn), z = .007 + 1.08 * radius * Math.sin(turn);
        return body.point(d * x, belly(x, z), z);
      });
      weave(d, edge, ring, true, 0);
      edge = ring;
    }

    // Each arm rises from its opening as a full, rounded volume that sinks back into the coat at the elbow.
    // Vertices of the opening pair up with a station along the arm and a side of its outline.
    // The arm itself has a second vertex between each pair, so the small paw stays round up close.
    const gap = opening(d, armLow, armTop, armFront, armBack);
    const seats = Array.from({ length: 2 * gap.length }, (_, i): [number, number] => {
      const k = i / 2;
      return k < 9 ? [k, -1] : k < 13 ? [9, (k - 9) / 2 - 1] : k < 22 ? [22 - k, 1] : [0, (26 - k) / 2 - 1];
    });
    const lay = (q: THREE.Vector3): number => body.point(d * q.x, q.y, q.z);
    const footing = (station: number): number => between(forearm, station)[3]!;
    edge = seats.map(([station, side]) => lay(cuff(station, side, footing(station), 0)));
    for (const [k, corner] of gap.entries()) {
      const next = gap[(k + 1) % gap.length]!, middle = edge[2 * k + 1]!;
      weave(d, [corner, next], [middle], false, 0);
      weave(d, [corner], [edge[2 * k]!, middle], false, 0);
      weave(d, [next], [middle, edge[(2 * k + 2) % edge.length]!], false, 0);
    }
    const wrap = (ring: number[]): void => {
      for (let k = 0; k < edge.length; k++) {
        const next = (k + 1) % edge.length, paw = Math.max(seats[k]![0], seats[next]![0]) <= 3;
        weave(d, [edge[k]!, edge[next]!], [ring[k]!, ring[next]!], false, paw ? 3 : 2);
      }
      edge = ring;
    };
    wrap(seats.map(([station, side]) => lay(cuff(station, side, 1 + .35 * (footing(station) - 1), .15))));
    for (const [spread, rise] of [[1, .37], [.92, .65], [.71, .85], [.39, .965]] as const) {
      wrap(seats.map(([station, side]) => lay(cuff(station, side, spread, rise))));
    }
    const crest = Array.from({ length: 15 }, (_, k) => lay(cuff(1 + k / 2, 1, 0, 1)));
    wrap(seats.map(([station]) => crest[2 * (THREE.MathUtils.clamp(station, 1, 8) - 1)]!));
  }
  const [down, , arms, paws] = split(s, body, [fur, ["#d18c98", 0], fur, pink], triangle => regions[triangle]!);
  dye(down!, coat);
  // The same cream as the mask, a touch paler along the top. Both edges take on the shade of the coat beside them.
  const facing = arms!.getAttribute("normal");
  dye(arms!, (p, c, vertex) => {
    const { smoothstep } = THREE.MathUtils, x = Math.abs(p.x), elbow = smoothstep(x, .1, .14);
    c.copy(milky).lerp(cream, elbow);
    c.lerp(fold, (1 - .9 * elbow) * (.26 * smoothstep(reach(x, p.y), .01, .021) + .24 * Math.max(0, -facing.getY(vertex))));
  });
  dye(paws!, (_, c) => { c.lerp(cream, .16); });

  for (const d of [-1, 1]) {
    // Small, plain and low, resting on the upper edge of the cream. 20.75 is the charcoal lens.
    button(s, [.0755, .299, .1785], [.0162, .0184, .0125], d, 20.75);

    s.limb([.062 * d, .102, 0], d, () => {
      // A furred stub narrows to a small, round pink paw. The shader draws the toes, so the outline stays plain.
      // Two rings follow the slope of the belly, one just below the coat and one well inside it.
      // The ankle then crosses the coat at the same height all round, without a jagged dark edge.
      const around = 24, slab = [
        [0, 0, 0, .012], [0, .0125, .0145, .012], [.0022, .0195, .0222, .0125], [.0065, .0244, .0278, .013],
        [.0125, .0271, .0306, .0128], [.0195, .0283, .0314, .0115], [.0275, .0288, .0313, .0092],
        [-.005, .029, .031, .006], [.02, .0302, .0322, .002], [.09, .03, .032, -.002], [.108, 0, 0, 0],
      ] as const;
      const foot = shell(slab.length, around, (p, row, u, v) => {
        const [y, rx, rz, z] = slab[row]!;
        const depth = z + rz * v, x = .071 + rx * u + .147 * depth;
        const slope = row > 2 && row < 7 ? .12 * (depth - .013) : 0;
        p.set(x, row === 7 || row === 8 ? belly(x, depth) + y : y + slope, depth);
      }, d);
      // The fur starts at the fourth ring, higher over the toes than at the heel.
      split(s, foot, [pink, fur], (_, vertex) => vertex > 3 * around ? 1 : 0);
    });
  }
  // Wide at the bridge, narrowing below. Half of it sinks into the down.
  s.loft([
    [.2655, 0, 0], [.2672, .0046, .0042], [.2705, .0086, .0075], [.275, .0121, .0102], [.2795, .014, .0113],
    [.2835, .0138, .0109], [.2868, .0112, .0091], [.2889, .0066, .0055], [.2896, 0, 0],
  ], pink, 18, p => { p.z += .1985 - .12 * (p.y - .277); });

  // The tail is a solid roll in one skin. Overlapping tubes left a pit in the middle, and their buried sides baked to black.
  // `edge` is the radius of the outline for the first turn and of the groove for the second, with a knot every 90°.
  // The groove leaves the rump and winds inwards until it fades out at the centre of a full, domed face.
  const spiral = new THREE.CatmullRomCurve3([.058, .0625, .0615, .0565, .051, .042, .033, .022, 0]
    .map(r => new THREE.Vector3(r, 0, 0)), false, "catmullrom");
  // The first stretch swells below, filling the notch where the tail leaves the rump.
  const edge = (turn: number): number => turn < 2 ? spiral.getPoint(turn / 2).x + .011 * Math.exp(-(((turn - .13) / .07) ** 2)) : 0;
  const roll = new Surface(), tones: number[] = [], { lerp, smoothstep: ease } = THREE.MathUtils;
  // `h` runs across the roll. The spiral starts at 160°, where the roll sits deepest in the rump.
  const knot = (turn: number, r: number, h: number, tone: number): number => {
    const a = (160 + 360 * turn) * Math.PI / 180, back = r * Math.cos(a);
    // The roll broadens towards the rump, so it grows out of the coat on a soft neck.
    const wide = h * (1 + .2 * ease(-back, .012, .06));
    tones.push(tone);
    return roll.point(.259 * back + .966 * wide, .154 + r * Math.sin(a), -.252 - .966 * back + .259 * wide);
  };
  // Three broad locks follow each turn. Their phase is continuous across the groove.
  const lock = (turn: number, f: number): number => 1 + .04 * Math.sin(2 * Math.PI * (3 * turn + f));
  // `f` runs inwards across one turn, from its outer edge to the next groove.
  const swirl = (turn: number, f: number, side: number): number => {
    const r = lerp(edge(turn), edge(turn + 1), f);
    // Both banks roll over into a shallow groove. On the outermost turn the same dip rounds off the rim, and it is deeper.
    const bank = f > .7 ? turn + 1 : turn, dip = f === 0 ? 1 : f < .3 ? .42 : f > .7 ? .3 : .04;
    const crease = lerp(.28, .19, ease(bank, 1, 1.2)) * dip * ease(r, .004, .03);
    const groove = crease * (bank < 1 ? ease(bank, .7, 1) : 1);
    return knot(turn, r, side * (.0455 - .0045 * (r / .06) ** 2) * (1 - crease), (1 - 1.1 * groove) * lock(turn, f));
  };
  const rim = (turn: number): number[] => ([[.0074, .0245], [.0125, .0138], [.0145, 0], [.0125, -.0138], [.0074, -.0245]] as const)
    .map(([out, h]) => knot(turn, edge(turn) + out, h, lock(turn, 0)));
  const near = knot(0, 0, .0455, 1), far = knot(0, 0, -.0455, 1), around = 32;
  const steps = [.76, .46, .19, 0], lap = steps.length;
  const stitches = [1, 0].flatMap(turn => steps.map((f): [number, number] => [turn, f]));
  // Each column runs from the centre of one face over the rim to the centre of the other.
  const columns = Array.from({ length: around }, (_, j) => {
    const face = (side: number): number[] => stitches.map(([turn, f]) => swirl(j / around + turn, f, side));
    return [near, ...face(1), ...rim(j / around), ...face(-1).reverse(), far];
  });
  // After a full circle the outer turn becomes the inner one, so the last column reuses the first, one turn further in.
  const first = columns[0]!, last = first.length - 1, wall = rim(1);
  const hub = (pole: number): number[] => new Array<number>(lap + 1).fill(pole);
  columns.push([...hub(near), ...first.slice(1, lap + 1), ...wall, ...first.slice(last - lap, last), ...hub(far)]);
  const facet = (a: number, b: number, c: number): void => {
    if (a !== b && b !== c && c !== a) roll.indices.push(a, b, c);
  };
  for (let j = 0; j < around; j++) {
    const here = columns[j]!, next = columns[j + 1]!;
    for (let k = 0; k < here.length - 1; k++) {
      facet(here[k]!, here[k + 1]!, next[k]!);
      facet(here[k + 1]!, next[k + 1]!, next[k]!);
    }
  }
  // Close the start of the outer turn deep inside the rump.
  const seat = knot(0, .07, 0, 1), end = columns[around]!;
  for (let k = lap; k < last - lap; k++) facet(first[k + 1]!, first[k]!, seat);
  for (let k = 2 * lap; k < last - 2 * lap; k++) facet(end[k]!, end[k + 1]!, seat);
  dye(s.skin(roll, fur), (_, c, vertex) => { c.multiplyScalar(tones[vertex]!); });

  s.limb([0, .474, -.025], 1, () => {
    // The leaf finish keeps this thin stalk olive. Velvet turns it brown at grazing angles.
    const { smoothstep } = THREE.MathUtils;
    const stalk = s.skin(bough([
      [0, .459, -.025, 0, 0], [0, .47, -.025, .0105, .0105], [0, .481, -.0249, .0092, .0092], [0, .49, -.0246, .0074, .0074],
      [0, .506, -.024, .0062, .0062], [-.0005, .528, -.0225, .0055, .0055], [-.001, .549, -.021, .0054, .0054], [-.001, .557, -.021, 0, 0],
    ], [0, 0, 1], 12), ["#46502f", 27.5]);
    const round = stalk.getAttribute("normal");
    // The finish lights only the front of the stalk, so its back carries the green in the pigment.
    dye(stalk, (_, c, vertex) => { c.lerp(moss, .8 * smoothstep(-round.getZ(vertex), -.3, .6)); });
    // Round, fleshy seed leaves, spread almost level. Each arches across its width,
    // so the front half shows its lit face to the front and the rear half shows it to the back.
    const blade = [
      [0, 0, 0], [.03, .0055, .0045], [.09, .0135, .0072], [.19, .0222, .0094], [.32, .0288, .0108], [.46, .0315, .0114],
      [.61, .0308, .011], [.76, .0264, .0098], [.88, .0195, .0078], [.965, .0108, .0048], [1, 0, 0],
    ] as const;
    for (const d of [-1, 1]) {
      const reach = d > 0 ? .086 : .089, rise = d > 0 ? .058 : .055;
      const leaf = s.skin(shell(blade.length, 18, (p, row, u, v) => {
        const [t, width, thick] = blade[row]!;
        // A shallow crease runs down the middle of the upper face.
        const across = width * u, arch = thick * (v > .99 ? .8 : v) - .3 * width * u * u;
        const x = .001 + reach * t, y = .553 + rise * t - .018 * t * t;
        const vein = Math.sin(Math.PI * THREE.MathUtils.clamp((y - .525 + x) * 5.4, 0, 1));
        p.set(x - .3 * arch, y - .24 * across + .92 * arch, -.021 + .008 * vein + .97 * across + .24 * arch);
      }, d), ["#939b72", 27.5]);
      const facing = leaf.getAttribute("normal");
      dye(leaf, (_, c, vertex) => { c.lerp(sap, .85 * smoothstep(-facing.getY(vertex), -.25, .55)); });
    }
  }, "lean");
}

const pearl = 16;
const milk = new THREE.Color("#dcebf6"), shade = new THREE.Color("#7ea6d3");
const bead = new THREE.Color("#7b9bc5"), blush = new THREE.Color("#ec9ea8");

export function drop(s: Sculpt): void {
  // Points around a leg: eight along the trunk, six on one seam and five on the other.
  const girdle = 19;
  const skin = new Surface(), bell: number[] = [], legs: number[] = [];
  // Each leg shares both radial seams with its neighbours. The narrow inner ring closes the underside.
  const cuts = Array.from({ length: 8 }, (_, i) => {
    const a = (i - .5) * Math.PI / 4;
    return Array.from({ length: 6 }, (_, j) => {
      const r = .012 + .012 * j;
      return skin.point(r * Math.sin(a), .216 + .012 * (j / 5) ** 2, r * Math.cos(a));
    });
  });
  skin.join([skin.point(0, .212, 0)], cuts.map(row => row[0]!));
  // Eight equal legs, slightly splayed, on the same level.
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4, u = Math.sin(a), v = Math.cos(a), y = .078, r = .128;
    const joint: [number, number, number] = [.05 * u, .236, .05 * v];
    const swing = -.68 * u + (i % 2 ? .194 : -.221);
    const start = skin.count;
    legs.push(start);
    let lower = [skin.point(r * u, y, r * v)];
    // A small bead of water hangs from the blunt, rounded end of a smooth leg. The fifth ring is the crease between them.
    for (const [t, width, depth, tilt] of [
      [.014, .0062, .0062, .12], [.036, .0092, .0092, .22], [.062, .0107, .0107, .31], [.09, .0099, .0099, .4],
      [.106, .0087, .0087, .42], [.112, .0126, .0126, .42], [.126, .0156, .0156, .43], [.158, .0175, .0175, .44],
      [.27, .0192, .0194, .46], [.44, .0209, .0215, .46], [.62, .0219, .0233, .45], [.78, .0217, .0245, .41],
      [.9, .0203, .025, .35],
    ] as const) {
      const ring = Array.from({ length: girdle }, (_, j) => {
        const angle = (j - 4) * 2 * Math.PI / girdle;
        // The underside flattens gradually towards the trunk. The outer face stays round.
        const flat = Math.cos(angle) < 0 ? 1 - .2 * THREE.MathUtils.smoothstep(t, .3, .6) : 1;
        const across = depth * Math.cos(angle) * flat;
        const radial = r - .078 * t ** 1.3 + across, along = Math.sin(angle) * width;
        return skin.point(u * radial + v * along, y + .162 * t + tilt * across, v * radial - u * along);
      });
      skin.join(lower, ring);
      lower = ring;
    }
    skin.joints.push({ start, end: skin.count, joint, swing, motion: "lean" });
    const left = cuts[i]!, right = cuts[(i + 1) % 8]!;
    const outer = [left[5]!];
    for (let j = 1; j < 8; j++) {
      const b = a + (j - 4) * Math.PI / 32;
      const radius = .075 + .005 * Math.sin(j * Math.PI / 8);
      // Points beside a seam follow it down, rounding the web between two legs into an arch.
      outer.push(skin.point(radius * Math.sin(b), .244 - .007 * Math.abs((j - 4) / 3) ** 3, radius * Math.cos(b)));
    }
    bell.push(...outer);
    skin.join(lower, [...outer, ...right.slice().reverse(), ...left.slice(0, 5)]);
  }

  // A short, straight trunk under one smooth head, a little wider than it is tall. No brow, muzzle or lids.
  const profile: [y: number, rx: number, rz: number][] = [
    [.256, .0735, .0705], [.27, .0715, .0688], [.285, .072, .069], [.299, .076, .0725],
  ];
  // Closer rows at eye height carry the blush.
  for (const slice of [28, 37, 47, 56, 64, 71, 78, 86, 95, 104, 113, 122, 131, 140, 149, 158, 167, 174, 180]) {
    const angle = slice * Math.PI / 180, r = slice < 180 ? Math.sin(angle) : 0;
    profile.push([.447 - .156 * Math.cos(angle), .182 * r, .169 * r]);
  }
  let previous = bell;
  for (const [y, rx, rz] of profile) {
    const ring = Array.from({ length: rx ? 64 : 1 }, (_, j) => {
      const a = (j - 4) * Math.PI / 32;
      return skin.point(rx * Math.sin(a), y, rz * Math.cos(a));
    });
    skin.join(previous, ring);
    previous = ring;
  }
  skin.relax(.2, 1);
  dye(s.skin(skin, ["#a8cee9", pearl]), (p, c, vertex) => {
    // One tip and five rings make up each bead.
    if (legs.some(start => vertex >= start && vertex < start + 1 + 5 * girdle)) {
      c.copy(bead);
      return;
    }
    // Milky at the ends of the legs, deeper through the trunk and clear again in the head.
    const { smoothstep } = THREE.MathUtils;
    c.lerp(shade, .7 * smoothstep(p.y, .1, .2) * (1 - smoothstep(p.y, .285, .32)));
    c.lerp(milk, .75 * (1 - smoothstep(p.y, .1, .19)) + .32 * smoothstep(p.y, .46, .6));
    // Measure the cheek around the head, not across the front, so it stays a round spot in profile.
    const around = .168 * (Math.atan2(Math.abs(p.x) / .182, p.z / .169) - .54);
    c.lerp(blush, .62 * smoothstep(p.z, .04, .1) * hill(around, .029, p.y - .4, .0185));
  });

  for (const d of [-1, 1]) {
    // A small ink dot. The skin turns under here, so the lens tips up less than usual and is shallow.
    // It then lies close to the head in profile instead of standing out along its lower edge. 21.125 is the ink lens.
    button(s, [.0533, .413, .1595], [.0165, .0168, .0098], d, 21.125, .15);
    // A short, solid paddle of jelly. One ring lies inside the head, and the next spreads where the two surfaces meet.
    s.skin(bough(([
      [-.02, 0, 0], [-.012, .034, .0195], [-.0035, .0368, .0222], [.0025, .0352, .0196], [.01, .0368, .0203],
      [.019, .0388, .0213], [.029, .0391, .0214], [.039, .0366, .0205], [.048, .0312, .018], [.0555, .0234, .014],
      [.0612, .0132, .0081], [.064, 0, 0],
    ] as const).map(([h, width, depth]): Station => [.104 + .56 * h, .575 + .83 * h, 0, width, depth]),
    [0, 0, 1], 20, d, (_, u, v) => [u, v > 0 ? v * (1 - .2 * v * v) : v]), ["#cfe5f5", pearl]);

    s.limb([.066 * d, .268, .008], -.58 * d, () => {
      // Short pale arms fall outwards from under the head, a little fuller towards the rounded end.
      s.skin(bough([
        [.05, .286, .0055, 0, 0], [.056, .281, .0062, .0135, .0128], [.065, .2735, .0076, .0172, .0162],
        [.076, .2643, .0096, .0193, .0178], [.088, .2541, .0121, .0211, .0193], [.1, .2439, .0145, .0227, .0206],
        [.1115, .2335, .0168, .0238, .0213], [.1215, .2243, .0189, .0232, .0207], [.1295, .217, .0204, .0205, .0182],
        [.1355, .2114, .0215, .0158, .014], [.1396, .2075, .0222, .0088, .0078], [.1415, .2055, .0225, 0, 0],
      ], [0, 0, 1], 18, d), ["#c6dff2", pearl]);
    }, "lean");
  }
}
