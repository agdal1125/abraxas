import { expect, it } from "vitest";
import * as THREE from "three";
import { GroundSampler, blocked, tuftGeometry } from "./nature-grass";
import { Birds, Butterflies } from "./nature-fauna";
import { Backdrop } from "./nature-backdrop";
import { applyReveal, coversSubject, updateReveal } from "./nature-reveal";
import { Nature } from "./nature";
import { SceneryField } from "./nature-scenery";
import { LakeWater } from "./nature-water";

it("clears only the nearby foreground and restores both static and merged props without a camera move", () => {
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-4, 4, 4, -4);
  const focus = [{ x: 0, z: 0 }], front = { x: .6, z: .5 };
  expect(coversSubject(front, [])).toBe(false);
  expect(coversSubject({ x: -.4, z: -.4 }, focus)).toBe(false);
  expect(coversSubject({ x: 1.2, z: -.1 }, focus)).toBe(false);
  expect(coversSubject({ x: 2, z: 2 }, focus)).toBe(false);
  const nature = new Nature(scene, { props: [], zones: {} }), sign = new THREE.Group();
  sign.position.set(front.x, 0, front.z);
  nature.dress(sign, "signboard");
  nature.frameSubjects(focus);
  expect(sign.visible).toBe(false);
  nature.frameSubjects();
  expect(sign.visible).toBe(true);
  const pieces = [front, { x: 2, z: 0 }].map(at => ({
    ...at, position: [0, 0, 0, 1, 0, 0, 0, 0, 1], normal: Array(9).fill(1), color: Array(9).fill(1),
  }));
  const field = SceneryField.fromPieces(scene, pieces, new THREE.MeshBasicMaterial(), "groves");
  field.update(camera);
  expect(field.vertices).toBe(6);
  field.update(camera, focus);
  expect(field.vertices).toBe(3);
  field.update(camera);
  expect(field.vertices).toBe(6);
});

function quad(x0: number, x1: number, y: number, rgb: [number, number, number]): THREE.Mesh {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute([x0, y, -2, x0, y, 2, x1, y, -2, x1, y, 2], 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(Array(4).fill(rgb).flat(), 3));
  geometry.setIndex([0, 1, 2, 2, 1, 3]);
  return new THREE.Mesh(geometry);
}

const triangles = (mesh: THREE.Mesh) => (mesh.geometry.index ?? mesh.geometry.getAttribute("position")).count / 3;

it("finds walkable grass in the terrain mesh and keeps off paths, water, and the edge of a patch", () => {
  const terrain = new THREE.Group();
  terrain.add(quad(-2, 0, 0, [.2, .36, .14]), quad(.5, 1.5, 0, [.49, .27, .11]), quad(2, 3, -.08, [.36, .67, .63]));
  const ground = new GroundSampler(terrain);
  expect(ground.grass(-1, 0)).toBe(true);
  expect(ground.grass(-.04, 0)).toBe(false); // one cell of margin at the patch edge
  expect(ground.grass(1, 0)).toBe(false); // path color
  expect(ground.grass(2.5, 0)).toBe(false); // water level
  expect(ground.grass(10, 0)).toBe(false); // outside the terrain
  expect(ground.height(2.5, 0)).toBeCloseTo(-.08);
});

it("treats rotated boxes and circles as blocked within the margin", () => {
  const colliders = [{ type: "circle" as const, x: 0, z: 0, radius: .3 }, { type: "box" as const, x: 4, z: 0, halfX: 1, halfZ: .1, rot: Math.PI / 2 }];
  expect(blocked(.35, 0, colliders, .1)).toBe(true);
  expect(blocked(.5, 0, colliders, .1)).toBe(false);
  // Rotated 90 degrees, the box is long along z: it blocks (4, .9) but not (4.9, 0).
  expect(blocked(4, .9, colliders, .05)).toBe(true);
  expect(blocked(4.9, 0, colliders, .05)).toBe(false);
});

it("keeps wings off both walkers in screen space, even with reduced motion", () => {
  const camera = new THREE.OrthographicCamera(-3, 3, 2, -2, .1, 40);
  camera.position.z = 6;
  const scene = new THREE.Scene(), butterflies = new Butterflies(scene, [{ x: 0, z: 0 }], () => false);
  const mesh = scene.getObjectByName("butterflies") as THREE.InstancedMesh;
  const matrix = new THREE.Matrix4(), far = new THREE.Vector3(2.6, 0, -2);
  const draw = (...figures: THREE.Vector3[]) => {
    updateReveal(figures, far, camera);
    butterflies.update(1, false, camera);
    mesh.getMatrixAt(0, matrix);
    return matrix.getMaxScaleOnAxis();
  };
  expect(draw()).toBeCloseTo(1);
  const near = new THREE.Vector3(matrix.elements[12], 0, -2);
  expect(draw(far, near)).toBe(0);
  expect(draw(near, far)).toBe(0);
  near.x += .5;
  const partial = draw(near);
  expect(partial).toBeGreaterThan(0);
  expect(partial).toBeLessThan(1);
  expect(draw()).toBeCloseTo(1);
});

