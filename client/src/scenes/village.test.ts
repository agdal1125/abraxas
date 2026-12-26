import { LightRig } from "./light-rig";
import { expect, it, onTestFinished, vi } from "vitest";
import * as THREE from "three";
import { LAKE_CENTRE, Village } from "./village";
import { measureQuiet, sfx } from "../ui/sfx";
import { POMU_HEARTH, Sanctuary } from "./sanctuary";
import { lumiDisplay } from "./lumi-craft";
import { Demi, flankSpot } from "./demi";
import { walkable } from "../core/world/move";
import { findPath } from "../core/world/autowalk";
import map from "../../../content/world/village.json";

it("rechecks the marked object for keyboard input when two flowers are within reach", () => {
  const props = new Map(map.props.filter(p => p.id === "prop-181" || p.id === "plaza-light-flower").map(p => [p.id, p]));
  const opened: string[] = [];
  const village = Object.assign(Object.create(Village.prototype), {
    props, actors: new Map(), available: new Set(), colliders: [], colliderOwners: [], player: new THREE.Group(),
    ready: true, enabled: true, nearby: "plaza-light-flower", interactTarget: (id: string) => opened.push(id),
  });
  for (const prop of props.values()) village.addColliders(prop, prop.id);
  village.player.position.set(1.25, 0, -.19);
  expect(village.findNearby()).toBe("prop-181");
  expect(village.findNearby(village.nearby)).toBe("plaza-light-flower");
  village.interactNearby();
  props.delete("plaza-light-flower");
  village.interactNearby();
  expect(opened).toEqual(["plaza-light-flower", "prop-181"]);
});

it("keeps Demi by the player until the first movement hint is dismissed", () => {
  let reading = true;
  vi.stubGlobal("document", { querySelector: (selector: string) => reading && selector === ".move-hint" ? {} : null });
  onTestFinished(() => { vi.unstubAllGlobals(); });
  const player = new THREE.Group(), demi = new Demi(player.position);
  const village = Object.assign(Object.create(Village.prototype), {
    player, demi, demiMode: "follow", ready: true, enabled: true, colliders: [], demiPlay: { kind: "follow", still: 0 },
  });
  for (let i = 0; i < 12; i++) village.updateDemiPlay(1, false);
  expect(village.demiPlay).toEqual({ kind: "follow", still: 2 });
  expect(village.demiRoute).toBeUndefined();
  reading = false;
  for (let i = 0; i < 3; i++) village.updateDemiPlay(1, false);
  expect(village.demiPlay.kind).toBe("wander");
});

it.each([0.6, 4])("keeps Demi clear of the plaza flower and workbench when the player moves after %s seconds", delay => {
  const dog = { x: -1.37042, z: -.88496 }, demi = new Demi(dog), player = new THREE.Group();
  const village = Object.assign(Object.create(Village.prototype), {
    player, demi, ready: true, enabled: true, demiMode: "follow", colliders: [], colliderOwners: [],
  });
  for (const prop of map.props.filter(p => p.id === "plaza-light-flower" || p.id === "lumi-stage-workbench")) {
    village.addColliders(prop, prop.id);
  }
  player.position.set(1.55, 0, -.776);
  demi.setMode("follow", player.position);
  village.enterDemiPlay({ kind: "come", thenPet: false });
  const clear = walkable(village.colliders, map.bounds, .12);
  for (let frame = 1; frame <= (delay + 2.5) * 20; frame++) {
    const moving = frame > delay * 20 && player.position.z > -2;
    if (moving) player.position.z = Math.max(-2, player.position.z - .07);
    const before = demi.object.position.clone();
    demi.update(player.position, .05, clear);
    village.updateDemiPlay(.05, moving);
    expect(before.distanceTo(demi.object.position)).toBeLessThan(.071);
    expect(clear(demi.object.position, demi.object.position)).toBe(true);
  }
  expect(village.demiPlay.kind).toBe("follow");
  expect(demi.object.position.distanceTo(player.position)).toBeLessThan(.85);
});

it("lets players examine lake plants from dry land without blocking the lake objective", () => {
  const plants = map.props.filter(p => !p.id.startsWith("nature-") && ["water-flower", "water-reed"].includes(p.asset));
  expect(new Set(plants.map(p => p.asset)).size).toBe(2);
  const lake = new THREE.Group(), player = new THREE.Group();
  lake.position.set(map.zones.lake.x, 0, map.zones.lake.z);
  const village = Object.assign(Object.create(Village.prototype), {
    actors: new Map(), available: new Set(["lake"]), props: new Map(plants.map(p => [p.id, p])), player, colliders: [], colliderOwners: [],
  });
  const clear = walkable([], map.bounds);
  for (const plant of plants) {
    const path = findPath(lake.position, village.target(plant.id), [], map.bounds);
    const stop = path?.at(-1);
    expect(stop, plant.id).toBeDefined();
    expect(clear(stop!, stop!)).toBe(true);
    player.position.set(stop!.x, 0, stop!.z);
    expect(village.findNearby()).toBeTruthy();
  }
  expect(village.colliders).toHaveLength(0);
  player.position.set(-3.45, 0, 9.05);
  expect(village.findNearby()).toBe("prop-28");
  village.actors.set("lake", { object: lake });
  expect(village.findNearby("prop-28")).toBe("lake");
});

it("keeps the centers of examinable flower clusters outside rocks, trees and furniture", () => {
  const village = Object.assign(Object.create(Village.prototype), { actors: new Map(), colliders: [], colliderOwners: [] });
  for (const prop of map.props) if (!/^(moka|lumi|echo|or)-/.test(prop.id)) village.addColliders(prop, prop.id);
  village.colliders.push(...new Sanctuary(new THREE.Scene(), () => 0, map.props).colliders);
  const hidden = map.props.filter(p => !p.id.startsWith("nature-") && p.asset.startsWith("flower-cluster-")
    && !village.visible(p.id, new THREE.Vector3(p.x, 0, p.z), p));
  expect(hidden.map(prop => prop.id)).toEqual([]);
});

it("starts the walk beside the player even if a stall blocks both usual flank spots", () => {
  const player = new THREE.Group(), demi = new Demi({ x: 0, z: 0 });
  const colliders = ([-1, 1] as const).map(side => ({
    type: "circle" as const, ...flankSpot(player.position, side), radius: .09,
  }));
  const village = Object.assign(Object.create(Village.prototype), {
    player, demi, postman: { visible: false }, demiMode: "sit", colliders,
  });
  village.setDemiMode("follow");
  const clear = walkable(colliders, map.bounds, .12);
  const start = demi.object.position.clone();
  expect(clear(player.position, start)).toBe(true);
  expect(Math.abs(start.x - start.z) * Math.SQRT1_2).toBeGreaterThan(.4);
  for (let i = 0; i < 20; i++) demi.update(player.position, .05, clear);
  expect(demi.object.position).toEqual(start);
  player.position.set(3, 0, 3);
  demi.update(player.position, .05, clear);
  expect(demi.object.position.distanceTo(player.position)).toBeGreaterThan(.4);
});

it("seats Demi on the open side of a conversation and resumes there without a jump", () => {
  const player = new THREE.Group(), speaker = new THREE.Group();
  speaker.position.set(.5, 0, -.5);
  const demi = new Demi({ x: .3, z: .3 });
  const village = Object.assign(Object.create(Village.prototype), {
    player, demi, postman: { visible: false }, talking: "A", demiMode: "follow",
    actors: new Map([["A", { object: speaker }]]), props: new Map(), colliders: [],
  });
  village.setDemiMode("sit");
  const left = flankSpot(player.position, -1);
  expect(demi.object.position).toMatchObject(left);
  village.setDemiMode("follow");
  expect(demi.object.position).toMatchObject(left);
  village.colliders.push({ type: "circle", ...left, radius: .1 });
  village.setDemiMode("sit");
  // Step out around the post without hiding the paws behind the answer row.
  const corner = flankSpot(player.position, -1, -.2, .48);
  expect(demi.object.position).toMatchObject(corner);
  village.setDemiMode("follow");
  expect(demi.object.position).toMatchObject(corner);
  // If the corner is fenced off too, the original forward seat is still available.
  village.colliders.push({ type: "circle", ...corner, radius: .025 });
  village.setDemiMode("sit");
  expect(demi.object.position).toMatchObject(flankSpot(player.position, -1, -.35));
});

