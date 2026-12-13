import * as THREE from "three";
import type { Sky } from "../core/constellation";
import { crackedShell } from "./star-shell";

// Timing belongs to the reader. Lingering on a line lets the stars breathe,
// advancing immediately carries the current pose through to the next cue.
export const SHELL_BEATS = [.03, .14, .23, .44, .739, 1, 1.45, 1.52] as const;
const ink = ["#ffcc85", "#ffb898", "#c0b2ff", "#83e6eb", "#ffda91", "#b6caff"];

const night = /* glsl */`
varying vec2 p;
uniform float clockTime, phase;
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(.1031,.1030,.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.x+q.y) * q.z);
}
float dust(vec2 x) {
  vec2 cell = floor(x);
  vec2 f = fract(x) - vec2(.18 + .64*hash(cell),.18 + .64*hash(cell+5.52));
  float star = hash(cell-4.26);
  return step(.7,star) * (.64+.28*sin(clockTime + 23.*star)) *
    (.72 * (1.-smoothstep(.003,.004+star*.04,length(f))) + .048*exp(-20.*dot(f,f)));
}
void main() {
  float r = length(p);
  float splitting = smoothstep(.22,.52,phase) * (1. - smoothstep(.48,.83,phase));
  float open = smoothstep(.45,1.,phase);
  float mirrors = smoothstep(1.,1.42,phase);
  float wave = sin(2.4*p.x + .07*clockTime + .54 * sin(4.*p.y));
  float cloud = p.y - .21*p.x - .2*wave + .24 + .16*sin(3.1*p.x + p.y + .15*clockTime);
  vec3 color = vec3(.041,.046,.136);
  color += mix(vec3(.13,.089,.245),vec3(.04,.2,.261),smoothstep(-1.7,.3,p.x)) * (.39+.61*exp(-2.*cloud*cloud));
  color += vec3(.154,.101,.252) * exp(-14.*cloud*cloud) * (.75+.24*sin(8.*p.x + p.y*19.+.17*clockTime));
  vec2 drift = vec2(.004,.002)*clockTime;
  color += (dust((p-drift)*12.) + .52*dust((p+.5*drift)*28.)) * vec3(1.,.89,.72);
  float disks = min(abs(p.x),abs(abs(p.x)-.86));
  float oval = length(vec2(disks*1.3,p.y));
  float ring = mix(r,oval,mirrors);
  float radius = mix(.69,.456,mirrors);
  float line = 1.-smoothstep(0.,.004+fwidth(ring),abs(ring-radius));
  float arch = 1.-smoothstep(0.,.003+fwidth(ring),abs(ring-radius-.032));
  float angle = atan(p.y, p.x+.0001);
  color += vec3(.62,.48,.28)*(.44*line + .23*arch*step(0.,sin(66.*angle))) * (.28+.72*open);
  color += vec3(.52,.28,.17) * exp(-10. * abs(ring-radius+.09)) * (.42+.4*splitting);
  color += vec3(.36,.2,.23) * exp(-3.*ring*ring);
  color += vec3(1.,.71,.36) * splitting * (exp(-11.*r*r) * .78 + .18*exp(-60.*abs(p.y)-1.5*abs(p.x)));
  if (mirrors > 0.) {
    // One light inside a shell, two intersecting orbits and a far star above water.
    vec2 m = vec2(p.x - clamp(floor(p.x/.86 + .5), -1., 1.)*.86,p.y);
    float shape;
    vec2 q = abs(m);
    float star = q.x + q.y + 81.*q.x*q.y;
    float gleam = 1. - smoothstep(.019,.097,star);
    if (p.x < -.43) {
      float egg = length(vec2(m.x * (1.31 + .98*m.y),m.y));
      shape = abs(egg - .169);
    } else if (p.x < .43) {
      shape = abs(length(vec2(abs(m.x) - .059,m.y)) - .095);
      gleam = 1.-smoothstep(.0,.06,star);
    } else {
      shape = abs(length(vec2(m.x,m.y*5.+.59))-.119);
      shape = min(shape, abs(q.x * 1.32 + q.y*.86 + 16.*q.x*q.y - .146));
      gleam *= 1.48;
    }
    color += vec3(1.,.79,.48) * smoothstep(.26,1.,mirrors) * (
      .88*(1.-smoothstep(.001,.006+min(.021,fwidth(shape)),shape)) + .17*exp(-26.*shape) + gleam);
  }
  color *= 1. - .51*smoothstep(.75,2.45,r);
  gl_FragColor=vec4(color,1.);
}`;

const glints = /* glsl */`
varying vec3 tint;
varying float weight;
void main(){
  vec2 p = abs(gl_PointCoord * 2.-1.);
  float r = dot(p,p);
  float edge = 1. - smoothstep(.39,.55,p.x + p.y + 22. * p.x * p.y);
  float bloom = .49*exp(-15.*r) + .2*exp(-5.*r);
  gl_FragColor = vec4(tint * bloom + mix(tint, vec3(1.), .66) * edge, weight);
}`;

/**
 * The last page uses the existing WebGL context. The three-dimensional shell is
 * replaced by exactly one star per decision, then the threads form three mirrors.
 * Nothing on this stage is saved to a URL, exported to a card or sent to the server.
 */
