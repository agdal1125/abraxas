import * as THREE from "three";
import { applyFigureLook, type FigureLook } from "./figure-light";

type Focus = { x: number; z: number };

// Points from the scene toward the sun. The camera looks along (-1, -, -1), so this puts the sun to screen-left:
// shadows fall sideways across the ground and the two visible wall faces get different brightness.
export const SUN_DIRECTION = new THREE.Vector3(-3.2, 5.6, 5.3).normalize();
/** Layer for shadow-only casters: the sun's shadow camera draws it and the view camera does not. */
export const SHADOW_ONLY_LAYER = 1;
const SUN_DISTANCE = 14;
// The village camera looks down at 35 degrees, so on the ground screen right runs along (1, 0, -1) and screen up
// along (-1, 0, -1).
const VIEW_TILT = THREE.MathUtils.degToRad(35);
const VIEW_RIGHT = new THREE.Vector3(1, 0, -1).normalize();
const VIEW_UP = new THREE.Vector3(-1, 0, -1).normalize();
export const TO_CAMERA = new THREE.Vector3(1, Math.SQRT2 * Math.tan(VIEW_TILT), 1).normalize();
// Shadows have to land on everything up to about character height. A point that high is drawn over ground lying
// farther along the view, so the box covers the slab of the view between the ground and that height. SLAB is the
// distance along the view from the ground to the middle of the slab; SLAB_CENTRE is that middle slid back onto the
// ground along the sunlight, which leaves it at the same place in the shadow map.
const RECEIVER_HEIGHT = .7;
const SLAB = RECEIVER_HEIGHT / 2 / Math.sin(VIEW_TILT);
const SLAB_CENTRE = TO_CAMERA.clone().multiplyScalar(SLAB).addScaledVector(SUN_DIRECTION, -TO_CAMERA.y * SLAB / SUN_DIRECTION.y);
// Casters this tall over the visible ground have to stay in front of the shadow camera's near plane (.5), which also
// sits about .5 nearer than the slab's middle.
const CASTER_HEIGHT = 3;

// Layered sines instead of hashed noise: the pattern is identical on every GPU precision.
// The shade colour is written straight to the sRGB canvas, so it is a display-space multiplier.
const CLOUD_SHADE = /* glsl */`
uniform float time;
uniform vec3 shade;
varying vec2 ground, screen;
void main() {
  vec2 p = ground * .26 + time * vec2( .05, -.022 );
  float n = sin( p.x + 1.3 * sin( p.y * .7 ) ) + sin( p.y * 1.3 + 1.1 * sin( p.x * .9 + 1.7 ) ) + .5 * sin( p.x * 2.1 - p.y * 1.7 );
  // Twilight pools in the periphery. Both sides get the same falloff.
  float dusk = smoothstep(.14, 1.85, dot(screen,screen));
  float shadeMix = smoothstep(.22, 1.94, n);
  vec3 cloud = mix(vec3(1.,.98,.96),shade,shadeMix);
  gl_FragColor = vec4(cloud * mix(vec3(1.),vec3(.68,.72,.93),dusk),1.);
}`;

// Ground at the middle of the top edge is this far into the haze. The haze starts part of the way up from the view's
// middle, so the player, a speaker and the road beside them stay clear of it.
const HAZE_AT_TOP = .16;
const HAZE_START = .25;
// Fog follows a smoothstep between near and far. This is how far along it reaches HAZE_AT_TOP.
const HAZE_REACH = .5 - Math.sin(Math.asin(1 - 2 * HAZE_AT_TOP) / 3);

/** Fog distances that give the ground at the top edge the same faint haze at any view height or camera pitch. */
export function hazeRange(camera: THREE.OrthographicCamera): { near: number; far: number } | undefined {
  const down = camera.matrixWorld.elements[9]!;
  if (down <= 0) return undefined;
  const centre = camera.matrixWorld.elements[13]! / down;
  const edge = camera.top / camera.zoom * Math.sqrt(1 - down * down) / down;
  const near = centre + edge * HAZE_START;
  return { near, far: near + edge * (1 - HAZE_START) / HAZE_REACH };
}