it("lights only the first two naming cards and keeps both story cues off during choices", () => {
  const player = new THREE.Group(), demi = new Demi({ x: 1, z: 1 }), present = vi.fn();
  const village = Object.assign(Object.create(Village.prototype), {
    player, demi, actors: new Map([["D", { character: { figure: { present } } }]]),
  });
  village.showDemiLight(1);
  const halo = village.halo;
  expect(halo.parent).toBe(demi.object);
  village.showDemiLight(2);
  expect(village.halo).toBe(halo);
  village.showDemiLight(3);
  expect(halo.parent).toBeNull();
  expect(village.naming).toBe(true);
  village.showDemiLight(0);
  expect(village.naming).toBe(false);
  village.choiceHeld = true;
  village.showDemiLight(1);
  village.showFirstBell(3);
  expect(halo.parent).toBeNull();
  expect(present).not.toHaveBeenCalled();
});

it("brings the customer within Pomu's shot only after the delivery and restores the home marker", () => {
  const actors = new Map(map.actors.map(p => [p.id, { object: new THREE.Group(), marker: new THREE.Sprite() }]));
  const village = Object.assign(Object.create(Village.prototype), {
    actors, colliders: [], colliderOwners: [], props: new Map(), player: new THREE.Group(), mokaProps: { setView() {} },
  });
  const guide = actors.get("v1j2")!.object, pomu = actors.get("B")!.object;
  const view = { phase: "deliver", basket: "player", activeTargetIds: [] };
  village.setMokaView(view);
  expect(guide.position).toMatchObject(map.zones["moka-guide"]);
  village.setMokaView({ ...view, phase: "reservation", basket: "delivered" });
  const distance = guide.position.distanceTo(pomu.position);
  expect(distance).toBeGreaterThan(.6);
  expect(distance).toBeLessThan(.85);
  const path = findPath({ x: 13.8, z: 5.4 }, guide.position, village.colliders, map.bounds, p => village.canGreet("v1j2", guide.position, p))!;
  const stop = path.at(-1)!;
  expect(guide.position.x - guide.position.z - (stop.x - stop.z)).toBeGreaterThanOrEqual(.5);
  expect(pomu.position.x - pomu.position.z - (stop.x - stop.z)).toBeGreaterThan(1.4);
  village.player.position.set(stop.x, 0, stop.z);
  Object.assign(actors.get("B")!, { character: {} });
  village.talking = "v1j2";
  village.noticeApproach("B", true);
  expect(Math.cos(pomu.rotation.y - Math.PI / 4)).toBeGreaterThan(.7);
  // Even the narrowest camera must frame the guardian who asks the question.
  expect(Math.hypot(stop.x - pomu.position.x, stop.z - pomu.position.z)).toBeLessThan(1.78);
  const waiting = guide.position.clone();
  for (const id of ["moka-ledger", "moka-reservation-bread"]) {
    village.setMokaView({ phase: "reservation_action", basket: "delivered", activeTargetIds: [id] });
    expect(guide.position).toEqual(waiting);
    expect(findPath(stop, map.props.find(p => p.id === id)!, village.colliders, map.bounds), id).not.toBeNull();
    expect(village.colliderOwners.filter((owner: string) => owner === "v1j2")).toHaveLength(1);
  }
  village.setMokaView({ phase: "completed", basket: "delivered", activeTargetIds: [] });
  const home = map.actors.find(p => p.id === "v1j2")!;
  expect(guide.position).toMatchObject({ x: home.x, z: home.z });
  expect(village.colliderOwners).toContain("moka-basket-source");
  for (const [id, actor] of [["B", pomu], ["v1j2", guide]] as const) {
    expect(findPath(stop, actor.position, village.colliders, map.bounds, p => village.canGreet(id, actor.position, p)), id).not.toBeNull();
  }
  village.setMokaView(null);
  expect(village.colliderOwners).not.toContain("moka-basket-source");
  expect(guide.position).toMatchObject({ x: home.x, z: home.z });
});

it("turns a nearby speaker toward the player at a workbench without moving a distant actor", () => {
  const player = new THREE.Group(), actor = new THREE.Group();
  const village = Object.assign(Object.create(Village.prototype), {
    player, actors: new Map([["B", { object: actor, character: {} }]]), props: new Map(),
    talking: "moka-display", setAvailable() {}, available: new Set(),
  });
  actor.position.set(-1.7, 0, 0);
  village.focusSpeaker("B");
  expect(actor.rotation.y).toBeCloseTo(Math.PI / 2);
  expect(player.rotation.y).toBeCloseTo(-Math.PI / 2);
  actor.position.set(4, 0, 0);
  village.focusSpeaker("B");
  expect(actor.rotation.y).toBeCloseTo(Math.PI / 2);
});

it.each(["interlude", "gate"])("keeps Demi beside the player with a clear path at %s", scene => {
  const player = new THREE.Group(), spot = scene === "interlude" ? map.zones.lake : map.zones.gate;
  player.position.set(spot.x, 0, spot.z);
  player.rotation.y = -.7;
  const demi = new Demi(spot), blocked = flankSpot(spot, 1);
  const village = Object.assign(Object.create(Village.prototype), {
    player, postman: new THREE.Group(), demi, actors: new Map(), lights: {}, blobs: { setBounce() {} },
    colliders: [{ type: "circle", ...blocked, radius: .1 }], colliderOwners: [undefined],
  });
  village.setStoryScene(scene);
  village.setDemiMode(scene === "interlude" ? "sit" : "gate");
  expect(demi.object.position).toMatchObject(flankSpot(spot, -1));
  expect(demi.object.rotation.y).toBe(player.rotation.y);
  expect(player.position).toMatchObject(spot);
  expect(walkable(village.colliders, map.bounds, .12)(spot, demi.object.position)).toBe(true);
});

it("reuses shadows behind a craft tray without skipping cuts or lowering exploration quality", () => {
  const shadowMap = { autoUpdate: true, needsUpdate: false };
  const village = Object.assign(Object.create(Village.prototype), {
    renderer: { shadowMap }, qualityStep: 0, frameCount: 1, choiceHeld: false,
  });
  village.setBoardTop(75);
  village.updateShadows();
  expect(shadowMap).toEqual({ autoUpdate: false, needsUpdate: false });
  shadowMap.needsUpdate = true;
  village.updateShadows();
  expect(shadowMap.needsUpdate).toBe(true);
  shadowMap.needsUpdate = false;
  village.frameCount++;
  village.updateShadows();
  expect(shadowMap.needsUpdate).toBe(true);
  village.setChoicesTop(null);
  village.updateShadows();
  expect(shadowMap.autoUpdate).toBe(true);
  village.qualityStep = 1;
  village.updateShadows();
  expect(shadowMap.autoUpdate).toBe(false);
});

it("frames the court on the first choice frame and holds it through a viewport notification", () => {
  vi.stubGlobal("window", { matchMedia: () => ({ matches: false }) });
  onTestFinished(() => { vi.unstubAllGlobals(); });
  const camera = new THREE.OrthographicCamera(), player = new THREE.Group();
  const { x, z } = map.zones["ending-player"];
  player.position.set(x, 0, z);
  const domElement = { clientHeight: 360, parentElement: { clientWidth: 740, clientHeight: 360 }, getBoundingClientRect: () => ({ top: 0 }) };
  const village = Object.assign(Object.create(Village.prototype), {
    camera, player, panelTop: null, gathered: true, demiMode: "sit", demi: new Demi(player.position),
    cameraTarget: new THREE.Vector3(), cameraVelocity: new THREE.Vector3(), qualityStep: 0,
    postman: { visible: false }, actors: new Map(), lights: new LightRig(new THREE.Scene()),
    renderer: { shadowMap: {}, domElement, setSize() {}, setPixelRatio() {}, getPixelRatio: () => 1 },
    motes: { resize() {} }, nature: { resize() {} },
  });
  village.resize();
  const sun = village.lights.sun.shadow.camera, initial = sun.top;
  village.renderer.shadowMap.needsUpdate = false;
  village.setChoicesTop(128);
  village.updateCamera(1 / 60);
  const frame = camera.position.clone(), scale = camera.top;
  expect((1 - player.position.clone().project(camera).y) * 180).toBeLessThan(120);
  expect(sun.top).toBeGreaterThan(initial);
  expect(village.renderer.shadowMap.needsUpdate).toBe(true);
  village.renderer.shadowMap.needsUpdate = false;
  village.updateCamera(1 / 60);
  expect(village.renderer.shadowMap.needsUpdate).toBe(false);
  village.resize();
  expect(camera.position).toEqual(frame);
  expect(camera.top).toBe(scale);
  village.setChoicesTop(null);
  village.updateCamera(1 / 60);
  expect(sun.top).toBeGreaterThan(initial);
  for (let i = 0; i < 120; i++) village.updateCamera(1 / 60);
  expect(sun.top).toBeCloseTo(initial);
});

