import * as THREE from "three";
import { TurnFigure } from "./turn-figure";

const RADIUS = .075;
const SPAN = 1.06;

export class LakeCrossing {
  readonly group = new THREE.Group();
  // The strip of dry ground between the pavilion and the bridge.
  readonly focus = new THREE.Vector3(-6.32, 0, 9.39);
  private readonly travelers;
  private elapsed = 0;
  private distance = 0;

  constructor(dish: THREE.Object3D, wheel: THREE.Object3D) {
    this.group.position.set(-6.72, 0, 8.98);
    this.group.rotation.y = -Math.PI / 4;
    this.group.visible = false;
    const beam = new THREE.BoxGeometry(.036, .04, .43);
    const brass = new THREE.MeshStandardMaterial({ color: "#cf9962" });
    this.travelers = [1, -1].map(direction => {
      const root = new THREE.Group();
      root.rotation.y = direction > 0 ? 0 : Math.PI;
      const figure = new TurnFigure(direction > 0 ? "resident-villager-a" : "resident-villager-b");
      const guest = new THREE.Group();
      guest.rotation.y = direction > 0 ? .23 : -.47;
      guest.add(figure.object);
      figure.object.scale.setScalar(.86);
      const mirror = new THREE.Mesh(figure.mesh.geometry, reflection(figure.mesh.material.uniforms.map));
      figure.mesh.add(mirror);
      const cargo = dish.clone(), axle = new THREE.Group();
      cargo.scale.setScalar(.82); cargo.position.set(0, RADIUS, -.36);
      axle.position.set(0, RADIUS, -.36);
      for (const side of [-1, 1]) {
        const disc = wheel.clone();
        disc.position.x = side * .129; disc.rotation.z = -side * Math.PI / 2;
        axle.add(disc);
      }
      const handle = new THREE.Mesh(beam, brass);
      handle.position.set(0, .116, -.225); handle.rotation.x = -.22;
      root.add(guest, cargo, axle, handle);
      this.group.add(root);
      return { root, figure, mirror, axle, direction };
    });
  }

  start(still: boolean): void {
    this.elapsed = still ? .99 : 0;
    this.distance = 0;
    this.group.visible = true;
    this.update(0, still);
  }

  update(dt: number, still: boolean): void {
    if (!this.group.visible || (still && dt > 0)) return;
    this.elapsed += dt;
    const progress = THREE.MathUtils.smoothstep(this.elapsed, .12, 2.3);
    const distance = progress * SPAN;
    const lane = .04 + .265 * THREE.MathUtils.smoothstep(progress, 0, .35);
    for (const { root, figure, mirror, axle, direction } of this.travelers) {
      const z = (distance - SPAN * .5) * direction;
      root.position.set(lane * direction, 0, z);
      axle.rotation.x = distance / RADIUS;
      figure.play(progress > 0 && progress < 1 ? "walk" : "idle");
      figure.advanceStride(distance - this.distance);
      figure.update(dt);
      mirror.geometry = figure.mesh.geometry;
    }
    this.distance = distance;
  }
}

// Project the mirrored mesh back onto the lake along the orthographic view ray.
// Keep it above the baked water (-.08) and below the surface ripples (-.072).
function reflection(map?: THREE.IUniform<THREE.Texture>): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    defines: map ? { TEXTURED: "" } : {}, uniforms: map ? { map } : {},
    side: THREE.BackSide, transparent: true, toneMapped: false,
    vertexShader: `
      #ifdef TEXTURED
        varying vec2 vUv;
      #else
        attribute vec4 pigment;
        varying vec3 vTint;
      #endif
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.);
        vec3 eye = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
        world.xz += (world.y + .08) * eye.xz / eye.y;
        world.y = -.075 - .004 * world.y;
        #ifdef TEXTURED
          vUv = uv;
        #else
          vTint = pigment.rgb;
        #endif
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `
      #ifdef TEXTURED
        uniform sampler2D map;
        varying vec2 vUv;
      #else
        varying vec3 vTint;
      #endif
      void main() {
        #ifdef TEXTURED
          vec3 tint = texture2D(map, vUv).rgb;
        #else
          vec3 tint = vTint;
        #endif
        gl_FragColor = vec4(mix(tint, vec3(.07,.20,.36), .38), .62);
        #include <colorspace_fragment>
      }`,
  });
}
