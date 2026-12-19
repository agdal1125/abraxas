import { translations, type UI } from "../content";

type Copy = UI["discoveries"];
type Sight = keyof Copy["names"];
type Entry = { key: string; line: number };

const { ui, examine } = translations("ko");
export const sightCount = Object.keys(ui.discoveries.names).length;

// Flower colours, beds and signs in different districts keep their own first line.
function sight(key: string): Sight | undefined {
  if (!Object.hasOwn(examine, key)) return;
  const id = key === "light-flower" || key.startsWith("flower-") ? "flowers" : key.startsWith("signboard.") ? "signboard" : key;
  if (Object.hasOwn(ui.discoveries.names, id)) return id as Sight;
}

/** Local to one walk. Never attach this book to a save, command or result. */
export class Discoveries {
  private readonly entries = new Map<Sight, Entry>();
  private readonly storageKey: string;

  constructor(readonly playId: string) {
    this.storageKey = "abraxas-discoveries:" + playId;
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(this.storageKey) ?? "[]");
      if (Array.isArray(saved)) for (const entry of saved) {
        if (typeof entry?.key === "string") this.add(entry.key, entry.line);
      }
    } catch { /* An unavailable or unreadable notebook starts empty. */ }
  }

  private add(key: string, line: number): Sight | undefined {
    const id = sight(key);
    if (!id || this.entries.has(id) || !Number.isInteger(line) || !examine[key]?.[line]) return;
    this.entries.set(id, { key, line });
    return id;
  }

  record(key: string, line: number): Sight | undefined {
    const id = this.add(key, line);
    if (id) {
      try { localStorage.setItem(this.storageKey, JSON.stringify([...this.entries.values()])); }
      catch { /* Keep this walk's discoveries in memory. */ }
    }
    return id;
  }

  list(lang: string) {
    const { ui, examine } = translations(lang);
    return [...this.entries].map(([id, { key, line }]) => ({ name: ui.discoveries.names[id], text: examine[key]![line]! }));
  }

  ending(lang: string): string {
    const { ending } = translations(lang).ui.discoveries;
    const list = this.list(lang);
    if (!list.length) return ending.none;
    if (list.length === sightCount) return ending.all;
    return (list.length < 8 ? ending.few : ending.many)
      .replace("{first}", list[0]!.name).replace("{last}", list.at(-1)!.name);
  }
}
