import { describe, expect, it } from "vitest";
import map from "../../../../content/world/village.json";
import lumi from "../../../../content/quests/lumi-errand.json";
import echo from "../../../../content/quests/echo-errand.json";
import or from "../../../../content/quests/or-errand.json";

describe("resident world placements", () => {
  it("provides every quest target, resume point and temporary actor zone", () => {
    const ids = new Set([...map.actors, ...map.props].map(p => p.id));
    const zones = map.zones as Record<string, { x: number; z: number }>;
    for (const id of ["lumi-neighbor-1", "lumi-neighbor-2", "echo-borrower", "or-fisher", "or-merchant"]) ids.add(id);
    for (const quest of [lumi, echo, or]) for (const id of [...Object.values(quest.phases).flat(), ...Object.values(quest.resumePoints).flat(), `${quest === lumi ? "lumi" : quest === echo ? "echo" : "or"}-rest`]) expect(ids.has(id), id).toBe(true);
    for (const id of ["lumi-stagekeeper", "lumi-neighbor-1", "lumi-neighbor-2", "echo-organizer", "echo-borrower", "or-assistant", "or-fisher", "or-merchant", "or-review-fisher", "or-review-merchant", "or-report"]) expect(zones[id], id).toBeDefined();
  });
});

import * as THREE from "three";
import type { GLTF } from "three/addons/loaders/GLTFLoader.js";
import { vi } from "vitest";
import { Village } from "../../scenes/village";
import { ResidentProps } from "../../scenes/resident-props";
import type { PlaySnapshot } from "../play";
import manifest from "../../../../content/assets/manifest.json";
import moka from "../../../../content/quests/moka-errand.json";
import { findPath, findPathVia } from "./autowalk";
import type { Bounds, Collider } from "./types";
import { initialResident, residentView, type ResidentView } from "../residents";

function world() {
  const village = Object.create(Village.prototype) as Village;
  const actors = new Map(map.actors.map(p => {
    const object = new THREE.Group(); object.position.set(p.x, 0, p.z);
    return [p.id, { object, marker: new THREE.Sprite() }] as const;
  }));
  Object.assign(village, { actors, props: new Map(), propObjects: new Map(), scene: new THREE.Scene(), player: new THREE.Group(), cameraTarget: new THREE.Vector3(), colliders: [], colliderOwners: [], available: new Set(), residentProps: {}, residentLoading: {}, mokaView: null, lumiView: null, echoView: null, orView: null, whenReady: Promise.resolve(), label: () => new THREE.Sprite(), character: async () => ({}), load: async () => ({}), onPathBlocked: vi.fn() });
  return village;
}
function snapshot() {
  return { lumi: initialResident("lumi"), echo: initialResident("echo"), or: initialResident("or"), answers: [], completedEpisodes: [], segment: "hub" } as unknown as PlaySnapshot;
}
function fakeProps(): ResidentProps {
  const objects = new Map(map.props.map(prop => [prop.id, new THREE.Group()]));
  return { objects, setView: (view: { activeTargetIds: string[] } | null) => { for (const [id, object] of objects) object.visible = !!view?.activeTargetIds.includes(id); } } as unknown as ResidentProps;
}

