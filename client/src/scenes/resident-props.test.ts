import { describe, expect, it } from "vitest";
import * as THREE from "three";
import type { GLTF } from "three/addons/loaders/GLTFLoader.js";
import { loadErrandProps } from "./errand-prop";
import { ResidentProps } from "./resident-props";
import { paintedBatch, Sanctuary } from "./sanctuary";
import { awningStrip, crystal, lathe, slab, tiledSpire, tooth, vane } from "./sanctuary-kit";
import { lumiDisplay } from "./lumi-craft";
import map from "../../../content/world/village.json";
import manifest from "../../../content/assets/manifest.json";
import { walkable } from "../core/world/move";
import type { Bounds, Collider } from "../core/world/types";
import { type ResidentView } from "../core/residents";

const view = (patch: Partial<ResidentView<"lumi">> = {}): ResidentView<"lumi"> => ({
  phase: "choose_03", objectiveKey: "", activeTargetIds: ["A"], resumePointId: "A", carriedObjectId: null,
  objects: { notice: "source", material: "source", score: "source" }, placements: {}, choices: ["a", "a", "a", "a", "a", "a"], branched: false, branchPick: undefined, ...patch
});
const model = async (key: string): Promise<GLTF> => { const scene = new THREE.Group(); scene.name = key; return { scene } as GLTF; };

