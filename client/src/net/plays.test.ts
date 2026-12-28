import { beforeEach, expect, test, vi } from "vitest";
import { configurePlayTransport, createPlay, loadCurrentPlay, recoverPending, sendCommand, PlayApiError } from "./plays";
import { loadPending, savePending } from "./pending";
import { DevAuthTokenSource } from "./auth";
import { contentVersionMatches, type PlaySnapshot } from "../core/play";
import versions from "../../../content/save-compatibility.json";
import lumiFixture from "../../../content/quests/fixtures/lumi-errand.json";
import errandSnapshots from "../../../content/quests/fixtures/errand-snapshots.json";
import { initialResident } from "../core/residents";

const pending = { key: crypto.randomUUID(), expectedRevision: 0, command: { kind: "choice" as const, itemId: "moka_01", pick: "a" as const } };
const snapshot: PlaySnapshot = { playId: "play", contentVersion: "hash", revision: 1, segment: "ep_moka", completedEpisodes: [], answers: [{ id: "moka_01", pick: "a" }], moka: { phase: "deliver", basket: "player", placements: {}, completedAt: null }, lumi: initialResident("lumi"), echo: initialResident("echo"), or: initialResident("or") };
const receipt = { key: pending.key, appliedRevision: 1, reaction: "empathy" };
// Server-produced snapshots along each errand fixture path (server/internal/play/errand_snapshots_test.go).
const finalState = (npc: keyof typeof errandSnapshots) => structuredClone(errandSnapshots[npc][0]!.at(-1)) as PlaySnapshot;
const response = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status });

beforeEach(() => {
  const data = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (key: string) => data.has(key) ? data.get(key)! : null, setItem: (key: string, value: string) => data.set(key, value), removeItem: (key: string) => data.delete(key) });
  configurePlayTransport({ auth: { getIdToken: async () => "token" }, baseUrl: "/v1" });
});

test("lost response keeps the same key and body for retry", async () => {
  const fetcher = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(response({ receipt, snapshot }));
  vi.stubGlobal("fetch", fetcher);
  await expect(sendCommand("play", pending)).rejects.toThrow();
  expect(loadPending()).toEqual({ playId: "play", pending });
  expect((await sendCommand("play", loadPending()!.pending)).snapshot).toEqual(snapshot);
  expect(fetcher.mock.calls[0]![1].body).toBe(fetcher.mock.calls[1]![1].body);
  expect(fetcher.mock.calls[0]![1].headers["Idempotency-Key"]).toBe(fetcher.mock.calls[1]![1].headers["Idempotency-Key"]);
  expect(loadPending()).toBeNull();
});

test("refreshes an expired token once", async () => {
  const getIdToken = vi.fn().mockResolvedValueOnce("old").mockResolvedValueOnce("new");
  configurePlayTransport({ auth: { getIdToken }, baseUrl: "/v1" });
  const fetcher = vi.fn().mockResolvedValueOnce(response({ error: "unauthenticated" }, 401)).mockResolvedValueOnce(response(snapshot));
  vi.stubGlobal("fetch", fetcher);
  expect(await loadCurrentPlay()).toEqual(snapshot);
  expect(getIdToken.mock.calls).toEqual([[], [true]]);
  expect(fetcher.mock.calls[1]![1].headers.Authorization).toBe("Bearer new");
});

test("conflict reloads the owned play and retains the pending command", async () => {
  const fetcher = vi.fn().mockResolvedValueOnce(response({ error: "choice_locked" }, 409)).mockResolvedValueOnce(response(snapshot));
  vi.stubGlobal("fetch", fetcher);
  const error = await sendCommand("play", pending).catch((e: unknown) => e);
  expect(error).toBeInstanceOf(PlayApiError);
  expect(error).toMatchObject({ status: 409, code: "choice_locked", snapshot });
  expect(fetcher.mock.calls[1]![0]).toBe("/v1/plays/play");
  expect(loadPending()).toEqual({ playId: "play", pending });
});

test.each(["content_version_unavailable", "unknown_response", "idempotency_conflict"])("keeps a queued choice on an unconfirmed conflict (%s)", async error => {
  savePending("play", pending);
  vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(response(snapshot)).mockResolvedValueOnce(response({ error }, 409)).mockResolvedValueOnce(response(snapshot)));
  await expect(recoverPending(snapshot)).rejects.toBeInstanceOf(Error);
  expect(loadPending()).toEqual({ playId: "play", pending });
});

