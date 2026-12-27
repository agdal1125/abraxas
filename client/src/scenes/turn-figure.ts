import * as THREE from "three";
import { createActorMaterial, getActorModel, legVertices, type ActorModel } from "./actor-models";
import { angleBetween, turnToward } from "./motion";
import { sculptActor } from "./turn-figures";
import { turnMaterial, type Sculpt } from "./turn-rig";
import type { FigureState } from "./sprite-figure";

// The visibility baker and game construct the same indexed vertices in the same order.
const maps = import.meta.glob<string>("./visibility/*.bin", { eager: true, query: "?url&inline", import: "default" });
function accessMap(key: string, count: number): Uint8Array {
  const uri = maps[`./visibility/${key}.bin`];
  const bytes = uri && atob(uri.slice(uri.indexOf(",") + 1));
  if (bytes && bytes.length === count) return Uint8Array.from(bytes, char => char.charCodeAt(0));
  if (import.meta.env.DEV && !import.meta.env.TEST) {
    // Let artists preview new topology until its contact shadows have been rebaked.
    console.warn("Run node client/scripts/bake-figure-visibility.mjs " + key.replace("-sit", ""));
    return new Uint8Array(count).fill(255);
  }
  throw new Error("Missing or stale actor visibility: " + key);
}

const reduced = (): boolean => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

// One audible beat per full stride. Keep both paws within the short legs' reach.
export const PLAYER_STRIDE = .32;

// Off-screen meshes can skip several uploads. Keep each pending limb once, including a full pose reset.
function markLimb(attribute: THREE.BufferAttribute, start: number, end: number): void {
  const first = start * 3, count = (end - start) * 3;
  for (const range of attribute.updateRanges) {
    if (range.start <= first && range.start + range.count >= first + count) return;
  }
  attribute.addUpdateRange(first, count);
}

const SOLE = new THREE.Vector3();

// A rigid mesh breathes from the soles. Only the two floating spirits rise off the ground at rest.
const breath = (t: number) => .002 * Math.sin(t * 1.6);
const hover = (t: number) => .006 * (1 + Math.sin(t * 1.45));

// Distances in the fitted mesh. The sole stays rigid below the cuff, and the coat stays put above the hip.
const LEGS: Record<string, { cuff: number; hip: number; step: number; lift: number }> = {
  "char-a": { cuff: .045, hip: .217, step: .193, lift: .04 },
  "char-b": { cuff: .023, hip: .086, step: .105, lift: .018 },
  "char-c": { cuff: .027, hip: .147, step: .14, lift: .028 },
  "char-d": { cuff: .034, hip: .125, step: .133, lift: .023 },
  demi: { cuff: .015, hip: .078, step: .123, lift: .02 },
  "resident-villager-a": { cuff: .013, hip: .052, step: .089, lift: .012 },
};

export class TurnFigure {
  readonly object = new THREE.Group();
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  /** Keep the shared textured body untouched. Only walkers need their own moving geometry. */
  private readonly model?: ActorModel;
  private steps?: { geometry: THREE.BufferGeometry; legs: number[] };
  private readonly limbs: Sculpt["limbs"] = [];
  private readonly rest!: Float32Array;
  private readonly normals!: Float32Array;
  private facing?: number;
  private state: FigureState | "sit" = "idle";
  private readonly seated?: THREE.BufferGeometry;
  private sittingDown?: THREE.BufferGeometry;
  private readonly seatAccess?: { up: Uint8Array; down: Uint8Array };
  private seat = 0;
  private readonly stepLength: number;
  private readonly hasTail: boolean = false;
  private readonly toolStart: number = Infinity;
  private stride = 0;
  private time = Math.random() * 10;
  private blink = 0;
  rimLight = 0;
  seedPose: "rest" | "peek" | "show" | "tuck" | "hidden" = "rest";
  private bow = 0;
  private attention = 0;
  private tiltNow = 0;
  private wasWalking = false;
  private carrying = false;
  private previousWag = 0;
  private previousLean = 0;
  private cloth = 0;
  /** 0 standing .. 1 walking, so a textured body settles after its last step. */
  private gait = 0;
  private propRest?: THREE.Vector3;
  tilt = 0;
  hop = 0;

