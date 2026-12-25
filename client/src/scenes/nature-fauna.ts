import * as THREE from "three";
import type { Collider, Vec2 } from "../core/world/types";
import { Form, type Dot, type V3 } from "./nature-form";
import { blocked, seeded, type GroundSampler } from "./nature-grass";

// Vertex colors are read as linear; THREE.Color turns these sRGB hex values into linear once.
const linear = (hex: string): V3 => new THREE.Color(hex).toArray() as V3;
const mix = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
// Sanctum starling: silver-blue back, lavender wings, pearl breast, alchemy-gold beak and tail.
const SILVER = linear("#9FBADB"), PEARL = linear("#EEE8F4"), WING = linear("#9A88D4"), WING_TIP = linear("#7565B0"), BEAK = linear("#E6BE68"), TAIL = linear("#D9B062"), FEATHER = linear("#C4B1EE"), INK = linear("#231833");

/** Finishes a flyer: every colour of `Form` is a fixed one here, and moving parts carry a weight and a folded pose. */
function flyer(form: Form, wings: readonly { weight: number; folded: V3 }[], first: number): THREE.BufferGeometry {
  const geometry = form.build(), position = geometry.getAttribute("position"), color = geometry.getAttribute("color");
  const weight = new Float32Array(position.count), folded = new Float32Array(position.array);
  wings.forEach((wing, i) => { weight[first + i] = wing.weight; folded.set(wing.folded, (first + i) * 3); });
  for (let i = 0; i < color.array.length; i++) color.array[i] = Math.abs(color.array[i]!);
  geometry.setAttribute("aWing", new THREE.BufferAttribute(weight, 1));
  geometry.setAttribute("aFolded", new THREE.BufferAttribute(folded, 3));
  return geometry;
}

