import * as THREE from "three";
import { getActorModel } from "./actor-models";
import { SELEN_LENS } from "./turn-figures";

// One strip follows the actual monocle and ends at the top face of the delivered stone.
// Expand in view space but preserve both depths so the player can stand in front.
export class ReadingLight {
  private readonly source = new THREE.Vector3();
  private readonly page = new THREE.Vector3();
  private readonly progress = { value: 0 };
  readonly mesh = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.ShaderMaterial({
    uniforms: { source: { value: this.source }, page: { value: this.page }, reveal: this.progress },
    transparent: true, depthWrite: false, toneMapped: false,
    vertexShader: `
      uniform vec3 source, page;
      varying vec2 point;
      varying float span;
      void main() {
        vec3 a = (viewMatrix * vec4(source, 1.)).xyz;
        vec3 b = (viewMatrix * vec4(page, 1.)).xyz;
        span = max(.01, length(b.xy - a.xy));
        vec2 along = (b.xy - a.xy) / span;
        point = vec2(mix(-.19, span + .19, uv.x), .38 * (uv.y - .5));
        vec3 p = mix(a, b, clamp(point.x / span, 0., 1.));
        p.xy = a.xy + along * point.x + vec2(-along.y, along.x) * point.y;
        gl_Position = projectionMatrix * vec4(p, 1.);
      }`,
    fragmentShader: `
      uniform float reveal;
      varying vec2 point;
      varying float span;
      float glint(vec2 p, float size) {
        vec2 d = abs(p) / size;
        float rays = max(d.x, d.y) + 5.5 * min(d.x, d.y);
        return 1. - smoothstep(.02, 1., rays);
      }
      void main() {
        float d = abs(point.y);
        float width = mix(.01, .101, clamp(point.x / span, 0., 1.));
        float end = span * (1. - pow(1. - reveal, 3.));
        float mask = smoothstep(-.007, .055, point.x) * (1. - smoothstep(end - .08, end, point.x));
        float core = (1. - smoothstep(.002, .017, d)) * mask;
        float edge = (1. - smoothstep(.0, .012, abs(d - width))) * mask;
        float mist = (1. - smoothstep(0., width * 1.7, d)) * mask;
        vec2 hit = point - vec2(end, 0.);
        vec2 crossPoint = mat2(.89, -.456, .456, .89) * hit;
        float star = glint(crossPoint, .163) + .68 * glint(point, .079);
        float glow = exp(-122. * dot(hit, hit));
        float a = smoothstep(0., .18, reveal) * (.43 * core + .25 * mist + .21 * edge + .73 * glow + 1.35 * star);
        vec3 light = mix(vec3(.46, .54, 1.), vec3(1., .92, .52), clamp(star + .85 * glow + .68 * core, 0., 1.));
        gl_FragColor = vec4(light, min(1., a));
        #include <colorspace_fragment>
      }`,
  }));

  constructor() {
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  update(lens: THREE.Object3D, book: THREE.Vector3, dt: number, still: boolean): void {
    const socket = getActorModel("char-c")?.socket;
    lens.localToWorld(socket ? this.source.copy(socket) : this.source.fromArray(SELEN_LENS));
    this.page.copy(book);
    this.page.y += .55; // The delivered stone ends at .51. Lift the reflection clear of its face.
    this.mesh.visible = true;
    this.progress.value = still ? 1 : Math.min(1, this.progress.value + dt * 4);
  }

  hide(): void {
    this.mesh.visible = false;
    this.progress.value = 0;
  }
}