test("only a newer revision can supersede the pending command", async () => {
  const unsaved = { ...snapshot, revision: 0, answers: [] };
  savePending("play", pending);
  vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(response(unsaved)).mockResolvedValueOnce(response({ error: "revision_conflict" }, 409)).mockResolvedValueOnce(response(unsaved)));
  await expect(recoverPending(unsaved)).rejects.toThrow("revision_conflict");
  expect(loadPending()).toEqual({ playId: "play", pending });
});

test("an owned play from another content version is never sent a queued action", async () => {
  savePending("play", pending);
  const fetcher = vi.fn().mockResolvedValueOnce(response({ ...snapshot, contentVersion: "other" })).mockResolvedValueOnce(response({ receipt, snapshot }));
  vi.stubGlobal("fetch", fetcher);
  await expect(recoverPending(snapshot)).rejects.toThrow("content_version_unavailable");
  expect(fetcher).toHaveBeenCalledOnce();
  expect(loadPending()).toEqual({ playId: "play", pending });
});

test("only the reviewed text changes allow opening earlier saves", () => {
  const builds = [versions.saved, versions.renamed, versions.build];
  for (const [i, contentVersion] of builds.entries()) {
    for (const [j, build] of builds.entries()) {
      expect(contentVersionMatches({ ...snapshot, contentVersion }, build)).toBe(i <= j);
    }
    expect(contentVersionMatches({ ...snapshot, contentVersion }, versions.build + "x")).toBe(false);
    expect(contentVersionMatches(snapshot, contentVersion)).toBe(false);
  }
});

test.each(["lookup", "receipt", "conflict"])("a play cannot change its pinned version on %s", async stage => {
  const old = { ...snapshot, contentVersion: versions.saved };
  const changed = { ...snapshot, contentVersion: versions.build };
  savePending(old.playId, pending);
  const fetcher = vi.fn().mockResolvedValueOnce(response(stage === "lookup" ? old : changed))
    .mockResolvedValueOnce(stage === "conflict" ? response({ error: "choice_locked" }, 409) : response({ receipt, snapshot: old }))
    .mockResolvedValueOnce(response(old));
  vi.stubGlobal("fetch", fetcher);
  await expect(recoverPending(changed)).rejects.toThrow("content_version_unavailable");
  if (stage === "lookup") expect(fetcher).toHaveBeenCalledOnce();
  expect(loadPending()).toEqual({ playId: old.playId, pending });
});

test("rejects missing fields and unknown phases", async () => {
  const fetcher = vi.fn().mockResolvedValueOnce(response({ ...snapshot, moka: { ...snapshot.moka, phase: "unknown" } })).mockResolvedValueOnce(response({ ...snapshot, answers: undefined })).mockResolvedValueOnce(response({ ...snapshot, segment: "unknown" }));
  vi.stubGlobal("fetch", fetcher);
  await expect(loadCurrentPlay()).rejects.toThrow();
  await expect(loadCurrentPlay()).rejects.toThrow();
  await expect(loadCurrentPlay()).rejects.toThrow();
});

const ending = { festivalCompanion: "lumi", confession: { npcId: "moka", idealAura: "shelter", idealBond: "horizon", reason: "both", outcome: "crossed" }, result: { type: "OHVG", modifier: "today", resonantNpcId: "lumi", resonantType: "IHVC", npcTypes: { lumi: "OHVG", moka: "OHKC", echo: "ILVC", or: "ILKG" } } };
const ended = { ...snapshot, ...ending, segment: "result" };
const confess = { ...pending, expectedRevision: 40, command: { kind: "confess", npcId: "moka", idealAura: "shelter", idealBond: "horizon", reason: "both" } as const };

