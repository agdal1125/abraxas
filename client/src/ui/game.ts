import { assetUrl } from "../asset-url";
import { PRELUDE, moveHintKey, showIntent, showMoveHint } from "./intro-hints";
import { mapLegend, renderVillageMap } from "./village-map";
import { currentDisplayEnv, installGuideFor, openInstallGuide } from "./install-guide";
import { fullscreenSupported, isFullscreen, setFullscreen } from "../fullscreen";
import type { Story } from "inkjs";
import { data, translations } from "../content";
import { episodeStage, nextSegment } from "../core/flow";
import { fragmentCount, MAX_FRAGMENTS, type FragmentGroups } from "../core/fragments";
import { npcMatches, score, type Input } from "../core/scoring";
import { npcChanges, reflection, resonantPartner, walkKnot } from "../core/reflection";
import type { Village } from "../scenes/village";
import { Controls } from "../input/controls";
import type { VillageInput } from "../input/movement";
import { directionPoint, discoveryButton, errandStages, guideTargets, objectiveKey, showDiscovery } from "./hud";
import { Discoveries } from "../core/discoveries";
import { mokaView, type BreadId, type SlotId } from "../core/moka-errand";
import { residentView, type ResidentView } from "../core/residents";
import { residentBoard, residentCommand, type Resident } from "./residents-errands";
import { MINIGAME_ROUNDS, focusMinigame, minigameBoard } from "./minigames";
import { visibleClock } from "./visible-clock";
import { preloadFoley, setSound, sfx, soundOn } from "./sfx";
import { narrationAvailable, narrationOn, playNarration, preloadNarration, setNarration, stopNarration, type NarrationCue } from "./narration";
import { playMotif } from "./motifs";
import { copyGameLink, prepareShareCard, saveResultCard, shareResultCard } from "./share-card";
import { archetypeEmblem } from "./emblems";
import { mirrorLines, renderMirror, type MirrorView } from "./result-card";
import { keepMoment, momentPhoto } from "./moment-photo";
import { fitPortrait, measuredPortrait, portraitElement, portraitFor, portraitImage, preloadPortraits, type PortraitFile } from "./speaker-portrait";
import { nextPlacements, roundPlan } from "../core/minigames";
import { contentVersionMatches, isConfession, isEndingNPC, type Command, type PlaySnapshot, type EndingNPC, type ConfessionReason } from "../core/play";
import { createPlay, loadCurrentPlay, recoverPending, sendCommand, PlayApiError, ResponseValidationError, type CommandResult } from "../net/plays";
import { clearPending, loadPending, PendingProblem } from "../net/pending";
import { confirmedCommand } from "./moka-errand";
import quest from "../../../content/quests/moka-errand.json";
import { openingSequence, validName } from "./opening";
import { playPrelude } from "./cinematic";
import { trackSegment } from "../net/events";

declare const __CONTENT_VERSION__: string;

type Lang = "ko" | "en";
type DisplayState = { introSeen?: boolean; hubSeen?: boolean; name?: string; demiRevealed?: boolean; demiCard?: number };
type Save = { lang: Lang; playId: string; log: Input["log"]; completed: string[]; segment: string; festivalCompanion?: EndingNPC; confession?: PlaySnapshot["confession"] };
type Item = typeof data.items[number] | typeof data.tiebreakers[number];
const ids = ["lumi", "moka", "echo", "or"];
const quests = ["s1j2", "v1j2", "t1p2", "s2j2"];
const storageKey = "abraxas-prototype";
// Speaker tags the ink scripts use for the player. The name on screen comes from `names.player` and may differ.
const PLAYER_TAGS = ["주인공", "You"];

/** Splits a confirmation into the question, shown as the heading, and the rest of its sentences. */
export function confirmCopy(text: string): { question: string; detail: string } {
  const sentences = (text.match(/[^.?!\n]+[.?!]*/g) ?? [text]).map(part => part.trim()).filter(Boolean);
  const question = sentences.find(part => part.endsWith("?")) ?? sentences[0] ?? "";
  return { question, detail: sentences.filter(part => part !== question).join(" ") };
}

// Local answers are appended in visit order. Only the current segment may be incomplete.
function canResume(save: Save): boolean {
  const { playId, completed, segment, log, festivalCompanion, confession } = save;
  if (typeof playId !== "string" || !playId.trim() || !Array.isArray(log) || !Array.isArray(completed) ||
      !completed.every(isEndingNPC) || new Set(completed).size !== completed.length) return false;
  if (festivalCompanion != null && (!isEndingNPC(festivalCompanion) || completed.length !== ids.length)) return false;
  if (segment === "result" ? !isConfession(confession) : confession != null) return false;

  const route = ["prologue"];
  completed.forEach((npc, index) => route.push(`ep_${npc}`, nextSegment(`ep_${npc}`, index + 1)));
  if (route.at(-1) !== segment) {
    if (route.at(-1) === "festival") {
      if (!festivalCompanion || !["gate", "confession", "result"].includes(segment)) return false;
      if (segment !== "gate") route.push("gate");
    } else if (segment !== "hub" && !ids.some(id => segment === `ep_${id}` && !completed.includes(id))) return false;
    route.push(segment);
  }
  let index = 0;
  for (const part of route) {
    const items = part === "gate" ? data.tiebreakers : data.items.filter(item => item.segment === part);
    for (const item of items) {
      if (index === log.length) return part === segment && !(part === "festival" && festivalCompanion);
      const entry = log[index++];
      if (entry?.id !== item.id || (entry.pick !== "a" && entry.pick !== "b")) return false;
    }
  }
  return index === log.length;
}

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

type PanelAction = [label: string, action: () => void, id?: string, mode?: "stay"];

