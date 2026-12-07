import content from "../../../content/quests/moka-errand.json";
import type { PlaySnapshot } from "./play";

export type MokaPhase = keyof typeof content.phases;
export type BasketLocation = "source" | "player" | "moka-rest" | "delivered";
export type BreadId = keyof typeof content.bread;
export type SlotId = keyof typeof content.slots;
export type MokaState = { phase: MokaPhase; basket: BasketLocation; placements: Partial<Record<SlotId, BreadId>>; completedAt: string | null };
/** `branched`: where this phase sends the player depends on an earlier answer (a target by pick, or the delivery route). */
export type MokaView = { phase: MokaPhase; basket: BasketLocation; placements: MokaState["placements"]; objectiveKey: string; activeTargetIds: string[]; resumePointId: string | null; route: "shortcut" | "gentle" | null; display: "low" | "high" | null; branched: boolean };

export function mokaView(snapshot: PlaySnapshot): MokaView {
  const { phase, basket, placements } = snapshot.moka;
  const phaseData = content.phases[phase];
  const pick = (id: string) => snapshot.answers.find((answer) => answer.id === id)?.pick;
  let activeTargetIds: string[] = "targets" in phaseData ? [...phaseData.targets] : [];
  if ("targetsByPick" in phaseData) {
    const id = phase === "reservation_action" ? "moka_02" : phase === "share_action" ? "moka_04" : "moka_05";
    const answer = pick(id);
    activeTargetIds = answer ? [phaseData.targetsByPick[answer]] : [];
  }
  if (phase === "deliver" && basket === "moka-rest") activeTargetIds = ["moka-rest"];
  const routePick = pick("moka_01");
  const displayPick = pick("moka_03");
  return { phase, basket, placements: { ...placements }, objectiveKey: phase === "deliver" && basket === "moka-rest" ? "moka.objective.pick_up_rest" : phaseData.objectiveKey, activeTargetIds, resumePointId: phaseData.resumePointId, route: routePick ? content.routes[routePick].name as MokaView["route"] : null, display: displayPick ? content.displays[displayPick] as MokaView["display"] : null, branched: "targetsByPick" in phaseData || phase === "deliver" };
}
