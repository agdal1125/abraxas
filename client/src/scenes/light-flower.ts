import * as THREE from "three";

// The plaza light flower (2026-12-12): a decoration that glows on its own. No post-processing and no real light:
// the bud's own colours are added as emission, a soft halo card stands behind it, a warm pool is painted on the
// ground, and a few motes drift up. It never reacts to dialogue, choices, or results.

/** One slow breath; long enough that the glow reads as alive, not as a signal. */
export const BREATH_SECONDS = 4.8;
export const MOTES = 8;

/** 0..1 breath at time t, starting dim. */
export function breath(t: number): number { return .5 - .5 * Math.cos(t * Math.PI * 2 / BREATH_SECONDS); }

/** Motes drawn at a quality step's flora share: slow phones keep fewer. */
export function moteCount(flora: number): number { return flora >= 1 ? MOTES : flora >= .8 ? 6 : 4; }

const HALO_VERTEX = `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1. ); }`;
const HALO_FRAGMENT = `
uniform vec3 uColor; uniform float uAlpha;
varying vec2 vUv;
void main() {
  vec2 p = ( vUv - .5 ) * 2.;
  // Taller than wide, like the light column above the bud in the reference.
  float r = length( p * vec2( 1., .72 ) );
  float a = pow( max( 0., 1. - r ), 2.2 ) * uAlpha;
  if ( a < .004 ) discard;
  gl_FragColor = vec4( uColor, a );
  #include <colorspace_fragment>
}`;
const POOL_FRAGMENT = `
uniform vec3 uColor; uniform float uAlpha;
varying vec2 vUv;
void main() {
  float r = length( ( vUv - .5 ) * 2. );
  float a = pow( max( 0., 1. - r ), 1.6 ) * uAlpha;
  if ( a < .004 ) discard;
  gl_FragColor = vec4( uColor, a );
  #include <colorspace_fragment>
}`;
const MOTE_VERTEX = `
attribute float aSeed;
uniform float uTime, uPixel;
varying float vFade;
void main() {
  // Each mote rises on its own cycle from just above the bud and fades out near the top.
  float cycle = 5.5 + aSeed * 3.;
  float u = fract( uTime / cycle + aSeed * 7.13 );
  float angle = aSeed * 43.7;
  float radius = .05 + .14 * fract( aSeed * 3.1 );
  vec3 p = position + vec3( cos( angle ) * radius + sin( uTime * .7 + angle ) * .05 * u, .38 + u * 1.05, sin( angle ) * radius + cos( uTime * .6 + angle ) * .05 * u );
  vFade = smoothstep( 0., .15, u ) * ( 1. - smoothstep( .55, 1., u ) );
  gl_Position = projectionMatrix * modelViewMatrix * vec4( p, 1. );
  gl_PointSize = ( 6. - 2.5 * u ) * uPixel;
}`;
const MOTE_FRAGMENT = `
uniform vec3 uCore, uEdge;
varying float vFade;
void main() {
  // An angular diamond with a bright core, not a round blur.
  vec2 q = abs( gl_PointCoord - .5 );
  float d = q.x + q.y;
  if ( d > .5 || vFade < .01 ) discard;
  float core = 1. - smoothstep( .08, .42, d );
  gl_FragColor = vec4( mix( uEdge, uCore, core ), vFade * ( .55 + .45 * core ) );
  #include <colorspace_fragment>
}`;

function glowCard(fragmentShader: string, color: string, size: number, blending: THREE.Blending): THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> {
  const material = new THREE.ShaderMaterial({
    vertexShader: HALO_VERTEX, fragmentShader, transparent: true, depthWrite: false, blending,
    uniforms: { uColor: { value: new THREE.Color(color) }, uAlpha: { value: 0 } },
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(size, size), material);
}

export class LightFlower {
  private readonly glow = { value: 0 };
  private readonly halo = glowCard(HALO_FRAGMENT, "#FFD27A", 1.3, THREE.AdditiveBlending);
  // The ground is pale and cool, so adding light alone only whitens it; the pool tints it warm instead.
  private readonly pool = glowCard(POOL_FRAGMENT, "#FFB347", 2.2, THREE.NormalBlending);
  private readonly motes: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private time = 0;
  private readonly reduced = typeof window !== "undefined" && window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : undefined;

  constructor(scene: THREE.Object3D, flower: THREE.Object3D) {
    // The bud's own vertex colours become its emission, weighted toward the strongest channel so the amber petals
    // glow fully, the stem a little, and the teal leaves not at all. A thing that gives light casts no shadow.
    flower.traverse(child => {
      if (!(child instanceof THREE.Mesh)) return;
      child.castShadow = false;
      const material = (child.material as THREE.MeshStandardMaterial).clone();
      material.customProgramCacheKey = () => "light-flower";
      material.onBeforeCompile = shader => {
        shader.uniforms.uGlow = this.glow;
        shader.fragmentShader = shader.fragmentShader
          .replace("#include <common>", "#include <common>\nuniform float uGlow;")
          .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
            #if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
              totalEmissiveRadiance += vColor.rgb * uGlow * smoothstep( .55, .95, max( vColor.r, max( vColor.g, vColor.b ) ) );
            #endif`);
      };
      child.material = material;
    });
    const at = flower.position;
    this.halo.position.set(at.x, at.y + .55, at.z);
    this.pool.rotation.x = -Math.PI / 2; this.pool.position.set(at.x, at.y + .015, at.z);
    const seeds = new Float32Array(MOTES).map((_, i) => (i * .618034) % 1);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(MOTES * 3), 3));
    geometry.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));
    // The shader moves the motes, so the bounds cover their whole climb.
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .9, 0), 1);
    this.motes = new THREE.Points(geometry, new THREE.ShaderMaterial({
      vertexShader: MOTE_VERTEX, fragmentShader: MOTE_FRAGMENT, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uPixel: { value: 1 }, uCore: { value: new THREE.Color("#FFF6D6") }, uEdge: { value: new THREE.Color("#FFB020") } },
    }));
    this.motes.position.copy(at);
    for (const part of [this.halo, this.pool, this.motes]) { part.renderOrder = 2; scene.add(part); }
    this.update(0, undefined);
  }

  /** `flora` is the quality step's share of fine ground cover; the mote count follows it. */
  resize(pixelRatio: number, flora: number): void {
    this.motes.material.uniforms.uPixel!.value = pixelRatio;
    this.motes.geometry.setDrawRange(0, moteCount(flora));
  }

  update(dt: number, camera: THREE.Camera | undefined): void {
    const still = !!this.reduced?.matches;
    if (!still) this.time += dt;
    // Under reduced motion the glow holds at the middle of its breath and the motes are hidden.
    const b = still ? .5 : breath(this.time);
    this.glow.value = .4 + .25 * b;
    this.halo.material.uniforms.uAlpha!.value = .65 + .25 * b;
    this.pool.material.uniforms.uAlpha!.value = .5 + .12 * b;
    this.motes.visible = !still;
    this.motes.material.uniforms.uTime!.value = this.time;
    // The camera only slides, so the halo card simply copies its turn to face it.
    if (camera) this.halo.quaternion.copy(camera.quaternion);
  }
}
