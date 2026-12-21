import lumi from "../../../content/quests/lumi-errand.json";
import echo from "../../../content/quests/echo-errand.json";
import or from "../../../content/quests/or-errand.json";
import type { PlaySnapshot } from "./play";

// Read-only views of the three resident errands. The server (server/internal/play) owns the rules;
// the client only shows what a confirmed snapshot allows.

const quests = { lumi, echo, or };
export type Resident = keyof typeof quests;
type Quest<N extends Resident> = (typeof quests)[N];
export type ResidentPhase<N extends Resident> = keyof Quest<N>["phases"] & string;
type Location<N extends Resident> = "source" | "player" | `${N}-rest` | "delivered";
export type ResidentState<N extends Resident> = {
  phase: ResidentPhase<N>;
  objects: Record<keyof Quest<N>["objects"], Location<N>>;
  placements: Partial<Record<keyof Quest<N>["slots"], keyof Quest<N>["pieces"]>>;
  completedAt: string | null;
};
export type LumiState = ResidentState<"lumi">;
export type EchoState = ResidentState<"echo">;
export type OrState = ResidentState<"or">;

// Phases whose two targets depend on an earlier answer: the first target for "a", the second for "b".
const branches: { [N in Resident]: Partial<Record<ResidentPhase<N>, string>> } = {
  lumi: { table: "lumi_01", card: "lumi_02", notice_first: "lumi_03", notice_second: "lumi_03", welcome: "lumi_05" },
  echo: { enclose: "echo_01", search: "echo_02", notebook_delivery: "echo_03", bookmark: "echo_05", legend_delivery: "echo_06" },
  or: { fire: "or_01", find_sand: "or_02", weight: "or_03", review: "or_04", hook: "or_05", finish: "or_06" },
};

export function initialResident<N extends Resident>(npc: N): ResidentState<N> {
  const objects = Object.fromEntries(Object.keys(quests[npc].objects).map(id => [id, "source"]));
  return { phase: "locked", objects, placements: {}, completedAt: null } as unknown as ResidentState<N>;
}

export function residentView<N extends Resident>(snapshot: PlaySnapshot, npc: N) {
  const content = quests[npc] as { phases: Record<string, string[]>; resumePoints: Record<string, string[]>; objectiveKeys: Record<string, string>; restObjectiveKey: string; items: string[] };
  const state = snapshot[npc] as ResidentState<N>, rest = `${npc}-rest`;
  const choice = (id: string) => snapshot.answers.find(a => a.id === id)?.pick;
  const branch = (branches[npc] as Record<string, string | undefined>)[state.phase];
  const pick = branch ? choice(branch) : undefined;
  let targets = [...content.phases[state.phase]!];
  if (branch) targets = pick ? [targets[pick === "a" ? 0 : 1]!] : [];
  const held = (Object.entries(state.objects) as [string, string][]).find(([, location]) => location === "player" || location === rest);
  if (held?.[1] === rest) targets = [rest];
  else if (held?.[1] === "player") targets.push(rest);
  const points = content.resumePoints[state.phase]!;
  const resumePointId = held?.[1] === rest ? rest
    : npc === "or" && state.phase === "report" && choice("or_06") === "b" ? "or-plaza-stand"
    : branch ? (pick ? points[pick === "a" ? 0 : 1] ?? null : null) : points[0] ?? null;
  return {
    phase: state.phase, objectiveKey: held?.[1] === rest ? content.restObjectiveKey : content.objectiveKeys[state.phase]!, activeTargetIds: targets, resumePointId,
    carriedObjectId: held?.[1] === "player" ? held[0] : null, objects: { ...state.objects }, placements: { ...state.placements }, choices: content.items.map(choice),
    /** Where this phase sends the player depends on an earlier answer. */
    branched: !!branch, branchPick: pick,
  };
}
export type ResidentView<N extends Resident> = ReturnType<typeof residentView<N>>;
