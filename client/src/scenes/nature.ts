import * as THREE from "three";
import type { Collider, Vec2 } from "../core/world/types";
import { GroundSampler, blocked } from "./nature-grass";
import { BiomeMap, paintGround } from "./nature-biome";
import { Meadow } from "./nature-flora";
import { Backdrop } from "./nature-backdrop";
import { Birds, Butterflies } from "./nature-fauna";
import { LakeWater } from "./nature-water";
import { SceneryField } from "./nature-scenery";
import { applyWind, windDepthMaterial, wind } from "./nature-wind";
import { PathField, type PathSpec } from "./path-field";
import { Relief } from "./nature-relief";
import { applyReveal, coversSubject, FOLIAGE_ORDER, updateReveal } from "./nature-reveal";

type Spot = Vec2 & { asset: string; id?: string; rot?: number; scale?: number };
export type NatureMap = { props: Spot[]; zones: Record<string, Vec2>; lake?: Vec2[]; actors?: Vec2[]; outer?: Vec2[]; bridges?: Vec2[][]; paths?: PathSpec[] };

// Sway amplitude in world units at the very top of each asset. Roots stay planted because the weight grows with height squared.
const SWAY: [RegExp, number][] = [[/^tree-/, .09], [/^bush(-|$)/, .05], [/^flower-cluster-/, .05], [/^grass-/, .06], [/^water-reed$/, .07]];
// The merged grove field sways like a tree up to the tallest crown (tree-layered, 1.8 at scale 1). Low plants in it
// barely move, since the weight grows with height squared.
const GROVE_SWAY = { amp: .09, height: 1.8 };
// Halls, stages, and the bridge hold a wide level yard around them (see `flat` below).
const LARGE_PROP = /^(entrance-house|plaza-hall|bakery|library|smithy|lake-pavilion|festival-stage|memory-gate|bridge|well)$/;
// Furniture and work props stay on flat ground too. Plants, rocks, and pebbles may sit on a mound and are lifted onto it.
const FLAT_PROP = /^(prop-|signboard|bench|streetlight|fence|log|barrel|bread-crate|book-stack|tool-rack|flower-bed|resident-|water-)/;

/**
 * The living layer of the village: wind, grass, water, birds, and butterflies.
 * It reacts to time and to how close the player is, never to dialogue, choices, or results.
 */
export class Nature {
  private meadow?: Meadow;
  private backdrop?: Backdrop;
  private birds?: Birds;
  private butterflies?: Butterflies;
  private stones?: SceneryField;
  private mounds?: SceneryField;
  private groves?: SceneryField;
  private readonly screens: THREE.Object3D[] = [];
  private subjects?: readonly Vec2[];
  private readonly lake?: LakeWater;
  private readonly pathField?: PathField;
  private readonly relief?: Relief;
  private time = 0;
  private mobile = false;
  private flora = 1;
  private readonly reduced = typeof window !== "undefined" && window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : undefined;

  constructor(private readonly scene: THREE.Scene, private readonly map: NatureMap) {
    const shore = map.lake, center = map.zones.lake;
    if (shore && center) this.lake = new LakeWater(scene, shore, center);
    // Hall doors get worn landings and stray dead ends thin out; only the painted ground and grass placement read this.
    if (map.paths?.length && map.outer?.length) this.pathField = new PathField(map.paths, map.outer, undefined, { props: map.props, spots: map.actors, decks: map.bridges });
    // The meadow is held level at halls, furniture, errand props, characters, and zones; mounds roll everywhere else.
    const flat = [
      ...map.props.filter(p => LARGE_PROP.test(p.asset) || FLAT_PROP.test(p.asset) || /^(moka|lumi|echo|or)-/.test(p.id ?? "")).map(p => LARGE_PROP.test(p.asset) ? { x: p.x, z: p.z, r: 2.3, ramp: 1 } : { x: p.x, z: p.z, r: .55, ramp: .8 }),
      ...(map.actors ?? []).map(a => ({ x: a.x, z: a.z, r: .45, ramp: .8 })),
      ...Object.values(map.zones).map(z => ({ x: z.x, z: z.z, r: 1.18, ramp: .8 })),
    ];
    if (this.pathField && map.outer?.length) { const field = this.pathField; this.relief = Relief.plan({ pathEdge: (x, z) => field.edgeDistance(x, z), outer: map.outer, lake: map.lake, bridges: map.bridges ?? [], flat }); }
  }

