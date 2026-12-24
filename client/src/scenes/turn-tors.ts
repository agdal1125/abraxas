import { Color, MathUtils, Mesh, Ray, Uint8BufferAttribute, Vector3, type BufferGeometry } from "three";
import { Sculpt, Surface, turnMaterial } from "./turn-rig";

const { clamp, lerp, smoothstep } = MathUtils;
const brass: [string, number] = ["#df9c49", 4];
const bronze: [string, number] = ["#8f6c3c", 4];
const hide: [string, number] = ["#728c8c", 17];

// Join rows of points into one skin. The left side mirrors the right, including its winding.
function weave(rows: Vector3[][], side = 1, closed = true): Surface {
  const surface = new Surface();
  let last: number[] = [];
  for (const row of rows) {
    const next = row.map(p => surface.point(side * p.x, p.y, p.z));
    if (last.length) surface.join(last, next, closed);
    last = next;
  }
  if (side < 0) surface.indices.reverse();
  return surface;
}

// Colour each vertex without changing its finish.
function dye(mesh: BufferGeometry, tints: Color[]): void {
  const pigment = mesh.getAttribute("pigment");
  for (const [i, { r, g, b }] of tints.entries()) pigment.setXYZ(i, r, g, b);
}

// Lean the normals towards one rounded mass. Two skins that cross there share their light, so the join leaves no seam.
function fair(mesh: BufferGeometry, centre: Vector3, radii: Vector3, weight: (p: Vector3) => number): void {
  const place = mesh.getAttribute("position"), normal = mesh.getAttribute("normal");
  const p = new Vector3(), n = new Vector3(), round = new Vector3();
  for (let i = 0; i < place.count; i++) {
    p.fromBufferAttribute(place, i);
    round.copy(p).sub(centre).divide(radii).divide(radii).normalize();
    n.fromBufferAttribute(normal, i).lerp(round, weight(p)).normalize();
    normal.setXYZ(i, n.x, n.y, n.z);
  }
}

// The shell lining, the trunk and both arms meet at the top of the shoulder.
function shoulder(mesh: BufferGeometry): void {
  fair(mesh, new Vector3(0, .37, .045), new Vector3(.175, .105, .1), ({ x, y, z }) =>
    .75 * Math.exp(-(((Math.abs(x) - .135) / .045) ** 2) - ((y - .44) / .045) ** 2) * smoothstep(z, -.02, .03));
}

// Split shared corners so stone and forged metal keep flat planes and hard edges.
function chisel(s: Sculpt, source: Surface, paint: [string, number], tone: (face: number) => number = () => 1): void {
  const cut = new Surface(), base = new Color(paint[0]);
  for (const i of source.indices) {
    cut.indices.push(cut.point(source.vertices[3 * i]!, source.vertices[3 * i + 1]!, source.vertices[3 * i + 2]!));
  }
  dye(s.skin(cut, paint), cut.indices.map(i => base.clone().multiplyScalar(tone(Math.floor(i / 3)))));
}

// Turn a profile of heights and radii. Each ring has its own tint, so tarnish can settle in the recesses.
function lathe(s: Sculpt, profile: readonly (readonly [number, number, string])[], finish: number, sides: number,
  shape: (p: Vector3) => Vector3, side: number): void {
  const rows = profile.map(([y, r]) => Array.from({ length: r ? sides : 1 }, (_, j) => {
    const a = j * 2 * Math.PI / sides;
    return shape(new Vector3(r * Math.sin(a), y, r * Math.cos(a)));
  }));
  const tints = profile.map(([, , tint]) => new Color(tint));
  dye(s.skin(weave(rows, side), ["#ffffff", finish]), rows.flatMap((row, i) => row.map(() => tints[i]!)));
}

// A tapered finger bends in the plane across its axis. A section between each pair of joints rounds the knuckles
// and keeps the pale tip blunt.
function digit(s: Sculpt, path: [number, number, number, number][], axis: Vector3): void {
  const points: Vector3[] = [], radii: number[] = [];
  for (const [i, joint] of path.entries()) {
    points.push(new Vector3(joint[0], joint[1], joint[2]));
    radii.push(joint[3]);
    const next = path[i + 1];
    if (!next) break;
    const before = path[i - 1] ?? joint, after = path[i + 2] ?? next;
    const [x, y, z] = [0, 1, 2].map(k =>
      (9 * (joint[k]! + next[k]!) - before[k]! - after[k]!) / 16) as [number, number, number];
    points.push(new Vector3(x, y, z));
    radii.push(next[3] ? (joint[3] + next[3]) / 2 : .8 * joint[3]);
  }
  const rows = points.map((p, i) => {
    const r = radii[i]!;
    if (!r) return [p];
    const tangent = points[Math.min(i + 1, points.length - 1)]!.clone().sub(points[Math.max(i - 1, 0)]!).normalize();
    const side = axis.clone().cross(tangent).normalize(), up = tangent.clone().cross(side);
    return Array.from({ length: 7 }, (_, j) => p.clone()
      .addScaledVector(side, r * Math.cos(j * 2 * Math.PI / 7)).addScaledVector(up, r * Math.sin(j * 2 * Math.PI / 7)));
  });
  const slate = new Color(hide[0]), pale = new Color("#8a9995");
  dye(s.skin(weave(rows), hide), rows.flatMap((row, i) => row.map(() => i < rows.length - 2 ? slate : pale)));
}

