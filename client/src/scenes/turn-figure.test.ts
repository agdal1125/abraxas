import { type BufferAttribute, Camera, Group, Raycaster, Scene, type WebGLRenderer } from "three";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { angleBetween } from "./motion";
import { sculptActor } from "./turn-figures";
import { TurnFigure } from "./turn-figure";
import { firstBell } from "./turn-tors";
import { SPRITES } from "./sprite-figure";

function actor(key: string) {
  const parent = new Group(), figure = new TurnFigure(key);
  parent.add(figure.object);
  const face = (angle: number, dt: number, quiet = false) => {
    parent.rotation.y = angle;
    figure.update(dt, quiet);
    return parent.rotation.y + figure.object.rotation.y;
  };
  return { figure, face };
}

it("holds cargo between both hands through a stride and restores the resting arms", () => {
  const { figure, face } = actor("player");
  const p = figure.mesh.geometry.getAttribute("position"), n = figure.mesh.geometry.getAttribute("normal");
  const arms = sculptActor("player").limbs.filter(part => part.motion === "arm");
  expect(arms).toHaveLength(2);
  const grip = () => arms.map(({ start, end }) => Array.from(p.array.slice(start * 3, end * 3)));
  const bind = grip();
  figure.carry(true);
  const pose = grip();
  for (const [i, arm] of arms.entries()) {
    expect(p.getZ(arm.start)).toBeGreaterThan(.17);
    expect(Math.abs(p.getX(arm.start))).toBeLessThan(.13);
    expect(Math.hypot(n.getX(arm.start), n.getY(arm.start), n.getZ(arm.start))).toBeCloseTo(1);
    expect(pose[i]).not.toEqual(bind[i]);
    // The hand moves, but both shoulder seams must stay under the mantle at rest and through a stride.
    const shoulder = Array.from({ length: arm.end - arm.start }, (_, j) => j).filter(j => bind[i]![j * 3 + 1]! >= .28);
    expect(shoulder.length).toBeGreaterThan(0);
    for (const j of shoulder) {
      expect(pose[i]!.slice(j * 3, j * 3 + 3)).toEqual(bind[i]!.slice(j * 3, j * 3 + 3));
    }
  }
  figure.play("walk"); figure.advanceStride(.044); face(0, .04);
  expect(grip()).toEqual(pose);
  figure.carry(false);
  expect(grip()).toEqual(bind);
});

it("lifts the old bell once, then restores the arm, grip and surface normals", () => {
  const { figure } = actor("char-d"), bell = firstBell(), grip = bell.position.clone();
  const p = figure.mesh.geometry.getAttribute("position"), n = figure.mesh.geometry.getAttribute("normal");
  const before = p.array.slice(), normals = n.array.slice();
  figure.present(bell, true);
  expect(bell.parent).toBe(figure.mesh);
  const { index, drawRange } = figure.mesh.geometry;
  expect(drawRange.count).toBeGreaterThan(0);
  expect(drawRange.count).toBeLessThan(index!.count);
  expect(bell.position.y).toBeGreaterThan(grip.y + .1);
  const raised = bell.position.clone();
  figure.present(bell, true);
  expect(bell.position).toEqual(raised);
  expect(p.array.some((value, i) => value !== before[i])).toBe(true);
  expect(n.array.some((value, i) => value !== normals[i])).toBe(true);
  figure.present(bell, false);
  expect(bell.parent).toBeNull();
  expect(drawRange.count).toBe(Infinity);
  expect(bell.position.distanceTo(grip)).toBeLessThan(1e-6);
  expect(p.array.every((value, i) => value === before[i])).toBe(true);
  expect(n.array.every((value, i) => value === normals[i])).toBe(true);
});

