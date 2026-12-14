import * as THREE from "three";
import type { Accent } from "./return-gesture";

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
  "char-b": { neck: .45, head: .64, profile: .15, mass: .84 },
  "char-c": { neck: .42, head: .64, profile: .09, mass: .94 },
  "char-d": { neck: .5, head: .72, profile: .19, mass: 1.55 },
  "resident-stage": { neck: .42, head: .65, profile: .13, mass: .81 },
  "resident-tasting": { neck: .4, head: .62, profile: .16, mass: .79 },
  "resident-books": { neck: .4, head: .55, profile: .15, mass: .91 },
  "resident-workshop": { neck: .44, head: .63, profile: .19, mass: 1.24 },
  "resident-fisher": { neck: .39, head: .58, profile: .1, mass: 1.29 },
  "resident-merchant": { neck: .29, head: .52, profile: .18, mass: 1.11 },
  "resident-villager-a": { neck: .26, head: .47, profile: .16, mass: .95 },
  "resident-villager-b": { neck: .28, head: .56, profile: .15, mass: 1.18 },
  "resident-postman": { neck: .38, head: .63, profile: .12, mass: .82 },
};
// Foot lines are measured on the five painted views. The knee limits how
// far up the leg the stride can move. Nothing above it follows the hoof.
type Gait = { knee: number; stride: number; reach: number; rise: number; split: readonly number[] };
const GAITS: Record<string, Gait> = {
  "char-a": { knee: .30, stride: .37, reach: .060, rise: .057, split: [.50, .47, .50, .48, .50] },
  "char-b": { knee: .19, stride: .235, reach: .028, rise: .029, split: [.50, .32, .30, .34, .50] },
  "char-c": { knee: .23, stride: .31, reach: .047, rise: .038, split: [.50, .475, .47, .46, .50] },
  "char-d": { knee: .26, stride: .295, reach: .045, rise: .032, split: [.50, .49, .39, .48, .50] },
};

const SMALL: Joint = { neck: .32, head: .59, profile: .08, mass: .9 };
const TAIL = [[.5, .88], [.78, .69], [.82, .64], [.62, .46], [.5, .43]] as const;
// The silk flag swaps antlers in the two rear paintings.
const FLAG = [[.82,.87],[.67,.76],[.55,.75],[.17,.82],[.17,.82]] as const;
const TILT = Math.tan(35 * Math.PI / 180);
const smooth = THREE.MathUtils.smoothstep;
const lobe = (x: number, y: number) => Math.max(0, 1 - x * x - y * y);

export class FigureRig {
  private readonly joint: Joint;
  readonly gait?: Gait;
  private readonly feet?: Float32Array;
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

