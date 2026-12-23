import * as THREE from "three";
import type { Vec2 } from "../core/world/types";
import { clutterFactor, ObjectClearance } from "./nature-flora";
import { applyReveal, coversSubject, FOLIAGE_ORDER } from "./nature-reveal";
import { applyWind, windDepthMaterial } from "./nature-wind";
import type { PathField } from "./path-field";

type Loaded = { scene: THREE.Object3D; scale: number };
type Item = { x: number; z: number; start: number; count: number };
type Placed = { asset: string; x: number; z: number; rot?: number; scale?: number };
type Piece = { x: number; z: number; position: number[]; normal: number[]; color: number[] };
type Arrays = { position: Float32Array; normal: Float32Array; color: Float32Array; pivot?: Uint16Array };
/** Wind for a field of plants: the sway at the top of the tallest one, and that height. */
export type Sway = { amp: number; height: number };

const MARGIN = 1.48;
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

/**
 * Static roadside rocks, pebbles, and fence pieces, or a planted grove field. Every piece is pre-transformed once; each
 * refresh copies only the pieces near the view into one shared buffer. So the whole set costs one draw call (plus one
 * in the shadow pass) and the triangle count follows the screen, however many pieces the map holds.
 */
export class SceneryField {
  readonly mesh: THREE.Mesh;
  private readonly items: Item[] = [];
  private readonly source: Arrays;
  private readonly live: Partial<Record<keyof Arrays, THREE.BufferAttribute>>;
  private readonly point = new THREE.Vector3();
  private lastX = Infinity;
  private lastZ = Infinity;
  private lastExtent = 0;
  private lastSubjects?: readonly Vec2[];
  vertices = 0;

  private constructor(scene: THREE.Scene, pieces: Piece[], material: THREE.Material, name: string, sway?: Sway, seeThrough = false) {
    const total = pieces.reduce((sum, piece) => sum + piece.position.length / 3, 0);
    this.source = { position: new Float32Array(total * 3), normal: new Float32Array(total * 3), color: new Float32Array(total * 3) };
    // A half-precision vec4 keeps the former two-float budget for a grove of half a million vertices.
    if (sway || seeThrough) this.source.pivot = new Uint16Array(total * 4);
    let at = 0;
    for (const piece of pieces) {
      const count = piece.position.length / 3;
      this.source.position.set(piece.position, at * 3); this.source.normal.set(piece.normal, at * 3); this.source.color.set(piece.color, at * 3);
      // A merged field has a single model matrix. Keep the base, top and projected radius of each piece.
      if (this.source.pivot) {
        let top = 0, radius = 0;
        for (let i = 0; i < piece.position.length; i += 3) {
          top = Math.max(top, piece.position[i + 1]!);
          radius = Math.max(radius, Math.abs(piece.position[i]! - piece.x - piece.position[i + 2]! + piece.z) * Math.SQRT1_2);
        }
        const bounds = [piece.x, piece.z, top, radius].map(THREE.DataUtils.toHalfFloat);
        for (let i = at; i < at + count; i++) this.source.pivot.set(bounds, 4 * i);
      }
      this.items.push({ x: piece.x, z: piece.z, start: at, count }); at += count;
    }
    const geometry = new THREE.BufferGeometry();
    const attribute = (size: number) => new THREE.BufferAttribute(new Float32Array(total * size), size).setUsage(THREE.DynamicDrawUsage);
    this.live = { position: attribute(3), normal: attribute(3), color: attribute(3) };
    if (this.source.pivot) this.live.pivot = new THREE.Float16BufferAttribute(total * 4, 4).setUsage(THREE.DynamicDrawUsage);
    for (const [key, live] of Object.entries(this.live)) geometry.setAttribute(key, live);
    geometry.setDrawRange(0, 0);
    if (sway || seeThrough) material = material.clone();
    if (sway) applyWind(material, { ...sway, pivot: true });
    if (seeThrough) applyReveal(material, "field");
    this.mesh = new THREE.Mesh(geometry, material);
    if (seeThrough) this.mesh.renderOrder = FOLIAGE_ORDER;
    this.mesh.frustumCulled = false; this.mesh.castShadow = true; this.mesh.receiveShadow = true; this.mesh.name = name;
    if (sway) this.mesh.customDepthMaterial = windDepthMaterial(material);
    scene.add(this.mesh);
  }

