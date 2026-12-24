import * as THREE from "three";
import { Surface, type Sculpt } from "./turn-rig";

type Point = [number, number, number];
type Paint = [string, number];
type Tones = [root: string, tip: string];
type Band = [along: number, width: number, depth: number];
interface Glaze { color: THREE.Color; finish: number }

const { lerp, smoothstep } = THREE.MathUtils;
const brass: Paint = ["#d79844", 4];

// Feather outlines, root to tip. A lobe stays plump up to a thumb-like end and a pad thins out.
// A quill starts as a slim brow, is broadest past its middle and closes in a rounded end.
// A frond keeps its breadth like the lobe of a heart. A tongue of flame is fullest low down and thins to a wisp.
const lobe: Band[] = [[0, 0, 0], [.08, .5, .55], [.3, .84, .92], [.6, 1, 1], [.82, .93, .92], [.95, .6, .58], [1, 0, 0]];
const quill: Band[] = [[0, 0, 0], [.08, .4, .48], [.22, .66, .74], [.38, .86, .9], [.54, .98, 1], [.69, 1, .97], [.82, .88, .84],
  [.92, .64, .64], [.98, .34, .38], [1, 0, 0]];
const pad: Band[] = [[0, 0, 0], [.14, .66, .7], [.48, 1, 1], [.8, .82, .72], [.95, .44, .4], [1, 0, 0]];
const frond: Band[] = [[0, 0, 0], [.1, .46, .52], [.27, .8, .86], [.47, .98, 1], [.67, 1, .95], [.83, .84, .78], [.945, .52, .48], [1, 0, 0]];
const tongue: Band[] = [[0, 0, 0], [.1, .55, .6], [.25, .9, .95], [.42, 1, 1], [.6, .82, .8], [.76, .52, .55], [.9, .24, .3], [1, 0, 0]];

// Girth of a beak from its tip to its root. A blunt one rounds off at once, a keen one runs straight to a point.
const blunt = [0, .36, .65, .88, 1, 1.02], keen = [0, .2, .45, .73, .95, 1.02];

// Light held in the flame and in the dish has finishes of its own, apart from the mantle that shares 11.375.
const FLAME = 28.4375, GLOW = 28.5;

// The chick's white carries the signed closing distance in blue and shade beneath the upper lash in red.
const IVORY = 25.109375;

function pigment(s: Sculpt, surface: Surface, paint: Paint, tint: number[]): THREE.BufferGeometry {
  const mesh = s.skin(surface, paint);
  (mesh.getAttribute("pigment").array as Float32Array).set(tint);
  return mesh;
}

// Place every vertex by hand, with its own pigment. Rings wind like a loft, or outwards from the centre of a disc.
function mould(s: Sculpt, sides: number, rows: number, tips: [boolean, boolean], paint: Paint,
  place: (p: THREE.Vector3, row: number, angle: number, glaze: Glaze) => void,
  side = 1, hole?: (p: THREE.Vector3) => boolean): THREE.BufferGeometry {
  const surface = new Surface(), p = new THREE.Vector3(), base = new THREE.Color(paint[0]);
  const glaze: Glaze = { color: new THREE.Color(), finish: paint[1] };
  const tint: number[] = [], cut: boolean[] = [];
  let previous: number[] = [];
  for (let row = 0; row < rows; row++) {
    const tip = row === 0 ? tips[0] : row === rows - 1 && tips[1];
    const ring = Array.from({ length: tip ? 1 : sides }, (_, j) => {
      glaze.color.copy(base);
      glaze.finish = paint[1];
      place(p, row, j * 2 * Math.PI / sides, glaze);
      tint.push(glaze.color.r, glaze.color.g, glaze.color.b, glaze.finish);
      cut.push(hole?.(p) ?? false);
      return surface.point(side * p.x, p.y, p.z);
    });
    if (row) surface.join(previous, ring);
    previous = ring;
  }
  if (side < 0) surface.indices.reverse();
  if (!hole) return pigment(s, surface, paint, tint);
  // Drop the faces inside the opening, along with the vertices that only they used.
  const shell = new Surface(), kept = new Map<number, number>(), shellTint: number[] = [];
  for (let i = 0; i < surface.indices.length; i += 3) {
    const face = surface.indices.slice(i, i + 3);
    if (face.every(j => cut[j])) continue;
    for (const j of face) {
      let k = kept.get(j);
      if (k === undefined) {
        k = shell.point(surface.vertices[3 * j]!, surface.vertices[3 * j + 1]!, surface.vertices[3 * j + 2]!);
        kept.set(j, k);
        shellTint.push(...tint.slice(4 * j, 4 * j + 4));
      }
      shell.indices.push(k);
    }
  }
  return pigment(s, shell, paint, shellTint);
}

// Recolour a vertex once it is in place, so carved stone can run from one part into the next.
type Dye = (p: THREE.Vector3, color: THREE.Color, along: number) => void;

interface Sweep {
  bands: Band[]; tones: Tones; finish: number; sides: number; side?: number; cup?: number;
  face: (t: number) => Point; swell?: (angle: number, t: number) => number; crease?: string; dye?: Dye;
}

// Carry an oval section along a curve. The face vector sets which way its broad side looks.
function sweep(s: Sculpt, path: (t: number, p: THREE.Vector3) => void, form: Sweep): void {
  const { bands, tones, finish, sides, side = 1, cup = 0, face, swell, crease, dye } = form;
  const at = new THREE.Vector3(), along = new THREE.Vector3(), across = new THREE.Vector3(), out = new THREE.Vector3();
  const tip = new THREE.Color(tones[1]), hollow = new THREE.Color(crease ?? tones[0]);
  mould(s, sides, bands.length, [!bands[0]![1], !bands[bands.length - 1]![1]], [tones[0], finish], (p, row, a, glaze) => {
    const [t, width, depth] = bands[row]!;
    path(t, at);
    path(Math.min(1, t + .01), along);
    path(Math.max(0, t - .01), p);
    along.sub(p).normalize();
    across.crossVectors(along, out.set(...face(t))).normalize();
    out.crossVectors(across, along);
    const r = swell?.(a, t) ?? 1, u = Math.sin(a), v = Math.cos(a);
    p.copy(at).addScaledVector(across, width * r * u).addScaledVector(out, depth * (r * v - cup * u * u));
    // Toes flatten against the ground. Near misses snap to it, so a planted sole stays level.
    if (p.y < .001) p.y = 0;
    glaze.color.lerp(tip, t);
    if (crease) glaze.color.lerp(hollow, Math.min(1, Math.max(0, 7 * (1 - r))));
    dye?.(p, glaze.color, t);
  }, side);
}

function plume(s: Sculpt, side: number, from: Point, bend: Point, to: Point, width: number, depth: number,
  face: Point, tones: Tones, bands = pad, sides = 8, finish = 28.25, cup = .24, dye?: Dye): void {
  sweep(s, (t, p) => {
    const a = (1 - t) ** 2, b = 2 * t * (1 - t), c = t * t;
    p.set(a * from[0] + b * bend[0] + c * to[0], a * from[1] + b * bend[1] + c * to[1], a * from[2] + b * bend[2] + c * to[2]);
  }, { bands: bands.map(([t, w, d]): Band => [t, w * width, d * depth]), tones, finish, sides, side, cup, dye, face: () => face });
}

