import * as THREE from "three";
import { assetUrl } from "../asset-url";
import { FigureRig } from "./figure-rig";
import type { Accent } from "./return-gesture";
import { FaceLight, lightFigureMaterial } from "./figure-light";
import { SHADOW_ONLY_LAYER, SUN_DIRECTION } from "./light-rig";
import { angleBetween, turnToward } from "./motion";

/**
 * Camera-matched (35 deg) painted character cutouts (assets/source/concepts/characters-v3) drawn as camera-facing cards.
 * Each atlas holds three equal columns (front, three-quarter looking toward image-left, back) or, with `cols: 5`, five for eight
 * directions (front, front three-quarter, side, back three-quarter, back). In every
 * cell the feet are centred and stand on one line (assets/source/concepts/characters-v3/build_cards.py), so a
 * card stays put when it changes view or mirrors. The rows below are printed by that script.
 * `height` is the card height in world units; `aspect` is one cell's width over its height.
 * A walker has a standing row, four steps and, for Demi, a seated row. `sole` is the share of
 * a cell's height under the line the figure stands on (a foot stepping toward the camera lands below that line).
 */
export const SPRITES: Record<string, { file: string; height: number; aspect: number; cols?: 3 | 5; gestures?: boolean; walk?: { sole: number }; seated?: boolean }> = {
  player: { file: "player", height: .884, aspect: .6533, cols: 5, gestures: true, walk: { sole: .0367 } },
  "char-a": { file: "sola", height: 1.054, aspect: .7964, cols: 5, gestures: true },
  "char-b": { file: "pomu", height: .893, aspect: .9805, cols: 5, gestures: true },
  "char-c": { file: "selen", height: .900, aspect: .8889, cols: 5, gestures: true },
  "char-d": { file: "tors", height: .928, aspect: .9097, cols: 5, gestures: true },
  "resident-postman": { file: "wisp", height: .731, aspect: .8783, cols: 5 },
  "resident-stage": { file: "garland", height: .701, aspect: .8468, cols: 5, gestures: true },
  "resident-tasting": { file: "hearth", height: .696, aspect: .7737, cols: 5, gestures: true },
  "resident-books": { file: "archive", height: .764, aspect: .8699, cols: 5 },
  "resident-workshop": { file: "anvil", height: .686, aspect: .9314, cols: 5 },
  "resident-fisher": { file: "shore", height: .718, aspect: .9172, cols: 5 },
  "resident-merchant": { file: "drifter", height: .716, aspect: 1.1349, cols: 5 },
  "resident-villager-a": { file: "little-a", height: .626, aspect: .9912, cols: 5 },
  "resident-villager-b": { file: "little-b", height: .66, aspect: .6747, cols: 5 },
  demi: { file: "demi", height: .516, aspect: 1.2113, cols: 5, walk: { sole: .0516 }, seated: true },
};

// The fixed village camera sits on the +x+z diagonal.
const CAMERA_YAW = Math.PI / 4;
// A card faces the camera, so the sun sees it nearly edge-on and its own shadow is a sliver. A twin turned to the sun
// casts the figure's silhouette instead, like the buildings beside it.
const SUN_YAW = Math.atan2(SUN_DIRECTION.x, SUN_DIRECTION.z);
// The camera looks down 35°, so an upright card shows only cos(35°) of its height. Narrowing the card by the
// same factor keeps the painted proportions on screen (and the on-screen height the layout expects).
export const CARD_NARROW = Math.cos(THREE.MathUtils.degToRad(35));
const FRONT = 0, SIDE = 1, BACK = 2;
const STAND = 0, WALK_FRAMES = 4;
const GESTURES = { sleep: 0, awake: 1, rising: 2, wish: 3, offer: 4 } as const;
export type StoryPose = keyof typeof GESTURES;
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

export type FigureState = "idle" | "walk" | "talk";

