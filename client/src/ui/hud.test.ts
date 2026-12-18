import { expect, it } from "vitest";
import { directionPoint, guideTargets, objectiveKey } from "./hud";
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
  expect(directionPoint(0, -800, 640, 320, 145)).toBeNull();
});

it("puts the guide alongside the player when a three-line objective crowds the top edge", () => {
  for (const [x, y] of [[-148, -201], [148, -201], [-230, -119], [0, -800]] as const) {
    const point = directionPoint(x, y, 740, 360, 113.45)!;
    expect(point.top).toBeCloseTo(137.45);
    expect(Math.abs(point.left - 370)).toBeGreaterThanOrEqual(110);
    expect(point.angle).toBeCloseTo(Math.atan2(y + 180 - point.top, x + 370 - point.left));
  }
});

it("points to the delivery destination until an item is set down", () => {
  expect(guideTargets(["lumi-board", "lumi-rest"])).toEqual(["lumi-board"]);
  expect(guideTargets(["lumi-rest"])).toEqual(["lumi-rest"]);
  expect(guideTargets(["A", "B", "C", "D"])).toEqual(["A", "B", "C", "D"]);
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
