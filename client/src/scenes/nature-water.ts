import * as THREE from "three";
import type { Vec2 } from "../core/world/types";
import { seeded } from "./nature-grass";

const WATER_Y = -.072; // the baked lake surface is at -0.08; this film sits a hair above it
const MAX_RINGS = 8;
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
  float curl = sin(uTime * .8 + p.x * 1.3 + p.y * .9);
  float lap = (1. - smoothstep(.003, .026, abs(inland - .075 - .025 * curl))) * (.56 + .38 * curl);
  float deep = smoothstep(.5, 1.2, inland);
  float swell = (sin(p.x * 2.3 + p.y * 1.7 + uTime * .7) + sin(p.x * -1.9 + p.y * 3.1 - uTime * .9) + sin((p.x + p.y) * 4.1 + uTime * 1.3)) / 3.;
  // Foreshortened ripples lie across the eye line, broken by two crossing wave trains.
  vec2 q = vec2(p.x - p.y, p.x + p.y) * .707107;
  float ripple = sin(q.x * 8. - q.y * 9. + uTime * .8 + 3. * swell);
  vec2 bands = q * vec2(1.76, 7.4) + vec2(.072 * uTime, .48 * swell + .09 * ripple);
  float key = hash(floor(bands));
  vec2 wavelet = fract(bands) - .5;
  wavelet.x += .11 * sin(key * 28. + uTime * .56);
  wavelet.y += .32 * (key - .5) + .11 * sin(3. * wavelet.x + uTime + key * 18.);
  float shine = smoothstep(-.46, 1., sin(key * 42. + uTime * .91) + .46 * swell);
  float streak = abs(wavelet.x) / (.15 + .21 * key);
  float line = (1. - smoothstep(.1, 1., streak)) * (1. - smoothstep(.016, .11, abs(wavelet.y))) * shine;
  vec2 grid = q * 8.;
  float h = hash(floor(grid));
  float twinkle = step(.94, h) * pow(sin(uTime * (.7 + h * 1.5) + h * 60.) * .5 + .5, 2.);
  vec2 cell = abs(fract(grid) - .5);
  float glint = (1. - smoothstep(.01, .14, cell.x + cell.y + cell.x * cell.y * 34.)) * twinkle;
  float veil = smoothstep(.23, 1., sin(p.x * .7 + p.y * .45 + uTime * .08 + .21 * swell) * sin(p.y * .9 - p.x * .3 + 1.7) + .21 * swell);
  float ring = 0.;
  for (int i = 0; i < ${MAX_RINGS}; i++) {
    vec3 r = uRings[i];
    float age = fract(uTime * .24 + r.z);
    float d = length(p - r.xy);
    float wave = abs(d - age * .64 + .006 * ripple);
    ring += (1. - smoothstep(.002, .018, wave)) * (1. - age) * (1. - age) * smoothstep(0., .19, age);
  }
  float lightA = glint * 1.6 + ring * .66 + max(swell, 0.) * .045 + lap * .31;
  float darkA = max(-swell, 0.) * .32 + deep * .27;
  float reflection = veil * .37 + .085 * (swell + 1.);
  vec3 sky = mix(vec3(.16, .22, .61), vec3(.62, .28, .64), veil);
  float a = lightA + darkA + reflection + shallow * .36 + line * .42;
  vec3 color = uLight * lightA + uDark * darkA + sky * reflection + vec3(.17, .56, .56) * shallow * .36 + vec3(1., .8, .62) * line * .42;
  gl_FragColor = vec4(color / max(a, 1e-3), min(a, .95));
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

