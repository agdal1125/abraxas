import * as THREE from "three";
import { Surface, type Sculpt } from "./turn-rig";

type Point = [number, number, number];
type Paint = [string, number];
type Tones = [root: string, tip: string];
type Band = [along: number, width: number, depth: number];
interface Glaze { color: THREE.Color; finish: number }

const { lerp, smoothstep } = THREE.MathUtils;
const brass: Paint = ["#d79844", 4];

// Feather outlines, root to tip. A lobe carries its width further along than a pad.
const lobe: Band[] = [[0, 0, 0], [.07, .5, .55], [.28, .86, .95], [.58, 1, 1], [.83, .8, .72], [.96, .42, .4], [1, 0, 0]];
const pad: Band[] = [[0, 0, 0], [.14, .66, .7], [.48, 1, 1], [.8, .82, .72], [.95, .44, .4], [1, 0, 0]];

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

interface Sweep {
  bands: Band[]; tones: Tones; finish: number; sides: number; side?: number; cup?: number;
  face: (t: number) => Point; swell?: (angle: number, t: number) => number; crease?: string;
}

// Carry an oval section along a curve. The face vector sets which way its broad side looks.
function sweep(s: Sculpt, path: (t: number, p: THREE.Vector3) => void, form: Sweep): void {
  const { bands, tones, finish, sides, side = 1, cup = 0, face, swell, crease } = form;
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
  }, side);
}

function plume(s: Sculpt, side: number, from: Point, bend: Point, to: Point, width: number, depth: number,
  face: Point, tones: Tones, bands = pad, sides = 8, finish = 28.25, cup = .24): void {
  sweep(s, (t, p) => {
    const a = (1 - t) ** 2, b = 2 * t * (1 - t), c = t * t;
    p.set(a * from[0] + b * bend[0] + c * to[0], a * from[1] + b * bend[1] + c * to[1], a * from[2] + b * bend[2] + c * to[2]);
  }, { bands: bands.map(([t, w, d]): Band => [t, w * width, d * depth]), tones, finish, sides, side, cup, face: () => face });
}

// One half of a beak, built back from its blunt tip. Its edge rises to the corners, so the open halves smile.
function mandible(s: Sculpt, tip: [y: number, z: number], root: [y: number, z: number], wide: number,
  up: number, down: number, tones: Tones, finish: number, sides: number): void {
  const end = new THREE.Color(tones[1]);
  mould(s, sides, 6, [true, false], [tones[0], finish], (p, row, a, { color }) => {
    const u = Math.sin(a), v = Math.cos(a), girth = [0, .32, .6, .85, 1, 1.02][row]!;
    const edge = lerp(tip[0], root[0], [0, .14, .38, .7, .93, 1][row]!);
    p.set(wide * girth * u, edge + (v > 0 ? up : down) * girth * v + .004 * (u * girth) ** 2,
      lerp(tip[1], root[1], [0, .06, .22, .5, .8, 1][row]!));
    color.lerp(end, 1 - row / 5);
  });
}

const cord = (steps: number, wire: number): Band[] => Array.from({ length: steps + 1 }, (_, i): Band => [i / steps, wire, wire]);

function link(s: Sculpt, y: number, z: number, radius: number, wire: number): void {
  sweep(s, (t, p) => {
    p.set(radius * Math.sin(2 * Math.PI * t), y + radius * Math.cos(2 * Math.PI * t), z);
  }, { bands: cord(8, wire), tones: [brass[0], brass[0]], finish: brass[1], sides: 4, face: () => [0, 0, 1] });
}

// The same tilted plane that Sculpt.eye gives its lens, so whites, lids and lashes sit flush around it.
function onLens(p: THREE.Vector3, centre: THREE.Vector3, x: number, y: number, lift: number): THREE.Vector3 {
  return p.set(centre.x + .932 * x - .141 * y + .333 * lift, centre.y + .921 * y + .389 * lift,
    centre.z - .362 * x - .363 * y + .859 * lift);
}

type Lay = (p: THREE.Vector3, x: number, y: number, lift: number) => THREE.Vector3;

// A bevelled gold star that follows the curve of the shell beneath it.
function inlay(s: Sculpt, lay: Lay, x: number, y: number, [top, wide, bottom]: Point, back = false): void {
  mould(s, 8, 3, [true, false], ["#ebaf5b", 4], (p, row, a) => {
    const j = Math.round(a * 4 / Math.PI);
    const r = row === 0 ? 0 : j % 2 ? wide * .32 : j === 0 ? top : j === 4 ? bottom : wide;
    lay(p, x + r * Math.sin(a), y + r * Math.cos(a), [.007, .002, -.004][row]!);
    if (back) p.set(-p.x, p.y, -p.z);
  });
}

// An egg with its weight held low. Everything on the owl is laid over this one surface.
function eggRadius(y: number): number {
  const h = THREE.MathUtils.clamp((y - .349) / .231, -1, 1);
  return Math.sqrt(1 - Math.abs(h) ** (h < 0 ? 3 : 2.4)) * (1 - .06 * h);
}

const onOwl: Lay = (p, x, y, lift) => {
  const r = eggRadius(y), k = THREE.MathUtils.clamp(x / (.186 * r + 1e-6), -.985, .985);
  const px = .186 * r * k, pz = .17 * r * Math.sqrt(1 - k * k);
  const nx = px / .186 ** 2, nz = pz / .17 ** 2;
  const ny = (eggRadius(y - .002) ** 2 - eggRadius(y + .002) ** 2) / .008;
  const scale = lift / (Math.hypot(nx, ny, nz) || 1);
  return p.set(px + nx * scale, y + ny * scale, pz + nz * scale);
};

