import { expect, it, vi } from "vitest";
import { TurnFigure } from "./turn-figure";
import * as THREE from "three";
import { Demi, flankSpot } from "./demi";

it("clears a half-closed blink even when Demi no longer ticks during a choice", () => {
  const demi = new Demi({ x: 0, z: 0 });
  const pose = vi.spyOn(TurnFigure.prototype, "update");
  try {
    demi.setMode("sit", { x: 0, z: 0 });
    demi.holdForChoice();
    expect(pose).toHaveBeenCalledWith(0, true);
  } finally { pose.mockRestore(); }
});

it("keeps a stationary pose during sit and gate modes", () => {
  const demi = new Demi({ x: 0, z: 0 });
  demi.setMode("sit", { x: 0, z: 0 });
  const before = demi.object.rotation.y;
  demi.update({ x: 1, z: 0 }, 1);
  expect(demi.object.rotation.y).toBe(before);
  expect(demi.object.position.x).toBe(0);
  demi.setMode("gate", { x: 1, z: 0 });
  demi.update({ x: 2, z: 0 }, 1);
  expect(demi.object.position.x).toBe(0);
});

it("follows recorded corners and resets after a teleport", () => {
  const demi = new Demi({ x: 0, z: 0 });
  demi.setMode("follow", { x: 0, z: 0 });
  for (let i = 1; i <= 10; i++) demi.update({ x: i / 10, z: 0 }, .1);
  for (let i = 1; i <= 10; i++) demi.update({ x: 1, z: i / 10 }, .1);
  expect(demi.object.position.x).toBeLessThanOrEqual(1);
  demi.reset({ x: 10, z: 10 });
  expect(demi.object.position.x).toBe(10);
  expect(demi.object.position.z).toBe(10);
});

it("stays put while held and comes back to following when released", () => {
  const demi = new Demi({ x: 0, z: 0 });
  demi.setMode("follow", { x: 0, z: 0 });
  demi.hold("pet");
  for (let i = 1; i <= 10; i++) demi.update({ x: i / 10, z: 0 }, .1);
  expect(demi.object.position.x).toBe(0);
  demi.release({ x: 1, z: 0 });
  for (let i = 1; i <= 10; i++) demi.update({ x: 1 + i / 10, z: 0 }, .1);
  expect(demi.object.position.x).toBeGreaterThan(0);
});

it("hides the petting starlight mote immediately on release", () => {
  const demi = new Demi({ x: 0, z: 0 });
  const spark = demi.object.children.find(child => child.renderOrder === 10)!;
  demi.hold("pet");
  demi.update({ x: 0, z: 0 }, .1);
  expect(spark.visible).toBe(true);
  demi.release({ x: 0, z: 0 });
  expect(spark.visible).toBe(false);
  demi.update({ x: 0, z: 0 }, .1);
  expect(spark.visible).toBe(false);
});

it("turns a single solid puppy mesh with the owner and its shadow", () => {
  const demi = new Demi({ x: 0, z: 0 });
  const pups: THREE.Mesh[] = [];
  demi.object.traverse(child => { if (child instanceof THREE.Mesh && child.name === "sculpt-demi") pups.push(child); });
  expect(pups).toHaveLength(1);
  expect(pups[0]!.castShadow).toBe(true);
  demi.setMode("follow", { x: 0, z: 0 });
  demi.object.rotation.y = 1.3;
  demi.update({ x: 0, z: 0 }, .1);
  const yaw = () => new THREE.Euler().setFromQuaternion(pups[0]!.getWorldQuaternion(new THREE.Quaternion()), "YXZ").y;
  expect(yaw()).toBeCloseTo(1.3, 5);
  demi.object.rotation.y = -.65;
  demi.update({ x: 0, z: 0 }, 1 / 30);
  expect(yaw()).toBeLessThan(1.3);
  expect(yaw()).toBeGreaterThan(-.65);
});

