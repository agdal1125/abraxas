import type { BreadId, MokaState, SlotId } from "./moka-errand";
import type { EchoState, LumiState, OrState } from "./residents";
import compatibility from "../../../content/save-compatibility.json";

export type Pick = "a" | "b";
export type Choice = { id: string; pick: Pick };
export type EndingNPC = "lumi" | "moka" | "echo" | "or";
export type ConfessionReason = "similar" | "drawn" | "both" | "unsure";
export type IdealAura = "shelter" | "spark";
export type IdealBond = "mirror" | "horizon";
export type ConfessionOutcome = "aligned" | "crossed";
export type Command =
  | { kind: "open_episode"; npcId: string }
  | { kind: "choice"; itemId: string; pick: Pick }
  | { kind: "pickup" | "set_down" | "deliver" | "act" | "talk" | "complete"; targetId: string }
  | { kind: "place"; breadId: BreadId; slotId: SlotId }
  | { kind: "place_piece"; pieceId: string; slotId: string }
  | { kind: "festival_companion"; npcId: EndingNPC }
  | { kind: "confess"; npcId: EndingNPC; idealAura: IdealAura; idealBond: IdealBond; reason: ConfessionReason }
  | { kind: "auto_arrange" | "finish_segment" };
export type PlaySnapshot = { playId: string; replay?: boolean; contentVersion: string; revision: number; segment: string; completedEpisodes: string[]; answers: Choice[]; moka: MokaState; lumi: LumiState; echo: EchoState; or: OrState; episodeEnd?: { npcId: string; hearts: number }; festivalCompanion?: EndingNPC | null; confession?: { npcId: EndingNPC; idealAura: IdealAura; idealBond: IdealBond; reason: ConfessionReason; outcome: ConfessionOutcome } | null; result?: { type: string; modifier: string; resonantNpcId: EndingNPC; resonantType: string; npcTypes: Record<EndingNPC, string> } | null };
export type PendingCommand = { key: string; expectedRevision: number; command: Command };

export function isEndingNPC(value: unknown): boolean {
  return value === "lumi" || value === "moka" || value === "echo" || value === "or";
}

export function isConfession(value: unknown): value is NonNullable<PlaySnapshot["confession"]> {
  if (!value || typeof value !== "object" || Array.isArray(value) || Object.keys(value).length !== 5) return false;
  const fields = value as Record<string, unknown>;
  return isConfessionChoice(fields) && (fields.outcome === "aligned" || fields.outcome === "crossed");
}

export function isConfessionChoice({ npcId, idealAura, idealBond, reason }: Record<string, unknown>): boolean {
  return isEndingNPC(npcId) && (idealAura === "shelter" || idealAura === "spark") &&
    (idealBond === "mirror" || idealBond === "horizon") &&
    (reason === "similar" || reason === "drawn" || reason === "both" || reason === "unsure");
}

export function contentVersionMatches(snapshot: PlaySnapshot, buildVersion: string): boolean {
  const { saved, renamed, build } = compatibility;
  const version = snapshot.contentVersion;
  return buildVersion.length > 0 && (version === buildVersion ||
    (version === saved && buildVersion === renamed) ||
    ((version === saved || version === renamed) && buildVersion === build));
}
