import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { step, walkable } from "../core/world/move";
import { approachActor, findPath, findPathVia, followPath } from "../core/world/autowalk";
import { arrivalPace, paceToward, pathLength, smoothDamp } from "./motion";
import { DEMI_FOLLOW, DEMI_RESTED, pickDemiSpot, stepDemiPlay, tapDemi, type DemiPlay, type DemiSpot } from "../core/world/demi-play";
import { destinations, nearest, targetDistance } from "../core/world/nearby";
import type { Bounds, Collider, Vec2 } from "../core/world/types";
import { translations } from "../content";
import { DreamEffects } from "./dream-effects";
import { nextLoadingTurn } from "./loading";
import { Nature } from "./nature";
import { Becoming } from "./becoming";
import { Homeward, prepareShore } from "./homeward";
import type { Sky } from "../core/constellation";
import { Sanctuary } from "./sanctuary";
import { farewellLeg, type Visit } from "./farewell";
import { firstGuide, firstStep, forkWalk, OPENING_SIGHTS, OPENING_STOPS, openingFrame, type OpeningStop, type OpeningView, type Passage } from "./opening-path";
import { COURT, GUESTS, courtFrame, festivalStroll, type Guest } from "./festival";
import { GuardianAside } from "./guardian-aside";
import { LittlePost } from "./little-post";
import { LightRig } from "./light-rig";
import { pairFrame, conversationYaw, dialogueFocus, VIEW_UP } from "./feedback";
import type { MokaView } from "../core/moka-errand";
import { MokaProps } from "./moka-props";
import { ResidentProps } from "./resident-props";
import type { ResidentView } from "../core/residents";
import quest from "../../../content/quests/moka-errand.json";
import { hatchlingShell } from "./hatching";
import { Demi, flankSpot, type DemiMode } from "./demi";
import { BlobShadows } from "./blob-shadows";
import { measureQuiet, setAmbience, setMeasureQuiet, sfx } from "../ui/sfx";
import { STONE_YARD_ZONES, surfaceAt, type FootingMap } from "./footing";
import { assetUrl } from "../asset-url";
import { QualityGovernor, QUALITY_STEPS, fixedDrawingBuffer, renderSurface, type RenderSurface } from "./quality";
import { createDestinationRing, createTapRing, destinationFade, setDestinationFade, updateTapRing } from "./tap-ring";
import { MoteBursts, Pops } from "./juice";
import { FOOT_SPACING, loadSpriteTexture, screenSide, SpriteFigure, SPRITES } from "./sprite-figure";
import { FIGURE_LIGHT } from "./figure-light";
import { returnGesture } from "./return-gesture";
import type { PathSpec } from "./path-field";
import { LightFlower } from "./light-flower";
import { GROUND_COVER, GroundCover } from "./ground-cover";

// Characters nearer the camera than this many others are posed every frame.
const FULL_RATE = 12;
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
// Where the camera sits relative to the point it looks at: down at 35 degrees along (-1, -, -1).
const CAMERA_OFFSET = new THREE.Vector3(10, 10 * Math.tan(THREE.MathUtils.degToRad(35)) * Math.SQRT2, 10);
const NEARBY_RANGE = .85;
const STORY_PLACES = ["lake", "plaza", "gate"];
const OBJECTIVE_ONLY = new Set([...STORY_PLACES, "lumi-neighbor-1", "lumi-neighbor-2", "echo-borrower", "or-fisher", "or-merchant"]);

// Errand walk-ons stand on zones, not in the map's actor list, so their models are named here.
const WALK_ON_ASSET: Record<string, string> = { "lumi-neighbor-1": "resident-villager-a", "lumi-neighbor-2": "resident-villager-b", "echo-borrower": "resident-villager-b", "or-fisher": "resident-fisher", "or-merchant": "resident-merchant" };

// Every character is a painted card; the manifest entry only supplies its collision radius.
type Character = { object: THREE.Object3D; figure: SpriteFigure; current?: string; far?: boolean; pending?: number };

export class Village {
  private scene = new THREE.Scene();
  private camera = new THREE.OrthographicCamera();
  private lights = new LightRig(this.scene);
  private renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  private effects?: DreamEffects;
  private nature = new Nature(this.scene, { props: map.props, zones: map.zones, lake: map.bounds.holes[0], actors: map.actors, outer: map.bounds.outer, bridges: map.bounds.bridges.map(bridge => bridge.points), paths: map.paths });
  private loader = new GLTFLoader();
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
  private puppyStride = 0;
  private puppyClearance?: { source: Collider[]; size: number; clear: ReturnType<typeof walkable> };
  private demiPath?: { path: Vec2[]; target: Vec2; best: number; stalled: number };
  private demiPlay: DemiPlay = DEMI_FOLLOW;
  private demiRoute?: { path: Vec2[]; target: Vec2; best: number; stalled: number };
  private sanctuary: Sanctuary;
  private sky?: Becoming | Homeward;
  private postman = new THREE.Group();
  private cradle = hatchlingShell(map.spawn);
  private gesture: "sleep" | "rise" | "wish" | "offer" | null = null;
  private gestureTime = 0;
  private inCourt = false;
  private stroll?: { leg: ReturnType<typeof festivalStroll>; done: () => void };
  private visiting?: Visit;
  private farewell?: { leg: ReturnType<typeof farewellLeg>; done: () => void };
  private glimpse?: { view: OpeningView; elapsed: number; yaw: number };
  private firstLead?: number;
  get takingFirstSteps(): boolean { return this.gesture === "rise" && this.choicesTop === null; }
  get triedWalking(): boolean { return this.firstLead !== undefined; }
  private openingWalk?: { from: Vec2; to: Vec2; branch?: ReturnType<typeof forkWalk>; duration: number; elapsed: number; done: () => void };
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
  private speaker: string | null = null;
  private postmanCharacter?: Character;
  private voice: string | null = null;
  private briefing = false;
  private boardTop?: number;
  private boardLean = 0;
  /** Top edge of the choices box in viewport CSS px; null while no choices are shown. */
  private choicesTopValue: number | null = null;
  private get choicesTop(): number | null { return this.choicesTopValue; }
  /** Open choices put the sound in measurement quiet (see sfx.ts), whatever closes them. */
  private set choicesTop(value: number | null) { this.choicesTopValue = value; setMeasureQuiet(value !== null); }
  private available = new Set<string>();
  private propMarker?: { sprite: THREE.Sprite; id: string; top: number };
  private mokaView: MokaView | null = null;
  private guideFlight?: number;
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
  private tapAge = Infinity;
  private portrait = false;
  private surface?: RenderSurface;
  private storyPaused = false;
  onNearbyChange: (target: { id: string; available: boolean; examine?: boolean } | null) => void = () => {};
  private lastTime = 0;
  private frameCount = 0;
  private covered = false;
  private stride = 0;
  private destinationAlpha = 0;
  private footingMap?: FootingMap;
  /** True while any errand phase sends the player to a place chosen by an earlier answer; footsteps then keep one voice (G1). */
  private answerRoute(): boolean { return !!(this.mokaView?.branched || this.lumiView?.branched || this.echoView?.branched || this.orView?.branched); }
  /** Ground lookup for footsteps, built on first use. */
  private footing(): FootingMap {
    return this.footingMap ??= { pathDistance: (x, z) => this.nature.pathDistance(x, z), bridges: map.bounds.bridges.map(bridge => bridge.points), yards: STONE_YARD_ZONES.flatMap(id => map.zones[id] ? [map.zones[id]!] : []) };
  }
  private qualityStep = 0;
  private governor = new QualityGovernor();
  private frame = 0;
  private motes = new MoteBursts(this.scene);
  private post = new LittlePost(this.scene, this.motes);
  private pops = new Pops();
  private lightFlower?: LightFlower;
  /** Whether the player holds an errand object, as last shown; undefined until the first view arrives. */
  private carrying?: boolean;
  onInteract: (id: string) => void = () => {};
  onPathBlocked: () => void = () => {};

