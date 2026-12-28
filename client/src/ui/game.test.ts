import { expect, onTestFinished, test, vi } from "vitest";
import { readFileSync } from "node:fs";
import { confirmCopy, Game } from "./game";
import type { MirrorView } from "./result-card";
import * as shareCard from "./share-card";
import * as narration from "./narration";
import * as cinematic from "./cinematic";
import * as intro from "./intro-hints";
import { sfx } from "./sfx";
import { configurePlayTransport } from "../net/plays";
import { clearPending, loadPending, savePending } from "../net/pending";
import fixture from "../../../content/quests/fixtures/lumi-errand.json";
import balanced from "../../../content/scoring/golden/balanced.json";
import type { PlaySnapshot } from "../core/play";
declare const __CONTENT_VERSION__: string;
import { Compiler } from "inkjs/full";
import { data, translations } from "../content";
import { keepMoment, momentPhoto } from "./moment-photo";
import { walkKnot } from "../core/reflection";
import { score } from "../core/scoring";

test.each(["pending", "failed"])("dialogue continues when font loading is %s", async status => {
  const ink = new Compiler("-> END\n=== scene ===\n바구니 밑도 살펴뒀어.\n-> END").Compile().ToJson() || "";
  const load = vi.fn(() => status === "pending" ? new Promise(() => {}) : Promise.reject(new Error("font unavailable")));
  vi.stubGlobal("document", { fonts: { load } });
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(ink)));
  const panel = vi.fn();
  const game = Object.assign(Object.create(Game.prototype), { state: { lang: "ko" }, token: 0, panel });
  try {
    void game.narrative("test", "scene");
    await vi.waitFor(() => expect(panel).toHaveBeenCalled(), { timeout: 1500 });
    expect(panel.mock.calls[0]![0]).toContain("살펴뒀어");
    expect(load).toHaveBeenCalledWith("400 17px 'Pretendard Variable'", ink);
  } finally { vi.unstubAllGlobals(); }
});

test("refits open choices when the player changes text size", () => {
  let size = "";
  vi.stubGlobal("localStorage", { setItem: vi.fn() });
  vi.stubGlobal("document", { documentElement: { style: { setProperty: (_: string, value: string) => { size = value; } } } });
  onTestFinished(() => { vi.unstubAllGlobals(); });
  const setChoicesTop = vi.fn();
  const game = Object.assign(Object.create(Game.prototype), {
    village: { setChoicesTop },
    choicesBox: { isConnected: true, getBoundingClientRect: () => ({ top: size === "20px" ? 44 : 63.5 }) },
  });
  game.setTextSize(true);
  game.setTextSize(false);
  expect(setChoicesTop.mock.calls).toEqual([[44], [63.5]]);
});

test("switching languages keeps the card, the walk and the unanswered question in sync", async () => {
  const source = (lang: string) => new Compiler(readFileSync(new URL(`../../../content/ink/${lang}/prologue.ink`, import.meta.url), "utf8")).Compile().ToJson()!;
  const ko = source("ko"), en = source("en");
  vi.stubGlobal("fetch", async (url: string) => new Response(url.includes("/ko/") ? ko : en));
  onTestFinished(() => { vi.unstubAllGlobals(); });
  const panel = vi.fn(), walkOpening = vi.fn(() => Promise.resolve());
  const game = Object.assign(Object.create(Game.prototype), {
    state: { lang: "ko", segment: "prologue", log: [] }, village: { walkOpening }, token: 0, panel,
  });
  const next = () => panel.mock.calls.at(-1)![1][0][1]();
  const opening = game.narrative("prologue", "demi_follow");
  await vi.waitFor(() => expect(panel).toHaveBeenCalled());
  next(); next();
  game.state.lang = "en";
  game.reloadDialogue();
  await vi.waitFor(() => expect(panel).toHaveBeenCalledTimes(4));
  expect(panel.mock.calls.at(-1)![0]).toContain("puppy");
  expect(walkOpening).toHaveBeenCalledTimes(1);
  next(); next();
  await opening;
  panel.mockClear();
  void game.narrative("prologue", "prologue_01", true);
  await vi.waitFor(() => expect(panel).toHaveBeenCalled());
  next();
  game.state.lang = "ko";
  game.reloadDialogue();
  await vi.waitFor(() => expect(panel).toHaveBeenCalledTimes(3));
  const [prompt, options] = panel.mock.calls.at(-1)!;
  expect(prompt).toContain("어디부터");
  expect(options.map((o: string[]) => o[2])).toEqual(["prologue_01", "prologue_01"]);
  expect(game.state.log).toHaveLength(0);
});

test("the egg follows the ending cards and never replays a beat on translation", async () => {
  vi.stubGlobal("document", { createElement: () => ({ append: vi.fn(), setAttribute: vi.fn() }) });
  vi.stubGlobal("fetch", async (url: string) => {
    const source = readFileSync(new URL(`../../../content/ink/${url.includes("/ko/") ? "ko" : "en"}/ending.ink`, import.meta.url), "utf8");
    return new Response(new Compiler(source).Compile().ToJson()!);
  });
  onTestFinished(() => { vi.unstubAllGlobals(); });
  const panel = vi.fn(), prepend = vi.fn();
  const game = Object.assign(Object.create(Game.prototype), {
    state: { lang: "ko" }, token: 0, panel, overlay: { prepend },
  });
  const next = () => panel.mock.calls.at(-1)![1][0][1]();
  await game.playKnot("ending", "ending_shell", vi.fn());
  next(); next(); next();
  game.state.lang = "en";
  await game.reloadDialogue();
  expect(panel.mock.calls.at(-1)![0]).toContain("crack");
  next(); next(); next();
  await game.playKnot("ending", "ending_cards", vi.fn());
  next(); next();
  await game.playKnot("ending", "ending_walk", vi.fn());
  expect(prepend.mock.calls.map(([layer]) => layer.className)).toEqual([
    "ending-egg rise enter", "ending-egg lit enter", "ending-egg lit", "ending-egg crack enter",
    "ending-egg crack", "ending-egg open enter", "ending-egg scatter enter", "ending-egg mirrors enter", "ending-egg mirrors",
  ]);
});

test.each(["ko", "en"])("measured prompts appear once with their choices, including the split festival opening (%s)", async lang => {
  const source = readFileSync(new URL(`../../../content/ink/${lang}/festival.ink`, import.meta.url), "utf8");
  const story = new Compiler(source).Compile();
  const ink = story.ToJson()!;
  vi.stubGlobal("fetch", async () => new Response(ink));
  onTestFinished(() => { vi.unstubAllGlobals(); });
  const cards: [string, number][] = [];
  const game = Object.assign(Object.create(Game.prototype), {
    state: { lang, segment: "festival", log: [] }, token: 0,
    panel: (line: string, buttons: [string, () => void][]) => {
      cards.push([line, buttons.length]);
      if (buttons.length === 1 && buttons[0]![0] === game.ui.next) buttons[0]![1]();
    },
  });
  for (const [scene, item] of [["festival_intro", "festival_01"], ["festival_02", "festival_02"]] as const) {
    story.ChoosePathString(scene);
    const lines: string[] = [];
    while (story.canContinue) lines.push(story.Continue()!.trim());
    cards.length = 0;
    if (scene !== item) await game.playKnot("festival", scene, () => {});
    await game.playKnot("festival", item, () => {}, true);
    expect.soft(cards).toEqual(lines.map((line, i) => [line, i === lines.length - 1 ? 2 : 1]));
  }
});

test.each(["ko", "en"])("the %s puppy and departure cues stay in sync with the script", async lang => {
  const script = readFileSync(new URL(`../../../content/ink/${lang}/prologue.ink`, import.meta.url), "utf8");
  const ink = new Compiler(script).Compile().ToJson()!;
  vi.stubGlobal("fetch", async () => new Response(ink));
  const events: string[] = [];
  const game = Object.assign(Object.create(Game.prototype), {
    state: { lang }, token: 0, village: { walkOpening: (stop: string) => events.push(stop) },
    panel: (line: string, buttons: [string, () => void][]) => { events.push(line); buttons[0]![1](); },
  });
  try {
    await game.narrative("prologue", "demi_follow");
    await game.narrative("prologue", "postman_named");
    expect(events[events.indexOf("wisp") + 1]).toMatch(/강아지|puppy/);
    expect(events[events.indexOf("fork") + 1]).toMatch(/성좌의 밤|Night of Constellations/);
  } finally { vi.unstubAllGlobals(); }
});

test("resuming the opening restores the first unanswered stop and walks onward before each prompt", async () => {
  const events: string[] = [];
  const game = Object.assign(Object.create(Game.prototype), {
    resumed: true, state: { segment: "prologue", log: [{ id: "prologue_01", pick: "a" }] },
    display: () => ({ name: "" }), overlay: { replaceChildren: vi.fn() }, finish: vi.fn(),
    village: {
      setStoryScene: vi.fn(), setDemiMode: (mode: string) => events.push(mode),
      walkOpening: async (stop: string, snap: boolean) => events.push(snap ? "restore " + stop : stop),
    },
    narrative: async (_file: string, knot: string, choice: boolean) => {
      events.push(knot);
      if (choice) game.state.log.push({ id: knot, pick: "b" });
    },
  });
  await game.opening();
  expect(events).toEqual(["sit", "restore fork", "sit", "prologue_02", "slate", "sit", "prologue_03", "follow", "prologue_outro"]);
  expect(game.finish).toHaveBeenCalledOnce();
});

test("interlude resumes at each unanswered knot with Demi seated", async () => {
  const events: string[] = [];
  const game = Object.assign(Object.create(Game.prototype), { state: { segment: "interlude_1", log: [{ id: "interlude_1_01", pick: "a" }] }, village: { prepareCrossing: () => events.push("prepare"), setStoryScene: (x: string) => events.push(x), setDemiMode: (x: string) => events.push(x) }, narrative: async (_file: string, knot: string, choice: boolean) => { events.push(knot); if (choice) game.state.log.push({ id: knot, pick: "a" }); }, finish: () => events.push("finish") });
  await game.lateScene();
  expect(events).toEqual(["interlude", "sit", "prepare", "interlude_1_intro", "interlude_1_02", "interlude_1_outro", "follow", "finish"]);
});

