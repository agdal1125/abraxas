import { expect, it } from "vitest";
import { translations } from "../content";
import { chartLabels, diamondPath, toMapPoint, villageMapScene } from "./village-map";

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

it("draws a target as a diamond centred on its point", () => {
  expect(diamondPath({ x: 10, y: 5 })).toBe("M10.00 4.30l0.7 0.7l-0.7 0.7l-0.7 -0.7Z");
});

it("keeps all seven names clear of the player, destinations and one another", () => {
  const scene = villageMapScene();
  const areas = scene.zones;
  // The first four marks are visible together in the courtyard. For an
  // errand we also check every named location paired with each guardian.
  const names = translations("en").ui.map.zones;
  const spans = Object.fromEntries(Object.entries(names).map(([id, name]) => [id, name.length * .65]));
  const [left, top, width, height] = scene.viewBox.split(" ").map(Number) as [number, number, number, number];
  for (const zone of areas) for (const shift of [-2.5, 0, 1.5, 2.5]) {
    const player = { x: zone.x + .18, y: zone.y + shift };
    for (const targets of [areas.slice(0, 4), ...areas.map(location => [location])]) {
      const pins = [player, ...targets];
      const labels = chartLabels(scene, pins, id => spans[id]!);
      expect(labels.map(label => label.id)).toEqual(areas.map(zone => zone.id));
      for (const [index, label] of labels.entries()) {
        const { x, y, half } = label;
        expect(x - half).toBeGreaterThan(left);
        expect(x + half).toBeLessThan(left + width);
        expect(y - 1).toBeGreaterThan(top);
        expect(y + 1).toBeLessThan(top + height);
        expect(pins.some(pin => Math.abs(pin.x - x) < half + 1 && Math.abs(pin.y - y) < 2)).toBe(false);
        expect(labels.slice(0, index).some(p => Math.abs(p.x - x) < half + p.half && Math.abs(p.y - y) < 2)).toBe(false);
      }
    }
  }
});

it("keeps the ink roads joined at their original endpoints and through three-way forks", () => {
  const origin = { x: 0, z: 0 };
  const elbow = { x: 1, z: 0 };
  const fork = { x: 1, z: 1 };
  const roads = [[origin, elbow], [elbow, fork], [fork, { x: 0, z: 1 }], [fork, { x: 2, z: 1 }]];
  const scene = villageMapScene({
    bounds: { outer: [origin, elbow, fork], holes: [], bridges: [] },
    zones: Object.fromEntries(villageMapScene().zones.map(({ id }) => [id, origin])),
    props: [], paths: roads.map(points => ({ points, width: .9 })),
  });
  const p = toMapPoint(fork), join = `${p.x.toFixed(2)} ${p.y.toFixed(2)}`;
  expect(scene.roads[1]!.d.endsWith(`${join} ${join}`)).toBe(true);
  for (const branch of scene.roads.slice(2)) expect(branch.d.startsWith(`M${join}C${join} `)).toBe(true);
});
