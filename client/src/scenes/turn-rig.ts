import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { FIGURE_LIGHT } from "./figure-light";

type XYZ = [number, number, number];
type Paint = string | [string, number];
const origin: XYZ = [0, 0, 0];

// One indexed surface per actor. The parts share one draw and the same chapter lighting.
export class Sculpt {
  private parts: THREE.BufferGeometry[] = [];
  private count = 0;
  readonly limbs: { start: number; end: number; joint: XYZ; swing: number; tail: boolean }[] = [];

  private add(geometry: THREE.BufferGeometry, at: XYZ, paint: Paint, rotate: XYZ): void {
    geometry.rotateX(rotate[0]).rotateY(rotate[1]).rotateZ(rotate[2]).translate(...at);
    const color = new THREE.Color(typeof paint === "string" ? paint : paint[0]);
    const finish = typeof paint === "string" ? 0 : paint[1];
    const n = geometry.getAttribute("position").count;
    const tint = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      tint[4 * i] = color.r; tint[4 * i + 1] = color.g; tint[4 * i + 2] = color.b; tint[4 * i + 3] = finish;
    }
    geometry.deleteAttribute("uv");
    geometry.setAttribute("pigment", new THREE.BufferAttribute(tint, 4));
    this.count += n;
    this.parts.push(geometry);
  }

  ball(at: XYZ, radii: XYZ, paint: Paint, rotate: XYZ = origin, sides = 8): void {
    this.add(new THREE.SphereGeometry(1, sides, Math.max(3, Math.round(sides * .54))).scale(...radii), at, paint, rotate);
  }

  leaf(at: XYZ, radii: XYZ, paint: Paint, rotate: XYZ = origin, sides = 10): void {
    const geometry = new THREE.SphereGeometry(1, sides, sides - 3);
    const p = geometry.getAttribute("position");
    for (let i = 0; i < p.count; i++) {
      const curve = 1 - .65 * p.getY(i);
      p.setXYZ(i, p.getX(i) * curve, p.getY(i), p.getZ(i) * curve);
    }
    geometry.computeVertexNormals();
    this.add(geometry.scale(...radii), at, paint, rotate);
  }

  taper(at: XYZ, top: number, bottom: number, height: number, depth: number, paint: Paint, rotate: XYZ = origin, sides = 12): void {
    this.add(new THREE.CylinderGeometry(top, bottom, height, sides).scale(1, 1, depth), at, paint, rotate);
  }

  ring(at: XYZ, radius: number, wire: number, paint: Paint, rotate: XYZ = origin, arc = Math.PI * 2): void {
    this.add(new THREE.TorusGeometry(radius, wire, 5, 22, arc).rotateZ(rotate[2]), at, paint, [rotate[0], rotate[1], 0]);
  }

  curl(points: [number, number, number, number][], paint: Paint, sides = 10): void {
    const path = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
    const steps = (points.length - 1) * 3;
    const geometry = new THREE.TubeGeometry(path, steps, 1, sides);
    const pos = geometry.getAttribute("position"), normal = geometry.getAttribute("normal");
    for (let row = 0; row <= steps; row++) {
      const start = Math.min(Math.floor(row / 3), points.length - 2);
      const r = THREE.MathUtils.lerp(points[start]![3], points[start + 1]![3], row / 3 - start);
      const p = path.getPointAt(row / steps);
      for (let j = 0; j <= sides; j++) {
        const k = row * (sides + 1) + j;
        pos.setXYZ(k, p.x + r * normal.getX(k), p.y + r * normal.getY(k), p.z + r * normal.getZ(k));
      }
    }
    geometry.computeVertexNormals();
    this.add(geometry, origin, paint, origin);
  }

  limb(joint: XYZ, swing: number, draw: () => void, tail = false): void {
    const start = this.count;
    draw();
    this.limbs.push({ start, end: this.count, joint, swing, tail });
  }

  finish(): THREE.BufferGeometry {
    return mergeGeometries(this.parts);
  }
}

