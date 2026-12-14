import { translations } from "./content";
import { preferredLanguage, type Language } from "./language";
import { Village } from "./scenes/village";
import { Game } from "./ui/game";
import { loadingMessage } from "./ui/intro-hints";
import { configurePlayTransport } from "./net/plays";
import { enterFullscreenOnTouch, fullscreenSupported } from "./fullscreen";
import { offerSwipeToHideToolbar } from "./soft-fullscreen";
import "./style.css";
import { watchErrors } from "./net/events";

const app = document.querySelector<HTMLElement>("#app")!;
// CSS variables resolve relative URLs against the consuming stylesheet in dist/assets/.
const reflection = document.querySelector<HTMLLinkElement>("#reflection-art")!;
document.body.style.setProperty("--reflection-art", `url("${reflection.href}")`);
const loading = document.querySelector<HTMLElement>(".loading-screen")!;
const rotate = document.createElement("div");
rotate.className = "rotate-notice"; rotate.setAttribute("role", "status");
document.body.append(rotate);
let toolbarLanguage: ((lang: Language) => void) | undefined;
function localizeViewport(lang: Language): void {
  document.documentElement.lang = lang;
  loading.textContent = loadingMessage(lang);
  rotate.textContent = lang === "ko" ? "기기를 가로로 돌려 주세요" : "Turn your device sideways";
  toolbarLanguage?.(lang);
}
let recovery: HTMLElement | undefined, toolbarPrompt: HTMLElement | undefined;
const updateViewport = () => {
  const viewport = window.visualViewport;
  const width = viewport?.width ?? window.innerWidth, height = viewport?.height ?? window.innerHeight;
  const frame = { width: `${width}px`, height: `${height}px`, left: `${viewport?.offsetLeft ?? 0}px`, top: `${viewport?.offsetTop ?? 0}px` };
  Object.assign(app.style, frame);
  if (recovery) Object.assign(recovery.style, frame);
  const portrait = Math.min(width, height) < 600 && height > width;
  const blocked = portrait || !!recovery;
  if (toolbarPrompt) toolbarPrompt.inert = blocked;
  app.inert = blocked || (!!toolbarPrompt && !toolbarPrompt.hidden);
  rotate.hidden = !portrait;
  Object.assign(rotate.style, frame);
  window.dispatchEvent(new CustomEvent("abraxas:viewport", { detail: { portrait, width, height } }));
};
let resizeFrame = 0;
const scheduleViewport = () => {
  if (!resizeFrame) resizeFrame = requestAnimationFrame(() => { resizeFrame = 0; updateViewport(); });
};
window.addEventListener("resize", scheduleViewport);
window.addEventListener("orientationchange", scheduleViewport);
window.visualViewport?.addEventListener("resize", scheduleViewport);
window.visualViewport?.addEventListener("scroll", scheduleViewport);
document.addEventListener("fullscreenchange", scheduleViewport);
updateViewport();

if (fullscreenSupported()) {
  enterFullscreenOnTouch();
} else if (window.matchMedia("(pointer: coarse)").matches && !window.matchMedia("(display-mode: standalone)").matches && !window.matchMedia("(display-mode: fullscreen)").matches && !(navigator as Navigator & { standalone?: boolean }).standalone) {
  toolbarLanguage = offerSwipeToHideToolbar(window, document, prompt => {
    toolbarPrompt = prompt;
    updateViewport();
  });
}
localizeViewport(preferredLanguage());

function showLoadFailure(host: HTMLElement): void {
  const copy = translations(document.documentElement.lang === "en" ? "en" : "ko").ui.hud;
  host.setAttribute("role", "alert");
  host.classList.add("load-failed");
  host.textContent = copy.loadFailed;
  const reload = document.createElement("button");
  reload.type = "button";
  reload.textContent = copy.reload;
  reload.addEventListener("click", () => window.location.reload());
  host.append(reload);
}

// Three restores GPU resources itself. Hold the player's place while the world
// is invisible and give them a way back if the browser never restores it.
function watchGraphics(): void {
  let retry: ReturnType<typeof setTimeout>;
  app.addEventListener("webglcontextlost", event => {
    event.preventDefault();
    if (recovery) return;
    const wait = document.createElement("div");
    wait.className = "loading-screen recovering";
    wait.setAttribute("role", "status");
    wait.textContent = loading.textContent;
    document.body.append(wait);
    recovery = wait;
    updateViewport();
    retry = setTimeout(() => showLoadFailure(wait), 6000);
  }, true);
  app.addEventListener("webglcontextrestored", () => {
    if (!recovery) return;
    clearTimeout(retry);
    const wait = recovery;
    recovery = undefined;
    updateViewport();
    requestAnimationFrame(() => wait.remove());
  }, true);
}

watchErrors(window);
async function start(): Promise<void> {
  const village = new Village(app, (completed, total) => {
    loading.style.setProperty("--prepared", `${100 * completed / total}%`);
  });
  watchGraphics();
  let source: Promise<Awaited<ReturnType<typeof import("./net/select-auth").createAuthSource>>> | undefined;
  configurePlayTransport({ auth: { getIdToken: async forceRefresh => {
    const config = await (source ??= import("./net/select-auth").then(({ createAuthSource }) => createAuthSource()).then(config => {
      configurePlayTransport(config);
      return config;
    }).catch(error => { source = undefined; throw error; }));
    return config.auth.getIdToken(forceRefresh);
  } } });
  // The menu and first reading use only the static shore. Keep the loading
  // scene behind them for players who finish before the village is ready.
  const game = new Game(app, village, localizeViewport);
  loading.classList.add("is-backdrop");
  await village.whenReady;
  updateViewport();
  if (import.meta.env.DEV) Object.assign(window, { __abraxas: { village, game } });
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) loading.remove();
  else { loading.classList.add("is-ready"); window.setTimeout(() => loading.remove(), 180); }
}
void start().catch(error => {
  // Keep the shore and a way back even if WebGL fails before the first asset request.
  console.error("Sanctuary could not start", error);
  app.replaceChildren(loading);
  showLoadFailure(loading);
});
