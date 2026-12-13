import { expect, it, vi } from "vitest";
import { data, translations } from "../content";
import { reflection } from "../core/reflection";
import { ARCHETYPE_CODES } from "./emblems";
import { compareUniverses, comparisonLink, visitor } from "./friend-link";

const base = "https://example.org/play/";
function pageAt(url: string) {
  const location = new URL(url);
  const history = { state: { localSetting: true }, replaceState: vi.fn((state, _, address) => {
    history.state = state;
    location.href = address;
  }) };
  return { location, history };
}

it("shares a versioned fragment for one archetype, never a query, existing fragment, or answer", () => {
  const links = new Set<string>();
  for (const code of ARCHETYPE_CODES) {
    const link = comparisonLink(code, base + "?resume=p-72#old-memory")!;
    links.add(link);
    const visit = pageAt(link);
    expect(link.slice(base.length)).toMatch(/^#together=v1-[a-z0-9]{4}$/);
    expect(new URL(link).search).toBe("");
    expect(visitor(visit)).toBe(code);
    expect(visit.location.href).toBe(base);
    expect(visitor(visit)).toBe(code); // page reload
    expect(visitor(visit, true)).toBeUndefined();
    expect(visitor(visit)).toBeUndefined();
    expect(visit.history.state).toEqual({ localSetting: true });
  }
  expect(links.size).toBe(16);
  expect(comparisonLink("invalid", base)).toBeNull();
});

it("preserves unrelated anchors and rejects arbitrary names, links or appended parameters", () => {
  const page = pageAt(base + "#help");
  expect(visitor(page)).toBeUndefined();
  expect(page.history.replaceState).not.toHaveBeenCalled();
  for (const value of ["#together=v1-<script>", "#together=v2-xxxx", "#together=v1-s6ae&name=someone"]) {
    const invalid = pageAt(base + value);
    expect(visitor(invalid)).toBeUndefined();
    expect(invalid.location.href).toBe(base);
  }
});

it.each(["ko", "en"])("compares only the first mirror without an attraction, rank or guessed pole (%s)", lang => {
  const ui = translations(lang).ui;
  const log = [...data.items, ...data.tiebreakers].map(row => ({ id: row.id, pick: "a" }));
  const moments = reflection({ playId: "p", log }, "OHVG", data).moments.map(m => ({ ...m, boundary: false }));
  for (const self of ARCHETYPE_CODES) for (const other of ARCHETYPE_CODES) {
    const line = compareUniverses(ui, self, other, moments);
    expect(line).toContain(ui.result.archetypes[other]);
    // The link discloses only the name. Identical names say nothing about
    // the shape of a friend's constellation or which scenes they chose.
    expect(line.includes(ui.result.friends.same)).toBe(self === other);
    expect(line).not.toMatch(/같은 별자리|다른 모양의 별자리|same constellation|different constellations/i);
    expect(line).not.toMatch(/\d|%|[OI][HL][VK][GC]|\{\w+\}|undefined/);
    const boundary = compareUniverses(ui, self, other, moments.map(m => ({ ...m, boundary: true })));
    expect(boundary).toContain(ui.result.friends.both);
  }
  const across = compareUniverses(ui, "OHVG", "IHVG", moments);
  expect(across).toContain(ui.result.friends.alike.B[0]);
  expect(across).toContain(ui.result.friends.different.A);
});