// A soft upper-left key and cool bounce keep pale shells distinct from white fur.
// The finish index selects velvet, shell, night sky, light, brass, glass or a painted motif.
export const turnMaterial = new THREE.ShaderMaterial({
  uniforms: { uTint: FIGURE_LIGHT.tint, uRim: FIGURE_LIGHT.rim, uRimStrength: FIGURE_LIGHT.rimStrength, uBounce: FIGURE_LIGHT.bounce },
  toneMapped: false,
  vertexShader: `
    attribute vec4 pigment;
    varying vec3 vNormal, vPoint;
    varying vec4 vPaint;
    void main() {
      vNormal = normalMatrix * normal;
      vPoint = position;
      vPaint = pigment;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
    }`,
  fragmentShader: `
    uniform vec3 uTint, uRim, uBounce;
    uniform float uRimStrength;
    varying vec3 vNormal, vPoint;
    varying vec4 vPaint;
    float dust(vec3 p) {
      p = fract(p * .1031);
      p += dot(p, p.yzx + 33.33);
      return fract((p.x + p.y) * p.z);
    }
    vec3 nebula(vec3 p, float core) {
      vec2 q = vec2(p.x + .72 * p.z + .012 * sin(p.y * 31.), p.y - .35 * p.z + .016 * sin(32. * p.x));
      float glow = .4 + .28 * sin(52. * q.y + 22. * q.x + 1.7 * cos(q.x * 34.)) + .24 * sin(81. * q.x - 45. * q.y + 2. * sin(q.y * 62.));
      vec2 cell = q * 47.;
      float seed = dust(vec3(floor(cell), 3.));
      float pin = step(.55,seed) * (1. - smoothstep(.015,.14,length(fract(cell) - .5)));
      return vec3(.044,.012,.135) * glow * glow * (1. + 4. * core)
        + vec3(.42,.185,.94) * core * (.57 + .7 * glow) + vec3(.95,.77,.51) * pin * seed;
    }
    float constellation(vec2 p, vec2 a, vec2 b) {
      vec2 d = b - a;
      vec2 k = abs(p - a);
      float dist = length(p - a - d * clamp(dot(p - a,d) / dot(d,d),0.,1.));
      return max(.78 * (1. - smoothstep(.0008,.0028,dist)),
        1. - smoothstep(.009,.015,max(k.x,k.y) + 2.4 * min(k.x,k.y)));
    }
    void main() {
      vec3 n = normalize(vNormal);
      vec3 key = normalize(vec3(-.63, .76, .54));
      float diffuse = smoothstep(-.72, .9, dot(n, key));
      float gloss = max(0., dot(n, normalize(key + vec3(0.,0.,1.))));
      float edge = 1. - clamp(n.z, 0., 1.);
      float kind = vPaint.a;
      vec3 base = vPaint.rgb;
      vec3 color = base * mix(vec3(.31,.256,.418), vec3(1.02,.99,.95), diffuse);
      color *= (.96 - .16 * edge * edge);
      if (kind > 8.5) {
        vec3 q = (vPoint - vec3(0.,.335,-.122)) / vec3(.288,.31,.209);
        float a = atan(q.y,q.x) * 3.;
        float ribs = abs(sin(a));
        float shell = abs(q.z);
        float edge = min(abs(shell-.73),min(abs(shell-.34),ribs*.34 + step(.73,shell)));
        color *= vec3(.78,1.,1.) * (.88 + .2*cos(a));
        color = mix(color,vec3(.69,.35,.09),1.-smoothstep(.006,.027,edge));
        color += vec3(.21,.54,.61)*pow(gloss,21.);
      } else if (kind > 7.5) {
        vec2 q = vPoint.xy;
        float mark = max(constellation(q,vec2(-.096,.255),vec2(-.016,.219)),constellation(q,vec2(-.016,.219),vec2(.065,.275)));
        mark = max(mark,constellation(q,vec2(.065,.275),vec2(.1,.253)));
        if (vPoint.z < -.115) {
          vec2 pin = abs((q - vec2(0.,.264)) / vec2(.061,.056));
          float star = pin.x + pin.y + 5. * pin.x * pin.y;
          float cape = smoothstep(.018,.109,.358-q.y);
          color = mix(color, vec3(.16,.072,.46) * (.66 + .56*diffuse), cape);
          color = mix(color,vec3(1.,.62,.21),max(.53*mark,1.-smoothstep(.83,1.15,star)));
        }
      } else if (kind > 6.5) {
        float r = length(vec2(vPoint.x,vPoint.y - .247));
        color += nebula(vPoint, pow(1. - smoothstep(0.,.12,r),2.4));
      } else if (kind > 5.5) {
        // Draw the uneven gold fracture and the opening on a single curved shell.
        vec3 p = normalize((vPoint - vec3(0.,.481,-.013)) / vec3(.202,.19,.194));
        float a = atan(p.y*.92 - p.z*.39,p.x);
        float crack = dot(p, vec3(0.,.39,.921)) - .57 - .046*sin(9.*a) - .032*abs(sin(11.*a)) + .018*sin(17.*a);
        color += vec3(.23,.204,.182) * pow(gloss, 23.);
        vec3 face = vec3(.012,.006,.036) * (.55 + .65*diffuse) + .28*nebula(vPoint,0.);
        face += vec3(.19,.045,.049) * (1.-smoothstep(0.,.021,length(vec2(abs(vPoint.x)-.106,(vPoint.y-.481)*1.9))));
        color = mix(color,vec3(.94,.56,.15),smoothstep(-.034,-.012,crack));
        color = mix(color,face, smoothstep(-.002,.013,crack));
        if (p.z < 0.) {
          vec2 q = vPoint.xy;
          float mark = max(constellation(q,vec2(-.074,.473),vec2(-.038,.532)),constellation(q,vec2(-.038,.532),vec2(.056,.557)));
          mark = max(mark,constellation(q,vec2(.056,.557),vec2(.086,.52)));
          color = mix(color,vec3(.84,.395,.064),mark);
        }
      } else if (kind > 4.5) {
        color = base * (.65 + diffuse * .7) + vec3(.76,.81,.98) * pow(gloss, 55.);
      } else if (kind > 3.5) {
        color += vec3(.94,.68,.32) * pow(gloss, 12.);
      } else if (kind > 2.5) {
        color = base;
      } else if (kind > 1.5) {
        color += nebula(vPoint,0.);
      } else {
        float spec = kind > .5 ? .23 : .054;
        color += vec3(1.,.95,.85) * spec * pow(gloss, kind > .5 ? 22. : 8.);
      }
      float foot = (1. - smoothstep(.0,.17,vPoint.y)) * .14;
      color *= mix(uTint, uBounce, foot) * (.83 + .17 * smoothstep(0.,.11,vPoint.y));
      color = mix(color, uRim, edge * edge * max(0., dot(n.xy,vec2(.75,.66))) * uRimStrength);
      gl_FragColor = vec4(color, 1.);
      #include <colorspace_fragment>
    }`,
});
