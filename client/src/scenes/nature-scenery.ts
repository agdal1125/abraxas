import * as THREE from "three";
import type { Vec2 } from "../core/world/types";
import { clutterFactor, ObjectClearance } from "./nature-flora";
import { ViewRect } from "./nature-layer";
import { applyReveal } from "./nature-reveal";
import { applyWind, windDepthMaterial } from "./nature-wind";
import type { PathField } from "./path-field";

type Loaded = { scene: THREE.Object3D; scale: number };
type Placed = { asset: string; x: number; z: number; rot?: number; scale?: number };
/** Wind for a field of plants: the sway at the top of the tallest one, and that height. */
export type Sway = { amp: number; height: number };
export type SceneryOptions = {
  pathField?: PathField;
  clearObjects?: Vec2[];
  name?: string;
  /** Pieces bend in the wind (planted groves); without it they stand still (stones and fences). */
  sway?: Sway;
  /** Lifts each piece onto the meadow's mounds. */
  heightAt?: (x: number, z: number) => number;
  /** Lets characters show through what stands in front of them. */
  seeThrough?: boolean;
};

const VARIANT_FAMILIES: Record<string, readonly string[]> = {
  bush: ["bush", "bush-tall", "bush-spread"],
  "tree-young": ["tree-young", "tree-young-twin", "tree-young-lean"],
};
const VARIANT_OF = new Map<string, string>(Object.entries(VARIANT_FAMILIES).flatMap(([base, list]) => list.map(key => [key, base] as const)));
const VARIANT_RADIUS = 4.5;