describe.each(Object.keys(SPRITES))("%s body", key => {
  it("rests on the floor except for the hovering spirits", () => {
    const { mesh } = actor(key).figure;
    mesh.geometry.computeBoundingBox();
    const floor = mesh.geometry.boundingBox!.min.y;
    if (key === "resident-postman" || key === "resident-villager-b") expect(floor).toBeGreaterThan(0);
    else expect(floor).toBeCloseTo(0, 5);
  });

  it("does not bounce or sway during speech when the textured body is unavailable", () => {
    const { figure } = actor(key);
    figure.play("talk");
    const mesh = figure.mesh;
    for (let i = 0; i < 180; i++) {
      figure.update(1 / 30);
      expect(mesh.rotation.z).toBe(0);
      expect(Math.abs(mesh.scale.y - 1)).toBeLessThan(.003);
      expect(mesh.position.y).toBeLessThanOrEqual(key === "resident-postman" || key === "resident-villager-b" ? .012 : 0);
    }
  });

  it.each([30, 60])("tracks both slow arcs without dropped poses at %i fps", fps => {
    const { face, figure } = actor(key);
    for (const sign of [1, -1]) {
      let previous = face(0, 1 / fps);
      for (let i = 1; i <= 8 * fps; i++) {
        const angle = i * sign * Math.PI / (4 * fps), pose = face(angle, 1 / fps);
        expect(angleBetween(previous, pose)).toBeCloseTo(sign * Math.PI / (4 * fps), 6);
        previous = pose;
      }
    }
    const pigment = figure.mesh.geometry.getAttribute("pigment");
    expect(pigment.array.every(value => Number.isFinite(value) && value >= 0)).toBe(true);
    // Signed lid offsets are biased by .5. A missing bias would move the eye across the head.
    const position = figure.mesh.geometry.getAttribute("position");
    let leftLid = 0, rightLid = 0;
    for (let i = 0; i < pigment.count; i++) {
      const kind = pigment.getW(i);
      if (kind === 21.25 || kind === 23.25 || (kind >= 25.0625 && kind <= 25.125)) {
        const travel = Math.abs(pigment.getZ(i) - .5);
        if (position.getX(i) < 0) leftLid = Math.max(leftLid, travel);
        else rightLid = Math.max(rightLid, travel);
      }
    }
    expect(Math.max(leftLid, rightLid)).toBeLessThan(.08);
    if (["char-a", "char-d", "resident-postman", "resident-stage", "resident-tasting",
      "resident-books", "resident-fisher", "resident-merchant"].includes(key)) {
      expect(Math.min(leftLid, rightLid)).toBeGreaterThan(0);
    }
    expect(figure.mesh.geometry.getAttribute("normal").array.every(Number.isFinite)).toBe(true);
    expect(figure.mesh.castShadow).toBe(true);
    const access = figure.mesh.geometry.getAttribute("access");
    expect(access.normalized).toBe(true);
    expect(access.count).toBe(pigment.count);
    expect(Math.min(...access.array)).toBeLessThan(155);
    expect(Math.max(...access.array)).toBeGreaterThan(249);
    expect(figure.mesh.geometry.index!.count / 3).toBeLessThanOrEqual(10_000);
    expect(position.array.every(Number.isFinite)).toBe(true);
  });

  it("turns through profile, takes the short arc and responds to a reversal immediately", () => {
    const { face } = actor(key), dt = 1 / 30;
    face(0, dt);
    const views = Array.from({ length: 12 }, () => face(Math.PI, dt));
    expect(views.some(yaw => Math.abs(yaw - Math.PI / 2) < Math.PI / 8)).toBe(true);
    expect(views[11]).toBeCloseTo(Math.PI, 5);
    const a = face(Math.PI - .02, dt), b = face(-Math.PI + .02, dt);
    expect(angleBetween(a, b)).toBeCloseTo(.04, 6);
    const turning = face(-Math.PI / 2, dt);
    expect(angleBetween(turning, face(Math.PI, dt))).toBeLessThan(0);
  });

  it("does not flip across a view boundary or overshoot a stopped turn", () => {
    const { face } = actor(key);
    const dt = 1 / 30;
    for (let i = -4; i < 4; i++) {
      const edge = (i + .5) * Math.PI / 4;
      for (let j = 0; j < 8; j++) face(edge, dt);
      const left = face(edge - .015, dt), right = face(edge + .015, dt);
      expect(angleBetween(left, right)).toBeCloseTo(.03, 6);
      expect(face(edge - .015, dt)).toBeCloseTo(left, 6);
    }
    for (let i = 0; i < 15; i++) face(0, dt);
    const first = face(Math.PI / 2, dt);
    expect(first).toBeGreaterThan(0);
    expect(face(-Math.PI / 2, dt)).toBeLessThan(first);
    for (let i = 0; i < 15; i++) face(0, dt);
    expect(face(0, dt)).toBeCloseTo(0, 6);
  });

  it("freezes the body and tail during a choice and honors reduced motion", () => {
    const { face, figure } = actor(key);
    const pos = figure.mesh.geometry.getAttribute("position");
    const rest = pos.array.slice();
    const paint = figure.mesh.geometry.getAttribute("restPoint");
    figure.play("walk"); figure.advanceStride(.037); face(0, .033);
    const walk = pos.array.slice(), scale = figure.mesh.scale.y;
    expect(walk).not.toEqual(rest);
    expect(paint.array).toEqual(rest);
    expect(face(Math.PI, 1, true)).toBeCloseTo(0);
    expect(figure.mesh.scale.y).toBe(scale);
    expect(pos.array).toEqual(walk);
    vi.stubGlobal("window", { matchMedia: () => ({ matches: true }) });
    onTestFinished(() => { vi.unstubAllGlobals(); });
    expect(face(Math.PI, .001)).toBeCloseTo(Math.PI);
    expect(pos.array).toEqual(rest);
    expect(figure.mesh.scale.y).toBe(1);
    expect(figure.mesh.position.y).toBe(0);
  });
});

