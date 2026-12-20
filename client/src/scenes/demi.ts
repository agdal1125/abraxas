import * as THREE from "three";
import { screenSide } from "./sprite-figure";
import { TurnFigure } from "./turn-figure";
import type { DemiGesture } from "../core/world/demi-play";
import type { Vec2 } from "../core/world/types";
import { arrivalPace, paceToward } from "./motion";

export type DemiMode = "hidden" | "follow" | "lead" | "sit" | "gate" | "ending";

const SPARK_LIFE = 1.1;
// Once caught up and rested, Demi steps to the player's screen side and a little behind, so the white coat
// never stands between the camera (+x+z diagonal) and the player's chest.
const FLANK_SIDE = .42, FLANK_BACK = .14, REST_BEFORE_FLANK = .35, FLANK_SPEED = .9;

/** Where Demi rests beside a standing player: `side` 1 is screen-right (+x, -z), -1 screen-left. */
export function flankSpot(player: Vec2, side: 1 | -1, depth = FLANK_BACK): Vec2 {
  const across = side * FLANK_SIDE * Math.SQRT1_2, back = depth * Math.SQRT1_2;
  return { x: player.x + across - back, z: player.z - across - back };
}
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

// The small white puppy follows the silhouette of the opening film and characters-v2/demi.
export class Demi {
  readonly object = new THREE.Group();
  private mode: DemiMode = "hidden";
  private trail: Vec2[] = [];
  private last: Vec2;
  private figure = new TurnFigure("demi");
  private time = 0;
  private held = false;
  private gesture: DemiGesture | null = null;
  private spark = buildPetSpark();
  private sparkAge = SPARK_LIFE;
  private seen: Vec2 = { x: 0, z: 0 };
  private following = false;
  /** Seconds the player has stood still with Demi caught up. */
  private rest = 0;
  private flank: Vec2 | null = null;
  /** How fast Demi is walking, 0 standing .. 1 full speed; it climbs and brakes instead of jumping. */
  private pace = 0;

  constructor(position: Vec2) {
    this.object.add(this.figure.object, this.spark);
    this.last = { ...position }; this.reset(position); this.object.visible = false;
  }

  reset(position: Vec2): void {
    this.object.position.set(position.x, 0, position.z); this.last = { ...position }; this.trail = []; this.seen = { ...position }; this.following = false;
    this.rest = 0; this.flank = null; this.pace = 0;
  }

  // While held the village moves Demi directly, so the follow trail stays out of the way.
  hold(gesture: DemiGesture | null): void {
    this.held = true; this.gesture = gesture; this.following = false;
    if (gesture === "pet") this.sparkAge = 0;
  }