test.each([
  ["receipt", versions.saved, versions.build],
  ["duplicate", versions.saved, versions.renamed],
  ["conflict", versions.renamed, versions.build],
])("a replay recovers the previous version's pending confession on its own play (%s)", async (outcome, savedVersion, replayVersion) => {
  const old = { ...ended, revision: 41, contentVersion: savedVersion };
  const replay = { ...snapshot, playId: "new", replay: true, contentVersion: replayVersion };
  savePending(old.playId, confess);
  const saved = { key: outcome === "duplicate" ? "other" : confess.key, appliedRevision: 41, reaction: null };
  if (outcome === "conflict") old.confession = { ...old.confession, reason: "drawn" };
  const fetcher = vi.fn().mockResolvedValueOnce(response(old))
    .mockResolvedValueOnce(outcome === "conflict" ? response({ error: "revision_conflict" }, 409) : response({ receipt: saved, snapshot: old }))
    .mockResolvedValueOnce(response(old));
  vi.stubGlobal("fetch", fetcher);
  expect(await recoverPending(replay)).toMatchObject({ snapshot: old, pendingCleared: true });
  expect(fetcher.mock.calls[1]![0]).toBe("/v1/plays/play/commands");
  expect(fetcher.mock.calls[1]![1].headers["Idempotency-Key"]).toBe(confess.key);
  expect(loadPending()).toBeNull();
});

test.each([
  ["incomplete", snapshot, {}],
  ["missing result", { ...snapshot, segment: "result" }, {}],
  ["not a replay", ended, { replay: false }],
  ["same play", ended, { playId: ended.playId }],
  ["unrelated version", ended, { contentVersion: "unknown" }],
] as const)("keeps a previous play's queue if the version change is unsafe (%s)", async (_, previous, change) => {
  const old = { ...previous, contentVersion: versions.saved };
  const current = { ...snapshot, playId: "new", replay: true, contentVersion: versions.build, ...change };
  savePending(old.playId, pending);
  const fetcher = vi.fn().mockResolvedValueOnce(response(old));
  vi.stubGlobal("fetch", fetcher);
  await expect(recoverPending(current)).rejects.toThrow("content_version_unavailable");
  expect(fetcher).toHaveBeenCalledOnce();
  expect(loadPending()).toEqual({ playId: old.playId, pending });
});

test("rejects a malformed replay marker", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(response({ ...ended, replay: "false" })));
  await expect(loadCurrentPlay()).rejects.toThrow("invalid_response");
});

test("accepts both mirror outcomes and hides results during confession", async () => {
  const aligned = { ...ended, confession: { ...ending.confession, npcId: "lumi", outcome: "aligned" } };
  vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(response(ended)).mockResolvedValueOnce(response(aligned)).mockResolvedValueOnce(response({ ...ended, segment: "confession" })));
  expect(await loadCurrentPlay()).toMatchObject(ending);
  expect((await loadCurrentPlay()).confession).toEqual(aligned.confession);
  await expect(loadCurrentPlay()).rejects.toThrow("invalid_response");
});

test("rejects every malformed confession or result field", async () => {
  const { idealAura, ...withoutAura } = ending.confession;
  const { resonantType, ...withoutResonantType } = ending.result;
  const invalid = [
    { ...ended, confession: { ...ending.confession, outcome: "accepted" } },
    { ...ended, confession: { ...ending.confession, reason: ["both"] } },
    { ...ended, result: { ...ending.result, modifier: ["today"] } },
    { ...ended, moka: { ...ended.moka, basket: [ended.moka.basket] } },
    { ...ended, confession: { ...ending.confession, outcome: "aligned" } },
    { ...ended, confession: { ...ending.confession, npcId: "lumi" } },
    { ...ended, confession: { ...ending.confession, npcId: "demi" } },
    { ...ended, confession: { ...ending.confession, idealAura: "mirror" } },
    { ...ended, confession: { ...ending.confession, idealBond: "spark" } },
    { ...ended, confession: { ...ending.confession, reason: "score" } },
    { ...ended, confession: withoutAura },
    { ...ended, confession: { ...ending.confession, affinity: 60 } },
    { ...ended, result: { ...ending.result, resonantNpcId: "demi" } },
    { ...ended, result: { ...ending.result, resonantType: "OHV" } },
    { ...ended, result: { ...ending.result, resonantType: "HOVG" } },
    { ...ended, result: withoutResonantType },
    { ...ended, result: { ...ending.result, s: { A: 99 } } },
    { ...ended, result: { ...ending.result, npcTypes: { ...ending.result.npcTypes, or: "?" } } },
    { ...ended, confession: null },
    { ...ended, result: null },
  ];
  for (const value of invalid) {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response(value)));
    await expect(loadCurrentPlay(), JSON.stringify([value.confession, value.result])).rejects.toThrow("invalid_response");
  }
});

