// The three mirror cards at the end: one emblem in a night mirror beside a pale slate of text.
// The card only lays out lines game.ts already wrote; every archetype and both ideal outcomes get the same frame,
// motion and type sizes, so the screen never ranks one result above another.
import { archetypeEmblem, emblemSvg, type EmblemKey } from "./emblems";
import { drawStarGlass } from "./star-glass";
import { traitArt } from "./trait-art";
import { markReadingEnds, showGameDialog } from "./game-dialog";
import { portraitElement, type PortraitFile } from "./speaker-portrait";
import "./result.css";

export type MirrorBlock =
  | { kind: "title"; text: string }
  | { kind: "pair"; label: string; value: string; size: "hero" | "name" | "values" | "question" }
  | { kind: "tag"; text: string }
  | { kind: "poles"; items: string[]; sources?: string[] }
  | { kind: "source"; text: string }
  | { kind: "note"; text: string }
  | { kind: "disclaimer"; text: string };
type Experiment = { lang: string; open: string; title: string; idea: string; close: string };
type Moments = {
  open: string; title: string; back: string;
  picture: { enlarge: string; back: string };
  entries: { label: string; quote: string; reason: string; note: string; photo?: string }[];
};
export type MirrorView = { index: 0 | 1 | 2; label: string; emblem: EmblemKey | null; emblemLabel: string; guardian?: PortraitFile | null; blocks: MirrorBlock[]; moments?: Moments; experiment?: Experiment; sharing?: { open: string; scope: string; close: string } };

/** The card's lines in reading order, the same text the result screen used before it had a layout. */
export function mirrorLines(view: MirrorView): string[] {
  return [view.label, ...view.blocks.flatMap(block => {
    switch (block.kind) {
      case "pair": return [`${block.label}: ${block.value}`];
      case "poles": return block.items.map((item, i) => block.sources?.[i] ? `${item} · ${block.sources[i]}` : item);
      default: return [block.text];
    }
  })];
}

const DUST = 12;
const textObservers = new Set<{ text: HTMLElement; observer: ResizeObserver }>();

function pruneTextObservers(): void {
  for (const entry of textObservers) {
    if (!entry.text.isConnected) {
      entry.observer.disconnect();
      textObservers.delete(entry);
    }
  }
}

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag); node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** A local dialog leaves the mirror and its one-shot game actions intact. */
function dialogButton(card: HTMLElement, dialog: HTMLDialogElement, action: string, label: string, close: HTMLButtonElement, links: HTMLButtonElement[] = []): HTMLButtonElement {
  const open = element("button", "", label);
  open.dataset.action = action;
  if (dialog.lang) open.lang = dialog.lang;
  dialog.append(close);
  [open, ...links].forEach((button, i) => {
    button.setAttribute("aria-haspopup", "dialog");
    button.addEventListener("click", () => {
      if (dialog.isConnected) return;
      const text = card.querySelector<HTMLElement>(".mirror-text")!;
      const offset = text.scrollTop;
      card.append(dialog);
      const list = dialog.querySelector("ul");
      const target = i ? list?.querySelectorAll("li")[i - 1] : undefined;
      target?.classList.add("is-selected");
      showGameDialog(dialog, button, () => {
        target?.classList.remove("is-selected");
        text.scrollTop = offset;
      });
      if (target) {
        target.focus({ preventScroll: true });
        target.scrollIntoView({ block: "start" });
      } else if (list) list.scrollTop = 0;
    });
  });
  close.addEventListener("click", () => dialog.close());
  return open;
}

function momentPicture(photo: string, label: string, quote: string, copy: Moments["picture"], parent: HTMLElement): HTMLButtonElement {
  const button = element("button", "moment-photo");
  button.setAttribute("aria-label", `${copy.enlarge} · ${label}`);
  button.setAttribute("aria-haspopup", "dialog");
  const image = element("img", "");
  image.src = photo;
  image.alt = "";
  button.append(image);
  button.addEventListener("click", () => {
    const dialog = element("dialog", "panel moment-zoom");
    dialog.setAttribute("aria-label", label);
    const caption = element("p", "moment-quote", quote);
    caption.id = "moment-caption";
    dialog.setAttribute("aria-describedby", caption.id);
    const close = element("button", "", copy.back);
    close.addEventListener("click", () => dialog.close());
    dialog.append(image.cloneNode(), caption, close);
    parent.append(dialog);
    showGameDialog(dialog, button, () => {});
  });
  return button;
}

