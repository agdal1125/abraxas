import { expect, onTestFinished, test, vi } from "vitest";
import { translations } from "../content";
import { minigameBoard } from "./minigames";

test("the oven pauses behind a menu and stops scheduling frames after leaving", () => {
  let attached = true, covered = false, frame: FrameRequestCallback | undefined;
  const elements: { className: string; style: { left: string }; textContent: string }[] = [];
  const node = () => {
    const element = {
      className: "", textContent: "", style: { left: "", setProperty: vi.fn() }, dataset: {},
      setAttribute: vi.fn(), append: vi.fn(), addEventListener: vi.fn(), querySelector: () => ({ style: { setProperty: vi.fn() } }),
      closest: () => covered, get isConnected() { return attached; },
    };
    elements.push(element);
    return element;
  };
  vi.stubGlobal("document", { createElement: node });
  vi.stubGlobal("requestAnimationFrame", (next: FrameRequestCallback) => { frame = next; return 1; });
  onTestFinished(() => { vi.unstubAllGlobals(); });
  const tick = (ms: number) => { const next = frame!; frame = undefined; next(ms); };
  let lang: "ko" | "en" = "ko";
  const { refresh } = minigameBoard({ kind: "oven", index: 0, rounds: 3 }, () => translations(lang).moka,
    { onAuto: vi.fn(), onClose: vi.fn() }, vi.fn());
  const needle = elements.find(el => el.className === "oven-needle")!;
  tick(10); tick(90);
  const position = needle.style.left;
  covered = true; tick(180);
  lang = "en"; refresh(); tick(600);
  expect(elements.find(el => el.className === "oven-action")!.textContent).toBe(translations("en").moka.game.action);
  covered = false; tick(3400);
  expect(needle.style.left).toBe(position);
  tick(3480);
  expect(needle.style.left).not.toBe(position);
  attached = false; tick(3560);
  expect(frame).toBeUndefined();
});
