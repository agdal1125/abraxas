import * as THREE from "three";
import { MAX_FRAGMENTS } from "../core/fragments";
import { TO_CAMERA } from "./light-rig";

export type GateMoment = "gather" | "hold" | "release";

// The light lives inside the two shell halves. The solid stone and passing characters still occlude it.
const veil = () => new THREE.ShaderMaterial({
  uniforms: { uTime: { value: 0 }, uOpen: { value: 0 } },
  transparent: true, depthWrite: false, toneMapped: false,
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
    }`,
  fragmentShader: `
    varying vec2 vUv;
    uniform float uTime, uOpen;
    void main() {
      vec2 p = (vUv - .5) * 2.;
      float x = p.x + .09 * sin(p.y * 4. + uTime) * (1. - abs(p.y));
      float r = length(vec2(p.x * (1.54 + .22 * p.y), p.y * .93));
      float cloud = .47 + .25 * sin(10. * x + 2.7 * p.y + uTime) + .17 * sin(23. * x - 4.7 * p.y);
      float rim = 1. - smoothstep(.0, .24, abs(r - .79));
      float ray = exp(-abs(x) * (17. - 14. * uOpen));
      vec3 colour = mix(vec3(.053, .023, .21), vec3(.18, .41, .86), cloud);
      colour += vec3(.61, .23, .48) * (1. - smoothstep(.05, .73, r));
      colour += vec3(.92, .65, .32) * (ray * (.46 + .8 * uOpen) + .43 * rim);
      vec2 star = abs((p - vec2(0., .04)) * vec2(3.6, 2.6));
      colour += vec3(1., .88, .56) * (1. - smoothstep(.89, 1., star.x + star.y + 8. * star.x * star.y));
      float alpha = 1. - smoothstep(.72, 1., r);
      gl_FragColor = vec4(colour, alpha);
      #include <colorspace_fragment>
    }`,
});

// Light falling through the arch onto the threshold. It is brightest at the sill and widens as it leaves.
const spill = () => new THREE.ShaderMaterial({
  uniforms: { uOpen: { value: 0 } },
  transparent: true, depthWrite: false, toneMapped: false,
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
    }`,
  fragmentShader: `
    varying vec2 vUv;
    uniform float uOpen;
    void main() {
      float away = 1. - vUv.y;
      float side = abs(vUv.x - .5) * 2. / (.62 + .38 * away);
      float beam = 1. - smoothstep(.2, 1., side);
      float fall = smoothstep(0., .08, away) * pow(1. - away, 1.8);
      vec3 colour = mix(vec3(.42, .46, .86), vec3(.96, .84, .66), .35 + .4 * uOpen);
      gl_FragColor = vec4(colour, beam * fall * (.24 + .2 * uOpen));
      #include <colorspace_fragment>
    }`,
});

// Each facet takes one of three steps from its own direction, so a shard reads as cut crystal while it turns.
// The light direction is fixed in view space: no lamp, chapter or answer changes it.
const crystal = () => new THREE.ShaderMaterial({
  toneMapped: false,
  vertexShader: `
    varying vec3 vTone;
    void main() {
      mat3 turn = mat3(instanceMatrix);
      vec3 stretch = max(vec3(dot(turn[0], turn[0]), dot(turn[1], turn[1]), dot(turn[2], turn[2])), 1e-6);
      vec3 facet = normalize(normalMatrix * (turn * (normal / stretch)));
      float lit = dot(facet, normalize(vec3(-.55, .62, .56)));
      vec3 shade = instanceColor * vec3(.62, .45, .58);
      vTone = mix(mix(shade, instanceColor * .84, smoothstep(-.35, .3, lit)), mix(instanceColor, vec3(1., .92, .8), .5), smoothstep(.45, .95, lit));
      gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.);
    }`,
  fragmentShader: `
    varying vec3 vTone;
    void main() {
      gl_FragColor = vec4(vTone, 1.);
      #include <colorspace_fragment>
    }`,
});

export class GateLight {
  readonly group = new THREE.Group();
  private readonly glow = new THREE.Mesh(new THREE.PlaneGeometry(1.74, 1.74), veil());
  private readonly shards = new THREE.InstancedMesh(new THREE.OctahedronGeometry(.067), crystal(), MAX_FRAGMENTS);
  private readonly spill = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5).rotateX(-Math.PI / 2), spill());
  private readonly shape = new THREE.Object3D();
  private readonly heart = new THREE.Vector3();
  private elapsed = 0;
  moment: GateMoment = "hold";

  constructor(at: THREE.Vector3) {
    this.group.name = "memory-gate-light";
    this.group.position.copy(at);
    this.glow.position.set(0, .83, 0);
    this.shards.frustumCulled = false;
    this.shards.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < MAX_FRAGMENTS; i++) this.shards.setColorAt(i, new THREE.Color(i % 3 === 0 ? "#ffce6d" : "#fff4cd"));
    this.spill.name = "gate-spill";
    this.spill.position.set(0, .035, .98);
    this.group.add(this.glow, this.spill, this.shards);
  }

  show(moment: GateMoment, count: number, player: THREE.Vector3, still: boolean): void {
    this.moment = moment;
    this.elapsed = still || moment === "hold" ? 2 : 0;
    this.shards.count = THREE.MathUtils.clamp(count, 0, MAX_FRAGMENTS);
    this.shards.visible = true;
    this.group.visible = true;
    this.heart.copy(player).sub(this.group.position).addScaledVector(TO_CAMERA, .25);
    this.heart.y += .24;
    this.pose(this.elapsed);
  }

  update(dt: number, still: boolean): void {
    if (!this.group.visible || this.elapsed >= 2) return;
    this.elapsed = still ? 2 : Math.min(2, this.elapsed + dt);
    this.pose(this.elapsed);
  }

  private pose(time: number): void {
    const opening = this.moment === "release";
    this.glow.material.uniforms.uTime!.value = opening ? 2 : time;
    this.glow.material.uniforms.uOpen!.value = this.spill.material.uniforms.uOpen!.value = opening ? THREE.MathUtils.smoothstep(time, 0, .66) : 0;
    if (opening && time >= 2) { this.shards.visible = false; return; }
    // Paired arcs over the shell converge at the same point on the cloak, regardless of the answers.
    for (let i = 0; i < this.shards.count; i++) {
      const side = i % 2 ? 1 : -1;
      const angle = Math.PI * (Math.floor(i / 2) + .62) / MAX_FRAGMENTS;
      const gather = opening ? 1 : THREE.MathUtils.smoothstep(time - i * .043, 0, 1.02);
      const flight = opening ? THREE.MathUtils.smoothstep(time - .28 - i * .042, 0, 1.18) : 0;
      const arc = Math.sin(Math.PI * flight);
      const part = this.shape;
      part.position.set(side * (.86 + (1 - gather) * .26) * Math.cos(angle),
        .11 + 1.61 * Math.sin(angle) + (1 - gather) * .26, .31 + .07 * Math.sin(3 * i));
      part.position.lerp(this.heart, flight);
      part.position.x += side * arc * .32;
      part.position.y += arc * (.05 + .026 * i);
      part.rotation.set(.1, .47 + flight * 4.2, side * (angle + (1 - gather) * 1.8));
      const size = (.88 + .15 * Math.cos(i * 5)) * gather * (1 + .46 * arc) * (1 - flight ** 4);
      part.scale.set(size, size * 1.72, size);
      part.updateMatrix();
      this.shards.setMatrixAt(i, part.matrix);
    }
    this.shards.instanceMatrix.needsUpdate = true;
  }
}