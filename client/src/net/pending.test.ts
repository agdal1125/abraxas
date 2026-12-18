import { beforeEach, expect, test, vi } from "vitest";
import { clearPending, loadPending, savePending } from "./pending";

const pending = { key: crypto.randomUUID(), expectedRevision: 2, command: { kind: "choice" as const, itemId: "moka_01", pick: "a" as const } };

beforeEach(() => {
  const data = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (key: string) => data.has(key) ? data.get(key)! : null, setItem: (key: string, value: string) => data.set(key, value), removeItem: (key: string) => data.delete(key) });
});

test("recovers the original command and refuses to replace it", () => {
  const input = structuredClone(pending);
  savePending("play", input);
  input.command.itemId = "different";
  expect(loadPending()).toEqual({ playId: "play", pending });
  expect(() => savePending("play", { ...pending, command: { ...pending.command, pick: "b" } })).toThrow();
  expect(loadPending()?.pending.command).toEqual(pending.command);
  clearPending("play", pending.key);
  expect(loadPending()).toBeNull();
});

test("storage failure prevents treating a command as saved", () => {
  vi.stubGlobal("localStorage", { getItem: () => { throw new Error("disabled"); } });
  expect(() => savePending("play", pending)).toThrow();
});

test("cleanup preserves a record for another play or key", () => {
  savePending("play", pending);
  expect(() => clearPending("another-play", pending.key)).toThrow("pending_mismatch");
  expect(() => clearPending("play", "another-key")).toThrow("pending_mismatch");
  expect(loadPending()).toEqual({ playId: "play", pending });
});

test("cleanup reports storage read, removal and verification failures", () => {
  savePending("play", pending);
  const raw = localStorage.getItem("abraxas:pending-command");
  vi.stubGlobal("localStorage", { getItem: () => { throw new Error("disabled"); } });
  expect(() => clearPending("play", pending.key)).toThrow("pending_unavailable");
  vi.stubGlobal("localStorage", { getItem: () => raw, removeItem: () => { throw new Error("disabled"); } });
  expect(() => clearPending("play", pending.key)).toThrow("pending_unavailable");
  vi.stubGlobal("localStorage", { getItem: () => raw, removeItem: () => {} });
  expect(() => clearPending("play", pending.key)).toThrow("pending_unavailable");
});

test("restores only a valid resident puzzle command", () => {
  const piece = { ...pending, command: { kind: "place_piece" as const, pieceId: "gear-circle", slotId: "axle-circle" } };
  savePending("play", piece);
  expect(loadPending()?.pending).toEqual(piece);
  clearPending("play", piece.key);
  for (const command of [
    { ...piece.command, pieceId: "missing" },
    { ...piece.command, slotId: "circle-1" },
    { ...piece.command, extra: true }
  ]) expect(() => savePending("play", { ...piece, command })).toThrow();
});

test("saves the ending commands and rejects any missing, extra or unknown confession field", () => {
  const confess = { kind: "confess" as const, npcId: "echo" as const, idealAura: "shelter" as const, idealBond: "horizon" as const, reason: "both" as const };
  for (const command of [{ kind: "festival_companion" as const, npcId: "or" as const }, confess, { ...confess, idealAura: "spark" as const, idealBond: "mirror" as const }]) {
    savePending("play", { ...pending, command });
    expect(loadPending()?.pending.command).toEqual(command);
    clearPending("play", pending.key);
  }
  const { idealAura, idealBond, reason, ...targetOnly } = confess;
  for (const command of [
    { kind: "festival_companion", npcId: "demi" },
    { ...confess, npcId: "demi" },
    { ...confess, reason: ["both"] },
    { kind: "open_episode", npcId: "demi" },
    { kind: ["deliver"], targetId: "bakery" },
    { ...confess, idealAura: "mirror" },
    { ...confess, idealBond: "shelter" },
    { ...confess, reason: "score" },
    { ...confess, outcome: "aligned" },
    { ...targetOnly, idealBond, reason },
    { ...targetOnly, idealAura, reason },
    { ...targetOnly, idealAura, idealBond },
    { ...targetOnly, reason },
  ]) expect(() => savePending("play", { ...pending, command } as never)).toThrow();
  expect(loadPending()).toBeNull();
});