test("accepts a duplicate confession only when every saved answer matches the command", async () => {
  const current = { ...ended, revision: 41 };
  const original = { key: "original", appliedRevision: 41, reaction: null };
  for (const change of [{ npcId: "lumi", outcome: "aligned" }, { idealAura: "spark" }, { idealBond: "mirror" }, { reason: "drawn" }]) {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response({ receipt: original, snapshot: { ...current, confession: { ...ending.confession, ...change } } })));
    await expect(sendCommand("play", confess), JSON.stringify(change)).rejects.toThrow("invalid_response");
    expect(loadPending()?.pending).toEqual(confess);
  }
  vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(response({ receipt: { ...original, reaction: "empathy" }, snapshot: current })).mockResolvedValueOnce(response({ receipt: original, snapshot: current })));
  await expect(sendCommand("play", confess)).rejects.toThrow("invalid_response");
  const result = await sendCommand("play", confess);
  expect(result).toMatchObject({ receipt: original, pendingCleared: true });
  expect(result.snapshot.confession).toEqual(ending.confession);
  expect(JSON.parse(vi.mocked(fetch).mock.calls[0]![1]!.body as string)).toEqual({ expectedRevision: 40, command: confess.command });
  expect(loadPending()).toBeNull();
});

test("rejects an invalid receipt without discarding the saved command", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response({ receipt: { ...receipt, key: "other" }, snapshot: { ...snapshot, answers: [] } })));
  await expect(sendCommand("play", pending)).rejects.toThrow();
  expect(loadPending()).toEqual({ playId: "play", pending });
});

test("accepts completed moka with or without the optional episode end, but validates it when present", async () => {
  const completed = { ...finalState("moka"), playId: "play", segment: "ep_echo" };
  vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(response(completed)).mockResolvedValueOnce(response({ ...completed, episodeEnd: { npcId: "moka", hearts: 4 } })).mockResolvedValueOnce(response({ ...completed, episodeEnd: { npcId: "moka", hearts: 6 } })));
  expect(await loadCurrentPlay()).toEqual(completed);
  expect((await loadCurrentPlay()).episodeEnd?.hearts).toBe(4);
  await expect(loadCurrentPlay()).rejects.toThrow("invalid_response");
});

test("validates resident state, puzzle, timestamps and one carried object", async () => {
  const invalid = [
    { ...snapshot, lumi: undefined },
    { ...snapshot, lumi: { ...snapshot.lumi, phase: "unknown" } },
    { ...snapshot, lumi: { ...snapshot.lumi, objects: { ...snapshot.lumi.objects, notice: "echo-rest" } } },
    { ...snapshot, echo: { ...snapshot.echo, objects: { ...snapshot.echo.objects, extra: "source" } } },
    { ...snapshot, or: { ...snapshot.or, placements: { "axle-circle": "gear-square" } } },
    { ...snapshot, lumi: { ...snapshot.lumi, placements: { "circle-1": "circle-1", "circle-2": "circle-1" } } },
    { ...snapshot, lumi: { ...snapshot.lumi, completedAt: "" } },
    { ...snapshot, lumi: { ...snapshot.lumi, phase: "choose_01", completedAt: "2026-02-30T00:00:00Z" } },
    { ...snapshot, lumi: { ...snapshot.lumi, phase: "completed", completedAt: "2026-11-02T00:00:00Z" } },
    { ...snapshot, moka: { ...snapshot.moka, basket: "player" }, lumi: { ...snapshot.lumi, objects: { ...snapshot.lumi.objects, notice: "player" } } },
  ];
  for (const value of invalid) {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response(value)));
    await expect(loadCurrentPlay()).rejects.toThrow("invalid_response");
  }
});

test("accepts all resident fixture states during transitions", async () => {
  for (const npc of ["lumi", "echo", "or"] as const) {
    for (const states of errandSnapshots[npc]) {
      for (const raw of states) {
        const state = raw as PlaySnapshot;
        vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response(state)));
        expect(await loadCurrentPlay()).toEqual(state);
      }
    }
  }
});

test("rejects stale command response against the previously confirmed revision", async () => {
  const current = { ...snapshot, revision: 5 };
  vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(response(current)).mockResolvedValueOnce(response({ receipt, snapshot })));
  await loadCurrentPlay();
  await expect(sendCommand("play", pending)).rejects.toThrow("invalid_response");
  expect(loadPending()?.pending).toEqual(pending);
});

