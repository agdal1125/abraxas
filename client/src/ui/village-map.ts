import village from "../../../content/world/village.json";
import { clamp } from "../core/clamp";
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
  bounds: { left: number; top: number; right: number; bottom: number };
  land: string;
  roads: { d: string; width: number }[];
  bridges: string[];
  buildings: (MapPoint & { asset: string })[];
  trees: MapPoint[];
  zones: (MapPoint & { id: ZoneId })[];
};
export type VillageMapMarkers = { player: Vec2; targets: Vec2[] };

const SVG_NS = "http://www.w3.org/2000/svg";
const ZONE_IDS: ZoneId[] = ["smithy", "entrance", "plaza", "bakery", "library", "lake", "gate"];
const BUILDINGS = new Map([
  ["entrance-house", "M-.6 0V-.6H-.82Q-.19-.86 0-1.4Q.19-.86.82-.6H.6V0H.15V-.37H-.15V0Z"],
  ["memory-gate", "M-.81 0V-.68A.86.86 0 0 1-.19-1.51L0-1.8L.19-1.51A.86.86 0 0 1 .81-.68V0H.42V-.68A.42.42 0 0 0-.42-.68V0Z"],
  ["plaza-hall", "M-.81-.68L0-1.19L.81-.68H.62V-.16H.72V0H-.72V-.16H-.62V-.68ZM-.31-.62V-.19H.31V-.62Z"],
  ["library", "M-.78 0V-.63H-.91V-.8H-.59Q-.55-1.28-.14-1.37L0-1.68L.14-1.37Q.55-1.28.59-.8H.91V-.63H.78V0H.21V-.46H-.21V0Z"],
  ["bakery", "M-.69 0V-.55L-.9-.68Q-.79-1.26 0-1.26Q.29-1.26.49-1.12V-1.48H.82V-.77L.9-.68L.69-.55V0H.24V-.28A.24.24 0 0 0-.24-.28V0Z"],
  ["smithy", "M-.69 0V-.65L-.9-.71L-.28-1.21L0-1.74L.28-1.21L.45-1.08V-1.47H.8V-.79L.9-.71L.69-.65V0ZM-.28-.52A.28.28 0 1 0 .28-.52A.28.28 0 1 0-.28-.52Z"],
  ["lake-pavilion", "M-.88-.67Q-.25-1.06 0-1.46Q.25-1.06.88-.67H.57V-.15H.71V0H-.71V-.15H-.57V-.67ZM-.31-.67V-.16H.31V-.67Z"],
  ["festival-stage", "M-.9 0V-.23H-.7V-1.09L-.32-.85L0-1.44L.32-.85L.7-1.09V-.23H.9V0Z"],
]);
// The village camera looks down at 35 degrees from the +x+z corner, so the map keeps the directions the player sees.
const FORESHORTEN = Math.sin(35 * Math.PI / 180);
const MARGIN = 1;
// Bound the longer of the Korean and English map captions at the large font size.
const HALF_WIDTH: Record<ZoneId, number> = { plaza: 3.1, bakery: 3.6, library: 4, entrance: 3.2, smithy: 2.75, lake: 2.7, gate: 2.8 };
const LABEL_HALF_HEIGHT = 1.32, PIN_RADIUS = 1.1;
type MapLabel = MapPoint & { half: number };

// Prefer one line below the landmark, keeping the name next to its diamond.
const LABEL_OFFSETS = Array.from({ length: 17 }, (_, i) => i - 8)
  .flatMap(dx => [2.55, -2.55, 0, 1.3, -1.3, 3.2, -3.2, 3.9, -3.9, 5.2, -5.2]
    .map(dy => ({ dx, dy, distance: Math.hypot(dx, dy - 2.55) })))
  .sort((a, b) => a.distance - b.distance);