  constructor(private readonly key: string, geometry: THREE.PlaneGeometry, sole: number) {
    this.dog = key === "demi"; this.child = key === "player"; this.fox = key === "char-c";
    this.joint = RIG[key] ?? SMALL;
    this.position = geometry.getAttribute("position") as THREE.BufferAttribute;
    this.position.setUsage(THREE.DynamicDrawUsage);
    this.rest = new Float32Array(this.position.array);
    this.bind = new Float32Array(this.position.count * 4);
    this.gait = GAITS[key];
    if (this.gait) this.feet = new Float32Array(this.position.count * 2);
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
      if (this.gait && this.feet) {
        const split = this.gait.split[view]!;
        let foot = smooth(u, split - .135, split + .135) * 2 - 1;
        // Sola's distant foreleg and near hind leg move as a diagonal pair.
        if (this.key === "char-a" && (view === 1 || view === 3)) {
          foot = 1 - 2 * smooth(u, .205, .445) + 2 * smooth(u, .55, .79);
        }
        this.feet[i * 2] = 1 - smooth(v, .04, this.gait.knee);
        this.feet[i * 2 + 1] = (mirror !== (view > 2) ? -1 : 1) * foot;
      }
      // Demi's short legs sit one grid row higher. Let that row stay planted
      // even when a nod and the downward swing of the ear coincide.
      const live = this.dog ? smooth(v, .25, .365) : smooth(v, .2, .32);
      // The far side of Selen's tail changes sides at the front pose.
      const tail = seated ? 0 : this.dog ? 1 - smooth((u - tailX) ** 2 + (v - tailY) ** 2, .002, .088)
        : this.fox ? lobe(((view === 0 ? 1 - u : u) - .83) / .32, (v - .38) / .34) : 0;
      // The puppy's ear and raised tail overlap in projection. Localize the head
      // turn and share the base of the curl, rather than bending one triangle twice.
      const headWeight = this.dog ? .85 * (1 - .33 * tail) * (1 - smooth(Math.abs(u - cx), .16, .51))
        : (1 - tail * .65) * (1 - .55 * smooth(Math.abs(u - cx), .22, .55));
      const skull = smooth(v, neck - .09, neck + .13) * headWeight;
      const dome = lobe((u - cx) / .44, (v - head) / .32);
      const chest = lobe((u - .5) / .39, (v - .31) / .28);
      const index = i * 4;
      this.bind[index] = skull * live;
      this.bind[index + 1] = (tail * live);
      this.bind[index + 2] = this.height * live * (.09 * dome * skull + .064 * chest * (1 - skull));
      let secondary = 0;
      if (this.child) secondary = smooth(Math.abs(u - .5), .07, .42) * lobe(0, (v - .29) / .19);
      else if (this.dog) secondary = lobe(0, (v - .38) / .23) * smooth(Math.abs(u - cx), .09, .25) * (1 - tail) * (1 - smooth(Math.abs(u - cx), .28, .46));
      else if (this.key === "char-a") {
        const [fx, fy] = FLAG[view]!;
        secondary = lobe((u - fx) / .21, (v - fy) / .13);
      } else if (this.key === "char-b" && view < 3) {
        secondary = lobe((u - (.5 - .15 * view)) / .34, (v - .35) / .21);
      } else if (this.fox) {
        secondary = smooth(v, .71, .98) * THREE.MathUtils.clamp((u - cx) * 6, -1, 1);
      } else if (this.key === "char-d" && view < 3) {
        secondary = lobe((u - (view === 0 ? .37 : .20)) / .21, (v - .43) / .20);
      } else if (this.key === "resident-stage") {
        secondary = smooth(v, .59, .91) * THREE.MathUtils.clamp((u - cx) * 5, -1, 1);
      } else if (this.key === "resident-tasting") {
        secondary = smooth(Math.abs(u - cx), .14, .37) * lobe(0, (v - .31) / .23);
      } else if (this.key === "resident-books") {
        secondary = lobe((u - (view < 3 ? .815 : .67)) / .28, (v - .39) / .31);
      } else if (this.key === "resident-workshop" && view < 3) {
        secondary = lobe((u - (view ? .25 : .48)) / .34, (v - .355) / .2);
      } else if (this.key === "resident-fisher") {
        secondary = smooth(v, .59, .75) * THREE.MathUtils.clamp(3 * (u - .5), -1, 1);
      } else if (this.key === "resident-merchant") {
        secondary = smooth(v, .61, .83) * lobe((u - cx) / .26, 0);
      } else if (this.key === "resident-villager-a") {
        secondary = smooth(v, .76, .97);
      } else if (this.key === "resident-villager-b") {
        secondary = smooth(Math.abs(u - cx), .12, .4) * smooth(v, .48, .83);
      } else if (this.key === "resident-postman") {
        secondary = smooth(Math.abs(u - cx), .19, .45) * lobe(0, (v - .5) / .25);
      }
      this.bind[index + 3] = secondary * live;
    }
  }

  pose(view: number, mirror: boolean, time: number, stride: number, motion: number, speech: number, attention: number, turn: number, still: boolean, seated = false, accent?: Accent): void {
    if (still) {
      if (!this.resting) { this.position.copyArray(this.rest); this.position.needsUpdate = true; this.resting = true; }
      return;
    }
    this.resting = false;
    if (view !== this.view || mirror !== this.mirror || seated !== this.seated) this.bindView(view, mirror, seated);
    const beat = time / this.joint.mass;
    // Let an intentional nod take over the speech beat instead of stacking
    // two pitches and folding the neck at the bottom of the gesture.
    const pitch = accent?.pitch ?? 0;
    const talkNod = speech * .115 * (1 - smooth(Math.abs(pitch), 0, .13));
    const nod = pitch + (seated ? -.044 : 0) + Math.sin(beat * 2.1) * .024 + talkNod * Math.sin(beat * 6.1)
      + motion * (.062 * Math.sin(2 * stride - .6) - .025);
    const cant = (accent?.roll ?? 0) * (mirror ? -1 : 1) + Math.sin(beat * 1.38 + .4) * .026 - attention * .12 + motion * .048 * Math.sin(stride - .35);
    const yaw = turn * .24 + attention * .12 + Math.sin(beat * .95) * .035;
    const c = Math.cos(cant), s = Math.sin(cant), cn = Math.cos(nod), sn = Math.sin(nod);
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    let follow = .009 * Math.sin(beat * 2.1 - .4) + motion * .031 * Math.sin(2 * stride - 1.2) - .012 * motion;
    // Delayed motion of the pennant, seed, ear tips, tool hand and owl wings.
    let drift = 0;
    switch (this.key) {
      case "char-a": follow = .018 * Math.sin(time * 4.8) + .008 * Math.sin(time * 7.5 + .52); break;
      case "char-b": follow = (.013 + .009 * speech) * Math.sin(beat * 1.9 - .45); break;
      case "char-c": {
        const twitch = Math.sin(beat * 13) * Math.pow(.5 + .5 * Math.sin(beat * 1.8), 18);
        drift = (.032 * twitch - .009 * Math.sin(beat * 1.51)) * (mirror ? -1 : 1);
        follow = -.4 * drift;
        break;
      }
      case "char-d": follow = (.008 + .02 * speech) * Math.sin(beat * 3.45 + .2); break;
      // Each bystander has a small counter-motion tied to the painting:
      // ladder mouse's ears, wings, tail, tongs, leaf hat, feelers and two sprouts.
      case "resident-stage": follow = (.009 + .016 * speech) * Math.sin(beat * 4.7); break;
      case "resident-tasting": follow = (.018 + .024 * speech) * Math.sin(beat * 5.3); break;
      case "resident-books": {
        follow = .027 * Math.sin(beat * 2.8 - .4);
        drift = .011 * Math.cos(beat * 2.8);
        break;
      }
      case "resident-workshop": follow = (.005 + .024 * speech) * Math.cos(beat * 5.7); break;
      case "resident-fisher": follow = .018 * Math.sin(beat * 2.3 + .58); break;
      case "resident-merchant": drift = (.008 + .015 * speech) * Math.cos(beat * 3.2); break;
      case "resident-villager-a": drift = .018 * Math.sin(beat * 3.4 - .72); break;
      case "resident-villager-b": follow = .016 * Math.cos(beat * 3.1); break;
      case "resident-postman": follow = (.041 + .021 * speech) * Math.sin(beat * 4.4 - .32); break;
    }
    if (this.dog) follow *= .43;
    if (accent) follow += accent.follow;
    const wag = this.dog ? Math.sin(time * 15) * .69 * (.64 + .36 * motion + .28 * Math.sin(time * 2)) : Math.sin(beat * 2.25);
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
      this.position.setXYZ(i, rest[k]! + dx + tailX * tail + hem * (x * motion * .055 + drift),
        rest[k + 1]! + z * TILT + dy + hem * follow + (this.fox ? tail * wag * .024 : 0),
        z + dz + tail * tailZ - hem * follow * .45);
    }
    this.position.needsUpdate = true;
  }

  /** Counter the torso's rise with a planted foot, and carry the other in
   * the direction of travel in 3D. The shadow uses these same vertices. */
  plant(stride: number, heading: number, strength: number, bodyRise: number): void {
    if (!this.gait || !this.feet) return;
    // Four legs share the width of the two diagonal paintings. Use a
    // shallower swing there so the foreleg cannot fold over a planted hoof.
    const diagonal = this.key === "char-a" && (this.view === 1 || this.view === 3);
    const reach = (diagonal ? .047 : this.gait.reach) * Math.cos(stride) * strength;
    const advanceX = Math.sin(heading) * reach, advanceZ = Math.cos(heading) * reach;
    const rise = -this.gait.rise * Math.sin(stride) * strength;
    const p = this.position;
    for (let i = p.count - 1; i >= 0; i--) {
      const contact = this.feet[2 * i]!;
      // Bound rows run from the bottom of the card to the knees.
      if (contact === 0) break;
      const foot = this.feet[2 * i + 1]!;
      p.setXYZ(i, p.getX(i) + foot * advanceX * contact,
        p.getY(i) + (Math.max(0, foot * rise) - bodyRise) * contact,
        p.getZ(i) + foot * advanceZ * contact);
    }
  }
}
