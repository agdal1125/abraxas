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

type Spot = Vec2 & { asset: string; id?: string; rot?: number; scale?: number };
export type NatureMap = { props: Spot[]; zones: Record<string, Vec2>; lake?: Vec2[]; actors?: Vec2[]; outer?: Vec2[]; bridges?: Vec2[][]; paths?: PathSpec[] };

// Sway amplitude in world units at the very top of each asset. Roots stay planted because the weight grows with height squared.
const SWAY: [RegExp, number][] = [[/^tree-/, .09], [/^bush$/, .05], [/^flower-cluster-/, .05], [/^grass-/, .06], [/^water-reed$/, .07]];
// The merged grove field sways like a tree up to the tallest crown (tree-layered, 1.8 at scale 1). Low plants in it
// barely move, since the weight grows with height squared.
const GROVE_SWAY = { amp: .09, height: 1.8 };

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
  private groves?: SceneryField;
  private readonly lake?: LakeWater;
  private readonly pathField?: PathField;
  private time = 0;
  private mobile = false;
  private flora = 1;
  private readonly reduced = typeof window !== "undefined" && window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : undefined;

  constructor(private readonly scene: THREE.Scene, private readonly map: NatureMap) {
    const shore = map.lake, center = map.zones.lake;
    if (shore && center) this.lake = new LakeWater(scene, shore, center);
    // Hall doors get worn landings and stray dead ends thin out; only the painted ground and grass placement read this.
    if (map.paths?.length && map.outer?.length) this.pathField = new PathField(map.paths, map.outer, undefined, { props: map.props, spots: map.actors, decks: map.bridges });
  }

  /** Normalised distance to the nearest star-sand path centreline (1 at its edge); Infinity when the map has no paths. */
  pathDistance(x: number, z: number): number { return this.pathField ? this.pathField.normDistance(x, z) : Infinity; }

  /** Called for every placed prop: gives plants their sway and hands lake plants to the water. */
  dress(object: THREE.Object3D, asset: string): void {
    if (asset === "water-flower" || asset === "water-reed") this.lake?.adopt(object, asset);
    const amp = SWAY.find(([pattern]) => pattern.test(asset))?.[1];
    if (!amp) return;
    object.traverse(child => {
      if (!(child instanceof THREE.Mesh)) return;
      child.geometry.computeBoundingBox();
      const height = Math.max(.05, child.geometry.boundingBox!.max.y);
      for (const material of Array.isArray(child.material) ? child.material : [child.material]) {
        const shared = material.userData.wind as { uHeight: { value: number } } | undefined;
        if (shared) shared.uHeight.value = Math.max(shared.uHeight.value, height); else applyWind(material, { amp, height });
        if (child.castShadow) child.customDepthMaterial = windDepthMaterial(material);
      }
    });
  }

  /** Called once the terrain mesh is in the scene: everything that needs to know where the grass is. */
  build(terrain: THREE.Object3D, colliders: Collider[]): void {
    const ground = new GroundSampler(terrain, .1, this.pathField);
    const biomes = new BiomeMap(this.map.zones);
    paintGround(terrain, biomes, this.pathField);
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
      SceneryField.build(this.scene, props.filter(prop => !grove.includes(prop)), load, { pathField: this.pathField, clearObjects }),
      SceneryField.build(this.scene, grove, load, { name: "groves", sway: GROVE_SWAY }),
    ]);
  }

  /** `flora` is the quality step's share of fine ground cover; slow phones draw less of it. */
  resize(mobile: boolean, flora = 1): void { this.mobile = mobile; this.flora = flora; this.meadow?.setDensity((mobile ? .7 : 1) * flora); }

  update(dt: number, player: THREE.Vector3, camera: THREE.OrthographicCamera): void {
    const animate = !this.reduced?.matches;
    if (animate) this.time += dt;
    wind.uTime.value = this.time; wind.uStrength.value = animate ? 1 : 0;
    const angle = .6 + .35 * Math.sin(this.time * .045);
    wind.uDir.value.set(Math.cos(angle), Math.sin(angle)); wind.uPlayer.value.copy(player);
    this.meadow?.update(camera);
    this.backdrop?.update(player);
    this.stones?.update(camera);
    this.groves?.update(camera);
    this.lake?.update(dt, animate);
    this.birds?.update(dt, player, camera, animate);
    this.butterflies?.update(dt, animate, camera);
  }

  /** Development and capture hook: counts and a way to trigger a flock on demand. */
  get debug() {
    return { grass: this.meadow?.grass.mesh.count ?? 0, grassTotal: this.meadow?.grass.total ?? 0, layers: Object.fromEntries((this.meadow?.layers ?? []).map(layer => [layer.mesh.name, { drawn: layer.mesh.count, total: layer.total }])), stoneVertices: this.stones?.vertices ?? 0, perched: this.birds?.perchedCount ?? 0, flying: this.birds?.flyingCount ?? 0, butterflies: this.butterflies?.count ?? 0, summonFlock: (camera: THREE.OrthographicCamera) => this.birds?.summonFlock(camera) };
  }
}
