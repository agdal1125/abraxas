import * as THREE from "three";
import { angleBetween, turnToward } from "./motion";
import { sculptActor } from "./turn-figures";
import { turnMaterial, type Sculpt } from "./turn-rig";
import type { FigureState } from "./sprite-figure";

const reduced = (): boolean => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

// Preserve the original footstep sound cadence, one audible beat per full stride.
export const PLAYER_STRIDE = Math.PI * 1.4 / 11;

export class TurnFigure {
  readonly object = new THREE.Group();
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly limbs: Sculpt["limbs"];
  private readonly rest: Float32Array;
  private readonly normals: Float32Array;
  private facing?: number;
  private state: FigureState | "sit" = "idle";
  private readonly seated?: THREE.BufferGeometry;
  private seat = 0;
  private readonly stepLength: number;
  private readonly hasTail: boolean;
  private stride = 0;
  private time = Math.random() * 10;
  private attention = 0;
  private tiltNow = 0;
  private wasWalking = false;
  private previousWag = 0;
  tilt = 0;
  hop = 0;

  constructor(readonly key: string) {
    const sculpt = sculptActor(key), geometry = sculpt.finish();
    if (key === "demi") this.seated = sculptActor(key, true).finish();
    this.limbs = sculpt.limbs;
    this.hasTail = this.limbs.some(limb => limb.tail);
    this.stepLength = key === "demi" ? .13 : PLAYER_STRIDE / 2;
    this.rest = new Float32Array(geometry.getAttribute("position").array);
    this.normals = new Float32Array(geometry.getAttribute("normal").array);
    this.mesh = new THREE.Mesh(geometry, turnMaterial);
    this.mesh.name = `sculpt-${key}`;
    // The camera sees the top of the volumes too. Fit the silhouette to the original footprint.
    this.object.scale.setScalar(key === "demi" ? .84 : .93);
    this.mesh.castShadow = true;
    this.object.add(this.mesh);
  }

  play(state: FigureState | "sit"): void { this.state = state; }
  advanceStride(distance: number): void {
    this.stride = (this.stride + Math.PI * distance / this.stepLength) % (Math.PI * 2);
  }
  attend(side: number): void { this.attention = THREE.MathUtils.clamp(side, -1, 1); }

  update(dt: number, quiet = false): void {
    const owner = this.object.parent?.rotation.y ?? 0;
    const still = reduced();
    if (this.facing === undefined || (still && !quiet)) this.facing = owner;
    if (!quiet && !still) {
      // Bound the change of the visible body only. A reversal must never hold up movement.
      const delta = angleBetween(this.facing, turnToward(this.facing, owner, dt));
      this.facing += THREE.MathUtils.clamp(delta, -15 * dt, 15 * dt);
    }
    this.object.rotation.y = angleBetween(owner, this.facing);
    if (quiet) return;
    const walking = !still && this.state === "walk";
    if (!still) this.time += dt;
    const t = this.time, speaking = this.state === "talk";
    let breath = walking ? -.017 * Math.cos(2 * this.stride) : Math.sin(t * 2) * .012;
    let lift = 0, sway = walking ? .026 * Math.sin(this.stride) : 0;
    if (!walking) {
      switch (this.key) {
        case "char-a": breath = .016 * Math.sin(t * 1.45); break;
        case "char-b": lift = (speaking ? .036 : .012) * Math.max(0, Math.sin(t * 3.7)) ** 2; break;
        case "char-c": sway = Math.sin(t * 1.8) * (speaking ? .049 : .023); break;
        case "char-d": breath = .01 * Math.sin(t * 1.2); break;
        case "resident-postman":
        case "resident-villager-b": lift = .024 * (1 + Math.sin(t * 2.8)); break;
      }
    }
    this.tiltNow += (this.attention * -.036 - this.tiltNow) * Math.min(1, dt * 6);
    this.mesh.position.y = still ? 0 : this.hop + lift;
    this.mesh.scale.y = still ? 1 : 1 + breath + (speaking ? .016 * Math.sin(t * 9) : 0);
    this.mesh.rotation.z = still ? 0 : this.tilt + this.tiltNow + sway;
    if (this.seated && (this.state === "sit" || this.seat > 0)) {
      const target = this.state === "sit" ? 1 : 0;
      this.setSeat(still || walking ? target : this.seat + THREE.MathUtils.clamp(target - this.seat, -5 * dt, 5 * dt));
      if (this.seat > 0) return;
    }
    const wag = still || !this.hasTail ? 0 : this.key === "demi" ? .49 * Math.sin(t * 14) : .115 * Math.sin(t * 2.3);
    this.pose(walking, wag);
  }

  setSeat(next: number): void {
    if (!this.seated || next === this.seat) return;
    this.seat = next;
    // Both poses share a mesh. The front paws stay planted as the haunches fold.
    const weight = THREE.MathUtils.smoothstep(next, 0, 1);
    for (const name of ["position", "normal"]) {
      const out = this.mesh.geometry.getAttribute(name), seated = this.seated.getAttribute(name).array;
      const standing = name === "position" ? this.rest : this.normals;
      for (let i = 0; i < standing.length; i++) out.array[i] = THREE.MathUtils.lerp(standing[i]!, seated[i]!, weight);
      out.needsUpdate = true;
    }
    this.wasWalking = false; this.previousWag = 0;
  }

  // Deform from the bind pose every time, so the feet and the shadow never accumulate drift.
  private pose(walking: boolean, wag: number): void {
    const tailChanged = wag !== this.previousWag;
    if (!walking && !this.wasWalking && !tailChanged) return;
    const positions = this.mesh.geometry.getAttribute("position"), normals = this.mesh.geometry.getAttribute("normal");
    const p = this.rest, n = this.normals, out = positions.array, lit = normals.array;
    for (const { start, end, joint: [x,y,z], swing, tail } of this.limbs) {
      if (tail ? !tailChanged : !walking && !this.wasWalking) continue;
      if (tail) {
        const c = Math.cos(wag), s = Math.sin(wag);
        for (let i = start * 3; i < end * 3; i += 3) {
          const dx = p[i]! - x, dz = p[i+2]! - z;
          out[i] = x + c * dx + s * dz; out[i+2] = z - s * dx + c * dz;
          lit[i] = c * n[i]! + s * n[i+2]!; lit[i+2] = c * n[i+2]! - s * n[i]!;
        }
        continue;
      }
      // The planted half of a stride moves back at constant speed. Only the returning foot lifts.
      const phase = (this.stride / Math.PI + (swing > 0 ? 0 : 1)) % 2;
      const reach = walking ? Math.abs(swing) * this.stepLength / (2 * this.object.scale.x) : 0;
      const step = reach * (phase < 1 ? 1 - 2 * phase : Math.cos(Math.PI * phase));
      const lift = phase > 1 ? reach * .35 * Math.sin(Math.PI * (phase-1)) : 0;
      for (let i = 3 * start; i < 3 * end; i += 3) {
        const weight = THREE.MathUtils.clamp((y - p[i+1]!) / (y * .71), 0, 1);
        out[i+1] = p[i+1]! + weight * lift;
        out[i+2] = p[i+2]! + weight * step;
      }
    }
    positions.needsUpdate = true;
    if (tailChanged) normals.needsUpdate = true;
    this.wasWalking = walking;
    this.previousWag = wag;
  }
}