it.each([[480, 228, 44], [568, 320, 79], [740, 360, 110]])("holds both figures above the lake choices through saving at %i×%i", (width, height, top) => {
  vi.stubGlobal("window", { matchMedia: () => ({ matches: true }) });
  onTestFinished(() => { vi.unstubAllGlobals(); });
  const player = new THREE.Group(), camera = new THREE.OrthographicCamera();
  const demi = new Demi(player.position);
  demi.restBeside(player.position, 0, () => true);
  const village = Object.assign(Object.create(Village.prototype), {
    player, demi, camera, talking: "lake", postman: { visible: false }, actors: new Map(), lights: { update() {} },
    cameraTarget: new THREE.Vector3(), cameraVelocity: new THREE.Vector3(), viewAspect: width / height,
    renderer: { shadowMap: {}, domElement: { clientHeight: height, getBoundingClientRect: () => ({ top: 0 }) } },
  });
  village.setChoicesTop(top);
  village.updateCamera(0, true);
  // Include the forward toes and ears of the standing player and seated puppy.
  for (const figure of [player, demi.object]) {
    const foot = figure.position.clone().setY(-.08).project(camera);
    const head = figure.position.clone().setY(figure === player ? .78 : .49).project(camera);
    expect((1 - head.y) * height / 2).toBeGreaterThan(2);
    expect((1 - foot.y) * height / 2).toBeLessThan(top - 2);
  }
  const position = camera.position.clone(), scale = camera.top;
  village.setChoicesTop(null, true);
  village.updateCamera(.1);
  expect(camera.position).toEqual(position);
  expect(camera.top).toBe(scale);
  village.setChoicesTop(null);
});

it("opens the same solitary title shot on replay and restores the walk camera on exit", () => {
  const village = Object.assign(Object.create(Village.prototype), {
    actors: new Map(), player: new THREE.Group(), postman: new THREE.Group(), demi: new Demi(map.spawn),
    cameraTarget: new THREE.Vector3(), gathered: true, demiMode: "ending", updateCamera: vi.fn(),
    lights: {}, blobs: { setBounce() {} },
  });
  village.demi.setMode("ending", village.player.position);
  village.setTitleView(true);
  expect(village.gathered).toBe(false);
  expect(village.player.position).toMatchObject(map.spawn);
  expect(village.demi.object.visible).toBe(false);
  expect(village.postman.visible).toBe(false);
  village.cameraTarget.set(0, 0, 0);
  village.setTitleView(true);
  village.setTitleView(false);
  expect(village.cameraTarget).toEqual(village.player.position);
  expect(village.updateCamera).toHaveBeenCalledTimes(2);
});

it("gathers four guardians with Demi, keeps the way to the Gate clear and reunites after the cut", () => {
  const actors = new Map(map.actors.map(({ id }) => [id, { object: new THREE.Group(), marker: new THREE.Sprite(), character: {} }]));
  const village = Object.assign(Object.create(Village.prototype), {
    actors, player: new THREE.Group(), postman: new THREE.Group(), demi: new Demi(map.spawn),
    cameraTarget: new THREE.Vector3(), cameraVelocity: new THREE.Vector3(), colliders: [], colliderOwners: [],
    lights: {}, blobs: { setBounce() {} }, renderer: { domElement: { clientHeight: 228 } }, viewHalfHeight: 1.78,
  });
  for (const prop of map.props) {
    if (!/^(moka|lumi|echo|or)-/.test(prop.id) || ["lumi-notice-return", "lumi-stage-workbench", "or-plaza-stand"].includes(prop.id)) village.addColliders(prop);
  }
  for (const shape of new Sanctuary(new THREE.Scene(), () => 0, map.props).colliders) {
    village.colliders.push(shape); village.colliderOwners.push(undefined);
  }
  village.setAvailable(["plaza"]);
  for (const scene of ["festival", "confession"]) {
    village.setStoryScene(scene);
    expect(village.available.size).toBe(0);
    for (const id of ["A", "B", "C", "D"] as const) {
      const at = actors.get(id)!.object.position;
      const yaw = Math.atan2(village.player.position.x - at.x, village.player.position.z - at.z);
      expect(actors.get(id)!.object.rotation.y, id).toBeCloseTo(yaw);
      expect(at).toMatchObject(map.zones[`ending-${id}`]);
      const obstacles = village.colliders.filter((_: unknown, i: number) => village.colliderOwners[i] !== id);
      expect(walkable(obstacles, map.bounds, .27)(at, at), id).toBe(true);
    }
    const player = village.player.position, dog = village.demi.object.position;
    expect(walkable(village.colliders, map.bounds)(player, player)).toBe(true);
    expect(walkable(village.colliders, map.bounds, .12)(dog, dog)).toBe(true);
    const camera = new THREE.OrthographicCamera(-4, 4, village.cameraHalfHeight, -village.cameraHalfHeight);
    camera.position.copy(village.cameraTarget).add(new THREE.Vector3(10, 10 * Math.tan(THREE.MathUtils.degToRad(35)) * Math.SQRT2, 10));
    camera.lookAt(village.cameraTarget); camera.updateMatrixWorld();
    for (const feet of [player, dog]) expect(feet.clone().project(camera).y).toBeGreaterThan(0);
    expect(dog.distanceTo(player)).toBeGreaterThan(.4);
    expect(dog.distanceTo(player)).toBeLessThan(.9);
    expect(findPath(player, map.zones.gate, village.colliders, map.bounds)).not.toBeNull();
    village.setStoryScene("gate");
    expect(actors.get("C")!.object.position).toMatchObject({ x: map.actors.find(a => a.id === "C")!.x });
    village.demi.reset(map.zones.gate);
  }
});

it.each(["A", "B", "C", "D"])("walks with %s and Demi along a clear lane before restoring movement", id => {
  const actors = new Map(map.actors.map(({ id }) => [id, { object: new THREE.Group(), marker: new THREE.Sprite() }]));
  const village = Object.assign(Object.create(Village.prototype), {
    actors, player: new THREE.Group(), postman: new THREE.Group(), demi: new Demi(map.spawn),
    nature: { heightAt: () => 0 }, colliders: [], colliderOwners: [], gathered: true, available: new Set(),
    updateCamera() {}, blobs: { setBounce() {} }, lights: {},
  });
  for (const prop of map.props) {
    if (!/^(moka|lumi|echo|or)-/.test(prop.id) || ["lumi-notice-return", "lumi-stage-workbench", "or-plaza-stand"].includes(prop.id)) village.addColliders(prop);
  }
  const sanctuary = new Sanctuary(new THREE.Scene(), () => 0, map.props);
  for (const shape of sanctuary.colliders) { village.colliders.push(shape); village.colliderOwners.push(undefined); }
  village.positionResidents();
  const partner = actors.get(id)!.object.position, me = village.player.position, dog = village.demi.object.position;
  const obstacles = village.colliders.filter((_: unknown, i: number) => village.colliderOwners[i] !== id);
  const clear = walkable(obstacles, map.bounds, .27), clearDog = walkable(obstacles, map.bounds, .12);
  village.walkWith(id);
  const start = me.clone();
  for (let i = 0; i < 70; i++) {
    const a = me.clone(), b = partner.clone(), c = dog.clone();
    village.stepCompanion(1 / 30);
    expect(clear(a, me) && clear(b, partner) && clearDog(c, dog)).toBe(true);
    expect(me.distanceTo(partner)).toBeGreaterThan(.5);
    expect(partner.distanceTo(dog)).toBeGreaterThan(.43);
    expect(a.distanceTo(me)).toBeCloseTo(b.distanceTo(partner));
  }
  expect(start.distanceTo(me)).toBeGreaterThan(1);
  const end = [me.clone(), partner.clone(), dog.clone()];
  village.walkWith(id);
  village.stepCompanion(.15);
  village.finishCompanionWalk();
  expect([me, partner, dog]).toEqual(end);
  village.walkWith(id, true);
  expect([me, partner, dog]).toEqual(end);
  village.setDemiMode("follow");
  expect(dog.distanceTo(me)).toBeGreaterThan(.4);
  expect(walkable(village.colliders, map.bounds, .12)(dog, me)).toBe(true);
  expect(walkable(village.colliders, map.bounds)(me, me)).toBe(true);
  expect(walkable(village.colliders, map.bounds)(partner, partner)).toBe(false);
  expect(findPath(me, map.zones.gate, village.colliders, map.bounds)).not.toBeNull();
  village.setStoryScene("gate");
  expect(village.companionWalk).toBeUndefined();
  expect(partner).toMatchObject({ x: map.actors.find(a => a.id === id)!.x });
});

