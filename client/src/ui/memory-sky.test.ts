import { expect, it } from "vitest";
import { data, translations } from "../content";
import { reflection } from "../core/reflection";
import { memoryBook } from "./memory-sky";

it("keeps the same drawing and selected memories in translation, with every line verbatim", () => {
  const rows = [...data.items, ...data.tiebreakers];
  const log = rows.map((item, i) => ({ id: item.id, pick: i % 2 ? "a" : "b" }));
  const { moments } = reflection({ playId: "local", log }, "ILKC", data);
  const ko = memoryBook(log, moments, "ko")!, en = memoryBook(log, moments, "en")!;
  expect(ko.sky).toEqual(en.sky);
  expect(ko.pairs).toEqual(en.pairs);
  const items = translations("en").items;
  for (const [i, { id, pick }] of log.entries()) {
    expect(ko.entries[i]!.choice).toBe(rows[i]!.picks[pick]!.text);
    expect(ko.entries[i]!.situation).toBe(rows[i]!.situation);
    expect(en.entries[i]!.choice).toBe(items[id]!.picks[pick]);
    expect(en.entries[i]!.situation).toBe(items[id]!.situation);
  }
  expect(memoryBook([], moments, "ko")).toBeNull();
});
