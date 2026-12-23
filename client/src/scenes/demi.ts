import * as THREE from "three";
import { screenSide } from "./sprite-figure";
import { TurnFigure } from "./turn-figure";
import type { DemiGesture } from "../core/world/demi-play";
import type { Vec2 } from "../core/world/types";
import { arrivalPace, paceToward } from "./motion";

type Clear = (a: Vec2, b: Vec2, wide?: boolean) => boolean;

export type DemiMode = "hidden" | "follow" | "lead" | "sit" | "gate" | "ending";

const SPARK_LIFE = 1.1;
// Once caught up and rested, Demi steps to the player's screen side and a little behind, so the white coat
// never stands between the camera (+x+z diagonal) and the player's chest.
const FLANK_SIDE = .42, FLANK_BACK = .14, REST_BEFORE_FLANK = .35, FLANK_SPEED = .9;

/** Where Demi rests beside a standing player: `side` 1 is screen-right (+x, -z), -1 screen-left. */
export function flankSpot(player: Vec2, side: 1 | -1, depth = FLANK_BACK, width = FLANK_SIDE): Vec2 {
  const across = side * width * Math.SQRT1_2, back = depth * Math.SQRT1_2;
  return { x: player.x + across - back, z: player.z - across - back };
}
// Faces the fixed village camera, which sits on the +x+z diagonal.
const CAMERA_YAW = Math.PI / 4;

// One camera-facing ring follows the seated dog, with the coat in front of its light.
export function nameHalo(): THREE.Mesh {
  const ring = new THREE.Mesh(new THREE.PlaneGeometry(.74, .74), new THREE.ShaderMaterial({
    depthWrite: false, transparent: true, toneMapped: false,
    vertexShader: `
      varying vec2 point;
      void main() {
        point = position.xy;
        vec4 centre = modelViewMatrix * vec4(0., 0., 0., 1.);
        centre.xy += point;
        // Tip the bottom of the halo towards the camera, clear of the ground at 35 degrees.
        centre.z -= .35 * point.y;
        gl_Position = projectionMatrix * centre;
      }`,
    fragmentShader: `
      varying vec2 point;
      void main() {
        float d = abs(length(point) - .291);
        float arc = 1. - smoothstep(.001, .013, d);
        float mist = 1. - smoothstep(.0, .081, d);
        float pool = 1. - smoothstep(.0, 1., length((point + vec2(0., .216)) / vec2(.36, .154)));
        vec2 q = abs(point - vec2(-.235, .172));
        float star = 1. - smoothstep(.045, .071, q.x + q.y + 78. * q.x * q.y);
        vec3 gold = mix(vec3(1., .526, .145), vec3(1., .967, .739), max(arc, star));
        gl_FragColor = vec4(gold, min(1., .34 * mist + .48 * arc + star + .38 * pool));
        #include <colorspace_fragment>
      }`,
  }));
  ring.position.y = .281;
  return ring;
}

