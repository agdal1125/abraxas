import * as THREE from "three";
import type { Halo } from "./dream-effects";
import { MAX_FRAGMENTS } from "../core/fragments";
import { applyReveal } from "./nature-reveal";
import type { Collider, Vec2 } from "../core/world/types";
import { awningStrip, batch, gem, lathe, slab, spread, tiledSpire } from "./sanctuary-kit";

const slate = "#464465", brass = "#d89b57", gold = "#ffe393", pearl = "#fff5d2";
const face = Math.PI / 4;

/** One pair of opposite rays of an inlaid star. Each ray rises to the middle along a crease. */
function starRays(turn: 0 | 1): THREE.BufferGeometry {
  const position: number[] = [];
  for (const way of [0, 2]) {
    const a = (way + turn) * Math.PI / 2, ray = (offset: number, r: number, y: number) => [Math.cos(a + offset) * r, y, Math.sin(a + offset) * r];
    const top = [0, .028, 0], tip = ray(0, .087, 0), left = ray(-Math.PI / 4, .03, .004), right = ray(Math.PI / 4, .03, .004);
    position.push(...top, ...tip, ...left, ...top, ...right, ...tip);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.computeVertexNormals();
  return geometry;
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
    const stone = spread(), glass = spread(false), stars = batch(false);
    const hoop = (r: number, thickness: number, arc = Math.PI * 2) => new THREE.TorusGeometry(r, thickness, thickness < .02 ? 6 : 10, Math.max(12, Math.round(arc * 6.5)), arc);
    const ball = (r: number) => new THREE.SphereGeometry(r, r < .02 ? 7 : 14, r < .02 ? 4 : 9);
    // Different skylines for the archive spires, the copper vent and the observatory.
    for (const { x, z, asset } of props) {
      if (asset === "memory-gate") {
        this.halos.push({ x, y: height(x, z) + .82, z: z + .26, tone: "#dfc0ff" });
      }
      if (asset !== "entrance-house") continue;
      const y = height(x, z);
      if (x < 0) {
        stone.add(lathe([[.1, .57], [.2, .36], [.32, .15], [.475, 0], [0, 0]], 24), "#3b3068", x, y + 1.37, z);
        stone.add(tiledSpire(.125, .475, .58), "#69589e", x, y + 1.37, z);
        stone.add(lathe([[.5, .02], [.508, 0], [.5, -.02], [.47, -.024]], 36), brass, x, y + 1.38, z);
        stone.add(lathe([[0, .1], [.07, .1], [.098, .082], [.1, .062], [.128, .054], [.15, .03], [.152, .008], [.206, -.01], [.214, -.03], [.2, -.05], [.13, -.05]]), brass, x, y + 1.88, z);
        glass.add(gem(.108, 2), "#96d9fe", x, y + 2.05, z);
      } else if (z < 4 && x > 6) {
        for (const side of [-1, 1]) {
          const px = x + side * .35;
          stone.add(lathe([[.118, .3], [.12, .1], [.128, .09], [.128, .06], [.123, .05], [.128, -.17], [.137, -.18], [.139, -.22], [.131, -.23], [.14, -.325]]), "#a56758", px, y + 1.02, z);
          stone.add(lathe([[.1, .012], [.112, .036], [.15, .036], [.164, .022], [.166, -.016], [.152, -.034], [.12, -.04]]), brass, px, y + 1.34, z);
          stone.add(lathe([[0, 0], [.104, 0]]), "#33243c", px, y + 1.352, z);
          for (let i = 0; i < 8; i++) stone.add(ball(.011).translate(.127, 0, 0), brass, px, y + 1.095, z, i * face);
        }
      } else if (x < 6) {
        stone.add(hoop(.29, .025), brass, x, y + 1.59, z, face);
        stone.add(hoop(.29, .018).rotateX(1.2), brass, x, y + 1.59, z, face);
        for (const side of [-1, 1]) stone.add(ball(.034).translate(0, side * .29, 0), "#f2bb67", x, y + 1.59, z);
        for (let i = 0; i < 12; i++) stone.add(slab(.012, .05, .058, .004).translate(0, .29, 0).rotateZ(i * Math.PI / 6 + .26), "#f2bb67", x, y + 1.59, z, face);
        glass.add(gem(.075, 1.5), pearl, x, y + 1.63, z);
      }
    }
    // The processional walk passes between paired pinwheels and chipped stone posts.
    for (const [x, z, h] of [[4.37, 4.27, .74], [3.75, 2.8, .59], [2.92, 6.08, .56]] as const) {
      const y = height(x, z), blades = batch(false);
      stone.add(lathe([[.018, h / 2], [.021, .07], [.032, .055], [.032, .035], [.022, .02], [.03, -h / 2]], 14), brass, x, y + h / 2, z);
      stone.add(lathe([[.03, .078], [.058, .07], [.07, .05], [.074, .012], [.1, 0], [.106, -.05], [.126, -.056], [.128, -.075]]), slate, x, y + .075, z);
      for (let i = 0; i < 5; i++) {
        const angle = i * Math.PI * .4, color = i % 2 ? "#82e4ed" : gold;
        // A folded vane: the raised crease splits it into a lit half and a shaded one, and its tail tucks under the hub.
        const vane = new THREE.BufferGeometry();
        const V = [[0, 0, .034], [-.05, .085, .008], [-.034, .16, .012], [.028, .243, .02], [.064, .13, .008], [.03, .04, .014], [.006, .128, .034]] as const;
        vane.setAttribute("position", new THREE.Float32BufferAttribute([[6, 1, 0], [6, 2, 1], [6, 3, 2], [6, 4, 3], [6, 5, 4], [6, 0, 5]].flat().flatMap(k => [...V[k]!]), 3));
        vane.computeVertexNormals();
        blades.add(vane.rotateZ(angle), color, 0, 0, 0);
      }
      blades.add(gem(.046, 1).rotateX(Math.PI / 2), pearl, 0, 0, .06);
      const wheel = blades.mesh();
      wheel.position.set(x, y + h, z); wheel.rotation.y = face;
      this.wheels.push(wheel); scene.add(wheel);
    }
    for (const [x, z, h] of [[1.14, 4.04, .49], [.97, 3.46, .35], [.49, 2.61, .72]] as const) {
      const y = height(x, z), w = h * .56;
      this.colliders.push({ type: "circle", x, z, radius: w * .5 });
      stone.add(slab(w + .1, .06, .28), slate, x, y + .03, z, face);
      stone.add(slab(w + .05, .046, .22), "#5a567c", x, y + .08, z, face);
      stone.add(slab(w, h * .84, .15, .016), "#766c98", x, y + h * .42, z, face);
      stone.add(lathe([[0, .2], [.03, .198], [.044, .18], [.05, .13], [.62, .012], [.69, -.03], [.69, -.075], [.6, -.09]].map(([r, t]) => [r! * w, t! * h] as const), 32).scale(1, 1, .5), "#bbb1d7", x, y + h * .9, z, face);
      stone.add(new THREE.TorusGeometry(w * .69, .011, 6, 36).rotateX(Math.PI / 2).scale(1, 1, .5), brass, x, y + h * .845, z, face);
      stone.add(ball(.024), brass, x, y + h * 1.11, z);
      stone.add(slab(w * .83, h * .61, .16, .006), "#343259", x, y + h * .51, z, face);
      // A thin frame stands proud of the dark panel, with a sill below it.
      for (const side of [-1, 1]) stone.add(slab(.018, h * .64, .176, .005).translate(side * w * .43, 0, 0), "#9186b4", x, y + h * .51, z, face);
      stone.add(slab(w * .9, .018, .176, .005), "#9186b4", x, y + h * .2, z, face);
      stone.add(slab(w + .014, .022, .178, .005), brass, x, y + h * .84, z, face);
      for (const i of [-1, 0, 1]) {
        const dx = i * w * .14;
        glass.add(gem(i ? .016 : .035, 1.55), gold, x + .062 + dx, y + h * (.54 + i * .18), z + .062 - dx);
      }
    }
    // The market cart has a sagging striped awning, scalloped valance and bottles of starlight.
    const mx = 3.12, mz = 1.18;
    this.colliders.push({ type: "box", x: mx, z: mz, halfX: .49, halfZ: .23, rot: 0 });
    for (let i = 0; i < 3; i++) stone.add(slab(.96, .066, .38, .008), i % 2 ? "#6d4a59" : "#7c5866", mx, .121 + i * .07, mz);
    for (const side of [-1, 1]) for (const end of [-1, 1]) stone.add(slab(.05, .24, .03, .008), "#d89f75", mx + side * .3, .195, mz + end * .19);
    for (let i = 0; i < 4; i++) stone.add(slab(1.02, .045, .117, .009), i % 2 ? "#d0966c" : "#dfa77e", mx, .31, mz - .18 + i * .12);
    for (const side of [-1, 1]) {
      const px = mx + side * .45, wx = mx + side * .34, wz = mz + .21;
      stone.add(lathe([[.018, .42], [.019, .2], [.03, .19], [.03, .165], [.02, .15], [.022, -.06], [.032, -.075], [.032, -.1], [.025, -.115], [.03, -.42]], 14), brass, px, .42, mz);
      stone.add(new THREE.TorusGeometry(.135, .026, 8, 32), slate, wx, .15, wz);
      stone.add(new THREE.TorusGeometry(.112, .008, 4, 32), brass, wx, .15, wz + .014);
      for (let i = 0; i < 4; i++) stone.add(slab(.016, .25, .018, .005).rotateZ(i * face + .2), "#8d86ad", wx, .15, wz);
      stone.add(lathe([[0, .034], [.018, .03], [.03, .016], [.044, .008], [.048, -.02]], 18).rotateX(Math.PI / 2), brass, wx, .15, wz + .014);
      stone.add(lathe([[0, .085], [.02, .06], [.034, .028], [.036, .004], [.024, -.022], [.034, -.036], [.034, -.052]], 18), brass, px, .965, mz);
    }
    stone.add(new THREE.CylinderGeometry(.013, .013, .98, 12).rotateZ(Math.PI / 2), brass, mx, .922, mz);
    for (let i = -3; i <= 3; i++) {
      const x = mx + i * .146, cloth = i % 2 ? "#98628b" : "#edbb95";
      for (const side of [-1, 1] as const) stone.add(awningStrip(.147, side), cloth, x, .814, mz);
      glass.add(gem(.017, 1.5), gold, x, .63, mz + .342);
      const bottle = i % 2 ? "#69cddb" : "#b48be1";
      // Alternate a round flask with a tall vial.
      stone.add(lathe(i % 2 ? [[.018, .06], [.02, .03], [.042, .012], [.058, -.014], [.06, -.034], [.046, -.052], [.03, -.056]]
        : [[.02, .06], [.022, .036], [.038, .022], [.045, .002], [.046, -.044], [.038, -.056]], 20), bottle, x, .39, mz + .13);
      stone.add(lathe([[0, .03], [.02, .028], [.025, .018], [.025, .004], [.02, -.002], [.021, -.028]], 16), brass, x, .46, mz + .13);
      glass.add(gem(.025, 1.3), i % 2 ? "#a4faff" : pearl, x, .5, mz + .13);
    }

    // Repeat each guardian's motif once farther along its road.
    for (const [kind, x, z] of [
      ["sun", -.86, .64], ["sun", -.31, -2.57],
      ["moon", -2.76, .61], ["moon", -5.43, -.75], ["moon", -8.34, -2.42],
      ["ember", 2.87, -.43], ["ember", 4.56, -2.39], ["ember", 7.23, -4.09],
      ["gear", 4.86, 2.83], ["gear", 6.18, 5.36], ["gear", 9.44, 6.99],
    ] as const) {
      const y = height(x, z);
      stone.add(lathe([[.13, .152], [.146, .14], [.158, .06], [.166, .05], [.19, .044], [.2, .03], [.202, 0]]), slate, x, y, z);
      stone.add(lathe([[.12, .17], [.14, .168], [.149, .158], [.149, .146], [.138, .136]]), brass, x, y, z);
      stone.add(lathe([[.112, .22], [.116, .2], [.143, .168]]), "#635887", x, y, z);
      stone.add(lathe([[0, .231], [.108, .231], [.119, .225], [.119, .217], [.108, .213]]), "#f8c477", x, y, z);
      if (kind === "moon") {
        this.halos.push({ x, y: y + .5, z, tone: "#788dfc" });
        stone.add(hoop(.154, .016, 4.3).rotateZ(2.55), brass, x, y + .465, z, face);
        for (const end of [2.55, 2.55 + 4.3]) stone.add(ball(.024).translate(.154 * Math.cos(end), .154 * Math.sin(end), 0), "#f2bb67", x, y + .465, z, face);
        for (const i of [-1, 0, 1]) {
          stone.add(gem(.105, i ? 1.65 : 3).rotateZ(-i * .4), i ? "#a584ee" : "#55cfff", x + i * .11, y + (i ? .23 : .35), z);
          glass.add(gem(.029, 2), "#bafbff", x + i * .16, y + (i ? .38 : .62), z);
        }
        for (const [dx, dz, r, tilt] of [[.075, .1, .036, .35], [-.03, .115, .03, -.2], [.115, .035, .026, .5]] as const) stone.add(gem(r, 2.1).rotateZ(-tilt), "#8fa8f2", x + dx, y + .255, z + dz);
      } else if (kind === "gear") {
        this.halos.push({ x, y: y + .38, z, tone: "#238b83" });
        stone.add(hoop(.17, .042), brass, x, y + .38, z, face);
        for (let i = 0; i < 8; i++) {
          stone.add(slab(.066, .084, .072, .014).translate(0, .21, 0).rotateZ(i * face), brass, x, y + .38, z, face);
          stone.add(ball(.011).translate(0, .17, .041).rotateZ((i + .5) * face), "#f8c477", x, y + .38, z, face);
        }
        stone.add(hoop(.105, .011), "#55aeaa", x, y + .38, z, face);
        for (let i = 0; i < 3; i++) stone.add(slab(.02, .26, .022, .006).rotateZ(i * Math.PI / 3), slate, x, y + .38, z, face);
        glass.add(gem(.066, 1.5), "#7ffae2", x, y + .38, z);
      } else if (kind === "ember") {
        this.halos.push({ x, y: y + .43, z, tone: "#ff8732" });
        stone.add(lathe([[.212, .312], [.22, .296], [.206, .258], [.172, .22], [.132, .19], [.104, .162]], 36), "#c86d52", x, y, z);
        stone.add(lathe([[.196, .33], [.206, .336], [.224, .33], [.232, .316], [.226, .3], [.212, .296]], 36), brass, x, y, z);
        stone.add(lathe([[0, .35], [.12, .345], [.198, .326]], 36), "#743948", x, y, z);
        for (let i = 0; i < 10; i++) stone.add(ball(.013).translate(.208, .265, 0), "#f2bb67", x, y, z, i * Math.PI / 5);
        for (let i = 0; i < 6; i++) {
          const a = i * Math.PI / 3;
          glass.add(gem(.07, 1.42).rotateZ(.28), i % 2 ? "#ff9056" : "#ffb649", x + .097 * Math.sin(a), y + .39, z + .097 * Math.cos(a), a);
          glass.add(gem(.032, 1.5).rotateZ(.5), i % 2 ? "#ffb649" : "#ff7a48", x + .15 * Math.sin(a + .5), y + .362, z + .15 * Math.cos(a + .5), a + .5);
        }
        glass.add(gem(.083, 2.14).rotateZ(-.19), "#fff4a9", x, y + .43, z);
      } else {
        this.halos.push({ x, y: y + .66, z, tone: "#ffd375" });
        stone.add(lathe([[.03, .535], [.046, .5], [.046, .47], [.038, .455], [.044, .37], [.05, .355], [.06, .345], [.06, .325], [.052, .315], [.066, .245], [.084, .232]], 22), brass, x, y, z);
        stone.add(hoop(.2, .019), brass, x, y + .66, z, face);
        stone.add(hoop(.157, .01).rotateX(1.22), "#f2bb67", x, y + .66, z, face);
        for (let i = 0; i < 8; i++) {
          stone.add(gem(.021, i % 2 ? 1.45 : 2.2).translate(0, .219, 0).rotateZ(i * face), brass, x, y + .66, z, face);
          if (i % 2) stone.add(ball(.0125).translate(0, .258, 0).rotateZ(i * face), "#f8c477", x, y + .66, z, face);
        }
        glass.add(gem(.064, 2.42), gold, x, y + .66, z, face);
        glass.add(gem(.052, 2.34).rotateZ(Math.PI / 2), pearl, x, y + .66, z, face);
      }
    }
    // The final ray closes the twelve-point inlay around Sola.
    for (let i = 0; i < MAX_FRAGMENTS; i++) {
      const angle = i * 2 * Math.PI / MAX_FRAGMENTS;
      const r = i % 2 ? .63 : .85, x = r * Math.sin(angle), z = r * Math.cos(angle);
      stone.add(lathe([[0, .017], [.042, .017], [.046, .021], [.055, .021], [.06, .016], [.072, .003]]), "#a6816c", x, 0, z);
      stone.add(gem(.038, .45), "#786078", x, .025, z);
      const link = (a: number) => {
        const dx = (i % 2 ? .85 : .63) * Math.sin(a) - x, dz = (i % 2 ? .85 : .63) * Math.cos(a) - z;
        stars.add(slab(.016, .006, Math.hypot(dx, dz), .002), gold, x + dx / 2, .03, z + dz / 2, Math.atan2(dx, dz));
      };
      if (i) link(angle - 2 * Math.PI / MAX_FRAGMENTS);
      if (i === MAX_FRAGMENTS - 1) link(0);
      stars.add(starRays(0), pearl, x, .046, z, face);
      stars.add(starRays(1), gold, x, .046, z, face);
      this.ends.push(stars.count());
    }
    const fixtures = stone.meshes();
    applyReveal(fixtures[0]!.material);
    for (const mesh of fixtures) mesh.castShadow = mesh.receiveShadow = true;
    scene.add(...fixtures, ...glass.meshes());
    this.lights = stars.mesh();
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