function momentsButton(copy: Moments, card: HTMLElement, links: HTMLButtonElement[]): HTMLButtonElement {
  const dialog = element("dialog", "panel mirror-moments");
  const title = element("h2", "", copy.title);
  title.id = "moments-title";
  dialog.setAttribute("aria-labelledby", title.id);
  const list = element("ul", "moment-list reading");
  list.setAttribute("aria-labelledby", title.id);
  list.tabIndex = 0;
  list.autofocus = true;
  for (const { label, quote, reason, note, photo } of copy.entries) {
    const entry = element("li", "");
    entry.tabIndex = -1;
    const answer = `“${quote}”`;
    if (photo) entry.append(momentPicture(photo, label, answer, copy.picture, dialog));
    const detail = element("div", "");
    detail.append(element("h3", "", label), element("p", "moment-quote", answer), element("p", "moment-reason", reason));
    if (note) detail.append(element("p", "moment-boundary", note));
    entry.append(detail);
    list.append(entry);
  }
  dialog.append(title, list);
  const back = element("button", "", copy.back);
  back.dataset.action = "result-moments-back";
  return dialogButton(card, dialog, "result-moments", copy.open, back, links);
}

function experimentButton(copy: Experiment, card: HTMLElement, name: string, emblem: EmblemKey | null): HTMLButtonElement {
  const dialog = element("dialog", "panel mirror-experiment");
  dialog.lang = copy.lang;
  const badge = element("div", "mirror-frame");
  badge.setAttribute("aria-hidden", "true");
  if (emblem) badge.innerHTML = emblemSvg(emblem);
  const title = element("h2", "", copy.title);
  const idea = element("p", "", copy.idea);
  title.id = "experiment-title";
  idea.id = "experiment-idea";
  dialog.setAttribute("aria-labelledby", title.id);
  dialog.setAttribute("aria-describedby", idea.id);
  const close = element("button", "", copy.close);
  close.dataset.action = "result-experiment-close";
  dialog.append(badge, element("p", "experiment-name", name), title, idea);
  return dialogButton(card, dialog, "result-experiment", copy.open, close);
}