// The front of the owl. Low jowls fill the step between the facial discs and the breast. The bare egg still carries the back.
const onFace: Lay = (p, x, y, lift) => onOwl(p, x, y, lift + .006 * bell((Math.abs(x) - .07) / .05, (y - .35) / .045));

// Turn normals towards those of the bare face, so light crosses the edge of a feathered skin without a break.
function settle(mesh: THREE.BufferGeometry, weight: (i: number, x: number, y: number, z: number) => number, side = 1): void {
  const at = mesh.getAttribute("position"), normal = mesh.getAttribute("normal"), step = .002;
  const across = new THREE.Vector3(), up = new THREE.Vector3(), from = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i < at.count; i++) {
    const x = side * at.getX(i), y = at.getY(i), w = weight(i, x, y, at.getZ(i));
    if (w <= 0) continue;
    onFace(across, x + step, y, 0).sub(onFace(from, x - step, y, 0));
    onFace(up, x, y + step, 0).sub(onFace(from, x, y - step, 0));
    across.cross(up).normalize();
    across.x *= side;
    n.set(normal.getX(i), normal.getY(i), normal.getZ(i)).lerp(across, w).normalize();
    normal.setXYZ(i, n.x, n.y, n.z);
  }
}

export function wisp(s: Sculpt): void {
  const pale = new THREE.Color("#b4c2f7"), deep = new THREE.Color("#5166cd"), p = new THREE.Vector3();
  const body = new THREE.Color("#6782e2"), fluff = new THREE.Color("#cdd7ff"), warm = new THREE.Color("#ffbd94");
  const blend = new THREE.Color();
  const well = (x: number, y: number): number => Math.hypot(x / .087, (y - .222) / .077);
  const orbit = (x: number, y: number): number => Math.hypot((Math.abs(x) - .075) / .084, (y - .432) / .094);
  const laid = (x: number, y: number): Point => onFace(p, x, y, -.004).toArray() as Point;

  // Skins that melt into the shell share its stone, so their hidden edges have no outline.
  // Glow repeats the lamplight that the shader casts on the shell but not on separate feathers.
  const stone = (q: THREE.Vector3, color: THREE.Color, glow: number): THREE.Color => {
    // Milky veins drift between darker pools, as in polished lapis.
    const vein = Math.abs(Math.sin(33 * q.x + 2.4 * Math.sin(21 * q.y + 3 * q.z)) + .6 * Math.sin(29 * q.z - 26 * q.y));
    // They quieten towards the face, where two skins of different density have to agree on a colour.
    const calm = 1 - .6 * smoothstep(q.z, .03, .1);
    color.copy(body).lerp(deep, .45 * calm * smoothstep(vein, .6, 1.4)).lerp(pale, .55 * calm * (1 - smoothstep(vein, .05, .5)));
    if (q.z > 0) color.lerp(pale, .75 * bell(q.x / .034, (q.y - .42) / .055));
    const k = glow * (1 - smoothstep(Math.hypot(q.x, q.y - .214), .067, .156)) * smoothstep(q.z, .049, .127);
    return color.setRGB(color.r * (1 - .58 * k) + .912 * k, color.g * (1 - .58 * k) + .288 * k, color.b * (1 - .58 * k) + .106 * k);
  };

  // A real opening below the breast. Vertices inside it slide out to the rim before their faces are cut.
  // Columns gather gently towards the face, where the shell carries the most relief.
  // Faces buried deep under the facial discs are dropped too, which pays for the softer edges above them.
  const shell = mould(s, 36, 18, [true, true], ["#6782e2", 28], (q, row, turn, { color }) => {
    const a = turn - .16 * Math.sin(turn), y = .349 - .231 * Math.cos(row * Math.PI / 17), r = eggRadius(y);
    q.set(.186 * r * Math.sin(a), y, .17 * r * Math.cos(a));
    const inside = Math.max(1e-4, well(q.x, y));
    if (q.z > 0 && inside < 1) onOwl(q, q.x / inside, .222 + (y - .222) / inside, 0);
    else if (q.z > .05) onFace(q, q.x, y, 0);
    stone(q, color, 0);
  }, 1, q => q.z > 0 && (well(q.x, q.y) < 1.001 || orbit(q.x, q.y) < .88));
  settle(shell, (_, x, y, z) => z > .02 ? 1 - smoothstep(orbit(x, y), 1.1, 1.4) : 0);

  // The lining deepens from lamplight at the back to lilac at the rim.
  const lining = ["#ffc48c", "#f2a981", "#d8938a", "#bb8799", "#a184ae"].map(tone => new THREE.Color(tone));
  mould(s, 24, 5, [true, false], ["#f2a981", 3], (q, row, a, { color }) => {
    const u = Math.sin(a), v = Math.cos(a), size = [0, .55, .88, .985][row];
    if (size === undefined) onOwl(q, .083 * u, .222 + .073 * v, -.012);
    else q.set(.087 * size * u, .222 + .077 * size * v, [.02, .025, .046, .078][row]!);
    color.copy(lining[row]!);
  });
  // The breast rolls into the well over a thin, lamplit lip. Outside, it thins to nothing along the curve of the shell.
  // It wears plain velvet, because the plumage finish combs one diagonal grain across every soft form.
  // Colour and normals both reach the shell one ring before the edge dives under it, so the crossing itself is never seen.
  const breast = mould(s, 28, 7, [false, false], ["#95a5ee", 0], (q, row, a, { color }) => {
    const u = Math.sin(a), v = Math.cos(a), tuft = Math.cos(7 * a) * (row === 3 ? 1 : row === 4 ? -.8 : 0);
    // The shell curls away below the lantern, leaving less room for the lower edge.
    const reach = ([-.006, -.008, -.002, .014, .034, .056, .066][row]! + [0, 0, 0, .002, .006, .009, .01][row]! * u * u)
      * (row > 2 ? 1 - .75 * Math.max(0, -v) : 1);
    onFace(q, (.087 + reach) * u, .222 + (.077 + reach) * v,
      [-.02, -.006, .0015, .0045, .0032, .0012, -.003][row]! + .0007 * tuft);
    if (row > 2) color.lerp(fluff, .22 + .08 * tuft).lerp(stone(q, blend, row > 4 ? 1 : .35), [.16, .52, .96, 1][row - 3]! - .07 * tuft);
    // The lower lip faces up into the lamp and catches more of its light.
    else color.lerp(fluff, [0, .3, .5][row]!).lerp(warm, [.75, .48, .16][row]! * (1 - .3 * v));
  });
  settle(breast, i => [0, 0, 0, 0, .4, 1, 1][Math.floor(i / 28)]!);

  inlay(s, onOwl, 0, .53, [.024, .018, .038]);
  // Raised knots on the painted constellation. The back is laid out in a turned frame.
  inlay(s, onOwl, .118, .362, [.027, .019, .027], true);
  inlay(s, onOwl, .049, .483, [.014, .012, .014], true);
  inlay(s, onOwl, -.047, .401, [.012, .01, .012], true);
  inlay(s, onOwl, -.076, .232, [.014, .012, .014], true);

  const socket = onOwl(new THREE.Vector3(), .074, .435, .004);
  const edge = new THREE.Vector3(), under = new THREE.Vector3();
  for (const d of [-1, 1]) {
    // A wide, cool ivory eyeball, kept apart from the feathers so neither finish bleeds into the other.
    mould(s, 24, 3, [true, false], ["#faf9ff", 28.625], (q, row, a) => {
      const r = [0, .033, .052][row]!;
      onLens(q, socket, r * Math.sin(a), r * Math.cos(a), .006 * (1 - (r / .052) ** 2));
    }, d);
    // Each half of the heart leaves the rim of the eye, then rolls back into the head without an outer wall.
    const disc = mould(s, 28, 7, [false, false], ["#b1bff6", 0], (q, row, a, { color }) => {
      const u = Math.sin(a), v = Math.cos(a);
      if (row < 2) {
        const radius = row ? .0525 : .0485;
        onLens(q, socket, radius * u, radius * v, row ? .006 : -.002);
        color.lerp(deep, row ? .1 : .3);
        return;
      }
      // Fuller above the bridge, so the disc does not slope into a frown from overhead.
      const full = 1 + .05 * Math.max(0, .6 * u - .8 * v) + .04 * Math.max(0, .8 * v - .6 * u);
      let x = .075 + .087 * full * u;
      // Ease the inner edges together at the bridge instead of crossing the midline.
      if (x < .02) x = .02 * Math.exp(x / .02 - 1);
      const y = .432 + .094 * full * v;
      // The flat lens stands off the round head by a different height at every angle. Carry that offset out from the rim
      // and let it fade, so the cheek, temple and brow each find their own slope down to the shell.
      onLens(edge, socket, .0525 * u, .0525 * v, .006);
      onFace(under, edge.x, edge.y, 0);
      const t = [.26, .5, .74, .92, 1][row - 2]!;
      // Shallow locks of down fan out from the eye with a slight curl, and are gone before the edge.
      const tuft = Math.cos(7 * a + 2 * t) * [.5, 1, .8, 0, 0][row - 2]!;
      onFace(q, lerp(edge.x, x, t), lerp(edge.y, y, t), [.0032, .0038, .0024, .0012, -.003][row - 2]! + .0009 * tuft);
      // Full beside the eye, then level with the shell where the two skins meet.
      q.addScaledVector(edge.sub(under), 1 - smoothstep(t, 0, 1));
      // Pale down gives way to blue stone before the edge goes under, so no outline is left to see.
      color.lerp(fluff, [.38, .8, .72, .6, .6][row - 2]! + .1 * tuft);
      color.lerp(stone(q, blend, 1), [0, .07, .4, .95, 1][row - 2]! - .07 * tuft * t);
    }, d);
    settle(disc, i => [0, 0, 0, .1, .5, 1, 1][Math.floor(i / 28)]!, d);
    // The iris hangs just below the open lid and looks slightly inwards.
    onLens(p, socket, -.013, .006, .003);
    const lash = s.eye([d * p.x, p.y, p.z], [.03, .036, .012], "azure");

    // The folded lid unrolls over the painted white. Matte finishes from .25 to .375 encode its travel.
    const lid = new Surface(), lidTint: number[] = [], lidTone = new THREE.Color("#8fa0ea");
    let below: number[] = [];
    for (let row = 0; row < 3; row++) {
      const ring = Array.from({ length: 11 }, (_, j) => {
        // The lens recedes outwards, so a level lid looks stern from above. Raise its inner corner to compensate.
        const a = -1.2 + .24 * j, v = Math.cos(a), tilt = -.004 * Math.sin(a);
        onLens(p, socket, .0525 * Math.sin(a), [.051, .053, .056][row]! * v + tilt - [.002, .001, 0][row]!, [.008, .01, .004][row]!);
        lidTint.push(lidTone.r, lidTone.g, lidTone.b, .25 + Math.max(0, .1 * v + tilt - .002) * [1, .55, 0][row]!);
        return lid.point(d * p.x, p.y, p.z);
      });
      if (row) lid.join(below, ring, false);
      below = ring;
    }
    if (d < 0) lid.indices.reverse();
    pigment(s, lid, ["#8fa0ea", .25], lidTint);
    // The fine ends settle towards the down, which now falls away from the eye.
    const rim = (x: number, y: number, r: number, lift = .011): [number, number, number, number] => {
      onLens(p, socket, x, y, lift);
      return [d * p.x, p.y, p.z, r];
    };
    s.curl([rim(-.046, .03, .0004, .008), rim(-.018, .05, .0025), rim(.02, .049, .0032), rim(.054, .012, .0003, .007)],
      "#1c1b3d", 4, lash);

    // Brows root high beside the star and spread sideways. The lowest arches over the orbit instead of pressing on it.
    const brow: Point = [.25, .45, .85];
    plume(s, d, laid(.094, .524), [.155, .522, .066], [.2, .506, .022], .015, .012, brow, ["#6f88e4", "#9babf2"], lobe);
    plume(s, d, laid(.074, .534), [.15, .53, .078], [.212, .55, .03], .018, .014, brow, ["#647ddd", "#8fa2f0"], lobe);
    plume(s, d, laid(.057, .542), [.136, .544, .08], [.206, .588, .034], .021, .016, brow, ["#728be6", "#a4b3f5"], lobe);
    plume(s, d, laid(.045, .549), [.116, .555, .074], [.17, .612, .04], .023, .018, brow, ["#647ddd", "#94a6f1"], lobe);

    s.limb([.165 * d, .241, 0], d, () => {
      const open: Point = [0, .1, 1];
      plume(s, d, [.16, .262, .01], [.225, .27, .02], [.29, .388, -.014], .029, .017, open, ["#6079db", "#8b9ef0"], lobe);
      plume(s, d, [.16, .25, .012], [.228, .25, .02], [.287, .341, -.01], .025, .015, open, ["#6d86e3", "#9dadf4"], lobe);
      plume(s, d, [.16, .238, .013], [.222, .232, .02], [.271, .299, -.006], .022, .014, open, ["#6079db", "#8b9ef0"], lobe);
      plume(s, d, [.16, .226, .013], [.208, .214, .019], [.248, .262, -.002], .02, .013, open, ["#6d86e3", "#9dadf4"], lobe);
      plume(s, d, [.156, .216, .012], [.195, .2, .017], [.222, .232, .002], .017, .012, open, ["#6079db", "#8b9ef0"], lobe);
      plume(s, d, [.15, .25, .025], [.208, .25, .042], [.245, .306, .018], .026, .014, open, ["#7089e5", "#a9b8f6"]);
      // A broad scapular drapes from the flank over the root of the wing.
      plume(s, d, [.16, .318, .058], [.206, .288, .052], [.214, .212, .032], .031, .015, [.55, .1, .83], ["#6782e2", "#9dadf4"]);
    }, "lean");

    // Toes hook over the lower curve of the shell, narrowing as they turn down.
    for (let i = -1; i <= 1; i++) {
      plume(s, d, [.075 + .012 * i, .158, .066], [.078 + .021 * i, .153, .121 - .005 * i * i],
        [.079 + .024 * i, .103 + .004 * i * i, .106], .0125, .0125, [0, .5, .87], ["#7f94ea", "#b0bdf7"], pad, 7, 28.25, 0);
    }
  }

  // A small, broad beak, parted just enough to show the upturned corners.
  mandible(s, [.346, .208], [.381, .163], .025, .002, .008, ["#c98a38", "#e0a850"], 4, 10);
  mandible(s, [.35, .204], [.384, .163], .0255, .012, 0, ["#5c1c2a", "#8b343a"], 0, 8);
  mandible(s, [.361, .222], [.384, .165], .03, .022, .003, ["#d99c45", "#f4c46c"], 4, 12);

  // The lantern hangs far enough inside the well that its base stays within the curve of the belly.
  // Its glass and base are open where they meet, and the base has no underside, since those ends are never seen.
  const hang = .076;
  s.loft([
    [.149, .037, .037, hang], [.154, .044, .044, hang],
    [.161, .043, .043, hang], [.168, .035, .035, hang],
  ], brass, 14);
  s.loft([
    [.164, .035, .035, hang], [.195, .042, .042, hang], [.222, .04, .04, hang], [.244, .03, .03, hang],
  ], ["#ffdb6b", 28.375], 14);
  s.loft([
    [.238, 0, 0, hang], [.24, .034, .034, hang], [.246, .036, .036, hang],
    [.256, .028, .028, hang], [.266, .019, .019, hang], [.272, .008, .008, hang], [.276, 0, 0, hang],
  ], brass, 14);
  link(s, .281, hang, .009, .0026);
  for (const a of [-1.1, -.37, .37, 1.1]) {
    const x = Math.sin(a), z = Math.cos(a);
    s.curl([[.036 * x, .164, hang + .036 * z, .0026], [.0435 * x, .205, hang + .0435 * z, .0024],
      [.034 * x, .243, hang + .034 * z, .0026]], brass, 3);
  }

  // The bell is cut from the same blue stone, with a gilded mouth and clapper.
  link(s, .106, 0, .0125, .003);
  s.loft([[.012, 0, 0], [.017, .009, .009], [.027, .009, .009], [.036, 0, 0]], brass, 8);
  s.loft([
    [.031, 0, 0], [.032, .035, .035], [.043, .03, .03], [.064, .025, .025],
    [.083, .019, .019], [.092, .009, .009], [.095, 0, 0],
  ], ["#7189e4", 28.25], 16);
  s.loft([[.031, .03, .03], [.026, .037, .037], [.031, .041, .041], [.038, .032, .032]], brass, 16);
}