export function birdGeometry(): THREE.BufferGeometry {
  const form = new Form(), LEGS = .018, SIDES = 12;
  // Tail to throat as one plump loft: [z, height of the middle, half width, half height].
  const BODY = [[-.1, .058, .004, .004], [-.082, .055, .02, .016], [-.052, .051, .04, .034], [-.014, .05, .053, .046], [.022, .057, .054, .05], [.05, .072, .045, .046], [.066, .09, .032, .034]] as const;
  const plumage = (up: number, z: number) => mix(PEARL, mix(SILVER, WING, .25 * (1 - (z + .1) / .2)), THREE.MathUtils.smoothstep(up, -.15, .55));
  const loft = (rows: readonly (readonly [number, number, number, number])[]) => form.sheet(rows.map(([z, y, w, h]) => Array.from({ length: SIDES }, (_, i) => {
    const a = i / SIDES * Math.PI * 2;
    return { at: [Math.cos(a) * w, LEGS + y + Math.sin(a) * h, z] as V3, shade: plumage(Math.sin(a), z) };
  })), { closed: true, away: [0, LEGS + .055, 0] });
  loft(BODY);
  form.lump(2, u => [u.x * .042, LEGS + .102 + u.y * .042, .056 + u.z * .044], u => plumage(u.y - .3 * u.z, .09), [0, LEGS + .102, .056]);
  form.tube([[0, LEGS + .099, .092], [0, LEGS + .096, .108], [0, LEGS + .089, .127]], [.0125, .0088, 0], t => mix(BEAK, TAIL, t), 6);
  for (const side of [-1, 1]) {
    form.lump(1, u => [side * .0355 + u.x * .0085, LEGS + .109 + u.y * .0095, .076 + u.z * .0095], () => INK, [side * .0355, LEGS + .109, .076]);
    form.lump(0, u => [side * .042 + u.x * .003, LEGS + .1135 + u.y * .003, .0795 + u.z * .003], () => PEARL, [side * .0415, LEGS + .112, .079]);
    form.tube([[side * .02, LEGS + .02, .008], [side * .021, .002, .014]], [.0035, .0028], () => TAIL, 4);
    for (const toe of [-.6, 0, .6]) form.leaf({ at: [side * .021, .002, .014], yaw: Math.PI / 2 + toe, length: .021, width: .006, rise: .05, segments: 1, shape: t => 1 - .6 * t, shade: () => TAIL, up: .6 });
  }
  for (let k = -2; k <= 2; k++) form.leaf({
    at: [k * .004, LEGS + .059 - Math.abs(k) * .002, -.078], yaw: -Math.PI / 2 + k * .15, length: .1 - Math.abs(k) * .007, width: .026, rise: .1, droop: .12, fold: .1, segments: 3,
    shape: t => t >= 1 ? .3 : .55 + .45 * t, shade: t => mix(k ? TAIL : BEAK, WING_TIP, THREE.MathUtils.smoothstep(t, .7, 1) * .7), up: .5,
  });

  const first = form.vertices, wings: { weight: number; folded: V3 }[] = [];
  /** `reach` runs from 0 at the shoulder to 1 at the wing tip. Folded, the same feathers lie back along the flank like tiles. */
  const feather = (side: number, reach: number, length: number, width: number, layer: number, color: V3, tip: V3) => {
    const lead = reach < .5 ? [.022 + .136 * reach, .068 + .02 * reach, .034 + .05 * reach] : [.09 + .16 * (reach - .5), .078 - .028 * (reach - .5), .059 - .11 * (reach - .5)];
    const fan = .06 + 1.02 * reach ** 1.4, out = Math.sin(fan), back = -Math.cos(fan);
    const rows = ([[0, .75], [.5, 1], [.84, .78], [1, 0]] as const).map(([t, w]) => (w ? [-1, 1] : [0]).map((across): Dot => {
      const d = length * t, half = width / 2 * w * across;
      wings.push({ weight: THREE.MathUtils.clamp((lead[0]! + out * d - .022) / .16, .002, 1.1), folded: fold(side, reach, d * (1 + .25 * reach), half, layer) });
      return { at: [side * (lead[0]! + out * d - back * half), LEGS + lead[1]! + .004 - .12 * d + layer * .0028 + reach * .001, lead[2]! + back * d + out * half], shade: mix(color, tip, t * t) };
    }));
    form.sheet(rows, { up: .55 });
  };
  const fold = (side: number, reach: number, d: number, half: number, layer: number): V3 => {
    const z = .046 - .03 * reach - d, y = .078 - .026 * reach - d * (.3 - .22 * reach) + half * .6;
    const round = 1 - ((y - .053) / .05) ** 2 - ((z - .004) / .1) ** 2;
    return [side * (Math.max(.012 + .02 * Math.max(0, z + .13) / .1, .054 * Math.sqrt(Math.max(0, round))) + .003 + layer * .002 + reach * .002), LEGS + y, z];
  };
  for (const side of [-1, 1]) {
    for (let k = 0; k < 9; k++) feather(side, k / 8, .084 + .03 * Math.sin(k / 8 * 2.6), .037, 0, WING, WING_TIP);
    for (let k = 0; k < 7; k++) feather(side, k / 7, .055, .034, 1, FEATHER, WING);
    for (let k = 0; k < 5; k++) feather(side, k / 6.5, .026, .03, 2, SILVER, FEATHER);
  }
  return flyer(form, wings, first);
}