// A small wing carved from one piece. The outline is drawn by hand, clockwise from the front, and its third value sinks
// the surface where one feather slips under the next. It drops at once below the upper feather and rises slowly over the
// lower one, so they overlap like shingles. Rings swell from the hub to a thin edge and close again over the back.
function fan(s: Sculpt, side: number, outline: Point[], [hx, hy, hz]: Point, thick: number, rake: number, paint: Paint, dye: Dye): void {
  // One step of cubic interpolation rounds the drawn outline, so every feather ends in a curve instead of a corner.
  const n = outline.length;
  const rim = outline.flatMap((at, i): Point[] => {
    const before = outline[(i + n - 1) % n]!, next = outline[(i + 1) % n]!, after = outline[(i + 2) % n]!;
    const between = (k: 0 | 1): number => (9 * (at[k] + next[k]) - before[k] - after[k]) / 16;
    return [at, [between(0), between(1), (at[2] + next[2]) / 2]];
  });
  mould(s, rim.length, 6, [true, true], paint, (p, row, a, { color }) => {
    const [x, y, cleft] = rim[Math.round(a * rim.length / (2 * Math.PI))]!, t = [0, .46, .8, 1, .8, 0][row]!;
    const full = [1, .96, .68, 0, -.55, -.8][row]! * (1 - [0, .12, .5, 0, .35, 0][row]! * cleft);
    p.set(lerp(hx, x, t), lerp(hy, y, t), 0);
    p.z = hz - rake * (p.x - hx) + thick * full * (1 - 3 * Math.max(0, p.x - hx));
    // Clefts stay deeper in tone, and the feather ends catch the light.
    dye(p, color, t * (1 - cleft));
  }, side);
}

// A form thrown on a wheel, from the foot upwards.
function turned(s: Sculpt, sides: number, profile: [y: number, radius: number][], z: number, paint: Paint,
  dye: (p: THREE.Vector3, color: THREE.Color, row: number, angle: number) => void): void {
  mould(s, sides, profile.length, [!profile[0]![1], !profile[profile.length - 1]![1]], paint, (p, row, a, { color }) => {
    const [y, r] = profile[row]!;
    p.set(r * Math.sin(a), y, z + r * Math.cos(a));
    dye(p, color, row, a);
  });
}

// One half of a beak, built back from its tip. Its edge rises to the corners, so the open halves smile.
// The keel flattens the two flanks towards a ridge, which gives the open beak its lozenge shape from the front.
function mandible(s: Sculpt, tip: [y: number, z: number], root: [y: number, z: number], wide: number,
  up: number, down: number, tones: Tones, finish: number, sides: number, keel: number, girths: number[], smile = .004): void {
  const end = new THREE.Color(tones[1]);
  mould(s, sides, 6, [true, false], [tones[0], finish], (p, row, a, { color }) => {
    const u = Math.sin(a), v = Math.cos(a), girth = girths[row]!;
    const edge = lerp(tip[0], root[0], [0, .14, .38, .7, .93, 1][row]!);
    const rise = lerp(v, Math.sign(v) * (1 - Math.abs(u)), keel);
    p.set(wide * girth * u, edge + (v > 0 ? up : down) * girth * rise + smile * (u * girth) ** 2,
      lerp(tip[1], root[1], [0, .06, .22, .5, .8, 1][row]!));
    color.lerp(end, 1 - row / 5);
  });
}

const cord = (steps: number, wire: number): Band[] => Array.from({ length: steps + 1 }, (_, i): Band => [i / steps, wire, wire]);

function link(s: Sculpt, y: number, z: number, radius: number, wire: number, edgeOn = false): void {
  sweep(s, (t, p) => {
    const across = radius * Math.sin(2 * Math.PI * t);
    p.set(edgeOn ? 0 : across, y + radius * Math.cos(2 * Math.PI * t), edgeOn ? z - across : z);
  }, { bands: cord(10, wire), tones: [brass[0], brass[0]], finish: brass[1], sides: 4, face: () => edgeOn ? [1, 0, 0] : [0, 0, 1] });
}

// The same tilted plane that Sculpt.eye gives its lens, so whites, lids and lashes sit flush around it.
function onLens(p: THREE.Vector3, centre: THREE.Vector3, x: number, y: number, lift: number): THREE.Vector3 {
  return p.set(centre.x + .932 * x - .141 * y + .333 * lift, centre.y + .921 * y + .389 * lift,
    centre.z - .362 * x - .363 * y + .859 * lift);
}

// Read a point back in the plane of the lens. A blink moves along the second coordinate.
function offLens(q: THREE.Vector3, centre: THREE.Vector3, side: number): [x: number, y: number] {
  const dx = side * q.x - centre.x, dy = q.y - centre.y, dz = q.z - centre.z;
  return [.932 * dx - .362 * dz, -.141 * dx + .921 * dy - .363 * dz];
}

type Lay = (p: THREE.Vector3, x: number, y: number, lift: number) => THREE.Vector3;

const gilt: Paint = ["#ebaf5b", 4];

// A bevelled gold star that follows the curve of the shell beneath it.
function inlay(s: Sculpt, lay: Lay, x: number, y: number, [top, wide, bottom]: Point): void {
  mould(s, 8, 3, [true, false], gilt, (p, row, a) => {
    const j = Math.round(a * 4 / Math.PI);
    const r = row === 0 ? 0 : j % 2 ? wide * .32 : j === 0 ? top : j === 4 ? bottom : wide;
    lay(p, x + r * Math.sin(a), y + r * Math.cos(a), [.007, .002, -.004][row]!);
  });
}

// Fine gold wire pressed into the shell between neighbouring stars, with a round stud over every joint.
function filigree(s: Sculpt, lay: Lay, stars: [x: number, y: number][]): void {
  const wire = new Surface(), p = new THREE.Vector3();
  for (const [i, [x, y]] of stars.entries()) {
    mould(s, 6, 2, [true, false], gilt, (q, row, a) => {
      lay(q, x + .0052 * row * Math.sin(a), y + .0052 * row * Math.cos(a), row ? -.001 : .0045);
    });
    const next = stars[i + 1];
    if (!next) break;
    const dx = next[0] - x, dy = next[1] - y, half = .0019 / Math.hypot(dx, dy);
    let previous: number[] = [];
    for (let step = 0; step < 4; step++) {
      const ring = [-1, 0, 1].map(k => {
        lay(p, x + dx * step / 3 + k * half * dy, y + dy * step / 3 - k * half * dx, k ? -.0012 : .0022);
        return wire.point(p.x, p.y, p.z);
      });
      if (step) wire.join(previous, ring, false);
      previous = ring;
    }
  }
  s.skin(wire, gilt);
}

// A broad egg that leans back, so the face and the lantern both open towards the village camera.
// Everything on the owl is laid over this one surface.
// It is taller than wide, with a full, blunt crown that carries the roots of both horns.
const egg = { wide: .184, deep: .166, middle: .358, half: .21, lean: .2 };

function eggRadius(y: number): number {
  const h = THREE.MathUtils.clamp((y - egg.middle) / egg.half, -1, 1);
  return Math.sqrt(1 - Math.abs(h) ** (h < 0 ? 2.6 : 2.5)) * (1 - .06 * h);
}

// The back is laid out in a frame turned by half a circle. The lean belongs to the body, so it does not turn along.
const aroundOwl = (turn: number): Lay => (p, x, y, lift) => {
  const r = eggRadius(y), k = THREE.MathUtils.clamp(x / (egg.wide * r + 1e-6), -.985, .985);
  const px = egg.wide * r * k, pz = egg.deep * r * Math.sqrt(1 - k * k);
  const nx = px / egg.wide ** 2, nz = pz / egg.deep ** 2;
  const ny = (eggRadius(y - .002) ** 2 - eggRadius(y + .002) ** 2) / .008 + turn * egg.lean * nz;
  const scale = lift / (Math.hypot(nx, ny, nz) || 1);
  return p.set(turn * (px + nx * scale), y + ny * scale, turn * (pz + nz * scale) - egg.lean * (y - egg.middle));
};
const onOwl = aroundOwl(1), onBack = aroundOwl(-1);

// Turn normals towards those of the bare face, so light crosses the edge of a feathered skin without a break.
function settle(mesh: THREE.BufferGeometry, weight: (i: number, x: number, y: number, z: number) => number, side = 1): void {
  const at = mesh.getAttribute("position"), normal = mesh.getAttribute("normal"), step = .002;
  const across = new THREE.Vector3(), up = new THREE.Vector3(), from = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i < at.count; i++) {
    const x = side * at.getX(i), y = at.getY(i), w = weight(i, x, y, at.getZ(i));
    if (w <= 0) continue;
    onOwl(across, x + step, y, 0).sub(onOwl(from, x - step, y, 0));
    onOwl(up, x, y + step, 0).sub(onOwl(from, x, y - step, 0));
    across.cross(up).normalize();
    across.x *= side;
    n.set(normal.getX(i), normal.getY(i), normal.getZ(i)).lerp(across, w).normalize();
    normal.setXYZ(i, n.x, n.y, n.z);
  }
}