it("leads with Demi, stays clear of village colliders and settles by each opening landmark", async () => {
  const village = Object.assign(Object.create(Village.prototype), {
    player: new THREE.Group(), postman: new THREE.Group(), demi: new Demi(map.spawn),
    cameraTarget: new THREE.Vector3(), cameraVelocity: new THREE.Vector3(), colliders: [], colliderOwners: [],
  });
  const player = village.player.position, dog = village.demi.object.position;
  for (const prop of [...map.props, ...map.actors]) {
    if (!/^(moka|lumi|echo|or)-/.test(prop.id)) village.addColliders(prop);
  }
  village.sanctuary = new Sanctuary(new THREE.Scene(), () => 0, map.props);
  village.colliders.push(...village.sanctuary.colliders);
  const clear = walkable(village.colliders, map.bounds);
  const clearDog = walkable(village.colliders, map.bounds, .12);
  player.set(map.spawn.x, 0, map.spawn.z);
  village.demi.reset({ x: player.x + .32, z: player.z - .32 });
  for (const stop of ["wisp", "fork", "slate"]) {
    const start = player.z, arrival = village.walkOpening(stop);
    village.stepOpening(.2);
    expect(player.z).toBe(start);
    expect(dog.z).toBeLessThan(start - .32);
    for (let i = 0; i < 90 && village.openingWalk; i++) {
      const a = player.clone(), b = dog.clone();
      village.stepOpening(1 / 30);
      expect(clear(a, player)).toBe(true);
      expect(clearDog(b, dog), `Demi at ${dog.x}, ${dog.z}`).toBe(true);
    }
    await arrival;
    village.setDemiMode("sit");
    expect(player.z).toBeLessThan(start - 2);
    expect(dog.distanceTo(player)).toBeCloseTo(.45, 1);
  }
  const end = player.clone();
  await village.walkOpening("wisp", true);
  const fast = village.walkOpening("fork");
  village.setDemiMode("sit");
  await fast;
  expect(village.openingWalk).toBeUndefined();
  await village.walkOpening("slate", true);
  expect(player.distanceTo(end)).toBeLessThan(.001);
  let resumed = false;
  void village.walkOpening("wisp").then(() => { resumed = true; });
  village.stepOpening(.2);
  village.cancelStory();
  expect(village.openingWalk).toBeUndefined();
  await village.walkOpening("wisp", true);
  expect(resumed).toBe(false);
});

it("holds an errand confirmation without extending the previous answer's silence", () => {
  const village = Object.assign(Object.create(Village.prototype), { demi: { holdForChoice: vi.fn() } });
  const now = vi.spyOn(performance, "now").mockReturnValue(-4000);
  try {
    village.setChoicesTop(123);
    village.setChoicesTop(null, true);
    village.setChoicesTop(null);
    now.mockReturnValue(-1000);
    village.setChoicesTop(120, false, "finish-errand");
    expect(village.choiceHeld).toBe(true);
    village.setChoicesTop(null);
    expect(measureQuiet(-1)).toBe(true);
    expect(measureQuiet(0)).toBe(false);
  } finally { now.mockRestore(); }
});

it("stays neutral while a choice is saving without a choices box", () => {
  const holdForChoice = vi.fn();
  const village = Object.assign(Object.create(Village.prototype), { demi: { holdForChoice } });
  village.setChoicesTop(126);
  village.setChoicesTop(118);
  expect(holdForChoice).toHaveBeenCalledOnce();
  village.setChoicesTop(null, true);
  expect(village.choiceHeld).toBe(true);
  expect(measureQuiet(performance.now() + 10_000)).toBe(true);
  village.setChoicesTop(null);
  expect(village.choiceHeld).toBe(false);
  expect(measureQuiet(performance.now() + 10_000)).toBe(false);
});

it("keeps the player's view when the cart is missing and restores it after a successful retry", async () => {
  let offline = true, cuts = 0;
  const village = Object.assign(Object.create(Village.prototype), {
    scene: new THREE.Scene(), player: new THREE.Group(), cameraTarget: new THREE.Vector3(),
    updateCamera: () => cuts++, blobs: { add: () => {} }, sanctuary: { setFestivalLights() {} },
    load: async (key: string) => {
      if (offline && key === "prop-lumi-decoration-circle") throw new Error("offline");
      return { scene: new THREE.Group() };
    },
  });
  village.player.position.set(3, 0, 1);
  await village.prepareCrossing();
  village.showCrossing(true);
  expect(cuts).toBe(0);
  offline = false;
  await Promise.all([village.prepareCrossing(), village.prepareCrossing()]);
  expect(village.scene.children).toHaveLength(1);
  village.showCrossing(true);
  expect(village.crossing.group.visible).toBe(true);
  village.cancelStory();
  expect(village.crossing.group.visible).toBe(false);
  expect(village.cameraTarget).toEqual(village.player.position);
  expect(cuts).toBe(2);
});

it("restores the constellation from a count and clears it for a new play", () => {
  const scene = new THREE.Scene(), plaza = new Sanctuary(scene, () => 0, map.props);
  const lights = scene.children.find(child => child instanceof THREE.Mesh && child.geometry.drawRange.count === 0) as THREE.Mesh;
  const geometry = lights.geometry;
  let previous = 0;
  for (let i = 1; i <= 12; i++) {
    plaza.setFragments(i);
    expect(geometry.drawRange.count).toBeGreaterThan(previous);
    previous = geometry.drawRange.count;
  }
  expect(previous).toBe(geometry.getAttribute("position").count);
  plaza.setFragments(0);
  expect(geometry.drawRange.count).toBe(0);
});

it("lifts only visible star tips and resets them exactly on skip and completion", () => {
  const scene = new THREE.Scene(), plaza = new Sanctuary(scene, () => 0, map.props);
  const lights = scene.children.find(child => child instanceof THREE.Mesh && child.geometry.drawRange.count === 0) as THREE.Mesh;
  plaza.setFragments(9);
  const geometry = lights.geometry, count = geometry.drawRange.count;
  const vertices = geometry.getAttribute("position").array, rest = vertices.slice();
  plaza.setFestivalLights(true);
  plaza.update(.16);
  const changed = Array.from(vertices.keys()).filter(i => vertices[i] !== rest[i]);
  expect(changed.length).toBeGreaterThan(0);
  expect(changed.every(i => i % 3 === 1 && i < 3 * count && rest[i]! > .06 && vertices[i]! > rest[i]!)).toBe(true);
  plaza.setFragments(9);
  expect(vertices).not.toEqual(rest);
  plaza.setFestivalLights(false);
  expect(vertices).toEqual(rest);
  plaza.setFestivalLights(true);
  plaza.update(.17);
  plaza.setFragments(0);
  expect(vertices).toEqual(rest);
  plaza.setFragments(9);
  plaza.setFestivalLights(true);
  for (let i = 0; i < 120; i++) plaza.update(1 / 60);
  expect(vertices).toEqual(rest);
  expect(geometry.drawRange.count).toBe(count);
});

