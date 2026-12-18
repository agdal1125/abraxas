import { expect, it } from "vitest";
import * as THREE from "three";
import { Village } from "./village";
import { measureQuiet } from "../ui/sfx";
import { Sanctuary } from "./sanctuary";
import { Demi } from "./demi";
import { walkable } from "../core/world/move";
import map from "../../../content/world/village.json";

it("leads with Demi, stays clear of village colliders and settles by each opening landmark", async () => {
  const village = Object.assign(Object.create(Village.prototype), {
    player: new THREE.Group(), postman: new THREE.Group(), demi: new Demi(map.spawn),
    cameraTarget: new THREE.Vector3(), cameraVelocity: new THREE.Vector3(), colliders: [], colliderOwners: [],
  });
  const player = village.player.position, dog = village.demi.object.position;
  for (const prop of [...map.props, ...map.actors]) {
    if (!/^(moka|lumi|echo|or)-/.test(prop.id)) village.addColliders(prop);
  }
  village.colliders.push(...new Sanctuary(new THREE.Scene(), () => 0, map.props).colliders);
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

it("stays neutral while a choice is saving without a choices box", () => {
  const village = Object.assign(Object.create(Village.prototype), { demi: { finishSit: () => {} } });
  village.setChoicesTop(126);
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
    updateCamera: () => cuts++, blobs: { add: () => {} },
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
  marker.visible = false;
  expect(village.hitTargetAt(410, 60)).toBe("flowers");
  village.setAvailable([]);
  expect(village.hitTargetAt(410, 60)).toBe("flowers");
});

it("uses the exact prop marker for directions and taps, never the optional stand", () => {
  const camera = new THREE.OrthographicCamera(-2, 2, 1, -1, .1, 10);
  camera.position.z = 5; camera.updateMatrixWorld();
  const propMarker = new THREE.Sprite();
  const village = Object.assign(Object.create(Village.prototype), {
    camera, ready: true, enabled: true, actors: new Map(), propMarker,
    props: new Map([["lumi-board", { x: 0, z: 0 }], ["lumi-rest", { x: 1, z: 0 }]]),
    propObjects: new Map(), collidersOf: () => [],
    renderer: { domElement: { getBoundingClientRect: () => ({ left: 10, top: 20, width: 800, height: 400 }) } },
  });
  village.setAvailable(["lumi-board", "lumi-rest"], "lumi-board");
  propMarker.position.y = .8; propMarker.visible = true;
  expect(village.targetScreenPos("lumi-board").y).toBeCloseTo(60);
  expect(village.targetScreenPos("lumi-rest")).toMatchObject({ x: 610, y: 220 });
  expect(village.hitTargetAt(433, 60)).toBe("lumi-board");
  village.setAvailable(["lumi-rest"], null);
  expect(propMarker.visible).toBe(false);
  expect(village.hitTargetAt(433, 60)).not.toBe("lumi-board");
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
