import * as THREE from "three";
import { loadSpriteTexture, SpriteFigure } from "./sprite-figure";
import type { DemiGesture } from "../core/world/demi-play";
import type { Vec2 } from "../core/world/types";

export type DemiMode = "hidden" | "follow" | "lead" | "sit" | "gate" | "ending";

// Preserves the Egg-borne Hatchling Spirit's cosmic vertex palette (pearl shell, night-sky face,
// warm starlight eyes, kintsugi gold rim, and nebula core) without flattening colors to grey-white.
export function whitenPlayer(_object: THREE.Object3D): void {
  // Intentional identity: player.glb now carries its final cosmic COLOR_0 palette directly.
}

const SPARK_LIFE = 1.1;
// Faces the fixed village camera, which sits on the +x+z diagonal.
const CAMERA_YAW = Math.PI / 4;

function buildPetSpark(): THREE.Mesh<THREE.ShapeGeometry, THREE.MeshBasicMaterial> {
  // Warm 4-point starlight mote on petting (keeps the renderOrder = 10 contract).
  const pts = [
    [0, .54], [-.14, .14], [-.54, 0], [-.14, -.14],
    [0, -.54], [.14, -.14], [.54, 0], [.14, .14],
  ] as const;
  const shape = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  const spark = new THREE.Mesh(
    new THREE.ShapeGeometry(shape),
    new THREE.MeshBasicMaterial({ color: "#ffe8a3", transparent: true, side: THREE.DoubleSide, depthTest: false, depthWrite: false }),
  );
  spark.scale.setScalar(.16); spark.visible = false; spark.renderOrder = 10;
  return spark;
}

// Demi is the small white Maltese-Shih Tzu puppy of the opening film, drawn from its painted card (characters-v2/demi).
export class Demi {
  readonly object = new THREE.Group();
  /** Resolves once the painting is loaded (immediately where there is no browser, as in unit tests). */
  readonly ready: Promise<void>;
  private mode: DemiMode = "hidden";
  private trail: Vec2[] = [];
  private last: Vec2;
  private figure = new SpriteFigure("demi");
  private time = 0;
  private held = false;
  private gesture: DemiGesture | null = null;
  private spark = buildPetSpark();
  private sparkAge = SPARK_LIFE;
  private seen: Vec2 = { x: 0, z: 0 };
  private following = false;

  constructor(position: Vec2) {
    this.object.add(this.figure.object, this.spark);
    this.last = { ...position }; this.reset(position); this.object.visible = false; this.figure.setPace(1.2);
    this.ready = typeof document === "undefined" ? Promise.resolve()
      : loadSpriteTexture("demi").then(texture => { this.figure.texture = texture; }, error => { console.warn("Demi sprite failed to load", error); });
  }

  reset(position: Vec2): void {
    this.object.position.set(position.x, 0, position.z); this.last = { ...position }; this.trail = []; this.seen = { ...position }; this.following = false;
  }

  // While held the village moves Demi directly, so the follow trail stays out of the way.
  hold(gesture: DemiGesture | null): void {
    this.held = true; this.gesture = gesture; this.following = false;
    if (gesture === "pet") this.sparkAge = 0;
  }

  release(position: Vec2): void {
    this.held = false; this.gesture = null; this.trail = []; this.last = { ...position }; this.following = false;
    // End the petting mote at once so it cannot linger over a measurement choice.
    this.sparkAge = SPARK_LIFE; this.spark.visible = false;
  }

  walkTo(position: Vec2): void {
    const dx = position.x - this.object.position.x, dz = position.z - this.object.position.z;
    this.object.position.set(position.x, 0, position.z);
    if (Math.hypot(dx, dz) >= .005) this.object.rotation.y = Math.atan2(dx, dz);
  }

  face(position: Vec2): void {
    this.object.rotation.y = Math.atan2(position.x - this.object.position.x, position.z - this.object.position.z);
  }

  setMode(mode: DemiMode, position: Vec2): void {
    if (mode === this.mode) return;
    this.mode = mode; this.object.visible = mode !== "hidden";
    this.trail = []; this.last = { ...position }; this.following = false;
  }

  update(position: Vec2, dt: number): void {
    this.time += dt;
    this.updateSpark(dt);
    this.step(position, dt);
    // Walks whenever it moved since the last frame, whoever moved it (following here, or the village leading it).
    const at = this.object.position, moved = Math.hypot(at.x - this.seen.x, at.z - this.seen.z) > 1e-4;
    this.seen = { x: at.x, z: at.z };
    this.figure.play(moved && !this.gesture ? "walk" : "idle");
    if (this.mode !== "hidden") this.figure.update(dt);
  }

  private step(position: Vec2, dt: number): void {
    if (this.gesture) { this.perform(this.gesture, dt); return; }
    this.settle(dt);
    if (this.mode !== "follow" || this.held) { this.following = false; return; }
    const distance = Math.hypot(position.x - this.last.x, position.z - this.last.z);
    if (distance > 2) { this.reset(position); return; }
    if (distance > .025) { this.trail.push({ ...position }); this.last = { ...position }; }
    const dist = Math.hypot(position.x - this.object.position.x, position.z - this.object.position.z);
    if (this.trail.length < 2) { this.following = false; return; }
    if (this.following) {
      if (dist <= .36) { this.following = false; return; }
    } else {
      if (dist < .50) return;
      this.following = true;
    }
    let remaining = dt * 1.4;
    while (remaining > 0 && this.trail.length > 1) {
      const next = this.trail[0]!;
      const dx = next.x - this.object.position.x, dz = next.z - this.object.position.z, length = Math.hypot(dx, dz);
      if (length < 1e-5) { this.trail.shift(); continue; }
      const step = Math.min(length, remaining);
      this.object.position.x += dx / length * step; this.object.position.z += dz / length * step;
      if (length >= .005) this.object.rotation.y = Math.atan2(dx, dz);
      remaining -= step;
      if (step === length) this.trail.shift();
    }
  }

  // Gestures ease back out once they end.
  private settle(dt: number): void {
    const ease = Math.min(1, dt * 10);
    this.figure.tilt -= this.figure.tilt * ease; this.figure.hop -= this.figure.hop * ease;
  }

  private perform(gesture: DemiGesture, dt: number): void {
    const figure = this.figure, ease = Math.min(1, dt * 10);
    if (gesture === "pet") {
      // Happy little hops, rocking once per hop.
      figure.hop = Math.abs(Math.sin(this.time * 9)) * .04;
      figure.tilt = Math.sin(this.time * 9) * .05;
    } else if (gesture === "sniff") {
      figure.tilt += (-.09 + Math.sin(this.time * 7) * .015 - figure.tilt) * ease;
      figure.hop -= figure.hop * ease;
    } else {
      figure.tilt += (.1 - figure.tilt) * ease;
      figure.hop -= figure.hop * ease;
    }
  }

  private updateSpark(dt: number): void {
    this.sparkAge += dt;
    const life = this.sparkAge / SPARK_LIFE;
    this.spark.visible = life < 1;
    if (life >= 1) return;
    this.spark.position.y = .46 + life * .3;
    this.spark.rotation.y = CAMERA_YAW - this.object.rotation.y;
    this.spark.material.opacity = 1 - life * life;
  }
}