it("closes in for a nearby farewell and restores the regular view for choices and walking", () => {
  vi.stubGlobal("window", { matchMedia: () => ({ matches: true }) });
  onTestFinished(() => { vi.unstubAllGlobals(); });
  const camera = new THREE.OrthographicCamera(), player = new THREE.Group(), guardian = new THREE.Group();
  guardian.position.x = .8;
  const bystander = new THREE.Group(), planter = new THREE.Group();
  bystander.position.set(.9, 0, .7);
  planter.position.set(-.64, 0, -.52);
  const village = Object.assign(Object.create(Village.prototype), {
    camera, player, props: new Map(), propObjects: new Map([["prop-7", planter]]), postman: { visible: false }, speaker: "A", talking: "A",
    demi: { object: new THREE.Group() }, nature: { frameSubjects: vi.fn() },
    actors: new Map([["A", { object: guardian, character: {}, marker: { visible: false } }], ["B", { object: bystander, character: {}, marker: { visible: false } }]]),
    cameraTarget: new THREE.Vector3(), cameraVelocity: new THREE.Vector3(), viewAspect: 740 / 360, panelTop: null,
    renderer: { shadowMap: {}, domElement: { clientHeight: 360, getBoundingClientRect: () => ({ top: 0 }) } },
    lights: { update() {} }, setAvailable() {}, available: new Set(), input: { x: 0, z: 0 },
  });
  const frame = () => { village.updateCamera(0, true); return camera.top; };
  const talk = frame();
  const wide = village.viewHalfHeight;
  expect(talk).toBeLessThan(wide);
  expect(bystander.visible).toBe(false);
  expect(planter.visible).toBe(false);
  expect(guardian.visible).toBe(true);
  expect(village.nature.frameSubjects).toHaveBeenCalledWith([player.position, village.demi.object.position, guardian.position]);
  village.frameFarewell();
  expect(frame()).toBeLessThan(talk);
  village.panelTop = 128;
  expect(frame()).toBeGreaterThanOrEqual(wide);
  expect(village.nature.frameSubjects).toHaveBeenLastCalledWith(undefined);
  expect(bystander.visible).toBe(true);
  expect(planter.visible).toBe(true);
  village.panelTop = null;
  guardian.position.x = 5;
  expect(frame()).toBe(wide);
  guardian.position.x = .8;
  expect(frame()).toBeLessThan(wide);
  expect(bystander.visible).toBe(false);
  village.setEnabled(true);
  expect(bystander.visible).toBe(true);
  village.updateCamera(1 / 60);
  expect(camera.top).toBe(wide);
  village.enabled = false;
  village.speaker = village.talking = "A";
  expect(frame()).toBe(talk);

  const neighbor = new THREE.Group();
  neighbor.position.x = -2;
  village.mokaProps = { objects: new Map([["moka-tired-neighbor", neighbor]]) };
  bystander.position.set(.8, 0, 0);
  village.speaker = village.talking = "B";
  village.mokaView = { phase: "report" };
  village.panelTop = 146;
  frame();
  expect(neighbor.visible).toBe(false);
  village.mokaView.phase = "completed";
  village.panelTop = null;
  village.frameFarewell();
  frame();
  expect(neighbor.visible).toBe(false);
  village.setEnabled(true);
  expect(neighbor.visible).toBe(true);
});

it.each(["lumi-table-alone", "lumi-table-together", "lumi-card-new", "lumi-card-traditional", "lumi-welcome-postcard", "lumi-welcome-plaza"])("shows a completed %s only until the next line", id => {
  const player = new THREE.Group(), demi = new THREE.Group();
  const actors = new Map(["A", "s1j2", "lumi-neighbor-1", "lumi-neighbor-2"].map(key => {
    const mesh = new THREE.Group(), object = new THREE.Group().add(mesh);
    return [key, { object, character: { figure: { mesh } } }];
  }));
  const display = lumiDisplay(id, () => new THREE.Group()) ?? new THREE.Group();
  display.visible = false;
  const props = new Map(), propObjects = new Map([[id, display]]);
  const village = Object.assign(Object.create(Village.prototype), {
    actors, props, propObjects, player, demi: { object: demi }, setDemiMode: vi.fn(), nature: { frameSubjects: vi.fn() },
  });
  const letter = display.getObjectByName("postcard");
  const release = village.holdResidentWork(id);
  expect(display.visible).toBe(id !== "lumi-welcome-plaza");
  expect(village.target(id)).toBeUndefined();
  expect(actors.get("A")!.object.visible).toBe(false);
  if (id.startsWith("lumi-table-")) expect(display.getObjectByName("thread")!.visible).toBe(false);
  if (!id.startsWith("lumi-welcome-")) expect(display.getObjectByName("finished")!.visible).toBe(true);
  if (letter) {
    expect(letter.visible).toBe(false);
    for (const guest of ["lumi-neighbor-1", "lumi-neighbor-2"]) {
      const mesh = actors.get(guest)!.character.figure.mesh;
      expect(mesh.getObjectByName("postcard")!.visible).toBe(true);
      expect(mesh.position.length()).toBe(0);
    }
  }
  release();
  expect(display.visible).toBe(false);
  expect(village.workFocus).toBeUndefined();
  expect(display.getObjectByName("finished")?.visible).not.toBe(true);
  expect(display.getObjectByName("thread")?.visible).not.toBe(false);
  if (letter) expect(letter.visible).toBe(true);
  for (const object of [player, demi, ...Array.from(actors.values(), a => a.object)]) {
    expect(object.position.length()).toBe(0);
    expect(object.rotation.y).toBe(0);
    expect(object.visible).toBe(true);
    expect(object.getObjectByName("postcard")).toBeUndefined();
  }
});

it.each(["introduction", "together", "alone"])("stages the diagram for %s without activating a second target", mode => {
  const id = mode === "introduction" ? "s2j2" : "or-review-" + mode;
  const sheet = new THREE.Group(), next = new THREE.Group(), alone = new THREE.Group();
  alone.visible = false;
  sheet.visible = false;
  sheet.position.set(10, 0, 9);
  const player = new THREE.Group(), demi = new THREE.Group(), tors = new THREE.Group();
  const fisher = new THREE.Group(), merchant = new THREE.Group(), assistant = new THREE.Group();
  const village = Object.assign(Object.create(Village.prototype), {
    player, demi: { object: demi }, setDemiMode: vi.fn(), nature: { frameSubjects: vi.fn() },
    actors: new Map([["D", { object: tors }], ["or-fisher", { object: fisher }], ["or-merchant", { object: merchant }], ["s2j2", { object: assistant }]]),
    props: new Map(), propObjects: new Map([["or-review-alone", alone], ["or-review-together", sheet], ["or-lantern-link", next]]),
  });
  const release = village.holdResidentWork(id);
  if (mode !== "introduction") expect(village.target(id)).toBeUndefined();
  expect(village.target("or-review-together")).toBeUndefined();
  expect(assistant.position.distanceTo(sheet.position) < 1.1).toBe(mode === "introduction");
  expect(tors.visible).toBe(mode === "together");
  expect(alone.visible).toBe(false);
  expect(sheet.visible).toBe(true);
  expect(next.visible).toBe(false);
  expect(village.workFocus).toBe(sheet.position);
  for (const guest of [tors, fisher, merchant]) {
    expect(guest.position.distanceTo(sheet.position) < 1.1).toBe(mode === "together");
  }
  release();
  expect(tors.visible).toBe(true);
  expect(sheet.visible).toBe(false);
  expect(next.visible).toBe(true);
  expect(village.workFocus).toBeUndefined();
  expect(village.releaseWork).toBeUndefined();
  expect(village.nature.frameSubjects).toHaveBeenLastCalledWith();
  for (const object of [player, demi, tors, fisher, merchant, assistant]) {
    expect(object.position.length()).toBe(0);
    expect(object.rotation.y).toBe(0);
  }
});

