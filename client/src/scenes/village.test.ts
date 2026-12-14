import { expect, it, vi } from "vitest";
import * as THREE from "three";
import { Village } from "./village";
import { firstStep } from "./opening-path";
import { Sanctuary } from "./sanctuary";
import { Demi } from "./demi";
import { walkable } from "../core/world/move";
import map from "../../../content/world/village.json";

it("lets the title handle input before each pair of sprite sheets reaches the GPU", async () => {
  vi.useFakeTimers();
  try {
    const cards = Array.from({ length: 5 }, () => ({ figure: { mesh: { material: { map: new THREE.Texture() } } } }));
    const uploaded: THREE.Texture[] = [];
    const v = Object.assign(Object.create(Village.prototype), {
      demi: cards[0], characters: cards.slice(1),
      renderer: { initTexture: (texture: THREE.Texture) => uploaded.push(texture) },
    });
    const ready = v.prepareCards();
    expect(uploaded).toHaveLength(0);
    for (const count of [2, 4, 5]) {
      await vi.runOnlyPendingTimersAsync();
      expect(uploaded).toEqual(cards.slice(0, count).map(card => card.figure.mesh.material.map));
    }
    await ready;
  } finally {
    vi.useRealTimers();
  }
});

function stageOpening() {
  const village = Object.assign(Object.create(Village.prototype), {
    player: new THREE.Group(), postman: new THREE.Group(), cradle: new THREE.Group(), demi: new Demi(map.spawn),
    cameraTarget: new THREE.Vector3(), cameraVelocity: new THREE.Vector3(), colliders: [], colliderOwners: [],
  });
  for (const prop of [...map.props, ...map.actors]) {
    if (!/^(moka|lumi|echo|or)-/.test(prop.id)) village.addColliders(prop, prop.id);
  }
  for (const shape of new Sanctuary(new THREE.Scene(), () => 0, map.props).colliders) {
    village.colliders.push(shape);
    village.colliderOwners.push(undefined);
  }
  return village;
}

it.each([[320, 70], [390, 139], [720, 387]])("holds the child and Demi above a workbench on a %ipx screen", (height, visible) => {
  const v = Object.assign(stageOpening(), {
    camera: new THREE.OrthographicCamera(), viewAspect: 2, enabled: false, actors: new Map(), input: { x: 0, z: 0 },
    lights: { update() {}, resize() {} }, wideShadow: false, setAvailable() {}, available: [],
    renderer: { domElement: { clientHeight: height, getBoundingClientRect: () => ({ top: 24 }) } },
    voice: "player", playerCharacter: { figure: { standingHeight: .852 } },
  });
  v.postman.visible = false;
  v.demi.object.position.set(.20, 0, -.40);
  v.setChoicesTop(null);
  v.setBoardTop(visible + 24);
  v.updateCamera(0, true);
  expect(v.choicesTop).toBeNull();
  expect(v.voice).toBeNull();
  expect(v.player.rotation.y).toBeCloseTo(Math.PI / 4);
  for (const [at, h] of [[v.player.position, .852], [v.demi.object.position, .48]] as const) {
    for (const y of [0, h]) {
      const px = height * (1 - at.clone().setY(y).project(v.camera).y) / 2;
      expect(px).toBeGreaterThanOrEqual(9.98);
      expect(px).toBeLessThanOrEqual(visible - 9.98);
    }
  }
  v.setEnabled(true);
  v.updateCamera(0, true);
  expect(v.player.position.clone().project(v.camera).y).toBeLessThan(0);
});

it("reacts only to presses on the workbench and clears the gesture before the next question", () => {
  let lean = 0;
  const v = Object.assign(stageOpening(), {
    playerCharacter: { figure: { attend(side: number) { lean = side; } } },
    actors: new Map(), enabled: false,
  });
  v.setChoicesTop(null);
  v.watchPiece(1, true);
  v.attendSpeaker(.1);
  expect(lean).toBe(0);
  v.setBoardTop(122);
  v.attendSpeaker(.1);
  expect(lean).toBe(0);
  v.watchPiece(-.75, false);
  v.attendSpeaker(.1);
  expect(lean).toBe(-.75);
  v.attendSpeaker(.1);
  expect(lean).toBeGreaterThan(-.75);
  v.setChoicesTop(126);
  v.watchPiece(1, true);
  v.attendSpeaker(.1);
  expect(lean).toBe(0);
  v.setChoicesTop(null);
});

