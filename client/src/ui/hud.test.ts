import { expect, it } from "vitest";
import { directionPoint, errandStages, guideTargets, objectiveKey } from "./hud";
import lumi from "../../../content/quests/lumi-errand.json";
import moka from "../../../content/quests/moka-errand.json";
import echo from "../../../content/quests/echo-errand.json";
import or from "../../../content/quests/or-errand.json";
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
  }
});

it("puts the gate above the festival circle when there is room between the toolbars", () => {
  const gap = { left: 233, right: 404, top: 12, busy: false, gate: true };
  const point = directionPoint(350, -800, 568, 320, 86, gap)!;
  expect(point.left - 82).toBeGreaterThan(gap.left);
  expect(point.left + 82).toBeLessThan(gap.right);
  expect(point.top).toBe(36);
  expect(point.format).toBe("full");
});

it("keeps the 48px gate arrow between the two toolbars on small phones", () => {
  for (const [width, start, end] of [[480, 249, 316], [568, 249, 404], [480, 244, 300]] as const) {
    const point = directionPoint(350, -800, width, 270, 86, { left: start, right: end, top: 12, busy: false, gate: true })!;
    const icon = end - start < 100;
    expect(point.format).toBe(icon ? "icon" : "short");
    const halfWidth = icon ? 24 : 46;
    expect(point.left - halfWidth).toBeGreaterThanOrEqual(start + 4);
    expect(point.left + halfWidth).toBeLessThanOrEqual(end - 4);
    expect(point.top).toBe(36);
  }
});

it("keeps the gate guide outside the festival circle and within narrow screens", () => {
  for (const width of [568, 740, 844]) {
    const point = directionPoint(14, -510, width, 360, 86, { left: 200, right: width - 164, top: 12, busy: true, gate: true })!;
    expect(point.left - width / 2).toBeGreaterThanOrEqual(200);
    expect(point.left).toBeLessThanOrEqual(width - 84);
  }
});

it("moves a covered prop guide clear of both the book button and the destination", () => {
  const gap = { left: 204, right: 576, top: 8, busy: false, gate: false };
  for (const [x, y] of [[572, 55], [381, -11], [148, 32]] as const) {
    const p = directionPoint(x - 370, y - 180, 740, 360, 91, gap)!;
    const half = p.format === "icon" ? 24 : 82;
    expect(p.left - half).toBeGreaterThan(gap.left);
    expect(p.left + half).toBeLessThan(gap.right);
    expect(Math.abs(p.left - x)).toBeGreaterThan(half + 24);
    expect(p.top).toBe(p.format === "full" ? 36 : 32);
    expect(p.format).not.toBe("short");
  }
});

it("keeps a covered goal clear as the toolbar shifts", () => {
  const gap = { left: 170, right: 576, top: 12, busy: false, gate: false, centerY: 112 };
  const point = directionPoint(572 - 370, 58 - 180, 740, 360, 91, gap)!;
  expect(point.format).toBe("icon");
  expect(point.left).toBe(572 - 68);
  expect(point.top).toBeCloseTo(110);
});

it("points below the notebook at the stone when only its marker would be hidden", () => {
  const gap = { left: 246, right: 316, top: 8, busy: false, gate: false, centerY: 80 };
  for (const x of [310, 394]) {
    const point = directionPoint(x - 240, 35 - 135, 480, 270, 80, gap)!;
    expect(point.format).toBe("icon");
    expect(point.left - 24 - gap.left).toBeGreaterThanOrEqual(8);
    expect(point.top - 24 - (gap.top + 48)).toBeGreaterThanOrEqual(8);
    expect(Math.abs(point.left - x)).toBeGreaterThanOrEqual(54);
    expect(Math.abs(point.left - x)).toBeLessThanOrEqual(68);
  }
});

it("points at the guardian beside a long goal when the counter hides the marker", () => {
  const hud = { left: 300, right: 316, top: 8, busy: false, gate: false, centerY: 119 };
  for (const target of [14, 174, 238, 263]) {
    const p = directionPoint(target - 240, 59 - 135, 480, 270, 80, hud)!;
    expect(p.format).toBe("icon");
    expect(p.top - 24).toBeGreaterThan(80);
    expect(p.left - 24).toBeGreaterThanOrEqual(8);
    expect(p.left + 24).toBeLessThanOrEqual(472);
    expect(p.left - target).toBeGreaterThanOrEqual(64);
  }
});

it("uses a 48px arrow below the corner tools when a long objective fills the top row", () => {
  const gap = { left: 300, right: 316, top: 8, busy: false, gate: false };
  for (const target of [10, 300, 460]) {
    const point = directionPoint(target - 240, -160, 480, 270, 101, gap)!;
    expect(point.format).toBe("icon");
    expect(point.left - 24).toBeGreaterThan(gap.left);
    expect(point.left + 24).toBeLessThan(480);
    expect(point.top - 24).toBeGreaterThan(gap.top + 48);
  }
});

it("keeps the pointer on screen when an objective fills the gap above a visible prop", () => {
  for (const width of [460, 480, 568, 740]) {
    const gap = { left: width - 166, right: width - 164, top: 8, busy: false, gate: false, centerY: 81 };
    for (let x = gap.right - 24; x < width; x += 4) {
      const point = directionPoint(x - width / 2, 36 - 135, width, 270, 90, gap)!;
      expect(point.left - 24).toBeGreaterThanOrEqual(gap.left + 8);
      expect(point.left + 24).toBeLessThanOrEqual(width - 8);
    }
  }
});

it("keeps the table route beside the guardian blocking the path", () => {
  const point = directionPoint(110, -220, 740, 360, 91)!;
  expect(point.left).toBeGreaterThanOrEqual(482);
  expect(point.top).toBe(115);
});

it("leaves room for four lines of large text or a tappable arrow below a tall goal", () => {
  const hud = { left: 280, right: 576, top: 8, busy: false, gate: false };
  const label = directionPoint(-490, -36, 740, 360, 135, hud)!;
  expect(label.top - 34).toBeGreaterThan(135);
  const arrow = directionPoint(-350, -27, 460, 270, 130, { ...hud, right: 296 })!;
  expect(arrow.format).toBe("icon");
  expect(arrow.left).toBeLessThan(100);
  expect(arrow.top - 24).toBeGreaterThan(130);
  expect(arrow.top + 24).toBeLessThan(210);
});

it("covers each active phase once and gives either final delivery the same progress", () => {
  for (const [npc, quest] of Object.entries({ lumi, moka, echo, or })) {
    const stages = errandStages[npc as keyof typeof errandStages];
    expect(stages.flat()).toEqual(Object.keys(quest.phases).filter(p => !["locked", "completed"].includes(p)));
    expect(stages.at(-1)).toEqual(["report"]);
    expect(stages.length).toBe(5);
  }
  expect(errandStages.or.find(group => group.includes("finish"))).toContain("bell_delivery");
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

it.each(["ko", "en"] as const)("keeps the guardian's name with the task without a third line (%s)", lang => {
  const { objective, items } = translations(lang).residents.echo;
  const goal = { textContent: "" };
  const game = Object.assign(Object.create(Game.prototype), { goal, targets: ["C"] });
  game.showErrandGoal(objective.choose_01, items, null);
  expect(goal.textContent).toBe(`${items.C} · ${objective.choose_01}`);
  game.showErrandGoal(objective.report, items, null);
  expect(goal.textContent).toBe(objective.report);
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