  constructor(app: HTMLElement, onPrepare?: (completed: number, total: number) => void) {
    performance.mark("village:start");
    if (import.meta.env.DEV) Object.assign(this, { teleport: (x: number, z: number) => { this.player.position.set(x, 0, z); this.cameraTarget.copy(this.player.position); } });
    const draco = new DRACOLoader();
    draco.setDecoderPath(`${import.meta.env.BASE_URL}assets/abraxas/decoders/`); draco.setWorkerLimit(1); this.loader.setDRACOLoader(draco);
    // Nothing moves the scene root. Left on auto-update it would force a full matrix pass over every descendant each frame.
    this.scene.matrixAutoUpdate = false;
    this.scene.fog = new THREE.Fog("#2D2552", 20, 42);
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    // Preserve the painted district colours and the contrast of a warm pool of light against cool grass.
    const tm = typeof location === "undefined" ? null : new URLSearchParams(location.search).get("tm");
    this.renderer.toneMapping = tm === "none" ? THREE.NoToneMapping : tm === "agx" ? THREE.AgXToneMapping : THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = tm === "none" ? 1 : 1.12;
    this.renderer.domElement.style.background = [
      "radial-gradient(circle at 20% 39%, #fbe8bc 0 .7px, transparent 1.3px) 0 0 / 83px 53px",
      "radial-gradient(circle at 75% 61%, #d9d7fc99 0 .7px, transparent 1px) 0 0 / 53px 71px",
      "radial-gradient(ellipse at 36% 15%, #72599090, transparent 52%)",
      "linear-gradient(to bottom, #191b42, #49497e 40%, #8b6fa8 74%, #4a7c89)",
    ].join(",");
    app.append(this.renderer.domElement);
    this.effects = new DreamEffects(this.scene, map.props, map.zones.lake);
    this.sanctuary = new Sanctuary(this.scene, (x, z) => this.nature.heightAt(x, z), map.props);
    for (const shape of this.sanctuary.colliders) { this.colliders.push(shape); this.colliderOwners.push(undefined); }
    const terrain = this.place(map.terrain);
    const loading: Promise<unknown>[] = [];
    this.scene.add(this.nearbyMarker, this.tapMarker, this.destinationMarker);
    this.player.position.set(map.spawn.x, 0, map.spawn.z); this.cameraTarget.copy(this.player.position); this.scene.add(this.player, this.demi.object, this.postman, this.cradle);
    this.postman.visible = false;
    this.postman.position.set(4.04, 0, 8.36);
    this.postman.rotation.y = 1.75;
    loading.push(this.character("resident-postman", this.postman).then(character => { this.postmanCharacter = character; }));
    loading.push(this.demi.ready);
    this.blobs.add(this.demi.object, .75, this.demi.figure);
    loading.push(this.character("player", this.player).then(character => { this.playerCharacter = character; }));
    // Instances share geometry. Counting every flower would finish the track while the cast was still loading.
    const scenery: typeof map.props = [], placements: Promise<unknown>[] = [];
    for (const prop of map.props) {
      if (/^(moka|lumi|echo|or)-/.test(prop.id)) continue;
      if (prop.id.startsWith("nature-")) { this.addColliders(prop, prop.id); scenery.push(prop); continue; }
      const register = () => { this.addColliders(prop, prop.id); if (translations("ko").examine[prop.zone ? `${prop.asset}.${prop.zone}` : prop.asset]) this.props.set(prop.id, prop); };
      if (prop.asset === "signboard") placements.push(this.place(prop).then(object => { this.propObjects.set(prop.id, object); register(); }).catch(error => console.warn(`Village prop failed to load: ${prop.id}`, error)));
      else { register(); placements.push(this.place(prop).then(object => { this.propObjects.set(prop.id, object); if (prop.asset === "light-flower") { this.lightFlower = new LightFlower(this.scene, object); this.lightFlower.resize(this.renderer.getPixelRatio(), QUALITY_STEPS[this.qualityStep]!.flora); } })); }
    }
    loading.push(Promise.all(placements));
    loading.push(this.nature.scenery(scenery, async asset => ({ scene: (await this.load(asset)).scene, scale: manifest[asset]!.scale })));
    for (const actor of map.actors) {
      this.addColliders(actor, actor.id);
      const object = new THREE.Group(); object.position.set(actor.x, 0, actor.z); object.userData.id = actor.id;
      const marker = this.label(); object.add(marker); this.scene.add(object);
      const entry = { object, marker, character: undefined as Character | undefined }; this.actors.set(actor.id, entry);
      loading.push(this.character(actor.asset, object).then(character => { entry.character = character; }));
    }
    for (const id of STORY_PLACES) {
      const position = map.zones[id]; if (!position) continue;
      const object = new THREE.Group(); object.position.set(position.x, 0, position.z); object.userData.id = id;
      const marker = this.label(); object.add(marker); this.scene.add(object); this.actors.set(id, { object, marker });
    }
    // Flora uses the permanent footprints. Optional signs still block movement once loaded,
    // but their network order must not change the random stream for the entire meadow.
    loading.push(this.ground(terrain, this.colliders.slice()));
    let pointer: { id: number; x: number; y: number } | undefined;
    this.renderer.domElement.addEventListener("pointerdown", event => { if (pointer) { pointer = undefined; return; } pointer = { id: event.pointerId, x: event.clientX, y: event.clientY }; });
    this.renderer.domElement.addEventListener("pointercancel", () => { pointer = undefined; });
    this.renderer.domElement.addEventListener("pointerup", event => { if (pointer?.id === event.pointerId && Math.hypot(event.clientX - pointer.x, event.clientY - pointer.y) < 14) { const id = this.hitTargetAt(event.clientX, event.clientY); if (id) this.interactTarget(id); } pointer = undefined; });
    // ?quality=0..3 pins a step for hands-on comparison on a device and turns the automatic governor off.
    const pin = typeof location === "undefined" ? null : new URLSearchParams(location.search).get("quality");
    if (pin !== null && /^[0-3]$/.test(pin) && Number(pin) < QUALITY_STEPS.length) { this.governor = new QualityGovernor(0); this.qualityStep = Number(pin); this.renderer.shadowMap.autoUpdate = QUALITY_STEPS[this.qualityStep]!.shadowEvery === 1; }
    this.resize();
    // Report finished tasks, including effects, shader compilation, and the first rendered frame.
    let completed = 0;
    const prepared = () => onPrepare?.(++completed, loading.length + 3);
    const modelsReady = Promise.all(loading.map(task => task.then(prepared))).then(() => { performance.mark("village:models-ready"); });
    const effectsReady = this.effects.whenReady.then(() => { prepared(); performance.mark("village:effects-ready"); });
    this.whenReady = Promise.all([modelsReady, effectsReady]).then(async () => {
      this.groundCover.build();
      this.updateCamera(0, true);
      this.effects?.update(0, this.player.position, this.camera);
      // compileAsync sets up the programs synchronously. Give input a turn on
      // both sides so a tap need not wait for upload, compilation and draw.
      await this.prepareCards();
      await nextLoadingTurn();
      await this.renderer.compileAsync(this.scene, this.camera);
      prepared();
      performance.mark("village:compiled");
      await nextLoadingTurn();
      this.renderer.render(this.scene, this.camera);
      performance.mark("village:first-render");
      await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
      this.ready = true;
      prepared();
      performance.mark("village:ready");
      performance.measure("village:prepare", "village:start", "village:ready");
      if (!document.hidden) this.frame = requestAnimationFrame(() => this.tick());
    });
    window.addEventListener("abraxas:viewport", () => {
      if (app.inert) { this.input = { x: 0, z: 0 }; this.auto = undefined; }
      this.resize();
    });
    document.addEventListener("visibilitychange", () => {
      cancelAnimationFrame(this.frame);
      if (this.ready && !document.hidden) { this.lastTime = 0; this.governor.resetWindow(); this.frame = requestAnimationFrame(() => this.tick()); }
    });
  }
  pauseStory(paused: boolean): void { this.storyPaused = paused; }
  cancelStory(): void {
    this.clearKeepsake();
    // Drop completion callbacks owned by a discarded journey, including a
    // walk whose dialogue has already closed. Never signal an arrival here.
    this.glimpse = undefined; this.openingWalk = undefined; this.farewell = undefined; this.visiting = undefined;
    this.stroll = undefined; this.inCourt = false; this.gathered = false;
    if (this.demiMode === "gate") this.setDemiMode("hidden");
    this.demiPath = undefined;
    this.storyGesture(null); this.cradle.visible = false;
    this.setVoice(null);
  }
  setEnabled(value: boolean): void {
    this.enabled = value;
    if (value) {
      this.clearKeepsake();
      const leaving = this.receivingBasket() && this.mokaView?.phase === "reservation";
      this.setChoicesTop(null); this.talking = undefined; this.speaker = null; this.setVoice(null);
      if (leaving) {
        this.positionGuide();
        if (!reducedMotion?.matches) { this.guideFlight = 0; this.stepGuide(0); }
      }
    } else {
      this.stopDemiPlay();
      this.auto = undefined; this.input = { x: 0, z: 0 }; this.nearby = null; this.onNearbyChange(null);
    }
    this.setAvailable([...this.available]);
  }
  lookToGate(): void {
    this.demi.face(this.sanctuary.gate?.centre ?? map.zones.gate!);
  }
  private arriveAtGate(): void {
    const dog = this.demi.object.position, player = this.player.position;
    const side = screenSide(dog.x - player.x, dog.z - player.z) < 0 ? -1 : 1;
    const clear = walkable(this.colliders, map.bounds, .12);
    const at = [flankSpot(player, side), flankSpot(player, side === 1 ? -1 : 1)].find(mark => clear(dog, mark));
    if (at && Math.hypot(dog.x - at.x, dog.z - at.z) > .05) {
      if (reducedMotion?.matches || dog.distanceTo(player) > 1.7) this.demi.reset(at);
      else this.demiPath = { path: [at], target: at, best: Infinity, stalled: 0 };
    }
    this.lookToGate();
    this.sanctuary.gate?.gather(player);
  }
  receiveShell(): void {
    this.sanctuary.gate?.receive();
    this.player.rotation.y = Math.PI / 4;
    this.demi.face(this.player.position);
    this.storyGesture("wish");
  }
  setDemiMode(mode: DemiMode): void {
    if (mode === "sit" && this.openingWalk) this.stepOpening(Infinity);
    if (mode === this.demiMode) return;
    if (this.demiMode === "gate") this.sanctuary.gate?.clear();
    this.stopDemiPlay();
    if (mode === "follow" && this.demi.object.position.distanceTo(this.player.position) > 1.5) {
      // Keep a nearby companion where the player just saw it. At a distant
      // scene change, use a clear flank instead of spawning the dog inside the child.
      const at = this.player.position, clear = walkable(this.colliders, map.bounds, .12);
      const spot = [flankSpot(at, -1), flankSpot(at, 1)].find(p => clear(at, p));
      this.demi.reset(spot ?? at);
    }
    this.demiMode = mode; this.demi.setMode(mode, this.player.position); this.demiPath = undefined;
    if (mode === "sit" && this.speaker && !this.gathered && !this.briefing) {
      const actor = this.actors.get(this.speaker), p = this.player.position;
      if (actor?.character && actor.object.position.distanceToSquared(p) < 1.12 ** 2) {
        const a = actor.object.position, dog = this.demi.object.position;
        const side = screenSide(a.x - p.x, a.z - p.z) < 0 ? 1 : -1;
        // If a flower or the shop counter takes up the outside seat,
        // sit just in front of the gap, leaving both pairs of feet clear.
        const seats = [flankSpot(p, side)];
        if (Math.abs((a.x - p.x) - (a.z - p.z)) > .86)
          seats.push({ x: (p.x + a.x) / 2 + .145, z: (p.z + a.z) / 2 + .145 });
        const clear = walkable(this.colliders, map.bounds);
        const target = seats.find(at => Math.hypot(at.x - dog.x, at.z - dog.z) < 1.4 && clear(dog, at));
        if (target) {
          if (reducedMotion?.matches) { this.demi.reset(target); this.demi.face(p); }
          else this.demiPath = { path: [target], target, best: Infinity, stalled: 0 };
        }
      }
    }
    if (mode === "gate") this.arriveAtGate();
    if (mode === "ending") {
      this.puppyStride = 0;
      const target = { x: this.player.position.x - .56, z: this.player.position.z - 1.36 };
      const path = findPath(this.demi.object.position, target, this.colliders, map.bounds);
      if (path?.length) {
        if (reducedMotion?.matches) { this.demi.reset(target); this.demi.face(this.player.position); }
        else this.demiPath = { path, target, best: Infinity, stalled: 0 };
      }
    }
  }
  storyGesture(name: "sleep" | "rise" | "wish" | "offer" | null): void {
    if (this.gesture === "rise" && name !== "rise") {
      this.auto = undefined; this.input = { x: 0, z: 0 }; this.pace = 0; this.glide = null;
    }
    this.gesture = name; this.gestureTime = 0;
    if (name === "sleep") {
      this.firstLead = undefined;
      this.cradle.visible = true;
      this.demi.face(this.player.position);
      this.setDemiMode("sit");
    }
    if (name === "offer" && !reducedMotion?.matches) this.motes.burst(this.player.position.clone().setY(.31), .85);
  }

