import * as THREE from "three";
import { expect, it, vi } from "vitest";
import { data } from "../content";
import { constellation } from "../core/constellation";
import { HOME_BEATS, Homeward, homewardPose, shoreMarks, waterline } from "./homeward";

it("Demi leads, looks back, then sits, with each paw and foot on its own mark", () => {
  const marks = shoreMarks();
  expect(marks.length / 4).toBe(23);
  for (let i = 0; i < marks.length; i += 4) {
    const [x, z, time, dog] = marks.slice(i, i + 4) as [number, number, number, number];
    expect(homewardPose(time)[dog ? "dog" : "child"]).toBeCloseTo(x, 4);
    expect(Math.abs(z - waterline(x))).toBeCloseTo(.073, 5);
  }
  expect(homewardPose(HOME_BEATS[1]).dogYaw).toBeLessThan(0);
  expect(homewardPose(HOME_BEATS[3]).childYaw).toBeGreaterThan(Math.PI);
  expect(homewardPose(HOME_BEATS[5]).sitting).toBe(true);
  for (let t = 0; t < HOME_BEATS[5]; t += 1 / 30) {
    const cast = homewardPose(t);
    expect(cast.dog - cast.child).toBeGreaterThan(.4);
  }
});

it("the water reflects all the player's stars and the same animated mesh, even after a fast advance", () => {
  const sky = constellation([...data.items, ...data.tiebreakers].map(({ id }) => ({ id, pick: "a" })), data)!;
  const stage = new Homeward(sky);
  const stars = stage.scene.children.find(c => c instanceof THREE.Points) as THREE.Points;
  expect(stars.geometry.getAttribute("position").count).toBe(2 * sky.stars.length);
  const dog = stage.scene.getObjectByName("return-demi")!;
  const reflection = stage.scene.getObjectByName("reflection-demi") as THREE.Mesh;
  expect(reflection.geometry).toBe((dog.getObjectByName("sprite-demi") as THREE.Mesh).geometry);
  const disposed = vi.fn();
  reflection.geometry.addEventListener("dispose", disposed);
  stage.cue(5);
  stage.pose(.1, false, 1280, 720);
  expect(dog.position.x).toBeLessThan(.6);
  stage.pose(.1, true, 844, 390);
  expect(dog.position.x).toBeCloseTo(homewardPose(HOME_BEATS[5]).dog);
  const pose = dog.position.clone();
  stage.cue(1);
  stage.pose(.1, true, 640, 320);
  expect(dog.position).toEqual(pose);
  stage.dispose();
  expect(disposed).toHaveBeenCalledTimes(1);
  expect(stage.scene.children).toHaveLength(0);
});


it.each([12, 60, 144])("allows one reunion after the last pawprint at %i fps", fps => {
  const sky = constellation([...data.items, ...data.tiebreakers].map(({ id }) => ({ id, pick: "b" })), data)!;
  const stage = new Homeward(sky);
  const demi = stage.scene.getObjectByName("return-demi")!;
  const child = stage.scene.getObjectByName("return-player")!;
  stage.cue(5);
  stage.pose(.01, false, 844, 390);
  expect(stage.greet()).toBe(false);
  expect(stage.puppyPoint()).toBeNull();
  for (let f = 0; f < 7 * fps; f++) stage.pose(1 / fps, false, 844, 390);
  const hit = stage.puppyPoint()!;
  expect(hit.x).toBeGreaterThan(55);
  expect(hit.x).toBeLessThan(72);
  expect(hit.y).toBeGreaterThan(36);
  expect(hit.y).toBeLessThan(61);
  expect(stage.greet()).toBe(true);
  expect(stage.puppyPoint()).toBeNull();
  for (let f = 0; f < fps * 3; f++) {
    const previous = demi.position.x;
    stage.pose(1 / fps, false, 844, 390);
    expect(previous - demi.position.x).toBeLessThanOrEqual(1 / fps);
    expect(demi.position.x).toBeLessThanOrEqual(previous);
    expect(demi.position.x - child.position.x).toBeGreaterThan(.29);
    expect(demi.position.z).toBeCloseTo(waterline(demi.position.x));
  }
  expect(demi.position.x - child.position.x).toBeLessThan(.34);
  expect(stage.greet()).toBe(false);
  stage.dispose();
});

it("keeps the same destination without a running animation with reduced motion", () => {
  const sky = constellation([...data.items, ...data.tiebreakers].map(({ id }) => ({ id, pick: "a" })), data)!;
  const stage = new Homeward(sky);
  stage.cue(5);
  stage.pose(0, true, 740, 360);
  expect(stage.greet()).toBe(true);
  stage.pose(0, true, 740, 360);
  const demi = stage.scene.getObjectByName("return-demi")!;
  expect(demi.position.x).toBeCloseTo(homewardPose(HOME_BEATS[5], 3).dog);
  expect(stage.puppyPoint()).toBeNull();
  stage.dispose();
});