// Use the localized name already shown on the second card, including on a resumed playthrough.
export function nameInLight(ring: THREE.Mesh, name?: string): void {
  const sign = ring.children[0] as THREE.Sprite | undefined;
  if (sign) {
    sign.visible = !!name;
    if (!name || sign.name === name) return;
    sign.material.map?.dispose();
    sign.material.dispose();
    sign.removeFromParent();
  }
  if (!name) return;
  const canvas = document.createElement("canvas");
  canvas.width = 320; canvas.height = 96;
  const ctx = canvas.getContext("2d")!;
  ctx.font = "bold 68px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.lineWidth = 11; ctx.lineJoin = "round"; ctx.strokeStyle = "#42234a";
  ctx.strokeText(name, 160, 51); ctx.fillStyle = "#fff3be"; ctx.fillText(name, 160, 51);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const word = new THREE.Sprite(new THREE.SpriteMaterial({ map, toneMapped: false, depthWrite: false }));
  word.name = name;
  word.scale.set(.364, .109, 1);
  word.position.y = .213;
  ring.add(word);
}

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
  playerCarrying = false;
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

  reset(position: Vec2, clear?: Clear): void {
    // On rejoin start the trail at the player, but put the puppy on a clear flank before the first frame.
    const at = clear ? this.flankSpots(position).find(p => clear(position, p)) ?? position : position;
    this.object.position.set(at.x, 0, at.z); this.last = { ...position }; this.trail = []; this.seen = { ...at }; this.following = false;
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
    if (!speaker) {
      const wide = this.playerCarrying ? [flankSpot(player, side, FLANK_BACK, .76), flankSpot(player, opposite, FLANK_BACK, .76)] : [];
      return [...wide, near, other, flankSpot(player, side, -.2), flankSpot(player, opposite, -.2),
        flankSpot(player, side, .43), flankSpot(player, opposite, .43)];
    }
    return [near, flankSpot(player, side, -.06), flankSpot(player, side, .24), flankSpot(player, side, -.2, .48),
      flankSpot(player, side, -.35), flankSpot(player, side, .43), flankSpot(player, opposite, -.2), other];
  }

  restBeside(player: Vec2, yaw: number, clear: Clear, speaker?: Vec2): void {
    const spot = this.flankSpots(player, speaker).find(p => clear(player, p));
    if (!spot) return;
    this.reset(spot);
    if (speaker) this.face(player);
    else this.object.rotation.y = yaw;
  }

  setLit(on: boolean): void { this.figure.rimLight = on ? 1 : 0; }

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
  update(position: Vec2, dt: number, clear?: Clear): void {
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

  private step(position: Vec2, dt: number, clear?: Clear): void {
    if (this.gesture) { this.perform(this.gesture, dt); return; }
    this.settle(dt);
    if (this.mode !== "follow" || this.held) { this.following = false; this.rest = 0; this.flank = null; this.pace = 0; return; }
    const distance = Math.hypot(position.x - this.last.x, position.z - this.last.z);
    if (distance > 2) { this.reset(position, clear); return; }
    if (distance > 1e-5 && clear && this.walkBeside(position, dt, clear)) {
      this.last = { ...position }; this.rest = 0; this.flank = null;
      this.pace = 0; this.following = false;
      return;
    }
    const walking = distance > .025;
    if (walking) {
      // The first stride from a flank can cut across a corner even though the player's own path is clear.
      if (!this.trail.length && clear && !clear(this.object.position, position)) this.trail.push(this.last);
      this.trail.push({ ...position }); this.last = { ...position }; this.rest = 0; this.flank = null;
    }
    // Turn onto the open flank before a return trail leads the puppy into the player's back.
    if (clear && !distance && this.trail.length && clear(this.object.position, position)
      && Math.hypot(position.x - this.object.position.x, position.z - this.object.position.z) < (this.playerCarrying ? .8 : .6)) {
      this.rest = REST_BEFORE_FLANK;
      this.stepAside(position, dt, clear);
      return;
    }
    if (!this.flank && this.chase(position, dt)) { this.rest = 0; return; }
    if (walking) return;
    this.rest += dt;
    if (this.rest >= REST_BEFORE_FLANK) this.stepAside(position, dt, clear);
  }

  // In open space follow the screen flank with a small lag. At corners look one dog length ahead.
  private walkBeside(player: Vec2, dt: number, clear: Clear, target?: Vec2): boolean {
    const at = this.object.position;
    const range = Math.hypot(at.x - player.x, at.z - player.z);
    const width = this.playerCarrying ? .76 : FLANK_SIDE;
    if (!target && range > width + .38) return false;
    const side = screenSide(at.x - player.x, at.z - player.z) < 0 ? -1 : 1;
    const spot = target ?? flankSpot(player, side, FLANK_BACK, width);
    const dx = spot.x - at.x, dz = spot.z - at.z, distance = Math.hypot(dx, dz);
    const stride = target ? Math.min(distance, dt * FLANK_SPEED * this.pace)
      : Math.min(distance * (1 - Math.exp(-16 * dt)), dt * (this.playerCarrying ? 1.8 : 1.4));
    const margin = target ? .31 : width * .85;
    // A basket needs clearance across the screen even when Demi trails behind.
    const space = (p: Vec2) => this.playerCarrying && !target
      ? Math.abs((p.x - player.x) - (p.z - player.z)) * Math.SQRT1_2
      : Math.hypot(p.x - player.x, p.z - player.z);
    const bearing = Math.atan2(dz, dx);
    let best: Vec2 | null = null, score = Infinity;
    for (const turn of [0, 1, -1, 2, -2, 3, -3, 4]) {
      const angle = bearing + side * turn * Math.PI / 4;
      const x = Math.cos(angle), z = Math.sin(angle);
      const next = { x: at.x + x * stride, z: at.z + z * stride };
      if (!clear(at, next) || ((!this.playerCarrying || target) && !clear(next, player))) continue;
      const gap = space(next);
      const remaining = Math.hypot(next.x - spot.x, next.z - spot.z);
      // While settling, avoid oscillating between the player and an obstructed seat.
      if (target && ((remaining > distance + stride * .1 && range > .31) || (gap < .31 && gap < range))) continue;
      const wall = !target && !clear(at, { x: at.x + x * .24, z: at.z + z * .24 }, this.playerCarrying);
      const turning = 1 - Math.sin(angle + this.object.rotation.y);
      const penalty = 6 * Math.max(0, margin - gap)
        + (target ? 0 : stride * (.65 * turning + (wall ? 1.3 : 0) + (this.playerCarrying && !clear(next, next, true) ? 3 : 0)));
      if (remaining + penalty >= score) continue;
      best = next; score = remaining + penalty;
      if (!turn && penalty <= .002) break;
    }
    if (!best) return false;
    if (!target) {
      // Wait in place if a blocked flank would pull Demi back and forth across the path.
      if (score > distance + stride * .45 && space(at) > margin && range < width + .30 && clear(at, player)) best = at;
      // On opposite sides of a post, keep the clear steps back to the last shared route.
      if (clear(best, player)) this.trail.length = 0;
      else {
        if (this.trail.length >= 80) return false;
        if (!this.trail.length) this.trail.push(this.last);
        if (!clear(best, this.trail[0]!)) this.trail.unshift({ x: at.x, z: at.z });
        this.trail.push({ ...player });
      }
    }
    this.walkTo(best);
    return true;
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
    // Brake on the last stretch so a long frame cannot carry the muzzle through the cape.
    const room = Math.max(0, dist - .35);
    let remaining = Math.min(room, dt * 1.4 * Math.min(this.pace, arrivalPace(room)));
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
  private stepAside(player: Vec2, dt: number, clear?: Clear): void {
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
    if (!this.walkBeside(player, dt, clear ?? (() => true), this.flank)) this.flank = { x: at.x, z: at.z };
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
