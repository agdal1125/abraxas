import type { UI } from "../content";
import type { Moment } from "../core/reflection";
import { ARCHETYPE_CODES, type ArchetypeCode } from "./emblems";
import { copyGameLink, gameUrl } from "./share-card";

// Stable, public aliases, not encryption. A recipient can infer one archetype.
// No play ID, answer bitset, ideal, score, name, counterpart or personal star map.
const keys: Record<ArchetypeCode, string> = {
  OHVG: "s6ae", OHVC: "gwyr", OHKG: "d3nr", OHKC: "z7pw",
  OLVG: "wm56", OLVC: "8xu3", OLKG: "hdxu", OLKC: "fhr7",
  IHVG: "4tgm", IHVC: "ajmx", IHKG: "rwvj", IHKC: "e2qg",
  ILVG: "nywt", ILVC: "tv2x", ILKG: "ke78", ILKC: "9v4n",
};
const PREFIX = "#together=v1-";
const KEY = "abraxasVisitor";
type Page = { location: Pick<Location, "href" | "hash">; history: Pick<History, "state" | "replaceState"> };

export function comparisonLink(type: string, href = gameUrl()): string | null {
  if (!Object.hasOwn(keys, type)) return null;
  return href.split(/[?#]/)[0]! + PREFIX + keys[type as ArchetypeCode];
}

/** Fragments never travel with an HTTP request. Replace the fragment in this
 * history entry so refresh works without saving the friend in the game or browser storage. */
export function visitor(page: Page, forget = false): ArchetypeCode | undefined {
  const { location, history } = page;
  const incoming = location.hash.startsWith("#together=");
  const state = { ...history.state };
  const value = incoming ? location.hash : state[KEY];
  const code = forget ? undefined : ARCHETYPE_CODES.find(code => value === PREFIX + keys[code]);
  if (incoming || forget) {
    if (code) state[KEY] = PREFIX + keys[code]; else delete state[KEY];
    try { history.replaceState(state, "", incoming ? location.href.split("#")[0] : location.href); }
    catch { /* Restricted in-app browsers may not allow history updates. Keep this visit in memory. */ }
  }
  return code;
}

export function compareUniverses(ui: UI, self: string, other: ArchetypeCode, moments: Moment[]): string {
  const copy = ui.result.friends;
  const start = copy.from.replace("{name}", ui.result.archetypes[other]);
  const clear = moments.filter(m => !m.boundary);
  if (!clear.length) return start + " " + copy.both;
  const axisIndex = (moment: Moment) => "ABCD".indexOf(moment.axis);
  const alike = clear.find(m => self[axisIndex(m)] === other[axisIndex(m)]);
  const apart = clear.find(m => self[axisIndex(m)] !== other[axisIndex(m)]);
  if (!alike) return start + " " + copy.apart;
  const i = axisIndex(alike);
  const example = copy.alike[alike.axis][self[i] === "OHVG"[i] ? 0 : 1];
  return [start, example, apart ? copy.different[apart.axis] : self === other ? copy.same : copy.both].join(" ");
}

export type FriendView = {
  copy: UI["result"]["friends"]; close: string; manual: string;
  link: () => string | null; note?: string; remove: () => void;
};

/** The existing copy button stays generic. A distinct action discloses exactly what travels with this link. */
export function inviteButton(friend: FriendView, card: HTMLElement): HTMLButtonElement {
  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, text: string) => {
    const node = document.createElement(tag); node.textContent = text; return node;
  };
  const copy = friend.copy;
  const open = make("button", copy.invite);
  open.className = "mirror-invite";
  open.dataset.action = "result-invite"; open.setAttribute("aria-haspopup", "dialog");
  const dialog = document.createElement("dialog");
  dialog.className = "mirror-invitation";
  const title = make("h2", copy.title); title.id = "invitation-title";
  const explain = make("p", copy.explain); explain.id = "invitation-note";
  const status = make("span", ""); status.setAttribute("role", "status");
  dialog.setAttribute("aria-labelledby", title.id);
  dialog.setAttribute("aria-describedby", explain.id);
  const actions = document.createElement("div");
  const cancel = make("button", friend.close);
  cancel.dataset.action = "result-invite-close";
  cancel.addEventListener("click", () => dialog.close());
  const confirm = make("button", copy.copy);
  confirm.dataset.action = "result-invite-copy";
  confirm.addEventListener("click", async () => {
    const link = friend.link();
    if (link && await copyGameLink(friend.manual, link)) status.textContent = copy.ready;
  });
  actions.append(cancel, confirm);
  dialog.append(title, make("p", copy.hint), explain, actions, status);
  card.append(dialog);
  open.addEventListener("click", () => { status.textContent = ""; dialog.showModal(); cancel.focus(); });
  dialog.addEventListener("close", () => open.focus());
  return open;
}
