import * as THREE from "three";
import { SUN_DIRECTION } from "./light-rig";

// Scatter cells are CELL x CELL world units. Each item is nine floats: x, y, z, yaw, size, rank, r, g, b.
export const CELL = 3;
const STRIDE = 9;
// Ranks are cut into this many equal steps. A view that holds more items than the capacity drops the highest steps,
// so what stays on screen is an even sample of the field, not whichever cells were scanned first. Steps are fine, so
// dropping or adding one changes only a small share of what is drawn.
const STEPS = 256;
// A dropped step comes back only while the view stays under this share of the capacity, a few steps per refresh, so a
// count that rises and falls a little as the camera walks does not switch the same items back and forth.
const REGROW = .9;
const REGROW_STEPS = 4;
// The camera travels up to this far between refreshes, so items are kept this far past the edge of the view, plus their
// own reach and sway. Tight margins matter: every item drawn outside the view costs a phone as much as one on screen.
const TRAVEL = .25;
const SWAY = .07;
const hash = (cx: number, cz: number) => cx * 4099 + cz;

/** Ground footprint of the camera view (with margin), to know which hash cells to scan. */
export function viewCells(camera: THREE.OrthographicCamera, point: THREE.Vector3): { minX: number; maxX: number; minZ: number; maxZ: number } {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  const direction = camera.getWorldDirection(new THREE.Vector3());
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
    point.set(sx * 1.35, sy * 1.35, 0).unproject(camera);
    const t = -point.y / direction.y;
    minX = Math.min(minX, point.x + direction.x * t); maxX = Math.max(maxX, point.x + direction.x * t);
    minZ = Math.min(minZ, point.z + direction.z * t); maxZ = Math.max(maxZ, point.z + direction.z * t);
  }
  return { minX, maxX, minZ, maxZ };
}

/**
 * The camera's view as a rectangle in view space. A sphere is `seen` when it reaches into the rectangle, and `shades`
 * when the shadow it throws along the sun onto the ground might.
 */
export class ViewRect {
  private readonly view = new THREE.Matrix4();
  private readonly centre = new THREE.Vector3();
  private readonly fall = new THREE.Vector3();
  private halfX = 0;
  private halfY = 0;
  private midX = 0;
  private midY = 0;

  set(camera: THREE.OrthographicCamera): this {
    const p = camera.projectionMatrix.elements;
    this.view.copy(camera.matrixWorldInverse);
    this.halfX = 1 / p[0]!; this.halfY = 1 / p[5]!;
    this.midX = -p[12]! / p[0]!; this.midY = -p[13]! / p[5]!;
    // Where a shadow goes, in view units, for each unit the caster stands above the ground.
    this.fall.copy(SUN_DIRECTION).transformDirection(this.view).multiplyScalar(-1 / SUN_DIRECTION.y);
    return this;
  }

  private load(spheres: Float32Array, i: number): number {
    this.centre.set(spheres[i]!, spheres[i + 1]!, spheres[i + 2]!).applyMatrix4(this.view);
    this.centre.x -= this.midX; this.centre.y -= this.midY;
    return spheres[i + 3]!;
  }

  seen(spheres: Float32Array, i: number): boolean {
    const r = this.load(spheres, i);
    return Math.abs(this.centre.x) < this.halfX + r && Math.abs(this.centre.y) < this.halfY + r;
  }

  shades(spheres: Float32Array, i: number): boolean {
    const r = this.load(spheres, i), drop = spheres[i + 1]! + r;
    const dx = this.fall.x * drop / 2, dy = this.fall.y * drop / 2;
    return Math.abs(this.centre.x + dx) < this.halfX + r + Math.abs(dx) && Math.abs(this.centre.y + dy) < this.halfY + r + Math.abs(dy);
  }
}

/**
 * One InstancedMesh (one draw call) for thousands of static ground details. Items live in a coarse spatial hash;
 * each refresh writes only the ones near the view into the instance buffers, so the triangle count follows the
 * screen rather than the map. A large screen can see more items than the capacity; the view is then thinned evenly
 * by rank. Nothing here casts a shadow.
 */
export class ScatterLayer {
  readonly mesh: THREE.InstancedMesh;
  total = 0;
  private pending = new Map<number, number[]>();
  private cells = new Map<number, Float32Array>();
  private density = 1;
  private lastX = Infinity;
  private lastZ = Infinity;
  private lastWidth = 0;
  private lastHeight = 0;
  private lastDensity = -1;
  private steps = STEPS;
  private readonly counts = new Uint32Array(STEPS);
  private seenCells: Float32Array[] = [];
  private seenAt = new Int32Array(0);
  private readonly matrix = new THREE.Matrix4();
  private readonly quaternion = new THREE.Quaternion();
  private readonly up = new THREE.Vector3(0, 1, 0);
  private readonly scale = new THREE.Vector3();
  private readonly point = new THREE.Vector3();
  private readonly color = new THREE.Color();
  /** How far the model reaches from its lifted middle at size 1. */
  private readonly reach: number;