test("a fragment lights up the existing counter and never obscures the path or a later warning", () => {
  vi.useFakeTimers();
  vi.stubGlobal("window", globalThis);
  onTestFinished(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
  const game = Object.assign(Object.create(Game.prototype), {
    state: { lang: "ko", playId: "play" }, fragmentTotal: () => 2, fragmentSeen: { playId: "play", count: 1 },
    notice: {}, fragmentChip: {}, overlay: { replaceChildren: vi.fn() }, village: { setEnabled: vi.fn() },
    controls: { setActive: vi.fn() }, updateHud: vi.fn(), token: 0,
  });
  game.syncFragments(true);
  expect(game.notice.textContent).toBe("");
  expect(game.fragmentChip.textContent).toBe(game.fragmentText("fragmentFound", 2));
  game.panel("", []);
  expect(game.fragmentChip.textContent).toBe(game.fragmentText("fragments", 2));
  expect(game.notice.textContent).toBe("");
  game.syncFragments(true);
  expect(game.notice.textContent).toBe("");
  game.fragmentTotal = () => 3;
  game.syncFragments(true);
  game.flashNotice("blocked", 2400);
  expect(game.fragmentChip.textContent).toBe(game.fragmentText("fragments", 3));
  game.panel("", []);
  vi.advanceTimersByTime(2000);
  expect(game.notice.textContent).toBe("blocked");
  vi.advanceTimersByTime(400);
  expect(game.notice.textContent).toBe("");
});

test("the fragment reveal belongs to the overlay and cannot advance after returning to the title", async () => {
  const page = { hidden: true, createElement: () => ({ isConnected: true, closest: () => null, append: vi.fn(), setAttribute: vi.fn(), focus: vi.fn(), addEventListener: vi.fn(), remove: vi.fn() }) };
  const append = vi.fn(), next = vi.fn();
  let frame: FrameRequestCallback | undefined;
  vi.stubGlobal("document", page);
  vi.stubGlobal("requestAnimationFrame", (run: FrameRequestCallback) => { frame = run; return 1; });
  onTestFinished(() => { vi.unstubAllGlobals(); });
  const game = Object.assign(Object.create(Game.prototype), {
    state: { lang: "ko" }, panel: vi.fn(), overlay: { append }, fragmentTotal: () => 7,
  });
  void game.fragmentsReveal().then(next);
  const root = append.mock.calls[0]![0];
  const [label, dots, count] = root.append.mock.calls[0];
  expect(dots.setAttribute).toHaveBeenCalledWith("aria-hidden", "true");
  expect(label.textContent).toBe(translations("ko").ui.hud.fragmentsGate);
  game.state.lang = "en"; game.reloadDialogue();
  expect(count.textContent).toBe(game.fragmentText("fragments", 7));
  for (let i = 1; i <= 40; i++) frame!(i * 100);
  expect(root.remove).not.toHaveBeenCalled();
  page.hidden = false;
  frame!(4100);
  root.isConnected = false;
  const last = frame!; frame = undefined; last(9000);
  await Promise.resolve();
  expect(frame).toBeUndefined();
  expect(next).not.toHaveBeenCalled();
});

test("gate asks all unanswered questions in order while Demi waits", async () => {
  const events: string[] = [];
  const game = Object.assign(Object.create(Game.prototype), {
    state: { segment: "gate", log: [] }, fragmentsReveal: async () => {},
    fragmentTotal: () => game.state.log.length === 4 ? 12 : 11,
    village: {
      setStoryScene: (x: string) => events.push(x), setDemiMode: (x: string) => events.push(x),
      lightGate: (moment: string, count: number) => events.push(moment + count),
    },
    narrative: async (_file: string, knot: string, choice: boolean) => {
      events.push(knot);
      if (choice) game.state.log.push({ id: knot, pick: "a" });
    },
    finish: () => events.push("finish"),
  });
  await game.lateScene();
  expect(events).toEqual(["gate", "gate", "gather11", "gate_intro", "hold11", "gate_a", "gate_b", "gate_c", "gate_d", "release12", "gate_outro", "follow", "finish"]);
});

test.each([0, 1, 2, 3, 4, 5])("festival resume with %i answers keeps the next prompt without replaying finished beats", async answered => {
  const events: string[] = [], items = data.items.filter(item => item.segment === "festival");
  const log = items.slice(0, answered).map(item => ({ id: item.id, pick: "a" }));
  const game = Object.assign(Object.create(Game.prototype), {
    state: { segment: "festival", log }, finish() {},
    village: {
      setStoryScene() {}, setDemiMode() {}, setFestivalLights(on: boolean) { events.push(on ? "lit" : "still"); },
      walkWith(id: string, snap: boolean) { events.push(snap ? "resumed" : id); },
    },
    narrative: async (_file: string, knot: string, choice = false, onCard?: (beat: number) => void) => {
      events.push(knot);
      onCard?.(1); onCard?.(2);
      if (choice) log.push({ id: knot, pick: "a" });
    },
    companion: async () => "moka",
  });
  await game.lateScene();
  expect(events).toEqual([
    ...(!answered ? ["festival_intro"] : []),
    ...items.slice(answered, -1).map(item => item.id),
    ...(answered < items.length ? ["festival_lights", ...(answered < 4 ? ["lit", "still"] : []), "festival_05"] : []),
    "festival_companion_intro", "festival_companion_moka", "B", "festival_outro",
  ]);
});

test("festival skips a companion command already confirmed by the server", async () => {
  const events: string[] = [];
  const game = Object.assign(Object.create(Game.prototype), { state: { segment: "festival", log: data.items.filter(x => x.segment === "festival").map(x => ({ id: x.id, pick: "a" })) }, snapshot: { festivalCompanion: "echo" },
    village: { setStoryScene: vi.fn(), setDemiMode: vi.fn(), walkWith: vi.fn() },
    narrative: async (_file: string, knot: string, _choice: boolean, onCard?: (beat: number) => void) => { events.push(knot); onCard?.(2); },
    companion: vi.fn(), finish: vi.fn(),
  });
  await game.lateScene();
  expect(game.companion).not.toHaveBeenCalled();
  expect(game.village.walkWith).toHaveBeenCalledWith("C", true);
  expect(events).toEqual(["festival_companion_echo", "festival_outro"]);
});

test("leaving a companion line settles the walk even when the next request fails", async () => {
  const calls: string[] = [];
  vi.stubGlobal("fetch", async () => { calls.push("request"); return Response.error(); });
  onTestFinished(() => { vi.unstubAllGlobals(); });
  const game = Object.assign(Object.create(Game.prototype), {
    state: { lang: "en" }, token: 0, panel: vi.fn(),
    village: { finishCompanionWalk() { calls.push("stop"); } },
  });
  await game.playKnot("festival", "festival_outro", vi.fn());
  expect(calls).toEqual(["stop", "request"]);
});

test("a double click sends the festival companion command once", async () => {
  const nodes: { textContent: string; dataset: Record<string, string>; listeners: Record<string, () => void> }[] = [];
  const element = () => { const node = { textContent: "", className: "", dataset: {} as Record<string, string>, listeners: {} as Record<string, () => void>, style: {}, classList: { add: vi.fn() }, append: vi.fn(), replaceChildren: vi.fn(), setAttribute: vi.fn(), addEventListener: (name: string, action: () => void) => { node.listeners[name] = action; }, querySelectorAll: () => nodes.filter(value => value.dataset.itemId?.startsWith("companion-")) }; nodes.push(node); return node; };
  vi.stubGlobal("document", { createElement: element });
  const command = vi.fn((_command: unknown, after: () => void) => after());
  const game = Object.assign(Object.create(Game.prototype), { state: { lang: "ko" }, snapshot: {}, token: 0, overlay: element(), controls: { setActive: vi.fn() }, village: { setEnabled: vi.fn() }, updateHud: vi.fn(), command });
  try {
    const result = game.companion();
    const first = nodes.find(node => node.dataset.action === "companion-lumi")!;
    game.state.lang = "en"; game.reloadDialogue();
    first.listeners.click!();
    expect(command).not.toHaveBeenCalled();
    const button = nodes.find(node => node.dataset.action === "companion-lumi" && node !== first)!;
    expect(button.textContent).toBe(translations("en").ui.festival.companion.lumi);
    button.listeners.click!(); button.listeners.click!();
    await expect(result).resolves.toBe("lumi");
    expect(game.reloadDialogue).toBeNull();
    expect(command).toHaveBeenCalledOnce();
    expect(command.mock.calls[0]![0]).toEqual({ kind: "festival_companion", npcId: "lumi" });
  } finally { vi.unstubAllGlobals(); }
});

test.each([
  ["prologue_01", "a", 0, "성좌의 마당으로 가 볼래", "I'd like to follow the voices"],
  ["prologue_01", "b", 20, "거울 호숫길을 걸어 볼래", "I'd like to follow the path"],
  ["prologue_02", "a", 40, "옛 별돌 회랑", "starstone cloister"],
  ["prologue_02", "b", 60, "빛바람개비 길", "pinwheels"],
  ["prologue_03", "a", 80, "별빛 장터", "starlit market"],
  ["prologue_03", "b", 100, "전체 지도", "whole map"],
])("recalls %s %s only after saving and keeps it on language change", (id, pick, offset, ko, en) => {
  const item = data.items.find(candidate => candidate.id === id)!;
  const panel = vi.fn(), command = vi.fn(), after = vi.fn();
  vi.stubGlobal("document", { createElement: () => ({ style: {}, setAttribute: vi.fn() }) });
  onTestFinished(() => { vi.unstubAllGlobals(); });
  const photo = "data:image/jpeg;base64,/9j/QUJD";
  const storage = { setItem: vi.fn(), getItem: vi.fn() };
  vi.stubGlobal("sessionStorage", storage);
  const game = Object.assign(Object.create(Game.prototype), { state: { lang: "ko", playId: "test", segment: "prologue", log: [] }, village: { choiceScene: () => photo }, snapshot: {}, panel, command, portraitFrame: { after } });
  game.choose(item, pick);
  expect(panel).not.toHaveBeenCalled();
  expect(after).not.toHaveBeenCalled();
  expect(storage.setItem).not.toHaveBeenCalled();
  command.mock.calls[0]![1]({ receipt: { reaction: null } });
  if (item.axis === "E") expect(storage.setItem).not.toHaveBeenCalled();
  else expect(storage.setItem).toHaveBeenCalledWith(`abraxas-moment-${id}`, JSON.stringify(["test", pick, photo]));
  expect(panel.mock.calls[0]![0]).toContain(ko);
  game.state.lang = "en";
  game.reloadDialogue();
  expect(panel.mock.calls[1]![0]).toContain(en);
  expect(after).toHaveBeenCalledTimes(2);
  for (const [slate] of after.mock.calls) {
    expect(slate.style.backgroundPosition).toBe(`${offset}% 0`);
    expect(slate.style.backgroundImage).toContain("assets/abraxas/ui/first-memory.svg");
  }
  expect(command).toHaveBeenCalledOnce();
});

test("only the matching play and choice can show a local scene, even when storage is blocked", () => {
  onTestFinished(() => { vi.unstubAllGlobals(); });
  const photo = "data:image/jpeg;base64,/9j/QUJD";
  const getItem = vi.fn();
  vi.stubGlobal("sessionStorage", { getItem, setItem: () => { throw new Error("blocked"); } });
  for (const corrupt of ["{", JSON.stringify(["p", "a", "https://example.test/x"]), JSON.stringify(["p", "a", "data:image/svg+xml,x"])]) {
    getItem.mockReturnValue(corrupt);
    expect(momentPhoto("p", "item", "a")).toBeUndefined();
  }
  getItem.mockReturnValue(JSON.stringify(["p", "a", photo]));
  expect(momentPhoto("p", "item", "a")).toBe(photo);
  keepMoment("next", "item", "b", photo);
  expect(momentPhoto("p", "item", "b")).toBeUndefined();
  expect(momentPhoto("next", "item", "a")).toBeUndefined();
  expect(momentPhoto("next", "item", "b")).toBe(photo);
});

test("result cards present the Three Mirrors without displaying internal codes or numbers", () => {
  const panel = vi.fn();
  const answers = [...data.items, ...data.tiebreakers].map(item => ({ id: item.id, pick: "a" }));
  const game = Object.assign(Object.create(Game.prototype), { state: { lang: "ko", log: [] }, snapshot: { playId: "p", answers, confession: { npcId: "echo", idealAura: "spark", idealBond: "horizon", reason: "both", outcome: "crossed" }, result: { type: "OHVG", modifier: "today", resonantNpcId: "lumi", resonantType: "IHVC", npcTypes: { lumi: "ILKC", moka: "OHKC", echo: "ILVC", or: "ILKG" } }, festivalCompanion: "moka" }, panel, overlay: { querySelectorAll: () => [] } });
  for (let card = 0; card < 3; card++) game.result(card);
  expect(panel.mock.calls.map(call => call[4].guardian)).toEqual([undefined, "sola", "selen"]);
  expect(panel.mock.calls.map(call => !!call[4].sharing)).toEqual([true, false, false]);
  expect(panel.mock.calls.map(call => call[4].experiment?.idea)).toEqual([translations("ko").ui.result.experiment.ideas.OHVG, undefined, undefined]);
  for (const call of panel.mock.calls) expect(call[0]).not.toMatch(/OHVG|IHVC|ILKC|\d/);
  const ko = translations("ko").ui;
  expect(panel.mock.calls[0]![0]).toContain(ko.result.archetypes.OHVG);
  expect(panel.mock.calls[0]![4].label).toBe(ko.result.first);
  expect(panel.mock.calls[0]![0].split(ko.result.first)).toHaveLength(2);
  expect(panel.mock.calls[0]![0]).toContain(ko.result.values);
  const second = panel.mock.calls[1]![0] as string;
  expect(second.split(ko.npc.lumi)).toHaveLength(2);
  const match = ko.result.resonance.matchNote;
  expect(second.indexOf(match)).toBeGreaterThan(second.indexOf(ko.result.archetypes.IHVC));
  expect(second.indexOf(match)).toBeLessThan(second.indexOf(ko.result.resonance.guardianLabel));
  for (const i of [0, 2]) expect(panel.mock.calls[i]![0]).not.toContain(match);
  expect(second).toContain(ko.result.resonance.atJourneyEnd.replace("{name}", ko.npc.lumi));
  expect(second.split(ko.npc.lumi)[1]!.trim().split("\n")).toHaveLength(3);
  expect(panel.mock.calls[1]![0]).not.toMatch(/\{name\}|\{from\}|\{to\}/);
  expect(panel.mock.calls[1]![0]).toContain(ko.result.archetypes.IHVC);
  expect(panel.mock.calls[2]![0]).toContain(ko.confession.aura.spark);
  expect(panel.mock.calls[2]![0]).toContain(ko.confession.bond.horizon);
  expect(panel.mock.calls[2]![0]).toContain(ko.npc.echo);
  const comparison = ko.result.ideal.crossed.replace("{resonant}", ko.npc.lumi).replace("{chosen}", ko.npc.echo);
  const third = panel.mock.calls[2]![0];
  expect(third).toContain(comparison);
  expect(third.indexOf(comparison)).toBeLessThan(third.indexOf(ko.festival.companionMemory.moka));
  expect(panel.mock.calls[2]![0]).toContain(ko.festival.companionMemory.moka);
  expect(panel.mock.calls[2]![0]).not.toContain(ko.festival.companion.moka);
  const question = ko.result.askYourself.replace("{chosen}", ko.npc.echo);
  expect(third).toContain(`${question}: ${ko.result.reflection.both}`);
  for (const i of [0, 1]) {
    expect(panel.mock.calls[i]![0]).not.toContain(question);
    expect(panel.mock.calls[i]![1][0][0]).toBe(ko.result.nextMirror);
  }
  const [first, ...rest] = panel.mock.calls.map(call => (call[4] as MirrorView).moments);
  expect(rest).toEqual([undefined, undefined]);
  expect(first?.entries).toHaveLength(4);
  const shown = panel.mock.calls.map(call => call[0]).join("\n");
  for (const entry of first!.entries) {
    expect(entry.quote).not.toMatch(/OHVG|IHVC|ILKC|\d/);
    expect(shown).not.toContain(entry.quote);
  }
  expect(shown).not.toContain("‘");

  // Backtracking changes the display only, and never brings sharing onto a later mirror.
  for (const index of [2, 1]) {
    const actions = panel.mock.calls[index]![1] as [string, () => void, string][];
    expect(actions.some(([, , id]) => ["result-copy", "result-save", "result-share"].includes(id))).toBe(false);
    actions.find(([, , id]) => id === "result-previous")![1]();
    expect(panel.mock.calls.at(-1)![4].index).toBe(index - 1);
  }
  expect(game.snapshot.answers).toEqual(answers);
});

test("the last scene can reopen the mirrors without starting a new game", async () => {
  const result = vi.fn(), panel = vi.fn(), settings = vi.fn(), setChoicesTop = vi.fn();
  const open = vi.fn();
  const message = { append: vi.fn(), isConnected: true, getBoundingClientRect: () => ({ top: 118 }) };
  vi.stubGlobal("document", { createElement: () => ({}) });
  onTestFinished(() => { vi.unstubAllGlobals(); });
  const game = Object.assign(Object.create(Game.prototype), {
    state: { lang: "en" }, village: { setStoryScene: vi.fn(), setDemiMode: vi.fn(), setChoicesTop },
    overlay: { dataset: {}, querySelectorAll: () => [], querySelector: (selector: string) => selector === '[data-action="result-options"]' ? { click: open } : message }, narrative: vi.fn(), result, settings, panel,
  });
  await game.finalWalk();
  expect(game.overlay.dataset.scene).toBe("ending-done");
  expect(message.append).toHaveBeenCalledWith({ textContent: translations("en").ui.result.disclaimer });
  expect(setChoicesTop).toHaveBeenCalledWith(118);
  panel.mock.calls[0]![1].find((entry: string[]) => entry[2] === "result-restart")[1]();
  expect(settings).toHaveBeenCalledWith("resultRestart");
  panel.mock.calls[0]![1].find((entry: string[]) => entry[2] === "result-review")[1]();
  expect(result).toHaveBeenCalledWith(0);
  expect(open).not.toHaveBeenCalled();
  panel.mock.calls[0]![1].find((entry: string[]) => entry[2] === "result-share-first")[1]();
  expect(result).toHaveBeenLastCalledWith(0);
  expect(result).toHaveBeenCalledTimes(2);
  expect(open).toHaveBeenCalledOnce();
});

test.each([["lumi", "A"], ["moka", "B"], ["echo", "C"], ["or", "D"]])("starts %s on arrival only after the server confirms the visit", (npc, id) => {
  const command = vi.fn(), interactResident = vi.fn(), openMoka = vi.fn();
  const game = Object.assign(Object.create(Game.prototype), {
    state: { lang: "ko", segment: "hub", completed: [] }, snapshot: { segment: "hub" }, village: {},
    command, interactResident, openMoka,
  });
  game.interact(id);
  expect(command).toHaveBeenCalledExactlyOnceWith({ kind: "open_episode", npcId: npc }, expect.any(Function));
  expect(openMoka).not.toHaveBeenCalled();
  expect(interactResident).not.toHaveBeenCalled();
  command.mock.calls[0]![1]();
  if (npc === "moka") expect(openMoka).toHaveBeenCalledOnce();
  else expect(interactResident).toHaveBeenCalledExactlyOnceWith(npc, id);
});

test.each(["ko", "en"] as const)("each archetype offers one distinct everyday experiment (%s)", lang => {
  const { archetypes, experiment } = translations(lang).ui.result;
  expect(Object.keys(experiment.ideas).sort()).toEqual(Object.keys(archetypes).sort());
  const ideas = Object.values(experiment.ideas);
  expect(new Set(ideas).size).toBe(16);
  for (const idea of ideas) {
    expect(idea).toMatch(lang === "ko" ? /^.{12,55}기$/ : /^[A-Z].{16,118}\.$/);
    expect(idea).not.toMatch(/\b(?:[A-EOIHLVKG]|[OI][HL][VK][GC])\b|\d|%|MBTI|치료|상담|증상|장애/);
  }
});

test.each(["ko", "en"])("each possible moment and last walk has a localized explanation (%s)", lang => {
  const { evidence, change } = translations(lang).ui.result;
  const items = [...data.items, ...data.tiebreakers].filter(item => item.axis !== "E");
  expect(Object.keys(evidence).sort()).toEqual(items.map(item => item.id).sort());
  for (const item of items) {
    const reasons = evidence[item.id as keyof typeof evidence];
    expect(Object.keys(reasons).sort()).toEqual(Object.keys(item.picks).sort());
    expect(reasons.a).not.toEqual(reasons.b);
  }
  const shifts = ["deepened", "steady", "wavering", "turned"] as const;
  const knots = data.npcs.flatMap(npc => npc.themeAxes.flatMap(axis =>
    shifts.map(shift => walkKnot(npc.id, [{ axis, shift }]))));
  expect(Object.keys(change).sort()).toEqual(knots.sort());
  for (const line of [...Object.values(change), ...Object.values(evidence).flatMap(pair => Object.values(pair))]) {
    expect(line.trim()).not.toBe("");
    expect(line).not.toMatch(/때로는|어떨 때는|sometimes|MBTI|\b[OI][HL][VK][GC]\b|[%{}]/i);
  }
});

test.each(["ko", "en"] as const)("first mirror names one direction per trait and keeps its evidence private (%s)", lang => {
  const share = vi.spyOn(shareCard, "shareResultCard").mockResolvedValue(undefined);
  const prepare = vi.spyOn(shareCard, "prepareShareCard").mockReturnValue(undefined);
  vi.stubGlobal("navigator", { share: vi.fn() });
  onTestFinished(() => { share.mockRestore(); prepare.mockRestore(); vi.unstubAllGlobals(); });
  const positivePick = (item: (typeof data.items)[number] | (typeof data.tiebreakers)[number]) =>
    (item.picks.a?.w[item.axis] ?? 0) > 0 ? "a" : "b";
  const matchedAnswers = [...data.items, ...data.tiebreakers].map(item => ({ id: item.id, pick: positivePick(item) }));
  const shiftedAnswers = matchedAnswers.map(entry => entry.id === "gate_a" ? { id: "gate_a", pick: entry.pick === "a" ? "b" : "a" } : entry);
  const mixedAnswers = matchedAnswers.map(entry => data.items.some(item => item.id === entry.id && item.axis === "C")
    ? balanced.log.find(answer => answer.id === entry.id)! : entry);
  const runCard0 = (answers: { id: string; pick: string }[], expectedLines: string[], fromGate: boolean[]) => {
    vi.stubGlobal("document", new EventTarget());
    const panel = vi.fn();
    const { type } = score({ playId: "p", log: answers }, data);
    const reading = ui.result.reading[type as keyof typeof ui.result.reading];
    const game = Object.assign(Object.create(Game.prototype), {
      state: { lang, playId: "p", log: [] },
      snapshot: {
        playId: "p",
        answers,
        confession: { npcId: "echo", idealAura: "spark", idealBond: "horizon", reason: "both", outcome: "crossed" },
        result: { type, modifier: "today", resonantNpcId: "lumi", resonantType: "IHVC", npcTypes: { lumi: "ILKC", moka: "OHKC", echo: "ILVC", or: "ILKG" } },
      },
      panel,
      app: {}, notice: { textContent: ui.result.share.saveFailed },
      overlay: { querySelectorAll: () => [], querySelector: () => null },
    });
    game.result(0);
    const [text, buttons] = panel.mock.calls[0]!;
    const send = (actions: [string, () => void, string][]) => actions.find(button => button[2] === "result-share")![1]();
    send(buttons);
    const original = share.mock.calls.at(-1)!;
    // The image was already being made when the mirror opened, from the same words the tap sends.
    expect(prepare.mock.calls.at(-1)![0]).toEqual(original[0]);
    const calls = share.mock.calls.length;
    send(buttons);
    expect(share).toHaveBeenCalledTimes(calls);
    expect(game.notice.textContent).toBe("");
    const active = original[2]!;
    expect(active()).toBe(true);
    game.overlay.inert = true;
    document.dispatchEvent(new Event("focusin"));
    game.overlay.inert = false;
    expect(active()).toBe(false);
    game.discoveries.record("well", 0);
    game.result(0);
    const [after, afterButtons] = panel.mock.calls.at(-1)!;
    expect(after).toBe(text);
    send(afterButtons);
    expect(share.mock.calls.at(-1)?.slice(0, 2)).toEqual(original.slice(0, 2));
    expect(text).toContain(reading);
    expect(text.indexOf(reading)).toBeLessThan(text.indexOf(expectedLines[0]!));
    for (const line of expectedLines) expect(text).toContain(line);
    const [{ emblem, ...image }, message] = share.mock.calls.at(-1)!;
    expect(image.lines).toEqual(expectedLines);
    expect(image.reading).toBe(reading);
    expect(image.valuesLabel).toBe(ui.result.values);
    expect(image).not.toHaveProperty("mirrorSummary");
    const entries = (panel.mock.calls[0]![4] as MirrorView).moments!.entries;
    expect(entries.map(entry => entry.label)).toEqual(image.lines);
    const choices = answers.map(({ id, pick }) => translations(lang).items[id]?.picks[pick] ??
      [...data.items, ...data.tiebreakers].find(item => item.id === id)!.picks[pick]!.text);
    expect(entries.map(entry => entry.note === ui.result.moments.boundary)).toEqual(fromGate);
    const shared = [message, ...Object.values(image).flat()].join("\n");
    expect(shared).not.toContain(ui.result.gateSource);
    expect(shared).not.toContain(ui.result.fromGate);
    expect(shared).not.toContain(ui.result.moments.boundary);
    for (const [i, entry] of entries.entries()) {
      expect(choices).toContain(entry.quote);
      const answer = answers[choices.indexOf(entry.quote)]!;
      expect(entry.reason).toBe(ui.result.evidence[answer.id as keyof typeof ui.result.evidence][answer.pick as "a" | "b"]);
      expect(shared).not.toContain(entry.reason);
      expect(image).not.toHaveProperty("photo");
      if (fromGate[i]) expect(entry.quote).toBe(choices[answers.findIndex(a => a.id === data.tiebreakers[i]!.id)]);
      if (entry.note) expect(shared).not.toContain(entry.note);
      expect(shared).not.toContain(entry.quote);
    }
    expect(image.first).toContain(ui.result.first);
    game.snapshot.replay = true;
    game.result(0);
    const [replayText, replayButtons] = panel.mock.calls.at(-1)!;
    expect(replayText).not.toContain(ui.result.first);
    send(replayButtons);
    expect(share.mock.calls.at(-1)![0].first).toBe(ui.result.title);
    for (const copy of [text, ...Object.values(image).flat(), message]) {
      expect(copy).not.toContain(ui.result.experiment.ideas.OHVG);
      expect(copy).not.toMatch(/때로는|어떨 때는|sometimes|both sides|with others or alone/i);
      // Allow the first-person pronoun in the invitation, not a standalone type letter.
      const checked = lang === "en" && copy === message ? copy.replace(/^I (?=played Abraxas\b)/, "") : copy;
      expect(checked).not.toMatch(/\b(?:[A-EOIHLVKG]|[OI][HL][VK][GC])\b|\d|%|MBTI|\{gate\}|\{walk\}/);
    }
    return { text: text as string, entries };
  };
  const ui = translations(lang).ui;
  const { A, B, C, D } = ui.result.traits;
  const strong = [A.plus, B.plus, C.plus, D.plus];
  const clear = [false, false, false, false];
  const matched = runCard0(matchedAnswers, strong, clear);
  const shifted = runCard0(shiftedAnswers, strong, clear);
  const mixed = runCard0(mixedAnswers, strong, [false, false, true, false]);
  expect(mixed.text).toContain(ui.result.gateSource);
  expect(new Set(Object.values(ui.result.reading)).size).toBe(16);
  expect(Object.keys(ui.result.reading).sort()).toEqual(Object.keys(ui.result.archetypes).sort());
  for (const type of Object.keys(ui.result.archetypes)) {
    const answers = balanced.log.map(entry => {
      const i = data.tiebreakers.findIndex(item => item.id === entry.id);
      if (i < 0) return entry;
      const positive = positivePick(data.tiebreakers[i]!);
      return { id: entry.id, pick: type[i] === "OHVG"[i] ? positive : positive === "a" ? "b" : "a" };
    });
    expect(score({ playId: "p", log: answers }, data).type).toBe(type);
    const lines = [A, B, C, D].map((trait, i) => type[i] === "OHVG"[i] ? trait.plus : trait.minus);
    const { text: boundaryText } = runCard0(answers, lines, [true, true, true, true]);
    expect(boundaryText).toContain(ui.result.fromGate);
    expect(boundaryText).not.toContain(ui.result.gateAlignment.matched);
    for (const shift of Object.values(ui.result.gateAlignment.shifted)) {
      expect(boundaryText).not.toContain(shift.plus);
      expect(boundaryText).not.toContain(shift.minus);
    }
  }

  expect(matched.text).toContain(ui.result.gateAlignment.matched);
  const contrast = ui.result.gateAlignment.shifted.A.plus;
  expect(shifted.entries.map(entry => entry.note)).toEqual([contrast, "", "", ""]);
  expect(shifted.text).not.toContain(contrast);
  expect(shifted.text).not.toContain(A.minus);
});

test("name entry translates in place, including a validation error", async () => {
  const node = () => ({ append: vi.fn(), setAttribute: vi.fn(), addEventListener: vi.fn(), focus: vi.fn(), dataset: {}, value: "", textContent: "" });
  const form = node(), input = node(), error = node(), prompt = node(), caption = { data: "" };
  vi.stubGlobal("document", {
    createTextNode: () => caption, createElement: (tag: string) => tag === "form" ? form : tag === "input" ? input : tag === "p" ? error : node(),
  });
  onTestFinished(() => { vi.unstubAllGlobals(); });
  const game = Object.assign(Object.create(Game.prototype), {
    state: { lang: "ko" }, panel: vi.fn(), saveDisplay: vi.fn(),
    overlay: { querySelector: () => ({ append: vi.fn(), querySelector: () => prompt }) },
  });
  const completion = game.nameInput();
  const submit = () => form.addEventListener.mock.calls[0]![1]({ preventDefault: vi.fn() });
  input.value = "1234567890123"; submit();
  expect(error.textContent).toBe(translations("ko").ui.nameInput.error);
  game.state.lang = "en"; game.reloadDialogue();
  const copy = translations("en").ui.nameInput;
  expect([prompt.textContent, caption.data, error.textContent]).toEqual([copy.prompt, copy.label, copy.error]);
  expect(input.value).toBe("1234567890123");
  input.value = "Star"; submit(); await completion;
  expect(game.saveDisplay).toHaveBeenCalledWith({ name: "Star" });
  expect(game.reloadDialogue).toBeNull();
});

test("resuming before the name was saved asks for it again", async () => {
  const nameInput = vi.fn(async () => { throw new Error("name requested"); });
  const game = Object.assign(Object.create(Game.prototype), { resumed: true, display: () => ({}), loadDisplay: vi.fn(), nameInput });
  await expect(game.opening()).rejects.toThrow("name requested");
  expect(nameInput).toHaveBeenCalledOnce();
});

test("language changes refresh a pending confession prompt without advancing it", async () => {
  const panel = vi.fn();
  const game = Object.assign(Object.create(Game.prototype), { state: { lang: "en" }, panel, overlay: { querySelectorAll: () => [] } });
  const choice = game.selectEnding(() => game.ui.confession.reasonPrompt, ["drawn", "unsure"], (value: string) => game.ui.confession.reason[value], "confess-reason");
  expect(panel.mock.calls[0]![0]).toBe(translations("en").ui.confession.reasonPrompt);
  game.state.lang = "ko"; game.reloadDialogue();
  const [prompt, buttons] = panel.mock.calls[1]!;
  expect(prompt).toBe(translations("ko").ui.confession.reasonPrompt);
  expect(buttons[1][0]).toBe(translations("ko").ui.confession.reason.unsure);
  buttons[1][1]();
  await expect(choice).resolves.toBe("unsure");
  expect(game.reloadDialogue).toBeNull();
});

test.each(["aligned", "crossed"] as const)("confession sends four ideal reflection fields and follows server outcome %s", async outcome => {
  const events: string[] = [];
  const command = vi.fn((_command: unknown, after: (result: unknown) => void) => after({ snapshot: { confession: { npcId: "echo", idealAura: "shelter", idealBond: "mirror", reason: "both", outcome } } }));
  const game = Object.assign(Object.create(Game.prototype), { state: { lang: "ko" }, snapshot: { playId: "p", answers: [] }, demiRevealed: true, village: { setStoryScene: vi.fn(), setDemiMode: vi.fn() }, selectEnding: vi.fn().mockResolvedValueOnce("shelter").mockResolvedValueOnce("mirror").mockResolvedValueOnce("echo").mockResolvedValueOnce("both"), command, narrative: async (_file: string, knot: string) => { events.push(knot); if (knot.startsWith("confession_echo_")) throw new Error("stop"); } });
  await expect(game.ending()).rejects.toThrow("stop");
  expect(command).toHaveBeenCalledOnce();
  expect(command.mock.calls[0]![0]).toEqual({ kind: "confess", npcId: "echo", idealAura: "shelter", idealBond: "mirror", reason: "both" });
  expect(events.at(-1)).toBe(`confession_echo_${outcome}`);
  expect(events.slice(0, 6)).toEqual(["walk_intro", "walk_lumi_A_steady", "walk_moka_B_steady", "walk_echo_B_steady", "walk_or_A_steady", "confession_intro"]);
});

test("the last walk is skipped once the confession is confirmed", async () => {
  const events: string[] = [];
  const game = Object.assign(Object.create(Game.prototype), { state: { lang: "ko" }, snapshot: { playId: "p", answers: [], confession: { npcId: "echo", idealAura: "shelter", idealBond: "mirror", reason: "both", outcome: "crossed" } }, demiRevealed: true, village: { setStoryScene: vi.fn(), setDemiMode: vi.fn() }, narrative: async (_file: string, knot: string) => { events.push(knot); throw new Error("stop"); } });
  await expect(game.ending()).rejects.toThrow("stop");
  expect(events).toEqual(["confession_echo_crossed"]);
});

test("an invalid command response shows one error without a retry action", async () => {
  const data = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => data.set(key, value), removeItem: (key: string) => data.delete(key) });
  const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({ receipt: {} })));
  vi.stubGlobal("fetch", fetcher);
  configurePlayTransport({ auth: { getIdToken: async () => "token" }, baseUrl: "/v1" });
  const panel = vi.fn();
  const game = Object.assign(Object.create(Game.prototype), { state: { lang: "ko" }, snapshot: { playId: "play", revision: 1 }, panel });
  await game.command({ kind: "open_episode", npcId: "echo" }, vi.fn());
  expect(fetcher).toHaveBeenCalledOnce();
  expect(panel).toHaveBeenCalledTimes(2);
  expect(panel.mock.calls[1]![1]).toEqual([[translations("ko").ui.hud.restart, expect.any(Function)]]);
  expect(loadPending()).not.toBeNull();
});