it("retains pending motion while off camera without duplicating limb ranges", () => {
  const { figure } = actor("char-c");
  const position = figure.mesh.geometry.getAttribute("position") as BufferAttribute;
  const rest = position.array.slice();
  figure.play("walk");
  for (let i = 0; i < 90; i++) {
    figure.advanceStride(.047);
    figure.update(1 / 30);
  }
  const queued = position.updateRanges;
  const moved = position.array.map((v, i) => Number(v !== rest[i]));
  expect(queued.length).toBeGreaterThan(0);
  expect(queued.reduce((n, r) => n + r.count, 0)).toBeLessThan(rest.length);
  expect(moved.some(Boolean)).toBe(true);
  for (const { start, count } of queued) moved.fill(0, start, start + count);
  expect(moved.some(Boolean)).toBe(false);
});

it("uploads both full buffers when Demi stands and starts walking before the next draw", () => {
  const { figure } = actor("demi");
  figure.setSeat(1);
  for (const key of ["position", "normal"]) (figure.mesh.geometry.getAttribute(key) as BufferAttribute).clearUpdateRanges();
  figure.play("walk");
  figure.advanceStride(.03);
  figure.update(.016);
  for (const key of ["position", "normal"]) {
    const attr = figure.mesh.geometry.getAttribute(key) as BufferAttribute;
    expect(attr.updateRanges).toEqual([{ start: 0, count: attr.array.length }]);
  }
});

it("tilts the hood around the collar with the paint and feet anchored", () => {
  const random = vi.spyOn(Math, "random").mockReturnValue(.13);
  onTestFinished(() => { random.mockRestore(); });
  const { face, figure } = actor("player");
  const geometry = figure.mesh.geometry;
  const rest = geometry.getAttribute("restPoint"), pos = geometry.getAttribute("position");
  const normal = geometry.getAttribute("normal");
  let peak = 0, foot = 0;
  for (let i = 1; i < pos.count; i++) {
    if (pos.getY(i) > pos.getY(peak)) peak = i;
    if (pos.getY(i) < pos.getY(foot)) foot = i;
  }
  const radius = Math.hypot(rest.getX(peak), rest.getY(peak) - .383);
  face(0, .016);
  expect(Math.abs(pos.getX(peak) - rest.getX(peak))).toBeGreaterThan(.01);
  expect(Math.hypot(pos.getX(peak), pos.getY(peak) - .383)).toBeCloseTo(radius, 6);
  expect(Math.hypot(normal.getX(peak), normal.getY(peak), normal.getZ(peak))).toBeCloseTo(1, 6);
  expect(pos.getY(foot)).toBe(rest.getY(foot));
  const tilted = pos.getX(peak);
  face(0, 1, true);
  expect(pos.getX(peak)).toBe(tilted);
});