// Tors kept his first casting, with one side of the mouth dented inwards.
// A dark return under the flared lip frames the little clapper, even at phone scale.
export function firstBell(): Mesh {
  const s = new Sculpt();
  s.loft([
    [.126, 0, 0], [.102, .031, .031], [.058, .047, .047], [.019, .072, .072],
    [.015, .085, .085], [.023, .093, .093], [.038, .092, .092],
    [.047, .078, .078], [.076, .059, .059], [.115, .052, .052],
    [.133, .051, .051], [.155, .042, .042], [.171, .025, .025], [.175, 0, 0],
  ], ["#aa7049", 13.375], 28, (p, _, u, v) => {
    const dent = Math.max(0, v) ** 6 * Math.max(0, 1 - p.y / .105);
    p.x += .014 * u * dent;
    p.z -= .036 * dent;
    p.y += .023 * dent;
  });
  s.ring([0, .108, 0], .053, .004, brass, [Math.PI / 2, 0, 0]);
  s.taper([0, .171, 0], .02, .029, .021, 1, ["#926136", 13]);
  s.taper([0, .036, 0], .009, .009, .15, 1, "#492622");
  s.ball([0, -.04, 0], [.027, .029, .027], ["#f3ae46", 4], undefined, 12);
  // Keep the opening visible from either side of the lifted wrist.
  s.curl([[0, .17, .013, .01], [0, .205, .036, .01], [0, .247, .037, .012],
    [0, .268, 0, .012], [0, .247, -.037, .012], [0, .205, -.032, .01],
    [0, .17, -.013, .01]], "#643b2c", 8);
  s.taper([0, .191, .026], .012, .013, .012, 1, ["#a1633f", 13]);
  s.ball([0, .266, -.023], [.045, .035, .04], hide, undefined, 10);
  for (const x of [-.026, 0, .026]) {
    s.curl([[x, .28, -.025, .015], [x, .291, .006, .015], [x, .273, .026, .014],
      [x, .251, .019, .011], [x, .249, .006, 0]], hide, 7);
  }
  s.curl([[.03, .265, -.02, .018], [.046, .258, .005, .016],
    [.039, .25, .024, .013], [.021, .257, .027, 0]], hide, 8);
  const geometry = s.finish().translate(0, -.268, .01);
  const points = geometry.getAttribute("position");
  geometry.setAttribute("restPoint", points);
  geometry.setAttribute("access", new Uint8BufferAttribute(new Uint8Array(points.count).fill(255), 1, true));
  const bell = new Mesh(geometry, turnMaterial);
  bell.position.set(.139, .155, .224);
  return bell;
}

