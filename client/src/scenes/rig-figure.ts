import * as THREE from "three";
import { assetUrl } from "../asset-url";
import { pickView, SPRITES, type FigureState } from "./sprite-figure";

/**
 * A painted card cut into soft regions (ears, head, body, tail, legs) that bend around pivots, like a paper puppet.
 * Blinks and speech swap small painted patches over the eyes and mouth. All coordinates are frame-normalized:
 * u runs 0..1 across one atlas frame from the left, v runs 0..1 up from the feet.
 */
type BoneName = "body" | "legL" | "legR" | "tail" | "head" | "earL" | "earR";
type Region = { c: readonly [number, number]; r: readonly [number, number]; p: readonly [number, number] };
type Rect = readonly [number, number, number, number]; // u0, v0, u1, v1
type FrameRig = { bones: Record<BoneName, Region>; patches: { eyes?: Rect; mouth?: Rect } };
type Rig = { frames: readonly [FrameRig, FrameRig, FrameRig]; face: string; faceCells: { eyes?: readonly [Rect, Rect]; mouth?: readonly [Rect, Rect] } };

const BONES: readonly BoneName[] = ["body", "legL", "legR", "tail", "head", "earL", "earR"];
const PARENT: Record<BoneName, BoneName | null> = { body: null, legL: null, legR: null, tail: "body", head: "body", earL: "head", earR: "head" };
// Parts in front claim a pixel first; whatever no part claims stays with the root and never moves.
const PRIORITY: readonly BoneName[] = ["earL", "earR", "head", "tail", "legL", "legR", "body"];

// Generated from the characters-v2 sheet (selen_1) (notes: assets/source/concepts/characters-v2/selen-pilot/README.md).
export const RIGS: Record<string, Rig> = {
  "char-c": {
    face: "selen-face",
    frames: [
      { bones: { body: { c: [.6153, .3869], r: [.2675, .199], p: [.6153, .2357] }, head: { c: [.6076, .6815], r: [.3108, .1465], p: [.6153, .5541] }, earL: { c: [.4548, .8806], r: [.1478, .1513], p: [.5057, .7771] }, earR: { c: [.8064, .8806], r: [.1401, .1513], p: [.7605, .7771] }, tail: { c: [.2509, .2914], r: [.2166, .1911], p: [.4497, .2516] }, legL: { c: [.5388, .0844], r: [.0866, .0987], p: [.5388, .2038] }, legR: { c: [.7299, .0844], r: [.0866, .0987], p: [.7248, .2038] } }, patches: { eyes: [.4548, .6242, .8216, .6975], mouth: [.5516, .5669, .7427, .6242] } },
      { bones: { body: { c: [.3853, .3819], r: [.2155, .1902], p: [.36, .2235] }, head: { c: [.2789, .6751], r: [.284, .1426], p: [.3093, .5483] }, earL: { c: [.2459, .8732], r: [.1141, .1268], p: [.2839, .7702] }, earR: { c: [.4995, .8653], r: [.1521, .1553], p: [.4411, .7623] }, tail: { c: [.7657, .3027], r: [.2536, .2298], p: [.5502, .2552] }, legL: { c: [.2839, .084], r: [.0761, .0919], p: [.2966, .1997] }, legR: { c: [.4563, .084], r: [.0761, .0919], p: [.4411, .1997] } }, patches: { eyes: [.0963, .626, .4513, .7084], mouth: [.1166, .5658, .3144, .626] } },
      { bones: { body: { c: [.3668, .371], r: [.2452, .1935], p: [.3668, .1935] }, head: { c: [.3926, .6694], r: [.2968, .1452], p: [.3797, .5403] }, earL: { c: [.199, .8629], r: [.129, .1581], p: [.2635, .7258] }, earR: { c: [.5294, .8629], r: [.1342, .1581], p: [.47, .7258] }, tail: { c: [.6377, .2097], r: [.3097, .1806], p: [.4313, .2258] }, legL: { c: [.23, .0726], r: [.0774, .0887], p: [.2377, .1855] }, legR: { c: [.4313, .0726], r: [.0671, .0806], p: [.4313, .1855] } }, patches: {} },
    ],
    faceCells: { eyes: [[0, .1132, .3196, 1], [.5022, 0, .8109, 1]], mouth: [[.3283, .3019, .4935, 1], [.8196, .2642, .9913, 1]] },
  },
};

const COLUMNS = 12, ROWS = 24;
type Affine = [number, number, number, number, number, number]; // x' = a x + c y + e, y' = b x + d y + f
type Pose = { r: number; tx: number; ty: number; sx: number; sy: number };

