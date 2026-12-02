import { clamp } from "../clamp";

const axes = ["A", "B", "C", "D", "E"] as const;
type Axis = typeof axes[number];
export type Scores = Record<Axis, number>;
type Item = { id: string; axis: Axis; npc?: string | null; picks: Record<string, { w: Partial<Scores>; values?: string[] }> };
type Rules = { scoreLimit: number; tieThreshold: number; npcStep: number; affinityStart: number; affinityGain: number; affinityThinkingGain: number; errandAffinityGain: number; affinityMin: number; affinityMax: number; festivalAffinityGain: number; resonanceThemeWeight: number; resonanceMainWeight: number; resonanceAuxWeight: number; resonanceContrastThreshold: number };
export type Data = { items: Item[]; tiebreakers: Item[]; npcs: { id: string; start: Scores; themeAxes: ("A" | "B" | "C" | "D")[] }[]; rules: Rules };
export type Input = { playId: string; log: { id: string; pick: string }[]; completedErrands?: string[] };

function expectedPole(current: number, playId: string, id: string): number {
  let hash = 2166136261;
  if (current === 0) for (const byte of new TextEncoder().encode(`${playId}:${id}`)) hash = Math.imul(hash ^ byte, 16777619) >>> 0;
  return current === 0 ? (hash % 2 === 0 ? 1 : -1) : Math.sign(current);
}

export function npcMatches(input: Input, data: Data, entry: Input["log"][number]): boolean {
  const item = data.items.find((candidate) => candidate.id === entry.id)!;
  let current = data.npcs.find((npc) => npc.id === item.npc)!.start[item.axis];
  for (const previous of input.log) {
    const prior = data.items.find((candidate) => candidate.id === previous.id);
    if (prior && prior.npc === item.npc && prior.axis === item.axis) {
      current = clamp(current + Math.sign(prior.picks[previous.pick]!.w[item.axis] ?? 0) * data.rules.npcStep, -data.rules.scoreLimit, data.rules.scoreLimit);
    }
  }
  return expectedPole(current, input.playId, item.id) === Math.sign(item.picks[entry.pick]!.w[item.axis] ?? 0);
}

function accumulate(input: Input, data: Data) {
  if (typeof input?.playId !== "string" || !Array.isArray(input.log)) throw new Error("Invalid input");
  const { rules } = data;
  const s: Scores = { A: 0, B: 0, C: 0, D: 0, E: 0 };
  const npcs: Record<string, { s: Scores; affinity: number }> = Object.fromEntries(data.npcs.map((npc) => [npc.id, { s: { ...npc.start }, affinity: rules.affinityStart }]));
  const items = new Map([...data.items, ...data.tiebreakers].map((item) => [item.id, item]));
  const gates = new Map<string, { item: Item; weights: Partial<Scores> }>();
  const reactions: Record<string, "empathy" | "thinking"> = {};
  const seen = new Set<string>();
  const limit = (value: number) => clamp(value, -rules.scoreLimit, rules.scoreLimit);
  for (const entry of input.log) {
    const item = items.get(entry?.id);
    const pick = item && Object.hasOwn(item.picks, entry.pick) ? item.picks[entry.pick] : undefined;
    if (!item || !pick || seen.has(item.id)) throw new Error("Unknown or duplicate answer");
    seen.add(item.id);
    if (data.tiebreakers.includes(item)) { gates.set(item.axis, { item, weights: pick.w }); continue; }
    for (const axis of axes) s[axis] = limit(s[axis] + (pick.w[axis] ?? 0));
    if (item.npc) {
      const npc = npcs[item.npc];
      if (!npc) throw new Error("Unknown NPC");
      const current = npc.s[item.axis];
      const expected = expectedPole(current, input.playId, item.id);
      const chosen = Math.sign(pick.w[item.axis] ?? 0);
      reactions[item.id] = expected === chosen ? "empathy" : "thinking";
      npc.s[item.axis] = limit(current + chosen * rules.npcStep);
      npc.affinity = clamp(npc.affinity + (expected === chosen ? rules.affinityGain : rules.affinityThinkingGain), rules.affinityMin, rules.affinityMax);
    }
  }
  if (input.completedErrands !== undefined && !Array.isArray(input.completedErrands)) throw new Error("Invalid completed errands");
  for (const id of new Set(input.completedErrands ?? [])) {
    const npc = Object.hasOwn(npcs, id) ? npcs[id] : undefined;
    if (!["lumi", "moka", "echo", "or"].includes(id) || !npc) throw new Error("Unknown completed errand");
    npc.affinity = clamp(npc.affinity + rules.errandAffinityGain, rules.affinityMin, rules.affinityMax);
  }
  return { s, npcs, gates, seen, items, reactions };
}

export function progress(input: Input, data: Data) {
  const { s, npcs, reactions } = accumulate(input, data);
  return { s, npcs, reactions };
}

export function score(input: Input, data: Data) {
  const { rules } = data;
  const { s, npcs, gates, seen, items } = accumulate(input, data);
  const limit = (value: number) => clamp(value, -rules.scoreLimit, rules.scoreLimit);
  if (seen.size !== items.size) throw new Error("Incomplete answers");
  const letters = ["OI", "HL", "VK", "GC"];
  let type = "";
  for (const [index, axis] of axes.slice(0, 4).entries()) {
    const gate = gates.get(axis);
    if (!gate) throw new Error("Missing tiebreaker");
    const weight = gate.weights[axis] ?? 0;
    const direction = Math.abs(s[axis]) < rules.tieThreshold ? weight : s[axis];
    type += letters[index]![direction >= 0 ? 0 : 1];
    s[axis] = limit(s[axis] + weight);
  }
  const modifier: "today" | "tomorrow" | "between" = s.E >= rules.tieThreshold ? "today" : s.E <= -rules.tieThreshold ? "tomorrow" : "between";
  return { s, type, modifier, npcs };
}
