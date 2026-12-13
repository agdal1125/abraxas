import * as THREE from "three";

/** Shared time is suspended when the reader asks for reduced motion. */
export type ShellClock = { phase: THREE.IUniform<number>; clockTime: THREE.IUniform<number> };

const shellVertex = /* glsl */`
uniform float phase, clockTime;
attribute vec3 drift;
attribute vec3 spin;
attribute vec3 hinge;
varying vec2 cell;
varying vec3 norm;
varying vec3 local;
varying float seen;
vec3 turn(vec3 v, vec3 axis, float a) {
  return v*cos(a) + cross(axis,v)*sin(a) + axis*dot(axis,v)*(1.-cos(a));
}
void main() {
  cell = uv;
  local = position;
  vec3 axis = normalize(spin);
  float split = smoothstep(.27,.56,phase);
  float rise = smoothstep(.46,.97,phase);
  float t = .085 * sin(.65*clockTime) + .45*phase;
  float twist = .14*split + rise * (2.6 + drift.y);
  float size = 1. - smoothstep(.65,.98,phase) * .89;
  vec3 pos = hinge + turn(position-hinge,axis,twist) * size;
  pos += drift * (.045 * split + .88 * rise);
  pos.y -= rise * rise * .19;
  pos = turn(pos, vec3(0.,1.,0.),t);
  norm = turn(turn(normal,axis,twist),vec3(0.,1.,0.),t);
  seen = 1.-smoothstep(.67,.92,phase);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos,1.);
}`;

const shellFragment = /* glsl */`
uniform float phase, clockTime;
varying vec2 cell;
varying vec3 norm;
varying vec3 local;
varying float seen;
void main() {
  vec3 n = normalize(norm);
  float lamp = dot(n,normalize(vec3(-.63,.68,.54))) * .5 + .5;
  float fresnel = 1. - abs(n.z);
  vec3 colour = mix(vec3(.31,.22,.53),vec3(1.,.932,.81),smoothstep(.08,1.,lamp));
  float layer = sin(28.*local.x + 13.*local.y + 7.*sin(local.z*5.));
  colour += .026*vec3(layer,-layer*.7,-layer) + vec3(.14,.13,.10)*pow(lamp,18.);
  colour += pow(fresnel,3.) * vec3(.48,.54,.71);
  if (!gl_FrontFacing) colour = vec3(.43,.28,.48) + .16 * n.y + fresnel * vec3(.5,.3,.15) + vec3(.52,.33,.12)*smoothstep(.29,.48,phase);
  float edge = min(min(cell.x, 1.-cell.x),min(cell.y,1.-cell.y));
  float wake = smoothstep(.14,.48,phase);
  float line = 1.-smoothstep(.0,.008 + fwidth(edge)*.87,edge);
  float gleam = max(0.,cos(5.*local.x+7.*local.y+clockTime*.89));
  vec3 leaf = mix(vec3(.70,.39,.12), vec3(1.,.91,.63), .25 + .6*gleam);
  colour = mix(colour, leaf, line * (.34 + .66*wake));
  colour += wake*(.054+.93*line+.23*exp(-edge*18.))*vec3(1.,.61,.19);
  gl_FragColor = vec4(colour, seen);
}`;

/**
 * Split a continuous ovoid along shared irregular meridians and one fractured
 * latitude. Identical boundary samples on neighbouring fragments prevent cracks
 * leaking before the right line of the story. Each shard has its own pivot.
 */
export function crackedShell(clock: ShellClock) {
  const divisions = 11, rows = 12, columns = 5;
  const positions: number[] = [], normals: number[] = [], tex: number[] = [], indices: number[] = [];
  const pivots: number[] = [], speeds: number[] = [], spins: number[] = [];
  const circumference = divisions * columns;
  function sample(i: number, j: number): THREE.Vector3 {
    const a = (i % circumference) / circumference * 2 * Math.PI, t = j / (2 * rows);
    const bend = .054 * Math.sin(a * 2 + j * 3.45) + .033 * Math.sin(a * 3 + j * 4.58);
    const longitude = a + bend;
    const latitude = t * Math.PI + (.10 * Math.sin(a * 7) + .04 * Math.cos(a * 12)) * Math.max(0, 1 - Math.abs(t - .5) * 5);
    const r = .39 * Math.sin(latitude) * (1 - .14 * Math.cos(latitude));
    return new THREE.Vector3(r * Math.cos(longitude), .51 * Math.cos(latitude), r * Math.sin(longitude));
  }
  for (let half = 0; half < 2; half++) for (let s = 0; s < divisions; s++) {
    const base = positions.length / 3, sign = half === 0 ? 1 : -1;
    const centre = sample(s * columns + 2, rows * half + rows / 2);
    const heading = (s + .5) / divisions * Math.PI * 2;
    const dx = Math.cos(heading), dz = Math.sin(heading);
    const jitter = Math.sin(half * 4.1 + s * 18.7);
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= columns; i++) {
      const v = sample(s * columns + i, half * rows + j);
      positions.push(v.x, v.y, v.z);
      const n = new THREE.Vector3(v.x, v.y * .585 + .047 * (1 - v.y * v.y / .26), v.z).normalize();
      normals.push(n.x, n.y, n.z);
      tex.push(i / columns, j / rows);
      pivots.push(centre.x, centre.y, centre.z);
      speeds.push(dx * (1.25 + .25 * jitter), sign * (.235 + .29 * jitter) + .065, dz * .71);
      spins.push(-dz * sign, .8 * jitter, dx * sign);
      if (!i || !j) continue;
      const index = base + j * (columns + 1) + i, above = index - columns - 1;
      indices.push(above - 1, above, index, above - 1, index, index - 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  for (const [name, array] of Object.entries({ position: positions, normal: normals, uv: tex, drift: speeds, spin: spins, hinge: pivots })) {
    geometry.setAttribute(name, new THREE.Float32BufferAttribute(array, name === "uv" ? 2 : 3));
  }
  geometry.setIndex(indices);
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    uniforms: clock, vertexShader: shellVertex, fragmentShader: shellFragment, transparent: true,
    toneMapped: false, side: THREE.DoubleSide, depthWrite: true,
  }));
  mesh.frustumCulled = false; mesh.name = "porcelain-shell"; mesh.renderOrder = 1;
  return mesh;
}
