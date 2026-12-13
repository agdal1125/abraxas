import * as THREE from "three";
import type { Guest } from "./festival";
import { batch, brass, gem, gold, pearl, ring } from "./ornaments";
import { CARD_NARROW, type SpriteFigure } from "./sprite-figure";

// A small secret offered after an errand. Page numbers refer to the two
// translations of *_completed. There is no answer, score or timer to hit.
type Beat = {
  root: THREE.Group;
  u: number;
  v: number;
  pose: (page: number, age: number, sinceLine: number, still: boolean, figure: SpriteFigure, sign: number) => void;
};
const smooth = THREE.MathUtils.smoothstep;
const depth = .13, pitch = Math.acos(CARD_NARROW);

export class GuardianAside {
  private readonly cache = new Map<Guest, Beat>();
  private active?: { figure: SpriteFigure; beat: Beat; page: number; age: number; sinceLine: number };
  get visible(): boolean { return !!this.active; }

  show(id: Guest, figure: SpriteFigure, right: boolean, page: number): void {
    if (this.active?.figure === figure) {
      // Rebuilding the same line in another language does not replay the gesture.
      if (this.active.page !== page) { this.active.page = page; this.active.sinceLine = 0; }
      return;
    }
    this.clear();
    const beat = this.cache.get(id) ?? ({ A: ribbon, B: dreamSeed, C: littleStar, D: firstBell })[id]();
    this.cache.set(id, beat);
    beat.root.name = "keepsake-" + id;
    beat.root.scale.set(right ? -1 : 1, CARD_NARROW, CARD_NARROW);
    beat.root.rotation.x = -pitch;
    figure.keepsake = { right, raised: true };
    figure.mesh.add(beat.root);
    this.active = { figure, beat, page, age: 0, sinceLine: 0 };
  }

  clear(): void {
    if (!this.active) return;
    const { beat, figure } = this.active;
    beat.root.removeFromParent();
    figure.tilt = figure.hop = 0;
    figure.keepsake = undefined;
    this.active = undefined;
  }

  /** After the body rig: bind the prop to a vertex in the painted gesture,
   * then lift it towards the camera without changing its screen position. */
  update(dt: number, still: boolean): void {
    const state = this.active;
    if (!state) return;
    const { figure, beat, page } = state, side = beat.root.scale.x;
    state.age += dt; state.sinceLine += dt;
    const geo = figure.mesh.geometry, { widthSegments: w, heightSegments: h } = geo.parameters;
    const index = Math.round(beat.v * h) * (w + 1) + Math.round((side < 0 ? 1 - beat.u : beat.u) * w);
    const anchor = beat.root.position.fromBufferAttribute(geo.getAttribute("position"), index);
    anchor.z += depth; anchor.y += depth * Math.tan(pitch);
    figure.hop = figure.tilt = 0;
    beat.pose(page, state.age, state.sinceLine, still, figure, side);
  }
}

