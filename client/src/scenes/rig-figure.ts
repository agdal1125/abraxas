import * as THREE from "three";
import { assetUrl } from "../asset-url";
import { CARD_NARROW, pickView, SPRITES, type FigureState } from "./sprite-figure";
import { RIG_DATA, type BoneName, type FrameRig, type Layer, type Rect } from "./rig-data";

/**
 * A cut-out puppet built from the painted character: the body plate, legs (thigh and shin), and in the
 * three-quarter view the near arm, each a separate layer bent by a small skeleton. Blinks and speech
 * swap painted patches over the eyes and mouth. Coordinates are frame-normalized: u runs 0..1 across one
 * frame from the left, v runs 0..1 up from the feet. A frame is `aspect` wide for 1 tall in card units.
 */
export const RIGS: Record<string, typeof RIG_DATA[string]> = RIG_DATA;

const BONES: readonly BoneName[] = ["body", "head", "earL", "earR", "tail", "thighL", "shinL", "footL", "thighR", "shinR", "footR", "arm", "fore"];
const PARENT: Record<BoneName, BoneName | null> = {
  body: null, head: "body", earL: "head", earR: "head", tail: "body",
  thighL: "body", shinL: "thighL", footL: "shinL", thighR: "body", shinR: "thighR", footR: "shinR", arm: "body", fore: "arm",
};
// On the body plate, front parts claim a vertex first; what nobody claims follows the body.
const PLATE_PRIORITY: readonly BoneName[] = ["earL", "earR", "head", "tail"];
const COLUMNS = 10, ROWS = 20;
const TAU = Math.PI * 2;

// One walk cycle of a leg in eight keys, starting as its heel touches down in front (radians).
// THIGH: forward swing from straight down. KNEE: bend. ROLL: foot against the ground, + lifts the heel (toe-off), - lifts the toes (heel strike).
const THIGH = [.32, .22, .05, -.14, -.3, -.14, .14, .34] as const;
const KNEE = [.05, .3, .12, .05, .32, .9, .7, .18] as const;
const ROLL = [-.22, 0, 0, .1, .5, .3, .02, -.16] as const;
const FOOT = .035;  // ankle to toe, card units
const DEPTH = .25;  // how far down the screen a foot moves per unit it comes toward the camera

/** Smooth periodic interpolation (Catmull-Rom) through evenly spaced keys; q in 0..1. */
function cycle(keys: readonly number[], q: number): number {
  const n = keys.length, x = (((q % 1) + 1) % 1) * n, i = Math.floor(x), f = x - i, at = (j: number) => keys[((j % n) + n) % n]!;
  const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
  return p1 + .5 * f * (p2 - p0 + f * (2 * p0 - 5 * p1 + 4 * p2 - p3 + f * (3 * (p1 - p2) + p3 - p0)));
}

/** A happy hop that repeats every unit of `x`: crouch, spring up, hang, land and settle. */
function hopCurve(x: number): { height: number; squash: number; tuck: number; velocity: number } {
  const q = ((x % 1) + 1) % 1;
  if (q < .18) { const c = Math.sin(q / .18 * Math.PI); return { height: 0, squash: c * .9, tuck: 0, velocity: 0 }; }
  if (q < .68) { const a = (q - .18) / .5; return { height: 4 * a * (1 - a) * .075, squash: -Math.sin(a * Math.PI) * .35 * (1 - a), tuck: Math.sin(a * Math.PI), velocity: 1 - 2 * a }; }
  const l = (q - .68) / .32; return { height: 0, squash: Math.sin(l * Math.PI) * Math.exp(-l * 2) * 1.1, tuck: 0, velocity: 0 };
}

type Affine = [number, number, number, number, number, number]; // x' = a x + c y + e, y' = b x + d y + f
type Pose = { r: number; tx: number; ty: number; sx: number; sy: number };
const pose = (r = 0, tx = 0, ty = 0, sx = 1, sy = 1): Pose => ({ r, tx, ty, sx, sy });
const multiply = (m: Affine, n: Affine): Affine => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
];

/** A critically damped follower, for parts that trail behind the motion (ears, tail). */
class Lag {
  value = 0;
  private speed = 0;
  constructor(private readonly hz: number) {}
  step(target: number, dt: number): number {
    // Small substeps keep the spring stable when a frame takes long.
    const w = TAU * this.hz, n = Math.ceil(dt * 240), h = dt / n;
    for (let i = 0; i < n; i++) {
      this.speed += (w * w * (target - this.value) - 2 * w * this.speed) * h; this.value += this.speed * h;
    }
    return this.value;
  }
}