export class Becoming {
  readonly scene = new THREE.Scene();
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 20);
  private time = { value: 0 };
  private phase = { value: 0 };
  private scale = { value: 1 };
  private goal = 0;
  private shell = crackedShell({ phase: this.phase, clockTime: this.time });
  private positions: THREE.BufferAttribute;
  private links: THREE.BufferAttribute;
  private lines: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  private resolution = new THREE.Vector2();
  private meshes: THREE.Mesh[] = [];
  private stars: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;

  constructor(private sky: Sky) {
    this.camera.position.z = 5;
    const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(24, 16), new THREE.ShaderMaterial({
      uniforms: { phase: this.phase, clockTime: this.time },
      vertexShader: "varying vec2 p; void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader: night, depthWrite: false, toneMapped: false,
    }));
    backdrop.position.z = -3;
    this.meshes.push(backdrop, this.shell);
    this.positions = new THREE.BufferAttribute(new Float32Array(sky.stars.length * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.links = new THREE.BufferAttribute(new Float32Array(sky.edges.length * 6), 3).setUsage(THREE.DynamicDrawUsage);
    this.lines = new THREE.LineSegments(
      new THREE.BufferGeometry().setAttribute("position", this.links),
      new THREE.LineBasicMaterial({ color: "#ffdcac", transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }),
    );
    const dots = new THREE.BufferGeometry().setAttribute("position", this.positions);
    const color = new THREE.Color();
    dots.setAttribute("hue", new THREE.Float32BufferAttribute(sky.stars.flatMap(point => color.set(ink[point.strand]!).convertLinearToSRGB().toArray()), 3));
    this.stars = new THREE.Points(dots, new THREE.ShaderMaterial({
      uniforms: { clockTime: this.time, scalePx: this.scale, phase: this.phase },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
      vertexShader: `
        attribute vec3 hue;
        uniform float clockTime, phase, scalePx;
        varying vec3 tint;
        varying float weight;
        void main(){
          float light = .87+.13*sin(clockTime * 2.17 + float(gl_VertexID)*1.794);
          weight = light * smoothstep(.045,.21,phase);
          tint = hue;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
          gl_PointSize=scalePx*(.59+.41*smoothstep(.34,.71,phase))*light;
        }`,
      fragmentShader: glints,
    }));
    this.lines.frustumCulled = this.stars.frustumCulled = false;
    this.lines.renderOrder = 2; this.stars.renderOrder = 3;
    this.scene.add(...this.meshes, this.lines, this.stars);
  }

  cue(beat: number): void { this.goal = SHELL_BEATS[THREE.MathUtils.clamp(beat - 1, 0, SHELL_BEATS.length - 1)]!; }

  pose(dt: number, still: boolean, width: number, height: number): void {
    const aspect = width / Math.max(height, 1);
    const frame = Math.max(1, 1.35 / aspect);
    this.camera.left = -aspect * frame; this.camera.right = aspect * frame;
    this.camera.top = .71 * frame; this.camera.bottom = -1.29 * frame;
    this.camera.updateProjectionMatrix();
    this.scale.value = Math.min(108, height * .094 / frame);
    if (!still) this.time.value += dt;
    const t = this.time.value;
    const phase = this.phase.value = still ? this.goal : THREE.MathUtils.damp(this.phase.value, this.goal, 4.15, dt);
    const opening = THREE.MathUtils.smoothstep(phase, .38, .96);
    const rings = THREE.MathUtils.smoothstep(phase, 1.01, 1.44);
    this.shell.visible = phase < .93;
    this.shell.position.y = .013 * Math.sin(t * 1.6);
    const skew = .089 * Math.sin(t*.74);
    this.sky.stars.forEach(({ x, y, z }, i) => {
      const a = i * 2.399963 + .13 * t, altitude = 1 - (2*i + 1) / this.sky.stars.length;
      const r = .405 * Math.sqrt(1-altitude*altitude) * (1-.14*altitude);
      const spiral = (1-opening) * .89 + skew;
      const xx = x * Math.cos(spiral) - y * Math.sin(spiral);
      const yy = x * Math.sin(spiral) + y * Math.cos(spiral);
      const halo = .55 + .26 * Math.sin(opening * Math.PI);
      const orbit = Math.floor(i/3) * Math.PI / 7 + t*.08 + x*.14;
      const mx = (i % 3 - 1) * .86 + Math.sin(orbit) * (.266 + z * .23);
      const my = Math.cos(orbit) * (.365 + z * .23);
      const mix = THREE.MathUtils.lerp;
      this.positions.setXYZ(i,
        mix(mix(Math.cos(a) * r, xx * halo + z * skew, opening), mx, rings),
        mix(mix(altitude * .524 + this.shell.position.y, yy * halo, opening), my, rings),
        mix(r * Math.sin(a), z + .08 * Math.sin(t + i), opening));
    });
    this.positions.needsUpdate = true;
    this.lines.material.opacity = .62 * opening * (1 - rings);
    this.lines.visible = this.lines.material.opacity > .01;
    if (this.lines.visible) {
      this.sky.edges.forEach(([a, b], index) => {
        this.links.copyAt(index * 2, this.positions, a);
        this.links.copyAt(index * 2 + 1, this.positions, b);
      });
      this.links.needsUpdate = true;
    }
  }

  render(renderer: THREE.WebGLRenderer, dt: number, still: boolean, aspect: number): void {
    renderer.getDrawingBufferSize(this.resolution);
    this.pose(dt, still, aspect * this.resolution.height, this.resolution.height);
    renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    for (const o of [...this.meshes, this.stars, this.lines]) {
      o.geometry.dispose();
      if (Array.isArray(o.material)) o.material.forEach(m => m.dispose()); else o.material.dispose();
    }
    this.scene.clear();
  }
}
