import * as THREE from "three";
import type { DemiGesture } from "../core/world/demi-play";
import type { Vec2 } from "../core/world/types";

export type DemiMode = "hidden" | "follow" | "lead" | "sit" | "gate" | "ending";

// Preserves the Egg-borne Hatchling Spirit's cosmic vertex palette (pearl shell, night-sky face,
// warm starlight eyes, kintsugi gold rim, and nebula core) without flattening colors to grey-white.
export function whitenPlayer(_object: THREE.Object3D): void {
  // Intentional identity: player.glb now carries its final cosmic COLOR_0 palette directly.
}

const MODEL_SCALE = .31;
const hash = (a: number, b: number, seed: number) => {
  const s = Math.sin(a * 127.1 + b * 311.7 + seed * 53.3) * 43758.5453;
  return s - Math.floor(s);
};

// [centre x, y, z, radius along `side`, the other radius]
type Ring = readonly [number, number, number, number, number];
interface LoftOptions { sides: number; side?: readonly [number, number, number]; jitter?: number; seed: number }

// Inserts a smoothed ring between each pair, so forms stay rounded while the facets get smaller.
function refine(rings: readonly Ring[]): Ring[] {
  const at = (i: number) => rings[Math.max(0, Math.min(rings.length - 1, i))]!;
  const out: Ring[] = [];
  rings.forEach((ring, i) => {
    out.push(ring);
    if (i === rings.length - 1) return;
    const a = at(i - 1), b = ring, c = at(i + 1), d = at(i + 2);
    const mid = (k: number) => (-a[k]! + 9 * b[k]! + 9 * c[k]! - d[k]!) / 16;
    out.push([mid(0), mid(1), mid(2), Math.max(.004, mid(3)), Math.max(.004, mid(4))]);
  });
  return out;
}

// Keeps the facets readable but blends each normal toward its neighbours, so the fold lines read soft.
function softenNormals(geometry: THREE.BufferGeometry, softness: number): void {
  geometry.computeVertexNormals();
  const position = geometry.getAttribute("position"), normal = geometry.getAttribute("normal");
  const sums = new Map<string, THREE.Vector3>();
  const key = (i: number) => `${position.getX(i).toFixed(4)},${position.getY(i).toFixed(4)},${position.getZ(i).toFixed(4)}`;
  const face = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    face.fromBufferAttribute(normal, i);
    const k = key(i);
    if (!sums.has(k)) sums.set(k, new THREE.Vector3());
    sums.get(k)!.add(face);
  }
  const blended = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    blended.fromBufferAttribute(normal, i).lerp(sums.get(key(i))!.clone().normalize(), softness).normalize();
    normal.setXYZ(i, blended.x, blended.y, blended.z);
  }
  normal.needsUpdate = true;
}