export function butterflyGeometry(): THREE.BufferGeometry {
  // Indigo ink, so the body reads as a dark stroke against the night meadow.
  const form = new Form(), ink = linear("#2B2448"), margin: V3 = [.34, .3, .5], heart: V3 = [.74, .7, .82], cell: V3 = [1, 1, 1], pale: V3 = [1.12, 1.1, 1.06];
  form.tube([[0, .001, .032], [0, .003, .018], [0, .002, 0], [0, -.001, -.044]], [.004, .0062, .0052, 0], () => ink, 6);
  form.lump(0, u => [u.x * .006, .004 + u.y * .006, .036 + u.z * .006], () => ink, [0, .004, .036]);
  for (const side of [-1, 1]) {
    form.tube([[side * .002, .007, .038], [side * .011, .017, .056], [side * .021, .02, .072]], [.0013, .0011, .0011], () => ink, 3);
    form.lump(0, u => [side * .0215 + u.x * .0027, .0202 + u.y * .0027, .0735 + u.z * .0027], () => ink, [side * .0215, .0202, .0735]);
  }
  const first = form.vertices, wings: { weight: number; folded: V3 }[] = [];
  // Outlines from the leading edge round to the trailing one; the little dips between them scallop the margin.
  const FORE = [[.03, .034], [.068, .052], [.096, .052], [.1, .036], [.092, .024], [.094, .01], [.082, .002], [.074, -.008], [.042, -.01]] as const;
  const HIND = [[.044, -.004], [.074, -.01], [.08, -.024], [.07, -.034], [.072, -.05], [.058, -.056], [.052, -.074], [.038, -.068], [.022, -.05]] as const;
  for (const side of [-1, 1]) for (const [outline, z, y] of [[FORE, .012, .002], [HIND, -.006, 0]] as const) {
    const at = (t: number, [ox, oz]: readonly [number, number], shade: V3): Dot => {
      const p: V3 = [side * (.004 + (ox - .004) * t), y + .004 * Math.sin(t * Math.PI), z + (oz - z) * t];
      wings.push({ weight: 1, folded: p });
      return { at: p, shade };
    };
    form.sheet([[at(0, outline[0], heart)], outline.map(p => at(.46, p, cell)), outline.map((p, i) => at(.8, p, i % 2 ? pale : cell)), outline.map(p => at(1, p, margin))], { up: .5 });
  }
  return flyer(form, wings, first);
}

// Wings fold in and flap in the vertex shader, driven by one per-instance vec2: (flap phase, wing spread 0..1).
function faunaMaterial(kind: "bird" | "butterfly"): THREE.MeshLambertMaterial {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  material.customProgramCacheKey = () => `nature-${kind}`;
  material.onBeforeCompile = shader => {
    const bird = kind === "bird";
    // Folding turns a wing over, so its feathers show their back faces and the folded normal points inward.
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nattribute float aWing;\nattribute vec3 aFolded;\nattribute vec2 aFlap;")
      .replace("#include <beginnormal_vertex>", `#include <beginnormal_vertex>\n${bird
        ? "if (aWing > .001) objectNormal = normalize(mix(vec3(-sign(position.x) * .6, -.8, 0.), objectNormal, aFlap.y));"
        : "if (aWing > .5) { float a = sin(aFlap.x) * .95; objectNormal = normalize(objectNormal * vec3(1., cos(a), 1.) + vec3(-sign(position.x) * sin(a), 0., 0.)); }"}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>\n${bird
        ? "transformed = mix(aFolded, transformed, aFlap.y); transformed.y += aWing * sin(aFlap.x) * .1 * aFlap.y;"
        : "if (aWing > .5) { float a = sin(aFlap.x) * .95; float ax = abs(position.x); transformed.x = sign(position.x) * ax * cos(a); transformed.y += ax * sin(a); }"}`);
  };
  return material;
}

function flyerMesh(scene: THREE.Scene, kind: "bird" | "butterfly", capacity: number, name: string): THREE.InstancedMesh {
  const geometry = kind === "bird" ? birdGeometry() : butterflyGeometry();
  geometry.setAttribute("aFlap", new THREE.InstancedBufferAttribute(new Float32Array(capacity * 2), 2).setUsage(THREE.DynamicDrawUsage));
  const mesh = new THREE.InstancedMesh(geometry, faunaMaterial(kind), capacity);
  mesh.frustumCulled = false; mesh.name = name; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3).fill(1), 3);
  scene.add(mesh);
  return mesh;
}

type Rest = { home: THREE.Vector3; yaw: number; state: "perched" | "flying" | "gone"; time: number; velocity: THREE.Vector3; peck: number; nextPeck: number; turnAt: number; phase: number; position: THREE.Vector3; heading: number };
type Flock = { start: THREE.Vector3; end: THREE.Vector3; time: number; duration: number; offsets: THREE.Vector3[] };

const FLOCK_SLOTS = 5;
const SCARE_RADIUS = 1.7;
// The models are modeled at sparrow size; at game zoom that is a handful of pixels, so draw them larger.
const BIRD_SCALE = 1.65;

/**
 * Small birds that sit in the grass and burst into flight when the player walks up to them, plus the odd flock crossing the sky.
 * Nothing here looks at dialogue, choices, or results: the only trigger is how close the player is.
 */
