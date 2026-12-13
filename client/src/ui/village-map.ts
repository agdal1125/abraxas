import village from "../../../content/world/village.json";
import type { Vec2 } from "../core/world/types";
import "./village-map.css";

type Prop = Vec2 & { asset: string };
type MapSource = {
  bounds: { outer: Vec2[]; holes: Vec2[][]; bridges: { points: Vec2[] }[] };
  zones: Record<string, Vec2>;
  paths: { width: number; points: Vec2[] }[];
  props: Prop[];
};

export type ZoneId = "plaza" | "bakery" | "library" | "smithy" | "lake" | "entrance" | "gate";
export type MapPoint = { x: number; y: number };
export type VillageMapScene = {
  viewBox: string;
  land: string;
  roads: { d: string; width: number }[];
  bridges: string[];
  buildings: MapPoint[];
  trees: MapPoint[];
  zones: (MapPoint & { id: ZoneId })[];
};
export type VillageMapMarkers = { player: Vec2; targets: Vec2[] };

const SVG_NS = "http://www.w3.org/2000/svg";
const ZONE_IDS: ZoneId[] = ["plaza", "bakery", "library", "smithy", "lake", "entrance", "gate"];
const BUILDINGS = new Set(["bakery", "library", "smithy", "entrance-house", "plaza-hall", "lake-pavilion", "festival-stage", "memory-gate"]);
// The village camera looks down at 35 degrees from the +x+z corner, so the map keeps the directions the player sees.
const FORESHORTEN = Math.sin(35 * Math.PI / 180);
const MARGIN = 1;

export function toMapPoint({ x, z }: Vec2): MapPoint {
  return { x: (x - z) / Math.SQRT2, y: (x + z) / Math.SQRT2 * FORESHORTEN };
}

const line = (points: Vec2[]) => points.map((point, index) => { const { x, y } = toMapPoint(point); return `${index ? "L" : "M"}${x.toFixed(2)} ${y.toFixed(2)}`; }).join("");
const ring = (points: Vec2[]) => `${line(points)}Z`;
const byDepth = (a: MapPoint, b: MapPoint) => a.y - b.y;

// Consecutive road pieces are stored separately. Share a tangent at bends,
// but keep all forks and bridge landings exactly on the ground plan.
function chartRoads(paths: MapSource["paths"]): VillageMapScene["roads"] {
  const neighbours = new Map<string, Map<string, MapPoint>>();
  const point = (p: MapPoint) => `${p.x.toFixed(2)} ${p.y.toFixed(2)}`;
  const paths2d = paths.map(path => path.points.map(toMapPoint));
  for (const points of paths2d) for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!, b = points[i]!;
    for (const [from, to] of [[a, b], [b, a]] as const) {
      const k = point(from);
      if (!neighbours.has(k)) neighbours.set(k, new Map());
      neighbours.get(k)!.set(point(to), to);
    }
  }
  const handle = (a: MapPoint, b: MapPoint) => {
    const links = neighbours.get(point(a));
    if (links?.size !== 2) return point(a);
    const { x, y } = Array.from(links.values()).find(p => point(p) !== point(b))!;
    const s = Math.min(1 / 6, .45 / Math.max(.01, Math.hypot(b.x - x, b.y - y)));
    return point({ x: a.x + (b.x - x) * s, y: a.y + (b.y - y) * s });
  };
  return paths2d.map((points, index) => ({
    width: paths[index]!.width,
    d: points.map((p, i) => i === 0 ? "M" + point(p)
      : `C${handle(points[i - 1]!, p)} ${handle(p, points[i - 1]!)} ${point(p)}`).join(""),
  }));
}

export function villageMapScene(map: MapSource = village as MapSource): VillageMapScene {
  const coast = map.bounds.outer.map(toMapPoint);
  const left = Math.min(...coast.map(point => point.x)) - MARGIN, top = Math.min(...coast.map(point => point.y)) - MARGIN;
  const width = Math.max(...coast.map(point => point.x)) + MARGIN - left, height = Math.max(...coast.map(point => point.y)) + MARGIN - top;
  const placed = (matches: (asset: string) => boolean) => map.props.filter(prop => matches(prop.asset)).map(toMapPoint).sort(byDepth);
  return {
    viewBox: `${left.toFixed(2)} ${top.toFixed(2)} ${width.toFixed(2)} ${height.toFixed(2)}`,
    land: [map.bounds.outer, ...map.bounds.holes].map(ring).join(""),
    roads: chartRoads(map.paths),
    bridges: map.bounds.bridges.map(bridge => ring(bridge.points)),
    buildings: placed(asset => BUILDINGS.has(asset)),
    trees: placed(asset => asset.startsWith("tree-")),
    zones: ZONE_IDS.map(id => ({ id, ...toMapPoint(map.zones[id]!) })),
  };
}