describe("resident props", () => {
  it("shares one inlay material per prop without touching the source or other models", async () => {
    const source = new THREE.MeshStandardMaterial({ vertexColors: true });
    const scene = new THREE.Group().add(new THREE.Mesh(new THREE.BoxGeometry(), source));
    const make = await loadErrandProps(["prop-moka-basket", "prop-moka-display"], async () => ({ scene }) as GLTF);
    const first = make("prop-moka-basket").children[0] as THREE.Mesh;
    const second = make("prop-moka-basket").children[0] as THREE.Mesh;
    expect(second).not.toBe(first);
    expect(first.material).toBe(second.material);
    expect(first.material).not.toBe(source);
    expect((make("prop-moka-display").children[0] as THREE.Mesh).material).toBe(source);
    expect(first.castShadow && first.receiveShadow).toBe(true);
    expect(scene.children[0]!.castShadow).toBe(false);
    expect(() => make("missing")).toThrow("Missing resident model");
  });

  it("keeps the jar rim at the same height when filled without shrinking the source", async () => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
    const scene = new THREE.Group().add(mesh);
    const make = await loadErrandProps(["prop-or-bucket-empty", "prop-or-bucket-sand"], async () => ({ scene }) as GLTF);
    const empty = make("prop-or-bucket-empty"), filled = make("prop-or-bucket-sand");
    expect(empty.children[0]!.scale.y).toBeCloseTo(filled.children[0]!.scale.y * .3175 / .36);
    expect(mesh.scale.y).toBe(1);
  });

  it.each([["a", "prop-lumi-material"], ["b", "prop-lumi-field"]] as const)("carries and restores the chosen decoration bundle (%s)", async (choice, key) => {
    const scene = new THREE.Scene(), player = new THREE.Group(); scene.add(player);
    const props = await ResidentProps.load("lumi", scene, player, map.props, model);
    const snapshot = view({ phase: "material_delivery", choices: ["a", "a", "a", choice, "a", "a"],
      carriedObjectId: "material", objects: { notice: "delivered", material: "player", score: "source" } });
    props.setView(snapshot);
    expect(player.children.map(item => item.name)).toEqual([key]);
    const bundle = player.children[0];
    props.setView({ ...snapshot, carriedObjectId: null, objects: { ...snapshot.objects, material: "lumi-rest" } });
    expect(props.objects.get("lumi-rest")?.children).toContain(bundle);
    props.setView(snapshot);
    expect(player.children).toEqual([bundle]);
    props.setView({ ...snapshot, carriedObjectId: null, objects: { ...snapshot.objects, material: "delivered" } });
    expect(props.objects.get("lumi-stage-workbench")?.children).toContain(bundle);
    expect(player.children).toHaveLength(0);
  });

  it("sets out thread or bare stone before crafting, with the finished work resting on the surface", async () => {
    const props = await ResidentProps.load("lumi", new THREE.Scene(), new THREE.Group(), map.props, model);
    for (const key of ["table-alone", "table-together", "card-new", "card-traditional", "welcome-postcard"]) {
      const display = props.objects.get("lumi-" + key)!;
      const stone = display.getObjectByName("prop-moka-dropoff")!;
      const delivered = key === "welcome-postcard";
      const craft = display.getObjectByName(delivered ? "postcard" : "finished") as THREE.Mesh;
      expect(craft.visible).toBe(delivered);
      expect(display.getObjectByName("thread")?.visible ?? false).toBe(key.startsWith("table-"));
      expect(craft.geometry.getAttribute("position").count / 3).toBeLessThanOrEqual(800);
      craft.geometry.computeBoundingBox();
      expect(Math.abs(craft.position.y + craft.geometry.boundingBox!.min.y - stone.scale.y * .51), key).toBeLessThan(.003);
    }
    const spot = props.objects.get("lumi-welcome-plaza")!;
    expect(spot.position.length()).toBeLessThan(1);
  });

  it("restores Lumi notice from the authoritative player and rest positions", async () => {
    const scene = new THREE.Scene(), player = new THREE.Group(); scene.add(player);
    const props = await ResidentProps.load("lumi", scene, player, map.props.filter(p => p.id.startsWith("lumi-")), model);
    props.setView(view());
    // The horn is handed over with the lumi_03 choice, so it never waits at its source as a target.
    expect(props.objects.get("lumi-horn")?.visible).toBe(false);
    props.setView(view({ phase: "notice_first", activeTargetIds: ["lumi-neighbor-1", "lumi-rest"], carriedObjectId: "notice", objects: { notice: "player", material: "source", score: "source" } }));
    expect(props.objects.get("lumi-horn")?.visible).toBe(false);
    const horn = player.children.find(o => o.name === "prop-lumi-horn" && o.visible)!;
    expect(horn.position.toArray()).toEqual([.024, .188, .291]);
    expect(horn.rotation.x).toBeLessThan(0);
    expect(horn.rotation.y).toBeGreaterThan(0);
    expect(horn.scale.x).toBeCloseTo(1.03);
    props.setView(view({ phase: "notice_first", activeTargetIds: ["lumi-rest"], objects: { notice: "lumi-rest", material: "source", score: "source" } }));
    expect(player.children.some(o => o.name === "prop-lumi-horn" && o.visible)).toBe(false);
    expect(props.objects.get("lumi-rest")?.children).toContain(horn);
    expect(horn.visible).toBe(true);
    expect(horn.scale.x).toBeCloseTo(.8);
    expect(horn.quaternion.angleTo(new THREE.Quaternion())).toBe(0);
    props.setView(view({ phase: "completed", activeTargetIds: [], objects: { notice: "delivered", material: "delivered", score: "delivered" } }));
    const plinth = props.objects.get("lumi-notice-return")!;
    expect(horn.parent).toBe(plinth);
    const scale = horn.getWorldScale(new THREE.Vector3());
    expect(scale.x).toBeCloseTo(.8);
    expect(scale.y).toBeCloseTo(scale.x);
    expect(horn.getWorldPosition(new THREE.Vector3()).y).toBeCloseTo(.51 * plinth.scale.y);
    expect(plinth.scale.y).toBeLessThan(.55);
    props.setView(null);
    expect(player.children.some(o => o.visible)).toBe(false);
  });
});

it("restores Echo books and preserves completed placements without recreating models", async () => {
  const scene = new THREE.Scene(), player = new THREE.Group(); scene.add(player);
  let loads = 0;
  const props = await ResidentProps.load("echo", scene, player, map.props.filter(p => p.id.startsWith("echo-")), async key => { loads++; return model(key); });
  const snapshot = { phase: "record_delivery", objectiveKey: "", activeTargetIds: ["echo-rest", "echo-reading-desk"], resumePointId: "echo-reading-desk", carriedObjectId: "record", objects: { book: "delivered", record: "player", notebook: "source", legend: "source" }, placements: { "plant-1": "plant-1" }, choices: ["a", "a", "b", "a", "a", "b"] } as const;
  props.setView(snapshot as unknown as ResidentView<"echo">);
  const book = player.children.find(o => o.name === "prop-echo-book" && o.visible)!;
  expect(book.rotation.x).toBeCloseTo(.69);
  expect(book.rotation.y).toBeCloseTo(-.32);
  expect(book.position.toArray()).toEqual([0, .255, .236]);
  expect(props.objects.get("echo-bookshelf")?.getObjectByName("piece:plant-1")?.visible).toBe(true);
  const newLayout = props.objects.get("echo-bookshelf")!.getObjectByName("piece:plant-2")!.position.clone();
  const count = loads;
  props.setView({ ...snapshot, phase: "completed", carriedObjectId: null, activeTargetIds: [], choices: ["a", "a", "b", "b", "a", "b"], objects: { book: "delivered", record: "delivered", notebook: "delivered", legend: "delivered" } } as unknown as ResidentView<"echo">);
  expect(props.objects.get("echo-bookshelf")?.visible).toBe(true);
  expect(props.objects.get("echo-bookshelf")!.getObjectByName("piece:plant-2")!.position.equals(newLayout)).toBe(false);
  expect(book.rotation.toArray().slice(0, 3)).toEqual([0, 0, 0]);
  expect(book.parent).toBe(props.objects.get("echo-reading-desk"));
  expect(props.objects.get("echo-open-display")?.children.some(o => o.name === "prop-echo-book" && o.visible)).toBe(true);
  expect(loads).toBe(count);
});

