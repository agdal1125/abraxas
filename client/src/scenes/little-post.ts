import * as THREE from "three";
import { gold, pearl } from "./ornaments";
import type { MoteBursts } from "./juice";
import type { Vec2 } from "../core/world/types";

// Paper folds along its spine. Both wings use the same crease and the same
// material, so the whole messenger takes one draw while it is in flight.
function makeBird() {
  const coords: number[] = [], tints: number[] = [], fold: number[] = [];
  type Vertex = [number, number, number];
  function triangle(color: string, a: Vertex, b: Vertex, c: Vertex, wing = false) {
    const tint = new THREE.Color(color);
    for (const [x, y, z] of [a, b, c]) {
      coords.push(x, y, z);
      tints.push(tint.r, tint.g, tint.b);
      if (wing) {
        const span = Math.abs(x) - .025;
        fold.push(x - Math.sign(x) * span * .46, y - span * 1.34, z);
      } else fold.push(x, y, z);
    }
  }
  for (const s of [-1, 1]) {
    const neck: Vertex = [.025 * s, 0, .068], rump: Vertex = [.025 * s, 0, -.063];
    const tip: Vertex = [.261 * s, .148, -.056], pleat: Vertex = [.126 * s, .066, -.116];
    triangle(pearl, neck, tip, rump, true);
    triangle("#f4b966", rump, tip, pleat, true);
    triangle(gold, rump, neck, [0, -.068, 0]);
    triangle("#fffdf5", neck, [0, .128, .135], [0, -.068, 0]);
    triangle("#ffa044", [0, .128, .135], [.014 * s, .089, .113], [0, .083, .209]);
    triangle("#ffd984", rump, [0, -.068, 0], [.043 * s, .078, -.204]);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(coords, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(tints, 3));
  geo.morphAttributes.position = [new THREE.Float32BufferAttribute(fold, 3)];
  const bird = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false }));
  bird.name = "paper-bird";
  bird.visible = false;
  return bird;
}

export class LittlePost {
  private bird = makeBird();
  private from = new THREE.Vector3();
  private to = new THREE.Vector3();
  private duration = 1;
  private elapsed = 0;
  private lastSpark = 0;

  constructor(scene: THREE.Scene, private motes: MoteBursts) { scene.add(this.bird); }

  send(origin: Vec2, destination: Vec2): void {
    this.from.set(origin.x, .43, origin.z);
    this.to.set(destination.x, .51, destination.z);
    this.elapsed = this.lastSpark = 0;
    this.duration = Math.min(1.9, .78 + this.from.distanceTo(this.to) * .2);
    this.bird.rotation.order = "YXZ";
    this.bird.rotation.y = Math.atan2(destination.x - origin.x, destination.z - origin.z);
    this.bird.visible = true;
    this.update(0, false);
  }

  update(dt: number, quiet: boolean): void {
    const bird = this.bird;
    if (!bird.visible) return;
    if (quiet) { bird.visible = false; return; }
    this.elapsed += dt;
    const u = Math.min(1, this.elapsed / this.duration), arc = Math.sin(u * Math.PI);
    bird.position.lerpVectors(this.from, this.to, u * u * (3 - 2 * u));
    bird.position.y += arc * .94;
    bird.rotation.x = -.64 * Math.cos(u * Math.PI);
    bird.rotation.z = .23 * Math.sin(u * Math.PI * 2);
    bird.scale.setScalar(Math.min(1.19, u * 8, (1 - u) * 9));
    bird.morphTargetInfluences![0] = .5 - .5 * Math.cos(23 * this.elapsed);
    if (u === 1 || this.elapsed - this.lastSpark > .225) {
      this.motes.burst(bird.position, u === 1 ? .95 : .245, u === 1 ? 12 : 3);
      this.lastSpark = this.elapsed;
    }
    if (u === 1) bird.visible = false;
  }
}