// A broad, deep vault of glass grows out of a stone rim that lies close against the back.
// The rim flares just past the glass, so an unbroken brown edge shows from behind.
// The vault still rises behind the rim, so teal frames the shoulders from the raised front camera.
// The lower rim clears the hips, so both legs and the tail show from behind, and the upper rim leans forward to the nape.
function carapace(s: Sculpt): void {
  const lean = .28, mid = .4, drop = .212;
  const outline = [
    [.229, .4], [.212, .487], [.166, .559], [.09, .607],
    [0, .624], [-.09, .607], [-.166, .559], [-.212, .487],
    [-.229, .4], [-.227, .318], [-.19, .248], [-.107, .202],
    [0, .188], [.107, .202], [.19, .248], [.227, .318],
  ] as const;
  const section = (scale: number, depth: number) => outline.map(([x, y]) => {
    const h = (y - mid) * scale;
    return new Vector3(x * scale, mid + h, lean * h - depth);
  });
  // The winding mechanism faces outwards and back, and is dished to the curve of the vault, so its whole edge lies down.
  // Both flanks are cut to the same shallow bowl, so no stone or glass can rise through the dial.
  const hub = new Vector3(.229, .392, -.149), cant = .5, dish = 3.2;
  const seat = (p: Vector3, inset = 0) => {
    const dy = p.y - hub.y, dz = p.z - hub.z;
    // The bowl levels off beyond the edge of the dial and leaves the rest of the shell alone.
    const bow = dish * Math.hypot(1, cant) * Math.min(dy * dy + (1 + cant * cant) * dz * dz, .0066);
    const face = hub.x + cant * dz - bow - inset;
    return p.setX(clamp(p.x, -face, face));
  };
  // A full cushion of skin swells past the inner edge of the stones and rolls into the nape and shoulders,
  // so the shell sits on the back with no hollow behind the neck or the arms.
  // The outer row ends inside the hollow stones, past the sunken joints, and the inner row ends inside the neck.
  const soften = (row: Vector3[]) => row.flatMap((b, i) => {
    const n = row.length, a = row[(i + n - 1) % n]!, c = row[(i + 1) % n]!, d = row[(i + 2) % n]!;
    return [b, b.clone().add(c).multiplyScalar(9).sub(a).sub(d).divideScalar(16)];
  });
  const cushion = [section(.84, .04), section(.775, -.01), section(.68, -.042), section(.5, -.067),
    section(.28, -.076)].map(soften);
  const flesh = ["#667d80", "#6e8788", hide[0], hide[0], hide[0]].map(c => new Color(c));
  const lining = s.skin(weave(cushion), hide);
  dye(lining, cushion.flatMap((row, i) => row.map(() => flesh[i]!)));
  shoulder(lining);

  // Sixteen hewn stones. Neighbours meet at the same sunken joint, so there is no gap to fill.
  // Their back faces close over the edge of the glass. The lower stones run further back, so the rim shows from behind.
  const stones = new Surface();
  // The stones are shallow and lie against the back, so in profile they edge the vault instead of boxing it in.
  // A worn chamfer turns each front face into the outer edge, and an off-centre ridge breaks every stone differently.
  const lip = [[.86, .05, .024], [.95, .036, .04], [.955, .004, .012], [.885, -.014, 0], [.73, -.002, 0]] as const;
  for (let i = 0; i < 16; i++) {
    const a = outline[i]!, b = outline[(i + 1) % 16]!, chip = ((i * 5) % 7 - 3) * .003;
    let last: number[] = [];
    for (const [course, [size, front, trail]] of lip.entries()) {
      const row = [0, .1, .4 + .05 * (i % 5), .9, 1].map((t, column) => {
        const joint = t === 0 || t === 1, ridge = column === 2 && size > .88, rise = lerp(a[1], b[1], t) - mid;
        const k = joint ? .87 + (size - .87) * .7
          : (size > .88 ? size + chip : size) + (ridge ? .0035 * ((3 * i + 2 * course) % 5 - 1) : 0);
        // Only the outer edge flares: widest on the flanks, less at the nape, and slightly deeper under the vault.
        const flare = course === 1 || course === 2 ? 1 : 0;
        const x = lerp(a[0], b[0], t) * k * (1 + flare * (.12 - .08 * smoothstep(rise, .08, .2)));
        const h = rise * k * (1 + flare * .07 * clamp(-rise / drop, 0, 1));
        const depth = (joint ? .02 + (front - .02) * .85 : front) + trail * clamp(-rise / drop, 0, 1)
          - (ridge ? .003 * ((2 * i + course) % 3 - 1) : 0);
        const p = seat(new Vector3(x, mid + h, lean * h - depth), joint ? .004 : 0);
        return stones.point(p.x, p.y, p.z);
      });
      if (last.length) stones.join(last, row, false);
      last = row;
    }
  }
  chisel(s, stones, ["#9a7358", 17.375], face => {
    const tone = .88 + ((Math.floor(face / 32) * 5) % 7) * .035, column = Math.floor(face % 8 / 2);
    return column === 1 ? tone : column === 2 ? tone * .94 : tone * .68;
  });

  // Irregular cut glass over a deep, round vault. It is widest just behind the stones and stays inside their outer edge.
  // The depth eases off above and below, so the crown sits lower behind the head and the bottom rim stays exposed.
  const breadth = .238, reach = (h: number) => h > 0 ? .222 : .172;
  const dome = (x: number, y: number) => {
    const h = y - mid, r = Math.hypot(x / breadth, h / reach(h));
    return lean * h - .088 - (.178 - .12 * Math.abs(h)) * Math.sqrt(Math.max(0, 1 - r * r));
  };
  const node = (a: number, r: number, lift: number) => {
    const n = Math.sin(a), x = breadth * r * Math.cos(a), y = mid + reach(n) * r * n;
    return new Vector3(x, y, dome(x, y) - lift);
  };
  const girdle = (upper: [number, number, number], lower: [number, number, number], trail = 0) => outline.map(([x, y]) => {
    const [wide, tall, depth] = y >= mid ? upper : lower, h = (y - mid) * tall;
    return seat(new Vector3(x * wide, mid + h, lean * h - depth - trail * clamp(-h / drop, 0, 1)), .005);
  });
  // The glass turns under its widest ring and tucks in below the back faces of the stones, like a gem in its setting.
  const outer = girdle([.9, .9, .036], [.9, .85, .044], .022);
  // A hidden return seals the sunken joints. Above it turns inwards, and below it runs out into the stones.
  chisel(s, weave([outer, girdle([.86, .86, .026], [.93, .93, .042], .026)]), ["#075a50", 9],
    face => .74 + .09 * ((Math.floor(face / 2) * 3) % 5));
  // Uneven rings of knots break the vault into close-set crystal planes. Long and short radii alternate,
  // so the planes interlock like a rough gem and never line up as a rosette.
  // The last ring is the widest and strays least, which keeps the outline full.
  const rings = ([[1, .05, 0], [7, .31, .04], [12, .6, .04], [17, .87, .035], [18, 1, .01]] as const)
    .map(([count, radius, stray], row) => Array.from({ length: count }, (_, j) => {
      const drift = ((3 * j + 2 * row) % 5 - 2) / 2, chip = ((5 * j + row) % 7 - 3) / 3;
      const a = (j + .3 + .24 * drift) * 2 * Math.PI / count;
      return seat(node(a, radius + stray * ((j % 2 ? 1 : -1) + .3 * chip), .001 + .0025 * chip), .005);
    }));
  const glass = new Surface(), tints: Color[] = [], finishes: number[] = [];
  const teal = ["#08705c", "#06504f", "#0b826c", "#053f42", "#127668", "#076253", "#3c6a7a"].map(c => new Color(c));
  const lustre = new Color("#3f9f8c"), mist = new Color("#477f8b");
  const facet = (corners: Vector3[], tint: Color, finish = 9) => {
    for (const p of corners) {
      glass.indices.push(glass.point(p.x, p.y, p.z));
      tints.push(tint);
      finishes.push(finish);
    }
  };
  // Two neighbouring triangles form one cut pane with a shallow fold. Its table stands just proud of the knots,
  // so a narrow bevel runs down to every shared edge and catches the light as the shell turns.
  let panes = 0;
  const pane = (first: Vector3[], second?: Vector3[]) => {
    let rim = first;
    if (second) {
      const mate = second, at = first.findIndex(p => !mate.includes(p)), far = mate.find(p => !first.includes(p))!;
      rim = [first[at]!, first[(at + 1) % 3]!, far, first[(at + 2) % 3]!];
    }
    const centre = rim.reduce((sum, p) => sum.add(p), new Vector3()).divideScalar(rim.length), normal = new Vector3();
    let girth = 0;
    for (const [i, p] of rim.entries()) {
      const next = rim[(i + 1) % rim.length]!;
      normal.add(p.clone().sub(centre).cross(next.clone().sub(centre)));
      girth += p.distanceTo(next);
    }
    const inset = clamp(.0042 * girth / normal.length(), .07, .28);
    normal.normalize();
    const table = rim.map(p => p.clone().lerp(centre, inset).addScaledVector(normal, .0011));
    // The sky already lifts the upper planes, so their pigment is deeper. A few planes facing back are misted.
    const k = panes++, depth = 1 - .38 * Math.max(0, normal.y), misted = k % 9 === 4 && normal.z < -.62;
    const tint = (misted ? mist : teal[3 * k % teal.length]!).clone().multiplyScalar(depth);
    const finish = misted ? 9.125 : 9;
    if (second) {
      facet([table[0]!, table[1]!, table[3]!], tint, finish);
      facet([table[1]!, table[2]!, table[3]!], tint.clone().multiplyScalar(1.18), finish);
    } else facet(table, tint, finish);
    const bevel = tint.clone().lerp(lustre, .45 * depth);
    for (const [i, p] of rim.entries()) {
      const j = (i + 1) % rim.length;
      facet([p, rim[j]!, table[i]!], bevel);
      facet([rim[j]!, table[j]!, table[i]!], bevel);
    }
  };
  for (const [row, ring] of [...rings.slice(1), outer].entries()) {
    // Rings have different counts, so step along whichever one lags behind. The central knot never steps.
    const core = rings[row]!, steps = core.length > 1 ? core.length : 0, band: Vector3[][] = [];
    for (let i = 0, j = 0; i < steps || j < ring.length;) {
      const p = core[i % core.length]!, q = ring[j % ring.length]!;
      if ((i + .5) / steps < (j + .5) / ring.length) band.push([p, core[++i % core.length]!, q]);
      else band.push([ring[++j % ring.length]!, q, p]);
    }
    for (let i = 0; i < band.length; i += 2) pane(band[i]!, band[i + 1]);
  }
  const crystal = s.skin(glass, ["#08705c", 9]);
  dye(crystal, tints);
  for (const [i, finish] of finishes.entries()) crystal.getAttribute("pigment").setW(i, finish);
  // Raised studs sit on the knots of the painted constellation. Each is set square into the plane it lands on.
  const corner = (i: number) => new Vector3().fromArray(glass.vertices, 3 * i);
  for (const [x, y, r] of [[-.159, .3, .008], [-.097, .371, .006], [-.129, .446, .009],
    [.002, .508, .007], [.105, .465, .006], [.158, .323, .009], [.042, .289, .006]] as const) {
    const ray = new Ray(new Vector3(x, y, -1), new Vector3(0, 0, 1)), hit = new Vector3();
    const at = new Vector3(x, y, dome(x, y)), out = new Vector3(0, 0, -1);
    let nearest = Infinity;
    for (let i = 0; i < glass.count; i += 3) {
      const a = corner(i), b = corner(i + 1), c = corner(i + 2);
      if (!ray.intersectTriangle(a, b, c, true, hit) || hit.z >= nearest) continue;
      nearest = hit.z;
      at.copy(hit);
      out.copy(b.sub(a)).cross(c.sub(a)).normalize();
    }
    const up = new Vector3(0, 1, 0).addScaledVector(out, -out.y).normalize(), across = out.clone().cross(up);
    s.loft([[-.012, r, r], [.004, r, r], [.009, 0, 0]], bronze, 6, p => {
      const { x: u, y: rise, z: v } = p;
      p.copy(at).addScaledVector(across, u).addScaledVector(out, rise).addScaledVector(up, v);
    });
  }
  for (const [x, y] of [[.16, .505], [-.16, .505], [.177, .3], [-.177, .3]] as const) {
    s.loft([[-.003, .013, .015], [.006, 0, 0]], bronze, 8, (p, _, u) => {
      const arm = Math.abs(u) > .6 && Math.abs(u) < .8 ? .34 : 1;
      const dy = -p.z * arm;
      p.set(x + p.x * arm, y + dy, lean * (y + dy - mid) + .0105 + p.y);
    });
  }

  for (const d of [-1, 1]) {
    // A thin, open winding train follows the bowl of the seat, halfway up the flank. The gaps between the wheels are real,
    // so the teeth keep their outline at any angle. Heights are measured from the curved seat along the arbor.
    // Mirrored surfaces list their faces in reverse, so the tones below count from the other end.
    const n = 1 / Math.hypot(1, cant), t = cant * n;
    const axis = (p: Vector3) => {
      const { x, z } = p, y = p.y - dish * (x * x + z * z);
      return p.set(hub.x + n * y + t * z, hub.y - x, hub.z - t * y + n * z);
    };
    // Dark hammered bronze. Only the slim lip is worn bright. The short hoop tapers inwards and sinks into the glass.
    lathe(s, [[-.022, .071, "#3d2e1c"], [.0012, .0785, "#6a502d"], [.005, .0772, "#a98249"],
      [.005, .0724, "#a98249"], [.0008, .0708, "#3d2e1c"]], 13, 20, axis, d);
    // The middle of the backing stands higher, since its straight spokes would otherwise dip below the bowl.
    lathe(s, [[.0008, .0714, "#0b4a48"], [.0036, 0, "#0b4a48"]], 9, 20, axis, d);
    // Each tooth has a flat root, two flanks and a flat crown.
    const cog = (teeth: number, tip: number, root: number, height: number) => Array.from({ length: 4 * teeth }, (_, j) => {
      const a = (Math.floor(j / 4) + [0, .4, .52, .88][j % 4]!) * 2 * Math.PI / teeth, r = j % 4 < 2 ? root : tip;
      return axis(new Vector3(r * Math.sin(a), height, r * Math.cos(a)));
    });
    // The great wheel is a toothed ring on five ridged spokes, with a real inner wall.
    // Dark glass shows between them, around a small pinion.
    chisel(s, weave([cog(12, .0665, .0565, .0008), cog(12, .0665, .0565, .0048), cog(12, .045, .045, .0058),
      cog(12, .044, .044, .0008)], d), ["#9a7643", 13], face => [.72, 1, .6][Math.floor((d > 0 ? face : 287 - face) / 96)]!);
    for (let i = 0; i < 5; i++) {
      const a = (i + .3) * 2 * Math.PI / 5, sin = Math.sin(a), cos = Math.cos(a);
      s.skin(weave([.0455, .017].map(r => [-.005, 0, .005].map(w =>
        axis(new Vector3(r * sin + w * cos, w ? .0008 : .0054, r * cos - w * sin)))), d, false), ["#87663a", 13]);
    }
    chisel(s, weave([cog(6, .0255, .019, .0008), cog(6, .0255, .019, .0062), [axis(new Vector3(0, .0078, 0))]], d),
      ["#8c6a3b", 13], face => (d > 0 ? face : 71 - face) < 48 ? .74 : 1);
    s.loft([[.0055, .0115, .0115], [.0098, .009, .009], [.0118, 0, 0]], bronze, 6, axis, d);
    // A small, round-shouldered bell hangs clear of the hip, close under the lower stones.
    s.limb([.196 * d, .272, -.068], 1, () => {
      const hang = (p: Vector3) => p.set(p.x + .196, p.y, p.z - .068);
      // From the clapper up through the dark mouth, then over the rolled lip and the shoulder to the crown.
      lathe(s, [
        [.167, 0, "#7d5b30"], [.1695, .0078, "#7d5b30"], [.1765, .0075, "#4a3620"], [.184, .0195, "#3b2c1c"],
        [.1765, .0278, "#8f6d3b"], [.1785, .0296, "#b18a4e"], [.187, .0262, "#94703d"], [.2045, .0238, "#94703d"],
        [.2205, .0168, "#806034"], [.2285, .0055, "#5c4326"],
      ], 4, 12, hang, d);
      // A collared link runs up between the stones and holds the crown of the bell.
      s.loft([[.2255, .0052, .0052], [.2315, .0078, .0078], [.2375, .0045, .0045], [.292, .004, .004]], bronze, 6, hang, d);
    }, "lean");
  }
}

