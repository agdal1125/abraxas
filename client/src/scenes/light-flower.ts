import * as THREE from "three";

// The plaza light flower (2026-12-12): a decoration that glows on its own. No post-processing and no real light:
// the bud's own warm colours are added as emission, a small glow sits inside the bud so light leaks between the
// petals, a soft halo card stands behind it, a warm pool is painted on the ground, and a few cream motes drift up.
// It never reacts to dialogue, choices, or results.

/** One slow breath; long enough that the glow reads as alive, not as a signal. */
export const BREATH_SECONDS = 4.8;
export const MOTES = 10;
/** The bud's heart from the flower's origin, in metres. The bud leans away from the camera (build_light_flower). */
const HEART = new THREE.Vector3(-.07, .31, -.055);
/** Exposure for the warm parts that skip tone mapping: a sunlit amber face lands near its palette colour. */
const DIRECT_EXPOSURE = .6;

/** 0..1 breath at time t, starting dim. */
export function breath(t: number): number { return .5 - .5 * Math.cos(t * Math.PI * 2 / BREATH_SECONDS); }

/** Motes drawn at a quality step's flora share: slow phones keep fewer. */
// Seconds for the flower to settle when a choice opens, and to pick its breath back up afterwards.
export const CALM_SECONDS = 1.2;
/** Moves `calm` (0 breathing, 1 held still) toward the quiet state at a fixed rate, the same whatever was chosen. */
export function easeCalm(calm: number, quiet: boolean, dt: number): number { return Math.min(1, Math.max(0, calm + (quiet ? dt : -dt) / CALM_SECONDS)); }
/** The breath level shown: the live breath while free, the middle of the breath while held still. */
export function settled(level: number, calm: number): number { return level + (.5 - level) * calm; }
export function moteCount(flora: number): number { return flora >= 1 ? MOTES : flora >= .8 ? 7 : 5; }

const CARD_VERTEX = `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1. ); }`;
const HALO_FRAGMENT = `
uniform vec3 uColor; uniform float uAlpha, uFloor;
varying vec2 vUv;
void main() {
  vec2 p = ( vUv - .5 ) * 2.;
  // A little taller than wide, centred on the bud: a bright core and a long soft tail, so the glow fills the air
  // around the flower without a visible edge.
  float r = length( p * vec2( 1., .84 ) );
  float k = max( 0., 1. - r );
  // The soil cuts the card off at uFloor. Fading out above that line keeps a straight edge from showing.
  float a = ( .55 * k * k + .45 * pow( k, 5. ) ) * uAlpha * smoothstep( uFloor, uFloor + .42, p.y );
  if ( a < .004 ) discard;
  gl_FragColor = vec4( uColor, a );
  #include <colorspace_fragment>
}`;
const POOL_FRAGMENT = `
uniform vec3 uColor; uniform float uAlpha;
varying vec2 vUv;
void main() {
  // Falls to zero with zero slope at the rim, so no circle edge shows; deep near the flower, a wide faint wash beyond.
  float r2 = dot( vUv - .5, vUv - .5 ) * 4.;
  float k = max( 0., 1. - r2 );
  float a = k * k * ( .3 + .7 * exp( -r2 * 7. ) ) * uAlpha;
  if ( a < .003 ) discard;
  gl_FragColor = vec4( uColor, a );
  #include <colorspace_fragment>
}`;
const MOTE_VERTEX = `
attribute float aSeed;
uniform float uTime, uPixel;
varying float vFade;
void main() {
  // Each mote leaves the open top of the bud on its own slow cycle, sways a little and fades out high above.
  // They rise in a loose column above the flower and spread a little as they go, so they read as one slow stream.
  float cycle = 6.5 + aSeed * 3.;
  float u = fract( uTime / cycle + aSeed * 7.13 );
  float angle = aSeed * 43.7;
  float radius = .02 + .07 * fract( aSeed * 3.1 ) + .12 * u;
  vec3 p = position + vec3( cos( angle ) * radius + sin( uTime * .7 + angle ) * .06 * u, .1 + u * 1.05, sin( angle ) * radius + cos( uTime * .55 + angle ) * .06 * u );
  vFade = smoothstep( 0., .15, u ) * ( 1. - smoothstep( .55, 1., u ) );
  gl_Position = projectionMatrix * modelViewMatrix * vec4( p, 1. );
  gl_PointSize = ( 7.5 - 3. * u ) * ( .8 + .4 * fract( aSeed * 5.3 ) ) * uPixel;
}`;
const MOTE_FRAGMENT = `
uniform vec3 uCore, uEdge;
uniform float uShow;
varying float vFade;
void main() {
  // A four-point star with a pale core, not a round blur: concave sides from the product of the two axes.
  vec2 q = abs( gl_PointCoord - .5 ) * 2.;
  float d = q.x + q.y + 1.6 * q.x * q.y;
  if ( d > 1. || vFade * uShow < .01 ) discard;
  float core = 1. - smoothstep( .1, .75, d );
  gl_FragColor = vec4( mix( uEdge, uCore, core ), vFade * uShow * ( .5 + .5 * core ) );
  #include <colorspace_fragment>
}`;