  constructor(scene: THREE.Scene, name: string, geometry: THREE.BufferGeometry, material: THREE.Material, readonly capacity: number, private readonly lift = .1) {
    this.mesh = new THREE.InstancedMesh(geometry, material, capacity);
    this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.castShadow = false; this.mesh.receiveShadow = true; this.mesh.name = name;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3); this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    scene.add(this.mesh);
    const position = geometry.getAttribute("position") as THREE.BufferAttribute | undefined;
    let reach = 0;
    for (let i = 0; i < (position?.count ?? 0); i++) reach = Math.max(reach, Math.hypot(position!.getX(i), position!.getY(i) - lift, position!.getZ(i)));
    this.reach = reach;
  }

  add(x: number, y: number, z: number, yaw: number, size: number, rank: number, color: THREE.Color): void {
    const key = hash(Math.floor(x / CELL), Math.floor(z / CELL));
    let list = this.pending.get(key); if (!list) this.pending.set(key, list = []);
    list.push(x, y, z, yaw, size, rank, color.r, color.g, color.b); this.total++;
  }

  /** Packs the build lists into typed arrays. Call once after the last `add`. */
  seal(): void {
    for (const [key, list] of this.pending) this.cells.set(key, Float32Array.from(list));
    this.pending.clear(); this.lastDensity = -1;
    this.seenCells = new Array<Float32Array>(this.total); this.seenAt = new Int32Array(this.total);
  }

  /** Items carry a random rank in [0, 1]; only those under `value` are drawn. */
  setDensity(value: number): void { this.density = value; }

  update(camera: THREE.OrthographicCamera): void {
    const width = camera.right - camera.left, height = camera.top - camera.bottom;
    const resized = Math.abs(width - this.lastWidth) >= .01 || Math.abs(height - this.lastHeight) >= .01 || this.density !== this.lastDensity;
    if (!resized && Math.hypot(camera.position.x - this.lastX, camera.position.z - this.lastZ) < TRAVEL) return;
    if (resized) this.steps = STEPS;
    this.lastX = camera.position.x; this.lastZ = camera.position.z; this.lastWidth = width; this.lastHeight = height; this.lastDensity = this.density;
    const { minX, maxX, minZ, maxZ } = viewCells(camera, this.point);
    const perX = 2 / width, perY = 2 / height;
    // First pass: the items in view, up to a few rank steps past those drawn now, counted per step.
    const counts = this.counts.fill(0), scan = Math.min(STEPS, this.steps + REGROW_STEPS), perStep = STEPS / this.density;
    let seen = 0;
    for (let cx = Math.floor(minX / CELL); cx <= Math.floor(maxX / CELL); cx++) for (let cz = Math.floor(minZ / CELL); cz <= Math.floor(maxZ / CELL); cz++) {
      const list = this.cells.get(hash(cx, cz)); if (!list) continue;
      for (let i = 0; i < list.length; i += STRIDE) {
        const step = Math.floor(list[i + 5]! * perStep);
        if (step >= scan) continue;
        this.point.set(list[i]!, list[i + 1]! + this.lift, list[i + 2]!).project(camera);
        const margin = TRAVEL + SWAY + this.reach * list[i + 4]!;
        if (Math.abs(this.point.x) > 1 + margin * perX || Math.abs(this.point.y) > 1 + margin * perY) continue;
        counts[step] = counts[step]! + 1;
        this.seenCells[seen] = list; this.seenAt[seen++] = i;
      }
    }
    let kept = 0;
    for (let k = 0; k < this.steps; k++) kept += counts[k]!;
    while (kept > this.capacity) kept -= counts[--this.steps]!;
    while (this.steps < scan && kept + counts[this.steps]! <= this.capacity * REGROW) kept += counts[this.steps++]!;
    // Second pass: write the kept items.
    let n = 0;
    for (let j = 0; j < seen; j++) {
      const list = this.seenCells[j]!, i = this.seenAt[j]!;
      if (Math.floor(list[i + 5]! * perStep) >= this.steps) continue;
      this.quaternion.setFromAxisAngle(this.up, list[i + 3]!);
      this.mesh.setMatrixAt(n, this.matrix.compose(this.point.set(list[i]!, list[i + 1]!, list[i + 2]!), this.quaternion, this.scale.setScalar(list[i + 4]!)));
      this.mesh.setColorAt(n, this.color.setRGB(list[i + 6]!, list[i + 7]!, list[i + 8]!));
      n++;
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}
