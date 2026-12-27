import { afterEach, expect, it, vi } from "vitest";
import { playPrelude } from "./cinematic";
import { setSound } from "./sfx";

vi.mock("./sfx", () => ({ setSound: vi.fn() }));

class Element extends EventTarget {
  style = { setProperty: vi.fn() };
  children: Element[] = [];
  className = "";
  id = "";
  focus = vi.fn();
  dataset: Record<string, string> = {};
  textContent = "";
  type = "";
  src = "";
  poster = "";
  hidden = false;
  muted = false;
  paused = true;
  inert = false;
  closest() { return this.inert ? this : null; }
  playsInline = false;
  preload = "";
  play = vi.fn(() => Promise.reject<void>(new Error("blocked")));
  pause = vi.fn();
  append(...children: Element[]) { this.children.push(...children); }
  remove() { this.removed = true; }
  attributes: Record<string, string> = {};
  setAttribute(name: string, value: string) { this.attributes[name] = value; }
  removeAttribute(name: string) { if (name === "src") this.src = ""; }
  removed = false;
  click() { this.dispatchEvent(new Event("click")); }
}

const copy = { play: "Play", pause: "Pause", skip: "Skip", continue: "Continue", mute: "Mute", unmute: "Unmute", sound: "Sound", fallback: "Awake" };
function mockDocument(video = new Element()) {
  const page = Object.assign(new EventTarget(), { hidden: false, baseURI: "https://game.example/", createElement: (name: string) => name === "video" ? video : new Element() });
  vi.stubGlobal("document", page);
  vi.stubGlobal("window", new EventTarget());
  return page;
}
afterEach(() => { vi.useRealTimers(); vi.clearAllMocks(); vi.unstubAllGlobals(); });

it("offers a fallback after a missing video and cleans up on continue", async () => {
  mockDocument();
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  const host = new Element();
  const done = playPrelude(host as unknown as HTMLElement, "en", copy);
  const overlay = host.children[0]!;
  const video = overlay.children[0]!;
  const visible = () => overlay.children.slice(2).filter(b => !b.hidden).map(b => b.dataset.action);
  expect(visible()).toEqual(["play", "skip"]);
  video.dispatchEvent(new Event("error"));
  expect(visible()).toEqual(["continue"]);
  expect(overlay.style.setProperty).toHaveBeenLastCalledWith("--prelude-poster", 'url("https://game.example/cinematics/prelude-v8-meeting.webp")');
  expect(overlay.children.some(child => child.textContent === "Awake")).toBe(true);
  overlay.children.find(child => child.textContent === "Continue")!.click();
  expect(await done).toBe("ended");
  expect(video.pause).toHaveBeenCalled();
  expect(video.src).toBe("");
  expect(overlay.removed).toBe(true);
});

it.each(["skip", "mute", "outside"])("preserves keyboard access when a fallback replaces %s", async action => {
  const page = mockDocument(), host = new Element();
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  const done = playPrelude(host as unknown as HTMLElement, "en", copy);
  const controls = host.children[0]!.children;
  const video = controls[0]!, message = controls[1]!, playback = controls[2]!;
  if (action === "mute") video.dispatchEvent(new Event("playing"));
  Object.assign(page, { activeElement: controls.find(button => button.dataset.action === action) ?? host });
  video.dispatchEvent(new Event("error"));
  expect(playback.focus).toHaveBeenCalledTimes(action === "outside" ? 0 : 1);
  expect(message.id).toBeTruthy();
  expect(playback.attributes["aria-describedby"]).toBe(message.id);
  playback.click();
  expect(await done).toBe("ended");
});

it("keeps the poster until manual playback and hides sound until the film starts", async () => {
  vi.useFakeTimers();
  const video = new Element();
  video.play.mockRejectedValueOnce(new DOMException("blocked", "NotAllowedError"));
  mockDocument(video);
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  const host = new Element();
  const done = playPrelude(host as unknown as HTMLElement, "en", copy);
  await vi.advanceTimersByTimeAsync(12_000);
  const overlay = host.children[0]!;
  const sound = overlay.children.find(child => child.textContent === "Unmute")!;
  expect(video.poster).toContain("cinematics/prelude-v8.png");
  expect(overlay.style.setProperty).toHaveBeenCalledWith("--prelude-poster", `url("${video.poster}")`);
  expect(video.src).toContain("cinematics/prelude-v8.mp4");
  expect(overlay.className).toContain("waiting");
  expect(sound.hidden).toBe(true);
  overlay.children.find(child => child.textContent === "Play")!.click();
  video.dispatchEvent(new Event("playing"));
  expect(sound.hidden).toBe(false);
  expect(overlay.className).toBe("cinematic");
  // The name never changes, so the pressed state alone says whether sound is on.
  expect(sound.attributes).toEqual({ "aria-label": "Sound", "aria-pressed": "false" });
  sound.click();
  expect(setSound).toHaveBeenLastCalledWith(true);
  expect(sound.textContent).toBe("Mute");
  expect(sound.attributes).toEqual({ "aria-label": "Sound", "aria-pressed": "true" });
  sound.click();
  expect(setSound).toHaveBeenLastCalledWith(false);
  expect(sound.textContent).toBe("Unmute");
  expect(sound.attributes).toEqual({ "aria-label": "Sound", "aria-pressed": "false" });
  overlay.children.find(child => child.textContent === "Skip")!.click();
  await done;
});