  private actGesture(dt: number): void {
    if (!this.playerCharacter) return;
    const figure = this.playerCharacter.figure, gesture = this.gesture;
    if (!gesture && !figure.gesture) return;
    this.gestureTime += dt;
    const quiet = reducedMotion?.matches;
    if (gesture === "sleep") {
      const waking = quiet || this.gestureTime >= .44;
      if (waking && !quiet && figure.gesture === "sleep") this.motes.burst(this.player.position.clone().setY(.33), .7);
      figure.gesture = waking ? "awake" : "sleep";
    } else if (gesture === "rise") {
      const up = quiet || this.gestureTime >= .25;
      figure.gesture = up ? null : "rising";
    } else figure.gesture = gesture;
  }

  demiNamePoint(): { x: number; y: number } | null {
    return this.demi.named ? this.demiPoint(.56) : null;
  }
  greetDemi(): void {
    if (this.sky) {
      if (this.sky instanceof Homeward && this.sky.greet()) sfx.pickup();
      return;
    }
    this.demi.face(this.player.position);
    if (!reducedMotion?.matches) this.demi.greet();
    sfx.pickup();
  }
  demiPoint(height = .2): { x: number; y: number } | null {
    if (this.sky) return this.sky instanceof Homeward ? this.sky.puppyPoint() : null;
    if (!this.demi.object.visible) return null;
    const at = this.demi.object.position;
    const anchor = new THREE.Vector3(at.x, at.y + height, at.z).project(this.camera);
    return { x: (anchor.x + 1) * 50, y: (1 - anchor.y) * 50 };
  }

  /** Brief views during the child's reply. No previous answer can steer
   * a question, a retry, or a new journey. Leave Demi sitting in place. */
  lookAround(view: OpeningView | null): void {
    const before = this.glimpse;
    if ((before?.view ?? null) === view) return;
    if (before) this.player.rotation.y = before.yaw;
    this.glimpse = view ? { view, elapsed: 0, yaw: this.player.rotation.y } : undefined;
    if (view === "market" || view === "map") {
      const at = OPENING_SIGHTS[view];
      this.player.rotation.y = Math.atan2(at.x - this.player.position.x, at.z - this.player.position.z);
    }
    // The court and lake are far away. Cut to them like the guardian visits.
    if (view === "court" || view === "lake" || before?.view === "court" || before?.view === "lake") {
      this.updateCamera(0, true);
    }
  }

  get storyWalking(): boolean { return !!(this.openingWalk || this.stroll || this.farewell); }

  walkOpening(stop: OpeningStop, snap = false, passage?: Passage): Promise<void> {
    const to = OPENING_STOPS[stop];
    if (this.openingWalk?.to === to) return Promise.resolve();
    const { x, z } = this.player.position;
    const distance = Math.hypot(to.x - x, to.z - z);
    if (distance < .01) return Promise.resolve();
    this.storyGesture(null);
    this.setDemiMode("lead");
    return new Promise(done => {
      const branch = stop === "slate" && passage && !snap ? forkWalk(passage) : undefined;
      this.openingWalk = { from: { x, z }, to, branch, duration: branch ? 3.12 : distance / 1.45 + .35, elapsed: 0, done };
      if (snap || reducedMotion?.matches) {
        this.stepOpening(Infinity);
        this.cameraTarget.copy(this.player.position);
        this.cameraVelocity.set(0, 0, 0);
      }
    });
  }
  /** Called only for a player-controlled step on the first patch of sand. */
  private leadFromShell(): void {
    this.gestureTime = Math.max(.25, this.gestureTime);
    const at = this.player.position, origin = map.spawn;
    const ahead = (origin.x + origin.z - at.x - at.z) * Math.SQRT1_2;
    const next = Math.max(this.firstLead ?? 0, ahead * .52);
    if (next > (this.firstLead ?? 0)) this.demi.walkTo(firstGuide(origin, next));
    else this.demi.face(at);
    this.firstLead = next;
  }
  private stepOpening(dt: number): number {
    const walk = this.openingWalk!;
    const { from, to, duration } = walk;
    walk.elapsed += dt;
    const dx = to.x - from.x, dz = to.z - from.z;
    const t = Math.min(walk.elapsed / duration, 1);
    const dog = walk.branch ? Math.min(t / .82, 1) : THREE.MathUtils.smoothstep(t, 0, .78);
    const hero = walk.branch ? Math.max(0, (t - .1) / .9) : THREE.MathUtils.smoothstep(walk.elapsed, .32, duration);
    const route = walk.branch?.(dog, hero);
    const puppy = to === OPENING_STOPS.wisp ? firstGuide(map.spawn, THREE.MathUtils.lerp(this.firstLead ?? 0, 1, dog))
      : route?.dog ?? { x: from.x + dx * dog + .32, z: from.z + dz * dog - .32 };
    this.demi.walkTo(puppy);
    const { x, z } = route?.hero ?? { x: from.x + dx * hero, z: from.z + dz * hero };
    const stepX = x - this.player.position.x, stepZ = z - this.player.position.z;
    const distance = Math.hypot(stepX, stepZ);
    this.player.position.set(x, 0, z);
    if (distance) this.player.rotation.y = Math.atan2(stepX, stepZ);
    else if (route && !hero) this.player.rotation.y = route.heading;
    if (dog === 1) this.demi.face(this.player.position);
    if (t === 1) {
      if (to === OPENING_STOPS.slate) this.player.rotation.y = Math.atan2(to.x - OPENING_STOPS.fork.x, to.z - OPENING_STOPS.fork.z);
      if (to === OPENING_STOPS.wisp) this.player.rotation.y = Math.atan2(this.postman.position.x - x, this.postman.position.z - z);
      this.openingWalk = undefined;
      walk.done();
    }
    return distance;
  }
  /** Each pair crosses the plaza while the next two lines are being read. */
  visitGuest(id: Visit): Promise<void> {
    if (!this.gathered) return Promise.resolve();
    this.farewell?.done();
    this.visiting = id;
    this.demiPath = undefined;
    this.focusSpeaker(id === "home" ? null : id);
    return new Promise(done => {
      this.farewell = { leg: farewellLeg(id, this.player.position, this.demi.object.position), done };
      if (reducedMotion?.matches) this.stepFarewell(Infinity);
    });
  }
  /** The procession starts only once the companion is confirmed. A held line
   * can last longer than the walk, or the walk can finish after a quick tap. */
  walkWithGuest(id: Guest): Promise<void> {
    if (!this.inCourt || !this.gathered) return Promise.resolve();
    this.inCourt = false;
    this.visiting = id;
    this.demiPath = undefined;
    this.focusSpeaker(id);
    return new Promise(done => {
      this.stroll = { leg: festivalStroll(id), done };
      if (reducedMotion?.matches) this.stepStroll(Infinity);
    });
  }
  private moveGuest(id: Guest, x: number, z: number): void {
    const actor = this.actors.get(id)!;
    const guest = actor.object;
    const dx = x - guest.position.x, dz = z - guest.position.z;
    guest.position.set(x, this.nature.heightAt(x, z), z);
    if (Math.abs(dx) + Math.abs(dz) < 1e-7) return;
    guest.rotation.y = Math.atan2(dx, dz);
    actor.character?.figure.move(Math.hypot(dx, dz));
  }
  private stepStroll(dt: number): number {
    const { leg, done } = this.stroll!;
    const { hero, guest, dog, arrived } = leg.step(dt);
    const player = this.player.position;
    const dx = hero.x - player.x, dz = hero.y - player.z;
    this.moveGuest(leg.id, guest.x, guest.y);
    if (Math.abs(dx) + Math.abs(dz) > 1e-7) this.player.rotation.y = Math.atan2(dx, dz);
    player.set(hero.x, 0, hero.y);
    this.demi.walkTo({ x: dog.x, z: dog.y });
    if (arrived) {
      this.demi.face(player);
      this.player.rotation.y = conversationYaw(guest.x - player.x, guest.y - player.z, true);
      this.actors.get(leg.id)!.object.rotation.y = conversationYaw(player.x - guest.x, player.z - guest.y, true);
      this.stroll = undefined;
      done();
    }
    return Math.hypot(dx, dz);
  }
  private stepFarewell(dt: number): number {
    const { leg, done } = this.farewell!;
    const arrived = leg.step(dt);
    const player = this.player, p = player.position;
    const dx = leg.hero.x - p.x, dz = leg.hero.y - p.z;
    p.set(leg.hero.x, 0, leg.hero.y);
    player.rotation.y = Math.atan2(dx, dz);
    this.demi.walkTo({ x: leg.dog.x, z: leg.dog.y });
    if (leg.id === "home") {
      // Return to the same arc used on the festival night. The four arrive
      // while the child returns, before any private question is shown.
      const t = leg.progress;
      for (const id of GUESTS) {
        const from = map.zones[`ending-${id}`]!, to = COURT[id];
        this.moveGuest(id, THREE.MathUtils.lerp(from.x, to.x, t), THREE.MathUtils.lerp(from.z, to.z, t));
      }
    }
    const guest = this.actors.get(leg.id)?.object;
    if (guest) {
      guest.rotation.y = conversationYaw(p.x - guest.position.x, p.z - guest.position.z, true);
      if (arrived) player.rotation.y = conversationYaw(guest.position.x - p.x, guest.position.z - p.z, false);
    }
    if (arrived) {
      this.demi.face(p);
      this.farewell = undefined;
      if (leg.id === "home") {
        this.visiting = undefined; this.inCourt = true;
        player.rotation.y = Math.PI / 4;
        this.faceGuests();
      }
      done();
    }
    return Math.hypot(dx, dz);
  }
  private faceGuests(): void {
    const at = this.player.position;
    for (const id of GUESTS) {
      const guest = this.actors.get(id)!.object;
      guest.rotation.y = guest.position.x - guest.position.z > at.x - at.z ? 0 : Math.PI / 2;
    }
  }
  setFragments(count: number): void { this.sanctuary.setFragments(count); }
  setStoryScene(scene: "entrance" | "hub" | "interlude" | "festival" | "gate" | "confession" | "ending", reunited = false): void {
    this.clearKeepsake();
    this.glimpse = undefined;
    this.storyGesture(null);
    this.cradle.visible = false;
    this.farewell?.done(); this.farewell = undefined; this.visiting = undefined;
    this.stroll?.done(); this.stroll = undefined; this.inCourt = scene === "festival" || (scene === "confession" && reunited);
    const wasGathered = this.gathered;
    this.gathered = scene === "festival" || scene === "confession" || scene === "ending";
    this.postman.visible = scene === "entrance";
    if (this.postman.visible) {
      this.player.position.set(map.spawn.x, 0, map.spawn.z);
      this.player.rotation.y = Math.PI / 4;
      this.demi.reset({ x: map.spawn.x + .32, z: map.spawn.z - .32 });
      this.demi.face(this.player.position);
      this.cameraTarget.copy(this.player.position);
    }
    this.lights.setMood?.(scene === "entrance" ? "waking" : scene === "festival" ? "festival" : scene === "gate" || scene === "confession" || scene === "ending" ? "gate" : "sanctum");
    this.blobs.setBounce(FIGURE_LIGHT.bounce.value);
    this.positionResidents();
    const spot = this.inCourt ? COURT.player : map.zones["ending-player"];
    if (this.gathered && (this.inCourt || !wasGathered) && spot) {
      // Stage the reunion on the open side of the path, away from the market awning.
      // Reset the trail so the dog never crosses the map in one stride.
      this.setAvailable([]); this.focusSpeaker(null); this.talking = undefined;
      this.player.position.set(spot.x, 0, spot.z); this.player.rotation.y = Math.PI / 4;
      this.demi.reset(this.inCourt ? COURT.dog : { x: spot.x - .41, z: spot.z + .24 }); this.demi.face(this.player.position);
      this.cameraTarget.copy(this.player.position); this.cameraVelocity.set(0, 0, 0);
      this.faceGuests();
    }
    if (!this.gathered) this.demi.revealName(false);
  }
  showSky(drawing: Sky | null, returning = false): void {
    this.sky?.dispose();
    if (drawing && !returning) void prepareShore();
    this.sky = drawing ? (returning ? new Homeward(drawing) : new Becoming(drawing)) : undefined;
    this.lastTime = 0; this.governor.resetWindow();
  }
  skyBeat(beat: number): void { this.sky?.cue(beat); }