it("restores Or's empty and filled bucket and delivered bell", async () => {
  const scene = new THREE.Scene(), player = new THREE.Group(); scene.add(player);
  const loaded: string[] = [];
  const props = await ResidentProps.load("or", scene, player, map.props, async key => { loaded.push(key); return model(key); });
  const v = { phase: "find_sand", objectiveKey: "", activeTargetIds: ["or-map", "or-rest"], resumePointId: "or-map", carriedObjectId: "bucket", objects: { bucket: "player", bell: "source" }, placements: {}, choices: ["a", "a", "a", "a", "a", "b"] } as unknown as ResidentView<"or">;
  props.setView(v);
  expect(player.children.some(o => o.name === "prop-or-bucket-empty" && o.visible)).toBe(true);
  expect(props.objects.get("or-clock-board")?.visible).toBe(false);
  props.setView({ ...v, phase: "sand_delivery", activeTargetIds: ["or-rest"], carriedObjectId: null, objects: { bucket: "or-rest", bell: "source" } });
  expect(props.objects.get("or-clock-board")?.visible).toBe(true);
  expect(player.children.some(o => o.name === "prop-or-bucket-empty")).toBe(false);
  expect(props.objects.get("or-rest")?.children.some(o => o.name === "prop-or-bucket-sand" && o.visible)).toBe(true);
  for (const id of ["or-review-alone", "or-review-together"]) expect(props.objects.get(id)?.getObjectByName("lantern-hook")).toBeDefined();
  const link = props.objects.get("or-lantern-link")!.getObjectByName("lantern-link")!;
  props.setView({ ...v, phase: "lantern_link", activeTargetIds: ["or-lantern-link"], carriedObjectId: null });
  expect(link.visible).toBe(false);
  props.setView({ ...v, phase: "choose_05", activeTargetIds: ["D"], carriedObjectId: null });
  expect(link.visible).toBe(true);
  props.setView({ ...v, phase: "bell_delivery", activeTargetIds: [], carriedObjectId: "bell", objects: { bucket: "delivered", bell: "player" } });
  expect(player.getObjectByName("prop-or-bell")?.position.toArray()).toEqual([0, .232, .242]);
  props.setView({ ...v, phase: "completed", activeTargetIds: [], carriedObjectId: null, objects: { bucket: "delivered", bell: "delivered" }, placements: { "axle-circle": "gear-circle" } });
  expect(props.objects.get("or-plaza-stand")?.children.some(o => o.name === "prop-or-bell" && o.visible)).toBe(true);
  expect(props.objects.get("or-clock-board")?.getObjectByName("piece:axle-circle")?.visible).toBe(true);
  expect(link.visible).toBe(true);
  expect(loaded.some(key => key.startsWith("prop-lumi-") || key.startsWith("prop-echo-"))).toBe(false);
});