// Chart units are shared with the roads and positions on the ground. Keep the
// label on the same side of each district unless a live pin needs that space.
const ANCHOR: Record<ZoneId, [number, number]> = {
  plaza: [-.6, -2.8], bakery: [11.85, -.92], library: [-10.25, -7.82],
  smithy: [9.34, 8.85], lake: [-12.5, 5.23], entrance: [-7.5, 9.35], gate: [11.1, -8.4],
};
type ChartLabel = MapPoint & { id: ZoneId; half: number; span: number };
export function chartLabels(scene: VillageMapScene, pins: MapPoint[], measure: (id: ZoneId) => number): ChartLabel[] {
  const [left, top, width, height] = scene.viewBox.split(" ").map(Number) as [number, number, number, number];
  const labels: ChartLabel[] = [];
  for (const zone of scene.zones) {
    const [cx, cy] = ANCHOR[zone.id];
    const span = Math.min(10.9, measure(zone.id)), half = (span + 2.55) / 2;
    let best = Infinity, x = cx, y = cy;
    // Try the authored site first, then look locally. Work in map units so
    // opening a different-sized screen does not rearrange the whole village.
    const check = (px: number, py: number) => {
      if (px - half < left + .3 || px + half > left + width - .3 || py < top + 1.3 || py > top + height - 1.3) return;
      const cost = (px - cx) ** 2 + (py - cy) ** 2;
      if (cost >= best) return;
      if (pins.some(p => Math.abs(px - p.x) < half + 1.1 && Math.abs(py - p.y) < 2.2)) return;
      if (labels.some(p => Math.abs(px - p.x) < half + p.half + .16 && Math.abs(py - p.y) < 2.25)) return;
      x = px; y = py; best = cost;
    };
    check(cx, cy);
    for (let i = 1; i <= 24 && (i * .5) ** 2 < best; i++) {
      for (let j = -i; j <= i; j++) for (const sign of [-1, 1]) {
        check(cx + j * .5, cy + sign * i * .5);
        check(cx + sign * i * .5, cy + j * .5);
      }
    }
    labels.push({ id: zone.id, x, y, half, span });
  }
  return labels;
}

function svg<K extends keyof SVGElementTagNameMap>(tag: K, attributes: Record<string, string | number>, className?: string): SVGElementTagNameMap[K] {
  const element = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
  if (className) element.setAttribute("class", className);
  return element;
}

// Targets are diamonds so they differ from the round player marker by shape, not colour alone.
export const diamondPath = ({ x, y }: MapPoint, half = 0.7) =>
  `M${x.toFixed(2)} ${(y - half).toFixed(2)}l${half} ${half}l${-half} ${half}l${-half} ${-half}Z`;

const dot = ({ x, y }: MapPoint, radius: number, className: string) => svg("circle", { cx: x.toFixed(2), cy: y.toFixed(2), r: radius }, className);

// Each mark also works without colour. Their silhouettes mirror the landmarks
// in the village: sun, flame, crystal, wheel, moon, shell and arch.
const CREST: Record<ZoneId, [string, string]> = {
  plaza: ["#ffda7a", "M8 1V3M8 13V15M1 8H3M13 8H15M3 3L4.6 4.6M11.4 11.4L13 13M3 13L4.6 11.4M11.4 4.6L13 3M8 4.6A3.4 3.4 0 1 0 8 11.4A3.4 3.4 0 1 0 8 4.6"],
  bakery: ["#ffb18a", "M7 1C9 6 3 6 3 10A5 5 0 0 0 13 10Q13 7 11.6 5L10 7Q10 3 7 1ZM8 10Q5 13 8 15Q11 13 8 10"],
  library: ["#c4bcff", "M8 1L13.5 7L8 15L2.5 7ZM2.5 7H13.5M8 1L6 7L8 15L10 7Z"],
  smithy: ["#8ee4d1", "M8 1V3M8 13V15M1 8H3M13 8H15M3 3L4.5 4.5M11.5 11.5L13 13M3 13L4.5 11.5M11.5 4.5L13 3M8 3A5 5 0 1 0 8 13A5 5 0 1 0 8 3M8 6.5A1.5 1.5 0 1 0 8 9.5A1.5 1.5 0 1 0 8 6.5"],
  lake: ["#a6e2ff", "M10 1A5.5 5.5 0 1 0 14 8A5.6 5.6 0 0 1 10 1ZM2 14H11M1 11H3"],
  entrance: ["#ffe3bd", "M8 1C5 1 2.8 7 2.8 10A5.2 5.2 0 0 0 13.2 10C13.2 7 11 1 8 1ZM3 8L6 9L8 6L10 9L13 8"],
  gate: ["#f4d4ff", "M2 15V7A6 6 0 0 1 14 7V15M5 15H1M15 15H11M8 4.5L9 7L11 8L9 9L8 12L7 9L5 8L7 7Z"],
};

