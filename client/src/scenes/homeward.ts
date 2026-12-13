import * as THREE from "three";
import { assetUrl } from "../asset-url";
import type { Sky } from "../core/constellation";
import { CARD_NARROW, FOOT_SPACING, loadSpriteTexture, SpriteFigure } from "./sprite-figure";
import { afterglow, wake, prints, heavens } from "./homeward-light";

const { smoothstep } = THREE.MathUtils;
const pitch = THREE.MathUtils.degToRad(19);
const height = .79;
const yaw = Math.PI / 4;
const mainStep = FOOT_SPACING * height;
const pawStep = mainStep / 1.2;
export const HOME_BEATS = [0, 1.84, 2.85, 4.02, 5.58, 6.93] as const;

/** All marks, contact shadows and footsteps use this same shore curve. */
export function waterline(x: number): number { return .804 + .126 * Math.sin(x * 1.64 - .75); }

/** The dog turns back first. They take one last look at the island, then leave together. */
export function homewardPose(t: number, reunion = -1) {
  const first = smoothstep(t, .32, 2.52);
  const go = smoothstep(t, 4.08, 6.54);
  const look = smoothstep(t, 2.72, 3.59) - smoothstep(t, 3.98, 4.64);
  const wait = smoothstep(t, 1.08, 1.69) - smoothstep(t, 3.69, 4.14);
  const settle = smoothstep(t, 5.99, 6.87);
  const child = 3 * mainStep * first + 6 * mainStep * go;
  // A second, voluntary greeting after the walk. Keep the same paw spacing
  // and waterline while Demi closes the gap and sits beside the child.
  const step = smoothstep(reunion, .12, .91);
  const spring = 4 * step * (1 - step);
  const huddle = smoothstep(reunion, .48, .99) - .58 * smoothstep(reunion, 1.2, 1.86);
  const dog = .43 + 5 * pawStep * smoothstep(t, 0, 1.39) + 7 * pawStep * smoothstep(t, 3.92, 6.28) - 1.63 * pawStep * step;
  return {
    child, dog,
    childYaw: 1.45 + 2.56 * look - settle * .69,
    dogYaw: 1.47 - wait * 2.83 - settle * 2.37 - .62 * spring,
    sitting: t > 6.69 && (reunion < 0 || reunion > .91),
    huddle, spring,
    centre: (child + dog) * .5 - .09 + look * .065,
  };
}

let horizon: Promise<THREE.Texture | null> | undefined;
/** Fetch the last painting while the shell opens. The same two atlases are already in use. */
export function prepareShore(): Promise<THREE.Texture | null> {
  return horizon ??= new THREE.TextureLoader().loadAsync(assetUrl("assets/abraxas/return.webp")).catch(() => null);
}

function traveller(key: "player" | "demi", scene: THREE.Scene, clock: THREE.IUniform<number>) {
  const figure = new SpriteFigure(key);
  const group = new THREE.Group(), owner = new THREE.Group(), align = new THREE.Group();
  group.name = `return-${key}`;
  align.rotation.y = -yaw;
  group.scale.set(height * Math.cos(pitch) / CARD_NARROW, height, height);
  group.add(align); align.add(owner); owner.add(figure.object); scene.add(group);
  // Reflect the same articulated surface, with the same atlas frame, under the water.
  const ghost = new THREE.Mesh(figure.mesh.geometry, new THREE.ShaderMaterial({
    uniforms: { paint: { value: null }, clockTime: clock },
    vertexShader: `varying vec2 atlas; varying float depth;
      void main(){ atlas=uv; depth=position.y; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform sampler2D paint; uniform float clockTime;
      varying vec2 atlas; varying float depth;
      void main(){
        vec4 ink=texture2D(paint,atlas);
        float water=.72+.21*sin(gl_FragCoord.y*1.72+clockTime*2.8+sin(gl_FragCoord.x*.029)*1.7);
        gl_FragColor=vec4(mix(vec3(.19,.17,.42),pow(ink.rgb,vec3(.4545)),.78), ink.a * water * .47 * (1.-smoothstep(.0,.49,depth)));
      }`,
    depthWrite: false, transparent: true, toneMapped: false, side: THREE.DoubleSide,
  }));
  ghost.visible = false;
  ghost.renderOrder = 1;
  ghost.matrixAutoUpdate = false;
  ghost.name = `reflection-${key}`;
  scene.add(ghost);
  const flip = new THREE.Matrix4().makeScale(1, -1, 1);
  if (typeof document !== "undefined") void loadSpriteTexture(key).then(texture => {
    if (!group.parent) return;
    figure.texture = texture;
    ghost.material.uniforms.paint!.value = texture;
    ghost.visible = true;
  }).catch(() => { /* Asset failures are reported by the main scene. */ });
  let previous: number | undefined;
  return (x: number, angle: number, seated: boolean, dt: number, still: boolean, tilt: number, hop = 0) => {
    const travel = previous === undefined ? 0 : Math.abs(x - previous);
    previous = x;
    group.position.set(x, 0, waterline(x));
    owner.rotation.y = yaw + angle;
    figure.seated = seated;
    figure.tilt = tilt;
    figure.hop = hop;
    figure.play(!still && travel > .0004 ? "walk" : "idle");
    figure.move(travel / height);
    figure.update(still ? 0 : dt);
    figure.mesh.updateWorldMatrix(true, false);
    ghost.matrix.multiplyMatrices(flip, figure.mesh.matrixWorld);
    ghost.matrixWorldNeedsUpdate = true;
  };
}

