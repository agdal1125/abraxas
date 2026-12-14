import { expect, onTestFinished, test, vi } from "vitest";
import { readFileSync } from "node:fs";
import { Game } from "./game";
import * as memorySky from "./memory-sky";
import * as shareCard from "./share-card";
import * as plays from "../net/plays";
import { configurePlayTransport } from "../net/plays";
import fixture from "../../../content/quests/fixtures/lumi-errand.json";
import balanced from "../../../content/scoring/golden/balanced.json";
import type { PlaySnapshot } from "../core/play";
declare const __CONTENT_VERSION__: string;
import { Compiler } from "inkjs/full";
import { data, translations } from "../content";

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

test.each(["ko", "en"])("measured prompts appear once with their choices, including the split festival opening (%s)", async lang => {
  const source = readFileSync(new URL(`../../../content/ink/${lang}/festival.ink`, import.meta.url), "utf8");
  const story = new Compiler(source).Compile();
  const ink = story.ToJson()!;
  vi.stubGlobal("fetch", async () => new Response(ink));
  onTestFinished(() => { vi.unstubAllGlobals(); });
  const cards: [string, number][] = [];
  const game = Object.assign(Object.create(Game.prototype), {
    state: { lang, segment: "festival", log: [] }, token: 0, village: { storyWalking: false },
    panel: (line: string, buttons: [string, () => void][]) => {
      cards.push([line, buttons.length]);
      if (buttons.length === 1 && buttons[0]![0] === translations(lang).ui.next) buttons[0]![1]();
      else game.openingDone();
    },
  });
  for (const [scene, item] of [["festival_intro", "festival_01"], ["festival_02", "festival_02"]] as const) {
    story.ChoosePathString(scene);
    const lines: string[] = [];
    while (story.canContinue) lines.push(story.Continue()!.trim());
    cards.length = 0;
    if (scene !== item) await game.narrative("festival", scene);
    await game.narrative("festival", item, true);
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

function switchableDialogue(file: string) {
  const compiled = new Map(["ko", "en"].map(lang => {
    const script = readFileSync(new URL(`../../../content/ink/${lang}/${file}.ink`, import.meta.url), "utf8");
    return [lang, new Compiler(script).Compile().ToJson()!];
  }));
  vi.stubGlobal("fetch", async (url: string) => new Response(compiled.get(url.split("/")[2]!)));
  onTestFinished(() => { vi.unstubAllGlobals(); });
  const panel = vi.fn(), village = {
    walkOpening: vi.fn(), setDemiMode: vi.fn(), storyGesture: vi.fn(),
    showKeepsake: vi.fn(), clearKeepsake: vi.fn(),
  };
  const game = Object.assign(Object.create(Game.prototype), {
    state: { lang: "ko", segment: file, log: [] }, token: 0, panel, village, snapshot: {}, offerGreeting: vi.fn(),
  });
  const card = () => panel.mock.calls.at(-1)!;
  const next = () => card()[1][0][1]();
  const language = (lang: string) => { game.state.lang = lang; game.reloadDialogue(); };
  return { game, village, panel, card, next, language };
}

test("Demi looks to the gate on the last line in the court", async () => {
  const { game, village, panel, next, language } = switchableDialogue("festival");
  const look = vi.fn(); Object.assign(village, { lookToGate: look });
  const reading = game.narrative("festival", "festival_outro");
  await vi.waitFor(() => expect(panel).toHaveBeenCalledOnce());
  next();
  expect(look).not.toHaveBeenCalled();
  next();
  language("en");
  await vi.waitFor(() => expect(panel).toHaveBeenCalledTimes(4));
  expect(look).toHaveBeenCalledOnce();
  next(); await reading;
});

test("completion relabels the last piece in place without repeating the gesture", async () => {
  const { game, village, panel, next, language } = switchableDialogue("gate");
  const receive = vi.fn(), count = vi.fn(), caption = vi.fn();
  Object.assign(village, { receiveShell: receive, setFragments: count });
  Object.assign(game, { fragmentTotal: () => 12, fragmentCaption: caption });
  const reading = game.narrative("gate", "gate_outro");
  await vi.waitFor(() => expect(panel).toHaveBeenCalledOnce());
  expect(count).toHaveBeenCalledWith(12);
  expect(caption).toHaveBeenCalledWith(expect.stringContaining("가슴"), 12);
  language("en");
  await vi.waitFor(() => expect(caption).toHaveBeenCalledWith(expect.stringContaining("chest"), 12));
  expect(receive).toHaveBeenCalledOnce();
  next(); next(); next();
  await reading;
  expect(village.storyGesture.mock.calls).toEqual([[null]]);
});

test("changing language mid-stride keeps the same line and waits for Demi exactly once", async () => {
  const { game, village, panel, card, next, language } = switchableDialogue("prologue");
  let arrive!: () => void;
  const remove = vi.fn(), voice = vi.fn();
  Object.assign(game, { overlay: { replaceChildren: remove }, clearAuto: vi.fn() });
  Object.assign(village, { storyWalking: true, setVoice: voice });
  village.walkOpening.mockImplementation(() => new Promise<void>(resolve => { arrive = resolve; }));
  const finished = vi.fn();
  const walking = game.narrative("prologue", "demi_follow").then(finished);
  await vi.waitFor(() => expect(panel).toHaveBeenCalledOnce());
  next(); next();
  expect(card()[0]).toContain("강아지");
  language("en"); language("ko"); language("en");
  await vi.waitFor(() => expect(panel.mock.calls.length).toBeGreaterThan(3));
  expect(card()[0]).toContain("white puppy");
  expect(village.storyGesture.mock.calls).toEqual([["sleep"], ["rise"]]);
  expect(village.walkOpening).toHaveBeenCalledOnce();
  expect(finished).not.toHaveBeenCalled();
  next();
  expect(remove).not.toHaveBeenCalled();
  next();
  await Promise.resolve();
  expect(finished).not.toHaveBeenCalled();
  expect(remove).toHaveBeenCalledOnce();
  expect(game.clearAuto).toHaveBeenCalledOnce();
  expect(voice).toHaveBeenCalledWith(null);
  arrive();
  await walking;
  expect(finished).toHaveBeenCalledOnce();
});

test("switching after paired sentences preserves the current wisp card and its single cue", async () => {
  const { game, village, panel, card, next, language } = switchableDialogue("prologue");
  const reading = game.narrative("prologue", "postman_named");
  await vi.waitFor(() => expect(panel).toHaveBeenCalledOnce());
  next();
  language("en");
  await vi.waitFor(() => expect(panel).toHaveBeenCalledTimes(3));
  expect(card()[0]).toContain("Night of Constellations");
  expect(card()[0]).toContain("spend the day");
  expect(village.walkOpening).toHaveBeenCalledOnce();
  next();
  await reading;
});

test("a locale change at a choice leaves the same unanswered question on screen", async () => {
  const { game, panel, card, next, language } = switchableDialogue("ep_lumi");
  await game.residentNarrative("lumi", "lumi_choose_01", vi.fn(), true);
  next(); next(); next();
  expect(card()[1]).toHaveLength(2);
  language("en");
  await vi.waitFor(() => expect(panel).toHaveBeenCalledTimes(5));
  expect(card()[0]).toContain("Which part");
  expect(card()[1].map((b: string[]) => b[2])).toEqual(["lumi_01", "lumi_01"]);
  expect(game.state.log).toEqual([]);
});

test("Pomu's aside continues from the current line and closes once", async () => {
  const { game, panel, card, next, language, village } = switchableDialogue("ep_moka");
  const done = vi.fn();
  await game.mokaNarrative("moka_completed", done);
  next();
  language("en");
  await vi.waitFor(() => expect(panel).toHaveBeenCalledTimes(3));
  expect(card()[0]).toContain("never give away");
  expect(done).not.toHaveBeenCalled();
  next(); next(); next();
  expect(card()[0]).toContain("freshly warmed");
  next();
  expect(done).toHaveBeenCalledOnce();
  expect(village.showKeepsake.mock.calls).toEqual([1, 2, 2, 3, 4, 5].map(page => ["B", page]));
  expect(village.clearKeepsake).toHaveBeenCalledOnce();
});

test.each([["a", "stones"], ["b", "wind"]])("resuming at the fork takes the confirmed %s route to the next prompt", async (pick, path) => {
  const events: string[] = [];
  const game = Object.assign(Object.create(Game.prototype), {
    resumed: true, state: { segment: "prologue", log: [{ id: "prologue_01", pick: "a" }] },
    display: () => ({ name: "" }), overlay: { replaceChildren: vi.fn() }, finish: vi.fn(),
    village: {
      setStoryScene: vi.fn(), setDemiMode: (mode: string) => events.push(mode),
      walkOpening: async (stop: string, snap: boolean, route?: string) => events.push(snap ? "restore " + stop : route + " to " + stop),
    },
    narrative: async (_file: string, knot: string, choice: boolean) => {
      events.push(knot);
      if (choice) game.state.log.push({ id: knot, pick });
    },
  });
  await game.opening();
  expect(events).toEqual(["sit", "restore fork", "sit", "prologue_02", path + " to slate", "sit", "prologue_03", "follow", "prologue_outro"]);
  expect(game.finish).toHaveBeenCalledOnce();
});

test("interlude resumes at each unanswered knot with Demi seated", async () => {
  const events: string[] = [];
  const game = Object.assign(Object.create(Game.prototype), { state: { segment: "interlude_1", log: [{ id: "interlude_1_01", pick: "a" }] }, village: { setStoryScene: (x: string) => events.push(x), setDemiMode: (x: string) => events.push(x) }, narrative: async (_file: string, knot: string, choice: boolean) => { events.push(knot); if (choice) game.state.log.push({ id: knot, pick: "a" }); }, finish: () => events.push("finish") });
  await game.lateScene();
  expect(events).toEqual(["interlude", "sit", "interlude_1_intro", "interlude_1_02", "interlude_1_outro", "follow", "finish"]);
});

test("gate asks all unanswered questions in order while Demi waits", async () => {
  const events: string[] = [];
  const game = Object.assign(Object.create(Game.prototype), { state: { segment: "gate", log: [] }, fragmentsReveal: async () => {}, village: { setStoryScene: (x: string) => events.push(x), setDemiMode: (x: string) => events.push(x) }, narrative: async (_file: string, knot: string, choice: boolean) => { events.push(knot); if (choice) game.state.log.push({ id: knot, pick: "a" }); }, finish: () => events.push("finish") });
  await game.lateScene();
  expect(events).toEqual(["gate", "gate", "gate_intro", "gate_a", "gate_b", "gate_c", "gate_d", "gate_outro", "follow", "finish"]);
});

test("festival skips a companion command already confirmed by the server", async () => {
  const events: string[] = [];
  const game = Object.assign(Object.create(Game.prototype), { state: { segment: "festival", log: data.items.filter(x => x.segment === "festival").map(x => ({ id: x.id, pick: "a" })) }, snapshot: { festivalCompanion: "echo" }, village: { setStoryScene: vi.fn(), setDemiMode: vi.fn(), walkWithGuest: vi.fn() }, narrative: async (_file: string, knot: string, _choice?: boolean, firstStep?: () => Promise<void>) => { events.push(knot); await firstStep?.(); }, companion: vi.fn(), finish: vi.fn() });
  await game.lateScene();
  expect(game.companion).not.toHaveBeenCalled();
  expect(events).toContain("festival_companion_echo");
  expect(game.village.walkWithGuest.mock.calls).toEqual([["C"]]);
});

test("the companion departs with the first translated line and finishes once after fast taps", async () => {
  const { game, panel, card, next, language } = switchableDialogue("festival");
  let arrive!: () => void;
  const firstStep = vi.fn(() => new Promise<void>(resolve => { arrive = resolve; }));
  const done = vi.fn();
  const journey = game.narrative("festival", "festival_companion_echo", false, firstStep).then(done);
  expect(firstStep).not.toHaveBeenCalled();
  await vi.waitFor(() => expect(panel).toHaveBeenCalledOnce());
  expect(card()[0]).toContain("셀렌");
  language("en");
  await vi.waitFor(() => expect(panel).toHaveBeenCalledTimes(2));
  expect(card()[0]).toContain("Selen");
  expect(firstStep).toHaveBeenCalledOnce();
  next(); next();
  await Promise.resolve();
  expect(done).not.toHaveBeenCalled();
  arrive();
  await journey;
  expect(done).toHaveBeenCalledOnce();
});

test("the invitation stays beside all four companions, including after switching languages", async () => {
  const { game, panel, card, language } = switchableDialogue("festival");
  game.overlay = { querySelectorAll: () => [] };
  game.command = vi.fn((_command: unknown, after: () => void) => after());
  const result = game.companion();
  await vi.waitFor(() => expect(panel).toHaveBeenCalledOnce());
  expect(card()[0]).toContain("성좌의 밤");
  expect(card()[0]).toContain("마당 둘레");
  language("en");
  await vi.waitFor(() => expect(panel).toHaveBeenCalledTimes(2));
  expect(card()[0]).toContain("Choose a guardian");
  expect(card()[1].map((entry: string[]) => entry[2])).toEqual(["companion-lumi", "companion-moka", "companion-echo", "companion-or"]);
  card()[1][3][1]();
  await expect(result).resolves.toBe("or");
  expect(game.command).toHaveBeenCalledOnce();
});

test("a double click sends the festival companion command once", async () => {
  switchableDialogue("festival");
  const nodes: { textContent: string; dataset: Record<string, string>; listeners: Record<string, () => void> }[] = [];
  const element = () => { const node = { textContent: "", className: "", dataset: {} as Record<string, string>, listeners: {} as Record<string, () => void>, style: {}, classList: { add: vi.fn() }, append: vi.fn(), replaceChildren: vi.fn(), setAttribute: vi.fn(), addEventListener: (name: string, action: () => void) => { node.listeners[name] = action; }, querySelectorAll: () => nodes.filter(value => value.dataset.itemId?.startsWith("companion-")) }; nodes.push(node); return node; };
  vi.stubGlobal("document", { createElement: element });
  const command = vi.fn((_command: unknown, after: () => void) => after());
  const game = Object.assign(Object.create(Game.prototype), { state: { lang: "ko" }, snapshot: {}, token: 0, overlay: element(), controls: { setActive: vi.fn() }, village: { setEnabled: vi.fn() }, updateHud: vi.fn(), command });
  try {
    const result = game.companion();
    await vi.waitFor(() => expect(nodes.some(node => node.dataset.action === "companion-lumi")).toBe(true));
    const button = nodes.find(node => node.dataset.action === "companion-lumi")!;
    button.listeners.click!(); button.listeners.click!();
    await expect(result).resolves.toBe("lumi");
    expect(command).toHaveBeenCalledOnce();
    expect(command.mock.calls[0]![0]).toEqual({ kind: "festival_companion", npcId: "lumi" });
  } finally { vi.unstubAllGlobals(); }
});

test.each([
  ["prologue_01", "a", "court"], ["prologue_01", "b", "lake"],
  ["prologue_03", "a", "market"], ["prologue_03", "b", "map"],
])("only the saved %s/%s opens the view during the thinking reaction", (id, pick, view) => {
  const item = data.items.find(candidate => candidate.id === id)!;
  const panel = vi.fn(), lookAround = vi.fn(), command = vi.fn();
  const game = Object.assign(Object.create(Game.prototype), {
    state: { lang: "ko", segment: "prologue", log: [] }, snapshot: {}, panel, command,
    village: { lookAround }, overlay: { dataset: {} }, advance: vi.fn(),
  });
  game.choose(item, pick);
  expect(lookAround).not.toHaveBeenCalled();
  expect(panel).not.toHaveBeenCalled();
  command.mock.calls[0]![1]({ receipt: { reaction: null } });
  expect(panel.mock.calls[0]![0]).toContain(translations("ko").dialogue.reactions[id!]!.thinking);
  expect(lookAround.mock.calls).toEqual([[view]]);
  expect(game.overlay.dataset.scene).toBe(id === "prologue_01" ? "glimpse" : undefined);
  panel.mock.calls[0]![1][0][1]();
  expect(lookAround.mock.calls.at(-1)).toEqual([null]);
  expect(game.advance).toHaveBeenCalledOnce();
});

test("result cards present the Three Mirrors without displaying internal codes or numbers", () => {
  const panel = vi.fn();
  const answers = [...data.items, ...data.tiebreakers].map(item => ({ id: item.id, pick: "a" }));
  const game = Object.assign(Object.create(Game.prototype), { state: { lang: "ko", log: [] }, snapshot: { playId: "p", answers, confession: { npcId: "echo", idealAura: "spark", idealBond: "horizon", reason: "both", outcome: "crossed" }, result: { type: "OHVG", modifier: "today", resonantNpcId: "lumi", resonantType: "IHVC", npcTypes: { lumi: "ILKC", moka: "OHKC", echo: "ILVC", or: "ILKG" } }, festivalCompanion: "moka" }, panel, overlay: { querySelectorAll: () => [] } });
  for (let card = 0; card < 3; card++) game.result(card);
  expect(panel.mock.calls.map(call => call[4].experiment?.idea)).toEqual([translations("ko").ui.result.experiment.ideas.OHVG, undefined, undefined]);
  for (const call of panel.mock.calls) expect(call[0]).not.toMatch(/OHVG|IHVC|ILKC|\d/);
  const ko = translations("ko").ui;
  expect(panel.mock.calls[0]![0]).toContain(ko.result.archetypes.OHVG);
  expect(panel.mock.calls[0]![0]).toContain(ko.result.first);
  expect(panel.mock.calls[0]![0]).toContain(ko.result.values);
  expect(panel.mock.calls[1]![0]).toContain(ko.npc.lumi);
  expect(panel.mock.calls[1]![0]).toContain(`${ko.npc.lumi}의 오늘:`);
  expect(panel.mock.calls[1]![0]).not.toMatch(/\{name\}|\{from\}|\{to\}/);
  expect(panel.mock.calls[1]![0]).toContain(ko.result.archetypes.IHVC);
  expect(panel.mock.calls[2]![0]).toContain(ko.confession.aura.spark);
  expect(panel.mock.calls[2]![0]).toContain(ko.confession.bond.horizon);
  expect(panel.mock.calls[2]![0]).toContain(ko.npc.echo);
  expect(panel.mock.calls[2]![0]).toContain(ko.result.reflection.both);
  const momentsButton = panel.mock.calls[0]![1].find((button: unknown[]) => button[2] === "result-moments");
  const pickText = data.items.find(item => item.axis === "A")!.picks.a!.text;
  const shown = panel.mock.calls.slice(0, 3).map(call => call[0]).join("\n");
  const reveal = vi.spyOn(memorySky, "presentMemory").mockImplementation(() => {});
  onTestFinished(() => reveal.mockRestore());
  momentsButton[1]();
  const book = reveal.mock.calls[0]![1];
  expect(book.entries[0]?.choice).toBe(pickText);
  expect(book.pairs).toHaveLength(4);
  expect(book.entries.map(entry => entry.choice).join(" ")).not.toMatch(/OHVG|IHVC|ILKC/);
  expect(panel.mock.calls.map(call => call[1].some((action: string[]) => action[2] === "result-continue"))).toEqual([false, false, true]);
  expect(shown).not.toContain(pickText);
  expect(shown).not.toContain("‘");
});

test.each(["ko", "en"] as const)("each archetype offers one distinct everyday experiment (%s)", lang => {
  const { archetypes, experiment } = translations(lang).ui.result;
  expect(Object.keys(experiment.ideas).sort()).toEqual(Object.keys(archetypes).sort());
  const ideas = Object.values(experiment.ideas);
  expect(new Set(ideas).size).toBe(16);
  for (const idea of ideas) {
    expect(idea).toMatch(lang === "ko" ? /때는 .+보기$/ : /^When .+, .+\.$/);
    expect(idea).not.toMatch(/\b(?:[A-EOIHLVKG]|[OI][HL][VK][GC])\b|\d|%|MBTI|치료|상담|증상|장애/);
  }
});

test.each(["ko", "en"] as const)("first mirror and share image reflect boundary axes without exposing scores (%s)", lang => {
  const share = vi.spyOn(shareCard, "shareResultCard").mockResolvedValue(undefined);
  vi.stubGlobal("navigator", { share: vi.fn() });
  onTestFinished(() => { share.mockRestore(); vi.unstubAllGlobals(); });
  const positivePick = (item: (typeof data.items)[number] | (typeof data.tiebreakers)[number]) =>
    (item.picks.a?.w[item.axis] ?? 0) > 0 ? "a" : "b";
  const matchedAnswers = [...data.items, ...data.tiebreakers].map(item => ({ id: item.id, pick: positivePick(item) }));
  const shiftedAnswers = matchedAnswers.map(entry => entry.id === "gate_a" ? { id: "gate_a", pick: entry.pick === "a" ? "b" : "a" } : entry);
  const mixedAnswers = matchedAnswers.map(entry => data.items.some(item => item.id === entry.id && item.axis === "C")
    ? balanced.log.find(answer => answer.id === entry.id)! : entry);
  const runCard0 = (answers: { id: string; pick: string }[], expectedLines: string[]) => {
    const panel = vi.fn();
    const game = Object.assign(Object.create(Game.prototype), {
      state: { lang, playId: "p", log: [] },
      snapshot: {
        playId: "p",
        answers,
        confession: { npcId: "echo", idealAura: "spark", idealBond: "horizon", reason: "both", outcome: "crossed" },
        result: { type: "OHVG", modifier: "today", resonantNpcId: "lumi", resonantType: "IHVC", npcTypes: { lumi: "ILKC", moka: "OHKC", echo: "ILVC", or: "ILKG" } },
      },
      panel,
      overlay: { querySelectorAll: () => [], querySelector: () => null },
    });
    game.result(0);
    const [text, buttons] = panel.mock.calls[0]!;
    const send = (actions: [string, () => void, string][]) => actions.find(button => button[2] === "result-share")![1]();
    send(buttons);
    const original = share.mock.calls.at(-1)!;
    game.discoveries.record("well", 0);
    game.result(0);
    const [after, afterButtons] = panel.mock.calls.at(-1)!;
    expect(after).toBe(text);
    send(afterButtons);
    expect(share.mock.calls.at(-1)).toEqual(original);
    expect(text).toContain(expectedLines.join("\n"));
    const [{ emblem, ...image }, message] = share.mock.calls.at(-1)!;
    expect(image.lines).toEqual(expectedLines);
    expect(image).not.toHaveProperty("mirrorSummary");
    for (const copy of [text, ...Object.values(image).flat(), message]) {
      expect(copy).not.toContain(ui.result.experiment.ideas.OHVG);
      expect(copy).not.toMatch(/\b(?:[A-EOIHLVKG]|[OI][HL][VK][GC])\b|\d|%|MBTI|\{gate\}|\{walk\}/);
    }
    return text as string;
  };
  const ui = translations(lang).ui;
  const { A, B, C, D } = ui.result.poles;
  const strong = [A.plus, B.plus, C.plus, D.plus];
  const matchedText = runCard0(matchedAnswers, strong);
  const shiftedText = runCard0(shiftedAnswers, strong);
  runCard0(mixedAnswers, [A.plus, B.plus, C.both, D.plus]);
  const boundaryText = runCard0(balanced.log, [A.both, B.both, C.both, D.both]);

  expect(matchedText).toContain(ui.result.gateAlignment.matched);
  expect(shiftedText).toContain(
    ui.result.gateAlignment.shifted.replace("{gate}", ui.result.poles.A.minus).replace("{walk}", ui.result.poles.A.plus),
  );
  expect(boundaryText).not.toContain(ui.result.gateAlignment.matched);
  expect(boundaryText).not.toContain(ui.result.gateAlignment.shifted.split("{gate}")[0]!);
});

test("resuming before the name was saved asks for it again", async () => {
  const nameInput = vi.fn(async () => { throw new Error("name requested"); });
  const game = Object.assign(Object.create(Game.prototype), { resumed: true, display: () => ({}), loadDisplay: vi.fn(), nameInput });
  await expect(game.opening()).rejects.toThrow("name requested");
  expect(nameInput).toHaveBeenCalledOnce();
});

test.each(["aligned", "crossed"] as const)("confession sends four ideal reflection fields and follows server outcome %s", async outcome => {
  const events: string[] = [];
  const command = vi.fn((_command: unknown, after: (result: unknown) => void) => after({ snapshot: { confession: { npcId: "echo", idealAura: "shelter", idealBond: "mirror", reason: "both", outcome } } }));
  const game = Object.assign(Object.create(Game.prototype), { state: { lang: "ko" }, snapshot: { playId: "p", answers: [] }, demiRevealed: true, village: { setStoryScene: vi.fn(), setDemiMode: vi.fn(), visitGuest: vi.fn() }, selectEnding: vi.fn().mockResolvedValueOnce("shelter").mockResolvedValueOnce("mirror").mockResolvedValueOnce("echo").mockResolvedValueOnce("both"), command, narrative: async (_file: string, knot: string) => { events.push(knot); if (knot.startsWith("confession_echo_")) throw new Error("stop"); } });
  await expect(game.ending()).rejects.toThrow("stop");
  expect(command).toHaveBeenCalledOnce();
  expect(command.mock.calls[0]![0]).toEqual({ kind: "confess", npcId: "echo", idealAura: "shelter", idealBond: "mirror", reason: "both" });
  expect(events.at(-1)).toBe(`confession_echo_${outcome}`);
  expect(game.village.visitGuest.mock.calls).toEqual([["A"], ["B"], ["C"], ["D"], ["home"]]);
  expect(events.slice(0, 6)).toEqual(["walk_intro", "walk_lumi_A_steady", "walk_moka_B_steady", "walk_echo_B_steady", "walk_or_A_steady", "confession_intro"]);
});

test("the last walk is skipped once the confession is confirmed", async () => {
  const events: string[] = [];
  const game = Object.assign(Object.create(Game.prototype), { state: { lang: "ko" }, snapshot: { playId: "p", answers: [], confession: { npcId: "echo", idealAura: "shelter", idealBond: "mirror", reason: "both", outcome: "crossed" } }, demiRevealed: true, village: { setStoryScene: vi.fn(), setDemiMode: vi.fn(), visitGuest: vi.fn() }, narrative: async (_file: string, knot: string) => { events.push(knot); throw new Error("stop"); } });
  await expect(game.ending()).rejects.toThrow("stop");
  expect(game.village.visitGuest).not.toHaveBeenCalled();
  expect(events).toEqual(["confession_echo_crossed"]);
});

test("a local choice is not confirmed when storage fails", () => {
  vi.stubGlobal("localStorage", { setItem: () => { throw new Error("storage unavailable"); } });
  const item = data.items.find(candidate => candidate.id === "prologue_01")!;
  const panel = vi.fn(), proceed = vi.fn();
  const game = Object.assign(Object.create(Game.prototype), { state: { lang: "ko", segment: "prologue", log: [] }, snapshot: null, panel });
  try { game.choose(item, "a", proceed); expect(game.state.log).toEqual([]); expect(proceed).not.toHaveBeenCalled(); expect(panel).toHaveBeenCalledOnce(); } finally { vi.unstubAllGlobals(); }
});

test.each(["receipt", "failure"])("leaving during a save ignores a late %s and the locale toggle only redraws the status", async outcome => {
  const send = vi.spyOn(plays, "sendCommand");
  onTestFinished(() => { send.mockRestore(); });
  let reply!: () => void;
  send.mockImplementationOnce(() => new Promise((resolve, reject) => {
    reply = () => outcome === "receipt" ? resolve({ pendingCleared: true } as plays.CommandResult) : reject(Error("offline"));
  }));
  const panel = vi.fn(), oldChoice = vi.fn(), applySnapshot = vi.fn(() => true), after = vi.fn();
  const game = Object.assign(Object.create(Game.prototype), {
    state: { lang: "ko" }, snapshot: { playId: "walk", revision: 2 }, panel, reloadDialogue: oldChoice, applySnapshot,
  });
  const saving = game.command({ kind: "open_episode", npcId: "echo" }, after);
  game.state.lang = "en";
  game.reloadDialogue?.();
  expect.soft(oldChoice).not.toHaveBeenCalled();
  expect.soft(panel).toHaveBeenLastCalledWith(translations("en").moka.status.saving, []);
  game.snapshot = null;
  panel.mockClear();
  reply();
  await saving;
  expect(send).toHaveBeenCalledOnce();
  expect(applySnapshot).not.toHaveBeenCalled();
  expect(panel).not.toHaveBeenCalled();
  expect(after).not.toHaveBeenCalled();
});

test.each(["client", "server", "sending"])("version mismatch at %s offers a safe exit without advancing", async stage => {
  const stored = { playId: "walk", revision: 3, contentVersion: "other" } as PlaySnapshot;
  const load = vi.spyOn(plays, "loadCurrentPlay");
  const send = vi.spyOn(plays, "sendCommand");
  const error = new plays.PlayApiError(409, "content_version_unavailable");
  const reload = vi.fn(), restart = vi.fn(), after = vi.fn(), panel = vi.fn();
  vi.stubGlobal("window", { location: { reload } });
  onTestFinished(() => { load.mockRestore(); send.mockRestore(); vi.unstubAllGlobals(); });
  const game = Object.assign(Object.create(Game.prototype), {
    state: { lang: "ko" }, snapshot: null, token: 1, panel, restart, overlay: { dataset: {} },
  });
  if (stage === "sending") {
    game.snapshot = { ...stored, contentVersion: __CONTENT_VERSION__ };
    send.mockRejectedValueOnce(error);
    await game.command({ kind: "open_episode", npcId: "or" }, after);
    expect(game.snapshot.revision).toBe(3);
  } else {
    if (stage === "client") load.mockResolvedValueOnce(stored);
    else load.mockRejectedValueOnce(error);
    await game.startServer();
    expect(game.snapshot).toBeNull();
  }
  expect(after).not.toHaveBeenCalled();
  for (const lang of ["ko", "en"]) {
    game.state.lang = lang;
    if (lang === "en") game.reloadDialogue();
    const { ui, moka } = translations(lang);
    const [message, buttons] = panel.mock.calls.at(-1)!;
    expect(message).toBe(stage === "client" ? moka.status.version : ui.hud.unavailableJourney);
    expect(buttons.map(([label]: [string]) => label)).toEqual([ui.hud.reload, ui.hud.restart]);
    expect(reload).not.toHaveBeenCalled();
  }
  const actions = panel.mock.calls.at(-1)![1];
  actions[0][1]();
  expect(reload).toHaveBeenCalledOnce();
  actions[1][1]();
  expect(restart).toHaveBeenCalledOnce();
  expect(send.mock.calls.length).toBe(stage === "sending" ? 1 : 0);
  expect(load.mock.calls.length).toBe(stage === "sending" ? 0 : 1);
});

test("a reconnect button cannot execute a newer tab's pending command with the old continuation", async () => {
  const pending = { playId: "walk", pending: { key: crypto.randomUUID(), expectedRevision: 3, command: { kind: "open_episode", npcId: "or" } } };
  vi.stubGlobal("localStorage", { getItem: () => JSON.stringify(pending) });
  const send = vi.spyOn(plays, "sendCommand");
  onTestFinished(() => { send.mockRestore(); vi.unstubAllGlobals(); });
  const panel = vi.fn(), startServer = vi.fn(), after = vi.fn();
  const game = Object.assign(Object.create(Game.prototype), {
    state: { lang: "ko" }, snapshot: { playId: "walk", revision: 3 }, panel, startServer,
  });
  await game.command({ kind: "open_episode", npcId: "echo" }, after, crypto.randomUUID());
  expect(send).not.toHaveBeenCalled();
  expect(after).not.toHaveBeenCalled();
  expect(panel.mock.calls.at(-1)![0]).toBe(translations("ko").moka.status.otherTab);
  panel.mock.calls.at(-1)![1][0][1]();
  expect(startServer).toHaveBeenCalledOnce();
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
  expect(panel.mock.calls[1]![1]).toEqual([]);
});

test("dialogue focuses the actor named by the speaker", () => {
  const elements: { className: string; textContent: string }[] = [];
  const element = () => { const node = { className: "", textContent: "", style: {}, classList: { add: vi.fn() }, append: vi.fn(), replaceChildren: vi.fn(), setAttribute: vi.fn(), addEventListener: vi.fn() }; elements.push(node); return node; };
  vi.stubGlobal("document", { createElement: element });
  const focusSpeaker = vi.fn(), setVoice = vi.fn();
  const game = Object.assign(Object.create(Game.prototype), { state: { lang: "ko" }, overlay: element(), controls: { setActive: vi.fn() }, village: { setEnabled: vi.fn(), focusSpeaker, setVoice }, updateHud: vi.fn(), token: 0 });
  try {
    game.panel("포무: 안녕", []);
    game.panel("온기 정령: 안녕", []);
    game.panel("안녕", [], "dialogue", "s1j2");
    game.panel("안녕", [], "dialogue", "B");
    game.panel("주인공: 다시 왔어.", []);
    game.panel("데미: 멍!", []);
    game.panel("바람이 분다.", []);
    expect(setVoice.mock.calls).toEqual([["B"], ["v1j2"], ["s1j2"], ["B"], ["player"], ["demi"], [null]]);
    expect(focusSpeaker.mock.calls).toEqual([["B"], ["v1j2"], ["s1j2"], ["B"]]);
    expect(elements.filter(node => node.className === "speaker").map(node => node.textContent)).toEqual(["포무", "온기 정령", "빛줄 정령", "포무", "주인공", "???"]);

    for (const [lang, little, shore, player] of [["ko", "작은 정령", "물가 정령", "주인공"], ["en", "Little Sprite", "Shore Sprite", "You"]] as const) {
      focusSpeaker.mockClear(); setVoice.mockClear();
      game.state.lang = lang; game.playerName = shore;
      game.panel(little + ": …", []);
      game.panel(little + ": …", [], "dialogue", undefined, undefined, "little-b");
      game.panel(shore + ": …", []);
      game.panel(player + ": …", []);
      game.panel("…", []);
      const actors = [["lumi-neighbor-1"], ["lumi-neighbor-2"], ["or-fisher"]];
      expect(focusSpeaker.mock.calls).toEqual(actors);
      expect(setVoice.mock.calls).toEqual([...actors, ["player"], [null]]);
    }
  } finally { vi.unstubAllGlobals(); }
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

test("settings opens credits and returns to settings", () => {
  const nodes: { tag: string; textContent: string; href: string; target: string; rel: string; listeners: Record<string, () => void> }[] = [];
  const element = (tag = "div") => { const node = { tag, textContent: "", href: "", target: "", rel: "", listeners: {} as Record<string, () => void>, append: vi.fn(), replaceChildren: vi.fn(), setAttribute: vi.fn(), querySelector: () => null, addEventListener: (name: string, action: () => void) => { node.listeners[name] = action; } }; nodes.push(node); return node; };
  vi.stubGlobal("document", { createElement: element });
  const game = Object.assign(Object.create(Game.prototype), { state: { lang: "ko" }, controls: { setActive: vi.fn() }, village: { setEnabled: vi.fn() }, overlay: element(), settingsMenu: element(), settingsButton: element() });
  try {
    game.settings(); nodes.find(node => node.tag === "button" && node.textContent === "만든 자료")!.listeners.click!();
    expect(nodes.some(node => node.textContent.includes("The Day We Smiled (60s Edit)"))).toBe(true);
    expect(nodes.find(node => node.textContent === "CC BY 3.0")).toMatchObject({ href: "http://creativecommons.org/licenses/by/3.0/", target: "_blank", rel: "noopener noreferrer" });
    nodes.find(node => node.tag === "button" && node.textContent === "뒤로")!.listeners.click!();
    expect(nodes.filter(node => node.tag === "button" && node.textContent === "만든 자료")).toHaveLength(2);
  } finally { vi.unstubAllGlobals(); }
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
  ["or", "b", "festival", true], ["or", "a", "festival", false],
  ["lumi", "b", "festival", false], ["or", "b", "gate", false],
])("the final report for %s/%s in %s keeps Tors by the delivered bell only when needed", (last, pick, segment, plaza) => {
  const snapshot = structuredClone(fixture.initial) as PlaySnapshot;
  snapshot.contentVersion = __CONTENT_VERSION__;
  snapshot.segment = segment;
  snapshot.completedEpisodes = ["echo", "moka", last === "or" ? "lumi" : "or", last];
  snapshot.answers = [{ id: "or_06", pick: pick as "a" | "b" }];
  const village = { setMokaView: vi.fn(), setLumiView: vi.fn(), setEchoView: vi.fn(), setOrView: vi.fn() };
  const game = Object.assign(Object.create(Game.prototype), { state: { lang: "ko" }, village });
  expect(game.applySnapshot(snapshot)).toBe(true);
  expect(village.setOrView).toHaveBeenCalledWith(null, plaza);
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

test.each([true, false])("a new local journey waits for the village before replacing a save (ready=%s)", async ok => {
  let finish!: (ready: boolean) => void;
  const preparing = new Promise<boolean>(resolve => { finish = resolve; });
  const panel = vi.fn(), world = vi.fn(), save = vi.fn(), readOnShore = vi.fn();
  const previous = { lang: "ko", segment: "hub", playId: "old" };
  const game = Object.assign(Object.create(Game.prototype), {
    state: { lang: "ko" }, localSave: previous, preparing, panel, world, save, readOnShore,
    clearViews: vi.fn(), overlay: { replaceChildren: vi.fn() },
  });
  game.startLocal();
  const entry = panel.mock.calls[0]![1][0][1]();
  expect(readOnShore).toHaveBeenCalledOnce();
  expect(game.localSave).toBe(previous);
  expect(save).not.toHaveBeenCalled();
  expect(world).not.toHaveBeenCalled();
  finish(ok);
  await entry;
  expect(save).toHaveBeenCalledTimes(ok ? 1 : 0);
  expect(world).toHaveBeenCalledTimes(ok ? 1 : 0);
  if (ok) expect(world).toHaveBeenCalledWith(true);
});

test.each(["new", "continue", "failed", "left"])("a cold server start waits before writing or entering a scene (%s)", async route => {
  let finish!: (ready: boolean) => void;
  const preparing = new Promise<boolean>(resolve => { finish = resolve; });
  const stored = { playId: "walk", revision: route === "continue" ? 1 : 0, contentVersion: __CONTENT_VERSION__, segment: "prologue" } as PlaySnapshot;
  const load = vi.spyOn(plays, "loadCurrentPlay");
  if (route === "continue") load.mockResolvedValueOnce(stored);
  else load.mockRejectedValueOnce(new plays.PlayApiError(404, "not_found"));
  const create = vi.spyOn(plays, "createPlay").mockResolvedValueOnce(stored);
  const recover = vi.spyOn(plays, "recoverPending").mockResolvedValueOnce(null);
  onTestFinished(() => { load.mockRestore(); create.mockRestore(); recover.mockRestore(); });
  const world = vi.fn(), readOnShore = vi.fn(), setStoryScene = vi.fn();
  const game = Object.assign(Object.create(Game.prototype), {
    state: { lang: "en" }, preparing, readOnShore, token: 1, panel: vi.fn(), overlay: { dataset: {} }, world, village: { setStoryScene },
    applySnapshot: () => true, loadDisplay: vi.fn(),
  });
  const entry = game.startServer();
  expect(game.panel.mock.calls[0][0]).toBe("Loading the sanctuary…");
  await Promise.resolve();
  await Promise.resolve();
  expect(create).not.toHaveBeenCalled();
  expect(recover).not.toHaveBeenCalled();
  expect(setStoryScene).not.toHaveBeenCalled();
  if (route === "left") game.token++;
  finish(route !== "failed");
  await entry;
  expect(readOnShore).toHaveBeenCalledTimes(route === "continue" ? 0 : 1);
  expect(create).toHaveBeenCalledTimes(route === "new" ? 1 : 0);
  if (route === "left" || route === "failed") {
    expect(recover).not.toHaveBeenCalled();
    expect(world).not.toHaveBeenCalled();
  } else {
    expect(recover).toHaveBeenCalledOnce();
    expect(world).toHaveBeenCalledWith(route === "new");
  }
});

test("title does not request ink content", () => {
  const fetcher = vi.fn(); vi.stubGlobal("fetch", fetcher);
  const game = Object.assign(Object.create(Game.prototype), { state: { lang: "ko" }, localSave: null, village: {}, panel: vi.fn() });
  try { game.title(); expect(fetcher).not.toHaveBeenCalled(); } finally { vi.unstubAllGlobals(); }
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

test("the gate caption pauses in portrait and never advances a restarted play", () => {
  vi.useFakeTimers(); vi.stubGlobal("window", { setTimeout });
  try {
    const fire = vi.fn();
    const game = Object.assign(Object.create(Game.prototype), {
      token: 2, autoAdvance: false, autoTimer: 0, settingsMenu: { hidden: true },
      readingPaused: false, autoPending: { token: 2, fire, ms: 3200, timed: true },
    });
    game.resumeAuto(); vi.advanceTimersByTime(3000);
    game.readingPaused = true; game.resumeAuto(); vi.advanceTimersByTime(8700);
    expect(fire).not.toHaveBeenCalled();
    game.readingPaused = false; game.resumeAuto(); vi.advanceTimersByTime(3199);
    expect(fire).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(fire).toHaveBeenCalledOnce();
    game.autoPending = { token: 2, fire, ms: 3200, timed: true };
    game.resumeAuto(); game.clearAuto(); game.token++;
    vi.advanceTimersByTime(3500);
    expect(fire).toHaveBeenCalledOnce();
  } finally { vi.useRealTimers(); vi.unstubAllGlobals(); }
});

test("auto-advance fires only for the panel that armed it", () => {
  vi.useFakeTimers(); vi.stubGlobal("window", { setTimeout: (fn: () => void, ms: number) => setTimeout(fn, ms) });
  try {
    const game = Object.assign(Object.create(Game.prototype), { token: 1, autoAdvance: true, autoTimer: 0, autoPending: null, settingsMenu: { hidden: true } });
    expect(game.autoDelay("짧다")).toBe(1200); expect(game.autoDelay("가".repeat(60))).toBe(5000); expect(game.autoDelay("가".repeat(12))).toBe(2000);
    const stale = vi.fn(); game.autoPending = { token: 1, fire: stale, ms: 1200 }; game.resumeAuto(); game.token = 2; vi.advanceTimersByTime(5000);
    expect(stale).not.toHaveBeenCalled();
    const live = vi.fn(); game.autoPending = { token: 2, fire: live, ms: 1200 }; game.resumeAuto(); game.settingsMenu.hidden = false; vi.advanceTimersByTime(5000);
    expect(live).not.toHaveBeenCalled();
    game.settingsMenu.hidden = true; game.resumeAuto(); vi.advanceTimersByTime(1199); expect(live).not.toHaveBeenCalled(); vi.advanceTimersByTime(1);
    expect(live).toHaveBeenCalledOnce();
  } finally { vi.useRealTimers(); vi.unstubAllGlobals(); }
});

test("the original mirrors and their stars are read-only and keep the new journey separate", () => {
  const panel = vi.fn(), finalWalk = vi.fn();
  const answers = (pick: string) => [...data.items, ...data.tiebreakers].map(({ id }) => ({ id, pick }));
  const original = {
    playId: "first", answers: answers("a"), festivalCompanion: "moka",
    confession: { npcId: "echo", idealAura: "spark", idealBond: "horizon", reason: "both", outcome: "crossed" },
    result: { type: "OHVG", modifier: "today", resonantNpcId: "lumi", resonantType: "IHVC", npcTypes: { lumi: "ILKC", moka: "OHKC", echo: "ILVC", or: "ILKG" } },
  };
  const current = { ...original, firstPlayId: original.playId, playId: "now", answers: answers("b"), festivalCompanion: "or",
    result: { ...original.result, type: "ILKC" } };
  const game = Object.assign(Object.create(Game.prototype), {
    state: { lang: "ko", log: [] }, snapshot: current, panel, finalWalk,
    overlay: { querySelectorAll: () => [], querySelector: () => undefined },
  });
  const act = (id: string) => panel.mock.calls.at(-1)![1].find((button: string[]) => button[2] === id)[1]();
  const copy = translations("ko").ui;
  const reveal = vi.spyOn(memorySky, "presentMemory").mockImplementation(() => {});
  onTestFinished(() => reveal.mockRestore());
  game.result(0, original);
  expect(panel.mock.calls.at(-1)![0]).toContain(copy.result.first);
  act("result-moments");
  expect(reveal.mock.calls[0]![1].entries[0]!.choice).toBe(data.items[0]!.picks.a!.text);
  reveal.mock.calls[0]![2]();
  act("result-next"); act("result-next");
  expect(panel.mock.calls.at(-1)![0]).toContain(copy.festival.companion.moka);
  act("result-continue");
  expect(finalWalk).not.toHaveBeenCalled();
  expect(panel.mock.calls.at(-1)![0]).toContain(copy.result.archetypes.ILKC);
  expect(panel.mock.calls.at(-1)![0]).not.toContain(copy.result.first);
  act("result-moments");
  expect(reveal.mock.calls[1]![1].entries[0]!.choice).toBe(data.items[0]!.picks.b!.text);
  expect(game.snapshot).toBe(current);
});
