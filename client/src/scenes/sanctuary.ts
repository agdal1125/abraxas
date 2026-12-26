import * as THREE from "three";
import type { Halo } from "./dream-effects";
import { SUN_DIRECTION, TO_CAMERA } from "./light-rig";
import { MAX_FRAGMENTS } from "../core/fragments";
import { applyReveal } from "./nature-reveal";
import type { Collider, Vec2 } from "../core/world/types";
import { awningStrip, crystal, lathe, slab, tiledSpire, tooth, vane } from "./sanctuary-kit";

const slate = "#464465", brass = "#d89b57", amber = "#f2bb67", gold = "#ffe393", pearl = "#fff5d2";
const face = Math.PI / 4;
export const POMU_HEARTH = { x: 7.23, z: -4.09 };

// Unlit gems take their facets from here: the sun's side is bright and the far side falls off.
const KEY = SUN_DIRECTION.clone().multiplyScalar(.62).addScaledVector(TO_CAMERA, .38).normalize();

// Bake the little painted shapes into one draw per moving part, with no material per colour.
// A shape keeps its own normals, and an optional `tone` attribute scales its colour per vertex.
export function paintedBatch() {
  const positions: number[] = [], normals: number[] = [], colors: number[] = [];
  function add(shape: THREE.BufferGeometry, color: string, x: number, y: number, z: number, yaw = 0) {
    const geometry = shape.index ? shape.toNonIndexed() : shape;
    if (!geometry.hasAttribute("normal")) geometry.computeVertexNormals();
    geometry.rotateY(yaw).translate(x, y, z);
    const p = geometry.getAttribute("position"), n = geometry.getAttribute("normal"), c = new THREE.Color(color);
    const tone = geometry.hasAttribute("tone") ? geometry.getAttribute("tone") : undefined;
    for (let i = 0; i < p.count; i++) {
      const shade = tone ? tone.getX(i) : 1;
      positions.push(p.getX(i), p.getY(i), p.getZ(i));
      normals.push(n.getX(i), n.getY(i), n.getZ(i));
      colors.push(c.r * shade, c.g * shade, c.b * shade);
    }
  }
  function mesh(lit = true) {
    const geometry = new THREE.BufferGeometry();
    const facet = (i: number) => .7 + .3 * THREE.MathUtils.smoothstep(normals[i]! * KEY.x + normals[i + 1]! * KEY.y + normals[i + 2]! * KEY.z, -.3, .7);
    const painted = lit ? colors : colors.map((value, i) => value * facet(i - i % 3));
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(painted, 3));
    if (lit) geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
    return new THREE.Mesh(geometry, lit ? new THREE.MeshLambertMaterial({ vertexColors: true })
      : new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
  }
  return { add, mesh, count: () => positions.length / 3 };
}

const matrix = new THREE.Matrix4(), spin = new THREE.Matrix4();

/** A part that turns in its own upright plane, facing the camera. The speed is fixed and reads no story state. */
type Turning = { part: "pinwheel" | "sun" | "cog"; at: THREE.Vector3; speed: number; angle: number };

export class Sanctuary {
  readonly colliders: Collider[] = [];
  /** `ground` is the terrain height under the light. */
  readonly halos: Halo[] = [];
  private turning: Turning[] = [];
  private turners: THREE.BatchedMesh;
  private lights: THREE.Mesh;
  private ends = [0];
  private festivalTime?: number;
  private tips: { vertex: number; y: number; delay: number }[] = [];