it("keeps Tors at the stand through the fourth farewell, then releases his place", () => {
  const object = new THREE.Group(), village = Object.assign(stageOpening(), {
    actors: new Map([["D", { object }]]), props: new Map(), residentProps: {},
  });
  const stand = map.zones["or-report"], home = map.actors.find(a => a.id === "D")!;
  village.setOrView(null, true);
  village.positionResidents();
  expect(object.position.toArray()).toEqual([stand.x, 0, stand.z]);
  village.setOrView(null);
  expect(object.position.toArray()).toEqual([home.x, 0, home.z]);
});

it("walks past the bell stand to see Tors's hand instead of stopping in front of it", () => {
  const object = new THREE.Group(), village = Object.assign(stageOpening(), {
    actors: new Map([["D", { object, character: { object } }]]), props: new Map(), residentProps: {},
    enabled: true, ready: true, available: new Set(["D"]), tapMarker: new THREE.Group(),
  });
  village.setOrView(null, true);
  village.orView = { phase: "report", activeTargetIds: ["D"] };
  village.addColliders(map.props.find(p => p.id === "or-plaza-stand")!, "or-plaza-stand");
  village.player.position.set(5.064, 0, 2.473);
  village.interactTarget("D");
  const end = village.auto.path.at(-1), { x, z } = object.position;
  expect(Math.hypot(end.x - x, end.z - z)).toBeLessThanOrEqual(.85);
  expect(Math.abs((end.x - x) - (end.z - z)) * Math.SQRT1_2).toBeGreaterThan(.64);
});

it("finds a seat between Sola and the child when the light flower fills the flank", () => {
  const village = stageOpening(), actor = new THREE.Group();
  village.actors = new Map([["A", { object: actor, character: {} }]]);
  village.speaker = "A";
  village.player.position.set(.726, 0, -.372);
  village.demi.reset({ x: 1.034, z: -.178 });
  village.demiMode = "follow";
  village.setDemiMode("sit");
  const seat = village.demiPath.target, player = village.player.position;
  const across = (seat.x - seat.z) * Math.SQRT1_2;
  expect(across).toBeGreaterThan(.31);
  expect((player.x - player.z) * Math.SQRT1_2 - across).toBeGreaterThan(.31);
  expect(walkable(village.colliders, map.bounds)(village.demi.object.position, seat)).toBe(true);
});

it("lets the child try the controls without opening an interaction or carrying input into the first question", () => {
  const v = Object.assign(stageOpening(), { ready: true, choicesTopValue: null, enabled: false });
  v.storyGesture("sleep"); v.setMoveInput(1, 0);
  expect(v.input.x).toBe(0);
  v.storyGesture("rise"); v.setMoveInput(0, 1);
  expect(v.canWalk).toBe(true);
  expect(v.enabled).toBe(false);
  expect(v.input.z).toBeLessThan(0);
  v.pauseStory(true); v.setMoveInput(1, 0);
  expect(v.input.x).toBe(0);
  v.pauseStory(false); v.setMoveInput(0, -1); v.auto = { path: [map.spawn] };
  v.storyGesture(null);
  expect(v.auto).toBeUndefined();
  expect(v.input.z).toBe(0);
  expect(v.canWalk).toBe(false);
});

it("joins Demi's lead from every edge of the nest without crossing a post, jumping, or asking for input", async () => {
  const v = stageOpening(), start = map.spawn;
  const clear = walkable(v.colliders, map.bounds), dogClear = walkable(v.colliders, map.bounds, .12);
  const player = v.player.position, dog = v.demi.object.position;
  for (const side of [-1, -.2, 0, 1]) for (const depth of [-2, -.5, 0, 1]) {
    player.set(start.x, 0, start.z); v.demi.reset({ x: start.x + .32, z: start.z - .32 });
    v.storyGesture("sleep"); v.storyGesture("rise");
    // Try a tap far outside the little patch, then walk back to the shell.
    for (const d of [depth, depth / 2]) {
      const to = firstStep(start, { x: start.x + (d + side) * Math.SQRT1_2, z: start.z + (d - side) * Math.SQRT1_2 });
      const before = dog.clone();
      expect(clear(player, to)).toBe(true);
      player.set(to.x, 0, to.z); v.leadFromShell();
      expect(dogClear(before, dog)).toBe(true);
      expect(dog.z).toBeLessThanOrEqual(before.z + .00001);
    }
    const arrival = v.walkOpening("wisp");
    for (let i = 0; i < 180 && v.openingWalk; i++) {
      const a = player.clone(), b = dog.clone(); v.stepOpening(1 / 60);
      expect(player.distanceTo(a)).toBeLessThan(.05);
      expect(dog.distanceTo(b)).toBeLessThan(.06);
      expect(clear(a, player)).toBe(true);
      expect(dogClear(b, dog)).toBe(true);
    }
    expect(v.openingWalk).toBeUndefined();
    await arrival;
    expect(player.toArray()).toEqual([4.75, 0, 8.23]);
    expect(dog.distanceTo(player)).toBeCloseTo(.45, 1);
  }
});