describe("resident village integration", () => {
  it.each(["lumi", "echo", "or"] as const)("keeps %s colliders synchronized with visible props", async npc => {
    const village = world(), state = snapshot();
    const internals = village as unknown as { scene: THREE.Scene; player: THREE.Group; residentProps: Record<string, ResidentProps>; colliders: Collider[]; colliderOwners: string[]; actors: Map<string, { object: THREE.Group; marker: THREE.Sprite }> };
    const props = await ResidentProps.load(npc, internals.scene, internals.player, map.props.filter(p => p.id.startsWith(`${npc}-`)), async () => ({ scene: new THREE.Group() }) as GLTF);
    internals.residentProps[npc] = props;
    const actorId = npc === "lumi" ? "lumi-neighbor-1" : npc === "echo" ? "echo-borrower" : "or-fisher";
    internals.actors.set(actorId, { object: new THREE.Group(), marker: new THREE.Sprite() });
    const id = npc === "lumi" ? "lumi-table-alone" : npc === "echo" ? "echo-history-shelf" : "or-fire-strong";
    const decoration = npc === "lumi" ? "lumi-stage-workbench" : npc === "echo" ? "echo-reading-desk" : "or-grinding-bench";
    const view = npc === "lumi" ? { ...residentView(state, "lumi"), phase: "table", activeTargetIds: [id], choices: ["a", "a", "a", "a", "a", "a"] } : npc === "echo" ? { ...residentView(state, "echo"), phase: "search", activeTargetIds: [id], choices: ["a", "a", "a", "a", "a", "a"] } : { ...residentView(state, "or"), phase: "fire", activeTargetIds: [id], choices: ["a", "a", "a", "a", "a", "a"] };
    const set = (value: typeof view | null) => npc === "lumi" ? village.setLumiView(value as ResidentView<"lumi"> | null) : npc === "echo" ? village.setEchoView(value as ResidentView<"echo"> | null) : village.setOrView(value as ResidentView<"or"> | null);
    set(view);
    expect(props.objects.get(id)?.visible).toBe(true);
    expect(internals.colliderOwners.filter(owner => owner === id)).toHaveLength(1);
    expect(internals.colliderOwners).toContain(actorId);
    set(view);
    expect(internals.colliderOwners.filter(owner => owner === id)).toHaveLength(1);
    set({ ...view, phase: "choose_02", activeTargetIds: [npc === "lumi" ? "A" : npc === "echo" ? "C" : "D"] } as typeof view);
    expect(props.objects.get(id)?.visible).toBe(false);
    expect(internals.colliderOwners).not.toContain(id);
    expect(internals.colliderOwners.filter(owner => owner === actorId)).toHaveLength(1);
    const completed = npc === "lumi" ? { ...view, phase: "completed", activeTargetIds: [], objects: { notice: "delivered", material: "delivered", score: "delivered" } } : npc === "echo" ? { ...view, phase: "completed", activeTargetIds: [], objects: { book: "delivered", record: "delivered", notebook: "delivered", legend: "delivered" } } : { ...view, phase: "completed", activeTargetIds: [], objects: { bucket: "delivered", bell: "delivered" } };
    set(completed as typeof view);
    expect(props.objects.get(id)?.visible).toBe(false);
    expect(internals.colliderOwners).not.toContain(id);
    expect(props.objects.get(decoration)?.visible).toBe(true);
    expect(internals.colliderOwners.filter(owner => owner === decoration)).toHaveLength(1);
    set(null);
    expect(props.objects.get(decoration)?.parent?.visible).toBe(false);
    expect(internals.colliderOwners.filter(owner => owner?.startsWith(`${npc}-`))).toHaveLength(0);
  });
  it("keeps the latest view after an asynchronous load and restores actors on restart", async () => {
    const village = world(), views: unknown[] = [], objects = new Map<string, THREE.Object3D>();
    let finish!: (value: ResidentProps) => void;
    const pending = new Promise<ResidentProps>(resolve => { finish = resolve; });
    const load = vi.spyOn(ResidentProps, "load").mockReturnValueOnce(pending);
    const state = snapshot(); state.lumi.phase = "notice_first"; state.answers.push({ id: "lumi_03", pick: "a" });
    village.setLumiView(residentView(state, "lumi"));
    const loading = (village as unknown as { residentLoading: { lumi: Promise<void> } }).residentLoading.lumi;
    const actors = (village as unknown as { actors: Map<string, { object: THREE.Group }> }).actors;
    expect(actors.get("s1j2")!.object.position.x).toBe((map.zones as Record<string, { x: number }>)["lumi-stagekeeper"]!.x);
    village.setLumiView(null);
    finish({ objects, setView: (view: unknown) => views.push(view) } as unknown as ResidentProps);
    await loading;
    expect(views.at(-1)).toBeNull();
    const original = map.actors.find(a => a.id === "s1j2")!;
    expect([actors.get("s1j2")!.object.position.x, actors.get("s1j2")!.object.position.z]).toEqual([original.x, original.z]);
    const { colliders, colliderOwners } = village as unknown as { colliders: Collider[]; colliderOwners: string[] };
    expect(colliders[colliderOwners.indexOf("s1j2")]).toMatchObject({ x: original.x, z: original.z });
    expect(actors.get("lumi-neighbor-1")!.object.visible).toBe(false);
    load.mockRestore();
  });
  it("moves the same Or helpers for a group review and restores Or when another episode starts", async () => {
    const village = world();
    const load = vi.spyOn(ResidentProps, "load").mockImplementation(async () => fakeProps());
    const state = snapshot(); state.or.phase = "review"; state.answers.push({ id: "or_04", pick: "a" }, { id: "or_06", pick: "b" });
    village.setOrView(residentView(state, "or")); await (village as unknown as { residentLoading: { or: Promise<void> } }).residentLoading.or;
    const actors = (village as unknown as { actors: Map<string, { object: THREE.Group }> }).actors;
    const fisher = actors.get("or-fisher")!, merchant = actors.get("or-merchant")!;
    expect(fisher.object.position.x).toBe((map.zones as Record<string, { x: number }>)["or-review-fisher"]!.x);
    expect(merchant.object.position.x).toBe((map.zones as Record<string, { x: number }>)["or-review-merchant"]!.x);
    state.or.phase = "completed"; village.setOrView(residentView(state, "or"));
    expect(actors.get("D")!.object.position.x).toBe((map.zones as Record<string, { x: number }>)["or-report"]!.x);
    state.lumi.phase = "choose_01"; village.setLumiView(residentView(state, "lumi"));
    expect(actors.get("D")!.object.position.x).toBe(map.actors.find(a => a.id === "D")!.x);
    expect(actors.get("or-fisher")).toBe(fisher);
    expect(fisher.object.visible).toBe(false);
    expect((village as unknown as { colliderOwners: string[] }).colliderOwners).not.toContain("or-fisher");
    load.mockRestore();
  });
  it("requires availability for an active prop and sends its id instead of examine", () => {
    const village = world(), state = snapshot(); state.lumi.phase = "table"; state.answers.push({ id: "lumi_01", pick: "a" });
    Object.assign(village, { enabled: true, ready: true, portrait: false, tapMarker: new THREE.Group(), visible: () => true, onInteract: vi.fn() });
    (village as unknown as { residentProps: Record<string, unknown> }).residentProps.lumi = fakeProps();
    village.setLumiView(residentView(state, "lumi"));
    const prop = map.props.find(p => p.id === "lumi-table-alone")!;
    (village as unknown as { player: THREE.Group }).player.position.set(prop.x + .5, 0, prop.z);
    village.interactTarget(prop.id);
    expect(village.onInteract).not.toHaveBeenCalled();
    village.setAvailable([prop.id]); village.interactTarget(prop.id);
    expect(village.onInteract).toHaveBeenCalledWith(prop.id);
  });
  it("rejects an active prop hidden by its parent", () => {
    const village = world(), state = snapshot(); state.lumi.phase = "table"; state.answers.push({ id: "lumi_01", pick: "a" });
    const group = new THREE.Group(), object = new THREE.Group(); group.visible = false; group.add(object);
    (village as unknown as { residentProps: Record<string, unknown> }).residentProps.lumi = { objects: new Map([["lumi-table-alone", object]]), setView: () => {} };
    village.setLumiView({ ...residentView(state, "lumi"), phase: "choose_01", activeTargetIds: ["A"] });
    expect((village as unknown as { colliderOwners: string[] }).colliderOwners).not.toContain("lumi-table-alone");
    expect(() => village.setLumiView(residentView(state, "lumi"))).toThrow("Active resident prop is not visible: lumi-table-alone");
  });
  it("does not resume to an obsolete view while assets are loading", async () => {
    const village = world(), state = snapshot(); state.lumi.phase = "choose_01";
    let finish!: (value: ResidentProps) => void;
    const pending = new Promise<ResidentProps>(resolve => { finish = resolve; });
    const load = vi.spyOn(ResidentProps, "load").mockReturnValueOnce(pending);
    village.setLumiView(residentView(state, "lumi"));
    const resume = village.resumeLumi(); await Promise.resolve();
    village.setLumiView(null);
    finish({ objects: new Map(), setView: () => {} } as unknown as ResidentProps);
    await resume;
    expect((village as unknown as { player: THREE.Group }).player.position.toArray()).toEqual([0, 0, 0]);
    load.mockRestore();
  });
  it("surfaces a load failure and retries on resume", async () => {
    const village = world(), state = snapshot(); state.lumi.phase = "choose_01";
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const load = vi.spyOn(ResidentProps, "load").mockRejectedValueOnce(new Error("asset failed")).mockResolvedValueOnce({ objects: new Map(), setView: () => {} } as unknown as ResidentProps);
    village.setLumiView(residentView(state, "lumi"));
    await expect((village as unknown as { residentLoading: { lumi: Promise<void> } }).residentLoading.lumi).rejects.toThrow("asset failed");
    expect(village.onPathBlocked).toHaveBeenCalled();
    await village.resumeLumi();
    expect(load).toHaveBeenCalledTimes(2);
    error.mockRestore(); load.mockRestore();
  });
});

