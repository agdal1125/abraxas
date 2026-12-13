import * as THREE from "three";

/**
 * Bind a painted view to a shallow articulated shell. Heights are measured from
 * the bottom of an atlas cell. The camera projection of the rest pose is the
 * original painting, including on a mirrored turn. Feet stay on the ground.
 */
type Joint = { neck: number; head: number; profile: number; mass: number };
const RIG: Record<string, Joint> = {
  player: { neck: .46, head: .69, profile: .06, mass: 1 },
  demi: { neck: .24, head: .54, profile: .2, mass: .68 },
  "char-a": { neck: .36, head: .55, profile: .21, mass: 1.1 },
  "char-b": { neck: .41, head: .61, profile: .08, mass: .84 },
  "char-c": { neck: .36, head: .59, profile: .18, mass: .94 },
  "char-d": { neck: .42, head: .67, profile: .16, mass: 1.55 },
  "resident-postman": { neck: .38, head: .63, profile: .12, mass: .82 },
};
const SMALL: Joint = { neck: .32, head: .59, profile: .08, mass: .9 };
const TAIL = [[.5, .88], [.78, .69], [.82, .64], [.62, .46], [.5, .43]] as const;
const TILT = Math.tan(35 * Math.PI / 180);
const smooth = THREE.MathUtils.smoothstep;
const lobe = (x: number, y: number) => Math.max(0, 1 - x * x - y * y);

export class FigureRig {
  private readonly joint: Joint;
  private readonly bind: Float32Array;
  private readonly rest: Float32Array;
  private readonly position: THREE.BufferAttribute;
  private readonly width: number;
  private readonly height: number;
  private readonly neck: number;
  private pivot = 0;
  private view = -1;
  private mirror = false;
  private resting = true;
  private seated = false;
  private readonly dog: boolean;
  private readonly child: boolean;
  private readonly fox: boolean;

  constructor(key: string, geometry: THREE.PlaneGeometry, sole: number) {
    this.dog = key === "demi"; this.child = key === "player"; this.fox = key === "char-c";
    this.joint = RIG[key] ?? SMALL;
    this.position = geometry.getAttribute("position") as THREE.BufferAttribute;
    this.position.setUsage(THREE.DynamicDrawUsage);
    this.rest = new Float32Array(this.position.array);
    this.bind = new Float32Array(this.position.count * 4);
    this.width = geometry.parameters.width; this.height = geometry.parameters.height;
    this.neck = (this.joint.neck - sole) * this.height;
    // Keep both camera and sun frusta conservative through the nod and the stride.
    geometry.computeBoundingSphere();
    geometry.boundingSphere!.radius += .14;
  }

  /** Recompute weights only when the painted direction, hence the skeleton, changes. */
  private bindView(view: number, mirror: boolean, seated: boolean): void {
    this.view = view; this.mirror = mirror; this.seated = seated;
    const { neck, head, profile } = this.joint;
    const cx = .5 - Math.sin(view * Math.PI / 4) * (seated ? .085 : profile);
    this.pivot = (cx - .5) * this.width * (mirror ? -1 : 1);
    const [tailX, tailY] = TAIL[view]!;
    const side = Math.round(Math.sqrt(this.position.count));
    for (let i = 0; i < this.position.count; i++) {
      const t = (i % side) / (side - 1), u = mirror ? 1 - t : t;
      const v = 1 - Math.floor(i / side) / (side - 1);
      // Demi's short legs sit one grid row higher. Let that row stay planted
      // even when a nod and the downward swing of the ear coincide.
      const live = this.dog ? smooth(v, .25, .365) : smooth(v, .2, .32);
      // The far side of Selen's tail changes sides at the front pose.
      const tail = seated ? 0 : this.dog ? 1 - smooth((u - tailX) ** 2 + (v - tailY) ** 2, .002, .047)
        : this.fox ? lobe(((view === 0 ? 1 - u : u) - .83) / .32, (v - .38) / .34) : 0;
      const skull = smooth(v, neck - .09, neck + .13) * (1 - tail);
      const dome = lobe((u - cx) / .44, (v - head) / .32);
      const chest = lobe((u - .5) / .39, (v - .31) / .28);
      const index = i * 4;
      this.bind[index] = skull * live;
      this.bind[index + 1] = (tail * live);
      this.bind[index + 2] = this.height * live * (.09 * dome * skull + .064 * chest * (1 - skull));
      this.bind[index + 3] = this.child ? smooth(Math.abs(u - .5), .07, .42) * lobe(0, (v - .29) / .19) * live
        : this.dog ? lobe(0, (v - .38) / .23) * smooth(Math.abs(u - cx), .09, .25) * (1 - tail) * live : 0;
    }
  }

  pose(view: number, mirror: boolean, time: number, stride: number, motion: number, speech: number, attention: number, turn: number, still: boolean, seated = false): void {
    if (still) {
      if (!this.resting) { this.position.copyArray(this.rest); this.position.needsUpdate = true; this.resting = true; }
      return;
    }
    this.resting = false;
    if (view !== this.view || mirror !== this.mirror || seated !== this.seated) this.bindView(view, mirror, seated);
    const beat = time / this.joint.mass;
    const nod = (seated ? -.044 : 0) + Math.sin(beat * 2.1) * .024 + speech * .115 * Math.sin(beat * 6.1)
      + motion * (.062 * Math.sin(2 * stride - .6) - .025);
    const cant = Math.sin(beat * 1.38 + .4) * .026 - attention * .12 + motion * .048 * Math.sin(stride - .35);
    const yaw = turn * .24 + attention * .12 + Math.sin(beat * .95) * .035;
    const c = Math.cos(cant), s = Math.sin(cant), cn = Math.cos(nod), sn = Math.sin(nod);
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const follow = .009 * Math.sin(beat * 2.1 - .4) + motion * .031 * Math.sin(2 * stride - 1.2) - .012 * motion;
    const wag = this.dog ? Math.sin(time * 15) * (.64 + .36 * motion + .28 * Math.sin(time * 2)) : Math.sin(beat * 2.25);
    const tailX = .041 * wag * Math.cos(view * Math.PI / 4);
    const tailZ = .045 * wag * Math.sin(view * Math.PI / 4) * (mirror ? -1 : 1);
    const rest = this.rest, weights = this.bind;
    for (let i = 0; i < this.position.count; i++) {
      const j = i * 4, k = i * 3, skull = weights[j]!, tail = weights[j + 1]!, z = weights[j + 2]!, hem = weights[j + 3]!;
      const x = rest[k]! - this.pivot, y = rest[k + 1]! - this.neck;
      // Pitch, swivel and cant around the neck. Only the static relief is
      // compensated for the 35-degree camera; a nod really moves in depth.
      const pitchY = y * cn - z * sn, pitchZ = y * sn + z * cn;
      const swivelX = x * cy + pitchZ * sy;
      const dx = (swivelX * c - pitchY * s - x) * skull;
      const dy = (swivelX * s + pitchY * c - y) * skull;
      const dz = (pitchZ * cy - x * sy - z) * skull;
      this.position.setXYZ(i, rest[k]! + dx + tailX * tail + hem * x * motion * .055,
        rest[k + 1]! + z * TILT + dy + hem * follow + (this.fox ? tail * wag * .024 : 0),
        z + dz + tail * tailZ - hem * follow * .45);
    }
    this.position.needsUpdate = true;
  }
}