it("keeps blinks independent across shared materials and opens both eyes for choices and reduced motion", () => {
  const random = vi.spyOn(Math, "random").mockReturnValue(.32);
  onTestFinished(() => { random.mockRestore(); vi.unstubAllGlobals(); });
  const first = actor("char-b"), second = actor("player");
  const sample = ({ mesh }: TurnFigure) => {
    mesh.onBeforeRender({} as WebGLRenderer, new Scene(), new Camera(), mesh.geometry, mesh.material, new Group());
    return mesh.material.uniforms.uBlink!.value as number;
  };
  first.face(0, 0);
  second.face(0, .3);
  expect(sample(first.figure)).toBeCloseTo(1);
  expect(sample(second.figure)).toBe(0);
  expect(sample(first.figure)).toBeCloseTo(1);
  first.face(0, .1, true);
  expect(sample(first.figure)).toBe(0);
  first.face(0, .06);
  expect(sample(first.figure)).toBeGreaterThan(0);
  expect(sample(first.figure)).toBeLessThan(1);
  vi.stubGlobal("window", { matchMedia: () => ({ matches: true }) });
  first.face(0, .01);
  expect(sample(first.figure)).toBe(0);
});

it("keeps the open end of Demi's tail inside the haunches throughout sitting", () => {
  const { figure } = actor("demi"), { mesh } = figure;
  const { start } = sculptActor("demi").limbs.find(part => part.motion === "wag")!;
  const pos = mesh.geometry.getAttribute("position"), paint = mesh.geometry.getAttribute("pigment");
  const ray = new Raycaster();
  ray.ray.direction.set(0, 0, 1);
  for (let step = 0; step <= 10; step++) {
    figure.setSeat(step / 10);
    // Trace from behind the dog through every vertex of the first ring.
    for (let i = start; i < start + 19; i++) {
      ray.ray.origin.set(pos.getX(i), pos.getY(i), -1);
      const rump = ray.intersectObject(mesh, false).find(hit => paint.getW(hit.face!.a) === 19);
      expect(pos.getZ(i) - rump!.point.z).toBeGreaterThan(.005);
    }
  }
});

it("Demi folds the hind legs, keeps front paws planted and rises before walking", () => {
  const { figure, face } = actor("demi");
  const p = figure.mesh.geometry.getAttribute("position");
  const feet = () => Array.from({ length: p.count }, (_, i) => i).filter(i => p.getY(i) < .001).map(i => p.getZ(i));
  const access = figure.mesh.geometry.getAttribute("access");
  const open = access.array.slice();
  const standing = feet();
  figure.play("sit");
  face(0, 1 / 30);
  const between = feet();
  expect(Math.min(...between)).toBeGreaterThan(Math.min(...standing));
  for (let i = 0; i < 12; i++) face(0, 1 / 30);
  expect(Math.min(...feet())).toBeGreaterThan(Math.min(...between));
  expect(Math.max(...feet())).toBeCloseTo(Math.max(...standing));
  figure.mesh.geometry.computeBoundingBox();
  expect(figure.mesh.geometry.boundingBox!.min.y).toBeCloseTo(0, 5);
  // Both haunches bear weight over a patch, not a single corner.
  for (const side of [-1, 1]) {
    const pad = Array.from({ length: p.count }, (_, i) => i)
      .filter(i => p.getZ(i) < -.1 && p.getY(i) < .001 && side * p.getX(i) > 0);
    expect(pad.length).toBeGreaterThanOrEqual(3);
  }
  const seated = p.array.slice();
  expect(access.array).not.toEqual(open);
  face(0, .5, true);
  expect(p.array).toEqual(seated);
  figure.play("idle");
  face(0, .5);
  expect(feet()).toEqual(standing);
  expect(access.array).toEqual(open);
  figure.play("sit");
  face(0, .01);
  figure.setSeat(1);
  expect(p.array).toEqual(seated);
});

it.each(["player", "demi"])("%s has closed hip seams and one continuous skin down to every sole", key => {
  const geom = actor(key).figure.mesh.geometry, index = geom.index!.array;
  const p = geom.getAttribute("position"), neighbours = Array.from({ length: p.count }, () => new Set<number>());
  for (let i = 0; i < index.length; i++) {
    neighbours[index[i]!]!.add(index[i + (i % 3 === 2 ? -2 : 1)]!);
  }
  const feet = Array.from({ length: p.count }, (_, i) => i).filter(i => p.getY(i) === 0);
  const body = new Set([feet[0]!]);
  for (const a of body) {
    for (const b of neighbours[a]!) {
      if (!neighbours[b]!.has(a)) throw new Error("Open or reversed edge " + a + "-" + b);
      body.add(b);
    }
  }
  expect(feet.every(i => body.has(i))).toBe(true);
  const height = key === "player" ? .66 : .276;
  expect([...body].some(i => p.getY(i) > height)).toBe(true);
});