it("keeps the flock in one draw with separated silhouettes", () => {
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-3, 3, 2, -2, .1, 100);
  camera.position.set(10, 10, 10); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
  const birds = new Birds(scene, {} as GroundSampler, [], []);
  birds.summonFlock(camera);
  birds.update(.016, new THREE.Vector3(), camera, true);
  const flock = scene.getObjectByName("birds") as THREE.InstancedMesh;
  expect(flock.geometry.getAttribute("position").count / 3).toBeLessThanOrEqual(110);
  const points = Array.from({ length: birds.flyingCount }, (_, i) => {
    const matrix = new THREE.Matrix4(); flock.getMatrixAt(i, matrix);
    return new THREE.Vector3().setFromMatrixPosition(matrix);
  });
  expect(points.length).toBeGreaterThanOrEqual(3);
  for (const [i, point] of points.entries()) {
    for (const other of points.slice(i + 1)) expect(point.distanceTo(other)).toBeGreaterThan(.55);
  }
  // Walk underneath the flock after it has started across the view.
  const player = new THREE.Vector3(-1.2, 0, -1.2);
  birds.update(.1, player, camera, true);
  const aboveHead = player.clone().setY(.98).project(camera).y;
  for (let i = 0; i < points.length; i++) {
    const matrix = new THREE.Matrix4(); flock.getMatrixAt(i, matrix);
    expect(new THREE.Vector3().setFromMatrixPosition(matrix).project(camera).y).toBeGreaterThan(aboveHead);
  }
  birds.update(30, new THREE.Vector3(), camera, false);
  expect(birds.flyingCount).toBe(0);
  expect(flock.visible).toBe(false);
  birds.update(.016, new THREE.Vector3(), camera, true);
  expect(birds.flyingCount).toBe(0);
  for (let i = 0; i < 90; i++) birds.update(.1, new THREE.Vector3(), camera, true);
  expect(birds.flyingCount).toBeGreaterThan(0);
});

it("startles perched birds by distance alone, and not at all under reduced motion", () => {
  const ground = { grass: () => true, height: () => 0 } as unknown as GroundSampler;
  const camera = new THREE.OrthographicCamera(-3, 3, 2, -2, .1, 100);
  camera.position.set(10, 10, 10); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
  const birds = new Birds(new THREE.Scene(), ground, [], [{ x: 0, z: 0 }]);
  expect(birds.perchedCount).toBe(1);
  const home = (birds as unknown as { resting: { home: THREE.Vector3 }[] }).resting[0]!.home;
  birds.update(.016, new THREE.Vector3(home.x + 5, 0, home.z), camera, true);
  expect(birds.perchedCount).toBe(1);
  birds.update(.016, new THREE.Vector3(home.x + 1, 0, home.z), camera, false);
  expect(birds.perchedCount).toBe(1);
  birds.update(.016, new THREE.Vector3(home.x + 1, 0, home.z), camera, true);
  expect(birds.perchedCount).toBe(0);
  expect(birds.flyingCount).toBe(1);
  birds.update(.016, new THREE.Vector3(home.x + 1, 0, home.z), camera, false);
  expect(birds.flyingCount).toBe(0);
});

it("keeps the lit face of each notched pad above the lake and still under reduced motion", () => {
  const scene = new THREE.Scene();
  const lake = new LakeWater(scene, [{ x: -5, z: -4 }, { x: -5, z: 4 }, { x: 5, z: 4 }, { x: 5, z: -4 }], { x: 0, z: 0 });
  const pads = scene.getObjectByName("lake-pads") as THREE.InstancedMesh;
  const normal = pads.geometry.getAttribute("normal");
  for (let i = 0; i < normal.count; i++) expect(normal.getY(i)).toBeGreaterThan(.9);
  lake.update(0, true);
  const rest = pads.instanceMatrix.array.slice();
  lake.update(1, false);
  expect(pads.instanceMatrix.array).toEqual(rest);
  lake.update(1, true);
  expect(pads.instanceMatrix.array).not.toEqual(rest);
  const blossoms = scene.getObjectByName("lake-blossoms") as THREE.InstancedMesh;
  expect(blossoms.count).toBeGreaterThan(0);
  expect(triangles(pads) * pads.count + triangles(blossoms) * blossoms.count).toBeLessThanOrEqual(1500);
  // Every lotus rides its pad.
  const lotus = blossoms.count * 16;
  expect(blossoms.instanceMatrix.array.slice(0, lotus)).toEqual(pads.instanceMatrix.array.slice(0, lotus));
});

