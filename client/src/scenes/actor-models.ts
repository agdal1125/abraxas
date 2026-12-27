import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { assetUrl } from "../asset-url";
import { FIGURE_LIGHT } from "./figure-light";
import { SUN_DIRECTION } from "./light-rig";
import { SPRITES } from "./sprite-figure";

type XYZ = readonly [number, number, number];
/** `floor` and `top` are the bind-pose bounds of `sculptActor(key)`, before the figure's own scale. */
type Fit = { top: number; floor?: number; socket?: XYZ; pose?: PartPose };
/** The separate parts that lie wholly inside the box lift forward about the pivot, then move. */
type PartPose = { min: XYZ; max: XYZ; pivot: XYZ; lift: number; move: XYZ };

// The camera framing, markers and dialogue clearance were tuned against the sculpted cast. Every model but Demi takes its exact height.
export const ACTOR_FIT: Record<string, Fit> = {
  "char-a": { top: .9152 },
  // The middle of the sprout between the paws. The leaves stand clear of the body, so a hidden seed also draws them back under the fleece.
  "char-b": { top: .6915, socket: [.009, .237, .25], pose: { min: [-.09, .16, .21], max: [.09, .31, .28], pivot: [0, 0, 0], lift: 0, move: [0, 0, -.12] } },
  // The centre of the monocle's large ring, over the eye on the character's right.
  "char-c": { top: .842, socket: [-.054, .547, .082] },
  // The free hand hangs too low for the old bell to clear the floor, so that arm lifts and the socket is its raised fist.
  "char-d": { top: .7425, socket: [.166, .362, .285], pose: { min: [.12, .17, -.01], max: [.23, .51, .12], pivot: [.165, .455, .04], lift: 1.02, move: [0, 0, 0] } },
  // A tenth under the sculpt's .4671. The full coat fills more of its height, and Demi has to stay the small one beside the player.
  demi: { top: .42 },
  "resident-postman": { floor: .012, top: .6139 },
  "resident-stage": { top: .6697 },
  "resident-tasting": { top: .6911 },
  "resident-books": { top: .7505 },
  "resident-workshop": { top: .6644 },
  "resident-fisher": { top: .6424 },
  "resident-merchant": { top: .679 },
  // Both small spirits hold a letter in front of the belly, below the face.
  "resident-villager-a": { top: .5978, socket: [0, .11, .25] },
  "resident-villager-b": { floor: .078, top: .6342, socket: [0, .183, .14] },
};

export type ActorModel = {
  geometry: THREE.BufferGeometry;
  map: THREE.Texture;
  /** Hovering spirits keep a gap under them and take no contact shade. */
  grounded: boolean;
  height: number;
  socket?: THREE.Vector3;
  /** Tors lifting his arm, Pomu tucking the sprout away or Demi sitting. */
  posed?: THREE.BufferGeometry;
  /** The few vertices that can touch the floor when the body tips. */
  soles: THREE.Vector3[];
};

const models = new Map<string, ActorModel>();
let loading: Promise<void> | undefined;

export function createModelLoader(): GLTFLoader {
  const draco = new DRACOLoader();
  draco.setDecoderPath(`${import.meta.env.BASE_URL}assets/abraxas/decoders/`); draco.setWorkerLimit(1);
  return new GLTFLoader().setDRACOLoader(draco);
}

/** Loads every model once. An actor whose file fails keeps its sculpted body, and the next call tries that file again. */
export function preloadActorModels(loader = createModelLoader()): Promise<void> {
  return loading ??= Promise.all(Object.keys(ACTOR_FIT).filter(key => !models.has(key)).map(async key => {
    try {
      const { geometry, map } = readModel(await loader.loadAsync(assetUrl(`assets/abraxas/actors/${SPRITES[key]!.file}.glb`)));
      map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
      models.set(key, fitModel(key, geometry, map));
    } catch (error) {
      console.warn(`Actor model failed to load: ${key}`, error);
    }
  })).then(() => { if (models.size < Object.keys(ACTOR_FIT).length) loading = undefined; });
}

export function getActorModel(key: string): ActorModel | undefined { return models.get(key); }

export function registerActorModelForTest(key: string, model: { geometry: THREE.BufferGeometry; map: THREE.Texture }): void {
  models.set(key, fitModel(key, model.geometry, model.map));
}

export function clearActorModelsForTest(): void { models.clear(); loading = undefined; }

function readModel({ scene }: GLTF): { geometry: THREE.BufferGeometry; map: THREE.Texture } {
  scene.updateMatrixWorld(true);
  let found: { geometry: THREE.BufferGeometry; map: THREE.Texture } | undefined;
  scene.traverse(node => {
    if (found || !(node instanceof THREE.Mesh)) return;
    const { map } = node.material as THREE.MeshStandardMaterial;
    if (map) found = { geometry: (node.geometry as THREE.BufferGeometry).applyMatrix4(node.matrixWorld), map };
  });
  if (!found) throw new Error("Actor model has no textured mesh");
  return found;
}