test("dialogue focuses the actor named by the speaker", () => {
  const elements: { className: string; textContent: string }[] = [];
  const element = () => { const node = { className: "", textContent: "", style: {}, classList: { add: vi.fn() }, append: vi.fn(), replaceChildren: vi.fn(), setAttribute: vi.fn(), addEventListener: vi.fn() }; elements.push(node); return node; };
  vi.stubGlobal("document", { createElement: element });
  const focusSpeaker = vi.fn();
  const game = Object.assign(Object.create(Game.prototype), { state: { lang: "ko" }, overlay: element(), controls: { setActive: vi.fn() }, village: { setEnabled: vi.fn(), focusSpeaker }, updateHud: vi.fn(), token: 0 });
  try {
    game.panel("", []);
    expect(game.overlay.append).not.toHaveBeenCalled();
    game.panel("포무: 안녕", []);
    game.panel("온기 정령: 안녕", []);
    game.panel("안녕", [], "dialogue", "s1j2");
    game.panel("안녕", [], "dialogue", "B");
    expect(focusSpeaker.mock.calls).toEqual([["B"], ["v1j2"], ["s1j2"], ["B"]]);
    expect(elements.filter(node => node.className === "speaker").map(node => node.textContent)).toEqual(["포무", "온기 정령", "빛줄 정령", "포무"]);
  } finally { vi.unstubAllGlobals(); }
});