// A length of silk unspools from the small knot already painted on the antler.
// Both gold selvedges and the stripe between them bend with the cloth.
function ribbon(): Beat {
  const root = new THREE.Group(), length = 24;
  const geo = new THREE.PlaneGeometry(1, 1, 3, length);
  const points = geo.getAttribute("position") as THREE.BufferAttribute, colors = new Float32Array(points.count * 3);
  const silk = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false }));
  for (let i = 0; i <= length; i++) {
    const light = .68 + .32 * Math.cos(i * .72);
    for (let j = 0; j < 4; j++) {
      const edge = j === 0 || j === 3;
      new THREE.Color(edge ? gold : i < 10 ? "#9e75fa" : "#eea0de")
        .multiplyScalar(edge ? 1 : light).toArray(colors, (i * 4 + j) * 3);
    }
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  points.setUsage(THREE.DynamicDrawUsage);
  silk.frustumCulled = false;
  const tassel = batch();
  tassel.add(gem(.029, 1.36), gold, 0, 0, 0);
  tassel.add(gem(.013, 1.3), pearl, 0, -.068, 0);
  const charm = tassel.mesh(false);
  root.add(silk, charm);
  const width = [.5, .31, -.31, -.5];
  return { root, u: .75, v: .25, pose(page, age, _line, still, figure, sign) {
    const t = still ? (page === 1 ? .75 : 3) : age;
    const open = smooth(t, .14, .85), drop = smooth(t, .68, 2.42);
    root.visible = page <= 2 && drop < 1;
    figure.keepsake!.raised = page === 1 && t < 1.2;
    if (!root.visible) return;
    if (!still) figure.tilt = sign * .087 * Math.sin(t * 17) * (1 - smooth(t, .18, .92));
    const fade = 1 - smooth(drop, .67, 1);
    for (let i = 0; i <= length; i++) {
      const r = i / length, p = r * (.25 + .75 * open);
      const phase = p * 8.6 - t * 4.1;
      const bend = Math.sin(phase), twist = Math.cos(phase);
      const x = drop * .34 + p * .43 + bend * p * .064;
      const y = -drop * .56 + p * (.22 * open - .44 * p) + twist * p * .096;
      const z = .032 * twist;
      // Span the silk across the local tangent. Its two edges can cross
      // in depth, but a passing wave never folds the strip inside out.
      const dx = .43 + .064 * (bend + 8.6 * p * twist);
      const dy = .22 * open - .88 * p + .096 * (twist - 8.6 * p * bend);
      const span = .064 * (.6 + .4 * twist) * fade / Math.max(.16, Math.hypot(dx, dy));
      for (let j = 0; j < 4; j++) {
        const d = span * width[j]!;
        points.setXYZ(i * 4 + j, x - d * dy, y + d * dx, z + .031 * bend * width[j]!);
      }
      if (i === length) charm.position.set(x, y, z);
    }
    points.needsUpdate = true;
    charm.scale.setScalar(fade);
  } };
}

// This one lives in the fleece, apart from the sprout Pomu is holding out.
function dreamSeed(): Beat {
  const root = new THREE.Group(), bud = batch(), dust = batch();
  for (const side of [-1, 1]) {
    bud.add(gem(.04, 1.85).rotateZ(-side * .82), "#d28648", side * .048, .038, 0);
    bud.add(gem(.031, 1.86).rotateZ(-side * .82), gold, side * .05, .046, .016);
    dust.add(gem(.016, 1.5), gold, side * .12, .033 * side, 0);
  }
  bud.add(new THREE.IcosahedronGeometry(.065, 1).scale(.88, 1.24, 1), "#995266", 0, 0, .016);
  bud.add(new THREE.IcosahedronGeometry(.056, 1).scale(.88, 1.19, 1), "#ee994b", 0, .008, .03);
  bud.add(gem(.04, 1.4), pearl, 0, .008, .066);
  bud.add(gem(.018, 1.12), "#ffe385", 0, -.084, .016);
  dust.add(gem(.021, 1.5), pearl, -.053, .143, 0);
  const seed = bud.mesh(false), sparks = dust.mesh(false);
  root.add(seed, sparks);
  return { root, u: .75, v: .38, pose(page, age, line, still, figure, sign) {
    const peek = still ? (page <= 3 ? 1 : 0) : smooth(age, .12, .87) * (page < 4 ? 1 : page === 4 ? 1 - smooth(line, 0, .64) : 0);
    const breathe = still ? 0 : Math.sin(age * 3.1);
    figure.keepsake!.raised = page <= 3;
    if (!still) figure.tilt = sign * (.027 * peek - (page === 4 ? .064 * Math.sin(Math.min(1, line) * Math.PI) : 0));
    seed.visible = peek > .001;
    seed.position.set(.209 * peek, peek * (.115 + breathe * .018), 0);
    seed.scale.setScalar(peek);
    seed.rotation.z = -.32 * peek + .13 * breathe;
    sparks.position.copy(seed.position);
    sparks.scale.setScalar((.28 + peek * .72) * (1 + .16 * breathe));
    sparks.rotation.z = -.46 * peek + .18 * breathe;
  } };
}