it("takes the sun's shadows and the scene fog on the water film and still tone-maps it", () => {
  const scene = new THREE.Scene();
  new LakeWater(scene, [{ x: -5, z: -4 }, { x: -5, z: 4 }, { x: 5, z: 4 }, { x: 5, z: -4 }], { x: 0, z: 0 });
  const film = scene.getObjectByName("lake-film") as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  const { material } = film;
  expect(film.receiveShadow && material.lights && material.fog).toBe(true);
  // three.js writes these on every lit, fogged material and throws when one is missing.
  for (const name of ["directionalShadowMatrix", "directionalLightShadows", "fogColor", "fogNear", "fogFar"]) expect(material.uniforms).toHaveProperty(name);
  const order = ["getShadowMask()", "#include <tonemapping_fragment>", "#include <colorspace_fragment>", "#include <fog_fragment>"].map(part => material.fragmentShader.indexOf(part));
  expect(order.every(at => at > 0)).toBe(true);
  expect(order).toEqual([...order].sort((a, b) => a - b));
});

it("presses planted grass under both walkers and releases it when Demi leaves", () => {
  const nature = new Nature(new THREE.Scene(), { props: [], zones: {} });
  const tuft = new THREE.Mesh(new THREE.ConeGeometry(.1, .2), new THREE.MeshLambertMaterial({ vertexColors: true }));
  nature.dress(tuft, "grass-tuft");
  const shader = { ...THREE.ShaderLib.lambert, uniforms: {} } as THREE.WebGLProgramParametersWithUniforms;
  tuft.material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
  expect(shader.vertexShader).toContain("uWalkers.zw");
  const camera = new THREE.OrthographicCamera(), player = new THREE.Vector3(4, 0, -2), dog = new THREE.Vector3(3, 0, -1);
  nature.update(.016, player, camera, [player, dog], true, dog);
  expect(shader.uniforms.uWalkers!.value.toArray()).toEqual([4, -2, 3, -1]);
  nature.update(.016, player, camera, [player], true);
  expect(shader.uniforms.uWalkers!.value.toArray()).toEqual([4, -2, 4, -2]);
});

it.each([true, false])("fades a merged foreground piece as a whole, with wind %s", async sway => {
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-4, 4, 4, -4);
  const model = quad(-.2, .2, 1.2, [.2, .3, .4]);
  const field = await SceneryField.build(scene, [{ asset: "tree-young", x: .5, z: .25 }], async () => ({ scene: model, scale: 1 }),
    { seeThrough: true, sway: sway ? { amp: .04, height: 2 } : undefined });
  field!.update(camera);
  const { geometry, material } = field!.mesh;
  const pivot = geometry.getAttribute("pivot");
  expect(field!.vertices).toBe(6);
  expect(pivot.itemSize).toBe(4);
  expect(pivot.array.BYTES_PER_ELEMENT).toBe(2);
  expect((pivot as THREE.BufferAttribute).updateRanges).toEqual([{ start: 0, count: 24 }]);
  for (let i = 0; i < field!.vertices; i++) {
    expect(pivot.getX(i)).toBe(.5);
    expect(pivot.getY(i)).toBe(.25);
    expect(pivot.getZ(i)).toBeCloseTo(1.2);
    expect(pivot.getW(i)).toBeCloseTo(2.2 * Math.SQRT1_2);
  }
  const shader = { ...THREE.ShaderLib.basic, uniforms: {} } as THREE.WebGLProgramParametersWithUniforms;
  (material as THREE.Material).onBeforeCompile(shader, { getContext: () => ({ getContextAttributes: () => ({ antialias: true }) }) } as THREE.WebGLRenderer);
  expect(shader.vertexShader.match(/attribute vec4 pivot;/g)).toHaveLength(1);
  expect(shader.fragmentShader).toContain("varying float vCover;");
  expect((material as THREE.Material).transparent).toBe(true);
  expect((material as THREE.Material).forceSinglePass).toBe(true);
  expect(field!.mesh.renderOrder).toBeLessThan(-1);
  expect(shader.uniforms.uReveal).toBeDefined();
});