export class Game {
  private state: Save;
  private snapshot: PlaySnapshot | null = null;
  private localVersion: string | null = null;
  private localWriteId = "empty";
  private releaseWrite?: () => void;
  private overlay = document.createElement("div");
  private token = 0;
  private story: Story | null = null;
  private lastLine = "";
  private resumed = false;
  private openingActive = false;
  private openingDone: (() => void) | null = null;
  private hubActive = false;
  private lastWorldSegment = "";
  private playerName = "";
  private demiRevealed = false;
  private reloadDialogue: (() => void) | null = null;
  private activeBoard?: ReturnType<typeof minigameBoard>;
  private readonly boardLayout = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => this.fitDialogue()) : undefined;
  private episodeLimit = 6;
  private largeText = false;
  private autoAdvance = false;
  private autoTimer = 0;
  private autoPending: { token: number; fire: () => void; ms: number } | null = null;
  private controls: Controls;
  private notice = document.createElement("div");
  private noticeTimer = 0;
  private fragmentNotice = false;
  private goal = document.createElement("button");
  private hudTop = document.createElement("div");
  private fragmentChip = document.createElement("div");
  private fragmentSeen: { playId: string; count: number } | null = null;
  private direction = document.createElement("button");
  private arrow = document.createElement("span");
  private routes?: HTMLElement;
  private destination?: string;
  private mapButton = document.createElement("button");
  private settingsButton = document.createElement("button");
  private settingsMenu = document.createElement("div");
  private exploring = false;
  private targets: string[] = [];
  private get worldApi() { return this.village as Village & { focusSpeaker?: (id: string | null) => void; setChoicesTop?: (top: number | null, saving?: boolean, action?: "finish-errand") => void; setLumiView: (view: ResidentView<"lumi"> | null) => void; setEchoView: (view: ResidentView<"echo"> | null) => void; setOrView: (view: ResidentView<"or"> | null) => void; resumeLumi: () => Promise<void>; resumeEcho: () => Promise<void>; resumeOr: () => Promise<void> }; }
  constructor(private readonly app: HTMLElement, private village: Village) {
    const syncVisibility = () => { app.toggleAttribute("data-background", document.hidden); this.resumeAuto(); };
    document.addEventListener("visibilitychange", syncVisibility);
    document.addEventListener("fullscreenchange", () => {
      const button = this.settingsMenu.querySelector<HTMLButtonElement>(".fullscreen-toggle");
      if (button) this.updateToggle(button, this.ui.hud.fullscreen, isFullscreen());
    });
    syncVisibility();
    window.addEventListener("abraxas:viewport", () => {
      if (app.inert) stopNarration();
      this.resumeAuto();
      // Keep the previous framing until the new choice layout settles.
      requestAnimationFrame(() => this.fitDialogue());
    });
    this.controls = new Controls(app, village as Village & VillageInput);
    try { this.largeText = localStorage.getItem("abraxas-large-text") === "true"; } catch { /* Continue in memory if storage is unavailable. */ }
    try { this.autoAdvance = localStorage.getItem("abraxas-auto-advance") === "true"; } catch { /* Continue in memory if storage is unavailable. */ }
    document.documentElement.style.setProperty("--body-size", this.largeText ? "20px" : "17px");
    this.overlay.className = "overlay"; app.append(this.overlay);
    this.notice.className = "world-notice"; this.notice.setAttribute("role", "status"); app.append(this.notice);
    this.goal.className = "hud-goal"; this.goal.hidden = true; this.goal.type = "button";
    this.goal.addEventListener("click", () => {
      if (!this.exploring || !this.settingsMenu.hidden) return;
      if (this.targets.length === 1) this.visitGoal(this.targets[0]!);
      else if (this.targets.length) this.openMap(this.goal);
    });
    this.direction.className = "hud-direction"; this.direction.hidden = true; this.direction.type = "button";
    this.direction.addEventListener("click", () => {
      const id = this.direction.dataset.target;
      if (id && this.targets.length === 1) this.visitGoal(id);
    });
    this.settingsButton.className = "hud-settings-button";
    this.settingsButton.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"><circle cx="12" cy="12" r="5.5"/><path stroke-linecap="round" d="M12 2.8v2.7M12 18.5v2.7M2.8 12h2.7M18.5 12h2.7M5.5 5.5l1.9 1.9M16.6 16.6l1.9 1.9M18.5 5.5l-1.9 1.9M7.4 16.6l-1.9 1.9"/></g><circle cx="12" cy="12" r="2" fill="var(--star)"/></svg>';
    this.settingsButton.addEventListener("click", () => this.settings());
    this.mapButton.className = "hud-map-button"; this.mapButton.hidden = true; this.mapButton.setAttribute("aria-haspopup", "dialog"); this.mapButton.addEventListener("click", () => this.openMap());
    this.settingsMenu.className = "hud-menu"; this.settingsMenu.hidden = true; this.hudTop.className = "hud-top"; this.fragmentChip.className = "hud-fragments"; this.fragmentChip.setAttribute("role", "status"); this.fragmentChip.hidden = true; this.hudTop.append(this.goal, this.fragmentChip); app.append(this.hudTop, this.direction, this.mapButton, this.settingsButton, this.settingsMenu);
    const lang = document.documentElement.lang === "en" ? "en" : "ko";
    this.state = { lang, playId: this.newId(), log: [], completed: [], segment: "title" };
    window.addEventListener("pagehide", () => this.releaseWrite?.());
    village.onInteract = id => this.interact(id);
    village.onPathBlocked = () => this.flashNotice(this.ui.pathBlocked, 2400);
    this.title();
    village.onGuideFrame = this.updateDirection;
  }
  private newId(): string { return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`; }
  private readLocal(): Save | null {
    this.localVersion = null;
    this.localWriteId = "empty";
    try {
      this.localVersion = localStorage.getItem(storageKey);
      const saved = JSON.parse(this.localVersion ?? "null") as (Save & { writeId?: string }) | null;
      if (saved) {
        const key = saved.writeId ?? saved.playId;
        this.localWriteId = typeof key === "string" && key ? key : "legacy";
      }
      return saved && canResume(saved) ? saved : null;
    } catch { return null; }
  }
  private localNotice(retry?: () => void): void {
    this.reloadDialogue = () => {
      const actions: PanelAction[] = [[this.ui.hud.restart, () => this.restart()]];
      if (retry) actions.unshift([translations(this.state.lang).moka.status.tryAgain, retry]);
      this.panel(retry ? this.ui.localSaveFailed : this.ui.localChanged, actions);
    };
    this.reloadDialogue();
  }
  private async saveLocal(next: Save): Promise<boolean> {
    const token = this.token, expected = this.localVersion;
    this.reloadDialogue = null;
    const commit = () => {
      if (token !== this.token || localStorage.getItem(storageKey) !== expected) return false;
      next.lang = this.state.lang;
      const writeId = this.newId(), raw = JSON.stringify({ ...next, writeId });
      localStorage.setItem(storageKey, raw);
      if (localStorage.getItem(storageKey) !== raw) throw new Error("storage_unavailable");
      this.localVersion = raw; this.localWriteId = writeId;
      this.state = next;
      return true;
    };
    try {
      const locks = globalThis.navigator?.locks;
      // A second tab may still see the previous localStorage value after a write.
      // Keep that version claimed until the next write, without delaying the new one.
      const saved = !locks ? commit() : await new Promise<boolean>((resolve, reject) => {
        void locks.request(`${storageKey}:${this.localWriteId}`, { ifAvailable: true }, lock => {
          if (!lock || !commit()) { resolve(false); return; }
          this.releaseWrite?.();
          resolve(true);
          return new Promise<void>(release => { this.releaseWrite = release; });
        }).catch(reject);
      });
      if (saved) return token === this.token;
    } catch {
      if (token !== this.token) return false;
      return new Promise(resolve => this.localNotice(() => resolve(this.saveLocal(next))));
    }
    if (token === this.token) this.localNotice();
    return false;
  }
  private get ui() { return translations(this.state.lang).ui; }
  private toggleLanguage(): void {
    this.state.lang = this.state.lang === "ko" ? "en" : "ko";
    stopNarration(); preloadNarration(this.state.lang);
    try { localStorage.setItem("abraxas-language", this.state.lang); } catch { /* Continue in memory if storage is unavailable. */ }
  }
  private setTextSize(value: boolean): void {
    this.largeText = value;
    document.documentElement.style.setProperty("--body-size", value ? "20px" : "17px");
    this.fitDialogue();
    try { localStorage.setItem("abraxas-large-text", String(value)); } catch { /* Continue in memory if storage is unavailable. */ }
  }
  private setAutoAdvance(value: boolean): void { this.autoAdvance = value; try { localStorage.setItem("abraxas-auto-advance", String(value)); } catch { /* Continue in memory if storage is unavailable. */ } }
  private autoDelay(text: string): number { return Math.min(5000, Math.max(1200, Math.round(text.length / 6 * 1000))); }
  private clearAuto(): void { clearTimeout(this.autoTimer); this.autoTimer = 0; this.autoPending = null; }
  private async narrate(cue: NarrationCue): Promise<void> {
    const pending = this.autoPending;
    this.clearAuto();
    try { await playNarration(cue, this.state.lang); }
    finally {
      if (pending && pending.token === this.token) {
        this.autoPending = pending;
        this.resumeAuto();
      }
    }
  }
  // A pause restores the full reading time. Viewport scrolls leave an active timer alone.
  private resumeAuto(): void {
    const pending = this.autoPending;
    if (!pending) return;
    const canAdvance = () => pending.token === this.token && this.autoAdvance && this.settingsMenu.hidden && !this.app.inert && !document.hidden;
    if (!canAdvance()) { clearTimeout(this.autoTimer); this.autoTimer = 0; return; }
    if (this.autoTimer) return;
    this.autoTimer = window.setTimeout(() => {
      this.autoTimer = 0;
      if (this.autoPending === pending && canAdvance()) {
        this.autoPending = null; pending.fire();
      }
    }, pending.ms);
  }
  private clearViews(): void {
    trackSegment(null, this.state.lang);
    this.village.setMokaView(null); this.worldApi.setLumiView(null); this.worldApi.setEchoView(null); this.worldApi.setOrView(null);
  }
  private restart(replayOf?: string): void {
    this.releaseWrite?.();
    this.village.cancelStory();
    this.openingActive = false; this.hubActive = false; this.openingDone = null;
    this.reloadDialogue = null; this.story = null; this.lastLine = "";
    this.snapshot = null; this.clearViews();
    this.state = { lang: this.state.lang, playId: this.newId(), log: [], completed: [], segment: "title" };
    this.title(replayOf);
    this.closeMenu(this.overlay.querySelector<HTMLElement>(".title-controls .is-primary"));
  }
  private setVoice(on: boolean): void { setNarration(on); preloadNarration(this.state.lang); }
  private settingValue(button: HTMLButtonElement, label: string, state: string): void {
    const value = document.createElement("span");
    value.textContent = state;
    button.textContent = label + " ";
    button.append(value);
  }
  private updateToggle(button: HTMLButtonElement, label: string, on: boolean, inline = false): void {
    const state = on ? this.ui.hud.on : this.ui.hud.off;
    if (inline) button.textContent = `${label}: ${state}`;
    else this.settingValue(button, label, state);
    button.setAttribute("aria-label", label);
    button.setAttribute("aria-pressed", String(on));
  }
  private settings(page: "settings" | "confirm" | "credits" | "howTo" | "resultRestart" | "newLocal" = "settings", returnTo?: string): void {
    this.setMenuOpen(true);
    const hud = this.ui.hud;
    const card = document.createElement("div"); card.className = "hud-menu-card";
    card.setAttribute("role", "dialog"); card.setAttribute("aria-modal", "true");
    const heading = document.createElement("h2");
    const prompt = page === "newLocal" ? this.ui.confirmNewLocal : page === "resultRestart" ? this.ui.result.confirmRestart
      : page === "confirm" ? hud.confirm : null;
    const { question, detail } = prompt === null ? { question: hud[page as "settings" | "credits" | "howTo"], detail: "" } : confirmCopy(prompt);
    heading.textContent = question;
    card.setAttribute("aria-label", question); card.append(heading);
    if (detail) {
      const body = document.createElement("p"); body.id = "confirm-detail"; body.textContent = detail;
      card.setAttribute("aria-describedby", body.id); card.append(body);
    }
    let focus: HTMLElement | undefined;
    const add = (label: string, action: () => void, parent = card) => {
      const button = document.createElement("button");
      button.textContent = label; button.addEventListener("click", action); parent.append(button);
      if (!focus || returnTo === label) focus = button;
      return button;
    };
    let back = () => this.closeMenu(this.settingsButton);
    if (page === "newLocal" || page === "resultRestart") {
      back = () => this.closeMenu(this.overlay.querySelector<HTMLElement>(page === "newLocal" ? '[data-action="new-local"]' : '[data-action="result-restart"]'));
      add(hud.cancel, back).className = "is-back";
      if (page === "newLocal") add(this.ui.newLocal, () => { this.closeMenu(null); void this.startLocal(); });
      else add(this.ui.result.restart, () => this.restart(this.snapshot?.playId));
    } else if (page === "confirm") {
      back = () => this.settings("settings", hud.restart);
      add(hud.cancel, back).className = "is-back";
      add(hud.restart, () => this.restart());
    } else if (page === "howTo" || page === "credits") {
      card.className += " settings-reading";
      const body = document.createElement("div"); body.tabIndex = 0;
      body.setAttribute("role", "region"); body.setAttribute("aria-label", hud[page]);
      if (page === "howTo") {
        const steps = document.createElement("ol"), copy = this.ui.howTo;
        for (const text of [copy[moveHintKey()], copy.examine, copy.dog, this.ui.intent.prompt, copy.visit, ...copy.choose.split("\n")]) { const step = document.createElement("li"); step.textContent = text; steps.append(step); }
        body.append(steps);
      } else {
        const music = document.createElement("p"); music.textContent = hud.creditsMusic; body.append(music);
        const sounds = document.createElement("p"); sounds.textContent = hud.creditsSounds; body.append(sounds);
        if (narrationAvailable(this.state.lang)) { const voice = document.createElement("p"); voice.textContent = hud.creditsNarration; body.append(voice); }
        const list = document.createElement("a"); list.href = `${PRELUDE}-credits.txt`; list.target = "_blank"; list.rel = "noopener noreferrer"; list.textContent = hud.creditsList; body.append(list);
      }
      card.append(body); focus = body;
      back = () => this.settings("settings", hud[page]);
      add(hud.back, back);
    } else {
      card.className += " settings-main";
      const toggle = (label: string, value: () => boolean, set: (on: boolean) => void | Promise<boolean>, parent = card) => {
        const button = add(label, async () => { await set(!value()); this.updateToggle(button, label, value()); }, parent);
        this.updateToggle(button, label, value());
        return button;
      };
      add(hud.close, back).className = "is-back";
      const language = add(hud.language, () => { this.toggleLanguage(); this.updateHud(); this.reloadDialogue?.(); this.settings("settings", this.ui.hud.language); });
      this.settingValue(language, hud.language, hud.languageName);
      toggle(hud.largeText, () => this.largeText, on => this.setTextSize(on));
      toggle(hud.autoAdvance, () => this.autoAdvance, on => this.setAutoAdvance(on));
      const media = document.createElement("div"); media.className = "settings-media"; card.append(media);
      toggle(hud.sound, soundOn, setSound, media);
      if (narrationAvailable(this.state.lang)) toggle(hud.narration, narrationOn, on => this.setVoice(on), media);
      if (fullscreenSupported()) toggle(hud.fullscreen, isFullscreen, setFullscreen, media).className = "fullscreen-toggle";
      add(hud.howTo, () => this.settings("howTo")); add(hud.credits, () => this.settings("credits"));
      add(hud.restart, () => this.settings("confirm"));
    }
    card.addEventListener("keydown", event => { if (event.key === "Escape") back(); });
    this.settingsMenu.replaceChildren(card); focus?.focus();
  }
  private setMenuOpen(open: boolean): void {
    this.settingsMenu.hidden = !open;
    this.village.menuOpen = open;
    for (const el of [this.overlay, this.hudTop, this.mapButton, this.notesButton, this.settingsButton, this.direction, this.routes]) {
      if (el) el.inert = open;
    }
    if (open) { clearTimeout(this.autoTimer); this.autoTimer = 0; }
    else { this.settingsMenu.onclick = null; this.resumeAuto(); }
    if (open || this.exploring) {
      this.controls.setActive(!open, this.state.lang);
      this.village.setEnabled(!open);
    }
  }
  private closeMenu(focus: HTMLElement | null): void {
    this.setMenuOpen(false);
    if (focus?.hidden) focus = this.overlay.querySelector(".panel.continue");
    focus?.focus();
  }
  private visitGoal(id: string): void {
    if (this.exploring && this.settingsMenu.hidden && this.targets.includes(id)) this.village.interactTarget(id);
  }
  private openMap(trigger = this.mapButton): void {
    if (!this.exploring || !this.settingsMenu.hidden) return;
    this.setMenuOpen(true);
    const copy = this.ui.map, close = () => this.closeMenu(trigger);
    const card = document.createElement("div"); card.className = "hud-menu-card map-card"; card.setAttribute("role", "dialog"); card.setAttribute("aria-modal", "true"); card.setAttribute("aria-label", copy.title);
    const side = document.createElement("div"); side.className = "map-side";
    const heading = document.createElement("h2"); heading.textContent = copy.title;
    const goal = document.createElement("p"); this.goal.childNodes.forEach(node => goal.append(node.cloneNode(true)));
    const done = document.createElement("button"); done.className = "is-back"; done.textContent = this.ui.hud.close; done.addEventListener("click", close);
    const markers = this.village.mapMarkers(this.targets), token = this.token;
    const visit = (id: string) => {
      if (this.settingsMenu.hidden || !card.isConnected || this.token !== token) return;
      close();
      this.visitGoal(id);
    };
    const single = this.targets.length === 1 && markers.targets.length === 1 ? this.targets[0] : undefined;
    const go = single ? () => visit(single) : undefined;
    side.append(heading, done, goal);
    if (go || this.routes) {
      const actions = document.createElement("div"); actions.className = "map-actions";
      const add = (name: string, action: () => void, place?: string) => {
        const button = document.createElement("button");
        button.textContent = name;
        if (place) {
          const home = document.createElement("span"); home.textContent = place; button.append(home);
        }
        button.addEventListener("click", action); actions.append(button);
      };
      if (go) add(copy.go, go);
      else for (const id of this.targets) {
        const index = "ABCD".indexOf(id), home = (["plaza", "bakery", "library", "smithy"] as const)[index]!;
        add(this.ui.npc[ids[index] as EndingNPC], () => visit(id), copy.zones[home]);
      }
      side.append(actions);
    }
    const chart = document.createElement("div"); chart.className = "map-chart";
    chart.append(renderVillageMap(markers, copy.title, copy.labels, go), mapLegend(copy.here, copy.target));
    card.append(chart, side);
    this.settingsMenu.replaceChildren(card);
    if (goal.scrollHeight > goal.clientHeight) goal.tabIndex = 0;
    this.settingsMenu.onclick = event => { if (event.target === this.settingsMenu) close(); };
    card.addEventListener("keydown", event => { if (event.key === "Escape") close(); });
    done.focus();
  }
  private updateHud(): void {
    document.documentElement.lang = this.state.lang;
    this.settingsButton.hidden = this.state.segment === "title" || this.state.segment === "result";
    this.settingsButton.setAttribute("aria-label", this.ui.hud.settings);
    this.mapButton.hidden = !this.exploring; this.mapButton.textContent = this.ui.map.open;
    if (this.notesButton) {
      this.notesButton.lang = this.state.lang;
      this.notesButton.title = this.ui.discoveries.title;
      this.notesButton.setAttribute("aria-label", this.notesButton.title);
    }
    this.hudTop.toggleAttribute("data-gate", this.state.segment === "gate");
    if (!this.exploring) this.direction.hidden = true;
    this.goal.hidden = !this.exploring;
    this.goal.disabled = !this.targets.length;
    this.goal.title = this.targets.length > 1 ? this.ui.map.open : this.ui.map.go;
    this.syncFragments(false);
    this.fragmentChip.hidden = !this.exploring;
    this.fragmentChip.textContent = this.fragmentText(this.fragmentNotice ? "fragmentFound" : "fragments", this.fragmentTotal());
    this.routes?.remove();
    this.routes = undefined;
    if (this.exploring && this.state.segment === "hub" && this.targets.length > 1) {
      const routes = this.routes = document.createElement("div");
      routes.className = "hud-routes";
      routes.inert = !this.settingsMenu.hidden;
      let loaded = 0;
      for (const id of this.targets) {
        const button = document.createElement("button");
        button.dataset.target = id;
        button.textContent = this.ui.npc[ids["ABCD".indexOf(id)] as EndingNPC];
        button.prepend(document.createElement("span"));
        const file = portraitFor(button.textContent, this.ui);
        if (file) {
          const face = portraitImage(file);
          // Add every face together so a late or missing image never singles out a route.
          face.onload = () => { if (++loaded === routes.children.length) routes.classList.add("with-faces"); };
          button.prepend(face);
        }
        button.addEventListener("click", () => this.visitGoal(id));
        routes.append(button);
      }
      this.direction.after(routes);
    }
    this.destination = undefined;
    let stage = "";
    if (this.routes) {
      this.goal.textContent = this.ui.map.choose;
    } else if (this.exploring && this.snapshot?.segment === "ep_moka") {
      const view = mokaView(this.snapshot), copy = translations(this.state.lang).moka;
      const key = view.objectiveKey.split(".").at(-1) as keyof typeof copy.objective;
      this.showErrandGoal(copy.objective[key], copy.items, view.basket === "player" ? "basket" : null);
      stage = this.showStage("moka", view.phase);
    } else if (this.exploring && this.snapshot && this.resident()) {
      const npc = this.resident()!, view = this.residentView(npc), copy = translations(this.state.lang).residents[npc];
      const carried = npc === "lumi" && view.carriedObjectId === "material" && view.choices[3]
        ? `material_${view.choices[3]}` : view.carriedObjectId;
      this.showErrandGoal(copy.objective[view.objectiveKey.split(".").at(-1)!] ?? "", copy.items, carried);
      stage = this.showStage(npc, view.phase);
    } else if (this.exploring) this.goal.textContent = this.ui.hud.goal[objectiveKey(this.state.segment, episodeStage(this.answered(this.state.segment)))];
    // The name keeps every visible line and adds what a press does.
    const lines = [...this.goal.childNodes].map(node => node.textContent);
    if (stage) lines.push(stage);
    if (!this.goal.disabled) lines.push(this.goal.title);
    this.goal.setAttribute("aria-label", lines.filter(Boolean).join(this.routes ? " " : ", "));
  }
  private showStage(npc: EndingNPC, phase: string): string {
    const stages = errandStages[npc], current = stages.findIndex(group => group.includes(phase));
    if (current < 0) return "";
    const row = document.createElement("span");
    row.className = "hud-stages";
    // shortcut: both translations start with the short label. Give it a key if a new locale changes that.
    row.dataset.label = this.ui.hud.errandStage.split(" ", 1)[0]!;
    row.setAttribute("aria-hidden", "true");
    stages.forEach((_, i) => {
      const dot = document.createElement("i");
      if (i <= current) dot.className = "reached";
      row.append(dot);
    });
    this.goal.append(row);
    return this.ui.hud.errandStage.replace("{n}", String(current + 1)).replace("{max}", String(stages.length));
  }
  private showErrandGoal(goal: string, items: Record<string, string>, carried: string | null): void {
    this.goal.textContent = goal;
    const destination = this.targets.length === 1 ? items[this.targets[0]!] : undefined;
    this.destination = destination;
    const line = (text: string) => {
      const detail = document.createElement("span"); detail.className = "moka-carry"; detail.textContent = text; this.goal.append(detail);
    };
    if (destination && !goal.toLowerCase().includes(destination.toLowerCase())) {
      // A third line puts the fragment count across the guardian's face on short screens.
      if (["A", "B", "C", "D"].includes(this.targets[0]!)) this.goal.textContent = `${destination} · ${goal}`;
      else line(destination);
    }
    if (carried && items[carried]) line(`${this.ui.carrying}: ${items[carried]}`);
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
    if (announce && seen?.playId === this.state.playId && count > seen.count) { this.flashNotice(this.fragmentText("fragmentFound", count), 2000, true); sfx.fragment(); }
  }
  private flashNotice(text: string, ms: number, fragment = false): void {
    this.clearNotice();
    this.fragmentNotice = fragment;
    if (fragment) {
      this.fragmentChip.className = "hud-fragments earned";
      this.fragmentChip.textContent = text;
    } else this.notice.textContent = text;
    this.noticeTimer = window.setTimeout(() => this.clearNotice(), ms);
  }
  private clearNotice(): void {
    clearTimeout(this.noticeTimer);
    if (this.fragmentNotice) {
      this.fragmentChip.className = "hud-fragments";
      this.fragmentChip.textContent = this.fragmentText("fragments", this.fragmentTotal());
      this.fragmentNotice = false;
    }
    this.notice.textContent = "";
  }
  private fragmentsReveal(): Promise<void> {
    this.panel("", []);
    const total = this.fragmentTotal(), root = document.createElement("button");
    root.className = "fragment-reveal";
    const dots = document.createElement("span"); dots.className = "fragment-dots"; dots.setAttribute("aria-hidden", "true");
    for (let index = 0; index < MAX_FRAGMENTS; index++) { const dot = document.createElement("span"); if (index < total) dot.className = "is-found"; dots.append(dot); }
    const label = document.createElement("span"), count = document.createElement("strong"), hint = document.createElement("small");
    this.reloadDialogue = () => {
      label.textContent = this.ui.hud.fragmentsGate;
      count.textContent = this.fragmentText("fragments", total);
      hint.textContent = this.ui.hud.fragmentsContinue;
    };
    this.reloadDialogue();
    root.append(label, dots, count, hint);
    this.overlay.append(root);
    root.focus({ preventScroll: true });
    return new Promise<void>(resolve => {
      const time = visibleClock(root);
      const done = () => {
        if (!root.isConnected) return;
        time.stop(); root.remove(); this.reloadDialogue = null; resolve();
      };
      time.after(3200, done);
      root.addEventListener("click", done);
    });
  }
  private updateDirection = (): string | undefined => {
    if (this.routes && !this.routes.inert) {
      for (const button of this.routes.children) {
        const route = button as HTMLButtonElement;
        route.style.setProperty("--bearing", `${this.village.targetBearing(route.dataset.target!)}rad`);
      }
    }
    const id = this.exploring && this.settingsMenu.hidden && this.targets.length === 1 ? this.targets[0] : undefined;
    const pos = id ? this.worldApi.targetScreenPos?.(id) : null;
    if (!id || !pos) { this.direction.hidden = true; return; }
    const rect = this.direction.parentElement!.getBoundingClientRect();
    const left = this.hudTop.getBoundingClientRect(), notice = this.notice.getBoundingClientRect();
    const right = (this.notesButton ?? this.mapButton).getBoundingClientRect();
    // Leave the marker alone in clear space. The margin absorbs the marker's 6px drift.
    const pad = this.direction.hidden ? 14 : 22;
    // The goal and the fragment counter rarely end at the same x. Leave their empty corner free.
    const covers = (el: HTMLElement) => {
      const box = el.getBoundingClientRect();
      return box.width > 0 && pos.x < box.right + pad && pos.y < box.bottom + pad;
    };
    const covered = (pos.x < left.right + pad && pos.y < left.bottom + pad && (covers(this.goal) || covers(this.fragmentChip)))
      || (pos.x > right.left - pad && pos.y < right.bottom + pad)
      || (pos.x > notice.left - pad && pos.x < notice.right + pad && pos.y < notice.bottom + pad);
    if (pos.onScreen && !covered && pos.y > rect.top + pad && pos.y < rect.bottom - pad && pos.x > rect.left + pad && pos.x < rect.right - pad) {
      this.direction.hidden = true; return;
    }
    const bottom = Math.max(left.bottom, notice.bottom, right.bottom);
    const point = directionPoint(pos.x - rect.left - rect.width / 2, pos.y - rect.top - rect.height / 2, rect.width, rect.height,
      bottom - rect.top, {
        left: left.right - rect.left, right: right.left - rect.left, top: left.top - rect.top, busy: !!notice.width,
        gate: id === "gate", centerY: pos.centerY === undefined ? undefined : pos.centerY - rect.top,
      });
    if (!point) { this.direction.hidden = true; return; }
    const format = point.format ?? "full";
    if (this.direction.hidden || this.direction.dataset.target !== id || this.direction.lang !== this.state.lang || this.direction.dataset.format !== format) {
      this.direction.lang = this.state.lang;
      const ui = this.ui;
      this.direction.dataset.target = id;
      this.direction.dataset.format = format;
      const label = this.destination ?? Object.values(ui.npc)[["A", "B", "C", "D"].indexOf(id)] ?? Object.values(ui.questNpc)[quests.indexOf(id)]
        ?? (id === "plaza" || id === "lake" ? ui.map.zones[id] : id === "gate" ? ui.map.goGate : ui.map.target);
      this.direction.replaceChildren(this.arrow, format === "short" && id === "gate" ? ui.map.labels.gate : label);
      const file = portraitFor(label, ui);
      if (file) {
        const face = portraitImage(file);
        face.onerror = () => face.remove();
        this.direction.append(face);
      }
      this.direction.setAttribute("aria-label", label);
      this.direction.title = label;
    }
    this.direction.style.left = `${point.left}px`;
    this.direction.style.top = `${point.top}px`;
    this.direction.style.setProperty("--bearing", `${this.village.targetBearing(id)}rad`);
    if (this.direction.hidden) this.direction.hidden = false;
    return id;
  };
  private panel(text: string, buttons: PanelAction[], kind: "dialogue" | "title" | "result" | "checking" | "saving" | "savingProgress" = "dialogue", speaker?: string, view?: MirrorView, portraitVariant?: string): void {
    this.boardLayout?.disconnect();
    this.activeBoard = undefined;
    stopNarration();
    if (this.fragmentNotice) this.clearNotice();
    const waiting = kind === "checking" || kind === "saving" || kind === "savingProgress" ? kind : null;
    if (waiting) kind = "dialogue";
    this.exploring = false; this.updateHud(); this.token++; const token = this.token; this.clearAuto(); this.controls.setActive(false, this.state.lang); this.village.setEnabled(false); this.choicesBox = null; this.confirmingErrand = false; this.worldApi.setChoicesTop?.(null, waiting === "saving"); this.overlay.replaceChildren(); if (this.overlay.dataset) delete this.overlay.dataset.scene; this.overlay.className = `overlay ${kind}`;
    this.village.setTitleView?.(kind === "title");
    if (kind === "dialogue" && !text && !buttons.length) {
      this.lastPortrait = null; this.portraitFrame = null;
      return;
    }
    const panel = document.createElement("div"); panel.className = "panel";
    const run = (action: () => void) => { if (token === this.token) { this.token++; action(); } };
    const button = ([label, action, itemId, mode]: PanelAction) => {
      const element = document.createElement("button");
      element.textContent = label;
      if (kind === "result" && itemId) element.dataset.action = itemId;
      else if (itemId) element.dataset.itemId = itemId;
      else element.dataset.action = label === this.ui.next ? "next" : "select";
      element.addEventListener("click", () => {
        if (mode !== "stay") run(action);
        else if (token === this.token) action();
      });
      return element;
    };
    if (kind === "title") {
      const [name, subtitle] = text.split("\n\n"); const heading = document.createElement("h1"); heading.textContent = name ?? ""; const p = document.createElement("p"); p.textContent = subtitle ?? ""; panel.append(heading, p);
      const controls = document.createElement("div"); controls.className = "title-controls";
      const local = document.createElement("div"); local.className = "title-local";
      const options = document.createElement("div"); options.className = "title-options";
      const serverDetail = document.createElement("small"), localDetail = document.createElement("small");
      serverDetail.id = "server-detail"; serverDetail.textContent = this.ui.title.serverDetail;
      localDetail.id = "local-detail"; localDetail.textContent = this.ui.title.localDetail;
      controls.append(serverDetail, local, localDetail, options);
      for (const entry of [...buttons].reverse()) {
        const [label] = entry, element = button(entry);
        if (label === this.ui.newLocal) element.dataset.action = "new-local";
        if (label === this.ui.title.tryLocal) element.dataset.action = "try-local";
        if (label === this.ui.title.start) { element.classList.add("is-primary"); element.setAttribute("aria-describedby", serverDetail.id); controls.prepend(element); }
        else if (label === this.ui.title.language) options.append(element);
        else { element.setAttribute("aria-describedby", localDetail.id); local.append(element); }
      }
      const size = document.createElement("button");
      const showSize = () => {
        size.textContent = this.ui.hud.textSizeGlyph + (this.largeText ? "−" : "+");
        size.setAttribute("aria-pressed", String(this.largeText));
      };
      size.setAttribute("aria-label", this.ui.hud.textSizeLabel);
      size.addEventListener("click", () => {
        this.setTextSize(!this.largeText);
        showSize();
      });
      showSize(); options.append(size);
      if (narrationAvailable(this.state.lang)) {
        const voice = document.createElement("button");
        const showVoice = () => this.updateToggle(voice, this.ui.hud.narration, narrationOn(), true);
        voice.addEventListener("click", () => { this.setVoice(!narrationOn()); showVoice(); });
        showVoice(); options.append(voice);
      }
      const guide = installGuideFor(currentDisplayEnv());
      if (guide) {
        const copy = this.ui.installGuide, open = document.createElement("button"); open.textContent = copy.button;
        open.setAttribute("aria-haspopup", "dialog");
        open.addEventListener("click", () => openInstallGuide(controls, open, { title: copy.button, steps: copy[guide], close: copy.close }));
        options.append(open);
      }
      this.overlay.append(panel, controls); return;
    }
    if (kind === "result" && view) { this.overlay.append(...renderMirror(view, buttons.map(button))); return; }
    const residentNames = Object.values(this.ui.npc), questNames = Object.values(this.ui.questNpc);
    // A colon inside a situation is punctuation. Only an actual cast name can introduce a line.
    const parts = text.match(/^([^:\n]+):\s*([\s\S]*)$/), tag = parts?.[1]?.trim();
    const match = tag && [...PLAYER_TAGS, "데미", "Demi", ...Object.values(this.ui.names), ...residentNames, ...questNames, ...quests, ..."ABCD"].includes(tag) ? parts : null;
    const p = document.createElement("p"); p.textContent = match ? match[2]! : text;
    // Translate the existing status without invalidating the request's panel token.
    if (waiting) this.reloadDialogue = () => { p.textContent = translations(this.state.lang).moka.status[waiting]; };
    const rawSpeaker = match?.[1]?.trim() ?? speaker;
    const isPlayer = !!rawSpeaker && (PLAYER_TAGS.includes(rawSpeaker) || rawSpeaker === this.ui.names.player);
    const speakerName = isPlayer ? this.playerName || this.ui.names.player : rawSpeaker === "데미" || rawSpeaker === "Demi" ? this.demiRevealed ? this.ui.names.demi : this.ui.names.dogUnknown : rawSpeaker;
    const residentIndex = !isPlayer && speakerName ? Math.max(residentNames.indexOf(speakerName), "ABCD".split("").indexOf(speakerName)) : -1;
    const questIndex = !isPlayer && speakerName ? Math.max(questNames.indexOf(speakerName), quests.indexOf(speakerName)) : -1;
    if (this.hubActive) this.village.focusSpeaker(residentIndex >= 0 ? "ABCD"[residentIndex]! : null, true);
    else if (residentIndex >= 0 || questIndex >= 0) this.worldApi.focusSpeaker?.(residentIndex >= 0 ? "ABCD"[residentIndex]! : quests[questIndex]!);
    let portrait: PortraitFile | null = null;
    if (speakerName && (match || residentIndex >= 0 || questIndex >= 0)) { const name = document.createElement("span"); name.className = "speaker"; name.textContent = residentNames[residentIndex] ?? questNames[questIndex] ?? speakerName; portrait = portraitFor(isPlayer ? this.ui.names.player : name.textContent, this.ui, portraitVariant); name.style.backgroundColor = ["var(--char-a)", "var(--char-b)", "var(--char-c)", "var(--char-d)"][residentIndex] ?? "var(--char-npc)"; if (residentIndex < 0) name.style.color = "var(--paper)"; panel.append(name); }
    else panel.classList.add("narration");
    panel.append(p);
    if (buttons.length === 1 && buttons[0]![0] === this.ui.next) { panel.classList.add("continue"); panel.dataset.action = "next"; panel.tabIndex = 0; panel.setAttribute("role", "button"); panel.addEventListener("click", () => run(buttons[0]![1])); panel.addEventListener("keydown", event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); if (!event.repeat) run(buttons[0]![1]); } }); const indicator = document.createElement("span"); indicator.className = "indicator"; indicator.textContent = "▼"; indicator.setAttribute("aria-hidden", "true"); const cue = document.createElement("span"); cue.className = "sr-only"; cue.textContent = `, ${this.ui.next}`; panel.append(cue, indicator); const advance = buttons[0]![1]; this.autoPending = { token, fire: () => run(advance), ms: this.autoDelay(p.textContent ?? text) }; }
    if (text) this.overlay.append(panel);
    this.resumeAuto();
    const hasChoices = buttons.length > 0 && !(buttons.length === 1 && buttons[0]![0] === this.ui.next);
    // Over a measured choice the face stays only in its own episode; elsewhere it could hint at an expected answer.
    const measuredId = hasChoices ? buttons.find(entry => entry[2])?.[2] : undefined;
    if (measuredId) { const measured = [...data.items, ...data.tiebreakers].find(candidate => candidate.id === measuredId); if (measured) portrait = measuredPortrait(portrait, "npc" in measured ? measured.npc : null); }
    // The speaker's face sits beside the dialogue. It pops in only when the speaker changes and stays still over choices.
    this.portraitFrame = portrait ? portraitElement(portrait, portrait !== this.lastPortrait && !hasChoices) : null;
    if (this.portraitFrame) { preloadPortraits(); this.overlay.append(this.portraitFrame); }
    this.lastPortrait = portrait;
    if (hasChoices) {
      this.confirmingErrand = buttons.length === 1 && !measuredId && buttons[0]![0] === this.ui.finishErrand;
      this.overlay.classList.add("has-choices");
      const choices = document.createElement("div");
      choices.className = buttons.length === 4 ? "choices four" : "choices";
      for (const entry of buttons) choices.append(button(entry));
      this.overlay.append(choices);
      this.choicesBox = choices;
    }
    this.fitDialogue();
  }
  private lastPortrait: PortraitFile | null = null;
  private portraitFrame: HTMLElement | null = null;
  /** Tells the camera where the choices box starts so the speaking pair stays above it. */
  private choicesBox: HTMLElement | null = null;
  private confirmingErrand = false;
  private fitDialogue(): void {
    const box = this.choicesBox;
    if (box?.isConnected) {
      const top = box.getBoundingClientRect().top;
      if (this.confirmingErrand) this.worldApi.setChoicesTop?.(top, false, "finish-errand");
      else this.worldApi.setChoicesTop?.(top);
    }
    const board = this.activeBoard?.board;
    if (board?.isConnected) this.village.setBoardTop?.(board.getBoundingClientRect().top);
    fitPortrait(this.portraitFrame, this.overlay);
    this.village.setSpeechTop?.(this.overlay.querySelector(".panel.continue")?.getBoundingClientRect().top);
  }
  private continuePanel(text: () => string, next = () => this.world(), speaker?: string): void {
    const done = () => { this.reloadDialogue = null; next(); };
    this.reloadDialogue = () => this.panel(text(), [[this.ui.next, done]], "dialogue", speaker);
    this.reloadDialogue();
  }
  private versionNotice(): void {
    this.reloadDialogue = () => this.versionNotice();
    const status = translations(this.state.lang).moka.status;
    this.panel(status.version, [[status.reload, () => location.reload()], [this.ui.hud.restart, () => this.restart()]]);
  }
  private applySnapshot(snapshot: PlaySnapshot): boolean {
    if (!contentVersionMatches(snapshot, __CONTENT_VERSION__)) { this.versionNotice(); return false; }
    this.snapshot = snapshot;
    this.state = { ...this.state, playId: snapshot.playId, log: snapshot.answers, completed: snapshot.completedEpisodes, segment: snapshot.segment };
    trackSegment(snapshot.segment, this.state.lang);
    this.village.setMokaView(mokaView(snapshot));
    this.worldApi.setLumiView(residentView(snapshot, "lumi")); this.worldApi.setEchoView(residentView(snapshot, "echo")); this.worldApi.setOrView(residentView(snapshot, "or"));
    return true;
  }
  private saveProblem(error: unknown, retry: () => void): void {
    const storage = error instanceof Error && (error.message === "pending_unavailable" || error.message === "dev_auth_storage_unavailable");
    const show = (confirm: boolean) => {
      this.reloadDialogue = () => show(confirm);
      const status = translations(this.state.lang).moka.status;
      const title: PanelAction = [this.ui.hud.restart, () => this.restart()];
      if (error instanceof PendingProblem && this.snapshot) {
        if (!confirm) this.panel(status[error.reason], [[status.tryAgain, retry], [status.useCurrent, () => show(true)], title]);
        else this.panel(status.confirmDiscard, [[this.ui.hud.cancel, () => show(false)], [status.discard, () => {
          try { error.discard(); }
          catch (failure) {
            if (!(failure instanceof Error && failure.message === "pending_mismatch")) { this.saveProblem(failure, retry); return; }
          }
          retry();
        }]]);
      } else if (error instanceof PlayApiError && error.status === 409 && error.code === "content_version_unavailable") {
        // Recheck the current play before resending anything queued under the old version.
        this.panel(status.versionUnavailable, [[status.tryAgain, () => { this.restart(); void this.startServer(); }], title]);
      } else if (error instanceof Error && error.message === "content_version_unavailable") this.versionNotice();
      else if (error instanceof ResponseValidationError) this.panel(status.invalidResponse, [title]);
      else if (storage) this.panel(status.storage, [[status.tryAgain, retry], title]);
      else this.panel(status.retry, [[status.reconnect, retry], title]);
    };
    show(false);
  }
  private async startServer(replayOf?: string, key = crypto.randomUUID()): Promise<void> {
    this.reloadDialogue = null;
    this.panel(translations(this.state.lang).moka.status.checking, [], "checking");
    const token = this.token;
    try {
      let snapshot: PlaySnapshot;
      try { snapshot = await loadCurrentPlay(); } catch (error) {
        if (!(error instanceof PlayApiError) || error.status !== 404 || error.code !== "play_not_found") throw error;
        snapshot = await createPlay(key);
      }
      // A stale results tab must not replace a newer play. Repeated starts share one key per ending.
      if (snapshot.playId === replayOf && snapshot.segment === "result") snapshot = await createPlay(replayOf);
      if (token !== this.token) return;
      if (!this.applySnapshot(snapshot)) return;
      const recovered = await recoverPending(snapshot);
      if (token !== this.token) return;
      if (recovered && !recovered.pendingCleared) throw new Error("pending_unavailable");
      if (recovered?.snapshot.playId === snapshot.playId) {
        snapshot = recovered.snapshot;
        if (!this.applySnapshot(snapshot)) return;
      }
      // A play exists before the first prompt. Only answers advance the opening.
      this.resumed = snapshot.answers.length > 0;
      this.lastWorldSegment = "";
      this.loadDisplay();
      if (snapshot.segment === "ep_moka") await this.village.resumeMoka();
      else if (snapshot.segment === "ep_lumi") await this.worldApi.resumeLumi();
      else if (snapshot.segment === "ep_echo") await this.worldApi.resumeEcho();
      else if (snapshot.segment === "ep_or") await this.worldApi.resumeOr();
      if (token !== this.token) return;
      if (recovered?.snapshot.playId === snapshot.playId && "conflict" in recovered) {
        this.continuePanel(() => translations(this.state.lang).moka.status.otherTab);
      } else this.world();
    } catch (error) {
      if (token !== this.token) return;
      this.saveProblem(error, () => void this.startServer(replayOf, key));
    }
  }
  private async command(command: Command, after: (result: CommandResult) => void, retry = false): Promise<void> {
    if (!this.snapshot) return;
    const board = this.activeBoard;
    if (board && (command.kind === "place" || command.kind === "place_piece")) {
      this.token++;
      this.reloadDialogue = () => board.refresh(translations(this.state.lang).moka.status.savingProgress);
      this.reloadDialogue();
    } else {
      this.reloadDialogue = null;
      const waiting = command.kind === "choice" ? "saving" : "savingProgress";
      this.panel(translations(this.state.lang).moka.status[waiting], [], waiting);
    }
    const token = this.token;
    const failed = (error: unknown) => {
      if (error instanceof PendingProblem || error instanceof PlayApiError && error.rejected) {
        // Only recovery from an authoritative snapshot may offer to discard a queued action.
        this.restart();
        void this.startServer();
      } else this.saveProblem(error, () => void this.command(command, after, true));
    };
    const apply = (result: CommandResult) => {
      if (token !== this.token) return;
      if (!result.pendingCleared) { failed(new Error("pending_unavailable")); return; }
      if (this.applySnapshot(result.snapshot)) after(result);
    };
    try {
      const record = retry ? loadPending() : null;
      if (!record) await confirmedCommand(this.snapshot, command, sendCommand, apply);
      else if (record.playId === this.snapshot.playId && record.pending.expectedRevision === this.snapshot.revision &&
        JSON.stringify(record.pending.command) === JSON.stringify(command)) {
        apply(await sendCommand(record.playId, record.pending));
      } else {
        // Another tab queued a different command. Resume from its receipt, without this action's callback.
        this.restart();
        await this.startServer();
      }
    } catch (error) {
      if (token !== this.token) return;
      if (error instanceof PlayApiError && error.status === 409 && error.snapshot && error.pendingKey) {
        if (!contentVersionMatches(error.snapshot, __CONTENT_VERSION__)) { this.versionNotice(); return; }
        try { clearPending(error.snapshot.playId, error.pendingKey); } catch (failure) { failed(failure); return; }
        if (this.applySnapshot(error.snapshot)) this.continuePanel(() => translations(this.state.lang).moka.status.otherTab, () => {
          // Discard the interrupted dialogue before resuming the other tab's segment.
          this.restart();
          void this.startServer();
        });
        return;
      }
      failed(error);
    }
  }
  private async startLocal(): Promise<void> {
    if (!await this.saveLocal({ lang: this.state.lang, playId: this.newId(), log: [], completed: [], segment: "prologue" })) return;
    this.snapshot = null; this.clearViews();
    this.resumed = false; this.lastWorldSegment = ""; this.playerName = ""; this.demiRevealed = false;
    this.continuePanel(() => this.ui.localExperience);
  }
  private title(replayOf?: string): void {
    this.worldApi.focusSpeaker?.(null); this.state.segment = "title";
    const buttons: PanelAction[] = [[this.ui.title.language, () => { this.toggleLanguage(); this.title(replayOf); }], [this.ui.title.start, () => void this.startServer(replayOf)]];
    const saved = this.readLocal();
    if (this.localVersion !== null) {
      buttons.push([this.ui.newLocal, () => this.settings("newLocal"), undefined, "stay"]);
      if (saved) buttons.push([this.ui.continueLocal, () => {
        const latest = this.readLocal();
        if (!latest) { this.localNotice(); return; }
        this.snapshot = null; this.clearViews();
        this.state = { ...latest, lang: this.state.lang };
        this.resumed = latest.log.length > 0; this.lastWorldSegment = ""; this.loadDisplay();
        this.continuePanel(() => this.ui.localExperience);
      }]);
    } else buttons.push([this.ui.title.tryLocal, () => void this.startLocal()]);
    const subtitle = !saved && this.localVersion !== null ? this.ui.localUnreadable : this.ui.title.subtitle;
    this.panel(`${this.ui.title.name}\n\n${subtitle}`, buttons, "title");
  }
  private world(): void {
    // Both keep what is already loaded, so this only retries a download that failed.
    void preloadFoley(); preloadNarration(this.state.lang);
    const segment = this.state.segment;
    if (segment !== "hub") this.lastWorldSegment = segment;
    if (segment === "result" || segment === "confession") { void this.ending(); return; }
    if (segment === "prologue") { if (!this.openingActive) void this.opening(); return; }
    if (segment === "ep_moka" && this.snapshot) {
      const view = mokaView(this.snapshot);
      this.village.setMokaView(view); this.showWorld(view.activeTargetIds, view.basket === "player"); return;
    }
    if (this.snapshot && this.resident()) {
      const view = this.residentView(this.resident()!);
      this.showWorld(view.activeTargetIds, !!view.carriedObjectId); return;
    }
    if (segment.startsWith("ep_")) {
      const index = ids.indexOf(segment.slice(3)); const stage = episodeStage(this.answered(segment));
      if (stage === "done") { this.village.setDemiMode("follow"); this.finish(); return; }
      this.showWorld([stage === "quest" ? quests[index]! : "ABCD"[index]!]); return;
    }
    if (segment.startsWith("interlude_")) { this.showWorld(["lake"]); return; }
    if (segment === "festival") { this.showWorld(["plaza"]); return; }
    if (segment === "gate") { this.showWorld(["gate"]); return; }
    this.state.segment = "hub";
    if (this.lastWorldSegment !== "hub" && !this.hubActive) { this.lastWorldSegment = "hub"; this.hubActive = true; this.village.setStoryScene("hub"); void this.hub(); return; }
    this.showWorld(ids.flatMap((id, index) => this.state.completed.includes(id) ? [] : ["ABCD"[index]!]));
  }
  private displayKey(): string { return `abraxas-display-${this.state.playId}`; }
  private display(): DisplayState {
    const display: DisplayState = {};
    try {
      const stored = JSON.parse(localStorage.getItem(this.displayKey()) || "{}");
      if (typeof stored?.name === "string") display.name = validName(stored.name) ?? undefined;
      if ([2, 3, 4].includes(stored?.demiCard)) display.demiCard = stored.demiCard;
      for (const key of ["introSeen", "hubSeen", "demiRevealed"] as const) {
        if (typeof stored?.[key] === "boolean") display[key] = stored[key];
      }
    } catch { /* A missing display preference must not block the play. */ }
    return display;
  }
  private saveDisplay(value: DisplayState): void { try { localStorage.setItem(this.displayKey(), JSON.stringify({ ...this.display(), ...value })); } catch { /* Display state can be replayed. */ } }
  private loadDisplay(): void {
    const display = this.display();
    this.playerName = display.name ?? "";
    this.demiRevealed = display.demiRevealed ?? false;
  }
  private narrative(file: string, knot: string, choice = false, onCard?: (beat: number) => void): Promise<void> {
    return new Promise(resolve => {
      if (choice) this.openingDone = () => { this.reloadDialogue = null; resolve(); };
      void this.playKnot(file, knot, resolve, choice, undefined, onCard);
    });
  }
  private playKnot(file: string, knot: string, after: (arrival?: Promise<void>) => void, choice = false, finalLabel?: () => string, onCard?: (beat: number) => void): Promise<void> {
    // Keep settings from re-enabling movement in a staged shot while Ink or fonts are pending.
    if (this.exploring) this.panel("", []);
    // Count dismissed cards, not raw Ink lines or choices. A language change keeps the current card open.
    let dismissed = knot === "demi_reveal" && this.state.segment === "confession" ? (this.display().demiCard ?? 1) - 1 : 0;
    const shell = knot === "ending_shell" ? ["rise", "lit", "lit", "crack", "open", "scatter"]
      : knot === "ending_cards" ? ["mirrors", "mirrors"] : undefined;
    let shown = 0, arrival: Promise<void> | undefined;
    const done = () => {
      if (knot === "or_completed") this.village.showFirstBell(0);
      if (knot === "demi_reveal") this.village.showDemiLight(0);
      this.reloadDialogue = null;
      after(arrival);
    };
    const play = async () => {
      const token = ++this.token;
      this.reloadDialogue = play;
      try {
        if (knot === "festival_outro" || (shown === 2 && knot.startsWith("festival_companion_"))) this.village.finishCompanionWalk();
        const response = await fetch(`./ink/${this.state.lang}/${file}.json`);
        if (!response.ok) throw new Error("ink_unavailable");
        const { Story } = await import("inkjs");
        const content = await response.text(); await loadDialogueFonts(content);
        if (token !== this.token) return;
        const story = new Story(content);
        if (!choice && file.startsWith("ep_") && !story.KnotContainerWithName(knot)) { done(); return; }
        // The first festival prompt ends the intro. Use the current locale even on a direct resume.
        let prompt = "";
        if (knot === "festival_01") {
          story.ChoosePathString("festival_intro");
          while (story.canContinue) prompt = (story.Continue() ?? "").trim() || prompt;
        }
        story.ChoosePathString(knot);
        if (choice) {
          for (let i = 0; i < dismissed && story.canContinue;) if (story.Continue()?.trim()) i++;
          this.story = story; this.lastLine = prompt;
          this.advance(() => dismissed++);
          return;
        }
        let beat = 0;
        const next = () => {
          while (story.canContinue) {
            let line = (story.Continue() ?? "").trim();
            if (!line) continue;
            if (knot === "festival_intro" && !story.canContinue) break;
            beat++;
            // The wisp's short consecutive sentences share a card in both languages.
            if (story.canContinue && (knot === "postman_name" || (beat === 2 && (knot === "postman_intro" || knot === "postman_named")))) {
              line += " " + (story.Continue() ?? "").trim().replace(/^[^:]+:\s*/, "");
            }
            if (beat <= dismissed) continue;
            if (knot === "interlude_1_outro") this.village.showCrossing(beat === 1);
            if (knot.endsWith("_completed")) this.village.frameFarewell(beat);
            if (knot === "festival_outro" && beat === 3) this.village.lookAtGate();
            if (knot === "demi_follow" && beat === 3) arrival ??= this.village.walkOpening("wisp");
            if (knot === "postman_named" && beat === 2) arrival ??= this.village.walkOpening("fork");
            const portrait = story.currentTags?.find(tag => tag.startsWith("portrait:"))?.slice(9).trim();
            const button: PanelAction = finalLabel && !story.canContinue ? [finalLabel(), done] : [this.ui.next, () => { dismissed++; next(); }];
            this.panel(line, [button], "dialogue", undefined, undefined, portrait);
            // A retry panel holds the actors still until the new line replaces its action button.
            if (knot === "echo_reading") this.village.showReadingLight(beat === 2);
            if (knot === "or_completed") this.village.showFirstBell(beat);
            if (knot === "demi_reveal") this.village.showDemiLight(beat, this.ui.names.demi);
            const phase = shell?.[beat - 1];
            if (phase) {
              const egg = document.createElement("div");
              const enter = beat > shown && phase !== shell?.[beat - 2];
              egg.className = `ending-egg ${phase}${enter ? " enter" : ""}`;
              egg.setAttribute("aria-hidden", "true");
              egg.append(document.createElement("span"));
              for (let i = 0; i < 3; i++) egg.append(document.createElement("i"));
              this.overlay.prepend(egg);
            }
            if (beat > shown) { shown = beat; onCard?.(beat); }
            return;
          }
          done();
        };
        next();
      } catch {
        if (token !== this.token) return;
        const copy = translations(this.state.lang), npc = this.resident(file);
        const status = npc ? copy.residents[npc].status : copy.moka.status;
        this.panel(status.contentUnavailable, [[status.tryAgain, play]]);
      }
    };
    return play();
  }
  private nameInput(): Promise<void> {
    this.panel(this.ui.nameInput.prompt, []);
    const panel = this.overlay.querySelector(".panel")!;
    const form = document.createElement("form"), label = document.createElement("label"), input = document.createElement("input"), error = document.createElement("p"), confirm = document.createElement("button"), skip = document.createElement("button");
    const prompt = panel.querySelector("p")!, caption = document.createTextNode("");
    input.name = "name"; input.autocomplete = "off"; label.append(caption, input); error.setAttribute("role", "alert");
    confirm.type = "submit"; confirm.dataset.action = "name-confirm"; skip.type = "button"; skip.dataset.action = "name-skip";
    this.reloadDialogue = () => {
      const copy = this.ui.nameInput;
      prompt.textContent = copy.prompt; caption.data = copy.label;
      confirm.textContent = copy.confirm; skip.textContent = copy.skip;
      if (error.textContent) error.textContent = copy.error;
    };
    this.reloadDialogue();
    form.append(label, error, confirm, skip); panel.append(form); input.focus();
    return new Promise(resolve => {
      const finish = (value: string) => { const name = validName(value); if (name === null) { error.textContent = this.ui.nameInput.error; return; } this.reloadDialogue = null; this.playerName = name; this.saveDisplay({ name }); resolve(); };
      form.addEventListener("submit", event => { event.preventDefault(); finish(input.value); }); skip.addEventListener("click", () => finish(""));
    });
  }
  private async opening(): Promise<void> {
    this.openingActive = true; this.loadDisplay();
    if (this.resumed && this.display().name === undefined) await this.nameInput();
    let restore = this.resumed || this.state.log.length > 0;
    let watched = false;
    const ask = async (id: string) => {
      if (this.state.log.some(answer => answer.id === id)) return;
      if (this.resumed || id === "prologue_03") this.overlay.replaceChildren();
      await this.village.walkOpening(id === "prologue_01" ? "wisp" : id === "prologue_02" ? "fork" : "slate", restore);
      this.village.setDemiMode("sit");
      restore = false;
      await this.question("prologue", id, id);
    };
    await openingSequence({
      intent: async () => { if (this.display().introSeen) return; this.panel("", []); await showIntent(this.overlay, this.ui.intent); },
      howToChoose: () => new Promise<void>(resolve => this.continuePanel(() => this.ui.howTo.choose, resolve)),
      prelude: async () => {
        if (this.display().introSeen) return;
        this.panel("", []);
        watched = await playPrelude(this.overlay, this.state.lang, { ...this.ui.cinematic, sound: this.ui.hud.sound }) === "ended";
        this.saveDisplay({ introSeen: true });
      },
      scene: scene => this.village.setStoryScene(scene), mode: mode => this.village.setDemiMode(mode),
      knot: knot => this.narrative("prologue", knot, false, beat => {
        if (watched && knot === "demi_follow" && beat === 1) void this.narrate("awakening");
      }), name: () => this.nameInput(),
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
  private async companion(): Promise<NonNullable<Save["festivalCompanion"]>> {
    const npc = await this.selectEnding(() => "", ["lumi", "moka", "echo", "or"] as const, id => this.ui.festival.companion[id], "companion");
    return new Promise(resolve => {
      if (this.snapshot) void this.command({ kind: "festival_companion", npcId: npc }, () => resolve(npc));
      else void this.saveLocal({ ...this.state, festivalCompanion: npc }).then(saved => { if (saved) resolve(npc); });
    });
  }
  private async lateScene(): Promise<void> {
    const segment = this.state.segment;
    this.village.setStoryScene(segment.startsWith("interlude_") ? "interlude" : segment === "festival" ? "festival" : "gate");
    this.village.setDemiMode(segment === "gate" ? "gate" : "sit");
    if (segment === "interlude_1") void this.village.prepareCrossing();
    if (segment === "gate") {
      await this.fragmentsReveal();
      this.village.lightGate("gather", this.fragmentTotal());
    }
    const items = segment === "gate" ? data.tiebreakers : data.items.filter(item => item.segment === segment);
    const pending = items.filter(item => !this.state.log.some(answer => answer.id === item.id));
    if (segment !== "festival" || pending.length === items.length) await this.narrative(segment, `${segment}_intro`, false, beat => {
      if (segment !== "gate") return;
      if (beat === 1) sfx.gateResonance();
      if (beat === 2) void this.narrate("threshold");
    });
    if (segment === "gate") this.village.lightGate("hold", this.fragmentTotal());
    for (const item of pending) {
      if (segment === "festival" && item.id === "festival_05") {
        const fresh = pending.some(entry => entry.id === "festival_04");
        await this.narrative(segment, "festival_lights", false, beat => {
          if (fresh && beat === 1) this.village.setFestivalLights(true);
        });
        if (fresh) this.village.setFestivalLights(false);
      }
      await this.question(segment, item.id, item.id);
    }
    if (segment === "festival") {
      const saved = this.snapshot?.festivalCompanion ?? this.state.festivalCompanion;
      if (!saved) await this.narrative(segment, "festival_companion_intro");
      const npc = saved ?? await this.companion();
      await this.narrative(segment, `festival_companion_${npc}`, false, beat => {
        if (beat === 2) this.village.walkWith("ABCD"[ids.indexOf(npc)]!, !!saved);
      });
    }
    if (segment === "gate") this.village.lightGate("release", this.fragmentTotal());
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
  private showWorld(available: string[], carrying = false): void {
    this.boardLayout?.disconnect();
    this.activeBoard = undefined;
    if (!this.notesButton) {
      this.notesButton = discoveryButton(() => this.discoveries, reading => {
        // A panel can open while the notebook is up; closing it must not wake the world underneath.
        const active = !reading && this.exploring;
        this.controls.setActive(active, this.state.lang);
        this.village.setEnabled(active);
      });
      this.mapButton.after(this.notesButton);
    }
    this.reloadDialogue = null; this.village.setDemiMode("follow"); this.worldApi.focusSpeaker?.(null); this.exploring = true; this.targets = guideTargets(available, carrying); this.updateHud(); this.syncFragments(true); this.token++; this.overlay.replaceChildren(); showMoveHint(this.overlay, [this.ui.howTo[moveHintKey()], this.ui.howTo.examine]); this.controls.setActive(true, this.state.lang); this.village.setAvailable(available, this.targets.length === 1 ? this.targets[0]! : null); this.village.setEnabled(true);
  }
  private answered(segment: string): number { return data.items.filter(item => item.segment === segment && this.state.log.some(entry => entry.id === item.id)).length; }
  private interact(id: string): void {
    if (id.startsWith("examine:")) {
      const key = id.slice(8), lines = translations(this.state.lang).examine[key];
      if (lines?.length) {
        const line = Math.floor(Math.random() * lines.length), found = this.discoveries.record(key, line);
        this.continuePanel(() => translations(this.state.lang).examine[key]?.[line] ?? lines[line]!, () => {
          this.worldApi.focusSpeaker?.(null); this.exploring = true; if (this.goal) this.updateHud();
          this.controls.setActive(true, this.state.lang); this.village.setEnabled(true); this.overlay.replaceChildren();
        });
        const panel = this.overlay.querySelector<HTMLElement>(".continue");
        if (panel && found) {
          const copy = this.ui.discoveries;
          showDiscovery(this.overlay, copy.found.replace("{name}", copy.names[found]));
        }
        panel?.focus();
      }
      return;
    }
    if (this.snapshot?.segment === "ep_moka") { this.interactMoka(id); return; }
    if (this.snapshot && this.resident()) { this.interactResident(this.resident()!, id); return; }
    this.worldApi.focusSpeaker?.(id);
    const segment = this.state.segment;
    const npcId = ids["ABCD".split("").indexOf(id)] as EndingNPC | undefined;
    if (npcId && this.state.completed.includes(npcId)) {
      if (segment === "hub" || segment.startsWith("interlude_")) {
        this.continuePanel(() => this.ui.revisit[npcId], undefined, id);
        return;
      }
      if (segment === "gate" && !data.tiebreakers.some(item => this.state.log.some(entry => entry.id === item.id))) {
        this.continuePanel(() => this.ui.farewell[npcId], undefined, id);
        return;
      }
    }
    if (segment === "hub" && npcId) {
      if (this.snapshot) void this.command({ kind: "open_episode", npcId }, () => {
        playMotif(npcId, "arrive");
        if (npcId === "moka") void this.openMoka(); else this.interactResident(npcId, id);
      });
      else { playMotif(npcId, "arrive"); void this.open(`ep_${npcId}`); }
      return;
    }
    else if (segment.startsWith("ep_")) { const index = ids.indexOf(segment.slice(3)); const stage = episodeStage(this.answered(segment)); if (id === (stage === "quest" ? quests[index] : "ABCD"[index])) { void this.open(segment); return; } }
    else if ((segment.startsWith("interlude_") && id === "lake") || (segment === "festival" && id === "plaza") || (segment === "gate" && id === "gate")) { void this.lateScene(); return; }
    this.continuePanel(() => this.ui.idle, undefined, id);
  }
  private async open(segment: string): Promise<void> {
    if (segment.startsWith("ep_") && !this.snapshot) {
      this.exploring = false; this.controls.setActive(false, this.state.lang); this.village.setEnabled(false);
      if (segment !== this.state.segment && !await this.saveLocal({ ...this.state, segment })) return;
      this.village.setDemiMode("sit");
      const answered = this.answered(segment), limit = answered < 3 ? 3 : answered < 5 ? 5 : 6;
      const npc = segment.slice(3), mokaKnots = ["moka_meet", "moka_reservation", "moka_choose_display", "moka_share", "moka_order", "moka_feedback"];
      const items = data.items.filter(item => item.segment === segment);
      for (let i = answered; i < limit; i++) await this.question(segment, npc === "moka" ? mokaKnots[i]! : `${npc}_choose_0${i + 1}`, items[i]!.id);
      this.world(); return;
    }
    const continuing = segment === this.state.segment && this.story !== null;
    this.controls.setActive(false, this.state.lang); this.village.setEnabled(false); this.state.segment = segment; if (!continuing) { this.story = null; this.lastLine = ""; } const token = ++this.token;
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
    this.village.setDemiMode("sit");
    return this.playKnot("ep_moka", knot, () => this.world(), true);
  }
  private mokaNarrative(knot: string, after: () => void, finalLabel?: () => string): Promise<void> {
    this.village.setDemiMode("sit");
    return this.playKnot("ep_moka", knot, after, false, finalLabel);
  }
  private resident(segment: string = this.state.segment): Resident | null { const id = segment.slice(3); return segment.startsWith("ep_") && (id === "lumi" || id === "echo" || id === "or") ? id : null; }
  private residentView(npc: Resident) { return residentView(this.snapshot!, npc); }
  private residentNarrative(npc: Resident, knot: string, after: () => void, choice = false, finalLabel?: () => string): Promise<void> {
    this.village.setDemiMode("sit");
    return this.playKnot(`ep_${npc}`, knot, after, choice, finalLabel);
  }
  private interactResident(npc: Resident, id: string): void {
    const snapshot = this.snapshot, view = snapshot && residentView(snapshot, npc);
    if (!snapshot || !view?.activeTargetIds.includes(id)) { this.world(); return; }
    const phase = snapshot[npc].phase;
    if (phase.startsWith("choose_")) { void this.residentNarrative(npc, `${npc}_${phase}`, () => this.world(), true); return; }
    if (phase === "arrange" || phase === "gears") { void this.residentNarrative(npc, `${npc}_${phase}`, () => this.residentsBoard(npc)); return; }
    if (phase === "lantern_link") {
      const send = () => void this.command({ kind: "act", targetId: id }, () => this.world());
      const show = (hint = false) => {
        const copy = translations(this.state.lang).residents[npc];
        this.reloadDialogue = () => show(hint);
        const actions: PanelAction[] = [[this.ui.linkLantern, send]];
        if (!hint) actions.push([copy.puzzle.hint, () => show(true)]);
        actions.push([copy.puzzle.linkAuto, send], [copy.puzzle.close, () => this.world()]);
        this.panel(hint ? copy.puzzle.linkHint : copy.objective.lantern_link ?? "", actions);
      };
      void this.residentNarrative(npc, `${npc}_${phase}`, show);
      return;
    }
    const command = residentCommand(snapshot, npc, id);
    if (!command) { this.world(); return; }
    if (id === `${npc}-rest`) { void this.command(command, () => this.world()); return; }
    const pick = npc === "or" && phase === "report" ? view.choices[5] : view.branchPick;
    const branch = npc === "lumi" ? view.branched : npc === "or" && ["find_sand", "review", "finish"].includes(phase);
    const finished = () => {
      if (command.kind === "complete") {
        playMotif(npc, "ritualDone");
        void this.residentNarrative(npc, `${npc}_completed`, () => this.continuePanel(() => this.ui.hud.resonanceChime));
      } else if (branch && pick) {
        const keepProp = npc === "lumi" && ["table", "card", "welcome"].includes(phase) || npc === "or" && phase === "review";
        const release = keepProp ? this.village.holdResidentWork(id) : undefined;
        void this.residentNarrative(npc, `${npc}_${phase}_${pick}`, () => { release?.(); this.world(); });
      } else this.world();
    };
    const send = () => void this.command(command, finished);
    if (command.kind === "complete") void this.residentNarrative(npc, npc === "or" ? `or_report_${pick}` : `${npc}_report`, send, false, () => this.ui.finishErrand);
    else if (branch) send();
    else {
      const release = npc === "or" && phase === "assistant" ? this.village.holdResidentWork(id) : undefined;
      void this.residentNarrative(npc, `${npc}_${phase}`, () => { release?.(); send(); });
    }
  }
  private showBoard(view: ReturnType<typeof minigameBoard>): void {
    this.panel("", []);
    this.activeBoard = view; this.reloadDialogue = view.refresh;
    this.overlay.append(view.board); focusMinigame(view.board);
    this.boardLayout?.observe(view.board);
    this.fitDialogue();
  }
  private residentsBoard(npc: Resident): void {
    if (!this.snapshot) return;
    const phase = this.snapshot[npc].phase;
    const board = residentBoard(npc, this.snapshot[npc].placements, () => translations(this.state.lang).residents[npc], commands => this.sendChain(commands, () => this.snapshot?.[npc].phase === phase ? this.residentsBoard(npc) : this.world()), () => this.world(), this.snapshot.answers);
    this.showBoard(board);
  }
  private interactMoka(id: string): void {
    if (!this.snapshot || !mokaView(this.snapshot).activeTargetIds.includes(id)) { this.world(); return; }
    const phase = this.snapshot.moka.phase;
    if (["choose_route", "reservation", "choose_display", "share", "order", "feedback"].includes(phase)) { void this.openMoka(); return; }
    if (phase === "arrange") { void this.mokaNarrative("moka_arrange", () => this.board()); return; }
    if (phase === "report") { void this.mokaNarrative("moka_report", () => void this.command({ kind: "complete", targetId: "B" }, () => { playMotif("moka", "ritualDone"); void this.mokaNarrative("moka_completed", () => this.continuePanel(() => this.ui.hud.resonanceChime)); }), () => this.ui.finishErrand); return; }
    let command: Command;
    if (phase === "deliver") command = { kind: id === "moka-rest" ? (this.snapshot.moka.basket === "player" ? "set_down" : "pickup") : "deliver", targetId: id };
    else command = { kind: "act", targetId: id };
    void this.command(command, () => { if (command.kind === "deliver") void this.mokaNarrative("moka_delivered", () => this.world()); else this.world(); });
  }
  // Moka's errand minigame: bake each round's bread by stopping the oven needle in the golden band.
  private board(): void {
    if (!this.snapshot || this.snapshot.moka.phase !== "arrange") { this.world(); return; }
    const placements = this.snapshot.moka.placements;
    const { round, size } = roundPlan(Object.keys(quest.slots).length, Object.values(placements).filter(Boolean).length, MINIGAME_ROUNDS);
    const pairs = nextPlacements(quest.bread, quest.slots, placements, size);
    const variant = pairs[0] ? quest.slots[pairs[0][1] as SlotId] as "walnut" | "roll" | "flower" : undefined;
    const after = () => this.snapshot?.moka.phase === "arrange" ? this.board() : this.world();
    const board = minigameBoard({ kind: "oven", index: round, rounds: MINIGAME_ROUNDS, variant }, () => translations(this.state.lang).moka, { onAuto: () => void this.command({ kind: "auto_arrange" }, () => this.world()), onClose: () => this.world() }, () => this.sendChain(pairs.map(([breadId, slotId]) => ({ kind: "place", breadId: breadId as BreadId, slotId: slotId as SlotId })), after), "moka-board");
    this.showBoard(board);
  }
  // Sends commands one after another, then runs `after` once the last is saved.
  private sendChain(commands: Command[], after: () => void): void {
    const [first, ...rest] = commands;
    if (!first) {
      if (!this.activeBoard) { after(); return; }
      this.reloadDialogue = this.activeBoard.refresh;
      this.activeBoard.confirm(after);
      return;
    }
    void this.command(first, () => this.sendChain(rest, after));
  }
  private advance(onNext?: () => void): void {
    const segment = this.state.segment;
    if (!this.openingDone && !this.snapshot && segment.startsWith("ep_") && segment !== "ep_moka" && this.episodeLimit < 6 && this.answered(segment) >= this.episodeLimit) { this.world(); return; }
    if (this.story) {
      try {
        while (this.story.canContinue) {
          const line = (this.story.Continue() ?? "").trim();
          if (!line) continue;
          this.lastLine = line;
          if (this.story.currentChoices.length) break;
          this.panel(line, [[this.ui.next, () => { onNext?.(); this.advance(onNext); }]]); return;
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
  private async choose(item: Item, pick: string, proceed = () => {}): Promise<void> {
    if (pick !== "a" && pick !== "b") return;
    const playId = this.state.playId;
    const scene = item.axis !== "E" && this.village?.choiceScene?.();
    const confirmed = () => {
      if (scene && this.state.playId === playId) keepMoment(playId, item.id, pick, scene);
      proceed();
    };
    const showReaction = (kind: "empathy" | "thinking") => {
      this.reloadDialogue = () => showReaction(kind);
      const reaction = translations(this.state.lang).dialogue.reactions[item.id]!;
      const name = reaction.speaker === "player" ? this.ui.names.player : this.ui.npc[reaction.speaker as keyof typeof this.ui.npc];
      const line = reaction[kind];
      const material = item.id === "lumi_04" && this.snapshot?.lumi.objects.material === "player"
        ? this.residentView("lumi").choices[3] : undefined;
      const prefix = material ? this.ui.lumiMaterial[material] + " " : "";
      this.panel(`${name}: ${prefix}${typeof line === "string" ? line : line[pick]}`, [[this.ui.next, () => { this.reloadDialogue = null; this.state.segment.startsWith("ep_") && this.snapshot ? this.world() : this.advance(); }]]);
      const step = ["prologue_01", "prologue_02", "prologue_03"].indexOf(item.id);
      if (step >= 0 && this.portraitFrame) {
        // All six recollections use one URL so asset requests never identify a choice.
        const slate = document.createElement("span");
        slate.className = "memory-slate"; slate.setAttribute("aria-hidden", "true");
        slate.style.backgroundImage = `url("${assetUrl("assets/abraxas/ui/first-memory.svg")}")`;
        slate.style.backgroundPosition = `${(step * 2 + (pick === "b" ? 1 : 0)) * 20}% 0`;
        this.portraitFrame.after(slate);
      }
    };
    if (this.snapshot) {
      void this.command({ kind: "choice", itemId: item.id, pick }, result => { confirmed(); showReaction(item.npc ? result.receipt.reaction ?? "thinking" : "thinking"); }); return;
    }
    const entry = { id: item.id, pick }; const match = item.npc ? npcMatches(this.state, data, entry) : false;
    if (!await this.saveLocal({ ...this.state, log: [...this.state.log, entry] })) return;
    confirmed(); showReaction(match ? "empathy" : "thinking");
  }
  private async finish(): Promise<void> {
    if (this.snapshot) { void this.command({ kind: "finish_segment" }, () => this.world()); return; }
    const { segment, completed } = this.state;
    const done = segment.startsWith("ep_") && !completed.includes(segment.slice(3)) ? [...completed, segment.slice(3)] : completed;
    if (await this.saveLocal({ ...this.state, completed: done, segment: nextSegment(segment, done.length) })) this.world();
  }
  private selectEnding<T extends string>(prompt: () => string, values: readonly T[], label: (value: T) => string, action: string): Promise<T> {
    return new Promise(resolve => {
      const select = (value: T) => { this.reloadDialogue = null; resolve(value); };
      this.reloadDialogue = () => {
        this.panel(prompt(), values.map(value => [label(value), () => select(value), `${action}-${value}`]));
        this.overlay.querySelectorAll<HTMLElement>(`[data-item-id^='${action}-']`).forEach(button => { button.dataset.action = button.dataset.itemId; delete button.dataset.itemId; });
      };
      this.reloadDialogue();
    });
  }
  private confirmedInput(): Input {
    return this.snapshot ? { playId: this.snapshot.playId, log: this.snapshot.answers } : { playId: this.state.playId, log: this.state.log };
  }
  private async lastWalk(): Promise<void> {
    const changes = npcChanges(this.confirmedInput(), data);
    await this.narrative("last_walk", "walk_intro");
    for (const id of ids) await this.narrative("last_walk", walkKnot(id, changes[id]!));
  }
  private async ending(): Promise<void> {
    this.village.setStoryScene("confession"); this.village.setDemiMode("sit");
    if (!this.demiRevealed) {
      await this.narrative("confession", "demi_reveal", false, beat => {
        if (beat < 2) return;
        this.demiRevealed = true;
        if (this.state.segment === "confession") this.saveDisplay({ demiCard: beat });
      });
      this.saveDisplay({ demiRevealed: true, demiCard: undefined });
    }
    let confession = this.snapshot?.confession ?? this.state.confession;
    if (!confession) {
      await this.lastWalk();
      await this.narrative("confession", "confession_intro");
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
        if (!await this.saveLocal({ ...this.state, confession, segment: "result" })) return;
      }
    }
    if (!confession) return;
    await this.narrative("confession", `confession_${confession.npcId}_${confession.outcome}`);
    await this.narrative("ending", "ending_shell");
    await this.narrative("ending", "ending_cards", false, beat => {
      if (beat === 1) void this.narrate("mirrors");
    });
    this.result(0);
  }
  private result(card = 0): void {
    const confession = this.snapshot?.confession ?? this.state.confession;
    if (!confession) return;
    const local = this.snapshot ? null : score({ ...this.state, completedErrands: this.state.completed }, data);
    const localPartner = local ? resonantPartner(local.s, local.type, data) : null;
    const result = this.snapshot?.result ?? (local && localPartner && { type: local.type, modifier: local.modifier, resonantNpcId: localPartner.resonantNpcId, resonantType: localPartner.resonantType, npcTypes: Object.fromEntries(ids.map(id => [id, (["A", "B", "C", "D"] as const).map((axis, i) => ["OI", "HL", "VK", "GC"][i]![local.npcs[id]!.s[axis] >= 0 ? 0 : 1]).join("")])) as Record<EndingNPC, string> });
    if (!result) return;
    const axes = ["A", "B", "C", "D"] as const;
    const reflected = reflection(this.confirmedInput(), result.type, data);
    const archetype = this.ui.result.archetypes[result.type as keyof typeof this.ui.result.archetypes] ?? this.ui.result.title;
    const resonantArchetype = this.ui.result.archetypes[result.resonantType as keyof typeof this.ui.result.archetypes] ?? "";
    const resonantGuardian = this.ui.npc[result.resonantNpcId];
    const chosenGuardian = this.ui.npc[confession.npcId];
    const { reading, traits, gateAlignment, gateSource, fromGate } = this.ui.result;
    const summary = reading[result.type as keyof typeof reading];
    // The server's type already includes the Gate decision. Its source stays on the private mirror.
    const lines = axes.map((axis, i) => traits[axis][result.type[i] === "OHVG"[i] ? "plus" : "minus"]);
    const counterpartLines = axes.map((axis, i) => this.ui.result.poles[axis][result.resonantType[i] === "OHVG"[i] ? "plus" : "minus"]);
    const { compared, matched, divergentAxis, walkPole } = reflected.gateAlignment;
    const sources = reflected.moments.map(({ boundary }) => compared && boundary ? gateSource : "");
    const gateLine = !compared ? fromGate : matched ? gateAlignment.matched : "";
    const valuesList = reflected.topValues.map(value => this.ui.result.valueNames[value as keyof typeof this.ui.result.valueNames]).join(" · ");
    const { change, evidence, picture } = this.ui.result;
    const shiftLines = (npcId: EndingNPC) => reflected.npcChanges[npcId]!.map(entry =>
      change[walkKnot(npcId, [entry]) as keyof typeof change]);
    const companion = this.snapshot?.festivalCompanion ?? this.state.festivalCompanion;
    const disclaimer = { kind: "disclaimer", text: this.ui.result.disclaimer } as const;
    const portrait = [this.ui.confession.aura[confession.idealAura], this.ui.confession.bond[confession.idealBond]];
    const first = this.snapshot && !this.snapshot.replay;
    const view: MirrorView = card === 0
      ? { index: 0, label: first ? this.ui.result.first : this.ui.result.cards.self, emblem: archetypeEmblem(result.type), emblemLabel: archetype, blocks: [
        { kind: "title", text: archetype },
        { kind: "tag", text: this.ui.result.modifier[result.modifier as keyof typeof this.ui.result.modifier] },
        { kind: "note", text: summary },
        { kind: "poles", items: lines, sources },
        ...(gateLine ? [{ kind: "source", text: gateLine } as const] : []),
        { kind: "pair", label: this.ui.result.values, value: valuesList, size: "values" },
        disclaimer,
      ] }
      : card === 1
        ? { index: 1, label: this.ui.result.cards.other, emblem: archetypeEmblem(result.resonantType), emblemLabel: resonantArchetype, blocks: [{ kind: "pair", label: this.ui.result.resonance.counterpartLabel, value: resonantArchetype, size: "hero" }, result.resonantType === result.type ? { kind: "note", text: this.ui.result.resonance.same } as const : { kind: "poles", items: counterpartLines } as const, { kind: "note", text: this.ui.result.resonance.matchNote }, { kind: "pair", label: this.ui.result.resonance.guardianLabel, value: this.ui.result.resonance.atJourneyEnd.replace("{name}", resonantGuardian), size: "name" }, ...shiftLines(result.resonantNpcId).map(text => ({ kind: "note", text }) as const), disclaimer] }
        : { index: 2, label: this.ui.result.cards.village, emblem: `ideal:${confession.idealAura}-${confession.idealBond}`, emblemLabel: portrait.join(" · "), blocks: [{ kind: "pair", label: this.ui.result.ideal.portraitLabel, value: portrait.join("\n"), size: "hero" }, { kind: "pair", label: this.ui.result.ideal.chosenLabel, value: chosenGuardian, size: "name" }, { kind: "note", text: this.ui.result.ideal[confession.outcome].replace("{resonant}", resonantGuardian).replace("{chosen}", chosenGuardian) }, ...(companion ? [{ kind: "note", text: this.ui.festival.companionMemory[companion] } as const] : []), { kind: "pair", label: this.ui.result.askYourself.replace("{chosen}", chosenGuardian), value: this.ui.result.reflection[confession.reason], size: "question" }, disclaimer] };
    if (card > 0) view.guardian = portraitFor(card === 1 ? resonantGuardian : chosenGuardian, this.ui);
    const buttons: PanelAction[] = [];
    if (card < 2) buttons.push([this.ui.result.nextMirror, () => this.result(card + 1), "result-next"]);
    if (card === 2) buttons.push([this.ui.result.continueEnding, () => void this.finalWalk(), "result-continue"]);
    if (card > 0) buttons.push([this.ui.result.previous, () => this.result(card - 1), "result-previous"]);
    if (card === 0) {
      view.moments = {
        ...this.ui.result.moments,
        picture,
        entries: reflected.moments.map(({ axis, itemId, pick, boundary }, i) => {
          const quote = translations(this.state.lang).items[itemId]?.picks[pick] ??
            [...data.items, ...data.tiebreakers].find(item => item.id === itemId)!.picks[pick]!.text;
          const reason = evidence[itemId as keyof typeof evidence][pick as "a" | "b"];
          const note = boundary ? this.ui.result.moments.boundary : axis === divergentAxis && walkPole
            ? gateAlignment.shifted[axis][walkPole]
            : "";
          return { label: lines[i]!, quote, reason, note, photo: momentPhoto(this.state.playId, itemId, pick) };
        }),
      };
      const experiment = this.ui.result.experiment;
      const idea = experiment.ideas[result.type as keyof typeof experiment.ideas];
      if (idea) view.experiment = { lang: this.state.lang, open: experiment.open, title: experiment.title, idea, close: this.ui.hud.close };
      // G1 2026-12-05 3.6: what leaves the game is the first mirror only; who resonates and who was chosen stay on this screen.
      const sharing = this.ui.result.share, text = sharing.text.replace("{type}", archetype);
      view.sharing = { open: sharing.options, scope: sharing.scope, close: this.ui.hud.close };
      const image = { emblem: archetypeEmblem(result.type) ?? undefined, title: archetype, first: first ? `${this.ui.result.title} · ${this.ui.result.first}` : this.ui.result.title, modifier: this.ui.result.modifier[result.modifier as keyof typeof this.ui.result.modifier], reading: summary, lines, valuesLabel: this.ui.result.values, values: valuesList, disclaimer: this.ui.result.disclaimer };
      prepareShareCard(image);
      // Keep focus on the selected action, but ignore repeat taps until the browser finishes.
      let busy = false;
      const run = async (action: "share" | "copy" | "save") => {
        if (busy) return;
        const token = this.token, attempt = new AbortController();
        const current = () => !attempt.signal.aborted && token === this.token && !this.overlay.inert &&
          !this.app.inert && !document.hidden && !this.overlay.querySelector("dialog[open]");
        // Closing a dialog or returning to the tab must not revive a pending share.
        const check = () => { if (!current()) attempt.abort(); };
        document.addEventListener("visibilitychange", check, { signal: attempt.signal });
        document.addEventListener("focusin", check, { signal: attempt.signal });
        if (this.notice.textContent === sharing.saveFailed || this.notice.textContent === sharing.shareFailed) {
          this.clearNotice();
        }
        const controls = this.overlay.querySelectorAll<HTMLButtonElement>('[data-action="result-share"],[data-action="result-copy"],[data-action="result-save"]');
        busy = true;
        controls.forEach(button => button.setAttribute("aria-disabled", "true"));
        try {
          if (action === "share") await shareResultCard(image, text, current);
          else if (action === "save") await saveResultCard(image, current);
          else if (await copyGameLink(sharing.manual, undefined, current) && current()) this.flashNotice(sharing.copied, 3200);
        } catch {
          if (current()) this.flashNotice(action === "save" ? sharing.saveFailed : sharing.shareFailed, 3200);
        } finally {
          attempt.abort();
          busy = false;
          controls.forEach(button => button.removeAttribute("aria-disabled"));
        }
      };
      if (typeof navigator.share === "function") buttons.push([this.ui.hud.share, () => void run("share"), "result-share", "stay"]);
      buttons.push([sharing.copyLink, () => void run("copy"), "result-copy", "stay"]);
      buttons.push([sharing.save, () => void run("save"), "result-save", "stay"]);
    }
    buttons.push([this.ui.result.restart, () => this.settings("resultRestart"), "result-restart", "stay"]);
    this.panel(mirrorLines(view).join("\n"), buttons, "result", undefined, view);
    this.markResultPanel();
    // One cue for every card and outcome, so the sound never hints at what a mirror says.
    sfx.mirror();
  }
  private markResultPanel(scene = "result-card"): void {
    if (this.overlay.dataset) this.overlay.dataset.scene = scene;
    this.overlay.querySelectorAll<HTMLElement>("[data-item-id^='result-']").forEach(button => { button.dataset.action = button.dataset.itemId; delete button.dataset.itemId; });
  }
  private async finalWalk(): Promise<void> {
    this.village.setStoryScene("ending"); this.village.setDemiMode("ending");
    await this.narrative("ending", "ending_walk");
    this.panel(this.discoveries.ending(this.state.lang), [
      [this.ui.result.review, () => this.result(0), "result-review"],
      [this.ui.result.shareFirst, () => {
        this.result(0);
        this.overlay.querySelector<HTMLButtonElement>('[data-action="result-options"]')?.click();
      }, "result-share-first"],
      [this.ui.result.restart, () => this.settings("resultRestart"), "result-restart", "stay"],
    ]);
    this.markResultPanel("ending-done");
    const note = document.createElement("small");
    note.textContent = this.ui.result.disclaimer;
    // The closing text sits above the actions. Frame the cast above both.
    const panel = this.overlay.querySelector<HTMLElement>(".panel")!;
    panel.append(note);
    this.choicesBox = panel;
    this.fitDialogue();
  }
}
