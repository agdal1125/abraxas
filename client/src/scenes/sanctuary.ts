import * as THREE from "three";
import type { Halo } from "./dream-effects";
import { MAX_FRAGMENTS } from "../core/fragments";
import { applyReveal } from "./nature-reveal";
import type { Collider, Vec2 } from "../core/world/types";

const slate = "#464465", brass = "#d89b57", gold = "#ffe393", pearl = "#fff5d2";
const face = Math.PI / 4;

// Bake the little painted shapes into one draw per moving part, with no material per colour.
export function paintedBatch() {
  const positions: number[] = [], colors: number[] = [];
  function add(shape: THREE.BufferGeometry, color: string, x: number, y: number, z: number, yaw = 0) {
    const geometry = shape.index ? shape.toNonIndexed() : shape;
    geometry.rotateY(yaw).translate(x, y, z);
    const p = geometry.getAttribute("position"), c = new THREE.Color(color);
    for (let i = 0; i < p.count; i++) {
      positions.push(p.getX(i), p.getY(i), p.getZ(i));
      colors.push(c.r, c.g, c.b);
    }
  }
  function mesh(lit = true) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    if (lit) geometry.computeVertexNormals();
    return new THREE.Mesh(geometry, lit ? new THREE.MeshLambertMaterial({ vertexColors: true })
      : new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
  }
  return { add, mesh, count: () => positions.length / 3 };
}

export class Sanctuary {
  readonly colliders: Collider[] = [];
  readonly halos: Halo[] = [];
  private wheels: THREE.Mesh[] = [];
  private lights: THREE.Mesh;
  private ends = [0];
  private festivalTime?: number;
  private tips: { vertex: number; y: number; delay: number }[] = [];

