import * as THREE from "three";
import { TO_CAMERA } from "./light-rig";
import { assetUrl } from "../asset-url";

/** `y` is the light itself. `ground` is the height of the soil under it. */
export type Halo = { x: number; y: number; z: number; tone: string; ground?: number; groundTone?: string };
type Spot = { asset: string; x: number; z: number };

// Star-blossom petals and nebula fireflies: two tones each, alternating along the buffer. Both kinds look the same
// everywhere and at every moment of the story; nothing here reads a choice.
const DRIFTERS = [
  { name: "petal", size: 14, opacity: .55, blending: THREE.NormalBlending, tones: ["#F6E2FF", "#FFE8A3"] },
  { name: "firefly", size: 12, opacity: .5, blending: THREE.AdditiveBlending, tones: ["#A8F0E8", "#FFDFA6"] },
] as const;
const MIST_SIZE = 80;
/** Lamp halo width in world units, so it keeps its size against the lamp at every zoom and pixel ratio. */
const GLOW_SIZE = 1;
/** Lamp height assumed when a halo does not say where its soil is. */
const LAMP_HEIGHT = .45;
const POOL_SIZE = 1.7, POOL_LIFT = .03;

// Light on the soil under each lamp. It blends toward the lamp's own tone instead of adding to the ground, so
// overlapping pools never pass that tone and pale paths do not turn white.
function lampPools(lamps: Halo[], festivalGlow: THREE.Uniform<number>): THREE.InstancedMesh {
  const pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(POOL_SIZE, POOL_SIZE).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false,
    uniforms: { festivalGlow },
    vertexShader: `
      uniform float festivalGlow;
      varying vec2 vAt;
      varying vec4 vTone;
      void main() {
        // Only warm sources spread gold. The moon, gate and teal crystals keep their own light.
        float boost = festivalGlow * step(instanceColor.b, instanceColor.r);
        vAt = uv * 2. - 1.;
        vTone = vec4(mix(instanceColor, vec3(1., .47, .12), boost), 1. + boost);
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position * (1. + .75 * boost), 1.);
      }`,
    fragmentShader: `
      varying vec2 vAt;
      varying vec4 vTone;
      void main() {
        float r2 = dot(vAt, vAt);
        float k = max(0., 1. - r2);
        float a = k * k * (.12 + .24 * exp(-r2 * 5.)) * vTone.a;
        if (a < .004) discard;
        gl_FragColor = vec4(vTone.rgb, a);
        #include <colorspace_fragment>
      }`,
  }), lamps.length);
  const matrix = new THREE.Matrix4();
  lamps.forEach(({ x, y, z, tone, ground = y - LAMP_HEIGHT, groundTone = tone }, i) => {
    pools.setMatrixAt(i, matrix.makeTranslation(x, ground + POOL_LIFT, z));
    pools.setColorAt(i, new THREE.Color(groundTone));
  });
  pools.name = "lamp-pools"; pools.frustumCulled = false;
  return pools;
}

export class DreamEffects {
  private particles: THREE.Points[];
  private tones: THREE.Color[][];
  private mist: THREE.Points;
  private glow: THREE.Points;
  private time = 0;
  private initialized = false;
  private reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  readonly whenReady: Promise<void>;