  constructor(scene: THREE.Scene, height: (x: number, z: number) => number, props: (Vec2 & { asset: string })[]) {
    const stone = paintedBatch(), glass = paintedBatch(), stars = paintedBatch();
    const gem = (r: number, h: number) => new THREE.OctahedronGeometry(r).scale(1, h, 1);
    const hoop = (r: number, thickness: number, arc = Math.PI * 2, sides = 5) => new THREE.TorusGeometry(r, thickness, sides, Math.round(arc * 3.5), arc);
    const bead = (r: number) => new THREE.OctahedronGeometry(r, 1);
    const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
    const glow = (x: number, y: number, z: number, tone: string) => this.halos.push({ x, y, z, tone, ground: height(x, z) });
    // Different skylines for the archive spires, the copper vent and the observatory.
    for (const { x, z, asset } of props) {
      if (asset === "memory-gate") glow(x, height(x, z) + .82, z + .26, "#dfc0ff");
      if (asset !== "entrance-house") continue;
      const y = height(x, z);
      if (x < 0) {
        // A dark core closes the gaps between the tiles.
        stone.add(lathe([[.1, .57], [.2, .36], [.32, .15], [.475, 0], [0, 0]], 10), "#3b3068", x, y + 1.37, z);
        stone.add(tiledSpire(.125, .475, .58), "#7462ab", x, y + 1.37, z);
        stone.add(lathe([[.488, .02], [.51, .004], [.488, -.022]], 20), brass, x, y + 1.38, z);
        stone.add(lathe([[0, .1], [.07, .1], [.1, .078], [.1, .06], [.15, .03], [.152, .006], [.21, -.018], [.2, -.05]], 12), brass, x, y + 1.88, z);
        glass.add(crystal(.105, 2), "#96d9fe", x, y + 2.05, z);
      } else if (z < 4 && x > 6) {
        for (const side of [-1, 1]) {
          const px = x + side * .35;
          stone.add(lathe([[.118, .3], [.12, .1], [.13, .09], [.13, .055], [.123, .045], [.128, -.17], [.14, -.18], [.14, -.225], [.132, -.235], [.14, -.325]]), "#a56758", px, y + 1.02, z);
          stone.add(lathe([[.1, .014], [.112, .036], [.15, .036], [.166, .02], [.166, -.016], [.12, -.04]]), brass, px, y + 1.34, z);
          stone.add(lathe([[0, 0], [.104, 0]]), "#33243c", px, y + 1.352, z);
          for (let i = 0; i < 8; i++) stone.add(gem(.013, 1).translate(.129, 0, 0), amber, px, y + 1.093, z, i * face);
        }
      } else if (x < 6) {
        stone.add(hoop(.29, .025), brass, x, y + 1.59, z, face);
        stone.add(hoop(.29, .018).rotateX(1.2), brass, x, y + 1.59, z, face);
        for (let i = 0; i < 12; i++) stone.add(box(.014, i % 3 ? .045 : .075, .058).translate(0, .29, 0).rotateZ(i * Math.PI / 6), amber, x, y + 1.59, z, face);
        // The meridian ring is pinned at its poles and stands on a stem rising from the crystal on the dome.
        for (const side of [-1, 1]) stone.add(bead(.036).translate(0, side * .3, 0), amber, x, y + 1.59, z);
        stone.add(lathe([[.04, .03], [.062, .012], [.062, -.012], [.03, -.03], [.02, -.08], [.02, -.26]], 10), brass, x, y + 1.27, z);
        glass.add(crystal(.075, 1.5), pearl, x, y + 1.63, z);
      }
    }
    // The processional walk passes between paired pinwheels and chipped stone posts.
    [[4.37, 4.27, .74], [3.75, 2.8, .59], [2.92, 6.08, .56]].forEach(([x, z, h], i) => {
      const y = height(x!, z!);
      stone.add(lathe([[.018, h! / 2], [.021, .07], [.034, .055], [.034, .035], [.022, .02], [.03, -h! / 2]], 10), brass, x!, y + h! / 2, z!);
      stone.add(lathe([[.03, .078], [.062, .068], [.074, .012], [.1, 0], [.106, -.05], [.128, -.056], [.13, -.075]], 12), slate, x!, y + .075, z!);
      this.turning.push({ part: "pinwheel", at: new THREE.Vector3(x!, y + h!, z!), speed: -(1.2 + i * .35), angle: 0 });
    });
    for (const [x, z, h] of [[1.14, 4.04, .49], [.97, 3.46, .35], [.49, 2.61, .72]] as const) {
      const y = height(x, z), w = h * .56;
      this.colliders.push({ type: "circle", x, z, radius: w * .5 });
      stone.add(slab(w + .1, .06, .28), slate, x, y + .03, z, face);
      stone.add(slab(w + .05, .046, .22), "#5a567c", x, y + .08, z, face);
      stone.add(slab(w, h * .84, .15, .016), "#766c98", x, y + h * .42, z, face);
      const roof = [[0, .2], [.03, .196], [.05, .13], [.34, .066], [.62, .012], [.69, -.03], [.69, -.075], [.6, -.09]] as const;
      stone.add(lathe(roof.map(([r, t]) => [r * w, t * h] as const)).scale(1, 1, .5), "#bbb1d7", x, y + h * .9, z, face);
      stone.add(bead(.026), brass, x, y + h * 1.12, z);
      stone.add(box(w * .83, h * .61, .16), "#343259", x, y + h * .51, z, face);
      // A thin frame stands proud of the dark panel, with a sill below it.
      for (const side of [-1, 1]) stone.add(slab(.018, h * .64, .176, .005).translate(side * w * .43, 0, 0), "#9186b4", x, y + h * .51, z, face);
      stone.add(slab(w * .94, .02, .19, .005), "#9186b4", x, y + h * .2, z, face);
      stone.add(slab(w + .014, .022, .178, .005), brass, x, y + h * .84, z, face);
      for (const i of [-1, 0, 1]) {
        const dx = i * w * .14;
        glass.add(gem(i ? .016 : .035, 1.55), gold, x + .062 + dx, y + h * (.54 + i * .18), z + .062 - dx);
      }
    }
    // The market cart has a sagging striped awning, scalloped valance and bottles of starlight.
    const mx = 3.12, mz = 1.18;
    this.colliders.push({ type: "box", x: mx, z: mz, halfX: .49, halfZ: .23, rot: 0 });
    for (let i = 0; i < 3; i++) stone.add(box(.96, .066, .38 - .012 * (i % 2)), i % 2 ? "#6d4a59" : "#7c5866", mx, .121 + i * .07, mz);
    for (let i = 0; i < 4; i++) stone.add(slab(1.02, .045, .117, .009), i % 2 ? "#d0966c" : "#dfa77e", mx, .31, mz - .18 + i * .12);
    for (const side of [-1, 1]) {
      const px = mx + side * .45, wx = mx + side * .34, wz = mz + .21;
      stone.add(lathe([[.018, .42], [.019, .2], [.032, .19], [.032, .165], [.02, .15], [.022, -.06], [.034, -.075], [.034, -.1], [.025, -.115], [.03, -.42]], 8), brass, px, .42, mz);
      stone.add(new THREE.TorusGeometry(.135, .026, 5, 18), slate, wx, .15, wz);
      stone.add(new THREE.TorusGeometry(.112, .008, 3, 18), brass, wx, .15, wz + .014);
      for (let i = 0; i < 4; i++) stone.add(box(.016, .24, .018).rotateZ(i * face + .2), "#8d86ad", wx, .15, wz);
      stone.add(lathe([[0, .034], [.028, .022], [.046, .006], [.048, -.02]], 12).rotateX(Math.PI / 2), brass, wx, .15, wz + .014);
      stone.add(lathe([[0, .085], [.02, .06], [.036, .02], [.024, -.022], [.034, -.036], [.034, -.052]], 10), brass, px, .965, mz);
    }
    stone.add(new THREE.CylinderGeometry(.013, .013, .98, 6).rotateZ(Math.PI / 2), brass, mx, .922, mz);
    for (let i = -3; i <= 3; i++) {
      const x = mx + i * .146, cloth = i % 2 ? "#98628b" : "#edbb95";
      for (const side of [-1, 1] as const) stone.add(awningStrip(.147, side), cloth, x, .814, mz);
      glass.add(gem(.017, 1.5), gold, x, .63, mz + .342);
      // Round flasks alternate with tall vials.
      stone.add(lathe(i % 2 ? [[.018, .06], [.021, .028], [.056, -.01], [.06, -.034], [.044, -.054]]
        : [[.02, .06], [.022, .036], [.043, .016], [.046, -.044], [.038, -.056]], 10), i % 2 ? "#69cddb" : "#b48be1", x, .39, mz + .13);
      stone.add(lathe([[0, .03], [.024, .022], [.024, .002], [.02, -.028]], 6), brass, x, .46, mz + .13);
      glass.add(gem(.025, 1.3), i % 2 ? "#a4faff" : pearl, x, .5, mz + .13);
    }

    // Repeat each guardian's motif once farther along its road.
    for (const [kind, x, z] of [
      ["sun", -1.57, .05], ["sun", -.31, -2.57],
      ["moon", -2.22, .17], ["moon", -5.43, -.75], ["moon", -8.34, -2.42],
      ["ember", 3.76, -.83], ["ember", 4.56, -2.39], ["ember", POMU_HEARTH.x, POMU_HEARTH.z],
      ["gear", 4.86, 2.83], ["gear", 6.12, 5.02], ["gear", 9.44, 6.99],
    ] as const) {
      const y = height(x, z);
      stone.add(lathe([[.13, .152], [.146, .14], [.158, .06], [.192, .044], [.204, 0]], 12), slate, x, y, z);
      stone.add(lathe([[.12, .172], [.149, .164], [.138, .136]], 12), brass, x, y, z);
      stone.add(lathe([[.112, .22], [.143, .168]], 12), "#635887", x, y, z);
      stone.add(lathe([[0, .231], [.108, .231], [.119, .217]], 12), "#f8c477", x, y, z);
      if (kind === "moon") {
        glow(x, y + .5, z, "#788dfc");
        stone.add(hoop(.154, .016, 4.3).rotateZ(2.55), brass, x, y + .465, z, face);
        for (const end of [2.55, 2.55 + 4.3]) stone.add(bead(.026).translate(.154 * Math.cos(end), .154 * Math.sin(end), 0), amber, x, y + .465, z, face);
        for (const i of [-1, 0, 1]) {
          stone.add(crystal(.1, i ? 1.65 : 3).rotateZ(-i * .4), i ? "#a584ee" : "#55cfff", x + i * .11, y + (i ? .23 : .35), z);
          glass.add(gem(.029, 2), "#bafbff", x + i * .16, y + (i ? .38 : .62), z);
        }
        for (const [dx, dz, r, tilt] of [[.075, .1, .036, .35], [-.03, .115, .03, -.2], [.115, .035, .026, .5]] as const) stone.add(crystal(r, 2.1).rotateZ(-tilt), "#8fa8f2", x + dx, y + .255, z + dz);
      } else if (kind === "gear") {
        glow(x, y + .38, z, "#238b83");
        // The cog turns in the slot between two stone cheeks.
        for (const side of [-1, 1]) stone.add(slab(.17, .06, .04, .012).translate(0, 0, side * .074), "#5a567c", x, y + .236, z, face);
        this.turning.push({ part: "cog", at: new THREE.Vector3(x, y + .38, z), speed: .16, angle: 0 });
        glass.add(crystal(.066, 1.5), "#7ffae2", x, y + .38, z);
      } else if (kind === "ember") {
        glow(x, y + .43, z, "#ff8732");
        stone.add(lathe([[.212, .312], [.22, .296], [.206, .258], [.172, .22], [.132, .19], [.104, .162]], 16), "#c86d52", x, y, z);
        stone.add(lathe([[.196, .33], [.206, .337], [.224, .33], [.232, .314], [.212, .296]], 16), brass, x, y, z);
        stone.add(lathe([[0, .35], [.12, .345], [.198, .326]], 16), "#743948", x, y, z);
        for (let i = 0; i < 10; i++) stone.add(gem(.015, 1).translate(.21, .265, 0), amber, x, y, z, i * Math.PI / 5);
        for (let i = 0; i < 6; i++) {
          const a = i * Math.PI / 3, b = a + .5;
          glass.add(gem(.07, 1.42).rotateZ(.28), i % 2 ? "#ff9056" : "#ffb649", x + .097 * Math.sin(a), y + .39, z + .097 * Math.cos(a), a);
          glass.add(gem(.032, 1.5).rotateZ(.5), i % 2 ? "#ffb649" : "#ff7a48", x + .15 * Math.sin(b), y + .362, z + .15 * Math.cos(b), b);
        }
        glass.add(gem(.083, 2.14).rotateZ(-.19), "#fff4a9", x, y + .43, z);
      } else {
        glow(x, y + .66, z, "#ffd375");
        stone.add(lathe([[.018, .56], [.03, .535], [.048, .5], [.048, .47], [.036, .455], [.044, .37], [.06, .345], [.06, .32], [.05, .31], [.066, .245], [.084, .232]], 10), brass, x, y, z);
        this.turning.push({ part: "sun", at: new THREE.Vector3(x, y + .66, z), speed: .12, angle: 0 });
        glass.add(gem(.064, 2.42), gold, x, y + .66, z, face);
        glass.add(gem(.052, 2.34).rotateZ(Math.PI / 2), pearl, x, y + .66, z, face);
      }
    }
    const pinwheel = paintedBatch(), sun = paintedBatch(), cog = paintedBatch();
    for (let i = 0; i < 5; i++) pinwheel.add(vane().rotateZ(i * Math.PI * .4), i % 2 ? "#6fe0f0" : "#ffd76a", 0, 0, 0);
    pinwheel.add(lathe([[0, .03], [.03, .018], [.042, -.012]], 10).rotateX(Math.PI / 2), pearl, 0, 0, .038);
    sun.add(hoop(.2, .019), brass, 0, 0, 0);
    sun.add(hoop(.157, .01).rotateX(1.22), amber, 0, 0, 0);
    for (let i = 0; i < 8; i++) {
      sun.add(crystal(.024, i % 2 ? 1.5 : 2.6).translate(0, .226, 0).rotateZ(i * face), i % 2 ? "#f8c477" : brass, 0, 0, 0);
    }
    cog.add(new THREE.TorusGeometry(.17, .042, 6, 20), brass, 0, 0, 0);
    cog.add(hoop(.105, .012, Math.PI * 2, 3), "#55aeaa", 0, 0, 0);
    for (let i = 0; i < 8; i++) {
      cog.add(tooth(.074, .05, .084, .072).translate(0, .21, 0).rotateZ(i * face), brass, 0, 0, 0);
      cog.add(gem(.014, 1).translate(0, .17, .042).rotateZ((i + .5) * face), "#f8c477", 0, 0, 0);
    }
    for (let i = 0; i < 3; i++) cog.add(box(.02, .26, .022).rotateZ(i * Math.PI / 3), slate, 0, 0, 0);
    this.turners = this.mountTurners({ pinwheel: pinwheel.mesh(), sun: sun.mesh(), cog: cog.mesh() });
    scene.add(this.turners);
    // The final ray closes the twelve-point inlay around Sola.
    for (let i = 0; i < MAX_FRAGMENTS; i++) {
      const angle = i * 2 * Math.PI / MAX_FRAGMENTS;
      const r = i % 2 ? .63 : .85, x = r * Math.sin(angle), z = r * Math.cos(angle);
      stone.add(lathe([[0, .018], [.044, .018], [.056, .021], [.072, .003]], 8), "#a6816c", x, 0, z);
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

  /** One draw for every turning part, plus one for their shadows. Each part is culled on its own. */
  private mountTurners(parts: Record<Turning["part"], THREE.Mesh<THREE.BufferGeometry, THREE.Material>>): THREE.BatchedMesh {
    const shapes = Object.entries(parts), vertices = shapes.reduce((sum, [, { geometry }]) => sum + geometry.getAttribute("position").count, 0);
    const mesh = new THREE.BatchedMesh(this.turning.length, vertices, 0, parts.cog.material);
    applyReveal(parts.cog.material);
    const ids = Object.fromEntries(shapes.map(([part, { geometry }]) => [part, mesh.addGeometry(geometry)]));
    for (const { part } of this.turning) mesh.addInstance(ids[part]!);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    this.turn(mesh, 0);
    return mesh;
  }

  private turn(mesh: THREE.BatchedMesh, dt: number): void {
    this.turning.forEach((part, instance) => {
      part.angle = (part.angle + part.speed * dt) % (Math.PI * 2);
      mesh.setMatrixAt(instance, matrix.makeRotationY(face).multiply(spin.makeRotationZ(part.angle)).setPosition(part.at));
    });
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
    this.turn(this.turners, dt);
  }
}