it("covers every non-actor quest target and has distinct NPC positions", async () => {
  const actorIds = new Set(["A", "C", "D", "s1j2", "t1p2", "s2j2", "lumi-neighbor-1", "lumi-neighbor-2", "echo-borrower", "or-fisher", "or-merchant"]);
  const ids = new Set(map.props.map(p => p.id));
  for (const npc of ["lumi", "echo", "or"] as const) {
    const quest = await import(`../../../content/quests/${npc}-errand.json`);
    const targets = [...Object.values(quest.default.phases).flat(), ...Object.values(quest.default.resumePoints).flat(), `${npc}-rest`];
    for (const target of targets) if (!actorIds.has(target as string)) expect(ids.has(target as string), String(target)).toBe(true);
  }
  const zones = map.zones as Record<string, { x: number; z: number }>;
  for (const id of ["lumi-stagekeeper", "lumi-neighbor-1", "lumi-neighbor-2", "echo-organizer", "echo-borrower", "or-assistant", "or-fisher", "or-merchant", "or-review-fisher", "or-review-merchant", "or-report"]) expect(zones[id], id).toBeDefined();
  const history = map.props.find(p => p.id === "echo-history-shelf")!, attic = map.props.find(p => p.id === "echo-attic-door")!;
  expect(Math.hypot(history.x - attic.x, history.z - attic.z)).toBeGreaterThan(1);
});

it("keeps a completed Lumi board when another resident updates", async () => {
  const scene = new THREE.Scene(), player = new THREE.Group(); scene.add(player);
  const lumi = await ResidentProps.load("lumi", scene, player, map.props, model);
  const or = await ResidentProps.load("or", scene, player, map.props, model);
  lumi.setView(view({ phase: "completed", activeTargetIds: [], objects: { notice: "delivered", material: "delivered", score: "delivered" }, placements: { "circle-1": "circle-1", "circle-2": "circle-2" } }));
  or.setView({ phase: "find_sand", objectiveKey: "", activeTargetIds: ["or-map"], resumePointId: "or-map", carriedObjectId: "bucket", objects: { bucket: "player", bell: "source" }, placements: {}, choices: ["a", "a", "a", "a", "a", "b"], branched: true, branchPick: "a" });
  expect(lumi.objects.get("lumi-decoration-board")?.visible).toBe(true);
  expect(lumi.objects.get("lumi-decoration-board")?.getObjectByName("piece:circle-2")?.visible).toBe(true);
  lumi.setView(null);
  expect(lumi.objects.get("lumi-decoration-board")?.parent?.visible).toBe(false);
  expect(player.children.some(o => o.name === "prop-or-bucket-empty" && o.visible)).toBe(true);
});

it("places each resident prop outside the other physical colliders", () => {
  const assets = manifest.assets as unknown as Record<string, { scale: number; collision: Collider[] }>;
  const entries: { id: string; asset: string; x: number; z: number; scale?: number; rot?: number }[] = [...map.props, ...map.actors];
  const shapes = entries.flatMap(p => {
    const asset = assets[p.id === "moka-basket-source" ? "prop-moka-dropoff" : p.asset]!;
    const scale = asset.scale * (p.scale ?? 1), rot = p.rot ?? 0, c = Math.cos(rot), s = Math.sin(rot);
    return asset.collision.map(shape => {
      const x = p.x + (c * shape.x + s * shape.z) * scale, z = p.z + (-s * shape.x + c * shape.z) * scale;
      const collider: Collider = shape.type === "circle" ? { type: "circle", x, z, radius: shape.radius * scale } : { type: "box", x, z, halfX: shape.halfX * scale, halfZ: shape.halfZ * scale, rot };
      return { owner: p.id, collider };
    });
  });
  for (const prop of map.props.filter(p => /^(lumi|echo|or)-/.test(p.id))) {
    const valid = walkable(shapes.filter(s => s.owner !== prop.id).map(s => s.collider), map.bounds as Bounds, .01);
    expect(valid(prop, prop), prop.id).toBe(true);
  }
}, 30000);

const triangles = (geometry: THREE.BufferGeometry) => (geometry.index ?? geometry.getAttribute("position")).count / 3;

it.each([
  ["lathe", lathe([[0, .1], [.05, .1], [.08, .02], [.04, -.1], [0, -.1]])], ["slab", slab(.4, .1, .2)], ["crystal", crystal(.1, 2)],
  ["spire", tiledSpire(.1, .5, .6)], ["awning", awningStrip(.15, 1)], ["far awning", awningStrip(.15, -1)], ["vane", vane()], ["tooth", tooth(.07, .05, .08, .07)],
])("turns every face of a %s the way its normals point, so none renders black or vanishes", (_, shape) => {
  const geometry = shape.index ? shape.toNonIndexed() : shape;
  const position = geometry.getAttribute("position"), normal = geometry.getAttribute("normal");
  const [a, b, c, n] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i < position.count; i += 3) {
    a.fromBufferAttribute(position, i); b.fromBufferAttribute(position, i + 1).sub(a); c.fromBufferAttribute(position, i + 2).sub(a);
    b.cross(c);
    for (let k = 0; k < 3; k++) {
      n.fromBufferAttribute(normal, i + k);
      expect(n.length()).toBeCloseTo(1);
      expect(b.dot(n)).toBeGreaterThan(-1e-9);
    }
  }
});

