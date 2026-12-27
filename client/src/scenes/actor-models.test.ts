import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import * as THREE from "three";
import type { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ACTOR_FIT, clearActorModelsForTest, getActorModel, preloadActorModels, registerActorModelForTest } from "./actor-models";
import { FIGURE_LIGHT } from "./figure-light";
import { LakeCrossing } from "./lake-crossing";
import { ReadingLight } from "./reading-light";
import { SPRITES } from "./sprite-figure";
import { TurnFigure } from "./turn-figure";
import { sculptActor } from "./turn-figures";
import { firstBell } from "./turn-tors";

const keys = Object.keys(ACTOR_FIT), hovering = ["resident-postman", "resident-villager-b"];
const map = new THREE.Texture();
// Off-centre and not unit height, like a file that has not been normalised.
const body = () => new THREE.CapsuleGeometry(.3, .9, 6, 16).translate(.02, 3, .04);

// The loader decodes in a web worker, so the test drives the same decoder directly.
type Draco = Record<string, any>;
const context = { module: { exports: {} as () => PromiseLike<Draco> }, exports: {}, console, WebAssembly, TextDecoder, TextEncoder };
runInNewContext(readFileSync("node_modules/three/examples/jsm/libs/draco/gltf/draco_decoder.js", "utf8"), context);
const draco = await context.module.exports();
function decode(file: string): THREE.BufferGeometry {
  const data = readFileSync(file), start = 20 + data.readUInt32LE(12), gltf = JSON.parse(data.subarray(20, start).toString());
  const { bufferView, attributes } = gltf.meshes[0].primitives[0].extensions.KHR_draco_mesh_compression, { byteOffset = 0, byteLength } = gltf.bufferViews[bufferView];
  const bytes = data.subarray(start + 8 + byteOffset, start + 8 + byteOffset + byteLength), input = new draco.DecoderBuffer(), decoder = new draco.Decoder(), mesh = new draco.Mesh();
  input.Init(new Int8Array(bytes), byteLength); decoder.DecodeBufferToMesh(input, mesh);
  const geometry = new THREE.BufferGeometry(), face = new draco.DracoInt32Array(), index: number[] = [];
  for (const [name, id, size] of [["position", attributes.POSITION, 3], ["normal", attributes.NORMAL, 3], ["uv", attributes.TEXCOORD_0, 2]] as const) {
    const values = new draco.DracoFloat32Array();
    decoder.GetAttributeFloatForAllPoints(mesh, decoder.GetAttributeByUniqueId(mesh, id), values);
    geometry.setAttribute(name, new THREE.Float32BufferAttribute(Array.from({ length: values.size() }, (_, i) => values.GetValue(i)), size));
  }
  for (let i = 0; i < mesh.num_faces(); i++) { decoder.GetFaceFromMesh(mesh, i, face); index.push(face.GetValue(0), face.GetValue(1), face.GetValue(2)); }
  return geometry.setIndex(index);
}

