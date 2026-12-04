import * as THREE from "three";
import { assetUrl } from "../asset-url";
import { pickView, SPRITES, type FigureState } from "./sprite-figure";
import { RIG_DATA, type BoneName, type FrameRig, type Layer, type Rect } from "./rig-data";

/**
 * A cut-out puppet built from the painted character: the body plate, legs (thigh and shin), and in the
 * three-quarter view the near arm, each a separate layer bent by a small skeleton. Blinks and speech
 * swap painted patches over the eyes and mouth. Coordinates are frame-normalized: u runs 0..1 across one
 * frame from the left, v runs 0..1 up from the feet. A frame is `aspect` wide for 1 tall in card units.
 */
export const RIGS: Record<string, typeof RIG_DATA[string]> = RIG_DATA;

const BONES: readonly BoneName[] = ["body", "head", "earL", "earR", "tail", "thighL", "shinL", "thighR", "shinR", "arm", "fore"];
const PARENT: Record<BoneName, BoneName | null> = {
  body: null, head: "body", earL: "head", earR: "head", tail: "body",
  thighL: "body", shinL: "thighL", thighR: "body", shinR: "thighR", arm: "body", fore: "arm",
};
// On the body plate, front parts claim a vertex first; what nobody claims follows the body.
const PLATE_PRIORITY: readonly BoneName[] = ["earL", "earR", "head", "tail"];
const COLUMNS = 10, ROWS = 20;
const TAU = Math.PI * 2;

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
        const [upper, lower] = layer.skin, joint = frame.bones[lower]!.p[1];
        const t = THREE.MathUtils.smoothstep(joint - v, -.012, .012);
        w(upper, 1 - t); w(lower, t);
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
    this.flip.scale.x = view.mirrored ? -1 : 1;
    if (view.frame !== this.frame) {
      this.views[this.frame]!.group.visible = false; this.frame = view.frame; this.views[this.frame]!.group.visible = true;
      this.mesh = this.views[this.frame]!.parts.find(part => part.layer.skin === "plate")!.mesh;
    }
    this.walk += ((this.state === "walk" ? 1 : 0) - this.walk) * Math.min(1, dt * 8);
    // One stride (both feet) takes about .55 s at normal speed.
    this.phase = (this.phase + dt * 1.8 * this.pace * (this.walk > .02 ? 1 : 0)) % 1;
    this.pose(dt);
    for (const part of this.views[this.frame]!.parts) this.deform(part);
    this.face();
  }

  private pose(dt: number): void {
    const t = this.time, p = this.phase, k = this.walk, side = this.frame === 1, poses = new Map<BoneName, Pose>();
    const breathe = Math.sin(t * 2.2), twitch = Math.exp(-(t % 3.7) * 9) * .35;
    // Stance and swing for each leg; the second leg runs half a stride behind. In the three-quarter view
    // the puppet faces image-left, so a forward swing turns the leg clockwise (negative angle).
    const leg = (offset: number) => {
      const q = (p + offset) % 1, swing = Math.cos(q * TAU);           // 1 = reaching forward, -1 = pushed back
      const lift = q > .5 ? Math.sin((q - .5) * TAU) : 0;               // knee lifts while the foot travels forward
      const plant = q < .5 ? Math.sin(q * TAU) * .25 : 0;                // a little give after the heel lands
      return { swing, lift, plant };
    };
    const a = leg(0), b = leg(.5);
    const bob = Math.abs(Math.sin(p * TAU * 2)) * .022 * k;              // high while passing, low on contact
    const settle = (1 - Math.abs(Math.sin(p * TAU * 2))) * .012 * k;
    const sway = Math.sin(p * TAU) * k;                                   // weight moves over the planted foot
    let root = pose(this.tilt, 0, this.hop + bob - settle);
    if (side) {
      for (const [thigh, shin, s] of [["thighL", "shinL", a], ["thighR", "shinR", b]] as const) {
        poses.set(thigh, pose(-(s.swing * .42 + s.lift * .25) * k));
        poses.set(shin, pose((s.lift * .95 + s.plant * .3) * k));
      }
      poses.set("arm", pose(b.swing * -.38 * k + Math.sin(t * 1.3) * .03 * (1 - k)));
      poses.set("fore", pose((-.25 - Math.max(0, -b.swing) * .25) * k));
      poses.set("body", pose(-.05 * k + sway * .015, 0, 0, 1, 1 + breathe * .012 * (1 - k)));
    } else {
      // Facing or leaving the camera, a stepping leg shortens and its foot rises; the body leans over the other foot.
      for (const [thigh, shin, s] of [["thighL", "shinL", a], ["thighR", "shinR", b]] as const) {
        poses.set(thigh, pose(s.lift * .06 * k * (thigh === "thighL" ? 1 : -1), 0, 0, 1, 1 - s.lift * .16 * k));
        poses.set(shin, pose(0, 0, s.lift * .035 * k, 1, 1 - s.lift * .12 * k));
      }
      poses.set("body", pose(sway * .045, sway * -.01, 0, 1 - breathe * .008 * (1 - k), 1 + breathe * .016 * (1 - k)));
    }
    if (this.state === "react") {
      const bounce = Math.abs(Math.sin(t * 9));
      root = pose(this.tilt, 0, this.hop + bounce * .07);
      poses.set("body", pose(0, 0, 0, 1 + (1 - bounce) * .04, 1 - (1 - bounce) * .05));
    }
    // Head, ears and tail trail behind the body: they chase a target with a little delay and overshoot.
    const talk = this.state === "talk" ? .04 + Math.sin(t * 7) * .045 : 0;
    const headTarget = (side ? .04 : sway * -.03) * k + Math.sin(t * 1.1) * .03 * (1 - k) + talk + (this.state === "react" ? Math.sin(t * 9) * .08 : 0);
    poses.set("head", pose(this.lags.head.step(headTarget, dt), 0, -bob * .3));
    const perk = this.state === "react" ? .22 : this.state === "talk" ? .1 : 0;
    poses.set("earL", pose(this.lags.earL.step(perk + twitch + Math.sin(t * 1.7) * .04 + (bob - settle) * 4, dt)));
    poses.set("earR", pose(this.lags.earR.step(-perk + Math.sin(t * 1.7 + 1) * .04 - (bob - settle) * 4, dt)));
    const wag = this.state === "react" ? Math.sin(t * 18) * .35 : Math.sin(t * (1.5 + k * 3)) * (.1 + k * .08);
    poses.set("tail", pose(this.lags.tail.step(wag + sway * .1, dt)));

    root.sy *= this.crouch;
    const frame = this.rig.frames[this.frame]!, aspect = this.rig.aspect;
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