it("leads with Demi, stays clear of village colliders and settles by each opening landmark", async () => {
  const village = stageOpening();
  const player = village.player.position, dog = village.demi.object.position;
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
});

it("takes the saved fork, clears the stone posts and the cart, then restores the same framing", async () => {
  const v = stageOpening();
  const clear = walkable(v.colliders, map.bounds), puppyClear = walkable(v.colliders, map.bounds, .12);
  const child = v.player.position, dog = v.demi.object.position;
  const marks: number[][] = [], lengths: number[] = [];
  for (const route of ["stones", "wind"]) {
    await v.walkOpening("fork", true);
    const arrival = v.walkOpening("slate", false, route);
    let nearest = Infinity, separation = Infinity, length = 0;
    const headings: number[] = [];
    const stop = route === "stones" ? [1.14, 4.04] : [4.37, 4.27];
    for (let i = 0; i < 380 && v.openingWalk; i++) {
      const a = child.clone(), b = dog.clone();
      length += v.stepOpening(1 / 120);
      const yaw = v.player.rotation.y;
      if (i >= 12) {
        const delta = yaw - headings[i - 12]!;
        expect(Math.abs(Math.atan2(Math.sin(delta), Math.cos(delta)))).toBeLessThan(.48);
      }
      headings.push(yaw);
      expect(clear(a, child), route + " child " + i).toBe(true);
      expect(puppyClear(b, dog), route + " dog " + i).toBe(true);
      nearest = Math.min(nearest, Math.hypot(child.x - stop[0]!, child.z - stop[1]!));
      const x = child.x - dog.x, z = child.z - dog.z;
      separation = Math.min(separation, Math.hypot(x - z, (x + z) * Math.sin(35 * Math.PI / 180)) * Math.SQRT1_2);
    }
    expect(v.openingWalk).toBeUndefined();
    await arrival;
    expect(nearest).toBeLessThan(.85);
    expect(separation).toBeGreaterThan(.4);
    marks.push([...child.toArray(), ...dog.toArray(), v.player.rotation.y, v.demi.object.rotation.y]);
    lengths.push(length);
  }
  expect(marks[0]).toEqual(marks[1]);
  expect(Math.abs(lengths[0]! - lengths[1]!)).toBeLessThan(.02);
});

it("restores the constellation from a count and clears it for a new play", () => {
  const scene = new THREE.Scene(), plaza = new Sanctuary(scene, () => 0, map.props);
  const lights = scene.getObjectByName("memory-inlay") as THREE.Mesh;
  const geometry = lights.geometry;
  expect(geometry.drawRange.count).toBe(0);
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

it("clears the three performers together when a memory ends or the player advances", () => {
  const speaker = { accent: undefined }, child = { accent: undefined }, dog = { accent: undefined };
  const v = Object.assign(Object.create(Village.prototype), {
    actors: new Map([["C", { character: { figure: speaker } }]]),
    playerCharacter: { figure: child }, demi: { figure: dog }, speaker: "C", choicesTop: null,
  });
  const cleared = () => expect([speaker, child, dog].every(figure => !figure.accent)).toBe(true);
  v.setVoice("C");
  v.recallMeeting();
  v.stepMeeting(.59);
  expect(speaker.accent).toMatchObject({ pitch: .16 });
  v.stepMeeting(.18);
  expect(child.accent).toBeDefined();
  expect(dog.accent).toBeDefined();
  v.setVoice(null);
  cleared();
  v.setVoice("C");
  v.recallMeeting();
  v.stepMeeting(.54);
  v.setChoicesTop(.4);
  cleared();
  v.recallMeeting();
  v.stepMeeting(.65);
  cleared();
  v.setChoicesTop(null);
  v.recallMeeting();
  v.stepMeeting(.62);
  expect(speaker.accent).toBeDefined();
  v.stepMeeting(1);
  cleared();
});

it("gives Sola her whole silhouette back when the court is not the objective", () => {
  const camera = new THREE.OrthographicCamera(-2, 2, 1, -1, .1, 10);
  camera.position.set(0, 0, 5); camera.updateMatrixWorld();
  const body = new THREE.Mesh(new THREE.PlaneGeometry(.6, 1));
  body.position.y = .5;
  const sola = { object: new THREE.Group(), character: { object: body } };
  const v = Object.assign(Object.create(Village.prototype), {
    camera, enabled: true, ready: true, player: new THREE.Group(), demiMode: "hidden",
    renderer: { domElement: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 400 }) } },
    props: new Map(), propObjects: new Map(), visible: () => true, available: new Set<string>(),
  });
  for (const place of ["plaza", "lake", "gate"]) {
    v.actors = new Map([[place, { object: new THREE.Group() }]]);
    expect(v.hitTargetAt(400, 140)).toBeNull();
    expect(v.findNearby(place)).toBeNull();
    v.interactTarget(place);
    expect(v.talking).toBeUndefined();
    v.available.add(place);
    expect(v.hitTargetAt(400, 140)).toBe(place);
    expect(v.findNearby()).toBe(place);
    v.available.clear();
  }
  v.actors = new Map([["plaza", { object: new THREE.Group() }]]);
  v.actors.set("A", sola);
  expect(v.hitTargetAt(400, 140)).toBe("A");
  expect(v.findNearby("plaza")).toBe("A");
  v.available.add("plaza");
  expect(v.hitTargetAt(400, 140)).toBe("plaza");
  expect(v.findNearby("A")).toBe("plaza");
});