/** Builds the card and the row of actions. The first action is the way forward and is drawn as the main button. */
export function renderMirror(view: MirrorView, actions: HTMLButtonElement[]): [HTMLElement, HTMLElement] {
  pruneTextObservers();
  const card = element("article", "panel mirror-card");
  card.dataset.mirror = String(view.index);

  const frame = element("span", "mirror-frame");
  frame.setAttribute("aria-hidden", "true");
  const glass = element("span", "mirror-glass");
  if (view.emblem) glass.innerHTML = emblemSvg(view.emblem);
  const figure = view.emblem && archetypeEmblem(view.emblem);
  if (figure) {
    const layer = element("canvas", "mirror-inlay");
    layer.width = layer.height = 600;
    const ctx = layer.getContext("2d");
    if (ctx) {
      drawStarGlass(ctx, figure, 300, 300, 600);
      glass.prepend(layer);
    }
  }
  // Star dust drifting into the glass: fixed positions, the same for every result.
  for (let i = 0; i < DUST; i++) {
    const mote = element("span", "mirror-mote");
    const angle = (i / DUST) * Math.PI * 2 + (i % 3) * .4, distance = 30 + (i * 37 % 17);
    mote.style.setProperty("--x", `${50 + Math.cos(angle) * distance}%`);
    mote.style.setProperty("--y", `${50 + Math.sin(angle) * distance}%`);
    mote.style.setProperty("--i", String(i));
    glass.append(mote);
  }
  frame.append(glass);
  if (view.index !== 0 && view.guardian) frame.append(portraitElement(view.guardian, false));

  const text = element("div", "mirror-text reading");
  text.tabIndex = 0;
  text.setAttribute("role", "region");
  text.setAttribute("aria-label", view.label);
  const cue = () => markReadingEnds(text);
  text.addEventListener("scroll", cue, { passive: true });
  if (typeof ResizeObserver !== "undefined") {
    let wasConnected = false;
    const entry = {
      text,
      observer: new ResizeObserver(() => {
        if (text.isConnected) wasConnected = true;
        else if (wasConnected) {
          entry.observer.disconnect();
          textObservers.delete(entry);
          return;
        }
        cue();
      }),
    };
    textObservers.add(entry);
    entry.observer.observe(text);
  }
  const head = element("p", "mirror-label");
  head.append(element("span", "", view.label));
  const pager = element("span", "mirror-pager");
  pager.setAttribute("aria-hidden", "true");
  for (let i = 0; i < 3; i++) pager.append(element("i", i === view.index ? "is-current" : ""));
  const crest = element("div", "mirror-crest");
  const links = view.moments?.entries.map(() => element("button", "trait-link")) ?? [];
  if (view.index === 0 && view.moments) {
    const open = momentsButton(view.moments, card, links);
    open.replaceChildren(frame, element("span", "mirror-recall", view.moments.open));
    crest.append(head, open, pager);
  } else crest.append(head, frame, pager);
  card.append(crest, text);

  let stagger = 0;
  const add = (node: HTMLElement) => { node.style.setProperty("--d", String(stagger++)); text.append(node); return node; };
  for (const block of view.blocks) {
    switch (block.kind) {
      case "title": add(element("h2", "mirror-title", block.text)); break;
      case "pair": {
        const pair = add(element(block.size === "hero" ? "h2" : "p", `mirror-pair is-${block.size}`));
        const label = element("span", "mirror-key", block.label);
        const colon = element("span", "mirror-sr", ": ");
        pair.append(label, colon, ...block.value.split("\n").map(line => element("span", "mirror-value", line)));
        break;
      }
      case "tag": frame.after(element("span", "modifier", block.text)); break;
      case "poles": {
        const list = add(element("ul", "mirror-poles"));
        for (const [i, item] of block.items.entries()) {
          const row = element("li", "");
          const tile = links[i] ?? element("span", "");
          if (figure) {
            const illustration = traitArt(figure, i);
            tile.style.setProperty("--tint", illustration.tint);
            tile.innerHTML = illustration.svg();
          }
          const phrase = element("span", "", item);
          if (block.sources?.[i]) phrase.append(" ", element("span", "mirror-origin", block.sources[i]));
          tile.append(phrase);
          row.append(tile);
          list.append(row);
        }
        break;
      }
      case "source": add(element("p", "mirror-source", block.text)); break;
      case "note": add(element("p", "mirror-note", block.text)); break;
      case "disclaimer": card.append(element("p", "disclaimer mirror-disclaimer", block.text)); break;
    }
  }
  if (view.emblemLabel) card.setAttribute("aria-label", `${view.label} · ${view.emblemLabel}`);

  const bar = element("div", "mirror-actions");
  // Only the first mirror offers export. Close synchronously before handing user activation to the native share UI.
  const share = view.index === 0 ? view.sharing : undefined;
  const tools = share ? element("dialog", "panel mirror-tools") : null;
  for (const action of actions.slice(1)) {
    if (tools && ["result-share", "result-copy", "result-save"].includes(action.dataset.action ?? "")) {
      action.addEventListener("click", () => tools.close(), { capture: true });
      tools.append(action);
    } else bar.append(action);
  }
  if (share && tools) {
    tools.setAttribute("aria-label", share.open);
    tools.prepend(element("h2", "", share.open), element("p", "", share.scope));
    const back = element("button", "is-back", share.close);
    back.dataset.action = "result-options-close";
    bar.prepend(dialogButton(card, tools, "result-options", share.open, back));
  }
  if (view.experiment) bar.prepend(experimentButton(view.experiment, card, view.emblemLabel, view.emblem));
  const restart = actions.find(action => action.dataset.action === "result-restart");
  if (restart) bar.prepend(restart);
  // Keep replay away from the primary action in both tab and visual order.
  if (actions[0]) { actions[0].classList.add("is-primary"); bar.append(actions[0]); }
  return [card, bar];
}