test.each(["ko", "en"] as const)("only the single errand confirmation skips a fresh answer cooldown in %s", lang => {
  const element = () => ({
    style: {}, dataset: {}, classList: { add: vi.fn() }, isConnected: true,
    append: vi.fn(), replaceChildren: vi.fn(), addEventListener: vi.fn(), getBoundingClientRect: () => ({ top: 140 }),
  });
  vi.stubGlobal("document", { createElement: element });
  onTestFinished(() => { vi.unstubAllGlobals(); });
  const setChoicesTop = vi.fn();
  const game = Object.assign(Object.create(Game.prototype), {
    state: { lang }, token: 0, overlay: element(), controls: { setActive: vi.fn() },
    village: { setEnabled: vi.fn(), setChoicesTop }, updateHud: vi.fn(),
  });
  const finish = game.ui.finishErrand;
  game.panel("", [[finish, vi.fn()]]);
  expect(setChoicesTop).toHaveBeenLastCalledWith(140, false, "finish-errand");
  game.panel("", [[finish, vi.fn(), "lumi_04"]]);
  expect(setChoicesTop).toHaveBeenLastCalledWith(140);
  game.panel("", [[finish, vi.fn()], ["…", vi.fn()]]);
  expect(setChoicesTop).toHaveBeenLastCalledWith(140);
});

test("episode completion displays the neutral resonance chime without hearts", () => {
  const snapshot = structuredClone(fixture.initial) as PlaySnapshot;
  snapshot.segment = "ep_lumi";
  snapshot.lumi.phase = "report";
  const panel = vi.fn(), world = vi.fn();
  const game = Object.assign(Object.create(Game.prototype), { state: { lang: "ko", segment: "ep_lumi" }, snapshot, panel, world, command: (_cmd: unknown, after: (res: unknown) => void) => after({ snapshot: { ...snapshot, episodeEnd: { npcId: "lumi", hearts: 5 } } }), residentNarrative: (_npc: string, _knot: string, after: () => void) => after() });
  game.interactResident("lumi", "A");
  expect(panel).toHaveBeenCalledOnce();
  expect(panel.mock.calls[0]![0]).toBe(translations("ko").ui.hud.resonanceChime);
  expect(panel.mock.calls[0]![0]).not.toMatch(/[♥♡]/);
  game.state.lang = "en"; game.reloadDialogue();
  expect(panel.mock.calls[1]![0]).toBe(translations("en").ui.hud.resonanceChime);
  expect(world).not.toHaveBeenCalled();
  panel.mock.calls[1]![1][0][1]();
  expect(world).toHaveBeenCalledOnce();
  expect(game.reloadDialogue).toBeNull();
});

test("Demi's displayed name changes only after the reveal", () => {
  const elements: { className: string; textContent: string }[] = [];
  const element = () => { const node = { className: "", textContent: "", dataset: {}, style: {}, classList: { add: vi.fn() }, append: vi.fn(), replaceChildren: vi.fn(), setAttribute: vi.fn(), addEventListener: vi.fn() }; elements.push(node); return node; };
  vi.stubGlobal("document", { createElement: element });
  const game = Object.assign(Object.create(Game.prototype), { state: { lang: "ko" }, overlay: element(), controls: { setActive: vi.fn() }, village: { setEnabled: vi.fn() }, updateHud: vi.fn(), token: 0, demiRevealed: false });
  try {
    game.panel("데미: ...", []); game.demiRevealed = true; game.panel("데미: ...", []);
    expect(elements.filter(node => node.className === "speaker").map(node => node.textContent)).toEqual(["???", "데미"]);
  } finally { vi.unstubAllGlobals(); }
});

test("closing settings after the reply arrived focuses the new dialogue when settings disappeared", () => {
  const overlay = { inert: true, querySelector: vi.fn() };
  const next = { focus: vi.fn(() => expect(overlay.inert).toBe(false)) };
  overlay.querySelector.mockReturnValue(next);
  const settingsButton = { hidden: true, focus: vi.fn() };
  const game = Object.assign(Object.create(Game.prototype), { overlay, settingsButton, settingsMenu: { hidden: false }, village: {} });
  game.closeMenu(settingsButton);
  expect(overlay.querySelector).toHaveBeenCalledWith(".panel.continue");
  expect(next.focus).toHaveBeenCalledOnce();
  expect(settingsButton.focus).not.toHaveBeenCalled();
  settingsButton.hidden = false;
  game.closeMenu(settingsButton);
  expect(settingsButton.focus).toHaveBeenCalledOnce();
  expect(next.focus).toHaveBeenCalledOnce();
});

test("restart moves keyboard focus to the new title after unlocking the overlay", () => {
  const overlay = { inert: true, querySelector: vi.fn() };
  const start = { focus: vi.fn(() => expect(overlay.inert).toBe(false)) };
  const game = Object.assign(Object.create(Game.prototype), {
    state: { lang: "en", segment: "result" }, overlay, settingsMenu: { hidden: false }, village: { cancelStory: vi.fn() },
    openingActive: true, hubActive: true, openingDone: vi.fn(), reloadDialogue: vi.fn(), story: {},
    clearViews: vi.fn(), title: () => overlay.querySelector.mockReturnValue(start),
  });
  game.restart();
  expect(game.state).toMatchObject({ lang: "en", segment: "title" });
  expect(game).toMatchObject({ openingActive: false, hubActive: false, openingDone: null, reloadDialogue: null, story: null });
  expect(game.settingsMenu.hidden).toBe(true);
  expect(game.village.cancelStory).toHaveBeenCalledOnce();
  expect(overlay.querySelector).toHaveBeenCalledWith(".title-controls .is-primary");
  expect(start.focus).toHaveBeenCalledOnce();
});

function pendingStartup(lang: "ko" | "en", playId = "old", status = 404, code = "play_not_found") {
  const storage = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => storage.set(key, value), removeItem: (key: string) => storage.delete(key) });
  onTestFinished(() => { vi.unstubAllGlobals(); });
  const current = { ...fixture.initial, playId: "current-id", segment: "prologue" };
  const pending = { key: crypto.randomUUID(), expectedRevision: 0, command: { kind: "choice" as const, itemId: "prologue_01", pick: "b" as const } };
  savePending(playId, pending);
  const fetcher = vi.fn(async (url: string) => url.endsWith("/current") ? Response.json(current) : Response.json({ error: code }, { status }));
  vi.stubGlobal("fetch", fetcher);
  configurePlayTransport({ auth: { getIdToken: async () => "token" }, baseUrl: "/v1" });
  const panel = vi.fn(), world = vi.fn();
  const game = Object.assign(Object.create(Game.prototype), {
    state: { lang }, snapshot: current, panel, world, loadDisplay: vi.fn(), applySnapshot: vi.fn(() => true),
  });
  const click = (name: string) => panel.mock.calls.at(-1)![1].find(([label]: string[]) => label === name)[1]();
  return { game, panel, world, click, pending, fetcher };
}

test.each(["ko", "en"] as const)("a missing previous play can only be cleared after confirmation (%s)", async lang => {
  const { game, panel, world, click, pending, fetcher } = pendingStartup(lang);
  const { ui, moka: { status } } = translations(lang);
  await game.startServer();
  expect(panel.mock.calls.at(-1)![0]).toBe(status.missingPlay);
  expect(world).not.toHaveBeenCalled();
  click(status.useCurrent);
  click(ui.hud.cancel);
  expect(loadPending()?.pending).toEqual(pending);
  click(status.useCurrent);
  expect(panel.mock.calls.at(-1)![0]).toBe(status.confirmDiscard);
  click(status.discard);
  await vi.waitFor(() => expect(world).toHaveBeenCalledOnce());
  expect(loadPending()).toBeNull();
  expect(fetcher.mock.calls.map(([url]) => url)).toEqual(["/v1/plays/current", "/v1/plays/old", "/v1/plays/current"]);
});

test.each([["current-id", 404, "play_not_found"], ["old", 404, "unexpected"], ["old", 503, "play_not_found"]] as const)(
  "keeps a queued action when the previous play is not confirmed missing (%s, %s, %s)", async (playId, http, code) => {
    const { game, panel, world, pending } = pendingStartup("ko", playId, http, code);
    await game.startServer();
    expect(panel.mock.calls.at(-1)![0]).toBe(translations("ko").moka.status.retry);
    expect(loadPending()?.pending).toEqual(pending);
    expect(world).not.toHaveBeenCalled();
  });

test.each(["ko", "en"] as const)("an unreadable queue can only be discarded after confirming the server play (%s)", async lang => {
  const { game, panel, click, world, fetcher } = pendingStartup(lang);
  const { ui, moka: { status } } = translations(lang);
  const key = "abraxas:pending-command";
  localStorage.setItem(key, "{");
  await game.startServer();
  expect(panel.mock.calls.at(-1)![0]).toBe(status.unreadablePending);
  click(status.useCurrent);
  click(ui.hud.cancel);
  expect(localStorage.getItem(key)).toBe("{");
  click(status.useCurrent);
  expect(panel.mock.calls.at(-1)![0]).toBe(status.confirmDiscard);
  click(status.discard);
  await vi.waitFor(() => expect(world).toHaveBeenCalledOnce());
  expect(localStorage.getItem(key)).toBeNull();
  expect(fetcher.mock.calls.map(([url]) => url)).toEqual(["/v1/plays/current", "/v1/plays/current"]);
});

test.each(["ko", "en"] as const)("an unavailable server version keeps pending input and checks the current play on retry (%s)", async lang => {
  const { game, panel, click, world, pending, fetcher } = pendingStartup(lang, "current-id", 409, "content_version_unavailable");
  const { status } = translations(lang).moka;
  game.restart = vi.fn();
  await game.startServer();
  expect(panel.mock.calls.at(-1)![0]).toBe(status.versionUnavailable);
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect(world).not.toHaveBeenCalled();
  expect(loadPending()?.pending).toEqual(pending);
  click(status.tryAgain);
  await vi.waitFor(() => expect(fetcher).toHaveBeenCalledTimes(4));
  expect(fetcher.mock.calls.map(([url]) => url)).toEqual([
    "/v1/plays/current", "/v1/plays/current-id", "/v1/plays/current", "/v1/plays/current-id",
  ]);
  click(translations(lang).ui.hud.restart);
  expect(loadPending()?.pending).toEqual(pending);
  expect(world).not.toHaveBeenCalled();
});

test.each(["ko", "en"] as const)("version mismatch keeps the queue and offers a manual reload (%s)", async lang => {
  const { game, pending, panel, click, world } = pendingStartup(lang, "current-id");
  const reload = vi.fn();
  vi.stubGlobal("location", { reload });
  const status = translations(lang).moka.status;
  game.saveProblem(new Error("content_version_unavailable"), vi.fn());
  expect(panel.mock.calls.at(-1)![0]).toBe(status.version);
  expect(reload).not.toHaveBeenCalled();
  click(status.reload);
  expect(reload).toHaveBeenCalledOnce();
  expect(loadPending()?.pending).toEqual(pending);
  expect(world).not.toHaveBeenCalled();
});

test("confirmation for damaged data preserves a replacement in another tab", async () => {
  const { game, click, world } = pendingStartup("ko");
  const key = "abraxas:pending-command", { status } = translations("ko").moka;
  localStorage.setItem(key, "null");
  await game.startServer();
  click(status.useCurrent);
  localStorage.setItem(key, "{}");
  click(status.discard);
  expect(localStorage.getItem(key)).toBe("{}");
  expect(world).not.toHaveBeenCalled();
});

