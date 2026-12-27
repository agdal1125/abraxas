// Emblems for the sixteen cosmic archetypes and the four ideal portraits, drawn from code as constellations.
// Every emblem shares one frame, one palette, three bright stars and the same figure size, so no archetype looks
// rarer, brighter or more finished than another. Nothing in an emblem spells an axis letter or a code.

export const ARCHETYPE_CODES = ["OHVG", "OHVC", "OHKG", "OHKC", "OLVG", "OLVC", "OLKG", "OLKC", "IHVG", "IHVC", "IHKG", "IHKC", "ILVG", "ILVC", "ILKG", "ILKC"] as const;
export const IDEAL_KEYS = ["shelter-mirror", "shelter-horizon", "spark-mirror", "spark-horizon"] as const;
export type ArchetypeCode = typeof ARCHETYPE_CODES[number];
export type IdealKey = typeof IDEAL_KEYS[number];
export type EmblemKey = ArchetypeCode | `ideal:${IdealKey}`;
export const EMBLEM_KEYS: readonly EmblemKey[] = [...ARCHETYPE_CODES, ...IDEAL_KEYS.map(key => `ideal:${key}` as const)];

/** One palette for every emblem: starlight lines and small stars, gold bright stars, a faint teal orbit. */
export const EMBLEM_COLORS = { line: "#F6F3FC", star: "#F6F3FC", bright: "#FFE082", brightEdge: "#C79A2E", orbit: "#7FD0D6", frame: "#C9A23F", glassTop: "#2C2352", glassBottom: "#17142B" } as const;

type Point = readonly [number, number];
/** A figure is a list of strokes; a stroke of one point is a lone star. `bright` names the three bright stars. */
type Figure = { strokes: readonly (readonly Point[])[]; bright: readonly Point[] };