export class Birds {
  private readonly mesh: THREE.InstancedMesh;
  private readonly resting: Rest[] = [];
  private flock?: Flock;
  private nextFlock = 9;
  private readonly random = seeded(4242);
  private readonly dummy = new THREE.Object3D();
  private readonly color = new THREE.Color();
  private readonly tmp = new THREE.Vector3();
  private time = 0;

  constructor(scene: THREE.Scene, ground: GroundSampler, colliders: Collider[], anchors: Vec2[]) {
    const random = seeded(99), taken: Vec2[] = [];
    const spot = (anchor: Vec2): Vec2 | undefined => {
      for (let tries = 0; tries < 80; tries++) {
        const angle = random() * Math.PI * 2, distance = 2.1 + random() * 1.8, x = anchor.x + Math.cos(angle) * distance, z = anchor.z + Math.sin(angle) * distance;
        if (ground.grass(x, z) && !blocked(x, z, colliders, .25) && taken.every(t => Math.hypot(t.x - x, t.z - z) > 3)) return { x, z };
      }
      return undefined;
    };
    for (const anchor of anchors) { const p = spot(anchor); if (p) taken.push(p); }
    this.mesh = flyerMesh(scene, "bird", taken.length + FLOCK_SLOTS, "birds");
    taken.forEach((p, i) => {
      const home = new THREE.Vector3(p.x, ground.height(p.x, p.z), p.z), yaw = random() * Math.PI * 2;
      this.resting.push({ home, yaw, state: "perched", time: 0, velocity: new THREE.Vector3(), peck: -1, nextPeck: 1 + random() * 3, turnAt: 2 + random() * 5, phase: random() * 6, position: home.clone(), heading: yaw });
      this.mesh.setColorAt(i, this.color.setRGB(.9 + random() * .25, .9 + random() * .15, .9 + random() * .2));
    });
    for (let i = 0; i < FLOCK_SLOTS; i++) this.mesh.setColorAt(taken.length + i, this.color.setRGB(.5, .52, .62));
    this.mesh.instanceColor!.needsUpdate = true;
    this.hideAll();
  }

