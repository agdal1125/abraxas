import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { FIGURE_LIGHT } from "./figure-light";
import { LOOK_STRIDE, lookTable } from "./turn-looks";
import { refine, type Plan } from "./turn-refine";

export interface Range { start: number; end: number }

type Motion = "stride" | "wag" | "lean" | "drape";
export type XYZ = [number, number, number];
// Sections run from the sole to the crown. Offsets allow a bend without a separate joint.
type Section = [height: number, halfWidth: number, halfDepth: number, forward?: number, right?: number];
export type Paint = string | [string, number];
// Finish IDs travel with vertex colour so all surfaces share a single draw.
// 0 velvet, 1 pearl, 2 sky, 3 light, 4 brass, 5 glass, 6 shell and night sky, 7 whorl, 8 cape,
// 9 dial, 10 plume, 11 fawn, 12 fleece, 13 hammered metal, 14 inner ear, 15 lily, 16 water, 17 scale, 18 fire, 19.0–19.3 dog coat, ear, face and tail.
// 20–25 are lenses with local coordinates, one step per look in turn-looks.ts, 26 is Anvil's stone, fur and wood, 27 is Sprout's down, ears and leaves.
const origin: XYZ = [0, 0, 0];

// Curves can share vertices. At a junction, one ring can span several branches.
export class Surface {
  readonly vertices: number[] = [];
  readonly indices: number[] = [];
  readonly joints: { start: number; end: number; joint: XYZ; swing: number; motion?: Motion }[] = [];

  get count(): number { return this.vertices.length / 3; }

  point(x: number, y: number, z: number): number {
    this.vertices.push(x, y, z);
    return this.count - 1;
  }

  // Relax junctions between branches. Keep the soles and individual toes fixed. `behind` limits it to the back of the body.
  relax(above: number, passes: number, behind = Infinity): void {
    const p = this.vertices, faces = this.indices;
    const sum = new Float32Array(p.length), degree = new Uint16Array(this.count);
    for (let pass = 0; pass < passes; pass++) {
      sum.fill(0);
      degree.fill(0);
      for (let i = 0; i < faces.length; i++) {
        const a = faces[i]!, b = faces[i % 3 === 2 ? i - 2 : i + 1]!;
        for (let axis = 0; axis < 3; axis++) sum[3 * a + axis]! += p[3 * b + axis]!;
        degree[a]!++;
      }
      for (let i = 0; i < p.length; i += 3) {
        if (p[i + 1]! <= above || p[i + 2]! > behind || !degree[i / 3]) continue;
        for (let j = i; j < i + 3; j++) p[j]! += .48 * (sum[j]! / degree[i / 3]! - p[j]!);
      }
    }
  }

  // One-vertex sections are tips. Do not collapse an entire row of triangles at a pole.
  join(lower: number[], upper: number[], closed = true): void {
    const n = Math.max(lower.length, upper.length);
    for (let j = 0; j < (closed ? n : n - 1); j++) {
      const next = (j + 1) % n;
      const a = lower[j] ?? lower[0]!, b = lower[next] ?? lower[0]!;
      const c = upper[j] ?? upper[0]!, d = upper[next] ?? upper[0]!;
      if (a !== b) this.indices.push(a, b, c);
      if (c !== d) this.indices.push(b, d, c);
    }
  }
}

// One indexed surface per actor. The parts share one draw and the same chapter lighting.
export class Sculpt {
  private parts: THREE.BufferGeometry[] = [];
  readonly spans: Range[] = [];
  count = 0;
  readonly limbs: { start: number; end: number; joint: XYZ; swing: number; motion: Motion }[] = [];

  private add(geometry: THREE.BufferGeometry, at: XYZ, paint: Paint, rotate: XYZ): void {
    geometry.rotateX(rotate[0]).rotateY(rotate[1]).rotateZ(rotate[2]).translate(...at);
    const n = geometry.getAttribute("position").count;
    if (!geometry.hasAttribute("pigment")) {
      const color = new THREE.Color(typeof paint === "string" ? paint : paint[0]);
      const finish = typeof paint === "string" ? 0 : paint[1];
      const tint = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) {
        tint[4 * i] = color.r; tint[4 * i + 1] = color.g; tint[4 * i + 2] = color.b; tint[4 * i + 3] = finish;
      }
      geometry.setAttribute("pigment", new THREE.BufferAttribute(tint, 4));
    }
    geometry.deleteAttribute("uv");
    this.spans.push({ start: this.count, end: this.count + n });
    this.count += n;
    this.parts.push(geometry);
  }

  ball(at: XYZ, radii: XYZ, paint: Paint, rotate: XYZ = origin, sides = 8): void {
    this.add(new THREE.SphereGeometry(1, sides, Math.max(3, Math.round(sides * .54))).scale(...radii), at, paint, rotate);
  }

  // A continuous skin around a series of cross sections. Share the seam and both tips,
  // including between sculpted features such as the stop of the nose and the cheek.
  loft(profile: Section[], paint: Paint, sides = 16,
    shape?: (p: THREE.Vector3, row: number, lateral: number, front: number) => void, side = 1, smooth = 0): THREE.BufferGeometry {
    const surface = new Surface(), p = new THREE.Vector3();
    let previous: number[] = [];
    for (const [row, [y, rx, rz, z = 0, x = 0]] of profile.entries()) {
      const tip = rx === 0 && rz === 0;
      const ring = Array.from({ length: tip ? 1 : sides }, (_, j) => {
        const angle = j * 2 * Math.PI / sides;
        const u = tip ? 0 : Math.sin(angle), v = tip ? 0 : Math.cos(angle);
        p.set(x + rx * u, y, z + rz * v);
        shape?.(p, row, u, v);
        return surface.point(side * p.x, p.y, p.z);
      });
      if (row) surface.join(previous, ring);
      previous = ring;
    }
    if (side < 0) surface.indices.reverse();
    if (smooth) surface.relax(0, smooth);
    return this.skin(surface, paint);
  }

  skin(surface: Surface, paint: Paint): THREE.BufferGeometry {
    const mesh = new THREE.BufferGeometry();
    mesh.setAttribute("position", new THREE.Float32BufferAttribute(surface.vertices, 3));
    mesh.setIndex(surface.indices);
    mesh.computeVertexNormals();
    for (const { start, end, joint, swing, motion = "stride" } of surface.joints) {
      this.limbs.push({ start: this.count + start, end: this.count + end, joint, swing, motion });
    }
    this.add(mesh, origin, paint, origin);
    return mesh;
  }

  // A four-point inlay. The raised centre also catches light in profile.
  star(at: XYZ, size: number, gold = false): void {
    this.loft([[-.31, 0, 0], [0, 1, 1.16], [.42, 0, 0]], gold ? ["#ebaf5b", 4] : ["#fff5c2", 3], 8, (p, _, u) => {
      const arm = Math.abs(u) > .6 && Math.abs(u) < .8 ? .31 : 1;
      p.set(at[0] + size * p.x * arm, at[1] + size * (.406 * p.y - .914 * p.z * arm),
        at[2] + size * (.914 * p.y + .406 * p.z * arm));
    });
  }

  leaf(at: XYZ, radii: XYZ, paint: Paint, rotate: XYZ = origin, sides = 10): void {
    const geometry = new THREE.SphereGeometry(1, sides, sides - 3);
    const p = geometry.getAttribute("position");
    for (let i = 0; i < p.count; i++) {
      const curve = 1 - .65 * p.getY(i);
      p.setXYZ(i, p.getX(i) * curve, p.getY(i), p.getZ(i) * curve);
    }
    // Analytic normals keep the UV seam and both poles smooth after tapering.
    const normal = geometry.getAttribute("normal");
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      normal.setY(i, y * (1 - .65 * y) + .65 * (1 - y * y));
    }
    this.add(geometry.scale(...radii), at, paint, rotate);
  }

  // A lock of fur or down. Its root sits under the coat, `out` points away from the body and `bow` lifts the middle.
  lock(root: XYZ, tip: XYZ, out: XYZ, width: number, paint: Paint, bow = .3, sides = 6): void {
    const from = new THREE.Vector3(...root), along = new THREE.Vector3(...tip).sub(from), length = along.length();
    const across = along.clone().cross(new THREE.Vector3(...out)).normalize();
    const up = across.clone().cross(along).normalize();
    this.loft([[0, 0, 0], [.2, .82, .5], [.52, 1, .52], [.8, .55, .3], [1, 0, 0]], paint, sides, p => {
      const t = p.y, lift = p.z * width + bow * length * Math.sin(Math.PI * Math.min(1, t * 1.12)) * (1 - .35 * t);
      const x = p.x * width;
      p.copy(from).addScaledVector(along, t).addScaledVector(across, x).addScaledVector(up, lift);
    });
  }

  taper(at: XYZ, top: number, bottom: number, height: number, depth: number, paint: Paint, rotate: XYZ = origin, sides = 12): void {
    this.add(new THREE.CylinderGeometry(top, bottom, height, sides).scale(1, 1, depth), at, paint, rotate);
  }

  ring(at: XYZ, radius: number, wire: number, paint: Paint, rotate: XYZ = origin, arc = Math.PI * 2): void {
    this.add(new THREE.TorusGeometry(radius, wire, 5, radius < .04 ? 14 : 22, arc).rotateZ(rotate[2]), at, paint, [rotate[0], rotate[1], 0]);
  }

  // `flute` gathers the section into that many locks, winding round the curve.
  curl(points: [number, number, number, number][], paint: Paint, sides = 10, flute?: { locks: number; depth: number; twist: number }): void {
    const path = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
    const steps = (points.length - 1) * 3;
    const geometry = new THREE.TubeGeometry(path, steps, 1, sides);
    const pos = geometry.getAttribute("position"), normal = geometry.getAttribute("normal");
    for (let row = 0; row <= steps; row++) {
      const u = path.getUtoTmapping(row / steps, 0) * (points.length - 1);
      const start = Math.min(Math.floor(u), points.length - 2);
      let r = THREE.MathUtils.lerp(points[start]![3], points[start + 1]![3], u - start);
      const p = path.getPointAt(row / steps), full = r;
      for (let j = 0; j <= sides; j++) {
        const k = row * (sides + 1) + j;
        if (flute) r = full * (1 - flute.depth + 1.6 * flute.depth * Math.abs(Math.cos(flute.locks * Math.PI * j / sides + flute.twist * row / steps)) ** .7);
        pos.setXYZ(k, p.x + r * normal.getX(k), p.y + r * normal.getY(k), p.z + r * normal.getZ(k));
      }
    }
    geometry.computeVertexNormals();
    // TubeGeometry duplicates the first point of each cross section.
    for (let row = 0; row <= steps; row++) {
      const first = row * (sides + 1), last = first + sides;
      const x = normal.getX(first) + normal.getX(last);
      const y = normal.getY(first) + normal.getY(last);
      const z = normal.getZ(first) + normal.getZ(last);
      normal.setXYZ(first, x, y, z);
      normal.setXYZ(last, x, y, z);
    }
    geometry.normalizeNormals();
    this.add(geometry, origin, paint, origin);
  }

  limb(joint: XYZ, swing: number, draw: () => void, motion: Motion = "stride"): void {
    const start = this.count;
    draw();
    this.limbs.push({ start, end: this.count, joint, swing, motion });
  }

  // Curves take the triangles the sculpted parts leave under the limit. Two poses of one actor share a plan.
  finish(plan?: Plan): THREE.BufferGeometry {
    const geometry = mergeGeometries(this.parts);
    return plan ? refine(geometry, this.limbs, plan) : geometry;
  }
}