  /** Height of the meadow at a point: zero on paths, yards, and standing spots; the top of a mound elsewhere. */
  heightAt(x: number, z: number): number { return this.relief?.heightAt(x, z) ?? 0; }

  /** Normalised distance to the nearest star-sand path centreline (1 at its edge); Infinity when the map has no paths. */
  pathDistance(x: number, z: number): number { return this.pathField ? this.pathField.normDistance(x, z) : Infinity; }

  frameSubjects(subjects?: readonly Vec2[]): void {
    this.subjects = subjects;
    for (const object of this.screens) object.visible = !subjects || !coversSubject(object.position, subjects);
  }

  /** Called for every placed prop: gives plants their sway and hands lake plants to the water. */
  dress(object: THREE.Object3D, asset: string): void {
    if (asset === "water-flower" || asset === "water-reed") this.lake?.adopt(object, asset);
    const amp = SWAY.find(([pattern]) => pattern.test(asset))?.[1];
    const screen = /^(tree-|bush|signboard|streetlight)/.test(asset);
    if (screen || asset === "light-flower") this.screens.push(object);
    const reveal = screen || (LARGE_PROP.test(asset) && asset !== "bridge");
    if (!amp && !reveal) return;
    object.traverse(child => {
      if (!(child instanceof THREE.Mesh)) return;
      if (screen) child.renderOrder = FOLIAGE_ORDER;
      child.geometry.computeBoundingBox();
      const height = Math.max(.05, child.geometry.boundingBox!.max.y);
      for (const material of Array.isArray(child.material) ? child.material : [child.material]) {
        if (amp) {
          const shared = material.userData.wind as { uHeight: { value: number } } | undefined;
          if (shared) shared.uHeight.value = Math.max(shared.uHeight.value, height); else applyWind(material, { amp, height, grass: asset.startsWith("grass-") });
          if (child.castShadow) child.customDepthMaterial = windDepthMaterial(material);
        }
        if (reveal && !material.userData.reveal) {
          material.userData.reveal = true;
          const size = child.geometry.boundingBox!.getSize(new THREE.Vector3());
          applyReveal(material, screen ? new THREE.Vector2(height, Math.max(size.x, size.z) / 2) : undefined);
        }
      }
    });
  }

  /** Called once the terrain mesh is in the scene: everything that needs to know where the grass is. */
  build(terrain: THREE.Object3D, colliders: Collider[]): void {
    const ground = new GroundSampler(terrain, .1, this.pathField, this.relief && ((x, z) => this.relief!.heightAt(x, z)));
    const biomes = new BiomeMap(this.map.zones);
    paintGround(terrain, biomes, this.pathField);
    // The mounds share the terrain's (painted) material and take the terrain colour under them, so no seam shows.
    let groundMaterial: THREE.Material | undefined;
    terrain.traverse(child => { if (!groundMaterial && child instanceof THREE.Mesh && (child.material as THREE.MeshStandardMaterial).vertexColors) groundMaterial = child.material as THREE.Material; });
    if (this.relief?.list.length && groundMaterial) this.mounds = SceneryField.fromPieces(this.scene, this.relief.pieces((x, z, into) => ground.color(x, z, into)), groundMaterial, "meadow-mounds");
    const clearObjects = [...(this.map.actors ?? []), ...this.map.props.filter(p => !p.id?.startsWith("nature-"))];
    // Tall grass and bushes keep clear of every spot where someone stands or talks.
    this.meadow = new Meadow(this.scene, ground, colliders, biomes, [...Object.values(this.map.zones), ...(this.map.actors ?? [])], this.map.bridges ?? [], this.pathField, clearObjects);
    if (this.map.outer) this.backdrop = new Backdrop(this.scene, this.map.outer, (x, z) => ground.edgeDistance(x, z));
    this.meadow.setDensity((this.mobile ? .7 : 1) * this.flora);
    const anchors = ["entrance", "plaza", "bakery", "library", "smithy", "lake", "gate"].map(id => this.map.zones[id]).filter((zone): zone is Vec2 => !!zone);
    this.birds = new Birds(this.scene, ground, colliders, anchors);
    const flowers = this.map.props.filter(prop => /^flower-(cluster-|bed)/.test(prop.asset));
    this.butterflies = new Butterflies(this.scene, flowers, (x, z) => blocked(x, z, colliders, .1) || !ground.grass(x, z));
  }

