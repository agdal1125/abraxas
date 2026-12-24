import { Village } from "./scenes/village";
import { Game } from "./ui/game";
import { translations } from "./content";
import { configurePlayTransport } from "./net/plays";
import { enterFullscreenOnTouch, fullscreenSupported } from "./fullscreen";
import { offerSwipeToHideToolbar } from "./soft-fullscreen";
import "./style.css";
import { watchErrors } from "./net/events";

function initialLanguage(): "ko" | "en" {
  try {
    const preferred = localStorage.getItem("abraxas-language");
    if (preferred === "ko" || preferred === "en") return preferred;
    const legacy = JSON.parse(localStorage.getItem("abraxas-prototype") ?? "null")?.lang;
    if (legacy === "ko" || legacy === "en") return legacy;
  } catch { /* Use the browser language when local storage is unavailable. */ }
  return navigator.language?.toLowerCase().startsWith("en") ? "en" : "ko";
}

const language = initialLanguage();
document.documentElement.lang = language;
const app = document.querySelector<HTMLElement>("#app")!;
const loading = document.createElement("div");
loading.className = "loading-screen"; loading.setAttribute("role", "status");
loading.textContent = translations(language).ui.loading; app.append(loading);
const rotate = document.createElement("div");
rotate.className = "rotate-notice"; rotate.setAttribute("role", "status");
const renderNotice = document.createElement("div"), message = document.createElement("span"), reload = document.createElement("button");
renderNotice.className = "render-notice"; renderNotice.hidden = true;
message.setAttribute("role", "alert");
reload.addEventListener("click", () => location.reload());
renderNotice.append(message, reload);
document.body.append(rotate, renderNotice);
let swipeHint: HTMLElement | undefined;
// A touch can start on either side of a cover and click the restored button on release.
let inputLayer = app;
let needsNewPress = false;
const interruptPress = () => { needsNewPress = true; };
window.addEventListener("pointerdown", event => {
  if (event.isPrimary) needsNewPress = false;
}, true);
window.addEventListener("click", event => {
  if (!needsNewPress || !event.detail) return; // Keyboard and assistive activations have no click count.
  event.preventDefault();
  event.stopImmediatePropagation();
}, true);
window.addEventListener("blur", interruptPress);
document.addEventListener("visibilitychange", () => { if (document.hidden) interruptPress(); });
let previousFocus: HTMLElement | null = null;
const updateViewport = () => {
  const viewport = window.visualViewport;
  const width = viewport?.width ?? window.innerWidth, height = viewport?.height ?? window.innerHeight;
  Object.assign(app.style, { width: `${width}px`, height: `${height}px`, left: `${viewport?.offsetLeft ?? 0}px`, top: `${viewport?.offsetTop ?? 0}px` });
  const portrait = height > width;
  rotate.hidden = !portrait;
  renderNotice.inert = portrait;
  if (swipeHint) swipeHint.inert = portrait || !renderNotice.hidden;
  const layer = portrait ? rotate : !renderNotice.hidden ? renderNotice : swipeHint && !swipeHint.hidden ? swipeHint : app;
  if (layer !== inputLayer) { interruptPress(); inputLayer = layer; }
  const blocked = layer !== app;
  // Rotation and context loss can overlap. Remember the control before the first cover.
  if (blocked && !app.inert) {
    const active = document.activeElement;
    previousFocus = active && app.contains(active) ? active as HTMLElement : null;
  }
  app.inert = blocked;
  const lang = document.documentElement.lang === "en" ? "en" : "ko";
  if (portrait && rotate.lang !== lang) {
    rotate.lang = lang;
    rotate.textContent = translations(lang).ui.rotate;
  }
  Object.assign(rotate.style, { width: `${width}px`, height: `${height}px`, left: `${viewport?.offsetLeft ?? 0}px`, top: `${viewport?.offsetTop ?? 0}px` });
  window.dispatchEvent(new CustomEvent("abraxas:viewport", { detail: { portrait, width, height } }));
  if (!blocked && previousFocus) {
    const focus = previousFocus; previousFocus = null;
    if (focus.isConnected) focus.focus({ preventScroll: true });
  }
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

if (fullscreenSupported()) {
  enterFullscreenOnTouch();
} else if (window.matchMedia("(pointer: coarse)").matches && !window.matchMedia("(display-mode: standalone)").matches && !window.matchMedia("(display-mode: fullscreen)").matches && !(navigator as Navigator & { standalone?: boolean }).standalone) {
  swipeHint = offerSwipeToHideToolbar(window, document, scheduleViewport);
}
updateViewport();

watchErrors(window);
let startupFailed = false;
function showRenderNotice(): void {
  const { ui, moka } = translations(document.documentElement.lang === "en" ? "en" : "ko");
  message.textContent = startupFailed ? ui.hud.loadFailed : ui.hud.renderLost;
  reload.textContent = moka.status.reload;
  renderNotice.hidden = false;
  updateViewport();
  if (startupFailed) reload.focus();
}

// Context events do not bubble. Let Three.js rebuild its resources before resuming input.
app.addEventListener("webglcontextlost", () => {
  if (startupFailed || !renderNotice.hidden) return;
  showRenderNotice();
}, true);
app.addEventListener("webglcontextrestored", () => {
  if (startupFailed || renderNotice.hidden) return;
  renderNotice.hidden = true;
  scheduleViewport();
}, true);

async function start(): Promise<void> {
  const village = await Village.load(app);
  await village.whenReady;
  let source: Promise<Awaited<ReturnType<typeof import("./net/select-auth").createAuthSource>>> | undefined;
  configurePlayTransport({ auth: { getIdToken: async forceRefresh => {
    const config = await (source ??= import("./net/select-auth").then(({ createAuthSource }) => createAuthSource()).then(config => {
      configurePlayTransport(config);
      return config;
    }).catch(error => { source = undefined; throw error; }));
    return config.auth.getIdToken(forceRefresh);
  } } });
  const game = new Game(app, village);
  updateViewport();
  if (import.meta.env.DEV) Object.assign(window, { __abraxas: { village, game } });
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) loading.remove();
  else { loading.classList.add("is-ready"); window.setTimeout(() => loading.remove(), 180); }
}

void start().catch(error => {
  startupFailed = true;
  loading.remove();
  showRenderNotice();
  console.error("Game startup failed", error);
});