export function wisp(s: Sculpt): void {
  const pale = new THREE.Color("#c0cbfc"), deep = new THREE.Color("#6079e4"), p = new THREE.Vector3();
  const body = new THREE.Color("#7d95f0"), fluff = new THREE.Color("#dde5ff"), warm = new THREE.Color("#ffbd94");
  const blend = new THREE.Color();
  // The stone finish carries no painted face, so eyes, down and stars all come from the sculpt itself.
  const lapis: Paint = ["#7d95f0", 17.4], blue: Tones = ["#7d95f0", "#7d95f0"];
  const mouth = { y: .282, wide: .101, high: .082 };
  const well = (x: number, y: number): number => Math.hypot(x / mouth.wide, (y - mouth.y) / mouth.high);
  // The facial discs are round to the camera, not on the shell. Their outer halves hang lower, because the head turns away there.
  // They stop short of the silhouette, so stone still turns the corner of the head behind them in profile.
  const mask = { x: .0735, y: .467, wide: .072, high: .071, droop: .014 };
  const orbit = (x: number, y: number): number => {
    const u = (Math.abs(x) - mask.x) / mask.wide;
    return Math.hypot(u, (y - mask.y + mask.droop * u) / mask.high);
  };
  const laid = (x: number, y: number): Point => onOwl(p, x, y, -.004).toArray() as Point;

  // Body, horns, wings, toes and bell are all cut from this one block, so its veins run on across every joint.
  const stone = (q: THREE.Vector3, color: THREE.Color, side = 1): THREE.Color => {
    const x = side * q.x;
    // Milky veins drift between darker pools, as in polished lapis.
    const vein = Math.abs(Math.sin(31 * x + 2.2 * Math.sin(19 * q.y + 4 * q.z)) + .6 * Math.sin(27 * q.z - 24 * q.y));
    // They quieten towards the face, where two skins of different density have to agree on a colour.
    const calm = 1 - .5 * smoothstep(q.z, .05, .12);
    color.copy(body).lerp(deep, .6 * calm * smoothstep(vein, .5, 1.3)).lerp(pale, .62 * calm * (1 - smoothstep(vein, .04, .5)));
    // Pale down gathers on the bridge between the eyes and in a soft arch over the lantern.
    if (q.z > .05) color.lerp(pale, .6 * bell(x / .03, (q.y - .462) / .045)).lerp(pale, .5 * bell(x / .095, (q.y - .386) / .024));
    return color;
  };

  // A real opening below the breast. Vertices inside it slide out to the rim before their faces are cut.
  // Columns gather gently towards the face, where the shell carries the most relief.
  // Faces buried deep under the facial discs are dropped too, which pays for the softer edges above them.
  const shell = mould(s, 44, 20, [true, true], lapis, (q, row, turn, { color }) => {
    const a = turn - .16 * Math.sin(turn), y = egg.middle - egg.half * Math.cos(row * Math.PI / 19), r = eggRadius(y);
    q.set(egg.wide * r * Math.sin(a), y, egg.deep * r * Math.cos(a) - egg.lean * (y - egg.middle));
    const inside = Math.max(1e-4, well(q.x, y));
    if (Math.cos(a) > 0 && inside < 1) onOwl(q, q.x / inside, mouth.y + (y - mouth.y) / inside, 0);
    // What remains of the shell under a disc sinks out of the way of the eye and its thin down.
    if (q.z > 0) q.z -= .008 * (1 - smoothstep(orbit(q.x, q.y), .7, .96));
    stone(q, color);
  }, 1, q => q.z > 0 && (well(q.x, q.y) < 1.001 || orbit(q.x, q.y) < .88));
  settle(shell, (_, x, y, z) => z > .02 ? 1 - smoothstep(orbit(x, y), 1.1, 1.4) : 0);

  // The lining deepens from lamplight at the back to dusky rose at the rim, and darkens under its own ceiling.
  const lining = ["#ffd09a", "#f8b78c", "#e3a08c", "#c58f94", "#a98aa8"].map(tone => new THREE.Color(tone));
  const ceiling = new THREE.Color("#a97a86");
  mould(s, 40, 5, [true, false], ["#f8b78c", 3], (q, row, a, { color }) => {
    const u = Math.sin(a), v = Math.cos(a), size = [0, .55, .88, .985][row];
    if (size === undefined) onOwl(q, .097 * u, mouth.y + .078 * v, -.024 + .012 * Math.max(0, -v));
    else q.set(mouth.wide * size * u, mouth.y + mouth.high * size * v, [.02, .025, .046, .078][row]!);
    color.copy(lining[row]!).lerp(ceiling, row ? .45 * Math.max(0, v) : 0);
  });
  // The breast turns into the well over a low, lamplit lip, a little fuller where it hoods the lantern.
  // It follows the curve of the shell so closely that no ring stands proud in profile.
  // Colour and normals both reach the shell one ring before the edge dives under it, so the crossing itself is never seen.
  // Four rings turn the lip itself. Lamplight stays on its inner side, so a thin pale edge parts the well from the blue stone.
  const breast = mould(s, 48, 9, [false, false], lapis, (q, row, a, { color }) => {
    const u = Math.sin(a), v = Math.cos(a), low = Math.max(0, -v), hood = Math.max(0, v);
    // Down of uneven width lies over the arch and fades out towards the lower lip.
    const tuft = Math.cos(12 * a + .9 * Math.sin(3 * a)) * [0, 0, 0, .3, 1, .6, -.7, 0, 0][row]! * (.3 + .7 * hood);
    // The shell curls away below the lantern, leaving less room for the lower edge.
    const reach = [-.003, -.008, -.0085, -.003, .007, .019, .033, .047, .057][row]! * (row > 3 ? 1 - .75 * low : 1);
    onOwl(q, (mouth.wide + reach) * u, mouth.y + (mouth.high + reach) * v,
      [-.036, -.018, -.005, .0035, .0062, .0052, .0034, .0016, -.003][row]!
        * (row < 2 ? 1 - .5 * low : row > 2 && row < 7 ? .8 + .4 * hood : 1) + .0009 * tuft);
    stone(q, color);
    // The lower lip faces up into the lamp and catches more of its light.
    if (row < 4) color.lerp(pale, .45).lerp(warm, [.76, .56, .3, .08][row]! * (1 - .25 * v));
    else color.lerp(pale, [.52, .42, .26, .08, 0][row - 4]! * (.4 + .6 * hood) * (1 + .3 * tuft));
  });
  settle(breast, i => [0, 0, 0, 0, 0, .15, .55, 1, 1][Math.floor(i / 48)]!);

  inlay(s, onOwl, 0, .537, [.023, .021, .038]);
  // Two constellations cross the back, just as on the painted sheet: a long hook, a short trail and one bright star.
  filigree(s, onBack, [[-.027, .512], [-.075, .494], [-.069, .417], [-.081, .343], [-.099, .291]]);
  filigree(s, onBack, [[-.001, .316], [.082, .268], [.096, .222]]);
  inlay(s, onBack, .106, .447, [.027, .019, .027]);
  inlay(s, onBack, -.075, .494, [.013, .011, .013]);
  inlay(s, onBack, -.077, .229, [.014, .011, .014]);

  const socket = onOwl(new THREE.Vector3(), .069, .477, -.002), white = { wide: .042, high: .042 };
  const edge = new THREE.Vector3(), under = new THREE.Vector3();
  for (const d of [-1, 1]) {
    // A wide, cool ivory eyeball, kept apart from the feathers so neither finish bleeds into the other.
    mould(s, 24, 3, [true, false], ["#faf9ff", 28.625], (q, row, a) => {
      const r = [0, .64, 1][row]!;
      onLens(q, socket, white.wide * r * Math.sin(a), white.high * r * Math.cos(a), .003 * (1 - r * r));
    }, d);
    // A cushion of down around each eye. It is fullest next to the rim, then thins out over the curve of the head until
    // its last tufts lie flat on the stone and take on its colour and light.
    const disc = mould(s, 54, 8, [false, false], ["#bccaf9", 0], (q, row, a, { color }) => {
      const u = Math.sin(a), v = Math.cos(a);
      if (row < 2) {
        const r = row ? 1.02 : .94;
        onLens(q, socket, white.wide * r * u, white.high * r * v, row ? .006 : -.002);
        color.lerp(deep, row ? .04 : .3);
        return;
      }
      // Fullest at the outer cheek. The edge parts into short tufts of uneven width, never into an even scallop.
      const shag = Math.cos(18 * a + 1.1 * Math.sin(5 * a)) * (.6 + .4 * Math.sin(7 * a + 1)) * smoothstep(u, -.5, .2);
      const full = 1 + .05 * Math.max(0, .6 * u - .8 * v) + .034 * shag * [0, 0, .15, .55, 1, 1][row - 2]!;
      let x = mask.x + mask.wide * full * u;
      // Ease the inner edges together at the bridge instead of crossing the midline.
      if (x < .02) x = .02 * Math.exp(x / .02 - 1);
      const y = mask.y + mask.high * full * v - mask.droop * u, bridge = 1 - smoothstep(x, .012, .05);
      // The flat lens stands off the round head by a different height at every angle. Carry that offset out from the rim
      // and let it fade, so the cheek, temple and brow each find their own slope down to the shell.
      onLens(edge, socket, 1.02 * white.wide * u, 1.02 * white.high * v, .006);
      onOwl(under, edge.x, edge.y, 0);
      const t = [.16, .36, .57, .77, .92, 1][row - 2]!;
      // Shallow locks of down fan out from the eye with a slight curl, with finer ones between them.
      const tuft = (.75 * Math.cos(9 * a + 2 * t + .7 * Math.sin(4 * a)) + .3 * Math.cos(18 * a - 3 * t)) * [.3, .8, 1, .7, .3, 0][row - 2]!;
      onOwl(q, lerp(edge.x, x, t), lerp(edge.y, y, t),
        [.0075, .0112, .0123, .0095, .0044, -.005][row - 2]! * lerp(1, .4, bridge) + .0013 * tuft);
      q.addScaledVector(edge.sub(under), 1 - smoothstep(t, 0, .85));
      color.lerp(fluff, [.32, .5, .6, .48, .33, .1][row - 2]! + .16 * tuft + .1 * shag * t);
      // The bridge melts into the brow from further in. Elsewhere the long tufts stay pale and stone shows between them.
      const melt = Math.min(1, [0, 0, .02, .1, .42, .95][row - 2]! * (1 - .4 * shag));
      color.lerp(stone(q, blend, d), Math.max(melt, bridge * [0, .05, .18, .48, .9, 1][row - 2]!));
    }, d);
    settle(disc, (i, x) => {
      const row = Math.floor(i / 54);
      return Math.max([0, 0, 0, 0, 0, .25, .68, 1][row]!, [0, 0, 0, .05, .22, .55, 1, 1][row]! * (1 - smoothstep(x, .012, .05)));
    }, d);
    // A large iris, almost black, rests against the inner rim, so the gaze meets just in front of the beak.
    // Only the front of the lens is cut. Red and green hold iris coordinates, drawn in so the pupil fills most of the lens
    // and its catchlight grows with it. Finish 25.09375 keeps the blink apart, as a signed closing distance in blue.
    const iris = { x: -.0115, y: 0, wide: .0275, high: .0315 };
    mould(s, 18, 5, [true, false], ["#ffffff", 25.09375], (q, row, a, { color }) => {
      const r = [0, .42, .72, .92, 1][row]!, u = r * Math.sin(a), v = r * Math.cos(a), dark = .82 * r ** .3;
      const close = iris.high * v * (1 - .18 * u * u);
      onLens(q, socket, iris.x + iris.wide * u, iris.y + close + .15 * iris.high * u * u, .0036 + .0066 * Math.sqrt(1 - r * r));
      color.setRGB(.5 + .5 * d * u * dark, .5 + .5 * v * dark, .5 + close);
    }, d);
    const lash = (q: THREE.Vector3): number => {
      const [x, y] = offLens(q, socket, d);
      return Math.max(0, y - iris.y - .15 * iris.high * ((x - iris.x) / iris.wide) ** 2);
    };

    // The folded lid unrolls over the painted white. Matte finishes from .25 to .375 encode its travel.
    // It has the colour of the down around it, so a closed eye leaves no darker disc behind.
    const lid = new Surface(), lidTint: number[] = [], lidTone = new THREE.Color("#c8d3fb");
    let below: number[] = [];
    for (let row = 0; row < 3; row++) {
      const ring = Array.from({ length: 11 }, (_, j) => {
        // The lens recedes outwards, so a level lid looks stern from above. Raise its inner corner to compensate.
        const a = -1.2 + .24 * j, v = Math.cos(a), tilt = -.003 * Math.sin(a);
        onLens(p, socket, .0439 * Math.sin(a), [.0412, .043, .0456][row]! * v + tilt - [.0015, .001, 0][row]!, [.0088, .0106, .0045][row]!);
        lidTint.push(lidTone.r, lidTone.g, lidTone.b, .25 + Math.max(0, .083 * v + tilt - .0015) * [1, .55, 0][row]!);
        return lid.point(d * p.x, p.y, p.z);
      });
      if (row) lid.join(below, ring, false);
      below = ring;
    }
    if (d < 0) lid.indices.reverse();
    pigment(s, lid, ["#c8d3fb", .25], lidTint);
    // One fine line follows the lid, is fullest past its crest and leaves the outer corner in a short flick.
    const rim = (x: number, y: number, r: number, lift = .0108): [number, number, number, number] => {
      onLens(p, socket, x, y, lift);
      return [d * p.x, p.y, p.z, r];
    };
    const kohl = "#1b1c40";
    s.curl([rim(-.038, .0185, .0004, .0065), rim(-.0145, .0402, .0018), rim(.017, .0397, .0025), rim(.045, .0135, .0004, .008)], kohl, 4, lash);

    // Each horn is a single swept brow. Its slim root climbs from beside the star onto the crown, well clear of the eye,
    // so the down above the lid stays open and the look stays mild. Past the temple three flat feathers lap one another
    // under a leading one. Only their rounded ends part, so the horn keeps one smooth outline instead of fingers.
    // The bend lies low and far out: each feather first hugs the crown, then sweeps up and back in one hollow curve.
    const brow: Point = [.25, .45, .85];
    const vane: Dye = (q, color, t) => { stone(q, color, d).lerp(pale, .3 * t * t); };
    const horn = (from: Point, bend: Point, to: Point, width: number, depth: number, sides = 10): void =>
      plume(s, d, from, bend, to, width, depth, brow, blue, quill, sides, lapis[1], .12, vane);
    horn(laid(.036, .519), [.108, .5475, -.006], [.1755, .5555, 0], .0195, .012);
    horn(laid(.038, .527), [.124, .5455, -.016], [.1855, .574, -.017], .0225, .0145);
    horn(laid(.036, .534), [.13, .5435, -.026], [.1805, .5935, -.032], .0255, .0165);
    horn(laid(.032, .54), [.126, .538, -.033], [.157, .613, -.042], .0285, .0185, 12);

    // A stout little wing lifts from the flank below its middle. One smooth shoulder runs out to a raised tip, and the
    // shorter feathers step down beneath it with only shallow notches in the edge. It sweeps back far enough to show its
    // full breadth from three quarters. The camera looks down, so that sweep lowers the tip on screen from behind.
    // The whole outline climbs outwards to make up for it, and the wing still reads as raised.
    s.limb([.16 * d, .312, 0], d, () => fan(s, d, [
      [.156, .345, 0], [.176, .368, 0], [.199, .386, 0], [.222, .403, 0], [.242, .422, 0], [.257, .435, 0], [.266, .434, 0], [.267, .421, 0],
      [.262, .402, 0], [.255, .387, .8], [.26, .381, .45], [.259, .365, .1],
      [.25, .35, 0], [.241, .341, .8], [.246, .333, .45], [.244, .318, .1],
      [.234, .304, 0], [.226, .299, .8], [.228, .291, .45], [.222, .276, .1],
      [.211, .263, 0], [.199, .256, 0], [.181, .253, 0], [.165, .265, 0], [.152, .3, 0],
    ], [.2, .326, .004], .026, .44, lapis, (q, color, t) => { stone(q, color, d).lerp(pale, .32 * t * t * t); }), "lean");

    // Three short, round toes sit tight against the shell under the lower lip, as broad as they are long.
    for (let i = -1; i <= 1; i++) {
      plume(s, d, [.088 + .012 * i, .196, .092], [.088 + .0185 * i, .2, .15 - .004 * i * i],
        [.088 + .0205 * i, .1715 + .003 * i * i, .1385 - .004 * i * i], .0128, .0125, [0, .5, .87], blue, lobe, 10, lapis[1], 0, vane);
    }
  }

  // A small, keeled beak, about as wide as it is high. The upper half runs to a point like an inverted triangle,
  // parted just enough to show its upturned corners.
  mandible(s, [.4135, .1595], [.4395, .126], .0185, .002, .006, ["#c98a38", "#e0a850"], 4, 14, .5, keen);
  mandible(s, [.4165, .157], [.4415, .126], .0198, .01, 0, ["#5c1c2a", "#8b343a"], 0, 10, .5, keen);
  mandible(s, [.4275, .1665], [.4455, .127], .0255, .0155, .003, ["#d99c45", "#f4c46c"], 4, 16, .62, keen);

  // The lantern hangs in the mouth of the well, lifted clear of the lower lip, so the village camera sees it whole.
  // Its glass is self-lit: almost white around the flame, then yellow, and amber where the wall meets the brass or turns away.
  const hang = .12, flame = new THREE.Color("#fff6c4"), yellow = new THREE.Color("#ffd75c"), amber = new THREE.Color("#ff9f2e");
  // A rolled foot with a second, narrower step holds the glass. The domed cap keeps a clear brim under its small crown.
  s.loft([
    [.2125, 0, 0, hang], [.213, .043, .043, hang], [.2165, .0498, .0498, hang], [.2215, .051, .051, hang],
    [.2262, .0482, .0482, hang], [.229, .0432, .0432, hang], [.2355, .0395, .0395, hang],
  ], brass, 20);
  turned(s, 20, [[.231, .039], [.242, .0435], [.255, .0462], [.268, .0458], [.281, .0428], [.293, .0375], [.305, .0305]], hang, ["#ffd75c", 28.5], (q, color, _, a) => {
    const heart = bell(Math.sin(a) / .8, (q.y - .259) / .021);
    color.copy(amber).lerp(yellow, Math.min(1, .25 + 1.1 * bell(Math.sin(a) / 1.5, (q.y - .261) / .032))).lerp(flame, heart);
  });
  s.loft([
    [.2995, 0, 0, hang], [.3, .0345, .0345, hang], [.3035, .0392, .0392, hang], [.3085, .0388, .0388, hang],
    [.313, .0345, .0345, hang], [.3205, .0315, .0315, hang], [.3275, .0255, .0255, hang], [.333, .0165, .0165, hang],
    [.34, .009, .009, hang], [.345, 0, 0, hang],
  ], brass, 20);
  link(s, .3505, hang, .0085, .0024);
  link(s, .3635, hang, .0085, .0024, true);
  for (const a of [-1.15, -.4, .4, 1.15]) {
    const x = Math.sin(a), z = Math.cos(a);
    s.curl([[.04 * x, .231, hang + .04 * z, .0019], [.0469 * x, .262, hang + .0469 * z, .0016],
      [.0315 * x, .305, hang + .0315 * z, .0019]], brass, 3);
  }

  // A small bell of the same blue stone swings free below the lowest point of the shell, with a gilded lip and clapper.
  // Two links leave open air above its shoulders, so it never sinks into the body when seen from behind.
  const chime = .042;
  link(s, .1325, chime, .0135, .0028);
  link(s, .108, chime, .0125, .0026, true);
  s.loft([[.012, 0, 0, chime], [.0165, .0085, .0085, chime], [.0235, .0085, .0085, chime], [.033, 0, 0, chime]], brass, 8);
  turned(s, 20, [[.027, 0], [.0275, .036], [.033, .0342], [.041, .0305], [.052, .0272], [.063, .025], [.073, .0222], [.0825, .017],
    [.09, .0095], [.0955, 0]], chime, lapis, (q, color) => { stone(q, color); });
  s.loft([[.0275, .031, .031, chime], [.0218, .0365, .0365, chime], [.0232, .0412, .0412, chime], [.0285, .042, .042, chime],
    [.0335, .034, .034, chime]], brass, 20);
}