it("offers replay after autoplay rejection and falls back after ten seconds", async () => {
  vi.useFakeTimers();
  mockDocument();
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  const host = new Element();
  const done = playPrelude(host as unknown as HTMLElement, "en", copy);
  const overlay = host.children[0]!;
  const video = overlay.children[0]!;
  await Promise.resolve();
  overlay.children.find(child => child.textContent === "Play")!.click();
  expect(video.play).toHaveBeenCalledTimes(2);
  await vi.advanceTimersByTimeAsync(10_000);
  expect(overlay.children.some(child => child.textContent === "Awake")).toBe(true);
  overlay.children.find(child => child.textContent === "Continue")!.click();
  await done;
});

it("keeps a manually paused film when resuming is still buffering", async () => {
  vi.useFakeTimers();
  const host = new Element(), video = new Element();
  mockDocument(video);
  video.play.mockImplementationOnce(async () => { video.paused = false; video.dispatchEvent(new Event("playing")); });
  video.pause.mockImplementation(() => { video.paused = true; video.dispatchEvent(new Event("pause")); });
  const done = playPrelude(host as unknown as HTMLElement, "ko", { ...copy, continue: "계속" });
  const overlay = host.children[0]!, toggle = overlay.children[2]!;
  toggle.click();
  video.play.mockImplementationOnce(async () => { video.paused = false; throw new DOMException("Paused", "AbortError"); });
  toggle.click();
  toggle.click();
  await vi.advanceTimersByTimeAsync(10_001);
  expect(overlay.className).toBe("cinematic");
  expect(video.paused).toBe(true);
  expect(toggle.textContent).toBe(copy.play);
  overlay.children.find(child => child.textContent === "Skip")!.click();
  await done;
});

it("allows skipping while the video is waiting to play", async () => {
  mockDocument();
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  const host = new Element();
  const done = playPrelude(host as unknown as HTMLElement, "ko", { ...copy, continue: "계속" });
  const overlay = host.children[0]!;
  overlay.children.find(child => child.textContent === "Skip" && !child.hidden)!.click();
  expect(await done).toBe("skipped");
  expect(overlay.removed).toBe(true);
});

it("offers one way to continue without loading video in reduced motion", async () => {
  mockDocument();
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  const host = new Element();
  const done = playPrelude(host as unknown as HTMLElement, "ko", { ...copy, continue: "계속" });
  const overlay = host.children[0]!;
  expect(overlay.children.some(child => child.src !== "")).toBe(false);
  expect(overlay.children[0]!.poster).toBe("");
  expect(overlay.style.setProperty).toHaveBeenCalledWith("--prelude-poster", 'url("https://game.example/cinematics/prelude-v8-meeting.webp")');
  const buttons = overlay.children.slice(2).filter(button => !button.hidden);
  expect(buttons.map(b => b.textContent)).toEqual(["계속"]);
  buttons[0]!.click();
  await done;
  expect(overlay.removed).toBe(true);
});

it("stops behind the rotate notice or a background tab without overriding manual pause", async () => {
  vi.useFakeTimers();
  const host = new Element(), video = new Element(), page = mockDocument(video);
  video.play.mockImplementation(async () => { video.paused = false; video.dispatchEvent(new Event("playing")); });
  video.pause.mockImplementation(() => { video.paused = true; video.dispatchEvent(new Event("pause")); });
  const rotate = (portrait: boolean) => { host.inert = portrait; window.dispatchEvent(new Event("abraxas:viewport")); };
  const hide = (hidden: boolean) => { page.hidden = hidden; page.dispatchEvent(new Event("visibilitychange")); };
  const done = playPrelude(host as unknown as HTMLElement, "ko", { ...copy, continue: "계속" });
  const overlay = host.children[0]!;
  expect(video.paused).toBe(false);
  rotate(true);
  expect(video.paused).toBe(true);
  hide(true);
  rotate(false);
  await vi.advanceTimersByTimeAsync(12_000);
  expect(video.paused).toBe(true);
  hide(false);
  expect(video.paused).toBe(false);
  overlay.children.find(child => child.textContent === "Pause")!.click();
  hide(true); hide(false);
  expect(video.paused).toBe(true);
  expect(video.play).toHaveBeenCalledTimes(2);
  overlay.children.find(child => child.textContent === "Skip")!.click();
  await done;
  rotate(true); rotate(false);
  expect(video.play).toHaveBeenCalledTimes(2);
});

it("reports a film that plays to its end as ended, even if skip is pressed afterwards", async () => {
  const host = new Element(), video = new Element();
  mockDocument(video);
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  const done = playPrelude(host as unknown as HTMLElement, "en", copy);
  const skip = host.children[0]!.children.find(child => child.textContent === "Skip")!;
  video.dispatchEvent(new Event("ended"));
  skip.click();
  expect(await done).toBe("ended");
});