const LEAN = .045;
const FRONT_EDGE = .3 * Math.PI, BACK_EDGE = .7 * Math.PI, EDGE_HOLD = .04 * Math.PI;
const EDGES_8 = [.125 * Math.PI, .375 * Math.PI, .625 * Math.PI, .875 * Math.PI] as const;
const HOLD_8 = .03 * Math.PI;
// A new view stays for at least this long, and the card takes one small step as it turns.
const VIEW_REST = .05, STEP_SECONDS = .16, STEP_HOP = .012;
// A step bounces the card by this share of its height and rocks it side to side; a start or stop squashes it for a moment.
const BOUNCE = .029, WADDLE = .026, JOLT = .018;
// Distance between consecutive planted feet in the four-pose cycle.
export const FOOT_SPACING = Math.PI * 1.4 / 11;
const reducedMotion = (): boolean => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/**
 * Painted view for a facing relative to the camera, in radians with 0 toward the camera.
 * Supports 3-column (front, three-quarter, back) and 5-column (8-direction: front, front 3/4, side, back 3/4, back) atlases.
 * The view on show holds a little past each boundary, so a heading that wobbles on one does not flip the card back and forth.
 */
export function pickView(relative: number, current: number, cols: 3 | 5 = 3): number {
  const turn = Math.abs(relative);
  if (cols === 5) {
    for (let i = 0; i < EDGES_8.length; i++) {
      const hold = current === i ? HOLD_8 : current === i + 1 ? -HOLD_8 : 0;
      if (turn < EDGES_8[i]! + hold) return i;
    }
    return 4;
  }
  const front = current === FRONT ? FRONT_EDGE + EDGE_HOLD : FRONT_EDGE - EDGE_HOLD;
  const back = current === BACK ? BACK_EDGE - EDGE_HOLD : BACK_EDGE + EDGE_HOLD;
  return turn < front ? FRONT : turn > back ? BACK : SIDE;
}

/**
 * Screen tilt (radians, positive is counter-clockwise) from where the card is going or listening.
 * `heading` and `attention` are -1..1 with positive toward screen-right; the top of the card leans toward both.
 */
export function leanTilt(heading: number, attention: number): number {
  return -(THREE.MathUtils.clamp(heading, -1, 1) + THREE.MathUtils.clamp(attention, -1, 1)) * LEAN;
}

/** Which side of the screen a ground offset falls on, -1 left .. 1 right (the camera's right runs along +x, -z). */
export function screenSide(dx: number, dz: number): number { return THREE.MathUtils.clamp((dx - dz) / 2, -1, 1); }

/** One painted character. Put `object` under the group the game moves and turns; the card keeps facing the camera. */
export class SpriteFigure {
  readonly object = new THREE.Group();
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  /** Draws nothing on screen: the same card turned to the sun, seen only by the sun's shadow camera. */
  readonly shadow: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  /** Extra screen tilt (radians) and hop (world units) a caller can add, such as Demi's gestures. */
  tilt = 0;
  hop = 0;
  seated = false;
  gesture: StoryPose | null = null;
  accent?: Accent;
  /** The hand, lens or antler in a closing line must stay in the same painted view. */
  keepsake?: { right: boolean; raised: boolean };
  private showingGesture = false;
  private readonly columns: number;
  private state: FigureState = "idle";
  private time = Math.random() * 10;
  private stride = 0;
  private pace = 1;
  private travel?: number;
  private gait = 0;
  private readonly rig: FigureRig;
  private readonly face = new FaceLight();
  private frame = -1;
  private mirrored = false;
  /** Atlas row on show: 0 standing, 1..4 the walk cycle. */
  private pose = STAND;
  private readonly cols: 3 | 5;
  private readonly rows: number;
  /** Screen side of whoever this card is listening to or talking with: -1 left .. 1 right, 0 for nobody. */
  private attention = 0;
  private attentionNow = 0;
  /** Seconds since the painted view last changed while on show. */
  private sinceView = Infinity;
  private placed = false;
  /** The facing the painted view follows: it turns toward the owner's facing instead of jumping to it. */
  private viewFacing = 0;
  private heading = 0;
  private talkAmount = 0;
  private speakingFor = 0;
  private jolt = 0;
  private wasWalking = false;
  private readonly shell = { value: -1 };
  private readonly height: number;

