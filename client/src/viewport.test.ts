import { afterEach, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ ready: undefined as Promise<void> | undefined, games: 0, canDraw: true }));
vi.mock("./scenes/village", () => ({ Village: class {
  whenReady = state.ready;
  constructor(_app: unknown, progress: (completed: number, total: number) => void) {
    if (!state.canDraw) throw new Error("WebGL unavailable");
    progress(1, 4);
  }
} }));
vi.mock("./ui/game", () => ({ Game: class { constructor() { state.games++; } } }));

class Element extends EventTarget {
  className = ""; textContent = ""; hidden = false; inert = false;
  style = { setProperty: vi.fn() }; children: Element[] = [];
  classList = { add: vi.fn() };
  append(...children: Element[]) { this.children.push(...children); }
  remove() { this.removed = true; }
  replaceChildren(...children: Element[]) { this.children = children; }
  removed = false;
  setAttribute() {}
}

async function start(ready: Promise<void> | undefined, canDraw = true, lang = "ko", mobile = false) {
  vi.resetModules(); state.ready = ready; state.games = 0; state.canDraw = canDraw;
  const app = new Element(), body = new Element(), root = new Element();
  const loading = new Element(), reflection = { href: "https://example.test/game/assets/abraxas/pool.webp?v=42" };
  loading.textContent = "Abraxas";
  app.append(loading);
  const doc = Object.assign(new EventTarget(), {
    body, documentElement: root, fullscreenEnabled: false, createElement: () => new Element(),
    querySelector: (key: string) => key === "#reflection-art" ? reflection : key === ".loading-screen" ? loading : app,
  });
  const win = Object.assign(new EventTarget(), { innerWidth: 390, innerHeight: 844, visualViewport: null, location: { reload: vi.fn() }, scrollY: 0, matchMedia: (query: string) => ({ matches: !mobile || !query.includes("display-mode") }), localStorage: { getItem: () => "1", setItem: () => {} } });
  if (mobile) vi.stubGlobal("navigator", { language: "ko-KR" });
  vi.stubGlobal("document", doc); vi.stubGlobal("window", win);
  vi.stubGlobal("localStorage", { getItem: (key: string) => key === "abraxas-language" ? lang : null });
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => { callback(0); return 1; });
  await import("./main");
  return { app, body, win, loading };
}

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it("shows the title over the loading shore and releases the world only once it is ready", async () => {
  let resolve!: () => void;
  const ready = new Promise<void>(done => { resolve = done; });
  const { app, body, win, loading } = await start(ready);
  const events: unknown[] = [];
  win.addEventListener("abraxas:viewport", event => events.push((event as CustomEvent).detail));
  expect(state.games).toBe(1);
  expect(loading.classList.add).toHaveBeenCalledWith("is-backdrop");
  expect("__abraxas" in win).toBe(false);
  expect(loading.textContent).toBe("성소를 불러오는 중이에요");
  expect(loading.removed).toBe(false);
  expect(loading.style.setProperty).toHaveBeenCalledWith("--prepared", "25%");
  resolve(); await ready; await Promise.resolve();
  expect(state.games).toBe(1);
  expect("__abraxas" in win).toBe(true);
  expect(app.inert).toBe(true);
  expect(loading.removed).toBe(true);
  expect(body.style.setProperty).toHaveBeenCalledWith("--reflection-art", 'url("https://example.test/game/assets/abraxas/pool.webp?v=42")');
  expect(events).toContainEqual({ portrait: true, width: 390, height: 844 });
});

it("does not open the game when village readiness fails", async () => {
  let reject!: (error: Error) => void;
  const ready = new Promise<void>((_, fail) => { reject = fail; });
  vi.spyOn(console, "error").mockImplementation(() => {});
  const { app, loading, win } = await start(ready);
  app.append(new Element());
  reject(new Error("load failed")); await ready.catch(() => {}); await Promise.resolve();
  expect("__abraxas" in win).toBe(false);
  expect(app.children).toEqual([loading]);
  expect(loading.removed).toBe(false);
  expect(loading.textContent).toContain("불러오지 못했어요");
  expect(loading.children[0]?.textContent).toBe("다시 불러오기");
  expect(win.location.reload).not.toHaveBeenCalled();
  loading.children[0]!.dispatchEvent(new Event("click"));
  expect(win.location.reload).toHaveBeenCalledTimes(1);
});