/** A round lily pad: a notch on one side, pale veins that fork from the stalk, and a rippled rim that curls up a little. */
export function padGeometry(): THREE.BufferGeometry {
  const SIDES = 72, VEINS = 9, RINGS = [.012, .035, .062, .086, .1, .106], positions = [0, .002, 0], colors = [.3, .5, .36], normals = [0, 1, 0], indices: number[] = [];
  RINGS.forEach((r, ring) => {
    // The notch opens toward the rim, where its shoulders are rounded off.
    const t = r / .106, open = .1 + .17 * t ** 1.6;
    for (let i = 0; i <= SIDES; i++) {
      const u = i / SIDES, a = open + (Math.PI * 2 - open * 2) * u, vein = Math.max(0, Math.cos(VEINS * (Math.PI * 2 * u))) ** 14, R = r * (1 + .035 * Math.cos(VEINS * a) * t ** 3) * (t > .9 ? 1 - .05 * Math.exp(-(Math.min(u, 1 - u) * 26)) : 1);
      const curl = Math.max(0, t - .72) / .28;
      positions.push(Math.cos(a) * R, .002 + .0032 * t * t + .0055 * curl * curl * (1 + .5 * Math.cos(VEINS * a)), Math.sin(a) * R * .95);
      const tilt = .12 * t + .22 * curl, side = .1 * Math.sin(VEINS * Math.PI * 2 * u) * t;
      const nx = -Math.cos(a) * tilt - Math.sin(a) * side, nz = -Math.sin(a) * tilt + Math.cos(a) * side, n = Math.hypot(nx, 1, nz);
      normals.push(nx / n, 1 / n, nz / n);
      const light = (.84 + .3 * t) * (ring === RINGS.length - 1 ? 1.22 : 1), pale = vein * (1 - .35 * t);
      colors.push((.066 + .13 * pale) * light, (.3 + .2 * pale) * light, (.27 + .1 * pale) * light);
      if (!i) continue;
      const here = 1 + ring * (SIDES + 1) + i, inner = here - SIDES - 1;
      if (ring === 0) indices.push(0, here, here - 1); else indices.push(inner - 1, here, here - 1, inner - 1, inner, here);
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geometry.setIndex(indices);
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
  private readonly ringSources: Vec2[] = [];
  private time = 0;

  constructor(scene: THREE.Scene, shore: Vec2[], center: Vec2) {
    const shape = new THREE.Shape(shore.map(point => new THREE.Vector2(point.x, -point.z)));
    const field = shoreField(shore);
    const film = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.ShaderMaterial({
      uniforms: { ...this.uniforms, uShore: { value: field.texture }, uShoreOrigin: { value: field.origin }, uShoreSize: { value: field.size } },
      vertexShader, fragmentShader, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    }));
    film.rotation.x = -Math.PI / 2; film.position.y = WATER_Y; film.renderOrder = 1; film.name = "lake-film";
    scene.add(film);
    // Loose pads and leaves scattered on the open water, away from the shore.
    const random = seeded(31), inside = (x: number, z: number) => pointInside(shore, x, z) && distanceToEdge(shore, x, z) > .55;
    for (let tries = 0; tries < 400 && this.pads.length < 9; tries++) {
      const x = center.x + (random() - .5) * 8.4, z = center.z + (random() - .5) * 5.8;
      if (inside(x, z)) this.pads.push({ x, z, yaw: random() * 6.28, size: .55 + random() * .6, phase: random() * 6.28 });
    }
    this.padMesh = new THREE.InstancedMesh(padGeometry(), new THREE.MeshLambertMaterial({ vertexColors: true }), Math.max(1, this.pads.length));
    this.padMesh.name = "lake-pads";
    this.padMesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(center.x, WATER_Y, center.z), 6); scene.add(this.padMesh);
  }

  /** Lily and reed props placed from the map: they bob in place and each one sheds ripple rings. */
  adopt(object: THREE.Object3D, asset: "water-flower" | "water-reed"): void {
    const lily = asset === "water-flower";
    this.floaters.push({ object, x: object.position.x, y: object.position.y, z: object.position.z, yaw: object.rotation.y, phase: object.position.x * 1.7 + object.position.z * 2.3, reach: lily ? .05 : 0 });
    if (this.ringSources.length < MAX_RINGS) this.ringSources.push({ x: object.position.x, z: object.position.z });
    this.ringSources.forEach((source, i) => this.uniforms.uRings.value[i]!.set(source.x, source.z, i * .37 + (i % 3) * .11));
  }

  update(dt: number, animate: boolean): void {
    if (animate) this.time += dt;
    const t = this.time;
    this.uniforms.uTime.value = t;
    for (const f of this.floaters) {
      f.object.position.set(f.x + Math.sin(t * .17 + f.phase) * f.reach, f.y + Math.sin(t * 1.3 + f.phase) * .006, f.z + Math.cos(t * .13 + f.phase * 1.7) * f.reach);
      f.object.rotation.set(Math.sin(t * 1.1 + f.phase) * .035, f.yaw + (f.reach ? Math.sin(t * .21 + f.phase) * .16 : Math.sin(t * .6 + f.phase) * .02), Math.cos(t * .9 + f.phase) * .035);
    }
    this.pads.forEach((pad, i) => {
      this.dummy.position.set(pad.x + Math.sin(t * .11 + pad.phase) * .28, WATER_Y + .012 + Math.sin(t * 1.2 + pad.phase) * .004, pad.z + Math.cos(t * .09 + pad.phase * 1.3) * .2);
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