it.each([true, false])("blends roof edges without a screen-door pattern (antialias %s)", antialias => {
  const material = new THREE.MeshLambertMaterial();
  applyReveal(material);
  const shader = { uniforms: {}, fragmentShader: THREE.ShaderLib.lambert.fragmentShader } as THREE.WebGLProgramParametersWithUniforms;
  const renderer = { getContext: () => ({ getContextAttributes: () => ({ antialias }) }) } as THREE.WebGLRenderer;
  material.onBeforeCompile(shader, renderer);
  expect(material.transparent).toBe(true);
  expect(material.forceSinglePass).toBe(true);
  expect(material.depthWrite).toBe(true);
  expect(material.alphaToCoverage).toBe(false);
  expect(shader.fragmentShader).toContain("diffuseColor.a *= 1. - see;");
  expect(shader.uniforms.uReveal).toBeDefined();
});

it("opens the same window through an unlit flame and its stone base", () => {
  const flame = new THREE.MeshBasicMaterial();
  const shader = { ...THREE.ShaderLib.basic, uniforms: {} } as THREE.WebGLProgramParametersWithUniforms;
  applyReveal(flame);
  flame.onBeforeCompile(shader, { getContext: () => ({ getContextAttributes: () => null }) } as THREE.WebGLRenderer);
  expect(shader.vertexShader).toContain("vViewPosition = -mvPosition.xyz;");
  expect(shader.fragmentShader).toContain("varying vec3 vViewPosition;");
  expect(shader.uniforms.uReveal).toBeDefined();
});

it("keeps bent tufts ankle high, grounded and within eight triangles", () => {
  const grass = tuftGeometry();
  const positions = grass.getAttribute("position");
  expect(grass.index!.count / 3).toBeLessThanOrEqual(8);
  expect(grass.index!.array.every(i => i < positions.count)).toBe(true);
  expect(positions.count).toBe(grass.getAttribute("uv").count);
  const normals = grass.getAttribute("normal"), n = new THREE.Vector3();
  for (let i = 0; i < positions.count; i++) {
    expect(n.fromBufferAttribute(normals, i).length()).toBeCloseTo(1);
    expect(grass.getAttribute("uv").getY(i)).toBe(positions.getY(i) === 0 ? 0 : 1);
  }
  expect(positions.count).toBe(grass.getAttribute("color").count);
  expect(positions.array.every(Number.isFinite)).toBe(true);
  grass.computeBoundingBox();
  expect(grass.boundingBox!.min.y).toBe(0);
  expect(grass.boundingBox!.max.y).toBeLessThan(.1);
});

it("keeps shell normals continuous over each thick rim, front faces outward, and hides the horizon inland", () => {
  const outer = [{ x: -16, z: -16 }, { x: 16, z: -16 }, { x: 16, z: 16 }, { x: -16, z: 16 }];
  const horizon = new Backdrop(new THREE.Scene(), outer, x => 16 - x);
  const geometry = horizon.mesh.geometry, normals = geometry.getAttribute("normal");
  const point = geometry.getAttribute("position"), vector = new THREE.Vector3();
  const seen = new Map<string, THREE.Vector3>();
  let worst = 0;
  for (let i = 0; i < normals.count; i++) {
    const key = vector.fromBufferAttribute(point, i).toArray().join();
    vector.fromBufferAttribute(normals, i);
    worst = Math.max(worst, Math.abs(vector.length() - 1), vector.distanceTo(seen.get(key) ?? vector));
    seen.set(key, vector.clone());
  }
  expect(worst).toBeLessThan(1e-5);
  expect(seen.size).toBeLessThan(normals.count);
  expect(triangles(horizon.mesh)).toBeLessThanOrEqual(8000);
  // Back faces are not drawn, so a triangle wound against its normals would leave a hole.
  const face = new THREE.Triangle(), facing = new THREE.Vector3(), lit = new THREE.Vector3();
  let holes = 0;
  for (let i = 0; i < point.count; i += 3) {
    face.setFromAttributeAndIndices(point, i, i + 1, i + 2).getNormal(facing);
    lit.set(0, 0, 0); for (const k of [i, i + 1, i + 2]) lit.add(vector.fromBufferAttribute(normals, k));
    if (facing.dot(lit) < 0) holes++;
  }
  expect(holes).toBe(0);
  expect(geometry.getAttribute("color").array.every(Number.isFinite)).toBe(true);
  horizon.update(new THREE.Vector3());
  expect(horizon.mesh.visible || horizon.mist.visible).toBe(false);
  horizon.update(new THREE.Vector3(15, 0, 0));
  expect(horizon.mesh.visible && horizon.mist.visible).toBe(true);
});