// The grip, the haft and the head share one axis.
const haft = new Vector3(.371, .929, 0), across = new Vector3(.929, -.371, 0);
const grip = (along: number, side: number, forward: number) => new Vector3(-.108, .225, .224 + forward)
  .addScaledVector(haft, along).addScaledVector(across, side);

function hammer(s: Sculpt): void {
  // The haft swells at the pommel, narrows under the hand and shows its end above the head.
  s.skin(weave(([[-.106, 0], [-.106, .0112], [-.1015, .015], [-.088, .0156], [-.044, .0126], [.03, .012],
    [.0705, .0118], [.1385, .011], [.14, 0]] as const).map(([along, r]) => Array.from({ length: r ? 8 : 1 }, (_, j) =>
    grip(along, r * Math.sin(j * Math.PI / 4), r * Math.cos(j * Math.PI / 4))))), "#82492d");
  // A squared block with chamfers. A cut shoulder sets off both flared striking faces.
  // It stands clear of the thumb, so the haft shows between the hand and the head.
  const slab = (t: number, k: number) => ([[-.022, .029], [.022, .029], [.029, .022], [.029, -.022],
    [.022, -.029], [-.022, -.029], [-.029, -.022], [-.029, .022]] as const)
    .map(([a, z]) => grip(.101 + 1.1 * a * k, -1.1 * t, 1.1 * z * k));
  chisel(s, weave([
    [grip(.101, .0567, 0)], slab(-.0515, .82), slab(-.049, .97), slab(-.041, 1.05), slab(-.0325, 1.04), slab(-.0295, .95),
    slab(.0295, .95), slab(.0325, 1.04), slab(.041, 1.05), slab(.049, .97), slab(.0515, .82), [grip(.101, -.0567, 0)],
  ]), ["#8a6852", 13]);
  s.loft([[-.004, .0105, .0105], [.003, .0105, .0105], [.0065, .008, .008], [.0085, 0, 0]], bronze, 10,
    p => { p.set(-.0705 + p.x, .3188 - p.z, .254 + p.y); });
}