  constructor(readonly key: string) {
    // The camera sees the top of the volumes too. Fit the silhouette to the original footprint.
    this.object.scale.setScalar(key === "demi" ? .84 : .93);
    this.model = key === "player" ? undefined : getActorModel(key);
    if (this.model) {
      const { geometry, map, grounded, height, socket } = this.model;
      this.stepLength = LEGS[key]?.step ?? height * .55;
      this.mesh = new THREE.Mesh(geometry, createActorMaterial(map, grounded, socket));
      this.mesh.name = `model-${key}`;
      this.mesh.castShadow = true;
      this.object.add(this.mesh);
      return;
    }
    const sculpt = sculptActor(key), geometry = sculpt.finish();
    if (key === "demi") this.seated = sculptActor(key, true).finish();
    this.limbs = sculpt.limbs;
    this.toolStart = sculpt.toolStart;
    this.hasTail = this.limbs.some(limb => limb.motion === "wag");
    // Short walkers take more steps over the same path. Four paws also need clearance between pairs.
    const leg = this.limbs.find(limb => limb.motion === "stride" && limb.swing === 1);
    this.stepLength = key === "demi" ? .096 : key === "char-a" ? .171 :
      key === "player" ? PLAYER_STRIDE / 2 : Math.min(.2, leg?.joint[1] ?? .2);
    const positions = geometry.getAttribute("position") as THREE.BufferAttribute;
    const normals = geometry.getAttribute("normal") as THREE.BufferAttribute;
    const access = accessMap(key, positions.count);
    geometry.setAttribute("access", new THREE.Uint8BufferAttribute(access, 1, true));
    if (this.seated) this.seatAccess = { up: access, down: accessMap("demi-sit", positions.count) };
    positions.setUsage(THREE.DynamicDrawUsage);
    normals.setUsage(THREE.DynamicDrawUsage);
    this.rest = new Float32Array(positions.array);
    // Keep the painted motifs in bind space when a tail or limb moves.
    geometry.setAttribute("restPoint", new THREE.BufferAttribute(this.rest, 3));
    this.normals = new Float32Array(normals.array);
    this.mesh = new THREE.Mesh(geometry, turnMaterial);
    this.mesh.name = `sculpt-${key}`;
    this.mesh.castShadow = true;
    this.mesh.onBeforeRender = () => {
      const blink = turnMaterial.uniforms.uBlink!, light = turnMaterial.uniforms.uStoryLight!;
      if (blink.value === this.blink && light.value === this.rimLight) return;
      blink.value = this.blink;
      light.value = this.rimLight;
      turnMaterial.uniformsNeedUpdate = true;
    };
    this.object.add(this.mesh);
  }

  // The hand, its normals and the grip use the same shoulder pivot on both sides of the cut.
  present(prop: THREE.Mesh, raised: boolean): void {
    if (this.model) { this.hold(prop, raised); return; }
    const arm = this.limbs.find(limb => limb.motion === "offer");
    if (!arm || raised === (prop.parent === this.mesh)) return;
    const pivot = new THREE.Vector3(...arm.joint);
    const rotation = new THREE.Matrix4().makeRotationY(-.4).multiply(new THREE.Matrix4().makeRotationX(-arm.swing));
    this.poseArm(arm, raised ? rotation : undefined);
    prop.position.sub(pivot).applyMatrix4(raised ? rotation : rotation.invert()).add(pivot);
    this.mesh.geometry.setDrawRange(0, raised ? this.toolStart : Infinity);
    if (raised) this.mesh.add(prop);
    else prop.removeFromParent();
  }

  // The bell carries its own fingers, so the lifted hand only has to meet them.
  private hold(prop: THREE.Mesh, raised: boolean): void {
    const { socket, geometry, posed } = this.model!;
    if (!socket || raised === (prop.parent === this.mesh)) return;
    this.mesh.geometry = raised && posed ? posed : geometry;
    if (raised) {
      this.propRest = prop.position.clone();
      prop.position.copy(socket);
      this.mesh.add(prop);
    } else {
      prop.removeFromParent();
      if (this.propRest) prop.position.copy(this.propRest);
    }
  }

  // Lift both sleeves to the same grip on pickup and keep them still through the walking cycle.
  carry(on: boolean): void {
    if (on === this.carrying) return;
    this.carrying = on;
    for (const arm of this.limbs) if (arm.motion === "arm") {
      const reach = new THREE.Matrix4().makeRotationY(-.33 * Math.sign(arm.joint[0]))
        .multiply(new THREE.Matrix4().makeRotationX(-1)).scale(new THREE.Vector3(1.06, 1.77, 1.54));
      this.poseArm(arm, on ? reach : undefined);
    }
  }

