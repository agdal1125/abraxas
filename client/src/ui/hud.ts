import "./hud.css";
import { translations } from "../content";
import type { Discoveries } from "../core/discoveries";
import { measureQuiet } from "./sfx";

export function showDiscovery(overlay: HTMLElement, text: string): void {
  if (measureQuiet()) return;
  const tag = document.createElement("div");
  tag.className = "discovery-note";
  tag.setAttribute("role", "status");
  const stars = document.createElement("span");
  stars.setAttribute("aria-hidden", "true");
  stars.append(document.createElement("i"));
  tag.append(stars, text);
  overlay.prepend(tag);
}

export function discoveryButton(language: () => string, book: () => Discoveries, pause: (reading: boolean) => void): HTMLButtonElement {
  const open = document.createElement("button");
  open.className = "discovery-button";
  open.setAttribute("aria-haspopup", "dialog");
  const label = () => {
    open.lang = language();
    open.title = translations(open.lang).ui.discoveries.title;
    open.setAttribute("aria-label", open.title);
  };
  label();
  open.addEventListener("focus", label);
  open.addEventListener("pointerenter", label);
  open.addEventListener("click", () => {
    const lang = language(), { discoveries: copy, hud } = translations(lang).ui;
    const entries = book().list(lang);
    const dialog = document.createElement("dialog");
    dialog.className = "hud-menu-card discovery-book";
    dialog.lang = lang;
    const heading = document.createElement("h2");
    heading.id = "discovery-title";
    heading.textContent = copy.title;
    dialog.setAttribute("aria-labelledby", heading.id);
    const count = document.createElement("span");
    count.id = "discovery-count";
    count.textContent = copy.count.replace("{n}", String(entries.length));
    dialog.setAttribute("aria-describedby", count.id);
    const close = document.createElement("button");
    close.textContent = hud.close;
    close.addEventListener("click", () => dialog.close());
    const list = document.createElement("ul");
    list.tabIndex = 0;
    list.setAttribute("aria-label", copy.title);
    for (const { name, text } of entries) {
      const item = document.createElement("li"), title = document.createElement("strong");
      title.textContent = name;
      item.append(title, text);
      list.append(item);
    }
    dialog.append(heading, count, close);
    if (entries.length) dialog.append(list);
    else {
      const empty = document.createElement("p");
      empty.textContent = copy.empty;
      dialog.append(empty);
    }
    dialog.addEventListener("close", () => { dialog.remove(); pause(false); open.focus(); });
    pause(true);
    open.after(dialog);
    dialog.showModal();
  });
  return open;
}

// A stand is optional while carrying an item, but becomes the destination after putting it down.
export function guideTargets(available: string[], carrying = false): string[] {
  return carrying || available.length > 1 ? available.filter(id => !id.endsWith("-rest")) : available;
}

// Intersect the bearing from screen centre with the frame below the top HUD.
export function directionPoint(x: number, y: number, width: number, height: number, hudBottom: number) {
  const cx = width / 2, cy = height / 2;
  const top = hudBottom + 24;
  if (top > cy || cx < 84) return null;
  const scale = Math.min((cx - 84) / Math.max(1, Math.abs(x)), (cy - (y < 0 ? top : 92)) / Math.max(1, Math.abs(y)));
  // On short screens keep the label to one side of the player and nearby speaker.
  if (y < 0 && cy - top < 112 && Math.abs(x * scale) < 112) {
    if (cx < 84 + 112) return null;
    const dx = x < 0 ? -112 : 112;
    return { left: cx + dx, top, angle: Math.atan2(y + cy - top, x - dx) };
  }
  return { left: cx + x * scale, top: cy + y * scale, angle: Math.atan2(y, x) };
}

export function objectiveKey(segment: string, stage: string): "hub" | "character" | "quest" | "return" | "interlude" | "festival" | "gate" {
  if (segment.startsWith("ep_")) return stage === "quest" ? "quest" : stage === "return" ? "return" : "character";
  if (segment.startsWith("interlude_")) return "interlude";
  if (segment === "festival" || segment === "gate") return segment;
  return "hub";
}