function weights(frame: FrameRig, aspect: number, geometry: THREE.BufferGeometry): Float32Array {
  const position = geometry.getAttribute("position"), out = new Float32Array(position.count * BONES.length);
  for (let i = 0; i < position.count; i++) {
    const u = position.getX(i) / aspect + .5, v = position.getY(i);
    let remaining = 1;
    for (const bone of PRIORITY) {
      const { c, r } = frame.bones[bone], d = Math.hypot((u - c[0]) / r[0], (v - c[1]) / r[1]);
      const claim = remaining * (1 - THREE.MathUtils.smoothstep(d, .7, 1.05));
      out[i * BONES.length + BONES.indexOf(bone)] = claim; remaining -= claim;
    }
  }
  return out;
}

const textures = new Map<string, Promise<THREE.Texture>>();
function loadTexture(file: string): Promise<THREE.Texture> {
  if (!/^[\w-]+$/.test(file)) return Promise.reject(new Error(`Invalid texture: ${file}`));
  if (!textures.has(file)) textures.set(file, new THREE.TextureLoader().loadAsync(assetUrl(`assets/abraxas/sprites/${file}.webp`)).then(texture => {
    texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4; return texture;
  }));
  return textures.get(file)!;
}

/** Loads the body atlas and the face patches of a rigged character. */
export async function loadRigTextures(key: string): Promise<[THREE.Texture, THREE.Texture]> {
  const rig = RIGS[key], sprite = SPRITES[key];
  if (!rig || !sprite) throw new Error(`Unknown rig: ${key}`);
  return Promise.all([loadTexture(sprite.file), loadTexture(rig.face)]);
}

export class RigFigure {
  readonly object = new THREE.Group();
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  tilt = 0;
  hop = 0;
  crouch = 1;
  private readonly flip = new THREE.Group();
  private readonly rig: Rig;
  private readonly height: number;
  private readonly aspect: number;
  private readonly geometries: THREE.BufferGeometry[];
  private readonly rest: Float32Array[];
  private readonly weights: Float32Array[];
  private readonly patches: { eyes: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; mouth: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> };
  private state: FigureState = "idle";
  private time = Math.random() * 10;
  private pace = 1;
  private frame = 0;
  private nextBlink = 2 + Math.random() * 2;
  private readonly matrices = new Map<BoneName, Affine>();
  private rootMatrix: Affine = [1, 0, 0, 1, 0, 0];