/** Convert stride distances to the exact contact times on the eased walk. */
export function shoreMarks(): number[] {
  const marks: number[] = [];
  for (const who of ["child", "dog"] as const) {
    const dog = who === "dog";
    const start = homewardPose(0)[who];
    for (let i = 0; i <= (dog ? 12 : 9); i++) {
      const x = start + i * (dog ? pawStep : mainStep);
      let a = 0, b: number = HOME_BEATS[5];
      for (let n = 0; n < 18; n++) {
        const mid = (a + b) * .5;
        if (homewardPose(mid)[who] < x - .00001) a = mid;
        else b = mid;
      }
      marks.push(x, waterline(x) + (i % 2 ? -.073 : .073), b, Number(dog));
    }
  }
  return marks;
}

/** One draw of the shared WebGL renderer. All model resources are owned here except the cached paintings. */
export class Homeward {
  readonly scene = new THREE.Scene();
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 30);
  private light = {
    clockTime: { value: 0 }, view: { value: new THREE.Vector2(1, 1) }, travellers: { value: new THREE.Vector2() },
    path: { value: 0 }, reunion: { value: -1 }, horizon: { value: null as THREE.Texture | null },
  };
  private goal = 0;
  private anchor = new THREE.Vector3();
  private child = traveller("player", this.scene, this.light.clockTime);
  private dog = traveller("demi", this.scene, this.light.clockTime);
  constructor(sky: Sky) {
    this.scene.add(afterglow(this.light), ...heavens(this.light, sky), wake(this.light), prints(this.light, shoreMarks()));
    if (typeof document !== "undefined") void prepareShore().then(tex => { this.light.horizon.value = tex; });
  }

  cue(beat: number): void {
    // A fast reader can keep going, but cannot make either traveller teleport.
    this.goal = Math.max(this.goal, HOME_BEATS[beat] ?? 0);
  }

  /** Only the settled puppy accepts a touch. No answer, progress or save state changes. */
  puppyPoint(): { x: number; y: number } | null {
    if (this.light.path.value < HOME_BEATS[5] || this.light.reunion.value >= 0) return null;
    const x = this.light.travellers.value.y;
    this.camera.updateMatrixWorld();
    const p = this.anchor.set(x, .17, waterline(x)).project(this.camera);
    return { x: (1 + p.x) * 50, y: (1 - p.y) * 50 };
  }

  greet(): boolean {
    if (!this.puppyPoint()) return false;
    this.light.reunion.value = 0;
    return true;
  }

  pose(dt: number, still: boolean, width: number, viewHeight: number): void {
    const uniforms = this.light;
    uniforms.view.value.set(width, viewHeight);
    const aspect = width / viewHeight;
    if (!still) uniforms.clockTime.value += dt;
    const time = uniforms.path.value;
    const speed = 1 + .56 * smoothstep(this.goal - time, 2, 4);
    // Let the final footstep's ripple dissipate even if the player stays on this screen.
    const end = this.goal === HOME_BEATS[5] ? this.goal + .85 : this.goal;
    const t = uniforms.path.value = still ? end : Math.min(end, time + dt * speed);
    if (uniforms.reunion.value >= 0) uniforms.reunion.value = still ? 3 : Math.min(3, uniforms.reunion.value + dt);
    const cast = homewardPose(t, uniforms.reunion.value);
    this.child(cast.child, cast.childYaw, false, dt, still, -.136 * cast.huddle);
    this.dog(cast.dog, cast.dogYaw, cast.sitting, dt, still, .106 * cast.huddle, .047 * cast.spring);
    uniforms.travellers.value.set(cast.child, cast.dog);

    const lift = .123 * smoothstep(t, 5.05, 6.92);
    const focus = -lift;
    this.camera.position.set(cast.centre, focus + 6 * Math.sin(pitch), 6 * Math.cos(pitch));
    this.camera.lookAt(cast.centre, focus, 0);
    this.camera.left = -aspect; this.camera.right = aspect;
    this.camera.updateProjectionMatrix();
  }

  render(renderer: THREE.WebGLRenderer, dt: number, still: boolean, aspect: number): void {
    const size = renderer.getDrawingBufferSize(this.light.view.value);
    this.pose(dt, still, aspect * size.y, size.y);
    renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    const geometries = new Set<THREE.BufferGeometry>();
    this.scene.traverse(node => {
      if (node instanceof THREE.Mesh || node instanceof THREE.Points || node instanceof THREE.LineSegments) {
        geometries.add(node.geometry);
        if (Array.isArray(node.material)) node.material.forEach(m => m.dispose()); else node.material.dispose();
      }
    });
    geometries.forEach(g => g.dispose());
    this.scene.clear();
  }
}