type Placement = { id: string; asset: string; x: number; z: number; scale?: number; rot?: number };
const worldZones = map.zones as Record<string, { x: number; z: number }>;
function placementColliders(placements: Placement[]): Collider[] {
  const assets = manifest.assets as unknown as Record<string, { scale: number; collision: Collider[] }>;
  return placements.flatMap(p => {
    const asset = assets[p.id === "moka-basket-source" ? "prop-moka-dropoff" : p.asset]!;
    const scale = asset.scale * (p.scale ?? 1), rot = p.rot ?? 0, c = Math.cos(rot), s = Math.sin(rot);
    return asset.collision.map(shape => {
      const x = p.x + (c * shape.x + s * shape.z) * scale, z = p.z + (-s * shape.x + c * shape.z) * scale;
      return shape.type === "circle" ? { type: "circle" as const, x, z, radius: shape.radius * scale } : { type: "box" as const, x, z, halfX: shape.halfX * scale, halfZ: shape.halfZ * scale, rot };
    });
  });
}
const segmentDistance = (p: { x: number; z: number }, a: { x: number; z: number }, b: { x: number; z: number }) => {
  const dx = b.x - a.x, dz = b.z - a.z, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(p.x - a.x - t * dx, p.z - a.z - t * dz);
};
const colliderGap = (p: { x: number; z: number }, c: Collider) => {
  if (c.type === "circle") return Math.hypot(p.x - c.x, p.z - c.z) - c.radius;
  const cos = Math.cos(c.rot), sin = Math.sin(c.rot), lx = cos * (p.x - c.x) - sin * (p.z - c.z), lz = sin * (p.x - c.x) + cos * (p.z - c.z);
  return Math.hypot(Math.max(Math.abs(lx) - c.halfX, 0), Math.max(Math.abs(lz) - c.halfZ, 0));
};

