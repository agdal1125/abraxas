import "./hud.css";
import { clamp } from "../core/clamp";
import { showGameDialog } from "./game-dialog";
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
  stars.append(document.createElement("i"), document.createElement("i"), document.createElement("i"));
  tag.append(stars, text);
  overlay.prepend(tag);
}

export function discoveryButton(book: () => Discoveries, pause: (reading: boolean) => void): HTMLButtonElement {
  const open = document.createElement("button");
  open.className = "discovery-button";
  open.setAttribute("aria-haspopup", "dialog");
  open.addEventListener("click", () => {
    const lang = open.lang, { discoveries: copy, hud } = translations(lang).ui;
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
    close.className = "is-back";
    close.textContent = hud.close;
    close.addEventListener("click", () => dialog.close());
    const list = document.createElement("ul");
    list.className = "reading";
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
    pause(true);
    open.after(dialog);
    showGameDialog(dialog, open, () => pause(false));
  });
  return open;
}

// A stand is optional while carrying an item, but becomes the destination after putting it down.
export function guideTargets(available: string[], carrying = false): string[] {
  return carrying || available.length > 1 ? available.filter(id => !id.endsWith("-rest")) : available;
}

// Group the confirmed work by task, so a longer branch never adds a dot.
export const errandStages = {
  lumi: [["choose_01", "table", "choose_02", "card"], ["choose_03", "notice_first", "notice_second", "stagekeeper"],
    ["choose_04", "material_delivery", "arrange"], ["choose_05", "welcome", "choose_06", "score_delivery"], ["report"]],
  moka: [["choose_route", "deliver"], ["reservation", "reservation_action"], ["choose_display", "arrange"],
    ["share", "share_action", "order", "order_action", "feedback"], ["report"]],
  echo: [["choose_01", "enclose", "book_delivery"], ["choose_02", "search", "record_delivery", "choose_03", "notebook_delivery", "organizer"],
    ["choose_04", "arrange", "reading"], ["choose_05", "bookmark", "choose_06", "legend_delivery"], ["report"]],
  or: [["choose_01", "fire", "choose_02", "find_sand", "sand", "sand_delivery"], ["gears", "choose_03", "weight", "assistant"],
    ["choose_04", "review", "lantern_link", "choose_05", "hook"], ["choose_06", "finish", "bell_delivery"], ["report"]],
};

// Intersect the bearing from screen centre with the frame below the top HUD.
export function directionPoint(x: number, y: number, width: number, height: number, hudBottom: number,
  hud?: { left: number; right: number; top: number; busy: boolean; gate: boolean; centerY?: number }) {
  const cx = width / 2, cy = height / 2;
  const target = x + cx;
  const center = hud?.centerY !== undefined && hud.centerY > hud.top + 56 && hud.centerY < height ? hud.centerY : undefined;
  // Point across at the visible face when the goal covers the floating marker.
  if (hud && !hud.busy && center !== undefined && y + cy < hudBottom + 24 && target > 0 && target < Math.min(hud.left + 24, hud.right - 24)) {
    const gap = 64;
    const left = target + gap;
    const top = Math.max(hudBottom + 28, Math.min(center, hud.top + 118));
    return { left, top, format: "icon" };
  }
  // Keep the route close to the target, away from both the toolbar and the player.
  if (hud && !hud.busy && y + cy < hud.top + 68) {
    const room = hud.right - hud.left;
    let top = hud.top + 24, left = (hud.left + hud.right) / 2;
    let format = room < 100 ? "icon" : room < 168 ? "short" : "full";
    if (center !== undefined && target >= hud.right - 24 && target < width) {
      // A visible object under the toolbar needs a pointer next to it, not above the player.
      const distance = Math.min(68, width * .12);
      left = target - distance >= hud.left + 32 ? target - distance : Math.min(target + distance, hud.right + 132);
      top = clamp(center, hud.top + 80, hud.top + 98);
      format = "icon";
    } else if (room < (hud.gate ? 56 : 64)) {
      // A three-line objective can fill the gap. Continue the row of tools below the right corner.
      top += 56;
      const side = target > hud.right + 78 ? -1 : 1;
      left = clamp(target + side * 58, hud.right + 24, hud.right + 132);
    } else if (!hud.gate) {
      const side = target > left ? -1 : 1;
      if (room >= 168) left = clamp(target + side * 116, hud.left + 84, hud.right - 84);
      if (room < 168 || Math.abs(left - target) < 106) {
        format = "icon";
        left = clamp(target + side * 68, hud.left + 32, hud.right - 32);
      }
    }
    return { left, top: format === "full" ? Math.max(36, top) : top, format };
  }
  const clearance = hud?.gate ? 208 : 112;
  // A four-line destination can reach 68px with large text. Keep a 48px arrow when it won't fit.
  const top = hudBottom + (hud && !hud.gate ? 36 : 24);
  if (cx < 84) return null;
  if (top > cy) return hud && hudBottom + 28 <= height - 84
    ? { left: x < 0 ? 40 : width - 40, top: hudBottom + 28, format: "icon" } : null;
  const scale = Math.min((cx - 84) / Math.max(1, Math.abs(x)), (cy - (y < 0 ? top : 92)) / Math.max(1, Math.abs(y)));
  // Leave room for the gathered guardians when pointing from the festival toward the gate.
  const offset = Math.min(clearance, cx - 84);
  if (y < 0 && cy - top < clearance && Math.abs(x * scale) < offset) {
    if (offset < 112) return null;
    const dx = x < 0 ? -offset : offset;
    return { left: cx + dx, top };
  }
  const left = cx + x * scale, edge = cy + y * scale;
  return { left, top: edge };
}

export function objectiveKey(segment: string, stage: string): "hub" | "character" | "quest" | "return" | "interlude" | "festival" | "gate" {
  if (segment.startsWith("ep_")) return stage === "quest" ? "quest" : stage === "return" ? "return" : "character";
  if (segment.startsWith("interlude_")) return "interlude";
  if (segment === "festival" || segment === "gate") return segment;
  return "hub";
}
