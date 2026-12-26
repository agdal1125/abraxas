import { afterEach, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ ready: undefined as Promise<void> | undefined, games: 0, noRenderer: false }));
vi.mock("./scenes/village", () => ({ Village: class { static async load() { return new this(); } whenReady = state.ready; constructor() { if (state.noRenderer) throw new Error("no WebGL"); } } }));
vi.mock("./ui/game", () => ({ Game: class { constructor() { state.games++; } } }));

class Element extends EventTarget {
  className = ""; textContent = ""; hidden = false; inert = false;
  style = {}; children: Element[] = [];
  classList = { add: vi.fn() };
  append(...children: Element[]) { this.children.push(...children); }
  remove() { this.removed = true; }
  removed = false;
  setAttribute() {}
  focus() {}
}

async function start(ready: Promise<void> | undefined, swipe = false, language = "ko") {
  vi.resetModules(); state.ready = ready; state.games = 0;
  const app = new Element(), body = new Element(), root = new Element();
  const doc = Object.assign(new EventTarget(), { body, documentElement: root, querySelector: () => app, createElement: () => new Element(), fullscreenEnabled: false });
  const win = Object.assign(new EventTarget(), { innerWidth: 390, innerHeight: 844, visualViewport: null, scrollY: 0, matchMedia: (query: string) => ({ matches: !swipe || !query.includes("display-mode") }), localStorage: { getItem: () => "1", setItem: () => {} } });
  vi.stubGlobal("navigator", { language });
  vi.stubGlobal("document", doc); vi.stubGlobal("window", win);
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => { callback(0); return 0; });
  await import("./main");
  return { app, body, win };
}

afterEach(() => { state.noRenderer = false; vi.unstubAllGlobals(); });

it("waits for village readiness before opening the game and sends the current viewport", async () => {
  let resolve!: () => void;
  const ready = new Promise<void>(done => { resolve = done; });
  const { app, win } = await start(ready);
  const events: unknown[] = [];
  win.addEventListener("abraxas:viewport", event => events.push((event as CustomEvent).detail));
  expect(state.games).toBe(0);
  resolve(); await ready; await Promise.resolve();
  expect(state.games).toBe(1);
  expect(app.inert).toBe(true);
  expect(events).toContainEqual({ portrait: true, width: 390, height: 844 });
});

it("keeps the rotation notice and input lock together on phones and tablets", async () => {
  const { app, body, win } = await start(undefined);
  const notice = body.children.find(child => child.className === "rotate-notice")!;
  expect(notice.hidden).toBe(false);
  expect(notice.textContent).toContain("가로");
  const resize = (width: number, height: number) => {
    win.innerWidth = width; win.innerHeight = height;
    win.dispatchEvent(new Event("resize"));
  };
  resize(844, 390);
  document.documentElement.lang = "en";
  resize(640, 800);
  expect(app.inert).toBe(true);
  expect(notice.hidden).toBe(false);
  expect(notice.textContent).toContain("landscape");
  resize(800, 640);
  expect(app.inert).toBe(false);
  expect(notice.hidden).toBe(true);
});

it("keeps title controls inactive while the toolbar hint or rotation notice covers them", async () => {
  const { app, body, win } = await start(undefined, true);
  const hint = body.children.find(child => child.className === "swipe-hint")!;
  expect(hint.inert).toBe(true);
  win.innerWidth = 844; win.innerHeight = 390;
  win.dispatchEvent(new Event("resize"));
  expect(hint.inert).toBe(false);
  expect(app.inert).toBe(true);
  win.scrollY = 20; win.dispatchEvent(new Event("scroll"));
  expect(app.inert).toBe(false);
  win.scrollY = 0; win.dispatchEvent(new Event("scroll"));
  expect(app.inert).toBe(true);
  hint.children.at(-1)!.dispatchEvent(new Event("click"));
  expect(app.inert).toBe(false);
});

it("uses the chosen language for loading, rotation and the toolbar even before game startup", async () => {
  vi.stubGlobal("localStorage", { getItem: (key: string) => key === "abraxas-language" ? "en" : '{"lang":"ko"}' });
  const { app, body } = await start(new Promise(() => {}), true);
  expect(document.documentElement.lang).toBe("en");
  expect(app.children[0]!.textContent).toContain("Loading");
  expect(body.children.find(child => child.className === "rotate-notice")?.textContent).toContain("landscape");
  expect(body.children.find(child => child.className === "swipe-hint")?.children[0]?.textContent).toBe("Swipe up gently");
});

