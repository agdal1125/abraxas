import { preferredLanguage, type Language } from "./language";
import { assetUrl } from "./asset-url";
import { Village } from "./scenes/village";
import { Game } from "./ui/game";
import { configurePlayTransport } from "./net/plays";
import { enterFullscreenOnTouch, fullscreenSupported } from "./fullscreen";
import { offerSwipeToHideToolbar } from "./soft-fullscreen";
import "./style.css";
import { watchErrors } from "./net/events";

const app = document.querySelector<HTMLElement>("#app")!;
app.style.setProperty("--reflection-art", `url("${assetUrl("assets/abraxas/pool.webp")}")`);
const loading = document.createElement("div");
loading.className = "loading-screen"; loading.setAttribute("role", "status");
app.append(loading);
const rotate = document.createElement("div");
rotate.className = "rotate-notice"; rotate.setAttribute("role", "status");
document.body.append(rotate);
let toolbarLanguage: ((lang: Language) => void) | undefined;
function localizeViewport(lang: Language): void {
  document.documentElement.lang = lang;
  loading.textContent = lang === "ko" ? "성소를 불러오는 중이에요" : "Loading the sanctuary…";
  rotate.textContent = lang === "ko" ? "기기를 가로로 돌려 주세요" : "Turn your device sideways";
  toolbarLanguage?.(lang);
}
const updateViewport = () => {
  const viewport = window.visualViewport;
  const width = viewport?.width ?? window.innerWidth, height = viewport?.height ?? window.innerHeight;
  Object.assign(app.style, { width: `${width}px`, height: `${height}px`, left: `${viewport?.offsetLeft ?? 0}px`, top: `${viewport?.offsetTop ?? 0}px` });
  const portrait = Math.min(width, height) < 600 && height > width;
  app.inert = portrait; rotate.hidden = !portrait;
  Object.assign(rotate.style, { width: `${width}px`, height: `${height}px`, left: `${viewport?.offsetLeft ?? 0}px`, top: `${viewport?.offsetTop ?? 0}px` });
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
  toolbarLanguage = offerSwipeToHideToolbar();
}
localizeViewport(preferredLanguage());

watchErrors(window);
const village = new Village(app);
void ((village as { whenReady?: Promise<void> }).whenReady ?? Promise.resolve()).then(async () => {
  let source: Promise<Awaited<ReturnType<typeof import("./net/select-auth").createAuthSource>>> | undefined;
  configurePlayTransport({ auth: { getIdToken: async forceRefresh => {
    const config = await (source ??= import("./net/select-auth").then(({ createAuthSource }) => createAuthSource()).then(config => {
      configurePlayTransport(config);
      return config;
    }).catch(error => { source = undefined; throw error; }));
    return config.auth.getIdToken(forceRefresh);
  } } });
  const game = new Game(app, village, localizeViewport);
  updateViewport();
  if (import.meta.env.DEV) Object.assign(window, { __abraxas: { village, game } });
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) loading.remove();
  else { loading.classList.add("is-ready"); window.setTimeout(() => loading.remove(), 180); }
}, () => { loading.remove(); });