// The chick from its low, round rump to the crown. A broad hood of down sits over a narrower body, widest at the cheeks,
// and tucks in quickly at the neck. The rump stays clear of the ground, so the thin legs can be seen.
// Rows crowd at the nape, where the down of the head laps the back, and between the chin and the brows.
// The head is pressed low and wide over a full belly and back. It tips back towards the crown, which lifts the face to the camera.
// Most of its depth lies behind the face, so in profile the back of the head balances the nest.
const down: [height: number, halfWidth: number, halfDepth: number, forward: number][] = [
  // The belly closes underneath like the end of an egg, without a flat base or a corner above the legs.
  [.068, 0, 0, -.013], [.0735, .056, .0515, -.0135], [.083, .0905, .084, -.015], [.097, .1175, .1095, -.0175],
  [.114, .1385, .1295, -.0195], [.133, .1535, .1435, -.02], [.153, .1625, .152, -.0195], [.174, .166, .155, -.018],
  [.195, .165, .1538, -.0155], [.216, .161, .1503, -.012], [.236, .1555, .1452, -.0085], [.255, .1495, .14, -.005],
  [.272, .1448, .1357, -.0003], [.287, .1455, .1363, .0047], [.3, .156, .1428, .01], [.3135, .1702, .1526, .015],
  [.329, .1818, .1602, .0195], [.3465, .1895, .165, .0222], [.3645, .193, .1675, .0226], [.3825, .1935, .1682, .022],
  [.4, .192, .1677, .021], [.4175, .1884, .1667, .0195], [.4345, .1838, .1646, .0177], [.451, .178, .1613, .0156],
  [.467, .17, .1562, .0135], [.4825, .1602, .149, .0115], [.4975, .1482, .1393, .0096], [.5115, .1338, .1275, .0079],
  [.525, .1157, .1124, .0063], [.537, .0952, .0938, .005], [.5475, .0708, .0703, .0041], [.5555, .04, .0398, .0034],
  [.56, 0, 0, .003],
];