const textures = new Map<string, Promise<THREE.Texture>>();
function loadTexture(file: string): Promise<THREE.Texture> {
  if (!/^[\w-]+$/.test(file)) return Promise.reject(new Error(`Invalid texture: ${file}`));
  if (!textures.has(file)) textures.set(file, new THREE.TextureLoader().loadAsync(assetUrl(`assets/abraxas/sprites/${file}.webp`)).then(texture => {
    texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4; return texture;
  }));
  return textures.get(file)!;
}

/** Loads the puppet parts atlas and the face patches of a rigged character. */
export async function loadRigTextures(key: string): Promise<[THREE.Texture, THREE.Texture]> {
  const rig = RIGS[key];
  if (!rig) throw new Error(`Unknown rig: ${key}`);
  return Promise.all([loadTexture(rig.atlas), loadTexture(rig.face)]);
}

type Part = { layer: Layer; mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; rest: Float32Array; weights: Float32Array };

export class RigFigure {
  readonly object = new THREE.Group();
  /** The body plate of the current view (hit tests and bounds use it). */
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  tilt = 0;
  hop = 0;
  crouch = 1;
  private readonly flip = new THREE.Group();
  private readonly rig: typeof RIG_DATA[string];
  private readonly views: { group: THREE.Group; parts: Part[] }[];
  private readonly patches: { eyes: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; mouth: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> };
  private state: FigureState = "idle";
  private time = Math.random() * 10;
  private phase = 0;
  private walk = 0; // 0 standing .. 1 walking, eased so steps start and stop softly
  private talkK = 0;
  private joyK = 0;
  private nextFlick = 3;
  private pace = 1;
  private frame = 0;
  private nextBlink = 2 + Math.random() * 2;
  private readonly matrices = new Map<BoneName, Affine>();
  private readonly lags = { earL: new Lag(2.2), earR: new Lag(2.4), tail: new Lag(1.3), head: new Lag(3) };

  constructor(readonly key: string, atlas: THREE.Texture, face: THREE.Texture) {
    const rig = RIGS[key], sprite = SPRITES[key];
    if (!rig || !sprite) throw new Error(`Unknown rig: ${key}`);
    this.rig = rig;
    this.views = rig.frames.map(frame => {
      const group = new THREE.Group();
      const parts = frame.layers.map(layer => this.part(frame, layer, atlas));
      for (const part of parts) group.add(part.mesh);
      group.visible = false; group.scale.setScalar(sprite.height);
      this.flip.add(group);
      return { group, parts };
    });
    this.views[0]!.group.visible = true;
    this.mesh = this.views[0]!.parts.find(part => part.layer.skin === "plate")!.mesh;
    const patch = () => {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: face, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
      mesh.visible = false; mesh.renderOrder = 2; mesh.frustumCulled = false; mesh.scale.setScalar(sprite.height); return mesh;
    };
    this.patches = { eyes: patch(), mouth: patch() };
    this.flip.add(this.patches.eyes, this.patches.mouth);
    this.object.add(this.flip);
  }

