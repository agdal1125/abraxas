import { preferredLanguage, rememberLanguage, type Language as Lang } from "../language";
import { loadingMessage, moveHintKey, showIntent, showMoveHint } from "./intro-hints";
import { mapLegend, renderVillageMap } from "./village-map";
import { currentDisplayEnv, installGuideFor, openInstallGuide } from "./install-guide";
import { fullscreenSupported, isFullscreen, setFullscreen } from "../fullscreen";
import type { Story } from "inkjs";
import { compareUniverses, comparisonLink, visitor } from "./friend-link";
import { memoryBook, presentMemory } from "./memory-sky";
import { constellation } from "../core/constellation";
import { data, translations } from "../content";
import { episodeStage, nextSegment } from "../core/flow";
import { fragmentCount, MAX_FRAGMENTS, type FragmentGroups } from "../core/fragments";
import { npcMatches, score, type Input } from "../core/scoring";
import { npcChanges, reflection, resonantPartner, walkKnot, type Moment } from "../core/reflection";
import type { Village } from "../scenes/village";
import { Controls } from "../input/controls";
import type { VillageInput } from "../input/movement";
import { destinations } from "../core/world/nearby";
import { directionPoint, discoveryButton, objectiveKey, showDiscovery } from "./hud";
import { Discoveries } from "../core/discoveries";
import { mokaView, type BreadId, type SlotId } from "../core/moka-errand";
import { residentView, type ResidentView } from "../core/residents";
import { residentBoard, residentCommand, type Resident } from "./residents-errands";
import { MINIGAME_ROUNDS, focusMinigame, minigameBoard } from "./minigames";
import { setSound, sfx, soundOn } from "./sfx";
import { playFirstBell, playMotif } from "./motifs";
import { copyGameLink, saveResultCard, shareResultCard } from "./share-card";
import { archetypeEmblem } from "./emblems";
import { mirrorLines, renderMirror, type MirrorView } from "./result-card";
import { fitPortrait, measuredPortrait, portraitElement, portraitFor, preloadPortraits, type PortraitFile } from "./speaker-portrait";
import { nextPlacements, roundPlan } from "../core/minigames";
import { contentVersionMatches, type Command, type PlaySnapshot, type EndingNPC, type ConfessionReason } from "../core/play";
import { createPlay, loadCurrentPlay, loadPlay, recoverPending, sendCommand, PlayApiError, ResponseValidationError, type CommandResult } from "../net/plays";
import { clearPending, loadPending } from "../net/pending";
import { confirmedCommand } from "./moka-errand";
import quest from "../../../content/quests/moka-errand.json";
import "./moka-errand.css";
import { openingSequence, validName } from "./opening";
import { trackSegment } from "../net/events";

declare const __CONTENT_VERSION__: string;

type Save = { lang: Lang; playId: string; log: Input["log"]; completed: string[]; segment: string; festivalCompanion?: EndingNPC; confession?: PlaySnapshot["confession"] };
type Item = typeof data.items[number] | typeof data.tiebreakers[number];
const ids = ["lumi", "moka", "echo", "or"];
const guestId = { lumi: "A", moka: "B", echo: "C", or: "D" } as const;
const quests = ["s1j2", "v1j2", "t1p2", "s2j2"];
const storageKey = "abraxas-prototype";

async function loadDialogueFonts(content: string): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      document.fonts.load("400 17px 'Pretendard Variable'", content),
      new Promise<void>(resolve => { timer = setTimeout(resolve, 400); }),
    ]);
  } catch { /* Dialogue remains available if fonts cannot load. */ }
  finally { clearTimeout(timer); }
}