it("shows the monocle light only during the reading and clears it before the next prompt", () => {
  const selen = new THREE.Group(), book = new THREE.Group(), mesh = new THREE.Mesh();
  selen.add(mesh);
  selen.position.set(-11, 0, -1.7);
  book.position.set(-8, 0, 0);
  const scene = new THREE.Scene();
  const village = Object.assign(Object.create(Village.prototype), {
    scene, colliders: [], colliderOwners: [], actors: new Map([["C", { object: selen, character: { figure: { mesh } } }]]),
    props: new Map([["echo-story", book.position]]), propObjects: new Map([["echo-story", book]]),
    available: new Set(), setAvailable() {}, setResidentView() {}, echoView: { phase: "reading" },
  });
  village.showReadingLight(true);
  expect(scene.children).toHaveLength(0);
  village.focusSpeaker("echo-story");
  village.showReadingLight(true);
  const light = scene.children[0] as THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  expect(light.visible).toBe(true);
  const beam = light.material.uniforms;
  expect(beam.source!.value.distanceTo(selen.position)).toBeLessThan(.62);
  expect(beam.page!.value.x).toBe(book.position.x);
  expect(beam.reveal!.value).toBe(0);
  village.showReadingLight(true, .125);
  expect(beam.reveal!.value).toBe(.5);
  village.showReadingLight(true, .2);
  expect(beam.reveal!.value).toBe(1);
  village.showReadingLight(false);
  expect(light.visible).toBe(false);
  expect(beam.reveal!.value).toBe(0);
  village.showReadingLight(true);
  expect(scene.children).toHaveLength(1);
  village.setEchoView({ phase: "choose_05" });
  expect(light.visible).toBe(false);
  expect(selen.rotation.y).toBe(0);
});

it.each([[568, 320], [740, 360], [844, 390]])("frames Selen, the archivist, reader and book together at %ix%i", (width, height) => {
  vi.stubGlobal("window", { matchMedia: () => ({ matches: true }) });
  onTestFinished(() => { vi.unstubAllGlobals(); });
  const group = ({ x, z }: { x: number; z: number }) => {
    const object = new THREE.Group(); object.position.set(x, 0, z); return object;
  };
  const selen = group(map.actors.find(a => a.id === "C")!), book = group(map.props.find(p => p.id === "echo-story")!);
  const guide = group(map.zones["echo-organizer"]), player = group({ x: -9.05, z: -.24 });
  const camera = new THREE.OrthographicCamera();
  const village = Object.assign(Object.create(Village.prototype), {
    camera, player, props: new Map([["echo-story", book.position]]), colliders: [], colliderOwners: [], actors: new Map([["C", { object: selen, marker: { visible: false } }], ["t1p2", { object: guide, marker: { visible: false } }]]),
    propObjects: new Map([["echo-story", book]]), postman: { visible: false }, speaker: "t1p2", talking: "echo-story", echoView: { phase: "reading" },
    cameraTarget: new THREE.Vector3(), cameraVelocity: new THREE.Vector3(), viewAspect: width / height, panelTop: null,
    setAvailable() {}, available: new Set(), setResidentView() {}, renderer: { shadowMap: {}, domElement: { clientHeight: height } }, lights: { update() {} },
  });
  village.focusSpeaker("echo-story");
  village.focusSpeaker("t1p2");
  expect(selen.rotation.y).toBeCloseTo(Math.atan2(book.position.x - selen.position.x, book.position.z - selen.position.z));
  village.updateCamera(0, true);
  for (const figure of [selen, guide, player, book]) {
    const foot = figure.position.clone().project(camera);
    const head = figure.position.clone().setY(.86).project(camera);
    expect(Math.abs(foot.x)).toBeLessThan(.93);
    expect((1 - head.y) * height / 2).toBeGreaterThan(6);
    expect((1 - foot.y) * height / 2).toBeLessThan(height - 108);
  }
  village.setEchoView({ phase: "choose_05" });
  expect(selen.rotation.y).toBe(0);
  village.updateCamera(0, true);
  expect(camera.top).toBe(village.viewHalfHeight);
});

it("projects targets into canvas CSS coordinates and detects off-screen targets", () => {
  const village = Object.create(Village.prototype) as any;
  village.camera = new THREE.OrthographicCamera(-2, 2, 1, -1, .1, 10);
  village.camera.position.set(0, 0, 5); village.camera.lookAt(0, 0, 0); village.camera.updateMatrixWorld(); village.camera.updateProjectionMatrix();
  village.renderer = { domElement: { getBoundingClientRect: () => ({ left: 10, top: 20, width: 800, height: 400 }) } };
  village.actors = new Map([["center", { object: { position: { x: 0, z: 0 } } }], ["outside", { object: { position: { x: 3, z: 0 } } }]]);
  village.props = new Map();
  expect(village.targetScreenPos("center")).toEqual({ x: 410, y: 220, onScreen: true });
  expect(village.targetScreenPos("outside")).toEqual({ x: 1010, y: 220, onScreen: false });
  expect(village.targetScreenPos("missing")).toBeNull();
});

it("lets a visible quest marker receive taps over a different scenery prop", () => {
  const camera = new THREE.OrthographicCamera(-2, 2, 1, -1, .1, 10);
  camera.position.z = 5; camera.updateMatrixWorld();
  const object = new THREE.Group(), marker = new THREE.Sprite();
  marker.position.y = .8; object.add(marker);
  const flowers = new THREE.Mesh(new THREE.BoxGeometry(.2, .2, .2));
  flowers.position.y = .8;
  const village = Object.assign(Object.create(Village.prototype), {
    camera, ready: true, enabled: true, actors: new Map([["A", { object, marker }]]),
    props: new Map([["flowers", { x: 0, z: 0 }]]), propObjects: new Map([["flowers", flowers]]), collidersOf: () => [],
    renderer: { domElement: { getBoundingClientRect: () => ({ left: 10, top: 20, width: 800, height: 400 }) } },
  });
  village.setAvailable(["A"]);
  expect(village.hitTargetAt(410, 60)).toBe("A");
  expect(village.hitTargetAt(428, 60)).toBe("A");
  village.onGuideFrame = () => "A";
  village.updateGuide();
  expect(marker.material.visible).toBe(false);
  expect(village.targetScreenPos("A").y).toBeCloseTo(60);
  expect(village.hitTargetAt(410, 60)).toBe("flowers");
  village.onGuideFrame = () => undefined;
  village.updateGuide();
  expect(marker.material.visible).toBe(true);
  expect(village.hitTargetAt(410, 60)).toBe("A");
  marker.visible = false;
  expect(village.hitTargetAt(410, 60)).toBe("flowers");
  village.setAvailable([]);
  expect(village.hitTargetAt(410, 60)).toBe("flowers");
});

it("aims from the player's feet even when Sola's marker is shifted by the toolbar", () => {
  const object = new THREE.Group(), player = new THREE.Group();
  const village = Object.assign(Object.create(Village.prototype), {
    actors: new Map([["A", { object }]]), player, props: new Map(),
  });
  for (const [x, z, angle] of [[1, -1, 0], [-1, 1, Math.PI], [1, 1, Math.PI / 2], [-1, -1, -Math.PI / 2]] as const) {
    player.position.set(-x, 0, -z);
    expect(village.targetBearing("A")).toBeCloseTo(angle);
  }
  player.position.set(1, 0, 0);
  expect(village.targetBearing("A")).toBeCloseTo(Math.atan2(-Math.sin(35 * Math.PI / 180), -1));
});

it("lets the lit hearth trigger only the active shelf task, keeping its 48px tap area", () => {
  const { x, z } = POMU_HEARTH;
  const camera = new THREE.OrthographicCamera(-4, 4, 2, -2, .1, 30);
  camera.position.set(x, .38, z + 10); camera.updateMatrixWorld();
  const village = Object.assign(Object.create(Village.prototype), {
    camera, ready: true, enabled: true, actors: new Map(), props: new Map(), propObjects: new Map(),
    nature: { heightAt: () => 0 }, colliders: [], colliderOwners: [], retryResidentLoading() {},
    renderer: { domElement: { getBoundingClientRect: () => ({ left: 10, top: 20, width: 800, height: 400, right: 810, bottom: 420 }) } },
  });
  village.setAvailable(["moka-display"]);
  expect(village.hitTargetAt(410, 220)).toBeNull();
  village.props.set("moka-display", map.props.find(p => p.id === "moka-display"));
  expect(village.hitTargetAt(410, 197)).toBe("moka-display");
  expect(village.hitTargetAt(410, 190)).toBeNull();
  village.setAvailable(["B"]);
  expect(village.hitTargetAt(410, 220)).toBeNull();
});

