import * as THREE from "three";
import type { GLTF, GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { step, walkable } from "../core/world/move";
import { findPath, findPathVia, followPath } from "../core/world/autowalk";
import { arrivalPace, paceToward, pathLength, smoothDamp } from "./motion";
import { DEMI_FOLLOW, DEMI_RESTED, pickDemiSpot, stepDemiPlay, tapDemi, type DemiPlay, type DemiSpot } from "../core/world/demi-play";
import { nearest, targetDistance } from "../core/world/nearby";
import type { Bounds, Collider, Vec2 } from "../core/world/types";
import { translations } from "../content";
import { DreamEffects } from "./dream-effects";
import { Nature } from "./nature";
import { POMU_HEARTH, Sanctuary } from "./sanctuary";
import { LightRig } from "./light-rig";
import { courtView, dialogueView, lakesideView, landmarkView, TITLE_PITCH, titleView } from "./feedback";
import type { MokaView } from "../core/moka-errand";
import { MokaProps } from "./moka-props";
import { ResidentProps } from "./resident-props";
import type { ResidentView } from "../core/residents";
import quest from "../../../content/quests/moka-errand.json";
import { Demi, flankSpot, nameHalo, nameInLight, type DemiMode } from "./demi";
import { firstBell } from "./turn-tors";
import { BlobShadows } from "./blob-shadows";
import { measureQuiet, setAmbience, setMeasureQuiet, sfx } from "../ui/sfx";
import { STONE_YARD_ZONES, surfaceAt, type FootingMap } from "./footing";
import { assetUrl } from "../asset-url";
import { QualityGovernor, QUALITY_STEPS } from "./quality";
import { createDestinationRing, createTapRing, destinationFade, setDestinationFade, updateTapRing } from "./tap-ring";
import { MoteBursts, Pops } from "./juice";
import { screenSide, SPRITES } from "./sprite-figure";
import { createModelLoader, getActorModel, preloadActorModels } from "./actor-models";
import { TurnFigure, PLAYER_STRIDE } from "./turn-figure";
import { GateLight, type GateMoment } from "./gate-light";
import { LakeCrossing } from "./lake-crossing";
import { FIGURE_LIGHT } from "./figure-light";
import type { PathSpec } from "./path-field";
import { LightFlower } from "./light-flower";
import { ReadingLight } from "./reading-light";
import { GROUND_COVER, GroundCover } from "./ground-cover";

// Characters nearer the camera than this many others are posed every frame.
const FULL_RATE = 12;
// All three marks lie on the same entrance path. No answer changes the walk or the dog's gaze.
const OPENING_STOPS = {
  wisp: { x: 4.75, z: 8.23 },
  fork: { x: 3, z: 5.2 },
  slate: { x: 1.45, z: 2.51 },
};
type OpeningStop = keyof typeof OPENING_STOPS;
const reducedMotion = typeof window !== "undefined" && window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : undefined;

type Placement = Vec2 & { asset: string; rot?: number; scale?: number; zone?: string };
type MapData = { spawn: Vec2; terrain: Placement; bounds: Bounds; zones: Record<string, Vec2>; paths?: PathSpec[]; actors: (Placement & { id: string })[]; props: (Placement & { id: string })[] };
type Asset = { path: string; scale: number; collision: Collider[]; clips?: string[] };
const map = import.meta.glob<{ default: MapData }>("../../../content/world/village.json", { eager: true })["../../../content/world/village.json"]!.default;
const manifest = import.meta.glob<{ default: { assets: Record<string, Asset> } }>("../../../content/assets/manifest.json", { eager: true })["../../../content/assets/manifest.json"]!.default.assets;
// 24px keeps the neutral symbol legible on a mobile screen while staying within the policy range.
const MARKER_SIZE_PX = 24;
const DEMI_ID = "demi";
const DEMI_RUN = 2;
const DEMI_SIDESTEP = .4;
// Decoration only: the dog must never point at something an errand or a choice depends on.
const DEMI_SNIFF_ASSETS = new Set(["bench", "barrel", "log", "bush", "tree-young", "tree-layered", "tree-round", "tree-slender", "rock-large", "rock-small", "well"]);
const COURT = new THREE.Vector3(-.22, 0, .22);
/** Middle of the lake's water. The `lake` zone is the spot on the shore where the player stops. */
export const LAKE_CENTRE = { x: -4.29, z: 11.87 };
const arch = map.props.find(prop => prop.asset === "memory-gate")!;
const GATE_CROWN = new THREE.Vector3(arch.x, 1.9, arch.z);
// Only the title looks closer to eye level. Walking and dialogue keep the village pitch.
const cameraOffset = (pitch: number) => new THREE.Vector3(10, 10 * Math.tan(THREE.MathUtils.degToRad(pitch)) * Math.SQRT2, 10);
const CAMERA_OFFSET = cameraOffset(35);
const GROUND_Y = CAMERA_OFFSET.y / CAMERA_OFFSET.length();
const SCREEN_RIGHT = new THREE.Vector3(Math.SQRT1_2, 0, -Math.SQRT1_2);
const TITLE_OFFSET = cameraOffset(TITLE_PITCH);
const NEARBY_RANGE = .85;
const ERRAND_PROPS = new Set(map.props.filter(p => /^(moka|lumi|echo|or)-/.test(p.id)).map(p => p.id));
const basketStand = map.props.find(p => p.id === "moka-basket-source")!;
const RESIDENT_ACTORS = new Set(["lumi-neighbor-1", "lumi-neighbor-2", "echo-borrower", "or-fisher", "or-merchant"]);

function shown(object: THREE.Object3D): boolean {
  for (let node: THREE.Object3D | null = object; node; node = node.parent) if (!node.visible) return false;
  return true;
}

// Errand walk-ons stand on zones, not in the map's actor list, so their models are named here.
const WALK_ON_ASSET: Record<string, string> = { "lumi-neighbor-1": "resident-villager-a", "lumi-neighbor-2": "resident-villager-b", "echo-borrower": "resident-villager-b", "or-fisher": "resident-fisher", "or-merchant": "resident-merchant" };

// Limit the turn from the camera so a brim, cheek or crescent does not hide the far eye.
const DIALOGUE_TURN: Partial<Record<string, number>> = {
  A: .772, B: .712, C: .813, D: .716, s1j2: .665, v1j2: .69, t1p2: .71, s2j2: .66,
  "lumi-neighbor-1": .525, "lumi-neighbor-2": .56, "echo-borrower": .56,
  "or-fisher": .49, "or-merchant": .74,
};
function dialogueYaw(x: number, z: number, turn = 1.08): number {
  return Math.PI / 4 + THREE.MathUtils.clamp(Math.atan2(x - z, x + z), -turn, turn);
}

// Collision radii stay with the manifest, independent of the rotating silhouette.
type Character = { object: THREE.Object3D; figure: TurnFigure; current?: string; far?: boolean; pending?: number };

export class Village {
  private scene = new THREE.Scene();
  private camera = new THREE.OrthographicCamera();
  private lights = new LightRig(this.scene);
  private renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  private effects?: DreamEffects;
  private nature = new Nature(this.scene, { props: map.props, zones: map.zones, lake: map.bounds.holes[0], actors: map.actors, outer: map.bounds.outer, bridges: map.bounds.bridges.map(bridge => bridge.points), paths: map.paths });
  private models = new Map<string, Promise<GLTF>>();
  private actors = new Map<string, { object: THREE.Group; marker: THREE.Sprite; character?: Character }>();
  private props = new Map<string, Placement & { id: string }>();
  private propObjects = new Map<string, THREE.Object3D>();
  private characters: Character[] = [];
  private blobs = new BlobShadows(this.scene);
  private groundCover = new GroundCover(this.scene);
  private player = new THREE.Group();
  private demi = new Demi(map.spawn);
  private demiMode: DemiMode = "hidden";
  private demiPath?: { path: Vec2[]; target: Vec2; best: number; stalled: number };
  private demiPlay: DemiPlay = DEMI_FOLLOW;
  private demiRoute?: { path: Vec2[]; target: Vec2; best: number; stalled: number };
  private sanctuary: Sanctuary;
  private postman = new THREE.Group();
  private openingWalk?: { from: Vec2; to: Vec2; duration: number; elapsed: number; done: () => void };
  private cameraTarget = new THREE.Vector3();
  private cameraVelocity = new THREE.Vector3();
  /** Player walking pace, 0 standing .. 1 full speed, and the way the last held direction was pointing for the glide after a release. */
  private pace = 0;
  private glide: Vec2 | null = null;
  private viewHalfHeight = 1.55;
  private cameraHalfHeight = 1.55;
  private viewAspect = 1;
  private playerCharacter?: Character;
  private enabled = false;
  private input: Vec2 = { x: 0, z: 0 };
  private colliders: Collider[] = [];
  private colliderOwners: (string | undefined)[] = [];
  private nearby: string | null = null;
  private talking?: string;
  private reading?: { selen: THREE.Object3D; book: THREE.Vector3; yaw: number };
  private readingLight?: ReadingLight;
  private speaker: string | null = null;
  private framed?: string;
  private workFocus?: THREE.Vector3;
  private releaseWork?: () => void;
  private titleVisible = false;
  private briefing = false;
  private farewellBeat = 0;
  private bell?: THREE.Mesh;
  private bellAge = 1;
  private bellYaw?: number;
  private halo?: THREE.Mesh;
  private naming = false;
  private crossing?: LakeCrossing;
  private gateLight?: GateLight;
  /** Top edge of the choices box in viewport CSS px; null while no choices are shown. */
  private panelTop: number | null = null;
  private speechTop?: number;
  // A save or a resize may remove the box before the player gets a response.
  private choiceHeld = false;
  private available = new Set<string>();
  private mokaView: MokaView | null = null;
  private mokaProps?: MokaProps;
  private mokaLoading?: Promise<void>;
  public lumiView: ResidentView<"lumi"> | null = null;
  public echoView: ResidentView<"echo"> | null = null;
  public orView: ResidentView<"or"> | null = null;
  private residentProps: Partial<Record<"lumi" | "echo" | "or", ResidentProps>> = {};
  private residentLoading: Partial<Record<"lumi" | "echo" | "or", Promise<void>>> = {};
  private ready = false;
  readonly whenReady: Promise<void>;
  private auto?: { id?: string; path: Vec2[]; best: number; stalled: number };
  private nearbyMarker = this.ring("#9CE8F2", .44);
  private tapMarker = createTapRing();
  private destinationMarker = createDestinationRing();
  onGuideFrame?: () => string | undefined;
  private guideTarget?: string;
  private propTarget: string | null = null;
  private propMarker?: THREE.Sprite;
  private tapAge = Infinity;
  private paused = false;
  menuOpen = false;
  onNearbyChange: (target: { id: string; available: boolean; examine?: boolean } | null) => void = () => {};
  private lastTime = 0;
  private frameCount = 0;
  private covered = false;
  private stride = 0;
  private destinationAlpha = 0;
  private footingMap?: FootingMap;
  /** True while any errand phase sends the player to a place chosen by an earlier answer; footsteps then keep one voice and carrying gets no feedback (G1). */
  private answerRoute(): boolean {
    // Only one of Tors's last answers has the player carry the bell to the plaza. The routes meet again after the report.
    const bellRoute = this.orView?.phase === "bell_delivery" || this.orView?.phase === "report";
    return !!(bellRoute || this.mokaView?.branched || this.lumiView?.branched || this.echoView?.branched || this.orView?.branched);
  }
  /** Ground lookup for footsteps, built on first use. */
  private footing(): FootingMap {
    return this.footingMap ??= { pathDistance: (x, z) => this.nature.pathDistance(x, z), bridges: map.bounds.bridges.map(bridge => bridge.points), yards: STONE_YARD_ZONES.flatMap(id => map.zones[id] ? [map.zones[id]!] : []) };
  }
  private qualityStep = 0;
  private governor = new QualityGovernor();
  private frame = 0;
  private motes = new MoteBursts(this.scene);
  private pops = new Pops();
  private lightFlower?: LightFlower;
  /** Whether the player holds an errand object, as last shown; undefined until the first view arrives. */
  private carrying?: boolean;
  onInteract: (id: string) => void = () => {};
  onPathBlocked: () => void = () => {};

  /** Figures pick their body when they are built, so the whole cast has to be in memory first. */
  static async load(app: HTMLElement): Promise<Village> {
    performance.mark("village:start");
    const loader = createModelLoader();
    await preloadActorModels(loader);
    performance.mark("village:actors-ready");
    return new Village(app, loader);
  }

  private constructor(app: HTMLElement, private readonly loader: GLTFLoader) {
    if (import.meta.env.DEV) Object.assign(this, { teleport: (x: number, z: number) => { this.player.position.set(x, 0, z); this.cameraTarget.copy(this.player.position); } });
    // Nothing moves the scene root. Left on auto-update it would force a full matrix pass over every descendant each frame.
    this.scene.matrixAutoUpdate = false;
    this.scene.fog = new THREE.Fog("#2D2552", 20, 42);
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    // ?tm=agx|neutral|none switches tone mapping for visual A/B checks; AgX is the default.
    const tm = typeof location === "undefined" ? null : new URLSearchParams(location.search).get("tm");
    this.renderer.toneMapping = tm === "none" ? THREE.NoToneMapping : tm === "neutral" ? THREE.NeutralToneMapping : THREE.AgXToneMapping;
    this.renderer.toneMappingExposure = tm === "none" ? 1 : 1.12;
    this.renderer.domElement.classList.add("sanctum-sky");
    app.append(this.renderer.domElement);
    this.sanctuary = new Sanctuary(this.scene, (x, z) => this.nature.heightAt(x, z), map.props);
    this.effects = new DreamEffects(this.scene, map.props, LAKE_CENTRE, this.sanctuary.halos, this.lights.festivalGlow);
    for (const shape of this.sanctuary.colliders) { this.colliders.push(shape); this.colliderOwners.push(undefined); }
    const loading: Promise<unknown>[] = [this.ground()];
    this.scene.add(this.nearbyMarker, this.tapMarker, this.destinationMarker);
    this.player.position.set(map.spawn.x, 0, map.spawn.z); this.cameraTarget.copy(this.player.position); this.scene.add(this.player, this.demi.object, this.postman);
    this.postman.visible = false;
    this.postman.position.set(4.04, 0, 8.36);
    this.postman.rotation.y = Math.PI / 4 + .64;
    this.character("resident-postman", this.postman);
    this.blobs.add(this.demi.object, .64, .93);
    this.playerCharacter = this.character("player", this.player);
    const scenery: typeof map.props = [];
    for (const prop of map.props) {
      if (ERRAND_PROPS.has(prop.id)) continue;
      if (prop.id.startsWith("nature-")) { this.addColliders(prop, prop.id); scenery.push(prop); continue; }
      const register = () => { this.addColliders(prop, prop.id); if (translations("ko").examine[prop.zone ? `${prop.asset}.${prop.zone}` : prop.asset]) this.props.set(prop.id, prop); };
      if (prop.asset === "signboard") loading.push(this.place(prop).then(object => { this.propObjects.set(prop.id, object); register(); }).catch(error => console.warn(`Village prop failed to load: ${prop.id}`, error)));
      else { register(); loading.push(this.place(prop).then(object => { this.propObjects.set(prop.id, object); if (prop.asset === "light-flower") { this.lightFlower = new LightFlower(this.scene, object); this.lightFlower.resize(this.renderer.getPixelRatio(), QUALITY_STEPS[this.qualityStep]!.flora); } })); }
    }
    loading.push(this.nature.scenery(scenery, async asset => ({ scene: (await this.load(asset)).scene, scale: manifest[asset]!.scale })));
    for (const actor of map.actors) {
      this.addColliders(actor, actor.id);
      const object = new THREE.Group(); object.position.set(actor.x, 0, actor.z); object.userData.id = actor.id;
      const marker = this.label(true); object.add(marker); this.scene.add(object);
      this.actors.set(actor.id, { object, marker, character: this.character(actor.asset, object) });
    }
    for (const id of ["lake", "plaza", "gate"]) {
      const position = map.zones[id]; if (!position) continue;
      const object = new THREE.Group(); object.position.set(position.x, 0, position.z); object.userData.id = id;
      const marker = this.label(); object.add(marker); this.scene.add(object); this.actors.set(id, { object, marker });
    }
    let pointer: { id: number; x: number; y: number } | undefined;
    this.renderer.domElement.addEventListener("pointerdown", event => { if (pointer) { pointer = undefined; return; } pointer = { id: event.pointerId, x: event.clientX, y: event.clientY }; });
    this.renderer.domElement.addEventListener("pointercancel", () => { pointer = undefined; });
    this.renderer.domElement.addEventListener("pointerup", event => { if (pointer?.id === event.pointerId && Math.hypot(event.clientX - pointer.x, event.clientY - pointer.y) < 14) { const id = this.hitTargetAt(event.clientX, event.clientY); if (id) this.interactTarget(id); } pointer = undefined; });
    // ?quality=0..3 pins a step for hands-on comparison on a device and turns the automatic governor off.
    const pin = typeof location === "undefined" ? null : new URLSearchParams(location.search).get("quality");
    if (pin !== null && /^[0-3]$/.test(pin) && Number(pin) < QUALITY_STEPS.length) { this.governor = new QualityGovernor(0); this.qualityStep = Number(pin); }
    this.resize();
    const modelsReady = Promise.all(loading).then(() => { performance.mark("village:models-ready"); });
    const effectsReady = this.effects.whenReady.then(() => { performance.mark("village:effects-ready"); });
    this.whenReady = Promise.all([modelsReady, effectsReady]).then(async () => {
      this.groundCover.build();
      this.updateCamera(0, true);
      this.effects?.update(0, this.player.position, this.camera);
      await this.renderer.compileAsync(this.scene, this.camera);
      performance.mark("village:compiled");
      this.renderer.render(this.scene, this.camera);
      performance.mark("village:first-render");
      await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
      this.ready = true;
      performance.mark("village:ready");
      performance.measure("village:prepare", "village:start", "village:ready");
    });
    window.addEventListener("abraxas:viewport", () => {
      this.resize();
      if (this.paused) { this.input = { x: 0, z: 0 }; this.auto = undefined; }
    });
    document.addEventListener("visibilitychange", () => {
      cancelAnimationFrame(this.frame);
      if (!document.hidden) { this.lastTime = 0; this.governor.resetWindow(); this.frame = requestAnimationFrame(() => this.tick()); }
    });
    if (!document.hidden) this.frame = requestAnimationFrame(() => this.tick());
  }

  /** Redraw once before copying: a WebGL back buffer need not survive compositing. */
  choiceScene(): string | undefined {
    const scene = this.renderer.domElement;
    if (!this.ready || !scene.width || !scene.height) return;
    try {
      if (this.renderer.getContext().isContextLost()) return;
      const copy = document.createElement("canvas");
      const scale = Math.min(1, 520 / scene.width, 288 / scene.height);
      copy.width = Math.round(scene.width * scale);
      copy.height = Math.round(scene.height * scale);
      const ctx = copy.getContext("2d");
      if (!ctx) return;
      this.renderer.render(this.scene, this.camera);
      ctx.drawImage(scene, 0, 0, copy.width, copy.height);
      return copy.toDataURL("image/jpeg", .82);
    } catch { return; }
  }

  setTitleView(visible: boolean): void {
    if (visible === this.titleVisible) return;
    this.titleVisible = visible;
    if (visible) {
      // A replay can open here while the cast is still gathered for the ending.
      this.setStoryScene("entrance");
      this.postman.visible = false;
      this.setDemiMode("hidden");
      this.player.rotation.y = Math.PI / 4 - .276;
    } else this.cameraTarget.copy(this.player.position);
    this.updateCamera(0, true);
  }

  setEnabled(value: boolean): void { this.enabled = value; if (!value) this.stopDemiPlay(); if (value) { this.setChoicesTop(null); this.talking = undefined; this.speaker = null; this.farewellBeat = 0; this.framePair(); } else { this.auto = undefined; this.input = { x: 0, z: 0 }; this.nearby = null; this.onNearbyChange(null); } this.setAvailable([...this.available]); }
  setDemiMode(mode: DemiMode): void {
    if (mode === "sit" && this.openingWalk) this.stepOpening(Infinity);
    if (mode === this.demiMode) return;
    this.stopDemiPlay();
    const aside = this.talking !== "lake" && !this.gathered && !this.postman.visible ? this.talking : undefined;
    if (mode === "sit" && this.demiMode === "follow" && aside) {
      this.demi.restBeside(this.player.position, this.player.rotation.y, walkable(this.colliders, map.bounds, .12), this.target(aside));
    }
    if (mode === "follow") {
      const keepSeat = this.talking === "lake" || (this.demiMode === "sit" && aside);
      if (this.companionWalk) this.positionResidents();
      else if (!this.postman.visible && !keepSeat) this.rejoinDemi();
    }
    if (mode !== "gate" && this.gateLight) this.gateLight.group.visible = false;
    this.demiMode = mode; this.demi.setMode(mode, this.player.position); this.demiPath = undefined;
    if (mode === "ending") {
      const target = { x: this.player.position.x - 1.5, z: this.player.position.z - 1.5 };
      const path = findPath(this.demi.object.position, target, this.colliders, map.bounds);
      if (path?.length && !reducedMotion?.matches) this.demiPath = { path, target, best: Infinity, stalled: 0 };
      else {
        if (path?.length) this.demi.reset(path.at(-1)!);
        this.demi.face(this.player.position);
      }
    }
  }
  cancelStory(): void {
    this.releaseWork?.();
    // Completing this walk would resume the abandoned opening over the title.
    this.openingWalk = undefined;
    this.companionWalk = undefined;
    this.readingLight?.hide();
    this.farewellBeat = 0;
    this.showCrossing(false);
    this.setFestivalLights(false);
  }
  walkOpening(stop: OpeningStop, snap = false): Promise<void> {
    const to = OPENING_STOPS[stop];
    if (this.openingWalk?.to === to) return Promise.resolve();
    const { x, z } = this.player.position;
    const distance = Math.hypot(to.x - x, to.z - z);
    if (distance < .01) return Promise.resolve();
    this.setDemiMode("lead");
    return new Promise(done => {
      this.openingWalk = { from: { x, z }, to, duration: distance / 1.45 + .35, elapsed: 0, done };
      if (snap || reducedMotion?.matches) {
        this.stepOpening(Infinity);
        this.cameraTarget.copy(this.player.position);
        this.cameraVelocity.set(0, 0, 0);
      }
    });
  }
  private stepOpening(dt: number): number {
    const walk = this.openingWalk!;
    const { from, to, duration } = walk;
    walk.elapsed += dt;
    const dx = to.x - from.x, dz = to.z - from.z;
    const dog = THREE.MathUtils.smoothstep(walk.elapsed, 0, duration * .78);
    const hero = THREE.MathUtils.smoothstep(walk.elapsed, .32, duration);
    const dodgeCrate = to === OPENING_STOPS.wisp ? .44 * Math.sin(Math.PI * dog) : 0;
    this.demi.walkTo({ x: from.x + dx * dog + .32 - dodgeCrate, z: from.z + dz * dog - .32 });
    const x = from.x + dx * hero, z = from.z + dz * hero;
    const distance = Math.hypot(x - this.player.position.x, z - this.player.position.z);
    this.player.position.set(x, 0, z);
    if (distance) this.player.rotation.y = Math.atan2(dx, dz);
    if (dog === 1) this.demi.face(this.player.position);
    if (hero === 1) {
      // Open the greeting towards the audience; the guide stands upstage to the left.
      if (to === OPENING_STOPS.wisp) this.player.rotation.y = Math.PI / 4 - .94;
      this.openingWalk = undefined;
      walk.done();
    }
    return distance;
  }
  private companionWalk?: { id: string; progress: number };

  walkWith(id: string, snap = false): void {
    this.setDemiMode("lead");
    this.companionWalk = { id, progress: 0 };
    this.stepCompanion(snap || reducedMotion?.matches ? Infinity : 0);
    this.updateCamera(0, true);
  }

  private stepCompanion(dt: number): number {
    const walk = this.companionWalk!;
    if (walk.progress === 1) return 0;
    const friend = this.actors.get(walk.id)!, partner = friend.object, player = this.player;
    const before = THREE.MathUtils.smoothstep(walk.progress, 0, 1);
    walk.progress = Math.min(1, walk.progress + dt / 1.45);
    const t = THREE.MathUtils.smoothstep(walk.progress, 0, 1);
    const x = 1.06, z = -.12, dx = x * t, dz = z * t;
    player.position.set(-.12 + dx, 0, 1.13 + dz);
    partner.position.set(.34 + dx, 0, .72 + dz);
    partner.position.y = this.nature.heightAt(partner.position.x, partner.position.z);
    const dog = { x: -.61 + dx, z: 1.36 + dz };
    if (!dt || dt === Infinity) this.demi.reset(dog);
    else this.demi.walkTo(dog);
    player.rotation.y = partner.rotation.y = Math.atan2(x, z);
    if (t === 1) {
      player.rotation.y = Math.atan2(partner.position.x - player.position.x, partner.position.z - player.position.z);
      partner.rotation.y = player.rotation.y + Math.PI;
      this.demi.face(player.position);
    }
    const distance = dt === Infinity ? 0 : (t - before) * Math.hypot(x, z);
    friend.character?.figure.advanceStride(distance);
    return distance;
  }

  finishCompanionWalk(): void { if (this.companionWalk) this.stepCompanion(Infinity); }
  lightGate(moment: GateMoment, count: number): void {
    if (!this.gateLight) {
      this.gateLight = new GateLight(new THREE.Vector3(arch.x, this.nature.heightAt(arch.x, arch.z), arch.z));
      this.scene.add(this.gateLight.group);
    }
    this.gateLight.show(moment, count, this.player.position, !!reducedMotion?.matches);
  }
  lookAtGate(): void { this.demi.face(map.zones.gate!); }

  setFragments(count: number): void { this.sanctuary.setFragments(count); }
  setFestivalLights(on: boolean): void { this.sanctuary.setFestivalLights(on && !reducedMotion?.matches); }
  setStoryScene(scene: "entrance" | "hub" | "interlude" | "festival" | "gate" | "confession" | "ending"): void {
    this.companionWalk = undefined;
    this.releaseWork?.();
    this.framePair();
    if (this.bell?.parent) this.showFirstBell(0);
    if (this.naming) this.showDemiLight(0);
    const wasGathered = this.gathered;
    this.gathered = scene === "festival" || scene === "confession" || scene === "ending";
    this.setAvailable([]);
    this.postman.visible = scene === "entrance";
    if (this.postman.visible) {
      this.player.position.set(map.spawn.x, 0, map.spawn.z);
      this.player.rotation.y = Math.PI / 4;
      this.demi.reset({ x: map.spawn.x + .32, z: map.spawn.z - .32 });
      this.cameraTarget.copy(this.player.position);
    }
    this.lights.setMood?.(scene === "entrance" ? "waking" : scene === "festival" ? "festival" : scene === "gate" || scene === "confession" || scene === "ending" ? "gate" : "sanctum");
    this.blobs.setBounce(FIGURE_LIGHT.bounce.value);
    this.positionResidents();
    if (scene === "interlude" || scene === "gate") this.demi.restBeside(this.player.position, this.player.rotation.y, walkable(this.colliders, map.bounds, .12));
    if (this.gathered && !wasGathered) {
      const spot = map.zones["ending-player"]!;
      this.player.position.set(spot.x, 0, spot.z);
      this.player.rotation.y = Math.atan2(COURT.x - spot.x, COURT.z - spot.z);
      this.demi.reset(map.zones["ending-demi"]!);
      this.demi.face(this.player.position);
      for (const id of ["A", "B", "C", "D"]) this.noticeApproach(id);
      const frame = courtView(COURT, Math.max(1, this.renderer.domElement.clientHeight), this.viewHalfHeight);
      this.cameraTarget.copy(frame.focus);
      this.cameraHalfHeight = frame.halfHeight;
      this.cameraVelocity.set(0, 0, 0);
    }
  }
  // A craft board needs the same framing as a choice, but the game and its sound cues stay live.
  setBoardTop(top: number): void { this.panelTop = top; }
  setSpeechTop(top?: number): void {
    this.speechTop = top === undefined ? undefined : top - this.renderer.domElement.getBoundingClientRect().top;
  }
  setChoicesTop(top: number | null, saving = false, action?: "finish-errand"): void {
    if (top !== null && !this.choiceHeld) {
      if (this.demiMode === "follow" && this.talking) this.setDemiMode("sit");
      this.demi.holdForChoice();
      this.playerCharacter?.figure.holdForChoice();
      if (this.speaker) this.actors.get(this.speaker)?.character?.figure.holdForChoice();
    }
    if (!saving) this.panelTop = top;
    this.choiceHeld = saving || top !== null;
    // The single errand confirmation holds the pose but does not start a new answer cooldown.
    setMeasureQuiet(saving || (top !== null && action !== "finish-errand"));
  }
  async prepareCrossing(): Promise<void> {
    if (this.crossing) return;
    try {
      const [dish, wheel] = await Promise.all([this.load("bread-crate"), this.load("prop-lumi-decoration-circle")]);
      if (this.crossing) return;
      this.crossing = new LakeCrossing(dish.scene, wheel.scene);
      this.scene.add(this.crossing.group);
      for (const guest of this.crossing.group.children) this.blobs.add(guest, .71);
    } catch { /* The lake and the narration still work if a prop is unavailable. */ }
  }
  showCrossing(show: boolean): void {
    if (!this.crossing || show === this.crossing.group.visible) return;
    if (show) this.crossing.start(!!reducedMotion?.matches);
    else { this.crossing.group.visible = false; this.cameraTarget.copy(this.player.position); }
    this.updateCamera(0, true);
  }
  frameFarewell(beat = 1): void { this.farewellBeat = beat; }
  showFirstBell(beat: number): void {
    const figure = this.actors.get("D")?.character?.figure;
    if (!figure || (beat && this.choiceHeld)) return;
    this.bell ??= firstBell();
    const tors = this.actors.get("D")!.object;
    if (beat && this.bellYaw === undefined) {
      this.bellYaw = tors.rotation.y;
      const side = screenSide(this.player.position.x - tors.position.x, this.player.position.z - tors.position.z);
      if (side < 0) tors.rotation.y = Math.PI / 4 - 1.37;
    } else if (!beat && this.bellYaw !== undefined) {
      tors.rotation.y = this.bellYaw;
      this.bellYaw = undefined;
    }
    figure.present(this.bell, beat > 0);
    this.bellAge = beat === 3 ? 0 : 1;
  }
  showDemiLight(beat: number, name?: string): void {
    if (beat && this.choiceHeld) return;
    this.naming = beat > 0;
    // Cut to the pair without a row of cropped feet across the top of the image.
    if (this.gathered) for (const id of ["A", "B", "C", "D"]) this.actors.get(id)!.object.visible = !this.naming;
    this.demi.setLit(this.naming && beat <= 2);
    if (!this.naming) {
      this.halo?.removeFromParent();
      const player = this.player.position;
      this.player.rotation.y = Math.atan2(COURT.x - player.x, COURT.z - player.z);
      this.demi.face(player);
      return;
    }
    this.demi.object.rotation.y = Math.PI / 4 + 1.42;
    this.player.rotation.y = Math.PI / 4 - 1.19;
    if (beat > 2) { this.halo?.removeFromParent(); return; }
    this.halo ??= nameHalo();
    nameInLight(this.halo, beat === 2 ? name : undefined);
    if (!this.halo.parent) this.demi.object.add(this.halo);
  }
  showReadingLight(on: boolean, dt = 0): void {
    const lens = this.actors.get("C")?.character?.figure.mesh;
    if (!on || !this.reading || !lens || this.enabled || this.choiceHeld) {
      this.readingLight?.hide();
      return;
    }
    if (!this.readingLight) {
      this.readingLight = new ReadingLight();
      this.scene.add(this.readingLight.mesh);
    }
    this.readingLight.update(lens, this.reading.book, dt, !!reducedMotion?.matches);
  }
  focusSpeaker(id: string | null, briefing = false): void {
    if (!id) this.setChoicesTop(null);
    this.speaker = id && this.target(id) ? id : null;
    this.briefing = briefing;
    if (id === "echo-story" && this.echoView?.phase === "reading" && !this.reading) {
      const selen = this.actors.get("C")!.object, book = this.propObjects.get(id)!.position;
      this.reading = { selen, book, yaw: selen.rotation.y };
      selen.rotation.y = Math.atan2(book.x - selen.position.x, book.z - selen.position.z);
    }
    // At a workbench a nearby guardian can speak without being the tapped target.
    if (this.speaker && this.talking && this.speaker !== this.talking && !briefing && !this.reading && !this.gathered) {
      this.noticeApproach(this.speaker, true);
    }
    // Cut to each distant guardian instead of crossing the whole village between lines.
    if (briefing) {
      const at = (id && this.actors.get(id)?.object.position) || this.player.position;
      this.cameraTarget.copy(dialogueView(at, at, this.viewHalfHeight).focus);
      this.cameraVelocity.set(0, 0, 0);
    }
    this.setAvailable([...this.available]);
  }
  private rejoinDemi(): void {
    this.demi?.reset(this.player.position, walkable(this.colliders, map.bounds, .12));
  }
  private stopDemiPlay(): void {
    if (!this.demiPlay || this.demiPlay.kind === "follow") return;
    this.demiPlay = DEMI_RESTED; this.demiRoute = undefined; this.demi.release(this.player.position);
    if (this.demi.object.position.distanceTo(this.player.position) > 1.5) this.rejoinDemi();
  }
  private demiRouteTo(target: Vec2, path: Vec2[] | null): boolean {
    this.demiRoute = path ? { path, target, best: Infinity, stalled: 0 } : undefined;
    return !!path;
  }
  private demiRouteToPlayer(): boolean {
    const target = { x: this.player.position.x, z: this.player.position.z };
    // Rejoining the trail requires a clear last step even when the player is already nearby.
    const clear = walkable(this.colliders, map.bounds, .12);
    return this.demiRouteTo(target, findPath(this.demi.object.position, target, this.colliders, map.bounds, p => clear(p, target)));
  }
  private enterDemiPlay(next: DemiPlay): void {
    this.demiPlay = next; this.demiRoute = undefined;
    const dog = this.demi.object.position, player = this.player.position;
    switch (next.kind) {
      case "follow": this.demi.release(player); return;
      case "pet": this.demi.hold("pet"); this.demi.face(player); return;
      case "gesture": this.demi.hold(next.gesture); return;
      case "wander": {
        // Keep Demi beside the player while they read the first movement hint.
        if (document.querySelector(".move-hint")) { this.demiPlay = DEMI_FOLLOW; return; }
        const spots: DemiSpot[] = map.props.filter(prop => DEMI_SNIFF_ASSETS.has(prop.asset)).map(prop => ({ x: prop.x, z: prop.z, extent: Math.max(0, ...(manifest[prop.asset]?.collision ?? []).map(shape => shape.type === "circle" ? shape.radius : Math.max(shape.halfX, shape.halfZ))) * (prop.scale ?? 1) }));
        const stop = pickDemiSpot(spots, dog, player, walkable(this.colliders, map.bounds), Math.random());
        if (!stop) { this.enterDemiPlay(DEMI_RESTED); return; }
        this.demi.hold(null); this.demiRouteTo(stop, [stop]); return;
      }
      case "come":
        this.demi.hold(null);
        if (!this.demiRouteToPlayer()) { this.rejoinDemi(); this.enterDemiPlay(DEMI_RESTED); }
    }
  }
  private tapDemi(): void {
    const dog = this.demi.object.position, player = this.player.position, distance = dog.distanceTo(player);
    const next = tapDemi(distance);
    // The dog often stands inside the player's feet, so it trots out to screen-right to be seen.
    const beside = { x: player.x + DEMI_SIDESTEP, z: player.z - DEMI_SIDESTEP };
    if (next.kind === "pet" && distance < .5 && walkable(this.colliders, map.bounds)(dog, beside)) {
      this.enterDemiPlay({ kind: "come", thenPet: true });
      this.demiRouteTo(beside, [beside]);
      return;
    }
    this.enterDemiPlay(next);
  }
  private updateDemiPlay(dt: number, playerMoving: boolean): void {
    if (this.demiMode !== "follow" || !this.enabled || !this.ready) return;
    const dog = this.demi.object.position, player = this.player.position;
    if (this.demiPlay.kind === "come" && this.demiRoute && Math.hypot(this.demiRoute.target.x - player.x, this.demiRoute.target.z - player.z) > .6 && !this.demiRouteToPlayer()) { this.rejoinDemi(); this.enterDemiPlay(DEMI_RESTED); return; }
    let arrived = false;
    if (this.demiRoute) {
      const running = this.demiPlay.kind === "come";
      const result = followPath({ position: { x: dog.x, z: dog.z }, ...this.demiRoute, status: "walking" }, this.demiRoute.target, this.colliders, map.bounds, running ? dt * DEMI_RUN : dt);
      this.demi.walkTo(result.position);
      if (result.status === "blocked") { if (running) this.rejoinDemi(); this.enterDemiPlay(DEMI_RESTED); return; }
      arrived = result.status === "arrived";
      // A moving player may be around a corner by the time the dog reaches the old target.
      if (arrived && running && !walkable(this.colliders, map.bounds, .12)(dog, player)) {
        this.enterDemiPlay(this.demiPlay);
        return;
      }
      this.demiRoute = arrived ? undefined : { ...this.demiRoute, path: result.path, best: result.best, stalled: result.stalled };
    }
    const next = stepDemiPlay(this.demiPlay, { dt, playerMoving, distance: Math.hypot(dog.x - player.x, dog.z - player.z), arrived, roll: Math.random() });
    if (next.kind === this.demiPlay.kind) this.demiPlay = next; else this.enterDemiPlay(next);
  }
  // Project the walk on the ground, independent of marker height or HUD layout.
  targetBearing(id: string): number {
    const target = this.target(id);
    if (!target) return 0;
    const dx = target.x - this.player.position.x, dz = target.z - this.player.position.z;
    return Math.atan2((dx + dz) * GROUND_Y, dx - dz);
  }
  targetScreenPos(id: string): { x: number; y: number; centerY?: number; onScreen: boolean } | null {
    const target = this.target(id); if (!target) return null;
    const marker = this.visibleMarker(id);
    const point = (marker?.getWorldPosition(new THREE.Vector3()) ?? new THREE.Vector3(target.x, 0, target.z)).project(this.camera);
    const rect = this.renderer.domElement.getBoundingClientRect();
    const y = rect.top + (1 - point.y) * rect.height / 2;
    const lift: number | undefined = marker?.userData.liftPx;
    const centerY = lift !== undefined && (marker === this.propMarker || this.actors.get(id)?.character) ? y + lift : undefined;
    return { x: rect.left + (point.x + 1) * rect.width / 2, y, centerY, onScreen: Math.abs(point.x) <= 1 && Math.abs(point.y) <= 1 && Math.abs(point.z) <= 1 };
  }
  mapMarkers(ids: string[]): { player: Vec2; targets: Vec2[] } {
    const { x, z } = this.player.position;
    return { player: { x, z }, targets: ids.flatMap(id => { const target = this.target(id); return target ? [{ x: target.x, z: target.z }] : []; }) };
  }
  setAvailable(ids: string[], goal = this.propTarget): void {
    this.available = new Set(ids);
    this.propTarget = goal && this.available.has(goal) && !this.actors.has(goal) ? goal : null;
    if (this.propMarker) this.propMarker.visible = false;
    for (const [id, actor] of this.actors) actor.marker.visible = this.enabled && this.available.has(id);
  }
  // Resolve the HUD arrow after projection and before drawing the same frame.
  private updateGuide(): void {
    this.guideTarget = this.onGuideFrame?.();
    for (const id of this.available) {
      const marker = this.visibleMarker(id);
      if (marker) marker.material.visible = id !== this.guideTarget;
    }
  }
  private visibleMarker(id: string): THREE.Sprite | undefined {
    const actor = this.actors.get(id);
    const marker = actor?.object.visible ? actor.marker : id === this.propTarget ? this.propMarker : undefined;
    return marker?.visible ? marker : undefined;
  }
  setMokaView(view: MokaView | null): void {
    this.mokaView = view;
    this.feelCarry();
    this.auto = undefined;
    this.positionResidents();
    for (const prop of map.props) if (prop.id.startsWith("moka-")) this.props.delete(prop.id);
    this.mokaProps?.setView(view);
    if (!view || view.phase === "locked") {
      this.colliders = this.colliders.filter((_, index) => !this.colliderOwners[index]?.startsWith("moka-"));
      this.colliderOwners = this.colliderOwners.filter(owner => !owner?.startsWith("moka-"));
      return;
    }
    // Reserve the counter before Demi picks a seat, even on a cold asset load.
    if (!this.colliderOwners.some(owner => owner?.startsWith("moka-"))) for (const prop of map.props) if (prop.id.startsWith("moka-")) this.addColliders(prop === basketStand ? { ...prop, asset: "prop-moka-dropoff" } : prop, prop.id);
    if (this.mokaProps) {
      for (const prop of map.props) if (view.activeTargetIds.includes(prop.id) && prop.id.startsWith("moka-")) this.props.set(prop.id, prop);
      return;
    }
    if (!this.mokaLoading) {
      const placements = map.props.filter(prop => prop.id.startsWith("moka-"));
      this.mokaLoading = MokaProps.load(this.scene, this.playerCharacter?.figure.mesh ?? this.player, placements.filter(prop => !SPRITES[prop.asset]), key => this.load(key)).then(props => {
        for (const prop of placements) if (SPRITES[prop.asset]) {
          const group = new THREE.Group(); group.position.set(prop.x, 0, prop.z); group.rotation.y = prop.rot ?? 0;
          this.character(prop.asset, group); props.adopt(prop.id, group);
        }
        this.mokaProps = props;
        for (const [id, object] of props.objects) this.propObjects.set(id, object);
        this.setMokaView(this.mokaView);
      }).catch(error => {
        console.error("Moka assets failed to load", error);
        for (const key of this.models.keys()) if (key.startsWith("prop-moka-")) this.models.delete(key);
      }).finally(() => { this.mokaLoading = undefined; });
    }
  }
  // Stage only the scenery while input is paused. The action stays retired.
  holdResidentWork(id: string): (() => void) | undefined {
    this.releaseWork?.();
    const introduction = id === "s2j2";
    // Use the same patch of clear ground and exposure on either branch.
    const inspect = introduction || id.startsWith("or-review-");
    const prop = this.propObjects.get(inspect ? "or-review-together" : id);
    if (!prop) return;
    prop.visible = true;
    const restore: (() => void)[] = [];
    const welcome = id.startsWith("lumi-welcome-");
    const craft = welcome || id.startsWith("lumi-table-") || id.startsWith("lumi-card-");
    if (inspect || craft) {
      this.setDemiMode("sit");
      this.workFocus = id === "lumi-welcome-plaza" ? new THREE.Vector3(-.16, 0, .16) : prop.position;
      const { x, z } = this.workFocus, positions = [this.workFocus];
      const place = (object: THREE.Object3D, right: number, depth: number, yaw: number) => {
        const at = object.position.clone(), facing = object.rotation.y;
        object.position.set(x + (depth + right) * Math.SQRT1_2, 0, z + (depth - right) * Math.SQRT1_2);
        object.rotation.y = Math.PI / 4 + yaw;
        positions.push(object.position);
        restore.push(() => { object.position.copy(at); object.rotation.y = facing; });
      };
      const hide = (object: THREE.Object3D) => {
        const visible = object.visible;
        object.visible = false;
        restore.push(() => { object.visible = visible; });
      };
      if (craft) {
        // The outer edge of the plaza lies behind the subtitle in these six inserts.
        hide(this.actors.get("A")!.object);
        hide(this.actors.get("s1j2")!.object);
        const thread = prop.getObjectByName("thread"), finished = prop.getObjectByName("finished");
        if (thread) hide(thread);
        if (finished) {
          finished.visible = true;
          restore.push(() => { finished.visible = false; });
        }
        const guests = welcome || id === "lumi-table-together";
        const side = guests || id === "lumi-card-new" ? 1 : -1;
        place(this.player, .7 * side, -.02, -.94 * side);
        place(this.demi.object, 1.17 * side, .02, -1.16 * side);
        if (guests) {
          place(this.actors.get("lumi-neighbor-1")!.object, -.68, -.25, 1);
          place(this.actors.get("lumi-neighbor-2")!.object, .1, -.86, .48);
          if (id === "lumi-welcome-plaza") prop.visible = false;
          const letter = prop.getObjectByName("postcard");
          if (letter) {
            // Follow the guests' idle motion, including the water spirit's lift.
            for (const [guest, y, z] of [["lumi-neighbor-1", .205, .222], ["lumi-neighbor-2", .183, .099]] as const) {
              const held = letter.clone();
              const socket = getActorModel(WALK_ON_ASSET[guest]!)?.socket;
              held.position.set(0, socket?.y ?? y, socket?.z ?? z); held.rotation.set(1.04, 0, 0);
              held.scale.setScalar(.53);
              this.actors.get(guest)!.character!.figure.mesh.add(held);
              restore.push(() => held.removeFromParent());
            }
            hide(letter);
          }
        }
      } else {
        place(this.player, -.7, -.02, 1.18);
        place(this.demi.object, -1.17, .02, 1.38);
        if (introduction) place(this.actors.get(id)!.object, .63, -.016, -.79);
        if (id === "or-review-together") {
          place(this.actors.get("D")!.object, .73, 0, -1.19);
          place(this.actors.get("or-fisher")!.object, -.41, -.95, .43);
          place(this.actors.get("or-merchant")!.object, .4, -.94, -.43);
        } else hide(this.actors.get("D")!.object);
        hide(this.propObjects.get("or-lantern-link")!);
      }
      if (inspect) this.nature.frameSubjects(positions);
      restore.push(() => { this.workFocus = undefined; this.nature.frameSubjects(); });
    }
    return this.releaseWork = () => {
      this.releaseWork = undefined;
      prop.visible = false;
      for (const reset of restore) reset();
    };
  }
  setLumiView(view: ResidentView<"lumi"> | null): void { this.lumiView = view; this.setResidentView("lumi"); }
  setEchoView(view: ResidentView<"echo"> | null): void {
    if (this.reading && view?.phase !== "reading") {
      this.readingLight?.hide();
      this.reading.selen.rotation.y = this.reading.yaw;
      this.reading = undefined;
    }
    this.echoView = view; this.setResidentView("echo");
  }
  setOrView(view: ResidentView<"or"> | null): void { this.orView = view; this.setResidentView("or"); }
  private activeTargets(id: string): boolean {
    return !!(this.mokaView?.activeTargetIds.includes(id) || this.lumiView?.activeTargetIds.includes(id) || this.echoView?.activeTargetIds.includes(id) || this.orView?.activeTargetIds.includes(id));
  }
  private residentActor(id: string): boolean { return RESIDENT_ACTORS.has(id); }
  private retryResidentLoading(): void {
    for (const npc of ["lumi", "echo", "or"] as const) {
      const view = this[`${npc}View`];
      if (view && view.phase !== "locked" && !this.residentProps[npc] && !this.residentLoading[npc]) this.setResidentView(npc);
    }
  }
  private gathered = false;
  private positionResidents(): void {
    const active = (view: { phase: string } | null) => !!view && view.phase !== "locked" && view.phase !== "completed";
    const move = (id: string, zone?: string) => {
      const actor = this.actors.get(id), original = map.actors.find(entry => entry.id === id);
      if (!actor || !original) return;
      const point = this.companionWalk?.id === id ? actor.object.position : zone ? map.zones[zone] : original;
      if (!point) throw new Error(`Missing actor zone: ${zone}`);
      actor.object.position.set(point.x, 0, point.z);
      this.colliders = this.colliders.filter((_, index) => this.colliderOwners[index] !== id);
      this.colliderOwners = this.colliderOwners.filter(owner => owner !== id);
      this.addColliders({ ...original, ...point }, id);
    };
    move("s1j2", active(this.lumiView) ? "lumi-stagekeeper" : undefined);
    // Wait at the oven once the basket has arrived. The customer and Pomu share the shot.
    const hearth = this.mokaView?.basket === "delivered" ? "moka-customer" : "moka-guide";
    move("v1j2", active(this.mokaView) ? hearth : undefined);
    move("t1p2", active(this.echoView) ? "echo-organizer" : undefined);
    move("s2j2", active(this.orView) ? "or-assistant" : undefined);
    const elsewhere = active(this.lumiView) || active(this.echoView) || active(this.mokaView);
    const plaza = !elsewhere && this.orView && ["report", "completed"].includes(this.orView.phase) && this.orView.choices[5] === "b";
    for (const id of ["A", "B", "C"]) move(id, this.gathered ? `ending-${id}` : undefined);
    move("D", this.gathered ? "ending-D" : plaza ? "or-report" : undefined);
    for (const [npc, ids] of Object.entries({ lumi: ["lumi-neighbor-1", "lumi-neighbor-2"], echo: ["echo-borrower"], or: ["or-fisher", "or-merchant"] }) as ["lumi" | "echo" | "or", string[]][]) {
      const view = this[`${npc}View`];
      for (const id of ids) {
        const actor = this.actors.get(id); if (!actor) continue;
        const shown = active(view); actor.object.visible = shown;
        this.colliders = this.colliders.filter((_, index) => this.colliderOwners[index] !== id);
        this.colliderOwners = this.colliderOwners.filter(owner => owner !== id);
        if (!shown) continue;
        const review = npc === "or" && this.orView?.phase === "review" && this.orView.choices[3] === "a";
        const zone = review ? id.replace("or-", "or-review-") : id;
        const point = map.zones[zone]; if (!point) throw new Error(`Missing actor zone: ${zone}`);
        actor.object.position.set(point.x, 0, point.z); this.addColliders({ ...point, asset: WALK_ON_ASSET[id]! }, id);
      }
    }
  }
  /** A pickup or a set-down the server just confirmed gets a burst of motes, a hop from the player and a sound, except on an answer's own route (G1). */
  private feelCarry(): void {
    const carrying = this.mokaView?.basket === "player" || !!(this.lumiView?.carriedObjectId ?? this.echoView?.carriedObjectId ?? this.orView?.carriedObjectId);
    this.playerCharacter?.figure.carry(carrying);
    if (this.demi) this.demi.playerCarrying = carrying;
    const changed = this.carrying !== undefined && carrying !== this.carrying; this.carrying = carrying;
    if (!changed || !this.ready) return;
    const neutral = this.answerRoute();
    if (!neutral) {
      this.motes.burst(this.player.position.clone().setY(.3), carrying ? .8 : 1.2);
      if (this.playerCharacter) this.pops.pop(this.playerCharacter.object);
    }
    if (carrying) sfx.pickup(neutral); else sfx.place(neutral);
  }
  private setResidentView(npc: "lumi" | "echo" | "or"): void {
    const view = this[`${npc}View`]; this.auto = undefined;
    this.feelCarry();
    this.positionResidents();
    for (const prop of map.props) if (prop.id.startsWith(`${npc}-`)) this.props.delete(prop.id);
    this.residentProps[npc]?.setView(view);
    this.colliders = this.colliders.filter((_, index) => !this.colliderOwners[index]?.startsWith(`${npc}-`) || this.actors.has(this.colliderOwners[index]!));
    this.colliderOwners = this.colliderOwners.filter(owner => !owner?.startsWith(`${npc}-`) || this.actors.has(owner));
    if (!view || view.phase === "locked") return;
    const residentProps = this.residentProps[npc];
    if (residentProps) {
      for (const prop of map.props) if (prop.id.startsWith(`${npc}-`)) {
        const object = residentProps.objects.get(prop.id);
        const visible = object && shown(object);
        if (view.activeTargetIds.includes(prop.id)) {
          if (!visible) throw new Error(`Active resident prop is not visible: ${prop.id}`);
          this.props.set(prop.id, prop);
        }
        if (visible) this.addColliders(prop, prop.id);
      }
      return;
    }
    if (!this.residentLoading[npc]) {
      const ids = npc === "lumi" ? ["lumi-neighbor-1", "lumi-neighbor-2"] : npc === "echo" ? ["echo-borrower"] : ["or-fisher", "or-merchant"];
      const loading = ResidentProps.load(npc, this.scene, this.playerCharacter?.figure.mesh ?? this.player, map.props.filter(prop => prop.id.startsWith(`${npc}-`)), key => this.load(key)).then(props => {
        for (const id of ids) {
          let actor = this.actors.get(id);
          if (!actor) { const object = new THREE.Group(), marker = this.label(true); object.userData.id = id; object.visible = false; object.add(marker); this.scene.add(object); actor = { object, marker }; this.actors.set(id, actor); }
          actor.character ??= this.character(WALK_ON_ASSET[id]!, actor.object);
        }
        this.residentProps[npc] = props;
        for (const [id, object] of props.objects) this.propObjects.set(id, object);
        this.setResidentView(npc); this.setAvailable([...this.available]);
      }).finally(() => { delete this.residentLoading[npc]; });
      this.residentLoading[npc] = loading;
      void loading.catch(error => { console.error(`${npc} assets failed to load`, error); this.onPathBlocked(); });
    }
  }
  private async resumeResident(npc: "lumi" | "echo" | "or"): Promise<void> {
    const view = this[`${npc}View`]; if (!view?.resumePointId) return;
    await this.whenReady;
    if (view !== this[`${npc}View`]) return;
    if (!this.residentProps[npc] && !this.residentLoading[npc]) this.setResidentView(npc);
    await this.residentLoading[npc];
    if (view !== this[`${npc}View`] || !this.residentProps[npc]) return;
    const id = view.resumePointId;
    const placement = this.target(id) ?? [...map.actors, ...map.props].find(entry => entry.id === id);
    if (!placement) throw new Error(`Missing resume point: ${id}`);
    const target = { x: placement.x, z: placement.z, colliders: this.actors.has(id) ? [] : this.collidersOf(id) };
    const position = new THREE.Vector3(target.x, 0, target.z);
    const path = findPath(this.player.position, target, this.colliders, map.bounds, point => this.visible(id, position, point));
    if (!path) { this.onPathBlocked(); return; }
    const destination = path.at(-1) ?? this.player.position;
    this.player.position.set(destination.x, 0, destination.z); this.cameraTarget.copy(this.player.position); this.stopDemiPlay(); this.rejoinDemi();
  }
  async resumeLumi(): Promise<void> { await this.resumeResident("lumi"); }
  async resumeEcho(): Promise<void> { await this.resumeResident("echo"); }
  async resumeOr(): Promise<void> { await this.resumeResident("or"); }
  async resumeMoka(): Promise<boolean> {
    const view = this.mokaView;
    if (!view?.resumePointId) return false;
    await this.mokaLoading;
    if (view !== this.mokaView || !this.mokaProps) return false;
    const id = view.resumePointId;
    const placement = [...map.actors, ...map.props].find(entry => entry.id === id);
    if (!placement) return false;
    const actor = this.actors.get(id);
    const actorPosition = actor?.object.position || placement;
    const target = { x: actorPosition.x, z: actorPosition.z, colliders: actor ? [] : this.collidersOf(id) };
    const position = new THREE.Vector3(target.x, 0, target.z);
    const path = findPath(this.player.position, target, this.colliders, map.bounds, point => this.canGreet(id, position, point));
    if (!path) return false;
    const destination = path.at(-1) ?? this.player.position;
    this.player.position.set(destination.x, 0, destination.z);
    this.stopDemiPlay();
    this.rejoinDemi();
    this.cameraTarget.copy(this.player.position);
    return true;
  }
  setMoveInput(x: number, y: number): void { if (x || y) this.auto = undefined; this.input = !this.ready || !this.enabled || this.paused ? { x: 0, z: 0 } : { x: (x - y) / Math.SQRT2, z: (-x - y) / Math.SQRT2 }; }
  private addColliders(placement: Placement, owner?: string): void {
    const asset = manifest[placement.asset]; if (!asset) throw new Error(`Missing asset: ${placement.asset}`);
    const scale = asset.scale * (placement.scale ?? 1), rot = placement.rot ?? 0, c = Math.cos(rot), s = Math.sin(rot);
    for (const shape of asset.collision) {
      const x = placement.x + (c * shape.x + s * shape.z) * scale, z = placement.z + (-s * shape.x + c * shape.z) * scale;
      this.colliders.push(shape.type === "circle" ? { type: "circle", x, z, radius: shape.radius * scale } : { type: "box", x, z, halfX: shape.halfX * scale, halfZ: shape.halfZ * scale, rot });
      this.colliderOwners.push(owner);
    }
  }
  private visible(id: string, target: THREE.Vector3, start: Vec2 = this.player.position): boolean {
    const dx = target.x - start.x, dz = target.z - start.z;
    return !this.colliders.some((shape, index) => {
      const owner = this.colliderOwners[index];
      if (owner === id || (owner && this.actors.get(owner)?.object.position.distanceToSquared(target) === 0)) return false;
      if (shape.type === "circle") {
        const t = Math.max(0, Math.min(1, ((shape.x - start.x) * dx + (shape.z - start.z) * dz) / (dx * dx + dz * dz || 1)));
        return Math.hypot(start.x + dx * t - shape.x, start.z + dz * t - shape.z) < shape.radius;
      }
      const c = Math.cos(shape.rot), s = Math.sin(shape.rot), x = start.x - shape.x, z = start.z - shape.z;
      // The segment in the box's own axes, tested against the box one axis at a time (no temporary arrays: this runs for every collider).
      const originX = c * x - s * z, originZ = s * x + c * z, deltaX = c * dx - s * dz, deltaZ = s * dx + c * dz;
      let low = 0, high = 1;
      for (let i = 0; i < 2; i++) {
        const origin = i ? originZ : originX, delta = i ? deltaZ : deltaX, half = i ? shape.halfZ : shape.halfX;
        if (Math.abs(delta) < 1e-9) { if (Math.abs(origin) > half) return false; continue; }
        const a = (-half - origin) / delta, b = (half - origin) / delta;
        low = Math.max(low, Math.min(a, b)); high = Math.min(high, Math.max(a, b)); if (low > high) return false;
      }
      return true;
    });
  }
  private ownerIndex?: { colliders: Collider[]; owners: (string | undefined)[]; size: number; byOwner: Map<string, Collider[]> };
  /** The colliders a prop or actor owns, kept in a lookup that rebuilds only when the collider list changes. */
  private collidersOf(id: string): Collider[] {
    let index = this.ownerIndex;
    if (!index || index.colliders !== this.colliders || index.owners !== this.colliderOwners || index.size !== this.colliders.length) {
      const byOwner = new Map<string, Collider[]>();
      this.colliders.forEach((shape, i) => { const owner = this.colliderOwners[i]; if (owner !== undefined) { const list = byOwner.get(owner); if (list) list.push(shape); else byOwner.set(owner, [shape]); } });
      // An interaction edge lets walkers see the lake plants from shore without changing physical collisions.
      for (const { id, asset, x, z } of this.props.values()) {
        if (asset === "water-flower" || asset === "water-reed") byOwner.set(id, [{ type: "circle", x, z, radius: .75 }]);
      }
      index = this.ownerIndex = { colliders: this.colliders, owners: this.colliderOwners, size: this.colliders.length, byOwner };
    }
    return index.byOwner.get(id) ?? [];
  }
  // Only targets within reach can be chosen, so the costly line-of-sight test runs after the cheap distance test.
  private findNearby(previous?: string | null): string | null {
    const pos = { x: this.player.position.x, z: this.player.position.z };
    const reach = NEARBY_RANGE + 0.1;
    const propTargets = (include: (prop: Placement & { id: string }) => boolean) => {
      const result: (Placement & { id: string; colliders: Collider[] })[] = [];
      for (const prop of this.props.values()) {
        if (!include(prop)) continue;
        const colliders = this.collidersOf(prop.id);
        if (targetDistance(pos, { x: prop.x, z: prop.z, colliders }) <= reach && this.visible(prop.id, new THREE.Vector3(prop.x, 0, prop.z))) result.push({ ...prop, colliders });
      }
      return result;
    };
    const activeId = nearest(pos, propTargets(prop => this.activeTargets(prop.id) && this.available.has(prop.id)), NEARBY_RANGE, previous);
    if (activeId) return activeId;
    const targets: { id: string; x: number; z: number }[] = [];
    for (const [id, actor] of this.actors) {
      if (!actor.object.visible || (this.residentActor(id) && !this.available.has(id))) continue;
      const target = { id, x: actor.object.position.x, z: actor.object.position.z };
      if (targetDistance(pos, target) > reach || !this.visible(id, actor.object.position)) continue;
      if (this.available.has(id) || ![...this.actors].some(([otherId, other]) => other.object.visible && this.available.has(otherId) && other.object.position.distanceToSquared(actor.object.position) < 1e-8)) targets.push(target);
    }
    const actor = nearest(pos, targets, NEARBY_RANGE, previous);
    if (actor) return actor;
    return nearest(pos, propTargets(prop => !this.activeTargets(prop.id) || this.available.has(prop.id)), NEARBY_RANGE, previous);
  }
  interactNearby(): void {
    if (!this.enabled || !this.ready || this.paused || this.talking) return;
    this.retryResidentLoading();
    const id = this.findNearby(this.nearby); if (!id) return;
    this.interactTarget(id);
  }
  private target(id: string): (Vec2 & { colliders?: Collider[] }) | undefined {
    if (id === DEMI_ID) return this.demiMode === "follow" ? { x: this.demi.object.position.x, z: this.demi.object.position.z } : undefined;
    const actor = this.actors.get(id), prop = this.props.get(id);
    if (actor && actor.object.visible !== false) return { x: actor.object.position.x, z: actor.object.position.z };
    if (prop) return { x: prop.x, z: prop.z, colliders: this.collidersOf(id) };
    return undefined;
  }
  private tapRay(x: number, y: number, rect: DOMRect): THREE.Raycaster {
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(2 * (x - rect.left) / rect.width - 1, 1 - 2 * (y - rect.top) / rect.height), this.camera);
    return ray;
  }
  walkToGround(x: number, y: number): void {
    if (!this.enabled || !this.ready || this.paused || this.talking) return;
    const ray = this.tapRay(x, y, this.renderer.domElement.getBoundingClientRect());
    const point = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0)), new THREE.Vector3());
    if (!point) return;
    const canMove = walkable(this.colliders, map.bounds);
    if (!canMove(point, point)) return;
    const start = this.player.position;
    const path = canMove(start, point) ? [] : findPath(start, point, this.colliders, map.bounds, p => canMove(p, point));
    if (!path) { this.onPathBlocked(); return; }
    path.push({ x: point.x, z: point.z });
    this.auto = { path, best: Infinity, stalled: 0 };
    this.glide = null;
    this.tapMarker.position.set(point.x, .05, point.z); this.tapMarker.scale.setScalar(1); this.tapAge = 0;
  }
  private canGreet(id: string, target: THREE.Vector3, at: Vec2): boolean {
    // At this camera angle x - z is screen right. Leave the counter and both speakers clear.
    const across = at.x - at.z;
    if (id === "B" && !this.gathered) {
      const nearStand = Math.abs(across - (basketStand.x - basketStand.z)) < 1.1;
      if (nearStand && at.x + at.z < basketStand.x + basketStand.z) return false;
      if ((nearStand || Math.abs(across - (target.x - target.z)) < .9) && !this.colliderOwners.includes(basketStand.id)) return false;
    }
    if (this.mokaView?.basket === "delivered" && !this.gathered) {
      if (id === "v1j2" && across > target.x - target.z - .5) return false;
      if (id === "B" && across < target.x - target.z + .5) return false;
    }
    return this.visible(id, target, at);
  }
  interactTarget(id: string): void {
    if (!this.enabled || !this.ready || this.paused || this.talking) return;
    if (id === DEMI_ID) { this.tapDemi(); return; }
    const target = this.target(id); if (!target) return;
    if ((this.activeTargets(id) || this.residentActor(id)) && !this.available.has(id)) return;
    const actor = this.actors.get(id);
    if (actor && !this.available.has(id) && [...this.actors].some(([otherId, other]) => this.available.has(otherId) && other.object.position.distanceToSquared(actor.object.position) < 1e-8)) return;
    this.tapMarker.position.set(target.x, .05, target.z); this.tapMarker.scale.setScalar(this.targetRingScale(id)); this.tapAge = 0;
    const playerPosition = this.player.position;
    const targetPosition = new THREE.Vector3(target.x, 0, target.z);
    const inView = (at: Vec2) => this.canGreet(id, targetPosition, at);
    if (!nearest(playerPosition, [{ id, ...target }]) || !inView(playerPosition)) {
      this.input = { x: 0, z: 0 };
      const route = id === "moka-workshop-dropoff" && this.mokaView?.basket === "player" ? this.mokaView.route : null;
      const waypoints = route ? quest.routes[route === "shortcut" ? "a" : "b"].waypoints.map(key => map.zones[key]!) : [];
      const path = waypoints.length ? findPathVia(playerPosition, waypoints, target, this.colliders, map.bounds, inView) : findPath(playerPosition, target, this.colliders, map.bounds, inView);
      this.auto = path ? { id, path, best: Infinity, stalled: 0 } : undefined;
      if (!path) this.onPathBlocked();
      return;
    }
    this.auto = undefined;
    const prop = this.props.get(id);
    const dx = target.x - playerPosition.x, dz = target.z - playerPosition.z;
    // At 45° the camera projects x - z horizontally. Take one clear step before greeting a hidden actor.
    if (actor?.character && !this.gathered && Math.abs(dx - dz) < .9) {
      const clear = walkable(this.colliders, map.bounds);
      const side = dx < dz ? 1 : -1, depth = dx + dz > 0 ? -1 : 1;
      const seat = walkable(this.colliders, map.bounds, .12);
      let stop: Vec2 | undefined;
      // At a busy counter an oblique step can clear both faces without leaving greeting range.
      for (const [across, back] of [[.56, .082], [.50, .31]] as const) {
        for (const sign of [side, -side]) {
          const spot = { x: target.x + depth * back + sign * across, z: target.z + depth * back - sign * across };
          if (!clear(playerPosition, spot) || !inView(spot)) continue;
          stop ??= spot;
          if (seat(spot, flankSpot(spot, sign < 0 ? -1 : 1))) { stop = spot; break; }
        }
        if (stop) break;
      }
      if (stop) {
        this.input = { x: 0, z: 0 };
        this.auto = { id, path: [stop], best: Infinity, stalled: 0 };
        return;
      }
    }
    this.input = { x: 0, z: 0 }; this.pace = 0; this.glide = null;
    if (dx || dz) {
      // Limit the turn away from the camera after an oblique approach. Both look across the gap.
      const pair = actor?.character && !this.gathered && Math.abs(dx - dz) > .45;
      const facing = pair ? dialogueYaw : Math.atan2;
      this.player.rotation.y = facing(dx, dz, .83);
      if (actor?.character) actor.object.rotation.y = facing(-dx, -dz, DIALOGUE_TURN[id]);
    }
    this.talking = id; this.focusSpeaker(id);
    const examining = prop && !this.activeTargets(id);
    // Only one of Tors's last answers has these stops, so their chime would tell the answers apart (G1).
    const bellStop = this.orView?.phase === "bell_delivery" && this.activeTargets(id);
    if (!bellStop && (!examining || !measureQuiet())) sfx.greet();
    this.onInteract(examining ? `examine:${prop.zone ? `${prop.asset}.${prop.zone}` : prop.asset}` : id);
  }
  hitTargetAt(clientX: number, clientY: number): string | null {
    if (!this.enabled || !this.ready || this.paused || this.talking) return null;
    this.retryResidentLoading();
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (!rect.width || !rect.height || clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom) return null;
    // Markers float above their owners' hit boxes and can overlap scenery.
    let marked: string | null = null, closest = MARKER_SIZE_PX;
    for (const id of this.available) {
      const marker = this.visibleMarker(id);
      if (!marker || id === this.guideTarget) continue;
      const p = marker.getWorldPosition(new THREE.Vector3()).project(this.camera);
      if (Math.abs(p.z) > 1) continue;
      const distance = Math.hypot(clientX - rect.left - (p.x + 1) * rect.width / 2, clientY - rect.top - (1 - p.y) * rect.height / 2);
      if (distance < closest) { marked = id; closest = distance; }
    }
    if (marked) return marked;
    // The flame is batched into the scenery. It and the shelf open the same confirmed task.
    if (this.available.has("moka-display") && this.props.has("moka-display")) {
      const { x, z } = POMU_HEARTH;
      const p = new THREE.Vector3(x, this.nature.heightAt(x, z) + .38, z).project(this.camera);
      const radius = Math.max(24, .26 * rect.height / (this.camera.top - this.camera.bottom));
      if (Math.abs(p.z) <= 1 && Math.hypot(clientX - rect.left - (p.x + 1) * rect.width / 2, clientY - rect.top - (1 - p.y) * rect.height / 2) <= radius) return "moka-display";
    }
    // A delivered prop stays in the scene. Hit its visible surface, never its padding or the ground behind it.
    const ray = this.tapRay(clientX, clientY, rect);
    const depth = (object: THREE.Object3D) => ray.intersectObject(object).find(hit => shown(hit.object))?.distance ?? Infinity;
    let surface: string | null = null, limit = Infinity;
    for (const id of ERRAND_PROPS) {
      const object = this.propObjects.get(id);
      if (!object || this.props.has(id) || !shown(object)) continue;
      const distance = depth(object);
      if (distance < limit) { surface = id; limit = distance; }
    }
    const candidates: { id: string; distance: number; available: boolean }[] = [];
    for (const id of [...this.actors.keys(), ...this.props.keys(), DEMI_ID]) {
      const target = this.target(id); if (!target || ((this.activeTargets(id) || this.residentActor(id)) && !this.available.has(id))) continue;
      const actor = this.actors.get(id), object = actor?.character?.object ?? this.propObjects.get(id) ?? (id === DEMI_ID ? this.demi.object : undefined);
      const box = object ? new THREE.Box3().setFromObject(object) : new THREE.Box3();
      if (box.isEmpty()) box.set(new THREE.Vector3(target.x, 0, target.z), new THREE.Vector3(target.x, .6, target.z));
      let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
      for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) {
        const p = new THREE.Vector3(x, y, z).project(this.camera);
        const sx = rect.left + (p.x + 1) * rect.width / 2, sy = rect.top + (1 - p.y) * rect.height / 2;
        left = Math.min(left, sx); right = Math.max(right, sx); top = Math.min(top, sy); bottom = Math.max(bottom, sy);
      }
      const cx = (left + right) / 2, cy = (top + bottom) / 2;
      if (Math.abs(clientX - cx) > Math.max(24, (right - left) / 2) || Math.abs(clientY - cy) > Math.max(24, (bottom - top) / 2)) continue;
      if (surface && (!object || depth(object) >= limit)) continue;
      candidates.push({ id, distance: Math.hypot(clientX - cx, clientY - cy), available: this.available.has(id) });
    }
    candidates.sort((a, b) => Number(b.available) - Number(a.available) || a.distance - b.distance || a.id.localeCompare(b.id));
    return candidates[0]?.id ?? surface;
  }
  private async ground(): Promise<void> {
    const asset = manifest[map.terrain.asset];
    if (!asset) throw new Error("Missing terrain asset");
    // Start the real load at once. Only when it fails do we probe whether the file is simply absent (a dev server answers 200 with HTML).
    try { this.nature.build(await this.place(map.terrain), this.colliders); return; } catch (error) {
      const response = await fetch(assetUrl(asset.path)).catch(() => undefined);
      if (!response || !(response.status === 404 || (response.ok && response.headers.get("content-type")?.includes("text/html")))) throw error;
    }
    const polygon = (points: Vec2[]) => points.map(point => new THREE.Vector2(point.x, -point.z));
    const shape = new THREE.Shape(polygon(map.bounds.outer));
    for (const hole of map.bounds.holes) shape.holes.push(new THREE.Path(polygon(hole)));
    const ground = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshStandardMaterial({ color: "#52647A", side: THREE.DoubleSide }));
    ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; this.scene.add(ground);
  }
  private load(key: string): Promise<GLTF> {
    const asset = manifest[key];
    if (!asset || !/^assets\/abraxas\/[\w/-]+\.glb$/.test(asset.path) || asset.path.includes("..")) return Promise.reject(new Error(`Invalid asset: ${key}`));
    if (!this.models.has(key)) this.models.set(key, this.loader.loadAsync(assetUrl(asset.path)).catch(error => { this.models.delete(key); throw error; }));
    return this.models.get(key)!;
  }
  /** A frozen subtree keeps its current matrices: three skips composing and multiplying them every frame. */
  private freeze(root: THREE.Object3D, frozen: boolean): void {
    root.traverse(node => { node.matrixAutoUpdate = !frozen; node.matrixWorldAutoUpdate = !frozen; });
  }
  private async place(placement: Placement): Promise<THREE.Object3D> {
    const gltf = await this.load(placement.asset); const object = gltf.scene.clone();
    const terrain = placement.asset === map.terrain.asset;
    const cover = GROUND_COVER.test(placement.asset), castsShadow = !terrain && !cover;
    object.traverse(child => { if (child instanceof THREE.Mesh) { child.castShadow = castsShadow; child.receiveShadow = terrain || castsShadow; } });
    object.position.set(placement.x, terrain ? 0 : this.nature.heightAt(placement.x, placement.z), placement.z); object.rotation.y = placement.rot ?? 0;
    if (!terrain) this.nature.dress(object, placement.asset);
    object.scale.setScalar(manifest[placement.asset]!.scale * (placement.scale ?? 1));
    if (placement.asset === "entrance-house") {
      // Keep door widths and collision footprints fixed across squat lodges and tall archive towers.
      object.scale.y *= placement.x < 0 ? 1.34 : placement.z < 4 ? .79 : placement.x < 6 ? 1.08 : .9;
    }
    // Placed props never move (wind and sway run in shaders), so their matrices are computed once instead of every frame.
    // The lake plants are the exception: the water bobs them by writing their transforms.
    // Ground cover is drawn instanced; the placed object stays out of the scene and only supplies its hit box.
    if (!cover) this.scene.add(object);
    if (!/^water-/.test(placement.asset)) { object.updateMatrixWorld(true); this.freeze(object, true); }
    if (cover) this.groundCover.add(object);
    return object;
  }
  private character(key: string, parent: THREE.Group): Character {
    const figure = new TurnFigure(key);
    parent.add(figure.object);
    if (key === "char-a") this.blobs.add(figure.object, .91, 1.54);
    else this.blobs.add(parent);
    const character: Character = { object: figure.object, figure }; this.characters.push(character); this.animate(character, "idle"); return character;
  }
  /**
   * While a line is being spoken, the player and the speaker lean slightly toward each other. It follows the
   * conversation partner only, and stops while choices are on screen so no actor is singled out during a choice.
   */
  private attendSpeaker(id: string | null | undefined): void {
    const speaking = id && !this.enabled && !this.choiceHeld ? this.actors.get(id) : undefined;
    const side = speaking ? screenSide(speaking.object.position.x - this.player.position.x, speaking.object.position.z - this.player.position.z) : 0;
    this.playerCharacter?.figure.attend(side);
    for (const actor of this.actors.values()) actor.character?.figure.attend(actor === speaking ? -side : 0);
  }
  /** The resident being walked to turns toward the player as they come close, instead of facing the wrong way until the greeting. */
  private noticeApproach(id: string, mutual = false): void {
    const actor = this.actors.get(id); if (!actor?.character) return;
    const dx = actor.object.position.x - this.player.position.x, dz = actor.object.position.z - this.player.position.z;
    if (!this.gathered && Math.hypot(dx, dz) >= 2.4) return;
    if (mutual && id === "B" && this.talking === "v1j2") {
      actor.object.rotation.y = dialogueYaw(-dx, -dz, DIALOGUE_TURN.B);
      this.player.rotation.y = dialogueYaw(dx, dz, .83);
      return;
    }
    actor.object.rotation.y = Math.atan2(-dx, -dz);
    if (mutual) this.player.rotation.y = Math.atan2(dx, dz);
  }
  private animate(character: Character | undefined, name: string): void {
    if (!character || character.current === name) return;
    character.figure.play(name as "idle" | "walk" | "talk"); character.current = name;
  }
  private label(character = false): THREE.Sprite {
    const canvas = document.createElement("canvas"); canvas.width = canvas.height = 128; const ctx = canvas.getContext("2d")!;
    // Design-system tokens: `marker` star gold with its `star-edge` rim, and the `ink` glyph (12.6:1 on the gold).
    ctx.fillStyle = "#FFE082"; ctx.strokeStyle = "#C79A2E"; ctx.lineWidth = 6; ctx.beginPath();
    if (character) {
      ctx.moveTo(6, 122); ctx.arc(67, 59, 54, 2.79, 1.88); ctx.closePath();
      ctx.strokeStyle = "#231C35"; ctx.lineJoin = "round"; ctx.lineWidth = 9;
    } else ctx.arc(64, 64, 58, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#231C35"; ctx.font = "bold 96px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("!", character ? 67 : 64, character ? 63 : 68);
    const marker = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, toneMapped: false })); marker.visible = false; return marker;
  }
  private ring(color: string, opacity: number): THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial> {
    const ring = new THREE.Mesh(new THREE.RingGeometry(.25, .3, 32), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    ring.rotation.x = -Math.PI / 2; ring.visible = false; return ring;
  }
  private targetRingScale(id: string): number {
    const object = this.actors.get(id)?.character?.object ?? this.propObjects.get(id);
    if (!object) return 1;
    const size = new THREE.Box3().setFromObject(object).getSize(new THREE.Vector3());
    return Math.max(1, Math.hypot(size.x, size.z) / .6);
  }
  private resize(keepCamera = false): void {
    const parent = this.renderer.domElement.parentElement!;
    const w = parent.clientWidth, h = parent.clientHeight;
    if (!w || !h) return;
    this.viewAspect = w / h; this.paused = h > w || parent.inert;
    const mobile = navigator.maxTouchPoints > 0 || Math.min(w, h) < 600;
    const ratio = Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 2, QUALITY_STEPS[this.qualityStep]!.pixelRatio);
    const shadowSize = Math.min(mobile ? 1024 : 2048, Math.max(512, 2 ** Math.ceil(Math.log2(Math.max(w, h) * ratio))));
    this.renderer.setPixelRatio(ratio);
    this.effects?.resize(mobile, this.renderer.getPixelRatio()); this.motes.resize(this.renderer.getPixelRatio()); this.lightFlower?.resize(this.renderer.getPixelRatio(), QUALITY_STEPS[this.qualityStep]!.flora); this.nature.resize(mobile, QUALITY_STEPS[this.qualityStep]!.flora);
    this.camera.near = .1; this.camera.far = 100; this.renderer.setSize(w, h);
    if (!keepCamera) this.updateCamera(0, true);
    // After updateCamera, which measures the view height for the new size.
    this.lights.resize(Math.max(this.viewHalfHeight, this.cameraHalfHeight), this.viewAspect, shadowSize);
    this.renderer.shadowMap.needsUpdate = true;
  }
  // Only camera visibility changes here. Roles, collision shapes and interaction anchors stay put.
  private framePair(id?: string): void {
    if (this.framed === id) return;
    this.framed = id;
    const subjects = id ? [this.player.position, this.demi.object.position, this.actors.get(id)!.object.position] : undefined;
    this.nature.frameSubjects(subjects);
    if (this.gathered) return;
    const cast = ["A", "B", "C", "D"].map<THREE.Object3D | undefined>(key => this.actors.get(key)?.object);
    // The crystal planter behind the bell can line up with the hood in a close shot.
    cast.push(this.propObjects.get("prop-7"));
    // The bread recipient sits behind the report button and the farewell subtitle.
    const neighbor = this.mokaProps?.objects.get("moka-tired-neighbor");
    if (neighbor && id === "B") neighbor.visible = false;
    else cast.push(neighbor);
    for (const other of cast) if (other) {
      other.visible = !subjects || subjects.includes(other.position) || !subjects.some(at => {
        const dx = other.position.x - at.x, dz = other.position.z - at.z;
        return Math.abs(dx - dz) < .62 && Math.abs(dx + dz) < 2.5;
      });
    }
  }
  private updateCamera(dt: number, snap = false): void {
    const height = this.renderer.domElement.clientHeight;
    if (!height) return;
    const speaker = this.speaker ? this.target(this.speaker) : undefined;
    const choices = this.panelTop === null ? undefined : { top: this.panelTop - this.renderer.domElement.getBoundingClientRect().top, viewportHeight: height, board: !this.choiceHeld };
    const crossing = this.crossing?.group.visible ? this.crossing : null;
    // Keep the original framing independent of the rotating silhouette.
    if (snap) this.viewHalfHeight = THREE.MathUtils.clamp(SPRITES.player!.height * height / 148, 1.78, 3.25);
    const lakeside = this.talking === "lake" && choices;
    const gate = this.demiMode === "gate" && !this.enabled;
    let group: { focus: THREE.Vector3; halfHeight: number } | undefined, framed: string | undefined;
    if (this.titleVisible) {
      group = titleView(this.player.position, this.viewAspect);
    } else if (lakeside) {
      group = lakesideView(this.player.position, this.demi.object.position, height, this.viewHalfHeight, lakeside.top);
    } else if (gate && !choices && this.gateLight?.moment !== "hold") {
      group = landmarkView(GATE_CROWN, this.player.position, this.demi.object.position, height, this.viewHalfHeight, 98);
    } else if (this.reading && !this.enabled && !choices) {
      group = landmarkView(this.reading.selen.position.clone().setY(.95), this.reading.book, this.player.position, height, this.viewHalfHeight, 128);
    } else if (this.workFocus && !choices) {
      group = { focus: this.workFocus.clone().setY(.18), halfHeight: 1.26 };
    } else if (this.naming && !choices) {
      group = lakesideView(this.player.position, this.demi.object.position, height, .695, height * .76);
    } else if (this.gathered && !this.enabled && this.demiMode !== "follow") {
      group = courtView(COURT, height, this.viewHalfHeight, choices?.top, !!this.companionWalk);
    } else if (this.postman.visible || (!this.enabled && (speaker || choices))) {
      const partner = gate || (this.postman.visible && this.openingWalk) ? this.demi.object.position
        : speaker && !this.postman.visible ? new THREE.Vector3(speaker.x, 0, speaker.z) : this.player.position;
      // Apply the same two-shot to every speaker. Always reserve the full strip above a choice.
      const talkHeight = this.farewellBeat ? .94 : 1.26;
      const close = !choices && speaker && this.speaker && this.speaker === this.talking && this.actors.get(this.speaker)?.character
        && this.player.position.distanceToSquared(partner) <= talkHeight ** 2;
      if (close || (this.talking === "B" && this.speaker === "B" && this.mokaView?.phase === "report")) framed = this.talking;
      group = close
        ? dialogueView(this.player.position, partner, talkHeight, {
            top: Math.min(height * .62, this.speechTop ?? height), viewportHeight: height,
            demi: this.demiMode === "sit" ? this.demi.object.position : undefined,
          })
        : dialogueView(this.player.position, partner, this.viewHalfHeight, choices);
    }
    this.framePair(framed);
    const desired = crossing ? 1.28 : group?.halfHeight ?? this.viewHalfHeight;
    // A choice is a still frame from the first render, including its save and any viewport changes.
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (this.naming || this.workFocus || (group && choices) || (still && (group || this.cameraHalfHeight !== desired))) snap = true;
    // Leave the gathered guardians below the objective as the gate walk begins.
    const hudOffset = this.gathered ? Math.min(.25, 80 / height) : 0;
    const focus = crossing ? crossing.focus : this.briefing ? this.cameraTarget
      : group ? group.focus
      : this.enabled ? this.player.position.clone().add(new THREE.Vector3(this.input.x, 0, this.input.z).multiplyScalar(.25)).add(new THREE.Vector3(1, -Math.sqrt(2) / Math.tan(THREE.MathUtils.degToRad(35)), 1).normalize().multiplyScalar(-this.viewHalfHeight * (.12 + hudOffset))) : this.cameraTarget;
    if (snap) {
      // Even on alternate-frame shadows a camera cut needs the new shadow map immediately.
      if (this.camera.top !== desired || !this.cameraTarget.equals(focus)) this.renderer.shadowMap.needsUpdate = true;
      this.cameraTarget.copy(focus); this.cameraVelocity.set(0, 0, 0);
    } else for (const axis of ["x", "y", "z"] as const) [this.cameraTarget[axis], this.cameraVelocity[axis]] = smoothDamp(this.cameraTarget[axis], focus[axis], this.cameraVelocity[axis], .2, dt);
    const target = this.cameraTarget.clone();
    const offset = this.titleVisible ? TITLE_OFFSET : CAMERA_OFFSET;
    this.camera.position.copy(target).add(offset); this.camera.lookAt(target); this.camera.updateMatrixWorld();
    this.cameraHalfHeight = snap ? desired : this.cameraHalfHeight + (desired - this.cameraHalfHeight) * (1 - Math.exp(-5 * dt));
    this.camera.left = -this.cameraHalfHeight * this.viewAspect; this.camera.right = -this.camera.left; this.camera.top = this.cameraHalfHeight; this.camera.bottom = -this.cameraHalfHeight; this.camera.updateProjectionMatrix();
    const pixel = 2 * this.cameraHalfHeight / height;
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(this.camera.quaternion);
    // Every marker floats on the same slow beat (design system: progress marker drifts up and down); still under reduced motion.
    const bob = still ? 0 : 3 * Math.sin(performance.now() / 1000 * Math.PI * 2 / 2.4);
    for (const actor of this.actors.values()) {
      if (!actor.marker.visible) continue;
      const box = actor.character ? new THREE.Box3().setFromObject(actor.character.object) : new THREE.Box3().setFromCenterAndSize(actor.object.position.clone().add(new THREE.Vector3(0, .3, 0)), new THREE.Vector3(0, .6, 0));
      this.placeMarker(actor.marker, box, up, pixel, bob, !!actor.character);
    }
    // Reuse one marker for the confirmed destination, even while a stand is also tappable.
    const prop = this.enabled && this.propTarget ? this.propObjects.get(this.propTarget) : undefined;
    if (prop?.visible) {
      if (!this.propMarker) { this.propMarker = this.label(); this.scene.add(this.propMarker); }
      const box = new THREE.Box3().setFromObject(prop);
      // Keep projecting the marker while the HUD arrow takes its place.
      this.propMarker.visible = !box.isEmpty();
      if (this.propMarker.visible) this.placeMarker(this.propMarker, box, up, pixel, bob);
    } else if (this.propMarker) this.propMarker.visible = false;
    // Shadows are fitted around the ground at the middle of the view, which sits up-screen of the player.
    this.lights.update(dt, target.addScaledVector(offset, -target.y / offset.y), Math.max(this.viewHalfHeight, desired), this.cameraHalfHeight);
  }
  private placeMarker(marker: THREE.Sprite, box: THREE.Box3, up: THREE.Vector3, pixel: number, bob: number, character = false): void {
    const size = box.getSize(new THREE.Vector3());
    // Anchor to the crown on characters and limit lift from the far edge of flat props.
    const depth = character ? 0 : Math.min(size.y, Math.abs(up.x) * size.x + Math.abs(up.z) * size.z);
    const top = (Math.abs(up.y) * size.y + depth) / 2;
    marker.scale.set(MARKER_SIZE_PX * pixel, MARKER_SIZE_PX * pixel, 1);
    const lift = top / pixel + (character ? -10 : 8) + bob + MARKER_SIZE_PX / 2;
    marker.userData.liftPx = lift;
    const point = box.getCenter(new THREE.Vector3()).addScaledVector(up, lift * pixel);
    if (character) point.addScaledVector(SCREEN_RIGHT, .25);
    marker.position.copy(marker.parent!.worldToLocal(point));
  }
  /** Applies the governor's step: lower after slow frames, or back up when a 30 fps cap means drawing less saved nothing. */
  private applyQuality(step: number): void {
    this.qualityStep = step;
    this.resize(true);
  }
  private updateShadows(): void {
    // The craft camera is still between cuts. Keep animating the scene but reuse every other shadow map.
    const cadence = QUALITY_STEPS[this.qualityStep]!.shadowEvery;
    const every = this.panelTop !== null && !this.choiceHeld ? Math.max(2, cadence) : cadence;
    const shadow = this.renderer.shadowMap;
    shadow.autoUpdate = every === 1;
    if (every > 1 && this.frameCount % every === 0) shadow.needsUpdate = true;
  }
  private tick(): void {
    if (document.hidden) return;
    // The opening film covers the whole canvas; drawing the village behind it only slows the video down.
    if (this.ready && this.frameCount % 10 === 0) this.covered = !!document.querySelector(".cinematic");
    if (this.covered) { setAmbience(false); this.frameCount++; this.lastTime = 0; this.frame = requestAnimationFrame(() => this.tick()); return; }
    const now = performance.now() / 1000, elapsed = this.lastTime ? now - this.lastTime : 0, dt = Math.min(elapsed, .05); this.lastTime = now;
    if (this.ready) { const next = this.governor.sample(elapsed); if (next !== null) this.applyQuality(next); }
    let moving = false, distance = 0;
    const storyPaused = this.paused || this.menuOpen;
    const together = this.companionWalk && this.demiMode === "lead" ? this.companionWalk : undefined;
    if (together && !storyPaused) {
      distance = this.stepCompanion(reducedMotion?.matches ? Infinity : dt);
      moving = distance > 1e-6;
    } else if (this.openingWalk && this.ready && !storyPaused) {
      distance = this.stepOpening(elapsed);
      moving = distance > 1e-6;
    } else if (this.enabled && this.ready && !this.paused && this.auto) {
      const target = this.auto.id ? this.target(this.auto.id) : this.auto.path.at(-1);
      if (!target) this.auto = undefined;
      else {
        // Start gently and slow into the last steps; the walk is the same path at a pace between 0 and 1.
        this.pace = Math.min(paceToward(this.pace, 1, dt), arrivalPace(pathLength(this.player.position, this.auto.path)));
        if (this.auto.id) this.noticeApproach(this.auto.id);
        const result = followPath({ position: { x: this.player.position.x, z: this.player.position.z }, path: this.auto.path, best: this.auto.best, stalled: this.auto.stalled, status: "walking" }, target, this.colliders, map.bounds, dt * this.pace);
        const dx = result.position.x - this.player.position.x, dz = result.position.z - this.player.position.z;
        distance = Math.hypot(dx, dz); moving = distance > 1e-6;
        if (moving) { this.player.rotation.y = Math.atan2(dx, dz); this.player.position.set(result.position.x, 0, result.position.z); }
        this.auto.path = result.path; this.auto.best = result.best; this.auto.stalled = result.stalled;
        if (result.status !== "walking") { const id = this.auto.id; this.auto = undefined; if (result.status === "blocked") this.onPathBlocked(); else if (id) this.interactTarget(id); }
      }
    } else if (this.enabled && this.ready && !this.paused && (this.input.x || this.input.z || (this.glide && this.pace > .02))) {
      // Held input walks at full pace; after a release the walk carries on in the same direction while the pace runs out.
      const held = !!(this.input.x || this.input.z);
      if (held) this.glide = { ...this.input };
      this.pace = paceToward(this.pace, held ? 1 : 0, dt);
      const before = this.player.position, next = step({ x: before.x, z: before.z }, held ? this.input : this.glide!, dt * this.pace, this.colliders, map.bounds);
      const dx = next.x - before.x, dz = next.z - before.z; distance = Math.hypot(dx, dz); moving = distance > 1e-6;
      if (moving) { this.player.rotation.y = Math.atan2(dx, dz); this.player.position.set(next.x, 0, next.z); }
    } else { this.pace = 0; this.glide = null; }
    // Paths and standing spots are flat; out on the meadow the player walks over its low mounds.
    this.player.position.y = this.nature.heightAt(this.player.position.x, this.player.position.z);
    this.animate(this.playerCharacter, moving ? "walk" : "idle");
    // Footsteps follow the distance actually covered, so they stop with the player at walls and in dialogue.
    if (moving) this.playerCharacter?.figure.advanceStride(distance);
    if (moving && !together) {
      this.stride += distance;
      if (this.stride >= PLAYER_STRIDE) {
        this.stride %= PLAYER_STRIDE;
        sfx.step(surfaceAt(this.player.position.x, this.player.position.z, this.footing()), this.answerRoute());
      }
    } else this.stride = 0;
    setAmbience(true);
    // Let the ears and tail clear nearby furniture when space permits, retaining the narrow route through doors.
    if (!this.choiceHeld) {
      const path = walkable(this.colliders, map.bounds, .12), room = walkable(this.colliders, map.bounds, .34);
      this.demi.update(this.player.position, dt, (a, b, wide) => (wide ? room : path)(a, b));
    }
    if (!this.choiceHeld) this.updateDemiPlay(dt, moving);
    if (!storyPaused && !this.choiceHeld && this.demiPath) {
      const result = followPath({ position: this.demi.object.position, ...this.demiPath, status: "walking" }, this.demiPath.target, this.colliders, map.bounds, dt);
      this.demi.walkTo(result.position);
      this.demiPath = result.status === "walking" ? { ...this.demiPath, path: result.path, best: result.best, stalled: result.stalled } : undefined;
      if (!this.demiPath) this.demi.face(this.player.position);
    }
    this.demi.object.position.y = this.nature.heightAt(this.demi.object.position.x, this.demi.object.position.z);
    // A workbench or a customer can start a conversation that a guardian answers.
    const talking = this.speaker ?? (this.briefing ? null : this.talking);
    for (const [id, actor] of this.actors) {
      if (id === "B" && actor.character) {
        const beat = this.talking === "B" ? this.farewellBeat : 0;
        actor.character.figure.seedPose = this.mokaView?.phase === "report" || beat >= 5 ? "hidden"
          : beat === 4 ? "tuck" : beat === 1 ? "peek" : beat ? "show" : "rest";
      }
      const speaking = !this.enabled && talking === id && !this.choiceHeld;
      this.animate(actor.character, moving && together?.id === id ? "walk" : speaking ? "talk" : "idle");
    }
    this.attendSpeaker(talking);
    const nearby = this.enabled && this.ready && !this.paused && !this.talking ? this.findNearby(this.nearby) : null;
    if (nearby !== this.nearby) { this.nearby = nearby; if (nearby) this.nearbyMarker.scale.setScalar(this.targetRingScale(nearby)); this.onNearbyChange(nearby ? { id: nearby, available: true, examine: this.props.has(nearby) && !this.activeTargets(nearby) } : null); }
    this.nearbyMarker.visible = !!nearby;
    if (nearby) { const target = this.target(nearby)!; this.nearbyMarker.position.set(target.x, .04, target.z); }
    this.tapAge += dt; updateTapRing(this.tapMarker, this.tapAge);
    this.motes.update(dt); this.pops.update(dt);
    // The ring eases out when a walk ends or a drag takes over, and keeps its last spot while it does.
    const destination = this.auto?.path.at(-1);
    this.destinationAlpha = destinationFade(this.destinationAlpha, !!destination, dt, !!reducedMotion?.matches);
    if (destination) this.destinationMarker.position.set(destination.x, .04, destination.z);
    setDestinationFade(this.destinationMarker, this.destinationAlpha);
    // Characters far outside the view are not posed or drawn, so their animation, spring and matrix work is skipped until they come back.
    const reach = Math.hypot(this.cameraHalfHeight * this.viewAspect, this.cameraHalfHeight / Math.sin(THREE.MathUtils.degToRad(35))) + 3;
    // In a crowd, characters beyond the nearest FULL_RATE are posed on alternate frames with the time they skipped.
    // The village's own cast is smaller than FULL_RATE, so every visible character is still posed every frame.
    const near: { character: Character; distance: number }[] = [];
    for (const character of this.characters) {
      const at = character.object.parent!.position, distance = Math.hypot(at.x - this.cameraTarget.x, at.z - this.cameraTarget.z);
      // A skipped character simply keeps its last pose.
      character.far = distance > reach; character.pending = (character.pending ?? 0) + dt;
      if (!character.far) near.push({ character, distance });
    }
    if (near.length > FULL_RATE) near.sort((a, b) => a.distance - b.distance);
    near.forEach(({ character }, rank) => {
      if (rank >= FULL_RATE && (rank + this.frameCount) % 2) return;
      const elapsed = character.pending!; character.pending = 0;
      character.figure.update(elapsed, this.choiceHeld);
    });
    if (!storyPaused) {
      this.crossing?.update(dt, !!reducedMotion?.matches);
      this.gateLight?.update(dt, !!reducedMotion?.matches);
      if (this.readingLight?.mesh.visible) this.showReadingLight(true, dt);
      if (this.bell?.parent && !this.choiceHeld) {
        this.bellAge = reducedMotion?.matches ? 1 : Math.min(1, this.bellAge + dt / .72);
        const swing = Math.sin(4 * Math.PI * this.bellAge) * (1 - this.bellAge);
        const side = Math.sin(Math.PI / 4 - this.actors.get("D")!.object.rotation.y);
        this.bell.rotation.set(-.08 - swing * .33, .49 * side, .1 * side + swing * .42);
      }
    }
    this.updateCamera(this.postman.visible ? elapsed : dt);
    this.updateGuide();
    this.blobs.update();
    this.effects?.update(dt, this.player.position, this.camera);
    this.lightFlower?.update(dt, this.camera, measureQuiet());
    if (reducedMotion?.matches) this.sanctuary.setFestivalLights(false);
    else if (!storyPaused) this.sanctuary.update(dt);
    // Trees and bushes in front of a character, or of an errand prop that can be tapped now, turn see-through around it.
    const figures = [this.player.position];
    if (this.demi.object.visible) figures.push(this.demi.object.position);
    for (const actor of this.actors.values()) if (actor.character && !actor.character.far && actor.object.visible) figures.push(actor.object.position);
    for (const id of this.available) { const object = this.propObjects.get(id); if (object?.visible && object.position.distanceToSquared(this.player.position) < 64) figures.push(object.position); }
    this.nature.update(dt, this.player.position, this.camera, figures, this.enabled && !storyPaused, this.demi.object.visible ? this.demi.object.position : undefined);
    this.groundCover.update(this.camera);
    this.updateShadows();
    this.frameCount++;
    if (this.ready) this.renderer.render(this.scene, this.camera); this.frame = requestAnimationFrame(() => this.tick());
  }
}
