import { beforeEach, expect, test, vi } from "vitest";
import play from "../../../content/quests/fixtures/full-play.json";
import type { Command } from "../core/play";
import { clearPending, loadPending, savePending } from "./pending";

// Replays the whole seeded play the server test records
// (server/internal/play TestSharedPlayFixtureIsCurrent) through the client's
// saved-command store.
// Regression: a new command kind was added to the server and transport but not
// to pending validation, so the client refused to save it (lessons, 2026-11-03).

beforeEach(() => {
  const data = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => data.set(key, value), removeItem: (key: string) => data.delete(key) });
});

test("every command of a full play survives the pending save and reload", () => {
  expect(play.commands.length).toBeGreaterThan(100);
  play.commands.forEach((command, revision) => {
    const pending = { key: `3dbd7b9c-9c94-4acb-9e3b-${String(revision).padStart(12, "0")}`, expectedRevision: revision, command: command as Command };
    savePending("play", pending);
    expect(loadPending()).toEqual({ playId: "play", pending });
    clearPending("play", pending.key);
  });
  const kinds = new Set(play.commands.map(command => command.kind));
  for (const kind of ["choice", "finish_segment", "open_episode", "act", "deliver", "complete", "festival_companion", "confess"]) expect(kinds.has(kind), kind).toBe(true);
});
