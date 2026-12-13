import { assetUrl } from "../asset-url";
import type { UI } from "../content";

/**
 * Head-and-shoulders portraits beside the dialogue, cut from the same front paintings as the sprite cards
 * (assets/source/concepts/characters-v3/build_portraits.py). One neutral picture per speaker: no expressions, so a
 * portrait never hints at how a speaker would like you to answer.
 */
export const PORTRAIT_FILES = ["sola", "pomu", "selen", "tors", "demi", "wisp", "garland", "hearth", "archive", "anvil", "shore", "little-a", "little-b"] as const;
export type PortraitFile = typeof PORTRAIT_FILES[number] | "player";

type SpeakerNames = Pick<UI, "npc" | "questNpc" | "names">;

/**
 * The portrait for the name on the speaker tag, or null for narration and anyone without one.
 * Two little sprites share the tag "Little Sprite"; a line spoken by the second carries the ink tag `# portrait:little-b`
 * (passed as `variant`), which swaps the first one's picture. The visible name stays the same.
 */
export function portraitFor(name: string, ui: SpeakerNames, variant?: string): PortraitFile | null {
  const byName: Record<string, PortraitFile> = {
    [ui.names.player]: "player",
    [ui.npc.lumi]: "sola", [ui.npc.moka]: "pomu", [ui.npc.echo]: "selen", [ui.npc.or]: "tors",
    [ui.questNpc.s1j2]: "garland", [ui.questNpc.v1j2]: "hearth", [ui.questNpc.t1p2]: "archive", [ui.questNpc.s2j2]: "anvil",
    [ui.names.postman]: "wisp", [ui.names.demi]: "demi", [ui.names.dogUnknown]: "demi",
    [ui.names.shoreSprite]: "shore", [ui.names.littleSprite]: "little-a",
  };
  const file = Object.hasOwn(byName, name) ? byName[name]! : null;
  return file === "little-a" && variant === "little-b" ? "little-b" : file;
}

// The guardian of each episode and the spirit whose errand runs in it.
const EPISODE_PORTRAITS: Record<string, readonly PortraitFile[]> = { lumi: ["sola", "garland"], moka: ["pomu", "hearth"], echo: ["selen", "archive"], or: ["tors", "anvil"] };

/**
 * The portrait to keep beside a measured choice. A face is shown only when the item belongs to that speaker's episode
 * (`item.npc`, or its errand spirit). Items with no npc (prologue, interludes, festival, gate) are meant to have no
 * one expecting an answer, so a guardian's face beside them could hint at one: those choices show none (G1, 2026-12-11).
 */
export function measuredPortrait(speaker: PortraitFile | null, itemNpc: string | null | undefined): PortraitFile | null {
  return speaker && itemNpc && EPISODE_PORTRAITS[itemNpc]?.includes(speaker) ? speaker : null;
}

/**
 * The tag already names the speaker, so the picture is hidden from screen readers.
 * `fresh` plays the 200 ms entrance only when the speaker changes, never while choices are showing.
 */
export function portraitElement(file: PortraitFile | "star-egg", fresh: boolean): HTMLElement {
  const frame = document.createElement("div");
  frame.className = fresh ? "speaker-portrait is-new" : "speaker-portrait";
  frame.setAttribute("data-portrait", file);
  frame.setAttribute("aria-hidden", "true");
  const img = document.createElement("img");
  img.alt = ""; img.decoding = "async"; img.draggable = false;
  img.src = file === "star-egg" ? `${import.meta.env.BASE_URL}icons/star-egg.svg`
    : assetUrl(file === "player" ? "assets/abraxas/sprites/player.webp" : `assets/abraxas/portraits/${file}.webp`);
  frame.append(img);
  return frame;
}

/** Hides the portrait when the screen leaves no room beside the dialogue; the lines never give up width for it. */
export function fitPortrait(frame: HTMLElement | null, overlay: HTMLElement): void {
  if (!frame?.isConnected) return;
  // The overlay's left padding is 12px plus the safe area (a phone's notch); the portrait may use the 12px, not the notch.
  const safeLeft = Math.max(0, (parseFloat(getComputedStyle(overlay).paddingLeft) || 12) - 12);
  frame.classList.toggle("is-cramped", frame.offsetLeft < safeLeft);
}

let preloaded = false;
/** Fetches every portrait once so a new speaker's face is there on the first line. */
export function preloadPortraits(): void {
  if (preloaded || typeof Image === "undefined") return;
  preloaded = true;
  for (const file of PORTRAIT_FILES) { const img = new Image(); img.decoding = "async"; img.src = assetUrl(`assets/abraxas/portraits/${file}.webp`); }
}
