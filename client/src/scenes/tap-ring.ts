import * as THREE from "three";

// Ground rings drawn as a small constellation: six four-point stars on a hexagon, joined by hairlines.
// The tap ring flies out and comes apart; the destination ring holds still and its stars breathe.
// Neither reads a choice, a speaker, or an answer: they only say "pressed" and "going there".

const LIFE = .34, STILL_LIFE = .2;
const reduced = typeof window !== "undefined" && window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : undefined;
const clamp01 = (u: number) => Math.min(1, Math.max(0, u));

export interface TapRingFrame {
  /** Hexagon radius as a multiple of the resting ring. */
  expand: number;
  /** How much of each hairline has come apart from its middle, 0 to 1. */
  erode: number;
  /** Star size as a multiple of the resting star. */
  star: number;
  opacity: number;
  visible: boolean;
}

/** Look of the tap ring `age` seconds after the tap: the stars fly out fast, the lines part from their middles, then the stars shrink to points. */
export function tapRingAt(age: number, still: boolean): TapRingFrame {
  if (still) return { expand: 1, erode: 0, star: 1, opacity: .85, visible: age < STILL_LIFE };
  const u = clamp01(age / LIFE);
  const out = 1 - (1 - clamp01(u / .3)) ** 3, part = clamp01((u - .3) / .55), shrink = clamp01((u - .55) / .45);
  return { expand: .72 + .36 * out, erode: part * part * (3 - 2 * part), star: 1.25 - .25 * out - shrink * shrink, opacity: .9 * (1 - clamp01((u - .85) / .15)), visible: age < LIFE };
}

// One unit of `p` is half the plane. The hexagon sits at radius .55 like the old band, so the scale callers set still fits the target.
// Each shape is drawn twice: a deep-indigo halo carries it across the pale star-sand path, the star-cream core reads on the dark moss.
const FRAGMENT = `
uniform vec3 uColor, uRim; uniform float uExpand, uErode, uStar, uOpacity, uTime, uTwinkle;
varying vec2 vUv;
float segment( vec2 p, vec2 a, vec2 b, out float t ) {
  vec2 ab = b - a; t = clamp( dot( p - a, ab ) / dot( ab, ab ), 0., 1. );
  return length( p - a - ab * t );
}
// A four-point star: two thin diamonds crossed. Returns roughly the distance to its edge, negative inside.
float star( vec2 q, float s ) {
  q = abs( q );
  return ( min( q.x + q.y * 3.2, q.x * 3.2 + q.y ) - s ) / 3.35;
}
void main() {
  vec2 p = vUv * 2. - 1.;
  float r = .55 * uExpand, px = fwidth( p.x ) + fwidth( p.y );
  float core = 0., halo = 0.;
  for ( int i = 0; i < 6; i++ ) {
    float a = float( i ) * 1.0472, b = a + 1.0472;
    vec2 s0 = r * vec2( cos( a ), sin( a ) ), s1 = r * vec2( cos( b ), sin( b ) );
    float t; float d = segment( p, s0, s1, t );
    // Lines part from the middle out, so the shape comes apart instead of fading.
    float keep = step( uErode * .5, abs( t - .5 ) ) * step( uErode, .999 );
    core = max( core, keep * ( 1. - smoothstep( .028 - px, .028 + px, d ) ) );
    halo = max( halo, keep * ( 1. - smoothstep( .065 - px, .065 + px, d ) ) );
    float breathe = 1. - uTwinkle * .22 * ( 1. + sin( uTime * 2.2 + float( i ) * 2.1 ) );
    float sd = star( p - s0, .17 * uStar * breathe );
    core = max( core, 1. - smoothstep( -px, px, sd ) );
    halo = max( halo, 1. - smoothstep( .03 - px, .03 + px, sd ) );
  }
  float alpha = max( core, halo * .55 ) * uOpacity;
  if ( alpha < .01 ) discard;
  gl_FragColor = vec4( mix( uRim, uColor, core ), alpha );
  #include <colorspace_fragment>
}`;

export type TapRing = THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;

function constellationRing(opacity: number, twinkle: boolean): TapRing {
  const ring = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color("#FFF6D6") }, uRim: { value: new THREE.Color("#2E274D") },
      uExpand: { value: 1 }, uErode: { value: 0 }, uStar: { value: 1 }, uOpacity: { value: opacity }, uTime: { value: 0 }, uTwinkle: { value: twinkle ? 1 : 0 },
    },
    vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1. ); }",
    fragmentShader: FRAGMENT, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  }));
  ring.rotation.x = -Math.PI / 2; ring.visible = false; return ring;
}

export function createTapRing(): TapRing { return constellationRing(0, false); }

/** The ring under the end of an auto-walk path: held still, its stars breathe slowly unless motion is reduced. */
export function createDestinationRing(): TapRing {
  const ring = constellationRing(.9, !reduced?.matches);
  // Only the shared clock moves it, so it needs no per-frame call from the scene.
  ring.onBeforeRender = () => { ring.material.uniforms.uTime!.value = performance.now() / 1000; };
  return ring;
}

const DESTINATION_FADE = .18;
/** Visibility of the destination ring, 0 to 1: back at once when a walk starts, eased out over ~.18 s when it ends (arrival, a drag taking over, a block). */
export function destinationFade(fade: number, active: boolean, dt: number, instant = false): number {
  if (active) return 1;
  return instant ? 0 : Math.max(0, fade - dt / DESTINATION_FADE);
}

/** Show the destination ring at `fade`; the caller keeps the last position while it fades. */
export function setDestinationFade(ring: TapRing, fade: number): void {
  ring.visible = fade > 0; ring.material.uniforms.uOpacity!.value = .9 * fade;
}

export function updateTapRing(ring: TapRing, age: number): void {
  const frame = tapRingAt(age, !!reduced?.matches);
  ring.visible = frame.visible; if (!frame.visible) return;
  const uniforms = ring.material.uniforms;
  uniforms.uExpand!.value = frame.expand; uniforms.uErode!.value = frame.erode; uniforms.uStar!.value = frame.star; uniforms.uOpacity!.value = frame.opacity;
}