it("keeps Demi and the player off the gear board without closing the path to it", () => {
  const board = map.props.find(p => p.id === "or-clock-board")!;
  const village = Object.assign(Object.create(Village.prototype), { colliders: [], colliderOwners: [] });
  village.addColliders(board, board.id);
  for (const radius of [.12, .18]) expect(walkable(village.colliders, map.bounds, radius)(board, board)).toBe(false);
  const path = findPath({ x: 11, z: 7 }, { ...board, colliders: village.colliders }, village.colliders, map.bounds);
  expect(path?.length).toBeGreaterThan(0);
});

it("steps clear of a guardian at the camera angle and still greets if both sides are blocked", () => {
  const guardian = new THREE.Group(), player = new THREE.Group();
  const at = map.actors.find(actor => actor.id === "D")!;
  guardian.position.set(at.x, 0, at.z);
  const village = Object.assign(Object.create(Village.prototype), {
    player, ready: true, enabled: true, tapMarker: new THREE.Group(), props: new Map(), available: new Set(["D"]),
    actors: new Map([["D", { object: guardian, character: { object: guardian } }]]),
    colliders: [], colliderOwners: [], onInteract: vi.fn(), focusSpeaker: vi.fn(),
  });
  village.addColliders(at, "D");
  for (let pass = 0; pass < 3; pass++) {
    village.talking = undefined;
    player.position.set(at.x + .55, 0, at.z + .49);
    village.interactTarget("D");
    if (pass < 2) {
      const spot = village.auto.path[0];
      expect(walkable(village.colliders, map.bounds)(player.position, spot)).toBe(true);
      expect(Math.abs(spot.x - at.x - (spot.z - at.z))).toBeGreaterThan(1);
      player.position.set(spot.x, 0, spot.z);
      village.interactTarget("D");
      for (const actor of [guardian, player]) {
        expect(Math.cos(actor.rotation.y - Math.PI / 4)).toBeGreaterThan(.4);
      }
      expect((guardian.rotation.y - Math.PI / 4) * (player.rotation.y - Math.PI / 4)).toBeLessThan(0);
      village.colliders = [...village.colliders, { type: "circle", ...spot, radius: .2 }];
    }
    expect(village.auto).toBeUndefined();
    expect(village.onInteract).toHaveBeenCalledTimes(pass + 1);
  }
});

it.each([
  "A", "B", "C", "D", "s1j2", "v1j2", "t1p2", "s2j2",
  "lumi-neighbor-1", "lumi-neighbor-2", "echo-borrower", "or-fisher", "or-merchant",
])("keeps %s facing across the gap on either side of the player", id => {
  const object = new THREE.Group(), player = new THREE.Group();
  const village = Object.assign(Object.create(Village.prototype), {
    player, ready: true, enabled: true, tapMarker: new THREE.Group(), props: new Map(), available: new Set([id]),
    actors: new Map([[id, { object, character: { object } }]]),
    colliders: [], colliderOwners: [], onInteract: vi.fn(), focusSpeaker: vi.fn(),
  });
  for (const side of [-1, 1]) {
    village.talking = undefined;
    player.position.set(.55 * side, 0, -.55 * side);
    village.interactTarget(id);
    expect(village.talking).toBe(id);
    const turn = (object.rotation.y - Math.PI / 4) * side;
    expect(turn).toBeGreaterThan(.4);
    expect(turn).toBeLessThanOrEqual(1.08);
    if (["A", "B", "D"].includes(id)) {
      // A side-on greeting hides the far eye behind the new cheeks.
      expect(turn).toBeGreaterThan(.68);
      expect(turn).toBeLessThan(Math.PI / 4);
    }
    if (id === "C") {
      // Keep the far eye beside the monocle without looking past the player.
      expect(turn).toBeGreaterThan(.8);
      expect(turn).toBeLessThan(.9);
    }
    if (["or-fisher", "lumi-neighbor-1", "s1j2"].includes(id)) expect(Math.cos(turn)).toBeGreaterThan(.75);
    expect((player.rotation.y - Math.PI / 4) * side).toBeLessThan(0);
  }
});

it("approaches Pomu from behind the bakery without stopping inside the future basket stand", () => {
  const at = map.actors.find(a => a.id === "B")!, target = new THREE.Vector3(at.x, 0, at.z);
  const stand = map.props.find(p => p.id === "moka-basket-source")!;
  const village = Object.assign(Object.create(Village.prototype), {
    actors: new Map(), colliders: [], colliderOwners: [],
  });
  village.addColliders(at, "B");
  const greet = (p: { x: number; z: number }) => village.canGreet("B", target, p);
  expect(greet({ x: 8.6, z: -4 })).toBe(false);
  expect(greet({ x: at.x + .56, z: at.z + .56 })).toBe(false);
  const stop = findPath({ x: 8.45, z: -4.63 }, target, village.colliders, map.bounds, greet)!.at(-1)!;
  expect(stop.x - stop.z).toBeLessThanOrEqual(at.x - at.z - .9);
  village.addColliders({ ...stand, asset: "prop-moka-dropoff" }, stand.id);
  expect(walkable(village.colliders, map.bounds)(stop, stop)).toBe(true);
  expect(greet(stop)).toBe(true);
});

it("finds a clear oblique step when the oven customer and basket frame Pomu", () => {
  const at = map.actors.find(a => a.id === "B")!, guardian = new THREE.Group(), player = new THREE.Group();
  guardian.position.set(at.x, 0, at.z);
  const village = Object.assign(Object.create(Village.prototype), {
    player, ready: true, enabled: true, tapMarker: new THREE.Group(), props: new Map(), available: new Set(["B"]),
    actors: new Map([["B", { object: guardian, character: { object: guardian } }]]),
    colliders: [], colliderOwners: [], onInteract: vi.fn(), focusSpeaker: vi.fn(),
  });
  village.addColliders(at, "B");
  village.addColliders({ ...map.zones["moka-customer"], asset: "resident-tasting" }, "v1j2");
  village.addColliders({ ...map.props.find(p => p.id === "moka-basket-source"), asset: "prop-moka-dropoff" }, "moka-basket-source");
  village.addColliders(map.props.find(p => p.id === "nature-rock-22"), "nature-rock-22");
  player.position.set(at.x + .58, 0, at.z + .58);
  village.interactTarget("B");
  expect(village.onInteract).not.toHaveBeenCalled();
  const spot = village.auto.path[0];
  expect(walkable(village.colliders, map.bounds)(player.position, spot)).toBe(true);
  expect(Math.abs(spot.x - at.x - (spot.z - at.z))).toBeGreaterThanOrEqual(.9);
  player.position.set(spot.x, 0, spot.z);
  village.interactTarget("B");
  expect(village.auto).toBeUndefined();
  expect(village.onInteract).toHaveBeenCalledExactlyOnceWith("B");
  const demi = new Demi(spot), clear = walkable(village.colliders, map.bounds, .12);
  demi.restBeside(spot, player.rotation.y, clear, at);
  const { x, z } = demi.object.position;
  expect(clear(spot, { x, z })).toBe(true);
  expect(x - spot.x - (z - spot.z)).toBeGreaterThan(.55);
  expect(x - spot.x + z - spot.z).toBeLessThan(.32);
});

it("keeps taps on a delivered book from reaching flowers or the ground behind it", () => {
  const camera = new THREE.OrthographicCamera(-2, 2, 1, -1, .1, 10);
  camera.position.z = 5; camera.updateMatrixWorld();
  const group = new THREE.Group(), table = new THREE.Group();
  const book = new THREE.Mesh(new THREE.BoxGeometry(.1, .1, .1));
  const flowers = new THREE.Mesh(new THREE.BoxGeometry(.08, .08, .08));
  group.add(table); table.add(book); table.position.z = 1;
  group.updateMatrixWorld();
  const village = Object.assign(Object.create(Village.prototype), {
    camera, ready: true, enabled: true, actors: new Map(), available: new Set(), onInteract: vi.fn(),
    props: new Map([["flowers", { x: 0, z: 0 }]]), collidersOf: () => [],
    propObjects: new Map<string, THREE.Object3D>([["flowers", flowers], ["echo-reading-desk", table]]),
    renderer: { domElement: { getBoundingClientRect: () => ({ left: 10, top: 20, width: 800, height: 400 }) } },
  });
  const hit = village.hitTargetAt(410, 220);
  expect(hit).toBe("echo-reading-desk");
  village.interactTarget(hit);
  expect(village.onInteract).not.toHaveBeenCalled();
  expect(village.auto).toBeUndefined();
  expect(village.hitTargetAt(430, 220)).toBe("flowers");
  book.visible = false;
  expect(village.hitTargetAt(410, 220)).toBe("flowers");
  book.visible = true; group.visible = false;
  expect(village.hitTargetAt(410, 220)).toBe("flowers");
  group.visible = true; flowers.position.z = 2;
  expect(village.hitTargetAt(410, 220)).toBe("flowers");
});