// From the monocle to a nameless star. The three faint neighbours stay
// behind when Selen sneezes and the one little star wobbles.
function littleStar(): Beat {
  const root = new THREE.Group(), chain = batch(), fire = batch();
  for (let i = 1; i <= 3; i++) {
    const x = -.077 * i, y = .061 * i + .024 * Math.sin(i * 2);
    chain.add(gem(.01 + i * .002, 1.2), "#bde8ff", x, y, 0);
  }
  for (const turn of [0, Math.PI / 2]) {
    fire.add(gem(.034, turn ? 2.3 : 3.1).rotateZ(turn), "#a38bef", 0, 0, 0);
    fire.add(gem(.024, turn ? 2.7 : 3.8).rotateZ(turn), pearl, 0, 0, .027);
  }
  fire.add(gem(.028, 1.16), "#ffdf7b", 0, 0, .049);
  const star = fire.mesh(false), trace = chain.mesh(false);
  root.add(star, trace);
  return { root, u: .3125, v: .375, pose(page, age, line, still, figure, sign) {
    const lit = still ? (page <= 5 ? 1 : 0) : smooth(age, .08, .76) * (page < 6 ? 1 : 1 - smooth(line, 0, .54));
    const tick = !still && page === 4 ? line : 10;
    const hop = tick < .47 ? Math.sin(Math.PI * smooth(tick, .19, .47)) : 0;
    const tremble = tick < 1.4 ? Math.sin((tick - .26) * 19) * Math.exp(-4 * Math.max(0, tick - .26)) * smooth(tick, .19, .29) : 0;
    root.visible = lit > .001;
    figure.keepsake!.raised = page < 4;
    figure.hop = hop * .056;
    if (tick < .47) figure.tilt = sign * (hop * .13 - .05 * Math.sin(Math.PI * smooth(tick, 0, .25)));
    const glow = still ? 0 : Math.sin(age * 3.6);
    star.scale.setScalar(lit * (1 + .112 * glow + .24 * tremble));
    star.position.set(-.32 * lit, lit * (.26 + .019 * glow + .042 * tremble), 0);
    star.rotation.z = .26 + .23 * glow + .72 * tremble;
    trace.scale.setScalar(lit);
  } };
}

// A handmade bell. The flattened lip, patina, handle and clapper are geometry,
// so the inside of the mouth shows when he gives it a little shake.
function firstBell(): Beat {
  const root = new THREE.Group(), brasswork = batch();
  const body = new THREE.LatheGeometry([
    [0, .064], [.029, .057], [.048, .032], [.056, -.017],
    [.076, -.05], [.074, -.061], [.06, -.06], [.038, -.018], [.027, .032], [0, .041],
  ].map(([r, y]) => new THREE.Vector2(r, y)), 16);
  const p = body.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const dent = smooth(p.getX(i), .018, .065) * (1 - smooth(p.getY(i), -.046, .013));
    p.setXYZ(i, p.getX(i) - dent * .017, p.getY(i) + dent * .023, p.getZ(i));
  }
  brasswork.add(body, "#edaf51", 0, 0, 0);
  brasswork.add(ring(.024, .008), brass, 0, .081, 0);
  brasswork.add(ring(.049, .006).rotateX(Math.PI / 2), gold, 0, .023, 0);
  brasswork.add(ring(.058, .005).rotateX(Math.PI / 2), "#388d94", 0, -.023, 0);
  brasswork.add(gem(.014, 1.5), pearl, 0, -.012, .059);
  brasswork.add(new THREE.SphereGeometry(.018, 8, 6), "#844523", 0, -.064, 0);
  const bell = brasswork.mesh();
  const echo = batch();
  for (const angle of [-.64, Math.PI - .64])
    echo.add(ring(.13, .006, 1.28).rotateZ(angle), gold, 0, 0, 0);
  const arcs = echo.mesh(false);
  arcs.material.transparent = true; arcs.material.depthWrite = false;
  root.add(bell, arcs);
  return { root, u: .4375, v: .5625, pose(page, age, line, still, figure, sign) {
    const lift = still ? 1 : smooth(age, 0, .64);
    const shake = page === 3 && !still ? Math.sin(line * 15) * Math.exp(-2.9 * line) : 0;
    const ringing = page === 3 ? (still ? .28 : line) : 2;
    figure.keepsake!.raised = page < 5;
    if (!still) figure.tilt = sign * shake * .052;
    bell.visible = page < 5;
    bell.scale.setScalar(.66 + .34 * lift);
    bell.position.set(.002 - .04 * shake, -.086 + lift * .164 + .026 * Math.abs(shake), .002);
    bell.rotation.set(-.12 - .48 * Math.abs(shake), -.23, -.09 - .87 * shake);
    arcs.visible = ringing < 1.22;
    arcs.position.copy(bell.position);
    arcs.scale.setScalar(.85 + 1.38 * ringing);
    arcs.material.opacity = .93 * (1 - smooth(ringing, .05, 1.22));
  } };
}
