import * as THREE from "three";
import { MAX_FRAGMENTS } from "../core/fragments";
import { LanternLight } from "./lantern-light";
import { SceneryIndex } from "./scenery-index";
import { applyReveal } from "./nature-reveal";
import type { Collider, Vec2 } from "../core/world/types";

const slate = "#464465", brass = "#d89b57", gold = "#ffe393", pearl = "#fff5d2";
const face = Math.PI / 4;

// Bake the little painted shapes into one draw per moving part, with no material per colour.
function batch() {
  const positions: number[] = [], colors: number[] = [], ends: number[] = [];
  function add(shape: THREE.BufferGeometry, color: string, x: number, y: number, z: number, yaw = 0) {
    const geometry = shape.index ? shape.toNonIndexed() : shape;
    geometry.rotateY(yaw).translate(x, y, z);
    const p = geometry.getAttribute("position"), c = new THREE.Color(color);
    for (let i = 0; i < p.count; i++) {
      positions.push(p.getX(i), p.getY(i), p.getZ(i));
      colors.push(c.r, c.g, c.b);
    }
    ends.push(positions.length / 3);
  }
  function mesh(lit = true) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    if (lit) geometry.computeVertexNormals();
    return new THREE.Mesh(geometry, lit ? new THREE.MeshLambertMaterial({ vertexColors: true })
      : new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
  }
  return { add, mesh, ends, count: () => positions.length / 3 };
}

export class Sanctuary {
  readonly colliders: Collider[] = [];
  private glow = new LanternLight();
  private wheels: THREE.Mesh[] = [];
  private indices: SceneryIndex[] = [];
  private lights: THREE.Mesh;
  private ends = [0];