it("keeps Tors's sand on the lake shore, clear of paths, colliders and standing spots, and reachable from both search branches", () => {
  const props = new Map(map.props.map(p => [p.id, p]));
  const sand = props.get("or-sand")!, bench = props.get("or-grinding-bench")!, chart = props.get("or-map")!, fisher = worldZones["or-fisher"]!;
  // The or_02 prompt says the sand lies at the waterside, so it must stay by the lake.
  const lake = (map.bounds as Bounds).holes[0]!;
  expect(Math.min(...lake.map((a, i) => segmentDistance(sand, a, lake[(i + 1) % lake.length]!)))).toBeLessThan(1);
  for (const path of map.paths) for (let i = 1; i < path.points.length; i++) expect(segmentDistance(sand, path.points[i - 1]!, path.points[i]!) - path.width / 2).toBeGreaterThan(.5);
  for (const [id, zone] of Object.entries(worldZones)) expect(Math.hypot(zone.x - sand.x, zone.z - sand.z), id).toBeGreaterThan(1);
  const episode: Placement[] = [...map.props, ...map.actors.map(p => p.id === "s2j2" ? { ...p, ...worldZones["or-assistant"]! } : p), { id: "or-fisher", asset: "resident-fisher", ...fisher }, { id: "or-merchant", asset: "resident-merchant", ...worldZones["or-merchant"]! }];
  const colliders = placementColliders(episode);
  for (const c of placementColliders(episode.filter(p => p.id !== "or-sand"))) expect(colliderGap(sand, c)).toBeGreaterThan(.3);
  const bounds = map.bounds as Bounds;
  for (const [name, start] of [["map", chart], ["fisher", fisher]] as const) {
    const approach = findPath(map.spawn, start, colliders, bounds);
    expect(approach, name).not.toBeNull();
    const toSand = findPath(approach!.at(-1) ?? start, sand, colliders, bounds);
    expect(toSand, name).not.toBeNull();
    expect(findPath(toSand!.at(-1) ?? sand, bench, colliders, bounds), name).not.toBeNull();
  }
}, 120000);

it("preserves both Moka delivery routes and rest access after other residents complete", () => {
  const guide = worldZones["moka-guide"]!;
  const colliders = placementColliders([...map.props, ...map.actors.map(p => p.id === "v1j2" ? { ...p, ...guide } : p)]);
  const props = new Map(map.props.map(p => [p.id, p]));
  const source = props.get("moka-basket-source")!, dropoff = props.get("moka-workshop-dropoff")!, rest = props.get("moka-rest")!;
  const bounds = map.bounds as Bounds;
  const pickup = findPath(map.spawn, source, colliders, bounds);
  expect(pickup).not.toBeNull();
  for (const route of Object.values(moka.routes)) {
    const path = findPathVia(pickup!.at(-1) ?? map.spawn, route.waypoints.map(id => (map.zones as Record<string, { x: number; z: number }>)[id]!), dropoff, colliders, bounds);
    expect(path, route.name).not.toBeNull();
    expect(findPath(path!.at(-1) ?? dropoff, rest, colliders, bounds), route.name).not.toBeNull();
  }
}, 120000);