  private part(frame: FrameRig, layer: Layer, atlas: THREE.Texture): Part {
    const [u0, v0, u1, v1] = layer.rect, aspect = this.rig.aspect;
    const geometry = new THREE.PlaneGeometry((u1 - u0) * aspect, v1 - v0, COLUMNS, ROWS)
      .translate(((u0 + u1) / 2 - .5) * aspect, (v0 + v1) / 2, 0);
    const uv = geometry.getAttribute("uv") as THREE.BufferAttribute, [a0, b0, a1, b1] = layer.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, a0 + uv.getX(i) * (a1 - a0), b0 + uv.getY(i) * (b1 - b0));
    const position = geometry.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < position.count; i++) position.setZ(i, layer.z * .002);
    const material = new THREE.MeshBasicMaterial({ map: atlas, alphaTest: .35, toneMapped: false, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = `sprite-${this.key}-${layer.name}`; mesh.frustumCulled = false; mesh.renderOrder = layer.z * .01;
    return { layer, mesh, rest: (position.array as Float32Array).slice(), weights: this.weigh(frame, layer, position) };
  }

  // Per-vertex bone weights: the plate by soft regions, a limb by its position along the joint.
  private weigh(frame: FrameRig, layer: Layer, position: THREE.BufferAttribute): Float32Array {
    const out = new Float32Array(position.count * BONES.length), aspect = this.rig.aspect;
    for (let i = 0; i < position.count; i++) {
      const u = position.getX(i) / aspect + .5, v = position.getY(i), w = (bone: BoneName, value: number) => { const k = i * BONES.length + BONES.indexOf(bone); out[k] = out[k]! + value; };
      if (layer.skin === "plate") {
        let remaining = 1;
        for (const bone of PLATE_PRIORITY) {
          const region = frame.bones[bone]?.region; if (!region) continue;
          const d = Math.hypot((u - region.c[0]) / region.r[0], (v - region.c[1]) / region.r[1]);
          const claim = remaining * (1 - THREE.MathUtils.smoothstep(d, .7, 1.05));
          w(bone, claim); remaining -= claim;
        }
        w("body", remaining);
      } else {
        // A limb chain: each vertex follows the deepest bone whose joint lies above it, blended across the joint.
        const chain = layer.skin;
        let carry = 1;
        chain.forEach((bone, j) => {
          const next = chain[j + 1], below = next ? THREE.MathUtils.smoothstep(frame.bones[next]!.p[1] - v, -.012, .012) : 0;
          w(bone, carry * (1 - below)); carry *= below;
        });
      }
    }
    return out;
  }

  play(state: FigureState): void { this.state = state; }

  setPace(pace: number): void { this.pace = THREE.MathUtils.clamp(pace, .5, 1.6); }

  update(dt: number): void {
    this.time += dt;
    const facing = this.object.parent?.rotation.y ?? 0, view = pickView(facing);
    this.object.rotation.y = view.yaw;
    this.flip.scale.x = view.mirrored ? -CARD_NARROW : CARD_NARROW;
    if (view.frame !== this.frame) {
      this.views[this.frame]!.group.visible = false; this.frame = view.frame; this.views[this.frame]!.group.visible = true;
      this.mesh = this.views[this.frame]!.parts.find(part => part.layer.skin === "plate")!.mesh;
    }
    this.walk += ((this.state === "walk" ? 1 : 0) - this.walk) * Math.min(1, dt * 8);
    this.talkK += ((this.state === "talk" ? 1 : 0) - this.talkK) * Math.min(1, dt * 6);
    this.joyK += ((this.state === "react" ? 1 : 0) - this.joyK) * Math.min(1, dt * 7);
    // One full cycle (two steps) takes about .85 s at normal speed.
    this.phase = (this.phase + dt * 1.18 * this.pace * (this.walk > .02 ? 1 : 0)) % 1;
    this.pose(dt);
    for (const part of this.views[this.frame]!.parts) this.deform(part);
    this.face();
  }

  private pose(dt: number): void {
    const t = this.time, p = this.phase, k = this.walk, side = this.frame === 1, frame = this.rig.frames[this.frame]!;
    const talk = this.talkK, joy = this.joyK, rest = 1 - Math.max(k, joy), poses = new Map<BoneName, Pose>();
    const bone = (name: BoneName) => frame.bones[name]?.p ?? [.5, 0];

    // Walk: each leg follows hand-keyed poses (contact, down, passing, up, toe-off, knee lift, reach); the other leg runs half a cycle later.
    const legPose = (q: number) => ({ thigh: cycle(THIGH, q) * k, knee: cycle(KNEE, q) * k, roll: cycle(ROLL, q) * k });
    const legs = [["thighL", "shinL", "footL", legPose(p)], ["thighR", "shinR", "footR", legPose((p + .5) % 1)]] as const;
    // Where each ankle ends up (forward, and how far it rose), so the lower foot stays on the ground and the body rides on it.
    const reach = legs.map(([thigh, shin, foot, l]) => {
      const hip = bone(thigh)[1], knee = bone(shin)[1], ankle = bone(foot)[1], lt = hip - knee, ls = knee - ankle;
      const x = lt * Math.sin(l.thigh) + ls * Math.sin(l.thigh - l.knee), down = lt * Math.cos(l.thigh) + ls * Math.cos(l.thigh - l.knee);
      return { forward: x, rise: lt + ls - down + FOOT * Math.sin(Math.max(0, l.roll)), length: lt + ls };
    });
    const drop = Math.min(...reach.map(r => r.rise));                   // the planted leg sets the hip height
    const step = Math.sin(p * TAU);                                      // + while the left foot carries the weight
    // Squash and stretch for joy: crouch, spring up, hang, land soft.
    const hop = hopCurve(t * 1.35), air = hop.height * joy, squash = hop.squash * joy;
    // Figures without walking legs move as one body: small hops, a hover, or a snail's stretch and pull.
    const gait = this.rig.gait;
    let lift = 0, gx = 1, gy = 1;
    if (gait === "hop") {
      const h = hopCurve(p * 2); lift = h.height * .7 * k; gx = 1 + h.squash * .07 * k; gy = 1 - h.squash * .1 * k + h.tuck * .04 * k;
    } else if (gait === "float") {
      lift = .035 + Math.sin(t * 2.1) * .012 + Math.sin(t * 4.4) * .008 * k;
    } else if (gait === "slide") {
      const w = Math.sin(p * TAU * 2); gx = 1 + w * .04 * k; gy = 1 - w * .03 * k;
    }
    const root = pose(this.tilt, 0, this.hop - drop + air + lift);
    const breathe = Math.sin(t * 1.9), shift = Math.sin(t * .55);

    if (side) {
      for (const [thigh, shin, foot, l] of legs) {
        // The puppet faces image-left: a forward turn is clockwise (negative), a knee bend counter-clockwise.
        poses.set(thigh, pose(-l.thigh - hop.tuck * joy * .5));
        poses.set(shin, pose(l.knee + hop.tuck * joy * 1.1));
        poses.set(foot, pose(l.roll + l.thigh - l.knee - hop.tuck * joy * .6));
      }
      const swing = -cycle(THIGH, p) * .85;                               // the near arm swings against the near leg
      const gesture = talk * Math.max(0, Math.sin(t * 2.3)) ** 2;           // now and then a small open-hand gesture
      poses.set("arm", pose(-swing * k * .8 + (Math.sin(t * 1.3) * .03 - gesture * .35) * rest - joy * (.25 + hop.height * 3)));
      poses.set("fore", pose(-(.12 + Math.max(0, -swing) * .45) * k - gesture * .8 - joy * .5 - Math.max(0, Math.sin(t * 1.3 - .6)) * .04 * rest));
      poses.set("body", pose(.045 * k + talk * .03 + Math.sin(p * TAU * 2) * .012 * k + shift * .01 * rest, 0, 0, 1 + squash * .06, 1 + breathe * .012 * rest - squash * .08));
    } else {
      // Facing or leaving the camera: a stepping leg shortens and its foot rises; a foot coming toward the camera sits lower.
      const toward = this.frame === 0 ? 1 : -1;
      legs.forEach(([thigh], i) => {
        const r = reach[i]!, lift = r.rise - drop - r.forward * toward * DEPTH;
        poses.set(thigh, pose((thigh === "thighL" ? 1 : -1) * (lift * .6 + hop.tuck * joy * .05), 0, 0, 1, 1 - THREE.MathUtils.clamp(lift / r.length, -.05, .3)));
      });
      poses.set("body", pose(step * .045 * k + shift * .012 * rest, step * -.008 * k, 0, 1 + squash * .06 - breathe * .006 * rest, 1 + breathe * .012 * rest - squash * .08));
    }

    if (gait !== "walk") { const body = poses.get("body")!; body.sx *= gx; body.sy *= gy; if (side) body.r -= .045 * k; }

    // Head stays level against the body, nods with speech and tips up in joy; ears and tail follow through on springs.
    const bodyLean = poses.get("body")!.r, bounce = -drop * k * 6 + hop.velocity * joy * .3;
    const nod = talk * (Math.sin(t * 5.2) * .035 + Math.sin(t * 1.7) * .03 + .02);
    const look = (Math.sin(t * .7) * .025 + Math.sin(t * .23) * .02) * rest;
    poses.set("head", pose(this.lags.head.step(-bodyLean * .7 + nod + look + joy * .08 + bounce * .05, dt)));
    const flick = this.flick(t), flap = gait === "float" ? Math.sin(t * 5) * .1 : 0; // hovering figures keep their wings or frills moving
    poses.set("earL", pose(this.lags.earL.step(bounce * .6 + flick + flap + (talk * .08 + joy * .2) + Math.sin(t * 1.3) * .02, dt)));
    poses.set("earR", pose(this.lags.earR.step(-bounce * .6 - flap - (talk * .08 + joy * .2) + Math.sin(t * 1.3 + 1.2) * .02, dt)));
    const tail = Math.sin(t * 1.1) * .07 * rest + Math.sin(p * TAU) * .1 * k + Math.sin(t * 11) * .22 * joy + bounce * .15;
    poses.set("tail", pose(this.lags.tail.step(tail, dt)));

    root.sy *= this.crouch;
    const aspect = this.rig.aspect;
    const local = (q: Pose, [u, v]: readonly [number, number]): Affine => {
      const px = (u - .5) * aspect, py = v, cos = Math.cos(q.r), sin = Math.sin(q.r);
      const a = cos * q.sx, b = sin * q.sx, c = -sin * q.sy, d = cos * q.sy;
      return [a, b, c, d, px + q.tx - (a * px + c * py), py + q.ty - (b * px + d * py)];
    };
    this.matrices.clear();
    const rootMatrix = local(root, [.5, 0]);
    for (const bone of BONES) {
      const parent = PARENT[bone], base = parent ? this.matrices.get(parent)! : rootMatrix, joint = frame.bones[bone]?.p ?? [.5, 0];
      this.matrices.set(bone, multiply(base, local(poses.get(bone) ?? pose(), joint)));
    }
  }

  // An ear flicks now and then, as if catching a sound.
  private flick(t: number): number {
    if (t > this.nextFlick + .5) this.nextFlick = t + 2.5 + Math.random() * 4;
    const x = t - this.nextFlick;
    return x > 0 && x < .5 ? Math.sin(x / .5 * Math.PI * 2) * Math.exp(-x * 5) * .35 : 0;
  }

  private deform({ mesh, rest, weights }: Part): void {
    const position = mesh.geometry.getAttribute("position") as THREE.BufferAttribute, array = position.array as Float32Array;
    const bones = BONES.map(bone => this.matrices.get(bone)!), n = BONES.length;
    for (let i = 0, count = position.count; i < count; i++) {
      const x = rest[i * 3]!, y = rest[i * 3 + 1]!;
      let ox = 0, oy = 0;
      for (let b = 0; b < n; b++) {
        const w = weights[i * n + b]!; if (!w) continue;
        const m = bones[b]!; ox += w * (m[0] * x + m[2] * y + m[4]); oy += w * (m[1] * x + m[3] * y + m[5]);
      }
      array[i * 3] = ox; array[i * 3 + 1] = oy;
    }
    position.needsUpdate = true;
  }

  // Eyes close for a moment every few seconds; the mouth opens and closes while talking.
  private face(): void {
    const frame = this.rig.frames[this.frame]!, head = this.matrices.get("head")!;
    if (this.time > this.nextBlink + .13) this.nextBlink = this.time + 2.2 + Math.random() * 3;
    const blinking = this.time > this.nextBlink || this.state === "react";
    const talking = this.state === "talk" && Math.sin(this.time * 13) + Math.sin(this.time * 7.3) > .2;
    this.place(this.patches.eyes, frame.patches.eyes, this.rig.faceCells.eyes?.[this.frame], blinking, head);
    this.place(this.patches.mouth, frame.patches.mouth, this.rig.faceCells.mouth?.[this.frame], talking, head);
  }

  private place(mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>, rect: Rect | undefined, cell: Rect | undefined, show: boolean, m: Affine): void {
    mesh.visible = show && !!rect && !!cell;
    if (!mesh.visible) return;
    const position = mesh.geometry.getAttribute("position") as THREE.BufferAttribute, uv = mesh.geometry.getAttribute("uv") as THREE.BufferAttribute, aspect = this.rig.aspect;
    // PlaneGeometry corners: top-left, top-right, bottom-left, bottom-right.
    const corners = [[rect![0], rect![3]], [rect![2], rect![3]], [rect![0], rect![1]], [rect![2], rect![1]]] as const;
    corners.forEach(([u, v], i) => {
      const x = (u - .5) * aspect, y = v;
      position.setXYZ(i, m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5], .03);
    });
    uv.setXY(0, cell![0], cell![3]); uv.setXY(1, cell![2], cell![3]); uv.setXY(2, cell![0], cell![1]); uv.setXY(3, cell![2], cell![1]);
    position.needsUpdate = true; uv.needsUpdate = true;
  }
}