  revealDemi(on: boolean): void { this.demi.revealName(on); }
  private keepsake?: GuardianAside;
  showKeepsake(id: Guest, page: number): void {
    const actor = this.actors.get(id);
    if (this.enabled || this.choicesTop !== null || !actor?.character) return;
    if (this.speaker !== id) this.focusSpeaker(id);
    const p = this.player.position, a = actor.object.position;
    // Let the child turn their open side towards the keepsake as it appears.
    this.player.rotation.y = conversationYaw(a.x - p.x, a.z - p.z, true);
    this.keepsake ??= new GuardianAside();
    this.keepsake.show(id, actor.character.figure, p.x - a.x > p.z - a.z, page);
    if (this.demiMode === "sit" && !this.demiPath) {
      const dog = this.demi.object;
      dog.rotation.y = conversationYaw(a.x - dog.position.x, a.z - dog.position.z, true);
    }
  }
  clearKeepsake(): void { this.keepsake?.clear(); }
  /** Face the workbench together. Puzzle notes and oven cues must remain audible. */
  setBoardTop(top: number): void {
    this.boardTop = top;
    this.setVoice(null);
    this.player.rotation.y = Math.PI / 4;
  }
  /** Acknowledge a piece only after it was pressed. Never look at a suggested move. */
  watchPiece(side: number, finished: boolean): void {
    if (this.boardTop === undefined || this.storyPaused || reducedMotion?.matches) return;
    this.boardLean = THREE.MathUtils.clamp(side, -1, 1);
    if (finished) this.demi.greet();
  }
  setChoicesTop(top: number | null): void {
    this.boardTop = undefined;
    this.boardLean = 0;
    this.choicesTop = top;
    if (top !== null) { this.clearKeepsake(); this.clearMeeting(); }
  }
  private recollection?: { guest: Guest; speaker: SpriteFigure; child: SpriteFigure; dog: SpriteFigure; age: number };
  recallMeeting(): void {
    this.clearMeeting();
    const guest = GUESTS.find(id => id === this.voice && id === this.speaker);
    const speaker = guest && this.actors.get(guest)?.character?.figure;
    if (!guest || !speaker || !this.playerCharacter || this.enabled || this.choicesTop !== null || reducedMotion?.matches) return;
    this.recollection = { guest, speaker, child: this.playerCharacter.figure, dog: this.demi.figure, age: 0 };
  }
  private clearMeeting(): void {
    const cast = this.recollection;
    if (!cast) return;
    cast.speaker.accent = cast.child.accent = cast.dog.accent = undefined;
    this.recollection = undefined;
  }
  private stepMeeting(dt: number): void {
    const cast = this.recollection;
    if (!cast) return;
    cast.age += dt;
    const pose = returnGesture(cast.guest, cast.age);
    if (!pose || this.speaker !== cast.guest || reducedMotion?.matches) { this.clearMeeting(); return; }
    cast.speaker.accent = pose.guardian;
    cast.child.accent = pose.child;
    cast.dog.accent = pose.dog;
  }
  /** The camera can hold a two-shot through a reply or a silent pause. Only the current voice gestures. */
  setVoice(id: string | null): void { this.clearMeeting(); this.voice = id; }
  focusSpeaker(id: string | null, briefing = false): void {
    if (!id) this.setChoicesTop(null);
    const actor = id ? this.actors.get(id) : undefined;
    if (!briefing && actor?.character && actor.object.visible && !this.gathered && !this.openingWalk) {
      const p = this.player.position, a = actor.object.position;
      // The basket stands between these two. Include its width and the prop's interaction radius.
      const handoff = id === "v1j2" && this.receivingBasket();
      if (p.distanceToSquared(a) < (handoff ? 1.8 : 1.12) ** 2) {
        // Open both faces toward the audience while holding the same line of sight.
        this.player.rotation.y = conversationYaw(a.x - p.x, a.z - p.z, false);
        actor.object.rotation.y = conversationYaw(p.x - a.x, p.z - a.z, true);
      }
    }
    this.speaker = id && this.target(id) ? id : null;
    this.briefing = briefing;
    // Cut to each distant guardian instead of crossing the whole village between lines.
    if (briefing) {
      const at = (id && this.actors.get(id)?.object.position) || this.player.position;
      this.cameraTarget.copy(dialogueFocus(at, at, this.briefingHeight()));
      this.cameraVelocity.set(0, 0, 0);
    }
    this.setAvailable([...this.available]);
  }
  private stopDemiPlay(): void {
    if (!this.demiPlay || this.demiPlay.kind === "follow") return;
    this.demiPlay = DEMI_RESTED; this.demiRoute = undefined; this.demi.release(this.player.position);
    if (this.demi.object.position.distanceTo(this.player.position) > 1.5) this.demi.reset(this.player.position);
  }
  private demiRouteTo(target: Vec2, path: Vec2[] | null): boolean {
    this.demiRoute = path ? { path, target, best: Infinity, stalled: 0 } : undefined;
    return !!path;
  }
  private demiRouteToPlayer(): boolean {
    const target = { x: this.player.position.x, z: this.player.position.z };
    return this.demiRouteTo(target, findPath(this.demi.object.position, target, this.colliders, map.bounds));
  }
  private enterDemiPlay(next: DemiPlay): void {
    this.demiPlay = next; this.demiRoute = undefined;
    const dog = this.demi.object.position, player = this.player.position;
    switch (next.kind) {
      case "follow": this.demi.release(player); return;
      case "pet": this.demi.hold("pet"); this.demi.face(player); return;
      case "gesture": this.demi.hold(next.gesture); return;
      case "wander": {
        const spots: DemiSpot[] = map.props.filter(prop => DEMI_SNIFF_ASSETS.has(prop.asset)).map(prop => ({ x: prop.x, z: prop.z, extent: Math.max(0, ...(manifest[prop.asset]?.collision ?? []).map(shape => shape.type === "circle" ? shape.radius : Math.max(shape.halfX, shape.halfZ))) * (prop.scale ?? 1) }));
        const stop = pickDemiSpot(spots, dog, player, walkable(this.colliders, map.bounds), Math.random());
        if (!stop) { this.enterDemiPlay(DEMI_RESTED); return; }
        this.demi.hold(null); this.demiRouteTo(stop, [stop]); return;
      }
      case "come":
        this.demi.hold(null);
        if (!this.demiRouteToPlayer()) { this.demi.reset(player); this.enterDemiPlay(DEMI_RESTED); }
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
    if (this.demiPlay.kind === "come" && this.demiRoute && Math.hypot(this.demiRoute.target.x - player.x, this.demiRoute.target.z - player.z) > .6 && !this.demiRouteToPlayer()) { this.demi.reset(player); this.enterDemiPlay(DEMI_RESTED); return; }
    let arrived = false;
    if (this.demiRoute) {
      const running = this.demiPlay.kind === "come";
      const result = followPath({ position: { x: dog.x, z: dog.z }, ...this.demiRoute, status: "walking" }, this.demiRoute.target, this.colliders, map.bounds, running ? dt * DEMI_RUN : dt);
      this.demi.walkTo(result.position);
      if (result.status === "blocked") { if (running) this.demi.reset(player); this.enterDemiPlay(DEMI_RESTED); return; }
      arrived = result.status === "arrived";
      this.demiRoute = arrived ? undefined : { ...this.demiRoute, path: result.path, best: result.best, stalled: result.stalled };
    }
    const next = stepDemiPlay(this.demiPlay, { dt, playerMoving, distance: Math.hypot(dog.x - player.x, dog.z - player.z), arrived, roll: Math.random() });
    if (next.kind === this.demiPlay.kind) this.demiPlay = next; else this.enterDemiPlay(next);
  }
  targetScreenPos(id: string): { x: number; y: number; onScreen: boolean } | null {
    const target = this.target(id); if (!target) return null;
    const point = new THREE.Vector3(target.x, 0, target.z).project(this.camera);
    const rect = this.renderer.domElement.getBoundingClientRect();
    return { x: rect.left + (point.x + 1) * rect.width / 2, y: rect.top + (1 - point.y) * rect.height / 2, onScreen: Math.abs(point.x) <= 1 && Math.abs(point.y) <= 1 && Math.abs(point.z) <= 1 };
  }
  mapMarkers(ids: string[]): { player: Vec2; targets: Vec2[] } {
    const { x, z } = this.player.position;
    return { player: { x, z }, targets: ids.flatMap(id => { const target = this.target(id); return target ? [{ x: target.x, z: target.z }] : []; }) };
  }
  setAvailable(ids: string[]): void {
    this.available = new Set(ids);
    for (const [id, actor] of this.actors)
      actor.marker.visible = this.available.has(id) && (id !== "v1j2" || this.guideFlight === undefined) && (this.enabled || id !== this.speaker);

    // A confirmed errand has one destination, even while carrying an object.
    // Keep its marker outside the GLB so it never changes the object's bounds.
    if (this.propMarker) this.propMarker.sprite.visible = false;
    if (!this.enabled || this.talking) return;
    const id = destinations(ids).find(key => !this.actors.has(key) && this.props.has(key) && this.activeTargets(key));
    const object = id && this.propObjects.get(id);
    if (!id || !object || !object.visible) return;
    if (!this.propMarker) {
      const sprite = this.label();
      sprite.material = sprite.material.clone();
      sprite.material.depthTest = sprite.material.depthWrite = false;
      sprite.renderOrder = 11;
      this.scene.add(sprite);
      this.propMarker = { sprite, id, top: 0 };
    }
    const marker = this.propMarker;
    // The extra tiers and the resting basket are siblings of their counter.
    const tiers = id === "moka-display" && this.mokaView?.display === "high";
    const basket = id === "moka-rest" && this.mokaView?.basket === "moka-rest";
    marker.id = id;
    marker.top = Math.max(0, new THREE.Box3().setFromObject(object).max.y, tiers || basket ? .92 : 0);
    marker.sprite.position.copy(object.position);
    marker.sprite.visible = true;
  }
  /** The warm little bird stays at the workshop through the acknowledgement.
   * A restored reservation starts directly at the hearth, with no replayed flight. */
  private receivingBasket(): boolean {
    const phase = this.mokaView?.phase;
    return phase === "choose_route" || phase === "deliver" || (phase === "reservation" && this.talking === "moka-workshop-dropoff");
  }

  private positionGuide(): void {
    const guide = this.actors.get("v1j2"), original = map.actors.find(actor => actor.id === "v1j2");
    if (!guide || !original) return;
    const phase = this.mokaView?.phase;
    const station = this.receivingBasket() ? map.zones["moka-receiver"]!
      : phase && phase !== "locked" && phase !== "completed" ? map.zones["moka-guide"]! : original;
    if (this.guideFlight !== undefined && phase === "reservation" && station === map.zones["moka-guide"]) return;
    this.guideFlight = undefined;
    guide.object.position.set(station.x, 0, station.z);
    this.colliders = this.colliders.filter((_, index) => this.colliderOwners[index] !== "v1j2");
    this.colliderOwners = this.colliderOwners.filter(owner => owner !== "v1j2");
    this.addColliders({ ...original, ...station }, "v1j2");
  }

  /** Navigation already points to the fixed landing site. The bird takes a
   * short arc above the roofs without moving an obstacle through the player. */
  private stepGuide(dt: number): void {
    if (this.guideFlight === undefined) return;
    const bird = this.actors.get("v1j2")!.object;
    const from = map.zones["moka-receiver"]!, to = map.zones["moka-guide"]!;
    const t = reducedMotion?.matches ? 1 : Math.min(1, this.guideFlight + dt / 2.16);
    const rise = Math.sin(t * Math.PI), glide = THREE.MathUtils.smoothstep(t, 0, 1);
    const dx = to.x - from.x, dz = to.z - from.z;
    bird.position.set(from.x + dx * glide - rise * 1.33, rise * (1.63 + .062 * Math.sin(12 * Math.PI * t)), from.z + dz * glide);
    bird.rotation.y = Math.atan2(dx - 2.66 * Math.cos(Math.PI * t), dz);
    this.actors.get("v1j2")!.marker.visible = t === 1 && this.available.has("v1j2");
    if (t < 1) this.guideFlight = t;
    else { this.guideFlight = undefined; bird.position.set(to.x, 0, to.z); bird.rotation.y = 0; }
  }

  setMokaView(view: MokaView | null): void {
    this.mokaView = view;
    this.feelCarry();
    this.auto = undefined;
    this.positionResidents();
    this.positionGuide();
    for (const prop of map.props) if (prop.id.startsWith("moka-")) this.props.delete(prop.id);
    this.mokaProps?.setView(view);
    if (!view || view.phase === "locked") {
      this.colliders = this.colliders.filter((_, index) => !this.colliderOwners[index]?.startsWith("moka-"));
      this.colliderOwners = this.colliderOwners.filter(owner => !owner?.startsWith("moka-"));
      return;
    }
    if (this.mokaProps) {
      if (!this.colliderOwners.some(owner => owner?.startsWith("moka-"))) for (const prop of map.props) if (prop.id.startsWith("moka-")) this.addColliders(prop.id === "moka-basket-source" ? { ...prop, asset: "prop-moka-dropoff" } : prop, prop.id);
      for (const prop of map.props) if (view.activeTargetIds.includes(prop.id) && prop.id.startsWith("moka-")) this.props.set(prop.id, prop);
      return;
    }
    if (!this.mokaLoading) {
      const placements = map.props.filter(prop => prop.id.startsWith("moka-"));
      this.mokaLoading = MokaProps.load(this.scene, this.player, placements.filter(prop => !SPRITES[prop.asset]), key => this.load(key)).then(async props => {
        for (const prop of placements) if (SPRITES[prop.asset]) {
          const group = new THREE.Group(); group.position.set(prop.x, 0, prop.z); group.rotation.y = prop.rot ?? 0;
          await this.character(prop.asset, group); props.adopt(prop.id, group);
        }
        this.mokaProps = props;
        for (const [id, object] of props.objects) this.propObjects.set(id, object);
        this.setMokaView(this.mokaView); this.setAvailable([...this.available]);
      }).catch(error => {
        console.error("Moka assets failed to load", error);
        for (const key of this.models.keys()) if (key.startsWith("prop-moka-")) this.models.delete(key);
      }).finally(() => { this.mokaLoading = undefined; });
    }
  }
  setLumiView(view: ResidentView<"lumi"> | null): void { this.lumiView = view; this.setResidentView("lumi"); }
  setEchoView(view: ResidentView<"echo"> | null): void { this.echoView = view; this.setResidentView("echo"); }
  private bellAtPlaza = false;
  setOrView(view: ResidentView<"or"> | null, bellAtPlaza = false): void {
    this.bellAtPlaza = bellAtPlaza;
    this.orView = view;
    this.setResidentView("or");
  }
  private activeTargets(id: string): boolean {
    return !!(this.mokaView?.activeTargetIds.includes(id) || this.lumiView?.activeTargetIds.includes(id) || this.echoView?.activeTargetIds.includes(id) || this.orView?.activeTargetIds.includes(id));
  }
  // A place has no body to tap. Its invisible anchor shares the court with Sola.
  private inactiveTarget(id: string): boolean {
    return !this.available.has(id) && (OBJECTIVE_ONLY.has(id) || this.activeTargets(id));
  }
  private retryResidentLoading(): void {
    for (const npc of ["lumi", "echo", "or"] as const) {
      const view = this[`${npc}View`];
      if (view && view.phase !== "locked" && !this.residentProps[npc] && !this.residentLoading[npc]) this.setResidentView(npc);
    }
  }
  private gathered = false;
  private wideShadow = false;
  private positionResidents(): void {
    const active = (view: { phase: string } | null) => !!view && view.phase !== "locked" && view.phase !== "completed";
    const move = (id: string, zone?: string | Vec2) => {
      const actor = this.actors.get(id), original = map.actors.find(entry => entry.id === id);
      if (!actor || !original) return;
      const point = typeof zone === "string" ? map.zones[zone] : zone ?? original;
      if (!point) throw new Error(`Missing actor zone: ${zone}`);
      actor.object.position.set(point.x, 0, point.z);
      this.colliders = this.colliders.filter((_, index) => this.colliderOwners[index] !== id);
      this.colliderOwners = this.colliderOwners.filter(owner => owner !== id);
      this.addColliders({ ...original, ...point }, id);
    };
    move("s1j2", active(this.lumiView) ? "lumi-stagekeeper" : undefined);
    move("t1p2", active(this.echoView) ? "echo-organizer" : undefined);
    move("s2j2", active(this.orView) ? "or-assistant" : undefined);
    const elsewhere = active(this.lumiView) || active(this.echoView) || active(this.mokaView);
    const plaza = this.bellAtPlaza || (!elsewhere && this.orView && ["report", "completed"].includes(this.orView.phase) && this.orView.choices[5] === "b");
    // A late errand model or an acknowledgement may refresh residents during
    // the procession. The walk owns its cast until the scene changes.
    if (!this.stroll && !this.visiting) for (const id of GUESTS) {
      if (this.inCourt) move(id, COURT[id]);
      else if (this.gathered) move(id, `ending-${id}`);
      else move(id, id === "D" && plaza ? "or-report" : undefined);
    }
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
  sendLetter(from: string, to: string): void {
    if (!this.ready || reducedMotion?.matches || measureQuiet()) return;
    const location = (id: string) => this.actors.get(id)?.object.position ?? map.props.find(p => p.id === id) ?? map.zones[id];
    const origin = location(from), target = location(to);
    if (origin && target) {
      this.post.send(origin, target);
      sfx.place();
    }
  }
  /** A pickup or a set-down the server just confirmed gets a burst of motes, a hop from the player and a sound. */
  private feelCarry(): void {
    const carrying = this.mokaView?.basket === "player" || !!(this.lumiView?.carriedObjectId ?? this.echoView?.carriedObjectId ?? this.orView?.carriedObjectId);
    const changed = this.carrying !== undefined && carrying !== this.carrying; this.carrying = carrying;
    if (!changed || !this.ready) return;
    this.motes.burst(this.player.position.clone().setY(.3), carrying ? .8 : 1.2);
    if (this.playerCharacter) this.pops.pop(this.playerCharacter.object);
    if (carrying) sfx.pickup(); else sfx.place();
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
        let visible = !!object;
        for (let node = object; node; node = node.parent ?? undefined) visible &&= node.visible;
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
      const loading = Promise.all([
        ResidentProps.load(npc, this.scene, this.player, map.props.filter(prop => prop.id.startsWith(`${npc}-`)), key => this.load(key)),
        ...ids.map(async id => {
          let actor = this.actors.get(id);
          if (!actor) { const object = new THREE.Group(), marker = this.label(); object.userData.id = id; object.visible = false; object.add(marker); this.scene.add(object); actor = { object, marker }; this.actors.set(id, actor); }
          if (!actor.character) actor.character = await this.character(WALK_ON_ASSET[id]!, actor.object);
        }),
      ]).then(([props]) => {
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
    this.player.position.set(destination.x, 0, destination.z); this.cameraTarget.copy(this.player.position); this.stopDemiPlay(); this.demi?.reset(this.player.position);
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
    const path = findPath(this.player.position, target, this.colliders, map.bounds, point => this.visible(id, position, point));
    if (!path) return false;
    const destination = path.at(-1) ?? this.player.position;
    this.player.position.set(destination.x, 0, destination.z);
    this.stopDemiPlay();
    this.demi?.reset(this.player.position);
    this.cameraTarget.copy(this.player.position);
    return true;
  }
  private get canWalk(): boolean {
    return !!this.ready && !this.portrait && !this.storyPaused && (this.enabled || this.takingFirstSteps);
  }
  setMoveInput(x: number, y: number): void {
    if (x || y) this.auto = undefined;
    this.input = this.canWalk ? { x: (x - y) / Math.SQRT2, z: (-x - y) / Math.SQRT2 } : { x: 0, z: 0 };
  }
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
      if (id === "v1j2" && this.guideFlight !== undefined) continue;
      if (!actor.object.visible || this.inactiveTarget(id)) continue;
      const target = { id, x: actor.object.position.x, z: actor.object.position.z };
      if (targetDistance(pos, target) > reach || !this.visible(id, actor.object.position)) continue;
      if (this.available.has(id) || ![...this.actors].some(([otherId, other]) => other.object.visible && this.available.has(otherId) && other.object.position.distanceToSquared(actor.object.position) < 1e-8)) targets.push(target);
    }
    const actor = nearest(pos, targets, NEARBY_RANGE, previous);
    if (actor) return actor;
    return nearest(pos, propTargets(prop => !this.activeTargets(prop.id) || this.available.has(prop.id)), NEARBY_RANGE, previous);
  }
  interactNearby(): void {
    if (!this.enabled || !this.ready || this.portrait || this.talking) return;
    this.retryResidentLoading();
    const id = this.findNearby(); if (!id) return;
    this.interactTarget(id);
  }
  private target(id: string): (Vec2 & { colliders?: Collider[] }) | undefined {
    if (id === "v1j2" && this.guideFlight !== undefined) return map.zones["moka-guide"];
    if (id === DEMI_ID) return this.demiMode === "follow" ? { x: this.demi.object.position.x, z: this.demi.object.position.z } : undefined;
    const actor = this.actors.get(id), prop = this.props.get(id);
    if (actor && actor.object.visible !== false) return { x: actor.object.position.x, z: actor.object.position.z };
    if (prop) return { x: prop.x, z: prop.z, colliders: this.collidersOf(id) };
    return undefined;
  }
  walkToGround(x: number, y: number): void {
    if (!this.canWalk || this.talking) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(2 * (x - rect.left) / rect.width - 1, 1 - 2 * (y - rect.top) / rect.height), this.camera);
    const point = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0)), new THREE.Vector3());
    if (!point) return;
    if (this.takingFirstSteps) {
      const at = firstStep(map.spawn, point);
      point.set(at.x, 0, at.z);
    }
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
  interactTarget(id: string): void {
    if (!this.enabled || !this.ready || this.portrait || this.talking) return;
    if (id === DEMI_ID) { this.tapDemi(); return; }
    if (id === "v1j2" && this.available.has("moka-workshop-dropoff")) id = "moka-workshop-dropoff";
    const target = this.target(id); if (!target) return;
    if (this.inactiveTarget(id)) return;
    const actorAtTarget = this.actors.get(id);
    if (actorAtTarget && !this.available.has(id) && [...this.actors].some(([otherId, other]) => this.available.has(otherId) && other.object.position.distanceToSquared(actorAtTarget.object.position) < 1e-8)) return;
    this.tapMarker.position.set(target.x, .05, target.z); this.tapMarker.scale.setScalar(this.targetRingScale(id)); this.tapAge = 0;
    const playerPosition = this.player.position;
    const targetPosition = new THREE.Vector3(target.x, 0, target.z);
    if (!nearest(playerPosition, [{ id, ...target }]) || !this.visible(id, targetPosition)) {
      this.input = { x: 0, z: 0 };
      const route = id === "moka-workshop-dropoff" && this.mokaView?.basket === "player" ? this.mokaView.route : null;
      // Both delivery routes close in on the stand at each turn. A player may
      // walk part of it by hand, set down the basket or tap again mid-route.
      const remaining = Math.hypot(playerPosition.x - target.x, playerPosition.z - target.z);
      const waypoints = route ? quest.routes[route === "shortcut" ? "a" : "b"].waypoints
        .map(key => map.zones[key]!)
        .filter(point => Math.hypot(point.x - target.x, point.z - target.z) + NEARBY_RANGE < remaining) : [];
      // On delivery, approach the free side of the counter so neither face
      // hides behind the basket in this fixed diagonal view.
      const clear = (point: Vec2) => this.visible(id, targetPosition, point) &&
        (id !== "moka-workshop-dropoff" || (point.x - target.x) - (point.z - target.z) < -.8);
      // The stand blocks the last sideways step at the bell handoff.
      // Plan a clear view of Tors's palm from the outset, on either route.
      const handoff = id === "D" && this.orView?.phase === "report";
      const beside = (p: Vec2) => Math.abs((p.x - target.x) - (p.z - target.z)) > .92 && clear(p);
      let path = waypoints.length ? findPathVia(playerPosition, waypoints, target, this.colliders, map.bounds, clear)
        : findPath(playerPosition, target, this.colliders, map.bounds, handoff ? beside : clear);
      if (!path && handoff) path = findPath(playerPosition, target, this.colliders, map.bounds, clear);
      if (path && actorAtTarget?.character && !waypoints.length)
        path = approachActor(playerPosition, path, target, this.colliders, map.bounds, clear);
      this.auto = path ? { id, path, best: Infinity, stalled: 0 } : undefined;
      if (!path) this.onPathBlocked();
      return;
    }
    this.auto = undefined;
    if (!this.visible(id, targetPosition)) return;
    const actor = this.actors.get(id); const prop = this.props.get(id); const position = actor?.object.position ?? prop!; const dx = position.x - this.player.position.x, dz = position.z - this.player.position.z;
    this.input = { x: 0, z: 0 }; this.pace = 0; this.glide = null; if (dx || dz) { this.player.rotation.y = Math.atan2(dx, dz); if (actor?.character) actor.object.rotation.y = Math.atan2(-dx, -dz); }
    this.talking = id; this.focusSpeaker(id);
    const examining = prop && !this.activeTargets(id);
    if (!examining || !measureQuiet()) sfx.greet();
    this.onInteract(examining ? `examine:${prop.zone ? `${prop.asset}.${prop.zone}` : prop.asset}` : id);
  }
  hitTargetAt(clientX: number, clientY: number): string | null {
    if (!this.enabled || !this.ready || this.portrait || this.talking) return null;
    this.retryResidentLoading();
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (!rect.width || !rect.height || clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom) return null;
    const candidates: { id: string; distance: number; available: boolean }[] = [];
    for (const id of [...this.actors.keys(), ...this.props.keys(), DEMI_ID]) {
      const target = this.target(id); if (!target || this.inactiveTarget(id)) continue;
      const actor = this.actors.get(id), object = actor?.character?.object ?? this.propObjects.get(id) ?? (id === DEMI_ID ? this.demi.object : undefined);
      // The visible seal is another fingertip-sized target. Never stretch the
      // prop's hit box across the space between its silhouette and the seal.
      const marker = actor?.marker ?? (this.propMarker?.id === id ? this.propMarker.sprite : undefined);
      if (marker?.visible && this.available.has(id)) {
        const point = marker.getWorldPosition(new THREE.Vector3()).project(this.camera);
        const distance = Math.hypot(clientX - rect.left - (point.x + 1) * rect.width / 2, clientY - rect.top - (1 - point.y) * rect.height / 2);
        if (distance <= 24) candidates.push({ id, distance, available: true });
      }
      const box = object ? new THREE.Box3().setFromObject(object) : new THREE.Box3();
      if (box.isEmpty()) box.set(new THREE.Vector3(target.x, 0, target.z), new THREE.Vector3(target.x, .6, target.z));
      let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
      for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) {
        const p = new THREE.Vector3(x, y, z).project(this.camera);
        const sx = rect.left + (p.x + 1) * rect.width / 2, sy = rect.top + (1 - p.y) * rect.height / 2;
        left = Math.min(left, sx); right = Math.max(right, sx); top = Math.min(top, sy); bottom = Math.max(bottom, sy);
      }
      const cx = (left + right) / 2, cy = (top + bottom) / 2;
      if (Math.abs(clientX - cx) <= Math.max(24, (right - left) / 2) && Math.abs(clientY - cy) <= Math.max(24, (bottom - top) / 2)) candidates.push({ id, distance: Math.hypot(clientX - cx, clientY - cy), available: this.available.has(id) });
    }
    candidates.sort((a, b) => Number(b.available) - Number(a.available) || a.distance - b.distance || a.id.localeCompare(b.id));
    return candidates[0]?.id ?? null;
  }
  private async ground(terrain: Promise<THREE.Object3D>, footprints: Collider[]): Promise<void> {
    const asset = manifest[map.terrain.asset];
    if (!asset) throw new Error("Missing terrain asset");
    // Start the real load at once. Only when it fails do we probe whether the file is simply absent (a dev server answers 200 with HTML).
    try { await this.nature.build(await terrain, footprints); return; } catch (error) {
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
  /** Warm each picture before the camera can reveal it in a shadow pass.
   * The first pair also yields. A frame callback can run before queued input. */
  private async prepareCards(): Promise<void> {
    const cast = [this.demi, ...this.characters];
    for (const [index, { figure }] of cast.entries()) {
      if (index % 2 === 0) await nextLoadingTurn();
      const painting = figure.mesh.material.map;
      if (painting) this.renderer.initTexture(painting);
    }
  }
  private async character(key: string, parent: THREE.Group): Promise<Character> {
    if (!SPRITES[key]) throw new Error(`No sprite card for actor: ${key}`);
    const figure = new SpriteFigure(key, await loadSpriteTexture(key)); parent.add(figure.object); this.blobs.add(parent, 1, figure);
    const character: Character = { object: figure.object, figure }; this.characters.push(character); this.animate(character, "idle"); return character;
  }
  /**
   * While a line is being spoken, the player and the speaking card lean slightly toward each other. It follows the
   * conversation partner only, and stops while choices are on screen so no card is singled out during a choice.
   */
  private attendSpeaker(dt: number): void {
    const pair = this.speaker ?? this.talking;
    const speaking = pair && this.voice && !this.enabled && this.choicesTop === null && !this.briefing ? this.actors.get(pair) : undefined;
    const side = speaking ? screenSide(speaking.object.position.x - this.player.position.x, speaking.object.position.z - this.player.position.z) : 0;
    this.playerCharacter?.figure.attend(this.boardTop === undefined ? side : this.boardLean);
    this.demi.figure.attend(.8 * this.boardLean);
    if (this.boardLean) this.boardLean = Math.abs(this.boardLean) < .001 ? 0 : THREE.MathUtils.damp(this.boardLean, 0, 2.8, dt);
    for (const actor of this.actors.values()) actor.character?.figure.attend(actor === speaking ? -side : 0);
  }
  /** The resident being walked to turns toward the player as they come close, instead of facing the wrong way until the greeting. */
  private noticeApproach(id: string): void {
    const actor = this.actors.get(id); if (!actor?.character) return;
    const dx = actor.object.position.x - this.player.position.x, dz = actor.object.position.z - this.player.position.z;
    if (Math.hypot(dx, dz) < 2.4) actor.object.rotation.y = Math.atan2(-dx, -dz);
  }
  /** A nearby resident follows a passer-by, then eases back to its resting heading.
   * Never steer the actors while a choice is on screen. */
  private lookAtPasserby(): void {
    for (const actor of this.actors.values()) {
      if (!actor.character || !actor.object.visible) continue;
      const dx = this.player.position.x - actor.object.position.x, dz = this.player.position.z - actor.object.position.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < 1.9 ** 2 && d2 > .05) actor.object.rotation.y = Math.atan2(dx, dz);
      else if (d2 > 2.6 ** 2) actor.object.rotation.y = 0;
    }
  }
  private animate(character: Character | undefined, name: string): void {
    if (!character || character.current === name) return;
    // A new action starts now, never while the actor was outside the frustum.
    character.pending = 0;
    character.figure.play(name as "idle" | "walk" | "talk"); character.current = name;
  }
  // Markers need independent transforms and visibility but all show the same exclamation mark.
  private markerMaterial?: THREE.SpriteMaterial;
  private label(): THREE.Sprite {
    const marker = new THREE.Sprite(this.markerMaterial ??= this.makeMarkerMaterial());
    marker.visible = false;
    return marker;
  }
  private makeMarkerMaterial(): THREE.SpriteMaterial {
    const canvas = document.createElement("canvas"); canvas.width = canvas.height = 128; const ctx = canvas.getContext("2d")!;
    // Design-system tokens: `marker` star gold with its `star-edge` rim, and the `ink` glyph (12.6:1 on the gold).
    ctx.fillStyle = "#FFE082"; ctx.strokeStyle = "#C79A2E"; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(64, 64, 58, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#231C35"; ctx.font = "bold 96px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("!", 64, 68);
    const map = new THREE.CanvasTexture(canvas);
    this.renderer.initTexture(map);
    return new THREE.SpriteMaterial({ map, transparent: true, toneMapped: false });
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
    const canvas = this.renderer.domElement, view = canvas.parentElement!;
    this.portrait = view.inert;
    if (!view.clientWidth || !view.clientHeight) return;
    const mobile = navigator.maxTouchPoints > 0 || Math.min(view.clientWidth, view.clientHeight) < 600;
    const ratio = Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 2, QUALITY_STEPS[this.qualityStep]!.pixelRatio);
    const surface = renderSurface(view, ratio, this.surface);
    if (this.portrait && surface === this.surface) return;
    const { width: w, height: h } = surface;
    this.viewAspect = w / h;
    if (surface !== this.surface) {
      // Changing the WebGL backing store after a hidden rotation can leave the
      // compositor showing only the CSS sky. Set size and density in one pass.
      if (!this.surface || !fixedDrawingBuffer(navigator)) this.renderer.setDrawingBufferSize(w, h, ratio);
      canvas.style.width = w + "px"; canvas.style.height = h + "px";
      this.surface = surface;
    }
    if (!keepCamera) this.choicesTop = null;
    const shadowSize = Math.min(mobile ? 1024 : 2048, Math.max(512, 2 ** Math.ceil(Math.log2(Math.max(w, h) * ratio))));
    this.effects?.resize(mobile, this.renderer.getPixelRatio()); this.motes.resize(this.renderer.getPixelRatio()); this.lightFlower?.resize(this.renderer.getPixelRatio(), QUALITY_STEPS[this.qualityStep]!.flora); this.nature.resize(mobile, QUALITY_STEPS[this.qualityStep]!.flora);
    this.camera.near = .1; this.camera.far = 100;
    if (!keepCamera) this.updateCamera(0, true);
    // After updateCamera, which measures the view height for the new size.
    this.lights.resize(this.wideShadow ? 2.65 : this.viewHalfHeight, this.viewAspect, shadowSize);
  }
  private briefingHeight(): number {
    return reducedMotion?.matches ? this.viewHalfHeight : Math.min(1.32, .64 * this.viewHalfHeight);
  }
  private updateCamera(dt: number, snap = false): void {
    const speaker = this.speaker ? this.target(this.speaker) : undefined;
    const viewportHeight = this.renderer.domElement.clientHeight;
    if (snap) this.viewHalfHeight = THREE.MathUtils.clamp(1.82 + (viewportHeight - 390) / 670, 1.76, 2.55);
    const atBoard = this.boardTop !== undefined;
    const top = this.boardTop ?? this.choicesTop;
    // On a tall screen bring the pair nearer the workbench, leaving the workshop visible behind them.
    const panel = top === null ? undefined : { top: top - this.renderer.domElement.getBoundingClientRect().top, viewportHeight, align: atBoard ? .72 : .5 };
    const together = this.postman.visible || (!this.enabled && !!(speaker || this.talking || panel));
    // Let the camera breathe in at a conversation. Open back up for a pair far apart or a tall choice panel.
    const speakerActor = this.speaker ? this.actors.get(this.speaker) : undefined;
    const wisp = this.postman.visible && this.player.position.distanceToSquared(this.postman.position) < 1.5 ** 2;
    const atGate = this.demiMode === "gate";
    const partner = atGate || atBoard ? this.demi.object.position : speaker && !this.postman.visible ? speakerActor?.object.position ?? new THREE.Vector3(speaker.x, 0, speaker.z)
      : this.openingWalk ? this.demi.object.position : wisp ? this.postman.position : this.player.position;
    const spread = this.player.position.distanceTo(partner);
    const gate = map.zones.gate!;
    const distance = Math.hypot(gate.x - this.player.position.x, gate.z - this.player.position.z);
    const portal = !panel && !this.gathered && !this.briefing && (!this.speaker || this.speaker === "gate")
      ? 1 - THREE.MathUtils.smoothstep(distance, 1.15, 3.6) : 0;
    if (this.wideShadow !== (portal > 0)) {
      this.wideShadow = portal > 0;
      this.lights.resize(this.wideShadow ? 2.65 : this.viewHalfHeight, this.viewAspect, this.lights.sun.shadow.mapSize.x);
    }
    const naming = this.gathered && this.demi.named;
    const visit = this.visiting && this.visiting !== "home" && !panel && this.actors.get(this.visiting)?.object;
    const closeUp = !panel && !!this.gesture;
    const zoom = panel ? 1 : closeUp ? .55 : naming ? .68 : visit ? .68 + .32 * THREE.MathUtils.smoothstep(spread, 1.08, 2.16) : this.gathered ? 1 : together ? .72 + .28 * THREE.MathUtils.smoothstep(spread, .95, 2.6) : 1;
    const base = this.viewHalfHeight * (reducedMotion?.matches ? 1 : zoom);
    const playerHeight = this.playerCharacter?.figure.standingHeight ?? .85;
    const speakerHeight = atGate || atBoard ? SPRITES.demi!.height : (wisp ? this.postmanCharacter : speakerActor?.character)?.figure.standingHeight ?? playerHeight;
    const limit = this.speaker === "v1j2" && this.receivingBasket() ? 1.8 : 1.2;
    const conversation = !this.enabled && !!speakerActor?.character && (!this.gathered || (!!visit && !this.farewell)) && !closeUp && spread < limit && !this.briefing;
    const aside = this.keepsake?.visible;
    const near = reducedMotion?.matches ? base : aside ? .86 : Math.min(1.24, this.viewHalfHeight * .62);
    const framed = this.glimpse && !panel
      ? openingFrame(this.glimpse.view, this.glimpse.elapsed, this.viewAspect)
      : atGate && !panel && this.sanctuary.gate
      ? this.sanctuary.gate.frame(this.player.position, this.demi.object.position, near, !!reducedMotion?.matches)
      : this.inCourt && !closeUp && !naming ? courtFrame(this.viewAspect, viewportHeight, panel?.top ?? null, reducedMotion?.matches ? base : 1.16)
      : panel && !this.briefing ? pairFrame(this.player.position, partner, playerHeight, speakerHeight, base * (reducedMotion?.matches ? 1 : atBoard ? .69 : .77), panel)
      : this.takingFirstSteps && this.triedWalking
      ? pairFrame(this.player.position, this.demi.object.position, playerHeight, SPRITES.demi!.height, base, { top: viewportHeight * .72, viewportHeight })
      : conversation ? pairFrame(this.player.position, partner, playerHeight, speakerHeight, near, { top: viewportHeight * (aside ? .68 : .73), viewportHeight }) : undefined;
    const desired = this.briefing ? this.briefingHeight() : framed?.halfHeight ?? THREE.MathUtils.lerp(base, Math.max(2.65, this.viewHalfHeight), portal);
    this.cameraHalfHeight = snap || reducedMotion?.matches ? desired : THREE.MathUtils.damp(this.cameraHalfHeight, desired, panel ? 12 : 5, dt);
    const focus = this.briefing ? this.cameraTarget
      : framed ? framed.focus
      : portal > 0 ? this.player.position.clone().addScaledVector(VIEW_UP, .13 * this.viewHalfHeight + portal * .26)
      : closeUp ? dialogueFocus(this.player.position, this.player.position, this.cameraHalfHeight)
      : naming ? dialogueFocus(this.player.position, this.demi.object.position, this.cameraHalfHeight)
      : visit ? dialogueFocus(this.player.position, visit.position, this.cameraHalfHeight)
      : this.gathered && !panel ? dialogueFocus(this.player.position, this.player.position, this.cameraHalfHeight).addScaledVector(VIEW_UP, .45)
      : together ? dialogueFocus(this.player.position, partner, this.cameraHalfHeight)
      : this.enabled ? this.player.position.clone().addScaledVector(VIEW_UP, this.viewHalfHeight * .13)
        .add(new THREE.Vector3(this.input.x, 0, this.input.z).multiplyScalar(.25)) : this.cameraTarget;
    if (snap || reducedMotion?.matches) { this.cameraTarget.copy(focus); this.cameraVelocity.set(0, 0, 0); }
    else for (const axis of ["x", "y", "z"] as const) [this.cameraTarget[axis], this.cameraVelocity[axis]] = smoothDamp(this.cameraTarget[axis], focus[axis], this.cameraVelocity[axis], panel ? .11 : .2, dt);
    const target = this.cameraTarget.clone();
    this.camera.position.copy(target).add(CAMERA_OFFSET); this.camera.lookAt(target); this.camera.updateMatrixWorld();
    this.camera.left = -this.cameraHalfHeight * this.viewAspect; this.camera.right = -this.camera.left; this.camera.top = this.cameraHalfHeight; this.camera.bottom = -this.cameraHalfHeight; this.camera.updateProjectionMatrix();
    const pixel = 2 * this.cameraHalfHeight / this.renderer.domElement.clientHeight;
    // Every marker floats on the same slow beat (design system: progress marker drifts up and down); still under reduced motion.
    const bob = reducedMotion?.matches ? 0 : 3 * Math.sin(performance.now() / 1000 * Math.PI * 2 / 2.4);
    this.placeMarkers(pixel, bob);
    // Shadows are fitted around the ground at the middle of the view, which sits up-screen of the player.
    this.lights.update(dt, target.addScaledVector(CAMERA_OFFSET, -target.y / CAMERA_OFFSET.y));
  }
  private placeMarkers(pixel: number, bob: number): void {
    const size = MARKER_SIZE_PX * pixel, lift = (8 + bob + MARKER_SIZE_PX / 2) * pixel / VIEW_UP.y;
    for (const actor of this.actors.values()) {
      if (!actor.marker.visible) continue;
      // Height follows the painted silhouette, independent of the yaw of its invisible shadow twin.
      const height = actor.character?.figure.standingHeight ?? .6;
      actor.marker.scale.set(size, size, 1);
      actor.marker.position.set(0, height + lift, 0);
    }
    if (this.propMarker?.sprite.visible) {
      this.propMarker.sprite.scale.set(size, size, 1);
      this.propMarker.sprite.position.y = this.propMarker.top + lift;
    }
  }
  /** Moves to a lower quality step chosen by the frame-time governor. */
  private applyQuality(step: number): void {
    this.qualityStep = step;
    this.renderer.shadowMap.autoUpdate = QUALITY_STEPS[step]!.shadowEvery === 1;
    this.resize(true);
  }
  private tick(): void {
    if (document.hidden) return;
    // Resume on the first uncovered frame after the film, even if it was skipped.
    if (this.covered || this.frameCount % 10 === 0) this.covered = !!document.querySelector(".cinematic, .intent-card, .overlay.title");
    if (this.covered || this.portrait) { setAmbience(false); this.frameCount++; this.lastTime = 0; this.frame = requestAnimationFrame(() => this.tick()); return; }
    const now = performance.now() / 1000, elapsed = this.lastTime ? now - this.lastTime : 0, dt = Math.min(elapsed, .05); this.lastTime = now;
    const paused = this.storyPaused;
    if (this.sky) {
      this.sky.render(this.renderer, paused ? 0 : Math.min(.15, elapsed), !!reducedMotion?.matches, this.viewAspect);
      this.frame = requestAnimationFrame(() => this.tick());
      return;
    }
    if (this.ready) { const next = this.governor.sample(elapsed); if (next !== null) this.applyQuality(next); }
    let moving = false, distance = 0;
    if (this.stroll && this.ready && !paused) {
      distance = this.stepStroll(reducedMotion?.matches ? Infinity : Math.min(.1, elapsed));
      moving = distance > 1e-6 && !reducedMotion?.matches;
    } else if (this.farewell && this.ready && !paused) {
      distance = this.stepFarewell(reducedMotion?.matches ? Infinity : Math.min(.1, elapsed));
      moving = distance > 1e-6 && !reducedMotion?.matches;
    } else if (this.openingWalk && this.ready && !paused) {
      distance = this.stepOpening(elapsed);
      moving = distance > 1e-6;
    } else if (this.canWalk && this.auto) {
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
    } else if (this.canWalk && (this.input.x || this.input.z || (this.glide && this.pace > .02))) {
      // Held input walks at full pace; after a release the walk carries on in the same direction while the pace runs out.
      const held = !!(this.input.x || this.input.z);
      if (held) this.glide = { ...this.input };
      this.pace = paceToward(this.pace, held ? 1 : 0, dt);
      const before = this.player.position, stepped = step({ x: before.x, z: before.z }, held ? this.input : this.glide!, dt * this.pace, this.colliders, map.bounds);
      const next = this.takingFirstSteps ? firstStep(map.spawn, stepped) : stepped;
      const dx = next.x - before.x, dz = next.z - before.z; distance = Math.hypot(dx, dz); moving = distance > 1e-6;
      if (moving) { this.player.rotation.y = Math.atan2(dx, dz); this.player.position.set(next.x, 0, next.z); }
    } else { this.pace = 0; this.glide = null; }
    if (this.takingFirstSteps && !paused) {
      if (moving) this.leadFromShell();
      else if (this.triedWalking) this.demi.face(this.player.position);
    }
    // Paths and standing spots are flat; out on the meadow the player walks over its low mounds.
    this.player.position.y = this.nature.heightAt(this.player.position.x, this.player.position.z);
    const voice = !this.enabled && this.choicesTop === null ? this.voice : null;
    if (!paused) {
      this.animate(this.postmanCharacter, voice === "wisp" ? "talk" : "idle");
      this.actGesture(dt);
      this.animate(this.playerCharacter, moving ? "walk" : voice === "player" ? "talk" : "idle");
    }
    // Footsteps follow the distance actually covered, so they stop with the player at walls and in dialogue.
    if (moving) {
      this.stride += distance;
      if (this.stride >= FOOT_SPACING) {
        this.stride %= FOOT_SPACING;
        if (!reducedMotion?.matches && (this.canWalk || this.farewell || this.stroll)) this.sanctuary.footfall(this.player.position, this.player.rotation.y);
        sfx.step(surfaceAt(this.player.position.x, this.player.position.z, this.footing()), this.answerRoute());
      }
    } else this.stride = 0;
    setAmbience(true);
    if (this.demiPath && !paused) {
      const result = followPath({ position: this.demi.object.position, ...this.demiPath, status: "walking" }, this.demiPath.target, this.colliders, map.bounds, dt);
      const dx = result.position.x - this.demi.object.position.x, dz = result.position.z - this.demi.object.position.z;
      this.demi.walkTo(result.position);
      this.puppyStride += Math.hypot(dx, dz);
      if (this.puppyStride > .23) {
        if (!reducedMotion?.matches) this.sanctuary.footfall(this.demi.object.position, this.demi.object.rotation.y);
        this.puppyStride %= .23;
      }
      this.demiPath = result.status === "walking" ? { ...this.demiPath, path: result.path, best: result.best, stalled: result.stalled } : undefined;
      if (!this.demiPath) {
        if (this.demiMode === "gate") this.lookToGate(); else this.demi.face(this.player.position);
      }
    }
    // Demi is smaller than the player, so its flank step checks a narrower clearance.
    if (this.puppyClearance?.source !== this.colliders || this.puppyClearance.size !== this.colliders.length)
      this.puppyClearance = { source: this.colliders, size: this.colliders.length, clear: walkable(this.colliders, map.bounds, .12) };
    if (!paused) {
      this.demi.update(this.player.position, dt, this.puppyClearance.clear, voice === DEMI_ID);
      this.updateDemiPlay(dt, moving);
    }
    this.demi.object.position.y = this.nature.heightAt(this.demi.object.position.x, this.demi.object.position.z);
    if (moving) this.playerCharacter?.figure.move(distance);
    if (this.enabled && !this.talking) this.lookAtPasserby();
    if (!paused) this.stepGuide(dt);
    if (!paused) for (const [id, actor] of this.actors) {
      const walking = this.stroll?.leg.id === id || (this.farewell?.leg.id === "home" && GUESTS.some(guest => guest === id));
      this.animate(actor.character, walking ? "walk" : voice === id ? "talk" : "idle");
    }
    this.attendSpeaker(paused ? 0 : dt);
    if (this.recollection && !paused) this.stepMeeting(dt);
    const nearby = this.enabled && this.ready && !this.portrait && !this.talking ? this.findNearby(this.nearby) : null;
    if (nearby !== this.nearby) { this.nearby = nearby; if (nearby) this.nearbyMarker.scale.setScalar(this.targetRingScale(nearby)); this.onNearbyChange(nearby ? { id: nearby, available: true, examine: this.props.has(nearby) && !this.activeTargets(nearby) } : null); }
    this.nearbyMarker.visible = !!nearby;
    if (nearby) { const target = this.target(nearby)!; this.nearbyMarker.position.set(target.x, .04, target.z); }
    this.tapAge += dt; updateTapRing(this.tapMarker, this.tapAge);
    this.post.update(dt, !!reducedMotion?.matches || measureQuiet());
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
      character.far = distance > reach;
      if (paused) continue;
      character.pending = (character.pending ?? 0) + dt;
      if (!character.far) near.push({ character, distance });
    }
    if (near.length > FULL_RATE) near.sort((a, b) => a.distance - b.distance);
    near.forEach(({ character }, rank) => {
      if (rank >= FULL_RATE && (rank + this.frameCount) % 2) return;
      const elapsed = character.pending!; character.pending = 0;
      character.figure.update(elapsed);
    });
    this.blobs.update();
    if (!paused) this.keepsake?.update(dt, !!reducedMotion?.matches);
    if (!paused && this.demiMode === "gate") this.sanctuary.gate?.update(dt, !!reducedMotion?.matches, this.choicesTop !== null);
    if (this.glimpse && !paused && !reducedMotion?.matches) this.glimpse.elapsed += dt;
    this.updateCamera(this.postman.visible ? elapsed : dt);
    this.effects?.update(dt, this.player.position, this.camera);
    this.lightFlower?.update(dt, this.camera, measureQuiet());
    this.sanctuary.update(dt, this.camera, !!reducedMotion?.matches || measureQuiet());
    // Trees and bushes in front of a character, or of an errand prop that can be tapped now, turn see-through around it.
    const figures = [this.player.position];
    if (this.demi.object.visible) figures.push(this.demi.object.position);
    if (this.postman.visible) figures.push(this.postman.position);
    for (const actor of this.actors.values()) if (actor.character && !actor.character.far && actor.object.visible) figures.push(actor.object.position);
    for (const id of this.available) { const object = this.propObjects.get(id); if (object?.visible && object.position.distanceToSquared(this.player.position) < 64) figures.push(object.position); }
    this.nature.update(dt, this.player.position, this.camera, figures);
    this.groundCover.update(this.camera);
    const every = QUALITY_STEPS[this.qualityStep]!.shadowEvery;
    if (every > 1) this.renderer.shadowMap.needsUpdate = this.frameCount % every === 0;
    this.frameCount++;
    if (this.ready) this.renderer.render(this.scene, this.camera); this.frame = requestAnimationFrame(() => this.tick());
  }
}