it("keeps one unbroken sky from the belly to above the star eyes", () => {
  const geom = actor("player").figure.mesh.geometry;
  const p = geom.getAttribute("position"), tint = geom.getAttribute("pigment");
  const front = Array.from({ length: p.count }, (_, i) => i).filter(i =>
    tint.getW(i) === 6 && p.getZ(i) > 0 && Math.abs(p.getX(i)) < .001 && p.getY(i) > .14 && p.getY(i) < .61);
  expect(front.length).toBeGreaterThan(12);
  expect(front.every(i => tint.getX(i) > .5)).toBe(true);
});

it("leaves both heels below the hem from the village camera behind the player", () => {
  const geometry = actor("player").figure.mesh.geometry;
  const p = geometry.getAttribute("position"), pigment = geometry.getAttribute("pigment");
  const pitch = 35 * Math.PI / 180;
  const up = (i: number) => Math.cos(pitch) * p.getY(i) + Math.sin(pitch) * p.getZ(i);
  const vertices = Array.from({ length: p.count }, (_, i) => i);
  const hem = Math.min(...vertices.filter(i => pigment.getW(i) === 4).map(up));
  expect(Number.isFinite(hem)).toBe(true);
  for (const side of [-1, 1]) {
    const foot = vertices.filter(i => p.getY(i) < .001 && side * p.getX(i) > 0);
    expect(hem - Math.min(...foot.map(up))).toBeGreaterThan(.03);
  }
});

it("lifts the hem behind the player without moving the collar and settles after walking", () => {
  const { figure, face } = actor("player");
  const geom = figure.mesh.geometry, p = geom.getAttribute("position"), rest = geom.getAttribute("restPoint");
  const cloth = Array.from({ length: p.count }, (_, i) => i).filter(i => geom.getAttribute("pigment").getW(i) === 8);
  figure.play("walk");
  face(0, .1);
  expect(cloth.some(i => p.getY(i) > rest.getY(i) + .012)).toBe(true);
  expect(cloth.filter(i => rest.getY(i) > .31).every(i => p.getZ(i) === rest.getZ(i))).toBe(true);
  figure.play("idle");
  face(0, .2);
  expect(cloth.every(i => p.getY(i) === rest.getY(i) && p.getZ(i) === rest.getZ(i))).toBe(true);
});

it("keeps the fore and hind pads apart on both sides of Demi's full stride", () => {
  const { figure, face } = actor("demi");
  const p = figure.mesh.geometry.getAttribute("position");
  const rest = figure.mesh.geometry.getAttribute("restPoint");
  const legs = sculptActor("demi").limbs.filter(part => part.motion === "stride");
  const pads = (side: number, end: number) => {
    const { start, end: stop } = legs.find(({ joint }) => joint[0] * side > 0 && joint[2] * end > 0)!;
    return Array.from({ length: stop - start }, (_, i) => start + i).filter(i => rest.getY(i) <= .03);
  };
  const paws = [-1, 1].map(side => ({ front: pads(side, 1), back: pads(side, -1) }));
  figure.play("walk");
  for (let step = 0; step < 125; step++) {
    face(0, 1 / 60);
    for (const { front, back } of paws) {
      const gap = Math.min(...front.map(i => p.getZ(i))) - Math.max(...back.map(i => p.getZ(i)));
      expect(gap).toBeGreaterThan(0);
    }
    figure.advanceStride(.002);
  }
});

const walkers = Object.keys(SPRITES).filter(key => key !== "resident-postman" && key !== "resident-villager-b");
it.each(walkers)("%s keeps the planted foot still at changing speeds and within leg reach", key => {
  const { face, figure } = actor(key);
  const position = figure.mesh.geometry.getAttribute("position");
  if (key === "resident-villager-a") figure.object.scale.setScalar(.86);
  const leg = sculptActor(key).limbs.find(part => part.motion === "stride" && part.swing === 1)!;
  const sole = Array.from({ length: leg.end - leg.start }, (_, i) => leg.start + i)
    .find(i => position.getY(i) < .001)!;
  expect(sole).toBeDefined();
  const rest = position.getZ(sole);
  figure.play("walk");
  face(0, 0);
  const reach = position.getZ(sole) - rest;
  expect(reach).toBeGreaterThan(0);
  expect(reach).toBeLessThan(leg.joint[1] * (key === "player" ? 1 : .6));
  const origin = position.getZ(sole) * figure.object.scale.x;
  let travelled = 0;
  for (const fraction of [.04, .15, .28, .42, .1]) {
    const distance = fraction * 2 * reach * figure.object.scale.x;
    travelled += distance;
    figure.advanceStride(distance);
    face(0, 1 / 30);
    expect(travelled + position.getZ(sole) * figure.object.scale.x).toBeCloseTo(origin, 6);
    expect(position.getY(sole)).toBeCloseTo(0, 5);
  }
});

