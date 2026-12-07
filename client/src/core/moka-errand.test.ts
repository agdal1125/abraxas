import { describe, expect, it } from "vitest";
import { mokaView } from "./moka-errand";
import { contentVersionMatches, type PlaySnapshot } from "./play";
import { initialResident, residentView } from "./residents";

// Moka's transition rules live only on the server (server/internal/play); the client derives views.
const start = (): PlaySnapshot => ({
  playId: "play", contentVersion: "hash", revision: 0, segment: "hub", completedEpisodes: [], answers: [],
  moka: { phase: "locked", basket: "source", placements: {}, completedAt: null },
  lumi: initialResident("lumi"), echo: initialResident("echo"), or: initialResident("or"),
});

describe("Moka errand", () => {
  it("derives route, display and the action target from confirmed answers", () => {
    const snapshot = start();
    snapshot.moka.phase = "share_action";
    snapshot.answers = [{ id: "moka_01", pick: "b" }, { id: "moka_03", pick: "a" }, { id: "moka_04", pick: "b" }];
    expect(mokaView(snapshot)).toMatchObject({ route: "gentle", display: "low", activeTargetIds: ["moka-tasting-plate"] });
    expect(contentVersionMatches(snapshot, "hash")).toBe(true);
    expect(contentVersionMatches(snapshot, "other")).toBe(false);
    expect(contentVersionMatches(snapshot, "")).toBe(false);
  });

  // Footsteps keep one voice in these phases (G1), so the ground of an answer-chosen route is never heard.
  it("marks the phases whose destination an earlier answer chose, for Moka and the residents", () => {
    const snapshot = start();
    for (const [phase, branched] of [["locked", false], ["deliver", true], ["share_action", true], ["reservation_action", true]] as const) {
      snapshot.moka.phase = phase;
      expect(mokaView(snapshot).branched, phase).toBe(branched);
    }
    expect(residentView(snapshot, "echo").branched).toBe(false);
    (snapshot.echo as { phase: string }).phase = "search";
    expect(residentView(snapshot, "echo").branched).toBe(true);
    (snapshot.or as { phase: string }).phase = "find_sand";
    expect(residentView(snapshot, "or").branched).toBe(true);
  });
});