  private poseArm(arm: Sculpt["limbs"][number], transform?: THREE.Matrix4): void {
    const pivot = new THREE.Vector3(...arm.joint), point = new THREE.Vector3(), bind = new THREE.Vector3();
    const light = transform && new THREE.Matrix3().getNormalMatrix(transform);
    const position = this.mesh.geometry.getAttribute("position") as THREE.BufferAttribute;
    const normal = this.mesh.geometry.getAttribute("normal") as THREE.BufferAttribute;
    for (let i = arm.start; i < arm.end; i++) {
      point.fromArray(this.rest, i * 3);
      // Keep the shoulder tucked under the gold hem while the forearm reaches around the cargo.
      const tuck = transform && arm.motion === "arm" ? THREE.MathUtils.smoothstep(point.y, .156, .28) : 0;
      if (transform) {
        bind.copy(point);
        point.sub(pivot).applyMatrix4(transform).add(pivot).lerp(bind, tuck);
        const bend = 4 * tuck * (1 - tuck);
        point.x += Math.sign(pivot.x) * .018 * bend;
        point.y -= .023 * bend;
      }
      position.setXYZ(i, point.x, point.y, point.z);
      point.fromArray(this.normals, i * 3);
      if (light) point.applyNormalMatrix(light).lerp(bind.fromArray(this.normals, i * 3), tuck).normalize();
      normal.setXYZ(i, point.x, point.y, point.z);
    }
    for (const buffer of [position, normal]) {
      markLimb(buffer, arm.start, arm.end);
      buffer.needsUpdate = true;
    }
  }

  play(state: FigureState | "sit"): void { this.state = state; }
  advanceStride(distance: number): void {
    this.stride = (this.stride + Math.PI * distance / this.stepLength) % (Math.PI * 2);
  }
  attend(side: number): void { this.attention = THREE.MathUtils.clamp(side, -1, 1); }