it("uses follow hysteresis (0.50 start / 0.36 stop) without flickering walk/idle or heading", () => {
  const demi = new Demi({ x: 0, z: 0 });
  demi.setMode("follow", { x: 0, z: 0 });
  // Advance player up to 0.44 (< 0.50 start threshold): Demi waits in place.
  for (let i = 1; i <= 11; i++) demi.update({ x: i * .04, z: 0 }, .05);
  expect(demi.object.position.x).toBe(0);

  // Advance player past 0.50: Demi starts following and continues past 0.45 down toward 0.36.
  demi.update({ x: .52, z: 0 }, .05);
  const afterStart = demi.object.position.x;
  expect(afterStart).toBeGreaterThan(0);

  // Walk steadily until Demi closes within 0.36, checking it never alternates stop/go mid-approach.
  // Eight frames stay short of the 0.35 s rest after which Demi steps aside (tested below).
  let stoppedAt = -1;
  for (let i = 0; i < 8; i++) {
    const before = demi.object.position.x;
    demi.update({ x: .52, z: 0 }, .05);
    const moved = demi.object.position.x - before > 1e-4;
    if (!moved && stoppedAt === -1) stoppedAt = .52 - demi.object.position.x;
    if (stoppedAt !== -1) expect(moved).toBe(false);
  }
  expect(stoppedAt).toBeLessThanOrEqual(.36 + 1e-6);

  // Tiny movement noise < 0.005 does not snap heading.
  const headingBefore = demi.object.rotation.y;
  demi.walkTo({ x: demi.object.position.x, z: demi.object.position.z + .002 });
  expect(demi.object.rotation.y).toBe(headingBefore);
});

it.each([20, 30, 60])("brakes before the puppy reaches the player's heels at %i Hz", hz => {
  const player = { x: 0, z: 0 }, demi = new Demi(player);
  demi.setMode("follow", player);
  // Follow a trail with no open side until the player stops.
  for (let i = 0; i < hz; i++) {
    player.x += 1.4 / hz;
    demi.update(player, 1 / hz);
  }
  for (let i = 0; i < hz; i++) {
    demi.update(player, 1 / hz, () => false);
    expect(player.x - demi.object.position.x).toBeGreaterThanOrEqual(.349);
  }
  expect(player.x - demi.object.position.x).toBeLessThanOrEqual(.36);
});

// Camera depth: larger means nearer the camera on the +x+z diagonal.
const depth = (p: { x: number; z: number }) => (p.x + p.z) * Math.SQRT1_2;
const across = (p: { x: number; z: number }) => (p.x - p.z) * Math.SQRT1_2;

it.each([20, 30, 60])("keeps the puppy clear on a reversal at %i Hz and settles without stepping in place", hz => {
  const demi = new Demi({ x: 0, z: 0 });
  const dt = 1 / hz, clear = () => true;
  for (let k = 0; k < 8; k++) {
    const a = k * Math.PI / 4, player = { x: 0, z: 0 };
    demi.reset(flankSpot(player, -1));
    demi.setMode("sit", player); demi.setMode("follow", player);
    for (let i = 0; i < 2 * hz; i++) {
      const before = demi.object.position.clone(), step = dt * 1.4 * (i < hz ? 1 : -1);
      player.x += Math.sin(a) * step; player.z += Math.cos(a) * step;
      demi.update(player, dt, clear);
      expect(before.distanceTo(demi.object.position)).toBeLessThanOrEqual(1.4 * dt + 1e-6);
      expect(Math.abs(across(demi.object.position) - across(player))).toBeGreaterThan(.30);
    }
    for (let i = 0; i < 2 * hz; i++) demi.update(player, dt, clear);
    const rest = demi.object.position.clone();
    demi.update(player, dt, clear);
    expect(demi.object.position).toEqual(rest);
  }
});

it("leaves a return trail for an open flank before reaching the basket", () => {
  const player = { x: 0, z: 0 }, demi = new Demi(player);
  demi.playerCarrying = true;
  demi.setMode("follow", player);
  for (let i = 0; i < 20; i++) {
    player.x += .07;
    demi.update(player, .05);
  }
  for (let i = 0; i < 30; i++) {
    demi.update(player, .05, () => true);
    const { x, z } = demi.object.position;
    expect(Math.hypot(x - player.x, z - player.z)).toBeGreaterThan(.5);
  }
  expect(Math.abs(across(demi.object.position) - across(player))).toBeCloseTo(.76);
});