  constructor(scene: THREE.Scene, height: (x: number, z: number) => number, props: (Vec2 & { asset: string })[]) {
    const stone = paintedBatch(), glass = paintedBatch(), stars = paintedBatch();
    const gem = (r: number, h: number) => new THREE.OctahedronGeometry(r).scale(1, h, 1);
    const drum = (top: number, base: number, h: number) => new THREE.CylinderGeometry(top, base, h, 8);
    const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
    // Different skylines for the archive spires, the copper vent and the observatory.
    for (const { x, z, asset } of props) {
      if (asset === "memory-gate") {
        this.halos.push({ x, y: height(x, z) + .82, z: z + .26, tone: "#dfc0ff" });
      }
      if (asset !== "entrance-house") continue;
      const y = height(x, z);
      if (x < 0) {
        stone.add(drum(.12, .49, .58), "#645498", x, y + 1.66, z);
        stone.add(drum(.12, .22, .09), brass, x, y + 1.89, z);
        glass.add(gem(.108, 2), "#96d9fe", x, y + 2.05, z);
      } else if (z < 4 && x > 6) {
        for (const side of [-1, 1]) {
          stone.add(drum(.12, .14, .65), "#a56758", x + side * .35, y + 1.02, z);
          stone.add(drum(.16, .16, .07), brass, x + side * .35, y + 1.34, z);
        }
      } else if (x < 6) {
        stone.add(new THREE.TorusGeometry(.29, .025, 5, 20), brass, x, y + 1.59, z, face);
        stone.add(new THREE.TorusGeometry(.29, .018, 5, 20).rotateX(1.2), brass, x, y + 1.59, z, face);
        glass.add(gem(.075, 1.5), pearl, x, y + 1.63, z);
      }
    }
    // The processional walk passes between paired pinwheels and chipped stone posts.
    for (const [x, z, h] of [[4.37, 4.27, .74], [3.75, 2.8, .59], [2.92, 6.08, .56]] as const) {
      const y = height(x, z), blades = paintedBatch();
      stone.add(drum(.02, .035, h), brass, x, y + h / 2, z);
      stone.add(drum(.065, .12, .15), slate, x, y + .075, z);
      for (let i = 0; i < 5; i++) {
        const angle = i * Math.PI * .4;
        blades.add(gem(.066, 1.95).rotateZ(-.42).translate(0, .115, 0).rotateZ(angle), i % 2 ? "#82e4ed" : gold, 0, 0, 0);
      }
      blades.add(gem(.046, 1), pearl, 0, 0, .06);
      const wheel = blades.mesh(false);
      applyReveal(wheel.material);
      wheel.position.set(x, y + h, z); wheel.rotation.y = face;
      this.wheels.push(wheel); scene.add(wheel);
    }
    for (const [x, z, h] of [[1.14, 4.04, .49], [.97, 3.46, .35], [.49, 2.61, .72]] as const) {
      const y = height(x, z), w = h * .56;
      this.colliders.push({ type: "circle", x, z, radius: w * .5 });
      stone.add(box(w + .1, .1, .28), slate, x, y + .05, z, face);
      stone.add(box(w, h * .84, .15), "#766c98", x, y + h * .42, z, face);
      stone.add(drum(.044, w * .69, h * .21).scale(1, 1, .48), "#bbb1d7", x, y + h * .94, z, face);
      stone.add(box(w * .83, h * .61, .16), "#343259", x, y + h * .51, z, face);
      stone.add(box(w + .01, .019, .17), brass, x, y + h * .84, z, face);
      for (const i of [-1, 0, 1]) {
        const dx = i * w * .14;
        glass.add(gem(i ? .016 : .035, 1.55), gold, x + .062 + dx, y + h * (.54 + i * .18), z + .062 - dx);
      }
    }
    // The market cart has a ridged canopy, scalloped valance and bottles of starlight.
    const mx = 3.12, mz = 1.18;
    this.colliders.push({ type: "box", x: mx, z: mz, halfX: .49, halfZ: .23, rot: 0 });
    stone.add(box(.96, .21, .38), "#785462", mx, .19, mz);
    stone.add(box(1.02, .045, .48), "#d89f75", mx, .31, mz);
    for (const side of [-1, 1]) {
      stone.add(drum(.019, .03, .84), brass, mx + side * .45, .42, mz);
      stone.add(new THREE.TorusGeometry(.135, .028, 4, 10), slate, mx + side * .34, .15, mz + .21);
      stone.add(gem(.052, 1), brass, mx + side * .34, .15, mz + .21);
      stone.add(gem(.055, 1.55), brass, mx + side * .45, .97, mz);
    }
    for (let i = -3; i <= 3; i++) {
      const x = mx + i * .146, cloth = i % 2 ? "#98628b" : "#edbb95";
      for (const side of [-1, 1]) stone.add(box(.147, .036, .365).rotateX(side * .49), cloth, x, .814, mz + side * .155);
      stone.add(drum(.077, .03, .085).scale(1, 1, .34), cloth, x, .685, mz + .31);
      glass.add(gem(.017, 1.5), gold, x, .63, mz + .31);
      const bottle = i % 2 ? "#69cddb" : "#b48be1";
      stone.add(drum(.04, .062, .112), bottle, x, .39, mz + .13);
      stone.add(drum(.024, .025, .056), brass, x, .46, mz + .13);
      glass.add(gem(.025, 1.3), i % 2 ? "#a4faff" : pearl, x, .5, mz + .13);
    }

    // Repeat each guardian's motif once farther along its road.
    for (const [kind, x, z] of [
      ["sun", -1.57, .05], ["sun", -.31, -2.57],
      ["moon", -2.22, .17], ["moon", -5.43, -.75], ["moon", -8.34, -2.42],
      ["ember", 3.76, -.83], ["ember", 4.56, -2.39], ["ember", 7.23, -4.09],
      ["gear", 4.86, 2.83], ["gear", 6.12, 5.02], ["gear", 9.44, 6.99],
    ] as const) {
      const y = height(x, z);
      stone.add(drum(.14, .2, .15), slate, x, y + .075, z);
      stone.add(drum(.145, .145, .035), brass, x, y + .15, z);
      stone.add(drum(.113, .143, .052), "#635887", x, y + .193, z);
      stone.add(drum(.117, .117, .016), "#f8c477", x, y + .222, z);
      if (kind === "moon") {
        this.halos.push({ x, y: y + .5, z, tone: "#788dfc" });
        stone.add(new THREE.TorusGeometry(.154, .016, 5, 20, 4.3).rotateZ(2.55), brass, x, y + .465, z, face);
        for (const i of [-1, 0, 1]) {
          stone.add(gem(.105, i ? 1.65 : 3).rotateZ(-i * .4), i ? "#a584ee" : "#55cfff", x + i * .11, y + (i ? .23 : .35), z);
          glass.add(gem(.029, 2), "#bafbff", x + i * .16, y + (i ? .38 : .62), z);
        }
      } else if (kind === "gear") {
        this.halos.push({ x, y: y + .38, z, tone: "#238b83" });
        const cog = new THREE.TorusGeometry(.17, .042, 5, 16);
        stone.add(cog, brass, x, y + .38, z, face);
        for (let i = 0; i < 8; i++) stone.add(box(.064, .08, .072).translate(0, .21, 0).rotateZ(i * face), brass, x, y + .38, z, face);
        stone.add(new THREE.TorusGeometry(.105, .011, 4, 16), "#55aeaa", x, y + .38, z, face);
        for (let i = 0; i < 3; i++) stone.add(box(.017,.26,.019).rotateZ(i*Math.PI/3), slate, x, y + .38, z, face);
        glass.add(gem(.066, 1.5), "#7ffae2", x, y + .38, z);
      } else if (kind === "ember") {
        this.halos.push({ x, y: y + .43, z, tone: "#ff8732" });
        stone.add(drum(.22, .105, .15), "#c86d52", x, y + .235, z);
        stone.add(drum(.226,.222,.027), brass, x, y + .31, z);
        stone.add(drum(.197,.198,.015), "#743948", x, y + .329, z);
        for (let i = 0; i < 6; i++) {
          const a = i * Math.PI / 3;
          glass.add(gem(.07,1.42).rotateZ(.28), i%2 ? "#ff9056" : "#ffb649",
            x + .097*Math.sin(a), y + .39, z + .097*Math.cos(a), a);
        }
        glass.add(gem(.083,2.14).rotateZ(-.19), "#fff4a9", x, y + .43, z);
      } else {
        this.halos.push({ x, y: y + .66, z, tone: "#ffd375" });
        stone.add(drum(.046, .08, .37), brass, x, y + .35, z);
        stone.add(new THREE.TorusGeometry(.2, .019, 5, 16), brass, x, y + .66, z, face);
        stone.add(new THREE.TorusGeometry(.157, .01, 4, 20).rotateX(1.22), "#f2bb67", x, y + .66, z, face);
        for (let i = 0; i < 8; i++) {
          stone.add(gem(.021, i%2 ? 1.45 : 2.2).translate(0,.219,0).rotateZ(i*face), brass, x, y + .66, z, face);
        }
        glass.add(gem(.064, 2.42), gold, x, y + .66, z, face);
        glass.add(gem(.052, 2.34).rotateZ(Math.PI/2), pearl, x, y + .66, z, face);
      }
    }
    // The final ray closes the twelve-point inlay around Sola.
    for (let i = 0; i < MAX_FRAGMENTS; i++) {
      const angle = i * 2 * Math.PI / MAX_FRAGMENTS;
      const r = i % 2 ? .63 : .85, x = r * Math.sin(angle), z = r * Math.cos(angle);
      stone.add(drum(.053, .072, .018), "#a6816c", x, .012, z);
      stone.add(gem(.038, .45), "#786078", x, .025, z);
      const link = (a: number) => {
        const dx = (i % 2 ? .85 : .63) * Math.sin(a) - x, dz = (i % 2 ? .85 : .63) * Math.cos(a) - z;
        stars.add(box(.016, .006, Math.hypot(dx, dz)), gold, x + dx / 2, .03, z + dz / 2, Math.atan2(dx, dz));
      };
      if (i) link(angle - 2 * Math.PI / MAX_FRAGMENTS);
      if (i === MAX_FRAGMENTS - 1) link(0);
      stars.add(gem(.087, .32).scale(1, 1, .4), pearl, x, .046, z, face);
      stars.add(gem(.087, .32).scale(.4, 1, 1), gold, x, .046, z, face);
      this.ends.push(stars.count());
    }
    const fixtures = stone.mesh();
    applyReveal(fixtures.material);
    fixtures.castShadow = fixtures.receiveShadow = true;
    const jewels = glass.mesh(false);
    applyReveal(jewels.material);
    scene.add(fixtures, jewels);
    this.lights = stars.mesh(false);
    this.lights.geometry.setDrawRange(0, 0); scene.add(this.lights);
    // Only the top vertices rise above the star's rim and the links between stars.
    const position = this.lights.geometry.getAttribute("position");
    for (let i = 0; i < MAX_FRAGMENTS; i++) {
      for (let vertex = this.ends[i]!; vertex < this.ends[i + 1]!; vertex++) {
        const y = position.getY(vertex);
        if (y > .06) this.tips.push({ vertex, y, delay: i * .16 });
      }
    }
  }

  setFragments(count: number): void {
    const end = this.ends[count]!;
    if (this.lights.geometry.drawRange.count === end) return;
    this.setFestivalLights(false);
    this.lights.geometry.setDrawRange(0, end);
  }

  setFestivalLights(on: boolean): void {
    if (on) this.festivalTime = 0;
    else if (this.festivalTime !== undefined) this.liftStars(Infinity);
  }

  private liftStars(time: number): void {
    const geometry = this.lights.geometry, position = geometry.getAttribute("position");
    let done = true;
    for (const { vertex, y, delay } of this.tips) {
      if (vertex >= geometry.drawRange.count) break;
      const t = time - delay;
      const rise = THREE.MathUtils.smoothstep(t, 0, .11) - THREE.MathUtils.smoothstep(t, .11, .46);
      position.setY(vertex, y + .096 * rise);
      if (t < .46) done = false;
    }
    position.needsUpdate = true;
    this.festivalTime = done ? undefined : time;
  }

  update(dt: number): void {
    if (this.festivalTime !== undefined) this.liftStars(this.festivalTime + dt);
    this.wheels.forEach((wheel, i) => { wheel.rotation.z -= dt * (1.2 + i * .35); });
  }
}
