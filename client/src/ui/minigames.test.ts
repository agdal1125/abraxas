import { expect, onTestFinished, test, vi } from "vitest";
import { translations } from "../content";
import { minigameBoard } from "./minigames";

function boardDocument() {
  const state = { attached: true, covered: false };
  type MockEl = {
    className: string;
    textContent: string;
    disabled: boolean;
    style: { left: string; setProperty: ReturnType<typeof vi.fn> };
    dataset: Record<string, string>;
    attrs: Record<string, string>;
    onclick?: () => void;
    addEventListener: (type: string, callback: () => void) => void;
    setAttribute: (name: string, value: string) => void;
    getAttribute: (name: string) => string | undefined;
    append: ReturnType<typeof vi.fn>;
    querySelector: () => { style: { setProperty: ReturnType<typeof vi.fn> } };
    querySelectorAll: () => MockEl[];
    focus: ReturnType<typeof vi.fn>;
    classList: { add: ReturnType<typeof vi.fn>; remove: ReturnType<typeof vi.fn>; toggle: ReturnType<typeof vi.fn> };
    closest: () => boolean;
    readonly isConnected: boolean;
  };
  const elements: MockEl[] = [];
  const body = {} as MockEl;
  const doc = {
    body,
    activeElement: body as unknown,
    createElement: () => {
      const element: MockEl = {
        className: "", textContent: "", disabled: false,
        style: { left: "", setProperty: vi.fn() }, dataset: {}, attrs: {},
        onclick: undefined,
        addEventListener(type: string, callback: () => void) { if (type === "click") this.onclick = callback; },
        setAttribute(name: string, value: string) { this.attrs[name] = value; },
        getAttribute(name: string) { return this.attrs[name]; },
        append: vi.fn(), querySelector: () => ({ style: { setProperty: vi.fn() } }), querySelectorAll: () => [],
        focus: vi.fn(),
        classList: { add: vi.fn(), remove: vi.fn(), toggle: vi.fn() },
        closest: () => state.covered,
        get isConnected() { return state.attached; },
      };
      elements.push(element);
      return element;
    },
  };
  vi.stubGlobal("document", doc);
  onTestFinished(() => { vi.unstubAllGlobals(); });
  return { state, elements, doc };
}

test("a lifted record stone keeps its swap prompt across languages and can be put back", () => {
  const { elements } = boardDocument();
  let lang: "ko" | "en" = "ko";
  const copy = () => translations(lang).residents.echo;
  const save = vi.fn();
  const { refresh } = minigameBoard({ kind: "shelf", index: 2, rounds: 3 }, copy,
    { onAuto: vi.fn(), onClose: vi.fn() }, save);
  const stone = elements.find(el => el.className === "book book-4")!;
  const status = elements.find(el => el.className === "minigame-status")!;
  stone.onclick!();
  expect(status.textContent).toBe(copy().game.yourTurn);
  lang = "en"; refresh();
  expect(status.textContent).toBe(copy().game.yourTurn);
  stone.onclick!();
  expect(status.textContent).toBe(copy().game.howto);
  expect(save).not.toHaveBeenCalled();
});

test.each([
  [550, "early"], [1000, "late"], [1200, "early"], [1650, "late"],
] as const)("at %i ms the oven reports a miss relative to the direction of travel", (elapsed, hint) => {
  const { elements } = boardDocument();
  let frame: FrameRequestCallback;
  vi.stubGlobal("requestAnimationFrame", (next: FrameRequestCallback) => { frame = next; return 1; });
  minigameBoard({ kind: "oven", index: 0, rounds: 3 }, () => translations("ko").moka,
    { onAuto: vi.fn(), onClose: vi.fn() }, vi.fn());
  for (let ms = 0; ms <= elapsed; ms += 50) frame!(ms + 1);
  elements.find(el => el.className === "oven-action")!.onclick!();
  expect(elements.find(el => el.className === "minigame-status")!.textContent).toBe(translations("ko").moka.game[hint]);
});