// Height, half width, then the depth in front of and behind the ear line.
// The jaw tapers into the neck, and one course runs along the line of the mouth.
// The outline is an egg standing on its broad end: full cheeks level with the mouth, then one long taper
// past the temples to a narrow crown between the horns.
const skull = [
  [.455, .068, .064, .066], [.473, .099, .0915, .084], [.4885, .1145, .1045, .0915],
  [.502, .1235, .1115, .0955], [.513, .1282, .1147, .0978], [.5172, .1294, .1158, .0985],
  [.5215, .1303, .1167, .099], [.526, .131, .1175, .0994], [.5305, .1315, .1182, .0998],
  [.5415, .1322, .1196, .1008], [.5535, .1322, .1204, .1017],
  [.566, .131, .121, .1026], [.579, .1288, .1212, .1033], [.592, .1256, .1211, .1035],
  [.606, .1213, .1198, .1025], [.621, .1155, .1165, .0995], [.638, .1078, .1105, .0945],
  [.656, .0968, .0995, .086], [.673, .0815, .083, .0725], [.6875, .0585, .0575, .0515],
  [.6955, .031, .029, .0275],
] as const;
const earLine = .126;
const swell = (v: number, centre: number, width: number) => Math.exp(-(((v - centre) / width) ** 2));

// The bridge runs down between the eyes into a broad, blunt muzzle. Everything is modelled in one skin.
function relief(x: number, y: number): number {
  // The socket is shallow and ends sooner below the eye, so the cheek rises straight to the lower lid.
  const rise = y - .594, across = x - .067;
  const socket = Math.max(0, 1 - (across / (across > 0 ? .04 : .052)) ** 2 - (rise / (rise > 0 ? .042 : .036)) ** 2);
  // The front of the muzzle is nearly flat. On a rounder one the level mouth would curl into a smile from above.
  // The bridge meets it in a long slope, so the profile never turns up into a separate snout.
  return .0305 * Math.exp(-((x / .068) ** 4)) * swell(y, .538, .0335)
    + .0155 * swell(x, 0, .027) * swell(y, .583, .036)
    + .007 * swell(x, 0, .024) * swell(y, .5545, .013)
    + .012 * swell(x, 0, .05) * swell(y, .491, .017)
    + .0125 * swell(x, .091, .035) * swell(y, .535, .025)
    // The brow ridge is firm and level. It carries the resolve of the face, so no drawn wrinkle has to.
    + .008 * swell(x, .062, .04) * swell(y, .646 - .04 * (x - .036), .016)
    // The crease follows the line of the mouth.
    - .005 * swell(y, .5215 - 1.25 * x * x, .006) * (1 - smoothstep(x, .046, .07))
    - .016 * socket;
}

// Find the skin between two courses, so the mouth and nostrils lie on it.
function skin(x: number, y: number): number {
  const k = Math.max(1, skull.findIndex(row => row[0] >= y));
  const low = skull[k - 1]!, high = skull[k]!, t = (y - low[0]) / (high[0] - low[0]);
  const width = lerp(low[1], high[1], t), depth = lerp(low[2], high[2], t);
  return earLine + depth * Math.max(0, 1 - (x / width) ** 2) ** .4 + relief(Math.abs(x), y);
}

function head(s: Sculpt): void {
  // Three quarters of the columns describe the face. The nape needs far fewer.
  const angles = Array.from({ length: 44 }, (_, j) => Math.PI / 180
    * (j < 17 ? j * 84 / 16 : j < 28 ? 84 + (j - 16) * 16 : 360 - (44 - j) * 84 / 16));
  const surface = weave([[new Vector3(0, .449, .13)], ...skull.map(([y, width, front, back]) => angles.map(a => {
    const x = width * Math.sin(a), c = Math.cos(a);
    const z = Math.sign(c) * Math.abs(c) ** .8 * (c > 0 ? front : back);
    return new Vector3(x, y, earLine + z + relief(Math.abs(x), y) * Math.min(1, Math.max(0, 3 * c)));
  })), [new Vector3(0, .6985, earLine)]]);
  const slate = new Color(hide[0]), pale = new Color("#a9a79b"), dusk = new Color("#566a70"), crown = new Color("#657d82");
  const tints: Color[] = [];
  for (let i = 0; i < surface.vertices.length; i += 3) {
    const x = Math.abs(surface.vertices[i]!), y = surface.vertices[i + 1]!, z = surface.vertices[i + 2]!;
    tints.push(slate.clone().lerp(crown, .45 * smoothstep(y, .61, .69))
      .lerp(pale, .5 * swell(x, 0, .058) * swell(y, .535, .032) * smoothstep(z, .2, .26))
      // Only the crease above the lid is shaded. The skin under the eye stays clear.
      .lerp(dusk, .06 * swell(x, .067, .04) * swell(y, .627, .012) * smoothstep(z, .16, .21)));
  }
  dye(s.skin(surface, hide), tints);

  // The corners recede around the muzzle, so they sit slightly lower. The line then reads level up close,
  // without drooping, and stays quiet from the raised camera.
  const mouth = [-1, 1].map(edge => Array.from({ length: 17 }, (_, i) => {
    const x = (i - 8) * .0065, t = (x / .0525) ** 2;
    const y = .5215 - .0034 * t - .0012 * swell(x, 0, .012) + edge * (.002 - .0015 * t);
    return new Vector3(x, y, skin(x, y) + .002);
  }));
  s.skin(weave(mouth, 1, false), "#2b232b");
  for (const d of [-1, 1]) {
    const nostril = Array.from({ length: 8 }, (_, j) => {
      const a = j * Math.PI / 4, x = .0138 + .0036 * Math.cos(a), y = .5545 + .0025 * Math.sin(a) + .0012 * Math.cos(a);
      return new Vector3(x, y, skin(x, y) + .0018);
    });
    s.skin(weave([nostril, [new Vector3(.0138, .5545, skin(.0138, .5545) + .0018)]], d), "#2b232b");
    gaze(s, d);

    // A slim, level brow, barely darker than the skin. Any clear fall towards the temple looks sorrowful up close.
    // Both long edges sink into the skin and both ends taper out.
    s.skin(weave([-1, 0, 1].map(edge => Array.from({ length: 9 }, (_, i) => {
      const x = .034 + .055 * i / 8, arch = Math.sin(Math.PI * i / 8);
      const y = .6422 + .0036 * arch - .0018 * i / 8 + edge * (.0005 + .0025 * arch);
      return new Vector3(x, y, skin(x, y) + (edge ? -.0018 : .0005 + .0016 * arch));
    })), d, false), ["#647a7c", 17]);

    // Weathered mineral horns, broken into flat planes. Full, rounded knobs lean out over the forehead.
    // Alternate courses are staggered, so the planes interlock and no seam runs up the stone as the head turns.
    const horn = ([[.632, .029, .032, .151, .07], [.648, .0385, .041, .151, .0725], [.668, .0445, .0455, .1505, .075],
      [.69, .0455, .045, .1485, .077], [.711, .041, .04, .1465, .0783], [.7285, .0305, .03, .144, .0787],
      [.7375, .0155, .0155, .143, .0786]] as const).map(([y, rx, rz, z, x], row) =>
      Array.from({ length: 12 }, (_, j) => {
        const a = (j + .5 * (row % 2)) * Math.PI / 6, k = .93 + .013 * ((7 * j + 5 * row) % 11);
        return new Vector3(x + k * rx * Math.sin(a), y + .0013 * ((5 * j + 3 * row) % 7 - 3), z + k * rz * Math.cos(a));
      }));
    chisel(s, weave([...horn, [new Vector3(.0785, .7425, .143)]], d), ["#8c8984", 17.375],
      face => .86 + .035 * ((face * 5) % 8));
  }
}

