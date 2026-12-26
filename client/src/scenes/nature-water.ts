import * as THREE from "three";
import type { Vec2 } from "../core/world/types";
import { seeded } from "./nature-grass";

const WATER_Y = -.072; // the baked lake surface is at -0.08; this film sits a hair above it
const MAX_RINGS = 8;
/** The shore field stores distance in from the shore up to this many units, at SHORE_TEXEL units per texel. */
const SHORE_RANGE = 1.2, SHORE_TEXEL = .08;

/** The largest drifting pads carry a small open lotus. */
const BLOSSOMS = 3;

const vertexShader = /* glsl */`
#include <common>
#include <fog_pars_vertex>
#include <shadowmap_pars_vertex>
varying vec2 vXZ;
void main() {
  #include <beginnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  #include <project_vertex>
  #include <worldpos_vertex>
  #include <shadowmap_vertex>
  #include <fog_vertex>
  vXZ = (modelMatrix * vec4(position, 1.)).xz;
}`;

// A mirror at night: faint ripple lines, small diamond glints that come and go like reflected stars, a slow pale veil
// for the nebula overhead, a deep swell, and rings spreading from the lily pads and reeds. At the shore the water turns
// shallow and pale and a thin line laps at the stone, then deepens toward the middle. The sun's shadows put out the
// sparkle and pool as cool violet instead of black. Tone-mapped and fogged in the same order as the lit scene.
const fragmentShader = /* glsl */`
#include <common>
#include <fog_pars_fragment>
uniform bool receiveShadow;
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
varying vec2 vXZ;
uniform float uTime;
uniform vec3 uRings[${MAX_RINGS}];
uniform vec3 uLight;
uniform vec3 uDark;
uniform sampler2D uShore;
uniform vec2 uShoreOrigin;
uniform vec2 uShoreSize;
uniform float uMoonX;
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
  bands.x += floor(bands.y) * .618; // Stagger the bright crests from row to row.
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
  float shade = 1. - getShadowMask(), sunlit = 1. - .6 * shade;
  // q.x runs across the view. Keep the moon fixed over the lake and break its reflection on the existing waves.
  float across = abs(q.x - uMoonX + .16 * swell + .065 * ripple);
  float path = (1. - smoothstep(0., .96, across)) * (1. - shallow) * (1. - shade);
  float crest = (1. - smoothstep(.04, .4, abs(wavelet.x))) * (1. - smoothstep(.02, .22, abs(wavelet.y)));
  float moon = path * (.1 + path * (.18 + .1 * ripple) + crest * (.18 + .82 * shine) + line * 1.6);
  line *= sunlit * (1. - path);
  float lightA = (glint * 1.6 + ring * .66 + max(swell, 0.) * .045 + lap * .31) * sunlit + moon;
  float darkA = max(-swell, 0.) * .32 + deep * .27;
  float reflection = veil * .16 + .085 * (swell + 1.);
  vec3 sky = mix(vec3(.16, .22, .61), vec3(.38, .32, .66), veil);
  float a = lightA + darkA + reflection + shallow * .36 + line * .42 + shade * .5;
  vec3 color = uLight * lightA + uDark * darkA + (sky * reflection + vec3(.17, .56, .56) * shallow * .36) * sunlit + vec3(1., .8, .62) * line * .42 + uDark * .35 * shade * .5;
  gl_FragColor = vec4(color / max(a, 1e-3), min(a, .95));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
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

function vertexColored(positions: number[], colors: number[], indices: number[]): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** A round lily pad: a rounded notch, pale veins from the stalk, and a rippled rim that curls up. Wound upwards to catch the light. */
function padGeometry(): THREE.BufferGeometry {
  // Three sides per vein put one vertex on the vein and two on the leaf between.
  const VEINS = 9, SIDES = VEINS * 3, RADIUS = .108, RINGS = [.48, .84, 1];
  const positions = [0, .002, 0], colors = [.25, .46, .35], indices: number[] = [];
  RINGS.forEach((t, ring) => {
    const open = .2 + .12 * t, curl = Math.max(0, t - .6) / .4;
    for (let i = 0; i <= SIDES; i++) {
      const a = open + (Math.PI * 2 - open * 2) * i / SIDES, vein = i % 3 === 0 ? 1 : 0;
      const shoulder = ring === RINGS.length - 1 && (i === 0 || i === SIDES) ? .93 : 1;
      const r = RADIUS * t * shoulder * (1 + (vein ? .035 : -.018) * t ** 3);
      positions.push(Math.cos(a) * r, .002 + .003 * t * t + curl * curl * (vein ? .0035 : .0015), Math.sin(a) * r * .95);
      const light = ring === RINGS.length - 1 ? 1.3 : .86 + .2 * t, pale = vein * (1 - .6 * t);
      colors.push((.066 + .13 * pale) * light, (.3 + .2 * pale) * light, (.27 + .1 * pale) * light);
      if (i === 0) continue;
      const here = 1 + ring * (SIDES + 1) + i, inner = here - SIDES - 1;
      if (ring === 0) indices.push(0, here, here - 1); else indices.push(inner - 1, here, here - 1, inner - 1, inner, here);
    }
  });
  return vertexColored(positions, colors, indices);
}

/** A lotus in the pad's own space: two whorls of cupped petals, rose at the tips, around a gold heart. */
function blossomGeometry(): THREE.BufferGeometry {
  const positions: number[] = [], colors: number[] = [], indices: number[] = [], BASE = .008, X = -.022;
  const vertex = (angle: number, r: number, y: number, side: number, color: readonly number[]): number => {
    positions.push(X + Math.cos(angle) * r - Math.sin(angle) * side, BASE + y, Math.sin(angle) * r + Math.cos(angle) * side);
    colors.push(...color);
    return positions.length / 3 - 1;
  };
  const HEART = [.62, .5, .42], PETAL = [.72, .6, .74], TIP = [.7, .36, .56], GOLD = [1, .62, .2];
  for (const { petals, reach, rise, width, turn } of [{ petals: 8, reach: .058, rise: .02, width: .013, turn: 0 }, { petals: 6, reach: .036, rise: .038, width: .011, turn: .3 }]) {
    for (let i = 0; i < petals; i++) {
      const a = turn + i / petals * Math.PI * 2;
      const base = vertex(a, .006, 0, 0, HEART), left = vertex(a, reach * .58, rise * .6, width, PETAL), right = vertex(a, reach * .58, rise * .6, -width, PETAL);
      const fold = vertex(a, reach * .62, rise * .42, 0, PETAL), tip = vertex(a, reach, rise, 0, TIP);
      indices.push(base, left, fold, base, fold, right, left, tip, fold, fold, tip, right);
    }
  }
  const heart = vertex(0, 0, .024, 0, GOLD), ring = Array.from({ length: 6 }, (_, i) => vertex(i / 6 * Math.PI * 2, .01, .014, 0, GOLD));
  ring.forEach((corner, i) => indices.push(heart, ring[(i + 1) % ring.length]!, corner));
  return vertexColored(positions, colors, indices);
}

type Drifter = { object: THREE.Object3D; x: number; y: number; z: number; yaw: number; phase: number; reach: number };
type Pad = { x: number; z: number; yaw: number; size: number; phase: number };

/** The lake: a shimmering film over the baked water, drifting pads, and bobbing lilies and reeds. */
export class LakeWater {
  private readonly uniforms = { uTime: { value: 0 }, uRings: { value: Array.from({ length: MAX_RINGS }, () => new THREE.Vector3(1e4, 1e4, 0)) }, uLight: { value: new THREE.Color("#DCEEFF") }, uDark: { value: new THREE.Color("#232952") } };
  private readonly floaters: Drifter[] = [];
  private readonly pads: Pad[] = [];
  private readonly padMesh: THREE.InstancedMesh;
  private readonly blossomMesh: THREE.InstancedMesh;
  private readonly dummy = new THREE.Object3D();
  private readonly ringSources: Vec2[] = [];
  private time = 0;

  constructor(scene: THREE.Scene, shore: Vec2[], center: Vec2) {
    const shape = new THREE.Shape(shore.map(point => new THREE.Vector2(point.x, -point.z)));
    const field = shoreField(shore);
    const middle = field.origin.clone().addScaledVector(field.size, .5);
    const film = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.ShaderMaterial({
      uniforms: { ...THREE.UniformsUtils.merge([THREE.UniformsLib.fog, THREE.UniformsLib.lights]), ...this.uniforms,
        uShore: { value: field.texture }, uShoreOrigin: { value: field.origin }, uShoreSize: { value: field.size },
        uMoonX: { value: (middle.x - middle.y) * Math.SQRT1_2 } },
      vertexShader, fragmentShader, lights: true, fog: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    }));
    film.rotation.x = -Math.PI / 2; film.position.y = WATER_Y; film.renderOrder = 1; film.receiveShadow = true; film.name = "lake-film";
    scene.add(film);
    // Loose pads and leaves scattered on the open water, away from the shore.
    const random = seeded(31), inside = (x: number, z: number) => pointInside(shore, x, z) && distanceToEdge(shore, x, z) > .55;
    for (let tries = 0; tries < 400 && this.pads.length < 9; tries++) {
      const x = center.x + (random() - .5) * 8.4, z = center.z + (random() - .5) * 5.8;
      if (inside(x, z)) this.pads.push({ x, z, yaw: random() * 6.28, size: .55 + random() * .6, phase: random() * 6.28 });
    }
    this.pads.sort((a, b) => b.size - a.size);
    this.padMesh = new THREE.InstancedMesh(padGeometry(), new THREE.MeshLambertMaterial({ vertexColors: true }), Math.max(1, this.pads.length));
    this.padMesh.name = "lake-pads";
    this.blossomMesh = new THREE.InstancedMesh(blossomGeometry(), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: "#3A2F4C" }), BLOSSOMS);
    this.blossomMesh.count = Math.min(BLOSSOMS, this.pads.length); this.blossomMesh.name = "lake-blossoms";
    for (const mesh of [this.padMesh, this.blossomMesh]) {
      mesh.receiveShadow = true;
      mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(center.x, WATER_Y, center.z), 6); scene.add(mesh);
    }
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
      if (i < this.blossomMesh.count) this.blossomMesh.setMatrixAt(i, this.dummy.matrix);
    });
    this.padMesh.instanceMatrix.needsUpdate = this.blossomMesh.instanceMatrix.needsUpdate = true;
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
