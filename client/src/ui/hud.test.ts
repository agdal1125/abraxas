import { expect, it } from "vitest";
import { directionPoint, guideTargets, objectiveKey } from "./hud";
import { Game } from "./game";
import { data, translations } from "../content";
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

it("keeps the table route beside the guardian blocking the path", () => {
  const point = directionPoint(110, -220, 740, 360, 91)!;
  expect(point.left).toBeGreaterThanOrEqual(482);
  expect(point.top).toBe(115);
  expect(point.angle).toBeCloseTo(Math.atan2(-155, -2));
});

it("points to the delivery destination until an item is set down", () => {
  expect(guideTargets(["lumi-board", "lumi-rest"])).toEqual(["lumi-board"]);
  expect(guideTargets(["lumi-rest"])).toEqual(["lumi-rest"]);
  expect(guideTargets(["lumi-rest"], true)).toEqual([]);
  expect(guideTargets(["A", "B", "C", "D"])).toEqual(["A", "B", "C", "D"]);
});

it("keeps background controls out of the map until it closes", () => {
  const elements = Array.from({ length: 6 }, () => ({ inert: false }));
  const [overlay, hudTop, mapButton, notesButton, settingsButton, direction] = elements;
  const game = Object.assign(Object.create(Game.prototype), {
    overlay, hudTop, mapButton, notesButton, settingsButton, direction,
    settingsMenu: { hidden: true }, state: { lang: "ko" }, exploring: true,
    controls: { setActive: vi.fn() }, village: { setEnabled: vi.fn() }, resumeAuto: vi.fn(),
  });
  const focus = vi.fn();
  game.setMenuOpen(true);
  expect(elements.every(el => el.inert)).toBe(true);
  expect(game.village.setEnabled).toHaveBeenCalledWith(false);
  expect(game.village.menuOpen).toBe(true);
  game.closeMenu({ focus });
  expect(elements.every(el => !el.inert)).toBe(true);
  expect(game.village.setEnabled).toHaveBeenLastCalledWith(true);
  expect(game.village.menuOpen).toBe(false);
  expect(focus).toHaveBeenCalledOnce();
});

it("only walks to the requested current goal while exploration is active", () => {
  const interactTarget = vi.fn();
  const game = Object.assign(Object.create(Game.prototype), {
    village: { interactTarget }, targets: ["lumi-board"], exploring: true, settingsMenu: { hidden: false },
  });
  game.visitGoal("lumi-board");
  game.settingsMenu.hidden = true;
  game.exploring = false;
  game.visitGoal("lumi-board");
  game.exploring = true;
  game.visitGoal("lumi-rest");
  expect(interactTarget).not.toHaveBeenCalled();
  game.visitGoal("lumi-board");
  expect(interactTarget).toHaveBeenCalledExactlyOnceWith("lumi-board");
});

it.each(["ko", "en"] as const)("shows only the chosen destination after a fork (%s)", lang => {
  vi.stubGlobal("document", { createElement: () => ({}) });
  try {
    for (const [npc, phase, choices, labels] of [
      ["or", "find_sand", ["or-map", "or-fisher"], [/지도|map/i, /물가 정령|shore sprite/i]],
      ["or", "finish", ["or-tools", "or-bell"], [/연장|tools/i, /종|bell/i]],
      ["echo", "search", ["echo-history-shelf", "echo-attic-door"], [/서가|shelf/i, /다락|attic/i]],
    ] as const) {
      const { objective, items } = translations(lang).residents[npc];
      for (const i of [0, 1] as const) {
        const goal = { textContent: "", append(line: HTMLElement) { this.textContent += "\n" + line.textContent; } };
        const game = Object.assign(Object.create(Game.prototype), { goal, targets: [choices[i]] });
        game.showErrandGoal(objective[phase], items, null);
        expect(goal.textContent).toContain(items[choices[i]]);
        expect(goal.textContent).not.toMatch(labels[i === 0 ? 1 : 0]);
      }
    }
  } finally { vi.unstubAllGlobals(); }
});

it("does not repeat an English destination already named in the goal", () => {
  const { objective, items } = translations("en").residents.lumi;
  const goal = { textContent: "", append: vi.fn() };
  const game = Object.assign(Object.create(Game.prototype), { goal, targets: ["lumi-stage-workbench"] });
  game.showErrandGoal(objective.material_delivery, items, null);
  expect(goal.textContent).toBe(objective.material_delivery);
  expect(goal.append).not.toHaveBeenCalled();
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

it.each([["A", "lumi"], ["B", "moka"], ["C", "echo"], ["D", "or"]] as const)("shows %s a separate line after the errand and after the festival until the first gate answer", (id, npc) => {
  const game = Object.assign(Object.create(Game.prototype), {
    state: { lang: "ko", completed: [npc], segment: "interlude_1", log: [] },
    village: { focusSpeaker: vi.fn() }, panel: vi.fn(), world: vi.fn(), command: vi.fn(),
  });
  game.interact(id);
  expect(game.panel.mock.calls[0][0]).toBe(translations("ko").ui.revisit[npc]);
  expect(game.panel.mock.calls[0][3]).toBe(id);
  game.state.lang = "en";
  game.reloadDialogue();
  expect(game.panel.mock.calls[1][0]).toBe(translations("en").ui.revisit[npc]);
  game.panel.mock.calls[1][1][0][1]();
  expect(game.world).toHaveBeenCalledOnce();
  game.snapshot = {};
  for (const segment of ["hub", "interlude_2", "interlude_3", "festival"]) {
    game.state.segment = segment;
    game.interact(id);
    const line = game.panel.mock.calls.at(-1)[0];
    expect(line).toBe(segment === "festival" ? translations("en").ui.idle : translations("en").ui.revisit[npc]);
  }
  game.state.segment = "gate";
  for (const companion of [npc, npc === "lumi" ? "echo" : "lumi"]) {
    game.state.festivalCompanion = companion;
    game.interact(id);
    expect(game.panel.mock.calls.at(-1)[0]).toBe(translations("en").ui.farewell[npc]);
  }
  game.state.lang = "ko";
  game.reloadDialogue();
  expect(game.panel.mock.calls.at(-1)[0]).toBe(translations("ko").ui.farewell[npc]);
  game.state.log.push({ id: data.tiebreakers[0]!.id, pick: "a" });
  game.interact(id);
  expect(game.panel.mock.calls.at(-1)[0]).toBe(translations("ko").ui.idle);
  expect(game.command).not.toHaveBeenCalled();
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