it.each([[null, "en-US", "en"], ['{"lang":"ko"}', "en-US", "ko"], ["{", "ko-KR", "ko"]] as const)(
  "uses the saved game language before the browser fallback (%s, %s)", async (raw, language, expected) => {
    vi.stubGlobal("localStorage", { getItem: (key: string) => key === "abraxas-prototype" ? raw : null });
    await start(undefined, false, language);
    expect(document.documentElement.lang).toBe(expected);
  });

it("offers a manual reload after renderer creation fails", async () => {
  state.noRenderer = true;
  const reload = vi.fn();
  vi.stubGlobal("location", { reload });
  const { app, body } = await start(undefined);
  const notice = body.children.find(child => child.className === "render-notice")!;
  expect(notice.hidden).toBe(false);
  expect(app.inert).toBe(true);
  expect(state.games).toBe(0);
  expect(reload).not.toHaveBeenCalled();
  notice.children.at(-1)!.dispatchEvent(new Event("click"));
  expect(reload).toHaveBeenCalledOnce();
});

it("restores the map button only after the last covering notice goes away", async () => {
  const { app, win } = await start(undefined);
  const rotate = (portrait: boolean) => {
    win.innerWidth = portrait ? 320 : 568;
    win.innerHeight = portrait ? 568 : 320;
    win.dispatchEvent(new Event("resize"));
  };
  rotate(false);
  const button = { isConnected: true, focus: vi.fn() };
  Object.assign(document, { activeElement: button });
  Object.assign(app, { contains: (node: unknown) => node === button });
  rotate(true);
  Object.assign(document, { activeElement: document.body });
  app.dispatchEvent(new Event("webglcontextlost"));
  rotate(false);
  expect(button.focus).not.toHaveBeenCalled();
  app.dispatchEvent(new Event("webglcontextrestored"));
  expect(button.focus).toHaveBeenCalledExactlyOnceWith({ preventScroll: true });
  rotate(false);
  expect(button.focus).toHaveBeenCalledOnce();
});

it("drops clicks across covers, without consuming a keyboard activation or a new tap", async () => {
  const { win, app } = await start(undefined);
  const rotate = (portrait: boolean) => {
    win.innerWidth = portrait ? 390 : 844; win.innerHeight = portrait ? 844 : 390;
    win.dispatchEvent(new Event("resize"));
  };
  const down = () => win.dispatchEvent(Object.assign(new Event("pointerdown"), { isPrimary: true }));
  const click = (detail = 1) => win.dispatchEvent(Object.assign(new Event("click", { cancelable: true }), { detail }));
  const activate = vi.fn();
  win.addEventListener("click", activate);
  rotate(false);
  down(); rotate(true); rotate(false);
  expect(click()).toBe(false);
  expect(activate).not.toHaveBeenCalled();
  down(); rotate(false);
  expect(click()).toBe(true);
  down();
  app.dispatchEvent(new Event("webglcontextlost"));
  expect(click()).toBe(false);
  down();
  expect(click()).toBe(true);
  down();
  app.dispatchEvent(new Event("webglcontextrestored"));
  expect(click(0)).toBe(true);
  expect(click()).toBe(false);
  down();
  expect(click()).toBe(true);
  down(); win.dispatchEvent(new Event("blur"));
  expect(click()).toBe(false);
  expect(activate).toHaveBeenCalledTimes(4);
});

it("suspends input on context loss and still respects rotation on restore", async () => {
  const { app, body, win } = await start(undefined);
  win.innerWidth = 844; win.innerHeight = 390;
  win.dispatchEvent(new Event("resize"));
  const notice = body.children.find(child => child.className === "render-notice")!;
  app.dispatchEvent(new Event("webglcontextlost"));
  expect(notice.hidden).toBe(false);
  expect(app.inert).toBe(true);
  win.innerWidth = 390; win.innerHeight = 844;
  win.dispatchEvent(new Event("resize"));
  expect(notice.inert).toBe(true);
  app.dispatchEvent(new Event("webglcontextrestored"));
  expect(notice.hidden).toBe(true);
  expect(app.inert).toBe(true);
  win.innerWidth = 844; win.innerHeight = 390;
  win.dispatchEvent(new Event("resize"));
  expect(app.inert).toBe(false);
  expect(state.games).toBe(1);
});

it("does not open the game when village readiness fails", async () => {
  let reject!: (error: Error) => void;
  const ready = new Promise<void>((_, fail) => { reject = fail; });
  const { app, body } = await start(ready);
  reject(new Error("load failed")); await ready.catch(() => {}); await Promise.resolve();
  expect(state.games).toBe(0);
  expect(app.children.some(child => child.removed)).toBe(true);
  app.dispatchEvent(new Event("webglcontextrestored"));
  expect(body.children.find(child => child.className === "render-notice")?.hidden).toBe(false);
});