beforeEach(() => { for (const key of keys) registerActorModelForTest(key, { geometry: body(), map }); });
afterEach(() => { clearActorModelsForTest(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

function actor(key: string) {
  const owner = new THREE.Group(), figure = new TurnFigure(key);
  owner.add(figure.object);
  const run = (seconds: number, each?: () => void, dt = 1 / 30) => {
    for (let t = 0; t < seconds; t += dt) { figure.update(dt); each?.(); }
  };
  return { owner, figure, run };
}
const bounds = ({ object }: TurnFigure) => { object.updateWorldMatrix(true, true); return new THREE.Box3().setFromObject(object, true); };
const pose = ({ object, mesh }: TurnFigure) =>
  [...object.rotation.toArray(), ...mesh.position.toArray(), ...mesh.rotation.toArray(), ...mesh.scale.toArray(), mesh.material.uniforms.uStoryLight!.value];
const reduceMotion = () => vi.stubGlobal("window", { matchMedia: () => ({ matches: true }) });

it("covers every actor except the player", () => {
  expect([...keys, "player"].sort()).toEqual(Object.keys(SPRITES).sort());
  registerActorModelForTest("demi", { geometry: body(), map });
  expect(new TurnFigure("player").mesh.name).toBe("sculpt-player");
  expect(() => registerActorModelForTest("player", { geometry: body(), map })).toThrow();
});

it("falls back to the sculpted body without a model", () => {
  clearActorModelsForTest();
  expect(new TurnFigure("char-a").mesh.name).toBe("sculpt-char-a");
});

it("loads each file once, keeps the sculpt for a failed one and retries only that one", async () => {
  clearActorModelsForTest();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  let broken = true;
  const loadAsync = vi.fn(async (url: string) => {
    if (broken && url.includes("/tors.glb")) throw new Error("offline");
    return { scene: new THREE.Group().add(new THREE.Mesh(body(), new THREE.MeshStandardMaterial({ map: new THREE.Texture() }))) };
  });
  const loader = { loadAsync } as unknown as GLTFLoader;
  const first = preloadActorModels(loader);
  expect(preloadActorModels(loader)).toBe(first);
  await first;
  expect(loadAsync).toHaveBeenCalledTimes(14);
  expect(getActorModel("char-d")).toBeUndefined();
  expect(getActorModel("char-a")!.map).toMatchObject({ colorSpace: THREE.SRGBColorSpace, anisotropy: 4 });
  broken = false;
  await preloadActorModels(loader);
  expect(loadAsync).toHaveBeenCalledTimes(15);
  expect(getActorModel("char-d")).toBeDefined();
});

describe.each(keys)("%s model", key => {
  it("stands exactly as tall and as high off the floor as the sculpt the camera was framed for", () => {
    const sculpt = sculptActor(key).finish(), { geometry, grounded } = getActorModel(key)!;
    sculpt.computeBoundingBox();
    expect(geometry.boundingBox!.min.y).toBeCloseTo(sculpt.boundingBox!.min.y, 3);
    const tall = geometry.boundingBox!.max.y / sculpt.boundingBox!.max.y;
    // Demi is drawn smaller on purpose, but never outgrows the frame or shrinks out of reading size.
    if (key === "demi") { expect(tall).toBeGreaterThan(.85); expect(tall).toBeLessThan(.95); } else expect(tall).toBeCloseTo(1, 3);
    expect(grounded).toBe(!hovering.includes(key));
  });

  it("keeps the face steady after turning to listen, including a long line of speech", () => {
    const { figure, run } = actor(key);
    const { height, grounded } = getActorModel(key)!;
    for (const state of ["idle", "talk"] as const) {
      figure.play(state); figure.attend(state === "talk" ? 1 : 0);
      run(1.5);
      const range = new THREE.Box3(), head = new THREE.Vector3();
      run(6, () => range.expandByPoint(figure.mesh.localToWorld(head.set(0, .76 * height, .11 * height))));
      // At the close camera a .004 world-space excursion is less than one pixel on a 390px screen.
      const span = range.getSize(head);
      expect(Math.hypot(span.x, span.z)).toBeLessThan(.001);
      expect(span.y).toBeLessThan(grounded ? .004 : .016);
      if (!grounded) expect(span.y).toBeGreaterThan(.004);
    }
  });

  it("takes low steps without rocking, losing volume or sinking, then settles", () => {
    const { figure, run } = actor(key), rest = bounds(figure).min.y;
    let highest = 0, lowest = Infinity, rise = 0, squash = 0, roll = 0;
    const sample = () => {
      const { min } = bounds(figure);
      lowest = Math.min(lowest, min.y); highest = Math.max(highest, min.y);
      rise = Math.max(rise, figure.mesh.position.y);
      const { x, y, z } = figure.mesh.scale;
      squash = Math.max(squash, Math.abs(y - 1)); roll = Math.max(roll, Math.abs(figure.mesh.rotation.z));
      expect(x * y * z).toBeCloseTo(1, 6);
    };
    figure.play("walk");
    run(2, () => { figure.advanceStride(.03); sample(); });
    expect(rise).toBeGreaterThan(.005);
    expect(highest - rest).toBeLessThan(.026);
    expect(squash).toBeLessThan(.01);
    expect(roll).toBeGreaterThan(.005);
    expect(roll).toBeLessThan(.02);
    figure.play("talk"); figure.attend(1);
    run(3, sample);
    // A hovering spirit may dip with its own breath, but its gap never closes.
    expect(lowest).toBeGreaterThan(hovering.includes(key) ? 0 : -.0015);
  });

  it("turns through a full circle and a reversal smoothly", () => {
    const { owner, figure } = actor(key);
    figure.update(1 / 30);
    let previous = 0;
    for (const angle of [...Array.from({ length: 60 }, (_, i) => i * Math.PI / 30), -Math.PI / 2, Math.PI, 0]) for (let i = 0; i < 3; i++) {
      owner.rotation.y = angle;
      figure.update(1 / 30);
      const yaw = owner.rotation.y + figure.object.rotation.y, step = Math.atan2(Math.sin(yaw - previous), Math.cos(yaw - previous));
      expect(Math.abs(step)).toBeLessThanOrEqual(.5 + 1e-6);
      expect(pose(figure).filter(value => typeof value === "number").every(Number.isFinite)).toBe(true);
      previous = yaw;
    }
  });

  it("does not move or change its light during a choice", () => {
    const { owner, figure, run } = actor(key);
    figure.play("walk"); figure.attend(1);
    run(.7, () => figure.advanceStride(.03));
    const body = pose(figure).slice(4);
    figure.holdForChoice();
    // The hold may finish a turn at once, as it does for the sculpted cast. Nothing else changes.
    expect(pose(figure).slice(4)).toEqual(body);
    const held = pose(figure);
    figure.play("talk"); figure.attend(-1); figure.seedPose = "peek"; figure.rimLight = 1; figure.tilt = .3; figure.hop = .1;
    for (let i = 0; i < 90; i++) { figure.update(1 / 30, true); expect(pose(figure)).toEqual(held); }
    expect(owner.rotation.y + figure.object.rotation.y).toBeCloseTo(0);
  });

  it("rests upright under reduced motion", () => {
    const { figure, run } = actor(key);
    figure.play("walk");
    run(.5, () => figure.advanceStride(.03));
    reduceMotion();
    run(.5, () => figure.advanceStride(.03));
    expect(figure.mesh.position.y).toBe(0);
    expect(figure.mesh.scale.toArray()).toEqual([1, 1, 1]);
    expect(figure.mesh.rotation.x).toBeCloseTo(0); expect(figure.mesh.rotation.z).toBe(0);
  });
});

it("sits Demi down on the floor, holds the seat through a choice and stands up again", () => {
  const { figure, run } = actor("demi"), standing = bounds(figure);
  let height = standing.max.y;
  for (let seat = .1; seat <= 1.001; seat += .1) {
    figure.setSeat(seat);
    const { min, max } = bounds(figure);
    expect(min.y).toBeCloseTo(0, 2);
    expect(max.y).toBeLessThan(height);
    height = max.y;
  }
  figure.play("sit"); figure.holdForChoice();
  const held = pose(figure);
  figure.update(1, true);
  expect(pose(figure)).toEqual(held);
  figure.play("idle");
  run(2);
  expect(bounds(figure).max.y).toBeGreaterThan(height + .02);
});

it("puts the old bell in Tors's hand clear of the floor and gives it back", () => {
  const { figure } = actor("char-d"), bell = firstBell(), grip = bell.position.clone();
  figure.present(bell, false);
  expect(bell.parent).toBeNull();
  figure.present(bell, true); figure.present(bell, true);
  expect(bell.parent).toBe(figure.mesh);
  expect(bell.position.z).toBeGreaterThan(0);
  figure.object.updateWorldMatrix(true, true);
  expect(new THREE.Box3().setFromObject(bell, true).min.y).toBeGreaterThan(0);
  figure.present(bell, false);
  expect(bell.parent).toBeNull();
  expect(bell.position).toEqual(grip);
});

describe("with the shipped files", () => {
  const shipped = (key: string) => {
    registerActorModelForTest(key, { geometry: decode(`public/assets/abraxas/actors/${SPRITES[key]!.file}.glb`), map });
    return getActorModel(key)!;
  };
  const nearest = (geometry: THREE.BufferGeometry, to: THREE.Vector3) => {
    const points = geometry.getAttribute("position"), at = new THREE.Vector3();
    let best = Infinity;
    for (let i = 0; i < points.count; i++) best = Math.min(best, at.fromBufferAttribute(points, i).distanceTo(to));
    return best;
  };

  it.each(["char-a", "char-b", "char-c", "char-d", "demi", "resident-villager-a"])("%s plants alternate feet without bending the upper body or a second actor", key => {
    const { geometry } = shipped(key), bind = geometry.getAttribute("position");
    const original = bind.array.slice(), { figure, run } = actor(key), other = actor(key).figure;
    const at = new THREE.Vector3(), raised = new Set<number>(), swings = new Set<number>();
    const toe = Array.from({ length: bind.count }, (_, i) => i).find(i => bind.getY(i) < .00001)!;
    let lastZ: number | undefined, contacts = 0, slip = 0;
    figure.play("walk");
    for (let frame = 0; frame < 60; frame++) {
      figure.advanceStride(.016);
      figure.update(1 / 60);
      figure.mesh.updateMatrix();
      const points = figure.mesh.geometry.getAttribute("position");
      const normals = figure.mesh.geometry.getAttribute("normal");
      let floor = Infinity;
      for (let i = 0; i < points.count; i++) {
        const y = bind.getY(i);
        if (y > .22 && (points.getZ(i) !== bind.getZ(i) || points.getY(i) !== y)) throw new Error("upper body moved");
        if (!Number.isFinite(normals.getY(i))) throw new Error("invalid foot normal");
        if (y > .02) continue;
        at.fromBufferAttribute(points, i).applyMatrix4(figure.mesh.matrix);
        floor = Math.min(floor, at.y);
        if (y < .001 && at.y > .008) raised.add(Math.sign(bind.getX(i)));
        if (y < .001 && bind.getX(i) > 0 && Math.abs(points.getZ(i) - bind.getZ(i)) > .008) {
          swings.add(Math.sign(points.getZ(i) - bind.getZ(i)));
        }
      }
      expect(Math.abs(floor)).toBeLessThan(.0001);
      // A planted toe cancels the forward travel of the root, even on the shortest legs.
      at.fromBufferAttribute(points, toe).applyMatrix4(figure.mesh.matrix).multiply(figure.object.scale);
      const z = frame >= 24 && at.y < .00005 ? at.z : undefined;
      if (lastZ !== undefined && z !== undefined) { slip += Math.abs(z - lastZ + .016); contacts++; }
      lastZ = z;
    }
    expect(contacts).toBeGreaterThan(6);
    expect(slip / contacts).toBeLessThan(.003);
    expect(raised).toEqual(new Set([-1, 1]));
    expect(swings).toEqual(new Set([-1, 1]));
    expect(other.mesh.geometry).toBe(geometry);
    expect(bind.array).toEqual(original);
    const step = figure.mesh.geometry.getAttribute("position").array.slice();
    figure.holdForChoice(); figure.update(.5, true);
    expect(figure.mesh.geometry.getAttribute("position").array).toEqual(step);
    figure.play("idle"); run(1);
    expect(figure.mesh.geometry).toBe(geometry);
  });

  it("eases Demi's paws from walking to sitting and back without snapping", () => {
    const { geometry } = shipped("demi"), rest = geometry.getAttribute("position");
    const { figure, run } = actor("demi"), point = new THREE.Vector3();
    const toes = Array.from({ length: rest.count }, (_, i) => i).filter(i => rest.getY(i) < .001);
    const heights = () => {
      figure.mesh.updateWorldMatrix(true, false);
      const feet = figure.mesh.geometry.getAttribute("position");
      return toes.map(i => point.fromBufferAttribute(feet, i).applyMatrix4(figure.mesh.matrixWorld).y);
    };
    figure.play("walk");
    run(.6, () => figure.advanceStride(.014), 1 / 60);
    figure.play("sit"); run(.25, undefined, 1 / 60);
    let last = heights(), delta = 0;
    const difference = (now: number[]) => Math.max(...now.map((y, i) => Math.abs(y - last[i]!)));
    run(.75, () => {
      const now = heights();
      delta = Math.max(delta, difference(now));
      last = now;
    }, 1 / 60);
    expect(delta).toBeLessThan(.002);
    // The rear paws tuck forward while the two front paws stay under the shoulders.
    const sitting = figure.mesh.geometry.getAttribute("position");
    const legs = new Map<string, number>();
    for (const i of toes) {
      const front = rest.getZ(i) > 0;
      const paw = [front, Math.sign(rest.getX(i))].join();
      const y = point.fromBufferAttribute(sitting, i).applyMatrix4(figure.mesh.matrixWorld).y;
      legs.set(paw, Math.min(legs.get(paw) ?? Infinity, y));
      if (front) expect(sitting.getZ(i)).toBeCloseTo(rest.getZ(i), 3);
      else expect(sitting.getZ(i) - rest.getZ(i)).toBeGreaterThan(.04);
    }
    expect(legs.size).toBe(4);
    for (const y of legs.values()) expect(Math.abs(y)).toBeLessThan(.001);
    expect(actor("demi").figure.mesh.geometry).toBe(geometry);
    figure.play("walk"); figure.advanceStride(.014); figure.update(1 / 60);
    expect(difference(heights())).toBeLessThan(.011);
    reduceMotion(); figure.update(1 / 60);
    expect(figure.mesh.geometry).toBe(geometry);
  });

  it("keeps Selen's light inside her monocle and Pomu's glow on the sprout", () => {
    const { geometry, socket } = shipped("char-c"), points = geometry.getAttribute("position"), ring = new Set<number>();
    expect(socket!.x).toBeLessThan(0);
    // The gold ring stands around the light on every side, at the same distance.
    for (let i = 0; i < points.count; i++) {
      const x = points.getX(i) - socket!.x, y = points.getY(i) - socket!.y;
      if (Math.abs(Math.hypot(x, y * .93) - .0355) < .004 && Math.abs(points.getZ(i) - socket!.z) < .025) ring.add(Math.floor((Math.atan2(y, x) / Math.PI + 1) * 6) % 12);
    }
    expect(ring.size).toBe(12);
    const pomu = shipped("char-b"), from = pomu.geometry.getAttribute("position"), to = pomu.posed!.getAttribute("position"), sprout = new THREE.Box3();
    for (let i = 0; i < from.count; i++) if (from.getZ(i) !== to.getZ(i)) sprout.expandByPoint(new THREE.Vector3().fromBufferAttribute(from, i));
    expect(sprout.getCenter(new THREE.Vector3()).distanceTo(pomu.socket!)).toBeLessThan(.003);
  });

  it("lifts Tors's own hand to the bell and leaves the rest of him alone", () => {
    const { geometry, posed, socket } = shipped("char-d");
    expect(nearest(geometry, socket!)).toBeGreaterThan(.1);
    expect(nearest(posed!, socket!)).toBeLessThan(.035);
    const from = geometry.getAttribute("position"), to = posed!.getAttribute("position");
    let moved = 0;
    for (let i = 0; i < from.count; i++) if (from.getY(i) !== to.getY(i)) { moved++; expect(from.getX(i)).toBeGreaterThan(.12); }
    expect(moved / from.count).toBeGreaterThan(.05); expect(moved / from.count).toBeLessThan(.15);
    const { figure } = actor("char-d"), bell = firstBell();
    figure.present(bell, true);
    expect(figure.mesh.geometry).toBe(posed);
    figure.present(bell, false);
    expect(figure.mesh.geometry).toBe(geometry);
  });

  it("draws Pomu's sprout inside the fleece while the seed is hidden", () => {
    shipped("char-b");
    const { figure, run } = actor("char-b"), front = () => { figure.mesh.geometry.computeBoundingBox(); return figure.mesh.geometry.boundingBox!.max.z; };
    run(.1);
    const shown = front();
    figure.seedPose = "tuck"; run(.1);
    expect(front()).toBeLessThan(shown - .02);
    figure.seedPose = "show"; run(.1);
    expect(front()).toBe(shown);
    figure.seedPose = "hidden"; figure.holdForChoice();
    expect(front()).toBeLessThan(shown - .02);
  });
});

it("bows Pomu over the seed, lights it, and hides it in the fleece", () => {
  const { figure, run } = actor("char-b"), light = () => figure.mesh.material.uniforms.uStoryLight!.value;
  run(1);
  expect(light()).toBe(0);
  figure.seedPose = "peek";
  let previous = figure.mesh.rotation.x;
  run(1.5, () => { expect(Math.abs(figure.mesh.rotation.x - previous)).toBeLessThan(.03); previous = figure.mesh.rotation.x; });
  expect(previous).toBeGreaterThan(.1);
  expect(light()).toBe(1);
  figure.seedPose = "tuck"; run(1);
  expect(light()).toBe(-1);
  figure.seedPose = "rest"; run(2);
  expect(light()).toBe(0);
  expect(figure.mesh.rotation.x).toBeLessThan(.01);
});

it("updates story light under reduced motion and when a choice opens on the same frame", () => {
  reduceMotion();
  const pomu = actor("char-b").figure, demi = actor("demi").figure;
  pomu.seedPose = "hidden"; pomu.update(1 / 30);
  expect(pomu.mesh.material.uniforms.uStoryLight!.value).toBe(-1);
  demi.rimLight = 1; demi.update(1 / 30);
  expect(demi.mesh.material.uniforms.uStoryLight!.value).toBe(1);
  vi.unstubAllGlobals();

  const choicePomu = actor("char-b").figure;
  choicePomu.seedPose = "show"; choicePomu.update(1 / 30);
  expect(choicePomu.mesh.material.uniforms.uStoryLight!.value).toBe(1);
  choicePomu.seedPose = "hidden";
  choicePomu.holdForChoice();
  expect(choicePomu.mesh.material.uniforms.uStoryLight!.value).toBe(-1);
  choicePomu.seedPose = "show";
  choicePomu.update(1 / 30, true);
  expect(choicePomu.mesh.material.uniforms.uStoryLight!.value).toBe(-1);
});

it("shares geometry, texture and chapter light, and keeps each story light apart", () => {
  const first = new TurnFigure("demi"), second = new TurnFigure("demi");
  expect(first.mesh.geometry).toBe(second.mesh.geometry);
  expect(first.mesh.material.uniforms.map!.value).toBe(map);
  expect(second.mesh.material.uniforms.map!.value).toBe(map);
  expect(first.mesh.material.uniforms.uTint).toBe(FIGURE_LIGHT.tint);
  expect(first.mesh.material.fog).toBe(true);
  first.rimLight = 1;
  first.update(.03); second.update(.03);
  expect([first, second].map(f => f.mesh.material.uniforms.uStoryLight!.value)).toEqual([1, 0]);
  const freed = vi.fn();
  first.mesh.geometry.addEventListener("dispose", freed); map.addEventListener("dispose", freed);
  first.dispose();
  expect(freed).not.toHaveBeenCalled();
});

it("answers a tap ray and starts Selen's reading light at her lens", () => {
  const { figure } = actor("char-c");
  figure.object.updateWorldMatrix(true, true);
  const ray = new THREE.Raycaster(new THREE.Vector3(0, .4, 3), new THREE.Vector3(0, 0, -1));
  expect(ray.intersectObject(figure.object)[0]?.object).toBe(figure.mesh);
  const light = new ReadingLight();
  light.update(figure.mesh, new THREE.Vector3(1, 0, 1), .1, true);
  const source = light.mesh.material.uniforms.source!.value as THREE.Vector3;
  expect(source.distanceTo(figure.mesh.localToWorld(getActorModel("char-c")!.socket!.clone()))).toBeLessThan(1e-6);
});

it("reflects the painted guests in the lake", () => {
  const crossing = new LakeCrossing(new THREE.Group(), new THREE.Group()), water: THREE.ShaderMaterial[] = [];
  crossing.start(false);
  crossing.update(.7, false);
  const walker = crossing.group.getObjectByName("model-resident-villager-a") as THREE.Mesh;
  expect((walker.children[0] as THREE.Mesh).geometry).toBe(walker.geometry);
  crossing.group.traverse(node => { if (node instanceof THREE.Mesh && node.material.side === THREE.BackSide) water.push(node.material); });
  expect(water).toHaveLength(2);
  for (const material of water) expect(material.uniforms.map!.value).toBe(map);
});