it("makes room for a carried basket on both headings, but stays inside a narrow aisle", () => {
  const player = { x: 0, z: 0 }, demi = new Demi(flankSpot(player, -1));
  demi.playerCarrying = true;
  demi.setMode("follow", player);
  demi.reset(player, () => true);
  for (let i = 0; i < 90; i++) {
    const step = i < 30 ? -.032 : i < 60 ? .032 : 0;
    player.x += step; player.z -= step;
    demi.update(player, 1 / 30, () => true);
    expect(across(player) - across(demi.object.position)).toBeGreaterThan(.64);
  }
  demi.reset(player, (_, p) => Math.abs(across(p)) < .5);
  expect(Math.abs(across(demi.object.position))).toBeCloseTo(.42);
});

it("waits by the stall when the basket has room, then catches up as the aisle opens", () => {
  const player = { x: 0, z: 0 }, demi = new Demi(flankSpot(player, -1));
  demi.playerCarrying = true;
  demi.setMode("follow", player);
  demi.reset(player, () => true);
  const start = demi.object.position.clone();
  for (let i = 0; i < 6; i++) {
    player.x += .025; player.z += .025;
    demi.update(player, 1 / 30, (_, p, wide) => Math.abs(across(p)) < (wide ? .58 : .8));
    expect(demi.object.position).toEqual(start);
  }
  for (let i = 0; i < 24; i++) {
    player.x += .025; player.z += .025;
    demi.update(player, 1 / 30, () => true);
  }
  expect(demi.object.position.x).toBeGreaterThan(start.x + .5);
});

it("steps to the player's screen side, a little behind, once the player has stood still", () => {
  const demi = new Demi({ x: 0, z: 0 });
  demi.setMode("follow", { x: 0, z: 0 });
  // Walk away from the camera, then stop: following alone leaves Demi between the camera and the player.
  for (let i = 1; i <= 20; i++) demi.update({ x: -i * .05, z: -i * .05 }, .05);
  const player = { x: -1, z: -1 };
  expect(depth({ x: demi.object.position.x, z: demi.object.position.z })).toBeGreaterThan(depth(player));
  for (let i = 0; i < 100; i++) demi.update(player, .05);
  const at = { x: demi.object.position.x, z: demi.object.position.z };
  expect(Math.abs(across(at) - across(player))).toBeCloseTo(.42, 2);
  expect(depth(at)).toBeLessThan(depth(player));
  // Arrived and still: it no longer walks.
  const before = { ...at };
  demi.update(player, .05);
  expect(demi.object.position.x).toBeCloseTo(before.x, 6);
  expect(demi.object.position.z).toBeCloseTo(before.z, 6);
});

it.each([[-1, .24], [1, -.2]] as const)("finds a clear seat on side %i at depth %f in a narrow aisle", (side, depth) => {
  const player = { x: 0, z: 0 }, speaker = { x: .65, z: -.2 };
  const demi = new Demi(player), seat = flankSpot(player, side, depth);
  demi.restBeside(player, 0, (_a, b) => Math.hypot(b.x - seat.x, b.z - seat.z) < .01, speaker);
  expect(demi.object.position.x).toBeCloseTo(seat.x);
  expect(demi.object.position.z).toBeCloseTo(seat.z);
});

it("keeps the side it is on and takes the other side only when its own is blocked", () => {
  const player = { x: 0, z: 0 };
  const settle = (start: { x: number; z: number }, clear?: (a: { x: number; z: number }, b: { x: number; z: number }) => boolean) => {
    const demi = new Demi(start);
    demi.setMode("follow", player);
    for (let i = 0; i < 60; i++) demi.update(player, .05, clear);
    return { x: demi.object.position.x, z: demi.object.position.z };
  };
  const left = flankSpot(player, -1), right = flankSpot(player, 1);
  const fromLeft = settle({ x: -.2, z: .2 });
  expect(fromLeft.x).toBeCloseTo(left.x, 2); expect(fromLeft.z).toBeCloseTo(left.z, 2);
  const blockedLeft = settle({ x: -.2, z: .2 }, (_a, b) => Math.hypot(b.x - left.x, b.z - left.z) > .01);
  expect(blockedLeft.x).toBeCloseTo(right.x, 2); expect(blockedLeft.z).toBeCloseTo(right.z, 2);
  const nowhere = settle({ x: -.2, z: .2 }, () => false);
  expect(nowhere.x).toBeCloseTo(-.2, 6); expect(nowhere.z).toBeCloseTo(.2, 6);
});