// Figures are sketched on a 200 box and then scaled so every figure fills the same circle.
// Side views face the way the animal is usually drawn on a star chart; the poses differ so silhouettes stay apart.
const FIGURES: Record<ArchetypeCode | IdealKey, Figure> = {
  // Comet deer: standing, branching antlers, a comet tail.
  OHVG: { strokes: [[[150, 74], [138, 66], [124, 98], [74, 100], [58, 88], [40, 80]], [[138, 66], [132, 44], [120, 32]], [[132, 44], [146, 30]], [[138, 66], [156, 50]], [[124, 98], [120, 120], [126, 146]], [[74, 100], [80, 120], [70, 146]], [[120, 120], [80, 120]]], bright: [[124, 98], [146, 30], [40, 80]] },
  // Vernal fox: sitting, two pointed ears, a long tail sweeping up.
  OHVC: { strokes: [[[40, 74], [58, 40], [68, 56], [80, 40], [86, 68], [108, 108], [112, 140], [148, 136], [160, 106], [130, 116], [112, 140]], [[40, 74], [60, 86], [70, 112], [74, 142], [112, 140]]], bright: [[58, 40], [160, 106], [70, 112]] },
  // Sun lion: a front face inside a jagged sun mane.
  OHKG: { strokes: [[[100, 54], [136, 46], [154, 86], [144, 126], [100, 150], [56, 126], [46, 86], [64, 46], [100, 54]], [[84, 92], [100, 112], [116, 92]], [[100, 112], [100, 128]]], bright: [[84, 92], [116, 92], [100, 150]] },
  // Cloud sheep: a scalloped cloud body, a small head with a moon horn, two short legs.
  OHKC: { strokes: [[[60, 104], [68, 84], [90, 74], [112, 78], [132, 86], [144, 106], [132, 124], [68, 124], [60, 104]], [[60, 104], [46, 92], [36, 110], [56, 118], [68, 124]], [[68, 124], [72, 146]], [[132, 124], [128, 146]]], bright: [[68, 124], [112, 78], [144, 106]] },
  // Wind hawk: seen from below, wings spread wide, a fanned tail.
  OLVG: { strokes: [[[28, 84], [62, 72], [88, 90], [100, 82], [112, 90], [138, 72], [172, 84]], [[62, 72], [56, 100]], [[138, 72], [144, 100]], [[100, 82], [100, 64]], [[100, 82], [100, 122], [88, 146], [112, 146], [100, 122]]], bright: [[28, 84], [172, 84], [100, 82]] },
  // Astral moth: four wings around a long body, two antennae.
  OLVC: { strokes: [[[100, 92], [52, 62], [52, 98], [76, 128], [100, 112]], [[100, 92], [148, 62], [148, 98], [124, 128], [100, 112]],[[100, 138], [100, 112], [100, 92], [100, 76], [88, 58]], [[100, 76], [112, 58]]], bright: [[52, 62], [148, 62], [100, 76]] },
  // Golden ibex: stocky, a great horn sweeping back, a beard.
  OLKG: { strokes: [[[154, 82], [136, 64], [124, 100], [76, 102], [66, 92]], [[136, 64], [126, 40], [106, 30], [90, 42]], [[154, 82], [146, 98]], [[124, 100], [120, 122], [124, 144]], [[76, 102], [80, 122], [74, 144]], [[120, 122], [80, 122]]], bright: [[136, 64], [90, 42], [66, 92]] },
  // Shore crane: one leg down, the other tucked, neck held straight up.
  OLKC: { strokes: [[[158, 54], [138, 46], [126, 66], [118, 88], [90, 88], [62, 104], [104, 110], [118, 88]], [[138, 46], [128, 34]], [[104, 110], [100, 130], [100, 154], [112, 154]], [[100, 130], [84, 122]]], bright: [[138, 46], [62, 104], [100, 154]] },
  // Abyssal whale: a long arched body, a fluke, a starry spout.
  IHVG: { strokes: [[[40, 102], [60, 80], [100, 72], [138, 84], [160, 100], [176, 80], [178, 116], [160, 100]], [[40, 102], [60, 118], [110, 122], [160, 100]], [[60, 118], [74, 138]], [[60, 80], [56, 58], [44, 46]], [[56, 58], [68, 46]]], bright: [[56, 58], [100, 72], [176, 80]] },
  // Moon fawn: lying down, big ears, a crescent above.
  IHVC: { strokes: [[[56, 50], [66, 70], [78, 50]], [[66, 70], [48, 84], [64, 96]], [[66, 70], [80, 98], [128, 98], [148, 112], [160, 104]], [[148, 112], [140, 126], [74, 126], [80, 98]], [[112, 30], [126, 40], [128, 58]]], bright: [[66, 70], [126, 40], [160, 104]] },
  // Guardian bear: four-footed, a high shoulder hump, an ember star beside it.
  IHKG: { strokes: [[[158, 88], [138, 68], [126, 56]], [[138, 68], [108, 62], [76, 70], [52, 96], [56, 140], [72, 118], [118, 118], [126, 140], [140, 98], [158, 88]], [[100, 92]]], bright: [[138, 68], [100, 92], [52, 96]] },
  // Mirror swan: an S-curved neck, a raised tail, a waterline under it.
  IHKC: { strokes: [[[138, 50], [120, 42], [108, 58], [116, 80], [108, 98], [78, 92], [50, 80], [64, 112], [118, 114], [132, 102], [108, 98]], [[44, 130], [156, 130]]], bright: [[120, 42], [50, 80], [156, 130]] },
  // Star owl: front view, ear tufts, two wide eyes, a beak.
  ILVG: { strokes: [[[72, 46], [80, 72], [72, 112], [88, 146], [112, 146], [128, 112], [120, 72], [128, 46], [100, 62], [72, 46]], [[86, 84], [100, 98], [114, 84]]], bright: [[86, 84], [114, 84], [100, 62]] },
  // Galaxy egret: wading, a folded S neck, trailing plumes, two straight legs.
  ILVC: { strokes: [[[40, 66], [60, 58], [76, 72], [68, 92], [82, 106], [116, 94], [140, 106], [164, 126]], [[116, 94], [154, 88]], [[140, 106], [108, 118], [82, 106]], [[108, 118], [90, 160]], [[108, 118], [123, 160]]], bright: [[60, 58], [164, 126], [154, 88]] },
  // Bronze tortoise: a high domed shell with one scute line, a raised head, two legs.
  ILKG: { strokes: [[[50, 112], [62, 84], [90, 66], [120, 68], [146, 88], [152, 112], [50, 112]], [[62, 84], [100, 92], [146, 88]], [[152, 112], [166, 94], [178, 104]], [[50, 112], [58, 134]], [[152, 112], [142, 134]]], bright: [[100, 92], [166, 94], [90, 66]] },
  // Crystal lynx: walking, tufted ears, a short tail, a ruff under the cheek.
  ILKC: { strokes: [[[42, 76], [58, 42], [68, 60], [80, 44], [86, 80], [140, 84], [154, 70]], [[140, 84], [144, 108], [142, 140]], [[144, 108], [84, 106], [80, 140]], [[84, 106], [54, 94], [42, 76]]], bright: [[58, 42], [154, 70], [84, 106]] },

  // Ideal portraits: two stars (the walker and the one beside them) joined by a bond, held in an aura.
  // Shelter arches over the pair; spark rises from it. Mirror joins them in a lens; horizon lays them on one line.
  "shelter-mirror": { strokes: [[[40, 116], [56, 74], [100, 50], [144, 74], [160, 116]], [[70, 108], [100, 92], [130, 108], [100, 124], [70, 108]], [[100, 124], [100, 148]], [[84, 152], [100, 148], [116, 152]]], bright: [[70, 108], [130, 108], [100, 50]] },
  "shelter-horizon": { strokes: [[[40, 116], [56, 74], [100, 50], [144, 74], [160, 116]], [[28, 120], [40, 116], [70, 116], [130, 116], [160, 116], [172, 120]], [[100, 116], [100, 92]], [[70, 116], [100, 140], [130, 116]]], bright: [[70, 116], [130, 116], [100, 50]] },
  "spark-mirror": { strokes: [[[100, 84], [100, 34]], [[100, 84], [70, 52]], [[100, 84], [130, 52]], [[70, 112], [100, 96], [130, 112], [100, 128], [70, 112]], [[100, 96], [100, 84]], [[70, 112], [52, 138], [100, 150], [148, 138], [130, 112]]], bright: [[70, 112], [130, 112], [100, 34]] },
  "spark-horizon": { strokes: [[[100, 92], [100, 40]], [[100, 92], [72, 58], [60, 46]], [[100, 92], [128, 58], [140, 46]], [[28, 120], [70, 120], [100, 120], [130, 120], [172, 120]], [[100, 120], [100, 92]], [[70, 120], [86, 146], [114, 146], [130, 120]]], bright: [[70, 120], [130, 120], [100, 40]] },
};

