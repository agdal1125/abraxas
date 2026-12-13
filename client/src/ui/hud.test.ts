import { expect, it } from "vitest";
import { directionPoint, objectiveKey } from "./hud";
import { Game } from "./game";
import { vi } from "vitest";

it("keeps the arrow below notices and clear of corner buttons and the first movement hint", () => {
  for (const [width, height] of [[844, 390], [1688, 780], [640, 320]] as const) {
    for (const [x, y] of [[0, -900], [900, -800], [900, 0], [-900, 400], [0, 900]] as const) {
      const point = directionPoint(x, y, width, height, 86)!;
      expect(point.top).toBeGreaterThanOrEqual(110);
      expect(point.top).toBeLessThanOrEqual(height - 92);
      expect(point.left).toBeGreaterThanOrEqual(84);
      expect(point.left).toBeLessThanOrEqual(width - 84);
    }
  }
  expect(directionPoint(0, -800, 640, 320, 105)).toBeNull();
});

it("selects the objective for each exploration stage", () => {
  expect(objectiveKey("hub", "character")).toBe("hub");
  expect(objectiveKey("ep_lumi", "character")).toBe("character");
  expect(objectiveKey("ep_lumi", "quest")).toBe("quest");
  expect(objectiveKey("ep_lumi", "return")).toBe("return");
  expect(objectiveKey("interlude_1", "character")).toBe("interlude");
  expect(objectiveKey("festival", "character")).toBe("festival");
  expect(objectiveKey("gate", "character")).toBe("gate");
});

it("shows the idle villager's name and returns to exploration", () => {
  const game = Object.create(Game.prototype) as any;
  game.state = { lang: "ko", playId: "play", log: [], completed: [], segment: "hub" };
  game.village = { focusSpeaker: vi.fn() };
  game.world = vi.fn();
  game.panel = vi.fn();
  game.interact("s1j2");
  expect(game.panel.mock.calls[0][3]).toBe("s1j2");
  expect(game.panel.mock.calls[0][0]).toBe("지금은 다른 곳을 살펴보자.");
  expect(game.village.focusSpeaker).toHaveBeenCalledWith("s1j2");
  game.panel.mock.calls[0][1][0][1]();
  expect(game.world).toHaveBeenCalledOnce();
});


it("respects a wrapped bottom hint and newly arrived toast on every animation frame", () => {
  for (let i = 0; i < 48; i++) {
    const angle = Math.PI * i / 24;
    const p = directionPoint(Math.cos(angle) * 900, Math.sin(angle) * 900, 844, 390, 116, 277, { angle: -1.6, elapsed: 12 })!;
    expect(p.top).toBeGreaterThanOrEqual(140 - 1e-6);
    expect(p.top).toBeLessThanOrEqual(253 + 1e-6);
    expect(p.left).toBeGreaterThanOrEqual(84 - 1e-6);
    expect(p.left).toBeLessThanOrEqual(760 + 1e-6);
  }
  expect(directionPoint(0, 900, 844, 390, 86, 277)?.top).toBeCloseTo(253);
  expect(directionPoint(0, 900, 640, 320, 86, 219)).toBeNull();
});

it("follows the short arc at the left edge without moving across the character", () => {
  const start = Math.PI - .1;
  const p = directionPoint(-900, -90, 844, 390, 64, 390, { angle: start, elapsed: 16 })!;
  expect(p.left).toBeCloseTo(84);
  expect(p.angle).toBeGreaterThan(start);
  expect(p.angle).toBeLessThan(Math.PI);
  expect(directionPoint(-900, -90, 844, 390, 64)?.angle).toBeCloseTo(Math.atan2(-90, -900));
});
