import * as THREE from "three";
import type { Collider, Vec2 } from "../core/world/types";
import { blocked, seeded, type GroundSampler } from "./nature-grass";
import { reveal } from "./nature-reveal";

type Vertex = [number, number, number];

/** Collects flat-shaded triangles with a per-vertex color and wing weight. */
class Mesher {
  positions: number[] = []; colors: number[] = []; wings: number[] = [];
  tri(a: Vertex, b: Vertex, c: Vertex, color: Vertex, wing: [number, number, number] = [0, 0, 0]): this {
    [a, b, c].forEach((v, i) => { this.positions.push(...v); this.colors.push(...color); this.wings.push(wing[i]!); });
    return this;
  }
  build(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(this.colors, 3));
    geometry.setAttribute("aWing", new THREE.Float32BufferAttribute(this.wings, 1));
    geometry.computeVertexNormals();
    return geometry;
  }
}

// Vertex colors are read as linear; THREE.Color turns these sRGB hex values into linear once.
const linear = (hex: string): Vertex => new THREE.Color(hex).toArray() as Vertex;
// Sanctum starling: silver-blue back, lavender wings, pearl breast, alchemy-gold beak and tail.
const SILVER = linear("#9FBADB"), PEARL = linear("#EEE8F4"), WING = linear("#9A88D4"), WING_TIP = linear("#7565B0"), BEAK = linear("#E6BE68"), TAIL = linear("#D9B062");

function birdGeometry(): THREE.BufferGeometry {
  const m = new Mesher();
  const feather = linear("#c4b1ee"), eye = linear("#231833");
  const plumage = (y: number, z: number, width: number, height: number, depth: number) => {
    const p = new THREE.SphereGeometry(1, 7, 4).scale(width, height, depth).translate(0, y, z).toNonIndexed().getAttribute("position");
    const vertex = (i: number): Vertex => [p.getX(i), p.getY(i), p.getZ(i)];
    for (let i = 0; i < p.count; i += 3) m.tri(vertex(i), vertex(i + 1), vertex(i + 2), p.getY(i) < y ? PEARL : SILVER);
  };
  plumage(.048, -.006, .052, .046, .083);
  plumage(.084, .061, .041, .042, .046);
  for (const s of [-1, 1]) {
    m.tri([0, .074, .142], [s * .019, .077, .097], [0, .093, .091], BEAK)
      .tri([0, .074, .142], [0, .064, .089], [s * .019, .077, .097], BEAK);
    const x = s * .036;
    m.tri([x, .101, .078], [x + .005 * s, .083, .071], [x - .011 * s, .086, .099], eye);
    m.tri([0, .04, -.047], [s * .023, .052, -.046], [s * .045, .053, -.146], TAIL)
      .tri([0, .04, -.047], [s * .045, .053, -.146], [0, .05, -.117], WING_TIP);
    // The roots sit inside the breast, including at the top and bottom of a wingbeat.
    const shoulder: Vertex = [s * .023, .066, .03], back: Vertex = [s * .023, .054, -.043];
    const bend: Vertex = [s * .09, .077, .054], tip: Vertex = [s * .171, .062, -.013], rear: Vertex = [s * .117, .056, -.078];
    m.tri(shoulder, bend, back, WING, [0, .45, 0]).tri(bend, tip, rear, WING_TIP, [.45, 1, .8])
      .tri(bend, rear, back, feather, [.45, .8, 0]);
  }
  return m.build();
}

function butterflyGeometry(): THREE.BufferGeometry {
  const m = new Mesher(), ink = linear("#373256"), rim = linear("#665789");
  const silk = linear("#FFF3C9"), pearl = linear("#FFFFFC"), vein = linear("#B69481");
  // A notched swallowtail with a light window in each forewing. Share the hinge with the thorax.
  for (const s of [-1, 1]) {
    const point = (x: number, z: number, y = 0): Vertex => [s * x, y, z];
    const root = point(0, .014), waist = point(0, -.012), tip = point(.088, .048);
    const crown = point(.073, .059), edge = point(.081, .01), notch = point(.053, -.011);
    const spot = point(.057, .027, .004), tail = point(.05, -.065), lobe = point(.065, -.032);
    m.tri(root, crown, spot, silk).tri(crown, tip, spot, rim).tri(tip, edge, spot, ink)
      .tri(edge, notch, spot, rim).tri(notch, root, spot, pearl).tri(root, notch, waist, vein);
    m.tri(waist, notch, lobe, silk).tri(waist, lobe, point(.026, -.046), vein)
      .tri(point(.026, -.046), lobe, tail, ink).tri(point(.026, -.046), point(0, -.032), waist, silk);
    m.tri(point(0, .037, .005), point(.008, .012, .005), point(0, -.045, .005), ink);
  }
  return m.build();
}

