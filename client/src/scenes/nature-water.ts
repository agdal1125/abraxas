import * as THREE from "three";
import type { Vec2 } from "../core/world/types";
import { seeded } from "./nature-grass";

const WATER_Y = -.072; // the baked lake surface is at -0.08; this film sits a hair above it
const MAX_RINGS = 8;
const MOON = { x: -5.28, z: 10.11 };
/** The shore field stores distance in from the shore up to this many units, at SHORE_TEXEL units per texel. */
const SHORE_RANGE = 1.2, SHORE_TEXEL = .08;

const vertexShader = /* glsl */`
varying vec2 vXZ;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.);
  vXZ = world.xz;
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

// A mirror at night: faint ripple lines, small diamond glints that come and go like reflected stars, a slow pale veil
// for the nebula overhead, a deep swell, and rings spreading from the lily pads and reeds. At the shore the water turns
// shallow and pale and a thin line laps at the stone, then deepens toward the middle. Tone-mapped like the lit scene.
const fragmentShader = /* glsl */`
precision highp float;
varying vec2 vXZ;
uniform float uTime;
uniform vec3 uRings[${MAX_RINGS}];
uniform vec3 uLight;
uniform vec3 uDark;
uniform sampler2D uShore;
uniform vec2 uShoreOrigin;
uniform vec2 uShoreSize;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  vec2 p = vXZ;
  float inland = texture2D(uShore, (p - uShoreOrigin) / uShoreSize).r * ${SHORE_RANGE.toFixed(2)};
  float shallow = 1. - smoothstep(.04, .6, inland);
  float lap = 1. - smoothstep(.0, .035, abs(inland - .07 - .025 * sin(uTime * .8 + p.x * 1.3 + p.y * .9)));
  float deep = smoothstep(.5, 1.2, inland);
  float swell = (sin(p.x * 2.3 + p.y * 1.7 + uTime * .7) + sin(p.x * -1.9 + p.y * 3.1 - uTime * .9) + sin((p.x + p.y) * 4.1 + uTime * 1.3)) / 3.;
  // Reflect a crescent and its companion over the deeper water. Align
  // the ripples with the horizon of the 35 degree isometric camera.
  vec2 q = p - vec2(${MOON.x}, ${MOON.z});
  vec2 sky = vec2(q.x - q.y, (q.x + q.y) * .57357644) * .70710678;
  float row = sky.y * 96. + 2.5 * swell;
  float wave = sin(row + uTime * 1.6) + .6 * sin(row * 1.83 - uTime);
  float lines = wave * (.62 + .38 * sin(sky.x * 8.4 + sky.y * 34. + 7. * swell));
  float line = smoothstep(1.08, 1.56, lines);
  vec2 grid = sky * vec2(12., 8.);
  vec2 id = floor(grid);
  float h = hash(id);
  float twinkle = step(.93, h) * pow(sin(uTime * (.7 + h * 1.5) + h * 60.) * .5 + .5, 2.);
  vec2 cell = abs(fract(grid) - .5);
  float glint = (1. - smoothstep(.02, .26, cell.x + cell.y + 10. * cell.x * cell.y)) * twinkle;
  float veil = smoothstep(.35, 1., sin(p.x * .7 + p.y * .45 + uTime * .08) * sin(p.y * .9 - p.x * .3 + 1.7));
  float ring = 0.;
  for (int i = 0; i < ${MAX_RINGS}; i++) {
    vec3 r = uRings[i];
    float age = fract(uTime * .24 + r.z);
    float d = length(p - r.xy);
    ring += (1. - smoothstep(.0, .021, abs(d - .11 - age * .56))) * (1. - age) * (1. - age);
  }
  float lightA = clamp(line * .29 + glint * 1.08 + ring * .43 + max(swell, 0.) * .08 + veil * .1 + shallow * .16 + lap * .42, 0., .95);
  float darkA = max(-swell, 0.) * .34 + deep * .12;
  sky.x += .012 * wave + .031 * swell;
  sky.y += .006 * sin(sky.x * 33. + row + uTime) + .01 * swell;
  float radius = length(sky);
  float crescent = (1. - smoothstep(.248, .265, radius)) *
    smoothstep(.213, .23, length(sky - vec2(.103, -.066)));
  vec2 star = abs(sky - vec2(.092, -.035));
  float shine = 1. - smoothstep(.065, .079, star.x * 1.35 + star.y + 74. * star.x * star.y);
  float glow = 1. - smoothstep(.16, .68, radius);
  float reflection = (crescent + shine) * (.8 + .12 * wave);
  float haze = glow * glow * (.17 + .07 * wave) + .48 * (1. - smoothstep(0., .14, length(star)));
  vec3 light = uLight * lightA + vec3(.38, .65, 1.) * haze + vec3(1., .88, .55) * reflection;
  float a = lightA + darkA + reflection + haze;
  gl_FragColor = vec4((light + uDark * darkA) / max(a, 1e-3), min(a, .98));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** Distance in from the shore (0 at the shore, 1 at SHORE_RANGE or more) over the lake's box, for the shallows and lapping line. */