  release(position: Vec2): void {
    this.held = false; this.gesture = null; this.trail = []; this.last = { ...position }; this.following = false; this.rest = 0; this.flank = null; this.pace = 0;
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

  private flankSpots(player: Vec2, speaker?: Vec2): Vec2[] {
    // Leave the space between the two speakers open when the camera cuts to dialogue.
    const at = speaker ?? this.object.position;
    const side = screenSide(at.x - player.x, at.z - player.z) * (speaker ? -1 : 1) < 0 ? -1 : 1;
    const opposite = side === 1 ? -1 : 1;
    const near = flankSpot(player, side), other = flankSpot(player, opposite);
    // At a stall or a wall, test the back and front corners before leaving Demi in the player's footsteps.
    return speaker ? [near, flankSpot(player, side, -.06), other, flankSpot(player, side, .24), flankSpot(player, opposite, -.2)] : [near, other];
  }

  restBeside(player: Vec2, yaw: number, clear: (a: Vec2, b: Vec2) => boolean, speaker?: Vec2): void {
    const spot = this.flankSpots(player, speaker).find(p => clear(player, p));
    if (!spot) return;
    this.reset(spot);
    if (speaker) this.face(player);
    else this.object.rotation.y = yaw;
  }

  holdForChoice(): void {
    this.figure.holdForChoice();
    if (this.mode === "sit") this.figure.setSeat(1);
  }

  setMode(mode: DemiMode, position: Vec2): void {
    if (mode === this.mode) return;
    this.mode = mode; this.object.visible = mode !== "hidden";
    this.trail = []; this.last = { ...position }; this.following = false; this.rest = 0; this.flank = null; this.pace = 0;
  }

  /** `clear` says whether Demi can walk straight between two points; without it any flank spot is taken. */
  update(position: Vec2, dt: number, clear?: (a: Vec2, b: Vec2) => boolean): void {
    this.time += dt;
    this.updateSpark(dt);
    this.step(position, dt, clear);
    // Walks whenever it moved since the last frame, whoever moved it (following here, or the village leading it).
    const at = this.object.position, distance = Math.hypot(at.x - this.seen.x, at.z - this.seen.z);
    this.seen = { x: at.x, z: at.z };
    const walking = distance > 1e-4 && dt > 0 && !this.gesture;
    if (walking) this.figure.advanceStride(distance);
    this.figure.play(walking ? "walk" : this.mode === "sit" ? "sit" : "idle");
    if (this.mode !== "hidden") this.figure.update(dt);
  }

  private step(position: Vec2, dt: number, clear?: (a: Vec2, b: Vec2) => boolean): void {
    if (this.gesture) { this.perform(this.gesture, dt); return; }
    this.settle(dt);
    if (this.mode !== "follow" || this.held) { this.following = false; this.rest = 0; this.flank = null; this.pace = 0; return; }
    const distance = Math.hypot(position.x - this.last.x, position.z - this.last.z);
    if (distance > 2) { this.reset(position); return; }
    const walking = distance > .025;
    if (walking) {
      // The first stride from a flank can cut across a corner even though the player's own path is clear.
      if (!this.trail.length && clear && !clear(this.object.position, position)) this.trail.push(this.last);
      this.trail.push({ ...position }); this.last = { ...position }; this.rest = 0; this.flank = null;
    }
    if (this.chase(position, dt)) { this.rest = 0; return; }
    if (walking) return;
    this.rest += dt;
    if (this.rest >= REST_BEFORE_FLANK) this.stepAside(position, dt, clear);
  }

  /** Follows the recorded trail with hysteresis (starts beyond 0.50, stops within 0.36), easing in and out; true while moving. */
  private chase(position: Vec2, dt: number): boolean {
    const dist = Math.hypot(position.x - this.object.position.x, position.z - this.object.position.z);
    let want = this.following;
    if (this.trail.length < 2) want = false;
    else if (this.following) { if (dist <= .36) want = false; }
    else if (dist >= .50) want = true;
    this.following = want;
    this.pace = paceToward(this.pace, want ? 1 : 0, dt);
    // Letting go does not stop Demi on the spot: it carries on along the trail while the pace runs out.
    if (this.pace <= 0 || this.trail.length < 2) { this.pace = want ? this.pace : 0; return want; }
    let remaining = dt * 1.4 * this.pace;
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
    return true;
  }

  /**
   * Walks to the flank spot on the side of the screen Demi is already on, or the other side when that one is
   * blocked, then turns to the player. With neither side clear it stays where it is.
   */
  private stepAside(player: Vec2, dt: number, clear?: (a: Vec2, b: Vec2) => boolean): void {
    const at = this.object.position;
    if (!this.flank) {
      const here = { x: at.x, z: at.z };
      this.flank = this.flankSpots(player).find(spot => !clear || (clear(here, spot) && clear(spot, player))) ?? here;
      // The old trail leads back to where Demi caught up; a new walk starts from the player's next steps.
      this.trail = [];
    }
    const dx = this.flank.x - at.x, dz = this.flank.z - at.z, length = Math.hypot(dx, dz);
    if (length < .01) { at.x = this.flank.x; at.z = this.flank.z; this.pace = 0; this.face(player); return; }
    this.pace = Math.min(paceToward(this.pace, 1, dt), arrivalPace(length));
    const step = Math.min(length, dt * FLANK_SPEED * this.pace);
    at.x += dx / length * step; at.z += dz / length * step;
    this.object.rotation.y = Math.atan2(dx, dz);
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