export type EmblemShape = {
  sketch: { cx: number; cy: number; scale: number };
  nodes: { x: number; y: number; bright: boolean }[];
  edges: [number, number][];
  orbit: { rx: number; ry: number; angle: number; planet: number };
  dust: { x: number; y: number; r: number }[];
};

/** Every figure is scaled into this radius around the centre, so all emblems carry the same weight. */
export const FIGURE_RADIUS = 66;
const DUST = 14;

function hash(text: string): number {
  let value = 2166136261;
  for (const char of text) value = Math.imul(value ^ char.charCodeAt(0), 16777619) >>> 0;
  return value;
}
function random(seed: number): () => number {
  let state = seed || 1;
  return () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 2 ** 32);
}
const round = (value: number) => Math.round(value * 10) / 10;
const figureOf = (key: EmblemKey): Figure => FIGURES[(key.startsWith("ideal:") ? key.slice(6) : key) as ArchetypeCode | IdealKey];

/** Geometry of one emblem on a 200 box. The same key always gives the same shape. */
export function emblemShape(key: EmblemKey): EmblemShape {
  const figure = figureOf(key);
  if (!figure) throw new Error(`Unknown emblem ${key}`);
  const nodes: EmblemShape["nodes"] = [], edges: [number, number][] = [], index = new Map<string, number>();
  const nodeAt = ([x, y]: Point) => {
    const id = `${x},${y}`;
    if (!index.has(id)) { index.set(id, nodes.length); nodes.push({ x, y, bright: figure.bright.some(([bx, by]) => bx === x && by === y) }); }
    return index.get(id)!;
  };
  for (const stroke of figure.strokes) {
    stroke.forEach((point, i) => {
      const at = nodeAt(point);
      if (i === 0) return;
      const from = nodeAt(stroke[i - 1]!);
      if (from !== at && !edges.some(([a, b]) => (a === from && b === at) || (a === at && b === from))) edges.push([from, at]);
    });
  }
  // Centre the figure's bounding box and scale it so its farthest star sits on FIGURE_RADIUS.
  const xs = nodes.map(node => node.x), ys = nodes.map(node => node.y);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const reach = Math.max(...nodes.map(node => Math.hypot(node.x - cx, node.y - cy)));
  const scale = FIGURE_RADIUS / reach;
  for (const node of nodes) { node.x = round(100 + (node.x - cx) * scale); node.y = round(100 + (node.y - cy) * scale); }

  const next = random(hash(key));
  const orbit = { rx: 80, ry: 24, angle: round((next() * 2 - 1) * 24), planet: round(next() * 360) };
  const dust = Array.from({ length: DUST }, () => {
    const angle = next() * Math.PI * 2, distance = 24 + next() * 58;
    return { x: round(100 + Math.cos(angle) * distance), y: round(100 + Math.sin(angle) * distance), r: round(.7 + next() * .9) };
  });
  return { nodes, edges, orbit, dust, sketch: { cx, cy, scale } };
}