// A soft upper-left key and cool bounce keep pale shells distinct from white fur.
export const turnMaterial = new THREE.ShaderMaterial({
  uniforms: { uBlink: { value: 0 }, uTint: FIGURE_LIGHT.tint, uRim: FIGURE_LIGHT.rim, uRimStrength: FIGURE_LIGHT.rimStrength, uBounce: FIGURE_LIGHT.bounce },
  toneMapped: false,
  vertexShader: `
    attribute vec4 pigment;
    attribute float access;
    varying float vAccess;
    attribute vec3 restPoint;
    varying vec3 vNormal, vPoint;
    varying vec4 vPaint;
    void main() {
      vNormal = normalMatrix * normal;
      vPoint = restPoint;
      vPaint = pigment;
      vAccess = access;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
    }`,
  fragmentShader: `
    uniform vec3 uTint, uRim, uBounce;
    uniform float uRimStrength, uBlink;
    varying float vAccess;
    varying vec3 vNormal, vPoint;
    varying vec4 vPaint;
    float dust(vec3 p) {
      p = fract(p * .1031);
      p += dot(p, p.yzx + 33.33);
      return fract((p.x + p.y) * p.z);
    }
    float fibres(vec2 p) {
      vec2 grid = floor(p), f = fract(p);
      f = f * f * (3. - 2. * f);
      float a = mix(dust(vec3(grid, 1.)), dust(vec3(grid + vec2(1., 0.), 1.)), f.x);
      float b = mix(dust(vec3(grid + vec2(0., 1.), 1.)), dust(vec3(grid + 1., 1.)), f.x);
      return mix(a, b, f.y) - .5;
    }
    float locks(vec2 uv) {
      uv.x += .0023 * sin(42. * uv.y + 71. * uv.x) + .00087 * sin(83. * uv.y - 18. * uv.x);
      float width = fwidth(uv.x);
      float large = fibres(uv * vec2(81., 12.));
      float middling = fibres(uv * vec2(310., 26.) + large * .48);
      float small = fibres(uv * vec2(804., 48.) + middling * .42);
      return .09 * large * (1. - smoothstep(.004, .018, width))
        + .22 * middling * (1. - smoothstep(.001, .008, width))
        + .28 * small * (1. - smoothstep(.0005, .003, width));
    }
    // Hair laid around an upright axis. A flat projection folds into growth rings where the head turns away.
    float pelt(vec3 p, float axis, float radius) {
      float turn = atan(abs(p.x) + 1.e-5, p.z - axis);
      return locks(vec2(radius * turn + .004 * sin(27. * p.y + 5. * turn), p.y));
    }
    vec3 dogCoat(vec3 p, vec3 shade, float edge, float gloss) {
      vec3 q = vec3(abs(p.x), p.y - .334, p.z - .096);
      // Blend separate grooms, never their coordinates. Blended UVs fold into growth rings.
      vec2 front = vec2(p.x * (.84 + .73 * p.y) + .005 * sin(17. * p.y + 7. * p.x), p.y - .2 * p.z);
      vec2 side = vec2(p.z + .43 * q.x + .013 * sin(p.y * 27.), p.y);
      float blend = .78 * smoothstep(.006, .081, q.x);
      float region = vPaint.a - 19.;
      if (region > .25) {
        front = vec2(q.x + .23 * p.z - .31 * p.y, p.z);
        side = vec2(length(p.zy - vec2(-.175, .22)) + .16 * q.x, p.y - p.z);
      } else if (region > .15) {
        front = vec2(.13 * atan(q.x + 1.e-5, q.z + .012) * (1. + 1.6 * q.y) + .003 * sin(41. * q.y), q.y);
        side = front;
        blend = 0.;
      } else if (region > .05) {
        front = vec2(q.x + .24 * q.y, q.y);
        side = vec2(q.z - .19 * q.y + .004 * cos(44. * q.y), q.y);
        blend = .9;
      }
      float lay = mix(locks(front), locks(side), blend);
      if (region > .15 && region < .25) lay *= .66;
      float velvet = edge * edge;
      shade *= vec3(1.024, 1.017, .968) * (1. + 1.14 * lay);
      shade += vec3(.085, .09, .087) * pow(gloss, 5.) * (.57 + lay) + vec3(.14, .15, .159) * velvet;
      // Short creases above the toe pads, fading before the wrist.
      float forward = step(0., p.z);
      float pad = abs(abs(q.x - mix(.064, .055, forward)) - .014);
      float toes = (1. - smoothstep(.0004, .0034, pad)) * (1. - smoothstep(.009, .033, p.y))
        * smoothstep(.036, .052, p.z - mix(-.151, .085, forward));
      shade *= 1. - .33 * toes;
      vec2 socket = (q.xy - vec2(.049, .023)) / vec2(.027, .026);
      float brow = exp(-dot(socket, socket)) * smoothstep(.03, .064, q.z);
      shade *= 1. - vec3(.2, .3, .3) * brow;
      // The lip follows the surface instead of crossing the muzzle as a separate strip.
      float mouth = abs(q.y + .0235 + .42 * q.x - 7. * q.x * q.x);
      float line = min(max(mouth, q.x - .022), max(q.x, abs(q.y + .016) - .009));
      float aa = min(.003, .56 * fwidth(line));
      float ink = (1. - smoothstep(.0008 - aa, .002 + aa, line)) * smoothstep(.095, .115, q.z);
      return mix(shade, vec3(.175, .052, .064), ink);
    }
    float motes(vec3 p) {
      vec3 cell = 43. * p;
      float seed = dust(floor(cell));
      float grain = 1. - smoothstep(.045, .224, length(fract(cell) - .5));
      return smoothstep(.48, .85, seed) * grain * (1. - smoothstep(.29, 1.23, length(fwidth(cell))));
    }
    vec3 nebula(vec3 p, float core) {
      vec2 q = vec2(p.x + .72 * p.z + .012 * sin(p.y * 31.), p.y - .35 * p.z + .016 * sin(32. * p.x));
      float glow = .4 + .28 * sin(52. * q.y + 22. * q.x + 1.7 * cos(q.x * 34.)) + .24 * sin(81. * q.x - 45. * q.y + 2. * sin(q.y * 62.));
      float pin = motes(p);
      return vec3(.044, .012, .135) * glow * glow * (1. + 4. * core)
        + vec3(.42, .185, .94) * core * (.57 + .7 * glow) + vec3(.95, .77, .51) * pin;
    }
    float constellation(vec2 p, vec2 a, vec2 b) {
      vec2 d = b - a;
      vec2 k = abs(p - a);
      float dist = length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0., 1.));
      return max(.78 * (1. - smoothstep(.0008, .0028, dist)),
        1. - smoothstep(.009, .015, max(k.x, k.y) + 2.4 * min(k.x, k.y)));
    }
    vec3 embroider(vec3 surface, vec2 p) {
      float line = max(constellation(p, vec2(-.108, .023), vec2(-.028, -.016)),
        constellation(p, vec2(-.028, -.016), vec2(.045, .016)));
      line = max(line, constellation(p, vec2(.045, .016), vec2(.087, -.032)));
      line = max(line, constellation(p, vec2(.087, -.032), vec2(.091, -.034)));
      vec3 thread = vec3(1., .64, .155);
      return mix(surface * (1. - .15 * line), thread, line);
    }
    float sparkle(vec2 p) {
      p = abs(p);
      return 1. - smoothstep(.75, 1.12, p.x + p.y + 4. * p.x * p.y);
    }
    // A warm corona keeps the same four knots visible as the hero walks away.
    vec3 starlight(vec3 base, vec2 p, vec2 a, vec2 b, vec2 c, vec2 d) {
      float line = max(constellation(p, a, b), max(constellation(p, b, c), constellation(p, c, d)));
      vec2 star = p - b;
      float glint = max(sparkle(star / .023), sparkle((p - d) / .016));
      float halo = max(1. - smoothstep(.0, .045, length(star)), 1. - smoothstep(.0, .029, length(p - d)));
      base = mix(base, vec3(1., .462, .051), max(line, glint) * .94);
      base += vec3(.91, .282, .018) * halo;
      return base + vec3(1., .625, .378) * (1. - smoothstep(.002, .008, length(star)));
    }
    // An eye as the concept sheets paint it: ivory, a deep iris lit from below, a soft pupil and the same sky in both.
    ${lookTable}
    vec3 gaze(vec3 n, float kind, float diffuse) {
      int id = ${LOOK_STRIDE} * int(floor((kind - 20.) * 8. + .5));
      vec4 shape = LOOKS[id], iris = LOOKS[id + 1], coat = LOOKS[id + 2], rest = LOOKS[id + 3];
      float side = vPoint.x < 0. ? -1. : 1.;
      // Outwards is positive in both eyes.
      vec2 q = (vPaint.xy - .5) / .3 * vec2(side, 1.);
      float y = q.y - shape.w * q.x;
      float r = length(vec2(q.x, y / ((y > 0. ? shape.x : shape.y) * max(.2, 1. - shape.z * q.x * q.x))));
      vec2 g = (q + vec2(rest.x, -rest.y)) / iris.w;
      float d = length(g), aa = 1.2 * fwidth(d);
      vec3 ink = vec3(.019, .007, .018);
      float shade = smoothstep(-.35, 1., q.y / shape.x);
      vec3 ivory = LOOKS[id + 4].y * vec3(1., .885, .82) * (1. - .5 * shade * shade) * (1. - .14 * smoothstep(.6, 1., r));
      float glow = smoothstep(.62, -.96, g.y);
      float fibre = .5 + .5 * sin(27. * atan(g.y, g.x + 1.e-5) + 3. * d);
      vec3 colour = iris.rgb * (.16 + 1.24 * glow * glow + .16 * fibre * glow * smoothstep(.4, .9, d));
      colour += iris.rgb * vec3(1.1, .8, .6) * glow * (1. - smoothstep(.05, .42, abs(d - .74)));
      colour = mix(colour, ink, smoothstep(.76, 1., d) * .88);
      colour = mix(ink, colour, smoothstep(rest.z - .12, rest.z + .14, d));
      colour = mix(colour, ivory, smoothstep(1. - aa, 1. + aa, d));
      colour *= 1. - .5 * smoothstep(.3, 1., q.y / shape.x);
      colour += vec3(.05, .055, .11) * smoothstep(.1, .9, n.y) * (1. - smoothstep(.9, 1.02, d));
      // One broad window and a small answer to it below. Both stay put when the eye turns.
      vec2 c = vec2(g.x * side, g.y);
      float pane = length((c - vec2(-.33, .37)) * vec2(1., .9));
      colour = mix(colour, vec3(1., .965, .91), 1. - smoothstep(.215 - aa, .25 + aa, pane));
      colour += vec3(.62, .5, .44) * (1. - smoothstep(.06, .15 + aa, length(c - vec2(.36, -.4))));
      // The lid slides down over the lens. Its edge carries the lash line, heavier towards the outer corner.
      float edge = mix(min(coat.w, shape.x * 1.3), -shape.y * .74, uBlink);
      float fall = mix(.16, -.24, uBlink);
      float lid = y - edge + fall * q.x * q.x - LOOKS[id + 4].x * q.x * (1. - uBlink);
      float line = (.07 + .06 * smoothstep(-.6, 1., q.x)) * rest.w;
      float over = smoothstep(-.25, .55, y);
      float rim = 1. - mix(.03, .1 + .07 * smoothstep(-.5, .9, q.x), over) * rest.w;
      colour = mix(colour, mix(vec3(.13, .045, .05), ink, over), smoothstep(rim - .035, rim + .02, r));
      colour = mix(colour, ink, 1. - smoothstep(.0, .04 + aa, -lid - line));
      vec3 skin = coat.rgb * mix(vec3(.3, .22, .38), vec3(1.05, .97, .92), diffuse);
      skin *= 1. - .34 * smoothstep(.72, 1., r);
      return mix(colour, skin, max(smoothstep(.0, .04 + aa, lid), smoothstep(1.008, 1.03, r)));
    }
    vec3 lens(vec3 n, vec3 pigment) {
      float light = smoothstep(-.15, .86, -n.y);
      float glint = 1. - smoothstep(.09, .26, length(n.xy - vec2(-.34, .45)));
      return pigment * (.23 + 3.4 * light) + vec3(.057, .04, .105) * smoothstep(.12, .83, n.y)
        + vec3(1., .96, .87) * glint + vec3(.62, .26, .098) * pow(max(0., -n.y), 7.);
    }
    vec3 glaze(vec3 shade, vec3 n, float gloss, float edge) {
      vec3 r = reflect(vec3(0., 0., -1.), n);
      float windowLight = max(abs(r.x + .51) * 1.14, abs(r.y - .58) * 1.75);
      float sky = smoothstep(-.22, .85, r.y) * (.66 + .34 * n.x);
      float shoulder = max(dot(n, normalize(vec3(.86, .47, .29))), 0.);
      // Diffuse porcelain under a thin coat of glaze, with an oblong reflection of the sky.
      vec3 pearl = shade * mix(vec3(.82, .74, .93), vec3(1., .997, .92), smoothstep(-.86, .45, n.y));
      pearl += vec3(.083, .092, .176) * sky + vec3(.117, .094, .075) * pow(gloss, 9.);
      pearl += vec3(.69, .54, .39) * pow(gloss, 69.);
      pearl += vec3(.158, .155, .191) * (1. - smoothstep(.066, .145, windowLight)) * smoothstep(.16, .55, r.z);
      pearl += vec3(.31, .178, .265) * pow(shoulder, 28.);
      return pearl + vec3(.106, .089, .132) * edge * edge;
    }
    vec3 gild(vec3 base, vec3 n, float diffuse, float gloss, float edge) {
      vec3 r = reflect(vec3(0., 0., -1.), n);
      float horizon = smoothstep(-.51, -.18, r.y) - smoothstep(-.18, .08, r.y);
      float bounce = pow(max(dot(n, vec3(.82, .32, .47)), 0.), 18.);
      vec3 metal = base * (.147 + .89 * diffuse + 1.27 * horizon + .18 * edge);
      metal += vec3(1., .53, .196) * (pow(gloss, 12.) + .66 * bounce);
      return metal + vec3(1., .94, .793) * (2.1 * pow(gloss, 94.) + .87 * bounce * bounce);
    }
    void main() {
      vec3 n = normalize(vNormal);
      vec3 key = normalize(vec3(-.63, .76, .54));
      float sun = dot(n, key);
      float diffuse = .84 * smoothstep(-.52, .95, sun) + .16 * smoothstep(.01, .31, sun);
      float gloss = max(0., dot(n, normalize(key + vec3(0., 0., 1.))));
      float edge = 1. - clamp(n.z, 0., 1.);
      float kind = vPaint.a;
      vec3 base = vPaint.rgb;
      if (abs(kind - 6.) < .1) base.r = 1.;
      if (abs(kind - 26.03125) < .005) base.r = .133;
      vec3 color = base * mix(vec3(.17, .113, .275), vec3(1.08, .99, .92), diffuse);
      color *= .96 - .16 * edge * edge;
      // A cool skylight rolls over the shadow side. The foot stays grounded.
      float sky = smoothstep(-.64, .62, n.y) * smoothstep(.05, .94, n.x);
      color += (base + .086) * vec3(.18, .155, .42) * sky;
      color += (base + .035) * vec3(.34, .14, .079) * max(-n.y, 0.) * (.24 + .76 * n.z);
      color += vec3(.085, .083, .16) * edge * edge * max(n.y, 0.);
      if (kind > 27.91) {
        vec3 q = vec3(abs(vPoint.x), vPoint.yz);
        if (kind > 28.47) {
          float height = smoothstep(.567, .67, q.y);
          float core = 1. - smoothstep(.007, .036, q.x + height * .023);
          color = vec3(1., .262, .017) + vec3(1., .668, .27) * core;
          color += vec3(.566, .143, .021) * (pow(gloss, 6.) + .67 * edge);
        } else if (kind > 28.409) {
          float glow = 1. - smoothstep(.033, .109, distance(q.xy, vec2(0., .214)));
          color = vec3(.361, .084, .043) + vec3(.608, .286, .041) * glow;
        } else if (kind > 28.32) {
          float centre = 1. - smoothstep(.0, .053, abs(vPoint.x));
          float glow = 1. - smoothstep(.008, .05, abs(q.y - .2));
          color = vec3(1., .361, .043) + vec3(.168, .603, .291) * centre * glow;
          color += vec3(.772, .563, .174) * pow(gloss, 15.);
        } else {
          vec2 uv = vec2(vPoint.x + .33 * q.z, q.y - .3 * q.z);
          if (kind > 28.18) {
            float vane = locks(vec2(q.y - .61 * q.x + .43 * q.z, q.x));
            color = color * (1. + .91 * vane) + (base + .098) * (.39 * edge * edge + .15 * pow(gloss, 7.));
          } else if (kind > 28.07) {
            float face = length((q.xy - vec2(.013, .431)) / vec2(.137, .111));
            float front = smoothstep(.091, .139, q.z);
            float feather = pelt(vPoint, .03, .17);
            vec3 peach = vec3(1., .67, .48) * (.72 + .4 * diffuse);
            vec2 socket = (q.xy - vec2(.066, .453)) / vec2(.04, .036);
            color = mix(color, peach, front * (1. - smoothstep(.789, 1.052, face + .371 * feather)));
            color *= 1. - vec3(.04, .2, .24) * exp(-dot(socket, socket) * .68) * front;
            float blush = length((q.xy - vec2(.106, .404)) / vec2(.042, .029));
            color = mix(color, vec3(1., .185, .204), .64 * (1. - smoothstep(.12, 1., blush)) * front);
            float crown = 1. - smoothstep(.064, .145, length(vPoint - vec3(0., .601, .043)));
            color += vec3(1.2, .41, .052) * crown;
            color += vec3(.385, .094, .043) * smoothstep(.028, .15, q.z) * (1. - smoothstep(.213, .27, q.y));
            color *= 1. + .69 * feather;
            if (q.z < -.065) {
              color = embroider(color, vec2(vPoint.x * .92, q.y - (q.y > .285 ? .461 : .185)));
            }
            color = mix(color, vec3(1., .641, .078), sparkle((q.xy - vec2(.156, .401)) / .016) * smoothstep(.042, .081, q.z));
            color += vec3(.214, .141, .086) * edge * edge + vec3(.91, .483, .087) * motes(vPoint);
          } else {
            // Two downy facial discs over the milky blue plumage.
            float front = smoothstep(.049, .127, q.z);
            vec2 orbit = (q.xy - vec2(.076, .431)) / vec2(.077, .083);
            float radius = length(orbit);
            float strand = fibres(uv * 177.) * (1. - smoothstep(.003, .014, fwidth(uv.x)));
            vec2 wing = vec2(atan(vPoint.x, -.01 - q.z) * 3.50141, (q.y + .27 * q.z) * 23.);
            float y = wing.y + .021 * strand;
            float x = fract(wing.x + .5 * floor(y)) - .5;
            float arch = abs(fract(y) - .23 - 2.04 * x * x);
            float vane = (1. - smoothstep(.02, .141, arch)) * (1. - smoothstep(.26, .5, abs(x)));
            color += vec3(.159, .173, .225) * (pow(edge, 2.) + .33 * vane);
            color *= 1. + .116 * strand;
            vec3 tufts = vec3(.621, .703, 1.) * (.49 + .51 * diffuse) * (1. + .316 * strand);
            color = mix(color, tufts, front * (1. - smoothstep(.88, 1.13, radius + .112 * strand)));
            vec2 eye = (q.xy - vec2(.075, .435)) / vec2(.049, .051);
            float socket = length(eye);
            color *= 1. - .4 * exp(-3.8 * abs(socket - .84)) * front;
            float halo = 1. - smoothstep(.067, .156, length(q.xy - vec2(.0, .214)));
            color = mix(color, color * .42 + vec3(.912, .288, .106), halo * front);
            if (q.z < -.095) {
              vec2 p = vPoint.xy;
              float line = max(constellation(p, vec2(-.049, .483), vec2(.047, .401)),
                constellation(p, vec2(.047, .401), vec2(.034, .332)));
              line = max(line, constellation(p, vec2(.034, .332), vec2(.076, .232)));
              line = max(line, constellation(p, vec2(.076, .232), vec2(.078, .23)));
              line = max(line, sparkle((p - vec2(-.118, .362)) * 34.));
              color = mix(color, vec3(1., .683, .195), line);
            }
            color += vec3(.47, .587, .873) * motes(vPoint);
          }
        }
      } else if (kind > 26.75) {
        vec3 q = vec3(abs(vPoint.x), vPoint.yz);
        if (kind > 27.44) {
          float t = clamp((q.y - .525 + q.x) * 5.4, 0., 1.);
          float vein = abs(q.z + .021 - .008 * sin(t * 3.14159));
          color += vec3(.197, .243, .039) * (1. - smoothstep(.0, .008, vein));
          color += vec3(.126, .151, .071) * edge;
        } else if (kind > 27.31) {
          float pad = abs(q.x - .071 - .147 * q.z);
          float toe = 1. - smoothstep(.001, .004, abs(pad - .011));
          color *= 1. - .49 * toe * smoothstep(.034, .052, q.z) * (1. - smoothstep(.009, .024, q.y));
          color += vec3(.22, .094, .081) * (pow(gloss, 24.) + .41 * edge);
        } else if (kind > 27.06 && kind < 27.2) {
          float inside = q.z - .067 + .405 * (q.x - .162) + .24 * (q.y - .43);
          float lip = length((q.xy - vec2(.162 + .18 * (q.y - .43), .43)) / vec2(.053, .06));
          float bowl = smoothstep(-.021, .001, inside) * (1. - smoothstep(.89, 1., lip));
          color = mix(color, mix(vec3(.728, .128, .096), vec3(.993, .387, .309), lip) * (.67 + .4 * diffuse), bowl);
        } else {
          vec2 p = vec2(vPoint.x + .43 * q.z, q.y - .46 * q.z);
          float flank = smoothstep(.098, .185, q.x) * (1. - smoothstep(.076, .159, abs(q.z)));
          float groom = mix(locks(vec2(p.x - .86 * p.y * vPoint.x + .018 * sin(q.y * 21.), p.y)),
            locks(vec2(q.z - .15 * vPoint.x + .012 * sin(q.y * 17.), q.y)), flank);
          if (kind < 27.06) {
            float front = smoothstep(.045, .144, q.z);
            float cheek = length((q.xy - vec2(.077, .283)) / vec2(.097, .052));
            float bib = length((q.xy - vec2(0., .17)) / vec2(.109, .132));
            float cream = min(bib, cheek) + .52 * groom;
            vec3 fur = vec3(.974, .808, .66) * (.432 + diffuse * .586);
            color = mix(color, fur, front * (1. - smoothstep(.73, 1.143, cream)));
            vec2 blush = (q.xy - vec2(.116, .305)) / vec2(.041, .021);
            color = mix(color, vec3(1., .335, .242), .648 * front * exp(-dot(blush, blush)));
            float brow = length(vec2(q.x - .076, (q.y - .403 + .29 * (q.x - .076)) * 4.6));
            float lip = min(max(q.x, abs(q.y - .296) - .007),
              max(q.x - .023, abs(q.y - .287 - 37. * (q.x - .012) * (q.x - .012))));
            float ink = max(1. - smoothstep(.008, .019, brow), 1. - smoothstep(.0013, .0033, lip));
            color = mix(color, vec3(.132, .042, .033), ink * front);
            if (q.z < -.046) color = embroider(color, vec2(vPoint.x * .714, q.y - .27 + .21 * vPoint.x));
            float star = sparkle((vec2(q.z, q.y) - vec2(.076, .132)) * 57.);
            color += vec3(1., .614, .086) * smoothstep(.109, .138, q.x) * star;
          }
          color *= 1. + .92 * groom;
          color += vec3(.075, .093, .083) * edge * edge;
        }
      } else if (kind > 26.15) {
        vec2 p = vec2(dot(vPoint.xy, vec2(.881, .473)), dot(vPoint.xy, vec2(-.473, .881)));
        float grain = fibres(p * vec2(17., 441.) + 59. * vPoint.z);
        color *= .89 + .53 * grain;
        color += vec3(.191, .047, .015) * pow(gloss, 8.);
      } else if (kind > 26.08) {
        vec3 p = vec3(abs(vPoint.x), vPoint.yz);
        float fur = pelt(vPoint, .0, .14);
        float light = smoothstep(.035, .116, p.z) * step(26.12, kind);
        vec2 belly = (p.xy - vec2(.0, .257)) / vec2(.112, .164);
        float warmth = 1. - smoothstep(.63, 1.1, length(belly) - .57 * fur);
        float face = smoothstep(.395, .459, p.y);
        float chin = length((p.xy - vec2(0., .435)) / vec2(.109, .041));
        vec3 honey = vec3(.97, .551, .262) * (.33 + .725 * diffuse);
        color = mix(color, honey, max(warmth, face * .68) * light);
        color = mix(color, honey + .028, light * (1. - smoothstep(.274, 1.1, chin)));
        float cheek = length((p.xy - vec2(.089, .461)) / vec2(.039, .022));
        color += vec3(.31, .044, .036) * (1. - smoothstep(.14, 1., cheek)) * light;
        float mouth = max(p.x - .026, abs(p.y - .429 - 4.26 * p.x * p.x));
        color = mix(color, vec3(.162, .026, .019), (1. - smoothstep(.001, .003, mouth)) * smoothstep(.169, .187, p.z));
        color *= (1. + fur * .71) * (.75 + .25 * smoothstep(.024, .133, p.y));
        color += vec3(.158, .078, .051) * edge * edge;
        color *= .35 + .65 * smoothstep(-.11, .064, p.z) + .25 * (1. - smoothstep(.1, .22, p.y));
      } else if (kind > 25.5) {
        vec2 p = vPoint.xy;
        vec2 q = vec2(p.x + .34 * vPoint.z, p.y - .53 * vPoint.z);
        float crack = abs(sin(38. * q.x + 2.1 * sin(46. * q.y) + .3 * sin(79. * q.x)));
        float coal = (1. - smoothstep(.0, .14, crack)) * smoothstep(.3, .96, sin(69. * q.y + 25. * p.x));
        float mark = max(constellation(p, vec2(-.061, .491), vec2(.018, .451)),
          constellation(p, vec2(.018, .451), vec2(.096, .473)));
        mark = max(mark, constellation(p, vec2(.096, .473), vec2(.038, .368)));
        mark = max(mark, constellation(p, vec2(.038, .368), vec2(.12, .29)));
        mark = max(mark, constellation(p, vec2(.12, .29), vec2(.12, .275)));
        float stone = fibres(q * 129.) + .63 * fibres(q * 256.);
        color += vec3(.106, .09, .135) * pow(gloss, 13.) + vec3(.62, .094, .019) * coal;
        color *= 1. + .348 * stone;
        if (kind > 26.01) {
          float bevel = smoothstep(.091, .36, vPaint.r) - smoothstep(.62, .785, vPaint.r);
          color += vec3(.135, .076, .088) * bevel * (.38 + .62 * diffuse);
          float ember = smoothstep(.054, .309, fibres(q * 37.) + .273 * stone);
          color += vec3(1.87, .369, .017) * ember * (1. - smoothstep(.078, .49, vPaint.r));
        }
        mark = max(mark, constellation(p, vec2(.038, .368), vec2(-.036, .309)));
        mark = max(mark, constellation(p, vec2(-.036, .309), vec2(-.127, .301)));
        mark = max(mark, constellation(p, vec2(-.127, .301), vec2(-.135, .217)));
        color = mix(color, vec3(1.61, .837, .176), mark * (1. - smoothstep(-.13, -.103, vPoint.z)));
      } else if (kind > 19.5) {
        color = gaze(n, kind, diffuse);
      } else if (kind > 18.5) {
        color = dogCoat(vPoint, color, edge, gloss);
      } else if (kind > 17.5) {
        float flame = smoothstep(.716, .94, vPoint.y);
        color = mix(vec3(.89, .32, .027), vec3(.94, .076, .022), flame) * (.41 + .65 * diffuse);
        color += vec3(.87, .43, .109) * (pow(gloss, 14.) + .28 * edge);
        color += vec3(.61, .32, .043) * (1. - smoothstep(.0, .13, abs(vPoint.y - .785)));
        vec2 q = vPoint.xy;
        float ember = dust(floor(vec3(q * 125., 4.)));
        color += vec3(.32, .23, .09) * smoothstep(.91, .99, ember) * (1. - smoothstep(.003, .012, fwidth(q.x)));
        if (q.y < .4) {
          float vein = abs(abs(q.x) - (q.y - .197) * .75);
          float core = 1. - smoothstep(.001, .019, min(abs(q.x), vein));
          float heart = 1. - smoothstep(.002, .026, abs(q.x) + .54 * abs(q.y - .255));
          color = vec3(1., .267, .016) * (.53 + .48 * diffuse + .23 * n.z)
            + vec3(1., .46, .047) * core * core + vec3(.95, .895, .32) * heart
            + vec3(.46, .281, .045) * edge;
        }
      } else if (kind > 17.3) {
        vec2 rock = vec2(vPoint.y - .64 * vPoint.x, vPoint.z + .32 * vPoint.y);
        float vein = fibres(rock * 71.) + .5 * fibres(rock * 168.);
        color *= .98 + .65 * vein;
        color += vec3(.15, .121, .098) * smoothstep(.23, .447, vein) * diffuse;
      } else if (kind > 17.2) {
        // Tortoise plastron. The ridges turn upwards under the arms.
        vec2 q = vPoint.xy;
        float plate = fract((q.y - .19 - .29 * abs(q.x)) * 15.4);
        float line = min(plate, 1. - plate);
        float bevel = smoothstep(.02, .15, line) * (1. - smoothstep(.14, .3, plate));
        float groove = min(line * .065, abs(q.x));
        color *= .82 + .21 * smoothstep(.0003, .004, groove) + .164 * bevel;
        color += vec3(.137, .072, .029) * pow(gloss, 11.);
      } else if (kind > 16.5) {
        // Staggered six-sided plates, with a shallow bevel and a cooler lower seam.
        vec2 q = vec2(vPoint.x + .49 * vPoint.z, vPoint.y + .18 * vPoint.z);
        if (kind > 17.06) q.x = .15 * atan(vPoint.x, vPoint.z - .122);
        q *= vec2(27., 32.);
        q += vec2(.19, .14) * sin(2.7 * q.yx + .46 * q);
        vec2 a = fract(q * vec2(1., .5)) * vec2(1., 2.) - vec2(.5, 1.);
        vec2 b = fract((q + vec2(.5, 1.)) * vec2(1., .5)) * vec2(1., 2.) - vec2(.5, 1.);
        vec2 cell = abs(a.y) + .5 * abs(a.x) < abs(b.y) + .5 * abs(b.x) ? a : b;
        float ridge = max(abs(cell.x), dot(abs(cell), vec2(.5, .75)));
        float line = smoothstep(.36, .53, ridge);
        color *= 1. + (.085 * cell.y - line * (.167 + .23 * cell.y)) * (1. - smoothstep(.26, .77, fwidth(q.y)));
        color += vec3(.052, .043, .08) * pow(gloss, 10.);
        if (kind > 17.06) {
          vec2 jaw = vec2(abs(vPoint.x), vPoint.y);
          vec2 socket = (jaw - vec2(.093, .556)) / vec2(.05, .026);
          color *= 1. - .42 * exp(-.71 * dot(socket, socket)) * smoothstep(.165, .22, vPoint.z);
          float pad = smoothstep(.185, .285, vPoint.z) * (1. - smoothstep(.55, .605, jaw.y + .34 * jaw.x));
          color = mix(color, vec3(.77, .52, .335) * (.4 + .72 * diffuse), pad * .84);
          float nostril = length((jaw - vec2(.0165, .553)) * vec2(1.2, 1.));
          float lip = abs(jaw.y - .511 + .5 * (length(vec2(jaw.x, .018)) - .018));
          float ink = min(nostril, max(lip * 1.8, jaw.x - .056));
          color = mix(color, vec3(.065, .026, .026), (1. - smoothstep(.002, .0052, ink)) * smoothstep(.235, .262, vPoint.z));
        }
      } else if (kind > 15.5) {
        vec3 q = vec3(abs(vPoint.x), vPoint.yz);
        vec2 p = vPoint.xy;
        float wall = edge * edge;
        float light = smoothstep(-.51, .93, n.y);
        float ripple = .5 + .5 * sin(29. * q.y + 37. * q.x + 1.4 * sin(36. * q.z));
        vec3 deep = vec3(.07, .228, .431);
        vec3 frost = vec3(.425, .741, .845);
        color = mix(deep, frost, .31 * diffuse + .244 * light + .112 * ripple);
        float clear = kind < 16.06 ? 1. - smoothstep(.101, .243, q.y + .012 * cos(55. * q.x)) : 1.;
        if (kind < 16.06) {
          float front = smoothstep(.047, .174, q.z);
          float face = length((p - vec2(0., .357)) / vec2(.193, .149));
          vec3 cream = vec3(.983, .784, .679) * (.703 + .35 * diffuse);
          color = mix(color, cream, front * (1. - smoothstep(.116, 1.19, face)));
          vec2 blush = (q.xy - vec2(.096, .374)) / vec2(.041, .024);
          color = mix(color, vec3(.983, .269, .288), .724 * front * exp(-dot(blush, blush)));
          float lip = max(abs(q.y - .374 - 36. * (q.x - .01) * (q.x - .01)), q.x - .019);
          color = mix(color, vec3(.052, .016, .092), (1. - smoothstep(.0011, .0033, lip)) * front);
          color += vec3(.091, .139, .156) * (1. - smoothstep(.001, .036, abs(q.y - .287)));
          vec2 sky = vec2(vPoint.x, q.y + .28 * q.z);
          float line = max(constellation(sky, vec2(.115, .547), vec2(.122, .49)),
            constellation(sky, vec2(.146, .473), vec2(.179, .421)));
          float star = sparkle((sky - vec2(.115, .547)) * 58.);
          line = max(line, constellation(sky, vec2(-.036, .231), vec2(.029, .267)));
          line = max(line, sparkle((sky - vec2(-.142, .479)) * 91.));
          if (q.z < -.075) {
            color = embroider(color, vec2(-p.x * .887, q.y - .487));
          } else color = mix(color, vec3(1.18, .687, .164), max(line, star) * smoothstep(.011, .054, q.z));
          color += vec3(.625, .496, .207) * motes(vPoint) * smoothstep(.058, .186, face - .514);
        }
        if (clear > 0.) {
          color = mix(color, vec3(.469, .485, .918), clear * (.236 + .147 * ripple));
          color += clear * vec3(.276, .167, .118) * (1. - light) * (1. - light);
          if (kind > 16.06 && kind < 16.2) {
            vec2 fin = q.xy - vec2(.117, .536);
            float ray = abs(sin(4.63 * atan(fin.x + .0001, fin.y) - 1.92)) * length(fin);
            color += vec3(.314, .204, .094) * (1. - smoothstep(.001, .027, ray));
          }
        }
        color += vec3(.713, .789, .861) * (wall * .768 + .285 * pow(gloss, 117.));
        color += vec3(.312, .241, .32) * pow(max(0., -dot(n, key)), 7.);
        color += vec3(.517, .31, .298) * pow(wall, 1.7) + vec3(.097, .089, .07) * motes(vPoint * 1.74);
      } else if (kind > 14.5) {
        vec3 q = vec3(abs(vPoint.x), vPoint.yz);
        if (kind > 15.32) {
          float light = 1. - smoothstep(-.93, .72, n.y);
          color = base * (.22 + .61 * diffuse + .37 * light);
          color += vec3(.27, .46, .55) * (edge * edge + .85 * pow(light, 5.));
          color += vec3(.89, .96, 1.) * (pow(gloss, 68.) + 1. - smoothstep(.048, .147, length(n.xy - vec2(.56, -.46))));
          color += vec3(.9, .88, .65) * sparkle((vPoint.xy - vec2(-.228, .049)) * 99.);
        } else if (kind > 15.06) {
          color += .032 * pow(gloss, 14.) + vec3(.072, .086, .038) * edge * edge;
          color += vec3(.87, .51, .066) * motes(vPoint);
          if (kind < 15.2) {
            float lip = q.y - .437 - .026 * exp(-q.x * q.x * 155.);
            float face = smoothstep(.018, .074, q.z);
            float neck = 1. - smoothstep(.379, .426, q.y);
            float width = .119 - .033 * exp(-(q.y - .342) * (q.y - .342) * 169.);
            float belly = length(vec2(q.x / width, (q.y - .284) * 5.78));
            float ivory = mix(1. - smoothstep(.92, 1., belly), 1. - smoothstep(.002, .006, lip), 1. - neck);
            float water = 1. - smoothstep(.148, .338, q.y);
            vec3 chest = mix(vec3(.98, .82, .579), vec3(.248, .531, .889), water);
            chest *= .53 + .56 * diffuse;
            chest += .37 * water * glaze(vec3(.1), n, gloss, edge);
            chest += vec3(1., .84, .45) * motes(vPoint);
            chest += vec3(.29, .21, .08) * water * constellation(q.xy, vec2(.021, .196), vec2(.059, .219));
            color = mix(color, chest, face * ivory);
            color *= 1. - .846 * face * (1. - smoothstep(.0016, .0053, abs(lip)));
            float orbit = length((q.xy - vec2(.1, .507)) / vec2(.0475, .0475));
            float rim = 1. - smoothstep(.92, 1.043, orbit);
            color = mix(color, vec3(.898, .546, .144) * (.53 + diffuse), rim * smoothstep(.09, .121, q.z));
            color += vec3(.33, .24, .109) * face * (1. - smoothstep(.0, .009, abs(lip - .009)));
            if (vPoint.z < -.068) color = embroider(color, vec2(vPoint.x * 1.23, q.y - .211));
            color += vec3(1., .689, .118) * face * sparkle(vec2(q.x, q.y - .506) * 91.);
          }
        } else {
          vec2 p = vec2(vPoint.x / .285, (vPoint.z + .019) / .225);
          float a = atan(p.y, p.x + 1.e-6), r = length(p);
          float radial = sin(6. * a + .56 * r + .38 * sin(3. * a));
          float ray = abs(radial) * r;
          color *= .745 + .334 * r + .061 * cos(12. * a);
          color += vec3(.197, .173, .037) * (1. - smoothstep(.0, .104, ray));
          color += vec3(.041, .059, .026) * (1. - smoothstep(.0, .148, abs(sin(38. * r - 5. * abs(radial)))));
          color += vec3(.36, .262, .072) * smoothstep(.921, 1.031, r);
        }
      } else if (kind > 13.5) {
        vec3 q = vec3(abs(vPoint.x), vPoint.yz);
        if (kind > 14.32) {
          color += vec3(.13, .046, .061) * edge;
        } else if (kind > 14.06) {
          float mask = 0.;
          if (kind > 14.2) {
            float front = smoothstep(.056, .117, q.z);
            float muzzle = length((q.xy - vec2(.0, .392)) / vec2(.07, .038));
            float cheek = length((q.xy - vec2(.069, .452)) / vec2(.055, .05)) + .22;
            mask = min(muzzle, cheek) + .043 * sin(q.x * 223.);
            mask = (1. - smoothstep(.339, 1.26, mask)) * front;
            color = mix(color, vec3(.847, .865, .291) * (.53 + .61 * diffuse), mask);
            float blush = length((q.xy - vec2(.103, .416)) / vec2(.034, .021));
            color = mix(color, vec3(1., .3, .2), front * .6 * (1. - smoothstep(.1, 1., blush)));
            float mouth = min(max(q.x, abs(q.y - .408) - .009), max(abs(q.y - .3985 - 9. * q.x * q.x), q.x - .024));
            color = mix(color, vec3(.133, .026, .025), (1. - smoothstep(.0008, .0028, mouth)) * front);
          } else {
            vec2 p = vec2(q.x, q.y - .192);
            float bib = length(p / vec2(.084, .119));
            mask = (1. - smoothstep(.376, 1.113, bib)) * smoothstep(.046, .077, q.z);
            color = mix(color, vec3(.717, .776, .208) * (.51 + .58 * diffuse), mask);
            float toe = 1. - smoothstep(.008, .024, q.y - .279 * q.z);
            color = mix(color, vec3(.924, .366, .229) * (.46 + .64 * diffuse), toe);
          }
          float nap = pelt(vPoint, .02, .13);
          float velvet = fibres(vec2(q.y - q.z * .275, vPoint.x + .43 * q.z) * 142.);
          color *= 1. + 1.16 * nap + .252 * velvet;
          color += vec3(.034, .061, .009) * edge + vec3(.052, .063, .008) * pow(gloss, 6.);
        } else {
          vec2 p = vec2(q.x - .192, q.y - .519);
          float ear = length(p / vec2(.092, .118));
          float cup = smoothstep(.007, .017, q.z + .01 - .284 * p.x);
          float vein = abs(p.x - .174 * p.y + .009);
          float rib = abs(fract((p.y - .55 * vein) * 29.) - .5);
          float light = (.51 + .56 * diffuse);
          color += vec3(.144, .127, .014) * (1. - smoothstep(.0, .007, vein));
          color += vec3(.108, .15, .017) * (1. - smoothstep(.019, .087, rib)) * (1. - smoothstep(.076, .094, vein));
          vec3 shell = mix(vec3(.72, .092, .037), vec3(1., .418, .263), .39 + 3.2 * p.x);
          color = mix(color, shell * (.69 + .32 * diffuse), cup * (1. - smoothstep(.836, 1., ear)));
          float stars = max(constellation(p, vec2(-.04, .018), vec2(.009, .045)), constellation(p, vec2(.009, .045), vec2(.039, -.011)));
          color = mix(color, vec3(1., .801, .261), stars);
          color += vec3(.18, .174, .02) * edge * light;
        }
      } else if (kind > 12.5) {
        // Hammered bronze catches alternating warm and cool facets.
        float fleck = fibres(vec2(vPoint.z + .29 * vPoint.x, vPoint.y - vPoint.x) * 125.);
        color = color * (.91 + .31 * fleck) + vec3(.27, .16, .12) * pow(gloss, 14.);
        if (kind > 13.2) {
          vec2 q = vec2(abs(vPoint.x) / .27, (vPoint.y - .36) / .242);
          float a = atan(q.y, q.x + 1.e-6);
          float groove = abs(sin(8. * a + .12));
          float plate = smoothstep(.68, .87, length(q));
          vec3 copper = mix(color, gild(base, n, diffuse, gloss, edge), .31);
          copper *= .64 + .48 * smoothstep(.013, .08, groove);
          copper += vec3(.154, .089, .043) * smoothstep(.049, .082, groove) * (1. - smoothstep(.08, .21, groove));
          copper += vec3(.7, .42, .12) * sparkle((q - vec2(.862, .402)) * 16.);
          color = mix(color, copper, plate);
        } else if (kind > 13.08) {
          float crest = sparkle((vPoint.xy - vec2(-.102, .309)) / vec2(.018, .023));
          color += crest * vec3(.925, .556, .148) * smoothstep(.23, .248, vPoint.z);
        }
      } else if (kind > 11.5) {
        vec3 q = vec3(abs(vPoint.x), vPoint.yz);
        float heat = 1. - smoothstep(.021, .246, length(vPoint - vec3(0., .261, .235)));
        if (kind > 12.32) {
          float cleft = (1. - smoothstep(.001, .005, abs(q.x - .091))) * (1. - smoothstep(.011, .039, q.y));
          color *= 1. - .47 * cleft * smoothstep(.058, .098, q.z);
          color += vec3(.09, .04, .037) * pow(gloss, 7.);
        } else if (kind > 12.19) {
          vec3 amber = mix(vec3(.843, .187, .012), vec3(1., .728, .175), smoothstep(.477, .55, q.y));
          float glint = 1. - smoothstep(.056, .205, length(n.xy - vec2(-.246, .46)));
          vec2 uv = vec2(q.x + .7 * q.z, q.y - .6 * q.z);
          float sugar = fibres(uv * 351.);
          color = amber * (.46 + .5 * diffuse + .33 * n.z + .38 * sugar) + vec3(.79, .44, .085) * edge;
          color += vec3(1., .91, .542) * (1.37 * pow(gloss, 36.) + .6 * glint + .39 * smoothstep(.29, .44, sugar));
        } else if (kind > 12.06) {
          color = mix(color, vec3(.996, .716, .513) * (.64 + .42 * diffuse), .68);
          vec2 cheeks = (q.xy - vec2(.092, .456)) / vec2(.034, .024);
          color = mix(color, vec3(1., .2, .2), .62 * exp(-dot(cheeks, cheeks)));
          vec2 socket = (q.xy - vec2(.066, .512)) / vec2(.04, .026);
          color *= 1. - vec3(.06, .2, .22) * exp(-.7 * dot(socket, socket));
          vec2 seed = (q.xy - vec2(.0, .462)) / vec2(.014, .01);
          float nose = length(vec2(seed.x * (1. - .41 * seed.y), seed.y));
          color = mix(color, vec3(.736, .207, .123), 1. - smoothstep(.77, 1.12, nose));
          float mouth = abs(q.y - .44 + .364 * q.x - 15. * q.x * q.x);
          float smile = min(max(mouth, q.x - .028), max(q.x, abs(q.y - .448) - .009));
          color = mix(color, vec3(.253, .068, .035), 1. - smoothstep(.001, .0035, smile));
        } else {
          // Soft, crimped yarn has broad shadows and a fuzzier rim than the glazed horns.
          vec2 uv = vec2(vPoint.x + .25 * q.z, q.y - .22 * q.z);
          float fold = fibres(uv * 29.);
          float knit = fibres(uv * 108. + 1.2 * fold);
          float fluff = fibres(uv * 376. + knit * 1.31) * (1. - smoothstep(.002, .008, fwidth(uv.x)));
          vec2 side = q.zy + .003 * sin(132. * q.yz);
          float fleece = fibres(side * 139.) + fibres(side * 310. + fold * 1.35);
          knit = mix(knit, fleece, .81 * smoothstep(.075, .195, q.x));
          color *= 1. + .156 * fold + .26 * knit + .213 * fluff;
          color += vec3(.252, .165, .131) * pow(edge, 1.4) + vec3(.047, .018, .003);
          color *= mix(vec3(.98, .672, .467), vec3(1.), smoothstep(.011, .471, q.y));
          if (vPoint.z < -.102) color = embroider(color, vec2(vPoint.x * .78, .503 - vPoint.y));
          float stitch = max(sparkle((q.xy - vec2(.114, .612)) * 67.), sparkle((q.xy - vec2(.135, .14)) * 43.));
          stitch = max(stitch, sparkle((q.xy - vec2(.098, .165)) * 83.));
          color = mix(color, vec3(1., .518, .09), stitch);
        }
        color += (kind > 12.31 ? vec3(.371, .091, .037) : vec3(1.27, .584, .077)) * heat * heat;
      } else if (kind > 10.5) {
        vec3 q = vec3(abs(vPoint.x), vPoint.yz);
        if (kind > 11.32) {
          // Light passing through the swept tips of the mantle.
          float flame = smoothstep(.081, .18, q.x + abs(q.z - .1));
          color = base * (.58 + .56 * diffuse) + vec3(.44, .135, .014) * (edge + flame);
          color += vec3(1., .32, .014) * pow(gloss, 9.);
        } else if (kind > 11.2) {
          vec2 p = q.xy - vec2(.097, .562);
          float x = dot(p, vec2(.54, -.842)), y = dot(p, vec2(.842, .54));
          float radius = length(vec2(x / .052, (y - .129) / .099));
          float inner = (1. - smoothstep(.78, 1.05, radius)) * smoothstep(.114, .139, q.z + .224 * x);
          vec3 shell = mix(vec3(.46, .053, .038), vec3(1., .477, .258), smoothstep(-.032, .032, x));
          color = mix(color, shell * (.8 + .45 * diffuse), inner);
          color += vec3(.35, .048, .02) * edge;
        } else if (kind > 11.07) {
          float front = smoothstep(.169, .215, q.z);
          // Cream only rings the eyes and covers the muzzle and chin. The bridge stays orange.
          vec2 mask = (q.xy - vec2(.083, .583)) / vec2(.049, .058);
          vec2 muzzle = (q.xy - vec2(.0, .494)) / vec2(.077, .043);
          float cream = (1. - smoothstep(.72, 1.16, min(length(mask), length(muzzle)))) * front;
          color = mix(color, vec3(1., .74, .52) * (.5 + .56 * diffuse), cream * .94);
          color += vec3(.082, .026, .0) * edge;
          vec2 socket = (q.xy - vec2(.079, .592)) / vec2(.041, .043);
          color *= 1. - vec3(.1, .26, .3) * exp(-.7 * dot(socket, socket)) * front;
          vec2 blush = (q.xy - vec2(.105, .53)) / vec2(.03, .019);
          color = mix(color, vec3(1., .2, .13), .5 * exp(-dot(blush, blush)) * front);
          float lip = max(abs(q.y - .496 - 9. * q.x * q.x), q.x - .036);
          float smile = min(lip, max(q.x * 1.6, abs(q.y - .507) - .011));
          color = mix(color, vec3(.17, .024, .046), (1. - smoothstep(.001, .0036, smile)) * smoothstep(.22, .25, q.z));
          float star = sparkle((q.xy - vec2(0., .642)) / vec2(.041, .034));
          color += vec3(.6, .23, .054) * star * front;
          vec2 back = vec2(vPoint.x, q.y);
          float dots = max(constellation(back, vec2(-.049, .633), vec2(-.012, .654)),
            constellation(back, vec2(-.012, .654), vec2(.049, .606)));
          color += vec3(1., .69, .124) * max(dots, sparkle((back - vec2(.049, .606)) * 61.)) * (1. - smoothstep(.05, .082, q.z));
        } else {
          float light = smoothstep(.105, .152, q.z) * (1. - smoothstep(.02, .061, q.x));
          color = mix(color, vec3(1., .714, .424) * (.53 + .56 * diffuse), light * smoothstep(.236, .41, q.y));
          color *= mix(vec3(.76, .39, .34), vec3(1.), smoothstep(.032, .264, q.y));
          float boot = 1. - smoothstep(.028, .037, q.y + .11 * abs(q.x - .067));
          color = mix(color, vec3(.19, .049, .038) * (.42 + .7 * diffuse) + vec3(.26, .129, .082) * pow(gloss, 15.), boot);
          vec2 flank = vPoint.zy;
          float dots = max(constellation(flank, vec2(-.189, .342), vec2(-.123, .309)),
            constellation(flank, vec2(-.123, .309), vec2(-.048, .354)));
          dots = max(dots, sparkle((flank - vec2(-.048, .354)) * 48.));
          dots = max(dots, sparkle((flank - vec2(-.189, .342)) * 42.));
          color = mix(color, vec3(1., .66, .184), dots);
          color += vec3(.125, .052, .001) * smoothstep(.04, .2, q.y);
        }
        vec2 hair = vec2(q.x - .39 * q.z + .015 * sin(q.y * 27.), q.y + .16 * q.z);
        float flank = smoothstep(.03, .095, q.x) * (1. - smoothstep(.48, .56, q.y));
        color *= 1. + .74 * (abs(kind - 11.125) < .05 ? pelt(vPoint, .135, .13)
          : mix(locks(hair), locks(vec2(q.z + .2 * q.y + .031 * sin(15. * q.y), q.y)), flank));
      } else if (kind > 9.5) {
        vec3 q = vec3(abs(vPoint.x), vPoint.yz);
        if (kind > 10.31) {
          float h = (q.y - .554) / .194;
          float w = max(.006, .046 - .034 * h);
          float x = (q.x - .103 - .056 * h) / w;
          float petal = abs(x) + abs(h - .372) * 1.069;
          float front = smoothstep(-.005, .006, q.z + h * .017 + .004 + .006 * x);
          float glow = 1. - smoothstep(.37, .81, petal);
          vec3 silk = mix(vec3(.66, .17, .278), vec3(.984, .482, .422), glow * glow);
          float hairs = locks(vec2(q.x - .29 * q.y, q.y));
          color = mix(color, silk, front * smoothstep(.01, .21, h) * (1. - smoothstep(.75, 1., petal)));
          color = color * (1. + hairs) + .64 * nebula(vPoint, 0.);
        } else if (kind > 10.19) {
          // The cream marking follows the taper of the muzzle out to the cheek points.
          float ruff = .459 - .12 * q.x + 1.5 * q.x * q.x;
          float cheek = (1. - smoothstep(-.012, .012, q.y - ruff)) * smoothstep(.026, .116, q.z + q.x * .2);
          float bridge = smoothstep(.436, .456, q.y) * (1. - smoothstep(.004, .046, q.x));
          color = mix(color, vec3(.96, .716, .919) * (.332 + .649 * diffuse), cheek * (1. - bridge));
          float blush = length((q.xy - vec2(.082, .463)) * vec2(1., 2.25));
          color += vec3(.291, .072, .115) * (1. - smoothstep(.0, .054, blush)) * smoothstep(.065, .114, q.z);
          vec2 p = vec2(vPoint.x + .004, q.y - .557);
          float crescent = max(length(p) - .026, .0245 - length(p - vec2(.01, .01)));
          color = mix(color, vec3(1., .846, .989), (1. - smoothstep(-.001, .001, crescent)) * smoothstep(.055, .087, q.z));
          float curve = .43 - .06 * q.x + 7. * q.x * q.x;
          float mouth = min(max(abs(q.y - curve), q.x - .042), max(q.x * 1.22, abs(q.y - .438) - .008));
          color = mix(color, vec3(.067, .02, .068), (1. - smoothstep(.0007, .0028, mouth)) * smoothstep(.12, .15, q.z));
          color *= 1. + .71 * locks(vec2(q.y + .16 * q.z - .24 * q.x, q.x + q.z));
          float comet = max(constellation(vPoint.xy, vec2(-.07, .551), vec2(-.019, .577)), constellation(vPoint.xy, vec2(-.019, .577), vec2(.046, .551)));
          color = mix(color, vec3(1., .758, .281), comet * (1. - smoothstep(-.048, .0, q.z)));
        } else if (kind > 10.06) {
          float bib = length((q.xy - vec2(0., .293)) / vec2(.065, .153));
          float warm = smoothstep(.025, .064, q.z) * (1. - smoothstep(.414, 1.12, bib));
          vec2 uv = vec2(q.x - .38 * q.z + .009 * sin(22. * q.y), q.y);
          color += vec3(.249, .096, .43) * warm * (.61 + .36 * diffuse);
          color *= 1. + .78 * locks(uv);
          float hand = smoothstep(.079, .102, q.x) * (1. - smoothstep(.181, .246, q.y));
          color *= 1. - .617 * max(hand, 1. - smoothstep(.071, .141, q.y));
          float star = max(sparkle((vPoint.xy - vec2(-.023, .331)) * 81.), sparkle((vPoint.xy - vec2(.021, .293)) * 112.));
          color = mix(color, vec3(1., .565, .118), star);
          color += .44 * nebula(vPoint, 0.);
        } else {
          // The aurora and the three stars stay on the plume as it sways.
          vec2 p = vec2(vPoint.z + abs(vPoint.x - .08) * .26, vPoint.y);
          float wave = p.y - .193 - .036 * sin(24. * p.x) + .017 * sin(41. * p.x + 14. * vPoint.x);
          float cloud = exp(-abs(wave) * 22.);
          float mark = max(constellation(p, vec2(-.357, .241), vec2(-.315, .201)),
            constellation(p, vec2(-.315, .201), vec2(-.251, .132)));
          mark = max(mark, sparkle((p - vec2(-.251, .132)) * 52.));
          mark *= smoothstep(.035, .081, abs(vPoint.x - .08));
          color += nebula(vPoint, .43 * cloud) + vec3(.194, .094, .437) * pow(edge, 2.);
          float flow = locks(vec2(length(p - vec2(-.164, .267)) + .291 * vPoint.x, p.x + p.y));
          color *= 1. + .86 * flow;
          color += vec3(.219, .061, .37) * exp(-abs(wave + .025) * 112.);
          color = mix(color, vec3(1., .76, .41), mark);
        }
        color += vec3(.072, .042, .157) * pow(edge, 1.7);
      } else if (kind > 8.5) {
        vec2 q = vPoint.xy;
        if (kind > 9.2) {
          vec2 dial = vec2((vPoint.z + .127) / .063, (q.y - .344) / .066);
          float radius = length(dial), a = atan(dial.y, dial.x + 1.e-6);
          float pinion = max(abs(radius - .619) - .113, -.1);
          float tooth = max(abs(radius - .758) - .098, .014 - cos(16. * a));
          float hand = max(radius - .537, .795 - cos(5. * a));
          float stamp = 1. - smoothstep(-.018, .022, min(min(pinion, tooth), hand));
          color = mix(color, gild(vec3(.788, .335, .046), n, diffuse, gloss, edge), stamp);
        } else {
          vec2 uv = q + .44 * vPoint.z * vec2(.74, -.51);
          float layer = fibres(uv * 35.) + .5 * fibres(uv * 79.);
          float frost = max(0., layer) * (.5 - .5 * n.y);
          vec3 jade = color * (.67 + .46 * layer);
          jade += vec3(.006, .083, .09) * smoothstep(-.27, .29, n.x + n.y);
          jade += vec3(.36, .82, .729) * pow(gloss, 53.) + vec3(.088, .191, .162) * frost;
          jade += vec3(.036, .141, .166) * pow(1. - abs(n.z), 2.);
          vec3 cell = vPoint * 129.;
          float fleck = dust(floor(cell));
          float grain = 1. - smoothstep(.07, .37, length(fract(cell) - .5));
          jade += vec3(.59, .72, .681) * smoothstep(.78, 1., fleck) * grain * (1. - smoothstep(.27, 1.1, length(fwidth(cell))));
          if (kind > 9.06) {
            jade *= .43 + .85 * max(n.y, 0.);
            jade += vec3(.24, .416, .342) * pow(gloss, 13.);
          }
          float glint = smoothstep(.47, .81, dot(n, normalize(vec3(.64, .66, .34))));
          jade += vec3(.012, .167, .132) * glint * glint;
          float mark = max(constellation(q, vec2(-.151, .244), vec2(-.092, .326)), constellation(q, vec2(-.092, .326), vec2(-.123, .414)));
          mark = max(mark, constellation(q, vec2(-.123, .414), vec2(.002, .486)));
          mark = max(mark, constellation(q, vec2(.002, .486), vec2(.1, .436)));
          mark = max(mark, constellation(q, vec2(.1, .436), vec2(.15, .27)));
          mark = max(mark, constellation(q, vec2(.15, .27), vec2(.04, .231)));
          mark = max(mark, constellation(q, vec2(.04, .231), vec2(-.151, .244)));
          mark = max(mark, max(sparkle((q - vec2(-.123, .414)) / .026), sparkle((q - vec2(.15, .27)) / .024)));
          color = mix(jade, vec3(.99, .587, .123) * (.78 + .51 * diffuse), mark * (1. - smoothstep(-.14, -.097, vPoint.z)));
        }
      } else if (kind > 7.5) {
        vec2 q = vPoint.xy;
        if (kind > 8.12) {
          color = vec3(.913, .491, .223) * (.27 + .66 * diffuse);
        } else {
          color += vec3(.059, .049, .037) * pow(gloss, 12.) + vec3(.161, .144, .192) * edge * edge;
          color *= 1. + .044 * fibres(vec2(q.x + .51 * vPoint.z, q.y) * 317.);
          if (vPoint.z < -.115) {
            color *= .901 + .099 * smoothstep(.21, .283, q.y);
            color = starlight(color, q, vec2(-.119, .257), vec2(-.066, .273), vec2(.037, .228), vec2(.112, .211));
          }
        }
      } else if (kind > 6.5) {
        vec3 q = vec3(abs(vPoint.x), vPoint.yz);
        if (kind > 7.31) {
          float y = q.y - .227 - .032 * sign(vPoint.x);
          float flame = sparkle(vec2(q.x - .251, y) * 47.);
          color = base * (.78 + .5 * diffuse) + vec3(1., .82, .275) * flame + vec3(.36, .124, .046) * edge;
        } else if (kind > 7.06) {
          float front = smoothstep(.109, .209, q.z);
          if (kind > 7.18) {
            front = smoothstep(.12, .145, q.z);
            color += vec3(.357, .123, .081) * (1. - smoothstep(.0, .142, q.y));
          } else {
            float chest = (1. - smoothstep(.042, .095, q.x)) * smoothstep(.088, .148, q.z);
            vec2 blush = (q.xy - vec2(.084, .415)) / vec2(.03, .018);
            color += vec3(.516, .208, .152) * (.42 + .64 * diffuse) * chest * (1. - smoothstep(.37, .45, q.y));
            color += vec3(.34, .05, .04) * exp(-dot(blush, blush)) * front;
            float lip = max(q.x - .021, abs(q.y - .4145 - 8. * q.x * q.x));
            color = mix(color, vec3(.109, .013, .037), front * (1. - smoothstep(.001, .003, lip)));
          }
          color += vec3(.115, .054, .069) * (pow(gloss, 12.) + .74 * edge * edge);
        } else {
          vec2 p = (vPoint.xy - vec2(0., .338)) / vec2(.234, .231);
          float r = length(p), a = atan(p.y, p.x + .00001);
          float coil = 14.96 * r + a - .24;
          float groove = pow(.5 + .5 * cos(coil), 11.) * smoothstep(.068, .201, r);
          float back = 1. - smoothstep(-.219, -.079, q.z);
          float band = sin(48. * a + r * 4. + sin(4. * a));
          color = mix(vec3(.094, .032, .236), vec3(.528, .086, .148), .43 + (.23 * sin(3. * a - r) + .216 * sin(coil)) * smoothstep(.06, .24, r));
          color *= (.36 + diffuse) * (.933 + .067 * band) * (1. - .77 * groove * back);
          color += .75 * nebula(vPoint, 0.) + vec3(.346, .211, .194) * pow(gloss, 19.);
          color += vec3(.27, .15, .066) * motes(vPoint * 1.64);
          if (q.z < -.16) color = embroider(color, vec2(vPoint.x * .741, q.y - .216));
          vec2 star = vec2(q.x, q.y - .27 * vPoint.x);
          color += vec3(1.07, .546, .038) * max(sparkle((star - vec2(.174, .322)) * 53.),
            sparkle((star - vec2(.15, .44)) * 72.));
        }
      } else if (kind > 5.5) {
        vec3 q = vec3(abs(vPoint.x), vPoint.yz);
        float lip = (vPaint.r - .5) * .25;
        vec2 uv = vPoint.xy + vec2(.2, -.1) * q.z;
        float scallop = .0024 * sin(91. * uv.x + 109. * uv.y) + .0021 * sin(165. * uv.x - 83. * uv.y);
        float rim = lip + scallop + .0054 * abs(fract(34. * uv.y + uv.x * 11.) - .5) + .0061 * fibres(uv * 87.);
        float aa = .00069 + .43 * fwidth(rim);
        color = mix(color, glaze(color, n, gloss, edge), .67);
        color += vec3(.124, .076, .026) * (.74 + .31 * diffuse);
        if (q.z < -.061 && q.y > .371) {
          color = starlight(color, vPoint.xy, vec2(-.032, .62), vec2(-.01, .585), vec2(.04, .55), vec2(.076, .556));
        }
        float toe = abs(abs(q.x - .077) - .019);
        float cleft = (1. - smoothstep(.001, .004, toe)) * smoothstep(.051, .072, q.z) * (1. - smoothstep(.017, .046, q.y));
        color *= 1. - .34 * cleft;
        float fleck = smoothstep(.1, .43, fibres(uv * 74.));
        vec3 gold = vec3(1., .552, .109) * (.72 + .61 * diffuse + .85 * fleck);
        color = mix(color, gold, smoothstep(-.004 - aa, -.003 + aa, rim));
        color += vec3(.3, .137, .019) * (1. - smoothstep(.002, .013, abs(rim))) * (.35 + .78 * fleck);
        // The dark inner shell is continuous at the throat. The eye line tips towards the camera.
        vec2 p = vec2(q.x, q.y - .285 * (q.z - .164));
        vec2 core = (vPoint.xy - vec2(0., .209)) * vec2(1.25, .985);
        float haze = fibres(vPoint.xy * 35.) + .48 * fibres(vPoint.xy * 83.) + .24 * fibres(vPoint.xy * 191.);
        float halo = exp(-dot(core, core) * 387.) * (.896 + .837 * haze);
        vec3 night = vec3(.01, .008, .034) * (.75 + .39 * diffuse);
        night += vec3(.209, .054, .666) * halo + vec3(.585, .28, .723) * halo * halo;
        vec2 grid = vPoint.xy * 51.;
        float seed = dust(vec3(floor(grid), 1.));
        vec2 jitter = vec2(.31 * sin(92. * seed), .37 * cos(73. * seed));
        float size = length(fract(grid) - .5 - jitter);
        float spark = (1. - smoothstep(.011, .13, size)) * seed * seed;
        spark *= 1. - smoothstep(.12, .53, fwidth(grid.x));
        night += vec3(.879, .734, .551) * spark * (.22 + .82 * halo);
        night += vec3(.105, .06, .284) * pow(max(0., halo), 1.65);
        night += vec3(.842, .622, .323) * max(sparkle((core - vec2(-.067, .031)) / .011),
          sparkle((core - vec2(.038, .053)) / .007));
        night += vec3(.119, .067, .274) * exp(-dot(core, core) * 133.) * max(0., .62 + haze);
        vec2 blush = (p - vec2(.108, .438)) / vec2(.045, .024);
        night += vec3(.199, .028, .078) * exp(-dot(blush, blush));
        vec2 nose = (p - vec2(.0, .447)) / vec2(.013, .008);
        night = mix(night, vec3(.164, .057, .102), 1. - smoothstep(.29, 1.18, length(vec2(nose.x * (1. - .46 * nose.y), nose.y))));
        float lipLine = min(max(q.x, abs(p.y - .44) - .005), max(abs(p.y - .435 + .245 * q.x), q.x - .016));
        night = mix(night, vec3(.001, .0, .007), 1. - smoothstep(.0005, .0023, lipLine));

        vec2 eye = (p - vec2(.085, .476)) / vec2(.0425, .046);
        eye.y = (eye.y - uBlink * .062 * eye.x * eye.x) / (1. - .897 * uBlink);
        eye.x *= 1. + .025 * eye.y;
        float r = length(eye);
        vec2 pupil = (eye + vec2(.087, .025)) * vec2(1.164, 1.07);
        float lens = length(pupil);
        vec3 iris = mix(vec3(.016, .006, .009), vec3(.416, .131, .019), smoothstep(.19, 1.06, -eye.y));
        iris += vec3(.29, .128, .01) * exp(-dot(pupil, pupil) * 4.);
        iris += vec3(1.23, .772, .046) * exp(-dot(pupil, pupil) * 16.);
        iris += vec3(1., 1., .847) * sparkle(pupil / vec2(.497, .506));
        iris += vec3(.998, .923, .851) * (1. - smoothstep(.078, .165, length(pupil - vec2(-.46, .459))));
        iris += vec3(.81, .732, .471) * (1. - smoothstep(.021, .098, length(pupil - vec2(.473, .29))));
        vec3 sclera = vec3(.748, .58, .489) * (1. - smoothstep(-.42, .66, eye.y));
        iris = mix(iris, sclera, smoothstep(.912, .98, lens));
        float arc = (1. - smoothstep(.027, .082, abs(r - 1.021))) * smoothstep(.05, .69, eye.y);
        night += vec3(.139, .064, .038) * arc;
        night = mix(night, vec3(.017, .006, .013), 1. - smoothstep(.947, 1.039, r));
        night = mix(night, iris, (1. - smoothstep(.865, .967, r)) * (1. - smoothstep(.64, .95, uBlink)));

        color = mix(color, night, smoothstep(-.001 - aa, .001 + aa, rim));
        float amber = max(sparkle((vPoint.xy - vec2(.15, .496)) / .012), sparkle((vPoint.xy - vec2(-.095, .561)) / .009));
        amber = max(amber, sparkle((vPoint.xy - vec2(.115, .159)) / .01));
        amber = max(amber, sparkle((vPoint.xy - vec2(-.117, .284)) / .012));
        float foil = (1. - smoothstep(.0, .011, abs(rim))) * smoothstep(.29, .477, fibres(uv * 66.));
        color += vec3(1., .644, .137) * (amber * smoothstep(.0, .064, q.z) + foil);
        if (vPoint.x < -.118 && rim < 0. && q.y > .436) {
          vec2 vein = vec2(q.z, q.y) * 2.;
          float crack = max(constellation(vein, vec2(.123, .481) * 2., vec2(.076, .508) * 2.),
            constellation(vein, vec2(.076, .508) * 2., vec2(.032, .49) * 2.));
          color = mix(color, vec3(1., .482, .059), crack * .76);
        }
      } else if (kind > 4.5) {
        color = lens(n, base);
      } else if (kind > 3.5) {
        color = gild(base, n, diffuse, gloss, edge);
      } else if (kind > 2.5) {
        color = base;
      } else if (kind > 1.5) {
        vec3 q = vec3(abs(vPoint.x), vPoint.yz);
        if (kind > 2.41) {
          float light = smoothstep(-.012, .0, q.z - .19 * (q.x - .137));
          float edge = length((q.xy - vec2(.149, .604)) / vec2(.039, .055));
          color = mix(color, vec3(.966, .268, .124) * (.62 + .57 * diffuse),
            light * (1. - smoothstep(.68, 1., edge)));
        } else if (kind > 2.31) {
          float front = smoothstep(.065, .127, q.z);
          vec2 cheek = (q.xy - vec2(.083, .489)) / vec2(.044, .054);
          float nose = length((q.xy - vec2(0., .419)) / vec2(.083, .037));
          float mask = min(nose, length(cheek));
          vec3 ivory = vec3(1., .76, .61) * (.56 + .45 * diffuse);
          color = mix(color, ivory, front * (1. - smoothstep(.765, 1.241, mask)));
          vec2 blush = (q.xy - vec2(.106, .441)) / vec2(.034, .019);
          color = mix(color, vec3(1., .3, .22), .53 * front * exp(-dot(blush, blush)));
          float lip = min(max(abs(q.y - .428 + .1 * q.x - 6. * q.x * q.x), q.x - .021), max(q.x, abs(q.y - .437) - .009));
          color = mix(color, vec3(.13, .016, .036), (1. - smoothstep(.0007, .0025, lip)) * smoothstep(.14, .165, q.z));
          color *= 1. + .8 * locks(vec2(q.y - .19 * q.x - .216 * q.z, q.x));
          float stars = max(sparkle((q.xy - vec2(.136, .468)) / .008), sparkle((q.xy - vec2(.129, .458)) / .0045));
          color += vec3(1., .654, .23) * stars * smoothstep(.041, .075, q.z);
          color += vec3(.474, .427, .344) * motes(vPoint) * (1. - front);
          if (q.z < 0.) color = embroider(color, vec2(atan(vPoint.x, .023 - q.z) * .133, .535 - q.y));
        } else if (kind > 2.21) {
          float bib = length((q.xy - vec2(0., .255)) / vec2(.088, .163));
          color = mix(color, vec3(.918, .665, .539) * (.28 + .68 * diffuse), smoothstep(.03, .064, q.z) * (1. - smoothstep(.58, 1., bib)));
          color += vec3(.084, .054, .18) * smoothstep(.049, .104, q.z);
          color *= 1. + .9 * locks(vec2(q.x - .169 * q.y, q.y));
          color *= .54 + .46 * smoothstep(.018, .109, q.y);
          float pad = abs(abs(q.x - .066) - .016);
          float toes = (1. - smoothstep(.001, .004, pad)) * (1. - smoothstep(.009, .034, q.y));
          color *= 1. - .44 * toes * smoothstep(.04, .059, q.z);
          color += vec3(.682, .464, .226) * motes(vPoint) * smoothstep(.081, .118, q.x);
        } else if (kind > 2.15) {
          vec2 p = vec2(vPoint.x, q.y - .256);
          vec2 facet = abs(fract(p * 31.) - .5);
          float gleam = length(p) * .97 + .013 * facet.x;
          float iris = 1. - smoothstep(.011, .103, gleam);
          color = vec3(.22, .064, .269) * (.68 + diffuse) + vec3(.63, .25, .207) * iris;
          color += vec3(.36, .342, .797) * (pow(gloss, 7.) + .55 * edge + .7 * facet.y);
          color += vec3(.717, .493, .086) * sparkle((p - vec2(.022, .046)) * 42.);
          color += vec3(.526, .428, .392) * motes(vPoint);
        } else if (kind > 2.07) {
          float lamp = kind > 2.1 ? 1. : smoothstep(.107, .214, q.y + .088 * q.z + .035 * (q.x - .1));
          color = mix(vec3(.12, .071, .165), vec3(.983, .219, .087), lamp) * (.47 + .66 * diffuse);
          color += vec3(.364, .123, .064) * edge + vec3(.412, .239, .296) * motes(vPoint);
        } else {
          color += .68 * nebula(vPoint, 0.) + vec3(.055, .039, .114) * edge * edge;
          if (kind < 2.02) {
            float across = atan(q.x, .026 - q.z);
            color = embroider(color, vec2(across * .155 - .146, q.y - .341 + across * .036));
          } else {
            color *= 1. + locks(vec2(q.x - .42 * q.z, q.y));
          }
        }
      } else {
        if (kind > .5) {
          color = mix(color, glaze(color, n, gloss, edge), kind > 1.12 ? .38 : 1.);
        } else {
          color += (base + .084) * vec3(.24, .19, .31) * edge * edge;
          color += vec3(.066, .038, .043) * pow(gloss, 9.);
          vec2 tuft = vec2(vPoint.x + .42 * vPoint.z + .007 * sin(37. * vPoint.y), vPoint.y);
          float grain = sin(592. * tuft.x + 4. * sin(49. * tuft.y + 81. * tuft.x) + 3. * sin(289. * tuft.x + 32. * tuft.y));
          color *= 1. + .029 * grain * (1. - smoothstep(.002, .011, fwidth(tuft.x)));
        }
      }
      // A warm backlight and a small cool fill describe the silhouette at phone scale.
      float grazing = edge * edge;
      float rim = max(0., dot(n.xy, vec2(.91, .41)));
      color += (color * .39 + vec3(.65, .326, .122)) * grazing * rim * rim;
      color += vec3(.083, .052, .139) * grazing * max(-n.x, 0.);
      // Lift the darker surfaces enough to read against the violet background at dusk.
      float foot = (1. - smoothstep(.0, .17, vPoint.y)) * .14;
      color *= mix(mix(uTint, vec3(1.), .29), uBounce, foot) * (.83 + .17 * smoothstep(0., .11, vPoint.y));
      color = mix(color, uRim, edge * edge * max(0., dot(n.xy, vec2(.75, .66))) * uRimStrength * .79);
      // Creases occlude the sky and the reflected rim. The self-lit stars and lenses keep their highlights.
      float cavity = smoothstep(.005, .665, 1. - vAccess);
      if ((kind > 19.5 && kind < 25.5) || abs(kind - 3.) < .5 || abs(kind - 5.) < .5) cavity *= .21;
      if (kind > 28.32 && kind < 28.57) cavity = 0.;
      if (kind > 11.32 && kind < 11.5) cavity *= .38;
      if (kind > 7.31 && kind < 7.5) cavity *= .085;
      if (kind > 15.5 && kind < 16.5) cavity *= .472;
      if (kind > 10.99 && kind < 11.05 && vPoint.z > .118) cavity *= .6;
      color *= mix(vec3(1.), vec3(.225, .136, .29), cavity);
      gl_FragColor = vec4(color, 1.);
      #include <colorspace_fragment>
    }`,
});