it.each(["char-b", "char-c"])("moves each upper lash with the closing eye on %s", key => {
  const { mesh } = actor(key).figure;
  const paint = mesh.geometry.getAttribute("pigment");
  const drops = [];
  let upperLid = 0;
  for (let i = 0; i < paint.count; i++) {
    const code = paint.getW(i);
    if (code >= .25 && code < .375) drops.push(code - .25);
    if (code === 23 || code === 23.125) {
      const x = 2 * paint.getX(i) - 1, y = 2 * paint.getY(i) - 1;
      upperLid = Math.max(upperLid, y * (1 - .18 * x * x) * paint.getZ(i));
    }
  }
  // Each ring repeats the seam vertex. Pomu also has a shorter outer lash.
  const main = 10 * 7, perEye = main + (key === "char-b" ? 4 * 5 : 0);
  expect(drops).toHaveLength(2 * perEye);
  expect(drops.slice(0, perEye)).toEqual(drops.slice(perEye));
  for (let i = 0; i < perEye;) {
    const ring = i < main ? 7 : 5;
    expect(new Set(drops.slice(i, i + ring)).size).toBe(1);
    i += ring;
  }
  if (key === "char-b") expect(Math.min(...drops.slice(main, perEye))).toBeGreaterThan(0);
  // The lash crest travels with the upper lid, including the small lift above the lens.
  expect(upperLid).toBeGreaterThan(.009);
  const lift = Math.max(...drops.slice(0, main)) - upperLid;
  expect(lift).toBeGreaterThan(0);
  expect(lift).toBeLessThan(.006);
});

it("bows toward the seed without moving Pomu's feet or showing the seed in empty hands", () => {
  const { figure, face } = actor("char-b");
  const geometry = figure.mesh.geometry, p = geometry.getAttribute("position"), n = geometry.getAttribute("normal");
  const seed = sculptActor("char-b").limbs.find(part => part.motion === "lean")!;
  const rest = p.array.slice(0, seed.start * 3), normals = n.array.slice(0, seed.start * 3);
  const brow = Array.from({ length: seed.start }, (_, i) => i).find(i => p.getY(i) > .5 && p.getZ(i) > .21)!;
  figure.seedPose = "hidden";
  figure.holdForChoice();
  expect(geometry.drawRange.count).toBeLessThan(geometry.index!.count);
  expect(geometry.drawRange.count).toBeGreaterThan(0);
  figure.seedPose = "peek";
  face(0, .4);
  expect(geometry.drawRange.count).toBe(Infinity);
  expect(p.getY(brow)).toBeLessThan(rest[brow * 3 + 1]! - .02);
  for (let i = 0; i < seed.start; i++) {
    if (rest[i * 3 + 1]! <= .27 && p.getY(i) !== rest[i * 3 + 1]) throw new Error("Hand or foot moved");
  }
  const bowed = p.getY(brow);
  figure.seedPose = "show";
  face(0, .5, true);
  expect(p.getY(brow)).toBe(bowed);
  face(0, .5);
  expect(p.array.slice(0, seed.start * 3)).toEqual(rest);
  expect(n.array.slice(0, seed.start * 3)).toEqual(normals);
  figure.seedPose = "tuck";
  face(0, .4);
  expect(geometry.drawRange.count).toBeLessThan(geometry.index!.count);
  expect(p.getY(brow)).toBeLessThan(rest[brow * 3 + 1]!);
});

it("takes the speaker's new heading once, then keeps it during a choice", () => {
  const { face, figure } = actor("char-b");
  face(-1.2, 1 / 60);
  figure.object.parent!.rotation.y = 1.3;
  figure.holdForChoice();
  expect(figure.object.rotation.y).toBeCloseTo(0);
  expect(face(-.1, .3, true)).toBeCloseTo(1.3);
});