  private hideAll(): void {
    this.dummy.scale.setScalar(0); this.dummy.updateMatrix();
    for (let i = 0; i < this.mesh.count; i++) this.mesh.setMatrixAt(i, this.dummy.matrix);
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  get perchedCount(): number { return this.resting.filter(b => b.state === "perched").length; }
  get flyingCount(): number { return this.resting.filter(b => b.state === "flying").length + (this.flock ? this.flock.offsets.length : 0); }
  /** Makes a flock cross the view right away (development and capture hook). */
  summonFlock(camera: THREE.OrthographicCamera): void { this.spawnFlock(camera); }

  private spawnFlock(camera: THREE.OrthographicCamera): void {
    const direction = camera.getWorldDirection(new THREE.Vector3()), height = 1.7 + this.random() * .9, ny = .45 + this.random() * .21;
    const ends = [-1.35, 1.35].map(nx => {
      const p = new THREE.Vector3(nx, ny, 0).unproject(camera);
      return p.addScaledVector(direction, (height - p.y) / direction.y);
    });
    const [a, b] = this.random() < .5 ? ends as [THREE.Vector3, THREE.Vector3] : [ends[1]!, ends[0]!];
    const count = 3 + Math.floor(this.random() * 3);
    const forward = b.clone().sub(a).normalize(), side = new THREE.Vector3(-forward.z, 0, forward.x);
    const offsets = Array.from({ length: count }, (_, i) => {
      const row = Math.ceil(i / 2);
      return forward.clone().multiplyScalar((1 - row) * .46).addScaledVector(side, (i % 2 ? 1 : -1) * row * .46);
    });
    this.flock = { start: a, end: b, time: 0, duration: a.distanceTo(b) / 3.1, offsets };
  }

  private onScreen(point: THREE.Vector3, camera: THREE.OrthographicCamera): boolean {
    this.tmp.copy(point).project(camera);
    return Math.abs(this.tmp.x) < 1.15 && Math.abs(this.tmp.y) < 1.25;
  }

  update(dt: number, player: THREE.Vector3, camera: THREE.OrthographicCamera, animate: boolean): void {
    const calm = !animate;
    // A frozen flight can obscure a speaker for the entire conversation.
    if (calm) { dt = 0; this.flock = undefined; }
    this.time += dt;
    const flap = this.mesh.geometry.getAttribute("aFlap") as THREE.InstancedBufferAttribute;
    let shown = false;
    this.resting.forEach((bird, i) => {
      const d = this.dummy;
      if (bird.state === "perched") {
        if (!calm && Math.hypot(player.x - bird.home.x, player.z - bird.home.z) < SCARE_RADIUS) {
          const away = Math.atan2(bird.home.x - player.x, bird.home.z - player.z) + (this.random() - .5) * 1.1;
          bird.state = "flying"; bird.time = 0; bird.heading = away; bird.position.copy(bird.home); bird.velocity.set(Math.sin(away) * 2.1, 1.1, Math.cos(away) * 2.1);
        } else {
          bird.nextPeck -= dt; bird.turnAt -= dt;
          if (bird.peck < 0 && bird.nextPeck < 0) { bird.peck = 0; bird.nextPeck = 1.6 + this.random() * 3.5; }
          if (bird.turnAt < 0) { bird.yaw += (this.random() - .5) * 1.8; bird.turnAt = 2.5 + this.random() * 5; }
          let pitch = 0;
          if (bird.peck >= 0) { bird.peck += dt / .5; pitch = Math.sin(Math.min(bird.peck, 1) * Math.PI) * .6; if (bird.peck >= 1) bird.peck = -1; }
          d.position.copy(bird.home); d.rotation.set(pitch, bird.yaw, 0); d.scale.setScalar(BIRD_SCALE);
          flap.setXY(i, 0, 0);
        }
      }
      if (calm && bird.state === "flying") { bird.state = "gone"; bird.time = 0; }
      if (bird.state === "flying") {
        bird.time += dt; bird.phase += dt * 24;
        bird.velocity.y = Math.max(.3, 1.1 - bird.time * .15);
        bird.position.addScaledVector(bird.velocity, dt);
        d.position.copy(bird.position); d.rotation.set(-.3, bird.heading, 0); d.scale.setScalar(BIRD_SCALE); flap.setXY(i, bird.phase, 1);
        if (bird.time > 7 && (!this.onScreen(bird.position, camera) || bird.time > 20)) { bird.state = "gone"; bird.time = 0; }
      } else if (bird.state === "gone") {
        bird.time += dt; d.scale.setScalar(0);
        // Settle back at the same spot only after the player is away and it is out of view, so nothing visibly pops.
        if (bird.time > 12 && Math.hypot(player.x - bird.home.x, player.z - bird.home.z) > SCARE_RADIUS * 3 && !this.onScreen(bird.home, camera)) { bird.state = "perched"; bird.position.copy(bird.home); bird.peck = -1; }
      }
      d.updateMatrix(); this.mesh.setMatrixAt(i, d.matrix); if (bird.state !== "gone" && this.onScreen(d.position, camera)) shown = true;
    });
    this.updateFlock(dt, camera, flap);
    this.mesh.instanceMatrix.needsUpdate = true; flap.needsUpdate = true; this.mesh.visible = shown || !!this.flock;
  }

  private updateFlock(dt: number, camera: THREE.OrthographicCamera, flap: THREE.InstancedBufferAttribute): void {
    const base = this.resting.length, d = this.dummy;
    if (!this.flock) {
      this.nextFlock -= dt; if (this.nextFlock <= 0 && dt > 0) { this.spawnFlock(camera); this.nextFlock = 24 + this.random() * 26; }
    }
    const flock = this.flock;
    for (let i = 0; i < FLOCK_SLOTS; i++) {
      const offset = flock?.offsets[i];
      if (!flock || !offset) { d.scale.setScalar(0); d.updateMatrix(); this.mesh.setMatrixAt(base + i, d.matrix); continue; }
      if (i === 0) flock.time += dt;
      const t = flock.time / flock.duration;
      d.position.lerpVectors(flock.start, flock.end, t).add(offset);
      d.position.y += Math.sin(this.time * 2 + i) * .04;
      const dx = flock.end.x - flock.start.x, dz = flock.end.z - flock.start.z;
      d.rotation.set(0, Math.atan2(dx, dz), Math.sin(this.time * 3 + i) * .12); d.scale.setScalar(BIRD_SCALE * 1.1);
      d.updateMatrix(); this.mesh.setMatrixAt(base + i, d.matrix);
      flap.setXY(base + i, this.time * (17 + i) + i, 1);
    }
    if (flock && flock.time > flock.duration) this.flock = undefined;
  }

  set visible(value: boolean) { this.mesh.visible = value; }
}

type Flutter = { cx: number; cy: number; cz: number; rx: number; rz: number; wx: number; wz: number; px: number; pz: number; rate: number; phase: number };

/** Butterflies loop lazily around flower patches. */
export class Butterflies {
  private readonly mesh: THREE.InstancedMesh;
  private readonly flutters: Flutter[] = [];
  private readonly dummy = new THREE.Object3D();
  private readonly ahead = new THREE.Vector3();
  private readonly tmp = new THREE.Vector3();
  private time = 0;