export type LightMood = "waking" | "sanctum" | "festival" | "gate";

type MoodLook = {
  sun: string; sunIntensity: number;
  sky: string; ground: string; skyIntensity: number;
  /** Colour the far ground fades toward. Fog mixes it after tone mapping, so it reaches the screen as written. */
  haze: string;
  /** Display-space multiplier under a drifting cloud: written straight to the canvas, so it is not a hex colour. */
  shade: [number, number, number];
  /** How the chapter reaches the shared character shader. */
  figure: FigureLook;
};

// A mood belongs to a chapter of the story. It never follows a choice, an answer, or who is speaking.
// The ground colour only reaches walls and undersides. It opens up the wall that faces away from the sun while the lit
// wall still shows at least 1.5 times as bright, so the two visible faces of every building stay apart. The sky term is
// strong enough that cast shadows still read on the dark moss.
const MOODS: Record<LightMood, MoodLook> = {
  waking: { sun: "#FFE2CF", sunIntensity: 3.15, sky: "#D2CBF4", ground: "#675D96", skyIntensity: .92, haze: "#4A4078", shade: [.74, .79, .96],
    figure: { tint: "#F2DFD2", rim: "#FFC9A8", rimStrength: .35, bounce: "#FFC9A8" } },
  sanctum: { sun: "#FFE8D6", sunIntensity: 3.35, sky: "#C4BEF0", ground: "#645A93", skyIntensity: .85, haze: "#3E3670", shade: [.73, .75, .96],
    figure: { tint: "#EAE2F2", rim: "#D9CBFF", rimStrength: .35, bounce: "#C9B8F5" } },
  festival: { sun: "#FFE2AE", sunIntensity: 3.92, sky: "#BBB4F5", ground: "#6A5595", skyIntensity: .92, haze: "#473571", shade: [.83, .77, .97],
    figure: { tint: "#F0D5BC", rim: "#FFD08A", rimStrength: .4, bounce: "#FFC46B" } },
  gate: { sun: "#F3E6FF", sunIntensity: 3.25, sky: "#B9C6F2", ground: "#56508E", skyIntensity: .90, haze: "#36386E", shade: [.73, .77, .97],
    figure: { tint: "#DBD9F0", rim: "#CFE0FF", rimStrength: .4, bounce: "#B9C6F2" } },
};