test("a newer read during a retry keeps both the latest progress and the unconfirmed key", async () => {
  const late = { ...snapshot, contentVersion: versions.saved, revision: 6 };
  const current = { ...late, revision: 7 };
  const fetcher = vi.fn().mockResolvedValueOnce(response(late)).mockImplementationOnce(async () => {
    await loadCurrentPlay();
    return response({ receipt, snapshot: late });
  }).mockResolvedValueOnce(response(current)).mockResolvedValueOnce(response(late));
  vi.stubGlobal("fetch", fetcher);
  savePending(late.playId, pending);
  await expect(recoverPending(late)).rejects.toThrow("invalid_response");
  expect(loadPending()).toEqual({ playId: late.playId, pending });
  expect(await loadCurrentPlay()).toEqual(current);
});

test("rejects an incorrect reaction for the same request key", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response({ receipt: { ...receipt, reaction: null }, snapshot })));
  await expect(sendCommand("play", pending)).rejects.toThrow("invalid_response");
  expect(loadPending()?.pending).toEqual(pending);
});

test("rejects a same-key receipt that predates the command revision", async () => {
  const retry = { ...pending, expectedRevision: 3 };
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response({ receipt, snapshot: { ...snapshot, revision: 5 } })));
  await expect(sendCommand("play", retry)).rejects.toThrow("invalid_response");
  expect(loadPending()?.pending).toEqual(retry);
});

test("accepts resident episode end only for the completed resident", async () => {
  const state = finalState("lumi");
  const completed = { ...state, playId: "play", revision: 8, episodeEnd: { npcId: "lumi", hearts: 4 } };
  vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(response(completed)).mockResolvedValueOnce(response({ ...completed, episodeEnd: { npcId: "echo", hearts: 4 } })).mockResolvedValueOnce(response({ ...completed, answers: snapshot.answers })).mockResolvedValueOnce(response({ ...completed, lumi: { ...completed.lumi, completedAt: "2026-02-30T00:00:00Z" } })));
  expect(await loadCurrentPlay()).toEqual(completed);
  await expect(loadCurrentPlay()).rejects.toThrow("invalid_response");
  await expect(loadCurrentPlay()).rejects.toThrow("invalid_response");
  await expect(loadCurrentPlay()).rejects.toThrow("invalid_response");
});

test("recovers a semantic duplicate using the request key for cleanup", async () => {
  const retry = { ...pending, expectedRevision: 2 };
  const current = { ...snapshot, revision: 5 };
  savePending("play", retry);
  const original = { ...receipt, key: "original" };
  vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(response(current)).mockResolvedValueOnce(response({ receipt: original, snapshot: current })));
  expect(await recoverPending(current)).toMatchObject({ receipt: original, snapshot: current, pendingCleared: true });
  expect(loadPending()).toBeNull();
});

test("accepts a duplicate monologue with null reaction", async () => {
  const choice = { ...pending, command: { kind: "choice" as const, itemId: "prologue_01", pick: "a" as const } };
  const current = { ...snapshot, revision: 3, answers: [{ id: "prologue_01", pick: "a" }] };
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response({ receipt: { key: "original", appliedRevision: 1, reaction: null }, snapshot: current })));
  expect((await sendCommand("play", choice)).pendingCleared).toBe(true);
});

test("accepts a completed resident duplicate but rejects wrong receipt kinds", async () => {
  const state = finalState("lumi");
  const current = { ...state, playId: "play", revision: 50 };
  const complete = { ...pending, expectedRevision: 48, command: { kind: "complete" as const, targetId: "A" } };
  vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(response({ receipt: { key: "original", appliedRevision: 40, reaction: "empathy" }, snapshot: current })).mockResolvedValueOnce(response({ receipt: { key: "original", appliedRevision: 40, reaction: null }, snapshot: current })));
  await expect(sendCommand("play", complete)).rejects.toThrow("invalid_response");
  expect((await sendCommand("play", complete)).pendingCleared).toBe(true);
});

