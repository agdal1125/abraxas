import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { assetUrl } from "../asset-url";
import { FIGURE_LIGHT } from "./figure-light";
import { SUN_DIRECTION } from "./light-rig";
import { SPRITES } from "./sprite-figure";

type XYZ = readonly [number, number, number];
/** `floor` and `top` are the bind-pose bounds of `sculptActor(key)`, before the figure's own scale. */
type Fit = { top: number; floor?: number; socket?: XYZ };

// The camera framing, markers and dialogue clearance were tuned against the sculpted cast. Every model takes its exact height.
export const ACTOR_FIT: Record<string, Fit> = {
  "char-a": { top: .9152 },
  // The seed held against the fleece.
  "char-b": { top: .6915, socket: [0, .255, .25] },
  // The monocle.
  "char-c": { top: .842, socket: [-.022, .549, .235] },
  // The front of the free hand, high enough for the old bell to clear the floor.
  "char-d": { top: .7425, socket: [.19, .355, .18] },
  demi: { top: .4671 },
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
  return { geometry, map, grounded: !floor, height: top - floor, socket: fit.socket && new THREE.Vector3(...fit.socket), soles: findSoles(geometry) };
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
    // A tucked seed sinks into the fleece around it.
    float tucked = max(0., -uStoryLight) * (1. - smoothstep(.075, .125, length((vPoint - uSeed) * vec3(1., 1., .6))));
    art = mix(art, vec3(.86, .56, .38), tucked);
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
