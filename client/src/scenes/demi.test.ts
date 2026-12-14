import { expect, it, vi } from "vitest";
import * as THREE from "three";
import { Demi, flankSpot } from "./demi";

it("waits for the puppy painting instead of opening with an invisible companion", async () => {
  const missing = new Error("missing puppy");
  const load = vi.spyOn(THREE.TextureLoader.prototype, "loadAsync").mockRejectedValueOnce(missing);
  vi.stubGlobal("document", {});
  try {
    const demi = new Demi({ x: 0, z: 0 });
    await expect(demi.ready).rejects.toBe(missing);
    expect(load).toHaveBeenCalledOnce();
  } finally {
    load.mockRestore();
    vi.unstubAllGlobals();
  }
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

it("draws the white puppy as one painted card that keeps facing the camera", () => {
  const demi = new Demi({ x: 0, z: 0 });
  const cards: THREE.Mesh[] = [];
  demi.object.traverse(child => { if (child instanceof THREE.Mesh && child.name === "sprite-demi") cards.push(child); });
  expect(cards).toHaveLength(1);
  demi.setMode("follow", { x: 0, z: 0 });
  demi.object.rotation.y = 1.3;
  demi.update({ x: 0, z: 0 }, .1);
  // The card's world yaw is the camera's (+x+z diagonal) whatever way Demi faces.
  const yaw = new THREE.Euler().setFromQuaternion(cards[0]!.getWorldQuaternion(new THREE.Quaternion()), "YXZ").y;
  expect(yaw).toBeCloseTo(Math.PI / 4, 5);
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

// Camera depth: larger means nearer the camera on the +x+z diagonal.
const depth = (p: { x: number; z: number }) => (p.x + p.z) * Math.SQRT1_2;
const across = (p: { x: number; z: number }) => (p.x - p.z) * Math.SQRT1_2;

it("keeps the puppy in sight on a vertical walk and rejoins the trail at a narrow crossing", () => {
  const start = { x: 0, z: 0 }, demi = new Demi(start);
  demi.setMode("follow", start);
  const clear = (_a: typeof start, b: typeof start) => b.x + b.z > -5 || Math.abs(b.x - b.z) < .01;
  for (let i = 1; i <= 160; i++) {
    const player = { x: -.032 * i, z: -.032 * i };
    const old = demi.object.position.clone();
    demi.update(player, .032, clear);
    const p = demi.object.position;
    expect(p.distanceTo(old)).toBeLessThan(.062);
    if (i >= 44 && i <= 76) expect(Math.abs(p.x - p.z) * Math.SQRT1_2).toBeCloseTo(.39, 1);
    if (i >= 131) expect(p.x).toBeCloseTo(p.z, 3);
    expect(Math.hypot(p.x - player.x, p.z - player.z)).toBeLessThan(1.26);
  }
});

it("settles beside the player in the same beat at 20 to 240 Hz", () => {
  const player = { x: 0, z: 0 };
  const target = flankSpot(player, 1);
  let peak = 0;
  const seconds = [20, 30, 60, 120, 240].map(hz => {
    const demi = new Demi(player);
    demi.setMode("follow", player);
    const before = demi.object.position.clone();
    for (let i = 1; i <= hz * 2; i++) {
      before.copy(demi.object.position);
      demi.update(player, 1 / hz);
      const { position } = demi.object;
      peak = Math.max(peak, position.distanceTo(before) * hz);
      if (Math.hypot(position.x - target.x, position.z - target.z) < 1e-6) return i / hz;
    }
    return Infinity;
  });
  expect(peak).toBeLessThan(.91);
  expect(Math.max(...seconds)).toBeLessThan(1.25);
  expect(Math.max(...seconds) - Math.min(...seconds)).toBeLessThan(.08);
});

it("turns the seated puppy's face toward the child from either side", () => {
  const player = { x: 0, z: 0 };
  for (const side of [-1, 1] as const) {
    const demi = new Demi(flankSpot(player, side));
    demi.setMode("follow", player);
    for (let i = 0; i < 150; i++) demi.update(player, 1 / 60);
    const turn = demi.object.rotation.y - Math.PI / 4;
    expect(Math.sign(turn)).toBe(-side);
    expect(Math.abs(turn)).toBeLessThan(Math.PI / 3);
    expect(demi.figure.seated).toBe(true);
  }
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

it("settles onto the sixth row only after a stop and steps out of it when leading", () => {
  const start = { x: 0, z: 0 }, demi = new Demi(start);
  const card = demi.object.getObjectByName("sprite-demi") as THREE.Mesh;
  const row = () => Math.round((1 - card.geometry.getAttribute("uv").getY(0)) * 6);
  demi.setMode("sit", start);
  demi.update(start, .18);
  expect(row()).toBe(0);
  demi.update(start, .14);
  expect(row()).toBe(5);
  demi.setMode("lead", start);
  demi.walkTo({ x: .05, z: .04 });
  demi.update(start, 1 / 30);
  expect(row()).toBeGreaterThan(0);
  expect(row()).toBeLessThan(5);
  demi.update(start, .1);
  expect(row()).toBe(0);
});
