import * as THREE from "three";
import { reveal } from "./nature-reveal";

const KINDS = { pool: 0, lamp: 1, ember: 2, star: 3, veil: 4, footprint: 5 } as const;
type Light = { kind: keyof typeof KINDS; x: number; y: number; z: number; radius: number; color: string; power: number; fragment?: number };
const PRINTS = 6;

// Screen-facing glass, low light on the path, rising embers, the gate and star prints use one
// depth-tested transparent pass. No light array, extra render target, or full-frame bloom pass.
const vertexShader = /* glsl */`
attribute vec4 anchor;
attribute vec4 tint;
attribute vec3 lamp;
uniform float clockTime, fragments, quiet;
uniform vec4 hero;
varying vec2 p;
varying vec3 glow;
varying float kind;
void main() {
  p = position.xy;
  kind = lamp.x;
  vec3 origin = anchor.xyz;
  float radius = anchor.w, phase = lamp.z, strength = tint.a;
  float pulse = .5 + .5 * sin(clockTime * 2.3 + phase);
  if (lamp.y > fragments || radius <= 0.) { gl_Position = vec4(2., 2., 2., 1.); return; }
  if (kind > 4.5) {
    // A very short, colour-neutral echo of a footfall. Old footfalls are never replayed.
    float age = (clockTime - phase) * 1.25;
    if (age >= 1. || quiet > .5) { gl_Position = vec4(2., 2., 2., 1.); return; }
    strength *= pow(max(0., 1. - age), 1.7);
    radius *= .7 + age * 1.3;
    origin.y += age * .038;
  } else if (kind > 1.5 && kind < 2.5) {
    float age = fract(clockTime * .68 + phase);
    origin.y += age * (.29 + .09 * sin(phase));
    origin.xz += vec2(cos(phase + age * 2.4), sin(phase * 3.)) * (.034 + age * .092);
    strength *= 4. * age * (1. - age);
  } else {
    strength *= .86 + .24 * pulse;
  }
  vec4 camera = viewMatrix * vec4(origin, 1.);
  if (kind > .5 && kind < 3.5 && hero.w > .5) {
    vec2 dist = (camera.xy - hero.xy) / vec2(.47, .70);
    strength *= 1. - smoothstep(.0, .35, camera.z - hero.z) * (1. - smoothstep(.48, 1., length(dist)));
  }
  if (kind < .5 || kind > 4.5) {
    camera += viewMatrix * vec4(p.x * radius, 0., p.y * radius, 0.);
  } else {
    camera.xy += p * radius * (kind > 3.5 ? vec2(.56, 1.) : vec2(1.));
    camera.z += min(.18, radius * .32);
  }
  glow = tint.rgb * strength;
  gl_Position = projectionMatrix * camera;
}`;

const fragmentShader = /* glsl */`
varying vec2 p;
varying vec3 glow;
varying float kind;
uniform float clockTime;
void main() {
  float r2 = dot(p, p), falloff = max(0., 1. - r2);
  vec2 q = abs(p);
  float light = falloff * falloff;
  if (kind < .5) {
    light *= 1. - .85 * r2;
  } else if (kind > 3.5 && kind < 4.5) {
    // Curtains of light reflected inside the broken shell, tapering above the threshold.
    float wave = sin(p.x * 23. + .56 * sin(clockTime * 1.4 + p.y * 3.));
    float beam = smoothstep(.68, 1., wave) * (.55 + .45 * sin(p.y * 4. + p.x * 7. - clockTime));
    light = (1. - smoothstep(.1, .96, q.x)) * (1. - smoothstep(.43, 1., q.y)) * (.48 + beam);
  } else {
    float rays = q.x + q.y + 12. * q.x * q.y;
    float needle = 1. - smoothstep(.04, kind > 2.5 ? .55 : .27, rays);
    float core = 1. - smoothstep(0., .04, r2);
    light = light * (.09 + .48 / (1. + 17. * r2)) + core * .56 + needle * 1.6;
  }
  // Preserve the transparent sky outside the island. Opaque alpha here would expose the entire quad.
  float alpha = clamp(max(glow.r, max(glow.g, glow.b)) * light, 0., 1.);
  gl_FragColor = vec4(glow * light, alpha);
}`;

export class LanternLight {
  private lamps: Light[] = [];
  private anchors!: THREE.InstancedBufferAttribute;
  private settings!: THREE.InstancedBufferAttribute;
  private foot = 0;
  private time = { value: 0 };
  private fragments = { value: 0 };
  private quiet = { value: 0 };