test.each([[422, "invalid_transition"], [422, "other"], [403, "invalid_transition"], [503, "invalid_transition"]] as const)(
  "only offers to drop a confirmed rejection after loading the owned play (%i %s)", async (http, code) => {
    const { game, panel, click, pending, fetcher, world } = pendingStartup("en", "current-id", http, code);
    const { status } = translations("en").moka;
    fetcher.mockResolvedValueOnce(Response.json(game.snapshot)).mockResolvedValueOnce(Response.json(game.snapshot));
    await game.startServer();
    expect(loadPending()?.pending).toEqual(pending);
    expect(fetcher.mock.calls.at(-1)![0]).toBe("/v1/plays/current-id/commands");
    if (http === 422 && code === "invalid_transition") {
      expect(panel.mock.calls.at(-1)![0]).toBe(status.rejectedPending);
      click(status.useCurrent);
      click(status.discard);
      await vi.waitFor(() => expect(world).toHaveBeenCalledOnce());
      expect(loadPending()).toBeNull();
    } else {
      expect(panel.mock.calls.at(-1)![0]).toBe(status.retry);
      expect(world).not.toHaveBeenCalled();
    }
  });

test("a stale discard confirmation cannot delete another tab's pending action", async () => {
  const { game, click, pending } = pendingStartup("ko");
  const { status } = translations("ko").moka;
  await game.startServer();
  click(status.useCurrent);
  clearPending("old", pending.key);
  const other = { ...pending, key: crypto.randomUUID() };
  savePending("another", other);
  click(status.discard);
  expect(loadPending()).toEqual({ playId: "another", pending: other });
});

test("a blocked device save offers a storage retry and never sends an unrecorded command", async () => {
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => { throw new DOMException("full", "QuotaExceededError"); } });
  const fetcher = vi.fn();
  vi.stubGlobal("fetch", fetcher);
  onTestFinished(() => { vi.unstubAllGlobals(); });
  const panel = vi.fn(), after = vi.fn(), { status } = translations("en").moka;
  const game = Object.assign(Object.create(Game.prototype), {
    state: { lang: "en" }, snapshot: { playId: "play", revision: 0 }, panel, token: 0,
  });
  await game.command({ kind: "finish_segment" }, after);
  expect(panel.mock.calls[0]![0]).toBe(status.savingProgress);
  expect(panel.mock.calls.at(-1)![0]).toBe(status.storage);
  expect(panel.mock.calls.at(-1)![1][0][0]).toBe(status.tryAgain);
  expect(fetcher).not.toHaveBeenCalled();
  expect(after).not.toHaveBeenCalled();
});

test("startup accepts the server answer when a different tab has already answered", async () => {
  const data = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => data.set(key, value), removeItem: (key: string) => data.delete(key) });
  onTestFinished(() => { vi.unstubAllGlobals(); });
  const saved = { ...fixture.initial, playId: "same", segment: "prologue", revision: 1, answers: [{ id: "prologue_01", pick: "a" }] };
  savePending("same", { key: crypto.randomUUID(), expectedRevision: 0, command: { kind: "choice", itemId: "prologue_01", pick: "b" } });
  const fetcher = vi.fn().mockResolvedValueOnce(Response.json(saved)).mockResolvedValueOnce(Response.json(saved))
    .mockResolvedValueOnce(Response.json({ error: "choice_locked" }, { status: 409 })).mockResolvedValueOnce(Response.json(saved));
  vi.stubGlobal("fetch", fetcher);
  configurePlayTransport({ auth: { getIdToken: async () => "token" }, baseUrl: "/v1" });
  const game = Object.assign(Object.create(Game.prototype), {
    state: { lang: "ko" }, panel: vi.fn(), world: vi.fn(), loadDisplay: vi.fn(), applySnapshot: vi.fn(() => true),
  });
  await game.startServer();
  expect(loadPending()).toBeNull();
  expect(game.applySnapshot).toHaveBeenLastCalledWith(saved);
  expect(game.panel.mock.calls.at(-1)[0]).toBe(translations("ko").moka.status.otherTab);
  game.panel.mock.calls.at(-1)[1][0][1]();
  expect(game.world).toHaveBeenCalledOnce();
  expect(fetcher).toHaveBeenCalledTimes(4);
});

test("a live conflict leaves the interrupted opening and resumes the server play", async () => {
  const data = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => data.set(key, value), removeItem: (key: string) => data.delete(key) });
  onTestFinished(() => { vi.unstubAllGlobals(); });
  const saved = { ...fixture.initial, contentVersion: __CONTENT_VERSION__, playId: "live", segment: "prologue", revision: 1, answers: [{ id: "prologue_01", pick: "a" }] };
  vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(Response.json({ error: "choice_locked" }, { status: 409 })).mockResolvedValueOnce(Response.json(saved)));
  configurePlayTransport({ auth: { getIdToken: async () => "token" }, baseUrl: "/v1" });
  const game = Object.assign(Object.create(Game.prototype), {
    state: { lang: "ko", segment: "prologue" }, snapshot: { playId: "live", revision: 0 }, openingActive: true,
    panel: vi.fn(), applySnapshot: vi.fn(() => true), title: vi.fn(), clearViews: vi.fn(), startServer: vi.fn(),
    overlay: { querySelector: () => null }, settingsMenu: {}, village: { cancelStory: vi.fn() },
  });
  const after = vi.fn();
  await game.command({ kind: "choice", itemId: "prologue_01", pick: "b" }, after);
  expect(game.panel.mock.calls[0]).toEqual([translations("ko").moka.status.saving, [], "saving"]);
  expect(game.panel.mock.calls.at(-1)[0]).toBe(translations("ko").moka.status.otherTab);
  game.panel.mock.calls.at(-1)[1][0][1]();
  expect(game.openingActive).toBe(false);
  expect(game.startServer).toHaveBeenCalledOnce();
  expect(after).not.toHaveBeenCalled();
  expect(loadPending()).toBeNull();
});

test("retrying with a different pending answer resumes its play without applying the wrong callback", async () => {
  const data = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => data.set(key, value) });
  onTestFinished(() => { vi.unstubAllGlobals(); });
  const game = Object.assign(Object.create(Game.prototype), {
    state: { lang: "ko" }, snapshot: { playId: "same", revision: 0 }, panel: vi.fn(), restart: vi.fn(), startServer: vi.fn(),
  });
  const pending = { key: crypto.randomUUID(), expectedRevision: 0, command: { kind: "choice" as const, itemId: "prologue_01", pick: "a" as const } };
  savePending("same", pending);
  const after = vi.fn();
  await game.command({ ...pending.command, pick: "b" }, after, true);
  expect(game.startServer).toHaveBeenCalledOnce();
  expect(after).not.toHaveBeenCalled();
  expect(loadPending()?.pending).toEqual(pending);
});

test("a late save error cannot replace the title after returning to it", async () => {
  const game = Object.assign(Object.create(Game.prototype), {
    state: { lang: "ko" }, token: 2, snapshot: { playId: "play", revision: 0 },
    panel: vi.fn(), reloadDialogue: vi.fn(),
  });
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => { throw new Error("offline"); } });
  onTestFinished(() => { vi.unstubAllGlobals(); });
  const pending = game.command({ kind: "choice", itemId: "prologue_01", pick: "a" }, vi.fn());
  game.token++;
  await pending;
  expect(game.panel).toHaveBeenCalledOnce();
  expect(game.reloadDialogue).toBeNull();
});

test("only an explicit restart of the current server ending creates a new play", async () => {
  const ended = { ...fixture.initial, playId: "old", segment: "result" };
  const fresh = { ...fixture.initial, playId: "new", replay: true, segment: "prologue" };
  const fetcher = vi.fn().mockResolvedValueOnce(Response.json(ended))
    .mockResolvedValueOnce(Response.json(ended)).mockResolvedValueOnce(Response.json(fresh))
    .mockResolvedValueOnce(Response.json(fresh));
  vi.stubGlobal("localStorage", { getItem: () => null });
  vi.stubGlobal("fetch", fetcher);
  onTestFinished(() => { vi.unstubAllGlobals(); });
  configurePlayTransport({ auth: { getIdToken: async () => "token" }, baseUrl: "/v1" });
  const game = Object.assign(Object.create(Game.prototype), {
    state: { lang: "ko" }, panel: vi.fn(), world: vi.fn(), loadDisplay: vi.fn(),
    applySnapshot: vi.fn(() => true),
  });
  await game.startServer();
  expect(game.applySnapshot).toHaveBeenLastCalledWith(ended);
  await game.startServer("old");
  expect(game.applySnapshot).toHaveBeenLastCalledWith(fresh);
  expect(game.resumed).toBe(false);
  await game.startServer("old");
  expect(game.resumed).toBe(false);
  expect(fetcher.mock.calls.map(([url, init]) => [init.method, url])).toEqual([
    ["GET", "/v1/plays/current"], ["GET", "/v1/plays/current"], ["POST", "/v1/plays"], ["GET", "/v1/plays/current"],
  ]);
  expect(game.world).toHaveBeenCalledTimes(3);
});

test("settings preserves toggle focus and returns from credits to the same control", async () => {
  const focused = vi.fn(), credits = translations("ko").ui.hud.credits;
  const nodes: { tag: string; textContent: string; href: string; target: string; rel: string; listeners: Record<string, () => void> }[] = [];
  const element = (tag = "div") => { const node = { tag, textContent: "", href: "", target: "", rel: "", listeners: {} as Record<string, () => void>, focus: () => focused(node.textContent), append: (value: { textContent: string }) => { if (tag === "button") node.textContent += value.textContent; }, replaceChildren: vi.fn(), setAttribute: vi.fn(), querySelector: () => null, addEventListener: (name: string, action: () => void) => { node.listeners[name] = action; } }; nodes.push(node); return node; };
  vi.stubGlobal("document", { createElement: element });
  const game = Object.assign(Object.create(Game.prototype), { state: { lang: "ko" }, autoAdvance: false, controls: { setActive: vi.fn() }, village: { setEnabled: vi.fn() }, overlay: element(), settingsMenu: element(), settingsButton: element() });
  try {
    game.settings();
    expect(focused).toHaveBeenLastCalledWith(translations("ko").ui.hud.close);
    const auto = nodes.find(node => node.textContent === "자동 넘김 꺼짐")!;
    focused.mockClear();
    await auto.listeners.click!();
    expect(auto.textContent).toBe("자동 넘김 켜짐");
    expect(focused).not.toHaveBeenCalled();
    nodes.find(node => node.tag === "button" && node.textContent === credits)!.listeners.click!();
    expect(nodes.some(node => node.textContent.includes("〈고요한 물결〉"))).toBe(true);
    expect(nodes.some(node => node.textContent === "CC BY 3.0")).toBe(false);
    expect(nodes.find(node => node.textContent === "오프닝 소리 출처")).toMatchObject({ href: "/cinematics/prelude-v9-credits.txt", target: "_blank", rel: "noopener noreferrer" });
    nodes.find(node => node.tag === "button" && node.textContent === "뒤로")!.listeners.click!();
    expect(focused).toHaveBeenLastCalledWith(credits);
  } finally { vi.unstubAllGlobals(); }
});

test("title, settings and credits offer narration only in a language with a recording and keep the preference", async () => {
  vi.spyOn(narration, "narrationAvailable").mockImplementation(lang => lang === "en");
  type Node = { textContent: string; className: string; children: Node[]; listeners: Record<string, () => unknown> };
  const element = () => {
    const node = {
      textContent: "", className: "", children: [] as Node[], listeners: {} as Record<string, () => unknown>, dataset: {}, classList: { add: vi.fn() },
      append: (...children: Node[]) => { node.children.push(...children); }, prepend: (...children: Node[]) => { node.children.unshift(...children); },
      replaceChildren: (...children: Node[]) => { node.children = children; },
      setAttribute: vi.fn(), focus: vi.fn(), querySelector: () => null, addEventListener: (name: string, action: () => unknown) => { node.listeners[name] = action; },
    };
    return node;
  };
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => store.set(key, value) });
  vi.stubGlobal("document", { createElement: element, documentElement: {} });
  vi.stubGlobal("window", {}); vi.stubGlobal("navigator", { userAgent: "" });
  onTestFinished(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });
  const overlay = element(), settingsMenu = element();
  const game = Object.assign(Object.create(Game.prototype), {
    state: { lang: "en" }, token: 0, overlay, settingsMenu, settingsButton: element(), updateHud: vi.fn(),
    controls: { setActive: vi.fn() }, village: { setEnabled: vi.fn() },
  });
  const texts = (node: Node): Node[] => [node, ...node.children.flatMap(texts)];
  const voice = (root: Node) => texts(root).find(node => node.textContent.startsWith(`${translations(game.state.lang).ui.hud.narration}${root === overlay ? ":" : " "}`));
  const credit = () => { game.settings("credits"); return texts(settingsMenu).some(node => node.textContent === translations(game.state.lang).ui.hud.creditsNarration); };
  const title = () => { game.panel("Title\n\nSubtitle", [], "title"); return voice(overlay); };
  const settings = () => { game.settings(); return voice(settingsMenu); };

  const onTitle = title()!;
  expect(onTitle.textContent).toBe("Narration: Off");
  await onTitle.listeners.click!();
  expect(onTitle.textContent).toBe("Narration: On");
  expect(settings()!.children[0]!.textContent).toBe("On");
  expect(credit()).toBe(true);

  game.toggleLanguage();
  expect([title(), settings(), credit()]).toEqual([undefined, undefined, false]);
  expect(store.get("abraxas-narration")).toBe("on");

  game.toggleLanguage();
  expect(title()!.textContent).toBe("Narration: On");
  const inSettings = settings()!;
  await inSettings.listeners.click!();
  expect(inSettings.children.at(-1)!.textContent).toBe("Off");
  expect(store.get("abraxas-narration")).toBe("off");
});

test("the last confirmed placement unlocks the transition to the next board", () => {
  const saved: (() => void)[] = [];
  const confirm = vi.fn(), next = vi.fn();
  const game = Object.assign(Object.create(Game.prototype), {
    activeBoard: { confirm, refresh: vi.fn() },
    command: (_command: unknown, apply: () => void) => saved.push(apply),
  });
  game.sendChain([{ kind: "place" }, { kind: "place" }], next);
  expect(saved).toHaveLength(1);
  saved[0]!();
  expect(saved).toHaveLength(2);
  expect(confirm).not.toHaveBeenCalled();
  saved[1]!();
  expect(confirm).toHaveBeenCalledExactlyOnceWith(next);
  expect(next).not.toHaveBeenCalled();
});

