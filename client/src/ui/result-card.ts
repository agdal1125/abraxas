// The three mirror cards at the end: one emblem in a night mirror beside a pale slate of text.
// The card only lays out lines game.ts already wrote; every archetype and both ideal outcomes get the same frame,
// motion and type sizes, so the screen never ranks one result above another.
import { inviteButton, type FriendView } from "./friend-link";
import { emblemSvg, type EmblemKey } from "./emblems";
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
type Sharing = { open: string; note: string; close: string };
export type MirrorView = { index: 0 | 1 | 2; label: string; emblem: EmblemKey | null; emblemLabel: string; blocks: MirrorBlock[]; experiment?: Experiment; friend?: FriendView; sharing?: Sharing };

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
function experimentButton(copy: Experiment, card: HTMLElement, name: string, emblem: EmblemKey | null): HTMLButtonElement {
  const open = element("button", "", copy.open);
  open.dataset.action = "result-experiment";
  open.setAttribute("aria-haspopup", "dialog");
  const dialog = element("dialog", "panel mirror-experiment");
  open.lang = dialog.lang = copy.lang;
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
  dialog.append(badge, element("p", "experiment-name", name), title, idea, close);
  open.addEventListener("click", () => { card.append(dialog); dialog.showModal(); });
  close.addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => { dialog.remove(); open.focus(); });
  return open;
}

/** Keep export controls off the reading path. A native dialog preserves keyboard
 * focus, and each export still runs directly from its own user gesture. */
function exportButton(copy: Sharing, card: HTMLElement, buttons: HTMLButtonElement[]): HTMLButtonElement {
  const open = element("button", "", copy.open);
  open.dataset.action = "result-export";
  open.setAttribute("aria-haspopup", "dialog");
  const dialog = element("dialog", "mirror-invitation mirror-export");
  const title = element("h2", "", copy.open);
  title.id = "export-title";
  const note = element("p", "", copy.note);
  note.id = "export-note";
  dialog.setAttribute("aria-labelledby", title.id);
  dialog.setAttribute("aria-describedby", note.id);
  const close = element("button", "", copy.close);
  close.dataset.action = "result-export-close";
  const actions = element("div", "export-actions");
  actions.append(close, ...buttons);
  dialog.append(title, note, actions);
  card.append(dialog);
  open.addEventListener("click", () => { dialog.showModal(); close.focus(); });
  close.addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => open.focus());
  return open;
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
  const head = element("p", "mirror-label");
  head.append(element("span", "", view.label));
  const pager = element("span", "mirror-pager");
  pager.setAttribute("aria-hidden", "true");
  for (let i = 0; i < 3; i++) pager.append(element("i", i === view.index ? "is-current" : ""));
  head.append(pager);
  text.append(head);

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
      case "disclaimer": add(element("p", "disclaimer mirror-disclaimer", block.text)); break;
    }
    row = null;
  }
  if (view.friend && view.index === 0) {
    const plate = element("div", "mirror-plate");
    plate.append(frame, inviteButton(view.friend, card));
    if (view.friend.note) {
      const comparison = element("div", "mirror-comparison");
      comparison.append(element("p", "", view.friend.note));
      const clear = element("button", "", view.friend.copy.clear);
      clear.dataset.action = "result-friend-clear";
      clear.addEventListener("click", view.friend.remove);
      comparison.append(clear);
      // Put the visit where a short landscape screen can actually see it, just below the player's name.
      text.querySelector(".mirror-title")?.after(comparison);
    }
    card.append(plate, text);
  } else card.append(frame, text);
  if (view.emblemLabel) card.setAttribute("aria-label", `${view.label} · ${view.emblemLabel}`);

  const bar = element("div", "mirror-actions");
  const [forward, ...more] = actions;
  const exports = more.filter(button => view.sharing && /^result-(share|copy|save)$/.test(button.dataset.itemId ?? ""));
  for (const button of more) if (!exports.includes(button)) bar.append(button);
  if (view.experiment) bar.append(experimentButton(view.experiment, card, view.emblemLabel, view.emblem));
  if (view.sharing && exports.length) bar.append(exportButton(view.sharing, card, exports));
  if (forward) { forward.classList.add("is-primary"); bar.append(forward); }
  return [card, bar];
}