const bell = (u: number, v: number): number => Math.exp(-u * u - v * v);
// Distance from the middle of the face. The down starts to show at about one.
const visage = { y: .457, wide: .146, high: .111 };
const faceReach = (x: number, y: number): number => Math.hypot(x / visage.wide, (y - visage.y) / visage.high);

// Relief shared by the body and everything seated on it: a broad face, the root of the beak, the forehead and the breast.
// The full forehead stands almost upright above the eyes, so their upper rims rest in the face instead of jutting out.
const contour = (x: number, y: number): number => .004 * (1 - smoothstep(faceReach(x, y), .75, 1.25))
  + .0025 * bell(x / .046, (y - .426) / .036) + .012 * bell(x / .12, (y - .51) / .032) + .006 * bell(x / .08, (y - .268) / .026);

// Cheeks turn softly under the eye, then spread sideways into the down.
const cheek = (x: number, y: number): number => {
  const across = Math.abs(x) - .107, rise = y - .412;
  return .0135 * bell(across / (across > 0 ? .052 : .036), rise / (rise > 0 ? .022 : .036));
};

const onChick: Lay = (p, x, y, lift) => {
  let i = 1;
  while (i < down.length - 2 && down[i + 1]![0] < y) i++;
  const low = down[i]!, high = down[i + 1]!, span = high[0] - low[0], t = (y - low[0]) / span;
  const rx = low[1] + t * (high[1] - low[1]), rz = low[2] + t * (high[2] - low[2]);
  const k = THREE.MathUtils.clamp(x / rx, -.985, .985), front = Math.sqrt(1 - k * k);
  const ny = -(k * k * (high[1] - low[1]) / rx + front * front * (high[2] - low[2]) / rz) / span;
  const nx = k / rx, nz = front / rz;
  const scale = lift / Math.hypot(nx, ny, nz) + contour(k * rx, y) / Math.hypot(nx, nz);
  return p.set(k * rx + nx * scale, y + ny * lift / Math.hypot(nx, ny, nz),
    low[3] + t * (high[3] - low[3]) + front * rz + nz * scale);
};