it("keeps a rounded shape smooth and a cut one faceted after baking and turning", () => {
  const art = paintedBatch(), yaw = .7;
  art.add(new THREE.SphereGeometry(1, 12, 8), "#ffffff", 3, 0, 0, yaw);
  const round = art.count();
  art.add(new THREE.BoxGeometry(1, 1, 1), "#ffffff", 0, 0, 0, yaw);
  const { geometry } = art.mesh(), position = geometry.getAttribute("position"), normal = geometry.getAttribute("normal");
  const p = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i < round; i++) {
    p.fromBufferAttribute(position, i).sub(new THREE.Vector3(3, 0, 0)).normalize();
    expect(n.fromBufferAttribute(normal, i).dot(p)).toBeCloseTo(1);
  }
  for (let i = round; i < art.count(); i += 3) {
    n.fromBufferAttribute(normal, i);
    for (const k of [1, 2]) expect(n.distanceTo(p.fromBufferAttribute(normal, i + k))).toBeCloseTo(0);
  }
});

it("draws the sanctuary within its budget, keeps its footprint and lights the ground below each halo", () => {
  const scene = new THREE.Scene(), height = (x: number, z: number) => x * .01 + z * .02;
  const { colliders, halos } = new Sanctuary(scene, height, map.props);
  let total = 0;
  for (const mesh of scene.children as THREE.Mesh[]) {
    if (mesh instanceof THREE.BatchedMesh) {
      for (let i = 0; i < mesh.instanceCount; i++) total += mesh.getGeometryRangeAt(mesh.getGeometryIdAt(i))!.count / 3;
    } else total += triangles(mesh.geometry);
  }
  expect(scene.children.length).toBeLessThanOrEqual(6);
  expect(total).toBeLessThanOrEqual(20_000);
  expect(colliders).toEqual([
    { type: "circle", x: 1.14, z: 4.04, radius: .49 * .56 * .5 }, { type: "circle", x: .97, z: 3.46, radius: .35 * .56 * .5 },
    { type: "circle", x: .49, z: 2.61, radius: .72 * .56 * .5 }, { type: "box", x: 3.12, z: 1.18, halfX: .49, halfZ: .23, rot: 0 },
  ]);
  expect(halos).toHaveLength(12);
  for (const { x, y, z, ground } of halos) {
    expect(ground).toBeCloseTo(height(x, z));
    expect(y).toBeGreaterThan(ground!);
  }
});

it("turns the pinwheels, suns and cogs in place by elapsed time alone", () => {
  const poses = (count: number, steps: number[]) => {
    const scene = new THREE.Scene(), plaza = new Sanctuary(scene, () => 0, map.props);
    const turners = scene.children.find(child => child instanceof THREE.BatchedMesh)!;
    plaza.setFragments(count);
    for (const dt of steps) plaza.update(dt);
    return Array.from({ length: turners.instanceCount }, (_, i) => turners.getMatrixAt(i, new THREE.Matrix4()));
  };
  const still = poses(0, []), turned = poses(0, [.5, .5]), later = poses(12, [1]);
  expect(still).toHaveLength(8);
  still.forEach((pose, i) => {
    const at = new THREE.Vector3().setFromMatrixPosition(pose);
    expect(at.distanceTo(new THREE.Vector3().setFromMatrixPosition(turned[i]!))).toBeCloseTo(0);
    expect(turned[i]!.equals(pose)).toBe(false);
    turned[i]!.elements.forEach((value, k) => expect(value).toBeCloseTo(later[i]!.elements[k]!));
  });
});

it.each(["lumi-card-new", "lumi-card-traditional"])("frames the %s altar in lit gold within the craft budget", id => {
  const meshes: THREE.Mesh[] = [];
  lumiDisplay(id, () => new THREE.Group())!.traverse(object => { if (object instanceof THREE.Mesh) meshes.push(object); });
  expect(meshes).toHaveLength(2);
  for (const mesh of meshes) {
    expect(mesh.material).toBeInstanceOf(THREE.MeshLambertMaterial);
    expect(triangles(mesh.geometry)).toBeLessThanOrEqual(800);
  }
});