  constructor(scene: THREE.Scene, height: (x: number, z: number) => number, props: (Vec2 & { asset: string })[]) {
    const stone = batch(), glass = batch(), stars = batch();
    const gem = (r: number, h: number) => new THREE.OctahedronGeometry(r).scale(1, h, 1);
    const drum = (top: number, base: number, h: number) => new THREE.CylinderGeometry(top, base, h, 8);
    const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
    const ring = (r: number, t: number, arc = Math.PI * 2) => new THREE.TorusGeometry(r, t, 5, 24, arc);
    const meridian = (x: number, y: number, z: number, r: number, color: string) => {
      stone.add(ring(r, .022), brass, x, y, z, face);
      stone.add(ring(r * .94, .014).rotateX(1.12).rotateZ(-.41), gold, x, y, z, face);
      stone.add(ring(r * .78, .014).rotateY(.91), "#c07852", x, y, z, face);
      for (const side of [-1, 1]) glass.add(gem(.036, 2), gold, x, y + r * side, z);
      glass.add(gem(r * .29, 1.48), pearl, x, y, z);
      this.glow.lamp(x, y, z, r * 1.83, color);
    };
    // These are silhouettes, not extra obstacles. Every roof ornament stays above its original footprint.
    for (const { x, z, asset } of props) {
      const y = height(x, z);
      switch (asset) {
        case "memory-gate": {
          // An astrolabe behind the cracked shell. Its open centre frames the path to the gate.
          const cy = y + 1.025;
          for (const radius of [.81, .91]) stone.add(ring(radius, radius > .9 ? .027 : .014), brass, x, cy, z - .11);
          for (let i = 0; i < 24; i++) {
            const a = i * Math.PI / 12, cardinal = i % 6 === 0;
            stone.add(box(.025, cardinal ? .22 : .084, .034).translate(0, .86, 0).rotateZ(-a), gold, x, cy, z - .11);
            if (i % 3) continue;
            const px = x + Math.sin(a) * .91, py = cy + Math.cos(a) * .91;
            glass.add(gem(.05, cardinal ? 2.5 : 1.35).rotateZ(-a), pearl, px, py, z - .08);
            this.glow.lamp(px, py, z - .08, .32, "#ffe1ae", .61);
          }
          this.glow.veil(x, y, z);
          this.glow.lamp(x, y + 1.5, z, .78, "#c2aeff", .87);
          this.glow.pool(x, y, z + .44, 1.58, "#99aaff", .46);
          break;
        }
        case "plaza-hall": {
          const orb = y + 1.82;
          // The paired temples carry a moon and a star, with different outlines across the threshold.
          if (x < -8) {
            stone.add(ring(.27, .061, Math.PI * 1.43).rotateZ(1.02), gold, x, orb, z, face);
            stone.add(ring(.30, .014, Math.PI * 1.58).rotateZ(.92), brass, x, orb, z, face);
            glass.add(gem(.063, 1.8), "#ccf7ff", x, orb, z);
            this.glow.lamp(x, orb, z, .64, "#98d9ff");
          } else meridian(x, orb, z, .25, "#ffc591");
          break;
        }
        case "bakery":
          this.glow.lamp(x, y + .4, z + .55, .78, "#ff8442", .78);
          this.glow.pool(x + .18, y, z + .76, 1.16, "#ff883c", .4);
          this.glow.ember(x, y + 1.4, z, "#ffc565");
          break;
        case "library":
          this.glow.pool(x, y, z + .87, 1.24, "#79b1ff");
          this.glow.lamp(x, y + 1.61, z + .14, .64, "#b3a2ff", .58);
          break;
        case "smithy":
          this.glow.lamp(x + .18, y + 1.2, z - .27, .69, "#86ffeb", .85);
          this.glow.pool(x - .52, y, z - .32, 1.27, "#6edacf");
          break;
        case "streetlight":
          this.glow.lamp(x, y + .825, z, .61, "#ffd083", .85);
          this.glow.pool(x, y, z, .94, "#ffb56e", .29);
          break;
        case "well":
          this.glow.lamp(x, y + .56, z, .59, "#94fcfe");
          break;
        case "lake-pavilion":
          this.glow.lamp(x, y + .74, z, 1.02, "#90d2ff", .52);
          break;
        case "entrance-house":
          if (x < 0) {
            stone.add(drum(.12, .49, .58), "#645498", x, y + 1.66, z);
            stone.add(drum(.12, .22, .09), brass, x, y + 1.89, z);
            glass.add(gem(.108, 2), "#96d9fe", x, y + 2.05, z);
            this.glow.lamp(x, y + 2.05, z, .52, "#89beff");
          } else if (z < 4 && x > 6) {
            for (const side of [-1, 1]) {
              const h = side > 0 ? .72 : .49;
              stone.add(drum(.12, .14, h), "#a56758", x + side * .35, y + .78 + h / 2, z);
              stone.add(drum(.16, .16, .07), brass, x + side * .35, y + .78 + h, z);
              this.glow.ember(x + side * .35, y + .8 + h, z, gold);
            }
          } else if (x < 6) {
            meridian(x, y + 1.64, z, .31, "#ffce72");
          } else {
            // A crescent cradle and a small hanging star on the eastern shore.
            stone.add(ring(.34, .058, Math.PI * 1.35).rotateZ(.95 * Math.PI), "#a38ed8", x, y + 1.55, z, face);
            stone.add(ring(.41, .015, Math.PI * 1.45).rotateZ(.88 * Math.PI), brass, x, y + 1.55, z, face);
            glass.add(gem(.085, 1.6), "#a1f5ff", x, y + 1.56, z);
            this.glow.lamp(x, y + 1.56, z, .49, "#87d5ff");
          }
          break;
      }
    }
    // The processional walk passes between paired pinwheels and chipped stone posts.
    for (const [x, z, h] of [[4.37, 4.27, .74], [3.75, 2.8, .59], [2.92, 6.08, .56]] as const) {
      const y = height(x, z), blades = batch();
      stone.add(drum(.02, .035, h), brass, x, y + h / 2, z);
      stone.add(drum(.065, .12, .15), slate, x, y + .075, z);
      for (let i = 0; i < 5; i++) {
        const angle = i * Math.PI * .4;
        blades.add(gem(.066, 1.95).rotateZ(-.42).translate(0, .115, 0).rotateZ(angle), i % 2 ? "#82e4ed" : gold, 0, 0, 0);
      }
      blades.add(gem(.046, 1), pearl, 0, 0, .06);
      const wheel = blades.mesh(false);
      applyReveal(wheel.material, true);
      wheel.position.set(x, y + h, z); wheel.rotation.y = face;
      this.wheels.push(wheel); scene.add(wheel);
      this.glow.lamp(x, y + h, z, .29, "#9edfff", .48);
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
      ["sun", -.86, .64], ["sun", -.31, -2.57],
      ["moon", -2.76, .61], ["moon", -5.43, -.75], ["moon", -8.34, -2.42],
      ["ember", 2.87, -.43], ["ember", 4.56, -2.39], ["ember", 7.23, -4.09],
      ["gear", 4.86, 2.83], ["gear", 6.18, 5.36], ["gear", 9.44, 6.99],
    ] as const) {
      const y = height(x, z);
      const tone = { sun: "#ffb641", moon: "#808cff", ember: "#ff7c37", gear: "#48dccc" }[kind];
      const source = { sun: .66, moon: .48, ember: .41, gear: .38 }[kind];
      this.glow.lamp(x, y + source, z, kind === "sun" ? .69 : .56, tone, .78);
      this.glow.pool(x, y, z, .98, tone, .31);
      if (kind === "ember") this.glow.ember(x, y + .44, z, "#ffdf79");
      stone.add(drum(.14, .2, .15), slate, x, y + .075, z);
      stone.add(drum(.145, .145, .035), brass, x, y + .15, z);
      if (kind === "moon") {
        for (const i of [-1, 0, 1]) {
          stone.add(gem(.105, i ? 1.65 : 3).rotateZ(-i * .4), i ? "#a584ee" : "#55cfff", x + i * .11, y + (i ? .23 : .35), z);
          glass.add(gem(.029, 2), "#bafbff", x + i * .16, y + (i ? .38 : .62), z);
        }
      } else if (kind === "gear") {
        const cog = new THREE.TorusGeometry(.17, .042, 5, 16);
        stone.add(cog, brass, x, y + .38, z, face);
        for (let i = 0; i < 8; i++) stone.add(box(.064, .08, .072).translate(0, .21, 0).rotateZ(i * face), brass, x, y + .38, z, face);
        glass.add(gem(.066, 1.5), "#7ffae2", x, y + .38, z);
      } else if (kind === "ember") {
        stone.add(drum(.22, .105, .15), "#c86d52", x, y + .235, z);
        for (const i of [-1, 0, 1]) glass.add(gem(.076, i ? 1.3 : 2.25).rotateZ(-i * .26), i ? "#ff894b" : "#ffdf80", x + i * .09, y + .37, z);
      } else {
        stone.add(drum(.046, .08, .37), brass, x, y + .35, z);
        stone.add(new THREE.TorusGeometry(.2, .019, 5, 16), brass, x, y + .66, z, face);
        glass.add(gem(.116, 1.35), gold, x, y + .66, z);
      }
    }
    // A worn brass planisphere is visible before the first memory. Each found star
    // adds light to exactly one setting; the last link closes the constellation.
    const annulus = (r: number, width: number, y: number, hue: string) =>
      stone.add(new THREE.RingGeometry(r, r + width, 60).rotateX(-Math.PI / 2), hue, 0, y, 0);
    annulus(.806, .116, .009, "#7a5e76");
    annulus(.79, .017, .012, "#deb677");
    annulus(.92, .019, .012, "#e3bf8a");
    annulus(.455, .013, .009, "#a47d76");
    for (let i = 0; i < 48; i++) {
      const angle = i * Math.PI / 24;
      const radius = .865;
      if (i % 4) {
        stone.add(box(.014, .006, i % 2 ? .03 : .07), "#e5b57d", radius * Math.sin(angle), .016, radius * Math.cos(angle), angle);
      } else {
        const long = i % 8 === 0;
        stone.add(gem(long ? .16 : .097, .066).scale(.39, 1, 1), long ? "#edc88b" : "#ae897c",
          .996 * Math.sin(angle), .013, .996 * Math.cos(angle), angle);
        stone.add(gem(.24, .032).scale(.245, 1, 1), i % 8 ? "#cd9b77" : "#e8bb7c",
          .361 * Math.sin(angle), .013, .361 * Math.cos(angle), angle);
      }
    }
    for (let i = 0; i < MAX_FRAGMENTS; i++) {
      const angle = i * 2 * Math.PI / MAX_FRAGMENTS;
      const r = i % 2 ? .626 : .862, x = r * Math.sin(angle), z = r * Math.cos(angle);
      stone.add(drum(.083, .092, .012), "#ecc481", x, .022, z);
      stone.add(drum(.069, .068, .008), "#564164", x, .031, z);
      stone.add(gem(.051, .27), "#947393", x, .036, z);
      const link = (a: number) => {
        const dx = (i % 2 ? .862 : .626) * Math.sin(a) - x, dz = (i % 2 ? .862 : .626) * Math.cos(a) - z;
        const len = Math.hypot(dx, dz), yaw = Math.atan2(dx, dz);
        stone.add(box(.014, .004, len), "#a38077", x + dx / 2, .016, z + dz / 2, yaw);
        stars.add(box(.019, .004, len), gold, x + dx / 2, .039, z + dz / 2, yaw);
      };
      if (i) link(angle - 2 * Math.PI / MAX_FRAGMENTS);
      if (i === MAX_FRAGMENTS - 1) link(0);
      stars.add(gem(.099, .31).scale(1, 1, .39), pearl, x, .05, z, face);
      stars.add(gem(.099, .31).scale(.39, 1, 1), gold, x, .05, z, face);
      this.glow.lamp(x, .052, z, .32, "#ffce7a", .88, i + 1);
      this.ends.push(stars.count());
    }
    const fixtures = stone.mesh(), jewels = glass.mesh(false);
    fixtures.name = "landmarks"; jewels.name = "inlaid-glass";
    applyReveal(fixtures.material, true); applyReveal(jewels.material, true);
    this.indices.push(new SceneryIndex(fixtures.geometry, stone.ends, true), new SceneryIndex(jewels.geometry, glass.ends, false));
    fixtures.castShadow = fixtures.receiveShadow = true;
    scene.add(fixtures, jewels);
    this.lights = stars.mesh(false);
    this.lights.name = "memory-inlay";
    this.lights.geometry.setDrawRange(0, 0); scene.add(this.lights);
    this.glow.build(scene);
  }

  setFragments(count: number): void {
    const lit = THREE.MathUtils.clamp(Math.floor(count), 0, MAX_FRAGMENTS);
    this.lights.geometry.setDrawRange(0, this.ends[lit]!);
    this.glow.setFragments(lit);
  }

  footfall(at: THREE.Vector3, yaw: number): void { this.glow.footfall(at, yaw); }

  update(dt: number, camera: THREE.OrthographicCamera, still = false): void {
    for (const index of this.indices) index.update(camera);
    this.glow.update(dt, still);
    if (still) return;
    this.wheels.forEach((wheel, i) => { wheel.rotation.z -= dt * (1.2 + i * .35); });
  }
}