  lamp(x: number, y: number, z: number, radius: number, color: string, power = .72, fragment = 0): void {
    this.lamps.push({ kind: fragment ? "star" : "lamp", x, y, z, radius, color, power: power * (fragment ? .55 : .65), fragment });
  }

  // Reserve the moving shell lights with the fixtures before build(). They
  // use the existing additive pass, including the depth test at the gate.
  movingStar(color: string): (point: THREE.Vector3, radius: number) => void {
    const index = this.lamps.length;
    this.lamps.push({ kind: "star", x: 0, y: 0, z: 0, radius: 0, color, power: .64 });
    return (point, radius) => {
      this.anchors.setXYZW(index, point.x, point.y, point.z, radius);
      this.anchors.addUpdateRange(index * 4, 4);
      this.anchors.needsUpdate = true;
    };
  }

  pool(x: number, y: number, z: number, radius: number, color: string, power = .25, fragment = 0): void {
    this.lamps.push({ kind: "pool", x, y: y + .024, z, radius, color, power, fragment });
  }

  ember(x: number, y: number, z: number, color: string): void {
    for (let i = 0; i < 5; i++) this.lamps.push({ kind: "ember", x, y, z, radius: .034 + i * .004, color, power: 1.15 });
  }

  veil(x: number, y: number, z: number): void {
    this.lamps.push({ kind: "veil", x, y: y + .64, z, radius: .95, color: "#9c9eff", power: .62 });
  }

  build(scene: THREE.Scene): void {
    this.foot = this.lamps.length;
    for (let i = 0; i < PRINTS; i++) this.lamps.push({ kind: "footprint", x: 0, y: 0, z: 0, radius: 0, color: "#ffe3b9", power: .79 });
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute([-1,-1,0, 1,-1,0, 1,1,0, -1,1,0], 3));
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    geometry.instanceCount = this.lamps.length;
    this.anchors = new THREE.InstancedBufferAttribute(new Float32Array(this.lamps.length * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.settings = new THREE.InstancedBufferAttribute(new Float32Array(this.lamps.length * 3), 3).setUsage(THREE.DynamicDrawUsage);
    const tint = new THREE.InstancedBufferAttribute(new Float32Array(this.lamps.length * 4), 4);
    const color = new THREE.Color();
    this.lamps.forEach(({ kind, x, y, z, radius, color: hex, power, fragment }, i) => {
      color.set(hex).convertLinearToSRGB();
      tint.setXYZW(i, color.r, color.g, color.b, power);
      this.anchors.setXYZW(i, x, y, z, radius);
      this.settings.setXYZ(i, KINDS[kind], fragment ?? 0, i * 2.613);
    });
    geometry.setAttribute("anchor", this.anchors);
    geometry.setAttribute("lamp", this.settings);
    geometry.setAttribute("tint", tint);
    const material = new THREE.ShaderMaterial({
      transparent: true, blending: THREE.AdditiveBlending, premultipliedAlpha: true, depthWrite: false, toneMapped: false,
      // A ground quad and a camera-facing quad have opposite winding.
      side: THREE.DoubleSide, forceSinglePass: true, vertexShader, fragmentShader,
      uniforms: { hero: { value: reveal.uReveal.value[0] }, clockTime: this.time, fragments: this.fragments, quiet: this.quiet },
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = "lantern-light"; mesh.frustumCulled = false; mesh.renderOrder = 1;
    scene.add(mesh);
  }

  setFragments(count: number): void { this.fragments.value = count; }

  footfall(point: THREE.Vector3, yaw: number): void {
    const i = this.foot, side = (i % 2 ? 1 : -1) * .048;
    this.anchors.setXYZW(i, point.x + Math.cos(yaw) * side, point.y + .035, point.z - Math.sin(yaw) * side, .145);
    this.settings.setZ(i, this.time.value);
    this.anchors.addUpdateRange(i * 4, 4); this.settings.addUpdateRange(i * 3, 3);
    this.anchors.needsUpdate = this.settings.needsUpdate = true;
    this.foot = i + 1 === this.lamps.length ? this.lamps.length - PRINTS : i + 1;
  }

  update(dt: number, still: boolean): void {
    this.quiet.value = still ? 1 : 0;
    if (!still) this.time.value += dt;
  }
}
