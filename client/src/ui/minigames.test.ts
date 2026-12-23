import { expect, onTestFinished, test, vi } from "vitest";
import { translations } from "../content";
import { minigameBoard } from "./minigames";

function boardDocument() {
  const state = { attached: true, covered: false };
  const elements: { className: string; style: { left: string }; textContent: string; onclick?: () => void }[] = [];
  const node = () => {
    const element = {
      className: "", textContent: "", style: { left: "", setProperty: vi.fn() }, dataset: {},
      onclick: undefined as (() => void) | undefined,
      addEventListener(type: string, callback: () => void) { if (type === "click") this.onclick = callback; },
      setAttribute: vi.fn(), append: vi.fn(), querySelector: () => ({ style: { setProperty: vi.fn() } }),
      focus: vi.fn(), classList: { add: vi.fn() }, closest: () => state.covered, get isConnected() { return state.attached; },
    };
    elements.push(element);
    return element;
  };
  vi.stubGlobal("document", { createElement: node });
  onTestFinished(() => { vi.unstubAllGlobals(); });
  return { state, elements };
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
