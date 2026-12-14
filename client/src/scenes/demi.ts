import * as THREE from "three";
import { loadSpriteTexture, screenSide, SpriteFigure } from "./sprite-figure";
import type { DemiGesture } from "../core/world/demi-play";
import type { Vec2 } from "../core/world/types";
import { arrivalPace, paceToward } from "./motion";
import { conversationYaw } from "./feedback";

export type DemiMode = "hidden" | "follow" | "lead" | "sit" | "gate" | "ending";

const SPARK_LIFE = 1.1;
// Once caught up and rested, Demi steps to the player's screen side and a little behind, so the white card
// never stands between the camera (+x+z diagonal) and the player's chest.
const FLANK_SIDE = .42, FLANK_BACK = .14, REST_BEFORE_FLANK = .35, FLANK_SPEED = .9;

/** Where Demi rests beside a standing player: `side` 1 is screen-right (+x, -z), -1 screen-left. */
export function flankSpot(player: Vec2, side: 1 | -1): Vec2 {
  const across = side * FLANK_SIDE * Math.SQRT1_2, back = FLANK_BACK * Math.SQRT1_2;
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

// A quiet rising ring at the name reveal, independent of the petting gesture.
function nameRing() {
  const mesh = new THREE.Mesh(new THREE.RingGeometry(.294, .31, 48),
    new THREE.MeshBasicMaterial({ color: "#ffefaa", transparent: true, opacity: .8, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  mesh.rotation.x = -Math.PI / 2; mesh.visible = false;
  return mesh;
}
export class Demi {
  readonly object = new THREE.Group();
  /** Resolves once the painting is loaded (immediately where there is no browser, as in unit tests). */
  readonly ready: Promise<void>;
  private mode: DemiMode = "hidden";
  private trail: Vec2[] = [];
  private last: Vec2;
  readonly figure = new SpriteFigure("demi");
  private time = 0;
  private held = false;
  private gesture: DemiGesture | null = null;
  private spark = buildPetSpark();
  private halo = nameRing();
  private rising = 0;
  get named(): boolean { return this.halo.visible; }
  revealName(visible: boolean): void {
    this.halo.visible = visible; this.rising = 0;
  }
  private sparkAge = SPARK_LIFE;
  private greeting = 0;

  greet(): void {
    this.sparkAge = 0;
    this.greeting = .58;
  }
  private seen: Vec2 = { x: 0, z: 0 };
  private following = false;
  /** Seconds the player has stood still with Demi caught up. */
  private rest = 0;
  private waiting = 0;
  private flank: Vec2 | null = null;
  /** How fast Demi is walking, 0 standing .. 1 full speed; it climbs and brakes instead of jumping. */
  private pace = 0;

  constructor(position: Vec2) {
    this.object.add(this.figure.object, this.spark, this.halo);
    this.last = { ...position }; this.reset(position); this.object.visible = false;
    this.ready = typeof document === "undefined" ? Promise.resolve()
      : loadSpriteTexture("demi").then(texture => { this.figure.texture = texture; });
  }

  reset(position: Vec2): void {
    this.object.position.set(position.x, 0, position.z); this.last = { ...position }; this.trail = []; this.seen = { ...position }; this.following = false;
    this.rest = 0; this.waiting = 0; this.flank = null; this.pace = 0;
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
    this.greeting = 0;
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
    this.trail = []; this.last = { ...position }; this.following = false; this.rest = 0; this.flank = null; this.pace = 0;
  }

  /** `clear` says whether Demi can walk straight between two points; without it any flank spot is taken. */
  update(position: Vec2, dt: number, clear?: (a: Vec2, b: Vec2) => boolean, speaking = false): void {
    this.time += dt;
    this.updateSpark(dt);
    if (this.named) {
      this.rising += dt;
      const still = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      const amount = still ? 1 : THREE.MathUtils.smoothstep(this.rising, 0, 1.14);
      this.halo.position.y = .05 + amount * .42;
      this.halo.scale.setScalar(1.08 - amount * .42);
      this.halo.material.opacity = .82 + (still ? 0 : .14 * Math.cos(3 * this.rising));
    }
    this.step(position, dt, clear);
    // A brief response to a story touch never takes ownership of the lead path.
    if (this.greeting > 0) {
      this.greeting = Math.max(0, this.greeting - dt);
      const beat = Math.PI * (1 - this.greeting / .58);
      this.figure.hop = .067 * Math.sin(beat);
      this.figure.tilt = .098 * Math.sin(beat * 2);
    }
    // Walks whenever it moved since the last frame, whoever moved it (following here, or the village leading it).
    const at = this.object.position, distance = Math.hypot(at.x - this.seen.x, at.z - this.seen.z);
    this.seen = { x: at.x, z: at.z };
    const walking = distance > 1e-4 && dt > 0 && !this.gesture;
    if (walking) this.figure.move(distance);
    // Wait through brief pauses between steps. Sit sooner at a story stop, and
    // stand on the very first moving frame, including the scripted lead.
    const stopping = this.mode === "sit" || this.mode === "gate";
    this.waiting = walking || this.held || this.mode === "hidden" || this.mode === "lead" ? 0 : this.waiting + dt;
    this.figure.seated = this.waiting > (stopping ? .28 : 1.7);
    this.figure.play(walking ? "walk" : speaking ? "talk" : "idle");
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
      const previous = this.trail.at(-1) ?? this.object.position;
      const dx = position.x - this.last.x, dz = position.z - this.last.z;
      const lateral = Math.abs(dx - dz) * Math.SQRT1_2 / distance;
      // On a walk into or out of the frame Demi would disappear behind the cloak.
      // Record a parallel trail only where every point can reconnect to the player's.
      const offset = ((previous.x - this.last.x) - (previous.z - this.last.z)) * Math.SQRT1_2;
      const desire = (offset > .01 ? 1 : -1) * .39 * (1 - THREE.MathUtils.smoothstep(lateral, .12, .64));
      const across = THREE.MathUtils.clamp(offset + THREE.MathUtils.clamp(desire - offset, -distance, distance), -.42, .42);
      const beside = { x: position.x + across * Math.SQRT1_2, z: position.z - across * Math.SQRT1_2 };
      if (clear && Math.abs(across) > .01 && clear(position, beside) && clear(previous, beside)) this.trail.push(beside);
      else {
        // In a tight corner return via the last tested, clear segment; never cut the corner.
        if (clear && Math.abs(offset) > .01 && !clear(previous, position) && clear(previous, this.last)) this.trail.push(this.last);
        this.trail.push({ x: position.x, z: position.z });
      }
      this.last = { x: position.x, z: position.z }; this.rest = 0; this.flank = null;
    }
    // Once the trail is cleared for a side step, chase would reset its pace every frame.
    if (!this.flank && this.chase(position, dt)) { this.rest = 0; return; }
    if (walking) return;
    this.rest += dt;
    if (this.rest > REST_BEFORE_FLANK) this.stepAside(position, Math.min(dt, this.rest - REST_BEFORE_FLANK), clear);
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
    // Pay back the short extra distance around bends without snapping to the player.
    let remaining = dt * 1.4 * this.pace * (1 + .32 * THREE.MathUtils.smoothstep(dist, .74, 1.4));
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
      const side: 1 | -1 = screenSide(at.x - player.x, at.z - player.z) < 0 ? -1 : 1;
      const here = { x: at.x, z: at.z };
      this.flank = [flankSpot(player, side), flankSpot(player, side === 1 ? -1 : 1)].find(spot => !clear || clear(here, spot)) ?? here;
      // The old trail leads back to where Demi caught up; a new walk starts from the player's next steps.
      this.trail = [];
    }
    const dx = this.flank.x - at.x, dz = this.flank.z - at.z, length = Math.hypot(dx, dz);
    if (length < 1e-6) {
      at.x = this.flank.x; at.z = this.flank.z; this.pace = 0;
      // Keep both eyes visible when looking up at the child from either side.
      this.object.rotation.y = conversationYaw(player.x - at.x, player.z - at.z, true);
      return;
    }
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
