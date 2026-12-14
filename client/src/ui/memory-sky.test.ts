import { expect, it } from "vitest";
import { data, translations } from "../content";
import { nextSegment } from "../core/flow";
import { reflection } from "../core/reflection";
import { score } from "../core/scoring";
import { memoryBook } from "./memory-sky";

function visitOrders(ids: string[]): string[][] {
  if (ids.length === 0) return [[]];
  return ids.flatMap(id => visitOrders(ids.filter(other => other !== id)).map(rest => [id, ...rest]));
}

it("has no memory to read before the first choice", () => {
  expect(memoryBook([], [], "ko")).toBeNull();
});

it("keeps both quotations on the right stars in every visit order and language", () => {
  const guardians = data.npcs.map(npc => npc.id);
  const orders = visitOrders(guardians);
  expect(orders).toHaveLength(24);
  const korean = translations("ko").ui.npc;
  const { items: english, ui } = translations("en");
  for (const visits of orders) {
    // Only episodes move. Keep the lake visits between them and the festival at the end.
    const segments = ["prologue", ...visits.flatMap((id, i) => {
      const episode = "ep_" + id;
      return [episode, nextSegment(episode, i + 1)];
    })];
    const rows = [...segments.flatMap(segment => data.items.filter(item => item.segment === segment)), ...data.tiebreakers];
    for (const offset of [0, 1]) {
      const log = rows.map(({ id }, i) => ({ id, pick: (i + offset) % 2 ? "a" : "b" }));
      const input = { playId: "local", log };
      const { moments } = reflection(input, score(input, data).type, data);
      const ko = memoryBook(log, moments, "ko")!, en = memoryBook(log, moments, "en")!;
      const route = visits.join(" → ") + ", first pick " + log[0]!.pick;
      expect(ko.sky, route).toEqual(en.sky);
      expect(ko.pairs, route).toEqual(en.pairs);
      expect(ko.entries, route).toHaveLength(42);
      expect(en.entries, route).toHaveLength(42);
      for (const [i, { id, pick }] of log.entries()) {
        const star = route + ", " + id;
        const row = rows[i]!;
        if (row.npc) {
          const key = row.npc as keyof typeof korean;
          expect(ko.sky.stars[i]!.strand, star).toBe(guardians.indexOf(key));
          expect(ko.entries[i]!.label, star).toBe(korean[key]);
          expect(en.entries[i]!.label, star).toBe(ui.npc[key]);
        }
        expect(ko.entries[i]!.choice, star).toBe(row.picks[pick]!.text);
        expect(ko.entries[i]!.situation, star).toBe(row.situation);
        expect(en.entries[i]!.choice, star).toBe(english[id]!.picks[pick]);
        expect(en.entries[i]!.situation, star).toBe(english[id]!.situation);
      }
    }
  }
});
