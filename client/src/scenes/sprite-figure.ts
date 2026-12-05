import * as THREE from "three";
import { assetUrl } from "../asset-url";

/**
 * Painted character cutouts (assets/source/concepts/characters-v2) drawn as camera-facing cards.
 * Each atlas holds three frames left to right: front, three-quarter (looking toward image-left) and back.
 * `height` is the card height in world units; `aspect` is one frame's width over its height.
 */
export const SPRITES: Record<string, { file: string; height: number; aspect: number }> = {
  player: { file: "player", height: .7, aspect: .6656 },
  "char-a": { file: "sola", height: .82, aspect: .6906 },
  "char-b": { file: "pomu", height: .74, aspect: .7375 },
  "char-c": { file: "selen", height: .8, aspect: .625 },
  "char-d": { file: "tors", height: .74, aspect: .7719 },
  "resident-postman": { file: "wisp", height: .62, aspect: .8625 },
  "resident-stage": { file: "garland", height: .72, aspect: .7688 },
  "resident-tasting": { file: "hearth", height: .7, aspect: .7156 },
  "resident-books": { file: "archive", height: .72, aspect: .675 },
  "resident-workshop": { file: "anvil", height: .7, aspect: .7469 },
  "resident-fisher": { file: "shore", height: .7, aspect: .7937 },
  "resident-merchant": { file: "drifter", height: .7, aspect: .7719 },
  "resident-villager-a": { file: "little-a", height: .56, aspect: .9187 },
  "resident-villager-b": { file: "little-b", height: .58, aspect: .6469 },
  demi: { file: "demi", height: .4, aspect: .7531 },
};

// The fixed village camera sits on the +x+z diagonal.
const CAMERA_YAW = Math.PI / 4;
// The camera looks down 35°, so an upright card shows only cos(35°) of its height. Narrowing the card by the
// same factor keeps the painted proportions on screen (and the on-screen height the layout expects).
export const CARD_NARROW = Math.cos(THREE.MathUtils.degToRad(35));
const FRONT = 0, SIDE = 1, BACK = 2;
const textures = new Map<string, THREE.Texture>();

/** Loads (once) the atlas for a sprite key. Resolves when the image is ready, so the first frame never shows a blank card. */
export function loadSpriteTexture(key: string): Promise<THREE.Texture> {
  const file = SPRITES[key]?.file;
  if (!file || !/^[\w-]+$/.test(file)) return Promise.reject(new Error(`Invalid sprite: ${key}`));
  const cached = textures.get(file);
  if (cached) return Promise.resolve(cached);
  return new THREE.TextureLoader().loadAsync(assetUrl(`assets/abraxas/sprites/${file}.webp`)).then(texture => {
    texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4;
    textures.set(file, texture); return texture;
  });
}

export type FigureState = "idle" | "walk" | "talk" | "react";

/**
 * Which painted view to show for an owner turned `facing` radians: the card yaw that faces the camera,
 * the frame (0 front, 1 three-quarter, 2 back) and whether the three-quarter view is mirrored.
 */
export function pickView(facing: number): { yaw: number; frame: number; mirrored: boolean } {
  const relative = Math.atan2(Math.sin(facing - CAMERA_YAW), Math.cos(facing - CAMERA_YAW)), turn = Math.abs(relative);
  // relative > 0 means the owner looks toward screen-right; the painted three-quarter view looks left, so it is mirrored.
  const frame = turn < .3 * Math.PI ? FRONT : turn > .7 * Math.PI ? BACK : SIDE;
  return { yaw: CAMERA_YAW - facing, frame, mirrored: frame === SIDE && relative > 0 };
}

/** One painted character. Put `object` under the group the game moves and turns; the card keeps facing the camera. */
export class SpriteFigure {
  readonly object = new THREE.Group();
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  /** Extra screen tilt (radians) and hop (world units) a caller can add, such as Demi's gestures. */
  tilt = 0;
  hop = 0;
  /** 1 keeps the full height; Demi sits a little lower. */
  crouch = 1;
  private state: FigureState = "idle";
  private time = Math.random() * 10;
  private pace = 1;
  private frame = -1;
  private mirrored = false;

  constructor(readonly key: string, texture: THREE.Texture = new THREE.Texture()) {
    const sprite = SPRITES[key];
    if (!sprite) throw new Error(`Unknown sprite: ${key}`);
    const geometry = new THREE.PlaneGeometry(sprite.height * sprite.aspect, sprite.height).translate(0, sprite.height / 2, 0);
    // Painted colors are final: no scene lighting or tone mapping on top, and alpha-tested edges so cards sort like solid meshes.
    const material = new THREE.MeshBasicMaterial({ map: texture, alphaTest: .4, toneMapped: false, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.name = `sprite-${key}`;
    // A card without its painting yet stays hidden instead of drawing a blank square.
    this.mesh.visible = !!texture.image;
    this.object.add(this.mesh);
    this.setFrame(FRONT, false);
  }

  set texture(texture: THREE.Texture) { this.mesh.material.map = texture; this.mesh.material.needsUpdate = true; this.mesh.visible = !!texture.image; }

  play(state: FigureState): void { this.state = state; }

  /** Walk cadence relative to normal walking speed. */
  setPace(pace: number): void { this.pace = THREE.MathUtils.clamp(pace, .3, 2); }

  update(dt: number): void {
    this.time += dt;
    // Turn the card toward the camera whatever way the owner faces, and pick the painted view that matches that facing.
    const view = pickView(this.object.parent?.rotation.y ?? 0);
    this.object.rotation.y = view.yaw;
    this.setFrame(view.frame, view.mirrored);

    const t = this.time, mesh = this.mesh;
    let bob = 0, sway = 0, stretch = 1;
    if (this.state === "walk") {
      const stride = t * 11 * this.pace;
      bob = Math.abs(Math.sin(stride)) * .035; sway = Math.sin(stride) * .06; stretch = 1 + Math.cos(stride * 2) * .02;
    } else if (this.state === "talk" || this.state === "react") {
      stretch = 1 + Math.abs(Math.sin(t * 8)) * .035; sway = Math.sin(t * 4) * .03;
    } else {
      stretch = 1 + Math.sin(t * 2.2) * .014;
    }
    mesh.position.y = bob + this.hop;
    mesh.rotation.z = sway + this.tilt;
    mesh.scale.set(CARD_NARROW / Math.sqrt(stretch), stretch * this.crouch, 1);
  }

  private setFrame(frame: number, mirrored: boolean): void {
    if (frame === SIDE ? frame === this.frame && mirrored === this.mirrored : frame === this.frame) return;
    this.frame = frame; this.mirrored = frame === SIDE && mirrored;
    const uv = this.mesh.geometry.getAttribute("uv") as THREE.BufferAttribute;
    // PlaneGeometry corners: top-left, top-right, bottom-left, bottom-right.
    const left = frame / 3, right = (frame + 1) / 3, [a, b] = this.mirrored ? [right, left] : [left, right];
    uv.setXY(0, a, 1); uv.setXY(1, b, 1); uv.setXY(2, a, 0); uv.setXY(3, b, 0);
    uv.needsUpdate = true;
  }
}