  constructor(readonly key: string, body: THREE.Texture, face: THREE.Texture) {
    const rig = RIGS[key], sprite = SPRITES[key];
    if (!rig || !sprite) throw new Error(`Unknown rig: ${key}`);
    this.rig = rig; this.height = sprite.height; this.aspect = sprite.aspect;
    // Geometry lives in card units (height 1, width = aspect) and the mesh is scaled to the world height.
    this.geometries = rig.frames.map((_, index) => {
      const geometry = new THREE.PlaneGeometry(this.aspect, 1, COLUMNS, ROWS).translate(0, .5, 0);
      const uv = geometry.getAttribute("uv") as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setX(i, (index + uv.getX(i)) / 3);
      return geometry;
    });
    this.rest = this.geometries.map(geometry => (geometry.getAttribute("position").array as Float32Array).slice());
    this.weights = rig.frames.map((frame, index) => weights(frame, this.aspect, this.geometries[index]!));
    const material = new THREE.MeshBasicMaterial({ map: body, alphaTest: .4, toneMapped: false, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(this.geometries[0]!, material);
    this.mesh.name = `sprite-${key}`; this.mesh.scale.setScalar(this.height); this.mesh.frustumCulled = false;
    const patch = () => {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: face, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
      mesh.visible = false; mesh.renderOrder = 1; mesh.frustumCulled = false; mesh.scale.setScalar(this.height); return mesh;
    };
    this.patches = { eyes: patch(), mouth: patch() };
    this.flip.add(this.mesh, this.patches.eyes, this.patches.mouth);
    this.object.add(this.flip);
  }

  play(state: FigureState): void { this.state = state; }

  setPace(pace: number): void { this.pace = THREE.MathUtils.clamp(pace, .3, 2); }

  update(dt: number): void {
    this.time += dt;
    const facing = this.object.parent?.rotation.y ?? 0, view = pickView(facing);
    this.object.rotation.y = view.yaw;
    this.flip.scale.x = view.mirrored ? -1 : 1;
    if (view.frame !== this.frame) { this.frame = view.frame; this.mesh.geometry = this.geometries[view.frame]!; }
    this.pose();
    this.deform();
    this.face();
  }

  // Bone poses in card units for the current state. Rotations are in radians, counter-clockwise on screen.
  private pose(): void {
    const t = this.time, pose = (r = 0, tx = 0, ty = 0, sx = 1, sy = 1): Pose => ({ r, tx, ty, sx, sy });
    const poses = new Map<BoneName, Pose>();
    const twitch = Math.exp(-(t % 3.7) * 9) * .35, breathe = Math.sin(t * 2.2);
    let root = pose(this.tilt, 0, this.hop);
    if (this.state === "walk") {
      const stride = t * 11 * this.pace, s = Math.sin(stride);
      root = pose(this.tilt, 0, this.hop + Math.abs(s) * .03);
      poses.set("body", pose(s * .05, 0, 0, 1 - Math.cos(stride * 2) * .01, 1 + Math.cos(stride * 2) * .02));
      poses.set("head", pose(-s * .035));
      poses.set("earL", pose(Math.sin(stride - .7) * .14)); poses.set("earR", pose(Math.sin(stride - .7) * .14));
      poses.set("tail", pose(Math.sin(stride * .5 - 1) * .22));
      poses.set("legL", pose(0, 0, Math.max(0, s) * .035)); poses.set("legR", pose(0, 0, Math.max(0, -s) * .035));
    } else if (this.state === "talk") {
      poses.set("body", pose(0, 0, 0, 1, 1 + breathe * .012));
      poses.set("head", pose(.04 + Math.sin(t * 7) * .045));
      poses.set("earL", pose(.1 + twitch)); poses.set("earR", pose(-.1));
      poses.set("tail", pose(Math.sin(t * 2.4) * .14));
    } else if (this.state === "react") {
      const bounce = Math.abs(Math.sin(t * 9));
      root = pose(this.tilt, 0, this.hop + bounce * .07);
      poses.set("body", pose(0, 0, 0, 1 + (1 - bounce) * .04, 1 - (1 - bounce) * .05));
      poses.set("head", pose(Math.sin(t * 9) * .08));
      poses.set("earL", pose(.22)); poses.set("earR", pose(-.22));
      poses.set("tail", pose(Math.sin(t * 18) * .35));
    } else {
      poses.set("body", pose(0, 0, 0, 1 - breathe * .008, 1 + breathe * .016));
      poses.set("head", pose(Math.sin(t * 1.1) * .035));
      poses.set("earL", pose(Math.sin(t * 1.7) * .04 + twitch)); poses.set("earR", pose(Math.sin(t * 1.7 + 1) * .04));
      poses.set("tail", pose(Math.sin(t * 1.5) * .1));
    }
    // Squash and crouch scale the whole puppet from its feet.
    root.sy *= this.crouch;
    const frame = this.rig.frames[this.frame]!;
    const card = ([u, v]: readonly [number, number]) => [(u - .5) * this.aspect, v] as const;
    const local = (p: Pose, [px, py]: readonly [number, number]): Affine => {
      const cos = Math.cos(p.r), sin = Math.sin(p.r);
      const a = cos * p.sx, b = sin * p.sx, c = -sin * p.sy, d = cos * p.sy;
      return [a, b, c, d, px + p.tx - (a * px + c * py), py + p.ty - (b * px + d * py)];
    };
    const multiply = (m: Affine, n: Affine): Affine => [
      m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
      m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
    ];
    const rootMatrix = local(root, [0, 0]);
    this.matrices.clear();
    for (const bone of BONES) {
      const parent = PARENT[bone], base = parent ? this.matrices.get(parent)! : rootMatrix;
      this.matrices.set(bone, multiply(base, local(poses.get(bone) ?? pose(), card(frame.bones[bone].p))));
    }
    this.rootMatrix = rootMatrix;
  }

  private deform(): void {
    const geometry = this.mesh.geometry, rest = this.rest[this.frame]!, weights = this.weights[this.frame]!;
    const position = geometry.getAttribute("position") as THREE.BufferAttribute, array = position.array as Float32Array;
    const bones = BONES.map(bone => this.matrices.get(bone)!), root = this.rootMatrix, n = BONES.length;
    for (let i = 0, count = position.count; i < count; i++) {
      const x = rest[i * 3]!, y = rest[i * 3 + 1]!;
      let left = 1, ox = 0, oy = 0;
      for (let b = 0; b < n; b++) {
        const w = weights[i * n + b]!; if (!w) continue;
        const m = bones[b]!; ox += w * (m[0] * x + m[2] * y + m[4]); oy += w * (m[1] * x + m[3] * y + m[5]); left -= w;
      }
      if (left > 0) { ox += left * (root[0] * x + root[2] * y + root[4]); oy += left * (root[1] * x + root[3] * y + root[5]); }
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
    const position = mesh.geometry.getAttribute("position") as THREE.BufferAttribute, uv = mesh.geometry.getAttribute("uv") as THREE.BufferAttribute;
    // PlaneGeometry corners: top-left, top-right, bottom-left, bottom-right.
    const corners = [[rect![0], rect![3]], [rect![2], rect![3]], [rect![0], rect![1]], [rect![2], rect![1]]] as const;
    corners.forEach(([u, v], i) => {
      const x = (u - .5) * this.aspect, y = v;
      position.setXYZ(i, m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5], .004);
    });
    uv.setXY(0, cell![0], cell![3]); uv.setXY(1, cell![2], cell![3]); uv.setXY(2, cell![0], cell![1]); uv.setXY(3, cell![2], cell![1]);
    position.needsUpdate = true; uv.needsUpdate = true;
  }
}