function glowCard(fragmentShader: string, color: string, width: number, height: number, blending: THREE.Blending, floor = -2): THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> {
  const material = new THREE.ShaderMaterial({
    vertexShader: CARD_VERTEX, fragmentShader, transparent: true, depthWrite: false, blending,
    uniforms: { uColor: { value: new THREE.Color(color) }, uAlpha: { value: 0 }, uFloor: { value: floor } },
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
}

export class LightFlower {
  private readonly glow = { value: 0 };
  private readonly halo = glowCard(HALO_FRAGMENT, "#FFC860", 1.7, 1.7, THREE.AdditiveBlending, -.2);
  // A small glow inside the bud. Depth-tested, so the front petals hide it and it shows through the gaps and the mouth.
  private readonly core = glowCard(HALO_FRAGMENT, "#FFD98A", .5, .5, THREE.AdditiveBlending);
  // The ground is pale and cool, so adding light alone only whitens it; the pool tints it warm instead. It floats a
  // little above the soil so the lower grass blades around the flower take the warmth too.
  private readonly pool = glowCard(POOL_FRAGMENT, "#FFB24A", 3.3, 3.3, THREE.NormalBlending);
  private readonly motes: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly heart = new THREE.Vector3();
  private readonly back = new THREE.Vector3();
  private time = 0;
  private calm = 0;
  private readonly reduced = typeof window !== "undefined" && window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : undefined;

  constructor(scene: THREE.Object3D, private readonly flower: THREE.Object3D) {
    // Warm vertex colours (petals, their pale linings, stem, lit stone caps) become emission, graded by the green
    // channel so the cream linings and tips glow most. "Warm" means red leads both blue and green by a margin, which
    // keeps the warm spring-green leaves and the night stones out. The scene's AgX tone mapping turns saturated amber into khaki, so warm fragments
    // skip it and take a fixed exposure instead: the bud keeps its amber-to-cream bands and reads as giving light.
    // Cool colours (teal leaves, night stone, moss) stay tone-mapped with the rest of the meadow and do not glow.
    // A thing that gives light casts no shadow. The patch only reads vColor, so it works with or without flatShading.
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
              totalEmissiveRadiance += vColor.rgb * uGlow * step( vColor.b * 1.2, vColor.r ) * step( vColor.g * .8, vColor.r ) * ( .35 + .95 * smoothstep( .45, .92, vColor.g ) );
            #endif`)
          .replace("#include <tonemapping_fragment>", `
            #if defined( TONE_MAPPING )
              vec3 lfRaw = gl_FragColor.rgb;
              gl_FragColor.rgb = toneMapping( gl_FragColor.rgb );
              #if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
                gl_FragColor.rgb = mix( gl_FragColor.rgb, clamp( lfRaw * ${DIRECT_EXPOSURE.toFixed(2)}, 0., 1. ), step( vColor.b * 1.2, vColor.r ) * step( vColor.g * .8, vColor.r ) );
              #endif
            #endif`);
      };
      child.material = material;
    });
    const at = flower.position;
    this.heart.copy(at).add(HEART);
    this.halo.position.copy(this.heart); this.core.position.copy(this.heart);
    this.pool.rotation.x = -Math.PI / 2; this.pool.position.set(at.x, at.y + .035, at.z);
    const seeds = new Float32Array(MOTES).map((_, i) => (i * .618034) % 1);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(MOTES * 3), 3));
    geometry.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));
    // The shader moves the motes, so the bounds cover their whole climb.
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .95, 0), 1);
    // Cream, not gold: gold is kept for buttons and progress marks in the design system.
    this.motes = new THREE.Points(geometry, new THREE.ShaderMaterial({
      vertexShader: MOTE_VERTEX, fragmentShader: MOTE_FRAGMENT, transparent: true, depthWrite: false, blending: THREE.NormalBlending,
      uniforms: { uTime: { value: 0 }, uPixel: { value: 1 }, uShow: { value: 1 }, uCore: { value: new THREE.Color("#FFFCF4") }, uEdge: { value: new THREE.Color("#F3E6C8") } },
    }));
    this.motes.position.set(this.heart.x, at.y + HEART.y, this.heart.z);
    for (const part of [this.halo, this.core, this.pool, this.motes]) { part.renderOrder = 2; scene.add(part); }
    this.update(0, undefined);
  }

  /** `flora` is the quality step's share of fine ground cover; the mote count follows it. */
  resize(pixelRatio: number, flora: number): void {
    this.motes.material.uniforms.uPixel!.value = pixelRatio;
    this.motes.geometry.setDrawRange(0, moteCount(flora));
  }

  /**
   * `quiet` is the measurement quiet (a choice is open, or was answered a moment ago). The flower then holds the middle
   * of its breath and its motes fade out, so a brightening never lands on a choice like a verdict. It never learns
   * which choice was made.
   */
  update(dt: number, camera: THREE.Camera | undefined, quiet = false): void {
    const still = !!this.reduced?.matches;
    if (!still) this.time += dt;
    this.calm = easeCalm(this.calm, quiet, dt);
    // Under reduced motion the glow holds at the middle of its breath and the motes are hidden.
    const b = still ? .5 : settled(breath(this.time), this.calm);
    this.glow.value = .55 + .3 * b;
    this.halo.material.uniforms.uAlpha!.value = .5 + .3 * b;
    this.core.material.uniforms.uAlpha!.value = .35 + .25 * b;
    this.pool.material.uniforms.uAlpha!.value = .58 + .16 * b;
    this.halo.visible = this.core.visible = this.pool.visible = this.flower.visible;
    this.motes.visible = this.flower.visible && !still && this.calm < 1;
    this.motes.material.uniforms.uShow!.value = 1 - this.calm;
    this.motes.material.uniforms.uTime!.value = this.time;
    // The camera only slides, so the halo card simply copies its turn to face it. It stands a little behind the bud,
    // so the bud hides its middle and the glow shows only around the petals, as if spilling from inside.
    if (camera) {
      this.halo.quaternion.copy(camera.quaternion); this.core.quaternion.copy(camera.quaternion);
      this.halo.position.copy(this.heart).addScaledVector(this.back.set(0, 0, -1).applyQuaternion(camera.quaternion), .3);
    }
  }
}