test.each(["lumi", "moka"] as const)("the %s confirmation follows an open dialogue's language", async npc => {
  const ink = new Compiler(`-> END\n=== ${npc}_report ===\nGood night.\n-> END`).Compile().ToJson()!;
  vi.stubGlobal("fetch", async () => new Response(ink));
  onTestFinished(() => { vi.unstubAllGlobals(); });
  const snapshot = structuredClone(fixture.initial) as PlaySnapshot;
  snapshot.segment = `ep_${npc}`; snapshot[npc].phase = "report";
  const panel = vi.fn(), command = vi.fn();
  const game = Object.assign(Object.create(Game.prototype), { snapshot, state: { lang: "ko" }, panel, command, token: 0, village: { setDemiMode: vi.fn() } });
  if (npc === "moka") game.interactMoka("B"); else game.interactResident("lumi", "A");
  await vi.waitFor(() => expect(panel).toHaveBeenCalledOnce());
  expect(game.village.setDemiMode).toHaveBeenCalledWith("sit");
  expect(panel.mock.calls[0]![1][0][0]).toBe(translations("ko").ui.finishErrand);
  game.state.lang = "en"; game.reloadDialogue();
  await vi.waitFor(() => expect(panel).toHaveBeenCalledTimes(2));
  const [label, finish] = panel.mock.calls[1]![1][0];
  expect(label).toBe(translations("en").ui.finishErrand);
  expect(command).not.toHaveBeenCalled();
  finish();
  expect(command).toHaveBeenCalledOnce();
});

test("the lantern hint names the manual action, and only a confirmed link advances the diagram", () => {
  const snapshot = structuredClone(fixture.initial) as PlaySnapshot;
  snapshot.segment = "ep_or"; snapshot.or.phase = "lantern_link";
  const panel = vi.fn(), world = vi.fn(), command = vi.fn();
  const game = Object.assign(Object.create(Game.prototype), {
    snapshot, state: { lang: "ko" }, panel, command, world,
    residentNarrative: (_npc: string, _knot: string, after: () => void) => after(),
  });
  const targetId = "or-lantern-link";
  game.interactResident("or", targetId);
  panel.mock.calls[0]![1][1][1]();
  expect(panel.mock.calls[1]![0]).toContain(panel.mock.calls[1]![1][0][0]);
  game.state.lang = "en"; game.reloadDialogue();
  const [hint, actions] = panel.mock.calls[2]!;
  expect(hint).toContain(actions[0][0]);
  expect(command).not.toHaveBeenCalled();
  actions[0][1]();
  expect(command).toHaveBeenCalledExactlyOnceWith({ kind: "act", targetId }, expect.any(Function));
  expect(world).not.toHaveBeenCalled();
  command.mock.calls[0]![1]();
  expect(world).toHaveBeenCalledOnce();
});

test("resident interaction uses the confirmed branch and rejects inactive targets", () => {
  const snapshot = structuredClone(fixture.initial) as PlaySnapshot;
  snapshot.segment = "ep_lumi";
  snapshot.lumi.phase = "notice_first";
  snapshot.lumi.objects.notice = "player";
  snapshot.answers = [{ id: "lumi_03", pick: "a" }];
  const command = vi.fn(), world = vi.fn();
  const game = Object.assign(Object.create(Game.prototype), { snapshot, command, world, residentNarrative: (_npc: string, _knot: string, after: () => void) => after() });
  game.interactResident("lumi", "lumi-board");
  expect(command).not.toHaveBeenCalled();
  game.interactResident("lumi", "lumi-neighbor-1");
  expect(command.mock.calls[0]![0]).toEqual({ kind: "talk", targetId: "lumi-neighbor-1" });
});

test.each([
  ["confession", "demi_reveal", "showDemiLight", [2, "데미"]],
  ["ep_or", "or_completed", "showFirstBell", [1]],
] as const)("releases the retry panel before staging %s", async (file, knot, cue, args) => {
  const ink = new Compiler(`-> END\n=== ${knot} ===\n첫 줄.\n다음 줄.\n-> END`).Compile().ToJson() || "";
  vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(new Response("", { status: 503 })).mockResolvedValueOnce(new Response(ink)));
  onTestFinished(() => { vi.unstubAllGlobals(); });
  const panel = vi.fn(), signal = vi.fn();
  const game = Object.assign(Object.create(Game.prototype), {
    state: { lang: "ko", segment: file }, token: 0, panel, display: () => ({ demiCard: 2 }),
    village: { frameFarewell: vi.fn(), [cue]: signal }
  });
  await game.playKnot(file, knot, vi.fn());
  expect(signal).not.toHaveBeenCalled();
  await panel.mock.calls[0]![1][0][1]();
  expect(panel.mock.calls[1]![1][0][0]).toBe(game.ui.next);
  expect(signal).toHaveBeenCalledExactlyOnceWith(...args);
  expect(signal.mock.invocationCallOrder[0]).toBeGreaterThan(panel.mock.invocationCallOrder[1]!);
});

test.each(["ko", "en"])("closing settings while the smith dialogue loads cannot resume movement (%s)", lang => {
  const snapshot = structuredClone(fixture.initial) as PlaySnapshot;
  snapshot.segment = "ep_or"; snapshot.or.phase = "assistant";
  const village = { setEnabled: vi.fn(), setDemiMode: vi.fn(), holdResidentWork: vi.fn(() => vi.fn()) };
  const controls = { setActive: vi.fn() }, command = vi.fn();
  const game = Object.assign(Object.create(Game.prototype), {
    state: { lang, segment: "ep_or" }, snapshot, token: 0, exploring: true, command, controls, village,
    settingsMenu: { hidden: true }, overlay: { dataset: {}, replaceChildren: vi.fn() }, updateHud: vi.fn()
  });
  const pending = vi.fn(() => new Promise(() => {}));
  vi.stubGlobal("fetch", pending);
  onTestFinished(() => { vi.unstubAllGlobals(); });
  game.interactResident("or", "s2j2");
  expect(pending).toHaveBeenCalledExactlyOnceWith(`./ink/${lang}/ep_or.json`);
  expect(village.setEnabled).toHaveBeenCalledWith(false);
  game.setMenuOpen(true);
  game.setMenuOpen(false);
  expect(game.exploring).toBe(false);
  expect(controls.setActive).not.toHaveBeenCalledWith(true, lang);
  expect(village.setEnabled).not.toHaveBeenCalledWith(true);
  expect(command).not.toHaveBeenCalled();
});

test("the smith shows the diagram while speaking and puts it away before submitting the talk", () => {
  const snapshot = structuredClone(fixture.initial) as PlaySnapshot;
  snapshot.segment = "ep_or"; snapshot.or.phase = "assistant";
  const command = vi.fn(), residentNarrative = vi.fn(), release = vi.fn(), holdResidentWork = vi.fn(() => release);
  const game = Object.assign(Object.create(Game.prototype), { snapshot, command, residentNarrative, village: { holdResidentWork } });
  game.interactResident("or", "s2j2");
  expect(holdResidentWork).toHaveBeenCalledExactlyOnceWith("s2j2");
  expect(residentNarrative).toHaveBeenCalledExactlyOnceWith("or", "or_assistant", expect.any(Function));
  expect(command).not.toHaveBeenCalled();
  expect(release).not.toHaveBeenCalled();
  residentNarrative.mock.calls[0]![2]();
  expect(release).toHaveBeenCalledBefore(command);
  expect(command.mock.calls[0]![0]).toEqual({ kind: "talk", targetId: "s2j2" });
});

test.each([
  ["table", "lumi_01", "a", "lumi-table-alone"],
  ["card", "lumi_02", "b", "lumi-card-traditional"],
  ["welcome", "lumi_05", "a", "lumi-welcome-postcard"],
  ["review", "or_04", "a", "or-review-together"],
  ["review", "or_04", "b", "or-review-alone"],
] as const)("%s caption and scenery wait for a confirmed action", (phase, id, pick, targetId) => {
  const snapshot = structuredClone(fixture.initial) as PlaySnapshot;
  const npc = phase === "review" ? "or" : "lumi";
  snapshot.segment = `ep_${npc}`; snapshot[npc].phase = phase; snapshot.answers = [{ id, pick }];
  const command = vi.fn(), world = vi.fn(), residentNarrative = vi.fn(), release = vi.fn(), holdResidentWork = vi.fn(() => release);
  const game = Object.assign(Object.create(Game.prototype), { snapshot, command, world, residentNarrative, village: { holdResidentWork } });
  game.interactResident(npc, targetId);
  expect(command.mock.calls[0]![0]).toEqual({ kind: "act", targetId });
  expect(residentNarrative).not.toHaveBeenCalled();
  expect(holdResidentWork).not.toHaveBeenCalled();
  command.mock.calls[0]![1]();
  expect(holdResidentWork).toHaveBeenCalledExactlyOnceWith(targetId);
  expect(release).not.toHaveBeenCalled();
  expect(residentNarrative).toHaveBeenCalledExactlyOnceWith(npc, `${npc}_${phase}_${pick}`, expect.any(Function));
  expect(world).not.toHaveBeenCalled();
  residentNarrative.mock.calls[0]![2]();
  expect(release).toHaveBeenCalledOnce();
  expect(world).toHaveBeenCalledOnce();
});

test("snapshot sends completed and locked resident views to the world", () => {
  const snapshot = structuredClone(fixture.initial) as PlaySnapshot;
  snapshot.contentVersion = __CONTENT_VERSION__; snapshot.segment = "ep_echo";
  snapshot.lumi.phase = "completed"; snapshot.lumi.completedAt = "2026-11-02T00:00:00Z";
  const village = { setMokaView: vi.fn(), setLumiView: vi.fn(), setEchoView: vi.fn(), setOrView: vi.fn() };
  const game = Object.assign(Object.create(Game.prototype), { state: { lang: "ko" }, village });
  expect(game.applySnapshot(snapshot)).toBe(true);
  expect(village.setMokaView.mock.calls[0]![0].phase).toBe("locked");
  expect(village.setLumiView.mock.calls[0]![0].phase).toBe("completed");
  expect(village.setEchoView.mock.calls[0]![0].phase).toBe("locked");
  expect(village.setOrView.mock.calls[0]![0].phase).toBe("locked");
});

test("dialogue parser load failure offers a retry", async () => {
  vi.doMock("inkjs", () => { throw new Error("module unavailable"); });
  const ink = new Compiler("Hello.\n-> END").Compile().ToJson() || "";
  vi.stubGlobal("fetch", vi.fn(async () => new Response(ink)));
  const panel = vi.fn(), advance = vi.fn();
  const game = Object.assign(Object.create(Game.prototype), { state: { lang: "ko", segment: "title", log: [] }, story: null, resumed: false, token: 0, controls: { setActive: vi.fn() }, village: { setEnabled: vi.fn() }, save: vi.fn(), answered: () => 0, panel, advance });
  try {
    await game.open("prologue");
    expect(panel).toHaveBeenCalledOnce();
    expect(advance).not.toHaveBeenCalled();
    vi.doUnmock("inkjs");
    panel.mock.calls[0]![1][0][1]();
    await vi.waitFor(() => expect(advance).toHaveBeenCalledOnce());
  } finally {
    vi.doUnmock("inkjs");
    vi.unstubAllGlobals();
  }
});

test("title does not request ink content", () => {
  const fetcher = vi.fn(); vi.stubGlobal("fetch", fetcher);
  const game = Object.assign(Object.create(Game.prototype), { state: { lang: "ko" }, village: {}, panel: vi.fn() });
  try { game.title(); expect(fetcher).not.toHaveBeenCalled(); } finally { vi.unstubAllGlobals(); }
});

function localTitle(saved: string | null) {
  vi.stubGlobal("navigator", {});
  const storage = new Map<string, string>();
  if (saved) storage.set("abraxas-prototype", saved);
  const setItem = vi.fn((key: string, value: string) => { storage.set(key, value); });
  vi.stubGlobal("localStorage", { getItem: (key: string) => storage.get(key) ?? null, setItem });
  onTestFinished(() => { vi.unstubAllGlobals(); });
  const panel = vi.fn(), settings = vi.fn();
  const game = Object.assign(Object.create(Game.prototype), {
    state: { lang: "ko", segment: "title" }, token: 0, village: {}, panel, settings, clearViews: vi.fn(),
  });
  game.title();
  const click = (name: string) => panel.mock.calls.at(-1)![1].find(([label]: string[]) => label === name)[1]();
  return { game, storage, setItem, click, panel, settings };
}

const savedPlay = { lang: "ko", segment: "prologue", playId: "kept", log: [{ id: "prologue_01", pick: "a" }], completed: [] };
const laterPlay = JSON.stringify({ ...savedPlay, log: [...savedPlay.log, { id: "prologue_02", pick: "b" }] });

test.each([
  { display: null, name: undefined, revealed: false },
  { display: { name: 7, demiRevealed: "false" }, name: undefined, revealed: false },
  { display: { name: "bad\nname", demiRevealed: true }, name: undefined, revealed: true },
  { display: { name: "", demiRevealed: false }, name: "", revealed: false },
  { display: { name: "별", demiRevealed: {} }, name: "별", revealed: false },
])("resumes an intact play with partial display data ($display)", ({ display, name, revealed }) => {
  const raw = JSON.stringify(savedPlay);
  const { game, storage, click, setItem } = localTitle(raw);
  storage.set("abraxas-display-kept", JSON.stringify(display));
  click(translations("ko").ui.continueLocal);
  expect(game.state).toMatchObject(savedPlay);
  expect(game.display().name).toBe(name);
  expect(game.playerName).toBe(name ?? "");
  expect(game.demiRevealed).toBe(revealed);
  expect(setItem).not.toHaveBeenCalled();
  expect(storage.get("abraxas-prototype")).toBe(raw);
});