test("the oven pauses behind a menu, holds a miss once and stops on exit", () => {
  const { state, elements } = boardDocument();
  let frame: FrameRequestCallback | undefined;
  vi.stubGlobal("requestAnimationFrame", (next: FrameRequestCallback) => { frame = next; return 1; });
  const tick = (ms: number) => { const next = frame!; frame = undefined; next(ms); };
  let lang: "ko" | "en" = "ko";
  const { refresh } = minigameBoard({ kind: "oven", index: 0, rounds: 3 }, () => translations(lang).moka,
    { onAuto: vi.fn(), onClose: vi.fn() }, vi.fn());
  const needle = elements.find(el => el.className === "oven-needle")!;
  tick(10); tick(90);
  const position = needle.style.left;
  state.covered = true; tick(180);
  lang = "en"; refresh(); tick(600);
  expect(elements.find(el => el.className === "oven-action")!.textContent).toBe(translations("en").moka.game.action);
  state.covered = false; tick(3400);
  expect(needle.style.left).toBe(position);
  tick(3480);
  expect(needle.style.left).not.toBe(position);
  const missed = needle.style.left;
  const action = elements.find(el => el.className === "oven-action")!;
  action.onclick!();
  tick(3580); tick(3680); tick(3780);
  action.onclick!();
  expect(elements.find(el => el.className === "minigame-status")!.textContent).toBe(translations("en").moka.game.early);
  expect(needle.style.left).toBe(missed);
  tick(3880); tick(3980); tick(4080); tick(4180);
  expect(needle.style.left).toBe(missed);
  tick(4280);
  expect(needle.style.left).not.toBe(missed);
  state.attached = false; tick(4380);
  expect(frame).toBeUndefined();
});

test("ribbons move focus to the first button after intro only when focus is on the board or body", () => {
  const runCase = (target: "board" | "body" | "auto", index = 0) => {
    const { elements, doc } = boardDocument();
    let now = 0;
    let frame: FrameRequestCallback | undefined;
    vi.stubGlobal("requestAnimationFrame", (next: FrameRequestCallback) => { frame = next; return 1; });
    const { board } = minigameBoard({ kind: "ribbons", index, rounds: 3 }, () => translations("ko").residents.lumi,
      { onAuto: vi.fn(), onClose: vi.fn() }, vi.fn());
    const firstRibbon = elements.find(el => el.className === "ribbon ribbon-pink")!;
    const footerButtons = elements.slice(4, 6);
    doc.activeElement = target === "board" ? board : target === "body" ? doc.body : footerButtons[0];
    expect(firstRibbon.disabled).toBe(true);
    const end = (index === 0 ? 2200 : 0) + (3 + index) * 650 + 300;
    for (now = 0; now <= end + 200 && frame; now += 100) {
      if (now < end) expect(firstRibbon.disabled).toBe(true);
      const next = frame; frame = undefined; next(now);
    }
    expect(firstRibbon.disabled).toBe(false);
    if (target === "auto") expect(firstRibbon.focus).not.toHaveBeenCalled();
    else expect(firstRibbon.focus).toHaveBeenCalledOnce();
  };
  runCase("board");
  runCase("body");
  runCase("auto");
  runCase("board", 1);
  runCase("board", 2);
});

test("gears report alignment only through aria-pressed and keep a plain localized name", () => {
  const { elements } = boardDocument();
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
  let lang: "ko" | "en" = "ko";
  const copy = () => translations(lang).residents.or;
  const { refresh } = minigameBoard({ kind: "gears", index: 2, rounds: 3 }, copy,
    { onAuto: vi.fn(), onClose: vi.fn() }, vi.fn());
  const gears = elements.filter(el => el.className === "gear");
  expect(gears.length).toBeGreaterThanOrEqual(2);
  const check = (gear: typeof gears[number], index: number) => {
    expect(gear.getAttribute("aria-label")).toBe(copy().game.marks[index]);
    expect(gear.getAttribute("aria-pressed")).toBe(String(gear.dataset.solve === undefined));
  };
  gears.forEach(check);
  const target = gears.find(g => g.getAttribute("aria-pressed") === "false")!;
  const targetIndex = gears.indexOf(target);
  for (let clicks = 0; clicks < 4 && target.getAttribute("aria-pressed") === "false"; clicks++) {
    target.onclick!();
  }
  expect(target.getAttribute("aria-pressed")).toBe("true");
  check(target, targetIndex);
  lang = "en";
  refresh();
  gears.forEach(check);
});
