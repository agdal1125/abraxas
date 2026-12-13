import { afterEach, expect, it, vi } from "vitest";
import { boardClock } from "./board-clock";

afterEach(() => { vi.unstubAllGlobals(); });

function mount() {
  const frames = new Map<number, FrameRequestCallback>();
  let id = 0, now = 0, inert = false;
  vi.stubGlobal("requestAnimationFrame", (fn: FrameRequestCallback) => { frames.set(++id, fn); return id; });
  vi.stubGlobal("cancelAnimationFrame", (key: number) => frames.delete(key));
  const board = { isConnected: true, ownerDocument: { hidden: false }, closest: () => inert ? {} : null };
  const clock = boardClock(board as unknown as HTMLElement);
  function frame(delta = 50) {
    now += delta;
    const queue = [...frames.values()];
    frames.clear();
    queue.forEach(fn => fn(now));
  }
  return { board, clock, frame, frames, pause: (value: boolean) => { inert = value; } };
}

it("pauses the hearth and ribbon sequence behind settings, portrait mode and hidden tabs", () => {
  const { board, clock, frame, pause } = mount();
  const oven = vi.fn(), lit = vi.fn();
  clock.animate(oven);
  clock.after(100, lit);
  frame(); frame();
  pause(true); frame(2400);
  pause(false); board.ownerDocument.hidden = true; frame(8100);
  expect(oven).toHaveBeenCalledTimes(2);
  board.ownerDocument.hidden = false; frame(1500);
  expect(oven).toHaveBeenLastCalledWith(50);
  expect(lit).not.toHaveBeenCalled();
  frame(); frame();
  expect(lit).toHaveBeenCalledTimes(1);
});

it("drops the pending win and audio when a board is replaced", () => {
  const { board, clock, frame, frames } = mount();
  const clear = vi.fn(), tick = vi.fn();
  clock.animate(tick);
  clock.after(650, clear);
  frame();
  board.isConnected = false;
  for (let i = 0; i < 20; i++) frame();
  expect(frames.size).toBe(0);
  expect(tick).toHaveBeenCalledTimes(1);
  expect(clear).not.toHaveBeenCalled();
});

it("does not fast-forward all cues on a suspended frame or leak a cue into a new round", () => {
  const { clock, frame, frames } = mount();
  const calls: string[] = [];
  clock.after(160, () => calls.push("second"));
  clock.after(80, () => calls.push("first"));
  frame(); frame(8400);
  expect(calls).toEqual(["first"]);
  clock.stop();
  clock.after(650, () => calls.push("save"));
  frame();
  for (let i = 0; i < 15; i++) frame();
  expect(calls).toEqual(["first", "save"]);
  expect(frames.size).toBe(0);
});