// Only the visible cap of the eye is modelled. A flat, steady upper lid crops the top of the large iris, and ivory shows
// at both corners, so the gaze is firm without glaring or staring. Both share one curved surface sunk into the socket.
function gaze(s: Sculpt, d: number): void {
  const width = .039, above = .0222, below = .0245;
  // The middle axis is the direction in which the shared blink closes a lens. The other two follow the cheek.
  // The outer half also curves back around the skull, so the eye never stands proud in profile.
  const place = (e: number, f: number, out: number) => {
    const h = out - .007 * Math.max(0, e / width) ** 2;
    return new Vector3(.067 + .915 * e - .141 * f + .3785 * h, .589 - .02 * e + .921 * f + .3889 * h,
      .23 - .403 * e - .363 * f + .8399 * h);
  };
  // The corners are level up close. The outer one recedes, so the raised camera lends the eye a slight, resolute slant.
  const tilt = -.0008;
  const opening = (degrees: number) => {
    const c = Math.cos(degrees * Math.PI / 180), n = Math.sin(degrees * Math.PI / 180);
    return { c, n, e: width * c, f: tilt * c + (n > 0 ? above * n ** .76 : -below * (-n) ** 1.05) };
  };
  // A blink brings the upper lid down to the lower rim, as on a resting tortoise.
  const rim = (e: number) => {
    const c = clamp(e / width, -1, 1);
    return tilt * c - below * (1 - c * c) ** .525;
  };
  const crest = (e: number) => {
    const c = clamp(e / width, -1, 1);
    return tilt * c + above * (1 - c * c) ** .38;
  };
  // The cap is shallow, so the lid that slides over it can stay close to the line of the cheek.
  const bulge = (e: number, f: number) => {
    const c = e / width, k = f - tilt * c;
    return .0048 - .0078 * Math.min(1, c * c + (k / (k > 0 ? above : below)) ** 2);
  };
  // Lens and ivory fold up just behind the closed lash, not onto the lower rim, so no pale line shows under the lid.
  const shut = (e: number, f: number) => .001 + Math.max(0, f - rim(e) - .0045);
  // Keep the lid displacement independent of the projected iris coordinates.
  const spokes = Array.from({ length: 24 }, (_, j) => 7.5 - 15 * j);
  const ring = (r: number) => spokes.map((degrees): [number, number] =>
    [r * Math.cos(degrees * Math.PI / 180), r * Math.sin(degrees * Math.PI / 180)]);
  const centre: [number, number][] = [[0, .03]], limbus = ring(1);
  // The lid cuts across the top of the iris. Clipped points keep their true iris coordinates, so the disc stays round.
  // Both irises sit slightly towards the nose, so the gaze meets on whoever stands in front of him.
  const level = .0008, inward = -.0045;
  const locate = ([x, y]: [number, number]) => {
    const e = .0265 * x + inward, f = clamp(.0265 * y + level, rim(e) + .0012, crest(e) - .0015);
    return { e, f, v: (f - level) / .0265 };
  };
  const settle = (p: [number, number]) => {
    const { e, f } = locate(p);
    return place(e, f, bulge(e, f));
  };
  const discs = [centre, ring(.58), limbus];
  const glass = s.skin(weave(discs.map(row => row.map(settle)), d), ["#ffffff", 21.25]).getAttribute("pigment");
  for (const [i, p] of discs.flat().entries()) {
    const { e, f, v } = locate(p);
    glass.setXYZW(i, .5 + .5 * d * p[0], .5 + .5 * v, .5 + shut(e, f), 21.25);
  }
  // Matte codes from .25 carry the same displacement.
  // The ivory warms towards the lids. Red stays above .92, where the shader recognises the white of an eye.
  const edge = spokes.map(opening), ivory = new Color("#f7f0e8"), shaded = new Color("#f7e8dc");
  const sclera = s.skin(weave([limbus.map(settle), edge.map(({ e, f }) => place(e, f, -.003))], d), ["#f7f0e8", .25]);
  dye(sclera, [...limbus.map(() => ivory), ...edge.map(() => shaded)]);
  const white = sclera.getAttribute("pigment");
  for (const [i, { e, f }] of [...limbus.map(locate), ...edge].entries()) white.setW(i, .25 + shut(e, f));

  // A thin upper lid. Two dark rows form the lash and the next one turns to skin at once,
  // so the closed eye is one crisp line. The free edge laps over the lower rim in a blink and the root stays in the brow.
  // The rows between unroll by different amounts and stay low, so the closed lid drapes flat instead of swelling into a ball.
  // The blink code replaces the scale finish, so these tints are lifted to match the lit skin around them.
  const lids = ["#1d2226", "#272e32", "#74868f", "#7a8c95", "#7c8e97", "#7e909a", "#7f919a"].map(c => new Color(c));
  const tints: Color[] = [], drops: number[] = [];
  const upper = weave(([[-.001, -.0034, .002, .0035, 1, -.0016], [.0004, -.001, .0056, .0052, 1, .001],
    [.0014, .0006, .0062, .0058, 1, .0024], [.004, .005, .0062, .008, .85, .0014],
    [.0068, .0104, .0045, .0105, .57, .0012], [.0098, .016, .001, .0125, .27, .0012], [.013, .0215, -.0045, .0135, 0, 0],
  ] as const).map(([out, up, h, fall, close, land], row) =>
    Array.from({ length: 14 }, (_, j) => {
      const { c, n, e, f } = opening(190 - j * 200 / 13), y = f + n * up;
      tints.push(lids[row]!);
      drops.push(close * Math.max(0, y - rim(e + c * out) - land));
      return place(e + c * out, y, h - fall * c * c);
    })), d, false);
  const lid = s.skin(upper, ["#7c8e97", .25]);
  dye(lid, tints);
  for (const [i, drop] of drops.entries()) lid.getAttribute("pigment").setW(i, .25 + drop);

  // The lower lid never moves, so it shares the scale finish. It lies almost flush with the cheek, without a pouch.
  const margin = new Color("#6f898a"), cheek = new Color(hide[0]), shades: Color[] = [];
  const lower = weave(([[0, -.0015, .0006, .003], [.003, .0045, -.002, .007], [.01, .014, -.011, .006]] as const)
    .map(([out, down, h, fall], row) => Array.from({ length: 13 }, (_, j) => {
      const { c, n, e, f } = opening(-8 - j * 164 / 12);
      shades.push(row ? cheek : margin);
      return place(e + c * out, f + n * down, h - fall * c * c);
    })), d, false);
  dye(s.skin(lower, hide), shades);
}

