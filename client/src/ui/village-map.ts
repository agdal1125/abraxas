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
  labelBounds: { left: number; top: number; right: number; bottom: number };
  land: string;
  roads: { d: string; width: number }[];
  bridges: string[];
  buildings: MapPoint[];
  trees: MapPoint[];
  zones: (MapPoint & { id: ZoneId })[];
};
export type VillageMapMarkers = { player: Vec2; targets: Vec2[] };

const SVG_NS = "http://www.w3.org/2000/svg";
const ZONE_IDS: ZoneId[] = ["plaza", "bakery", "library", "entrance", "smithy", "lake", "gate"];
const BUILDINGS = new Set(["bakery", "library", "smithy", "entrance-house", "plaza-hall", "lake-pavilion", "festival-stage", "memory-gate"]);
// The village camera looks down at 35 degrees from the +x+z corner, so the map keeps the directions the player sees.
const FORESHORTEN = Math.sin(35 * Math.PI / 180);
const MARGIN = 1;
// Use one box for both languages so switching language never moves a place name.
// In SVG units the widest English name spans 8.9, plus a .3 stroke.
const LABEL_HALF_WIDTH = 4.7, LABEL_HALF_HEIGHT = .88, PIN_RADIUS = 1.1;
function labelPosition(zone: MapPoint, pins: MapPoint[], placed: MapPoint[], bounds: VillageMapScene["labelBounds"]): MapPoint {
  for (const dx of [0, -3, 3, -6, 6]) for (const dy of [2, -2, 3, -3, 0, 4, -4]) {
    const x = zone.x + dx, y = zone.y + dy;
    if (x < bounds.left || x > bounds.right || y < bounds.top || y > bounds.bottom) continue;
    if (pins.some(pin => Math.abs(pin.x - x) < LABEL_HALF_WIDTH + PIN_RADIUS && Math.abs(pin.y - y) < LABEL_HALF_HEIGHT + PIN_RADIUS)) continue;
    if (placed.some(p => Math.abs(p.x - x) < 2 * LABEL_HALF_WIDTH && Math.abs(p.y - y) < 2 * LABEL_HALF_HEIGHT)) continue;
    return { x, y };
  }
  return zone;
}

export function toMapPoint({ x, z }: Vec2): MapPoint {
  return { x: (x - z) / Math.SQRT2, y: (x + z) / Math.SQRT2 * FORESHORTEN };
}

const line = (points: Vec2[]) => points.map((point, index) => { const { x, y } = toMapPoint(point); return `${index ? "L" : "M"}${x.toFixed(2)} ${y.toFixed(2)}`; }).join("");
const ring = (points: Vec2[]) => `${line(points)}Z`;
const byDepth = (a: MapPoint, b: MapPoint) => a.y - b.y;

export function villageMapScene(map: MapSource = village as MapSource): VillageMapScene {
  const coast = map.bounds.outer.map(toMapPoint);
  const left = Math.min(...coast.map(point => point.x)) - MARGIN, top = Math.min(...coast.map(point => point.y)) - MARGIN;
  const width = Math.max(...coast.map(point => point.x)) + MARGIN - left, height = Math.max(...coast.map(point => point.y)) + MARGIN - top;
  const placed = (matches: (asset: string) => boolean) => map.props.filter(prop => matches(prop.asset)).map(toMapPoint).sort(byDepth);
  return {
    viewBox: `${left.toFixed(2)} ${top.toFixed(2)} ${width.toFixed(2)} ${height.toFixed(2)}`,
    labelBounds: { left: left + LABEL_HALF_WIDTH, right: left + width - LABEL_HALF_WIDTH, top: top + LABEL_HALF_HEIGHT, bottom: top + height - LABEL_HALF_HEIGHT },
    land: [map.bounds.outer, ...map.bounds.holes].map(ring).join(""),
    roads: map.paths.map(path => ({ d: line(path.points), width: path.width })),
    bridges: map.bounds.bridges.map(bridge => ring(bridge.points)),
    buildings: placed(asset => BUILDINGS.has(asset)),
    trees: placed(asset => asset.startsWith("tree-")),
    zones: ZONE_IDS.map(id => ({ id, ...toMapPoint(map.zones[id]!) })),
  };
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

export function renderVillageMap(markers: VillageMapMarkers, label: string, zoneNames: Record<ZoneId, string>, onTarget?: () => void): SVGSVGElement {
  const scene = villageMapScene();
  const root = svg("svg", { viewBox: scene.viewBox, role: "img", "aria-label": label }, "map-picture");
  root.append(svg("path", { d: scene.land, "fill-rule": "evenodd" }, "map-land"));
  for (const road of scene.roads) root.append(svg("path", { d: road.d, "stroke-width": road.width }, "map-road"));
  for (const d of scene.bridges) root.append(svg("path", { d }, "map-bridge"));
  for (const tree of scene.trees) root.append(dot(tree, .42, "map-tree"));
  for (const { x, y } of scene.buildings) root.append(svg("path", { d: `M${(x - .6).toFixed(2)} ${y.toFixed(2)}v-.55l.6-.5l.6.5v.55Z` }, "map-building"));
  const player = toMapPoint(markers.player), targets = markers.targets.map(toMapPoint);
  const pins = [player, ...targets], placed: MapPoint[] = [];
  for (const zone of scene.zones) {
    const position = labelPosition(zone, pins, placed, scene.labelBounds);
    placed.push(position);
    const name = svg("text", { x: position.x.toFixed(2), y: position.y.toFixed(2), "dominant-baseline": "central" }, "map-zone");
    name.textContent = zoneNames[zone.id];
    root.append(name);
  }
  const near = (target: MapPoint) => Math.hypot(player.x - target.x, player.y - target.y) < 1.5;
  // At close range the circle frames the diamond. Both keep their exact map coordinates.
  root.append(dot(player, targets.some(near) ? .95 : .6, "map-player"));
  for (const target of targets) root.append(svg("path", { d: diamondPath(target, near(target) ? .55 : .7) }, "map-target"));
  if (onTarget && targets.length === 1) {
    // A single destination keeps a 48px touch target down to the 480px landscape layout.
    const hit = dot(targets[0]!, 3.75, "map-target-hit");
    hit.addEventListener("click", onTarget);
    root.append(hit);
  }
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
