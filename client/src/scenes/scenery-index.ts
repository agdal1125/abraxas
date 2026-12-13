import * as THREE from "three";
import { VIEW_UP } from "./feedback";
import { SUN_DIRECTION } from "./light-rig";

const RIGHT = new THREE.Vector3(1, 0, -1).normalize();
const SHADOW_X = SUN_DIRECTION.dot(RIGHT) / SUN_DIRECTION.y;
const SHADOW_Y = SUN_DIRECTION.dot(VIEW_UP) / SUN_DIRECTION.y;
type Part = { left: number; right: number; top: number; bottom: number; from: number; end: number; visible: boolean };

/**
 * Fixed isometric camera. Bake each ornament's projected bounds and its entire shadow
 * down to the ground once. The vertex buffers stay resident, only the short list of
 * visible indices ever changes. This keeps one draw even at a busy crossroads.
 */
export class SceneryIndex {
  private parts: Part[] = [];
  private index: THREE.BufferAttribute;
  private x = Infinity;
  private y = Infinity;
  private width = 0;
  private height = 0;

  constructor(private readonly geometry: THREE.BufferGeometry, ends: readonly number[], cast: boolean) {
    const p = geometry.getAttribute("position");
    let from = 0;
    const point = new THREE.Vector3();
    for (const end of ends) {
      let left = Infinity, right = -Infinity, top = -Infinity, bottom = Infinity;
      for (let i = from; i < end; i++) {
        point.fromBufferAttribute(p, i);
        const x = point.dot(RIGHT), y = point.dot(VIEW_UP), h = cast ? Math.max(0, point.y) : 0;
        left = Math.min(left, x, x - h * SHADOW_X);
        right = Math.max(right, x, x - h * SHADOW_X);
        top = Math.max(top, y, y - h * SHADOW_Y);
        bottom = Math.min(bottom, y, y - h * SHADOW_Y);
      }
      this.parts.push({ from, end, left, right, top, bottom, visible: false });
      from = end;
    }
    const Index = p.count < 65535 ? Uint16Array : Uint32Array;
    this.index = new THREE.BufferAttribute(new Index(p.count), 1).setUsage(THREE.DynamicDrawUsage);
    geometry.setIndex(this.index);
    geometry.setDrawRange(0, 0);
  }

  update(camera: THREE.OrthographicCamera): void {
    const x = camera.position.dot(RIGHT), y = camera.position.dot(VIEW_UP);
    if (Math.abs(x - this.x) + Math.abs(camera.right - this.width) < .18 &&
        Math.abs(y - this.y) + Math.abs(camera.top - this.height) < .18) return;
    this.x = x; this.y = y; this.width = camera.right; this.height = camera.top;
    const dx = this.width + .42, dy = this.height + .42;
    let changed = false;
    for (const part of this.parts) {
      const visible = part.right >= x - dx && part.left <= x + dx && part.top >= y - dy && part.bottom <= y + dy;
      if (visible !== part.visible) { part.visible = visible; changed = true; }
    }
    if (!changed) return;
    let at = 0;
    const indices = this.index.array;
    for (const part of this.parts) if (part.visible)
      for (let i = part.from; i < part.end; i++) indices[at++] = i;
    this.geometry.setDrawRange(0, at);
    if (at > 0) {
      this.index.clearUpdateRanges();
      this.index.addUpdateRange(0, at);
      this.index.needsUpdate = true;
    }
  }
}
