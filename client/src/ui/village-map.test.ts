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
    const names = translations(lang).ui.map.zones as Record<string, string>;
    for (const zone of villageMapScene().zones) expect(names[zone.id], `${lang} ${zone.id}`).toBeTruthy();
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

function renderAttributes(input: VillageMapMarkers) {
  const markers: Record<string, string>[] = [];
  vi.stubGlobal("document", { createElementNS: () => ({
    attributes: {} as Record<string, string>,
    setAttribute(name: string, value: string) { this.attributes[name] = value; },
    append(child: { attributes: Record<string, string> }) { markers.push(child.attributes); },
  }) });
  onTestFinished(() => { vi.unstubAllGlobals(); });
  renderVillageMap(input, "Map", translations("en").ui.map.zones);
  return markers;
}

it("keeps names away from the player, guardian pins and other names near the plaza", () => {
  const player = { x: 1.9, z: 3.1 }, targets = [{ x: 0, z: 0 }, { x: 8, z: -3.46 }, { x: -11, z: -1.73 }, { x: 12, z: 6.93 }];
  const labels = renderAttributes({ player, targets }).filter(item => item.class === "map-zone");
  expect(labels).toHaveLength(7);
  for (const [i, label] of labels.entries()) {
    const x = Number(label.x), y = Number(label.y);
    for (const point of [player, ...targets].map(toMapPoint)) expect(Math.abs(x - point.x) > 5.6 || Math.abs(y - point.y) > 1.7).toBe(true);
    for (const other of labels.slice(0, i)) expect(Math.abs(x - Number(other.x)) > 9 || Math.abs(y - Number(other.y)) > 1.6).toBe(true);
  }
});

it("keeps the destination visible when the player stands on it", () => {
  const player = { x: 0, z: 0 };
  const markers = renderAttributes({ player, targets: [player] });
  expect(markers.at(-2)).toMatchObject({ class: "map-player", cx: "0.00", cy: "0.00" });
  expect(markers.at(-1)).toMatchObject({ class: "map-target", d: diamondPath({ x: 0, y: 0 }, .55) });
});

it("only makes the diamond actionable for one unambiguous target", () => {
  const clicks: (() => void)[] = [];
  vi.stubGlobal("document", { createElementNS: () => ({
    setAttribute() {}, append() {}, addEventListener(name: string, onClick: () => void) { if (name === "click") clicks.push(onClick); },
  }) });
  onTestFinished(() => { vi.unstubAllGlobals(); });
  const player = { x: 1, z: 1 }, visit = vi.fn(), labels = translations("ko").ui.map.zones;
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
