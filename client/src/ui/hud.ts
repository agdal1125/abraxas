import "./hud.css";
import { translations } from "../content";
import type { Discoveries } from "../core/discoveries";
import { measureQuiet } from "./sfx";

export function showDiscovery(overlay: HTMLElement, text: string): Text | undefined {
  if (measureQuiet()) return;
  const tag = document.createElement("div");
  tag.className = "discovery-note";
  tag.setAttribute("role", "status");
  const stars = document.createElement("span");
  stars.setAttribute("aria-hidden", "true");
  stars.append(document.createElement("i"));
  const label = document.createTextNode(text);
  tag.append(stars, label);
  overlay.prepend(tag);
  return label;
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

// Ease the bearing, then intersect the current safe frame. Interpolating the
// pixel coordinates instead lets a new toast cover the label mid-transition.
export function directionPoint(x: number, y: number, width: number, height: number, hudBottom: number,
  hintTop = height, previous?: { angle: number; elapsed: number }) {
  const cx = width / 2, cy = height / 2;
  const top = hudBottom + 24, bottom = Math.min(height - 92, hintTop - 24);
  let angle = Math.atan2(y, x);
  if (previous && previous.elapsed > 0 && previous.elapsed < 250) {
    const delta = angle - previous.angle;
    angle = previous.angle + Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - Math.exp(-previous.elapsed / 65));
  }
  const dx = Math.cos(angle), dy = Math.sin(angle);
  const room = dy < 0 ? cy - top : bottom - cy;
  // Wait out exceptionally tall messages on short displays rather than covering the player.
  if (cx < 84 || top > cy || bottom < cy) return null;
  const radius = Math.min((cx - 84) / Math.max(1e-6, Math.abs(dx)), room / Math.max(1e-6, Math.abs(dy)));
  if (radius < 48) return null;
  return { left: cx + dx * radius, top: cy + dy * radius, angle };
}

export function objectiveKey(segment: string, stage: string): "hub" | "character" | "quest" | "return" | "interlude" | "festival" | "gate" {
  if (segment.startsWith("ep_")) return stage === "quest" ? "quest" : stage === "return" ? "return" : "character";
  if (segment.startsWith("interlude_")) return "interlude";
  if (segment === "festival" || segment === "gate") return segment;
  return "hub";
}