it("lets a fingertip choose the errand above a flower bed without changing what the bed does", () => {
  const id = "lumi-card-traditional", flower = "prop-118", rest = "lumi-rest";
  const card = new THREE.Mesh(new THREE.BoxGeometry(.25, .06, .18)); card.position.y = .03;
  const bed = new THREE.Mesh(new THREE.BoxGeometry(.52, .18, .25)); bed.position.y = .18;
  const camera = new THREE.OrthographicCamera(-2, 2, 1, -1, .1, 10);
  camera.position.set(0, 0, 5); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
  const v = Object.assign(Object.create(Village.prototype), {
    scene: new THREE.Scene(), camera, enabled: true, ready: true, actors: new Map(), choicesTop: null,
    renderer: { domElement: { getBoundingClientRect: () => ({ left: 10, top: 20, width: 800, height: 400 }) } },
    props: new Map([id, flower, rest].map(key => [key, { id: key, x: 0, z: 0 }])),
    propObjects: new Map<string, THREE.Object3D>([[id, card], [flower, bed], [rest, new THREE.Group()]]),
    label: () => new THREE.Sprite(), colliders: [], colliderOwners: [], demiMode: "hidden",
    lumiView: { phase: "card", activeTargetIds: [id, rest] }, residentProps: { lumi: {} }, onNearbyChange: () => {},
  });
  v.setAvailable([id, rest]);
  v.placeMarkers(.005, 0);
  expect(v.propMarker.sprite.parent).toBe(v.scene);
  expect(v.propMarker.sprite.visible).toBe(true);
  expect(v.propMarker.id).toBe(id);
  expect(v.propMarker.sprite.scale.x).toBeCloseTo(.12);
  const point = v.propMarker.sprite.position.clone().project(camera);
  const x = 10 + (point.x + 1) * 400, y = 20 + (1 - point.y) * 200;
  expect(v.hitTargetAt(x, y)).toBe(id);
  expect(v.hitTargetAt(x + 20, y)).toBe(id);
  expect(v.hitTargetAt(x + 43, y)).toBe(flower);
  v.setEnabled(false);
  expect(v.propMarker.sprite.visible).toBe(false);
  expect(v.hitTargetAt(x, y)).toBeNull();
  v.setEnabled(true);
  v.setAvailable([]);
  expect(v.propMarker.sprite.visible).toBe(false);
  expect(v.hitTargetAt(x, y)).toBe(flower);
  v.lumiView.activeTargetIds = [rest]; v.setAvailable([rest]);
  expect(v.propMarker.id).toBe(rest);
  expect(v.scene.children).toHaveLength(1);
});

it("hides the current speaker marker during dialogue and restores available markers afterward", () => {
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
  expect(second.marker.visible).toBe(true);
  village.focusSpeaker("second");
  expect(first.marker.visible).toBe(true);
  expect(second.marker.visible).toBe(false);
  village.setAvailable(["second"]);
  expect(second.marker.visible).toBe(false);
  village.setEnabled(true);
  expect(first.marker.visible).toBe(false);
  expect(second.marker.visible).toBe(true);
});