// The chick from its low, round rump to the crown. Full shoulders keep the neck short, so the back has no long waist.
// Rows crowd at the nape, where the down of the head laps the back, and between the chin and the brows.
const down: [height: number, halfWidth: number, halfDepth: number, forward: number][] = [
  [.056, 0, 0, -.012], [.068, .094, .086, -.013], [.092, .142, .129, -.016], [.122, .169, .152, -.019],
  [.156, .179, .16, -.018], [.19, .179, .158, -.014], [.222, .1775, .155, -.009], [.25, .176, .1525, -.005],
  [.266, .1745, .1515, -.002], [.28, .174, .151, .002], [.293, .1765, .152, .0065], [.306, .181, .1535, .011],
  [.32, .1855, .1555, .016], [.336, .19, .158, .021],
  [.356, .1955, .161, .0235], [.376, .198, .162, .025], [.394, .1965, .162, .0255], [.412, .194, .161, .026],
  [.43, .1895, .159, .026], [.448, .184, .156, .026], [.466, .1765, .1515, .026], [.486, .1655, .144, .026],
  [.514, .145, .128, .025], [.541, .113, .101, .024], [.562, .07, .064, .024], [.576, 0, 0, .024],
];

const bell = (u: number, v: number): number => Math.exp(-u * u - v * v);
// Distance from the middle of the face. The down starts to show at about one.
const faceReach = (x: number, y: number): number => Math.hypot(x / .142, (y - .431) / .113);

