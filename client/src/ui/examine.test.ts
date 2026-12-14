import { expect, it, onTestFinished, vi } from "vitest";
import { Game } from "./game";
import { Discoveries, sightCount } from "../core/discoveries";
import { translations } from "../content";
import { showDiscovery } from "./hud";
import { setMeasureQuiet } from "./sfx";
import village from "../../../content/world/village.json";

it("keeps the first line once per sight and per walk despite corrupt local data", () => {
  const saved = new Map([["abraxas-discoveries:p", "{"]]);
  vi.stubGlobal("localStorage", { getItem: (k: string) => saved.get(k), setItem: (k: string, v: string) => saved.set(k, v) });
  onTestFinished(() => { vi.unstubAllGlobals(); });
  const book = new Discoveries("p");
  expect(book.list("ko")).toEqual([]);
  expect(book.record("well", 1)).toBe("well");
  expect(book.record("well", 0)).toBeUndefined();
  expect(new Discoveries("p").list("en")).toEqual([{ name: "Light spring", text: translations("en").examine.well![1] }]);
  expect(new Discoveries("q").list("ko")).toEqual([]);
  saved.set("abraxas-discoveries:p", '[null,{"key":"unknown","line":0},{"key":"well","line":-1}]');
  expect(new Discoveries("p").list("ko")).toEqual([]);
});

it("reaches all ending lines with the sights placed in the village", () => {
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => { throw new Error("unavailable"); } });
  onTestFinished(() => { vi.unstubAllGlobals(); });
  const book = new Discoveries("map");
  const { ending } = translations("ko").ui.discoveries;
  const seen = new Set<string>();
  expect(book.ending("ko")).toBe(ending.none);
  for (const prop of village.props) {
    if (/^(moka|lumi|echo|or|nature)-/.test(prop.id)) continue;
    const key = prop.zone ? prop.asset + "." + prop.zone : prop.asset;
    if (!translations("ko").examine[key] || seen.has(key)) continue;
    seen.add(key);
    book.record(key, 0);
    const list = book.list("ko"), n = list.length;
    const line = n < 8 ? ending.few : n < 17 ? ending.many : ending.all;
    expect(book.ending("ko")).toBe(line.replace("{first}", list[0]!.name).replace("{last}", list.at(-1)!.name));
  }
  expect(book.list("ko")).toHaveLength(17);
  expect(sightCount).toBe(17);
});

it("suppresses the discovery cue during a choice and for four seconds after it", () => {
  const overlay = { prepend: vi.fn() } as unknown as HTMLElement;
  const clock = vi.spyOn(performance, "now").mockReturnValue(0);
  onTestFinished(() => { setMeasureQuiet(false); clock.mockRestore(); });
  setMeasureQuiet(true);
  showDiscovery(overlay, "well");
  setMeasureQuiet(false);
  clock.mockReturnValue(3999);
  showDiscovery(overlay, "well");
  expect(overlay.prepend).not.toHaveBeenCalled();
});

it("keeps the same line of a landmark when language changes mid-visit", () => {
  const panel = { querySelector: () => body, setAttribute: vi.fn(), focus: vi.fn() };
  const body = { textContent: "" };
  const record = vi.fn();
  const game = Object.assign(Object.create(Game.prototype), {
    state: { lang: "ko", playId: "play" }, notebook: { playId: "play", record },
    overlay: { querySelector: () => panel, replaceChildren: vi.fn() }, panel: vi.fn(),
    village: { setEnabled: vi.fn() }, controls: { setActive: vi.fn() },
  });
  game.interact("examine:well");
  const index = record.mock.calls[0]![1] as number;
  game.state.lang = "en";
  game.reloadDialogue();
  expect(body.textContent).toBe(translations("en").examine.well![index]);
  expect(record).toHaveBeenCalledOnce();
  game.panel.mock.calls[0][1][0][1]();
  expect(game.reloadDialogue).toBeNull();
});

it("examining and closing leaves the choice log and progress unchanged", () => {
  const game = Object.create(Game.prototype) as any;
  game.state = { lang: "ko", playId: "play", log: [{ id: "prologue_01", pick: "a" }], completed: ["lumi"], segment: "hub" };
  const before = structuredClone(game.state);
  game.snapshot = { segment: "ep_moka" };
  game.command = vi.fn();
  game.controls = { setActive: vi.fn() };
  game.village = { setEnabled: vi.fn() };
  game.overlay = { querySelector: () => null, replaceChildren: vi.fn() };
  let close: (() => void) | undefined;
  game.panel = vi.fn((_text: string, buttons: [string, () => void][]) => { close = buttons[0]?.[1]; });
  game.save = vi.fn();

  game.interact("examine:well");
  expect(game.panel).toHaveBeenCalledOnce();
  close!();
  expect(game.state).toEqual(before);
  expect(game.command).not.toHaveBeenCalled();
  expect(game.save).not.toHaveBeenCalled();
  expect(game.village.setEnabled).toHaveBeenCalledWith(true);
});