it("keeps the seed recipient at the workshop through both lines and sends the bird home once", () => {
  const guide = { object: new THREE.Group(), marker: new THREE.Sprite() };
  const village = Object.assign(Object.create(Village.prototype), {
    actors: new Map([["v1j2", guide]]), colliders: [], colliderOwners: [], available: new Set(["v1j2"]),
    player: new THREE.Group(), mokaView: { phase: "deliver" },
  });
  const station = map.zones["moka-receiver"], home = map.zones["moka-guide"];
  const point = () => ({ x: guide.object.position.x, z: guide.object.position.z });
  village.positionGuide();
  expect(point()).toEqual(station);
  village.talking = "moka-workshop-dropoff";
  village.mokaView.phase = "reservation";
  village.positionGuide();
  expect(point()).toEqual(station);
  village.setEnabled(true);
  expect(guide.marker.visible).toBe(false);
  village.stepGuide(.65);
  expect(guide.object.position.y).toBeGreaterThan(.6);
  expect(village.mapMarkers(["v1j2"]).targets).toEqual([home]);
  expect(village.colliderOwners).toEqual(["v1j2"]);
  expect(village.colliders[0]).toMatchObject(home);
  village.stepGuide(2);
  expect(point()).toEqual(home);
  expect(guide.marker.visible).toBe(true);
  expect(guide.object.position.y).toBe(0);
  village.positionGuide();
  village.setEnabled(true);
  expect(village.guideFlight).toBeUndefined();
  expect(point()).toEqual(home);
});


it.each(["gentle", "shortcut"])("lands beside the counter on the %s route, including a tap on the recipient", route => {
  const guide = { object: new THREE.Group(), marker: new THREE.Sprite() };
  const id = "moka-workshop-dropoff";
  const dropoff = map.props.find(prop => prop.id === id)!;
  const village = Object.assign(Object.create(Village.prototype), {
    actors: new Map([["v1j2", guide]]), colliders: [], colliderOwners: [], available: new Set([id]),
    player: new THREE.Group(), mokaView: { phase: "deliver", basket: "player", route, activeTargetIds: [id] },
    props: new Map([[id, dropoff]]), propObjects: new Map(), tapMarker: new THREE.Group(), enabled: true, ready: true,
    onPathBlocked: () => { throw new Error("The delivery counter is blocked"); },
  });
  for (const prop of [...map.props, ...map.actors]) {
    if (prop.id !== "v1j2" && !/^(lumi|echo|or)-/.test(prop.id))
      village.addColliders(prop.id === "moka-basket-source" ? { ...prop, asset: "prop-moka-dropoff" } : prop, prop.id);
  }
  village.positionGuide();
  village.colliders.push(...new Sanctuary(new THREE.Scene(), () => 0, map.props).colliders);
  village.player.position.set(8.29, 0, -2.75);
  village.interactTarget("v1j2");
  expect(village.auto.id).toBe(id);
  const at = village.auto.path.at(-1);
  expect((at.x - dropoff.x) - (at.z - dropoff.z)).toBeLessThan(-.8);
  expect(Math.hypot(at.x - guide.object.position.x, at.z - guide.object.position.z)).toBeLessThan(1.8);
  expect(village.visible(id, new THREE.Vector3(dropoff.x, 0, dropoff.z), at)).toBe(true);

  // The first leg still reflects the original choice when leaving the hearth.
  const corner = map.zones[route === "gentle" ? "moka-route-gentle" : "moka-route-shortcut"];
  expect(village.auto.path.some((p: THREE.Vector3) => Math.hypot(p.x - corner.x, p.z - corner.z) <= .85)).toBe(true);

  // Crossing the last fork on foot and then tapping the recipient must not
  // send the child all the way back to the hearth, even after tapping twice.
  for (const target of [id, "v1j2"]) {
    village.player.position.set(11.2, 0, 7.12);
    village.interactTarget(target);
    expect(village.auto.id).toBe(id);
    const points = village.auto.path as THREE.Vector3[];
    expect(Math.min(...points.map(p => p.z))).toBeGreaterThan(5);
    const last = points.at(-1)!;
    expect(village.visible(id, new THREE.Vector3(dropoff.x, 0, dropoff.z), last)).toBe(true);
  }
});