  // A workbench line can set the speaker and open the choices before the next animation frame.
  holdForChoice(): void {
    this.facing = undefined;
    this.syncStoryLight();
    this.update(0, true);
  }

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
    if (!quiet) {
      // Lean once toward the other speaker, never beat time with the dialogue.
      const lean = this.attention * (this.key === "player" ? -.036 : -.014);
      this.tiltNow = still ? 0 : this.tiltNow + (lean - this.tiltNow) * Math.min(1, dt * 6);
    }
    if (this.model) {
      if (!quiet) this.moveBody(this.model, dt, still);
      return;
    }
    if (this.key === "char-b") this.peekAtSeed(quiet ? 0 : dt, still && !quiet);
    if (quiet) { this.blink = 0; return; }
    const walking = !still && this.state === "walk";
    if (!still) this.time += dt;
    const t = this.time, speaking = this.state === "talk";
    // A quick close and slower reopening. Keep eyes open throughout measured choices.
    const blinkTime = t % 5.37 - 3.2;
    this.blink = still ? 0 : 1 - THREE.MathUtils.smoothstep(Math.abs(blinkTime), 0, blinkTime < 0 ? .072 : .128);
    const stretch = walking ? -.017 * Math.cos(2 * this.stride) : breath(t);
    const lift = this.key === "resident-postman" || this.key === "resident-villager-b" ? hover(t) : 0;
    const sway = walking ? .026 * Math.sin(this.stride) : 0;
    this.mesh.position.y = still ? 0 : this.hop + lift;
    this.mesh.scale.y = still ? 1 : 1 + stretch;
    this.mesh.rotation.z = still ? 0 : this.tilt + this.tiltNow + sway;
    if (this.seated && (this.state === "sit" || this.seat > 0)) {
      const target = this.state === "sit" ? 1 : 0;
      this.setSeat(still || walking ? target : this.seat + THREE.MathUtils.clamp(target - this.seat, -5 * dt, 5 * dt));
      if (this.seat > 0) return;
    }
    const wag = still || !this.hasTail ? 0 : this.key === "demi" ? .49 * Math.sin(t * 14) : .115 * Math.sin(t * 2.3);
    const drift = walking && this.key === "player" ? .13 + .048 * Math.sin(2 * this.stride - .86) : 0;
    const cloth = still || (!walking && this.cloth < .001) ? 0 : THREE.MathUtils.lerp(this.cloth, drift, Math.min(1, 12 * dt));
    this.pose(walking, wag, still ? 0 : this.secondaryMotion(t, walking, speaking), cloth);
  }

  private syncStoryLight(): void {
    if (!this.model) return;
    if (this.key === "char-b") {
      const hidden = this.seedPose === "hidden" || this.seedPose === "tuck";
      this.rimLight = hidden ? -1 : this.seedPose === "rest" ? 0 : 1;
      if (hidden && this.model.posed) this.mesh.geometry = this.model.posed;
      else if (this.mesh.geometry === this.model.posed) this.mesh.geometry = this.model.geometry;
    }
    this.mesh.material.uniforms.uStoryLight!.value = this.rimLight;
  }

  private moveBody(model: ActorModel, dt: number, still: boolean): void {
    const ease = (rate: number) => still ? 1 : Math.min(1, dt * rate);
    const seated = this.state === "sit" ? 1 : 0;
    this.seat = still ? seated : this.seat + THREE.MathUtils.clamp(seated - this.seat, -5 * dt, 3.5 * dt);
    this.syncStoryLight();
    if (still) { this.gait = this.bow = 0; this.poseBody(model, 0, 0, 0, 0); return; }
    this.time += dt;
    this.gait += ((this.state === "walk" ? 1 : 0) - this.gait) * ease(12);
    if (this.key === "char-b") {
      this.bow += ((this.seedPose === "peek" ? .13 : this.seedPose === "tuck" ? .1 : 0) - this.bow) * ease(5);
    }

    // Squaring the step brings vertical speed to zero at contact, even at a slow walk.
    const step = Math.sin(this.stride), lift = model.grounded ? .007 * step * step * this.gait : hover(this.time);
    this.poseBody(model,
      this.hop + lift,
      THREE.MathUtils.lerp(breath(this.time), -.007 * Math.cos(2 * this.stride), this.gait),
      this.bow + .016 * this.gait,
      this.tilt + this.tiltNow + .009 * step * this.gait);
  }

  // Squash about the floor and keep the volume. After a tip, the lowest sole returns to its resting height.
  private poseBody(model: ActorModel, lift: number, stretch: number, pitch: number, roll: number): void {
    const { mesh } = this;
    if (mesh.geometry === this.steps?.geometry || this.key === "demi") mesh.geometry = model.geometry;
    const tall = 1 + stretch, wide = 1 / Math.sqrt(tall);
    mesh.scale.set(wide, tall, wide);
    mesh.rotation.set(pitch, 0, roll);
    mesh.position.y = lift;
    if ((pitch || roll) && model.grounded) {
      let low = Infinity;
      for (const sole of model.soles) low = Math.min(low, SOLE.copy(sole).multiply(mesh.scale).applyEuler(mesh.rotation).y);
      mesh.position.y -= low;
    }
    const legs = LEGS[this.key];
    if (legs && this.gait > .002 && mesh.geometry === model.geometry) this.poseFeet(model.geometry, legs);
    if (this.key === "demi" && this.seat && model.posed) {
      if (this.seat === 1) { mesh.geometry = model.posed; return; }
      // Blend the last step directly into the seat, without passing through a standing frame.
      const blend = this.sittingDown ??= model.geometry.clone(), weight = THREE.MathUtils.smoothstep(this.seat, 0, 1);
      for (const name of ["position", "normal"]) {
        const from = mesh.geometry.getAttribute(name).array, to = model.posed.getAttribute(name).array;
        const out = blend.getAttribute(name);
        for (let i = 0; i < from.length; i++) out.array[i] = THREE.MathUtils.lerp(from[i]!, to[i]!, weight);
        out.needsUpdate = true;
      }
      mesh.geometry = blend;
    }
  }

  private poseFeet(rest: THREE.BufferGeometry, { cuff, hip, step, lift }: typeof LEGS[string]): void {
    const { mesh } = this, four = this.key === "char-a" || this.key === "demi";
    if (!this.steps) {
      const geometry = rest.clone();
      for (const name of ["position", "normal"]) (geometry.getAttribute(name) as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage);
      this.steps = { geometry, legs: legVertices(rest, hip, this.key === "char-b" || this.key === "resident-villager-a") };
    }
    mesh.geometry = this.steps.geometry;
    mesh.updateMatrix();
    const m = mesh.matrix.elements, t = (this.stride / Math.PI) % 1;
    const reach = this.gait * step / (2 * this.object.scale.x * mesh.scale.z);
    let floor = Infinity;
    // The grounded paw moves back with the travelled distance. Its opposite swings forward on a low arc.
    const back = (1 - 2 * t) * reach, forward = (2 * THREE.MathUtils.smoothstep(t, 0, 1) - 1) * reach;
    const arc = lift * this.gait * Math.sin(t * Math.PI) ** 2;
    const bind = rest.getAttribute("position"), points = mesh.geometry.getAttribute("position");
    const normals = rest.getAttribute("normal"), out = mesh.geometry.getAttribute("normal");
    for (const i of this.steps.legs) {
      const x = bind.getX(i), y = bind.getY(i), z = bind.getZ(i);
      const swing = ((x > 0) !== (four && z < 0)) === (this.stride < Math.PI);
      const dz = swing ? forward : back;
      // Undo just the body's vertical displacement at this foot, including the slope of the tilted floor.
      const dy = ((swing ? arc : 0) + this.gait * (this.hop - m[13] - m[1] * x - m[9] * (z + dz))) / m[5];
      const s = Math.max(0, (y - cuff) / (hip - cuff)), weight = 1 - s * s * (3 - 2 * s);
      const h = y + weight * dy, depth = z + weight * dz;
      points.setXYZ(i, x, h, depth);
      floor = Math.min(floor, m[1] * x + m[5] * h + m[9] * depth);
      const slope = -6 * s * (1 - s) / (hip - cuff);
      const ny = (normals.getY(i) - slope * dz * normals.getZ(i)) / (1 + slope * dy);
      const tilt = ny * weight * this.gait / m[5];
      out.setXYZ(i, normals.getX(i) + tilt * m[1], ny, normals.getZ(i) + tilt * m[9]);
    }
    mesh.position.y = this.hop - floor;
    points.needsUpdate = out.needsUpdate = true;
  }

  /** Frees what this figure owns. The model's geometry and texture are shared with the rest of the cast. */
  dispose(): void {
    this.object.removeFromParent();
    if (this.model) this.mesh.material.dispose();
    else this.mesh.geometry.dispose();
    this.steps?.geometry.dispose(); this.sittingDown?.dispose();
    this.seated?.dispose();
  }

  // Pomu first peeks, then shows the seed and finally tucks it back into the fleece.
  private peekAtSeed(dt: number, still: boolean): void {
    const tucked = this.seedPose === "hidden" || this.seedPose === "tuck";
    this.mesh.geometry.setDrawRange(0, tucked ? this.toolStart : Infinity);
    this.rimLight = tucked ? -1 : this.seedPose === "rest" ? 0 : 1;
    // At the 35° village camera a deeper nod hides the smile behind the lower fleece.
    const target = this.seedPose === "peek" ? .26 : this.seedPose === "tuck" ? .21 : 0;
    const angle = still ? target : this.bow + THREE.MathUtils.clamp(target - this.bow, -1.24 * dt, 1.24 * dt);
    if (angle === this.bow) return;
    this.bow = angle;
    const end = this.limbs.find(part => part.motion === "lean")!.start;
    const pos = this.mesh.geometry.getAttribute("position") as THREE.BufferAttribute;
    const norm = this.mesh.geometry.getAttribute("normal") as THREE.BufferAttribute;
    // Ease the bend through the collar, leaving the hands, seed and feet in place.
    for (let i = 0; i < end * 3; i += 3) {
      const y = this.rest[i + 1]!;
      if (y <= .272) continue;
      const t = Math.min(1, (y - .272) / .153);
      const pitch = angle * t * t * (3 - 2 * t);
      const c = Math.cos(pitch), s = Math.sin(pitch);
      const dy = y - .365, dz = this.rest[i + 2]! - .141;
      pos.array[i + 1] = .365 + c * dy - s * dz;
      pos.array[i + 2] = .141 + s * dy + c * dz;
      const slope = 6 * angle * t * (1 - t) / .153;
      const nz = this.normals[i + 2]!, ny = (this.normals[i + 1]! - dy * slope * nz) / (1 - dz * slope);
      norm.array[i + 1] = c * ny - s * nz;
      norm.array[i + 2] = s * ny + c * nz;
    }
    for (const attribute of [pos, norm]) {
      markLimb(attribute, 0, end);
      attribute.needsUpdate = true;
    }
  }

  private secondaryMotion(t: number, walking: boolean, speaking: boolean): number {
    switch (this.key) {
      case "player":
        // Hold a curious tilt for a beat, then settle. During a walk the hood lags the footfall.
        return walking ? -.06 * Math.sin(this.stride - .5) : .095 * Math.sin(t * 1.1) * Math.max(0, Math.sin(t * .7)) ** 2;
      case "demi":
        return walking ? .12 + .13 * Math.cos(2 * this.stride - .9) : .085 * this.blink;
      case "char-a":
      case "char-c":
        return .14 * Math.max(0, Math.sin(2.4 * t)) ** 10 + (speaking ? .045 * Math.sin(6 * t) : 0);
      case "char-b":
      case "resident-tasting":
        return .12 * Math.sin(3.7 * t) + .045 * Math.sin(7.4 * t);
      case "char-d":
      case "resident-merchant":
        return walking ? .17 * Math.sin(this.stride - .67) : .057 * Math.sin(2.8 * t);
      case "resident-postman":
        return (speaking ? .24 : .125) * Math.cos(t * 2.8 - .45);
      case "resident-villager-a":
        return .083 * Math.sin(t * 1.84);
      case "resident-villager-b":
        return .143 * Math.sin(t * 2.8 - .91);
      default: return 0;
    }
  }

  setSeat(next: number): void {
    if (this.model && this.key === "demi" && next !== this.seat) {
      this.seat = next; this.gait = 0;
      this.poseBody(this.model, 0, 0, 0, 0);
      return;
    }
    if (!this.seated || next === this.seat) return;
    this.seat = next;
    // Both poses share a mesh. The front paws stay planted as the haunches fold.
    const weight = THREE.MathUtils.smoothstep(next, 0, 1);
    for (const name of ["position", "normal"]) {
      const out = this.mesh.geometry.getAttribute(name) as THREE.BufferAttribute, seated = this.seated.getAttribute(name).array;
      const standing = name === "position" ? this.rest : this.normals;
      for (let i = 0; i < standing.length; i++) out.array[i] = THREE.MathUtils.lerp(standing[i]!, seated[i]!, weight);
      out.clearUpdateRanges();
      out.addUpdateRange(0, out.array.length);
      out.needsUpdate = true;
    }
    if (this.seatAccess) {
      const { up, down } = this.seatAccess;
      const access = this.mesh.geometry.getAttribute("access") as THREE.BufferAttribute;
      for (let i = 0; i < up.length; i++) access.array[i] = Math.round(THREE.MathUtils.lerp(up[i]!, down[i]!, weight));
      access.needsUpdate = true;
    }
    this.wasWalking = false; this.previousWag = this.previousLean = 0;
  }

  // Deform from the bind pose every time, so the feet and the shadow never accumulate drift.
  private pose(walking: boolean, wag: number, lean: number, cloth: number): void {
    const tailChanged = wag !== this.previousWag, leanChanged = lean !== this.previousLean;
    if (!walking && !this.wasWalking && !tailChanged && !leanChanged && this.cloth === cloth) return;
    const positions = this.mesh.geometry.getAttribute("position") as THREE.BufferAttribute;
    const normals = this.mesh.geometry.getAttribute("normal") as THREE.BufferAttribute;
    const p = this.rest, n = this.normals, out = positions.array, lit = normals.array;
    const puppy = this.key === "demi", quadruped = puppy || this.key === "char-a";
    const animateFeet = walking || this.wasWalking;
    for (const { start, end, joint: [x, y, z], swing, motion } of this.limbs) {
      if (motion === "offer" || (motion === "arm" && this.carrying)) continue;
      if (motion === "drape") {
        if (this.cloth === cloth) continue;
        // A short run raises the cut hem, leaving the shoulders attached.
        markLimb(positions, start, end);
        markLimb(normals, start, end);
        for (let i = 3 * start; i < 3 * end; i += 3) {
          const dy = p[i + 1]! - y, dz = p[i + 2]! - z;
          const slope = THREE.MathUtils.clamp((-dy - .056) / .194, 0, 1);
          const arc = cloth * slope * slope * (3 - 2 * slope);
          const curl = cloth * 6 * slope * (1 - slope) / .194;
          out[i + 1] = p[i + 1]! - arc * dz;
          out[i + 2] = p[i + 2]! + arc * dy;
          const ny = (n[i + 1]! - (arc - dy * curl) * n[i + 2]!) / (1 + curl * dz + arc * (arc - dy * curl));
          lit[i + 1] = ny;
          lit[i + 2] = n[i + 2]! + arc * ny;
        }
        continue;
      }
      if (motion !== "stride" && motion !== "arm") {
        // Tails turn in XZ. Ears, bells and the hood turn in XY, with the same deformation in the shadow pass.
        const tail = motion === "wag";
        if (tail ? !tailChanged : !leanChanged) continue;
        markLimb(positions, start, end);
        markLimb(normals, start, end);
        const angle = swing * (tail ? wag : -lean), c = Math.cos(angle), s = Math.sin(angle);
        const offset = tail ? 2 : 1, pivot = tail ? z : y;
        for (let i = start * 3; i < end * 3; i += 3) {
          const j = i + offset, dx = p[i]! - x, dy = p[j]! - pivot;
          // The fold is rooted in the crown. Only the free end follows a footfall.
          const free = puppy && !tail ? THREE.MathUtils.smoothstep(-dy, .008, .167)
            : this.key === "player" ? THREE.MathUtils.smoothstep(dy, -.056, .026) : 1;
          const cos = 1 + (c - 1) * free, sin = s * free;
          out[i] = x + cos * dx + sin * dy; out[j] = pivot - sin * dx + cos * dy;
          lit[i] = cos * n[i]! + sin * n[j]!; lit[j] = cos * n[j]! - sin * n[i]!;
        }
        continue;
      }
      if (!animateFeet) continue;
      markLimb(positions, start, end);
      markLimb(normals, start, end);
      // The planted half of a stride moves back at constant speed. Only the returning foot lifts.
      const phase = (this.stride / Math.PI + (swing > 0 ? 0 : 1)) % 2;
      const reach = walking ? Math.abs(swing) * this.stepLength / (2 * this.object.scale.x) : 0;
      const step = reach * (phase < 1 ? 1 - 2 * phase : Math.cos(Math.PI * phase));
      const lift = phase > 1 ? reach * (puppy ? .48 : this.key === "player" ? .23 : .35) * Math.sin(Math.PI * (phase - 1)) : 0;
      const bend = quadruped ? lift * (z > 0 ? .51 : -.36) : 0;
      const hip = this.key === "player" && Math.abs(swing) === 1;
      const sole = y * .25, span = y - sole;
      for (let i = 3 * start; i < 3 * end; i += 3) {
        const t = THREE.MathUtils.clamp((y - p[i + 1]!) / span, 0, 1);
        // Ease across the short inseam where the two hips meet above the paws.
        const seam = hip ? THREE.MathUtils.clamp((p[i + 1]! - Math.abs(p[i]!) - .006) / .054, 0, 1) : 0;
        const spread = 1 - seam * seam * (3 - 2 * seam);
        const weight = t * t * (3 - 2 * t), w = weight * spread;
        out[i + 1] = p[i + 1]! + w * lift;
        out[i + 2] = p[i + 2]! + w * step + 4 * w * (1 - w) * bend;
        // Inverse transpose of the vertical compression and shear above the sole.
        // Without this the highlight stays on the straight leg as the hock folds.
        const cross = weight * 6 * seam * (1 - seam) / .054;
        const slope = -6 * t * (1 - t) * spread / span - cross;
        const shift = step + 4 * (1 - 2 * w) * bend;
        const ny = (n[i + 1]! - slope * shift * n[i + 2]!) / (1 + slope * lift);
        const nx = n[i]! - Math.sign(x) * cross * (ny * lift + shift * n[i + 2]!);
        const inv = 1 / (Math.sqrt(nx * nx + ny * ny + n[i + 2]! ** 2) || 1);
        lit[i] = nx * inv; lit[i + 1] = ny * inv; lit[i + 2] = n[i + 2]! * inv;
      }
    }
    positions.needsUpdate = true;
    normals.needsUpdate = true;
    this.cloth = cloth;
    this.wasWalking = walking;
    this.previousWag = wag; this.previousLean = lean;
  }
}