  constructor(scene: THREE.Scene, flowers: Vec2[], avoid: (x: number, z: number) => boolean) {
    const random = seeded(77), spots: Vec2[] = [];
    for (const f of flowers.map(f => ({ f, k: random() })).sort((a, b) => a.k - b.k).map(entry => entry.f)) {
      if (spots.length < 9 && !avoid(f.x, f.z) && spots.every(s => Math.hypot(s.x - f.x, s.z - f.z) > 3.2)) spots.push(f);
    }
    // Night sanctum wings: lavender, star blue, pale gold, star coral and pearl. No pure white, which glares at night.
    const palette = ["#C9B8F5", "#DCEEFF", "#F6E7BE", "#F7B3BF", "#E9E3F1"].map(hex => new THREE.Color(hex));
    this.mesh = flyerMesh(scene, "butterfly", Math.max(1, spots.length), "butterflies");
    spots.forEach((s, i) => {
      this.flutters.push({ cx: s.x, cy: .3 + random() * .25, cz: s.z, rx: .5 + random() * .55, rz: .4 + random() * .5, wx: .35 + random() * .3, wz: .3 + random() * .3, px: random() * 6.28, pz: random() * 6.28, rate: 13 + random() * 5, phase: random() * 6 });
      this.mesh.setColorAt(i, palette[i % palette.length]!);
    });
    this.mesh.instanceColor!.needsUpdate = true;
  }

  get count(): number { return this.flutters.length; }

  private place(f: Flutter, t: number, into: THREE.Vector3): THREE.Vector3 {
    return into.set(f.cx + f.rx * Math.sin(f.wx * t + f.px) + f.rx * .3 * Math.sin(f.wx * 2.7 * t), f.cy + .1 * Math.sin(f.wx * 1.9 * t + f.pz), f.cz + f.rz * Math.cos(f.wz * t + f.pz));
  }

  update(dt: number, animate: boolean, camera: THREE.OrthographicCamera): void {
    if (!animate) dt = 0;
    this.time += dt;
    const flap = this.mesh.geometry.getAttribute("aFlap") as THREE.InstancedBufferAttribute, d = this.dummy;
    let shown = false;
    this.flutters.forEach((f, i) => {
      this.place(f, this.time, d.position); this.place(f, this.time + .15, this.ahead);
      d.rotation.set(0, Math.atan2(this.ahead.x - d.position.x, this.ahead.z - d.position.z), Math.sin(this.time * f.wx * 3 + f.px) * .25);
      d.scale.setScalar(1.8); d.updateMatrix(); this.mesh.setMatrixAt(i, d.matrix); this.tmp.copy(d.position).project(camera); if (Math.abs(this.tmp.x) < 1.1 && Math.abs(this.tmp.y) < 1.2) shown = true;
      // Wings beat in short bursts with a glide in between.
      const burst = Math.sin(this.time * .9 + f.pz * 3) > -.55 ? 1 : .15;
      f.phase += dt * f.rate * burst;
      flap.setXY(i, f.phase, 1);
    });
    this.mesh.instanceMatrix.needsUpdate = true; flap.needsUpdate = true; this.mesh.visible = shown;
  }

  set visible(value: boolean) { this.mesh.visible = value; }
}