  /** Roadside rocks, pebbles, and fence pieces from the map, drawn as one shared mesh that holds only what is near the view. */
  async scenery(props: (Spot & { rot?: number; scale?: number })[], load: (asset: string) => Promise<{ scene: THREE.Object3D; scale: number }>): Promise<void> {
    const clearObjects = [...(this.map.actors ?? []), ...this.map.props.filter(p => !p.id?.startsWith("nature-"))];
    // Planted groves (trees, bushes, flowers, reeds) share one swaying mesh; stones and fences share another, still one.
    const grove = props.filter(prop => prop.id?.startsWith("nature-grove-"));
    [this.stones, this.groves] = await Promise.all([
      SceneryField.build(this.scene, props.filter(prop => !grove.includes(prop)), load, { pathField: this.pathField, clearObjects, heightAt: (x, z) => this.heightAt(x, z), seeThrough: true }),
      SceneryField.build(this.scene, grove, load, { name: "groves", sway: GROVE_SWAY, heightAt: (x, z) => this.heightAt(x, z), seeThrough: true }),
    ]);
  }

  /** `flora` is the quality step's share of fine ground cover; slow phones draw less of it. */
  resize(mobile: boolean, flora = 1): void { this.mobile = mobile; this.flora = flora; this.meadow?.setDensity((mobile ? .7 : 1) * flora); }

  /** `figures`: feet of the characters in view (player first); trees and bushes in front of them turn see-through. */
  update(dt: number, player: THREE.Vector3, camera: THREE.OrthographicCamera, figures: readonly THREE.Vector3[], exploring: boolean, companion = player): void {
    updateReveal(figures, player, camera);
    const animate = !this.reduced?.matches;
    if (animate) this.time += dt;
    wind.uTime.value = this.time; wind.uStrength.value = animate ? 1 : 0;
    const angle = .6 + .35 * Math.sin(this.time * .045);
    wind.uDir.value.set(Math.cos(angle), Math.sin(angle));
    wind.uWalkers.value.set(player.x, player.z, companion.x, companion.z);
    this.meadow?.update(camera, this.subjects);
    this.backdrop?.update(player);
    this.stones?.update(camera, this.subjects);
    this.mounds?.update(camera);
    this.groves?.update(camera, this.subjects);
    this.lake?.update(dt, animate);
    this.birds?.update(dt, player, camera, animate && exploring);
    this.butterflies?.update(dt, animate, camera);
  }

  /** Development and capture hook: counts and a way to trigger a flock on demand. */
  get debug() {
    return { grass: this.meadow?.grass.mesh.count ?? 0, grassTotal: this.meadow?.grass.total ?? 0, layers: Object.fromEntries((this.meadow?.layers ?? []).map(layer => [layer.mesh.name, { drawn: layer.mesh.count, total: layer.total }])), stoneVertices: this.stones?.vertices ?? 0, perched: this.birds?.perchedCount ?? 0, flying: this.birds?.flyingCount ?? 0, butterflies: this.butterflies?.count ?? 0, summonFlock: (camera: THREE.OrthographicCamera) => this.birds?.summonFlock(camera) };
  }
}