export function hearth(s: Sculpt): void {
  const p = new THREE.Vector3(), light = new THREE.Color("#ffd6be"), shade = new THREE.Color("#ea7a66");
  const peach = new THREE.Color("#ffd8bc"), rose = "#ffa488";
  // Face, breast and back are one skin. Columns gather towards the front, and clumps of down fade in around the cheeks.
  mould(s, 60, down.length, [true, true], [rose, 28.125], (q, row, turn, { color }) => {
    const a = turn - .3 * Math.sin(turn);
    const [y, rx, rz, forward] = down[row]!, u = Math.sin(a), v = Math.cos(a), x = rx * u;
    const front = smoothstep(v, 0, .3), reach = faceReach(x, y), full = Math.min(1, rx / .125);
    // The down of the head ends in short tufts over the nape. Fainter tiers above and below carry the rhythm on.
    const back = 1 - front, tier = (at: number, spread: number): number => back * Math.exp(-(((y - at) / spread) ** 2));
    const hem = tier(.306, .018), under = tier(.278, .015), soft = .45 * (tier(.356, .016) + tier(.222, .016));
    // Four columns carry each soft point of the hem, and the outer tiers are staggered against it.
    const frill = Math.cos(15 * turn + .6 * Math.sin(3 * turn)) * (hem - soft);
    // A rounded back of the head flows into the nape in one long curve.
    const occiput = .012 * smoothstep(-v, 0, .7) * Math.exp(-(((y - .42) / .07) ** 2));
    // The puffs calm down under the belly, where they would break its round outline into corners.
    const fluff = full * lerp(.4, 1, smoothstep(y, .08, .15)) * lerp(1, smoothstep(reach, .98, 1.24), front)
      * (1 - .7 * Math.min(1, hem + under));
    // Round puffs of down sit in a honeycomb, each a dome around its own centre. The creases between them zigzag,
    // because a crease that ran level around the head would read as a wrinkle.
    // Bands follow height rather than rows, so the denser rows of the face do not shrink them.
    let gap = 1, band = 0, twist = 0;
    for (let k = Math.floor(y / .058), last = k + 1; k <= last; k++) {
      const column = 6 * a / Math.PI + k / 2, across = column - Math.round(column), rise = y / .058 - k;
      const distance = 3 * across * across + rise * rise;
      if (distance < gap) { gap = distance; band = k; twist = Math.atan2(rise, Math.sqrt(3) * across); }
    }
    // Neighbouring domes meet at .77. A small offset under the root rounds the bottom of each crease.
    const tuft = (2 * Math.sqrt(1.04 - gap / .77) - 1.4) * (.85 + .15 * Math.sin(3 * a + band));
    // On the head the puffs stand fuller, and each rolls over to one side like a soft curl. The roll vanishes both at the
    // middle of a puff and in the crease, so neighbouring curls still meet without a step.
    const wool = smoothstep(y, .325, .385);
    const roll = wool * Math.sqrt(gap) * Math.max(0, 1 - gap / .77) * Math.sin(twist + 5 * Math.sqrt(gap) + band);
    // Slow, uneven ripples between the puffs keep the outline from repeating.
    const grit = Math.sin(13 * a + 83 * y) * Math.cos(9 * a - 47 * y);
    // The rump swells towards the root of the tail, so the tail grows out of it instead of sitting on top.
    // The flank does the same under each shoulder and fills the angle between the arm and the neck.
    const rump = .025 * smoothstep(-v, .2, .7) * bell(x / .085, (y - .14) / .052);
    const shoulder = .009 * bell((v - .18) / .38, (y - .252) / .03);
    // The hood is fullest at the temples and thins at the chin and crown. It rises steeply from the smooth face, then
    // falls away slowly behind, so the cream heart lies in a real frame of down.
    const upright = (y - visage.y) / visage.high / Math.max(reach, 1e-4), lip = reach - 1.2;
    const hood = front * full * Math.exp(-((lip / (lip < 0 ? .14 : .23)) ** 2)) * (1 - .45 * upright * upright);
    const swell = front * (contour(x, y) + cheek(x, y)) + fluff * (.0115 * (1 + .42 * wool) * tuft + .009 * roll + .0016 * grit) + .013 * hood * (1 + .45 * tuft)
      + occiput + rump + shoulder + .0065 * hem + .002 * soft + .0018 * frill - .0055 * under;
    // Push along the same level normal that onChick uses. It vanishes at the two poles.
    const nx = u * rz, nz = v * rx, scale = swell / (Math.hypot(nx, nz) || 1);
    q.set(x + nx * scale, y - .007 * fluff * Math.max(0, tuft) - .005 * frill, forward + rz * v + nz * scale);
    color.lerp(tuft > 0 ? light : shade, .24 * Math.abs(tuft) * fluff);
    // Pale tips over a warm hollow separate the head from the back, even at village scale.
    color.lerp(shade, .5 * under);
    color.lerp(light, .3 * hem + .22 * Math.max(0, frill));
    color.lerp(light, .3 * hood);
    // Pink dips into the middle of the hairline, as in the shader, and makes a heart of the face.
    const notch = .45 * Math.exp(-((x / .02) ** 2)) * smoothstep(y, .505, .54);
    color.lerp(peach, .95 * front * (1 - smoothstep(reach + notch + .04 * tuft, .98, 1.15)));
    // The belly is paler too, and the breast takes up light from the dish in front of it.
    color.lerp(peach, front * Math.min(.88, .85 * bell(x / .102, (y - .168) / .07) + .6 * bell(x / .09, (y - .263) / .034)));
  });

  const socket = onChick(new THREE.Vector3(), .069, .47, 0), skin = new THREE.Vector3();
  // Depth of the face itself below a point. Relief also pushes the skin sideways, so step back by that shift once.
  const rest = (x: number, y: number): number => {
    onChick(skin, x, y, 0);
    return onChick(skin, 2 * x - skin.x, y, 0).z + 1.2 * cheek(x, y);
  };
  // The eye is drawn in the plane of the lens, then laid on the curved face at a small, even height.
  const seat = (q: THREE.Vector3, x: number, y: number, height: number): void => {
    onLens(q, socket, x, y, 0);
    q.z = rest(q.x, q.y) + height;
  };
  // Eyes close to a crescent that arches upwards, like a smile. White, lens and lashes all meet on this one line and
  // the bare face shows around it, so no lid has to unroll. Distances to it are read back in the plane of the blink.
  const eye = { x: -.001, wide: .0331, high: .0327 };
  const shut = (x: number): number => -.003 - 8 * (x - eye.x) ** 2;
  const travel = (q: THREE.Vector3, d = 1): number => {
    const [x, y] = offLens(q, socket, d);
    return y - shut(x);
  };
  // The arm starts deep in the flank, surfaces along it without a step and closes around the side of the dish.
  const embrace = new THREE.CatmullRomCurve3(([
    [.098, .264, -.034], [.131, .258, .006], [.145, .247, .048], [.137, .236, .094], [.109, .2365, .146],
    [.0765, .25, .187], [.059, .2605, .206],
  ] as Point[]).map(at => new THREE.Vector3(...at)));
  for (const d of [-1, 1]) {
    // The white is only a hairline around the iris, because a broad one stares like an owl.
    // Its last ring tucks under the face all the way round, leaving no gap in profile.
    mould(s, 18, 4, [true, false], ["#ffffff", IVORY], (q, row, a, { color }) => {
      const r = [0, .62, 1, 1.05][row]!, u = Math.sin(a), v = Math.cos(a);
      seat(q, eye.x + eye.wide * r * u, eye.high * r * v, [.003, .003, .0024, -.004][row]!);
      color.setRGB(r * r * Math.max(0, v), 0, .5 + travel(q));
    }, d);
    // Only the front of the honey lens is cut. It fills the white almost to the edge, closest at the outer corner.
    // Red and green hold iris coordinates. Finish 25.125 marks blue as the signed closing distance, offset by .5.
    mould(s, 18, 5, [true, false], ["#ffffff", 25.125], (q, row, a, { color }) => {
      const r = [0, .42, .72, .92, 1][row]!, u = r * Math.sin(a), v = r * Math.cos(a);
      seat(q, eye.x + .0004 + .0314 * u, .032 * v, .0046 + .0045 * Math.sqrt(1 - r * r));
      // Iris coordinates drawn in at the top enlarge the catchlight. Let out below, they open a broad brown crescent.
      const dark = lerp(.92, .78, smoothstep(v, -.6, .5)) * r ** .2;
      color.setRGB(.5 + .5 * d * u * dark, .5 + .5 * v * dark, .5 + travel(q));
    }, d);
    // A blink slides along the flat plane of the lens while the face bulges beneath it. Each lash point sits just high
    // enough above the open eye to come to rest on the skin, so the closed line is never swallowed by the face.
    const rim = (x: number, y: number, r: number): [number, number, number, number] => {
      seat(p, x, y, .0032 + .5 * r);
      for (let i = 0; i < 2; i++) {
        const fall = travel(p);
        p.z = Math.max(p.z, rest(p.x + .141 * fall, p.y - .921 * fall) + .0014 - .363 * fall);
      }
      return [d * p.x, p.y, p.z, r];
    };
    // The upper lash follows the round top of the white and leaves the outer corner in a short flick.
    s.curl([rim(-.0277, .0219, .0005), rim(-.0112, .0325, .0016), rim(.0146, .0308, .0024), rim(.034, .0156, .0005)],
      "#48232a", 4, q => Math.max(0, travel(q, d)));
    // Two fine lashes at the outer corner keep their shape as they ride down with it.
    for (const [x, y, dx, dy] of [[.0211, .0267, .0078, .0069], [.0275, .0216, .0092, .0041]] as [number, number, number, number][]) {
      const root = rim(x, y, .0012), fall = Math.max(0, travel(p));
      s.curl([root, rim(x + dx, y + dy, .0003)], "#48232a", 3, () => fall);
    }
    // The brow is sunk to a third of its thickness and follows the forehead at four points, so it never lifts in profile.
    const brow = (x: number, y: number, r: number): [number, number, number, number] => {
      onChick(p, x, y, .0004 - .3 * r);
      return [d * p.x, p.y, p.z, r];
    };
    // A short, light arch. Its inner end stays high and the outer one falls, because a dip towards the beak reads as a frown from overhead.
    s.curl([brow(.057, .5215, .0012), brow(.068, .527, .0032), brow(.081, .5255, .0033), brow(.094, .516, .001)], "#b5624a", 4);

    // Small wings start halfway down the back of the body, just below the nape, and droop into four soft feathers.
    fan(s, d, [
      [.1325, .256, 0], [.162, .262, 0], [.192, .257, 0], [.22, .249, 0], [.24, .239, 0], [.249, .227, 0], [.246, .2155, 0],
      [.234, .2085, .8], [.2405, .2015, .45], [.2385, .19, .1], [.2285, .1815, 0],
      [.2165, .181, .8], [.22, .173, .45], [.2145, .1625, .1], [.2025, .1575, 0],
      [.1925, .162, .8], [.191, .1545, .45], [.18, .1495, .1], [.161, .156, 0], [.139, .185, 0],
    ], [.184, .219, -.04], .02, .38, ["#f4846e", 28.25], (_, color, t) => { color.lerp(light, .55 * t * t); });

    // Two short, downy wings of arms wrap closely around the breast. Each runs from a full elbow into one soft, rounded mitt
    // that cups the side of the dish and holds it against the breast. There are no separate fingers.
    // They wear the down of the body, so the shoulder has no seam. The tone deepens towards the mitt to balance the lamplight.
    sweep(s, (t, q) => { embrace.getPoint(t, q); }, {
      bands: [[0, 0, 0], [.06, .014, .013], [.15, .026, .024], [.25, .0355, .032], [.36, .0425, .0375], [.48, .046, .0405],
        // A slight wrist, then the mitt fills out again before it closes in a round end.
        [.6, .044, .0395], [.71, .0402, .0365], [.81, .0395, .0355], [.89, .0358, .032], [.95, .0272, .0245], [.985, .0152, .014], [1, 0, 0]],
      tones: [rose, "#f2937c"], finish: 28.125, sides: 16, side: d, face: t => [.71 - .23 * t, 0, -.49 + 1.36 * t],
      // Soft rolls of down along the arm give way to three shallow feather lobes at the mitt.
      swell: (a, t) => lerp(1 + .04 * Math.cos(4 * a + 6 * t), 1 + .055 * Math.cos(3 * a), smoothstep(t, .66, .88)),
    });

    // Slim legs step out from under the rump. Three long toes splay wide and taper to the ground, with one behind.
    s.limb([d * .063, .123, 0], d, () => {
      s.loft([
        [.007, 0, 0, .014, .064], [.013, .0092, .0105, .014, .064], [.034, .0076, .0082, .01, .0635],
        [.064, .0092, .01, .009, .063], [.112, .016, .016, .004, .063], [.12, 0, 0, .004, .063],
      ], ["#ee8440", 13], 8, undefined, d);
      const claw: Tones = ["#f28c48", "#cf6832"];
      for (let i = -1; i <= 1; i++) {
        plume(s, d, [.064, .009, .008], [.064 + .015 * i, .0125, .044], [.067 + .036 * i, .002, .078 - .013 * i * i],
          .0088, .0078, [0, 1, 0], claw, pad, 6, 13, 0);
      }
      plume(s, d, [.064, .008, .018], [.065, .011, -.006], [.066, .002, -.024], .0076, .0076, [0, 1, 0], claw, pad, 6, 13, 0);
    });

    // Two small, round crest leaves on each side lie flat on the hood and follow its hairline like the lobes of a heart.
    // Each one rises from the middle, arches over and comes down again at its outer end. A straight leaf that climbs
    // outwards reads as an angry brow. They wear the pink of the hood, in the matte finish that takes no gold light
    // and hardly any violet contact shadow. The face vector follows the normal of the crown, so no edge stands up.
    const leaf = (from: [number, number], bend: [number, number], to: [number, number], lift: number, width: number,
      face: (t: number) => Point): void => sweep(s, (t, q) => {
      const a = (1 - t) ** 2, b = 2 * t * (1 - t), c = t * t;
      onChick(q, a * from[0] + b * bend[0] + c * to[0], a * from[1] + b * bend[1] + c * to[1], lerp(lift, -.0012, a));
    }, {
      bands: frond.map(([t, w, h]): Band => [t, width * w, .0048 * h]), tones: ["#ea8a74", "#fbb094"], finish: 28.625,
      sides: 12, side: d, cup: .3, face,
    });
    leaf([.014, .541], [.04, .561], [.071, .542], -.0012, .0118, t => [.07 + .28 * t, .93, .4 - .2 * t - .5 * t * (1 - t)]);
    leaf([.002, .529], [.03, .5665], [.058, .535], .0014, .0118,
      t => [.06 + .32 * t + .4 * t * (1 - t), .9, .46 - .08 * t - t * (1 - t)]);
  }

  // One plump, upturned tail. It is widest where it leaves the swollen rump and narrows steadily to its tip, in the same
  // down as the back, with a faint swirl around it.
  sweep(s, (t, q) => {
    const a = (1 - t) ** 2, b = 2 * t * (1 - t), c = t * t;
    q.set(0, .135 * a + .118 * b + .2 * c, -.09 * a - .205 * b - .224 * c);
  }, {
    bands: [[0, 0, 0], [.06, .044, .039], [.15, .063, .055], [.27, .067, .0565], [.4, .0625, .0525], [.53, .0555, .047],
      [.66, .0475, .041], [.78, .0385, .034], [.88, .0282, .0255], [.955, .016, .015], [1, 0, 0]],
    tones: [rose, "#ffbea2"], finish: 28.125, sides: 18, face: () => [0, -.5, -.87],
    swell: (a, t) => 1 + .055 * Math.cos(3 * a + 9 * t),
  });

  // A short, wide beak with softly pointed tips, open in a small laugh. Coral light fills the mouth, so it never closes into
  // a dark slot. The upper half reaches clear of a smaller lower one, and side counts in fours put a vertex on each corner.
  // The upper edge dips in the middle and lifts towards both corners, which carries the smile.
  mandible(s, [.4105, .1945], [.4455, .174], .025, .002, .006, ["#e08a2c", "#f6ac42"], 13, 12, .7, blunt, .006);
  mandible(s, [.415, .1935], [.451, .174], .026, .0195, 0, ["#a8303a", "#ff9384"], 0, 8, .4, blunt, .006);
  mandible(s, [.443, .205], [.4555, .175], .0305, .0138, .002, ["#f2a236", "#ffce62"], 13, 16, .66, blunt, .0065);

  s.limb([0, .548, .016], 1, () => {
    // Glazed amber gathers in a low, round bud, draws into a slender neck, swings right, then left, and ends in a small hook.
    // Sections stay close through every bend, and the neck stays thinner than the bends are tight, so no curl folds.
    const curve = (points: Point[]): THREE.CatmullRomCurve3 =>
      new THREE.CatmullRomCurve3(points.map(at => new THREE.Vector3(...at)));
    const flame = curve([
      [0, .545, .016], [-.003, .57, .018], [-.006, .594, .018], [-.002, .613, .015], [.0105, .6285, .012], [.0225, .641, .009],
      [.0205, .654, .007], [.006, .6645, .007], [.002, .6755, .008], [.0135, .6855, .009], [.0275, .688, .009],
    ]);
    // Shallow ridges wind a quarter of the way around the bud and run out before the neck, like a flame turning on itself.
    sweep(s, (t, q) => { flame.getPoint(t, q); }, {
      bands: [[0, 0, 0], [.03, .0195, .0185], [.07, .0298, .028], [.12, .0362, .034], [.17, .0382, .036], [.22, .0365, .0342],
        [.27, .0318, .0296], [.32, .0254, .0238], [.37, .0198, .0187], [.42, .0154, .0148], [.47, .0128, .0125], [.52, .0114, .0112],
        [.57, .0105, .0104], [.62, .0098, .0098], [.67, .0092, .0092], [.72, .0086, .0086], [.78, .0078, .0078], [.84, .0069, .0069],
        [.9, .0058, .0058], [.96, .0038, .0038], [1, 0, 0]],
      tones: ["#eda743", "#d08a30"], finish: FLAME, sides: 20, face: () => [0, 0, 1], crease: "#b5661f",
      swell: (a, t) => 1 + .085 * smoothstep(t, .02, .12) * (1 - smoothstep(t, .28, .48)) * Math.cos(3 * a + 14 * t),
    });
    // Four licks rise from the foot of the bud, one towards each side. They hug its curve and end below the first bend of
    // the neck, so nothing crosses the S above them.
    for (const [points, [x, z], width, tones] of [
      [[[-.011, .549, .02], [-.0352, .564, .025], [-.0402, .586, .0235], [-.0345, .606, .019], [-.029, .62, .014]], [-1, .15], .019, ["#cf8a2e", "#e8ae4c"]],
      [[[.012, .549, .02], [.0352, .566, .0235], [.038, .588, .021], [.0328, .606, .016], [.0315, .62, .012]], [1, .15], .019, ["#cf8a2e", "#e8ae4c"]],
      [[[.004, .55, .034], [0, .565, .051], [-.009, .588, .0525], [-.006, .608, .0435], [.001, .622, .0345]], [0, 1], .0205, ["#f4bd5a", "#dc9a3c"]],
      [[[-.006, .55, .002], [.002, .566, -.0155], [.01, .588, -.0175], [.006, .608, -.011], [-.002, .622, -.0065]], [0, -1], .0205, ["#d8963a", "#e8ae4c"]],
    ] as [Point[], [number, number], number, Tones][]) {
      const lick = curve(points);
      sweep(s, (t, q) => { lick.getPoint(t, q); }, {
        bands: tongue.map(([t, w, h]): Band => [t, width * w, .0085 * h]), tones, finish: FLAME, sides: 10, cup: .3, face: () => [x, 0, z],
      });
    }
  }, "lean");

  // A shallow gold nest, level and held low against the breast. Its back is sunk in the down and both mitts overlap its
  // sides, so it rests on the body in profile too. Two cords twist around its rim and a third binds the bowl.
  // From overhead its width stands up as height in profile, so the rim stays well below the beak.
  const dish = .194;
  s.loft([
    [.254, 0, 0, dish], [.2575, .034, .023, dish], [.271, .0615, .0405, dish], [.291, .08, .053, dish],
    [.2855, .0695, .0445, dish], [.278, .0435, .0285, dish], [.278, 0, 0, dish],
  ], brass, 16);
  const binding: [y: number, wide: number, deep: number, turn: number, steps: number, tone: string][] = [
    [.292, .081, .054, 0, 20, "#f0b656"], [.292, .081, .054, Math.PI, 20, "#cf8d38"], [.274, .0675, .0445, 1, 18, "#dfa246"],
  ];
  for (const [y, wide, deep, turn, steps, tone] of binding) {
    sweep(s, (t, q) => {
      const a = 2 * Math.PI * t, twist = 4 * a + turn, r = .0045 * Math.cos(twist);
      q.set((wide + r) * Math.sin(a), y + .0045 * Math.sin(twist), dish + (deep + r) * Math.cos(a));
    }, { bands: cord(steps, .0053), tones: [tone, tone], finish: 4, sides: 4, face: () => [0, 1, 0] });
  }
  // A small flower of light opens in the dish: one cupped petal in front of two pairs, gold at the heart and pale at the tips.
  const petal: Tones = ["#ffb34d", "#fff2c6"];
  for (const d of [-1, 1]) {
    plume(s, d, [.018, .277, .199], [.052, .286, .209], [.058, .306, .207], .0145, .0095, [-.3, .25, .92], petal, pad, 8, GLOW, .3);
    plume(s, d, [.008, .277, .196], [.035, .294, .206], [.028, .319, .206], .0165, .0105, [-.2, .2, .96], petal, pad, 8, GLOW, .3);
  }
  plume(s, 1, [0, .277, .2], [0, .299, .224], [0, .324, .211], .0175, .0115, [0, .2, .98], petal, pad, 8, GLOW, .3);
  // Warm pebbles settle around it.
  for (const [x, z, r] of [[-.055, .211, .0095], [.057, .208, .0085], [.024, .229, .009], [-.022, .23, .0085],
    [-.043, .178, .008], [.041, .177, .0085], [.066, .194, .007]] as Point[]) {
    s.loft([[.277, 0, 0, z, x], [.286, r, .8 * r, z, x], [.294, .8 * r, .65 * r, z, x], [.299, 0, 0, z, x]], ["#ffc37e", GLOW], 6);
  }
}
