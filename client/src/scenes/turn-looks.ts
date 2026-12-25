import { Color } from "three";

// The eyes of each actor, after the concept sheets. Lengths are in half widths of the eye, so an iris is always round.
interface Look {
  iris: string;
  size: number;
  // Share of the iris taken by the pupil.
  pupil: number;
  // Height above and below the corners, how far both pinch towards them, and how far the outer corner rises.
  up: number;
  down: number;
  pinch: number;
  slant: number;
  // Where the iris rests: towards the nose, then up.
  gaze: [number, number];
  // The coat on the upper lid, the height its edge rests at and how far that edge rises outwards.
  lid: string;
  open: number;
  tilt: number;
  // How dark the line of the upper lid is drawn.
  line: number;
  // How far the lash line runs past the outer corner.
  lash: number;
  // How bright the white of the eye is.
  white: number;
}

const round = { pinch: 0, slant: 0, tilt: 0, open: 2, line: 1, lash: 0, white: 1 };
const looks = {
  demi: { ...round, iris: "#4f2a1c", size: 1.1, pupil: .68, up: 1.02, down: 1, gaze: [0, 0], lid: "#eee4e4" },
  sola: { ...round, lash: 0.26, iris: "#d9791c", size: .82, pupil: .56, up: 1.1, down: .98, pinch: .06, slant: .06, gaze: [.09, .02], lid: "#ffb98a" },
  pomu: { ...round, lash: 0.24, iris: "#b05a24", size: .76, pupil: .55, up: .84, down: .72, pinch: .12, slant: .05, gaze: [.03, .03], lid: "#f6c6a8", open: .72 },
  selen: { ...round, lash: .3, white: .9, iris: "#a34dff", size: .62, pupil: .46, up: .62, down: .44, pinch: .34, slant: .16, gaze: [.05, .02], lid: "#5b2f9c", open: .27, tilt: .07, line: 1.25 },
  tors: { ...round, white: .8, iris: "#6f3f1d", size: .56, pupil: .5, up: .6, down: .46, pinch: .3, slant: .03, gaze: [.08, .02], lid: "#7f8b9b", open: .27, tilt: .1 },
  wisp: { ...round, iris: "#2b3f86", size: .7, pupil: .74, up: .98, down: .96, gaze: [.2, .01], lid: "#a9b6f4" },
  garland: { ...round, iris: "#9c4a1c", size: .88, pupil: .6, up: 1.02, down: .96, pinch: .04, gaze: [.05, .02], lid: "#7f9c33" },
  hearth: { ...round, lash: 0.22, iris: "#a33a1f", size: .82, pupil: .6, up: .98, down: .82, pinch: .1, slant: .05, gaze: [.07, .03], lid: "#f6bfa2" },
  archive: { ...round, iris: "#8a4a22", size: .88, pupil: .64, up: 1.16, down: 1.02, pinch: .05, slant: .04, gaze: [.07, .02], lid: "#e3b9a0" },
  anvil: { ...round, lash: 0.18, iris: "#b4641f", size: .76, pupil: .52, up: .84, down: .68, pinch: .2, slant: .11, gaze: [.07, .02], lid: "#a55b3d", open: .72, tilt: .06, line: 1.15 },
  shore: { ...round, iris: "#1f3a4c", size: .93, pupil: .7, up: 1.02, down: 1, gaze: [.04, 0], lid: "#5f8f45" },
  drifter: { ...round, iris: "#7a2a22", size: .76, pupil: .6, up: .84, down: .74, pinch: .16, slant: .06, gaze: [.08, .02], lid: "#8f3153", open: .74 },
  feeler: { ...round, iris: "#5a2320", size: .56, pupil: .7, up: 1, down: 1, gaze: [-.08, .02], lid: "#8f3153" },
  sprout: { ...round, iris: "#8b5426", size: .62, pupil: .52, up: .66, down: .5, pinch: .2, slant: .02, gaze: [.03, .04], lid: "#8d8168", open: .2, tilt: -.03, line: 1.2 },
  drop: { ...round, iris: "#2437a0", size: 1.4, pupil: .5, up: 1.28, down: 1.2, gaze: [0, 0], lid: "#e9cdc9" },
} satisfies Record<string, Look>;

export type LookName = keyof typeof looks;
export const LOOKS: Record<LookName, Look> = looks;

const names = Object.keys(looks) as LookName[];
// Finish IDs from 20 up to 25 are lenses, eight looks to a unit.
export const lookFinish = (name: LookName): number => 20 + names.indexOf(name) / 8;

const vec4 = (...v: number[]) => `vec4(${v.map(n => n.toFixed(4)).join(", ")})`;
const rgb = (hex: string) => new Color(hex).toArray();
const rows = names.flatMap(name => {
  const l = LOOKS[name];
  return [vec4(l.up, l.down, l.pinch, l.slant), vec4(...rgb(l.iris), l.size), vec4(...rgb(l.lid), l.open), vec4(...l.gaze, l.pupil, l.line), vec4(l.tilt, l.white, 0, 0)];
});
export const LOOK_STRIDE = 5;
export const lookTable = `const vec4 LOOKS[${rows.length}] = vec4[${rows.length}](${rows.join(", ")});`;