// Wings fold in and flap in the vertex shader, driven by one per-instance vec2: (flap phase, wing spread 0..1).
function faunaMaterial(kind: "bird" | "butterfly"): THREE.MeshLambertMaterial {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, flatShading: true });
  material.customProgramCacheKey = () => `nature-${kind}`;
  material.onBeforeCompile = shader => {
    const motion = kind === "bird"
      ? `if (aWing > .01) { float s = sign(position.x); transformed.x = s * mix(.054, abs(position.x), aFlap.y); transformed.y += aWing * sin(aFlap.x) * .1 * aFlap.y; transformed.z += aWing * (1. - aFlap.y) * -.03; }`
      : `float a = .34 + sin(aFlap.x) * .81; transformed.x *= cos(a); transformed.y += abs(position.x) * sin(a);`;
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nattribute float aWing;\nattribute vec2 aFlap;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>\n${motion}`);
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
    this.updateFlock(dt, player, camera, flap);
    this.mesh.instanceMatrix.needsUpdate = true; flap.needsUpdate = true; this.mesh.visible = shown || !!this.flock;
  }

  private updateFlock(dt: number, player: THREE.Vector3, camera: THREE.OrthographicCamera, flap: THREE.InstancedBufferAttribute): void {
    const base = this.resting.length, d = this.dummy;
    if (!this.flock) {
      this.nextFlock -= dt; if (this.nextFlock <= 0 && dt > 0) { this.spawnFlock(camera); this.nextFlock = 24 + this.random() * 26; }
    }
    const flock = this.flock;
    // Keep the whole V above the silhouette even if the player moves under it mid-flight.
    let lift = 0;
    if (flock) {
      this.tmp.copy(player).y += 1.05;
      const head = this.tmp.project(camera).y;
      let low = Infinity;
      for (const offset of flock.offsets) low = Math.min(low, this.tmp.copy(flock.start).add(offset).project(camera).y);
      const up = camera.projectionMatrix.elements[5] * camera.matrixWorldInverse.elements[5];
      if (up > 0) lift = Math.max(0, (head - low) / up);
    }
    for (let i = 0; i < FLOCK_SLOTS; i++) {
      const offset = flock?.offsets[i];
      if (!flock || !offset) { d.scale.setScalar(0); d.updateMatrix(); this.mesh.setMatrixAt(base + i, d.matrix); continue; }
      if (i === 0) flock.time += dt;
      const t = flock.time / flock.duration;
      d.position.lerpVectors(flock.start, flock.end, t).add(offset);
      d.position.y += lift + Math.sin(this.time * 2 + i) * .04;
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
    const palette = ["#FFE1A6", "#B6F7EF", "#F6E7BE", "#FFB9A0", "#DCEEFF"].map(hex => new THREE.Color(hex));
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
      // Draw down to a point before a wing can look like a piece of a face or cloak.
      const p = this.tmp.copy(d.position).applyMatrix4(camera.matrixWorldInverse);
      let scale = 1;
      for (const c of reveal.uReveal.value) {
        if (!c.w) break;
        const dx = p.x - c.x, dy = (p.y - c.y) * .8;
        scale = Math.min(scale, THREE.MathUtils.smoothstep(dx * dx + dy * dy, .37 ** 2, .73 ** 2));
      }
      d.scale.setScalar(scale); d.updateMatrix(); this.mesh.setMatrixAt(i, d.matrix);
      p.applyMatrix4(camera.projectionMatrix);
      if (scale && Math.abs(p.x) < 1.1 && Math.abs(p.y) < 1.2) shown = true;
      // Wings beat in short bursts with a glide in between.
      const burst = Math.sin(this.time * .9 + f.pz * 3) > -.55 ? 1 : .15;
      f.phase += dt * f.rate * burst;
      flap.setXY(i, f.phase, 1);
    });
    this.mesh.instanceMatrix.needsUpdate = true; flap.needsUpdate = true; this.mesh.visible = shown;
  }

  set visible(value: boolean) { this.mesh.visible = value; }
}