it("tracks each marker separately and keeps taps on the prop, never the optional stand", () => {
  const camera = new THREE.OrthographicCamera(-2, 2, 1, -1, .1, 10);
  camera.position.z = 5; camera.updateMatrixWorld();
  const propMarker = new THREE.Sprite(), marker = new THREE.Sprite(), guardian = new THREE.Group();
  guardian.add(marker);
  const village = Object.assign(Object.create(Village.prototype), {
    camera, ready: true, enabled: true, actors: new Map([["C", { object: guardian, marker, character: {} }]]), propMarker,
    props: new Map([["lumi-board", { x: 0, z: 0 }], ["lumi-rest", { x: 1, z: 0 }]]),
    propObjects: new Map(), collidersOf: () => [],
    renderer: { domElement: { getBoundingClientRect: () => ({ left: 10, top: 20, width: 800, height: 400 }) } },
  });
  village.setAvailable(["lumi-board", "lumi-rest"], "lumi-board");
  new THREE.Group().add(propMarker);
  propMarker.visible = true;
  const box = new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(0, .36, 0), new THREE.Vector3(.28, .68, .17));
  for (const bob of [-3, 3, 0]) {
    village.placeMarker(propMarker, box, new THREE.Vector3(0, 1, 0), .005, bob);
    const pos = village.targetScreenPos("lumi-board");
    expect(pos.y).toBeCloseTo(60 - bob);
    expect(pos.centerY).toBeCloseTo(148);
    marker.visible = true;
    village.placeMarker(marker, box, new THREE.Vector3(0, 1, 0), .005, -bob);
    expect(village.targetScreenPos("C").centerY).toBeCloseTo(148);
  }
  expect(village.targetScreenPos("lumi-rest")).toMatchObject({ x: 610, y: 220 });
  expect(village.hitTargetAt(433, 60)).toBe("lumi-board");
  // A flat clock board sits at the guardian's feet in the 35° view.
  box.setFromCenterAndSize(new THREE.Vector3(), new THREE.Vector3(.68, .1, .4));
  village.placeMarker(propMarker, box, new THREE.Vector3(-.4, .82, -.4), .01, 0);
  expect(propMarker.userData.liftPx).toBeLessThan(32);
  village.setAvailable(["lumi-rest"], null);
  expect(propMarker.visible).toBe(false);
  expect(village.hitTargetAt(433, 60)).not.toBe("lumi-board");
});

it("hides all markers between speakers and restores only active targets afterward", () => {
  const village = Object.create(Village.prototype) as any;
  const first = { object: new THREE.Group(), marker: new THREE.Sprite() };
  const second = { object: new THREE.Group(), marker: new THREE.Sprite() };
  village.actors = new Map([["first", first], ["second", second]]);
  village.props = new Map();
  village.available = new Set();
  village.onNearbyChange = () => {};
  village.setAvailable(["first", "second"]);
  village.setEnabled(false);
  village.focusSpeaker("first");
  expect(first.marker.visible).toBe(false);
  expect(second.marker.visible).toBe(false);
  village.focusSpeaker("second");
  expect(first.marker.visible).toBe(false);
  expect(second.marker.visible).toBe(false);
  village.setAvailable(["second"]);
  expect(second.marker.visible).toBe(false);
  village.setEnabled(true);
  expect(first.marker.visible).toBe(false);
  expect(second.marker.visible).toBe(true);
});

it("keeps the lake glow and both mist sprites over water", () => {
  const walk = walkable([], map.bounds), { x, z } = LAKE_CENTRE;
  for (const point of [{ x, z }, { x: x - 1, z }, { x: x + 1, z: z + 1 }]) expect(walk(point, point)).toBe(false);
  // The zone is where the player stands, so it cannot mark the water.
  expect(walk(map.zones.lake, map.zones.lake)).toBe(true);
});

it("plays carry sounds on shared errand steps and none that only one answer's route would have", () => {
  const pickup = vi.spyOn(sfx, "pickup").mockImplementation(() => {}), place = vi.spyOn(sfx, "place").mockImplementation(() => {});
  onTestFinished(() => { vi.restoreAllMocks(); });
  const village = Object.assign(Object.create(Village.prototype), { ready: true, player: new THREE.Group(), motes: { burst: vi.fn() } });
  const show = (phase: string, carriedObjectId: string | null, branched = false) => { village.orView = { phase, carriedObjectId, branched }; village.feelCarry(); };
  show("choose_02", null);
  // Both answers take the bucket to the sand and deliver it.
  show("sand", "bucket"); show("gears", null);
  expect(pickup).toHaveBeenLastCalledWith(false); expect(place).toHaveBeenLastCalledWith(false);
  // Putting it down on the way to an answer's own spot.
  show("find_sand", "bucket", true); show("find_sand", null, true);
  expect(pickup).toHaveBeenLastCalledWith(true); expect(place).toHaveBeenLastCalledWith(true);
  // Only one answer carries the bell to the plaza.
  show("finish", null, true); show("bell_delivery", "bell"); show("report", null);
  expect(pickup).toHaveBeenLastCalledWith(true); expect(place).toHaveBeenLastCalledWith(true);
  expect(pickup).toHaveBeenCalledTimes(3); expect(place).toHaveBeenCalledTimes(3);
  show("completed", null);
  expect(village.answerRoute()).toBe(false);
});

it("gives both of Tors's last answers the same bursts, hops and greeting chimes", () => {
  const greet = vi.spyOn(sfx, "greet").mockImplementation(() => {});
  onTestFinished(() => { vi.restoreAllMocks(); });
  const burst = vi.fn(), pop = vi.fn();
  const guardian = new THREE.Group(), at = map.actors.find(actor => actor.id === "D")!;
  guardian.position.set(at.x, 0, at.z);
  const play = (steps: [phase: string, carried: string | null, target?: string][]) => {
    vi.clearAllMocks();
    const village = Object.assign(Object.create(Village.prototype), {
      ready: true, enabled: true, player: new THREE.Group(), playerCharacter: { object: new THREE.Group(), figure: { carry: vi.fn() } },
      motes: { burst }, pops: { pop }, tapMarker: new THREE.Group(), focusSpeaker: vi.fn(), onInteract: vi.fn(),
      actors: new Map([["D", { object: guardian }]]), props: new Map(map.props.map(prop => [prop.id, prop])), propObjects: new Map(), colliders: [], colliderOwners: [],
    });
    for (const [phase, carriedObjectId, target] of steps) {
      village.orView = { phase, carriedObjectId, branched: phase === "finish", activeTargetIds: target ? [target] : [] };
      village.feelCarry();
      if (!target) continue;
      village.available = new Set([target]); village.talking = undefined;
      const { x, z } = village.target(target);
      village.player.position.set(x, 0, z);
      village.interactTarget(target);
      expect(village.onInteract).toHaveBeenLastCalledWith(target);
    }
    return { bursts: burst.mock.calls.length, hops: pop.mock.calls.length, greetings: greet.mock.calls.length };
  };
  const a = play([["choose_06", null], ["finish", null, "or-tools"], ["report", null, "D"], ["completed", null]]);
  const b = play([["choose_06", null], ["finish", null, "or-bell"], ["bell_delivery", "bell", "or-plaza-stand"], ["report", null, "D"], ["completed", null]]);
  expect(a).toEqual({ bursts: 0, hops: 0, greetings: 2 });
  expect(b).toEqual(a);
  // The bucket is delivered after either answer, so that shared step keeps its feedback.
  expect(play([["sand_delivery", "bucket", "or-grinding-bench"], ["gears", null]])).toEqual({ bursts: 1, hops: 1, greetings: 1 });
});
