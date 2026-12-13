import * as THREE from "three";
import { MAX_FRAGMENTS } from "../core/fragments";
import { dialogueFocus, VIEW_UP } from "./feedback";
import { batch, gem, gold, pearl } from "./ornaments";
import type { LanternLight } from "./lantern-light";

const RIGHT = new THREE.Vector3(1, 0, -1).normalize();
const FRONT = RIGHT.clone().cross(VIEW_UP);
const FACING = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(RIGHT, VIEW_UP, FRONT));
const SMOOTH = THREE.MathUtils.smoothstep;
const TAU = Math.PI * 2;

function shardMesh() {
  // One small piece of nacre with a bevel and an inset four-point star.
  const shell = batch();
  shell.add(gem(.074, 1.7).scale(1, 1, .51), "#be926b", 0, 0, 0);
  shell.add(gem(.061, 1.72).scale(1, 1, .48), "#ffe7c3", 0, 0, .023);
  shell.add(gem(.03, 2), pearl, 0, .004, .045);
  shell.add(gem(.022, 2.21).rotateZ(Math.PI / 2), gold, 0, .004, .047);
  const { geometry, material } = shell.mesh(false);
  const pieces = new THREE.InstancedMesh(geometry, material, MAX_FRAGMENTS);
  pieces.name = "gate-shell"; pieces.frustumCulled = false;
  pieces.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  pieces.visible = false;
  return pieces;
}

/** The same twelve lights the player saw in the court. Only the number of
 * found pieces matters. No pick or affinity ever changes the choreography. */
export class GateShell {
  private pieces = shardMesh();
  private flames: ReturnType<LanternLight["movingStar"]>[] = [];
  private pose = new THREE.Object3D();
  private heart = new THREE.Vector3();
  private time = 0;
  private count = 0;
  private child?: THREE.Vector3;
  private returning = false;
  private listening = false;
  readonly centre: THREE.Vector3;

  constructor(scene: THREE.Scene, glow: LanternLight, gate: THREE.Vector3) {
    this.centre = gate.clone().addScaledVector(FRONT, .94);
    this.centre.y += 1.03;
    for (let i = 0; i < MAX_FRAGMENTS; i++) this.flames.push(glow.movingStar(i % 2 ? "#ffca83" : "#fff2c4"));
    scene.add(this.pieces);
  }

  setCount(n: number): void {
    this.count = n;
    if (n === MAX_FRAGMENTS) this.listening = false;
  }
  gather(player: THREE.Vector3): void {
    this.time = 0; this.child = player; this.returning = false; this.listening = false;
  }
  receive(): void {
    if (!this.child || this.returning || this.count !== MAX_FRAGMENTS) return;
    this.time = 0; this.returning = true;
  }
  clear(): void {
    if (!this.child) return;
    this.child = undefined; this.pieces.visible = false;
    for (const flame of this.flames) flame(this.centre, 0);
  }

  /** Fit the whole astrolabe above the dialogue from any approach to the
   * gate. Close in only after the pieces have started to leave its rim. */
  frame(player: THREE.Vector3, dog: THREE.Vector3, near: number, reduced: boolean) {
    // Hold a two-shot across all four answers. The arch returns just once,
    // with its final star, instead of zooming in and out for each response.
    if (this.listening) {
      const halfHeight = reduced ? near : near * 1.2;
      return { focus: dialogueFocus(player, dog, halfHeight), halfHeight };
    }
    const top = this.centre.dot(VIEW_UP) + 1.2;
    const feet = Math.min(player.dot(VIEW_UP), dog.dot(VIEW_UP));
    const wide = Math.max(2.3, (top - feet) / 1.105);
    const focus = player.clone().lerp(this.centre, .36);
    focus.addScaledVector(VIEW_UP, top - .912 * wide - focus.dot(VIEW_UP));
    const landing = this.returning && !reduced ? SMOOTH(this.time, 1.06, 1.96) : 0;
    if (landing) focus.lerp(dialogueFocus(player, player, near), landing);
    return { focus, halfHeight: THREE.MathUtils.lerp(wide, near, landing) };
  }

  update(dt: number, reduced: boolean, quiet: boolean): void {
    if (!this.child) return;
    if (quiet && !this.returning) this.listening = true;
    if (quiet || this.listening) {
      if (this.pieces.visible) {
        this.pieces.visible = false;
        for (const flame of this.flames) flame(this.centre, 0);
      }
      return;
    }
    this.time += dt;
    const back = this.returning;
    if (back && this.time > (reduced ? .85 : 1.96)) { this.clear(); return; }
    const t = reduced ? 4 : this.time;
    this.pieces.visible = true; this.pieces.count = this.count;
    this.heart.copy(this.child).addScaledVector(FRONT, .12);
    this.heart.y += .32;
    for (let i = 0; i < this.count; i++) {
      const phi = TAU * (i + 1) / MAX_FRAGMENTS;
      const delay = back ? .32 + .055 * i : i * .038;
      const u = SMOOTH(t - delay, 0, back ? .94 : .88);
      const approach = reduced ? 1 : back ? 1 - u : u;
      const fade = reduced ? 1 : back ? 1 - SMOOTH(u, .76, 1) : SMOOTH(u, 0, .38);
      const turn = phi + (1 - approach) * (back ? 1.94 : -1.74);
      const pulse = reduced ? 0 : Math.sin(2 * t + 3 * phi);
      const size = (i % 2 ? 1.13 : .92) + .019 * pulse;
      const lift = .34 * Math.sin(Math.PI * approach);
      const pose = this.pose;
      pose.position.copy(this.heart).lerp(this.centre, approach);
      pose.position.addScaledVector(RIGHT, size * Math.sin(turn) * approach);
      pose.position.addScaledVector(VIEW_UP, .91 * size * Math.cos(turn) * approach + lift);
      pose.position.addScaledVector(FRONT, .13 * Math.sin(2 * turn) * approach + lift);
      pose.quaternion.copy(FACING);
      pose.rotateZ(-turn); pose.rotateY(.43 * pulse + (1 - approach) * Math.PI * 2);
      pose.scale.setScalar((.76 + .24 * approach) * fade);
      pose.updateMatrix();
      this.pieces.setMatrixAt(i, pose.matrix);
      this.flames[i]!(pose.position, (.33 + .07 * pulse + lift * .2) * fade);
    }
    this.pieces.instanceMatrix.needsUpdate = true;
  }
}