test.each([["ko", 2], ["en", 4], ["en", "3"], ["ko", 2.5], ["ko", 5]] as const)("resumes Demi's reveal in %s at the displayed card (%s)", async (lang, card) => {
  const { game, storage, panel } = localTitle(null);
  const source = readFileSync(new URL(`../../../content/ink/${lang}/confession.ink`, import.meta.url), "utf8");
  const lines = source.split("=== demi_reveal ===")[1]!.split("-> END")[0]!.trim().split(/\r?\n/);
  expect(lines).toHaveLength(4);
  const ink = new Compiler(source).Compile().ToJson()!;
  vi.stubGlobal("fetch", async () => new Response(ink));
  storage.set("abraxas-display-kept", JSON.stringify({ name: "별", demiCard: card }));
  game.state = { lang, playId: "kept", segment: "confession" };
  game.village = { setDemiMode: vi.fn(), setStoryScene: vi.fn(), showDemiLight: vi.fn() };
  game.lastWalk = async () => { throw new Error("stop"); };
  game.loadDisplay();
  panel.mockClear();
  const run = game.ending();
  await vi.waitFor(() => expect(panel).toHaveBeenCalledOnce());
  for (let i = card === 2 || card === 4 ? card : 1; i <= 4; i++) {
    const [line, buttons] = panel.mock.calls.at(-1)!;
    expect(line).toBe(lines[i - 1]);
    expect(game.village.showDemiLight).toHaveBeenLastCalledWith(i, translations(lang).ui.names.demi);
    expect(game.demiRevealed).toBe(i > 1);
    expect(game.display()).toEqual({ name: "별", demiCard: i > 1 ? i : undefined });
    buttons[0][1]();
  }
  await expect(run).rejects.toThrow("stop");
  expect(game.village.showDemiLight).toHaveBeenLastCalledWith(0);
  expect(game.display()).toEqual({ name: "별", demiRevealed: true });
});

test.each([0, 1])("local opening resumes only after an answer (%i saved)", count => {
  const { game, click } = localTitle(JSON.stringify({ ...savedPlay, log: savedPlay.log.slice(0, count) }));
  click(translations("ko").ui.continueLocal);
  expect(game.resumed).toBe(count > 0);
});

test.each([
  { playId: 3 }, { segment: "ep_missing" }, { segment: "gate" }, { segment: "result" }, { completed: ["lumi"] },
  { log: [null] }, { log: [{ id: "old_question", pick: "a" }] }, { log: [{ id: "prologue_01", pick: "c" }] },
  { log: [...savedPlay.log, ...savedPlay.log] }, { festivalCompanion: "echo" }, { confession: {} },
])("preserves an unreadable local play without offering a broken resume ($0)", fields => {
  const raw = JSON.stringify({ ...savedPlay, ...fields });
  const { storage, panel, setItem, settings, click } = localTitle(raw);
  const ui = translations("ko").ui;
  expect(panel.mock.calls[0]![1].map(([label]: string[]) => label)).not.toContain(ui.continueLocal);
  expect(panel.mock.calls[0]![0]).toContain(ui.localUnreadable);
  click(ui.newLocal);
  expect(settings).toHaveBeenCalledWith("newLocal");
  expect(setItem).not.toHaveBeenCalled();
  expect(storage.get("abraxas-prototype")).toBe(raw);
});

test("local progress accepts a different guardian order, including the last answer before a segment advances", () => {
  const choices = (segment: string) => data.items.filter(item => item.segment === segment).map(item => ({ id: item.id, pick: "b" }));
  const log = [...choices("prologue"), ...choices("ep_or"), ...choices("interlude_1"), ...choices("ep_echo")];
  const play = { ...savedPlay, completed: ["or"], segment: "ep_echo", log };
  const { game, click } = localTitle(JSON.stringify(play));
  click(translations("ko").ui.continueLocal);
  expect(game.state).toMatchObject(play);
});

test("switching title language remembers the preference without replacing a local play", () => {
  const { game, storage, setItem, click } = localTitle(JSON.stringify(savedPlay));
  click(translations("ko").ui.title.language);
  expect(game.state.lang).toBe("en");
  expect(setItem).toHaveBeenCalledExactlyOnceWith("abraxas-language", "en");
  expect(storage.get("abraxas-prototype")).toBe(JSON.stringify(savedPlay));
  setItem.mockImplementation(() => { throw new Error("storage unavailable"); });
  click(translations("en").ui.title.language);
  expect(game.state.lang).toBe("ko");
});

test("starting another local play asks before replacing the previous save", () => {
  const { settings, click, setItem } = localTitle(JSON.stringify(savedPlay));
  click(translations("ko").ui.newLocal);
  expect(settings).toHaveBeenCalledWith("newLocal");
  expect(setItem).not.toHaveBeenCalled();
});

test("continuing reads the latest local answers without writing the title tab's copy", () => {
  const { game, storage, setItem, click } = localTitle(JSON.stringify(savedPlay));
  storage.set("abraxas-prototype", laterPlay);
  click(translations("ko").ui.continueLocal);
  expect(game.state.log).toEqual(JSON.parse(laterPlay).log);
  expect(setItem).not.toHaveBeenCalled();
});

test.each([null, JSON.stringify(savedPlay)])("an old title or overwrite confirmation cannot replace a newer save (%s)", async original => {
  const { game, storage, setItem, panel } = localTitle(original);
  storage.set("abraxas-prototype", laterPlay);
  await game.startLocal();
  expect(setItem).not.toHaveBeenCalled();
  expect(panel.mock.calls.at(-1)![0]).toBe(translations("ko").ui.localChanged);
});

test.each([laterPlay, JSON.stringify({ ...savedPlay, playId: "other" }), null])("a stale choice never replaces a changed or cleared local play (%s)", async next => {
  const { game, storage, setItem, click, panel } = localTitle(JSON.stringify(savedPlay));
  click(translations("ko").ui.continueLocal);
  if (next) storage.set("abraxas-prototype", next);
  else storage.delete("abraxas-prototype");
  const proceed = vi.fn();
  await game.choose(data.items.find(item => item.id === "prologue_02"), "a", proceed);
  expect(setItem).not.toHaveBeenCalled();
  expect(proceed).not.toHaveBeenCalled();
  expect(game.state.log).toEqual(savedPlay.log);
  expect(panel.mock.calls.at(-1)![0]).toBe(translations("ko").ui.localChanged);
});

test("a local write checks the version after taking the lock", async () => {
  const { game, storage, click, setItem } = localTitle(JSON.stringify(savedPlay));
  click(translations("ko").ui.continueLocal);
  const request = vi.fn(async (_key: string, _options: LockOptions, commit: (lock: object) => void) => {
    storage.set("abraxas-prototype", laterPlay);
    commit({});
  });
  vi.stubGlobal("navigator", { locks: { request } });
  await game.finish();
  expect(request).toHaveBeenCalledOnce();
  expect(setItem).not.toHaveBeenCalled();
  expect(game.state.segment).toBe("prologue");
});

test("an already claimed version is protected even while storage reads are stale", async () => {
  const { game, click, setItem, panel } = localTitle(JSON.stringify(savedPlay));
  click(translations("ko").ui.continueLocal);
  const request = vi.fn(async (_key: string, options: LockOptions, commit: (lock: null) => void) => {
    expect(options.ifAvailable).toBe(true);
    commit(null);
  });
  vi.stubGlobal("navigator", { locks: { request } });
  await game.finish();
  expect(request).toHaveBeenCalledOnce();
  expect(setItem).not.toHaveBeenCalled();
  expect(panel.mock.calls.at(-1)![0]).toBe(translations("ko").ui.localChanged);
});

test("a failed local choice explains device storage and retries that choice once", async () => {
  const { game, storage, setItem, click, panel } = localTitle(JSON.stringify(savedPlay));
  click(translations("ko").ui.continueLocal);
  setItem.mockImplementationOnce(() => { throw new DOMException("full", "QuotaExceededError"); });
  const proceed = vi.fn();
  const saved = game.choose(data.items.find(item => item.id === "prologue_02"), "b", proceed);
  await vi.waitFor(() => expect(panel.mock.calls.at(-1)![0]).toBe(translations("ko").ui.localSaveFailed));
  expect(proceed).not.toHaveBeenCalled();
  expect(game.state.log).toEqual(savedPlay.log);
  game.toggleLanguage();
  game.reloadDialogue();
  click(translations("en").moka.status.tryAgain);
  await saved;
  expect(proceed).toHaveBeenCalledOnce();
  expect(JSON.parse(storage.get("abraxas-prototype")!)).toMatchObject({ ...JSON.parse(laterPlay), lang: "en" });
});

test("resident dialogue parser failure offers a retry and resumes the selected knot", async () => {
  vi.doMock("inkjs", () => { throw new Error("module unavailable"); });
  const ink = new Compiler("-> END\n=== lumi_choose_01 ===\nHello.\n-> END").Compile().ToJson() || "";
  const fetcher = vi.fn(async () => new Response(ink)); vi.stubGlobal("fetch", fetcher);
  const panel = vi.fn(), advance = vi.fn();
  const game = Object.assign(Object.create(Game.prototype), { state: { lang: "ko" }, token: 0, panel, advance, village: { setDemiMode: vi.fn() } });
  try {
    await game.residentNarrative("lumi", "lumi_choose_01", vi.fn(), true);
    expect(panel).toHaveBeenCalledOnce(); expect(advance).not.toHaveBeenCalled();
    vi.doUnmock("inkjs");
    panel.mock.calls[0]![1][0][1]();
    await vi.waitFor(() => expect(advance).toHaveBeenCalledOnce());
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(game.story).not.toBeNull();
  } finally { vi.doUnmock("inkjs"); vi.unstubAllGlobals(); }
});

test("auto-advance fires only for the panel that armed it", () => {
  vi.useFakeTimers(); vi.stubGlobal("window", { setTimeout: (fn: () => void, ms: number) => setTimeout(fn, ms) });
  vi.stubGlobal("document", { hidden: false });
  try {
    const game = Object.assign(Object.create(Game.prototype), { app: { inert: false }, token: 1, autoAdvance: true, autoTimer: 0, autoPending: null, settingsMenu: { hidden: true } });
    expect(game.autoDelay("짧다")).toBe(1200); expect(game.autoDelay("가".repeat(60))).toBe(5000); expect(game.autoDelay("가".repeat(12))).toBe(2000);
    const stale = vi.fn(); game.autoPending = { token: 1, fire: stale, ms: 1200 }; game.resumeAuto(); game.token = 2; vi.advanceTimersByTime(5000);
    expect(stale).not.toHaveBeenCalled();
    const live = vi.fn(); game.autoPending = { token: 2, fire: live, ms: 1200 }; game.resumeAuto(); game.settingsMenu.hidden = false; vi.advanceTimersByTime(5000);
    expect(live).not.toHaveBeenCalled();
    game.settingsMenu.hidden = true; game.resumeAuto(); vi.advanceTimersByTime(1199); expect(live).not.toHaveBeenCalled(); vi.advanceTimersByTime(1);
    expect(live).toHaveBeenCalledOnce();
  } finally { vi.useRealTimers(); vi.unstubAllGlobals(); }
});

test("auto-advance waits for landscape, visibility and a closed menu without restarting on scroll", () => {
  const page = { hidden: false }, app = { inert: false }, settingsMenu = { hidden: true }, fire = vi.fn();
  vi.useFakeTimers(); vi.stubGlobal("window", { setTimeout }); vi.stubGlobal("document", page);
  try {
    const game = Object.assign(Object.create(Game.prototype), {
      app, settingsMenu, token: 1, autoAdvance: true, autoTimer: 0, autoPending: { token: 1, fire, ms: 1200 },
    });
    game.resumeAuto(); vi.advanceTimersByTime(800);
    app.inert = true; game.resumeAuto(); vi.advanceTimersByTime(6500);
    expect(fire).not.toHaveBeenCalled();
    page.hidden = true; game.resumeAuto();
    app.inert = false; game.resumeAuto(); vi.advanceTimersByTime(6500);
    expect(fire).not.toHaveBeenCalled();
    settingsMenu.hidden = false; page.hidden = false; game.resumeAuto(); vi.advanceTimersByTime(6500);
    expect(fire).not.toHaveBeenCalled();
    settingsMenu.hidden = true; game.resumeAuto(); vi.advanceTimersByTime(600);
    game.resumeAuto(); vi.advanceTimersByTime(599);
    expect(fire).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1); expect(fire).toHaveBeenCalledOnce();
  } finally { vi.useRealTimers(); vi.unstubAllGlobals(); }
});

test("auto-advance gives the voice a full reading interval after a slow decode and ignores stale starts", async () => {
  vi.useFakeTimers(); vi.stubGlobal("window", { setTimeout }); vi.stubGlobal("document", { hidden: false });
  onTestFinished(() => { vi.restoreAllMocks(); vi.useRealTimers(); vi.unstubAllGlobals(); });
  vi.spyOn(narration, "playNarration").mockImplementation(() => new Promise(resolve => setTimeout(resolve, 750)));
  const fire = vi.fn();
  const game = Object.assign(Object.create(Game.prototype), {
    state: { lang: "ko" }, app: { inert: false }, settingsMenu: { hidden: true }, token: 1, autoAdvance: true,
    autoPending: { token: 1, fire, ms: 3500 },
  });
  game.resumeAuto();
  void game.narrate("awakening");
  game.resumeAuto();
  await vi.advanceTimersByTimeAsync(4249);
  expect(fire).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(fire).toHaveBeenCalledOnce();
  game.autoPending = { token: 1, fire, ms: 3500 };
  void game.narrate("awakening");
  game.token++;
  await vi.advanceTimersByTimeAsync(5000);
  expect(game.autoPending).toBeNull();
  expect(fire).toHaveBeenCalledOnce();
});

function storyCues() {
  vi.stubGlobal("fetch", async (url: string) => {
    const [, lang, file] = url.match(/ink\/(ko|en)\/(\w+)\.json/)!;
    return new Response(new Compiler(readFileSync(new URL(`../../../content/ink/${lang}/${file}.ink`, import.meta.url), "utf8")).Compile().ToJson()!);
  });
  const cues: string[] = [];
  vi.spyOn(narration, "playNarration").mockImplementation(async (cue, lang) => { cues.push(`${cue} ${lang}`); });
  vi.spyOn(sfx, "gateResonance").mockImplementation(() => { cues.push("resonance"); });
  onTestFinished(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });
  return cues;
}

test("the gate resonates on its first card and is narrated on the second, without a replay after a language switch", async () => {
  const cues = storyCues(), panel = vi.fn((line: string) => { cues.push(line.slice(0, 6)); });
  const game = Object.assign(Object.create(Game.prototype), {
    state: { lang: "en", segment: "gate", log: data.tiebreakers.map(item => ({ id: item.id, pick: "a" })) }, token: 0, panel,
    fragmentsReveal: async () => {}, fragmentTotal: () => 12, finish: vi.fn(),
    village: { setStoryScene: vi.fn(), setDemiMode: vi.fn(), lightGate: vi.fn() },
  });
  const next = () => (panel.mock.calls.at(-1) as unknown as [string, [string, () => void][]])[1][0]![1]();
  void game.lateScene();
  await vi.waitFor(() => expect(cues).toEqual(["At the", "resonance"]));
  next();
  expect(cues.slice(2)).toEqual(["Scatte", "threshold en"]);
  game.toggleLanguage();
  await game.reloadDialogue();
  expect(cues.slice(4)).toEqual(["흩어졌던 알"]);
  next();
  expect(cues).toHaveLength(6);
});

