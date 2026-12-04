import * as THREE from "three";

// Small bursts of star motes for moments the player causes (picking something up, setting it down).
// Every mote moves in the vertex shader from its spawn data and the current time, so a burst costs one attribute
// upload when it starts and nothing per frame after that beyond one uniform.

const POOL = 96, PER_BURST = 16, LIFE = .7;

const VERTEX = `
attribute vec3 aVelocity; attribute float aStart; attribute float aSize;
uniform float uTime, uPixel;
varying float vFade, vSpin;
void main() {
  float age = uTime - aStart;
  // Each mote turns a little as it rises, from a start angle of its own.
  vSpin = aStart * 37. + age * 2.5;
  float alive = step( 0., age ) * step( age, ${LIFE.toFixed(2)} );
  float u = clamp( age / ${LIFE.toFixed(2)}, 0., 1. );
  // Rises with a soft drag, then hangs: the motes slow to a stop instead of falling back.
  vec3 p = position + aVelocity * ( 1. - exp( -4. * age ) ) / 4.;
  vec4 mv = modelViewMatrix * vec4( p, 1. );
  gl_Position = projectionMatrix * mv;
  vFade = alive * ( 1. - u * u );
  gl_PointSize = alive * aSize * ( 1. - .5 * u ) * uPixel;
}`;
const FRAGMENT = `
uniform vec3 uColor;
varying float vFade, vSpin;
void main() {
  // A four-point star mote, matching the constellation tap ring, with a soft bright core.
  vec2 q = ( gl_PointCoord - .5 ) * 2.;
  float c = cos( vSpin ), s = sin( vSpin );
  q = abs( mat2( c, -s, s, c ) * q );
  float d = min( q.x + q.y * 2.6, q.x * 2.6 + q.y );
  float a = max( 1. - smoothstep( .55, 1., d ), .6 * ( 1. - smoothstep( 0., .45, length( q ) ) ) ) * vFade;
  if ( a < .01 ) discard;
  gl_FragColor = vec4( uColor, a );
  #include <colorspace_fragment>
}`;

export class MoteBursts {
  readonly points: THREE.Points;
  private readonly material: THREE.ShaderMaterial;
  private next = 0;
  private time = 0;
  private seed = 1;
  private readonly still: boolean;

  constructor(scene: THREE.Object3D) {
    this.still = typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(POOL * 3), 3).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute("aVelocity", new THREE.BufferAttribute(new Float32Array(POOL * 3), 3).setUsage(THREE.DynamicDrawUsage));
    // Start far in the past so the pool begins dead.
    geometry.setAttribute("aStart", new THREE.BufferAttribute(new Float32Array(POOL).fill(-1e3), 1).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute("aSize", new THREE.BufferAttribute(new Float32Array(POOL), 1).setUsage(THREE.DynamicDrawUsage));
    // Pale nebula slate from the design system: the gold star colour is kept for buttons and progress marks.
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uPixel: { value: 1 }, uColor: { value: new THREE.Color("#F5F2FA") } },
    });
    this.points = new THREE.Points(geometry, this.material);
    this.points.name = "mote-bursts"; this.points.frustumCulled = false; this.points.matrixAutoUpdate = false;
    scene.add(this.points);
  }

  private random(): number { this.seed = (this.seed * 16807) % 2147483647; return (this.seed - 1) / 2147483646; }

  /** Sets how many device pixels one point-size unit covers, so motes look the same on every screen. */
  resize(pixelRatio: number): void { this.material.uniforms.uPixel!.value = pixelRatio; }

  /** Starts a burst at `at` (world units), spreading upward; `spread` widens the ring. */
  burst(at: THREE.Vector3, spread = 1): void {
    if (this.still) return;
    const geometry = this.points.geometry;
    const position = geometry.getAttribute("position") as THREE.BufferAttribute, velocity = geometry.getAttribute("aVelocity") as THREE.BufferAttribute;
    const start = geometry.getAttribute("aStart") as THREE.BufferAttribute, size = geometry.getAttribute("aSize") as THREE.BufferAttribute;
    const first = this.next;
    for (let i = 0; i < PER_BURST; i++) {
      const k = (first + i) % POOL, angle = (i / PER_BURST + this.random() * .3) * Math.PI * 2, out = (.35 + this.random() * .5) * spread;
      position.setXYZ(k, at.x + Math.cos(angle) * .08, at.y + this.random() * .1, at.z + Math.sin(angle) * .08);
      velocity.setXYZ(k, Math.cos(angle) * out, .8 + this.random() * .9, Math.sin(angle) * out);
      start.setX(k, this.time + this.random() * .06); size.setX(k, 7 + this.random() * 5);
    }
    this.next = (first + PER_BURST) % POOL;
    for (const attribute of [position, velocity, start, size]) {
      attribute.clearUpdateRanges();
      const width = attribute.itemSize;
      if (first + PER_BURST <= POOL) attribute.addUpdateRange(first * width, PER_BURST * width);
      else { attribute.addUpdateRange(first * width, (POOL - first) * width); attribute.addUpdateRange(0, (first + PER_BURST - POOL) * width); }
      attribute.needsUpdate = true;
    }
  }

  update(dt: number): void {
    this.time += dt; this.material.uniforms.uTime!.value = this.time;
    // Nothing to draw once the last burst has faded.
    this.points.visible = this.time - this.lastStart() < LIFE + .1;
  }

  private lastStart(): number {
    const start = this.points.geometry.getAttribute("aStart") as THREE.BufferAttribute;
    return start.getX((this.next + POOL - 1) % POOL);
  }
}

/** A quick squash-and-stretch on an object, played from tick(); only objects mid-pop cost anything. */
export class Pops {
  private active: { object: THREE.Object3D; base: THREE.Vector3; age: number }[] = [];
  private readonly still = typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  pop(object: THREE.Object3D): void {
    if (this.still) return;
    const running = this.active.find(entry => entry.object === object);
    if (running) { running.age = 0; return; }
    this.active.push({ object, base: object.scale.clone(), age: 0 });
  }

  update(dt: number): void {
    if (!this.active.length) return;
    this.active = this.active.filter(entry => {
      entry.age += dt;
      const u = Math.min(1, entry.age / .32), wobble = Math.sin(u * Math.PI * 2.5) * (1 - u) * .18;
      entry.object.scale.set(entry.base.x * (1 - wobble * .5), entry.base.y * (1 + wobble), entry.base.z * (1 - wobble * .5));
      if (u < 1) return true;
      entry.object.scale.copy(entry.base); return false;
    });
  }
}