  constructor(scene: THREE.Scene, props: Spot[], lake?: { x: number; z: number }, fixtures: Halo[] = [], festivalGlow = new THREE.Uniform(0)) {
    const loading: Promise<unknown>[] = [];
    const make = (name: string, count: number, size: number, opacity: number, blending: THREE.Blending = THREE.NormalBlending, tinted = false) => {
      const texture = new THREE.Texture();
      loading.push(new THREE.TextureLoader().loadAsync(assetUrl(`assets/abraxas/fx/fx-${name}.png`)).then(loaded => { texture.image = loaded.image; texture.needsUpdate = true; }));
      texture.colorSpace = THREE.SRGBColorSpace;
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
      const material = new THREE.PointsMaterial({ map: texture, size, sizeAttenuation: false, transparent: true, opacity, depthWrite: false, blending, vertexColors: tinted });
      if (tinted) {
        geometry.setAttribute("color", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
        // The sprites are painted pink and amber. Only their shape is used, so the tone comes from the vertex colour alone.
        material.customProgramCacheKey = () => "dream-drifter";
        material.onBeforeCompile = shader => {
          shader.fragmentShader = shader.fragmentShader.replace("#include <map_particle_fragment>", "diffuseColor.a *= texture2D( map, ( uvTransform * vec3( gl_PointCoord.x, 1.0 - gl_PointCoord.y, 1 ) ).xy ).a;");
        };
      }
      const points = new THREE.Points(geometry, material);
      points.frustumCulled = false; scene.add(points); return points;
    };
    this.particles = DRIFTERS.map(kind => make(kind.name, 12, kind.size, kind.opacity, kind.blending, true));
    this.tones = DRIFTERS.map(kind => kind.tones.map(tone => new THREE.Color(tone)));
    this.particles.forEach((points, kind) => {
      const colors = points.geometry.getAttribute("color") as THREE.BufferAttribute;
      for (let i = 0; i < colors.count; i++) { const tone = this.tones[kind]![i % 2]!; colors.setXYZ(i, tone.r, tone.g, tone.b); }
    });
    this.mist = make("mist", lake ? 2 : 0, MIST_SIZE, .08);
    if (lake) {
      const mistPositions = this.mist.geometry.getAttribute("position") as THREE.BufferAttribute;
      mistPositions.setXYZ(0, lake.x - 1, .15, lake.z); mistPositions.setXYZ(1, lake.x + 1, .15, lake.z + 1); mistPositions.needsUpdate = true;
    }
    // Amber over teal moss needs less green than the light on the well's stone.
    const spots: Halo[] = props.filter(p => p.asset === "streetlight" || p.asset === "well").map(({ x, z, asset }) => ({
      x, y: asset === "streetlight" ? .825 : .59, z, tone: "#ffd476", ground: 0,
      groundTone: asset === "streetlight" ? "#ffae48" : undefined,
    }));
    spots.push(...fixtures);
    const pools = lampPools(spots, festivalGlow);
    if (lake) spots.push({ ...lake, y: .5, tone: "#94aedc" });
    this.glow = make("glow", spots.length, GLOW_SIZE, .43, THREE.AdditiveBlending, true);
    const glowMaterial = this.glow.material as THREE.PointsMaterial, tint = glowMaterial.onBeforeCompile;
    glowMaterial.customProgramCacheKey = () => "lamp-halo";
    glowMaterial.onBeforeCompile = (shader, renderer) => {
      tint.call(glowMaterial, shader, renderer);
      // `size` arrives multiplied by the pixel ratio and `scale` is half the canvas height.
      shader.uniforms.festivalGlow = festivalGlow;
      shader.vertexShader = "uniform float festivalGlow;\n" + shader.vertexShader.replace("gl_PointSize = size;", `
        float boost = festivalGlow * step(color.b, color.r);
        gl_PointSize = size * scale * projectionMatrix[1][1] * (1. + .65 * boost);
        vColor *= mix(vec4(1.), vec4(1.7, .83, .34, 1.37), boost);`);
    };
    scene.add(pools);
    const positions = this.glow.geometry.getAttribute("position");
    const colors = this.glow.geometry.getAttribute("color");
    // Advance the glow along the sightline, keeping its centre on the lamp and its depth behind passers-by.
    spots.forEach(({ x, y, z, tone }, i) => {
      const color = new THREE.Color(tone);
      colors.setXYZ(i, color.r, color.g, color.b);
      positions.setXYZ(i, x + TO_CAMERA.x * .17, y + TO_CAMERA.y * .17, z + TO_CAMERA.z * .17);
    });
    this.whenReady = Promise.all(loading).then(() => {});
  }

  resize(mobile: boolean, pixelRatio: number): void {
    [...this.particles, this.mist].forEach((points, i) => { (points.material as THREE.PointsMaterial).size = [DRIFTERS[0].size, DRIFTERS[1].size, MIST_SIZE][i]! * pixelRatio; });
  }

  update(dt: number, player: THREE.Vector3, camera: THREE.OrthographicCamera): void {
    // Halos and ground pools hold still on their own. Only the drifters move, so reduced motion hides them.
    for (const points of this.particles) points.visible = !this.reduced.matches;
    if (this.reduced.matches) return;
    this.time += dt;
    const radius = Math.max(camera.right - camera.left, (camera.top - camera.bottom) * 2) + 4;
    this.particles.forEach((points, kind) => {
      const positions = points.geometry.getAttribute("position") as THREE.BufferAttribute;
      const colors = points.geometry.getAttribute("color") as THREE.BufferAttribute;
      for (let i = 0; i < positions.count; i++) {
        const phase = i * 2.399 + kind;
        // Each drifter meanders around the steady wind drift at its own pace, so the group never moves in step.
        const sway = Math.sin(this.time * .31 + phase * 1.7);
        let x = this.initialized ? positions.getX(i) + dt * (.025 + .014 * sway) : player.x + (((i * .618 + kind * .29) % 1) - .5) * radius * 2;
        let z = this.initialized ? positions.getZ(i) + dt * (.015 + .014 * Math.cos(this.time * .23 + phase)) : player.z + (((i * .414 + kind * .17) % 1) - .5) * radius * 2;
        if (x < player.x - radius) x += radius * 2; else if (x > player.x + radius) x -= radius * 2;
        if (z < player.z - radius) z += radius * 2; else if (z > player.z + radius) z -= radius * 2;
        positions.setXYZ(i, x, .35 + (i % 7) * .25 + .08 * Math.sin(this.time * .5 + phase) + .03 * Math.sin(this.time * .83 + phase * 2.1), z);
        if (kind) {
          // Fireflies are additive, so scaling the colour is their brightness: each one breathes on its own phase.
          const tone = this.tones[kind]![i % 2]!, breath = .62 + .38 * Math.sin(this.time * .8 + phase * 1.3);
          colors.setXYZ(i, tone.r * breath, tone.g * breath, tone.b * breath);
        }
      }
      positions.needsUpdate = true;
      if (kind) colors.needsUpdate = true;
    });
    this.initialized = true;
  }
}