/** Four-point crystal star used for bright stars and the frame's cardinal stars. */
function sparkle(x: number, y: number, r: number): string {
  const w = r * .3;
  return `M${round(x)} ${round(y - r)}L${round(x + w)} ${round(y - w)}L${round(x + r)} ${round(y)}L${round(x + w)} ${round(y + w)}L${round(x)} ${round(y + r)}L${round(x - w)} ${round(y + w)}L${round(x - r)} ${round(y)}L${round(x - w)} ${round(y - w)}Z`;
}
const FRAME_STARS: Point[] = [[100, 4], [196, 100], [100, 196], [4, 100]];

/**
 * SVG markup for an emblem on a transparent background. Elements carry classes the result screen animates:
 * `em-frame`, `em-orbit`, `em-line` (pathLength 1 for a stroke draw), `em-star`/`em-bright` with `--i` for stagger, `em-dust`.
 */
export function emblemSvg(key: EmblemKey, label = ""): string {
  const { nodes, edges, orbit, dust } = emblemShape(key), C = EMBLEM_COLORS;
  const planet = (orbit.planet * Math.PI) / 180;
  const ticks = Array.from({ length: 12 }, (_, i) => { const a = (i * Math.PI) / 6, r0 = i % 3 ? 90 : 86; return `M${round(100 + Math.sin(a) * r0)} ${round(100 - Math.cos(a) * r0)}L${round(100 + Math.sin(a) * 94)} ${round(100 - Math.cos(a) * 94)}`; }).join("");
  const parts = [
    `<g class="em-frame" fill="none" stroke="${C.frame}"><circle cx="100" cy="100" r="96" stroke-width="1.6"/><circle cx="100" cy="100" r="82" stroke-width=".8" stroke-dasharray="1 5" stroke-linecap="round"/><path d="${ticks}" stroke-width="1.2"/></g>`,
    `<g class="em-frame">${FRAME_STARS.map(([x, y]) => `<path d="${sparkle(x, y, 6)}" fill="${C.bright}"/>`).join("")}</g>`,
    `<g class="em-orbit" transform="rotate(${orbit.angle} 100 100)"><ellipse cx="100" cy="100" rx="${orbit.rx}" ry="${orbit.ry}" fill="none" stroke="${C.orbit}" stroke-opacity=".55" stroke-width=".9"/><circle cx="${round(100 + Math.cos(planet) * orbit.rx)}" cy="${round(100 + Math.sin(planet) * orbit.ry)}" r="2.6" fill="${C.orbit}"/></g>`,
    `<g class="em-dusts" fill="${C.star}">${dust.map((d, i) => `<circle class="em-dust" style="--i:${i}" cx="${d.x}" cy="${d.y}" r="${d.r}"/>`).join("")}</g>`,
    `<g class="em-lines" stroke="${C.line}" stroke-opacity=".82" stroke-width="1.7" stroke-linecap="round">${edges.map(([a, b], i) => `<path class="em-line" style="--i:${i}" pathLength="1" d="M${nodes[a]!.x} ${nodes[a]!.y}L${nodes[b]!.x} ${nodes[b]!.y}"/>`).join("")}</g>`,
    `<g class="em-stars">${nodes.map((node, i) => node.bright
      ? `<g class="em-bright" style="--i:${i}"><circle cx="${node.x}" cy="${node.y}" r="7.5" fill="${C.bright}" fill-opacity=".22"/><path d="${sparkle(node.x, node.y, 8)}" fill="${C.bright}" stroke="${C.brightEdge}" stroke-width=".6"/></g>`
      : `<circle class="em-star" style="--i:${i}" cx="${node.x}" cy="${node.y}" r="2.6" fill="${C.star}"/>`).join("")}</g>`,
  ];
  const title = label ? `<title>${label.replace(/[<&>]/g, char => `&#${char.charCodeAt(0)};`)}</title>` : "";
  return `<svg class="emblem" viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg" role="${label ? "img" : "presentation"}"${label ? "" : ` aria-hidden="true"`}>${title}${parts.join("")}</svg>`;
}