// Skins n-sided rings into small flat facets. Rings twist half a step so quads fold like paper.
function loft(rawRings: readonly Ring[], { sides, side = [0, 0, 1], jitter = .03, seed }: LoftOptions): THREE.BufferGeometry {
  const rings = refine(rawRings);
  const centres = rings.map(r => new THREE.Vector3(r[0], r[1], r[2]));
  const axis = new THREE.Vector3(...side);
  const grid = rings.map((ring, i) => {
    const tangent = centres[Math.min(i + 1, rings.length - 1)]!.clone().sub(centres[Math.max(i - 1, 0)]!).normalize();
    const u = axis.clone().addScaledVector(tangent, -axis.dot(tangent)).normalize();
    const v = new THREE.Vector3().crossVectors(tangent, u);
    return Array.from({ length: sides }, (_, k) => {
      const angle = ((k + (i % 2) * .5) / sides) * Math.PI * 2;
      const grow = 1 + (hash(i, k, seed) - .5) * 2 * jitter;
      return centres[i]!.clone().addScaledVector(u, Math.cos(angle) * ring[3] * grow).addScaledVector(v, Math.sin(angle) * ring[4] * grow);
    });
  });
  const positions: number[] = [];
  const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => positions.push(a.x, a.y, a.z, c.x, c.y, c.z, b.x, b.y, b.z);
  for (let i = 0; i < grid.length - 1; i++) {
    for (let k = 0; k < sides; k++) {
      const next = (k + 1) % sides, a = grid[i]![k]!, b = grid[i]![next]!, c = grid[i + 1]![k]!, d = grid[i + 1]![next]!;
      if (i % 2 === 0) { tri(a, c, b); tri(b, c, d); } else { tri(a, c, d); tri(a, d, b); }
    }
  }
  const first = grid[0]!, last = grid[grid.length - 1]!, start = centres[0]!, end = centres[centres.length - 1]!;
  for (let k = 0; k < sides; k++) {
    tri(start, first[k]!, first[(k + 1) % sides]!);
    tri(end, last[(k + 1) % sides]!, last[k]!);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  softenNormals(geometry, .52);
  return geometry;
}

interface DemiRig {
  root: THREE.Group; body: THREE.Group; head: THREE.Group; ruff: THREE.Group; tail: THREE.Group;
  legs: THREE.Group[]; ears: { pivot: THREE.Group; side: number }[];
}

function makeCrescentEmblemGeometry(): THREE.BufferGeometry {
  // Sculpted flat crescent moon + small star point for Demi's forehead (#FFE8A3).
  const crescent = new THREE.Shape();
  const outerR = .052, innerR = .040, shiftY = .018;
  const steps = 12;
  for (let i = 0; i <= steps; i++) {
    const a = -Math.PI * .78 + (i / steps) * Math.PI * 1.56;
    const x = Math.cos(a) * outerR, y = Math.sin(a) * outerR;
    if (i === 0) crescent.moveTo(x, y); else crescent.lineTo(x, y);
  }
  for (let i = steps; i >= 0; i--) {
    const a = -Math.PI * .66 + (i / steps) * Math.PI * 1.32;
    crescent.lineTo(Math.cos(a) * innerR, Math.sin(a) * innerR + shiftY);
  }
  crescent.closePath();

  const star = new THREE.Shape([
    new THREE.Vector2(0, .036),
    new THREE.Vector2(-.008, .022),
    new THREE.Vector2(-.022, .018),
    new THREE.Vector2(-.008, .014),
    new THREE.Vector2(0, 0),
    new THREE.Vector2(.008, .014),
    new THREE.Vector2(.022, .018),
    new THREE.Vector2(.008, .022),
  ]);
  return new THREE.ShapeGeometry([crescent, star]);
}

// Twin-Light Astral Foxlet Spirit (빛과 그림자의 별여우령).
// Built facing +x on y = 0, then rotated to +z at the end.
function buildModel(): DemiRig {
  const porcelain = new THREE.MeshStandardMaterial({ color: "#faf5ff", roughness: .92, emissive: "#e8dfff", emissiveIntensity: .18 });
  const nightTip = new THREE.MeshStandardMaterial({ color: "#4a3b8f", roughness: .88, emissive: "#2b2159", emissiveIntensity: .2 });
  const innerEar = new THREE.MeshStandardMaterial({ color: "#dfd4fa", roughness: .95, emissive: "#c9b8f5", emissiveIntensity: .12 });
  const cosmosSocket = new THREE.MeshBasicMaterial({ color: "#241e38" });
  const starlight = new THREE.MeshBasicMaterial({ color: "#ffe8a3", side: THREE.DoubleSide });
  const eyeSpark = new THREE.MeshBasicMaterial({ color: "#fff6d6" });

  let seed = 1;
  const group = (parent: THREE.Object3D, x: number, y: number, z: number) => {
    const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g;
  };
  const part = (parent: THREE.Object3D, rings: readonly Ring[], options: Omit<LoftOptions, "seed">, material: THREE.Material = porcelain) => {
    const mesh = new THREE.Mesh(loft(rings, { ...options, seed: seed++ }), material);
    mesh.castShadow = true; parent.add(mesh); return mesh;
  };

  const root = new THREE.Group();
  const body = group(root, 0, .335, 0);
  // Sleek, nimble astral foxlet body with arched chest.
  part(body, [
    [-.34, .02, 0, .055, .06],
    [-.26, .015, 0, .155, .165],
    [-.08, .015, 0, .175, .185],
    [.1, .035, 0, .195, .21],
    [.23, .055, 0, .155, .18],
    [.3, .07, 0, .05, .07],
  ], { sides: 8 });
  // Neck & fluffy starlight chest ruff (breathes gently in idle).
  const ruff = group(body, .18, .12, 0);
  part(ruff, [
    [-.06, -.04, 0, .13, .13],
    [.03, .03, 0, .185, .175],
    [.09, .12, 0, .145, .13],
    [.12, .18, 0, .09, .085],
  ], { sides: 8, jitter: .035 });

  // Slender foxlet legs dipped in night-sky indigo at the paws.
  const leg = (x: number, z: number, hind: boolean) => {
    const hip = group(body, x, -.03, z), top = hind ? .125 : .095;
    part(hip, [
      [0, .08, 0, top * .72, top * .8],
      [0, 0, 0, top, top * 1.1],
      [0, -.13, 0, .072, .074],
      [0, -.19, 0, .062, .064],
    ], { sides: 6, side: [1, 0, 0] }, porcelain);
    part(hip, [
      [0, -.17, 0, .064, .066],
      [0, -.255, 0, .058, .06],
      [.035, -.285, 0, .062, .034],
      [.085, -.292, 0, .035, .02],
    ], { sides: 6, side: [1, 0, 0], jitter: .018 }, nightTip);
    return hip;
  };
  const legs = [leg(.18, .095, false), leg(.18, -.095, false), leg(-.23, .105, true), leg(-.23, -.105, true)];

  // Lush, sweeping meteor-light fox tail: porcelain base + deep night-indigo plumed tip + starlight mote.
  const tail = group(body, -.31, .11, 0);
  part(tail, [
    [.02, -.02, 0, .045, .045],
    [-.08, .06, 0, .115, .12],
    [-.18, .18, 0, .165, .17],
    [-.22, .31, 0, .155, .16],
  ], { sides: 8, jitter: .028 }, porcelain);
  part(tail, [
    [-.2, .27, 0, .15, .155],
    [-.19, .4, 0, .125, .13],
    [-.12, .5, 0, .075, .08],
    [-.04, .55, 0, .024, .024],
  ], { sides: 8, jitter: .025 }, nightTip);
  const tailMote = new THREE.Mesh(new THREE.OctahedronGeometry(.028, 0), starlight);
  tailMote.position.set(-.03, .565, 0);
  tail.add(tailMote);

  // Foxlet head with wide cheek tufts and a sleek tapered muzzle (no puppy jaw, tongue, or round dog nose).
  const head = group(body, .265, .24, 0);
  const skull = part(head, [
    [-.19, .13, 0, .085, .085],
    [-.12, .135, 0, .2, .19],
    [.01, .14, 0, .255, .225],
    [.12, .115, 0, .225, .185],
    [.21, .075, 0, .115, .092],
    [.295, .058, 0, .062, .05],
    [.355, .052, 0, .02, .018],
  ], { sides: 10, jitter: .02 });

  const snoutTip = new THREE.Mesh(new THREE.OctahedronGeometry(.022, 0), nightTip);
  snoutTip.scale.set(1.15, .85, .95);
  snoutTip.position.set(.358, .054, 0);
  head.add(snoutTip);

  // Luminous starlight eyes nested in deep cosmos almond sockets on the skull surface.
  const ray = new THREE.Raycaster();
  const inward = new THREE.Vector3(), from = new THREE.Vector3(), up = new THREE.Vector3(0, 0, 1);
  for (const sign of [1, -1]) {
    inward.set(.84, .18, .44 * sign).normalize();
    from.set(0, .11, 0).addScaledVector(inward, 2);
    ray.set(from, inward.clone().negate());
    const hit = ray.intersectObject(skull)[0]!;

    const socketGeo = new THREE.CircleGeometry(.038, 8);
    socketGeo.scale(1.18, .92, 1);
    const socket = new THREE.Mesh(socketGeo, cosmosSocket);
    socket.position.copy(hit.point).addScaledVector(hit.face!.normal, .003);
    socket.quaternion.setFromUnitVectors(up, hit.face!.normal);
    socket.rotateZ(sign * -.24);
    head.add(socket);

    const irisGeo = new THREE.CircleGeometry(.025, 8);
    irisGeo.scale(.95, 1.1, 1);
    const iris = new THREE.Mesh(irisGeo, starlight);
    iris.position.copy(hit.point).addScaledVector(hit.face!.normal, .0055);
    iris.quaternion.copy(socket.quaternion);
    head.add(iris);

    const glint = new THREE.Mesh(new THREE.CircleGeometry(.01, 6), eyeSpark);
    glint.position.copy(hit.point).addScaledVector(hit.face!.normal, .0075);
    glint.position.y += .008;
    glint.quaternion.copy(socket.quaternion);
    head.add(glint);
  }

  // Golden crescent-and-star emblem laid flush on the forehead.
  inward.set(.68, .73, 0).normalize();
  from.set(0, .14, 0).addScaledVector(inward, 2);
  ray.set(from, inward.clone().negate());
  const browHit = ray.intersectObject(skull)[0];
  if (browHit?.face) {
    const emblem = new THREE.Mesh(makeCrescentEmblemGeometry(), starlight);
    emblem.position.copy(browHit.point).addScaledVector(browHit.face.normal, .005);
    emblem.quaternion.setFromUnitVectors(up, browHit.face.normal);
    emblem.rotateZ(-Math.PI / 2);
    head.add(emblem);
  }

  // Tall, expressive fennec/astral-fox ears: porcelain base, soft lavender inner hollow, deep night-indigo pointed tips.
  const ears = [1, -1].map(sign => {
    const pivot = group(head, -.03, .28, .135 * sign);
    pivot.rotation.x = .26 * sign;
    pivot.rotation.z = .18;
    part(pivot, [
      [0, -.01, 0, .065, .042],
      [-.005, .09, .02 * sign, .098, .048],
      [-.012, .19, .04 * sign, .084, .04],
    ], { sides: 6, side: [1, 0, 0], jitter: .02 }, porcelain);
    part(pivot, [
      [-.01, .165, .035 * sign, .082, .038],
      [-.02, .275, .058 * sign, .052, .026],
      [-.028, .365, .072 * sign, .014, .01],
    ], { sides: 6, side: [1, 0, 0], jitter: .018 }, nightTip);
    part(pivot, [
      [.026, .04, .018 * sign, .048, .016],
      [.02, .15, .036 * sign, .045, .014],
      [.01, .24, .05 * sign, .02, .008],
    ], { sides: 5, side: [1, 0, 0], jitter: .01 }, innerEar);
    return { pivot, side: sign };
  });

  root.rotation.y = -Math.PI / 2; // the game faces actors along +z
  root.scale.setScalar(MODEL_SCALE);
  return { root, body, head, ruff, tail, legs, ears };
}

const SIT_ANGLE = .72;
const SPARK_LIFE = 1.1;
// Faces the fixed village camera, which sits on the +x+z diagonal.
const CAMERA_YAW = Math.PI / 4;

function buildPetSpark(): THREE.Mesh<THREE.ShapeGeometry, THREE.MeshBasicMaterial> {
  // Warm 4-point starlight mote on petting (replaces puppy pink heart; keeps renderOrder = 10 contract).
  const pts = [
    [0, .54], [-.14, .14], [-.54, 0], [-.14, -.14],
    [0, -.54], [.14, -.14], [.54, 0], [.14, .14],
  ] as const;
  const shape = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  const spark = new THREE.Mesh(
    new THREE.ShapeGeometry(shape),
    new THREE.MeshBasicMaterial({ color: "#ffe8a3", transparent: true, side: THREE.DoubleSide, depthTest: false, depthWrite: false }),
  );
  spark.scale.setScalar(.16); spark.visible = false; spark.renderOrder = 10;
  return spark;
}

export class Demi {
  readonly object = new THREE.Group();
  private mode: DemiMode = "hidden";
  private trail: Vec2[] = [];
  private last: Vec2;
  private rig = buildModel();
  private time = 0;
  private held = false;
  private gesture: DemiGesture | null = null;
  private spark = buildPetSpark();
  private sparkAge = SPARK_LIFE;

  constructor(position: Vec2) {
    this.object.add(this.rig.root, this.spark);
    this.last = { ...position }; this.reset(position); this.object.visible = false;
  }

  reset(position: Vec2): void {
    this.object.position.set(position.x, 0, position.z); this.last = { ...position }; this.trail = [];
  }

  // While held the village moves Demi directly, so the follow trail stays out of the way.
  hold(gesture: DemiGesture | null): void {
    this.held = true; this.gesture = gesture;
    if (gesture === "pet") this.sparkAge = 0;
  }

  release(position: Vec2): void {
    this.held = false; this.gesture = null; this.trail = []; this.last = { ...position };
    // End the petting mote at once so it cannot linger over a measurement choice.
    this.sparkAge = SPARK_LIFE; this.spark.visible = false;
  }

  walkTo(position: Vec2): void {
    const dx = position.x - this.object.position.x, dz = position.z - this.object.position.z;
    this.object.position.set(position.x, 0, position.z);
    if (dx || dz) { this.object.rotation.y = Math.atan2(dx, dz); this.gait(); }
  }

  face(position: Vec2): void {
    this.object.rotation.y = Math.atan2(position.x - this.object.position.x, position.z - this.object.position.z);
  }

  setMode(mode: DemiMode, position: Vec2): void {
    if (mode === this.mode) return;
    this.mode = mode; this.object.visible = mode !== "hidden";
    this.trail = []; this.last = { ...position };
    this.pose(mode === "sit" || mode === "gate");
  }

  private pose(sitting: boolean): void {
    const { body, head, tail, legs, ruff } = this.rig, up = sitting ? SIT_ANGLE : 0;
    body.rotation.z = up;
    body.position.set(sitting ? -.02 : 0, sitting ? .29 : .335, 0);
    head.rotation.z = -up + (sitting ? .05 : 0);
    tail.rotation.z = sitting ? -.85 : 0;
    ruff.scale.setScalar(1);
    legs.forEach((leg, index) => { leg.rotation.z = index < 2 ? -up : -up - (sitting ? .72 : 0); });
  }

  update(position: Vec2, dt: number): void {
    this.time += dt;
    this.idle();
    this.updateSpark(dt);
    if (this.gesture !== "tilt") this.rig.head.rotation.x *= .8;
    if (this.gesture) { this.perform(this.gesture, dt); return; }
    if (this.mode !== "follow" || this.held) return;
    const distance = Math.hypot(position.x - this.last.x, position.z - this.last.z);
    if (distance > 2) { this.reset(position); return; }
    if (distance > .025) { this.trail.push({ ...position }); this.last = { ...position }; }
    if (this.trail.length < 2 || Math.hypot(position.x - this.object.position.x, position.z - this.object.position.z) < .45) { this.rest(); return; }
    let remaining = dt * 1.4;
    while (remaining > 0 && this.trail.length > 1) {
      const next = this.trail[0]!;
      const dx = next.x - this.object.position.x, dz = next.z - this.object.position.z, length = Math.hypot(dx, dz);
      if (length < 1e-5) { this.trail.shift(); continue; }
      const step = Math.min(length, remaining);
      this.object.position.x += dx / length * step; this.object.position.z += dz / length * step;
      this.object.rotation.y = Math.atan2(dx, dz); remaining -= step;
      if (step === length) this.trail.shift();
    }
    this.gait();
  }

  private gait(): void {
    const stride = this.time * 12;
    this.rig.legs.forEach((leg, index) => { leg.rotation.z = Math.sin(stride + (index === 0 || index === 3 ? 0 : Math.PI)) * .5; });
    this.rig.root.position.y = Math.abs(Math.sin(stride)) * .014;
    this.rig.head.rotation.z = Math.sin(stride * 2) * .035;
    for (const { pivot, side } of this.rig.ears) {
      pivot.rotation.z = .18 + Math.sin(stride - .6) * .12;
      pivot.rotation.x = .26 * side + Math.cos(stride) * .04 * side;
    }
  }

  // Meteor tail sway and soft starlight breath keep going in every visible mode.
  private idle(): void {
    if (this.mode === "hidden") return;
    this.rig.tail.rotation.x = Math.sin(this.time * 5.5) * .28;
    this.rig.ruff.scale.setScalar(1 + Math.sin(this.time * 3.6) * .025);
  }

  private perform(gesture: DemiGesture, dt: number): void {
    const { head, tail, root, ears } = this.rig, ease = Math.min(1, dt * 10);
    for (const leg of this.rig.legs) leg.rotation.z *= .8;
    if (gesture === "pet") {
      tail.rotation.x = Math.sin(this.time * 18) * .58;
      head.rotation.z = .2 + Math.sin(this.time * 9) * .06;
      root.position.y = Math.abs(Math.sin(this.time * 9)) * .045;
      for (const { pivot, side } of ears) {
        pivot.rotation.z = .38;
        pivot.rotation.x = .36 * side;
      }
    } else if (gesture === "sniff") {
      tail.rotation.x = Math.sin(this.time * 4.5) * .22;
      head.rotation.z += (-.56 + Math.sin(this.time * 14) * .04 - head.rotation.z) * ease;
    } else {
      head.rotation.x += (.32 - head.rotation.x) * ease;
      head.rotation.z += (.1 - head.rotation.z) * ease;
    }
  }

  private updateSpark(dt: number): void {
    this.sparkAge += dt;
    const life = this.sparkAge / SPARK_LIFE;
    this.spark.visible = life < 1;
    if (life >= 1) return;
    this.spark.position.y = .42 + life * .3;
    this.spark.rotation.y = CAMERA_YAW - this.object.rotation.y;
    this.spark.material.opacity = 1 - life * life;
  }

  private rest(): void {
    this.rig.legs.forEach(leg => { leg.rotation.z *= .8; });
    this.rig.root.position.y = 0;
    this.rig.head.rotation.z *= .8;
    for (const { pivot, side } of this.rig.ears) {
      pivot.rotation.z += (.18 - pivot.rotation.z) * .2;
      pivot.rotation.x += (.26 * side - pivot.rotation.x) * .2;
    }
  }
}