function fitModel(key: string, geometry: THREE.BufferGeometry, map: THREE.Texture): ActorModel {
  const fit = ACTOR_FIT[key];
  if (!fit) throw new Error(`Unknown actor model: ${key}`);
  const { top, floor = 0 } = fit;
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox!;
  const scale = (top - floor) / (max.y - min.y);
  geometry.translate(0, -min.y, 0).scale(scale, scale, scale).translate(0, floor, 0);
  geometry.computeBoundingBox(); geometry.computeBoundingSphere();
  return { geometry, map, grounded: !floor, height: top - floor, socket: fit.socket && new THREE.Vector3(...fit.socket), posed: key === "demi" ? seatedDemi(geometry) : fit.pose && poseParts(geometry, fit.pose), soles: findSoles(geometry) };
}

// The opening's seated pose in the village's +Y up, +Z forward frame, without a sideways glance.
function seatedDemi(standing: THREE.BufferGeometry): THREE.BufferGeometry {
  const sitting = standing.clone(), points = sitting.getAttribute("position");
  const smooth = THREE.MathUtils.smoothstep;
  const p = new THREE.Vector3(), axis = new THREE.Vector3(1, 0, 0);
  const pitch = (y: number, z: number, angle: number) => {
    p.y -= y; p.z -= z;
    p.applyAxisAngle(axis, angle);
    p.y += y; p.z += z;
  };
  for (let i = 0; i < points.count; i++) {
    const { x, y, z } = p.fromBufferAttribute(points, i);
    const rear = 1 - smooth(z, -.062, .038), hip = rear * (1 - smooth(y, .211, .276));
    const head = smooth(y + .45 * (z - .063), .197, .294);
    const trunk = Math.max(rear, smooth(y, .05, .197));
    const tail = smooth(-z, .144, .18) * (1 - smooth(y, .107, .167));
    const shin = hip * (1 - smooth(y, .042, .105)) * (1 - tail);
    // Turn about the neck and shoulders. Keep the face rigid and the front paws planted.
    pitch(.223, .071, .51 * head);
    pitch(.126, .088, -.82 * trunk);
    p.z -= .034 * hip;
    p.y += .011 * trunk - .008 * hip;
    const press = Math.log1p(Math.exp(-135 * p.y)) / 135;
    p.x = x * (1 + hip * Math.min(press * 4, .16) + .24 * shin);
    p.y += hip * press;
    p.y = Math.max(0, THREE.MathUtils.lerp(p.y, .048 * (1 - Math.exp(-y / .048)), shin));
    p.z = THREE.MathUtils.lerp(p.z, z + .071, shin);
    // Lower the curl as a unit. Folding it under the hip crushes its tip halfway through the sit.
    p.x = THREE.MathUtils.lerp(p.x, x, tail);
    p.y = THREE.MathUtils.lerp(p.y, y - .065, tail);
    p.z = THREE.MathUtils.lerp(p.z, z + .011, tail);
    points.setXYZ(i, p.x, p.y, p.z);
  }
  sitting.computeVertexNormals(); sitting.computeBoundingBox(); sitting.computeBoundingSphere();
  return sitting;
}

function connectedPart(geometry: THREE.BufferGeometry): (vertex: number) => number {
  const rest = geometry.getAttribute("position"), index = geometry.index!;
  // UV seams split a corner into several vertices, so corners are joined by place before the parts are told apart.
  const corners = new Map<string, number>(), part = Array.from({ length: rest.count }, (_, i) => {
    const corner = `${rest.getX(i)},${rest.getY(i)},${rest.getZ(i)}`;
    if (!corners.has(corner)) corners.set(corner, i);
    return corners.get(corner)!;
  });
  const root = (i: number) => { while (part[i] !== i) i = part[i] = part[part[i]!]!; return i; };
  for (let i = 0; i < index.count; i += 3) for (const j of [1, 2]) part[root(index.getX(i + j))] = root(index.getX(i));
  return root;
}

// Pomu and the lake spirit have separate feet tucked into a round body that hangs below their hips.
export function legVertices(geometry: THREE.BufferGeometry, hip: number, tucked: boolean): number[] {
  const points = geometry.getAttribute("position"), legs: number[] = [];
  for (let i = 0; i < points.count; i++) if (points.getY(i) < hip) legs.push(i);
  if (!tucked) return legs;
  const part = connectedPart(geometry), feet = new Set<number>();
  for (const i of legs) if (points.getY(i) < .001) feet.add(part(i));
  return legs.filter(i => feet.has(part(i)));
}