// A full, round belly. Cushioned plates follow the same rising seams as the plastron finish.
function plastron(s: Sculpt): void {
  // Height, half width, front, seam, then the centre of the curve and the extra rise of the collar.
  // The lowest rows curl back under the belly. The last one turns in to the neck and gives the collar its thickness.
  // The collar climbs the throat until it tucks under the jaw, and ends in the soft skin beside the shell.
  const courses = [
    [.13, .07, .098, 1, .06, 0], [.14, .1, .135, 0, .06, 0], [.16, .124, .166, 0, .06, 0], [.19, .139, .187, 1, .06, 0],
    [.222, .146, .196, 0, .06, 0], [.255, .148, .195, 1, .06, 0], [.287, .147, .191, 0, .06, 0], [.32, .143, .183, 1, .06, 0],
    [.352, .138, .176, 0, .06, 0], [.385, .132, .169, 1, .065, .01], [.412, .124, .167, 0, .074, .024],
    [.434, .108, .17, 0, .082, .02], [.444, .078, .142, 1, .088, .02],
  ] as const;
  const ivory = new Color("#d6b483"), seam = new Color("#b08a5c"), tints: Color[] = [];
  // Each course wraps past the widest point, so both edges end inside the flank, the shoulder or the neck.
  const arc = 100 * Math.PI / 180;
  const sheet = weave(courses.map(([y, width, front, groove, centre, collar]) =>
    [-1, -.9, -.74, -.54, -.32, -.08, 0, .08, .32, .54, .74, .9, 1].map(t => {
      const n = Math.sin(t * arc), c = Math.cos(t * arc), x = width * n;
      const bulge = Math.sign(c) * Math.abs(c) ** .8;
      tints.push(groove || t === 0 ? seam : ivory);
      return new Vector3(x, y + .29 * Math.abs(x) + collar * n * n,
        centre + (front - centre) * bulge - (t === 0 ? .003 : 0));
    })), 1, false);
  dye(s.skin(sheet, ["#d6b483", 17.25]), tints);
}

// The columns gather on the flanks, since the plastron and the shell hide the front and the back.
// Rows sit on the visible skin between hip, arm and lining, so buried corners cannot darken it.
function torso(s: Sculpt): void {
  // Degrees from the front, then the share of the flank's swell.
  const half = [[0, 0], [50, 0], [66, 0], [80, .55], [92, 1], [104, 1], [116, .8], [140, .2], [180, 0]] as const;
  const columns = [...half.map(([a, k]) => [a, k, 1] as const),
    ...half.slice(1, -1).reverse().map(([a, k]) => [a, k, -1] as const)];
  // Height, half width, depth in front and behind, centre, then the swell over the ribs and shoulder blades.
  // The last three rows are the neck, which climbs forward out of the plastron and ends inside the jaw.
  const rows = [
    [.142, .112, .086, .09, .012, 0], [.188, .143, .112, .11, .014, .003],
    [.222, .15, .114, .115, .014, .007], [.25, .152, .114, .117, .014, .01],
    [.28, .152, .113, .117, .0145, .012], [.315, .149, .112, .114, .016, .013],
    [.35, .144, .111, .111, .02, .013], [.385, .135, .108, .108, .029, .01],
    [.42, .123, .097, .1, .047, .005], [.452, .105, .08, .092, .088, .002],
    [.488, .082, .074, .08, .108, 0],
  ] as const;
  shoulder(s.skin(weave([[new Vector3(0, .122, .01)], ...rows.map(([y, width, front, back, centre, swollen]) =>
    columns.map(([degrees, share, side]) => {
      const a = degrees * Math.PI / 180, c = Math.cos(a);
      // Shallow skin folds climb towards the back between the hip and the armpit.
      const fold = y > .21 && y < .36 ? .004 * Math.cos(110 * (y - .286) + 2 * (a - 1.71)) : 0;
      return new Vector3(side * (width + share * (swollen + fold)) * Math.sin(a), y, centre + c * (c > 0 ? front : back));
    }))]), hide));
}