/** Draws an emblem on a canvas, centred on (cx, cy) and `size` pixels across, in the same palette as the SVG. */
export function drawEmblem(ctx: CanvasRenderingContext2D, key: EmblemKey, cx: number, cy: number, size: number): void {
  const { nodes, edges, orbit, dust } = emblemShape(key), C = EMBLEM_COLORS, k = size / 200;
  const X = (x: number) => cx + (x - 100) * k, Y = (y: number) => cy + (y - 100) * k;
  const star = (x: number, y: number, r: number) => {
    const w = r * .3; ctx.beginPath();
    ctx.moveTo(X(x), Y(y - r)); ctx.lineTo(X(x + w), Y(y - w)); ctx.lineTo(X(x + r), Y(y)); ctx.lineTo(X(x + w), Y(y + w));
    ctx.lineTo(X(x), Y(y + r)); ctx.lineTo(X(x - w), Y(y + w)); ctx.lineTo(X(x - r), Y(y)); ctx.lineTo(X(x - w), Y(y - w)); ctx.closePath();
  };
  ctx.save();
  ctx.lineCap = "round";
  ctx.strokeStyle = C.frame; ctx.lineWidth = 1.6 * k;
  ctx.beginPath(); ctx.arc(cx, cy, 96 * k, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = 1.2 * k; ctx.beginPath();
  for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6, r0 = i % 3 ? 90 : 86; ctx.moveTo(X(100 + Math.sin(a) * r0), Y(100 - Math.cos(a) * r0)); ctx.lineTo(X(100 + Math.sin(a) * 94), Y(100 - Math.cos(a) * 94)); }
  ctx.stroke();
  ctx.fillStyle = C.frame;
  for (let i = 0; i < 72; i++) { const a = (i * Math.PI) / 36; ctx.beginPath(); ctx.arc(X(100 + Math.cos(a) * 82), Y(100 + Math.sin(a) * 82), .5 * k, 0, Math.PI * 2); ctx.fill(); }
  ctx.fillStyle = C.bright;
  for (const [x, y] of FRAME_STARS) { star(x, y, 6); ctx.fill(); }

  ctx.save();
  ctx.translate(cx, cy); ctx.rotate((orbit.angle * Math.PI) / 180);
  ctx.globalAlpha = .55; ctx.strokeStyle = C.orbit; ctx.lineWidth = .9 * k;
  ctx.beginPath(); ctx.ellipse(0, 0, orbit.rx * k, orbit.ry * k, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.globalAlpha = 1; ctx.fillStyle = C.orbit;
  const planet = (orbit.planet * Math.PI) / 180;
  ctx.beginPath(); ctx.arc(Math.cos(planet) * orbit.rx * k, Math.sin(planet) * orbit.ry * k, 2.6 * k, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  ctx.fillStyle = C.star;
  for (const d of dust) { ctx.globalAlpha = .75; ctx.beginPath(); ctx.arc(X(d.x), Y(d.y), d.r * k, 0, Math.PI * 2); ctx.fill(); }
  ctx.globalAlpha = .82; ctx.strokeStyle = C.line; ctx.lineWidth = 1.7 * k;
  ctx.beginPath();
  for (const [a, b] of edges) { ctx.moveTo(X(nodes[a]!.x), Y(nodes[a]!.y)); ctx.lineTo(X(nodes[b]!.x), Y(nodes[b]!.y)); }
  ctx.stroke();
  ctx.globalAlpha = 1;
  for (const node of nodes) {
    if (!node.bright) { ctx.fillStyle = C.star; ctx.beginPath(); ctx.arc(X(node.x), Y(node.y), 2.6 * k, 0, Math.PI * 2); ctx.fill(); continue; }
    ctx.globalAlpha = .22; ctx.fillStyle = C.bright; ctx.beginPath(); ctx.arc(X(node.x), Y(node.y), 7.5 * k, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
    star(node.x, node.y, 8); ctx.fillStyle = C.bright; ctx.fill(); ctx.strokeStyle = C.brightEdge; ctx.lineWidth = .6 * k; ctx.stroke();
  }
  ctx.restore();
}

/** Emblem key for an archetype code from a result, or null when the code is not one of the sixteen. */
export function archetypeEmblem(code: string): ArchetypeCode | null {
  return (ARCHETYPE_CODES as readonly string[]).includes(code) ? code as ArchetypeCode : null;
}