export class Game {
  private state: Save;
  private snapshot: PlaySnapshot | null = null;
  private local = false;
  private localSave: Save | null = null;
  private overlay = document.createElement("div");
  private token = 0;
  private story: Story | null = null;
  private lastLine = "";
  private resumed = false;
  private openingActive = false;
  private preparing?: Promise<boolean>;
  private openingDone: (() => void) | null = null;
  private hubActive = false;
  private lastWorldSegment = "";
  private playerName = "";
  private demiRevealed = false;
  private reloadDialogue: (() => void) | null = null;
  private episodeLimit = 6;
  private largeText = false;
  private autoAdvance = false;
  private autoTimer = 0;
  private autoPending: { token: number; fire: () => void; ms: number; timed?: boolean } | null = null;
  private readingPaused = false;
  private controls: Controls;
  private notice = document.createElement("div");
  private noticeTimer = 0;
  private noticeText?: () => string;
  private goal = document.createElement("div");
  private hudTop = document.createElement("div");
  private fragmentChip = document.createElement("div");
  private fragmentSeen: { playId: string; count: number } | null = null;
  private direction = document.createElement("div");
  private bearing = 0;
  private bearingTime = 0;
  private readonly reduceMotion = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)");
  private mapButton = document.createElement("button");
  private settingsButton = document.createElement("button");
  private settingsMenu = document.createElement("div");
  private exploring = false;
  private targets: string[] = [];
  private visiting = visitor(window);
  private get worldApi() { return this.village as Village & { focusSpeaker?: (id: string | null) => void; setChoicesTop?: (top: number | null) => void; targetScreenPos?: (id: string) => { x: number; y: number; onScreen: boolean } | null; setLumiView: (view: ResidentView<"lumi"> | null) => void; setEchoView: (view: ResidentView<"echo"> | null) => void; setOrView: (view: ResidentView<"or"> | null) => void; resumeLumi: () => Promise<void>; resumeEcho: () => Promise<void>; resumeOr: () => Promise<void> }; }
  constructor(app: HTMLElement, private village: Village, private onLanguage?: (language: Lang) => void) {
    this.preparing = village.whenReady.then(() => {
      this.preparing = undefined;
      requestAnimationFrame(this.updateDirection);
      return true;
    }, () => false);
    // Refit the cast above a translated question or workbench after the viewport settles.
    window.addEventListener("abraxas:viewport", () => requestAnimationFrame(() => { this.syncPanelFocus(this.overlay.querySelector(".minigame")); fitPortrait(this.portraitFrame, this.overlay); }));
    const syncReading = () => {
      const paused = document.hidden || app.inert;
      if (paused === this.readingPaused) return;
      this.readingPaused = paused;
      this.resumeAuto();
    };
    document.addEventListener("visibilitychange", syncReading);
    window.addEventListener("abraxas:viewport", syncReading);
    syncReading();
    this.controls = new Controls(app, village as Village & VillageInput);
    try { this.largeText = localStorage.getItem("abraxas-large-text") === "true"; } catch { /* Continue in memory if storage is unavailable. */ }
    try { this.autoAdvance = localStorage.getItem("abraxas-auto-advance") === "true"; } catch { /* Continue in memory if storage is unavailable. */ }
    document.documentElement.style.setProperty("--body-size", this.largeText ? "20px" : "17px");
    this.overlay.className = "overlay"; app.append(this.overlay);
    this.notice.className = "world-notice"; this.notice.setAttribute("role", "status"); app.append(this.notice);
    this.goal.className = "hud-goal"; this.goal.hidden = true; this.direction.className = "hud-direction"; this.direction.hidden = true; this.direction.setAttribute("aria-hidden", "true");
    this.settingsButton.className = "hud-settings-button"; this.settingsButton.textContent = "⚙︎"; this.settingsButton.addEventListener("click", () => this.settings());
    this.mapButton.className = "hud-map-button"; this.mapButton.hidden = true; this.mapButton.addEventListener("click", () => this.openMap());
    this.settingsMenu.className = "hud-menu"; this.settingsMenu.hidden = true; this.hudTop.className = "hud-top"; this.fragmentChip.className = "hud-fragments"; this.fragmentChip.hidden = true; this.hudTop.append(this.goal, this.fragmentChip); app.append(this.hudTop, this.direction, this.mapButton, this.settingsButton, this.settingsMenu);
    let saved: Save | null = null; try { saved = JSON.parse(localStorage.getItem(storageKey) || "null") as Save | null; } catch { /* Storage may be unavailable. */ }
    this.localSave = saved?.playId && Array.isArray(saved.log) && Array.isArray(saved.completed) ? saved : null;
    this.state = { lang: preferredLanguage(), playId: this.newId(), log: [], completed: [], segment: "title" };
    village.onInteract = id => this.interact(id);
    village.onPathBlocked = () => this.flashNotice(() => this.ui.pathBlocked, 2400);
    this.title();
  }
  private newId(): string { return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`; }
  private save(): void { if (this.local) try { localStorage.setItem(storageKey, JSON.stringify(this.state)); this.localSave = this.state; } catch { /* Continue in memory if storage is unavailable. */ } }
  private get ui() { return translations(this.state.lang).ui; }
  private setTextSize(value: boolean): void { this.largeText = value; document.documentElement.style.setProperty("--body-size", value ? "20px" : "17px"); try { localStorage.setItem("abraxas-large-text", String(value)); } catch { /* Continue in memory if storage is unavailable. */ } }
  private setAutoAdvance(value: boolean): void { this.autoAdvance = value; try { localStorage.setItem("abraxas-auto-advance", String(value)); } catch { /* Continue in memory if storage is unavailable. */ } }
  private autoDelay(text: string): number { return Math.min(5000, Math.max(1200, Math.round(text.length / 6 * 1000))); }
  private clearAuto(): void { clearTimeout(this.autoTimer); this.autoTimer = 0; this.autoPending = null; }
  // Counts from zero each time it runs, so closing the settings menu restarts the wait.
  private resumeAuto(): void {
    clearTimeout(this.autoTimer); this.autoTimer = 0; const pending = this.autoPending;
    if (!pending) return;
    const ready = () => (this.autoAdvance || pending.timed) && !this.readingPaused && this.settingsMenu.hidden;
    if (!ready()) return;
    this.autoTimer = window.setTimeout(() => {
      this.autoTimer = 0;
      if (pending.token !== this.token || this.autoPending !== pending || !ready()) return;
      this.autoPending = null;
      pending.fire();
    }, pending.ms);
  }
  private clearViews(bellAtPlaza = false): void {
    this.village.setMokaView(null);
    this.worldApi.setLumiView(null);
    this.worldApi.setEchoView(null);
    this.village.setOrView(null, bellAtPlaza);
  }
  private restart(): void {
    if (this.visiting) this.visiting = visitor(window, true);
    this.village.showSky?.(null); this.village.revealDemi?.(false);
    this.village.cancelStory?.();
    this.story = null; this.openingDone = null; this.lastWorldSegment = "";
    this.reloadDialogue = null; this.openingActive = false; this.hubActive = false;
    this.local = false; this.snapshot = null; this.clearViews(); this.state = { lang: this.state.lang, playId: this.newId(), log: [], completed: [], segment: "title" }; this.title(); }
  private settings(page: "settings" | "confirm" | "credits" | "howTo" = "settings"): void {
    this.village.pauseStory?.(true);
    this.controls.setActive(false, this.state.lang); this.village.setEnabled(false); this.overlay.inert = true; this.settingsMenu.hidden = false; clearTimeout(this.autoTimer); this.autoTimer = 0;
    const card = document.createElement("div"); card.className = "hud-menu-card"; card.setAttribute("role", "dialog"); card.setAttribute("aria-modal", "true"); card.setAttribute("aria-label", page === "credits" ? this.ui.hud.credits : page === "howTo" ? this.ui.hud.howTo : this.ui.hud.settings);
    const heading = document.createElement("h2"); heading.textContent = page === "confirm" ? this.ui.hud.confirm : page === "credits" ? this.ui.hud.credits : page === "howTo" ? this.ui.hud.howTo : this.ui.hud.settings; card.append(heading);
    const add = (label: string, action: () => void) => { const button = document.createElement("button"); button.textContent = label; button.addEventListener("click", action); card.append(button); };
    const close = () => this.closeMenu(this.settingsButton);
    if (page === "confirm") { add(this.ui.hud.restart, () => { close(); this.restart(); }); add(this.ui.hud.cancel, () => this.settings()); }
    else if (page === "howTo") {
      const steps = document.createElement("ol"), copy = this.ui.howTo;
      for (const text of [copy[moveHintKey()], copy.examine, copy.dog, this.ui.intent.prompt, copy.visit, ...copy.choose.split("\n")]) { const step = document.createElement("li"); step.textContent = text; steps.append(step); }
      card.append(steps); add(this.ui.hud.back, () => this.settings());
    }
    else if (page === "credits") {
      const music = document.createElement("p"); music.textContent = this.ui.hud.creditsMusic; card.append(music);
      const license = document.createElement("a"); license.href = "http://creativecommons.org/licenses/by/3.0/"; license.target = "_blank"; license.rel = "noopener noreferrer"; license.textContent = "CC BY 3.0"; card.append(license);
      const sounds = document.createElement("p"); sounds.textContent = this.ui.hud.creditsSounds; card.append(sounds);
      const list = document.createElement("a"); list.href = "cinematics/prelude-v6-credits.txt"; list.target = "_blank"; list.rel = "noopener noreferrer"; list.textContent = this.ui.hud.creditsList; card.append(list);
      add(this.ui.hud.back, () => this.settings());
    }
    else {
      add(`${this.ui.hud.language}: ${this.state.lang === "ko" ? "한국어" : "English"}`, () => { this.toggleLanguage(); this.save(); this.updateHud(); this.reloadDialogue?.(); this.settings(); });
      add(`${this.ui.hud.largeText}: ${this.largeText ? this.ui.hud.on : this.ui.hud.off}`, () => { this.setTextSize(!this.largeText); this.settings(); });
      add(`${this.ui.hud.autoAdvance}: ${this.autoAdvance ? this.ui.hud.on : this.ui.hud.off}`, () => { this.setAutoAdvance(!this.autoAdvance); this.settings(); });
      add(`${this.ui.hud.sound}: ${soundOn() ? this.ui.hud.on : this.ui.hud.off}`, () => { setSound(!soundOn()); this.settings(); });
      if (fullscreenSupported()) add(`${this.ui.hud.fullscreen}: ${isFullscreen() ? this.ui.hud.on : this.ui.hud.off}`, () => { void setFullscreen(!isFullscreen()).then(() => { if (!this.settingsMenu.hidden) this.settings(); }); });
      add(this.ui.hud.howTo, () => this.settings("howTo")); add(this.ui.hud.credits, () => this.settings("credits")); add(this.ui.hud.restart, () => this.settings("confirm")); add(this.ui.hud.close, close);
    }
    this.settingsMenu.replaceChildren(card); card.querySelector("button")?.focus();
  }
  private closeMenu(focus: HTMLElement): void {
    this.village.pauseStory?.(false);
    this.settingsMenu.hidden = true; this.settingsMenu.onclick = null; this.overlay.inert = false; this.resumeAuto();
    if (this.exploring) { this.controls.setActive(true, this.state.lang); this.village.setEnabled(true); }
    else if (this.village.takingFirstSteps) this.controls.setActive(true, this.state.lang);
    const board = this.overlay.querySelector<HTMLElement>(".minigame:not(.is-cleared)");
    if (board) { this.syncPanelFocus(board); focusMinigame(board); }
    else (this.overlay.querySelector<HTMLElement>(".name-entry input, .fragment-reveal .continue") ?? focus).focus({ preventScroll: true });
  }
  private openMap(): void {
    this.village.pauseStory?.(true);
    this.controls.setActive(false, this.state.lang); this.village.setEnabled(false); this.overlay.inert = true; this.settingsMenu.hidden = false;
    const copy = this.ui.map, close = () => this.closeMenu(this.mapButton);
    const card = document.createElement("div"); card.className = "hud-menu-card map-card"; card.setAttribute("role", "dialog"); card.setAttribute("aria-modal", "true"); card.setAttribute("aria-label", copy.title);
    const side = document.createElement("div"); side.className = "map-side";
    const heading = document.createElement("h2"); heading.textContent = copy.title;
    const goal = document.createElement("p"); goal.textContent = this.goal.firstChild?.textContent ?? "";
    const done = document.createElement("button"); done.textContent = this.ui.hud.close; done.addEventListener("click", close);
    side.append(heading, goal, mapLegend(copy.here, copy.target), done);
    card.append(renderVillageMap(this.village.mapMarkers(this.targets), copy.title, copy.zones), side);
    this.settingsMenu.replaceChildren(card);
    // The map has one action. Keep keyboard focus on it while the panel is
    // open, even after the player taps a landmark to inspect it.
    done.addEventListener("keydown", event => {
      if (event.key === "Tab") event.preventDefault();
      if (event.key === "Escape") { event.preventDefault(); close(); }
    });
    this.settingsMenu.onclick = event => {
      if (event.target === this.settingsMenu) close();
      else if (!this.settingsMenu.hidden) done.focus({ preventScroll: true });
    };
    done.focus();
  }
  private updateHud(): void {
    this.settingsButton.hidden = this.state.segment === "title" || this.state.segment === "result";
    this.settingsButton.setAttribute("aria-label", this.ui.hud.settings);
    this.mapButton.hidden = !this.exploring; this.mapButton.textContent = this.ui.map.open;
    this.goal.hidden = !this.exploring;
    this.syncFragments(false);
    this.fragmentChip.hidden = !this.exploring;
    this.fragmentChip.textContent = this.fragmentText("fragments", this.fragmentTotal());
    if (this.exploring && this.snapshot?.segment === "ep_moka") {
      const view = mokaView(this.snapshot), copy = translations(this.state.lang).moka;
      const key = view.objectiveKey.split(".").at(-1) as keyof typeof copy.objective;
      this.goal.textContent = copy.objective[key];
      const carrying = document.createElement("span"); carrying.className = "moka-carry"; carrying.textContent = `${this.ui.carrying}: ${copy.items[view.basket === "player" ? "basket" : "empty"]}`; this.goal.append(carrying);
    } else if (this.exploring && this.snapshot && this.resident()) {
      const npc = this.resident()!, view = this.residentView(npc), copy = translations(this.state.lang).residents[npc];
      this.goal.textContent = copy.objective[view.objectiveKey.split(".").at(-1)!] ?? "";
      const carrying = document.createElement("span"); carrying.className = "moka-carry"; carrying.textContent = `${this.ui.carrying}: ${copy.items[view.carriedObjectId ?? "empty"] ?? ""}`; this.goal.append(carrying);
    } else if (this.exploring) this.goal.textContent = this.ui.hud.goal[objectiveKey(this.state.segment, episodeStage(this.answered(this.state.segment)))];
  }
  private fragmentGroups(): FragmentGroups { return { prologue: data.items.filter(item => item.segment === "prologue").map(item => item.id), festival: data.items.filter(item => item.segment === "festival").map(item => item.id), tiebreakers: data.tiebreakers.map(item => item.id) }; }
  private fragmentTotal(): number { return fragmentCount(this.state.log.map(entry => entry.id), this.state.completed, this.fragmentGroups()); }
  private fragmentText(key: "fragments" | "fragmentFound", n: number): string { return this.ui.hud[key].replace("{n}", String(n)).replace("{max}", String(MAX_FRAGMENTS)); }
  // The first sync for a play only records a baseline, so resuming never announces old fragments.
  private syncFragments(announce: boolean): void {
    const count = this.fragmentTotal(), seen = this.fragmentSeen;
    this.village.setFragments?.(count);
    if (!announce && seen?.playId === this.state.playId) return;
    this.fragmentSeen = { playId: this.state.playId, count };
    // The chime is the same for every fragment, whichever answers earned it.
    if (announce && seen?.playId === this.state.playId && count > seen.count) { this.flashNotice(() => this.fragmentText("fragmentFound", count), 2000); sfx.fragment(); }
  }
  private flashNotice(text: () => string, ms: number): void {
    this.noticeText = text;
    this.notice.textContent = text();
    window.clearTimeout(this.noticeTimer);
    this.noticeTimer = window.setTimeout(() => {
      this.noticeText = undefined;
      this.notice.textContent = "";
    }, ms);
  }
  private fragmentCaption(line: string, total: number): HTMLElement {
    const card = this.overlay.querySelector<HTMLElement>(".panel")!;
    const count = this.fragmentText("fragments", total);
    const title = document.createElement("strong");
    title.textContent = count;
    card.prepend(title);
    card.classList.add("fragment-caption");
    card.setAttribute("aria-label", [count, line, this.ui.next].join(" · "));
    return card;
  }
  private fragmentsReveal(): Promise<void> {
    return new Promise(resolve => {
      const show = () => {
        const total = this.fragmentTotal();
        const line = total === MAX_FRAGMENTS - 1
          ? this.state.lang === "ko" ? "마지막 조각은 문 안에서 깨어난다." : "The last fragment awakens inside the gate."
          : this.ui.hud.fragmentsGate;
        const veil = document.createElement("div");
        veil.className = "fragment-reveal";
        this.panel(line, [[this.ui.next, () => {
          this.reloadDialogue = null; this.clearAuto(); veil.remove(); resolve();
        }]]);
        const card = this.fragmentCaption(line, total);
        veil.append(card); this.overlay.append(veil);
        veil.addEventListener("click", event => { if (event.target === veil) card.click(); });
        if (this.settingsMenu.hidden) card.focus({ preventScroll: true });
        // A brief location caption. Reuse the dialogue timer so a restart,
        // a menu, or rotating the phone can't advance an abandoned scene.
        if (this.autoPending) {
          this.autoPending.timed = true;
          this.autoPending.ms = 3200;
          this.resumeAuto();
        }
      };
      this.reloadDialogue = show;
      show();
    });
  }
  private nameLight?: HTMLElement;
  private greeting?: HTMLButtonElement;
  private firstStepHint?: HTMLElement;

  // On shore the same gesture closes the walk without choosing an ending action.
  private offerGreeting(shore = false): void {
    if (!shore && !this.village.demiPoint?.()) return;
    const panel = this.overlay.querySelector<HTMLElement>(shore ? ".panel" : ".panel.continue");
    if (!panel) return;
    const touch = this.greeting = document.createElement("button");
    touch.type = "button"; touch.className = "greet-puppy"; touch.hidden = true;
    touch.setAttribute("aria-label", this.ui.howTo.pet);
    touch.addEventListener("click", () => {
      if (!panel.isConnected || !this.settingsMenu.hidden) return;
      if (touch.hidden || !touch.isConnected) return;
      this.village.greetDemi();
      if (shore) { touch.remove(); this.greeting = undefined; }
      else panel.click();
    });
    if (shore) this.overlay.append(touch); else this.overlay.prepend(touch);
    // The child can try the actual controls as soon as they stand. Reading
    // on, or touching the puppy, still begins the walk without a detour.
    if (!shore && this.village.takingFirstSteps) {
      if (this.settingsMenu.hidden) this.controls.setActive(true, this.state.lang);
      if (this.village.triedWalking) return;
      const hint = this.firstStepHint = document.createElement("span");
      hint.className = "first-step-hint";
      hint.textContent = this.ui.howTo[moveHintKey()];
      this.overlay.append(hint);
    }
  }
  private updateDirection = (now: number): void => {
    requestAnimationFrame(this.updateDirection);
    if (this.firstStepHint && (this.village.triedWalking || !this.firstStepHint.isConnected)) {
      this.firstStepHint.remove(); this.firstStepHint = undefined;
    }
    if (this.greeting?.isConnected) {
      const at = this.village.demiPoint();
      this.greeting.hidden = !at || !this.settingsMenu.hidden;
      if (at) { this.greeting.style.left = at.x + "%"; this.greeting.style.top = at.y + "%"; }
    }
    if (this.nameLight?.isConnected) {
      const at = this.village.demiNamePoint();
      this.nameLight.hidden = !at;
      if (at) { this.nameLight.style.left = at.x + "%"; this.nameLight.style.top = at.y + "%"; }
    }
    const positions = this.exploring && this.settingsMenu.hidden
      ? this.targets.map(id => ({ id, pos: this.worldApi.targetScreenPos?.(id) })) : [];
    if (!positions.length) { this.direction.hidden = true; return; }
    const rect = this.direction.parentElement!.getBoundingClientRect();
    const bottom = Math.max(this.hudTop.getBoundingClientRect().bottom, this.notice.getBoundingClientRect().bottom, this.settingsButton.getBoundingClientRect().bottom);
    // A pair of feet peeking out below the toast is not yet a readable destination.
    const target = positions.some(t => t.pos?.onScreen && t.pos.y > bottom + 36) ? null : positions.find(t => t.pos);
    if (!target?.pos) { this.direction.hidden = true; return; }
    const { id, pos } = target;
    const hint = this.overlay.querySelector(".move-hint");
    const hintTop = hint ? hint.getBoundingClientRect().top - rect.top : rect.height;
    const previous = this.direction.hidden || this.reduceMotion?.matches ? undefined : { angle: this.bearing, elapsed: now - this.bearingTime };
    const point = directionPoint(pos.x - rect.left - rect.width / 2, pos.y - rect.top - rect.height / 2,
      rect.width, rect.height, bottom - rect.top, hintTop, previous);
    if (!point) { this.direction.hidden = true; return; }
    this.bearing = point.angle; this.bearingTime = now;
    if (this.direction.hidden || this.direction.dataset.target !== id || this.direction.lang !== this.state.lang) {
      const ui = this.ui;
      this.direction.lang = this.state.lang;
      this.direction.dataset.target = id;
      const guardian = ids[["A", "B", "C", "D"].indexOf(id)] as keyof typeof ui.npc | undefined;
      this.direction.textContent = (guardian && ui.npc[guardian]) ?? (quests.includes(id) ? ui.questNpc[id as keyof typeof ui.questNpc] : undefined)
        ?? (id === "plaza" || id === "lake" || id === "gate" ? ui.map.zones[id] : ui.map.target);
    }
    this.direction.style.left = `${point.left}px`;
    this.direction.style.top = `${point.top}px`;
    this.direction.style.setProperty("--bearing", `${point.angle}rad`);
    if (this.direction.hidden) this.direction.hidden = false;
  };
  private panel(text: string, buttons: [string, () => void, string?][], kind: "dialogue" | "title" | "result" = "dialogue", speaker?: string, view?: MirrorView, portraitVariant?: string): void {
    this.exploring = false; this.updateHud(); this.token++; const token = this.token; this.clearAuto(); this.controls.setActive(false, this.state.lang); this.village.setEnabled(false); this.choicesBox = null; this.worldApi.setChoicesTop?.(null); this.overlay.replaceChildren(); if (this.overlay.dataset) delete this.overlay.dataset.scene; this.overlay.className = `overlay ${kind}`;
    const panel = document.createElement("div"); panel.className = "panel";
    const run = (action: () => void) => { if (token === this.token) { this.token++; action(); } };
    const button = (label: string, action: () => void, itemId?: string) => { const element = document.createElement("button"); element.textContent = label; if (itemId) element.dataset.itemId = itemId; else element.dataset.action = label === this.ui.next ? "next" : "select"; element.addEventListener("click", () => run(action)); return element; };
    if (kind === "title") {
      const [name, subtitle] = text.split("\n\n"); const heading = document.createElement("h1"); heading.textContent = name ?? ""; const p = document.createElement("p"); p.textContent = subtitle ?? ""; panel.append(heading, p);
      const controls = document.createElement("div"); controls.className = "title-controls";
      const options = document.createElement("div"); options.className = "title-options";
      for (const [label, action] of buttons) {
        const locale = label === this.ui.title.language, local = label === this.ui.localExperience;
        const element = button(local ? this.ui.title.local : label, action);
        if (label === this.ui.title.start) element.classList.add("is-primary");
        if (local) element.title = label;
        if (locale) options.append(element); else controls.append(element);
      }
      const size = document.createElement("button"), ko = this.state.lang === "ko";
      const labelSize = () => {
        size.textContent = (ko ? "가" : "A") + (this.largeText ? "+" : "");
        size.setAttribute("aria-pressed", String(this.largeText));
      };
      size.setAttribute("aria-label", ko ? "글자 크기 변경" : "Change text size");
      size.addEventListener("click", () => {
        this.largeText = !this.largeText;
        document.documentElement.style.setProperty("--body-size", this.largeText ? "20px" : "17px");
        try { localStorage.setItem("abraxas-large-text", String(this.largeText)); } catch { /* The setting lasts for the session. */ }
        labelSize();
      });
      labelSize(); options.append(size);
      const guide = installGuideFor(currentDisplayEnv());
      if (guide) {
        const copy = this.ui.installGuide, open = document.createElement("button");
        open.textContent = copy.button;
        open.addEventListener("click", () => openInstallGuide(this.overlay, { title: copy.button, steps: copy[guide], close: copy.close }));
        options.append(open);
      }
      this.overlay.append(panel, controls, options); return;
    }
    if (kind === "result" && view) { this.overlay.append(...renderMirror(view, buttons.map(([label, action, itemId]) => button(label, action, itemId)))); return; }
    const match = text.match(/^([^:\n]+):\s*([\s\S]*)$/); const p = document.createElement("p"); p.textContent = match ? match[2]! : text;
    const rawSpeaker = match?.[1]?.trim() ?? speaker;
    const isPlayer = rawSpeaker === "주인공" || rawSpeaker === "You";
    const speakerName = isPlayer ? this.playerName || this.ui.names.player : rawSpeaker === "데미" || rawSpeaker === "Demi" ? this.demiRevealed ? this.ui.names.demi : this.ui.names.dogUnknown : rawSpeaker;
    const residentNames = Object.values(this.ui.npc), questNames = Object.values(this.ui.questNpc);
    const residentIndex = !isPlayer && speakerName ? Math.max(residentNames.indexOf(speakerName), "ABCD".split("").indexOf(speakerName)) : -1;
    const questIndex = !isPlayer && speakerName ? Math.max(questNames.indexOf(speakerName), quests.indexOf(speakerName)) : -1;
    // Resolve the two speakers sharing the Little Sprite tag from the same Ink variant as the portrait.
    // Match the raw tag, so naming the player after a resident never hands the resident a line.
    const partner = residentIndex >= 0 ? "ABCD"[residentIndex]! : questIndex >= 0 ? quests[questIndex]!
      : rawSpeaker === this.ui.names.shoreSprite ? "or-fisher"
      : rawSpeaker === this.ui.names.littleSprite ? (portraitVariant === "little-b" ? "lumi-neighbor-2" : "lumi-neighbor-1") : null;
    const voice = isPlayer ? "player" : rawSpeaker === "데미" || rawSpeaker === "Demi" ? "demi"
      : rawSpeaker === this.ui.names.postman ? "wisp" : partner;
    this.village.setVoice?.(voice);
    if (this.hubActive) this.village.focusSpeaker(residentIndex >= 0 ? partner : null, true);
    else if (partner) this.worldApi.focusSpeaker?.(partner);
    let portrait: PortraitFile | null = null;
    if (speakerName && (match || residentIndex >= 0 || questIndex >= 0)) { const name = document.createElement("span"); name.className = "speaker"; name.textContent = residentNames[residentIndex] ?? questNames[questIndex] ?? speakerName; portrait = portraitFor(isPlayer ? this.ui.names.player : name.textContent, this.ui, portraitVariant); name.style.backgroundColor = ["var(--char-a)", "var(--char-b)", "var(--char-c)", "var(--char-d)"][residentIndex] ?? "var(--char-npc)"; if (residentIndex < 0) name.style.color = "var(--paper)"; panel.append(name); }
    else panel.classList.add("narration");
    panel.append(p);
    if (buttons.length === 1 && buttons[0]![0] === this.ui.next) { panel.classList.add("continue"); panel.dataset.action = "next"; panel.tabIndex = 0; panel.setAttribute("role", "button"); panel.setAttribute("aria-label", this.ui.next); panel.addEventListener("click", () => run(buttons[0]![1])); panel.addEventListener("keydown", event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); if (!event.repeat) run(buttons[0]![1]); } }); const indicator = document.createElement("span"); indicator.className = "indicator"; indicator.textContent = "▼"; indicator.setAttribute("aria-hidden", "true"); panel.append(indicator); const advance = buttons[0]![1]; this.autoPending = { token, fire: () => run(advance), ms: this.autoDelay(p.textContent ?? text) }; }
    this.overlay.append(panel); this.resumeAuto();
    const hasChoices = buttons.length > 0 && !(buttons.length === 1 && buttons[0]![0] === this.ui.next);
    if (hasChoices && this.state.segment === "title") this.overlay.classList.add("journey-retry");
    // Over a measured choice the face stays only in its own episode; elsewhere it could hint at an expected answer.
    const measuredId = hasChoices ? buttons.find(entry => entry[2])?.[2] : undefined;
    // The last errand action belongs to the line below it. Keep every
    // measured question on the original centred grid, in either language.
    if (hasChoices && buttons.length === 1 && !measuredId && buttons[0]![0] === this.ui.finishErrand) {
      this.overlay.dataset.scene = "errand-finish";
    }
    if (measuredId) { const measured = [...data.items, ...data.tiebreakers].find(candidate => candidate.id === measuredId); if (measured) portrait = measuredPortrait(portrait, "npc" in measured ? measured.npc : null); }
    // The speaker's face sits beside the dialogue. It pops in only when the speaker changes and stays still over choices.
    // A private thought gets the same still, faceless shell for either answer.
    this.portraitFrame = portrait ? portraitElement(portrait, portrait !== this.lastPortrait && !hasChoices)
      : isPlayer && measuredId ? portraitElement("star-egg", false) : null;
    if (this.portraitFrame) { preloadPortraits(); this.overlay.append(this.portraitFrame); }
    this.lastPortrait = portrait;
    if (hasChoices) { this.overlay.classList.add("has-choices"); const choices = document.createElement("div"); choices.className = "choices"; for (const [label, action, itemId] of buttons) choices.append(button(label, action, itemId)); this.overlay.append(choices); this.choicesBox = choices; this.syncPanelFocus(); }
    fitPortrait(this.portraitFrame, this.overlay);
  }
  private lastPortrait: PortraitFile | null = null;
  private portraitFrame: HTMLElement | null = null;
  private choicesBox: HTMLElement | null = null;
  private syncPanelFocus(board?: HTMLElement | null): void {
    if (board) {
      // Use the layout edge while the board scales in around its centre.
      this.village.setBoardTop(this.overlay.getBoundingClientRect().top + board.offsetTop);
      return;
    }
    const box = this.choicesBox;
    this.worldApi.setChoicesTop?.(box?.isConnected ? box.getBoundingClientRect().top : null);
  }
  private showBoard(board: HTMLElement): void {
    board.addEventListener("click", event => {
      const piece = event.target instanceof Element && event.target.closest(".minigame-stage button");
      if (!piece) return;
      const target = piece.getBoundingClientRect(), rect = board.getBoundingClientRect();
      if (!rect.width) return;
      const dx = target.left + target.width / 2 - (rect.left + rect.width / 2);
      this.village.watchPiece(dx / (rect.width * .2), board.classList.contains("is-cleared"));
    });
    this.overlay.append(board);
    this.syncPanelFocus(board);
    focusMinigame(board);
  }
  private versionNotice(unavailable: boolean): void {
    // Leave pending commands intact. A different content version cannot acknowledge a choice.
    this.reloadDialogue = () => this.versionNotice(unavailable);
    const { ui, moka } = translations(this.state.lang);
    this.panel(unavailable ? ui.hud.unavailableJourney : moka.status.version, [
      [ui.hud.reload, () => window.location.reload()],
      [ui.hud.restart, () => this.restart()],
    ]);
  }
  private applySnapshot(snapshot: PlaySnapshot): boolean {
    if (!contentVersionMatches(snapshot, __CONTENT_VERSION__)) { this.versionNotice(false); return false; }
    this.snapshot = snapshot;
    this.state = { ...this.state, playId: snapshot.playId, log: snapshot.answers, completed: snapshot.completedEpisodes, segment: snapshot.segment };
    trackSegment(snapshot.segment, this.state.lang);
    // At the festival the plaza is a stage. A completed errand is still in
    // the snapshot, but its temporary workbench must not stand in front of Tors.
    if (["festival", "gate", "confession", "result"].includes(snapshot.segment)) {
      // A fourth report can enter the festival before the closing lines.
      // Clear the bench, but keep Tors beside the bell he is speaking about.
      const delivered = snapshot.segment === "festival" && snapshot.completedEpisodes.at(-1) === "or"
        && snapshot.answers.some(item => item.id === "or_06" && item.pick === "b");
      this.clearViews(delivered);
      return true;
    }
    this.village.setMokaView(mokaView(snapshot));
    this.worldApi.setLumiView(residentView(snapshot, "lumi")); this.worldApi.setEchoView(residentView(snapshot, "echo")); this.worldApi.setOrView(residentView(snapshot, "or"));
    return true;
  }
  // Only a fresh journey can read ahead. Do not create a save, recover a
  // pending answer or enter a scene unless the village has finished loading.
  private async readOnShore(): Promise<void> {
    const panel = this.overlay.querySelector<HTMLElement>(".panel");
    if (panel) panel.inert = true;
    await showIntent(this.overlay, this.ui.intent);
  }

  private async startServer(key = crypto.randomUUID(), replayOf?: string, intentRead = false): Promise<void> {
    const status = translations(this.state.lang).moka.status;
    this.reloadDialogue = null;
    this.panel(loadingMessage(this.state.lang), []);
    this.overlay.dataset.scene = "entering";
    const token = this.token;
    try {
      let snapshot: PlaySnapshot;
      if (replayOf) {
        snapshot = await createPlay(key, replayOf);
      } else {
        try { snapshot = await loadCurrentPlay(); }
        catch (error) {
          if (!(error instanceof PlayApiError) || error.status !== 404) throw error;
          if (this.token !== token) return;
          if (this.preparing) {
            const ready = this.preparing;
            await this.readOnShore();
            if (!await ready || this.token !== token) return;
            intentRead = true;
          }
          snapshot = await createPlay(key);
        }
      }
      if (this.token !== token) return;
      if (!contentVersionMatches(snapshot, __CONTENT_VERSION__)) { this.versionNotice(false); return; }
      if (this.preparing && (!await this.preparing || this.token !== token)) return;
      const recovered = await recoverPending(snapshot.playId);
      if (this.token !== token) return;
      if (recovered) {
        if (!recovered.pendingCleared) throw new Error("pending_unavailable");
        snapshot = recovered.snapshot;
      }
      this.local = false;
      if (replayOf && this.visiting) this.visiting = visitor(window, true);
      this.village.showSky?.(null);
      this.village.revealDemi?.(false);
      this.story = null; this.openingDone = null;
      this.openingActive = false;
      this.hubActive = false;
      this.lastWorldSegment = "";
      this.state = { lang: this.state.lang, playId: snapshot.playId, log: [], completed: [], segment: "prologue" };
      if (!this.applySnapshot(snapshot)) return;
      this.loadDisplay();
      this.resumed = snapshot.revision > 0 || this.display().introSeen === true;
      if (snapshot.segment === "prologue") this.village.setStoryScene("entrance");
      if (snapshot.segment === "ep_moka") await this.village.resumeMoka();
      else if (snapshot.segment === "ep_lumi") await this.worldApi.resumeLumi();
      else if (snapshot.segment === "ep_echo") await this.worldApi.resumeEcho();
      else if (snapshot.segment === "ep_or") await this.worldApi.resumeOr();
      if (this.token === token) this.world(intentRead);
    } catch (error) {
      if (this.token !== token) return;
      if (error instanceof PlayApiError && error.versionUnavailable) { this.versionNotice(true); return; }
      if (error instanceof PlayApiError && error.status === 409 && error.snapshot) {
        this.panel(status.otherTab, [[this.ui.next, () => void this.startServer()]]);
        return;
      }
      const message = error instanceof ResponseValidationError ? status.invalidResponse : status.retry;
      this.panel(message, [[status.reconnect, () => void this.startServer(key, replayOf, intentRead)], [this.ui.hud.restart, () => this.restart()]]);
    }
  }
  private async command(command: Command, after: (result: CommandResult) => void, retryKey?: string): Promise<void> {
    const source = this.snapshot;
    if (!source) return;
    // The pending command belongs to this snapshot. Its receipt may arrive
    // after returning to the title or reopening the same play in a new view.
    const status = (key: "saving" | "retry" | "invalidResponse" | "otherTab", action?: () => void) => {
      const copy = translations(this.state.lang).moka.status;
      this.reloadDialogue = () => status(key, action);
      this.panel(copy[key], action ? [[key === "retry" ? copy.reconnect : this.ui.next, action]] : []);
    };
    const key = retryKey ?? crypto.randomUUID();
    const reconnect = () => status("retry", () => void this.command(command, after, key));
    status("saving");
    const apply = (result: CommandResult) => {
      if (source !== this.snapshot) return;
      if (!result.pendingCleared) { reconnect(); return; }
      this.reloadDialogue = null;
      if (this.applySnapshot(result.snapshot)) after(result);
    };
    try {
      const record = retryKey ? loadPending() : null;
      if (record && (record.playId !== source.playId || record.pending.key !== key)) {
        status("otherTab", () => void this.startServer());
        return;
      }
      await confirmedCommand(source, command, sendCommand, apply, key);
    } catch (error) {
      if (source !== this.snapshot) return;
      if (error instanceof ResponseValidationError) { status("invalidResponse"); return; }
      if (error instanceof PlayApiError && error.versionUnavailable) { this.versionNotice(true); return; }
      if (error instanceof PlayApiError && error.status === 409 && error.snapshot) {
        try {
          const record = loadPending();
          if (record?.playId === source.playId && record.pending.key === key) clearPending(record.playId, key);
        } catch { reconnect(); return; }
        this.reloadDialogue = null;
        // Rebuild the active scene from its saved phase. The old opening
        // promise may still be waiting for the choice that lost the race.
        if (this.applySnapshot(error.snapshot)) status("otherTab", () => void this.startServer());
        return;
      }
      reconnect();
    }
  }
  private toggleLanguage(): void {
    this.state.lang = this.state.lang === "ko" ? "en" : "ko";
    rememberLanguage(this.state.lang);
    if (this.noticeText) this.notice.textContent = this.noticeText();
    this.onLanguage?.(this.state.lang);
  }
  private startLocal(saved?: Save): void {
    this.panel(this.ui.localExperience, [[this.ui.next, async () => {
      const ready = this.preparing;
      const intentRead = !!ready && !saved;
      this.overlay.replaceChildren();
      if (intentRead) await this.readOnShore();
      if (ready && !await ready) return;
      this.local = true;
      this.snapshot = null;
      this.clearViews();
      this.resumed = !!saved;
      if (saved) {
        this.state = { ...structuredClone(saved), lang: this.state.lang };
        this.loadDisplay();
      } else {
        this.state = { lang: this.state.lang, playId: this.newId(), log: [], completed: [], segment: "prologue" };
        this.lastWorldSegment = "";
        this.playerName = "";
        this.demiRevealed = false;
        this.save();
      }
      this.world(intentRead);
    }]]);
  }

  private title(): void {
    this.worldApi.focusSpeaker?.(null); this.state.segment = "title";
    const buttons: [string, () => void][] = [[this.ui.title.language, () => { this.toggleLanguage(); this.title(); }], [this.ui.title.start, () => void this.startServer()]];
    buttons.push([this.ui.localExperience, () => this.startLocal()]);
    if (this.localSave && this.localSave.segment !== "title") buttons.push([this.ui.continueLocal, () => this.startLocal(this.localSave!)]);
    this.panel(`${this.ui.title.name}\n\n${this.ui.title.subtitle}`, buttons, "title");
  }
  private world(intentRead = false): void {
    const segment = this.state.segment;
    if (segment !== "hub") this.lastWorldSegment = segment;
    if (segment === "result" || segment === "confession") { void this.ending(); return; }
    if (segment === "prologue") { if (!this.openingActive) void this.opening(intentRead); return; }
    if (segment === "ep_moka" && this.snapshot) { this.village.setMokaView(mokaView(this.snapshot)); this.showWorld(mokaView(this.snapshot).activeTargetIds); return; }
    if (this.snapshot && this.resident()) { this.showWorld(this.residentView(this.resident()!).activeTargetIds); return; }
    if (segment.startsWith("ep_")) {
      const index = ids.indexOf(segment.slice(3)); const stage = episodeStage(this.answered(segment));
      if (stage === "done") { this.village.setDemiMode("follow"); this.finish(); return; }
      this.showWorld([stage === "quest" ? quests[index]! : "ABCD"[index]!]); return;
    }
    if (segment.startsWith("interlude_")) { this.showWorld(["lake"]); return; }
    if (segment === "festival") { this.showWorld(["plaza"]); return; }
    if (segment === "gate") { this.village.setStoryScene("gate"); this.showWorld(["gate"]); return; }
    this.state.segment = "hub"; this.save();
    if (this.lastWorldSegment !== "hub" && !this.hubActive) { this.lastWorldSegment = "hub"; this.hubActive = true; this.village.setStoryScene("hub"); void this.hub(); return; }
    this.showWorld(ids.flatMap((id, index) => this.state.completed.includes(id) ? [] : ["ABCD"[index]!]));
  }
  private displayKey(): string { return `abraxas-display-${this.state.playId}`; }
  private display(): { introSeen?: boolean; hubSeen?: boolean; name?: string; demiRevealed?: boolean } { try { return JSON.parse(localStorage.getItem(this.displayKey()) || "{}"); } catch { return {}; } }
  private saveDisplay(value: { introSeen?: boolean; hubSeen?: boolean; name?: string; demiRevealed?: boolean }): void { try { localStorage.setItem(this.displayKey(), JSON.stringify({ ...this.display(), ...value })); } catch { /* Display state can be replayed. */ } }
  private loadDisplay(): void { this.playerName = this.display().name ?? ""; this.demiRevealed = this.display().demiRevealed ?? false; }
  // Keep the active card and its completion callback across translations.
  // A superseded fetch can never finish the scene or advance a question.
  private loadKnot(file: string, knot: string, show: (story: Story, prompt: string) => void, missing?: () => void, npc?: Resident): Promise<void> {
    const load = async () => {
      const token = ++this.token;
      try {
        const response = await fetch(`./ink/${this.state.lang}/${file}.json`);
        if (!response.ok) throw new Error("ink_unavailable");
        const { Story } = await import("inkjs");
        const content = await response.text(); await loadDialogueFonts(content);
        if (token !== this.token) return;
        const story = new Story(content);
        if (missing && !story.KnotContainerWithName(knot)) { this.reloadDialogue = null; missing(); return; }
        // The first festival prompt is the last sentence of the intro.
        let prompt = "";
        if (knot === "festival_01") {
          story.ChoosePathString("festival_intro");
          while (story.canContinue) prompt = (story.Continue() ?? "").trim() || prompt;
        }
        story.ChoosePathString(knot);
        show(story, prompt);
      } catch {
        if (token !== this.token) return;
        const copy = translations(this.state.lang);
        const status = npc ? copy.residents[npc].status : copy.moka.status;
        this.panel(status.contentUnavailable, [[status.tryAgain, () => void load()]]);
      }
    };
    this.reloadDialogue = () => void load();
    return load();
  }
  private narrative(file: string, knot: string, choice = false, firstStep?: () => Promise<void>): Promise<void> {
    return new Promise(resolve => {
      const cursor = { seen: 0 };
      let cued = 0, arrival: Promise<void> | undefined;
      void this.loadKnot(file, knot, (story, prompt) => {
        if (choice) {
          this.story = story; this.lastLine = prompt;
          this.openingDone = () => { this.reloadDialogue = null; resolve(); };
          this.advance(cursor);
          return;
        }
        let beat = 0;
        const next = () => {
          while (story.canContinue) {
            let line = (story.Continue() ?? "").trim();
            if (!line) continue;
            if (knot === "festival_intro" && !story.canContinue) break;
            beat++;
            // Pair the same sentences before counting visible cards in either language.
            if (story.canContinue && (knot === "postman_name" || (beat === 2 && (knot === "postman_intro" || knot === "postman_named")))) {
              line += " " + (story.Continue() ?? "").trim().replace(/^[^:]+:\s*/, "");
            }
            if (beat <= cursor.seen) continue;
            const receiving = knot === "gate_outro" && beat === 1;
            if (beat > cued) {
              cued = beat;
              if (beat === 1 && firstStep) arrival = firstStep();
              if (knot === "ending_shell" || knot === "ending_cards" || knot === "ending_walk") this.village.skyBeat?.(beat + (knot === "ending_cards" ? 6 : 0));
              if (knot === "demi_follow" && beat <= 2) this.village.storyGesture?.(beat === 1 ? "sleep" : "rise");
              if (knot === "confession_send") this.village.storyGesture?.(beat === 1 ? "wish" : "offer");
              if (knot === "festival_outro" && beat === 3) this.village.lookToGate?.();
              if (receiving) {
                this.syncFragments(false);
                this.village.receiveShell?.();
              }
              if (knot === "gate_outro" && beat === 2) this.village.storyGesture?.(null);
              if (knot === "demi_follow" && beat === 3) arrival = this.village.walkOpening("wisp");
              if (knot === "postman_named" && beat === 2) arrival = this.village.walkOpening("fork");
              if (knot === "demi_reveal" && beat === 2) { this.demiRevealed = true; this.saveDisplay({ demiRevealed: true }); }
            }
            this.panel(line, [[this.ui.next, () => { cursor.seen = beat; next(); }]]);
            if (receiving) this.fragmentCaption(line, this.fragmentTotal());
            if ((knot === "demi_follow" && beat <= 2) || (knot === "demi_reveal" && beat === 1)) this.offerGreeting();
            if (knot === "demi_reveal" && beat >= 2 && this.village.demiNamePoint?.()) {
              const name = this.nameLight = document.createElement("span");
              name.className = "demi-name"; name.hidden = true; name.textContent = this.ui.names.demi;
              this.overlay.append(name);
            }
            return;
          }
          // If the reader finishes before the characters, let them watch
          // the rest of the walk without a spent "next" button.
          if (this.village.storyWalking) {
            this.clearAuto();
            this.overlay.replaceChildren();
            this.village.setVoice(null);
          }
          if (knot === "confession_send") this.village.storyGesture?.(null);
          this.reloadDialogue = null; resolve(arrival);
        };
        next();
      });
    });
  }
  private nameInput(): Promise<void> {
    this.panel(this.ui.nameInput.prompt, []);
    const token = this.token;
    const panel = this.overlay.querySelector(".panel")!, prompt = panel.querySelector("p")!;
    panel.classList.add("name-entry");
    const form = document.createElement("form"), label = document.createElement("label"), caption = document.createElement("span");
    const input = document.createElement("input"), error = document.createElement("p");
    const confirm = document.createElement("button"), skip = document.createElement("button");
    input.name = "name"; input.autocomplete = "off"; input.enterKeyHint = "done"; input.spellcheck = false;
    label.append(caption, input); error.setAttribute("role", "alert"); error.id = "name-error";
    input.setAttribute("aria-describedby", error.id);
    confirm.type = "submit"; confirm.dataset.action = "name-confirm";
    skip.type = "button"; skip.dataset.action = "name-skip";
    const relabel = () => {
      const copy = this.ui.nameInput;
      prompt.textContent = copy.prompt; caption.textContent = copy.label;
      form.setAttribute("aria-label", copy.prompt);
      confirm.textContent = copy.confirm; skip.textContent = copy.skip;
      if (input.hasAttribute("aria-invalid")) error.textContent = copy.error;
    };
    this.reloadDialogue = relabel;
    relabel(); form.append(label, error, confirm, skip); panel.append(form); input.focus({ preventScroll: true });
    return new Promise(resolve => {
      let composing = false, done = false;
      const finish = (value: string) => {
        if (done || token !== this.token) return;
        const name = validName(value);
        if (name === null) {
          input.setAttribute("aria-invalid", "true"); error.textContent = this.ui.nameInput.error;
          input.focus({ preventScroll: true }); return;
        }
        done = true; this.reloadDialogue = null;
        this.playerName = name; this.saveDisplay({ name }); resolve();
      };
      // A composition confirmation (e.g. Hangul) must not submit a partial name.
      input.addEventListener("compositionstart", () => { composing = true; });
      input.addEventListener("compositionend", () => { composing = false; });
      input.addEventListener("input", () => {
        if (input.hasAttribute("aria-invalid") && validName(input.value) !== null) {
          input.removeAttribute("aria-invalid"); error.textContent = "";
        }
      });
      form.addEventListener("submit", event => { event.preventDefault(); if (!composing) finish(input.value); });
      skip.addEventListener("click", () => finish(""));
    });
  }
  private async opening(intentRead = false): Promise<void> {
    this.openingActive = true; this.loadDisplay();
    if (this.resumed && this.display().name === undefined) await this.nameInput();
    let restore = this.resumed || this.state.log.length > 0;
    const ask = async (id: string) => {
      if (this.state.log.some(answer => answer.id === id)) return;
      if (this.resumed || id === "prologue_03") this.overlay.replaceChildren();
      const crossing = id === "prologue_03" && this.state.log.find(entry => entry.id === "prologue_02");
      const passage = crossing ? (crossing.pick === "a" ? "stones" : "wind") : undefined;
      await this.village.walkOpening(id === "prologue_01" ? "wisp" : id === "prologue_02" ? "fork" : "slate", restore, passage);
      this.village.setDemiMode("sit");
      restore = false;
      await this.question("prologue", id, id);
    };
    await openingSequence({
      intent: async () => { if (intentRead || this.display().introSeen) return; this.panel("", []); await showIntent(this.overlay, this.ui.intent); },
      howToChoose: () => new Promise<void>(resolve => {
        const show = () => this.panel(this.ui.howTo.choose, [[this.ui.next, () => { this.reloadDialogue = null; resolve(); }]]);
        this.reloadDialogue = show;
        show();
      }),
      prelude: async () => { if (!this.display().introSeen) { this.panel("", []); const { playPrelude } = await import("./cinematic"); const playback = playPrelude(this.overlay, this.state.lang, this.ui.cinematic); this.overlay.querySelectorAll(".cinematic button").forEach((button, index) => { (button as HTMLButtonElement).dataset.action = ["play", "mute", "skip"][index]!; }); await playback; this.saveDisplay({ introSeen: true }); } },
      scene: scene => this.village.setStoryScene(scene), mode: mode => this.village.setDemiMode(mode),
      knot: knot => this.narrative("prologue", knot), name: () => this.nameInput(),
      question: id => ask(id),
      questions: async () => {
        for (const item of data.items.filter(item => item.segment === "prologue")) await ask(item.id);
        if (restore) await this.village.walkOpening("slate", true);
      },
    }, !this.resumed && this.state.log.length === 0);
    this.openingActive = false; this.resumed = false; this.finish();
  }
  private async hub(): Promise<void> {
    const seen = this.display().hubSeen;
    await this.narrative("hub", seen ? "hub_return" : "hub_intro");
    this.saveDisplay({ hubSeen: true }); this.hubActive = false; this.world();
  }
  private async question(file: string, knot: string, id: string): Promise<void> {
    while (!this.state.log.some(answer => answer.id === id)) {
      await this.narrative(file, knot, true);
      if (!this.state.log.some(answer => answer.id === id)) await new Promise<void>(resolve => { const status = translations(this.state.lang).moka.status; this.panel(status.contentUnavailable, [[status.tryAgain, resolve]]); });
    }
  }
  private companion(): Promise<NonNullable<Save["festivalCompanion"]>> {
    return new Promise(resolve => {
      const npcs = ["lumi", "moka", "echo", "or"] as const;
      void this.loadKnot("festival", "festival_companion_intro", story => {
        // Keep the invitation on screen while all four options are visible.
        const lines: string[] = [];
        while (story.canContinue) lines.push((story.Continue() ?? "").trim());
        this.panel(lines.filter(Boolean).join(" "), npcs.map(npc => [this.ui.festival.companion[npc], () => {
          this.reloadDialogue = null;
          if (this.snapshot) void this.command({ kind: "festival_companion", npcId: npc }, () => resolve(npc));
          else {
            const next = { ...this.state, festivalCompanion: npc };
            try { localStorage.setItem(storageKey, JSON.stringify(next)); }
            catch { const status = translations(this.state.lang).moka.status; this.panel(status.retry, [[status.reconnect, () => void this.companion().then(resolve)]]); return; }
            this.state = next; this.localSave = next; resolve(npc);
          }
        }, `companion-${npc}`]));
        this.overlay.querySelectorAll<HTMLElement>("[data-item-id^='companion-']").forEach(button => { button.dataset.action = button.dataset.itemId; delete button.dataset.itemId; });
      });
    });
  }
  private async lateScene(): Promise<void> {
    const segment = this.state.segment;
    this.village.setStoryScene(segment.startsWith("interlude_") ? "interlude" : segment === "festival" ? "festival" : "gate");
    this.village.setDemiMode(segment === "gate" ? "gate" : "sit");
    if (segment === "gate") await this.fragmentsReveal();
    await this.narrative(segment, `${segment}_intro`);
    const items = segment === "gate" ? data.tiebreakers : data.items.filter(item => item.segment === segment);
    for (const item of items) {
      if (segment === "festival" && item.id === "festival_05") await this.narrative(segment, "festival_lights");
      await this.question(segment, item.id, item.id);
    }
    if (segment === "festival") {
      const npc = this.snapshot?.festivalCompanion ?? this.state.festivalCompanion ?? await this.companion();
      await this.narrative(segment, `festival_companion_${npc}`, false, () => this.village.walkWithGuest(guestId[npc]));
    }
    const lastPick = this.state.log.find(answer => answer.id === "interlude_2_02")?.pick;
    await this.narrative(segment, segment === "interlude_2" ? `${segment}_outro_${lastPick}` : `${segment}_outro`);
    this.village.setDemiMode("follow"); this.finish();
  }
  private notebook?: Discoveries;
  private notesButton?: HTMLButtonElement;
  private get discoveries(): Discoveries {
    if (!this.notebook || this.notebook.playId !== this.state.playId) this.notebook = new Discoveries(this.state.playId);
    return this.notebook;
  }
  private showWorld(available: string[]): void {
    if (!this.notesButton) {
      this.notesButton = discoveryButton(() => this.state.lang, () => this.discoveries, reading => {
        // A panel can open while the notebook is up; closing it must not wake the world underneath.
        const active = !reading && this.exploring;
        this.controls.setActive(active, this.state.lang);
        this.village.setEnabled(active);
      });
      this.mapButton.after(this.notesButton);
    }
    this.reloadDialogue = null; this.village.setDemiMode("follow"); this.worldApi.focusSpeaker?.(null); this.exploring = true; this.targets = destinations(available); this.updateHud(); this.syncFragments(true); this.token++; this.overlay.replaceChildren(); showMoveHint(this.overlay, [this.ui.howTo[moveHintKey()], this.ui.howTo.examine]); this.controls.setActive(true, this.state.lang); this.village.setAvailable(available); this.village.setEnabled(true);
  }
  private answered(segment: string): number { return data.items.filter(item => item.segment === segment && this.state.log.some(entry => entry.id === item.id)).length; }
  // Keep these optional greetings independent of answers. The short local walk
  // skips the four private stories at the end of the full errands.
  private idleLine(id: string): { text: string; remember?: boolean } {
    const lines = this.ui.idle;
    const owner = ids["ABCD".indexOf(id)] ?? ids[quests.indexOf(id)];
    if (!owner || !Object.hasOwn(lines, id)) return { text: this.state.lang === "ko" ? "지금은 다른 곳을 살펴보자." : "Let's look somewhere else for now." };
    const voice = lines[id as keyof typeof lines];
    if (!this.state.completed.includes(owner)) return { text: voice.before };
    if (this.snapshot && "memory" in voice) return { text: voice.memory, remember: true };
    return { text: voice.after };
  }
  // Settings pause the cast and the timer. Translate the existing panel so
  // that neither the current pose nor the action bound to the line restarts.
  private relabelAside(text: string, speaker?: string): void {
    const panel = this.overlay.querySelector<HTMLElement>(".panel.continue");
    const body = panel?.querySelector("p");
    if (!panel || !body) return;
    body.textContent = text;
    panel.setAttribute("aria-label", this.ui.next);
    const name = panel.querySelector(".speaker");
    if (name && speaker) {
      name.textContent = Object.values(this.ui.npc)["ABCD".indexOf(speaker)]
        ?? Object.values(this.ui.questNpc)[quests.indexOf(speaker)] ?? speaker;
    }
    if (this.autoPending) this.autoPending.ms = this.autoDelay(text);
    fitPortrait(this.portraitFrame, this.overlay);
  }
  private interact(id: string): void {
    if (id.startsWith("examine:")) {
      const key = id.slice(8), lines = translations(this.state.lang).examine[key];
      if (lines?.length) {
        const line = Math.floor(Math.random() * lines.length), found = this.discoveries.record(key, line);
        this.panel(lines[line]!, [[this.ui.next, () => {
          this.reloadDialogue = null;
          this.worldApi.focusSpeaker?.(null);
          this.exploring = true;
          if (this.goal) this.updateHud();
          this.controls.setActive(true, this.state.lang);
          this.village.setEnabled(true);
          this.overlay.replaceChildren();
        }]]);
        const panel = this.overlay.querySelector<HTMLElement>(".continue");
        const notice = () => {
          const copy = this.ui.discoveries;
          return found ? copy.found.replace("{name}", copy.names[found]) : "";
        };
        const label = panel && found ? showDiscovery(this.overlay, notice()) : undefined;
        this.reloadDialogue = () => {
          this.relabelAside(translations(this.state.lang).examine[key]?.[line] ?? lines[line]!);
          if (label) label.data = notice();
        };
        panel?.focus();
      }
      return;
    }
    if (this.snapshot?.segment === "ep_moka") { this.interactMoka(id); return; }
    if (this.snapshot && this.resident()) { this.interactResident(this.resident()!, id); return; }
    this.worldApi.focusSpeaker?.(id);
    const segment = this.state.segment;
    if (segment === "hub") { const index = "ABCD".indexOf(id); if (index >= 0 && !this.state.completed.includes(ids[index]!)) { const npcId = ids[index]!; if (this.snapshot) void this.command({ kind: "open_episode", npcId }, () => { playMotif(npcId as EndingNPC, "arrive"); if (npcId === "moka") void this.openMoka(); else this.world(); }); else { playMotif(npcId as EndingNPC, "arrive"); void this.open(`ep_${npcId}`); } return; } }
    else if (segment.startsWith("ep_")) { const index = ids.indexOf(segment.slice(3)); const stage = episodeStage(this.answered(segment)); if (id === (stage === "quest" ? quests[index] : "ABCD"[index])) { void this.open(segment); return; } }
    else if ((segment.startsWith("interlude_") && id === "lake") || (segment === "festival" && id === "plaza") || (segment === "gate" && id === "gate")) { void this.lateScene(); return; }
    const line = this.idleLine(id);
    this.panel(line.text, [[this.ui.next, () => {
      this.reloadDialogue = null;
      this.world();
    }]], "dialogue", id);
    this.reloadDialogue = () => this.relabelAside(this.idleLine(id).text, id);
    if (line.remember) this.village.recallMeeting();
  }
  private async open(segment: string): Promise<void> {
    if (segment.startsWith("ep_") && !this.snapshot) {
      this.state.segment = segment; this.save(); this.village.setDemiMode("sit");
      const answered = this.answered(segment), limit = answered < 3 ? 3 : answered < 5 ? 5 : 6;
      const npc = segment.slice(3), mokaKnots = ["moka_meet", "moka_reservation", "moka_choose_display", "moka_share", "moka_order", "moka_feedback"];
      const items = data.items.filter(item => item.segment === segment);
      for (let i = answered; i < limit; i++) await this.question(segment, npc === "moka" ? mokaKnots[i]! : `${npc}_choose_0${i + 1}`, items[i]!.id);
      this.world(); return;
    }
    const continuing = segment === this.state.segment && this.story !== null;
    this.controls.setActive(false, this.state.lang); this.village.setEnabled(false); this.state.segment = segment; this.save(); if (!continuing) { this.story = null; this.lastLine = ""; } const token = ++this.token;
    const answered = this.answered(segment); this.episodeLimit = answered < 3 ? 3 : answered < 5 ? 5 : 6;
    if (!continuing && !this.resumed && segment === "prologue") {
      try { const response = await fetch(`./ink/${this.state.lang}/${segment}.json`); if (!response.ok) throw new Error("ink_unavailable"); const { Story } = await import("inkjs"); const content = await response.text(); await loadDialogueFonts(content); if (token !== this.token) return; this.story = new Story(content); } catch { if (token === this.token) this.panel(translations(this.state.lang).moka.status.contentUnavailable, [[translations(this.state.lang).moka.status.tryAgain, () => void this.open(segment)]]); return; }
    }
    if (token !== this.token) return; this.resumed = false; this.advance();
  }
  private async openMoka(): Promise<void> {
    if (!this.snapshot) return;
    const knots: Partial<Record<PlaySnapshot["moka"]["phase"], string>> = { choose_route: "moka_meet", reservation: "moka_reservation", choose_display: "moka_choose_display", share: "moka_share", order: "moka_order", feedback: "moka_feedback" };
    const knot = knots[this.snapshot.moka.phase];
    if (!knot) { this.world(); return; }
    await this.residentNarrative("moka", knot, () => this.world(), true);
  }
  private mokaNarrative(knot: string, after: () => void, finalLabel?: () => string): Promise<void> {
    return this.residentNarrative("moka", knot, after, false, finalLabel);
  }
  private resident(): Resident | null { const id = this.state.segment.slice(3); return this.state.segment.startsWith("ep_") && (id === "lumi" || id === "echo" || id === "or") ? id : null; }
  private residentView(npc: Resident) { return residentView(this.snapshot!, npc); }
  private residentNarrative(npc: Resident | "moka", knot: string, after: () => void, choice = false, finalLabel?: () => string): Promise<void> {
    if (choice || finalLabel) this.village.setDemiMode("sit");
    const cursor = { seen: 0 };
    const closing = !choice && knot === `${npc}_completed`;
    let rang = false;
    const done = () => {
      if (closing) this.village.clearKeepsake();
      this.reloadDialogue = null; after();
    };
    return this.loadKnot(`ep_${npc}`, knot, story => {
      if (choice) { this.story = story; this.lastLine = ""; this.advance(cursor); return; }
      let page = 0;
      const next = () => {
        while (story.canContinue) {
          const line = (story.Continue() ?? "").trim();
          if (!line) continue;
          if (++page <= cursor.seen) continue;
          const portrait = story.currentTags?.find(tag => tag.startsWith("portrait:"))?.slice(9).trim();
          const label = !story.canContinue && finalLabel ? finalLabel() : this.ui.next;
          this.panel(line, [[label, () => { cursor.seen = page; next(); }]], "dialogue", undefined, undefined, portrait);
          if (closing) {
            this.village.showKeepsake(guestId[npc], page);
            if (npc === "or" && page === 3 && !rang) { rang = true; playFirstBell(); }
          }
          return;
        }
        done();
      };
      next();
    }, choice ? undefined : done, npc === "moka" ? undefined : npc);
  }
  private interactResident(npc: Resident, id: string): void {
    if (!this.snapshot || !this.residentView(npc).activeTargetIds.includes(id)) { this.world(); return; }
    const snapshot = this.snapshot, phase = snapshot[npc].phase;
    if (phase.startsWith("choose_")) { void this.residentNarrative(npc, `${npc}_${phase}`, () => this.world(), true); return; }
    if (phase === "arrange" || phase === "gears") { void this.residentNarrative(npc, `${npc}_${phase}`, () => this.residentsBoard(npc)); return; }
    if (phase === "lantern_link") {
      void this.residentNarrative(npc, `${npc}_${phase}`, () => { const copy = translations(this.state.lang).residents[npc], send = () => void this.command({ kind: "act", targetId: id }, () => this.world()); this.panel(copy.objective.lantern_link ?? "", [[copy.items[id] ?? "", send], [copy.puzzle.hint, () => this.panel(copy.puzzle.linkHint, [[copy.items[id] ?? "", send], [copy.puzzle.linkAuto, send], [copy.puzzle.close, () => this.world()]])], [copy.puzzle.linkAuto, send], [copy.puzzle.close, () => this.world()]]); }); return;
    }
    const command = residentCommand(snapshot, npc, id);
    if (!command) { this.world(); return; }
    if (id === `${npc}-rest`) { void this.command(command, () => this.world()); return; }
    const choiceId = npc === "lumi" ? "lumi_03" : phase === "find_sand" ? "or_02" : phase === "review" ? "or_04" : "or_06";
    const pick = snapshot.answers.find(answer => answer.id === choiceId)?.pick;
    const branch = (npc === "lumi" && (phase === "notice_first" || phase === "notice_second")) || (npc === "or" && ["find_sand", "review", "finish"].includes(phase));
    const finished = (_result: CommandResult) => {
      // Show a physical relay only for a confirmed interaction, never on restore.
      if (npc === "lumi" && phase === "notice_first") this.village.sendLetter(id, pick === "a" ? "lumi-neighbor-2" : "lumi-mailbox");
      if (npc === "echo" && phase === "enclose") this.village.sendLetter(id, "echo-borrower");
      if (npc === "echo" && phase === "search") this.village.sendLetter(id, "echo-reading-desk");
      const done = () => { if (command.kind !== "complete") { this.world(); return; } playMotif(npc, "ritualDone"); void this.residentNarrative(npc, `${npc}_completed`, () => this.panel(this.ui.hud.resonanceChime, [[this.ui.next, () => this.world()]])); };
      if (branch && pick) void this.residentNarrative(npc, `${npc}_${phase}_${pick}`, done); else done();
    };
    const send = () => void this.command(command, finished);
    if (command.kind === "complete") void this.residentNarrative(npc, npc === "or" ? `or_report_${pick}` : `${npc}_report`, send, false, () => this.ui.finishErrand);
    else if (branch) send(); else void this.residentNarrative(npc, `${npc}_${phase}`, send);
  }
  private residentsBoard(npc: Resident): void {
    if (!this.snapshot) return;
    this.exploring = false; this.updateHud(); this.token++; this.controls.setActive(false, this.state.lang); this.village.setEnabled(false); this.overlay.replaceChildren(); this.overlay.className = "overlay dialogue";
    const phase = this.snapshot[npc].phase;
    const board = residentBoard(npc, this.snapshot[npc].placements, translations(this.state.lang).residents[npc], commands => this.sendChain(commands, () => this.snapshot?.[npc].phase === phase ? this.residentsBoard(npc) : this.world()), () => this.world(), this.snapshot.answers);
    this.reloadDialogue = () => board.relabel(translations(this.state.lang).residents[npc]);
    this.showBoard(board);
  }
  private interactMoka(id: string): void {
    if (!this.snapshot || !mokaView(this.snapshot).activeTargetIds.includes(id)) { this.world(); return; }
    const phase = this.snapshot.moka.phase;
    if (["choose_route", "reservation", "choose_display", "share", "order", "feedback"].includes(phase)) { void this.openMoka(); return; }
    if (phase === "arrange") { void this.mokaNarrative("moka_arrange", () => this.board()); return; }
    if (phase === "report") { void this.mokaNarrative("moka_report", () => void this.command({ kind: "complete", targetId: "B" }, () => { playMotif("moka", "ritualDone"); void this.mokaNarrative("moka_completed", () => this.panel(this.ui.hud.resonanceChime, [[this.ui.next, () => this.world()]])); }), () => this.ui.finishErrand); return; }
    let command: Command;
    if (phase === "deliver") command = { kind: id === "moka-rest" ? (this.snapshot.moka.basket === "player" ? "set_down" : "pickup") : "deliver", targetId: id };
    else command = { kind: "act", targetId: id };
    void this.command(command, () => { if (command.kind === "deliver") void this.mokaNarrative("moka_delivered", () => this.world()); else this.world(); });
  }
  // Moka's errand minigame: bake each round's bread by stopping the oven needle in the golden band.
  private board(): void {
    if (!this.snapshot || this.snapshot.moka.phase !== "arrange") { this.world(); return; }
    this.exploring = false; this.updateHud(); this.token++; this.controls.setActive(false, this.state.lang); this.village.setEnabled(false); this.overlay.replaceChildren(); this.overlay.className = "overlay dialogue";
    const copy = translations(this.state.lang).moka, placements = this.snapshot.moka.placements;
    const { round, size } = roundPlan(Object.keys(quest.slots).length, Object.values(placements).filter(Boolean).length, MINIGAME_ROUNDS);
    const pairs = nextPlacements(quest.bread, quest.slots, placements, size);
    const variant = pairs[0] ? quest.slots[pairs[0][1] as SlotId] as "walnut" | "roll" | "flower" : undefined, label = variant ? copy.items[variant] : undefined;
    const after = () => this.snapshot?.moka.phase === "arrange" ? this.board() : this.world();
    const board = minigameBoard({ kind: "oven", index: round, rounds: MINIGAME_ROUNDS, label, variant }, copy.game, { auto: copy.puzzle.auto, close: copy.puzzle.close, onAuto: () => void this.command({ kind: "auto_arrange" }, () => this.world()), onClose: () => this.world() }, () => this.sendChain(pairs.map(([breadId, slotId]) => ({ kind: "place", breadId: breadId as BreadId, slotId: slotId as SlotId })), after), "moka-board");
    this.reloadDialogue = () => {
      const next = translations(this.state.lang).moka;
      board.relabel(next, variant ? next.items[variant] : undefined);
    };
    this.showBoard(board);
  }
  // Sends commands one after another, then runs `after` once the last is saved.
  private sendChain(commands: Command[], after: () => void): void {
    const [first, ...rest] = commands;
    if (!first) { after(); return; }
    void this.command(first, () => this.sendChain(rest, after));
  }
  private advance(cursor?: { seen: number }, page = 0): void {
    const segment = this.state.segment;
    if (!this.openingDone && !this.snapshot && segment.startsWith("ep_") && segment !== "ep_moka" && this.episodeLimit < 6 && this.answered(segment) >= this.episodeLimit) { this.world(); return; }
    if (this.story) {
      try {
        while (this.story.canContinue) {
          const line = (this.story.Continue() ?? "").trim();
          if (!line) continue;
          this.lastLine = line;
          if (this.story.currentChoices.length) break;
          page++;
          if (cursor && page <= cursor.seen) continue;
          this.panel(line, [[this.ui.next, () => {
            if (cursor) cursor.seen = page;
            this.advance(cursor, page);
          }]]);
          return;
        }
        if (this.story.currentChoices.length) { const choices = this.story.currentChoices; this.panel(this.lastLine, choices.map(choice => [choice.text, () => { const id = choice.tags?.find(tag => tag.startsWith("item:"))?.slice(5).trim(); const pick = choice.tags?.find(tag => tag.startsWith("pick:"))?.slice(5).trim(); const item = (segment === "gate" ? data.tiebreakers : data.items.filter(candidate => candidate.segment === segment)).find(candidate => candidate.id === id); if ((id || pick) && (!item || !pick || !item.picks[pick] || this.state.log.some(entry => entry.id === id))) { this.story = null; this.advance(); return; } const proceed = () => { try { this.story?.ChooseChoiceIndex(choice.index); } catch { this.story = null; } }; if (item && pick) this.choose(item, pick, proceed); else { proceed(); this.advance(); } }, choice.tags?.find(tag => tag.startsWith("item:"))?.slice(5).trim()])); return; }
      } catch { /* Continue with remaining questions. */ }
      this.story = null;
    }
    if (this.openingDone) { const done = this.openingDone; this.openingDone = null; done(); return; }
    if (segment.startsWith("ep_") && this.snapshot) { this.world(); return; }
    const items = segment === "gate" ? data.tiebreakers : data.items.filter(item => item.segment === segment);
    const item = items.find(candidate => !this.state.log.some(entry => entry.id === candidate.id));
    if (item) { const copy = translations(this.state.lang).items[item.id]; const index = ids.indexOf(segment.slice(3)); const speaker = index >= 0 && episodeStage(this.answered(segment)) === "quest" ? quests[index] : item.npc ? this.ui.npc[item.npc as keyof typeof this.ui.npc] : undefined; this.panel(copy?.situation ?? item.situation, Object.entries(item.picks).map(([pick, value]) => [copy?.picks[pick] ?? value.text, () => this.choose(item, pick), item.id]), "dialogue", speaker); return; }
    this.finish();
  }
  private choose(item: Item, pick: string, proceed = () => {}): void {
    const showReaction = (kind: "empathy" | "thinking") => {
      this.reloadDialogue = () => showReaction(kind);
      const reaction = translations(this.state.lang).dialogue.reactions[item.id]!;
      const name = reaction.speaker === "player" ? this.ui.names.player : this.ui.npc[reaction.speaker as keyof typeof this.ui.npc];
      const view = item.id === "prologue_01" ? pick === "a" ? "court" : "lake"
        : item.id === "prologue_03" ? pick === "a" ? "market" : "map" : null;
      this.panel(`${name}: ${reaction[kind]}`, [[this.ui.next, () => {
        this.reloadDialogue = null;
        if (view) this.village.lookAround(null);
        if (this.state.segment.startsWith("ep_") && this.snapshot) this.world();
        else this.advance();
      }]]);
      if (view) {
        this.village.lookAround(view);
        if (view === "court" || view === "lake") this.overlay.dataset.scene = "glimpse";
      }
    };
    if (this.snapshot) {
      if (pick !== "a" && pick !== "b") return;
      void this.command({ kind: "choice", itemId: item.id, pick }, result => { proceed(); showReaction(item.npc ? result.receipt.reaction ?? "thinking" : "thinking"); }); return;
    }
    const entry = { id: item.id, pick }; const match = item.npc ? npcMatches(this.state, data, entry) : false;
    const next = { ...this.state, log: [...this.state.log, entry] };
    try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { const status = translations(this.state.lang).moka.status; this.panel(status.retry, [[status.reconnect, () => this.choose(item, pick, proceed)]]); return; }
    this.state = next; this.localSave = next; proceed(); showReaction(match ? "empathy" : "thinking");
  }
  private finish(): void { if (this.snapshot) { void this.command({ kind: "finish_segment" }, () => this.world()); return; } const segment = this.state.segment; if (segment.startsWith("ep_") && !this.state.completed.includes(segment.slice(3))) this.state.completed.push(segment.slice(3)); this.state.segment = nextSegment(segment, this.state.completed.length); this.save(); this.world(); }
  private selectEnding<T extends string>(prompt: () => string, values: readonly T[], label: (value: T) => string, action: string): Promise<T> {
    return new Promise(resolve => {
      const show = () => {
        this.panel(prompt(), values.map(value => [label(value), () => { this.reloadDialogue = null; resolve(value); }, `${action}-${value}`]));
        this.overlay.querySelectorAll<HTMLElement>(`[data-item-id^='${action}-']`).forEach(button => { button.dataset.action = button.dataset.itemId; delete button.dataset.itemId; });
      };
      this.reloadDialogue = show;
      show();
    });
  }
  private confirmedInput(): Input {
    return this.snapshot ? { playId: this.snapshot.playId, log: this.snapshot.answers } : { playId: this.state.playId, log: this.state.log };
  }
  private async lastWalk(): Promise<void> {
    const changes = npcChanges(this.confirmedInput(), data);
    await this.narrative("last_walk", "walk_intro");
    const guests = ["A", "B", "C", "D"] as const;
    for (const [i, id] of ids.entries()) {
      await Promise.all([
        this.village.visitGuest(guests[i]!),
        this.narrative("last_walk", walkKnot(id, changes[id]!)),
      ]);
    }
  }
  private async ending(): Promise<void> {
    let confession = this.snapshot?.confession ?? this.state.confession;
    this.village.setStoryScene("confession", !!confession); this.village.setDemiMode("sit");
    if (!this.demiRevealed) {
      this.village.revealDemi?.(true);
      try { await this.narrative("confession", "demi_reveal"); }
      finally { this.village.revealDemi?.(false); }
    }
    if (!confession) {
      await this.lastWalk();
      await Promise.all([this.village.visitGuest("home"), this.narrative("confession", "confession_intro")]);
      const idealAura = await this.selectEnding(() => this.ui.confession.auraPrompt, ["shelter", "spark"] as const, value => this.ui.confession.aura[value], "confess-aura");
      const idealBond = await this.selectEnding(() => this.ui.confession.bondPrompt, ["mirror", "horizon"] as const, value => this.ui.confession.bond[value], "confess-bond");
      const npcId = await this.selectEnding(() => this.ui.confession.targetPrompt, ["lumi", "moka", "echo", "or"] as const, npc => this.ui.npc[npc], "confess-target");
      const reason = await this.selectEnding(() => this.ui.confession.reasonPrompt, ["similar", "drawn", "both", "unsure"] as const, value => this.ui.confession.reason[value], "confess-reason");
      await this.narrative("confession", "confession_send");
      if (this.snapshot) {
        confession = await new Promise(resolve => { void this.command({ kind: "confess", npcId, idealAura, idealBond, reason }, result => resolve(result.snapshot.confession!)); });
      } else {
        const local = score({ ...this.state, completedErrands: this.state.completed }, data);
        const { resonantNpcId } = resonantPartner(local.s, local.type, data);
        confession = { npcId, idealAura, idealBond, reason, outcome: npcId === resonantNpcId ? "aligned" : "crossed" };
        this.state.confession = confession; this.state.segment = "result"; this.save();
      }
    }
    if (!confession) return;
    await this.narrative("confession", `confession_${confession.npcId}_${confession.outcome}`);
    const sky = constellation(this.confirmedInput().log, data);
    if (sky) this.village.showSky?.(sky);
    try {
      await this.narrative("ending", "ending_shell");
      await this.narrative("ending", "ending_cards");
    } finally {
      this.village.showSky?.(null);
    }
    this.result(0);
  }
  private result(card = 0, original?: PlaySnapshot): void {
    // Reading the first journey never changes the active snapshot or its next command.
    const source = original ?? this.snapshot;
    const isFirst = source && !source.firstPlayId;
    const input = original ? { playId: original.playId, log: original.answers } : this.confirmedInput();
    const confession = source?.confession ?? this.state.confession;
    if (!confession) return;
    const local = source ? null : score({ ...this.state, completedErrands: this.state.completed }, data);
    const localPartner = local ? resonantPartner(local.s, local.type, data) : null;
    const result = source?.result ?? (local && localPartner && { type: local.type, modifier: local.modifier, resonantNpcId: localPartner.resonantNpcId, resonantType: localPartner.resonantType, npcTypes: Object.fromEntries(ids.map(id => [id, (["A", "B", "C", "D"] as const).map((axis, i) => ["OI", "HL", "VK", "GC"][i]![local.npcs[id]!.s[axis] >= 0 ? 0 : 1]).join("")])) as Record<EndingNPC, string> });
    if (!result) return;
    const axes = ["A", "B", "C", "D"] as const;
    const reflected = reflection(input, result.type, data);
    const archetype = this.ui.result.archetypes[result.type as keyof typeof this.ui.result.archetypes] ?? this.ui.result.title;
    const resonantArchetype = this.ui.result.archetypes[result.resonantType as keyof typeof this.ui.result.archetypes] ?? "";
    const resonantGuardian = this.ui.npc[result.resonantNpcId];
    const chosenGuardian = this.ui.npc[confession.npcId];
    const momentLines = axes.map((axis, i) => this.ui.result.poles[axis][result.type[i] === "OHVG"[i] ? "plus" : "minus"]);
    const lines = reflected.moments.map(({ axis, boundary }, i) => boundary ? this.ui.result.poles[axis].both : momentLines[i]!);
    const counterpartLines = axes.map((axis, i) => this.ui.result.poles[axis][result.resonantType[i] === "OHVG"[i] ? "plus" : "minus"]);
    const gateLine = !reflected.gateAlignment.compared ? "" : !reflected.gateAlignment.matched && reflected.gateAlignment.divergentAxis ? this.ui.result.gateAlignment.shifted.replace("{gate}", this.ui.result.poles[reflected.gateAlignment.divergentAxis][reflected.gateAlignment.gatePole!]).replace("{walk}", this.ui.result.poles[reflected.gateAlignment.divergentAxis][reflected.gateAlignment.walkPole!]) : this.ui.result.gateAlignment.matched;
    const valuesList = reflected.topValues.map(value => this.ui.result.valueNames[value as keyof typeof this.ui.result.valueNames]).join(" · ");
    const shiftLines = (npcId: EndingNPC) => { const name = this.ui.npc[npcId], start = data.npcs.find(npc => npc.id === npcId)!.start; return reflected.npcChanges[npcId]!.map(({ axis, shift }) => { const poles = this.ui.result.poles[axis], from = start[axis] >= 0 ? poles.plus : poles.minus, to = start[axis] >= 0 ? poles.minus : poles.plus; return this.ui.result.change[shift].replace("{name}", name).replace("{from}", from).replace("{to}", to); }); };
    const companion = source?.festivalCompanion ?? this.state.festivalCompanion;
    const disclaimer = { kind: "disclaimer", text: this.ui.result.disclaimer } as const;
    const portrait = `${this.ui.confession.aura[confession.idealAura]} · ${this.ui.confession.bond[confession.idealBond]}`;
    const view: MirrorView = card === 0
      ? { index: 0, label: this.ui.result.cards.self, emblem: archetypeEmblem(result.type), emblemLabel: archetype, blocks: [{ kind: "title", text: archetype }, ...(isFirst ? [{ kind: "kicker", text: this.ui.result.first } as const] : []), { kind: "tag", text: this.ui.result.modifier[result.modifier as keyof typeof this.ui.result.modifier] }, { kind: "poles", items: lines }, ...(gateLine ? [{ kind: "note", text: gateLine } as const] : []), { kind: "pair", label: this.ui.result.values, value: valuesList, size: "values" }, disclaimer] }
      : card === 1
        ? { index: 1, label: this.ui.result.cards.other, emblem: archetypeEmblem(result.resonantType), emblemLabel: resonantArchetype, blocks: [{ kind: "pair", label: this.ui.result.resonance.counterpartLabel, value: resonantArchetype, size: "hero" }, result.resonantType === result.type ? { kind: "note", text: this.ui.result.resonance.same } as const : { kind: "poles", items: counterpartLines } as const, { kind: "pair", label: this.ui.result.resonance.guardianLabel, value: resonantGuardian, size: "name" }, ...shiftLines(result.resonantNpcId).map(text => ({ kind: "note", text }) as const), disclaimer] }
        : { index: 2, label: this.ui.result.cards.village, emblem: `ideal:${confession.idealAura}-${confession.idealBond}`, emblemLabel: portrait, blocks: [{ kind: "pair", label: this.ui.result.ideal.portraitLabel, value: portrait, size: "hero" }, { kind: "pair", label: this.ui.result.ideal.chosenLabel, value: chosenGuardian, size: "name" }, ...(companion ? [{ kind: "note", text: this.ui.festival.companion[companion] } as const] : []), { kind: "note", text: this.ui.result.ideal[confession.outcome].replace("{resonant}", resonantGuardian).replace("{chosen}", chosenGuardian) }, { kind: "question", text: this.ui.result.reflection[confession.reason] }, disclaimer] };
    const buttons: [string, () => void, string?][] = [];
    if (card < 2) buttons.push([this.ui.next, () => this.result(card + 1, original), "result-next"]);
    if (card === 0) buttons.push([this.ui.result.moments.open, () => this.moments(reflected.moments, original), "result-moments"]);
    if (card === 2) buttons.push(original
      ? [this.ui.result.thisJourney, () => this.result(0), "result-continue"]
      : [this.ui.result.continueEnding, () => void this.finalWalk(), "result-continue"]);
    if (card > 0) buttons.push([this.ui.result.moments.previous, () => this.result(card - 1, original), "result-previous"]);
    if (card === 0) {
      view.friend = {
        copy: this.ui.result.friends, close: this.ui.hud.close, manual: this.ui.result.share.manual,
        link: () => comparisonLink(result.type),
        note: this.visiting ? compareUniverses(this.ui, result.type, this.visiting, reflected.moments) : undefined,
        remove: () => {
          this.visiting = visitor(window, true);
          this.result(0, original);
          this.overlay.querySelector<HTMLButtonElement>('[data-action="result-invite"]')?.focus();
        },
      };
      const experiment = this.ui.result.experiment;
      const idea = experiment.ideas[result.type as keyof typeof experiment.ideas];
      if (idea) view.experiment = { lang: this.state.lang, open: experiment.open, title: experiment.title, idea, close: this.ui.hud.close };
      // G1 2026-12-05 3.6: what leaves the game is the first mirror only; who resonates and who was chosen stay on this screen.
      const sharing = this.ui.result.share, text = sharing.text.replace("{type}", archetype);
      view.sharing = { open: sharing.open, note: sharing.note, close: this.ui.hud.close };
      const image = { emblem: archetypeEmblem(result.type) ?? undefined, title: archetype, first: isFirst ? `${this.ui.result.title} · ${this.ui.result.first}` : this.ui.result.title, modifier: this.ui.result.modifier[result.modifier as keyof typeof this.ui.result.modifier], lines, valuesLabel: this.ui.result.values, values: valuesList, disclaimer: this.ui.result.disclaimer };
      const again = () => { this.result(card, original); this.overlay.querySelector<HTMLButtonElement>('[data-action="result-export"]')?.focus(); };
      if (typeof navigator.share === "function") buttons.push([this.ui.hud.share, () => { void shareResultCard(image, text); again(); }, "result-share"]);
      buttons.push([sharing.copyLink, () => { void copyGameLink(sharing.manual).then(copied => { if (copied) this.flashNotice(() => this.ui.result.share.copied, 2000); }); again(); }, "result-copy"]);
      buttons.push([sharing.save, () => { void saveResultCard(image); again(); }, "result-save"]);
    }
    this.panel(mirrorLines(view).join("\n"), buttons, "result", undefined, view);
    this.markResultPanel();
    this.reloadDialogue = () => this.result(card, original);
  }
  private moments(moments: Moment[], original?: PlaySnapshot): void {
    const book = memoryBook(original?.answers ?? this.confirmedInput().log, moments, this.state.lang);
    const back = () => {
      this.result(0, original);
      this.overlay.querySelector<HTMLButtonElement>('[data-action="result-moments"]')?.focus();
    };
    if (book) presentMemory(this.overlay, book, back); else back();
  }
  private markResultPanel(): void {
    if (this.overlay.dataset) this.overlay.dataset.scene = "result-card";
    this.overlay.querySelectorAll<HTMLElement>("[data-item-id^='result-']").forEach(button => { button.dataset.action = button.dataset.itemId; delete button.dataset.itemId; });
  }
  private async finalWalk(): Promise<void> {
    this.village.setStoryScene("ending"); this.village.setDemiMode("ending");
    const sky = constellation(this.confirmedInput().log, data);
    if (sky) this.village.showSky?.(sky, true);
    await this.narrative("ending", "ending_walk");
    this.village.skyBeat?.(5);
    this.endPanel();
  }
  private endPanel(): void {
    const archive = this.snapshot?.firstPlayId;
    const previous = this.snapshot?.result && this.snapshot.playId;
    const actions: [string, () => void, string][] = [
      [this.ui.result.revisit, () => this.result(0), "result-revisit"],
    ];
    if (archive) actions.push([this.ui.result.firstJourney, () => void this.openFirst(archive), "result-first"]);
    actions.push([this.ui.result.restart, () => {
      if (previous) void this.startServer(crypto.randomUUID(), previous);
      else this.restart();
    }, "result-restart"]);
    this.panel(this.discoveries.ending(this.state.lang), actions);
    const note = document.createElement("small"); note.textContent = this.ui.result.disclaimer;
    this.overlay.querySelector(".panel")?.append(note);
    this.markResultPanel();
    this.overlay.dataset.scene = "ending-done";
    this.offerGreeting(true);
    this.reloadDialogue = () => this.endPanel();
  }
  private async openFirst(id: string): Promise<void> {
    if (this.snapshot?.firstPlayId !== id) return;
    const status = translations(this.state.lang).moka.status;
    this.reloadDialogue = null;
    this.panel(status.saving, []);
    const token = this.token;
    try {
      const original = await loadPlay(id);
      if (this.token !== token) return;
      if (original.firstPlayId || original.segment !== "result" || !original.result || !original.confession ||
          original.completedEpisodes.length !== ids.length || !contentVersionMatches(original, __CONTENT_VERSION__) ||
          !constellation(original.answers, data)) {
        throw new ResponseValidationError();
      }
      this.result(0, original);
    } catch {
      if (this.token !== token) return;
      this.panel(this.ui.result.archiveUnavailable, [[this.ui.result.thisJourney, () => this.endPanel()], [status.reconnect, () => void this.openFirst(id)]]);
    }
  }
}