function coast(root: SVGSVGElement, scene: VillageMapScene): void {
  const defs = svg("defs", {});
  const land = svg("linearGradient", { id: "chart-land", x1: 0, x2: .42, y1: 0, y2: 1 });
  for (const [offset, color] of ["#605e94", "#396779", "#355969"].entries())
    land.append(svg("stop", { offset: offset * .5, "stop-color": color }));
  defs.append(land);
  root.append(defs);
  const shore = (cls: string) => svg("path", { d: scene.land, "fill-rule": "evenodd" }, cls);
  // Distant stars in the sea sit behind the island and the lake.
  const stars = svg("g", { fill: "#f4dcaa" });
  for (let i = 1; i <= 135; i++) {
    const x = ((i * .754878) % 1 - .5) * 39, y = ((i * .56984) % 1 - .5) * 23;
    if (Math.hypot(x / 19, y / 11) < .93) continue;
    stars.append(dot({ x, y }, i % 4 === 1 ? .079 : .045, "map-spark"));
  }
  const compass = svg("g", { transform: "translate(-17.16 -9)" });
  compass.append(svg("circle", { r: .96, fill: "none", stroke: "#ac9bc1", "stroke-width": .045 }),
    svg("path", { fill: "#f7dba4", d: "M0 -1.53L.18 -.18L1.24 0L.18 .18L0 1.53L-.18 .18L-1.24 0L-.18 -.18Z" }));
  root.append(stars, compass, shore("map-surf"), shore("map-land"));
  // A single reflected moon in the lake, just below the bridge.
  root.append(svg("path", { d: "M-11.75 2.28A.68 .68 0 1 0 -10.99 3.32A.75 .75 0 0 1 -11.75 2.28", fill: "#f9e2af" }));
  for (const [i, point] of scene.trees.entries()) {
    const scale = .68 + (i % 4) * .09;
    root.append(svg("path", {
      d: "M0 -.72Q.84 .38 .1 .41L.05 .65H-.06L-.1 .41Q-.84 .38 0 -.72",
      transform: `translate(${point.x} ${point.y}) scale(${scale})`,
    }, "map-tree"));
  }
  for (const road of scene.roads) root.append(svg("path", { d: road.d, "stroke-width": road.width * .56 }, "map-road"));
  for (const d of scene.bridges) root.append(svg("path", { d }, "map-bridge"));
  for (const { x, y } of scene.buildings) root.append(svg("path", {
    d: "M-.48 .35V-.27L0 -.8L.48 -.27V.35ZM-.26 .35V.54H.26V.35M-.68 -.25L0 -.94L.68 -.25Z",
    transform: `translate(${x} ${y})`,
  }, "map-building"));
}

function nameplates(root: SVGSVGElement, scene: VillageMapScene, pins: MapPoint[], names: Record<ZoneId, string>): void {
  // Measure at a readable size, then fit the result to the SVG viewBox. No
  // screen layout read is needed when the map is opened or the phone turns.
  const ruler = document.createElement("canvas").getContext("2d");
  if (ruler) ruler.font = '700 120px "Pretendard Variable", system-ui, sans-serif';
  const labels = chartLabels(scene, pins, id => ruler ? ruler.measureText(names[id]).width / 100 : names[id].length * .84);
  const captions = svg("g", {});
  for (const [i, { x, y, id, span, half }] of labels.entries()) {
    const zone = scene.zones[i]!, [color, mark] = CREST[id];
    const a = x - half, b = x + half;
    const contact = Math.min(b - .6, Math.max(a + .6, zone.x));
    root.append(svg("path", { d: `M${zone.x} ${zone.y}L${contact} ${y}` }, "map-leader"), dot(zone, .165, "map-place"));
    const plate = svg("g", { transform: `translate(0 ${y})` });
    const text = svg("text", { x: a + 2.02, y: .42, textLength: span, lengthAdjust: "spacingAndGlyphs" }, "map-zone");
    text.textContent = names[id];
    plate.append(
      svg("path", { d: `M${a} -.64l.32 -.32H${b - .32}l.32 .32V.64l-.32 .32H${a + .32}l-.32 -.32Z` }, "map-caption"),
      svg("path", { d: mark, stroke: color, transform: `translate(${a + .28} -.7) scale(.0875)` }, "map-crest"), text,
    );
    captions.append(plate);
  }
  root.append(captions);
}

export function renderVillageMap(markers: VillageMapMarkers, label: string, zoneNames: Record<ZoneId, string>): SVGSVGElement {
  const scene = villageMapScene();
  const root = svg("svg", { viewBox: scene.viewBox, role: "img", "aria-label": label }, "map-picture");
  const player = toMapPoint(markers.player), targets = markers.targets.map(toMapPoint);
  coast(root, scene);
  nameplates(root, scene, [player, ...targets], zoneNames);
  for (const point of targets) {
    const shared = Math.hypot(point.x - player.x, point.y - player.y) < 1.3;
    const d = diamondPath(point, shared ? 1.08 : .82);
    root.append(svg("path", { d }, "map-pulse"), svg("path", { d }, "map-target"));
  }
  root.append(dot(player, .75, "map-here"), dot(player, .5, "map-player"));
  return root;
}

export function mapLegend(here: string, target: string): HTMLElement {
  const legend = document.createElement("ul");
  legend.className = "map-legend";
  for (const [text, className] of [[here, "is-player"], [target, "is-target"]] as const) {
    const entry = document.createElement("li");
    entry.textContent = text;
    entry.className = className;
    legend.append(entry);
  }
  return legend;
}