function poseParts(geometry: THREE.BufferGeometry, { min, max, pivot, lift, move }: PartPose): THREE.BufferGeometry {
  const rest = geometry.getAttribute("position"), index = geometry.index!, point = new THREE.Vector3();
  const root = connectedPart(geometry);
  const box = new THREE.Box3(new THREE.Vector3(...min), new THREE.Vector3(...max)), outside = new Set<number>();
  for (let i = 0; i < rest.count; i++) if (!box.containsPoint(point.fromBufferAttribute(rest, i))) outside.add(root(i));

  const position = rest.clone(), normal = geometry.getAttribute("normal").clone();
  const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -lift);
  const from = new THREE.Vector3(...pivot), to = new THREE.Vector3(...move).add(from);
  for (let i = 0; i < rest.count; i++) {
    if (outside.has(root(i))) continue;
    point.fromBufferAttribute(rest, i).sub(from).applyQuaternion(turn).add(to);
    position.setXYZ(i, point.x, point.y, point.z);
    point.fromBufferAttribute(normal, i).applyQuaternion(turn);
    normal.setXYZ(i, point.x, point.y, point.z);
  }
  // The files leave out faces that two touching parts hide. Once a part moves, the far wall shows through those openings.
  const faces = Array.from(index.array);
  for (let i = 0; i < index.count; i += 3) faces.push(index.getX(i), index.getX(i + 2), index.getX(i + 1));
  const posed = new THREE.BufferGeometry().setIndex(faces);
  posed.setAttribute("position", position).setAttribute("normal", normal).setAttribute("uv", geometry.getAttribute("uv"));
  posed.computeBoundingBox(); posed.computeBoundingSphere();
  return posed;
}

// For a body tipped by a given slope, one vertex per direction reaches lowest.
function findSoles(geometry: THREE.BufferGeometry): THREE.Vector3[] {
  const points = geometry.getAttribute("position"), lowest = new Set<number>();
  for (const slope of [0, .04, .12, .26]) for (let i = 0; i < 12; i++) {
    const x = slope * Math.cos(i * Math.PI / 6), z = slope * Math.sin(i * Math.PI / 6);
    let best = 0, depth = Infinity;
    for (let j = 0; j < points.count; j++) {
      const y = points.getY(j) + x * points.getX(j) + z * points.getZ(j);
      if (y < depth) { depth = y; best = j; }
    }
    lowest.add(best);
  }
  return [...lowest].map(i => new THREE.Vector3().fromBufferAttribute(points, i));
}

const vertexShader = /* glsl */`
  varying vec2 vUv;
  varying vec3 vNormal, vEye, vPoint;
  #include <fog_pars_vertex>
  void main() {
    vUv = uv;
    vPoint = position;
    vNormal = mat3(modelMatrix) * normal;
    // Every ray of the orthographic camera is parallel to its axis.
    vEye = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;

// The painted texture already holds soft studio shading, so the sun and the sky only move it by about a fifth.
const fragmentShader = /* glsl */`
  uniform sampler2D map;
  uniform vec3 uSun, uTint, uRim, uBounce, uSeed;
  uniform float uRimStrength, uStoryLight, uGrounded;
  varying vec2 vUv;
  varying vec3 vNormal, vEye, vPoint;
  #include <common>
  #include <fog_pars_fragment>
  void main() {
    // One level finer than the default keeps the eyes and the gold thread crisp at village scale.
    vec3 art = texture2D(map, vUv, -.75).rgb;
    // A tucked seed takes its painted glow along. The ratio turns that glow back into fleece and keeps the paws' shading.
    float tucked = max(0., -uStoryLight) * (1. - smoothstep(.075, .125, length((vPoint - uSeed) * vec3(1., 1., .6))));
    art *= mix(vec3(1.), vec3(.92, .8, 1.23), tucked);
    vec3 n = normalize(vNormal);
    float wrap = .5 + .5 * dot(n, uSun);
    vec3 sky = mix(mix(uBounce * .62, uTint, smoothstep(-.7, .5, n.y)), vec3(1.), .3);
    vec3 light = sky * mix(.18, 1.5, wrap * wrap * (3. - 2. * wrap));
    vec3 color = art * (.8 + .2 * light);
    float edge = 1. - max(0., dot(n, normalize(vEye)));
    edge *= edge;
    vec3 side = mat3(viewMatrix) * n;
    color = mix(color, uRim, edge * max(0., dot(side.xy, vec2(.75, .66))) * uRimStrength * .5);
    color += (.35 * art + vec3(.42, .25, .1)) * edge * max(0., uStoryLight);
    color *= 1. - uGrounded * .3 * (1. - smoothstep(0., .05, vPoint.y));
    gl_FragColor = vec4(color, 1.);
    #include <colorspace_fragment>
    #include <fog_fragment>
  }`;

/**
 * One material per figure, because each has its own story light. All of them share a program, the texture and the
 * chapter light. The renderer writes the scene's current fog into any material with `fog: true` on every draw.
 * Like the sculpted cast, the painting is already in display colours. AgX would bleach its reds and golds.
 */
export function createActorMaterial(map: THREE.Texture, grounded: boolean, seed?: THREE.Vector3): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      map: { value: map }, uSun: { value: SUN_DIRECTION }, uGrounded: { value: grounded ? 1 : 0 },
      uStoryLight: { value: 0 }, uSeed: { value: seed ?? new THREE.Vector3() },
      uTint: FIGURE_LIGHT.tint, uRim: FIGURE_LIGHT.rim, uRimStrength: FIGURE_LIGHT.rimStrength, uBounce: FIGURE_LIGHT.bounce,
    },
    vertexShader, fragmentShader, fog: true, toneMapped: false,
  });
}