// Relief shared by the body and everything seated on it: a broad face, the root of the beak, the forehead and the breast.
const contour = (x: number, y: number): number => .004 * (1 - smoothstep(faceReach(x, y), .75, 1.25))
  + .0025 * bell(x / .045, (y - .385) / .04) + .004 * bell(x / .07, (y - .495) / .03) + .008 * bell(x / .085, (y - .296) / .03);

// Cheeks turn quickly under the eye, then ease out into the down. The eyes are seated without them, so they lap the lower rim.
const cheek = (x: number, y: number): number => {
  const across = Math.abs(x) - .099, rise = y - .402;
  return .011 * bell(across / (across > 0 ? .042 : .033), rise / (rise > 0 ? .025 : .034));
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
  const p = new THREE.Vector3(), light = new THREE.Color("#ffcab8"), shade = new THREE.Color("#df6c70");
  const peach = new THREE.Color("#ffd3b8");
  // Face, breast and back are one skin. Columns gather towards the front, and clumps of down fade in around the cheeks.
  mould(s, 46, down.length, [true, true], ["#f79a94", 28.125], (q, row, turn, { color }) => {
    const a = turn - .3 * Math.sin(turn);
    const [y, rx, rz, forward] = down[row]!, u = Math.sin(a), v = Math.cos(a), x = rx * u;
    const front = smoothstep(v, 0, .3), reach = faceReach(x, y), full = Math.min(1, rx / .15);
    // The down of the head ends in short tufts over the nape. Fainter tiers above and below carry the rhythm on.
    const back = 1 - front, tier = (at: number, spread: number): number => back * Math.exp(-(((y - at) / spread) ** 2));
    const hem = tier(.306, .018), under = tier(.278, .015), soft = .45 * (tier(.356, .016) + tier(.222, .016));
    // Neighbouring columns dip in turn, and the outer tiers are staggered against the hem.
    const frill = (Math.round(turn * 23 / Math.PI) % 2 ? 1 : -1) * (hem - soft);
    // A rounded back of the head flows into the nape in one long curve.
    const occiput = .012 * smoothstep(-v, 0, .7) * Math.exp(-(((y - .42) / .07) ** 2));
    const fluff = full * lerp(1, smoothstep(reach, .95, 1.35), front) * (1 - .7 * Math.min(1, hem + under));
    // Clumps are staggered by height rather than by row, so the denser rows of the face do not shrink them.
    const band = Math.round(y / .058);
    const tuft = Math.cos(8 * a + Math.PI * (band % 2)) * (.75 + .25 * Math.sin(3 * a + band));
    // The hood is fullest at the temples and thins at the chin and crown. Its uneven swell never closes into a rim.
    const upright = (y - .431) / .113 / Math.max(reach, 1e-4);
    const hood = front * full * Math.exp(-(((reach - 1.22) / .2) ** 2)) * (1 - .45 * upright * upright);
    const swell = front * (contour(x, y) + cheek(x, y)) + .0065 * fluff * tuft + .007 * hood * (1 + .35 * tuft)
      + occiput + .0045 * hem + .002 * soft + .0015 * frill - .0045 * under;
    // Push along the same level normal that onChick uses. It vanishes at the two poles.
    const nx = u * rz, nz = v * rx, scale = swell / (Math.hypot(nx, nz) || 1);
    q.set(x + nx * scale, y - .007 * fluff * Math.max(0, tuft) - .005 * frill, forward + rz * v + nz * scale);
    color.lerp(tuft > 0 ? light : shade, .24 * Math.abs(tuft) * fluff);
    // Pale tips over a warm hollow separate the head from the back, even at village scale.
    color.lerp(shade, .5 * under);
    color.lerp(light, .3 * hem + .22 * Math.max(0, frill));
    color.lerp(light, .3 * hood);
    color.lerp(peach, .9 * front * (1 - smoothstep(reach + .06 * tuft, .78, 1.22)));
  });

  const socket = onChick(new THREE.Vector3(), .071, .446, .001), skin = new THREE.Vector3();
  // The lens plane is flat but the face curves away. Grip draws a point back towards a set height above the skin.
  const seat = (q: THREE.Vector3, x: number, y: number, lift: number, height: number, grip: number): void => {
    onLens(q, socket, x, y, lift);
    const rest = onChick(skin, q.x, q.y, 0).z + height;
    q.z = rest + Math.max(0, q.z - rest) * (1 - grip);
  };
  // Everything in the eye travels between these two lines, in the plane of the lens. The outer corner recedes and climbs
  // on screen from overhead, so the upper one crests towards the beak to read as a level, round arch instead of a frown.
  // The lower one falls outwards for the same reason, which keeps a half blink gentle.
  const open = (x: number): number => .0388 - (x < -.007 ? 24 : 11) * (x + .007) ** 2;
  const shut = (x: number): number => -.0285 + 7 * (x - .004) ** 2 - .1 * (x - .004);
  const lower = (x: number): number => -.0354 * Math.sqrt(Math.max(0, 1 - ((x - .004) / .03744) ** 2));
  // Read a seated point back in lens coordinates. The blink moves along the second of them.
  const onPlane = (q: THREE.Vector3, d = 1): [x: number, y: number] => {
    const dx = d * q.x - socket.x, dy = q.y - socket.y, dz = q.z - socket.z;
    return [.932 * dx - .362 * dz, -.141 * dx + .921 * dy - .363 * dz];
  };
  for (const d of [-1, 1]) {
    // The white closes with the lid but never leaves its own outline.
    mould(s, 18, 4, [true, false], ["#fff2e2", .25], (q, row, a, glaze) => {
      const r = [0, .62, 1, 1.04][row]!, u = Math.sin(a), v = Math.cos(a), x = .004 + .036 * r * u;
      // The inner shoulder is filled out to meet the raised lid, so no skin shows between them.
      const y = .034 * r * v + .015 * r * Math.max(0, -u) * Math.max(0, v);
      // The last ring tucks under the face all the way round, leaving no gap in profile.
      if (row === 3) seat(q, x, y, 0, -.005, 1);
      else seat(q, x, y, [.006, .004, 0][row]!, .003, .7 * r * r * Math.max(0, u));
      glaze.finish = .25 + Math.max(0, y - Math.max(shut(x), lower(x)));
    }, d);
    // Only the front of the honey lens is cut. Sculpt.eye would close it at its middle, baring the white below.
    // Red and green hold iris coordinates. Finish 25.0625 marks blue as the signed closing distance, offset by .5.
    mould(s, 18, 5, [true, false], ["#ffffff", 25.0625], (q, row, a, { color }) => {
      const r = [0, .42, .72, .92, 1][row]!, u = r * Math.sin(a), v = row ? r * Math.cos(a) : .05;
      const bow = 1 - .18 * u * u, x = -.004 + .027 * u;
      // The top of the lens domes up after the lid. Its lower half stays seated on the cheek.
      const y = .001 + .032 * (v * bow - .02 * u + .15 * u * u) + .002 * Math.max(0, v);
      onLens(q, socket, x, y, .001 + .011 * Math.sqrt(1 - r * r));
      color.setRGB(.5 + .5 * d * u, .5 + .5 * v, .5 + y - shut(x));
    }, d);
    const lash = (q: THREE.Vector3): number => {
      const [x, y] = onPlane(q, d);
      return Math.max(0, y - shut(x));
    };

    // A thin lid is folded above the eye and unrolls over the white, covering the skin shaded by the open eye.
    // Its hem sits just below the lashes, and its ends stay under the skin so no edge floats beside a closed eye.
    const lid = new Surface(), lidTint: number[] = [], lidTone = new THREE.Color("#ffd5bd");
    let hemline: number[] = [];
    for (let row = 0; row < 3; row++) {
      const ring = Array.from({ length: 11 }, (_, j) => {
        const across = .043 * Math.sin((j / 10 - .5) * Math.PI), x = .005 + across;
        const end = smoothstep(Math.abs(across), .034, .043);
        seat(p, x, open(x) + [-.002, .0025, .008][row]!, .004, [.0045, .0035, -.0015][row]! - .0125 * end,
          Math.max(end, .85 * smoothstep(Math.abs(x), .01, .045)));
        const travel = onPlane(p)[1] - Math.min(shut(x), lower(x) + .002);
        lidTint.push(lidTone.r, lidTone.g, lidTone.b, .25 + Math.max(0, travel) * [1, .5, 0][row]!);
        return lid.point(d * p.x, p.y, p.z);
      });
      if (row) lid.join(hemline, ring, false);
      hemline = ring;
    }
    if (d < 0) lid.indices.reverse();
    pigment(s, lid, ["#ffd5bd", .25], lidTint);
    // Lashes clear the lens at the middle of the lid. Their fine tips settle onto the skin.
    const rim = (x: number, y: number, r: number): [number, number, number, number] => {
      seat(p, x, y, .004, .0004 + 1.8 * r, .85 * smoothstep(Math.abs(x), .01, .045));
      return [d * p.x, p.y, p.z, r];
    };
    s.curl([rim(-.032, open(-.032), .0004), rim(-.012, open(-.012), .002), rim(.018, open(.018), .0028),
      rim(.048, open(.048), .0002)], "#48232a", 4, lash);
    s.curl([rim(.021, open(.021), .0021), rim(.034, .042, .0002)], "#48232a", 4, lash);
    s.curl([rim(.032, open(.032), .0021), rim(.047, .031, .0002)], "#48232a", 4, lash);
    // The cheek rises over the lower rim and flattens it into a smile.
    s.curl([rim(-.03, -.024, .0005), rim(.003, -.0325, .0046), rim(.037, -.018, .0005)], "#ffdcc5", 4);
    // The brow is sunk to a third of its thickness and follows the forehead at four points, so it never lifts in profile.
    const brow = (x: number, y: number, r: number): [number, number, number, number] => {
      onChick(p, x, y, .0004 - .3 * r);
      return [d * p.x, p.y, p.z, r];
    };
    // Its inner end stays high, because a dip towards the beak reads as a frown from overhead.
    s.curl([brow(.049, .5085, .0004), brow(.066, .5135, .0029), brow(.086, .5085, .0031), brow(.104, .492, .0004)], "#a6503f", 4);

    // Small wings hang from behind the shoulders. Each feather leaves the back, then droops, the shortest against the flank.
    const fan: Point = [.45, .15, .88];
    plume(s, d, [.142, .244, -.036], [.18, .212, -.054], [.188, .15, -.068], .019, .012, fan, ["#e9747e", "#fb9992"]);
    plume(s, d, [.143, .254, -.037], [.195, .23, -.058], [.213, .162, -.076], .021, .013, fan, ["#f08087", "#ffaca2"]);
    plume(s, d, [.144, .263, -.038], [.21, .25, -.062], [.236, .183, -.084], .022, .014, fan, ["#e9747e", "#fb9992"]);
    plume(s, d, [.144, .272, -.038], [.214, .278, -.063], [.252, .212, -.09], .023, .015, fan, ["#f28a8d", "#ffb3a7"]);

    // Plump forearms come around the breast. Two feather tips fold up over the dish.
    sweep(s, (t, q) => {
      const a = (1 - t) ** 2, b = 2 * t * (1 - t), c = t * t;
      q.set(.136 * a + .21 * b + .066 * c, .268 * a + .205 * b + .222 * c, .02 * a + .105 * b + .196 * c);
    }, {
      bands: [[0, 0, 0], [.08, .024, .02], [.26, .04, .032], [.5, .043, .034], [.72, .036, .029],
        [.9, .025, .02], [.97, .015, .012], [1, 0, 0]],
      tones: ["#f5898b", "#ffc0ae"], finish: 28.25, sides: 10, side: d,
      face: t => [.71 - .23 * t, 0, -.49 + 1.36 * t], swell: (a, t) => 1 + .05 * Math.cos(5 * a + 9 * t),
    });
    plume(s, d, [.088, .208, .184], [.072, .205, .228], [.036, .226, .238], .014, .01, [.4, -.3, .87], ["#fba19a", "#ffc9b8"], pad, 6);
    plume(s, d, [.092, .22, .183], [.083, .222, .234], [.051, .245, .245], .014, .01, [.4, -.3, .87], ["#ffaea3", "#ffd2c1"], pad, 6);

    s.limb([d * .058, .123, 0], d, () => {
      s.loft([
        [.007, 0, 0, .002, .059], [.013, .01, .011, .002, .059], [.034, .0085, .009, -.002, .059],
        [.06, .011, .012, 0, .058], [.112, .017, .017, .002, .058], [.12, 0, 0, .002, .058],
      ], ["#e87c38", 13], 8, undefined, d);
      const claw: Tones = ["#ec8440", "#c9602c"];
      for (let i = -1; i <= 1; i++) {
        plume(s, d, [.059, .008, -.004], [.059 + .012 * i, .011, .03], [.059 + .032 * i, .002, .064 - .01 * i * i],
          .0095, .008, [0, 1, 0], claw, pad, 6, 13, 0);
      }
      plume(s, d, [.059, .008, .004], [.06, .011, -.018], [.061, .002, -.034], .008, .008, [0, 1, 0], claw, pad, 6, 13, 0);
    });

    // Crest feathers part around the flame and leave a small peak over the forehead.
    plume(s, d, [.02, .57, .03], [.062, .584, .032], [.099, .545, .038], .024, .012, [.3, .95, .1], ["#c95a4e", "#ee8a74"], pad, 6);
    plume(s, d, [.018, .57, .05], [.052, .59, .078], [.086, .547, .086], .024, .012, [.2, .9, .4], ["#d4664f", "#f79c7c"], pad, 6);
    plume(s, d, [.01, .572, .06], [.024, .588, .114], [.007, .528, .147], .021, .011, [.2, .6, .77], ["#cb5c4c", "#f08d73"], pad, 6);

    // The tail lifts in a loose tuft instead of closing into a ball.
    plume(s, d, [.02, .108, -.146], [.066, .1, -.21], [.078, .142, -.208], .024, .016, [0, -.5, -.87], ["#e8757f", "#fa9a94"], pad, 6);
    plume(s, d, [.015, .116, -.148], [.045, .122, -.224], [.042, .18, -.226], .028, .019, [0, -.5, -.87], ["#ee7f86", "#ffada3"], pad, 6);
  }
  plume(s, 1, [0, .12, -.148], [0, .13, -.23], [0, .198, -.234], .032, .022, [0, -.5, -.87], ["#f38a8d", "#ffbcae"], pad, 6);

  // The lower beak drops well clear of a short, shallow upper one. The cherry mouth climbs behind it to fill the gap.
  mandible(s, [.35, .225], [.391, .174], .0285, .002, .008, ["#e08a2c", "#f6ac42"], 13, 10);
  mandible(s, [.355, .2205], [.394, .174], .026, .023, 0, ["#5a1020", "#a02a3b"], 0, 8);
  mandible(s, [.386, .228], [.401, .176], .032, .018, .002, ["#f0a035", "#ffc858"], 13, 12);

  s.limb([0, .559, .035], 1, () => {
    // Translucent amber twists up from a full bud. Its folds deepen while the body stays lit from within.
    const flame = new THREE.CatmullRomCurve3(([
      // One slow S: out over the bud, back across the middle, then a tip that turns home.
      [0, .545, .036], [-.007, .584, .038], [-.012, .62, .035], [.005, .647, .029], [.017, .668, .026], [.011, .69, .029],
    ] as Point[]).map(at => new THREE.Vector3(...at)));
    sweep(s, (t, q) => { flame.getPoint(t, q); }, {
      bands: [[0, 0, 0], [.06, .026, .024], [.16, .043, .039], [.27, .042, .037], [.38, .03, .027], [.48, .02, .018],
        [.59, .014, .014], [.7, .011, .011], [.84, .008, .008], [.94, .0048, .0048], [1, 0, 0]],
      tones: ["#ffd466", "#ffb53c"], finish: 11.375, sides: 12, face: () => [0, 0, 1], crease: "#e88424",
      swell: (a, t) => 1 + .14 * (1 - .6 * t) * Math.cos(3 * a + 9 * t),
    });
    // Outer tongues hug the bud and lean with its twist instead of standing apart like petals.
    plume(s, -1, [.014, .55, .042], [.064, .582, .05], [.012, .64, .042], .019, .012, [.6, 0, .8], ["#f59a30", "#ffc850"], pad, 8, 11.375, .3);
    plume(s, 1, [.016, .55, .042], [.066, .588, .046], [.006, .654, .038], .019, .012, [.6, 0, .8], ["#f59a30", "#ffc850"], pad, 8, 11.375, .3);
    plume(s, 1, [.002, .55, .06], [.012, .58, .102], [-.012, .634, .054], .024, .012, [0, .2, 1], ["#ffe48c", "#ffc24a"], pad, 8, 11.375, .2);
  }, "lean");

  // Two cords twist around the rim of a shallow gold nest.
  s.loft([
    [.216, 0, 0, .185], [.22, .038, .026, .185], [.236, .069, .047, .185], [.26, .088, .061, .185],
    [.254, .076, .051, .185], [.246, .045, .03, .185], [.246, 0, 0, .185],
  ], brass, 18);
  for (const turn of [0, Math.PI]) {
    const tone = turn ? "#c58433" : "#e8ac50";
    sweep(s, (t, q) => {
      const a = 2 * Math.PI * t, twist = 4 * a + turn, r = .005 * Math.cos(twist);
      q.set((.088 + r) * Math.sin(a), .261 + .005 * Math.sin(twist), .185 + (.061 + r) * Math.cos(a));
    }, { bands: cord(20, .0055), tones: [tone, tone], finish: 4, sides: 3, face: () => [0, 1, 0] });
  }
  // Warm translucent buds and pebbles, set at different heights.
  for (let i = -1; i <= 1; i++) {
    s.loft([[.244, 0, 0], [.257, .02, .016], [.272, .021, .017], [.291, .01, .009], [.308, 0, 0]],
      [i ? "#ffc9a4" : "#ffe0c0", 11.375], 6, q => {
        q.x += i * (.034 + .3 * (q.y - .257));
        q.z += .194 - .006 * i * i;
        q.y -= .22 * i * i * (q.y - .244);
      });
  }
  for (const [x, z, r] of [[-.056, .204, .009], [.058, .2, .008], [.017, .227, .0085]] as Point[]) {
    s.loft([[.247, 0, 0, z, x], [.253, r, .8 * r, z, x], [.26, .8 * r, .65 * r, z, x], [.264, 0, 0, z, x]], ["#ffb98c", 11.375], 6);
  }
}