// A limb whose sections turn square to its path. A shoulder that starts sideways inside the chest can roll over into
// a hanging arm, where level sections would leave a slanted cut. The first section is open and stays buried.
function sleeve(s: Sculpt, path: readonly (readonly [number, number, number, number, number])[], side: number): BufferGeometry {
  const points = path.map(([x, y, z]) => new Vector3(x, y, z)), last = path.length - 1;
  return s.skin(weave(path.map(([, , , wide, deep], i) => {
    const p = points[i]!;
    if (!wide) return [p];
    const along = points[Math.min(i + 1, last)]!.clone().sub(points[Math.max(i - 1, 0)]!).normalize();
    const front = new Vector3(0, 0, 1).addScaledVector(along, -along.z).normalize(), across = along.clone().cross(front);
    return Array.from({ length: 18 }, (_, j) => p.clone()
      .addScaledVector(across, wide * Math.sin(j * Math.PI / 9)).addScaledVector(front, deep * Math.cos(j * Math.PI / 9)));
  }), side), hide);
}

// Distance along the toe, half width and half height. The skin pales slightly towards the blunt tip.
const toe = [[-.024, .019, .021], [-.004, .0232, .0218], [.008, .0226, .0196], [.0165, .0172, .0146],
  [.0222, .0095, .0088], [.0238, 0, .0075]] as const;
const pads = [hide[0], hide[0], "#788f8d", "#919a95", "#a09f98", "#a09f98"].map(c => new Color(c));

export function tors(s: Sculpt): void {
  carapace(s);
  torso(s);
  // A short tail tapers out from under the lower rim and ends above the heels.
  s.loft([
    [.098, 0, 0, -.158], [.112, .013, .014, -.152], [.138, .026, .029, -.132],
    [.172, .034, .038, -.1], [.205, .034, .036, -.07],
  ], hide, 9);
  plastron(s);
  head(s);

  for (const d of [-1, 1]) {
    // Heavy pillars on broad soles. Each haunch narrows slowly and climbs well up the flank before it sinks in,
    // so no ledge shows above the hip. Everything over the pivot stays still in a stride, and the join never opens.
    s.limb([d * .1, .215, .018], d, () => {
      const haunch = s.skin(weave(([
        [0, .061, .065, .036, .112], [.005, .0688, .0742, .037, .112], [.018, .072, .078, .0378, .112],
        [.04, .0695, .0745, .034, .1118], [.066, .064, .0672, .026, .1108], [.1, .0615, .0637, .0193, .1098],
        [.145, .0648, .069, .0127, .1068], [.19, .0692, .0755, .0087, .101], [.228, .0682, .0762, .006, .0945],
        [.268, .0585, .0675, .005, .089], [.312, .042, .05, .005, .087],
      ] as const).map(([y, rx, rz, z, x]) => Array.from({ length: 20 }, (_, j) => {
        const a = j * Math.PI / 10;
        return new Vector3(x + rx * Math.sin(a), y, z + rz * Math.cos(a));
      })), d), hide);
      fair(haunch, new Vector3(0, .3, .014), new Vector3(.155, .25, .112), p => .8 * smoothstep(p.y, .18, .245));
      // Three short, fleshy toes. Their roots overlap inside the foot. Each flattens under the weight, along its length.
      for (const offset of [-.038, 0, .038]) {
        const a = 9 * offset, c = Math.cos(a), n = Math.sin(a);
        const root = .032 + .077 * Math.sqrt(1 - (offset / .071) ** 2);
        const rows = toe.map(([along, wide, tall]) => Array.from({ length: wide ? 8 : 1 }, (_, j) => {
          const t = j * Math.PI / 4, across = wide * Math.sin(t), down = wide ? Math.cos(t) : 0;
          return new Vector3(.112 + offset + along * n + across * c, .0005 + tall * (1 - (down > 0 ? down ** .6 : down)),
            root + along * c - across * n);
        }));
        dye(s.skin(weave(rows, d), hide), rows.flatMap((row, i) => row.map(() => pads[i]!)));
      }
    });
    const arm = () => {
      // The empty hand hangs forward. The palm of the other presses against the back of the haft.
      shoulder(sleeve(s, [
        // From inside the chest the arm rolls over a round deltoid and hangs along the flank. The first sections lie
        // across the offer pivot, so the lifted arm turns in its socket without showing a cut end.
        [.078, .412, .054, .02, .03], [.106, .418, .058, .0355, .046], [.13, .409, .063, .0425, .054],
        [.1455, .388, .068, .0445, .056], [.1525, .358, .0745, .0435, .055], [.1545, .326, .085, .041, .052],
        ...(d > 0 ? [
          [.1535, .296, .101, .039, .049], [.1505, .268, .123, .038, .0465], [.146, .243, .1475, .0385, .045],
          [.1415, .221, .167, .0395, .043], [.139, .201, .177, .038, .0365], [.1375, .186, .181, .028, .024],
          [.1365, .179, .182, 0, 0],
        ] : [
          [.152, .296, .106, .039, .049], [.146, .27, .133, .0385, .0475], [.136, .247, .159, .039, .046],
          [.1255, .226, .178, .0395, .0435], [.119, .208, .184, .037, .037], [.1145, .193, .183, .028, .028],
          [.113, .185, .181, 0, 0],
        ]) as [number, number, number, number, number][],
      ], d));
      if (d < 0) return;
      for (let i = -1; i <= 1; i++) {
        const x = .139 + .0225 * i, z = -.006 * i * i;
        digit(s, [[x, .224, .189 + z, .013], [x, .202, .208 + z, .0145],
          [x, .185, .205 + z, .0125], [x, .176, .194 + z, 0]], new Vector3(1, 0, 0));
      }
      digit(s, [[.11, .228, .18, .014], [.101, .207, .192, .0125], [.107, .19, .199, 0]], new Vector3(0, 0, 1));
    };
    if (d > 0) s.limb([.14, .4, .09], 1.07, arm, "offer");
    else arm();
  }
  // Three fingers wrap in front of the haft, and the thumb closes over them.
  const wrap = (along: number, path: [number, number, number][]) => digit(s, path.map(([side, forward, r]) => {
    const p = grip(along, side, forward);
    return [p.x, p.y, p.z, r];
  }), haft);
  for (const along of [-.021, 0, .021]) {
    wrap(along, [[-.03, -.022, .013], [-.0255, .004, .013], [-.013, .022, .0125],
      [.007, .025, .0115], [.022, .012, .009], [.024, -.003, 0]]);
  }
  wrap(.04, [[-.015, -.045, .013], [.018, -.024, .0135], [.0245, 0, .0125], [.012, .02, .011], [-.006, .025, 0]]);
  s.tool(() => hammer(s));
}
