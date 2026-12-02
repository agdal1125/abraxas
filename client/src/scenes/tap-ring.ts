import * as THREE from "three";

const LIFE = .3, STILL_LIFE = .2;
const reduced = typeof window !== "undefined" && window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : undefined;
const clamp01 = (u: number) => Math.min(1, Math.max(0, u));

export interface TapRingFrame { expand: number; width: number; opacity: number; visible: boolean }

/** Look of the tap ring `age` seconds after the tap: it spreads fast, then the band thins to nothing. Opacity only helps at the very end. */
export function tapRingAt(age: number, still: boolean): TapRingFrame {
  if (still) return { expand: 1, width: 1, opacity: .8, visible: age < STILL_LIFE };
  const u = clamp01(age / LIFE), thin = clamp01((u - .5) / .5);
  return { expand: 1 + .4 * (1 - (1 - u) ** 3), width: 1 - thin * thin, opacity: .8 * (1 - clamp01((u - .8) / .2)), visible: age < LIFE };
}

// The plane is 1 x 1, so one unit of `p` is half a world unit. The band sits at radius .275 and is .05 wide, like the old ring geometry.
// The star-cream band reads on the dark moss by itself; a thin deep-indigo rim outside it carries the ring across the
// pale star-sand paths and slate, where cream alone would wash out.
const FRAGMENT = `
uniform vec3 uColor, uRim; uniform float uExpand, uWidth, uOpacity;
varying vec2 vUv;
void main() {
  float d = length( vUv * 2. - 1. ) - .55 * uExpand;
  float px = fwidth( d ), w = .05 * uWidth, rimW = w + .04 * uWidth;
  float band = 1. - smoothstep( w - px, w + px, abs( d ) );
  float rim = ( 1. - smoothstep( rimW - px, rimW + px, d ) ) * step( 0., d ) * .6;
  gl_FragColor = vec4( mix( uRim, uColor, band ), max( band, rim ) * uOpacity );
  #include <colorspace_fragment>
}`;

export type TapRing = THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;

export function createTapRing(): TapRing {
  const ring = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color("#FFF6D6") }, uRim: { value: new THREE.Color("#2E274D") }, uExpand: { value: 1 }, uWidth: { value: 1 }, uOpacity: { value: 0 } },
    vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1. ); }",
    fragmentShader: FRAGMENT, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  }));
  ring.rotation.x = -Math.PI / 2; ring.visible = false; return ring;
}

export function updateTapRing(ring: TapRing, age: number): void {
  const frame = tapRingAt(age, !!reduced?.matches);
  ring.visible = frame.visible; if (!frame.visible) return;
  const uniforms = ring.material.uniforms;
  uniforms.uExpand!.value = frame.expand; uniforms.uWidth!.value = frame.width; uniforms.uOpacity!.value = frame.opacity;
}