test.each([["ended", ["awakening en"]], ["skipped", []]] as const)("a film that was %s decides whether the first memory is narrated", async (outcome, expected) => {
  const cues = storyCues();
  vi.spyOn(cinematic, "playPrelude").mockResolvedValue(outcome);
  const lines: string[] = [];
  const game = Object.assign(Object.create(Game.prototype), {
    state: { lang: "en", segment: "prologue", log: [] }, token: 0, resumed: false,
    display: () => ({}), saveDisplay: vi.fn(), overlay: { querySelector: () => null },
    panel: (line: string, buttons: [string, () => void][]) => { if (!line) return; lines.push(line); if (lines.length < 4) queueMicrotask(buttons[0]![1]); },
    village: { setStoryScene: vi.fn(), setDemiMode: vi.fn(), walkOpening: async () => {} },
  });
  vi.spyOn(intro, "showIntent").mockResolvedValue(undefined);
  void game.opening();
  await vi.waitFor(() => expect(lines).toHaveLength(4));
  expect(cues).toEqual(expected);
});

test("the three mirrors are narrated once, on the card where they gather", async () => {
  const cues = storyCues();
  vi.stubGlobal("document", { createElement: () => ({ append: vi.fn(), setAttribute: vi.fn() }) });
  const game = Object.assign(Object.create(Game.prototype), {
    state: { lang: "en", segment: "result", confession: { npcId: "lumi", outcome: "aligned" } }, demiRevealed: true, token: 0,
    village: { setStoryScene: vi.fn(), setDemiMode: vi.fn() }, overlay: { prepend: vi.fn() },
    panel: (line: string, buttons: [string, () => void][]) => { cues.push(line); queueMicrotask(buttons[0]![1]); },
    result: () => cues.push("result"),
  });
  await game.ending();
  expect(cues.filter(cue => cue === "mirrors en")).toHaveLength(1);
  expect(cues.slice(-4)).toEqual(["The scattered stars gather into three mirrors.", "mirrors en", expect.stringMatching(/^You: .+/), "result"]);
});

test("every mirror opens with the same chime for every archetype and outcome", () => {
  const panel = vi.fn(), chime = vi.spyOn(sfx, "mirror").mockImplementation(() => {});
  onTestFinished(() => { vi.restoreAllMocks(); });
  const answers = [...data.items, ...data.tiebreakers].map(item => ({ id: item.id, pick: "a" }));
  const types = Object.keys(translations("ko").ui.result.archetypes);
  expect(types).toHaveLength(16);
  for (const type of types) for (const outcome of ["aligned", "crossed"]) for (const card of [0, 1, 2]) {
    chime.mockClear(); panel.mockClear();
    const game = Object.assign(Object.create(Game.prototype), {
      state: { lang: "ko", log: [] }, panel, overlay: { querySelectorAll: () => [] },
      snapshot: { playId: "p", answers, confession: { npcId: "echo", idealAura: "spark", idealBond: "horizon", reason: "both", outcome }, result: { type, modifier: "today", resonantNpcId: "lumi", resonantType: "IHVC" } },
    });
    game.result(card);
    expect(chime.mock.calls).toEqual([[]]);
    expect(chime.mock.invocationCallOrder[0]).toBeGreaterThan(panel.mock.invocationCallOrder[0]!);
  }
});

test("every panel change and language switch ends the narration", () => {
  const stop = vi.spyOn(narration, "stopNarration");
  onTestFinished(() => { vi.restoreAllMocks(); });
  const game = Object.assign(Object.create(Game.prototype), {
    state: { lang: "en" }, overlay: { replaceChildren: vi.fn() }, village: { setEnabled: vi.fn() },
    controls: { setActive: vi.fn() }, updateHud: vi.fn(), token: 0,
  });
  game.panel("", []);
  expect(stop).toHaveBeenCalledTimes(1);
  game.toggleLanguage();
  expect(stop.mock.calls.length).toBeGreaterThan(1);
});

type FakeNode = {
  tag: string; id: string; className: string; textContent: string; title: string; disabled: boolean; children: FakeNode[]; childNodes: FakeNode[];
  attributes: Record<string, string>; append(...nodes: FakeNode[]): void;
};
function fakeNode(tag = "div"): FakeNode {
  const children: FakeNode[] = [], attributes: Record<string, string> = {};
  let text = "";
  return {
    tag, id: "", className: "", title: "", disabled: false, children, attributes,
    get textContent() { return text + children.map(child => child.textContent).join(""); },
    set textContent(value: string) { text = value; children.length = 0; },
    get childNodes() { return text ? [{ textContent: text } as FakeNode, ...children] : children; },
    append(...nodes: FakeNode[]) { children.push(...nodes); },
    prepend(...nodes: FakeNode[]) { children.unshift(...nodes); },
    remove() {},
    replaceChildren(...nodes: FakeNode[]) { text = ""; children.splice(0, children.length, ...nodes); },
    setAttribute(name: string, value: string) { attributes[name] = value; },
    addEventListener() {}, focus() {}, querySelector: () => null, toggleAttribute() {}, getBoundingClientRect: () => ({ top: 0 }),
    style: {}, dataset: {}, classList: { add() {}, toggle() {} },
  } as unknown as FakeNode;
}
/** What a screen reader says for a node named by its content. */
const spokenName = (node: FakeNode): string => node.attributes["aria-hidden"] === "true" ? ""
  : node.attributes["aria-label"] ?? (node.children.length ? node.children.map(spokenName).filter(Boolean).join(" ") : node.textContent);

function dialogueGame(lang: "ko" | "en", extra: object = {}) {
  vi.stubGlobal("document", { createElement: fakeNode, documentElement: {} });
  onTestFinished(() => { vi.unstubAllGlobals(); });
  const overlay = fakeNode();
  const game = Object.assign(Object.create(Game.prototype), {
    state: { lang }, overlay, controls: { setActive: vi.fn() }, village: { setEnabled: vi.fn(), focusSpeaker: vi.fn() }, updateHud: vi.fn(), token: 0, ...extra,
  });
  return { game, panel: () => overlay.children[0]!, overlay };
}

test.each([
  ["ko", "포무: 빵이 다 구워졌어.", "포무 빵이 다 구워졌어. , 계속"],
  ["en", "Pomu: The bread is ready.", "Pomu The bread is ready. , Next"],
  ["ko", "바람이 잔잔해졌다.", "바람이 잔잔해졌다. , 계속"],
] as const)("a screen reader hears the speaker and the line on the continue panel (%s, %s)", (lang, line, spoken) => {
  const { game, panel } = dialogueGame(lang);
  game.panel(line, [[game.ui.next, vi.fn()]]);
  expect(panel().attributes.role).toBe("button");
  expect(spokenName(panel())).toBe(spoken);
});

test("a colon within an English situation stays in the narration", () => {
  const { game, panel } = dialogueGame("en");
  const item = translations("en").items.prologue_02!;
  game.panel(item.situation, Object.values(item.picks).map(label => [label, vi.fn(), "prologue_02"]));
  expect(panel().children.some(node => node.className === "speaker")).toBe(false);
  expect(panel().children.find(node => node.textContent === item.situation)).toBeDefined();
});

test("the player's ink tag is matched apart from the name on screen", () => {
  const names = translations("ko").ui.names, original = names.player;
  expect(original).toBe("별의 아이");
  onTestFinished(() => { names.player = original; });
  const { game, panel, overlay } = dialogueGame("ko", { playerName: "" });
  const speaker = (line: string) => {
    game.panel(line, []);
    expect(overlay.children.find(node => node.attributes["data-portrait"])?.attributes["data-portrait"], line).toBe("player");
    return panel().children.find(node => node.className === "speaker")!.textContent;
  };
  for (const name of ["주인공", "별의 아이"]) {
    names.player = name;
    // Ink lines keep their tag; the reaction after a choice is written with the display name.
    expect(speaker("주인공: 여긴 어디지?")).toBe(name);
    expect(speaker(`${name}: 이쪽이 끌려.`)).toBe(name);
    game.playerName = "하루";
    expect(speaker("주인공: 여긴 어디지?")).toBe("하루");
    expect(speaker(`${name}: 이쪽이 끌려.`)).toBe("하루");
    game.playerName = "";
  }
});

test.each(["ko", "en"] as const)("keeps media toggles together without fullscreen (%s)", lang => {
  const { game } = dialogueGame(lang, { settingsMenu: fakeNode(), settingsButton: fakeNode() });
  const { hud } = translations(lang).ui;
  game.settings();
  const card = game.settingsMenu.children[0] as FakeNode;
  const media = card.children.find(child => child.className === "settings-media");
  expect(media?.children.map(spokenName)).toEqual([hud.sound, hud.narration]);
  expect(card.children.slice(-3).map(spokenName)).toEqual([hud.howTo, hud.credits, hud.restart]);
});

test.each(["ko", "en"] as const)("confirmations open with a short question and explain it below (%s)", lang => {
  const { game } = dialogueGame(lang, { settingsMenu: fakeNode(), settingsButton: fakeNode() });
  const { hud, result, confirmNewLocal } = translations(lang).ui;
  for (const [page, copy] of [["confirm", hud.confirm], ["resultRestart", result.confirmRestart], ["newLocal", confirmNewLocal]] as const) {
    game.settings(page);
    const card = game.settingsMenu.children[0] as FakeNode, [heading, body] = card.children;
    expect([heading!.tag, body!.tag]).toEqual(["h2", "p"]);
    expect(heading!.textContent).toMatch(/^[^\n.?]+\?$/);
    expect(card.attributes["aria-label"]).toBe(heading!.textContent);
    expect(card.attributes["aria-describedby"]).toBe(body!.id);
    // Nothing the player is warned about is lost in the split.
    const words = (text: string) => text.split(/\s+/).sort();
    expect(words(`${heading!.textContent} ${body!.textContent}`)).toEqual(words(copy));
  }
  game.settings("howTo");
  expect(game.settingsMenu.children[0].attributes).not.toHaveProperty("aria-describedby");
  expect(confirmCopy("Sure?")).toEqual({ question: "Sure?", detail: "" });
});

test("the goal's name keeps its visible lines and says what a press does", () => {
  const { game } = dialogueGame("en", {
    exploring: true, targets: ["plaza"], goal: fakeNode("button"), hudTop: fakeNode(), mapButton: fakeNode(), settingsButton: fakeNode(),
    fragmentChip: fakeNode(), syncFragments: vi.fn(), fragmentTotal: () => 0, state: { lang: "en", segment: "festival", log: [] },
  });
  delete game.updateHud;
  const { hud, map } = translations("en").ui;
  const name = () => { game.updateHud(); return game.goal.attributes["aria-label"]; };
  expect(name()).toBe(`${hud.goal.festival}, ${map.go}`);
  game.targets = ["A", "B"];
  expect(name()).toBe(`${hud.goal.festival}, ${map.open}`);
  game.targets = [];
  expect(name()).toBe(hud.goal.festival);
  game.targets = ["B"];
  game.showErrandGoal = (goal: string) => { game.goal.textContent = goal; const line = fakeNode(); line.textContent = "Carrying: bread"; game.goal.append(line); };
  game.snapshot = { ...structuredClone(fixture.initial), segment: "ep_moka" };
  expect(name()).toMatch(/^.+, Carrying: bread, /);
  expect(name().endsWith(`, ${map.go}`)).toBe(true);
});

test.each(["ko", "en"] as const)("prompts for a name in %s only while the hub shows multiple routes", lang => {
  const { game } = dialogueGame(lang, {
    exploring: true, targets: ["B", "D"], goal: fakeNode("button"), hudTop: fakeNode(), mapButton: fakeNode(), settingsButton: fakeNode(),
    fragmentChip: fakeNode(), syncFragments: vi.fn(), fragmentTotal: () => 3, state: { lang, segment: "hub", log: [] },
    settingsMenu: { hidden: true }, direction: { after: vi.fn() },
  });
  delete game.updateHud;
  const { map, hud, npc } = translations(lang).ui;
  game.updateHud();
  expect(game.routes.children.map((button: FakeNode) => button.textContent)).toEqual([npc.moka, npc.or]);
  const faces = game.routes.children.map((button: FakeNode) => button.children.find(node => node.tag === "img"));
  expect(faces).toMatchObject([{ alt: "", src: expect.stringContaining("/pomu.webp") }, { alt: "", src: expect.stringContaining("/tors.webp") }]);
  const ready = game.routes.classList.add = vi.fn();
  faces[1].onload();
  expect(ready).not.toHaveBeenCalled();
  faces[0].onload();
  expect(ready).toHaveBeenCalledWith("with-faces");
  expect(game.goal.textContent).toBe(map.choose);
  expect(spokenName(game.goal)).toBe(`${map.choose} ${map.open}`);
  game.targets = ["D"];
  game.updateHud();
  expect(game.routes).toBeUndefined();
  expect(spokenName(game.goal)).toBe(`${hud.goal.hub}, ${map.go}`);
});

test.each(["ko", "en"] as const)("names the confirmed destination and errand stage in %s independently of carrying", lang => {
  const { game } = dialogueGame(lang, {
    exploring: true, targets: ["moka-display"], goal: fakeNode("button"), hudTop: fakeNode(), mapButton: fakeNode(), settingsButton: fakeNode(),
    fragmentChip: fakeNode(), syncFragments: vi.fn(), fragmentTotal: () => 3, state: { lang, segment: "ep_moka", log: [] },
    snapshot: { segment: "ep_moka", answers: [], moka: { phase: "arrange", basket: "delivered", placements: {} } },
  });
  delete game.updateHud;
  game.updateHud();
  const { ui, moka } = translations(lang);
  expect(game.destination).toBe(moka.items["moka-display"]);
  expect(game.goal.children[0].textContent).toBe(moka.items["moka-display"]);
  expect(game.goal.attributes["aria-label"]).toContain(ui.hud.errandStage.replace("{n}", "3").replace("{max}", "5"));
  expect(game.goal.children.at(-1).dataset.label).toBe(lang === "ko" ? "심부름" : "Errand");
  expect(game.goal.attributes["aria-label"]!.match(/심부름|Errand/g)).toHaveLength(1);
  expect(game.goal.children.at(-1).children.filter((dot: FakeNode) => dot.className === "reached")).toHaveLength(3);
  expect(game.fragmentChip.textContent).toBe(game.fragmentText("fragments", 3));
  game.snapshot = null;
  game.updateHud();
  expect(game.destination).toBeUndefined();
  expect(game.goal.children).toHaveLength(0);
});
