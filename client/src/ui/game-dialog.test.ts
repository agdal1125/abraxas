import { expect, it, onTestFinished, vi } from "vitest";
import { showGameDialog } from "./game-dialog";

it("pauses a dialog behind recovery without dismissing it or losing the reader's place", () => {
  const viewport = Object.assign(new EventTarget(), { innerWidth: 568, innerHeight: 320 });
  vi.stubGlobal("window", viewport);
  onTestFinished(() => { vi.unstubAllGlobals(); });
  const ends = new Map<string, boolean>();
  const list = Object.assign(new EventTarget(), {
    scrollTop: 72, clientHeight: 120, scrollHeight: 192,
    classList: { toggle: (name: string, on: boolean) => ends.set(name, on) },
  });
  const trigger = { focus: vi.fn() }, dismiss = vi.fn();
  let blocked = false;
  const dialog = Object.assign(new EventTarget(), {
    open: false, remove: vi.fn(), closest: () => blocked,
    querySelector: () => list,
    showModal() { this.open = true; },
    close() { this.open = false; },
  });
  const update = (inert: boolean) => { blocked = inert; viewport.dispatchEvent(new Event("abraxas:viewport")); };
  showGameDialog(dialog as unknown as HTMLDialogElement, trigger as unknown as HTMLElement, dismiss);
  expect(ends.get("has-above")).toBe(true);
  expect(ends.get("has-more")).toBe(false);
  list.dispatchEvent(new Event("scroll"));
  update(true);
  expect(dialog.open).toBe(false);
  list.scrollTop = 0;
  list.dispatchEvent(new Event("scroll"));
  update(false);
  dialog.dispatchEvent(new Event("close"));
  expect(dialog.open).toBe(true);
  expect(dismiss).not.toHaveBeenCalled();
  expect(list.scrollTop).toBe(72);
  list.scrollTop = 0;
  list.dispatchEvent(new Event("scroll"));
  expect(ends.get("has-above")).toBe(false);
  expect(ends.get("has-more")).toBe(true);
  list.scrollHeight = list.clientHeight;
  update(false);
  expect(ends.get("has-more")).toBe(false);
  dialog.close();
  dialog.dispatchEvent(new Event("close"));
  update(true);
  update(false);
  expect(dialog.open).toBe(false);
  expect(trigger.focus).toHaveBeenCalledOnce();
  expect(dismiss).toHaveBeenCalledOnce();
});