function labelPosition(zone: MapPoint & { id: ZoneId }, pins: MapPoint[], placed: MapLabel[], bounds: VillageMapScene["bounds"]): MapLabel {
  const half = HALF_WIDTH[zone.id];
  for (const { dx, dy } of LABEL_OFFSETS) {
    const x = zone.x + dx, y = zone.y + dy;
    if (x < bounds.left + half || x > bounds.right - half || y < bounds.top + LABEL_HALF_HEIGHT || y > bounds.bottom - LABEL_HALF_HEIGHT) continue;
    if (pins.some(pin => Math.abs(pin.x - x) < half + 2 && Math.abs(pin.y - y) < LABEL_HALF_HEIGHT + PIN_RADIUS)) continue;
    if (placed.some(p => Math.abs(p.x - x) < half + p.half && Math.abs(p.y - y) < 2 * LABEL_HALF_HEIGHT)) continue;
    return { x, y, half };
  }
  return { ...zone, half };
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
  const placed = (matches: (asset: string) => boolean) => map.props.filter(prop => matches(prop.asset)).map(prop => ({ ...toMapPoint(prop), asset: prop.asset })).sort(byDepth);
  return {
    viewBox: `${left.toFixed(2)} ${top.toFixed(2)} ${width.toFixed(2)} ${height.toFixed(2)}`,
    bounds: { left, right: left + width, top, bottom: top + height },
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
  root.append(svg("path", { d: scene.land, "fill-rule": "evenodd" }, "map-coast"));
  root.append(svg("path", { d: scene.land, "fill-rule": "evenodd" }, "map-land"));
  for (const road of scene.roads) root.append(svg("path", { d: road.d, "stroke-width": road.width }, "map-road"));
  for (const d of scene.bridges) root.append(svg("path", { d }, "map-bridge"));
  const player = toMapPoint(markers.player), targets = markers.targets.map(toMapPoint);
  const pins = [player, ...targets], placed: MapLabel[] = [];
  for (const zone of scene.zones) placed.push(labelPosition(zone, pins, placed, scene.bounds));
  const covered = (x: number, y: number, width: number, height: number) =>
    placed.some(p => Math.abs(p.x - x) < p.half + width && Math.abs(p.y - y) < LABEL_HALF_HEIGHT + height);
  for (const { x, y } of scene.trees) if (!covered(x, y, .55, .8)) root.append(svg("path", {
    transform: `translate(${x.toFixed(2)} ${y.toFixed(2)})`,
    d: "M0-.83L.38-.21H.23L.53.26L.08.34V.51H-.08V.34L-.53.26L-.23-.21H-.38Z",
  }, "map-tree"));
  for (const { x, y, asset } of scene.buildings) {
    if (covered(x, y - .74, .9, .85)) continue;
    const transform = `translate(${x.toFixed(2)} ${y.toFixed(2)})`;
    root.append(svg("path", { transform, d: BUILDINGS.get(asset)!, "fill-rule": "evenodd" }, `map-building is-${asset}`));
  }
  for (const [index, zone] of scene.zones.entries()) {
    const position = placed[index]!;
    const name = svg("text", { x: position.x.toFixed(2), y: position.y.toFixed(2), "dominant-baseline": "central" }, "map-zone");
    name.textContent = zoneNames[zone.id];
    root.append(name);
  }
  const near = (target: MapPoint) => Math.hypot(player.x - target.x, player.y - target.y) < 1.5;
  // At close range the circle frames the diamond. Both keep their exact map coordinates.
  root.append(dot(player, targets.some(near) ? .95 : .6, "map-player"));
  for (const target of targets) root.append(svg("path", { d: diamondPath(target, near(target) ? .55 : .7) }, "map-target"));
  if (onTarget && targets.length === 1) {
    // Keep the entire touch square inside the chart, even when the diamond sits on the coast.
    const { left, right, top, bottom } = scene.bounds, size = 8;
    const hit = svg("rect", {
      x: clamp(targets[0]!.x - size / 2, left, right - size),
      y: clamp(targets[0]!.y - size / 2, top, bottom - size),
      width: size, height: size,
    }, "map-target-hit");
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