function hashRoll(x: number, z: number): number {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

const IDENTITY = new THREE.Matrix4();

/** Every placement of one asset: the model's own geometry once, and one matrix and one bounding sphere per placement. */
class Kind {
  readonly parts: THREE.InstancedMesh[] = [];
  readonly total: number;
  private readonly spheres: Float32Array;
  private readonly live: THREE.InstancedBufferAttribute;
  /** Which placement each live slot holds, so a slot is rewritten only when it changes. */
  private readonly drawn: Int32Array;
  private readonly offscreen: Int32Array;
  private main = 0;
  private all = 0;

  constructor(name: string, model: THREE.Object3D, private readonly matrices: Float32Array, dress: (source: THREE.Material) => THREE.Material, sway: number) {
    this.total = matrices.length / 16;
    this.live = new THREE.InstancedBufferAttribute(new Float32Array(matrices), 16).setUsage(THREE.DynamicDrawUsage);
    this.drawn = Int32Array.from({ length: this.total }, (_, i) => i);
    this.offscreen = new Int32Array(this.total);
    this.spheres = new Float32Array(this.total * 4);
    const bounds = new THREE.Box3();
    model.updateMatrixWorld(true);
    model.traverse(child => {
      if (!(child instanceof THREE.Mesh) || Array.isArray(child.material)) return;
      let geometry = child.geometry as THREE.BufferGeometry;
      // Asset files keep their vertices in model space, so the loaded buffers are shared as they are.
      if (!child.matrixWorld.equals(IDENTITY)) geometry = geometry.clone().applyMatrix4(child.matrixWorld);
      if (!geometry.getAttribute("normal")) geometry.computeVertexNormals();
      geometry.computeBoundingBox(); bounds.union(geometry.boundingBox!);
      const material = dress(child.material as THREE.Material);
      const mesh = new THREE.InstancedMesh(geometry, material, 0);
      mesh.instanceMatrix = this.live;
      mesh.name = name; mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false; mesh.matrixAutoUpdate = false;
      mesh.customDepthMaterial = windDepthMaterial(material);
      // Placements past the edge of the view are drawn only into the shadow map, where their shadow may still fall in view.
      mesh.onBeforeShadow = () => { mesh.count = this.all; };
      mesh.onAfterShadow = () => { mesh.count = this.main; };
      this.parts.push(mesh);
    });
    const sphere = bounds.getBoundingSphere(new THREE.Sphere()), placed = new THREE.Sphere(), matrix = new THREE.Matrix4();
    for (let i = 0; i < this.total; i++) {
      placed.copy(sphere).applyMatrix4(matrix.fromArray(matrices, i * 16));
      placed.center.toArray(this.spheres, i * 4); this.spheres[i * 4 + 3] = placed.radius + sway;
    }
  }

  update(view: ViewRect): void {
    let main = 0, late = 0;
    for (let i = 0; i < this.total; i++) {
      if (view.seen(this.spheres, i * 4)) this.write(main++, i);
      else if (view.shades(this.spheres, i * 4)) this.offscreen[late++] = i;
    }
    for (let k = 0; k < late; k++) this.write(main + k, this.offscreen[k]!);
    this.main = main; this.all = main + late;
    for (const mesh of this.parts) { mesh.count = main; mesh.visible = this.all > 0; }
  }

  private write(slot: number, i: number): void {
    if (this.drawn[slot] === i) return;
    this.drawn[slot] = i;
    (this.live.array as Float32Array).set(this.matrices.subarray(i * 16, i * 16 + 16), slot * 16);
    this.live.needsUpdate = true;
  }

  get counts(): { main: number; shadow: number } { return { main: this.main, shadow: this.all }; }
}

/**
 * The map's scattered pieces: roadside rocks, pebbles and fences, or the planted groves. Each asset is one instanced
 * mesh over its own loaded geometry, so memory follows the number of assets, not the number of placements, and only
 * the placements that reach into the view (or whose shadow does) are drawn.
 */
export class SceneryField {
  private readonly view = new ViewRect();

  private constructor(readonly kinds: readonly Kind[]) {}

  static async build(scene: THREE.Scene, props: Placed[], load: (asset: string) => Promise<Loaded>, options: SceneryOptions = {}): Promise<SceneryField | undefined> {
    const { pathField, clearObjects, name = "scenery", sway, heightAt, seeThrough } = options;
    const objects = clearObjects?.length ? new ObjectClearance(clearObjects) : undefined;
    const placedVariants: { x: number; z: number; family: string; asset: string }[] = [];
    const placements = new Map<string, { model: THREE.Object3D; matrices: number[] }>();
    const matrix = new THREE.Matrix4(), position = new THREE.Vector3(), turn = new THREE.Quaternion(), size = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    for (const prop of props) {
      // Structural fences and large landmark boulders stay; small scattered pebbles/rocks follow clutter clustering and clearances.
      if (prop.asset === "pebbles" || prop.asset === "rock-small") {
        const edge = pathField ? pathField.edgeDistance(prop.x, prop.z) : Infinity;
        if (hashRoll(prop.x, prop.z) >= clutterFactor(prop.x, prop.z, edge, objects)) continue;
      }
      let asset = prop.asset;
      const family = VARIANT_OF.get(asset);
      if (family && asset === family) {
        const list = VARIANT_FAMILIES[family]!;
        const usedNearby = new Set(placedVariants.filter(v => v.family === family && Math.hypot(v.x - prop.x, v.z - prop.z) < VARIANT_RADIUS).map(v => v.asset));
        if (usedNearby.has(asset)) {
          const choices = list.filter(k => !usedNearby.has(k));
          const pool = choices.length ? choices : list.filter(k => k !== asset);
          asset = pool[Math.floor(hashRoll(prop.x, prop.z) * pool.length)] ?? asset;
        }
      }
      let loaded: Loaded;
      try { loaded = await load(asset); } catch { asset = prop.asset; loaded = await load(asset); }
      if (family) placedVariants.push({ x: prop.x, z: prop.z, family, asset });
      let entry = placements.get(asset);
      if (!entry) placements.set(asset, entry = { model: loaded.scene, matrices: [] });
      matrix.compose(position.set(prop.x, heightAt?.(prop.x, prop.z) ?? 0, prop.z), turn.setFromAxisAngle(up, prop.rot ?? 0), size.setScalar(loaded.scale * (prop.scale ?? 1)));
      entry.matrices.push(...matrix.elements);
    }
    const dress = (source: THREE.Material): THREE.Material => {
      if (!sway && !seeThrough) return source;
      const material = source.clone();
      if (sway) applyWind(material, { ...sway, world: true });
      if (seeThrough) applyReveal(material);
      return material;
    };
    const kinds = [...placements].map(([asset, { model, matrices }]) => new Kind(`${name}:${asset}`, model, Float32Array.from(matrices), dress, sway?.amp ?? 0)).filter(kind => kind.parts.length);
    if (!kinds.length) return undefined;
    for (const kind of kinds) scene.add(...kind.parts);
    return new SceneryField(kinds);
  }

  update(camera: THREE.OrthographicCamera): void {
    this.view.set(camera);
    for (const kind of this.kinds) kind.update(this.view);
  }

  /** Placements drawn now, on screen and in the shadow pass, per asset. */
  get debug(): Record<string, { main: number; shadow: number; total: number }> {
    return Object.fromEntries(this.kinds.map(kind => [kind.parts[0]!.name, { ...kind.counts, total: kind.total }]));
  }
}
