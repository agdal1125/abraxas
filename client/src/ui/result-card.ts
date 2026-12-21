// The three mirror cards at the end: one emblem in a night mirror beside a pale slate of text.
// The card only lays out lines game.ts already wrote; every archetype and both ideal outcomes get the same frame,
// motion and type sizes, so the screen never ranks one result above another.
import { emblemSvg, type EmblemKey } from "./emblems";
import { showGameDialog } from "./game-dialog";
import "./result.css";

export type MirrorBlock =
  | { kind: "title"; text: string }
  | { kind: "pair"; label: string; value: string; size: "hero" | "name" | "values" }
  | { kind: "kicker"; text: string }
  | { kind: "tag"; text: string }
  | { kind: "poles"; items: string[] }
  | { kind: "note"; text: string }
  | { kind: "question"; text: string }
  | { kind: "disclaimer"; text: string };
type Experiment = { lang: string; open: string; title: string; idea: string; close: string };
type Moments = {
  open: string; title: string; back: string; boundary: string;
  entries: { label: string; quote: string; boundary: boolean }[];
};
export type MirrorView = { index: 0 | 1 | 2; label: string; emblem: EmblemKey | null; emblemLabel: string; blocks: MirrorBlock[]; moments?: Moments; experiment?: Experiment };

/** The card's lines in reading order, the same text the result screen used before it had a layout. */
export function mirrorLines(view: MirrorView): string[] {
  return [view.label, ...view.blocks.flatMap(block => {
    switch (block.kind) {
      case "pair": return [`${block.label}: ${block.value}`];
      case "poles": return block.items;
      default: return [block.text];
    }
  })];
}

const DUST = 12;

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag); node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** A local dialog leaves the mirror and its one-shot game actions intact. */
function dialogButton(card: HTMLElement, dialog: HTMLDialogElement, action: string, label: string, close: HTMLButtonElement): HTMLButtonElement {
  const open = element("button", "", label);
  open.dataset.action = action;
  open.setAttribute("aria-haspopup", "dialog");
  if (dialog.lang) open.lang = dialog.lang;
  dialog.append(close);
  open.addEventListener("click", () => {
    if (dialog.isConnected) return;
    const text = card.querySelector<HTMLElement>(".mirror-text")!;
    const offset = text.scrollTop;
    card.append(dialog);
    showGameDialog(dialog, open, () => { text.scrollTop = offset; });
  });
  close.addEventListener("click", () => dialog.close());
  return open;
}

function momentsButton(copy: Moments, card: HTMLElement): HTMLButtonElement {
  const dialog = element("dialog", "panel mirror-moments");
  const title = element("h2", "", copy.title);
  title.id = "moments-title";
  dialog.setAttribute("aria-labelledby", title.id);
  const list = element("ul", "moment-list");
  list.setAttribute("aria-labelledby", title.id);
  list.tabIndex = 0;
  list.autofocus = true;
  for (const { label, quote, boundary } of copy.entries) {
    const entry = element("li", "");
    entry.append(element("h3", "", label), element("p", "moment-quote", `‘${quote}’`));
    if (boundary) entry.append(element("p", "moment-boundary", copy.boundary));
    list.append(entry);
  }
  dialog.append(title, list);
  const back = element("button", "", copy.back);
  back.dataset.action = "result-moments-back";
  return dialogButton(card, dialog, "result-moments", copy.open, back);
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
  const card = element("article", "panel mirror-card");
  card.dataset.mirror = String(view.index);

  const frame = element("div", "mirror-frame");
  frame.setAttribute("aria-hidden", "true");
  const glass = element("div", "mirror-glass");
  if (view.emblem) glass.innerHTML = emblemSvg(view.emblem);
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

  const text = element("div", "mirror-text");
  text.tabIndex = 0;
  text.setAttribute("role", "region");
  text.setAttribute("aria-label", view.label);
  const head = element("p", "mirror-label");
  head.append(element("span", "", view.label));
  const pager = element("span", "mirror-pager");
  pager.setAttribute("aria-hidden", "true");
  for (let i = 0; i < 3; i++) pager.append(element("i", i === view.index ? "is-current" : ""));
  const crest = element("div", "mirror-crest");
  crest.append(head, frame, pager);
  card.append(crest, text);

  let stagger = 0;
  const add = (node: HTMLElement) => { node.style.setProperty("--d", String(stagger++)); text.append(node); return node; };
  let row: HTMLElement | null = null;
  for (const block of view.blocks) {
    switch (block.kind) {
      case "title": add(element("h2", "mirror-title", block.text)); break;
      case "pair": {
        const pair = add(element(block.size === "hero" ? "h2" : "p", `mirror-pair is-${block.size}`));
        const label = element("span", "mirror-key", block.label);
        const colon = element("span", "mirror-sr", ": ");
        pair.append(label, colon, element("span", "mirror-value", block.value));
        break;
      }
      case "kicker":
      case "tag": {
        // The first-run note and the modifier share one line under the title.
        if (!row || row.dataset.kind !== "meta") { row = add(element("p", "mirror-meta")); row.dataset.kind = "meta"; }
        row.append(element("span", block.kind === "tag" ? "modifier" : "mirror-kicker", block.text));
        continue;
      }
      case "poles": {
        const list = add(element("ul", "mirror-poles"));
        for (const item of block.items) list.append(element("li", "", item));
        break;
      }
      case "note": add(element("p", "mirror-note", block.text)); break;
      case "question": add(element("p", "mirror-question", block.text)); break;
      case "disclaimer": card.append(element("p", "disclaimer mirror-disclaimer", block.text)); break;
    }
    row = null;
  }
  if (view.emblemLabel) card.setAttribute("aria-label", `${view.label} · ${view.emblemLabel}`);

  const bar = element("div", "mirror-actions");
  actions.forEach((button, i) => { if (i === 0) button.classList.add("is-primary"); bar.append(button); });
  if (view.moments) bar.prepend(momentsButton(view.moments, card));
  if (view.experiment) bar.prepend(experimentButton(view.experiment, card, view.emblemLabel, view.emblem));
  // The primary action is visually last on every mirror.
  if (actions[0]) bar.append(actions[0]);
  return [card, bar];
}