test("rejects unrelated or stale semantic duplicate receipts and keeps pending", async () => {
  const original = { ...receipt, key: "original" };
  for (const result of [
    { receipt: original, snapshot: { ...snapshot, answers: [{ id: "moka_01", pick: "b" }] } },
    { receipt: { ...original, reaction: null }, snapshot },
    { receipt: original, snapshot: { ...snapshot, revision: 0 } },
  ]) {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response(result)));
    await expect(sendCommand("play", pending)).rejects.toThrow("invalid_response");
    expect(loadPending()?.pending).toEqual(pending);
  }
});

test("does not regress to an older confirmed revision", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(response(snapshot)).mockResolvedValueOnce(response({ ...snapshot, revision: 0, answers: [] })));
  await loadCurrentPlay();
  expect(await loadCurrentPlay()).toEqual(snapshot);
});

test("recovery loads the server state before resending the saved command", async () => {
  savePending("play", pending);
  const fetcher = vi.fn().mockResolvedValueOnce(response(snapshot)).mockResolvedValueOnce(response({ receipt, snapshot }));
  vi.stubGlobal("fetch", fetcher);
  expect((await recoverPending(snapshot))?.snapshot).toEqual(snapshot);
  expect(fetcher.mock.calls[0]![0]).toBe("/v1/plays/play");
  expect(fetcher.mock.calls[1]![1].headers["Idempotency-Key"]).toBe(pending.key);
});

test("concurrent recovery clears the same pending command for both responses", async () => {
  const retry = { ...pending, expectedRevision: 10, command: { kind: "talk" as const, targetId: "lumi-neighbor-1" } };
  const talked = lumiFixture.success[0]!.commands.findIndex(command => command.kind === "talk" && command.targetId === "lumi-neighbor-1");
  const state = errandSnapshots.lumi[0]![talked] as PlaySnapshot;
  const current = { ...state, playId: "play", revision: 11 };
  expect(current.lumi.objects.notice).toBe("player");
  const original = { ...receipt, appliedRevision: 11, reaction: null };
  savePending("play", retry);
  const fetcher = vi.fn().mockImplementation((_url: string, init: RequestInit) => Promise.resolve(response(init.method === "GET" ? current : { receipt: original, snapshot: current })));
  vi.stubGlobal("fetch", fetcher);
  const results = await Promise.all([recoverPending(current), recoverPending(current)]);
  expect(results).toEqual([expect.objectContaining({ receipt: original, snapshot: current, pendingCleared: true }), expect.objectContaining({ receipt: original, snapshot: current, pendingCleared: true })]);
  expect(fetcher.mock.calls.filter(([, init]) => init.method === "POST").map(([, init]) => init.headers["Idempotency-Key"])).toEqual([retry.key, retry.key]);
  expect(loadPending()).toBeNull();
});

test("reports a successful receipt even if clearing local storage fails", async () => {
  const data = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (key: string) => data.has(key) ? data.get(key)! : null, setItem: (key: string, value: string) => data.set(key, value), removeItem: () => { throw new Error("disabled"); } });
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response({ receipt, snapshot })));
  expect(await sendCommand("play", pending)).toMatchObject({ receipt, snapshot, pendingCleared: false });
  expect(loadPending()).toEqual({ playId: "play", pending });
});

test("creates a play with the supplied key and optional App Check token", async () => {
  configurePlayTransport({ auth: { getIdToken: async () => "token" }, appCheck: { getToken: async () => "app-token" }, baseUrl: "/v1" });
  const fetcher = vi.fn().mockResolvedValue(response(snapshot, 201));
  vi.stubGlobal("fetch", fetcher);
  expect(await createPlay(pending.key)).toEqual(snapshot);
  expect(fetcher.mock.calls[0]![1]).toMatchObject({ body: "{}", headers: { "Idempotency-Key": pending.key, "X-Firebase-AppCheck": "app-token" } });
});

test("fake authentication is development only and preserves the generated identity", async () => {
  try {
    vi.stubEnv("DEV", true);
    vi.stubEnv("VITE_ABRAXAS_DEV_FAKE_AUTH", "1");
    const source = new DevAuthTokenSource();
    const token = await source.getIdToken();
    expect(token).toMatch(/^dev-[0-9a-f-]+$/);
    expect(await source.getIdToken()).toBe(token);
    vi.stubEnv("DEV", false);
    await expect(source.getIdToken()).rejects.toThrow("dev_auth_disabled");
  } finally { vi.unstubAllEnvs(); }
});