  /** A field from ready-made world-space pieces (the meadow's mounds), drawn with the given material. */
  static fromPieces(scene: THREE.Scene, pieces: Piece[], material: THREE.Material, name: string): SceneryField {
    const field = new SceneryField(scene, pieces, material, name);
    field.mesh.castShadow = false;
    return field;
  }

  /**
   * With `sway` the pieces bend in the wind (planted groves); without it they stand still (stones and fences).
   * `heightAt` lifts each piece onto the meadow's mounds; `seeThrough` lets characters show through what stands in front.
   */
  static async build(scene: THREE.Scene, props: Placed[], load: (asset: string) => Promise<Loaded>, options?: { pathField?: PathField; clearObjects?: Vec2[]; name?: string; sway?: Sway; heightAt?: (x: number, z: number) => number; seeThrough?: boolean }): Promise<SceneryField | undefined> {
    const matrix = new THREE.Matrix4(), quaternion = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), normals = new THREE.Matrix3();
    const pieces: Piece[] = [];
    const objects = options?.clearObjects?.length ? new ObjectClearance(options.clearObjects) : undefined;
    const placedVariants: { x: number; z: number; family: string; asset: string }[] = [];
    let material: THREE.Material | undefined;
    for (const prop of props) {
      // Structural fences and large landmark boulders stay; small scattered pebbles/rocks follow clutter clustering and clearances.
      if (prop.asset === "pebbles" || prop.asset === "rock-small") {
        const edge = options?.pathField ? options.pathField.edgeDistance(prop.x, prop.z) : Infinity;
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
      const { scene: model, scale } = loaded;
      model.updateMatrixWorld(true);
      const placement = new THREE.Matrix4().compose(new THREE.Vector3(prop.x, options?.heightAt?.(prop.x, prop.z) ?? 0, prop.z), quaternion.setFromAxisAngle(up, prop.rot ?? 0), new THREE.Vector3().setScalar(scale * (prop.scale ?? 1)));
      const piece: Piece = { x: prop.x, z: prop.z, position: [], normal: [], color: [] };
      model.traverse(child => {
        if (!(child instanceof THREE.Mesh)) return;
        material ??= child.material as THREE.Material;
        const flat = child.geometry.index ? child.geometry.toNonIndexed() : child.geometry.clone();
        if (!flat.getAttribute("normal")) flat.computeVertexNormals();
        matrix.multiplyMatrices(placement, child.matrixWorld); normals.getNormalMatrix(matrix);
        const position = flat.getAttribute("position"), normal = flat.getAttribute("normal"), color = flat.getAttribute("color"), v = new THREE.Vector3();
        for (let i = 0; i < position.count; i++) {
          v.fromBufferAttribute(position, i).applyMatrix4(matrix); piece.position.push(v.x, v.y, v.z);
          v.fromBufferAttribute(normal, i).applyMatrix3(normals).normalize(); piece.normal.push(v.x, v.y, v.z);
          if (color) piece.color.push(color.getX(i), color.getY(i), color.getZ(i)); else piece.color.push(1, 1, 1);
        }
      });
      if (piece.position.length) pieces.push(piece);
    }
    return material && pieces.length ? new SceneryField(scene, pieces, material, options?.name ?? "scenery", options?.sway, options?.seeThrough) : undefined;
  }

  update(camera: THREE.OrthographicCamera, subjects?: readonly Vec2[]): void {
    const extent = camera.right - camera.left + camera.top - camera.bottom;
    if (subjects === this.lastSubjects && Math.hypot(camera.position.x - this.lastX, camera.position.z - this.lastZ) < .18 && Math.abs(extent - this.lastExtent) < .01) return;
    this.lastSubjects = subjects;
    this.lastX = camera.position.x; this.lastZ = camera.position.z; this.lastExtent = extent;
    let at = 0;
    for (const item of this.items) {
      this.point.set(item.x, .2, item.z).project(camera);
      if (Math.abs(this.point.x) > MARGIN || Math.abs(this.point.y) > MARGIN) continue;
      if (subjects && coversSubject(item, subjects)) continue;
      for (const [key, attribute] of Object.entries(this.live) as [keyof Arrays, THREE.BufferAttribute][]) {
        const size = attribute.itemSize;
        attribute.array.set(this.source[key]!.subarray(item.start * size, (item.start + item.count) * size), at * size);
      }
      at += item.count;
    }
    this.vertices = at;
    this.mesh.geometry.setDrawRange(0, at);
    if (!at) return;
    for (const attribute of Object.values(this.live)) {
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(0, at * attribute.itemSize);
      attribute.needsUpdate = true;
    }
  }
}
