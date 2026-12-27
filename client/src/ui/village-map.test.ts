import { expect, it, onTestFinished, vi } from "vitest";
import { translations } from "../content";
import { diamondPath, renderVillageMap, toMapPoint, villageMapScene, type VillageMapMarkers } from "./village-map";

it("keeps the directions the player sees on the village screen", () => {
  const origin = toMapPoint({ x: 0, z: 0 });
  const screenRight = toMapPoint({ x: 1, z: -1 });
  const towardCamera = toMapPoint({ x: 1, z: 1 });
  expect(screenRight.x).toBeGreaterThan(origin.x);
  expect(screenRight.y).toBeCloseTo(origin.y);
  expect(towardCamera.y).toBeGreaterThan(origin.y);
  expect(towardCamera.x).toBeCloseTo(origin.x);
});

it("names every zone drawn on the map in both languages", () => {
  for (const lang of ["ko", "en"] as const) {
    const { labels, zones } = translations(lang).ui.map;
    const ids = villageMapScene().zones.map(zone => zone.id);
    expect(new Set(ids.map(id => labels[id])).size).toBe(ids.length);
    for (const id of ids) {
      expect(labels[id], `${lang} ${id}`).toBeTruthy();
      expect(zones[id]).toContain(labels[id]);
    }
  }
});

it("frames every labelled place inside the picture", () => {
  const scene = villageMapScene();
  const [left, top, width, height] = scene.viewBox.split(" ").map(Number) as [number, number, number, number];
  for (const zone of scene.zones) {
    expect(zone.x).toBeGreaterThan(left);
    expect(zone.x).toBeLessThan(left + width);
    expect(zone.y).toBeGreaterThan(top);
    expect(zone.y).toBeLessThan(top + height);
  }
});

function renderAttributes(input: VillageMapMarkers, onTarget?: () => void) {
  const markers: Record<string, string>[] = [];
  vi.stubGlobal("document", { createElementNS: () => ({
    attributes: {} as Record<string, string>,
    addEventListener() {},
    setAttribute(name: string, value: string) { this.attributes[name] = value; },
    append(child: { attributes: Record<string, string> }) { markers.push(child.attributes); },
  }) });
  onTestFinished(() => { vi.unstubAllGlobals(); });
  renderVillageMap(input, "Map", translations("en").ui.map.labels, onTarget);
  return markers;
}

it.each([{ x: 1.9, z: 3.1 }, { x: 12, z: 6.48 }, { x: 8, z: -4.2 }])("separates map labels and pins at $x, $z", player => {
  const targets = [{ x: 0, z: 0 }, { x: 8, z: -3.46 }, { x: -11, z: -1.73 }, { x: 12, z: 6.93 }];
  const labels = renderAttributes({ player, targets }).filter(item => item.class === "map-zone");
  expect(labels).toHaveLength(7);
  for (const [i, label] of labels.entries()) {
    const x = Number(label.x), y = Number(label.y);
    for (const point of [player, ...targets].map(toMapPoint)) expect(Math.abs(x - point.x) > 4.65 || Math.abs(y - point.y) > 2.4).toBe(true);
    for (const other of labels.slice(0, i)) expect(Math.abs(x - Number(other.x)) > 5.4 || Math.abs(y - Number(other.y)) > 2.6).toBe(true);
  }
});

it("leaves room beside the player on the shore when heading to the gate", () => {
  const player = { x: 6, z: 10.39 }, here = toMapPoint(player);
  const markers = renderAttributes({ player, targets: [{ x: -8, z: -13.86 }] });
  for (const label of markers.filter(item => item.class === "map-zone")) {
    expect(Math.abs(Number(label.x) - here.x) > 4.65 || Math.abs(Number(label.y) - here.y) > 2.4).toBe(true);
  }
});

it("keeps the destination visible when the player stands on it", () => {
  const player = { x: 0, z: 0 };
  const markers = renderAttributes({ player, targets: [player] });
  expect(markers.at(-2)).toMatchObject({ class: "map-player", cx: "0.00", cy: "0.00" });
  expect(markers.at(-1)).toMatchObject({ class: "map-target", d: diamondPath({ x: 0, y: 0 }, .55) });
});

it("keeps the gate touch target inside the map without shifting the diamond", () => {
  const gate = { x: -8, z: -13.86 };
  const markers = renderAttributes({ player: { x: 0, z: 0 }, targets: [gate] }, vi.fn());
  expect(markers.at(-2)?.d).toBe(diamondPath(toMapPoint(gate)));
  const hit = markers.at(-1)!;
  expect(hit.class).toBe("map-target-hit");
  const { top, bottom, left, right } = villageMapScene().bounds;
  const pixelScale = 238 / (right - left); // Map span at 460px in landscape.
  expect(Math.min(Number(hit.width), Number(hit.height)) * pixelScale).toBeGreaterThanOrEqual(48);
  expect(Number(hit.y)).toBeGreaterThanOrEqual(top);
  expect(Number(hit.y) + Number(hit.height)).toBeLessThanOrEqual(bottom);
  expect(Number(hit.x)).toBeGreaterThanOrEqual(left);
  expect(Number(hit.x) + Number(hit.width)).toBeLessThanOrEqual(right);
});

it("only makes the diamond actionable for one unambiguous target", () => {
  const clicks: (() => void)[] = [];
  vi.stubGlobal("document", { createElementNS: () => ({
    setAttribute() {}, append() {}, addEventListener(name: string, onClick: () => void) { if (name === "click") clicks.push(onClick); },
  }) });
  onTestFinished(() => { vi.unstubAllGlobals(); });
  const player = { x: 1, z: 1 }, visit = vi.fn(), labels = translations("ko").ui.map.labels;
  renderVillageMap({ player, targets: [] }, "Map", labels, visit);
  renderVillageMap({ player, targets: [player, { x: 2, z: 2 }] }, "Map", labels, visit);
  expect(clicks).toHaveLength(0);
  renderVillageMap({ player, targets: [player] }, "Map", labels, visit);
  expect(clicks).toHaveLength(1);
  clicks[0]!();
  expect(visit).toHaveBeenCalledOnce();
});

it("draws a target as a diamond centred on its point", () => {
  expect(diamondPath({ x: 10, y: 5 })).toBe("M10.00 4.30l0.7 0.7l-0.7 0.7l-0.7 -0.7Z");
});