  constructor(readonly key: string, texture: THREE.Texture = new THREE.Texture()) {
    const sprite = SPRITES[key];
    if (!sprite) throw new Error(`Unknown sprite: ${key}`);
    this.cols = sprite.cols ?? 3; this.height = sprite.height;
    this.columns = this.cols + (sprite.gestures ? 1 : 0);
    this.rows = sprite.walk ? 1 + WALK_FRAMES + (sprite.seated ? 1 : 0) : 1;
    const segments = sprite.walk || key.startsWith("char-") ? 16 : 8;
    const geometry = new THREE.PlaneGeometry(sprite.height * sprite.aspect, sprite.height, segments, segments).translate(0, sprite.height * (.5 - (sprite.walk?.sole ?? 0)), 0);
    this.rig = new FigureRig(key, geometry, sprite.walk?.sole ?? 0);
    // Painted colors are final: no scene lighting or tone mapping on top, and alpha-tested edges so cards sort like solid meshes.
    // The chapter tint, rim and foot bounce come from the shared figure light (see figure-light.ts), not from scene lights.
    // Alpha to coverage gives the cut-out edge the same multisample anti-aliasing as the meshes around it.
    const material = new THREE.MeshBasicMaterial({ map: texture, alphaTest: .4, alphaToCoverage: true, toneMapped: false, side: THREE.DoubleSide });
    lightFigureMaterial(material, this.columns, this.rows, this.shell, this.face);
    if (key === "char-d" || key === "resident-books") material.color.setRGB(1.15, 1.32, 1.38);
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.name = `sprite-${key}`;
    // A card without its painting yet stays hidden instead of drawing a blank square.
    this.mesh.visible = !!texture.image;
    this.object.add(this.mesh);
    // It shares the card's geometry, so it follows the shown view, mirroring, walk frame, hop and tilt.
    this.shadow = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map: texture, alphaTest: .4, side: THREE.DoubleSide }));
    this.shadow.name = `sprite-shadow-${key}`; this.shadow.castShadow = true; this.shadow.layers.set(SHADOW_ONLY_LAYER);
    this.shadow.rotation.y = SUN_YAW - CAMERA_YAW;
    this.mesh.add(this.shadow);
    this.setFrame(FRONT, false, STAND);
  }

  get atlasRow(): number { return this.pose; }
  get atlasColumn(): number { return this.showingGesture ? this.columns - 1 : this.frame; }
  get flipped(): boolean { return this.mirrored; }
  get standingHeight(): number { return this.height * (1 - (SPRITES[this.key]?.walk?.sole ?? 0)); }

  set texture(texture: THREE.Texture) {
    for (const material of [this.mesh.material, this.shadow.material]) { material.map = texture; material.needsUpdate = true; }
    this.mesh.visible = !!texture.image;
  }

  play(state: FigureState): void {
    if (state !== this.state) this.speakingFor = 0;
    this.state = state;
  }

  /** Use the actual path length this frame. A slide along a wall still plants a foot on the sound cue. */
  move(distance: number): void { this.travel = (this.travel ?? 0) + distance; }

  /** Walk cadence relative to normal walking speed. */
  setPace(pace: number): void { this.pace = THREE.MathUtils.clamp(pace, .3, 2); }

  /**
   * Which screen side the card is listening to: -1 left .. 1 right, 0 for nobody. The game sets it from who is in the
   * conversation; it never depends on the choices on screen, so no card is singled out while a choice is open.
   */
  attend(side: number): void { this.attention = THREE.MathUtils.clamp(side, -1, 1); }

  update(dt: number): void {
    this.time += dt; this.sinceView += dt;
    const still = reducedMotion();
    // Turn the card toward the camera whatever way the owner faces, and pick the painted view that matches that facing.
    const facing = this.object.parent?.rotation.y ?? 0;
    this.object.rotation.y = CAMERA_YAW - facing;
    // The owner may face a new way in one frame; the painted view turns through the views in between.
    // The little spirits' eyes sit very low on their cheeks and disappear in profile.
    // Turn the painting toward us during their line. The rig still leans toward the listener.
    const headOn = this.state === "talk" && this.key.startsWith("resident-villager-");
    const heading = headOn ? CAMERA_YAW : facing;
    this.viewFacing = !this.placed || still ? heading : turnToward(this.viewFacing, heading, dt);
    const relative = angleBetween(CAMERA_YAW, this.viewFacing);
    // relative > 0 means the owner looks toward screen-right; painted side/three-quarter views look left, so they are mirrored.
    let view = pickView(relative, this.frame, this.cols), mirrored = view > 0 && view < this.cols - 1 && relative > 0;
    if (this.keepsake) { view = 1; mirrored = this.keepsake.right; }
    const turned = view !== this.frame || mirrored !== this.mirrored;
    if (turned && this.placed && !still && !this.keepsake && this.sinceView < VIEW_REST) { view = this.frame; mirrored = this.mirrored; }
    // A card that just appeared does not step; one already on show does.
    else if (turned && this.placed) this.sinceView = 0;
    this.placed = true;

    // The child and dog have a painted walk cycle. The four guests step
    // with the joints of the relief, using a stride fitted to each body.
    const t = this.time, mesh = this.mesh, walking = this.state === "walk";
    if (walking !== this.wasWalking) { this.jolt = 1; this.wasWalking = walking; }
    this.jolt *= Math.exp(-12 * dt);
    const stepLength = this.rig.gait?.stride ?? (this.key === "demi" ? FOOT_SPACING / 1.2 : FOOT_SPACING);
    const delta = this.travel === undefined ? dt * 11 * this.pace : Math.PI * this.travel / stepLength;
    this.stride = walking ? (this.stride + delta) % (Math.PI * 2) : 0;
    this.travel = undefined;
    this.gait += ((walking ? 1 : 0) - this.gait) * (1 - Math.exp(-dt * 19));
    const stride = this.stride;
    const stepping = walking && !still && this.rows > 1;
    const seated = !walking && this.seated && this.rows > 1 + WALK_FRAMES;
    const gesture = this.key === "player" && !walking ? this.gesture : null;
    if (gesture) { view = FRONT; mirrored = false; this.viewFacing = CAMERA_YAW; }
    if (this.state === "talk") this.speakingFor += dt;
    // One short illustrative beat after turning into the three-quarter view.
    // The regular view returns immediately when voice stops, including all choices.
    const acting = this.keepsake ? this.keepsake.raised : !still && this.columns > this.cols && this.rows === 1 && view === 1 && this.sinceView > .065
      && this.speakingFor > .12 && this.speakingFor < 1.44;
    if (this.key === "player" && (gesture === "rising" || (this.showingGesture && !gesture))) this.jolt = .65;
    if (seated !== (this.pose > WALK_FRAMES)) this.jolt = .52;
    this.setFrame(view, mirrored, gesture ? GESTURES[gesture] : seated ? this.rows - 1 : stepping ? 1 + Math.round(stride / (Math.PI / 2)) % WALK_FRAMES : STAND, !!gesture || acting);
    this.shell.value = this.key === "player" && view >= this.cols - 2 ? (still ? 0 : t * 2.2) : -1;
    const accent = still || walking ? undefined : this.accent;
    this.face.update(gesture ? "player-" + gesture : seated ? "demi-seated" : this.key, acting ? this.columns - 1 : view, t, still, stepping, accent?.blink);
    if (this.key === "player") this.face.heart(view, gesture, t, still);
    this.talkAmount = still ? 0 : THREE.MathUtils.damp(this.talkAmount, this.state === "talk" ? 1 : 0, 16, dt);
    let lift = 0, sway = 0, breath = 1, lean = 0;
    if (!still) {
      if (this.sinceView < STEP_SECONDS) lift += Math.sin(Math.PI * this.sinceView / STEP_SECONDS) * STEP_HOP;
      const step = Math.sin(stride) ** 2;
      if (walking) {
        // Up at the passing frames, down at the contact frames, rocking once per two steps.
        lift += step * (stepping ? BOUNCE * this.height : (this.rig.gait?.rise ?? .06) * .5);
        sway = Math.sin(stride) * WADDLE;
        if (stepping) breath = 1 + (step - .5) * .03;
      } else {
        // A high, measured breath for Sola, a spring for Pomu, a curious tilt for Selen and weight for Tors.
        const speech = this.talkAmount;
        breath = 1 + Math.sin(t * 1.9) * .016; sway = Math.sin(t * .55) * Math.sin(t * .23 + 1.3) * .02;
        switch (this.key) {
          case "char-a": breath = 1 + Math.sin(t * 1.45) * .016 - speech * .013 * Math.sin(t * 4); break;
          case "char-b": lift += (.012 + .024 * speech) * Math.max(0, Math.sin(t * 3.7)) ** 2; break;
          case "char-c": sway += Math.sin(t * 1.8) * (.023 + .026 * speech); break;
          case "char-d": breath = 1 + Math.sin(t * 1.2) * .01 - speech * .022 * Math.sin(t * 3.2) ** 2; sway *= .4; break;
          case "resident-postman": lift += .024 * (1 + Math.sin(t * 2.8)); break;
        }
      }
      if (this.talkAmount > .001) {
        // Speech bounces in bursts rather than on a metronome.
        const burst = .55 + .45 * Math.sin(t * 2.3 + 1);
        lift += Math.abs(Math.sin(t * 7)) * .012 * burst * this.talkAmount; sway += (Math.sin(t * 3.5) * .6 + Math.sin(t * 5.3 + 2) * .4) * .02 * this.talkAmount;
      }
      breath -= this.jolt * JOLT;
      // Lean into the walk toward the side of the screen the card is moving to, and toward whoever it is talking with.
      this.heading = THREE.MathUtils.damp(this.heading, walking ? Math.sin(relative) : 0, 10, dt);
      this.attentionNow = THREE.MathUtils.damp(this.attentionNow, this.attention, 6, dt);
      lean = leanTilt(this.heading, this.attentionNow);
    }
    const turn = THREE.MathUtils.clamp(angleBetween(this.viewFacing, facing), -.75, .75);
    this.rig.pose(view, mirrored, t, stride, this.gait, this.talkAmount, this.attentionNow, turn, still, seated, accent);
    if (walking && !still) this.rig.plant(stride, relative, this.gait, lift);
    mesh.position.y = still ? 0 : lift + this.hop;
    mesh.rotation.z = still ? 0 : sway + lean + this.tilt;
    mesh.scale.set(CARD_NARROW, breath, 1);
  }

  private setFrame(frame: number, mirrored: boolean, pose: number, gesture = false): void {
    mirrored = frame > 0 && frame < this.cols - 1 && mirrored;
    if (frame === this.frame && mirrored === this.mirrored && pose === this.pose && gesture === this.showingGesture) return;
    this.showingGesture = gesture;
    this.frame = frame; this.mirrored = mirrored; this.pose = pose;
    const uv = this.mesh.geometry.getAttribute("uv") as THREE.BufferAttribute;
    // Atlas row 0 is at the top of the image.
    const column = gesture ? this.columns - 1 : frame;
    const left = column / this.columns, right = (column + 1) / this.columns, [a, b] = mirrored ? [right, left] : [left, right];
    const top = 1 - pose / this.rows, bottom = 1 - (pose + 1) / this.rows;
    const n = this.mesh.geometry.parameters.widthSegments;
    for (let y = 0; y <= n; y++) for (let x = 0; x <= n; x++) {
      uv.setXY(y * (n + 1) + x, a + (b - a) * x / n, top + (bottom - top) * y / n);
    }
    uv.needsUpdate = true;
  }
}