function shoreField(shore: Vec2[]): { texture: THREE.DataTexture; origin: THREE.Vector2; size: THREE.Vector2 } {
  const xs = shore.map(point => point.x), zs = shore.map(point => point.z);
  const minX = Math.min(...xs) - SHORE_TEXEL, minZ = Math.min(...zs) - SHORE_TEXEL;
  const cols = Math.ceil((Math.max(...xs) + SHORE_TEXEL - minX) / SHORE_TEXEL), rows = Math.ceil((Math.max(...zs) + SHORE_TEXEL - minZ) / SHORE_TEXEL);
  const data = new Uint8Array(cols * rows);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const x = minX + (i + .5) * SHORE_TEXEL, z = minZ + (j + .5) * SHORE_TEXEL;
    if (pointInside(shore, x, z)) data[j * cols + i] = Math.round(Math.min(1, distanceToEdge(shore, x, z) / SHORE_RANGE) * 255);
  }
  const texture = new THREE.DataTexture(data, cols, rows, THREE.RedFormat, THREE.UnsignedByteType);
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  return { texture, origin: new THREE.Vector2(minX, minZ), size: new THREE.Vector2(cols * SHORE_TEXEL, rows * SHORE_TEXEL) };
}

function padGeometry(): THREE.BufferGeometry {
  // The notch faces the open edge. Wind toward +Y so the sun, not
  // the underside of this leaf, lights the jade facets.
  const positions: number[] = [], colors: number[] = [];
  const sides = 10;
  const heart = new THREE.Color("#89c5b5"), rim = new THREE.Color("#399687");
  for (let i = 0; i < sides - 1; i++) {
    const a = i * Math.PI * 2 / sides, b = (i + 1) * Math.PI * 2 / sides;
    const shade = i % 2 ? .85 : 1.1;
    positions.push(0, 0, 0, Math.cos(b) * .115, .004, Math.sin(b) * .1, Math.cos(a) * .115, .004, Math.sin(a) * .1);
    colors.push(heart.r, heart.g, heart.b);
    for (let j = 0; j < 2; j++) colors.push(rim.r * shade, rim.g * shade, rim.b * shade);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

type Drifter = { object: THREE.Object3D; x: number; y: number; z: number; yaw: number; phase: number; reach: number };
type Pad = { x: number; z: number; yaw: number; size: number; phase: number };

/** The lake: a shimmering film over the baked water, drifting pads, and bobbing lilies and reeds. */
export class LakeWater {
  private readonly uniforms = { uTime: { value: 0 }, uRings: { value: Array.from({ length: MAX_RINGS }, () => new THREE.Vector3(1e4, 1e4, 0)) }, uLight: { value: new THREE.Color("#DCEEFF") }, uDark: { value: new THREE.Color("#232952") } };
  private readonly floaters: Drifter[] = [];
  private readonly pads: Pad[] = [];
  private readonly padMesh: THREE.InstancedMesh;
  private readonly dummy = new THREE.Object3D();
  private time = 0;

  constructor(scene: THREE.Scene, private readonly shore: Vec2[], plants: Vec2[]) {
    const shape = new THREE.Shape(shore.map(point => new THREE.Vector2(point.x, -point.z)));
    const field = shoreField(shore);
    const film = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.ShaderMaterial({
      uniforms: { ...this.uniforms, uShore: { value: field.texture }, uShoreOrigin: { value: field.origin }, uShoreSize: { value: field.size } },
      vertexShader, fragmentShader, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    }));
    film.rotation.x = -Math.PI / 2; film.position.y = WATER_Y; film.renderOrder = 1; film.name = "lake-film";
    scene.add(film);
    // Sample the actual water. The lake waypoint lies on the path by
    // the bridge, far from the southern half of the lake.
    const random = seeded(31);
    for (let tries = 0; tries < 400 && this.pads.length < 15; tries++) {
      const x = field.origin.x + random() * field.size.x, z = field.origin.y + random() * field.size.y;
      if (!pointInside(shore, x, z) || distanceToEdge(shore, x, z) < .42) continue;
      if (Math.hypot(x - MOON.x, z - MOON.z) < .82) continue;
      const near = (p: Vec2) => Math.hypot(p.x - x, p.z - z) < .54;
      if (this.pads.some(near) || plants.some(near)) continue;
      this.pads.push({ x, z, yaw: random() * 6.28, size: .65 + random() * .55, phase: random() * 6.28 });
    }
    this.padMesh = new THREE.InstancedMesh(padGeometry(), new THREE.MeshLambertMaterial({ vertexColors: true }), this.pads.length);
    this.padMesh.name = "lake-pads";
    const mid = field.origin.clone().addScaledVector(field.size, .5);
    this.padMesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(mid.x, WATER_Y, mid.y), field.size.length() * .5);
    scene.add(this.padMesh);
  }

  /** Lily and reed props placed from the map: they bob in place and each one sheds ripple rings. */
  adopt(object: THREE.Object3D, asset: "water-flower" | "water-reed"): void {
    // The same reeds also grow on the bank. Keep their roots in the soil.
    if (!pointInside(this.shore, object.position.x, object.position.z)) return;
    const lily = asset === "water-flower";
    this.floaters.push({ object, x: object.position.x, y: WATER_Y, z: object.position.z, yaw: object.rotation.y, phase: object.position.x * 1.7 + object.position.z * 2.3, reach: lily ? .05 : 0 });
  }

  update(dt: number, animate: boolean): void {
    if (animate) this.time += dt;
    const t = this.time;
    this.uniforms.uTime.value = t;
    for (let i = 0; i < this.floaters.length; i++) {
      const f = this.floaters[i]!;
      f.object.position.set(f.x + Math.sin(t * .17 + f.phase) * f.reach, f.y + Math.sin(t * 1.3 + f.phase) * .006, f.z + Math.cos(t * .13 + f.phase * 1.7) * f.reach);
      if (i < MAX_RINGS) this.uniforms.uRings.value[i]!.set(f.object.position.x, f.object.position.z, i * .37 + (i % 3) * .11);
      f.object.rotation.set(Math.sin(t * 1.1 + f.phase) * .035, f.yaw + (f.reach ? Math.sin(t * .21 + f.phase) * .16 : Math.sin(t * .6 + f.phase) * .02), Math.cos(t * .9 + f.phase) * .035);
    }
    this.pads.forEach((pad, i) => {
      this.dummy.position.set(pad.x + Math.sin(t * .11 + pad.phase) * .135, WATER_Y + .012 + Math.sin(t * 1.2 + pad.phase) * .004, pad.z + Math.cos(t * .09 + pad.phase * 1.3) * .113);
      this.dummy.rotation.set(Math.sin(t + pad.phase) * .03, pad.yaw + Math.sin(t * .17 + pad.phase) * .25, 0);
      this.dummy.scale.setScalar(pad.size); this.dummy.updateMatrix();
      this.padMesh.setMatrixAt(i, this.dummy.matrix);
    });
    this.padMesh.instanceMatrix.needsUpdate = true;
  }
}

function pointInside(poly: Vec2[], x: number, z: number): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!, b = poly[j]!;
    if ((a.z > z) !== (b.z > z) && x < (b.x - a.x) * (z - a.z) / (b.z - a.z) + a.x) inside = !inside;
  }
  return inside;
}

function distanceToEdge(poly: Vec2[], x: number, z: number): number {
  let best = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!, b = poly[j]!, dx = b.x - a.x, dz = b.z - a.z;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(x - a.x - dx * t, z - a.z - dz * t));
  }
  return best;
}