export class LightRig {
  readonly sun = new THREE.DirectionalLight();
  readonly sky = new THREE.HemisphereLight();
  readonly festivalGlow = new THREE.Uniform(0);
  private cloudShade = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, shade: { value: new THREE.Color() } },
    vertexShader: "varying vec2 ground, screen; void main() { vec4 world = modelMatrix * vec4( position, 1. ); ground = world.xz; gl_Position = projectionMatrix * viewMatrix * world; screen = gl_Position.xy; }",
    fragmentShader: CLOUD_SHADE, blending: THREE.MultiplyBlending, premultipliedAlpha: true, transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
  }));
  private right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), SUN_DIRECTION).normalize();
  private up = new THREE.Vector3();
  private texel = 0;
  private halfHeight = 0;
  private aspect = 1;
  private distance = SUN_DISTANCE;
  private reduced = window.matchMedia("(prefers-reduced-motion: reduce)");

  private current: LightMood = "sanctum";

  constructor(scene: THREE.Scene) {
    this.setMood(this.current);
    this.up.crossVectors(SUN_DIRECTION, this.right);
    this.sun.castShadow = true;
    this.sun.shadow.camera.layers.enable(SHADOW_ONLY_LAYER);
    Object.assign(this.sun.shadow.camera, { near: .5, far: 30 });
    this.sun.shadow.bias = -.0002; this.sun.shadow.normalBias = .025; this.sun.shadow.radius = 2.2;
    // Drawn over the finished opaque scene without a depth test, so drifting cloud shade tints trees and
    // walls along with the ground they stand on. It runs before sprites so markers stay bright.
    this.cloudShade.rotation.x = -Math.PI / 2; this.cloudShade.scale.setScalar(80); this.cloudShade.renderOrder = -1; this.cloudShade.frustumCulled = false;
    scene.add(this.sun, this.sun.target, this.sky, this.cloudShade);
    // The scene's owner sets its fog, and title, walk and dialogue each frame the view differently. Reading the camera
    // that is about to draw keeps the haze right for all of them.
    scene.onBeforeRender = (_renderer, _scene, camera) => {
      const range = scene.fog instanceof THREE.Fog && camera instanceof THREE.OrthographicCamera && hazeRange(camera);
      if (range) { Object.assign(scene.fog!, range); scene.fog!.color.set(MOODS[this.current].haze); }
    };
  }

  get mood(): LightMood { return this.current; }

  /** Recolours the one sun, the one sky light, the haze, the cloud shade, and the character cards' tint, rim and bounce for a chapter. The sun's direction and shadows do not change. */
  setMood(mood: LightMood): void {
    const look = MOODS[mood];
    this.current = mood;
    this.festivalGlow.value = mood === "festival" ? 1 : 0;
    this.sun.color.set(look.sun); this.sun.intensity = look.sunIntensity;
    this.sky.color.set(look.sky); this.sky.groundColor.set(look.ground); this.sky.intensity = look.skyIntensity;
    (this.cloudShade.material.uniforms.shade!.value as THREE.Color).setRGB(...look.shade);
    applyFigureLook(look.figure);
  }

  /** Fits the shadow map to what the camera can see, around the view centre that `update` receives. */
  resize(halfHeight: number, aspect: number, mapSize: number): void {
    this.halfHeight = halfHeight;
    this.aspect = aspect;
    // The visible ground reaches halfHeight * aspect to each side and halfHeight / sin(35deg) up and down the screen,
    // and the slab above it reaches SLAB along the view either way from its middle. The box takes the farthest reach
    // along the shadow camera's axes, with a small margin for the texel snapping and the soft edge.
    const across = halfHeight * aspect, deep = halfHeight / Math.sin(VIEW_TILT);
    const reach = (axis: THREE.Vector3) => across * Math.abs(VIEW_RIGHT.dot(axis)) + deep * Math.abs(VIEW_UP.dot(axis)) + SLAB * Math.abs(TO_CAMERA.dot(axis));
    const extent = Math.max(3, Math.max(reach(this.right), reach(this.up)) * 1.02), depth = reach(SUN_DIRECTION), camera = this.sun.shadow.camera;
    this.distance = Math.max(SUN_DISTANCE, depth + CASTER_HEIGHT / SUN_DIRECTION.y + 2);
    camera.left = camera.bottom = -extent; camera.right = camera.top = extent; camera.far = this.distance + depth + 1; camera.updateProjectionMatrix();
    if (this.sun.shadow.mapSize.x !== mapSize) { this.sun.shadow.mapSize.set(mapSize, mapSize); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; }
    this.texel = 2 * extent / mapSize;
  }

  update(dt: number, focus: Focus, desired = this.halfHeight, current = desired): void {
    // Expand once before pulling back. Keep the same texel grid until the closer shot settles.
    if (desired > this.halfHeight || (desired < this.halfHeight && current <= desired + .01)) {
      this.resize(desired, this.aspect, this.sun.shadow.mapSize.x);
    }
    if (!this.reduced.matches) this.cloudShade.material.uniforms.time!.value += dt;
    this.cloudShade.position.set(focus.x, 0, focus.z);
    // Moving the shadow camera in whole texels keeps shadow edges from crawling while the player walks.
    const point = new THREE.Vector3(focus.x + SLAB_CENTRE.x, 0, focus.z + SLAB_CENTRE.z);
    if (this.texel) for (const axis of [this.right, this.up]) { const along = point.dot(axis); point.addScaledVector(axis, Math.round(along / this.texel) * this.texel - along); }
    this.sun.target.position.copy(point); this.sun.position.copy(point).addScaledVector(SUN_DIRECTION, this.distance);
  }
}