it("keeps an English way back if WebGL creation fails synchronously", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const { loading, win } = await start(undefined, false, "en");
  expect(state.games).toBe(0);
  expect(loading.removed).toBe(false);
  expect(loading.textContent).toContain("Couldn't load");
  expect(loading.children[0]?.textContent).toBe("Reload");
  expect(win.location.reload).not.toHaveBeenCalled();
});

it("freezes the journey through WebGL loss and leaves portrait protection in charge on recovery", async () => {
  vi.useFakeTimers();
  try {
    const { app, body, win } = await start(undefined);
    Object.assign(win, { innerWidth: 844, innerHeight: 390 });
    win.dispatchEvent(new Event("resize"));
    expect(app.inert).toBe(false);
    const lost = new Event("webglcontextlost", { cancelable: true });
    app.dispatchEvent(lost);
    expect(lost.defaultPrevented).toBe(true);
    expect(app.inert).toBe(true);
    const wait = body.children.at(-1)!;
    expect(wait.textContent).toContain("성소");
    app.dispatchEvent(new Event("webglcontextlost"));
    expect(body.children.at(-1)).toBe(wait);
    Object.assign(win, { innerWidth: 390, innerHeight: 844 });
    app.dispatchEvent(new Event("webglcontextrestored"));
    expect(wait.removed).toBe(true);
    expect(app.inert).toBe(true);
    vi.advanceTimersByTime(10000);
    expect(wait.children).toHaveLength(0);
    expect(win.location.reload).not.toHaveBeenCalled();
  } finally { vi.useRealTimers(); }
});

it("offers a manual reload after a persistent graphics loss, without replacing the game on restore", async () => {
  vi.useFakeTimers();
  try {
    const { app, body, win } = await start(undefined, true, "en");
    Object.assign(win, { innerWidth: 844, innerHeight: 390 });
    app.dispatchEvent(new Event("webglcontextlost"));
    const wait = body.children.at(-1)!;
    expect(wait.textContent).toContain("Loading");
    vi.advanceTimersByTime(10000);
    expect(wait.children[0]?.textContent).toBe("Reload");
    expect(win.location.reload).not.toHaveBeenCalled();
    app.dispatchEvent(new Event("webglcontextrestored"));
    expect(app.inert).toBe(false);
    expect(wait.removed).toBe(true);
    expect(state.games).toBe(1);
  } finally { vi.useRealTimers(); }
});

it("gives the toolbar prompt exclusive input until a swipe or dismissal, including on rotation and recovery", async () => {
  const { app, body, win } = await start(undefined, true, "ko", true);
  const prompt = body.children.find(child => child.className === "swipe-hint")!;
  expect(prompt.inert).toBe(true);
  Object.assign(win, { innerWidth: 568, innerHeight: 320 });
  win.dispatchEvent(new Event("resize"));
  expect(prompt.inert).toBe(false);
  expect(app.inert).toBe(true);
  win.scrollY = 96; win.dispatchEvent(new Event("scroll"));
  expect(app.inert).toBe(false);
  win.scrollY = 0; win.dispatchEvent(new Event("scroll"));
  expect(app.inert).toBe(true);
  app.dispatchEvent(new Event("webglcontextlost"));
  expect(prompt.inert).toBe(true);
  app.dispatchEvent(new Event("webglcontextrestored"));
  expect(prompt.inert).toBe(false);
  expect(app.inert).toBe(true);
  prompt.children.at(-1)!.dispatchEvent(new Event("click"));
  expect(app.inert).toBe(false);
});
